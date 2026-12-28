import { CLOSED, OPEN, envelopeAt, mouthWeights } from './mouth-motion.js'
import { gestureAt, planSpeechGestures } from './speech-gestures.js?v=expressions'

const interpolate = (start, end, mix) => start + (end - start) * mix
const ART_WIDTH = { 'mouth-ah': 85, 'mouth-oo': 48, 'mouth-ee': 98 }
const HEAD_PARTS = new Set(['back hair', 'front hair', 'face', 'mouth', 'nose', 'eyewear',
  'ears-r', 'ears-l', 'eyebrow-r', 'eyebrow-l', 'eyewhite-r', 'eyewhite-l',
  'eyelash-r', 'eyelash-l', 'irides-r', 'irides-l', 'wheat_crown'])
const radians = degrees => degrees * Math.PI / 180
const ARM_POSITIONS = { thinking: [-256, -294], palm: [-284, -308], point: [-288, -386] }
const clamp = value => Math.max(0, Math.min(1, value))
const ease = value => value * value * (3 - 2 * value)

export class RigbyAvatarRenderer {
  init(container, { onReady }) {
    this.container = container
    this.onReady = onReady
    this.state = 'idle'
    this.appearance = 'modern'
    this.level = 0
    this.aperture = 0
    this.gesture = [0, 0, 0, 0, 0, 0]
    this.gestureIndex = 0
    this.thinkingArmAmount = 0
    this.replyStarted = null
    this.speechArmAmount = 0
    this.thinkingLook = 0
    this.eyeCanvas = document.createElement('canvas')
    this.eyeCanvas.width = 52
    this.eyeCanvas.height = 18
    this.eyeContext = this.eyeCanvas.getContext('2d')
    this.reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    this.openShapes = [[OPEN, 1]]
    this.mouthCanvas = document.createElement('canvas')
    this.mouthCanvas.width = 144
    this.mouthCanvas.height = 64
    this.mouthContext = this.mouthCanvas.getContext('2d')
    this.epoch = performance.now()
    this.canvas = document.createElement('canvas')
    this.canvas.className = 'rigby-portrait'
    this.canvas.setAttribute('role', 'img')
    this.ctx = this.canvas.getContext('2d')
    container.append(this.canvas)
  }

  async loadCharacter({ name, assets }) {
    this.canvas.setAttribute('aria-label', name)
    const response = await fetch(assets.rigUrl)
    if (!response.ok) throw new Error('Rigby motion data unavailable')
    const { fps, slots, clips } = await response.json()
    const armReady = Promise.all(Object.keys(ARM_POSITIONS).map(async name => {
      const image = new Image()
      image.src = new URL(`${name}-arm.webp`, assets.rigUrl)
      return [name, await image.decode().then(() => image, () => null)]
    }))
    const irisesReady = Promise.all(['r', 'l'].map(async side => {
      const image = new Image()
      image.src = new URL(`iris-look-${side}.webp`, assets.rigUrl)
      await image.decode()
      return [side, image]
    }))
    const partsReady = Promise.all(slots.map(async ([slot, attachments]) => ({
      slot,
      images: await Promise.all(attachments.map(async ([name, width, height]) => {
        const image = new Image()
        image.src = new URL(encodeURIComponent(name) + '.webp', assets.rigUrl)
        await image.decode()
        return { name, width, height, image }
      })),
    })))
    const [arm, irises, parts] = await Promise.all([armReady, irisesReady, partsReady])
    this.arms = Object.fromEntries(arm)
    this.fullIrises = Object.fromEntries(irises)
    if (this.destroyed) return
    this.parts = parts
    this.bodySlot = parts.findIndex(part => part.slot === 'topwear')
    this.irisSlots = Object.fromEntries(['r', 'l'].map(side =>
      [side, parts.findIndex(part => part.slot === `irides-${side}`)]))
    this.eyeSlots = Object.fromEntries(['r', 'l'].map(side =>
      [side, parts.findIndex(part => part.slot === `eyewhite-${side}`)]))
    this.clips = clips
    this.fps = fps
    this.container.classList.add('rigby-active')
    this.onReady()
    this.draw(performance.now())
  }

  sample(time, holdEyesOpen = false) {
    const frames = this.clips[this.state] ?? this.clips.idle
    if (this.reduceMotion.matches) return frames[0]
    const length = frames.length - 1
    const frame = ((Math.max(0, time - this.epoch) * this.fps) / 1000) % length
    const index = Math.floor(frame), mix = frame - index
    return frames[index].map(([visible, ...transforms], slot) => {
      if (holdEyesOpen && /^(eyewhite|irides|eyelash)-/.test(this.parts[slot].slot)) {
        return frames[0][slot]
      }
      return [visible, ...transforms.map((m, i) =>
        m.map((value, j) => interpolate(value, frames[index + 1][slot][i + 1][j], mix)))]
    })
  }

