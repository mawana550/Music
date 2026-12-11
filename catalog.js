/* catalog.js: YouTube Music stays the only place you search and play from. This file adds the music catalog on top:
 *
 *   - While a song plays from YouTube, it is looked up in the catalog (cat/ folder: about 48,000 songs).
 *     If the same song is in the catalog, playback switches to it by itself, at the same spot.
 *     The catalog plays through one normal <audio> tag, so it keeps playing with the phone locked and the lock screen buttons work.
 *   - A Download button shows up (search results, the queue, the bottom bar) ONLY for songs that are in the catalog.
 *   - Songs that are not in the catalog keep playing from YouTube exactly as before (DJ mixing, Manual DJ, everything).
 *
 * Load AFTER app.js, brain.js and manual.js. There is no source switch and nothing to pick: it all happens automatically.
 * Catalog songs play one after another, in full (no DJ crossfades): that is what keeps background playback reliable.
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
let A = EL[0];                                                  /* the one that holds the current song */
const other = () => EL[A === EL[0] ? 1 : 0];
/* phones such as iPhones ignore volume changes from web pages: there the songs follow each other without overlapping */
const VOL_OK = (() => { try { const p = new Audio(); p.volume = 0.5; return p.volume === 0.5; } catch (e) { return false; } })();

const SILENT = (() => {
  const n = 800, b = new ArrayBuffer(44 + n * 2), v = new DataView(b), w = (o, s) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 16000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * 2, true);
  let s = ''; new Uint8Array(b).forEach(x => s += String.fromCharCode(x));
  return 'data:audio/wav;base64,' + btoa(s);
})();

