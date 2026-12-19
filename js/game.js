// HUBRIS (Hooligans Studios): 6x6 cluster pays with tumbles. 5+ of one symbol touching up/down/left/right pay; winners vanish,
// the rest fall, new symbols drop in, repeat. When nothing pays each Icarus flies: SUN (his cell becomes a Sun, a wild with a
// multiplier: it falls with the tumbles until a win uses it, counts in every cluster it joins in that tumble, then burns away) or
// SEA (his column washes away and refills). Wax Flight: 10 free spins with fire scars (math/tumble, engine v1.1).
// One thing happens at a time so a player reads every spin: drop, one cluster traced by a comet with its pay on it, the multiplier sum,
// remove, fall, next. The running WIN counts up tumble by tumble.
// PixiJS 8 (vendor/pixi.min.mjs) + Rigby2D's own PixiJS runtime (vendor/rigby-pixi.mjs) for the symbol idles, the mascot and the
// Icarus flight (never the official Spine runtime). Rounds come from the RGS (Stake Engine contract): tools/serve.js locally, the
// in-browser rgs-local.js on the static page. The book's round record (math/tumble/RECORD.md) is played exactly as written.
import * as PIXI from '../vendor/pixi.min.mjs';
import { rigbyPixi } from '../vendor/rigby-pixi.mjs';
const { loadRigby, RigbySkeleton } = rigbyPixi(PIXI);
import { initKit, stepParticles, cardWaiting, cardGo, burst } from './fxkit.js';
import { initBonus, bonusState, enterBonus, exitBonus, setLeft, prewarmCard } from './bonus.js';
import { initScene } from './scene.js';
import { initAuto, openAuto, autoOpen, closeAuto, stopAuto, setAutoDisabled, Auto, startAuto as startAutoplay } from './autoplay.js';
import { initBuy, openBuy, buyOpen, closeBuy, buyNow } from './buy.js';
import { initWinTier, showTier, tierOf } from './wintier.js';
import { initPlate, placePlateLaptop, placePlatePhone, teasing } from './plate.js';
import { initRules, openRules, rulesOpen } from './rules.js';
import { initSettings, openSettings, settingsOpen } from './settings.js';
import { showIntro, closeIntro, introOpen } from './intro.js';
import { carvedTexture, inscription as cutLetter } from './lettering.js';
import { audio, initAudio, onTrace } from './audio.js';   // sound: most cues come from the trace (onTrace)

// ---------- params, trace ----------
const Q = new URLSearchParams(location.search);
import { RGS_BASE, REPLAY, ApiError, fail, showError, errText, betLevels, replayParams, replayLine, rulesExtra } from './stake.js';   // Stake Engine launch: rgs_url, errors, bet levels, replay
// no rgs_url: only the local dev server (localhost) falls back to its own host; anywhere else it is a launch error
const RGS = RGS_BASE || (/^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? location.protocol + '//' + location.host : '');
const SID = Q.get('sessionID') || 'demo';
import { money as fmtMoney, balanceMoney, SOCIAL, socialText, socialize } from './locale.js';   // currency table + Stake.US social wording
const SPEED = +(Q.get('speed') || 1);          // tests may speed everything up
const HOLD = +(Q.get('hold') || 0);            // screenshots: pause this many ms at each key moment
const API = 1e6;
const trace = [];
const DEBUG = Q.has('debug');
const T = (ev, data) => { if (DEBUG) console.log('T', ev, JSON.stringify(data)); trace.push({ t: Math.round(performance.now()), ev, data }); if (trace.length > 1500) trace.shift(); try { onTrace(ev, data); } catch (e) { console.warn('audio', e); } };

// ---------- server ----------
// static play page (no server): window.HUBRIS_STATIC (set by tools/build-static.js) or &static=1 routes every call to the in-browser
// mock RGS (rgs-local.js), same API and answers as tools/serve.js, books from books/ next to the page. Play money, local sample.
const STATIC = !!window.HUBRIS_STATIC || Q.get('static') === '1';
let LOCAL = null;
async function call(path, body) {
  if (STATIC) {
    const j = await LOCAL.call(path, Object.assign({ sessionID: SID }, body || {}));
    if (!j || j.error) throw new ApiError((j && j.error) || 'ERR_HTTP', 0);
    return j;
  }
  if (!RGS) throw new ApiError('ERR_LAUNCH', 0, 'no rgs_url');
  const get = body === null, signal = AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined; let r;
  try { r = await fetch(RGS + path, get ? { signal } : { signal, method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ sessionID: SID }, body || {})) }); }
  catch (e) { throw new ApiError('ERR_NET', 0, e && e.name === 'TimeoutError' ? 'timeout' : 'network'); }
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.error) throw new ApiError((j && (j.code || j.error)) || 'ERR_HTTP', r.status, j && j.message);
  return j;
}

// ---------- assets ----------
// First screen at boot, the rest after 'ready' (_process/64-perf-layout.md). Boot: the board, HUD, base-game words, the background
// for the screen's orientation, symbols, effects and rigs. LATE (loaded in the background once the game is ready): the bonus and
// Wax Flight art, the win-tier and BONUS BUY lettering and the other orientation's background. A round or the buy panel that needs
// late art waits for it (needLate) behind a short loader, then uploads it to the GPU before anything animates.
const SYM_IDS = ['h1-helmet', 'h2-wing', 'h3-labyrinth', 'h4-amphora', 'h5-wreath', 'l1-A', 'l2-K', 'l3-Q', 'l4-J', 'w-wild', 's-scatter'];
const DISC = 10, SUNW = 12;
const UI = ['frame', 'btn-spin-base', 'btn-spin-arrows', 'btn-spin-word', 'slab-blank', 'btn-auto', 'btn-turbo', 'btn-turbo2', 'w-balance', 'w-win', 'w-bet', 't-sun', 't-sea', 'logo-small', 't-back'];   // logo-small: the logo with its H hot spot toned down (79-fresh-review-v9 #11)
const LATE_UI = ['t-survives', 't-freespins', 't-totalwin', 't-bigwin', 't-waxflight', 't-megawin', 't-epicwin', 't-maxwin', 't-taptostart', 't-spinsleft', 't-spinleft', 't-buy', 't-bonusbuy'];
const LATE_BONUS = ['banner', 'bg-wax', 'bg-wax-full'];
const BONUS_ONLY = ['bg-wax-full', 't-waxflight', 't-taptostart', 't-freespins', 't-spinsleft', 't-spinleft', 't-totalwin'];   // GPU copies dropped after each Wax Flight
const GLYPHS = { '0': 'd-0', '1': 'd-1', '2': 'd-2', '3': 'd-3', '4': 'd-4', '5': 'd-5', '6': 'd-6', '7': 'd-7', '8': 'd-8', '9': 'd-9', '$': 'd-dollar', 'x': 'd-x', '.': 'd-dot', ',': 'd-comma' };
const FXF = ['fire.jpg', 'sundisc.webp', 'flame.webp', 'burst.webp', 'ember.webp', 'crest.webp', 'splash.webp', 'feather.webp', 'spray.webp', 'sea-body.webp', 'sea-capA.webp', 'sea-capB.webp'];
const tex = {}, rigData = {};
let META, BMETA, FFX = {};   // FFX: the frame's Sun and Sea face overlays (assets/ui/faces.json, tools/add-faces.py)
// smaller copies (tools/make-sizes.py, <name>@<k>x: same logical size, fewer pixels) where the screen can never show the full one:
// up to 2000 x 1200 device pixels (phones at the 2x cap, 1080p laptops). Bigger screens load the full images.
const PHONE = navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 700;
const RES = Math.min(window.devicePixelRatio || 1, PHONE ? 1.65 : 2);
const LOWRES = Q.get('fullres') !== '1' && Math.max(screen.width, screen.height) * RES <= 2000 && Math.min(screen.width, screen.height) * RES <= 1200;
const SIZED = { 'bg-land': 0.72, 'bg-port': 0.72, frame: 0.5, 'logo-small': 0.5, 'btn-spin-base': 0.5, 'btn-spin-arrows': 0.5, 'btn-spin-word': 0.5, 'btn-buyh': 0.5,
  't-spinsleft': 0.5, 't-spinleft': 0.5, 't-taptostart': 0.5, 't-freespins': 0.5, 't-waxflight': 0.5, 't-buy': 0.5, 't-bonusbuy': 0.5 };   // lettering shown at a third of its size or less
function uiUrl(n) {
  const k = LOWRES && SIZED[n], file = n === 'frame' ? 'frame-lit' : n === 'logo-small' ? 'logo-clean' : n;   // frame-lit: tools/cut-frame-lit.py; logo-clean: art/claude-polish/logo-clean (81 #2)
  return `assets/ui/${file}${k ? `@${k}x` : ''}.${n.startsWith('bg-') ? 'jpg' : 'webp'}`;
}
const texLoads = {};
function loadTex(key, url) {   // one load per key; a failed load can be tried again
  return texLoads[key] || (texLoads[key] = PIXI.Assets.load(url).then(t => {
    // Resolve the distant paintings once, at a lower spatial frequency than
    // the reels. This removes the canvas weave without a live blur pass.
    if (key === 'bg-wax' || key === 'bg-land' || key === 'bg-port') {
      const scale = Math.min(1, (key === 'bg-wax' ? 440 : 620) / Math.max(t.width, t.height));
      tex[key] = canvasTex(Math.round(t.width * scale), Math.round(t.height * scale), (g, w, h) => {
        g.imageSmoothingQuality = 'high'; g.drawImage(t.source.resource, 0, 0, w, h);
      });
    } else tex[key] = t;
    return tex[key];
  }, e => { delete texLoads[key]; throw e; }));
}
const isPortrait = (w, h) => w / h < 1.2;
const bgKey = portrait => portrait ? 'bg-port' : 'bg-land';
function lateList() {
  const out = LATE_UI.map(n => [n, uiUrl(n)]).concat(LATE_BONUS.map(n => [n, `assets/bonus/${n}.${n.startsWith('bg-') ? 'jpg' : 'webp'}`]));
  for (const n of ['bg-land', 'bg-port']) out.push([n, uiUrl(n)]);   // the other orientation (the boot one is already in)
  return out;
}

async function loadAll() {
  const bar = document.getElementById('bootbar');
  META = await (await fetch('assets/ui/meta.json')).json();
  // the well starts at the frame's real opening; the sun's chin ends at y 535 in the frame art (only rays hang into the opening)
  META.frameWell[1] = 540;
  BMETA = await (await fetch('assets/bonus/meta.json')).json();
  try { FFX = await (await fetch('assets/ui/faces.json')).json(); } catch (e) { FFX = {}; T('fallback', { from: 'frame faces', to: 'painted faces only', why: String(e && e.message || e) }); }
  const list = [];
  for (const k of Object.keys(FFX)) list.push(['face-' + k, `assets/ui/face-${k}.webp`]);
  for (const n of UI) list.push([n, uiUrl(n)]);
  const bg0 = bgKey(isPortrait(window.innerWidth || 16, window.innerHeight || 9)); list.push([bg0, uiUrl(bg0)]);
  for (const g of Object.values(GLYPHS)) list.push([g, `assets/ui/${g}.webp`]);
  for (const s of SYM_IDS) list.push(['still-' + s, `assets/sym/${s}.jpg`]);
  for (const f of FXF) list.push(['fx-' + f.split('.')[0], 'assets/fx/' + f]);
  list.push(['ground', 'assets/sym/ground.jpg']);
  const rigs = [...SYM_IDS, 'mascot', 'flight'];
  let done = 0; const total = list.length + rigs.length + 1 + (STATIC ? 3 : 0);
  const tick = () => { done++; bar.style.width = Math.round(done / total * 100) + '%'; };
  const books = STATIC ? import('./rgs-local.js').then(async m => { LOCAL = m; await m.init('books/', tick); T('static', { modes: m.modeCount() }); }) : null;
  await Promise.all(list.map(async ([k, u]) => { await loadTex(k, u); tick(); }));
  try { await Promise.all(['700 20px HubrisTitle', '700 20px HubrisBody'].map(f => document.fonts.load(f))); } catch (e) { T('fontErr', String(e && e.message || e)); }
  tick();
  if (books) await books;
  await Promise.all(rigs.map(async id => {   // a rig that will not load falls back to its still and says so
    try { rigData[id] = await loadRigby(`assets/rigs/${id}/${id}.json`, `assets/rigs/${id}/${id}.atlas`); }
    catch (e) { rigData[id] = null; T('fallback', { from: 'rig ' + id, to: 'still', why: String(e && e.message || e) }); console.warn('rig fallback', id, e); }
    tick();
  }));
}
// the late art: started once the game is ready (or by the first thing that needs it); a key that will not load becomes an empty
// texture (said in the trace) so nothing breaks, and the next need tries it again
let lateP = null, lateDone = false, lateUp = false;
function lateArt() {
  if (lateP) return lateP;
  const t0 = performance.now(); let missing = 0;
  lateP = Promise.all(lateList().map(([k, u]) => loadTex(k, u).catch(e => { missing++; if (!tex[k]) tex[k] = PIXI.Texture.EMPTY; T('fallback', { from: 'late ' + k, to: 'empty', why: String(e && e.message || e) }); })))
    .then(() => { lateDone = !missing; if (missing) lateP = null; T('lateLoaded', { ms: Math.round(performance.now() - t0), missing }); if (S.bg) placeBg(); idleBake(); });
  return lateP;
}
function idleBake() { requestAnimationFrame(() => { if (G.busy) { setTimeout(idleBake, 500); return; } try { bakeScarArt(); prewarmCard(); } catch (e) { T('bakeErr', String(e && e.message || e)); } }); }
// put textures on the GPU now (a quiet moment, before the round moves), not on their first frame in an animation; one or two per
// frame so no single frame takes the whole upload (all at once was a 480 ms frame on a 4x-throttled phone)
const nextFrame = () => new Promise(r => requestAnimationFrame(() => r()));
async function upload(keys) {
  const t0 = performance.now(); let n = 0, px = 0;
  for (const k of keys) {
    const t = tex[k]; if (!t || !t.source || t === PIXI.Texture.EMPTY) continue;
    try { app.renderer.texture.initSource(t.source); n++; px += t.source.pixelWidth * t.source.pixelHeight; } catch (e) { T('uploadErr', k); }
    if (px > 300000) { px = 0; await nextFrame(); }
  }
  T('upload', { n, ms: Math.round(performance.now() - t0) });
}
// a round or panel that shows late art waits for it; a short loader shows only if the wait is noticeable
const TIER_ART = ['banner', 't-bigwin', 't-megawin', 't-epicwin', 't-maxwin'];
async function needLate(why, keys = [...LATE_UI, ...LATE_BONUS]) {
  if (!lateDone) {
    const t = setTimeout(() => showLoader(true), 120);
    T('lateWait', why);
    try { await lateArt(); if (!lateDone) await lateArt(); } finally { clearTimeout(t); showLoader(false); }
  }
  if (!lateUp || keys.length < LATE_UI.length) { await upload(keys); if (keys.length >= LATE_UI.length) lateUp = true; }
}
// after Wax Flight: its paintings and words leave the GPU (they load again, quietly, before the next bonus)
function releaseBonusArt() {
  for (const k of BONUS_ONLY) { const t = tex[k]; if (t && t.source && t !== PIXI.Texture.EMPTY) try { t.source.unload(); } catch (e) {} }
  lateUp = false; T('release', BONUS_ONLY.length);
}
function showLoader(on) {
  if (!on) { if (S.loader) { S.loader.destroy({ children: true }); S.loader = null; T('loader', 0); } return; }
  if (S.loader || !S.overlay) return;
  const L = S.loader = new PIXI.Container(), W = app.screen.width, Hh = app.screen.height, u = Math.min(W, Hh);
  const veil = new PIXI.Graphics().rect(0, 0, W, Hh).fill({ color: 0x050403, alpha: 0.55 }); veil.eventMode = 'static'; L.addChild(veil);
  const disc = new PIXI.Sprite(tex['fx-sundisc']); disc.anchor.set(0.5); disc.width = disc.height = u * 0.12; disc.position.set(W / 2, Hh / 2 - u * 0.03); L.addChild(disc);
  const word = label('LOADING', Math.round(Math.max(14, u * 0.032))); word.position.set(W / 2, Hh / 2 + u * 0.07); L.addChild(word);
  L.onRender = () => { disc.rotation += 0.06; };
  S.overlay.addChild(L); T('loader', 1);
}
function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return PIXI.Texture.from(c); }

// ---------- tweens (one runner; skip finishes everything at once; a screenshot hold freezes them) ----------
// speed: G.turbo 0 normal, 1 turbo, 2 super turbo (truthy in both fast speeds, audio.js reads it that way). Kept in localStorage.
const tweens = [];   // swap-remove list: no Set or array copy per frame (_process/46-lag.md)
const E = { lin: t => t, out: t => 1 - (1 - t) * (1 - t) * (1 - t), in: t => t * t, inOut: t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
  back: t => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  land: t => { if (t < 0.72) { const u = t / 0.72; return u * u; } const u = (t - 0.72) / 0.28; return 1 - Math.sin(u * Math.PI) * 0.07; } };
const SPEED_KEY = 'hubris.speed';
const G = { turbo: (() => { try { const v = +localStorage.getItem(SPEED_KEY); return v === 1 || v === 2 ? v : 0; } catch (e) { return 0; } })(), skip: false, busy: false, sound: true, frozen: false };
const PACE = [1, 0.5, 0.22];
const lvl = () => (G.turbo === 2 ? 2 : G.turbo ? 1 : 0);
// long tumble chains (mock 55 fix 2): G.chain counts the cluster wins shown in the spin so far (a profile of a 224x Wax
// Flight: 44 of its 123 s were cluster shows, 23 s falls). After the 3rd, every new wait and tween is cut a further 12%
// per cluster win, down to 45% of normal. A new spin resets it. Presentation only: the record plays step by step as
// before, payouts untouched.
const CHAIN_FAST = Q.get('chainfast') !== '0';   // &chainfast=0 turns it off (timing comparisons)
const chainK = () => CHAIN_FAST && G.chain > 3 ? Math.max(0.45, 1 - 0.12 * (G.chain - 3)) : 1;
// inside Wax Flight's free spins every beat (cluster shows, flights, falls, floods, burn-outs, scars) runs at 70% of the
// base-game time (mock 55 / round 5: bonuses ran 89 to 119 s at normal); base spins, the intro card and the TOTAL WIN keep
// their pace. Turbo and super turbo scale from this.
const FREE_K = 0.7;
const pace = () => PACE[lvl()] / SPEED * (G.skip ? 0.04 : 1) * chainK() * (G.freeSpin ? FREE_K : 1);
function setSpeed(v) { G.turbo = v === 2 ? 2 : v ? 1 : 0; try { localStorage.setItem(SPEED_KEY, String(G.turbo)); } catch (e) {} if (S.btn) drawTurbo(); }
function tween(obj, to, ms, ease = E.out, onUpdate) {
  return new Promise(res => { const from = {}; for (const k in to) from[k] = obj[k]; tweens.push({ obj, to, from, dur: Math.max(1, ms * pace()), t: 0, ease, onUpdate, res }); });
}
const wait = ms => tween({}, {}, ms);
function stepTweens(dt) {
  if (G.frozen || (G.manual && !G.stepping)) return;   // manual: tests step game time themselves (frame strips)
  stepComets(dt);
  for (let i = 0; i < tweens.length;) {
    const tw = tweens[i]; tw.t += dt; const p = Math.min(1, tw.t / tw.dur), e = tw.ease(p); let done = !(p < 1);
    try { for (const k in tw.to) tw.obj[k] = tw.from[k] + (tw.to[k] - tw.from[k]) * e; if (tw.onUpdate) tw.onUpdate(e, p); }
    catch (err) { done = true; T('tweenErr', String(err && err.message || err)); }   // a target destroyed mid-tween never stalls the round
    if (done) { tweens[i] = tweens[tweens.length - 1]; tweens.pop(); tw.res(); } else i++;
  }
}
function skipNow() { if (!G.busy || G.skip) return; G.skip = true; for (const tw of tweens) tw.t = tw.dur; T('skip'); }
// screenshots: &hold=<ms> pauses at every key moment; &holdat=<name>:<n> freezes (tweens too) at the n-th time that moment comes
const HOLDAT = (Q.get('holdat') || '').split(':'), holdSeen = {};
const FREEZEAT = Q.get('freezeat');   // &freezeat=<moment>: from that moment on, game time only moves through __hubris.advance(ms)
async function hold(name) {
  T('hold', name); holdSeen[name] = (holdSeen[name] || 0) + 1;
  if (FREEZEAT && name === FREEZEAT && !G.manual) { G.manual = true; T('manual', name); return; }
  const hit = HOLDAT[0] ? (name === HOLDAT[0] && holdSeen[name] === +(HOLDAT[1] || 1)) : HOLD > 0;
  if (!hit) return;
  G.frozen = !!HOLDAT[0]; T('holding', name);
  await new Promise(r => setTimeout(r, HOLD || 600000));
  G.frozen = false;
}

// ---------- symbol tiles: one deep tone per symbol, drawn in code; the painted stills keyed off their old ground ----------
const TONE = { 'h1-helmet': 0x2f5a52, 'h2-wing': 0x7a3a10, 'h3-labyrinth': 0x8c1c13, 'h4-amphora': 0x1d4670, 'h5-wreath': 0x4a2a52,
  'l1-A': 0x3d434b, 'l2-K': 0x4a3c2c, 'l3-Q': 0x37463d, 'l4-J': 0x4d3133, 'w-wild': 0x16110d, 's-scatter': 0x4e170c };
