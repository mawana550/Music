/* region.js: in sub-Saharan Africa the DJ and radios never ADD Indian, Arabic, Spanish/Latin or East Asian songs on their own.
   Anything you search for, pick, like or load from your own playlist still plays. Loads last. */
(()=>{
'use strict';
const HERE=/^Africa\/(?!Cairo|Casablanca|Algiers|Tunis|Tripoli|Khartoum|El_Aaiun|Ceuta)/;
let tz='';try{tz=Intl.DateTimeFormat().resolvedOptions().timeZone||''}catch(e){}
if(!HERE.test(tz))return;

const KINDS={
  indian:/[\u0900-\u0D7F]|\b(bollywood|hindi|punjabi|tamil|telugu|kannada|malayalam|bhojpuri|haryanvi|bhajan|t-series|zee music|saregama|sony music india|yrf|speed records|arijit|neha kakkar|diljit|badshah|sidhu moose|guru randhawa|shreya ghoshal|jubin nautiyal|atif aslam|anirudh)\b/i,
  arabic:/[\u0600-\u06FF]|\b(arabic|arabian|khaleeji|amr diab|nancy ajram|elissa|saad lamjarred|mohamed ramadan|rotana)\b/i,
  spanish:/[¿¡ñ]|\b(spanish|latino?|latin (music|pop|trap)|reggaeton|bachata|salsa|cumbia|corridos?|mariachi|urbano|bad bunny|karol g|daddy yankee|j balvin|maluma|ozuna|peso pluma|rauw alejandro|anuel|feid|luis fonsi|corazón)\b/i,
  asian:/[\u3040-\u30FF\uAC00-\uD7AF\u4E00-\u9FFF\u0E00-\u0E7F]|\b(k-?pop|j-?pop|c-?pop|mandopop|cantopop|bts|blackpink|opm)\b/i
};
const load=(k,d)=>{try{return JSON.parse(localStorage.getItem(k))||d}catch(e){return d}};
const save=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch(e){}};
const mine=new Set(load('adjMineIds',[])),allowed=new Set(load('adjRegionAllow',[]));
const keep=t=>{if(t&&t.id&&!mine.has(t.id)){mine.add(t.id);save('adjMineIds',[...mine].slice(-800))}};
function kindOf(t){
  const x=(typeof meta!=='undefined'&&meta[t.id])||{};
  const text=[t.title,t.ch,...(x.tags||[]),...(x.topics||[])].join(' | ');
  return Object.keys(KINDS).find(k=>KINDS[k].test(text))||'';
}
/* may the app add or keep this song by itself? A song you chose opens its own style while it plays. */
function ok(t){
  const k=kindOf(t);
  if(!k||allowed.has(k)||mine.has(t.id)||(typeof loved!=='undefined'&&loved[t.id]))return true;
  const c=queue[idx];
  return !!c&&mine.has(c.id)&&kindOf(c)===k;
}
function clean(){
  try{
    let cut=0;
    for(let i=queue.length-1;i>idx;i--)if(!ok(queue[i])){queue.splice(i,1);cut++}
    if(cut){if(pre&&!fading&&(!queue[pre.i]||queue[pre.i].id!==deckVid[pre.inn]))pre=null;render()}
  }catch(e){}
}
const wrap=(name,before,after)=>{const o=window[name];if(typeof o!=='function')return;
  window[name]=function(...a){if(before)before(a);const r=o.apply(this,a);if(after)after();return r}};
wrap('playNow',a=>keep(a[0]));
wrap('playNext',a=>keep(a[0]));
wrap('addEnd',a=>keep(a[0]));
wrap('warmNext',clean);
wrap('hardStart',null,()=>setTimeout(clean,0));
const pool=window.radioPool;
if(pool)window.radioPool=async function(...a){const l=await pool.apply(this,a);return l.filter(ok)};
window.djRegion={clean,keep,ok,kindOf,
  allow(word){const k=/hindi|india|bollywood/.test(word)?'indian':/arab/.test(word)?'arabic':/spanish|latin/.test(word)?'spanish':/asian|korean|k-?pop|chinese|japanese/.test(word)?'asian':'';
    if(k){allowed.add(k);save('adjRegionAllow',[...allowed])}return k}};
setInterval(clean,3000);
})();
