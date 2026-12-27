import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

test('whiteboard mode uses three buttons and publishes the selected mode', async () => {
  const html = await readFile(new URL('../board.html', import.meta.url), 'utf8')
  assert.match(html, /id="conversationMode".*role="group"/)
  assert.deepEqual([...html.matchAll(/data-mode="(general|guided|socratic)"/g)].map(match => match[1]), ['general', 'socratic', 'guided'])
})

test('whiteboard uses one toggle button for recording and pausing', async () => {
  const html = await readFile(new URL('../board.html', import.meta.url), 'utf8')
  assert.equal(html.includes('id="voiceRecordButton"'), false)
  assert.equal(html.includes('id="voicePauseButton"'), false)
  assert.equal(html.includes('id="voiceToggleButton"'), true)
  const script = await readFile(new URL('../js/board.js', import.meta.url), 'utf8')
  assert.equal(script.includes('voice-stop-request'), true)
  assert.equal(script.includes('voice-start-request'), true)
})

test('whiteboard no longer renders the fixed-board control', async () => {
  const html = await readFile(new URL('../board.html', import.meta.url), 'utf8')
  assert.equal(html.includes('fixedBoardLabel'), false)
  assert.equal(html.includes('固定白板'), false)
})

test('whiteboard drawing tools are visible and the pen is active at startup', async () => {
  const html = await readFile(new URL('../board.html', import.meta.url), 'utf8')
  assert.doesNotMatch(html, /whiteboardToolsToggle/)
  assert.match(html, /class="icon-button active" data-tool="pen"/)
  const script = await readFile(new URL('../js/board.js', import.meta.url), 'utf8')
  assert.match(script, /let activeTool = "pen"/)
  assert.match(html, /id="penWidth"/)
})

test('clearing the whiteboard conversation also clears the AI-message history immediately', async () => {
  const html = await readFile(new URL('../js/board.js', import.meta.url), 'utf8')
  const clearHandlerStart = html.indexOf('clearConversationBtn.addEventListener')
  const clearHandlerEnd = html.indexOf('});', clearHandlerStart)
  const clearHandler = html.slice(clearHandlerStart, clearHandlerEnd)
  assert.ok(clearHandler.includes('clearQuestionHistory();'))
  assert.equal(html.includes('socrates.board.question-history-clear'), true)
})

test('whiteboard drawing toolbar includes pen, stroke eraser, selection, pan, and four colors', async () => {
  const html = await readFile(new URL('../board.html', import.meta.url), 'utf8')
  assert.equal(html.includes('id="colorPicker"'), false)
  assert.equal(html.includes('id="widthSlider"'), false)
  assert.equal(html.includes('id="widthValue"'), false)
  assert.match(html, /data-tool="pan"/)
  for (const tool of ['eraser', 'line', 'rect', 'circle', 'ellipse']) {
    assert.equal(html.includes(`data-tool="${tool}"`), false)
  }
  assert.equal((html.match(/data-color="#/g) || []).length, 4)
  assert.equal(html.includes('data-color="#dc2626"'), true)
  assert.equal(html.includes('data-color="#1d4ed8"'), true)
  assert.equal(html.includes('data-color="#15803d"'), true)
})
