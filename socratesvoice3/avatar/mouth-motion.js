export const CLOSED = 'mouth'
export const OPEN = 'mouth-ah'

const STEP = .01
const HALF_WINDOW = .014
const clamp = value => Math.min(1, Math.max(0, value))
const smooth = value => value * value * (3 - 2 * value)

export function speechEnvelope(samples, rate) {
  const count = Math.ceil(samples.length / rate / STEP)
  const hop = STEP * rate
  const radius = Math.round(HALF_WINDOW * rate)
  const levels = new Float32Array(count + 1)
  let peak = 0
  for (let i = 0; i < count; i++) {
    const center = Math.round(i * hop)
    const begin = Math.max(0, center - radius)
    const end = Math.min(samples.length, center + radius)
    let power = 0
    for (let j = begin; j < end; j++) power += samples[j] * samples[j]
    levels[i] = Math.sqrt(power / Math.max(1, end - begin))
    peak = Math.max(peak, levels[i])
  }
  const reference = Math.max(.08, peak * .7)
  for (let i = 0; i < count; i++) {
    levels[i] = Math.sqrt(clamp((levels[i] - .009) / reference))
  }
  return { levels, duration: samples.length / rate }
}

export function envelopeAt(envelope, time) {
  if (!envelope || time < 0 || time >= envelope.duration) return 0
  const index = Math.floor(time / STEP)
  const a = envelope.levels[index]
  const b = envelope.levels[index + 1]
  return a + (b - a) * (time / STEP - index)
}

export function mouthWeights(cues, time) {
  if (!cues?.length) return [[OPEN, 1]]
  let low = 0, high = cues.length
  while (low < high) {
    const mid = (low + high) >>> 1
    if (cues[mid][0] <= time) low = mid + 1
    else high = mid
  }
  for (const index of [low - 1, low]) {
    if (index < 0 || index >= cues.length) continue
    const [at, next] = cues[index]
    const [before, previous] = cues[index - 1] ?? [-Infinity, CLOSED]
    const after = cues[index + 1]?.[0] ?? Infinity
    const radius = Math.min(.032, (at - before) / 2, (after - at) / 2)
    if (!radius || Math.abs(time - at) >= radius || previous === next) continue
    const mix = smooth((time - at + radius) / (2 * radius))
    return [[previous, 1 - mix], [next, mix]]
  }
  return [[cues[low - 1]?.[1] ?? CLOSED, 1]]
}
