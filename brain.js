/* brain.js: the DJ's judgment. Loads after app.js and vibe.js and wraps their functions; it does not edit them.
   1. Picks the next song from what is coming up, using your taste, artist spacing, energy flow and time of day.
   2. Chooses each transition (FORCED TO CROSSFADE ONLY).
   3. Plays loved songs longer and songs you ignore shorter.
   4. Remembers the queue and the exact second, and restores them when you come back.
   5. Remembers your Google sign-in and renews it when it expires.
   6. STRICT GENRE & TEMPERATURE LOCK: Keeps the vibe consistent.
   7. ARTIST MOOD LOCK: starting from one artist or song locks the session on that artist (energy guard still applies).
   8. CLASSIC ERA: an old starting song (year, title, channel, tags, description) switches the session to classic songs automatically.
   9. 10-SONG SLOTS: 6 same-artist classics, 2 similar classic artists, 1 newer song by the artist, 1 tempo-matched song.
   10. THE LOCK IS OPT-IN: only the "Artist" radio (or a single typed artist) switches it on. The Artist lock button at the bottom-left of the player turns it on/off at any time.
       With the lock off, the same artist is never played back to back or again within the last 3 songs.
   11. HOOKS: window.djEra / djEn / djSlots / djPickNext are used by radio.js, radiomode.js and catalog.js. */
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

// ===================== ARTIST MOOD LOCK + CLASSIC ERA + 10-SONG SLOTS =====================
const THIS_Y=new Date().getFullYear();
const oldCut=()=>THIS_Y-(+J('adjDJCfg',{}).classicAge>0?+J('adjDJCfg',{}).classicAge:12);   /* "classic" = released this many years ago or more (default 12) */
const WORDS=/\b(classics?|old[ -]?school|oldskool|throwbacks?|retro|vintage|oldies|golden (?:era|age|years))\b/i;
const DECADE=/\b(?:19)?[5-9]0['’]?s\b|\b2000['’]?s\b/i;
const minYear=s=>{const y=[...String(s||'').matchAll(/\b(19[5-9]\d|20[0-2]\d)\b/g)].map(m=>+m[1]).filter(v=>v<=THIS_Y);return y.length?Math.min(...y):null};
const textOld=s=>WORDS.test(s)||DECADE.test(s);

// release year per video id (kept in localStorage so the same song is never looked up twice)
const PUB=J('adjEra',{});let eraFail=0;
function parseEra(v){
  const sn=v.snippet||{},desc=sn.description||'',ys=[];
  const rel=desc.match(/Released on:\s*((?:19|20)\d\d)/i);if(rel)ys.push(+rel[1]);      // "Provided to YouTube" uploads
  const rec=desc.match(/℗\s*((?:19|20)\d\d)/);if(rec)ys.push(+rec[1]);
  const ty=minYear(sn.title);if(ty!=null)ys.push(ty);
  const strong=ys.length>0;                                                            // a release year, not just an upload date
  const py=+String(sn.publishedAt||'').slice(0,4);if(py>=2005)ys.push(py);
  const ok=ys.filter(n=>n>=1950&&n<=THIS_Y);                                           // a song can't be newer than its earliest sign
  return{y:ok.length?Math.min(...ok):null,w:!strong,txt:textOld((sn.tags||[]).join(' ')+' '+desc.slice(0,400))};   // w = year is only the upload date (re-uploads lie)
}
async function ensureEra(ids){
  const need=[...new Set(ids)].filter(id=>id&&!PUB[id]);
  if(!need.length||Date.now()-eraFail<20000)return;
  for(let i=0;i<need.length;i+=50){
    const part=need.slice(i,i+50);
    try{
      const j=await yt('videos?part=snippet&id='+part.join(','));
      (j.items||[]).forEach(v=>PUB[v.id]=parseEra(v));
      part.forEach(id=>{if(!PUB[id])PUB[id]={y:null,txt:false}});
    }catch(e){eraFail=Date.now();break}
  }
  const ks=Object.keys(PUB);if(ks.length>3000)ks.slice(0,600).forEach(k=>delete PUB[k]);
  W('adjEra',PUB);
}
// 'old' | 'new' | '?'  (? = year not known yet)
function eraOf(t){
  const p=PUB[t.id],ttl=(t.title||'')+' '+(t.ch||'');
  if(textOld(ttl))return'old';
  if(p&&p.y!=null)return(p.y<=oldCut()||(p.w&&p.txt))?'old':'new';
  if(p&&p.txt)return'old';
  const ty=minYear(ttl);if(ty!=null)return ty<=oldCut()?'old':'new';
  return'?';
}
function classicWhy(t,m){
  const p=PUB[t.id],ttl=(t.title||'')+' '+(t.ch||''),txt=[(m.tags||[]).join(' '),(m.desc||'').slice(0,400)].join(' ');
  if(textOld(ttl))return'tagged classic / old school';
  if(p&&p.y!=null){if(p.y<=oldCut())return'released '+p.y;return p.w&&((p&&p.txt)||textOld(txt))?'described as classic / old school':''}
  if((p&&p.txt)||textOld(txt))return'described as classic / old school';
  const ty=minYear(t.title);return ty!=null&&ty<=oldCut()?'title says '+ty:'';
}

