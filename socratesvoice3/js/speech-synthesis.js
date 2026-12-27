import { latexToSpeechText } from './latex-speech.js'

export function cleanSpeechText(value) {
  return String(value || '').replace(/```[\s\S]*?```/g, '').replace(/https?:\/\/\S+/g, '').replace(/[*_#>`~]/g, '').replace(/\s+/g, ' ').trim()
}

// Keep displayed source text intact; only make common leftovers easier to read aloud.
export function prepareSpeechText(value, language = 'zh-TW') {
  const input = latexToSpeechText(value, language)
  if (!String(language).toLowerCase().startsWith('zh')) return cleanSpeechText(input)
  let text = cleanSpeechText(input.replace(/(?<=\d)\s*\*\s*(?=\d)/gu, '乘以'))
  const words = { AI: '人工智慧', API: '程式介面', TTS: '文字轉語音' }
  const letters = { A: '誒', B: '比', C: '西', D: '迪', E: '伊', F: '艾弗', G: '吉', H: '艾尺', I: '愛', J: '傑', K: '開', L: '艾勒', M: '艾姆', N: '恩', O: '歐', P: '屁', Q: '丘', R: '阿爾', S: '艾絲', T: '提', U: '優', V: '維', W: '達布留', X: '艾克斯', Y: '歪', Z: '茲' }
  text = text.replace(/\b(?:AI|API|TTS)\b/giu, word => words[word.toUpperCase()])
  text = text.replace(/\b[A-Z]{2,}\b/gu, word => Array.from(word, letter => letters[letter]).join(''))
  text = text.replace(/(\d+(?:\.\d+)?)\s*[%％]/gu, '百分之$1')
  text = text.replace(/[＋+＝=×÷≥≤]/gu, symbol => ({ '+': '加上', '＋': '加上', '=': '等於', '＝': '等於', '×': '乘以', '÷': '除以', '≥': '大於或等於', '≤': '小於或等於' })[symbol])
  return text
}

export function splitSpeech(value, maxLength = 180) {
  const characters = Array.from(cleanSpeechText(value))
  const limit = Number.isFinite(maxLength) ? Math.max(1, Math.floor(maxLength)) : 180
  const chunks = []
  while (characters.length) {
    let end = Math.min(limit, characters.length)
    if (end < characters.length) {
      // Prefer a natural pause near the limit, but bound even unpunctuated text.
      for (let i = end - 1; i >= Math.floor(limit / 2); i -= 1) {
        if (/[。！？!?；;，,\s]/u.test(characters[i])) { end = i + 1; break }
      }
    }
    chunks.push(characters.splice(0, end).join(''))
  }
  return chunks
}

export function speechSynthesisSupported() {
  return typeof window !== 'undefined' && Boolean(window.speechSynthesis) && typeof SpeechSynthesisUtterance !== 'undefined'
}

/**
 * iOS Safari may ignore the first speech request if it happens after an async
 * fetch. Calling this from a user gesture unlocks the speech queue. The
 * The zero-volume utterance is intentionally silent. It must remain in the
 * queue until the real response is queued; cancelling it removes Safari's
 * user-gesture unlock and makes the later response silently fail.
 */
export function primeSpeechSynthesis(lang = 'zh-TW') {
  if (!speechSynthesisSupported()) return false
  const synthesis = window.speechSynthesis
  try {
    synthesis.resume?.()
    const unlock = new SpeechSynthesisUtterance(' ')
    unlock.lang = lang
    unlock.volume = 0
    unlock.rate = 10
    synthesis.speak(unlock)
    return true
  } catch {
    return false
  }
}

export function createSpeaker({ getVoice, getRate, getLang, onStart, onEnd, onError, onChunkStart, onChunkEnd }) {
  let stopped = false
  let queue = []
  let index = 0
  let runId = 0
  let watchdog = 0
  const speakNext = (currentRun) => {
    if (stopped || currentRun !== runId) return
    if (index >= queue.length) { window.clearTimeout(watchdog); onEnd?.(); return }
    const chunkIndex = index
    const chunkText = queue[chunkIndex]
    // A new deadline for every chunk avoids cutting off a long, progressing queue.
    window.clearTimeout(watchdog)
    const deadline = Math.max(30000, Array.from(chunkText).length * 1000 + 10000)
    watchdog = window.setTimeout(() => {
      if (currentRun !== runId) return
      stopped = true
      runId += 1
      window.speechSynthesis.cancel()
      onError?.('speech-timeout')
    }, deadline)
    const utterance = new SpeechSynthesisUtterance(chunkText)
    utterance.lang = getLang()
    utterance.rate = getRate()
    utterance.volume = 1
    const voice = getVoice()
    if (voice) utterance.voice = voice
    utterance.onstart = () => {
      if (currentRun !== runId) return
      onChunkStart?.({ text: chunkText, index: chunkIndex, total: queue.length })
      if (chunkIndex === 0) onStart?.({ text: chunkText, index: chunkIndex, total: queue.length })
    }
    utterance.onend = () => {
      if (currentRun !== runId) return
      onChunkEnd?.({ text: chunkText, index: chunkIndex, total: queue.length })
      index += 1
      speakNext(currentRun)
    }
    utterance.onerror = (event) => { if (currentRun === runId) { window.clearTimeout(watchdog); stopped = true; runId += 1; onError?.(event.error || 'speech-error') } }
    window.speechSynthesis.speak(utterance)
  }
  return {
    speak(text) { runId += 1; const currentRun = runId; stopped = false; queue = splitSpeech(prepareSpeechText(text, getLang())); index = 0; if (!speechSynthesisSupported()) { onError?.('unsupported'); return } window.speechSynthesis.resume?.(); window.clearTimeout(watchdog); if (queue.length) speakNext(currentRun); else onEnd?.() },
    stop() { runId += 1; stopped = true; queue = []; index = 0; window.clearTimeout(watchdog); window.speechSynthesis?.cancel?.() },
  }
}

