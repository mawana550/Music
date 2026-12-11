/* pip.js: Picture in Picture for Auto DJ, so you can keep working in other apps while the music plays.
 *
 *   Phone / tablet / any browser with video PiP (iPhone Safari, Android Chrome, desktop Chrome, Edge, Safari):
 *       the current song (artwork, title, artist, progress, paused state) is drawn on a canvas, played as a tiny video, and that video is put in the
 *       floating Picture-in-Picture window. Its play/pause, next and previous buttons control the app (through the Media Session).
 *   Desktop Chrome / Edge 116+:  a real small window with artwork, progress and Previous / Play-Pause / Next buttons (Document Picture-in-Picture).
 *
 * The YouTube music video itself cannot be copied into the floating window: browsers do not allow a page to capture another site's player.
 * Load AFTER app.js. A "PiP" button is added next to Video / Full screen.
 */
(()=>{
'use strict';
const W=640,H=360;
const IOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
const touch=matchMedia('(pointer:coarse)').matches;
const say2=(m,ms)=>{try{say(m,[],ms||4500)}catch(e){}};

/* ---------------------------------------------------------------- what is playing now */
function now(){
  let t=null,c=0,d=0,pz=false;
  try{t=queue[idx]||null}catch(e){}
  try{c=P[active].getCurrentTime()||0;d=P[active].getDuration()||0}catch(e){}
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

/* ---------------------------------------------------------------- canvas -> video Picture in Picture */
const cv=document.createElement('canvas');cv.width=W;cv.height=H;
const g=cv.getContext('2d');
let art=null,artId='',artOk=false,vid=null,timer=0,tick=0;

function loadArt(id){
  if(!id||id===artId)return;artId=id;artOk=false;
  const im=new Image();im.crossOrigin='anonymous';
  im.onload=()=>{if(artId===id){art=im;artOk=true}};
  im.onerror=()=>{if(artId===id)artOk=false};
  im.src=artUrl(id);
}
function cover(im,x,y,w,h){                                   /* draw the picture cropped to fill the box (YouTube thumbnails have black bars) */
  let sx=0,sy=0,sw=im.naturalWidth,sh=im.naturalHeight;
  if(Math.abs(sw/sh-4/3)<.05){sy=sh*.125;sh=sh*.75;sw=sw}        /* 4:3 thumbnail with letterbox bars */
  const k=Math.max(w/sw,h/sh),vw=w/k,vh=h/k;sx+=(sw-vw)/2;sy+=(sh-vh)/2;
  g.drawImage(im,sx,sy,vw,vh,x,y,w,h);
}
function rr(x,y,w,h,r){g.beginPath();g.moveTo(x+r,y);g.arcTo(x+w,y,x+w,y+h,r);g.arcTo(x+w,y+h,x,y+h,r);g.arcTo(x,y+h,x,y,r);g.arcTo(x,y,x+w,y,r);g.closePath()}
function wrap(text,maxW,maxLines){
  const words=String(text).split(/\s+/),lines=[];let cur='';
  for(const w of words){const t=cur?cur+' '+w:w;if(g.measureText(t).width>maxW&&cur){lines.push(cur);cur=w}else cur=t}
  if(cur)lines.push(cur);
  if(lines.length>maxLines){lines.length=maxLines;let l=lines[maxLines-1];while(l.length>1&&g.measureText(l+'…').width>maxW)l=l.slice(0,-1);lines[maxLines-1]=l+'…'}
  return lines;
}
function draw(){
  const s=now();
  if(s.t)loadArt(s.t.id);
  const grd=g.createLinearGradient(0,0,W,H);grd.addColorStop(0,'#2a1408');grd.addColorStop(1,'#0b0612');
  g.fillStyle=grd;g.fillRect(0,0,W,H);
  if(artOk){cover(art,0,0,W,H);g.fillStyle='rgba(8,4,14,.66)';g.fillRect(0,0,W,H)}
  const a=210,ax=28,ay=34;
  g.save();rr(ax,ay,a,a,18);g.clip();
  if(artOk)cover(art,ax,ay,a,a);else{g.fillStyle='#3a2414';g.fillRect(ax,ay,a,a)}
  g.restore();
  const tx=ax+a+28,tw=W-tx-26;
  g.fillStyle='#fff';g.font='700 30px -apple-system,Segoe UI,Roboto,sans-serif';g.textBaseline='top';
  const lines=wrap(s.title,tw,3);lines.forEach((l,i)=>g.fillText(l,tx,ay+6+i*38));
  g.fillStyle='rgba(255,255,255,.7)';g.font='500 22px -apple-system,Segoe UI,Roboto,sans-serif';
  const al=wrap(s.artist,tw,1);if(al[0])g.fillText(al[0],tx,ay+6+lines.length*38+10);
  if(s.paused){g.fillStyle='#f0a050';g.font='700 22px -apple-system,Segoe UI,Roboto,sans-serif';g.fillText('❚❚  Paused',tx,ay+a-26)}
  /* progress */
  const by=H-58,bx=28,bw=W-56,fr=s.d>0?Math.min(1,s.c/s.d):0;
  g.fillStyle='rgba(255,255,255,.22)';rr(bx,by,bw,8,4);g.fill();
  g.fillStyle='#f0a050';rr(bx,by,Math.max(8,bw*fr),8,4);g.fill();
  g.fillStyle='rgba(255,255,255,.75)';g.font='500 18px -apple-system,Segoe UI,Roboto,sans-serif';
  g.fillText(fmt(s.c),bx,by+16);const e=fmt(s.d);g.fillText(e,bx+bw-g.measureText(e).width,by+16);
  /* a 2 px dot that flips every frame: guarantees the video keeps getting new frames, so the floating window never freezes */
  g.fillStyle=(tick++&1)?'#fff':'#000';g.fillRect(W-3,H-3,3,3);
}

function ensureVideo(){
  if(vid)return vid;
  vid=document.createElement('video');
  vid.muted=true;vid.playsInline=true;vid.setAttribute('playsinline','');vid.setAttribute('webkit-playsinline','');
  vid.disablePictureInPicture=false;
  vid.style.cssText='position:fixed;right:0;bottom:0;width:2px;height:2px;opacity:.01;pointer-events:none';
  document.body.appendChild(vid);
  draw();
  vid.srcObject=cv.captureStream(10);
  /* the floating window's play/pause button pauses this little video: turn that into pause/play of the music */
  vid.addEventListener('pause',()=>{
    if(!inVideoPip())return;
    if(Date.now()-lastToggle>400){try{togglePause()}catch(e){}}
    setTimeout(()=>{try{vid.play()}catch(e){}},30);                 /* keep the window alive */
  });
  vid.addEventListener('leavepictureinpicture',stopLoop);
  vid.addEventListener('webkitpresentationmodechanged',()=>{if(vid.webkitPresentationMode!=='picture-in-picture')stopLoop()});
  return vid;
}
const inVideoPip=()=>!!vid&&(document.pictureInPictureElement===vid||vid.webkitPresentationMode==='picture-in-picture');
function startLoop(){clearInterval(timer);timer=setInterval(draw,250)}
function stopLoop(){clearInterval(timer);timer=0}

async function openVideoPip(){
  const v=ensureVideo();
  if(typeof cv.captureStream!=='function')throw new Error('This browser cannot make the floating player.');
  draw();
  await v.play();
  startLoop();
  if(document.pictureInPictureEnabled&&v.requestPictureInPicture){await v.requestPictureInPicture();return}
  if(v.webkitSupportsPresentationMode&&v.webkitSupportsPresentationMode('picture-in-picture')){v.webkitSetPresentationMode('picture-in-picture');return}
  throw new Error('This browser has no Picture in Picture.');
}
async function closeVideoPip(){
  try{if(document.pictureInPictureElement)await document.exitPictureInPicture()}catch(e){}
  try{if(vid&&vid.webkitSetPresentationMode&&vid.webkitPresentationMode==='picture-in-picture')vid.webkitSetPresentationMode('inline')}catch(e){}
  stopLoop();
}

/* ---------------------------------------------------------------- desktop: small window with real buttons */
let docWin=null,docTimer=0;
async function openDocPip(){
  const w=await documentPictureInPicture.requestWindow({width:380,height:190});
  docWin=w;const d=w.document;
  d.head.innerHTML='<meta name="viewport" content="width=device-width,initial-scale=1"><style>'+
   '*{box-sizing:border-box}body{margin:0;background:#120a18;color:#fff;font:14px -apple-system,Segoe UI,Roboto,sans-serif;display:flex;gap:12px;padding:12px;height:100vh;align-items:center;overflow:hidden}'+
   'img{width:112px;height:112px;border-radius:12px;object-fit:cover;background:#3a2414;flex:none}.m{flex:1;min-width:0}'+
   '.t{font-weight:700;font-size:15px;line-height:1.25;max-height:57px;overflow:hidden}.a{opacity:.7;margin-top:3px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}'+
   '.bar{height:5px;border-radius:3px;background:rgba(255,255,255,.2);margin:10px 0 4px}.bar i{display:block;height:100%;border-radius:3px;background:#f0a050;width:0}'+
   '.tm{display:flex;justify-content:space-between;font-size:11px;opacity:.7}.c{display:flex;gap:10px;justify-content:center;margin-top:8px}'+
   'button{width:40px;height:40px;border-radius:50%;border:0;background:rgba(255,255,255,.12);color:#fff;font-size:16px;cursor:pointer}button.p{background:#f0a050;color:#201008}</style>';
  d.body.innerHTML='<img id="i"><div class="m"><div class="t" id="t"></div><div class="a" id="a"></div><div class="bar"><i id="f"></i></div>'+
   '<div class="tm"><span id="c">0:00</span><span id="e">0:00</span></div><div class="c"><button id="pv" title="Previous">⏮</button><button class="p" id="pp" title="Play / pause">⏯</button><button id="nx" title="Next">⏭</button></div></div>';
  const $=i=>d.getElementById(i);
  $('pv').onclick=()=>{try{prevSong()}catch(e){}};
  $('pp').onclick=()=>{try{togglePause()}catch(e){}};
  $('nx').onclick=()=>{try{nextSong()}catch(e){}};
  let last='';
  const upd=()=>{const s=now();
    if(s.t&&s.t.id!==last){last=s.t.id;$('i').src=artUrl(s.t.id)}
    $('t').textContent=s.title;$('a').textContent=s.artist;$('c').textContent=fmt(s.c);$('e').textContent=fmt(s.d);
    $('f').style.width=(s.d>0?Math.min(100,s.c/s.d*100):0)+'%';$('pp').textContent=s.paused?'▶':'⏸'};
  upd();docTimer=setInterval(upd,400);
  w.addEventListener('pagehide',()=>{clearInterval(docTimer);docWin=null});
}

/* ---------------------------------------------------------------- the button */
async function toggle(){
  try{
    if(!(typeof running!=='undefined'&&running)&&!(typeof queue!=='undefined'&&queue.length))return say2('Start some music first, then open the floating player.');
    if(docWin){docWin.close();docWin=null;return}
    if(inVideoPip())return closeVideoPip();
    if(!touch&&'documentPictureInPicture' in window){try{return await openDocPip()}catch(e){/* fall through to the video window */}}
    await openVideoPip();
    if(IOS)say2('Now swipe up to go Home: the player keeps floating.',5000);
  }catch(e){
    say2((e&&e.message&&!/^NotAllowed|^Invalid/.test(e.name||''))?e.message:'The floating player could not open. Tap the PiP button again.',6000);
  }
}
function addButton(){
  const bar=document.querySelector('.boxctl');if(!bar||document.getElementById('bPip'))return;
  const b=document.createElement('button');b.id='bPip';
  b.className=(document.getElementById('bVid')||{}).className||'';
  b.title='Picture in Picture: a small floating player while you use other apps';
  b.innerHTML='<span>PiP</span>';
  b.onclick=toggle;bar.insertBefore(b,bar.firstChild);
}
addButton();
window.AutoDjPip={toggle,open:openVideoPip,close:closeVideoPip};
})();
