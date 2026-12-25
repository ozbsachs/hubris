// HUBRIS sound. One module: music bus and effects bus, one Sound switch over both, a Music switch and two volumes.
// Engine pattern from FRIES / Time's Up (30-audio.js): the music bus goes past the master so only its own controls move it,
// effects sit above the music and the bed ducks under every win (Oz 12-19), unlock on the first tap (iPhone: a silent buffer in the tap),
// decode from the Blob or ArrayBuffer (never fetch a blob: URL; Stake Engine's CSP blocks it), two decodes at a time, base music first.
// Files: assets/audio/<cue>.ogg (or .mp3 where the browser has no Vorbis). Until a file is in, a small synth stands in, so the
// game is never silent and never throws. Every cue is logged in audio.log (name, time) whether or not it is heard: the tests
// run muted (--mute-audio) and check the log, not the sound.
//
// The game calls: audio.cue(name, arg) at its moments (most come for free from the trace, see onTrace), audio.tease('start'|'stop'),
// audio.heartbeat(on), audio.setSound(on), audio.setMusic(on), audio.setMusicVolume(pct), audio.setSfxVolume(pct).

const MASTER_VOL = 0.6, SFX_GAIN = 1.0, MUSIC_GAIN = 1.0;   // round 2 (Oz: wins must sit above the bed): effects 1.0 over music at 0.8 volume, the master compressor limits
const KEY = { sound: 'hubris.sound', music: 'hubris.music', mvol: 'hubris.musicvol', svol: 'hubris.sfxvol' };
const store = {
  get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
  set(k, v) { try { localStorage.setItem(k, String(v)); } catch (e) {} },
};
const pct = (v, d) => (v === null || v === '' || isNaN(+v)) ? d : Math.max(0, Math.min(1, +v / 100));
const EXT = (() => { try { return document.createElement('audio').canPlayType('audio/ogg; codecs="vorbis"') === 'probably' ? 'ogg' : 'mp3'; } catch (e) { return 'mp3'; } })();

// every file the game can play. Loops carry LOOP_PAD seconds of wrap-around at both ends (tools/sfx/build_audio.py); the number is the loop's length.
const LOOP_PAD = 0.25;
export const LOOPS = { musicBase: 0, musicBonus: 0, musicEclipse: 0, spinBed: 0, heartbeat: 0 };   // filled from assets/audio/manifest.json
export const FILES = ['musicBase', 'musicBonus', 'musicEclipse',
  'motif', 'logo', 'click', 'spin', 'spinBed', 'reelStop', 'scatter', 'riser', 'heartbeat',
  'takeoff', 'sunBurn', 'sunLand', 'seaPull', 'seaFlood', 'slowmo', 'survive', 'bonusDrop',
  'winSmall', 'winLine', 'tick', 'tierBig', 'tierMega', 'tierEpic', 'tierMax', 'countEnd',
  'buy', 'wheelTick', 'wheelLand', 'wheelSpin', 'guided', 'daedalus', 'chain', 'climb', 'fall', 'splash', 'card', 'retrigger',
  'vGasp', 'vScream', 'vCheer', 'vSurvive', 'packTier3', 'packTier4', 'packTier5', 'winLoop', 'smallWin', 'bellHit', 'cashRegister', 'coinShower', 'jackpotBell', 'crowdCheer', 'airHorn', 'champagnePop'];
const MP3_ONLY = new Set(['packTier3', 'packTier4', 'packTier5', 'winLoop', 'smallWin', 'bellHit', 'cashRegister', 'coinShower', 'jackpotBell', 'crowdCheer', 'airHorn', 'champagnePop']);
// bells and whistles (BELLS.md): every level in one place. Recorded files only; the Sound switch mutes all of them.
// round 2 levels (computed from the files, nobody has heard them): each win sound sits 5 to 10 dB over the ducked bed; the master compressor is the limiter.
const BELL_GAIN = { smallWin: 1.3, bellHit: 1.4, cashRegister: 1.5, coinShower: 0.8, jackpotBell: 1.0, crowdCheer: 1.8, airHorn: 2.0, champagnePop: 1.2 };
const LADDER = [1.00, 1.12, 1.26, 1.33, 1.50, 1.68, 1.89, 2.00];   // the shared win pack (seller pass): mp3 files, one per tier step
// one voice for big win sounds: a stinger never starts over a louder one, and cuts the ones at or under its rank
const RANK = { tierMax: 8, packTier5: 7, packTier4: 6, packTier3: 5, tierEpic: 4, tierMega: 3, tierBig: 2, bonusDrop: 4, countEnd: 1, winSmall: 1, winLine: 1, logo: 3, motif: 3 };

const A = {
  ctx: null, master: null, sfxBus: null, musicBus: null, noise: null, lastEvt: -1e9,
  soundOn: store.get(KEY.sound) !== '0', musicOn: store.get(KEY.music) !== '0',
  musicVol: pct(store.get(KEY.mvol), 0.8), sfxVol: pct(store.get(KEY.svol), 1),
  src: {}, buf: {}, busy: {}, q: [], run: 0, live: new Set(), beds: {}, music: null, musicWant: 'musicBase',
  log: [], fallbacks: {}, errors: [], T: null, G: null, unlocked: false,
};
export const audio = A;
const now = () => Math.round(performance.now());
function note(name, arg) { A.log.push({ t: now(), cue: name, arg: arg === undefined ? null : arg }); if (A.log.length > 800) A.log.shift(); }

