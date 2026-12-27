import test from 'node:test'
import assert from 'node:assert/strict'
import { DEFAULT_BROWSER_VOICE, loadSettings, resolveBrowserVoice, saveSettings } from '../js/settings.js'

function storage() {
  const data = new Map()
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) }
}

test('the default prefers Google Taiwan Mandarin and falls back to system voice', () => {
  const taiwan = { name: 'Google 國語（臺灣）', lang: 'zh-TW' }
  const voices = [
    { name: 'Google 普通话', lang: 'zh-CN' },
    { name: 'Microsoft Taiwan', lang: 'zh-TW' },
    taiwan,
  ]
  assert.equal(resolveBrowserVoice(voices, DEFAULT_BROWSER_VOICE, 'zh-TW'), taiwan)
  assert.equal(resolveBrowserVoice(voices.slice(0, 2), DEFAULT_BROWSER_VOICE, 'zh-TW'), null)
  assert.equal(resolveBrowserVoice(voices, DEFAULT_BROWSER_VOICE, 'en-US'), null)
  assert.equal(resolveBrowserVoice(voices, 'Microsoft Taiwan', 'zh-TW'), voices[1])
  assert.equal(resolveBrowserVoice(voices, '', 'zh-TW'), null)
})

test('legacy settings adopt the new default once and later voice choices persist', () => {
  globalThis.window = { localStorage: storage(), sessionStorage: storage() }
  window.localStorage.setItem('socrates-voice.config.v1', JSON.stringify({ voiceName: 'old voice', character: 'cat' }))
  let settings = loadSettings()
  assert.equal(settings.voiceName, DEFAULT_BROWSER_VOICE)
  assert.equal(settings.character, 'cat')
  saveSettings({ ...settings, voiceName: 'Microsoft Taiwan' })
  assert.equal(loadSettings().voiceName, 'Microsoft Taiwan')
  saveSettings({ ...loadSettings(), voiceName: '' })
  assert.equal(loadSettings().voiceName, '')
})
