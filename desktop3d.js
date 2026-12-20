/* desktop3d.js: turns the 3D glass look (desktop3d.css) on for laptop and TV screens.
   - adds body.d3 on screens wider than 900 px (mouse or TV), removes it on phones
   - the slab follows the mouse a little (off when the system asks for less motion)
   - "3D look" switch in Settings, remembered on this device
   - turns the tilt off while the video is full screen, so it covers the real screen */
(() => {
'use strict';
const KEY = 'adj3d';
const wide = () => matchMedia('(min-width:901px) and (pointer:fine), (min-width:1280px) and (pointer:none)').matches;
const saved = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
const want = () => saved() !== 'off';
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const root = document.body;

function apply() { root.classList.toggle('d3', wide() && want()); }
apply();
addEventListener('resize', apply);
matchMedia('(min-width:901px)').addEventListener && matchMedia('(min-width:901px)').addEventListener('change', apply);

/* gentle parallax: the slab turns a few degrees toward the mouse */
let raf = 0, tx = 0, ty = 0;
addEventListener('pointermove', e => {
  if (!root.classList.contains('d3') || calm.matches || e.pointerType === 'touch') return;
  tx = (e.clientX / innerWidth - .5) * 2; ty = (e.clientY / innerHeight - .5) * 2;
  if (raf) return;
  raf = requestAnimationFrame(() => {
    raf = 0;
    root.style.setProperty('--px', (tx * 2.2).toFixed(2));       /* left/right: up to about 2 degrees */
    root.style.setProperty('--py', (-ty * 1.4).toFixed(2));
  });
}, { passive: true });
document.addEventListener('pointerleave', () => { root.style.setProperty('--px', 0); root.style.setProperty('--py', 0); });

/* full screen video: no tilt */
const box = document.getElementById('box');
if (box && window.MutationObserver) {
  const sync = () => root.classList.toggle('fsvid', box.classList.contains('fs'));
  new MutationObserver(sync).observe(box, { attributes: true, attributeFilter: ['class'] });
  sync();
}

/* Settings switch */
const set = document.getElementById('shSet');
if (set) {
  const h = [...set.querySelectorAll('h3')].find(x => /^look$/i.test(x.textContent.trim()));
  const lab = document.createElement('label');
  lab.innerHTML = '<input type="checkbox" id="d3on"> 3D look on laptop and TV';
  const cb = lab.querySelector('input'); cb.checked = want();
  cb.onchange = () => { try { localStorage.setItem(KEY, cb.checked ? 'on' : 'off'); } catch (e) {} apply(); };
  if (h) h.after(lab); else set.appendChild(lab);
}
window.desktop3d = { on: () => { try { localStorage.setItem(KEY, 'on'); } catch (e) {} apply(); }, off: () => { try { localStorage.setItem(KEY, 'off'); } catch (e) {} apply(); } };
})();
