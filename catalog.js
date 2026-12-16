/* catalog.js: YouTube Music stays the only place you search and play from. This file adds the music catalog on top:
 *
 *   - Songs are looked up in the catalog (cat/ folder, or next to index.html). A song that is in the catalog plays from its audio file,
 *     any other song plays from YouTube, exactly as before.
 *   - The Auto DJ does NOT care which is which: each of its two decks plays either a YouTube video or a catalog audio file, chosen song by song,
 *     so catalog and YouTube songs are mixed together with the same crossfades, effects, mix points and next-song brain.
 *   - A Download button shows up (search results, the queue, the bottom bar) ONLY for songs that are in the catalog.
 *
 * Load AFTER app.js, brain.js and manual.js. Nothing to switch on: it all happens automatically.
 */
(() => {
'use strict';

let DIR = 'cat/';                                               /* where featured.json / artists.json / shard-N.json live: cat/ if it exists, otherwise next to index.html */
const AUD = 'https://www.howwe.ug/_fxs_/_upls_/_sngs_/';
const aurl = u => /^https?:/.test(u) ? u : AUD + u;
const store = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } } };
/* only used to save a file when the music host does not allow a direct download: the server in server.js */
const SERVER = (() => {
  const c = store.get('adjMp3Server');
  if (c) return c.replace(/\/$/, '');
  if (/^(localhost|127\.0\.0\.1)$|onrender\.com$/.test(location.hostname)) return location.origin;
  return 'https://music-ylss.onrender.com';
})();

/* ---------------------------------------------------------------- the one audio tag */
/* One element for the whole session, never recreated: phones keep background playback alive when the SAME element moves to the next song. */
const mkEl = () => { const e = document.createElement('audio'); e.preload = 'auto'; e.setAttribute('playsinline', ''); e.style.display = 'none'; document.body.appendChild(e); return e; };
const EL = [mkEl(), mkEl()];                                    /* two tags, so one song can fade out while the next fades in */

const SILENT = (() => {
  const n = 800, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  let s = ''; new Uint8Array(b).forEach(x => s += String.fromCharCode(x));
  return 'data:audio/wav;base64,' + btoa(s);
})();

/* ---- smooth volume engine ----
   Phones such as iPhones ignore audio.volume, so a catalog fade would be a hard cut there. On those devices the audio tag is routed through a
   Web Audio GainNode instead, and the whole fade curve is scheduled in advance (sample-accurate, even with the screen off).
   Everywhere else audio.volume works and is used. Needs the music host to allow CORS; if it does not, we quietly go back to plain audio. */
const volOK = (() => { try { const e = EL[0]; e.volume = 0.5; const ok = Math.abs(e.volume - 0.5) < 0.01; e.volume = 1; return ok; } catch (err) { return false; } })();
const GAINKEY = 'adjCatGain', NOCORS = 'adjCatNoCors';
const gainOn = () => store.get(GAINKEY) === '1';               /* opt-in: on iPhone it can interrupt playback, so it is off unless you tick it in Settings */
let XC = null;
function gctx() {
  if (!XC) { const C = window.AudioContext || window.webkitAudioContext; if (!C) return null; try { XC = new C(); } catch (e) { return null; } }
  if (XC.state !== 'running') { try { XC.resume(); } catch (e) {} }
  return XC;
}

/* iOS only lets an audio tag start later if one tap has "unlocked" it: play a silent clip on the first touch. */
let unlocked = false;
function unlock() {
  if (!volOK && gainOn()) gctx();                                /* the context must be resumed inside a tap */
  if (unlocked) return;
  unlocked = true;
  EL.forEach(e => {
    if (e.dataset.kind) return;                                 /* already playing a real song */
    try { e.src = SILENT; const p = e.play(); if (p && p.then) p.then(() => { if (!e.dataset.kind) { e.pause(); e.removeAttribute('src'); } }).catch(() => { unlocked = false; }); } catch (err) { unlocked = false; }
  });
}
['touchend', 'pointerdown', 'click', 'keydown'].forEach(t => addEventListener(t, unlock, { passive: true, capture: true }));

