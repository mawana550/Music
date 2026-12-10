/* mp3mode.js: choose where the music comes from.
 *
 *   YouTube Music  the original Auto DJ: YouTube players, mixing and crossfades. YouTube can show ads, and it pauses when the phone locks.
 *   MP3            plays real MP3 files from your music catalog (catalog.json) through one normal <audio> tag. No ads, and the lock screen player works,
 *                  because phones treat an <audio> tag as proper music playback. Songs are still found with the YouTube search,
 *                  then matched to the same song in the catalog (title and artist). If a song is not in the catalog the
 *                  server can play its YouTube audio instead (/stream/ID), which is also ad free.
 *
 * Load AFTER app.js, brain.js and download.js. The choice is remembered. The Source button in the bottom bar changes it at any time.
 * MP3 mode plays songs one after another (no DJ crossfades): that is what keeps the lock screen reliable.
 */
(() => {
'use strict';

/* ---------------------------------------------------------------- settings */
const K = { mode: 'adjSrc', ask: 'adjSrcAsk', fb: 'adjMp3Fb', srv: 'adjMp3Server' };
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
};
/* The server that runs server.js. On localhost / onrender.com the page itself is the server. To point somewhere else:
   localStorage.setItem('adjMp3Server','https://your-server.example.com') */
const SERVER = (() => {
  const c = store.get(K.srv);
  if (c) return c.replace(/\/$/, '');
  if (/^(localhost|127\.0\.0\.1)$|onrender\.com$/.test(location.hostname)) return location.origin;
  return 'https://music-ylss.onrender.com';
})();
let mode = store.get(K.mode);                                   /* 'yt', 'mp3' or null (not chosen yet) */
if (mode !== 'yt' && mode !== 'mp3') mode = null;
const isMp3 = () => mode === 'mp3';
const fallbackOn = () => store.get(K.fb) !== '0';               /* default: on */

/* ---------------------------------------------------------------- the one audio tag */
/* One element for the whole session, never recreated: phones keep background playback alive when the SAME element moves to the next song. */
const A = document.createElement('audio');
A.preload = 'auto';
A.setAttribute('playsinline', '');
A.style.display = 'none';
document.body.appendChild(A);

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
  if (unlocked || !isMp3()) return;
  if (A.dataset.kind) { unlocked = true; return; }              /* already playing a real song */
  unlocked = true;
  try { A.src = SILENT; const p = A.play(); if (p && p.then) p.then(() => { if (!A.dataset.kind) A.pause(); }).catch(() => { unlocked = false; }); } catch (e) { unlocked = false; }
}
['touchend', 'pointerdown', 'click', 'keydown'].forEach(t => addEventListener(t, unlock, { passive: true, capture: true }));

/* ---------------------------------------------------------------- finding the MP3 for a song */
const matches = new Map();                                      /* track id -> {url,title,artist} or false (not in the catalog) */
const enc = encodeURIComponent;
function clean(s) { return String(s || '').replace(/\s*[\(\[].*?[\)\]]/g, '').replace(/\s*(?:ft\.?|feat\.?|featuring)\s.*$/i, '').trim(); }

/* the catalog: loaded once from catalog.json (artists -> songs with their MP3 address) */
const NOISE = new Set(['official', 'video', 'audio', 'lyrics', 'lyric', 'hd', 'new', 'music', 'ugandan', 'ft', 'feat', 'featuring', 'x', 'with', 'and', 'the', 'by', 'of', 'a', 'mp3', 'full', 'song', 'out', 'now']);
const toks = s => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().split(' ').filter(w => w && !NOISE.has(w));
let catalog = null, catalogLoading = null;
function loadCatalog() {
  if (catalog) return Promise.resolve(catalog);
  return catalogLoading || (catalogLoading = fetch('catalog.json').then(r => { if (!r.ok) throw 0; return r.json(); }).then(d => {
    catalog = [];
    d.forEach(a => { const at = toks(a.n); a.t.forEach(x => catalog.push({ title: x[0], url: x[1], artist: a.n, at, tt: toks(x[0]).filter(w => !at.includes(w)) })); });
    return catalog;
  }).catch(() => { catalogLoading = null; return null; }));
}
/* best catalog song for a title and artist, or null. Both words must line up: the artist, and most of the title. */
function findInCatalog(song, art, ytTitle) {
  const qa = toks(art), full = new Set(toks(song + ' ' + art + ' ' + (ytTitle || '')));
  const qs = toks(song).filter(w => !qa.includes(w));
  if (!qs.length) return null;
  let best = null, bs = 0;
  for (const c of catalog) {
    const artistOk = c.at.length && c.at.every(w => full.has(w));            /* the catalog artist's name appears in the YouTube title / channel */
    if (!artistOk) continue;
    const inter = qs.filter(w => c.tt.includes(w)).length;
    const extra = c.tt.filter(w => !full.has(w)).length;                      /* words in the catalog title that the YouTube song does not have */
    const score = inter / (qs.length + extra);
    if (score > bs) { bs = score; best = c; }
  }
  return bs >= 0.6 ? best : null;
}

