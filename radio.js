/* radio.js: a stricter radio. Loads after app.js and replaces radioPool(seed, meta, ext) (startRadio and extendRadio keep working as before).

   1. Seed:       title is cleaned (Official Video, Lyrics, HD, brackets, Remix, Live...) and split into primary artist, song and featured artists.
   2. Sources:    (a) YouTube Music radio through your server's /radio endpoint  ->  (b) music-only searches anchored on the seed artist and the
                  artists he/she collaborates with  ->  (c) your previous radio logic, only if both of the above come back nearly empty.
   3. Filtering:  non-music, mixes and compilations, clips under 45 s, songs over 5 min, same song twice (by videoId AND by artist+title).
   4. Ranking:    seed artist, collaborators and the same genre family first, genre and region conflicts pushed out, artists spaced apart.

   5. Lock mode: when brain.js has an artist lock for this radio (the default for "radio from this song"), the list follows the same rules as the
                  player: classic era is detected from the seed song, newer releases are kept out of classic slots, and songs are laid out in the
                  10-song slot cycle (6 same-artist, 2 similar-artist, 1 tempo match, 1 newer song by the artist). startRadio(song,-1,{lock:false}) skips it.

   Settings (optional), in the browser console:  localStorage.adjRadioCfg = '{"minSec":45,"maxSec":300,"size":40,"useYTM":true}'  */