// the session lock
const blankLK=()=>({on:false,key:'',name:'',genre:'',fams:[],classic:false,why:'',n:0,last:'',known:new Set(),pick:'',slot:'',fillAt:0,fillN:0,filling:false});
let LK=blankLK(),seeding=false,lockEl=null,lockBtn=null;
const lockLive=()=>LK.on&&djOn;
const artistOnly=()=>LK.on&&radioOn&&!!window.radioMode&&window.radioMode.type==='artist';   // the "Artist" radio: this artist's songs only, no similar artists
const ofArtist=t=>!!LK.key&&byArt(t,LK.key);
const pubLK=()=>LK.on?{on:true,key:LK.key,name:LK.name,genre:LK.genre,fams:LK.fams,classic:LK.classic,why:LK.why,n:LK.n,last:LK.last}:null;
const ICON_LOCKED='<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>';
const ICON_OPEN='<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 7.5-2"/>';
function lockBtnUI(){                                                       // the pop-out button at the bottom-left of the player
  if(!lockBtn)return;
  lockBtn.classList.toggle('on',!!LK.on);lockBtn.setAttribute('aria-pressed',LK.on?'true':'false');
  lockBtn.querySelector('svg').innerHTML=LK.on?ICON_LOCKED:ICON_OPEN;
  lockBtn.querySelector('span').textContent=LK.on?'Locked: '+(LK.name||'artist'):'Artist lock off';
  lockBtn.title=LK.on?'Artist lock is ON: the radio stays with '+LK.name+' and similar songs. Tap to turn it off':'Artist lock is OFF. Tap to keep the radio on this song\'s artist';
}
function lockUI(){
  try{lockBtnUI()}catch(e){}
  if(!lockEl)return;lockEl.firstChild.textContent=LK.on?'Artist lock: '+LK.name+(LK.classic?' · Classic era ('+LK.why+')':' · all eras'):'Artist lock: off';lockEl.lastChild.style.display=LK.on?'':'none'
}
function clearLock(quiet){const was=LK.on;LK=blankLK();lockUI();if(was&&!quiet)say('Artist lock off',[],2500)}
function restoreLock(l){
  LK=blankLK();
  if(l&&l.on&&l.key){Object.assign(LK,{on:true,key:l.key,name:l.name||'',genre:l.genre||'',fams:l.fams||[],classic:!!l.classic,why:l.why||'',n:+l.n||0,last:l.last||''});LK.known=new Set(queue.map(t=>t.id))}
  lockUI();
}
// counted = the starting song is already playing, validate = make sure the queue really is mostly this artist
function beginLock(name,seed,counted,validate){
  const key=artKey(name||'');
  if(key.length<3||!seed)return false;
  if(validate&&queue.filter(t=>byArt(t,key)).length<3)return false;
  const mine=LK=blankLK();
  Object.assign(LK,{on:true,key,name,n:counted?1:0,last:counted?seed.id:'',known:new Set(queue.map(t=>t.id))});
  lockUI();
  (async()=>{
    try{
      const[m]=await Promise.all([meta1(seed),ensureEra([seed.id])]);
      if(LK!==mine)return;                                                  // another session started meanwhile
      LK.fams=famsOf([m.title,...(m.tags||[]),...(m.topics||[]),m.desc||'',name].join(' | '));
      LK.genre=(profile(m).g[0]||'');
      const why=classicWhy(seed,m);LK.classic=!!why;LK.why=why;
      lockUI();
      say('Locked on '+name+(why?' · Classic era ('+why+')':''),[['Unlock',()=>clearLock()]],6000);
      eraAhead();fillCatalog();
    }catch(e){}
  })();
  return true;
}
let eraBusy=false;
async function eraAhead(){
  if(eraBusy||!LK.on||!LK.classic)return;eraBusy=true;
  try{await ensureEra(queue.slice(idx,idx+45).map(t=>t.id))}finally{eraBusy=false}
}
// called on every song change: counts slots, notices when you started something else
function lockTick(){
  if(!LK.on||seeding)return;
  const t=queue[idx];if(!t)return;
  if(!LK.known.has(t.id)){
    const win=queue.slice(Math.max(0,idx-2),idx+8),unk=win.filter(x=>!LK.known.has(x.id)).length;
    if(unk>=win.length*.6)return clearLock();                               // the whole queue changed: a different session
    LK.known.add(t.id);LK.last=t.id;return;                                 // one song you queued yourself: plays, but is not a slot
  }
  if(LK.last!==t.id){LK.last=t.id;LK.n++}
  eraAhead();
}