  drawMouth(images, time) {
    if (this.state === 'thinking') {
      this.aperture = 0
      this.lastMouthFrame = time
      // A short, closed, slightly pursed lip line for the thinking pose.
      const lip = this.ctx.createLinearGradient(-22, -3, 21, 2)
      lip.addColorStop(0, '#8e4e3833')
      lip.addColorStop(.43, '#78402e')
      lip.addColorStop(.68, '#86503a')
      lip.addColorStop(1, '#8e4e3822')
      this.ctx.fillStyle = lip
      this.ctx.beginPath()
      this.ctx.moveTo(-22, 1)
      this.ctx.bezierCurveTo(-12, -1, -6, -4, 2, -3.3)
      this.ctx.quadraticCurveTo(12, -4, 22, 1)
      this.ctx.bezierCurveTo(11, -.6, 3, .3, -4, .1)
      this.ctx.quadraticCurveTo(-13, 1.6, -22, 1)
      this.ctx.fill()
      this.ctx.fillStyle = '#bc785533'
      this.ctx.beginPath()
      this.ctx.moveTo(-12, 4)
      this.ctx.quadraticCurveTo(0, 6, 12, 3)
      this.ctx.quadraticCurveTo(1, 9, -12, 4)
      this.ctx.fill()
      return
    }
    const audio = this.audio
    const elapsed = audio ? audio.context.currentTime - audio.start : -1
    const shapes = mouthWeights(audio?.cues, elapsed).filter(([name]) => name in ART_WIDTH)
    const speechWeight = shapes.reduce((total, [, weight]) => total + weight, 0)
    const intensity = audio ? (audio.envelope ? envelopeAt(audio.envelope, elapsed) : Math.min(1, this.level * 2)) : 0
    const target = intensity * speechWeight
    const delta = Math.min(60, Math.max(0, time - (this.lastMouthFrame ?? time - 16)))
    this.lastMouthFrame = time
    this.aperture += (target - this.aperture) * (1 - Math.exp(-delta / (target > this.aperture ? 19 : 34)))
    if (speechWeight > .001) this.openShapes = shapes.map(([name, weight]) => [name, weight / speechWeight])
    const closed = images.find(part => part.name === CLOSED)
    const open = this.aperture
    if (open < .012) {
      this.ctx.drawImage(closed.image, -closed.width / 2, -closed.height / 2)
      return
    }

    const layer = this.mouthContext
    const width = this.openShapes.reduce((total, [name, weight]) => total + ART_WIDTH[name] * weight, 0)
    const coverage = Math.min(1, open / .22)
    layer.clearRect(0, 0, 144, 64)
    // Add premultiplied images on a transparent surface so each blend draws a single combined mouth.
    layer.globalCompositeOperation = 'lighter'
    layer.globalAlpha = 1 - coverage
    layer.drawImage(closed.image, 72 - closed.width / 2, 26 - closed.height / 2)
    for (const [name, weight] of this.openShapes) {
      const part = images.find(image => image.name === name)
      const w = part.width * width / ART_WIDTH[name]
      const h = part.height * (.14 + .86 * open)
      layer.globalAlpha = weight * coverage
      layer.drawImage(part.image, 72 - w / 2, 22 - h * .22, w, h)
    }
    layer.globalAlpha = 1
    layer.globalCompositeOperation = 'source-over'
    this.ctx.drawImage(this.mouthCanvas, -72, -26)
  }

