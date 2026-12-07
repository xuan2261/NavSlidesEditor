const {
  buildLanguageSwitcherHtml,
  cleanLangTag,
  escapeInlineScript,
} = require('./language-switcher-html.js')

const ADDRESS_GUARD_SCRIPT = `(function(){
  var h=typeof window!=='undefined'&&window.history;if(!h)return;
  ['replaceState','pushState'].forEach(function(m){
    try{
      var o=h[m];if(typeof o!=='function'||o.__nsHistoryGuarded)return;
      var w=function(){try{return o.apply(h,arguments);}catch(_){}};
      w.__nsHistoryGuarded=true;h[m]=w;
    }catch(_){}
  });
})();`

const SCROLL_VIEW_FIX_PLUGIN = `({
  id: 'navslides-scroll-view',
  init: function(deck) {
    var view = deck && (deck.scroll || deck.scrollView);
    var place = deck && deck.location;
    if (!view) return;
    try {
      if (!window.sessionStorage) throw new Error('missing');
      window.sessionStorage.getItem('reveal-scroll-top');
    } catch (_) {
      view.storeScrollPosition = function() {};
      view.restoreScrollPosition = function() {};
    }
    view.scrollToSlide = function(slide) {
      if (!this.active) {
        if (Array.isArray(this.activatedCallbacks)) {
          var self = this;
          this.activatedCallbacks.push(function() { self.scrollToSlide(slide); });
        }
        return;
      }
      var trigger = typeof this.getScrollTriggerBySlide === 'function' ? this.getScrollTriggerBySlide(slide) : null;
      if (trigger && trigger.range && this.viewportElement) {
        this.viewportElement.scrollTop = trigger.range[0] * this.viewportElement.scrollHeight;
      }
    };
    var initialHash = typeof window !== 'undefined' && window.location ? window.location.hash : '';
    var didFirstRead = false;
    if (place && typeof place.readURL === 'function') {
      var origReadURL = place.readURL;
      place.readURL = function() {
        var isFirst = !didFirstRead;
        didFirstRead = true;
        if (isFirst && view.active && initialHash && typeof window !== 'undefined' && window.location && window.location.hash !== initialHash) {
          try { window.location.hash = initialHash; } catch (_) {}
        }
        return origReadURL.apply(this, arguments);
      };
    }
    function clampLastTrigger(triggers) {
      if (!Array.isArray(triggers) || !triggers.length) return;
      var last = triggers[triggers.length - 1];
      if (last && Array.isArray(last.range)) last.range[1] = 1;
      var inner = last && last.page && last.page.scrollTriggers;
      if (Array.isArray(inner) && inner.length) {
        var lastInner = inner[inner.length - 1];
        if (lastInner && Array.isArray(lastInner.range)) lastInner.range[1] = 1;
      }
    }
    if (typeof view.setTriggerRanges === 'function') {
      var origSetTriggerRanges = view.setTriggerRanges;
      view.setTriggerRanges = function() {
        var res = origSetTriggerRanges.apply(this, arguments);
        clampLastTrigger(this.slideTriggers);
        return res;
      };
    }
    clampLastTrigger(view.slideTriggers);
  }
})`

const HTML_EMBED_DECK_SCRIPT = `(function(){
  if (typeof document === 'undefined' || typeof window === 'undefined') return;
  function syncFrame(frame) {
    if (!frame || !frame.contentWindow) return;
    var id = frame.getAttribute('data-html-embed') || '';
    var section = frame.closest ? frame.closest('section') : null;
    var r = window.Reveal;
    var current = r && typeof r.getCurrentSlide === 'function' ? r.getCurrentSlide() : null;
    var isScroll = r && typeof r.isScrollView === 'function' && r.isScrollView();
    var shown = !section ? true : (current ? (current === section || (isScroll && section.classList.contains('present'))) : section.classList.contains('present'));
    var step = 0;
    if (id) {
      var nodes = (section || document).querySelectorAll('.fragment.visible[data-html-step][data-html-step-at]');
      for (var i = 0; i < nodes.length; i++) {
        if (nodes[i].getAttribute('data-html-step') === id) {
          var at = Number(nodes[i].getAttribute('data-html-step-at'));
          if (Number.isFinite(at) && at > step) step = at;
        }
      }
    }
    try { frame.contentWindow.postMessage({ source: 'navslides-deck', type: 'embed-state', shown: shown, step: step }, '*'); } catch (_) {}
  }
  function syncAll() {
    var frames = document.querySelectorAll('iframe[data-html-embed]');
    for (var i = 0; i < frames.length; i++) syncFrame(frames[i]);
  }
  if (window.Reveal && typeof window.Reveal.on === 'function') {
    ['ready', 'slidechanged', 'fragmentshown', 'fragmenthidden'].forEach(function(evt) { window.Reveal.on(evt, syncAll); });
    if (typeof window.Reveal.isReady === 'function' && window.Reveal.isReady()) syncAll();
  }
  document.addEventListener('load', function(e) {
    var t = e && e.target;
    if (t && t.matches && t.matches('iframe[data-html-embed]')) syncFrame(t);
  }, true);
  window.addEventListener('message', function(e) {
    var d = e && e.data;
    if (!d || (d.source !== 'navslides-embed' && d.source !== 'parallax-embed') || d.type !== 'hello') return;
    var frames = document.querySelectorAll('iframe[data-html-embed]');
    for (var i = 0; i < frames.length; i++) { if (frames[i].contentWindow === e.source) { syncFrame(frames[i]); break; } }
  });
})();`