/* ---------------------------------------------------------------- the catalog */
const NOISE = new Set(['official', 'video', 'audio', 'lyrics', 'lyric', 'hd', 'new', 'music', 'ugandan', 'ft', 'feat', 'featuring', 'x', 'with', 'and', 'the', 'by', 'of', 'a', 'mp3', 'full', 'song', 'out', 'now', 'visualizer', 'remix', '4k']);
const toks = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(w => w && !NOISE.has(w));
function clean(s) { return String(s || '').replace(/\s*[\(\[].*?[\)\]]/g, '').replace(/\s*(?:ft\.?|feat\.?|featuring)\s.*$/i, '').trim(); }

const byTok = new Map();                                        /* first word of an artist's name -> artists */
let catalogP = null;
function loadCatalog() {
  return catalogP || (catalogP = (async () => {
    for (const d of ['cat/', '']) {                                                  /* the files are found in cat/ or, if they are not there, next to index.html */
      try {
        const [fr, ar] = await Promise.all([fetch(d + 'featured.json'), fetch(d + 'artists.json')]);
        if (!fr.ok || !ar.ok) continue;
        const feat = await fr.json(), arts = await ar.json();
        if (!Array.isArray(feat) || !Array.isArray(arts)) continue;                  /* a server that answers every URL with a web page */
        DIR = d;
        const add = a => { if (!a.at.length) return; const k = a.at[0]; (byTok.get(k) || byTok.set(k, []).get(k)).push(a); };
        feat.forEach(f => add({ n: f.n, at: toks(f.n), feat: true, raw: f.t }));                   /* songs come with the file */
        arts.forEach(([id, n], i) => add({ n, at: toks(n), id, shard: Math.floor(i / 1000), raw: null }));   /* songs load from a shard when needed */
        return true;
      } catch (e) {}
    }
    catalogP = null; return null;
  })());
}
const shards = new Map();
function shard(n) {
  if (!shards.has(n)) shards.set(n, fetch(`${DIR}shard-${n}.json`).then(r => { if (!r.ok) throw 0; return r.json(); }).catch(e => { shards.delete(n); throw e; }));
  return shards.get(n);
}
async function songsOf(a) {
  if (!a.tr) {
    if (!a.raw) a.raw = (await shard(a.shard))[a.id] || [];
    a.tr = a.raw.map(x => ({ title: x[0], url: aurl(x[1]), artist: a.n, tt: toks(x[0]).filter(w => !a.at.includes(w)) }));
  }
  return a.tr;
}
/* a catalog copy that is a remix / live / teaser... is only wanted when the YouTube song says so too */
const VER = /\b(remix|version|live|acoustic|extract|teaser|performance|instrumental|slowed|sped|reggae|rnb)\b/i;
/* best catalog song for a title and artist, or null. Both must line up: the artist's name, and most of the title. */
async function findInCatalog(song, art, text) {
  const qa = toks(art), full = new Set(toks(song + ' ' + art + ' ' + text));
  const qs = toks(song).filter(w => !qa.includes(w));
  if (!qs.length) return null;
  const wantVer = VER.test(song + ' ' + text);
  const best = async (list, min) => {
    let b = null, bs = 0, ba = -9;
    for (const a of list) {
      let tr; try { tr = await songsOf(a); } catch (e) { continue; }
      for (const c of tr) {
        const inter = qs.filter(w => c.tt.includes(w)).length;
        const extra = c.tt.filter(w => !full.has(w)).length;       /* words in the catalog title that the YouTube song does not have */
        const score = inter / (qs.length + extra);
        const adj = score - (VER.test(c.title) !== wantVer ? 0.08 : 0);   /* the original beats its remix (and the other way round) */
        if (score >= min && adj > ba) { ba = adj; bs = score; b = c; }
      }
    }
    return b;
  };
  /* 1. every word of the catalog artist's name appears in the YouTube title / channel */
  const cand = new Set();
  full.forEach(w => (byTok.get(w) || []).forEach(a => { if (a.at.every(x => full.has(x))) cand.add(a); }));
  let hit = await best([...cand].sort((a, b) => (b.feat - a.feat) || (b.at.length - a.at.length)).slice(0, 8), 0.6);
  if (hit || !qa.length) return hit;
  /* 2. YouTube writes "Sheebah", the catalog says "Sheebah Karungi": the YouTube artist is part of the catalog name. Stricter on the title. */
  const part = (byTok.get(qa[0]) || []).filter(a => qa.every(x => a.at.includes(x))).sort((a, b) => (b.feat - a.feat) || (a.at.length - b.at.length)).slice(0, 6);
  return best(part, 0.85);
}

