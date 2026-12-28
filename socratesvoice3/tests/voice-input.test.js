import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import { ConversationState, STATES } from '../js/state-machine.js'
import { createRecognition } from '../js/speech-recognition.js'

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8')
const voiceInput = app.slice(app.indexOf('function resetRecognition()'), app.indexOf('function startListeningFromBoard('))

function setup({ lessonSession = null, recognitionMode = 'browser', isLocalVoicePage = true, apiKey = 'test' } = {}) {
  const state = new ConversationState((_, detail) => { stateDetail = detail })
  let stateDetail = ''
  const submitted = []
  const boardMessages = []
  const recognizers = []
  const timers = new Map()
  let nextTimer = 0

  class FakeRecognition {
    start() { this.onstart() }
    stop() { this.stopCalls = (this.stopCalls || 0) + 1 }
    abort() { this.onend() }
    result(resultIndex, ...segments) {
      const results = segments.map(([transcript, isFinal]) => Object.assign([{ transcript }], { isFinal }))
      this.onresult({ resultIndex, results })
    }
  }

  const context = vm.createContext({
    state, STATES, MAX_INPUT_LENGTH: 100, VOICE_CONTINUATION_DELAY: 600,
    window: {
      setTimeout(callback, delay) { timers.set(++nextTimer, { callback, delay }); return nextTimer },
      clearTimeout(id) { timers.delete(id) },
    },
    console: { debug() {} },
    el: { interim: {}, interimLabel: {}, stop: {} },
    settings: { language: 'zh-TW', mode: 'guided', recognitionMode },
    consentNeeded: false, lessonSession, isLocalVoicePage,
    config: () => ({ apiKey }),
    recognitionSupported: () => true,
    recognition: null, recognitionWatchdog: 0, voiceSubmitTimer: 0, stopBrowserCapture: null,
    recognitionStarted: false, recognitionEnded: false, pendingText: '', autoListen: false,
    createRecognition(events) {
      const input = vm.runInNewContext(`(${createRecognition.toString()})(events)`, {
        events, window: { SpeechRecognition: FakeRecognition },
      })
      recognizers.push(input)
      return input
    },
    createLocalRecognition(events) {
      const capture = {
        local: true,
        start() { events.onStart() },
        stop() { events.onFinal('這是本機轉錄'); events.onEnd() },
      }
      recognizers.push(capture)
      return capture
    },
    clearBoardQuestion() {},
    postBoardMessage(message) { boardMessages.push({ ...message }) },
    submitText(text) { submitted.push(text); state.set(STATES.THINKING) },
    setStatusError(message) { state.set(STATES.ERROR, message) },
  })
  vm.runInContext(voiceInput, context)
  const runTimer = (delay) => {
    const entry = [...timers].find(([, timer]) => timer.delay === delay)
    assert.ok(entry, `Expected a timer at ${delay} ms`)
    timers.delete(entry[0])
    entry[1].callback()
  }
  return { context, state, submitted, boardMessages, recognizers, timers, runTimer, get stateDetail() { return stateDetail } }
}

test('whiteboard dictation delivers only the final transcript and needs no model key', () => {
  const { context, state, submitted, boardMessages, recognizers, timers } = setup({ apiKey: '' })
  context.beginListening(true, { analysisPrompt: true })
  const [input] = recognizers
  input.result(0, ['請幫我搜尋', false])
  assert.deepEqual(boardMessages, [])
  context.endCaptureFromButton()
  input.result(0, ['請幫我搜尋這個現象', true])
  input.onend()
  input.onend()
  assert.deepEqual(boardMessages, [{ type: 'socrates.board.analysis-transcript', text: '請幫我搜尋這個現象' }])
  assert.deepEqual(submitted, [])
  assert.equal(timers.size, 0)
  assert.equal(context.autoListen, false)
  assert.equal(state.state, STATES.AWAIT_TAP)
})

test('local Whisper whiteboard dictation fills the analysis prompt instead of starting a lesson turn', () => {
  const { context, state, submitted, boardMessages, timers } = setup({ recognitionMode: 'local', lessonSession: { status: 'discussion' } })
  context.beginListening(true, { analysisPrompt: true })
  context.endCaptureFromButton()
  assert.deepEqual(boardMessages, [{ type: 'socrates.board.analysis-transcript', text: '這是本機轉錄' }])
  assert.deepEqual(submitted, [])
  assert.equal(timers.size, 0)
  assert.equal(state.state, STATES.AWAIT_TAP)
})

