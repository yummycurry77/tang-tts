import { mathSegments } from './math-render.js'
import { lensRayStages, normalizeDiagram } from './diagram-engine.js'

const colors = new Set(['#b42318', '#a65100', '#0f766e', '#334e68', '#f39800'])
const typeColors = new Map([['circle', '#b42318'], ['axes', '#334e68'], ['curve', '#0f766e'], ['polygon', '#0f766e'], ['arc', '#0f766e']])
const plain = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : ''
const unit = value => typeof value === 'number' && value >= 0 && value <= 1
const finite = value => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1e6
const hasCoordinates = (item, keys) => keys.every(key => unit(item[key]))
const validRange = value => Array.isArray(value) && value.length === 2 && value.every(finite) && value[1] - value[0] >= .0001

function normalizeAction(item, { model, mode }) {
  if (!item || typeof item !== 'object') return null
  const { type, x, y, w, h, x1, y1, x2, y2 } = item
  const requested = plain(item.color, 16).toLowerCase()
  const color = colors.has(requested) ? requested : (typeColors.get(type) || '#a65100')
  const label = plain(item.label, 80)
  if (type === 'lens_diagram' || type === 'quadratic_diagram') return normalizeDiagram(item)
  if (model && !['math', 'text'].includes(type) &&
      !(mode === 'overlay' && ['circle', 'highlight'].includes(type))) return null
  switch (type) {
    case 'circle':
    case 'highlight':
      return hasCoordinates(item, ['x', 'y', 'w', 'h']) && w && h && x + w <= 1 && y + h <= 1 ? { type, x, y, w, h, color } : null
    case 'underline':
      if (hasCoordinates(item, ['x', 'y', 'w']) && x + w <= 1) return { type, x1: x, x2: x + w, y1: y, y2: y, color }
      return hasCoordinates(item, ['x1', 'y1', 'x2', 'y2']) ? { type, x1, x2, y1, y2, color } : null
    case 'arrow':
    case 'line':
      return hasCoordinates(item, ['x1', 'y1', 'x2', 'y2']) ? { type, x1, y1, x2, y2, color } : null
    case 'arc':
      return hasCoordinates(item, ['x1', 'y1', 'x2', 'y2', 'cx', 'cy']) ? { type, x1, y1, x2, y2, cx: item.cx, cy: item.cy, color } : null
    case 'axes': {
      const bounds = { x: x ?? .14, y: y ?? .10, w: w ?? .73, h: h ?? .61 }
      return hasCoordinates(bounds, ['x', 'y', 'w', 'h']) && bounds.w >= .08 && bounds.h >= .08 &&
        bounds.x + bounds.w <= 1 && bounds.y + bounds.h <= 1 && validRange(item.xRange) && validRange(item.yRange)
        ? { type, ...bounds, xRange: [...item.xRange], yRange: [...item.yRange], color } : null
    }
    case 'curve':
    case 'polygon': {
      if (!Array.isArray(item.points)) return null
      const coordinates = type === 'polygon' ? unit : finite
      const points = item.points.slice(0, 160)
      if (points.length < (type === 'curve' ? 2 : 3) ||
        !points.every(point => Array.isArray(point) && point.length === 2 && point.every(coordinates))) return null
      return { type, points: points.map(point => [...point]), color }
    }
    case 'point': {
      const math = item.space === 'axes'
      const valid = math ? finite : unit
      return valid(x) && valid(y) ? { type, x, y, space: math ? 'axes' : 'normalized', label, color } : null
    }
    case 'text':
    case 'math': {
      if (!hasCoordinates(item, ['x', 'y'])) return null
      const key = type === 'math' ? 'latex' : 'text'
      const value = plain(item[key], type === 'math' ? 800 : 240)
      return value ? { type, x, y, [key]: value, label, color } : null
    }
    default:
      return null
  }
}

// Keep an aligned derivation from being smuggled into a single model card.
function singleFormula(latex) {
  const alignment = /^\\begin\{(?:aligned|align\*?|gathered|gather\*?|split)\}/
  if (/^\\begin\{(?:[bBpvV]?matrix|cases)\}[\s\S]*\\end\{(?:[bBpvV]?matrix|cases)\}$/.test(latex)) return latex
  const body = alignment.test(latex) ? latex.replace(alignment, '').replace(/&/g, '') : latex
  const first = body.split(/\\\\|\\cr\b|\r?\n|\\(?:Rightarrow|Longrightarrow|implies|therefore)\b|⇒|⟹|∴/, 1)[0]
  return first.replace(/\\end\{(?:aligned|align\*?|gathered|gather\*?|split)\}$/, '').trim()
}

