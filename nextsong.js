/* nextsong.js: the radio's "up next" engine, in the style of YouTube's autoplay radio.
   It chooses each next song from the song that is playing now, lightly weighted by the last few songs, and keeps the beat, tempo, energy and vibe
   in one pocket. It only READS METADATA (title, channel, tags, topics, description, duration, release year) and your listening history:
   it never touches the audio of a YouTube video.

   Where it plugs in: brain.js smartPick() asks window.djNext.pick() first when the radio is on and the Artist lock is off.
   If the engine has nothing to offer it returns false and brain.js's own vibePick() runs exactly as before. The Artist lock (10-song slots),
   Manual DJ, the crossfades, your taste profile (adj_taste), the time-of-day habits and the blocked list are all untouched and still used.

   WHAT IT SCORES (candidate = a song waiting in the queue, up to 60 songs ahead)
     Genre + sub-vibe   : trap / drill / boom-bap / melodic hip hop / afrobeats / amapiano / dancehall / slow R&B ... from title, tags, topics, description.
                          Different family (gospel vs urban) is shut out; unrelated sub-style is heavily penalised; a neighbouring one is allowed (the 20%).
     Tempo + energy     : BPM from the title / description when it says so, else your bpmEst() table. Half-time / double-time counts as a match
                          (a 140 trap beat sits with a 70 hip hop beat). Energy 0..1 from BPM and mood words. A slow song never follows a banger.
     Artist, era, scene : collaborator or featured artist, artists seen together in this session, same channel / label, shared tags, release year.
     Momentum           : the song playing counts fully; the 5 songs before it add up to half as much, newest first.
     Your feedback      : early skips push that artist / sub-style / tempo / energy down at once and the queue is re-ranked on the spot;
                          songs that play through, are replayed or loved push them up. Fades slowly, so one skip never wipes out a taste.
     Anti-repeat        : a song (or the same song from another upload) is not played again for 100 songs; the same artist is never back to back,
                          rarely inside 3 songs, and at most twice in 10.
     80 / 20            : 4 picks in 5 are the tightest fit; 1 in 5 is a close neighbour (nearby sub-style, same tempo and energy). Never two neighbours in a row,
                          so the radio drifts gradually instead of jumping.

   Console:  djNext.status()  djNext.last  djNext.reset()  djNext.config({adjacent:.2,window:60})   */