// one 10-song cycle: A = same artist (classic), S = similar artist (same genre + era), T = tempo match, N = newer song by the artist
const SLOTS=['A','A','S','A','T','A','A','S','A','N'];
const WIN=40;
const hayB=t=>{const x=meta[t.id];return(x?[x.title,x.ch,x.desc,...(x.tags||[]),...(x.topics||[])]:[t.title,t.ch]).join(' | ').toLowerCase()};
const songKey=t=>{try{return window.normSeed?normSeed(t).key:(names(t).art+'|'+names(t).song).toLowerCase()}catch(e){return t.id}};
function genreOK(t,cur){                                                    // for songs by OTHER artists
  const tf=famsOf(hayB(t));
  if(LK.fams.length&&tf.length&&!tf.some(k=>LK.fams.includes(k)))return false;
  if((LK.fams.includes('gospel')||isGospel(cur))&&!isGospel(t)&&!tf.includes('gospel'))return false;
  if(isAmapiano(cur)&&!isAmapiano(t))return false;
  return true;
}
function slotPick(){
  if(typeof djOn!=='undefined'&&!djOn)return;                            // DJ off: never reorder
  const T=taste(),cur=queue[idx];if(!cur)return;
  for(let i=Math.min(queue.length,idx+12)-1;i>idx;i--)if(((T.tr||{})['yt'+queue[i].id]||0)<=-4)queue.splice(i,1);   // disliked songs still go
  if(idx+1>=queue.length)return;
  const hr=B.h[bucket()]||{},rec=J('adjRecent',[]).map(r=>r.id),ce=en(cur),cb=bpmEst(cur),ca=ak(cur).toLowerCase(),ck=songKey(cur),ra=B.recent.slice(-3);
  const kind=artistOnly()?'A':SLOTS[LK.n%SLOTS.length],cand=[];
  for(let i=idx+1;i<Math.min(queue.length,idx+1+WIN);i++){
    const t=queue[i],d=Math.abs(en(t)-ce);
    if(d>=2||songKey(t)===ck)continue;                                      // ENERGY GUARD (same rule as before) + not the song that is playing
    const a=ak(t).toLowerCase();
    cand.push({i,t,d,a,own:ofArtist(t),era:eraOf(t),bd:Math.abs(bpmEst(t)-cb),
      sc:score(T,t)+Math.min(3,(hr[ak(t)]||0)*.4)-(rec.includes(t.id)?3:0)});
  }
  const okEra=c=>!LK.classic||c.era!=='new';                                // classic slots never take a newer release
  const eraB=c=>LK.classic?(c.era==='old'?2.5:c.era==='?'?0:-9):0;
  const pen=c=>c.d*5+c.bd/20;                                               // 1 energy step = 5 points, 20 BPM = 1 point
  const best=(list,f)=>{let b=null,bs=-1e9;for(const c of list){const s=f(c)+Math.random()*1.2;if(s>bs){bs=s;b=c}}return b};
  const pick={
    A:()=>best(cand.filter(c=>c.own&&okEra(c)),c=>c.sc+eraB(c)-pen(c)),
    N:()=>LK.classic?best(cand.filter(c=>c.own&&c.era==='new'&&c.d===0&&c.bd<=15),c=>c.sc-c.bd/10):null,   // only if energy AND tempo fit smoothly
    S:()=>best(cand.filter(c=>!c.own&&okEra(c)&&genreOK(c.t,cur)&&c.a!==ca&&!ra.includes(c.a)),c=>c.sc+eraB(c)-pen(c)),
    T:()=>best(cand.filter(c=>(c.own||genreOK(c.t,cur))&&okEra(c)&&c.sc>-1&&c.a!==ca),c=>c.sc*.5+eraB(c)-c.bd/6-c.d*5+(c.own?1:0))
  };
  const ORDER={A:'AST',N:'NAT',S:'SAT',T:'TAS'};
  if(radioOn&&(cand.filter(c=>c.own&&okEra(c)).length<5||cand.filter(c=>!c.own&&okEra(c)&&genreOK(c.t,cur)).length<2))fillCatalog();
  for(const k of ORDER[kind]){
    const c=pick[k]();if(!c)continue;
    LK.pick=c.t.id;LK.slot=kind+(k===kind?'':'>'+k);
    if(c.i>idx+1){const[t]=queue.splice(c.i,1);queue.splice(idx+1,0,t)}
    return;
  }
}
// tempo nudge used while locked: only songs that belong to the active mood, never a random outside artist
function lockedTempo(){
  if(typeof djOn!=='undefined'&&!djOn)return;                            // DJ off: never reorder
  const nx=queue[idx+1];
  if(!nx||(LK.pick&&nx.id===LK.pick))return;                                // slotPick chose this on purpose: leave it
  const cur=queue[idx],ce=en(cur),cb=bpmEst(cur);
  const fit=t=>Math.abs(en(t)-ce)<2&&(!LK.classic||eraOf(t)!=='new')&&(ofArtist(t)||genreOK(t,cur));
  const d=t=>Math.abs(bpmEst(t)-cb);
  let b=-1,bd=fit(nx)?d(nx):1e9;
  for(let i=idx+2;i<Math.min(queue.length,idx+10);i++){const t=queue[i];if(fit(t)&&d(t)<bd-4){bd=d(t);b=i}}
  if(b>idx+1){const[t]=queue.splice(b,1);queue.splice(idx+1,0,t)}
}
// brings in more of the artist's catalog and similar classic artists when the queue is running thin (endless radio only)
async function fillCatalog(){
  if(!LK.on||!radioOn||LK.filling||LK.fillN>=8||Date.now()-LK.fillAt<120000)return;
  const mine=LK;LK.filling=true;LK.fillAt=Date.now();const n=LK.fillN++;
  const nm=LK.name,g=LK.genre||'',mod=['','best','top','popular','hits'][n%5];
  const only=artistOnly();
  const qs=only?[[nm+' '+mod+' songs',25,'viewCount'],[nm+' feat ft',20,'viewCount']]
    :LK.classic
    ?[[nm+' '+mod+' songs',25,'viewCount'],[nm+' old school classics',20],[nm+' new song '+THIS_Y,10,'date'],['songs like '+nm+' '+g+' throwback classics '+mod,25],[g+' old school classics',20]]
    :[[nm+' '+mod+' songs',25,'viewCount'],['songs like '+nm+' '+g+' '+mod,25]];
  try{
    const res=(await Promise.all(qs.map(([q,k,o])=>search(q.replace(/\s+/g,' ').trim(),k,o).catch(()=>[])))).flat();
    if(LK!==mine)return;
    const have=new Set(queue.map(t=>t.id)),keys=new Set(queue.map(songKey));
    let l=uniq(res).filter(t=>!have.has(t.id)&&!keys.has(songKey(t)));
    await ensureEra(l.map(t=>t.id));
    if(LK!==mine)return;
    const cur=queue[idx]||queue[0];let fresh=0;
    l=l.filter(t=>{
      if(only)return ofArtist(t);
      const e=eraOf(t);
      if(ofArtist(t)){if(LK.classic&&e==='new')return++fresh<=3;return true}
      return(!LK.classic||e==='old')&&genreOK(t,cur);
    }).slice(0,30);
    l.forEach(t=>{queue.push(t);LK.known.add(t.id)});
    if(l.length){try{render()}catch(e){}}
  }catch(e){}finally{mine.filling=false}
}
window.djLock={
  set(name){const t=queue[idx];if(!t)return false;return beginLock(name||(window.normSeed?normSeed(t).art:names(t).art),t,true,false)},
  clear(){clearLock()},
  classic(on){if(LK.on){LK.classic=!!on;LK.why=on?'set by you':'';lockUI();if(on){eraAhead();fillCatalog()}}},
  status(){return{on:LK.on,artist:LK.name,classic:LK.classic,why:LK.why,songsPlayed:LK.n,nextSlot:SLOTS[LK.n%SLOTS.length],lastSlotUsed:LK.slot}}
};

