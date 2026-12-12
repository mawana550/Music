/* server.js — Auto DJ backend.
 *
 *   GET  /                     → index.html
 *   GET  /health               → liveness check
 *   GET  /radio?v=…&pages=…    → YouTube Music radio via ./ytm
 *   GET  /info?url=…           → metadata (title, artist, thumbnail)
 *   GET  /stream/:videoId      → audio playback with range/seek support
 *   GET  /download/:videoId    → YouTube download (no longer used by the app; downloads now come from the catalog)
 *   GET  /download/:videoId?raw=1 → native webm/m4a (no ffmpeg needed)
 *
 * Nothing is written to disk. Audio is piped through memory.
 */
const express   = require('express');
const cors      = require('cors');
const path      = require('path');
const { spawn } = require('child_process');
const ytdl      = require('@distube/ytdl-core');   // v4 API
const ytm       = require('./ytm');

const app = express();
try{app.use(require('compression')())}catch(e){}      // gzip: songs lists and scripts download about 70 % smaller (optional package)
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

require('./musicdl')(app);               // /music/download (saves a catalog song as a file)
require('./stream')(app);                // /api/stream?videoId=…  (audio proxy for the <audio> decks)

const PORT = process.env.PORT || 3000;

/* ================================================================ static / health */
app.get('/', (_req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

/* ================================================================ /radio */
app.get('/radio', async (req, res) => {
  const v = String(req.query.v || '');
  if (!/^[\w-]{11}$/.test(v)) return res.status(400).json({ error: 'bad video id' });
  try {
    res.json({ items: await ytm.radio(v, Math.min(5, +req.query.pages || 3)) });
  } catch (e) {
    console.error('Radio error:', e.message);
    res.status(502).json({ error: e.message });
  }
});

/* ================================================================ helpers */
function safeName(title, ext) {
  const base = (title || 'audio')
    .replace(/[\\/:*?"<>|\r\n\t]/g, '-')
    .trim()
    .slice(0, 180) || 'audio';
  const ascii = base.replace(/[^\x20-\x7e]/g, '_');
  const utf8  = encodeURIComponent(`${base}.${ext}`);
  return { ascii: `${ascii}.${ext}`, utf8 };
}
function setAttachment(res, title, ext, mime) {
  const f = safeName(title, ext);
  res.setHeader('Content-Type', mime);
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${f.ascii}"; filename*=UTF-8''${f.utf8}`
  );
}
function pickAudio(info) {
  return ytdl.chooseFormat(info.formats, {
    filter: 'audioonly',
    quality: 'highestaudio',
  });
}

/* ================================================================ /info */
app.get('/info', async (req, res) => {
  const { url } = req.query;
  if (!url) return res.status(400).json({ success: false, msg: 'url required' });
  try {
    const videoId = ytdl.getURLVideoID(url);
    const info    = await ytdl.getInfo(videoId);
    const d       = info.videoDetails;
    const thumbs  = (d.thumbnail && d.thumbnail.thumbnails) || [];
    return res.json({
      success: true,
      data: {
        videoId,
        title:  d.title,
        author: d.author && d.author.name,
        thumbnail: thumbs.length ? thumbs[thumbs.length - 1].url : null,
      },
    });
  } catch (err) {
    console.error('getInfo:', err.message);
    return res.status(500).json({ success: false, msg: 'Failed to get video info' });
  }
});

/* ================================================================ /stream/:videoId */
app.get('/stream/:videoId', async (req, res) => {
  const { videoId } = req.params;
  if (!ytdl.validateID(videoId))
    return res.status(400).json({ success: false, msg: 'Invalid videoId' });

  let source;
  try {
    const info   = await ytdl.getInfo(videoId);
    const format = pickAudio(info);
    if (!format) return res.status(404).end();

    const size  = parseInt(format.contentLength, 10);
    const range = req.headers.range;

    if (range && !isNaN(size)) {
      const [a, b] = range.replace(/bytes=/, '').split('-');
      const start  = parseInt(a, 10);
      const end    = b ? parseInt(b, 10) : size - 1;

      if (isNaN(start) || start >= size) {
        res.setHeader('Content-Range', `bytes */${size}`);
        return res.status(416).end();
      }
      const realEnd = Math.min(end, size - 1);

      res.writeHead(206, {
        'Content-Type':   `audio/${format.container}`,
        'Content-Range':  `bytes ${start}-${realEnd}/${size}`,
        'Content-Length': realEnd - start + 1,
        'Accept-Ranges':  'bytes',
      });
      source = ytdl.downloadFromInfo(info, { format, range: { start, end: realEnd } });
    } else {
      res.writeHead(200, {
        'Content-Type':   `audio/${format.container}`,
        'Content-Length': isNaN(size) ? undefined : size,
        'Accept-Ranges':  'bytes',
      });
      source = ytdl.downloadFromInfo(info, { format });
    }

    source.on('error', (e) => {
      console.error('stream error:', e.message);
      if (!res.headersSent) res.status(500).end();
      else res.destroy();
    });
    req.on('close', () => { try { source.destroy(); } catch (e) {} });
    source.pipe(res);
  } catch (err) {
    console.error('stream:', err.message);
    try { if (source) source.destroy(); } catch (e) {}
    if (!res.headersSent) res.status(500).end();
  }
});

/* ================================================================ /download/:videoId  →  MP3 */
app.get('/download/:videoId', async (req, res) => {
  const { videoId } = req.params;
  const wantRaw     = req.query.raw === '1';

  if (!ytdl.validateID(videoId))
    return res.status(400).json({ error: 'Invalid video ID' });

  let source;
  try {
    const info   = await ytdl.getInfo(videoId);
    const format = pickAudio(info);
    if (!format) return res.status(404).json({ error: 'No audio format found' });

    const title     = info.videoDetails.title || 'audio';
    const container = format.container || 'webm';
    source          = ytdl.downloadFromInfo(info, { format });

    /* -------- ?raw=1 → native container, no ffmpeg needed -------- */
    if (wantRaw) {
      setAttachment(res, title, container, `audio/${container}`);
      const size = parseInt(format.contentLength, 10);
      if (!isNaN(size)) res.setHeader('Content-Length', size);

      source.on('error', (e) => {
        console.error('download raw:', e.message);
        if (!res.headersSent) res.status(500).end();
        else res.destroy();
      });
      req.on('close', () => { try { source.destroy(); } catch (e) {} });
      source.pipe(res);
      return;
    }

    /* -------- default → real MP3 via ffmpeg -------- */
    setAttachment(res, title, 'mp3', 'audio/mpeg');

    const ff = spawn('ffmpeg', [
      '-hide_banner', '-loglevel', 'error',
      '-i', 'pipe:0',
      '-vn',
      '-acodec', 'libmp3lame',
      '-q:a', '2',
      '-f', 'mp3',
      'pipe:1',
    ]);

    ff.on('error', (e) => {
      console.error('ffmpeg error:', e.message);
      if (!res.headersSent) {
        res.status(500).json({
          error:
            'MP3 transcoder (ffmpeg) is not installed on this server. ' +
            'Install ffmpeg, or add ?raw=1 to the URL to get the native audio file.',
        });
      } else {
        res.destroy();
      }
    });

    source.on('error', (e) => {
      console.error('source error:', e.message);
      try { ff.kill('SIGKILL'); } catch (x) {}
      if (!res.headersSent) res.status(500).end();
      else res.destroy();
    });

    req.on('close', () => {
      try { source.destroy(); } catch (e) {}
      try { ff.kill('SIGKILL'); }   catch (e) {}
    });

    source.pipe(ff.stdin);
    ff.stdout.pipe(res);
  } catch (err) {
    console.error('download:', err.message);
    try { if (source) source.destroy(); } catch (e) {}
    if (!res.headersSent) res.status(500).json({ error: err.message });
  }
});

/* ================================================================ start */
app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
