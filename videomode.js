/* videomode.js: Audio mode and Video mode for songs that are in the catalog.
 *   Audio mode : a catalog song plays from its MP3 (catalog.js), as before.
 *   Video mode : the same song plays from YouTube, and if the queued copy is only an audio / lyric / Topic upload,
 *                the song's official music video is searched for and played instead (same position, no restart).
 *   Switching the Video / Audio button while a song plays swaps the sound source on the spot.
 * Load AFTER catalog.js. Uses the app's own yt(), names(), OFFV / OFFA, queue, P, active, vidOn. */
(() => {
'use strict';
const KEY = 'adjOfficialVid';
let cache = {};                                                   /* audio id -> official video id ('' = none found) */
try { cache = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
const save = () => { try { const k = Object.keys(cache); if (k.length > 500) k.slice(0, 100).forEach(x => delete cache[x]); localStorage.setItem(KEY, JSON.stringify(cache)); } catch (e) {} };
window.vidAlias = window.vidAlias || {};
Object.keys(cache).forEach(k => { if (cache[k]) window.vidAlias[k] = cache[k]; });

const AUDIOISH = /official audio|\(audio\)|audio only|\|\s*audio|\baudio\b|lyrics?|lyric video|visuali[sz]er|slowed|sped up|\bmp3\b/i;
const looksAudio = t => !!t && (/ - Topic$/i.test(t.ch || '') || AUDIOISH.test(t.title || '')) && !/official (music )?video|music video/i.test(t.title || '');
const toks = s => String(s || '').toLowerCase().replace(/[\(\[].*?[\)\]]/g, ' ').replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length > 1 && !/^(official|video|audio|lyrics?|music|hd|new|the|and|ft|feat|by)$/.test(w));

const pend = new Map();
let failUntil = 0;                                              /* after a failed search (quota, no key, offline) wait a minute before trying again */
const vidMode = () => typeof vidOn !== 'undefined' && vidOn;
/* the queued song that still needs its official video looked up (or null): used by catalog.js to hold a load for a moment */
function need(id) {
  if (Date.now() < failUntil || !id || (id in cache) || (window.vidAlias && window.vidAlias[id])) return null;
  const t = (typeof queue !== 'undefined' ? queue : []).find(x => x && x.id === id);
  return t && looksAudio(t) ? t : null;
}
function official(t) {                                            /* -> Promise<video id to watch> (the song's own id when it already is a video or none is found) */
  if (!t || !t.id) return Promise.resolve('');
  if (!looksAudio(t)) return Promise.resolve(t.id);
  if (t.id in cache) return Promise.resolve(cache[t.id] || t.id);
  if (Date.now() < failUntil) return Promise.resolve(t.id);
  if (pend.has(t.id)) return pend.get(t.id);
  const p = (async () => {
    let n = { song: t.title, art: t.ch || '' };
    try { n = names(t); } catch (e) {}
    const want = toks(n.song), who = toks(n.art);
    const j = await yt('search?part=snippet&type=video&videoCategoryId=10&videoEmbeddable=true&maxResults=10&q=' + encodeURIComponent((n.art + ' ' + n.song + ' official video').trim()));
    let best = null, bs = 0;
    (j.items || []).forEach(i => {
      const id = i.id && i.id.videoId, title = (i.snippet && i.snippet.title) || '', ch = (i.snippet && i.snippet.channelTitle) || '';
      if (!id || id === t.id || / - Topic$/i.test(ch) || AUDIOISH.test(title) || /\b(live|reaction|cover|karaoke|remix|dance challenge)\b/i.test(title) && !/\b(live|remix|cover)\b/i.test(t.title)) return;
      const tt = toks(title + ' ' + ch), hit = want.length ? want.filter(w => tt.includes(w)).length / want.length : 0, ah = who.length ? who.filter(w => tt.includes(w)).length / who.length : 1;
      const sc = hit * 2 + ah + (/official (music )?video|music video|\(official\)/i.test(title) ? .6 : 0);
      if (hit >= .6 && sc > bs) { bs = sc; best = id; }
    });
    cache[t.id] = best || ''; save();
    if (best) window.vidAlias[t.id] = best;
    return best || t.id;
  })().catch(() => { failUntil = Date.now() + 60000; return t.id; }).then(v => { pend.delete(t.id); return v; });
  pend.set(t.id, p);
  return p;
}

/* BACKGROUND PREFETCH: in video mode, look up the official videos of the current song and the next few BEFORE they are needed,
   so when a song starts it already goes straight to its video (no audio first, then a switch). Results are cached on the phone. */
const AHEAD = 4;
let pfBusy = false;
async function prefetch() {
  if (pfBusy || !vidMode()) return;
  pfBusy = true;
  try {
    for (let k = 0; k <= AHEAD; k++) {
      if (!vidMode() || !queue.length || Date.now() < failUntil) break;
      const t = queue[(idx + k) % queue.length];
      if (t && t.id && looksAudio(t) && !(t.id in cache)) await official(t);
    }
  } finally { pfBusy = false; }
}
setInterval(prefetch, 4000);                                    /* also catches songs added or reordered in the queue */

/* put the current song's deck on the right source for the current mode */
let busyT = 0;
async function reconcile() {
  try {
    const t = queue[idx]; if (!t || !running) return;
    const my = ++busyT;
    if (typeof vidOn !== 'undefined' && vidOn) await official(t);
    else if (window.catalogPlayer) await window.catalogPlayer.lookup(t);
    if (my !== busyT || queue[idx] !== t) return;
    if (fading || fd) return setTimeout(reconcile, 1500);        /* not in the middle of a mix */
    const p = P[active]; if (!p) return;
    const video = typeof vidOn !== 'undefined' && vidOn, m = window.catalogPlayer && window.catalogPlayer.matches.get(t.id);
    let vd = null; try { vd = p.getVideoData && p.getVideoData(); } catch (e) {}
    const now = (vd && vd.video_id) || '';
    let need;                                                     /* does this deck play the wrong thing for this mode? */
    if (video) need = p.__cat || (window.vidAlias[t.id] && now && now !== window.vidAlias[t.id]);
    else need = (!p.__cat && m && m.url && !window.catalogPlayer.bad.has(t.id)) || (!p.__cat && window.vidAlias[t.id] && now === window.vidAlias[t.id]);
    if (!need) return;
    let pos = 0; try { pos = p.getCurrentTime() || 0; } catch (e) {}
    const wasPaused = paused;
    p.loadVideoById({ videoId: t.id, startSeconds: pos });        /* catalog.js picks YouTube (official video) or the MP3 for the current mode */
    if (wasPaused) setTimeout(() => { try { p.pauseVideo(); } catch (e) {} }, 500);
    try { say(video ? 'Video mode: playing the video' : 'Audio mode: playing the audio', [], 2200); } catch (e) {}
  } catch (e) {}
}

/* the Video / Audio button (and full screen, which switches video on) */
{
  const o = window.setVideo;
  if (typeof o === 'function') window.setVideo = function (on) { const r = o.apply(this, arguments); setTimeout(reconcile, 60); if (on) setTimeout(prefetch, 100); return r; };
}
/* a new song: in video mode find its official video before it starts, and look ahead one song */
{
  const o = window.onTrack;
  window.onTrack = function () {
    const r = o.apply(this, arguments);
    try {
      if (typeof vidOn !== 'undefined' && vidOn) {
        const t = queue[idx], nx = queue[(idx + 1) % Math.max(1, queue.length)];
        official(t).then(() => reconcile());
        prefetch();                                                /* the next few songs, in the background, right now */
      }
    } catch (e) {}
    return r;
  };
}
window.officialVideo = { find: official, need, cache, reconcile, prefetch };
})();
