/* brain.js: the DJ's judgment. Loads after app.js and vibe.js and wraps their functions; it does not edit them.
   1. Picks the next song from what is coming up, using your taste, artist spacing, energy flow and time of day.
   2. Chooses each transition (smooth blend, riser, backspin, chiki, brake, horn, voice tag) from how the two songs relate.
   3. Plays loved songs longer and songs you ignore shorter.
   4. Remembers the queue and the exact second, and restores them when you come back.
   5. Remembers your Google sign-in and renews it when it expires. */
(()=>{
const J=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(e){return d}};
const W=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const bucket=()=>{const h=new Date().getHours();return h<5?'night':h<12?'morning':h<18?'afternoon':'evening'};
const ak=t=>{try{return(names(t).art||t.ch||'').slice(0,40)}catch(e){return((t&&t.ch)||'').slice(0,40)}};   /* same key as vibe.js uses for taste */
const same=(a,b)=>!!a&&a.toLowerCase()===b.toLowerCase();
let B=Object.assign({h:{},tags:0,recent:[],lastFx:'',smart:true,src:null},J('adjBrain',{}));
const saveB=()=>W('adjBrain',B);
let smartOK=B.smart!==false,SRC=B.src;

/* ---------- reading the songs: titles and channels hint at energy, vibe.js keeps the taste ---------- */
const HI=/remix|club|dance|party|banger|amapiano|afrobeat|dancehall|hype|trap|drill|bass|edm|house|hip.?hop|turn up|bounce|gbedu|street|freestyle/i;
const LO=/slowed|acoustic|lo-?fi|sad|piano|ballad|chill|sleep|calm|unplugged|instrumental|reverb|romantic|love song|worship|gospel/i;
const en=t=>{const s=t?(t.title||'')+' '+(t.ch||''):'';return(HI.test(s)?1:0)-(LO.test(s)?1:0)};
let TC=null,TCt=0;
const taste=()=>{const n=Date.now();if(!TC||n-TCt>2000){TC=J('adj_taste',{tr:{},ar:{}});TCt=n}return TC};
const score=(T,t)=>((T.tr||{})['yt'+t.id]||0)+.6*((T.ar||{})[ak(t)]||0);

/* ---------- 1. choosing the next song ---------- */
function smartPick(){
  if(!smartOK||pre||queue.length<3||idx+2>=queue.length)return;
  if(radioOn)return;                                                     /* radio keeps its order: artist, collabs, region, similar */
  const T=taste(),cur=queue[idx],hr=B.h[bucket()]||{},rec=J('adjRecent',[]).map(r=>r.id),ca=ak(cur),ce=en(cur);
  for(let i=Math.min(queue.length,idx+9)-1;i>idx;i--){if(((T.tr||{})['yt'+queue[i].id]||0)<=-4)queue.splice(i,1)}   /* songs you keep skipping drop out */
  let best=-1,bs=-1e9;
  for(let i=idx+1;i<Math.min(queue.length,idx+9);i++){
    const t=queue[i],a=ak(t);let s=score(T,t);
    s+=Math.min(3,(hr[a]||0)*.4);                                         /* what you play at this time of day */
    if(same(a,ca))s-=4;else if(a&&B.recent.slice(-3).includes(a.toLowerCase()))s-=2;   /* no same artist back to back */
    if(rec.includes(t.id))s-=3;                                           /* fresh over repeats */
    s-=1.5*Math.max(0,Math.abs(en(t)-ce)-1);                              /* keep the energy flowing */
    s+=Math.random()*1.5;                                                 /* a little surprise */
    if(s>bs){bs=s;best=i}
  }
  if(best>idx+1){const[t]=queue.splice(best,1);queue.splice(idx+1,0,t)}
}
const _w=window.warmNext;
window.warmNext=function(dir=1,at=null){if(dir===1&&at==null){try{smartPick()}catch(e){}try{tempoPick()}catch(e){}}return _w.call(this,dir,at)};
const _ot=window.onTrack;
window.onTrack=function(){
  const r=_ot.apply(this,arguments);
  try{metaAhead()}catch(e){}
  try{const t=queue[idx],a=t&&ak(t);if(a){const h=B.h[bucket()]=B.h[bucket()]||{};h[a]=(h[a]||0)+1;
    const ks=Object.keys(h);if(ks.length>80)ks.sort((x,y)=>h[x]-h[y]).slice(0,20).forEach(k=>delete h[k]);
    B.recent=[...B.recent.slice(-5),a.toLowerCase()];saveB()}}catch(e){}
  return r;
};
/* an exact playlist you pasted keeps its order; mixes, searches and radio get the smart treatment */
const setSmart=v=>{smartOK=v;B.smart=v;saveB()};
const wrap=(name,fn)=>{const o=window[name];window[name]=function(){return fn.call(this,o,arguments)}};
wrap('playQs',(o,a)=>{setSmart(true);SRC={k:'mix',q:a[0]};B.src=SRC;window.__rt=null;return o.apply(null,a)});
wrap('startRadio',(o,a)=>{setSmart(true);SRC={k:'radio'};B.src=SRC;window.__rt=null;return o.apply(null,a)});
wrap('addLinks',(o,a)=>{setSmart(false);SRC={k:'link',v:($('urls')||{}).value||''};B.src=SRC;window.__rt=null;return o.apply(null,a)});

/* ---------- tempo: fast songs follow fast songs, slow follow slow ----------
   YouTube never exposes a song's audio, so the exact BPM cannot be measured. The tempo is estimated from the title, tags and genre
   (drill 138, house 126, amapiano 112, afrobeats 102, hip hop 92, worship 74, slowed 76 ...) and sorted into slow / mid / fast.
   The DJ keeps picking from the same group. When that group has no songs left in the queue it steps to the nearest one, with a short brake. */
const BPMS=[[/sped up|nightcore|speed up/i,135],[/slowed|reverb|acoustic|unplugged|ballad|piano|lo-?fi|chill|sleep|sad|romantic|slow jam|soaking/i,76],[/drill|trap|grime/i,138],[/house|edm|club mix|techno/i,126],[/amapiano|log drum/i,112],
  [/kidandali|gengetone|afro ?swing|afrobeats?|afropop|bongo flava|highlife|naija/i,102],[/dancehall/i,100],[/hip.?hop|\brap\b/i,92],[/r&b|rnb|soul/i,84],[/reggae/i,80],[/worship/i,74],[/praise/i,100],[/gospel|christian/i,90],[/pop/i,108]];
const bpmEst=t=>{const x=meta[t.id],h=[t.title,t.ch,...(x?[...x.tags,...x.topics]:[])].join(' | ');let b=100;for(const[r,v]of BPMS)if(r.test(h)){b=v;break}if(/remix|party|banger|hype|turn up/i.test(h))b+=10;return b};
const tierOf=t=>{const b=bpmEst(t);return b<92?0:b>118?2:1};
window.tierOf=tierOf;
function tempoPick(){
  if(!djOn||!smartOK||pre||queue.length<3||idx+1>=queue.length)return;
  const cur=tierOf(queue[idx]);let best=-1,bd=9;
  for(let i=idx+1;i<queue.length;i++){const d=Math.abs(tierOf(queue[i])-cur);if(d<bd){bd=d;best=i;if(d===0)break}}
  if(best>idx+1){const[t]=queue.splice(best,1);queue.splice(idx+1,0,t)}
}
let mfBusy=false;
async function metaAhead(){                                   /* one batched lookup of tags for the songs coming up */
  if(mfBusy)return;mfBusy=true;
  try{const ids=queue.slice(idx,idx+45).map(t=>t.id).filter(id=>!meta[id]);if(ids.length)(await details(ids)).forEach(x=>meta[x.id]=x)}catch(e){}finally{mfBusy=false}
}

/* ---------- 2. choosing the transition ---------- */
function choose(out,inn,manual,f0){
  const T=taste(),so=score(T,out),eo=en(out),ei=en(inn),d=Math.abs(eo-ei),sa=same(ak(out),ak(inn)),night=bucket()==='night',r=Math.random();
  const clips=pads.filter(p=>p.s==='file'||p.s==='url').map(p=>'pad:'+p.id);
  let fx='none',f=f0,why='smooth blend';
  const pk=list=>{let x=r,acc=0;for(const[k,p,w]of list){acc+=p;if(x<acc){why=w;return k}}why='smooth blend';return'none'};
  if(manual){fx=pk([['backspin',.4,'quick switch: backspin'],['chiki',.35,'quick switch: chiki'],['brake',.25,'quick switch: brake']]);f=Math.min(f0||4,3)}
  else if(loved[out.id]||so>=3||sa){why=sa?'smooth blend, same artist':'smooth blend, a song you love';f=Math.max(f0||0,10)}
  else if(d>=2&&ei>eo)fx=pk([['riser',.45,'energy jump: riser'],['backspin',.3,'energy jump: backspin'],[night?'none':'horn',.25,'energy jump']]);
  else if(d>=2)fx=pk([['brake',.6,'cooling down: brake']]);
  else if(d===1&&ei>eo)fx=pk([['scratch',.35,'picking it up: scratch'],['chiki',.25,'picking it up: chiki'],[night?'none':'horn',.15,'picking it up']]);
  else if(d===1)fx=pk([['brake',.4,'easing off: brake']]);
  else if(ei===1)fx=pk([['chiki',.3,'party mode: chiki'],['scratch',.25,'party mode: scratch'],['backspin',.15,'party mode: backspin'],[night?'none':'horn',.1,'party mode']]);
  else fx=pk([['scratch',.2,'scratch'],['brake',.15,'brake'],['riser',.1,'riser']]);
  if(fx==='riser')f=Math.max(f0||0,6);
  if(fx==='none'&&d>=1)f=Math.min(f0||8,6);
  if(!manual&&!night&&clips.length&&++B.tags>=4&&Math.random()<.5){                 /* a voice tag now and then, never back to back */
    const c=clips.filter(x=>x!==B.lastFx);fx=c[Math.random()*c.length|0];why='voice tag';B.tags=0;
  }
  if(fx===B.lastFx&&fx!=='none'){fx='none';why='smooth blend'}
  B.lastFx=fx;saveB();
  return{fx,f,why};
}
const _bf=window.beginFade;
window.beginFade=function(f){
  const sel=$('fx');let restore=null;
  try{
    if(!fading&&djOn&&sel.value==='smart'&&pre&&queue[idx]&&queue[pre.i]){
      const c=choose(queue[idx],queue[pre.i],!!pre.want,f||fadeLen());
      if([...sel.options].some(o=>o.value===c.fx)){restore=sel.value;sel.value=c.fx;if(c.f)f=Math.min(30,c.f);say('DJ move: '+c.why,[],2600)}
    }
  }catch(e){}
  try{
    if(!fading&&djOn&&pre&&queue[idx]&&queue[pre.i]&&tierOf(queue[idx])!==tierOf(queue[pre.i])){   /* changing tempo group: brake first */
      if(restore===null)restore=sel.value;sel.value='brake';f=Math.min(f||4,4);say('Tempo change: brake',[],2200);
    }
  }catch(e){}
  try{return _bf.call(this,f)}finally{if(restore!==null)sel.value=restore}
};

/* ---------- 3. how long each song plays ---------- */
const _lf=window.limitFor;
window.limitFor=function(d,s,i){
  let L=_lf.call(this,d,s,i);
  try{if(djOn&&L<d){const t=queue.find(q=>q.id===deckVid[i]);if(t){const sc=score(taste(),t);
    if(sc>=3)return d;                                  /* a proven favorite plays whole */
    if(sc>=1.5)L=L+30;                                  /* you're liking it: a bit longer */
    else if(sc<=-1)L=Math.max(s+25,L-30);               /* not feeling it: shorter */
  }}}catch(e){}
  return Math.min(d,L);
};

/* ---------- 4. remember the queue and the exact second ---------- */
window.saveQ=function(){
  if(!queue.length)return;let c=0;try{c=P[active].getCurrentTime()||0}catch(e){}
  const a=Math.max(0,idx-5);
  W('adjQ',{q:queue.slice(a,idx+400).map(({id,title,ch})=>({id,title,ch})),i:idx-a,t:Math.floor(c),radio:radioOn,src:SRC,at:Date.now()});
};
['pagehide','visibilitychange'].forEach(e=>addEventListener(e,()=>{if(running&&(e==='pagehide'||document.hidden))saveQ()}));
const _hs=window.hardStart;
window.hardStart=function(at){
  const r=window.__rt;window.__rt=null;
  if(at==null&&r&&queue[idx]&&queue[idx].id===r.id)at=r.t;
  return _hs.call(this,at);
};
const Q=J('adjQ',null);
if(Q&&Q.q&&Q.q[Q.i]&&!running){
  queue=Q.q;idx=Q.i;radioOn=!!Q.radio;SRC=Q.src||SRC;
  const t=queue[idx];
  try{setNow(t);render()}catch(e){}
  const acts=[['Play from the start',()=>{$('home').classList.remove('open');hardStart(0)}]];
  if((Q.t||0)>5)acts.push(['Resume at '+fmt(Q.t),()=>{$('home').classList.remove('open');hardStart(Q.t)}]);
  setTimeout(()=>say('Welcome back: '+t.title,acts,14000),700);
}

/* ---------- 5. remembered Google sign-in ---------- */
const SCOPE='https://www.googleapis.com/auth/youtube.readonly';
let TE=0,rf=0;
window.onTok=r=>{TE=Date.now()+((+r.expires_in||3600)-90)*1000;W('adjTok',{t:r.access_token,e:TE});try{localStorage.setItem('adjAuth','1')}catch(e){}};
const sv=J('adjTok',null);
if(sv&&sv.t&&sv.e>Date.now()){token=sv.t;TE=sv.e;$('auth').textContent='Signed in ✓ (remembered)';if(typeof CLIENT_ID!=='undefined'&&CLIENT_ID)$('s2').style.display='none'}
const authOn=()=>{try{return localStorage.getItem('adjAuth')==='1'}catch(e){return false}};
function renew(){
  return new Promise(res=>{
    const id=((typeof CLIENT_ID!=='undefined'&&CLIENT_ID)||localStorage.getItem('gid')||$('gid').value||'').trim();
    if(!id||!window.google||!google.accounts)return res(false);
    const fail=()=>{rf=Date.now();res(false)};
    try{google.accounts.oauth2.initTokenClient({client_id:id,scope:SCOPE,prompt:'',
      callback:r=>{if(r&&r.access_token){token=r.access_token;onTok(r);$('auth').textContent='Signed in ✓';res(true)}else fail()},
      error_callback:fail}).requestAccessToken({prompt:''})}catch(e){fail()}
    setTimeout(fail,8000);
  });
}
if(authOn()&&!token){                                   /* first tap or key press after opening renews the session */
  const go=()=>{removeEventListener('pointerdown',go,true);removeEventListener('keydown',go,true);renew()};
  addEventListener('pointerdown',go,true);addEventListener('keydown',go,true);
}
const _yt=window.yt;
window.yt=async function(path){
  const can=()=>authOn()&&Date.now()-rf>60000;
  if(can()&&(!token||Date.now()>TE))await renew();
  try{return await _yt.call(this,path)}
  catch(e){if(can()&&/credential|expired|login|unauthor/i.test(e.message)&&await renew())return _yt.call(this,path);throw e}
};
const so=document.createElement('button');so.textContent='Sign out';
so.onclick=()=>{token=null;TE=0;try{localStorage.removeItem('adjTok');localStorage.removeItem('adjAuth')}catch(e){}$('auth').textContent='Signed out.';if(typeof CLIENT_ID!=='undefined'&&CLIENT_ID)$('s2').style.display=''};
$('signin').after(so);

/* ---------- 6. the start menu: sign-in button, and "where you left off" starts the song normally ---------- */
$('setup2').style.display='';$('s2').style.display='';
const cid=()=>((typeof CLIENT_ID!=='undefined'&&CLIENT_ID)||localStorage.getItem('gid')||$('gid').value||'').trim();
const signIn=()=>{
  if(!cid()){openSheet('shFind');$('setup2').open=true;$('gid').focus();return say('Paste your Google OAuth Client ID, then tap Sign in.',[],6000)}
  $('home').classList.remove('open');$('signin').click();
};
$('signin2').onclick=signIn;
const _sh=window.showHome;
window.showHome=function(){
  _sh.apply(this,arguments);
  try{
    const p=$('hc').querySelector('p'),row=document.createElement('div');row.className='row';row.style.margin='0 0 12px';
    row.innerHTML=token?'<button id="hAuth">Signed in with Google ✓</button>':'<button class="pri" id="hAuth">Sign in with Google</button>';
    p.after(row);
    const off=document.createElement('div');off.className='row';off.style.margin='0 0 12px';
    off.innerHTML='<button class="pri" id="hOff">Offline mode: add your own songs</button>';row.after(off);$('hOff').onclick=()=>openStudio();
    $('hAuth').onclick=token?()=>say('You are signed in. Use Sign out in the search panel to leave.',[],3500):signIn;
    const r=$('hResume'),q=J('adjQ',null);
    if(r&&q&&q.q){
      r.onclick=()=>{$('home').classList.remove('open');queue=q.q;idx=q.i;radioOn=!!q.radio;hardStart(0)};
      if((q.t||0)>5){const b=document.createElement('button');b.textContent='Resume at '+fmt(q.t);
        b.onclick=()=>{$('home').classList.remove('open');queue=q.q;idx=q.i;radioOn=!!q.radio;hardStart(q.t)};r.after(b)}
    }
  }catch(e){}
};

/* ---------- 7. keep the picture in step with the song ----------
   The audio and the picture come from the same YouTube player, so a lag means the player is struggling to draw frames.
   This watches for playback running slower than real time, re-syncs with a seek, and steps the picture quality down if it keeps happening. */
const LV=[null,{w:1280,h:720,q:'hd720'},{w:854,h:480,q:'large'},{w:480,h:270,q:'medium'}];
let cap=0,lagN=0,lw=null;
const _ql=window.qLevel;
window.qLevel=function(){const L=_ql.apply(this,arguments);return cap&&L.w>LV[cap].w?LV[cap]:L};
setInterval(()=>{
  if(!running||paused||fading||!vidOn||document.hidden){lw=null;return}
  const p=P[active];let c,ps,rt;try{c=p.getCurrentTime();ps=p.getPlayerState();rt=p.getPlaybackRate()}catch(e){return}
  const n=performance.now(),id=deckVid[active];
  if(rt!==1&&!fd)try{p.setPlaybackRate(1)}catch(e){}
  if(lw&&lw.id===id&&ps===1&&n-lw.n>1200){
    const wall=(n-lw.n)/1000;
    if(c-lw.c<wall*.85)lagN++;else lagN=Math.max(0,lagN-1);
  }
  lw={id,c,n};
  if(lagN===2){try{p.seekTo(c,true)}catch(e){}}
  if(lagN>=4){
    lagN=0;lw=null;
    if(cap<3){cap++;layoutDecks();say('Video was lagging, so the picture quality was lowered to keep it in step.',[['Try sharper',()=>{cap=0;layoutDecks()}]],7000)}
  }
},1500);

/* ---------- 8. phone layout: gear top-left, search and video/audio top-right, Your taste under the controls ---------- */
{
  const GEAR='<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>';
  const FIND='<circle cx="11" cy="11" r="7"/><path d="M21 21l-4.35-4.35"/>';
  const AUD='<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>';
  const VID='<rect x="3" y="5" width="18" height="14" rx="3.5"/><path d="M10.5 9.5v5l4.5-2.5z" fill="currentColor" stroke="none"/>';
  const corner=id=>{const d=document.createElement('div');d.id=id;document.body.appendChild(d);return d};
  const L=corner('vTopL'),R=corner('vTopR');
  const fab=(id,label,svg,fn)=>{const b=document.createElement('button');b.className='fab';b.id=id;b.title=label;b.setAttribute('aria-label',label);
    b.innerHTML='<svg viewBox="0 0 24 24">'+svg+'</svg>';b.onclick=fn;return b};
  L.append(fab('vGear','Settings',GEAR,()=>$('bSet').click()));
  R.append(fab('vFind','Search',FIND,()=>$('bSearch').click()));
  const vv=fab('vVid','Switch between audio and video',AUD,()=>$('bVid').click());vv.classList.add('small');R.append(vv);
  const sync=()=>{const on=typeof vidOn!=='undefined'?!!vidOn:$('bVid').classList.contains('on');
    if(vv.classList.contains('on')===on&&vv.dataset.s)return;vv.dataset.s=1;vv.classList.toggle('on',on);
    vv.querySelector('svg').innerHTML=on?VID:AUD;vv.title=on?'Video on: tap for audio only':'Audio only: tap to show the video'};
  sync();setInterval(sync,600);
  const phone=matchMedia('(max-width:900px),(pointer:coarse)').matches,chip=$('vYou');
  if(phone&&chip)$('fcap').append(chip);                 /* right corner, just above the player */
  const fit=()=>{const f=$('flow').getBoundingClientRect();document.documentElement.style.setProperty('--boxb',Math.max(120,innerHeight-f.top+4)+'px')};
  fit();addEventListener('resize',fit);addEventListener('orientationchange',()=>setTimeout(fit,300));
  if(window.ResizeObserver){const ro=new ResizeObserver(fit);ro.observe($('dock'));ro.observe($('flow'))}
}

/* ---------- 9. offline mode: studio opens inside the app (one app, one library, one taste profile) ---------- */
{
  const wrap=document.createElement('div');wrap.id='vStudio';
  wrap.style.cssText='position:fixed;inset:0;z-index:80;background:#1d0a10;display:none';
  wrap.innerHTML='<iframe title="Offline mode" allow="autoplay; fullscreen" style="width:100%;height:100%;border:0;display:block"></iframe>';
  document.body.appendChild(wrap);
  const fr=wrap.querySelector('iframe');
  window.openStudio=()=>{
    if(running&&!paused)togglePause();                                     /* YouTube pauses while you mix your own songs */
    $('home').classList.remove('open');document.querySelectorAll('.sheet.open').forEach(s=>s.classList.remove('open'));
    fr.src='studio.html?embed=1';wrap.style.display='block';
  };
  window.closeStudio=()=>{wrap.style.display='none';fr.src='about:blank'};  /* songs and taste stay saved; the music stops */
  addEventListener('message',e=>{if(e.origin===location.origin&&e.data==='autodj-close')closeStudio()});
  document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href="studio.html"]');if(a){e.preventDefault();openStudio()}},true);
}

/* build label: Settings shows it at the bottom, so you can tell at a glance that the new files are the ones running */
{const bd=document.createElement('small');bd.style.cssText='display:block;margin-top:14px;opacity:.55';bd.textContent='Build 9: songs under 5 min, next/back, crossfade + stop&play';$('shSet').appendChild(bd)}

/* no pinch zoom on the page */
['gesturestart','gesturechange','gestureend'].forEach(t=>document.addEventListener(t,e=>e.preventDefault(),{passive:false}));
document.addEventListener('touchmove',e=>{if(e.touches.length>1)e.preventDefault()},{passive:false});
})();
