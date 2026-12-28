import { expandTeachingDiagrams, normalizeBoardPlan, revealedStepText } from './board-plan.js?v=teaching-next'
import { diagramViewBox, renderDiagram } from './diagram-engine.js'
import { renderFormula, renderMath } from './math-render.js'

const namespace = 'http://www.w3.org/2000/svg'
const clamp = (value, low, high) => Math.min(high, Math.max(low, value))

function svg(name, attrs = {}) {
  const element = document.createElementNS(namespace, name)
  for (const [key, value] of Object.entries(attrs)) element.setAttribute(key, value)
  return element
}

function addPath(parent, d, color, animate, width = 2) {
  const path = svg('path', {
    d, stroke: color, 'stroke-width': width, fill: 'none', pathLength: 1,
    'stroke-linecap': 'round', 'stroke-linejoin': 'round',
  })
  if (animate) path.classList.add('ai-board-trace')
  parent.append(path)
}

function addArrow(parent, from, to, color, animate) {
  const [x, y] = to
  const angle = Math.atan2(y - from[1], x - from[0])
  const wing = offset => [x - 8 * Math.cos(angle + offset), y - 8 * Math.sin(angle + offset)]
  addPath(parent, 'M' + from + 'L' + to + 'M' + wing(.52) + 'L' + to + 'L' + wing(-.52), color, animate)
}

function tickValues(min, max) {
  const interval = (max - min) / 6
  const factor = 10 ** Math.floor(Math.log10(interval))
  const spacing = [1, 2, 5, 10].map(multiplier => factor * multiplier).find(step => step >= interval) ?? factor * 10
  return Array.from({ length: 8 }, (_, i) => (Math.ceil(min / spacing) + i) * spacing).filter(value => value <= max)
}

function graphFor(action, project, parent, animate) {
  const { x, y, w, h, xRange: [xmin, xmax], yRange: [ymin, ymax], color } = action
  const projectValue = (a, b) => project(x + (a - xmin) * w / (xmax - xmin), y + (ymax - b) * h / (ymax - ymin))
  const xOrigin = clamp(0, xmin, xmax)
  const yOrigin = clamp(0, ymin, ymax)
  const label = (text, px, py, anchor) => {
    const node = svg('text', { x: px, y: py, fill: color, 'font-size': 10, 'text-anchor': anchor })
    node.textContent = text
    parent.append(node)
  }
  for (const tick of tickValues(xmin, xmax)) {
    const [px, py] = projectValue(tick, yOrigin)
    addPath(parent, 'M' + px + ',' + (py - 3) + 'v6', color, false, 1)
    if (tick !== xOrigin) label(Number(tick.toPrecision(4)), px, py + 14, 'middle')
  }
  for (const tick of tickValues(ymin, ymax)) {
    const [px, py] = projectValue(xOrigin, tick)
    addPath(parent, 'M' + (px - 3) + ',' + py + 'h6', color, false, 1)
    if (tick !== yOrigin) label(Number(tick.toPrecision(4)), px - 6, py + 3, 'end')
  }
  const right = projectValue(xmax, yOrigin)
  const top = projectValue(xOrigin, ymax)
  addArrow(parent, projectValue(xmin, yOrigin), right, color, animate)
  addArrow(parent, projectValue(xOrigin, ymin), top, color, animate)
  label('x', right[0] + 7, right[1] + 4, 'start')
  label('y', top[0], top[1] - 6, 'middle')
  return { projectValue, bounds: [project(x, y), project(x + w, y + h)] }
}

