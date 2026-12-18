/* vidguard.js: keeps junk videos out of the player.
 *
 * WHY: when a song's official video could not be found, the app used to accept almost any search hit, so concerts, dance challenges, TikTok clips,
 * covers and fan uploads sometimes played instead of the real song.
 *
 * WHAT IT DOES (one shared rulebook, used by every place that picks a video):
 *   1. bad(title)       -> true for concerts / live shows, challenges, dance covers and choreography, TikTok / shorts, covers, karaoke, reactions,
 *                          rehearsals, interviews, mixes, slowed / sped up edits and the like.
 *   2. merge(regex)     -> the same list joined to an older filter (app.js BAD, smartsearch DROP, radio NONMUSIC, discover JUNK use it).
 *   3. trust(item, ..)  -> how sure we are that a video is the artist's OWN official video: VEVO channel, the artist's own channel, a record label
 *                          channel, or "Official Video" in the title on a channel that carries the artist's name. 0 = do not use.
 *   4. A video is only played in Video mode when it passes all of that AND its length fits the song. Otherwise nothing is played from the
 *      search and the app stays on the audio + poster (no endless hunting, no random video).
 * Must load BEFORE app.js. */
(() => {
'use strict';

/* words that mean "this is not the song's own studio / official video" */
const CONCERT = 'concerts?|in concert|live (at|in|from|on|session|sessions|performance|performances|stream|streaming|set|show|shows|version|recording|band|worship)|\\(live\\)|\\[live\\]|\\blive\\s*$|unplugged|tour (video|vlog|diary|dates)|festival|full show|full set|dj set|live set|soundcheck|sound check|rehearsals?|backstage|after ?party|wedding|nightclub|club performance';
const CHALLENGE = 'challenge|tik ?tok|reels|shorts\\b|#shorts|viral|trending|dance (challenge|cover|video|choreo\\w*|class|routine|tutorial|performance|crew|battle|session|studio)|choreo\\w*|dance by|danced by|dancing to|freestyle dance|dance moves|dance steps|dance workout|zumba|aerobics';
const FAN = 'covers? by|cover (version|song|video|ft|feat)|covered by|\\(cover\\)|\\[cover\\]|\\bcover\\s*$|(piano|guitar|drum|acoustic|violin|sax(ophone)?|flute) cover|remake|parody|fan ?made|fan video|fan edit|unofficial|reactions?|reacts? to|reacting|karaoke|tutorial|how to play|lyrics? video|lyric video|with lyrics|lyrics?\\b|visuali[sz]er|slideshow|status video|whatsapp status|ringtone|edit audio';
const MISC = 'behind the scenes|bts|making of|vlog|interview|podcast|trailer|teaser|highlights|recap|compilation|megamix|dj mix|mixtape|mix \\d{4}|non[- ]?stop|nonstop|mashup|medley|playlist|best of|top \\d+|greatest hits|full album|album stream|\\d+ ?(hours?|hrs?) (of|mix|loop|version|playlist|nonstop|non stop)|sped ?up|speed ?up|slowed|reverb|nightcore|8d audio|bass boosted|prank|memes?\\b|funny|comedy|skit';
const BAD = new RegExp('\\b(?:' + CONCERT + '|' + CHALLENGE + '|' + FAN + '|' + MISC + ')', 'i');

/* the same list but without the lyric / visualizer words: for audio uploads, which are fine in AUDIO mode (the video picker adds them back) */
const BAD_AUDIO_OK = new RegExp('\\b(?:' + CONCERT + '|' + CHALLENGE + '|covers? by|covered by|\\(cover\\)|\\[cover\\]|remake|parody|fan ?made|fan video|unofficial|reactions?|reacts? to|karaoke|tutorial|' + MISC + ')', 'i');

const norm = s => String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/&/g, ' and ').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim();
const STOP = new Set(['the', 'a', 'an', 'and', 'feat', 'ft', 'featuring', 'official', 'audio', 'video', 'music', 'song', 'songs', 'new', 'by', 'x', 'vs', 'with', 'hd', 'mv']);
const toks = s => norm(s).split(' ').filter(t => t.length > 1 && !STOP.has(t));
const stripCh = c => String(c || '').replace(/\s*-\s*topic$/i, '').replace(/vevo$/i, '').replace(/\s*(official|music|records|entertainment|channel|tv|media|ug|uganda)\s*$/ig, '').trim();
const LABEL = /\b(records?|recordings|entertainment|music group|label|studios?|productions?|swangz|avenue|universal|sony|warner|atlantic|def jam|interscope|columbia|rca|republic|capitol|island|emi|mavin|chocolate city|boomplay|empire|yg entertainment|hybe|jyp|smtown)\b/i;
const FANCH = /\b(fan|fans|fanpage|lyrics?|lyrical|karaoke|covers?|tiktok|reacts?|reaction|status|edits?|remix(es)?|mixes|mix|nonstop|jukebox|hits|songs?|playlist|trending|viral|vibes?|music world|new music|latest|top)\b/i;

/* does the text contain a bad word that the SEED song does not have itself? (a song really called "Live Your Life" is allowed) */
function bad(title, seedTitle, lyricsOk) {
  const rx = lyricsOk ? BAD_AUDIO_OK : BAD, t = String(title || '');
  const m = rx.exec(t);
  if (!m) return false;
  if (seedTitle && rx.test(String(seedTitle))) return false;
  return true;
}
function merge(rx) { return new RegExp(rx.source + '|' + BAD_AUDIO_OK.source, 'i'); }

/* how sure are we that this is the artist's own official video?  item: {title, ch, desc}.  artist: the artist's name (string).
   Returns 0 (do not use) .. 1 (certain). */
function trust(item, artist) {
  const title = String(item.title || ''), ch = String(item.ch || ''), desc = String(item.desc || '');
  if (/ - topic$/i.test(ch)) return 0;                                         /* art tracks have no picture of their own */
  if (bad(title, item.seed)) return 0;
  const at = toks(artist), ct = toks(stripCh(ch)), tt = toks(title);
  const vevo = /vevo$/i.test(ch), offT = /official\s*(music\s*)?(video|mv|m\/v)|\(official\)|\[official\]|official video/i.test(title);
  const chHasArtist = at.length > 0 && ct.length > 0 && at.every(a => ct.includes(a));            /* the channel IS the artist ("Sheebah Karungi" / "Sheebah") */
  const chPartArtist = at.length > 0 && at.some(a => a.length > 2 && ct.includes(a));
  const titleHasArtist = at.length > 0 && at.some(a => a.length > 2 && tt.includes(a));
  const label = LABEL.test(ch) && !FANCH.test(ch);
  if (vevo) return 1;
  if (chHasArtist) return offT ? 1 : .9;
  if (offT && (chPartArtist || label)) return .85;
  if (/provided to youtube by/i.test(desc)) return 0;
  if (label && titleHasArtist) return offT ? .8 : .65;
  if (offT && titleHasArtist && !FANCH.test(ch)) return .62;                       /* labelled official, artist named, the channel does not look like a fan page */
  return 0;
}
const OK_TRUST = .6;

/* does the length of this video fit the song?  audioSec = the audio's length when known (0 = unknown). */
function lenOK(videoSec, audioSec) {
  if (!(videoSec > 0)) return true;                                                /* unknown: let the other rules decide */
  if (videoSec < 75 || videoSec > 540) return false;                               /* concerts and mixes are long, clips are short */
  if (audioSec > 0) return videoSec >= audioSec - 25 && videoSec <= audioSec + 60;
  return true;
}

window.vidGuard = { BAD, BAD_AUDIO_OK, bad, merge, trust, lenOK, OK_TRUST, norm, toks, stripCh };
})();
