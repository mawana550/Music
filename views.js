/* views.js: the person picks the display: Main, Music (big cards, no video box) or 3D */
(() => {
const get = k => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const now = () => get('adjView') || (get('adj3d') === 'off' ? 'main' : 'd3');
const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
const picker = () => {
  const r = el('div', 'vpick');
  [['main', 'Main'], ['music', 'Music'], ['d3', '3D']].forEach(([v, l]) => {
    const b = el('button', now() === v ? 'on' : '', l); b.dataset.view = v; b.onclick = () => use(v); r.append(b);
  });
  return r;
};
const mv = el('section'); mv.id = 'mv';
const bar = el('form', 'mvbar'), q = el('input'), body = el('div');
q.placeholder = 'Search songs or artists'; q.type = 'search';
bar.append(q, el('button', '', 'Search'));
const found = el('div'), shelves = el('div');
body.append(found, shelves); mv.append(bar, body);
document.getElementById('flow').before(mv);

function shelf(into, title, list, play) {
  if (!list.length) return;
  const g = el('div', 'mvgrid');
  list.slice(0, 12).forEach((t, i) => {
    const c = el('button', 'mvcard'), img = el('img'); img.src = thumb(t.id); img.alt = ''; img.loading = 'lazy';
    c.append(img, el('b', '', t.title), el('small', '', t.ch || ''));
    c.onclick = () => play(list, i); g.append(c);
  });
  into.append(el('h3', '', title), g);
}
let sig = '';
function render() {
  let recent = []; try { recent = JSON.parse(get('adjRecent')) || []; } catch (e) {}
  const d = (window.discover && discover.state.data) || {};
  const rows = [['Up next', queue.slice(idx, idx + 12)], ['Recently played', recent]];
  Object.keys(d).forEach(k => rows.push([k.charAt(0).toUpperCase() + k.slice(1), d[k].items || []]));
  const s = rows.map(r => r[0] + r[1].slice(0, 12).map(t => t.id)).join();
  if (s === sig) return; sig = s;
  shelves.textContent = '';
  rows.forEach(([name, list]) => shelf(shelves, name, list, (l, i) => window.discover ? discover.play(l, i, name) : playNow(l[i])));
  const moods = el('div', 'vpick');
  ['Afrobeats', 'Amapiano', 'Gospel', 'Hip Hop', 'R&B'].forEach(m => { const b = el('button', '', m); b.onclick = () => playQs([m + ' hits']); moods.append(b); });
  const more = el('button', '', 'Open Discover'); more.onclick = () => discover.open(); moods.append(more);
  shelves.append(el('h3', '', 'Moods'), moods);
}
bar.onsubmit = async e => {
  e.preventDefault(); const text = q.value.trim(); if (!text) return;
  found.textContent = 'Searching…';
  try {
    const list = await (window.smartSearch || search)(text, 12); found.textContent = list.length ? '' : 'No songs found. Try another name.';
    shelf(found, 'Results', list, (l, i) => playNow(l[i]));
  } catch (x) { found.textContent = 'Search didn’t work. Try again in a moment.'; }
};
let timer;
function use(v) {
  try { localStorage.setItem('adjView', v); } catch (e) {}
  if (window.desktop3d) desktop3d[v === 'd3' ? 'on' : 'off']();
  document.body.classList.toggle('mv', v === 'music');
  clearInterval(timer); if (v === 'music') { sig = ''; render(); timer = setInterval(render, 3000); }
  document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === v));
}
bar.before(picker());
const set = document.getElementById('shSet');
set.querySelector('.row').before(el('h3', '', 'Display'), picker());
const d3 = document.getElementById('d3on'); if (d3) d3.parentNode.hidden = true;
const home = window.showHome;
window.showHome = function () { const r = home.apply(this, arguments); document.getElementById('hc').prepend(picker()); return r; };
document.getElementById('art').addEventListener('click', () => { if (document.body.classList.contains('mv')) enterFS(); });
use(now());
})();