const stepBoundary = /(?:\r?\n\s*(?:(?:步驟\s*)?\d+[.、：:)]|[-*•]\s)|\s+步驟\s*[2-9二三四五六七八九][：:、.]|(?:接著|然後|再來|最後|因此\s*(?:可得|答案)|所以\s*(?:得到|答案)|最終答案|\bfinally\b|\bthen\b)[，,：:]?)/iu
export function singleHint(value) {
  return plain(value, 400).split(stepBoundary, 1)[0].trim().replace(/[，,；;：:]$/u, '')
}

export function isNextTeachingStep(value) {
  const text = String(value ?? '').normalize('NFKC').trim().replace(/[。！？!?.,，\s]+$/u, '')
  return /^(?:(?:請|好[，, ]*)?\s*(?:下一步|繼續|下一個|下一題)(?:吧|了)?|好了|好囉|next(?: step)?|continue|done)$/iu.test(text)
}

export function normalizeBoardPlan(value, { guided = false, model = false, maxSteps = 8 } = {}) {
  if (!value || !['overlay', 'demo'].includes(value.mode) || !Array.isArray(value.steps)) return null
  const steps = []
  // Guided modes stop after the first usable step.
  for (const step of value.steps.slice(0, maxSteps)) {
    if (!step || !Array.isArray(step.actions)) continue
    let actions = step.actions.slice(0, 20).map(action => normalizeAction(action, { model, mode: value.mode })).filter(Boolean)
    const caption = model ? singleHint(step.caption) : plain(step.caption, 400)
    if (model) {
      // Keep one instructional operation per step. Overlay marks may accompany it.
      const content = actions.find(action => !['circle', 'highlight'].includes(action.type))
      const marks = actions.filter(action => ['circle', 'highlight'].includes(action.type))
      if (content?.type === 'math') {
        content.latex = singleFormula(content.latex)
        content.label = singleHint(content.label)
      }
      if (content?.type === 'text') content.text = singleHint(content.text)
      if (content?.type === 'lens_diagram') content.revealStep = 1
      actions = [...marks, ...((content && content.latex !== '' && content.text !== '') ? [content] : [])]
    }
    if (!actions.length) continue
    steps.push({ step: steps.length + 1, caption, actions,
      ...(!model && ['demo', 'overlay'].includes(step.layoutMode) ? { layoutMode: step.layoutMode } : {}) })
    if (guided) break
  }
  return steps.length ? { mode: value.mode, steps } : null
}

const lensCaptions = {
  parallel: '先畫平行於主軸的入射光，觀察它通過透鏡後的方向。',
  center: '畫出穿過光心的光線，沿原方向直行。',
  focal: '畫出焦點主光線，觀察它出射後如何平行於主軸。',
}

// Lens stages are generated locally from the same parameters on every reveal.
export function expandTeachingDiagrams(plan) {
  if (!plan) return null
  const steps = plan.steps.flatMap((step, sourceIndex) => {
    const lens = step.actions.find(action => action.type === 'lens_diagram')
    if (!lens) return [{ ...step, sourceIndex }]
    const stages = [
      '先標出主軸、焦點和物體的位置。',
      ...lensRayStages(lens).map(({ name }) => lensCaptions[name]),
    ]
    return [
      ...stages.map((caption, i) => ({ caption, sourceIndex, series: sourceIndex, actions: [
        ...(i === 0 ? step.actions.filter(action => action !== lens) : []),
        { ...lens, revealStep: i + 1 },
      ] })),
      { caption: '根據出射光或反向延長線的交會位置，判斷成像。', sourceIndex, series: sourceIndex, actions: [{ ...lens, revealStep: 5 }] },
    ]
  })
  return { ...plan, steps: steps.map((step, index) => ({ ...step, step: index + 1 })) }
}

export function teachingStepText(plan) {
  const step = plan?.steps?.[0]
  if (!step) return ''
  if (step.actions.some(action => action.type === 'lens_diagram')) return '先標出主軸、焦點和物體的位置。'
  return revealedStepText(step)
}

export function revealedStepText(step) {
  const details = step.actions.flatMap(action => action.type === 'math' ? ['$' + action.latex + '$'] :
    action.type === 'text' ? [action.text] : [])
  return [step.caption, ...details.filter(text => !step.caption.includes(text))].filter(Boolean).join('\n')
}

