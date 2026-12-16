/* audiodesign.js: the glowing sound wave under the song on the laptop / TV "audio" picture (see audiodesign.css).
   Drawn on one canvas with a few layered sine waves in the cover's colours. The wave follows the beat of the song's tempo only loosely (the sound itself
   plays inside YouTube, which a page cannot listen to), so it is a gentle animation, not a true analyser. It only runs while it is visible and music plays,
   at 30 frames a second, so it costs very little battery. */
(() => {
'use strict';
const poster = document.getElementById('poster');
if (!poster) return;
const cv = document.createElement('canvas'); cv.id = 'pwave'; cv.setAttribute('aria-hidden', 'true');
poster.appendChild(cv);
const g = cv.getContext('2d');
const wide = matchMedia('(min-width:901px)');
let W = 1, H = 1, raf = 0, last = 0, amp = 0.05, grad = null, gradHue = -1;

function size() {
  const r = cv.getBoundingClientRect(), d = Math.min(2, devicePixelRatio || 1);
  W = Math.max(1, r.width); H = Math.max(1, r.height);
  cv.width = Math.round(W * d); cv.height = Math.round(H * d);
  g.setTransform(d, 0, 0, d, 0, 0); grad = null;
}
try { new ResizeObserver(size).observe(cv); } catch (e) { addEventListener('resize', size); }

const hue = () => { const h = parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--h')); return isFinite(h) ? h : 12; };
function gradient(h) {
  if (grad && gradHue === h) return grad;
  gradHue = h;
  const x = g.createLinearGradient(0, 0, W, 0);
  x.addColorStop(0, 'hsla(' + (h + 230) + ',95%,65%,0)');
  x.addColorStop(.16, 'hsla(' + (h + 230) + ',95%,68%,.9)');
  x.addColorStop(.36, 'rgba(255,255,255,.98)');
  x.addColorStop(.52, 'hsla(' + (h + 55) + ',95%,66%,.98)');
  x.addColorStop(.68, 'rgba(255,255,255,.98)');
  x.addColorStop(.86, 'hsla(' + (h + 150) + ',90%,66%,.9)');
  x.addColorStop(1, 'hsla(' + (h + 150) + ',90%,66%,0)');
  return (grad = x);
}

const isPaused = () => { try { return !!paused || !running; } catch (e) { return true; } };
const visible = () => wide.matches && !document.hidden && !document.body.classList.contains('appidle') &&
  !document.body.classList.contains('manual-open') && !(document.getElementById('box') || { classList: { contains: () => false } }).classList.contains('vid');

function frame(now) {
  raf = 0;
  if (!visible()) return schedule(700);
  raf = requestAnimationFrame(frame);
  if (now - last < 33) return;                                   /* about 30 frames a second */
  last = now;
  const t = now / 1000, pz = isPaused();
  /* a calm pulse at roughly the pace of a dance song, with a slow swell on top */
  const beat = Math.pow(Math.abs(Math.sin(t * Math.PI * 1.9)), 4) * .34;
  const swell = .5 + .5 * Math.sin(t * .9) * Math.sin(t * .37 + 1.3);
  const target = pz ? .035 : .2 + .5 * swell + beat;
  amp += (target - amp) * (pz ? .08 : .16);
  g.clearRect(0, 0, W, H);
  const mid = H / 2, h = hue(), stroke = gradient(h);
  g.globalCompositeOperation = 'lighter';
  g.lineCap = 'round'; g.lineJoin = 'round';
  const waves = [                                                /* [cycles, speed, strength, line width, alpha] */
    [1.6, 1.15, 1,   3.2, 1],
    [2.4, -.8,  .72, 2,   .75],
    [3.3, 1.7,  .5,  1.4, .55],
    [1.1, -.45, .85, 5,   .22]
  ];
  waves.forEach(([cyc, sp, k, lw, al], n) => {
    g.beginPath();
    for (let i = 0; i <= 120; i++) {
      const u = i / 120, env = Math.pow(Math.sin(Math.PI * u), 2);        /* quiet at both ends, full in the middle */
      const y = mid + Math.sin(u * Math.PI * 2 * cyc + t * sp * 2.2 + n) * H * .42 * amp * k * env
                    + Math.sin(u * Math.PI * 2 * cyc * 2.3 - t * sp * 1.3) * H * .1 * amp * k * env;
      i ? g.lineTo(u * W, y) : g.moveTo(0, y);
    }
    g.strokeStyle = stroke; g.globalAlpha = al; g.lineWidth = lw;
    g.shadowColor = 'hsla(' + (h + 55) + ',95%,65%,.9)'; g.shadowBlur = n === 0 ? 18 : 8;
    g.stroke();
  });
  g.globalAlpha = 1; g.shadowBlur = 0; g.globalCompositeOperation = 'source-over';
}
function schedule(ms) { if (raf) return; raf = -1; setTimeout(() => { raf = 0; if (visible()) { raf = requestAnimationFrame(frame); } else schedule(1200); }, ms || 0); }
document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(50); });
wide.addEventListener && wide.addEventListener('change', () => schedule(50));
size(); schedule(200);
})();