// ---------- setup ----------
export function initAudio({ T, G, base = 'assets/audio/', after = null } = {}) {
  A.T = T; A.G = G; if (G) G.sound = A.soundOn;
  // manifest.json (tools/sfx/build_audio.py): which files exist and each loop's length, so nothing 404s in the console.
  // after: the files load once the game is ready (game.js), not in the first screen's bytes; the synth covers any cue before that
  Promise.resolve(after).then(() => fetch(base + 'manifest.json')).then(r => r.ok ? r.json() : {}).catch(() => ({}))
    .then(j => {
      Object.assign(LOOPS, (j && j.loops) || {}); const have = new Set((j && j.files) || []);
      // base music first, short sounds next, the bonus music last
      const order = ['musicBase', ...FILES.filter(n => !n.startsWith('music')), 'musicBonus', 'musicEclipse'].filter(n => have.has(n));
      for (const n of order) fetch(base + n + '.' + (MP3_ONLY.has(n) ? 'mp3' : EXT)).then(r => r.ok ? r.arrayBuffer() : null).then(ab => { if (ab) { A.src[n] = ab; if (A.ctx) decode(n); } }).catch(() => {});
    });
  // unlock on the first tap or key. The logo sting plays then, unless that tap started a spin (the spin owns the moment).
  const unlock = () => {
    if (A.unlocked && A.ctx && A.ctx.state === 'running') return;
    start();
    if (!A.unlocked) { A.unlocked = true; setTimeout(() => { if (!(A.G && A.G.busy)) cue('logo'); }, 0); }
  };
  window.addEventListener('keydown', e => { if (e.code === 'KeyM' && !e.repeat && !e.ctrlKey && !e.metaKey && !e.altKey) setMusic(!A.musicOn); });   // M: music on/off (no settings menu yet)
  window.addEventListener('pointerup', unlock, true); window.addEventListener('keydown', unlock, true); window.addEventListener('touchend', unlock, true);
  document.addEventListener('visibilitychange', () => { if (!A.ctx) return; if (document.hidden) A.ctx.suspend().catch(() => {}); else A.ctx.resume().then(musicSync).catch(() => {}); });

}

function start() {
  if (A.ctx) { if (A.ctx.state !== 'running') A.ctx.resume().then(musicSync).catch(() => {}); return; }
  const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
  try {
    const c = A.ctx = new AC();
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 4; comp.connect(c.destination);
    A.master = c.createGain(); A.master.gain.value = level(); A.master.connect(comp);
    A.sfxBus = c.createGain(); A.sfxBus.gain.value = SFX_GAIN; A.sfxBus.connect(A.master);
    A.musicBus = c.createGain(); A.musicBus.gain.value = musicLevel(); A.musicBus.connect(comp);   // past the master: only its own controls move it
    const len = c.sampleRate | 0, nb = A.noise = c.createBuffer(1, len, c.sampleRate), d = nb.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    const s = c.createBufferSource(); s.buffer = c.createBuffer(1, 1, c.sampleRate); s.connect(A.sfxBus); s.start(0);
    if (c.state !== 'running') c.resume().then(musicSync).catch(() => {}); else musicSync();
    Object.keys(A.src).forEach(decode);
  } catch (e) { A.ctx = null; A.errors.push('ctx: ' + (e && e.message)); }
}
function decode(n) {
  if (A.buf[n] || A.busy[n] || !A.src[n]) return;
  if (!A.q.includes(n)) { if (n === 'musicBase') A.q.unshift(n); else if (n.startsWith('music')) A.q.push(n); else { const i = A.q.findIndex(x => x.startsWith('music') && x !== 'musicBase'); A.q.splice(i < 0 ? A.q.length : i, 0, n); } }
  pump();
}
function pump() {
  while (A.run < 2 && A.q.length) {
    const n = A.q.shift(); if (A.buf[n] || A.busy[n]) continue;
    A.run++; A.busy[n] = true;
    const ab = A.src[n].slice(0);
    new Promise((ok, no) => { const p = A.ctx.decodeAudioData(ab, ok, no); if (p && p.catch) p.catch(no); })
      .then(b => { A.buf[n] = b; if (n.startsWith('music')) musicSync(); })
      .catch(e => { A.errors.push(n + ': ' + String(e && (e.message || e)).slice(0, 100)); if (A.T) A.T('audioDecodeFailed', n); })
      .then(() => { A.busy[n] = false; A.run--; pump(); });
  }
}

