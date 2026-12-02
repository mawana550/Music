const express = require('express');
const cors = require('cors');
const puppeteer = require('puppeteer');
const path = require('path');
const fs = require('fs');

const app = express();
app.use(cors());
app.use(express.json());

// Serve static files from the repository root
app.use(express.static(__dirname));

// --- CONFIG: EDIT THESE TO MATCH THE TARGET WEBSITE ---
const TARGET_SITE              = 'https://mp3juice.sc'; // (or whatever the main URL is)
const SEARCH_INPUT_SELECTOR    = 'input[type="text"]'; // You'll still need to check the search bar, but this is usually correct
const SEARCH_BUTTON_SELECTOR   = 'button[type="submit"]'; // Adjust if the search button looks different

// This grabs the first search result container
const FIRST_RESULT_SELECTOR    = '.result'; 

// This targets the MP3 download button inside that first result
const DOWNLOAD_BUTTON_SELECTOR = 'a[data-format="mp3"]'; 
const RESULT_WAIT_MS           = 15000;                 // Time to wait for results
const DOWNLOAD_WAIT_MS         = 60000;                 // Time to wait for file download
// ------------------------------------------------------

const PORT = process.env.PORT || 3000;
const DOWNLOAD_DIR = path.join(__dirname, 'downloads');

if (!fs.existsSync(DOWNLOAD_DIR)) {
  fs.mkdirSync(DOWNLOAD_DIR, { recursive: true });
}

let isBusy = false;

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.get('/health', (req, res) => {
  res.status(200).json({ ok: true });
});

app.post('/fetch', async (req, res) => {
  const { link } = req.body;
  if (!link || typeof link !== 'string' || !link.trim()) {
    return res.status(400).json({ error: 'link is required' });
  }

  if (isBusy) {
    return res.status(429).json({
      error: 'Server is busy processing another request. Try again shortly.'
    });
  }

  isBusy = true;
  let browser;

  try {
    browser = await puppeteer.launch({
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage'
      ]
    });

    const page = await browser.newPage();
    page.setDefaultTimeout(RESULT_WAIT_MS);

    await page.setRequestInterception(true);
    page.on('request', (request) => {
      const type = request.resourceType();
      if (type === 'image' || type === 'media' || type === 'font') {
        request.abort();
      } else {
        request.continue();
      }
    });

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

// Serve the downloaded file and delete it afterward to free ephemeral disk space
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