window.CatalogURL = id => { const m = matches.get(id); return m && m.url ? m.url : null; };   /* mixer.js: where to read a catalog song from */
const matches = new Map();                                      /* YouTube id -> {url,title,artist} or false (not in the catalog) */
const pend = new Map();
function lookup(t) {
  if (!t) return Promise.resolve(false);
  if (matches.has(t.id)) return Promise.resolve(matches.get(t.id));
  if (pend.has(t.id)) return pend.get(t.id);
  const p = loadCatalog().then(async ok => {
    if (!ok) return undefined;                                  /* the catalog could not be loaded: remember nothing, try again later */
    const n = names(t);
    const hit = await findInCatalog(clean(n.song || t.title), clean(n.art || t.ch || ''), t.title + ' ' + (t.ch || ''));
    const m = hit ? { url: hit.url, title: hit.title, artist: hit.artist } : false;
    matches.set(t.id, m);
    return m;
  }).catch(() => undefined).then(m => { pend.delete(t.id); return m; });
  pend.set(t.id, p);
  return p;
}
/* look up the next songs while the current one plays, so the switch is instant (even with the screen locked) */
let warming = false;
async function warm() {
  if (warming || !queue.length) return;
  warming = true;
  try { for (let k = 1; k <= 3; k++) { const n = queue[(idx + k) % queue.length]; if (n && !matches.has(n.id)) await lookup(n); } }
  finally { warming = false; }
}

/* ---------------------------------------------------------------- catalog songs as decks of the Auto DJ */
function say2(msg, ms) { try { say(msg, [], ms || 3000); } catch (e) {} }
const bad = new Set();                                          /* songs whose catalog file would not play: YouTube plays those */
const ART = [null, null];
function art(i, id) {                                           /* video mode: a catalog song has no video, so its deck shows the cover */
  let d = ART[i];
  if (!d) {
    const host = document.getElementById(i ? 'dB' : 'dA'); if (!host) return;
    d = ART[i] = document.createElement('div'); d.className = 'catart'; host.appendChild(d);
  }
  d.style.backgroundImage = id ? 'url(' + thumb(id) + ')' : '';
  d.style.display = id ? 'block' : 'none';
}

/* Each DJ deck P[i] is a YouTube player. This gives it a second voice: when loadVideoById is asked for a song that is in the catalog, the SAME deck
   plays the audio file (EL[i]) and answers every question (position, length, state, volume, speed...) from it. Everything else in the app,
   the DJ crossfades, mix points, scratch / brake effects, the brain, the progress bar, keeps talking to P[i] and cannot tell the difference. */
