const SCALE = { h1: 2.5, h2: 1.6, h3: 1.3, h4: 1, h5: 1, h6: 1 }

export const isCjkCode = (cp) =>
  (cp >= 0x2e80 && cp <= 0x9fff) ||
  (cp >= 0xac00 && cp <= 0xd7af) ||
  (cp >= 0xf900 && cp <= 0xfaff) ||
  (cp >= 0xfe30 && cp <= 0xfe4f) ||
  (cp >= 0xff01 && cp <= 0xff60) ||
  (cp >= 0xffe0 && cp <= 0xffe6)

const charFactor = (ch) =>
  /[A-ZMW@]/.test(ch) ? 0.62 : /[iIlj1.,;:'"!|()[\]{}ft]/.test(ch) ? 0.32 : 0.54

export const stripHtml = (s) =>
  String(s || '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(?:p|li|h[1-6]|div|blockquote|pre|tr)>/gi, '\n')
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/[ \t]+/g, ' ')
    .trim()

export function estimateWrappedLines(text, availWidth, fontSize) {
  const clean = String(text || '').trim()
  if (!clean) return 1
  const fs = Math.max(6, Number(fontSize) || 16)
  const width = Math.max(fs, Number(availWidth) || fs)
  let lines = 1
  let curW = 0
  for (let i = 0; i < clean.length;) {
    const cp = clean.codePointAt(i)
    const ch = String.fromCodePoint(cp)
    i += cp > 0xffff ? 2 : 1
    if (ch === '\n') {
      lines += 1
      curW = 0
      continue
    }
    if (isCjkCode(cp) || cp > 0xffff) {
      const cw = fs * (cp > 0xffff ? 1.15 : 1)
      if (curW > 0 && curW + cw > width) {
        lines += 1
        curW = cw
      } else curW += cw
    } else if (/\s/.test(ch)) {
      const sw = fs * 0.3
      if (curW > 0 && curW + sw <= width) curW += sw
    } else {
      let wordW = charFactor(ch) * fs
      while (i < clean.length) {
        const ncp = clean.codePointAt(i)
        const nch = String.fromCodePoint(ncp)
        if (isCjkCode(ncp) || ncp > 0xffff || /\s/.test(nch)) break
        wordW += charFactor(nch) * fs
        i += ncp > 0xffff ? 2 : 1
      }
      if (curW > 0 && curW + wordW > width) {
        lines += 1
        curW = 0
      }
      while (wordW > width) {
        lines += 1
        wordW -= width
      }
      curW += wordW
    }
  }
  return lines
}

function maxInlineFontSize(html) {
  let max = null
  for (const m of String(html || '').matchAll(/font-size:\s*(\d+(?:\.\d+)?)\s*px/gi)) {
    const val = Number(m[1])
    if (Number.isFinite(val) && val > 0 && (max === null || val > max)) max = val
  }
  return max
}

export function estimateElementTextHeight(el) {
  if (!el || typeof el !== 'object') return 0
  const baseFs = Number(el.fontSize) > 0 ? Number(el.fontSize) : el.type === 'markdown' ? 18 : 16
  const availW = Math.max(24, (Number(el.width) || 0) - 24)
  if (el.type === 'markdown') {
    const lines = String(el.content || '')
      .split(/\r?\n/)
      .filter((l) => l.trim().length > 0)
    if (!lines.length) return 0
    let total = 16
    for (const line of lines) {
      const h = /^(#{1,3})\s+(.*)$/.exec(line.trim())
      const list = /^(?:[-*+]|\d+\.)\s+(.*)$/.exec(line.trim())
      const fs = baseFs * (h ? [1, 2.0, 1.6, 1.3][h[1].length] : 1)
      const text = (h ? h[2] : list ? list[1] : line).replace(/[*_`[\]]/g, '')
      total +=
        estimateWrappedLines(text, availW - (list ? 24 : 0), fs) * fs * (h ? 1.2 : 1.5) +
        (list ? 3 : 6)
    }
    return Math.round(total)
  }
  const rawHtml = el.type === 'text' ? el.content : el.type === 'shape' ? el.textHtml : ''
  if (rawHtml) {
    const blocks = [
      ...String(rawHtml).matchAll(/<(h[1-6]|p|li|blockquote|pre)\b([^>]*)>([\s\S]*?)<\/\1>/gi),
    ]
    if (!blocks.length) {
      const plain = stripHtml(rawHtml)
      if (!plain) return 0
      const fs = maxInlineFontSize(rawHtml) || baseFs
      return Math.round(estimateWrappedLines(plain, availW, fs) * fs * 1.5 + 22)
    }
    let total = 16
    for (const [, tagRaw, attrs, inner] of blocks) {
      const tag = tagRaw.toLowerCase()
      const plain = stripHtml(inner)
      if (!plain) continue
      const fs = maxInlineFontSize(attrs + inner) || baseFs * (SCALE[tag] || 1)
      total +=
        estimateWrappedLines(plain, availW - (tag === 'li' ? 24 : 0), fs) *
          fs *
          (tag.startsWith('h') ? 1.2 : 1.5) +
        (tag === 'li' ? 3 : 6)
    }
    return Math.round(total)
  }
  if (el.type === 'shape' && typeof el.text === 'string' && el.text.trim()) {
    return Math.round(
      el.text
        .split(/\r?\n/)
        .reduce(
          (sum, line) => sum + estimateWrappedLines(line, availW, baseFs) * baseFs * 1.4 + 4,
          16
        )
    )
  }
  return 0
}
