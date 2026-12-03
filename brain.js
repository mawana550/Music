/* brain.js: the DJ's judgment. Loads after app.js and vibe.js and wraps their functions; it does not edit them.
   1. Picks the next song from what is coming up, using your taste, artist spacing, energy flow and time of day.
   2. Chooses each transition (FORCED TO CROSSFADE ONLY).
   3. Plays loved songs longer and songs you ignore shorter.
   4. Remembers the queue and the exact second, and restores them when you come back.
   5. Remembers your Google sign-in and renews it when it expires.
   6. STRICT GENRE & TEMPERATURE LOCK: Keeps the vibe consistent. */
(()=>{
const J=(k,d)=>{try{const v=JSON.parse(localStorage.getItem(k));return v==null?d:v}catch(e){return d}};
const W=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const bucket=()=>{const h=new Date().getHours();return h<5?'night':h<12?'morning':h<18?'afternoon':'evening'};
const ak=t=>{try{return(names(t).art||t.ch||'').slice(0,40)}catch(e){return((t&&t.ch)||'').slice(0,40)}};   
const same=(a,b)=>!!a&&a.toLowerCase()===b.toLowerCase();
let B=Object.assign({h:{},tags:0,recent:[],lastFx:'',smart:true,src:null},J('adjBrain',{}));
const saveB=()=>W('adjBrain',B);
let smartOK=B.smart!==false,SRC=B.src;

// --- EXPANDED ENERGY DETECTION (Covers Hip Hop, R&B, Soul, Gospel, Amapiano, etc.) ---
const HI=/remix|club|dance|party|banger|amapiano|afrobeat|dancehall|hype|trap|drill|bass|edm|house|hip.?hop|rap|turn up|bounce|gbedu|street|freestyle|praise|upbeat|fast|energetic|workout|jump/i;
const LO=/slowed|acoustic|lo-?fi|sad|piano|ballad|chill|sleep|calm|unplugged|instrumental|reverb|romantic|love song|worship|gospel|down solo|soul|r&b|rnb|relax|soft|slow|ambient/i;
const en=t=>{const s=t?(t.title||'')+' '+(t.ch||''):'';return(HI.test(s)?1:0)-(LO.test(s)?1:0)};

let TC=null,TCt=0;
const taste=()=>{const n=Date.now();if(!TC||n-TCt>2000){TC=J('adj_taste',{tr:{},ar:{}});TCt=n}return TC};
const score=(T,t)=>((T.tr||{})['yt'+t.id]||0)+.6*((T.ar||{})[ak(t)]||0);

// --- GENRE & TEMPERATURE BOUNCER ---
const isGospel = t => /gospel|worship|praise|christian|jesus/i.test((t?.title||'') + ' ' + (t?.ch||''));
const isAmapiano = t => /amapiano|yanos|log drum/i.test((t?.title||'') + ' ' + (t?.ch||''));

function smartPick(){
  if(!smartOK||pre||queue.length<3||idx+2>=queue.length)return;
  if(radioOn)return;                                                     
  const T=taste(),cur=queue[idx],hr=B.h[bucket()]||{},rec=J('adjRecent',[]).map(r=>r.id),ca=ak(cur);
  
  // Get the exact energy and genre of the current song
  const ce = en(cur); 
  const curGospel = isGospel(cur);
  const curAmapiano = isAmapiano(cur);

  // 1. CLEANUP QUEUE: Kick out disliked songs AND songs with the wrong energy/genre
  for(let i=Math.min(queue.length,idx+9)-1;i>idx;i--){
    const t = queue[i];
    const te = en(t);
    const tGospel = isGospel(t);
    const tAmapiano = isAmapiano(t);
    
    if(((T.tr||{})['yt'+t.id]||0)<=-4 || 
       (curGospel && !tGospel) ||
       (curAmapiano && !tAmapiano) ||
       Math.abs(te - ce) >= 2) {
        queue.splice(i,1); 
    }
  }   
  
  // 2. SCORE & PICK: Heavily penalize any temperature jumps
  let best=-1,bs=-1e9;
  for(let i=idx+1;i<Math.min(queue.length,idx+9);i++){
    const t=queue[i],a=ak(t);let s=score(T,t);
    const te = en(t);
    
    // Temperature Lock Penalties
    if (Math.abs(te - ce) >= 2) s -= 9999; 
    if (Math.abs(te - ce) === 1) s -= 50; 

    s+=Math.min(3,(hr[a]||0)*.4);                                         
    if(same(a,ca))s-=4;else if(a&&B.recent.slice(-3).includes(a.toLowerCase()))s-=2;   
    if(rec.includes(t.id))s-=3;                                           
    s+=Math.random()*1.5;                                                 
    if(s>bs){bs=s;best=i}
  }
  if(best>idx+1){const[t]=queue.splice(best,1);queue.splice(idx+1,0,t)}
}

// --- BPM / TEMPO MATCHING ---
const BPMS=[[/sped up|nightcore|speed up/i,135],[/slowed|reverb|acoustic|unplugged|ballad|piano|lo-?fi|chill|sleep|sad|romantic|slow jam|soaking/i,76],[/drill|trap|grime/i,138],[/house|edm|club mix|techno/i,126],[/amapiano|log drum/i,112],
  [/kidandali|gengetone|afro ?swing|afrobeats?|afropop|bongo flava|highlife|naija/i,102],[/dancehall/i,100],[/hip.?hop|\brap\b/i,92],[/r&b|rnb|soul/i,84],[/reggae/i,80],[/worship/i,74],[/praise/i,100],[/gospel|christian/i,90],[/pop/i,108]];
const bpmEst=t=>{const x=meta[t.id],h=[t.title,t.ch,...(x?[...x.tags,...x.topics]:[])].join(' | ');let b=100;for(const[r,v]of BPMS)if(r.test(h)){b=v;break}if(/remix|party|banger|hype|turn up/i.test(h))b+=10;return b};
const tierOf=t=>{const b=bpmEst(t);return b<92?0:b>118?2:1};
window.tierOf=tierOf;window.bpmEst=bpmEst;   /* bpmEst is used by Manual DJ's SYNC button */

function tempoPick(){
  if(!djOn||!smartOK||pre||queue.length<3||idx+1>=queue.length)return;
  
  const cur = queue[idx];
  const curTier = tierOf(cur);
  const ce = en(cur);
  let best = -1, bd = 9;
  
  for(let i=idx+1;i<queue.length;i++){
    const t = queue[i];
    
    // Skip if it breaks the energy rule
    if (Math.abs(en(t) - ce) >= 2) continue; 

    const d = Math.abs(tierOf(t)-curTier);
    if(d<bd){bd=d;best=i;if(d===0)break}
  }
  if(best>idx+1){const[t]=queue.splice(best,1);queue.splice(idx+1,0,t)}
}

let mfBusy=false;
async function metaAhead(){                                   
  if(mfBusy)return;mfBusy=true;
  try{const ids=queue.slice(idx,idx+45).map(t=>t.id).filter(id=>!meta[id]);if(ids.length)(await details(ids)).forEach(x=>meta[x.id]=x)}catch(e){}finally{mfBusy=false}
}

// --- FORCED CROSSFADE OVERRIDE & LEARNING ---
const _bf=window.beginFade;
window.beginFade=function(f){
  const sel=$('fx');let restore=null;
  try{
    if(!fading&&djOn&&pre&&queue[idx]&&queue[pre.i]){
      const cur = queue[idx];
      const next = queue[pre.i];
      
      const ce = en(cur), te = en(next);
      
      // EMERGENCY ABORT: If it tries to jump temperatures, cancel the mix and skip
      if (Math.abs(te - ce) >= 2) {
          say('Skipped a song with the wrong temperature.', [], 3000);
          idx = pre.i; 
          pre = null;
          fading = false;
          setTimeout(nextSong, 500); 
          return; 
      }

      restore=sel.value;
      // FORCE SMOOTH CROSSFADE
      sel.value='blend'; 
      
      // LEARNED BEHAVIOR: Use manual crossfade speed if available
      // (stored by Manual DJ's REC button; kept out of adj_taste because studio.html uses T.sw as a taste weight)
      const mf = +J('adjManualFade', 0);
      if (mf > 1) {
          f = Math.min(30, mf);
      } else {
          f = Math.max(f||8, 8); 
      }
      
      say('Crossfade + Sound Effect',[],2000);
    }
  }catch(e){}
  try{return _bf.call(this,f)}finally{if(restore!==null)sel.value=restore}
};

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

const _lf=window.limitFor;
window.limitFor=function(d,s,i){
  let L=_lf.call(this,d,s,i);
  try{if(djOn&&L<d){const t=queue.find(q=>q.id===deckVid[i]);if(t){const sc=score(taste(),t);
    if(sc>=3)return d;                                  
    if(sc>=1.5)L=L+30;                                  
    else if(sc<=-1)L=Math.max(s+25,L-30);               
  }}}catch(e){}
  return Math.min(d,L);
};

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
if(authOn()&&!token){                                   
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
  if(phone&&chip)$('fcap').append(chip);                 
  const fit=()=>{const f=$('flow').getBoundingClientRect();document.documentElement.style.setProperty('--boxb',Math.max(120,innerHeight-f.top+4)+'px')};
  fit();addEventListener('resize',fit);addEventListener('orientationchange',()=>setTimeout(fit,300));
  if(window.ResizeObserver){const ro=new ResizeObserver(fit);ro.observe($('dock'));ro.observe($('flow'))}
}

{
  const wrap=document.createElement('div');wrap.id='vStudio';
  wrap.style.cssText='position:fixed;inset:0;z-index:80;background:#1d0a10;display:none';
  wrap.innerHTML='<iframe title="Offline mode" allow="autoplay; fullscreen" style="width:100%;height:100%;border:0;display:block"></iframe>';
  document.body.appendChild(wrap);
  const fr=wrap.querySelector('iframe');
  window.openStudio=()=>{
    if(running&&!paused)togglePause();                                     
    $('home').classList.remove('open');document.querySelectorAll('.sheet.open').forEach(s=>s.classList.remove('open'));
    fr.src='studio.html?embed=1';wrap.style.display='block';
  };
  window.closeStudio=()=>{wrap.style.display='none';fr.src='about:blank'};  
  addEventListener('message',e=>{if(e.origin===location.origin&&e.data==='autodj-close')closeStudio()});
  document.addEventListener('click',e=>{const a=e.target.closest&&e.target.closest('a[href="studio.html"]');if(a){e.preventDefault();openStudio()}},true);
}

{const bd=document.createElement('small');bd.style.cssText='display:block;margin-top:14px;opacity:.55';bd.textContent='Build 10: Locked Crossfade + Pads, Smooth EQ, Smart Skip';$('shSet').appendChild(bd)}

['gesturestart','gesturechange','gestureend'].forEach(t=>document.addEventListener(t,e=>e.preventDefault(),{passive:false}));
document.addEventListener('touchmove',e=>{if(e.touches.length>1)e.preventDefault()},{passive:false});
})();