// ---------- levels and switches ----------
const level = () => A.soundOn ? MASTER_VOL * A.sfxVol : 0;
const musicLevel = () => A.soundOn && A.musicOn ? MUSIC_GAIN * MASTER_VOL * A.musicVol : 0;
function ramp(g, v, s = 0.05) { if (!g || !A.ctx) return; const t = A.ctx.currentTime; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + s); }
export function setSound(on) { A.soundOn = !!on; store.set(KEY.sound, on ? '1' : '0'); if (A.G) A.G.sound = A.soundOn; ramp(A.master && A.master.gain, level()); ramp(A.musicBus && A.musicBus.gain, musicLevel(), 0.2); musicSync(); note('sound', A.soundOn); }
export function setMusic(on) { A.musicOn = !!on; store.set(KEY.music, on ? '1' : '0'); ramp(A.musicBus && A.musicBus.gain, musicLevel(), 0.3); musicSync(); note('musicSwitch', A.musicOn); }
export function setMusicVolume(p) { A.musicVol = Math.max(0, Math.min(1, p / 100)); store.set(KEY.mvol, Math.round(p)); ramp(A.musicBus && A.musicBus.gain, musicLevel()); }
export function setSfxVolume(p) { A.sfxVol = Math.max(0, Math.min(1, p / 100)); store.set(KEY.svol, Math.round(p)); ramp(A.master && A.master.gain, level()); }
Object.assign(A, { setSound, setMusic, setMusicVolume, setSfxVolume });

// ---------- playing ----------
const ok = () => A.ctx && A.ctx.state === 'running' && A.soundOn;
const turbo = () => !!(A.G && A.G.turbo);
// one buffer through the effects bus; false when the file is not in (the caller plays the synth)
function play(n, { rate = 1, vol = 1, at = 0, vary = false, from = 0, dur } = {}) {
  if (!ok()) return true;
  const b = A.buf[n]; if (!b) { A.fallbacks[n] = (A.fallbacks[n] || 0) + 1; return false; }
  const r = RANK[n] || 0;
  if (r && !at) {
    for (const l of A.live) if ((RANK[l.n] || 0) > r && l.n !== n) return true;
    for (const l of A.live) if (RANK[l.n] && RANK[l.n] <= r && l.n !== n) cut(l);
  }
  if (vary) { rate *= 1 + (Math.random() - 0.5) * 0.07; vol *= 0.85 + Math.random() * 0.15; }
  const c = A.ctx, s = c.createBufferSource(), g = c.createGain();
  s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(A.sfxBus);
  s.start(c.currentTime + at, from, dur);
  const l = { n, s, g }; A.live.add(l); s.onended = () => { A.live.delete(l); try { s.disconnect(); g.disconnect(); } catch (e) {} };
  return l;
}
function cut(l, s = 0.07) { try { const t = A.ctx.currentTime; l.g.gain.cancelScheduledValues(t); l.g.gain.setValueAtTime(l.g.gain.value, t); l.g.gain.linearRampToValueAtTime(0, t + s); l.s.stop(t + s + 0.01); } catch (e) {} A.live.delete(l); }
function cutAll(names, s) { for (const l of A.live) if (names.includes(l.n)) cut(l, s); }
// a held loop on the effects bus (spin bed, heartbeat); returns stop
function bed(n, vol, synth) {
  if (!A.ctx || A.ctx.state !== 'running') return () => {};
  const b = A.buf[n];
  if (!b) { A.fallbacks[n] = (A.fallbacks[n] || 0) + 1; return synth ? synth() : () => {}; }
  const c = A.ctx, s = c.createBufferSource(), g = c.createGain(), t = c.currentTime, L = LOOPS[n] || (b.duration - 2 * LOOP_PAD);
  s.buffer = b; s.loop = true; s.loopStart = LOOP_PAD; s.loopEnd = LOOP_PAD + L;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.06); s.connect(g); g.connect(A.sfxBus); s.start(t, LOOP_PAD);
  let done = false;
  return (fade = 0.1) => { if (done) return; done = true; const e = c.currentTime; g.gain.cancelScheduledValues(e); g.gain.setValueAtTime(g.gain.value, e); g.gain.linearRampToValueAtTime(0, e + fade); s.stop(e + fade + 0.02); };
}

