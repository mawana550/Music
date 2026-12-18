/* discover.js: Discover / Live & Catalog shelves.
 *
 *   One-click discovery on top of the existing player. Nothing in app.js, decks.js, catalog.js ... is changed or replaced.
 *
 *   WHAT IT ADDS
 *   - Laptop / TV : a glowing "Discover" disc in the empty spot left of the album carousel. Click it and a pop-out window opens.
 *   - Phone       : swipe DOWN on the player and Discover pops out as a full-screen sheet with an X. (Swipe up is still the Up next list.)
 *   - Shelves     : Live Now, Top 10, Top 50, Top Hits, 2010s, Hip-Hop, Amapiano, Playlists, Moods & genres (+ "Jump back in" from your history).
 *   - Filter chips: All, Live Now, Top 10 ... one tap shows just that shelf as a big grid.
 *
 *   HOW IT PLUGS IN (all existing globals from app.js, used as they are)
 *   - yt(path)          your YouTube Data API helper (multi-key rotation, quota detection). Discover never talks to Google any other way.
 *   - queue / idx / hardStart() / playNext() / addEnd()   clicking a song replaces the queue with the shelf (starting at that song) and calls hardStart(),
 *                       exactly like "play this playlist". The Auto DJ then mixes through the shelf. "Next" / "+" use your own playNext / addEnd.
 *   - render() / onTrack()   wrapped (the same way catalog.js wraps hardStart) only to highlight the playing card and update the mini player.
 *   - catalog.js        needs nothing: a Discover song that is in your music catalog plays from the catalog file and gets the Download button, as any song does.
 *
 *   QUOTA SAFETY
 *   - Everything is cached in localStorage ("adjDisc:*"): Live 2 min (cheap videos.list check that drops ended streams, 1 unit) and a full live search
 *     only every 8 min or on manual refresh (100 units); charts 1 h; search shelves 6 h; playlists 12 h. Expired data is shown instantly, then refreshed.
 *   - Shelves load only when they scroll into view. A daily call budget (3500 units, Discover only) pauses automatic lookups. A 403 / quota error stops
 *     calls for 20 min. With no key, or when the quota is gone, saved picks and your own history are shown with a "Try again" button.
 *
 *   Load AFTER app.js and catalog.js. Styles: discover.css.
 */
