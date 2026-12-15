/* phone.js: the "More" panel, on phones AND on laptops.
   The player keeps only the buttons you use all the time. Everything else opens from "More" as a panel of big, labelled buttons.
   On a phone it slides up from the bottom, on a laptop it pops up above the player. Each tile simply presses the original button, so nothing else changes. */
(() => {
'use strict';
const $ = id => document.getElementById(id);

/* [button id, label, group, optional small line under the label] */
const lockSub = b => { const s = b.querySelector('span'); const t = s ? s.textContent : ''; return b.classList.contains('on') ? 'On · ' + t.replace(/^Locked:\s*/, '') : 'Off · tap to keep this artist'; };
const TILES = [
  ['bAdd', 'Add to My List', 'This song'], ['bBan', 'Never play', 'This song'], ['bDl', 'Download', 'This song'], ['radio', 'Radio from this', 'This song'],
  ['bLock', 'Artist lock', 'This song', lockSub],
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
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
function build() {
  let html = '', grp = '';
  TILES.forEach(([id, label, g, sub]) => {
    if (hiddenNow(id)) return;
    const b = $(id);
    if (g !== grp) { if (grp) html += '</div>'; html += '<h4>' + g + '</h4><div class="mgrid">'; grp = g; }
    let small = ''; try { if (sub) small = '<small>' + esc(sub(b)) + '</small>'; } catch (e) {}
    html += '<button type="button" class="mtile' + (b.classList.contains('on') ? ' on' : '') + '" data-id="' + id + '">' + glyph(b) + '<span>' + label + '</span>' + small + '</button>';
  });
  if (grp) html += '</div>';
  sheet.innerHTML = '<div class="mgrab"></div><div class="mhead"><b>More</b><button type="button" class="mx" aria-label="Close">×</button></div>' + html +
    '<p class="mtip">Keyboard: Space = pause · N = next song · P = previous · F = full screen · V = video · 1 to 9 = sound effects</p>';
}
const open = () => { build(); document.body.classList.add('moreopen'); };
const close = () => document.body.classList.remove('moreopen');

back.addEventListener('click', close);
sheet.addEventListener('click', e => {
  if (e.target.closest('.mx')) { e.stopPropagation(); return close(); }
  const t = e.target.closest('.mtile'); if (!t) return;
  e.stopPropagation(); close();
  const b = $(t.dataset.id); if (b) setTimeout(() => b.click(), 120);
});
/* swipe the panel down to close it (phones) */
{ let y0 = null;
  sheet.addEventListener('touchstart', e => { y0 = sheet.scrollTop <= 0 ? e.touches[0].clientY : null; }, { passive: true });
  sheet.addEventListener('touchend', e => { if (y0 != null && e.changedTouches[0].clientY - y0 > 70) close(); y0 = null; }, { passive: true }); }
addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

/* the "..." button opens the panel (capture phase, so the old show-more-in-a-row behaviour does not run) */
document.addEventListener('click', e => {
  const m = e.target.closest && e.target.closest('#vMore'); if (!m) return;
  e.stopImmediatePropagation(); e.preventDefault();
  document.body.classList.contains('moreopen') ? close() : open();
}, true);

/* every close (X) button: it closes on the first tap even while a list is still scrolling (a phone swallows the "click" of a tap that stops a scroll) */
document.addEventListener('touchend', e => {
  const x = e.target.closest && e.target.closest('.x'); if (!x) return;
  e.preventDefault();
  const s = x.closest('.sheet,#side'); if (s) s.classList.remove('open');
}, { passive: false });

/* ---- Up next list on a phone: the row buttons (radio, play next, move up, X = never play) ----
   1. A tap is handled on touchend, so it still works when the list has just been scrolled (iOS swallows the "click" of a tap that stops a scroll).
   2. While a finger is on the list the list is not rebuilt (render() replaced the buttons between touch start and end, which lost the tap). */
{
  const list = $('list');
  if (list) {
    let st = null, busy = false, bt = 0, pend = 0;
    const free = () => { clearTimeout(bt); bt = setTimeout(() => { busy = false; }, 350); };
    list.addEventListener('touchstart', e => {
      busy = true; clearTimeout(bt);
      const b = e.target.closest && e.target.closest('button'), t = e.touches[0];
      st = b && e.touches.length === 1 ? { b, x: t.clientX, y: t.clientY, s: list.scrollTop } : null;
    }, { passive: true });
    list.addEventListener('touchmove', () => { busy = true; clearTimeout(bt); }, { passive: true });
    list.addEventListener('touchcancel', () => { st = null; free(); }, { passive: true });
    list.addEventListener('touchend', e => {
      const s = st; st = null;
      if (!s) { free(); return; }
      const t = e.changedTouches[0];
      const moved = Math.hypot(t.clientX - s.x, t.clientY - s.y) > 10 || Math.abs(list.scrollTop - s.s) > 2;
      if (moved || !s.b.isConnected) { free(); return; }
      e.preventDefault();                                          /* no second "click" after this */
      busy = false; clearTimeout(bt);
      try { list.onclick({ target: s.b, stopPropagation() {} }); } catch (err) {}
    }, { passive: false });
    const _render = window.render;
    if (typeof _render === 'function') window.render = function () {
      if (busy) { clearTimeout(pend); pend = setTimeout(() => window.render(), 400); return; }
      return _render.apply(this, arguments);
    };
  }
}
})();
