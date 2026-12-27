import test from 'node:test'
import assert from 'node:assert/strict'
import { cleanSpeechText, createSpeaker, prepareSpeechText, primeSpeechSynthesis, splitSpeech } from '../js/speech-synthesis.js'

test('speech text strips markdown and urls while preserving readable text', () => {
  assert.equal(cleanSpeechText('**你好**，請看 https://example.com。'), '你好，請看')
})

test('long speech is split at punctuation', () => {
  const chunks = splitSpeech('第一句。第二句！第三句？', 5)
  assert.equal(chunks.length, 3)
  assert.ok(chunks.every((chunk) => chunk.length <= 8))
})

test('speech queue can be primed and invoked through the browser synthesis API', () => {
  const oldWindow = globalThis.window
  const oldUtterance = globalThis.SpeechSynthesisUtterance
  const spoken = []
  globalThis.SpeechSynthesisUtterance = class {
    constructor(text) { this.text = text }
  }
  globalThis.window = {
    setTimeout,
    clearTimeout,
    speechSynthesis: {
      speak(utterance) { spoken.push(utterance) },
      cancel() {},
      resume() {},
    },
  }
  try {
    assert.equal(primeSpeechSynthesis('zh-TW'), true)
    const speaker = createSpeaker({ getVoice: () => null, getRate: () => 0.9, getLang: () => 'zh-TW' })
    speaker.speak('測試朗讀。')
    assert.equal(spoken.length, 2)
    assert.equal(spoken[0].volume, 0)
    assert.equal(spoken[1].volume, 1)
    speaker.stop()
  } finally {
    globalThis.window = oldWindow
    globalThis.SpeechSynthesisUtterance = oldUtterance
  }
})


test('splits very long unpunctuated speech without losing text or Unicode characters', () => {
  const input = '這是一段很長的句子'.repeat(30) + '😀最後一句！！！'
  const chunks = splitSpeech(input, 60)
  assert.ok(chunks.length > 1)
  assert.ok(chunks.every(chunk => Array.from(chunk).length <= 60))
  assert.equal(chunks.join(''), cleanSpeechText(input))
  assert.equal(chunks.some(chunk => /[\uD800-\uDBFF]$/u.test(chunk)), false)
})

test('browser playback resets its deadline as each chunk finishes', () => {
  const oldWindow = globalThis.window
  const oldUtterance = globalThis.SpeechSynthesisUtterance
  const spoken = [], timers = new Map()
  let timerId = 0, completed = 0
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text } }
  globalThis.window = {
    setTimeout(callback, ms) { const id = ++timerId; timers.set(id, { callback, ms }); return id },
    clearTimeout(id) { timers.delete(id) },
    speechSynthesis: { speak(utterance) { spoken.push(utterance) }, cancel() {}, resume() {} },
  }
  try {
    const input = '長篇內容'.repeat(100)
    const speaker = createSpeaker({ getVoice: () => null, getRate: () => 0.7, getLang: () => 'zh-TW', onEnd: () => completed++ })
    speaker.speak(input)
    let currentTimer = timerId
    for (let index = 0; index < 3; index++) {
      assert.ok(timers.get(currentTimer).ms >= 30000)
      spoken[index].onstart()
      spoken[index].onend()
      if (completed) break
      assert.equal(timers.has(currentTimer), false)
      assert.ok(timerId > currentTimer)
      currentTimer = timerId
    }
    assert.equal(completed, 1)
    assert.equal(spoken.map(item => item.text).join(''), input)
    assert.equal(timers.size, 0)
  } finally {
    globalThis.window = oldWindow
    globalThis.SpeechSynthesisUtterance = oldUtterance
  }
})

test('Chinese speech expands common acronyms and math into spoken Chinese', () => {
  assert.equal(prepareSpeechText('AI、API 和 GPT，2+3=5，成功率 25%。', 'zh-TW'), '人工智慧、程式介面 和 吉屁提，2加上3等於5，成功率 百分之25。')
  assert.equal(prepareSpeechText('3*4 ≥ 10', 'zh-TW'), '3乘以4 大於或等於 10')
  assert.equal(prepareSpeechText('NASA and AI', 'en-US'), 'NASA and AI')
})
