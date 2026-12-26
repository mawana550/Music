/* mixer.js: the DJ's ears.
   Loads after brain.js and transitions.js. It does not replace the player, it listens to the songs and then steers the existing hooks:

   1. LISTEN   Each song (the one playing and the next few in the queue) is decoded quietly in the background. The analysis finds where the sound
               really starts, where the song really "kicks in", the tempo (BPM), the beat grid, the bar lines and the 8-bar phrases. Results are
               remembered (localStorage 'adjMixDNA'), so a song is only ever analysed once.
   2. INTRO    startFor() / mergePoint() use that: a song that starts straight away is NOT skipped, a song with silence or a long quiet intro is skipped
               further (the drop lands when the crossfade ends). Songs that are not analysed yet keep the old Settings value (Skip video intros).
   3. MIX OUT  limitFor() moves the mix point (the "plays 90 s" time) to the best bar / phrase boundary near it (earlier or later, up to 24 s),
               preferring a quieter section. The crossfade length becomes a whole number of bars.
   4. CROSSFADE Incoming deck is shifted so its beats land on the outgoing beats, tempo-matched (max 7 %), phase-locked while it fades, bass swapped
               (the outgoing bass leaves while the incoming bass arrives), and a true equal-power volume curve.
   5. EFFECTS  Every effect (built-in sounds, your sound clips, the transition whooshes) is rendered / decoded and "listened to": length, where its hit
               is, rising / falling, rhythmic, voice-like. For each mix the DJ scores them against the two songs (energy going up or down, drop inside
               the fade, tempo gap) and plays the best one so that its hit lands exactly on a beat, or plays nothing when nothing fits.

   Switches (Settings > Auto DJ): "AI intro skip", "AI beat-matched crossfade", "AI effect picker". Everything falls back to the old behaviour on any error. */
