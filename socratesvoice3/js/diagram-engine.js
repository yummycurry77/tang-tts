const SVG_NS = 'http://www.w3.org/2000/svg'
const rayNames = ['parallel', 'center', 'focal']
const rayColors = { parallel: '#a65100', center: '#0f766e', focal: '#334e68' }
const positive = value => typeof value === 'number' && Number.isFinite(value) && value > 0
const coefficient = value => typeof value === 'number' && Number.isFinite(value) && Math.abs(value) <= 10000
const clamp = (value, min, max) => Math.max(min, Math.min(value, max))
const format = value => String(Number(value.toPrecision(3)))

export function normalizeDiagram(value) {
  if (value?.type === 'lens_diagram') {
    const { type, lensType, focalLength, objectDistance, objectHeight } = value
    if (!['convex', 'concave'].includes(lensType) ||
        ![focalLength, objectDistance, objectHeight].every(positive)) return null
    const d = objectDistance / focalLength
    const h = objectHeight / focalLength
    if (d < .05 || d > 100 || h < .01 || h > 20) return null
    const showRays = rayNames.filter(name => !Array.isArray(value.showRays) || value.showRays.includes(name))
    const revealStep = Number.isInteger(value.revealStep) ? clamp(value.revealStep, 1, 5) : 1
    return { type, lensType, focalLength, objectDistance, objectHeight, showRays, revealStep }
  }
  if (value?.type === 'quadratic_diagram') {
    const { type, a, b, c } = value
    if (![a, b, c].every(coefficient) || Math.abs(a) < .0001) return null
    return { type, a, b, c }
  }
  return null
}

// Coordinates are in focal-length units. The lens is x=0 and positive y is up.
export function lensGeometry(diagram) {
  const { lensType, focalLength, objectDistance, objectHeight, showRays } = diagram
  const power = lensType === 'convex' ? 1 : -1
  const d = objectDistance / focalLength
  const h = objectHeight / focalLength
  const denominator = power * d - 1
  const atFocus = Math.abs(denominator) <= Number.EPSILON * 4
  const x = atFocus ? Infinity : d / denominator
  const image = atFocus ? null : { x, y: -x * h / d, virtual: x < 0 }
  const rays = {
    parallel: { y: h, slope: -power * h },
    center: { y: 0, slope: -h / d },
    focal: atFocus ? null : { y: -power * h / (d - power), slope: 0 },
  }
  return {
    object: [-d, h], image, atFocus,
    rays: showRays.flatMap(name => rays[name] ? [{ name, ...rays[name] }] : []),
  }
}

function svg(parent, name, attributes, text) {
  const node = parent.ownerDocument.createElementNS(SVG_NS, name)
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value)
  if (text) node.textContent = text
  parent.append(node)
  return node
}

function label(parent, x, y, text, { anchor = 'middle', color = '#523923' } = {}) {
  svg(parent, 'text', { x, y, 'text-anchor': anchor, 'font-size': 12, fill: color }, text)
}

function line(parent, [x1, y1], [x2, y2], stroke, dashed = false, width = 1.8) {
  svg(parent, 'line', { x1, y1, x2, y2, stroke, 'stroke-width': width,
    'stroke-dasharray': dashed ? '5 4' : 'none', 'stroke-linecap': 'round' })
}

function arrow(parent, from, to, color, dashed = false) {
  line(parent, from, to, color, dashed, 3)
  const [x, y] = to
  const back = from[1] < y ? -8 : 8
  svg(parent, 'path', { d: `M ${x - 5} ${y + back} L ${x} ${y} L ${x + 5} ${y + back}`,
    stroke: color, 'stroke-width': 2, fill: 'none', 'stroke-linejoin': 'round' })
}