// ---------- music: one loop at a time, crossfaded ----------
function musicSync() {
  if (!A.ctx || A.ctx.state !== 'running') return;
  let want = A.soundOn && A.musicOn && !A.winHold ? A.musicWant : null;
  if (want === 'silence') want = null;   // a held breath before a big moment (bonus trigger, Last Flight)
  if (want === 'musicEclipse' && !A.src.musicEclipse && !A.buf.musicEclipse) want = 'musicBonus';   // no Eclipse cut yet: the bonus loop
  const cur = A.music; if (cur && cur.n === want) return;
  if (want && !A.buf[want]) return;
  const c = A.ctx, e = c.currentTime;
  if (cur) { cur.g.gain.cancelScheduledValues(e); cur.g.gain.setValueAtTime(cur.g.gain.value, e); const fo = A.winHold ? 0.3 : 0.8; cur.g.gain.linearRampToValueAtTime(0, e + fo); cur.s.stop(e + fo + 0.05); A.music = null; }
  if (!want) return;
  const b = A.buf[want], L = LOOPS[want] || (b.duration - 2 * LOOP_PAD), s = c.createBufferSource(), g = c.createGain();
  s.buffer = b; s.loop = true; s.loopStart = LOOP_PAD; s.loopEnd = LOOP_PAD + L;
  g.gain.setValueAtTime(0, e); g.gain.linearRampToValueAtTime(1, e + (cur ? 0.8 : A.winBack ? 0.8 : 1.5)); s.connect(g); g.connect(A.musicBus); s.start(e, LOOP_PAD);
  A.music = { n: want, s, g };
}
function musicTo(n) { if (A.musicWant === n) return; A.musicWant = n; note('music', n); musicSync(); }
// the shared win loop (seller pass, win-pack README): from tier 2 up the bed steps out in 300 ms and winLoop plays until the count lands,
// then it fades out over 600 ms and the bed comes back over 800 ms. It rides the music bus, so the Sound and Music switches own it.
let winLp = null;
function winLoopOn() {
  if (winLp || !ok() || !A.buf.winLoop || (A.G && A.G.turbo === 2)) return;   // super turbo: stinger and end hit only
  const c = A.ctx, t = c.currentTime, s = c.createBufferSource(), g = c.createGain();
  s.buffer = A.buf.winLoop; s.loop = true; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.9, t + 0.3); s.connect(g); g.connect(A.musicBus); s.start(t);
  winLp = { s, g }; A.winHold = true; musicSync(); note('winLoop', 'start');
}
function winLoopOff(fade = 0.6) {
  if (!winLp) return; const { s, g } = winLp, c = A.ctx; winLp = null;
  if (c) { const t = c.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + fade); try { s.stop(t + fade + 0.05); } catch (e) {} }
  A.winHold = false; A.winBack = true; musicSync(); A.winBack = false; note('winLoop', 'stop');
}
Object.assign(A, { winLoopOn, winLoopOff });
// ---- bells and whistles: one file, one rate, one log line; loops hold one voice each; the music steps down 6 dB under the loud ones ----
const bellLoops = {};
function snd(n, rate = 1, vol = 1) { if (A.G?.skip) return true; note('snd', { f: n, rate: +rate.toFixed(2) }); return play(n, { rate, vol: vol * (BELL_GAIN[n] || 1) }); }
function bellDuck(on) {
  if (!A.musicBus || !A.ctx || A.winHold) return; const g = A.musicBus.gain, t = A.ctx.currentTime, L = musicLevel();
  g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(on ? L * 0.5 : L, t + (on ? 0.15 : 0.4));
}
function bellLoop(n, on, vol = 1) {
  if (on) {
    if (bellLoops[n] || !ok() || !A.buf[n]) return; const c = A.ctx, s = c.createBufferSource(), g = c.createGain(), t = c.currentTime;
    s.buffer = A.buf[n]; s.loop = true; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol * (BELL_GAIN[n] || 1), t + 0.08); s.connect(g); g.connect(A.sfxBus); s.start(t);
    bellLoops[n] = { s, g }; note('snd', { f: n, loop: 'start' }); bellDuck(true);
  } else if (bellLoops[n]) {
    const { s, g } = bellLoops[n]; delete bellLoops[n]; const t = A.ctx.currentTime; g.gain.cancelScheduledValues(t); g.gain.setValueAtTime(g.gain.value, t); g.gain.linearRampToValueAtTime(0, t + 0.15); try { s.stop(t + 0.2); } catch (e) {}
    note('snd', { f: n, loop: 'stop' }); if (!Object.keys(bellLoops).length) bellDuck(false);
  }
}
let chainN = 0, evtN = 0;
Object.assign(A, { winDuck: (sec, lo = 0.5) => duck(sec, lo, 0.15, 0.4), snd, bellLoop, ladder: i => LADDER[Math.max(0, Math.min(LADDER.length - 1, i))], resetChain() { chainN = 0; }, resetEvents() { evtN = 0; },
  chainBell(v = 1) { if (A.G && A.G.freeSpin) { A.lastEvt = performance.now(); snd('bellHit', LADDER[Math.min(LADDER.length - 1, evtN++)], v); return; }   // in a bonus the step bell joins the event ladder: the pitch only climbs within a spin
    snd('bellHit', LADDER[Math.min(LADDER.length - 1, chainN)], v); chainN++; },
  eventBell(name) { const now = performance.now(); if (now - A.lastEvt < 140 || (A.G && A.G.turbo === 2 && name !== 'retrigger')) return false; A.lastEvt = now; snd('bellHit', LADDER[Math.min(LADDER.length - 1, evtN++)]); return true; } });
// a big moment pushes the music down so the stinger owns the room
function duck(sec, lo = 0.15, rin = 0.08, rout = 0.9) {
  if (!A.musicBus || !A.ctx) return; const t = A.ctx.currentTime, g = A.musicBus.gain, L = musicLevel();
  g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(L * lo, t + rin); g.setValueAtTime(L * lo, t + sec); g.linearRampToValueAtTime(L, t + sec + rout);
}

