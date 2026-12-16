/* pip.js: floating VIDEO Picture in Picture for Auto DJ, so the picture stays on screen while you use other apps.
 *
 *   What floats:   VIDEO mode: the song's music video (muted, because the sound keeps coming from the app's own decks), with the title, artist and a progress line on top.
 *                  AUDIO mode: the poster, the same look as the app's audio picture (cover, soft colour glow, dots, title, artist and a moving sound wave).
 *                  In video mode, where there is no video (your own offline songs, a song the server cannot give a video for, the server asleep) the poster floats instead.
 *   Phone / tablet / TV / any browser with video PiP (iPhone Safari, Android Chrome, desktop Chrome, Edge, Safari, TV browsers that support PiP):
 *                  the picture is painted on a canvas, played as a tiny video and put in the browser's floating window.
 *                  Its play/pause, next and previous buttons control the app (Media Session).
 *   Laptop / PC:   Chrome and Edge 116+ get a small window with the video plus Previous / Play-Pause / Next buttons (Document Picture-in-Picture).
 *
 * Where the video comes from: GET /api/video?videoId=…  on the Auto DJ server (stream.js), a small MP4 (480p or less) that is kept in step with the music.
 * A page cannot copy another site's YouTube player into a floating window, so the video is fetched by the server instead.
 * If that song's video is not the same length as the song that is playing (an official video with a long intro, say), the picture would not match
 * the sound, so the artwork is shown for that song instead of a video that is out of step.
 * Load AFTER app.js. A "PiP" button is added next to Video / Full screen.
 */