const RIM = { 'w-wild': 0xe2c27a, 's-scatter': 0xd9a441 };
function makeTiles() {
  const N = 200, src = img => img.source.resource;
  const gc = document.createElement('canvas'); gc.width = gc.height = N; const gx = gc.getContext('2d', { willReadFrequently: true });
  gx.drawImage(src(tex.ground), 0, 0, N, N); const gd = gx.getImageData(0, 0, N, N).data;
  const mix = (c, k, t = 0) => { const f = v => Math.round(Math.max(0, Math.min(255, v * k + t))); return `rgb(${f(c >> 16 & 255)},${f(c >> 8 & 255)},${f(c & 255)})`; };
  for (const id of SYM_IDS) {
    // Rigged objects need no keyed fallback or plate. Keep the wild for a missing flight rig.
    if (BARE && rigData[id] && id !== 'w-wild') continue;
    const c = TONE[id], high = id[0] === 'h', tc = document.createElement('canvas'); tc.width = tc.height = N; const g = tc.getContext('2d', { willReadFrequently: true });
    const r = g.createRadialGradient(N * 0.5, N * 0.42, N * 0.05, N * 0.5, N * 0.5, N * 0.75);
    r.addColorStop(0, mix(c, 1.12, 6)); r.addColorStop(0.6, mix(c, 0.74)); r.addColorStop(1, mix(c, 0.34)); g.fillStyle = r; g.fillRect(0, 0, N, N);
    g.lineWidth = 1.2; g.strokeStyle = mix(c, 0.28); g.strokeRect(0.6, 0.6, N - 1.2, N - 1.2);
    g.lineWidth = 2.5; g.strokeStyle = RIM[id] ? mix(RIM[id], 1) : high ? 'rgba(226,194,122,0.42)' : mix(c, 1.6, 20); g.globalAlpha = RIM[id] ? 0.8 : high ? 1 : 0.35;
    g.strokeRect(4.5, 4.5, N - 9, N - 9); g.globalAlpha = 1;
    tex['tile-' + id] = PIXI.Texture.from(tc);
    const sc = document.createElement('canvas'); sc.width = sc.height = N; const sx = sc.getContext('2d', { willReadFrequently: true });
    sx.drawImage(src(tex['still-' + id]), 0, 0, N, N); const sd = sx.getImageData(0, 0, N, N), d = sd.data, td = g.getImageData(0, 0, N, N).data;
    for (let i = 0; i < d.length; i += 4) {
      const df = Math.max(Math.abs(d[i] - gd[i]), Math.abs(d[i + 1] - gd[i + 1]), Math.abs(d[i + 2] - gd[i + 2]));
      const p = i >> 2, x = p % N, y = (p / N) | 0, edge = x < 7 || y < 7 || x > N - 8 || y > N - 8;
      const a = edge ? 0 : Math.max(0, Math.min(1, (df - 9) / 28));
      for (let ch = 0; ch < 3; ch++) { const fg = a > 0.04 ? Math.max(0, Math.min(255, (d[i + ch] - (1 - a) * gd[i + ch]) / a)) : 0; d[i + ch] = td[i + ch] * (1 - a) + fg * a; }
      if (BARE) {
        for (let ch = 0; ch < 3; ch++) d[i + ch] = a > 0.04 ? (d[i + ch] - td[i + ch] * (1 - a)) / a : 0;
      }
      d[i + 3] = BARE ? Math.round(255 * a) : 255;
    }
    sx.putImageData(sd, 0, 0); tex['kstill-' + id] = PIXI.Texture.from(sc);
  }
  tex.glow = canvasTex(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,214,130,1)'); r.addColorStop(.5, 'rgba(242,140,40,.45)'); r.addColorStop(1, 'rgba(242,140,40,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  // Sun burn-out (one use): a shockwave ring and a scorch mark, light and shade only
  tex.ring = canvasTex(256, 256, g => { const r = g.createRadialGradient(128, 128, 88, 128, 128, 126); r.addColorStop(0, 'rgba(255,200,110,0)'); r.addColorStop(0.55, 'rgba(255,236,190,0.95)'); r.addColorStop(0.8, 'rgba(255,150,60,0.5)'); r.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); });
  tex.scorch = canvasTex(128, 128, g => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, 'rgba(10,4,2,0.95)'); r.addColorStop(0.45, 'rgba(40,14,4,0.8)'); r.addColorStop(0.75, 'rgba(90,30,8,0.35)'); r.addColorStop(1, 'rgba(60,20,6,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
    g.strokeStyle = 'rgba(255,120,40,0.55)'; g.lineWidth = 2; for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + 0.3; g.beginPath(); g.moveTo(64, 64); g.lineTo(64 + Math.cos(a) * 30, 64 + Math.sin(a) * 30); g.lineTo(64 + Math.cos(a + 0.2) * 52, 64 + Math.sin(a + 0.2) * 52); g.stroke(); } });
  // the fire scar's burn (81-fresh-review #4): the same dark scorch with no lines through its middle, so nothing bright sits in a
  // letter's counters and reads as drawn over it; the scar's cracks run round the cell's rim (bakeScarArt)
  tex.scarBurn = canvasTex(128, 128, g => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, 'rgba(10,4,2,0.95)'); r.addColorStop(0.45, 'rgba(40,14,4,0.8)'); r.addColorStop(0.75, 'rgba(90,30,8,0.35)'); r.addColorStop(1, 'rgba(60,20,6,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  tex.white = PIXI.Texture.WHITE;
  tex.shade = canvasTex(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(8,4,2,.92)'); r.addColorStop(.6, 'rgba(8,4,2,.7)'); r.addColorStop(1, 'rgba(8,4,2,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
}

// ---------- carved numbers, words ----------
// reuse: an earlier numberSprite to rewrite in place (count-ups swap glyph textures, no new container every tick)
function numberSprite(str, height, reuse) {
  const c = reuse || new PIXI.Container(); let x = 0, i = 0; const gh = META.digits.glyphs['0'][1];
  for (const ch of str) { const k = GLYPHS[ch] || glyphFor(ch); if (!k) { if (ch === ' ') x += height * 0.22; continue; } let s = c.children[i++]; if (s) s.texture = tex[k]; else { s = new PIXI.Sprite(tex[k]); c.addChild(s); } s.scale.set(height / gh); s.x = x; x += s.width * (ch === '.' || ch === ',' ? 0.92 : 0.86); }
  while (c.children.length > i) c.children[c.children.length - 1].destroy();
  const last = c.children[c.children.length - 1], w = last ? last.x + last.width : 0;
  c.pivot.set(w / 2, 0); c._w = w; c._h = height; return c;
}
// a currency symbol or code letter the carved set does not have (€, ¥, BTC, SC ...): drawn once in the game font, gold on a
// dark cut edge like the carved digits, at the digits' glyph height
function glyphFor(ch) {
  if (ch === ' ') return null; const k = 'gl-' + ch.codePointAt(0); if (tex[k]) return k;
  const gh = META.digits.glyphs['0'][1], fs = Math.round(gh * 0.82);
  const mc = document.createElement('canvas').getContext('2d'); mc.font = `700 ${fs}px HubrisTitle`;
  tex[k] = canvasTex(Math.ceil(mc.measureText(ch).width + fs * 0.2), gh, (g, w, h) => {   // as wide as the letter: codes like BTC sit tight
    g.font = `700 ${fs}px HubrisTitle`;
    g.textAlign = 'center'; g.textBaseline = 'alphabetic'; const W2 = g.canvas.width, y = h * 0.84;
    g.lineJoin = 'round'; g.lineWidth = fs * 0.14; g.strokeStyle = '#1a0c05'; g.strokeText(ch, W2 / 2, y);
    const gr = g.createLinearGradient(0, h * 0.15, 0, h * 0.9); gr.addColorStop(0, '#fbe7b0'); gr.addColorStop(0.55, '#e0b25a'); gr.addColorStop(1, '#a8702a'); g.fillStyle = gr; g.fillText(ch, W2 / 2, y);
  });
  return k;
}
function carved(str, h) {   // digits with a dark cut edge, so gold reads on gold
  const c = new PIXI.Container(), o = Math.max(2, h * 0.075);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, s = numberSprite(str, h); s.position.set(Math.cos(a) * o, Math.sin(a) * o); s.children.forEach(g => { g.tint = 0x120703; }); c.addChild(s); }
  const top = numberSprite(str, h); c.addChild(top); c._w = top._w + o * 2; return c;
}
const money = (units, rolling) => fmtMoney(units, rolling);
function label(str, size, opts = {}) {   // the game's own font (Cinzel, SIL OFL), never a system font
  str = socialText(str);
  const t = new PIXI.Text({ text: str, style: { fontFamily: 'HubrisTitle', fontWeight: '700', fontSize: size, fill: opts.fill || '#f6e2a8', align: 'center',
    stroke: { color: '#160a04', width: Math.max(3, size * 0.16), join: 'round' }, wordWrap: !!opts.wrap, wordWrapWidth: opts.wrap || 0, letterSpacing: size * 0.04, lineHeight: size * 1.12 } });
  t.anchor.set(0.5); t.resolution = 2; return t;
}

// ---------- app + scene ----------
const app = new PIXI.Application();
const S = {};
const R = 6, H = 6, CELL = 100, TILE = 98;
let FR;
const RECTS = {};
const onLayout = [];

// the Hooligans spray-can open on the loader (index.html): it plays once the game is set up, is always seen whole (the HUBRIS logo has
// popped in and held 0.8 s), then the splash opens. A tap, Space or Enter skips the hold. &noident=1 leaves it out (tests).
function playIdent() {
  const boot = document.getElementById('boot'), still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (!boot || Q.get('noident')) return Promise.resolve();
  return new Promise(done => {
    let over = false, sign = false;
    const end = why => { if (over) return; over = true; window.removeEventListener('keydown', key, true); boot.removeEventListener('pointerdown', tap); T('identDone', why); done(); };
    const tap = () => { if (sign) end('tap'); };
    const key = e => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); e.stopImmediatePropagation(); tap(); } };
    const shown = () => { if (sign) return; sign = true; setTimeout(() => end('seen'), 800); };
    boot.addEventListener('animationend', e => { if (e.animationName === 'hldPop') shown(); });
    boot.addEventListener('pointerdown', tap); window.addEventListener('keydown', key, true);
    setTimeout(() => end('timeout'), 6000);   // never holds the game if the animation does not report
    requestAnimationFrame(() => requestAnimationFrame(() => { boot.classList.add('go'); T('ident'); if (still) shown(); }));
  });
}
let readyGo; const readyP = new Promise(r => { readyGo = r; });
async function main() {
  initAudio({ T, G, after: readyP });
  // Pixi's GPU garbage collector is off everywhere: on phones it unloaded and re-uploaded 29 to 36 textures mid Wax Flight (worst
  // frames 100 to 117 ms, _process/60-olly.md). Residency is kept low by hand instead: first-screen art only, smaller copies on
  // small screens, the bonus art loaded late and dropped from the GPU after each Wax Flight (_process/64-perf-layout.md).
  await app.init({ resizeTo: window, background: '#0d0b0a', antialias: !PHONE, resolution: RES, autoDensity: true, preference: 'webgl', gcActive: false });
  await loadAll();
  makeTiles();
  initModules();
  // The opaque loader stays over the board until the splash is up (or auth is done when there is no splash): no $0.00 board flash.
  // The canvas composites under it meanwhile, so its first visible frame does not stall the splash entrance.
  document.body.appendChild(app.canvas);
  const reveal = () => { const boot = document.getElementById('boot'); if (boot) { boot.classList.add('out'); setTimeout(() => boot.remove(), 340); } };
  app.ticker.add(t => stepTweens(t.deltaMS)); app.ticker.add(fxTick); app.ticker.add(scarTick); app.ticker.add(t => stepParticles(t.deltaMS)); app.ticker.add(t => frameBlinkTick(t.deltaMS));
  buildScene();
  initBonus(X); initAuto(X); initScene(X); initPlate(X); initRules(X); initSettings(X);
  layout();
  prewarmAll();
  openingBoard();
  watchResize();
  window.addEventListener('keydown', e => {
    if (e.defaultPrevented || introOpen() || e.code !== 'Space') return;
    if (e.repeat || G.noSpace) { e.preventDefault(); return; }
    if (rulesOpen() || settingsOpen() || buyOpen()) return;
    e.preventDefault();
    if (!autoOpen()) onSpin();
  });
  const ident = playIdent();
  try { await auth(); }
  catch (e) { reveal(); T('launchError', String(e && (e.code || e.message) || e)); showError(errText(e), false); return; }
  await ident;
  if (!REPLAY && !G.resume && Q.get('intro') !== '0') await showIntro(X);   // resolves once its art is decoded and it is mounted
  reveal();
  T('ready');
  // the bonus and Wax Flight art and the sound files, in the background; after the splash entrance so its motion is not starved
  (introOpen() && X.introEntered || Promise.resolve()).then(() => setTimeout(() => { lateArt(); readyGo(); }, 0));
  if (G.resume) { const r = G.resume; G.resume = null; await showRound(r, r.mode || 'BASE', { resume: true }); }
  await hold('idle');
}

// live resize (Engine's frame switches desktop to phone while the game runs, a phone turns): every size or orientation change re-lays
// out, mid-round too. Pixi resizes its canvas on the next animation frame, and the old listener laid out before that, on the old
// size, which left the board off screen. Now the canvas is resized first, then the layout runs, at most once per frame.
let layoutQueued = false;
function queueLayout() {
  if (layoutQueued) return; layoutQueued = true;
  requestAnimationFrame(() => {
    layoutQueued = false;
    try { app.resize(); } catch (e) {}
    if (S.lastWH === app.screen.width + 'x' + app.screen.height) return;
    layout();
  });
}
function watchResize() {
  window.addEventListener('resize', queueLayout); window.addEventListener('orientationchange', queueLayout);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', queueLayout);
  if (window.ResizeObserver) new ResizeObserver(queueLayout).observe(document.documentElement);
}

// The stone rails and carved span can change length. Keep the Sun, Sea and their
// expression plates on the same uniform scale, even on short portrait screens.
function frameGeometry(cs, crest) {
  const [fw, fh] = META.frame, [wx0, wy0, wx1, wy1] = META.frameWell, span = 600 / (wx1 - wx0), k = span * crest;
  const left = wx0 * span * cs, right = (fw - wx1) * span * cs, top = wy0 * k, bottom = (fh - wy1) * k;
  const faceX = x => 300 + (x - (wx0 + wx1) / 2) * k;
  return { k, cs, left, right, top, bottom, faceX, w: left + 600 + right, h: top + 600 + bottom, wellX: left, wellY: top, stoneTop: META.stoneY[0] * k, stoneBottom: top + 600 + (META.stoneY[1] - wy1) * k };
}
function buildFrame(cs, crest) {
  const f = S.frame; f.removeChildren().forEach(s => s.destroy({ texture: !!s._frameCut }));
  const [fw, fh] = META.frame, [wx0, wy0, wx1, wy1] = META.frameWell, g = frameGeometry(cs, crest);
  const ys = [0, wy0, wy1, fh], ty = [0, g.top, g.top + 600, g.h];
  for (let j = 0; j < 3; j++) {
    const a = j === 0 ? 355 : 178, b = fw - a;
    const xs = [0, wx0, a, b, wx1, fw], tx = [0, g.left, g.left + g.faceX(a), g.left + g.faceX(b), g.left + 600, g.w];
    for (let i = 0; i < 5; i++) {
      if (j === 1 && i > 0 && i < 4) continue;
      // Keep the crest, waves and their complete silhouettes in the centre.
      // Continue the horizontal stone by turning short matching lengths end
      // for end, instead of dragging a narrow strip of water across the rail.
      const rail = i === 1 || i === 3, side = i === 1;
      const x0 = !rail ? xs[i] : side ? (j === 0 ? 294 : 46) : b;
      const x1 = !rail ? xs[i + 1] : side ? a : (j === 0 ? fw - 294 : fw - 46);
      const width = tx[i + 1] - tx[i];
      if (width <= 0) continue;
      const count = rail ? Math.max(1, Math.round(width / ((x1 - x0) * g.k * 2))) : 1;
      const sill = j === 2 && i !== 2;
      const sourceH = sill ? 185 : ys[j + 1] - ys[j];
      for (let n = 0; n < count; n++) {
        const t = new PIXI.Texture({ source: tex.frame.source, frame: new PIXI.Rectangle(x0, ys[j], x1 - x0, sourceH) });
        const s = new PIXI.Sprite(t); s._frameCut = true;
        const flip = rail && (side ? count - n - 1 : n) % 2;
        s.x = tx[i] + (n + (flip ? 1 : 0)) * width / count; s.y = ty[j];
        s.width = width / count + (i < 4 ? 0.55 : 0); if (flip) s.scale.x *= -1;
        s.height = sill ? sourceH * g.k : ty[j + 1] - ty[j] + (j < 2 ? 0.6 : 0);
        f.addChild(s);
      }
    }
  }
  FF.spr = {};
  for (const [key, [X0, Y0, w, h]] of Object.entries(FFX)) {
    if (!tex['face-' + key]) continue;
    const who = key.split('-')[0], s = new PIXI.Sprite(tex['face-' + key]);
    s.x = g.left + g.faceX(X0); s.y = who === 'sun' ? Y0 * g.k : g.top + 600 + (Y0 - wy1) * g.k; s.width = w * g.k; s.height = h * g.k;
    s.visible = false; f.addChild(s); FF.spr[key] = s;
  }
  for (const who of ['sun', 'sea']) frameFace(who, FF.st[who], true);
  FR = g;
}
// ---------- frame faces: the Sun and Sea change expression per event, blink at rest ----------
// sun: land = a flaring roar (Icarus reaches the Sun), burn = smug (a Sun burns out); sea: land = a roar (SEA wash),
// survive = a sulk (He Survives). null = the painted idle face. A new expression fades in over 90 ms; a blink is a cut.
const FF = { spr: {}, st: { sun: null, sea: null }, blink: { sun: 0, sea: 0 }, next: { sun: 4200, sea: 6100 } };
function frameFace(who, state, now) {
  FF.st[who] = state || null;
  for (const [key, s] of Object.entries(FF.spr)) {
    if (!key.startsWith(who + '-') || key.endsWith('-blink')) continue;
    const on = key === `${who}-${state}`;
    if (on && !s.visible && !now) { s.visible = true; s.alpha = 0; tween(s, { alpha: 1 }, 90); } else { s.visible = on; s.alpha = 1; }
  }
  T('frameFace', { who, state: state || 'idle' });
}
// living base (75-fresh-review #12): beyond the blink, every 13 to 21 s at rest one face gives a look for about a second, with its
// own painted expression (the Sun a smug sideways look, the Sea a sulk), then goes back to the painted face. Never while a round plays.
const GLANCE = { sun: 'burn', sea: 'survive' }; let glanceIn = 9000, glance = null;
function frameGlance(ms) {
  if (glance) { glance.left -= ms; if (glance.left <= 0 || G.busy) { if (FF.st[glance.who] === GLANCE[glance.who]) frameFace(glance.who, null); glance = null; } return; }
  if (G.busy || bonusState.active || teasing()) { glanceIn = Math.max(glanceIn, 4000); return; }
  glanceIn -= ms; if (glanceIn > 0) return;
  glanceIn = 13000 + Math.random() * 8000;
  const who = Math.random() < 0.6 ? 'sun' : 'sea';
  if (FF.st[who] || !FF.spr[who + '-' + GLANCE[who]]) return;
  frameFace(who, GLANCE[who]); glance = { who, left: 900 + Math.random() * 400 };
}
function frameBlinkTick(ms) {   // idle only: a 130 ms blink every 4 to 7 s, the two faces out of step
  frameGlance(ms);
  for (const who of ['sun', 'sea']) {
    const b = FF.spr[who + '-blink']; if (!b) continue;
    if (FF.st[who]) { b.visible = FF.st[who] === 'blink'; continue; }   // 'blink' as a state holds it shut (tests)
    FF.next[who] -= ms; if (FF.next[who] <= 0) { FF.blink[who] = 130; FF.next[who] = 4000 + Math.random() * 3000; }
    if (FF.blink[who] > 0) FF.blink[who] -= ms; b.visible = FF.blink[who] > 0;
  }
}
function buildScene() {
  S.bg = new PIXI.Sprite(tex['bg-land'] || tex['bg-port']); app.stage.addChild(S.bg);
  S.bar = new PIXI.Sprite(canvasTex(4, 128, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, 'rgba(8,6,5,0)'); r.addColorStop(0.55, 'rgba(8,6,5,0.45)'); r.addColorStop(1, 'rgba(8,6,5,0.7)'); g.fillStyle = r; g.fillRect(0, 0, w, h); }));
  app.stage.addChild(S.bar);
  S.mascotLayer = new PIXI.Container(); app.stage.addChild(S.mascotLayer);
  S.board = new PIXI.Container(); app.stage.addChild(S.board);
  S.frame = new PIXI.Container(); S.board.addChild(S.frame);
  S.wellBox = new PIXI.Container(); S.board.addChild(S.wellBox);   // everything inside the well, in well units (0..600)
  // One dark stone well, with small recessed joints between symbols.
  S.wellBg = new PIXI.Sprite(canvasTex(600, 600, (g, w, h) => {
    g.fillStyle = '#1e1411'; g.fillRect(0, 0, w, h);
    for (let x = 100; x < w; x += 100) for (let y = 100; y < h; y += 100) {
      g.fillStyle = '#382722'; g.beginPath(); g.moveTo(x - 5, y); g.lineTo(x, y - 5); g.lineTo(x + 5, y); g.lineTo(x, y + 5); g.fill();
      g.fillStyle = '#120c08'; g.fillRect(x - 2, y - 3, 4, 4);
    }
  })); S.wellBox.addChild(S.wellBg);
  const masked = () => { const c = new PIXI.Container(), m = new PIXI.Graphics().rect(0, 0, 600, 600).fill(0xffffff); S.wellBox.addChild(c); S.wellBox.addChild(m); c.mask = m; return c; };
  S.under = masked(); S.pieces = masked(); S.scars = masked(); S.fx = masked();   // under: scorch marks below the pieces
  S.lines = new PIXI.Container(); S.wellBox.addChild(S.lines);
  S.labels = new PIXI.Container(); S.wellBox.addChild(S.labels);
  S.fxTop = new PIXI.Container(); S.wellBox.addChild(S.fxTop);   // unmasked: the flying Icarus, the big words
  S.wellBg.eventMode = 'static'; S.wellBg.on('pointertap', () => { if (cardWaiting()) cardGo(); else skipNow(); });   // a tap on the board skips
  if (rigData.mascot) {   // the mascot: his feet stay on one spot; only the layout moves the spot
    const m = new RigbySkeleton(rigData.mascot, { animation: 'idle', ticker: app.ticker });
    m.autoUpdate = false; m._tick = loadTick; m.autoUpdate = true;
    m.update(0); const b = m.getLocalBounds(); S.mascot = m; S.mascotBounds = { x: b.x, y: b.y, w: b.width, h: b.height }; S.mascotLayer.addChild(m);
  } else T('fallback', { from: 'mascot rig', to: 'none', why: 'rig failed to load' });
  buildHud();
}

// ---------- pieces (one per cell; the record says where each one goes) ----------
const rigPool = {};
// symbol idles step at 30 Hz (&idlehz=<n>, 0 = every frame); a pulse (timeScale != 1) runs every frame
const IDLE_MS = (() => { const v = Q.get('idlehz'); const hz = v === null ? 30 : +v; return hz > 0 ? 1000 / hz : 0; })();
// Rig steps were the biggest CPU cost in Wax Flight on a 4x-throttled phone (_process/64-perf-layout.md: rig updates 18%, the
// idles 11% of the main thread). Each idle starts at a random phase so the 30 Hz steps spread over frames instead of all landing on
// one; when the device is struggling (under 54 fps over half a second) idles step at 15 Hz, the mascot at 30 Hz and Wax Flight
// drifts fewer feathers, until it holds 59 for a second. A phone that keeps 60 never changes.
let idleMs = IDLE_MS;
function idleTick(t) {
  this._acc = (this._acc || 0) + t.deltaMS;
  if (IDLE_MS && this.timeScale === 1 && this._acc < idleMs - 0.5) return;
  const dt = this._acc; this._acc = 0; this._age = (this._age || 0) + dt; this.update(dt / 1000);
}
// symbol faces (63-face-redraws): the expression is an attachment swap in the rig's own slot, set after the animation applies.
// idle = the painted face (null = no overlay), land = startled, win = joy or rage; Icarus and the scatter blink at rest.
const RIG_FACE = {
  'w-wild': { slot: 'face', idle: null, land: 'face_land', win: 'face_win', blink: 'face_blink' },
  's-scatter': { slot: 'face', idle: 'face', land: 'face_land', win: 'face_win', blink: 'face_blink' },
  'h3-labyrinth': { slot: 'centre', idle: 'centre', land: 'centre_land', win: 'centre_win', off: { land: ['eyes_glow'] } },   // shut eyes: no glow
};
function faceApply(sk, n) {
  const F = sk._F; if (!F || !n.attachment) return;
  let st = sk._face || null;
  if (!st && F.blink) { const per = sk._blinkPer || (sk._blinkPer = 3600 + Math.random() * 2600), t = (sk._age || 0) % per; if (t > per - 140) st = 'blink'; }
  if (F.i >= 0 && (st ? F[st] !== undefined : true)) n.attachment[F.i] = st ? F[st] : F.idle;
  const off = st && F.offI && F.offI[st]; if (off) for (const i of off) n.attachment[i] = null;
}
function setFace(p, state) { const sk = p && p.rig; if (sk && sk._F) { sk._face = state || null; if (sk._still === false && !sk.autoUpdate) sk.update(0); } }
function loadTick(t) {   // the mascot: every frame, 30 Hz while the device is struggling
  this._acc = (this._acc || 0) + t.deltaMS;
  if (G.loaded && this._acc < 33) return;
  const dt = this._acc; this._acc = 0; this.update(dt / 1000);
}
let okWin = 0;
function loadWatch(fps) {
  if (fps < 54) { okWin = 0; if (!G.loaded) { G.loaded = true; idleMs = IDLE_MS * 2; T('loaded', 1); } }
  else if (G.loaded && fps >= 59 && ++okWin >= 2) { G.loaded = false; idleMs = IDLE_MS; T('loaded', 0); }
}
function takeRig(sym) {
  const key = SYM_IDS[sym]; if (!rigData[key]) return null;
  const pool = rigPool[key] || (rigPool[key] = []);
  const sk = pool.pop() || new RigbySkeleton(rigData[key], { animation: 'idle', ticker: app.ticker });
  if (sk._tick !== idleTick) { sk.autoUpdate = false; sk._tick = idleTick; }   // the runtime adds this._tick to the ticker on attach
  if (!sk._offHook) hookOffsets(sk);
  if (sk._F === undefined) { const F = RIG_FACE[key], slots = sk.skeleton.slots.map(s => s.name);
    sk._F = F ? Object.assign({ i: slots.indexOf(F.slot), offI: F.off ? Object.fromEntries(Object.entries(F.off).map(([k, v]) => [k, v.map(n => slots.indexOf(n)).filter(i => i >= 0)])) : null }, F) : null; }
  sk._face = null; sk._off = null; sk._sym = key; sk._acc = Math.random() * IDLE_MS; sk.autoUpdate = true; sk.scale.set(TILE / 512); sk.timeScale = 1; sk.alpha = 1;
  // polish bar s7 line 6: low symbols (A K Q J) sit still at rest; their glint and crumb play only while they win (pulseOn)
  sk._still = key.startsWith('l');
  try { sk.state.setAnimation(sk.skeleton, 0, 'idle', true, 0); sk.update(sk._still ? 0 : Math.random() * 2.4); } catch (e) {}
  if (sk._still) sk.autoUpdate = false;
  return sk;
}
function giveRig(sk) { if (!sk) return; sk.removeFromParent(); sk.autoUpdate = false; (rigPool[sk._sym] || (rigPool[sk._sym] = [])).push(sk); }
const flames = new Set(), discs = new Set(), pulses = new Set();
let clock = 0;
function fxTick(t) {
  clock += t.deltaMS;
  for (const f of flames) { if (f.destroyed || !f.parent) { flames.delete(f); continue; } const k = f._ph + clock / 140; f.scale.y = f._sy * (1 + 0.1 * Math.sin(k)); f.scale.x = f._sx * (1 + 0.04 * Math.sin(k * 1.9)); f.alpha = f._a * (0.8 + 0.2 * Math.sin(k * 1.3)); }
  for (const d of discs) { if (d.destroyed || !d.parent) { discs.delete(d); continue; } d.rotation += t.deltaMS * 0.00035; }
  for (const p of pulses) { if (p.root.destroyed) { pulses.delete(p); continue; } p.root.scale.set(1 + 0.06 * Math.sin((clock - p.t0) / 110)); }
}
function sprite(key, w) { const s = new PIXI.Sprite(tex[key]); s.anchor.set(0.5); if (w) s.width = s.height = w; return s; }
function flameOn(layer, size, alpha = 0.65) {
  const f = new PIXI.Sprite(tex['fx-flame']); f.anchor.set(0.5, 1); f.blendMode = 'add';
  const k = size / f.texture.height; f._sx = k * 1.15; f._sy = k; f.scale.set(f._sx, f._sy); f.y = TILE * 0.46; f._ph = Math.random() * 6.3; f._a = alpha;
  layer.addChild(f); flames.add(f); return f;
}
// The Sun's number sits inside its disc (79-fresh-review-v9 #5: "x10 20", numbers wider than the cell ran into the neighbours).
// The whole "xN" box must fit the round disc (its corners inside a circle of radius rIn), and a single digit stands at most
// SUN_CAP of the cell tall; two and three digits shrink to fit. Read at 390x844 too (about 20 css px for one digit).
const SUN_CORE = CELL * 0.74, SUN_CAP = CELL * 0.46;   // SUN_CAP is the digits' glyph box; the drawn figures stand about 0.38 of the cell
function multBadge(mult, rIn) {
  const c = new PIXI.Container(), H0 = 60;
  const xs = carved('x', H0 * 0.62), ds = carved(String(mult), H0);
  const xw = xs.children[8]._w, dw = ds.children[8]._w, gap = H0 * 0.02, W = xw + gap + dw;
  xs.position.set(-W / 2 + xw / 2, H0 * 0.38 - H0 / 2); ds.position.set(-W / 2 + xw + gap + dw / 2, -H0 / 2);
  c.addChild(xs, ds);
  const k = Math.min(SUN_CAP / H0, 2 * rIn / Math.hypot(W, H0));
  const sh = sprite('shade'); sh.width = sh.height = 2 * rIn / k * 0.95; sh.alpha = 0.35; c.addChildAt(sh, 0);   // darkens the disc's lit top under the number
  c.scale.set(k); return c;
}
// the bronze middle of the sun disc art (fx/sundisc, centre 129,129 and radius 55 of 256 with its gold ring), cut round once, so the
// disc can be drawn bigger than the flames around it
let sunCoreT = null;
function sunCoreTex() {
  if (sunCoreT) return sunCoreT;
  const src = tex['fx-sundisc'].source.resource, k = (src.width || 256) / 256, r = 55 * k, n = Math.ceil(r * 2);
  sunCoreT = canvasTex(n, n, g => { g.beginPath(); g.arc(n / 2, n / 2, r - 0.5, 0, Math.PI * 2); g.clip(); g.drawImage(src, 129 * k - n / 2, 129 * k - n / 2, n, n, 0, 0, n, n); });
  return sunCoreT;
}
// Borderless symbols (Oz, 2026-12-02: "remove borders of symbols and just make the symbols themselves"): the pieces are the bare
// painted objects on the stone well, whose sunk cells carry the grid. &tiles=1 brings back the old toned tiles (away-decisions.md).
const BARE = !/[?&]tiles=1(&|$)/.test(location.search);
function rim(color, alpha = 0.95) { return new PIXI.Graphics().rect(-CELL / 2 + 2.5, -CELL / 2 + 2.5, CELL - 5, CELL - 5).stroke({ width: 4, color, alpha }); }
function makePiece(sym, mult) {
  const root = new PIXI.Container(), p = { root, sym, mult: mult || 0, rig: null };
  if (sym <= DISC) {
    if (!BARE) root.addChild(sprite('tile-' + SYM_IDS[sym], CELL));   // the plate: never moves (Yokai check, 61-yokai-symbols)
    const lift = new PIXI.Container(); root.addChild(lift); p.lift = lift;   // the win's expand (pulseOn) scales this, never the plate
    const art = new PIXI.Container(); art.pivot.y = art.y = ART_FOOT; lift.addChild(art); p.art = art;   // squash from the foot
    const sk = takeRig(sym);
    if (sk) { art.addChild(sk); p.rig = sk; } else art.addChild(sprite('kstill-' + SYM_IDS[sym], CELL));
  } else if (sym === SUNW) {
    if (BARE) { const g = sprite('glow', CELL * 1.05); g.tint = 0xff8a30; g.alpha = 0.75; root.addChild(g); }   // a round fire halo, no square plate
    else { const g = sprite('fx-fire', CELL); g.tint = 0x8a4524; root.addChild(g); }
    const lift = new PIXI.Container(); root.addChild(lift); p.lift = lift;
    const art = new PIXI.Container(); lift.addChild(art); p.art = art;
    const d = sprite('fx-sundisc', CELL * 1.08); art.addChild(d); discs.add(d); p.disc = d;   // the flames turn; the disc and number stay
    const core = new PIXI.Sprite(sunCoreTex()); core.anchor.set(0.5); core.width = core.height = SUN_CORE; art.addChild(core);
    const bd = multBadge(mult || 2, SUN_CORE * 0.5); bd._badge = true; bd._s = bd.scale.x; root.addChild(bd); p.badge = bd; if (!BARE) root.addChild(rim(0xffe08a));
  } else T('unknownSym', sym);   // v1.1 has no fire wilds (id 11)
  S.pieces.addChild(root); return p;
}
function freePiece(p) {
  if (!p) return; p._mv = (p._mv || 0) + 1; for (const q of pulses) if (q.root === p.root) pulses.delete(q);
  if (p.rig) { giveRig(p.rig); p.rig = null; } if (!p.root.destroyed) p.root.destroy({ children: true });
}
const B = []; for (let c = 0; c < R; c++) B.push(new Array(H).fill(null));   // B[col][row] = piece
const cx = c => c * CELL + CELL / 2, cy = r => r * CELL + CELL / 2;
function put(p, c, r) { B[c][r] = p; if (p) p.root.position.set(cx(c), cy(r)); }
const multAt = (mults, c, r) => { const m = (mults || []).find(m => m.col === c && m.row === r); return m ? m.mult : 0; };
// after each step the board must equal the record's snapshot exactly; a mismatch is logged (tests fail on it) and fixed
function resync(grid, mults, where) {
  let bad = 0;
  for (let c = 0; c < R; c++) for (let r = 0; r < H; r++) {
    const p = B[c][r], want = grid[c][r], wm = want === SUNW ? multAt(mults, c, r) : 0;
    if (!p || p.sym !== want || (want === SUNW && p.mult !== wm)) { bad++; freePiece(p); put(makePiece(want, wm), c, r); }
    else { p.root.position.set(cx(c), cy(r)); p.root.alpha = 1; p.root.scale.set(1); }
  }
  if (bad) T('mismatch', { where, cells: bad });
  if (scarMap.size) refreshScars();
}
function openingBoard() {   // a real-looking spread of the symbols, no cluster
  const g = [[0, 5, 6, 1, 7, 8], [5, 2, 6, 8, 3, 7], [6, 7, 4, 5, 0, 8], [1, 8, 5, 7, 6, 2], [7, 3, 8, 6, 5, 4], [8, 6, 7, 2, 5, 1]];
  for (let c = 0; c < R; c++) for (let r = 0; r < H; r++) put(makePiece(g[c][r]), c, r);
}
// a win shows as expand then pop (Oz, 2026-12-02: "make it larger and then pop"): the winners grow while their cluster shows
// (WIN_LIFT, over the win loop), the rest of the board stays lit, and popOut swells them again and pops them
const WIN_LIFT = 1.16;
function liftTo(p, k, ms = 170) { const l = p && p.lift; if (!l || l.destroyed || Math.abs(l.scale.x - k) < 0.001) return; tween(l.scale, { x: k, y: k }, ms, k > 1 ? E.back : E.out); }
function pulseOn(p) {
  liftTo(p, WIN_LIFT);
  if (p.rig) { p.rig.timeScale = 2; if (p.rig._still) p.rig.autoUpdate = true; }
  if (p.art && symMotion(p, 'win')) return;
  pulses.add({ root: p.root, t0: clock });
}
function restRig(sk) {
  // Only the rigs which pulsed need a reset. The other ranks are already
  // frozen at the first idle pose and never started their win animation.
  if (sk.timeScale === 1) return;
  sk.timeScale = 1;
  if (!sk._still) return;
  sk.autoUpdate = false;
  try { sk.state.setAnimation(sk.skeleton, 0, 'idle', true, 0); sk.update(0); } catch (e) {}
}
function pulseOff(keepLift) { for (const q of pulses) if (!q.root.destroyed) q.root.scale.set(1); pulses.clear(); for (let c = 0; c < R; c++) for (let r = 0; r < H; r++) { const p = B[c][r]; if (!p) continue; if (!keepLift) liftTo(p, 1); if (p._win) settle(p); if (p.rig) restRig(p.rig); } }
function dimExcept(keep, level = 0.32) {
  const k = new Set((keep || []).map(x => x.col * 6 + x.row)), v = Math.round(255 * level), tint = (v << 16) | (v << 8) | v;
  for (let c = 0; c < R; c++) for (let r = 0; r < H; r++) { const p = B[c][r]; if (p) p.root.tint = k.has(c * 6 + r) ? 0xffffff : tint; }
}
function undim() { for (let c = 0; c < R; c++) for (let r = 0; r < H; r++) if (B[c][r]) B[c][r].root.tint = 0xffffff; }