// ===================== HOOKS FOR radio.js / radiomode.js: they build lists with the same era and energy rules =====================
window.djEn=en;                                    // the same energy guard everywhere
window.djSlots=SLOTS;                              // the same 10-song pattern everywhere
window.djEra={
  of:eraOf,                                        // 'old' | 'new' | '?'
  ensure:ensureEra,                                // fills in release years for ids we have not seen yet
  year:t=>{const p=PUB[t&&t.id];return p&&p.y!=null?p.y:null},   // release year (or the first sign of one), null if unknown
  cut:oldCut,                                      // "classic" = this year or older
  why:(seed,m)=>classicWhy(seed,m||{}),            // '' = not classic, otherwise the reason it is
  SLOTS
};
// radio and the endless queue ask for the next pick themselves while a catalog song plays (the YouTube player does it through warmNext)
window.djPickNext=function(){try{smartPick()}catch(e){}try{tempoPick()}catch(e){}};

// --- ARTIST SPACING: with the lock OFF the same artist is never played back to back or again within the last 3 songs ---
const recentArts=()=>{const cur=queue[idx],a=cur?ak(cur).toLowerCase():'';return new Set([a,...B.recent.slice(-3)].filter(Boolean))};
function spaceArtists(){
  if(typeof djOn!=='undefined'&&!djOn)return;                            // DJ off: never reorder
  const cur=queue[idx],nx=queue[idx+1];if(!cur||!nx)return;
  const R=recentArts(),ce=en(cur);
  if(!R.has(ak(nx).toLowerCase()))return;                                   // next song is already a different artist
  for(let i=idx+2;i<Math.min(queue.length,idx+16);i++){
    const t=queue[i];
    if(R.has(ak(t).toLowerCase())||Math.abs(en(t)-ce)>=2)continue;           // different artist AND no slow-to-fast clash
    const[m]=queue.splice(i,1);queue.splice(idx+1,0,m);return;
  }
}