export function teachingReply(plan, fallback, { guided = false, language = 'zh-TW' } = {}) {
  const lens = plan?.steps?.[0]?.actions.some(action => action.type === 'lens_diagram')
  const step = lens && language === 'en-US' ? 'First mark the optical axis, the focal points, and the object position.' : teachingStepText(plan)
  const question = language === 'en-US' ? 'What would you try next?' : '你會怎麼接著做？'
  if (!step) {
    if (!guided && !plan) return fallback
    return singleHint(fallback) || question
  }
  if (!guided) return step
  return /[?？]/u.test(step) ? step : step + '\n' + question
}

function readJson(raw) {
  try { return JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi, '')) } catch { return null }
}

function splitPlanTag(value, options) {
  let plan = null
  // An unfinished block is still machine data and must never reach captions or TTS.
  const text = value.replace(/<board_plan\b[^>]*>([\s\S]*?)(?:<\/board_plan\s*>|$)/gi, (_, json) => {
    const candidate = normalizeBoardPlan(readJson(json), options)
    if (candidate) plan = candidate
    return ''
  }).replace(/<\/?board_plan\b[^>]*>?/gi, '').trim()
  return { text, plan }
}

export function splitBoardReply(value, options) {
  const raw = String(value ?? '').trim()
  const completeBody = readJson(raw)
  let { text, plan } = completeBody ? { text: raw, plan: null } : splitPlanTag(raw, options)
  const body = completeBody || readJson(text)
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    let changed = Object.hasOwn(body, 'boardPlan') || Object.hasOwn(body, 'board_plan')
    if (changed) {
      plan = normalizeBoardPlan(body.boardPlan ?? body.board_plan, options) || plan
      delete body.boardPlan
      delete body.board_plan
    }
    for (const key of ['reply', 'text', 'summary', 'spoken', 'question']) {
      if (typeof body[key] !== 'string' || !/<\/?board_plan\b/i.test(body[key])) continue
      const field = splitPlanTag(body[key], options)
      body[key] = field.text
      plan = field.plan || plan
      changed = true
    }
    if (changed) text = JSON.stringify(body)
    if (options?.model && Object.hasOwn(body, 'steps') && ['demo', 'overlay'].includes(body.mode)) {
      plan = normalizeBoardPlan(body, options) || plan
      delete body.steps
      delete body.mode
      text = Object.keys(body).length ? JSON.stringify(body) : ''
    }
  }
  return { text, plan }
}

function readQuotedField(raw, name) {
  const match = raw.match(new RegExp('"' + name + '"\\s*:\\s*("(?:[^"\\\\]|\\\\.)*")'))
  if (!match) return ''
  try { return JSON.parse(match[1]) } catch { return match[1].slice(1, -1) }
}