// ---------- symbol moments: LAND and WIN per symbol (Yokai polish check, AgentOS O-output/62-icarus/_process/61-yokai-symbols.md) ----------
// Idle is the rig's own loop. LAND starts on impact: the art squashes from its foot and settles while the hanging parts (wings,
// feathers, ribbons, curls, the wax drop) swing a beat later and settle after it. WIN loops while the cluster shows: each symbol
// has its own move, bigger than land. The plate under the art never moves. Lows (A K Q J) get no land and only a small win, so
// the board stays calm. Everything runs on game time (tween), so turbo, skip, holds and frame strips all apply. No particles.
const ART_FOOT = 40;
const dmp = (t, f, k) => Math.exp(-k * t) * Math.cos(6.2832 * f * t);   // damped swing, starts at full
const lag = (t, d, a, f, k) => t < d ? 0 : a * Math.exp(-k * (t - d)) * Math.sin(6.2832 * f * (t - d));   // starts at rest a beat late
const S1 = (u, ph = 0) => Math.sin(6.2832 * u - ph), BUMP = u => Math.sin(Math.PI * u) ** 2;
function hookOffsets(sk) {   // per-bone rotation / scale added after the animation is applied (the runtime resets locals each apply)
  sk._offHook = true; const st = sk.state, apply = st.apply.bind(st), names = sk.skeleton.bones.map(b => b.name);
  sk._bi = n => names.indexOf(n);
  st.apply = (e, n) => { apply(e, n); faceApply(sk, n); const o = sk._off; if (!o) return; let any = false;
    for (const i in o) { const v = o[i], l = n.local[i]; if (!l) continue; if (v.r) { l.rotation += v.r; any = true; } if (v.s && v.s !== 1) { l.scale_x *= v.s; l.scale_y *= v.s; any = true; } }
    if (any) n.updateWorld(e); };
}
function bone(p, name, r, s = 1) { const sk = p.rig; if (!sk || !sk._bi) return; const i = sk._bi(name); if (i < 0) return; (sk._off || (sk._off = {}))[i] = { r, s }; }
function artPose(p, sy = 1, sx = 1, rot = 0, dy = 0) { const a = p.art; if (!a || a.destroyed) return; a.scale.set(sx, sy); a.rotation = rot * Math.PI / 180; a.y = (p.sym === SUNW ? 0 : ART_FOOT) + dy; }
const squash = (p, t, A, f = 3, k = 6) => { const v = dmp(t, f, k) * A; artPose(p, 1 - v, 1 + v * 0.6); };
// face zoom (63 round 2, phone read): the face (Icarus) or the bull medallion grows on its own bone while the expression
// shows, so the new eyes and mouth read in a 47 px phone cell. In over 80 ms, held, out over the last 200 ms of the land beat.
// At phone size the shut eyes need the centre medallion to span nearly
// half the dial. The outer labyrinth stays at its original footprint.
const FACE_ZOOM = { 'w-wild': 1.2, get 'h3-labyrinth'() { return RECTS.cell < 65 ? 1.50 : 1.22; } };
const zoomIn = (t, dur) => Math.min(1, t / 0.08) * Math.min(1, Math.max(0, (dur - t) / 0.2));
const faceZoomLand = (p, b, t) => { const id = SYM_IDS[p.sym], z = FACE_ZOOM[id], d = MOTION[id].ms / 1000; bone(p, b, 0, 1 + (z - 1) * E.out(zoomIn(t, d))); };
const faceZoomWin = (p, b, u) => { p._zw = Math.min(1, (p._zw || 0) + 0.12); bone(p, b, 0, 1 + (FACE_ZOOM[SYM_IDS[p.sym]] - 1 + 0.04 * BUMP(u)) * E.out(p._zw)); };   // eases in over about 8 frames
const twin = (p, a, b, rot) => { bone(p, a, rot); bone(p, b, -rot); };
// each: land(p, t seconds, k strength), land ms, win(p, u 0..1 of one cycle), win cycle ms
const MOTION = {
  'h1-helmet': { ms: 700, cyc: 1200,   // heavy bronze: a hard squash, the wings flap down and settle after
    land: (p, t, k) => { squash(p, t, 0.11 * k, 2.8, 6); twin(p, 'wing_r', 'wing_l', lag(t, 0.06, 16 * k, 2.4, 4.5)); },
    win: (p, u) => { artPose(p, 1 + 0.05 * BUMP(u), 1 + 0.05 * BUMP(u), 3 * S1(u), -6 * BUMP(u)); twin(p, 'wing_r', 'wing_l', 18 * S1(u * 2, 0.7)); } },
  'h2-wing': { ms: 800, cyc: 900,   // light: a soft touch, the feathers ripple out one after another, the drops swing last
    land: (p, t, k) => { squash(p, t, 0.05 * k, 4, 7); bone(p, 'feathers_top', lag(t, 0.03, 10 * k, 2.6, 4)); bone(p, 'feathers_mid', lag(t, 0.06, 8 * k, 2.6, 4));
      bone(p, 'feather_a', lag(t, 0.1, 14 * k, 2.2, 3.5)); bone(p, 'feather_b', lag(t, 0.14, -14 * k, 2.2, 3.5)); twin(p, 'drop_l', 'drop_r', lag(t, 0.18, 20 * k, 1.8, 3.5)); },
    win: (p, u) => { artPose(p, 1, 1 + 0.03 * BUMP(u), 6 * S1(u), -4 * BUMP(u)); bone(p, 'feathers_top', 12 * S1(u, 0.5)); bone(p, 'feathers_mid', 9 * S1(u, 0.8));
      bone(p, 'feather_a', 16 * S1(u, 1.1)); bone(p, 'feather_b', -16 * S1(u, 1.3)); twin(p, 'drop_l', 'drop_r', 22 * S1(u, 1.7)); } },
  'h3-labyrinth': { ms: 750, cyc: 1400,   // stone: a short thud, the outer ring turns like a dial and settles; on a win the eyes open wide
    land: (p, t, k) => { squash(p, t, 0.07 * k, 3.5, 8); bone(p, 'ring', lag(t, 0.04, 18 * k, 1.5, 3.8)); faceZoomLand(p, 'centre', t); },
    win: (p, u) => { artPose(p, 1 + 0.03 * BUMP(u), 1 + 0.03 * BUMP(u)); bone(p, 'ring', 40 * S1(u)); bone(p, 'eyes', 0, 1 + 0.3 * BUMP(u * 2)); faceZoomWin(p, 'centre', u); } },
  'h4-amphora': { ms: 900, cyc: 1300,   // a vase set down: it rocks on its foot, the painted wing a beat behind
    land: (p, t, k) => { const v = dmp(t, 3, 7) * 0.06 * k; artPose(p, 1 - v, 1 + v * 0.6, 6 * k * Math.exp(-4.5 * t) * Math.sin(6.2832 * 1.8 * t)); bone(p, 'figwing', lag(t, 0.08, 10 * k, 1.8, 4)); },
    win: (p, u) => { artPose(p, 1, 1, 7 * S1(u), -5 * Math.abs(S1(u))); bone(p, 'figwing', 12 * S1(u, 0.8)); } },
  'h5-wreath': { ms: 850, cyc: 1100,   // laurel: the branches spring, the ribbon ends swing last
    land: (p, t, k) => { squash(p, t, 0.06 * k, 3, 6); twin(p, 'branch_l', 'branch_r', lag(t, 0.03, 7 * k, 2.4, 5)); twin(p, 'tips_l', 'tips_r', lag(t, 0.07, 11 * k, 2.2, 4.5));
      twin(p, 'end_l1', 'end_r1', lag(t, 0.1, 15 * k, 1.8, 3.6)); twin(p, 'end_l2', 'end_r2', lag(t, 0.16, 20 * k, 1.8, 3.4)); },
    win: (p, u) => { const b = BUMP(u); artPose(p, 1 + 0.05 * b, 1 + 0.05 * b, 0, -4 * b); twin(p, 'branch_l', 'branch_r', 6 * S1(u)); twin(p, 'tips_l', 'tips_r', 9 * S1(u, 0.6));
      twin(p, 'end_l1', 'end_r1', 14 * S1(u, 1.1)); twin(p, 'end_l2', 'end_r2', 20 * S1(u, 1.6)); } },
  'w-wild': { ms: 850, cyc: 1000,   // Icarus lands in a crouch and rises, the wing flicks up, curls and the wax drop follow
    land: (p, t, k) => { squash(p, t, 0.12 * k, 2.6, 5); bone(p, 'wing', lag(t, 0.04, -18 * k, 2.2, 4)); bone(p, 'curls', lag(t, 0.07, 12 * k, 2.4, 4)); bone(p, 'wax_drop', lag(t, 0.12, 22 * k, 1.8, 3.4)); faceZoomLand(p, 'face', t); },
    win: (p, u) => { artPose(p, 1 + 0.04 * BUMP(u), 1, 0, -8 * BUMP(u)); bone(p, 'wing', 18 * S1(u * 2)); bone(p, 'curls', 10 * S1(u * 2, 1)); bone(p, 'wax_drop', 18 * S1(u * 2, 1.6)); faceZoomWin(p, 'face', u); } },
  's-scatter': { ms: 900, cyc: 1600,   // the sun disc slams in and rolls to a stop; the rays and face catch up after
    land: (p, t, k) => { squash(p, t, 0.1 * k, 3, 6); bone(p, 'disc', lag(t, 0, 20 * k, 1.2, 3.5)); bone(p, 'rays', lag(t, 0.05, -15 * k, 1.4, 3.5)); bone(p, 'face', lag(t, 0.08, 6 * k, 2.4, 5)); },
    win: (p, u) => { const b = BUMP(u); artPose(p, 1 + 0.06 * b, 1 + 0.06 * b); bone(p, 'rays', 25 * S1(u), 1 + 0.12 * b); bone(p, 'face', 5 * S1(u * 2)); bone(p, 'heat', 0, 1 + 0.15 * b); } },
  sun: { ms: 700, cyc: 1200,   // the Sun multiplier: the disc squashes and its number pops; the fire plate and rim stay
    land: (p, t, k) => { squash(p, t, 0.1 * k, 3, 6); if (p.badge && !p.badge.destroyed) p.badge.scale.set(p.badge._s * (1 + lag(t, 0.05, 0.1 * k, 2, 5))); },
    win: (p, u) => { const b = BUMP(u); artPose(p, 1 + 0.08 * b, 1 + 0.08 * b); if (p.badge && !p.badge.destroyed) p.badge.scale.set(p.badge._s * (1 + 0.1 * BUMP(u + 0.25))); } },
  low: { ms: 0, cyc: 1100,   // A K Q J: no land move; a small lift on a win, the glint does the rest
    win: (p, u) => { const b = BUMP(u); artPose(p, 1 + 0.035 * b, 1 + 0.035 * b, 0, -2 * b); } },
};
const motionOf = p => p.sym === SUNW ? MOTION.sun : p.sym <= 8 && SYM_IDS[p.sym][0] === 'l' ? MOTION.low : MOTION[SYM_IDS[p.sym]];
function symMotion(p, kind, k = 1) {   // returns true if the symbol has its own move for this event
  const M = p && p.art && motionOf(p); if (!M) return false;
  const id = p._mv = (p._mv || 0) + 1; p._win = kind === 'win';
  if (kind === 'land') {
    if (!M.land || G.skip || lvl() === 2) return false;   // super turbo: no land beat
    setFace(p, 'land');   // startled for the whole land beat (about the half second the polish bar asks for), idle again at rest
    const o = { t: 0 }; tween(o, { t: 1 }, M.ms, E.lin, e => { if (p._mv === id && !p.root.destroyed) M.land(p, e * M.ms / 1000, k); }).then(() => { if (p._mv === id) restPose(p); });
    return true;
  }
  setFace(p, 'win');   // held through the win loop, the settle and the pop
  const loop = () => { if (p._mv !== id || p.root.destroyed) return; tween({ t: 0 }, { t: 1 }, M.cyc, E.lin, (e, q) => { if (p._mv === id && !p.root.destroyed) M.win(p, q); }).then(loop); };
  loop(); return true;
}
function restPose(p) { if (p.art && !p.art.destroyed) artPose(p); if (p.rig) { p.rig._off = null; p.rig._face = null; } p._zw = 0; if (p.badge && !p.badge.destroyed) p.badge.scale.set(p.badge._s); }
function settle(p) {   // back to rest over a beat, never a snap
  const id = p._mv = (p._mv || 0) + 1; p._win = false; const a = p.art; if (!a || a.destroyed) return restPose(p);
  const from = { sx: a.scale.x, sy: a.scale.y, r: a.rotation, y: a.y }, off = p.rig && p.rig._off ? JSON.parse(JSON.stringify(p.rig._off)) : null;
  tween({ t: 0 }, { t: 1 }, 180, E.out, e => { if (p._mv !== id || a.destroyed) return; const u = 1 - e;
    a.scale.set(1 + (from.sx - 1) * u, 1 + (from.sy - 1) * u); a.rotation = from.r * u; a.y = (p.sym === SUNW ? 0 : ART_FOOT) + (from.y - (p.sym === SUNW ? 0 : ART_FOOT)) * u;
    if (off && p.rig) { const o = {}; for (const i in off) o[i] = { r: off[i].r * u, s: 1 + ((off[i].s || 1) - 1) * u }; p.rig._off = o; } })
    .then(() => { if (p._mv === id) restPose(p); });
}
function fallTo(p, y, ms, k = 1) {   // a drop or tumble fall; the symbol's land beat starts on impact
  let hit = false;
  return tween(p.root, { y }, ms, E.land, (e, q) => { if (!hit && q >= 0.72) { hit = true; symMotion(p, 'land', k); } });
}
// A win leaves as a burst, not a ghost (75-fresh-review #11): the art swells and goes hot, then crunches inward in one beat while a
// gold shockwave ring, a flash and a spray of embers break out of the cell. Nothing is left that reads as a bigger copy of the letter.
function popOut(p) {
  p._mv = (p._mv || 0) + 1; p._win = false; const a = p.art, root = p.root;
  if (a && !a.destroyed) { a.pivot.y = 0; a.y = 0; a.rotation = 0; }   // swell from the middle, not the foot
  const grow = a && !a.destroyed ? tween(a.scale, { x: 1.22, y: 1.22 }, 140, E.back, e => { if (!root.destroyed) root.tint = 0xffffff - (Math.round(40 * e) << 0); }) : wait(140);
  return grow.then(() => {
    if (root.destroyed) return null;
    const x = root.x, y = root.y;
    if (!G.skip && liveFx < FX_CAP - 4 && (!PHONE || Math.random() < 0.6)) {   // phone: a ring on most cells, no flash (CPU budget)
      const w = takeSprite('ring'); w.blendMode = 'add'; w.position.set(x, y); w.width = w.height = CELL * 0.5; S.fxTop.addChild(w);
      tween(w, { width: CELL * 1.5, height: CELL * 1.5, alpha: 0 }, 260, E.out).then(() => dropSprite(w));
      if (!PHONE) { const f = takeSprite('glow'); f.blendMode = 'add'; f.tint = 0xfff0c8; f.position.set(x, y); f.width = f.height = CELL * 0.55; f.alpha = 1; S.fxTop.addChild(f);
      tween(f, { width: CELL * 0.95, height: CELL * 0.95, alpha: 0 }, 130, E.out).then(() => dropSprite(f)); }   // a short hot flash, gone before it can read as a disc
      particles(x, y, 'ember', PHONE ? 4 : 7, CELL * 0.5);
    }
    return Promise.all([tween(root.scale, { x: 0.35, y: 0.35 }, 120, E.in), tween(root, { alpha: 0 }, 120, E.in)]);
  });
}

// ---------- effects: pooled particles (capped), bursts, glows, words ----------
const rnd = (a, b) => a + Math.random() * (b - a);
const spritePool = []; let liveFx = 0; const FX_CAP = PHONE ? 120 : 360;
function takeSprite(key) {
  const s = spritePool.pop() || new PIXI.Sprite(); s.texture = tex[key]; s.anchor.set(0.5); s.alpha = 1; s.rotation = 0; s.tint = 0xffffff; s.blendMode = 'normal'; s.scale.set(1); s.visible = true;
  liveFx++; return s;
}
function dropSprite(s) { s.removeFromParent(); liveFx--; if (spritePool.length < 500) spritePool.push(s); else s.destroy(); }
function particles(x, y, kind, n, spread, layer) {
  if (G.skip) return;
  if (PHONE) n = Math.ceil(n * (G.loaded ? 0.35 : 0.55));
  for (let i = 0; i < n; i++) {
    if (liveFx >= FX_CAP) return;
    const key = kind === 'foam' ? (i % 2 ? 'fx-spray' : 'fx-splash') : kind === 'feather' ? 'fx-feather' : kind === 'ash' ? 'fx-ember' : (i % 3 === 0 ? 'fx-flame' : 'fx-ember');
    const p = takeSprite(key); if (kind === 'ash') p.tint = 0x4a4038; else if (kind !== 'foam' && kind !== 'feather') p.blendMode = 'add';
    const s = kind === 'feather' ? rnd(0.16, 0.26) : rnd(0.12, 0.32); p.scale.set(s); p.x = x + rnd(-0.5, 0.5) * spread; p.y = y + rnd(-0.3, 0.3) * spread;
    (layer || S.fxTop).addChild(p);
    tween(p, { x: p.x + rnd(-40, 40), y: p.y + (kind === 'feather' ? rnd(40, 100) : rnd(-110, -40)), alpha: 0 }, rnd(420, 760), E.out).then(() => dropSprite(p));
  }
}
function burstAt(x, y, size, key = 'fx-burst', ms = 380, layer = S.fxTop) {
  if (G.skip || liveFx >= FX_CAP) return Promise.resolve();
  const b = takeSprite(key); b.blendMode = key === 'fx-burst' ? 'add' : 'normal'; b.position.set(x, y);
  const k = size / Math.max(b.texture.width, b.texture.height); b.scale.set(k * 0.3); layer.addChild(b);
  tween(b.scale, { x: k, y: k }, ms, E.out); return tween(b, { alpha: 0 }, ms, E.in).then(() => dropSprite(b));
}
function glowAt(x, y, size, tint) { const g = sprite('glow'); g.blendMode = 'add'; g.tint = tint; g.position.set(x, y); g.width = g.height = size; g.alpha = 0; S.fxTop.addChild(g); return g; }
// toward (81-fresh-review #3): the SUN / SEA word slams, holds a beat and is gone in about 0.58 s (game time, so turbo and Wax
// Flight's pace scale it), flying off into the face that took him (toward.y: the frame sun above, the sea face below) as it
// shrinks and fades. Nothing of it is left on the board when the cell changes. out() then only waits for that exit.
// Without toward the word stays until out() (He Survives keeps its full moment).
function slamWord(key, y = 300, w = 420, tint = 0xffc870, toward = null) {
  const s = sprite(key); s.x = 300; s.y = y; const sc = w / s.texture.width; s.scale.set(sc * 1.9); s.alpha = 0;
  const fl = glowAt(300, y, w * 1.5, tint); fl.scale.y *= 0.55; S.fxTop.addChild(s);
  tween(fl, { alpha: 0.85 }, 90).then(() => tween(fl, { alpha: 0 }, 420).then(() => fl.destroy()));
  tween(s, { alpha: 1 }, 90); tween(s.scale, { x: sc, y: sc }, 260, E.back);
  if (toward) {
    const gone = wait(380).then(() => s.destroyed ? null : Promise.all([tween(s, { y: toward.y, alpha: 0 }, 200, E.in), tween(s.scale, { x: sc * 0.3, y: sc * 0.3 }, 200, E.in)]))
      .then(() => { if (!s.destroyed) s.destroy(); T('wordOff', key); });
    return { s, out: () => gone };
  }
  return { s, out: async () => { tween(s.scale, { x: sc * 1.1, y: sc * 1.1 }, 200, E.in); await tween(s, { alpha: 0 }, 200); s.destroy(); } };
}
function showWord(key, y = 300, w = 420) {
  const s = sprite(key); s.x = 300; s.y = y; const sc = w / s.texture.width; s.scale.set(sc * 0.5); s.alpha = 0; S.fxTop.addChild(s);
  tween(s, { alpha: 1 }, 140); tween(s.scale, { x: sc, y: sc }, 300, E.back);
  return { s, out: async () => { await tween(s, { alpha: 0 }, 200); s.destroy(); } };
}
function moneyPlate(units, size, lit) {   // carved money on a dark plate, centred on x
  const c = new PIXI.Container(), n = numberSprite(money(units), size), w = n._w + size * 0.9, hgt = size * 1.45;
  const g = new PIXI.Graphics().roundRect(-w / 2, -hgt * 0.18, w, hgt, hgt * 0.3).fill({ color: 0x0d0b0a, alpha: 0.88 }).stroke({ width: 3, color: lit ? 0xffd36a : 0xb08a3e });
  c.addChild(g, n); c._w = w; c._h = hgt; return c;
}
function placeIn(c, x, y) { c.position.set(Math.max(c._w / 2 + 4, Math.min(600 - c._w / 2 - 4, x)), Math.max(8, Math.min(600 - c._h, y))); }
function mascot(name) { const m = S.mascot; if (!m || !m.animationNames.includes(name)) return; try { m.play(name, false, 0.12); m.queue('idle', true, 0.3); T('mascot', name); } catch (e) {} }
// small reactions on top of whatever clip plays (75-fresh-review #10): bone offsets after the animation applies (hookOffsets), on
// the chest, head and wings only, so the hips, legs and feet never move. spin = he leans in and looks up at the board; win = a lift
// of the chest, the head tips back and the wings flick, bigger for a bigger cluster (k 0..1). Game time, so turbo and skip apply.
function mascotNudge(kind, k = 1) {
  const m = S.mascot; if (!m || G.skip) return;
  if (!m._offHook) hookOffsets(m);
  const ix = n => m._bi(n), id = m._nudge = (m._nudge || 0) + 1, ms = kind === 'spin' ? 520 : 620 + 200 * k;
  const bones = { chest: ix('chest'), head: ix('head'), wl: ix('wing_l1'), wr: ix('wing_r1') };
  T('mascotNudge', { kind, k: Math.round(k * 100) / 100 });
  tween({ t: 0 }, { t: 1 }, ms, E.lin, e => {
    if (m._nudge !== id) return;
    const up = Math.min(1, e / 0.22), env = up < 1 ? E.out(up) : Math.exp(-4.2 * (e - 0.22)) * Math.cos(9 * (e - 0.22));   // in fast, settle with one soft bounce
    const o = {};
    if (kind === 'spin') { o[bones.chest] = { r: -7 * env, s: 1 }; o[bones.head] = { r: 9 * env, s: 1 }; o[bones.wl] = { r: -6 * env, s: 1 }; o[bones.wr] = { r: 6 * env, s: 1 }; }
    else { const a = 0.55 + 0.45 * k; o[bones.chest] = { r: 4 * env * a, s: 1 + 0.045 * env * a }; o[bones.head] = { r: -10 * env * a, s: 1 }; o[bones.wl] = { r: 18 * env * a, s: 1 }; o[bones.wr] = { r: -18 * env * a, s: 1 }; }
    delete o[-1]; m._off = o;
  }).then(() => { if (m._nudge === id) m._off = null; });
}
// A win is a comet trail, never a box (Oz, 2026-12-02: "an animated line drawn from the start", "it needs to like be a trail"; no
// outlines, no board dimming). From the cell that carries the pay tag, a glowing head with a short fading tail spreads through the
// cluster along every branch at once (one head per branch, all at the same speed), then runs again while the cluster shows.
const comets = new Set();
const BEADS = PHONE ? 8 : 12;   // the tail is a row of soft glow beads (sprites batch; a Graphics redrawn every frame cost phone frames)
function comet(cells, start) {
  const k = new Map(cells.map(x => [x.col * 6 + x.row, x])), s0 = start || cells[0], par = new Map([[s0.col * 6 + s0.row, null]]), q = [s0], kids = new Map();
  while (q.length) { const c = q.shift(); for (const [dc, dr] of [[1, 0], [0, 1], [0, -1], [-1, 0]]) { const id = (c.col + dc) * 6 + c.row + dr, n = c.col + dc >= 0 && c.col + dc < R ? k.get(id) : null;
    if (n && !par.has(id)) { par.set(id, c); q.push(n); const pk = c.col * 6 + c.row; if (!kids.has(pk)) kids.set(pk, []); kids.get(pk).push(n); } } }
  const branches = [];
  for (const [id, x] of k) { if (!par.has(id) || kids.has(id)) continue; const pts = []; for (let c = x; c; c = par.get(c.col * 6 + c.row)) pts.unshift([cx(c.col), cy(c.row)]); branches.push(pts); }
  if (!branches.length) branches.push([[cx(s0.col), cy(s0.row)]]);
  const box = new PIXI.Container(), bead = (size, tint) => { const s = new PIXI.Sprite(tex.glow); s.anchor.set(0.5); s.blendMode = 'add'; s.width = s.height = size; s.tint = tint; s._k = s.scale.x; box.addChild(s); return s; };
  // thicker and brighter than before (75-fresh-review #11: "a thin smear"): a wider ember tail and a hotter core
  const trails = branches.map(() => { const outer = [], core = []; for (let i = 0; i < BEADS; i++) { const u = (i + 1) / BEADS; outer.push(bead(CELL * (0.36 + 0.4 * u), 0xff8a2a)); core.push(bead(CELL * (0.2 + 0.22 * u), 0xfff4d0)); }
    return { outer, core, head: bead(CELL * 1.15, 0xfff0c0) }; });
  const long = Math.max(...branches.map(b => b.length - 1));
  const c = { box, trails, branches, t: 0, run: (long + TAIL) * CELL / COMET_V + 120 };
  S.lines.addChild(box); comets.add(c); drawComet(c); return box;
}
const COMET_V = 1.15, TAIL = 2;   // px per ms at normal speed (pace() speeds it up), tail length in cells
function at(pts, d) { const i = Math.min(pts.length - 1, Math.floor(d)), f = Math.min(1, d - i), a = pts[i], b = pts[Math.min(pts.length - 1, i + 1)]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; }
function drawComet(c) {
  const d = c.t * COMET_V / CELL;
  c.branches.forEach((pts, bi) => {
    const end = pts.length - 1, head = Math.min(d, end), tail = Math.max(0, d - TAIL), tr = c.trails[bi];
    const fade = d > end ? Math.max(0, 1 - (d - end) / TAIL) : 1;   // the head stops at the branch end and the tail runs into it
    const hp = at(pts, head); tr.head.visible = fade > 0.02; tr.head.alpha = fade; tr.head.position.set(hp[0], hp[1]);
    const len = head - tail;
    for (let i = 0; i < BEADS; i++) {
      const o = tr.outer[i], k = tr.core[i], on = len > 0.02 && fade > 0.02; o.visible = k.visible = on; if (!on) continue;
      const u = (i + 1) / BEADS, p = at(pts, tail + len * u), a = u * fade;
      o.position.set(p[0], p[1]); k.position.set(p[0], p[1]); o.alpha = Math.min(1, 0.95 * a + 0.1); k.alpha = a;
    }
  });
}
function stepComets(dt) {
  for (const c of comets) { if (c.box.destroyed || !c.box.parent) { comets.delete(c); continue; } c.t += dt / pace(); if (c.t > c.run) c.t = 0; drawComet(c); }
}
function cometStill(box) { for (const c of comets) if (c.box === box) { c.t = c.run * 0.4; drawComet(c); comets.delete(c); } }   // drawn once, not run (prewarm)
function stopComet(box) { for (const c of comets) if (c.box === box) comets.delete(c); if (!box.destroyed) box.destroy({ children: true }); }
// The pay badge never sits on a winner (75-fresh-review #11): it goes on the cluster's edge, centred on the line between a winning
// cell and a non-winning neighbour (the side nearest the cluster's middle, preferring above and below so it reads under the comet);
// a cluster with no free side puts it on the line between two of its own cells. The plate is wider than a cell, so it is pushed
// half onto the neighbour: it covers at most a sliver of the winner's tile, never its symbol.
function badgeAt(l, cells) {
  const k = new Set(cells.map(x => x.col * 6 + x.row)), mx = cells.reduce((s, x) => s + x.col, 0) / cells.length, my = cells.reduce((s, x) => s + x.row, 0) / cells.length;
  let best = null, bd = 1e9;
  for (const x of cells) for (const [dc, dr, w] of [[0, -1, 0], [0, 1, 0.1], [1, 0, 0.6], [-1, 0, 0.6]]) {
    const c = x.col + dc, r = x.row + dr; if (c < 0 || c >= R || r < 0 || r >= H || k.has(c * 6 + r)) continue;
    const px = (x.col + c) / 2, py = (x.row + r) / 2, d = (px - mx) ** 2 + (py - my) ** 2 + w;
    if (d < bd) { bd = d; best = dr ? { x: cx(x.col), y: cy(x.row) + dr * CELL * 0.5 + dr * l._h * 0.32 } : { x: cx(x.col) + dc * CELL * 0.5 + dc * l._w * 0.3, y: cy(x.row) }; }
  }
  if (!best) { const a = anchorCell(cells); best = { x: cx(a.col), y: cy(a.row) + CELL * 0.5 }; }
  placeIn(l, best.x, best.y - l._h * 0.32);
}
function anchorCell(cells) {   // where a cluster's label goes: the plain cell nearest the cluster's middle
  const plain = cells.filter(x => B[x.col][x.row] && B[x.col][x.row].sym <= 8); if (plain.length) cells = plain;
  const mx = cells.reduce((a, x) => a + x.col, 0) / cells.length, my = cells.reduce((a, x) => a + x.row, 0) / cells.length;
  let best = cells[0], bd = 1e9; for (const x of cells) { const d = (x.col - mx) ** 2 + (x.row - my) ** 2; if (d < bd) { bd = d; best = x; } } return best;
}