function drawGeometry(geometry, entries, project, animateStep) {
  let graph = null;
  let clipCount = 0;
  for (const { action, step } of entries) {
    const animate = step === animateStep;
    const actionLayer = svg('g');
    if (animate) actionLayer.classList.add('ai-board-reveal');
    geometry.append(actionLayer);
    const { type, x, y, w, h, x1, y1, x2, y2, color } = action;
    switch (type) {
      case 'axes':
        graph = graphFor(action, project, actionLayer, animate)
        break
      case 'curve': {
        if (!graph) break
        const [[left, top], [right, bottom]] = graph.bounds
        const clipId = geometry.id + '-clip-' + clipCount++
        const clip = svg('clipPath', { id: clipId })
        clip.append(svg('rect', { x: left, y: top, width: right - left, height: bottom - top }))
        const clipped = svg('g', { 'clip-path': 'url(#' + clipId + ')' })
        actionLayer.append(clip, clipped)
        const points = action.points.map(point => graph.projectValue(...point))
        // Quadratic interpolation through segment midpoints smooths sampled data without evaluating code.
        let path = 'M' + points[0]
        for (let i = 1; i < points.length - 1; i += 1) {
          const [a, b] = points[i], [c, d] = points[i + 1]
          path += 'Q' + [a, b] + ' ' + [(a + c) / 2, (b + d) / 2]
        }
        addPath(clipped, path + 'L' + points.at(-1), color, animate, 2.5)
        break
      }
      case 'circle':
      case 'highlight': {
        const [left, top] = project(x, y)
        const [right, bottom] = project(x + w, y + h)
        const shape = type === 'circle'
          ? svg('ellipse', { cx: (left + right) / 2, cy: (top + bottom) / 2, rx: (right - left) / 2, ry: (bottom - top) / 2, fill: 'none', stroke: color, 'stroke-width': 2.5, pathLength: 1 })
          : svg('rect', { x: left, y: top, width: right - left, height: bottom - top, rx: 4, fill: '#f39800', 'fill-opacity': .22 })
        if (animate && type === 'circle') shape.classList.add('ai-board-trace')
        actionLayer.append(shape)
        break
      }
      case 'arrow':
        addArrow(actionLayer, project(x1, y1), project(x2, y2), color, animate)
        break
      case 'line':
      case 'underline':
        addPath(actionLayer, 'M' + project(x1, y1) + 'L' + project(x2, y2), color, animate)
        break
      case 'arc':
        addPath(actionLayer, 'M' + project(x1, y1) + 'Q' + project(action.cx, action.cy) + ' ' + project(x2, y2), color, animate)
        break
      case 'polygon':
        addPath(actionLayer, 'M' + action.points.map(point => project(...point)).join('L') + 'Z', color, animate)
        break
      case 'point': {
        if (action.space === 'axes' && !graph) break
        const [px, py] = action.space === 'axes' ? graph.projectValue(x, y) : project(x, y)
        actionLayer.append(svg('circle', { cx: px, cy: py, r: 4, fill: color, stroke: '#fff', 'stroke-width': 1 }))
        if (action.label) {
          const label = svg('text', { x: px + 6, y: py - 5, fill: color, 'font-size': 12 })
          label.textContent = action.label.replace(/\$/g, '')
          actionLayer.append(label)
        }
        break
      }
        default:
          break
    }
  }
}


const storageKey = 'socrates.board.ai-cards.v1'
const cardTypes = new Set(['math', 'text'])
const minWidth = 110
const minHeight = 68
const intersects = (a, b, gap = 8) =>
  a.x < b.x + b.width + gap && a.x + a.width + gap > b.x &&
  a.y < b.y + b.height + gap && a.y + a.height + gap > b.y

function worldAnchor(snapshot, demo, student) {
  const { x, y, zoom, width, height } = snapshot
  const area = { x: x - width / 2 / zoom, y: y - height / 2 / zoom, width: width / zoom, height: height / zoom }
  if (!demo) return area
  const right = area.x + area.width
  const preferred = Math.max(area.x + area.width * .43, ...student.filter(box =>
    box.maxX >= area.x && box.minX <= right &&
    box.maxY >= area.y && box.minY <= area.y + area.height).map(box => box.maxX + 20 / zoom))
  const left = Math.min(preferred, right - Math.min(260 / zoom, area.width * .75))
  return { ...area, x: left, width: right - left }
}

function toWorld(action, area) {
  const result = { ...action }
  for (const key of ['x', 'x1', 'x2', 'cx']) {
    if (key in action) result[key] = area.x + action[key] * area.width
  }
  for (const key of ['y', 'y1', 'y2', 'cy']) {
    if (key in action) result[key] = area.y + action[key] * area.height
  }
  if ('w' in action) result.w = action.w * area.width
  if ('h' in action) result.h = action.h * area.height
  if (action.type === 'polygon') result.points = action.points.map(([x, y]) => [area.x + x * area.width, area.y + y * area.height])
  return result
}

