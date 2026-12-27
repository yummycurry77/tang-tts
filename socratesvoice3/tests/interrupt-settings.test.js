import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSettings, saveSettings } from '../js/settings.js'

function storage() {
  const data = new Map()
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) }
}

test('interruption mode defaults off and survives saving and reloading', () => {
  globalThis.window = { localStorage: storage(), sessionStorage: storage() }
  const settings = loadSettings()
  assert.equal(settings.interruptMode, false)
  saveSettings({ ...settings, interruptMode: false })
  assert.equal(loadSettings().interruptMode, false)
  saveSettings({ ...loadSettings(), interruptMode: true })
  assert.equal(loadSettings().interruptMode, true)
})


test('legacy settings adopt the new default once, while an explicit new choice persists', () => {
  globalThis.window = { localStorage: storage(), sessionStorage: storage() }
  window.localStorage.setItem('socrates-voice.config.v1', JSON.stringify({ interruptMode: true, mode: 'guided' }))
  const settings = loadSettings()
  assert.equal(settings.interruptMode, false)
  assert.equal(settings.mode, 'guided')
  saveSettings({ ...settings, interruptMode: true })
  assert.equal(loadSettings().interruptMode, true)
  saveSettings({ ...loadSettings(), interruptMode: false })
  assert.equal(loadSettings().interruptMode, false)
})
