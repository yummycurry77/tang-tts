import test from 'node:test'
import assert from 'node:assert/strict'

function storage() {
  const values = new Map()
  return { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value) }
}

test('provider keys and remember choices remain independent when switching', async () => {
  const previous = globalThis.window
  globalThis.window = { localStorage: storage(), sessionStorage: storage() }
  try {
    const { loadSettings, saveSettings, storedApiKey, isKeyRemembered, clearStoredKey } = await import(`../js/settings.js?provider-test=${Date.now()}`)
    let settings = { ...loadSettings(), provider: 'google', apiKey: 'google-key', rememberKey: false }
    saveSettings(settings)
    settings = { ...settings, provider: 'openai', apiKey: 'openai-key', rememberKey: true }
    saveSettings(settings)
    assert.equal(storedApiKey('google'), 'google-key')
    assert.equal(isKeyRemembered('google'), false)
    assert.equal(storedApiKey('openai'), 'openai-key')
    assert.equal(isKeyRemembered('openai'), true)
    settings = { ...settings, provider: 'google', apiKey: storedApiKey('google'), rememberKey: isKeyRemembered('google') }
    saveSettings(settings)
    assert.equal(isKeyRemembered('openai'), true)
    clearStoredKey('google')
    assert.equal(storedApiKey('google'), '')
    assert.equal(storedApiKey('openai'), 'openai-key')
  } finally { globalThis.window = previous }
})

test('OpenAI and Google selections send requests to their configured services', async () => {
  const oldWindow = globalThis.window, oldFetch = globalThis.fetch
  const requests = []
  globalThis.window = { setTimeout, clearTimeout }
  globalThis.fetch = async (url, init) => {
    requests.push({ url, init })
    return { ok: true, text: async () => JSON.stringify({ choices: [{ message: { content: '你好。' } }] }) }
  }
  try {
    const { generateReply } = await import('../js/gemini-client.js')
    for (const [provider, baseUrl] of [['openai', 'https://api.openai.com/v1'], ['google', 'https://generativelanguage.googleapis.com/v1beta/openai']]) {
      const result = await generateReply({ provider, baseUrl, apiKey: `${provider}-key`, modelId: 'test-model' }, [{ role: 'user', content: '你好' }], { mode: 'general' })
      assert.equal(result, '你好。')
      const request = requests.at(-1)
      assert.equal(request.url, `${baseUrl}/chat/completions`)
      assert.equal(request.init.headers.Authorization, `Bearer ${provider}-key`)
      const body = JSON.parse(request.init.body)
      assert.equal(body.model, 'test-model')
      if (provider === 'openai') {
        assert.equal(body.max_completion_tokens, 512)
        assert.equal('max_tokens' in body, false)
        assert.equal('temperature' in body, false)
      } else {
        assert.equal(body.max_tokens, 512)
        assert.equal(body.temperature, 0.6)
      }
    }
  } finally { globalThis.window = oldWindow; globalThis.fetch = oldFetch }
})

test('OpenAI guided and structured requests use compatible completion parameters', async () => {
  const oldWindow = globalThis.window, oldFetch = globalThis.fetch
  const bodies = []
  globalThis.window = { setTimeout, clearTimeout }
  globalThis.fetch = async (_url, init) => {
    bodies.push(JSON.parse(init.body))
    return { ok: true, text: async () => JSON.stringify({ choices: [{ message: { content: '回覆' } }] }) }
  }
  try {
    const { generateGuidedReply, generateStructuredText } = await import('../js/gemini-client.js')
    const config = { provider: 'openai', apiKey: 'key', modelId: 'test-model' }
    const messages = [{ role: 'user', content: '你好' }]
    await generateGuidedReply(config, messages)
    await generateStructuredText(config, messages, { system: '請回答', maxTokens: 900 })
    assert.deepEqual(bodies.map(body => body.max_completion_tokens), [1100, 900])
    for (const body of bodies) {
      assert.equal('max_tokens' in body, false)
      assert.equal('temperature' in body, false)
    }
  } finally { globalThis.window = oldWindow; globalThis.fetch = oldFetch }
})
