/* stream.js (server side): GET /api/stream?videoId=XXXXXXXXXXX
 *
 * Finds the audio stream of a YouTube / YouTube Music video and proxies the bytes to the browser, so the page can play it in a normal <audio> tag
 * (crossfades, Web Audio EQ, lock-screen controls). The raw googlevideo URLs are tied to the server's IP and send no CORS headers, which is why the
 * bytes go through here.
 *
 *   resolvers, tried in order:  youtubei.js  ->  @distube/ytdl-core  ->  yt-dlp (only if the yt-dlp program is installed)
 *   format:                     AAC in MP4 (m4a) first, because Safari / iPhone cannot play WebM
 *   Range requests:             passed through (iPhone Safari will not play or seek without 206 answers). Open-ended ranges are cut into 4 MB pieces,
 *                               which the browser simply asks for one after another.
 *   errors:                     400 bad id, 404 no audio, 502 could not resolve / upstream failed, 503 too busy. A stream URL that has expired is re-resolved once.
 *
 * Use:  require('./stream')(app);      (server.js does this already)
 */
const { Readable } = require('stream');
const { spawn } = require('child_process');
const ytdl = require('@distube/ytdl-core');

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const ID_RE = /^[A-Za-z0-9_-]{11}$/;
const CHUNK = 4 * 1024 * 1024;               // largest piece sent per request
const TTL = 25 * 60 * 1000;                  // resolved URLs are reused for this long (YouTube's own expiry is ~6 h)
const MAX_OPEN = +process.env.STREAM_MAX || 60;

const cache = new Map();                     // id -> { url, mime, exp }
const inflight = new Map();                  // id -> Promise (several requests for one song share one lookup)
let open = 0;

/* ---------------------------------------------------------------- resolvers */
let ytP = null;
const innertube = () => ytP || (ytP = import('youtubei.js')
  .then(m => m.Innertube.create({ retrieve_player: true, generate_session_locally: true, cookie: process.env.YT_COOKIE || undefined }))   // YT_COOKIE (optional): cookies of a spare Google account, sometimes lets a cloud server through YouTube's bot check
  .catch(e => { ytP = null; throw e; }));

async function viaYoutubei(id) {
  const yt = await innertube();
  let lastErr;
  for (const client of ['IOS', 'ANDROID', 'WEB']) {          // IOS / ANDROID answers usually have plain, unthrottled URLs
    try {
      const info = await yt.getBasicInfo(id, client);
      const f = info.chooseFormat({ type: 'audio', quality: 'best', format: 'mp4' });
      if (!f) continue;
      const url = f.url || (f.decipher && f.decipher(yt.session.player));
      if (url) return { url, mime: (f.mime_type || 'audio/mp4').split(';')[0] };
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('youtubei.js: no audio format');
}

/* muxed MP4 (picture + sound in one file, plain progressive download): what a <video> tag needs for Picture in Picture. 480p or below, to spare data. */
const pickMuxed = list => {
  const ok = list.filter(f => f && /video\/mp4/.test(f.mime || f.mime_type || f.mimeType || ''));
  const h = f => f.height || f.qualityLabel && parseInt(f.qualityLabel) || 0;
  const small = ok.filter(f => h(f) && h(f) <= 480).sort((a, b) => h(b) - h(a));
  return small[0] || ok.sort((a, b) => h(a) - h(b))[0] || null;
};
async function viaYoutubeiVideo(id) {
  const yt = await innertube();
  let lastErr;
  for (const client of ['IOS', 'ANDROID', 'WEB']) {
    try {
      const info = await yt.getBasicInfo(id, client);
      const f = pickMuxed((info.streaming_data && info.streaming_data.formats) || []);
      if (!f) continue;
      const url = f.url || (f.decipher && f.decipher(yt.session.player));
      if (url) return { url, mime: 'video/mp4' };
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('youtubei.js: no video format');
}
async function viaYtdlVideo(id) {
  const info = await ytdl.getInfo(id);
  const f = pickMuxed(info.formats.filter(x => x.hasVideo && x.hasAudio).map(x => Object.assign({}, x, { mime: x.mimeType })));
  if (!f || !f.url) throw new Error('ytdl: no video format');
  return { url: f.url, mime: 'video/mp4' };
}
function viaYtdlpVideo(id) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.env.YTDLP || 'yt-dlp', ['-f', 'best[ext=mp4][height<=480]/best[ext=mp4]', '-g', '--no-playlist', '--', id]);
    let out = '', t = setTimeout(() => { p.kill(); reject(new Error('yt-dlp timeout')); }, 20000);
    p.stdout.on('data', d => out += d);
    p.on('error', e => { clearTimeout(t); reject(e); });
    p.on('close', code => {
      clearTimeout(t);
      const url = out.split('\n')[0].trim();
      if (code === 0 && /^https?:/.test(url)) resolve({ url, mime: 'video/mp4' });
      else reject(new Error('yt-dlp failed'));
    });
  });
}