/* iOS only lets an audio tag start later if one tap has "unlocked" it: play a silent clip on the first touch. */
let unlocked = false;
function unlock() {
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

/* ---------------------------------------------------------------- playing from the catalog */
const oHard = window.hardStart;                                 /* the YouTube player's own start */
let on = false, tok = 0, dragging = false, told = false;

function say2(msg, ms) { try { say(msg, [], ms || 3000); } catch (e) {} }
function leave() {                                              /* stop the catalog player (the YouTube player takes over, or nothing plays) */
  on = false; tok++; xf = null;
  EL.forEach(e => { try { e.dataset.kind = ''; e.pause(); e.removeAttribute('src'); e.load(); e.volume = 1; } catch (err) {} });
  A = EL[0];
  unbindSession();
  document.body.classList.remove('catplay');
}
function begin(at) {                                            /* play queue[idx] from the catalog */
  running = false; paused = false; fading = false; fd = null; pre = null;
  try { P.forEach(p => { try { p.stopVideo(); } catch (e) {} }); } catch (e) {}
  on = true;
  document.body.classList.add('catplay');
  if (A.paused || !A.dataset.kind) { try { A.src = SILENT; A.play().catch(() => {}); } catch (e) {} }   /* keep the tap's permission while we look the song up */
  A.dataset.kind = '';
  bindSession();
  load(idx, at || 0);
}
function toYouTube(at) { leave(); const r = oHard.call(window, at); refreshDl(); return r; }

function load(i, at) {
  if (!queue.length) return;
  const n = queue.length;
  idx = ((i % n) + n) % n;
  const t = queue[idx], my = ++tok;
  cancelCross();
  const go = m => {
    if (my !== tok || !on) return;
    if (!m) return toYouTube(at);                               /* not in the catalog (or it could not load): YouTube plays it */
    try { onTrack(); } catch (e) {}
    try { if (window.djPickNext) window.djPickNext(); } catch (e) {}   /* artist lock / artist spacing for the song that follows */
    render();
    A.dataset.kind = 'catalog';
    try { A.volume = 1; } catch (e) {}
    A.src = m.url;
    if (at > 1) A.addEventListener('loadedmetadata', () => { try { A.currentTime = at; } catch (e) {} }, { once: true });
    const pr = A.play();
    if (pr && pr.catch) pr.catch(err => { if (err && err.name === 'NotAllowedError') { paused = true; syncIcons(); say2('Tap play to start.'); } });
    if (!told && !at) { told = true; say2('Playing from the music catalog: it keeps playing with the screen locked.', 3500); }
    warm();
    if (radioOn && queue.length - idx <= 4 && !extending) { try { extendRadio(); } catch (e) {} }
  };
  if (matches.has(t.id)) go(matches.get(t.id));                 /* already known: start right now, in the same tick */
  else lookup(t).then(go);
}
const next = () => { if (queue.length) load(idx + 1, 0); };
const prev = () => { if (!queue.length) return; if ((A.currentTime || 0) > 5) A.currentTime = 0; else load(idx - 1, 0); };

/* A song that plays from YouTube: once the catalog has it, switch over at the same spot */
let wtok = 0;
function watch(t) {
  if (!t) return;
  const my = ++wtok;
  lookup(t).then(m => {
    refreshDl();
    if (!m || my !== wtok || on || paused || !running || fd) return;
    const c = queue[idx];
    if (!c || c.id !== t.id) return;
    let pos = 0; try { pos = yPos(active); } catch (e) {}
    begin(pos);
  });
  warm();
}

/* ---------------------------------------------------------------- audio events */
const bar = (f, c, d) => {
  $('prog').style.width = $('fprog').style.width = f * 100 + '%';
  $('knob').style.left = f * 100 + '%';
  $('tc').textContent = fmt(c); $('td').textContent = fmt(d);
  $('ftime').textContent = fmt(c) + ' / ' + fmt(d);
};
let lastPos = 0;
function paint() {
  if (!on || dragging || !A.dataset.kind) return;
  const d = isFinite(A.duration) ? A.duration : 0, c = A.currentTime || 0;
  bar(d ? Math.min(1, c / d) : 0, c, d);
  const mk = $('mixmk'); if (mk) mk.style.display = 'none';
  const now = Date.now();
  if (d && now - lastPos > 1000 && 'mediaSession' in navigator && navigator.mediaSession.setPositionState) {
    lastPos = now;
    try { navigator.mediaSession.setPositionState({ duration: d, playbackRate: 1, position: Math.min(c, d) }); } catch (e) {}
  }
}
function syncIcons() {
  if (!on) return;
  const stopped = A.paused || !A.dataset.kind;
  $('pp').innerHTML = $('fpp').innerHTML = stopped ? ICON.play : ICON.pause;
  document.body.classList.toggle('still', stopped);
  if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = stopped ? 'paused' : 'playing'; } catch (e) {} }
}
EL.forEach(el => {
  el.addEventListener('timeupdate', () => { if (el === A) { paint(); crossCheck(); } });
  el.addEventListener('durationchange', () => { if (el === A) paint(); });
  el.addEventListener('playing', () => {
    if (xf && el === xf.inn && !xf.committed) return commitCross();
    if (el !== A || !on || !A.dataset.kind) return;
    paused = false; syncIcons();
  });
  el.addEventListener('pause', () => { if (el !== A || !on || A.ended || !A.dataset.kind) return; paused = true; syncIcons(); });
  el.addEventListener('ended', () => { if (el === A && on && A.dataset.kind) next(); });
  el.addEventListener('error', () => {
    if (xf && el === xf.inn && !xf.committed) {                 /* the next song's file did not load: no fade, the normal hand-over happens at the end */
      const t = queue[xf.ni]; if (t) matches.set(t.id, false);
      return cancelCross();
    }
    if (el !== A || !on || !A.dataset.kind) return;
    const t = queue[idx], at = A.currentTime || 0;
    if (t) matches.set(t.id, false);                            /* the catalog file did not play: the same song from YouTube */
    say2('The catalog copy did not play. Using YouTube.');
    refreshDl();
    toYouTube(at);
  });
});

/* ---------------------------------------------------------------- crossfade between catalog songs */
/* The song that is ending fades out while the next one fades in, with the same smooth curve the YouTube DJ uses.
   The length is the DJ crossfade setting (or the plain player's crossfade when DJ is off). */
