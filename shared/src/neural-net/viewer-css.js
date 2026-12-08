function createViewerCss(d) {
  var SANS_UI = d.SANS_UI

  var CSS = [
    '.pxnn{position:absolute;inset:0;font-family:' + SANS_UI + '}',
    '.pxnn-canvas{position:absolute;inset:0}',
    '.pxnn-zoomed .pxnn-canvas{top:26px}',
    '.pxnn-canvas>svg{width:100%;height:100%;display:block;overflow:visible}',
    '.pxnn-trail{position:absolute;left:0;right:0;top:0;height:22px;display:none;align-items:center;gap:5px;font-size:12px;line-height:1;white-space:nowrap;overflow:hidden}',
    '.pxnn-zoomed .pxnn-trail{display:flex}',
    '.pxnn-trail button{font:inherit;height:22px;padding:0 8px;border-radius:11px;border:1px solid transparent;cursor:pointer;background:rgba(127,140,170,.16);color:inherit}',
    '.pxnn-trail button:hover{border-color:currentColor}',
    '.pxnn-trail .now{display:inline-flex;align-items:center;height:22px;padding:0 8px;border-radius:11px;font-weight:600;background:rgba(127,140,170,.32)}',
    '.pxnn-trail .sep,.pxnn-trail .grp,.pxnn-trail .note{opacity:.6}',
    '.pxnn-trail .note{margin-left:auto;font-size:10.5px}',
    '.pxnn .nn-node[data-key]{cursor:zoom-in}',
    '.pxnn .nn-node[data-group],.pxnn .nn-toggle{cursor:pointer}',
    '.pxnn .nn-node.hot rect,.pxnn .nn-node.hot circle,.pxnn .nn-node.hot path{stroke-width:2.4}',
    '.pxnn .nn-node.dz{cursor:zoom-in}',
    '.pxnn .nn-node.dz:not([data-tid]):not([data-c]):not([data-nid]){cursor:default}',
    '.pxnn .nn-node.dz:hover rect.dz-hit{stroke:currentColor;stroke-width:1.5}',
    '.pxnn .nn-node.dz:hover circle{stroke-width:2.4}',
    '.pxnn-still .nn-node,.pxnn-still .nn-toggle{cursor:default!important}',
    '.pxnn-float{position:absolute;z-index:5;width:250px;padding:10px 12px;border-radius:8px;pointer-events:none;box-shadow:0 6px 24px rgba(0,0,0,.28);font-size:12px;line-height:1.4}',
    '.pxnn-card .fam{display:flex;align-items:center;gap:6px;font-size:10.5px;letter-spacing:.06em;text-transform:uppercase;opacity:.7}',
    '.pxnn-card .fam i{display:inline-block;width:10px;height:10px;border-radius:3px;border:1px solid}',
    '.pxnn-card h3{margin:4px 0 6px;font-size:14px;font-weight:600}',
    '.pxnn-card p{margin:6px 0}',
    '.pxnn-card dl{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;margin:6px 0}',
    '.pxnn-card dt{opacity:.65}',
    '.pxnn-card dd{margin:0;font-variant-numeric:tabular-nums}',
    '.pxnn-card .math{margin:6px 0;padding:6px 8px;border-radius:5px;background:rgba(127,140,170,.14);font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;white-space:pre-wrap;overflow-wrap:anywhere}',
    '.pxnn-card .hint{opacity:.65;font-size:11px}',
    '.pxnn-card .warn{color:#f5a524}',
    '.pxnn-card .bar{height:5px;border-radius:3px;background:rgba(127,140,170,.25);overflow:hidden;margin-top:6px}',
    '.pxnn-card .bar i{display:block;height:100%;background:currentColor;opacity:.7}',
  ].join('\n')

  function ensureCss(doc) {
    if (doc.getElementById('pxnn-css')) return
    var s = doc.createElement('style')
    s.id = 'pxnn-css'
    s.textContent = CSS
    doc.head.appendChild(s)
  }

  return { CSS: CSS, ensureCss: ensureCss }
}

const sr = require('./still-render.js')
const api = createViewerCss(sr)
module.exports = { ...api, createViewerCss }