(()=>{
'use strict';
const OLD=window.radioPool;                                   /* the original, kept as the last resort */
const RADIO_SERVER=(()=>{try{const c=localStorage.getItem('adjMp3Server');if(c)return c.replace(/\/$/,'')}catch(e){}
  if(/^(localhost|127\.0\.0\.1)$|onrender\.com$/.test(location.hostname)||location.port==='3000')return location.origin;
  return'https://music-ylss.onrender.com'})();         /* same server as the download button; needs the new /radio endpoint */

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

/* ---------------------------------------------------------------- lock mode (shared with brain.js through window.djEra / window.djLock) */
let LKc=null;                                                       /* for the radio being built: {on,classic} or null */
const DJE=()=>window.djEra||null;
const eraOfC=c=>{const e=DJE();return e?e.of(c):'?'};              /* 'old' | 'new' | '?' */

/* ---------------------------------------------------------------- 3. filters */
const NONMUSIC_OLD=/\b(vlogs?|skits?|trailer|teaser|reactions?|reacts?|reacting|memes?|funny|comedy|prank|challenge|interview|podcast|behind the scenes|making of|bts|tutorial|how to|review|news|documentary|episode|full album|album stream|compilation|megamix|dj mix|mixtape|mix \d{4}|non[- ]?stop|nonstop|mashup|medley|playlist|\d+ ?(hours?|hrs?)|best of|top \d+|greatest hits|karaoke|8d audio|nightcore|sped up|slowed|reverb|shorts?|ringtone|whatsapp status|full movie|gist|sermon|preaching|talk show)\b/i;
const NONMUSIC=window.vidGuard?window.vidGuard.merge(NONMUSIC_OLD):NONMUSIC_OLD;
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
  /* hits first: songs from the "most viewed" searches get a bonus that fades with their position (up to +2) */
  if(c.hp!=null&&(c.src==='artist'||c.src==='related'||c.src==='genre'))s+=Math.max(0,2-c.hp/10);
  /* region (only when we know both sides) */
  if(ctx.rc&&c.chId&&ctx.countries[c.chId]){const k=ctx.countries[c.chId];s+=k===ctx.rc?1.5:(AFR.includes(k)&&AFR.includes(ctx.rc)?0:-2.5)}
  s-=Math.abs(energy((c.title||'')+' '+(c.ch||''))-sp.en)*1.5;
  if(LKc&&LKc.on&&LKc.classic){const e=eraOfC(c);s+=e==='old'?3:e==='?'?0:(byArt(c,sn.ak)?-2:-12)}   /* classic radio: old songs up, newer releases out (a few by the artist stay for the "newer" slot) */
  if(/ - Topic$/i.test(c.ch||'')||OFFA.test(c.title||'')||OFFV.test(c.title||''))s+=.5;
  return s;
}

/* picks the best songs, but never the same artist back to back, and at most 2 per artist (a few more for the seed artist) */
function arrange(pool,n,sn){
  const sorted=[...pool].sort((a,b)=>b.score-a.score),good=sorted.filter(c=>c.score>=1);
  const rest=[...(good.length>=Math.min(n,12)?good:sorted.filter(c=>c.score>=-.5))],out=[],cnt={},cap=a=>a===sn.ak?Math.max(3,Math.round(n*.12)):2;   /* Mixed radio: only a few songs by the seed artist (about 5 in 40), the rest are similar artists */
  while(out.length<n&&rest.length){
    const recent=out.slice(-3).map(c=>c.n.ak);
    let i=rest.findIndex(c=>(cnt[c.n.ak]||0)<cap(c.n.ak)&&!recent.includes(c.n.ak));
    if(i<0&&out.length<8)i=rest.findIndex(c=>(cnt[c.n.ak]||0)<cap(c.n.ak));   /* only relax spacing when the list would be tiny */
    if(i<0)break;
    const c=rest.splice(i,1)[0];out.push(c);cnt[c.n.ak]=(cnt[c.n.ak]||0)+1;
  }
  return out;
}

/* the 10-song cycle, used when the radio is locked: A same artist, S similar artist (same genre + era), T tempo match, N newer song by the artist */
const ORDER={A:'AST',N:'NAT',S:'SAT',T:'TAS'};
function arrangeSlots(pool,n,sn,pos,seed){
  const SL=(DJE()&&DJE().SLOTS)||['A','A','S','A','T','A','A','S','A','N'];
  const cl=LKc.classic,own=c=>byArt(c,sn.ak),eraOK=c=>!cl||eraOfC(c)!=='new';
  const bpm=window.bpmEst||(()=>100),en=c=>energy((c.title||'')+' '+(c.ch||''));
  const rest=pool.filter(c=>c.score>=-3).sort((a,b)=>b.score-a.score),out=[];
  let prev=seed,prevAk=sn.ak;
  const bonus=c=>(cl?(eraOfC(c)==='old'?2.5:0):0)+Math.random()*1.2;
  const find=kind=>{
    const ep=en(prev),bp=bpm(prev);
    let l=rest.filter(c=>Math.abs(en(c)-ep)<2);                                /* energy guard: no slow-to-fast clash */
    if(kind==='A')l=l.filter(c=>own(c)&&eraOK(c));
    else if(kind==='N')l=cl?l.filter(c=>own(c)&&eraOfC(c)==='new'&&en(c)===ep&&Math.abs(bpm(c)-bp)<=15):[];   /* only when energy and BPM fit smoothly */
    else if(kind==='S')l=l.filter(c=>!own(c)&&eraOK(c)&&c.n.ak!==prevAk);
    else l=l.filter(c=>(own(c)||c.score>=1)&&eraOK(c)&&c.n.ak!==prevAk);
    if(kind==='T')return l.sort((a,b)=>(Math.abs(bpm(a)-bp)-Math.abs(bpm(b)-bp))||b.score-a.score)[0]||null;
    return l.sort((a,b)=>(b.score+bonus(b))-(a.score+bonus(a)))[0]||null;
  };
  for(let k=0;out.length<n;k++){
    const kind=SL[(pos+k)%SL.length];let c=null;
    for(const kk of ORDER[kind]){c=find(kk);if(c)break}
    if(!c)break;
    rest.splice(rest.indexOf(c),1);out.push(c);prev=c;prevAk=c.n.ak;
  }
  return out;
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
  const tag=(l,src)=>l.map((t,i)=>({...t,src,hp:i}));            /* hp = position in a "most viewed first" search: low = bigger hit */
  let extra=[];
  if(LKc&&LKc.on&&LKc.classic){                                        /* classic radio: the artist's older songs, one newer song, and similar classic artists */
    const g=sp.genres[0]||'',yr=new Date().getFullYear();
    const[o,nw,sim]=await Promise.all([search(vary(sn.art+' old school classics'),20).catch(()=>[]),search(sn.art+' new song '+yr,10,'date').catch(()=>[]),
      search(vary('songs like '+sn.art+' '+g+' throwback classics'),25).catch(()=>[])]);
    extra=[...tag(uniq([...o,...nw]).filter(t=>byArt(t,sn.ak)),'artist'),...tag(sim,'genre')];
  }
  return[...tag(mine,'artist'),...tag(rel,'related'),...extra];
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
  if(LKc&&LKc.on&&LKc.classic&&DJE())await DJE().ensure(l.map(t=>t.id));   /* release years, so the era is known before scoring */
  const chIds=[...new Set(l.map(t=>t.chId||(meta[t.id]&&meta[t.id].chId)).filter(Boolean))].slice(0,50);
  const countries=st.rc&&chIds.length?await countryOf(chIds):{};
  const ctx={rel:st.rel,rc:st.rc,countries};
  l.forEach(t=>{if(!t.chId&&meta[t.id])t.chId=meta[t.id].chId;t.n=normSeed(t);t.score=score(t,sn,sp,ctx);st.ranked.push(t)});
  /* same song twice (different upload, lyric video, remix of the same name...): keep the best-scored one */
  const best=new Map();st.ranked.forEach(c=>{const k=c.n.key;if(!best.has(k)||c.score>best.get(k).score)best.set(k,c)});
  st.ranked=[...best.values()];
}
async function radioPoolV2(seed,m,ext){
  const cfg=CFG(),sn=normSeed(seed),E=DJE();
  LKc=null;
  if(E){
    if(ext){const s=window.djLock&&window.djLock.status();if(s&&s.on)LKc={on:true,classic:!!s.classic}}   /* keep following the session's lock */
    else if(!(window.djRadioMode&&window.djRadioMode.lock===false)){
      LKc={on:true,classic:false};
      try{await E.ensure([seed.id]);LKc.classic=!!E.why(seed,m)}catch(e){}                              /* classic detected from the starting song */
    }
  }
  let st=CACHE[seed.id];
  if(!st){
    const sp=seedProfile(sn,m);
    st={sn,sp,m,ranked:[],stage:0,rel:new Map(),relUsed:new Set(),rc:''};
    try{st.rc=await regionFor(m,[])}catch(e){}
    CACHE[seed.id]=st;
  }
  const mk=LKc?(LKc.classic?'c':'l'):'n';                              /* plain / locked / locked+classic: a different mode needs its own searches */
  if(!ext&&st.mk!==mk){if(LKc&&st.stage>1)st.stage=1;st.mk=mk}
  if(!ext)st.pos=1;                                                    /* the seed is slot 0 of the cycle */
  if(st.pos==null)st.pos=1;
  if(LKc&&LKc.classic&&E)try{await E.ensure(st.ranked.map(c=>c.id))}catch(e){}                       /* cached songs may not have a release year yet */
  if(LKc)st.ranked.forEach(c=>{c.score=score(c,sn,st.sp,{rel:st.rel,rc:st.rc,countries:{}})});   /* cached songs get re-scored with the era rules */
  const want=ext?25:cfg.size;
  const take=()=>{const S=new Set(queue.map(t=>t.id));S.add(seed.id);const K=new Set(queue.map(keyOf));K.add(sn.key);
    const l=st.ranked.filter(c=>!S.has(c.id)&&!K.has(c.n.key));
    return LKc&&LKc.on?arrangeSlots(l,want,sn,st.pos,seed):arrange(l,want,sn)};
  const strip=l=>l.map(c=>({id:c.id,title:c.title,ch:c.ch,chId:c.chId}));

  if(st.stage<1){st.stage=1;if(cfg.useYTM)await ingest(await ytmFetch(seed.id),st,sn,st.sp,m,cfg)}
  let out=take();
  if(out.length<Math.min(want,15)||(LKc&&LKc.on&&!ext&&st.stage<2)){   /* radio source failed or gave too little (always, when locked: the artist's own catalog is needed): artist and collaborators */
    st.stage=2;
    const cands=await apiCandidates(sn,m,st.sp,ext&&st.apiDone,st);st.apiDone=true;
    cands.filter(c=>c.src==='related').forEach(c=>{const k=normSeed(c).ak;st.rel.set(k,(st.rel.get(k)||0)+1)});
    await ingest(cands,st,sn,st.sp,m,cfg);
    st.ranked.forEach(c=>{c.score=score(c,sn,st.sp,{rel:st.rel,rc:st.rc,countries:{}})});    /* re-rank now that related artists are known */
    out=take();
  }
  if(out.length<Math.min(want,15)&&!st.genreDone){                             /* still thin: "songs like this artist", most viewed first (genre and country added when known), same strict filters */
    st.genreDone=true;const g=st.sp.genres[0]||'',R=CTRY[st.rc];
    const q=(g+' '+(R?R[1]+' ':'')+'songs like '+sn.art).replace(/\s+/g,' ').trim();
    await ingest((await search(q,25,'viewCount').catch(()=>[])).map((t,i)=>({...t,src:'genre',hp:i})),st,sn,st.sp,m,cfg);
    out=take();
  }
  if(out.length<Math.min(want,10)&&OLD&&st.stage<3){                  /* last resort: the previous radio, but through the same filters */
    st.stage=3;
    try{await ingest((await OLD(seed,m,ext)).map(t=>({...t,src:'old'})),st,sn,st.sp,m,cfg)}catch(e){}
    out=take();
  }
  if(LKc&&LKc.on)st.pos+=out.length;
  return strip(out);
}
window.radioKit={hardOK:(t,sn)=>hardOK(t,CFG(),sn),fullDetails,cfg:CFG};
window.radioPool=radioPoolV2;
window.radioPoolOld=OLD;
})();
