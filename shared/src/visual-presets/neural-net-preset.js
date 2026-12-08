const nn = require('../neural-net/index.js')

const OFFLINE_DEPS = Object.freeze({
  network: false,
  offlineCapable: true,
  resources: [],
  dynamicResources: [],
})
const CONFIG_KEYS = [
  'spec',
  'title',
  'view',
  'flow',
  'fold',
  'shapes',
  'open',
  'zoom',
  'explore',
  'theme',
  'steps',
  'stepStart',
]
const CLOSING_SCRIPT_RE = new RegExp('<' + '/script', 'gi')
const CLOSING_STYLE_RE = new RegExp('<' + '/style', 'gi')

const escapeHtml = (v) =>
  String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

const safeScriptJson = (v) =>
  JSON.stringify(v)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')

const escapeInlineScript = (s) =>
  String(s ?? '').replace(CLOSING_SCRIPT_RE, (m) => '<\\/' + m.slice(2))
const safeStyle = (css) => String(css ?? '').replace(CLOSING_STYLE_RE, (m) => '<\\/' + m.slice(2))

function clampInt(value, min, max, fallback) {
  if (value == null || value === '' || typeof value === 'boolean') return fallback
  const num = Number(value)
  return Number.isFinite(num) ? Math.round(Math.min(max, Math.max(min, num))) : fallback
}

function normalizeNeuralNetOptions(options) {
  const opts = options && typeof options === 'object' ? options : {}
  const cfg = opts.neuralNetConfig
  let base
  if (cfg && typeof cfg === 'object' && !Array.isArray(cfg)) base = { ...cfg }
  else if (typeof opts.spec === 'string') base = {}
  else
    base = nn.fromTemplate(
      typeof opts.template === 'string' ? opts.template : undefined,
      opts.theme !== 'light'
    )
  const merged = { ...base }
  for (const key of CONFIG_KEYS) {
    if (!Object.prototype.hasOwnProperty.call(opts, key) || opts[key] === undefined) continue
    if (key === 'steps' && !Array.isArray(opts.steps)) continue
    merged[key] = opts[key]
  }
  return nn.clean(merged)
}

function computeBox(config) {
  try {
    return nn.box(config) || { w: 640, h: 360 }
  } catch {
    return { w: 640, h: 360 }
  }
}

function computeSteps(config) {
  try {
    return Math.max(0, nn.expand(config).length - 1)
  } catch {
    return 0
  }
}