function hybrid(i) {
  const p = P[i], el = EL[i];
  p.__hy = true; p.__cat = false; p.__el = el;
  const o = {};
  ['loadVideoById', 'playVideo', 'pauseVideo', 'stopVideo', 'seekTo', 'getCurrentTime', 'getDuration', 'getPlayerState', 'setVolume', 'setPlaybackRate', 'getPlaybackRate', 'getVideoData']
    .forEach(k => { const f = p[k]; o[k] = typeof f === 'function' ? f.bind(p) : () => undefined; });
  let cat = false, vid = '', pend = 0, vol = 100, played = false, gate = 0, skipGate = false;
  let src = null, gain = null, rampEnd = 0, fil = null;
  const wantGain = () => !volOK && gainOn();
  const ramping = () => performance.now() < rampEnd;
  function hook() {                                             /* called once a CORS-clean file has loaded */
    if (src || !wantGain() || el.crossOrigin !== 'anonymous') return;
    const c = gctx(); if (!c || c.state !== 'running') return;  /* a suspended context would make the song silent: stay on plain audio */
    try { src = c.createMediaElementSource(el); gain = c.createGain(); gain.gain.value = Math.max(0, Math.min(1, vol / 100));
      const lo = c.createBiquadFilter(), hp = c.createBiquadFilter(), lp = c.createBiquadFilter();   /* DJ filters (neutral until a mix moves them) */
      lo.type = 'lowshelf'; lo.frequency.value = 180; lo.gain.value = 0;
      hp.type = 'highpass'; hp.frequency.value = 10; hp.Q.value = 0.707;
      lp.type = 'lowpass'; lp.frequency.value = Math.min(22000, c.sampleRate / 2 - 50); lp.Q.value = 0.707;
      src.connect(gain); gain.connect(lo); lo.connect(hp); hp.connect(lp); lp.connect(c.destination); fil = { lo, hp, lp }; el.volume = 1; }
    catch (e) { src = gain = fil = null; }
  }
  /* dir 0 = this deck fades out, 1 = fades in. dur seconds, starting delay seconds from now. */
  const ytRamp = p.__ramp;                                      /* the audio decks (decks.js) schedule their own fade: chain to it for songs that are not from the catalog */
  p.__ramp = function (dir, dur, delay) {
    if (!(gain && cat && XC)) return ytRamp ? ytRamp.call(p, dir, dur, delay) : false;
    const n = 256, curve = new Float32Array(n), t = XC.currentTime + Math.max(0.005, delay || 0);
    for (let k = 0; k < n; k++) curve[k] = window.xfCurve ? window.xfCurve(k / (n - 1), dir) : (dir ? Math.sin(k / (n - 1) * Math.PI / 2) : Math.cos(k / (n - 1) * Math.PI / 2));
    try {
      gain.gain.cancelScheduledValues(XC.currentTime);
      gain.gain.setValueAtTime(dir ? 0 : 1, XC.currentTime);
      gain.gain.setValueAtTime(dir ? 0 : 1, t);
      gain.gain.setValueCurveAtTime(curve, t, Math.max(0.1, dur));
      gain.gain.setValueAtTime(dir ? 1 : 0, t + Math.max(0.1, dur) + 0.001);
      rampEnd = performance.now() + ((delay || 0) + dur) * 1000 + 80;
      return true;
    } catch (e) { return false; }
  };
  const ytSweep = p.__sweep, ytSweepReset = p.__sweepReset;
  p.__sweep = function (dir, F, delay, strong) { return (cat && fil && XC) ? window.xfSweep(XC, fil, dir, F, delay, strong) : (ytSweep ? ytSweep.call(p, dir, F, delay, strong) : false); };
  p.__sweepReset = function () { if (cat && fil && XC) window.xfSweepReset(XC, fil); else if (ytSweepReset) ytSweepReset.call(p); };
  try { el.preservesPitch = el.webkitPreservesPitch = false; } catch (e) {}                 /* scratch / brake effects change the pitch, as they do on YouTube */
  /* a deck is heard only when it is the playing song or the one fading in: the one being prepared in the background stays silent */
  const sound = () => P[active] === p || !!(fd && P[fd.inn] === p);
  const clear = () => {
    cat = false; p.__cat = false; played = false; pend = 0; el.dataset.kind = ''; rampEnd = 0;
    if (gain) { try { gain.gain.cancelScheduledValues(XC.currentTime); gain.gain.setValueAtTime(1, XC.currentTime); } catch (e) {} }
    if (fil) { try { window.xfSweepReset(XC, fil); } catch (e) {} }
    try { el.pause(); } catch (e) {}
    if (el.getAttribute('src')) { el.removeAttribute('src'); try { el.load(); } catch (e) {} }
    art(i, '');
  };
  const state = () => {                                         /* the same numbers the YouTube player gives */
    if (!el.getAttribute('src') || el.error) return -1;
    if (el.ended) return 0;
    if (!el.paused) return el.readyState >= 3 && !el.seeking ? 1 : 3;
    return played ? 2 : (el.readyState >= 2 ? 5 : 3);
  };

  p.loadVideoById = function (a) {
    const id = typeof a === 'string' ? a : a && a.videoId, at = (a && a.startSeconds) || 0, m = id && matches.get(id);
    const wantVid = typeof vidOn !== 'undefined' && vidOn;      /* video mode: the catalog has no picture, so YouTube plays (videomode.js finds the official video) */
    const my = ++gate;
    /* video mode and this song's official video is not known yet: hold the load for a moment (2.5 s at most) while it is looked up, so the
       song starts on its video straight away instead of starting on the audio upload and switching afterwards. Songs that were looked up
       ahead of time in the background (videomode.js prefetch) are known already and start at once. */
    const ov = window.officialVideo, tk = wantVid && id && !skipGate && ov && ov.need && ov.need(id);
    if (tk) {
      Promise.race([ov.find(tk), new Promise(r => setTimeout(r, 2500))]).then(() => {
        if (my !== gate) return;                                 /* another song was loaded, or this deck was stopped, meanwhile */
        skipGate = true; try { p.loadVideoById(a); } finally { skipGate = false; }
      });
      return;
    }
    if (!m || !m.url || bad.has(id) || wantVid) {               /* not in the catalog (or not known yet, or video mode): YouTube */
      if (cat) clear();
      const al = wantVid && id && window.vidAlias && window.vidAlias[id];
      if (al) a = Object.assign({}, a && typeof a === 'object' ? a : {}, { videoId: al });
      return o.loadVideoById(a);
    }
    vid = id; cat = true; p.__cat = true; played = false; pend = at;
    try { o.stopVideo(); } catch (e) {}                         /* the video of this deck is not needed */
    el.dataset.kind = 'catalog';
    el.muted = !sound();
    try { el.volume = Math.max(0, Math.min(1, vol / 100)); el.playbackRate = 1; } catch (e) {}
    if (wantGain() && !src && store.get(NOCORS) !== '1') el.crossOrigin = 'anonymous'; else if (!src) el.removeAttribute('crossorigin');
    el.src = m.url;
    art(i, id);
    const pr = el.play(); if (pr && pr.catch) pr.catch(() => {});
    refreshDl();
  };
  p.playVideo = function () { if (!cat) return o.playVideo(); el.muted = !sound(); const pr = el.play(); if (pr && pr.catch) pr.catch(() => {}); };
  p.pauseVideo = function () { if (!cat) return o.pauseVideo(); try { el.pause(); } catch (e) {} };
  p.stopVideo = function () { gate++; try { o.stopVideo(); } catch (e) {} if (cat) clear(); };
  p.seekTo = function (s, allow) { if (!cat) return o.seekTo(s, allow); if (el.readyState > 0) { try { el.currentTime = s; } catch (e) {} } else pend = s; };
  p.getCurrentTime = function () { return cat ? (el.currentTime || 0) : o.getCurrentTime(); };
  p.getDuration = function () { return cat ? (isFinite(el.duration) ? el.duration : 0) : o.getDuration(); };
  p.getPlayerState = function () { return cat ? state() : o.getPlayerState(); };
  p.setVolume = function (v) {
    vol = v;
    if (gain) { if (!ramping()) { try { gain.gain.cancelScheduledValues(XC.currentTime); gain.gain.setTargetAtTime(Math.max(0, Math.min(1, v / 100)), XC.currentTime, 0.02); } catch (e) {} } }
    else { try { el.volume = Math.max(0, Math.min(1, v / 100)); } catch (e) {} }
    return o.setVolume(v);
  };   /* phones such as iPhones ignore it for audio, as for YouTube */
  p.setPlaybackRate = function (r) { if (cat) { try { el.playbackRate = r; } catch (e) {} } return o.setPlaybackRate(r); };
  p.getPlaybackRate = function () { return cat ? el.playbackRate : o.getPlaybackRate(); };
  p.getVideoData = function () { return cat ? { video_id: vid } : o.getVideoData(); };

  el.addEventListener('loadedmetadata', () => { if (cat) hook(); if (cat && pend > 0) { try { el.currentTime = pend; } catch (e) {} pend = 0; } });
  el.addEventListener('playing', () => { if (!cat) return; played = true; if (fd && P[fd.inn] === p) fd.innPlaying = true; });
  el.addEventListener('error', () => {
    if (!cat || !el.getAttribute('src')) return;
    if (el.crossOrigin === 'anonymous' && !src) {               /* the music host does not allow CORS: remember it and load the same file the plain way */
      try { localStorage.setItem(NOCORS, '1'); } catch (e) {}
      const at0 = el.currentTime || pend || 0, u = el.getAttribute('src'); el.removeAttribute('crossorigin'); pend = at0; el.src = u;
      const pr = el.play(); if (pr && pr.catch) pr.catch(() => {}); return;
    }
    /* the catalog file did not play: the same song from YouTube, from the same spot */
    const id = vid, at = el.currentTime || pend || 0;
    bad.add(id); matches.set(id, false); clear(); refreshDl();
    say2('The catalog copy did not play. Using YouTube.');
    try { o.setVolume(vol); } catch (e) {}
    o.loadVideoById({ videoId: id, startSeconds: at });
  });
}
function ensureHybrid() {                                       /* the YouTube players add their own functions when they are ready: patch them after that */
  try { if (typeof ready === 'undefined' || ready < 2) return; for (let i = 0; i < 2; i++) if (P[i] && !P[i].__hy) hybrid(i); } catch (e) {}
}

