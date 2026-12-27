import test from 'node:test'
import assert from 'node:assert/strict'
import { loadSettings, saveSettings } from '../js/settings.js'

function storage() {
  const data = new Map()
  return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)) }
}

function setup(saved) {
  globalThis.window = { localStorage: storage(), sessionStorage: storage() }
  if (saved) window.localStorage.setItem('socrates-voice.config.v1', JSON.stringify(saved))
}

test('guided thinking is the default for new and legacy default settings', () => {
  setup()
  assert.equal(loadSettings().mode, 'guided')
  setup({ mode: 'socratic', language: 'en-US' })
  assert.equal(loadSettings().mode, 'guided')
  assert.equal(loadSettings().language, 'en-US')
  setup({ mode: 'general' })
  assert.equal(loadSettings().mode, 'general')
})

test('a mode selected after the update survives reloading', () => {
  setup()
  for (const mode of ['socratic', 'general', 'guided']) {
    saveSettings({ ...loadSettings(), mode })
    assert.equal(loadSettings().mode, mode)
  }
})
