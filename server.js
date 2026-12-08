const express = require('express');
const cors = require('cors');
const puppeteer = require('puppeteer');
const path = require('path');
const ytm = require('./ytm');
// ytdl-core itself is abandoned and breaks often; @distube/ytdl-core is the maintained fork (falls back to the old one if that is what is installed)
const ytdl = (() => { try { return require('@distube/ytdl-core'); } catch (e) { return require('ytdl-core'); } })();

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(__dirname));

// --- CONFIG ---
const TARGET_SITE              = 'https://mp3juice.sc'; 
const SEARCH_INPUT_SELECTOR    = 'input[type="text"]'; 
const SEARCH_BUTTON_SELECTOR   = 'button[type="submit"]'; 
const FIRST_RESULT_SELECTOR    = '.result'; 
const DOWNLOAD_BUTTON_SELECTOR = 'a[data-format="mp3"]'; 
const RESULT_WAIT_MS           = 20000; 
// --------------

const PORT = process.env.PORT || 3000;
let isBusy = false;

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/health', (req, res) => {
  res.status(200).json({ ok: true });
});

// YouTube Music radio for a song: GET /radio?v=VIDEOID&pages=3  ->  { items:[{id,title,artists,ch,sec,type}] }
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


// ---- Audio stream for lock-screen playback: GET /stream/VIDEOID  (plays in a normal <audio> tag, supports Range requests) ----
const fmtCache = new Map();
async function audioFormat(id) {
  const hit = fmtCache.get(id);
  if (hit && Date.now() - hit.t < 20 * 60 * 1000) return hit.f;
  const info = await ytdl.getInfo(id);
  const audio = info.formats.filter(f => f.hasAudio && !f.hasVideo);
  const m4a = audio.filter(f => f.container === 'mp4' || /mp4a/.test(f.codecs || ''));     // iPhones cannot play webm/opus, so AAC (m4a) first
  const f = ytdl.chooseFormat(m4a.length ? m4a : audio, { quality: 'highestaudio' });
  fmtCache.set(id, { f, t: Date.now() });
  if (fmtCache.size > 200) fmtCache.delete(fmtCache.keys().next().value);
  return f;
}
app.get('/stream/:id', async (req, res) => {
  const id = req.params.id;
  if (!ytdl.validateID(id)) return res.status(400).send('bad video id');
  try {
    const f = await audioFormat(id);
    const total = +f.contentLength || 0;
    const headers = { 'Content-Type': (f.mimeType || 'audio/mp4').split(';')[0], 'Accept-Ranges': total ? 'bytes' : 'none', 'Cache-Control': 'no-store' };
    let start = 0, end = total - 1, status = 200;
    const m = total && req.headers.range ? /bytes=(\d*)-(\d*)/.exec(req.headers.range) : null;
    if (m) {
      start = m[1] ? +m[1] : 0;
      end = m[2] ? Math.min(+m[2], total - 1) : total - 1;
      if (start > end || start >= total) return res.status(416).set('Content-Range', 'bytes */' + total).end();
      status = 206;
      headers['Content-Range'] = `bytes ${start}-${end}/${total}`;
    }
    if (total) headers['Content-Length'] = end - start + 1;
    res.writeHead(status, headers);
    const opts = { format: f, dlChunkSize: 0 };
    if (status === 206) opts.range = { start, end };
    const s = ytdl(id, opts);
    s.on('error', e => { console.error('Stream error:', e.message); res.destroy(); });
    req.on('close', () => s.destroy());
    s.pipe(res);
  } catch (e) {
    console.error('Stream failed:', e.message);
    if (!res.headersSent) res.status(502).send('stream failed'); else res.destroy();
  }
});

app.post('/fetch', async (req, res) => {
  const { link } = req.body;
  if (!link || typeof link !== 'string' || !link.trim()) {
    return res.status(400).json({ error: 'link is required' });
  }

  if (isBusy) {
    return res.status(429).json({ error: 'Server is busy. Try again shortly.' });
  }

  isBusy = true;
  let browser;

  try {
    browser = await puppeteer.launch({
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--single-process',
        '--disable-gpu'
      ]
    });

    const page = await browser.newPage();
    
    // Spoof a real user so we don't get blocked
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36');
    page.setDefaultTimeout(RESULT_WAIT_MS);

    // Block images/fonts to make it load lightning fast
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      const type = request.resourceType();
      if (type === 'image' || type === 'media' || type === 'font') {
        request.abort();
      } else {
        request.continue();
      }
    });

    // 1. Go to the target site
    await page.goto(TARGET_SITE, { waitUntil: 'domcontentloaded' });

    // 2. Type the link into the search bar
    await page.waitForSelector(SEARCH_INPUT_SELECTOR);
    await page.click(SEARCH_INPUT_SELECTOR, { clickCount: 3 });
    await page.keyboard.press('Backspace');
    await page.type(SEARCH_INPUT_SELECTOR, link.trim());

    // 3. Click search
    await page.click(SEARCH_BUTTON_SELECTOR);

    // 4. Wait for the first result to appear
    await page.waitForSelector(FIRST_RESULT_SELECTOR, { timeout: RESULT_WAIT_MS });

    // 5. Find the download button inside the first result
    const downloadBtn = await page.waitForSelector(
      `${FIRST_RESULT_SELECTOR} ${DOWNLOAD_BUTTON_SELECTOR}`,
      { timeout: RESULT_WAIT_MS }
    );

    // 6. EXTRACT THE DIRECT URL INSTEAD OF CLICKING IT
    const directUrl = await page.evaluate(el => el.href, downloadBtn);

    if (!directUrl || directUrl === '#' || directUrl === '') {
      throw new Error('Could not find a valid download link.');
    }

    // 7. Send the URL back to the user
    res.json({
      success: true,
      url: directUrl
    });

  } catch (err) {
    console.error('Fetch error:', err.message);
    res.status(500).json({ error: 'Failed to find file. The site might be blocking the server.' });
  } finally {
    if (browser) await browser.close().catch(() => {});
    isBusy = false;
  }
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
