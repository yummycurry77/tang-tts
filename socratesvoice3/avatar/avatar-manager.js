import { characterProfile } from './characters.config.js'
import { createAvatarPlayer } from './avatar-player.js'
import { RigbyAvatarRenderer } from './rigby-avatar-renderer.js?v=thinking-mouth'

export class ImageAvatarRenderer {
  init(container, { image, onReady }) {
    this.container = container
    this.image = image
    this.onReady = onReady
    this.state = 'idle'
    this.appearance = 'socrates'
    this.generation = 0
  }

  async loadCharacter(character) {
    const generation = ++this.generation
    this.character = character
    const { assets, transform } = character
    this.container.style.setProperty('--character-transform', `translate(${transform.offsetX}%, ${transform.offsetY}%) scale(${transform.scale})`)
    if (assets.image || Object.keys(assets.stateImages || {}).length) {
      this.player?.stop()
      this.player = null
      this.image.style.backgroundColor = 'transparent'
      this.renderState()
      this.onReady()
      return
    }
    if (this.player && this.manifest === assets.manifestUrl && this.format === assets.format) {
      this.player.setCharacter(assets.manifestCharacter)
      this.renderState()
      return
    }
    this.player?.stop()
    this.player = null
    const stagedImage = this.image.cloneNode(false)
    const player = await createAvatarPlayer(stagedImage, {
      manifestUrl: assets.manifestUrl, character: assets.manifestCharacter,
      mode: this.appearance, format: assets.format, background: 'transparent',
    })
    if (generation !== this.generation) { player.stop(); return }
    this.image.replaceWith(stagedImage)
    this.image = stagedImage
    this.player = player
    this.manifest = assets.manifestUrl
    this.format = assets.format
    this.renderState()
    this.onReady()
  }

  renderState() {
    if (this.player) {
      this.player.setMode(this.appearance)
      this.player.setState(['thinking', 'speaking'].includes(this.state) ? this.state : 'idle')
    } else if (this.character) {
      const { assets } = this.character
      const image = assets.stateImages?.[this.state] || assets.image || Object.values(assets.stateImages || {})[0]
      if (image) this.image.src = image
      this.image.alt = this.character.name
    }
  }

  setAppearance(appearance) { this.appearance = appearance; this.renderState() }
  setState(state) { this.state = state; this.renderState() }
  setEmotion(emotion) { this.container.dataset.emotion = emotion }
  setMouthOpen(value) { this.container.style.setProperty('--mouth-open', value) }
  setLookAt(x, y) { this.container.style.setProperty('--look-x', x); this.container.style.setProperty('--look-y', y) }
  setDisplayMode(mode) { this.container.dataset.displayMode = mode }
  resize(width, height) { this.viewport = { width, height, pixelRatio: window.devicePixelRatio || 1 } }
  destroy() { this.generation += 1; this.player?.stop(); this.player = null }
}

export function createAvatarManager(stage, { image, caption, renderers = { image: ImageAvatarRenderer, rigby: RigbyAvatarRenderer } }) {
  const surface = image.parentElement
  let renderer = null
  let rendererType = ''
  let character = characterProfile('human')
  let appearance = 'socrates', state = 'idle', displayMode = 'campus'
  let speechAudio = null
  const resize = () => renderer?.resize(surface.clientWidth, surface.clientHeight)
  const observer = new ResizeObserver(resize)
  observer.observe(surface)
  window.addEventListener('resize', resize)
  const clamp = (value, min, max) => Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : 0
  return {
    get character() { return character },
    async setCharacter(id, fallback = false) {
      character = characterProfile(id)
      stage.dataset.character = character.assets.manifestCharacter || character.id
      const type = !fallback && renderers[character.rendererType] ? character.rendererType : 'image'
      if (type !== rendererType) {
        renderer?.destroy()
        renderer = new renderers[type]()
        rendererType = type
        renderer.init(surface, { image: surface.querySelector('img'), onReady: () => stage.classList.add('asset-ready') })
        renderer.setDisplayMode(displayMode)
        renderer.setState(state)
        renderer.setAppearance?.(appearance)
        renderer.setSpeechAudio?.(speechAudio)
        resize()
      }
      const requestedCharacter = character
      const requestedRenderer = renderer
      try { await requestedRenderer.loadCharacter(requestedCharacter) }
      catch {
        if (character !== requestedCharacter || renderer !== requestedRenderer) return
        if (type !== 'image') return this.setCharacter(id, true)
        stage.classList.remove('asset-ready')
      }
    },
    setVariant(mode) {
      stage.dataset.variant = mode === 'general' ? 'general' : 'socratic'
      appearance = mode === 'general' ? 'modern' : 'socrates'
      renderer?.setAppearance?.(appearance)
    },
    setState(nextState) {
      state = nextState
      stage.dataset.state = state
      caption.textContent = { idle: '待命', listening: '聆聽中', thinking: '思考中', speaking: '說話中', error: '發生錯誤' }[state] || '待命'
      renderer?.setState(state)
    },
    setEmotion(emotion) { renderer?.setEmotion(emotion) },
    setMouthOpen(value) { renderer?.setMouthOpen(clamp(value * character.lipSync.sensitivity, 0, 1)) },
    setSpeechAudio(audio) { speechAudio = audio; renderer?.setSpeechAudio?.(audio) },
    showReplyGesture() { renderer?.showReplyGesture?.() },
    setLookAt(x, y) { renderer?.setLookAt(clamp(x, -1, 1), clamp(y, -1, 1)) },
    setDisplayMode(mode) { displayMode = mode; renderer?.setDisplayMode(mode); resize() },
    destroy() { observer.disconnect(); window.removeEventListener('resize', resize); renderer?.destroy() },
  }
}
