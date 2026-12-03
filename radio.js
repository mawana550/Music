/* radio.js: a stricter radio. Loads after app.js and replaces radioPool(seed, meta, ext) (startRadio and extendRadio keep working as before).

   1. Seed:       title is cleaned (Official Video, Lyrics, HD, brackets, Remix, Live...) and split into primary artist, song and featured artists.
   2. Sources:    (a) YouTube Music radio through your server's /radio endpoint  ->  (b) music-only searches anchored on the seed artist and the
                  artists he/she collaborates with  ->  (c) your previous radio logic, only if both of the above come back nearly empty.
   3. Filtering:  non-music, mixes and compilations, clips under 45 s, songs over 5 min, same song twice (by videoId AND by artist+title).
   4. Ranking:    seed artist, collaborators and the same genre family first, genre and region conflicts pushed out, artists spaced apart.

   5. Locked radio: when brain.js has the session locked on an artist, the list is built by the brain's rules instead of steps 4's spacing:
                  the artist's classic songs first (6 of 10), similar classic artists (2), one newer song by the artist (1) and one tempo match (1),
                  every song checked against the energy guard. Old/new is detected from the seed song itself, even if you never type "classic".

   Settings (optional), in the browser console:  localStorage.adjRadioCfg = '{"minSec":45,"maxSec":300,"size":40,"useYTM":true}'  */