// ---------- synth stand-ins (only while a file is missing) ----------
function tone(f, dur, { type = 'sine', vol = 0.2, at = 0, to = null, attack = 0.01 } = {}) {
  if (!ok()) return; const c = A.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(A.sfxBus); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, { vol = 0.2, at = 0, type = 'bandpass', f = 1200, to = null, q = 1 } = {}) {
  if (!ok()) return; const c = A.ctx, t = c.currentTime + at, s = c.createBufferSource(), g = c.createGain(), fl = c.createBiquadFilter();
  s.buffer = A.noise; s.loop = true; fl.type = type; fl.Q.value = q; fl.frequency.setValueAtTime(f, t); if (to) fl.frequency.exponentialRampToValueAtTime(to, t + dur);
  g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dur); s.connect(fl); fl.connect(g); g.connect(A.sfxBus); s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.02);
}
// the motif: D minor, D A F E (rising fifth, falls back to the leading tone); k raises it per tier
const MOTIF = [146.83, 220.0, 174.61, 164.81];
function synthMotif(k = 1, step = 0.32) { MOTIF.forEach((f, i) => { tone(f * k, step * 2.2, { type: 'sawtooth', vol: 0.05, at: i * step, attack: 0.08 }); tone(f * k * 2, step * 2, { type: 'triangle', vol: 0.05, at: i * step, attack: 0.1 }); }); }
const SYN = {
  click: () => tone(700, 0.05, { type: 'triangle', vol: 0.08 }),
  spin: () => noise(0.4, { vol: 0.25, f: 400, to: 2000 }),
  spinBed: () => { if (!ok()) return () => {}; const c = A.ctx, s = c.createBufferSource(), g = c.createGain(), fl = c.createBiquadFilter(); s.buffer = A.noise; s.loop = true; fl.type = 'bandpass'; fl.frequency.value = 700; g.gain.value = 0.04; s.connect(fl); fl.connect(g); g.connect(A.sfxBus); s.start(); return () => { try { s.stop(); } catch (e) {} }; },
  reelStop: h => { tone(h ? 90 : 140, 0.12, { type: 'triangle', vol: h ? 0.4 : 0.28, to: 55 }); noise(0.05, { vol: 0.08, f: 2500 }); },
  scatter: n => tone(440 * Math.pow(2, (n - 1) * 4 / 12), 0.6, { type: 'triangle', vol: 0.18 }),
  riser: () => noise(3, { vol: 0.12, type: 'bandpass', f: 300, to: 3000, q: 3 }),
  heartbeat: () => { if (!ok()) return () => {}; let on = true; const beat = () => { if (!on) return; tone(60, 0.12, { vol: 0.5, to: 40 }); tone(55, 0.12, { vol: 0.4, at: 0.2, to: 38 }); setTimeout(beat, 800); }; beat(); return () => { on = false; }; },
  takeoff: () => noise(0.5, { vol: 0.3, f: 500, to: 2500, q: 2 }),
  sunBurn: () => noise(1.0, { vol: 0.35, type: 'lowpass', f: 3000, to: 400 }),
  sunLand: () => { tone(80, 0.3, { vol: 0.4, to: 40 }); noise(0.4, { vol: 0.25, type: 'lowpass', f: 2000, to: 300 }); },
  seaPull: () => noise(0.6, { vol: 0.25, type: 'lowpass', f: 1500, to: 200 }),
  seaFlood: () => noise(1.0, { vol: 0.35, type: 'lowpass', f: 800, to: 2500 }),
  slowmo: () => tone(110, 1.2, { type: 'sawtooth', vol: 0.06, to: 220, attack: 0.9 }),
  survive: () => { tone(220, 1, { type: 'sawtooth', vol: 0.08 }); noise(0.6, { vol: 0.3, f: 2000 }); synthMotif(2, 0.12); },
  bonusDrop: () => { tone(55, 1.2, { vol: 0.6, to: 30 }); synthMotif(1); },
  winSmall: () => tone(587, 0.3, { type: 'triangle', vol: 0.12 }),
  winLine: () => tone(880, 0.12, { type: 'triangle', vol: 0.08 }),
  tick: () => tone(1500, 0.03, { type: 'square', vol: 0.03 }),
  tier: k => synthMotif(k, 0.22),
  countEnd: () => { tone(73, 0.6, { vol: 0.5, to: 40 }); noise(0.3, { vol: 0.2, f: 3000 }); },
  buy: () => { tone(98, 0.5, { vol: 0.4, to: 50 }); tone(392, 0.4, { type: 'triangle', vol: 0.1 }); },
  wheelTick: () => tone(2200, 0.02, { type: 'square', vol: 0.04 }),
  wheelLand: () => { tone(82, 0.5, { vol: 0.5, to: 45 }); noise(0.4, { vol: 0.2, f: 2500 }); },
  wheelSpin: () => noise(0.8, { vol: 0.15, f: 300, to: 1200 }),
  guided: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.8, { type: 'triangle', vol: 0.06, at: i * 0.07 })),
  daedalus: () => noise(0.25, { vol: 0.12, f: 600, q: 2 }),
  chain: () => { tone(70, 0.35, { vol: 0.45, to: 35 }); noise(0.35, { vol: 0.3, f: 3000, to: 800 }); },
  climb: () => noise(2.2, { vol: 0.15, f: 300, to: 4000, q: 4 }),
  fall: () => noise(1.1, { vol: 0.25, f: 3000, to: 200, q: 3 }),
  splash: () => noise(0.7, { vol: 0.35, type: 'lowpass', f: 3000, to: 300 }),
  card: () => synthMotif(1, 0.3),
  retrigger: () => synthMotif(1.5, 0.18),
  logo: () => synthMotif(1, 0.34),
};