/* a song that already started on YouTube (its catalog entry was not known yet): once found, the same deck carries on from the catalog copy */
let wtok = 0;
function watch(t) {
  if (!t) return;
  const my = ++wtok;
  lookup(t).then(m => { refreshDl(); if (m && my === wtok) swapIn(t); });
  warm();
}
function swapIn(t) {
  ensureHybrid();
  if (typeof vidOn !== 'undefined' && vidOn) return;           /* video mode: stay on the YouTube video */
  const c = queue[idx];
  if (!c || c.id !== t.id || !running || paused || fading || fd || (pre && pre.want)) return;
  const p = P[active]; if (!p || p.__cat) return;
  let ps = -9, pos = 0; try { ps = p.getPlayerState(); pos = p.getCurrentTime() || 0; } catch (e) { return; }
  if (ps !== 1 || pos > 25) return;                             /* only near the start, so the two copies still line up */
  p.loadVideoById({ videoId: t.id, startSeconds: pos });
}

/* ---------------------------------------------------------------- plug into the existing player */
{
  const o = window.hardStart;                                   /* every first song start passes here: make the decks hybrid before they load anything */
  window.hardStart = function () { ensureHybrid(); return o.apply(this, arguments); };
}
{
  const o = window.onTrack;
  window.onTrack = function () {                                /* a new song became current */
    const r = o.apply(this, arguments);
    ensureHybrid(); watch(queue[idx]); refreshDl();
    return r;
  };
}
try {                                                           /* Settings: only offered where audio.volume does not work (iPhone / iPad) */
  const host = document.getElementById('shSet');
  if (host && !volOK) {
    const l = document.createElement('label'); l.style.cssText = 'display:block;margin-top:10px;font-size:13px';
    l.innerHTML = '<input type="checkbox" id="catGain"> Smooth volume fades for catalog songs (experimental: turn off if songs stop or pause by themselves)';
    host.appendChild(l); const cb = l.querySelector('input'); cb.checked = gainOn();
    cb.onchange = () => { try { localStorage.setItem(GAINKEY, cb.checked ? '1' : '0'); } catch (e) {} };
  }
} catch (e) {}
try { loadCatalog(); } catch (e) {}                             /* start loading the catalog index now, so the first songs are already known */

