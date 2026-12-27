import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

test('speech-start alone cannot interrupt playback with a short recognition fragment', () => {
  const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8')
  const start = app.indexOf('function scheduleInterruptConfirmation(')
  const end = app.indexOf('\nfunction restartInterruptMonitor(', start)
  assert.ok(start >= 0 && end > start)
  let timer, interrupts = 0
  const context = vm.createContext({
    window: { clearTimeout() {}, setTimeout(callback) { timer = callback; return 1 } },
    interruptConfirmTimer: 0, interruptInterimText: '你好', INTERRUPT_CONFIRM_DELAY: 850,
    isInterruptMonitorCurrent: () => true,
    hasInterruptText: text => Array.from(text).length >= 3,
    isLikelySpeechEcho: () => false,
    interruptAndListen: () => { interrupts++ },
  })
  vm.runInContext(app.slice(start, end), context)
  context.scheduleInterruptConfirmation(1)
  timer()
  assert.equal(interrupts, 0)
  context.interruptInterimText = '請等一下'
  context.scheduleInterruptConfirmation(1)
  timer()
  assert.equal(interrupts, 1)
})