// ---------- tension: the riser and the heartbeat ----------
let teaseOn = null, heartStop = null;
// 2 sun discs landed: the riser builds over the reels still spinning. Safe to call twice (the plate branch may call it too).
export function tease(what, n) {
  if (what === 'start' || what === true) {
    if (teaseOn) return; note('tease', 'start'); teaseOn = play('riser', { rate: 1 + 0.06 * Math.max(0, (n | 0) - 2), vol: 0.9 }) || (SYN.riser(), true);
  } else {
    if (!teaseOn) return; note('tease', 'stop'); if (teaseOn.s) cut(teaseOn, 0.25); teaseOn = null;
  }
}
// one sun disc away with only the last reel left: a heartbeat under the riser
export function heartbeat(on) {
  if (on) { if (heartStop) return; note('heartbeat', 'start'); heartStop = bed('heartbeat', 1, SYN.heartbeat); }
  else if (heartStop) { note('heartbeat', 'stop'); heartStop(0.15); heartStop = null; }
}
Object.assign(A, { tease, heartbeat });
// a reel hits the board (game.js spinBoard). grid: the landing board, reel by reel. The sun discs (symbol 10, at most one per reel)
// decide the tension: 2 landed with reels still to come = the riser; 2 landed with only the last reel to come = the heartbeat too.
const SC = 10;
export function reelStop(r, grid) {
  if (A.G?.skip) return;
  let n = 0; for (let i = 0; i <= r; i++) if (grid[i] && grid[i].includes(SC)) n++;
  const scatter = !!(grid[r] && grid[r].includes(SC));
  cue('reelStop', { reel: r, scatter, last: r === grid.length - 1 });
  if (r < grid.length - 1 && n >= 2) tease('start', n);
  if (r === grid.length - 2 && n === 2) heartbeat(true);
}
A.reelStop = reelStop;

