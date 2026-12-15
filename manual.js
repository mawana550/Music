/* manual.js: Manual DJ mode. Loads after app.js and brain.js and uses their globals (queue, myList, pads, firePad, search, learned, thumb, esc, fmt, LS, running, paused, togglePause, openSheet).
   It runs on its OWN two YouTube players, so it never interferes with the Auto DJ decks.
   - two decks side by side with the video playing inside each disc (tap the picture to play / pause)
   - tempo fader per deck, crossfader, CUE / PLAY / SYNC under each deck
   - middle column: AUTO mix, FX (your sound-effect pads), master volume
   - REC: turn it on, do some crossfades by hand, turn it off, and Auto DJ crossfades at your speed from then on */
(()=>{
'use strict';
const root=$('manualDJ');if(!root)return;
const NM=['A','B'],COL=['#f97d1c','#07a8e8'],MAXT=16,AUTO_OPTS=[2,4,8,12,16,24],FADE_KEY='adjManualFade';
const svg=d=>`<svg viewBox="0 0 24 24">${d}</svg>`;
const ICO={
  plus:svg('<path d="M12 5v14M5 12h14"/>'),
  back:svg('<path d="M15 5l-7 7 7 7"/>'),
  auto:svg('<path d="M20 11a8 8 0 0 0-14.7-3.5M4 4v4.5h4.5M4 13a8 8 0 0 0 14.7 3.5M20 20v-4.5h-4.5"/>'),
  play:svg('<path d="M7 4.5v15l13-7.5z" fill="currentColor" stroke="none"/>'),
  pause:svg('<path d="M6.5 4.5h4v15h-4zM13.5 4.5h4v15h-4z" fill="currentColor" stroke="none"/>'),
  round:svg('<circle cx="12" cy="12" r="8"/>'),
  square:svg('<rect x="3" y="6" width="18" height="12" rx="2.5"/>'),
  bars:svg('<path d="M4 10v4M8 6v12M12 3v18M16 7v10M20 10v4"/>'),
  x:svg('<path d="M6 6l12 12M18 6L6 18"/>')
};

/* ---------------------------------------------------------------- markup */
const deckHTML=i=>`
<section class="m-deck" id="mDeck${NM[i]}" style="--c:${COL[i]}">
  <div class="m-stack">
    <div class="m-platter">
      <div class="m-rim"></div>
      <div class="m-screen">
        <img class="m-poster" alt="">
        <div class="m-vid"><div id="mv${NM[i]}"></div></div>
        <div class="m-dim"></div>
        <button class="m-tap" aria-label="Play or pause deck ${NM[i]}"></button>
        <div class="m-bigplay">${ICO.play}</div>
      </div>
    </div>
    <div class="m-scrub"><span class="m-tc">0:00</span><div class="m-bar"><i></i><b></b></div><span class="m-td">-0:00</span></div>
  </div>
</section>`;
const tempoHTML=i=>`<div class="m-tempo m-sl vert" role="slider" tabindex="0" aria-label="Tempo, deck ${NM[i]}" aria-valuemin="-${MAXT}" aria-valuemax="${MAXT}" aria-valuenow="0"><div class="rail"></div><div class="thumb"><output>0.0 %</output></div></div>`;
const btnsHTML=(i,order)=>`<div class="m-btns" style="--c:${COL[i]}">${order.map(k=>k==='cue'?`<button class="cue" data-k="cue" data-i="${i}">CUE</button>`:k==='play'?`<button class="play" data-k="play" data-i="${i}" aria-label="Play or pause deck ${NM[i]}">${ICO.play}</button>`:`<button data-k="sync" data-i="${i}">SYNC</button>`).join('')}</div>`;

root.setAttribute('aria-hidden','true');
root.innerHTML=`
<div class="m-rotate">Turn your phone sideways for the full DJ view</div>
<header class="m-top">
  <button class="m-plus" id="mAddA" style="--c:${COL[0]}" aria-label="Load a song on deck A">${ICO.plus}</button>
  <div class="m-name" id="mNameA" style="--c:${COL[0]}">DECK A: tap + to load a song</div>
  <button class="m-rec" id="mRec" aria-pressed="false" title="Teach the Auto DJ your crossfade speed"><span class="ic">${ICO.bars}</span><span class="lab"><i class="dot"></i><span id="mRecT">REC</span></span></button>
  <div class="m-name" id="mNameB" style="--c:${COL[1]}">DECK B: tap + to load a song</div>
  <button class="m-plus" id="mAddB" style="--c:${COL[1]}" aria-label="Load a song on deck B">${ICO.plus}</button>
</header>
<main class="m-body">
  <div class="m-edge el"><button class="m-round" id="mBack" title="Back to Auto DJ" aria-label="Back to Auto DJ">${ICO.back}</button>${tempoHTML(0)}<small>TEMPO</small></div>
  ${deckHTML(0)}
  <div class="m-mid">
    <div class="m-mrow">
      <button class="m-round" id="mAuto" title="Auto mix: crossfade to the other deck" aria-label="Auto mix">${ICO.auto}</button>
      <button class="m-round m-fxb" id="mFx" title="Effects" aria-pressed="false">FX</button>
    </div>
    <button class="m-chip" id="mAutoS" title="How long the AUTO crossfade takes. Tap to change.">8s</button>
    <div class="m-midbody">
      <div class="m-vol m-sl vert" id="mVol" role="slider" tabindex="0" aria-label="Master volume" aria-valuemin="0" aria-valuemax="100"><div class="rail"><i class="fill"></i></div><div class="thumb"></div></div>
      <div class="m-fxgrid" id="mFxGrid"></div>
    </div>
  </div>
  ${deckHTML(1)}
  <div class="m-edge er"><button class="m-round" id="mShape" title="Video shape: round or wide" aria-label="Video shape"></button>${tempoHTML(1)}<small>TEMPO</small></div>
</main>
<footer class="m-bottom">
  ${btnsHTML(0,['cue','play','sync'])}
  <div class="m-xf m-sl" id="mXf" role="slider" tabindex="0" aria-label="Crossfader" aria-valuemin="0" aria-valuemax="100"><div class="rail"></div><div class="thumb"></div></div>
  ${btnsHTML(1,['sync','cue','play'])}
</footer>
<div class="m-picker" id="mPicker"><div class="m-pk">
  <div class="m-pk-h"><span id="mPkT">Load a song</span><button id="mPkX" aria-label="Close">${ICO.x}</button></div>
  <div class="m-pk-s"><input id="mPkQ" type="search" placeholder="Search a song or artist" autocomplete="off" enterkeyhint="search"><button id="mPkGo">Search</button></div>
  <div class="m-pk-l" id="mPkL"></div>
</div></div>
<div id="mToast" role="status"></div>`;

const $$=s=>root.querySelector(s);
const deckEl=[$('mDeckA'),$('mDeckB')];
const posterEl=deckEl.map(e=>e.querySelector('.m-poster'));
const barEl=deckEl.map(e=>e.querySelector('.m-bar'));
const tcEl=deckEl.map(e=>e.querySelector('.m-tc')),tdEl=deckEl.map(e=>e.querySelector('.m-td'));
const playBtn=[...root.querySelectorAll('.m-btns .play')].sort((a,b)=>a.dataset.i-b.dataset.i);
const cueBtn=[...root.querySelectorAll('.m-btns .cue')].sort((a,b)=>a.dataset.i-b.dataset.i);

/* ---------------------------------------------------------------- state */
const D=[0,1].map(i=>({i,p:null,ready:false,pend:null,track:null,cue:0,tempo:0,state:-1,shown:false,snapWarned:false}));
let xf=.5,master=1,autoSecs=(+LS.get(FADE_KEY,0)>1?+LS.get(FADE_KEY,0):8),autoRaf=0,toastT=0,pkDeck=0,shape=LS.get('adjManualShape','round'),tickT=0;
const rec={on:false,times:[],sw:null,lastEnd:null};
const rateOf=d=>1+d.tempo/100;
const gain=i=>{const a=xf*Math.PI/2;return(i===0?Math.cos(a):Math.sin(a))*master};   /* equal-power crossfade */

function toast(msg,ms=2300){const t=$('mToast');t.textContent=msg;t.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('show'),ms)}

/* ---------------------------------------------------------------- custom sliders (work the same on every phone and browser) */
function mkSlider(el,o){
  const th=el.querySelector('.thumb'),out=el.querySelector('output');let v=o.val,drag=false,lastTap=0;
  const clampV=x=>Math.max(o.min,Math.min(o.max,x));
  const draw=()=>{el.style.setProperty('--p',(v-o.min)/(o.max-o.min));if(out)out.textContent=o.fmt(v);el.setAttribute('aria-valuenow',o.aria?o.aria(v):v)};
  const apply=(nv,user)=>{
    nv=clampV(o.step?Math.round(nv/o.step)*o.step:nv);
    if(o.snap!=null&&Math.abs(nv-o.snap)<=o.snapW)nv=o.snap;
    if(o.ends&&nv<=o.ends)nv=o.min;if(o.ends&&nv>=o.max-o.ends)nv=o.max;
    v=nv;draw();if(user&&o.onInput)o.onInput(v);
  };
  const at=e=>{
    const r=el.getBoundingClientRect(),ts=o.vert?th.offsetHeight:th.offsetWidth;
    let f=o.vert?1-(e.clientY-r.top-ts/2)/Math.max(1,r.height-ts):(e.clientX-r.left-ts/2)/Math.max(1,r.width-ts);
    return o.min+Math.max(0,Math.min(1,f))*(o.max-o.min);
  };
  el.addEventListener('pointerdown',e=>{
    drag=true;try{el.setPointerCapture(e.pointerId)}catch(_){}
    const n=performance.now();if(o.reset!=null&&n-lastTap<320){apply(o.reset,true);lastTap=0;drag=false;return}lastTap=n;
    if(o.onStart)o.onStart();apply(at(e),true);
  });
  el.addEventListener('pointermove',e=>{if(drag)apply(at(e),true)});
  const up=()=>{drag=false};el.addEventListener('pointerup',up);el.addEventListener('pointercancel',up);
  el.addEventListener('keydown',e=>{
    const st=o.key||(o.max-o.min)/20;let d=0;
    if(e.key==='ArrowRight'||e.key==='ArrowUp')d=st;else if(e.key==='ArrowLeft'||e.key==='ArrowDown')d=-st;else if(e.key==='Home'&&o.reset!=null){apply(o.reset,true);e.preventDefault();return}else return;
    e.preventDefault();if(o.onStart)o.onStart();apply(v+d,true);
  });
  draw();
  return{get:()=>v,set:nv=>apply(nv,false)};
}
const tempoFmt=v=>(v>0?'+':'')+v.toFixed(1)+' %';
const tempoSl=[0,1].map(i=>mkSlider(root.querySelectorAll('.m-tempo')[i],{min:-MAXT,max:MAXT,val:0,step:.1,vert:true,reset:0,snap:0,snapW:.25,fmt:tempoFmt,key:.1,onInput:v=>setTempo(i,v)}));
const volSl=mkSlider($('mVol'),{min:0,max:1,val:1,vert:true,fmt:v=>'',aria:v=>Math.round(v*100),key:.05,onInput:v=>{master=v;applyVol()}});
const xfSl=mkSlider($('mXf'),{min:0,max:1,val:.5,fmt:v=>'',aria:v=>Math.round(v*100),key:.05,ends:.015,onStart:()=>cancelAuto(),onInput:v=>{xf=v;applyVol();sweep(v)}});

/* ---------------------------------------------------------------- YouTube players */
let waitYT=0;
/* data saver: YouTube picks the picture quality from the size of its frame, so on low data the frame is a small 480x270 and scaled up to fill the disc */
function lowQ(d){
  try{
    const f=d.p&&d.p.getIframe&&d.p.getIframe();if(!f)return;
    const low=typeof lowData==='function'&&lowData(),s=f.style;
    if(!low){['width','height','left','top','transform','transform-origin'].forEach(k=>s.removeProperty(k));return}
    const b=f.parentElement.getBoundingClientRect(),sq=$('manualDJ').classList.contains('sq');
    const k=sq?Math.max(b.width/480,b.height/270):b.height/270;
    s.setProperty('width','480px','important');s.setProperty('height','270px','important');
    s.setProperty('left','50%','important');s.setProperty('top','50%','important');s.setProperty('transform-origin','50% 50%','important');
    s.setProperty('transform','translate(-50%,-50%) scale('+(k||1)+')','important');
    d.p.setPlaybackQuality('medium');
  }catch(e){}
}
addEventListener('resize',()=>D.forEach(lowQ));
function ensurePlayers(){
  if(D[0].p||D[1].p)return;
  if(!(window.YT&&YT.Player)){
    if(!waitYT){toast('Loading the video players…',3000);waitYT=setInterval(()=>{if(window.YT&&YT.Player){clearInterval(waitYT);waitYT=0;ensurePlayers()}},300)}
    return;
  }
  D.forEach(d=>{
    d.p=new YT.Player('mv'+NM[d.i],{width:'100%',height:'100%',
      playerVars:{playsinline:1,controls:0,rel:0,disablekb:1,iv_load_policy:3,fs:0,modestbranding:1},
      events:{
        onReady:()=>{d.ready=true;applyVol();if(d.pend){const t=d.pend;d.pend=null;loadTrack(d.i,t)}},
        onStateChange:e=>{
          d.state=e.data;
          if(e.data===1||e.data===3||e.data===5)lowQ(d);
          if(e.data===1){d.shown=true;applyRate(d)}
          if(e.data===0)d.shown=false;
          ui(d);
        },
        onError:()=>{toast('Deck '+NM[d.i]+': that video cannot be played here. Try another one.',3500);d.state=-1;ui(d)}
      }});
  });
}
function applyVol(){
  D.forEach(d=>{
    const g=gain(d.i);
    if(d.ready)try{d.p.setVolume(Math.round(g*100))}catch(e){}
    deckEl[d.i].style.setProperty('--g',Math.min(1,.25+g*1.15).toFixed(3));
  });
}
function applyRate(d){
  if(!d.ready)return;const want=rateOf(d);
  try{
    d.p.setPlaybackRate(want);
    setTimeout(()=>{try{const got=d.p.getPlaybackRate();
      if(Math.abs(got-want)>.03){                      /* some YouTube videos only allow fixed speeds */
        if(!d.snapWarned){d.snapWarned=true;toast('YouTube only allows set speeds on this video ('+got+'x).',3500)}
        d.tempo=Math.round((got-1)*1000)/10;tempoSl[d.i].set(d.tempo);ui(d);
      }}catch(e){}},350);
  }catch(e){}
}
function setTempo(i,v){const d=D[i];d.tempo=Math.max(-MAXT,Math.min(MAXT,Math.round(v*10)/10));if(tempoSl[i].get()!==d.tempo)tempoSl[i].set(d.tempo);applyRate(d);ui(d)}

/* ---------------------------------------------------------------- deck UI */
function ui(d){
  const el=deckEl[d.i],playing=d.state===1;
  el.classList.toggle('playing',playing);el.classList.toggle('vid',d.shown);el.classList.toggle('has',!!d.track);
  el.style.setProperty('--spin',(2.4/rateOf(d)).toFixed(2)+'s');
  playBtn[d.i].innerHTML=playing?ICO.pause:ICO.play;playBtn[d.i].classList.toggle('on',playing);
}
function pos(d){try{return d.p.getCurrentTime()||0}catch(e){return 0}}
function loadTrack(i,t){
  const d=D[i];d.track=t;d.shown=false;d.state=-1;
  d.cue=(typeof learned!=='undefined'&&learned[t.id]!=null)?learned[t.id]:0;
  posterEl[i].src='https://i.ytimg.com/vi/'+t.id+'/mqdefault.jpg';
  const nm=$('mName'+NM[i]);nm.textContent='DECK '+NM[i]+': '+t.title;nm.classList.add('has');nm.title=t.title;
  tempoSl[i].set(0);d.tempo=0;d.snapWarned=false;
  if(!d.ready){d.pend=t;ensurePlayers();ui(d);return}
  try{d.p.cueVideoById({videoId:t.id,startSeconds:d.cue});d.p.setVolume(Math.round(gain(i)*100))}catch(e){}
  ui(d);
}
function toggle(i){
  const d=D[i];
  if(!d.track)return toast('Load a song on deck '+NM[i]+' first: tap the + at the top');
  if(!d.ready)return toast('Player is still loading…');
  try{d.state===1?d.p.pauseVideo():d.p.playVideo()}catch(e){}
}
function cue(i){
  const d=D[i];if(!d.track||!d.ready)return toast('Load a song on deck '+NM[i]+' first');
  const c=pos(d);
  if(d.state===1){try{d.p.pauseVideo();d.p.seekTo(d.cue,true)}catch(e){}}                     /* playing: back to the cue point */
  else if(Math.abs(c-d.cue)<.4)toast('Cue point is here ('+fmt(d.cue)+'). Drag the bar, then tap CUE to set a new one.',3200);
  else{d.cue=c;toast('Deck '+NM[i]+' cue point set at '+fmt(c))}                              /* paused somewhere else: set the cue point */
}
function syncDeck(i){
  const a=D[i],b=D[1-i];
  if(!a.track||!b.track)return toast('Load a song on both decks first');
  const est=t=>{try{return window.bpmEst?bpmEst(t):100}catch(e){return 100}};
  const target=est(b.track)*(1+b.tempo/100);let best=null;
  [.5,1,2].forEach(m=>{const r=target*m/est(a.track);if(best==null||Math.abs(r-1)<Math.abs(best-1))best=r});
  let pct=(best-1)*100;const clipped=Math.abs(pct)>MAXT;pct=Math.max(-MAXT,Math.min(MAXT,pct));
  setTempo(i,pct);
  toast(clipped?'These two songs are too far apart in speed to match fully.':'Deck '+NM[i]+' matched to deck '+NM[1-i]+' (about '+Math.round(target)+' BPM, estimated from the song style)',3600);
}

/* scrub bars */
barEl.forEach((bar,i)=>{
  let drag=false,f=0;const d=D[i];
  const frac=e=>{const r=bar.getBoundingClientRect();return Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))};
  const show=()=>{bar.style.setProperty('--p',f);let du=0;try{du=d.p.getDuration()||0}catch(e){}tcEl[i].textContent=fmt(f*du);tdEl[i].textContent='-'+fmt((1-f)*du)};
  bar.addEventListener('pointerdown',e=>{if(!d.track||!d.ready)return;drag=true;d.dragging=true;try{bar.setPointerCapture(e.pointerId)}catch(_){}f=frac(e);show()});
  bar.addEventListener('pointermove',e=>{if(drag){f=frac(e);show()}});
  const end=e=>{if(!drag)return;drag=false;d.dragging=false;try{const du=d.p.getDuration()||0;d.p.seekTo(f*du,true)}catch(_){}};
  bar.addEventListener('pointerup',end);bar.addEventListener('pointercancel',()=>{drag=false;d.dragging=false});
});
function tick(){
  D.forEach(d=>{
    if(!d.ready||!d.track)return;
    try{const s=d.p.getPlayerState();if(s!==d.state&&s!==3){d.state=s;if(s===1)d.shown=true;ui(d)}}catch(e){}
    if(d.dragging)return;
    let c=0,du=0;try{c=d.p.getCurrentTime()||0;du=d.p.getDuration()||0}catch(e){}
    barEl[d.i].style.setProperty('--p',du?Math.min(1,c/du):0);tcEl[d.i].textContent=fmt(c);tdEl[d.i].textContent='-'+fmt(Math.max(0,du-c));
    cueBtn[d.i].classList.toggle('on',d.state!==1&&Math.abs(c-d.cue)<.4);
  });
}