(() => {
'use strict';
if (typeof yt !== 'function' || typeof hardStart !== 'function' || typeof LS === 'undefined' || !document.getElementById('flow')) {
  try { console.warn('Discover: the player was not found, so Discover was skipped.'); } catch (e) {}
  return;
}

/* ================================================================ settings */
const NS = 'adjDisc:', MIN = 6e4, HR = 36e5;
const TTL = { live: 2 * MIN, liveFull: 8 * MIN, chart: HR, search: 6 * HR, plists: 12 * HR };
const NEW_MS = 30 * MIN, DAY_BUDGET = 3500, DOWN_MS = 20 * MIN, COOL = 6000, KEEP = 60, ROW_MAX = 14, LIST_MAX = 20;

const $q = (s, r) => (r || document).querySelector(s);
const $$ = (s, r) => [...(r || document).querySelectorAll(s)];
const now = () => Date.now();
const rnd = a => a[Math.random() * a.length | 0];
const cnt = n => n >= 1e6 ? (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M' : n >= 1e3 ? (n / 1e3).toFixed(n >= 1e4 ? 0 : 1).replace(/\.0$/, '') + 'K' : String(n);
const agoTxt = ms => { const m = Math.max(0, ms / MIN | 0); return m < 1 ? 'just now' : m < 60 ? m + 'm ago' : (m / 60 | 0) + 'h ago'; };
const pref = (k, d) => LS.get(NS + 'p:' + k, d);
const setPref = (k, v) => LS.set(NS + 'p:' + k, v);

/* ---- cache: { t, v } under adjDisc:<key>. Keys starting "x:" (mood / playlist details) are pruned oldest-first when storage is tight. */
function lsGet(k) { try { const o = JSON.parse(localStorage.getItem(NS + k)); return o && typeof o === 'object' && o.t ? o : null; } catch (e) { return null; } }
function prune(n) {
  try {
    const ks = [];
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith(NS + 'x:')) { let t = 0; try { t = JSON.parse(localStorage.getItem(k)).t || 0; } catch (e) {} ks.push([k, t]); } }
    ks.sort((a, b) => a[1] - b[1]).slice(0, n).forEach(([k]) => localStorage.removeItem(k));
  } catch (e) {}
}
function lsSet(k, v) {
  const s = JSON.stringify({ t: now(), v });
  try { localStorage.setItem(NS + k, s); }
  catch (e) { prune(15); try { localStorage.setItem(NS + k, s); } catch (e2) { return false; } }
  if (k.startsWith('x:')) { try { let c = 0; for (let i = 0; i < localStorage.length; i++) if ((localStorage.key(i) || '').startsWith(NS + 'x:')) c++; if (c > KEEP) prune(c - KEEP); } catch (e) {} }
  return true;
}

/* ================================================================ API layer (all calls go through the existing yt()) */
const day = () => { try { return ptDay(); } catch (e) { return new Date().toISOString().slice(0, 10); } };
const spent = () => { const b = pref('budget', null); return b && b.d === day() ? b.u : 0; };
const addSpent = n => setPref('budget', { d: day(), u: spent() + n });
const mkErr = (kind, msg) => { const e = new Error(msg); e.kind = kind; return e; };
const DOWN_RX = /used up|rejected|quota|Paste a YouTube API key|API key|forbidden|accessNotConfigured|403|exceeded/i;

async function ycall(path, force) {
  if (!keyPool().length) throw mkErr('nokey', 'No YouTube API key');
  const dn = pref('down', null);
  if (!force && dn && now() - dn.t < DOWN_MS) throw mkErr('down', dn.m || 'YouTube API unavailable');
  if (!force && spent() >= DAY_BUDGET) throw mkErr('budget', 'Daily Discover budget reached');
  try {
    const j = await yt(path);
    addSpent(/^search/.test(path) ? 100 : 1);
    if (dn) setPref('down', null);
    return j;
  } catch (e) {
    const m = (e && e.message) || '';
    if (DOWN_RX.test(m)) { setPref('down', { t: now(), m }); e.kind = 'down'; }
    else e.kind = e.kind || (/fetch|network|load failed/i.test(m) ? 'net' : 'api');
    throw e;
  }
}

const tr = (id, s) => ({ id, title: dec(s.title || ''), ch: dec(s.channelTitle || ''), chId: s.channelId || '' });
const VC = {};                                         /* YouTube id -> view count (shown as "2.1M views") */
const JUNK_OLD = /\b(trailer|teaser|reaction|interview|podcast|behind the scenes|full album|compilation)\b/i;
const JUNK = window.vidGuard ? window.vidGuard.merge(JUNK_OLD) : JUNK_OLD;

async function withDur(list, force) {                 /* 45 s .. 7 min (or your own max): same spirit as the radio's filters */
  const need = [...new Set(list.map(t => t.id).filter(id => durs[id] == null))];
  for (let i = 0; i < need.length; i += 50) {
    try { const j = await ycall('videos?part=contentDetails,statistics&id=' + need.slice(i, i + 50).join(','), force); (j.items || []).forEach(v => { durs[v.id] = isoSec(v.contentDetails && v.contentDetails.duration); if (v.statistics && v.statistics.viewCount) VC[v.id] = +v.statistics.viewCount; }); }
    catch (e) { break; }
  }
  const hi = Math.max(MAXSEC, 420);
  return list.filter(t => durs[t.id] == null || (durs[t.id] >= 45 && durs[t.id] <= hi)).map(t => { if (VC[t.id] != null) t.vc = VC[t.id]; return t; });
}
function tidy(list) {                                  /* no duplicates, no near-identical titles, at most 2 per artist */
  const seen = new Set(), nt = new Set(), per = {}, out = [];
  for (const t of list) {
    if (!t || !t.id || seen.has(t.id)) continue; seen.add(t.id);
    const k = (t.title || '').toLowerCase().replace(/[\(\[].*?[\)\]]/g, '').replace(/[^a-z0-9]+/g, ' ').trim();
    if (k) { if (nt.has(k)) continue; nt.add(k); }
    const a = artistKey(t); per[a] = (per[a] || 0) + 1; if (per[a] > 2) continue;
    out.push(t);
  }
  return out;
}
async function dsearch(q, o = {}) {                    /* search.list -> music videos only, short enough, cleaned */
  let p = 'search?part=snippet&type=video&videoCategoryId=10&videoEmbeddable=true&maxResults=50&order=' + (o.order || 'relevance') + '&q=' + encodeURIComponent(q);
  if (o.after) p += '&publishedAfter=' + encodeURIComponent(o.after);
  if (o.before) p += '&publishedBefore=' + encodeURIComponent(o.before);
  if (o.region) p += '&regionCode=' + encodeURIComponent(o.region);
  const j = await ycall(p, o.force);
  let all = (j.items || []).filter(i => i.id && i.id.videoId).map(i => tr(i.id.videoId, i.snippet)).filter(t => !BAD.test(t.title) && !JUNK.test(t.title));
  all = await withDur(all, o.force);
  return tidy(all).slice(0, o.n || 30);
}

/* ---- Live Now: search.list eventType=live (100 units) + videos.list to confirm it is still live (1 unit) */
const LIVE_MODES = [
  { label: 'Most watched', q: '', order: 'viewCount' },
  { label: '24/7 radio', q: '24/7 music radio', order: 'viewCount' },
  { label: 'Concerts & sessions', q: 'live concert music', order: 'relevance' },
  { label: 'Afrobeats & Amapiano', q: 'afrobeats amapiano live', order: 'relevance' },
  { label: 'Hip-hop & beats', q: 'hip hop beats live radio', order: 'viewCount' },
  { label: 'Lo-fi & chill', q: 'lofi chill radio', order: 'viewCount' },
  { label: 'Gospel & worship', q: 'gospel worship live', order: 'relevance' }
];
async function liveInfo(ids, force) {                  /* keeps only streams that are live RIGHT NOW (ended ones have actualEndTime / stop being "live") */
  const out = [];
  for (let i = 0; i < ids.length; i += 50) {
    const j = await ycall('videos?part=snippet,liveStreamingDetails,status&id=' + ids.slice(i, i + 50).join(','), force);
    (j.items || []).forEach(v => {
      const s = v.snippet || {}, d = v.liveStreamingDetails || {};
      if (s.liveBroadcastContent !== 'live' || d.actualEndTime) return;
      if (v.status && v.status.embeddable === false) return;
      out.push({ ...tr(v.id, s), live: 1, v: +d.concurrentViewers || 0 });
    });
  }
  return out;
}
async function fetchLive(prev, force) {
  const old = (prev && prev.items) || [];
  let items = null, mi = prev && prev.mi != null ? prev.mi : -1, sAt = (prev && prev.sAt) || 0, label = (prev && prev.label) || '';
  if (!force && old.length && now() - sAt <= TTL.liveFull) {          /* cheap refresh: drop ended streams, update viewer counts */
    items = await liveInfo(old.map(t => t.id), false);
    if (items.length < 4) items = null;
  }
  if (!items) {
    mi = mi < 0 ? 0 : (mi + 1 + (Math.random() * 2 | 0)) % LIVE_MODES.length;   /* a different angle each time, so the shelf feels alive */
    const m = LIVE_MODES[mi];
    const j = await ycall('search?part=snippet&type=video&eventType=live&videoCategoryId=10&videoEmbeddable=true&maxResults=40&order=' + m.order + (m.q ? '&q=' + encodeURIComponent(m.q) : ''), force);
    const ids = (j.items || []).map(i => i.id && i.id.videoId).filter(Boolean);
    items = ids.length ? await liveInfo(ids, force) : [];
    sAt = now(); label = m.label;
  }
  items.sort((a, b) => b.v - a.v);
  const first = pref('liveFirst', null), base = first != null, t0 = now(), nf = {};   /* NEW = first seen within the last 30 min (not on the very first load) */
  items.forEach(it => { const f = first && first[it.id]; it.fs = f != null ? f : (base ? t0 : 0); nf[it.id] = it.fs; });
  setPref('liveFirst', nf);
  return { items: items.slice(0, 30), mi, sAt, label };
}

/* ---- charts: videos.list chart=mostPopular (1 unit for 50 songs) */
const TZ = { 'Africa/Kampala': 'UG', 'Africa/Lagos': 'NG', 'Africa/Nairobi': 'KE', 'Africa/Johannesburg': 'ZA', 'Africa/Accra': 'GH', 'Africa/Dar_es_Salaam': 'TZ', 'Europe/London': 'GB', 'America/Jamaica': 'JM', 'Asia/Kolkata': 'IN', 'America/Sao_Paulo': 'BR', 'Australia/Sydney': 'AU', 'America/Toronto': 'CA', 'Africa/Kigali': 'RW', 'Africa/Lusaka': 'ZM', 'Africa/Harare': 'ZW', 'Africa/Cairo': 'EG', 'Africa/Casablanca': 'MA', 'Africa/Addis_Ababa': 'ET', 'Africa/Kinshasa': 'CD', 'Africa/Abidjan': 'CI', 'Africa/Dakar': 'SN', 'Africa/Luanda': 'AO', 'Africa/Maputo': 'MZ', 'Africa/Windhoek': 'NA', 'Africa/Gaborone': 'BW', 'Africa/Blantyre': 'MW', 'Africa/Juba': 'SS', 'Africa/Mogadishu': 'SO', 'Africa/Douala': 'CM', 'Europe/Dublin': 'IE', 'Europe/Paris': 'FR', 'Europe/Berlin': 'DE', 'Europe/Madrid': 'ES', 'Europe/Rome': 'IT', 'Europe/Amsterdam': 'NL', 'America/Mexico_City': 'MX', 'Asia/Seoul': 'KR', 'Asia/Tokyo': 'JP', 'Asia/Dubai': 'AE', 'Asia/Manila': 'PH', 'Asia/Jakarta': 'ID', 'Asia/Karachi': 'PK' };
const REGIONS = ['US', 'GB', 'NG', 'ZA', 'KE', 'UG', 'GH', 'TZ', 'IN', 'BR', 'CA', 'AU', 'JM', 'FR', 'DE', 'ES', 'MX', 'KR', 'JP'];
/* your real country: found from your connection (no permission prompt), remembered for 12 h, refreshed in the background */
function geoRegion() { const g = pref('geo', null); return g && /^[A-Z]{2}$/.test(g.c) ? g.c : ''; }
async function detectRegion() {
  const g = pref('geo', null);
  if (g && now() - g.t < 12 * HR) return g.c;
  const tryUrl = async (u, pick) => { const ctl = new AbortController(), to = setTimeout(() => ctl.abort(), 4500); try { const r = await fetch(u, { signal: ctl.signal, cache: 'no-store' }); if (!r.ok) return ''; return String(await pick(r)).trim().toUpperCase(); } catch (e) { return ''; } finally { clearTimeout(to); } };
  let c = await tryUrl('https://api.country.is/', async r => (await r.json()).country);
  if (!/^[A-Z]{2}$/.test(c)) c = await tryUrl('https://ipapi.co/country/', r => r.text());
  if (/^[A-Z]{2}$/.test(c)) { setPref('geo', { c, t: now() }); return c; }
  return '';
}
function homeRegion() { const gr = geoRegion(); if (gr) return gr; let z = ''; try { z = Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) {} if (TZ[z]) return TZ[z]; const m = /-([A-Z]{2})\b/.exec(navigator.language || ''); return m ? m[1] : 'US'; }
let DN = null; try { DN = new Intl.DisplayNames(['en'], { type: 'region' }); } catch (e) {}
const regionName = c => { try { return (DN && DN.of(c)) || c; } catch (e) { return c; } };
async function fetchChart(region, force) {
  let last = null;
  for (const r of region === 'US' ? ['US'] : [region, 'LOCAL', 'US']) {
    if (r === 'LOCAL') {                                        /* YouTube has no music chart for this country: the most watched recent music videos there (regionCode search) */
      try {
        const items = await dsearch(regionName(region) + ' music hits ' + Y, { order: 'viewCount', after: ago(90), region, n: 50, force });
        if (items.length >= 5) return { items, region, asked: region, via: 'search' };
      } catch (e) { if (/^(down|nokey|budget|net)$/.test(e.kind)) throw e; last = e; }
      continue;
    }
    try {
      const j = await ycall('videos?part=snippet,contentDetails,statistics&chart=mostPopular&videoCategoryId=10&maxResults=50&regionCode=' + r, force);
      const hi = Math.max(MAXSEC, 480);
      const items = tidy((j.items || []).map(v => { durs[v.id] = isoSec(v.contentDetails && v.contentDetails.duration); const o = tr(v.id, v.snippet); if (v.statistics && v.statistics.viewCount) o.vc = +v.statistics.viewCount; return o; })
        .filter(t => !JUNK.test(t.title) && (durs[t.id] >= 45 && durs[t.id] <= hi)));
      if (items.length >= 5) return { items, region: r, asked: region };
    } catch (e) { if (/^(down|nokey|budget|net)$/.test(e.kind)) throw e; last = e; }
  }
  throw last || mkErr('api', 'No chart');
}

/* ---- search shelves: a different query / sort / time window each refresh */
const iso = d => d.toISOString().replace(/\.\d+Z$/, 'Z');
const ago = days => iso(new Date(now() - days * 864e5));
const Y = new Date().getFullYear();
const dec10 = () => { const y = 2010 + (Math.random() * 10 | 0); return { label: 'Hits of ' + y, q: y + ' hits songs', order: 'viewCount', after: y + '-01-01T00:00:00Z', before: y + '-12-31T23:59:59Z' }; };
const D10 = { after: '2010-01-01T00:00:00Z', before: '2019-12-31T23:59:59Z' };
const HITS = [
  () => ({ label: 'Biggest right now', q: 'top hits ' + Y, order: 'viewCount', after: ago(120) }),
  () => ({ label: 'New and hot', q: 'new songs ' + Y + ' official video', order: 'viewCount', after: ago(45) }),
  () => ({ label: 'This year’s hits', q: 'best songs of ' + Y, order: 'viewCount', after: ago(300) }),
  () => ({ label: 'Heavy rotation', q: 'hit songs', order: 'relevance', after: ago(180) })
];
const HITS10 = [
  () => ({ label: 'The decade’s biggest', q: 'best songs of the 2010s', order: 'viewCount', ...D10 }),
  () => ({ label: '2010s anthems', q: '2010s hits official video', order: 'viewCount', ...D10 }), dec10, dec10, dec10
];
const HIPHOP = [
  () => ({ label: 'Hip-hop hits', q: 'hip hop hits', order: 'viewCount', after: ago(365) }),
  () => ({ label: 'Fresh rap', q: 'new rap songs', order: 'viewCount', after: ago(60) }),
  () => ({ label: 'Trap bangers', q: 'trap hits', order: 'viewCount', after: ago(400) }),
  () => ({ label: 'Hip-hop classics', q: 'classic hip hop hits', order: 'viewCount' }),
  () => ({ label: 'Drill & UK rap', q: 'uk drill rap hits', order: 'viewCount', after: ago(365) })
];
const AMAPIANO = [
  () => ({ label: 'Amapiano hits', q: 'amapiano hits', order: 'viewCount' }),
  () => ({ label: 'New amapiano', q: 'new amapiano songs ' + Y, order: 'viewCount', after: ago(120) }),
  () => ({ label: 'Log drum vibes', q: 'amapiano log drum', order: 'relevance' }),
  () => ({ label: 'Vocal amapiano', q: 'amapiano vocal official audio', order: 'viewCount', after: ago(365) }),
  () => ({ label: 'Private school', q: 'private school amapiano', order: 'relevance' })
];
async function fetchVariant(list, prev, force) {
  const n = list.length; let vi = prev && prev.vi != null ? prev.vi : -1, out = null, spec = null;
  for (let k = 0; k < 2 && !(out && out.length >= 8); k++) {
    vi = vi < 0 ? (Math.random() * n | 0) : (vi + 1 + (Math.random() * (n - 1) | 0)) % n;
    spec = list[vi]();
    out = await dsearch(spec.q, { order: spec.order, after: spec.after, before: spec.before, force });
  }
  return { items: out || [], vi, label: spec ? spec.label : '' };
}

/* ---- playlists: search.list type=playlist, opened with playlistItems.list */
const PL_Q = ['top hits playlist', 'afrobeats hits playlist', 'amapiano playlist', 'hip hop playlist', '2010s throwback playlist', 'chill vibes playlist', 'workout music playlist', 'gospel worship playlist', 'party mix playlist'];
async function fetchPlaylists(prev, force) {
  const n = PL_Q.length; let qi = prev && prev.qi != null ? prev.qi : -1;
  qi = qi < 0 ? 0 : (qi + 1 + (Math.random() * (n - 1) | 0)) % n;
  const j = await ycall('search?part=snippet&type=playlist&maxResults=24&q=' + encodeURIComponent(PL_Q[qi]), force);
  const items = (j.items || []).filter(i => i.id && i.id.playlistId).map(i => {
    const s = i.snippet || {}, th = s.thumbnails || {};
    return { pl: i.id.playlistId, title: dec(s.title || ''), ch: dec(s.channelTitle || ''), img: (th.medium || th.high || th.default || {}).url || '' };
  });
  return { items, qi, label: PL_Q[qi].replace(/ playlist$/, '') };
}
async function fetchPlItems(id, force) {
  let out = [], tok = '';
  for (let k = 0; k < 2; k++) {
    const j = await ycall('playlistItems?part=snippet&maxResults=50&playlistId=' + encodeURIComponent(id) + (tok ? '&pageToken=' + tok : ''), force);
    (j.items || []).forEach(i => { const s = i.snippet; if (s && s.resourceId && s.resourceId.videoId && !/^(Private|Deleted) video$/i.test(s.title)) out.push({ id: s.resourceId.videoId, title: dec(s.title || ''), ch: dec(s.videoOwnerChannelTitle || s.channelTitle || '').replace(/ - Topic$/, ''), chId: '' }); });
    tok = j.nextPageToken; if (!tok) break;
  }
  return tidy(await withDur(out, force));
}

/* ---- moods & genres (search.list on demand, cached 6 h) */
const MOODS = [
  ['chill', 'Chill', 205, ['chill songs', 'chill vibes songs', 'relaxing pop songs', 'chill r&b']], ['workout', 'Workout', 8, ['workout music hits', 'gym motivation songs', 'running songs']],
  ['party', 'Party', 322, ['party hits', 'club bangers', 'dance party songs']], ['focus', 'Focus', 165, ['focus music songs', 'study lofi songs', 'deep focus beats']],
  ['romance', 'Romance', 342, ['love songs', 'romantic songs', 'r&b love songs']], ['night', 'Late night', 262, ['late night drive songs', 'late night vibes r&b', 'midnight chill songs']],
  ['road', 'Road trip', 28, ['road trip songs', 'driving songs']], ['throw', 'Throwback', 46, ['throwback hits', '2000s hits', '90s hits', 'old school hits']],
  ['good', 'Feel good', 52, ['feel good songs', 'happy songs', 'good vibes songs']], ['sad', 'Sad songs', 222, ['sad songs', 'heartbreak songs']]
];
const GENRE_C = [
  ['afro', 'Afrobeats', 135, ['afrobeats hits', 'new afrobeats songs', 'afro pop hits']], ['gospel', 'Gospel', 48, ['gospel songs', 'worship songs', 'praise and worship']],
  ['rnb', 'R&B', 288, ['r&b hits', 'new r&b songs']], ['dance', 'Dancehall', 98, ['dancehall hits', 'new dancehall songs']], ['reggae', 'Reggae', 120, ['reggae hits', 'reggae classics']],
  ['pop', 'Pop', 332, ['pop hits', 'new pop songs']], ['house', 'House', 188, ['house music hits', 'deep house songs']], ['lofi', 'Lo-fi', 252, ['lofi songs', 'lofi hip hop songs']],
  ['latin', 'Latin', 14, ['latin hits', 'reggaeton hits']], ['rock', 'Rock', 2, ['rock hits', 'classic rock songs']], ['kpop', 'K-pop', 312, ['k-pop hits', 'kpop songs']]
];
const MOOD = {}; MOODS.forEach(m => MOOD[m[0]] = { id: m[0], l: m[1], h: m[2], q: m[3], g: 0 }); GENRE_C.forEach(m => MOOD[m[0]] = { id: m[0], l: m[1], h: m[2], q: m[3], g: 1 });

async function loadMood(m, force) {
  const key = 'x:mood:' + m.id, c = lsGet(key);
  if (c && !force && now() - c.t < TTL.search) return { items: c.v.items, src: 'cache', t: c.t, label: m.q[c.v.vi || 0] };
  try {
    const n = m.q.length; let vi = c && c.v.vi != null ? (c.v.vi + 1) % n : 0;
    let items = await dsearch(m.q[vi], { force });
    if (items.length < 8 && n > 1) { vi = (vi + 1) % n; items = tidy(items.concat(await dsearch(m.q[vi], { force }))); }
    lsSet(key, { items, vi });
    return { items, src: 'api', t: now(), label: m.q[vi] };
  } catch (e) {
    if (c) return { items: c.v.items, src: 'stale', t: c.t, err: e.kind, label: m.q[c.v.vi || 0] };
    return { items: [], src: 'fallback', t: now(), err: e.kind || 'api' };
  }
}
async function loadPl(p, force) {
  const key = 'x:pl:' + p.pl, c = lsGet(key);
  if (c && !force && now() - c.t < TTL.plists) return { items: c.v.items, src: 'cache', t: c.t };
  try { const items = await fetchPlItems(p.pl, force); lsSet(key, { items }); return { items, src: 'api', t: now() }; }
  catch (e) { if (c) return { items: c.v.items, src: 'stale', t: c.t, err: e.kind }; return { items: [], src: 'fallback', t: now(), err: e.kind || 'api' }; }
}

/* ---- saved picks, used only when there is no key / no quota / no cache. (Famous official videos; any that cannot play are skipped by the player's own error handling.) */
const FB = {
  hits: [['dQw4w9WgXcQ', 'Rick Astley - Never Gonna Give You Up', 'Rick Astley'], ['JGwWNGJdvx8', 'Ed Sheeran - Shape of You', 'Ed Sheeran'], ['4NRXx6U8ABQ', 'The Weeknd - Blinding Lights', 'The Weeknd'],
    ['kJQP7kiw5Fk', 'Luis Fonsi - Despacito ft. Daddy Yankee', 'Luis Fonsi'], ['RgKAFK5djSk', 'Wiz Khalifa - See You Again ft. Charlie Puth', 'Wiz Khalifa'], ['OPf0YbXqDm0', 'Mark Ronson - Uptown Funk ft. Bruno Mars', 'Mark Ronson'],
    ['YQHsXMglC9A', 'Adele - Hello', 'Adele'], ['7wtfhZwyrcc', 'Imagine Dragons - Believer', 'Imagine Dragons'], ['2Vv-BfVoq4g', 'Ed Sheeran - Perfect', 'Ed Sheeran'], ['nfWlot6h_JM', 'Taylor Swift - Shake It Off', 'Taylor Swift'],
    ['CevxZvSJLk8', 'Katy Perry - Roar', 'Katy Perry'], ['60ItHLz5WEA', 'Alan Walker - Faded', 'Alan Walker'], ['hT_nvWreIhg', 'OneRepublic - Counting Stars', 'OneRepublic'], ['fRh_vgS2dFE', 'Justin Bieber - Sorry', 'Justin Bieber']],
  y2010s: [['rYEDa3JcQqw', 'Adele - Rolling in the Deep', 'Adele'], ['ZbZSe6N_BXs', 'Pharrell Williams - Happy', 'Pharrell Williams'], ['8UVNT4wvIGY', 'Gotye - Somebody That I Used to Know', 'Gotye'],
    ['fWNaR-rxAic', 'Carly Rae Jepsen - Call Me Maybe', 'Carly Rae Jepsen'], ['QK8mJJJvaes', 'Macklemore & Ryan Lewis - Thrift Shop', 'Macklemore'], ['QGJuMBdaqIw', 'Katy Perry - Firework', 'Katy Perry'],
    ['5NV6Rdv1a3I', 'Daft Punk - Get Lucky', 'Daft Punk'], ['nlcIKh6sBtc', 'Lorde - Royals', 'Lorde'], ['9bZkp7q19f0', 'PSY - Gangnam Style', 'officialpsy'], ['OPf0YbXqDm0', 'Mark Ronson - Uptown Funk ft. Bruno Mars', 'Mark Ronson'],
    ['RgKAFK5djSk', 'Wiz Khalifa - See You Again ft. Charlie Puth', 'Wiz Khalifa'], ['nfWlot6h_JM', 'Taylor Swift - Shake It Off', 'Taylor Swift']],
  hiphop: [['xpVfcZ0ZcFM', 'Drake - God’s Plan', 'Drake'], ['uxpDa-c-4Mc', 'Drake - Hotline Bling', 'Drake'], ['tvTRZJ-4EyI', 'Kendrick Lamar - HUMBLE.', 'Kendrick Lamar'], ['_Yhyp-_hX2s', 'Eminem - Lose Yourself', 'Eminem'],
    ['YVkUvmDQ3HY', 'Eminem - Without Me', 'Eminem'], ['QK8mJJJvaes', 'Macklemore & Ryan Lewis - Thrift Shop', 'Macklemore'], ['RgKAFK5djSk', 'Wiz Khalifa - See You Again ft. Charlie Puth', 'Wiz Khalifa']]
};
const fbItems = pool => (FB[pool] || []).map(([id, title, ch]) => ({ id, title, ch, fb: 1 }));

/* ================================================================ shelves */
const mine = () => {                                    /* "Jump back in": recently played + My Playlist (your own data, no API) */
  const rc = LS.get('adjRecent', []), ml = (typeof myList !== 'undefined' ? myList : []), seen = new Set(), out = [];
  [...rc, ...ml.slice().reverse()].forEach(t => { if (t && t.id && !seen.has(t.id)) { seen.add(t.id); out.push({ id: t.id, title: t.title, ch: t.ch || '' }); } });
  return out.slice(0, 20);
};
const S = { open: false, phone: false, filter: 'all', view: null, data: {}, pend: {}, lastRef: 0, stay: !!pref('stay', false), region: pref('regionPick', null) || homeRegion() };
const chartSub = m => m.via === 'search' ? 'Popular in ' + regionName(m.region) + ' right now' : 'Trending in ' + regionName(m.region || S.region) + (m.asked && m.region && m.asked !== m.region ? ' (no chart for ' + regionName(m.asked) + ')' : '');
const SH = {
  live: { label: 'Live Now', key: () => 'live', ttl: TTL.live, fetch: fetchLive, sub: m => (m.label ? m.label + ' · ' : '') + 'updates as streams start and end', kind: 'live' },
  mine: { label: 'Jump back in', local: mine, sub: () => 'Recently played and your playlist' },
  top10: { label: 'Top 10', key: () => 'chart:' + S.region, ttl: TTL.chart, fetch: () => fetchChart(S.region), take: v => v.items.slice(0, 10), fb: 'hits', sub: chartSub, ranked: 1, chart: 1 },
  moods: { label: 'Moods & genres', static: 1, sub: () => 'Tap a card to browse, or ▶ to play right away' },
  top50: { label: 'Top 50', key: () => 'chart:' + S.region, ttl: TTL.chart, fetch: () => fetchChart(S.region), take: v => v.items.slice(0, 50), fb: 'hits', sub: chartSub, chart: 1 },
  hits: { label: 'Top Hits', key: () => 'hits', ttl: TTL.search, fetch: (p, f) => fetchVariant(HITS, p, f), fb: 'hits', sub: m => m.label || '', mix: 1 },
  y2010s: { label: '2010s', key: () => 'y2010s', ttl: TTL.search, fetch: (p, f) => fetchVariant(HITS10, p, f), fb: 'y2010s', sub: m => m.label || '', mix: 1 },
  hiphop: { label: 'Hip-Hop', key: () => 'hiphop', ttl: TTL.search, fetch: (p, f) => fetchVariant(HIPHOP, p, f), fb: 'hiphop', sub: m => m.label || '', mix: 1 },
  amapiano: { label: 'Amapiano', key: () => 'amapiano', ttl: TTL.search, fetch: (p, f) => fetchVariant(AMAPIANO, p, f), sub: m => m.label || '', mix: 1 },
  plists: { label: 'Playlists', key: () => 'plists', ttl: TTL.plists, fetch: fetchPlaylists, sub: m => m.label ? 'Picked for: ' + m.label : '', kind: 'pl', mix: 1 }
};
const ORDER = ['live', 'mine', 'top10', 'moods', 'top50', 'hits', 'y2010s', 'hiphop', 'amapiano', 'plists'];
const CHIPS = [['all', 'All'], ['live', 'Live Now'], ['top10', 'Top 10'], ['top50', 'Top 50'], ['hits', 'Top Hits'], ['y2010s', '2010s'], ['hiphop', 'Hip-Hop'], ['amapiano', 'Amapiano'], ['moods', 'Moods & genres'], ['plists', 'Playlists']];

const pack = (id, v, t, src, err) => ({ items: (SH[id].take ? SH[id].take(v) : v.items) || [], v, t, src, err });
const inflight = new Map();
function loadRaw(id, force) {
  const def = SH[id], key = def.key(), k = key + (force ? '!' : '');
  if (inflight.has(k)) return inflight.get(k);
  const c = lsGet(key);
  const p = (async () => {
    if (c && !force && now() - c.t < def.ttl) return { v: c.v, t: c.t, src: 'cache' };
    try {
      const v = await def.fetch(c && c.v, force);
      if (!v.items.length && c && c.v.items && c.v.items.length && id !== 'live') return { v: c.v, t: c.t, src: 'stale' };
      lsSet(key, v);
      return { v, t: now(), src: 'api' };
    } catch (e) {
      const kind = e.kind || 'api';
      if (c) return { v: c.v, t: c.t, src: 'stale', err: kind };
      return { v: { items: fbItems(def.fb), fb: 1 }, t: now(), src: 'fallback', err: kind };
    }
  })().finally(() => inflight.delete(k));
  inflight.set(k, p);
  return p;
}
async function ensure(id, force) {
  const def = SH[id]; if (!def) return;
  if (def.static) return paintShelf(id);
  if (def.local) { S.data[id] = { items: def.local(), t: now(), src: 'local', v: {} }; return paintShelf(id); }
  if (S.pend[id] && !force) return S.pend[id];
  const d = S.data[id];
  if (!force && d && d.src !== 'fallback' && !d.err && now() - d.t < def.ttl) return paintShelf(id);
  if (!d) { const c = lsGet(def.key()); if (c) S.data[id] = pack(id, c.v, c.t, now() - c.t < def.ttl ? 'cache' : 'stale'); }   /* show what we have at once, refresh behind it */
  paintShelf(id);
  const p = (async () => {
    const before = sigOf(id), r = await loadRaw(id, force);
    S.data[id] = pack(id, r.v, r.t, r.src, r.err);
    if (id !== 'live' || force || sigOf(id) !== before) paintShelf(id);      /* the live shelf is only redrawn when something changed (no flicker) */
    afterLoad();
  })().finally(() => { delete S.pend[id]; });
  S.pend[id] = p;
  return p;
}
const sigOf = id => { const d = S.data[id]; return d ? d.items.map(t => t.id + (t.fs > 0 && now() - t.fs < NEW_MS ? 'n' : '') + (t.v || '')).join(',') + '|' + d.src : ''; };

/* ================================================================ playing (the existing player does all the work) */
const clean = t => ({ id: t.id, title: t.title, ch: t.ch || '', chId: t.chId || '' });
function playList(list, i, label) {
  list = (list || []).filter(t => t && t.id);
  if (!list.length) return toast('Nothing to play here yet');
  i = Math.max(0, Math.min(i | 0, list.length - 1));
  list.forEach(t => { if (t.live) learned[t.id] = 0; });             /* a live stream starts at the live edge, never "8 s from the beginning" */
  queue = list.map(clean); idx = i; radioOn = false; pre = null;
  hardStart();
  try { busy(label ? 'Discover: ' + label : 'Discover'); } catch (e) {}
  if (S.open && !S.phone && !S.stay) closePanel();     /* on a phone the pop-out stays (mini player below); tap the X to go back to the player */
  if (list[i].live && window.__streamEngine) toast('Live streams play with the YouTube player.', [['Switch now', () => { const b = document.getElementById('bEng'); if (b) b.click(); }]], 9000);
}
function queueItem(t, next) {
  t = clean(t);
  if (next) { playNext(t); } else { addEnd(t); }
  toast(next ? 'Plays next: ' + (names(t).song || t.title) : 'Added to the queue');
}
const itemsFor = sh => { const d = S.data[sh]; return d ? d.items : []; };

/* ================================================================ UI */
const PLAY = ICON.play;
const I = {
  ref: ic('<path d="M20 11a8 8 0 10-2.3 5.7M20 4v7h-7"/>', 1), globe: ic('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3.2 3 14.8 0 18M12 3c-3 3.2-3 14.8 0 18"/>', 1),
  compass: ic('<circle cx="12" cy="12" r="9"/><path d="M15.8 8.2l-2.1 5.5-5.5 2.1 2.1-5.5z" fill="currentColor"/>', 1), plus: ic('<path d="M12 5v14M5 12h14"/>', 1),
  up: ic('<path d="M12 19V6M6 11l6-6 6 6"/>', 1), r: ic('<path d="M9 6l6 6-6 6"/>', 1), l: ic('<path d="M15 6l-6 6 6 6"/>', 1), down: ic('<path d="M6 9l6 6 6-6"/>', 1),
  shuf: ic('<path d="M4 7h3.5c5 0 4 10 9 10H20M4 17h3.5c1.6 0 2.7-.9 3.5-2M13 8.5C13.8 7.6 14.9 7 16.5 7H20M17 4l3 3-3 3M17 14l3 3-3 3"/>', 1)
};
const ROOT = document.createElement('div'); ROOT.className = 'dsc-root';
ROOT.innerHTML = `
<header class="dsc-head">
  <div class="dsc-ttl"><h2>Discover</h2><p id="dscSub">Live now, charts and moods</p></div>
  <div class="dsc-hr">
    <span class="dsc-age" id="dscAge"></span>
    <button class="dsc-ib" id="dscRef" data-act="refresh" data-nav title="Refresh the shelves" aria-label="Refresh">${I.ref}</button>
    <label class="dsc-stay" title="Keep this window open after you pick a song"><input type="checkbox" id="dscStay"><span>Stay open</span></label>
    <button class="dsc-ib dsc-x" data-act="close" data-nav aria-label="Close Discover">${ICON.x}</button>
  </div>
</header>
<nav class="dsc-chips" id="dscChips" aria-label="Filters"></nav>
<div class="dsc-note" id="dscNote" hidden></div>
<div class="dsc-body" id="dscBody"></div>
<div class="dsc-toast" id="dscToast" role="status"></div>
<footer class="dsc-now" id="dscNow" hidden>
  <div class="dsc-nowl" data-act="toplayer" title="Back to the player"><img id="dscNowImg" alt=""><div><b id="dscNowT">Nothing playing</b><small id="dscNowA"></small></div></div>
  <div class="dsc-nowc"><button class="dsc-ib" data-act="nprev" aria-label="Previous">${ICON.prev}</button><button class="dsc-ib dsc-pp" data-act="npp" aria-label="Play or pause" id="dscPP">${ICON.pause}</button><button class="dsc-ib" data-act="nnext" aria-label="Next">${ICON.next}</button></div>
  <button class="dsc-up" data-act="toplayer">${I.up}<span>Player</span></button>
</footer>`;
const BODY = $q('#dscBody', ROOT), CHIPBAR = $q('#dscChips', ROOT);
CHIPBAR.innerHTML = CHIPS.map(([k, l]) => `<button class="dsc-chip${k === 'live' ? ' is-live' : ''}" data-act="chip" data-f="${k}" data-nav aria-pressed="false">${k === 'live' ? '<i></i>' : ''}${l}</button>`).join('');
$q('#dscStay', ROOT).checked = S.stay;

/* ---- desktop: pop-out window + launcher disc.   phone: a page under the player. */
const BACK = document.createElement('div'); BACK.id = 'dscBack';
const PANEL = document.createElement('section'); PANEL.id = 'dscPanel'; PANEL.className = 'dsc-panel'; PANEL.setAttribute('role', 'dialog'); PANEL.setAttribute('aria-modal', 'true'); PANEL.setAttribute('aria-label', 'Discover');
PANEL.innerHTML = '<div class="dsc-ring"></div><div class="dsc-pin" id="dscPanelIn"></div>';
const ORB = document.createElement('button'); ORB.id = 'dscOrb'; ORB.type = 'button';
ORB.setAttribute('aria-label', 'Discover');
ORB.innerHTML = `<img class="dsc-ico" src="discover-icon.webp" alt="" width="256" height="256" draggable="false" decoding="async">
  <span class="o-live" hidden><i></i>LIVE <b></b></span>`;
document.body.append(BACK, PANEL);
$('flow').appendChild(ORB);
/* phone: the Discover icon sits in the top-left column, under the Settings gear (the laptop / TV spot beside the album carousel does not exist there) */
try{const TL=document.getElementById('vTopL');if(TL&&matchMedia('(max-width:900px),(pointer:coarse)').matches)TL.appendChild(ORB)}catch(e){}

let IO = null;
function makeIO() {
  if (IO) IO.disconnect();
  if (!('IntersectionObserver' in window)) { IO = null; return; }
  IO = new IntersectionObserver(es => es.forEach(en => { if (en.isIntersecting) { IO.unobserve(en.target); ensure(en.target.dataset.sh); } }),
    { root: BODY, rootMargin: '0px 0px 260px 0px' });
}
const mq = matchMedia('(max-width:900px)');
function place() {
  S.phone = mq.matches;
  if (ROOT.parentNode !== $q('#dscPanelIn', PANEL)) $q('#dscPanelIn', PANEL).appendChild(ROOT);
  document.body.classList.toggle('dsc-phone', S.phone);
  if (S.open) renderHome();
}
if (mq.addEventListener) mq.addEventListener('change', place); else mq.addListener(place);

function openPanel() {
  if (S.open) return;
  S.open = true;
  const r = ORB.getBoundingClientRect();
  const pw = Math.min(1320, innerWidth * .95), ph = Math.min(900, innerHeight * .9);
  PANEL.style.transformOrigin = (r.left + r.width / 2 - (innerWidth - pw) / 2) + 'px ' + (r.top + r.height / 2 - (innerHeight - ph) / 2) + 'px';
  PANEL.style.display = 'flex'; BACK.style.display = 'block';
  if (!S.view) renderHome(); else renderDetail();
  requestAnimationFrame(() => requestAnimationFrame(() => { PANEL.classList.add('open'); BACK.classList.add('open'); }));
  document.body.classList.add('dsc-open');
  syncNow(); updAge();
  setTimeout(() => { const f = $q('.dsc-chip.on', ROOT) || $q('[data-nav]', ROOT); if (f && S.open) f.focus({ preventScroll: true }); }, 380);
}
function closePanelUI(instant) {
  PANEL.classList.remove('open'); BACK.classList.remove('open'); document.body.classList.remove('dsc-open');
  const hide = () => { if (!S.open) { PANEL.style.display = 'none'; BACK.style.display = 'none'; } };
  if (instant) hide(); else setTimeout(hide, 360);
}
function closePanel() { if (!S.open) return; S.open = false; closePanelUI(); try { ORB.focus({ preventScroll: true }); } catch (e) {} }
const openDiscover = openPanel;
BACK.addEventListener('pointerdown', e => { if (e.target === BACK) closePanel(); });
ORB.addEventListener('click', openPanel);

/* ---- toast (the player's own toast sits under this window, so Discover has its own) */
let toastT;
function toast(msg, acts, ms) {
  const t = $q('#dscToast', ROOT); t.innerHTML = '';
  const s = document.createElement('span'); s.textContent = msg; t.appendChild(s);
  (acts || []).forEach(([l, f]) => { const b = document.createElement('button'); b.textContent = l; b.onclick = () => { f(); t.classList.remove('show'); }; t.appendChild(b); });
  t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), ms || 2600);
  if (!S.open) { try { say(msg, acts, ms || 2600); } catch (e) {} }
}