// --- VIBE PICK: the next song for a radio WITHOUT the artist lock. Looks at the next 40 songs and takes the one that fits the playing song best:
//     energy (a slow song never jumps to a banger), BPM, your taste, the time of day and the artist spacing. The radio list order (hits first) is only a small tie-breaker.
function vibePick(){
  if(typeof djOn!=='undefined'&&!djOn)return;                            // DJ off: never reorder
  const cur=queue[idx];if(!cur)return;
  const T=taste(),hr=B.h[bucket()]||{},rec=J('adjRecent',[]).map(r=>r.id),R=recentArts(),ce=en(cur),cb=bpmEst(cur),ck=songKey(cur);
  for(let i=Math.min(queue.length,idx+12)-1;i>idx;i--)if(((T.tr||{})['yt'+queue[i].id]||0)<=-4)queue.splice(i,1);   // songs you disliked still go
  if(idx+1>=queue.length)return;
  let best=-1,bs=-1e9;
  for(let i=idx+1;i<Math.min(queue.length,idx+1+WIN);i++){
    const t=queue[i],d=Math.abs(en(t)-ce);
    if(d>=2||songKey(t)===ck)continue;                                       // ENERGY GUARD + not the song that is playing
    let sc=score(T,t)+Math.min(3,(hr[ak(t)]||0)*.4)-(rec.includes(t.id)?3:0);
    sc-=d*5+Math.abs(bpmEst(t)-cb)/20;                                       // 1 energy step = 5 points, 20 BPM = 1 point
    sc-=(i-idx-1)*.08;                                                       // list order (hits first) as a gentle tie-breaker
    if(R.has(ak(t).toLowerCase()))sc-=12;                                    // same artist as the last songs: only if nothing else fits
    sc+=Math.random()*1.2;
    if(sc>bs){bs=sc;best=i}
  }
  if(best>idx+1){const[t]=queue.splice(best,1);queue.splice(idx+1,0,t)}
}

