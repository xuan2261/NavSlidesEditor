const SAFE_COLORS = new Set(
  'black,white,red,green,blue,cyan,magenta,yellow,orange,purple,pink,brown,gray,grey,darkgray,lightgray,teal,violet,olive,lime,navy,maroon,indigo,amber,emerald,rose,slate,silver,gold'.split(
    ','
  )
)
const SYMBOLS = {
  '%': '%',
  '&': '&amp;',
  $: '$',
  _: '_',
  '#': '#',
  '{': '{',
  '}': '}',
  ldots: '&hellip;',
  dots: '&hellip;',
  times: '&times;',
  pm: '&plusmn;',
  checkmark: '&#10003;',
  textbackslash: '\\',
}
const WRAPS = {
  textbf: ['<strong>', '</strong>'],
  textit: ['<em>', '</em>'],
  emph: ['<em>', '</em>'],
  texttt: ['<code>', '</code>'],
  underline: ['<u>', '</u>'],
  textsc: ['<span style="font-variant:small-caps">', '</span>'],
}
const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
const hasLatexTabular = (source) =>
  /\\begin\{(?:tabular|tabularx|table)\b/.test(String(source || ''))
function safeColor(raw) {
  const c = String(raw || '').trim()
  if (SAFE_COLORS.has(c.toLowerCase())) return c.toLowerCase()
  if (/^#[0-9a-f]{3,8}$/i.test(c)) return c
  return /^rgba?\(\s*\d{1,3}\s*,\s*\d{1,3}\s*,\s*\d{1,3}(?:\s*,\s*(?:0|1|0?\.\d+))?\s*\)$/i.test(c)
    ? c
    : null
}
function readGroup(str, start, open = '{', close = '}') {
  let i = start
  while (i < str.length && /\s/.test(str[i])) i++
  if (str[i] !== open) return null
  let depth = 1,
    begin = ++i
  while (i < str.length && depth > 0) {
    if (str[i] === '\\' && i + 1 < str.length) {
      i += 2
      continue
    }
    if (str[i] === open) depth++
    else if (str[i] === close) depth--
    i++
  }
  return depth === 0 ? { content: str.slice(begin, i - 1), next: i } : null
}
function parseColSpec(spec, depth = 0) {
  const cols = [],
    vRules = [0],
    s = String(spec || '')
  for (let i = 0; i < s.length;) {
    const ch = s[i]
    if (/\s/.test(ch)) i++
    else if (ch === '|') {
      vRules[cols.length] = (vRules[cols.length] || 0) + 1
      i++
    } else if (ch === '*' && depth < 8) {
      const nG = readGroup(s, i + 1),
        pG = nG && readGroup(s, nG.next)
      if (nG && pG) {
        const sub = parseColSpec(pG.content, depth + 1)
        for (let r = 0, n = Math.min(64, Math.max(0, parseInt(nG.content, 10) || 0)); r < n; r++) {
          if (sub.vRules[0]) vRules[cols.length] = Math.max(vRules[cols.length] || 0, sub.vRules[0])
          sub.cols.forEach((c, idx) => {
            cols.push({ ...c })
            vRules.push(sub.vRules[idx + 1] || 0)
          })
        }
        i = pG.next
      } else i++
    } else if ('@!><'.includes(ch)) {
      const g = readGroup(s, i + 1)
      i = g ? g.next : i + 1
    } else if ('lcrX'.includes(ch)) {
      cols.push({ align: ch === 'c' ? 'center' : ch === 'r' ? 'right' : 'left', vAlign: 'top' })
      vRules.push(0)
      i++
    } else if ('pmb'.includes(ch)) {
      const wG = readGroup(s, i + 1),
        w = wG ? wG.content.trim() : ''
      const width = /^\d+(?:\.\d+)?(?:px|pt|em|rem|cm|mm|in|%)$/i.test(w) ? w : null
      cols.push({
        align: 'left',
        vAlign: ch === 'm' ? 'middle' : ch === 'b' ? 'bottom' : 'top',
        width,
      })
      vRules.push(0)
      i = wG ? wG.next : i + 1
    } else i++
  }
  return { cols, vRules }
}
function splitZero(str, sep) {
  const parts = []
  let depth = 0,
    start = 0
  for (let i = 0; i < str.length; i++) {
    const ch = str[i]
    if (ch === '\\') {
      if (sep === '\\\\' && depth === 0 && str[i + 1] === '\\') {
        parts.push(str.slice(start, i))
        i += 2
        while (i < str.length && /[ \t]/.test(str[i])) i++
        if (str[i] === '[') {
          const o = readGroup(str, i, '[', ']')
          if (o) i = o.next
        }
        start = i
        i--
      } else i++
    } else if (ch === '{') depth++
    else if (ch === '}') depth = Math.max(0, depth - 1)
    else if (sep === '&' && depth === 0 && ch === '&') {
      parts.push(str.slice(start, i))
      start = i + 1
    }
  }
  parts.push(str.slice(start))
  return parts
}
function extractRules(chunk) {
  const rules = []
  let s = chunk.trim()
  const re =
    /^\\(hline|toprule|midrule|bottomrule|cline|cmidrule)(?![a-zA-Z])(?:\([^)]*\)|\[[^\]]*\])*/
  for (let m; (m = re.exec(s));) {
    let next = m[0].length
    if (m[1] === 'cline' || m[1] === 'cmidrule') {
      const grp = readGroup(s, next)
      if (grp) {
        const rg = grp.content.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/)
        if (rg) rules.push({ kind: m[1], start: +rg[1], end: +(rg[2] || rg[1]) })
        next = grp.next
      }
    } else rules.push({ kind: m[1] })
    s = s.slice(next).trimStart()
  }
  return { rules, body: s }
}
function renderLatexInline(input) {
  const s = String(input || '')
  let out = ''
  for (let i = 0; i < s.length;) {
    if (s[i] === '$' && s[i + 1] === '$') {
      const end = s.indexOf('$$', i + 2)
      if (end >= 0) {
        out += `<span data-math-latex="${esc(s.slice(i + 2, end).trim())}" data-math-display="true"></span>`
        i = end + 2
        continue
      }
    }
    if (s[i] === '$') {
      let j = i + 1
      while (j < s.length && s[j] !== '$') j += s[j] === '\\' ? 2 : 1
      if (j < s.length) {
        out += `<span data-math-latex="${esc(s.slice(i + 1, j).trim())}"></span>`
        i = j + 1
        continue
      }
    }
    if (s[i] === '\\' && s[i + 1] === '(') {
      const end = s.indexOf('\\)', i + 2)
      if (end >= 0) {
        out += `<span data-math-latex="${esc(s.slice(i + 2, end).trim())}"></span>`
        i = end + 2
        continue
      }
    }
    if (s[i] === '\\') {
      if (s[i + 1] === '\\') {
        out += '<br>'
        i += 2
        continue
      }
      const sym = /^\\([%&_$#{}])/.exec(s.slice(i))
      if (sym) {
        out += SYMBOLS[sym[1]]
        i += 2
        continue
      }
      const cmdM = /^\\([a-zA-Z]+)/.exec(s.slice(i))
      if (cmdM) {
        const cmd = cmdM[1],
          after = i + cmdM[0].length
        if (SYMBOLS[cmd]) {
          out += SYMBOLS[cmd]
          i = after
          continue
        }
        if (WRAPS[cmd]) {
          const g = readGroup(s, after)
          if (g) {
            out += `${WRAPS[cmd][0]}${renderLatexInline(g.content)}${WRAPS[cmd][1]}`
            i = g.next
            continue
          }
        }
        if (cmd === 'textcolor') {
          const cG = readGroup(s, after),
            tG = cG && readGroup(s, cG.next)
          if (cG && tG) {
            const safe = safeColor(cG.content),
              inner = renderLatexInline(tG.content)
            out += safe ? `<span style="color:${esc(safe)}">${inner}</span>` : inner
            i = tG.next
            continue
          }
        }
      }
      i++
      continue
    }
    if (s[i] === '{') {
      const g = readGroup(s, i)
      if (g) {
        out += renderLatexInline(g.content)
        i = g.next
        continue
      }
    }
    out += s[i] === '~' ? '&nbsp;' : esc(s[i])
    i++
  }
  return out
}
function parseCellDirectives(rawCell) {
  let text = rawCell.trim(),
    colSpan = 1,
    rowSpan = 1,
    overrideCol = null
  const mc = /^\\multicolumn\b/.exec(text)
  if (mc) {
    const sG = readGroup(text, mc[0].length),
      spG = sG && readGroup(text, sG.next),
      tG = spG && readGroup(text, spG.next)
    if (tG) {
      colSpan = Math.max(1, Math.min(64, parseInt(sG.content, 10) || 1))
      const p = parseColSpec(spG.content)
      overrideCol = {
        align: p.cols[0]?.align || 'left',
        lb: p.vRules[0] || 0,
        rb: p.vRules[p.cols.length] || 0,
      }
      text = tG.content.trim()
    }
  }
  const mr = /^\\multirow\b/.exec(text)
  if (mr) {
    const rG = readGroup(text, mr[0].length),
      o1 = rG && readGroup(text, rG.next, '[', ']')
    const wG = rG && readGroup(text, o1 ? o1.next : rG.next),
      o2 = wG && readGroup(text, wG.next, '[', ']')
    const tG = wG && readGroup(text, o2 ? o2.next : wG.next)
    if (tG) {
      rowSpan = Math.max(1, Math.min(64, parseInt(rG.content, 10) || 1))
      text = tG.content.trim()
    }
  }
  return { text, colSpan, rowSpan, overrideCol }
}
function ruleCss(rules, c1, c2, side) {
  let heavy = false,
    norm = 0
  for (const r of rules || []) {
    if (r.kind === 'toprule' || r.kind === 'bottomrule') heavy = true
    else if (r.kind === 'hline' || r.kind === 'midrule') norm++
    else if ((r.kind === 'cline' || r.kind === 'cmidrule') && c2 >= r.start && c1 <= r.end) norm++
  }
  return heavy
    ? `border-${side}:2px solid currentColor;`
    : norm > 1
      ? `border-${side}:3px double currentColor;`
      : norm === 1
        ? `border-${side}:1px solid currentColor;`
        : ''
}
function renderLatexTabularHtml(source) {
  const cleaned = String(source || '').replace(/[^\n]*/g, (line) => {
    for (let i = 0; i < line.length; i++)
      if (line[i] === '\\') i++
      else if (line[i] === '%') return line.slice(0, i)
    return line
  })
  const envStart = /\\begin\{(tabularx|tabular\*|tabular)\}/.exec(cleaned)
  if (!envStart) return ''
  let pos = envStart.index + envStart[0].length
  if (envStart[1] !== 'tabular') {
    const w = readGroup(cleaned, pos)
    if (w) pos = w.next
  }
  const specGrp = readGroup(cleaned, pos)
  if (!specGrp) return ''
  const endM = new RegExp(`\\\\end\\{${envStart[1].replace('*', '\\*')}\\}`).exec(
    cleaned.slice(specGrp.next)
  )
  const endPos = endM ? specGrp.next + endM.index : cleaned.length
  const capRegion = cleaned.slice(0, envStart.index) + cleaned.slice(endPos),
    capM = /\\caption\b/.exec(capRegion),
    capG = capM && readGroup(capRegion, capM.index + capM[0].length)
  const { cols, vRules } = parseColSpec(specGrp.content),
    rows = []
  let pending = []
  for (const chunk of splitZero(cleaned.slice(specGrp.next, endPos), '\\\\')) {
    const { rules, body } = extractRules(chunk)
    if (!body.trim()) {
      ;(rows.length ? rows[rows.length - 1].bottomRules : pending).push(...rules)
      continue
    }
    rows.push({ topRules: [...pending, ...rules], bottomRules: [], cells: splitZero(body, '&') })
    pending = []
  }
  if (!rows.length) return ''
  if (pending.length) rows[rows.length - 1].bottomRules.push(...pending)
  const midIdx = rows.findIndex((r, i) => i > 0 && r.topRules.some((x) => x.kind === 'midrule'))
  const headEnd =
    midIdx > 0
      ? midIdx
      : rows.length > 1 &&
          rows[0].topRules.some((x) => x.kind === 'hline') &&
          rows[1].topRules.some((x) => x.kind === 'hline')
        ? 1
        : 0
  const covered = new Set()
  const renderRow = (row, rIdx, isHead) => {
    let colIdx = 0
    const tag = isHead ? 'th' : 'td',
      scope = isHead ? ' scope="col"' : ''
    return `<tr>${row.cells
      .map((raw) => {
        const { text, colSpan, rowSpan, overrideCol } = parseCellDirectives(raw)
        if (covered.has(`${rIdx}:${colIdx}`)) {
          colIdx += colSpan
          return ''
        }
        for (let dr = 1; dr < rowSpan; dr++)
          for (let dc = 0; dc < colSpan; dc++) covered.add(`${rIdx + dr}:${colIdx + dc}`)
        const col = cols[colIdx] || { align: 'left', vAlign: 'top' }
        const lb = overrideCol ? overrideCol.lb : vRules[colIdx] || 0,
          rb = overrideCol ? overrideCol.rb : vRules[colIdx + colSpan] || 0
        const bL = lb ? `border-left:${lb > 1 ? '3px double' : '1px solid'} currentColor;` : '',
          bR = rb ? `border-right:${rb > 1 ? '3px double' : '1px solid'} currentColor;` : ''
        const style = `padding:6px 10px;text-align:${overrideCol ? overrideCol.align : col.align};vertical-align:${col.vAlign || 'top'};${!overrideCol && col.width ? `width:${esc(col.width)};` : ''}${ruleCss(row.topRules, colIdx + 1, colIdx + colSpan, 'top')}${ruleCss(row.bottomRules, colIdx + 1, colIdx + colSpan, 'bottom')}${bL}${bR}`
        const html = `<${tag}${scope}${colSpan > 1 ? ` colspan="${colSpan}"` : ''}${rowSpan > 1 ? ` rowspan="${rowSpan}"` : ''} style="${style}">${renderLatexInline(text)}</${tag}>`
        colIdx += colSpan
        return html
      })
      .join('')}</tr>`
  }
  const headHtml = headEnd
    ? `<thead>${rows
        .slice(0, headEnd)
        .map((r, i) => renderRow(r, i, true))
        .join('')}</thead>`
    : ''
  const bodyHtml = `<tbody>${rows
    .slice(headEnd)
    .map((r, i) => renderRow(r, headEnd + i, false))
    .join('')}</tbody>`
  const capHtml = capG
    ? `<caption style="caption-side:top;margin-bottom:6px;font-weight:600;">${renderLatexInline(capG.content)}</caption>`
    : ''
  return `<div class="ns-latex-table" style="overflow-x:auto;"><table style="border-collapse:collapse;margin:0 auto;">${capHtml}${headHtml}${bodyHtml}</table></div>`
}
module.exports = { hasLatexTabular, renderLatexTabularHtml }