function separateCards(plan, areas) {
  const cards = []
  const geometry = []
  const diagrams = new Map()
  let plot = null
  function card(id, step, kind, x, y, width, height, content) {
    const start = { x, y, width: Math.max(minWidth, width), height: Math.max(minHeight, height) }
    // Offset the initial layout once. Pan and zoom never reflow the world.
    for (const other of [...cards].sort((a, b) => a.home.y - b.home.y)) {
      if (intersects(start, other.home)) start.y = other.home.y + other.home.height + 8
    }
    const item = { id, step, kind, home: start, ...start, ...content, removed: false, z: cards.length + 1 }
    cards.push(item)
    return item
  }
  for (const [step, detail] of plan.steps.entries()) {
    const anchor = areas[detail.sourceIndex]
    const demo = (detail.layoutMode || plan.mode) === 'demo'
    const point = (x, y) => [anchor.x + x * anchor.width, anchor.y + y * anchor.height]
    const stepCards = []
    const arrows = []
    for (const [index, action] of detail.actions.entries()) {
      const id = step + '-' + index
      if (action.type.endsWith('_diagram')) {
        const series = detail.series
        if (diagrams.has(series)) {
          diagrams.get(series).stages.push({ step, action })
          continue
        }
        const [x, y] = point(.02, .02)
        const width = Math.min(480, anchor.width * .96)
        const diagram = card(id, step, 'diagram', x, y, width, width * .625 + 25, { action, stages: [{ step, action }] })
        if (series !== undefined) diagrams.set(series, diagram)
        stepCards.push(diagram)
        continue
      }
      if (cardTypes.has(action.type)) {
        const [x, y] = point(action.x, action.y)
        const w = Math.min(250, anchor.width * .75)
        const item = card(id, step, action.type, x - (demo ? Math.max(0, action.x * anchor.width + w - anchor.width) : 0),
          y, w, action.type === 'math' ? 86 : 110, { action })
        stepCards.push(item)
        continue
      }
      const entry = { action, step }
      if (action.type === 'axes' || (demo && !plot)) {
        const [x, y] = point(0, 0)
        plot = card(id, step, 'graph', x, y, Math.min(440, anchor.width), Math.min(290, anchor.height), { entries: [] })
        stepCards.push(plot)
      }
      if (action.type === 'axes' || action.type === 'curve' || action.space === 'axes' || (demo && plot)) {
        plot?.entries.push(entry)
      } else {
        const mark = { ...entry, action: toWorld(action, anchor) }
        geometry.push(mark)
        if (action.type === 'arrow') arrows.push(mark)
      }
    }
    if (detail.caption && detail.series === undefined) {
      const reference = stepCards[0]
      const [x, y] = reference ? [reference.home.x, reference.home.y + reference.home.height + 8] : point(.04, .06)
      card(step + '-caption', step, 'caption', x, y, Math.min(245, anchor.width * .85), 90, { text: detail.caption })
    }
    for (const arrow of arrows) {
      const { x2: x, y2: y } = arrow.action
      const distance = item => {
        const [ax, ay] = point(item.action.x, item.action.y)
        return Math.hypot((ax - x) / anchor.width, (ay - y) / anchor.height)
      }
      const target = stepCards.filter(item => cardTypes.has(item.kind)).sort((a, b) => distance(a) - distance(b))[0]
      if (target && distance(target) <= .24) arrow.target = target
    }
  }
  return { cards, geometry }
}

function cardButton(label, text, className) {
  const button = document.createElement('button')
  button.type = 'button'
  button.className = className
  button.setAttribute('aria-label', label)
  button.title = label
  button.textContent = text
  return button
}

