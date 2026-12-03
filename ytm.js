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

module.exports = { radio, parse };
