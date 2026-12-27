import { createSpeaker, prepareSpeechText, splitSpeech } from './speech-synthesis.js?v=chinese-speech-20261202'
import { speechEnvelope } from '../avatar/mouth-motion.js'

export const avatarCharacter = (character) => character === 'tang' ? 'tanggelad' : character

// The model returns PCM16 WAV. Parse it directly so playback does not depend
// on the browser media element's supported containers or data-URL handling.
export function pcmFromWav(base64) {
  const bytes = Uint8Array.from(atob(base64), char => char.charCodeAt(0))
  const view = new DataView(bytes.buffer)
  const tag = offset => String.fromCharCode(...bytes.subarray(offset, offset + 4))
  if (bytes.length < 12 || tag(0) !== 'RIFF' || tag(8) !== 'WAVE') throw new Error('語音資料不是有效的 WAV。')
  let format = null, data = null
  for (let offset = 12; offset + 8 <= bytes.length;) {
    const size = view.getUint32(offset + 4, true)
    const start = offset + 8
    if (start + size > bytes.length) throw new Error('語音資料不完整。')
    if (tag(offset) === 'fmt ' && size >= 16) {
      format = { code: view.getUint16(start, true), channels: view.getUint16(start + 2, true),
        sampleRate: view.getUint32(start + 4, true), bits: view.getUint16(start + 14, true) }
    }
    if (tag(offset) === 'data') data = { start, size }
    offset = start + size + (size % 2)
  }
  if (!format || !data || format.code !== 1 || format.bits !== 16 ||
      format.channels < 1 || format.channels > 2 || !format.sampleRate ||
      data.size < 2 * format.channels || data.size % (2 * format.channels)) {
    throw new Error('語音資料必須是完整的 PCM16 WAV。')
  }
  const frames = data.size / (2 * format.channels)
  const channels = Array.from({ length: format.channels }, () => new Float32Array(frames))
  for (let frame = 0; frame < frames; frame += 1) {
    for (let channel = 0; channel < channels.length; channel += 1) {
      channels[channel][frame] = view.getInt16(data.start + 2 * (frame * channels.length + channel), true) / 32768
    }
  }
  return { channels, sampleRate: format.sampleRate, frames }
}

function splitTangSpeech(text) {
  const opening = Array.from(text).slice(0, 24).join('')
  const first = opening.match(/^.*?[。！？!?]/u)?.[0] || splitSpeech(text, 24)[0]
  return first ? [first, ...splitSpeech(text.slice(first.length), 60)] : []
}

export function createTangSpeaker(options) {
  let run = 0
  let controller = null
  let source = null
  let context = null
  let finishPlayback = null

  function stop() {
    run += 1
    controller?.abort()
    controller = null
    if (source) {
      source.onended = null
      source.stop()
      source.disconnect()
      source = null
      options.onAudioEnd?.()
    }
    finishPlayback?.()
    finishPlayback = null
  }

  function prime() {
    const Context = window.AudioContext || window.webkitAudioContext
    if (!Context) return Promise.reject(new Error('此瀏覽器不支援 Web Audio，請使用 Chrome 或 Safari。'))
    if (!context || context.state === 'closed') context = new Context()
    return context.resume()
  }

  async function requestChunk(text) {
    const request = new AbortController()
    controller = request
    const timeout = setTimeout(() => request.abort(), 60000)
    try {
      const response = await fetch('/api/tang-tts', {
        method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json', 'X-Tang-Visemes': '1' },
        body: JSON.stringify({ text, speed: options.getRate() }),
        signal: request.signal,
      })
      if (!response.ok || !response.headers.get('Content-Type')?.includes('application/json')) {
        throw new Error('湯校長語音服務無法使用，請以本機啟動檔開啟網站。')
      }
      const payload = await response.json()
      if (typeof payload.wav !== 'string' || !payload.wav) throw new Error('語音資料不完整，請重試。')
      return { wav: payload.wav, cues: Array.isArray(payload.cues) ? payload.cues : null }
    } catch (error) {
      // Playback may still be running when the next request fails.
      return { error }
    } finally {
      clearTimeout(timeout)
      if (controller === request) controller = null
    }
  }

  async function speak(text) {
    stop()
    const current = run
    options.onPreparing?.()
    const chunks = splitTangSpeech(prepareSpeechText(text, options.getLang?.() || 'zh-TW'))
    try {
      // Resume synchronously from a click, before any network request.
      let unlockTimer
      try {
        await Promise.race([prime(), new Promise((_, reject) => {
          unlockTimer = setTimeout(() => reject(new Error('請按「試聽」或「重新朗讀」以啟用音訊播放。')), 5000)
        })])
      } finally { clearTimeout(unlockTimer) }
      if (current !== run) return
      let next = chunks.length ? requestChunk(chunks[0]) : null
      for (let index = 0; index < chunks.length; index += 1) {
        const { wav, cues, error } = await next
        if (current !== run) return
        if (error) throw error
        const pcm = pcmFromWav(wav)
        const envelope = options.onSpeechAudio && speechEnvelope(pcm.channels[0], pcm.sampleRate)
        const buffer = context.createBuffer(pcm.channels.length, pcm.frames, pcm.sampleRate)
        pcm.channels.forEach((samples, channel) => buffer.copyToChannel(samples, channel))
        source = context.createBufferSource()
        source.buffer = buffer
        if (options.connectAudio) options.connectAudio(context, source)
        else source.connect(context.destination)
        await new Promise(resolve => {
          finishPlayback = resolve
          source.onended = resolve
          const start = context.currentTime
          source.start(start)
          options.onSpeechAudio?.({ context, start, cues, envelope })
          if (index + 1 < chunks.length) next = requestChunk(chunks[index + 1])
          const detail = { text: chunks[index], index, total: chunks.length }
          options.onChunkStart?.(detail)
          if (index === 0) options.onStart?.(detail)
        })
        if (current !== run) return
        finishPlayback = null
        source.disconnect()
        source = null
        options.onAudioEnd?.()
        options.onChunkEnd?.({ text: chunks[index], index, total: chunks.length })
        if (current !== run) return
      }
      if (current === run) options.onEnd?.()
    } catch (error) {
      if (current !== run) return
      stop()
      options.onError?.(error.name === 'NotAllowedError'
        ? '瀏覽器暫停了音訊播放，請按「重新朗讀」。'
        : error.name === 'AbortError' ? '湯校長語音生成逾時，請重試。' : error.message)
    }
  }
  return { speak, stop, prime }
}

export function createCharacterSpeaker(options) {
  const browser = createSpeaker(options)
  const tang = createTangSpeaker(options)
  return {
    speak(text) {
      browser.stop()
      tang.stop()
      options.onPlaybackRequested?.()
      return (options.getCharacter() === 'tang' ? tang : browser).speak(text)
    },
    stop() { browser.stop(); tang.stop() },
    prime() { if (options.getCharacter() === 'tang') tang.prime().catch(() => {}) },
  }
}
