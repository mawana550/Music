/* equi.js: keeps the upright equalizer bars filled up to their knob, and pops the knob out while it is pressed. */
(() => {
  const bars = [...document.querySelectorAll('input.eq-slider')];
  if (!bars.length) return;
  const fill = b => b.style.setProperty('--p', ((+b.value + 10) / 20 * 100) + '%');
  bars.forEach(b => {
    fill(b);
    b.addEventListener('input', () => fill(b));
    b.addEventListener('pointerdown', () => b.classList.add('grab'));
    ['pointerup', 'pointercancel', 'lostpointercapture', 'blur'].forEach(t => b.addEventListener(t, () => b.classList.remove('grab')));
    b.addEventListener('keydown', () => b.classList.add('grab'));
    b.addEventListener('keyup', () => setTimeout(() => b.classList.remove('grab'), 250));
  });
  addEventListener('pointerup', () => bars.forEach(b => b.classList.remove('grab')), true);
  /* presets move the bars from code: refresh the fill after that */
  const o = window.showEQ;
  if (typeof o === 'function') window.showEQ = function () { const r = o.apply(this, arguments); bars.forEach(fill); return r; };
  bars.forEach(fill);
})();