function cardNode(item, act, remove, bringToFront, canMoveBody) {
  const node = document.createElement('article')
  node.className = 'ai-board-card'
  node.dataset.cardId = item.id
  node.dataset.kind = item.kind
  const title = { math: '數學式', text: 'AI 說明', caption: '步驟解說', graph: 'AI 示範圖',
    diagram: item.action?.type === 'lens_diagram' ? '薄透鏡成像' : '函數示意圖' }[item.kind]
  const header = document.createElement('header')
  header.className = 'ai-card-header'
  const handle = cardButton('拖曳' + title, item.action?.label || title, 'ai-card-grip')
  const close = cardButton('移除' + title, '×', 'ai-card-close')
  header.append(handle, close)
  const body = document.createElement('div')
  body.className = 'ai-card-body'
  if (item.kind === 'graph') {
    item.graph = svg('svg', { id: 'ai-plot-' + item.id, viewBox: '0 0 400 250', 'aria-label': title, role: 'img' })
    body.append(item.graph)
  } else if (item.kind === 'diagram') {
    item.diagram = svg('svg', { id: 'ai-diagram-' + item.id, viewBox: diagramViewBox,
      preserveAspectRatio: 'xMidYMid meet', role: 'img', 'aria-label': title })
    body.append(item.diagram)
  } else {
    item.content = document.createElement('div')
    item.content.className = 'ai-card-content'
    if (item.kind === 'math') renderFormula(item.content, item.action.latex, true)
    else renderMath(item.content, item.text ?? item.action.text)
    body.append(item.content)
  }
  const resize = cardButton('調整' + title + '大小', '', 'ai-card-resize')
  function install(target, sizing, bodyOnly = false) {
    target.addEventListener('pointerdown', event => {
      if (bodyOnly && (!canMoveBody() || event.target.closest('button'))) return
      act(event, target, item, sizing)
    })
    if (!bodyOnly) target.addEventListener('keydown', event => {
      const delta = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
      if (!delta) return
      event.preventDefault()
      event.stopPropagation()
      bringToFront(item)
      const step = event.shiftKey ? 24 : 6
      resizeOrMove(item, sizing, item, delta[0] * step, delta[1] * step)
    })
  }
  install(handle, false)
  install(body, false, true)
  install(resize, true)
  close.addEventListener('pointerdown', event => { event.stopPropagation(); bringToFront(item, false) })
  close.addEventListener('click', () => remove(item))
  for (const type of ['pointerup', 'pointermove', 'pointercancel', 'click']) node.addEventListener(type, event => event.stopPropagation())
  node.append(header, body, resize)
  item.body = body
  return node
}

function resizeOrMove(item, sizing, start, dx, dy) {
  if (sizing) {
    item.width = Math.max(minWidth, start.width + dx)
    item.height = Math.max(minHeight, start.height + dy)
  } else {
    item.x = start.x + dx
    item.y = start.y + dy
  }
}