async function lookup(t) {
  if (matches.has(t.id)) return matches.get(t.id);
  const c = await loadCatalog();
  if (!c) return undefined;                                     /* the catalog could not be loaded: do not remember anything */
  const n = names(t);
  const hit = findInCatalog(clean(n.song || t.title), clean(n.art || t.ch || ''), t.title);
  const m = hit ? { url: hit.url, title: hit.title, artist: hit.artist } : false;
  matches.set(t.id, m);
  return m;
}
/* what to play for a track once its match is known */
function plan(t, m) {
  if (m) return { kind: 'catalog', url: m.url };
  if (fallbackOn()) return { kind: 'yt', url: `${SERVER}/stream/${t.id}` };
  return null;
}

/* look up the next two songs while the current one plays, so the next one can start instantly (even with the screen locked) */
let warming = false;
async function warm() {
  if (warming || !queue.length) return;
  warming = true;
  try {
    for (let k = 1; k <= 2; k++) {
      const n = queue[(idx + k) % queue.length];
      if (n && !matches.has(n.id)) await lookup(n);
    }
  } finally { warming = false; }
}

/* ---------------------------------------------------------------- playing */
let tok = 0, fails = 0, dragging = false;

function begin(at) {                                            /* replaces hardStart while MP3 mode is on */
  running = false; paused = false; fading = false; fd = null; pre = null;
  try { P.forEach(p => { try { p.stopVideo(); } catch (e) {} }); } catch (e) {}
  document.body.classList.add('mp3on');
  fails = 0;
  if (A.paused || !A.dataset.kind) { try { A.src = SILENT; A.play().catch(() => {}); } catch (e) {} }   /* keep the tap's permission while we look the song up */
  A.dataset.kind = '';
  bindSession();
  load(idx, at || 0);
}

function load(i, at) {
  if (!queue.length) return;
  const n = queue.length;
  idx = ((i % n) + n) % n;
  const t = queue[idx], my = ++tok;
  try { onTrack(); } catch (e) {}
  render();
  const go = m => {
    if (my !== tok || !isMp3()) return;
    const p = m === undefined ? null : plan(t, m);
    if (m === undefined) { try { A.pause(); } catch (e) {} say('Could not load the music catalog. Check your connection.', [], 5000); return fail(my); }
    if (!p) { try { A.pause(); } catch (e) {} say('Skipped: not in the music catalog', [], 2500); return fail(my); }
    A.dataset.kind = p.kind;
    A.src = p.url;
    if (at > 1) A.addEventListener('loadedmetadata', () => { try { A.currentTime = at; } catch (e) {} }, { once: true });
    const pr = A.play();
    if (pr && pr.catch) pr.catch(err => { if (err && err.name === 'NotAllowedError') { paused = true; syncIcons(); say('Tap play to start.', [], 3000); } });
    if (p.kind === 'yt' && !at) say('Not in the music catalog. Playing the YouTube audio instead.', [], 2800);
    warm();
    if (radioOn && queue.length - idx <= 4 && !extending) { try { extendRadio(); } catch (e) {} }
  };
  if (matches.has(t.id)) go(matches.get(t.id));                 /* already known: start right now, in the same tick */
  else lookup(t).then(go);
}
function fail(my) {                                             /* this song could not be played: try the next, give up after 3 in a row */
  if (my !== tok) return;
  if (++fails <= 3) setTimeout(() => { if (my === tok && isMp3()) load(idx + 1, 0); }, 400);
  else { say('Several songs in a row failed. Check your server and try again.', [], 6000); try { A.pause(); } catch (e) {} syncIcons(); }
}
const next = () => { if (queue.length) load(idx + 1, 0); };
const prev = () => { if (!queue.length) return; if ((A.currentTime || 0) > 5) A.currentTime = 0; else load(idx - 1, 0); };

