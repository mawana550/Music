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
/* now playing screen (Music display) */
const np = el('div'); np.id = 'np';
np.innerHTML = `<header><button data-a="close" aria-label="Close">⌄</button><button data-a="video">Video</button></header>
<img alt=""><h2></h2><p></p><input type="range" min="0" max="1000" value="0" aria-label="Position"><div class="npt"><span>0:00</span><span>0:00</span></div>
<nav class="npc"><button data-a="shuf" aria-label="Shuffle"><svg viewBox="0 0 24 24"><path d="M3 7h4l10 10h4M3 17h4L17 7h4M18 4l3 3-3 3M18 14l3 3-3 3"/></svg></button><button data-a="prev" aria-label="Previous">${ICON.prev}</button><button data-a="pp" aria-label="Play or pause">${ICON.play}</button><button data-a="skip" aria-label="Next">${ICON.next}</button><button data-a="rep" aria-label="Repeat this song"><svg viewBox="0 0 24 24"><path d="M4 11V9a3 3 0 013-3h12M16 3l3 3-3 3M20 13v2a3 3 0 01-3 3H5M8 15l-3 3 3 3"/></svg></button></nav>
<nav class="nptabs"><button data-t="next" class="on">Up next</button><button data-t="lyr">Lyrics</button><button data-t="rel">Related</button></nav><div class="nplist"></div>`;
document.body.append(np);
const $n = s => np.querySelector(s), list = $n('.nplist'), seek = $n('input');
let tab = 'next', shown = '', rep = null;
const row = (t, go) => { const b = el('button', 'nprow'), i = el('img'), d = el('span'); i.src = thumb(t.id); i.alt = ''; d.append(el('b', '', t.title), el('small', '', t.ch || '')); b.append(i, d); b.onclick = go; return b; };
async function fill(t) {
  const key = tab + t.id + (tab === 'next' ? queue.slice(idx + 1, idx + 31).map(x => x.id) : '');
  if (key === shown) return; shown = key; list.textContent = 'Loading…';
  try {
    let out = [];
    if (tab === 'next') out = queue.slice(idx + 1, idx + 31).map((x, i) => row(x, () => { idx = queue.indexOf(x); pre = null; hardStart(); }));
    else if (tab === 'rel') out = (await radioPool(t, await meta1(t), false)).slice(0, 15).map(x => row(x, () => playNow(x)));
    else {
      const words = (t.ch.replace(/ - Topic$|VEVO$/i, '') + ' ' + t.title).replace(/\(.*?\)|\[.*?\]|official|video|audio|\|.*$/gi, ' ');
      const hit = (await (await fetch('https://lrclib.net/api/search?q=' + encodeURIComponent(t.title.includes(' - ') ? words.slice(words.indexOf(t.title.split(' - ')[0])) : words))).json()).find(x => x.plainLyrics);
      if (hit) out = [el('small', '', hit.trackName + ', ' + hit.artistName), el('pre', '', hit.plainLyrics)];
    }
    if (key !== shown) return;
    list.textContent = out.length ? '' : (tab === 'lyr' ? 'No lyrics found for this song.' : 'Nothing here yet.'); list.append(...out);
  } catch (e) { if (key === shown) { list.textContent = 'Couldn’t load this. Tap the tab to try again.'; shown = ''; } }
}
function tick() {
  if (rep && queue[idx] && queue[idx].id === rep && (queue[idx + 1] || {}).id !== rep) { queue.splice(idx + 1, 0, { ...queue[idx] }); pre = null; render(); }
  const t = queue[idx]; if (!np.classList.contains('open') || !t) return;
  if ($n('img').dataset.id !== t.id) { $n('img').src = thumb(t.id); $n('img').dataset.id = t.id; $n('h2').textContent = t.title; $n('p').textContent = t.ch || ''; }
  try { const c = P[active].getCurrentTime() || 0, d = P[active].getDuration() || 0, x = np.querySelectorAll('.npt span'); x[0].textContent = fmt(c); x[1].textContent = fmt(d); if (document.activeElement !== seek) seek.value = d ? c / d * 1000 : 0; } catch (e) {}
  const playing = String(document.body.classList.contains('still'));
  const pp = $n('[data-a=pp]'); if (pp.dataset.p !== playing) { pp.dataset.p = playing; pp.innerHTML = playing === 'true' ? ICON.play : ICON.pause; }
  fill(t);
}
setInterval(tick, 700);
seek.onchange = () => { try { P[active].seekTo(seek.value / 1000 * P[active].getDuration(), true); } catch (e) {} seek.blur(); };
np.onclick = e => {
  const b = e.target.closest('button'); if (!b) return;
  const a = b.dataset.a;
  if (b.dataset.t) { tab = b.dataset.t; shown = ''; np.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x === b)); }
  else if (a === 'close') np.classList.remove('open');
  else if (a === 'video') enterFS();
  else if (a === 'shuf') { for (let i = queue.length - 1; i > idx + 1; i--) { const j = idx + 1 + Math.floor(Math.random() * (i - idx)); [queue[i], queue[j]] = [queue[j], queue[i]]; } pre = null; render(); }
  else if (a === 'rep') {
    if (rep && (queue[idx + 1] || {}).id === rep) queue.splice(idx + 1, 1);
    rep = rep ? null : (queue[idx] || {}).id; b.classList.toggle('on', !!rep); pre = null; render();
  } else if (a) document.getElementById(a).click();
  tick();
};
/* Discover is the Music display's main page */
/* Settings and the display switch sit at the top of Discover */
{
  const head = document.querySelector('.dsc-head');
  if (head) {
    const bar = el('div', 'mvtop'), set = el('button', '', '⚙ Settings'), find = el('button', '', 'Search');
    set.onclick = () => openSheet('shSet'); find.onclick = () => openSheet('shFind');
    bar.append(picker(), set, find); head.after(bar);
  }
}
/* in Music the player bar floats over Discover, so it moves out of the page layout and back again */
const dock = document.getElementById('dock'), spot = document.createComment('dock');
dock.before(spot);
const float = on => { if (on) document.body.append(dock); else spot.after(dock); };
function keep() {
  document.body.style.setProperty('--dockh', (innerHeight - document.getElementById('dock').getBoundingClientRect().top) + 'px');
  if (window.discover && !discover.state.open) discover.open();
}
/* the one player bar: tap it for the big screen; its list button opens Up next there */
document.addEventListener('click', e => {
  if (!document.body.classList.contains('mv') || !e.target.closest('#dock')) return;
  const list = e.target.closest('#bQ');
  if (!list && e.target.closest('button, .bar, input, select')) return;
  if (list) { e.stopPropagation(); tab = 'next'; shown = ''; np.querySelectorAll('[data-t]').forEach(x => x.classList.toggle('on', x.dataset.t === tab)); }
  if (queue[idx]) { np.classList.add('open'); tick(); }
}, true);
let timer;
function use(v) {
  try { localStorage.setItem('adjView', v); } catch (e) {}
  if (window.desktop3d) desktop3d[v === 'd3' ? 'on' : 'off']();
  document.body.classList.toggle('mv', v === 'music');
  float(v === 'music');
  clearInterval(timer);
  if (v === 'music') { openSheet(null); document.getElementById('home').classList.remove('open'); if (window.discover) discover.state.stay = true; keep(); timer = setInterval(keep, 1000); }
  else { np.classList.remove('open'); if (window.discover) { discover.state.stay = false; discover.close(); } }
  document.querySelectorAll('[data-view]').forEach(b => b.classList.toggle('on', b.dataset.view === v));
}
const set = document.getElementById('shSet');
set.querySelector('.row').before(el('h3', '', 'Display'), picker());
const d3 = document.getElementById('d3on'); if (d3) d3.parentNode.hidden = true;
const home = window.showHome;
window.showHome = function () { const r = home.apply(this, arguments); document.getElementById('hc').prepend(picker()); return r; };
use(now());
})();
