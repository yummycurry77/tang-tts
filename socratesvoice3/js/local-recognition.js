export const isLocalVoicePage = ['127.0.0.1', 'localhost'].includes(window.location.hostname)

export function createLocalRecognition({ lang, onStart, onSpeechStart, onTranscribing, onFinal, onEnd, onError }) {
  const request = new AbortController()
  const chunks = []
  let stream, context, recorder, interval

  function release() {
    clearInterval(interval)
    stream?.getTracks().forEach(track => track.stop())
    stream = null
    const audioContext = context
    context = null
    if (audioContext && audioContext.state !== 'closed') audioContext.close().catch(() => {})
  }

  function stop() {
    if (recorder?.state === 'recording') recorder.stop()
    release()
  }

  async function submitRecording() {
    release()
    if (request.signal.aborted) return
    const audio = new Blob(chunks, { type: recorder.mimeType })
    if (!audio.size) { onEnd(); return }
    onTranscribing()
    const timeout = setTimeout(() => request.abort(), 45_000)
    try {
      const response = await fetch('/api/transcribe', {
        method: 'POST', headers: { 'X-Speech-Language': lang }, body: audio, signal: request.signal,
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const { text } = await response.json()
      if (request.signal.aborted) return
      if (text?.trim()) onFinal(text.trim())
      onEnd()
    } catch (error) {
      onError(`本機轉錄失敗（${error.message}）。請確認最新版服務已在 4173 啟動。`)
    } finally { clearTimeout(timeout) }
  }

  async function start() {
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      onError('此視窗無法錄音。請使用 Brave、Chrome 或 Edge 開啟本機頁面。')
      return
    }
    try {
      if (window.AudioContext) {
        context = new AudioContext()
        context.resume().catch(() => {})
      }
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } })
      if (request.signal.aborted) { release(); return }
      const analyser = context?.createAnalyser()
      if (analyser) context.createMediaStreamSource(stream).connect(analyser)
      const samples = analyser && new Float32Array(analyser.fftSize)
      const mimeType = ['audio/webm;codecs=opus', 'audio/ogg;codecs=opus', 'audio/mp4'].find(type => MediaRecorder.isTypeSupported(type))
      recorder = new MediaRecorder(stream, { ...(mimeType && { mimeType }), audioBitsPerSecond: 64000 })
      recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data) }
      recorder.onstop = submitRecording
      recorder.onerror = () => { release(); onError('錄音失敗，請確認麥克風仍可使用。') }
      recorder.start()
      onStart()
      const started = performance.now()
      let lastVoice = 0, voicedSamples = 0
      interval = setInterval(() => {
        const now = performance.now()
        if (analyser && context?.state === 'running') {
          analyser.getFloatTimeDomainData(samples)
          let power = 0
          for (const sample of samples) power += sample * sample
          voicedSamples = Math.sqrt(power / samples.length) >= 0.006 ? voicedSamples + 1 : 0
          if (voicedSamples >= 2) {
            if (!lastVoice) onSpeechStart()
            lastVoice = now
          }
        }
        if ((lastVoice && now - lastVoice >= 1500) || now - started >= 25_000) stop()
      }, 50)
    } catch (error) {
      release()
      if (!request.signal.aborted) onError(error.name === 'NotAllowedError' ? '麥克風權限被拒絕。請允許此網站使用麥克風。' : '無法錄音，請確認 Windows 輸入裝置與瀏覽器麥克風權限。')
    }
  }

  return { local: true, start, stop, abort() { request.abort(); stop() } }
}
