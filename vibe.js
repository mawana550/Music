/* vibe.js: gestures, beat-reactive background and taste learning.
   Loads after app.js and uses its globals (queue, idx, love, mixNow, togglePause, showHome...). app.js is not modified. */
(()=>{
'use strict';
const RM=matchMedia('(prefers-reduced-motion:reduce)').matches;
/* light mode for phones and weak devices: no canvas, no blur layers, no animation. Add ?lite=1 or ?full=1 to the address to force either. */
const QS=new URLSearchParams(location.search);
const LITE=QS.get('full')?false:!!(QS.get('lite')||matchMedia('(pointer:coarse)').matches||innerWidth<=900||(navigator.deviceMemory&&navigator.deviceMemory<=2));
if(LITE)document.body.classList.add('lite');
const J=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(e){return d}};
const buzz=n=>{try{navigator.vibrate&&navigator.vibrate(n)}catch(e){}};
const blank=()=>({tr:{},ar:{},sw:0,sb:0,sz:0,se:0,love:0,skip:0});
let T=Object.assign(blank(),J('adj_taste',{}));   /* same key and shape as studio.html, so both modes share one taste profile */
const saveT=()=>{try{localStorage.setItem('adj_taste',JSON.stringify(T))}catch(e){}};
const art=t=>{try{const n=names(t);return(n.art||t.ch||'').slice(0,40)}catch(e){return(t&&t.ch)||''}};
const tby=id=>queue.find(q=>q.id===id);

/* ---------- taste: loves, quick skips and full listens all teach the DJ ---------- */
function learn(t,d){
  if(!t||!d)return;
  const a=art(t),k='yt'+t.id;
  T.tr[k]=(T.tr[k]||0)+d;if(a)T.ar[a]=(T.ar[a]||0)+d;
  if(d>=3)T.love++;if(d<0)T.skip++;saveT();
  try{const h=J('adjHist',{});if(a){h[a]=Math.max(1,(h[a]||0)+(d>0?Math.ceil(d):-1));localStorage.setItem('adjHist',JSON.stringify(h))}}catch(e){}  /* feeds the app's own "mix of my favorites" */
}
/* every song change: judge how much of the outgoing song you actually listened to */
const _onTrack=window.onTrack;
window.onTrack=function(){
  try{
    if(fading&&running){
      const id=deckVid[active],p=P[active],d=p.getDuration(),c=p.getCurrentTime(),s=st[active]||0,L=limitFor(d,s,active);
      learn(tby(id)||{id,title:'',ch:''},(c-s)/Math.max(1,L-s)<.4?-1:.5);
    }
  }catch(e){}
  return _onTrack.apply(this,arguments);
};
/* searches: songs you keep skipping stop coming back, favorites move up the queue (your own playlists are never reordered) */
let inSearch=false;
const _pq=window.playQs;
window.playQs=async function(){inSearch=true;try{return await _pq.apply(this,arguments)}finally{inSearch=false}};
const _sq=window.setQueue;
window.setQueue=function(items){
  if(inSearch){const ok=items.filter(t=>(T.tr['yt'+t.id]||0)>-2);if(ok.length)items=ok}
  const r=_sq.call(this,items);
  try{if(inSearch&&queue.length>2){
    const sc=t=>(T.ar[art(t)]||0)+(T.tr['yt'+t.id]||0)*.5+Math.random()*1.5;
    queue=[queue[0],...queue.slice(1).sort((a,b)=>sc(b)-sc(a))];pre=null;
  }}catch(e){}
  return r;
};
document.getElementById('bLove').addEventListener('click',()=>{
  const t=queue[idx];if(!t)return;
  learn(t,loved[t.id]?3:-3);if(loved[t.id]){burst();buzz(18)}
});

/* ---------- taste sheet ---------- */
const sh=document.createElement('div');sh.className='glass sheet';sh.id='vTaste';
sh.innerHTML='<div class="vbig" id="vconf">0%</div><p class="vsm" id="vconfT"></p><h3>What you love</h3><div id="vtb"></div><div class="row"><button class="pri" id="vfav">Play a mix of my favorites</button><a class="vlink" href="studio.html">Studio: your own files</a><button id="vreset">Reset</button></div>';
document.body.appendChild(sh);
const topArtists=n=>Object.entries(T.ar).filter(e=>e[1]>0).sort((a,b)=>b[1]-a[1]).slice(0,n);
function tasteUI(){
  const all=Object.values(T.ar).filter(v=>v>0).reduce((s,v)=>s+v,0),conf=Math.min(100,Math.round(all*7)),top=topArtists(5),mx=top.length?top[0][1]:1;
  document.getElementById('vconf').textContent=conf+'%';
  document.getElementById('vconfT').textContent=conf<15?'Swipe right on songs you love and left on ones you skip. Your DJ learns from both, and from what you let play.':`Your DJ knows you ${conf}%. ${T.love} loved, ${T.skip} skipped.`;
  document.getElementById('vtb').innerHTML=top.length?top.map(([n,v])=>`<div class="vtb"><span>${esc(n)}</span><i><b data-w="${Math.round(v/mx*100)}"></b></i></div>`).join(''):'<p class="vsm">Nothing yet. Your favorites will show up here.</p>';
  requestAnimationFrame(()=>requestAnimationFrame(()=>document.querySelectorAll('#vtb b').forEach(b=>b.style.width=b.dataset.w+'%')));
  document.getElementById('vfav').style.display=top.length?'':'none';
}
const openTaste=()=>{tasteUI();openSheet('vTaste')};
document.getElementById('vfav').onclick=()=>{const q=topArtists(3).map(e=>e[0]+' songs');openSheet(null);playQs(q)};
document.getElementById('vreset').onclick=()=>{if(!confirm('Forget everything your DJ has learned about you?'))return;T=blank();saveT();tasteUI();say('Taste reset')};

/* ---------- gestures: the cover follows your finger and springs back ---------- */
const box=document.getElementById('box'),inner=box.querySelector('.inner');
const mkEl=(tag,id,cls,txt)=>{const e=document.createElement(tag);if(id)e.id=id;if(cls)e.className=cls;if(txt)e.textContent=txt;box.appendChild(e);return e};
const cL=mkEl('div','vcL','vcue','Mix next'),cR=mkEl('div','vcR','vcue','Love'),chip=mkEl('button','vYou','vchip','Your taste');
chip.onclick=openTaste;
const dots=document.createElement('button');dots.id='vMore';dots.className='ib';dots.title='More controls';dots.innerHTML='<svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg>';
dots.onclick=()=>document.body.classList.toggle('more');document.getElementById('tools').appendChild(dots);
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
function loveNow(){
  const t=queue[idx];if(!t||!running)return say('Start some music first');
  if(!loved[t.id])document.getElementById('bLove').click();else{burst();buzz(12);say('Already loved',[],1400)}
}
let g=null,lastTap=0;
box.addEventListener('pointerdown',e=>{
  if(e.target.closest('button,.bar,#fsctl,#toast,input,a'))return;
  g={x:e.clientX,y:e.clientY,dx:0,dy:0,t:Date.now(),id:e.pointerId};
},{passive:true});
box.addEventListener('pointermove',e=>{
  if(!g)return;g.dx=e.clientX-g.x;g.dy=e.clientY-g.y;
  if(!g.lock&&Math.hypot(g.dx,g.dy)>12)g.lock=Math.abs(g.dx)>Math.abs(g.dy)?'h':'v';
  if(g.lock==='h'){
    try{box.setPointerCapture(g.id)}catch(_){}
    if(!RM){inner.style.transition='none';inner.style.transform=`translateX(${g.dx*.35}px) rotate(${g.dx/70}deg)`}
    cR.style.opacity=clamp(g.dx/110,0,1);cL.style.opacity=clamp(-g.dx/110,0,1);
  }
});
const end=()=>{inner.style.transition='';inner.style.transform='';cR.style.opacity=cL.style.opacity=0};
box.addEventListener('pointerup',()=>{
  if(!g)return;const{dx,dy,t}=g;g=null;end();
  if(Math.abs(dx)>90&&Math.abs(dx)>Math.abs(dy)){dx>0?loveNow():(buzz(10),running&&document.getElementById('skip').click())}
  else if(dy<-70)openTaste();
  else if(dy>70)showHome();
  else if(Math.abs(dx)<10&&Math.abs(dy)<10&&Date.now()-t<350){
    if(Date.now()-lastTap<320){lastTap=0;loveNow()}
    else{lastTap=Date.now();setTimeout(()=>{if(lastTap&&Date.now()-lastTap>=300){lastTap=0;togglePause()}},330)}
  }
});
box.addEventListener('pointercancel',()=>{g=null;end()});
/* desktop: the cover tilts toward the pointer */
if(!RM)box.addEventListener('pointermove',e=>{
  if(g||e.pointerType==='touch')return;const r=box.getBoundingClientRect(),x=(e.clientX-r.left)/r.width-.5,y=(e.clientY-r.top)/r.height-.5;
  inner.style.transform=`perspective(900px) rotateY(${x*5}deg) rotateX(${-y*5}deg)`;
});
box.addEventListener('pointerleave',()=>{if(!g)inner.style.transform=''});
if(!J('vibeHint',0)){
  const h=mkEl('div','vhint','','Swipe the cover: right to love, left to mix next, up for your taste, down for the start menu');
  const hide=()=>{h.style.opacity=0;try{localStorage.setItem('vibeHint','1')}catch(e){}};
  setTimeout(hide,9000);box.addEventListener('pointerup',hide,{once:true});
}

/* ---------- living background ----------
   YouTube does not let a page read its audio, so the pulse is a steady tempo tied to each song, not true audio analysis.
   (studio.html plays your own audio and reacts to the real signal.) */
const cv=document.createElement('canvas');cv.id='vibe';document.body.insertBefore(cv,document.getElementById('amb').nextSibling);
const x=cv.getContext('2d');let W,Hh,H=12,tgH=12,beat=0,lastB=-1,rings=[],ps=[],fc=0;
const size=()=>{if(LITE)return;const d=Math.min(devicePixelRatio||1,2);W=innerWidth;Hh=innerHeight;cv.width=W*d;cv.height=Hh*d;x.setTransform(d,0,0,d,0,0)};
addEventListener('resize',size);size();
const bpmOf=id=>{let h=0;for(const c of id)h=(h*31+c.charCodeAt(0))>>>0;return 90+h%46};
function burst(){
  if(RM||LITE)return;const r=box.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2;
  for(let i=0;i<40;i++){const a=Math.random()*6.28,s=2+Math.random()*7;ps.push({x:cx,y:cy,vx:Math.cos(a)*s,vy:Math.sin(a)*s-2,l:1,r:2+Math.random()*4})}
}
function frame(now){
  requestAnimationFrame(frame);fc++;
  const off=document.body.dataset.lights==='0',play=running&&!paused;
  if(fc%8===0){const v=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--h'));if(!isNaN(v))tgH=v}
  H+=(((tgH-H+540)%360)-180)*.04;
  const t=queue[idx],ph=now/1000*(t?bpmOf(t.id):100)/60,k=play?Math.pow(1-(ph%1),3):0;
  beat+=(k-beat)*.35;box.style.setProperty('--beat',beat.toFixed(2));
  const bi=Math.floor(ph);if(play&&bi!==lastB){lastB=bi;}
  x.clearRect(0,0,W,Hh);if(off)return;
  const r=box.getBoundingClientRect(),cx=r.left+r.width/2,cy=r.top+r.height/2,s=Math.max(r.width,r.height),e=play?1:.35;
  x.globalCompositeOperation='lighter';
  for(let i=0;i<3;i++){
    const a=now/9000+i*2.1,gx=W*(.5+.38*Math.sin(a)),gy=Hh*(.5+.3*Math.cos(a*1.3)),rr=Math.max(W,Hh)*(.35+beat*.06),g=x.createRadialGradient(gx,gy,0,gx,gy,rr);
    g.addColorStop(0,`hsl(${H+i*55} 90% 50% / ${.16*e+beat*.07})`);g.addColorStop(1,'hsl(0 0% 0% / 0)');x.fillStyle=g;x.fillRect(0,0,W,Hh);
  }
  for(let i=ps.length-1;i>=0;i--){const p=ps[i];p.x+=p.vx;p.y+=p.vy;p.vy+=.18;p.l-=.018;if(p.l<=0){ps.splice(i,1);continue}
    x.fillStyle=`hsl(${H+i*7} 95% 70% / ${p.l})`;x.beginPath();x.arc(p.x,p.y,p.r*p.l,0,6.2832);x.fill()}
  x.globalCompositeOperation='source-over';
}
if(LITE)cv.remove();else requestAnimationFrame(frame);
})();
