/* Auto DJ service worker: lets the app open instantly and work offline for its own files.
   Pages, scripts and styles are fetched fresh when online (so your updates always show) and fall back to the saved copy offline.
   YouTube, Google sign-in and fonts are never touched. Change V when you want every phone to drop its old copy. */
const V='autodj-v57';
const SHELL=['./','index.html','studio.html','style.css','vibe.css','phone.css','manual.css','catalog.css','vidguard.js','robot.js','robot.css','gospel.js','desktop3d.js','views.js','djcommands.js','region.js','dedupe.js','calmqueue.css','views.css','desktop3d.css','app.js','decks.js','vibe.js','brain.js','nextsong.js','manual.js','radiomode.js','smartsearch.js','radiomode.css','catalog.js','videomode.js','transitions.js','mixer.js','pip.js','discover-icon.webp','discover.js','discover.css','modes.css','adds.css','modes.js','equi.js','phone.js','desktop.js','desktop.css','audiodesign.js','audiodesign.css','featured.json','artists.json','manifest.json','icon-180.png','icon-512.png',
  'robot/rb_base.webp','robot/rb_armL.webp','robot/rb_armR.webp','robot/rb_head.webp','wahala.mp3','okayyy.mp3','fire-baby.mp3','are-you-serious.mp3'];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(V).then(c=>Promise.all(SHELL.map(u=>c.add(u).catch(()=>{})))).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  if(r.method!=='GET'||u.origin!==location.origin||r.headers.has('range')||u.pathname.startsWith('/api/'))return;      /* only our own files; audio range requests go straight to the network */
  const code=r.mode==='navigate'||/\.(html|js|css|json)$/.test(u.pathname);
  e.respondWith(code
    ?fetch(r).then(res=>{if(res.ok){const c=res.clone();caches.open(V).then(x=>x.put(r,c))}return res}).catch(()=>caches.match(r).then(m=>m||caches.match('index.html')))
    :caches.match(r).then(m=>m||fetch(r).then(res=>{if(res.ok){const c=res.clone();caches.open(V).then(x=>x.put(r,c))}return res})));
});