/* ---------------------------------------------------------------- download buttons: only for songs that are in the catalog */
const DLICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 4v12"/><path d="M6 12l6 6 6-6"/><path d="M5 20h14"/></svg>';
function saveBlob(blob, file) {
  const href = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = href; a.download = file; a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60000);
}
async function saveCatalogFile(m) {
  const ext = (m.url.match(/\.(mp3|m4a|aac|ogg|wav)(?:\?|$)/i) || [0, 'mp3'])[1].toLowerCase();
  const file = (m.artist + ' - ' + m.title).replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim() + '.' + ext;
  try { const r = await fetch(m.url); if (!r.ok) throw 0; return saveBlob(await r.blob(), file); } catch (e) {}                          /* straight from the music host */
  try { const r = await fetch(`${SERVER}/music/download?url=${encodeURIComponent(m.url)}&name=${encodeURIComponent(file)}`); if (!r.ok) throw 0; return saveBlob(await r.blob(), file); } catch (e) {}   /* through your server */
  const a = document.createElement('a');                                                                                             /* last resort: a normal link */
  a.href = m.url; a.download = file; a.target = '_blank'; a.rel = 'noopener'; a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove();
}
function download(id) {
  const m = matches.get(id);
  if (!m) return;
  say2('Downloading ' + m.title + '…', 3500);
  saveCatalogFile(m);
}
document.addEventListener('click', e => {                       /* capture phase: before app.js's own list handlers see the click */
  const b = e.target.closest && e.target.closest('button[data-dlid], #bDl');
  if (!b) return;
  e.stopImmediatePropagation(); e.preventDefault();
  const t = queue[idx];
  download(b.dataset.dlid || (t && t.id));
}, true);

