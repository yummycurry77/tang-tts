// Future adapter. Serve model3.json, textures and motions over HTTP.
// TODO: inject Pixi + pixi-live2d-display or Cubism Web SDK here, then register
// this renderer for rendererType: 'live2d' in the avatar manager.
export class Live2DAvatarRenderer {
  init(containerEl, options) {
    this.container = containerEl
    this.options = options
    // TODO: mount a canvas with alpha: true (Pixi backgroundAlpha: 0).
  }
  async loadCharacter(characterConfig) {
    // TODO: load characterConfig.assets.modelUrl and its bundled assets.
    throw new Error('Live2D SDK has not been installed')
  }
  setState(state) { /* TODO: map state to Motion Group, fade idle and speaking motions. */ }
  setEmotion(emotion) { /* TODO: map emotion to Cubism Expression. */ }
  setMouthOpen(value) { /* TODO: write ParamMouthOpenY after the motion update. */ }
  setLookAt(x, y) { /* TODO: write ParamEyeBallX and ParamEyeBallY. */ }
  setDisplayMode(mode) { /* TODO: disable background effects in hologram mode. */ }
  resize(width, height) { /* TODO: size canvas backing store using devicePixelRatio. */ }
  destroy() { /* TODO: release textures, ticker, canvas and model. */ }
}
