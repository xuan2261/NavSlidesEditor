const OFFLINE_DEPS = Object.freeze({
  network: false,
  offlineCapable: true,
  resources: [],
  dynamicResources: [],
})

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

function buildRayOpticsEmbed(options = {}) {
  const opts = options && typeof options === 'object' ? options : {}
  const mode = ['converging', 'diverging', 'mirror'].includes(opts.mode) ? opts.mode : 'converging'
  const initConfig = {
    mode,
    f: clamp(opts.focalLength ?? opts.f, 40, 140, 90),
    u: clamp(opts.objectDistance ?? opts.u, 30, 240, 160),
    ho: clamp(opts.objectHeight ?? opts.ho, 24, 72, 52),
  }
  const title = escapeHtml(opts.title || 'Ray Optics Workbench')
  const width = clamp(opts.width, 200, 1920, 640)
  const height = clamp(opts.height, 160, 1080, 380)

  const content = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${title}</title><style>
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:100%;height:100%;overflow:hidden;background:transparent;color:#f8fafc;font-family:system-ui,-apple-system,sans-serif;font-size:12px}
.wrap{width:100%;height:100%;display:flex;flex-direction:column;gap:8px;padding:10px;border-radius:12px;background:rgba(15,23,42,.78);border:1px solid rgba(148,163,184,.24);backdrop-filter:blur(8px)}
.bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}.title{font-weight:600;font-size:13px;color:#e2e8f0}
.modes{display:flex;gap:4px}.modes button{padding:4px 8px;border-radius:6px;border:1px solid rgba(148,163,184,.3);background:rgba(30,41,59,.7);color:#cbd5e1;cursor:pointer;font-size:11px;font-weight:500}
.modes button[aria-pressed="true"]{background:#6366f1;border-color:#818cf8;color:#fff}
.stage{flex:1;min-height:0;border-radius:8px;background:rgba(2,6,23,.55);border:1px solid rgba(148,163,184,.16);position:relative}svg{width:100%;height:100%;display:block}
.ctrl{display:grid;grid-template-columns:1fr 1fr auto;gap:10px;align-items:center}.slider{display:flex;flex-direction:column;gap:2px}
.slider label{display:flex;justify-content:space-between;font-size:11px;color:#cbd5e1}input[type=range]{width:100%;accent-color:#6366f1;cursor:pointer}
.readout{font-size:11px;padding:5px 8px;border-radius:6px;background:rgba(30,41,59,.85);border:1px solid rgba(148,163,184,.22);white-space:nowrap;color:#e2e8f0}
</style></head><body><div class="wrap">
  <div class="bar"><span class="title">${title}</span><div class="modes" role="group" aria-label="Optical element mode">
    <button type="button" data-mode="converging" aria-pressed="false">Converging Lens</button>
    <button type="button" data-mode="diverging" aria-pressed="false">Diverging Lens</button>
    <button type="button" data-mode="mirror" aria-pressed="false">Concave Mirror</button>
  </div></div>
  <div class="stage"><svg id="scene" viewBox="0 0 600 240" aria-label="Ray tracing diagram"></svg></div>
  <div class="ctrl">
    <div class="slider"><label for="fSlider"><span>Focal Length (f)</span><strong id="fVal"></strong></label><input id="fSlider" type="range" min="40" max="140" step="1"></div>
    <div class="slider"><label for="uSlider"><span>Object Distance (u)</span><strong id="uVal"></strong></label><input id="uSlider" type="range" min="30" max="240" step="1"></div>
    <div class="readout" id="readout"></div>
  </div>
</div><script>(function(){
  var state=${safeScriptJson(initConfig)};
  var STEPS=[{mode:'converging',f:85,u:195},{mode:'converging',f:85,u:125},{mode:'converging',f:110,u:60},{mode:'diverging',f:85,u:150},{mode:'mirror',f:85,u:185},{mode:'mirror',f:110,u:55}];
  var svg=document.getElementById('scene'),fSlider=document.getElementById('fSlider'),uSlider=document.getElementById('uSlider');
  var fVal=document.getElementById('fVal'),uVal=document.getElementById('uVal'),readout=document.getElementById('readout');
  var modeBtns=[].slice.call(document.querySelectorAll('[data-mode]')),NS='http://www.w3.org/2000/svg',CX=300,CY=120;
  function el(tag,attrs,text){var n=document.createElementNS(NS,tag);for(var k in attrs)if(Object.prototype.hasOwnProperty.call(attrs,k))n.setAttribute(k,String(attrs[k]));if(text!==undefined)n.textContent=text;return n;}
  function arrow(x,yb,yt,c,dash,lbl){var g=el('g',{}),d=yt<=yb?-1:1,hy=yt-d*7;g.appendChild(el('line',{x1:x,y1:yb,x2:x,y2:yt,stroke:c,'stroke-width':2.5,'stroke-dasharray':dash?'5 4':'none'}));g.appendChild(el('polygon',{points:x+','+yt+' '+(x-4)+','+hy+' '+(x+4)+','+hy,fill:c}));g.appendChild(el('text',{x:x,y:d<0?yt-6:yt+13,'text-anchor':'middle',fill:c,'font-size':10,'font-weight':600},lbl));return g;}
  function ray(pts,c,dash){return el('polyline',{points:pts.map(function(p){return p[0].toFixed(1)+','+p[1].toFixed(1)}).join(' '),fill:'none',stroke:c,'stroke-width':1.7,opacity:dash?.7:.95,'stroke-dasharray':dash?'4 4':'none'});}
  function render(){
    while(svg.firstChild)svg.removeChild(svg.firstChild);
    fSlider.value=state.f;uSlider.value=state.u;fSlider.setAttribute('aria-valuetext',state.f+' px');uSlider.setAttribute('aria-valuetext',state.u+' px');
    fVal.textContent=state.f+' px';uVal.textContent=state.u+' px';
    modeBtns.forEach(function(b){b.setAttribute('aria-pressed',String(b.getAttribute('data-mode')===state.mode))});
    svg.appendChild(el('line',{x1:16,y1:CY,x2:584,y2:CY,stroke:'rgba(148,163,184,0.45)','stroke-width':1,'stroke-dasharray':'3 3'}));
    var f=state.f,u=state.u,ho=state.ho,ox=CX-u,oy=CY-ho,mMode=state.mode==='mirror',div=state.mode==='diverging';
    var denom=1/(div?-f:f)-1/u,atFocus=Math.abs(denom)<1e-4,v=atFocus?Infinity:1/denom,m=atFocus?Infinity:-v/u;
    if(mMode){svg.appendChild(el('path',{d:'M '+(CX-10)+' '+(CY-88)+' Q '+(CX+10)+' '+CY+' '+(CX-10)+' '+(CY+88),fill:'none',stroke:'#38bdf8','stroke-width':3}));svg.appendChild(el('line',{x1:CX,y1:CY-88,x2:CX,y2:CY+88,stroke:'rgba(56,189,248,0.25)','stroke-width':1}));}
    else{var d=div?'M '+(CX-12)+' '+(CY-88)+' Q '+(CX-2)+' '+CY+' '+(CX-12)+' '+(CY+88)+' L '+(CX+12)+' '+(CY+88)+' Q '+(CX+2)+' '+CY+' '+(CX+12)+' '+(CY-88)+' Z':'M '+CX+' '+(CY-90)+' Q '+(CX+22)+' '+CY+' '+CX+' '+(CY+90)+' Q '+(CX-22)+' '+CY+' '+CX+' '+(CY-90)+' Z';svg.appendChild(el('path',{d:d,fill:'rgba(56,189,248,0.16)',stroke:'#38bdf8','stroke-width':2}));svg.appendChild(el('line',{x1:CX,y1:CY-92,x2:CX,y2:CY+92,stroke:'rgba(56,189,248,0.3)','stroke-width':1,'stroke-dasharray':'2 3'}));}
    (mMode?[[CX-f,'F'],[CX-2*f,'C']]:[[CX-f,'F'],[CX+f,"F'"]]).forEach(function(pt){if(pt[0]<18||pt[0]>582)return;svg.appendChild(el('circle',{cx:pt[0],cy:CY,r:3,fill:'#facc15'}));svg.appendChild(el('text',{x:pt[0],y:CY+14,'text-anchor':'middle',fill:'#fde047','font-size':10},pt[1]));});
    svg.appendChild(arrow(ox,CY,oy,'#22c55e',false,'Object'));
    var ix=mMode?CX-v:CX+v,iy=CY-m*ho,virt=v<0;
    if(!atFocus&&Number.isFinite(ix)&&Number.isFinite(iy)){
      if(mMode){
        svg.appendChild(ray([[ox,oy],[CX,oy],[20,oy+((CY-oy)/(-f))*(20-CX)]],'#38bdf8',false));
        svg.appendChild(ray([[ox,oy],[CX,CY],[20,CY+((oy-CY)/u)*(20-CX)]],'#f59e0b',false));
        var yHit=CY+((CY-oy)/(u-f))*f;
        svg.appendChild(ray([[ox,oy],[CX,yHit],[20,yHit]],'#a78bfa',false));
        if(virt){svg.appendChild(ray([[CX,oy],[ix,iy]],'#38bdf8',true));svg.appendChild(ray([[CX,CY],[ix,iy]],'#f59e0b',true));svg.appendChild(ray([[CX,yHit],[ix,iy]],'#a78bfa',true));}
      }else if(div){
        svg.appendChild(ray([[ox,oy],[CX,oy],[584,oy+((oy-CY)/f)*(584-CX)]],'#38bdf8',false));
        svg.appendChild(ray([[CX,oy],[CX-f,CY]],'#38bdf8',true));
        svg.appendChild(ray([[ox,oy],[CX,CY],[584,CY+((CY-oy)/u)*(584-CX)]],'#f59e0b',false));
        var yHitD=oy+((CY-oy)/(u+f))*u;
        svg.appendChild(ray([[ox,oy],[CX,yHitD],[584,yHitD]],'#a78bfa',false));svg.appendChild(ray([[CX,yHitD],[ix,iy]],'#a78bfa',true));
      }else{
        svg.appendChild(ray([[ox,oy],[CX,oy],[584,oy+((CY-oy)/f)*(584-CX)]],'#38bdf8',false));
        svg.appendChild(ray([[ox,oy],[CX,CY],[584,CY+((CY-oy)/u)*(584-CX)]],'#f59e0b',false));
        var yHitC=CY+((CY-oy)/(u-f))*f;
        svg.appendChild(ray([[ox,oy],[CX,yHitC],[584,yHitC]],'#a78bfa',false));
        if(virt){svg.appendChild(ray([[CX,oy],[ix,iy]],'#38bdf8',true));svg.appendChild(ray([[ox,oy],[ix,iy]],'#f59e0b',true));svg.appendChild(ray([[CX,yHitC],[ix,iy]],'#a78bfa',true));}
      }
      if(ix>=10&&ix<=590&&iy>=10&&iy<=230)svg.appendChild(arrow(ix,CY,iy,virt?'#f472b6':'#ec4899',virt,'Image'));
      readout.textContent='v='+v.toFixed(1)+' | m='+m.toFixed(2)+'x · '+(virt?'Virtual, Upright':'Real, Inverted');
    }else{
      var edgeX=mMode?20:584,slF=mMode?(CY-oy)/(-f):(CY-oy)/f;
      svg.appendChild(ray([[ox,oy],[CX,oy],[edgeX,oy+slF*(edgeX-CX)]],'#38bdf8',false));
      svg.appendChild(ray([[ox,oy],[CX,CY],[edgeX,CY+((mMode?oy-CY:CY-oy)/u)*(edgeX-CX)]],'#f59e0b',false));
      readout.textContent='v=∞ · Parallel rays';
    }
  }
  fSlider.addEventListener('input',function(){state.f=Number(fSlider.value);render()});
  uSlider.addEventListener('input',function(){state.u=Number(uSlider.value);render()});
  modeBtns.forEach(function(b){b.addEventListener('click',function(){state.mode=b.getAttribute('data-mode');render()})});
  window.navslides?.onStep?.(function(step){
    var idx=typeof step==='number'?step:Number(step&&step.step!==undefined?step.step:step&&step.index!==undefined?step.index:0);
    var p=STEPS[Math.abs(idx|0)%STEPS.length];
    state.mode=(step&&step.mode)||p.mode;state.f=Number(step&&step.focalLength)||p.f;state.u=Number(step&&step.objectDistance)||p.u;render();
  });
  render();
})();</script></body></html>`

  return {
    type: 'html',
    embedKind: 'ray-optics',
    content,
    width,
    height,
    htmlDependencies: { ...OFFLINE_DEPS, resources: [], dynamicResources: [] },
  }
}

module.exports = { buildRayOpticsEmbed }