(() => {
'use strict';
const J = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
const W = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const CFG = Object.assign({ adjacent: 0.2, window: 200, histW: [.2, .14, .09, .05, .02], noRepeat: 100 }, J('adjNSCfg', {}));

/* ---------------------------------------------------------------- 1. what a song is, from its metadata */
/* sub-styles, most specific first: [name, pattern, typical BPM, family] */
const SUBS = [
  ['drill',     /\b(uk |ny |afro |brooklyn )?drill\b/,                          142, 'hiphop'],
  ['trap',      /\btrap\b|\btrapsoul\b/,                                        140, 'hiphop'],
  ['boombap',   /boom ?bap|old school (hip|rap)|golden (era|age)|90s (hip|rap)|conscious (hip|rap)/, 90, 'hiphop'],
  ['melodic',   /melodic (rap|hip|trap)|rap(\/| and | & )r&b|emo rap/,           128, 'hiphop'],
  ['hiphop',    /hip.?hop|\brap\b|\bgrime\b|\bmc\b/,                             92, 'hiphop'],
  ['amapiano',  /amapiano|log drum|yanos|private school/,                       112, 'afro'],
  ['afroswing', /afroswing|afro ?swing/,                                         100, 'afro'],
  ['gengetone', /gengetone|kidandali|bongo flava|singeli|genge/,                 104, 'afro'],
  ['afrobeats', /afrobeats?|afropop|afro ?pop|naija|nigerian pop|afro fusion/,   102, 'afro'],
  ['highlife',  /highlife|afro ?soul/,                                            98, 'afro'],
  ['dancehall', /dancehall|dance hall/,                                          100, 'island'],
  ['reggae',    /reggae|roots|lovers rock|reggaeton/,                             82, 'island'],
  ['slowrnb',   /slow jam|slow r&?b|quiet storm|late night r&?b|bedroom r&?b|soulful r&?b/, 68, 'rnb'],
  ['rnb',       /r&b|\brnb\b|r and b/,                                            84, 'rnb'],
  ['soul',      /\bsoul\b|neo.?soul|motown/,                                      80, 'rnb'],
  ['house',     /\bhouse\b|\bedm\b|techno|electro|deep house|afro house|club mix/, 124, 'dance'],
  ['lofi',      /lo-?fi|chillhop/,                                                80, 'chill'],
  ['pop',       /\bpop\b|dance pop|synth.?pop/,                                  108, 'pop'],
  ['worship',   /worship|hymn|adoration/,                                         72, 'gospel'],
  ['gospel',    /gospel|praise|christian|ccm|church/,                             92, 'gospel'],
  ['rock',      /\brock\b|metal|punk|grunge|indie/,                              120, 'rock'],
  ['jazz',      /jazz|blues|swing|classical|orchestra/,                           90, 'jazz'],
  ['latin',     /latin|salsa|bachata|cumbia|k-?pop/,                             100, 'latin']
];
/* which sub-styles sit next to each other: the 20% "closely related" picks come from here */
const NEAR = {
  trap: ['drill', 'hiphop', 'melodic'], drill: ['trap', 'hiphop'], boombap: ['hiphop', 'melodic', 'soul'], melodic: ['trap', 'hiphop', 'rnb'], hiphop: ['trap', 'boombap', 'melodic', 'drill', 'rnb'],
  amapiano: ['afrobeats', 'house', 'afroswing'], afroswing: ['afrobeats', 'rnb', 'dancehall'], gengetone: ['afrobeats', 'dancehall'], afrobeats: ['afroswing', 'amapiano', 'dancehall', 'highlife', 'pop', 'gengetone'],
  highlife: ['afrobeats'], dancehall: ['afrobeats', 'reggae', 'afroswing', 'gengetone'], reggae: ['dancehall'], slowrnb: ['rnb', 'soul'], rnb: ['slowrnb', 'soul', 'afroswing', 'pop', 'melodic'],
  soul: ['rnb', 'slowrnb', 'boombap'], house: ['amapiano', 'pop'], lofi: ['slowrnb', 'soul'], pop: ['rnb', 'afrobeats', 'house'], worship: ['gospel'], gospel: ['worship'], rock: [], jazz: ['soul'], latin: ['pop']
};
const HI = /remix|club|dance|party|banger|hype|turn up|bounce|gbedu|street|freestyle|upbeat|energetic|workout|fire|\bhard\b|crank/i;
const LO = /slowed|acoustic|sad|piano|ballad|chill|sleep|calm|unplugged|reverb|romantic|love song|worship|relax|soft|slow|ambient|lullaby|cry|heartbreak/i;
const MOODS = [['party', /party|club|dance|turn up|bounce|banger|weekend|vibes?/i], ['love', /love|romantic|baby|heart|lover|kiss/i], ['sad', /sad|cry|pain|broken|heartbreak|lonely|miss you/i],
  ['hype', /hype|drill|fire|savage|diss|freestyle|hard|crank|aggressive/i], ['chill', /chill|relax|calm|smooth|slow|sleep|lofi|lo-fi/i], ['spiritual', /worship|praise|gospel|jesus|god|church|hymn/i]];

const MET = () => (typeof meta !== 'undefined' ? meta : {}), DUR = () => (typeof durs !== 'undefined' ? durs : {});
const text = t => { const x = MET()[t.id]; return (x ? [x.title, x.ch, x.desc, ...(x.tags || []), ...(x.topics || [])] : [t.title, t.ch]).join(' | ').toLowerCase(); };
const nrm = t => { try { return window.normSeed ? normSeed(t) : null; } catch (e) { return null; } };
const akey = t => { const n = nrm(t); if (n && n.ak) return n.ak; try { return artKey(names(t).art || t.ch || ''); } catch (e) { return (t.ch || '').toLowerCase(); } };
const skey = t => { const n = nrm(t); return n ? n.key : t.id; };

const PC = new Map();                                            /* profile cache: id -> profile (rebuilt when the metadata arrives) */
function prof(t) {
  const x = MET()[t.id], ck = t.id + (x && x.full ? 'f' : x ? 'm' : '-');
  const hit = PC.get(t.id); if (hit && hit.ck === ck) return hit;
  const h = text(t), n = nrm(t), title = ((t.title || '') + ' ' + (t.ch || '')).toLowerCase();
  const subs = SUBS.filter(s => s[1].test(h)).map(s => s[0]);
  /* a style named in the title / channel counts for more than one that only appears in a long description */
  const strong = SUBS.filter(s => s[1].test(title)).map(s => s[0]);
  const fam = [...new Set(subs.map(s => (SUBS.find(z => z[0] === s) || [])[3]))].filter(Boolean);
  /* tempo: a number the uploader wrote, else the first sub-style's usual tempo, else the app's own estimate */
  let bpm = null; const m = h.match(/\b(\d{2,3})\s?bpm\b/); if (m && +m[1] >= 55 && +m[1] <= 200) bpm = +m[1];
  if (bpm == null) { const s = SUBS.find(z => (strong[0] || subs[0]) === z[0]); bpm = s ? s[2] : (typeof window.bpmEst === 'function' ? window.bpmEst(t) : 100); }
  if (!m && !subs.length && ((HI.test(h) ? 1 : 0) - (LO.test(h) ? 1 : 0)) < 0 && bpm > 80) bpm = 76;   /* nothing says the style, but the words say slow */
  const real = window.djTempo && window.djTempo.get(t.id);   /* looked up or tapped: beats every guess */
  if (real) bpm = real;
  else if (/sped up|nightcore|speed up/.test(h)) bpm += 25; else if (/slowed/.test(h)) bpm -= 25; else if (/remix|party|banger/.test(h)) bpm += 8;
  const kw = (HI.test(h) ? 1 : 0) - (LO.test(h) ? 1 : 0);
  const energy = clamp(.5 + (bpm - 95) / 110 + .14 * kw, 0, 1);
  const mood = MOODS.filter(z => z[1].test(title)).map(z => z[0]);
  const tags = new Set(((x && x.tags) || []).filter(g => g.length > 2 && !/^(music|official|video|audio|new|lyrics?|song|songs|\d{4})$/.test(g)));
  let year = null; try { year = window.djEra && window.djEra.year(t); } catch (e) {}
  const arts = n ? n.arts.map(a => artKey(a)).filter(a => a.length > 2) : [];
  const p = { ck, id: t.id, ak: akey(t), key: skey(t), arts, ch: (x && x.chId) || t.chId || '', subs: strong.length ? [...new Set([...strong, ...subs])] : subs, strong, fam, bpm, energy,
    slow: bpm < 82 || energy < .3, mood, tags, year, dur: DUR()[t.id] || 0, kw };
  window.djTempoClear = () => PC.clear();
  PC.set(t.id, p); if (PC.size > 1500) [...PC.keys()].slice(0, 300).forEach(k => PC.delete(k));
  return p;
}

/* ---------------------------------------------------------------- 2. how well two songs sit together */
const bpmDist = (a, b) => Math.min(Math.abs(a - b), Math.abs(a * 2 - b) * 1.15, Math.abs(a - b * 2) * 1.15);   /* half / double time is nearly as good as the same tempo */
const jac = (A, B) => { if (!A.size || !B.size) return 0; let i = 0; A.forEach(x => B.has(x) && i++); return i / (A.size + B.size - i); };
const arrOv = (a, b) => a.filter(x => b.includes(x)).length;
const nearOf = (s) => NEAR[s] || [];
const isNear = (a, b) => a.subs.some(s => nearOf(s).some(n => b.subs.includes(n)));

/* genre + sub-vibe: -40 .. +24 */
function genre(a, c) {
  let s = 0;
  if (a.fam.length && c.fam.length) {
    const FAMILY_OK = { hiphop: ['hiphop', 'rnb'], afro: ['afro', 'island', 'rnb', 'pop', 'dance'], island: ['island', 'afro'], rnb: ['rnb', 'hiphop', 'afro', 'pop'], dance: ['dance', 'afro', 'pop'], pop: ['pop', 'rnb', 'afro', 'dance'] };
    const ok = a.fam.some(f => c.fam.includes(f)) || a.fam.some(f => (FAMILY_OK[f] || []).some(g => c.fam.includes(g)));
    if (!ok) s -= 30;                                                   /* gospel after rock, hip hop after worship... */
    if (a.fam.includes('gospel') !== c.fam.includes('gospel')) s -= 14;
  }
  if (a.subs.length && c.subs.length) {
    const same = arrOv(a.subs, c.subs), strong = arrOv(a.strong, c.strong);
    if (same) s += 12 + Math.min(6, same * 3) + Math.min(6, strong * 3);
    else if (isNear(a, c)) s += 2;                                     /* neighbouring style: fine for the 20%, not rewarded as a match */
    else s -= 12;                                                       /* trap into slow R&B, drill into highlife */
  }
  s += Math.min(4, jac(a.tags, c.tags) * 14);
  if (a.mood.length && c.mood.length) s += arrOv(a.mood, c.mood) ? 2 : (a.mood.includes('party') && c.mood.includes('sad') || a.mood.includes('sad') && c.mood.includes('party') ? -5 : 0);
  return s;
}
/* beat, tempo and energy: -34 .. +24 */
function beat(a, c) {
  const d = bpmDist(a.bpm, c.bpm), de = Math.abs(a.energy - c.energy);
  let s = 14 - d * .55 + (d <= 6 ? 4 : 0);                              /* within 6 BPM: a seamless blend */
  s -= de * 26;
  if (a.energy >= .55 && c.slow) s -= 24;                              /* a banger never lands on a ballad */
  if (a.slow && c.energy >= .72) s -= 14;                               /* ...and a slow song does not jump to a banger either */
  if (a.dur && c.dur) s += Math.max(-1, 2 - Math.abs(a.dur - c.dur) / 40);   /* similar length: a similar kind of song */
  return s;
}
/* artist, era and scene: -6 .. +14. (Spacing between the same artist is handled separately.) */
function scene(a, c, co) {
  let s = 0;
  if (c.arts.includes(a.ak) || a.arts.includes(c.ak) || arrOv(a.arts, c.arts) > 0) s += 6;       /* featured / collaborator */
  else if (co.get(a.ak) && co.get(a.ak).has(c.ak)) s += 4;             /* seen together in this session's songs */
  if (a.ch && a.ch === c.ch) s += 2;                                    /* same channel / label */
  if (a.year && c.year) { const d = Math.abs(a.year - c.year); s += d <= 2 ? 4 : d <= 5 ? 2 : d > 10 ? -3 : 0; }
  return s;
}

/* ---------------------------------------------------------------- 3. the session: what was played, and what you did about it */
let played = J('adjNSplayed', []).slice(-150);                   /* [{id, key, ak}] oldest first; the playing song is the last */
const savePlayed = () => W('adjNSplayed', played.slice(-150));
let FB = Object.assign({ ar: {}, sub: {}, fam: {}, bpm: {}, en: {} }, J('adjNS', {}));
const saveFB = () => W('adjNS', FB);
const binB = b => Math.round(b / 10) * 10, binE = e => Math.round(e * 4) / 4;
function bump(t, d, why) {                                       /* d < 0 teaches "less of this", d > 0 "more of this" */
  if (!t) return;
  const p = prof(t);
  for (const k of ['ar', 'sub', 'fam', 'bpm', 'en']) for (const x in FB[k]) { FB[k][x] *= .985; if (Math.abs(FB[k][x]) < .05) delete FB[k][x]; }   /* old lessons fade slowly */
  const add = (o, k, v) => { if (k !== '' && k != null) o[k] = clamp((o[k] || 0) + v, -6, 6); };
  add(FB.ar, p.ak, d);
  p.subs.slice(0, 3).forEach(s => add(FB.sub, s, d * .7));
  p.fam.forEach(f => add(FB.fam, f, d * .4));
  add(FB.bpm, binB(p.bpm), d * .5); add(FB.en, binE(p.energy), d * .4);
  saveFB(); NS.lastFeedback = { song: t.title, d, why };
}
function fbScore(p) {
  const g = (o, k) => o[k] || 0;
  const sub = p.subs.length ? p.subs.slice(0, 3).reduce((a, s) => a + g(FB.sub, s), 0) / Math.min(3, p.subs.length) : 0;
  const near = (o, k, step) => g(o, k) + .5 * (g(o, k - step) + g(o, k + step));   /* a skip at 100 BPM also pushes 90 and 110 down a little */
  return clamp(g(FB.ar, p.ak) * .9 + sub * .9 + p.fam.reduce((a, f) => a + g(FB.fam, f), 0) * .3 + near(FB.bpm, binB(p.bpm), 10) * .45 + near(FB.en, binE(p.energy), .25) * .35, -14, 12);
}

/* artists that show up together in this session's songs (a "co-listening" graph built from the titles: A feat. B, A x B ...) */
const CO = new Map();
function learnCo(list) {
  list.forEach(t => { const p = prof(t), all = [p.ak, ...p.arts].filter(Boolean); all.forEach(a => all.forEach(b => { if (a !== b) { (CO.get(a) || CO.set(a, new Set()).get(a)).add(b); } })); });
  if (CO.size > 4000) [...CO.keys()].slice(0, 800).forEach(k => CO.delete(k));
}

/* ---------------------------------------------------------------- 4. picking the next song */
const taste = () => J('adj_taste', { tr: {}, ar: {} });
const brainHr = () => { const h = new Date().getHours(), b = h < 5 ? 'night' : h < 12 ? 'morning' : h < 18 ? 'afternoon' : 'evening'; return (J('adjBrain', {}).h || {})[b] || {}; };
const hist = () => played.filter(x => x.id !== (queue[idx] && queue[idx].id)).slice(-5).reverse();   /* newest first, not counting the playing song */
const byId = id => queue.find(t => t.id === id) || (J('adjRecent', []).find(r => r.id === id));
let kinds = [];                                                  /* "tight" / "adjacent" of the last picks */

function rank(cur) {
  const a = prof(cur), T = taste(), hr = brainHr(), co = CO;
  const H = hist().map((h, i) => ({ p: PC.get(h.id) || (byId(h.id) ? prof(byId(h.id)) : null), w: CFG.histW[i] || 0 })).filter(h => h.p);
  const recentIds = new Set(played.slice(-CFG.noRepeat).map(x => x.id)), recentKeys = new Set(played.slice(-CFG.noRepeat).map(x => x.key));
  const last = played.slice(-10), cnt = {}; last.forEach(x => { cnt[x.ak] = (cnt[x.ak] || 0) + 1; });
  const back3 = new Set(played.slice(-4).map(x => x.ak).concat([a.ak]));
  const ce = (window.djEn && djEn(cur)) || 0;
  const out = [];
  const end = Math.min(queue.length, idx + 1 + CFG.window);
  for (let i = idx + 1; i < end; i++) {
    const t = queue[i]; if (!t || t.id === cur.id) continue;
    if (window.djEn && Math.abs(djEn(t) - ce) >= 2) continue;      /* the app's energy guard stays: a slow song never jumps to a banger */
    const c = prof(t);
    if (recentIds.has(t.id) || recentKeys.has(c.key) || c.key === a.key) continue;   /* never replay, never the same song from another upload */
    let s = genre(a, c) + beat(a, c) + scene(a, c, co);
    let hw = 0, hs = 0; H.forEach(h => { hs += h.w * (genre(h.p, c) + beat(h.p, c)); hw += h.w; });   /* the last 5 songs: a gentle pull, so the flow carries on */
    if (hw) s += hs;                                                /* (weights already sum to .5, so the playing song stays the main anchor) */
    /* spacing */
    if (back3.has(c.ak)) s -= 30;                                   /* same artist as one of the last 3 songs: only if nothing else fits */
    else if ((cnt[c.ak] || 0) >= 2) s -= 12 * (cnt[c.ak] - 1);
    if (new Set(last.map(x => x.ak)).size < 4 && !last.some(x => x.ak === c.ak)) s += 3;   /* the radio is circling a few artists: new faces help */
    /* what you did, what you love, the hour of the day */
    s += fbScore(c);
    s += clamp(((T.tr || {})['yt' + t.id] || 0) + .6 * ((T.ar || {})[(function () { try { return (names(t).art || t.ch || '').slice(0, 40); } catch (e) { return ''; } })()] || 0), -8, 8);
    s += Math.min(3, ((hr[(function () { try { return (names(t).art || t.ch || '').slice(0, 40); } catch (e) { return ''; } })()]) || 0) * .4);
    s -= (i - idx - 1) * .08;                                       /* the radio list's own order (hits first) as a gentle tie-breaker */
    out.push({ i, t, c, s, tight: arrOv(a.subs, c.subs) > 0 || !a.subs.length || !c.subs.length, near: isNear(a, c) });
  }
  if (window.djOldSession && window.djOldSession()) {          /* old session: proven old songs go first */
    const old = out.filter(z => window.djEra.of && window.djEra.of(z.t) === 'old');
    if (old.length) return { a, out: old };
  }
  return { a, out };
}

function adjacentOK(a, x) {                                      /* a close neighbour: nearby style, same tempo and energy, nothing slow after a banger */
  const c = x.c;
  if (a.fam.length && c.fam.length && !a.fam.some(f => c.fam.includes(f)) && !(x.near)) return false;
  if (bpmDist(a.bpm, c.bpm) > 16 || Math.abs(a.energy - c.energy) > .22) return false;
  if (a.energy >= .55 && c.slow) return false;
  if (x.tight) return false;                                       /* same sub-style = the tight pocket, not a neighbour */
  return !!(x.near || arrOv(a.arts, c.arts) > 0 || CO.get(a.ak) && CO.get(a.ak).has(c.ak));   /* related, but not the same pocket */
}
const wpick = list => {                                          /* weighted choice among the best few, so it is not the same answer every time */
  const top = list.slice(0, 3).filter(x => x.s >= list[0].s - 5);
  const w = top.map((x, k) => Math.exp((x.s - list[0].s) / 3) * (k ? 1 : 1.4)), sum = w.reduce((p, q) => p + q, 0);
  let r = Math.random() * sum; for (let k = 0; k < top.length; k++) { r -= w[k]; if (r <= 0) return top[k]; } return top[0];
};

const ON = () => J('adjNSOff', 0) !== 1;
function pick(why) { return window.__windowed ? window.__windowed(_pick)(why) : _pick(why); }
function _pick(why) {
  if (typeof djOn !== 'undefined' && !djOn) return false;           /* DJ off: the list plays in its own order, nothing is moved */
  if (!ON()) return false;                                         /* switched off in Settings: brain.js's vibePick() runs as before */
  if (!queue.length || idx + 1 >= queue.length) return false;
  const cur = queue[idx]; if (!cur) return false;
  /* songs you already disliked still go (same rule as before) */
  try { const T = taste(); for (let i = Math.min(queue.length, idx + 12) - 1; i > idx; i--) if (((T.tr || {})['yt' + queue[i].id] || 0) <= -4) queue.splice(i, 1); } catch (e) {}
  if (idx + 1 >= queue.length) return false;
  learnCo(queue.slice(Math.max(0, idx - 2), idx + 1 + CFG.window));
  const ranked = rank(cur), a = ranked.a;
  let out = ranked.out;
  if (!out.length) return false;                                   /* nothing fits the rules: brain.js's vibePick() takes over */
  /* BEAT FIRST: only songs close in tempo and energy compete. If none is close, take the nearest, so the change is a step and not a drop. */
  const gap = x => bpmDist(a.bpm, x.c.bpm) + 100 * Math.abs(a.energy - x.c.energy);
  const fit = (d, e) => out.filter(x => bpmDist(a.bpm, x.c.bpm) <= d && Math.abs(a.energy - x.c.energy) <= e && !(a.energy >= .55 && x.c.slow));
  let close = fit(8, .15);
  if (!close.length) close = fit(16, .25);
  if (!close.length) { const min = Math.min(...out.map(gap)); close = out.filter(x => gap(x) <= min + 5); }
  out = close;
  const other = out.filter(x => x.c.ak !== a.ak);                  /* the same artist never plays back to back, unless it is all that is left */
  if (other.length) out = other;
  out.sort((x, y) => y.s - x.s);
  /* about 1 pick in 5 is a close neighbour. When the last picks had none (nothing close was on offer) the chance rises, so the share stays near 20%. */
  const recentK = kinds.slice(-10), adjN = recentK.filter(k => k === 'adjacent').length, owed = CFG.adjacent * recentK.length - adjN;
  const pAdj = owed >= .8 ? Math.min(.6, CFG.adjacent + owed * .2) : adjN > CFG.adjacent * recentK.length ? CFG.adjacent * .3 : CFG.adjacent;
  const wantAdj = Math.random() < pAdj && kinds[kinds.length - 1] !== 'adjacent' && kinds.length >= 2;   /* never two neighbours in a row, never in the first 2 songs */
  let ch = null, kind = 'tight';
  if (wantAdj) { const adj = out.filter(x => adjacentOK(a, x) && x.s > out[0].s - 30); if (adj.length) { ch = wpick(adj); kind = 'adjacent'; } }
  if (!ch) { const tight = out.filter(x => x.tight); ch = wpick(tight.length && tight[0].s > out[0].s - 14 ? tight : out); }
  if (!ch.tight) kind = 'adjacent';                                /* whatever was chosen outside the sub-style is a neighbour move, however it came about */
  kinds = [...kinds.slice(-11), kind];
  if (ch.i > idx + 1) { const [t] = queue.splice(ch.i, 1); queue.splice(idx + 1, 0, t); }
  NS.last = { id: ch.t.id, title: ch.t.title, kind, score: +ch.s.toFixed(1), bpm: ch.c.bpm, energy: +ch.c.energy.toFixed(2), subs: ch.c.subs.slice(0, 3), from: { title: cur.title, bpm: a.bpm, energy: +a.energy.toFixed(2), subs: a.subs.slice(0, 3) }, why: why || 'next' };
  return true;
}

/* ---------------------------------------------------------------- 5. listening feedback: skips, full plays, replays, loves */
let curId = '', playMs = 0, maxT = 0, skipSeen = null, learned = false;
setInterval(() => {                                                /* time actually listened to the playing song (pauses do not count) */
  try {
    if (typeof running === 'undefined' || !running || paused) return;
    playMs += 500;
    const p = P[active], t = p && p.getCurrentTime && p.getCurrentTime(), s = (st && st[active]) || 0;
    if (t != null && queue[idx] && curId === queue[idx].id) {      /* a jump back to the start = a replay: reinforce */
      if (t > maxT) maxT = t;
      else if (maxT - t > 12 && t <= s + 3 && playMs > 15000) { bump(queue[idx], 1.2, 'replay'); maxT = t; }
    }
  } catch (e) {}
}, 500);

function judgeSkip(t, ms) {                                        /* the user pressed Next / swiped away */
  if (!t || learned) return;
  learned = true;
  const sec = ms / 1000;
  if (sec < 15) bump(t, -2.5, 'skipped in ' + Math.round(sec) + 's');
  else if (sec < 30) bump(t, -1.6, 'skipped in ' + Math.round(sec) + 's');
  else if (sec < 60) bump(t, -.5, 'skipped at ' + Math.round(sec) + 's');
  else bump(t, .2, 'listened ' + Math.round(sec) + 's');
}
{                                                                  /* Next, swipe-left and the lock-screen Next button all go through goSong(+1) */
  const o = window.goSong;
  if (typeof o === 'function') window.goSong = function (dir) {
    try {
      if (dir > 0 && running && queue[idx]) {
        const t = queue[idx], before = queue[idx + 1] && queue[idx + 1].id;
        judgeSkip(t, playMs); skipSeen = t.id;
        if (!fading) { pick('re-rank after skip'); if (queue[idx + 1] && queue[idx + 1].id !== before) pre = null; }   /* the song after a skip already reflects the skip */
      }
    } catch (e) {}
    return o.apply(this, arguments);
  };
}
{
  const o = window.onTrack;                                        /* a new song is playing */
  window.onTrack = function () {
    const r = o.apply(this, arguments);
    try {
      const prev = curId, t = queue[idx];
      if (prev && !learned && playMs > 20000 && prev !== (t && t.id)) { const pt = byId(prev); if (pt) bump(pt, playMs > 45000 ? .4 : .1, 'played through'); }   /* it was allowed to play out */
      if (t && t.id !== curId) {
        const p = prof(t);
        played.push({ id: t.id, key: p.key, ak: p.ak }); if (played.length > 160) played = played.slice(-150); savePlayed();
        curId = t.id; playMs = 0; maxT = (st && st[active]) || 0; learned = false;
      }
    } catch (e) {}
    return r;
  };
}
document.getElementById('bLove') && document.getElementById('bLove').addEventListener('click', () => {
  const t = queue[idx]; if (t && typeof loved !== 'undefined' && loved[t.id]) bump(t, 2.5, 'loved');
});

/* Settings: one switch for the whole engine */
try {
  const host = document.getElementById('shSet');
  if (host) {
    const l = document.createElement('label'); l.style.cssText = 'display:block;margin-top:10px;font-size:13px';
    l.innerHTML = '<input type="checkbox" id="nsOn"> Smart radio: the next song follows the beat, tempo, energy and vibe of the one playing, and learns from your skips';
    host.appendChild(l); const cb = l.querySelector('input'); cb.checked = ON();
    cb.onchange = () => W('adjNSOff', cb.checked ? 0 : 1);
  }
} catch (e) {}

/* ---------------------------------------------------------------- the public handle */
const NS = window.djNext = {
  pick,
  last: null, lastFeedback: null,
  profile: t => { const p = prof(t); return { subs: p.subs, family: p.fam, bpm: p.bpm, energy: +p.energy.toFixed(2), mood: p.mood, year: p.year, artist: p.ak }; },
  status: () => ({ played: played.length, recent: played.slice(-5).map(x => x.ak), feedback: FB, kinds, last: NS.last, lastFeedback: NS.lastFeedback }),
  reset: () => { FB = { ar: {}, sub: {}, fam: {}, bpm: {}, en: {} }; saveFB(); played = []; savePlayed(); kinds = []; },
  config: o => { Object.assign(CFG, o || {}); W('adjNSCfg', CFG); return CFG; }
};
})();
