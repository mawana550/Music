/* ytm.js (server side): fetches the YouTube Music "radio" (watch queue) for a song, the same list the YouTube Music app
   plays after a song. YouTube has no official API for this, so it uses the same web endpoint music.youtube.com uses.
   Needs Node 18+ (built-in fetch). If YouTube changes the format, /radio fails and the app falls back to its own search-based radio. */
const KEY = 'AIzaSyC9XL3ZjWddXya6X74dJoCTL-WEYFDNX30';     // public key embedded in music.youtube.com
const CLIENT = { clientName: 'WEB_REMIX', clientVersion: '1.20241127.01.00', hl: 'en', gl: 'US' };
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

async function call(body) {
  const r = await fetch('https://music.youtube.com/youtubei/v1/next?prettyPrint=false&key=' + KEY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://music.youtube.com', Referer: 'https://music.youtube.com/', 'User-Agent': UA },
    body: JSON.stringify({ context: { client: CLIENT }, ...body }),
    signal: AbortSignal.timeout(9000)
  });
  if (!r.ok) throw new Error('YouTube Music answered ' + r.status);
  return r.json();
}

const secs = t => { const p = String(t || '').split(':').map(Number); return p.length && !p.some(isNaN) ? p.reduce((a, x) => a * 60 + x, 0) : 0; };

function panelOf(j) {
  const c = j && j.continuationContents && j.continuationContents.playlistPanelContinuation;
  if (c) return c;
  const tabs = j && j.contents && j.contents.singleColumnMusicWatchNextResultsRenderer &&
    j.contents.singleColumnMusicWatchNextResultsRenderer.tabbedRenderer &&
    j.contents.singleColumnMusicWatchNextResultsRenderer.tabbedRenderer.watchNextTabbedResultsRenderer &&
    j.contents.singleColumnMusicWatchNextResultsRenderer.tabbedRenderer.watchNextTabbedResultsRenderer.tabs;
  const q = tabs && tabs[0] && tabs[0].tabRenderer && tabs[0].tabRenderer.content && tabs[0].tabRenderer.content.musicQueueRenderer;
  return q && q.content && q.content.playlistPanelRenderer;
}

/* pure function, so it can be tested without a network */
function parse(j) {
  const p = panelOf(j) || {}, items = [];
  for (const c of p.contents || []) {
    const r = c.playlistPanelVideoRenderer || (c.playlistPanelVideoWrapperRenderer && c.playlistPanelVideoWrapperRenderer.primaryRenderer && c.playlistPanelVideoWrapperRenderer.primaryRenderer.playlistPanelVideoRenderer);
    if (!r || !r.videoId) continue;
    const runs = (r.longBylineText && r.longBylineText.runs) || (r.shortBylineText && r.shortBylineText.runs) || [];
    const artists = [];
    for (const x of runs) {
      if (/•/.test(x.text)) break;                                   // after the first bullet comes album and year
      if (x.navigationEndpoint) artists.push(x.text.trim());
    }
    if (!artists.length && r.shortBylineText && r.shortBylineText.runs && r.shortBylineText.runs[0]) artists.push(r.shortBylineText.runs[0].text.trim());
    const cfg = r.navigationEndpoint && r.navigationEndpoint.watchEndpoint && r.navigationEndpoint.watchEndpoint.watchEndpointMusicSupportedConfigs &&
      r.navigationEndpoint.watchEndpoint.watchEndpointMusicSupportedConfigs.watchEndpointMusicConfig;
    const len = r.lengthText && ((r.lengthText.runs && r.lengthText.runs[0] && r.lengthText.runs[0].text) || r.lengthText.simpleText);
    items.push({
      id: r.videoId,
      title: (r.title && r.title.runs && r.title.runs[0] && r.title.runs[0].text) || '',
      artists, ch: artists[0] || '',
      sec: secs(len),
      type: (cfg && cfg.musicVideoType) || ''                        // ATV = audio track, OMV = official video, UGC = user upload
    });
  }
  const k = p.continuations && p.continuations[0];
  const cont = k && ((k.nextRadioContinuationData && k.nextRadioContinuationData.continuation) || (k.nextContinuationData && k.nextContinuationData.continuation));
  return { items, cont: cont || null };
}

const cache = new Map();
async function radio(id, pages = 3) {
  const hit = cache.get(id);
  if (hit && Date.now() - hit.t < 15 * 60 * 1000) return hit.items;
  const out = [], seen = new Set(), add = l => l.forEach(x => { if (!seen.has(x.id)) { seen.add(x.id); out.push(x); } });
  let r = parse(await call({ videoId: id, playlistId: 'RDAMVM' + id, params: 'wAEB', isAudioOnly: true, tunerSettingValue: 'AUTOMIX_SETTING_NORMAL' }));
  add(r.items);
  for (let k = 1; k < pages && r.cont; k++) { r = parse(await call({ continuation: r.cont })); add(r.items); }
  if (!out.length) throw new Error('No radio found');
  cache.set(id, { t: Date.now(), items: out });
  if (cache.size > 200) cache.delete(cache.keys().next().value);
  return out;
}


/* ================================================================ SEARCH (YouTube Music "Songs" search)
   The same search the YouTube Music app uses: it understands artists, songs, misspellings and "song + artist", and returns real songs (audio tracks and
   official videos) instead of every video that happens to contain the words. Needs no API key and uses none of the YouTube Data API quota. */