function serializeScriptLiteral(value) {
  return JSON.stringify(value).replace(/[<\u2028\u2029]/g, (ch) =>
    ch === '<' ? '\\u003c' : ch === '\u2028' ? '\\u2028' : '\\u2029'
  )
}

function injectEmbedRuntime(userHtml, { steps = 0, inDeck = false, lang = '' } = {}) {
  const html = String(userHtml ?? '')
  const cleanCode = cleanLangTag(lang) || ''
  const totalSteps =
    Number.isFinite(Number(steps)) && Number(steps) > 0 ? Math.floor(Number(steps)) : 0
  const cfg = serializeScriptLiteral({
    steps: totalSteps,
    inDeck: Boolean(inDeck),
    lang: cleanCode,
  })
  const body = escapeInlineScript(
    `(function(){` +
      `var cfg=${cfg};` +
      `if(cfg.lang&&document.documentElement&&!document.documentElement.getAttribute('lang')){document.documentElement.setAttribute('lang',cfg.lang);}` +
      `var currentStep=0,totalSteps=cfg.steps,isShown=!cfg.inDeck,stepCbs=[],showCbs=[];` +
      `var api=Object.freeze({` +
      `get step(){return currentStep;},get steps(){return totalSteps;},get shown(){return isShown;},` +
      `onStep:function(fn){if(typeof fn!=='function')return function(){};stepCbs.push(fn);if(currentStep>0){try{fn(currentStep,totalSteps);}catch(_){}}return function(){stepCbs=stepCbs.filter(function(cb){return cb!==fn;});};},` +
      `onShow:function(fn){if(typeof fn!=='function')return function(){};showCbs.push(fn);if(isShown){try{fn(true);}catch(_){}}return function(){showCbs=showCbs.filter(function(cb){return cb!==fn;});};},` +
      `reportProblem:function(msg){try{if(window.parent&&typeof window.parent.postMessage==='function'){window.parent.postMessage({source:'navslides-embed',type:'embed-problem',message:String(msg==null?'':msg)},'*');}}catch(_){}}` +
      `});` +
      `window.navslides=api;window.parallax=api;` +
      `window.addEventListener('message',function(e){` +
      `var d=e&&e.data;if(!d||(d.source!=='navslides-deck'&&d.source!=='parallax-deck')||d.type!=='embed-state')return;` +
      `var prevShown=isShown,prevStep=currentStep;` +
      `if('shown' in d)isShown=Boolean(d.shown);` +
      `var nextStep=Number(d.step);if(Number.isFinite(nextStep)&&nextStep>=0)currentStep=nextStep;` +
      `if(!prevShown&&isShown){showCbs.slice().forEach(function(fn){try{fn(true);}catch(_){}})}` +
      `if(currentStep!==prevStep){stepCbs.slice().forEach(function(fn){try{fn(currentStep,totalSteps);}catch(_){}})}` +
      `});` +
      `var reloaded=false;` +
      `if(!window.innerWidth||!window.innerHeight){window.addEventListener('resize',function onR(){if(reloaded)return;if(window.innerWidth>0&&window.innerHeight>0){reloaded=true;window.removeEventListener('resize',onR);try{window.location.reload();}catch(_){}}});}` +
      `try{if(window.parent&&typeof window.parent.postMessage==='function'){window.parent.postMessage({source:'navslides-embed',type:'hello'},'*');}}catch(_){}` +
      `})();`
  )
  const tag = `<script data-navslides-embed-runtime="true">${body}</script>`
  for (const re of [/<head\b[^>]*>/i, /<html\b[^>]*>/i, /<!doctype\b[^>]*>/i]) {
    const match = re.exec(html)
    if (match) {
      const idx = match.index + match[0].length
      return html.slice(0, idx) + tag + html.slice(idx)
    }
  }
  return tag + html
}

module.exports = {
  ADDRESS_GUARD_SCRIPT,
  SCROLL_VIEW_FIX_PLUGIN,
  HTML_EMBED_DECK_SCRIPT,
  injectEmbedRuntime,
  buildLanguageSwitcherHtml,
}