// ---------- boot prewarm: no first-use stalls in play (_process/46-lag.md) ----------
// Every loaded texture, one of every piece, the win plate and the win comet (non-batched Graphics: its shader compiles here, not at
// the first win), the caption font and the flight rig are drawn once into a tiny off-screen target. The rig pools fill too.
function prewarmAll() {
  const t0 = performance.now(), box = new PIXI.Container(), phone = (navigator.maxTouchPoints || 0) > 0 && Math.min(screen.width, screen.height) < 900;
  let n = 0;
  for (const [k, t] of Object.entries(tex)) { if (!t || !t.source || (phone && /-full$/.test(k))) continue; const s = new PIXI.Sprite(t); s.width = s.height = 8; box.addChild(s); n++; }
  const big = new PIXI.Graphics(); big.context.batchMode = 'no-batch'; big.roundRect(-200, -17, 400, 93, 28).fill({ color: 0x0d0b0a, alpha: 0.82 }).stroke({ width: 3, color: 0xb08a3e }); box.addChild(big);
  box.addChild(moneyPlate(123456 * API, 42, true), label('x2 × x3 = x6', 20));
  const ol = comet([{ col: 0, row: 0 }, { col: 1, row: 0 }, { col: 1, row: 1 }, { col: 2, row: 1 }, { col: 2, row: 2 }]); cometStill(ol); ol.removeFromParent(); box.addChild(ol);
  // the burn-out: a shard mesh over a baked render texture (mesh shader), additive cracks, ring, scorch and flash
  const brt = bakeRT(), sh = takeShard(brt); box.addChild(sh); const cg = new PIXI.Graphics(); cg.blendMode = 'add'; fissure(cg, [[[0, 0], [20, 10]]], 1); box.addChild(cg);
  for (const k of ['ring', 'scorch', 'white']) { const q = new PIXI.Sprite(tex[k]); q.width = q.height = 8; q.blendMode = 'add'; box.addChild(q); }
  const made = []; for (const i of [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, SUNW]) { const p = makePiece(i, 5); p.root.removeFromParent(); p.root.scale.set(0.05); box.addChild(p.root); made.push(p); }
  let sk = null;
  if (rigData.flight) try { sk = new RigbySkeleton(rigData.flight, { animation: 'burn', loop: false, autoUpdate: false }); sk.update(0.3); sk.scale.set(0.02); box.addChild(sk); } catch (e) {}
  try {   // the Sea wash's water and the tease strip's symbol frames: drawn and uploaded here, not on their first use mid-round
    const st = seaTextures(), tw = new PIXI.TilingSprite({ texture: st.swell, width: 8, height: 8 }); box.addChild(tw);
    for (const t of [st.depth, ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(stripTex)]) if (t) { const q = new PIXI.Sprite(t); q.width = q.height = 8; box.addChild(q); }
  } catch (e) { T('prewarmErr', 'sea/strip ' + String(e && e.message || e)); }
  const rt = PIXI.RenderTexture.create({ width: 16, height: 16 });
  try { app.renderer.render({ container: box, target: rt }); } catch (e) { T('prewarmErr', String(e && e.message || e)); }
  if (sk) { sk.removeFromParent(); flyerPool.push(sk); }
  sh.removeFromParent(); shardPool.push(sh); cg.removeFromParent(); cg.destroy(); bakePool.push(brt);
  for (let i = 0; i < 5; i++) bakePool.push(PIXI.RenderTexture.create({ width: 128, height: 128 }));   // several Suns can burn at once
  for (let i = 0; i < 31; i++) shardPool.push(new PIXI.MeshSimple({ texture: PIXI.Texture.WHITE, vertices: new Float32Array(6), uvs: new Float32Array(6), indices: new Uint32Array([0, 1, 2]) }));
  for (const p of made) { if (p.rig) giveRig(p.rig); p.rig = null; }
  for (let i = 0; i <= DISC; i++) { const got = []; for (let k = 0; k < 6; k++) got.push(takeRig(i)); got.forEach(giveRig); }   // a drop holds up to 72 rigs
  box.destroy({ children: true }); rt.destroy(true);
  T('prewarm', { textures: n, ms: Math.round(performance.now() - t0) });
}

// ---------- HUD ----------
// The auxiliary controls use unframed, cut-bronze marks. The wider downstroke
// and the lit upper cut keep them recognisable against either sky.
function engravedIcon(key) {
  return canvasTex(144, 144, g => {
    const path = new Path2D();
    if (key === 'btn-settings') {
      for (let i = 0; i < 8; i++) for (const [offset, radius] of [[-0.5, 38], [-0.27, 39], [-0.19, 50], [0.19, 50], [0.27, 39]]) {
        const a = (i + offset) * Math.PI / 4;
        path.lineTo(72 + Math.cos(a) * radius, 72 + Math.sin(a) * radius);
      }
      path.closePath(); path.moveTo(89, 72); path.arc(72, 72, 17, 0, Math.PI * 2);
    } else if (key === 'btn-info') {
      path.arc(72, 35, 11, 0, Math.PI * 2);
      path.moveTo(51, 56); path.lineTo(82, 56); path.lineTo(82, 105); path.lineTo(96, 112); path.lineTo(96, 119); path.lineTo(49, 119); path.lineTo(49, 112); path.lineTo(62, 105); path.lineTo(62, 69); path.lineTo(51, 63); path.closePath();
    } else if (key === 'btn-sound' || key === 'btn-muted') {
      path.moveTo(21, 55); path.lineTo(39, 55); path.lineTo(67, 32); path.lineTo(67, 112); path.lineTo(39, 89); path.lineTo(21, 89); path.closePath();
      if (key === 'btn-muted') {
        // Replace both waves with a solid, bevelled cross in the same cut bronze.
        path.moveTo(77, 56); path.lineTo(87, 46); path.lineTo(103, 62); path.lineTo(119, 46);
        path.lineTo(129, 56); path.lineTo(113, 72); path.lineTo(129, 88); path.lineTo(119, 98);
        path.lineTo(103, 82); path.lineTo(87, 98); path.lineTo(77, 88); path.lineTo(93, 72); path.closePath();
      } else for (const r of [31, 52]) {
        path.moveTo(63 + Math.cos(0.72) * r, 72 - Math.sin(0.72) * r);
        path.arc(63, 72, r, -0.72, 0.72); path.arc(63, 72, r + 9, 0.72, -0.72, true); path.closePath();
      }
    } else {
      const d = key === 'btn-plus' ? 39 : 9;
      path.moveTo(27, 72); path.lineTo(35, 63); path.lineTo(63, 63); path.lineTo(63, 72 - d); path.lineTo(81, 72 - d); path.lineTo(81, 63); path.lineTo(109, 63); path.lineTo(117, 72); path.lineTo(109, 81); path.lineTo(81, 81); path.lineTo(81, 72 + d); path.lineTo(63, 72 + d); path.lineTo(63, 81); path.lineTo(35, 81); path.closePath();
    }
    g.lineJoin = 'round'; g.translate(0, 4); g.strokeStyle = '#160d09'; g.lineWidth = 14; g.stroke(path);
    g.translate(0, -4); g.lineWidth = 10; g.stroke(path);
    g.fillStyle = '#a76a30'; g.fill(path, 'evenodd'); g.translate(0, -4);
    g.fillStyle = '#e6bc72'; g.fill(path, 'evenodd'); g.clip(path, 'evenodd');
    g.fillStyle = '#ffedb7'; g.beginPath(); g.moveTo(0, 0); g.lineTo(144, 0); g.lineTo(144, 52); g.lineTo(0, 83); g.fill();
  });
}
// A press: every key sinks a little (0.96); SPIN sinks further (0.9) and darkens a shade, driven by spinKeyTick.
function button(key, onTap) {
  const spinKey = key === 'btn-spin', s = new PIXI.Sprite(tex[spinKey ? 'btn-spin-base' : key]); s.anchor.set(0.5); s.eventMode = 'static'; s.cursor = 'pointer';
  const press = on => { s._down = on; s._press = on ? (spinKey ? 0.9 : 0.96) : 1; if (!spinKey) s.scale.set(s._sc * s._press); };
  s.on('pointerdown', () => press(true));
  s.on('pointerupoutside', () => press(false));
  s.on('pointerup', () => { if (!s._down) return; press(false); if (!spinKey) audio.cue('click'); onTap(); });
  s._sc = 1; s._press = 1; S.hud.addChild(s); return s;
}
// ---------- the SPIN key (75-fresh-review #9): carved arrows that turn while a round plays, a slow breath and a gold glint at rest ----------
// btn-spin-base / btn-spin-arrows / btn-spin-word are the existing key split in three (art/claude-polish/spin/split-spin.js), same canvas, so the arrows
// sit exactly where they were painted and turn about the key's centre. At rest they coast on to a full turn and stop as painted.
function spinKeyBuild(s) {
  const a = new PIXI.Sprite(tex['btn-spin-arrows']); a.anchor.set(0.5); s.addChild(a);
  const shine = new PIXI.Sprite(tex['btn-spin-arrows']); shine.anchor.set(0.5); shine.blendMode = 'add'; shine.alpha = 0; a.addChild(shine);
  const word = new PIXI.Sprite(tex['btn-spin-word']); word.anchor.set(0.5); s.addChild(word);   // the arrows turn under the word
  s._arrows = a; s._shine = shine; s._t = 0; s._vel = 0; s._next = 2600; s._pk = 1;
  const tw = s.texture.width, th = s.texture.height; s.boundsArea = new PIXI.Rectangle(-tw / 2, -th / 2, tw, th);   // the key's own square: turning arrows never grow its bounds (layout, overlap check)
  app.ticker.add(t => spinKeyTick(s, Math.min(100, t.deltaMS)));
}
function spinKeyTick(s, dt) {
  if (s.destroyed) return;
  const a = s._arrows, playing = G.busy || Auto.running; s._t += dt;
  // turning while a round plays: about a turn a second at normal speed, faster in turbo; paused while a card waits for a tap
  const want = playing && !cardWaiting() ? (lvl() === 2 ? 0.014 : lvl() ? 0.01 : 0.0065) : 0;
  s._vel += (want - s._vel) * Math.min(1, dt / 180);
  if (want) a.rotation = (a.rotation + s._vel * dt) % (Math.PI * 2);
  else if (a.rotation) {   // coast on to the full turn (the two arrows are not quite symmetric), slowing into it, then rest there
    const target = Math.PI * 2, d = target - a.rotation;
    const step = Math.min(d, Math.max(0.0025, Math.min(s._vel, d / 160)) * dt);
    a.rotation += step; if (target - a.rotation < 0.002) { a.rotation = 0; s._vel = 0; }
  }
  // rest: a slow breath (2 percent over 3.2 s) and a glint across the gold every 4 to 5 s; pressed: sinks and darkens
  const breath = 1;   // no idle UI motion (Oz 12-18): the key only turns while a round plays and sinks when pressed
  s._pk += ((s._press || 1) - s._pk) * Math.min(1, dt / 45);
  const k = s._sc * breath * s._pk; if (Math.abs(s.scale.x - k) > 1e-5) s.scale.set(k);
  const tint = s._down ? 0xcfc4b2 : 0xffffff; if (s._tintNow !== tint) { s._tintNow = tint; s.tint = tint; }
  
  if (s._glint != null) { s._glint += dt; const u = s._glint / 700; s._shine.alpha = u >= 1 ? 0 : 0.55 * Math.sin(Math.PI * u); if (u >= 1) s._glint = null; }
  s._shine.visible = s._glint != null;
}
function setSize(s, w) { s._sc = w / s.texture.width; s.scale.set(s._sc); }
function buildHud() {
  for (const key of ['settings', 'sound', 'muted', 'info', 'minus', 'plus']) tex['btn-' + key] = engravedIcon('btn-' + key);
  S.hud = new PIXI.Container(); app.stage.addChild(S.hud);
  S.btn = {
    spin: button('btn-spin', onSpin), buy: button('slab-blank', () => openBuyLate()), menu: button('btn-settings', () => { if (!G.busy && !Auto.running) openSettings(); }),
    info: button('btn-info', () => openRules()), sound: button('btn-sound', () => { audio.setSound(!audio.soundOn); soundChanged(audio.soundOn); }),
    turbo: button('btn-turbo', () => { setSpeed((lvl() + 1) % 3); T('turbo', G.turbo); }),   // normal -> turbo (one bolt) -> super turbo (two bolts)
    minus: button('btn-minus', () => stepBet(-1)), plus: button('btn-plus', () => stepBet(1)),
    auto: button('btn-auto', () => openAuto()),   // autoplay (autoplay.js): counts panel, stops on Wax Flight / low balance / SPIN
  };
  spinKeyBuild(S.btn.spin);
  const action = new PIXI.Sprite(wordTex('BUY', 96)); action.anchor.set(0.5);
  action.scale.set(S.btn.buy.texture.width * 0.72 / action.texture.width);
  action.position.set(-S.btn.buy.texture.width * 0.034, -S.btn.buy.texture.height * 0.04);
  S.btn.buy.addChild(action);
  S.btn.turbo._tex = [tex['btn-turbo'], tex['btn-turbo'], tex['btn-turbo2']];
  S.turboGlow = new PIXI.Sprite(tex.glow); S.turboGlow.anchor.set(0.5); S.turboGlow.blendMode = 'add'; S.turboGlow.visible = false; S.hud.addChildAt(S.turboGlow, 0);
  S.words = { balance: new PIXI.Sprite(tex['w-balance']), win: new PIXI.Sprite(tex['w-win']), bet: new PIXI.Sprite(tex['w-bet']) };
  S.betLabel = SOCIAL ? wordTex('PLAY', 80) : tex['w-bet'];
  S.anteLabel = wordTex('HUBRIS BET ON', 80);   // 79-fresh-review-v9 #8: the base BET readout says the mode is on, steady (no pulse)
  S.words.bet.texture = S.betLabel;
  for (const w of Object.values(S.words)) { w.anchor.set(0.5, 0); S.hud.addChild(w); }
  S.nums = { balance: new PIXI.Container(), win: new PIXI.Container(), bet: new PIXI.Container() };
  for (const n of Object.values(S.nums)) S.hud.addChild(n);
  S.caption = new PIXI.Container(); S.hud.addChild(S.caption);
  S.overlay = new PIXI.Container(); app.stage.addChild(S.overlay);
  soundChanged(audio.soundOn); drawTurbo();
}
function wordTex(word, h) {
  return carvedTexture(PIXI, socialText(word), Math.max(48, Math.round(h)), 'gold');
}
// The changing captions and the bonus rule share one ivory page. Bake after
// font loading, including the session's currency, before the first spin.
const captionGlyphs = new Map(), glyphH = PHONE ? 32 : 48;
const glyphPad = glyphH * 10 / 128; // lettering.js adds 10 design units per canvas
function captionGlyph(texture) {
  // The single-letter canvas width was rounded up to the next whole pixel.
  return { texture, advance: texture.width - glyphPad - 0.5 };
}
function buildCaptionPage() {
  const alphabet = new Set('ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789:.,-+=()$×' + money(0).toUpperCase());
  const entries = [];
  let x = 1, y = 1;
  for (const ch of alphabet) {
    if (/\s/.test(ch)) continue;
    const c = cutLetter(ch, glyphH, 'ivory');
    if (x + c.width + 1 > 512) { x = 1; y += glyphH + 2; }
    entries.push({ ch, c, frame: new PIXI.Rectangle(x, y, c.width, glyphH) });
    x += c.width + 2;
  }
  const page = canvasTex(512, y + glyphH + 1, g => {
    for (const { c, frame } of entries) g.drawImage(c, frame.x, frame.y);
  });
  for (const { ch, frame } of entries) captionGlyphs.set(ch, captionGlyph(new PIXI.Texture({ source: page.source, frame })));
  captionGlyphs.set(' ', { advance: glyphH * 36 / 128 });
}
function getCaptionGlyph(ch) {
  if (!captionGlyphs.has(ch)) {
    // A currency or punctuation mark not present at boot is cut only once.
    captionGlyphs.set(ch, captionGlyph(carvedTexture(PIXI, ch, glyphH, 'ivory')));
  }
  return captionGlyphs.get(ch);
}
// Balance multi-line captions by word and reuse the HUD's letter sprites.
function captionLines(str, size, width, height) {
  const words = socialText(str).trim().split(/\s+/);
  const n = Math.max(1, Math.min(Math.floor(height / size), Math.ceil(str.length * size * 0.75 / width)));
  const lines = [];
  for (let i = 0; i < n && words.length; i++) {
    const target = words.join(' ').length / (n - i);
    let row = words.shift();
    while (words.length && (i === n - 1 || row.length + (words[0].length + 1) / 2 <= target)) row += ' ' + words.shift();
    lines.push(row);
  }
  return { lines, lineH: Math.min(size * 1.13, height / lines.length) };
}
// The smallest drawn letter height of a caption in this box (glyph px; capitals are about 0.65 of it).
function captionGlyphPx(str, size, width, height) {
  if (!captionGlyphs.size) buildCaptionPage();
  const { lines, lineH } = captionLines(str, size, width, height);
  return Math.min(...lines.map(row => glyphH * Math.min(width / Array.from(row.toUpperCase(), getCaptionGlyph).reduce((w, g) => w + g.advance, glyphPad), lineH * 0.94 / glyphH)));
}
function inscription(str, size, width, height, block = new PIXI.Container()) {
  if (!captionGlyphs.size) buildCaptionPage();
  const { lines, lineH } = captionLines(str, size, width, height);
  let used = 0;
  lines.forEach((row, i) => {
    const glyphs = Array.from(row.toUpperCase(), getCaptionGlyph);
    const span = glyphs.reduce((w, g) => w + g.advance, glyphPad);
    const scale = Math.min(width / span, lineH * 0.94 / glyphH);
    const y = (i + 0.5 - lines.length / 2) * lineH - glyphH * scale / 2;
    let x = -span * scale / 2;
    for (const { texture, advance } of glyphs) {
      if (texture) {
        const s = block.children[used++] || block.addChild(new PIXI.Sprite(texture));
        s.texture = texture; s.visible = true; s.scale.set(scale); s.position.set(x, y);
      }
      x += advance * scale;
    }
  });
  for (; used < block.children.length; used++) block.children[used].visible = false;
  return block;
}
function soundChanged(on) { G.sound = on; if (S.btn) S.btn.sound.texture = tex[on ? 'btn-sound' : 'btn-muted']; T('soundUi', on); }   // audio.js already switched (not 'sound': that would switch it again)
function drawTurbo() {
  const b = S.btn.turbo, l = lvl(); b.texture = b._tex[l];
  S.turboGlow.visible = !!l; S.turboGlow.alpha = l === 2 ? 1 : 0.7; S.turboGlow.tint = l === 2 ? 0xffc070 : 0xffffff; b.tint = l ? 0xfff0c0 : 0x9a9286;   // normal: the bolt stone sits unlit (dim), so all three speeds read apart
}
const STATE = { balance: 0, win: 0, bet: 0, levels: [], betIdx: 0, modes: {} };
function setNum(key, units, height, rolling) {   // rewrites the carved digits in place (balance at the currency's own decimals)
  const c = S.nums[key], h = height || c._h || 30; c._h = h;
  const n = numberSprite(key === 'balance' ? balanceMoney(units) : money(units, rolling), h, c.children[0]); if (!n.parent) c.addChild(n);
  const k = c._maxW && n._w > c._maxW ? c._maxW / n._w : 1; n.scale.set(k); c._w = n._w * k;   // only a number wider than its room shrinks
}
function refreshHud() {
  const h = S.hudNumH || 30, ante = spinMode() === 'ANTE';
  const word = S.words.bet, target = ante ? S.anteLabel : S.betLabel;
  if (word.texture !== target) {
    word.texture = target;
    S.btn.buy.tint = ante ? 0xffaa65 : 0xffffff;
    S.nums.bet.tint = ante ? 0xffc890 : 0xffffff;   // the amount warms with the label (scene.js tints the label and lights the halo)
  }
  // Centre the longer mode name in the label line on both toggle and resize.
  if (S.betWordH) {
    word.scale.set(Math.min(S.betWordH / target.height, S.betWordW / target.width));
    word.y = S.betWordY + (S.betWordH - word.height) / 2;
  }
  S.words.balance.visible = S.nums.balance.visible = !G.hideBalance;   // replay: no balance
  setNum('balance', STATE.balance, h); setNum('win', STATE.win, h * 1.15);
  setNum('bet', ante ? Math.round(STATE.bet * modeCost('ANTE')) : STATE.bet, h);
}
function showWin(units, rolling) { STATE.win = units; setNum('win', units, (S.hudNumH || 30) * 1.15, rolling); }
function countTo(units, ms = 380) {   // the running WIN counts up, tumble by tumble
  const from = STATE.win, o = { v: 0 }; if (units === from) return Promise.resolve();
  audio.cue('tick', 0.4);
  return tween(o, { v: 1 }, ms, E.out, e => showWin(Math.round(from + (units - from) * e), true)).then(() => showWin(units));
}
// Engine popout (400x225): the caption box is a short strip above the keys. A long caption shrank to ~5 px there
// (80-fresh-review #8), so it shows the longest form of the line that still draws capitals of 9 px or more: the whole line,
// the part before the colon ("SUN x5", "TUMBLE", "5 CONNECTED"), the part before a comma, or a short stand-in. Else nothing.
const CAP_SHORT = { 'HE SURVIVES THE SUN AND THE SEA': 'HE SURVIVES', 'FINISHING YOUR LAST ROUND': 'LAST ROUND', 'NOT ENOUGH BALANCE': 'LOW BALANCE' };
function shortCaption(str, size, r) {
  if (!str) return str;
  const head = str.split(':')[0].trim(), x = str.match(/(x\d+)$/), tries = [str, head, head.split(',')[0].trim(), CAP_SHORT[str],
    /^EVERY SUN LEAVES A FIRE SCAR/.test(str) && 'FIRE SCARS', /SUNS?\b/.test(head) && x && 'SUNS ' + x[1], /^ROUND WIN /.test(str) && str.slice(10)];
  return tries.find(t => t && captionGlyphPx(t, size, r.w, r.h) >= 14) || '';   // 14 px glyph = 9 px capitals
}
function caption(str) {
  str = socialText(str); const s = S.caption;
  if (!s || !S.liveCaption) return;
  const message = (S.capShort ? shortCaption(str, S.captionSize, S.liveCaption) : str) || (!G.busy && !bonusState.active ? 'CONNECT 5 OR MORE TO WIN' : '');
  const foot = !str && message && S.idleRule;
  const r = RECTS.caption = foot || S.liveCaption, size = foot ? r.h : S.captionSize;
  s.alpha = foot ? 0.84 : 1;
  const key = [message, r.w, r.h, size].join('|'); s.text = str;
  if (s._key !== key) {
    s._key = key; s.visible = !!message;
    if (message) inscription(message, size, r.w, r.h, s);
  }
  s.position.set(r.x + r.w / 2, r.y + r.h / 2); T('caption', str);
}
// price per mode as a multiple of the bet: the RGS's betModes when it sends a cost, else the math's prices (rules.json; Stake Engine's authenticate does not send them), never a silent 1x for a paid mode
const modeCost = m => { const r = STATE.modes[m] || {}; return +r.cost || +r.costMultiplier || (STATE.prices && +STATE.prices[m]) || 1; };
// The menu uses boot-time digits and DOM lettering. Open it in this input
// event so another panel cannot claim focus while the bonus paintings load.
async function openBuyLate() {
  if (G.noBuy || Auto.running || G.busy || G.waitArt || buyOpen() || rulesOpen() || settingsOpen() || autoOpen()) return;
  openBuy();
}
function stepBet(d) { if (G.busy || Auto.running) return; STATE.betIdx = Math.max(0, Math.min(STATE.levels.length - 1, STATE.betIdx + d)); STATE.bet = STATE.levels[STATE.betIdx]; refreshHud(); T('bet', STATE.bet); }
function setBusy(b) { G.busy = b; if (!S.caption.text) caption(''); const lock = b || Auto.running; for (const k of ['buy', 'menu', 'info', 'minus', 'plus']) S.btn[k].alpha = lock ? 0.45 : 1; }
function lockForAuto() { setBusy(G.busy); }

