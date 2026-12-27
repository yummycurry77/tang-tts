import { mathSegments } from './math-render.js'

const colors = new Set(['#b42318', '#a65100', '#0f766e', '#334e68', '#f39800'])
const typeColors = new Map([['circle', '#b42318'], ['axes', '#334e68'], ['curve', '#0f766e'], ['polygon', '#0f766e'], ['arc', '#0f766e']])
const plain = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : ''
const unit = value => typeof value === 'number' && value >= 0 && value <= 1
const finite = value => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 1e6
const hasCoordinates = (item, keys) => keys.every(key => unit(item[key]))
const validRange = value => Array.isArray(value) && value.length === 2 && value.every(finite) && value[1] - value[0] >= .0001

function normalizeAction(item) {
  if (!item || typeof item !== 'object') return null
  const { type, x, y, w, h, x1, y1, x2, y2 } = item
  const requested = plain(item.color, 16).toLowerCase()
  const color = colors.has(requested) ? requested : (typeColors.get(type) || '#a65100')
  const label = plain(item.label, 80)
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

export function normalizeBoardPlan(value, { guided = false } = {}) {
  if (!value || !['overlay', 'demo'].includes(value.mode) || !Array.isArray(value.steps)) return null
  const steps = []
  // Guided modes stop after the first usable step.
  for (const step of value.steps.slice(0, 8)) {
    if (!step || !Array.isArray(step.actions)) continue
    const actions = step.actions.slice(0, 20).map(normalizeAction).filter(Boolean)
    if (!actions.length) continue
    steps.push({ step: steps.length + 1, caption: plain(step.caption, 400), actions })
    if (guided) break
  }
  return steps.length ? { mode: value.mode, steps } : null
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
  const unique = [...new Set(formulas)].slice(0, guided ? 1 : 4)
  const steps = unique.map((latex, i) => ({
    caption: '第 ' + (i + 1) + ' 個算式',
    actions: [{ type: 'math', x: .08, y: .09 + i * .20, latex }],
  }))
  if (!steps.length && includeText) {
    steps.push({ caption: '白板解說', actions: [{ type: 'text', x: .08, y: .12, text: text.slice(0, 240) }] })
  }
  return normalizeBoardPlan({ mode: 'demo', steps })
}

export function boardPlanInstructions(mode, vision = false) {
  const response = vision
    ? '只輸出 JSON 物件 {"summary":"簡短分析，可用 LaTeX","spoken":"自然口語，不含 LaTeX","mode":"overlay","steps":[]}。看得清楚的數學題務必提供至少一步有效動作。每步可以只放一個 math，給具體算式。無法辨識時說明原因，請學生補寫或口述；非數學分析才可省略繪圖。'
    : '課堂白板已連線。解題、解釋算式、推導或畫圖時，請在原有 JSON 內加 boardPlan，例如 "boardPlan":{"mode":"demo","steps":[{"step":1,"caption":"合併同類項","actions":[{"type":"math","x":0.1,"y":0.15,"latex":"3x=12"}]}]}。若是純文字回覆，將同一個計畫放在末尾的 <board_plan>…</board_plan>。寒暄及非數學問題省略繪圖。'
  const guidance = mode === 'general'
    ? '一般對話可依序完整示範。'
    : '引導模式的 summary、spoken、reply 與 steps 均僅提供第一個提示步驟，可圈出錯誤或示範第一步，避免揭露最終答案。'
  return response + '\n' + guidance + '\n' +
    '當學生白板有正確可定位的筆跡時用 overlay 標註截圖；空白、無截圖、畫滿或獨立教學時用 demo。' +
    '每步包含 step、caption、actions。其他座標以圖面左上角為 (0,0)，右下角為 (1,1)。' +
    '支援 circle/highlight(x,y,w,h；x,y 為左上角)、underline/line/arrow(x1,y1,x2,y2)、arc(x1,y1,cx,cy,x2,y2)、polygon(points)、' +
    'axes(x,y,w,h,xRange,yRange)、curve(points；使用座標軸上的數學數值取樣，最多 40 點，勿回傳可執行表達式)、' +
    'point(x,y,label；數學座標加 space:"axes")、math(x,y,latex,label)、text(x,y,text)。需要曲線或數學點時先送 axes。' +
    '使用 JSON 正確跳脫 LaTeX 的反斜線。字幕與說明中的公式使用 $…$ 或 $$…$$。'
}
