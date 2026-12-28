import { envelopeAt } from './mouth-motion.js'

// Seconds, body sway, body lift, head tilt, head lift, brow lift, eye opening.
const NOD = [[0, 0, 0, 0, 0, 0, 0], [.21, -1.6, 2, -.8, 1, 2, .05],
  [.49, -1.1, -1, .8, -5, -1, -.16], [.98, 0, 0, 0, 0, 0, 0]]
const LEAN = [[0, 0, 0, 0, 0, 0, 0], [.39, 3.5, 3, -1.5, 2, 4, .12],
  [.77, 2.6, 2, -.8, 1, 1, -.07], [1.32, 0, 0, 0, 0, 0, 0]]
const EMPHASIS = [[0, 0, 0, 0, 0, 0, 0], [.28, -3.6, 5, 1.2, 4, 7, .22],
  [.68, -2.1, 2, .7, 2, 2, .05], [1.12, 0, 0, 0, 0, 0, 0]]
const poses = [LEAN, NOD, EMPHASIS]
const rest = [0, 0, 0, 0, 0, 0]
const mix = (a, b, weight) => a + (b - a) * weight

export function planSpeechGestures(envelope, nextPose) {
  if (!envelope) return []
  const gestures = []
  let nextStart = .08
  let lastVoiced = envelope.duration
  while (lastVoiced > .04 && envelopeAt(envelope, lastVoiced) < .15) lastVoiced -= .04
  for (let time = nextStart; time < lastVoiced - .32; time += .04) {
    if (time < nextStart || envelopeAt(envelope, time) < .29) continue
    const index = nextPose() % poses.length
    const pose = poses[index]
    const duration = Math.min(pose.at(-1)[0], lastVoiced - time + .12)
    const arm = duration < .65 ? null : ['palm', null, 'point'][index]
    gestures.push({ start: time, pose, duration, arm })
    nextStart = time + duration + .63
  }
  return gestures
}

export function gestureAt(gesture, time) {
  if (!gesture) return rest
  const { pose, start, duration } = gesture
  const position = (time - start) * pose.at(-1)[0] / duration
  const next = pose.findIndex(([t]) => t > position)
  if (next < 1) return rest
  const [a, ...from] = pose[next - 1], [b, ...to] = pose[next]
  const phase = (position - a) / (b - a)
  const eased = phase * phase * (3 - 2 * phase)
  return from.map((v, i) => mix(v, to[i], eased))
}
