/* dedupe.js: each song appears ONCE in the list, whatever the upload is (audio, video, lyrics, visualizer, remix, sped up...).
   Songs already played stay; later copies are removed. A song you ask for yourself is always kept. Loads last. */
(()=>{
'use strict';
const NOISE=/\b(official|music|video|audio|lyrics?|visuali[sz]er|mv|hd|hq|4k|full song|remix|sped up|slowed|reverb|instrumental|remastered|performance|clip officiel)\b/g;
const norm=s=>String(s||'').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g,'').replace(NOISE,' ').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
const cache=new Map();
/* -> {songs:[{s,by:[artist names]}], segs:[...]} */
function sig(t){
  const ck=t.id+'|'+t.title+'|'+t.ch;if(cache.has(ck))return cache.get(ck);
  const ch=norm(String(t.ch||'').replace(/ - topic$|vevo$/i,''));
  let raw=String(t.title||'');
  const quoted=(raw.match(/["“]([^"”]{2,})["”]/)||[])[1];
  const feat=[...raw.matchAll(/\b(?:ft|feat|featuring)\b\.?\s*([^()\[\]|\-–—]+)/gi)].map(m=>norm(m[1]));
  raw=raw.replace(/[(\[][^)\]]*[)\]]/g,m=>/\b(part|pt)\.?\s*\w+/i.test(m)?' '+m.slice(1,-1)+' ':' ').replace(/\b(ft|feat|featuring)\b\.?[^|\-–—]*/gi,' ');
  const segs=raw.split(/\s[-–—]\s|\||\/\//).map(norm).filter(Boolean);
  const names=list=>[...new Set([...list,...feat].filter(Boolean))];
  const songs=[];
  const add=(x,artist)=>{
    if(artist&&x!==artist)x=x.replace(new RegExp('^'+artist+' | (by )?'+artist+'$','g'),'');
    songs.push({s:x,by:names([artist])});
    const by=x.match(/^(.+) by (.+)$/);if(by)songs.push({s:by[1],by:names([by[2]])});
  };
  /* "Artist - Song" is the usual form; "Song - Artist" when the last part is the channel; a lone title belongs to its channel */
  if(segs.length<2){if(segs[0])add(segs[0],ch)}
  else if(segs[segs.length-1]===ch)add(segs[0],ch);
  else add(segs[1],segs[0]);
  if(quoted)songs.push({s:norm(quoted),by:names([ch])});
  const swap=segs.length===2?[...segs].sort().join('|'):'';
  const out={songs,segs,swap};cache.set(ck,out);if(cache.size>2000)cache.clear();
  return out;
}
const words=(list,song)=>{const w=new Set(list.join(' ').split(' '));song.split(' ').forEach(x=>w.delete(x));return w};
function index(){
  const bySong=new Map(),full=new Set(),ids=new Set();
  return{
    has(t){
      if(ids.has(t.id))return true;
      const g=sig(t);
      if((g.swap&&(full.has(g.swap)||full.has(g.segs.join(' '))))||g.segs.some(s=>full.has(s)))return true;
      return g.songs.some(({s,by})=>{const mine=words(by,s);return(bySong.get(s)||[]).some(theirs=>[...mine].some(w=>theirs.has(w)))});
    },
    add(t){
      ids.add(t.id);
      if(sig(t).swap)full.add(sig(t).swap);
      sig(t).songs.forEach(({s,by})=>{
        if(!bySong.has(s))bySong.set(s,[]);bySong.get(s).push(words(by,s));
        by.forEach(a=>{if(a!==s){full.add(a+' '+s);full.add(s+' '+a)}});
      });
    }
  };
}
function clean(){
  try{
    if(!queue.length)return;
    const seen=index();
    queue.forEach((t,i)=>{if(i<=idx||t.asked)seen.add(t)});
    let cut=0;
    const next=queue.filter((t,i)=>{
      if(i<=idx||t.asked)return true;
      if(seen.has(t)){cut++;return false}
      seen.add(t);return true;
    });
    if(!cut)return;
    queue.length=0;queue.push(...next);
    if(pre&&!fading&&(!queue[pre.i]||queue[pre.i].id!==deckVid[pre.inn]))pre=null;
  }catch(e){}
}
const before=(name,fn)=>{const o=window[name];if(typeof o==='function')window[name]=function(...a){fn(a);return o.apply(this,a)}};
before('render',clean);
before('warmNext',clean);
before('playNext',a=>{if(a[0])a[0].asked=true});
before('addEnd',a=>{if(a[0])a[0].asked=true});
window.djDedupe={clean,index};
})();
