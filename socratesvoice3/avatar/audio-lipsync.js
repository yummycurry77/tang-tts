export function createAudioLipSync(onLevel) {
  let sampleFrame = 0
  let analyser = null
  let level = 0

  function stop() {
    cancelAnimationFrame(sampleFrame)
    analyser?.disconnect()
    analyser = null
    level = 0
    onLevel(0)
  }

  function start(analyserNode = null) {
    stop()
    analyser = analyserNode
    const samples = analyser ? new Float32Array(analyser.fftSize) : null
    const tick = time => {
      let target
      if (analyser) {
        analyser.getFloatTimeDomainData(samples)
        const power = samples.reduce((total, sample) => total + sample * sample, 0)
        target = Math.min(1, Math.sqrt(power / samples.length) * 4)
      } else {
        target = Math.max(0, .22 + .18 * Math.sin(time / 72) + .12 * Math.sin(time / 137))
      }
      level += (target - level) * .24
      onLevel(level)
      sampleFrame = requestAnimationFrame(tick)
    }
    sampleFrame = requestAnimationFrame(tick)
  }

  return {
    connect(context, source) {
      const node = context.createAnalyser()
      node.fftSize = 512
      source.connect(node)
      node.connect(context.destination)
      start(node)
    },
    simulate: () => start(),
    stop,
  }
}
