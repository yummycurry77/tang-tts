import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import vm from 'node:vm'

const app = readFileSync(new URL('../js/app.js', import.meta.url), 'utf8')
const board = readFileSync(new URL('../js/board.js', import.meta.url), 'utf8')
const index = readFileSync(new URL('../index.html', import.meta.url), 'utf8')
function part(text, start, end) {
  const from = text.indexOf(start)
  const to = text.indexOf(end, from)
  assert.ok(from >= 0 && to > from)
  return text.slice(from, to)
}

test('history sync retains every entry, while model context remains limited', () => {
  const messages = Array.from({ length: 30 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: `第${i}則` }))
  const sent = [], calls = []
  const voiceTurn = new Map(['voice-transcript', 'voice-reply', 'voice-turn', 'voice-transcript-bubble', 'voice-reply-bubble', 'quick-prompts'].map(id => [id, {}]))
  const context = vm.createContext({ messages, historyIds: new WeakMap(), nextHistoryId: 0, renderMath: (target, value) => { target.textContent = value; return true },
    $: id => voiceTurn.get(id), el: { menu: { open: false } }, hologram: { update() {} },
    postBoardMessage: message => sent.push(message), stopAll: () => calls.push('stop'), speakFromUserGesture: value => calls.push(value) })
  vm.runInContext(part(app, 'function replayHistoryEntry(', '\nfunction resetRecognition()'), context)
  context.renderConversation()
  assert.equal(sent[0].entries.length, 30)
  assert.equal(voiceTurn.get('voice-transcript').textContent, '第28則')
  assert.equal(voiceTurn.get('voice-reply').textContent, '第29則')
  const assistantId = sent[0].entries[1].id
  context.renderConversation()
  assert.equal(sent[1].entries[1].id, assistantId)
  context.replayHistoryEntry(assistantId)
  assert.deepEqual(calls, ['stop', '第1則'])
  context.replayHistoryEntry(sent[0].entries[0].id)
  assert.equal(calls.length, 2)
  context.messages = []
  context.replayHistoryEntry(assistantId)
  assert.equal(calls.length, 2)
  assert.match(app, /generateReply\(targetConfig, messages\.slice\(-20\)/)
  assert.match(app, /generateGuidedReply\(targetConfig, messages\.slice\(-20\)/)
  assert.match(app, /generateSearchQuery\(config\('search'\), messages\.slice\(-20\)/)
})

function element(tag) {
  return { tag, children: [], dataset: {}, scrollHeight: 0, scrollTop: 0, clientHeight: 0,
    append(...children) { this.children.push(...children) }, replaceChildren(...children) { this.children = children },
    setAttribute(name, value) { this[name] = value }, addEventListener(name, handler) { this[name] = handler } }
}

test('board history shows all entries safely and replays only assistant entries', () => {
  const historyList = element('div'), sent = []
  const context = vm.createContext({ historyList, renderMath: (target, value) => { target.textContent = value }, document: { createElement: element }, sendToParent: message => { sent.push(message); return true } })
  vm.runInContext(part(board, 'let followHistory = true;', '\nfunction handleParentMessage('), context)
  context.renderConversationHistory([{ id: 1, role: 'user', text: '<b>你好</b>' }, { id: 2, role: 'assistant', text: '這是回覆。' }])
  assert.equal(historyList.children.length, 2)
  assert.equal(historyList.children[0].children[1].textContent, '<b>你好</b>')
  assert.equal(historyList.children[0].children.length, 2)
  const replay = historyList.children[1].children[2]
  assert.match(replay.innerHTML, /#board-reply.*朗讀這段/)
  replay.click()
  assert.equal(sent[0].type, 'socrates.board.history-replay')
  assert.equal(sent[0].id, 2)
  context.renderConversationHistory([])
  assert.equal(historyList.children[0].textContent, '目前還沒有對話。')
  assert.equal(index.includes('id="conversation-list"'), false)
  assert.match(readFileSync(new URL('../board.html', import.meta.url), 'utf8'), /id="historyBtn"/)
})

test('a new student turn returns the open sidebar to captions after analysis', () => {
  const historyPanel = {}, analysisPanel = {}
  const switches = [], rendered = []
  const context = vm.createContext({
    sidebar: { hidden: false }, currentPanel: analysisPanel, historyPanel,
    latestStudentMessageId: null, hasConversationSnapshot: false,
    showSidebarPanel(panel) { switches.push(panel); context.currentPanel = panel },
    renderConversationHistory: entries => rendered.push(entries),
  })
  vm.runInContext(part(board, 'function syncConversationHistory(', '\nfunction handleParentMessage('), context)
  const student = { id: 1, role: 'user' }
  const analysis = { id: 2, role: 'user', source: 'board' }
  const reply = { id: 3, role: 'assistant' }
  context.syncConversationHistory([student])
  context.syncConversationHistory([student, analysis, reply])
  assert.equal(switches.length, 0)
  const next = { id: 4, role: 'user' }
  context.syncConversationHistory([student, analysis, reply, next])
  assert.deepEqual(switches, [historyPanel])
  assert.equal(rendered.at(-1).at(-1), next)
  context.currentPanel = analysisPanel
  context.syncConversationHistory([student, analysis, reply, next])
  context.sidebar.hidden = true
  context.syncConversationHistory([{ id: 5, role: 'user' }])
  assert.equal(switches.length, 1)
})
