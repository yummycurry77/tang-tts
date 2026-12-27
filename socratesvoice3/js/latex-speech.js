import { mathSegments } from './math-render.js'
import { splitBoardReply } from './board-plan.js'

const operators = { '-': ['減', ' minus '], '=': ['等於', ' equals '], '+': ['加上', ' plus '], '<': ['小於', ' is less than '], '>': ['大於', ' is greater than '] }
const commands = {
  times: ['乘以', ' times '], cdot: ['乘以', ' times '], div: ['除以', ' divided by '], pm: ['加減', ' plus or minus '],
  le: ['小於或等於', ' is less than or equal to '], leq: ['小於或等於', ' is less than or equal to '],
  ge: ['大於或等於', ' is greater than or equal to '], geq: ['大於或等於', ' is greater than or equal to '],
  neq: ['不等於', ' is not equal to '], ne: ['不等於', ' is not equal to '],
  approx: ['約等於', ' is approximately '], pi: ['圓周率', ' pi '], infty: ['無限大', ' infinity '],
  int: ['積分', ' integral '], sum: ['總和', ' sum '], lim: ['極限', ' limit '],
  theta: ['西塔', ' theta '], alpha: ['阿爾法', ' alpha '], beta: ['貝塔', ' beta '],
  to: ['趨近', ' approaches '], rightarrow: ['推出', ' implies '], quad: ['，', ', '], qquad: ['，', ', '],
}

function readArgument(text, start) {
  while (start < text.length && /\s/.test(text[start])) start += 1
  if (text[start] === '\\') {
    const command = text.slice(start).match(/^\\(?:[a-z]+|.)/i)?.[0] || '\\'
    return [command, start + command.length]
  }
  if (text[start] !== '{') return [text[start] || '', Math.min(start + 1, text.length)]
  let depth = 1
  for (let i = start + 1; i < text.length; i += 1) {
    if (text[i] === '\\') { i += 1; continue }
    if (text[i] === '{') depth += 1
    if (text[i] === '}' && --depth === 0) return [text.slice(start + 1, i), i + 1]
  }
  return [text.slice(start + 1), text.length]
}

function speakFormula(text, zh, depth = 0) {
  if (depth > 16) return ''
  const words = []
  const speech = input => speakFormula(input, zh, depth + 1)
  const language = zh ? 0 : 1
  for (let i = 0; i < text.length;) {
    const token = text[i++]
    if (token === '\\') {
      const command = text.slice(i).match(/^[a-z]+/i)?.[0]
      if (!command) {
        const symbol = text[i++]
        if (symbol === '\\' || symbol === ';' || symbol === ',') words.push(zh ? '，' : ', ')
        continue
      }
      i += command.length
      if (/^(?:d|t)?frac$/.test(command)) {
        const [numerator, center] = readArgument(text, i)
        const [denominator, next] = readArgument(text, center)
        i = next
        words.push(zh ? speech(denominator) + '分之' + speech(numerator) : speech(numerator) + ' over ' + speech(denominator))
      } else if (command === 'sqrt') {
        let degree = ''
        const root = /^\s*\[([^\]]{1,40})\]/.exec(text.slice(i))
        if (root) { degree = speech(root[1]); i += root[0].length }
        const [radicand, next] = readArgument(text, i)
        i = next
        words.push((zh ? degree ? degree + '次方根，' : '根號' : degree ? degree + ' root of ' : ' square root of ') + speech(radicand))
      } else if (command === 'begin' || command === 'end') {
        i = readArgument(text, i)[1]
      } else if (Object.hasOwn(commands, command)) {
        words.push(commands[command][language])
      }
    } else if (token === '^' || token === '_') {
      const [argument, next] = readArgument(text, i)
      i = next
      const value = speech(argument)
      words.push(token === '^' ? (zh ? '的' + value + '次方' : ' to the power of ' + value) : (zh ? '下標' : ' subscript ') + value)
    } else if (!'{}$&'.includes(token)) {
      words.push(operators[token]?.[language] ?? token)
    }
  }
  return words.join('')
}

export function latexToSpeechText(value, language = 'zh-TW') {
  let { text } = splitBoardReply(value)
  // Drop code fences even if the response stops before the closing marker.
  text = text.replace(/```[\s\S]*?(?:```|$)/g, '')
  // Machine-only JSON sometimes arrives without its tag; never read it aloud.
  if (/^\s*[\[{]\s*(?:"(?:steps|mode|actions|boardPlan|board_plan|summary|spoken|reply)"|\{\s*"type")\s*:/i.test(text)) {
    try {
      const payload = JSON.parse(text)
      text = [payload.spoken, payload.summary, payload.reply, payload.text].find(item => typeof item === 'string') || ''
    } catch { return '' }
    text = splitBoardReply(text).text
  }
  const zh = String(language).toLowerCase().startsWith('zh')
  return mathSegments(text).map(part => {
    if (part.latex !== undefined) return ' ' + speakFormula(part.latex, zh) + ' '
    if (/\\[a-z]/i.test(part.text)) return speakFormula(part.text, zh)
    return part.text
  }).join('').replace(/[$\\{}]/g, '').trim()
}
