const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const ic=(d,k)=>`<svg viewBox="0 0 24 24" class="${k?'st':''}">${d}</svg>`;
const LS={get(k,d){try{const v=localStorage.getItem(k);return v==null?d:JSON.parse(v)}catch(e){return d}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
const fmt=s=>{s=Math.max(0,s|0);return (s/60|0)+':'+String(s%60).padStart(2,'0')};
const ICON={prev:ic('<path d="M6 5h2v14H6zM20 5v14L9 12z"/>'),next:ic('<path d="M16 5h2v14h-2zM4 5v14l11-7z"/>'),play:ic('<path d="M7 4v16l13-8z"/>'),pause:ic('<path d="M6 4h4v16H6zM14 4h4v16h-4z"/>'),
radio:ic('<circle cx="12" cy="12" r="1.8" fill="currentColor" stroke="none"/><path d="M8.5 8.5a5 5 0 000 7M15.5 8.5a5 5 0 010 7M5.6 5.6a9 9 0 000 12.8M18.4 5.6a9 9 0 010 12.8"/>',1),
mark:ic('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1.5" fill="currentColor"/>',1),jump:ic('<path d="M4 6l7 6-7 6zM13 6l7 6-7 6z"/>'),
heart:ic('<path d="M12 20.5S4 15.3 4 9.8A4.3 4.3 0 0112 8a4.3 4.3 0 018 1.8c0 5.5-8 10.7-8 10.7z"/>'),
x:ic('<path d="M6 6l12 12M18 6L6 18"/>',1),search:ic('<circle cx="11" cy="11" r="7"/><path d="M20 20l-4-4"/>',1),
grid:ic('<rect x="4" y="4" width="7" height="7" rx="1.5"/><rect x="13" y="4" width="7" height="7" rx="1.5"/><rect x="4" y="13" width="7" height="7" rx="1.5"/><rect x="13" y="13" width="7" height="7" rx="1.5"/>',1),
sliders:ic('<path d="M4 7h9M19 7h1M4 17h1M11 17h9"/><circle cx="16" cy="7" r="2.2"/><circle cx="8" cy="17" r="2.2"/>',1),list:ic('<path d="M5 6h14M5 12h14M5 18h9"/>',1),
full:ic('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/>',1),film:ic('<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M10 9.5v5l4.5-2.5z" fill="currentColor"/>',1),
aud:ic('<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',1),
vid:ic('<rect x="3" y="5" width="18" height="14" rx="3.5"/><path d="M10.5 9.5v5l4.5-2.5z" fill="currentColor" stroke="none"/>',1),
gear:ic('<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1z"/>',1),albums:ic('<rect x="9" y="6" width="7" height="12" rx="1.5"/><path d="M5 8v8M19 8v8"/>',1),home:ic('<path d="M4 11l8-7 8 7M6 10v10h12V10"/>',1),ban:ic('<circle cx="12" cy="12" r="9"/><path d="M5.6 5.6l12.8 12.8"/>',1)};
$('prev').innerHTML=ICON.prev;$('pp').innerHTML=ICON.play;$('skip').innerHTML=ICON.next;$('radio').innerHTML=ICON.radio;$('mark').innerHTML=ICON.mark;$('jump').innerHTML=ICON.jump;$('liked').innerHTML=ICON.heart+' Liked videos';
$('bLove').innerHTML=ICON.heart;$('bBan').innerHTML=ICON.ban;$('bSearch').innerHTML=ICON.search;$('bPads').innerHTML=ICON.grid;$('bSet').innerHTML=ICON.gear;$('bQ').innerHTML=ICON.list;$('bAlb').innerHTML=ICON.albums;$('bHome').innerHTML=ICON.home;
$('fprev').innerHTML=ICON.prev;$('fpp').innerHTML=ICON.play;$('fnext').innerHTML=ICON.next;$('fexit').innerHTML=ICON.x;
document.querySelectorAll('.x').forEach(b=>{b.innerHTML=ICON.x;b.onclick=e=>{e.stopPropagation();const s=b.closest('.sheet,#side');if(s)s.classList.remove('open')}});

const st=[0,0],deckVid=['',''];let learned=LS.get('adjLearn',{}),loved=LS.get('adjLoved',{}),myList=LS.get('adjMyList',[]);
let P=[],ready=0,active=0,idx=0,fading=false,running=false,paused=false,token=null,queue=[],pre=null,fd=null,xt=[0,0],sugg=[0,0],pending=null,resumeAt=null;
try{$('gid').value=localStorage.getItem('gid')||''}catch(e){}

/* ---- songs you pressed X on: they never come back (queue, radio, playlists, My List) ---- */
let bannedList=LS.get('adjBanned',[]);const banIds=new Set(),banKeys=new Set();
const banKey=t=>{try{const n=names(t),k=((n.art||'')+'|'+(n.song||'')).toLowerCase().replace(/[^a-z0-9|]+/g,'');return k.length>5?k:''}catch(e){return''}};   /* same song, other upload (audio / video / lyrics) */
function banRebuild(){banIds.clear();banKeys.clear();bannedList.forEach(b=>{banIds.add(b.id);if(b.k)banKeys.add(b.k)})}
const isBanned=t=>{if(!t||!t.id)return false;if(banIds.has(t.id))return true;if(!banKeys.size)return false;const k=banKey(t);return !!k&&banKeys.has(k)};
function banSong(t){
  if(!t||!t.id)return;
  if(!banIds.has(t.id)){bannedList.unshift({id:t.id,title:t.title,ch:t.ch||'',k:banKey(t)});if(bannedList.length>2000)bannedList.length=2000;LS.set('adjBanned',bannedList);banRebuild()}
  const L=myList.filter(x=>!isBanned(x));if(L.length!==myList.length){myList=L;LS.set('adjMyList',myList)}
  if(loved[t.id]){delete loved[t.id];LS.set('adjLoved',loved)}
  banDraw();
}
function unbanSong(t){
  if(!t)return;const id=t.id||t,k=t.id?banKey(t):((bannedList.find(b=>b.id===id)||{}).k||'');
  bannedList=bannedList.filter(b=>b.id!==id&&(!k||b.k!==k));LS.set('adjBanned',bannedList);banRebuild();banDraw();
}
function purgeBanned(){                                              /* take blocked songs out of the queue; the song playing is never cut off */
  if(fading||!queue.length||!(banIds.size||banKeys.size))return false;
  let ch=false,ni=idx,np=pre?pre.i:-1,dropPre=false;const out=[];
  queue.forEach((t,i)=>{
    if(i!==idx&&isBanned(t)){ch=true;if(i<idx)ni--;if(pre){if(i===pre.i)dropPre=true;else if(i<pre.i)np--}}
    else out.push(t);
  });
  if(!ch)return false;
  queue.splice(0,queue.length,...out);idx=ni;
  if(pre){if(dropPre)pre=null;else pre.i=np}
  return true;
}
function banDraw(){
  const n=bannedList.length,o=$('banOpen'),l=$('banList');if(!o||!l)return;
  o.textContent='Blocked songs ('+n+')';
  l.innerHTML=n?bannedList.map(b=>`<li><span>${esc(b.title)}</span><button data-u="${esc(b.id)}">Unblock</button></li>`).join(''):'<li class="none">Nothing blocked.</li>';
}
banRebuild();

const CLIENT_ID='';
if(CLIENT_ID){$('gid').value=CLIENT_ID;$('setup').style.display='none';$('setup2').style.display='none';$('s2').style.display='';$('signin2').onclick=()=>$('signin').click()}

/* YouTube API keys. Each key must come from a DIFFERENT Google Cloud project (a project has 10,000 quota units a day, shared by all its keys).
   yt() uses the first key until Google says its daily quota is used up, then moves to the next one; keys come back after midnight Pacific Time. */
const API_KEYS=['AIzaSyCBvxrD0Oiwnb93XBVqzQNrquN54SlpU04','AIzaSyDPfi3YCaaIWsMm2ntGuCYoYfwyjgwqgp8','AIzaSyCpYvjKC0poyhg0N2oKGmmpqwS2y_fejuY'];
const API_KEY=API_KEYS.find(k=>/^AIza/.test(k))||'';
if(API_KEY){$('key').value=API_KEY;$('setup').style.display='none'}

const IOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const MOB=IOS||/Android/i.test(navigator.userAgent)||matchMedia('(pointer:coarse)').matches;
const NC=navigator.connection||{};

const GENRES=[['Afrobeats','Afrobeats hits'],['Nigerian','Nigerian music hits'],['Amapiano','Amapiano mix'],['UK Drill','UK drill'],['UK Rap','UK rap hits'],['Afroswing','Afroswing hits'],['Hip Hop','hip hop hits'],['R&B','R&B hits'],['Dancehall','dancehall hits'],['Lo-fi','lofi chill songs'],['House','house music mix'],['Pop','pop hits']];
GENRES.forEach(([l,q])=>{const b=document.createElement('button');b.className='chip';b.textContent=l;b.dataset.q=q;b.onclick=()=>b.classList.toggle('on');$('chips').appendChild(b)});

const BAD=window.vidGuard.merge(/\b(skit|interlude|intro|outro|reaction|interview|podcast|trailer|teaser|behind the scenes|full album|compilation|live)\b/i);
const isAudio=t=>/ - Topic$/i.test(t.ch||'')||/official audio|lyrics?|visuali[sz]er|\baudio\b/i.test(t.title);
const NOSKIP=/laho|amapiano|afrobeats|dancehall|remix|club|banger|sped up|trap|drill/i;
const noSkip=t=>NOSKIP.test(t.title||'');
/* INTRO SKIP: one rule for every place a song starts.
   1 your saved start  2 off  3 manual seconds  4 marked non-music part of the video (SponsorBlock)  5 the seconds box, for songs that look like videos
   (mixer.js puts the AI's listening result between 4 and 5). */
const playId=id=>(vidOn&&window.vidAlias&&window.vidAlias[id])||id;   /* video mode plays the official video: another id, another intro */
const SB={},sbAsked={};
function sbLookup(id){
  if(!id||sbAsked[id])return;sbAsked[id]=1;
  fetch('https://sponsor.ajay.app/api/skipSegments?videoID='+encodeURIComponent(id)+'&categories='+encodeURIComponent('["music_offtopic","intro"]'))
    .then(r=>{if(r.status===404)return[];if(!r.ok)throw 0;return r.json()})
    .then(list=>{let end=0;list.map(x=>x.segment).sort((a,b)=>a[0]-b[0]).forEach(([a,b])=>{if(a<=end+3)end=Math.max(end,b)});SB[id]=Math.min(end,180)})
    .catch(()=>{setTimeout(()=>delete sbAsked[id],60000)});
}
function markedStart(t){
  const id=playId(t.id);
  if(!vidOn&&window.CatalogURL&&window.CatalogURL(t.id))return 0;   /* catalog MP3: video markings do not apply */
  sbLookup(id);return SB[id]||0;
}
const skipManual=()=>$('skipmode').value==='manual';
const skipSecs=()=>Math.max(0,+$('vidskip').value||0);
function startFor(t){
  if(learned[t.id]!=null)return learned[t.id];
  if(!djOn||!$('smart').checked)return 0;
  if(skipManual())return skipSecs();
  const m=markedStart(t);if(m)return m;
  if(!t.ch||isAudio(t)||noSkip(t))return 0;
  return skipSecs();
}

let vidOn=false;
function lowData(){const m=$('ds').value;if(m==='on')return true;if(m==='off')return false;return MOB||(navigator.hardwareConcurrency||8)<=4||(navigator.deviceMemory||8)<=4||!!NC.saveData||/(^|-)(2g|3g)$/.test(NC.effectiveType||'')||NC.type==='cellular'}
function qLevel(){if(!vidOn)return{w:356,h:200,q:'tiny'};if(lowData())return{w:480,h:270,q:'medium'};return(navigator.hardwareConcurrency||8)>=8?{w:1920,h:1080,q:'hd1080'}:{w:1280,h:720,q:'hd720'}}
function applyQ(p){try{p.setPlaybackQuality(qLevel().q)}catch(e){}}
function layoutDecks(){
  const r=document.querySelector('.vwrap').getBoundingClientRect(),L=qLevel();
  let w=L.w,h=L.h,s=1;
  if(!w){w=Math.max(r.width,r.height*16/9);h=w*9/16}else if(vidOn)s=Math.max(r.width/w,r.height/h);
  P.forEach(p=>{try{const f=p.getIframe();if(!f)return;f.style.setProperty('width',w+'px','important');f.style.setProperty('height',h+'px','important');f.style.transform=`translate(-50%,-50%) scale(${s})`;applyQ(p)}catch(e){}});
}
function setVideo(on){
  vidOn=on;$('box').classList.toggle('vid',on);
  $('bVid').innerHTML=(on?ICON.vid:ICON.aud)+'<span>'+(on?'Audio only':'Video')+'</span>';$('bVid').classList.toggle('on',on);
  layoutDecks();
  if(on&&lowData()&&!$('box').classList.contains('fs'))say('Low data video is on to save your data.',[['Sharper video',()=>{$('ds').value='off';saveSet();layoutDecks()}]],6500);
}
$('bVid').onclick=()=>setVideo(!vidOn);
new ResizeObserver(()=>layoutDecks()).observe($('box'));

const box=$('box');let fsT;
function wakeFS(){box.classList.remove('idle');clearTimeout(fsT);fsT=setTimeout(()=>box.classList.add('idle'),3200)}
['pointermove','pointerdown','touchstart'].forEach(e=>box.addEventListener(e,wakeFS,{passive:true}));
function enterFS(){
  if(!vidOn)setVideo(true);
  box.classList.add('fs');wakeFS();
  try{(box.requestFullscreen||box.webkitRequestFullscreen||(()=>{})).call(box)}catch(e){}
  setTimeout(layoutDecks,200);
  if(lowData())say('Low data video. Tap for a sharper picture.',[['Sharper video',()=>{$('ds').value='off';saveSet();layoutDecks()}]],6000);
}
function exitFS(){box.classList.remove('fs','idle');try{if(document.fullscreenElement)document.exitFullscreen()}catch(e){}setTimeout(layoutDecks,200)}
$('bFS').innerHTML=ICON.full+'<span>Full screen</span>';
$('bFS').onclick=()=>box.classList.contains('fs')?exitFS():enterFS();
$('fexit').onclick=exitFS;
document.addEventListener('fullscreenchange',()=>{if(!document.fullscreenElement&&box.classList.contains('fs'))exitFS()});

let toastT;
function say(msg,acts=[],ms=4500){
  const t=$('toast');t.innerHTML='';const s=document.createElement('span');s.textContent=msg;t.appendChild(s);
  acts.forEach(([l,f])=>{const b=document.createElement('button');b.textContent=l;b.onclick=()=>{f();t.classList.remove('show')};t.appendChild(b)});
  t.classList.add('show');clearTimeout(toastT);toastT=setTimeout(()=>t.classList.remove('show'),ms);
}

window.onYouTubeIframeAPIReady=()=>{
  ['pA','pB'].forEach((id,i)=>{P[i]=new YT.Player(id,{width:'100%',height:'100%',playerVars:{playsinline:1,controls:0,rel:0,disablekb:1,iv_load_policy:3,fs:0},events:{
    onReady:()=>{ready++;layoutDecks();if(ready===2&&pending){const f=pending;pending=null;f()}},
    onStateChange:e=>{
      if(e.data===1||e.data===5)applyQ(e.target);
      if(e.data===1&&fd&&P[fd.inn]===e.target)fd.innPlaying=true;
    },
    onError:e=>{
      if(running&&!fading&&P[active]===e.target)mixNow(1,1);
      else if(fd&&fd.phase==='wait'&&P[fd.inn]===e.target){fd=null;fading=false;idx=pre?pre.i:idx;pre=null;render();warmNext()}
      else if(pre&&!fading&&P[pre.inn]===e.target){idx=pre.i;pre=null;warmNext()}
    }}})});
};
const _vs=[[-1,0],[-1,0]];
const vol=(i,v)=>{const r=Math.round(v),n=Date.now(),s=_vs[i];if(s&&s[0]===r&&n-s[1]<400)return;if(s){s[0]=r;s[1]=n}try{P[i].setVolume(r)}catch(e){}};   /* same value again within 0.4 s: nothing to send */

/* ---- crossfade helpers shared by app.js, decks.js, catalog.js and mixer.js ----
   xfCurve(t,dir): equal-power gain (0..1) with a smoothstep time shape. The incoming song creeps in quietly while the outgoing one is still full,
   the hand-over is quick in the middle, and the outgoing tail glides out. Both songs are loud together for the shortest possible time, which is
   what makes two kicks "knock".
   xfSweep(ctx,n,dir,F,delay,strong): the DJ filter work for one deck, scheduled on that deck's own audio clock (sample accurate).
     outgoing: bass leaves first (low shelf), then the top is rolled off (low-pass) so hats and snares of the old song stop fighting the new one.
     incoming: arrives without bass (low shelf + high-pass), the bass comes in only after the outgoing bass is gone (the swap).
   n = {lo:lowshelf, hp:highpass, lp:lowpass}. */
window.xfCurve=(t,dir)=>{t=Math.max(0,Math.min(1,t));const u=t*t*(3-2*t),a=u*Math.PI/2;return dir?Math.sin(a):Math.cos(a)};
window.xfSweep=function(c,n,dir,F,delay,strong){
  if(!c||!n||!n.lo||!n.hp||!n.lp)return false;
  try{
    const now=c.currentTime,t=now+Math.max(.005,delay||0),end=t+F+.05,top=Math.min(22000,c.sampleRate/2-50);
    const dB=strong?-30:-26,hpFrom=strong?420:260,lpTo=strong?650:1600;
    [n.lo.gain,n.hp.frequency,n.lp.frequency].forEach(p=>p.cancelScheduledValues(now));
    if(!dir){                                                         /* outgoing */
      n.hp.frequency.setValueAtTime(10,now);
      n.lo.gain.setValueAtTime(0,t);n.lo.gain.setValueAtTime(0,t+F*.08);n.lo.gain.linearRampToValueAtTime(dB,t+F*.48);
      n.lp.frequency.setValueAtTime(top,t);n.lp.frequency.setValueAtTime(top,t+F*.2);n.lp.frequency.exponentialRampToValueAtTime(lpTo,t+F*.95);
      n.lo.gain.setValueAtTime(0,end);n.lp.frequency.setValueAtTime(top,end);
    }else{                                                            /* incoming */
      n.lp.frequency.setValueAtTime(top,now);
      n.lo.gain.setValueAtTime(dB,now);n.lo.gain.setValueAtTime(dB,t+F*.5);n.lo.gain.linearRampToValueAtTime(0,t+F*.82);
      n.hp.frequency.setValueAtTime(hpFrom,now);n.hp.frequency.setValueAtTime(hpFrom,t+F*.5);n.hp.frequency.exponentialRampToValueAtTime(10,t+F*.85);
      n.hp.frequency.setValueAtTime(10,end);
    }
    return true;
  }catch(e){return false}
};
window.xfSweepReset=function(c,n){
  if(!c||!n||!n.lo)return;
  try{const t=c.currentTime,top=Math.min(22000,c.sampleRate/2-50);
    n.lo.gain.cancelScheduledValues(t);n.hp.frequency.cancelScheduledValues(t);n.lp.frequency.cancelScheduledValues(t);
    n.lo.gain.setTargetAtTime(0,t,.04);n.hp.frequency.setTargetAtTime(10,t,.04);n.lp.frequency.setTargetAtTime(top,t,.04)}catch(e){}
};
const op=(i,v)=>{if(window.vfxOp&&window.vfxOp(i,v))return;$(i?'dB':'dA').style.opacity=v};
const LITEQ=matchMedia('(pointer:coarse)').matches||innerWidth<=900;const thumb=id=>'https://i.ytimg.com/vi/'+id+(LITEQ?'/mqdefault.jpg':'/hqdefault.jpg');

let primed=[false,false];
function primeDeck(i){
  if(primed[i])return;primed[i]=true;
  try{vol(i,0);P[i].mute();P[i].playVideo();setTimeout(()=>{try{P[i].unMute()}catch(e){}},400)}catch(e){}
}

function mergePoint(t){
  const start=startFor(t);
  return{start,why:learned[t.id]!=null?'learned':start?'intro skipped':'plays from the start'};
}

function warmNext(dir=1,at=null){
  if(purgeBanned())try{render()}catch(e){}
  if(!queue.length)return;
  const inn=1-active;
  const i=at!=null?at:(idx+dir+queue.length)%queue.length;
  const t=queue[i];if(!t)return;
  if(pre&&pre.i===i&&!pre.failed)return;
  vol(inn,0);op(inn,0);
  st[inn]=startFor(t);deckVid[inn]=t.id;xt[inn]=0;sugg[inn]=0;
  try{
    P[inn].loadVideoById({videoId:t.id,startSeconds:st[inn]});
    primeDeck(inn);
  }catch(e){}
  pre={inn,i,ready:false,t0:Date.now(),primed:true};
  const mp=mergePoint(t);
  if(mp.start>0&&st[inn]<mp.start){
    st[inn]=mp.start;
    try{P[inn].seekTo(mp.start,true)}catch(e){}
  }
}
function prep(dir=1,at=null){warmNext(dir,at)}

function beginFade(f){
  if(fading||!pre)return;
  fading=true;f=f||fadeLen();
  const out=active,inn=pre.inn;idx=pre.i;
  const m=djOn?'blend':'none';          
  const style='crossfade';
  fd={out,inn,f,m,style,phase:'wait',t00:Date.now(),kick:Date.now(),innPlaying:false};
  fadeTimerOn();
  let tries=0;
  const kick=()=>{
    if(!fd||fd.phase!=='wait')return;
    try{P[inn].playVideo()}catch(e){}
    if(++tries<6)setTimeout(kick,180);
  };
  kick();
  onTrack();render();
}
const fxPool=()=>pads.filter(p=>p.s==='file'||p.s==='url'||p.s==='scratch');
function fadeEffects(x){
  const{out,inn,f,m}=x;
  if(m==='blend'){
    const mine=fxPool().filter(p=>p.s==='file');                      /* sounds you added yourself are played first, on every mix */
    if(mine.length){const pool=mine.filter(p=>p.id!==lastFx),pick=pool.length?pool:mine,p=pick[Math.random()*pick.length|0];lastFx=p.id;setTimeout(()=>firePad(p,true),f*300);return}
    if(Math.random()<.8){
      const pool=fxPool().filter(p=>p.id!==lastFx),p=pool[Math.random()*pool.length|0];
      if(p){lastFx=p.id;setTimeout(()=>firePad(p,true),f*300)}
    }
    return;
  }
  if(m!=='none')ac();
  if(m==='scratch')yScratch(x);
  if(m==='brake'){x.f=Math.min(f,1.6);[.8,.6,.4,.25].forEach((r,k)=>setTimeout(()=>yRate(out,r),k*120));setTimeout(()=>yRate(out,1),1900)}
  if(m.startsWith('pad:')){const p=pads.find(q=>q.id===m.slice(4));if(p)setTimeout(()=>firePad(p),f*300)}
  if(m==='backspin')yBackspin(x);
  if(m==='chiki')yChiki(x);
  if(m==='riser')S.riser(AC.currentTime,f);
  if(m==='horn')S.horn(AC.currentTime+f*.5);
}
const yRate=(i,r)=>{try{P[i].setPlaybackRate(r)}catch(e){}};
const yPos=i=>{try{return P[i].getCurrentTime()||0}catch(e){return 0}};
function ySeq(out,steps,rates){
  let pos=yPos(out),k=0;
  const run=()=>{if(k>=steps.length)return yRate(out,1);
    const[j,w]=steps[k],r=rates?rates[k]:1;k++;yRate(out,r);
    setTimeout(()=>{pos=Math.max(0,pos-j);try{P[out].seekTo(pos,true)}catch(e){}run()},w)};
  run();
}
function yBackspin(x){
  const steps=[[.45,100],[.45,100],[.4,110],[.35,125],[.3,145],[.22,170],[.15,200],[.1,240]];
  x.f=.7;x.t0=Date.now()+steps.reduce((a,s)=>a+s[1],0);
  ySeq(x.out,steps,[1.25,1.25,1.25,1,1,.9,.75,.6]);
}
function yChiki(x){
  const steps=[];for(let k=0;k<6;k++)steps.push([.3,150]);
  x.f=.9;x.t0=Date.now()+900;
  ySeq(x.out,steps,steps.map(()=>2));
}
function yScratch(x){
  const d=[.17,.15,.2,.11,.08,.08,.3],steps=d.map((v,i)=>[v*2*(i%2?1:1.1),v*1000]);
  x.f=1;x.t0=Date.now()+d.reduce((a,b)=>a+b,0)*1000;
  ySeq(x.out,steps,d.map(()=>2));
}
let _sf=0;
function stepFade(){
  const x=fd;if(!x)return;const now=Date.now();
  if(now-_sf<30)return;_sf=now;                  /* two timers drive this: never run it twice in the same instant */
  if(x.phase==='wait'){
    let ps=-9;try{ps=P[x.inn].getPlayerState()}catch(e){}
    if(ps===1||ps===3||ps===5){x.phase='fade';x.t0=now;fadeEffects(x);
      /* catalog decks: hand the whole volume curve to Web Audio (where available) so it is sample-smooth even if timers are throttled */
      try{const dl=Math.max(0,(x.t0-Date.now())/1000);P[x.out].__ramp&&P[x.out].__ramp(0,x.f,dl);P[x.inn].__ramp&&P[x.inn].__ramp(1,x.f,dl)}catch(e){}
      try{window.vfxStart&&window.vfxStart(x)}catch(e){}}
    else{
      if(now-x.kick>700){x.kick=now;try{P[x.inn].playVideo()}catch(e){}}
      if(now-x.t00>6000){
        try{P[x.inn].playVideo()}catch(e){}
        fd=null;fading=false;pre=null;hardStart();
      }
    }
    return;
  }
  const t=Math.max(0,Math.min(1,(now-x.t0)/(x.f*1000))),{out,inn}=x;
  const te=t*t*(3-2*t);                    /* te eases the PICTURE only */
  /* SOUND: one equal-power curve over the whole fade (old song glides down while the new one glides up, with no double easing).
     The 1.5 power makes it follow how loudness is heard, so neither song seems to jump in or drop out. */
  const SH=window.MIX_POW||1.5;
  let ov=100*window.xfCurve(t,0);
  if(x.style==='stutter'){
    const pulses=Math.max(3,Math.round(x.f/.45)),ph=(t*pulses)%1,duty=.62-.3*t;
    if(ph>=duty)ov=0;else ov=Math.max(ov,12*(1-t));
  }
  vol(out,ov);
  vol(inn,100*window.xfCurve(t,1));
  op(out,1-te);op(inn,te);
  if(t>=1){
    try{P[out].pauseVideo()}catch(e){}
    op(out,0);vol(out,0);vol(inn,100);active=inn;fading=false;pre=null;fd=null;
    try{window.vfxEnd&&window.vfxEnd()}catch(e){}
    wkRate();
    applyQ(P[inn]);
    setTimeout(()=>{if(running&&!fading)warmNext()},2500);
  }
}
function mixNow(f,dir=1){
  if(fading||!queue.length)return;
  if(paused){paused=false;try{P[active].playVideo()}catch(e){}render()}
  if(!pre||pre.i!==(idx+dir+queue.length)%queue.length)prep(dir);
  pre.want={f};
}
function mixTo(i,f=3){
  if(!queue.length)return;
  if(!running||fading){idx=i;pre=null;fd=null;fading=false;return hardStart()}
  if(paused){paused=false;try{P[active].playVideo()}catch(e){}render()}
  if(!pre||pre.i!==i)prep(0,i);
  pre.want={f};
}

const hueOf=id=>{let h=0;for(const c of id)h=(h*31+c.charCodeAt(0))>>>0;return h%360};
const setHue=h=>document.documentElement.style.setProperty('--h',h);
function accentFor(id){
  setHue(hueOf(id));
  const im=new Image();im.crossOrigin='anonymous';
  im.onload=()=>{try{
    if(!queue[idx]||queue[idx].id!==id)return;
    const c=document.createElement('canvas');c.width=c.height=24;const x=c.getContext('2d');x.drawImage(im,0,0,24,24);const d=x.getImageData(0,0,24,24).data,bins=new Array(12).fill(0);
    for(let i=0;i<d.length;i+=4){const r=d[i]/255,g=d[i+1]/255,b=d[i+2]/255,mx=Math.max(r,g,b),mn=Math.min(r,g,b),l=(mx+mn)/2;if(mx===mn)continue;const s=(mx-mn)/(1-Math.abs(2*l-1));if(l<.15||l>.88||s<.35)continue;
      let h=mx===r?((g-b)/(mx-mn)+6)%6:mx===g?(b-r)/(mx-mn)+2:(r-g)/(mx-mn)+4;h*=60;bins[Math.min(11,h/30|0)]+=s*(1-Math.abs(2*l-1))}
    const m=Math.max(...bins);if(m>1.5)setHue(bins.indexOf(m)*30+15);
  }catch(e){}};
  im.src=thumb(id);
}

function setNow(t){
  $('now').textContent=t.title;$('sub').textContent=t.ch||'';$('art').src=thumb(t.id);
  $('pimg').src=thumb(t.id);$('pbg').src=thumb(t.id);
  const n=names(t);$('ptitle').textContent=n.song||t.title;$('partist').textContent=n.art||t.ch||'';
  $('vt1').textContent=n.song||t.title;$('vt2').textContent=n.art||t.ch||'';
  document.title=t.title+' · Auto DJ';
}

function render(){
  purgeBanned();
  $('list').innerHTML=queue.map((t,i)=>`<li class="${i===idx?'on':''}" data-i="${i}"><img src="${thumb(t.id)}" alt="" loading="lazy" decoding="async"><span>${esc(t.title)}</span><div class="acts">
    <button data-r="${i}" title="Radio">${ICON.radio}</button>
    <button data-n="${i}" title="Play Next">↑</button>
    <button data-u="${i}" title="Move Up">˄</button>
    <button data-x="${i}" title="Not interested: never play this again">${ICON.x}</button>
  </div></li>`).join('');
  const on=$('list').querySelector('.on');if(on)$('list').scrollTop=on.offsetTop-$('list').clientHeight/2+20;
  const t=queue[idx];if(t&&running)setNow(t);
  const pl=paused||!running;$('pp').innerHTML=$('fpp').innerHTML=pl?ICON.play:ICON.pause;document.body.classList.toggle('still',pl);
  $('bLove').classList.toggle('on',!!(t&&loved[t.id]));
  flowSync();
}

$('list').onclick=e=>{
  const b=e.target.closest('button');if(b){
    e.stopPropagation();
    const i=+ (b.dataset.r || b.dataset.n || b.dataset.u || b.dataset.x);
    if(b.dataset.r!==undefined)return radioFrom(i);
    if(b.dataset.n!==undefined){
      if(i===idx)return;
      const [t]=queue.splice(i,1);
      const target = i<idx ? idx : idx+1;
      queue.splice(target,0,t);
      if(i<idx)idx--;
      pre=null;render();return;
    }
    if(b.dataset.u!==undefined){
      if(i<=0)return;
      [queue[i-1],queue[i]]=[queue[i],queue[i-1]];
      if(idx===i)idx--;
      else if(idx===i-1)idx++;
      pre=null;render();return;
    }
    if(b.dataset.x!==undefined){
      const t=queue[i];if(!t)return;
      banSong(t);
      say('Blocked: '+t.title+'. It will not come back.',[['Undo',()=>{unbanSong(t);render()}]],4500);
      if(i===idx){if(queue.length>1&&!fading)nextSong();return render()}   /* playing now: mix to the next song, then it is taken out of the list */
      queue.splice(i,1);
      if(i<idx)idx--;
      if(pre){if(i===pre.i)pre=null;else if(i<pre.i)pre.i--}
      render();return;
    }
  }
  const li=e.target.closest('li');if(li&&window.djRegion)djRegion.keep(queue[+li.dataset.i]);if(li&&+li.dataset.i!==idx)mixTo(+li.dataset.i,3);
};
const shuffle=a=>{for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const weave=lists=>{const out=[],seen=new Set();for(let i=0;;i++){let any=false;for(const l of lists)if(l[i]){any=true;if(!seen.has(l[i].id)){seen.add(l[i].id);out.push(l[i])}}if(!any)break}return out};
const busy=m=>{$('sub').textContent=m};
let lastFx='';let djOn=true;const fadeLen=()=>Math.max(.3,+(djOn?($('fade')||{}).value:($('pfade')||{}).value)||(djOn?8:4));
let srcMode='audio';const meta={};let radioOn=false,extending=false,extAt=0;
function setSrc(m){srcMode=m;document.querySelectorAll('#seg button').forEach(b=>b.classList.toggle('on',b.dataset.m===m));busy({audio:'Official audios only',video:'Official videos only',inst:'Instrumental versions only',any:'Any upload'}[m])}
document.querySelectorAll('#seg button').forEach(b=>b.onclick=()=>setSrc(b.dataset.m));
function setQueue(items){if(!items.length)return busy('No songs found.');queue=$('shuf').checked?shuffle(items):items;idx=0;hardStart()}

function hardStart(at){
  if(ready<2){pending=()=>hardStart(at);return say('Players are loading. Starting in a moment…')}
  if(queue.length&&isBanned(queue[idx])){                              /* a blocked song is never started: take the next one that is not blocked */
    let j=queue.findIndex((t,i)=>i>=idx&&!isBanned(t));if(j<0)j=queue.findIndex(t=>!isBanned(t));
    if(j<0){queue.length=0;idx=0;render();return say('Those songs are all on your blocked list.')}
    idx=j;
  }
  purgeBanned();
  ac();running=true;paused=false;fading=false;fd=null;pre=null;
  P.forEach(p=>p.stopVideo());
  active=0;vol(0,100);vol(1,0);op(0,1);op(1,0);xt=[0,0];sugg=[0,0];
  const t=queue[idx];st[0]=at!=null?at:startFor(t);deckVid[0]=t.id;
  P[0].loadVideoById({videoId:t.id,startSeconds:st[0]});
  onTrack();render();layoutDecks();
  if(IOS){primeDeck(0);primeDeck(1);}
  setTimeout(()=>{if(running&&!fading&&!pre)warmNext()},2500);
}
const strictLen=()=>{const e=$('strictlen');return !e||e.checked};   /* Settings: the set time always wins over taste / loved songs */
function limitFor(d,s,i){
  if(!djOn)return d;
  if(loved[deckVid[i]]&&$('lovefull').checked&&!strictLen())return d;
  if(xt[i]===Infinity)return d;
  const m=$('mode').value,a=d-s,base=m==='half'?s+a/2:m==='full'?d:s+(+$('sec').value||60);
  return Math.min(d,base+(xt[i]||0));
}

let wd=0,wdN=0,adSince=0,adStrike=0,adTold=0;const reloaded={};
function adAdvice(){      /* after 3 stuck songs in a row, say what helps */
  if(adStrike<3||Date.now()-adTold<600000)return;adTold=Date.now();
  say('YouTube keeps showing ads that block the songs. Signing in to YouTube Premium in this browser removes them. Songs from the music catalog never have ads.',[],10000);
}
function tick(){
  if(!running||ready<2)return;
  const now=Date.now();
  if(fd){stepFade();return}
  if(pre&&!pre.ready){
    let ns=-9;try{ns=P[pre.inn].getPlayerState()}catch(e){}
    if(ns===1||ns===3||ns===5){try{P[pre.inn].pauseVideo()}catch(e){}pre.ready=true}
    else if(now-pre.t0>9000&&!pre.retried){pre.retried=1;pre.t0=now;try{P[pre.inn].loadVideoById({videoId:queue[pre.i].id,startSeconds:st[pre.inn]})}catch(e){}}
    else if(now-pre.t0>9000&&pre.retried)pre.failed=1;
  }
  if(pre&&pre.want&&(pre.ready||now-pre.t0>4500)){beginFade(pre.want.f);return}
  if(paused)return;
  const p=P[active];let d=0,c=0,ps=-9;try{d=p.getDuration();c=p.getCurrentTime();ps=p.getPlayerState()}catch(e){return}
  /* YOUTUBE ADS: while an ad plays, the player reports the ad's id / length, not the song's. Wait for it quietly: no reloads (each reload asks for a NEW ad),
     no mixing out, no progress bar jumps. If an ad hangs for 40 s, move on to the next song instead of looping. */
  let isAd=false;try{const vd=p.getVideoData&&p.getVideoData(),want=deckVid[active],dd=durs[want];
    const al=window.vidAlias&&window.vidAlias[want];   /* video mode plays the official video of the song: another id, another length */
    isAd=!p.__cat&&!!(want&&((vd&&vd.video_id&&vd.video_id!==want&&vd.video_id!==al)||(!al&&dd>0&&d>0&&Math.abs(d-dd)>8)))}catch(e){}   /* a catalog file is never an ad */
  if(isAd&&ps!==0){
    if(!adSince){adSince=now;say('A YouTube ad is playing. Waiting for it to finish…',[],3500)}
    wd=0;wdN=0;
    if(now-adSince>40000){adSince=0;adStrike++;adAdvice();mixNow(1,1)}
    return;
  }
  if(adSince&&ps===1){adSince=0;adStrike=0}
  if(ps===1||ps===3){wd=0;wdN=0}
  else if(ps!==0){
    if(!wd)wd=now;
    else if(now-wd>2500){wd=now;wdN++;
      try{if(wdN===3&&!reloaded[deckVid[active]]){reloaded[deckVid[active]]=1;p.loadVideoById({videoId:deckVid[active],startSeconds:Math.max(st[active]||0,c)})}else p.playVideo()}catch(e){}   /* ONE reload per song, never a loop */
      if(wdN>=7){wdN=0;adStrike++;adAdvice();mixNow(1,1)}}
  }
  if(!d)return;
  const s=st[active]||0,L=limitFor(d,s,active),f=Math.max(.3,Math.min(fadeLen(),(L-s)/2)),ended=ps===0;
  if(!scrub){
    const fr=c/d*100;$('prog').style.width=fr+'%';$('knob').style.left=fr+'%';$('tc').textContent=fmt(c);$('td').textContent=fmt(d);
    $('fprog').style.width=fr+'%';$('ftime').textContent=fmt(c)+' / '+fmt(d);
    const mk=$('mixmk');if(djOn&&L<d-1.5){mk.style.display='block';mk.style.left=((L-f)/d*100)+'%'}else mk.style.display='none';
  }
  $('bPlus').classList.toggle('on',(xt[active]||0)>0&&xt[active]!==Infinity);$('bFull').classList.toggle('on',!!(xt[active]===Infinity||(djOn&&loved[deckVid[active]]&&$('lovefull').checked)));
  /* any list (Top 10, a mix, a playlist...) carries on as a radio when it is nearly finished, so it never loops back to songs already played */
  if(!radioOn&&!extending&&$('endless').checked&&queue.length>=2&&queue.length-idx<=4&&now-extAt>20000&&queue[idx]){radioOn=true;radioSeed=queue[idx]}
  if(radioOn&&!extending&&queue.length-idx<=4&&now-extAt>20000)extendRadio();
  const rem=L-f-c;
  if(djOn&&$('sugg').checked&&!sugg[active]&&L<d-2&&rem<=12&&rem>3&&xt[active]!==Infinity&&!pre?.want){
    sugg[active]=1;say('Enjoying this one? Keep it going.',[['Play full song',setFull],['+30s',()=>extend(30)]],9000);
  }
  if(!pre&&(c>=L-f-10||ended))warmNext();
  if(pre&&(ended||c>=d-.8||(c>=L-f&&(pre.ready||pre.failed||c>=L-f+1.5))))beginFade(f);
}
/* BATTERY: nothing wakes the phone 25-45 times a second any more. A 4 Hz timer watches the song; the fast 40 ms timer (the picture and volume curve) exists only while two songs
   are trading places. A tiny worker thread keeps the mix on time with the screen off: it ticks 4 times a second while hidden, fast only during a mix, and is silent when the screen is on. */
let fadeTimer=0,wk=null;
function wkRate(){try{if(wk)wk.postMessage(document.hidden?(fd?50:250):(fd?100:0))}catch(e){}}
function fadeTimerOn(){
  if(!fadeTimer)fadeTimer=setInterval(()=>{if(!fd){clearInterval(fadeTimer);fadeTimer=0;wkRate();return}stepFade()},40);
  wkRate();
}
(function startBeat(){
  setInterval(tick,250);
  try{wk=new Worker(URL.createObjectURL(new Blob(['let t=0;onmessage=e=>{clearInterval(t);t=0;if(e.data>0)t=setInterval(()=>postMessage(0),e.data)}'],{type:'text/javascript'})));
    wk.onmessage=()=>{if(fd){stepFade();return}tick()};wkRate()}catch(e){}
  document.addEventListener('visibilitychange',()=>{tick();wkRate();if(!document.hidden)layoutDecks()});
})();
setInterval(()=>{if(running)saveQ()},10000);

function extend(n){if(!running||fading)return say('Wait for the mix to finish, then try again.');xt[active]=(xt[active]||0)+n;say('Playing '+n+' seconds longer',[],2200)}
function setFull(){if(!running||fading)return;xt[active]=xt[active]===Infinity?0:Infinity;say(xt[active]===Infinity?'This song will play in full':'Back to the normal length',[],2200)}
function love(){
  const t=queue[idx];if(!t)return;
  loved[t.id]?delete loved[t.id]:loved[t.id]=1;
  LS.set('adjLoved',loved);render();
  say(loved[t.id]?'Loved. It will always play in full.':'Removed from loved',[],2400);
}
$('bPlus').onclick=()=>extend(30);$('bFull').onclick=setFull;$('bLove').onclick=love;
$('bBan').onclick=()=>{const t=queue[idx];if(!t)return;banSong(t);say('Blocked: '+t.title+'. It will not come back.',[['Undo',()=>{unbanSong(t);render()}]],4500);if(queue.length>1&&!fading)nextSong();else render()};
$('banOpen').onclick=()=>{const l=$('banList');l.hidden=!l.hidden;banDraw()};
$('banList').onclick=e=>{const b=e.target.closest('button[data-u]');if(b)unbanSong(b.dataset.u)};
banDraw();
$('bAdd').onclick=()=>{
  const t=queue[idx];if(!t)return;
  if(!myList.some(x=>x.id===t.id)){
    myList.push({id:t.id,title:t.title,ch:t.ch||''});
    LS.set('adjMyList',myList);
    say('Added to My Playlist',[],2000);
  }else{
    say('Already in My Playlist',[],2000);
  }
};

function onTrack(){
  const t=queue[idx];if(!t)return;
  accentFor(t.id);setNow(t);
  const n=names(t),k=(n.art||t.ch||'').slice(0,40);
  if(k){const h=LS.get('adjHist',{});h[k]=(h[k]||0)+1;const ks=Object.keys(h);if(ks.length>80){ks.sort((a,b)=>h[a]-h[b]).slice(0,20).forEach(x=>delete h[x])}LS.set('adjHist',h)}
  const rc=LS.get('adjRecent',[]).filter(x=>x.id!==t.id);rc.unshift({id:t.id,title:t.title,ch:t.ch||''});LS.set('adjRecent',rc.slice(0,12));
  saveQ();
  if('mediaSession' in navigator){
    try{navigator.mediaSession.metadata=new MediaMetadata({title:n.song||t.title,artist:n.art||t.ch||'Auto DJ',artwork:[{src:thumb(t.id),sizes:'480x360',type:'image/jpeg'}]});
    navigator.mediaSession.setActionHandler('play',togglePause);navigator.mediaSession.setActionHandler('pause',togglePause);
    navigator.mediaSession.setActionHandler('nexttrack',()=>nextSong());navigator.mediaSession.setActionHandler('previoustrack',prevSong)}catch(e){}
  }
}
function saveQ(){
  if(!queue.length)return;let c=0;try{c=P[active].getCurrentTime()||0}catch(e){}
  const a=Math.max(0,idx-5);
  LS.set('adjQ',{q:queue.slice(a,idx+60).map(({id,title,ch})=>({id,title,ch})),i:idx-a,t:Math.floor(c),radio:radioOn});
}

function goSong(dir){
  if(!running||!queue.length)return;
  if(fading){
    const n=queue.length;
    idx=dir<0?Math.max(0,idx-1):(idx+1)%n;pre=null;fd=null;fading=false;return hardStart();
  }
  if(dir<0&&idx<=0){try{P[active].seekTo(st[active]||0,true)}catch(e){}return}
  mixNow(Math.min(fadeLen(),dir<0?3:4),dir);
}
function prevSong(){
  if(!running)return;
  let c=0;try{c=P[active].getCurrentTime()}catch(e){}
  if(djOn&&!fading&&c-(st[active]||0)>5)P[active].seekTo(st[active]||0,true);
  else goSong(-1);
}
const nextSong=()=>goSong(1);
$('skip').onclick=$('fnext').onclick=nextSong;
$('prev').onclick=$('fprev').onclick=prevSong;
function togglePause(){
  if(!queue.length)return showHome();
  if(!running)return hardStart();
  paused=!paused;try{paused?P[active].pauseVideo():P[active].playVideo()}catch(e){}render();
  if('mediaSession' in navigator)try{navigator.mediaSession.playbackState=paused?'paused':'playing'}catch(e){}
}
$('pp').onclick=$('fpp').onclick=togglePause;

$('mark').onclick=()=>{
  if(!running)return;const id=deckVid[active];if(!id)return;const c=Math.floor(P[active].getCurrentTime());
  learned[id]=c;try{localStorage.setItem('adjLearn',JSON.stringify(learned))}catch(e){}
  say('Saved: this song will start at '+fmt(c)+' from now on');
};
$('jump').onclick=()=>{if(running&&!fading)P[active].seekTo(P[active].getCurrentTime()+10,true)};

let scrub=false;
function mkScrub(bar,prog,knob){
  const fr=e=>{const r=bar.getBoundingClientRect();return Math.max(0,Math.min(1,(e.clientX-r.left)/r.width))};
  const show=e=>{const f=fr(e),d=running?(P[active].getDuration()||0):0;prog.style.width=f*100+'%';if(knob)knob.style.left=f*100+'%';$('tc').textContent=fmt(f*d)};
  bar.onpointerdown=e=>{if(!running||fading)return;scrub=true;try{bar.setPointerCapture(e.pointerId)}catch(_){}show(e)};
  bar.onpointermove=e=>{if(scrub)show(e)};
  bar.onpointerup=e=>{if(!scrub)return;scrub=false;try{const d=P[active].getDuration();P[active].seekTo(fr(e)*d,true)}catch(_){}};
  bar.onpointercancel=()=>{scrub=false};
}
mkScrub($('pbar'),$('prog'),$('knob'));mkScrub($('fbar'),$('fprog'),null);

/* ---- multi-key YouTube API access ---- */
const KEY_OK=k=>/^AIza[\w-]{30,}$/.test(k);
const keyPool=()=>[...new Set([...API_KEYS,...String($('key').value||'').split(/[\s,;]+/)].map(x=>x.trim()).filter(KEY_OK))];   // the 3 keys above + any pasted in the key box (comma separated)
const ptDay=()=>{try{return new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'}).format(new Date())}catch(e){return new Date().toISOString().slice(0,10)}};   // Google's quota resets at midnight Pacific
const keyDead=()=>{try{return JSON.parse(localStorage.getItem('ykdead')||'{}')}catch(e){return{}}};
const markDead=k=>{const d=keyDead(),t=ptDay();Object.keys(d).forEach(x=>{if(d[x]!==t)delete d[x]});d[k]=t;try{localStorage.setItem('ykdead',JSON.stringify(d))}catch(e){}};
const errWhy=j=>{const e=j&&j.error;return(e&&e.errors&&e.errors[0]&&e.errors[0].reason)||''};
const isQuota=j=>/quotaExceeded|dailyLimitExceeded/.test(errWhy(j))||/exceeded your .*quota/i.test((j&&j.error&&j.error.message)||'');
const isKeyBad=j=>isQuota(j)||/keyInvalid|ipRefererBlocked|accessNotConfigured/.test(errWhy(j))||/API key not valid|API_KEY_INVALID|API key expired/i.test(JSON.stringify((j&&j.error)||''));
const isBurst=j=>/rateLimitExceeded|userRateLimitExceeded/.test(errWhy(j));      // too many calls per second: try another key for this call only
window.ytKeys={status:()=>{const d=keyDead(),t=ptDay();return keyPool().map((k,i)=>({key:i+1,ends:'…'+k.slice(-4),usedUpToday:d[k]===t}))},reset:()=>{try{localStorage.removeItem('ykdead')}catch(e){}}};
async function yt(path){
  const url=path=>'https://www.googleapis.com/youtube/v3/'+path;
  if(token){
    const r=await fetch(url(path),{headers:{Authorization:'Bearer '+token}});
    const j=await r.json();
    if(!j.error)return j;
    if(!isQuota(j)||!keyPool().length){token=null;$('auth').textContent='Session ended. Sign in again.';if(CLIENT_ID)$('s2').style.display='';throw new Error(j.error.message)}
    /* the signed-in account's quota is used up: stay signed in and carry on with the API keys below */
  }
  const pool=keyPool();
  if(!pool.length)throw new Error('Paste a YouTube API key first (Guest mode).');
  const skip=new Set(),dead=keyDead();let last=null,burned=0;
  for(;;){
    const live=pool.filter(k=>dead[k]!==ptDay()&&!skip.has(k));
    if(!live.length){
      /* every key is finished: start again from key 1, same order (1, 2, 3, then 1 ...). At most one new round per minute, so a day with no quota left does not hammer Google. */
      if(pool.length&&(!window.__ytLapAt||Date.now()-window.__ytLapAt>60000)){
        window.__ytLapAt=Date.now();try{localStorage.removeItem('ykdead')}catch(e){}
        Object.keys(dead).forEach(x=>delete dead[x]);skip.clear();
        try{say('All YouTube keys were used up. Trying key 1 again.',[],4000)}catch(e){}
        continue;
      }
      break;
    }
    const key=live[0],r=await fetch(url(path)+'&key='+encodeURIComponent(key));
    const j=await r.json();
    if(!j.error)return j;
    last=j;
    if(isBurst(j)){skip.add(key);continue}
    if(isKeyBad(j)){
      markDead(key);dead[key]=ptDay();burned++;
      const next=pool.find(k=>dead[k]!==ptDay()&&!skip.has(k));
      try{say(isQuota(j)?'YouTube key '+(pool.indexOf(key)+1)+' used up its daily quota.'+(next?' Switched to key '+(pool.indexOf(next)+1)+'.':''):'YouTube key '+(pool.indexOf(key)+1)+' was rejected.'+(next?' Switched to key '+(pool.indexOf(next)+1)+'.':''),[],4500)}catch(e){}
      continue;
    }
    throw new Error(j.error.message);                                              // any other error: same as before
  }
  if(burned)throw new Error('All '+pool.length+' YouTube API keys are used up or rejected for today. Quota resets at midnight Pacific Time. Add another key (different Google Cloud project) to keep going.');
  throw new Error((last&&last.error&&last.error.message)||'YouTube API is busy, try again in a moment.');
}
const dec=s=>{const t=document.createElement('textarea');t.innerHTML=s;return t.value};
const OFFV=/official (music )?video|music video|\(official\)/i,OFFA=/official audio|\(audio\)|audio only|\| audio/i;
const MAXSEC=(()=>{try{const c=+JSON.parse(localStorage.getItem('adjRadioCfg')||'{}').maxSec;return c>0?c:300}catch(e){return 300}})(),durs={};
const isoSec=d=>{const m=/^P(?:(\d+)D)?T?(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(d||'');return m?(+m[1]||0)*86400+(+m[2]||0)*3600+(+m[3]||0)*60+(+m[4]||0):0};
async function onlyShort(items){
  const need=[...new Set(items.map(t=>t.id).filter(id=>durs[id]==null))];
  for(let i=0;i<need.length;i+=50){
    try{const j=await yt('videos?part=contentDetails&id='+need.slice(i,i+50).join(','));
      j.items.forEach(v=>durs[v.id]=isoSec(v.contentDetails&&v.contentDetails.duration));
    }catch(e){return items}
  }
  return items.filter(t=>durs[t.id]==null||(durs[t.id]>0&&durs[t.id]<=MAXSEC));
}
async function search(q,n=10,order){
  const sfx={audio:' official audio',video:' official video',inst:' instrumental',any:''}[srcMode];
  const j=await yt('search?part=snippet&type=video&videoCategoryId=10&videoEmbeddable=true&maxResults=50'+(order?'&order='+order:'')+'&q='+encodeURIComponent(q+sfx));
  let all=j.items.map(i=>({id:i.id.videoId,title:dec(i.snippet.title),ch:dec(i.snippet.channelTitle),chId:i.snippet.channelId}));
  if(srcMode==='any')return (await onlyShort(all)).slice(0,n);
  all=all.filter(t=>!BAD.test(t.title));
  all=await onlyShort(all);
  if(srcMode==='inst')return all.filter(t=>/instrumental/i.test(t.title)).slice(0,n);
  const isA=t=>/ - Topic$/i.test(t.ch)||OFFA.test(t.title)||(/\baudio\b/i.test(t.title)&&!OFFV.test(t.title));
  const isV=t=>OFFV.test(t.title)&&!OFFA.test(t.title);
  let r=all.filter(srcMode==='audio'?isA:isV);
  if(r.length<Math.min(n,4))r=r.concat(all.filter(t=>!r.includes(t)));
  return r.slice(0,n);
}
async function playQs(qs){
  if(!qs.length)return alert('Type some artists and/or pick genres.');
  try{busy('Finding songs…');$('home').classList.remove('open');const per=Math.max(6,Math.min(15,50/qs.length|0));const found=weave(await Promise.all(qs.map(q=>(window.smartSearch&&/ songs$/.test(q))?window.smartSearch(q.replace(/ songs$/,''),per).catch(()=>search(q,per)):search(q,per))));if(window.djRegion)found.forEach(djRegion.keep);setQueue(found);radioOn=$('endless').checked}catch(e){alert(e.message)}
}
$('go').onclick=()=>playQs([...$('artists').value.split(',').map(s=>s.trim()).filter(Boolean).map(s=>s+' songs'),...[...document.querySelectorAll('.chip.on')].map(c=>c.dataset.q)]);

/* one tidy description of a song, so the same song from two uploads counts as one */
function normSeed(t){
  const n=names(t),ch=(t.ch||'').replace(/ - Topic|VEVO|Official/ig,'').trim(),art=(n.art||ch).trim(),song=(n.song||t.title||'').replace(/\s*\b(ft\.?|feat\.?|featuring)\b.*$/i,'').trim();
  const arts=art.split(/\s*(?:,|&|\bx\b|\bft\.?|\bfeat\.?|\bfeaturing\b)\s*/i).filter(Boolean),ak=artKey(arts[0]||art);
  const sk=song.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
  return{art:arts[0]||art,arts,ak,song,title:t.title||'',key:ak+'|'+(sk||t.id)};
}
const GEN=['afrobeats','afrobeat','afropop','afroswing','amapiano','uk drill','drill','grime','hip hop','rap','trap','r&b','dancehall','reggae','pop','house','gospel','highlife','gengetone','bongo flava','lo-fi','soul','jazz','rock','latin','reggaeton','k-pop'];
const REG=['nigerian','naija','ghana','uk','south africa','kenya','tanzania','jamaica'];
const wordIn=(x,h)=>new RegExp('(^|[^a-z])'+x.replace(/[-&]/g,'\\$&')+'([^a-z]|$)').test(h);
const artistKey=t=>(t.ch||'').toLowerCase().replace(/ - topic|vevo|official|music/g,'').trim()||t.id;
async function details(ids){
  const j=await yt('videos?part=snippet,topicDetails&id='+ids.join(','));
  return j.items.map(i=>({id:i.id,title:dec(i.snippet.title),ch:dec(i.snippet.channelTitle),chId:i.snippet.channelId,tags:(i.snippet.tags||[]).map(x=>x.toLowerCase()),
    topics:((i.topicDetails&&i.topicDetails.topicCategories)||[]).map(u=>decodeURIComponent(u.split('/').pop()).replace(/_/g,' ').toLowerCase().replace(/ music$/,'')),desc:(i.snippet.description||'').slice(0,400)}));
}
async function meta1(t){if(!meta[t.id]){try{const d=await details([t.id]);if(d[0])meta[t.id]=d[0]}catch(e){}}return meta[t.id]||{...t,tags:[],topics:[],desc:''}}
function names(t){
  const c=t.title.replace(/[\(\[].*?[\)\]]/g,'').replace(/official|video|audio|lyrics?|visuali[sz]er|\|.*$/ig,'').replace(/\s+/g,' ').trim();
  const p=c.split(/\s[-–]\s/),ch=(t.ch||'').replace(/ - Topic|VEVO|Official/ig,'').trim();
  const f=t.title.match(/(?:ft\.?|feat\.?|featuring)\s+([^()\[\],&|-]+)/i);
  return{art:p.length>1?p[0].trim():ch,song:p.length>1?p.slice(1).join(' ').trim():c,feat:f?[f[1].trim()]:[]};
}
function profile(m){
  const hay=[m.title,...m.tags,m.desc,...m.topics].join(' | ').toLowerCase();
  let g=GEN.filter(x=>wordIn(x,hay));g=g.filter(x=>!g.some(y=>y!==x&&y.includes(x))).slice(0,2);
  if(!g.length)g=m.topics.filter(x=>x&&!/^(music|entertainment|lifestyle|independent|knowledge|hobby)/.test(x)).slice(0,1);
  if(!g.length)g=[...document.querySelectorAll('.chip.on')].map(c=>c.textContent.toLowerCase()).slice(0,2);
  return{g,r:REG.filter(x=>wordIn(x,hay)).slice(0,1)};
}
function spread(list,cap=2){
  const by=new Map();list.forEach(t=>{const k=artistKey(t);if(!by.has(k))by.set(k,[]);by.get(k).push(t)});
  const out=[];for(let r=0;r<cap;r++){const round=[];by.forEach(a=>{if(a[r])round.push(a[r])});out.push(...shuffle(round))}
  return out;
}
const FAM={gospel:['gospel','christian','worship','praise','hillsong','ccm','church','jesus'],rock:['rock','metal','punk','grunge'],jazz:['jazz','classical','orchestra','blues'],latin:['latin','reggaeton','salsa','bachata'],kpop:['k-pop','kpop'],
  urban:['afrobeat','afrobeats','afropop','afroswing','amapiano','hip hop','hip-hop','rap','trap','drill','grime','r&b','rnb','soul','dancehall','reggae','pop','house','edm','highlife','gengetone','bongo flava','kidandali','lo-fi','electronic','dance']};
const famsOf=txt=>{const h=(txt||'').toLowerCase();return Object.keys(FAM).filter(k=>FAM[k].some(x=>wordIn(x,h)))};
const CTRY={UG:['Uganda','Ugandan',['Kenya','Tanzania']],KE:['Kenya','Kenyan',['Tanzania','Uganda']],TZ:['Tanzania','Tanzanian',['Kenya','Uganda']],NG:['Nigeria','Nigerian',['Ghana','South Africa']],GH:['Ghana','Ghanaian',['Nigeria']],
  ZA:['South Africa','South African',['Nigeria','Zimbabwe']],ZW:['Zimbabwe','Zimbabwean',['South Africa','Zambia']],ZM:['Zambia','Zambian',['Zimbabwe','Tanzania']],RW:['Rwanda','Rwandan',['Uganda','Burundi']],ET:['Ethiopia','Ethiopian',['Kenya']],
  GB:['UK','British',['Ireland']],US:['USA','American',['Canada']],CA:['Canada','Canadian',['USA']],AU:['Australia','Australian',['New Zealand']],JM:['Jamaica','Jamaican',['Trinidad']],IN:['India','Indian',['Pakistan']],BR:['Brazil','Brazilian',['Portugal']],KR:['Korea','Korean',['Japan']]};
const AFR=['UG','KE','TZ','GH','ZA','ZW','ZM','RW','ET'];
const artKey=s=>(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
const byArt=(t,a)=>a.length>2&&artKey((t.title||'')+(t.ch||'')).includes(a);
const isCollab=t=>/\b(feat\.?|ft\.?|featuring|with)\b|\sx\s|&/i.test(t.title||'');
const uniq=l=>{const s=new Set();return l.filter(t=>t&&!s.has(t.id)&&s.add(t.id))};
async function countryOf(ids){const o={};if(!ids.length)return o;try{const j=await yt('channels?part=snippet&id='+ids.join(','));j.items.forEach(x=>{if(x.snippet&&x.snippet.country)o[x.id]=x.snippet.country})}catch(e){}return o}
async function regionFor(m,artSongs){
  const ids=[...new Set([m.chId,...artSongs.map(t=>t.chId)].filter(Boolean))].slice(0,10),cs=await countryOf(ids),tally={};
  Object.entries(cs).forEach(([id,c])=>{if(CTRY[c])tally[c]=(tally[c]||0)+(id===m.chId?2:1)});
  const best=Object.keys(tally).sort((a,b)=>tally[b]-tally[a])[0];if(best)return best;
  const hay=[m.title,...(m.tags||[]),m.desc||'',...(m.topics||[])].join(' | ').toLowerCase();
  return Object.keys(CTRY).find(c=>wordIn(CTRY[c][0].toLowerCase(),hay)||wordIn(CTRY[c][1].toLowerCase(),hay))||'';
}
function composeRadio(P,max){
  const plan=[...'AACRARCRANRARCRNAR',...'SRSASCNSR'.repeat(4)],fb={A:'RSC',C:'AR',R:'SNA',N:'RS',S:'RN'},out=[];
  for(const k of plan){
    if(out.length>=max)break;
    for(const key of [k,...fb[k]]){const t=P[key].shift();if(t){out.push(t);break}}
  }
  return out;
}

// --- STRICT GENRE & TEMPERATURE FILTERING ---
async function radioPool(seed,m,ext){
  const nm=names(seed),art=artKey(nm.art),yr=new Date().getFullYear(),pr=profile(m);
  const fam=famsOf([m.title,...(m.tags||[]),...(m.topics||[]),m.desc||'',nm.art].join(' | '));
  
  // 1. Determine the exact genre to search (e.g., "amapiano", "gospel")
  let g=(pr.g[0]||'').trim();
  if(!g&&fam.includes('gospel'))g='gospel worship';
  if(!g)g='songs';

  const vary=x=>ext?x+' '+['new','best','top','popular','mix'][Math.random()*5|0]:x;
  
  // 2. Get artist hits and collaborations
  const [hits,collabs]=await Promise.all([search(vary(nm.art+' songs'),25,'viewCount').catch(()=>[]),search(vary(nm.art+' feat ft collaboration'),20).catch(()=>[])]);
  const mine=uniq([...hits,...collabs]).filter(t=>byArt(t,art));
  
  // 3. Determine the seed's region
  const rc=await regionFor(m,mine.filter(t=>!isCollab(t))), R0=CTRY[rc];
  
  // REGIONAL STRICTNESS LOGIC
  let hubQuery = null;
  if (R0) {
      if (['US', 'GB', 'CA', 'AU'].includes(rc) && (g.toLowerCase().includes('gospel') || g.toLowerCase().includes('worship'))) {
          hubQuery = 'Nigeria ' + g + ' hits'; 
      } 
  } else {
      if (g.toLowerCase().includes('gospel')) {
         hubQuery = 'Nigeria ' + g + ' hits';
      }
  }

  // 4. Build queries
  const qs=[
      R0&&vary(R0[0]+' '+g+' hits'), 
      R0&&vary(R0[1]+' '+g+' songs '+yr), 
      hubQuery, 
      vary(R0 ? 'songs like '+nm.song+' '+nm.art+' '+g+' '+R0[1] : 'songs like '+nm.song+' '+nm.art+' '+g), 
      vary(R0 ? 'best '+R0[1]+' '+g+' songs '+yr : 'best '+g+' songs '+yr)
  ];
  
  const res=await Promise.all(qs.map(q=>q?search(q,20).catch(()=>[]):Promise.resolve([])));
  const seen=new Set(queue.map(t=>t.id));seen.add(seed.id);
  const fresh=l=>uniq(l).filter(t=>!seen.has(t.id)&&!byArt(t,art));
  let Rg=fresh([...res[0],...res[1]]), Ng=fresh(res[2]), Sm=fresh([...res[3],...res[4]]);
  const taken=new Set([...Rg,...Ng].map(t=>t.id));Sm=Sm.filter(t=>!taken.has(t.id));
  
  // 5. Fetch metadata to verify genres
  const cand=uniq([...Rg,...Ng,...Sm]).map(t=>t.id).filter(id=>!meta[id]);
  for(let i=0;i<cand.length;i+=50){try{(await details(cand.slice(i,i+50))).forEach(x=>meta[x.id]=x)}catch(e){break}}
  
  // --- ENERGY & GENRE BOUNCER ---
  const HI=/remix|club|dance|party|banger|amapiano|afrobeat|dancehall|hype|trap|drill|bass|edm|house|hip.?hop|rap|turn up|bounce|gbedu|street|freestyle|praise|upbeat|fast|energetic|workout|jump/i;
  const LO=/slowed|acoustic|lo-?fi|sad|piano|ballad|chill|sleep|calm|unplugged|instrumental|reverb|romantic|love song|worship|gospel|down solo|soul|r&b|rnb|relax|soft|slow|ambient/i;
  const localEn = t => { const s = t ? (t.title||'') + ' ' + (t.ch||'') : ''; return (HI.test(s)?1:0) - (LO.test(s)?1:0); };

  const isGospelSeed = fam.includes('gospel') || g.toLowerCase().includes('gospel');
  const isAmapianoSeed = g.toLowerCase().includes('amapiano');
  const seedEnergy = localEn(m); 
  
  const okGenreAndTemp = t => {
      const x = meta[t.id];
      const hay = x ? [x.title, x.ch, x.desc, ...x.tags, ...x.topics].join(' ').toLowerCase() : (t.title + ' ' + t.ch).toLowerCase();
      
      // 1. Genre Check
      let genrePass = true;
      if (isGospelSeed) genrePass = FAM.gospel.some(w => wordIn(w, hay));
      else if (isAmapianoSeed) genrePass = wordIn('amapiano', hay) || wordIn('log drum', hay) || wordIn('yanos', hay);
      else if (fam.length > 0) {
          const G = famsOf(hay);
          if (G.length > 0) genrePass = G.some(k => fam.includes(k));
      }
      if (!genrePass) return false;

      // 2. Temperature / Energy Check
      const tEnergy = localEn(t);
      if (Math.abs(tEnergy - seedEnergy) >= 2) return false; // Reject major energy jumps (e.g. Soul to Hip Hop)
      
      return true;
  };

  // --- REGION BOUNCER ---
  let matchRegion = () => true;
  if (R0 && !ext) {
      const allCands = uniq([...Rg, ...Ng, ...Sm]);
      const chIds = [...new Set(allCands.map(t => t.chId).filter(Boolean))];
      const countries = await countryOf(chIds); 
      
      matchRegion = (t) => {
          if (!t.chId) return true; 
          const c = countries[t.chId];
          if (!c) return true; 
          
          if (['US', 'GB', 'CA', 'AU'].includes(rc)) {
              const isWestern = ['US', 'GB', 'CA', 'AU'].includes(c);
              const isHub = hubQuery && c === 'NG'; 
              return isWestern || isHub;
          }
          return c === rc; 
      };
  }

  // Apply both strict filters
  Rg=Rg.filter(t => okGenreAndTemp(t) && matchRegion(t));
  Ng=Ng.filter(t => okGenreAndTemp(t) && matchRegion(t));
  Sm=Sm.filter(t => okGenreAndTemp(t) && matchRegion(t));
  
  if(ext){
      const rec=new Set(queue.slice(Math.max(0,idx-8),idx+1).map(artistKey)),
      nr=l=>{const f=l.filter(t=>!rec.has(artistKey(t)));return f.length>=3?f:l};
      Rg=nr(Rg);Ng=nr(Ng);Sm=nr(Sm);
  }
  
  const A=mine.filter(t=>!isCollab(t)&&!seen.has(t.id) && okGenreAndTemp(t)),C=mine.filter(t=>isCollab(t)&&!seen.has(t.id) && okGenreAndTemp(t));
  
  return composeRadio({A,C,R:spread(Rg,2),N:spread(Ng,1).slice(0,6),S:spread(Sm,2)},40);
}

let radioSeed=null;
/* every song this radio has already queued or played: the refill never brings one of them back */
let radioHist=new Set();
const radioKey=t=>{try{return window.normSeed?normSeed(t).key:t.id}catch(e){return t.id}};
async function startRadio(seed,i=-1){
  radioSeed=seed;radioHist=new Set([seed.id]);busy('Building radio…');$('home').classList.remove('open');
  const rest=await radioPool(seed,await meta1(seed),false);
  if(radioSeed!==seed)return;   /* a newer pick replaced this one */
  if(!rest.length)return busy('Could not find similar songs. Try again.');
  const keep=running&&i>=0&&i===idx&&!fading;
  radioOn=true;queue=[seed,...rest];idx=0;pre=null;
  if(keep)render();else hardStart();
  busy('Radio: '+names(seed).song);
}
let extN=0;
async function extendRadio(){
  extending=true;extAt=Date.now();
  try{
    /* already played or queued: this radio's own history, the whole queue (played songs stay in it), and the app's listening history */
    let recent=[];try{recent=(JSON.parse(localStorage.getItem('adjRecent'))||[]).map(r=>r&&r.id).filter(Boolean)}catch(e){}
    const have=new Set([...queue.map(t=>t.id),...radioHist,...recent]),keys=new Set(queue.map(radioKey));
    const isNew=t=>t&&!have.has(t.id)&&!keys.has(radioKey(t));
    /* the FIRST song of the radio is the anchor: more songs are always similar to it, so the radio does not drift away from where it started.
       Only if that finds nothing new do we try the next songs from the start of the list (never the last / current one first). */
    const anchor=radioSeed||queue[0];
    const seeds=[anchor,anchor,...queue.slice(1,4)].filter(Boolean);
    let fresh=[];
    for(const seed of seeds){
      try{fresh=(await radioPool(seed,await meta1(seed),true)).filter(isNew)}catch(e){fresh=[]}
      if(fresh.length>=3)break;
    }
    fresh.forEach(t=>{have.add(t.id);keys.add(radioKey(t));radioHist.add(t.id);queue.push(t)});
    if(fresh.length)render();
  }catch(e){}finally{extending=false}
}
async function radioFrom(i){const t=queue[i];if(!t)return;try{await startRadio(t,i)}catch(e){alert(e.message)}}
$('radio').onclick=()=>queue.length&&radioFrom(idx);
if(!API_KEY)try{$('key').value=localStorage.getItem('ykey')||''}catch(e){}
$('key').oninput=()=>{try{localStorage.setItem('ykey',$('key').value.trim())}catch(e){}};
$('liked').onclick=()=>{
  const items=Object.keys(loved).map(id=>{
    const found = queue.find(q=>q.id===id);
    return found ? found : {id, title:'Loved Song', ch:''};
  });
  if(!items.length)return say('No liked songs yet');
  radioOn=false; setQueue(items);
  openSheet(null);
};
$('myList').onclick=()=>{
  if(!myList.length)return say('My Playlist is empty');
  radioOn=false; setQueue([...myList]);
  openSheet(null);
};
$('bMyList').onclick=()=>{
  if(!myList.length)return say('My Playlist is empty');
  radioOn=false; setQueue([...myList]);
  openSheet(null);
};
const vid=u=>(u.match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/)||[])[1];
async function playlistItems(id){
  let out=[],tok='';
  for(let k=0;k<3;k++){
    const j=await yt('playlistItems?part=snippet&maxResults=50&playlistId='+id+(tok?'&pageToken='+tok:''));
    j.items.forEach(i=>{const s=i.snippet;if(s&&s.resourceId&&!/^(Private|Deleted) video$/i.test(s.title))out.push({id:s.resourceId.videoId,title:dec(s.title),ch:dec(s.videoOwnerChannelTitle||s.channelTitle||'')})});
    tok=j.nextPageToken;if(!tok)break;
  }
  return await onlyShort(out);
}
async function addLinks(play){
  const txt=$('urls').value,lid=(txt.match(/[?&]list=([\w-]+)/)||[])[1],ids=[...new Set(txt.split(/[\s,]+/).map(vid).filter(Boolean))];
  if(!lid&&!ids.length)return alert('No valid YouTube or YouTube Music link found.');
  try{
    busy('Reading link…');
    if(lid){
      let items=[];try{items=await playlistItems(lid)}catch(e){}
      if(items.length){
        $('urls').value='';
        if(window.djRegion)items.forEach(djRegion.keep);
        if(play){queue=items;idx=0;radioOn=false;pre=null;hardStart();busy((djOn?'DJ is mixing this playlist by beat (':'Playing the playlist in its own order (')+items.length+' songs)')}
        else{queue=queue.concat(items);render();busy('Added '+items.length+' songs')}
        return;
      }
      if(!ids.length)return alert('That playlist could not be read. It may be private, or an automatic YouTube mix, which apps cannot open.');
      busy('YouTube’s own mix cannot be opened by apps. Building a similar radio from the song…');
    }
    const ms=await details(ids);if(!ms.length)return alert('That video could not be found.');
    ms.forEach(x=>meta[x.id]=x);const items=ms.map(x=>({id:x.id,title:x.title,ch:x.ch}));
    $('urls').value='';
    if(play)await startRadio(items[0]);else{queue=queue.concat(items);render();busy('Added '+items.length+' song(s)')}
  }catch(e){alert(e.message)}
}
$('rlink').onclick=()=>addLinks(true);$('addu').onclick=()=>addLinks(false);
$('signin').onclick=()=>{
  if(location.protocol==='file:')return alert('Sign-in cannot work when the file is opened directly.');
  const id=$('gid').value.trim();if(!id)return alert('Paste your Google OAuth Client ID first.');
  try{localStorage.setItem('gid',id)}catch(e){}
  if(!window.google)return alert('Google sign-in script did not load.');
  google.accounts.oauth2.initTokenClient({client_id:id,scope:'https://www.googleapis.com/auth/youtube.readonly',
    callback:r=>{if(r.access_token){token=r.access_token;window.onTok&&onTok(r);$('auth').textContent='Signed in ✓';$('setup').open=false;if(CLIENT_ID)$('s2').style.display='none'}else $('auth').textContent='Sign-in failed.'}}).requestAccessToken();
};

let AC,mg,eqF=[],convolver,wetGain,dryGain;
const EQ_FREQS=[60,230,910,3600,14000],EQ_IDS=['eq60','eq230','eq910','eq3600','eq14000'];
const EQ_PRESETS={flat:[0,0,0,0,0],rock:[5,3,-1,4,5],pop:[-1,2,5,4,2],jazz:[3,2,-1,2,4],classical:[4,2,-1,2,3],electronic:[6,4,0,2,5],theatre:[0,0,0,0,0]};
let eqState=Object.assign({p:'flat',g:[0,0,0,0,0]},LS.get('adjEQ',{}));
if(!Array.isArray(eqState.g)||eqState.g.length!==5)eqState.g=[0,0,0,0,0];
const saveEQ=()=>LS.set('adjEQ',eqState);
function ac(){
  if(!AC){
    AC=new(window.AudioContext||window.webkitAudioContext)();
    mg=AC.createGain();
    eqF=EQ_FREQS.map((fr,i)=>{const f=AC.createBiquadFilter();f.type='peaking';f.frequency.value=fr;f.Q.value=1;f.gain.value=eqState.g[i]||0;return f});
    convolver=AC.createConvolver();
    wetGain=AC.createGain();wetGain.gain.value=eqState.p==='theatre'?.35:0;
    dryGain=AC.createGain();dryGain.gain.value=1;
    /* the effects bus gets a soft limiter, so sounds can be properly loud without crackling */
    const lim=AC.createDynamicsCompressor();lim.threshold.value=-12;lim.knee.value=10;lim.ratio.value=14;lim.attack.value=.001;lim.release.value=.2;
    mg.connect(lim);
    let last=lim;eqF.forEach(f=>{last.connect(f);last=f});
    last.connect(dryGain);last.connect(convolver);
    convolver.connect(wetGain);
    dryGain.connect(AC.destination);wetGain.connect(AC.destination);
    const len=AC.sampleRate*2.5,buf=AC.createBuffer(2,len,AC.sampleRate);
    for(let c=0;c<2;c++){const d=buf.getChannelData(c);for(let i=0;i<len;i++)d[i]=(Math.random()*2-1)*Math.pow(1-i/len,2.5)}
    convolver.buffer=buf;
  }
  mg.gain.value=+$('fxv').value;
  if(AC.state!=='running')AC.resume();return AC;
}
/* the audio engine is woken by the very first tap / click / key and kept awake afterwards (phones put it to sleep and it would stay silent) */
['pointerdown','touchend','click','keydown'].forEach(ev=>addEventListener(ev,()=>{try{if(!AC||AC.state!=='running')ac()}catch(e){}},{passive:true,capture:true}));
document.addEventListener('visibilitychange',()=>{try{if(!document.hidden&&AC&&AC.state!=='running')AC.resume()}catch(e){}});
const eqTxt=v=>v>0?'+'+v:''+v;
function showEQ(){
  EQ_IDS.forEach((id,i)=>{$(id).value=eqState.g[i];$(id+'Val').textContent=eqTxt(eqState.g[i])});
  $('eqPreset').value=eqState.p;
}
function updateEQ(){
  if(AC){eqF.forEach((f,i)=>f.gain.value=eqState.g[i]);wetGain.gain.value=eqState.p==='theatre'?.35:0}
  saveEQ();
}
function applyPreset(p){
  if(EQ_PRESETS[p])eqState.g=EQ_PRESETS[p].slice();
  eqState.p=p;showEQ();updateEQ();
}
$('eqPreset').onchange=e=>{if(e.target.value==='custom'){eqState.p='custom';updateEQ()}else applyPreset(e.target.value)};
EQ_IDS.forEach((id,i)=>{
  $(id).oninput=e=>{eqState.g[i]=+e.target.value;eqState.p='custom';$(id+'Val').textContent=eqTxt(eqState.g[i]);$('eqPreset').value='custom';updateEQ()};
});
showEQ();

function nz(d){const b=AC.createBuffer(1,AC.sampleRate*d,AC.sampleRate),a=b.getChannelData(0);for(let i=0;i<a.length;i++)a[i]=Math.random()*2-1;const s=AC.createBufferSource();s.buffer=b;return s}
let OUT=null;const dst=()=>OUT||mg;
function env(node,t,a,d,pk){const g=AC.createGain();g.gain.setValueAtTime(.0001,t);g.gain.exponentialRampToValueAtTime(pk,t+a);g.gain.exponentialRampToValueAtTime(.0001,t+a+d);node.connect(g);g.connect(dst())}
function filt(type,f,q){const x=AC.createBiquadFilter();x.type=type;x.frequency.value=f;if(q)x.Q.value=q;return x}
let VOW=null;
function vowel(){
  if(VOW)return VOW;const sr=AC.sampleRate,n=sr*.7|0,b=AC.createBuffer(1,n,sr),a=b.getChannelData(0),r=AC.createBuffer(1,n,sr),ra=r.getChannelData(0);
  for(let k=1;k<=40;k++){const fr=k*150,amp=Math.exp(-Math.pow((fr-750)/280,2))+.7*Math.exp(-Math.pow((fr-1250)/350,2))+.15/k;for(let i=0;i<n;i++)a[i]+=amp*Math.sin(6.2832*fr*i/sr)}
  let mx=0;for(let i=0;i<n;i++){a[i]*=Math.min(1,i/200)*Math.min(1,(n-i)/400);mx=Math.max(mx,Math.abs(a[i]))}
  for(let i=0;i<n;i++){a[i]/=mx;ra[n-1-i]=a[i]}
  return VOW=[b,r];
}
const S={
  kick(t){const o=AC.createOscillator();o.frequency.setValueAtTime(160,t);o.frequency.exponentialRampToValueAtTime(40,t+.25);env(o,t,.005,.35,1);o.start(t);o.stop(t+.45)},
  snare(t){const n=nz(.3),f=filt('highpass',1200);n.connect(f);env(f,t,.002,.2,.7);n.start(t);const o=AC.createOscillator();o.type='triangle';o.frequency.value=190;env(o,t,.002,.12,.5);o.start(t);o.stop(t+.2)},
  hat(t){const n=nz(.1),f=filt('highpass',7000);n.connect(f);env(f,t,.001,.05,.4);n.start(t)},
  clap(t){const n=nz(.3),f=filt('bandpass',1500,1.2);n.connect(f);env(f,t,.003,.18,.9);n.start(t)},
  horn(t){[[0,.13],[.19,.13],[.38,.13],[.57,.95]].forEach(([o,d],k)=>[440,554,659].forEach((fr,j)=>{
    const os=AC.createOscillator(),f=filt('lowpass',3400);os.type='sawtooth';os.detune.value=(j-1)*9;
    os.frequency.setValueAtTime(fr,t+o);if(k===3)os.frequency.exponentialRampToValueAtTime(fr*.88,t+o+d);
    os.connect(f);env(f,t+o,.01,d,.2);os.start(t+o);os.stop(t+o+d+.05)}))},
  scratch(t){const[fw,rv]=vowel();let at=t;
    [[.17,1],[.15,0],[.2,1],[.11,0],[.08,1],[.08,0],[.3,1]].forEach(([d,f])=>{
      const s=AC.createBufferSource(),g=AC.createGain();s.buffer=f?fw:rv;
      s.playbackRate.setValueAtTime(.5,at);s.playbackRate.linearRampToValueAtTime(3.2,at+d*.5);s.playbackRate.linearRampToValueAtTime(.5,at+d);
      g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(.9,at+.012);g.gain.setValueAtTime(.9,at+d-.015);g.gain.linearRampToValueAtTime(.0001,at+d);
      s.connect(g);g.connect(dst());s.start(at,Math.random()*.15);s.stop(at+d+.02);at+=d})},
  backspin(t,d=1.4){d=Math.min(d,2);const n=nz(d+.1),f=filt('bandpass',4500,2.5);f.frequency.setValueAtTime(4500,t);f.frequency.exponentialRampToValueAtTime(180,t+d);n.connect(f);env(f,t,.04,d,.8);n.start(t);
    const o=AC.createOscillator(),lp=filt('lowpass',2400);o.type='sawtooth';o.frequency.setValueAtTime(1100,t);o.frequency.exponentialRampToValueAtTime(55,t+d);o.connect(lp);env(lp,t,.03,d,.28);o.start(t);o.stop(t+d+.1);
    const rv=vowel()[1];[0,.18,.38,.62].forEach((q,k)=>{const s=AC.createBufferSource(),g=AC.createGain();s.buffer=rv;s.playbackRate.setValueAtTime(3-k*.6,t+q);s.playbackRate.exponentialRampToValueAtTime(.4,t+q+.3);g.gain.value=.5;s.connect(g);g.connect(dst());s.start(t+q);s.stop(t+q+.32)})},
  chiki(t){const[fw,rv]=vowel();let at=t;
    for(let k=0;k<6;k++){const d=.15,s=AC.createBufferSource(),g=AC.createGain(),n=nz(.06),bf=filt('bandpass',2800,1.5);
      s.buffer=k%2?rv:fw;s.playbackRate.setValueAtTime(2,at);g.gain.setValueAtTime(.0001,at);g.gain.linearRampToValueAtTime(.8,at+.01);g.gain.setValueAtTime(.8,at+d-.02);g.gain.linearRampToValueAtTime(.0001,at+d);
      s.connect(g);g.connect(dst());s.start(at,.08);s.stop(at+d+.02);n.connect(bf);env(bf,at,.002,.05,.5);n.start(at);at+=d}
    S.hat(at);S.kick(at+.02)},
  riser(t,d){d=Math.min(d,8);const n=nz(d+.1),f=filt('bandpass',250,3);f.frequency.setValueAtTime(250,t);f.frequency.exponentialRampToValueAtTime(9000,t+d);n.connect(f);env(f,t,d,.05,.7);n.start(t);S.kick(t+d);const o=AC.createOscillator();o.frequency.setValueAtTime(70,t+d);o.frequency.exponentialRampToValueAtTime(30,t+d+.8);env(o,t+d,.01,.8,.9);o.start(t+d);o.stop(t+d+1)}
};
const DEF=[['kick','Kick'],['snare','Snare'],['hat','Hat'],['clap','Clap'],['horn','Air horn'],['scratch','DJ scratch'],['riser','Riser'],['backspin','Backspin'],['chiki','Chiki scratch']];
const CLIPS=[['wahala','Wahala','wahala.mp3'],['okayyy','Okayyy','okayyy.mp3'],['fire-baby','Fire baby','fire-baby.mp3'],['are-you-serious','Are you serious','are-you-serious.mp3']];
const clipUrls=u=>{const b=String(u).replace(/^\.?\/?sfx\//,'');return[...new Set([b,'sfx/'+b,u])]};
async function loadClip(p){
  if(p.s==='file')return AC.decodeAudioData(await(await fetch(localStorage.getItem('adjPad:'+p.id))).arrayBuffer());
  let err;for(const u of clipUrls(p.u)){try{const r=await fetch(u);if(!r.ok)throw new Error(r.status);return await AC.decodeAudioData(await r.arrayBuffer())}catch(e){err=e}}
  throw err;
}
const defPads=()=>DEF.map(([s,n])=>({id:s,n,s,v:1})).concat(CLIPS.map(([id,n,u])=>({id,n,s:'url',u,v:1})));
let pads=[],editing=false,editPad=null,replaceId=null,cache={};
try{pads=JSON.parse(localStorage.getItem('adjPads'))||defPads()}catch(e){pads=defPads()}
const savePads=()=>{try{localStorage.setItem('adjPads',JSON.stringify(pads))}catch(e){alert('Could not save (storage is full).')}};
if(!localStorage.getItem('adjPadsV2')){defPads().forEach(d=>{if(!pads.some(p=>p.id===d.id))pads.push(d)});try{localStorage.setItem('adjPadsV2','1')}catch(e){}savePads()}
async function firePad(p,quiet){
  ac();const hit=AC.createGain();hit.gain.value=p.v;hit.connect(mg);
  if(p.s==='file'||p.s==='url'){
    try{if(!cache[p.id])cache[p.id]=await loadClip(p);
      const s=AC.createBufferSource();s.buffer=cache[p.id];s.connect(hit);s.start()}catch(e){if(!quiet)alert('Could not play that sound.')}
  }else{OUT=hit;try{S[p.s](AC.currentTime+.01,2)}finally{OUT=null}}
}
function buildFx(){
  $('fx').innerHTML='<option value="blend">Smooth blend only</option>';return;
  const cur=$('fx').value;
  $('fx').innerHTML='<option value="smart">Smart (the DJ decides)</option><option value="random">Random</option><option value="none">None</option><option value="scratch">DJ scratch</option><option value="riser">Riser + drop</option><option value="horn">Air horn</option><option value="brake">Slow-down brake</option><option value="backspin">Backspin</option><option value="chiki">Chiki scratch (x2 back and forth)</option>'+pads.filter(p=>p.s==='file'||p.s==='url').map(p=>`<option value="pad:${p.id}">${esc(p.n)}</option>`).join('');
  $('fx').value=[...$('fx').options].some(o=>o.value===cur)?cur:'smart';
}
function drawPads(){
  $('pads').innerHTML='';
  pads.forEach((p,i)=>{
    const w=document.createElement('div');w.className='padw';
    const b=document.createElement('button');b.textContent=(i<9?(i+1)+' · ':'')+(p.s==='file'?'★ ':'')+p.n;b.onclick=()=>editing?openEd(p):firePad(p);w.appendChild(b);
    if(editing){const d=document.createElement('button');d.className='padx';d.textContent='×';d.title='Delete this sound';d.setAttribute('aria-label','Delete '+p.n);d.onclick=e=>{e.stopPropagation();killPad(p)};w.appendChild(d)}
    $('pads').appendChild(w);
  });
  buildFx();
  try{dispatchEvent(new Event('adj-pads'))}catch(e){}
}
/* delete a sound everywhere: the list, the saved file, the DJ's library, the manual deck */
function killPad(p){
  if(!p||!confirm('Delete "'+p.n+'"?'))return;
  try{localStorage.removeItem('adjPad:'+p.id)}catch(e){}
  delete cache[p.id];pads=pads.filter(x=>x.id!==p.id);if(lastFx===p.id)lastFx='';
  if(editPad&&editPad.id===p.id){editPad=null;$('padPanel').hidden=true}
  savePads();drawPads();
}
function openEd(p){editPad=p;$('padPanel').hidden=false;$('pn').value=p.n;$('pv').value=p.v;$('pt').textContent=p.s==='file'?'Your own sound':'Built-in sound'}
$('pn').oninput=()=>{if(editPad){editPad.n=$('pn').value||'Sound';savePads();drawPads()}};
$('pv').oninput=()=>{if(editPad){editPad.v=+$('pv').value;savePads()}};
$('ptest').onclick=()=>editPad&&firePad(editPad);
$('pdel').onclick=()=>killPad(editPad);
$('pdone').onclick=()=>{$('padPanel').hidden=true;editPad=null};
$('padEd').onclick=()=>{editing=!editing;$('padEd').classList.toggle('on',editing);$('padEd').textContent=editing?'Done editing':'Edit sounds';if(!editing){$('padPanel').hidden=true}drawPads()};
$('padAdd').onclick=()=>{replaceId=null;$('padFile').click()};
$('prep').onclick=()=>{if(editPad){replaceId=editPad.id;$('padFile').click()}};
$('padFile').onchange=e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;if(f.size>1.5e6)return alert('Please use a clip under 1.5 MB.');
  const r=new FileReader();
  r.onload=()=>{const id=replaceId||('c'+Date.now());
    try{localStorage.setItem('adjPad:'+id,r.result)}catch(err){return alert('Not enough storage for this sound.')}
    delete cache[id];
    if(replaceId){pads.find(x=>x.id===replaceId).s='file'}else pads.push({id,n:f.name.replace(/\.[^.]+$/,'').slice(0,18),s:'file',v:1});
    savePads();drawPads()};
  r.readAsDataURL(f);
};
$('padReset').onclick=()=>{if(!confirm('Restore the default sounds and remove your own?'))return;pads.forEach(p=>{try{localStorage.removeItem('adjPad:'+p.id)}catch(e){}});pads=defPads();cache={};savePads();drawPads();$('padPanel').hidden=true};
drawPads();

let bbT=null,bstep=0;
function bbStart(){
  clearInterval(bbT);$('bpmv').textContent=$('bpm').value;
  if(!$('bb').checked)return;ac();bstep=0;
  bbT=setInterval(()=>{const t=AC.currentTime,s=bstep++%16;
    if([0,6,10].includes(s))S.kick(t);if(s===4||s===12)S.snare(t);if(s%2===0)S.hat(t);if(s===15)S.hat(t);
  },60000/$('bpm').value/4);
}
$('bb').onchange=bbStart;$('bpm').oninput=bbStart;$('fxv').oninput=()=>{if(mg)mg.gain.value=+$('fxv').value};

const FL={pos:0,target:0,raf:0,els:new Map(),drag:null,user:0,q:null,len:-1,cap:-1};
function flowEl(i){
  let e=FL.els.get(i);
  if(!e){const t=queue[i];e=document.createElement('div');e.className='cv';e.dataset.i=i;
    e.innerHTML=`<div class="cov"><img draggable="false" alt="" src="${thumb(t.id)}"><div class="pl">${ICON.play}</div></div>`;
    $('fstage').appendChild(e);FL.els.set(i,e)}
  return e;
}
function flowDraw(){
  const n=queue.length,cw=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cw'))||132;
  const lo=Math.max(0,Math.floor(FL.pos)-5),hi=Math.min(n-1,Math.ceil(FL.pos)+5);
  FL.els.forEach((e,i)=>{if(i<lo||i>hi){e.remove();FL.els.delete(i)}});
  for(let i=lo;i<=hi;i++){
    const e=flowEl(i),o=i-FL.pos,a=Math.abs(o),c=Math.max(-1,Math.min(1,o)),sg=Math.sign(o)||0;
    const tx=sg*(Math.min(a,1)*cw*.78+Math.max(0,a-1)*cw*.42),tz=-Math.min(a,1)*cw*1.1-Math.max(0,a-1)*cw*.2;
    e.style.transform=`translate(-50%,-50%) translateX(${tx}px) translateZ(${tz}px) rotateY(${-c*58}deg)`;
    e.style.zIndex=100-Math.round(a*10);e.style.opacity=Math.max(0,1-Math.max(0,a-3)*.55);
    e.classList.toggle('now',i===idx);e.classList.toggle('foc',i===Math.round(FL.pos));
  }
  const f=queue[Math.round(FL.pos)];
  $('ftitle').textContent=f?f.title:'No songs yet';
  const show=f&&Math.round(FL.pos)!==idx;$('fplay').style.display=show?'':'none';$('fnextq').style.display=show?'':'none';
}
function flowGo(t){FL.target=Math.max(0,Math.min(queue.length-1,t));if(!FL.raf)FL.raf=requestAnimationFrame(flowStep)}
function flowStep(){FL.raf=0;if(FL.drag)return;const d=FL.target-FL.pos;if(Math.abs(d)<.003){FL.pos=FL.target;flowDraw();return}FL.pos+=d*.2;flowDraw();FL.raf=requestAnimationFrame(flowStep)}
function flowSync(){
  if(FL.q!==queue){FL.q=queue;FL.pos=FL.target=Math.min(idx,Math.max(0,queue.length-1))}
  if(FL.len!==queue.length||FL.cap!==idx){FL.els.forEach(e=>e.remove());FL.els.clear();FL.len=queue.length}
  if(FL.cap!==idx){FL.cap=idx;if(Date.now()-FL.user>7000)flowGo(idx)}
  flowDraw();
}
const fs=$('fstage');
fs.addEventListener('pointerdown',e=>{FL.drag={x:e.clientX,p:FL.pos,moved:false,el:e.target.closest('.cv'),vx:0,lx:e.clientX,lt:Date.now()};try{fs.setPointerCapture(e.pointerId)}catch(_){}FL.user=Date.now()});
fs.addEventListener('pointermove',e=>{
  const d=FL.drag;if(!d)return;const dx=e.clientX-d.x;if(Math.abs(dx)>6)d.moved=true;
  if(d.moved){const step=Math.max(60,fs.clientWidth/9);FL.pos=Math.max(0,Math.min(queue.length-1,d.p-dx/step));
    const dt=Date.now()-d.lt;if(dt>0){d.vx=(e.clientX-d.lx)/dt;d.lx=e.clientX;d.lt=Date.now()}flowDraw();FL.user=Date.now()}
});
function flowEnd(){
  const d=FL.drag;if(!d)return;FL.drag=null;FL.user=Date.now();
  if(d.moved){flowGo(Math.round(FL.pos-d.vx*2.2))}
  else if(d.el){const i=+d.el.dataset.i;if(i===Math.round(FL.target)&&i!==idx)mixTo(i,3);else flowGo(i)}
}
fs.addEventListener('pointerup',flowEnd);fs.addEventListener('pointercancel',flowEnd);
let wheelT=0;fs.addEventListener('wheel',e=>{e.preventDefault();const n=Date.now();if(n-wheelT<110)return;wheelT=n;FL.user=n;flowGo(Math.round(FL.target)+((Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY)>0?1:-1))},{passive:false});
$('fplay').onclick=()=>mixTo(Math.round(FL.target),3);
$('fnextq').onclick=()=>{const i=Math.round(FL.target);if(i===idx||!queue[i])return;const [t]=queue.splice(i,1);const at=i<idx?idx:idx+1;queue.splice(at,0,t);if(i<idx)idx--;pre=null;FL.user=0;render();say('Plays next: '+t.title,[],2500)};
$('bAlb').onclick=()=>{const mobile=innerWidth<=900;document.body.classList.toggle(mobile?'showflow':'noflow');$('bAlb').classList.toggle('on',mobile?document.body.classList.contains('showflow'):!document.body.classList.contains('noflow'));setTimeout(layoutDecks,50)};if(innerWidth>900)$('bAlb').classList.add('on');

function openSheet(id){document.querySelectorAll('.sheet,#side').forEach(x=>x.classList.remove('open'));if(id)$(id).classList.add('open')}
[['bSearch','shFind'],['bPads','shPads'],['bSet','shSet'],['bQ','side'],['bMyList','myList']].forEach(([b,s])=>{
  if(s==='myList'){
    $(b).onclick=()=>{
      if(!myList.length)return say('My Playlist is empty');
      radioOn=false; setQueue([...myList]);
      openSheet(null);
    };
  }else{
    $(b).onclick=()=>{const o=$(s).classList.contains('open');openSheet(o?null:s)}
  }
});
$('bDJ').onclick=()=>{djOn=!djOn;pre=null;$('bDJ').classList.toggle('on',djOn);$('bDJ').textContent=$('djs').textContent=djOn?'DJ on':'DJ off';busy(djOn?'Auto DJ on: mixes, effects and intro skipping':'Plain player: full songs with a simple crossfade')};
$('djs').onclick=()=>$('bDJ').click();
let RES=[];
function playNow(t){if(isBanned(t))unbanSong(t);if(running){queue.splice(idx+1,0,t);idx++;pre=null;hardStart();return}   /* already playing: place it in the current playlist */
  queue=[t];idx=0;radioOn=false;pre=null;hardStart();fillFrom(t).catch(()=>{})}   /* first song since opening: it starts a new playlist */
async function fillFrom(t){
  radioSeed=t;radioHist=new Set([t.id]);
  const rest=await radioPool(t,await meta1(t),false),have=new Set(queue.map(x=>x.id));
  if(radioSeed!==t)return;
  queue.push(...rest.filter(x=>!have.has(x.id)));radioOn=true;render()}
function playNext(t){if(isBanned(t))unbanSong(t);if(!queue.length)return playNow(t);queue.splice(idx+1,0,t);pre=null;render();busy('Plays next: '+t.title)}
function addEnd(t){queue.push(t);render();busy('Added to the queue')}
$('sgo').onclick=async()=>{
  const q=$('sq').value.trim();if(!q)return;$('res').innerHTML='<li>Searching…</li>';
  try{RES=await(window.smartSearch||search)(q,20);
    $('res').innerHTML=RES.map((t,i)=>`<li><img src="${thumb(t.id)}" alt=""><span></span><div class="acts"><button data-a="now" data-i="${i}">Play</button><button data-a="next" data-i="${i}">Next</button><button data-a="end" data-i="${i}">Queue</button></div></li>`).join('')||'<li>No results. Try the Any option.</li>';
    [...$('res').children].forEach((li,i)=>{const sp=li.querySelector('span');if(sp&&RES[i])sp.textContent=RES[i].title+(RES[i].ch?' · '+RES[i].ch:'')})
  }catch(e){$('res').innerHTML='';alert(e.message)}
};
$('sq').onkeydown=e=>{if(e.key==='Enter')$('sgo').click()};
$('res').onclick=e=>{const b=e.target.closest('button');if(!b)return;const t=RES[+b.dataset.i],a=b.dataset.a;if(a==='now')playNow(t);else if(a==='next')playNext(t);else addEnd(t)};
$('main').addEventListener('pointerdown',()=>{if(innerWidth<=900)openSheet(null)});

function showHome(){
  const q=LS.get('adjQ',null),rec=LS.get('adjRecent',[]),hist=LS.get('adjHist',{});
  const h=new Date().getHours(),greet=h<5?'Late night vibes':h<12?'Good morning':h<18?'Good afternoon':'Good evening';
  const top=Object.keys(hist).sort((a,b)=>hist[b]-hist[a]).slice(0,4);
  const cur=q&&q.q&&q.q[q.i];
  $('hc').innerHTML=`<button class="hx" id="hX" aria-label="Close" title="Close"><svg viewBox="0 0 24 24"><path d="M6 6l12 12M18 6L6 18"/></svg></button><h2>${greet}</h2><p>What are we playing?</p>
  ${cur?`<div class="resume"><div class="cov"><img src="${thumb(cur.id)}" alt=""></div><div class="t"><small style="margin:0">Where you left off</small><b>${esc(cur.title)}</b><small>${fmt(q.t||0)} in · ${q.q.length-q.i} songs left in the queue</small><div class="rc"><button class="pri" id="hResume">Resume</button><button id="hFresh">Radio from this song</button></div></div></div>`:''}
  <h3 style="margin-top:18px">Quick start</h3><div class="chips" id="hChips"></div>
  ${top.length?`<div class="row"><button class="pri" id="hFav">Mix of my favorites: ${esc(top.slice(0,3).join(', '))}</button></div>`:''}
  ${rec.length?`<h3 style="margin-top:18px">Recently played</h3><div class="hlist" id="hRec">${rec.slice(0,6).map((t,i)=>`<div class="hl" data-i="${i}"><div class="cov"><img src="${thumb(t.id)}" alt=""></div><span>${esc(t.title)}</span></div>`).join('')}</div>`:''}
  <div class="row" style="margin-top:16px"><input type="text" id="hq" placeholder="Search a song or artist"><button class="pri" id="hgo">Search</button></div>
  <div class="row"><button id="hLiked">Liked songs</button><button id="hMyList">My Playlist</button><button id="hSkip" style="margin-left:auto">Close</button></div>`;
  GENRES.forEach(([l,qq])=>{const b=document.createElement('button');b.className='chip';b.textContent=l;b.onclick=()=>playQs([qq]);$('hChips').appendChild(b)});
  const r=$('hResume');if(r)r.onclick=()=>{$('home').classList.remove('open');queue=q.q;idx=q.i;radioOn=!!q.radio;resumeAt=null;hardStart(q.t||0)};
  const fr=$('hFresh');if(fr)fr.onclick=()=>{startRadio(cur).catch(e=>alert(e.message))};
  const fv=$('hFav');if(fv)fv.onclick=()=>playQs(top.map(a=>a+' songs'));
  const hr=$('hRec');if(hr)hr.onclick=e=>{const d=e.target.closest('.hl');if(d)startRadio(rec[+d.dataset.i]).catch(err=>alert(err.message))};
  $('hgo').onclick=()=>{$('home').classList.remove('open');$('sq').value=$('hq').value;openSheet('shFind');if($('sq').value.trim())$('sgo').click()};
  $('hq').onkeydown=e=>{if(e.key==='Enter')$('hgo').click()};
  $('hLiked').onclick=()=>{$('home').classList.remove('open');$('liked').click()};
  $('hMyList').onclick=()=>{$('home').classList.remove('open');$('bMyList').click()};
  $('hSkip').onclick=()=>$('home').classList.remove('open');
  $('hX').onclick=()=>$('home').classList.remove('open');
  $('home').classList.add('open');
}
$('home').addEventListener('pointerdown',e=>{if(e.target===$('home'))$('home').classList.remove('open')});
addEventListener('keydown',e=>{if(e.key==='Escape'&&$('home').classList.contains('open'))$('home').classList.remove('open')});
$('bHome').onclick=showHome;

const SET=['mode','sec','fade','sugg','lovefull','strictlen','smart','skipmode','vidskip','fxv','pfade','shuf','endless','ds','lights'];
function saveSet(){const o={};SET.forEach(k=>{const e=$(k);o[k]=e.type==='checkbox'?e.checked:e.value});LS.set('adjSet',o);document.body.dataset.lights=$('lights').value}
$('shSet').addEventListener('change',()=>{saveSet();layoutDecks()});
(function(){const o=LS.get('adjSet',{});SET.forEach(k=>{if(o[k]==null)return;const e=$(k);if(e.type==='checkbox')e.checked=o[k];else{e.value=o[k]}});document.body.dataset.lights=$('lights').value||'2'})();
/* one time: effects used to be saved very quiet (or at 0) on some devices, which made every mix effect silent */
(function(){try{if(!localStorage.getItem('adjFxvV3')){if(+$('fxv').value<.7){$('fxv').value=.9;saveSet()}localStorage.setItem('adjFxvV3','1')}}catch(e){}})();

/* The skip point can become known after a song has started (AI still listening, lookup still loading), and settings can change mid-song:
   jump forward once it is known. Only near the start of a song, and only once, so your own seeking is never undone. */
let skipDone='',skipForce=false;
setInterval(()=>{
  try{
    if(!running||paused||fading||fd||!djOn||resumeAt!=null)return;
    const t=queue[idx],p=P[active];if(!t||!p||deckVid[active]!==t.id||p.getPlayerState()!==1)return;
    const key=idx+'|'+playId(t.id),c=p.getCurrentTime()||0,d=p.getDuration()||0;
    if(skipDone===key&&!skipForce)return;
    const to=startFor(t);
    if(to>c+1&&(skipForce||c<(st[active]||0)+15)&&(!d||to<d-30)){p.seekTo(to,true);st[active]=to;skipDone=key}
    else if(c>(st[active]||0)+15)skipDone=key;
    skipForce=false;
  }catch(e){}
},700);
['smart','skipmode','vidskip'].forEach(id=>$(id).addEventListener('change',()=>{
  skipForce=true;
  if(running&&!fading&&pre){pre=null;warmNext()}       /* reload the waiting song with the new start */
}));

addEventListener('keydown',e=>{
  if(document.body.classList.contains('manual-open'))return;     /* Manual DJ has its own keys */
  if(/INPUT|SELECT|TEXTAREA/.test(e.target.tagName)||e.repeat||e.ctrlKey||e.metaKey||e.altKey)return;
  if(e.code==='Space'){e.preventDefault();return togglePause()}
  const k=e.key.toLowerCase();
  if(k==='n')return nextSong();if(k==='p')return prevSong();
  if(k==='f')return $('bFS').click();if(k==='v')return $('bVid').click();
  if(e.key==='ArrowRight'&&running&&!fading)return P[active].seekTo(P[active].getCurrentTime()+10,true);
  if(e.key==='ArrowLeft'&&running&&!fading)return P[active].seekTo(Math.max(0,P[active].getCurrentTime()-10),true);
  const p=pads[+e.key-1];if(p)firePad(p);
});

setVideo(false);render();showHome();