/* ---------------------------------------------------------------- audio events */
const bar = (f, c, d) => {
  $('prog').style.width = $('fprog').style.width = f * 100 + '%';
  $('knob').style.left = f * 100 + '%';
  $('tc').textContent = fmt(c); $('td').textContent = fmt(d);
  $('ftime').textContent = fmt(c) + ' / ' + fmt(d);
};
let lastPos = 0;
function paint() {
  if (!isMp3() || dragging || !A.dataset.kind) return;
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
  if (!isMp3()) return;
  const stopped = A.paused || !A.dataset.kind;
  $('pp').innerHTML = $('fpp').innerHTML = stopped ? ICON.play : ICON.pause;
  document.body.classList.toggle('still', stopped);
  if ('mediaSession' in navigator) { try { navigator.mediaSession.playbackState = stopped ? 'paused' : 'playing'; } catch (e) {} }
}
A.addEventListener('timeupdate', paint);
A.addEventListener('durationchange', paint);
A.addEventListener('playing', () => { if (!isMp3() || !A.dataset.kind) return; fails = 0; paused = false; syncIcons(); });
A.addEventListener('pause', () => { if (!isMp3() || A.ended || !A.dataset.kind) return; paused = true; syncIcons(); });
A.addEventListener('ended', () => { if (isMp3() && A.dataset.kind) next(); });
A.addEventListener('error', () => {
  if (!isMp3() || !A.dataset.kind) return;
  const t = queue[idx], kind = A.dataset.kind, at = A.currentTime || 0;
  if (kind === 'catalog' && t && fallbackOn()) {                /* the catalog file did not play: the same song from YouTube audio */
    matches.set(t.id, false);
    say('The catalog file did not play. Trying YouTube audio.', [], 3000);
    return load(idx, at);
  }
  say('This song could not be played. Skipping.', [], 2500);
  fail(tok);
});

/* ---------------------------------------------------------------- lock screen / notification controls */
function bindSession() {
  if (!('mediaSession' in navigator)) return;
  const set = (a, f) => { try { navigator.mediaSession.setActionHandler(a, f); } catch (e) {} };
  set('play', () => { A.play().catch(() => {}); });
  set('pause', () => A.pause());
  set('nexttrack', next);
  set('previoustrack', prev);
  set('seekto', d => { if (d && d.seekTime != null) { if (d.fastSeek && A.fastSeek) A.fastSeek(d.seekTime); else A.currentTime = d.seekTime; } });
  set('seekforward', d => { A.currentTime = Math.min(A.duration || 1e9, A.currentTime + ((d && d.seekOffset) || 10)); });
  set('seekbackward', d => { A.currentTime = Math.max(0, A.currentTime - ((d && d.seekOffset) || 10)); });
}
function unbindSession() {
  if (!('mediaSession' in navigator)) return;
  ['seekto', 'seekforward', 'seekbackward'].forEach(a => { try { navigator.mediaSession.setActionHandler(a, null); } catch (e) {} });
}

/* ---------------------------------------------------------------- plug into the existing player */
const wrap = (name, fn) => { const o = window[name]; window[name] = function () { return isMp3() ? fn.apply(this, arguments) : (o ? o.apply(this, arguments) : undefined); }; };

