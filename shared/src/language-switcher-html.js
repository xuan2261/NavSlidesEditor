let cleanLangFn = null
let deckLanguagesFn = null
try {
  ;({ cleanLang: cleanLangFn } = require('./deck-lang.js'))
} catch {}
try {
  ;({ deckLanguages: deckLanguagesFn } = require('./translations.js'))
} catch {}

const LANG_TAG_RE = /^[A-Za-z]{2,3}(-[A-Za-z0-9]{1,8})*$/

function cleanLangTag(tag) {
  if (cleanLangFn) return cleanLangFn(tag)
  if (typeof tag !== 'string') return null
  const normalized = tag.trim().replace(/_/g, '-')
  if (!normalized || normalized.length > 35 || !LANG_TAG_RE.test(normalized)) return null
  return normalized
    .split('-')
    .map((part, idx) => {
      if (idx === 0) return part.toLowerCase()
      if (part.length === 4 && /^[A-Za-z]{4}$/.test(part)) {
        return part[0].toUpperCase() + part.slice(1).toLowerCase()
      }
      if (part.length === 2 && /^[A-Za-z]{2}$/.test(part)) return part.toUpperCase()
      return part.toLowerCase()
    })
    .join('-')
}

function getDeckLanguages(deck) {
  if (deckLanguagesFn) return deckLanguagesFn(deck)
  if (!deck || !Array.isArray(deck.languages)) return []
  const source = cleanLangTag(deck.lang) || 'en'
  const seen = new Set()
  const out = []
  for (const item of deck.languages) {
    const code = cleanLangTag(item)
    if (!code || code === source || seen.has(code)) continue
    seen.add(code)
    out.push(code)
  }
  return out
}

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function formatLangLabel(code) {
  try {
    const dn = new Intl.DisplayNames([code], { type: 'language' })
    const name = dn.of(code)
    if (name && name !== code) return name.charAt(0).toUpperCase() + name.slice(1)
  } catch {}
  return String(code || '').toUpperCase()
}

function escapeInlineScript(script) {
  return String(script).replace(/<\/script/gi, (closing) => `<\\/${closing.slice(2)}`)
}