/* ---- cards */
const titleOf = t => { const n = names(t); return n.song || t.title; };
const artOf = t => { const n = names(t); return n.art || t.ch || ''; };
const PLAYB = '<span class="dsc-play" aria-hidden="true">' + PLAY + '</span><span class="dsc-eqb" aria-hidden="true"><i></i><i></i><i></i></span>';
const MINI = `<span class="dsc-mini"><button data-act="next" title="Play next" aria-label="Play next">${I.up}</button><button data-act="add" title="Add to queue" aria-label="Add to queue">${I.plus}</button></span>`;
const dots = '<svg viewBox="0 0 24 24"><circle cx="12" cy="5" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="12" cy="19" r="2"/></svg>';
const subOf = t => artOf(t) + (t.vc ? ' • ' + cnt(t.vc) + ' views' : '');
function songRow(t, i, sh, ranked, act) {            /* a single song: thumbnail, title, artist • views, and a ⋮ menu (like YouTube Music) */
  return `<div class="dsc-tr" role="button" tabindex="0" data-nav data-act="${act || 'play'}" data-sh="${sh || ''}" data-i="${i}" data-vid="${esc(t.id)}" aria-label="Play ${esc(titleOf(t))}">
    ${ranked ? `<span class="dsc-rk">${i + 1}</span>` : ''}<span class="dsc-th"><img src="${thumb(t.id)}" alt="" loading="lazy" decoding="async" draggable="false">${PLAYB}</span>
    <span class="dsc-tm"><b>${esc(titleOf(t))}</b><small>${esc(subOf(t))}</small></span>
    <button class="dsc-dots" data-act="menu" aria-label="More options for ${esc(titleOf(t))}">${dots}</button></div>`;
}
function listHTML(items, sh, ranked, ex) {            /* home: columns of 4 rows you swipe sideways; See all: one long list */
  if (ex) return `<div class="dsc-list grid">${items.map((t, i) => songRow(t, i, sh, ranked)).join('')}</div>`;
  let cols = '';
  for (let c = 0; c < items.length; c += 4) cols += `<div class="dsc-col">${items.slice(c, c + 4).map((t, k) => songRow(t, c + k, sh, ranked)).join('')}</div>`;
  return rowWrap(cols, false, 'cols');
}
let MENU = null;
function closeMenu() { if (MENU) { MENU.remove(); MENU = null; } }
function showMenu(btn) {
  const reopen = MENU && MENU._for === btn; closeMenu(); if (reopen) return;
  const row = btn.closest('[data-i]'), i = +row.dataset.i, sh = row.dataset.sh, lst = S.view ? (S.view.items || []) : itemsFor(sh), t = lst[i]; if (!t) return;
  const m = MENU = document.createElement('div'); m.id = 'dscMenu'; m._for = btn;
  m.innerHTML = '<button data-m="play">Play from here</button><button data-m="next">Play next</button><button data-m="add">Add to queue</button>';
  PANEL.appendChild(m);
  const pr = PANEL.getBoundingClientRect(), br = btn.getBoundingClientRect(), w = 190, h = 150;
  m.style.left = Math.max(8, Math.min(br.right - pr.left - w, pr.width - w - 8)) + 'px';
  m.style.top = (br.bottom - pr.top + h > pr.height - 8 ? br.top - pr.top - h - 4 : br.bottom - pr.top + 4) + 'px';
  m.onclick = e => { const k = e.target.dataset && e.target.dataset.m; if (!k) return; closeMenu(); if (k === 'play') playList(lst, i, S.view ? S.view.title : (SH[sh] && SH[sh].label)); else queueItem(t, k === 'next'); };
}
addEventListener('pointerdown', e => { if (MENU && !e.target.closest('#dscMenu') && !e.target.closest('.dsc-dots')) closeMenu(); }, true);

