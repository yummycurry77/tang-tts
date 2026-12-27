import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const html = readFileSync(new URL('../board.html', import.meta.url), 'utf8')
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
  const context = vm.createContext({ analysisPending: false, currentVoiceState: 'idle', currentVoiceDetail: '', voiceStatus, voiceToggleButton, analyzeBtn, liveLabel: {}, liveText: {} })
  vm.runInContext(source('function updateVoiceControls(', '\n    function showQuestionLayer('), context)
  vm.runInContext(source('function setAnalysisPending(', '\n    }') + '\n}', context)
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
  context.setAnalysisPending(true)
  context.updateVoiceControls('thinking')
  context.setAnalysisPending(false)
  assert.equal(voiceStatus.textContent, '思考中')
})
