const OFFLINE_DEPS = Object.freeze({
  network: false,
  offlineCapable: true,
  resources: [],
  dynamicResources: [],
})
const DEFAULT_ABC = 'X:1\nT:C Major Motif\nM:4/4\nK:C\nC D E F | G2 G2 | A A A A | G4 |'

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

function buildMusicNotationEmbed(options = {}) {
  const opts = options && typeof options === 'object' ? options : {}
  const initialAbc = typeof opts.abc === 'string' && opts.abc.trim() ? opts.abc : DEFAULT_ABC
  const tempo = clamp(opts.tempo, 40, 240, 110)
  const waveform = opts.waveform === 'sine' ? 'sine' : 'triangle'
  const width = clamp(opts.width, 240, 1920, 640)
  const height = clamp(opts.height, 180, 1080, 320)
  const cfg = { abc: initialAbc, tempo, waveform }

  const content = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>Music Notation</title><style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%;overflow:hidden;background:transparent;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;font-size:12px}
.wrap{width:100%;height:100%;display:flex;flex-direction:column;gap:7px;padding:10px;border-radius:12px;background:rgba(15,23,42,.8);border:1px solid rgba(148,163,184,.24);backdrop-filter:blur(8px)}
.bar{display:flex;align-items:center;justify-content:space-between;gap:8px}.meta{display:flex;align-items:center;gap:8px;min-width:0}
.title{font-weight:600;font-size:13px;color:#f8fafc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.badge{font-size:10px;padding:2px 6px;border-radius:4px;background:rgba(99,102,241,.25);border:1px solid rgba(129,140,248,.4);color:#c7d2fe}
.actions{display:flex;gap:6px}.btn{padding:4px 10px;border-radius:6px;border:1px solid rgba(148,163,184,.3);background:#6366f1;color:#fff;cursor:pointer;font-size:11px;font-weight:600}
.btn.stop{background:rgba(239,68,68,.85);border-color:#f87171}.btn.sec{background:rgba(30,41,59,.8);color:#cbd5e1}
.staff-box{flex:1;min-height:0;border-radius:8px;background:rgba(2,6,23,.58);border:1px solid rgba(148,163,184,.16);padding:4px}
svg{width:100%;height:100%;display:block}
textarea{width:100%;height:62px;resize:none;border-radius:6px;border:1px solid rgba(148,163,184,.25);background:rgba(2,6,23,.75);color:#e2e8f0;padding:6px 8px;font:11px/1.35 ui-monospace,monospace}
.note.active ellipse,.note.active rect{fill:#f59e0b;stroke:#f59e0b}.note.active line,.note.active path{stroke:#f59e0b}.note.active text{fill:#fbbf24}
</style></head><body><div class="wrap">
  <div class="bar"><div class="meta"><span class="title" id="tuneTitle">C Major Motif</span><span class="badge" id="tuneMeta">4/4 · K:C</span></div>
    <div class="actions"><button type="button" class="btn" id="playBtn">Play</button><button type="button" class="btn sec" id="toggleBtn" aria-expanded="true">ABC</button></div>
  </div>
  <div class="staff-box"><svg id="staff" viewBox="0 0 600 110" aria-label="Musical staff notation"></svg></div>
  <textarea id="abcInput" aria-label="ABC notation source">${escapeHtml(initialAbc)}</textarea>
</div><script>(function(){
  var cfg=${safeScriptJson(cfg)},NS='http://www.w3.org/2000/svg';
  var svg=document.getElementById('staff'),titleEl=document.getElementById('tuneTitle'),metaEl=document.getElementById('tuneMeta');
  var playBtn=document.getElementById('playBtn'),toggleBtn=document.getElementById('toggleBtn'),abcInput=document.getElementById('abcInput');
  var SEMI={C:0,D:2,E:4,F:5,G:7,A:9,B:11},DIAT={C:0,D:1,E:2,F:3,G:4,A:5,B:6};
  var revealedLimit=null,timers=[],oscs=[],ctx=null,playing=false,parsed={title:'',meter:'4/4',key:'C',items:[]};
  function el(tag,attrs,text){var n=document.createElementNS(NS,tag);for(var k in attrs)if(Object.prototype.hasOwnProperty.call(attrs,k))n.setAttribute(k,String(attrs[k]));if(text!==undefined)n.textContent=text;return n;}
  function parseAbc(raw){
    var lines=String(raw||'').split(/\\r?\\n/),title='Untitled',meter='4/4',key='C',unit=1,body=[];
    lines.forEach(function(line){
      var t=line.trim();
      if(!t||t[0]==='%')return;
      if(/^T:/i.test(t))title=t.slice(2).trim()||'Untitled';
      else if(/^M:/i.test(t))meter=t.slice(2).trim()||'4/4';
      else if(/^K:/i.test(t))key=t.slice(2).trim()||'C';
      else if(/^L:/i.test(t)){var m=t.slice(2).trim().match(/^(\\d+)\\/(\\d+)$/);if(m&&Number(m[2]))unit=(Number(m[1])/Number(m[2]))*4;}
      else if(!/^[A-Za-z]:/.test(t))body.push(t);
    });
    var items=[],measure=0,re=/(\\|\\|?\\]?|\\^?\\^?_?=?[A-Ga-gz][',]*\\d*(?:\\/\\d*)?)/g,tok;
    while((tok=re.exec(body.join(' ')))!==null){
      var s=tok[1];
      if(s[0]==='|'){if(items.some(function(it){return it.kind==='note'&&it.measure===measure})){items.push({kind:'bar',measure:measure});measure+=1;}continue;}
      var p=s.match(/^(\\^{1,2}|_{1,2}|=)?([A-Ga-gz])([',]*)(\\d*(?:\\/\\d*)?)$/);
      if(!p)continue;
      var acc=p[1]||'',ch=p[2],oct=p[3]||'',len=p[4]||'',mult=1;
      if(len){if(len.indexOf('/')!==-1){var parts=len.split('/');mult=(parts[0]?Number(parts[0]):1)/(parts[1]?Number(parts[1]):2);}else mult=Number(len)||1;}
      var beats=Math.max(0.25,unit*mult);
      if(ch==='z'){items.push({kind:'note',rest:true,beats:beats,measure:measure});continue;}
      var up=ch.toUpperCase(),isLow=ch===ch.toLowerCase(),shift=(isLow?1:0)+(oct.match(/'/g)||[]).length-(oct.match(/,/g)||[]).length;
      var accS=acc==='^'?1:acc==='^^'?2:acc==='_'?-1:acc==='__'?-2:0;
      var step=DIAT[up]+shift*7,midi=60+SEMI[up]+shift*12+accS;
      items.push({kind:'note',rest:false,step:step,midi:midi,freq:440*Math.pow(2,(midi-69)/12),acc:acc,beats:beats,measure:measure});
    }
    return {title:title,meter:meter,key:key,items:items};
  }
  function render(){
    parsed=parseAbc(abcInput.value);
    titleEl.textContent=parsed.title; metaEl.textContent=parsed.meter+' · K:'+parsed.key;
    while(svg.firstChild)svg.removeChild(svg.firstChild);
    var notes=parsed.items.filter(function(i){return i.kind==='note'}),bars=parsed.items.filter(function(i){return i.kind==='bar'}).length;
    var stepX=Math.max(24,Math.min(38,500/Math.max(1,notes.length))),W=Math.max(600,72+notes.length*stepX+bars*14);
    svg.setAttribute('viewBox','0 0 '+W+' 110');
    for(var ly=30;ly<=70;ly+=10)svg.appendChild(el('line',{x1:10,y1:ly,x2:W-10,y2:ly,stroke:'rgba(148,163,184,0.45)','stroke-width':1}));
    svg.appendChild(el('text',{x:16,y:64,fill:'#cbd5e1','font-size':36,'font-family':'serif'},'𝄞'));
    svg.appendChild(el('text',{x:42,y:50,fill:'#94a3b8','font-size':11,'font-weight':700},parsed.meter));
    var x=68,noteIdx=0;
    parsed.items.forEach(function(item){
      var vis=revealedLimit===null||item.measure<=revealedLimit;
      var mg=el('g',{'data-measure':item.measure,'data-revealed':String(vis),opacity:vis?1:0.16});
      if(item.kind==='bar'){mg.appendChild(el('line',{x1:x-4,y1:30,x2:x-4,y2:70,stroke:'rgba(148,163,184,0.6)','stroke-width':1.5}));x+=12;}
      else{
        mg.setAttribute('class','note');mg.setAttribute('data-note-idx',String(noteIdx));noteIdx+=1;
        if(item.rest){mg.appendChild(el('rect',{x:x-4,y:47,width:8,height:5,rx:1,fill:'#e2e8f0'}));}
        else{
          var y=70-(item.step-2)*5,open=item.beats>=2,stemDown=item.step>=6;
          for(var ly=80;ly<=y;ly+=10)mg.appendChild(el('line',{x1:x-9,y1:ly,x2:x+9,y2:ly,stroke:'#94a3b8','stroke-width':1}));
          for(var uy=20;uy>=y;uy-=10)mg.appendChild(el('line',{x1:x-9,y1:uy,x2:x+9,y2:uy,stroke:'#94a3b8','stroke-width':1}));
          if(item.acc){var sym=item.acc[0]==='^'?'♯':item.acc[0]==='_'?'♭':'♮';mg.appendChild(el('text',{x:x-13,y:y+4,fill:'#cbd5e1','font-size':11},sym));}
          mg.appendChild(el('ellipse',{cx:x,cy:y,rx:5.5,ry:4,transform:'rotate(-15 '+x+' '+y+')',fill:open?'none':'#f8fafc',stroke:'#f8fafc','stroke-width':1.8}));
          if(item.beats<4){var sx=stemDown?x-5:x+5,sy2=stemDown?y+24:y-24;mg.appendChild(el('line',{x1:sx,y1:y,x2:sx,y2:sy2,stroke:'#f8fafc','stroke-width':1.6}));if(item.beats<1)mg.appendChild(el('path',{d:'M '+sx+' '+sy2+' q 6 '+(stemDown?-6:6)+' 4 '+(stemDown?-12:12),fill:'none',stroke:'#f8fafc','stroke-width':1.5}));}
        }
        x+=stepX;
      }
      svg.appendChild(mg);
    });
  }
  function stopAudio(){
    playing=false;playBtn.textContent='Play';playBtn.classList.remove('stop');
    timers.forEach(clearTimeout);timers=[];
    oscs.forEach(function(o){try{o.stop()}catch(_){}});oscs=[];
    [].slice.call(svg.querySelectorAll('.note.active')).forEach(function(n){n.classList.remove('active')});
  }
  function playAudio(){
    if(playing){stopAudio();return;}
    var notes=parsed.items.filter(function(i){return i.kind==='note'});
    if(!notes.length)return;
    var AC=window.AudioContext||window.webkitAudioContext;
    if(AC&&!ctx)try{ctx=new AC()}catch(_){}
    if(ctx&&ctx.state==='suspended')try{ctx.resume()}catch(_){}
    playing=true;playBtn.textContent='Stop';playBtn.classList.add('stop');
    var secPerBeat=60/cfg.tempo,offsetMs=0,baseT=ctx?ctx.currentTime+0.02:0;
    notes.forEach(function(n,idx){
      var dur=n.beats*secPerBeat,startMs=offsetMs;
      if(ctx&&!n.rest&&n.freq>0){
        var osc=ctx.createOscillator(),g=ctx.createGain(),t=baseT+startMs/1000;
        osc.type=cfg.waveform;osc.frequency.setValueAtTime(n.freq,t);
        g.gain.setValueAtTime(0.001,t);g.gain.linearRampToValueAtTime(0.16,t+0.015);g.gain.exponentialRampToValueAtTime(0.001,t+Math.max(0.04,dur*0.92));
        osc.connect(g);g.connect(ctx.destination);osc.start(t);osc.stop(t+dur);oscs.push(osc);
      }
      timers.push(setTimeout(function(){
        [].slice.call(svg.querySelectorAll('.note.active')).forEach(function(elN){elN.classList.remove('active')});
        var cur=svg.querySelector('[data-note-idx="'+idx+'"]');if(cur)cur.classList.add('active');
      },startMs));
      offsetMs+=dur*1000;
    });
    timers.push(setTimeout(stopAudio,offsetMs+60));
  }
  playBtn.addEventListener('click',playAudio);
  toggleBtn.addEventListener('click',function(){var open=abcInput.style.display!=='none';abcInput.style.display=open?'none':'block';toggleBtn.setAttribute('aria-expanded',String(!open));});
  abcInput.addEventListener('input',function(){stopAudio();render();});
  window.addEventListener('pagehide',stopAudio,{once:true});
  window.navslides?.onStep?.(function(step){
    var idx=typeof step==='number'?step:Number(step&&step.step!==undefined?step.step:step&&step.measure!==undefined?step.measure:step&&step.index!==undefined?step.index:0);
    revealedLimit=idx<0?null:(idx|0);render();
  });
  render();
})();</script></body></html>`

  return {
    type: 'html',
    embedKind: 'music-notation',
    content,
    width,
    height,
    htmlDependencies: { ...OFFLINE_DEPS, resources: [], dynamicResources: [] },
  }
}

module.exports = { DEFAULT_ABC, buildMusicNotationEmbed }