wrap('hardStart', at => begin(at));
wrap('togglePause', () => {
  if (!queue.length) return showHome();
  if (!A.dataset.kind) return begin(0);                         /* a queue is loaded (e.g. restored) but nothing started yet */
  if (A.paused) A.play().catch(() => {}); else A.pause();
});
wrap('goSong', dir => { if (dir < 0) prev(); else next(); });
wrap('prevSong', prev);
wrap('mixNow', (f, dir) => { if (dir < 0) prev(); else next(); });
wrap('mixTo', i => load(i, 0));
{
  const o = window.onTrack;
  window.onTrack = function () { const r = o.apply(this, arguments); if (isMp3()) bindSession(); return r; };   /* onTrack resets the lock screen buttons; put ours back */
}
{
  const o = window.render;
  window.render = function () { const r = o.apply(this, arguments); syncIcons(); return r; };
}
{
  const o = window.saveQ;                                       /* remember the real position, not the (idle) YouTube player's */
  window.saveQ = function () {
    const r = o.apply(this, arguments);
    if (isMp3() && A.dataset.kind) { try { const q = JSON.parse(localStorage.getItem('adjQ') || 'null'); if (q) { q.t = Math.floor(A.currentTime || 0); localStorage.setItem('adjQ', JSON.stringify(q)); } } catch (e) {} }
    return r;
  };
}

/* the buttons were wired to the original functions: point them at whatever is current */
$('pp').onclick = $('fpp').onclick = () => window.togglePause();
$('prev').onclick = $('fprev').onclick = () => window.prevSong();
$('skip').onclick = $('fnext').onclick = () => window.goSong(1);
{
  const o = $('jump').onclick;
  $('jump').onclick = function (e) { if (isMp3()) { A.currentTime = Math.min(A.duration || 1e9, (A.currentTime || 0) + 10); } else if (o) o.call(this, e); };
}
/* progress bars */
['pbar', 'fbar'].forEach(id => {
  const el = $(id), o = { d: el.onpointerdown, m: el.onpointermove, u: el.onpointerup, c: el.onpointercancel };
  const frac = e => { const r = el.getBoundingClientRect(); return Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)); };
  const show = e => { const f = frac(e), d = isFinite(A.duration) ? A.duration : 0; bar(f, f * d, d); };
  el.onpointerdown = function (e) { if (!isMp3()) return o.d && o.d.call(this, e); if (!A.dataset.kind || !A.duration) return; dragging = true; try { el.setPointerCapture(e.pointerId); } catch (_) {} show(e); };
  el.onpointermove = function (e) { if (!isMp3()) return o.m && o.m.call(this, e); if (dragging) show(e); };
  el.onpointerup = function (e) { if (!isMp3()) return o.u && o.u.call(this, e); if (!dragging) return; dragging = false; A.currentTime = frac(e) * A.duration; };
  el.onpointercancel = function (e) { if (!isMp3()) return o.c && o.c.call(this, e); dragging = false; };
});
/* arrow keys seek 10 seconds */
addEventListener('keydown', e => {
  if (!isMp3() || /INPUT|SELECT|TEXTAREA/.test(e.target.tagName) || e.ctrlKey || e.metaKey || e.altKey || document.body.classList.contains('manual-open')) return;
  if (e.key === 'ArrowRight') A.currentTime = Math.min(A.duration || 1e9, A.currentTime + 10);
  else if (e.key === 'ArrowLeft') A.currentTime = Math.max(0, A.currentTime - 10);
});

