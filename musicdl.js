/* musicdl.js (server side): lets the app save a music-catalog song as a file even when the music host blocks
 * direct downloads from the browser.   GET /music/download?url=…&name=…
 * Only files on the catalog music hosts are accepted. Nothing is saved to disk. */
const HOSTS = {
  'maasokulutimbe.b-cdn.net': '/music/',
  'www.howwe.ug': '/_fxs_/_upls_/_sngs_/',
};

module.exports = function (app) {
  app.get('/music/download', async (req, res) => {
    let u;
    try { u = new URL(String(req.query.url || '')); } catch (e) { return res.status(400).json({ error: 'bad url' }); }
    const prefix = HOSTS[u.hostname];
    if (u.protocol !== 'https:' || !prefix || !u.pathname.startsWith(prefix)) return res.status(400).json({ error: 'not a catalog file' });
    const ext = ((u.pathname.match(/\.(mp3|m4a|aac|ogg|wav)$/i) || [0, 'mp3'])[1]).toLowerCase();
    const base = String(req.query.name || 'song').replace(/\.(mp3|m4a|aac|ogg|wav)$/i, '').replace(/[\\/:*?"<>|\r\n\t]/g, '-').trim().slice(0, 160) || 'song';
    try {
      const up = await fetch(u.href);
      if (!up.ok || !up.body) return res.status(502).json({ error: 'music host answered ' + up.status });
      res.setHeader('Content-Type', ext === 'm4a' ? 'audio/mp4' : 'audio/mpeg');
      res.setHeader('Content-Disposition', `attachment; filename="${base.replace(/[^\x20-\x7e]/g, '_')}.${ext}"; filename*=UTF-8''${encodeURIComponent(base + '.' + ext)}`);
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
