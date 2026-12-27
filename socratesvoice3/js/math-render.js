const mathTokens = /\\[\s\S]|\$\$?|\r?\n/g

export function mathSegments(value) {
  const text = String(value ?? '')
  const segments = []
  const tokens = Array.from(text.matchAll(mathTokens))
  const closers = { '$': '$', '$$': '$$', '\\(': '\\)', '\\[': '\\]' }
  let start = 0
  for (let i = 0; i < tokens.length; i += 1) {
    const { 0: opening, index } = tokens[i]
    const closing = closers[opening]
    if (!closing || (opening === '$' && /\s/.test(text[index + 1] || ' '))) continue
    const bodyStart = index + opening.length
    for (let j = i + 1; j < tokens.length; j += 1) {
      const end = tokens[j]
      if (end.index - bodyStart > 2400 || (opening === '$' && /\n/.test(end[0]))) break
      if (end[0] !== closing) {
        if (closing !== '$$' && closers[end[0]] === '$$') break
        continue
      }
      const body = text.slice(bodyStart, end.index)
      const price = /^\d[\d,.]*\s*[\p{Script=Han}，。；：]/u.test(body)
      if (!body.trim() || (opening === '$' && (/\s$/.test(body) || /\d/.test(text[end.index + 1] || '') || price))) break
      if (index > start) segments.push({ text: text.slice(start, index) })
      start = end.index + closing.length
      segments.push({ text: text.slice(index, start), latex: body.trim(), display: opening === '$$' || opening === '\\[' })
      i = j
      break
    }
  }
  if (start < text.length) segments.push({ text: text.slice(start) })
  return segments
}

export function renderFormula(target, latex, displayMode = false, fallback = latex) {
  try {
    if (globalThis.katex) {
      globalThis.katex.render(latex, target, {
        displayMode, throwOnError: false, trust: false, maxExpand: 100, maxSize: 10,
      })
      return
    }
  } catch { /* Keep the source readable if rendering fails. */ }
  target.textContent = fallback
}

const renderedText = new WeakMap()

export function renderMath(target, value) {
  const text = String(value ?? '')
  if (renderedText.get(target) === text) return false
  renderedText.set(target, text)
  const doc = target.ownerDocument
  const content = doc.createDocumentFragment()
  for (const part of mathSegments(text)) {
    if (part.latex === undefined) {
      content.append(doc.createTextNode(part.text.replace(/\\\$/g, '$')))
    } else {
      const formula = doc.createElement('span')
      formula.className = part.display ? 'math-display' : 'math-inline'
      renderFormula(formula, part.latex, part.display, part.text)
      content.append(formula)
    }
  }
  target.replaceChildren(content)
  return true
}
