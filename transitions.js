/* transitions.js: video transitions + a matching sound effect during every crossfade.
   One transition is used per mix and the next mix uses a different one. The audio crossfade (app.js) is untouched by the picture;
   the picture follows the same timing, and a short sound effect (whoosh, boom, riser...) plays while the two songs trade places.
   Choose in Settings: Auto (cycles through all), a single one, or Off (plain fade). Sound effects can be switched off there too. */
(()=>{
'use strict';
const LABEL={
  fade:'Fade',push:'Push',cover:'Slide over',wipe:'Wipe',zoom:'Zoom',iris:'Circle reveal',split:'Split open',cube:'Cube turn',blur:'Cloud dissolve',
  doors:'Doors',window:'Window',grid:'Grid',slice:'Scrolling slice',flip:'Flip',flip3d:'Flip 3D',warp:'Warp',warpspeed:'Warp speed',
  boom:'Boom',satellite:'Satellite',drain:'Drain',strobe:'Strobe',glass:'Glass',colorswap:'Color swap'
};
const NAMES=Object.keys(LABEL).filter(n=>n!=='fade');
/* Blur / brightness filters on a full-screen picture are heavy for phones and older laptops: Auto leaves them out there (you can still pick them by hand). */
const HEAVY=['blur','warp','warpspeed','glass','colorswap','boom','strobe'];
const LOW=(()=>{try{return matchMedia('(pointer:coarse)').matches||(navigator.hardwareConcurrency||8)<=4||(navigator.deviceMemory||8)<=4}catch(e){return false}})();
const AUTO=LOW?NAMES.filter(n=>!HEAVY.includes(n)):NAMES;       /* "fade" is the plain fallback and its own choice */
const KEY='adjVfx',KEYS='adjVfxSfx';
const ls={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};
const get=()=>ls.get(KEY)||'auto';
const sfxOn=()=>ls.get(KEYS)!=='0';
let bag=[],last='';
function pick(){
  const c=get();
  if(c==='off'||c==='fade')return'fade';
  if(NAMES.includes(c))return c;
  if(!bag.length){bag=[...AUTO].sort(()=>Math.random()-.5);if(bag[bag.length-1]===last)bag.reverse()}   /* every one gets used before any repeats */
  return last=bag.pop();
}
const el=i=>document.getElementById(i?'dB':'dA');
const wrap=()=>document.querySelector('.vwrap');
function clear(e){if(!e)return;const s=e.style;
  s.transform=s.clipPath=s.webkitClipPath=s.filter=s.zIndex=s.transformOrigin=s.willChange='';
  s.maskImage=s.webkitMaskImage=s.maskSize=s.webkitMaskSize=s.maskRepeat=s.webkitMaskRepeat=s.maskPosition=s.webkitMaskPosition='';}
function reset(){clear(el(0));clear(el(1));const w=wrap();if(w)w.style.perspective='';document.body.classList.remove('mixing')}
const pc=n=>(Math.round(n*100)/100)+'%';
const r2=n=>Math.round(n*100)/100;
const ez=p=>p*p*(3-2*p);

/* ------------------------------------------------------------------ pictures
   apply(deck element, is it the incoming deck, progress 0..1, name). p already follows the app's eased opacity. */
function apply(e,isIn,p,name){
  const s=e.style;
  s.opacity=1;s.willChange='transform,opacity,filter';s.zIndex=isIn?2:1;
  const clip=v=>{s.clipPath=s.webkitClipPath=v};
  const mask=(img,size)=>{s.maskImage=s.webkitMaskImage=img;s.maskSize=s.webkitMaskSize=size;s.maskRepeat=s.webkitMaskRepeat='repeat'};
  const persp=v=>{const w=wrap();if(w)w.style.perspective=v};
  switch(name){
    case'push':s.transform=isIn?`translateX(${pc(100*(1-p))})`:`translateX(${pc(-100*p)})`;break;
    case'cover':s.transform=isIn?`translateX(${pc(100*(1-p))})`:`translateX(${pc(-22*p)})`;break;
    case'wipe':if(isIn)clip(`inset(0 ${pc(100*(1-p))} 0 0)`);break;
    case'zoom':s.transform=isIn?`scale(${.6+.4*p})`:`scale(${1+.8*p})`;s.opacity=isIn?p:1-p;break;
    case'iris':if(isIn)clip(`circle(${pc(75*p)} at 50% 50%)`);break;
    case'split':if(isIn)clip(`inset(0 ${pc(50*(1-p))} 0 ${pc(50*(1-p))})`);break;
    case'cube':persp('1200px');
      if(isIn){s.transformOrigin='0% 50%';s.transform=`translateX(${pc(100*(1-p))}) rotateY(${90*(1-p)}deg)`}
      else{s.transformOrigin='100% 50%';s.transform=`translateX(${pc(-100*p)}) rotateY(${-90*p}deg)`}break;
    case'blur':s.opacity=isIn?p:1-p;s.filter=`blur(${(isIn?(1-p):p)*22}px)`;break;
    case'doors':                                                /* the old picture opens like two doors onto the new one */
      s.zIndex=isIn?1:2;
      if(!isIn){const h=50*p;mask(`linear-gradient(90deg,#000 ${pc(50-h)},transparent ${pc(50-h)},transparent ${pc(50+h)},#000 ${pc(50+h)})`,'100% 100%')}break;
    case'window':if(isIn)clip(`inset(${pc(50*(1-p))} ${pc(50*(1-p))} ${pc(50*(1-p))} ${pc(50*(1-p))})`);break;   /* a window growing from the middle */
    case'grid':if(isIn){const r=pc(72*p);mask(`radial-gradient(circle at 50% 50%,#000 ${r},transparent ${r})`,'12.5% 12.5%')}break;   /* dots grow into the new picture */
    case'slice':if(isIn){const w=pc(100*p);mask(`linear-gradient(90deg,#000 ${w},transparent ${w})`,'12.5% 100%')}break;               /* vertical slices open */
    case'flip':persp('1400px');
      if(isIn){s.opacity=p<.5?0:1;s.transform=`rotateY(${p<.5?-90:-90*(1-(p-.5)*2)}deg)`}
      else{s.opacity=p>=.5?0:1;s.transform=`rotateY(${p>=.5?90:90*(p*2)}deg)`}break;
    case'flip3d':persp('1400px');
      if(isIn){s.opacity=p<.5?0:1;s.transform=`rotateX(${p<.5?90:90*(1-(p-.5)*2)}deg) scale(${.85+.15*p})`}
      else{s.opacity=p>=.5?0:1;s.transform=`rotateX(${p>=.5?-90:-90*(p*2)}deg) scale(${1-.15*p})`}break;
    case'warp':s.opacity=isIn?p:1-p;
      s.transform=isIn?`scale(${.5+.5*p})`:`scale(${1+2*p})`;
      s.filter=`blur(${(isIn?1-p:p)*14}px) brightness(${1+(isIn?1-p:p)*1.2})`;break;
    case'warpspeed':s.opacity=isIn?ez(p):1-ez(p);
      s.transform=isIn?`scale(${.2+.8*p})`:`scale(${1+5*p*p})`;
      s.filter=`blur(${(isIn?1-p:p)*26}px) brightness(${1+(isIn?1-p:p)*2.5}) saturate(${1+(isIn?1-p:p)*2})`;break;
    case'boom':{                                                /* flash, shake, cut: old picture blows out to white, new one settles from a punch-in */
      const k=Math.sin(p*Math.PI),sh=k*16,ox=Math.sin(p*90)*sh,oy=Math.cos(p*77)*sh;
      if(isIn){s.opacity=p<.5?0:1;s.transform=`translate(${r2(ox)}px,${r2(oy)}px) scale(${1+.25*(1-p)*2*(p<.5?0:1)})`;s.filter=`brightness(${1+7*Math.max(0,1-(p-.5)*2.4)})`}
      else{s.opacity=p>=.5?0:1;s.transform=`translate(${r2(ox)}px,${r2(oy)}px) scale(${1+.12*p*2})`;s.filter=`brightness(${1+7*Math.min(1,p*2.2)})`}break}
    case'satellite':                                            /* the new picture spirals in from the middle as the old one spins away */
      s.transformOrigin='50% 50%';
      if(isIn){s.transform=`rotate(${r2(-300*(1-p))}deg) scale(${r2(.05+.95*p)})`;clip(`circle(${pc(75*p+2)} at 50% 50%)`)}
      else s.transform=`rotate(${r2(120*p)}deg) scale(${r2(1-.35*p)})`;
      if(!isIn)s.opacity=1-p*p;break;
    case'drain':                                                /* the old picture swirls down a plughole */
      s.zIndex=isIn?1:2;
      if(!isIn){s.transformOrigin='50% 50%';s.transform=`rotate(${r2(540*p)}deg) scale(${r2(1-p)})`;clip(`circle(${pc(70.7*(1-p*.4))} at 50% 50%)`)}break;
    case'strobe':{const seg=Math.floor(p*12),on=p>.85?true:seg%2===1;s.opacity=isIn?(on?1:0):(on?0:1);
      s.filter=`brightness(${1+(seg%2?.8:0)})`;break}
    case'glass':s.opacity=isIn?p:1-p;
      s.transform=isIn?`translateX(${pc(6*(1-p))}) skewX(${r2(-6*(1-p))}deg)`:`translateX(${pc(-6*p)}) skewX(${r2(6*p)}deg)`;
      s.filter=`blur(${(isIn?1-p:p)*9}px) saturate(${1+(isIn?1-p:p)*1.1}) brightness(${1+(isIn?1-p:p)*.35})`;break;
    case'colorswap':s.opacity=isIn?p:1-p;
      s.filter=`hue-rotate(${r2(isIn?-180*(1-p):180*p)}deg) saturate(${1+Math.sin(p*Math.PI)*1.2})`;break;
    default:s.opacity=isIn?p:1-p;
  }
  if(!isIn&&p>=1)s.opacity=0;                                    /* the old video is gone at the end */
}

/* ------------------------------------------------------------------ sound effects
   Built with Web Audio (no files needed). Each one is timed to the length of the crossfade and sent through the app's effects volume. */
const SFX={};
function out(){const c=ac();const g=c.createGain();g.gain.value=1.3;g.connect(mg);return g}
function noise(c,d){const n=Math.max(1,c.sampleRate*d|0),b=c.createBuffer(1,n,c.sampleRate),a=b.getChannelData(0);for(let i=0;i<n;i++)a[i]=Math.random()*2-1;const s=c.createBufferSource();s.buffer=b;return s}
function bell(g,t,d,pk,fade){g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(pk,t+d*(fade||.5));g.gain.exponentialRampToValueAtTime(.0001,t+d)}
/* noise sweep (the classic whoosh) from f0 to f1 over d seconds */
function whoosh(c,o,t,d,f0,f1,pk,q){const n=noise(c,d+.1),f=c.createBiquadFilter(),g=c.createGain();f.type='bandpass';f.Q.value=q||1.4;
  f.frequency.setValueAtTime(f0,t);f.frequency.exponentialRampToValueAtTime(f1,t+d);bell(g,t,d,pk,.5);n.connect(f);f.connect(g);g.connect(o);n.start(t);n.stop(t+d+.1)}
function thump(c,o,t,pk,f0,len){const x=c.createOscillator(),g=c.createGain();x.frequency.setValueAtTime(f0||120,t);x.frequency.exponentialRampToValueAtTime(34,t+(len||.5));
  g.gain.setValueAtTime(pk,t);g.gain.exponentialRampToValueAtTime(.0001,t+(len||.5)+.1);x.connect(g);g.connect(o);x.start(t);x.stop(t+(len||.5)+.15)}
function tone(c,o,t,d,f0,f1,pk,type){const x=c.createOscillator(),g=c.createGain();x.type=type||'sine';x.frequency.setValueAtTime(f0,t);x.frequency.exponentialRampToValueAtTime(f1,t+d);
  bell(g,t,d,pk,.6);x.connect(g);g.connect(o);x.start(t);x.stop(t+d+.05)}
function click(c,o,t,pk,f){const n=noise(c,.05),h=c.createBiquadFilter(),g=c.createGain();h.type='highpass';h.frequency.value=f||3000;
  g.gain.setValueAtTime(pk,t);g.gain.exponentialRampToValueAtTime(.0001,t+.04);n.connect(h);h.connect(g);g.connect(o);n.start(t);n.stop(t+.05)}
function impact(c,o,t,pk){thump(c,o,t,pk,140,.8);const n=noise(c,.7),f=c.createBiquadFilter(),g=c.createGain();f.type='lowpass';f.frequency.setValueAtTime(5000,t);f.frequency.exponentialRampToValueAtTime(200,t+.6);
  g.gain.setValueAtTime(pk*.8,t);g.gain.exponentialRampToValueAtTime(.0001,t+.7);n.connect(f);f.connect(g);g.connect(o);n.start(t);n.stop(t+.7)}

SFX.whoosh=(c,o,t,d)=>{whoosh(c,o,t,d*.8,350,5000,.55);whoosh(c,o,t+d*.1,d*.7,900,2600,.18,.8)};
SFX.soft=(c,o,t,d)=>{whoosh(c,o,t,d,500,2200,.22,.7);tone(c,o,t,d,330,660,.05,'sine');tone(c,o,t,d,494,990,.035,'sine')};
SFX.swell=(c,o,t,d)=>{whoosh(c,o,t,d,300,4200,.3,2.2);tone(c,o,t,d,220,880,.06,'triangle')};
SFX.boom=(c,o,t,d)=>{                                           /* riser, then the hit exactly when the picture flashes (half way) */
  whoosh(c,o,t,d*.5,200,8000,.5,3);tone(c,o,t,d*.5,80,640,.09,'sawtooth');impact(c,o,t+d*.5,1);whoosh(c,o,t+d*.5,d*.5,3000,300,.2,.9)};
SFX.warp=(c,o,t,d)=>{tone(c,o,t,d,120,2400,.12,'sawtooth');whoosh(c,o,t,d,250,7000,.4,2.4);thump(c,o,t+d*.85,.5,90,.5)};
SFX.cube=(c,o,t,d)=>{whoosh(c,o,t,d*.85,280,3200,.45);thump(c,o,t+d*.8,.6,110,.4)};
SFX.flip=(c,o,t,d)=>{whoosh(c,o,t,d*.5,300,3000,.4);click(c,o,t+d*.5,.5,2500);whoosh(c,o,t+d*.5,d*.5,3000,400,.4)};
SFX.strobe=(c,o,t,d)=>{const n=12;for(let k=0;k<n;k++){click(c,o,t+d*k/n,.35,k%2?5000:2500);if(k%2)tone(c,o,t+d*k/n,.05,1400,900,.08,'square')};thump(c,o,t+d*.85,.5,100,.35)};
SFX.drain=(c,o,t,d)=>{const x=c.createOscillator(),l=c.createOscillator(),lg=c.createGain(),g=c.createGain();x.type='sine';x.frequency.setValueAtTime(900,t);x.frequency.exponentialRampToValueAtTime(70,t+d);
  l.frequency.value=9;lg.gain.value=60;l.connect(lg);lg.connect(x.frequency);bell(g,t,d,.2,.3);x.connect(g);g.connect(o);x.start(t);l.start(t);x.stop(t+d+.05);l.stop(t+d+.05);whoosh(c,o,t,d,2500,200,.3,1.6)};
SFX.grid=(c,o,t,d)=>{const n=10;for(let k=0;k<n;k++)tone(c,o,t+d*.85*k/n,.09,500+k*130,700+k*130,.1,'square');whoosh(c,o,t,d,400,4000,.2);thump(c,o,t+d*.9,.4,100,.3)};
SFX.glass=(c,o,t,d)=>{whoosh(c,o,t,d,600,6000,.25,3);[0,.12,.3].forEach((q,k)=>tone(c,o,t+d*(.35+q),.5,3200+k*500,2600+k*400,.05,'sine'))};
SFX.sparkle=(c,o,t,d)=>{whoosh(c,o,t,d,400,3500,.22,1.2);for(let k=0;k<8;k++)tone(c,o,t+d*k/9,.25,1500+k*260,1500+k*300,.04,'sine')};
const SFXMAP={fade:'soft',blur:'soft',push:'whoosh',cover:'whoosh',wipe:'whoosh',slice:'whoosh',split:'whoosh',doors:'cube',window:'swell',iris:'swell',
  zoom:'swell',cube:'cube',flip:'flip',flip3d:'flip',warp:'warp',warpspeed:'warp',boom:'boom',satellite:'warp',drain:'drain',strobe:'strobe',
  grid:'grid',glass:'glass',colorswap:'sparkle'};
function playSfx(name,d,delay){
  if(!sfxOn())return;
  try{const c=ac();if(!c||!mg)return;const o=out(),t=c.currentTime+(delay||0)+.02,k=SFXMAP[name]||'whoosh';
    (SFX[k]||SFX.whoosh)(c,o,t,Math.max(.5,Math.min(d,10)))}catch(e){}
}
window.vfxSfx=playSfx;
window.vfxKit=SFX;                                              /* mixer.js listens to these and picks one per mix */

/* ------------------------------------------------------------------ hooks used by app.js */
window.vfxStart=function(x){                                   /* the audio fade has just begun */
  document.body.classList.add('mixing');
  if(!x.vfx)x.vfx=pick();
  const delay=Math.max(0,(x.t0-Date.now())/1000);
  if(!x.sfxDone){x.sfxDone=1;playSfx(x.vfx,x.f,delay)}
};
window.vfxEnd=function(){reset()};
/* called by op(i,v) in app.js for every opacity update; returning true means "I handled it" */
window.vfxOp=function(i,v){
  let x=null;try{x=fd}catch(e){}
  if(!x||x.phase!=='fade'){reset();return false;}             /* not mixing: plain opacity, all styles cleared */
  if(!x.vfx)x.vfx=pick();
  if(x.vfx==='fade'){return false}
  const isIn=x.inn===i,p=Math.max(0,Math.min(1,isIn?v:1-v));
  apply(el(i),isIn,p,x.vfx);
  return true;
};
window.vfxList=NAMES;

/* ------------------------------------------------------------------ Settings */
try{
  const host=document.getElementById('shSet');
  if(host){
    const d=document.createElement('div');d.style.cssText='margin-top:12px;font-size:13px';
    d.innerHTML='<label>Video transition: <select id="vfxSel" style="margin-left:6px"><option value="auto">Auto (a different one each mix)</option>'+
      Object.keys(LABEL).map(n=>`<option value="${n}">${LABEL[n]}</option>`).join('')+'<option value="off">Off (plain fade)</option></select></label>'+
      '<label style="display:block;margin-top:8px"><input type="checkbox" id="vfxSfx"> Sound effect during every transition</label>'+
      '<button id="vfxTest" style="margin-top:8px">Test transition sound</button>';
    host.appendChild(d);
    const sel=d.querySelector('#vfxSel');sel.value=get();if(sel.value!==get())sel.value='auto';
    sel.onchange=()=>ls.set(KEY,sel.value);
    const cb=d.querySelector('#vfxSfx');cb.checked=sfxOn();cb.onchange=()=>ls.set(KEYS,cb.checked?'1':'0');
    d.querySelector('#vfxTest').onclick=()=>{const c=get(),n=NAMES.includes(c)||c==='fade'?c:NAMES[Math.random()*NAMES.length|0];const on=sfxOn();ls.set(KEYS,'1');playSfx(n,3,0);ls.set(KEYS,on?'1':'0')};
  }
}catch(e){}
})();
