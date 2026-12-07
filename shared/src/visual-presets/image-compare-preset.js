const OFFLINE_DEPS = Object.freeze({
  network: false,
  offlineCapable: true,
  resources: [],
  dynamicResources: [],
})
const SAFE_DATA_IMAGE =
  /^data:image\/[a-z0-9.+-]+(?:;[a-z0-9=+-]+)*(?:;base64)?,[a-z0-9+/=%,._~:-]+$/i

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function safeScriptJson(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

function clamp(value, min, max, fallback) {
  const num = Number(value)
  return Number.isFinite(num) ? Math.min(max, Math.max(min, num)) : fallback
}

function svgToDataUri(svg) {
  const binary = encodeURIComponent(svg).replace(/%([0-9A-F]{2})/gi, (_, hex) =>
    String.fromCharCode(parseInt(hex, 16))
  )
  const encoded =
    typeof btoa === 'function'
      ? btoa(binary)
      : globalThis.Buffer.from(svg, 'utf8').toString('base64')
  return `data:image/svg+xml;base64,${encoded}`
}

function validateImageUrl(url) {
  if (typeof url !== 'string') return null
  const raw = url.trim()
  if (!raw || raw.length > 262144) return null
  for (let i = 0; i < raw.length; i += 1) {
    const code = raw.charCodeAt(i)
    if (code < 32 || code === 127) return null
  }
  if (/["'<>`\s]/.test(raw)) return null
  if (raw.startsWith('/') && !raw.startsWith('//')) return raw
  if (SAFE_DATA_IMAGE.test(raw)) return raw
  try {
    const parsed = new URL(raw)
    if (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      !parsed.username &&
      !parsed.password
    )
      return raw
  } catch {
    return null
  }
  return null
}

function defaultDemoUri(variant) {
  const accent = variant === 'after' ? '#22c55e' : '#38bdf8'
  const badge = variant === 'after' ? 'OPTIMIZED PASS' : 'BASELINE SCAN'
  const curve =
    variant === 'after'
      ? 'M40,210 C150,150 240,80 340,92 C440,104 500,50 560,44'
      : 'M40,210 C150,185 240,145 340,155 C440,165 500,115 560,122'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 600 300"><defs><pattern id="g" width="30" height="30" patternUnits="userSpaceOnUse"><path d="M30 0H0v30" fill="none" stroke="rgba(148,163,184,0.16)" stroke-width="1"/></pattern></defs><rect width="600" height="300" fill="#091124"/><rect width="600" height="300" fill="url(#g)"/><rect x="30" y="26" width="540" height="248" rx="10" fill="rgba(15,23,42,0.75)" stroke="${accent}" stroke-opacity="0.45"/><circle cx="190" cy="145" r="54" fill="none" stroke="${accent}" stroke-width="2" stroke-dasharray="6 4"/><circle cx="190" cy="145" r="24" fill="${accent}" fill-opacity="0.2" stroke="${accent}"/><path d="${curve}" fill="none" stroke="${accent}" stroke-width="3"/><circle cx="340" cy="${variant === 'after' ? 92 : 155}" r="6" fill="#f59e0b"/><text x="48" y="54" fill="#f8fafc" font-family="sans-serif" font-size="14" font-weight="700">${badge}</text><text x="48" y="74" fill="#94a3b8" font-family="sans-serif" font-size="11">CORE NODE · TELEMETRY SECTOR</text></svg>`
  return svgToDataUri(svg)
}

function normalizeViews(views) {
  const fallback = [
    { x: 0, y: 0, zoom: 1, label: 'Overview' },
    { x: 105, y: 10, zoom: 2.1, label: 'Core Node' },
    { x: -110, y: -35, zoom: 2.3, label: 'Telemetry' },
  ]
  if (!Array.isArray(views) || !views.length) return fallback
  return views.slice(0, 12).map((v, idx) => ({
    x: clamp(v?.x, -2000, 2000, 0),
    y: clamp(v?.y, -2000, 2000, 0),
    zoom: clamp(v?.zoom, 0.5, 8, 1),
    label: String(v?.label || `View ${idx + 1}`).slice(0, 40),
  }))
}

function buildImageCompareEmbed(options = {}) {
  const opts = options && typeof options === 'object' ? options : {}
  const src = validateImageUrl(opts.src) || defaultDemoUri('before')
  const explicitCompare = validateImageUrl(opts.compareSrc)
  const isCompare = Boolean(explicitCompare || opts.mode === 'compare')
  const compareSrc = isCompare ? explicitCompare || defaultDemoUri('after') : null
  const views = normalizeViews(opts.views)
  const title = escapeHtml(
    opts.title || (isCompare ? 'Before / After Compare' : 'Deep-Zoom Viewer')
  )
  const beforeLabel = escapeHtml(opts.beforeLabel || 'Before')
  const afterLabel = escapeHtml(opts.afterLabel || 'After')
  const width = clamp(opts.width, 200, 1920, 640)
  const height = clamp(opts.height, 160, 1080, 380)
  const externalUrls = [src, compareSrc].filter((u) => u && !u.startsWith('data:'))
  const htmlDependencies = externalUrls.length
    ? {
        network: true,
        offlineCapable: false,
        resources: externalUrls.map((url) => ({ url, kind: 'image' })),
        dynamicResources: [],
      }
    : { ...OFFLINE_DEPS, resources: [], dynamicResources: [] }
  const cfg = { isCompare, split: clamp(opts.initialSplit, 0, 100, 50), views }

  const content = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%;overflow:hidden;background:transparent;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;font-size:12px}
.wrap{width:100%;height:100%;display:flex;flex-direction:column;gap:8px;padding:10px;border-radius:12px;background:rgba(15,23,42,.78);border:1px solid rgba(148,163,184,.24);backdrop-filter:blur(8px)}
.bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.title{font-weight:600;font-size:13px;color:#e2e8f0}
.pills{display:flex;gap:4px;flex-wrap:wrap}.pills button{padding:4px 8px;border-radius:6px;border:1px solid rgba(148,163,184,.3);background:rgba(30,41,59,.75);color:#cbd5e1;cursor:pointer;font-size:11px}
.pills button[aria-pressed="true"]{background:#6366f1;border-color:#818cf8;color:#fff}
.stage{flex:1;min-height:0;position:relative;overflow:hidden;border-radius:8px;background:#020617;border:1px solid rgba(148,163,184,.18);touch-action:none;user-select:none}
.layer{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;pointer-events:none;transform-origin:center center;transition:transform .45s cubic-bezier(.22,1,.36,1)}
.stage.drag .layer{transition:none}.after-wrap{position:absolute;inset:0;clip-path:inset(0 calc(100% - var(--split,50%)) 0 0)}
.divider{position:absolute;top:0;bottom:0;left:var(--split,50%);width:2px;background:#38bdf8;box-shadow:0 0 8px rgba(56,189,248,.8);pointer-events:none}
.badge{position:absolute;top:8px;padding:2px 7px;border-radius:4px;background:rgba(15,23,42,.82);border:1px solid rgba(148,163,184,.3);font-size:10px;font-weight:600}
.b-left{left:8px}.b-right{right:8px}
.foot{display:flex;align-items:center;gap:8px}.foot label{font-size:11px;color:#cbd5e1;white-space:nowrap}.foot input[type=range]{flex:1;accent-color:#6366f1;cursor:pointer}
</style></head><body><div class="wrap">
  <div class="bar"><span class="title">${title}</span><div class="pills" id="toolbar"></div></div>
  <div class="stage" id="stage" style="--split:${cfg.split}%">
    <img class="layer" id="imgA" src="${escapeHtml(src)}" alt="${beforeLabel}">
    ${isCompare ? `<div class="after-wrap"><img class="layer" id="imgB" src="${escapeHtml(compareSrc)}" alt="${afterLabel}"></div><div class="divider"></div><span class="badge b-left">${beforeLabel}</span><span class="badge b-right">${afterLabel}</span>` : ''}
  </div>
  ${isCompare ? `<div class="foot"><label for="splitSlider">Split</label><input id="splitSlider" type="range" min="0" max="100" value="${cfg.split}" aria-label="Before and after split"><strong id="splitVal">${cfg.split}%</strong></div>` : '<div class="foot"><span id="zoomReadout">1.00x · Drag to pan, wheel to zoom</span></div>'}
</div><script>(function(){
  var cfg=${safeScriptJson(cfg)},stage=document.getElementById('stage'),toolbar=document.getElementById('toolbar');
  if(cfg.isCompare){
    var slider=document.getElementById('splitSlider'),splitVal=document.getElementById('splitVal'),dragging=false;
    function setSplit(p){var v=Math.max(0,Math.min(100,Math.round(Number(p)||0)));stage.style.setProperty('--split',v+'%');slider.value=v;slider.setAttribute('aria-valuetext',v+'%');splitVal.textContent=v+'%';}
    slider.addEventListener('input',function(){setSplit(slider.value)});
    stage.addEventListener('pointerdown',function(e){dragging=true;var r=stage.getBoundingClientRect();if(r.width)setSplit(((e.clientX-r.left)/r.width)*100);});
    window.addEventListener('pointermove',function(e){if(!dragging)return;var r=stage.getBoundingClientRect();if(r.width)setSplit(((e.clientX-r.left)/r.width)*100);});
    window.addEventListener('pointerup',function(){dragging=false;});
    [0,50,100].forEach(function(p){var b=document.createElement('button');b.type='button';b.textContent=p+'%';b.addEventListener('click',function(){setSplit(p)});toolbar.appendChild(b);});
    window.navslides?.onStep?.(function(step){var idx=typeof step==='number'?step:Number(step&&step.step!==undefined?step.step:step&&step.index!==undefined?step.index:0);var presets=[0,50,100];setSplit(step&&step.split!==undefined?step.split:presets[Math.abs(idx|0)%presets.length]);});
  }else{
    var img=document.getElementById('imgA'),ro=document.getElementById('zoomReadout'),s={x:cfg.views[0].x,y:cfg.views[0].y,zoom:cfg.views[0].zoom},activeIdx=0,drag=null;
    function applyView(){img.style.transform='translate('+s.x.toFixed(1)+'px,'+s.y.toFixed(1)+'px) scale('+s.zoom.toFixed(2)+')';ro.textContent=s.zoom.toFixed(2)+'x · ('+Math.round(s.x)+', '+Math.round(s.y)+')';[].slice.call(toolbar.querySelectorAll('[data-v]')).forEach(function(b){b.setAttribute('aria-pressed',String(Number(b.getAttribute('data-v'))===activeIdx))});}
    function go(i){activeIdx=((i%cfg.views.length)+cfg.views.length)%cfg.views.length;var v=cfg.views[activeIdx];s={x:v.x,y:v.y,zoom:v.zoom};applyView();}
    cfg.views.forEach(function(v,idx){var b=document.createElement('button');b.type='button';b.setAttribute('data-v',String(idx));b.textContent=v.label;b.addEventListener('click',function(){go(idx)});toolbar.appendChild(b);});
    [['+',1.25],['-',0.8],['Reset',0]].forEach(function(item){var b=document.createElement('button');b.type='button';b.textContent=item[0];b.addEventListener('click',function(){if(item[1]===0){go(0)}else{s.zoom=Math.max(0.5,Math.min(8,s.zoom*item[1]));activeIdx=-1;applyView()}});toolbar.appendChild(b);});
    stage.addEventListener('wheel',function(e){e.preventDefault();s.zoom=Math.max(0.5,Math.min(8,s.zoom*(e.deltaY<0?1.15:0.87)));activeIdx=-1;applyView()},{passive:false});
    stage.addEventListener('pointerdown',function(e){drag={x:e.clientX-s.x,y:e.clientY-s.y};stage.classList.add('drag');});
    window.addEventListener('pointermove',function(e){if(!drag)return;s.x=e.clientX-drag.x;s.y=e.clientY-drag.y;activeIdx=-1;applyView();});
    window.addEventListener('pointerup',function(){drag=null;stage.classList.remove('drag');});
    window.navslides?.onStep?.(function(step){if(step&&typeof step==='object'&&step.zoom!==undefined){s={x:Number(step.x)||0,y:Number(step.y)||0,zoom:Math.max(0.5,Math.min(8,Number(step.zoom)||1))};activeIdx=-1;applyView();}else{var idx=typeof step==='number'?step:Number(step&&step.step!==undefined?step.step:step&&step.index!==undefined?step.index:0);go(idx|0);}});
    applyView();
  }
})();</script></body></html>`

  return { type: 'html', embedKind: 'image-viewer', content, width, height, htmlDependencies }
}

module.exports = { buildImageCompareEmbed, validateImageUrl }
