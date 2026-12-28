import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8')
function functionSource(start, end) {
  const from = app.indexOf(start)
  const to = app.indexOf(end, from)
  assert.ok(from >= 0 && to > from)
  return app.slice(from, to)
}

function followUpEnvironment({ visibility = 'hidden', board = { closed: false }, stateName = 'idle', afterSpeech = false } = {}) {
  const events = []
  const state = {
    state: stateName, session: 0,
    beginSession() { this.session += 1 }, nextTurn() { return 1 },
    set(next) { this.state = next },
  }
  const context = vm.createContext({
    boardFollowUpRunning: false, pendingBoardFollowUp: { analysis: '白板內容', requestId: 'request-1' },
    document: { visibilityState: visibility }, boardWindow: board, state,
    STATES: { SPEAKING: 'speaking', THINKING: 'thinking', LISTENING: 'listening', AWAIT_TAP: 'await-tap', ERROR: 'error' },
    settings: { apiKey: 'test', mode: 'general' }, autoListen: false,
    config: () => ({ apiKey: 'test' }),
    postBoardMessage: message => events.push(message),
    submitText: async (prompt, session, turn, options) => { events.push({ type: 'submit', prompt, options }); return '白板回覆' },
    MAX_BOARD_ANALYSIS_LENGTH: 2800,
  })
  vm.runInContext(functionSource('async function runPendingBoardFollowUp(', '\nfunction persist()'), context)
  return { context, events, state, run: () => context.runPendingBoardFollowUp({ afterSpeech }) }
}

test('whiteboard follow-up runs while the main page is hidden without reopening the mic', async () => {
  const { context, events, run } = followUpEnvironment()
  await run()
  assert.equal(events.some(event => event.type === 'submit' && event.options.source === 'board'), true)
  assert.equal(events.some(event => event.type === 'socrates.board.followup-result'), true)
  assert.equal(context.autoListen, false)
  assert.equal(context.pendingBoardFollowUp, null)
})

test('follow-up remains queued if the main page is hidden and the board is closed', async () => {
  const { context, events, run } = followUpEnvironment({ board: { closed: true } })
  await run()
  assert.equal(events.some(event => event.type === 'socrates.board.followup-waiting-visibility'), true)
  assert.equal(events.some(event => event.type === 'submit'), false)
  assert.equal(context.pendingBoardFollowUp.requestId, 'request-1')
})

test('queued follow-up waits for current speech before running', async () => {
  const { events, run } = followUpEnvironment({ stateName: 'speaking' })
  await run()
  assert.equal(events.length, 0)
  const after = followUpEnvironment({ stateName: 'speaking', afterSpeech: true })
  await after.run()
  assert.equal(after.events.some(event => event.type === 'submit'), true)
})

test('opening the board primes audio before focus leaves the main page', () => {
  const events = []
  const board = { focus() { events.push('focus') } }
  const context = vm.createContext({ primeVoice: () => events.push('prime'), window: { open: url => { events.push(url); return board } } })
  vm.runInContext(functionSource('function openBoard(', '\nfunction prepareVoiceForBoardAnalysis()'), context)
  assert.equal(context.openBoard(), true)
  assert.equal(context.openBoard({ lesson: true }), true)
  assert.deepEqual(events, ['prime', './board.html', 'focus', 'prime', './board.html#lesson', 'focus'])
})
