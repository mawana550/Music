/* phone.js: on phones the bottom bar keeps only the buttons you use all the time (Love, Queue, Mode, More).
   Everything else opens from "More" as a sheet of big, labelled buttons. Each tile simply presses the original button, so nothing else changes. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const phone = () => matchMedia('(max-width:900px),(pointer:coarse)').matches;

/* [button id, label, group] */
const TILES = [
  ['bAdd', 'Add to My List', 'This song'], ['bBan', 'Never play', 'This song'], ['bDl', 'Download', 'This song'], ['radio', 'Radio from this', 'This song'],
  ['bPlus', '+30 seconds', 'Playing'], ['bFull', 'Play whole song', 'Playing'], ['jump', 'Skip 10 seconds', 'Playing'], ['mark', 'Song starts here', 'Playing'],
  ['bMyList', 'My List', 'Library'], ['bAlb', 'Album cards', 'Library'], ['bPads', 'Sound effects', 'Library'], ['bSearch', 'Search', 'Library'],
  ['bHome', 'Start menu', 'App'], ['bSet', 'Settings', 'App']
];

const back = document.createElement('div'); back.id = 'moreBack';
const sheet = document.createElement('div'); sheet.id = 'moreSheet'; sheet.className = 'glass'; sheet.setAttribute('role', 'dialog'); sheet.setAttribute('aria-label', 'More controls');
document.body.append(back, sheet);

const hiddenNow = id => {                                       /* buttons the app itself hides right now (catalog songs have no +30s / Full / mark; no download unless in the catalog) */
  const b = $(id); if (!b) return true;
  if (id === 'bDl') return !b.classList.contains('show');
  return !!(document.body.classList.contains('catplay') && ['bPlus', 'bFull', 'mark'].includes(id));
};
const glyph = b => {
  const sv = b.querySelector('svg');
  if (sv) return sv.outerHTML;
  const t = (b.textContent || '').trim();
  return '<b class="mtxt">' + (t.length > 4 ? t.slice(0, 3) : t || '•') + '</b>';
};
function build() {
  let html = '', grp = '';
  TILES.forEach(([id, label, g]) => {
    if (hiddenNow(id)) return;
    const b = $(id);
    if (g !== grp) { if (grp) html += '</div>'; html += '<h4>' + g + '</h4><div class="mgrid">'; grp = g; }
    html += '<button type="button" class="mtile' + (b.classList.contains('on') ? ' on' : '') + '" data-id="' + id + '">' + glyph(b) + '<span>' + label + '</span></button>';
  });
  if (grp) html += '</div>';
  sheet.innerHTML = '<div class="mgrab"></div>' + html;
}
const open = () => { build(); document.body.classList.add('moreopen'); };
const close = () => document.body.classList.remove('moreopen');

back.addEventListener('click', close);
sheet.addEventListener('click', e => {
  const t = e.target.closest('.mtile'); if (!t) return;
  e.stopPropagation(); close();
  const b = $(t.dataset.id); if (b) setTimeout(() => b.click(), 120);
});
/* swipe the sheet down to close it */
{ let y0 = null;
  sheet.addEventListener('touchstart', e => { y0 = sheet.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
  sheet.addEventListener('touchend', e => { if (y0 != null && e.changedTouches[0].clientY - y0 > 70) close(); y0 = null; }, { passive: true }); }
addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

/* the "..." button opens the sheet on phones (capture phase, so the old show-more-in-a-row behaviour does not run) */
document.addEventListener('click', e => {
  const m = e.target.closest && e.target.closest('#vMore'); if (!m || !phone()) return;
  e.stopImmediatePropagation(); e.preventDefault();
  document.body.classList.contains('moreopen') ? close() : open();
}, true);
})();