/* ---------------------------------------------------------------- crossfader, auto mix, learning */
function cancelAuto(){if(autoRaf){cancelAnimationFrame(autoRaf);autoRaf=0}$('mAuto').classList.remove('on')}
function autoMix(){
  const to=xf<.5?1:0,from=xf,dst=D[to],src=D[1-to];
  if(!dst.track)return toast('Load a song on deck '+NM[to]+' first');
  cancelAuto();
  if(dst.state!==1)toggle(to);                                    /* bring the other deck in */
  const T=autoSecs*1000*Math.max(.15,Math.abs(to-from)),t0=performance.now();
  $('mAuto').classList.add('on');
  const step=now=>{
    const t=Math.min(1,(now-t0)/T),e=t*t*(3-2*t);
    xf=from+(to-from)*e;xfSl.set(xf);applyVol();
    if(t<1)autoRaf=requestAnimationFrame(step);
    else{autoRaf=0;$('mAuto').classList.remove('on');if(src.state===1)try{src.p.pauseVideo()}catch(x){};toast('Deck '+NM[1-to]+' paused')}
  };
  autoRaf=requestAnimationFrame(step);
}
/* REC: remember how long your hand crossfades (one full A to B or B to A sweep) take */
function sweep(v){
  if(!rec.on)return;
  const end=v<=.02?0:v>=.98?1:null;
  if(end===null){if(!rec.sw)rec.sw={from:rec.lastEnd,t0:performance.now()}}
  else{
    if(rec.sw&&rec.sw.from!=null&&end!==rec.sw.from){
      const s=(performance.now()-rec.sw.t0)/1000;
      if(s>=.8&&s<=60){rec.times.push(s);$('mRecT').textContent='REC '+rec.times.length}
    }
    rec.sw=null;rec.lastEnd=end;
  }
}
function recToggle(){
  const b=$('mRec');
  if(!rec.on){
    rec.on=true;rec.times=[];rec.sw=null;rec.lastEnd=xf<=.02?0:xf>=.98?1:null;
    b.classList.add('on');b.setAttribute('aria-pressed','true');$('mRecT').textContent='REC';
    return toast('Recording: do a full crossfade from one end to the other, then tap REC again.',4200);
  }
  stopRec(true);
}
function stopRec(report){
  const b=$('mRec');if(!rec.on)return;
  rec.on=false;b.classList.remove('on');b.setAttribute('aria-pressed','false');$('mRecT').textContent='REC';
  if(!report)return;
  if(!rec.times.length)return toast('No full crossfade seen. Slide the crossfader all the way across while REC is on.',4200);
  const avg=rec.times.reduce((a,x)=>a+x,0)/rec.times.length,secs=Math.max(2,Math.min(30,Math.round(avg*10)/10));
  LS.set(FADE_KEY,secs);autoSecs=secs;showAutoSecs();
  toast('Learned your crossfade: '+secs+'s. Auto DJ will mix like this now.',4200);
}
const showAutoSecs=()=>{$('mAutoS').textContent=(Number.isInteger(autoSecs)?autoSecs:autoSecs.toFixed(1))+'s'};

