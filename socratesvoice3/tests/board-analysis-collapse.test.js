import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const html = readFileSync(new URL('../js/board.js', import.meta.url), 'utf8')

test('analysis stays open until the user switches panels, without cancelling the request', () => {
  const start = html.indexOf('function setSidebarOpen(')
  const end = html.indexOf('function setParentConnection(', start)
  assert.ok(start >= 0 && end > start)
  const historyPanel = {}, analysisPanel = {}, searchPanel = {}
  const context = vm.createContext({
    sidebarPanels: new Map([[historyPanel, '字幕與 AI 對話'], [analysisPanel, 'AI 白板分析'], [searchPanel, '網路搜尋']]),
    historyPanel, sidebar: {}, sidebarTitle: {}, workspace: { dataset: {} },
    historyBtn: { setAttribute() {} }, showCaptionsBtn: {}, showAnalysisBtn: {},
    analysisPanel, currentPanel: historyPanel, restoreHistoryScroll() {}, historyList: { focus() {} },
    analysisPending: true,
    setTimeout() { assert.fail('Drawer must stay open until the user changes panels') },
  })
  vm.runInContext(html.slice(start, end), context)
  context.showSidebarPanel(analysisPanel)
  assert.equal(analysisPanel.hidden, false)
  assert.equal(historyPanel.hidden, true)
  context.showSidebarPanel(searchPanel)
  assert.equal(analysisPanel.hidden, true)
  assert.equal(searchPanel.hidden, false)
  context.closeSidebarPanel()
  assert.equal(historyPanel.hidden, false)
  assert.equal(searchPanel.hidden, true)
  assert.equal(context.analysisPending, true)
})
