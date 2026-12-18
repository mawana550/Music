/* robot.js: the DJ robot (robot.css has the looks).
 *
 *  - Sits to the right of the album carousel and moves like a DJ: nods on the beat of the song that is playing, works the decks, spins the jog wheels,
 *    puts both hands up every now and then, and scratches fast while the app mixes into the next song.
 *  - Talks in comic bubbles: "Get ready, <song> is coming!", "Mixing into ...", "Are you enjoying the mix?" and other party lines.
 *  - Tap it and talk: it listens (browser speech recognition), then plays what you ask for:
 *        "play Nkujjukira"   "play Sheebah"   "play Burna Boy Last Last"   "play afrobeats"   "play Essence next"
 *        "next"   "previous"   "pause"   "resume"
 *    The search is the app's own smartSearch (official audio / videos only, no concerts or challenges), so what it plays is what the Search box would find.
 *    Where the browser cannot listen (some iPhone home-screen apps, Firefox) it opens a small box to type the request instead.
 * Load AFTER app.js, smartsearch.js and discover.js. */
(() => {
'use strict';
const $ = id => document.getElementById(id);
const flow = $('flow');
if (!flow) return;
const G = window.vidGuard || { norm: s => String(s || '').toLowerCase(), stripCh: s => s, toks: s => String(s || '').toLowerCase().split(/\s+/) };

/* ------------------------------------------------------------------------------------------------ build */
const R = document.createElement('div');
R.id = 'rbot'; R.dataset.state = 'idle'; R.tabIndex = 0; R.setAttribute('role', 'button');
R.setAttribute('aria-label', 'DJ robot. Tap, then say the song you want to hear');
R.title = 'Tap me and say a song, like "play Nkujjukira"';
R.innerHTML =
  '<div class="rb-aura"></div>' +
  '<div class="rb-fig"><div class="rb-stage">' +
    '<img class="rb-l" src="robot/rb_base.webp" alt="" draggable="false" decoding="async">' +
    '<i class="rb-glow chest"></i>' +
    '<div class="rb-wheel l"><i></i></div><div class="rb-wheel r"><i></i></div>' +
    '<div class="rb-aL"><img class="rb-l" src="robot/rb_armL.webp" alt="" draggable="false" decoding="async"></div>' +
    '<div class="rb-aR"><img class="rb-l" src="robot/rb_armR.webp" alt="" draggable="false" decoding="async"></div>' +
    '<div class="rb-hs"><div class="rb-hn"><img class="rb-l" src="robot/rb_head.webp" alt="" draggable="false" decoding="async"><i class="rb-glow visor"></i><i class="rb-glow ear"></i></div></div>' +
  '</div></div>' +
  '<i class="rb-ring"></i><i class="rb-ring b"></i><i class="rb-ring c"></i>' +
  '<span class="rb-mic"><svg viewBox="0 0 24 24"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg></span>' +
  '<div class="rb-say" role="status" aria-live="polite"></div>';
flow.appendChild(R);
const SAY = R.querySelector('.rb-say');

/* ------------------------------------------------------------------------------------------------ small helpers */
const rnd = a => a[Math.random() * a.length | 0];
const cur = () => { try { return queue[idx] || null; } catch (e) { return null; } };
const nxt = () => { try { return queue.length > 1 ? queue[(idx + 1) % queue.length] : null; } catch (e) { return null; } };
const isRun = () => { try { return !!running; } catch (e) { return false; } };
const isPaused = () => { try { return !!paused; } catch (e) { return false; } };
const isMix = () => { try { return !!(fading || fd); } catch (e) { return false; } };
const nameOf = t => { if (!t) return ''; try { const n = names(t); return (n.song || t.title || '').slice(0, 48); } catch (e) { return String(t.title || '').slice(0, 48); } };
const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

/* ------------------------------------------------------------------------------------------------ speech bubble */
let sayT = 0, sayUntil = 0, sayPri = 0, lastSayEnd = 0;
function say(html, ms, pri, keep) {
  pri = pri || 1;
  const now = Date.now();
  if (now < sayUntil && pri < sayPri) return false;                  /* a more important line is showing */
  clearTimeout(sayT);
  SAY.innerHTML = html;
  SAY.classList.remove('on'); void SAY.offsetWidth; SAY.classList.add('on');
  sayPri = pri; sayUntil = keep ? Infinity : now + ms;
  if (!keep) sayT = setTimeout(hide, ms);
  return true;
}
function hide() { SAY.classList.remove('on'); sayUntil = 0; sayPri = 0; lastSayEnd = Date.now(); }

const LINES = [
  'Are you enjoying the mix? 🎧', 'Turn it up! 🔊', 'Hands up if you love this one! 🙌', "Let's keep the party high! 🔥", 'Feel that bass? 😎',
  'Who is dancing tonight? 💃🕺', 'The mix is cooking… 🎛️', 'Tap me and tell me a song to play 🎤', 'This one is for the dance floor! 🪩',
  'Make some noise! 📣', "I'm just getting started… 😏", 'Say "play" and a song name. I got you! 🎤'
];

/* ------------------------------------------------------------------------------------------------ tempo and state */
let beatS = 0;
function setBeat() {
  let bpm = 100;
  try { const t = cur(); if (t && typeof bpmEst === 'function') bpm = +bpmEst(t) || 100; } catch (e) {}
  while (bpm > 135) bpm /= 2;                                        /* very fast songs: nod on every second beat */
  while (bpm < 70) bpm *= 2;
  const s = Math.max(.42, Math.min(.86, 60 / bpm));
  if (Math.abs(s - beatS) > .04) { beatS = s; R.style.setProperty('--beat', s.toFixed(3) + 's'); }
}

let listening = false, hypeUntil = 0, nextHype = Date.now() + 40000;
function state() {
  if (listening) return 'listen';
  if (!isRun()) return 'idle';
  if (isPaused()) return 'paused';
  if (isMix()) return 'mix';
  if (Date.now() < hypeUntil) return 'hype';
  return 'play';
}

let lastId = '', lastState = '', announcedFor = '', lastChat = Date.now(), lastMix = false;
function tick() {
  if (document.hidden) return;
  const st = state();
  if (st === 'idle' || st === 'paused') { if (R.style.getPropertyValue('--beat') !== '') { R.style.removeProperty('--beat'); beatS = 0; } }
  else setBeat();
  if (st !== lastState) { R.dataset.state = st; lastState = st; }
  if (listening || !isRun() || isPaused()) return;
  const now = Date.now(), t = cur(), id = t ? t.id : '';

  /* a new song started */
  if (id && id !== lastId) {
    lastId = id; announcedFor = '';
    if (Math.random() < .45 && now - lastSayEnd > 9000) say('Now spinning: <b>' + esc(nameOf(t)) + '</b> 🎶', 3600, 1);
  }
  /* the mix starts */
  const mixing = isMix();
  if (mixing && !lastMix) {
    const n = nxt();
    say(n ? 'Mixing into <b>' + esc(nameOf(n)) + '</b> 🎛️🔥' : 'Mixing it up! 🎛️🔥', 4200, 2);
  }
  lastMix = mixing;
  /* about to mix: "get ready" */
  if (!mixing && id && announcedFor !== id) {
    try {
      const p = P[active], d = p.getDuration(), c = p.getCurrentTime(), L = limitFor(d, st_(), active), rem = L - c;
      if (d > 0 && rem > 3 && rem < 13) {
        announcedFor = id;
        const n = nxt();
        if (n) say(rnd(['Get ready! ', 'Heads up! ', 'Here it comes! ']) + '<b>' + esc(nameOf(n)) + '</b> is coming ' + rnd(['🚀', '🎉', '🔥', '🪩']), 5200, 2);
      }
    } catch (e) {}
  }
  /* hands up: every 35 to 60 seconds, for about 8 seconds */
  if (!mixing && now > nextHype) {
    hypeUntil = now + 8000; nextHype = now + 35000 + Math.random() * 25000;
    say(rnd(['Hands up! 🙌', "Let's go! 🔥", 'Put your hands in the air! 🙌', 'Turn it up! 🔊']), 3600, 1);
  }
  /* a party line now and then */
  if (!mixing && now - lastChat > 42000 + Math.random() * 20000 && now - lastSayEnd > 12000 && sayUntil === 0) {
    lastChat = now; say(rnd(LINES), 4200, 1);
  }
}
const st_ = () => { try { return st[active] || 0; } catch (e) { return 0; } };           /* the song's start second (app.js `st`) */
setInterval(tick, 1000);
document.addEventListener('visibilitychange', () => R.classList.toggle('rb-off', document.hidden));

/* ------------------------------------------------------------------------------------------------ voice: tap, talk, play */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, pausedByMe = false, listenT = 0, gotFinal = false, gotAny = false;

function duck() { try { if (isRun() && !isPaused()) { pausedByMe = true; togglePause(); } } catch (e) {} }
function unduck() { try { if (pausedByMe && isRun() && isPaused()) togglePause(); } catch (e) {} pausedByMe = false; }

function stopListen(silent) {
  clearTimeout(listenT);
  listening = false;
  if (rec) { const r = rec; rec = null; try { r.onend = r.onerror = r.onresult = null; r.abort(); } catch (e) {} }
  if (!silent) R.dataset.state = state();
}

function typedFallback(msg) {
  stopListen(true); listening = false; R.dataset.state = state();
  say((msg ? esc(msg) + '<br>' : '') + 'Type the song or artist:' +
    '<form><input type="text" placeholder="e.g. Sheebah Nkujjukira" aria-label="Song or artist" autocomplete="off" autocapitalize="off"><button type="submit">Play</button></form>', 20000, 3, true);
  const f = SAY.querySelector('form'), i = SAY.querySelector('input');
  if (f) f.onsubmit = e => { e.preventDefault(); const v = i.value.trim(); if (!v) return; hide(); handle(v); };
  setTimeout(() => { try { i && i.focus(); } catch (e) {} }, 60);
}

function startListen() {
  if (listening) { stopListen(); hide(); unduck(); return; }
  if (!SR || /\bTV\b|SMART-TV|SmartTV|Tizen|Web0S|WebOS|AFT|BRAVIA|CrKey/i.test(navigator.userAgent)) return typedFallback('Type the song, same as the Search box.');   /* TVs and some browsers have no voice service: go straight to typing */
  let r;
  try { r = new SR(); } catch (e) { return typedFallback(); }
  rec = r; gotFinal = false; gotAny = false;
  r.lang = (navigator.language || 'en-US'); r.interimResults = true; r.maxAlternatives = 3; r.continuous = false;
  duck();
  listening = true; R.dataset.state = 'listen';
  say('I\'m listening… 🎤<small>Say a song or artist, like "play Nkujjukira"</small>', 0, 3, true);
  r.onresult = e => {
    gotAny = true;
    let txt = '', fin = false;
    for (let k = e.resultIndex; k < e.results.length; k++) { txt += e.results[k][0].transcript; if (e.results[k].isFinal) fin = true; }
    txt = txt.trim();
    if (!txt) return;
    if (fin) { gotFinal = true; stopListen(); handle(txt); }
    else say('<span class="rb-heard">“' + esc(txt) + '”</span>', 0, 3, true);
  };
  r.onerror = e => {
    const why = e && e.error;
    if (why === 'no-speech' || why === 'aborted') return;               /* onend explains */
    stopListen(); unduck();
    if (why === 'not-allowed' || why === 'service-not-allowed') typedFallback('The microphone is blocked here. Allow the mic for this site, or type it.');
    else if (why === 'network' || why === 'audio-capture' || why === 'language-not-supported') typedFallback("I can't use the microphone here, so just type it:");
    else say("Sorry, I couldn't hear that. Tap me and try again. 🎤", 4000, 3);
  };
  r.onend = () => {
    if (rec !== r) return;
    stopListen();
    if (!gotFinal) { unduck(); say(gotAny ? "I didn't catch that. Tap me and try again. 🎤" : "I didn't hear anything. Tap me and try again. 🎤", 4000, 3); }
  };
  try { r.start(); } catch (e) { stopListen(); unduck(); return typedFallback(); }
  listenT = setTimeout(() => { if (rec === r) { try { r.stop(); } catch (e) {} } }, 12000);
}

/* ------------------------------------------------------------------------------------------------ understand what was said */
const GENRE_RX = /^(afrobeats?|afropop|afroswing|amapiano|gengetone|bongo flava|hip hop|hiphop|rap|r and b|r&b|rnb|dancehall|reggae|gospel|pop|house|drill|uk drill|trap|jazz|rock|soul|lo-?fi|latin|reggaeton|k-?pop|highlife|old school|throwbacks?)( music| songs| hits| mix)?$/i;
function parse(raw) {
  let s = String(raw || '').toLowerCase().replace(/[.,!?"“”]/g, ' ').replace(/\s+/g, ' ').trim();
  s = s.replace(/^(hey|hi|hello|ok|okay|yo|ey)[ ,]+/, '').replace(/^(dj|robot|auto dj)[ ,]+/, '').trim();
  if (!s) return { cmd: 'none' };
  if (/^(pause|stop|hold on|wait|be quiet|silence)( the)?( music| song| it)?$/.test(s)) return { cmd: 'pause' };
  if (/^(resume|continue|unpause|keep going|go on|play)( the)?( music| song| it)?$/.test(s)) return { cmd: 'resume' };
  if (/^(next|skip|next song|skip this|skip it|skip song|play next|mix next|another one|change( the)? song)$/.test(s)) return { cmd: 'next' };
  if (/^(previous|back|go back|last song|previous song|play previous|play the last one)$/.test(s)) return { cmd: 'prev' };
  s = s.replace(/^(can|could|would|will) you( please)? /, '').replace(/^please /, '');
  s = s.replace(/^(i (want|wanna|would like|'d like|need) (you )?to (hear|listen to|play)|i want you to play|let me hear|let's hear|lets hear|put on|throw on|turn on|start|queue( up)?|add|i want|give me|show me|find( me)?|search( for)?)( me)? ?/, '');
  s = s.replace(/^play( me)?( some| the| a| song| songs| music| for me)*( by| from| of)? ?/, '');
  s = s.replace(/^(some|the|a|song|songs|music|by|from) /, '').replace(/ (please|for me|now|thanks|thank you)$/g, '').trim();
  let next = false;
  if (/ (next|after this|after this one|up next|after this song)$/.test(s)) { next = true; s = s.replace(/ (next|after this|after this one|up next|after this song)$/, '').trim(); }
  if (!s) return { cmd: 'none' };
  return { cmd: 'play', q: s, next };
}

async function find(q) {
  let mode = 'audio';
  try { if (typeof srcMode === 'string' && (srcMode === 'audio' || srcMode === 'video')) mode = srcMode; } catch (e) {}
  let items = [];
  try { if (window.smartSearch) items = await window.smartSearch(q, 12, mode); } catch (e) {}
  if (!items.length) { try { items = await search(q, 12); } catch (e) { if (!items.length) throw e; } }
  return items;
}

async function handle(text) {
  const p = parse(text);
  const heard = '<span class="rb-heard">“' + esc(text) + '”</span>';
  try {
    if (p.cmd === 'none') { unduck(); return say("I didn't catch a song name. Tap me and try again. 🎤", 4000, 3); }
    if (p.cmd === 'pause') { pausedByMe = false; if (isRun() && !isPaused()) togglePause(); return say('Paused. ⏸️', 2600, 3); }
    if (p.cmd === 'resume') { pausedByMe = false; if (isPaused()) togglePause(); else if (!isRun()) togglePause(); return say("Let's go! ▶️", 2600, 3); }
    if (p.cmd === 'next') { pausedByMe = false; if (isPaused()) togglePause(); nextSong(); return say('Next one! ⏭️', 2600, 3); }
    if (p.cmd === 'prev') { pausedByMe = false; if (isPaused()) togglePause(); prevSong(); return say('Going back! ⏮️', 2600, 3); }

    say(heard + '<small>Looking for it…</small>', 0, 3, true);
    const items = await find(p.q);
    if (!items.length) { unduck(); return say(heard + '<small>I couldn\'t find an official song for that. Try again with the artist name. 🎤</small>', 6000, 3); }

    /* a whole artist or a genre -> a mix; one song -> play that song */
    const qn = G.norm(p.q), top = items.slice(0, 8);
    const by = {};
    top.forEach(t => { const k = G.norm(G.stripCh(t.ch)); (by[k] = by[k] || new Set()).add(G.norm(t.title)); });
    const lead = Object.entries(by).sort((a, b) => b[1].size - a[1].size)[0];
    const isArtist = lead && lead[0] && lead[1].size >= 5 && (qn.includes(lead[0]) || lead[0].includes(qn)) && qn.split(' ').length <= 3;
    const isGenre = GENRE_RX.test(p.q.trim());
    pausedByMe = false;
    if (p.next && !isArtist && !isGenre) {
      playNext(items[0]); if (isPaused()) togglePause();
      return say(heard + '<small>Plays next: <b>' + esc(nameOf(items[0])) + '</b> ✅</small>', 5000, 3);
    }
    if (isArtist || isGenre) {
      setQueue(items.slice(0, 20));
      if (isPaused()) togglePause();
      return say(heard + '<small>' + (isArtist ? 'Playing <b>' + esc(G.stripCh(items[0].ch) || p.q) + '</b> 🔥' : 'Playing a <b>' + esc(p.q) + '</b> mix 🔥') + '</small>', 5200, 3);
    }
    playNow(items[0]);
    setTimeout(() => { try { if (isPaused()) togglePause(); } catch (e) {} }, 400);
    say(heard + '<small>Playing <b>' + esc(nameOf(items[0])) + '</b> 🎶</small>', 5200, 3);
  } catch (e) {
    unduck();
    say("Hmm, the search didn't work: " + esc((e && e.message) || 'try again') + '. Try again in a moment.', 6000, 3);
  }
}

/* ------------------------------------------------------------------------------------------------ click */
R.addEventListener('click', e => { if (e.target.closest('.rb-say form')) return; if (SAY.querySelector('form')) hide(); startListen(); });
R.addEventListener('keydown', e => { if ((e.key === 'Enter' || e.key === ' ') && !e.target.closest('.rb-say')) { e.preventDefault(); startListen(); } });
SAY.addEventListener('click', e => e.stopPropagation());

/* first visit: introduce itself once */
setTimeout(() => {
  try { if (!localStorage.getItem('adjRobotHi')) { say("Hi, I'm your DJ! 👋<small>Tap me and say a song to play.</small>", 7000, 2); localStorage.setItem('adjRobotHi', '1'); } } catch (e) {}
}, 2500);

window.djRobot = { say: (m, ms) => say(esc(m), ms || 4000, 2), handle, listen: startListen, parse };
})();
