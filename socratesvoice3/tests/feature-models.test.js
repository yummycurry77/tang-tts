import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSettings, saveSettings, featureConfig } from '../js/settings.js'

function storage(initial = {}) {
  const data = new Map(Object.entries(initial))
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) }
}

test('legacy model settings migrate and feature selections persist independently without keys', () => {
  const key = 'socrates-voice.config.v1'
  globalThis.window = { localStorage: storage({ [key]: JSON.stringify({ provider: 'cgu', baseUrl: 'https://custom.test/v1', modelId: 'legacy-model' }) }), sessionStorage: storage() }
  const settings = loadSettings()
  for (const id of ['chat', 'lesson', 'board', 'search']) assert.equal(featureConfig(settings, id).modelId, 'legacy-model')
  settings.featureConfigs.lesson = { provider: 'openai', baseUrl: 'https://api.openai.com/v1', modelId: 'lesson-model' }
  settings.featureConfigs.board.modelId = 'vision-model'
  settings.apiKey = 'cgu-secret'; settings.rememberKey = false
  saveSettings(settings)
  let loaded = loadSettings()
  assert.equal(loaded.featureConfigs.chat.modelId, 'legacy-model')
  assert.equal(loaded.featureConfigs.lesson.provider, 'openai')
  assert.equal(loaded.featureConfigs.lesson.modelId, 'lesson-model')
  assert.equal(loaded.featureConfigs.board.modelId, 'vision-model')
  assert.equal(loaded.featureConfigs.search.modelId, 'legacy-model')
  assert.equal(window.localStorage.getItem(key).includes('cgu-secret'), false)
  assert.equal(featureConfig(settings, 'chat').apiKey, 'cgu-secret')
  assert.equal(featureConfig(settings, 'lesson').apiKey, '')
  loaded = { ...loaded, provider: 'openai', apiKey: 'openai-secret', rememberKey: false }
  saveSettings(loaded)
  assert.equal(featureConfig(loaded, 'chat').apiKey, 'cgu-secret')
  assert.equal(featureConfig(loaded, 'lesson').apiKey, 'openai-secret')
})

test('Google native whiteboard request sends image and parses the reply', async () => {
  const originalWindow = globalThis.window, originalFetch = globalThis.fetch
  let request
  globalThis.window = { setTimeout, clearTimeout }
  globalThis.fetch = async (url, init) => {
    request = { url, init }
    return { ok: true, text: async () => JSON.stringify({ candidates: [{ content: { parts: [{ text: '白板內容' }] } }] }) }
  }
  try {
    const { generateVisionReply } = await import('../js/gemini-client.js')
    const text = await generateVisionReply({ provider: 'google', baseUrl: 'https://generativelanguage.googleapis.com/v1beta', modelId: 'vision-test', apiKey: 'secret' }, { image: 'data:image/png;base64,AAAA', prompt: '描述' })
    assert.equal(text, '白板內容')
    assert.equal(request.url, 'https://generativelanguage.googleapis.com/v1beta/models/vision-test:generateContent')
    assert.equal(request.init.headers['x-goog-api-key'], 'secret')
    assert.deepEqual(JSON.parse(request.init.body).contents[0].parts[1], { inline_data: { mime_type: 'image/png', data: 'AAAA' } })
  } finally { globalThis.window = originalWindow; globalThis.fetch = originalFetch }
})
