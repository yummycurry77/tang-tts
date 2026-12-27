import { CHARACTERS } from '../avatar/characters.config.js'

export const PROVIDERS = [
  { id: 'openai', label: 'OpenAI', defaultBaseUrl: 'https://api.openai.com/v1', hint: '支援 OpenAI 相容的 /models 與 /chat/completions。', disabled: false },
  { id: 'xai', label: 'Grok（xAI）', defaultBaseUrl: 'https://api.x.ai/v1', hint: '以 xAI 的 OpenAI 相容 API 為基線。', disabled: false },
  { id: 'google', label: 'Google AI Studio', defaultBaseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai', hint: '可使用 OpenAI 相容 endpoint；也支援 Gemini 原生 generateContent。', disabled: false },
  { id: 'cgu', label: 'CGU', defaultBaseUrl: 'https://air.cgu.edu.tw/cgullmapi/v1', hint: 'CGU API；請依服務契約確認 CORS 與可用模型。', disabled: false },
]

export const DEFAULTS = {
  google: 'gemini-flash-lite-latest',
  cgu: 'gemma-4-26b-a4b-it',
}

export const DEFAULT_BROWSER_VOICE = '__google_zh_tw_default__'

export function resolveBrowserVoice(voices, selected, language) {
  if (selected === DEFAULT_BROWSER_VOICE) {
    if (String(language).toLowerCase() !== 'zh-tw') return null
    return voices.find(voice => voice.lang?.toLowerCase() === 'zh-tw' && /google/i.test(voice.name || '')) || null
  }
  return voices.find(voice => voice.name === selected) || null
}

const CONFIG_KEY = 'socrates-voice.config.v1'
const SESSION_KEYS = 'socrates-voice.api-keys.session.v1'
const PERSISTED_KEYS = 'socrates-voice.api-keys.local.v1'
const CONSENT_KEY = 'socrates-voice.consent.v1'
// Unremembered keys stay in this page's memory when switching providers.
const memoryKeys = new Map()
export const FEATURE_IDS = ['chat', 'lesson', 'board', 'search']

export function featureConfigsFrom(saved) {
  const legacyId = PROVIDERS.some(p => p.id === saved.provider) ? saved.provider : 'google'
  const fallback = { provider: legacyId, baseUrl: saved.baseUrl || providerFor(legacyId).defaultBaseUrl, modelId: saved.modelId || DEFAULTS[legacyId] || '', reasoningEffort: saved.reasoningEffort || 'medium' }
  return Object.fromEntries(FEATURE_IDS.map(id => {
    const item = saved.featureConfigs?.[id]
    if (!item || !PROVIDERS.some(p => p.id === item.provider)) return [id, { ...fallback }]
    return [id, { provider: item.provider, baseUrl: typeof item.baseUrl === 'string' ? item.baseUrl : providerFor(item.provider).defaultBaseUrl, modelId: typeof item.modelId === 'string' ? item.modelId : (DEFAULTS[item.provider] || ''), reasoningEffort: item.reasoningEffort || 'medium' }]
  }))
}

export function featureConfig(settings, feature) {
  const selected = settings.featureConfigs[feature]
  return { ...selected, apiKey: selected.provider === settings.provider ? settings.apiKey : storedApiKey(selected.provider) }
}

function readJson(storage, key, fallback) {
  try {
    const value = storage.getItem(key)
    return value ? JSON.parse(value) : fallback
  } catch { return fallback }
}

export function providerFor(id) { return PROVIDERS.find((item) => item.id === id) || PROVIDERS[2] }

export function storedApiKey(providerId) {
  if (memoryKeys.has(providerId)) return memoryKeys.get(providerId)
  const persisted = readJson(window.localStorage, PERSISTED_KEYS, {})
  if (typeof persisted[providerId] === 'string') return persisted[providerId]
  const session = readJson(window.sessionStorage, SESSION_KEYS, {})
  return typeof session[providerId] === 'string' ? session[providerId] : ''
}

export function isKeyRemembered(providerId) {
  const keys = readJson(window.localStorage, PERSISTED_KEYS, {})
  return typeof keys[providerId] === 'string' && Boolean(keys[providerId])
}

export function loadSettings() {
  const saved = readJson(window.localStorage, CONFIG_KEY, {})
  const id = PROVIDERS.some((provider) => provider.id === saved.provider) ? saved.provider : 'google'
  const provider = providerFor(id)
  const persisted = readJson(window.localStorage, PERSISTED_KEYS, {})
  const session = readJson(window.sessionStorage, SESSION_KEYS, {})
  return {
    provider: id,
    apiKey: typeof persisted[id] === 'string' ? persisted[id] : (typeof session[id] === 'string' ? session[id] : ''),
    baseUrl: typeof saved.baseUrl === 'string' && saved.baseUrl ? saved.baseUrl : provider.defaultBaseUrl,
    modelId: typeof saved.modelId === 'string' && saved.modelId ? saved.modelId : DEFAULTS[id] || '',
    rememberKey: isKeyRemembered(id),
    language: saved.language === 'en-US' ? 'en-US' : 'zh-TW',
    recognitionMode: saved.recognitionModeDefaultBrowser === true && saved.recognitionMode === 'local' ? 'local' : 'browser',
    voiceName: saved.defaultGoogleVoice === true && typeof saved.voiceName === 'string' ? saved.voiceName : DEFAULT_BROWSER_VOICE,
    rate: saved.rateDefaultOne === true && Number.isFinite(saved.rate) ? Math.min(1.2, Math.max(0.7, saved.rate)) : 1,
    mode: ['general', 'guided'].includes(saved.mode) || (saved.mode === 'socratic' && saved.modeDefaultGuided === true) ? saved.mode : 'guided',
    interruptMode: saved.interruptModeDefaultOff === true && saved.interruptMode === true,
    character: Object.hasOwn(CHARACTERS, saved.character) ? saved.character : 'human',
    reasoningEffort: ['low', 'medium', 'high'].includes(saved.reasoningEffort) ? saved.reasoningEffort : 'medium',
    featureConfigs: featureConfigsFrom(saved),
    searchApiKey: typeof persisted.search === 'string' ? persisted.search : (typeof session.search === 'string' ? session.search : ''),
    searchEngineId: typeof saved.searchEngineId === 'string' ? saved.searchEngineId : '',
    rememberSearchKey: saved.rememberSearchKey === true,
  }
}

export function saveSettings(settings) {
  if (settings.apiKey) memoryKeys.set(settings.provider, settings.apiKey)
  else memoryKeys.delete(settings.provider)
  const safe = {
    provider: settings.provider, baseUrl: settings.baseUrl, modelId: settings.modelId,
    rememberKey: settings.rememberKey, language: settings.language, voiceName: settings.voiceName, defaultGoogleVoice: true,
    recognitionMode: settings.recognitionMode === 'local' ? 'local' : 'browser', recognitionModeDefaultBrowser: true,
    rate: settings.rate, rateDefaultOne: true, mode: settings.mode, modeDefaultGuided: true, character: settings.character, reasoningEffort: settings.reasoningEffort,
    interruptMode: settings.interruptMode === true, interruptModeDefaultOff: true,
    searchEngineId: settings.searchEngineId, rememberSearchKey: settings.rememberSearchKey,
    featureConfigs: featureConfigsFrom(settings),
  }
  try { window.localStorage.setItem(CONFIG_KEY, JSON.stringify(safe)) } catch { /* private mode: memory only */ }
  try {
    const keys = readJson(window.sessionStorage, SESSION_KEYS, {})
    if (settings.rememberKey && settings.apiKey) keys[settings.provider] = settings.apiKey
    else delete keys[settings.provider]
    if (settings.rememberSearchKey && settings.searchApiKey) keys.search = settings.searchApiKey
    else delete keys.search
    window.sessionStorage.setItem(SESSION_KEYS, JSON.stringify(keys))
  } catch { /* private mode: memory only */ }
  try {
    const keys = readJson(window.localStorage, PERSISTED_KEYS, {})
    if (settings.rememberKey && settings.apiKey) keys[settings.provider] = settings.apiKey
    else delete keys[settings.provider]
    if (settings.rememberSearchKey && settings.searchApiKey) keys.search = settings.searchApiKey
    else delete keys.search
    window.localStorage.setItem(PERSISTED_KEYS, JSON.stringify(keys))
  } catch { /* private mode: memory only */ }
}

export function clearStoredKey(providerId) {
  memoryKeys.delete(providerId)
  try {
    const keys = readJson(window.sessionStorage, SESSION_KEYS, {})
    delete keys[providerId]
    window.sessionStorage.setItem(SESSION_KEYS, JSON.stringify(keys))
  } catch { /* ignore storage errors */ }
  try {
    const keys = readJson(window.localStorage, PERSISTED_KEYS, {})
    delete keys[providerId]
    window.localStorage.setItem(PERSISTED_KEYS, JSON.stringify(keys))
  } catch { /* ignore storage errors */ }
}

export function hasConsent() {
  try { return window.localStorage.getItem(CONSENT_KEY) === 'yes' } catch { return false }
}

export function saveConsent() {
  try { window.localStorage.setItem(CONSENT_KEY, 'yes') } catch { /* ignore storage errors */ }
}