(()=>{
'use strict';
const W=640,H=360,FPS=24;
const IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const touch=matchMedia('(pointer:coarse)').matches;
const say2=(m,ms)=>{try{say(m,[],ms||4500)}catch(e){}};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const ID_RE=/^[\w-]{11}$/;
const wantVideo=()=>{try{return !!vidOn}catch(e){return false}};          /* the app's Video / Audio switch */

/* ---------------------------------------------------------------- the server that gives the video */
function base(){
  try{const c=localStorage.getItem('adjMp3Server');if(c)return c.replace(/\/$/,'')}catch(e){}
  if(/^(localhost|127\.0\.0\.1)$|onrender\.com$/.test(location.hostname)||location.port==='3000')return location.origin;
  return'https://music-ylss.onrender.com';
}
const videoUrl=id=>base()+'/api/video?videoId='+encodeURIComponent(id);

/* ---------------------------------------------------------------- what is playing now */
function deckOf(t){try{for(let i=0;i<2;i++)if(deckVid[i]===t.id)return P[i]}catch(e){}try{return P[active]}catch(e){return null}}
function now(){
  let t=null,c=0,d=0,pz=false;
  try{t=queue[idx]||null}catch(e){}
  try{const p=t&&deckOf(t);if(p){c=p.getCurrentTime()||0;d=p.getDuration()||0}}catch(e){}
  try{pz=!!paused}catch(e){}
  let title='Auto DJ',artist='';
  if(t){try{const n=names(t);title=n.song||t.title;artist=n.art||t.ch||''}catch(e){title=t.title;artist=t.ch||''}}
  return{t,title,artist,c,d,paused:pz};
}
const fmt=s=>{s=Math.max(0,s|0);return(s/60|0)+':'+String(s%60).padStart(2,'0')};
const artUrl=id=>'https://i.ytimg.com/vi/'+id+'/hqdefault.jpg';

/* keep track of toggles so a PiP play/pause button never double-toggles the music */
let lastToggle=0;
try{const orig=window.togglePause;if(typeof orig==='function')window.togglePause=function(){lastToggle=Date.now();return orig.apply(this,arguments)}}catch(e){}

/* ---------------------------------------------------------------- the real video (hidden, muted, drawn onto the canvas) */
const rv=document.createElement('video');
rv.crossOrigin='anonymous';rv.muted=true;rv.defaultMuted=true;rv.playsInline=true;rv.preload='auto';
rv.setAttribute('playsinline','');rv.setAttribute('webkit-playsinline','');rv.setAttribute('muted','');
rv.style.cssText='position:fixed;right:4px;bottom:0;width:2px;height:2px;opacity:.01;pointer-events:none';   /* inside the screen: some browsers pause a video that is off screen */
document.body.appendChild(rv);
let rvSeq=0,rvFor='',rvId='',rvOk=false,rvOff=0,rvTold=false,rvTries={},selfPause=0;
let wanted=false;                                                      /* the floating window is open (or opening) */
let embedOn=false;                                                     /* laptop window: YouTube's own embedded player shows the video, so the server video is not needed */
const isOpen=()=>wanted;

async function loadReal(t){
  const my=++rvSeq;rvOk=false;rvFor=t?t.id:'';rvOff=0;
  try{rv.pause();rv.removeAttribute('src');rv.load()}catch(e){}
  if(!t||!ID_RE.test(t.id||''))return;                               /* your own offline songs have no video */
  let id=t.id;
  try{                                                                /* an audio / lyric upload: its official music video, when the app has found one */
    if(window.officialVideo&&window.officialVideo.find)id=await Promise.race([window.officialVideo.find(t),new Promise(r=>setTimeout(()=>r(t.id),4000))])||t.id;
  }catch(e){}
  if(my!==rvSeq||!isOpen()||!ID_RE.test(id))return;
  if((rvTries[id]||0)>=3)return;
  rvId=id;
  const go=extra=>{rv.src=videoUrl(id)+(extra||'');try{rv.load()}catch(e){}};
  rv.onloadedmetadata=()=>{
    if(my!==rvSeq)return;
    /* does the picture run in step with the sound? same video: yes. Another upload: only if it is the same length (or has a short intro on it) */
    let ad=0;try{const p=deckOf(t);ad=p&&p.getDuration()||0}catch(e){}
    const vd=rv.duration||0;
    if(id===t.id||!ad||!vd){rvOff=0}
    else{const diff=vd-ad;if(Math.abs(diff)<=3)rvOff=0;else if(diff>3&&diff<=40)rvOff=diff;else{rvOk=false;rvSeq++;try{rv.pause();rv.removeAttribute('src');rv.load()}catch(e){}return}}
    try{rv.currentTime=Math.max(0,posOf(t)+rvOff)}catch(e){}
  };
  rv.oncanplay=()=>{if(my!==rvSeq)return;rvOk=true;rvTries[id]=0;try{if(typeof paused!=='undefined'&&paused)return;const p=rv.play();if(p&&p.catch)p.catch(()=>{})}catch(e){}};   /* a seek fires canplay again: never restart the picture while the music is paused */
  rv.onerror=()=>{
    if(my!==rvSeq)return;
    rvOk=false;rvTries[id]=(rvTries[id]||0)+1;
    if(rvTries[id]<3)setTimeout(()=>{if(my===rvSeq&&isOpen())go('&r='+Date.now())},1500*rvTries[id]);
    else if(!rvTold){rvTold=true;say2('No video from the server for this song, so the artwork floats instead.',5000)}
  };
  go();
}
const posOf=t=>{try{const p=deckOf(t);return p?(p.getCurrentTime()||0):0}catch(e){return 0}};

function syncVideo(s){                                                /* keep the picture on the same second as the sound */
  if(!rvOk||!s.t||rvFor!==s.t.id)return;
  try{
    if(s.paused){if(!rv.paused){selfPause=Date.now();rv.pause()}}
    else if(rv.paused){const p=rv.play();if(p&&p.catch)p.catch(()=>{})}
    const want=posOf(s.t)+rvOff,d=want-rv.currentTime;
    if(Math.abs(d)>.8){rv.currentTime=Math.max(0,want);rv.playbackRate=1}
    else rv.playbackRate=Math.abs(d)>.12?clamp(1+d*.6,.9,1.1):1;
  }catch(e){}
}

/* ---------------------------------------------------------------- canvas -> video Picture in Picture */
const cv=document.createElement('canvas');cv.width=W;cv.height=H;
const g=cv.getContext('2d');
let art=null,artId='',artOk=false,vid=null,timer=0,tick=0,lastSync=0;

function loadArt(id){
  if(!id||id===artId)return;artId=id;artOk=false;
  const im=new Image();im.crossOrigin='anonymous';
  im.onload=()=>{if(artId===id){art=im;artOk=true}};
  im.onerror=()=>{if(artId===id)artOk=false};
  im.src=artUrl(id);
}
function cover(im,x,y,w,h,vw0,vh0){                                   /* draw the picture cropped to fill the box */
  let sx=0,sy=0,sw=vw0||im.naturalWidth,sh=vh0||im.naturalHeight;
  if(!vw0&&Math.abs(sw/sh-4/3)<.05){sy=sh*.125;sh=sh*.75}             /* 4:3 thumbnail with letterbox bars */
  const k=Math.max(w/sw,h/sh),cw=w/k,ch=h/k;sx+=(sw-cw)/2;sy+=(sh-ch)/2;
  g.drawImage(im,sx,sy,cw,ch,x,y,w,h);
}
function rr(x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
function wrap(text,maxW,maxLines){
  const words=String(text).split(/\s+/),lines=[];let cur='';
  for(const w of words){const t=cur?cur+' '+w:w;if(g.measureText(t).width>maxW&&cur){lines.push(cur);cur=w}else cur=t}
  if(cur)lines.push(cur);
  if(lines.length>maxLines){lines.length=maxLines;let l=lines[maxLines-1];while(l.length>1&&g.measureText(l+'…').width>maxW)l=l.slice(0,-1);lines[maxLines-1]=l+'…'}
  return lines;
}
const FONT='-apple-system,Segoe UI,Roboto,sans-serif';
function drawVideo(s){                                                /* the music video, with a title strip and a progress line over it */
  g.fillStyle='#000';g.fillRect(0,0,W,H);
  cover(rv,0,0,W,H,rv.videoWidth,rv.videoHeight);
  const gr=g.createLinearGradient(0,H-130,0,H);gr.addColorStop(0,'rgba(0,0,0,0)');gr.addColorStop(1,'rgba(0,0,0,.82)');
  g.fillStyle=gr;g.fillRect(0,H-130,W,130);
  g.textBaseline='top';g.fillStyle='#fff';g.font='700 26px '+FONT;
  const l=wrap(s.title,W-60,1);g.fillText(l[0]||'',22,H-78);
  g.fillStyle='rgba(255,255,255,.78)';g.font='500 18px '+FONT;
  const a=wrap(s.artist,W-60,1);if(a[0])g.fillText(a[0],22,H-46);
  const fr=s.d>0?Math.min(1,s.c/s.d):0;
  g.fillStyle='rgba(255,255,255,.28)';g.fillRect(0,H-6,W,6);g.fillStyle='#f0a050';g.fillRect(0,H-6,Math.max(4,W*fr),6);
  if(s.paused){g.fillStyle='rgba(0,0,0,.45)';g.fillRect(0,0,W,H-130);g.fillStyle='#fff';g.font='700 40px '+FONT;g.fillText('❚❚',W/2-20,H/2-60)}
}
/* the poster: the same look as the app's audio picture. A soft wash of the cover's colours, dotted glow, the cover, title, artist and a moving sound wave */
let blurCv=null,blurFor='',dotsCv=null,hueAt=0,hueV=12;
const hueNow=()=>{const n=Date.now();if(n-hueAt>600){hueAt=n;try{const h=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--h'));if(isFinite(h))hueV=h}catch(e){}}return hueV};
function makeDots(){
  const c=document.createElement('canvas');c.width=W;c.height=H;const x=c.getContext('2d');
  const cx=W/2,cy=H*.4,R=H*.95;
  for(let py=8;py<H;py+=14)for(let px=8;px<W;px+=14){
    const d=Math.hypot(px-cx,(py-cy)*1.15)/R;if(d>=1)continue;
    x.fillStyle='rgba(255,255,255,'+(Math.pow(1-d,1.6)*.55).toFixed(3)+')';x.beginPath();x.arc(px,py,1.3,0,6.2832);x.fill();
  }
  return c;
}
function makeBlur(){                                                  /* a tiny copy of the cover, stretched up: a soft wash of its colours (no canvas filter needed, so it works on iPhone) */
  const c=blurCv||(blurCv=document.createElement('canvas'));c.width=32;c.height=18;const x=c.getContext('2d');
  const lb=Math.abs(art.naturalWidth/art.naturalHeight-4/3)<.05;
  x.drawImage(art,0,lb?art.naturalHeight*.125:0,art.naturalWidth,lb?art.naturalHeight*.75:art.naturalHeight,0,0,32,18);
}
function waveLine(t,amp,cy,width){
  const h=hueNow(),gr=g.createLinearGradient(0,0,W,0);
  gr.addColorStop(0,'hsla('+(h+230)+',95%,68%,0)');gr.addColorStop(.18,'hsla('+(h+230)+',95%,70%,.9)');gr.addColorStop(.38,'rgba(255,255,255,.98)');
  gr.addColorStop(.52,'hsla('+(h+55)+',95%,68%,.98)');gr.addColorStop(.68,'rgba(255,255,255,.98)');gr.addColorStop(.86,'hsla('+(h+150)+',90%,68%,.9)');gr.addColorStop(1,'hsla('+(h+150)+',90%,68%,0)');
  g.globalCompositeOperation='lighter';g.lineCap='round';g.lineJoin='round';g.strokeStyle=gr;
  [[1.6,1.15,1,3.4,1],[2.4,-.8,.72,2.2,.75],[3.3,1.7,.5,1.6,.55]].forEach(([cyc,sp,k,lw,al],n)=>{
    g.beginPath();
    for(let i=0;i<=80;i++){
      const u=i/80,env=Math.pow(Math.sin(Math.PI*u),2);
      const y=cy+Math.sin(u*Math.PI*2*cyc+t*sp*2.2+n)*width*amp*k*env+Math.sin(u*Math.PI*2*cyc*2.3-t*sp*1.3)*width*.24*amp*k*env;
      i?g.lineTo(u*W,y):g.moveTo(0,y);
    }
    g.globalAlpha=al;g.lineWidth=lw;g.shadowColor='hsla('+(h+55)+',95%,65%,.9)';g.shadowBlur=n===0?10:0;g.stroke();
  });
  g.globalAlpha=1;g.shadowBlur=0;g.globalCompositeOperation='source-over';
}
function drawArt(s){
  const h=hueNow(),t=Date.now()/1000;
  g.fillStyle='#14080c';g.fillRect(0,0,W,H);
  if(artOk){
    if(blurFor!==artId){makeBlur();blurFor=artId}
    g.imageSmoothingEnabled=true;try{g.imageSmoothingQuality='high'}catch(e){}
    g.drawImage(blurCv,0,0,32,18,-40,-40,W+80,H+80);
    g.fillStyle='rgba(0,0,0,.16)';g.fillRect(0,0,W,H);
  }else{const grd=g.createLinearGradient(0,0,W,H);grd.addColorStop(0,'hsl('+h+',70%,28%)');grd.addColorStop(1,'#0b0612');g.fillStyle=grd;g.fillRect(0,0,W,H)}
  const rg=g.createRadialGradient(W/2,H*.4,10,W/2,H*.4,W*.62);rg.addColorStop(0,'hsla('+h+',95%,62%,.38)');rg.addColorStop(1,'hsla('+(h+55)+',90%,50%,0)');
  g.fillStyle=rg;g.fillRect(0,0,W,H);
  if(!dotsCv)dotsCv=makeDots();
  g.drawImage(dotsCv,0,0);
  const gl=g.createLinearGradient(0,0,W,H);gl.addColorStop(0,'rgba(255,255,255,.16)');gl.addColorStop(.34,'rgba(255,255,255,0)');gl.addColorStop(.72,'rgba(255,255,255,0)');gl.addColorStop(1,'rgba(255,255,255,.07)');
  g.fillStyle=gl;g.fillRect(0,0,W,H);
  /* the cover */
  const a=176,ax=(W-a)/2,ay=20+Math.sin(t*1.1)*3;
  g.save();g.shadowColor='rgba(0,0,0,.5)';g.shadowBlur=26;g.shadowOffsetY=12;rr(ax,ay,a,a,22);g.fillStyle='#2a1a1a';g.fill();g.restore();
  g.save();rr(ax,ay,a,a,22);g.clip();if(artOk)cover(art,ax,ay,a,a);g.restore();
  g.strokeStyle='rgba(255,255,255,.42)';g.lineWidth=1.5;rr(ax,ay,a,a,22);g.stroke();
  /* title and artist */
  g.textAlign='center';g.textBaseline='top';
  g.fillStyle='#fff';g.font='700 27px '+FONT;g.shadowColor='rgba(0,0,0,.5)';g.shadowBlur=12;
  const tl=wrap(s.title,W-70,1);g.fillText(tl[0]||'',W/2,ay+a+12);g.shadowBlur=0;
  g.fillStyle='rgba(255,255,255,.82)';g.font='500 16px '+FONT;
  const al=wrap(s.artist,W-70,1);if(al[0])g.fillText(al[0],W/2,ay+a+46);
  g.textAlign='start';
  /* the sound wave (it flattens while the music is paused) */
  const beat=Math.pow(Math.abs(Math.sin(t*Math.PI*1.9)),4)*.3,swell=.5+.5*Math.sin(t*.9)*Math.sin(t*.37+1.3);
  waveLine(t,s.paused?.04:.2+.45*swell+beat,H-44,30);
  const fr=s.d>0?Math.min(1,s.c/s.d):0;
  g.fillStyle='rgba(255,255,255,.22)';g.fillRect(0,H-4,W,4);g.fillStyle='rgba(255,255,255,.85)';g.fillRect(0,H-4,Math.max(3,W*fr),4);
}
function dropReal(){rvSeq++;rvOk=false;rvFor='';rvId='';try{rv.pause();rv.removeAttribute('src');rv.load()}catch(e){}}
function draw(){
  const s=now(),vm=wantVideo();
  if(s.t){
    loadArt(s.t.id);
    if(vm){
      if(isOpen()&&!embedOn&&rvFor!==s.t.id)loadReal(s.t);              /* a new song: fetch its video */
      const t=Date.now();if(t-lastSync>400){lastSync=t;syncVideo(s)}
    }else if(rvFor)dropReal();                                         /* Audio mode: no video is fetched, the poster floats */
  }
  if(vm&&rvOk&&rv.readyState>=2&&rv.videoWidth)drawVideo(s);else drawArt(s);
  /* a 2 px dot that flips every frame: guarantees the video keeps getting new frames, so the floating window never freezes */
  g.fillStyle=(tick++&1)?'#fff':'#000';g.fillRect(W-3,H-3,3,3);
}

function ensureVideo(){
  if(vid)return vid;
  vid=document.createElement('video');
  vid.muted=true;vid.playsInline=true;vid.setAttribute('playsinline','');vid.setAttribute('webkit-playsinline','');
  vid.disablePictureInPicture=false;
  vid.style.cssText='position:fixed;right:0;bottom:0;width:160px;height:90px;opacity:.01;pointer-events:none;z-index:-1';   /* not tiny: iPhone refuses to float a video that is only a few pixels big */
  document.body.appendChild(vid);
  draw();
  vid.srcObject=cv.captureStream(FPS);
  /* the floating window's play/pause button pauses this little video: turn that into pause/play of the music */
  vid.addEventListener('pause',()=>{
    if(!inVideoPip())return;
    if(Date.now()-lastToggle>400){try{togglePause()}catch(e){}}
    setTimeout(()=>{try{vid.play()}catch(e){}},30);                  /* keep the window alive */
  });
  vid.addEventListener('leavepictureinpicture',()=>{if(!docWin)stopLoop()});
  vid.addEventListener('webkitpresentationmodechanged',()=>{if(vid.webkitPresentationMode!=='picture-in-picture'&&!docWin)stopLoop()});
  return vid;
}
const inVideoPip=()=>!!vid&&(document.pictureInPictureElement===vid||vid.webkitPresentationMode==='picture-in-picture');
function startLoop(){wanted=true;clearInterval(timer);timer=setInterval(draw,Math.round(1000/FPS))}
function stopLoop(){
  wanted=false;clearInterval(timer);timer=0;rvSeq++;rvOk=false;rvFor='';
  try{rv.pause();rv.removeAttribute('src');rv.load()}catch(e){}        /* stop fetching video the moment the window is closed */
}

/* the buttons of the floating window (Media Session): previous, play / pause, next */
function mediaKeys(){
  if(!('mediaSession' in navigator))return;
  const set=(a,f)=>{try{navigator.mediaSession.setActionHandler(a,f)}catch(e){}};
  set('play',()=>{try{if(paused)togglePause()}catch(e){}});
  set('pause',()=>{try{if(!paused)togglePause()}catch(e){}});
  set('nexttrack',()=>{try{nextSong()}catch(e){}});
  set('previoustrack',()=>{try{prevSong()}catch(e){}});
}

/* iPhone only lets a page start Picture in Picture inside the tap itself, so everything is prepared BEFORE the tap (see prewarm) and the request is made
   straight away, with nothing awaited first. */
function prewarm(){
  try{
    if(typeof cv.captureStream!=='function')return;
    const v=ensureVideo();
    let n=0;const iv=setInterval(()=>{draw();if(++n>6)clearInterval(iv)},120);      /* a few frames, so the little video has a picture */
    const p=v.play();if(p&&p.catch)p.catch(()=>{});
  }catch(e){}
}
['touchend','pointerdown','click'].forEach(ev=>document.addEventListener(ev,function once(){document.removeEventListener(ev,once,true);setTimeout(prewarm,0)},{capture:true,passive:true}));

async function openVideoPip(){
  const v=ensureVideo();
  if(typeof cv.captureStream!=='function')throw new Error('This browser cannot make the floating player.');
  mediaKeys();
  startLoop();draw();
  const pl=v.play();if(pl&&pl.catch)pl.catch(()=>{});                  /* not awaited: waiting here would lose the tap */
  try{
    if(IOS&&v.webkitSupportsPresentationMode&&v.webkitSupportsPresentationMode('picture-in-picture')){v.webkitSetPresentationMode('picture-in-picture');return}
    if(document.pictureInPictureEnabled&&v.requestPictureInPicture){await v.requestPictureInPicture();return}
    if(v.webkitSupportsPresentationMode&&v.webkitSupportsPresentationMode('picture-in-picture')){v.webkitSetPresentationMode('picture-in-picture');return}
  }catch(e){stopLoop();throw e}
  stopLoop();
  throw new Error('This browser has no Picture in Picture.');
}
async function closeVideoPip(){
  try{if(document.pictureInPictureElement)await document.exitPictureInPicture()}catch(e){}
  try{if(vid&&vid.webkitSetPresentationMode&&vid.webkitPresentationMode==='picture-in-picture')vid.webkitSetPresentationMode('inline')}catch(e){}
  stopLoop();
}

/* ---------------------------------------------------------------- laptop / PC: small window with the video and real buttons */
let docWin=null,docTimer=0;
async function openDocPip(){
  const w=await documentPictureInPicture.requestWindow({width:480,height:270});
  docWin=w;const d=w.document;
  mediaKeys();
  d.head.innerHTML='<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+
   '*{box-sizing:border-box}html,body{margin:0;height:100%;background:#000;overflow:hidden;font:14px '+FONT+'}'+
   'video,iframe{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;border:0}iframe{pointer-events:none}'+
   '.t{position:absolute;left:0;right:0;bottom:0;padding:26px 14px 10px;background:linear-gradient(transparent,rgba(0,0,0,.78));color:#fff;pointer-events:none}.t b{display:block;font-size:14px}.t span{font-size:12px;opacity:.75}'+
   '.c{position:absolute;left:0;right:0;top:0;bottom:0;display:flex;align-items:center;justify-content:center;gap:16px;opacity:0;transition:opacity .2s;background:linear-gradient(rgba(0,0,0,.35),rgba(0,0,0,.35))}'+
   'body:hover .c,.c:focus-within{opacity:1}'+
   'button{width:48px;height:48px;border-radius:50%;border:0;background:rgba(255,255,255,.18);color:#fff;font-size:20px;cursor:pointer;backdrop-filter:blur(6px)}button.p{width:58px;height:58px;background:#f0a050;color:#201008;font-size:24px}button:hover{filter:brightness(1.15)}</style>';
  d.body.innerHTML='<video id="v" muted autoplay playsinline></video><iframe id="yf" allow="autoplay; encrypted-media; picture-in-picture" style="display:none"></iframe><div class="t"><b id="tt"></b><span id="ta"></span></div><div class="c"><button id="pv" title="Previous">⏮</button><button class="p" id="pp" title="Play / pause">⏸</button><button id="nx" title="Next">⏭</button></div>';
  const v=d.getElementById('v');v.muted=true;v.srcObject=cv.captureStream(FPS);v.play().catch(()=>{});
  d.getElementById('pv').onclick=()=>{try{prevSong()}catch(e){}};
  d.getElementById('pp').onclick=()=>{try{togglePause()}catch(e){}};
  d.getElementById('nx').onclick=()=>{try{nextSong()}catch(e){}};
  /* the real music video: YouTube's own embedded player, muted (the sound keeps coming from the app), kept on the same second as the music.
     Songs with no video (your own offline songs) keep the artwork picture. */
  const fr=d.getElementById('yf');embedOn=true;
  let curId='',curT=null,sentPause=null,lastSeek=0;
  const cmd=(f,a)=>{try{fr.contentWindow.postMessage(JSON.stringify({event:'command',func:f,args:a||[]}),'*')}catch(e){}};
  fr.addEventListener('load',()=>{try{fr.contentWindow.postMessage(JSON.stringify({event:'listening',id:1,channel:'widget'}),'*')}catch(e){}});
  w.addEventListener('message',ev=>{                                   /* the player reports where it is, so a drift can be corrected */
    if(ev.source!==fr.contentWindow)return;
    try{const m=typeof ev.data==='string'?JSON.parse(ev.data):ev.data;if(m&&m.info&&typeof m.info.currentTime==='number')curT=m.info.currentTime}catch(e){}
  });
  const upd=()=>{
    const pp=d.getElementById('pp');if(pp)pp.textContent=paused?'▶':'⏸';
    const s=now();
    const tt=d.getElementById('tt'),ta=d.getElementById('ta');if(tt)tt.textContent=s.title;if(ta)ta.textContent=s.artist;
    const id=wantVideo()&&s.t&&ID_RE.test(s.t.id||'')?((window.vidAlias&&window.vidAlias[s.t.id])||s.t.id):'';
    const strip=d.querySelector('.t');if(strip)strip.style.display=id?'block':'none';
    if(!id){if(curId){fr.src='about:blank';curId=''}fr.style.display='none';return}      /* Audio mode (or no video): the poster picture shows */
    if(id!==curId){
      curId=id;curT=null;sentPause=null;fr.style.display='block';
      fr.src='https://www.youtube.com/embed/'+id+'?autoplay=1&mute=1&controls=0&playsinline=1&rel=0&modestbranding=1&iv_load_policy=3&disablekb=1&fs=0&enablejsapi=1&start='+Math.floor(s.c)+'&origin='+encodeURIComponent(location.origin);
      return;
    }
    if(sentPause!==s.paused){sentPause=s.paused;cmd(s.paused?'pauseVideo':'playVideo')}
    const nowMs=Date.now();
    if(!s.paused&&curT!=null&&Math.abs(curT-s.c)>1.5&&nowMs-lastSeek>2500){lastSeek=nowMs;cmd('seekTo',[s.c,true])}
  };
  upd();docTimer=setInterval(upd,400);
  draw();startLoop();
  w.addEventListener('pagehide',()=>{clearInterval(docTimer);docWin=null;embedOn=false;if(!inVideoPip())stopLoop()});
}

/* ---------------------------------------------------------------- the button */
async function toggle(){
  try{
    if(!(typeof running!=='undefined'&&running)&&!(typeof queue!=='undefined'&&queue.length))return say2('Start some music first, then open the floating player.');
    if(docWin){docWin.close();docWin=null;embedOn=false;stopLoop();return}
    if(inVideoPip())return closeVideoPip();
    if(!touch&&'documentPictureInPicture' in window){try{return await openDocPip()}catch(e){/* fall through to the video window */}}
    await openVideoPip();
    if(IOS)say2('Now swipe up to go Home: the video keeps floating.',5000);
  }catch(e){
    say2((e&&e.message&&!/^NotAllowed|^Invalid/.test(e.name||''))?e.message:'The floating player could not open ('+((e&&e.name)||'error')+'). Tap the PiP button again.',6000);
  }
}
function addButton(){
  const bar=document.querySelector('.boxctl');if(!bar||document.getElementById('bPip'))return;
  const b=document.createElement('button');b.id='bPip';
  b.className=(document.getElementById('bVid')||{}).className||'';
  b.title='Picture in Picture: the video floats while you use other apps';
  b.innerHTML='<span>PiP</span>';
  b.onclick=toggle;bar.insertBefore(b,bar.firstChild);
}
addButton();
/* phone: a round PiP button in the top-right column, under Search (the spot marked on the screenshot), level with the Discover button on the left */
function addPhoneButton(){
  const R=document.getElementById('vTopR');if(!R)return false;
  if(document.getElementById('vPip'))return true;
  const b=document.createElement('button');b.type='button';b.className='fab';b.id='vPip';
  b.title='Picture in Picture: the video floats while you use other apps';b.setAttribute('aria-label','Picture in Picture');
  b.innerHTML='<svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><rect x="12" y="11" width="6.5" height="5" rx="1.2" fill="currentColor" stroke="none"/></svg>';
  b.onclick=toggle;R.append(b);
  setInterval(()=>b.classList.toggle('on',inVideoPip()||!!docWin),800);
  return true;
}
if(!addPhoneButton()){let n=0;const iv=setInterval(()=>{if(addPhoneButton()||++n>40)clearInterval(iv)},250)}
window.AutoDjPip={toggle,open:openVideoPip,close:closeVideoPip,state:()=>({open:wanted,videoOk:rvOk,videoFor:rvFor,videoId:rvId,offset:rvOff,t:rv.currentTime,paused:rv.paused,ready:rv.readyState})};
})();
