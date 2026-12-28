import test from 'node:test'
import assert from 'node:assert/strict'
import { mathSegments } from '../js/math-render.js'
import { boardExplanationPlan, boardPlanInstructions, expandTeachingDiagrams, isNextTeachingStep, parseBoardAnalysis, referencesBoardWork, splitBoardReply, normalizeBoardPlan, teachingReply } from '../js/board-plan.js'
import { lensGeometry, normalizeDiagram, renderDiagram } from '../js/diagram-engine.js'
import { boardExamples } from '../js/ai-board-examples.js'
import { prepareSpeechText } from '../js/speech-synthesis.js'

test('recognizes four delimiters without consuming prices or escaped dollars', () => {
  const source = '價格 \\$20 與 $30，保留。$x^2$、\\(\\sqrt{a}\\)、$$\\frac{1}{2}$$、\\[\\int_0^1 x\\]'
  const formulas = mathSegments(source).filter(part => part.latex !== undefined)
  assert.deepEqual(formulas.map(({ latex, display }) => [latex, display]), [
    ['x^2', false], ['\\sqrt{a}', false], ['\\frac{1}{2}', true], ['\\int_0^1 x', true],
  ])
  assert.equal(mathSegments(source).map(part => part.text).join(''), source)
})

test('removes valid, truncated, and embedded drawing transport from conversation', () => {
  const plan = boardExamples.demo
  const original = JSON.stringify({ reply: '公式 $x^2$', phase: 'clarify' })
  assert.deepEqual(splitBoardReply(original + '<board_plan>' + JSON.stringify(plan) + '</board_plan>'), {
    text: original, plan: normalizeBoardPlan(plan),
  })
  assert.deepEqual(splitBoardReply('保留這句。<board_plan>{"steps":[{'), { text: '保留這句。', plan: null })
  const nested = JSON.stringify({ reply: '保留這句。<board_plan>' + JSON.stringify(plan), phase: 'clarify' })
  const stripped = splitBoardReply(nested)
  assert.equal(JSON.parse(stripped.text).phase, 'clarify')
  assert.equal(JSON.parse(stripped.text).reply, '保留這句。')
  assert.equal(stripped.plan.mode, 'demo')
  assert.deepEqual(splitBoardReply(JSON.stringify({ reply: '回覆', boardPlan: { steps: 'invalid' } })), {
    text: '{"reply":"回覆"}', plan: null,
  })
})

test('validates sampled geometry and limits guided plans to one step', () => {
  assert.equal(normalizeBoardPlan(boardExamples.overlay, { guided: true }).steps.length, 1)
  const plan = normalizeBoardPlan({ mode: 'demo', steps: [{ actions: [
    { type: 'curve', expression: 'x*x' },
    { type: 'line', x1: -1, y1: 0, x2: 0, y2: 0 },
    { type: 'text', x: .3, y: .4, color: 'url(https://example.test)', text: '<b>純文字</b>' },
  ] }] })
  assert.deepEqual(plan.steps[0].actions, [
    { type: 'text', x: .3, y: .4, color: '#a65100', text: '<b>純文字</b>', label: '' },
  ])
})

test('vision separates prose and speech and recovers from invalid model JSON', () => {
  const valid = JSON.stringify({ summary: '看 $x^2$', spoken: '看西的平方。', ...boardExamples.overlay })
  const result = parseBoardAnalysis(valid)
  assert.equal(result.text, '看 $x^2$')
  assert.equal(result.spoken, '看西的平方。')
  assert.equal(result.plan.steps.length, 3)
  assert.deepEqual(parseBoardAnalysis('純文字 $x^2$'), { text: '純文字 $x^2$', spoken: '純文字 $x^2$', plan: null })
  assert.deepEqual(parseBoardAnalysis('{"summary":"仍可閱讀","steps":[{'), { text: '仍可閱讀', spoken: '仍可閱讀', plan: null })
})

test('converts LaTeX for both speech engines and drops model drawing JSON', () => {
  const formula = '$\\frac{1}{\\sqrt{x}}\\leq x^2\\times3\\div2\\pm1\\neq0$'
  const zh = prepareSpeechText(formula + '<board_plan>{"mode":"demo","steps":[{', 'zh-TW')
  assert.equal(zh.replace(/\s/g, ''), '根號x分之1小於或等於x的2次方乘以3除以2加減1不等於0')
  assert.equal(prepareSpeechText('\\(\\frac{1}{2}\\)', 'en-US'), '1 over 2')
  assert.equal(prepareSpeechText('{"mode":"demo","steps":[]}'), '')
})

test('routes a reference to handwritten work without treating a supplied equation as a snapshot request', () => {
  assert.equal(referencesBoardWork('請解釋我剛剛寫的算式', true), true)
  assert.equal(referencesBoardWork('這個方程式怎麼解？', true), true)
  assert.equal(referencesBoardWork('幫我解釋一下', true), true)
  assert.equal(referencesBoardWork('幫我解釋一下', false), false)
  assert.equal(referencesBoardWork('這個方程式怎麼解？', false), false)
  assert.equal(referencesBoardWork('在白板上畫 y=3x-7', true), false)
  assert.equal(referencesBoardWork('解釋白板上的題目，為什麼我算出 x=7？', true), true)
})

