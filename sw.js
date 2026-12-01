/* sw.js */
const V='autodj-v9'; // Bumped to v9 to force the phone to download the latest code
const SHELL=['./','index.html','studio.html','style.css','vibe.css','phone.css','app.js','vibe.js','brain.js','manifest.json','icon-180.png','icon-512.png',
  'sfx/scratch.mp3','sfx/wahala.mp3','sfx/okayyy.mp3','sfx/fire-baby.mp3','sfx/are-you-serious.mp3'];

self.addEventListener('install',e=>{
  e.waitUntil(caches.open(V).then(c=>Promise.all(SHELL.map(u=>c.add(u).catch(()=>{})))).then(()=>self.skipWaiting()));
});

self.addEventListener('activate',e=>{
  e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k!==V).map(k=>caches.delete(k)))).then(()=>self.clients.claim()));
});

self.addEventListener('fetch',e=>{
  const r=e.request,u=new URL(r.url);
  
  // Only intercept GET requests for our own files. Do not intercept audio range requests.
  if(r.method!=='GET'||u.origin!==location.origin||r.headers.has('range'))return; 
  
  const code=r.mode==='navigate'||/\.(html|js|css|json)$/.test(u.pathname);
  
  e.respondWith(code
    ?fetch(r).then(res=>{
        if(res.ok){
          const c=res.clone();
          caches.open(V).then(x=>x.put(r,c));
        }
        return res;
      }).catch(()=>caches.match(r).then(m=>m||caches.match('index.html')))
    :caches.match(r).then(m=>m||fetch(r).then(res=>{
        if(res.ok){
          const c=res.clone();
          caches.open(V).then(x=>x.put(r,c));
        }
        return res;
      })));
});