async function viaYtdl(id) {
  const info = await ytdl.getInfo(id);
  const audio = info.formats.filter(f => f.hasAudio && !f.hasVideo);
  const f = audio.filter(x => x.container === 'mp4').sort((a, b) => (b.audioBitrate || 0) - (a.audioBitrate || 0))[0]
         || ytdl.chooseFormat(info.formats, { filter: 'audioonly', quality: 'highestaudio' });
  if (!f || !f.url) throw new Error('ytdl: no audio format');
  return { url: f.url, mime: f.mimeType ? f.mimeType.split(';')[0] : 'audio/' + (f.container || 'mp4') };
}

function viaYtdlp(id) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.env.YTDLP || 'yt-dlp', ['-f', 'bestaudio[ext=m4a]/bestaudio', '-g', '--no-playlist', '--', id]);
    let out = '', t = setTimeout(() => { p.kill(); reject(new Error('yt-dlp timeout')); }, 20000);
    p.stdout.on('data', d => out += d);
    p.on('error', e => { clearTimeout(t); reject(e); });                 // not installed
    p.on('close', code => {
      clearTimeout(t);
      const url = out.split('\n')[0].trim();
      if (code === 0 && /^https?:/.test(url)) resolve({ url, mime: /mime=audio%2Fwebm/.test(url) ? 'audio/webm' : 'audio/mp4' });
      else reject(new Error('yt-dlp failed'));
    });
  });
}

function resolve(id, fresh, kind) {
  const key = (kind === 'video' ? 'v:' : '') + id;                // the video file and the audio file of one song are cached apart
  const hit = cache.get(key);
  if (!fresh && hit && hit.exp > Date.now()) return Promise.resolve(hit);
  if (inflight.has(key)) return inflight.get(key);
  const fns = kind === 'video' ? [viaYoutubeiVideo, viaYtdlVideo, viaYtdlpVideo] : [viaYoutubei, viaYtdl, viaYtdlp];
  const job = (async () => {
    let err;
    for (const fn of fns) {
      try {
        const r = await fn(id);
        const m = /[?&]expire=(\d+)/.exec(r.url);
        r.exp = Math.min(Date.now() + TTL, m ? +m[1] * 1000 - 60000 : Infinity);
        cache.set(key, r);
        if (cache.size > 300) cache.delete(cache.keys().next().value);
        return r;
      } catch (e) { if (!err) err = e; }                       // keep the first (most meaningful) reason
    }
    throw err || new Error('could not resolve');
  })().finally(() => inflight.delete(key));
  inflight.set(key, job);
  return job;
}

/* ---------------------------------------------------------------- proxy */
function corsHeaders(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Range, Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, OPTIONS');
  res.setHeader('Access-Control-Expose-Headers', 'Content-Length, Content-Range, Accept-Ranges, Content-Type');
  res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
}
function wantRange(h) {                                       // -> "bytes=a-b", never open-ended or larger than CHUNK
  const m = /^bytes=(\d*)-(\d*)$/.exec(h || '');
  if (!m || (m[1] === '' && m[2] === '')) return `bytes=0-${CHUNK - 1}`;
  if (m[1] === '') return h;                                  // suffix range: pass through
  const a = +m[1], b = m[2] === '' ? Infinity : +m[2];
  return `bytes=${a}-${Math.min(b, a + CHUNK - 1)}`;
}
const fail = (res, code, msg) => { if (!res.headersSent) { res.status(code).json({ success: false, msg }); } else res.destroy(); };

