/* decks.js: plays the music through two real <audio> decks (deckA, deckB) instead of two YouTube iframes.
 *
 *   - The songs come from your server:  GET /api/stream?videoId=…  (stream.js resolves the audio and proxies it, with CORS + Range support).
 *   - This file provides a drop-in replacement for YT.Player, so the queue, search, radio, DJ mixing, manual DJ and every button in app.js / manual.js
 *     keep working unchanged. app.js's active / standby decks are exactly deckA / deckB; the standby deck is preloaded ahead of the mix and the roles swap
 *     after every transition (app.js `active`).
 *   - Each deck is wired:  <audio> -> MediaElementSource -> deck GainNode -> the existing EQ chain (app.js ac(): eqF[0] ... theatre reverb) -> speakers.
 *     The crossfade curve is scheduled on the GainNode (sample accurate, still smooth with the screen off).
 *   - iPhone / iPad: both decks are unlocked inside the first tap, so later automatic crossfades are allowed to start.
 *   - Lock screen / media keys: navigator.mediaSession position, seek and the play / pause / next / previous handlers (metadata is set by app.js).
 *
 * Load right AFTER app.js and BEFORE manual.js. Settings -> "Audio engine" can switch back to the YouTube player (needs a reload).
 */
(()=>{
'use strict';
const store={get(k){try{return localStorage.getItem(k)}catch(e){return null}},set(k,v){try{localStorage.setItem(k,v)}catch(e){}}};

function serverBase(){
  const c=store.get('adjMp3Server');if(c)return c.replace(/\/$/,'');
  if(/^(localhost|127\.0\.0\.1)$|onrender\.com$/.test(location.hostname)||location.port==='3000')return location.origin;
  return'https://music-ylss.onrender.com';
}
/* Settings -> "Test the audio server": asks the server what it can do and shows the answer on screen */
async function runCheck(){
  const say2=(m,ms)=>{try{say(m,[],ms||15000)}catch(e){alert(m)}};
  say2('Testing the audio server… (can take up to 30 seconds)',30000);
  try{
    const ctl=new AbortController();setTimeout(()=>ctl.abort(),40000);
    const r=await fetch(serverBase()+'/api/stream/check?videoId=dQw4w9WgXcQ',{signal:ctl.signal,cache:'no-store'});
    if(!r.ok)throw new Error('server answered '+r.status+' (the new server files are probably not deployed)');
    const c=await r.json();
    say2(c.verdict+'  '+c.resolvers.map(x=>x.name+': '+(x.ok?'ok':(x.error||'failed'))).join(' | '),25000);
  }catch(e){say2('Could not test: '+(e.message||'cannot reach the server'),12000)}
}

/* ---------------------------------------------------------------- engine choice */
const ENGINE=store.get('adjEngine')==='stream'?'stream':'yt';       /* the YouTube player is the default: the audio decks need a server YouTube does not block (see stream.js) */
const engineSetting=()=>{try{
  const host=document.getElementById('shSet');if(!host)return;
  const d=document.createElement('div');d.style.cssText='margin-top:12px;font-size:13px';
  d.innerHTML='<label>Audio engine: <select id="engSel" style="margin-left:6px"><option value="stream">Direct audio decks (crossfade, EQ, lock screen)</option><option value="yt">YouTube player (old)</option></select></label><small style="display:block;opacity:.6;margin-top:3px">Reload the page after changing.</small>';
  const tb=document.createElement('button');tb.textContent='Test the audio server';tb.style.cssText='margin-top:8px;display:block';tb.onclick=runCheck;d.appendChild(tb);
  host.appendChild(d);const s=d.querySelector('select');s.value=ENGINE;s.onchange=()=>{store.set('adjEngine',s.value);try{say('Audio engine changed. Refreshing…',[],3000)}catch(e){}setTimeout(()=>refresh(),800)};
}catch(e){}};
/* one tap to switch: "YouTube video" (old player, shows the music video) <-> "Audio decks" (crossfades, EQ, lock screen). The queue and position are saved, so the page reloads where you were. */
function engineButton(){return;try{  /* removed: this button reloaded the whole page, and looked like the Video / Audio switch */
  
  const bar=document.querySelector('.boxctl');if(!bar||document.getElementById('bEng'))return;
  const b=document.createElement('button');b.id='bEng';
  b.innerHTML='<span>'+(ENGINE==='yt'?'Audio decks':'YouTube video')+'</span>';
  b.title=ENGINE==='yt'?'Back to the audio decks (crossfade, EQ, lock screen)':'Use the old YouTube player to watch the video';
  b.className=(document.getElementById('bVid')||{}).className||'';
  b.onclick=()=>{
    store.set('adjEngine',ENGINE==='yt'?'stream':'yt');
    try{say(ENGINE==='yt'?'Switching to the audio decks…':'Switching to the YouTube player…',[],2500)}catch(e){}
    setTimeout(()=>refresh(),500);
  };
  bar.insertBefore(b,bar.firstChild);
}catch(e){}}
engineButton();

window.adjStreamUrl=id=>serverBase()+'/api/stream?videoId='+encodeURIComponent(id);   /* the AI listens through this, with either player */
if(ENGINE==='yt'){
  const s=document.createElement('script');s.src='https://www.youtube.com/iframe_api';document.head.appendChild(s);engineSetting();return;
}
window.__streamEngine=true;

const SERVER=serverBase();
const streamUrl=id=>SERVER+'/api/stream?videoId='+encodeURIComponent(id);
/* free hosting puts the server to sleep: wake it as soon as the page opens */
try{fetch(SERVER+'/health',{mode:'no-cors',cache:'no-store'}).catch(()=>{})}catch(e){}
let everPlayed=false,fails=0;
const toast=(m,ms)=>{try{say(m,[],ms||7000)}catch(e){}};
async function whyFailed(id){                              /* ask the server what went wrong, so the message says something useful */
  try{
    const ctl=new AbortController();setTimeout(()=>ctl.abort(),12000);
    const r=await fetch(streamUrl(id),{headers:{Range:'bytes=0-1'},signal:ctl.signal,cache:'no-store'});
    if(r.ok||r.status===206)return'the audio file would not start (format or network problem)';
    let m='';try{m=(await r.json()).msg}catch(e){}
    let more='';
    try{const c=await(await fetch(SERVER+'/api/stream/check?videoId='+encodeURIComponent(id),{cache:'no-store'})).json();
      more='. '+c.verdict+' ['+c.resolvers.map(x=>x.name+': '+(x.ok?'ok':(x.error||'failed'))).join(' | ')+']'}catch(e){}
    return'server answered '+r.status+(m?' – '+m:'')+more;
  }catch(e){return'cannot reach the music server ('+SERVER.replace(/^https?:\/\//,'')+')'}
}
function giveUp(pl){                                       /* songs never played: go back to the YouTube player so music still works */
  fails++;
  whyFailed(pl._vid).then(why=>{
    if(!everPlayed&&fails>=2){
      toast('Audio decks cannot play: '+why+'. Switching to the YouTube player…',14000);
      store.set('adjEngine','yt');setTimeout(()=>refresh(),12000);
    }else toast('Skipped a song: '+why,5000);
  });
}
function refresh(){                                        /* a real refresh: forget cached files first so the newest version loads */
  const go=()=>{try{location.reload()}catch(e){location.href=location.href}};
  try{
    Promise.all([
      navigator.serviceWorker?navigator.serviceWorker.getRegistrations().then(rs=>Promise.all(rs.map(r=>r.unregister()))):0,
      window.caches?caches.keys().then(ks=>Promise.all(ks.map(k=>caches.delete(k)))):0
    ]).then(go,go);setTimeout(go,1500);
  }catch(e){go()}
}
const IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const WA_KEY='adjDeckWA';                                   /* 1 (default) = route decks through Web Audio (EQ, sample-accurate fades); 0 = plain audio tags */
const waWanted=()=>IOS?store.get(WA_KEY)==='1':store.get(WA_KEY)!=='0';      /* iPhone / iPad: opt-in, the lock screen is more reliable on plain audio tags */

/* ---------------------------------------------------------------- Web Audio wiring */
function ctxReady(){                                        /* the app's AudioContext and EQ chain (created by app.js ac()) */
  try{
    if(typeof ac!=='function')return null;
    const c=ac();                                           /* also resumes the context */
    return c&&typeof eqF!=='undefined'&&eqF[0]?c:null;
  }catch(e){return null}
}
function wire(pl){
  if(pl._gain||!waWanted())return;
  const c=ctxReady();if(!c||c.state!=='running')return;    /* a suspended context would make the deck silent: stay on plain audio until it runs */
  try{
    const s=c.createMediaElementSource(pl.el),g=c.createGain(),lo=c.createBiquadFilter(),hp=c.createBiquadFilter(),lp=c.createBiquadFilter();
    g.gain.value=Math.max(0,Math.min(1,pl._vol/100));
    lo.type='lowshelf';lo.frequency.value=180;lo.gain.value=0;   /* bass swap during a mix (mixer.js moves this gain; 0 dB = no change) */
    hp.type='highpass';hp.frequency.value=10;hp.Q.value=.707;lp.type='lowpass';lp.frequency.value=Math.min(22000,c.sampleRate/2-50);lp.Q.value=.707;   /* DJ filters: neutral until a mix moves them */
    s.connect(g);g.connect(lo);lo.connect(hp);hp.connect(lp);lp.connect(eqF[0]);          /* straight into the EQ so the "effects volume" slider does not scale the music */
    pl.el.volume=1;pl._src=s;pl._gain=g;pl._lo=lo;pl._hp=hp;pl._lp=lp;pl._ctx=c;
  }catch(e){pl._gain=null}
}
function keepAlive(){                                       /* iOS suspends the context on calls / lock: wake it when audio plays */
  try{if(typeof AC!=='undefined'&&AC&&AC.state!=='running')AC.resume()}catch(e){}
}
document.addEventListener('visibilitychange',()=>{if(!document.hidden)keepAlive()});

/* ---------------------------------------------------------------- tiny silent clip used to unlock the decks on iOS */
const SILENT=(()=>{const n=800,b=new ArrayBuffer(44+n*2),v=new DataView(b),w=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
  w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,16000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);
  let s='';new Uint8Array(b).forEach(x=>s+=String.fromCharCode(x));return'data:audio/wav;base64,'+btoa(s)})();

const players=[];

/* ---------------------------------------------------------------- the deck (YT.Player compatible) */
const css=document.createElement('style');
css.textContent='.sd-stage{position:absolute;left:50%;top:50%;width:100%;height:100%;overflow:hidden;pointer-events:none;background:#050208}'+
  '.sd-stage .sd-art{position:absolute;inset:0;background:center/cover no-repeat;transition:opacity .4s}';
document.head.appendChild(css);

class StreamPlayer{
  constructor(hostId,opts){
    const ev=(opts&&opts.events)||{};this.ev=ev;
    this.name=hostId==='pA'?'deckA':hostId==='pB'?'deckB':'deck-'+hostId;
    const el=this.el=new Audio();
    el.id=this.name;el.crossOrigin='anonymous';el.preload='auto';el.setAttribute('playsinline','');el.setAttribute('webkit-playsinline','');
    el.style.display='none';document.body.appendChild(el);
    if(hostId==='pA')window.deckA=el;if(hostId==='pB')window.deckB=el;
    /* the picture area that app.js sizes (it used to hold the YouTube iframe): song artwork */
    const host=document.getElementById(hostId),st=this.stage=document.createElement('div');
    st.className='sd-stage';st.id=hostId;st.innerHTML='<div class="sd-art"></div>';
    if(host&&host.parentNode)host.parentNode.replaceChild(st,host);
    this._art=st.firstChild;
    Object.assign(this,{_vid:'',_vol:100,_start:0,_cued:false,_started:false,_err:0,_tries:0,_last:-2,_rampEnd:0,_gain:null,_src:null,_ctx:null});
    this._bind();players.push(this);
    setTimeout(()=>{try{ev.onReady&&ev.onReady({target:this})}catch(e){}},0);
  }
  _fire(d){if(this._last===d)return;this._last=d;try{this.ev.onStateChange&&this.ev.onStateChange({data:d,target:this})}catch(e){}}
  _bind(){
    const el=this.el;
    el.addEventListener('loadedmetadata',()=>{if(this._start>0){try{el.currentTime=this._start}catch(e){}}this._start=0});
    el.addEventListener('playing',()=>{if(!this._vid)return;this._started=true;this._tries=0;everPlayed=true;fails=0;clearTimeout(this._wd);keepAlive();this._fire(1);sync()});
    el.addEventListener('pause',()=>{if(this._vid&&this._started&&!el.ended)this._fire(2);sync()});
    el.addEventListener('ended',()=>{if(this._vid)this._fire(0)});
    el.addEventListener('waiting',()=>{if(this._vid&&this._started&&!el.paused)this._fire(3)});
    el.addEventListener('canplay',()=>{if(this._vid&&this._cued&&el.paused)this._fire(5)});
    el.addEventListener('error',()=>{
      if(!this._vid)return;
      if(this._tries<1){                                  /* one quiet retry (expired link, short network drop) before giving up on the song */
        this._tries++;const id=this._vid,at=this._started?el.currentTime:this._start,play=!el.paused||!this._cued;
        setTimeout(()=>{if(this._vid!==id)return;this._start=at;el.src=streamUrl(id)+'&r='+Date.now();if(play)this._play()},600);return;
      }
      this._err=1;this._fire(-1);clearTimeout(this._wd);giveUp(this);
      try{this.ev.onError&&this.ev.onError({data:150,target:this})}catch(e){}
    });
  }
  _play(){const p=this.el.play();if(p&&p.catch)p.catch(()=>{})}
  _load(id,start,play){
    const el=this.el;
    if(!/^[\w-]{11}$/.test(id||'')){this._err=1;try{this.ev.onError&&this.ev.onError({data:2,target:this})}catch(e){}return}
    this._vid=id;this._err=0;this._tries=0;this._started=false;this._cued=!play;this._start=+start||0;this._last=-2;
    if(this._gain&&this._ctx){try{this._gain.gain.cancelScheduledValues(this._ctx.currentTime)}catch(e){}this._rampEnd=0;this.__sweepReset()}
    el.src=streamUrl(id);
    try{this._art.style.backgroundImage='url(https://i.ytimg.com/vi/'+id+'/hqdefault.jpg)'}catch(e){}
    wire(this);
    clearTimeout(this._wd);
    if(play){                                              /* never started within 30 s (server asleep / blocked)? treat it as an error */
      this._play();const id2=id;
      this._wd=setTimeout(()=>{if(this._vid===id2&&!this._started&&!this._err){this._tries=9;el.dispatchEvent(new Event('error'))}},30000);
    }
  }
  /* ---- YT.Player API ---- */
  loadVideoById(a,b){const o=a&&typeof a==='object'?a:{videoId:a,startSeconds:b};this._load(o.videoId,o.startSeconds,true)}
  cueVideoById(a,b){const o=a&&typeof a==='object'?a:{videoId:a,startSeconds:b};this._load(o.videoId,o.startSeconds,false)}
  playVideo(){if(this._vid){wire(this);this._play()}}
  pauseVideo(){try{this.el.pause()}catch(e){}}
  stopVideo(){try{this.el.pause()}catch(e){}}
  seekTo(s){s=Math.max(0,+s||0);if(this.el.readyState>=1){try{this.el.currentTime=s}catch(e){}}else this._start=s}
  getCurrentTime(){return this.el.currentTime||0}
  getDuration(){const d=this.el.duration;return isFinite(d)?d:0}
  getPlayerState(){
    const el=this.el;
    if(!this._vid||this._err)return-1;
    if(el.ended)return 0;
    if(el.paused)return this._started?2:(this._cued&&el.readyState>=3?5:-1);   /* loaded and paused after a preload -> ready */
    return el.readyState>=3?1:(this._started?3:-1);                             /* still fetching the first bytes -> not started yet */
  }
  getVideoData(){return{video_id:this._vid,title:'',author:''}}
  getVideoLoadedFraction(){try{const b=this.el.buffered,d=this.getDuration();return b.length&&d?b.end(b.length-1)/d:0}catch(e){return 0}}
  setVolume(v){
    this._vol=v;
    if(this._gain&&this._ctx){
      if(performance.now()<this._rampEnd)return;                                /* a scheduled crossfade owns the gain */
      try{this._gain.gain.cancelScheduledValues(this._ctx.currentTime);this._gain.gain.setTargetAtTime(Math.max(0,Math.min(1,v/100)),this._ctx.currentTime,.02)}catch(e){}
    }else{
      try{this.el.volume=Math.max(0,Math.min(1,v/100))}catch(e){}
      this.el.muted=v<=1;                                                        /* iPhone ignores .volume: without Web Audio the best we can do is silence the standby deck */
    }
  }
  getVolume(){return this._vol}
  mute(){this.el.muted=true}
  unMute(){this.el.muted=!this._gain&&this._vol<=1}
  isMuted(){return this.el.muted}
  setPlaybackRate(r){try{this.el.preservesPitch=this.el.webkitPreservesPitch=true;this.el.playbackRate=r}catch(e){}}
  getPlaybackRate(){return this.el.playbackRate||1}
  getAvailableQualityLevels(){return[]}
  setPlaybackQuality(){}
  getPlaybackQuality(){return'default'}
  getIframe(){return this.stage}
  destroy(){this.pauseVideo()}
  __sweep(dir,F,delay,strong){return this._lo?window.xfSweep(this._ctx,{lo:this._lo,hp:this._hp,lp:this._lp},dir,F,delay,strong):false}
  __sweepReset(){if(this._lo)window.xfSweepReset(this._ctx,{lo:this._lo,hp:this._hp,lp:this._lp})}
  /* sample-accurate equal-power crossfade, called by app.js when a mix starts (dir 0 = this deck goes down, 1 = comes up) */
  __ramp(dir,dur,delay){
    if(!this._gain||!this._ctx)return false;
    const c=this._ctx,n=256,curve=new Float32Array(n),t=c.currentTime+Math.max(.005,delay||0),d=Math.max(.1,dur);
    for(let k=0;k<n;k++)curve[k]=window.xfCurve?window.xfCurve(k/(n-1),dir):(dir?Math.sin(k/(n-1)*Math.PI/2):Math.cos(k/(n-1)*Math.PI/2))
    try{
      const g=this._gain.gain;g.cancelScheduledValues(c.currentTime);
      g.setValueAtTime(dir?0:1,c.currentTime);g.setValueAtTime(dir?0:1,t);g.setValueCurveAtTime(curve,t,d);g.setValueAtTime(dir?1:0,t+d+.001);
      this._rampEnd=performance.now()+((delay||0)+d)*1000+80;return true;
    }catch(e){return false}
  }
}

/* ---------------------------------------------------------------- iOS / Safari: unlock BOTH decks inside a tap */
let unlocked=false;
function unlock(){
  keepAlive();
  if(!unlocked){
    unlocked=true;
    players.forEach(pl=>{
      const el=pl.el;if(pl._vid||pl._primed)return;pl._primed=true;
      try{
        el.muted=true;el.src=SILENT;
        const p=el.play();
        const done=()=>{if(pl._vid)return;try{el.pause()}catch(e){}el.muted=false};   /* a real song may already be loading: leave it alone */
        p&&p.then?p.then(done).catch(()=>{pl._primed=false;unlocked=false}):done();
      }catch(e){pl._primed=false;unlocked=false}
    });
  }
  const c=ctxReady();                                       /* inside the tap the context is allowed to start */
  if(c)Promise.resolve(c.resume()).then(()=>players.forEach(wire)).catch(()=>{});
}
['touchend','pointerdown','click','keydown'].forEach(t=>document.addEventListener(t,unlock,{passive:true,capture:true}));

/* ---------------------------------------------------------------- Media Session: position + seek (metadata and play/pause/next/previous come from app.js) */
function activeDeck(){try{return P[active]}catch(e){return null}}
function sync(){
  if(!('mediaSession' in navigator)||!navigator.mediaSession.setPositionState)return;
  const pl=activeDeck();if(!pl||!pl.el)return;
  const d=pl.getDuration(),p=pl.getCurrentTime();
  try{if(d>0&&p<=d)navigator.mediaSession.setPositionState({duration:d,position:p,playbackRate:pl.getPlaybackRate()||1})}catch(e){}
}
setInterval(()=>{if(!document.hidden||true)sync()},1000);
if('mediaSession' in navigator){
  const set=(a,f)=>{try{navigator.mediaSession.setActionHandler(a,f)}catch(e){}};
  set('seekto',d=>{const pl=activeDeck();if(pl&&d.seekTime!=null&&!(typeof fading!=='undefined'&&fading)){pl.seekTo(d.seekTime);sync()}});
  set('seekbackward',d=>{const pl=activeDeck();if(pl)pl.seekTo(Math.max(0,pl.getCurrentTime()-(d.seekOffset||10)))});
  set('seekforward',d=>{const pl=activeDeck();if(pl)pl.seekTo(pl.getCurrentTime()+(d.seekOffset||10))});
}

/* ---------------------------------------------------------------- public helpers */
window.Decks={
  get A(){return window.deckA},get B(){return window.deckB},
  get active(){try{return P[active]}catch(e){return null}},                /* the deck you are hearing */
  get standby(){try{return P[1-active]}catch(e){return null}},             /* the preloaded next song */
  get crossfadeSeconds(){try{return fadeLen()}catch(e){return 8}},         /* set in Settings -> DJ crossfade / Crossfade */
  preload(id,start){const s=this.standby;if(s&&!fading){s.setVolume(0);s.cueVideoById({videoId:id,startSeconds:start||0})}},
  engine:'stream',
  streamUrl                                                                 /* used by mixer.js to listen to a song in the background */
};

/* ---------------------------------------------------------------- hand the app a YT-like API and tell it the players are ready */
window.YT={Player:StreamPlayer,PlayerState:{UNSTARTED:-1,ENDED:0,PLAYING:1,PAUSED:2,BUFFERING:3,CUED:5}};
engineSetting();
try{
  const host=document.getElementById('shSet');
  if(host){
    const d=document.createElement('div');d.style.cssText='margin-top:8px;font-size:13px';
    d.innerHTML='<label><input type="checkbox" id="deckWA"> Run the decks through the equalizer and effects (Web Audio)</label><small style="display:block;opacity:.6;margin-top:3px">On iPhone this is off by default (fades are then simple cuts). Turn it on for smooth fades; if songs stop or go silent, turn it off and reload.</small>';
    host.appendChild(d);const c=d.querySelector('input');c.checked=waWanted();c.onchange=()=>store.set(WA_KEY,c.checked?'1':'0');
  }
}catch(e){}
setTimeout(()=>{if(typeof window.onYouTubeIframeAPIReady==='function')window.onYouTubeIframeAPIReady()},0);
})();
