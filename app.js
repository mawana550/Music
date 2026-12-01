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
albums:ic('<rect x="9" y="6" width="7" height="12" rx="1.5"/><path d="M5 8v8M19 8v8"/>',1),home:ic('<path d="M4 11l8-7 8 7M6 10v10h12V10"/>',1)};
$('prev').innerHTML=ICON.prev;$('pp').innerHTML=ICON.play;$('skip').innerHTML=ICON.next;$('radio').innerHTML=ICON.radio;$('mark').innerHTML=ICON.mark;$('jump').innerHTML=ICON.jump;$('liked').innerHTML=ICON.heart+' Liked videos';
$('bLove').innerHTML=ICON.heart;$('bSearch').innerHTML=ICON.search;$('bPads').innerHTML=ICON.grid;$('bSet').innerHTML=ICON.sliders;$('bQ').innerHTML=ICON.list;$('bAlb').innerHTML=ICON.albums;$('bHome').innerHTML=ICON.home;
$('fprev').innerHTML=ICON.prev;$('fpp').innerHTML=ICON.play;$('fnext').innerHTML=ICON.next;$('fexit').innerHTML=ICON.x;
document.querySelectorAll('.x').forEach(b=>{b.innerHTML=ICON.x;b.onclick=()=>b.closest('.sheet').classList.remove('open')});

const st=[0,0],deckVid=['',''];let learned=LS.get('adjLearn',{}),loved=LS.get('adjLoved',{}),myList=LS.get('adjMyList',[]);
let P=[],ready=0,active=0,idx=0,fading=false,running=false,paused=false,token=null,queue=[],pre=null,fd=null,xt=[0,0],sugg=[0,0],pending=null,resumeAt=null;
try{$('gid').value=localStorage.getItem('gid')||''}catch(e){}

const CLIENT_ID='';
if(CLIENT_ID){$('gid').value=CLIENT_ID;$('setup').style.display='none';$('setup2').style.display='none';$('s2').style.display='';$('signin2').onclick=()=>$('signin').click()}

const API_KEY='AIzaSyCBvxrD0Oiwnb93XBVqzQNrquN54SlpU04';
if(API_KEY){$('key').value=API_KEY;$('setup').style.display='none'}

const IOS=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const MOB=IOS||/Android/i.test(navigator.userAgent)||matchMedia('(pointer:coarse)').matches;
const NC=navigator.connection||{};

const GENRES=[['Afrobeats','Afrobeats hits'],['Nigerian','Nigerian music hits'],['Amapiano','Amapiano mix'],['UK Drill','UK drill'],['UK Rap','UK rap hits'],['Afroswing','Afroswing hits'],['Hip Hop','hip hop hits'],['R&B','R&B hits'],['Dancehall','dancehall hits'],['Lo-fi','lofi chill songs'],['House','house music mix'],['Pop','pop hits']];
GENRES.forEach(([l,q])=>{const b=document.createElement('button');b.className='chip';b.textContent=l;b.dataset.q=q;b.onclick=()=>b.classList.toggle('on');$('chips').appendChild(b)});

const BAD=/\b(skit|interlude|intro|outro|reaction|interview|podcast|trailer|teaser|behind the scenes|full album|compilation|live)\b/i;
const isAudio=t=>/ - Topic$/i.test(t.ch||'')||/official audio|lyrics?|visuali[sz]er|\baudio\b/i.test(t.title);

// --- UPDATED SMART INTRO SKIP ---
function startFor(t){
  if(learned[t.id]!=null)return learned[t.id];
  if(!djOn||!$('smart').checked||!t.ch)return 0;
  if(isAudio(t)) return 0; // Never skip official audio
  
  // Ignore skipping for fast songs or known beat-start songs like Laho
  const smartSkipIgnore = /laho|amapiano|afrobeats|dancehall|remix|club|banger|sped up|trap|drill/i;
  if(smartSkipIgnore.test(t.title)) return 0;
  
  return Math.max(0,+$('vidskip').value||0);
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
    onReady:()=>{ready++;layoutDecks()},
    onStateChange:e=>{if(e.data===YT.PlayerState.ENDED&&active===i)mixNow()},
    onError:e=>{if(e.data===150||e.data===101)say('This song cannot be played here. Skipping...',[],2000)}
  }})});
};

// --- UPDATED SMOOTH CROSSFADE ---
function curve(){
  const n=128; // Higher resolution for perfectly smooth equal-power fade
  const up=new Float32Array(n),dn=new Float32Array(n);
  for(let i=0;i<n;i++){
    const x=i/(n-1)*Math.PI/2;
    up[i]=Math.sin(x);
    dn[i]=Math.cos(x);
  }
  return{up,dn};
}

function applyFade(d){if(!d.g)return;const c=curve();const now=AC.currentTime;d.g.gain.cancelScheduledValues(now);d.g.gain.setValueCurveAtTime(d.fadeDir==='in'?c.up:c.dn,now,Math.min(30,+$('fade').value||8))}