(()=>{
'use strict';
const LSK='adjMixDNA',CONF=1.7,MAXREC=500;
const ls={get:(k,d)=>{try{const v=localStorage.getItem(k);return v==null?d:v}catch(e){return d}},set:(k,v)=>{try{localStorage.setItem(k,v)}catch(e){}}};
const on=id=>{const e=document.getElementById(id);return !e||e.checked};
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const wrap=v=>v-Math.floor(v+.5);                       /* -0.5 .. 0.5 */
const yieldUI=()=>new Promise(r=>setTimeout(r,0));

/* =============================================================== DSP (pure functions, no page access) */
/* ch0/ch1: Float32Array PCM (ch1 may be null), sr: sample rate. Returns the song's "DNA". */
async function analyzePCM(ch0,ch1,sr){
  const hop=Math.max(1,Math.round(sr/200)),n=Math.floor(ch0.length/hop),fps=sr/hop;
  if(n<fps*10)return null;                                          /* under 10 s of sound: nothing to learn */
  const full=new Float32Array(n),lo=new Float32Array(n),hi=new Float32Array(n);
  let lp=0,prev=0;const a=1-Math.exp(-2*Math.PI*150/sr);
  for(let f=0;f<n;f++){
    let sf=0,sl=0,sh=0;const o=f*hop;
    for(let i=0;i<hop;i++){const x=ch1?(ch0[o+i]+ch1[o+i])*.5:ch0[o+i];lp+=a*(x-lp);const d=x-prev;prev=x;sf+=x*x;sl+=lp*lp;sh+=d*d}
    full[f]=Math.sqrt(sf/hop);lo[f]=Math.sqrt(sl/hop);hi[f]=Math.sqrt(sh/hop);
    if(f%30000===29999)await yieldUI();
  }
  /* smoothed loudness (0.4 s) with prefix sums */
  const pre=new Float64Array(n+1);for(let i=0;i<n;i++)pre[i+1]=pre[i]+full[i];
  const W=Math.round(.4*fps),sm=new Float32Array(n);
  for(let i=0;i<n;i++){const a0=Math.max(0,i-(W>>1)),b0=Math.min(n,i+(W>>1)+1);sm[i]=(pre[b0]-pre[a0])/(b0-a0)}
  /* typical level of the song = 75th percentile of the audible part */
  const samp=[];for(let i=0;i<n;i+=20)if(sm[i]>.002)samp.push(sm[i]);
  if(samp.length<20)return null;
  samp.sort((x,y)=>x-y);const lvl=samp[Math.floor(samp.length*.75)];
  /* where the sound really starts, and where the song really kicks in */
  const sil=Math.max(.002,.03*lvl),w10=Math.round(.05*fps);
  let first=0;
  for(let i=0;i<n-w10;i++){let s=0;for(let k=0;k<w10;k++)s+=full[i+k];if(s/w10>sil){first=i/fps;break}}
  let main=first;const hold=Math.round(1.5*fps);
  for(let i=Math.round(first*fps);i<n-hold;i++){
    if(sm[i]>=.55*lvl){let ok=true;for(let k=0;k<hold;k+=20)if(sm[i+k]<.4*lvl){ok=false;break}if(ok){main=i/fps;break}}
  }
  /* energy per second relative to the song's level (for choosing where to mix) */
  const secs=Math.floor(n/fps),e=[];for(let s=0;s<secs;s++)e.push(Math.round(clamp(sm[Math.min(n-1,Math.round((s+.5)*fps))]/lvl,0,2.5)*100));
  /* onset strength: low band (kicks) + high band (hats / transients) + full band */
  const sm3=x=>{const o=new Float32Array(n);for(let i=1;i<n-1;i++)o[i]=(x[i-1]+x[i]+x[i+1])/3;return o};
  const mean=x=>{let s=0;for(let i=0;i<n;i++)s+=x[i];return s/n+1e-9};
  const L=sm3(lo),H=sm3(hi),F=sm3(full),rl=mean(L),rh=mean(H),rf=mean(F);
  const sl=new Float32Array(n),sh=new Float32Array(n),sfu=new Float32Array(n);
  for(let i=0;i<n;i++){sl[i]=Math.log1p(8*L[i]/rl);sh[i]=Math.log1p(8*H[i]/rh);sfu[i]=Math.log1p(8*F[i]/rf)}
  const ol=new Float32Array(n),on_=new Float32Array(n);
  for(let i=2;i<n;i++){ol[i]=Math.max(0,sl[i]-sl[i-2]);on_[i]=ol[i]+.6*Math.max(0,sh[i]-sh[i-2])+.5*Math.max(0,sfu[i]-sfu[i-2])}
  const loc=new Float32Array(n),lw=Math.round(fps);               /* remove the slow average so only the beat peaks stay */
  {let s=0;for(let i=0;i<n;i++){s+=on_[i];if(i>=2*lw)s-=on_[i-2*lw];loc[i]=s/Math.min(i+1,2*lw)}}
  const env=new Float32Array(n);for(let i=0;i<n;i++)env[i]=Math.max(0,on_[i]-loc[i]);
  const envS=new Float32Array(n);for(let i=1;i<n-1;i++)envS[i]=.25*env[i-1]+.5*env[i]+.25*env[i+1];
  await yieldUI();
  /* tempo: autocorrelation with a gentle preference for 90..160 BPM, then a fine comb search for exact BPM + phase */
  const r0=Math.max(0,Math.round((first+.5)*fps)),r1=Math.min(n,r0+Math.round(150*fps)),m=r1-r0;
  if(m<fps*12)return{v:1,bpm:0,conf:0,first:+first.toFixed(2),main:+main.toFixed(2),lvl:+lvl.toFixed(4),dur:+(n/fps).toFixed(1),e};
  const lagMin=Math.round(60/190*fps),lagMax=Math.round(60/62*fps);
  let bestLag=0,bestV=-1;
  for(let lag=lagMin;lag<=lagMax;lag++){
    let s=0;for(let i=r0;i+lag<r1;i++)s+=envS[i]*envS[i+lag];
    s/=(m-lag);const bpm=60*fps/lag,w=Math.exp(-.5*Math.pow(Math.log2(bpm/118)/.75,2));
    if(s*w>bestV){bestV=s*w;bestLag=lag}
  }
  let mAvg=0;for(let i=r0;i<r1;i++)mAvg+=envS[i];mAvg/=m;
  const bpm0=60*fps/bestLag;let bpm=bpm0,bestS=-1,bestPh=0;
  for(let b=bpm0*.97;b<=bpm0*1.03;b+=bpm0*.0006){
    const Pf=60*fps/b;
    for(let ph=0;ph<Pf;ph+=1){
      let s=0;
      for(let x=r0+ph;x<r1;x+=Pf)s+=envS[Math.round(x)];
      if(s>bestS){bestS=s;bestPh=ph;bpm=b}
    }
  }
  const P=60*fps/bpm,nb=Math.floor((r1-r0)/P),conf=nb>8?bestS/(mAvg*nb+1e-9):0;
  /* beat positions (seconds) and bar line: the beat of the bar that carries the strongest kicks and section changes */
  const beat0=(r0+bestPh)/fps,Bs=60/bpm;
  const beats=[];for(let k=0;;k++){const t=beat0+k*Bs;if(t*fps>=n-2)break;beats.push(t)}
  const secChange=t=>{const i=Math.round(t*fps),w=Math.round(2*fps);if(i-w<0||i+w>=n)return 0;let a1=0,b1=0;for(let k=0;k<w;k+=5){a1+=sm[i-w+k];b1+=sm[i+k]}return Math.max(0,(b1-a1)/(w/5)/lvl)};
  const acc=[0,0,0,0],chg=[0,0,0,0];
  beats.forEach((t,k)=>{const i=Math.round(t*fps);let pkv=0;for(let q=0;q<10&&i+q<n;q++)pkv=Math.max(pkv,L[i+q]);acc[k%4]+=pkv;chg[k%4]+=secChange(t)});
  const zs=v=>{const mu=v.reduce((p,q)=>p+q,0)/v.length,sd=Math.sqrt(v.reduce((p,q)=>p+(q-mu)*(q-mu),0)/v.length)||1;return v.map(x=>(x-mu)/sd)};
  const na=zs(acc),nc=zs(chg);let dj=0,dv=-1e9;for(let j=0;j<4;j++){const v=na[j]+.6*nc[j];if(v>dv){dv=v;dj=j}}
  const bar0=beat0+dj*Bs,barLen=4*Bs;
  /* BEAT START: where the instrumental / beat really begins. Spoken intros, skits, film clips and quiet ambience have no steady kick, so they are
     skipped. A beat counts as "driving" when a low-band (kick) hit lands on it and the low band is audible; the beat start is the first driving
     beat that is followed by a steady run of driving beats, taken as the song's own entry point. */
  let bs=first;
  {
    const loSamp=[];for(let i=Math.round(first*fps);i<n;i+=10)loSamp.push(L[i]);
    loSamp.sort((x,y)=>x-y);const lvlLo=loSamp[Math.floor(loSamp.length*.75)]||1e-6;
    const hw=Math.max(1,Math.round(.045*fps));
    const hit=t=>{const i=Math.max(0,Math.round(t*fps));let o=0,l=0;if(i>=n)return[0,0];for(let q=Math.max(0,i-hw);q<=Math.min(n-1,i+hw);q++){if(ol[q]>o)o=ol[q];if(L[q]>l)l=L[q]}return[o,l]};
    const refs=[];for(let k=0;k<beats.length&&k<400;k++)refs.push(hit(beats[k])[0]);
    refs.sort((x,y)=>x-y);const refO=refs[Math.floor(refs.length*.7)]||1e-6;
    let t0=beat0-Math.floor(beat0/Bs)*Bs;while(t0-Bs>=first-.2)t0-=Bs;
    const cand=[];for(let t=t0;t<Math.min(n/fps-3,first+100);t+=Bs)cand.push(t);
    const hs=cand.map(hit),drv=hs.map(h=>h[0]>=.3*refO&&h[1]>=.25*lvlLo);
    let found=-1;
    for(let k=0;k<cand.length-6&&found<0;k++){
      if(!drv[k])continue;let c=0;const run=[];for(let j=0;j<8&&k+j<cand.length;j++){if(drv[k+j])c++;run.push(hs[k+j][0])}
      if(c<6)continue;
      run.sort((x,y)=>x-y);const med=run[run.length>>1];
      if(hs[k][0]>=.55*med)found=k;                                /* the first beat must hit as hard as the beats after it: a word or a breath does not */
    }
    if(found>=0){
      bs=Math.max(first,cand[found]);                                /* the first real beat: the song's own downbeat is not forced, it may differ from the bar grid */
      if(bs-first<.4)bs=first;
    }
  }
  const pc=new Array(8).fill(0);
  for(let k=0;;k++){const t=bar0+k*barLen;if(t*fps>=n-2)break;if(t>=0)pc[((k%8)+8)%8]+=secChange(t)}
  let ph8=0,pv=-1;for(let j=0;j<8;j++)if(pc[j]>pv){pv=pc[j];ph8=j}
  return{v:2,bpm:+bpm.toFixed(2),a:+bar0.toFixed(3),ph:ph8,conf:+conf.toFixed(2),first:+first.toFixed(2),bs:+bs.toFixed(2),main:+main.toFixed(2),lvl:+lvl.toFixed(4),dur:+(n/fps).toFixed(1),e};
}

/* short sound -> features: how long, where the hit is, rising / falling, rhythmic, bright, voice-like */
function fxFeatures(x,sr){
  const hop=Math.max(1,Math.round(sr*.01)),n=Math.floor(x.length/hop);if(n<3)return null;
  const rms=new Float32Array(n),zc=new Float32Array(n);
  for(let f=0;f<n;f++){let s=0,z=0,p=0;for(let i=0;i<hop;i++){const v=x[f*hop+i];s+=v*v;if((v>0)!==(p>0))z++;p=v}rms[f]=Math.sqrt(s/hop);zc[f]=z/hop*sr/2}
  let pk=0,pi=0;for(let f=0;f<n;f++)if(rms[f]>pk){pk=rms[f];pi=f}
  if(pk<1e-5)return null;
  let a0=0,a1=n-1;while(a0<n-1&&rms[a0]<.05*pk)a0++;while(a1>0&&rms[a1]<.05*pk)a1--;
  const dur=Math.max(.02,(a1-a0+1)*.01),peakT=pi*.01;
  let t10=a0,t90=a0;for(let f=a0;f<=pi;f++){if(rms[f]<.1*pk)t10=f;if(rms[f]<.9*pk)t90=f}
  const attack=Math.max(0,(t90-t10)*.01);
  const third=Math.max(1,Math.floor((a1-a0+1)/3));let first3=0,last3=0;
  for(let k=0;k<third;k++){first3+=rms[a0+k];last3+=rms[Math.max(a0,a1-k)]}
  const rise=(last3-first3)/third/pk;
  let pulses=0,lastP=-99;                                            /* sudden jumps up = separate hits / chops */
  for(let f=Math.max(1,a0);f<a1;f++)if(rms[f]>.35*pk&&rms[f-1]<.5*rms[f]&&f-lastP>8){pulses++;lastP=f}
  let cs=0,cw=0;for(let f=a0;f<=a1;f++){cs+=zc[f]*rms[f];cw+=rms[f]}
  const bright=clamp((cw?cs/cw:0)/(sr/2)*4,0,1);                    /* rough 0..1 */
  const rel=peakT/dur;let kind;
  if(pulses>=4&&dur<5)kind='rhythm';
  else if(rise>.3&&rel>.55&&attack>.15)kind='riser';
  else if(attack<.08&&rel<.3&&dur<1.5)kind='hit';
  else if(rise<-.3&&rel<.4)kind='down';
  else if(attack<.08&&rel<.3&&dur<2.5)kind='hit';
  else if(dur>=.25&&dur<=3&&bright>.04&&bright<.5&&pulses>=1)kind='voice';
  else kind='sweep';
  return{kind,dur:+dur.toFixed(2),peak:+peakT.toFixed(2),hit:+clamp(peakT/dur,0,1).toFixed(2),rise:+rise.toFixed(2),pulses,bright:+bright.toFixed(2)};
}

/* =============================================================== song DNA store */
let DNA={};try{DNA=JSON.parse(ls.get(LSK,'{}'))||{}}catch(e){DNA={}}
const order=Object.keys(DNA);
const saveDNA=()=>{
  while(order.length>MAXREC){delete DNA[order.shift()]}
  ls.set(LSK,JSON.stringify(DNA));
};
/* DATA + BATTERY: listening to a song downloads up to 2.4 MB and then crunches it. On a phone (or with Data saver on) the DJ listens to a smaller part
   of fewer songs ahead; if the phone itself says "data saver" it does not listen in the background at all. */
const LIGHT=()=>{try{return typeof lowData==='function'&&lowData()}catch(e){return false}};
const SAVEDATA=()=>{try{return !!(navigator.connection&&navigator.connection.saveData)}catch(e){return false}};
const fails={},busy=new Set();
const goodGrid=r=>!!(r&&r.bpm&&r.conf>=CONF&&r.a!=null);
const stale=id=>!DNA[id]||!(DNA[id].v>=2);                          /* records from the older analysis have no beat start: listen again */
const eAt=(r,t)=>{if(!r||!r.e||!r.e.length)return .8;const i=clamp(Math.floor(t),0,r.e.length-1);return r.e[i]/100};

async function readCapped(url,cap){
  const ctl=new AbortController(),to=setTimeout(()=>ctl.abort(),25000);
  try{
    const r=await fetch(url,{headers:{Range:'bytes=0-'+(cap-1)},signal:ctl.signal,cache:'force-cache'});
    if(!r.ok&&r.status!==206)throw new Error('http '+r.status);
    if(!r.body||!r.body.getReader)return await r.arrayBuffer();
    const rd=r.body.getReader(),parts=[];let tot=0;
    for(;;){const{done,value}=await rd.read();if(done)break;parts.push(value);tot+=value.length;if(tot>=cap){try{rd.cancel()}catch(e){}break}}
    const out=new Uint8Array(Math.min(tot,cap));let o=0;for(const p of parts){const take=Math.min(p.length,out.length-o);out.set(p.subarray(0,take),o);o+=take;if(o>=out.length)break}
    return out.buffer;
  }finally{clearTimeout(to)}
}
function urlsFor(id){
  const u=[];
  try{if(typeof window.CatalogURL==='function'){const c=window.CatalogURL(id);if(c)u.push(c)}}catch(e){}
  try{if(window.adjStreamUrl)u.push(window.adjStreamUrl(id))}catch(e){}
  return u;
}
const decode=buf=>new Promise((res,rej)=>{try{const p=AC.decodeAudioData(buf,res,rej);if(p&&p.then)p.then(res,rej)}catch(e){rej(e)}});
async function analyzeTrack(t){
  const id=t&&t.id;if(!id||!stale(id)||busy.has(id)||(fails[id]||0)>=2||typeof AC==='undefined'||!AC)return;
  busy.add(id);
  try{
    let buf=null;
    for(const u of urlsFor(id)){
      try{const raw=await readCapped(u,LIGHT()?1700000:2400000);buf=await decode(raw);if(buf)break}catch(e){}
    }
    if(!buf)throw new Error('no audio');
    const rec=await analyzePCM(buf.getChannelData(0),buf.numberOfChannels>1?buf.getChannelData(1):null,buf.sampleRate);
    if(!rec)throw new Error('too short');
    if(!DNA[id])order.push(id);DNA[id]=rec;planCache.clear();saveDNA();
  }catch(e){fails[id]=(fails[id]||0)+1}
  finally{busy.delete(id)}
}
let chain=Promise.resolve();
function listenAhead(){
  try{ensureFx();
    if(!on('mixAI')&&!on('mixBeat')&&!on('mixFx'))return;
    if(SAVEDATA())return;                                              /* the phone asked for "data saver": no background downloads at all */
    const list=(LIGHT()?[queue[idx],queue[idx+1]]:[queue[idx],queue[idx+1],queue[idx+2],queue[idx+3]]).filter(Boolean).map(t=>{markedStart(t);return{id:playId(t.id)}});   /* phones: only this song and the next one */
    list.forEach(t=>{if(stale(t.id)&&!busy.has(t.id))chain=chain.then(()=>analyzeTrack(t)).then(()=>yieldUI())});
  }catch(e){}
}

/* =============================================================== mix planning */
const userFade=()=>{const mf=+ls.get('adjManualFade',0);return mf>1?Math.min(30,mf):Math.max(8,(typeof fadeLen==='function'?fadeLen():8))};
const planCache=new Map();
/* ro = outgoing song DNA (may be missing), ri = incoming DNA */
function planMix(ro,ri){
  const key=(ro?ro.a+'/'+ro.bpm:'-')+'|'+(ri?ri.a+'/'+ri.bpm+'/'+ri.main+'/'+ri.first+'/'+ri.bs:'-')+'|'+userFade();
  if(planCache.has(key))return planCache.get(key);
  let F=userFade(),r=1,match=false,fold=1;
  const gO=goodGrid(ro),gI=goodGrid(ri);
  if(gO){const bar=240/ro.bpm;F=Math.max(2,Math.round(F/bar))*bar}
  if(gO&&gI){
    let best=null;
    [1,2,.5].forEach(m=>{const q=ro.bpm/(ri.bpm*m);if(!best||Math.abs(q-1)<Math.abs(best.q-1))best={q,m}});
    if(Math.abs(best.q-1)<=.07){match=true;r=best.q;fold=best.m}
    else F=Math.min(F,Math.max(4,240/ro.bpm*2));                   /* tempos far apart: shorter blend, an effect will cover it */
  }
  let E=null,D=null;
  if(ri){
    D=ri.main;
    if(gI&&ri.bs!=null){
      /* the incoming song enters where its beat / instrumental starts: words, skits and clips before it are cut */
      E=clamp(ri.bs,0,60);
      /* the beat starts thin and builds: stretch the blend by two bars (max 20 s) so the transition has room */
      if(gO){const bar=240/ro.bpm;if(eAt(ri,E+F*r)<.6&&F<16)F=Math.min(20,F+2*bar)}
    }else{
      let raw=Math.max(ri.first,D-F*r);
      if(gI){const bl=240/ri.bpm,k=Math.floor((raw+.15-ri.a)/bl);raw=ri.a+k*bl}      /* the bar line at or just before it */
      E=clamp(raw,0,45);
    }
    if(E<.3)E=0;
  }
  const out={F,r,match,fold,E,D,gO,gI};
  planCache.set(key,out);if(planCache.size>60)planCache.delete(planCache.keys().next().value);
  return out;
}
const dnaOf=t=>t&&DNA[playId(t.id)];

/* ---- intro skip: the song that will be heard (incoming) */
const _startFor=window.startFor,_mergePoint=window.mergePoint;
function entryFor(t){
  try{
    if(!on('mixAI')||!djOn||!$('smart').checked||!t)return null;
    if(learned&&learned[t.id]!=null)return null;                     /* your own saved start always wins */
    if(skipManual()||markedStart(t))return null;                     /* your seconds, or a marked intro, come first */
    const ri=dnaOf(t);if(!ri)return null;
    const ro=dnaOf(queue[idx]&&queue[idx].id!==t.id?queue[idx]:null);
    const p=planMix(ro,ri);
    return p.E==null?null:p;
  }catch(e){return null}
}
window.startFor=function(t){const p=entryFor(t);return p?p.E:_startFor.apply(this,arguments)};
window.mergePoint=function(t){
  const p=entryFor(t);
  if(!p)return _mergePoint.apply(this,arguments);
  const r=dnaOf(t),why=p.E<.5?'AI: beat starts straight away':('AI: beat starts at '+p.E.toFixed(0)+'s, intro skipped');
  return{start:p.E,why};
};

/* ---- mix point: the outgoing song */
const _limitFor=window.limitFor,lim=new Map();
window.limitFor=function(d,s,i){
  const L0=_limitFor.apply(this,arguments);
  try{
    if(!on('mixBeat')||!djOn||L0>=d-1.5)return L0;
    const id=deckVid[i],t=queue.find(q=>q.id===id),ro=t&&dnaOf(t);
    if(!goodGrid(ro))return L0;
    const ft=fadeLen();if(L0-s<2.2*ft)return L0;
    let c=0;try{c=P[i].getCurrentTime()||0}catch(e){}
    const key=id+'|'+Math.round(s)+'|'+Math.round(L0);
    if(lim.has(key))return lim.get(key);
    const nxt=queue[(idx+1)%queue.length],p=planMix(ro,dnaOf(nxt)),F=p.F,bl=240/ro.bpm;
    const M0=L0-ft,aEnd=ro.dur-3;                                    /* only choose inside what was analysed */
    let best=null;
    for(let k=Math.floor((M0-24-ro.a)/bl);;k++){
      const m=ro.a+k*bl;if(m>M0+24)break;if(m<s+20||m<c+1.5||m+F>d-.5||m+F>aEnd)continue;
      const kk=k-ro.ph,p8=((kk%8)+8)%8===0,p4=((kk%4)+4)%4===0;
      let e=0,cnt=0;for(let x=m;x<m+F;x+=1){e+=eAt(ro,x);cnt++}e/=Math.max(1,cnt);
      const sc=-Math.abs(m-M0)/24*.9+(p8?.6:p4?.3:0)+.35*(1-clamp(e,0,1.2)/1.2);
      if(!best||sc>best.sc)best={sc,m};
    }
    let L=L0;
    if(best)L=Math.min(d,best.m+ft);
    lim.set(key,L);if(lim.size>40)lim.delete(lim.keys().next().value);
    return L;
  }catch(e){return L0}
};

/* =============================================================== effect library: listen to every effect once */
const FXP={};                                                         /* id -> {kind,dur,peak,hit,...,src} */
const PROFILE_KEY='adjFxDNA';
let storedFx={};try{storedFx=JSON.parse(ls.get(PROFILE_KEY,'{}'))||{}}catch(e){}
/* built-in synthetic pads: hand-tuned fallback profile in case offline rendering is not possible */
const STATIC={kick:{kind:'hit',dur:.4,peak:.01,hit:.02,bright:.1},snare:{kind:'hit',dur:.25,peak:.01,hit:.04,bright:.6},hat:{kind:'hit',dur:.1,peak:.01,hit:.05,bright:.9},
  clap:{kind:'hit',dur:.25,peak:.01,hit:.05,bright:.5},horn:{kind:'voice',dur:1.5,peak:.7,hit:.45,bright:.3},scratch:{kind:'rhythm',dur:1,peak:.2,hit:.2,bright:.4},
  riser:{kind:'riser',dur:2.5,peak:2,hit:.9,rise:.8,bright:.6},backspin:{kind:'down',dur:1.4,peak:.1,hit:.1,rise:-.6,bright:.5},chiki:{kind:'rhythm',dur:.9,peak:.2,hit:.2,bright:.5}};
/* the transition sounds from transitions.js: rendered offline at 4 s and measured */
const KITS=['whoosh','soft','swell','boom','warp','cube','flip','strobe','drain','grid','glass','sparkle'];
const KITSTATIC={whoosh:{kind:'sweep',hit:.5},soft:{kind:'sweep',hit:.6},swell:{kind:'riser',hit:.9},boom:{kind:'riser',hit:.5},warp:{kind:'riser',hit:.85},cube:{kind:'riser',hit:.8},
  flip:{kind:'sweep',hit:.5},strobe:{kind:'rhythm',hit:.85},drain:{kind:'down',hit:.1},grid:{kind:'riser',hit:.9},glass:{kind:'sweep',hit:.5},sparkle:{kind:'sweep',hit:.5}};
async function renderKit(k){
  const kit=window.vfxKit;if(!kit||!kit[k]||typeof OfflineAudioContext==='undefined')return null;
  const sr=22050,d=4,off=new OfflineAudioContext(1,sr*(d+1),sr);
  kit[k](off,off.destination,0,d);const b=await off.startRendering();
  return fxFeatures(b.getChannelData(0),sr);
}
async function profileAll(){
  try{
    for(const k of KITS){const id='kit:'+k;if(FXP[id])continue;
      let f=storedFx[id];if(!f){try{f=await renderKit(k)}catch(e){}if(f){storedFx[id]=f}}
      FXP[id]=Object.assign({id,src:'kit',name:k},KITSTATIC[k],f||{})}
    ls.set(PROFILE_KEY,JSON.stringify(storedFx));
  }catch(e){}
}
async function profilePad(p){
  const id='pad:'+p.id;if(FXP[id])return FXP[id];
  let f=null;
  if(p.s==='file'||p.s==='url'){
    const key=id+':'+(p.u||'')+':'+(p.s==='file'?(ls.get('adjPad:'+p.id,'')||'').length:0);
    f=storedFx[key];
    if(!f){try{if(!cache[p.id])cache[p.id]=await loadClip(p);const b=cache[p.id];
      f=fxFeatures(b.getChannelData(0),b.sampleRate);if(f){f.kind=(f.kind==='sweep'||f.kind==='hit')&&f.dur>=.3&&f.dur<=3.5?'voice':f.kind;storedFx[key]=f}}catch(e){}}
    FXP[id]=Object.assign({id,src:'pad',pad:p,name:p.n,kind:'voice',dur:1,peak:.3,hit:.3,bright:.35},f||{});
  }else FXP[id]=Object.assign({id,src:'pad',pad:p,name:p.n},STATIC[p.s]||{kind:'hit',dur:.5,peak:.05,hit:.1});
  return FXP[id];
}
async function listenToEffects(){
  try{await profileAll();for(const p of pads)await profilePad(p);ls.set(PROFILE_KEY,JSON.stringify(storedFx))}catch(e){}
}
const recent=[];let fxState=0;
/* a sound you delete disappears from the DJ's library at once */
addEventListener('adj-pads',()=>{try{const alive=new Set(pads.map(p=>'pad:'+p.id));Object.keys(FXP).forEach(k=>{if(k.startsWith('pad:')&&!alive.has(k))delete FXP[k]});
  Object.keys(storedFx).forEach(k=>{if(k.startsWith('pad:')&&!alive.has(k.split(':').slice(0,2).join(':')))delete storedFx[k]});ls.set(PROFILE_KEY,JSON.stringify(storedFx));
  recent.splice(0,recent.length,...recent.filter(id=>!id.startsWith('pad:')||alive.has(id)));
  pads.forEach(p=>{if(!FXP['pad:'+p.id])profilePad(p)})}catch(e){}});
function ensureFx(){if(fxState||typeof AC==='undefined'||!AC)return;fxState=1;listenToEffects()}

/* score every effect against this mix. ctx: {F, drop (s into fade or null), dE (incoming end energy - outgoing start energy), matched, gap(tempo gap 0..), eOut, eIn}
   VARIETY RULE: every mix gets a different effect. The score only says which effects FIT; the choice among the fitting ones is a weighted random draw, and an effect
   played recently is never drawn again until most of the others have had a turn. (Before, the best score won every time, so one effect played on every mix.) */
const RECENT_MAX=8;
/* ROTATION: every effect (the built-in sounds, your clips Wahala / Okayyy / Fire baby / Are you serious, and all the transition sounds) sits in a shuffled bag.
   Each mix takes the next effect out of the bag, so ALL of them get played, and none repeats until the whole bag has been used. The "fit" score only
   chooses among the next few effects in the bag; it can no longer decide that nothing fits or that one effect is "best" every time. */
let bag=[];
function allEffectIds(){const ids=[];KITS.forEach(k=>ids.push('kit:'+k));pads.forEach(p=>ids.push('pad:'+p.id));return ids}
function shuffle(a){for(let i=a.length-1;i>0;i--){const j=Math.random()*(i+1)|0;[a[i],a[j]]=[a[j],a[i]]}return a}
function profileOf(id){
  if(FXP[id])return FXP[id];
  if(id.startsWith('kit:')){const k=id.slice(4);return Object.assign({id,src:'kit',name:k},KITSTATIC[k]||{kind:'sweep',hit:.5})}
  const p=pads.find(q=>'pad:'+q.id===id);if(!p)return null;
  if(p.s==='file'||p.s==='url')return{id,src:'pad',pad:p,name:p.n,kind:'voice',dur:1,peak:.3,hit:.3,bright:.35};
  return Object.assign({id,src:'pad',pad:p,name:p.n},STATIC[p.s]||{kind:'hit',dur:.5,peak:.05,hit:.1});
}
function refillBag(){
  const alive=new Set(allEffectIds());
  bag=bag.filter(id=>alive.has(id));
  if(bag.length)return;
  bag=shuffle([...alive]);
  if(bag.length>1&&bag[0]===recent[0]){const j=1+(Math.random()*(bag.length-1)|0);[bag[0],bag[j]]=[bag[j],bag[0]]}   /* never the same one twice in a row */
}
function fitScore(x,ctx){
  let s=0;const k=x.kind;
  const hasDrop=ctx.drop!=null&&ctx.drop>.25*ctx.F&&ctx.drop<=ctx.F+.8;
  if(hasDrop)s=k==='riser'?1:(k==='hit'?.75:(k==='sweep'?.5:.4));
  else if(ctx.dE<-.25)s=k==='down'?1:(k==='sweep'?.6:.4);
  else s=k==='sweep'?.7:(k==='riser'?.55:(k==='voice'?.6:(k==='hit'?.5:.45)));
  return s+Math.random()*.4;
}
/* tried: ids that could not play this time (e.g. a clip still decoding); they stay in the bag for the next mix */
function pickEffect(ctx,tried){
  refillBag();
  const cands=bag.filter(id=>!(tried&&tried.has(id))).slice(0,3).map(profileOf).filter(Boolean);
  if(!cands.length)return null;
  let best=cands[0],bs=-1;
  cands.forEach(x=>{const s=fitScore(x,ctx);if(s>bs){bs=s;best=x}});
  return best;
}
function commitEffect(x){const i=bag.indexOf(x.id);if(i>=0)bag.splice(i,1)}

/* play one effect so that its "hit" lands at tHit seconds from now (audio clock, exact even with the screen off). Returns false when nothing could be played. */
const FXGAIN=1.3;                                                     /* effects sit clearly on top of the music */
function playEffect(x,tHit,F){
  try{AC.resume()}catch(e){}
  const t0=AC.currentTime+.03;
  if(x.src==='kit'){
    let d,start;
    if(x.kind==='down'){d=clamp(F*.8,1.2,10);start=F*.1}
    else if(x.kind==='riser'){d=clamp(tHit/Math.max(.3,x.hit||.8),1.2,10);start=Math.max(0,tHit-(x.hit||.8)*d)}
    else{d=clamp(F*.7,1.2,10);start=Math.max(0,tHit-(x.hit||.5)*d)}
    const g=AC.createGain();g.gain.value=.9*FXGAIN;g.connect(mg);
    window.vfxKit[x.name](AC,g,t0+start,d);return true;
  }
  const p=x.pad,hit=AC.createGain();hit.gain.value=(p.v==null?1:p.v)*FXGAIN;hit.connect(mg);
  if(p.s==='file'||p.s==='url'){
    const b=cache[p.id];if(!b){try{loadClip(p).then(r=>{cache[p.id]=r}).catch(()=>{})}catch(e){}return false}   /* clip not decoded yet: start decoding, the caller tries the next effect */
    const s=AC.createBufferSource();s.buffer=b;s.connect(hit);s.start(t0+Math.max(0,tHit-(x.peak||0)));return true;
  }
  OUT=hit;
  try{
    const st=t0+Math.max(0,tHit-(x.peak||0));
    if(p.s==='riser'){const d=clamp(tHit,1,8);S.riser(t0+Math.max(0,tHit-d),d)}
    else if(S[p.s])S[p.s](st,2);
    else return false;
  }finally{OUT=null}
  return true;
}
/* MASK BED: a soft filtered-noise swell under the whole overlap. Where two songs overlap, any tiny beat flam is heard as a "knock"; a rising noise sweep that
   peaks in the middle of the fade (where both songs are loudest together) fills that gap so the ear follows the sweep, not the clash. It is always quiet and
   it is louder when the beats could not be matched. */
function maskBed(F,strong){
  try{
    if(!AC||!mg)return false;
    const t=AC.currentTime+.03,d=Math.max(1.5,F*.92),st=t+F*.04,n=AC.sampleRate*(d+.3)|0,buf=AC.createBuffer(1,n,AC.sampleRate),ch=buf.getChannelData(0);
    for(let i=0;i<n;i++)ch[i]=Math.random()*2-1;
    const s=AC.createBufferSource();s.buffer=buf;
    const bp=AC.createBiquadFilter();bp.type='bandpass';bp.Q.value=.8;
    bp.frequency.setValueAtTime(450,st);bp.frequency.exponentialRampToValueAtTime(5200,st+d);
    const g=AC.createGain(),pk=strong?.2:.1;
    g.gain.setValueAtTime(.0001,st);g.gain.exponentialRampToValueAtTime(pk,st+d*.5);g.gain.exponentialRampToValueAtTime(.0001,st+d);
    s.connect(bp);bp.connect(g);g.connect(mg);s.start(st);s.stop(st+d+.2);
    return true;
  }catch(e){return false}
}
/* a mix is never silent: when the DJ finds nothing that fits (or a sound cannot play) one of the built-in transition sounds plays instead */
const KIT_ORDER=['whoosh','swell','soft','cube','sparkle','flip','glass','warp','grid','drain','boom','strobe'];
let kitN=Math.random()*KIT_ORDER.length|0;
function fallbackEffect(F,tHit){
  try{
    const kit=window.vfxKit;if(!kit)return null;
    let name=KIT_ORDER[kitN++%KIT_ORDER.length];for(let g=0;g<KIT_ORDER.length&&recent.slice(0,4).includes('kit:'+name);g++)name=KIT_ORDER[kitN++%KIT_ORDER.length];if(!kit[name])return null;
    AC.resume();
    const t0=AC.currentTime+.03,d=clamp(F*.8,1.5,10),g=AC.createGain();g.gain.value=.9*FXGAIN;g.connect(mg);
    kit[name](AC,g,t0+Math.max(0,tHit-d*.5),d);
    return name;
  }catch(e){return null}
}

/* =============================================================== the live mix */
const elOf=p=>p&&((p.__cat&&p.__el)||p.el||p.__el)||null;
const loOf=p=>p&&p._lo||null;
let curMix=null;
function endMix(x){
  if(!x||x.__ended)return;x.__ended=true;
  try{clearInterval(x.__lock)}catch(e){}
  [x.out,x.inn].forEach(i=>{const p=P[i],el=elOf(p);
    try{if(el&&x.__pp&&x.__pp[i]!=null){el.preservesPitch=el.webkitPreservesPitch=x.__pp[i]}}catch(e){}
    try{p.__sweepReset&&p.__sweepReset()}catch(e){}});
  try{P[x.inn].setPlaybackRate(1)}catch(e){}
}
function startMix(x){
  if(x.__mix)return;x.__mix=true;
  const outT=queue.find(q=>q.id===deckVid[x.out]),inT=queue.find(q=>q.id===deckVid[x.inn]),ro=dnaOf(outT),ri=dnaOf(inT);
  const pOut=P[x.out],pIn=P[x.inn];
  const info={};
  const beatOn=on('mixBeat'),gO=goodGrid(ro),gI=goodGrid(ri);
  const plan=planMix(ro,ri);
  if(beatOn&&gO&&plan.F>0&&Math.abs(plan.F-x.f)>.05)x.f=plan.F;   /* whole bars */
  const cOut=pOut.getCurrentTime()||0;let cIn=pIn.getCurrentTime()||0;
  let rate=1,Bo=0,Bi=0;
  if(beatOn&&gO&&gI&&plan.match){
    rate=plan.r;Bo=60/ro.bpm;Bi=60/(ri.bpm*plan.fold);
    /* shift the incoming deck by up to one beat so the beats coincide */
    const ph=wrap(((cIn-ri.a)/Bi)-((cOut-ro.a)/Bo));
    const shift=-ph*Bi;
    if(Math.abs(shift)>.02&&Math.abs(shift)<Bi*.75&&cIn+shift>=0){try{pIn.seekTo(cIn+shift,true);cIn+=shift}catch(e){}}
    x.__pp={};[x.out,x.inn].forEach(i=>{const el=elOf(P[i]);if(el){x.__pp[i]=el.preservesPitch;try{el.preservesPitch=el.webkitPreservesPitch=true}catch(e){}}});
    try{pIn.setPlaybackRate(rate)}catch(e){}
    info.sync=true;
  }
  /* DJ filters: the outgoing bass leaves BEFORE the incoming bass arrives (no two kicks at once), the outgoing top end is rolled off, the incoming
     song comes in without bass. With no usable beat match the filters work harder, because then the beats cannot line up and must be kept apart by frequency. */
  const strong=!(info.sync);
  try{if(beatOn){const a=pOut.__sweep&&pOut.__sweep(0,x.f,0,strong),b=pIn.__sweep&&pIn.__sweep(1,x.f,0,strong);info.sweep=!!(a||b)}}catch(e){}
  /* keep the beats locked while fading, then return the incoming song to its own speed */
  const t0=performance.now();let seeks=0,lastSeek=0;
  if(beatOn)x.__lock=setInterval(()=>{
    try{
      if(fd!==x){endMix(x);return}
      const now=performance.now(),u=(now-t0)/(x.f*1000);
      if(u>=1){endMix(x);return}
      if(!info.sync)return;
      const eI=elOf(pIn);
      if(pIn.getPlayerState()!==1||(eI&&(eI.seeking||eI.readyState<3)))return;     /* the incoming song is not really playing yet: nothing to measure */
      const co=pOut.getCurrentTime()||0,ci=pIn.getCurrentTime()||0;
      const e=wrap(((ci-ri.a)/Bi)-((co-ro.a)/Bo)),errS=e*Bi;                        /* beats apart, and the same in seconds */
      /* the deck started a little late (buffering): jump it onto the beat once or twice while it is still almost silent, instead of slowly drifting into place */
      if(u<.4&&Math.abs(errS)>.03&&seeks<3&&now-lastSeek>1400&&ci-errS>=0){seeks++;lastSeek=now;try{pIn.seekTo(ci-errS,true)}catch(er){}return}
      let r=rate;
      if(u>.6){const q=clamp((u-.6)/.4,0,1),s2=q*q*(3-2*q);r=rate+(1-rate)*s2}   /* the old song is nearly gone: the new one returns to its own speed */
      else if(Math.abs(errS)>.008)r=rate*(1-clamp(e*.12,-.04,.04));
      pIn.setPlaybackRate(r);
    }catch(er){}
  },100);
  /* the effect */
  if(on('mixFx')){
    try{pads.forEach(p=>{if(!FXP['pad:'+p.id])profilePad(p)})}catch(e){}
    x.sfxDone=1;                                                    /* the DJ now decides the effect: no random transition sound on top */
    try{info.mask=maskBed(x.f,!info.sync)}catch(e){}
    try{
      const F=x.f,cI=pIn.getCurrentTime()||0;
      let drop=null;if(ri&&ri.main>cI+.3)drop=(ri.main-cI)/rate;
      const eOut=ro?eAt(ro,cOut):.8,eIn=ri?eAt(ri,cI+F*rate):.8,dE=eIn-eOut;
      const ctx={F,drop,dE,eOut,eIn,matched:!!info.sync,gap:gO&&gI?Math.abs(Math.log(ro.bpm/ri.bpm)):0};
      try{ensureFx()}catch(e){}
      let tHit;
      if(drop!=null&&drop>.25*F&&drop<=F+.8)tHit=drop;
      else if(gO){const bl=240/ro.bpm;let best=F*.5;for(let k=0;k<64;k++){const tt=ro.a+k*bl-cOut;if(tt>F*.3){best=tt;break}}tHit=Math.min(best,F*.9)}
      else tHit=F*.5;
      tHit=Math.max(.2,tHit);
      x.__fxDone=1;let played=false;const tried=new Set();
      for(let n=0;n<8&&!played;n++){
        const fx=pickEffect(ctx,tried);if(!fx)break;
        try{played=playEffect(fx,tHit,F)}catch(e){played=false}
        if(played){commitEffect(fx);recent.unshift(fx.id);recent.length=Math.min(recent.length,RECENT_MAX);info.fx=fx}
        else tried.add(fx.id);
      }
      if(!played){const nm=fallbackEffect(F,tHit);if(nm){info.fx={name:nm,id:'kit:'+nm};recent.unshift('kit:'+nm);recent.length=Math.min(recent.length,RECENT_MAX)}}
    }catch(e){}
  }
  try{
    if(typeof say==='function'){
      const bits=[];
      if(info.sync)bits.push(ro.bpm.toFixed(0)+(Math.abs(rate-1)>.004?' → '+(ri.bpm*plan.fold*rate).toFixed(0):'')+' BPM matched');
      else if(beatOn&&gO&&gI)bits.push('tempos too far apart: quick blend');
      if(info.fx)bits.push(info.fx.name+' effect');else if(on('mixFx'))bits.push('no effect fits');
      if(bits.length)say('Mix: '+bits.join(', '),[],2600);
    }
  }catch(e){}
  curMix=x;
}
/* the existing hooks */
const _fe=window.fadeEffects;
window.fadeEffects=function(x){
  if(x&&x.m==='blend'&&(on('mixBeat')||on('mixFx'))){
    try{startMix(x);if(on('mixFx'))return}catch(e){
      /* the beat logic failed: the mix must still get its sound effect */
      if(on('mixFx')&&!x.__fxDone){try{x.__fxDone=1;x.sfxDone=1;const nm=fallbackEffect(x.f||8,(x.f||8)*.5);if(nm)recent.unshift('kit:'+nm)}catch(e2){}}
    }
  }
  return _fe.apply(this,arguments);
};
/* before the fade: make sure the standby deck starts at the planned entry point (analysis may have finished after it was loaded) */
const _bf=window.beginFade;
window.beginFade=function(f){
  try{
    if(!fading&&djOn&&pre&&on('mixAI')){
      const t=queue[pre.i],p=entryFor(t);
      if(p&&p.E!=null){
        const cur=pre.inn,have=st[cur]||0;
        if(Math.abs(p.E-have)>.4){st[cur]=p.E;try{P[cur].seekTo(p.E,true)}catch(e){}}
      }
    }
  }catch(e){}
  return _bf.apply(this,arguments);
};

/* =============================================================== when to listen */
const _ot=window.onTrack;
window.onTrack=function(){const r=_ot.apply(this,arguments);listenAhead();return r};
setInterval(()=>{if(running&&!document.hidden)listenAhead()},15000);

/* settings switches (kept with the other Auto DJ settings) */
(function(){
  const host=document.getElementById('smart');if(!host||!host.parentNode)return;
  const box=document.createElement('div');
  box.innerHTML=
    '<label><input type="checkbox" id="mixAI" checked> AI intro skip: listen to each song, do not skip songs that start straight away, skip longer silent / slow intros</label>'+
    '<label><input type="checkbox" id="mixBeat" checked> AI crossfade: match tempo and beats, mix at bar and phrase ends, bass swap</label>'+
    '<label><input type="checkbox" id="mixFx" checked> AI effects: the DJ listens to every effect and plays the one that fits the mix</label>'+
    '<small id="mixStat" style="display:block;opacity:.6;margin:2px 0 6px"></small>';
  host.parentNode.parentNode.insertBefore(box,host.parentNode.nextSibling);
  ['mixAI','mixBeat','mixFx'].forEach(id=>{const e=document.getElementById(id),v=ls.get('adj_'+id,'1');e.checked=v!=='0';e.onchange=()=>{ls.set('adj_'+id,e.checked?'1':'0');planCache.clear();lim.clear()}});
  const stat=()=>{const s=document.getElementById('mixStat');if(s)s.textContent='Songs learned: '+Object.keys(DNA).length+' · effects heard: '+Object.keys(FXP).length};
  setInterval(stat,4000);stat();
})();

window.MIX_POW=1.1;                                                 /* equal-power curve (app.js, decks.js and catalog.js read this) */
window.MixBrain={analyzePCM,fxFeatures,planMix,pickEffect,dna:()=>DNA,fx:()=>FXP,listen:analyzeTrack};
})();