/* ---------------------------------------------------------------- effects column */
function buildFx(){
  const g=$('mFxGrid');g.innerHTML='';
  if(typeof pads==='undefined'||!pads.length){g.innerHTML='<div class="none">No effects yet. Add some under the pads button in Auto DJ.</div>';return}
  pads.forEach((p,i)=>{
    const b=document.createElement('button');b.textContent=(i<9?(i+1)+' ':'')+p.n;
    const fire=()=>{b.classList.add('hit');setTimeout(()=>b.classList.remove('hit'),170);try{firePad(p)}catch(e){}};
    b.addEventListener('pointerdown',e=>{e.preventDefault();fire()});
    b.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();fire()}});
    g.appendChild(b);
  });
}
addEventListener('adj-pads',()=>{try{if(root.classList.contains('fx-open'))buildFx()}catch(e){}});
function setFx(on){root.classList.toggle('fx-open',on);$('mFx').setAttribute('aria-pressed',on);$('mFx').classList.toggle('on',on);if(on)buildFx()}

/* ---------------------------------------------------------------- shape: round discs or wide video boxes */
function setShape(s){
  shape=s;root.classList.toggle('sq',s==='square');LS.set('adjManualShape',s);
  $('mShape').innerHTML=s==='square'?ICO.square:ICO.round;
}

