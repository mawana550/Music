/* howwe.js (server side): finds songs on howwe.ug and streams their MP3 files to the app.
 *
 *   GET /howwe/match?title=…&artist=…   → { ok:true, id, title, artist }  or  { ok:false }
 *   GET /howwe/search?q=…               → { items:[{ id, title, artist }] }
 *   GET /howwe/stream/:id               → the MP3, with Range support (seeking, lock screen scrubbing)
 *   GET /howwe/download/:id?name=…      → the MP3 as a file download
 *   GET /howwe/debug?q=…                → shows which howwe.ug search address worked (use this if matching finds nothing)
 *
 * Nothing is saved to disk. Only numeric song ids are accepted and every request goes to howwe.ug itself, so this cannot be
 * used to fetch other websites.
 *
 * Settings (all optional, environment variables):
 *   HOWWE_BASE        default https://www.howwe.ug
 *   HOWWE_SEARCH_URL  the search address with {q} where the words go, e.g. https://www.howwe.ug/search?q={q}
 *                     (the site does not publish one, so a few common shapes are tried automatically; set this once you know the right one)
 */
const { Readable, Transform } = require('stream');

const BASE = (process.env.HOWWE_BASE || 'https://www.howwe.ug').replace(/\/$/, '');
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const SEARCH_URLS = [
  process.env.HOWWE_SEARCH_URL,
  BASE + '/search?q={q}',
  BASE + '/search/{q}',
  BASE + '/search.php?q={q}',
  BASE + '/?s={q}',
].filter(Boolean);

/* ------------------------------------------------------------------ fetch helpers */
function timeout(ms) {
  return typeof AbortSignal !== 'undefined' && AbortSignal.timeout ? AbortSignal.timeout(ms) : undefined;
}
async function getText(url, ms = 10000) {
  const r = await fetch(url, {
    headers: { 'User-Agent': UA, Accept: 'text/html,*/*', Referer: BASE + '/' },
    redirect: 'follow',
    signal: timeout(ms),
  });
  if (!r.ok) throw new Error('howwe.ug answered ' + r.status);
  return { text: await r.text(), status: r.status, url: r.url };
}

/* ------------------------------------------------------------------ text matching */
const STOP = new Set(['the', 'a', 'an', 'and', 'x', 'ft', 'feat', 'featuring', 'official', 'audio', 'video', 'lyrics', 'lyric', 'hd', 'hq', 'music', 'new', 'song', 'prod', 'by', 'with']);
function tok(s) {
  return String(s || '')
    .normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[(\[].*?[)\]]/g, ' ')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, ' ')
    .split(' ')
    .filter(w => w && !STOP.has(w));
}
const deslug = s => { try { return decodeURIComponent(s).replace(/[-_]+/g, ' ').trim(); } catch (e) { return String(s).replace(/[-_]+/g, ' ').trim(); } };