test('displays a model’s equations even when it omitted a drawing plan or math delimiters', () => {
  const plan = boardExplanationPlan('分配後 3x+6=18。接著 $3x=12$，所以 x=4。')
  assert.deepEqual(plan.steps.map(step => step.actions[0].latex), ['3x+6=18', '3x=12', 'x=4'])
  assert.equal(boardExplanationPlan('先看 $7x+4=25$，再看 $7x=21$。', { guided: true }).steps.length, 1)
  assert.equal(boardExplanationPlan('請先把等式兩邊減去四。', { includeText: true }).steps[0].actions[0].type, 'text')
  assert.equal(boardExplanationPlan('早安。'), null)
})

test('model plans discard raw geometry and stop at one derivation per teaching card', () => {
  const plan = { mode: 'demo', steps: [
    { caption: '移項，接著說出答案', actions: [
      { type: 'line', x1: 0, y1: 0, x2: 1, y2: 1 },
      { type: 'curve', points: [[0, 0], [1, 1]] },
      { type: 'math', x: .1, y: .1, latex: String.raw`\begin{aligned} 2x&=7-3\\x&=2\end{aligned}` },
      { type: 'math', x: .1, y: .2, latex: 'x=2' },
    ] },
    { caption: '計算右側', actions: [{ type: 'math', x: .1, y: .3, latex: '2x=4' }] },
  ] }
  const guided = normalizeBoardPlan(plan, { model: true, guided: true })
  assert.equal(guided.steps.length, 1)
  assert.deepEqual(guided.steps[0].actions.map(({ type, latex }) => [type, latex]), [['math', '2x=7-3']])
  assert.equal(guided.steps[0].caption, '移項')
  assert.equal(normalizeBoardPlan(plan, { model: true }).steps.length, 2)
  assert.doesNotMatch(teachingReply(guided, '完整解答 x=2', { guided: true }), /x=2/)
  assert.match(boardPlanInstructions('guided'), /steps 最多一筆/)
  assert.match(boardPlanInstructions('general'), /嚴禁輸出光線/)
})

test('only standalone commands advance a teaching step', () => {
  for (const text of ['下一步。', '繼續', '好了', '下一個', '好，下一步', 'Next step!']) {
    assert.equal(isNextTeachingStep(text), true, text)
  }
  for (const text of ['下一步該怎麼算？', '請繼續解釋這張圖', '我寫好了，可以看看嗎？']) {
    assert.equal(isNextTeachingStep(text), false, text)
  }
})

const lens = (distance, overrides = {}) => normalizeDiagram({
  ...boardExamples.lens.steps[0].actions[0], objectDistance: distance, ...overrides,
})

test('thin-lens principal rays meet at the calculated image for convex and concave lenses', () => {
  for (const [distance, lensType, expectedX, expectedY] of [
    [4, 'convex', 4 / 3, -1 / 3], [2, 'convex', 2, -1],
    [1.5, 'convex', 3, -2], [.5, 'convex', -1, 2], [2, 'concave', -2 / 3, 1 / 3],
  ]) {
    const { object, image, rays } = lensGeometry(lens(distance, { lensType }))
    assert.deepEqual(object, [-distance, 1])
    assert.ok(Math.abs(image.x - expectedX) < 1e-12)
    assert.ok(Math.abs(image.y - expectedY) < 1e-12)
    assert.equal(image.virtual, expectedX < 0)
    for (const ray of rays) assert.ok(Math.abs(ray.y + ray.slope * image.x - image.y) < 1e-12, ray.name)
  }
  const { image, rays, atFocus } = lensGeometry(lens(1))
  assert.equal(image, null)
  assert.equal(atFocus, true)
  assert.equal(rays.length, 2)
  assert.equal(rays[0].slope, rays[1].slope)
  assert.equal(normalizeDiagram({ ...lens(2), focalLength: 0 }), null)
})

test('SVG optics reveals setup, one ray at a time, and finally a real or virtual image', () => {
  function node(name, ownerDocument) {
    return { name, ownerDocument, attrs: {}, children: [], textContent: '',
      setAttribute(key, value) { this.attrs[key] = value },
      append(...entries) { for (const entry of entries) this.children = this.children.filter(child => child !== entry).concat(entry) },
      replaceChildren() { this.children = [] },
    }
  }
  const doc = { createElementNS: (_, name) => node(name, doc) }
  const root = node('svg', doc)
  root.id = 'test-lens'
  const flatten = value => [value, ...value.children.flatMap(flatten)]
  const plan = normalizeBoardPlan({ mode: 'demo', steps: [{ actions: [
    { ...lens(2), revealStep: 5, x1: .9 },
  ] }] }, { guided: true, model: true })
  assert.equal(plan.steps[0].actions[0].revealStep, 1)
  assert.equal(Object.hasOwn(plan.steps[0].actions[0], 'x1'), false)
  const steps = expandTeachingDiagrams(plan).steps
  assert.equal(steps.length, 5)
  for (const [index, step] of steps.entries()) {
    renderDiagram(root, step.actions[0])
    const beams = root.children.find(child => child.name === 'g')
    assert.equal(beams.children.filter(child => child.name === 'line').length, Math.min(index, 3) * 2)
    assert.equal(flatten(root).some(child => child.textContent.includes('倒立實像')), index === 4)
  }
  renderDiagram(root, { ...lens(.5), revealStep: 5 })
  assert.equal(flatten(root).filter(child => child.name === 'line' && child.attrs['stroke-dasharray'] !== 'none').length, 4)
  assert.ok(flatten(root).some(child => child.textContent.includes('正立虛像')))
  renderDiagram(root, { ...lens(1), revealStep: 5 })
  assert.ok(flatten(root).some(child => child.textContent.includes('無限遠')))
})
