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
// ------------------------------------------------------

const DOWNLOAD_DIR = path.join(__dirname, 'downloads');
if (!fs.existsSync(DOWNLOAD_DIR)) fs.mkdirSync(DOWNLOAD_DIR);

app.post('/fetch', async (req, res) => {
  const { link } = req.body;
  if (!link) return res.status(400).json({ error: 'link is required' });

  let browser;
  try {
    browser = await puppeteer.launch({ headless: 'new' }); // Change to false to watch it work
    const page = await browser.newPage();
    
    // Tell Puppeteer where to save downloads
    const client = await page.createCDPSession();
    await client.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: DOWNLOAD_DIR });

    // 1. Go to the target site
    await page.goto(TARGET_SITE, { waitUntil: 'networkidle2' });

    // 2. Type the link into the search bar
    await page.waitForSelector(SEARCH_INPUT_SELECTOR);
    await page.click(SEARCH_INPUT_SELECTOR, { clickCount: 3 });
    await page.keyboard.press('Backspace');
    await page.type(SEARCH_INPUT_SELECTOR, link);

    // 3. Click search
    await page.click(SEARCH_BUTTON_SELECTOR);

    // 4. Wait for the first result to appear
    await page.waitForSelector(FIRST_RESULT_SELECTOR, { timeout: RESULT_WAIT_MS });

    // 5. Find the download button inside the first result
    const downloadBtn = await page.waitForSelector(
      `${FIRST_RESULT_SELECTOR} ${DOWNLOAD_BUTTON_SELECTOR}`,
      { timeout: RESULT_WAIT_MS }
    );

    // Start watching for the new file before we click
    const downloadPromise = waitForNewDownload(DOWNLOAD_DIR, 60000);
    
    // 6. Click the download button
    await downloadBtn.click();

    // 7. Wait for the file to finish downloading
    const filePath = await downloadPromise;
    const fileName = path.basename(filePath);

    // 8. Send the download URL back to the frontend
    res.json({ success: true, file: fileName, downloadUrl: `/download/${encodeURIComponent(fileName)}` });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: err.message });
  } finally {
    if (browser) await browser.close();
  }
});

// Serve the downloaded file back to the user
app.get('/download/:file', (req, res) => {
  const filePath = path.join(DOWNLOAD_DIR, req.params.file);
  if (!fs.existsSync(filePath)) return res.status(404).send('Not found');
  res.download(filePath);
});

// Helper: Wait for a new file to appear in the folder
function waitForNewDownload(dir, timeout = 60000) {
  const before = new Set(fs.readdirSync(dir));
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const interval = setInterval(() => {
      const newFiles = fs.readdirSync(dir).filter(f => !before.has(f) && !f.endsWith('.crdownload'));
      if (newFiles.length > 0) {
        clearInterval(interval);
        resolve(path.join(dir, newFiles[0]));
      } else if (Date.now() - start > timeout) {
        clearInterval(interval);
        reject(new Error('Download timed out'));
      }
    }, 500);
  });
}

app.listen(3000, () => console.log('Download server running on http://localhost:3000'));
