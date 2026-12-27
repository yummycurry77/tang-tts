import { normalizeBoardPlan } from './board-plan.js'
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

function placeCards(cards, width, height) {
  const placed = []
  for (const { node, at: [x, y] } of cards) {
    node.hidden = false
    const w = node.offsetWidth
    const h = node.offsetHeight
    const left = clamp(x, 0, Math.max(0, width - w))
    const bottom = Math.max(0, height - h)
    const preferred = clamp(y, 0, bottom)
    const conflicts = top => placed.some(rect =>
      left < rect.right + 4 && left + w + 4 > rect.left && top < rect.bottom + 4 && top + h + 4 > rect.top)
    const offsets = placed.map(rect => rect.bottom + 4).sort((a, b) => a - b)
    const candidates = [preferred, ...offsets.filter(top => top >= preferred), 0, ...offsets.filter(top => top < preferred)]
    const top = candidates.find(candidate => candidate <= bottom && !conflicts(candidate))
    if (top === undefined) {
      node.hidden = true
      continue
    }
    node.style.left = left + 'px'
    node.style.top = top + 'px'
    placed.push({ left, top, right: left + w, bottom: top + h })
  }
}

function drawScene(surface, steps, project, animateStep) {
  const { width, height } = surface.getBoundingClientRect()
  if (!width || !height) return
  const geometry = svg('svg', { class: 'ai-board-geometry', viewBox: '0 0 ' + width + ' ' + height, 'aria-hidden': 'true' })
  const labels = document.createElement('div')
  labels.className = 'ai-board-labels'
  const cards = []
  let graph = null

  function addCard(action, at, animate, point = false) {
    const node = document.createElement('div')
    node.className = 'ai-board-card'
    if (point) node.classList.add('ai-board-point-label')
    if (animate) node.classList.add('ai-board-reveal')
    node.style.color = action.color
    if (action.type === 'math') {
      if (action.label) {
        const heading = document.createElement('strong')
        heading.textContent = action.label
        node.append(heading)
      }
      const formula = document.createElement('span')
      renderFormula(formula, action.latex)
      node.append(formula)
    } else {
      renderMath(node, action.text ?? action.label)
    }
    labels.append(node)
    cards.push({ node, at })
  }

  steps.forEach((step, index) => {
    const animate = index === animateStep
    const actionLayer = svg('g')
    if (animate) actionLayer.classList.add('ai-board-reveal')
    geometry.append(actionLayer)
    for (const action of step.actions) {
      const { type, x, y, w, h, x1, y1, x2, y2, color } = action
      switch (type) {
        case 'axes':
          graph = graphFor(action, project, actionLayer, animate)
          break
        case 'curve': {
          if (!graph) break
          const [[left, top], [right, bottom]] = graph.bounds
          const clipId = 'ai-board-curve-' + index + '-' + actionLayer.childElementCount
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
          if (px < 0 || px > width || py < 0 || py > height) break
          actionLayer.append(svg('circle', { cx: px, cy: py, r: 4, fill: color, stroke: '#ffffff', 'stroke-width': 1 }))
          if (action.label) addCard(action, [px + 4, py + 4], animate, true)
          break
        }
        case 'math':
        case 'text': {
          const [px, py] = project(x, y)
          if (px >= 0 && px <= width && py >= 0 && py <= height) addCard(action, [px, py], animate)
          break
        }
      }
    }
  })
  surface.replaceChildren(geometry, labels)
  placeCards(cards, width, height)
  return () => {
    const bounds = surface.getBoundingClientRect()
    placeCards(cards, bounds.width, bounds.height)
  }
}

export function createTeachingBoard({ overlay, demo, controls, captureAnchor, projectAnchor }) {
  const demoSurface = demo.querySelector('.ai-board-surface')
  const toggle = controls.querySelector('[data-ai-notes="toggle"]')
  const previous = controls.querySelector('[data-ai-notes="previous"]')
  const next = controls.querySelector('[data-ai-notes="next"]')
  const replay = controls.querySelector('[data-ai-notes="replay"]')
  const caption = controls.querySelector('.ai-board-caption')
  let plan = null
  let anchor = null
  let index = 0
  let visible = false
  let timer = 0
  let frame = 0
  let sceneKey = ''
  let reposition = null
  let animateStep = -1

  function layout() {
    frame = 0
    if (!visible || !plan) return
    const surface = plan.mode === 'demo' ? demoSurface : overlay
    const { width, height } = surface.getBoundingClientRect()
    if (!width || !height) return
    const project = plan.mode === 'demo'
      ? (x, y) => [x * width, y * height]
      : (x, y) => projectAnchor(anchor, x, y)
    const corners = [project(0, 0), project(1, 1)]
    const key = JSON.stringify([width, height, corners, index])
    if (key === sceneKey) return
    sceneKey = key
    reposition = drawScene(surface, plan.steps.slice(0, index + 1), project, animateStep)
    animateStep = -1
  }

  function refresh() {
    if (visible && !frame) frame = requestAnimationFrame(layout)
  }

  function update(animate = false) {
    overlay.hidden = !visible || plan?.mode !== 'overlay'
    demo.hidden = !visible || plan?.mode !== 'demo'
    controls.hidden = !plan
    toggle.textContent = visible ? '隱藏 AI 筆記' : '顯示 AI 筆記'
    toggle.setAttribute('aria-pressed', String(visible))
    previous.disabled = !visible || index === 0
    next.disabled = !visible || index === (plan?.steps.length ?? 0) - 1
    replay.disabled = !visible
    const step = plan?.steps[index]
    renderMath(caption, step ? '第 ' + (index + 1) + '／' + plan.steps.length + ' 步' + (step.caption ? ' · ' + step.caption : '') : '')
    animateStep = animate ? index : -1
    sceneKey = ''
    refresh()
  }

  function scheduleStep() {
    clearTimeout(timer)
    if (!visible || !plan || index >= plan.steps.length - 1) return
    const duration = clamp(1500 + plan.steps[index].caption.length * 75, 3000, 8000)
    timer = setTimeout(() => {
      index += 1
      update(true)
      scheduleStep()
    }, duration)
  }

  function clear() {
    clearTimeout(timer)
    plan = null
    anchor = null
    visible = false
    index = 0
    overlay.replaceChildren()
    demoSurface.replaceChildren()
    reposition = null
    update()
  }

  function show(value, snapshot) {
    const normalized = normalizeBoardPlan(value)
    if (!normalized) return false
    clear()
    plan = normalized
    anchor = snapshot || captureAnchor()
    visible = true
    update(true)
    scheduleStep()
    return true
  }

  toggle.addEventListener('click', () => {
    clearTimeout(timer)
    visible = !visible
    update()
  })
  const go = offset => {
    clearTimeout(timer)
    index = clamp(index + offset, 0, plan.steps.length - 1)
    update(offset > 0)
  }
  previous.addEventListener('click', () => go(-1))
  next.addEventListener('click', () => go(1))
  replay.addEventListener('click', () => {
    index = 0
    update(true)
    scheduleStep()
  })
  controls.querySelector('[data-ai-notes="clear"]').addEventListener('click', clear)
  const observer = new ResizeObserver(refresh)
  observer.observe(overlay.parentElement)
  observer.observe(demoSurface)
  document.fonts?.addEventListener('loadingdone', () => reposition?.())
  return { show, clear, refresh }
}