function liveCard(t, i, sh) {
  const isNew = t.fs > 0 && now() - t.fs < NEW_MS;
  return `<div class="dsc-card dsc-live" role="button" tabindex="0" data-nav data-act="play" data-sh="${sh}" data-i="${i}" data-vid="${esc(t.id)}" aria-label="Play live stream ${esc(t.title)}">
    <div class="dsc-lcov"><img src="https://i.ytimg.com/vi/${esc(t.id)}/mqdefault.jpg" alt="" loading="lazy" decoding="async" draggable="false">
      <span class="pill live"><i></i>LIVE</span>${isNew ? '<span class="pill new">NEW</span>' : ''}${t.v ? `<span class="pill view">${cnt(t.v)} watching</span>` : ''}${PLAYB}${MINI}</div>
    <div class="dsc-t">${esc(t.title)}</div><div class="dsc-a">${esc(t.ch)}</div></div>`;
}
function plCard(p, i) {
  return `<div class="dsc-card dsc-pl" role="button" tabindex="0" data-nav data-act="open" data-kind="pl" data-i="${i}" aria-label="Open playlist ${esc(p.title)}">
    <div class="dsc-stack"><i></i><i></i><div class="dsc-cov"><div class="cov">${p.img ? `<img src="${esc(p.img)}" alt="" loading="lazy" decoding="async" draggable="false">` : ''}</div><button class="dsc-play" data-act="playpl" data-i="${i}" aria-label="Play playlist">${PLAY}</button></div></div>
    <div class="dsc-t">${esc(p.title)}</div><div class="dsc-a">${esc(p.ch)}</div></div>`;
}
const moodCard = m => `<div class="dsc-card dsc-mood" role="button" tabindex="0" data-nav data-act="open" data-kind="mood" data-id="${m.id}" style="--mh:${m.h}" aria-label="Open ${esc(m.l)}"><span class="dsc-mo-l">${esc(m.l)}</span><button class="dsc-play" data-act="playmood" data-id="${m.id}" aria-label="Play ${esc(m.l)}">${PLAY}</button></div>`;
const skel = (n, live) => Array(n).fill(`<div class="dsc-card sk${live ? ' dsc-live' : ''}"><div class="${live ? 'dsc-lcov' : 'dsc-cov'}"></div><div class="dsc-t"></div><div class="dsc-a"></div></div>`).join('');
const rowWrap = (inner, ex, cls) => ex ? `<div class="dsc-row grid">${inner}</div>` : `<div class="dsc-rw"><button class="dsc-pad l" data-act="padl" tabindex="-1" aria-label="Scroll left">${I.l}</button><div class="dsc-row ${cls || ''}">${inner}</div><button class="dsc-pad r" data-act="padr" tabindex="-1" aria-label="Scroll right">${I.r}</button></div>`;
const GLOBE_B = () => `<button class="dsc-pill" data-act="region" data-nav title="Change country">${I.globe}<span>${esc(S.region)}</span></button>`;