// --- GENRE & TEMPERATURE BOUNCER ---
const isGospel = t => /gospel|worship|praise|christian|jesus/i.test((t?.title||'') + ' ' + (t?.ch||''));
const isAmapiano = t => /amapiano|yanos|log drum/i.test((t?.title||'') + ' ' + (t?.ch||''));

/* The DJ picks the best next song for the vibe and tempo, but ONLY from the next few songs of the list (default 8), so the list stays roughly in its own order.
   Change the number with  localStorage.adjPickWindow = '10'  (or any number). The rest of the list is untouched and comes back behind them. */
window.__pickWindow=(()=>{try{return Math.max(2,+localStorage.getItem('adjPickWindow')||8)}catch(e){return 8}})();
window.__noResort=true;                                                  /* a search result list is not re-sorted as a whole */
window.__windowed=function(fn){return function(){
  const W=window.__pickWindow||8;
  if(typeof queue!=='undefined'&&queue.length>idx+1+W){
    const tail=queue.splice(idx+1+W);
    try{return fn.apply(this,arguments)}finally{for(const t of tail)queue.push(t)}
  }
  return fn.apply(this,arguments);
}};
function smartPick(){return window.__windowed(_smartPick)()}
function _smartPick(){
  LK.pick='';
  if(typeof djOn!=='undefined'&&!djOn)return;                            // DJ off: the list plays in its own order, nothing is picked or moved
  if(!smartOK||pre||queue.length<3||idx+2>=queue.length)return;
  if(lockLive())return slotPick();                                       // artist lock on: the 10-song slot picker decides
  if(radioOn){if(window.djNext&&window.djNext.pick&&window.djNext.pick())return;return vibePick()}   // radio without a lock: nextsong.js picks first (genre, beat, energy, momentum, feedback); vibePick() is the fallback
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

function tempoPick(){return window.__windowed(_tempoPick)()}
function _tempoPick(){
  if(!djOn||!smartOK||pre||queue.length<3||idx+1>=queue.length)return;
  if(lockLive())return lockedTempo();                                    // never overwrite a slot pick with an outside artist
  if(radioOn)return;                                                      // vibePick already matched energy + BPM for the radio
  
  const cur = queue[idx];
  const curTier = tierOf(cur);
  const ce = en(cur);
  let best = -1, bd = 9;
  const R = recentArts();

  for(let i=idx+1;i<queue.length;i++){
    const t = queue[i];

    // Skip if it breaks the energy rule
    if (Math.abs(en(t) - ce) >= 2) continue;
    // Skip an artist that just played (the tempo match must never bring the same artist back)
    if (R.has(ak(t).toLowerCase())) continue;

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
window.warmNext=function(dir=1,at=null){if(dir===1&&at==null){try{smartPick()}catch(e){}try{tempoPick()}catch(e){}try{window.__pinNext&&window.__pinNext()}catch(e){}}return _w.call(this,dir,at)};
const _ot=window.onTrack;
window.onTrack=function(){
  const r=_ot.apply(this,arguments);
  try{metaAhead()}catch(e){}
  try{lockTick()}catch(e){}
  try{const t=queue[idx],a=t&&ak(t);if(a){const h=B.h[bucket()]=B.h[bucket()]||{};h[a]=(h[a]||0)+1;
    const ks=Object.keys(h);if(ks.length>80)ks.sort((x,y)=>h[x]-h[y]).slice(0,20).forEach(k=>delete h[k]);
    B.recent=[...B.recent.slice(-5),a.toLowerCase()];saveB()}}catch(e){}
  return r;
};

const _lf=window.limitFor;
window.limitFor=function(d,s,i){
  let L=_lf.call(this,d,s,i);
  try{if(typeof strictLen==='function'&&strictLen())return Math.min(d,L)}catch(e){}   /* set time is strict: taste may not lengthen or shorten it */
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
  W('adjQ',{q:queue.slice(a,idx+400).map(({id,title,ch})=>({id,title,ch})),i:idx-a,t:Math.floor(c),radio:radioOn,src:SRC,lock:pubLK(),at:Date.now()});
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
  queue=Q.q;idx=Q.i;radioOn=!!Q.radio;SRC=Q.src||SRC;restoreLock(Q.lock);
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
      r.onclick=()=>{$('home').classList.remove('open');queue=q.q;idx=q.i;radioOn=!!q.radio;restoreLock(q.lock);hardStart(0)};
      if((q.t||0)>5){const b=document.createElement('button');b.textContent='Resume at '+fmt(q.t);
        b.onclick=()=>{$('home').classList.remove('open');queue=q.q;idx=q.i;radioOn=!!q.radio;restoreLock(q.lock);hardStart(q.t)};r.after(b)}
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
  const vv=fab('vVid','Switch between audio and video',AUD,()=>$('bVid').click());vv.classList.add('small');$('box').appendChild(vv);   /* bottom-left of the cover: where the Artist lock used to be */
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
  /* Offline button: always in the dock and in Settings (it used to exist only on the start menu, which never got it) */
  $('bOff').onclick=()=>openStudio();
  $('offs').onclick=()=>openStudio();
  $('mans').onclick=()=>{document.querySelectorAll('.sheet.open').forEach(s=>s.classList.remove('open'));$('bMan').click()};
  /* app.js bound the Home button and drew the first start menu BEFORE this file wrapped showHome, so redo both with the wrapped version */
  $('bHome').onclick=()=>window.showHome();
  if($('home').classList.contains('open'))window.showHome();
}

// --- session starts: where the lock is set, kept or cleared ---
{
  const _pq=window.playQs;                                                // typed artist(s) / genre chips
  window.playQs=async function(qs){
    const q0=queue;let art=null;
    window.radioMode=null;window.djRadioMode=null;                       // a typed mix is not an Artist / Era radio from an earlier press
    try{
      const l=Array.isArray(qs)?qs:[],gen=l.filter(q=>GENRES.some(g=>g[1]===q));
      const arts=l.filter(q=>!gen.includes(q)).map(q=>String(q).replace(/\s+songs?$/i,'').trim()).filter(Boolean);
      if(arts.length===1&&!gen.length)art=arts[0];                        // exactly one artist and no genre chip = artist session
    }catch(e){}
    seeding=true;
    try{await _pq.apply(this,arguments)}finally{seeding=false}
    if(queue===q0)return;                                                 // search failed or found nothing: keep whatever was locked
    if(art&&beginLock(art,queue[0],true,true))radioSeed=queue.find(t=>ofArtist(t))||queue[0];   // endless radio extends from this artist
    else clearLock(true);                                                 // genre-only or multi-artist mix: unlocked
  };
  const _sr=window.startRadio;                                            // "radio from this song", links, home recommendations
  window.startRadio=async function(seed,i,opt){
    const q0=queue;seeding=true;
    try{await _sr.apply(this,arguments)}finally{seeding=false}
    if(queue===q0||!queue[0])return;
    if(!(opt&&opt.lock===true))return clearLock(true);                    // only the "Artist" radio (lock:true) locks. Mixed / Era / home / links are free radios
    let nm='';try{nm=(window.normSeed?normSeed(seed).art:names(seed).art)||names(seed).art}catch(e){}
    if(!beginLock(nm,queue[0],true,false))clearLock(true);
  };
  const _er=window.extendRadio;
  window.extendRadio=async function(){const r=await _er.apply(this,arguments);if(LK.on)queue.forEach(t=>LK.known.add(t.id));return r};
  const _sq2=window.setQueue;                                             // your own lists (Liked, My Playlist...) are never locked
  window.setQueue=function(items){if(!seeding&&LK.on)clearLock(true);return _sq2.apply(this,arguments)};
  lockEl=document.createElement('div');lockEl.style.cssText='margin-top:12px;font-size:13px;opacity:.8';
  lockEl.innerHTML='<span></span> <button type="button" style="margin-left:8px">Unlock</button>';
  lockEl.lastChild.onclick=()=>clearLock();$('shSet').appendChild(lockEl);

  // the Artist lock button: bottom-left corner of the player (the Download button is the mirror image at the bottom-right)
  lockBtn=document.createElement('button');lockBtn.id='bLock';lockBtn.type='button';lockBtn.className='lk-btn';
  lockBtn.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"></svg><span></span>';
  lockBtn.onclick=e=>{
    e.preventDefault();e.stopPropagation();
    if(LK.on)return clearLock();                                          // ON  -> OFF: the radio is free to play any similar artist
    if(!queue[idx])return say('Play a song first, then lock on its artist.',[],3000);
    if(!window.djLock.set())say('Could not lock on this artist.',[],3000);  // OFF -> ON: lock on the artist of the song that is playing
  };
  ($('box')||document.body).appendChild(lockBtn);
  lockUI();
}

{const bd=document.createElement('small');bd.style.cssText='display:block;margin-top:14px;opacity:.55';bd.textContent='Build 12: Artist lock button, 3-way radio (Artist / Mixed / Era), catalog download button';$('shSet').appendChild(bd)}

['gesturestart','gesturechange','gestureend'].forEach(t=>document.addEventListener(t,e=>e.preventDefault(),{passive:false}));
document.addEventListener('touchmove',e=>{if(e.touches.length>1)e.preventDefault()},{passive:false});
})();
