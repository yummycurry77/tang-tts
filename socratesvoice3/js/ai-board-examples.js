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
      { type: 'axes', x: .14, y: .10, w: .73, h: .58, xRange: [-2, 4], yRange: [-5, 6] },
      { type: 'curve', points: Array.from({ length: 25 }, (_, i) => {
        const x = -2 + i / 4
        return [x, x * x - 2 * x - 3]
      }) },
    ] },
    { caption: '標出頂點與兩個 $x$ 軸交點。', actions: [
      { type: 'point', x: 1, y: -4, space: 'axes', label: '$(1,-4)$', color: '#b42318' },
      { type: 'point', x: -1, y: 0, space: 'axes', label: '$(-1,0)$' },
      { type: 'point', x: 3, y: 0, space: 'axes', label: '$(3,0)$' },
    ] },
    { caption: '配方後直接讀出頂點。', actions: [
      { type: 'math', x: .10, y: .78, latex: 'y=(x-1)^2-4', label: '配方法' },
    ] },
  ],
}

export const boardExamples = { overlay, demo }
