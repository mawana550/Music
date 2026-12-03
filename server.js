const express = require('express');
const cors = require('cors');
const puppeteer = require('puppeteer');
const path = require('path');
const ytm = require('./ytm');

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
