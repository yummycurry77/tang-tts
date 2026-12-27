import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const html = readFileSync(new URL('../board.html', import.meta.url), 'utf8')

test('analysis panel closes after two seconds, resetting the timer when shown again', () => {
  const first = html.indexOf('function hideAnalysisPanel()')
  const last = html.indexOf('function setAnalysisResult(', first)
  assert.ok(first >= 0 && last > first)
  const timers = new Map()
  let nextId = 0
  const panel = { hidden: true }
  const context = vm.createContext({
    analysisPanel: panel, analysisHideTimer: 0, analysisPending: true,
    setTimeout(callback, delay) { const id = ++nextId; timers.set(id, { callback, delay }); return id },
    clearTimeout(id) { timers.delete(id) },
  })
  vm.runInContext(html.slice(first, last), context)
  context.showAnalysisPanelTemporarily()
  assert.equal(panel.hidden, false)
  assert.equal(timers.size, 1)
  assert.equal(timers.get(1).delay, 2000)
  context.showAnalysisPanelTemporarily()
  assert.equal(timers.has(1), false)
  assert.equal(timers.get(2).delay, 2000)
  timers.get(2).callback()
  assert.equal(panel.hidden, true)
  assert.equal(context.analysisPending, true)
  context.showAnalysisPanelTemporarily()
  context.hideAnalysisPanel()
  assert.equal(panel.hidden, true)
  assert.equal(timers.size, 0)
})
