/* smartsearch.js: search that works like YouTube Music.
   Used by the Search box, the "Play mix" artist list and the Manual DJ song picker (the radio keeps using its own queries).

   WHY THE OLD SEARCH GAVE BAD LISTS: it sent ONE plain word search to the YouTube Data API ("<words> official audio"), which returns any video that contains
   those words (fan uploads, lyric videos, covers, mixes, other artists' songs), and then cut out songs longer than 5 minutes. Real songs were missing and
   unrelated ones came first.

   HOW IT WORKS NOW
   1. Your server's /search (the same "Songs" search that music.youtube.com uses). It knows artists, song titles, misspellings and "song + artist", and it
      returns real songs only (official audio tracks and official videos) in YouTube Music's own order. No API quota is used.
   2. If the server cannot be reached (or does not have /search yet) the YouTube Data API is used, planned like YouTube Music would do it:
        - queries: "<q> - Topic" (YouTube's auto-generated official artist catalogue), "<q> official audio", "<q> official video"; when the words turn out to be
          an ARTIST, one more query for that artist's most viewed songs
        - strict official filter: Topic channels, "Provided to YouTube by", VEVO / artist / label channels, "Official Audio/Video" titles. Fan re-uploads, lyric
          videos, covers, karaoke, sped-up / slowed, reactions, interviews, DJ mixes and live fan cams are dropped
        - every song gets a confidence (how well it matches what you typed + how official it is); the weak ones are left out, results are cleaned
          ("Artist - Nsiimye (Official Audio)" becomes "Artist - Nsiimye") and de-duplicated
   Needs app.js (search, yt, srcMode, durs, thumb). Load after radiomode.js. */
(()=>{
'use strict';
const SERVER=(()=>{
  try{const c=localStorage.getItem('adjMp3Server');if(c)return c.replace(/\/$/,'')}catch(e){}
  if(/^(localhost|127\.0\.0\.1)$|onrender\.com$/.test(location.hostname)||location.port==='3000')return location.origin;
  return'https://music-ylss.onrender.com';
})();
const MINSEC=45,MAXSEC_SEARCH=600;                         /* a typed search may find songs up to 10 min (the radio keeps its own 5 min limit) */
const TTL=10*60*1000,cache=new Map();
const ss={get(k){try{return sessionStorage.getItem(k)}catch(e){return null}},set(k,v){try{sessionStorage.setItem(k,v)}catch(e){}}};

/* ---------------------------------------------------------------- text helpers */
const norm=s=>String(s||'').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g,'').replace(/&/g,' and ').replace(/[^a-z0-9Ѐ-ӿ؀-ۿ一-鿿 ]+/g,' ').replace(/\s+/g,' ').trim();
const STOP=new Set(['the','a','an','and','feat','ft','featuring','official','audio','video','music','song','songs','new','lyrics','by','x','vs','with']);
const toks=s=>norm(s).split(' ').filter(t=>t.length>1&&!STOP.has(t));
const NOISE=/\s*[\(\[\{|]\s*(?:official\s*)?(?:music\s*)?(?:hd\s*)?(?:audio|video|visuali[sz]er|lyric\s*video|lyrics?|hq|hd|4k|mv|m\/v|clip officiel|video oficial|audio oficial|full\s*song)(?:\s*(?:video|audio|version))?\s*[\)\]\}]?\s*$/ig;
function cleanTitle(t){
  let s=String(t||'').trim(),prev;
  do{prev=s;s=s.replace(NOISE,'').replace(/\s*[\(\[]\s*(?:official\s*)?(?:music\s*)?(?:audio|video|visuali[sz]er|hq|hd|4k)\s*[\)\]]\s*/ig,' ').trim()}while(s!==prev);
  return s.replace(/\s{2,}/g,' ').replace(/\s*[-–|]\s*$/,'').trim()||String(t||'').trim();
}
const stripCh=c=>String(c||'').replace(/\s*-\s*topic$/i,'').replace(/vevo$/i,'').replace(/\s*(official|music|records|entertainment|channel)\s*$/ig,'').trim();

/* things that are never "the song": fan uploads and other kinds of video */
const DROP_OLD=/\b(karaoke|sped\s*up|speed\s*up|slowed|reverb version|nightcore|8d\s*audio|reaction|reacts?\s+to|lyric\s*video|lyrics\s*video|with lyrics|full\s*album|megamix|dj\s*mix|mixtape|non\s*stop|nonstop|tutorial|how to play|fan\s*cam|behind the scenes|interview|podcast|trailer|teaser|compilation|best of|top\s*\d+|playlist|piano cover|guitar cover|drum cover|cover by|covered by)\b|[\(\[]\s*cover\s*[\)\]]|\bcover\s*[\)\]]|\blive (at|in|from|on|session|performance)\b|\bin concert\b/i;
const DROP=window.vidGuard?window.vidGuard.merge(DROP_OLD):DROP_OLD;
const DROP_INST=/\binstrumental\b|\bkaraoke\b|\bminus one\b/i;

