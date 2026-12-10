/* musicdl.js (server side): lets MP3 mode save a catalog MP3 as a file even when the music host blocks
 * direct downloads from the browser.   GET /music/download?url=…&name=…
 * Only files on the catalog music host are accepted. Nothing is saved to disk. */
const HOST = 'maasokulutimbe.b-cdn.net';

module.exports = function (app) {
  app.get('/music/download', async (req, res) => {
    let u;
    try { u = new URL(String(req.query.url || '')); } catch (e) { return res.status(400).json({ error: 'bad url' }); }
    if (u.protocol !== 'https:' || u.hostname !== HOST || !u.pathname.startsWith('/music/')) return res.status(400).json({ error: 'not a catalog file' });
    const base = String(req.query.name || 'song').replace(/[\\/:*?"<>|\r\n\t]/g, '-').trim().slice(0, 160) || 'song';
    try {
      const up = await fetch(u.href);
      if (!up.ok || !up.body) return res.status(502).json({ error: 'music host answered ' + up.status });
      res.setHeader('Content-Type', 'audio/mpeg');
      res.setHeader('Content-Disposition', `attachment; filename="${base.replace(/[^\x20-\x7e]/g, '_')}.mp3"; filename*=UTF-8''${encodeURIComponent(base + '.mp3')}`);
      const len = up.headers.get('content-length'); if (len) res.setHeader('Content-Length', len);
      const stream = require('stream').Readable.fromWeb(up.body);
      req.on('close', () => { try { stream.destroy(); } catch (e) {} });
      stream.on('error', () => res.destroy());
      stream.pipe(res);
    } catch (e) {
      console.error('music download:', e.message);
      if (!res.headersSent) res.status(502).json({ error: e.message });
    }
  });
};