test('keeps listening after a finalized prefix and includes a late final segment once', () => {
  const { context, state, submitted, recognizers, timers, runTimer } = setup()
  context.beginListening(true)
  const [input] = recognizers
  assert.equal(input.continuous, true)
  const prefix = '我原本以為守規矩就代表公平'
  const continuation = '，可是聽完那個例子之後，我現在反而'
  const suffix = `${continuation}不同意。`
  input.result(0, [prefix, false])
  assert.equal(context.el.interim.textContent, prefix)
  assert.equal(state.state, STATES.LISTENING)
  input.result(0, [prefix, true])
  assert.equal(timers.size, 1)
  input.onspeechstart()
  assert.equal(timers.size, 0)
  input.result(1, [prefix, true], [continuation, false])
  assert.equal(context.el.interim.textContent, prefix + continuation)
  assert.equal(timers.size, 0)
  input.result(1, [prefix, true], [suffix, true])
  runTimer(600)
  assert.equal(input.stopCalls, 1)
  assert.deepEqual(submitted, [])
  input.result(2, [prefix, true], [suffix, true], ['謝謝。', true])
  input.onend()
  input.onend()
  runTimer(0)
  assert.deepEqual(submitted, [prefix + suffix + '謝謝。'])
})

test('silence returns to tap-to-listen and old events cannot affect the next turn', () => {
  const { context, state, submitted, recognizers, runTimer } = setup()
  context.beginListening(true)
  recognizers[0].onerror({ error: 'no-speech' })
  assert.equal(state.state, STATES.AWAIT_TAP)
  context.beginListening(true)
  recognizers[0].result(0, ['舊的結果', true])
  recognizers[0].onend()
  assert.equal(state.state, STATES.LISTENING)
  assert.deepEqual(submitted, [])
  recognizers[1].result(0, ['新的結果', true])
  recognizers[1].onend()
  runTimer(0)
  assert.deepEqual(submitted, ['新的結果'])
})

test('waits for final text during lesson discussions and recognized search requests', () => {
  for (const [lessonSession, interim] of [
    [{ status: 'discussion' }, '我想先測試語音輸入'],
    [null, '請幫我搜尋今天的天氣'],
  ]) {
    const { context, submitted, recognizers, runTimer } = setup({ lessonSession })
    context.beginListening(true)
    recognizers[0].result(0, [interim, false])
    assert.deepEqual(submitted, [])
    recognizers[0].result(0, [interim, true])
    recognizers[0].onend()
    runTimer(0)
    assert.deepEqual(submitted, [interim])
  }
})

test('the stop button requests the last browser result and submits once', () => {
  const { context, recognizers, submitted, timers, runTimer } = setup()
  context.beginListening(true)
  const [input] = recognizers
  input.result(0, ['前半句', true], ['後半句', false])
  context.endCaptureFromButton()
  context.endCaptureFromButton()
  assert.equal(input.stopCalls, 1)
  input.result(1, ['前半句', true], ['後半句。', true])
  assert.equal(timers.size, 0)
  input.onend()
  runTimer(0)
  assert.deepEqual(submitted, ['前半句後半句。'])
})

test('local Whisper still submits through its own recorder', () => {
  const { context, recognizers, submitted, runTimer } = setup({ recognitionMode: 'local' })
  context.beginListening(true)
  assert.equal(recognizers[0].local, true)
  context.endCaptureFromButton()
  runTimer(0)
  assert.deepEqual(submitted, ['這是本機轉錄'])
})

test('browser network errors offer the local fallback and discard incomplete results', () => {
  const fixture = setup()
  const { context, state, submitted, recognizers, timers } = fixture
  context.beginListening(true)
  recognizers[0].result(0, ['未完成', false])
  recognizers[0].onerror({ error: 'network' })
  assert.equal(state.state, STATES.ERROR)
  assert.match(fixture.stateDetail, /network.*本機 Whisper/)
  assert.equal(timers.size, 0)
  assert.deepEqual(submitted, [])
})

test('does not send only the prefix if the browser ends with an unfinalized suffix', () => {
  const fixture = setup()
  const { context, state, submitted, recognizers, timers } = fixture
  context.beginListening(true)
  const [input] = recognizers
  input.result(0, ['我原本同意', true], ['但現在不同意', false])
  input.onend()
  assert.deepEqual(submitted, [])
  assert.equal(timers.size, 0)
  assert.equal(state.state, STATES.AWAIT_TAP)
  assert.match(fixture.stateDetail, /辨識完成前/)
})