// ---------- the context the other modules use ----------
const X = {};
function initModules() {
  Object.assign(X, { rulesExtra, REPLAY, autoDisabled: () => Auto.disabled, PHONE, lockForAuto, SOCIAL, socialText, socialize, wordTex, PIXI, app, S, tex, rigData, RigbySkeleton, tween, wait, E, G, T, hold, skipNow, numberSprite, money, label, canvasTex, STATIC, R, H, CELL, TILE, STATE, RECTS, onLayout,
    refreshHud, modeCost, playRound, spinMode, setAnte, stepBet, anteOn: () => !!STATE.ante, relayout: () => layout(), FR: () => FR, pace: () => pace(), audio, setSpeed, speed: () => lvl(), soundChanged, get META() { return META; } });
  Object.assign(X, { inscription, safeScreen, refitLayers, mascot, faces: () => faces() });
  initKit(X, BMETA); initBuy(X); initWinTier(X);
}

// ---------- layout (laptop 16:9 and phone portrait) ----------
function place(s, x, y, w) { setSize(s, w); s.x = x; s.y = y; }
// the background for the screen's orientation; the other one loads late, so until it is in the loaded one covers the screen
// (cropped) and swaps in the moment it arrives
function placeBg() {
  const W = app.screen.width, Hh = app.screen.height, want = bgKey(isPortrait(W, Hh));
  if (tex[want]) S.bg.texture = tex[want];
  else loadTex(want, uiUrl(want)).then(() => { if (bgKey(isPortrait(app.screen.width, app.screen.height)) === want) placeBg(); }, () => {});
  const t = S.bg.texture, bs = Math.max(W / t.width, Hh / t.height); S.bg.scale.set(bs); S.bg.x = (W - t.width * bs) / 2; S.bg.y = (Hh - t.height * bs) / 2;
}
// A card owns its content reflow. Its event-catching veil always reaches all
// four edges, including when a resize happens during the opening fade.
function refitLayers(W, Hh) {
  for (const c of S.overlay.children) {
    if (!c._W || c.destroyed) continue;
    if (c._refit) c._refit(W, Hh);
    else {
      const k = Math.min(W / c._W, Hh / c._H);
      c.scale.set(k); c.position.set((W - c._W * k) / 2, (Hh - c._H * k) / 2);
    }
    const v = c._veil, k = c.scale.x;
    if (v && !v.destroyed) v.clear().rect(-c.x / k, -c.y / k, W / k, Hh / k).fill({ color: 0x050403, alpha: v._fill ?? 0.78 });
  }
}
const SEA_SHOW = 1830;   // Last frame row occupied by the Sea's face. The lower foam is decorative.
// Native coordinates throughout. The square well stays on the viewport's centre
// line. Only the rails, faces and surrounding controls adapt to the free space.
function safeScreen(W, H) {
  const css = getComputedStyle(document.documentElement);
  const read = edge => parseFloat(css.getPropertyValue('--safe-' + edge)) || 0;
  const x = Math.max(read('left'), read('right')) + 6, t = read('top') + 5, b = read('bottom') + 5;
  return { x, y: t, w: W - x * 2, h: H - t - b, right: W - x, bottom: H - b };
}
function phoneBoard(r, portrait) {
  const { w, h } = r;
  if (!portrait) {
    const cs = w < 440 ? 0.14 : 0.42, crest = w < 440 ? 0.20 : REPLAY ? 0.22 : 0.28;
    const well = Math.min(h / (1 + 0.96 * crest), Math.max(140, (w - (w < 440 ? 196 : 300)) * 600 / frameGeometry(cs, crest).w));
    return { cs, crest, well };
  }
  const head = Math.max(44, Math.min(72, h * 0.069)), cap = Math.max(25, Math.min(38, h * 0.04));
  const hud = Math.max(44, Math.min(57, h * 0.062));
  const controls = Math.max(58, Math.min(116, h * 0.108)), cs = 0.10;
  const outer = Math.max(head + cap + 4, controls + hud + 4);
  const room = Math.max(h * 0.42, h - outer * 2);
  const well = Math.min((w + 4) * 600 / frameGeometry(cs, 1).w, Math.max(room / 1.345, Math.min(313, room / 1.24)));
  const crest = Math.max(0.18, Math.min(0.90, (room / well - 1) / 0.96));
  return { cs, crest, well, head, cap, hud, controls };
}
function readout(key, cx, y, width, labelH) {
  const w = S.words[key], n = S.nums[key];
  if (key === 'bet') { S.betWordW = width; S.betWordH = labelH; S.betWordY = y; }
  w.scale.set(Math.min(labelH / w.texture.height, width / w.texture.width));
  w.position.set(cx, y + (labelH - w.height) / 2);
  n.position.set(cx, y + labelH + 2); n._maxW = width;
}
function phoneHud(p, r, board, plant, asp) {
  const { x, y, w, h, right, bottom } = r, bt = S.btn, mid = x + w / 2;
  const headerY = y + p.head / 2, sh = Math.min(42, p.head * 0.91);
  place(bt.menu, x + 22, headerY, sh); place(bt.info, x + 66, headerY, sh); place(bt.sound, right - 22, headerY, sh);
  placePlatePhone(x + 90, y + 1, w - 136, p.head - 2, false);
  const gap = Math.max(1, (board.y - y - p.head - p.cap) / 2);
  RECTS.caption = { x: x + 2, y: y + p.head + gap, w: w - 4, h: p.cap };
  S.captionSize = Math.min(p.cap / 2, w * 0.042);
  const hy = bottom - p.hud, dockY = board.y + board.h, dockH = hy - dockY;
  const cy = dockY + dockH / 2, spin = Math.min(w * 0.27, dockH - 4, 116);
  const side = (w - spin) / 2, key = Math.min(56, Math.max(41, (side - 10) * 0.43)), buy = Math.min(dockH - 4, side * 0.47);
  const buyX = mid - spin / 2 - 5 - buy / 2;
  place(bt.spin, mid, cy, spin);
  place(bt.buy, buyX, cy, buy);
  S.buySpot = { x: buyX, y: cy, w: buy, h: dockH - 5 };
  place(bt.turbo, mid + spin / 2 + side * 0.26, cy, key);
  place(bt.auto, right - side * 0.26, cy, key);
  const mascotW = buyX - buy / 2 - x - 4;
  if (S.mascot) plant(x + mascotW / 2, hy - 2, Math.min(dockH - 4, mascotW / asp));
  // A permanent 44px lane on each side of BET keeps the +/- hit areas
  // disjoint even at 320px. Only very long currency strings shrink to fit.
  const valueW = Math.max(50, (w - 88) * 0.27), col = (w - 88 - valueW) / 2;
  S.hudNumH = Math.min(p.hud * 0.46, w * 0.060);
  const labelH = S.hudNumH * 0.72, vy = hy + (p.hud - labelH - 2 - S.hudNumH * 1.15) / 2;
  readout('balance', x + col * 0.5, vy, col - 5, labelH);
  readout('win', x + col * 1.5, vy, col - 5, labelH);
  readout('bet', right - 44 - valueW / 2, vy, valueW - 1, labelH);
  place(bt.minus, x + col * 2 + 22, hy + p.hud / 2, 39); place(bt.plus, right - 22, hy + p.hud / 2, 39);
}
function landscapeHud(r, board, plant, asp, compact) {
  const bt = S.btn, { x, y, w, h, right, bottom } = r, leftW = board.x - x - 3;
  const rightX = board.x + board.w + 3, rightW = right - rightX, leftX = x + leftW / 2;
  if (leftW < 136 || rightW < 144 || h < 262) {
    // Popout S: two 44px columns per side. Keep the full bet line clear
    // of the steppers; the keys sit in the middle of the right side.
    const step = Math.max(44, Math.min(52, rightW / 2)), dock = right - Math.max(step, rightW / 2);
    const row = 40, foot = bottom - (REPLAY ? row : row * 2) - 4;
    const utility = compact ? 28 : 40, speed = compact ? 30 : 39, adjust = compact ? 28 : 38;
    place(bt.menu, x + 22, y + 22, utility); place(bt.info, x + 22, y + 66, utility);
    place(bt.sound, leftX + 22, y + 22, utility);
    const plateBottom = compact ? placePlatePhone(x + 44, y + 45, leftW - 44, 53, true)
      : placePlateLaptop(x + 44, y + 46, leftW - 44, 36);
    if (S.mascot) plant(leftX, foot, Math.min(foot - Math.max(y + 88, plateBottom) - 3, (leftW - 6) / asp));
    const valueX = compact ? leftX + 22 : leftX, valueW = leftW - (compact ? 46 : 8), labelH = compact ? 12 : 13;
    S.hudNumH = compact ? 16 : 18;
    readout('balance', valueX, bottom - row * 2, valueW, labelH);
    readout('win', valueX, bottom - row, valueW, labelH);
    const cap = Math.min(34, h * 0.15), start = y + cap + 2;
    // The popout's caption keeps a 4 px gap from the board and shows short lines at a readable size (see shortCaption).
    const capX = compact ? rightX + 4 : rightX;
    RECTS.caption = { x: capX, y, w: right - capX, h: cap }; S.captionSize = compact ? Math.min(15, cap / 2.2) : Math.min(10, cap / 3); S.capShort = compact;
    const lx = dock - step / 2, rx = dock + step / 2;
    const keysY = start + Math.min(22, 69 - step / 2 - 22); // keep the full tap clear of the larger Spin slab
    place(bt.turbo, lx, keysY, speed); place(bt.auto, rx, keysY, speed);
    place(bt.buy, lx, start + 69, compact ? 35 : 39); place(bt.spin, rx, start + 69, step);
    S.buySpot = { x: lx, y: bt.buy.y, w: step - 2, h: 41 };
    place(bt.minus, lx, bottom - 22, adjust); place(bt.plus, rx, bottom - 22, adjust);
    readout('bet', dock, bottom - row - (REPLAY ? 0 : 44), step * 2 - 3, compact ? 12 : 14);
    return;
  }
  const top = y + 23, key = 41;
  place(bt.menu, leftX - 46, top, key); place(bt.info, leftX, top, key); place(bt.sound, leftX + 46, top, key);
  const plateBottom = placePlateLaptop(x + 3, y + 48, leftW - 6, h * 0.19);
  const row = Math.max(40, Math.min(52, h * 0.123)), labelH = row * 0.34;
  S.hudNumH = row * 0.46;
  readout('balance', leftX, bottom - row * 2, leftW - 8, labelH);
  readout('win', leftX, bottom - row, leftW - 8, labelH);
  const foot = bottom - row * 2 - 4;
  if (S.mascot) plant(leftX, foot, Math.min(foot - plateBottom - 4, (leftW - 6) / asp));
  const cap = h * 0.155, dock = rightX + rightW / 2;
  RECTS.caption = { x: rightX, y, w: rightW, h: cap }; S.captionSize = Math.min(14, cap / 4);
  const dockY = y + cap + 3, dockH = h - cap - row - 12, radius = Math.min((rightW - 8) / 2, dockH * 0.20);
  place(bt.turbo, dock - 23, dockY + 23, 42); place(bt.auto, dock + 23, dockY + 23, 42);
  place(bt.buy, dock, dockY + dockH * 0.40, Math.min(63, dockH * 0.265));
  S.buySpot = { x: dock, y: bt.buy.y, w: Math.min(85, rightW - 6), h: dockH * 0.27 };
  place(bt.spin, dock, dockY + dockH - radius, radius * 2);
  const betY = bottom - Math.max(44, row);
  place(bt.minus, rightX + 22, betY + 22, 40); place(bt.plus, right - 22, betY + 22, 40);
  readout('bet', rightX + rightW / 2, betY, rightW - 90, labelH);
}
function layout() {
  const W = app.screen.width, Hh = app.screen.height, portrait = isPortrait(W, Hh);
  S.lastWH = W + 'x' + Hh;
  placeBg();
  const mobile = portrait || Hh <= 520 || W <= 900, safe = safeScreen(W, Hh);
  // Only Engine's smallest preset has this fit. Preserve smaller custom embeds.
  const popoutS = Math.abs(W - 400) <= 4 && Math.abs(Hh - 225) <= 4;
  // Match #hb-replay in stake.js. Reserve the strip above the controls,
  // and equal room on both sides of the well's vertical centre.
  const banner = !REPLAY ? 0 : Hh <= 300 ? 34 : mobile ? 40 : 56;
  const hud = { ...safe, y: safe.y + banner, h: safe.h - banner };
  const boardH = safe.h - 2 * banner;
  const ph = mobile ? phoneBoard({ ...safe, h: boardH }, portrait) : null;
  buildFrame(ph ? ph.cs : 0.72, ph ? ph.crest : REPLAY ? 0.38 : 0.46);
  S.wellBox.position.set(FR.wellX, FR.wellY);
  const m = Math.round(Math.min(W, Hh) * 0.02), Bt = S.btn, k = FR.k;
  const seaTop = FR.wellY + 600 + (META.seaAt[1] - META.frameWell[3]) * k;
  const showH = FR.wellY + 600 + (SEA_SHOW - META.frameWell[3]) * k;
  const sb = ph ? ph.well / 600 : Math.min((REPLAY ? boardH : Hh - m * 0.8) / (600 + 2 * FR.top), (W * 0.535) / FR.w);
  const bx = W / 2 - (FR.left + 300) * sb, by = safe.y + safe.h / 2 - (FR.top + 300) * sb;
  S.board.scale.set(sb); S.board.position.set(bx, by); S.boardAt = { x: bx, y: by, phone: mobile };
  const boardR = { x: bx, y: by, w: FR.w * sb, h: FR.h * sb };
  const well = { x: bx + FR.wellX * sb, y: by + FR.wellY * sb, w: 600 * sb, h: 600 * sb };
  const stone = { x: bx, y: by + FR.stoneTop * sb, w: FR.w * sb, h: (FR.stoneBottom - FR.stoneTop) * sb };
  const sunX = FR.left + FR.faceX(META.sunAt[0]), seaX = FR.left + FR.faceX(META.seaAt[0]);
  const sunR = { x: bx + sunX * sb, y: by, w: META.sun[0] * k * sb, h: Math.min(META.sun[1], META.frameWell[1]) * k * sb };
  const seaR = { x: bx + seaX * sb, y: by + seaTop * sb, w: META.sea[0] * k * sb, h: (showH - seaTop) * sb };
  Object.assign(RECTS, { well, stone, sun: sunR, sea: seaR });
  const asp = S.mascot ? S.mascotBounds.w / S.mascotBounds.h : 1;
  const plant = (footX, footY, mh) => {
    const ms = mh / S.mascotBounds.h; S.mascot.scale.set(ms);
    S.mascot.x = footX - (S.mascotBounds.x + S.mascotBounds.w / 2) * ms; S.mascot.y = footY - (S.mascotBounds.y + S.mascotBounds.h) * ms;
    RECTS.mascot = { x: footX - S.mascotBounds.w * ms / 2, y: footY - mh, w: S.mascotBounds.w * ms, h: mh };
  };
  const moneyW = (units, h, bal) => { const n = numberSprite(bal ? balanceMoney(units) : money(units), h), w = n._w; n.destroy({ children: true }); return w; };
  const maxBet = Math.max(1000 * API, ...(STATE.levels.length ? [STATE.levels[STATE.levels.length - 1]] : []));
  S.hudStacked = S.betStepped = S.capShort = false;
  if (!mobile) {
    // bottom bar: BALANCE and WIN left of the sea face, BET -/+ and SPIN right of it (turbo and BONUS BUY beside SPIN); settings /
    // info / sound top right; what is happening (the caption) between the logo plate and Icarus;
    // logo plate and Icarus on the left
    const zl = { x: 0, w: bx }, zr = { x: bx + boardR.w, w: W - bx - boardR.w };
    const small = Math.round(Math.min(Hh * 0.068, zr.w * 0.16)), sp = Math.round(Math.min(Hh * 0.2, zr.w * (zr.w < 270 ? 0.30 : 0.38)));
    const sx = W - m - sp / 2, sy = Hh - m - sp / 2;
    place(Bt.spin, sx, sy, sp);
    const tb = small * 0.95; place(Bt.turbo, sx - sp / 2 - tb * 0.62, sy - sp * 0.16, tb);
    // BONUS BUY: the Carved Slab square with the Hooligans H above SPIN; S.buySpot is the wider spot the SPINS LEFT plaque takes in the bonus
    const buyW = Math.min(sp * 1.05, zr.w * 0.42), buyH = buyW * 216 / 590, sq = Math.round(sp * 0.56), buyY = sy - sp / 2 - m * 0.8 - sq / 2;
    place(Bt.buy, sx, buyY, sq); S.buySpot = { x: sx, y: buyY, w: buyW, h: buyH, tall: sq };   // tall: the key's own height, the bonus count fills it (bonus.js)
    const ty = (REPLAY ? hud.y : m) + small / 2;
    place(Bt.sound, W - m - small / 2, ty, small); place(Bt.info, W - m - small * 1.7, ty, small); place(Bt.menu, W - m - small * 2.9, ty, small);
    // HUD numbers keep one readable size (mock 55 fix 3: BTC and long amounts shrank to small text). Widths are measured on
    // realistic amounts in the session's currency (balance at its decimals, at least 9,999.99); when BALANCE and WIN do not
    // fit side by side under Icarus they stack in two rows, each with the whole zone; a number wider than its room still
    // fits by scaling only that number (setNum, _maxW)
    const hn = Math.round(Hh * 0.046), pm = small * 0.66, gapX = m;
    const balW = h => moneyW(Math.max(STATE.balance, 9999.99 * API), h, true), winW = h => moneyW(Math.max(STATE.balance, 9999.99 * API), h, true);
    const betRoom = sx - sp / 2 - gapX - (zr.x + gapX);
    S.hudNumH = hn;
    const wordH = hn * 0.78, rowH = wordH + 4 + hn * 1.15, rowTop = Hh - m - rowH;
    S.betWordH = wordH; S.betWordY = rowTop;
    for (const w of [S.words.balance, S.words.win]) w.scale.set(wordH / w.texture.height);
    const zoneW = zl.w - m * 3, stacked = balW(hn) + winW(hn * 1.15) + gapX * 2 > zoneW;
    S.hudStacked = stacked;
    let lx, wx, balTop = rowTop;
    if (!stacked) {
      const bw1 = balW(hn), bw2 = winW(hn * 1.15);
      lx = m * 1.5 + bw1 / 2; wx = Math.min(zl.w - m * 1.5 - bw2 / 2, lx + bw1 / 2 + gapX * 2 + bw2 / 2 + (zoneW - bw1 - bw2 - gapX * 2) * 0.5);
      S.nums.balance._maxW = zoneW / 2; S.nums.win._maxW = zoneW / 2;
    } else { lx = wx = m * 1.5 + zoneW / 2; balTop = rowTop - rowH - m * 0.3; S.nums.balance._maxW = zoneW; S.nums.win._maxW = zoneW; }
    S.words.balance.position.set(lx, balTop); S.nums.balance.position.set(lx, balTop + wordH + 4);
    S.words.win.position.set(wx, rowTop); S.nums.win.position.set(wx, rowTop + wordH + 4);
    // BET: - and + flank the number; when a long amount (BTC) would not fit between them they move up beside the BET word
    // and the number gets the whole room
    const betCx = zr.x + gapX + betRoom / 2, betFull = moneyW(maxBet, hn), betFits = betFull <= betRoom - pm * 2 - gapX * 1.2;
    const betMax = Math.max(40, betFits ? betRoom - pm * 2 - gapX * 1.2 : betRoom - gapX * 0.4), betW = Math.min(betMax, betFull);
    S.nums.bet._maxW = betMax; S.betStepped = !betFits;
    S.words.bet.position.set(betCx, rowTop); S.nums.bet.position.set(betCx, rowTop + wordH + 4);
    const pmY = betFits ? rowTop + wordH + 4 + hn / 2 : rowTop + wordH / 2 - 2, pmHalf = betFits ? betW / 2 : wordH * 1.35 + gapX * 0.6;
    place(Bt.minus, betCx - pmHalf - gapX * 0.35 - pm / 2, pmY, pm); place(Bt.plus, betCx + pmHalf + gapX * 0.35 + pm / 2, pmY, pm);
    S.betWordW = betFits ? betRoom : Bt.plus.x - Bt.minus.x - Math.max(44, pm) - 4;
    if (Bt.turbo.x - tb / 2 < Bt.plus.x + pm / 2 + m * 0.3) Bt.turbo.y = Math.min(Bt.turbo.y, pmY - pm / 2 - m * 0.5 - tb / 2);
    place(Bt.auto, Bt.turbo.x, Bt.turbo.y - tb * 1.18, tb);   // autoplay stacked over the speed button, left of SPIN
    const plateBottom = placePlateLaptop(m * 3, REPLAY ? hud.y : m * 1.5, bx - m * 6, Hh * 0.3);
    if (S.mascot) { const zw2 = bx - m * 2, footY = balTop - m * 0.6, mh = Math.min(Math.min(Hh * 0.78, zw2 * 0.98 / asp) * 0.79, footY - plateBottom - m * 1.5); plant(m + zw2 / 2, footY, mh); }
    // the caption sits next to the board, on its left between the logo plate and Icarus (mock review 52 fix 5: it was alone in
    // the sky, 500 px from the board); when that gap is too short it goes right of the board
    let capX0 = m * 1.2, capX1 = bx - m * 0.6, capTop = plateBottom + m * 0.8, capBot = (RECTS.mascot ? RECTS.mascot.y : rowTop) - m * 0.6;
    const fsL = Math.round(Math.max(11, Math.min(Hh * 0.028, (capX1 - capX0) * 0.075)));
    if (capBot - capTop < fsL * 3.4) { capX0 = zr.x + m; capX1 = W - m; capTop = ty + small / 2 + m; capBot = Bt.buy.y - sq / 2 - m; }
    const cw = Math.max(40, capX1 - capX0), fs = Math.round(Math.max(11, Math.min(Hh * 0.028, cw * 0.075)));
    const capH = Math.min(capBot - capTop, fs * 5.2), capY = capTop + (capBot - capTop) * 0.5;
    S.captionSize = fs; RECTS.caption = { x: capX0, y: capY - capH / 2, w: cw, h: capH };
    S.bar.visible = true; S.bar.width = W; S.bar.height = (rowTop - balTop) + rowH + m * 3.5; S.bar.y = Hh - S.bar.height;
  } else {
    if (portrait) phoneHud(ph, hud, boardR, plant, asp);
    else landscapeHud(hud, boardR, plant, asp, popoutS);
    S.bar.visible = true; S.bar.width = W; S.bar.height = portrait ? Hh - boardR.y - boardR.h + 20 : Hh * 0.4; S.bar.y = Hh - S.bar.height;
  }
  S.turboGlow.position.set(Bt.turbo.x, Bt.turbo.y); S.turboGlow.width = S.turboGlow.height = Bt.turbo.width * 1.9;
  S.liveCaption = RECTS.caption;
  const railEnd = boardR.y + boardR.h, free = safe.bottom - railEnd;
  const ruleH = Math.min(Hh * 0.022, free - 1);
  S.idleRule = !mobile && ruleH >= 10 ? { x: well.x, y: railEnd + (free - ruleH) / 2, w: well.w, h: ruleH } : null;
  if (popoutS && free >= 11) S.idleRule = { x: boardR.x, y: railEnd + 1, w: boardR.w, h: 12 };
  refreshHud(); caption(S.caption.text || '');
  RECTS.hits = {};
  for (const [key, btn] of Object.entries(Bt)) {
    const w = Math.max(44, btn.width), h = Math.max(44, btn.height);
    btn.hitArea = new PIXI.Rectangle(-w / (2 * btn._sc), -h / (2 * btn._sc), w / btn._sc, h / btn._sc);
    RECTS.hits[key] = { x: btn.x - w / 2, y: btn.y - h / 2, w, h };
    const b = btn.getBounds(); RECTS[key] = { x: b.x, y: b.y, w: b.width, h: b.height };
  }
  for (const key of ['balance', 'win', 'bet']) {   // HUD groups use their widest possible amount
    const wd = S.words[key].getBounds(), h0 = key === 'win' ? S.hudNumH * 1.15 : S.hudNumH;
    let nw = key === 'bet' ? moneyW(maxBet, h0) : moneyW(Math.max(STATE.balance, 9999.99 * API), h0, true); if (S.nums[key]._maxW) nw = Math.min(nw, S.nums[key]._maxW);
    RECTS[key] = { x: Math.min(wd.x, S.nums[key].x - nw / 2), y: wd.y, w: Math.max(wd.width, nw), h: (S.nums[key].y + (key === 'win' ? S.hudNumH * 1.15 : S.hudNumH)) - wd.y };
    if (key === 'bet') { delete RECTS.betWord; if (S.betStepped) {   // - and + beside the word: the word and the number are two pieces
      RECTS.betWord = { x: wd.x, y: wd.y, w: wd.width, h: wd.height }; RECTS.bet = { x: S.nums.bet.x - nw / 2, y: S.nums.bet.y, w: nw, h: h0 }; } }
  }
  RECTS.portrait = portrait; RECTS.cell = CELL * sb;
  for (const f of onLayout) f({ W, Hh, portrait });
  refitLayers(W, Hh);
  if (S.loader) { showLoader(false); showLoader(true); }
  if (autoOpen()) { closeAuto(); openAuto(); }
  T('layout', { W, Hh, portrait, cell: Math.round(CELL * sb) });
}

