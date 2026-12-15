/* desktop.js: small helpers for the laptop layout (desktop.css does the looks).
   - puts a word under every main button
   - says "Up next · 12 songs" above the list
   - shows a "Choose music to play" start screen until a song is playing
   - Escape closes any open panel */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const big = () => matchMedia('(min-width:901px) and (pointer:fine)').matches;

/* words under the buttons */
const LABELS = { bLove: 'Love', bSearch: 'Search', bPads: 'Effects', bSet: 'Settings', bHome: 'Home', vMore: 'More' };
Object.entries(LABELS).forEach(([id, l]) => { const b = $(id); if (b) { b.dataset.l = l; b.setAttribute('aria-label', b.title || l); } });
if ($('bPads')) $('bPads').title = 'Sound effects: tap a sound to play it. The DJ also plays one on every mix';
if ($('bHome')) $('bHome').title = 'Home: the start menu with your songs and recommendations';
if ($('vMore')) $('vMore').title = 'More: download, radio, +30 seconds, artist lock and the rest';

/* "Up next" + number of songs */
const head = document.querySelector('#side .shead');
let cnt = null;
if (head) { cnt = document.createElement('span'); cnt.id = 'hdrCount'; head.insertBefore(cnt, head.querySelector('.x')); }

/* the start screen inside the big picture box */
const poster = $('poster');
if (poster) {
  const help = document.createElement('div'); help.id = 'helpCard';
  help.innerHTML = '<h2>Welcome to Auto DJ</h2><p>It plays your songs and mixes them together, like a real DJ.</p>' +
    '<ol><li><b>1</b>Press the big button and pick some music</li><li><b>2</b>Press play, the DJ takes over</li><li><b>3</b>Tap the heart on songs you love</li></ol>';
  const cta = document.createElement('button'); cta.id = 'startCta'; cta.type = 'button';
  cta.innerHTML = '<svg viewBox="0 0 24 24"><path d="M7 4.5v15l13-7.5z"/></svg>Choose music to play';
  cta.onclick = () => { try { window.showHome(); } catch (e) {} };
  poster.prepend(cta); poster.prepend(help);
}

let lastN = -1;
function tick() {
  try {
    const playing = typeof running !== 'undefined' && running;
    document.body.classList.toggle('appidle', big() && !playing);
    if (cnt && typeof queue !== 'undefined' && queue.length !== lastN) { lastN = queue.length; cnt.textContent = lastN ? lastN + ' song' + (lastN === 1 ? '' : 's') : 'empty'; }
  } catch (e) {}
}
tick(); setInterval(() => { if (!document.hidden) tick(); }, 1000);

/* Escape closes the right-hand panel */
addEventListener('keydown', e => {
  if (e.key !== 'Escape' || !big()) return;
  const s = document.querySelector('.sheet.open'); if (s) s.classList.remove('open');
});
})();