function buildBootstrapScript(neuralNetConfig, width, height) {
  return (
    '(function(){var model=' +
    safeScriptJson(neuralNetConfig) +
    ';var initW=' +
    width +
    ';var initH=' +
    height +
    ';var root=document.getElementById("nn-root");if(!root)return;' +
    'function showFallback(msg){while(root.firstChild)root.removeChild(root.firstChild);' +
    'var ns="http://www.w3.org/2000/svg";var svg=document.createElementNS(ns,"svg");' +
    'svg.setAttribute("viewBox","0 0 480 120");svg.setAttribute("preserveAspectRatio","xMidYMid meet");' +
    'svg.style.width="100%";svg.style.height="100%";svg.style.display="block";' +
    'var t=document.createElementNS(ns,"text");t.setAttribute("x","240");t.setAttribute("y","64");' +
    't.setAttribute("text-anchor","middle");t.setAttribute("font-family","system-ui,-apple-system,sans-serif");' +
    't.setAttribute("font-size","14");t.setAttribute("fill",model.theme==="light"?"#4c5566":"#aab3c4");' +
    't.textContent=String(msg||"Neural network preview unavailable.");svg.appendChild(t);root.appendChild(svg);}' +
    'function report(msg){try{if(window.navslides&&typeof window.navslides.reportProblem==="function")window.navslides.reportProblem(msg);}catch(_e){}}' +
    'if(!window.NeuralNetRuntime||typeof window.NeuralNetRuntime.attach!=="function"){showFallback("Neural network runtime unavailable.");report("Neural network runtime unavailable.");return;}' +
    'var hasDeck=!!(window.navslides&&typeof window.navslides.onStep==="function");' +
    'var activeModel=hasDeck?model:Object.assign({},model,{steps:[]});' +
    'function normStep(v){if(typeof v!=="number"&&typeof v!=="string")return 0;if(typeof v==="string"&&!v.trim())return 0;var n=Number(v);return Number.isFinite(n)&&n>0?Math.min(1000000,Math.floor(n)):0;}' +
    'function measureAspect(){var r=root.getBoundingClientRect();var w=r&&r.width>0&&r.height>0?r.width:initW;var h=r&&r.width>0&&r.height>0?r.height:initH;var a=h>0?Math.round((w/h)*100)/100:0;return a>0.2&&a<12?a:0;}' +
    'function withAspect(a){return a>0?Object.assign({},activeModel,{aspect:a}):activeModel;}' +
    'var lastAspect=measureAspect();var api=null;' +
    'try{api=window.NeuralNetRuntime.attach(root,withAspect(lastAspect),{keys:true,step:hasDeck?normStep(window.navslides.step):0});}' +
    'catch(err){var em=err&&err.message?err.message:"Failed to render neural network.";showFallback(em);report(em);return;}' +
    'var unsubStep=null;' +
    'if(hasDeck){unsubStep=window.navslides.onStep(function(step){try{var raw=typeof step==="number"||typeof step==="string"?step:(step&&step.step!==undefined?step.step:step&&step.index!==undefined?step.index:0);api.setStep(normStep(raw),true);}catch(err){report(err&&err.message?err.message:"Step update failed.");}});}' +
    'var pending=false;var rafId=0;var ro=null;' +
    'function applyResize(){pending=false;rafId=0;var next=measureAspect();if(next<=0||Math.abs(next-lastAspect)<0.03)return;lastAspect=next;try{api.setModel(withAspect(lastAspect),true);}catch(_e){}}' +
    'function scheduleResize(){if(pending)return;pending=true;if(typeof window.requestAnimationFrame==="function"){rafId=window.requestAnimationFrame(applyResize);if(!pending)rafId=0;}else{applyResize();}}' +
    'if(typeof window.ResizeObserver==="function"){ro=new window.ResizeObserver(scheduleResize);ro.observe(root);}' +
    'window.addEventListener("resize",scheduleResize);' +
    'window.addEventListener("pagehide",function(){pending=false;if(rafId&&typeof window.cancelAnimationFrame==="function")window.cancelAnimationFrame(rafId);if(ro)ro.disconnect();window.removeEventListener("resize",scheduleResize);if(typeof unsubStep==="function")unsubStep();if(api&&typeof api.destroy==="function")api.destroy();},{once:true});})();'
  )
}

function buildNeuralNetEmbed(options = {}) {
  const opts = options && typeof options === 'object' ? options : {}
  const neuralNetConfig = normalizeNeuralNetOptions(opts)
  const defaultBox = computeBox(neuralNetConfig)
  const width = clampInt(opts.width, 120, 1920, clampInt(defaultBox.w, 120, 1920, 640))
  const height = clampInt(opts.height, 60, 1080, clampInt(defaultBox.h, 60, 1080, 360))
  const steps = computeSteps(neuralNetConfig)
  const title = escapeHtml(neuralNetConfig.title || 'Neural Network')
  const bootstrap = escapeInlineScript(buildBootstrapScript(neuralNetConfig, width, height))
  const content =
    `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>${title}</title>` +
    `<style>*{box-sizing:border-box;margin:0;padding:0}html,body{width:100%;height:100%;overflow:hidden;background:transparent}#nn-root{position:relative;width:100%;height:100%;overflow:hidden}</style>` +
    `<style id="pxnn-css">${safeStyle(nn.CSS)}</style></head>` +
    `<body><div id="nn-root" aria-label="${title}"></div>` +
    `<script>${nn.buildNeuralNetBrowserScript()}</script>` +
    `<script>${bootstrap}</script></body></html>`
  return {
    type: 'html',
    embedKind: 'neural-net',
    neuralNetConfig,
    content,
    steps,
    stepStart: neuralNetConfig.stepStart,
    width,
    height,
    htmlDependencies: { ...OFFLINE_DEPS, resources: [], dynamicResources: [] },
  }
}

function rebuildLocalizedNeuralNet(el) {
  if (!el || typeof el !== 'object' || el.type !== 'html' || el.embedKind !== 'neural-net')
    return el
  if (!el.neuralNetConfig || typeof el.neuralNetConfig !== 'object') return el
  const rebuilt = buildNeuralNetEmbed({
    neuralNetConfig: el.neuralNetConfig,
    width: el.width,
    height: el.height,
  })
  return {
    ...el,
    neuralNetConfig: rebuilt.neuralNetConfig,
    content: rebuilt.content,
    steps: rebuilt.steps,
    stepStart: rebuilt.stepStart,
  }
}

module.exports = { buildNeuralNetEmbed, rebuildLocalizedNeuralNet }