// ---------- cues ----------
let spinStop = null, scatN = 0, lastDrop = -1e9;
// Icarus has one throat: one voice line at a time, a higher line cuts a lower one, a lower one never starts over a higher one.
// Per spin he screams once and gasps once, so a spin where six of him hit the sea is one scream, not six on top of each other.
const VPRI = { vGasp: 1, vScream: 2, vSurvive: 3, vCheer: 3 };
let voiceLive = null, spinVoices = {};
function voice(n, o = {}) {
  if ((n === 'vScream' || n === 'vGasp') && spinVoices[n]) return true;
  const p = VPRI[n] || 1;
  if (voiceLive && A.live.has(voiceLive)) {
    if ((VPRI[voiceLive.n] || 1) >= p) return true;
    cut(voiceLive, 0.12);
  }
  const l = play(n, Object.assign({ vol: 1 }, o));
  if (l && l !== true) { voiceLive = l; spinVoices[n] = 1; }
  return l;
}
// effects that fire once per Icarus (takeoff, burn, sea pull, flood): when several go in the same moment they stagger
// (at least GAP apart), each one a little quieter and lower, and never more than two of the same sound ring at once.
const GAP = { takeoff: 0.14, sunBurn: 0.12, sunLand: 0.1, seaPull: 0.18, seaFlood: 0.16 };
const rep = {};
const KEEP = new Set(['bonusDrop', 'card', 'motif', 'logo', 'retrigger', 'buy']);   // moments that belong to the round, not to the last spin
function fx(n, o = {}) {
  if (!ok()) return true;
  const t = A.ctx.currentTime, r = rep[n] || (rep[n] = { next: 0, k: 0, last: -9 });
  if (t - r.last > 1.2) r.k = 0;   // a fresh moment
  let ring = 0; for (const l of A.live) if (l.n === n) ring++;
  if (ring >= 2 && r.k >= 2) return true;
  const at = Math.max(0, r.next - t) + (o.at || 0);
  const k = r.k; r.k++; r.last = t; r.next = t + at + (GAP[n] || 0.12);
  return play(n, Object.assign({}, o, { at, vary: true, vol: (o.vol || 1) * Math.pow(0.72, k), rate: (o.rate || 1) * (1 - Math.min(k, 4) * 0.035) }));
}
let lastTick = 0;
const BONUS_EVT = new Set(['retrigger', 'scar', 'multApply', 'sunLand', 'seaFlood', 'sunShatter']);
export function cue(name, arg) {
  if (A.G?.skip && !['skip','trigger','retrigger','bonusEnter','bonusExit','bonusEnd','countEnd'].includes(name)) return;
  if (name === 'tick') { const t = performance.now(); if (t - lastTick < 65) return; lastTick = t; }   // a count-up ticks, it does not buzz
  note(name, arg);
  if (A.G && A.G.freeSpin && BONUS_EVT.has(name)) A.eventBell(name);   // BELLS.md s5: every event inside a bonus climbs one pitch step
  switch (name) {
    case 'logo': if (play('logo') || play('motif')) duck(3, 0.3); else SYN.logo(); return;
    case 'click': play('click', { vary: true }) || SYN.click(); return;
    // a new spin silences the last one: no tail of the old spin under the new
    case 'spinStart': winLoopOff(0.15); chainN = 0; evtN = 0; bellLoop('coinShower', false); bellLoop('jackpotBell', false); for (const l of A.live) if (!KEEP.has(l.n)) cut(l, 0.05); tease('stop'); heartbeat(false); voiceLive = null; for (const k in rep) delete rep[k]; scatN = 0; spinVoices = {}; play('spin', { vary: true }) || SYN.spin(); if (spinStop) spinStop(); spinStop = bed('spinBed', 0.7, SYN.spinBed); return;
    case 'reelStop': {   // arg: { reel, scatter, last }
      const a = arg || {}, heavy = a.last || teaseOn;
      play('reelStop', heavy ? { rate: 0.82, vol: 1.2 } : { vary: true }) || SYN.reelStop(heavy);
      if (a.scatter) { scatN++; play('scatter', { rate: Math.pow(2, (Math.min(scatN, 6) - 1) * 2 / 12), vol: 0.9 }) || SYN.scatter(scatN); }
      return;
    }
    case 'land': if (spinStop) { spinStop(0.12); spinStop = null; } tease('stop'); heartbeat(false); return;
    case 'skip': winLoopOff(0.04); tease('stop'); heartbeat(false); bellLoop('coinShower', false); bellLoop('jackpotBell', false); for (const l of A.live) if (!KEEP.has(l.n)) cut(l, 0.04); if (spinStop) { spinStop(0.05); spinStop = null; } cutAll(['spin', 'climb', 'slowmo'], 0.05); return;
    case 'takeoff': fx('takeoff', { rate: turbo() ? 1.25 : 1 }) || SYN.takeoff(); voice('vGasp', { at: 0.05, vol: 0.85 }); return;
    case 'sunBurn': fx('sunBurn') || SYN.sunBurn(); return;
    case 'sunLand': fx('sunLand') || SYN.sunLand(); return;
    case 'seaPull': fx('seaPull') || SYN.seaPull(); voice('vScream', { vol: 0.8 }); return;
    case 'seaFlood': fx('seaFlood') || SYN.seaFlood(); return;
    case 'slowmo': play('slowmo') || SYN.slowmo(); duck(2.5, 0.2); return;
    case 'survive': cutAll(['slowmo'], 0.1); play('survive') || SYN.survive(); voice('vSurvive', { at: 0.12 }); return;
    case 'six': play('survive', { rate: 0.9 }) || SYN.survive(); voice('vSurvive', { at: 0.12 }); return;
    case 'trigger': {   // the bonus hits: the drop, with the motif in it
      lastDrop = performance.now(); if (play('bonusDrop')) duck(3.2, 0.1); else SYN.bonusDrop(); musicTo('silence'); return;
    }
    case 'bonusEnter': {   // arg: bonus type 1..3. A buy or a He Survives trigger gets the drop here; a scatter trigger already had it
      if (performance.now() - lastDrop > 4000) { lastDrop = performance.now(); if (play('bonusDrop')) duck(3, 0.1); else SYN.bonusDrop(); }
      musicTo(arg === 3 ? 'musicEclipse' : 'musicBonus'); return;
    }
    case 'card': if (performance.now() - lastDrop > 3000) play('card') || SYN.card(); if (arg === 't-thefall') musicTo('musicBonus'); return;
    case 'bonusExit': musicTo('silence'); return;
    case 'bonusEnd': musicTo('musicBase'); return;
    case 'retrigger': play('retrigger') || SYN.retrigger(); return;
    case 'win': {   // arg: the spin's pay in bet multiples
      const x = +arg || 0; if (x <= 0) return;
      play('winSmall', { rate: x >= 5 ? 1 : x >= 1 ? 0.94 : 0.89, vol: Math.min(1, 0.55 + x / 10) }) || SYN.winSmall(); return;
    }
    case 'winWay': play('winLine', { vary: true, vol: 0.7 }) || SYN.winLine(); return;
    // tumble moments: a soft thud as new symbols drop in, the multiplier lands on a cluster, a fire scar is laid
    case 'tumble': play('reelStop', { rate: 1.22, vol: 0.55, vary: true }) || SYN.reelStop(false); return;
    case 'multApply': play('chain', { vary: true, vol: 0.8 }) || SYN.chain(); return;
    // the Sun burn-out, two parts: a rising sizzle on the charge, then a crack and a boom on the shatter (a new spin cuts both)
    case 'sunSpent': if (!play('riser', { rate: 2.6, vol: 0.55, from: 1.6, dur: 0.45 })) SYN.riser(); play('sunBurn', { rate: 1.5, vol: 0.5, dur: 0.5 }); return;
    case 'sunShatter': fx('chain', { rate: 1.15, vol: 0.9 }) || SYN.chain(); fx('sunLand', { rate: 0.8, vol: 0.9, at: 0.03 }) || SYN.sunLand(); return;
    case 'scar': fx('sunLand', { rate: 1.35, vol: 0.55 }) || SYN.sunLand(); return;
    case 'tier': {   // arg: BIG / MEGA / EPIC / MAX: each its own stinger, each a step up on the motif
      const n = { BIG: 'tierBig', MEGA: 'tierMega', EPIC: 'tierEpic', MAGMA: 'packTier3', ENIGMA: 'packTier4', MAX: 'tierMax' }[arg] || 'tierBig';
      if (arg !== 'BIG') winLoopOn();   // tier 2 and up: the win loop replaces the bed until the count lands
      if (play(n)) { if (!winLp) duck({ tierBig: 2.4, tierMega: 3.2, tierEpic: 4, tierMax: 5 }[n] || 4, 0.1); } else SYN.tier({ tierBig: 1, tierMega: 1.12, tierEpic: 1.26, packTier3: 1.32, packTier4: 1.4, packTier5: 1.46, tierMax: 1.5 }[n]);
      return;
    }
    case 'tick': play('tick', { rate: 1 + Math.min(0.6, (+arg || 0) * 0.6), vol: 0.5 }) || SYN.tick(); return;
    case 'countEnd': winLoopOff(); play('countEnd') || SYN.countEnd(); return;
    case 'buy': play('buy') || SYN.buy(); return;
    case 'wheelSpin': play('wheelSpin') || SYN.wheelSpin(); return;
    case 'wheelTick': play('wheelTick', { vary: true, vol: 0.6 }) || SYN.wheelTick(); return;
    case 'wheelLand': play('wheelLand') || SYN.wheelLand(); if (arg === 'max' || arg === 'heSurvives') { play('motif', { at: 0.15 }); duck(3, 0.15); } return;
    case 'guided': play('guided') || SYN.guided(); return;
    case 'daedalus': play('daedalus', { vary: true, vol: 0.7 }) || SYN.daedalus(); return;
    case 'chain': play('chain', { vary: true }) || SYN.chain(); return;
    case 'lastFlight': musicTo('silence'); play('climb') || SYN.climb(); return;
    case 'lastFlightSurvive': cutAll(['climb'], 0.08); play('survive') || SYN.survive(); voice('vCheer', { at: 0.1 }); play('motif', { at: 0.5, rate: 2 }); duck(4, 0.1); return;
    case 'theFall': cutAll(['climb'], 0.1); play('fall') || SYN.fall(); spinVoices.vScream = 0; voice('vScream', { vol: 0.9 }); play('splash', { at: 1.0 }) || SYN.splash(); return;
    default: return;
  }
}
A.cue = cue;