/* ---------------------------------------------------------------- 1. the server (YouTube Music) */
async function viaServer(q,n){
  if(ss.get('adjSearchDown')&&Date.now()-(+ss.get('adjSearchDown'))<5*60*1000)return null;     /* it failed a moment ago: do not wait for it again */
  const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),8000);
  try{
    const r=await fetch(SERVER+'/search?q='+encodeURIComponent(q)+'&limit='+Math.min(50,n*2+10),{signal:ctl.signal});
    if(!r.ok)throw new Error(r.status);
    const j=await r.json();
    return(j.items||[]).map((x,i)=>{
      const arts=(x.artists&&x.artists.length?x.artists:[x.ch]).filter(Boolean),art=arts[0]||'';
      const nm=cleanTitle(x.title),has=art&&norm(nm).startsWith(norm(art));
      if(x.sec&&typeof durs!=='undefined')durs[x.id]=x.sec;
      return{id:x.id,title:has?nm:(arts.length?arts.join(', ')+' - '+nm:nm),ch:art+(x.type==='ATV'?' - Topic':''),src:'ytm',type:x.type||'',sec:x.sec||0,pos:i};
    });
  }catch(e){ss.set('adjSearchDown',String(Date.now()));return null}
  finally{clearTimeout(to)}
}

/* ---------------------------------------------------------------- 2. the YouTube Data API, planned like YouTube Music */
function scoreItem(it,qt,mode){
  const title=norm(it.title),chn=norm(stripCh(it.ch)),hay=title+' '+chn,ct=toks(chn);
  const tokHit=qt.length?qt.filter(t=>hay.includes(t)).length/qt.length:1;
  const inChan=qt.length?qt.filter(t=>chn.includes(t)).length/qt.length:0;
  const own=ct.length>0&&ct.every(t=>qt.includes(t));                         /* the channel name is only made of words you typed: "Burna Boy", not "Burna Boy Fans" */
  const exact=own&&qt.length>0&&qt.every(t=>ct.includes(t));                  /* the channel IS the typed artist */
  const topic=/ - topic$/i.test(it.ch||''),prov=/provided to youtube by/i.test(it.desc||''),vevo=/vevo$/i.test(it.ch||'');
  const offA=/official\s*(audio|visuali[sz]er)|\(audio\)|\[audio\]/i.test(it.title),offV=/official\s*(music\s*)?(video|mv)|\(official\)/i.test(it.title);
  let official=0;
  if(topic||prov)official=1;else if(vevo)official=.85;else if(offV||offA)official=.7;else if(own)official=.6;           /* the artist's own channel */
  let conf=.55*tokHit+.45*official;
  if(mode==='audio'&&(topic||prov||offA))conf+=.05;if(mode==='video'&&(offV||vevo))conf+=.05;
  return{conf:Math.min(1,conf),tokHit,inChan,own,exact,topic,official};
}
async function viaApi(q,n,mode){
  const base=q.replace(/\s+/g,' ').trim(),qt=toks(base);
  const plan=mode==='video'?[base+' official video',base+' - Topic']:mode==='inst'?[base+' instrumental']:mode==='any'?[base]:[base+' - Topic',base+' official audio'];
  const out=new Map();
  const run=async(qq,order)=>{
    const j=await yt('search?part=snippet&type=video&videoCategoryId=10&videoEmbeddable=true&maxResults=50'+(order?'&order='+order:'')+'&q='+encodeURIComponent(qq));
    const items=(j.items||[]).filter(i=>i.id&&i.id.videoId).map(i=>({id:i.id.videoId,title:dec(i.snippet.title),ch:dec(i.snippet.channelTitle),chId:i.snippet.channelId,desc:dec(i.snippet.description||'')}));
    const keep=items.filter(t=>!DROP.test(t.title)&&(mode==='inst'||!DROP_INST.test(t.title)||/instrumental/i.test(base)));
    const withDur=typeof onlyShort==='function'?await durOnly(keep):keep;
    withDur.forEach(t=>{const s=scoreItem(t,qt,mode);if(!out.has(t.id))out.set(t.id,Object.assign(t,s))});
  };
  await run(plan[0]);
  const good=()=>[...out.values()].filter(t=>t.conf>=.62);
  if(good().length<Math.min(n,10)&&plan[1])await run(plan[1]);
  /* artist? (most good hits come from one channel that carries the typed words) -> add that artist's most viewed songs */
  const g=good(),artistLike=g.length>=4&&g.filter(t=>t.exact).length>=g.length*.5;
  if(artistLike&&g.length<n)try{await run(base+' - Topic','viewCount')}catch(e){}
  return[...out.values()];
}
/* like app.js onlyShort(), but with the search limits (45 s .. 10 min) */
async function durOnly(items){
  const need=[...new Set(items.map(t=>t.id).filter(id=>durs[id]==null))];
  for(let i=0;i<need.length;i+=50){
    try{const j=await yt('videos?part=contentDetails&id='+need.slice(i,i+50).join(','));j.items.forEach(v=>durs[v.id]=isoSec(v.contentDetails&&v.contentDetails.duration))}catch(e){return items}
  }
  return items.filter(t=>durs[t.id]==null||(durs[t.id]>=MINSEC&&durs[t.id]<=MAXSEC_SEARCH));
}