function lightRay(parent, start, end, color) {
  line(parent, start, end, color)
  const length = Math.hypot(end[0] - start[0], end[1] - start[1])
  if (length < 28) return
  const dx = (end[0] - start[0]) / length
  const dy = (end[1] - start[1]) / length
  const [x, y] = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2]
  svg(parent, 'path', { d: `M ${x - dx * 7 - dy * 3} ${y - dy * 7 + dx * 3} L ${x} ${y}
    L ${x - dx * 7 + dy * 3} ${y - dy * 7 - dx * 3}`, stroke: color, 'stroke-width': 1.8, fill: 'none' })
}

export const diagramViewBox = '0 0 480 300'

export function lensRayStages(diagram) {
  const { object, rays } = lensGeometry(diagram)
  const aperture = Math.max(4, object[1] * 3.5)
  return rays.filter(ray => Math.abs(ray.y) <= aperture)
}

function drawLens(root, diagram) {
  const { object, image } = lensGeometry(diagram)
  const rays = lensRayStages(diagram)
  const { revealStep, lensType } = diagram
  const objectHeight = object[1]
  // An almost focal object can place its image far off screen. Keep the
  // object and the focal markers readable while clipping the outgoing rays.
  const limitX = Math.max(7, -object[0] * 1.7)
  const limitY = Math.max(4, objectHeight * 3.5)
  const imageFits = image && Math.abs(image.x) <= limitX && Math.abs(image.y) <= limitY
  const left = Math.min(-2.6, object[0] * 1.13, imageFits ? image.x * 1.13 : 0)
  const right = Math.max(2.6, imageFits ? image.x * 1.2 : 0)
  const lensHeight = Math.max(1.15, objectHeight * 1.2,
    ...rays.filter(ray => Math.abs(ray.y) <= limitY).map(ray => Math.abs(ray.y) * 1.12))
  const top = Math.max(lensHeight, imageFits ? image.y * 1.15 : 0)
  const bottom = Math.min(-lensHeight, imageFits ? image.y * 1.15 : 0)
  const scale = Math.min(396 / (right - left), 194 / (top - bottom))
  const project = ([x, y]) => [240 + (x - (left + right) / 2) * scale, 135 - (y - (top + bottom) / 2) * scale]
  const [center, axis] = project([0, 0])
  const [, lensTop] = project([0, lensHeight])
  const [, lensBottom] = project([0, -lensHeight])
  const defs = svg(root, 'defs', {})
  const clipId = root.id + '-rays'
  svg(svg(defs, 'clipPath', { id: clipId }), 'rect', { x: 16, y: 24, width: 448, height: 224 })
  const beam = svg(root, 'g', { 'clip-path': `url(#${clipId})` })
  line(root, [16, axis], [464, axis], '#91816f')
  const [rim, middle] = lensType === 'convex' ? [0, 24] : [13, -1]
  svg(root, 'path', { d: `M ${center - rim} ${lensTop} Q ${center - middle} ${axis} ${center - rim} ${lensBottom}
    L ${center + rim} ${lensBottom}
    Q ${center + middle} ${axis} ${center + rim} ${lensTop} Z`,
    fill: '#e7f5f3', stroke: '#0f766e', 'stroke-width': 1.4, 'fill-opacity': .6 })
  label(root, center, 17, lensType === 'convex' ? '凸透鏡' : '凹透鏡')
  for (const [position, text] of [[-2, '2F'], [-1, 'F'], [1, 'F′'], [2, '2F′']]) {
    const [x, y] = project([position, 0])
    line(root, [x, y - 4], [x, y + 4], '#756553')
    label(root, x, y + 17, text)
  }
  arrow(root, project([object[0], 0]), project(object), '#713d18')
  const [objectX, objectY] = project(object)
  label(root, objectX, objectY - 8, '物體')
  const visibleRays = rays.slice(0, revealStep - 1)
  visibleRays.forEach(({ name, y, slope }) => {
    const color = rayColors[name]
    lightRay(beam, project(object), project([0, y]), color)
    const edge = slope > 0 ? (top - y) / slope : slope < 0 ? (bottom - y) / slope : right
    const endX = Math.max(0, Math.min(right, edge))
    lightRay(beam, project([0, y]), project([endX, y + slope * endX]), color)
    if (image?.virtual) {
      const back = Math.max(left, image.x)
      line(beam, project([0, y]), project([back, y + slope * back]), color, true)
    }
  })
  if (revealStep >= 2) root.append(beam)
  if (revealStep >= 5 && imageFits) {
    arrow(root, project([image.x, 0]), project([image.x, image.y]), '#9c302c', image.virtual)
    const [x, y] = project([image.x, image.y])
    label(root, x, y + (image.y < 0 ? 15 : -8), image.virtual ? '正立虛像' : '倒立實像', { color: '#9c302c' })
  }
  if (revealStep >= 5) {
    let description = '出射光彼此平行，像在無限遠'
    if (image) {
      const magnification = Math.abs(image.y / objectHeight)
      const size = Math.abs(magnification - 1) < 1e-9 ? '等大' : magnification > 1 ? '放大' : '縮小'
      description = `${image.virtual ? '正立虛像' : '倒立實像'} · ${size} · 像距 ${format(Math.abs(image.x))}f${imageFits ? '' : '（畫面外）'}`
    }
    label(root, 240, 281, description)
  }
  const legend = visibleRays.map(({ name }) => ({ parallel: '平行光線', center: '通過光心', focal: '焦點光線' })[name])
  if (legend.length) label(root, 240, 260, legend.join('　／　') + (image?.virtual ? '　（虛線為反向延長）' : ''))
}