/* ---------------------------------------------------------------- load-a-song picker */
let pkItems=[];
const pickerOpen=()=>$('mPicker').classList.contains('open');
function pkRender(sections,empty){
  pkItems=[];let h='';
  sections.forEach(([title,list])=>{
    if(!list||!list.length)return;h+=`<h4>${esc(title)}</h4>`;
    list.forEach(t=>{pkItems.push(t);h+=`<button class="m-pk-r" data-k="${pkItems.length-1}"><img alt="" loading="lazy" src="https://i.ytimg.com/vi/${esc(t.id)}/mqdefault.jpg"><span><b>${esc(t.title)}</b><small>${esc(t.ch||'')}</small></span></button>`});
  });
  $('mPkL').innerHTML=h||`<div class="msg">${esc(empty||'Nothing here yet.')}</div>`;
}
function openPicker(i){
  pkDeck=i;$('mPicker').style.setProperty('--pc',COL[i]);$('mPkT').textContent='Load a song on deck '+NM[i];$('mPkQ').value='';
  const recent=(()=>{try{return LS.get('adjRecent',[])}catch(e){return[]}})();
  pkRender([['Up next in Auto DJ',(typeof queue!=='undefined'?queue:[]).slice(0,60)],['My Playlist',typeof myList!=='undefined'?myList:[]],['Recently played',recent]],'Search for a song or artist above.');
  $('mPicker').classList.add('open');
}
const closePicker=()=>$('mPicker').classList.remove('open');
async function pkSearch(){
  const q=$('mPkQ').value.trim();if(!q)return;
  $('mPkL').innerHTML='<div class="msg">Searching…</div>';
  const prev=srcMode;
  try{srcMode='video';const r=await(window.smartSearch||search)(q,25,'video');pkRender([['Results',r]],'No results. Try other words.')}
  catch(e){$('mPkL').innerHTML=`<div class="msg">${esc(e.message||'Search failed')}</div>`}
  finally{srcMode=prev}
}
$('mPkL').addEventListener('click',e=>{const b=e.target.closest('.m-pk-r');if(!b)return;const t=pkItems[+b.dataset.k];if(!t)return;closePicker();loadTrack(pkDeck,t);toast('Loaded on deck '+NM[pkDeck]+'. Tap the disc or ▶ to play.')});
$('mPkGo').onclick=pkSearch;$('mPkQ').addEventListener('keydown',e=>{if(e.key==='Enter')pkSearch()});
$('mPkX').onclick=closePicker;$('mPicker').addEventListener('pointerdown',e=>{if(e.target===$('mPicker'))closePicker()});
$('mAddA').onclick=()=>openPicker(0);$('mAddB').onclick=()=>openPicker(1);

