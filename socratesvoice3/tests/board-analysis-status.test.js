import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { isNextTeachingStep } from '../js/board-plan.js'

const html = readFileSync(new URL('../js/board.js', import.meta.url), 'utf8')
function source(start, end) {
  const first = html.indexOf(start)
  const last = html.indexOf(end, first)
  assert.ok(first >= 0 && last > first)
  return html.slice(first, last)
}

test('whiteboard analysis status tracks analysis while preserving the current voice state', () => {
  const voiceStatus = { textContent: '', dataset: {}, title: '' }
  const icon = { setAttribute(key, value) { this[key] = value } }
  const label = {}
  const voiceToggleButton = { dataset: {}, setAttribute(key, value) { this[key] = value }, querySelector: selector => selector === 'use' ? icon : label }
  const analyzeBtn = { querySelector: () => ({}) }
  const context = vm.createContext({ analysisPending: false, currentVoiceState: 'idle', currentVoiceDetail: '', voiceStatus, voiceToggleButton, analyzeBtn, liveLabel: {}, liveText: {}, teachingBoard: { updateControls() {} }, updateTeachingNextButton() {} })
  vm.runInContext(source('function updateVoiceControls(', '\nfunction showQuestionLayer('), context)
  vm.runInContext(source('function setAnalysisPending(', '\n}') + '\n}', context)
  context.updateVoiceControls('idle')
  context.setAnalysisPending(true)
  assert.equal(voiceStatus.textContent, '分析白板中')
  assert.equal(analyzeBtn.disabled, true)
  context.updateVoiceControls('speaking', '正在朗讀')
  assert.equal(voiceStatus.textContent, '朗讀中・分析白板中')
  assert.equal(voiceToggleButton['aria-label'], '停止朗讀')
  assert.equal(icon.href, '#board-stop')
  context.setAnalysisPending(false)
  assert.equal(voiceStatus.textContent, '朗讀中')
  assert.equal(voiceStatus.title, '正在朗讀')
  assert.equal(analyzeBtn.disabled, false)
  context.updateVoiceControls('listening', '正在轉寫')
  assert.equal(analyzeBtn.disabled, true)
  context.updateVoiceControls('await-tap')
  assert.equal(analyzeBtn.disabled, false)
  context.setAnalysisPending(true)
  context.updateVoiceControls('thinking')
  context.setAnalysisPending(false)
  assert.equal(voiceStatus.textContent, '思考中')
})

test('sidebar next step can request another hint without a drawing and prefers a pending local step', () => {
  const teachingNextBtn = {}
  const calls = []
  let pendingLocalStep = false
  const context = vm.createContext({
    teachingNextBtn, analysisPending: false, currentVoiceState: 'await-tap',
    currentConversationMode: 'guided', parentConnected: true, parentCanContinueTeaching: true,
    parentHasApiKey: true, parentAnalysisSupported: true,
    teachingBoard: {
      canAdvance: () => pendingLocalStep,
      advance() {
        if (!pendingLocalStep) return false
        pendingLocalStep = false
        calls.push('local')
        return true
      },
    },
    requestBoardAnalysis(prompt) { calls.push(prompt) },
  })
  vm.runInContext(source('function hasTeachingContinuation(', '\nlet activeQuestionId'), context)
  context.updateTeachingNextButton()
  assert.equal(teachingNextBtn.hidden, false)
  context.continueTeaching()
  pendingLocalStep = true
  context.continueTeaching()
  context.analysisPending = true
  context.updateTeachingNextButton()
  assert.equal(teachingNextBtn.disabled, true)
  context.continueTeaching()
  assert.deepEqual(calls, ['下一步', 'local'])
})

test('whiteboard dictation appends to the editable draft and analysis sends it with the image only on request', async () => {
  const opener = {}
  const origin = 'http://localhost'
  const messages = []
  const analysisPrompt = { value: '請簡單說明', maxLength: 1000 }
  const context = vm.createContext({
    window: { opener, location: { origin } },
    isNextTeachingStep, teachingBoard: { advance: () => false },
    analysisPrompt, analysisPanel: {}, analysisPending: false, currentVoiceState: 'listening',
    parentHasApiKey: true, parentAnalysisSupported: true, viewportSnapshots: new Map(),
    analysisRequestId: '', analysisReplyReceived: false,
    showSidebarPanel() {}, requireMainPage: () => true,
    setAnalysisPending() {}, setAnalysisResult() {}, showStatus() {},
    confirmStickyEdit() {}, redraw() {},
    captureBoardImage: async () => 'data:image/png;base64,test',
    captureTeachingAnchor: () => ({}),
    getAnalysisMetadata: () => ({ objectCount: 2 }),
    sendToParent: message => { messages.push({ ...message }); return true },
  })
  vm.runInContext(source('async function requestBoardAnalysis(', '\nlet followHistory'), context)
  vm.runInContext(source('function handleParentMessage(', '\nfunction scheduleAutosave('), context)
  await context.requestBoardAnalysis()
  assert.equal(messages.length, 0)

  context.handleParentMessage({
    source: opener, origin, data: { type: 'socrates.board.analysis-transcript', text: '為什麼影子變長？' },
  })
  assert.equal(analysisPrompt.value, '請簡單說明\n為什麼影子變長？')
  assert.equal(messages.length, 0)

  analysisPrompt.value += '請在圖上標出影子的長度。'
  context.currentVoiceState = 'await-tap'
  await context.requestBoardAnalysis()
  assert.equal(messages.length, 1)
  assert.equal(messages[0].type, 'socrates.board.analysis-request')
  assert.equal(messages[0].image, 'data:image/png;base64,test')
  assert.equal(messages[0].prompt, '請簡單說明\n為什麼影子變長？請在圖上標出影子的長度。')
  assert.equal(messages[0].metadata.objectCount, 2)
})
