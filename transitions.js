/* transitions.js: PowerPoint-style video transitions during the crossfade.
   One transition is used per mix and the next mix uses a different one. The audio crossfade is untouched; the picture follows the same timing.
   Choose in Settings: Auto (cycles through all 8), a single one, or Off (plain fade). */
(()=>{
'use strict';
const NAMES=['push','cover','wipe','zoom','iris','split','cube','blur'];
const LABEL={push:'Push',cover:'Slide over',wipe:'Wipe',zoom:'Zoom',iris:'Circle reveal',split:'Split open',cube:'Cube turn',blur:'Blur dissolve'};
const KEY='adjVfx';
const get=()=>{try{return localStorage.getItem(KEY)||'auto'}catch(e){return'auto'}};
let bag=[],last='';
function pick(){
  const c=get();
  if(c==='off')return'fade';
  if(NAMES.includes(c))return c;
  if(!bag.length){bag=[...NAMES].sort(()=>Math.random()-.5);if(bag[bag.length-1]===last)bag.reverse()}   /* every one gets used before any repeats */
  return last=bag.pop();
}
const el=i=>document.getElementById(i?'dB':'dA');
const wrap=()=>document.querySelector('.vwrap');
function clear(e){const s=e.style;s.transform=s.clipPath=s.webkitClipPath=s.filter=s.zIndex=s.transformOrigin=s.willChange='';}
function reset(){clear(el(0));clear(el(1));const w=wrap();if(w)w.style.perspective=''}
const pc=n=>(Math.round(n*100)/100)+'%';
function apply(e,isIn,p,name){
  const s=e.style,q=isIn?p:1-p;                                  /* q = how much of this deck is "arrived" (in) or "gone" (out) */
  s.opacity=1;s.willChange='transform,opacity';s.zIndex=isIn?2:1;
  const clip=v=>{s.clipPath=s.webkitClipPath=v};
  switch(name){
    case'push':s.transform=isIn?`translateX(${pc(100*(1-p))})`:`translateX(${pc(-100*p)})`;break;
    case'cover':s.transform=isIn?`translateX(${pc(100*(1-p))})`:`translateX(${pc(-22*p)})`;break;
    case'wipe':if(isIn)clip(`inset(0 ${pc(100*(1-p))} 0 0)`);break;
    case'zoom':s.transform=isIn?`scale(${.6+.4*p})`:`scale(${1+.8*p})`;s.opacity=isIn?p:1-p;break;
    case'iris':if(isIn)clip(`circle(${pc(75*p)} at 50% 50%)`);break;
    case'split':if(isIn)clip(`inset(0 ${pc(50*(1-p))} 0 ${pc(50*(1-p))})`);break;
    case'cube':{const w=wrap();if(w)w.style.perspective='1200px';
      if(isIn){s.transformOrigin='0% 50%';s.transform=`translateX(${pc(100*(1-p))}) rotateY(${90*(1-p)}deg)`}
      else{s.transformOrigin='100% 50%';s.transform=`translateX(${pc(-100*p)}) rotateY(${-90*p}deg)`}break}
    case'blur':s.opacity=isIn?p:1-p;s.filter=`blur(${(isIn?(1-p):p)*22}px)`;break;
    default:s.opacity=isIn?p:1-p;
  }
  if(!isIn&&p>=1)s.opacity=0;                                    /* the old video is gone at the end */
}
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

/* Settings: choose the transition */
try{
  const host=document.getElementById('shSet');
  if(host){
    const d=document.createElement('div');d.style.cssText='margin-top:12px;font-size:13px';
    d.innerHTML='<label>Video transition: <select id="vfxSel" style="margin-left:6px"><option value="auto">Auto (a different one each mix)</option>'+
      NAMES.map(n=>`<option value="${n}">${LABEL[n]}</option>`).join('')+'<option value="off">Off (plain fade)</option></select></label>';
    host.appendChild(d);
    const sel=d.querySelector('select');sel.value=get();
    sel.onchange=()=>{try{localStorage.setItem(KEY,sel.value)}catch(e){}};
  }
}catch(e){}
})();