function paintShelf(id) {
  const sec = $q(`.dsc-shelf[data-sh="${id}"]`, ROOT); if (!sec) return;
  const def = SH[id], d = S.data[id], ex = S.filter === id;
  let sub = '', acts = '', html = '';
  if (def.static) {
    sub = def.sub();
    const row = l => ex ? `<div class="dsc-row grid">${l.map(moodCard).join('')}</div>` : rowWrap(l.map(moodCard).join(''));
    html = `<div class="dsc-subh">Moods</div>${row(Object.values(MOOD).filter(m => !m.g))}<div class="dsc-subh">Genres</div>${row(Object.values(MOOD).filter(m => m.g))}`;
    acts = ex ? `<button class="dsc-ghost" data-act="chip" data-f="all" data-nav>${I.l}<span>All shelves</span></button>` : `<button class="dsc-ghost" data-act="chip" data-f="moods" data-nav><span>See all</span>${I.r}</button>`;
  } else {
    const items = d ? d.items : [];
    if (def.local && !items.length) { sec.hidden = true; return; }
    sec.hidden = false;
    if (d) sub = d.src === 'fallback' ? 'Saved picks' : (def.sub ? def.sub(d.v || {}) : '');
    if (def.chart) acts += GLOBE_B();
    if (def.mix || def.kind === 'live') acts += `<button class="dsc-ib sm" data-act="shref" data-sh="${id}" data-nav title="Show me a different mix" aria-label="New mix">${I.ref}</button>`;
    if (items.length && def.kind !== 'pl') acts += `<button class="dsc-ghost" data-act="playall" data-sh="${id}" data-nav>${PLAY}<span>Play all</span></button>`;
    if (!ex && (items.length > (def.ranked ? 10 : (def.kind === 'live' || def.kind === 'pl') ? ROW_MAX : LIST_MAX) || def.static)) acts += `<button class="dsc-ghost" data-act="chip" data-f="${id}" data-nav><span>See all</span>${I.r}</button>`;
    if (ex) acts += `<button class="dsc-ghost" data-act="chip" data-f="all" data-nav>${I.l}<span>All shelves</span></button>`;
    if (!d) html = (def.kind === 'live' || def.kind === 'pl') ? rowWrap(skel(7, def.kind === 'live'), ex) : `<div class="dsc-list">${Array(4).fill('<div class="dsc-tr sk"><span class="dsc-th"></span><span class="dsc-tm"><b></b><small></small></span></div>').join('')}</div>`;
    else if (!items.length) {
      const msg = id === 'live' ? (d.err ? 'Live streams need the YouTube API, which is not available right now.' : 'No live music streams right now. New ones appear here by themselves.')
        : d.err ? 'This shelf needs the YouTube API, which is not available right now.' : 'Nothing found. Tap the refresh icon for a new mix.';
      html = `<div class="dsc-empty">${esc(msg)}</div>`;
    } else {
      const songs = def.kind !== 'live' && def.kind !== 'pl', lim = ex ? items.length : (def.ranked ? 10 : songs ? LIST_MAX : ROW_MAX), shown = items.slice(0, lim);
      if (songs) html = listHTML(shown, id, def.ranked, ex);           /* single songs: list form */
      else {                                                            /* live streams and playlists: big picture cards */
        let inner = shown.map((t, i) => def.kind === 'live' ? liveCard(t, i, id) : plCard(t, i)).join('');
        if (!ex && items.length > lim) inner += `<div class="dsc-card dsc-more" role="button" tabindex="0" data-nav data-act="chip" data-f="${id}"><span>See all ${items.length}</span>${I.r}</div>`;
        html = rowWrap(inner, ex);
      }
    }
  }
  sec.innerHTML = `<div class="dsc-sh"><div class="dsc-sht"><h3>${esc(def.label)}</h3>${sub ? `<span class="dsc-sub">${esc(sub)}</span>` : ''}</div><div class="dsc-sha">${acts}</div></div>${html}`;
  sec.classList.toggle('is-ex', ex);
  syncNow();
  if (id === 'live') updOrb();
}