const SONGS_FILTER = 'EgWKAQIIAWoMEA4QChADEAQQCRAF';          // the "Songs" chip on music.youtube.com

async function callSearch(body) {
  const r = await fetch('https://music.youtube.com/youtubei/v1/search?prettyPrint=false&key=' + KEY, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: 'https://music.youtube.com', Referer: 'https://music.youtube.com/', 'User-Agent': UA },
    body: JSON.stringify({ context: { client: CLIENT }, ...body }),
    signal: AbortSignal.timeout(9000)
  });
  if (!r.ok) throw new Error('YouTube Music answered ' + r.status);
  return r.json();
}
function walk(o, f) {
  if (!o || typeof o !== 'object') return;
  if (Array.isArray(o)) { for (const x of o) walk(x, f); return; }
  f(o);
  for (const k in o) walk(o[k], f);
}
function findKey(o, key) {
  let out = null;
  walk(o, x => { if (out == null && x[key] != null && typeof x[key] !== 'object') out = x[key]; });
  return out;
}
const DUR = /^\d{1,2}:\d{2}(:\d{2})?$/;
const LABELS = /^(song|video|single|ep|album|playlist|artist|episode|podcast|profile)$/i;

/* pure function, so it can be tested without a network */
function parseSearch(j) {
  const items = [], seen = new Set();
  walk(j, o => {
    const r = o.musicResponsiveListItemRenderer;
    if (!r) return;
    let id = r.playlistItemData && r.playlistItemData.videoId;
    if (!id) id = findKey(r.overlay || {}, 'videoId');
    if (!id || !/^[\w-]{11}$/.test(id) || seen.has(id)) return;
    const cols = r.flexColumns || [];
    const col = i => (cols[i] && cols[i].musicResponsiveListItemFlexColumnRenderer && cols[i].musicResponsiveListItemFlexColumnRenderer.text && cols[i].musicResponsiveListItemFlexColumnRenderer.text.runs) || [];
    const title = (col(0)[0] && col(0)[0].text || '').trim();
    if (!title) return;
    const runs = col(1), groups = [[]];
    for (const x of runs) { if (String(x.text).trim() === '•') groups.push([]); else groups[groups.length - 1].push(x); }
    const gtext = g => g.map(x => x.text).join('').trim();
    let label = '';
    if (groups.length && groups[0].length && LABELS.test(gtext(groups[0]))) label = gtext(groups.shift());
    if (/^(album|playlist|artist|episode|podcast|profile)$/i.test(label)) return;          // songs and videos only
    const artists = [];
    let album = '', sec = 0;
    for (const g of groups) {
      const t = gtext(g);
      if (DUR.test(t)) { sec = t.split(':').map(Number).reduce((a, x) => a * 60 + x, 0); continue; }
      for (const x of g) {
        const be = x.navigationEndpoint && x.navigationEndpoint.browseEndpoint;
        if (!be) continue;
        const pt = findKey(be, 'pageType') || '';
        if (/ARTIST|USER_CHANNEL/.test(pt) || /^UC/.test(be.browseId || '')) { if (!artists.includes(x.text.trim())) artists.push(x.text.trim()); }
        else if (/ALBUM/.test(pt) || /^MPRE/.test(be.browseId || '')) album = x.text.trim();
      }
    }
    if (!artists.length) {                                         // no links (some rows): the first group that is not a time or an album is the artist
      const g = groups.find(g => g.length && !DUR.test(gtext(g)));
      if (g) artists.push(gtext(g).split(/\s*(?:,|&| and )\s*/)[0]);
    }
    const vt = String(findKey(r.overlay || {}, 'musicVideoType') || findKey(r, 'musicVideoType') || '');
    const type = /ATV/.test(vt) ? 'ATV' : /OMV/.test(vt) ? 'OMV' : /UGC/.test(vt) ? 'UGC' : /OFFICIAL_SOURCE/.test(vt) ? 'OMV' : '';
    seen.add(id);
    items.push({ id, title, artists, ch: artists[0] || '', album, sec, type, label });
  });
  return items;
}

const scache = new Map();
async function search(q, limit = 30) {
  q = String(q || '').trim().slice(0, 120);
  if (!q) return [];
  const key = q.toLowerCase();
  const hit = scache.get(key);
  if (hit && Date.now() - hit.t < 10 * 60 * 1000) return hit.items.slice(0, limit);
  let items = [];
  try { items = parseSearch(await callSearch({ query: q, params: SONGS_FILTER })); } catch (e) { items = []; }
  if (!items.length) {                                              // the Songs filter was refused or empty: plain search, keep real songs only
    items = parseSearch(await callSearch({ query: q })).filter(x => x.type === 'ATV' || x.type === 'OMV' || x.label.toLowerCase() === 'song');
  }
  const good = items.filter(x => x.type !== 'UGC');                  // user uploads (covers, re-uploads) only if nothing official was found
  if (good.length >= 3) items = good;
  scache.set(key, { t: Date.now(), items });
  if (scache.size > 300) scache.delete(scache.keys().next().value);
  return items.slice(0, limit);
}

module.exports = { radio, parse, search, parseSearch };
