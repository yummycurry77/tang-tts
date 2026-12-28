const overlay = {
  mode: 'overlay',
  steps: [
    { caption: '圈出要移項的 $+3$。', actions: [
      { type: 'circle', x: .25, y: .29, w: .14, h: .10 },
      { type: 'arrow', x1: .40, y1: .34, x2: .54, y2: .34 },
      { type: 'math', x: .56, y: .28, latex: '2x=7-3', label: '移項要變號' },
    ] },
    { caption: '先算右邊。', actions: [{ type: 'math', x: .56, y: .43, latex: '2x=4' }] },
    { caption: '等式兩邊同除以二。', actions: [{ type: 'math', x: .56, y: .58, latex: 'x=2' }] },
  ],
}

const demo = {
  mode: 'demo',
  steps: [
    { caption: '描出 $y=x^2-2x-3$ 的拋物線。', actions: [
      { type: 'quadratic_diagram', a: 1, b: -2, c: -3 },
    ] },
    { caption: '配方後直接讀出頂點。', actions: [
      { type: 'math', x: .10, y: .78, latex: 'y=(x-1)^2-4', label: '配方法' },
    ] },
  ],
}

const lens = {
  mode: 'demo',
  steps: [{ actions: [{
    type: 'lens_diagram',
    lensType: 'convex',
    focalLength: 1,
    objectDistance: 2,
    objectHeight: 1,
    showRays: ['parallel', 'center', 'focal'],
    revealStep: 1,
  }] }],
}

export const boardExamples = { overlay, demo, lens }