/* downloads: in MP3 mode save the catalog's own MP3 file (before the old buttons see the click) */
function saveBlob(blob, name) {
  const href = URL.createObjectURL(blob), a = document.createElement('a');
  a.href = href; a.download = name + '.mp3'; a.style.display = 'none'; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(href), 60000);
}
async function saveCatalogFile(m, name) {
  try { const r = await fetch(m.url); if (!r.ok) throw 0; return saveBlob(await r.blob(), name); } catch (e) {}                     /* straight from the music host */
  try { const r = await fetch(`${SERVER}/music/download?url=${enc(m.url)}&name=${enc(name)}`); if (!r.ok) throw 0; return saveBlob(await r.blob(), name); } catch (e) {}   /* through your server */
  window.open(m.url, '_blank', 'noopener');                                                                                       /* last resort */
}
function download(t) {
  if (!t) return say('Nothing to download', [], 2000);
  say('Looking for the MP3…', [], 2500);
  lookup(t).then(m => {
    if (m) {
      const n = names(t);
      saveCatalogFile(m, ((n.art ? n.art + ' - ' : '') + (n.song || t.title)).replace(/[\\/:*?"<>|]+/g, ' ').trim());
      say('Downloading the MP3 from the music catalog', [], 3500);
    } else if (m === false) {
      say('This song is not in the music catalog.', window.downloadTrack ? [['Get it from YouTube', () => window.downloadTrack(t)]] : [], 7000);
    } else say('Could not load the music catalog.', [], 4000);
  });
}
addEventListener('click', e => {
  if (!isMp3() || !e.target.closest) return;
  const b = e.target.closest('button[data-dl], #bDl, .dl-btn');
  if (!b) return;
  e.stopImmediatePropagation(); e.preventDefault();
  download(b.dataset.dl != null ? queue[+b.dataset.dl] : queue[idx]);
}, true);

/* ---------------------------------------------------------------- switching */
function setMode(m) {
  const was = mode;
  mode = m; store.set(K.mode, m);
  document.body.classList.toggle('mp3on', m === 'mp3');
  paintButton();
  if (m === was) return;
  if (m === 'mp3') {
    let pos = 0, had = !!queue[idx] && running;
    try { if (running) pos = (fd && fd.phase === 'fade') ? yPos(fd.inn) : yPos(active); } catch (e) {}
    try { P[0].pauseVideo(); P[1].pauseVideo(); } catch (e) {}
    if (had) begin(pos);
  } else {
    const pos = A.currentTime || 0, had = !!A.dataset.kind && !!queue[idx];
    tok++;
    try { A.pause(); A.removeAttribute('src'); A.dataset.kind = ''; A.load(); } catch (e) {}
    unbindSession();
    if (had) window.hardStart(pos);                             /* now goes to the YouTube player again, at the same spot */
  }
}

/* ---------------------------------------------------------------- the choice screen and the Source button */
const pick = document.createElement('div');
pick.id = 'srcPick';
pick.hidden = true;
pick.innerHTML =
  '<div class="sp-card glass" role="dialog" aria-modal="true" aria-labelledby="spT">' +
    '<h2 id="spT">Where should the music come from?</h2>' +
    '<button class="sp-opt" data-m="mp3"><b>MP3 · Music catalog</b><span>Real MP3 files. No ads. The lock screen player and its buttons work. Songs play one after another, without DJ mixing.</span></button>' +
    '<button class="sp-opt" data-m="yt"><b>YouTube Music</b><span>Video, Auto DJ mixing and crossfades. YouTube may show ads and can pause when the phone locks.</span></button>' +
    '<label><input type="checkbox" id="spFb"> If a song is not in the catalog, play its YouTube audio instead</label>' +
    '<label><input type="checkbox" id="spAsk"> Ask me every time I open the app</label>' +
    '<small>You can change this any time with the Source button at the bottom.</small>' +
  '</div>';
document.body.appendChild(pick);

function openPick() {
  $('spFb').checked = fallbackOn();
  $('spAsk').checked = store.get(K.ask) === '1';
  pick.querySelectorAll('.sp-opt').forEach(b => b.classList.toggle('on', b.dataset.m === mode));
  pick.hidden = false;
}
pick.addEventListener('click', e => {
  const b = e.target.closest('.sp-opt');
  if (b) { store.set(K.fb, $('spFb').checked ? '1' : '0'); store.set(K.ask, $('spAsk').checked ? '1' : '0'); pick.hidden = true; setMode(b.dataset.m); unlock(); }
  else if (e.target === pick && mode) pick.hidden = true;      /* tapping outside closes it, but only once a choice exists */
});
addEventListener('keydown', e => { if (e.key === 'Escape' && !pick.hidden && mode) pick.hidden = true; });

const src = document.createElement('button');
src.className = 'ib'; src.id = 'bSrc';
src.title = 'Music source: MP3 (music catalog) or YouTube Music';
src.onclick = openPick;
{ const tools = $('tools'), dj = $('bDJ'); if (tools) tools.insertBefore(src, dj || null); }
function paintButton() { src.textContent = isMp3() ? 'MP3' : 'YT'; src.classList.toggle('on', isMp3()); }

/* start up */
paintButton();
document.body.classList.toggle('mp3on', isMp3());
if (!mode || store.get(K.ask) === '1') openPick();

window.musicSource = { get: () => mode, set: setMode, audio: A, server: SERVER, matches };   /* handy in the browser console */
})();
