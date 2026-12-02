const express = require('express');
const cors = require('cors');
const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json());

// --- CONFIG: EDIT THESE TO MATCH THE TARGET WEBSITE ---
const TARGET_SITE              = 'https://example.com'; // The website you want to search
const SEARCH_INPUT_SELECTOR    = '#searchBox';          // The search bar on that site
const SEARCH_BUTTON_SELECTOR   = '#searchButton';       // The search button on that site
const FIRST_RESULT_SELECTOR    = '.result:first-child'; // The container for the first search result
const DOWNLOAD_BUTTON_SELECTOR = '.downloadBtn';        // The download button inside the first result
const RESULT_WAIT_MS           = 15000;                 // Time to wait for results
const DOWNLOAD_WAIT_MS         = 60000;                 // Time to wait for file download
// ------------------------------------------------------

const PORT = process.env.PORT || 3000;
const DOWNLOAD_DIR = path.join(__dirname, 'downloads');

if (!fs.existsSync(DOWNLOAD_DIR)) {
  fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });
}

// Prevent overlapping browser launches from exceeding Render memory limits
let isBusy = false;

app.get('/health', (req, res) => {
  res.status(200).json({ ok: true });
});

app.post('/fetch', async (req, res) => {
  const { link } = req.body;
  if (!link || typeof link !== 'string') {
    return res.status(400).json({ error: 'link is required' });
  }

  if (isBusy) {
    return res.status(429).json({ error: 'Server is busy processing another request. Try again shortly.' });
  }

  isBusy = true;
  let browser;

  try {
    browser = await puppeteer.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--no-zygote',
        '--single-process'
      ]
    });

    const page = await browser.newPage();
    page.setDefaultTimeout(RESULT_WAIT_MS);

    // Block heavy non-essential assets to save memory and speed up page loads
    await page.setRequestInterception(true);
    page.on('request', (request) => {
      const type = request.resourceType();
      if (type === 'image' || type === 'media' || type === 'font') {
        request.abort();
      } else {
        request.continue();
      }
    });

    // Tell Chromium where to save downloaded files
    const client = await page.createCDPSession();
    await client.send('Page.setDownloadBehavior', {
      behavior: 'allow',
      downloadPath: DOWNLOAD_DIR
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

    // Snapshot existing files before clicking download
    const beforeFiles = new Set(fs.readdirSync(DOWNLOAD_DIR));

    // 6. Click the download button
    await downloadBtn.click();

    // 7. Wait for the new file to finish downloading
    const filePath = await waitForNewDownload(DOWNLOAD_DIR, beforeFiles, DOWNLOAD_WAIT_MS);
    const fileName = path.basename(filePath);

    // 8. Send the download URL back to the frontend
    res.json({
      success: true,
      file: fileName,
      downloadUrl: `/download/${encodeURIComponent(fileName)}`
    });
  } catch (err) {
    console.error('Fetch error:', err);
    res.status(500).json({ error: err.message || 'Failed to fetch file' });
  } finally {
    if (browser) {
      await browser.close().catch(() => {});
    }
    isBusy = false;
  }
});

// Serve the downloaded file and remove it afterward to keep container disk clean
app.get('/download/:file', (req, res) => {
  const safeName = path.basename(req.params.file);
  const filePath = path.join(DOWNLOAD_DIR, safeName);

  if (!fs.existsSync(filePath)) {
    return res.status(404).send('Not found');
  }

  res.download(filePath, safeName, (err) => {
    if (err && !res.headersSent) {
      res.status(500).send('Error downloading file');
    }
    fs.unlink(filePath, () => {});
  });
});

// Helper: Wait for a brand-new completed file in DOWNLOAD_DIR
function waitForNewDownload(dir, beforeFiles, timeout = 60000) {
  return new Promise((resolve, reject) => {
    const start = Date.now();

    const interval = setInterval(() => {
      const entries = fs.readdirSync(dir);
      const completedFiles = entries.filter(
        (f) =>
          !beforeFiles.has(f) &&
          !f.endsWith('.crdownload') &&
          !f.endsWith('.tmp')
      );

      if (completedFiles.length > 0) {
        clearInterval(interval);
        resolve(path.join(dir, completedFiles[0]));
      } else if (Date.now() - start > timeout) {
        clearInterval(interval);
        reject(new Error('Download timed out'));
      }
    }, 500);
  });
}

app.listen(PORT, () => {
  console.log(`Download server running on port ${PORT}`);
});
