/* download.js — wires the download button(s) to the MP3 download endpoint.
   Load AFTER app.js. Safe to include multiple times.
   Downloads go straight to the phone / computer. Nothing hits the server disk. */
(() => {
  'use strict';

  /* ---------- where the server is ---------- */
  const SERVER = (() => {
    try {
      const custom = localStorage.getItem('adjDlServer');
      if (custom) return custom.replace(/\/$/, '');
    } catch (e) {}
    // same origin the page is served from by default
    return location.origin;
  })();

  /* ---------- download icon ---------- */
  const ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M12 4v12"/><path d="M6 12l6 6 6-6"/><path d="M5 20h14"/></svg>';

  /* ---------- toast ---------- */
  function notify(msg, ms = 4000) {
    if (typeof window.say === 'function') { try { window.say(msg, [], ms); return; } catch (e) {} }
    const t = document.getElementById('toast');
    if (!t) return console.log('[download]', msg);
    t.innerHTML = '';
    const s = document.createElement('span');
    s.textContent = msg;
    t.appendChild(s);
    t.classList.add('show');
    clearTimeout(notify._t);
    notify._t = setTimeout(() => t.classList.remove('show'), ms);
  }

  /* ---------- the download itself ---------- */
  function downloadTrack(track) {
    if (!track || !track.id) return notify('Nothing to download');
    notify(`Downloading MP3: ${track.title || track.id}…`, 6000);

    const a = document.createElement('a');
    a.href = `${SERVER}/download/${encodeURIComponent(track.id)}`;
    a.setAttribute('download', '');
    a.rel = 'noopener';
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    setTimeout(() => document.body.removeChild(a), 1500);
  }
  window.downloadTrack = downloadTrack;   // callable from console or other scripts

  /* ---------- per-row download button in the queue ---------- */
  function addRowButtons() {
    const list = document.getElementById('list');
    if (!list) return;
    list.querySelectorAll('li').forEach(li => {
      const acts = li.querySelector('.acts');
      if (!acts || acts.querySelector('[data-dl]')) return;
      const btn = document.createElement('button');
      btn.dataset.dl = li.dataset.i;
      btn.title = 'Download MP3';
      btn.innerHTML = ICON;
      acts.insertBefore(btn, acts.firstChild);
    });
  }

  /* capture phase: intercept clicks before app.js's #list handler flips tracks */
  document.addEventListener('click', e => {
    const b = e.target.closest('button[data-dl]');
    if (!b) return;
    e.stopPropagation();
    e.preventDefault();
    const t = (window.queue || [])[+b.dataset.dl];
    if (t) downloadTrack(t);
  }, true);

  /* keep row icons after every render() rebuild */
  (function watchList() {
    const list = document.getElementById('list');
    if (!list) return setTimeout(watchList, 400);
    new MutationObserver(addRowButtons).observe(list, { childList: true });
    addRowButtons();
  })();

  /* ---------- dock / current-track button ---------- */
  function downloadCurrent() {
    const t = (window.queue || [])[window.idx || 0];
    if (!t) return notify('Nothing playing');
    downloadTrack(t);
  }

  function ensureDockButton() {
    // 1. use an existing button if there is one
    const existing =
      document.getElementById('bDl') ||
      document.getElementById('bDownload') ||
      document.getElementById('downloadBtn') ||
      [...document.querySelectorAll('#tools button, #dock button')]
        .find(b => /download|save/i.test(b.textContent) && !b.dataset.dl);

    if (existing) {
      existing.onclick = downloadCurrent;
      if (!existing.querySelector('svg')) existing.innerHTML = ICON + (existing.textContent || '');
      return true;
    }

    // 2. otherwise create one in the dock tools row
    const tools = document.getElementById('tools');
    if (!tools) return false;
    const btn = document.createElement('button');
    btn.id = 'bDl';
    btn.className = 'ib';
    btn.title = 'Download this song as MP3';
    btn.innerHTML = ICON + '<span>Download</span>';
    btn.onclick = downloadCurrent;
    tools.appendChild(btn);
    return true;
  }

  (function waitForDock(n = 0) {
    if (ensureDockButton() || n > 25) return;
    setTimeout(() => waitForDock(n + 1), 250);
  })();
})();