/* Song links look like /song/565/basiima-ogenze/43/dr-jose-chameleone  (id / title / artist-group / artist) */
function parseSongs(html) {
  const re = /href\s*=\s*["'](?:https?:)?(?:\/\/(?:www\.)?howwe\.ug)?\/song\/(\d+)\/([^\/"'#?\s]+)\/(\d+)\/([^\/"'#?\s]+)[^"']*["']/gi;
  const seen = new Map();
  let m;
  while ((m = re.exec(html))) {
    if (!seen.has(m[1])) seen.set(m[1], { id: m[1], title: deslug(m[2]), artist: deslug(m[4]) });
  }
  return [...seen.values()];
}

function score(c, wantSong, wantArtist) {
  const T = tok(wantSong), A = tok(wantArtist);
  const CT = tok(c.title), CA = tok(c.artist);
  if (!T.length) return 0;
  const inTitle = new Set(CT);
  const hit = T.filter(w => inTitle.has(w)).length / T.length;          // how much of the wanted title is in this result
  if (hit < 0.85) return 0;
  const extra = CT.filter(w => !T.includes(w)).length;                  // words the result has that were not asked for ("remix", "tribute"...)
  let s = hit - Math.min(extra, 4) * 0.08;
  if (A.length) {
    const pool = new Set([...CA, ...CT]);
    const a = A.filter(w => pool.has(w)).length / A.length;
    if (a === 0) return 0;                                               // same title but a different artist: not a match
    s += a * 0.5;
  }
  return s;
}
const MIN_SCORE = 0.6;

/* ------------------------------------------------------------------ search */
let working = null;                                                      // the search address that worked last time
const fill = (tpl, q) => tpl.replace('{q}', encodeURIComponent(q));

async function searchSongs(q) {
  const tpls = working ? [working] : SEARCH_URLS;
  const tried = await Promise.all(tpls.map(async tpl => {
    try {
      const r = await getText(fill(tpl, q));
      return { tpl, songs: parseSongs(r.text) };
    } catch (e) { return { tpl, songs: [], error: e.message }; }
  }));
  const hit = tried.find(t => t.songs.length);
  if (hit) { working = hit.tpl; return { songs: hit.songs, tried }; }
  return { songs: [], tried };
}

const cache = new Map();                                                  // "song|artist" -> { t, v }
function remember(k, v, ms) {
  cache.set(k, { t: Date.now() + ms, v });
  if (cache.size > 2000) cache.delete(cache.keys().next().value);
}

async function findMatch(song, artist) {
  const key = tok(song).join(' ') + '|' + tok(artist).join(' ');
  const hit = cache.get(key);
  if (hit && hit.t > Date.now()) return hit.v;
  let best = null, anySearch = false;
  const queries = [...new Set([`${song} ${artist}`.trim(), song.trim()])].filter(Boolean);
  for (const q of queries) {
    const { songs } = await searchSongs(q);
    if (songs.length) anySearch = true;
    for (const c of songs) {
      const s = score(c, song, artist);
      if (s >= MIN_SCORE && (!best || s > best.s)) best = { s, c };
    }
    if (best) break;
  }
  const v = best ? best.c : null;
  if (v) remember(key, v, 6 * 3600e3);
  else if (anySearch) remember(key, null, 30 * 60e3);                    // searched fine, simply not on howwe.ug; don't cache a broken search
  return v;
}

/* ------------------------------------------------------------------ audio */
async function openUpstream(id, range, signal) {
  const headers = { 'User-Agent': UA, Referer: BASE + '/', Accept: 'audio/*,*/*;q=0.8' };
  if (range) headers.Range = range;
  let r = await fetch(`${BASE}/download/song/${id}`, { headers, redirect: 'follow', signal });
  const type = (r.headers.get('content-type') || '').toLowerCase();
  if ((r.ok || r.status === 206) && !type.startsWith('text/')) return r;

  /* the download address did not give a file: read the song page and look for the .mp3 it plays */
  try { await r.body.cancel(); } catch (e) {}
  const page = await getText(`${BASE}/song/${id}`).catch(() => null);
  const m = page && page.text.match(/(\/_fxs_\/_upls_\/_sngs_\/[^"'\s<>?#]+\.mp3)/i);
  if (!m) throw new Error('No MP3 found for song ' + id);
  r = await fetch(BASE + m[1], { headers, redirect: 'follow', signal });
  if (!r.ok && r.status !== 206) throw new Error('howwe.ug answered ' + r.status);
  return r;
}

/* If howwe.ug ignores a Range request and sends the whole file, cut the piece out ourselves so seeking still works. */
function slicer(start, end) {
  let pos = 0;
  return new Transform({
    transform(chunk, _enc, cb) {
      const from = pos, to = pos + chunk.length;
      pos = to;
      if (to <= start || from > end) return cb();
      cb(null, chunk.subarray(Math.max(0, start - from), Math.min(chunk.length, end + 1 - from)));
    },
  });
}

async function sendAudio(req, res, id, { download = false, name = '' } = {}) {
  const ac = new AbortController();
  res.on('close', () => ac.abort());
  try {
    const range = download ? null : req.headers.range;
    const up = await openUpstream(id, range, ac.signal);
    const total = parseInt(up.headers.get('content-length'), 10);
    let body = Readable.fromWeb(up.body);
    body.on('error', () => res.destroy());

    res.setHeader('Content-Type', 'audio/mpeg');
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Cache-Control', 'public, max-age=3600');

    if (download) {
      const base = (name || 'song').replace(/[\\/:*?"<>|\r\n\t]/g, '-').trim().slice(0, 150) || 'song';
      res.setHeader('Content-Disposition',
        `attachment; filename="${base.replace(/[^\x20-\x7e]/g, '_')}.mp3"; filename*=UTF-8''${encodeURIComponent(base + '.mp3')}`);
    }

    const rm = range && /^bytes=(\d*)-(\d*)$/.exec(range);
    if (up.status === 206) {                                              // howwe.ug handled the range itself
      res.status(206);
      for (const h of ['content-range', 'content-length']) { const v = up.headers.get(h); if (v) res.setHeader(h, v); }
    } else if (rm && !isNaN(total)) {                                     // it sent everything: slice it
      let start = rm[1] === '' ? Math.max(0, total - parseInt(rm[2], 10)) : parseInt(rm[1], 10);
      let end = rm[1] === '' || rm[2] === '' ? total - 1 : Math.min(parseInt(rm[2], 10), total - 1);
      if (start >= total || start > end) {
        res.setHeader('Content-Range', `bytes */${total}`);
        try { await up.body.cancel(); } catch (e) {}
        return res.status(416).end();
      }
      res.status(206);
      res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
      res.setHeader('Content-Length', end - start + 1);
      body = body.pipe(slicer(start, end));
    } else {
      res.status(200);
      if (!isNaN(total)) res.setHeader('Content-Length', total);
    }
    body.pipe(res);
  } catch (e) {
    if (e.name === 'AbortError') return;
    console.error('howwe stream:', e.message);
    if (!res.headersSent) res.status(502).json({ error: e.message });
    else res.destroy();
  }
}

/* ------------------------------------------------------------------ routes */
function mount(app) {
  const okId = id => /^\d{1,9}$/.test(String(id));
  const clean = s => String(s || '').slice(0, 160);

  app.get('/howwe/match', async (req, res) => {
    const song = clean(req.query.title), artist = clean(req.query.artist);
    if (!song) return res.status(400).json({ ok: false, error: 'title required' });
    try {
      const c = await findMatch(song, artist);
      res.set('Cache-Control', 'public, max-age=600');
      res.json(c ? { ok: true, id: c.id, title: c.title, artist: c.artist } : { ok: false });
    } catch (e) {
      console.error('howwe match:', e.message);
      res.status(502).json({ ok: false, error: e.message });
    }
  });

  app.get('/howwe/search', async (req, res) => {
    const q = clean(req.query.q);
    if (!q) return res.status(400).json({ error: 'q required' });
    try { res.json({ items: (await searchSongs(q)).songs.slice(0, 30) }); }
    catch (e) { res.status(502).json({ error: e.message }); }
  });

  app.get('/howwe/stream/:id', (req, res) => {
    if (!okId(req.params.id)) return res.status(400).json({ error: 'bad id' });
    sendAudio(req, res, req.params.id);
  });

  app.get('/howwe/download/:id', (req, res) => {
    if (!okId(req.params.id)) return res.status(400).json({ error: 'bad id' });
    sendAudio(req, res, req.params.id, { download: true, name: clean(req.query.name) });
  });

  app.get('/howwe/debug', async (req, res) => {
    const q = clean(req.query.q) || 'chameleone';
    const out = [];
    for (const tpl of SEARCH_URLS) {
      try {
        const r = await getText(fill(tpl, q));
        out.push({ url: fill(tpl, q), status: r.status, finalUrl: r.url, songLinksFound: parseSongs(r.text).length });
      } catch (e) { out.push({ url: fill(tpl, q), error: e.message }); }
    }
    res.json({ base: BASE, workingTemplate: working, tried: out,
      hint: 'If every row shows 0 song links, open howwe.ug in a browser, use its search box, copy the address and set HOWWE_SEARCH_URL with {q} in place of the words.' });
  });
}

module.exports = mount;
module.exports.parseSongs = parseSongs;
module.exports.score = score;
module.exports.tok = tok;
module.exports.findMatch = findMatch;
