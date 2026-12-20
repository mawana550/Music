/* gospel.js: GOSPEL LOCK. Loads after radio.js / radiomode.js / brain.js / nextsong.js, wraps radioPool and cleans the queue. It does not edit them.

   When a session is gospel (a gospel radio, or a gospel mix / song that most of the queue agrees with), the player stays gospel:
     1. The radio never adds a song that is not gospel (radioPool results are checked against the song's title, channel, tags, topics and description;
        when too few pass, extra gospel searches fill the gap).
     2. Songs that are not gospel are removed from "Up next" while it plays, whoever put them there (the DJ, the catalog fill, the artist lock...),
        so the DJ's pickers and mixes can only choose between gospel songs.
     3. Songs you add yourself (Play next / Play now) are never removed.
   A "Gospel only" button in the Up next header shows the state and switches the lock on or off at any time.
   A new session (a different list or radio) is judged again from scratch: a non-gospel start turns the lock off by itself. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const def = (f, d) => { try { return f(); } catch (e) { return d; } };

/* ------------------------------------------------------------------------------------------------ what counts as gospel */
const STRONG = /\b(gospel|christian|worship|hillsong|ccm|hymns?|hallelujah|halleluyah|alleluia|jesus|yesu|jehovah|holy spirit|praise (?:and|&|n) worship|choir|ministries|ministry|tehillah|bethel music|elevation worship|maverick city)\b/i;
const WEAK = /\b(god|lord|praise|church|pastor|bishop|amen|blessed|blessing|grace|faith|savior|saviour|king of kings|worthy|glory|holy|prayer|miracle)\b/gi;
const NEG = /\b(drill|trap|amapiano|dancehall|twerk|hip.?hop|rap|afro ?swing|gengetone|reggaeton|kidandali|bongo flava|club)\b/i;
const norm = s => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const artistOf = t => def(() => norm(names(t).art), norm(t && t.ch));
const trusted = new Set();                       /* artists with at least one song proven gospel: their other songs count as gospel too */
const cache = new Map();                          /* id -> [verdict, hadMeta] */

function hayOf(t) {
  const m = def(() => meta[t.id], null);
  const txt = m ? [m.title, m.ch, m.desc, ...(m.tags || []), ...(m.topics || [])].join(' | ') : (t.title || '') + ' | ' + (t.ch || '');
  return { m, txt, topics: m ? (m.topics || []) : [] };
}
/* true = gospel, false = not gospel, null = not known yet (details not loaded) */
function verdict(t) {
  if (!t) return false;
  const { m, txt, topics } = hayOf(t), had = m ? 1 : 0, c = cache.get(t.id);
  if (c && c[1] === had) return c[0];
  let v;
  if (topics.some(x => /gospel|christian/.test(x)) || STRONG.test(txt)) { v = true; trusted.add(artistOf(t)); }
  else if (trusted.has(artistOf(t))) v = true;
  else if (!NEG.test(txt) && new Set((txt.match(WEAK) || []).map(x => x.toLowerCase())).size >= 2) v = true;
  else v = m ? false : null;
  cache.set(t.id, [v, had]);
  return v;
}
/* artists can become trusted later: forget the old "false" answers then */
const forgetFalse = () => { for (const [k, c] of cache) if (c[0] === false) cache.delete(k); };

const pending = new Set();
async function ensureMeta(list) {
  const ids = [...new Set(list.map(t => t && t.id).filter(id => id && !def(() => meta[id], null) && !pending.has(id)))];
  if (!ids.length) return;
  ids.forEach(id => pending.add(id));
  try {
    for (let i = 0; i < ids.length; i += 50) {
      try { (await details(ids.slice(i, i + 50))).forEach(x => { meta[x.id] = x; }); } catch (e) { break; }
    }
  } finally { ids.forEach(id => pending.delete(id)); }
}
async function keepGospel(list) {
  await ensureMeta(list);
  const out = list.filter(t => { const v = verdict(t); return v === null ? STRONG.test((t.title || '') + ' ' + (t.ch || '')) : v; });
  forgetFalse();
  return out;
}

/* ------------------------------------------------------------------------------------------------ state */
const S = { on: false, manual: null, q0: '', token: 0 };
const exempt = new Set();                         /* songs you added yourself */

function say2(msg) { try { say(msg, [], 3200); } catch (e) {} }
function paint() {
  const b = $('gspBtn'); if (!b) return;
  b.classList.toggle('on', S.on);
  b.setAttribute('aria-pressed', S.on ? 'true' : 'false');
  b.querySelector('b').textContent = S.on ? 'ON' : 'off';
  b.title = S.on ? 'Gospel only is ON: the radio and the DJ only play gospel. Tap to turn it off' : 'Gospel only is off. Tap to keep the radio and the DJ on gospel songs only';
  document.body.classList.toggle('gospelLock', S.on);
}
function setOn(on, manual) {
  S.on = !!on; if (manual) S.manual = !!on;
  if (on) { const cur = def(() => queue[idx], null); if (cur && verdict(cur) !== false) trusted.add(artistOf(cur)); forgetFalse(); }
  paint();
}

