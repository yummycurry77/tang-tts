const STORAGE = 'socrates.hologram.calibration.v1'
const COLORS = { white: '#fff7e7', amber: '#ffd37b', blue: '#9eeaff' }
const DEFAULTS = {
  flipX: false, flipY: false, rotation: 0, scale: 100, offsetX: 0, offsetY: 0,
  contrast: 115, brightness: 100, featherMask: 12, showCaptions: false, captions: 'right', textSize: 100, opacity: 100, color: 'white',
}

export function createHologram({ avatar, toggleMicrophone, toggleDialogue }) {
  const find = id => document.getElementById(id)
  const screen = find('hologram-screen')
  const stage = find('hologram-stage')
  const panel = find('hologram-calibration')
  const controls = find('hologram-controls')
  const shortcuts = find('hologram-shortcuts')
  const shortcutsToggle = find('hologram-shortcuts-toggle')
  const captionsButton = find('hologram-toggle-captions')
  const portrait = find('avatar-stage')
  const anchor = document.createComment('campus avatar')
  portrait.before(anchor)
  const fields = [...panel.querySelectorAll('[name]')]
  const channel = typeof BroadcastChannel === 'function' ? new BroadcastChannel('socrates.hologram.v1') : null
  let preferences = { ...DEFAULTS }
  let active = false, hideTimer, wakeLock, wakePending = false, ownsFullscreen = false
  let snapshot = {}, previouslyFocused
  const opticalFields = ['contrast', 'brightness', 'featherMask']
  for (const name of opticalFields) delete preferences[name]
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE)) || {}
    for (const field of fields) {
      if (!Object.hasOwn(saved, field.name)) continue
      if (field.type === 'checkbox') preferences[field.name] = saved[field.name] === true
      else if (field.type === 'range' && Number.isFinite(saved[field.name])) preferences[field.name] = Math.max(+field.min, Math.min(+field.max, saved[field.name]))
      else if (field.tagName === 'SELECT' && [...field.options].some(option => option.value === String(saved[field.name]))) {
        preferences[field.name] = field.name === 'rotation' ? +saved[field.name] : saved[field.name]
      }
    }
  } catch { /* Use defaults when storage is unavailable. */ }

  function apply(save = false) {
    const config = { ...DEFAULTS, ...avatar.character.hologramAdjust, ...preferences }
    const quarterTurn = config.rotation % 180 === 90
    const style = stage.style
    style.setProperty('--projection-width', quarterTurn ? '100dvh' : '100vw')
    style.setProperty('--projection-height', quarterTurn ? '100vw' : '100dvh')
    style.setProperty('--projection-transform', `rotate(${config.rotation}deg) scale(${config.flipX ? -1 : 1},${config.flipY ? -1 : 1})`)
    style.setProperty('--projection-avatar', `translate(${config.offsetX}%, ${config.offsetY}%) scale(${config.scale / 100})`)
    style.setProperty('--projection-contrast', `${config.contrast}%`)
    style.setProperty('--projection-brightness', `${config.brightness}%`)
    style.setProperty('--projection-feather', `${100 - config.featherMask}%`)
    stage.classList.toggle('hard-edge', config.featherMask === 0)
    style.setProperty('--projection-label-size', `${config.textSize / 100}`)
    style.setProperty('--projection-label-opacity', `${config.opacity / 100}`)
    style.setProperty('--projection-label-color', COLORS[config.color])
    stage.dataset.captions = config.showCaptions ? config.captions : 'off'
    captionsButton.setAttribute('aria-pressed', String(config.showCaptions))
    for (const field of fields) {
      if (field.type === 'checkbox') field.checked = config[field.name]
      else field.value = config[field.name]
      const output = field.closest('label').querySelector('output')
      if (output) output.value = field.value
    }
    if (save) try { localStorage.setItem(STORAGE, JSON.stringify(preferences)) } catch { /* Session-only calibration. */ }
  }

  function showControls() {
    controls.hidden = false
    screen.classList.remove('hide-cursor')
    clearTimeout(hideTimer)
    hideTimer = setTimeout(() => {
      if (!panel.hidden || !shortcuts.hidden || controls.matches(':focus-within')) return
      controls.hidden = true
      screen.classList.add('hide-cursor')
    }, 2000)
  }

  function showShortcuts(show, restoreFocus = true) {
    if (show && !panel.hidden) showCalibration(false)
    shortcuts.hidden = !show
    shortcutsToggle.setAttribute('aria-expanded', String(show))
    showControls()
    if (show) find('shortcuts-title').focus()
    else if (restoreFocus) shortcutsToggle.focus()
  }

  function showCalibration(show) {
    if (show && !shortcuts.hidden) showShortcuts(false, false)
    panel.hidden = !show
    screen.classList.toggle('calibrating', show)
    find('hologram-calibrate').setAttribute('aria-expanded', String(show))
    showControls()
    if (show) fields[0].focus()
    else find('hologram-calibrate').focus()
  }

  async function keepAwake() {
    if (!active || document.hidden || wakeLock || wakePending || !navigator.wakeLock) return
    wakePending = true
    try {
      const held = await navigator.wakeLock.request('screen')
      if (!active) await held.release()
      else {
        wakeLock = held
        held.addEventListener('release', () => { if (wakeLock === held) wakeLock = null })
      }
    } catch { /* Projection works without Screen Wake Lock. */ }
    finally { wakePending = false }
  }

  function setActive(enabled) {
    if (enabled === active) return
    active = enabled
    const root = document.documentElement
    root.dataset.displayMode = enabled ? 'hologram' : 'campus'
    find('hologram-toggle').setAttribute('aria-pressed', String(enabled))
    screen.hidden = !enabled
    avatar.setDisplayMode(root.dataset.displayMode)
    if (enabled) {
      previouslyFocused = document.activeElement
      if (previouslyFocused instanceof HTMLElement) previouslyFocused.blur()
      find('hologram-avatar').append(portrait)
      apply()
      showControls()
      drawCaption()
      if (!document.fullscreenElement && root.requestFullscreen) {
        root.requestFullscreen({ navigationUI: 'hide' }).then(() => {
          if (active) ownsFullscreen = true
          else if (document.fullscreenElement === root) document.exitFullscreen().catch(() => {})
        }).catch(() => {})
      }
      void keepAwake()
    } else {
      panel.hidden = true
      shortcuts.hidden = true
      shortcutsToggle.setAttribute('aria-expanded', 'false')
      screen.classList.remove('calibrating', 'hide-cursor')
      find('hologram-calibrate').setAttribute('aria-expanded', 'false')
      clearTimeout(hideTimer)
      anchor.after(portrait)
      wakeLock?.release().catch(() => {})
      wakeLock = null
      if (ownsFullscreen && document.fullscreenElement === root) document.exitFullscreen().catch(() => {})
      ownsFullscreen = false
      previouslyFocused?.focus({ preventScroll: true })
    }
  }

  function drawCaption() {
    const caption = find('hologram-reply')
    const text = snapshot.chunk || ''
    if (caption.textContent === text) return
    caption.textContent = text
    caption.dataset.long = String(Array.from(text).length > 75)
  }

  function update(values) {
    // Conversation updates must never replace a caption for audio that is still playing.
    if (Object.hasOwn(values, 'reply') && values.reply !== snapshot.reply && snapshot.state !== 'speaking') snapshot.chunk = ''
    snapshot = { ...snapshot, ...values }
    const { state, label, question } = snapshot
    find('hologram-status').textContent = label || ''
    find('hologram-question').textContent = Array.from(question || '').slice(0, 95).join('') + (Array.from(question || '').length > 95 ? '…' : '')
    const micLabel = state === 'listening' ? '停止收音' : state === 'speaking' ? '停止朗讀' : '麥克風'
    find('hologram-mic').querySelector('span').textContent = micLabel
    find('hologram-mic').disabled = state === 'thinking'
    drawCaption()
    channel?.postMessage({ type: 'projection-state', ...snapshot })
  }

  function toggleCaptions() {
    preferences.showCaptions = !preferences.showCaptions
    apply(true)
  }

  find('hologram-toggle').addEventListener('click', () => setActive(!active))
  captionsButton.addEventListener('click', toggleCaptions)
  find('hologram-exit').addEventListener('click', () => setActive(false))
  find('hologram-mic').addEventListener('click', toggleMicrophone)
  find('hologram-calibrate').addEventListener('click', () => showCalibration(panel.hidden))
  shortcutsToggle.addEventListener('click', () => showShortcuts(shortcuts.hidden))
  find('hologram-shortcuts-close').addEventListener('click', () => showShortcuts(false))
  controls.addEventListener('focusout', () => { if (active) showControls() })
  find('hologram-calibration-close').addEventListener('click', () => showCalibration(false))
  find('hologram-reset').addEventListener('click', () => {
    preferences = { ...DEFAULTS }
    for (const name of opticalFields) delete preferences[name]
    apply(true)
  })
  for (const field of fields) field.addEventListener('input', () => {
    preferences[field.name] = field.type === 'checkbox' ? field.checked : field.type === 'range' || field.name === 'rotation' ? +field.value : field.value
    apply(true)
  })
  screen.addEventListener('pointermove', ({ clientX, clientY }) => {
    const corner = (clientX < 75 || clientX > innerWidth - 75) && (clientY < 75 || clientY > innerHeight - 75)
    if (!controls.hidden || corner) showControls()
  })
  screen.addEventListener('pointerdown', event => { if (event.pointerType === 'touch') showControls() })
  document.addEventListener('visibilitychange', keepAwake)
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement && active) { ownsFullscreen = false; showControls() }
  })

  function handleKey(event) {
    const key = event.key.toLowerCase()
    const control = event.target?.closest?.('input,textarea,select,[contenteditable],dialog[open]')
    if (event.defaultPrevented || event.repeat || event.ctrlKey || event.metaKey || event.altKey || (control && !(active && key === 'escape'))) return false
    if (key === 'h') setActive(!active)
    else if (key === 'm') toggleDialogue()
    else if (active && key === 'c') showCalibration(panel.hidden)
    else if (active && key === 't') toggleCaptions()
    else if (active && key === '?') showShortcuts(shortcuts.hidden)
    else if (active && key === 'escape') {
      if (!shortcuts.hidden) showShortcuts(false)
      else if (!panel.hidden) showCalibration(false)
      else setActive(false)
    } else if (active && key === 'tab' && controls.hidden) {
      showControls()
      ;(event.shiftKey ? shortcutsToggle : find('hologram-exit')).focus()
    }
    else if (active && event.code === 'Space' && !event.target?.closest?.('button')) toggleMicrophone()
    else return false
    event.preventDefault()
    return true
  }

  return { update, refresh: () => { if (active) apply() }, setActive, handleKey }
}