export function parseBoardAnalysis(value, options) {
  const { text, plan } = splitBoardReply(value, options)
  const body = readJson(text)
  const structured = body && typeof body === 'object' && !Array.isArray(body)
  const output = structured ? plain(body.summary || body.text || body.reply, 6000) : ''
  // A truncated JSON document may still have complete prose fields.
  const looksStructured = /^\s*(?:```(?:json)?\s*)?\{\s*"(?:summary|spoken|mode|steps|boardPlan)"/i.test(text)
  const summary = output || (looksStructured ? plain(readQuotedField(text, 'summary'), 6000) : text)
  const spoken = plain(structured ? body.spoken : readQuotedField(text, 'spoken'), 2400)
  const cleanSummary = splitPlanTag(summary || spoken, options).text
  const cleanSpoken = splitPlanTag(spoken || summary, options).text
  return { text: cleanSummary, spoken: cleanSpoken, plan: normalizeBoardPlan(body, options) || plan }
}

export function referencesBoardWork(value, boardOpen = false) {
  const text = String(value ?? '').normalize('NFKC')
  if (/(?:我(?:剛才|剛剛|現在)?(?:在.{0,8})?[寫畫]的|(?:看|讀|分析|參考|解釋|解答)(?:一下|這個|目前的)?(?:白板|畫布|板書|手寫|筆跡)|\b(?:on|from)\s+(?:the\s+)?(?:whiteboard|board|canvas)\b.*\b(?:my|written|shown)\b|\bwhat i (?:wrote|drew)\b)/iu.test(text)) return true
  if (mathSegments(text).some(part => part.latex) || /[=^√∫]|[0-9]\s*[+\-*/×÷]/u.test(text)) return false
  if (/(?:白板|畫布|板書)(?:上|裡|內|中)?(?:的|這|那|我寫)|\b(?:read|explain|solve|analy[sz]e) (?:what is |what's |the .+ )?on the (?:whiteboard|canvas|board)\b/iu.test(text)) return true
  if (!boardOpen) return false
  if (/^(?:可以|能不能)?(?:請|幫我|請你|請幫我)?(?:解釋|解答|解題|算)(?:一下|嗎|給我聽)*[。？！?!]*$/u.test(text.trim())) return true
  return /(?:這|那)(?:一)?(?:道|條|個)?(?:題|算式|方程式|公式|圖|步驟)|\bthis (?:equation|problem|formula|drawing|step)\b/iu.test(text)
}

export function boardExplanationPlan(value, { guided = false, includeText = false } = {}) {
  const text = String(value ?? '').trim()
  if (!text || /^[\[{]/.test(text)) return null
  const formulas = mathSegments(text).flatMap(part => {
    if (part.latex !== undefined) return [part.latex]
    // Models sometimes omit delimiters around simple equations.
    return (part.text.match(/[0-9a-z()+.\-−^*/×÷\s]+[=≤≥≠][0-9a-z()+.\-−^*/×÷\s]+/giu) || [])
      .map(equation => equation.trim())
      .filter(equation => /\d/.test(equation) && !/[a-z]{2,}/i.test(equation))
      .map(equation => equation.replaceAll('×', '\\times ').replaceAll('÷', '\\div '))
  })
  const unique = [...new Set(formulas.map(singleFormula).filter(Boolean))].slice(0, guided ? 1 : 8)
  const steps = unique.map((latex, i) => ({
    caption: '第 ' + (i + 1) + ' 個算式',
    actions: [{ type: 'math', x: .08, y: .09 + i * .20, latex }],
  }))
  if (!steps.length && includeText) {
    const excerpt = singleHint(text).slice(0, 240)
    if (excerpt) steps.push({ caption: '白板解說', actions: [{ type: 'text', x: .08, y: .12, text: excerpt }] })
  }
  return normalizeBoardPlan({ mode: 'demo', steps })
}

export function boardPlanInstructions(mode, vision = false) {
  const response = vision
    ? '只輸出 JSON 物件 {"summary":"目前一步的簡短分析，可用 LaTeX","spoken":"目前一步的自然口語","mode":"overlay","steps":[]}。看得清楚的數學題務必提供有效步驟。無法辨識時請學生補寫或口述。'
    : '課堂白板已連線。解題、推導或需要示意圖時，請在原有 JSON 內加 boardPlan，例如 "boardPlan":{"mode":"demo","steps":[{"step":1,"caption":"合併同類項","actions":[{"type":"math","x":0.1,"y":0.15,"latex":"3x=12"}]}]}。若是純文字回覆，將計畫放在末尾的 <board_plan>…</board_plan>。寒暄可省略。'
  const guidance = mode === 'general'
    ? '一般對話可在 steps 提供完整推導。summary、spoken、reply、board 與其他顯示欄位只講目前第一步，後續步驟由使用者自行展開。'
    : '教學節奏是硬性規則。一次回合只輸出一個提示或一個關鍵中間步驟，steps 最多一筆。summary、spoken、reply、question、items、options 與 board 都不可提前透露後續推導、最終答案或完整解法，即使學生要求一次列完。等學生嘗試或明確要求下一步才推進；可用同一個具體問題請學生寫出或說出自己的下一步。學生已自己得出結果時可驗證該結果。'
  return response + '\n' + guidance + '\n' +
    '當學生白板有正確可定位的筆跡時用 overlay 標註截圖；空白、無截圖、畫滿或獨立教學時用 demo。' +
    '每步的 caption 和 actions 只含一個推導動作。math(x,y,latex,label) 只放一行算式，禁止 aligned、換行、合併多個步驟；text(x,y,text) 只放一個提示。只有在 overlay 標註現有學生筆跡時可另加 circle/highlight(x,y,w,h)，卡片及標註位置用 0 到 1 的相對值。' +
    '所有新圖形都只給語意參數，嚴禁輸出光線、線段、箭頭、曲線取樣、頂點或交點的原始座標。薄透鏡用單一動作 {"type":"lens_diagram","lensType":"convex","focalLength":1,"objectDistance":2,"objectHeight":1,"showRays":["parallel","center","focal"],"revealStep":1}；凹透鏡用 concave，focalLength 一律是正的焦距大小，三個長度用相同單位。二次函數 y=ax²+bx+c 用 {"type":"quadratic_diagram","a":1,"b":-2,"c":-3}。每個圖只宣告一次，所有幾何由前端計算。沒有對應的圖形類型時用文字引導。' +
    '使用 JSON 正確跳脫 LaTeX 的反斜線。字幕與說明中的公式使用 $…$ 或 $$…$$。'
}