/* ---------------------------------------------------------------- wiring */
deckEl.forEach((el,i)=>el.querySelector('.m-tap').addEventListener('click',()=>toggle(i)));
root.querySelectorAll('.m-btns button').forEach(b=>b.addEventListener('click',()=>{const i=+b.dataset.i,k=b.dataset.k;k==='play'?toggle(i):k==='cue'?cue(i):syncDeck(i)}));
$('mAuto').onclick=autoMix;
$('mAutoS').onclick=()=>{const k=AUTO_OPTS.findIndex(x=>x>autoSecs);autoSecs=AUTO_OPTS[k<0?0:k];showAutoSecs()};
$('mFx').onclick=()=>setFx(!root.classList.contains('fx-open'));
$('mShape').onclick=()=>setShape(shape==='square'?'round':'square');
$('mRec').onclick=recToggle;
$('mBack').onclick=closeManual;
$('bMan').onclick=openManual;

function openManual(){
  try{if(running&&!paused)togglePause()}catch(e){}                       /* park the Auto DJ */
  $('home').classList.remove('open');openSheet(null);
  root.classList.add('open');root.setAttribute('aria-hidden','false');document.body.classList.add('manual-open');
  D.forEach(ui);applyVol();ensurePlayers();
  try{screen.orientation&&screen.orientation.lock&&screen.orientation.lock('landscape').catch(()=>{})}catch(e){}
  clearInterval(tickT);tickT=setInterval(tick,250);
}
function closeManual(){
  cancelAuto();stopRec(false);closePicker();
  D.forEach(d=>{try{if(d.ready)d.p.pauseVideo()}catch(e){}});
  root.classList.remove('open');root.setAttribute('aria-hidden','true');document.body.classList.remove('manual-open');
  clearInterval(tickT);tickT=0;
  try{screen.orientation&&screen.orientation.unlock&&screen.orientation.unlock()}catch(e){}
}
addEventListener('keydown',e=>{
  if(!root.classList.contains('open')||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.key==='Escape'){pickerOpen()?closePicker():closeManual();return}
  if(e.repeat||/INPUT|TEXTAREA|SELECT/.test(e.target.tagName))return;
  if(/^[1-9]$/.test(e.key)&&typeof pads!=='undefined'){const p=pads[+e.key-1];if(p)try{firePad(p)}catch(x){}}
});

setShape(shape==='square'?'square':'round');showAutoSecs();D.forEach(ui);
window.openManualDJ=openManual;window.closeManualDJ=closeManual;
})();
