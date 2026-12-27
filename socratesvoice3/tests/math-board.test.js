import test from 'node:test'
import assert from 'node:assert/strict'
import { mathSegments } from '../js/math-render.js'
import { boardExplanationPlan, parseBoardAnalysis, referencesBoardWork, splitBoardReply, normalizeBoardPlan } from '../js/board-plan.js'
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