function buildLanguageSwitcherHtml(deck, currentLang, { portable = false } = {}) {
  if (portable) return ''
  const targets = getDeckLanguages(deck)
  if (!targets.length) return ''
  const sourceCode = cleanLangTag(deck?.lang) || 'en'
  const options = [sourceCode, ...targets]
  const requested = cleanLangTag(currentLang)
  const activeCode = requested && options.includes(requested) ? requested : sourceCode
  const activeLabel = escapeHtml(formatLangLabel(activeCode))
  const safeActiveCode = escapeHtml(activeCode)

  const itemsHtml = options
    .map((code) => {
      const safeCode = escapeHtml(code)
      const safeLabel = escapeHtml(formatLangLabel(code))
      const isCurrent = code === activeCode
      const currentAttr = isCurrent ? ' aria-current="true"' : ''
      const check = isCurrent
        ? '<span aria-hidden="true">&#10003;</span>'
        : '<span aria-hidden="true"></span>'
      return `<button type="button" role="menuitem" class="ns-lang-item" data-lang="${safeCode}"${currentAttr}>${check}<span class="ns-lang-name">${safeLabel}</span><span class="ns-lang-code">${safeCode}</span></button>`
    })
    .join('')

  const css = [
    '#ns-lang-switcher{position:fixed;left:16px;bottom:16px;z-index:960;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;font-size:13px;}',
    '#ns-lang-trigger{display:inline-flex;align-items:center;gap:6px;padding:6px 11px;border-radius:999px;border:1px solid rgba(255,255,255,0.22);background:rgba(15,23,42,0.82);color:#f8fafc;cursor:pointer;backdrop-filter:blur(8px);box-shadow:0 4px 14px rgba(0,0,0,0.3);font:inherit;font-weight:600;line-height:1.2;}',
    '#ns-lang-trigger:hover{background:rgba(30,41,59,0.92);border-color:rgba(255,255,255,0.38);}',
    '#ns-lang-trigger:focus-visible,.ns-lang-item:focus-visible{outline:2px solid #60a5fa;outline-offset:2px;}',
    '#ns-lang-menu{position:absolute;left:0;bottom:calc(100% + 6px);min-width:176px;max-height:50vh;overflow:auto;padding:4px;border-radius:10px;border:1px solid rgba(255,255,255,0.18);background:rgba(15,23,42,0.95);box-shadow:0 12px 30px rgba(0,0,0,0.45);backdrop-filter:blur(10px);}',
    '#ns-lang-menu[hidden]{display:none;}',
    '.ns-lang-item{display:flex;align-items:center;gap:8px;width:100%;padding:7px 10px;border:0;border-radius:6px;background:transparent;color:#e2e8f0;font:inherit;text-align:left;cursor:pointer;}',
    '.ns-lang-item:hover,.ns-lang-item:focus-visible{background:rgba(99,102,241,0.26);color:#ffffff;}',
    '.ns-lang-item[aria-current="true"]{color:#ffffff;font-weight:600;}',
    '.ns-lang-item>span:first-child{width:14px;text-align:center;flex:none;color:#818cf8;}',
    '.ns-lang-code{margin-left:auto;font-size:11px;opacity:0.65;text-transform:uppercase;}',
    '@media (prefers-reduced-motion: no-preference){#ns-lang-trigger,.ns-lang-item{transition:background-color 120ms ease,border-color 120ms ease;}}',
    '@media (prefers-reduced-motion: reduce){#ns-lang-switcher,#ns-lang-switcher *{transition:none!important;animation:none!important;}}',
  ].join('')

  const script = escapeInlineScript(
    `(function(){` +
      `var root=document.getElementById('ns-lang-switcher');` +
      `var trigger=document.getElementById('ns-lang-trigger');` +
      `var menu=document.getElementById('ns-lang-menu');` +
      `if(!root||!trigger||!menu)return;` +
      `function items(){return Array.prototype.slice.call(menu.querySelectorAll('[role="menuitem"]'));}` +
      `function isOpen(){return !menu.hasAttribute('hidden');}` +
      `function openMenu(focusTarget){menu.removeAttribute('hidden');trigger.setAttribute('aria-expanded','true');var list=items();if(focusTarget&&list.length){var el=focusTarget==='last'?list[list.length-1]:(menu.querySelector('[aria-current="true"]')||list[0]);if(el)el.focus();}}` +
      `function closeMenu(restoreFocus){menu.setAttribute('hidden','');trigger.setAttribute('aria-expanded','false');if(restoreFocus)trigger.focus();}` +
      `trigger.addEventListener('click',function(e){if(isOpen()){closeMenu(false);}else{openMenu(e.detail===0?'first':null);}});` +
      `trigger.addEventListener('keydown',function(e){if(e.key==='ArrowDown'){e.preventDefault();e.stopPropagation();openMenu('first');}else if(e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();openMenu('last');}});` +
      `menu.addEventListener('keydown',function(e){` +
      `var list=items();if(!list.length)return;` +
      `var idx=list.indexOf(document.activeElement);` +
      `if(e.key==='Escape'){e.preventDefault();e.stopPropagation();closeMenu(true);}` +
      `else if(e.key==='ArrowDown'){e.preventDefault();e.stopPropagation();list[(idx+1+list.length)%list.length].focus();}` +
      `else if(e.key==='ArrowUp'){e.preventDefault();e.stopPropagation();list[(idx-1+list.length)%list.length].focus();}` +
      `else if(e.key==='Home'){e.preventDefault();e.stopPropagation();list[0].focus();}` +
      `else if(e.key==='End'){e.preventDefault();e.stopPropagation();list[list.length-1].focus();}` +
      `else if(e.key==='Tab'){closeMenu(false);}` +
      `});` +
      `menu.addEventListener('click',function(e){` +
      `var item=e.target&&e.target.closest?e.target.closest('[role="menuitem"][data-lang]'):null;` +
      `if(!item)return;var code=item.getAttribute('data-lang');if(!code)return;` +
      `closeMenu(false);` +
      `try{var u=new URL(window.location.href);u.searchParams.set('lang',code);window.location.assign(u.toString());}catch(_){}` +
      `});` +
      `document.addEventListener('click',function(e){if(isOpen()&&!root.contains(e.target))closeMenu(false);});` +
      `document.addEventListener('keydown',function(e){if(e.key==='Escape'&&isOpen()){e.preventDefault();e.stopPropagation();closeMenu(true);}});` +
      `})();`
  )

  return (
    `<div id="ns-lang-switcher" data-ns-lang-switcher="true">` +
    `<style>${css}</style>` +
    `<button id="ns-lang-trigger" type="button" aria-haspopup="menu" aria-expanded="false" aria-controls="ns-lang-menu" aria-label="Language: ${activeLabel}">` +
    `<span aria-hidden="true">&#127760;</span><span>${safeActiveCode.toUpperCase()}</span>` +
    `</button>` +
    `<div id="ns-lang-menu" role="menu" aria-labelledby="ns-lang-trigger" hidden>${itemsHtml}</div>` +
    `<script data-navslides-runtime="local">${script}</script>` +
    `</div>`
  )
}

module.exports = {
  buildLanguageSwitcherHtml,
  cleanLangTag,
  escapeInlineScript,
  formatLangLabel,
}
