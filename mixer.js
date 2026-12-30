/* What do DJs play after this song? Reads tracklists in YouTube DJ mix descriptions and picks a follower that is in your list. */
(() => {
const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) || d; } catch (e) { return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const DB = load('adjMixes', {}), LIMIT = 30;                     /* new searches per day, to protect the YouTube quota */
const norm = s => String(s || '').toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const clean = s => String(s || '').replace(/[\(\[【].*?[\)\]】]/g, ' ').split('|')[0]
  .replace(/\b(official|music video|video|audio|lyrics?|visuali[sz]er|hd|4k)\b/gi, ' ')
  .replace(/\b(ft|feat)\b\.?.*$/i, '').replace(/\s+/g, ' ').trim();
function names(t) {
  const p = String(t.title || '').split(/\s[-–—]\s/);
  return p.length > 1 ? { a: clean(p[0]), s: clean(p[1]) } : { a: clean(String(t.ch || '').replace(/ - Topic$|VEVO$/i, '')), s: clean(t.title) };
}
/* does a tracklist line name this song? title AND artist, so two songs called the same are not confused */
function isSong(line, t) {
  const l = norm(line), n = names(t), s = norm(n.s), a = norm(n.a.split(/,|&| x /i)[0]);
  return s.length > 2 && a.length > 1 && l.includes(s) && l.includes(a);
}
/* lines that start with a time or a track number */
const tracklist = d => String(d || '').split('\n')
  .map(x => x.match(/^\s*(?:[\[\(]?(?:\d{1,2}:)?\d{1,2}:\d{2}[\]\)]?|\d{1,3}[.)])\s*[-–|]?\s*(.{5,})$/))
  .filter(Boolean).map(m => m[1].trim());
function after(descs, t) {
  const out = [];
  for (const d of descs) {
    const l = tracklist(d), i = l.findIndex(x => isSong(x, t));
    if (i >= 0) out.push(...l.slice(i + 1, i + 3).map((x, k) => ({ line: x, w: k ? 1 : 3 })));   /* the very next song counts most */
  }
  return out;
}
async function lookup(t) {
  if (DB[t.id]) return DB[t.id].f;
  const day = new Date().toDateString(), use = load('adjMixUse', {});
  const n = use.day === day ? use.n : 0;
  if (n >= LIMIT) return null;
  save('adjMixUse', { day, n: n + 1 });
  const x = names(t);
  const r = await yt('search?part=snippet&type=video&maxResults=25&q=' + encodeURIComponent(x.a + ' ' + x.s + ' DJ mix tracklist'));
  const ids = (r.items || []).map(v => v.id && v.id.videoId).filter(Boolean);
  const v = ids.length ? await yt('videos?part=snippet&id=' + ids.join(',')) : { items: [] };
  const f = after((v.items || []).map(i => i.snippet.description), t);
  DB[t.id] = { f, at: Date.now() };
  const k = Object.keys(DB); if (k.length > 400) k.slice(0, 100).forEach(i => delete DB[i]);
  save('adjMixes', DB);
  return f;
}
let done = '', busy = false;
setInterval(async () => {
  if (busy || typeof queue === 'undefined' || (typeof djOn !== 'undefined' && !djOn) || pre) return;
  const cur = queue[idx];
  if (!cur || done === cur.id || !window.djForceNext) return;
  busy = true; done = cur.id;
  try {
    const f = await lookup(cur);
    if (f && f.length && queue[idx] === cur && !pre) {
      let best = null, top = 0;
      for (const t of queue.slice(idx + 1)) {
        const w = f.reduce((sum, c) => sum + (isSong(c.line, t) ? c.w : 0), 0);
        if (w > top) { top = w; best = t; }
      }
      if (best && window.djForceNext(best)) say('DJ mixes play “' + names(best).s + '” after this one', [], 4000);
    }
  } catch (e) { done = ''; await new Promise(ok => setTimeout(ok, 60000)); }
  busy = false;
}, 4000);
window.djMixes = { after, isSong };
})();
