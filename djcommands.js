/* djcommands.js: typed orders for the DJ robot: block a style, bring it back, play a year, decade or style */
(() => {
const KINDS = {
  latin: [/latin|latino|reggaeton|salsa|bachata|m[eé]xican|urbano/i, /reggaeton|bachata|salsa|latino|bad bunny|karol g|daddy yankee|j balvin|shakira|maluma|ozuna|peso pluma|rauw|anuel|feid\b/i],
  indian: [/indian|bollywood|tamil|telugu|punjabi|hindi|kannada|malayalam|devotional/i, /[\u0900-\u0D7F]|bollywood|punjabi|hindi|tamil|telugu|kannada|t-series|zee music|saregama|music india|arijit|diljit|sidhu|badshah|chandan shetty/i]
};
const SAME = { spanish: 'latin', latino: 'latin', india: 'indian', hindi: 'indian', bollywood: 'indian' };
let blocked = [];
try { blocked = JSON.parse(localStorage.getItem('adjBlocked')) || []; } catch (e) {}
const save = () => { try { localStorage.setItem('adjBlocked', JSON.stringify(blocked)); } catch (e) {} };
const genres = new Map();
const isBlocked = t => blocked.some(k => {
  const [genre, words] = KINDS[k] || [null, null], text = t.title + ' ' + (t.ch || ''), g = genres.get(t.id) || '';
  return genre ? genre.test(g) || words.test(text) : (text + ' ' + g).toLowerCase().includes(k);
});
async function lookUp(t) {
  genres.set(t.id, '');
  try {
    const term = (t.title.replace(/\(.*?\)|\[.*?\]|\|.*$|official|video/gi, ' ') + ' ' + (t.ch || '').replace(/ - Topic|VEVO/i, '')).trim();
    const d = await (await fetch('https://itunes.apple.com/search?media=music&limit=1&term=' + encodeURIComponent(term))).json();
    genres.set(t.id, (d.results[0] || {}).primaryGenreName || '');
  } catch (e) {}
}
let skipped = '';
function sweep() {
  if (!blocked.length || !queue.length) return;
  const next = queue.slice(idx, idx + 10).find(t => !genres.has(t.id)); if (next) lookUp(next);
  let cut = 0;
  for (let i = queue.length - 1; i > idx; i--) if (isBlocked(queue[i])) { queue.splice(i, 1); cut++; }
  if (cut) { pre = null; render(); }
  const now = queue[idx];
  if (running && now && now.id !== skipped && queue[idx + 1] && isBlocked(now)) { skipped = now.id; document.getElementById('skip').click(); }
}
setInterval(sweep, 3000);

window.djCommand = text => {
  const s = text.toLowerCase().replace(/[.!?]+$/, '').replace(/^(hey |dj |please |can you )+/, '').replace(/ please$/, '').trim();
  const kind = w => SAME[w] || w;
  const al = s.match(/^(?:allow|bring back|unblock) (.+?)(?: music| songs)?(?: again)?$/);
  if (al && window.djRegion && djRegion.allow(al[1]) && !blocked.includes(kind(al[1]))) return al[1] + ' is allowed now.';
  if (/^(allow|play) (everything|all( music| styles)?)( again)?$/.test(s)) { blocked = []; save(); return 'All styles are allowed again.'; }
  let m = s.match(/^(?:allow|bring back|unblock) (.+?)(?: music| songs)?(?: again)?$/) || s.match(/^play (.+?)(?: music| songs)? again$/);
  if (m && blocked.includes(kind(m[1]))) { blocked = blocked.filter(k => k !== kind(m[1])); save(); return m[1] + ' is allowed again.'; }
  m = s.match(/^(?:stop playing|stop|no more|don'?t play|remove|block) (?:all )?(?:the )?(.+?)(?: music| songs?)?$/);
  if (m && !/^(music|song|songs|it|this|that|playing|the music)$/.test(m[1])) {
    const k = kind(m[1]); if (!blocked.includes(k)) blocked.push(k); save(); sweep();
    return 'No more ' + m[1] + ' music. Say “allow ' + m[1] + '” to bring it back.';
  }
  const r = parseList(s);
  if (!r) return null;
  if (r.thisArtist) { try { r.artist = names(queue[idx]).art || queue[idx].ch.replace(/ - Topic|VEVO/i, ''); } catch (e) {} if (!r.artist) return 'Play a song first, then ask for more by that artist.'; }
  playList(r);
  return 'Finding ' + label(r) + '…';
};

const GENRE = /^(afrobeats?|afro ?pop|afro ?swing|afro ?house|afro|amapiano|gengetone|bongo( flava)?|highlife|hip ?hop|rap|uk drill|drill|trap|r ?& ?b|rnb|r and b|dancehall|reggaeton|reggae|gospel|worship|pop|k-?pop|house|edm|rock|jazz|soul|lo-?fi|latin|country|zouk|rumba|lingala|old school|love|party|slow|chill|dance)$/;
function parseList(text) {
  const Y = new Date().getFullYear(), D = Math.floor(Y / 10) * 10;
  let s = text.replace(/^(could you |would you |i want (to hear )?|i need |let me hear |put on )/, 'play ');
  if (!/^(play|give)\b/.test(s) || / next$/.test(s)) return null;
  s = s.replace(/^(play|give)( me)?\b/, '').trim();
  let from = 0, to = 0, m;
  const take = (rx, a, b) => { const x = s.match(rx); if (!x || from) return; from = a(x); to = b ? b(x) : from; s = s.replace(rx, ' '); };
  take(/\b(of |from |for |in )?(this|the) year'?s?\b/, () => Y);
  take(/\b(of |from |for |in )?last year'?s?\b/, () => Y - 1);
  take(/\b(of |from |for |in )?(this|the) decade'?s?\b/, () => D, () => D + 9);
  take(/\b(of |from |for |in )?(the )?last decade\b/, () => D - 10, () => D - 1);
  take(/\b(of |from |for |in )?(the )?(19|20)?(\d0)'?s\b/, x => +((x[3] || (+x[4] <= D % 100 ? '20' : '19')) + x[4]), x => +((x[3] || (+x[4] <= D % 100 ? '20' : '19')) + x[4]) + 9);
  if (/\b(songs?|music|hits|of|from|in)\b/.test(s)) take(/\b(of |from |in )?((?:19|20)\d\d)\b/, x => +x[2]);
  const fresh = /\b(latest|newest|new)\b/.test(s);
  const listy = !!from || /\b(songs|music|hits)\b/.test(s);
  s = s.replace(/\b(songs?|music|hits|some|the|best|top|latest|newest|new|please|works)\b/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/^((of|from|by|for|a) )+/, '').replace(/( (of|from|by|for))+$/, '').trim();
  if (fresh && !from && (GENRE.test(s) || !s)) from = to = Y;
  const r = { from, to, style: '', artist: '' };
  if (/^(this|that|the same) (artist|singer|guy|person|one)$/.test(s)) { r.thisArtist = true; return r; }
  const by = s.match(/^(.+?) (?:songs )?by (.+)$/);
  if (by && GENRE.test(by[1])) { r.style = by[1]; r.artist = by[2]; return r; }
  if (GENRE.test(s)) r.style = s;
  else if (s) {
    if (!listy) return null;                                   /* a specific song: the normal request handles it */
    const g = s.split(' '), last = g[g.length - 1];
    if (g.length > 1 && GENRE.test(last)) { r.style = last; r.artist = g.slice(0, -1).join(' '); } else r.artist = s;
  }
  return r.style || r.artist || r.from ? r : null;
}
const label = r => [r.artist, r.style, 'songs', !r.from ? '' : r.from === r.to ? 'from ' + r.from : 'from the ' + r.from + 's'].filter(Boolean).join(' ');

async function playList(r) {
  const tell = m => { try { window.djRobot.say(m, 6000); } catch (e) {} };
  try {
    const who = [r.artist, r.style].filter(Boolean).join(' '), when = !r.from ? [''] : r.from === r.to ? [String(r.from)] : [r.from + 's', String(Math.min(r.to, new Date().getFullYear())), String(r.from + 3)];
    const qs = when.flatMap(w => [(who + ' ' + w + ' songs').trim(), (who + ' ' + w + ' hits').trim()]).map(q => q.replace(/\s+/g, ' '));
    const find = window.smartSearch || search;
    const res = await Promise.all(qs.map(q => find(q, 20).catch(() => [])));
    const seen = new Set();
    let list = [];
    for (let i = 0; i < 20; i++) res.forEach(a => { const t = a[i]; if (t && !seen.has(t.id)) { seen.add(t.id); list.push(t); } });
    if (r.artist) { const words = r.artist.toLowerCase().split(' '); list = list.filter(t => { const h = (t.title + ' ' + t.ch).toLowerCase(); return words.every(w => h.includes(w)); }); }
    if (r.from && window.djEra) {                              /* drop songs known to be from other years */
      try { await djEra.ensure(list.map(t => t.id)); } catch (e) {}
      const fit = list.filter(t => { const y = djEra.year(t); return y >= r.from && y <= r.to; }), unknown = list.filter(t => djEra.year(t) == null);
      list = fit.length >= 8 ? fit : fit.concat(unknown);
    }
    if (!list.length) return tell('I found no ' + label(r) + '. Try other words.');
    try { window.djLock && djLock.clear(); } catch (e) {}
    if (window.djRegion) list.slice(0, 40).forEach(djRegion.keep);   /* you asked for these */
    setQueue(list.slice(0, 40));
    radioOn = false;                                           /* stay on what was asked for */
    tell('Playing ' + label(r) + '.');
  } catch (e) { tell('The search did not work. Try again in a moment.'); }
}

/* which results should the person choose between? One = sure. Up to three = not sure. */
window.djChoices = (q, items) => {
  const n = v => String(v || '').toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[\(\[].*?[\)\]]/g, ' ').replace(/\b(feat|ft)\b.*$/, ' ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const want = n(q).split(' ').filter(w => w && !['by', 'the', 'a', 'song'].includes(w));
  const parts = t => { const p = t.title.split(/\s[-–]\s/); return { art: n((p.length > 1 ? p[0] : '') + ' ' + String(t.ch || '').replace(/ - Topic|VEVO|Official/ig, '')), name: n(p.length > 1 ? p.slice(1).join(' ') : p[0]) }; };
  const seen = new Set(), list = [];
  for (const t of items) { const p = parts(t), k = p.name + '|' + p.art.split(' ')[0]; if (!seen.has(k)) { seen.add(k); list.push({ t, p }); } }
  const has = (text, w) => (' ' + text + ' ').includes(' ' + w + ' ');
  const top = list[0].p, all = want.every(w => has(top.name, w) || has(top.art, w));
  const namedArtist = want.some(w => has(top.art, w) && !has(top.name, w)), namedSong = want.some(w => has(top.name, w));
  const sure = all && namedSong && (namedArtist || (want.join(' ') === top.name && want.length > 1 && !list.slice(1, 5).some(x => x.p.name === top.name)));
  return sure ? [list[0].t] : list.slice(0, 3).map(x => x.t);
};
})();