function drawQuadratic(root, { a, b, c }) {
  const vertex = -b / (2 * a)
  const discriminant = b * b - 4 * a * c
  const halfSum = -(b + (b < 0 ? -1 : 1) * Math.sqrt(Math.max(0, discriminant))) / 2
  const roots = discriminant === 0 ? [vertex] : discriminant > 0 ? [halfSum / a, c / halfSum] : []
  const left = Math.min(-2, vertex - 2, ...roots.map(x => x - 1))
  const right = Math.max(2, vertex + 2, ...roots.map(x => x + 1))
  const f = x => (a * x + b) * x + c
  const low = Math.min(0, f(vertex), f(left), f(right))
  const high = Math.max(1, f(vertex), f(left), f(right))
  const project = (x, y) => [34 + (x - left) * 412 / (right - left), 253 - (y - low) * 211 / (high - low)]
  line(root, project(left, 0), project(right, 0), '#91816f')
  line(root, project(0, low), project(0, high), '#91816f')
  label(root, 452, project(0, 0)[1] + 4, 'x', { anchor: 'start' })
  label(root, project(0, 0)[0], 34, 'y')
  const start = project(left, f(left))
  const end = project(right, f(right))
  const control = project((left + right) / 2, f(left) + (right - left) / 2 * (2 * a * left + b))
  svg(root, 'path', { d: `M ${start.join(' ')} Q ${control.join(' ')} ${end.join(' ')}`,
    stroke: '#0f766e', 'stroke-width': 2.4, fill: 'none' })
  const linear = b ? ` ${b < 0 ? '−' : '+'} ${format(Math.abs(b))}x` : ''
  const constant = c ? ` ${c < 0 ? '−' : '+'} ${format(Math.abs(c))}` : ''
  label(root, 240, 281, `y = ${format(a)}x²${linear}${constant}`)
  for (const rootX of roots) {
    if (rootX === vertex) continue
    const [x, y] = project(rootX, 0)
    svg(root, 'circle', { cx: x, cy: y, r: 3, fill: '#334e68' })
    label(root, x, y + 16, format(rootX))
  }
  const [x, y] = project(vertex, f(vertex))
  svg(root, 'circle', { cx: x, cy: y, r: 4, fill: '#a65100' })
  label(root, x, y + (a > 0 ? 16 : -9), `頂點 (${format(vertex)}, ${format(f(vertex))})`)
}

export function renderDiagram(root, diagram) {
  root.replaceChildren()
  if (diagram.type === 'lens_diagram') drawLens(root, diagram)
  else if (diagram.type === 'quadratic_diagram') drawQuadratic(root, diagram)
}