/* ---------------------------------------------------------------- shared: order, clean, de-duplicate */
function finish(list,q,n,mode){
  const qt=toks(q);
  let l=list.filter(t=>!DROP.test(t.title));
  if(mode!=='inst'&&!/instrumental/i.test(q))l=l.filter(t=>!DROP_INST.test(t.title));
  l=l.filter(t=>{const s=durs[t.id];return s==null||(s>=MINSEC&&s<=MAXSEC_SEARCH)});
  /* order: server results keep YouTube Music's order (audio first in Audio mode, official videos first in Video mode); API results by confidence */
  const isServer=l.length&&l[0].src==='ytm';
  if(isServer){
    const want=mode==='video'?'OMV':'ATV';
    l=l.map((t,i)=>({t,k:(t.type===want?0:t.type==='ATV'||t.type==='OMV'?1:2)*1000+i})).sort((a,b)=>a.k-b.k).map(x=>x.t);
  }else{
    const strong=l.filter(t=>t.conf>=.62).sort((a,b)=>b.conf-a.conf);
    /* only when almost nothing official was found: the best of the rest, so the list is never empty */
    l=strong.length>=Math.min(4,n)?strong:strong.concat(l.filter(t=>t.conf<.62&&t.tokHit>=.99).sort((a,b)=>b.conf-a.conf));
  }
  const seen=new Set(),out=[];
  for(const t of l){
    const k=norm(cleanTitle(t.title).replace(/^.*? - /,'')+' '+stripCh(t.ch));
    if(seen.has(k))continue;seen.add(k);
    const ct=cleanTitle(t.title);
    out.push(Object.assign({},t,{title:ct}));
    if(out.length>=n)break;
  }
  return out;
}

/* ---------------------------------------------------------------- the function the app calls */
async function smartSearch(q,n=20,mode){
  q=String(q||'').replace(/\s+/g,' ').trim();if(!q)return[];
  mode=mode||(typeof srcMode==='string'?srcMode:'audio');
  const key=mode+'|'+norm(q)+'|'+n,hit=cache.get(key);
  if(hit&&Date.now()-hit.t<TTL)return hit.items.map(x=>Object.assign({},x));
  let items=null;
  if(mode!=='inst'&&mode!=='any'){const raw=await viaServer(q,n);if(raw&&raw.length)items=finish(raw,q,n,mode)}
  if(!items||items.length<Math.min(3,n)){
    let api=[];
    try{api=finish(await viaApi(q,n,mode),q,n,mode)}catch(e){if(!items||!items.length)throw e}
    items=(items&&items.length?items:[]).concat(api.filter(a=>!(items||[]).some(b=>b.id===a.id))).slice(0,n);
  }
  if(items.length)cache.set(key,{t:Date.now(),items});
  if(cache.size>80)cache.delete(cache.keys().next().value);
  return items.map(x=>Object.assign({},x));
}
window.smartSearch=smartSearch;
window.smartSearchDebug={cleanTitle,norm,toks,scoreItem,finish,DROP};
})();