function renderHome() {
  S.view = null; ROOT.classList.remove('is-detail');
  $$('.dsc-chip', ROOT).forEach(b => { const on = b.dataset.f === S.filter; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  const ids = S.filter === 'all' ? ORDER : [S.filter];
  BODY.innerHTML = ids.map(id => `<section class="dsc-shelf" data-sh="${id}"></section>`).join('');
  makeIO();
  ids.forEach(id => {
    const sec = $q(`.dsc-shelf[data-sh="${id}"]`, BODY);
    if (SH[id].static || SH[id].local) return ensure(id);              /* no network: paint at once */
    paintShelf(id);                                                    /* skeleton, or cached songs straight away */
    if (S.data[id] && !S.data[id].err && now() - S.data[id].t < SH[id].ttl) return;
    if (IO) IO.observe(sec); else ensure(id);                          /* the real lookup waits until the shelf scrolls into view */
  });
  const ex = S.filter !== 'all' ? SH[S.filter].label : 'Live now, charts and moods';
  $q('#dscSub', ROOT).textContent = ex;
  updNote(); updAge();
}

/* ---- detail view: a playlist or a mood / genre */
function renderDetail() {
  const v = S.view; if (!v) return;
  ROOT.classList.add('is-detail');
  BODY.innerHTML = `<div class="dsc-dh" style="--mh:${v.hue}">
    <button class="dsc-back" data-act="back" data-nav>${I.l}<span>Back</span></button>
    <div class="dsc-dt"><small>${esc(v.kicker)}</small><h2>${esc(v.title)}</h2><p id="dscDSub">${esc(v.sub || '')}</p></div>
    <div class="dsc-da"><button class="dsc-pri" data-act="dplay" data-nav>${PLAY}<span>Play all</span></button><button class="dsc-sec" data-act="dshuf" data-nav>${I.shuf}<span>Shuffle</span></button><button class="dsc-ib" data-act="dref" data-nav title="Refresh" aria-label="Refresh">${I.ref}</button></div></div>
    <div class="dsc-list" id="dscList"></div>`;
  paintList();
}
function paintList() {
  const v = S.view, el = $q('#dscList', ROOT); if (!v || !el) return;
  const sub = $q('#dscDSub', ROOT);
  if (!v.items) { el.innerHTML = Array(8).fill('<div class="dsc-tr sk"><span class="dsc-ix"></span><span class="dsc-th"></span><span class="dsc-tm"><b></b><small></small></span></div>').join(''); return; }
  if (sub) sub.textContent = (v.items.length ? v.items.length + ' songs' : '') + (v.src === 'cache' || v.src === 'stale' ? ' · saved ' + agoTxt(now() - v.t) : '');
  el.innerHTML = v.items.length ? v.items.map((t, i) => songRow(t, i, '', false, 'playd')).join('')
    : `<div class="dsc-empty">${v.err ? 'This needs the YouTube API, which is not available right now. Try again later.' : 'Nothing found here.'}</div>`;
  syncNow();
}
async function openDetail(kind, ref) {
  v0 = { scroll: BODY.scrollTop };
  const v = S.view = kind === 'mood'
    ? { kind, ref, title: ref.l, kicker: ref.g ? 'Genre' : 'Mood', hue: ref.h, items: null }
    : { kind, ref, title: ref.title, kicker: 'Playlist · ' + ref.ch, hue: hueOf(ref.pl), items: null };
  renderDetail();
  BODY.scrollTop = 0;
  await reloadDetail(false);
}
let v0 = null;
async function reloadDetail(force) {
  const v = S.view; if (!v) return;
  if (force) { v.items = null; paintList(); }
  const r = await (v.kind === 'mood' ? loadMood(v.ref, force) : loadPl(v.ref, force));
  if (S.view !== v) return;
  Object.assign(v, { items: r.items, src: r.src, t: r.t, err: r.err });
  paintList(); updNote(v.err);
}
function backHome() { const sc = v0 && v0.scroll; renderHome(); BODY.scrollTop = sc || 0; }

/* ---- header bits */
function updAge() {
  const ts = Object.entries(S.data).filter(([k, d]) => d && d.t && (d.src === 'api' || d.src === 'cache')).map(([k, d]) => d.t);
  $q('#dscAge', ROOT).textContent = ts.length ? 'Updated ' + agoTxt(now() - Math.max(...ts)) : '';
}
function updNote(derr) {
  const n = $q('#dscNote', ROOT);
  const errs = S.view ? [derr].filter(Boolean) : Object.values(S.data).filter(d => d && d.err).map(d => d.err);
  if (!errs.length) { n.hidden = true; return; }
  const msg = { nokey: 'No YouTube API key is set, so Discover is showing saved picks. Add a key under Search, YouTube API key.', down: 'YouTube’s daily quota is used up (it resets at midnight Pacific), so Discover is showing saved picks. It refreshes by itself when the quota is back.', budget: 'Discover paused fresh lookups to protect today’s YouTube quota. Showing saved picks.', net: 'Can’t reach YouTube right now. Showing saved picks.' }[errs[0]] || 'YouTube couldn’t be reached, so Discover is showing saved picks.';
  n.innerHTML = `<span>${esc(msg)}</span><button data-act="retry">Try again</button>`; n.hidden = false;
}
function updOrb() {                                       /* the LIVE badge on the disc: from the cache only, so it costs nothing */
  const c = S.data.live && S.data.live.src !== 'fallback' ? { t: S.data.live.t, v: { items: S.data.live.items } } : lsGet('live');
  const el = $q('.o-live', ORB), n = c && c.v && c.v.items ? c.v.items.length : 0, fresh = c && now() - c.t < 6 * HR;
  el.hidden = !(n && fresh); if (!el.hidden) $q('b', el).textContent = n;
  $q('.dsc-chip.is-live', ROOT).classList.toggle('has', !!(n && fresh));
}
function afterLoad() { updAge(); updNote(S.view ? S.view.err : undefined); }

/* ---- now playing: mini player + highlighted card */
function syncNow() {
  let t = null; try { t = queue[idx] || null; } catch (e) {}
  const bar = $q('#dscNow', ROOT); bar.hidden = !t;
  if (t) {
    $q('#dscNowImg', ROOT).src = thumb(t.id); $q('#dscNowT', ROOT).textContent = titleOf(t); $q('#dscNowA', ROOT).textContent = artOf(t);
    $q('#dscPP', ROOT).innerHTML = (paused || !running) ? ICON.play : ICON.pause;
  }
  const pl = t && running && !paused;
  $$('[data-vid]', ROOT).forEach(c => { const on = !!t && c.dataset.vid === t.id; c.classList.toggle('now', on); c.classList.toggle('playing', on && pl); });
}
function hook(name, fn) { const o = window[name]; if (typeof o !== 'function') return; window[name] = function () { const r = o.apply(this, arguments); try { fn(); } catch (e) {} return r; }; }
hook('render', syncNow); hook('onTrack', syncNow);

/* ---- actions */
function setFilter(f) {
  S.filter = f;
  if (S.view) S.view = null;
  renderHome();
  BODY.scrollTop = 0;
}
async function refreshAll() {
  if (now() - S.lastRef < COOL) return toast('Just refreshed');
  S.lastRef = now();
  const b = $q('#dscRef', ROOT); b.classList.add('spin');
  try {
    if (S.view) await reloadDetail(true);
    else {
      const ids = (S.filter === 'all' ? ORDER : [S.filter]).filter(id => !SH[id].static && S.data[id] !== undefined || id === 'live' || id === 'mine');
      await Promise.all(ids.map(id => ensure(id, true)));
    }
    toast('Shelves refreshed');
  } finally { b.classList.remove('spin'); }
}
async function playCard(kind, id, i) {
  const btn = $q(kind === 'mood' ? `.dsc-mood[data-id="${id}"]` : `.dsc-pl[data-i="${i}"]`, ROOT); if (btn) btn.classList.add('busy');
  try {
    const ref = kind === 'mood' ? MOOD[id] : itemsFor('plists')[i];
    if (!ref) return;
    const r = await (kind === 'mood' ? loadMood(ref) : loadPl(ref));
    if (r.items.length) playList(r.items, 0, kind === 'mood' ? ref.l : ref.title); else { toast(r.err ? 'That needs the YouTube API, which is not available right now.' : 'Nothing found there.'); updNote(r.err); }
  } finally { if (btn) btn.classList.remove('busy'); }
}
ROOT.addEventListener('click', e => {
  const a = e.target.closest('[data-act]'); if (!a || !ROOT.contains(a)) return;
  const act = a.dataset.act, card = a.closest('[data-i]'), sh = a.dataset.sh || (a.closest('[data-sh]') || {}).dataset && a.closest('[data-sh]').dataset.sh, i = +(a.dataset.i != null ? a.dataset.i : card && card.dataset.i);
  const list = () => S.view ? (S.view.items || []) : itemsFor(sh);
  switch (act) {
    case 'play': playList(itemsFor(sh), i, SH[sh] && SH[sh].label); break;
    case 'playd': playList(S.view.items, i, S.view.title); break;
    case 'next': case 'add': { const t = list()[i]; if (t) queueItem(t, act === 'next'); e.stopPropagation(); break; }
    case 'playall': playList(itemsFor(sh), 0, SH[sh].label); break;
    case 'dplay': playList(S.view.items, 0, S.view.title); break;
    case 'dshuf': playList(shuffle([...(S.view.items || [])]), 0, S.view.title); break;
    case 'dref': reloadDetail(true); break;
    case 'open': { const k = a.dataset.kind; if (k === 'mood') openDetail('mood', MOOD[a.dataset.id]); else openDetail('pl', itemsFor('plists')[i]); break; }
    case 'playmood': playCard('mood', a.dataset.id); break;
    case 'playpl': playCard('pl', null, i); break;
    case 'chip': setFilter(a.dataset.f); break;
    case 'back': backHome(); break;
    case 'refresh': refreshAll(); break;
    case 'shref': ensure(sh, true); break;
    case 'retry': S.lastRef = 0; $$('.dsc-shelf', BODY).forEach(s => { const id = s.dataset.sh; if (S.data[id] && S.data[id].err) ensure(id, true); }); if (S.view) reloadDetail(true); break;
    case 'region': { const l = [...new Set([homeRegion(), ...REGIONS])]; S.region = l[(l.indexOf(S.region) + 1) % l.length]; setPref('regionPick', S.region === homeRegion() ? null : S.region); delete S.data.top10; delete S.data.top50; ['top10', 'top50'].forEach(id => { if ($q(`.dsc-shelf[data-sh="${id}"]`, ROOT)) ensure(id); }); break; }
    case 'menu': showMenu(a); e.stopPropagation(); break;
    case 'padl': case 'padr': { const row = a.parentNode.querySelector('.dsc-row'); row.scrollBy({ left: (act === 'padl' ? -1 : 1) * row.clientWidth * .85, behavior: 'smooth' }); break; }
    case 'close': closePanel(); break;
    case 'nprev': prevSong(); break;
    case 'npp': togglePause(); break;
    case 'nnext': nextSong(); break;
    case 'toplayer': closePanel(); break;
  }
});
$q('#dscStay', ROOT).addEventListener('change', e => { S.stay = e.target.checked; setPref('stay', S.stay); });

/* ---- keyboard / TV remote: arrows move between cards, Enter plays, Esc goes back or closes */
ROOT.addEventListener('keydown', e => {
  const t = e.target;
  if ((e.key === 'Enter' || e.key === ' ') && t.getAttribute && t.getAttribute('role') === 'button') { e.preventDefault(); e.stopPropagation(); t.click(); return; }
  if (e.key === ' ' && t.tagName === 'BUTTON') { e.stopPropagation(); return; }       /* the player's Space = pause must not eat a button press */
  const dir = { ArrowLeft: 'l', ArrowRight: 'r', ArrowUp: 'u', ArrowDown: 'd' }[e.key]; if (!dir || !t.matches || !t.matches('[data-nav]')) return;
  const r0 = t.getBoundingClientRect(), cx = r0.left + r0.width / 2, cy = r0.top + r0.height / 2; let best = null, bs = 1e12;
  $$('[data-nav]', ROOT).forEach(n => {
    if (n === t || !n.offsetParent) return;
    const r = n.getBoundingClientRect(), dx = r.left + r.width / 2 - cx, dy = r.top + r.height / 2 - cy;
    const along = dir === 'r' ? dx : dir === 'l' ? -dx : dir === 'd' ? dy : -dy, across = (dir === 'r' || dir === 'l') ? Math.abs(dy) : Math.abs(dx);
    if (along < 6) return;
    const s = along + across * 2.2; if (s < bs) { bs = s; best = n; }
  });
  if (best) { e.preventDefault(); best.focus(); best.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); }
});
addEventListener('keydown', e => {
  if (e.key === 'Escape' && S.open) { e.preventDefault(); S.view ? backHome() : closePanel(); return; }
  if ((e.key === 'd' || e.key === 'D') && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !e.ctrlKey && !e.metaKey && !e.altKey && !e.repeat && !document.body.classList.contains('manual-open') && !$('home').classList.contains('open')) {
    e.preventDefault(); S.open ? closePanel() : openPanel();
  }
});

/* ---- start menu: a Discover tile (the menu is rebuilt each time it opens, so watch for that) */
const HC = $('hc');
function addTile() {
  if (!HC || HC.querySelector('.dsc-hometile')) return;
  const p = HC.querySelector('p'); if (!p) return;
  const b = document.createElement('button'); b.className = 'dsc-hometile'; b.type = 'button';
  b.innerHTML = `<span class="ht-orb"><span class="dsc-lights" aria-hidden="true"></span><img class="dsc-ico" src="discover-icon.webp" alt="" width="256" height="256" draggable="false" decoding="async"></span><span class="ht-t"><b>Discover</b><small>Live now · Top charts · Moods</small></span><span class="ht-go">${I.r}</span>`;
  b.onclick = () => { $('home').classList.remove('open'); openPanel(); };
  p.after(b);
}
if (HC) { new MutationObserver(addTile).observe(HC, { childList: true }); addTile(); }

/* ---- keep Live fresh while the window is open / the page is in view (cheap check every 2 min, full search every 8 min) */
setInterval(() => {
  if (document.hidden || !S.open || S.view) return;
  if (S.filter === 'all' || S.filter === 'live') { if ($q('.dsc-shelf[data-sh="live"]', ROOT)) ensure('live'); }
  updAge();
}, 30000);

/* ---- phone: swiping DOWN on the player opens Discover (swipe up is still the Up next list). The start menu stays on the home button. */
let dn = null, swipeDownAt = 0;
addEventListener('pointerdown', e => { dn = (S.phone || mq.matches) && e.target.closest && e.target.closest('#box') && !e.target.closest('button,.bar,#fsctl,input,a') ? { x: e.clientX, y: e.clientY } : null; }, true);
addEventListener('pointerup', e => { if (dn) { const dx = e.clientX - dn.x, dy = e.clientY - dn.y; if (dy > 70 && dy > Math.abs(dx) * 1.2) swipeDownAt = now(); } dn = null; }, true);
{ const o = window.showHome; if (typeof o === 'function') window.showHome = function () { if (now() - swipeDownAt < 60 && mq.matches) { swipeDownAt = 0; return openPanel(); } return o.apply(this, arguments); }; }

/* ---- your location: charts follow the country you are in (unless you picked one with the globe button) */
(async () => {
  try {
    const c = await detectRegion();
    if (!c || pref('regionPick', null) || c === S.region) return;
    S.region = c; delete S.data.top10; delete S.data.top50;
    ['top10', 'top50'].forEach(id => { if ($q(`.dsc-shelf[data-sh="${id}"]`, ROOT)) ensure(id); });
    const g = $q('[data-act="region"] span', ROOT); if (g) g.textContent = c;
  } catch (e) {}
})();

/* ---- go */
place();
updOrb();
syncNow();
window.discover = { open: openPanel, close: closePanel, refresh: refreshAll, state: S, play: playList, quota: () => ({ spentToday: spent(), budget: DAY_BUDGET, down: pref('down', null) }), clearCache() { Object.keys(localStorage).filter(k => k.startsWith(NS)).forEach(k => localStorage.removeItem(k)); } };
})();