// ---------- the Icarus flight (the flight rig, Rigby2D) ----------
function faces() {   // centres in well units, in register with the resized frame
  const M = META, k = FR.k;
  return { sun: { x: FR.faceX(M.sunAt[0] + M.sun[0] / 2), y: (M.sun[1] * 0.45 - M.frameWell[1]) * k },
    sea: { x: FR.faceX(M.seaAt[0] + M.sea[0] / 2), y: 600 + (M.seaAt[1] + M.sea[1] * 0.36 - M.frameWell[3]) * k } };
}
const flyerPool = [];
// One Icarus (79-fresh-review-v9 #6): while a flyer is out, the mascot on the left is the one who flew. He fades from his spot with
// a few feathers as the flyer takes off and fades back in after the last one has landed. Alpha only: his feet never move, no cut.
const AWAY = { out: 0, back: 0, fx: null, on: false };
function mascotAway(d) {
  AWAY.out = Math.max(0, AWAY.out + d);
  if (!AWAY.on) { AWAY.on = true; app.ticker.add(t => {
    const L = S.mascotLayer; if (!L) return; const dt = Math.min(100, t.deltaMS);
    if (AWAY.out && !G.busy) AWAY.out = 0;   // never left hidden by a round that ended early
    if (!AWAY.out && AWAY.back > 0) { AWAY.back -= dt; return; }   // a short beat after the landing before he is back
    const to = AWAY.out ? 0 : 1; if (L.alpha !== to) L.alpha = to ? Math.min(1, L.alpha + dt / (320 * pace())) : Math.max(0, L.alpha - dt / (200 * pace()));
  }); }
  if (d > 0 && AWAY.out === 1 && S.mascotLayer && S.mascotLayer.alpha > 0.5 && RECTS.mascot && !G.skip) {
    if (!AWAY.fx || AWAY.fx.destroyed) { AWAY.fx = new PIXI.Container(); app.stage.addChildAt(AWAY.fx, app.stage.getChildIndex(S.mascotLayer) + 1); }
    const r = RECTS.mascot; burst(AWAY.fx, r.x + r.w / 2, r.y + r.h * 0.4, { key: 'feather', n: 8, speed: r.h * 0.9, life: 900, size: r.h / 520, grav: r.h * 0.5, angle: -Math.PI / 2, spread: 2.2 });
  }
  if (!AWAY.out) AWAY.back = 260;
}
function makeFlyer() {
  const box = new PIXI.Container(); let sk = null; mascotAway(1);
  if (rigData.flight) try {
    sk = flyerPool.pop() || new RigbySkeleton(rigData.flight, { animation: 'takeoff', loop: false });
    sk.autoUpdate = false; sk.rotation = 0; sk.alpha = 1; sk.timeScale = 1; sk.play('takeoff', false, 0); sk.update(0); sk.autoUpdate = true;
    const b = { x: -410, y: -848, width: 820, height: 811 }, k = TILE * 1.05 / b.width; sk.scale.set(k);
    sk.position.set(-(b.x + b.width / 2) * k, -(b.y + b.height / 2) * k); box.addChild(sk); box._ox = (b.x + b.width / 2) * k; box._k = k;   // never _cx: PixiJS v8 keeps cos(rotation) there
  } catch (e) { sk = null; T('fallback', { from: 'rig flight', to: 'still', why: String(e.message || e) }); }
  if (!sk) box.addChild(sprite('kstill-w-wild', TILE));
  S.fxTop.addChild(box); window.__hubrisFlyer = box;
  box.face = d => { if (sk) { sk.scale.x = box._k * d; sk.x = -box._ox * d; } };
  box.tick = () => { if (sk && !sk.destroyed) sk.timeScale = 1 / pace(); }; app.ticker.add(box.tick);
  box.clip = (n, loop = false) => { if (sk) try { sk.play(n, loop, 0.06); } catch (e) {} };
  box.done = () => { if (box._gone) return; box._gone = true; mascotAway(-1); app.ticker.remove(box.tick); if (sk) { sk.autoUpdate = false; sk.removeFromParent(); flyerPool.push(sk); } box.destroy({ children: true }); };
  return box;
}
function arc(obj, a, b, bend, ms, ease) {
  const mx = (a.x + b.x) / 2 + bend, my = (a.y + b.y) / 2, o = { t: 0 };
  return tween(o, { t: 1 }, ms, ease, e => { const u = 1 - e; obj.x = u * u * a.x + 2 * u * e * mx + e * e * b.x; obj.y = u * u * a.y + 2 * u * e * my + e * e * b.y; });
}

// ---------- the steps of a spin (RECORD.md), one at a time ----------
async function stepDrop(st, sp) {
  caption('');   // free spins: the SPINS LEFT plaque carries the count (it was said twice)
  T('spinStart');
  const old = []; for (let c = 0; c < R; c++) for (let r = 0; r < H; r++) { if (B[c][r]) old.push(B[c][r]); B[c][r] = null; }
  pulseOff(); undim();
  await Promise.all(old.map(p => tween(p.root, { y: p.root.y + 720 }, 240, E.in).then(() => freePiece(p))));
  const all = [];
  // anticipation (polish bar s7 line 11): once 2 sun discs are down and columns are still to drop, each later column waits
  // under a gold light shaft and falls slower, while the riser builds (audio.reelStop); a third disc triggers Wax Flight
  let nd = 0, extra = 0, discLand = 0;
  for (let c = 0; c < R; c++) {
    const teased = nd >= 2, t0 = Math.max(c * 70 + extra, teased ? discLand : 0);   // the shaft lights once the 2nd disc has landed
    if (teased) extra = t0 + TEASE_MS - c * 70;
    const start = c * 70 + extra, fall = teased ? 520 : 330;
    if (teased) all.push(teaseShaft(c, t0, start + fall, start, fall));
    if (st.grid[c].includes(DISC) && nd === 1) discLand = start + (H - 1) * 22 + fall;
    for (let r = H - 1; r >= 0; r--) {
      const p = makePiece(st.grid[c][r], multAt(st.mults, c, r)); B[c][r] = p; p.root.position.set(cx(c), cy(r) - 700);
      all.push(wait(start + (H - 1 - r) * 22).then(() => fallTo(p, cy(r), fall)));
    }
    const col = c; wait(start + fall - 30).then(() => audio.reelStop(col, st.grid));   // the thud; sun discs ring and build the riser
    if (st.grid[c].includes(DISC)) nd++;
  }
  await Promise.all(all);
  resync(st.grid, st.mults, 'drop');
  T('land');
  await hold(sp.kind === 'free' ? 'bonus' : 'drop');
}

const TEASE_MS = 700;   // the extra wait per teased column (pace() halves it in turbo, about a fifth in super turbo)
function teaseShaft(c, from, to, land, fall) {   // a gold light shaft down column c from `from` until its symbols have landed (`to`), ms of game time
  const g = sprite('glow'); g.blendMode = 'add'; g.tint = 0xffb24a; g.alpha = 0; g.width = CELL * 1.5; g.height = CELL * H * 1.25; g.position.set(cx(c), cy(H / 2 - 0.5)); S.fx.addChild(g);
  const rim = new PIXI.Graphics().rect(-CELL / 2 + 2, -CELL * H / 2, CELL - 4, CELL * H).stroke({ width: 4, color: 0xffd27a, alpha: 0.9 }); rim.blendMode = 'add'; rim.alpha = 0; rim.position.copyFrom(g.position); S.fx.addChild(rim);
  T('teaseCol', c);
  const strip = teaseStrip(c, from, land, fall);   // the reel keeps spinning under the light (review v9 #4: it read as an empty slot)
  S.fx.addChild(rim);   // the rim stays on top of the strip
  return wait(from).then(() => Promise.all([tween(g, { alpha: 0.62 }, 160), tween(rim, { alpha: 1 }, 160)]))
    .then(() => { hold('tease'); const pulse = { v: 0 }; return tween(pulse, { v: 1 }, Math.max(40, to - from - 160), E.lin, e => { g.alpha = 0.5 + 0.12 * Math.sin(e * Math.PI * 5); rim.alpha = 0.6 + 0.4 * Math.sin(e * Math.PI * 5 + 1); }); })
    .then(() => Promise.all([tween(g, { alpha: 0 }, 200), tween(rim, { alpha: 0 }, 200), strip]))
    .then(() => { g.destroy(); rim.destroy(); });
}
// A teased column's spinning reel: real symbol art streaming down fast under the shaft, a short motion trail behind each (two
// fading copies, the art stretched with the speed: no blur filter, phone safe), slowing as the column nears its stop. As the
// real symbols fall in (`land`, the column's own drop) the strip fades out under them; the board itself never changes.
const stripTexs = {};
function stripTex(s) {   // symbol s as one flat still for the strip: its keyed still if it has one, else one frame of its idle rig (made once)
  const id = SYM_IDS[s]; if (tex['kstill-' + id]) return tex['kstill-' + id];
  if (stripTexs[id]) return stripTexs[id];
  const sk = takeRig(s); if (!sk) return null;
  const c = new PIXI.Container(); c.addChild(sk);
  try { stripTexs[id] = app.renderer.generateTexture({ target: c, frame: new PIXI.Rectangle(-CELL / 2, -CELL / 2, CELL, CELL), resolution: Math.min(2, app.renderer.resolution) }); }
  catch (e) { T('fallback', { from: 'strip ' + id, why: String(e.message || e) }); }
  giveRig(sk); c.destroy(); return stripTexs[id] || null;
}
const STRIP_V0 = 2.6, STRIP_V1 = 0.45;   // px per ms of game time at the start and at the stop (pace() speeds both in turbo)
function teaseStrip(c, from, land, fall) {
  const box = new PIXI.Container(); box.alpha = 0; S.fx.addChild(box);   // above the glow, under the rim: the art reads, warmed by the light
  const n = H + 2, span = n * CELL, items = [], trail = PHONE ? [[-18, 0.3]] : [[-30, 0.16], [-15, 0.32]];
  let last = -1;
  for (let i = 0; i < n; i++) {
    let s; do s = Math.floor(Math.random() * 9); while (s === last); last = s;   // plain symbols only (no disc, no Sun: nothing that looks like a landed trigger)
    const it = new PIXI.Container(); it.x = cx(c);
    const t = stripTex(s); if (!t) continue;
    const pic = () => { const q = new PIXI.Sprite(t); q.anchor.set(0.5); q.width = q.height = TILE * 0.92; return q; };
    for (const [dy, a] of trail) { const gh = pic(); gh.y = dy; gh.alpha = a; it.addChild(gh); }
    it.addChild(pic());
    it._i = i; box.addChild(it); items.push(it);
  }
  box.tint = 0xffe2b8;
  const end = land + fall * 0.75, D = Math.max(1, end - from), o = { u: 0 };
  const place = u => {   // distance travelled: speed falls linearly from V0 to V1 over the run
    const pos = D * (STRIP_V0 * u - (STRIP_V0 - STRIP_V1) * u * u / 2), v = (STRIP_V0 + (STRIP_V1 - STRIP_V0) * u) / STRIP_V0;
    for (const it of items) { it.y = ((it._i * CELL + pos) % span) - CELL * 1.5; it.scale.y = 1 + 0.28 * v; }
  };
  place(0);
  return wait(from).then(() => {
    tween(box, { alpha: 0.88 }, 140);
    const fadeAt = Math.max(0, land + fall * 0.42 - from);
    wait(fadeAt).then(() => { if (!box.destroyed) tween(box, { alpha: 0 }, Math.max(60, fall * 0.3)); });
    return tween(o, { u: 1 }, D, E.lin, e => place(e));
  }).then(() => box.destroy({ children: true }));
}

// ---------- win plates (79-fresh-review-v9 #1) ----------
// One plate at a time, like the lobby's best: a cluster's plate shows its money; with Suns in it the same plate grows a line
// above with the multiplier sum ("x10 × x20 × x25 = x5000"), then its money turns into the result. The previous cluster's
// plate is fully gone before the next one shows. It goes to the spot nearest the cluster where it covers no winning symbol
// (the middle 74% of a winning cell; the gaps between cells may be crossed) and stays inside the board.
function winPlate(units, eq, lit, fit = units) {   // fit: the widest money this plate will show (the result)
  const c = new PIXI.Container(), inner = new PIXI.Container(); c.addChild(inner);
  const ms = eq ? 36 : 38, n = numberSprite(money(units), ms), t = eq ? label(eq, 28, { fill: '#ffd36a' }) : null;
  const fw = fit !== units ? numberSprite(money(fit), ms) : null, tw = t ? t.width : 0, th = t ? t.height : 0, w0 = Math.max(tw, n._w, fw ? fw._w : 0) + ms * 0.9, gap = t ? 2 : 0, h0 = th + gap + ms * 1.22 + 10;
  const g = new PIXI.Graphics().roundRect(-w0 / 2, -h0 / 2, w0, h0, Math.min(h0, 60) * 0.3)
    .fill({ color: eq ? 0x2a0e04 : 0x0d0b0a, alpha: 0.9 }).stroke({ width: 3, color: eq ? 0xff9a3a : lit ? 0xffd36a : 0xb08a3e });
  if (fw) fw.destroy({ children: true });
  inner.addChild(g);
  if (t) { t.position.set(0, -h0 / 2 + 5 + th / 2); inner.addChild(t); }
  n.position.set(0, h0 / 2 - 5 - ms * 1.22 + ms * 0.11); inner.addChild(n);
  const k = Math.min(1, 588 / w0); inner.scale.set(k);
  c._w = w0 * k; c._h = h0 * k; c._n = n; c._ms = ms; c._g = g;
  c.setMoney = u => { numberSprite(money(u), ms, n); };   // rewritten in place, still centred
  return c;
}
// 81-fresh-review #4: among the spots that cover no winner it now also prefers the ones that cover the least of any other symbol
// (the gaps between rows and columns, the board's rim), trading a little distance for it; a plate that still has to lie over a
// losing symbol turns its stone see-through (the money stays solid) so the symbol under it reads.
const COVER_K = 0.12, SEE_THROUGH = 0.5;
function platePlace(c, cells, near) {
  const hw = c._w / 2, hh = c._h / 2, m = 5, core = CELL * 0.37, body = CELL * 0.33, x0 = hw + m, x1 = 600 - hw - m, y0 = hh + m, y1 = 600 - hh - m;
  const win = new Set(cells.map(q => q.col * 6 + q.row)), cover = (x, y, qx, qy, k) => { const ox = Math.min(x + hw, qx + k) - Math.max(x - hw, qx - k), oy = Math.min(y + hh, qy + k) - Math.max(y - hh, qy - k); return ox > 0 && oy > 0 ? ox * oy : 0; };
  let best = { x: Math.max(x0, Math.min(x1, near.x)), y: Math.max(y0, Math.min(y1, near.y)), hit: 1e9, lose: 0 }, bs = Infinity;
  for (let y = y0; y <= y1 + 0.01; y += 10) for (let x = x0; x <= x1 + 0.01; x += 10) {
    let hit = 0, lose = 0;
    for (let qc = 0; qc < R; qc++) for (let qr = 0; qr < H; qr++) {
      if (win.has(qc * 6 + qr)) hit += cover(x, y, cx(qc), cy(qr), core); else if (B[qc][qr]) lose += cover(x, y, cx(qc), cy(qr), body);
    }
    const sc = hit * 100 + lose * COVER_K + Math.hypot(x - near.x, y - near.y);
    if (sc < bs) { bs = sc; best = { x, y, hit, lose }; }
  }
  c.position.set(best.x, best.y);
  if (c._g) c._g.alpha = best.lose > 0 ? SEE_THROUGH : 1;
  T('winPlate', { x: Math.round(best.x - hw), y: Math.round(best.y - hh), w: Math.round(c._w), h: Math.round(c._h), hit: Math.round(best.hit), lose: Math.round(best.lose), see: best.lose > 0, n: S.labels.children.length + (c.parent === S.labels ? 0 : 1) });
  return best;
}
const mid = cells => ({ x: cells.reduce((a, q) => a + cx(q.col), 0) / cells.length, y: cells.reduce((a, q) => a + cy(q.row), 0) / cells.length });
async function clearPlates(ms = 150) {   // the old plate leaves completely before the next one comes
  const old = S.labels.children.slice(); if (!old.length) return;
  await Promise.all(old.map(l => tween(l, { alpha: 0 }, ms)));
  old.forEach(l => { if (!l.destroyed) l.destroy({ children: true }); });
}

async function stepWin(st, ctx) {
  const bet = ctx.bet, n = st.clusters.length, lines = [];
  caption(n === 1 ? 'A CLUSTER PAYS' : n + ' CLUSTERS PAY');
  T('winAll', st.win);
  const before = Math.round((st.total - st.win) * bet);
  if (lvl() === 2) {   // super turbo: every cluster of this tumble at once
    const allCells = st.clusters.flatMap(c => c.cells);
    allCells.forEach(x => B[x.col][x.row] && pulseOn(B[x.col][x.row]));   // no board dimming: a comet per cluster and the win loops
    for (const cl of st.clusters) { const a = anchorCell(cl.cells); lines.push(comet(cl.cells, a)); T('cluster', { sym: cl.sym, size: cl.size, pay: cl.pay, mult: cl.mult }); }
    await clearPlates(80);
    const l = winPlate(st.clusters.reduce((a, cl) => a + Math.round(cl.pay * bet), 0), null, st.clusters.some(c => c.mult > 1));   // one plate: the whole tumble's pay
    platePlace(l, allCells, mid(allCells)); S.labels.addChild(l);
    await countTo(Math.round(st.total * bet), 300);
    await hold('cluster'); if (st.clusters.some(c => c.mult > 1)) await hold('mult');
    await wait(260);
  } else {
    let acc = before;
    const usedYet = new Set();
    const uses = {}; for (const c of st.clusters) for (const u of c.suns || []) uses[u.col * 6 + u.row] = (uses[u.col * 6 + u.row] || 0) + 1;   // a Sun can sit in two clusters
    for (let i = 0; i < n; i++) {
      const cl = st.clusters[i];
      lines.splice(0).forEach(stopComet);   // the earlier cluster's comet stops
      await clearPlates(i ? 150 : 90);   // and its plate is gone before this one shows
      const sunCells = cl.suns || cl.multGroups.flatMap(gr => gr.cells), lit = cl.cells;   // v1.1: the Suns are wilds inside the cluster
      const avoid = lit.concat(sunCells);
      pulseOff(); lit.forEach(x => B[x.col][x.row] && pulseOn(B[x.col][x.row]));   // no board dimming: the comet and the win loop show the cluster
      const a = anchorCell(cl.cells); lines.push(comet(cl.cells, a));
      mascotNudge('win', Math.min(1, cl.pay / 5));
      let lab = winPlate(Math.round(cl.base * bet), null, false); platePlace(lab, avoid, mid(cl.cells)); S.labels.addChild(lab);
      lab.scale.set(0.6); tween(lab.scale, { x: 1, y: 1 }, 220, E.back);
      T('cluster', { sym: cl.sym, size: cl.size, pay: cl.pay, mult: cl.mult });
      caption(`${cl.size} CONNECTED: ${money(Math.round(cl.base * bet))}`);
      await wait(380);
      if (cl.mult > 1) {
        // the multiplier as a plain sum (touching suns multiply, separate ones add), on the same plate as the money
        sunCells.forEach(sc => burstAt(cx(sc.col), cy(sc.row), CELL * 1.8));
        const single = cl.multGroups.length === 1 && cl.multGroups[0].cells.length === 1;
        const expr = cl.multGroups.map(gr => gr.cells.map(c => 'x' + c.mult).join(' × ')).join('  +  ');
        const at = { x: lab.x, y: lab.y }, big = winPlate(Math.round(cl.base * bet), single ? `x${cl.mult}` : `${expr}  =  x${cl.mult}`, true, Math.round(cl.pay * bet));
        lab.destroy({ children: true }); lab = big; platePlace(lab, avoid, at); S.labels.addChild(lab);   // swapped in the same frame: never two
        lab.scale.set(0.85); tween(lab.scale, { x: 1, y: 1 }, 260, E.back);
        T('multApply', { mult: cl.mult, groups: cl.multGroups.length });
        const shared = sunCells.some(u => uses[u.col * 6 + u.row] > 1), again = sunCells.some(u => usedYet.has(u.col * 6 + u.row));
        sunCells.forEach(u => usedYet.add(u.col * 6 + u.row));
        caption(again ? `THE SAME SUN COUNTS AGAIN: x${cl.mult}` : (single ? `SUN WILD x${cl.mult}` : (cl.multGroups.length > 1 ? 'SEPARATE SUNS ADD' : 'TOUCHING SUNS MULTIPLY') + `: x${cl.mult}`) + (shared ? `, IN ${Math.max(...sunCells.map(u => uses[u.col * 6 + u.row]))} CLUSTERS` : ''));
        await wait(620);
        await hold('mult');
        lab.setMoney(Math.round(cl.pay * bet)); const nn = lab._n; nn.scale.set(1.15); tween(nn.scale, { x: 1, y: 1 }, 260, E.back);   // the money turns into the result
        caption(`${money(Math.round(cl.base * bet))} x${cl.mult} = ${money(Math.round(cl.pay * bet))}`);
        await wait(300);
      }
      acc += Math.round(cl.pay * bet);
      await countTo(i === n - 1 ? Math.round(st.total * bet) : acc, 360);
      await hold('cluster');
      await wait(i === n - 1 ? 220 : 80);   // the plate's 150 ms exit makes up the rest
    }
  }
  showWin(Math.round(st.total * bet));
}

// ---------- the Sun burn-out: CHARGE (swells white-hot, the sun face flares), CRACK (fissures, flash, one shared shake),
// SHATTER (shards cut from the Sun's own tile fly and spin, shockwave, embers and ash, a scorch that fades) ----------
// About 900 ms at normal, 450 in turbo, 200 in super turbo (crack and shatter only, no shake). Several Suns stagger 80 ms.
// Shards are pooled meshes over pooled render textures (one bake of the Sun per burn); everything is prewarmed at boot.
const SHARDS = 8, bakePool = [], shardPool = [];
function bakeRT() { let rt = bakePool.pop(); if (!rt) rt = PIXI.RenderTexture.create({ width: 128, height: 128 }); return rt; }
function takeShard(texture) {
  const m = shardPool.pop() || new PIXI.MeshSimple({ texture: PIXI.Texture.WHITE, vertices: new Float32Array(6), uvs: new Float32Array(6), indices: new Uint32Array([0, 1, 2]) });
  m.texture = texture; m.alpha = 1; m.rotation = 0; m.scale.set(1); m.tint = 0xffffff; m.visible = true; return m;
}
function dropShard(m) { m.removeFromParent(); if (shardPool.length < 40) shardPool.push(m); else m.destroy(); }
function bakeSun(p) {   // the Sun tile as it stands (disc, number, rim) into a 128 px texture, for the shards
  const rt = bakeRT(), root = p.root, parent = root.parent, idx = parent.getChildIndex(root), keep = { x: root.x, y: root.y, s: root.scale.x, t: root.tint, r: root.rotation };
  parent.removeChild(root); root.position.set(64, 64); root.scale.set(128 / CELL); root.tint = 0xffffff; root.rotation = 0;
  try { app.renderer.render({ container: root, target: rt, clear: true }); } catch (e) { T('bakeErr', String(e && e.message || e)); }
  root.position.set(keep.x, keep.y); root.scale.set(keep.s); root.tint = keep.t; root.rotation = keep.r; parent.addChildAt(root, idx);
  return rt;
}
let shakeTw = null;
function boardShake(amp, ms) {   // one shared shake; a second call while it runs only extends it
  if (!S.boardAt) return Promise.resolve();
  const o = { v: 1 }, at = S.boardAt;
  if (shakeTw) { shakeTw.o.v = 1; return shakeTw.p; }
  const p = tween(o, { v: 0 }, ms, E.out, e => { const k = (1 - e) * amp; S.board.position.set(at.x + (Math.random() * 2 - 1) * k, at.y + (Math.random() * 2 - 1) * k); })
    .then(() => { S.board.position.set(at.x, at.y); shakeTw = null; });
  shakeTw = { o, p }; return p;
}
function fissure(g, rays, prog) {   // glowing cracks from the centre, drawn up to prog (0..1) of their length
  g.clear();
  for (const [w, col, a] of [[9, 0xff7a20, 0.55], [3, 0xfff4d0, 1]]) {
    for (const ray of rays) { const n = Math.max(1, Math.ceil(ray.length * prog)); g.moveTo(0, 0); for (let i = 0; i < n; i++) g.lineTo(ray[i][0], ray[i][1]); }
    g.stroke({ width: w, color: col, alpha: a, cap: 'round', join: 'round' });
  }
}
async function burnOne(p, u, delay, shake) {
  const sup = lvl() === 2, x = cx(u.col), y = cy(u.row), root = p.root, badge = root.children.find(c => c._badge);
  if (delay) await wait(delay);
  await hold('burnStart');
  const rt = bakeSun(p);
  S.pieces.addChild(root);   // on top of its neighbours while it burns
  // 1. CHARGE: swells, goes white-hot, the number shakes, a bloom ring pulses, the sun face above takes it back
  if (!sup) {
    T('sunSpent', { col: u.col, row: u.row });
    const hot = sprite('fx-sundisc', TILE * 1.2); hot.blendMode = 'add'; hot.tint = 0xffffff; hot.alpha = 0; root.addChild(hot);
    const ring = glowAt(x, y, CELL * 2.4, 0xfff0c8), F = faces(), sunG = glowAt(F.sun.x, F.sun.y, 520, 0xffd080);
    const rays = new PIXI.Sprite(tex.rays); rays.anchor.set(0.5); rays.blendMode = 'add'; rays.position.set(F.sun.x, F.sun.y); rays.width = rays.height = 420; rays.alpha = 0; S.fxTop.addChildAt(rays, 0);
    const bx = badge ? badge.x : 0, by = badge ? badge.y : 0;
    await tween({ v: 0 }, { v: 1 }, 300, E.lin, e => {
      const s1 = 1 + 0.25 * E.out(e); root.scale.set(s1); hot.alpha = 0.85 * e;
      const w = Math.round(255 - 40 * (1 - e)); root.tint = (255 << 16) | (w << 8) | Math.round(200 + 55 * e);
      ring.alpha = 0.35 + 0.45 * Math.abs(Math.sin(e * Math.PI * 3)); ring.width = ring.height = CELL * (2.0 + 0.6 * e);
      if (badge) { badge.x = bx + (Math.random() * 2 - 1) * 4 * e; badge.y = by + (Math.random() * 2 - 1) * 4 * e; }
      sunG.alpha = 0.9 * Math.sin(e * Math.PI); rays.alpha = 0.75 * Math.sin(e * Math.PI); rays.rotation = e * 0.5; rays.width = rays.height = 420 + 120 * e;
    });
    if (badge) badge.position.set(bx, by);
    ring.destroy(); sunG.destroy(); rays.destroy();
    await hold('burnCharge');
  }
  // 2. CRACK: fissures spread from the centre, a hard white flash, one shared shake
  if (sup) T('sunSpent', { col: u.col, row: u.row });
  const cracks = new PIXI.Graphics(); cracks.blendMode = 'add'; root.addChild(cracks);
  const rays = []; for (let i = 0; i < 7; i++) { const a0 = (i / 7) * Math.PI * 2 + Math.random() * 0.6, pts = []; let r = 0, a = a0; while (r < CELL * 0.55) { r += 9 + Math.random() * 7; a += (Math.random() - 0.5) * 0.5; pts.push([Math.cos(a) * r, Math.sin(a) * r]); } rays.push(pts); }
  // the flash is a soft round bloom: it was a plain white CELL square (Texture.WHITE), which read as a white tile mid burn (shot 10 of
  // _process/62-engine-upload)
  const flash = takeSprite('glow'); flash.blendMode = 'add'; flash.tint = 0xfff4dc; flash.width = flash.height = CELL * 1.7; flash.position.set(x, y); flash.alpha = 0; S.fxTop.addChild(flash);
  if (shake && !sup) boardShake(S.boardAt && S.boardAt.phone ? 4 : 6, 320);
  T('sunCrack', 1);
  await tween({ v: 0 }, { v: 1 }, 200, E.out, e => { fissure(cracks, rays, e); flash.alpha = 0.9 * (e < 0.5 ? e * 2 : 2 - e * 2); });
  await hold('burnCrack');
  dropSprite(flash);
  // 3. SHATTER: the tile breaks into shards cut from its own picture (the number tears away with them), shockwave, embers, ash
  B[u.col][u.row] = null; root.visible = false;
  T('sunShatter', 1);
  const s0 = root.scale.x, half = CELL / 2, pts = [];
  for (let i = 0; i < SHARDS; i++) { const a = (i / SHARDS) * Math.PI * 2 + Math.PI / SHARDS * (Math.random() - 0.5); const t = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))); pts.push([Math.cos(a) / t * half, Math.sin(a) / t * half]); }
  const c0 = [(Math.random() - 0.5) * 16, (Math.random() - 0.5) * 16], shards = [];
  for (let i = 0; i < SHARDS; i++) {
    const A = c0, Bp = pts[i], C = pts[(i + 1) % SHARDS], gx = (A[0] + Bp[0] + C[0]) / 3, gy = (A[1] + Bp[1] + C[1]) / 3;
    const m = takeShard(rt), v = m.vertices; [A, Bp, C].forEach((q, j) => { v[j * 2] = (q[0] - gx) * s0; v[j * 2 + 1] = (q[1] - gy) * s0; }); m.vertices = v;
    const uvb = m.geometry.getBuffer('aUV'), uv = uvb.data; [A, Bp, C].forEach((q, j) => { uv[j * 2] = 0.5 + q[0] / CELL; uv[j * 2 + 1] = 0.5 + q[1] / CELL; }); uvb.update();
    m.position.set(x + gx * s0, y + gy * s0); S.fxTop.addChild(m); shards.push(m);
    const dir = Math.atan2(gy, gx) + (Math.random() - 0.5) * 0.5, sp = 230 + Math.random() * 170, vx = Math.cos(dir) * sp, vy = Math.sin(dir) * sp - 160, spin = (Math.random() - 0.5) * 9, o = { t: 0 }, px = m.x, py = m.y;
    tween(o, { t: 1 }, sup ? 650 : 400, E.lin, e => { const tt = e * 0.6; m.x = px + vx * tt; m.y = py + vy * tt + 520 * tt * tt; m.rotation = spin * tt; m.alpha = e < 0.55 ? 1 : 1 - (e - 0.55) / 0.45; m.scale.set(1.1 - 0.35 * e); }).then(() => dropShard(m));
  }
  const wave = takeSprite('ring'); wave.blendMode = 'add'; wave.position.set(x, y); wave.width = wave.height = CELL * 0.6; S.fxTop.addChild(wave);
  tween(wave, { width: CELL * 3.4, height: CELL * 3.4, alpha: 0 }, 420, E.out).then(() => dropSprite(wave));
  particles(x, y, 'ember', 16, 60); particles(x, y, 'fire', 5, 40); particles(x, y, 'ash', 10, 50);
  const scorch = takeSprite('scorch'); scorch.width = scorch.height = CELL * 1.05; scorch.position.set(x, y); scorch.alpha = 0.95; S.under.addChild(scorch);
  wait(150).then(() => hold('burnShatter'));
  await wait(sup ? 650 : 400);   // super turbo: crack and shatter only, about 200 ms in all
  await hold('burnScorch');
  tween(scorch, { alpha: 0 }, 500, E.in).then(() => dropSprite(scorch));   // fades while the tumble goes on
  wait(sup ? 700 : 500).then(() => { bakePool.push(rt); });   // back to the pool only once its shards are gone (super turbo shards fly 650 ms)
  freePiece(p);
}
function burnSuns(list) { return Promise.all(list.map(([p, u], i) => burnOne(p, u, i * 80, i === 0))); }