/* a new list or radio started: is it gospel? */
async function newSession() {
  const tok = ++S.token;
  exempt.clear(); S.manual = null; S.on = false; paint();
  const win = queue.slice(0, 14);
  await ensureMeta(win);
  if (tok !== S.token || S.manual !== null) return;
  const good = win.filter(t => verdict(t) === true).length, seedOK = verdict(queue[0]) === true || verdict(queue[idx]) === true;
  if (seedOK && good / Math.max(1, win.length) >= .6) { setOn(true, false); say2('Gospel only: ON. The radio and DJ will stay on gospel'); }
}

/* ------------------------------------------------------------------------------------------------ cleaning "Up next" */
function removeAt(i) {
  queue.splice(i, 1);
  try { if (pre) { if (i === pre.i) pre = null; else if (i < pre.i) pre.i--; } } catch (e) {}
}
function purge() {
  if (typeof queue === 'undefined' || !queue.length) return;
  let changed = false; const need = [];
  for (let i = queue.length - 1; i > idx; i--) {
    const t = queue[i];
    if (!t || exempt.has(t.id)) continue;
    const v = verdict(t);
    if (v === false) { removeAt(i); changed = true; }
    else if (v === null) {
      need.push(t);
      if (i <= idx + 4 && i < queue.length - 1) { const [x] = queue.splice(i, 1); try { if (pre) { if (i === pre.i) pre = null; else if (i < pre.i) pre.i--; } } catch (e) {} queue.push(x); changed = true; }   /* not checked yet: never let it be next */
    }
  }
  if (need.length) ensureMeta(need);
  if (changed) { try { render(); } catch (e) {} }
}
function tick() {
  if (document.hidden) return;
  try {
    if (typeof queue === 'undefined' || !queue.length) return;
    const q0 = queue[0].id;
    if (q0 !== S.q0) { S.q0 = q0; newSession(); return; }
    if (S.on) purge();
  } catch (e) {}
}
setInterval(tick, 900);

/* songs you pick yourself stay */
['playNext', 'playNow'].forEach(n => {
  const f = window[n]; if (typeof f !== 'function') return;
  window[n] = function (t) { try { if (t && t.id) exempt.add(t.id); } catch (e) {} return f.apply(this, arguments); };
});

/* ------------------------------------------------------------------------------------------------ the radio: only gospel songs come in */
const PREV = window.radioPool;
if (typeof PREV === 'function') window.radioPool = async function (seed, m, ext) {
  let out = [];
  try { out = await PREV.apply(this, arguments); } catch (e) { out = []; }
  if (seed && m && m.id === seed.id && !def(() => meta[seed.id], null)) { try { meta[seed.id] = m; } catch (e) {} }
  const want = ext ? S.on : (!!seed && verdict(seed) === true);       /* a new radio from a gospel song is gospel; a refill follows the lock */
  if (!want) return out;
  out = await keepGospel(out);
  const need = ext ? 8 : 14;
  if (out.length < need) {                                         /* too few gospel songs came back: ask for gospel directly */
    const art = def(() => names(seed).art, ''), mod = () => ['new', 'best', 'top', 'popular', 'mix'][Math.random() * 5 | 0];
    const qs = [art + ' gospel songs', 'songs like ' + art + ' gospel worship', 'gospel worship songs ' + mod(), 'praise and worship songs ' + mod(), 'gospel music ' + mod()];
    const have = new Set([...(queue || []).map(t => t.id), ...out.map(t => t.id), seed && seed.id, ...(def(() => [...radioHist], []))]);
    try {
      const res = (await Promise.all(qs.map(q => search(q.replace(/\s+/g, ' ').trim(), 20).catch(() => [])))).flat();
      const uniq = []; res.forEach(t => { if (t && !have.has(t.id)) { have.add(t.id); uniq.push(t); } });
      const more = await keepGospel(uniq);
      for (let i = more.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0;[more[i], more[j]] = [more[j], more[i]]; }
      out = out.concat(more.slice(0, 30));
    } catch (e) {}
  }
  return out;
};

/* ------------------------------------------------------------------------------------------------ the button */
const css = document.createElement('style');
css.textContent = `#gspBtn{display:inline-flex;align-items:center;gap:6px;margin-left:auto;margin-right:6px;padding:5px 11px;border-radius:99px;font-size:12px;font-weight:600;white-space:nowrap;
  background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.2);color:#fff;cursor:pointer}
#gspBtn b{font-weight:700;opacity:.75}
#gspBtn.on{background:linear-gradient(135deg,rgba(94,231,255,.9),rgba(122,92,255,.9));border-color:transparent;color:#04121a}
#gspBtn.on b{opacity:1}
@media (max-width:900px),(pointer:coarse){#gspBtn{margin-right:46px}}`;
document.head.appendChild(css);
const head = document.querySelector('#side .shead');
if (head) {
  const b = document.createElement('button'); b.id = 'gspBtn'; b.type = 'button'; b.innerHTML = 'Gospel only <b>off</b>';
  b.onclick = e => { e.stopPropagation(); setOn(!S.on, true); say2(S.on ? 'Gospel only: ON. Songs that are not gospel are removed' : 'Gospel only: off'); if (S.on) purge(); };
  const cnt = $('hdrCount'), x = head.querySelector('.x');
  head.insertBefore(b, cnt || x || null);
  paint();
}

window.gospelLock = {
  on: () => setOn(true, true), off: () => setOn(false, true),
  status: () => ({ on: S.on, manual: S.manual, trustedArtists: [...trusted].length }),
  isGospel: t => verdict(t)
};
})();