let xf = null;
function crossCheck() {
  if (xf) { if (!xf.committed && Date.now() - xf.t > 6000) cancelCross(); return; }
  if (!VOL_OK || !on || A.paused || !A.dataset.kind || queue.length < 2) return;
  const d = A.duration, c = A.currentTime;
  if (!isFinite(d) || d < 4) return;
  const F = Math.min(fadeLen(), d / 3, 20);
  if (d - c > F + 1.2) return;                                  /* start a little early: the next file needs a moment to load */
  const ni = (idx + 1) % queue.length, m = matches.get(queue[ni].id);
  if (!m) return;                                               /* the next song is from YouTube (or unknown): no fade */
  const out = A, inn = other();
  try { inn.volume = 0; } catch (e) {}
  inn.dataset.kind = 'catalog'; inn.src = m.url;
  xf = { out, inn, ni, F, c0: 0, committed: false, t: Date.now() };
  const pr = inn.play();
  if (pr && pr.catch) pr.catch(() => { if (xf && xf.inn === inn && !xf.committed) cancelCross(); });   /* the phone refused a second player: plain hand-over */
}
function commitCross() {                                        /* the next song is playing (silent): it becomes the current song and the fade runs */
  const x = xf; x.committed = true;
  const rem = (x.out.duration || 0) - (x.out.currentTime || 0);
  x.F = Math.max(0.5, Math.min(x.F, rem - 0.05));
  x.c0 = x.inn.currentTime || 0;
  A = x.inn; idx = x.ni; tok++;
  try { onTrack(); } catch (e) {}
  try { if (window.djPickNext) window.djPickNext(); } catch (e) {}
  render(); warm();
  if (radioOn && queue.length - idx <= 4 && !extending) { try { extendRadio(); } catch (e) {} }
  if (!A.paused) { paused = false; syncIcons(); }
}
function stepCross() {
  const x = xf; if (!x || !x.committed) return;
  const t = Math.max(0, Math.min(1, ((x.inn.currentTime || 0) - x.c0) / x.F)), te = t * t * (3 - 2 * t);
  try { x.out.volume = Math.max(0, Math.cos(te * Math.PI / 2)); x.inn.volume = Math.min(1, Math.sin(te * Math.PI / 2)); } catch (e) {}
  if (t >= 1 || x.out.ended) finishCross();
}
function finishCross() {
  const x = xf; if (!x) return; xf = null;
  try { x.out.dataset.kind = ''; x.out.pause(); x.out.removeAttribute('src'); x.out.load(); x.out.volume = 1; x.inn.volume = 1; } catch (e) {}
}
function cancelCross() {
  const x = xf; if (!x) return;
  if (x.committed) return finishCross();
  xf = null;
  try { x.inn.dataset.kind = ''; x.inn.pause(); x.inn.removeAttribute('src'); x.inn.load(); x.inn.volume = 1; } catch (e) {}
}
setInterval(stepCross, 50);
try { const w = new Worker(URL.createObjectURL(new Blob(['setInterval(()=>postMessage(0),50)'], { type: 'text/javascript' }))); w.onmessage = stepCross; } catch (e) {}   /* keeps stepping when the page is in the background */

/* ---------------------------------------------------------------- lock screen / notification controls */
function bindSession() {
  if (!('mediaSession' in navigator)) return;
  const set = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch (e) {} };
  set('play', () => { A.play().catch(() => {}); if (xf && xf.committed) xf.out.play().catch(() => {}); });
  set('pause', () => { A.pause(); if (xf && xf.committed) xf.out.pause(); });
  set('nexttrack', next);
  set('previoustrack', prev);
  set('seekto', d => { if (d && d.seekTime != null) { cancelCross(); if (d.fastSeek && A.fastSeek) A.fastSeek(d.seekTime); else A.currentTime = d.seekTime; } });
  set('seekforward', d => { A.currentTime = Math.min(A.duration || 1e9, A.currentTime + ((d && d.seekOffset) || 10)); });
  set('seekbackward', d => { A.currentTime = Math.max(0, A.currentTime - ((d && d.seekOffset) || 10)); });
}
function unbindSession() {
  if (!('mediaSession' in navigator)) return;
  ['seekto', 'seekforward', 'seekbackward'].forEach(a => { try { navigator.mediaSession.setActionHandler(a, null); } catch (e) {} });
}