export function createTeachingBoard({ overlay, controls, captureAnchor, worldToScreen, getZoom, canMoveBody, getStudentBounds, onStepChange, canRequestNext, isStepBusy, onRequestNext, onAdvance, onClear }) {
  const toggle = controls.querySelector('[data-ai-notes="toggle"]')
  const reset = controls.querySelector('[data-ai-notes="reset"]')
  const previous = controls.querySelector('[data-ai-notes="previous"]')
  const next = controls.querySelector('[data-ai-notes="next"]')
  const replay = controls.querySelector('[data-ai-notes="replay"]')
  const expand = controls.querySelector('[data-ai-notes="expand"]')
  const hint = controls.querySelector('.ai-board-hint')
  const caption = controls.querySelector('.ai-board-caption')
  const svgLayer = svg('svg', { id: 'ai-world-marks', class: 'ai-board-geometry', 'aria-hidden': 'true' })
  const world = document.createElement('div')
  world.className = 'ai-board-world'
  overlay.append(svgLayer, world)
  let plan, sourcePlan
  let areas = []
  let cards = [], geometry = []
  let index = 0, z = 0
  let visible = false
  let frame = 0
  let mode = 'guided', expanded = false
  let animateStep = -1
  let gesture = null

  const current = item => item.step <= index && !item.removed
  const canAdvance = () => visible && Boolean(plan) && index < plan.steps.length - 1
  const canContinue = () => visible && Boolean(plan) && mode !== 'general' && canRequestNext?.()
  const notifyStep = () => onStepChange?.(canAdvance())
  const project = (x, y) => {
    const pt = worldToScreen(x, y)
    return [pt.x, pt.y]
  }

  function save() {
    try {
      if (!plan) { localStorage.removeItem(storageKey); return }
      localStorage.setItem(storageKey, JSON.stringify({ plan: sourcePlan, anchor: areas[0], areas, index, visible,
        layout: cardLayout(), stepGated: true, expanded }))
    } catch { /* Storage may be unavailable. */ }
  }

  function cardLayout() {
    return Object.fromEntries(cards.map(({ id, x, y, width, height, removed, z }) => [id, { x, y, width, height, removed, z }]))
  }

  function bringToFront(item, commit = true) {
    for (const other of cards) other.node.classList.toggle('is-selected', item === other)
    item.z = ++z
    item.node.style.zIndex = item.z
    if (commit) { refresh(); queueMicrotask(save) }
  }

  function startGesture(event, handle, item, sizing) {
    event.stopPropagation()
    if (event.button !== 0 || gesture) return
    event.preventDefault()
    handle.focus({ preventScroll: true })
    bringToFront(item, false)
    handle.setPointerCapture(event.pointerId)
    gesture = { id: event.pointerId, item, handle, sizing, start: { ...item }, x: event.clientX, y: event.clientY }
  }

  overlay.addEventListener('pointermove', moveGesture, true)
  overlay.addEventListener('pointerup', endGesture, true)
  overlay.addEventListener('pointercancel', endGesture, true)
  overlay.addEventListener('lostpointercapture', endGesture, true)
  window.addEventListener('blur', () => {
    if (!gesture) return
    const { handle, id } = gesture
    if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id)
    gesture = null
    save()
  })
  function moveGesture(event) {
    if (gesture?.id !== event.pointerId) return
    event.preventDefault()
    const { item, start, sizing, x, y } = gesture
    resizeOrMove(item, sizing, start, (event.clientX - x) / getZoom(), (event.clientY - y) / getZoom())
    refresh()
  }
  function endGesture(event) {
    if (gesture?.id !== event.pointerId) return
    gesture = null
    save()
  }

  function edge(entry) {
    if (!entry.target || !current(entry.target)) return entry
    const box = entry.target
    const { action } = entry
    const { x1: sx, y1: sy } = action
    const cx = box.x + box.width / 2
    const cy = box.y + box.height / 2
    const scale = Math.min(box.width / 2 / Math.abs(sx - cx), box.height / 2 / Math.abs(sy - cy), 1)
    const x2 = cx + (sx - cx) * scale
    const y2 = cy + (sy - cy) * scale
    return { ...entry, action: { ...action, x2, y2 } }
  }

  function sizeCard(item) {
    if (!item.content) return
    const { body, content } = item
    const math = item.kind === 'math'
    content.style.width = math ? 'max-content' : body.clientWidth + 'px'
    const size = Math.min(2.4, body.clientWidth / Math.max(1, content.offsetWidth), body.clientHeight / Math.max(1, content.offsetHeight))
    content.style.transform = 'scale(' + Math.max(.01, math ? size : Math.min(size, 1.35)) + ')'
  }

  function layout() {
    frame = 0
    if (!visible || !plan) return
    const { width: clientWidth, height: clientHeight } = overlay.getBoundingClientRect()
    const { x, y } = worldToScreen(0, 0)
    const zoom = getZoom()
    for (const item of cards) {
      item.node.hidden = !current(item)
      if (!current(item)) continue
      const screen = worldToScreen(item.x, item.y)
      item.node.style.transform = 'translate(' + screen.x + 'px,' + screen.y + 'px) scale(' + zoom + ')'
      if (item.measuredWidth !== item.width || item.measuredHeight !== item.height) {
        item.node.style.width = item.width + 'px'
        item.node.style.height = item.height + 'px'
        sizeCard(item)
        item.measuredWidth = item.width
        item.measuredHeight = item.height
      }
    }
    const layerKey = JSON.stringify([x, y, getZoom(), clientWidth, clientHeight, index,
      ...geometry.flatMap(entry => entry.target ? [entry.target.x, entry.target.y, entry.target.width, entry.target.height, entry.target.removed] : [])])
    if (layerKey === svgLayer.dataset.layout) return
    svgLayer.dataset.layout = layerKey
    svgLayer.setAttribute('viewBox', '0 0 ' + Math.max(1, clientWidth) + ' ' + Math.max(1, clientHeight))
    svgLayer.replaceChildren()
    drawGeometry(svgLayer, geometry.filter(entry => entry.step <= index).map(edge), project, animateStep)
    animateStep = -1
  }

  function refresh() {
    if (visible && !frame) frame = requestAnimationFrame(layout)
  }

  function updateControls() {
    overlay.hidden = !visible || !plan
    controls.hidden = !plan
    toggle.textContent = visible ? '隱藏 AI 筆記' : '顯示 AI 筆記'
    toggle.setAttribute('aria-pressed', String(visible))
    previous.disabled = !visible || index === 0
    next.disabled = isStepBusy?.() || (!canAdvance() && !canContinue())
    replay.disabled = !visible
    reset.disabled = !cards.length
    expand.hidden = mode !== 'general' || (plan?.steps.length ?? 0) < 2
    expand.disabled = !visible || index === (plan?.steps.length ?? 1) - 1
    hint.hidden = mode === 'general' || (!canAdvance() && !canContinue())
    renderMath(caption, plan ? `步驟 ${index + 1} / ${plan.steps.length}${expanded ? ' · 已展開' : ''} ${plan.steps[index].caption}` : '')
  }

  function update(animate = false) {
    animateStep = animate ? index : -1
    if (animate) delete svgLayer.dataset.layout
    updateControls()
    for (const item of cards) {
      if (item.graph) {
        item.graph.replaceChildren()
        drawGeometry(item.graph, item.entries.filter(entry => entry.step <= index), (x, y) => [28 + x * 344, 20 + y * 200], animate ? index : -1)
      }
      const diagramStage = item.stages?.findLast(stage => stage.step <= index)
      if (diagramStage && (diagramStage !== item.renderedStage || animate)) {
        renderDiagram(item.diagram, diagramStage.action)
        item.renderedStage = diagramStage
      } else if (!diagramStage && item.renderedStage) {
        item.diagram.replaceChildren()
        item.renderedStage = null
      }
      const active = (diagramStage?.step ?? item.step) === index
      item.node.classList.toggle('is-current-step', active)
      item.node.classList.toggle('is-past-step', !active && item.step < index)
      item.node.classList.remove('ai-board-reveal')
      if (animate && active) {
        // Restart the same CSS animation when replaying the current step.
        void item.node.offsetWidth
        item.node.classList.add('ai-board-reveal')
      }
    }
    refresh()
    save()
    notifyStep()
  }

  function resetScene() {
    gesture = null
    plan = sourcePlan = null
    areas = []
    cards = []
    geometry = []
    world.replaceChildren()
    svgLayer.replaceChildren()
    delete svgLayer.dataset.layout
    index = 0
    expanded = false
    z = 0
    visible = false
  }

  function remove(item) {
    item.removed = true
    update()
  }

  function build(value, stepAreas, saved = {}) {
    sourcePlan = value
    plan = expandTeachingDiagrams(value)
    areas = stepAreas
    const scene = separateCards(plan, areas)
    cards = scene.cards
    geometry = scene.geometry
    for (const item of cards) {
      const position = saved[item.id]
      if (position) {
        for (const key of ['x', 'y', 'width', 'height', 'z']) {
          if (Number.isFinite(position[key])) item[key] = position[key]
        }
        item.width = Math.max(minWidth, item.width)
        item.height = Math.max(minHeight, item.height)
        item.z = clamp(Math.round(item.z), 1, 100000)
        item.removed = position.removed === true
      }
      z = Math.max(z, item.z)
      item.node = cardNode(item, startGesture, remove, bringToFront, canMoveBody)
      item.node.hidden = !current(item)
      item.node.style.zIndex = item.z
      world.append(item.node)
    }
  }

  function clear() {
    resetScene()
    update()
    onClear?.()
  }

  function show(value, snapshot, { append = false, model = false } = {}) {
    const normalized = normalizeBoardPlan(value, { model })
    if (!normalized) return false
    const area = worldAnchor(normalized.mode === 'overlay' && snapshot ? snapshot : captureAnchor(),
      normalized.mode === 'demo', getStudentBounds())
    // Keep independently positioned cards when the model returns the next hint.
    const keep = append && sourcePlan && sourcePlan.steps.length < 24
    const firstNew = keep ? plan.steps.length : 0
    const layout = keep ? cardLayout() : {}
    const combined = keep ? { mode: sourcePlan.mode, steps: [...sourcePlan.steps,
      ...normalized.steps.map(step => ({ ...step, layoutMode: normalized.mode }))] } : normalized
    const stepAreas = [...(keep ? areas : []), ...normalized.steps.map(() => area)]
    resetScene()
    index = firstNew
    build(combined, stepAreas, layout)
    visible = true
    update(true)
    return true
  }

  function restore() {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey))
      const value = normalizeBoardPlan(saved?.plan, { maxSteps: 31 })
      const area = saved?.anchor
      const validArea = box => box && ['x', 'y', 'width', 'height'].every(key => Number.isFinite(box[key])) && box.width > 0 && box.height > 0
      if (!value || !validArea(area)) return
      const stepAreas = value.steps.map((_, i) => validArea(saved.areas?.[i]) ? saved.areas[i] : area)
      build(value, stepAreas, saved.layout || {})
      visible = saved.visible !== false
      index = saved.stepGated && !saved.expanded && Number.isInteger(saved.index) ? clamp(saved.index, 0, plan.steps.length - 1) : 0
      update()
    } catch { /* Ignore legacy or damaged layouts. */ }
  }

  function bounds() {
    if (!visible || !plan) return []
    const boxes = cards.filter(current).map(({ x, y, width, height }) =>
      ({ minX: x, minY: y, maxX: x + width, maxY: y + height }))
    for (const entry of geometry) {
      if (entry.step > index) continue
      const { action } = edge(entry)
      const points = action.points || []
      const xs = [action.x, action.x1, action.x2, action.cx, ...points.map(point => point[0])].filter(Number.isFinite)
      const ys = [action.y, action.y1, action.y2, action.cy, ...points.map(point => point[1])].filter(Number.isFinite)
      if ('w' in action) xs.push(action.x + action.w)
      if ('h' in action) ys.push(action.y + action.h)
      if (xs.length && ys.length) boxes.push({
        minX: Math.min(...xs), minY: Math.min(...ys), maxX: Math.max(...xs), maxY: Math.max(...ys),
      })
    }
    return boxes
  }

  toggle.addEventListener('click', () => {
    visible = !visible
    update()
  })
  function advance() {
    if (isStepBusy?.() || !canAdvance()) return false
    index += 1
    expanded = false
    update(true)
    onAdvance?.(revealedStepText(plan.steps[index]))
    return true
  }
  previous.addEventListener('click', () => {
    if (!visible || index === 0) return
    index -= 1
    expanded = false
    update()
  })
  next.addEventListener('click', () => {
    if (!advance() && canContinue()) onRequestNext?.()
  })
  replay.addEventListener('click', () => update(true))
  expand.addEventListener('click', () => {
    if (mode !== 'general' || !canAdvance()) return
    index = plan.steps.length - 1
    expanded = true
    update()
  })
  reset.addEventListener('click', () => {
    for (const item of cards) Object.assign(item, item.home)
    update()
  })
  controls.querySelector('[data-ai-notes="clear"]').addEventListener('click', clear)
  new ResizeObserver(refresh).observe(overlay.parentElement)
  document.fonts?.addEventListener('loadingdone', () => cards.filter(current).forEach(sizeCard))
  window.addEventListener('pagehide', save)
  function setMode(nextMode) {
    if (nextMode === mode) return
    mode = nextMode
    if (mode !== 'general' && expanded) {
      index = 0
      expanded = false
    }
    update()
  }
  return { show, clear, refresh, restore, bounds, advance, setMode, canAdvance, updateControls }
}
