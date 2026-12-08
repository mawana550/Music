/* radiomode.js: loads after radio.js. Tapping Radio now opens 3 options:
   1. Artist  - songs by this artist, mainly from the same era as the song (needs no other artists).
   2. Mixed   - the normal radio: similar songs in the genre, the artist and similar artists.
   3. Era     - songs from related years: Same era as this song, Classic, Medium or New (any artist, same genre).
   Everything else (home recommendations, links) still starts the normal Mixed radio. */
(()=>{
'use strict';
const PREV=window.radioPool,K=()=>window.radioKit,E=()=>window.djEra,Y0=new Date().getFullYear();
const rnd=a=>a[Math.random()*a.length|0],shuffle=a=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a};
const strip=l=>l.map(c=>({id:c.id,title:c.title,ch:c.ch,chId:c.chId}));
const yearOf=t=>{try{return E().year(t)}catch(e){return null}};
const ensure=async ids=>{try{await E().ensure(ids)}catch(e){}};

/* era windows, counted back from this year. Classic = 12+ years old (same cut-off the player uses), Medium = 5-11 years, New = last 4 years */
function rangeFor(era,seedY,seedCls){
  const cut=(()=>{try{return E().cut()}catch(e){return Y0-12}})();
  if(era==='classic')return[1950,cut];
  if(era==='mid')return[cut+1,Y0-5];
  if(era==='new')return[Y0-4,Y0];
  if(seedY!=null)return[seedY-3,seedY+3];                      /* same era: +-3 years around the song */
  return seedCls==='old'?[1950,cut]:[cut+1,Y0];
}

let round=0;
function mix(pool,n){                                           /* never the same artist back to back, at most 3 per artist */
  const out=[],cnt={},rest=[...pool];
  while(out.length<n&&rest.length){
    const last=out.length?out[out.length-1].n.ak:'';
    let i=rest.findIndex(c=>c.n.ak!==last&&(cnt[c.n.ak]||0)<3);
    if(i<0)i=rest.findIndex(c=>c.n.ak!==last);
    if(i<0)break;
    const c=rest.splice(i,1)[0];out.push(c);cnt[c.n.ak]=(cnt[c.n.ak]||0)+1;
  }
  return out;
}

/* clean, deduped, music-only candidates (same filters as the normal radio) */
async function clean(list,seed,sn,seen){
  const kit=K();let l=uniq(list).filter(t=>t&&t.id&&!seen.has(t.id));
  if(!l.length)return[];
  await kit.fullDetails(l.map(t=>t.id));
  l=l.filter(t=>kit.hardOK(t,sn));
  const keys=new Set([sn.key]);
  return l.map(t=>({...t,chId:t.chId||(meta[t.id]&&meta[t.id].chId),n:normSeed(t)})).filter(c=>{if(keys.has(c.n.key))return false;keys.add(c.n.key);return true});
}

/* ---- 1. ARTIST: this artist's songs, nearest in year to the song that started the radio */
async function artistPool(seed,m,ext,seen){
  const sn=normSeed(seed),a=sn.art,vary=ext?rnd(['hits','top','popular','official audio','best']):'';
  await ensure([seed.id]);const Y=yearOf(seed);
  const qs=[[a+' songs '+vary,25,'viewCount'],[a+' feat ft',20],Y?[a+' '+(Y+(ext?(Math.random()*5|0)-2:0))+' songs',20]:[a+' old songs',20]];
  const res=(await Promise.all(qs.map(([q,n,o])=>search(q.trim(),n,o).catch(()=>[])))).flat();
  let l=(await clean(res,seed,sn,seen)).filter(c=>byArt(c,sn.ak));
  await ensure(l.map(c=>c.id));
  l.forEach(c=>{const y=yearOf(c);c.d=(Y!=null&&y!=null)?Math.abs(y-Y):(Y!=null?6:3);c.s=c.d+Math.random()*2.5});
  l.sort((x,y)=>x.s-y.s);
  const near=l.filter(c=>c.d<=5);
  if(near.length>=12)l=near.concat(l.filter(c=>c.d>5).slice(0,4));    /* mainly the era; a few others only so the list never runs dry */
  if(l.length<8){                                                  /* artist has little on YouTube: top up with the normal radio, own songs first */
    try{const more=await PREV(seed,m,ext);const have=new Set(l.map(c=>c.id));
      const extra=more.filter(t=>!have.has(t.id)&&!seen.has(t.id)).map(t=>({...t,n:normSeed(t)}));
      l=l.concat(extra.filter(c=>byArt(c,sn.ak)),extra.filter(c=>!byArt(c,sn.ak)))}catch(e){}
  }
  return strip(l.slice(0,ext?25:40));
}

/* ---- 3. ERA: any artist, same genre / region, released in the chosen years */
async function eraPool(seed,m,ext,seen,era){
  const sn=normSeed(seed);
  await ensure([seed.id]);const Y=yearOf(seed);
  let cls='?';try{cls=E().of(seed)}catch(e){}
  const [lo,hi]=rangeFor(era,Y,cls);
  let g='',R='';
  try{g=(profile(m).g||[])[0]||''}catch(e){}
  try{const rc=await regionFor(m,[]);R=(CTRY[rc]&&CTRY[rc][1])||''}catch(e){}
  const span=[];for(let y=Math.max(lo,1990);y<=Math.min(hi,Y0);y++)span.push(y);
  const yrs=shuffle(span).slice(0,3),word=era==='classic'?'old school classics':era==='new'?'new':'hits';
  const qs=[...yrs.map(y=>[(g+' '+R+' '+word+' '+y).replace(/\s+/g,' ').trim(),20]),
            [('songs like '+sn.art+' '+g+' '+(yrs[0]||'')).trim(),20,'viewCount']];
  const [base,found]=await Promise.all([PREV(seed,m,ext).catch(()=>[]),Promise.all(qs.map(([q,n,o])=>search(q,n,o).catch(()=>[]))).then(r=>r.flat())]);
  const pos=new Map(base.map((t,i)=>[t.id,i]));
  let l=await clean([...base,...found],seed,sn,seen);
  await ensure(l.map(c=>c.id));
  const yr=c=>yearOf(c);
  let inR=l.filter(c=>{const y=yr(c);return y!=null&&y>=lo&&y<=hi});
  if(inR.length<8){                                                /* years unknown (quota?) - fall back to the player's old/new test */
    const want=era==='classic'||(era==='same'&&cls==='old')?'old':era==='new'||(era==='mid')?'new':null;
    if(want){const loose=l.filter(c=>yr(c)==null&&E().of(c)===want);inR=inR.concat(loose)}
  }
  inR.forEach(c=>{c.s=(pos.has(c.id)?pos.get(c.id)*.4:10)+Math.random()*12});
  inR.sort((x,y)=>x.s-y.s);
  return strip(mix(inR,ext?25:40));
}

/* ---- the radio source: picks the right builder for the mode chosen in the menu, otherwise the normal radio */
window.radioPool=async function(seed,m,ext){
  const md=window.radioMode;
  if(!md||md.type==='mixed'||!E()||!K())return PREV.apply(this,arguments);
  round++;
  const seen=new Set([seed.id,...(window.queue||queue).map(t=>t.id)]);
  try{
    const out=md.type==='artist'?await artistPool(seed,m,ext,seen):await eraPool(seed,m,ext,seen,md.era);
    if(out.length>=(ext?4:6))return out;
  }catch(e){console.warn('radio mode failed, using the normal radio',e)}
  if(!ext)busy('Not enough songs for that mode, using the mixed radio');
  return PREV.apply(this,arguments);
};

/* ---- startRadio: EVERY radio start (queue rows, dock button, search bar, home screen, links) now asks which mode first.
   The real start only runs once a mode is chosen; the returned promise resolves when the radio is built or the menu is closed. */
const SR=window.startRadio;
const LBL={artist:'Artist',classic:'Classic',mid:'Medium',new:'New',same:'Same era'};
async function run(seed,i,mode){
  window.radioMode=mode.type==='mixed'?null:mode;
  await SR.call(window,seed,i,{lock:mode.type==='artist'});
  if(mode.type!=='mixed')try{busy('Radio ('+(mode.type==='era'?'Era: '+LBL[mode.era]:'Artist')+'): '+names(seed).song)}catch(e){}
}
window.startRadio=function(seed,i,opt){
  if(opt&&opt.mode)return run(seed,i,opt.mode);
  return askMode(seed,i);
};

/* ---- the menu */
const box=document.createElement('div');box.id='rmenu';box.className='glass';
box.innerHTML=`<button class="rx" aria-label="Close">×</button><h4>Start radio</h4><div class="rsub"></div>
<button class="ropt" data-t="artist">Artist<small>Songs by this artist, mainly from the same era</small></button>
<button class="ropt" data-t="mixed">Mixed<small>Similar songs in the genre, the artist and similar artists</small></button>
<button class="ropt" data-t="era">Era<small>Songs from related years: classic, medium or new</small></button>
<div class="eras">
 <button data-e="same">Same era<small>as this song</small></button>
 <button data-e="classic">Classic<small>${Y0-12} or older</small></button>
 <button data-e="mid">Medium<small>${Y0-11} to ${Y0-5}</small></button>
 <button data-e="new">New<small>${Y0-4} to now</small></button>
</div>`;
const shade=document.createElement('div');shade.id='rshade';
document.body.append(shade,box);
let cur=null;                                                   /* {seed,i,done} for the menu that is open */
const close=()=>{box.classList.remove('open','era');shade.classList.remove('open');if(cur){const c=cur;cur=null;c.done()}};
shade.onclick=close;box.querySelector('.rx').onclick=close;
function askMode(seed,i){
  if(!seed)return Promise.resolve();
  if(cur){const c=cur;cur=null;c.done()}
  return new Promise(res=>{
    cur={seed,i,done:res};
    let nm=seed.title;try{nm=names(seed).song+' · '+names(seed).art}catch(e){}
    box.querySelector('.rsub').textContent=nm;
    box.classList.remove('era');box.classList.add('open');shade.classList.add('open');
  });
}
async function go(mode){
  const c=cur;cur=null;box.classList.remove('open','era');shade.classList.remove('open');
  if(!c)return;
  try{await run(c.seed,c.i,mode)}catch(e){alert(e.message)}finally{c.done()}
}
box.addEventListener('click',e=>{
  const o=e.target.closest('.ropt'),p=e.target.closest('.eras button');
  if(p)return go({type:'era',era:p.dataset.e});
  if(!o)return;
  if(o.dataset.t==='era')return box.classList.toggle('era');
  go({type:o.dataset.t});
});

/* the dock button and the button on each queue row call these; both end up in the same menu */
window.radioFrom=async function(i){const t=queue[i];if(t)await askMode(t,i)};
$('radio').onclick=()=>queue.length&&window.radioFrom(idx);
})();