async function stepRemove(st) {
  pulseOff(true);   // the winners stay grown: popOut swells them from there and pops them
  S.lines.removeChildren().forEach(g => g.destroy({ children: true })); S.labels.removeChildren().forEach(g => g.destroy({ children: true }));
  // one use: every Sun the win used burns out (charge, crack, shatter, scorch) before the winners go
  const suns = (st.suns || []).map(u => [B[u.col][u.row], u]).filter(([p]) => p);
  if (suns.length) {
    caption(suns.length === 1 ? 'THE SUN BURNS OUT: ONE USE' : 'THE SUNS BURN OUT: ONE USE');
    frameFace('sun', 'burn');   // the Sun is smug while its piece burns out
    await burnSuns(suns);
    wait(700).then(() => { if (FF.st.sun === 'burn') frameFace('sun', null); });
  }
  const ps = st.cells.map(x => [B[x.col][x.row], x]).filter(([p]) => p);
  await Promise.all(ps.map(([p, x]) => { B[x.col][x.row] = null; particles(cx(x.col), cy(x.row), 'ember', 3, 40, S.fx);
    return popOut(p).then(() => freePiece(p)); }));
  S.lines.removeChildren().forEach(g => g.destroy({ children: true })); S.labels.removeChildren().forEach(g => g.destroy({ children: true }));
  undim();
}

async function stepFall(st) {
  const carried = st.mults || [], fell = carried.filter(m => st.moves.some(mv => mv.col === m.col && mv.to === m.row));   // Suns still waiting for a win
  caption(fell.length ? `TUMBLE: THE SUN FALLS AND KEEPS ITS x${fell[0].mult}` : carried.length ? `TUMBLE: THE x${carried[0].mult} SUN WAITS FOR A WIN` : 'TUMBLE: NEW SYMBOLS DROP IN');
  T('tumble', { drops: st.drops.length, carried: carried.length }); if (scarMap.size) hideScarDecals();   // decals belong to cells, not to falling pieces
  if (carried.length) wait(380).then(() => hold('sunCarried'));
  const moves = st.moves.slice().sort((a, b) => b.to - a.to), jobs = [], next = B.map(col => col.slice());
  for (const mv of moves) {
    const p = B[mv.col][mv.from]; if (!p) { T('mismatch', { where: 'fall-move', mv }); continue; }
    if (next[mv.col][mv.from] === p) next[mv.col][mv.from] = null; next[mv.col][mv.to] = p;
    jobs.push(fallTo(p, cy(mv.to), 170 + (mv.to - mv.from) * 55, 0.55));
  }
  const perCol = {}; for (const dr of st.drops) perCol[dr.col] = Math.max(perCol[dr.col] || 0, dr.row + 1);
  for (const dr of st.drops) {
    const p = makePiece(dr.sym, multAt(st.mults, dr.col, dr.row)); if (next[dr.col][dr.row]) freePiece(next[dr.col][dr.row]);
    next[dr.col][dr.row] = p; p.root.position.set(cx(dr.col), cy(dr.row - perCol[dr.col]) - 10);
    jobs.push(wait(90).then(() => fallTo(p, cy(dr.row), 200 + perCol[dr.col] * 55)));
  }
  for (let c = 0; c < R; c++) for (let r = 0; r < H; r++) B[c][r] = next[c][r];
  wait(330).then(() => hold('fall'));
  await Promise.all(jobs);
  resync(st.grid, st.mults, 'fall');
}

async function stepFlight(st, ctx) {
  const { col, row } = st.cell, x = cx(col), y = cy(row), F = faces();
  caption('ICARUS FLIES');
  T('flightStart', st.to);
  dimExcept([st.cell], 0.62);   // a light dim: the board stays readable under the pass
  if (B[col][row]) B[col][row].root.alpha = 0;
  const HERO = 3.0;   // flyer box scale: the figure spans about 40% of the board
  const ic = makeFlyer(); ic.position.set(x, y); ic.scale.set(0.9); ic.face(st.to === 'sea' || x <= F.sun.x ? 1 : -1);
  const ring = glowAt(x, y, CELL * 1.8, 0xffd682); tween(ring, { alpha: 0.9 }, 140).then(() => tween(ring, { alpha: 0 }, 420).then(() => ring.destroy()));
  ic.clip('takeoff'); mascot('gasp');
  await Promise.all([tween(ic, { y: y - 40 }, 240, E.out), tween(ic.scale, { x: 1.6, y: 1.6 }, 240, E.out)]);
  await hold('flight-takeoff');
  ic.clip('fly', true);
  if (st.to === 'sun' || st.to === 'survive') {
    const top = { x: F.sun.x + (x - F.sun.x) * 0.25, y: 78 }, sg = glowAt(F.sun.x, F.sun.y, 460, 0xffb050); tween(sg, { alpha: 0.8 }, 300);
    // the sweep: the arc's middle swings out over the far half of the board (a quadratic's middle sits at half the bend)
    const swing = x < 300 ? 1 : -1, bend = 2 * ((swing > 0 ? 410 : 190) - (ic.x + top.x) / 2);
    tween(ic, { rotation: -swing * 0.2 }, 300, E.out).then(() => tween(ic, { rotation: 0 }, 340, E.inOut));
    await Promise.all([arc(ic, { x: ic.x, y: ic.y }, top, bend, 640, E.inOut), tween(ic.scale, { x: HERO, y: HERO }, 400, E.out)]);
    ic.clip('burn'); T('sunTakes'); frameFace('sun', 'land');
    const word = slamWord(st.to === 'survive' ? 't-survives' : 't-sun', 400, st.to === 'survive' ? 540 : 360, undefined, st.to === 'survive' ? null : F.sun);
    caption(st.to === 'survive' ? 'HE SURVIVES THE SUN AND THE SEA' : 'SUN: HIS CELL BECOMES A SUN, A WILD WITH A MULTIPLIER');
    particles(ic.x, ic.y, 'fire', 12, 60);
    await wait(450);
    if (st.to === 'survive') {
      const flash = glowAt(300, 300, 1200, 0xfff0c8); flash.alpha = 1; tween(flash, { alpha: 0 }, 700).then(() => flash.destroy());
      ic.clip('survive'); T('survives'); mascot('cheer'); frameFace('sun', null); frameFace('sea', 'survive');   // both cheated: the Sea sulks
      await tween(ic, { y: -200, alpha: 0 }, 700, E.in); ic.done(); tween(sg, { alpha: 0 }, 300).then(() => sg.destroy());
      await hold('survive'); await word.out(); undim(); frameFace('sea', null); return;
    }
    particles(ic.x, ic.y, 'feather', 3, 30);
    const dir = Math.sign(ic.children[0] ? ic.children[0].scale.x : 1) || 1;
    await Promise.all([arc(ic, { x: ic.x, y: ic.y }, { x, y }, (x < 300 ? 1 : -1) * 40, 340, E.in), tween(ic.scale, { x: 1, y: 1 }, 340, E.in), tween(ic, { rotation: -2.4 * dir }, 340, E.in)]);
    tween(sg, { alpha: 0 }, 300).then(() => sg.destroy()); ic.done();
    mascot('flinch');
    freePiece(B[col][row]); const sp = makePiece(SUNW, st.mult); put(sp, col, row);   // his cell burns into a Sun: a wild with a multiplier, one use
    sp.root.scale.set(0.2); tween(sp.root.scale, { x: 1, y: 1 }, 320, E.back);
    burstAt(x, y, CELL * 2.2); particles(x, y, 'fire', 12, 50); T('sunLand', st.mult);
    if (st.rungs > 0) { const t = label(`FIRE SCAR: +${st.rungs} STEP${st.rungs > 1 ? 'S' : ''}`, 26, { fill: '#ffb347' }); t.position.set(Math.max(150, Math.min(450, x)), Math.max(30, y - 70)); S.labels.addChild(t); }
    caption(`SUN x${st.mult}${st.rungs ? ` (SCAR +${st.rungs})` : ''}: A WILD, IT MULTIPLIES THE CLUSTER IT JOINS, THEN BURNS OUT`);
    await wait(260);
    await hold('sun');
    await wait(500);
    await word.out(); undim(); frameFace('sun', null);
    S.labels.removeChildren().forEach(g => g.destroy({ children: true }));
  } else {
    const sg = glowAt(F.sea.x, F.sea.y - 20, 440, 0x4fa3b8); tween(sg, { alpha: 0.75 }, 260);
    // he climbs big over the board, the Sea takes him, and he plunges down his own column
    await Promise.all([tween(ic, { y: Math.max(150, ic.y - 110) }, 220, E.out), tween(ic.scale, { x: HERO * 0.9, y: HERO * 0.9 }, 220, E.out)]);
    ic.clip('drag'); T('seaTakes'); frameFace('sea', 'land');
    const word = slamWord('t-sea', 450, 340, 0x6fc4d8, F.sea);
    caption('SEA: HIS WHOLE COLUMN WASHES AWAY');
    await wait(330);
    await Promise.all([tween(ic, { y: 650 }, 440, E.in), tween(ic, { rotation: 0.3 }, 440, E.in), tween(ic.scale, { x: 1.5, y: 1.5 }, 440, E.in)]);
    ic.done(); burstAt(x, 588, CELL * 1.5, 'fx-splash', 420); particles(x, 590, 'foam', 10, 60); mascot('flinch');
    tween(sg, { alpha: 0 }, 300).then(() => sg.destroy());
    ctx.seaWord = word;
  }
}

// Several Icarus in a row with no win between them fly TOGETHER (Wax Flight, mock review 52 fix 1), and a flight that no win
// follows (it changes nothing that pays) plays short (fix 3). run = [{ f: flight step, after: [board | flood, fall] }].
// Phase A: every Icarus takes off at once (80 ms apart) and reaches the Sun or the Sea; one word for the whole run.
// Phase B: in record order, each Sun dives back into his cell (then the board snapshot), each Sea flood washes its column
// (then the refill). The record's steps run in order, so the board is resynced and checked exactly as before.
async function stepFlightGroup(run, ctx, quick) {
  const F = faces(), n = run.length, suns = run.filter(x => x.f.to === 'sun').length, seas = n - suns;
  caption(n === 1 ? (run[0].f.to === 'sun' ? 'ICARUS FLIES: SUN' : 'ICARUS FLIES: SEA') : `${n} ICARUS FLY: ${suns ? suns + ' SUN' : ''}${suns && seas ? ', ' : ''}${seas ? seas + ' SEA' : ''}`);
  mascot('gasp');
  const word = quick ? null : slamWord(suns >= seas ? 't-sun' : 't-sea', 66, 190, suns >= seas ? 0xffc870 : 0x6fc4d8, suns >= seas ? F.sun : F.sea);   // Wax Flight: a small word high on the board, gone before any flyer lands (81 #3)
  const sg = suns ? glowAt(F.sun.x, F.sun.y, 460, 0xffb050) : null, wg = seas ? glowAt(F.sea.x, F.sea.y - 20, 440, 0x4fa3b8) : null;
  if (sg) tween(sg, { alpha: 0.7 }, 200); if (wg) tween(wg, { alpha: 0.6 }, 200);
  const fly = run.map((x, i) => {
    const { col, row } = x.f.cell, px = cx(col), py = cy(row);
    T('flightStart', x.f.to); if (B[col][row]) B[col][row].root.alpha = 0;
    const ic = makeFlyer(); ic.position.set(px, py); ic.scale.set(0.9); ic.alpha = 0; ic.face(x.f.to === 'sea' || px <= F.sun.x ? 1 : -1); x.ic = ic;
    return wait(i * 80).then(async () => {
      ic.alpha = 1; ic.clip('takeoff');
      await Promise.all([tween(ic, { y: py - 26 }, quick ? 120 : 180, E.out), tween(ic.scale, { x: 1.35, y: 1.35 }, quick ? 120 : 180, E.out)]);
      ic.clip('fly', true);
      if (x.f.to === 'sun') {
        const top = { x: F.sun.x + (px - F.sun.x) * 0.45 + (i % 3 - 1) * 26, y: 40 + (i % 2) * 22 };
        const big = n === 1 ? 2.1 : 1.7;
        await Promise.all([arc(ic, { x: ic.x, y: ic.y }, top, (px < 300 ? -1 : 1) * 50, quick ? 230 : 320, E.inOut), tween(ic.scale, { x: big, y: big }, quick ? 230 : 320, E.out)]);
        ic.clip('burn'); T('sunTakes'); if (FF.st.sun !== 'land') frameFace('sun', 'land'); particles(ic.x, ic.y, 'fire', 6, 30);
      } else {
        ic.clip('drag'); T('seaTakes'); if (FF.st.sea !== 'land') frameFace('sea', 'land');
        await Promise.all([tween(ic, { y: 650 }, quick ? 260 : 340, E.in), tween(ic, { rotation: 0.3 }, quick ? 260 : 340, E.in)]);
        burstAt(px, 588, CELL * 1.4, 'fx-splash', 320); particles(px, 590, 'foam', 6, 50); ic.done(); x.ic = null;
      }
    });
  });
  await Promise.all(fly);
  if (!quick) await wait(160);
  for (const x of run) {
    if (x.f.to === 'sun') {
      const { col, row } = x.f.cell, px = cx(col), py = cy(row), ic = x.ic, dir = Math.sign(ic.children[0] ? ic.children[0].scale.x : 1) || 1;
      await Promise.all([arc(ic, { x: ic.x, y: ic.y }, { x: px, y: py }, (px < 300 ? 1 : -1) * 30, quick ? 150 : 200, E.in), tween(ic.scale, { x: 1, y: 1 }, quick ? 150 : 200, E.in), tween(ic, { rotation: -2.4 * dir }, quick ? 150 : 200, E.in)]);
      ic.done();
      freePiece(B[col][row]); const sp = makePiece(SUNW, x.f.mult); put(sp, col, row);
      sp.root.scale.set(0.2); tween(sp.root.scale, { x: 1, y: 1 }, quick ? 160 : 220, E.back);
      burstAt(px, py, CELL * 1.8); particles(px, py, 'fire', 8, 40); T('sunLand', x.f.mult);
      caption(x.f.rungs > 0 ? `SUN x${x.f.mult}: A FIRE SCAR RAISED IT ${x.f.rungs} STEP${x.f.rungs > 1 ? 'S' : ''}` : `SUN x${x.f.mult}: A WILD MULTIPLIER`);
      for (const st of x.after) if (st.t === 'board') resync(st.grid, st.mults, 'board');
      await hold('sun');
    } else {
      for (const st of x.after) { if (st.t === 'flood') await stepFlood(st, {}, true); else if (st.t === 'fall') await stepFall(st); }
    }
  }
  mascot('flinch'); frameFace('sun', null); frameFace('sea', null);
  if (sg) tween(sg, { alpha: 0 }, 260).then(() => sg.destroy()); if (wg) tween(wg, { alpha: 0 }, 260).then(() => wg.destroy());
  if (word) await word.out();
  undim();
}
// the flight runs of one spin: [index of the first flight, run, index after the run]. A run stops at any other step, at He
// Survives (it keeps its full moment), and before an Icarus in a column an earlier Sea in the run washes.
function flightRun(steps, i) {
  const run = [], washed = new Set(); let j = i;
  while (j < steps.length && steps[j].t === 'flight' && steps[j].to !== 'survive' && !washed.has(steps[j].cell.col)) {
    const f = steps[j], after = []; j++;
    while (j < steps.length && (steps[j].t === 'board' || steps[j].t === 'flood' || (steps[j].t === 'fall' && after.some(a => a.t === 'flood')))) { after.push(steps[j]); j++; if (after[after.length - 1].t === 'fall' || after[after.length - 1].t === 'board') break; }
    if (f.to === 'sea') washed.add(f.cell.col);
    run.push({ f, after });
  }
  return { run, next: j };
}
// at the end of a round (and of Wax Flight) a Sun no win used burns away, so nothing on the board looks pending. A symbol takes its
// cell, so the board never rests with a hole. Show only, after every win is counted: the pick never makes or grows a winning cluster.
function quietSym(c, r) {
  const at = (x, y) => x < 0 || x >= R || y < 0 || y >= H ? -1 : B[x][y] ? B[x][y].sym : -1;
  const size = sym => { const seen = new Set([c * H + r]), q = [[c, r]];
    while (q.length) { const [x, y] = q.pop(); for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const a = x + dx, b = y + dy, v = at(a, b), k = a * H + b; if (v >= 0 && !seen.has(k) && (v === sym || v === 9)) { seen.add(k); q.push([a, b]); } } }
    return seen.size; };
  let best = 0, low = 99; for (let i = 0; i < 9; i++) { const s = (c * 5 + r * 7 + i) % 9, n = size(s); if (n < low) { low = n; best = s; } }
  return best;
}
async function clearSuns() {
  const left = []; for (let c = 0; c < R; c++) for (let r = 0; r < H; r++) { const p = B[c][r]; if (p && p.sym === SUNW) left.push([p, c, r]); }
  if (!left.length) return;
  T('sunsCleared', left.length);
  await Promise.all(left.map(([p, c, r]) => { B[c][r] = null; particles(cx(c), cy(r), 'ember', 6, 40, S.fx);
    return Promise.all([tween(p.root.scale, { x: 1.2, y: 1.2 }, 220, E.out), tween(p.root, { alpha: 0 }, 260, E.in)]).then(() => freePiece(p)); }));
  await Promise.all(left.map(([, c, r]) => { if (B[c][r]) return; const p = makePiece(quietSym(c, r)); put(p, c, r); p.root.alpha = 0; p.root.scale.set(0.7);
    return Promise.all([tween(p.root.scale, { x: 1, y: 1 }, 200, E.out), tween(p.root, { alpha: 1 }, 160, E.out)]); }));
  T('sunsFilled', { cells: left.length, holes: B.flat().filter(p => !p).length });
}

// The Sea wash (review b112721 #4: it read as a flat teal bar): a painted wave rises out of the Sea god under the frame, breaks
// over the column and drains back. All of its paint is cut from the HUBRIS crest painting (fx/crest.webp, baked by
// art/claude-polish/sea-wash/bake.js): the body is bands of the wave's teal face stacked up a strip that repeats only in y with
// no seam; the leading edge is the painting's curling lip over its breaking foam. A depth wash darkens the body toward the foot
// and lights its churning top; soft swells ride up it; the sides are feathered into the neighbouring columns. Splash crowns
// and spray mark the hit, the crest running out of the well and the drain.
let seaTex = null;
const featherX = (g, w, h, k) => {   // soft column sides: alpha falls off over the outer k of the width, no hard edge
  const m = g.createLinearGradient(0, 0, w, 0);
  m.addColorStop(0, 'rgba(0,0,0,0)'); m.addColorStop(k, 'rgba(0,0,0,1)'); m.addColorStop(1 - k, 'rgba(0,0,0,1)'); m.addColorStop(1, 'rgba(0,0,0,0)');
  g.globalCompositeOperation = 'destination-in'; g.fillStyle = m; g.fillRect(0, 0, w, h); g.globalCompositeOperation = 'source-over';
};
function seaTextures() {
  if (seaTex) return seaTex;
  const depth = canvasTex(64, 512, (g, w, h) => {   // over the painted body: a lit churning top, deep water toward the foot, darker sides
    const v = g.createLinearGradient(0, 0, 0, h);
    v.addColorStop(0, 'rgba(196,246,236,0.34)'); v.addColorStop(0.07, 'rgba(150,226,220,0.12)'); v.addColorStop(0.16, 'rgba(8,40,56,0)');
    v.addColorStop(0.5, 'rgba(8,34,52,0.42)'); v.addColorStop(1, 'rgba(4,16,30,0.78)');
    g.fillStyle = v; g.fillRect(0, 0, w, h);
    const s = g.createLinearGradient(0, 0, w, 0);
    s.addColorStop(0, 'rgba(3,14,26,0.5)'); s.addColorStop(0.26, 'rgba(3,14,26,0)'); s.addColorStop(0.78, 'rgba(3,14,26,0)'); s.addColorStop(1, 'rgba(3,14,26,0.45)');
    g.fillStyle = s; g.fillRect(0, 0, w, h);
    featherX(g, w, h, 0.12);
  });
  const swell = canvasTex(64, 256, (g, w, h) => {   // two soft curved light bands per repeat, no noise; periodic in y
    const d = g.createImageData(w, h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ph = 2 * (y / h) + 0.09 * Math.sin(2 * Math.PI * x / w + 0.6) + 0.03 * Math.sin(4 * Math.PI * x / w);
      const k = Math.pow(0.5 + 0.5 * Math.cos(2 * Math.PI * ph), 10), edge = Math.sin(Math.PI * (x + 0.5) / w);
      const i = (y * w + x) * 4; d.data[i] = 210; d.data[i + 1] = 245; d.data[i + 2] = 238; d.data[i + 3] = Math.round(255 * k * edge);
    }
    g.putImageData(d, 0, 0);
  });
  return (seaTex = { depth, swell });
}
async function stepFlood(st, ctx, quick) {
  const c = st.col, x0 = c * CELL, mid = x0 + CELL / 2, col = new PIXI.Container(); S.fx.addChild(col); T('flood', c);
  const st2 = seaTextures(), FOOT = 650, WW = CELL + 24, xl = x0 - 12;   // the water starts under the well's lower edge (the Sea god), out of sight
  const btex = tex['fx-sea-body'], bk = WW / btex.width;
  const body = new PIXI.TilingSprite({ texture: btex, width: WW, height: 1 }); body.tileScale.set(bk, bk); body.tilePosition.y = c * 97; body.x = xl; body.y = FOOT; col.addChild(body);
  const depth = new PIXI.Sprite(st2.depth); depth.x = xl; depth.width = WW; depth.y = FOOT; depth.height = 1; col.addChild(depth);
  const sw = new PIXI.TilingSprite({ texture: st2.swell, width: WW, height: 1 }); sw.tileScale.set(WW / 64, 1.3); sw.x = xl; sw.y = FOOT; sw.alpha = 0.16; col.addChild(sw);
  const CAP_W = CELL + 44, CAP_H = 80, flip = c % 2 ? -1 : 1;   // the lip breaks a little over the neighbours, soft-edged; alternate columns curl the other way
  const capB = new PIXI.Sprite(tex['fx-sea-capB']), capA = new PIXI.Sprite(tex['fx-sea-capA']);
  for (const s of [capB, capA]) { s.anchor.set(0.5, 1); s.width = CAP_W; s.height = CAP_H; s.scale.x *= flip; s.x = mid; s.y = FOOT; col.addChild(s); }
  const ax = capA.scale.x, ay = capA.scale.y;
  burstAt(mid, 600, CELL * 1.7, 'fx-splash', 380);   // the surge breaks out of the Sea god's mouth: a splash crown and spray
  particles(mid, 596, 'foam', 5, 60, S.fx);
  const setLevel = (top, e, up) => {   // `top` = where the solid body starts; the lip sits on it and overlaps it
    const bt = top + CAP_H * 0.35, hh = Math.max(1, FOOT - bt);
    body.y = bt; body.height = hh; depth.y = bt; depth.height = hh; sw.y = bt; sw.height = hh;
    body.tilePosition.y = c * 97 + (up ? -1 : 0.6) * e * 340;   // the painted swells travel with the water
    sw.tilePosition.y = (up ? -1 : 1) * e * 220;
    const ch = Math.sin(e * Math.PI * 5);   // the lip churns: the curl rolls over its foam, sways and heaves
    capA.alpha = 0.62 + 0.38 * ch; capA.scale.set(ax * (1 + 0.04 * ch), ay * (1 + 0.1 * Math.sin(e * Math.PI * 4 + 1)));
    capB.scale.y = ay * (1 + 0.08 * Math.sin(e * Math.PI * 3 + 2));
    const ly = top + CAP_H * 0.8 + 2;
    capA.y = ly; capB.y = ly + 4; capA.x = mid + Math.sin(e * Math.PI * 3) * 3 * flip; capB.x = mid - Math.sin(e * Math.PI * 2.4) * 3 * flip;
  };
  const o = { p: 0 }; let gone = H, crowned = false;
  const rise = quick ? 340 : 560, drain = quick ? 180 : 320;   // the same totals as before (380/620 up + a 140/260 fade)
  const TOP0 = FOOT, TOP1 = -CAP_H * 0.75;   // at the top of the rise the lip has just run out of the well
  await tween(o, { p: 1 }, rise, E.inOut, e => {
    const top = TOP0 + (TOP1 - TOP0) * e; setLevel(top, e, true);
    const lv = Math.floor((top + 30) / CELL);
    while (gone > lv && gone > 0) {   // the crest takes each symbol up and away with it
      gone--; const p = B[c][gone]; B[c][gone] = null;
      if (p) Promise.all([tween(p.root, { y: p.root.y - CELL * 0.45, alpha: 0 }, 170, E.out), tween(p.root.scale, { x: 0.82, y: 0.82 }, 170)]).then(() => freePiece(p));
    }
    if (!crowned && top < 40) { crowned = true; burstAt(mid, 16, CELL * 1.5, 'fx-splash', 340); particles(mid, 10, 'foam', 4, 80); }   // it breaks over the well's top
  });
  for (let r = 0; r < H; r++) if (B[c][r]) { freePiece(B[c][r]); B[c][r] = null; }
  await hold('sea');
  capA.alpha = 0.85;   // draining: the lip rides the falling surface back into the sea
  o.p = 0; await tween(o, { p: 1 }, drain, E.in, e => setLevel(TOP1 + (TOP0 + CAP_H - TOP1) * e, e, false));
  burstAt(mid, 604, CELL * 1.3, 'fx-splash', 300); particles(mid, 600, 'foam', 3, 50, S.fx);   // it lands back in the sea
  col.destroy({ children: true });
  if (ctx.seaWord) { await ctx.seaWord.out(); ctx.seaWord = null; }
  if (!quick) frameFace('sea', null);   // a flight group calms the faces itself after its last flood
  undim();
}

