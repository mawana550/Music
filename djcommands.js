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
  if (/^(allow|play) (everything|all( music| styles)?)( again)?$/.test(s)) { blocked = []; save(); return 'All styles are allowed again.'; }
  let m = s.match(/^(?:allow|bring back|unblock) (.+?)(?: music| songs)?(?: again)?$/) || s.match(/^play (.+?)(?: music| songs)? again$/);
  if (m && blocked.includes(kind(m[1]))) { blocked = blocked.filter(k => k !== kind(m[1])); save(); return m[1] + ' is allowed again.'; }
  m = s.match(/^(?:stop playing|stop|no more|don'?t play|remove|block) (?:all )?(?:the )?(.+?)(?: music| songs?)?$/);
  if (m && !/^(music|song|songs|it|this|that|playing|the music)$/.test(m[1])) {
    const k = kind(m[1]); if (!blocked.includes(k)) blocked.push(k); save(); sweep();
    return 'No more ' + m[1] + ' music. Say “allow ' + m[1] + '” to bring it back.';
  }
  if (!/^(play|give)\b/.test(s)) return null;
  const year = new Date().getFullYear(), y = s.match(/\b(19|20)\d\d\b(?!s)/), dec = s.match(/\b((?:19|20)?\d0)'?s\b/);
  const style = (s.match(/^(?:play|give)(?: me)?(?: some)? (.+?) (?:music|songs)\b/) || [])[1];
  const clean = style && !/^(me|some|me some|the|new|latest)$/.test(style) && !/this|decade|year/.test(style) ? style + ' ' : '';
  let when = '';
  if (/this year/.test(s) || (y && /songs|music|hits|from|of/.test(s))) when = String(y ? y[0] : year);
  else if (/this decade/.test(s)) when = Math.floor(year / 10) * 10 + 's';
  else if (dec) when = dec[1] + 's';
  if (!when && !clean) return null;
  playQs([(clean + 'best songs ' + when).trim(), (clean + 'hit songs ' + when).trim()]);
  return 'Playing ' + clean + (when ? 'songs from ' + when : 'songs') + '.';
};
})();