// ---------- the trace: most moments already say themselves through T(ev, data) ----------
export function onTrace(ev, d) {
  switch (ev) {
    case 'spinStart': return cue('spinStart');
    case 'land': return cue('land');
    case 'skip': return cue('skip');
    case 'flightStart': return cue('takeoff', d);
    case 'sunTakes': return cue('sunBurn');
    case 'seaTakes': return cue('seaPull');
    case 'slowmo': return cue('slowmo');
    case 'survives': return cue('survive');
    case 'hold': if (d === 'six') cue('six'); return;
    case 'sunLand': return cue('sunLand', d);
    case 'flood': return cue('seaFlood', d);
    case 'trigger': return cue('trigger', d);
    case 'retrigger': return cue('retrigger');
    case 'bonusEnter': return cue('bonusEnter', d && d.type);
    case 'card': return cue('card', d);
    case 'bonusExit': return cue('bonusExit', d);
    case 'roundEnd': if (A.musicWant !== 'musicBase') cue('bonusEnd'); return;
    case 'winAll': return cue('win', d);
    case 'winWay': return cue('winWay', d);
    case 'cluster': return cue('winWay', d);
    case 'tumble': return cue('tumble', d);
    case 'multApply': return cue('multApply', d);
    case 'sunSpent': return cue('sunSpent', d);
    case 'sunShatter': return cue('sunShatter', d);
    case 'scar': return cue('scar', d);
    case 'tierWord': return cue('tier', { 't-bigwin': 'BIG', 't-megawin': 'MEGA', 't-epicwin': 'EPIC', 't-magma': 'MAGMA', 't-enigma': 'ENIGMA', 't-maxwin': 'MAX' }[d]);
    case 'buy': return cue('buy', d);
    case 'wheelSpin': return cue('wheelSpin', d);
    case 'wheelLand': return cue('wheelLand', d);
    case 'guided': return cue('guided', d);
    case 'daedalus': return cue('daedalus', d);
    case 'chain': return cue('chain', d);
    case 'lastFlight': return cue('lastFlight', d);
    case 'lastFlightSurvive': return cue('lastFlightSurvive');
    case 'theFall': return cue('theFall');
    case 'sound': return setSound(d);
    default: return;
  }
}