async function stepScatter(st, retrig) {
  pulseOff(); dimExcept(st.cells);
  st.cells.forEach(x => { const p = B[x.col][x.row]; if (p) pulseOn(p); burstAt(cx(x.col), cy(x.row), CELL * 2); });
  T(retrig ? 'retrigger' : 'trigger', st.count);
  const n = retrig ? st.add : st.spins;
  caption(retrig ? `${st.count} SUN DISCS: +${n} FREE SPINS` : `${st.count} SUN DISCS: WAX FLIGHT, ${n} FREE SPINS`);
  const w = showWord(retrig ? 't-freespins' : 't-waxflight', 260, 470);
  const num = carved(String(n), 70); num.position.set(300, 320); S.fxTop.addChild(num);
  await wait(1200); await hold(retrig ? 'retrigger' : 'scatter');
  await w.out(); num.destroy({ children: true }); pulseOff(); undim();
}

// A bought flight opens with a pre-spin (Oz, 12-18): the base board drops and lands the sun discs that trigger it, like a
// natural trigger, before the card. Presentation only: the book has no base spin for a buy, so the board is drawn here with
// plain symbols and no 5-cluster (nothing that looks like an unpaid win), 3 discs for Wax Flight, 4 for Sun Flight.
function preSpinGrid(discs) {
  for (let tries = 0; tries < 200; tries++) {
    const g = Array.from({ length: R }, () => Array.from({ length: H }, () => Math.floor(Math.random() * 9)));
    const cols = [...Array(R).keys()].sort(() => Math.random() - 0.5).slice(0, discs);
    for (const c of cols) g[c][Math.floor(Math.random() * H)] = DISC;
    const seen = new Set(); let ok = true;
    for (let c = 0; c < R && ok; c++) for (let r = 0; r < H && ok; r++) {
      if (seen.has(c * 6 + r) || g[c][r] === DISC) continue;
      const s = g[c][r], q = [[c, r]]; seen.add(c * 6 + r); let n = 0;
      while (q.length) { const [a, b] = q.pop(); n++; for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const x = a + dc, y = b + dr; if (x < 0 || x >= R || y < 0 || y >= H || seen.has(x * 6 + y) || g[x][y] !== s) continue; seen.add(x * 6 + y); q.push([x, y]); } }
      if (n >= 5) ok = false;
    }
    if (ok) return g;
  }
  return null;
}
async function preSpin(mode, spins) {
  const discs = mode === 'SUPER' ? 4 : 3, grid = preSpinGrid(discs);
  if (!grid) return;
  T('preSpin', { mode, discs });
  mascotNudge('spin');
  await stepDrop({ grid, mults: [] }, { kind: 'base' });
  const cells = []; for (let c = 0; c < R; c++) for (let r = 0; r < H; r++) if (grid[c][r] === DISC) cells.push({ col: c, row: r });
  pulseOff(); dimExcept(cells);
  cells.forEach(x => { const p = B[x.col][x.row]; if (p) pulseOn(p); burstAt(cx(x.col), cy(x.row), CELL * 2); });
  T('trigger', discs);   // the trigger sound, as on a natural trigger
  caption(mode === 'SUPER' ? `${discs} SUN DISCS: SUN FLIGHT, ${spins} FREE SPINS` : `${discs} SUN DISCS: WAX FLIGHT, ${spins} FREE SPINS`);
  const w = mode === 'SUPER' ? null : showWord('t-waxflight', 260, 470);
  await wait(1100); await hold('scatter');
  if (w) await w.out();
  pulseOff(); undim(); caption('');
}

const scarMap = new Map();
// A fire scar is a burn on the board cell (mock 52 fix 3), drawn UNDER the symbol so it never hides it (mock 55 fix 1): the
// scorch, glowing cracks and breathing ember specks sit inside the piece on that cell, between its tile and its art
// (refreshScars after every board change). The burn itself is the mark (79-fresh-review-v9 #2): the small "^+1" rung chip
// that sat in the cell's corner read like a debug label and is gone; a Sun landing on a scar climbs one step (scarStep 1 in
// the math), and the Sun lands with that step added.
const scarCracks = new Set(), scarEmbers = new Set();
// Wax Flight frame spikes (_process/64-perf-layout.md): every new piece on a scar drew its cracks as a new Graphics. The cracks
// are baked once per cell, and setScars keeps the scars that stay.
// all 36 cells' cracks in one 720 px texture, baked in one render (in the idle time after the late art loads, or at the latest
// before Wax Flight moves); a cell is about 100 device px on a phone, so resolution 1
const crackTex = new Map(), CRACK = CELL * 1.2;
function bakeScarArt() {
  if (crackTex.size) return; const t0 = performance.now(), all = new PIXI.Container();
  for (let c = 0; c < R; c++) for (let r = 0; r < H; r++) {
    const cracks = new PIXI.Graphics(); let seed = c * 31 + r * 17 + 5; const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280;
    for (let i = 0; i < 7; i++) {
      const a = i / 7 * Math.PI * 2 + rnd() * 0.8, r1 = CELL * (0.35 + rnd() * 0.04), r2 = CELL * (0.5 + rnd() * 0.08), bend = (rnd() - 0.5) * 0.3;   // round the rim, clear of the symbol (81 #4)
      cracks.moveTo(Math.cos(a) * r1, Math.sin(a) * r1).lineTo(Math.cos(a + bend) * (r1 + r2) / 2, Math.sin(a + bend) * (r1 + r2) / 2).lineTo(Math.cos(a + bend * 1.6) * r2, Math.sin(a + bend * 1.6) * r2);
    }
    cracks.stroke({ width: 3, color: 0xff7a24, alpha: 0.9 }); cracks.position.set(c * CRACK + CRACK / 2, r * CRACK + CRACK / 2); all.addChild(cracks);
  }
  const atlas = app.renderer.generateTexture({ target: all, frame: new PIXI.Rectangle(0, 0, CRACK * R, CRACK * H), resolution: 1 });
  all.destroy({ children: true });
  for (let c = 0; c < R; c++) for (let r = 0; r < H; r++) crackTex.set(c * 6 + r, new PIXI.Texture({ source: atlas.source, frame: new PIXI.Rectangle(c * CRACK, r * CRACK, CRACK, CRACK) }));
  T('scarBake', Math.round(performance.now() - t0));
}
function scarCrackTex(c, r) { if (!crackTex.size) bakeScarArt(); return crackTex.get(c * 6 + r); }
function scarDecal(c, r) {
  const g = new PIXI.Container();
  const ch = sprite('scarBurn', CELL * 1.04); ch.alpha = 0.85; ch.rotation = (c * 7 + r * 3) % 6; g.addChild(ch);
  const cracks = new PIXI.Sprite(scarCrackTex(c, r)); cracks.anchor.set(0.5); cracks.blendMode = 'add'; g.addChild(cracks); scarCracks.add(cracks);
  const glow = sprite('glow', CELL * 0.95); glow.blendMode = 'add'; glow.tint = 0xff6a1a; glow.alpha = 0.3; g.addChild(glow);
  for (let i = 0; i < (PHONE ? 1 : 4); i++) { const e = sprite('glow', CELL * 0.13); e.blendMode = 'add'; e.tint = 0xffb04a; const ea = rnd() * 6.28, er = CELL * (0.36 + rnd() * 0.08); e.position.set(Math.cos(ea) * er, Math.sin(ea) * er); e._ph = rnd() * 6.28; g.addChild(e); scarEmbers.add(e); }
  return g;
}
function drawScar(c, r, level = 1) {
  const key = c * 6 + r; if (scarMap.has(key)) return;
  scarMap.set(key, { level, destroy: () => {} });   // the decal under the piece on this cell is the whole mark (refreshScars)
}
function refreshScars() {   // every piece on a scarred cell carries the decal under its art; pieces elsewhere carry none
  for (let c = 0; c < R; c++) for (let r = 0; r < H; r++) {
    const p = B[c][r]; if (!p || p.root.destroyed) continue; const key = c * 6 + r, want = scarMap.has(key);
    if (want && p.decalKey === key && p.decal && !p.decal.destroyed) { p.decal.visible = true; continue; }
    if (p.decal && !p.decal.destroyed) p.decal.destroy({ children: true }); p.decal = null; p.decalKey = -1;
    if (want) { p.decal = scarDecal(c, r); p.decalKey = key; p.root.addChildAt(p.decal, p.lift && p.lift.parent === p.root ? p.root.getChildIndex(p.lift) : Math.min(1, p.root.children.length)); }   // always under the art
  }
}
function hideScarDecals() { for (let c = 0; c < R; c++) for (let r = 0; r < H; r++) { const p = B[c][r]; if (p && p.decal && !p.decal.destroyed) p.decal.visible = false; } }
function scarTick() {   // the embers and cracks under every scar breathe (one shared ticker)
  if (!scarMap.size) return; const k = clock / 600;
  for (const e of scarEmbers) { if (e.destroyed) { scarEmbers.delete(e); continue; } e.alpha = 0.35 + 0.35 * Math.sin(k + e._ph); }
  for (const g of scarCracks) { if (g.destroyed) { scarCracks.delete(g); continue; } g.alpha = 0.6 + 0.25 * Math.sin(k * 0.7 + g.parent.parent.x); }
}
// Sun Flight's head start, shown (review 80 #5): before the first free spin the starting fire scars ignite one by one on the board
// (a scorch, a burst and embers on each cell) under a caption, so the bought head start reads before anything drops.
async function headStart(list) {
  if (!list || !list.length) return;
  T('headStart', list.length);
  caption(`HEAD START: ${list.length} FIRE SCARS`);
  const marks = [];
  for (let i = 0; i < list.length; i++) {
    const { col: c, row: r } = list[i], x = cx(c), y = cy(r);
    const m = sprite('scarBurn', CELL * 1.05); m.alpha = 0; m.position.set(x, y); S.under.addChild(m); marks.push(m);
    wait(i * 110).then(() => { tween(m, { alpha: 0.95 }, 180); burstAt(x, y, CELL * 1.6, 'fx-burst', 380, S.under); particles(x, y, 'ember', 6, 60, S.fx); });
  }
  await wait(list.length * 110 + 650); await hold('scar');
  setScars(list);
  await Promise.all(marks.map(m => tween(m, { alpha: 0 }, 260).then(() => m.destroy())));
}
function setScars(list) {   // scars that stay are kept; only gone ones go and new ones come
  const want = new Set((list || []).map(s => s.col * 6 + s.row));
  for (const [k, g] of scarMap) if (!want.has(k)) { g.destroy(); scarMap.delete(k); }
  for (const s of list || []) drawScar(s.col, s.row, s.level || 1);
  refreshScars();
}
async function stepScar(st) {
  caption('EVERY SUN LEAVES A FIRE SCAR: A NEW SUN THERE GROWS BIGGER');
  T('scar', st.cells.length);
  for (const s of st.cells) { drawScar(s.col, s.row, s.level || 1); burstAt(cx(s.col), cy(s.row), CELL * 1.6, 'fx-burst', 380, S.under); particles(cx(s.col), cy(s.row), 'ember', 6, 40); }   // the burst ignites under the symbol, never over its letter (81 #4)
  refreshScars(); await wait(550); await hold('scar');
}

async function playSpin(sp, ctx) {
  T('spin', { kind: sp.kind, index: sp.index, of: sp.of });
  mascotNudge('spin');
  G.chain = 0; G.chainFree = sp.kind === 'free'; G.freeSpin = sp.kind === 'free';
  for (let i = 0; i < sp.steps.length; i++) {
    const st = sp.steps[i];
    if (st.t === 'win') { G.chain += Math.max(1, (st.clusters || []).length); if (chainK() < 1) T('chainFast', G.chain); }
    if (st.t === 'flight' && st.to !== 'survive') {   // free spins: the run flies together; base: a flight no win follows plays short
      const dead = !sp.steps.slice(i + 1).some(x => x.t === 'win');
      if (sp.kind === 'free' || dead) {
        const { run, next } = sp.kind === 'free' ? flightRun(sp.steps, i) : { run: [{ f: st, after: [] }], next: i + 1 };
        if (sp.kind !== 'free') { let j = i + 1; while (j < sp.steps.length && (sp.steps[j].t === 'board' || sp.steps[j].t === 'flood' || (sp.steps[j].t === 'fall' && run[0].after.some(a => a.t === 'flood')))) { run[0].after.push(sp.steps[j]); j++; if (sp.steps[j - 1].t !== 'flood') break; } i = j - 1; }
        else i = next - 1;
        await stepFlightGroup(run, ctx, sp.kind !== 'free' || run.length === 1 && dead);
        continue;
      }
    }
    switch (st.t) {
      case 'drop': await stepDrop(st, sp); break;
      case 'win': await stepWin(st, ctx); break;
      case 'remove': await stepRemove(st); break;
      case 'fall': await stepFall(st); break;
      case 'flight': await stepFlight(st, ctx); break;
      case 'board': resync(st.grid, st.mults, 'board'); break;
      case 'flood': await stepFlood(st, ctx); break;
      case 'scatter': await stepScatter(st, false); break;
      case 'retrigger': await stepScatter(st, true); setLeft(sp.of - sp.index); break;
      case 'scar': await stepScar(st); break;
      case 'max': case 'cap': caption('MAX WIN 15,000x'); await countTo(Math.round(st.total * ctx.bet), 600); break;
      default: T('unknownStep', st.t);
    }
  }
  if (!sp.steps.some(s => s.t === 'win')) caption(sp.kind === 'free' ? 'NO WIN THIS SPIN' : '');
  G.chain = 0;
  showWin(Math.round(sp.total * ctx.bet));
  G.freeSpin = false;
  await wait(sp.kind === 'free' ? 160 : 120);
}

// ---------- round flow (Stake RGS: authenticate, play, end-round) ----------
async function auth() {
  if (REPLAY) return replayBoot();
  const j = await call('/wallet/authenticate');
  const c = j.config || {}, bl = betLevels(c), F = c.jurisdiction || {};
  STATE.balance = j.balance.amount; STATE.levels = bl.levels; STATE.bet = bl.def; STATE.betIdx = Math.max(0, STATE.levels.indexOf(STATE.bet)); STATE.modes = c.betModes || {}; STATE.flags = F;
  try { STATE.prices = (await (await fetch('assets/rules.json')).json()).prices; } catch (e) { T('pricesMissing', String(e)); }
  setAutoDisabled(F.disabledAutoplay);
  G.noSpace = !!F.disabledSpacebar; G.minRound = +F.minimumRoundDuration || 0;
  if (F.disabledBuyFeature) { G.noBuy = true; S.btn.buy.visible = false; S.btn.buy.eventMode = 'none'; }
  if (F.disabledTurbo) { setSpeed(0); S.btn.turbo.visible = false; S.btn.turbo.eventMode = 'none'; }
  refreshHud(); layout();
  if (j.round && j.round.active) {   // an unfinished round plays out after the board is up, at its own bet; the bet stays there afterwards
    const a = +j.round.amount;
    if (a > 0) { if (!STATE.levels.includes(a)) STATE.levels = [...STATE.levels, a].sort((x, y) => x - y); STATE.bet = a; STATE.betIdx = STATE.levels.indexOf(a); refreshHud(); }
    T('resume', { mode: j.round.mode, betID: j.round.betID, bet: STATE.bet }); G.resume = j.round;
  }   // an unfinished round plays out after the board is up
}
// replay: one round from /bet/replay, no wallet call; SPIN plays it (again)
async function replayBoot() {
  const p = replayParams();
  const d = await call(`/bet/replay/${encodeURIComponent(p.game)}/${encodeURIComponent(p.version)}/${encodeURIComponent(p.mode)}/${encodeURIComponent(p.event)}`, null);
  const cost = +d.costMultiplier || ((STATE.prices && +STATE.prices[p.mode]) || (p.mode === 'BUY' ? 100 : 1));
  G.replay = { mode: p.mode, amount: p.amount, payoutMultiplier: +d.payoutMultiplier, payout: Math.round(+d.payoutMultiplier * p.amount), costMultiplier: cost, active: false, state: d.state };
  STATE.balance = 0; STATE.levels = [p.amount]; STATE.bet = p.amount; STATE.betIdx = 0; STATE.modes = { [p.mode]: { cost } };
  setAutoDisabled(true); G.noBuy = true; S.btn.buy.visible = false; S.btn.buy.eventMode = 'none';
  for (const k of ['minus', 'plus', 'turbo']) { S.btn[k].visible = false; S.btn[k].eventMode = 'none'; }   // replay: nothing to bet or speed up
  G.hideBalance = true;   // replay has no wallet: no balance on the HUD
  refreshHud(); layout();
  G.replayText = `REPLAY: ${({ BUY: 'WAX FLIGHT', SUPER: 'SUN FLIGHT', ANTE: 'HUBRIS BET' })[p.mode] || 'BASE GAME'}, bet ${money(p.amount)} x ${cost.toLocaleString('en-US')} = ${money(Math.round(p.amount * cost))}`;
  replayLine(G.replayText + '. Press SPIN to play it.'); T('replay', { mode: p.mode, event: p.event });
}
function onSpin() {
  if (buyOpen() || rulesOpen() || settingsOpen() || autoOpen()) return;
  if (Auto.running) { stopAuto('spin'); if (G.busy) { if (cardWaiting()) cardGo(); else skipNow(); } return; }   // SPIN stops autoplay (and skips)
  if (G.busy) { if (cardWaiting()) cardGo(); else skipNow(); return; }
  if (G.waitArt) return;
  if (G.replay) { showRound(G.replay, G.replay.mode, { replay: true }); return; }
  playRound(spinMode());
}
// ANTE (Hubris Bet): while on, every base spin is played as the ANTE mode at its cost per spin; off when buys are not allowed
function spinMode() { return STATE.ante && !G.noBuy ? 'ANTE' : 'BASE'; }
function setAnte(on) { if (G.busy || G.noBuy) return false; STATE.ante = !!on; T('ante', STATE.ante); refreshHud(); return true; }
// one paid round of any mode: debit, play the book's round record, pay out. The WIN box always shows the round's total so far.
async function playRound(mode) {
  if (G.busy) return null;
  if (mode !== 'BASE' && G.noBuy) return { refused: true };
  const cost = Math.round(STATE.bet * modeCost(mode));   // Engine guideline: check the balance before /wallet/play, never rely on ERR_IPB alone
  if (STATE.balance < cost) { T('playRefused', { mode, why: 'balance', cost, balance: STATE.balance }); caption('NOT ENOUGH BALANCE'); fail({ code: 'ERR_IPB' }); return { refused: true }; }
  setBusy(true); G.skip = false; STATE.win = 0; refreshHud();
  let j;
  try { j = await call('/wallet/play', { mode, amount: STATE.bet }); }
  catch (e) { const code = String(e.code || e.message || e); T('playRefused', { mode, why: code }); caption(code === 'ERR_IPB' ? 'NOT ENOUGH BALANCE' : ''); if (code !== 'ERR_IPB') fail(e); G.skip = false; setBusy(false); return { refused: true }; }
  STATE.balance = j.balance.amount; refreshHud();
  setBusy(false);
  return showRound(j.round, mode, {});
}
// play out one round record: a new paid round, an unfinished round on launch (resume) or a replay (no wallet call)
async function showRound(round, mode, o) {
  if (G.busy) return null;
  let result = { refused: false, bonus: false };
  setBusy(true); G.skip = false; STATE.win = 0; refreshHud();
  const t0 = performance.now();
  try {
    const rec = round.state[0].state, bet = round.amount, ctx = { bet, mode }, payout = round.payout != null ? round.payout : Math.round(round.payoutMultiplier * bet);
    result.bonus = rec.spins.some(sp => sp.kind === 'free');
    // a round that shows late art (Wax Flight, a win tier, He Survives) has it loaded and on the GPU before anything moves
    if (result.bonus) { await needLate('bonus'); bakeScarArt(); }
    else if (tierOf(rec.win) || rec.spins.some(sp => sp.steps.some(s => s.to === 'survive'))) await needLate('round', [...TIER_ART, 't-survives']);
    if (o.replay) replayLine(G.replayText);
    if (o.resume) caption('FINISHING YOUR LAST ROUND');
    T('round', { mode, pay: round.payoutMultiplier, spins: rec.spins.length, resume: !!o.resume, replay: !!o.replay });
    if ((mode === 'BUY' || mode === 'SUPER') && !o.resume && rec.spins[0]?.kind === 'free') await preSpin(mode, rec.bonus ? rec.bonus.spins : rec.spins[0].of);
    for (const sp of rec.spins) {
      if (sp.kind === 'free' && !bonusState.active) await enterBonus(rec.bonus ? rec.bonus.spins : sp.of, mode);
      if (sp.kind === 'free') {   // The spin's own snapshot always wins, including an empty list.
        G.skip = false; setLeft(sp.of - sp.index);
        const sc = sp.scars ?? (sp.index === 1 ? rec.bonus?.scars : null);
        if (sp.index === 1 && mode === 'SUPER' && !o.resume && sc && sc.length) await headStart(sc);
        setScars(sc);
      }
      await playSpin(sp, ctx);
    }
    showWin(Math.round(rec.win * bet));
    await clearSuns();
    if (bonusState.active) { caption(''); await exitBonus(rec.win, bet); setScars([]); releaseBonusArt(); }   // no bonus caption carries into base
    else if (tierOf(rec.win)) { mascot('cheer'); { const held = STATE.win; await showTier(rec.win, bet, v => { if (v > held) showWin(v, true); }); } showWin(Math.round(rec.win * bet)); }   // the HUD WIN never goes back: it holds what the tumbles counted and only moves if the plaque passes it (review 80 #1)   // the HUD WIN follows the plaque's count (no early total behind the veil)
    if (S.lines.children.length || S.labels.children.length) { pulseOff(true); S.lines.removeChildren().forEach(g => g.destroy({ children: true })); S.labels.removeChildren().forEach(g => g.destroy({ children: true })); }   // a capped round ends on its win step (no remove step): its comets and pay badges go here
    if (G.minRound) { const left = G.minRound * 1000 - (performance.now() - t0); if (left > 0) await new Promise(r => setTimeout(r, left)); }
    if (round.active && !o.replay) { const e = await call('/wallet/end-round'); STATE.balance = e.balance.amount; }
    STATE.win = payout; refreshHud();
    caption(payout ? `ROUND WIN ${money(payout)}` : '');
    if (o.replay) replayLine(`${G.replayText}. WIN ${money(payout)} (${round.payoutMultiplier.toLocaleString('en-US', { maximumFractionDigits: 2 })}x). Press SPIN to play it again.`);
    T('roundEnd', { mode, pay: round.payoutMultiplier, win: payout, record: Math.round(rec.win * bet), shown: STATE.win, balance: STATE.balance, resume: !!o.resume, replay: !!o.replay });
  } catch (e) { console.error(e); T('error', String(e.code || e.message || e)); result.refused = true; fail(e); }
  G.skip = false; setBusy(false);
  return result;
}

// ---------- debug surface for tests ----------
let frames = 0, fpsT = performance.now(), fps = 60; const fpsLog = [];
window.__hubris = {
  trace, audio, rects: () => JSON.parse(JSON.stringify(RECTS)), get busy() { return G.busy; }, get fps() { return fps; }, fpsLog,
  showHud: visible => { S.hud.visible = !!visible; },
  closeIntro, introOpen, spin: () => { closeIntro(); onSpin(); return true; }, turbo: v => { setSpeed(v === 2 ? 2 : v ? 1 : 0); }, get speed() { return lvl(); }, state: STATE,
  buy: m => { closeIntro(); buyNow(m || 'BUY'); return true; }, rules: () => { openRules(); return true; }, closeRules: () => { const b = document.querySelector('#hb-rules .hb-close'); if (b) b.click(); return true; },
  settings: () => { openSettings(); return true; }, closeSettings: () => { const b = document.querySelector('#hb-set .hs-close'); if (b) b.click(); return true; },
  openBuy: () => openBuyLate().then(() => true), closeBuy: () => { closeBuy(); return true; }, tap: () => { if (cardWaiting()) cardGo(); else skipNow(); },
  advance: async ms => { G.stepping = true; for (let t = 0; t < ms; t += 16) { stepTweens(Math.min(16, ms - t)); await new Promise(r => setTimeout(r, 0)); } G.stepping = false; return true; },
  moneyText: u => money(u),
  openAuto: () => { openAuto(); return true; }, closeAuto: () => { closeAuto(); return true; }, auto: () => ({ running: Auto.running, left: Auto.left, disabled: Auto.disabled, visible: !!(S.btn.auto && S.btn.auto.visible) }),
  autoStart: n => { closeIntro(); startAutoplay(n); return true; }, ante: on => setAnte(on), hudVis: () => ({ minus: S.btn.minus.visible, plus: S.btn.plus.visible, turbo: S.btn.turbo.visible, balance: S.nums.balance.visible }),   // tests/new-modes.js: Hubris Bet on/off
  symLab: state => {   // tests/symbol-strip.js: rest = lab board, land / win / pop play on every piece; time moves via advance()
    G.manual = true; const row = [[0, 1, 2, 3, 4, 9], [10, SUNW, 5, 6, 7, 8]];
    if (state === 'rest') { for (let c = 0; c < R; c++) for (let r = 0; r < H; r++) { freePiece(B[c][r]); put(makePiece(row[r % 2][c], 5), c, r); } return true; }
    for (let c = 0; c < R; c++) for (let r = 0; r < H; r++) { const p = B[c][r]; if (!p) continue;
      if (state === 'land') { p.root.y = cy(r) - 160; fallTo(p, cy(r), 260); } else if (state === 'win') pulseOn(p); else if (state === 'pop') popOut(p); }
    return true; },
  frameFace: (who, state) => { frameFace(who, state, true); return true; },   // tests: force a frame face (null = idle)
  faces: () => ({ frame: { ...FF.st }, rigs: B.flat().filter(p => p && p.rig && p.rig._F).map(p => ({ sym: SYM_IDS[p.sym], face: p.rig._face || 'idle' })) }),
  bonus: () => ({ active: bonusState.active, left: bonusState.left }), meshes: () => B.flat().filter(p => p && p.rig).length, particles: () => liveFx,
};
main().then(() => {
  fpsT = performance.now(); frames = 0;
  app.ticker.add(() => { frames++; const now = performance.now(); if (now - fpsT >= 500) { fps = Math.round(frames * 1000 / (now - fpsT)); loadWatch(fps); fpsLog.push({ t: Math.round(now), fps, busy: G.busy }); if (fpsLog.length > 600) fpsLog.shift(); frames = 0; fpsT = now; } });
}).catch(e => { console.error(e); T('fatal', String(e && e.message || e)); fail(e); });
