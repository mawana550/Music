/* desktop3d.js: turns the 3D glass look (desktop3d.css) on for laptop and TV screens.
   - adds body.d3 on screens wider than 900 px (mouse or TV), removes it on phones
   - "3D look" switch in Settings, remembered on this device
   - turns the tilt off while the video is full screen, so it covers the real screen */
(() => {
'use strict';
const KEY = 'adj3d';
const wide = () => matchMedia('(min-width:901px) and (pointer:fine), (min-width:1280px) and (pointer:none)').matches;
const saved = () => { try { return localStorage.getItem(KEY); } catch (e) { return null; } };
const want = () => saved() !== 'off';
const root = document.body;

function apply() { root.classList.toggle('d3', wide() && want()); }
apply();
addEventListener('resize', apply);
matchMedia('(min-width:901px)').addEventListener && matchMedia('(min-width:901px)').addEventListener('change', apply);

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
