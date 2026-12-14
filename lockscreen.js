/* lockscreen.js: keeps music playing when the iPhone is locked or the app is in the background.
   The YouTube player is paused by iOS when the screen locks, so when the screen goes away this hands the song over to a normal <audio> tag that plays
   the audio from your server (/stream/VIDEOID), at the same position. It continues through the queue and shows lock-screen controls (play, pause, next,
   previous). When you open the app again it goes back to the YouTube player at the same spot.
   Turn on: Settings -> "Keep playing when the screen is locked". */
(()=>{
'use strict';
const SERVER='https://music-ylss.onrender.com';                 /* the server that runs server.js (the same one as the download button) */
const KEY='adjBg',get=()=>{try{return localStorage.getItem(KEY)==='1'}catch(e){return false}};
const A=new Audio();A.preload='auto';A.setAttribute('playsinline','');
let bg=false,fails=0,unlocked=false;

/* iOS only lets an audio tag start later if one tap has already "unlocked" it: play a silent clip on the first touch */
function silent(){const n=800,b=new ArrayBuffer(44+n*2),v=new DataView(b),w=(o,s)=>[...s].forEach((c,i)=>v.setUint8(o+i,c.charCodeAt(0)));
  w(0,'RIFF');v.setUint32(4,36+n*2,true);w(8,'WAVEfmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,16000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);w(36,'data');v.setUint32(40,n*2,true);
  let s='';new Uint8Array(b).forEach(x=>s+=String.fromCharCode(x));return'data:audio/wav;base64,'+btoa(s)}
function unlock(){
  if(unlocked||!get())return;unlocked=true;
  try{A.src=silent();A.play().then(()=>A.pause()).catch(()=>{unlocked=false})}catch(e){unlocked=false}
}
['touchend','pointerdown','click'].forEach(t=>document.addEventListener(t,unlock,{passive:true}));

const tag=t=>{try{const n=names(t);return{title:n.song||t.title,artist:n.art||t.ch||''}}catch(e){return{title:t.title,artist:t.ch||''}}};
function meta(t){
  if(!('mediaSession' in navigator)||!window.MediaMetadata)return;
  const m=tag(t);navigator.mediaSession.metadata=new MediaMetadata({title:m.title,artist:m.artist,album:'Auto DJ',artwork:[{src:'https://i.ytimg.com/vi/'+t.id+'/hqdefault.jpg',sizes:'480x360',type:'image/jpeg'}]});
}
function controls(on){
  if(!('mediaSession' in navigator))return;
  const set=(a,f)=>{try{navigator.mediaSession.setActionHandler(a,on?f:null)}catch(e){}};
  set('play',()=>A.play());set('pause',()=>A.pause());
  set('nexttrack',()=>go(idx+1));set('previoustrack',()=>go(idx-1));
  set('seekto',d=>{if(d.seekTime!=null)A.currentTime=d.seekTime});
}
function go(i,at){
  if(!queue.length)return;
  idx=(i+queue.length)%queue.length;
  for(let k=0;k<queue.length&&isBanned(queue[idx]);k++)idx=(idx+(i<idx?-1:1)+queue.length)%queue.length;   /* blocked songs are skipped here too */
  const t=queue[idx];
  A.src=SERVER+'/stream/'+t.id;
  if(at>0)A.addEventListener('loadedmetadata',()=>{try{A.currentTime=at}catch(e){}},{once:true});
  A.play().catch(()=>{});meta(t);
  try{render()}catch(e){}
  if(radioOn&&queue.length-idx<=4&&!extending)try{extendRadio()}catch(e){}
}
A.addEventListener('playing',()=>{fails=0;if('mediaSession' in navigator)navigator.mediaSession.playbackState='playing'});
A.addEventListener('pause',()=>{if(bg&&'mediaSession' in navigator)navigator.mediaSession.playbackState='paused'});
A.addEventListener('ended',()=>{if(bg)go(idx+1)});
A.addEventListener('error',()=>{if(!bg)return;if(++fails<=3)go(idx+1);else{bg=false;controls(false)}});   /* the server could not stream a song: skip it, give up after 3 in a row */

/* screen locked / app left  ->  audio tag takes over */
function leave(){
  if(!get()||bg||!running||paused||!queue[idx])return;
  const pos=yPos(fd&&fd.phase==='fade'?fd.inn:active);
  try{P[0].pauseVideo();P[1].pauseVideo()}catch(e){}
  fd=null;fading=false;pre=null;running=false;bg=true;fails=0;
  controls(true);go(idx,pos);
}
/* app opened again  ->  back to the YouTube player at the same spot */
function back(){
  if(!bg)return;
  const pos=A.currentTime||0,wasPaused=A.paused;
  A.pause();bg=false;controls(false);
  try{hardStart(pos)}catch(e){}
  if(wasPaused)setTimeout(()=>{if(running&&!paused)$('pp').click()},1800);
}
document.addEventListener('visibilitychange',()=>document.hidden?leave():back());
addEventListener('pagehide',leave);
addEventListener('pageshow',()=>{if(!document.hidden)back()});

/* Settings switch */
try{
  const host=document.getElementById('shSet');
  if(host){
    const d=document.createElement('div');d.style.cssText='margin-top:12px;font-size:13px';
    d.innerHTML='<label><input type="checkbox" id="bgOn"> Keep playing when the screen is locked (iPhone)</label><small style="display:block;opacity:.6;margin-top:3px">Plays the audio from your server while the app is in the background. No crossfades while locked.</small>';
    host.appendChild(d);
    const c=d.querySelector('input');c.checked=get();
    c.onchange=()=>{try{localStorage.setItem(KEY,c.checked?'1':'0')}catch(e){}if(c.checked)unlock()};
  }
}catch(e){}
})();
