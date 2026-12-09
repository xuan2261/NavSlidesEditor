import { useUiTranslation } from '../../i18n/ui-locale'

const KINDS = ['ray-optics', 'image-viewer', 'music-notation', 'mermaid', 'stem-simulation']
const STEM = { phet: 'PhET', geogebra: 'GeoGebra', desmos: 'Desmos' }
const MK = { gantt: 'g', flowchart: 'f', graph: 'f', sequencediagram: 's' }
const M_CFG = {
  g: [16, 67, 0, 36, 'start', 'Task', 'GANTT'],
  f: [110, 64, 50, 42, 'middle', 'Step', 'FLOWCHART'],
  s: [61, 62, 99, 0, 'middle', 'Actor', 'SEQUENCE'],
  o: [32, 66, 0, 38, 'start', '', 'MERMAID'],
}
const M_RE =
  /^\s*(gantt|flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|pie|mindmap)\b/i
const SKIP =
  /^(?:dateFormat|axisFormat|tickInterval|excludes|includes|todayMarker|weekday|direction|classDef|class|style|linkStyle|click|end|autonumber|loop|alt|else|opt|par|and|note)\b/i
const NODE_RE = /(?:\[+|\(+|\{+)["']?([^\]})\n]+?)["']?(?:\]+|\)+|\}+)/g
const SEP = /\s*(?:-->|---|-\.->|==>|<-->|->)\s*/
const clip = (v, m = 26) => {
  const s = `${v ?? ''}`.replace(/\s+/g, ' ').trim()
  return s.length > m ? `${s.slice(0, m - 1)}…` : s
}

function parseMusicMeta(content, t) {
  const raw = typeof content === 'string' ? content : ''
  const ta = raw.match(/<textarea[^>]*id=["']abcInput["'][^>]*>([\s\S]*?)<\/textarea>/i)
  const ent = { lt: '<', gt: '>', quot: '"', '#39': "'", amp: '&' }
  const abc = ta ? ta[1].replace(/&(lt|gt|quot|#39|amp);/g, (_, k) => ent[k]) : raw
  const get = (re, fb, n = 10) => clip(abc.match(re)?.[1], n) || fb
  const title = get(/^T:([^\r\n]+)/im, t('slidePanel.embedPreview.musicNotation'), 26)
  const meter = get(/^M:([^\r\n]+)/im, '4/4')
  return { title, meter, meta: `${meter} · K:${get(/^K:([^\r\n]+)/im, 'C')}` }
}

function parseStemInfo(el, t) {
  const pk = `${el?.provider || ''}`.trim().toLowerCase()
  const p = STEM[pk] || clip(el?.provider, 22)
  const provider =
    pk === 'circuitjs' ? 'CircuitJS / Falstad' : p || t('slidePanel.embedPreview.stemSimulation')
  const fallbackLab = t('slidePanel.embedPreview.interactiveLab')
  try {
    const u = new URL(`${el?.sourceUrl || ''}`.trim())
    if (!/^https?:$/.test(u.protocol)) return { provider, slug: fallbackLab }
    const segs = u.pathname.split('/').filter(Boolean)
    const s = segs.length > 2 && segs.at(-2) === 'latest' ? segs.at(-3) : segs.at(-1) || u.hostname
    return { provider, slug: clip(decodeURIComponent(s), 28) || fallbackLab }
  } catch {
    return { provider, slug: fallbackLab }
  }
}

function parseMermaid(src, t) {
  const lines = `${src || ''}`.split(/\r?\n/)
  const h = (lines.find((s) => M_RE.test(s))?.match(M_RE)?.[1] || '').toLowerCase()
  const kind = MK[h] || 'o'
  const badge = kind === 'o' && h ? h.replace(/-v2$/, '').toUpperCase() : M_CFG[kind][6]
  let title = ''
  const [tasks, sec] = [new Set(), new Set()]
  const add = (s, v) => clip(v, 25) && s.add(clip(v, 25))
  for (const raw of lines) {
    const lineTrimmed = raw.trim()
    if (!lineTrimmed || lineTrimmed.startsWith('%%') || lineTrimmed === '---') continue
    const l = lineTrimmed.replace(M_RE, '').replace(/^\s*(?:LR|RL|TB|TD|BT|showData)?\s*;?\s*/i, '')
    if (!l || SKIP.test(l)) continue
    const tm = l.match(/^title(?::\s*|\s+)(.+)$/i)
    if (tm) title ||= clip(tm[1], 28)
    else if (kind === 'g')
      add(/^section\s+/i.test(l) ? sec : tasks, l.replace(/^section\s+/i, '').split(':')[0])
    else if (kind === 'f') {
      const sub = l.match(/^subgraph\s+(.+)$/i)
      const ms = sub ? [] : [...l.matchAll(NODE_RE)]
      if (sub) add(sec, sub[1])
      else if (ms.length) ms.forEach((x) => add(tasks, x[1]))
      else
        l.replace(/\|[^|]*\|/g, ' ')
          .split(SEP)
          .forEach((p) => add(tasks, p))
    } else if (kind === 's') {
      const pm = l.match(/^(?:participant|actor)\s+(?:[^\s]+\s+as\s+)?(.+)$/i)
      const am = !pm && l.match(/^([^:-]+?)\s*-+>{1,2}x?\+?-?\s*([^:]+?)(?::\s*(.+))?$/)
      if (pm) add(tasks, pm[1])
      else if (am) [am[1], am[2], am[3]].forEach((v, i) => v && add(i < 2 ? tasks : sec, v))
    } else if (!/^[{}]$/.test(l))
      add(tasks, l.match(/^"([^"]+)"\s*:/)?.[1] || l.replace(/[:{}"]/g, ' '))
  }
  const fb = t('slidePanel.embedPreview.diagramFallback', {
    badge: `${badge[0]}${badge.slice(1).toLowerCase()}`,
  })
  return { kind, badge, title: title || fb, labels: [...tasks, ...sec].slice(0, 3) }
}

const SPECS = {
  'ray-optics':
    'T|104|113|F|#fde047|10|middle\nT|216|113|F′|#fde047|10|middle\n' +
    'P|M16 98 H304 M160 38 V158|#64748b|1.2|4 4|none|1\nP|M160 40 Q182 98 160 156 Q138 98 160 40Z|#38bdf8|2||#38bdf8|0.2\n' +
    'P|M101 98a3 3 0 1 0 6 0a3 3 0 1 0-6 0M213 98a3 3 0 1 0 6 0a3 3 0 1 0-6 0|#facc15|0||#facc15|1\n' +
    'P|M54 98 V58 M49 63 L54 55 L59 63|#22c55e|2||none|1\nP|M266 98 V131 M261 126 L266 134 L271 126|#ec4899|2||none|1\n' +
    'P|M54 58 L160 58 L266 134|#38bdf8|1.8||none|1\nP|M54 58 L160 98 L266 134|#f59e0b|1.8||none|1\nP|M54 58 L160 134 L266 134|#a78bfa|1.8||none|1',
  'image-viewer':
    'T|28|50|BEFORE|#94a3b8|9|start\nT|292|50|AFTER|#4ade80|9|end\n' +
    'R|18|34|284|130|#0b1d2e|#475569|6|1\nR|18|34|142|130|#1e293b|#475569|6|1\n' +
    'P|M28 138 Q84 114 160 116|#38bdf8|2.5||none|1\nP|M160 92 Q226 66 290 54|#22c55e|2.5||none|1\n' +
    'P|M160 34 V164M216 88 H236 M226 78 V98 M242 104 L256 118|#38bdf8|2.2||none|1\n' +
    'P|M151 99a9 9 0 1 0 18 0a9 9 0 1 0-18 0|#38bdf8|2||#0f172a|1\nP|M204 88a22 22 0 1 0 44 0a22 22 0 1 0-44 0|#f59e0b|2|4 3|#38bdf8|0.1',
  'music-notation':
    'R|216|11|88|20|#6366f1|#818cf8|4|0.25\nT|26|116|𝄞|#cbd5e1|48|start\n' +
    'P|M22 66h276M22 80h276M22 94h276M22 108h276M22 122h276M196 66v56M296 66v56|#64748b|1.4||none|1\n' +
    'P|M103 122V94M139 115V87M175 108V80M227 101V73M265 94V66|#f8fafc|1.8||none|1\n' +
    'P|M92 122a6 4 0 1 0 12 0a6 4 0 1 0-12 0M128 115a6 4 0 1 0 12 0a6 4 0 1 0-12 0M216 101a6 4 0 1 0 12 0a6 4 0 1 0-12 0M254 94a6 4 0 1 0 12 0a6 4 0 1 0-12 0|#f8fafc|0||#f8fafc|1\n' +
    'P|M164 108a6 4 0 1 0 12 0a6 4 0 1 0-12 0|#f59e0b|0||#f59e0b|1',
  'stem-simulation':
    'R|16|14|144|22|#6366f1|#818cf8|11|0.28\nR|18|46|284|92|#0b1326|#334155|8|1\nP|M30 92 H290|#475569|1.2|3 3|none|1\n' +
    'P|M32 92 Q68 56 104 92 T176 92 T248 92 T288 92|#38bdf8|2.2||none|1\nP|M32 92 Q68 122 104 92 T176 92 T248 92 T288 92|#22c55e|1.6|4 3|none|1\n' +
    'P|M100.5 92a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0M172.5 92a3.5 3.5 0 1 0 7 0a3.5 3.5 0 1 0-7 0|#facc15|0||#facc15|1',
  'mermaid-g': `R|226|11|78|20|#0284c7|#38bdf8|4|0.25\nR|165|53|102|18|#38bdf8|none|4|1\nR|183|89|92|18|#818cf8|none|4|1\nR|201|125|82|18|#22c55e|none|4|1`,
  'mermaid-f': `R|226|11|78|20|#0284c7|#38bdf8|4|0.25\nR|22|46|176|28|#1e293b|#38bdf8|6|1\nR|72|88|176|28|#1e293b|#818cf8|6|1\nR|122|130|176|28|#1e293b|#22c55e|6|1\nP|M110 74L160 88M160 116L210 130|#94a3b8|1.8||none|1`,
  'mermaid-s': `R|226|11|78|20|#0284c7|#38bdf8|4|0.25\nR|18|48|86|22|#1e293b|#38bdf8|4|1\nR|117|48|86|22|#1e293b|#38bdf8|4|1\nR|216|48|86|22|#1e293b|#38bdf8|4|1\nP|M61 70V160M160 70V160M259 70V160|#475569|1.2|4 3|none|1\nP|M61 96H160M160 124H259|#22c55e|1.8||none|1`,
  'mermaid-o': `R|226|11|78|20|#0284c7|#38bdf8|4|0.25\nR|20|48|280|28|#1e293b|#475569|6|1\nR|20|86|280|28|#1e293b|#475569|6|1\nR|20|124|280|28|#1e293b|#475569|6|1`,
}

const tx = (x, y, t, fill = '#e2e8f0', sz = 10, a) => [
  'text',
  { x, y, fill, fontSize: sz, fontWeight: 600, textAnchor: a },
  t,
]
const rc = (x, y, w, h, fill, stroke, rx = 4, op = 1) => [
  'rect',
  { x, y, width: w, height: h, rx, fill, stroke, fillOpacity: op, strokeWidth: 1.5 },
]
const pt = (d, stroke, sw = 2, dash, fill = 'none', op = 1) => [
  'path',
  { d, fill, stroke, strokeWidth: sw, strokeDasharray: dash, fillOpacity: op },
]
const parseSpec = (r) => {
  const [t, a, b, c, d, e, f, g, h] = r.split('|')
  return t === 'P'
    ? pt(a, b, +c, d || undefined, e, +f)
    : t === 'R'
      ? rc(+a, +b, +c, +d, e, f, +g, +h)
      : tx(+a, +b, c, d, +e, f)
}

export const isInteractiveEmbedThumbnail = (el) =>
  Boolean(el?.type === 'html' && KINDS.includes(el.embedKind))

export function InteractiveEmbedThumbnailPreview({ element }) {
  const { t } = useUiTranslation()
  if (!isInteractiveEmbedThumbnail(element)) return null
  const k = element.embedKind
  let label =
      k === 'ray-optics'
        ? t('slidePanel.embedPreview.rayOptics')
        : t('slidePanel.embedPreview.imageCompare'),
    specKey = k,
    extra = []
  if (k === 'ray-optics' || k === 'image-viewer') {
    extra.push(tx(16, 24, label, '#e2e8f0', 12, 'start'))
  } else if (k === 'music-notation') {
    const { title, meter, meta } = parseMusicMeta(element.content, t)
    label = t('slidePanel.embedPreview.musicNotationTitle', { title })
    extra.push(tx(16, 25, title, '#f8fafc', 12))
    extra.push(tx(260, 24, meta, '#c7d2fe', 9.5, 'middle'))
    extra.push(tx(64, 98, meter, '#94a3b8', 12))
  } else if (k === 'stem-simulation') {
    const { provider, slug } = parseStemInfo(element, t)
    label = t('slidePanel.embedPreview.stemAria', { provider, slug })
    extra.push(tx(88, 28, provider, '#e0e7ff', 10.5, 'middle'))
    extra.push(tx(160, 159, slug, '#cbd5e1', 11, 'middle'))
  } else if (k === 'mermaid') {
    const m = parseMermaid(element.mermaidSource, t)
    specKey = `mermaid-${m.kind}`
    label = `${m.title} (${m.badge})`
    const [x0, y0, dx, dy, a, fb] = M_CFG[m.kind]
    extra.push(tx(16, 25, m.title, '#f8fafc', 11.5))
    extra.push(tx(265, 24, m.badge, '#bae6fd', 9, 'middle'))
    for (let i = 0; i < 3; i += 1) {
      const txt = m.labels[i] || `${fb || m.badge} ${i + 1}`
      extra.push(tx(x0 + i * dx, y0 + i * dy, txt, '#e2e8f0', 10, a))
    }
  }
  return (
    <svg viewBox="0 0 320 180" className="h-full w-full block" role="img" aria-label={label}>
      <rect x="2" y="2" width="316" height="176" rx="10" fill="#0f172a" stroke="#334155" />
      {[...SPECS[specKey].split('\n').map(parseSpec), ...extra].map(([T, p, text], i) => (
        <T key={i} {...p}>
          {text}
        </T>
      ))}
    </svg>
  )
}