/* ---------------------------------------------------------------- plug into the existing player */
const wrap = (name, fn) => { const o = window[name]; window[name] = function () { return on ? fn.apply(this, arguments) : (o ? o.apply(this, arguments) : undefined); }; };

window.hardStart = function (at) {                              /* every song start passes here */
  const t = queue[idx];
  if (t && matches.get(t.id)) return begin(at);                 /* already known to be in the catalog: skip YouTube completely */
  if (on) leave();
  return oHard.apply(this, arguments);                          /* YouTube starts it; onTrack below then checks the catalog and may switch */
};
wrap('togglePause', () => {
  if (!queue.length) return showHome();
  if (!A.dataset.kind) return begin(0);
  const both = xf && xf.committed ? [A, xf.out] : [A];
  if (A.paused) both.forEach(e => e.play().catch(() => {})); else both.forEach(e => e.pause());
});
wrap('goSong', dir => { if (dir < 0) prev(); else next(); });
wrap('prevSong', prev);
wrap('mixNow', (f, dir) => { if (dir < 0) prev(); else next(); });
wrap('mixTo', i => load(i, 0));
{
  const o = window.onTrack;
  window.onTrack = function () {                                /* a new song became current */
    const r = o.apply(this, arguments);
    if (on) bindSession(); else watch(queue[idx]);              /* onTrack resets the lock screen buttons: put ours back */
    refreshDl();
    return r;
  };
}
{
  const o = window.render;
  window.render = function () { const r = o.apply(this, arguments); syncIcons(); return r; };
}
{
  const o = window.saveQ;                                       /* remember the real position, not the (idle) YouTube player's */
  window.saveQ = function () {
    const r = o.apply(this, arguments);
    if (on && A.dataset.kind) { try { const q = JSON.parse(localStorage.getItem('adjQ') || 'null'); if (q) { q.t = Math.floor(A.currentTime || 0); localStorage.setItem('adjQ', JSON.stringify(q)); } } catch (e) {} }
    return r;
  };
}
/* the buttons were wired to the original functions: point them at whatever is current */
$('pp').onclick = $('fpp').onclick = () => window.togglePause();
$('prev').onclick = $('fprev').onclick = () => window.prevSong();
$('skip').onclick = $('fnext').onclick = () => window.goSong(1);
{
  const o = $('jump').onclick;
  $('jump').onclick = function (e) { if (on) { A.currentTime = Math.min(A.duration || 1e9, (A.currentTime || 0) + 10); } else if (o) o.call(this, e); };
}
['pbar', 'fbar'].forEach(id => {                                /* progress bars */
  const el = $(id), o = { d: el.onpointerdown, m: el.onpointermove, u: el.onpointerup, c: el.onpointercancel };
  const frac = e => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
  const show = e => { const f = frac(e), d = isFinite(A.duration) ? A.duration : 0; bar(f, f * d, d); };
  el.onpointerdown = function (e) { if (!on) return o.d && o.d.call(this, e); if (!A.dataset.kind || !A.duration) return; dragging = true; try { el.setPointerCapture(e.pointerId); } catch (_) {} show(e); };
  el.onpointermove = function (e) { if (!on) return o.m && o.m.call(this, e); if (dragging) show(e); };
  el.onpointerup = function (e) { if (!on) return o.u && o.u.call(this, e); if (!dragging) return; dragging = false; cancelCross(); A.currentTime = frac(e) * A.duration; };
  el.onpointercancel = function (e) { if (!on) return o.c && o.c.call(this, e); dragging = false; };
});
addEventListener('keydown', e => {                              /* arrow keys seek 10 seconds */
  if (!on || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey || document.body.classList.contains('manual-open')) return;
  if (e.key === 'ArrowRight') A.currentTime = Math.min(A.duration || 1e9, A.currentTime + 10);
  else if (e.key === 'ArrowLeft') A.currentTime = Math.max(0, A.currentTime - 10);
});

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

/* opening Manual DJ parks whatever is playing, catalog included */
{ const m = $('bMan'); if (m) m.addEventListener('click', () => { if (on && !A.paused) A.pause(); }); }

refreshDl();
window.catalogPlayer = { get audio() { return A; }, els: EL, matches, lookup };           /* handy in the browser console */
})();
