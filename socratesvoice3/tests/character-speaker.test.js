import test from 'node:test'
import assert from 'node:assert/strict'
import { avatarCharacter, createTangSpeaker, createCharacterSpeaker, pcmFromWav } from '../js/character-speaker.js'

const tick = () => new Promise(resolve => setImmediate(resolve))

function environment(t) {
  const saved = Object.fromEntries(['fetch', 'window'].map(key => [key, globalThis[key]]))
  const audios = [], requests = [], browserSpoken = []
  globalThis.window = { clearTimeout, speechSynthesis: { cancel() {}, resume() {}, speak(value) { browserSpoken.push(value) } },
    AudioContext: class {
      state = 'running'
      destination = {}
      resume() { return Promise.resolve() }
      createBuffer(channels, frames, sampleRate) { return { channels, frames, sampleRate, copyToChannel() {} } }
      createBufferSource() {
        const source = { connect() {}, disconnect() {}, start() { this.started = true }, stop() { this.stopped = true } }
        audios.push(source)
        return source
      }
    },
  }
  globalThis.fetch = async (url, options) => {
    requests.push({ url, ...options })
    return { ok: true, headers: new Headers({ 'Content-Type': 'application/json' }), json: async () => ({wav:fixtureWav()}) }
  }
  t.after(() => { Object.assign(globalThis, saved) })
  return { audios, requests, browserSpoken }
}

test('Tang uses tanggelad art and only the local speech endpoint', async t => {
  const env = environment(t)
  const events = []
  const speaker = createCharacterSpeaker({ getCharacter: () => 'tang', getRate: () => 0.9,
    onStart: () => events.push('start'), onEnd: () => events.push('end') })
  const done = speaker.speak('歡迎。')
  await tick()
  assert.equal(avatarCharacter('tang'), 'tanggelad')
  assert.equal(env.requests[0].url, '/api/tang-tts')
  assert.deepEqual(JSON.parse(env.requests[0].body), { text: '歡迎。', speed: 0.9 })
  assert.equal(env.browserSpoken.length, 0)
  env.audios[0].onended()
  await done
  assert.deepEqual(events, ['start', 'end'])
  assert.equal(env.audios[0].buffer.sampleRate, 22050)
  assert.equal(env.audios[0].started, true)
})

test('stop pauses audio, aborts the prefetched request and never plays the next chunk', async t => {
  const env = environment(t)
  const fetchFirst = globalThis.fetch
  let respond
  globalThis.fetch = (url, options) => {
    if (!env.requests.length) return fetchFirst(url, options)
    env.requests.push({ url, ...options })
    return new Promise(resolve => { respond = resolve })
  }
  let ended = 0
  const speaker = createTangSpeaker({ getRate: () => 1, onEnd: () => ended++ })
  const done = speaker.speak('第一句。'.repeat(30))
  await tick()
  assert.deepEqual(env.requests.map(request => JSON.parse(request.body).text.length), [4, 60])
  assert.equal(env.audios[0].started, true)
  speaker.stop()
  await done
  respond({ ok: true, headers: new Headers({ 'Content-Type': 'application/json' }), json: async () => ({wav:fixtureWav()}) })
  await tick()
  assert.equal(env.audios[0].stopped, true)
  assert.equal(env.requests[1].signal.aborted, true)
  assert.equal(env.requests.length, 2)
  assert.equal(env.audios.length, 1)
  assert.equal(ended, 0)
})

test('a late response from a cancelled synthesis never plays', async t => {
  const env = environment(t)
  let respond
  globalThis.fetch = () => new Promise(resolve => { respond = resolve })
  const speaker = createTangSpeaker({ getRate: () => 1 })
  const done = speaker.speak('過期的句子。')
  await tick()
  speaker.stop()
  respond({ ok: true, headers: new Headers({ 'Content-Type': 'application/json' }), json: async () => ({wav:fixtureWav()}) })
  await done
  assert.equal(env.audios.length, 0)
})

