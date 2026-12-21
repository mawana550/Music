/* videomode.js: Audio mode and Video mode for songs that are in the catalog.
 *   Audio mode : a catalog song plays from its MP3 (catalog.js), as before.
 *   Video mode : the same song plays from YouTube, and if the queued copy is only an audio / lyric / Topic upload,
 *                the song's official music video is searched for and played instead (same position, no restart).
 *   Switching the Video / Audio button while a song plays swaps the sound source on the spot.
 * Load AFTER catalog.js. Uses the app's own yt(), names(), OFFV / OFFA, queue, P, active, vidOn. */
(() => {
'use strict';
const KEY = 'adjOfficialVid3';                                    /* v2: the old list may hold concerts / challenges found by the old, loose search */
let cache = {};                                                   /* audio id -> official video id ('' = none found) */
try { cache = JSON.parse(localStorage.getItem(KEY) || '{}') || {}; } catch (e) {}
const save = () => { try { const k = Object.keys(cache); if (k.length > 500) k.slice(0, 100).forEach(x => delete cache[x]); localStorage.setItem(KEY, JSON.stringify(cache)); } catch (e) {} };
window.vidAlias = window.vidAlias || {};
Object.keys(cache).forEach(k => { if (cache[k]) window.vidAlias[k] = cache[k]; });

const AUDIOISH = /official audio|\(audio\)|audio only|\|\s*audio|\baudio\b|lyrics?|lyric video|visuali[sz]er|slowed|sped up|\bmp3\b/i;
const looksAudio = t => !!t && (/ - Topic$/i.test(t.ch || '') || AUDIOISH.test(t.title || '')) && !/official (music )?video|music video/i.test(t.title || '');
/* A queued copy that is NOT clearly a real music video is searched for a better one: many uploads are just a wallpaper / cover picture with sound,
   even when the title does not say "audio". Only a VEVO channel or a title that says official video / music video is trusted as it is. */
const isVideoTitle = t => !!t && (/vevo$/i.test(t.ch || '') || /official\s*(music\s*)?(video|mv|m\/v)|music video|\(official\)\s*video/i.test(t.title || ''));
const wantsVideo = t => !!t && !isVideoTitle(t);
const toks = s => String(s || '').toLowerCase().replace(/[\(\[].*?[\)\]]/g, ' ').replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length > 1 && !/^(official|video|audio|lyrics?|music|hd|new|the|and|ft|feat|by)$/.test(w));

const pend = new Map();
let failUntil = 0;                                              /* after a failed search (quota, no key, offline) wait a minute before trying again */
const vidMode = () => typeof vidOn !== 'undefined' && vidOn;
/* the queued song that still needs its official video looked up (or null): used by catalog.js to hold a load for a moment */
function need(id) {
  if (Date.now() < failUntil || !id || (id in cache) || (window.vidAlias && window.vidAlias[id])) return null;
  const t = (typeof queue !== 'undefined' ? queue : []).find(x => x && x.id === id);
  return t && wantsVideo(t) ? t : null;
}
/* Finding the official video. STRICT: only a video that vidguard.js trusts (VEVO, the artist's own channel, a label channel, or an "Official Video"
   title on a channel that carries the artist's name) AND whose length fits the song is ever used. Concerts, challenges, dance covers, TikToks, covers
   and fan uploads are never accepted. If nothing passes, the answer is "none" (cached): the app stays on the audio + poster and does not keep hunting. */
const G = window.vidGuard;
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
/* never wanted, even when the title matches the song: concerts, live shows, dance / challenge / meme clips, shorts, covers, reactions, mixes */
const NOPE = /#shorts|\bshorts?\b|\bdance\b|dancing|dancers?|choreo(graphy)?|\bchallenge\b|\bmemes?\b|\btrend(ing)?\b|tik ?tok|\bviral\b|compilation|\blive (at|in|from|on|performance|show|concert|session)\b|\bconcert\b|\bfestival\b|\breaction\b|\breacts? to\b|\bcover(ed)?\b|karaoke|instrumental|nightcore|slowed|sped up|\b(1|one) hour\b|\bnon ?stop\b|\bjukebox\b|\bmix\b|behind the scenes|\bmaking of\b|\bteaser\b|\bsnippet\b|\bpreview\b|\bstatus\b/i;
async function pick(t) {
  let n = { song: t.title, art: t.ch || '' };
  try { n = names(t); } catch (e) {}
  const want = toks(n.song), who = toks(n.art), artist = n.art || (t.ch || '').replace(/ - Topic$/i, '');
  let audioSec = 0; try { audioSec = (typeof durs !== 'undefined' && durs[t.id]) || 0; } catch (e) {}
  const seen = new Set();
  /* Any real video of THIS song counts: the official one is preferred, but a song that has no "official video" still gets its main video */
  for (const suffix of [' official video', ' music video']) {
    const j = await withTimeout(yt('search?part=snippet&type=video&videoEmbeddable=true&maxResults=15&q=' + encodeURIComponent((artist + ' ' + n.song + suffix).trim())), 8000);
    const c = [];
    (j.items || []).forEach(i => {
      const id = i.id && i.id.videoId, title = dec((i.snippet && i.snippet.title) || ''), ch = dec((i.snippet && i.snippet.channelTitle) || ''), desc = dec((i.snippet && i.snippet.description) || '');
      if (!id || id === t.id || seen.has(id)) return;
      seen.add(id);
      if (/ - topic$/i.test(ch)) return;                                                              /* art tracks have no picture */
      if (AUDIOISH.test(title) && !/official (music )?video|music video/i.test(title)) return;         /* an audio / lyric upload is not a video */
      if (NOPE.test(title) && !NOPE.test(t.title || '')) return;                                       /* concert, dance, meme, short ... */
      const item = { id, title, ch, desc, seed: t.title };
      let bad = false; try { bad = G.bad(title, t.title); } catch (e) {}
      if (bad) return;
      const tt = toks(title + ' ' + ch), hit = want.length ? want.filter(w => tt.includes(w)).length / want.length : 0;
      if (hit < .6) return;                                                                           /* must be THIS song */
      const artistIn = !who.length || who.some(w => w.length > 2 && tt.includes(w));
      if (!artistIn) return;                                                                           /* ... by THIS artist */
      let tr = 0; try { tr = G.trust(item, artist); } catch (e) {}
      const off = /official\s*(music\s*)?(video|mv|m\/v)|music video/i.test(title) ? .5 : 0;
      c.push({ id, sc: hit * 2 + tr + off });
    });
    if (!c.length) continue;
    c.sort((a, b) => b.sc - a.sc);
    const top = c.slice(0, 4);
    let ds = {};                                                                                      /* one cheap call: how long are they? (concerts and mixes are long, shorts are short) */
    try {
      const d = await withTimeout(yt('videos?part=contentDetails&id=' + top.map(x => x.id).join(',')), 4000);
      (d.items || []).forEach(v => { ds[v.id] = typeof isoSec === 'function' ? isoSec(v.contentDetails && v.contentDetails.duration) : 0; });
    } catch (e) {}
    for (const x of top) {
      const s = ds[x.id];
      if (s > 0 && (s < 75 || s > 600)) continue;
      if (s > 0 && audioSec > 0 && (s < audioSec - 40 || s > audioSec + 90)) continue;
      return x.id;
    }
  }
  return '';
}
function official(t) {                                            /* -> Promise<video id to watch> (the song's own id when it already is a video or none is found) */
  if (!t || !t.id) return Promise.resolve('');
  if (!wantsVideo(t)) return Promise.resolve(t.id);
  if (t.id in cache) return Promise.resolve(cache[t.id] || t.id);
  if (Date.now() < failUntil) return Promise.resolve(t.id);
  if (pend.has(t.id)) return pend.get(t.id);
  const p = pick(t).then(best => {
    cache[t.id] = best || ''; save();                              /* '' = looked, found nothing trustworthy: never look again for this song */
    if (best) window.vidAlias[t.id] = best;
    return best || t.id;
  }).catch(() => { failUntil = Date.now() + 60000; return t.id; }).then(v => { pend.delete(t.id); return v; });
  pend.set(t.id, p);
  return p;
}

/* BACKGROUND PREFETCH: in video mode, look up the official videos of the current song and the next few BEFORE they are needed,
   so when a song starts it already goes straight to its video (no audio first, then a switch). Results are cached on the phone. */
const AHEAD = 6;
let pfBusy = false;
async function prefetch() {
  if (pfBusy || !vidMode()) return;
  pfBusy = true;
  try {
    for (let k = 0; k <= AHEAD; k++) {
      if (!vidMode() || !queue.length || Date.now() < failUntil) break;
      const t = queue[(idx + k) % queue.length];
      if (t && t.id && wantsVideo(t) && !(t.id in cache)) await official(t);
    }
  } finally { pfBusy = false; }
}
setInterval(prefetch, 2000);                                    /* also catches songs added or reordered in the queue */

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
    if (!video && !p.__cat) need = false;                        /* going to audio while the video already plays: keep playing, no reload */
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
/* video mode, but this song has no official video: show the poster (cover + glow), not a random picture */
setInterval(() => {
  try {
    const b = document.getElementById('box'); if (!b) return;
    const t = typeof queue !== 'undefined' ? queue[idx] : null;
    const none = vidMode() && !!t && looksAudio(t) && cache[t.id] === '';
    b.classList.toggle('nov', none);
  } catch (e) {}
}, 600);
window.officialVideo = { find: official, need, cache, reconcile, prefetch };
})();