  drawArm(name, progress, body, scale, floor, sway, lift, shiftX = 0) {
    const image = this.arms[name]
    if (!image || progress <= .01) return
    const { ctx, canvas } = this
    const [a, b, c, d, x, y] = body
    const [,,,, baseX, baseY] = this.clips.idle[0][this.bodySlot][1]
    const raised = ease(progress)
    const thinking = name === 'thinking'
    const lowered = 1 - raised
    ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, floor - lift * scale)
    ctx.translate(0, -52)
    ctx.rotate(radians(sway))
    ctx.translate(0, 52)
    ctx.transform(a, b, c, d, x, -y)
    ctx.translate(-baseX, baseY)
    const elbow = thinking ? -170 : -225
    const look = thinking ? this.thinkingLook * raised : 0
    ctx.translate(elbow + look * 4 + shiftX, -4 + lowered * (thinking ? 40 : 80) - look * 5)
    ctx.rotate(radians(lowered * (thinking ? 47 : -35)))
    ctx.translate(-elbow, 4)
    ctx.globalAlpha = Math.min(1, progress / .35)
    ctx.drawImage(image, ...ARM_POSITIONS[name])
    ctx.globalAlpha = 1
  }

  drawEye(white, side, sample, whiteMatrix, blend, glance) {
    const { eyeContext: eye, eyeCanvas: canvas } = this
    const irisSlot = this.irisSlots[side]
    const [visible, irisMatrix] = sample[irisSlot]
    eye.clearRect(0, 0, canvas.width, canvas.height)
    eye.drawImage(white.image, 0, 0)
    if (visible >= 0) {
      const [a, b, c, d, wx, wy] = whiteMatrix
      const previous = this.previous?.[irisSlot][visible + 1]
      const ix = previous ? interpolate(previous[4], irisMatrix[4], blend) : irisMatrix[4]
      const iy = previous ? interpolate(previous[5], irisMatrix[5], blend) : irisMatrix[5]
      const dx = ix - wx, dy = wy - iy
      const determinant = a * d - b * c
      const x = white.width / 2 + (d * dx - c * dy) / determinant
      const y = white.height / 2 + (a * dy - b * dx) / determinant
      const diameter = 27
      eye.globalCompositeOperation = 'source-atop'
      eye.drawImage(this.fullIrises[side], x - diameter / 2 + glance,
        y - diameter / 2 + .8 - 2 * this.thinkingLook, diameter, diameter)
      eye.globalCompositeOperation = 'source-over'
    }
    this.ctx.drawImage(canvas, -white.width / 2, -white.height / 2)
  }

  draw = time => {
    const { ctx, canvas } = this
    const blend = this.reduceMotion.matches ? 1 : Math.min(1, Math.max(0, (time - this.epoch) / 180))
    const scale = Math.min(canvas.width, canvas.height) / 700
    const floor = (canvas.height + 700 * scale) / 2
    const elapsed = this.audio ? this.audio.context.currentTime - this.audio.start : -1
    const reduced = this.reduceMotion.matches
    const activeGesture = reduced ? null : this.gestures?.find(({ start, duration }) => elapsed >= start && elapsed < start + duration)
    const target = gestureAt(activeGesture, elapsed)
    const dt = Math.min(60, Math.max(0, time - (this.lastDraw ?? time)))
    this.lastDraw = time
    const looking = this.state === 'thinking' ? 1 : 0
    this.thinkingLook = this.reduceMotion.matches ? looking
      : interpolate(this.thinkingLook, looking, 1 - Math.exp(-dt / (looking ? 220 : 120)))
    const reaching = this.state === 'thinking' && (this.reduceMotion.matches || time - this.epoch > 240)
    const step = dt / (reaching ? 510 : 320)
    this.thinkingArmAmount = reaching ? Math.min(1, this.thinkingArmAmount + step) : Math.max(0, this.thinkingArmAmount - step)
    if (this.reduceMotion.matches) this.thinkingArmAmount = Number(reaching)
    const replyTime = this.replyStarted === null ? Infinity : (time - this.replyStarted) / 1000
    const replying = replyTime < 1.13
    // Keep the opening reaction readable before the first speaking blink.
    const sample = this.sample(time, this.state === 'speaking' && replyTime < .63)
    const armPhase = activeGesture ? (elapsed - activeGesture.start) / activeGesture.duration : 0
    const speechArm = !replying && this.thinkingArmAmount <= .01 && activeGesture?.arm
    if (speechArm && this.speechArmAmount < .02) this.speechArmName = speechArm
    const armTarget = speechArm && speechArm === this.speechArmName
      ? Math.min(clamp(armPhase / .32), clamp((1 - armPhase) / .34)) : 0
    const realization = replying && !reduced
      ? ease(Math.min(clamp(replyTime / .22), clamp((1.13 - replyTime) / .45))) : 0
    this.speechArmAmount = interpolate(this.speechArmAmount, armTarget, 1 - Math.exp(-dt / 55))
    this.gesture = this.gesture.map((value, i) => interpolate(value, target[i], 1 - Math.exp(-dt / 47)))
    const [sway, lift, tilt, headLift, speechBrow, speechEyes] = this.gesture
    const ponder = reduced ? 0 : this.thinkingLook * (.5 + .5 * Math.cos((time - this.epoch - 700) / 440))
    const glance = 5 * this.thinkingLook - 2 * ponder
    ctx.resetTransform()
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    let body
    for (const [i, { slot, images }] of this.parts.entries()) {
      let [visible] = sample[i]
      if (slot === 'mouth') visible = images.findIndex(part => part.name === CLOSED)
      if (slot === 'wheat_crown') visible = this.appearance === 'socrates' ? 0 : -1
      if (visible < 0) continue
      if (slot.startsWith('irides-')) continue
      const part = images[visible]
      const matrix = sample[i][visible + 1]
      const previous = this.previous?.[i][visible + 1]
      const [a, b, c, d, x, y] = previous && blend < 1
        ? matrix.map((value, j) => interpolate(previous[j], value, blend)) : matrix
      if (i === this.bodySlot) body = [a, b, c, d, x, y]
      ctx.setTransform(scale, 0, 0, scale, canvas.width / 2, floor - lift * scale)
      ctx.translate(0, -52)
      ctx.rotate(radians(sway))
      ctx.translate(0, 52)
      if (HEAD_PARTS.has(slot)) {
        ctx.translate(0, -338 - headLift)
        ctx.rotate(radians(tilt))
        ctx.translate(0, 338)
        ctx.translate(5 * this.thinkingLook, -282 - 6 * this.thinkingLook)
        ctx.rotate(radians(-9 * this.thinkingLook))
        ctx.translate(0, 282)
      }
      if (slot.startsWith('eyebrow-')) {
        const side = slot.endsWith('-r') ? 1 : -1
        ctx.translate(0, -speechBrow - (8 + side) * realization - (2 + 3 * side) * ponder)
      }
      const openEye = slot.startsWith('eyewhite-') || part.name.startsWith('eyelash-')
      if (openEye) {
        const eyeSlot = this.eyeSlots[slot.at(-1)]
        const [visibleEye, eyeMatrix] = sample[eyeSlot]
        if (visibleEye >= 0) {
          const previousEye = this.previous?.[eyeSlot][1]
          const center = previousEye ? interpolate(previousEye[5], eyeMatrix[5], blend) : eyeMatrix[5]
          ctx.translate(0, -center)
          ctx.scale(1, 1 + speechEyes + .23 * realization - .06 * ponder)
          ctx.translate(0, center)
        }
      }
      // The closed drawing already has the right height. Only squash the open eye.
      const eyelidScale = part.name.startsWith('eye-closed-') ? Math.hypot(a, b) / Math.hypot(c, d) : 1
      ctx.transform(a, b, c * eyelidScale, d * eyelidScale, x, -y)
      if (slot === 'mouth') this.drawMouth(images, time)
      else if (slot.startsWith('eyewhite-')) this.drawEye(part, slot.at(-1), sample, [a, b, c, d, x, y], blend, glance)
      else ctx.drawImage(part.image, -part.width / 2, -part.height / 2, part.width, part.height)
    }
    if (body) {
      if (replying) {
        // Slide the existing hand out from under the chin, then change the pose
        // near the midpoint of the path. Draw only one arm in every frame.
        const travel = clamp(replyTime / .32)
        const release = clamp((1.13 - replyTime) / .34)
        const fromChin = this.replyArmStart >= .65 && !reduced
        if (fromChin && travel < .5) {
          this.drawArm('thinking', interpolate(this.replyArmStart, 1, travel * 2),
            body, scale, floor, sway, lift, -72 * ease(travel * 2))
        } else {
          const shift = fromChin ? 73 * (1 - ease(clamp(travel * 2 - 1))) : 0
          const raise = fromChin || reduced ? 1 : clamp(replyTime / .26)
          this.drawArm('point', Math.min(raise, release), body, scale, floor, sway, lift, shift)
        }
      } else if (this.thinkingArmAmount > .01) {
        this.drawArm('thinking', this.thinkingArmAmount, body, scale, floor, sway, lift)
      } else if (this.speechArmName) {
        this.drawArm(this.speechArmName, this.speechArmAmount, body, scale, floor, sway, lift)
      }
    }
    this.frame = requestAnimationFrame(this.draw)
  }

  setState(state) {
    if (state !== 'speaking' && state !== 'thinking') this.replyStarted = null
    const clip = ['thinking', 'speaking'].includes(state) ? state : 'idle'
    if (this.state === clip) return
    const now = performance.now()
    this.previous = this.clips ? this.sample(now) : null
    this.state = clip
    this.epoch = now
  }
  showReplyGesture() {
    this.replyArmStart = this.thinkingArmAmount
    this.replyStarted = performance.now()
  }

  setAppearance(appearance) { this.appearance = appearance }
  setMouthOpen(level) { this.level = level }
  setSpeechAudio(audio) {
    this.audio = audio
    this.gestures = planSpeechGestures(audio?.envelope, () => this.gestureIndex++)
  }
  setEmotion() {}
  setLookAt() {}
  setDisplayMode() {}
  resize(width, height) {
    const ratio = window.devicePixelRatio || 1
    this.canvas.width = Math.max(1, Math.round(width * ratio))
    this.canvas.height = Math.max(1, Math.round(height * ratio))
  }

  destroy() {
    this.destroyed = true
    cancelAnimationFrame(this.frame)
    this.canvas.remove()
    this.container.classList.remove('rigby-active')
  }
}