async function pipeUpstream(req, res, id, fresh, kind) {
  const r = await resolve(id, fresh, kind);
  const ctl = new AbortController();
  const stop = () => ctl.abort();
  res.on('close', stop);
  let up;
  try {
    up = await fetch(r.url, { headers: { Range: wantRange(req.headers.range), 'User-Agent': UA }, signal: ctl.signal, redirect: 'follow' });
  } catch (e) {
    if (ctl.signal.aborted) return;                           // the browser left (skipped / seeked): nothing to answer
    throw e;
  }
  if ((up.status === 403 || up.status === 404 || up.status === 410) && !fresh) {   // the URL expired or is blocked: look it up again, once
    cache.delete((kind === 'video' ? 'v:' : '') + id); try { ctl.abort(); } catch (e) {}
    res.off('close', stop);
    return pipeUpstream(req, res, id, true, kind);
  }
  if (up.status === 416) { res.setHeader('Content-Range', up.headers.get('content-range') || 'bytes */0'); return res.status(416).end(); }
  if (!up.ok && up.status !== 206) throw new Error('upstream ' + up.status);

  const h = { 'Content-Type': r.mime || up.headers.get('content-type') || (kind === 'video' ? 'video/mp4' : 'audio/mp4'), 'Accept-Ranges': 'bytes', 'Cache-Control': 'private, max-age=3600' };
  const cr = up.headers.get('content-range'), cl = up.headers.get('content-length');
  if (cr) h['Content-Range'] = cr;
  if (cl) h['Content-Length'] = cl;
  res.writeHead(up.status === 206 || cr ? 206 : 200, h);
  if (req.method === 'HEAD') { ctl.abort(); return res.end(); }

  const body = Readable.fromWeb(up.body);
  body.on('error', e => { if (!ctl.signal.aborted) console.error('stream body:', id, e.message); res.destroy(); });
  body.pipe(res);
}

/* /api/stream/check?videoId=...  : open it in a browser to see which step fails (shows no secrets) */
async function check(id) {
  const out = { node: process.version, videoId: id, resolvers: [], upstream: null };
  let first = null;
  for (const [name, fn] of [['youtubei.js', viaYoutubei], ['ytdl-core', viaYtdl], ['yt-dlp', viaYtdlp]]) {
    const t0 = Date.now();
    try {
      const r = await fn(id);
      out.resolvers.push({ name, ok: true, ms: Date.now() - t0, mime: r.mime, host: new URL(r.url).host });
      if (!first) first = r;
    } catch (e) { out.resolvers.push({ name, ok: false, ms: Date.now() - t0, error: String(e.message || e).slice(0, 200) }); }
  }
  if (first) {
    try {
      const up = await fetch(first.url, { headers: { Range: 'bytes=0-1', 'User-Agent': UA } });
      out.upstream = { status: up.status, contentRange: up.headers.get('content-range') };
    } catch (e) { out.upstream = { error: String(e.message || e).slice(0, 200) }; }
  }
  out.verdict = !first ? 'No resolver could find the audio (YouTube is probably blocking this server, or the libraries are out of date).'
    : out.upstream && (out.upstream.status === 206 || out.upstream.status === 200) ? 'OK: this server can stream this song.'
    : 'Found the audio but YouTube refused the download from this server (status ' + (out.upstream && out.upstream.status) + ').';
  return out;
}

module.exports = function mount(app) {
  app.get('/api/stream/check', async (req, res) => {
    corsHeaders(res);
    const id = String(req.query.videoId || 'dQw4w9WgXcQ');
    if (!ID_RE.test(id)) return fail(res, 400, 'videoId must be an 11 character YouTube id');
    try { res.json(await check(id)); } catch (e) { fail(res, 500, String(e.message || e)); }
  });
  /* GET /api/video?videoId=XXXXXXXXXXX : the picture + sound of a song as one MP4, so the page can float it with Picture in Picture */
  app.options('/api/video', (_req, res) => { corsHeaders(res); res.status(204).end(); });
  app.get('/api/video', async (req, res) => {
    corsHeaders(res);
    const id = String(req.query.videoId || '');
    if (!ID_RE.test(id)) return fail(res, 400, 'videoId must be an 11 character YouTube id');
    if (open >= MAX_OPEN) return fail(res, 503, 'busy, try again');
    open++; res.on('close', () => { open--; });
    try {
      await pipeUpstream(req, res, id, false, 'video');
    } catch (e) {
      console.error('/api/video', id, e.message);
      fail(res, /no video/i.test(e.message) ? 404 : 502, 'could not stream this video');
    }
  });
  app.options('/api/stream', (_req, res) => { corsHeaders(res); res.status(204).end(); });
  app.get('/api/stream', async (req, res) => {
    corsHeaders(res);
    const id = String(req.query.videoId || '');
    if (!ID_RE.test(id)) return fail(res, 400, 'videoId must be an 11 character YouTube id');
    if (open >= MAX_OPEN) return fail(res, 503, 'busy, try again');
    open++; res.on('close', () => { open--; });
    try {
      await pipeUpstream(req, res, id, false);
    } catch (e) {
      console.error('/api/stream', id, e.message);
      fail(res, /no audio/i.test(e.message) ? 404 : 502, 'could not stream this video');
    }
  });
};