/* the round Download button on the player follows the current song: it is only there when the song is in the catalog */
const dl = document.createElement('button');
dl.id = 'bDl'; dl.className = 'dl-btn'; dl.title = 'Download this song'; dl.innerHTML = DLICON;
($('box') || document.body).appendChild(dl);
function refreshDl() {
  const t = queue[idx];
  dl.classList.toggle('show', !!(t && matches.get(t.id)));
  if (t && !matches.has(t.id)) lookup(t).then(m => { if (queue[idx] === t) dl.classList.toggle('show', !!m); });
}

/* search results and queue rows get a Download button once their song is found in the catalog */
function decorate(ul, track) {
  ul.querySelectorAll('li').forEach((li, i) => {
    const t = track(li, i), acts = li.querySelector('.acts');
    if (!t || !acts) return;
    lookup(t).then(m => {
      if (!m || acts.querySelector('[data-dlid]')) return;
      const b = document.createElement('button');
      b.dataset.dlid = t.id; b.title = 'Download this song'; b.innerHTML = DLICON; b.className = 'dlbtn';
      acts.insertBefore(b, acts.firstChild);
    });
  });
}
function watchList(id, track) {
  const ul = document.getElementById(id);
  if (!ul) return setTimeout(() => watchList(id, track), 400);
  new MutationObserver(() => decorate(ul, track)).observe(ul, { childList: true });
  decorate(ul, track);
}
watchList('res', (li, i) => (typeof RES !== 'undefined' ? RES : [])[i]);
watchList('list', li => queue[+li.dataset.i]);

refreshDl();
window.catalogPlayer = { els: EL, matches, lookup, bad };           /* handy in the browser console */
})();