test('a static host or unavailable TTS reports an error instead of using another voice', async t => {
  environment(t)
  globalThis.fetch = async () => ({ ok: false })
  const errors = []
  const speaker = createTangSpeaker({ getRate: () => 1, onError: error => errors.push(error) })
  await speaker.speak('測試。')
  assert.match(errors[0], /本機啟動檔/)
})

function fixtureWav() {
  const data = Buffer.alloc(52)
  data.write('RIFF', 0); data.writeUInt32LE(44, 4); data.write('WAVEfmt ', 8)
  data.writeUInt32LE(16, 16); data.writeUInt16LE(1, 20); data.writeUInt16LE(1, 22)
  data.writeUInt32LE(22050, 24); data.writeUInt32LE(44100, 28)
  data.writeUInt16LE(2, 32); data.writeUInt16LE(16, 34)
  data.write('data', 36); data.writeUInt32LE(8, 40)
  ;[-32768, 0, 16384, 32767].forEach((value, i) => data.writeInt16LE(value, 44 + i * 2))
  return data.toString('base64')
}

test('PCM conversion preserves signed samples and model sample rate', () => {
  const pcm = pcmFromWav(fixtureWav())
  assert.equal(pcm.sampleRate, 22050)
  assert.deepEqual([...pcm.channels[0]], [-1, 0, 0.5, 32767 / 32768])
  assert.throws(() => pcmFromWav(Buffer.from('invalid').toString('base64')), /WAV/)
  const truncated = Buffer.from(fixtureWav(), 'base64').subarray(0, 50)
  assert.throws(() => pcmFromWav(truncated.toString('base64')), /不完整/)
})

test('Rocky uses browser speech and never calls the Tang TTS endpoint', t => {
  const env = environment(t)
  const original = globalThis.SpeechSynthesisUtterance
  globalThis.SpeechSynthesisUtterance = class { constructor(text) { this.text = text } }
  window.setTimeout = setTimeout
  t.after(() => { globalThis.SpeechSynthesisUtterance = original })
  const speaker = createCharacterSpeaker({ getCharacter: () => 'rocky', getRate: () => 0.9,
    getLang: () => 'zh-TW', getVoice: () => null })
  speaker.speak('你好，我是 Rocky。')
  assert.equal(avatarCharacter('rocky'), 'rocky')
  assert.equal(env.browserSpoken.length, 1)
  assert.equal(env.browserSpoken[0].text, '你好，我是 Rocky。')
  assert.equal(env.requests.length, 0)
  speaker.stop()
})

test('Tang plays every bounded chunk of a long unpunctuated reply in order', async t => {
  const env = environment(t)
  const input = '這是一段沒有標點的長句'.repeat(18) + '最後結束'
  let ended = 0
  const speaker = createTangSpeaker({ getRate: () => 0.9, onEnd: () => ended++ })
  const done = speaker.speak(input)
  for (let i = 0; i < 1 + Math.ceil((Array.from(input).length - 24) / 60); i++) {
    await tick()
    assert.ok(env.audios[i]?.started)
    env.audios[i].onended()
  }
  await done
  const chunks = env.requests.map(request => JSON.parse(request.body).text)
  assert.equal(chunks.join(''), input)
  assert.ok(chunks.every(chunk => Array.from(chunk).length <= 60))
  assert.equal(ended, 1)
})

test('Tang sends Chinese spoken forms to the TTS service', async t => {
  const env = environment(t)
  const speaker = createTangSpeaker({ getRate: () => 1, getLang: () => 'zh-TW' })
  const done = speaker.speak('AI 和 GPT 的準確率是 90%。')
  await tick()
  assert.equal(JSON.parse(env.requests[0].body).text, '人工智慧 和 吉屁提 的準確率是 百分之90。')
  env.audios[0].onended()
  await done
})