(()=>{
'use strict';
const OLD=window.radioPool;                                   /* the original, kept as the last resort */
const RADIO_SERVER='https://music-ylss.onrender.com';         /* same server as the download button; needs the new /radio endpoint */

const CFG=()=>{let c={};try{c=JSON.parse(localStorage.getItem('adjRadioCfg')||'{}')}catch(e){}
  return{minSec:c.minSec>=0&&c.minSec!=null?+c.minSec:45,maxSec:+c.maxSec>0?+c.maxSec:MAXSEC,size:+c.size>0?+c.size:40,useYTM:c.useYTM!==false}};

/* ---------------------------------------------------------------- 1. seed normalisation */
const BR=/[\(\[\{][^\)\]\}]*[\)\]\}]/g;
const TAGS=/\b(official|music video|lyric video|lyrics?|video|audio|visuali[sz]er|hd|hq|4k|8k|uhd|explicit|remaster(?:ed)?|full song|out now)\b/ig;
const VERS=/\b(remix|live|acoustic|version|edit|cover|sped up|slowed(?: ?\+? ?reverb)?|instrumental|radio edit|extended)\b/ig;
const SPLIT=/\s*(?:,|&|\bx\b|×|\bfeat\.?|\bft\.?|\bfeaturing\b|\bwith\b|\bvs\.?)\s*/i;
const cleanSong=s=>(s||'').replace(BR,' ').replace(/\|.*$/,' ').replace(TAGS,' ').replace(VERS,' ').replace(/["“”`]/g,'').replace(/\s*[-–—:]+\s*$/,'').replace(/\s+/g,' ').trim();
const chName=c=>(c||'').replace(/\s*-\s*Topic$/i,'').replace(/VEVO$/i,'').replace(/\bOfficial\b/ig,'').trim();
function normSeed(t){
  const raw=(t.title||'').replace(/\s+/g,' ').trim();
  const fm=raw.match(/[\(\[\s](?:feat\.?|ft\.?|featuring|with)\s+([^()\[\]|]+?)(?=\s[-–—]\s|[()\[\]|]|$)/i);
  const head=raw.replace(BR,' ').replace(/\|.*$/,' ').replace(/\s+/g,' ').trim();
  let art='',song='';const parts=head.split(/\s+[-–—]\s+/);
  if(parts.length>=2){art=parts[0];song=parts.slice(1).join(' - ')}
  else{const by=head.match(/^(.*)\s+by\s+(.+)$/i);if(by){song=by[1];art=by[2]}else{art=chName(t.ch);song=head}}
  const feats=[];const f2=song.match(/\s(?:feat\.?|ft\.?|featuring|with)\s+(.+)$/i);
  if(f2){feats.push(...f2[1].split(SPLIT));song=song.slice(0,f2.index)}
  if(fm)feats.push(...fm[1].split(SPLIT));
  const arts=art.split(SPLIT).map(x=>x.trim()).filter(Boolean),primary=arts[0]||chName(t.ch);
  const cs=cleanSong(song)||cleanSong(head);
  return{id:t.id,art:primary,arts:[...new Set([...arts,...feats.map(x=>x.trim()).filter(Boolean)])],song:cs,
    key:artKey(primary)+'|'+artKey(cs),ak:artKey(primary),flags:{remix:/remix/i.test(raw),live:/\blive\b/i.test(raw),inst:/instrumental/i.test(raw)}};
}
window.normSeed=normSeed;
const keyOf=t=>normSeed(t).key;

/* ---------------------------------------------------------------- 3. filters */
const NONMUSIC=/\b(vlogs?|skits?|trailer|teaser|reactions?|reacts?|reacting|memes?|funny|comedy|prank|challenge|interview|podcast|behind the scenes|making of|bts|tutorial|how to|review|news|documentary|episode|full album|album stream|compilation|megamix|dj mix|mixtape|mix \d{4}|non[- ]?stop|nonstop|mashup|medley|playlist|\d+ ?(hours?|hrs?)|best of|top \d+|greatest hits|karaoke|8d audio|nightcore|sped up|slowed|reverb|shorts?|ringtone|whatsapp status|full movie|gist|sermon|preaching|talk show)\b/i;
const MUSICY=/music|pop|hip hop|rock|jazz|soul|electronic|reggae|gospel|christian|r&b|country|classical|dance|afro|latin|rap|house|blues|folk|metal|funk|disco|ambient|techno|trap|drill|amapiano|dancehall/;
function hardOK(t,cfg,sn){
  const title=t.title||'';
  if(NONMUSIC.test(title))return false;
  if(/\blive\b/i.test(title)&&!sn.flags.live)return false;
  if(/\b(remix)\b/i.test(title)&&/\b(dj)\b/i.test(title)&&/\b(mix)\b/i.test(title))return false;
  const x=meta[t.id];
  if(x&&x.topics&&x.topics.length&&!x.topics.some(k=>MUSICY.test(k)))return false;                 /* YouTube itself says this is not music */
  const d=durs[t.id];
  if(d!=null&&d>0&&(d<cfg.minSec||d>cfg.maxSec))return false;
  return true;
}

/* ---------------------------------------------------------------- metadata (tags, topics, duration) in one call per 50 videos */
async function fullDetails(ids){
  const need=[...new Set(ids)].filter(id=>!(meta[id]&&meta[id].full));
  for(let i=0;i<need.length;i+=50){
    try{
      const j=await yt('videos?part=snippet,topicDetails,contentDetails&id='+need.slice(i,i+50).join(','));
      j.items.forEach(v=>{
        meta[v.id]={id:v.id,title:dec(v.snippet.title),ch:dec(v.snippet.channelTitle),chId:v.snippet.channelId,tags:(v.snippet.tags||[]).map(x=>x.toLowerCase()),
          topics:((v.topicDetails&&v.topicDetails.topicCategories)||[]).map(u=>decodeURIComponent(u.split('/').pop()).replace(/_/g,' ').toLowerCase().replace(/ music$/,'')),
          desc:(v.snippet.description||'').slice(0,400),full:1};
        durs[v.id]=isoSec(v.contentDetails&&v.contentDetails.duration);
      });
      try{if(window.djEra)window.djEra.feed(j.items)}catch(e){}      /* release years for the brain's classic-era check, from the same download */
    }catch(e){break}
  }
}

/* ---------------------------------------------------------------- 4. ranking */
const CL={afro:['afrobeat','afrobeats','afropop','afroswing','amapiano','highlife','gengetone','bongo flava','kidandali','dancehall','reggae','reggaeton','naija'],
  hiphop:['hip hop','hip-hop','rap','trap','drill','uk drill','grime'],rnb:['r&b','rnb','soul','pop'],dance:['house','edm','electronic','dance','lo-fi']};
const COMPAT={afro:['afro','rnb','dance'],hiphop:['hiphop','rnb'],rnb:['afro','hiphop','rnb','dance'],dance:['dance','afro','rnb']};
const clOf=h=>{const l=Object.keys(CL).filter(k=>CL[k].some(x=>wordIn(x,h)));const s=l.filter(k=>k!=='rnb');return s.length?s:l};   /* 'pop' / 'soul' alone is a weak signal */
const hayOf=t=>{const x=meta[t.id];return(x?[x.title,x.ch,x.desc,...x.tags,...x.topics]:[t.title,t.ch]).join(' | ').toLowerCase()};
const HI=/remix|club|dance|party|banger|amapiano|afrobeat|dancehall|hype|trap|drill|bass|edm|house|turn up|bounce|gbedu|street|freestyle|upbeat|energetic|workout/i;
const LO=/slowed|acoustic|lo-?fi|sad|piano|ballad|chill|sleep|calm|unplugged|instrumental|reverb|romantic|love song|worship|gospel|soul|relax|soft|slow|ambient/i;
const energy=s=>(HI.test(s)?1:0)-(LO.test(s)?1:0);
const GENERIC=new Set(['music','song','songs','official','video','audio','new','2023','2024','2025','2026','lyrics']);

function seedProfile(sn,m){
  const hay=[m.title,...(m.tags||[]),...(m.topics||[]),m.desc||'',sn.art].join(' | ').toLowerCase();
  return{fams:famsOf(hay),cl:clOf(hay),genres:GEN.filter(x=>wordIn(x,hay)),gospel:famsOf(hay).includes('gospel'),amapiano:wordIn('amapiano',hay),
    tags:new Set((m.tags||[]).filter(x=>!GENERIC.has(x))),en:energy((m.title||'')+' '+(m.ch||'')),hay};
}
function score(c,sn,sp,ctx){
  const hay=hayOf(c),x=meta[c.id]||{};let s=0;
  /* genre: families (gospel / rock / latin ...), then style clusters (afro / hip hop / r&b / dance) */
  const cf=famsOf(hay);
  if(sp.fams.length&&cf.length)s+=cf.some(k=>sp.fams.includes(k))?3:-10;
  if(sp.gospel&&!cf.includes('gospel'))s-=6;
  const cc=clOf(hay);
  if(sp.cl.length&&cc.length)s+=cc.some(k=>sp.cl.some(sk=>COMPAT[sk].includes(k)))?(cc.some(k=>sp.cl.includes(k))?2:0):-6;
  if(sp.amapiano&&!(wordIn('amapiano',hay)||wordIn('log drum',hay)||wordIn('yanos',hay)||wordIn('afro house',hay)))s-=5;
  const cg=GEN.filter(g=>wordIn(g,hay)),ov=cg.filter(g=>sp.genres.includes(g)).length;
  s+=Math.min(3,ov*1.5);if(sp.genres.length&&cg.length&&!ov)s-=2;
  const tagHit=(x.tags||[]).filter(tg=>sp.tags.has(tg)).length;s+=Math.min(2,tagHit*.5);
  /* who made it */
  const n=c.n||normSeed(c);
  if(n.ak===sn.ak)s+=4;
  else if(n.arts.some(a=>artKey(a)===sn.ak)||sn.arts.slice(1).some(a=>artKey(a)&&n.ak===artKey(a)))s+=3.5;
  else if(ctx.rel.has(n.ak))s+=2+Math.min(1.5,ctx.rel.get(n.ak)*.5);
  /* where it came from */
  if(c.src==='ytm'){s+=4-Math.min(4,(c.pos||0)/12);if(/UGC/.test(c.type||''))s-=1.5}
  /* region (only when we know both sides) */
  if(ctx.rc&&c.chId&&ctx.countries[c.chId]){const k=ctx.countries[c.chId];s+=k===ctx.rc?1.5:(AFR.includes(k)&&AFR.includes(ctx.rc)?0:-2.5)}
  s-=Math.abs(energy((c.title||'')+' '+(c.ch||''))-sp.en)*1.5;
  if(/ - Topic$/i.test(c.ch||'')||OFFA.test(c.title||'')||OFFV.test(c.title||''))s+=.5;
  return s;
}

/* picks the best songs, but never the same artist back to back, and at most 2 per artist (a few more for the seed artist) */
function arrange(pool,n,sn){
  const sorted=[...pool].sort((a,b)=>b.score-a.score),good=sorted.filter(c=>c.score>=1);
  const rest=[...(good.length>=Math.min(n,12)?good:sorted.filter(c=>c.score>=-.5))],out=[],cnt={},cap=a=>a===sn.ak?Math.max(3,Math.round(n*.2)):2;
  while(out.length<n&&rest.length){
    const recent=out.slice(-3).map(c=>c.n.ak);
    let i=rest.findIndex(c=>(cnt[c.n.ak]||0)<cap(c.n.ak)&&!recent.includes(c.n.ak));
    if(i<0&&out.length<8)i=rest.findIndex(c=>(cnt[c.n.ak]||0)<cap(c.n.ak));   /* only relax spacing when the list would be tiny */
    if(i<0)break;
    const c=rest.splice(i,1)[0];out.push(c);cnt[c.n.ak]=(cnt[c.n.ak]||0)+1;
  }
  return out;
}

/* ---------------------------------------------------------------- 4b. LOCKED RADIO: artist mood lock + classic era + 10-song slots
   Used only when brain.js says this session is locked (window.djCtx). A general radio ({lock:false}) keeps the normal ranking above.
   Same rules as the brain's slot picker:  A = same artist (classic) · S = similar artist, same genre + era · N = newer song by the artist
   (only if energy AND tempo fit) · T = tempo match.  The energy guard (|energy difference| < 2) is checked against the song before it. */
const SL=()=>window.djSlots||['A','A','S','A','T','A','A','S','A','N'];
const en2=t=>window.djEn?window.djEn(t):energy((t.title||'')+' '+(t.ch||''));
const bp2=t=>window.bpmEst?window.bpmEst(t):100;
const era2=t=>window.djEra?window.djEra.of(t):'?';
const SLOT_ORDER={A:'AST',N:'NAT',S:'SAT',T:'TAS'};          /* what to try if the first choice has nobody that fits */

function genreOK2(c,sp,ctx){                                   /* for songs by OTHER artists (same rule as the brain's genreOK) */
  const h=hayOf(c),cf=famsOf(h);
  if(ctx.fams.length&&cf.length&&!cf.some(k=>ctx.fams.includes(k)))return false;
  if(sp.gospel&&!cf.includes('gospel'))return false;
  if(sp.amapiano&&!(wordIn('amapiano',h)||wordIn('log drum',h)||wordIn('yanos',h)))return false;
  return true;
}
function lockQueries(ctx,kind,r){                              /* r = round, so every "extend" asks for different songs */
  const nm=ctx.name,g=ctx.genre||'',mod=['','best','top','hits','popular'][r%5],Y=new Date().getFullYear();
  if(kind==='own')return ctx.classic
    ?[[nm+' '+mod+' songs',25,'viewCount'],[nm+' old school classics '+mod,20],...(r%3===0?[[nm+' new song '+Y,10,'date']]:[])]
    :[[nm+' '+mod+' songs',25,'viewCount'],[nm+' feat ft '+mod,20]];
  return ctx.classic
    ?[['songs like '+nm+' '+g+' throwback classics '+mod,25],[g+' old school classics '+mod,20]]
    :[['songs like '+nm+' '+g+' '+mod,25]];
}
async function lockFetch(ctx,st,kind){
  const r=kind==='own'?st.rOwn++:st.rSim++;
  const res=(await Promise.all(lockQueries(ctx,kind,r).map(([q,k,o])=>search(q.replace(/\s+/g,' ').trim(),k,o).catch(()=>[])))).flat();
  return res.map(t=>({...t,src:kind==='own'?'artist':'related'}));
}
/* builds the list in the 10-song pattern, one song at a time, each checked against the song before it */
function arrangeSlots(pool,n,ctx,sp,from,slot0){
  const cl=ctx.classic,SLOTS=SL();
  const V=pool.map(c=>{const own=byArt(c,ctx.key),era=era2(c);
    return{c,own,era,bpm:bp2(c),e:en2(c),a:c.n.ak,g:own||genreOK2(c,sp,ctx),sc:c.score+(cl?(era==='old'?2.5:era==='new'?-9:0):0)}});
  const used=new Set(),out=[],sim={};
  let prev=from;
  const best=(list,f)=>{let b=null,bs=-1e9;for(const v of list){const s=f(v)+Math.random()*1.2;if(s>bs){bs=s;b=v}}return b};
  for(let k=0;k<n;k++){
    const kind=SLOTS[(slot0+k)%SLOTS.length],pe=en2(prev),pb=bp2(prev),pa=(prev.n||normSeed(prev)).ak,last3=out.slice(-3).map(v=>v.a);
    const free=V.filter(v=>!used.has(v)&&Math.abs(v.e-pe)<2);                       /* ENERGY GUARD: no slow-to-fast (or fast-to-slow) clash */
    const eraOK=v=>!cl||v.era!=='new';                                              /* classic slots never take a newer release */
    const pen=v=>Math.abs(v.e-pe)*5+Math.abs(v.bpm-pb)/20;
    const pick={
      A:()=>best(free.filter(v=>v.own&&eraOK(v)),v=>v.sc-pen(v)),
      N:()=>cl?best(free.filter(v=>v.own&&v.era==='new'&&v.e===pe&&Math.abs(v.bpm-pb)<=15),v=>v.sc-Math.abs(v.bpm-pb)/10):null,
      S:()=>best(free.filter(v=>!v.own&&v.g&&eraOK(v)&&v.a!==pa&&!last3.includes(v.a)&&(sim[v.a]||0)<2),v=>v.sc-pen(v)),
      T:()=>best(free.filter(v=>(v.own||v.g)&&eraOK(v)&&v.a!==pa),v=>v.sc*.5-Math.abs(v.bpm-pb)/6-Math.abs(v.e-pe)*5+(v.own?1:0)),
      F:()=>best(free.filter(v=>(v.own||v.g)&&eraOK(v)),v=>v.sc-pen(v))               /* last resort: only artist spacing is relaxed, mood / era / energy never are */
    };
    let got=null,how='';
    for(const s of SLOT_ORDER[kind]+'F'){got=pick[s]();if(got){how=s;break}}
    if(!got)break;                                                                   /* nothing fits the energy guard: stop here, better a short list than a clash */
    used.add(got);out.push(got);prev=got.c;if(!got.own)sim[got.a]=(sim[got.a]||0)+1;
    got.c.slot=kind+(how===kind?'':'>'+how);
  }
  return out.map(v=>v.c);
}
async function lockPool(seed,m,ext,ctx,cfg,sn,st){
  const want=ext?30:cfg.size,cl=ctx.classic,sp=st.sp;
  st.sp.lock=ctx;
  const from=ext&&queue.length?queue[queue.length-1]:seed;                           /* the song the new ones will follow */
  const slot0=ext?(((ctx.n||0)+queue.length-idx-1)%10+10)%10:1;                       /* keep counting the same 10-song cycle the brain is counting */
  const pool=()=>{const S=new Set(queue.map(t=>t.id));S.add(seed.id);const K=new Set(queue.map(keyOf));K.add(sn.key);return st.ranked.filter(c=>!S.has(c.id)&&!K.has(c.n.key))};
  const short=()=>{const p=pool(),ok=c=>!cl||era2(c)!=='new';
    return{own:p.filter(c=>byArt(c,ctx.key)&&ok(c)).length<Math.ceil(want*.6),sim:p.filter(c=>!byArt(c,ctx.key)&&ok(c)&&genreOK2(c,sp,ctx)).length<Math.ceil(want*.2)}};
  const take=()=>arrangeSlots(pool(),want,ctx,sp,from,slot0);
  const add=async l=>ingest(l,st,sn,sp,m,cfg);

  if(st.stage<1){                                                                    /* first call: YouTube Music radio + the artist's own songs, together */
    st.stage=1;
    const[y,o]=await Promise.all([cfg.useYTM?ytmFetch(seed.id):[],lockFetch(ctx,st,'own')]);
    await add(y);await add(o);
  }
  let s=short();
  if(s.own)await add(await lockFetch(ctx,st,'own'));                                 /* not enough of the artist's songs: ask again with different words */
  if(s.sim)await add(await lockFetch(ctx,st,'sim'));                     /* not enough similar artists */
  let out=take();
  if(out.length<Math.min(want,15)&&st.sp.genres[0]&&!st.genreDone){                  /* still thin: one style-anchored search */
    st.genreDone=true;const g=st.sp.genres[0];
    await add((await search(g+(cl?' old school classics':'')+' songs like '+sn.art,25).catch(()=>[])).map(t=>({...t,src:'genre'})));
    out=take();
  }
  if(out.length<Math.min(want,10)&&OLD&&st.stage<3){                                 /* last resort: the previous radio, through the same filters */
    st.stage=3;
    try{await add((await OLD(seed,m,ext)).map(t=>({...t,src:'old'})))}catch(e){}
    out=take();
  }
  window.radioInfo={artist:ctx.name,classic:cl,why:ctx.why,slots:out.map(c=>c.slot||'?').join(' '),songs:out.length};   /* type radioInfo in the console to see what was built */
  return out.map(c=>({id:c.id,title:c.title,ch:c.ch,chId:c.chId}));
}

/* ---------------------------------------------------------------- 2. sources */
async function ytmFetch(id){
  if(!/^[\w-]{11}$/.test(id||''))return[];
  const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),9000);
  try{
    const r=await fetch(RADIO_SERVER+'/radio?v='+id+'&pages=3',{signal:ctl.signal});
    if(!r.ok)throw new Error(r.status);
    const j=await r.json();
    return(j.items||[]).map((x,i)=>{
      const art=x.ch||(x.artists||[])[0]||'',title=x.title&&art&&!x.title.toLowerCase().startsWith(art.toLowerCase())?art+' - '+x.title:x.title;
      if(x.sec)durs[x.id]=x.sec;
      return{id:x.id,title,ch:art+(x.type==='MUSIC_VIDEO_TYPE_ATV'?' - Topic':''),src:'ytm',pos:i,type:x.type||''};
    });
  }catch(e){return[]}finally{clearTimeout(to)}
}
async function apiCandidates(sn,m,sp,ext,st){
  const vary=q=>ext?q+' '+['new','best','top','hits','songs'][Math.random()*5|0]:q;
  const [hits,collabs]=await Promise.all([search(vary(sn.art+' songs'),25,'viewCount').catch(()=>[]),search(vary(sn.art+' feat ft'),20).catch(()=>[])]);
  const mine=uniq([...hits,...collabs]).filter(t=>byArt(t,sn.ak));
  /* related artists = the people who appear on this artist's songs */
  const freq=new Map();
  mine.forEach(t=>normSeed(t).arts.forEach(a=>{const k=artKey(a);if(k.length>2&&k!==sn.ak)freq.set(a,(freq.get(a)||0)+1)}));
  const ranked=[...freq.entries()].sort((a,b)=>b[1]-a[1]).map(e=>e[0]).filter(a=>!st.relUsed.has(a)).slice(0,3);
  ranked.forEach(a=>st.relUsed.add(a));
  const rel=(await Promise.all(ranked.map(a=>search(vary(a+' songs'),15,'viewCount').catch(()=>[])))).flat();
  const tag=(l,src)=>l.map(t=>({...t,src}));
  return[...tag(mine,'artist'),...tag(rel,'related')];
}

/* ---------------------------------------------------------------- the pipeline */
const CACHE={};
async function ingest(list,st,sn,sp,m,cfg){
  const have=new Set(st.ranked.map(c=>c.id));
  let l=uniq(list).filter(t=>t&&t.id&&!have.has(t.id)&&!NONMUSIC.test(t.title||''));
  if(!l.length)return;
  await fullDetails(l.map(t=>t.id));
  l=l.filter(t=>hardOK(t,cfg,sn));
  if(!l.length)return;
  if(sp.lock&&window.djEra)await window.djEra.ensure(l.map(t=>t.id));   /* locked radio: make sure every song's era is known before ranking */
  const chIds=[...new Set(l.map(t=>t.chId||(meta[t.id]&&meta[t.id].chId)).filter(Boolean))].slice(0,50);
  const countries=st.rc&&chIds.length?await countryOf(chIds):{};
  const ctx={rel:st.rel,rc:st.rc,countries};
  l.forEach(t=>{if(!t.chId&&meta[t.id])t.chId=meta[t.id].chId;t.n=normSeed(t);t.score=score(t,sn,sp,ctx);st.ranked.push(t)});
  /* same song twice (different upload, lyric video, remix of the same name...): keep the best-scored one */
  const best=new Map();st.ranked.forEach(c=>{const k=c.n.key;if(!best.has(k)||c.score>best.get(k).score)best.set(k,c)});
  st.ranked=[...best.values()];
}
async function radioPoolV2(seed,m,ext){
  const cfg=CFG(),sn=normSeed(seed);
  let ctx=null;try{ctx=window.djCtx?await window.djCtx(seed):null}catch(e){}        /* the brain's decision: locked on this artist (and classic?) or a general radio */
  let st=CACHE[seed.id];
  if(!st){
    const sp=seedProfile(sn,m);
    st={sn,sp,m,ranked:[],stage:0,rel:new Map(),relUsed:new Set(),rc:'',rOwn:0,rSim:0};
    try{st.rc=await regionFor(m,[])}catch(e){}
    CACHE[seed.id]=st;
  }
  if(ctx)return lockPool(seed,m,ext,ctx,cfg,sn,st);
  st.sp.lock=null;
  const want=ext?25:cfg.size;
  const take=()=>{const S=new Set(queue.map(t=>t.id));S.add(seed.id);const K=new Set(queue.map(keyOf));K.add(sn.key);
    return arrange(st.ranked.filter(c=>!S.has(c.id)&&!K.has(c.n.key)),want,sn)};
  const strip=l=>l.map(c=>({id:c.id,title:c.title,ch:c.ch,chId:c.chId}));

  if(st.stage<1){st.stage=1;if(cfg.useYTM)await ingest(await ytmFetch(seed.id),st,sn,st.sp,m,cfg)}
  let out=take();
  if(out.length<Math.min(want,15)){                                   /* radio source failed or gave too little: artist and collaborators */
    st.stage=2;
    const cands=await apiCandidates(sn,m,st.sp,ext&&st.apiDone,st);st.apiDone=true;
    cands.filter(c=>c.src==='related').forEach(c=>{const k=normSeed(c).ak;st.rel.set(k,(st.rel.get(k)||0)+1)});
    await ingest(cands,st,sn,st.sp,m,cfg);
    st.ranked.forEach(c=>{c.score=score(c,sn,st.sp,{rel:st.rel,rc:st.rc,countries:{}})});    /* re-rank now that related artists are known */
    out=take();
  }
  if(out.length<Math.min(want,15)&&st.sp.genres[0]&&!st.genreDone){            /* still thin: one style-anchored search, same strict filters */
    st.genreDone=true;const g=st.sp.genres[0],R=CTRY[st.rc];
    await ingest((await search(g+' '+(R?R[1]+' ':'')+'songs like '+sn.art,25).catch(()=>[])).map(t=>({...t,src:'genre'})),st,sn,st.sp,m,cfg);
    out=take();
  }
  if(out.length<Math.min(want,10)&&OLD&&st.stage<3){                  /* last resort: the previous radio, but through the same filters */
    st.stage=3;
    try{await ingest((await OLD(seed,m,ext)).map(t=>({...t,src:'old'})),st,sn,st.sp,m,cfg)}catch(e){}
    out=take();
  }
  return strip(out);
}
window.radioPool=radioPoolV2;
window.radioPoolOld=OLD;
window.lockedRadio=true;                                      /* tells brain.js that this file builds locked radios, so the brain does not fetch a second copy */
})();
