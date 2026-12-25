// HUBRIS (Hooligans Studios). Every outcome and its sequence come from the RGS.
// The opening flight wave precedes clusters. The 6×6 board plays exactly the server snapshots.
// A roamer persists through waves and removals. Other Sun wilds wash or burn after use.
// PixiJS 8 (vendor/pixi.min.mjs) + Rigby2D's own PixiJS runtime (vendor/rigby-pixi.mjs) for the symbol idles, the mascot and the
// Engine wallet and replay share the same record interpreter.
import * as PIXI from '../vendor/pixi.min.mjs';
import { rigbyPixi } from '../vendor/rigby-pixi.mjs';
const { loadRigby, RigbySkeleton } = rigbyPixi(PIXI);
import { initKit, stepParticles, cardWaiting, cardGo, burst } from './fxkit.js';
import { initBonus, bonusState, enterBonus, exitBonus, setLeft, prewarmCard, loadSunArt, loadHiddenArt } from './bonus.js';
import { initScene } from './scene.js';
import { initAuto, openAuto, autoOpen, closeAuto, stopAuto, setAutoDisabled, Auto, startAuto as startAutoplay } from './autoplay.js';
import { initBuy, openBuy, buyOpen, closeBuy } from './buy.js';
import { initWinTier, showTier, tierOf } from './wintier.js';
import { initBells, countFrame, countBand, readoutPunch, readoutAt, coinFly, coinBurst, flash as bellFlash } from './bells.js';
import { initPlate, placePlateLaptop, placePlatePhone, teasing } from './plate.js';
import { initRules, openRules, rulesOpen } from './rules.js';
import { initSettings, openSettings, settingsOpen, toggleVolume } from './settings.js';
import { showIntro, closeIntro, introOpen } from './intro.js';
import { carvedTexture, inscription as cutLetter } from './lettering.js';
import { audio, initAudio, onTrace } from './audio.js';   // sound: most cues come from the trace (onTrace)

// ---------- params, trace ----------
const Q = new URLSearchParams(location.search);
import { RGS_BASE, REPLAY, ApiError, fail, showError, errText, betLevels, replayParams, replayLine, rulesExtra } from './stake.js';   // Stake Engine launch: rgs_url, errors, bet levels, replay
const RGS = RGS_BASE, SID = Q.get('sessionID');
import { money as fmtMoney, balanceMoney, setLocale, SOCIAL, socialText, socialize } from './locale.js';   // currency table + Stake.US social wording
const SPEED = 1; let ready = false;
const API = 1e6;
const trace = [];
const DEBUG = false;
const T = (ev, data) => { if (ev !== 'uiSound') window.__SC.beat(ev + ' ' + (ev === 'roundEnd' ? data.win : '')); if (DEBUG) console.log('T', ev, JSON.stringify(data)); trace.push({ t: Math.round(performance.now()), ev, data }); if (trace.length > 1500) trace.shift(); try { onTrace(ev, data); } catch (e) { console.warn('audio', e); }
  if (G.freeSpin && BONUS_EVT.has(ev) && S.board && performance.now() - audio.lastEvt < 8) { const r = RECTS.well; if (r) bellFlash(r.x + r.w / 2, r.y + r.h / 2, r.w * 0.9, 300, 0xffe9b0, 0.35); } };
const BONUS_EVT = new Set(['retrigger', 'scar', 'multApply', 'sunLand', 'flood', 'sunShatter']);

// ---------- server ----------
async function call(path, body) {
  if (!RGS || (REPLAY ? body !== null : !SID || body === null)) throw new ApiError('ERR_LAUNCH', 0);
  const get = body === null, signal = AbortSignal.timeout ? AbortSignal.timeout(20000) : undefined; let r;
  try { r = await fetch(RGS + path, get ? { signal, credentials: 'omit', redirect: 'error' } : { signal, credentials: 'omit', redirect: 'error', method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ sessionID: SID }, body || {})) }); }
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
const ASTRA_ART = id => /^(h[1-5]-|l[1-4]-|w-wild$)/.test(id);
const GRADED = id => /^(h[1-5]|l[1-4]|s-scatter|w-wild)/.test(id);   // seller pass: the colour-graded sheets (tools/seller-grade.py)
const SYM_IDS = ['h1-helmet', 'h2-wing', 'h3-labyrinth', 'h4-amphora', 'h5-wreath', 'l1-A', 'l2-K', 'l3-Q', 'l4-J', 'w-wild', 's-scatter'];
const DISC = 10, SUNW = 12;
const UI = ['slab-blank', 'w-balance', 'w-win', 'w-bet', 't-sun', 't-sea', 'logo-small', 't-back'];   // logo-small: the logo with its H hot spot toned down (79-fresh-review-v9 #11)
const KEYS = ['spin', 'buy', 'auto', 'turbo', 'turbo-off', 'turbo2', 'settings', 'info', 'sound', 'muted', 'minus', 'plus'];   // the HUD keys: Time's Up's Carved Slab set in HUBRIS colours (tools/make-keys.py)
const LATE_UI = ['t-survives', 't-freespins', 't-totalwin', 't-bigwin', 't-waxflight', 't-megawin', 't-epicwin', 't-maxwin', 't-magma', 't-enigma', 't-taptostart', 't-spinsleft', 't-spinleft', 't-buy', 't-bonusbuy'];
const LATE_BONUS = ['banner', 'bg-wax', 'bg-wax-full'];
const BONUS_ONLY = ['bg-wax-full', 't-waxflight', 't-taptostart', 't-freespins', 't-spinsleft', 't-spinleft', 't-totalwin'];   // GPU copies dropped after each Wax Flight
const GLYPHS = { '0': 'd-0', '1': 'd-1', '2': 'd-2', '3': 'd-3', '4': 'd-4', '5': 'd-5', '6': 'd-6', '7': 'd-7', '8': 'd-8', '9': 'd-9', '$': 'd-dollar', 'x': 'd-x', '.': 'd-dot', ',': 'd-comma' };
const FXF = ['fire.jpg', 'sundisc.webp', 'flame.webp', 'burst.webp', 'ember.webp', 'crest.webp', 'splash.webp', 'feather.webp', 'spray.webp', 'sea-body.webp', 'sea-capA.webp', 'sea-capB.webp'];
const tex = {}, rigData = {};
let META, BMETA, FART, FFX = {};   // FFX: the frame's Sun and Sea face overlays (assets/ui/faces.json, tools/add-faces.py)
// smaller copies (tools/make-sizes.py, <name>@<k>x: same logical size, fewer pixels) where the screen can never show the full one:
// up to 2000 x 1200 device pixels (phones at the 2x cap, 1080p laptops). Bigger screens load the full images.
const PHONE = navigator.maxTouchPoints > 0 && Math.min(screen.width, screen.height) < 700;
const RES = Math.min(window.devicePixelRatio || 1, 2);
const LOWRES = Q.get('fullres') !== '1' && Math.max(screen.width, screen.height) * RES <= 2000 && Math.min(screen.width, screen.height) * RES <= 1200;
const SIZED = { 'bg-land': 0.72, 'bg-port': 0.72, frame: 0.5, 'logo-small': 0.5,
  't-spinsleft': 0.5, 't-spinleft': 0.5, 't-taptostart': 0.5, 't-freespins': 0.5, 't-waxflight': 0.5, 't-buy': 0.5, 't-bonusbuy': 0.5 };   // lettering shown at a third of its size or less
function uiUrl(n) {
  if (n==='t-enigma'||n==='t-magma') return 'assets/ui/'+n+'.png';
  const k = LOWRES && SIZED[n], file = n === 'frame' ? 'frame-lit' : n === 'logo-small' ? 'logo-clean' : n;   // frame-lit: tools/cut-frame-lit.py; logo-clean: art/claude-polish/logo-clean (81 #2)
  return `assets/ui/${file}${k ? `@${k}x` : ''}.${n.startsWith('bg-') ? 'jpg' : 'webp'}`;
}
// Every image is drawn far below its own size somewhere (digits, the mascot, symbols on a phone). Without smaller copies on the GPU the
// edges came out jagged (the review's "low quality assets"), so each loaded image gets its mipmaps. Canvas and render textures are untouched.
{ const load = PIXI.Assets.load.bind(PIXI.Assets), mip = t => { const q = t && t.source; if (q && q.resource && !q._mip) { q._mip = true; q.autoGenerateMipmaps = true; q.style.mipmapFilter = 'linear'; } return t; };
  PIXI.Assets.load = (...a) => load(...a).then(t => { if (t && t.source) mip(t); else if (t && typeof t === 'object') for (const k of Object.keys(t)) mip(t[k]); return t; }); }
const texLoads = {};
function loadTex(key, url) {   // one load per key; a failed load can be tried again
  return texLoads[key] || (texLoads[key] = PIXI.Assets.load(url).then(t => {
    // Resolve the distant paintings once, at a lower spatial frequency than
    // the reels. This removes the canvas weave without a live blur pass.
    if (key === 'bg-wax' || key === 'bg-land' || key === 'bg-port') {
      const scale = Math.min(1, (key === 'bg-wax' ? 900 : 1300) / Math.max(t.width, t.height));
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
  // v12 frame (tools/cut-v12.py): whole paintings, never cut into strips. Sun and Sea sit on the well's centre line, the Sun's chin on its top edge.
  FART = await (await fetch('assets/frame/frame.json')).json();
  { const mid = (META.frameWell[0] + META.frameWell[2]) / 2; META.sun = [737, 720]; META.sunAt = [mid - 368.5, 0]; META.sea = [1040, 352]; META.seaAt = [mid - 520, 1478]; META.frame[1] = 1840;
    FFX = {}; for (const who of ['sun', 'sea']) { const A = FART[who], z = META[who][0] / A.size[0], at = META[who + 'At']; for (const v of who === 'sun' ? ['land', 'burn', 'blink'] : ['land', 'survive', 'blink']) FFX[who + '-' + v] = [at[0] + A.face[0] * z, at[1] + A.face[1] * z, A.face[2] * z, A.face[3] * z]; } }
  const list = [];
  for (const k of Object.keys(FFX)) list.push(['face-' + k, `assets/frame/face-${k}.webp`]);
  for (const k of ['body', 'slim', 'sun', 'sea', 'plate']) list.push(['fr-' + k, `assets/frame/${k}.webp`]);
  for (const n of UI) list.push([n, uiUrl(n)]);
  for (const n of KEYS) list.push(['btn-' + n, `assets/keys/key-${n}.webp`]);
  const bg0 = bgKey(isPortrait(window.innerWidth || 16, window.innerHeight || 9)); list.push([bg0, uiUrl(bg0)]);
  for (const g of Object.values(GLYPHS)) list.push([g, `assets/ui/${g}.webp`]);
  for (const s of SYM_IDS) list.push(['still-' + s, ASTRA_ART(s) ? 'assets/sym/' + s + '-astra.png' : GRADED(s) && !/^[sw]-/.test(s) ? `assets/sym/${s}-g.jpg` : `assets/sym/${s}.jpg`]);
  for (const f of FXF) list.push(['fx-' + f.split('.')[0], 'assets/fx/' + f]);
  list.push(['ground', 'assets/sym/ground.jpg']);
  const rigs = [...SYM_IDS, 'mascot', 'flight'];
  let done = 0; const total = list.length + rigs.length + 1;
  const tick = () => { done++; bar.style.width = Math.round(done / total * 100) + '%'; };
  await Promise.all(list.map(async ([k, u]) => { await loadTex(k, u); tick(); }));
  try { await Promise.all(['700 20px HubrisTitle', '700 20px HubrisBody'].map(f => document.fonts.load(f))); } catch (e) { T('fontErr', String(e && e.message || e)); }
  tick();
  await Promise.all(rigs.map(async id => {   // a rig that will not load falls back to its still and says so
    try { rigData[id] = await loadRigby(`assets/rigs/${id}/${id}.json`, `assets/rigs/${id}/${id}${GRADED(id) ? '-g' : ''}.atlas`); }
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
function idleBake() { requestAnimationFrame(() => { if (G.busy) { setTimeout(idleBake, 500); return; } try { prewarmCard(); } catch (e) { T('bakeErr', String(e && e.message || e)); } }); }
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
const TIER_ART = ['banner', 't-bigwin', 't-megawin', 't-epicwin', 't-magma', 't-enigma', 't-maxwin'];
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
const pace = () => PACE[lvl()] / SPEED * (G.skip ? 0.001 : 1) * chainK() * (G.freeSpin ? FREE_K : 1);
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
function skipNow() { if (G.noSkip) return; if (G.busy) window.__SC.slam(); }
window.__SC.game = { state: () => !ready || introOpen() || rulesOpen() || settingsOpen() || buyOpen() || autoOpen() || Auto.running || document.querySelector('#hb-err.on') ? 'blocked' : G.busy ? (cardWaiting() && !window.__counting ? 'wait' : 'busy') : 'idle', spin: () => onSpin(), disabled: () => !!(G.noSpace || (G.noSkip && G.busy)) };
async function hold() {}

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
    if (ASTRA_ART(id)) { tex['kstill-' + id] = tex['still-' + id]; continue; }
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
  tex.thread = canvasTex(8, 32, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, 'rgba(255,255,255,0)'); r.addColorStop(0.5, 'rgba(255,255,255,1)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
  tex.ring = canvasTex(256, 256, g => { const r = g.createRadialGradient(128, 128, 88, 128, 128, 126); r.addColorStop(0, 'rgba(255,200,110,0)'); r.addColorStop(0.55, 'rgba(255,236,190,0.95)'); r.addColorStop(0.8, 'rgba(255,150,60,0.5)'); r.addColorStop(1, 'rgba(255,120,40,0)'); g.fillStyle = r; g.fillRect(0, 0, 256, 256); });
  tex.scorch = canvasTex(128, 128, g => { const r = g.createRadialGradient(64, 64, 4, 64, 64, 62); r.addColorStop(0, 'rgba(10,4,2,0.95)'); r.addColorStop(0.45, 'rgba(40,14,4,0.8)'); r.addColorStop(0.75, 'rgba(90,30,8,0.35)'); r.addColorStop(1, 'rgba(60,20,6,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });   // no drawn spokes: they read as a wheel stamped on the cell
  // the fire scar's burn (81-fresh-review #4): the same dark scorch with no lines through its middle, so nothing bright sits in a
  // letter's counters and reads as drawn over it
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
  const [launch] = await Promise.all([REPLAY ? null : call('/wallet/authenticate'), loadAll()]);
  if (launch) setLocale(launch.balance?.currency, launch.config?.jurisdiction?.socialCasino);
  makeTiles();
  initModules();
  // The opaque loader stays over the board until the splash is up (or auth is done when there is no splash): no $0.00 board flash.
  // The canvas composites under it meanwhile, so its first visible frame does not stall the splash entrance.
  document.body.appendChild(app.canvas);
  const reveal = () => { const boot = document.getElementById('boot'); if (boot) { boot.classList.add('out'); setTimeout(() => boot.remove(), 340); } };
  app.ticker.add(t => stepTweens(window.__SC.fast ? Math.min(300, t.elapsedMS) : t.deltaMS)); app.ticker.add(fxTick); app.ticker.add(scarTick); app.ticker.add(t => stepParticles(t.deltaMS)); app.ticker.add(t => frameBlinkTick(t.deltaMS));
  buildScene();
  initBonus(X); initAuto(X); initScene(X); initPlate(X); initRules(X); initSettings(X);
  layout();
  prewarmAll();
  openingBoard();
  watchResize();
  window.addEventListener('keydown', e => {
    if (e.defaultPrevented || introOpen() || e.code !== 'Space' || document.querySelector('#hb-err.on') || e.target?.closest?.('input,button,summary')) return;
    if (e.repeat || G.noSpace) { e.preventDefault(); return; }
    if (rulesOpen() || settingsOpen() || buyOpen()) return;
    e.preventDefault();
    if (!autoOpen()) onSpin();
  });
  const ident = playIdent();
  try { await auth(launch); }
  catch (e) { reveal(); T('launchError', String(e && (e.code || e.message) || e)); showError(errText(e), false); return; }
  await ident;
  if (!REPLAY && !G.resume && Q.get('intro') !== '0') await showIntro(X);   // resolves once its art is decoded and it is mounted
  reveal();
  ready = true; T('ready');
  // the bonus and Wax Flight art and the sound files, in the background; after the splash entrance so its motion is not starved
  (introOpen() && X.introEntered || Promise.resolve()).then(() => setTimeout(() => { lateArt(); readyGo(); }, 0));
  if (G.resume) {
    const r = G.resume; G.resume = null;
    await showRound(r, r.mode || 'BASE', { resume: true });
    if (!STATE.levels.includes(STATE.bet)) { STATE.bet = STATE.levels[STATE.betIdx]; refreshHud(); }
  }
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
function frameGeometry(cs, crest, thin = 1) {
  const [fw, fh] = META.frame, [wx0, wy0, wx1, wy1] = META.frameWell, span = 600 / (wx1 - wx0), k = span * crest;
  const left = wx0 * span * cs, right = (fw - wx1) * span * cs, top = wy0 * k, bottom = (fh - wy1) * k;
  const faceX = x => 300 + (x - (wx0 + wx1) / 2) * k;
  // the carved frame on laptops, the slim moulding on phones; rails keep their own thickness, whatever the Sun's size
  const slim = cs < 0.5, rail = slim ? Math.max(left, 32) : 100 * thin, sill = slim ? rail : 76 * thin;
  return { k, cs, slim, rail, sill, left, right, top, bottom, faceX, w: left + 600 + right, h: top + 600 + bottom, wellX: left, wellY: top, stoneTop: top - rail, stoneBottom: top + 600 + sill };
}
function buildFrame(cs, crest, thin = 1) {
  const f = S.frame; f.removeChildren().forEach(s => s.destroy({ texture: !!s._frameCut }));
  const wy1 = META.frameWell[3], g = frameGeometry(cs, crest, thin), key = g.slim ? 'slim' : 'body', A = FART[key], t = tex['fr-' + key];
  // one painting in nine parts that share their edges, so every moulding runs on unbroken; nothing is repeated or flipped
  const xs = [0, A.open[0], A.open[2], A.size[0]], ys = [0, A.open[1], A.open[3], A.size[1]];
  const tx = [0, g.left, g.left + 600, g.w], ty = [g.stoneTop, g.top, g.top + 600, g.stoneBottom];
  for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) {
    if (i === 1 && j === 1) continue;
    const s = new PIXI.Sprite(new PIXI.Texture({ source: t.source, frame: new PIXI.Rectangle(xs[i], ys[j], xs[i + 1] - xs[i], ys[j + 1] - ys[j]) })); s._frameCut = true;
    s.position.set(tx[i], ty[j]); s.width = tx[i + 1] - tx[i] + (i < 2 ? 0.4 : 0); s.height = ty[j + 1] - ty[j] + (j < 2 ? 0.4 : 0); f.addChild(s);
  }
  for (const who of ['sun', 'sea']) {
    const s = new PIXI.Sprite(tex['fr-' + who]), at = META[who + 'At'], z = META[who];
    s.position.set(g.left + g.faceX(at[0]), who === 'sun' ? 0 : g.top + 600 + (at[1] - wy1) * g.k); s.width = z[0] * g.k; s.height = z[1] * g.k; f.addChild(s);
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
    // a recess lit by its two gods: warm from the Sun above, sea green from below, columns parted by a soft groove, the frame's shadow round the edge
    const pool = (x, y, r, c0) => { const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, c0); q.addColorStop(1, c0.replace(/[\d.]+\)$/, '0)')); g.fillStyle = q; g.fillRect(0, 0, w, h); };
    pool(300, -40, 470, 'rgba(150,74,26,0.34)'); pool(300, 650, 430, 'rgba(24,92,98,0.34)');
    for (let x = 100; x < w; x += 100) { const q = g.createLinearGradient(x - 9, 0, x + 9, 0); q.addColorStop(0, 'rgba(0,0,0,0)'); q.addColorStop(0.5, 'rgba(0,0,0,0.3)'); q.addColorStop(0.56, 'rgba(255,214,160,0.05)'); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(x - 9, 0, 18, h); }
    const edge = (x0, y0, x1, y1, a) => { const q = g.createLinearGradient(x0, y0, x1, y1); q.addColorStop(0, `rgba(0,0,0,${a})`); q.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = q; g.fillRect(0, 0, w, h); };
    edge(0, 0, 0, 46, 0.7); edge(0, 0, 34, 0, 0.6); edge(w, 0, w - 34, 0, 0.6); edge(0, h, 0, h - 22, 0.45);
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
  'w-wild': { slot: 'face', idle: null, land: null, win: null, blink: 'face_blink' },
  's-scatter': { slot: 'face', idle: 'face', land: 'face_land', win: 'face_win', blink: 'face_blink' },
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
const SYM_SIZE = { 's-scatter': 1.24, 'w-wild': 1.09, 'l1-A': 1.0, 'l2-K': 1.0, 'l3-Q': 1.0, 'l4-J': 1.0 };   // seller pass: the lows sit at about 88% so the premiums lead   // the scatter lost the dark disc behind its rays and the wild its halo: the art itself fills the cell
function takeRig(sym) {
  const key = SYM_IDS[sym]; if (!rigData[key]) return null;
  const pool = rigPool[key] || (rigPool[key] = []);
  const sk = pool.pop() || new RigbySkeleton(rigData[key], { animation: 'idle', ticker: app.ticker });
  if (sk._tick !== idleTick) { sk.autoUpdate = false; sk._tick = idleTick; }   // the runtime adds this._tick to the ticker on attach
  if (!sk._offHook) hookOffsets(sk);
  if (sk._F === undefined) { const F = RIG_FACE[key], slots = sk.skeleton.slots.map(s => s.name);
    sk._F = F ? Object.assign({ i: slots.indexOf(F.slot), offI: F.off ? Object.fromEntries(Object.entries(F.off).map(([k, v]) => [k, v.map(n => slots.indexOf(n)).filter(i => i >= 0)])) : null }, F) : null; }
  sk._face = null; sk._off = null; sk._sym = key; sk._acc = Math.random() * IDLE_MS; sk.autoUpdate = true; sk.scale.set(TILE / 512 * (ASTRA_ART(key) ? 1 : (SYM_SIZE[key] || 1.14))); sk.timeScale = 1; sk.alpha = 1;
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
  const xs = carved('x', H0 * 0.7), ds = carved(String(mult), H0);
  const xw = xs.children[8]._w, dw = ds.children[8]._w, gap = H0 * 0.02, W = xw + gap + dw;
  xs.position.set(-W / 2 + xw / 2, H0 * 0.27 - H0 / 2); ds.position.set(-W / 2 + xw + gap + dw / 2, -H0 / 2);
  c.addChild(xs, ds);
  const k = Math.min(SUN_CAP / H0, 2 * rIn / Math.hypot(W, H0));
  const sh = sprite('shade'); sh.width = sh.height = 2 * rIn / k * 0.95; sh.alpha = 0.22; c.addChildAt(sh, 0);   // darkens the disc's lit top under the number
  c.scale.set(k); return c;
}
// the bronze middle of the sun disc art (fx/sundisc, centre 129,129 and radius 55 of 256 with its gold ring), cut round once, so the
// disc can be drawn bigger than the flames around it
let sunCoreT = null;
function sunCoreTex() {
  if (sunCoreT) return sunCoreT;
  const src = tex['fx-sundisc'].source.resource, k = (src.width || 256) / 256, r = 55 * k, n = Math.ceil(r * 2);
  sunCoreT = canvasTex(n, n, g => { g.beginPath(); g.arc(n / 2, n / 2, r - 0.5, 0, Math.PI * 2); g.clip(); g.drawImage(src, 129 * k - n / 2, 129 * k - n / 2, n, n, 0, 0, n, n);
    // molten, not a black ball: the number is the prize and has to glow on the board. The painted gold ring (outer 13%) stays
    const m = g.createRadialGradient(n * 0.5, n * 0.5, 0, n * 0.5, n * 0.5, n * 0.44);
    m.addColorStop(0, '#8a1f06'); m.addColorStop(0.5, '#b8390a'); m.addColorStop(0.82, '#f08a1e'); m.addColorStop(1, '#ffd06a');
    g.globalAlpha = 0.92; g.fillStyle = m; g.beginPath(); g.arc(n / 2, n / 2, n * 0.435, 0, Math.PI * 2); g.fill(); g.globalAlpha = 1; });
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
  S.under.tint = tint;
}
function undim() { S.under.tint = 0xffffff; for (let c = 0; c < R; c++) for (let r = 0; r < H; r++) if (B[c][r]) B[c][r].root.tint = 0xffffff; }

// ---------- symbol moments: LAND and WIN per symbol (Yokai polish check, studio notes) ----------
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
// The BAAAAB rigs carry their own size-specific joint actions.
const twin = (p, a, b, rot) => { bone(p, a, rot); bone(p, b, -rot); };
// each: land(p, t seconds, k strength), land ms, win(p, u 0..1 of one cycle), win cycle ms
const MOTION = {
  'h1-helmet': { ms: 700, cyc: 1200,
    land: (p,t,k)=>{squash(p,t,.074*k,3.2,7);bone(p,'crest',lag(t,.025,4.1*k,2.5,5));bone(p,'lock',lag(t,.076,12*k,2.15,5));bone(p,'temple',lag(t,.046,-14*k,2.6,5));},
    win: (p,u)=>{const b=BUMP(u),f=Math.sin(Math.PI*Math.min(1,u*1.62))**2;artPose(p,1+.032*b,1+.032*b,-3.8*b,-4*b);bone(p,'crest',-2.8*f);bone(p,'lock',8*S1(u)*b);bone(p,'temple',-11*f+3*BUMP(u*2));}},
  'h2-wing': { ms: 800, cyc: 1000,
    land: (p,t,k)=>{squash(p,t,.042*k,3.4,7);bone(p,'inner',lag(t,.021,-8*k,2.3,5));bone(p,'middle',lag(t,.06,-4.4*k,2.3,5));bone(p,'outer',lag(t,.088,-4.3*k,2.5,5));bone(p,'wax_long',lag(t,.13,15*k,2.1,5));bone(p,'wax_short',lag(t,.103,13*k,2,5));},
    win: (p,u)=>{const b=BUMP(u);artPose(p,1,1,2.4*S1(u),-3*b);bone(p,'inner',-4*b+3*S1(u));bone(p,'middle',4.3*b);bone(p,'outer',3.6*b+1.6*BUMP(u*2));bone(p,'wax_long',9*S1(u,.7)*b);bone(p,'wax_short',-6*S1(u,.9)*b);}},
  'h3-labyrinth': { ms:750,cyc:1400,
    land:(p,t,k)=>{squash(p,t,.065*k,3.6,8);bone(p,'track',lag(t,.024,22*k,1.95,5));bone(p,'bull',0,1+Math.max(0,lag(t,0,.17,1.6,4)));},
    win:(p,u)=>{const b=BUMP(u),a=Math.min(1,u/.38),c=Math.min(1,Math.max(0,(u-.64)/.36));artPose(p,1+.03*b,1+.03*b,0,-2*b);bone(p,'track',-90*(a*a*(3-2*a)-c*c*(3-2*c))+3*S1(u*3)*b);bone(p,'bull',2*S1(u)*b,1+.21*b);}},
  'h4-amphora': {ms:900,cyc:1300,
    land:(p,t,k)=>{const v=dmp(t,3.4,8)*.045*k;artPose(p,1-v,1+v*.5,lag(t,0,6.7*k,2,5));bone(p,'figwing',lag(t,.079,14*k,2.15,5));bone(p,'glaze',0,1+Math.max(0,lag(t,.03,.42,1.75,4)));},
    win:(p,u)=>{const b=BUMP(u);artPose(p,1+.018*b,1,4.2*S1(u),-4*b);bone(p,'figwing',-19*BUMP(u*2)+2.2*S1(u));bone(p,'glaze',0,1+.52*b);}},
  'h5-wreath': {ms:850,cyc:1250,
    land:(p,t,k)=>{squash(p,t,.058*k,3,6);twin(p,'left','right',lag(t,.027,7.4*k,2.4,5));bone(p,'tail_l',lag(t,.1,18*k,2.05,4.5));bone(p,'tail_r',lag(t,.13,-17*k,2.03,4.6));},
    win:(p,u)=>{const b=BUMP(u);artPose(p,1+.035*b,1+.025*b,0,-3*b);twin(p,'left','right',5.8*b-2.1*S1(2*u)*b);bone(p,'tail_l',13*S1(2*u,.6)*b);bone(p,'tail_r',-12*S1(2*u,1.1)*b);}},
  'w-wild': {ms:850,cyc:1100,
    land:(p,t,k)=>{squash(p,t,.078*k,2.65,6);bone(p,'head',lag(t,.01,-7*k,2.4,5));bone(p,'curls',lag(t,.086,8*k,2.25,4.9));bone(p,'wing',lag(t,.055,9*k,2.16,4.5));},
    win:(p,u)=>{const b=BUMP(u),g=Math.sin(Math.PI*Math.min(1,u*1.36))**2;artPose(p,1+.03*b,1,-1.8*b,-5*b);bone(p,'head',5.3*g,1+.074*g);bone(p,'curls',6*S1(u*2)*b);bone(p,'wing',-11.8*b+2*S1(u*2)*b);}},
  's-scatter': { ms: 900, cyc: 1600,   // the sun disc slams in and rolls to a stop; the rays and face catch up after
    land: (p, t, k) => { squash(p, t, 0.1 * k, 3, 6); bone(p, 'disc', lag(t, 0, 20 * k, 1.2, 3.5)); bone(p, 'rays', lag(t, 0.05, -15 * k, 1.4, 3.5)); bone(p, 'face', lag(t, 0.08, 6 * k, 2.4, 5)); },
    win: (p, u) => { const b = BUMP(u); artPose(p, 1 + 0.06 * b, 1 + 0.06 * b); bone(p, 'rays', 25 * S1(u), 1 + 0.12 * b); bone(p, 'face', 5 * S1(u * 2)); bone(p, 'heat', 0, 1 + 0.15 * b); } },
  sun: { ms: 700, cyc: 1200,   // the Sun multiplier: the disc squashes and its number pops; the fire plate and rim stay
    land: (p, t, k) => { squash(p, t, 0.1 * k, 3, 6); if (p.badge && !p.badge.destroyed) p.badge.scale.set(p.badge._s * (1 + lag(t, 0.05, 0.1 * k, 2, 5))); },
    win: (p, u) => { const b = BUMP(u); artPose(p, 1 + 0.08 * b, 1 + 0.08 * b); if (p.badge && !p.badge.destroyed) p.badge.scale.set(p.badge._s * (1 + 0.1 * BUMP(u + 0.25))); } },
  low: { ms: 520, cyc: 1000,   // A K Q J: cut stone. It lands with a squash and a small rock on its foot; on a win it heaves up, leans each way and drops back
    land: (p, t, k) => { const v = dmp(t, 3, 8) * 0.12 * k; artPose(p, 1 - v, 1 + v * 0.6, 3.5 * k * (p._lean || (p._lean = Math.random() < 0.5 ? -1 : 1)) * Math.exp(-6 * t) * Math.sin(6.2832 * 2.2 * t)); },
    win: (p, u) => { const b = BUMP(u); artPose(p, 1 + 0.13 * b, 1 + 0.09 * b, 5 * S1(u), -7 * b); } },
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
  let hit = false; const id = p._mv || 0;
  return tween(p.root, { y }, ms, E.land, (e, q) => {
    if (hit) return;
    if (q >= 0.72) { hit = true; if (!symMotion(p, 'land', k)) restPose(p); }
    else if ((p._mv || 0) === id && !G.skip) { const v = q / 0.72; artPose(p, 1 + 0.16 * v * k, 1 - 0.07 * v * k); }   // it stretches with its speed, so the squash on impact reads as weight
  });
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
    if (!G.skip && liveFx < FX_CAP - 4 && (!PHONE || Math.random() < 0.6)) {   // phone: embers on most cells, no flash (CPU budget)
      // a soft hot flash and embers (it was a thin drawn hoop on every cell: a big win was a board of circles)
      if (!PHONE) { const f = takeSprite('glow'); f.blendMode = 'add'; f.tint = 0xfff0c8; f.position.set(x, y); f.width = f.height = CELL * 0.7; f.alpha = 1; S.fxTop.addChild(f);
      tween(f, { width: CELL * 1.5, height: CELL * 1.5, alpha: 0 }, 210, E.out).then(() => dropSprite(f)); }   // a short hot flash, gone before it can read as a disc
      particles(x, y, 'ember', PHONE ? 5 : 9, CELL * 0.6);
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
    const p = takeSprite(key); if (kind === 'ash') p.tint = 0x4a4038; else if (kind === 'foam') p.tint = 0xa4d2c0; else if (kind !== 'feather') p.blendMode = 'add';
    const s = kind === 'feather' ? rnd(0.16, 0.26) : rnd(0.12, 0.32); p.scale.set(s); p.x = x + rnd(-0.5, 0.5) * spread; p.y = y + rnd(-0.3, 0.3) * spread;
    (layer || S.fxTop).addChild(p);
    tween(p, { x: p.x + rnd(-40, 40), y: p.y + (kind === 'feather' ? rnd(40, 100) : rnd(-110, -40)), alpha: 0 }, rnd(420, 760), E.out).then(() => dropSprite(p));
  }
}
function burstAt(x, y, size, key = 'fx-burst', ms = 380, layer = S.fxTop) {
  if (G.skip || liveFx >= FX_CAP) return Promise.resolve();
  const b = takeSprite(key); b.blendMode = key === 'fx-burst' ? 'add' : 'normal'; if (key === 'fx-splash') b.tint = 0xa4d2c0;   // the painted Sea's green, not the splash's cartoon blue
  b.position.set(x, y);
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
function showWord(key, y = 300, w = 420, slam = false) {
  const s = sprite(key); s.x = 300; s.y = y; const sc = w / s.texture.width; s.scale.set(sc * 0.5); s.alpha = 0; S.fxTop.addChild(s);
  if (slam) {   // the bonus name SLAMS in: starts big and transparent, snaps down hard, the board shakes and a flash lands on the word
    s.scale.set(sc * 1.9);
    tween(s, { alpha: 1 }, 70);
    tween(s.scale, { x: sc, y: sc }, 150, E.in).then(() => { if (s.destroyed) return; boardShake(7, 280); const q = s.getGlobalPosition(); bellFlash(q.x, q.y, w * S.board.scale.x * 1.6, 260, 0xfff0c0, 0.7); T('nameSlam', key); });
  } else { tween(s, { alpha: 1 }, 140); tween(s.scale, { x: sc, y: sc }, 300, E.back); }
  return { s, out: async () => { await tween(s, { alpha: 0 }, 200); s.destroy(); } };
}
function moneyPlate(units, size, lit) {   // carved money on a dark plate, centred on x
  const c = new PIXI.Container(), n = numberSprite(money(units), size), w = n._w + size * 0.9, hgt = size * 1.45;
  const g = new PIXI.Graphics().roundRect(-w / 2, -hgt * 0.18, w, hgt, hgt * 0.3).fill({ color: 0x0d0b0a, alpha: 0.88 }).stroke({ width: 3, color: lit ? 0xffd36a : 0xb08a3e });
  c.addChild(g, n); c._w = w; c._h = hgt; return c;
}
function placeIn(c, x, y) { c.position.set(Math.max(c._w / 2 + 4, Math.min(600 - c._w / 2 - 4, x)), Math.max(8, Math.min(600 - c._h, y))); }
function mascot(name) { AWAY.reaction = null; const m = S.mascot; if (!m || !m.animationNames.includes(name)) return; try { m.play(name, false, 0.12); m.queue('idle', true, 0.3); T('mascot', name); } catch (e) {} }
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
function comet(cells, start, contacts) {
  const k = new Map(cells.map(x => [x.col * 6 + x.row, x])), s0 = start || cells[0], par = new Map([[s0.col * 6 + s0.row, null]]), q = [s0], kids = new Map();
  while (q.length) { const c = q.shift(); for (const [dc, dr] of [[1, 0], [0, 1], [0, -1], [-1, 0]]) { const id = (c.col + dc) * 6 + c.row + dr, n = c.col + dc >= 0 && c.col + dc < R && c.row + dr >= 0 && c.row + dr < H ? k.get(id) : null;
    if (n && !par.has(id)) { par.set(id, c); q.push(n); const pk = c.col * 6 + c.row; if (!kids.has(pk)) kids.set(pk, []); kids.get(pk).push(n); } } }
  const branches = [];
  for (const [id, x] of k) { if (!par.has(id) || kids.has(id)) continue; const pts = []; for (let c = x; c; c = par.get(c.col * 6 + c.row)) pts.unshift([cx(c.col), cy(c.row)]); branches.push(pts); }
  if (!branches.length) branches.push([[cx(s0.col), cy(s0.row)]]);
  const box = new PIXI.Container(), bead = (size, tint) => { const s = new PIXI.Sprite(tex.glow); s.anchor.set(0.5); s.blendMode = 'add'; s.width = s.height = size; s.tint = tint; s._k = s.scale.x; box.addChild(s); return s; };
  // thicker and brighter than before (75-fresh-review #11: "a thin smear"): a wider ember tail and a hotter core
  // the thread: one soft gold segment per link, drawn as the head passes and left lit, so the cluster stays joined up between runs
  // (the head alone was a fat flame that hid the letters it crossed, and left nothing behind it)
  const links = [], seen = new Set();
  for (const pts of branches) for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], id = a + '|' + b; if (seen.has(id)) continue; seen.add(id);
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]), sun = q => { const p = B[Math.floor(q[0] / CELL)][Math.floor(q[1] / CELL)]; return p && p.sym === SUNW ? CELL * 0.42 : 0; };
    const ra = sun(a), len = Math.hypot(b[0] - a[0], b[1] - a[1]) - ra - sun(b);   // the line stops at a Sun's rim: it never strikes through the multiplier
    const seg = (h, tint, al) => { const s = new PIXI.Sprite(tex.thread); s.anchor.set(0, 0.5); s.position.set(a[0] + Math.cos(ang) * ra, a[1] + Math.sin(ang) * ra); s.rotation = ang; s.height = h; s.width = 0.01; s.tint = tint; s.alpha = al; s.blendMode = 'add'; box.addChild(s); return s; };
    links.push({ from: i - 1, len, s: [seg(20, 0xff8a2a, 0.6), seg(6, 0xffdc94, 1)] }); }
  const trails = branches.map(() => { const outer = [], core = []; for (let i = 0; i < BEADS; i++) { const u = (i + 1) / BEADS; outer.push(bead(CELL * (0.1 + 0.2 * u), 0xff8a2a)); core.push(bead(CELL * (0.06 + 0.12 * u), 0xfff4d0)); }
    return { outer, core, head: bead(CELL * 0.5, 0xfff0c0) }; });
  const long = Math.max(...branches.map(b => b.length - 1));
  // par is in breadth-first order. The trunk gets one cue no matter how many branches share it.
  const cues = [], depth = new Map();
  if (contacts) for (const [id, parent] of par) {
    const at = parent ? depth.get(parent.col * 6 + parent.row) + 1 : 0;
    depth.set(id, at);
    const { col, row } = k.get(id);
    cues.push({ at, col, row, piece: B[col][row] });
  }
  // Keep the original travel rate on short paths. Even long paths must fit the existing win window.
  const v = Math.max(COMET_V, long * CELL / (lvl() === 2 ? 340 : 640));
  const c = { box, trails, branches, links, contacts, cues, next: 0, v, lit: 0, t: 0, run: (long + TAIL) * CELL / v + 120 };
  S.lines.addChild(box); comets.add(c); drawComet(c); return box;
}
const COMET_V = 1.15, TAIL = 2;   // px per ms at normal speed (pace() speeds it up), tail length in cells
function at(pts, d) { const i = Math.min(pts.length - 1, Math.floor(d)), f = Math.min(1, d - i), a = pts[i], b = pts[Math.min(pts.length - 1, i + 1)]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]; }
function drawComet(c) {
  const d = c.t * c.v / CELL; c.lit = Math.max(c.lit, d);
  if (G.skip) c.next = c.cues.length;
  while (c.next < c.cues.length && c.cues[c.next].at <= c.lit) {
    const { at, col, row, piece } = c.cues[c.next++];
    if (!piece || piece !== B[col][row] || piece.root.destroyed || c.contacts.has(piece)) continue;
    c.contacts.add(piece);
    pulseOn(piece);
    if (DEBUG) T('cometContact', { col, row, at, head: +d.toFixed(3) });
  }
  for (const l of c.links) { const u = Math.max(0, Math.min(1, c.lit - l.from)); if (l.u === u) continue; l.u = u; for (const s of l.s) s.width = Math.max(0.01, (l.len + 4) * u); }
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
  for (const c of comets) { if (c.box.destroyed || !c.box.parent) { comets.delete(c); continue; } c.t += dt / pace(); drawComet(c); if (c.t >= c.run) c.t %= c.run; }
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
// A press: every key sinks a little (0.96); SPIN sinks further (0.9) and darkens a shade, driven by spinKeyTick.
function button(key, onTap) {
  const spinKey = key === 'btn-spin', s = new PIXI.Sprite(tex[key]); s.anchor.set(0.5); s.eventMode = 'static'; s.cursor = 'pointer';
  const press = on => { s._down = on; s._press = on ? (spinKey ? 0.9 : 0.96) : 1; if (!spinKey) s.scale.set(s._sc * s._press); };
  s.on('pointerdown', () => press(true));
  s.on('pointerupoutside', () => press(false));
  s.on('pointerup', () => { if (!s._down) return; press(false); if (!spinKey) audio.cue('click'); onTap(); });
  s._sc = 1; s._press = 1; S.hud.addChild(s); return s;
}
// ---------- the SPIN key: one still slab, as on Time's Up. Nothing on it turns or glints (Oz 12-18: UI never moves); a press sinks it ----------
function spinKeyBuild(s) { s._pk = 1; app.ticker.add(t => spinKeyTick(s, Math.min(100, t.deltaMS))); }
function spinKeyTick(s, dt) {
  if (s.destroyed) return;
  s._pk += ((s._press || 1) - s._pk) * Math.min(1, dt / 45);
  const k = s._sc * s._pk; if (Math.abs(s.scale.x - k) > 1e-5) s.scale.set(k);
  const tint = s._down ? 0xcfc4b2 : 0xffffff; if (s._tintNow !== tint) { s._tintNow = tint; s.tint = tint; }
}
function setSize(s, w) { s._sc = w / s.texture.width; s.scale.set(s._sc); }
function buyKeyFace(compact) {
  const slab = tex['btn-buy'];
  const caption = socialText(compact && !SOCIAL ? 'BUY' : 'BONUS BUY');
  const letters = cutLetter(caption, 96, 'ivory');
  const face = canvasTex(slab.width, slab.height, (g, w, h) => {
    // At popout size, compress the stone above the wider caption so the
    // gold H keeps its lower bevel. The key footprint is unchanged.
    g.drawImage(slab.source.resource, 0, 0, w, compact ? h * .82 : h);
    g.scale(w / 220, h / 220);
    const top = compact ? 146 : 175, bottom = 215;
    const shade = g.createLinearGradient(0, top, 0, bottom);
    shade.addColorStop(0, '#534137');
    shade.addColorStop(.45, '#241917');
    shade.addColorStop(1, '#100e12');
    g.beginPath();
    g.moveTo(15, top); g.lineTo(205, top); g.lineTo(215, top + 10);
    g.lineTo(215, bottom - 10); g.lineTo(205, bottom); g.lineTo(15, bottom);
    g.lineTo(5, bottom - 10); g.lineTo(5, top + 10); g.closePath();
    g.lineWidth = 6; g.strokeStyle = '#151518'; g.stroke();
    g.fillStyle = shade; g.fill();
    g.lineWidth = 2; g.strokeStyle = '#cd9d57'; g.stroke();
    const lh = compact ? 56 : 34, lw = Math.min(188, lh * letters.width / letters.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(letters, (220 - lw) / 2, (top + bottom - lh) / 2 + 1, lw, lh);
  });
  face.source.autoGenerateMipmaps = true;
  face.source.style.mipmapFilter = 'linear';
  face.label = caption;
  return face;
}
function buildHud() {
  S.hud = new PIXI.Container(); app.stage.addChild(S.hud);
  S.btn = {
    spin: button('btn-spin', onSpin), buy: button('btn-buy', () => openBuyLate()), menu: button('btn-settings', () => { if (!G.busy && !Auto.running) openSettings(); }),
    info: button('btn-info', () => openRules()), sound: button('btn-sound', () => { if (RECTS.hits && RECTS.hits.sound) toggleVolume(RECTS.hits.sound); else { audio.setSound(!audio.soundOn); soundChanged(audio.soundOn); } }),
    turbo: button('btn-turbo', () => { setSpeed((lvl() + 1) % 3); T('turbo', G.turbo); }),   // normal -> turbo (one bolt) -> super turbo (two bolts)
    minus: button('btn-minus', () => stepBet(-1)), plus: button('btn-plus', () => stepBet(1)),
    auto: button('btn-auto', () => openAuto()),   // autoplay (autoplay.js): counts panel, stops on Wax Flight / low balance / SPIN
  };
  S.buyFaces = { full: buyKeyFace(false), small: buyKeyFace(true) };
  spinKeyBuild(S.btn.spin);
  S.btn.turbo._tex = [tex['btn-turbo-off'], tex['btn-turbo'], tex['btn-turbo2']];
  S.turboGlow = new PIXI.Sprite(tex.glow); S.turboGlow.anchor.set(0.5); S.turboGlow.blendMode = 'add'; S.turboGlow.visible = false; S.hud.addChildAt(S.turboGlow, 0);
  // Gold headings and ivory values on the existing dark base.
  S.winLabel = hudWord('WIN'); S.totalWinLabel = hudWord('TOTAL WIN');
  S.betLabel = hudWord(socialText('BET')); S.anteLabel = hudWord(socialText('HUBRIS BET ON'));
  S.words = { balance: new PIXI.Sprite(hudWord('BALANCE')), win: new PIXI.Sprite(S.winLabel), bet: new PIXI.Sprite(S.betLabel) };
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
  S.turboGlow.visible = false;   // the lit bolt carries its own glow
}
const STATE = { balance: 0, win: 0, bet: 0, levels: [], betIdx: 0, modes: {} };
// All five label textures are made once, after the bundled font loads.
function hudWord(str) {
  const g = document.createElement('canvas').getContext('2d');
  g.font = '700 100px HubrisTitle'; g.letterSpacing = '7px';
  const m = g.measureText(str), w = Math.ceil(m.width + 4), h = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent + 4;
  const tx = canvasTex(w, h, t => {
    t.font = g.font; t.letterSpacing = '7px'; t.textAlign = 'center'; t.lineJoin = 'round';
    t.fillStyle = t.strokeStyle = '#e4b36f'; t.lineWidth = 2;
    t.strokeText(str, w / 2, 2 + m.actualBoundingBoxAscent); t.fillText(str, w / 2, 2 + m.actualBoundingBoxAscent);
  });
  tx.source.autoGenerateMipmaps = true; tx.source.updateMipmaps?.(); tx.label = str;
  return tx;
}
function fitHudWord(w, x, y, room, h) {
  const sy = h / (w.texture.height - 4), sx = Math.min(sy, room / w.texture.width);
  w.scale.set(sx, Math.min(sy, sx * 1.7)); w.position.set(x, y - w.height / 2);
}
function setNum(key, units, height, rolling) {
  const c = S.nums[key], h = height || c._h || 30, width = c._maxW || 128;
  const str = key === 'balance' ? balanceMoney(units) : money(units, rolling);
  if (c._shown === str && c._h === h && c._room === width) return;
  // One reusable texture per readout. Only a resize can replace it.
  const q = 4, cw = Math.ceil(width * q), ch = Math.ceil(h * 1.16 * q);
  let sp = c.children[0];
  if (!sp || c._ink.canvas.width !== cw || c._ink.canvas.height !== ch) {
    if (sp) sp.destroy({texture:true, textureSource:true});
    const canvas = document.createElement('canvas'); canvas.width = cw; canvas.height = ch;
    c._ink = canvas.getContext('2d');
    const tx = PIXI.Texture.from(canvas);
    tx.source.autoGenerateMipmaps = true;
    sp = new PIXI.Sprite(tx); sp.anchor.set(0.5); sp.scale.set(1 / q); c.addChild(sp);
  }
  c._shown = str; c._h = h; c._room = width; sp.y = h * 0.5;
  const g = c._ink;
  g.setTransform(1,0,0,1,0,0); g.clearRect(0,0,cw,ch);
  g.font = '700 100px HubrisTitle'; g.letterSpacing = '1.5px'; g.textAlign = 'center';
  const m = g.measureText(str), f = h / Math.max(1,m.actualBoundingBoxAscent + m.actualBoundingBoxDescent);
  const sx = Math.min(f, Math.max(1, width - 1) / (m.width + 5.4)), sy = Math.min(f, sx * 1.85);
  const y = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  g.setTransform(q*sx,0,0,q*sy,cw/2,ch/2); g.fillStyle = g.strokeStyle = '#fff5d8'; g.lineJoin = 'round'; g.lineWidth = 3.4;
  g.strokeText(str,0,y); g.fillText(str,0,y); c._w = m.width*sx;
  sp.texture.source.update(); sp.texture.source.updateMipmaps?.();
}
function refreshHud() {
  const h = S.hudNumH || 30, ante = spinMode() === 'ANTE';
  const word = S.words.bet, target = ante ? S.anteLabel : S.betLabel;
  if (word.texture !== target) {
    word.texture = target;
    S.btn.buy.tint = ante ? 0xffaa65 : 0xffffff;
    S.nums.bet.tint = ante ? 0xffc890 : 0xffffff;   // the amount warms with the label (scene.js tints the label and lights the halo)
  }
  if (S.betWordH) fitHudWord(word, word.x, S.betWordY, S.betWordW, S.betWordH);
  S.words.balance.visible = S.nums.balance.visible = !G.hideBalance;   // replay: no balance
  setNum('balance', STATE.balance, h); setNum('win', STATE.win, h);
  setNum('bet', ante ? Math.round(STATE.bet * modeCost('ANTE')) : STATE.bet, h);
}
function showWin(units, rolling) { STATE.win = units; setNum('win', units, S.hudNumH || 30, rolling); }
function countTo(units, ms = 380) {   // the running WIN counts up, tumble by tumble
  const from = STATE.win, o = { v: 0 }; if (units === from) return Promise.resolve();
  audio.cue('tick', 0.4);
  return tween(o, { v: 1 }, ms, E.out, e => {
    const frame = countFrame(Math.min(units, from + (units - from) * e));
    if (frame > STATE.win) showWin(frame);
  }).then(() => showWin(units));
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
  Object.assign(X, { rulesExtra, REPLAY, autoDisabled: () => Auto.disabled, PHONE, lockForAuto, SOCIAL, socialText, socialize, wordTex, PIXI, app, S, tex, rigData, RigbySkeleton, tween, wait, E, G, T, hold, skipNow, numberSprite, money, label, canvasTex, R, H, CELL, TILE, STATE, RECTS, onLayout,
    refreshHud, modeCost, playRound, spinMode, setAnte, stepBet, anteOn: () => !!STATE.ante, relayout: () => layout(), FR: () => FR, pace: () => pace(), audio, setSpeed, speed: () => lvl(), soundChanged, get META() { return META; } });
  Object.assign(X, { inscription, caption, symPic, safeScreen, refitLayers, mascot, faces: () => faces() });
  initKit(X, BMETA); initBuy(X); initWinTier(X); initBells(X);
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
    if (v && !v.destroyed) v.clear().rect(-c.x / k, -c.y / k, W / k, Hh / k).fill({ color: v._color ?? 0x050403, alpha: v._fill ?? 0.78 });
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
  // Keep the two primary actions on the same axes as Balance and Bet.
  // Flight and speed controls have their own row space above the three values.
  const hy = bottom - p.hud, dockY = board.y + board.h, dockH = hy - dockY;
  const cy = dockY + dockH / 2, ph = p.hud, py = hy;
  const betW = Math.max(136, w * 0.378), balW = w * .322;
  const bx = x + balW / 2, sx = right - betW / 2;
  const size = Math.min(w * .25, dockH - 7, 124);
  const ax = (bx + sx) / 2, tool = Math.min(52, size * .6, w * .122);
  const sep = Math.max(47, tool * 1.18);
  place(bt.buy, bx, cy, size); place(bt.spin, sx, cy, size);
  S.buySpot = { x: bx, y: cy, w: size, h: size, tall: size };
  place(bt.turbo, ax - sep / 2, cy, tool); place(bt.auto, ax + sep / 2, cy, tool);
  // Give Icarus the open sky beside the Sun crest, clear of all four keys.
  if (S.mascot) {
    const fy = RECTS.stone.y - Math.min(13, w*.026);
    const mh = Math.max(1, Math.min(w * .205 / asp, fy - (y + p.head) - 5));
    plant(x + w * .145, fy, mh);
    const cap = RECTS.caption;
    if (cap.y + cap.h > fy - mh - 4) {
      cap.x = x + w * .27; cap.w = w * .715;
    }
  }
  layBar({ balance: { x, y:py, w:balW, h:ph },
    win: { x:x+balW, y:py, w:w-balW-betW, h:ph },
    bet: { x:right-betW, y:py, w:betW, h:ph } }, 0);
  positionBetKeys(sx, py + ph/2, betW, Math.min(44, ph * .79));
}
function landscapeHud(r, board, plant, asp, compact) {
  const bt = S.btn, { x, y, w, h, right, bottom } = r, leftW = board.x - x - 3;
  const rightX = board.x + board.w + 3, rightW = right - rightX, leftX = x + leftW / 2;
  if (leftW < 146 || rightW < 146 || h < 283) {
    // Popout S: two 44px columns per side. Keep the full bet line clear
    // of the steppers; the keys sit in the middle of the right side.
    const step = Math.max(44, Math.min(52, rightW / 2)), dock = right - Math.max(step, rightW / 2);
    const row = 40, foot = bottom - (REPLAY ? row : row * 2) - 4;
    const utility = compact ? 28 : 40, speed = compact ? 30 : 39, adjust = compact ? 28 : 38;
    place(bt.menu, x + 22, y + 22, utility); place(bt.info, x + 22, y + 66, utility);
    place(bt.sound, leftX + 22, y + 22, utility);
    const plateBottom = compact ? placePlatePhone(x + 44, y + 45, leftW - 44, 53, true)
      : placePlateLaptop(x + 44, y + 46, leftW - 44, 36);
    if (S.mascot) plant(x + leftW*.75, bottom - 83, Math.max(1, Math.min(bottom - 86 - plateBottom, (leftW*.5-4) / asp)));
    const valueX = leftX, valueW = leftW - 2;
    S.hudNumH = compact ? 16 : 18;
    const cap = Math.min(34, h * 0.15), start = y + cap + 2;
    // The popout's caption keeps a 4 px gap from the board and shows short lines at a readable size (see shortCaption).
    const capX = compact ? rightX + 4 : rightX;
    RECTS.caption = { x: capX, y, w: right - capX, h: cap }; S.captionSize = compact ? Math.min(15, cap / 2.2) : Math.min(10, cap / 3); S.capShort = compact;
    const lx = dock - step / 2, rx = dock + step / 2;
    const keysY = start + Math.min(22, 69 - step / 2 - 22); // keep the full tap clear of the larger Spin slab
    place(bt.turbo, lx, keysY, speed); place(bt.auto, rx, keysY, speed);
    place(bt.buy, x + leftW*.25, bottom - 103, 42); place(bt.spin, dock, start + 69, step);
    S.buySpot = { x: bt.buy.x, y: bt.buy.y, w: 44, h: 41 };
    place(bt.minus, lx, bottom - 22, adjust); place(bt.plus, rx, bottom - 22, adjust);
    { const ph = row - 2, pw = Math.min(valueW, 128), px = valueX - pw / 2, bw = step * 2 - 2; layBar({ balance: { x: px, y: bottom - row * 2, w: pw, h: ph }, win: { x: px, y: bottom - row, w: pw, h: ph }, bet: { x: dock - bw / 2, y: bottom - row - (REPLAY ? 0 : 44), w: bw, h: ph } }, 0); }
    return;
  }
  const top = y + 23, key = 41;
  place(bt.menu, leftX - 46, top, key); place(bt.info, leftX, top, key); place(bt.sound, leftX + 46, top, key);
  const plateBottom = placePlateLaptop(x + 3, y + 48, leftW - 6, h * 0.19);
  const row = Math.max(42, Math.min(54, h * 0.13));
  const foot = bottom - row * 2 - 4;
  if (S.mascot) plant(leftX, foot, Math.min(foot - plateBottom - 4, (leftW - 6) / asp));
  const cap = h * 0.155, dock = rightX + rightW / 2;
  RECTS.caption = { x: rightX, y, w: rightW, h: cap }; S.captionSize = Math.min(14, cap / 4);
  const dockY = y + cap + 3, dockH = h - cap - row - 12, radius = Math.min((rightW - 8) / 2, dockH * 0.20);
  place(bt.turbo, dock - 23, dockY + 23, 42); place(bt.auto, dock + 23, dockY + 23, 42);
  place(bt.buy, dock, dockY + dockH * 0.40, Math.min(63, dockH * 0.265));
  S.buySpot = { x: dock, y: bt.buy.y, w: Math.min(85, rightW - 6), h: dockH * 0.27 };
  place(bt.spin, dock, dockY + dockH - radius, radius * 2);
  const ph = row - 3, lw = Math.min(leftW - 4, ph * 3.4), lx = leftX - lw / 2, bw = Math.min(rightW - 8, ph * 5);
  layBar({ balance: { x: lx, y: bottom - row * 2, w: lw, h: ph }, win: { x: lx, y: bottom - row, w: lw, h: ph }, bet: { x: dock - bw / 2, y: bottom - row, w: bw, h: ph } }, Math.min(ph * 0.78, 38));
}
// Keep the original readout rectangles and hit geometry, including stepped and detached keys.
function layBar(P, keys) {
  const ph = P.balance.h, rim = Math.max(3, ph * 0.1), ch = ph * 0.72;
  S.hudNumH = ch * 0.463; S.hudStacked = P.balance.y !== P.win.y; S.betStepped = false; S.betWordH = ch * 0.246;
  // bonus.js assigns a title texture before requesting layout. Use the matching quiet label here only.
  const win = S.words.win;
  if (win.texture === tex['t-totalwin']) win.texture = S.totalWinLabel;
  else if (win.texture === tex['w-win']) win.texture = S.winLabel;
  for (const key of ['balance', 'win', 'bet']) {
    const r = P[key], w = S.words[key], side = key === 'bet' && keys ? keys + rim * 0.9 : 0;
    const inner = Math.max(2, r.w - 2 * Math.max(r.h * 0.14, rim * 1.35 + side));
    const cx0 = r.x + r.w / 2, top = r.y + (r.h - ch) / 2, cy = top + ch * 0.193;
    fitHudWord(w, cx0, cy, inner, S.betWordH);
    S.nums[key].position.set(cx0, top + ch * 0.675 - S.hudNumH * 0.5); S.nums[key]._maxW = inner;
    if (key === 'bet') { S.betWordY = cy; S.betWordW = inner; if (side) { const kx = rim * 1.3 + keys / 2; place(S.btn.minus, r.x + kx, r.y + r.h / 2, keys); place(S.btn.plus, r.x + r.w - kx, r.y + r.h / 2, keys); } }
    RECTS['plate_' + key] = r;
  }
}
// The touch area stays at least 44px wide even when the carved key is smaller.
function positionBetKeys(cx, cy, width, art) {
  const hit = Math.max(44, art), dist = (width - hit) / 2;
  place(S.btn.minus, cx - dist, cy, art); place(S.btn.plus, cx + dist, cy, art);
  S.betWordW = S.nums.bet._maxW = width - 2 * hit - 6;
}
function splitHud(r, board, plant, asp) {
  const {x, y, right, bottom, h} = r, bt = S.btn;
  const wing = Math.min(board.x - x, right - board.x - board.w) - 6;
  const unit = Math.min(wing, h*.435);
  const gap = Math.max(4, Math.round(h * .012));
  const tool = Math.max(31, Math.min(66, unit * .157, h * .063)), hit = Math.max(44, tool);
  const size = Math.max(44, Math.min(.205*h, unit*.535, 2*(wing - 68 - hit - gap)));
  const key = Math.max(34, Math.min(62, unit*.17, h*.066));
  const row = Math.min(128, Math.max(51, h*.118), unit*.37);
  const fy = bottom - Math.max(2, h*.012) - row;
  const cy = fy - gap - size/2;
  const betW = Math.min(wing, Math.max(141, unit*.83), 2*(wing - size/2 - gap - hit));
  const inset = Math.min(wing - size/2 - gap - hit, Math.max(betW/2, wing*.45));
  const left = x + inset, spin = right - inset;
  place(bt.buy, left, cy, size); place(bt.spin, spin, cy, size);
  S.buySpot = {x:left, y:cy, w:size, h:size, tall:size};
  const offset = size/2 + hit/2 + gap, sep = hit + gap;
  // Leave a full tap between Autoplay and minus on short landscape screens.
  const low = Math.min(cy + sep*.30, fy + row/2 - (hit + Math.max(44,key))/2 - gap);
  const high = low - sep;
  place(bt.info, left + offset - gap*.45, high, tool); place(bt.sound, left + offset, low, tool);
  place(bt.turbo, spin - offset + gap*.45, high, tool); place(bt.auto, spin - offset, low, tool);
  place(bt.menu, right - hit/2 - gap, y + hit/2 + gap, tool);
  const winY = Math.min(y+h*.45, cy - size/2 - gap - row, high - hit/2 - row);
  layBar({balance:{x:left-betW/2,y:fy,w:betW,h:row},
    bet:{x:spin-betW/2,y:fy,w:betW,h:row},
    win:{x:right-wing,y:winY,w:wing,h:row}}, 0);
  positionBetKeys(spin, fy+row/2, betW, key);
  const plateEnd = placePlateLaptop(x + wing*.066, y+h*.02, wing*.868, h*.22);
  const end = Math.min(cy - size/2, high - hit/2) - gap;
  if (S.mascot) {
    const mh = Math.max(1, Math.min((end - plateEnd)*.90, wing*.85/asp, h*.37));
    plant(x + wing/2, (plateEnd + end + mh)/2, mh);
  }
  const ca = y + hit + gap*2, cb = winY-gap;
  S.captionSize = Math.max(11, Math.min(h*.03, wing*.076));
  const ch = Math.min(Math.max(26,cb-ca), S.captionSize*5);
  RECTS.caption = { x:right-wing+gap, y:(ca+cb-ch)/2, w:wing-2*gap, h:ch };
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
  const big = !ph && !REPLAY;
  // Round 2 (Oz: the slot is small and not sized to the UI). The HUD is laid out from the board rect of the build before (frame 0.78 / 0.46),
  // so no control moves or shrinks; the grid grows inside that footprint: a smaller Sun and Sea crest (0.31), narrower rails (0.61), a lintel and sill at 84 percent.
  const hudFR = frameGeometry(0.78, 0.46), hudSb = Math.min((Hh - Math.round(Math.min(W, Hh) * 0.02) * 0.8) / (600 + 2 * hudFR.top), (W * 0.535) / hudFR.w);
  const hb = { x: W / 2 - (hudFR.left + 300) * hudSb, w: hudFR.w * hudSb };
  buildFrame(ph ? ph.cs : big ? 0.61 : 0.78, ph ? ph.crest : REPLAY ? 0.38 : big ? 0.31 : 0.46, big ? 0.84 : 1);
  S.wellBox.position.set(FR.wellX, FR.wellY);
  const m = Math.round(Math.min(W, Hh) * 0.02), Bt = S.btn, k = FR.k;
  const seaTop = FR.wellY + 600 + (META.seaAt[1] - META.frameWell[3]) * k;
  const showH = FR.wellY + 600 + (SEA_SHOW - META.frameWell[3]) * k;
  // Desktop (round 2, Oz: the slot is small and not sized to the UI): the board fills the free box, the height bound is the VISIBLE art
  // (stone and crest, not the empty frame margin), measured from the grid's centre line, and the width bound lets the frame
  // run out to just inside the HUD plates. Centred on the stage; phones and replay keep their own fit.
  const edge = Math.round(safe.h * 0.0125), wc = FR.top + 300;   // wc: the grid's centre in frame units. The grid stays natively centred; the stone keeps the margin, the Sun's and Sea's tips may use it
  const sb = ph ? ph.well / 600 : big ? Math.min((safe.h / 2 - edge) / Math.max(wc - FR.stoneTop, FR.stoneBottom - wc), safe.h / 2 / Math.max(wc, showH - wc), (hb.w + m * 2) / FR.w) : Math.min((REPLAY ? boardH : Hh - m * 0.8) / (600 + 2 * FR.top), (W * 0.535) / FR.w);
  const bx = W / 2 - (FR.left + 300) * sb, by = safe.y + safe.h / 2 - wc * sb;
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
  const split = !portrait && Math.min(boardR.x - hud.x, hud.right-boardR.x-boardR.w) >= 149 && hud.h >= 283;
  if (portrait) phoneHud(ph, hud, boardR, plant, asp);
  else if (split) splitHud(hud, boardR, plant, asp);
  else landscapeHud(hud, boardR, plant, asp, popoutS);
  S.bar.visible = true; S.bar.width = W;
  S.bar.height = portrait ? Hh - boardR.y - boardR.h + 20 : Hh * (split ? .34 : .4);
  S.bar.y = Hh - S.bar.height;
  Bt.buy.texture = Bt.buy.width < 72 ? S.buyFaces.small : S.buyFaces.full;
  S.turboGlow.position.set(Bt.turbo.x, Bt.turbo.y); S.turboGlow.width = S.turboGlow.height = Bt.turbo.width * 1.9;
  S.liveCaption = RECTS.caption;
  const railEnd = boardR.y + boardR.h, free = safe.bottom - railEnd;
  const ruleH = Math.min(Hh * 0.022, free - 1);
  S.idleRule = !split && !mobile && ruleH >= Hh * 0.02 && free >= ruleH + m ? { x: well.x, y: railEnd + (free - ruleH) / 2, w: well.w, h: ruleH } : null;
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
    const wd = S.words[key].getBounds(), h0 = S.hudNumH;
    let nw = key === 'bet' ? moneyW(maxBet, h0) : moneyW(Math.max(STATE.balance, 9999.99 * API), h0, true); if (S.nums[key]._maxW) nw = Math.min(nw, S.nums[key]._maxW);
    RECTS[key] = { x: Math.min(wd.x, S.nums[key].x - nw / 2), y: wd.y, w: Math.max(wd.width, nw), h: (S.nums[key].y + h0) - wd.y };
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
  return { sun: { x: FR.faceX(M.sunAt[0] + M.sun[0] / 2), y: (M.sun[1] * 0.5 - M.frameWell[1]) * k },
    sea: { x: FR.faceX(M.seaAt[0] + M.sea[0] / 2), y: 600 + (M.seaAt[1] + M.sea[1] * 0.58 - M.frameWell[3]) * k } };
}
const flyerPool = [];
// One Icarus (79-fresh-review-v9 #6): while a flyer is out, the mascot on the left is the one who flew. He fades from his spot with
// a few feathers as the flyer takes off and fades back in after the last one has landed. Alpha only: his feet never move, no cut.
const AWAY = { out: 0, back: 0, fx: null, on: false, reaction: null };
function returnReaction(name) {
  if (name) AWAY.reaction = name;
  if (!AWAY.reaction) return;
  if (G.skip || !S.mascotLayer || !S.mascot) { AWAY.reaction = null; return; }
  if (AWAY.out || AWAY.back > 0 || S.mascotLayer.alpha < 0.9) return;
  const cue = AWAY.reaction; AWAY.reaction = null;
  if (DEBUG) T('visibleReturn', { cue, alpha: S.mascotLayer.alpha, flyers: AWAY.out });
  mascot(cue);
}
function mascotAway(d) {
  if (d > 0) AWAY.reaction = null;
  AWAY.out = Math.max(0, AWAY.out + d);
  if (!AWAY.on) { AWAY.on = true; app.ticker.add(t => {
    const L = S.mascotLayer; if (!L) return; const dt = Math.min(100, t.deltaMS);
    if (AWAY.out && !G.busy) AWAY.out = 0;   // never left hidden by a round that ended early
    if (!AWAY.out && AWAY.back > 0) { AWAY.back -= dt; if (G.skip) AWAY.reaction = null; return; }   // a short beat after the landing before he is back
    const to = AWAY.out ? 0 : 1; if (L.alpha !== to) L.alpha = to ? Math.min(1, L.alpha + dt / (320 * pace())) : Math.max(0, L.alpha - dt / (200 * pace()));
    if (AWAY.reaction) returnReaction();
  }); }
  if (d > 0 && AWAY.out === 1 && S.mascotLayer && S.mascotLayer.alpha > 0.5 && RECTS.mascot && !G.skip) {
    if (!AWAY.fx || AWAY.fx.destroyed) { AWAY.fx = new PIXI.Container(); app.stage.addChildAt(AWAY.fx, app.stage.getChildIndex(S.mascotLayer) + 1); }
    const r = RECTS.mascot; burst(AWAY.fx, r.x + r.w / 2, r.y + r.h * 0.4, { key: 'feather', n: 8, speed: r.h * 0.9, life: 900, size: r.h / 520, grav: r.h * 0.5, angle: -Math.PI / 2, spread: 2.2 });
  }
  if (!AWAY.out) AWAY.back = 260 * pace();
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
  S.fxTop.addChild(box);
  box.face = d => { if (sk) { sk.scale.x = box._k * d; sk.x = -box._ox * d; } };
  let clipRate = 1;
  box.tick = () => { if (sk && !sk.destroyed) sk.timeScale = clipRate / pace(); }; app.ticker.add(box.tick);
  box.clip = (n, loop = false, windowMs = 0) => {
    clipRate = windowMs ? (n === 'takeoff' ? 300 : 750) / windowMs : 1;
    box.tick();
    if (sk) try { sk.play(n, loop, 0.06); } catch (e) {}
  };
  box.done = () => { if (box._gone) return; box._gone = true; mascotAway(-1); app.ticker.remove(box.tick); if (sk) { sk.autoUpdate = false; sk.removeFromParent(); flyerPool.push(sk); } box.destroy({ children: true }); };
  return box;
}
function arc(obj, a, b, bend, ms, ease) {
  const mx = (a.x + b.x) / 2 + bend, my = (a.y + b.y) / 2, o = { t: 0 };
  return tween(o, { t: 1 }, ms, ease, e => { const u = 1 - e; obj.x = u * u * a.x + 2 * u * e * mx + e * e * b.x; obj.y = u * u * a.y + 2 * u * e * my + e * e * b.y; });
}

// ---------- the steps of a spin (RECORD.md), one at a time ----------
// the drop at normal speed (ms): about 1.8 s from press to the last column down, as on Time's Up (it was 1.0 s: Oz 12-19 "way too fast")
const DROP = { col: 170, row: 34, fall: 430, out: 140, lead: 250 };
function thud(c) {   // a column's first stone hits the sill: a low puff of dust to both sides and a small knock through the frame
  if (G.skip || lvl() === 2) return;
  particles(cx(c), 594, 'ash', PHONE ? 3 : 6, CELL * 0.7);
  if (!lvl()) boardShake(1.6, 110);
}
// A pair of eclipsed Suns lift above every shuffle. Only the recorded destinations
// and multipliers affect play. These two pieces survive wins and the Sea.
function eclipseWild(p, id) {
  p.roamer = id;
  const ice = id === 1 ? 0x38ffeb : 0xab96ff;
  p.root.children[0].tint = ice;
  p.disc.tint = id === 1 ? 0x86fff6 : 0xe0baff;
  const aura = sprite('glow', CELL * 1.32); aura.tint = ice; aura.blendMode = 'add'; aura.alpha = .57;
  p.art.addChildAt(aura, 0);
  const edge = new PIXI.Graphics();
  edge.circle(0,0,38).fill({color:0x060f22,alpha:.95}).stroke({color:ice,width:3.1});
  edge.circle(0,0,34.5).stroke({color:0xffe5a8,width:1.4});
  for (const s of [-1,1]) {
    edge.poly([0,49*s, 8,38*s, 0,33*s, -8,38*s]).fill(0x14283a).stroke({color:ice,width:2});
    edge.poly([0,45*s, 3.5,39*s, 0,36*s, -3.5,39*s]).fill(0xffecaf);
  }
  p.art.addChild(edge); p.ice = ice;
}
async function sail(p, to, fresh) {
  const endX = cx(to.col), endY = cy(to.row);
  const root = p.root, rising = p.mult !== to.mult;
  S.fxTop.addChild(root);
  if (fresh) { root.position.set(to.id === 1 ? 120 : 480, 600); root.alpha = 0; }
  const ox = root.x, oy = root.y, dx = endX-ox, dy = endY-oy;
  const trail = new PIXI.Container(); S.fxTop.addChildAt(trail,S.fxTop.getChildIndex(root));
  const sparks = Array.from({length: PHONE ? 9 : 15},(_,i)=>{
    const s = sprite('glow', 38 - i * 1.6); s.blendMode='add';
    s.tint = i < 3 ? 0xffebb9 : p.ice; trail.addChild(s); return s;
  });
  const point = (s,t) => {
    const bend = Math.sin(t*Math.PI);
    const side = to.id === 1 ? 1 : -1;
    s.position.set(ox+dx*t+(fresh ? side*71 : -dy*.18)*bend,oy+dy*t-(fresh?75:34)*bend);
  };
  await tween({}, {}, fresh ? 1010 : 800, E.inOut, (t,u)=>{
    point(root,t); root.scale.set(.99+Math.sin(u*Math.PI)*.19);
    root.alpha = fresh ? Math.min(1,u*4) : 1;
    for (let j=0;j<sparks.length;j++) {
      const lag=(j+1)/sparks.length;
      point(sparks[j], Math.max(0,t-lag*.47));
      sparks[j].alpha=(1-lag*.9)*Math.min(1,u*6,(1-u)*6);
    }
  });
  trail.destroy({children:true}); root.scale.set(1); root.position.set(endX,endY);
  if (rising) {
    const b=multBadge(to.mult,SUN_CORE*.5); b._badge=true; b._s=b.scale.x;
    p.badge.destroy({children:true}); p.badge=b; root.addChild(b); p.mult=to.mult;
    b.scale.set(.2); tween(b.scale,{x:b._s,y:b._s},320,E.back);
  }
  if (rising || fresh) {
    burstAt(endX,endY,CELL*1.6); particles(endX,endY,'foam',6,48,S.fx);
    const q=root.getGlobalPosition(); bellFlash(q.x,q.y,CELL*S.board.scale.x*2,270,p.ice,.62);
    audio.snd('bellHit',audio.ladder(to.id + (rising?4:1)));
  }
  const wake = new PIXI.Graphics().circle(0,0,41).stroke({color:p.ice,width:2});
  wake.position.set(endX,endY); S.fxTop.addChild(wake);
  await Promise.all([tween(wake.scale,{x:1.48,y:1.48},260),tween(wake,{alpha:0},260)]);
  wake.destroy();
}
function roamingDrop(sp) {
  const from = new Map();
  for(let c=0;c<R;c++)for(let r=0;r<H;r++){
    const p = B[c][r]; if (!p?.roamer) continue;
    from.set(p.roamer,p); B[c][r] = null;
  }
  const roaming = sp.roam.map(to=>{
    let p = from.get(to.id); const fresh = !p;
    if (fresh) { p = makePiece(SUNW,to.mult); eclipseWild(p,to.id); }
    return {p,to,fresh,boost:p.mult!==to.mult};
  });
  const boost = roaming.some(x=>x.boost);
  const vals = sp.roam.map(x=>'x'+x.mult).join(' AND ');
  caption((boost ? 'ROAMING WILDS GROW TO ' : 'ROAMING WILDS ') + vals);
  T('roam', {spin:sp.index, spots:sp.roam, carried:from.size, boost});
  return roaming;
}


async function stepDrop(st, sp) {
  caption('');   // free spins: the SPINS LEFT plaque carries the count (it was said twice)
  T('spinStart');
  if(sp.roam) { pulseOff(); undim(); }
  const roam = sp.roam ? roamingDrop(sp) : [];
  const old = []; for (let c = 0; c < R; c++) for (let r = 0; r < H; r++) { if (B[c][r]) old.push(B[c][r]); B[c][r] = null; }
  pulseOff(); undim();
  // the old board leaves column by column just ahead of the new one, so the well is never empty (it stood bare for a third of a second)
  const all = old.map(p => { const c = Math.max(0, Math.min(R - 1, Math.round((p.root.x - cx(0)) / CELL))); return wait(c * DROP.out).then(() => tween(p.root, { y: p.root.y + 720 }, 300, E.in)).then(() => freePiece(p)); });
  for (const {p,to,fresh} of roam) {
    B[to.col][to.row] = p;
    all.push(sail(p,to,fresh));
  }
  await wait(DROP.lead);
  // anticipation (polish bar s7 line 11): once 2 sun discs are down and columns are still to drop, each later column waits
  // under a gold light shaft and falls slower, while the riser builds (audio.reelStop); a third disc triggers Wax Flight
  let nd = 0, extra = 0, discLand = 0;
  for (let c = 0; c < R; c++) {
    const teased = nd >= 2, t0 = Math.max(c * DROP.col + extra, teased ? discLand : 0);   // the shaft lights once the 2nd disc has landed
    if (teased) extra = t0 + TEASE_MS - c * DROP.col;
    const start = c * DROP.col + extra, fall = teased ? 560 : DROP.fall;
    if (teased) all.push(teaseShaft(c, t0, start + fall, start, fall));
    if (st.grid[c].includes(DISC) && nd === 1) discLand = start + (H - 1) * DROP.row + fall;
    for (let r = H - 1; r >= 0; r--) {
      if (B[c][r]?.roamer) continue;
      const p = makePiece(st.grid[c][r], multAt(st.mults, c, r)); B[c][r] = p; p.root.position.set(cx(c), cy(r) - 700);
      all.push(wait(start + (H - 1 - r) * DROP.row).then(() => fallTo(p, cy(r), fall)));
    }
    const col = c; wait(start + fall * 0.72).then(() => thud(col));
    wait(start + fall - 30).then(() => audio.reelStop(col, st.grid));   // the thud; sun discs ring and build the riser
    if (st.grid[c].includes(DISC)) nd++;
  }
  await Promise.all(all);
  for(const {p} of roam) S.pieces.addChild(p.root);
  resync(st.grid, st.mults, 'drop');
  if(roam.length){
    if(roam.some(x=>x.boost || x.fresh)) await wait(490);
    await hold('roam');
  }
  T('land');
  await hold(sp.kind === 'free' ? 'bonus' : 'drop');
}

const TEASE_MS = 700;   // the extra wait per teased column (pace() halves it in turbo, about a fifth in super turbo)
function teaseShaft(c, from, to, land, fall) {   // a gold light shaft down column c from `from` until its symbols have landed (`to`), ms of game time
  const g = sprite('glow'); g.blendMode = 'add'; g.tint = 0xffb24a; g.alpha = 0; g.width = CELL * 1.5; g.height = CELL * H * 1.25; g.position.set(cx(c), cy(H / 2 - 0.5)); S.fx.addChild(g);
  const rim = new PIXI.Container();   // two soft edges of light down the column (it was a drawn rectangle)
  for (const sx of [-1, 1]) { const e = new PIXI.Sprite(tex.thread); e.anchor.set(0.5); e.rotation = Math.PI / 2; e.width = CELL * H; e.height = 16; e.x = sx * CELL * 0.48; e.tint = 0xffc466; e.blendMode = 'add'; rim.addChild(e); }
  rim.alpha = 0; rim.position.copyFrom(g.position); S.fx.addChild(rim);
  T('teaseCol', c);
  const strip = teaseStrip(c, from, land, fall);   // the reel keeps spinning under the light (review v9 #4: it read as an empty slot)
  S.fx.addChild(rim);   // the rim stays on top of the strip
  return wait(from).then(() => Promise.all([tween(g, { alpha: 0.62 }, 160), tween(rim, { alpha: 1 }, 160)]))
    .then(() => { hold('tease'); const pulse = { v: 0 }; return tween(pulse, { v: 1 }, Math.max(40, to - from - 160), E.lin, e => { g.alpha = 0.5 + 0.12 * Math.sin(e * Math.PI * 5); rim.alpha = 0.6 + 0.4 * Math.sin(e * Math.PI * 5 + 1); }); })
    .then(() => Promise.all([tween(g, { alpha: 0 }, 200), tween(rim, { alpha: 0 }, 200), strip]))
    .then(() => { g.destroy(); rim.destroy({ children: true }); });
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
const symPics = {};
function symPic(id) {   // a symbol exactly as it stands on the board (bare, no tile), as an image for the rules page; null = keep the still
  if (symPics[id]) return symPics[id]; const sk = takeRig(SYM_IDS.indexOf(id)); if (!sk) return null;
  const c = new PIXI.Container(); c.addChild(sk); sk.state.setAnimation(sk.skeleton, 0, 'idle', true, 0); sk.update(0);
  try { symPics[id] = app.renderer.extract.canvas({ target: c, frame: new PIXI.Rectangle(-CELL / 2, -CELL / 2, CELL, CELL), resolution: 2 }).toDataURL(); } catch (e) { T('fallback', { from: 'symPic ' + id, why: String(e.message || e) }); }
  giveRig(sk); c.destroy(); return symPics[id] || null;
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
// losing symbol keeps a solid stone: the money has to read first.
const COVER_K = 0.12, SEE_THROUGH = 0.94;   // was 0.5: letters showed through behind the money and neither could be read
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


// Each result has one moving amount. Over the tier threshold, the board
// highlights each cluster and the central plaque handles the count.

async function stepHit(clusters, bet, toUnits, final, plate) {
  const pay = clusters.reduce((a, c) => a + Math.round(c.pay * bet), 0), x = pay / bet, size = x < 1 ? 0 : x < 3 ? 1 : 2;
  audio.chainBell([0.5, 0.75, 1][size]);
  const cells = clusters.flatMap(c => c.cells), m = mid(cells), at = S.wellBox.toGlobal({ x: m.x, y: m.y }), to = { ...readoutAt(), x: S.nums.win.x, y: S.nums.win.y + S.hudNumH / 2 }; G.lastWin = { x: at.x, y: at.y };
  T('stepHit', { x: +x.toFixed(2), size, final: !!final, plate, to: toUnits });
  if (plate) return;
  if (size === 2) { bellFlash(at.x, at.y, CELL * S.board.scale.x * 2.6, 240); coinFly(at, to, 8 + Math.min(6, Math.floor(x))); }
  if (!final) { readoutPunch([1.10, 1.18, 1.30][size], size > 0); await countTo(toUnits, 240); return; }
  await countBand({ from: STATE.win, to: toUnits, bet, setWin: v => showWin(v), origin: at });
  showWin(toUnits);
  if (toUnits / bet >= 3 && !G.skip) await wait(1200);   // a Good win sits, still, before the board moves on
}
async function stepWin(st, ctx, final, plate, breakdown) {
  if (G.skip) { showWin(Math.round(st.total * ctx.bet)); return; }
  const bet = ctx.bet, n = st.clusters.length, lines = [];
  caption(n === 1 ? 'A CLUSTER PAYS' : n + ' CLUSTERS PAY');
  T('winAll', st.win);
  const before = Math.round((st.total - st.win) * bet);
  if (lvl() === 2) {   // super turbo: every cluster of this tumble at once
    const allCells = st.clusters.flatMap(c => c.cells);
    const simultaneous = new Set();   // multiple comets may touch the same Sun on this tumble
    for (const cl of st.clusters) { const a = anchorCell(cl.cells); lines.push(comet(cl.cells, a, simultaneous)); T('cluster', { sym: cl.sym, size: cl.size, pay: cl.pay, mult: cl.mult }); }
    await clearPlates(80);
    if (breakdown) { const l = winPlate(st.clusters.reduce((a, cl) => a + Math.round(cl.pay * bet), 0), null, st.clusters.some(c => c.mult > 1));   // one plate: the whole tumble's pay
    platePlace(l, allCells, mid(allCells)); S.labels.addChild(l); }
    await stepHit(st.clusters, bet, Math.round(st.total * bet), final, plate);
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
      pulseOff();   // a new contact set per separately presented cluster
      const a = anchorCell(cl.cells); lines.push(comet(cl.cells, a, new Set()));
      mascotNudge('win', Math.min(1, cl.pay / 5));
      const high = cl.sym<=4;
      let lab;
      if (breakdown || cl.mult > 1) {
        lab = winPlate(Math.round(cl.base * bet), null, high);
        platePlace(lab, avoid, mid(cl.cells)); S.labels.addChild(lab);
      }
      T('cluster', { sym: cl.sym, size: cl.size, pay: cl.pay, mult: cl.mult });
      caption(!lab ? cl.size + " CONNECTED" : `${cl.size} CONNECTED: ${money(Math.round(cl.base * bet))}`);
      if(high) {
        const name=['WINGED HELMET','WAX WING','LABYRINTH','AMPHORA','OLIVE WREATH'][cl.sym];
        caption(cl.size+' '+name+(lab ? '   '+money(Math.round(cl.base*bet)) : ''));
        T('premiumHit',{sym:cl.sym,size:cl.size,base:cl.base,pay:cl.pay});
        if(!G.freeSpin) {
          const pt=S.wellBox.toGlobal({x:cx(a.col),y:cy(a.row)});
          bellFlash(pt.x,pt.y,CELL*S.board.scale.x*2.4,280,0xffd08a,.52);
        }
      }
      await wait(high && !G.freeSpin ? 660 : 380);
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
      await stepHit([cl], bet, i === n - 1 ? Math.round(st.total * bet) : acc, final && i === n - 1, plate);   // BELLS.md s2: every paying step is its own trigger
      await hold('cluster');
      await wait(i === n - 1 ? 220 : 80);   // the plate's 150 ms exit makes up the rest
    }
  }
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
    const bx = badge ? badge.x : 0, by = badge ? badge.y : 0;
    await tween({ v: 0 }, { v: 1 }, 300, E.lin, e => {
      const s1 = 1 + 0.25 * E.out(e); root.scale.set(s1); hot.alpha = 0.85 * e;
      const w = Math.round(255 - 40 * (1 - e)); root.tint = (255 << 16) | (w << 8) | Math.round(200 + 55 * e);
      ring.alpha = 0.35 + 0.45 * Math.abs(Math.sin(e * Math.PI * 3)); ring.width = ring.height = CELL * (2.0 + 0.6 * e);
      if (badge) { badge.x = bx + (Math.random() * 2 - 1) * 4 * e; badge.y = by + (Math.random() * 2 - 1) * 4 * e; }
      sunG.alpha = 0.9 * Math.sin(e * Math.PI);
    });
    if (badge) badge.position.set(bx, by);
    ring.destroy(); sunG.destroy();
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
  const kept = B.flat().filter(p=>p?.roamer);
  for (const p of kept) liftTo(p,1);
  const suns = (st.suns || []).map(u => [B[u.col][u.row], u]).filter(([p]) => p);
  if (suns.length) {
    caption(kept.length ? 'ROAMING WILDS STAY' : suns.length === 1 ? 'THE SUN BURNS OUT: ONE USE' : 'THE SUNS BURN OUT: ONE USE');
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
  caption(carried.some(m=>B[m.col][m.row]?.roamer) ? 'ROAMING WILDS HOLD' : fell.length ? `TUMBLE: THE SUN FALLS AND KEEPS ITS x${fell[0].mult}` : carried.length ? `TUMBLE: THE x${carried[0].mult} SUN WAITS FOR A WIN` : 'TUMBLE: NEW SYMBOLS DROP IN');
  T('tumble', { drops: st.drops.length, carried: carried.length });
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
  dimExcept([st.cell], st.to === 'survive' ? 0.2 : 0.4);   // the board steps back under the pass and the word
  if (B[col][row]) B[col][row].root.alpha = 0;
  const HERO = 3.0;   // flyer box scale: the figure spans about 40% of the board
  const ic = makeFlyer(); ic.position.set(x, y); ic.scale.set(0.9); ic.face(st.to === 'sea' || x <= F.sun.x ? 1 : -1);
  const ring = glowAt(x, y, CELL * 1.8, 0xffd682); tween(ring, { alpha: 0.9 }, 140).then(() => tween(ring, { alpha: 0 }, 420).then(() => ring.destroy()));
  ic.clip('takeoff', false, 240);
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
    if (st.to === 'survive') dimExcept([], 0.09);   // the rarest line in the game: nothing behind it but stone (letters and Suns ran through the words)
    caption(st.to === 'survive' ? 'HE SURVIVES THE SUN AND THE SEA' : 'SUN: HIS CELL BECOMES A SUN, A WILD WITH A MULTIPLIER');
    particles(ic.x, ic.y, 'fire', 12, 60);
    await wait(450);
    if (st.to === 'survive') {
      const flash = glowAt(300, 300, 1200, 0xfff0c8); flash.alpha = 1; tween(flash, { alpha: 0 }, 700).then(() => flash.destroy());
      ic.clip('survive'); T('survives'); returnReaction('cheer'); frameFace('sun', null); frameFace('sea', 'survive');   // both cheated: the Sea sulks
      await tween(ic, { y: -200, alpha: 0 }, 700, E.in); ic.done(); tween(sg, { alpha: 0 }, 300).then(() => sg.destroy());
      await hold('survive'); await wait(500); await word.out(); undim(); frameFace('sea', null);
      const back = B[col][row]; if (back) { back.root.alpha = 0; tween(back.root, { alpha: 1 }, 260); }   // he comes home to his cell (it stayed an empty hole for the rest of the round)
      return;
    }
    particles(ic.x, ic.y, 'feather', 3, 30);
    const dir = Math.sign(ic.children[0] ? ic.children[0].scale.x : 1) || 1;
    await Promise.all([arc(ic, { x: ic.x, y: ic.y }, { x, y }, (x < 300 ? 1 : -1) * 40, 340, E.in), tween(ic.scale, { x: 1, y: 1 }, 340, E.in), tween(ic, { rotation: -2.4 * dir }, 340, E.in)]);
    tween(sg, { alpha: 0 }, 300).then(() => sg.destroy()); ic.done();
    returnReaction('flinch');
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
    ic.done(); burstAt(x, 588, CELL * 1.5, 'fx-splash', 420); particles(x, 590, 'foam', 10, 60); returnReaction('flinch');
    tween(sg, { alpha: 0 }, 300).then(() => sg.destroy());
    ctx.seaWord = word;
  }
}

// Several Icarus in a row with no win between them fly TOGETHER (Wax Flight, mock review 52 fix 1), and a flight that no win
// follows (it changes nothing that pays) plays short (fix 3). run = [{ f: flight step, after: [board | flood, fall] }].
// Phase A: every Icarus takes off at once (80 ms apart) and reaches the Sun or the Sea; one word for the whole run.
// Phase B: in record order, each Sun dives back into his cell (then the board snapshot), each Sea flood washes its column
// (then the refill). The record's steps run in order, so the board is resynced and checked exactly as before.
// Work in 600 x 600 well coordinates. Only visual positions are planned.
// This pure function is also used by the full-book geometry check.
function flightPaths(flights) {
  const N=24, clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const paths=flights.map((f,i)=>({i,sun:f.to!=='sea',px:50+100*f.cell.col,py:50+100*f.cell.row,pts:[]}));
  for(const isSun of [true,false]){
    const group=paths.filter(q=>q.sun===isSun).sort((a,b)=>a.px-b.px || (a.py-b.py)*(a.px<300?1:-1));
    const n=group.length;
    if(!n)continue;
    // Fan around the Sun. Keep each arriving silhouette off the face itself.
    // At seven and above, the second row nests between the first-row wings.
    const top=n<=6?n:Math.ceil(n/2), slots=[];
    for(let j=0;j<n;j++){
      const second=j>=top, count=second?n-top:top;
      const pitch=Math.min(164,488/Math.max(1,count-1));
      const shift=(j-(second?top:0)-(count-1)/2)*pitch;
      slots.push({x:300+shift,y:(second?180:78)+Math.abs(shift)*.135});
    }
    if(!isSun){
      // Project adjacent or same-column dives onto distinct splash points.
      // The wash itself stays on the recorded columns.
      const space=Math.min(106,502/Math.max(1,top-1));
      for(let j=0;j<n;j++){
        const first=j>=top?top:0, end=first? n:top;
        const lo=j===first?49:slots[j-1].x+space, hi=551-space*(end-1-j);
        const at=group[j].px;
        let a=j,b=j;
        while(a>first && group[a-1].px===at)a--;
        while(b+1<end && group[b+1].px===at)b++;
        slots[j]={x:clamp(at+(j-(a+b)/2)*space,lo,hi),y:j<top?561:455};
      }
    }
    const score=(p,s)=>Math.hypot(p.px-s.x,p.py-s.y)+.38*Math.abs(p.px-s.x);
    for(let round=0;round<n;round++){
      let changed=false;
      for(let j=0;j<n;j++)for(let k=j+1;k<n;k++){
        const a=group[j],b=group[k],u=slots[j],v=slots[k];
        if(score(a,u)+score(b,v)>score(a,v)+score(b,u)+.01){
          slots[j]=v;slots[k]=u;changed=true;
        }
      }
      if(!changed)break;
    }
    group.forEach((p,j)=>{
      const aim=slots[j],dx=aim.x-p.px;
      const outward=Math.abs(dx)>40?Math.sign(dx):(aim.x<300?-1:1);
      const lookRight=aim.x===300?p.px<=300:aim.x<300;
      p.dir=isSun?(lookRight?1:-1):outward;
      p.scale=isSun?[0,1.44,1.22,1.11,1.02,.94,.83][n]||.82:(n>=6 ? .80 : .9);
      const bow=outward*(isSun?(n===1?64:38):30);
      for(let k=0;k<=N;k++){
        const t=k/N, lift=Math.sin(t*Math.PI);
        const x=p.px+dx*t+bow*lift;
        const y=p.py+(aim.y-p.py)*t-lift*(isSun?42:55);
        p.pts.push({x:clamp(x,42,558),y:clamp(y,28,568)});
      }
    });
  }
  // Move the curved flight out of a head-on crossing *before* separation.
  // The closest point can be between samples, so project the relative
  // velocity onto each segment, and bank the whole approach to one side.
  if(paths.length>1)for(let pass=0;pass<4;pass++){
    let clear=true;
    for(let i=0;i<paths.length;i++) for(let j=i+1;j<paths.length;j++){
      const A=paths[i].pts,B=paths[j].pts;
      let best=85,ix=0,nx=0,ny=0;
      for(let k=0;k<N;k++){
        const x=A[k].x-B[k].x,y=A[k].y-B[k].y;
        const dx=A[k+1].x-B[k+1].x-x,dy=A[k+1].y-B[k+1].y-y;
        const u=clamp(-(x*dx+y*dy)/(dx*dx+dy*dy||1),0,1);
        const d=Math.hypot(x+dx*u,y+dy*u);
        if(d>=best)continue;
        best=d;ix=k+u;
        if(d>1){nx=(x+dx*u)/d;ny=(y+dy*u)/d}
        else{const norm=Math.hypot(dx,dy)||1;nx=dy/norm;ny=-dx/norm}
      }
      if(!ix)continue;
      clear=false;
      for(let k=1;k<N;k++){
        const w=Math.max(0,1-Math.abs(k-ix)/9);
        const f=.56*(105-best)*w*w*(3-2*w)*Math.min(1,k/ix,(N-k)/(N-ix));
        A[k].x=clamp(A[k].x+nx*f,42,558);A[k].y=clamp(A[k].y+ny*f,28,568);
        B[k].x=clamp(B[k].x-nx*f,42,558);B[k].y=clamp(B[k].y-ny*f,28,568);
      }
    }
    if(clear)break;
  }
  // Separate paths in the middle of a crossing. Share each correction over
  // neighbouring samples to keep wing speed continuous and endpoints fixed.
  for(let pass=0;pass<13;pass++){
    let clash=false;
    for(let k=1;k<N;k++)for(let i=0;i<paths.length;i++)for(let j=i+1;j<paths.length;j++){
      const a=paths[i].pts[k],b=paths[j].pts[k];
      let dx=a.x-b.x,dy=a.y-b.y,d=Math.hypot(dx,dy);
      const min=98+4*Math.sin(k*Math.PI/N);
      if(d>=min)continue;
      if(d<1){dx=i%2?1:-1;dy=0;d=1}
      clash=true;
      const f=.52*(min-d)/d;
      a.x=clamp(a.x+dx*f,42,558);b.x=clamp(b.x-dx*f,42,558);
      a.y=clamp(a.y+dy*f,28,568);b.y=clamp(b.y-dy*f,28,568);
    }
    if(!clash)break;
    if(pass<12)for(const {pts} of paths){
      const prev=pts.slice();
      for(let k=1;k<N;k++)pts[k]={x:prev[k].x*.5+(prev[k-1].x+prev[k+1].x)*.25,y:prev[k].y*.5+(prev[k-1].y+prev[k+1].y)*.25};
    }
  }
  for(const p of paths)for(let k=0;k<=N;k++){
    const a=p.pts[k], t=k/N;
    let margin=1.6;
    for(const other of paths)if(other!==p){
      const b=other.pts[k];
      margin=Math.min(margin,Math.hypot(a.x-b.x,a.y-b.y)/113);
    }
    a.size=Math.min(.84+(p.scale-.84)*t+.065*Math.sin(t*Math.PI),margin);
  }
  return paths;
}

async function stepFlightGroup(run, ctx, quick, wave=null) {
  const F = faces(), n = run.length, suns = run.filter(x => x.f.to === 'sun').length, seas = run.filter(x=>x.f.to==='sea').length;
  caption(n === 1 ? (run[0].f.to === 'sun' ? 'ICARUS FLIES: SUN' : 'ICARUS FLIES: SEA') : `${n} ICARUS FLY: ${suns ? suns + ' SUN' : ''}${suns && seas ? ', ' : ''}${seas ? seas + ' SEA' : ''}`);
  // no SUN / SEA word here: it landed on the top row, under the flyers; the caption and the lit face already say it
  const sg = suns ? glowAt(F.sun.x, F.sun.y, 460, 0xffb050) : null, wg = seas ? glowAt(F.sea.x, F.sea.y - 20, 440, 0x4fa3b8) : null;
  if (sg) tween(sg, { alpha: 0.7 }, 200); if (wg) tween(wg, { alpha: 0.6 }, 200);
  const tk = quick ? 170 : 200, up = quick ? 360 : 340, down = quick ? 260 : 230;
  const launch = (x, i) => {
    if (x.go) return x.go;
    const { col, row } = x.f.cell, px = cx(col), py = cy(row);
    T('flightStart', x.f.to); if (B[col][row]) B[col][row].root.alpha = 0;
    const ic = makeFlyer(); ic.position.set(px, py); ic.scale.set(0.9); ic.alpha = 0; ic.face(x.f.to === 'sea' || px <= F.sun.x ? 1 : -1); x.ic = ic;
    return x.go = wait(wave ? i * 20 : i * 80).then(async () => {
      ic.alpha = 1; ic.clip('takeoff', false, tk);
      await Promise.all([tween(ic, { y: py - 26 }, tk, E.out), tween(ic.scale, { x: 1.35, y: 1.35 }, tk, E.out)]);
      ic.clip('fly', true);
      if (x.f.to === 'sun') {
        const top = { x: F.sun.x + (px - F.sun.x) * 0.45 + (i % 3 - 1) * 26, y: 40 + (i % 2) * 22 };
        const big = n === 1 ? 2.1 : wave && n>=4 ? 1.27 : 1.7;
        await Promise.all([arc(ic, { x: ic.x, y: ic.y }, top, (px < 300 ? -1 : 1) * 50, up, E.inOut), tween(ic.scale, { x: big, y: big }, up, E.out)]);
        ic.clip('burn'); T('sunTakes'); if (FF.st.sun !== 'land') frameFace('sun', 'land'); particles(ic.x, ic.y, 'fire', 6, 30);
      } else {
        ic.clip('drag', false, quick ? 260 : 340); T('seaTakes'); if (FF.st.sea !== 'land') frameFace('sea', 'land');
        await Promise.all([tween(ic, { y: 650 }, quick ? 260 : 340, E.in), tween(ic, { rotation: 0.3 }, quick ? 260 : 340, E.in)]);
        burstAt(px, 588, CELL * 1.4, 'fx-splash', 320); particles(px, 590, 'foam', 6, 50); ic.done(); x.ic = null;
      }
    });
  };
  // the first wave: every Sea, and the Suns that land before the first wash. A Sun that lands later takes off on its own turn (the
  // Suns in a row together): they all used to go up at once and then hang over the top row, half faded, until the washes were done
  if (wave) {
    const survivors = run.filter(x=>x.f.to==='survive');
    const scarSea = run.filter(x=>x.f.scar && x.f.to==='sea').length;
    const boosted = run.filter(x=>x.f.rungs>0).length;
    const summary = [suns && suns+' TO THE SUN',seas && seas+' TO THE SEA'].filter(Boolean).join(', ');
    const allCells=run.map(x=>x.f.cell);
    const visible=allCells.slice();
    for(let c=0;c<R;c++)for(let r=0;r<H;r++) if(B[c][r]?.roamer) visible.push({col:c,row:r});
    T('waveStart',{count:n,suns,seas,boosted,scarSea});
    caption(survivors.length ? 'ICARUS DEFIES THE SUN' : summary);
    dimExcept(visible,.43);
    const signals=run.map(({f})=>{
      const s=sprite('glow',CELL*1.36); s.blendMode='add'; s.alpha=0;
      s.position.set(cx(f.cell.col),cy(f.cell.row)); s.tint=f.to==='sea'?0x50cfee:0xffc353;
      S.fx.addChild(s); tween(s,{alpha:.75},180); return s;
    });
    await wait(quick?225:420);await hold('waveStart');
    dimExcept(visible,.57);
    // All takeoffs share one clock. A returning flyer follows its exact route
    // backwards, so it's always clear which square receives the multiplier.
    const paths=flightPaths(run.map(x=>x.f));
    const takeoff=quick?138:176, air=quick?365:510, crest=quick?95:145;
    const origin=(x,i)=>{
      const p=paths[i], ic=makeFlyer();
      B[x.f.cell.col][x.f.cell.row].root.alpha=0;
      ic.position.set(p.px,p.py);ic.scale.set(.84);ic.face(p.dir);ic.clip('takeoff',false,takeoff);
      x.ic=ic;x.route=p;
      T('flightStart',x.f.to);
    };
    const position=(x,progress,back)=>{
      const p=x.route,ic=x.ic, t=progress*(p.pts.length-1), i=Math.min(p.pts.length-2,Math.floor(t));
      const a=p.pts[i],b=p.pts[i+1],u=t-i;
      ic.position.set(a.x+(b.x-a.x)*u,a.y+(b.y-a.y)*u);
      const size=a.size+(b.size-a.size)*u;
      if(back){
        ic.scale.set(size*(.44+.56*progress));
        ic.rotation=p.dir*(progress-1)*1.65;
      }else{
        const bank=Math.sin(progress*Math.PI)*Math.max(-.32,Math.min(.32,(b.x-a.x)*.024));
        ic.rotation=p.sun?bank:bank+.43*p.dir*progress;
        ic.scale.set(size*(p.sun?1:1-.32*progress*progress));
      }
    };
    const flyTogether=async()=>{
      if(!run.length)return;
      run.forEach(origin);
      T('flightFormation',paths.map(p=>({from:[p.px,p.py],to:[p.pts.at(-1).x,p.pts.at(-1).y],sun:p.sun})));
      await tween({t:0},{t:1},takeoff,E.lin,t=>{
        const dip=Math.sin(t*Math.PI)*6;
        for(const x of run){
          x.ic.y=x.route.py+dip;
          x.ic.scale.set(.84-.035*Math.sin(Math.PI*t));
        }
      });
      for(const x of run) x.ic.clip(x.route.sun?'fly':'drag',x.route.sun,x.route.sun?0:air);
      await tween({t:0},{t:1},air,E.inOut,t=>{
        for(const x of run)position(x,t,false);
      });
      // Let the faces react once per wave while each flyer gets its own contact.
      if(suns){
        frameFace('sun','land');
        // Sparks leave the painted rim. Keep the face and its reaction visible.
        if(!G.skip)for(let i=0;i<9;i++){
          const a=.18+i*(Math.PI-.36)/8, dx=Math.cos(a),dy=Math.sin(a);
          const spark=sprite('fx-ember',13);
          spark.blendMode='add';spark.position.set(F.sun.x+dx*44,F.sun.y+dy*40);
          S.fxTop.addChild(spark);
          tween(spark,{x:F.sun.x+dx*123,y:F.sun.y+dy*96,alpha:0},340,E.out).then(()=>spark.destroy());
        }
      }
      if(seas)frameFace('sea','land');
      if(!G.skip&&!lvl())boardShake(suns&&seas?2.8:1.9,138);
      for(const x of run){
        const {ic,route:p}=x;
        if(p.sun){
          if(x.f.to!=='survive')ic.clip('burn');
          T('sunTakes');
          particles(ic.x,ic.y,'fire',n>4?4:7,35);
          const flash=glowAt(ic.x,ic.y,126,0xff9b42);
          tween(flash,{alpha:.47},70).then(()=>tween(flash,{alpha:0},182)).then(()=>flash.destroy());
        }else{
          T('seaTakes');
          const splashX=ic.x, splashY=Math.min(595,ic.y+24);
          burstAt(splashX,splashY,152,'fx-splash',370);
          particles(splashX,splashY,'foam',7,60);
        }
      }
      await tween({t:0},{t:1},crest,E.out,t=>{
        for(const x of run)if(!x.route.sun){
          x.ic.y=x.route.pts.at(-1).y+55*t;
          x.ic.alpha=1-t;
        }
      });
      for(const x of run)if(!x.route.sun){x.ic.done();x.ic=null}
    };
    const flights=flyTogether();
    signals.forEach(s=>tween(s,{alpha:0},340).then(()=>s.destroy()));
    await flights;
    T('allAirborne',n);
    await hold('airborne');
    const returnSun = async x=>{
      const {col,row}=x.f.cell, px=cx(col), py=cy(row), ic=x.ic;
      await tween({t:0},{t:1},quick?286:354,E.in,t=>position(x,1-t,true));
      ic.done(); freePiece(B[col][row]);
      const sun=makePiece(SUNW,x.f.mult);put(sun,col,row);
      sun.root.scale.set(.25);tween(sun.root.scale,{x:1,y:1},220,E.back);
      burstAt(px,py,CELL*1.42);particles(px,py,'fire',5,38);
      T('sunLand',x.f.mult);
      if(x.f.scar){
        const tag=inscription('+1 STEP',20,111,26);tag.position.set(px,Math.max(18,py-38));S.fxTop.addChild(tag);
        wait(445).then(()=>tween(tag,{alpha:0,y:Math.max(10,py-61)},230)).then(()=>tag.destroy({children:true}));
      }
    };
    await Promise.all(run.filter(x=>x.f.to==='sun').map(returnSun));
    // A rare survival shares the same launch, then clears the crest alone.
    for(const x of survivors){
      const ic=x.ic, {col,row}=x.f.cell;
      dimExcept([],.09);
      caption('HE SURVIVES THE SUN AND THE SEA');
      await Promise.all([arc(ic,{x:ic.x,y:ic.y},{x:F.sun.x,y:110},ic.x<300?-24:24,300,E.inOut),
        tween(ic.scale,{x:2.45,y:2.45},300,E.out)]);
      const word=slamWord('t-survives',400,540,undefined,null);
      const flash=glowAt(300,300,1200,0xfff0c8);
      flash.alpha=1;tween(flash,{alpha:0},700).then(()=>flash.destroy());
      ic.clip('survive');T('survives');returnReaction('cheer');
      frameFace('sun',null);frameFace('sea','survive');
      await tween(ic,{y:-200,alpha:0},700,E.in);ic.done();
      await hold('survive');await wait(500);await word.out();
      frameFace('sea',null);
      const back=B[col][row];if(back)tween(back.root,{alpha:1},260);
    }
    undim();
    const swept = wave.flights.filter(f=>f.to==='sun' && wave.wash.includes(f.cell.col));
    const moving = wave.wash.flatMap(col=>B[col].filter(p=>p?.roamer));
    const savedDiscs = wave.wash.flatMap(col=>B[col].flatMap((p,row)=>p?.sym===DISC?[{p,col,row}]:[]));
    const discLabel = savedDiscs.length===1?'SUN DISC STAYS':'SUN DISCS STAY';
    const washLabel = swept.length ? (swept.length===1 ? '1 SUN WILD WASHED AWAY' : swept.length+' SUN WILDS WASHED AWAY') : '';
    if(suns){await wait(swept.length ? 620 : 215);await hold('sun')}
    if (wave.wash.length) {
      if(swept.length)caption('SEA SWEEPS SUN WILDS AWAY');
      else if(savedDiscs.length)caption(discLabel);
      else if(scarSea)caption('FIRE SCAR   10% SEA');
      else if(moving.length)caption('ROAMING WILDS STAY');
      else caption(wave.wash.length===1?'SEA WASHES ONE COLUMN':'SEA WASHES '+wave.wash.length+' COLUMNS');
      await Promise.all(wave.wash.map(col=>stepFlood({col,wave:true},ctx,true)));
      const cleared=swept.filter(({cell})=>B[cell.col][cell.row]===null).map(f=>f.mult);
      const kept=moving.filter(p=>!p.root.destroyed&&B.flat().includes(p)).map(p=>p.mult);
      T('seaResolve',{cleared,kept,expected:swept.length,protected:moving.length});
      if(savedDiscs.length)caption(kept.length?'DISCS AND ROAMING WILDS STAY':discLabel);
      else if(kept.length)caption(kept.length===1?'ROAMING WILD STAYS':'ROAMING WILDS STAY');
      else if(washLabel)caption(washLabel);
      await hold('washed');
    }
    if(wave.drops.length) {
      const refill=[];
      for(const {col,row,sym} of wave.drops) {
        if(B[col][row])freePiece(B[col][row]);
        const p=makePiece(sym);B[col][row]=p;
        p.root.position.set(cx(col),cy(row)-615);
        refill.push(wait((H-1-row)*22).then(()=>fallTo(p,cy(row),390,.58)));
      }
      await Promise.all(refill);
    }
    if(savedDiscs.length){
      const stayed=savedDiscs.filter(({p,col,row})=>p===B[col][row]&&!p.root.destroyed&&wave.grid[col][row]===DISC);
      T('discWash',{before:savedDiscs.length,after:stayed.length,spots:stayed.map(({col,row})=>[col,row])});
      await hold('discSafe');
    }
    resync(wave.grid,wave.mults,'opening-wave');
    T('waveEnd',{count:n,suns,seas,remaining:B.flat().filter(p=>p?.sym===9).length});
    if(!scarSea&&!washLabel&&!moving.length&&!savedDiscs.length)caption(summary+(boosted?'   SCAR BOOST':''));
    await hold('wave');await wait(swept.length||savedDiscs.length?850:quick?275:560);
    if(!survivors.length)returnReaction('flinch');frameFace('sun',null);frameFace('sea',null);
    if(sg)tween(sg,{alpha:0},260).then(()=>sg.destroy());
    if(wg)tween(wg,{alpha:0},260).then(()=>wg.destroy());
    undim();return;
  }


  const firstSea = run.findIndex(x => x.f.to === 'sea');
  await Promise.all(run.filter((x, i) => x.f.to === 'sea' || firstSea < 0 || i < firstSea).map(launch));
  if (!quick) await wait(160);
  for (let ri = 0; ri < run.length; ri++) {
    const x = run[ri];
    if (x.f.to === 'sun') {
      if (!x.go) { const wave = []; for (let j = ri; j < run.length && run[j].f.to === 'sun'; j++) wave.push(run[j]); if (sg) tween(sg, { alpha: 0.7 }, 160); await Promise.all(wave.map(launch)); await wait(120); }
      const { col, row } = x.f.cell, px = cx(col), py = cy(row), ic = x.ic, dir = Math.sign(ic.children[0] ? ic.children[0].scale.x : 1) || 1;
      await Promise.all([arc(ic, { x: ic.x, y: ic.y }, { x: px, y: py }, (px < 300 ? 1 : -1) * 30, down, E.in), tween(ic.scale, { x: 1, y: 1 }, down, E.in), tween(ic, { rotation: -2.4 * dir }, down, E.in)]);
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
  if (quick && suns && !G.freeSpin) await wait(620);   // base: this Sun wins nothing and burns away next; it stays long enough to be read (it was gone in a fifth of a second)
  returnReaction('flinch'); frameFace('sun', null); frameFace('sea', null);
  if (sg) tween(sg, { alpha: 0 }, 260).then(() => sg.destroy()); if (wg) tween(wg, { alpha: 0 }, 260).then(() => wg.destroy());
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
// over the column and drains back. All of its paint is cut from the HUBRIS crest painting (fx/crest.png, baked by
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
  const cap = key => { const t = tex[key], src = t.source.resource; return canvasTex(t.width, t.height, (g, w, h) => { g.drawImage(src, 0, 0, w, h); featherX(g, w, h, 0.2); }); };   // the lip melts into the neighbours (it ended on a straight cut)
  return (seaTex = { depth, swell, capA: cap('fx-sea-capA'), capB: cap('fx-sea-capB') });
}
async function stepFlood(st, ctx, quick) {
  const c = st.col, x0 = c * CELL, mid = x0 + CELL / 2, col = new PIXI.Container(); S.fx.addChild(col); T('flood', c);
  const safe = B[c].filter(p=>p?.roamer || p?.sym===DISC);
  if(safe.length) {
    if(!st.wave)caption(safe.some(p=>p.sym===DISC)?'SUN DISCS STAY':'ROAMING WILDS STAY');
    for (const p of safe) { S.fxTop.addChild(p.root); liftTo(p,1.11); }
    if(safe.some(p=>p.roamer))T('roamSea',safe.filter(p=>p.roamer).map(p=>p.roamer));
  }
  const st2 = seaTextures(), FOOT = 650, WW = CELL + 24, xl = x0 - 12;   // the water starts under the well's lower edge (the Sea god), out of sight
  const btex = tex['fx-sea-body'], bk = WW / btex.width;
  const body = new PIXI.TilingSprite({ texture: btex, width: WW, height: 1 }); body.tileScale.set(bk, bk); body.tilePosition.y = c * 97; body.x = xl; body.y = FOOT; col.addChild(body);
  const depth = new PIXI.Sprite(st2.depth); depth.x = xl; depth.width = WW; depth.y = FOOT; depth.height = 1; col.addChild(depth);
  const sw = new PIXI.TilingSprite({ texture: st2.swell, width: WW, height: 1 }); sw.tileScale.set(WW / 64, 1.3); sw.x = xl; sw.y = FOOT; sw.alpha = 0.16; col.addChild(sw);
  const CAP_W = CELL + 44, CAP_H = 80, flip = c % 2 ? -1 : 1;   // the lip breaks a little over the neighbours, soft-edged; alternate columns curl the other way
  const capB = new PIXI.Sprite(st2.capB), capA = new PIXI.Sprite(st2.capA);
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
      gone--; if (safe.includes(B[c][gone])) continue; const p = B[c][gone]; B[c][gone] = null;
      if (p) Promise.all([tween(p.root, { y: p.root.y - CELL * 0.45, alpha: 0 }, 170, E.out), tween(p.root.scale, { x: 0.82, y: 0.82 }, 170)]).then(() => freePiece(p));
    }
    if (!crowned && top < 40) { crowned = true; particles(mid, 60, 'foam', 4, 70, S.fx); }   // it breaks at the well's top, inside it (a splash crown there hung in the air over the frame after the water had gone)
  });
  for (let r = 0; r < H; r++) if (B[c][r] && !safe.includes(B[c][r])) { freePiece(B[c][r]); B[c][r] = null; }
  await hold('sea');
  capA.alpha = 0.85;   // draining: the lip rides the falling surface back into the sea
  o.p = 0; await tween(o, { p: 1 }, drain, E.in, e => setLevel(TOP1 + (TOP0 + CAP_H - TOP1) * e, e, false));
  burstAt(mid, 604, CELL * 1.3, 'fx-splash', 300); particles(mid, 600, 'foam', 3, 50, S.fx);   // it lands back in the sea
  col.destroy({ children: true });
  for(const p of safe){ S.pieces.addChild(p.root); liftTo(p,1); }
  if (ctx.seaWord) { await ctx.seaWord.out(); ctx.seaWord = null; }
  if (!quick) frameFace('sea', null);   // a flight group calms the faces itself after its last flood
  undim();
}

// where the trigger word goes: the height where the word (the middle four columns) and the count under it cover the fewest discs,
// nearest the middle, so it never lies on the discs that won it
function wordRow(cells) {
  let best = 300, bs = 1e9;
  for (let y = 120; y <= 500; y += 10) {
    let hit = 0; for (const q of cells) { if (q.col === 0 || q.col === R - 1) continue; const d = cy(q.row), top = Math.max(d - 42, y - 98), bot = Math.min(d + 42, (q.col === 2 || q.col === 3) ? y + 92 : y + 18); hit += Math.max(0, bot - top); }
    const sc = hit * 10 + Math.abs(y - 300); if (sc < bs) { bs = sc; best = y; }
  }
  return best;
}
// The bonus trigger is a jackpot (BELLS.md s4): the board freezes 250 ms, the alarm bell loops, each Sun Disc pulses in turn with a bell
// one step higher, then one white flash, one shake and coins from every disc; the caller slams the bonus name with the air horn.
async function jackpotPulses(cells) {
  T('jackpotFreeze', cells.length);
  if (lvl() < 2) await wait(250);
  audio.bellLoop('jackpotBell', true);
  const ws = S.board.scale.x;
  for (let i = 0; i < cells.length; i++) {
    const x = cells[i], p = B[x.col][x.row]; if (p) pulseOn(p); burstAt(cx(x.col), cy(x.row), CELL * 2);
    const at = S.wellBox.toGlobal({ x: cx(x.col), y: cy(x.row) });
    audio.snd('bellHit', audio.ladder(i)); coinBurst(at, 8); bellFlash(at.x, at.y, CELL * ws * 2.4, 260);
    await wait(lvl() < 2 ? 220 : 80);
  }
  if (lvl() < 2) await wait(1800);   // the alarm runs on; the room holds its breath
  const W0 = app.screen.width, H0 = app.screen.height;
  bellFlash(W0 / 2, H0 / 2, Math.max(W0, H0) * 1.3, 420, 0xffffff, 0.95); boardShake(9, 420);
  for (const x of cells) coinBurst(S.wellBox.toGlobal({ x: cx(x.col), y: cy(x.row) }), 8);
  T('jackpotSlam');
}
async function jackpotName() { audio.bellLoop('jackpotBell', false); audio.snd('airHorn', 1); await wait(lvl() < 2 ? 520 : 150); audio.snd('crowdCheer', 1); }
async function stepScatter(st, retrig) {
  pulseOff(); dimExcept(st.cells, 0.16);
  if (!retrig) await jackpotPulses(st.cells);
  else st.cells.forEach(x => { const p = B[x.col][x.row]; if (p) pulseOn(p); burstAt(cx(x.col), cy(x.row), CELL * 2); });
  T(retrig ? 'retrigger' : 'trigger', st.count);
  const n = retrig ? st.add : st.spins;
  if (!retrig) {
    const tier = st.tier || 'WAX', count = st.count;
    const max = tier === 'MAX', hidden = tier === 'HIDDEN', solar = tier === 'SUPER';
    const two = count === 4 || count === 6;
    const title = max ? 'MAX WIN' : hidden ? 'HIDDEN FLIGHT' : solar ? 'SUPER SUN FLIGHT' : 'WAX FLIGHT';
    const key = max ? 't-maxwin' : hidden ? 't-hiddenflight' : solar ? 't-supersunflight' : 't-waxflight';
    const line = max ? '15,000x' : two ? '10 + 2 FREE SPINS' : n + ' FREE SPINS';
    const reason = count + ' SUN DISCS' + (solar ? '    SUPER' : '');
    caption(count + ' SUN DISCS   ' + title + '   ' + line);
    T('sunAward',{count,tier,spins:n,line});
    const wy = wordRow(st.cells), panel = new PIXI.Container(); panel.position.set(300,wy);
    S.fxTop.addChild(panel);
    const glow = sprite('shade'); glow.width=655; glow.height=270; glow.alpha=.87; panel.addChild(glow);
    const countText = inscription(reason,32,424,39); countText.y=-82; panel.addChild(countText);
    const banner = showWord(key,wy-19,hidden ? 430 : max ? 332 : 385,true);
    const detailKey = 'award-' + line;
    if (!tex[detailKey]) tex[detailKey] = wordTex(line,82);
    const text = sprite(detailKey); text.y=58;
    text.scale.set(Math.min(442/text.texture.width,64/text.texture.height)); panel.addChild(text);
    panel.alpha = 0; tween(panel,{alpha:1},155);
    await jackpotName();
    if(two) {
      await wait(530); audio.snd('bellHit',audio.ladder(5)); const sc = text.scale.x;
      text.scale.set(sc*1.23); tween(text.scale,{x:sc,y:sc},300,E.back);
      const at = text.getGlobalPosition(); bellFlash(at.x,at.y,S.board.scale.x*305,270,0xffbe4f,.46);
    }
    await wait(two || max ? 1730 : 1490); await hold('scatter');
    await Promise.all([banner.out(),tween(panel,{alpha:0},205)]);
    panel.destroy({children:true}); pulseOff(); undim(); return;
  }


  caption(retrig ? `${st.count} SUN DISCS: +${n} FREE SPINS` : `${st.count} SUN DISCS: WAX FLIGHT, ${n} FREE SPINS`);
  const wy = wordRow(st.cells), w = showWord(retrig ? 't-freespins' : 't-waxflight', wy - 40, 396, true);
  const num = carved((retrig ? '+' : '') + n, 70); num.position.set(300, wy + 20); num.alpha = 0; S.fxTop.addChild(num); tween(num, { alpha: 1 }, 160);
  if (!retrig) { await jackpotName(); await wait(900); } else { await wait(2100); }
  await hold(retrig ? 'retrigger' : 'scatter');   // a retrigger was gone in 0.8 s
  await Promise.all([w.out(), tween(num, { alpha: 0 }, 200)]); num.destroy({ children: true }); pulseOff(); undim();   // the count leaves with its word (it stayed behind alone)
}

// A bought flight opens with a pre-spin (Oz, 12-18): the base board drops and lands the sun discs that trigger it, like a
// natural trigger, before the card. Presentation only: the book has no base spin for a buy, so the board is drawn here with
// plain symbols and no 5-cluster (nothing that looks like an unpaid win), 3 discs for Wax Flight, 5 for Sun Flight.
function preSpinGrid(discs) {
  const g = [[0, 5, 6, 1, 7, 8], [5, 2, 6, 8, 3, 7], [6, 7, 4, 5, 0, 8], [1, 8, 5, 7, 6, 2], [7, 3, 8, 6, 5, 4], [8, 6, 7, 2, 5, 1]];
  const rows = [3, 1, 4, 2, 3, 0];
  for (const c of (discs === 5 ? [0,1,2,3,4] : [0,2,4])) g[c][rows[c]] = DISC;
  return g;
}
async function preSpin(mode, spins) {
  const discs = mode === 'SUPER' ? 5 : 3, grid = preSpinGrid(discs);
  if (!grid) return;
  T('preSpin', { mode, discs });
  mascotNudge('spin');
  await stepDrop({ grid, mults: [] }, { kind: 'base' });
  const cells = []; for (let c = 0; c < R; c++) for (let r = 0; r < H; r++) if (grid[c][r] === DISC) cells.push({ col: c, row: r });
  pulseOff(); dimExcept(cells, 0.16);
  await jackpotPulses(cells);
  T('trigger', discs);   // the trigger sound, as on a natural trigger
  caption(mode === 'SUPER' ? `${discs} SUN DISCS: SUPER SUN FLIGHT, ${spins} FREE SPINS` : `${discs} SUN DISCS: WAX FLIGHT, ${spins} FREE SPINS`);
  const wk = mode === 'SUPER' ? 't-supersunflight' : 't-waxflight', w = tex[wk] && tex[wk] !== PIXI.Texture.EMPTY ? showWord(wk, wordRow(cells) - 40, 396, true) : null;   // Sun Flight names itself too (its board stood dark with no word)
  await jackpotName(); await wait(600); await hold('scatter');
  if (w) await w.out();
  pulseOff(); undim(); caption('');
}

const scarMap = new Map();
// A fire scar is a burn on the board cell, drawn on the stone UNDER the symbols (S.under), so it never hides one and never moves.
// (It used to ride inside the piece on its cell and was hidden on every tumble, so all the scars blinked out and back each time.)
// The burn itself is the mark; a Sun landing on a scar climbs one step (scarStep 1 in the math) and lands with that step added.
const scarCracks = new Set(), scarEmbers = new Set();
let scarT = null;
function scarTexs() {   // one burn, drawn once: an uneven patch of char and the thin ember line where it stopped
  if (scarT) return scarT;
  const N = 192, R0 = 74, rim = a => R0 + 5 * Math.sin(a * 3 + 1) + 4 * Math.sin(a * 7 + 2.4) + 3 * Math.sin(a * 13 + 0.7) + 2 * Math.sin(a * 23 + 4), path = (g, d) => { g.beginPath(); for (let i = 0; i <= 180; i++) { const a = i / 180 * Math.PI * 2, q = rim(a) + d; g.lineTo(N / 2 + Math.cos(a) * q, N / 2 + Math.sin(a) * q); } g.closePath(); };
  const ch = canvasTex(N, N, g => { g.fillStyle = 'rgba(6,4,3,0.16)'; for (let d = 9; d >= -8; d -= 1.7) { path(g, d); g.fill(); } });
  const em = canvasTex(N, N, g => { g.lineJoin = 'round';
    g.strokeStyle = 'rgba(255,96,16,0.07)'; for (let w = 3; w <= 26; w += 2) { g.lineWidth = w; path(g, 0); g.stroke(); }   // softness in layers: Safari has no canvas blur
    for (let i = 0; i < 180; i++) { const a = i / 180 * Math.PI * 2, b = (i + 1.4) / 180 * Math.PI * 2, k = 0.5 + 0.5 * Math.sin(a * 5 + 1.2) * Math.sin(a * 11 + 0.4); g.strokeStyle = `rgba(255,${Math.round(140 + 80 * k)},${Math.round(50 + 70 * k)},${(0.15 + 0.85 * k).toFixed(2)})`; g.lineWidth = 1.2 + 2.6 * k; g.beginPath(); g.moveTo(N / 2 + Math.cos(a) * rim(a), N / 2 + Math.sin(a) * rim(a)); g.lineTo(N / 2 + Math.cos(b) * rim(b), N / 2 + Math.sin(b) * rim(b)); g.stroke(); } });
  return scarT = { char: ch, ember: em };
}
function scarDecal(c, r) {
  const g = new PIXI.Container();
  const t = scarTexs(), turn = ((c * 7 + r * 3) % 8) * Math.PI / 4, ch = new PIXI.Sprite(t.char), coals = new PIXI.Sprite(t.ember);
  for (const q of [ch, coals]) { q.anchor.set(0.5); q.width = q.height = CELL * 1.04; q.rotation = turn; g.addChild(q); }
  coals.blendMode = 'add'; scarCracks.add(coals);   // black char under the symbol, only its rim still glows, so every letter colour stays clear on it
  const glow = sprite('glow', CELL * 0.95); glow.blendMode = 'add'; glow.tint = 0xff8a2a; glow.alpha = 0.07; g.addChild(glow);
  for (let i = 0; i < (PHONE ? 1 : 4); i++) { const e = sprite('glow', CELL * 0.13); e.blendMode = 'add'; e.tint = 0xffb04a; const ea = rnd() * 6.28, er = CELL * (0.36 + rnd() * 0.08); e.position.set(Math.cos(ea) * er, Math.sin(ea) * er); e._ph = rnd() * 6.28; g.addChild(e); scarEmbers.add(e); }
  return g;
}
function drawScar(c, r, level = 1) {   // on the stone under the pieces: it stays while symbols fall past it and shows on an empty board
  const key = c * 6 + r; if (scarMap.has(key)) return;
  const g = scarDecal(c, r); g.position.set(cx(c), cy(r)); g.alpha = 0; S.under.addChild(g); tween(g, { alpha: 1 }, 240);
  scarMap.set(key, { level, destroy: () => { if (!g.destroyed) g.destroy({ children: true }); } });
}
function scarTick() {   // the embers and cracks under every scar breathe (one shared ticker)
  if (!scarMap.size) return; const k = clock / 600;
  for (const e of scarEmbers) { if (e.destroyed) { scarEmbers.delete(e); continue; } e.alpha = 0.35 + 0.35 * Math.sin(k + e._ph); }
  for (const g of scarCracks) { if (g.destroyed) { scarCracks.delete(g); continue; } g.alpha = 0.8 + 0.2 * Math.sin(k * 0.7 + g.parent.x); }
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
}
async function stepScar(st) {
  caption('EVERY SUN LEAVES A FIRE SCAR: A NEW SUN THERE GROWS BIGGER');
  T('scar', st.cells.length);
  for (const s of st.cells) { drawScar(s.col, s.row, s.level || 1); burstAt(cx(s.col), cy(s.row), CELL * 1.6, 'fx-burst', 380, S.under); particles(cx(s.col), cy(s.row), 'ember', 6, 40); }   // the burst ignites under the symbol, never over its letter (81 #4)
  await wait(550); await hold('scar');
}

async function playSpin(sp, ctx) {
  const plate=ctx.tiered || (sp.kind==='free' && !!tierOf(sp.win));
  const breakdown=sp.steps.reduce((a,st)=>a+(st.t==='win'?st.clusters.length:0),0)>1;
  T('spin', { kind: sp.kind, index: sp.index, of: sp.of });
  mascotNudge('spin');
  G.chain = 0; G.chainFree = sp.kind === 'free'; G.freeSpin = sp.kind === 'free';
  const lastWin = sp.steps.reduce((a, s, k) => s.t === 'win' ? k : a, -1);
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
      case 'wave': await stepFlightGroup(st.flights.map(f=>({f,after:[]})),ctx,sp.kind==='base'&&st.flights.length<3,st);break;
      case 'win': await stepWin(st, ctx, i === lastWin && sp.kind !== 'free' && !ctx.tiered, plate, breakdown); break;
      case 'remove': await stepRemove(st); break;
      case 'fall': await stepFall(st); break;
      case 'flight': await stepFlight(st, ctx); break;
      case 'board': resync(st.grid, st.mults, 'board'); break;
      case 'flood': await stepFlood(st, ctx); break;
      case 'scatter': await stepScatter(st, false); break;
      case 'retrigger': await stepScatter(st, true); setLeft(sp.of - sp.index); break;
      case 'scar': await stepScar(st); break;
      case 'max': case 'cap': caption('MAX WIN 15,000x'); if (!plate) await countTo(Math.round(st.total * ctx.bet), 600); break;
      default: throw new ApiError('ERR_HTTP', 0);
    }
  }
  if (!sp.steps.some(s => s.t === 'win' || s.t === 'cap')) caption(sp.kind === 'free' ? 'NO WIN THIS SPIN' : '');
  if(sp.roam) T('roamSettled',B.flat().filter(p=>p?.roamer).map(p=>({id:p.roamer,col:Math.round((p.root.x-cx(0))/CELL),row:Math.round((p.root.y-cy(0))/CELL),mult:p.mult})));
  G.chain = 0;
  if (!plate || G.skip) showWin(Math.round(sp.total * ctx.bet));
  G.freeSpin = false;
  // Keep the previous bonus sum fixed until the free-spin plaque lands.
  if (!G.skip && sp.kind === 'free' && tierOf(sp.win)) {
    if (DEBUG) T('freeSpinTier', { index: sp.index, win: Math.round(sp.win * ctx.bet), total: STATE.win });
    mascot('cheer');
    await showTier(sp.win, ctx.bet);
    showWin(Math.round(sp.total * ctx.bet));
    if (DEBUG) T('freeSpinTierEnd', { index: sp.index, total: STATE.win });
  }
  await wait(sp.kind === 'free' ? 160 : 120);
}

// ---------- round flow (Stake RGS: authenticate, play, end-round) ----------
async function auth(j) {
  if (REPLAY) return replayBoot();
  if (!Number.isSafeInteger(j.balance?.amount)) throw new ApiError("ERR_HTTP", 0);
  const c = j.config || {}, bl = betLevels(c), F = c.jurisdiction || {};
  STATE.balance = j.balance.amount; STATE.levels = bl.levels; STATE.bet = bl.def; STATE.betIdx = Math.max(0, STATE.levels.indexOf(STATE.bet)); STATE.modes = c.betModes || {}; STATE.flags = F;
  STATE.prices = (await (await fetch('assets/rules.json')).json()).prices;
  setAutoDisabled(F.disabledAutoplay || F.disabledAutoPlay);
  G.noSkip = !!(F.disabledSlamstop || F.disabledSlamStop);
  G.noSpace = !!F.disabledSpacebar; G.minRound = +F.minimumRoundDuration || 0;
  if (F.disabledBuyFeature || F.disabledBuyBonus) { G.noBuy = true; S.btn.buy.visible = false; S.btn.buy.eventMode = 'none'; }
  if (F.disabledTurbo) { setSpeed(0); S.btn.turbo.visible = false; S.btn.turbo.eventMode = 'none'; }
  refreshHud(); layout();
  if (j.round && j.round.active) {   // an unfinished round plays out after the board is up, at its own bet; the bet stays there afterwards
    const a = +j.round.amount;
    if (!(Number.isSafeInteger(a) && a > 0)) throw new ApiError('ERR_HTTP', 0);
    STATE.bet = a; if (STATE.levels.includes(a)) STATE.betIdx = STATE.levels.indexOf(a); refreshHud();
    T('resume', { mode: j.round.mode, betID: j.round.betID, bet: STATE.bet }); G.resume = j.round;
  }   // an unfinished round plays out after the board is up
}
// replay: one round from /bet/replay, no wallet call; SPIN plays it (again)
async function replayBoot() {
  const p = replayParams();
  const d = await call(`/bet/replay/${encodeURIComponent(p.game)}/${encodeURIComponent(p.version)}/${encodeURIComponent(p.mode)}/${encodeURIComponent(p.event)}`, null);
  if (!d.state?.[0]?.state?.spins?.length || !Number.isFinite(+d.payoutMultiplier)) throw new ApiError('ERR_HTTP', 0);
  const cost = +d.costMultiplier > 0 ? +d.costMultiplier : { BASE: 1, ANTE: 1.5, BUY: 100, SUPER: 300 }[p.mode];
  STATE.prices = (await (await fetch('assets/rules.json')).json()).prices;
  G.replay = { mode: p.mode, amount: p.amount, payoutMultiplier: +d.payoutMultiplier, payout: Math.round(+d.payoutMultiplier * p.amount), costMultiplier: cost, active: false, state: d.state };
  STATE.balance = 0; STATE.levels = [p.amount]; STATE.bet = p.amount; STATE.betIdx = 0; STATE.modes = { [p.mode]: { cost } };
  setAutoDisabled(true); G.noBuy = true; S.btn.buy.visible = false; S.btn.buy.eventMode = 'none';
  for (const k of ['minus', 'plus', 'turbo']) { S.btn[k].visible = false; S.btn[k].eventMode = 'none'; }   // replay: nothing to bet or speed up
  G.hideBalance = true; STATE.flags = {disabledTurbo:true}; G.turbo = 0; drawTurbo();   // replay has no wallet: no balance on the HUD
  refreshHud(); layout();
  G.replayText = socialText(`REPLAY: ${({ BUY: 'WAX FLIGHT', SUPER: 'SUPER SUN FLIGHT', ANTE: 'HUBRIS BET' })[p.mode] || 'BASE GAME'}, bet ${money(p.amount)} x ${cost.toLocaleString('en-US')} = ${money(Math.round(p.amount * cost))}`);
  replayLine(G.replayText + '. Press SPIN to play it.'); T('replay', { mode: p.mode, event: p.event });
}
function onSpin() {
  if (!ready || document.querySelector('#hb-err.on')) return;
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
  if (REPLAY || !ready || !Object.hasOwn(STATE.prices,mode) || !STATE.levels.includes(STATE.bet) || document.querySelector('#hb-err.on')) return { refused: true };
  if (G.busy || !S.caption) return null;   // the HUD is not built yet (only the test surface can ask this early)
  if (mode !== 'BASE' && G.noBuy) return { refused: true };
  const cost = Math.round(STATE.bet * modeCost(mode));   // Engine guideline: check the balance before /wallet/play, never rely on ERR_IPB alone
  if (STATE.balance < cost) { T('playRefused', { mode, why: 'balance', cost, balance: STATE.balance }); caption('NOT ENOUGH BALANCE'); fail({ code: 'ERR_IPB' }); return { refused: true }; }
  setBusy(true); G.skip = false; STATE.win = 0; refreshHud();
  let j;
  try { j = await call('/wallet/play', { mode, amount: STATE.bet }); }
  catch (e) { const code = String(e.code || e.message || e); T('playRefused', { mode, why: code }); caption(code === 'ERR_IPB' ? 'NOT ENOUGH BALANCE' : ''); if (code !== 'ERR_IPB' && code !== 'ERR_GLE') ready = false; fail(e); G.skip = false; setBusy(false); return { refused: true }; }
  if (!Number.isSafeInteger(j.balance?.amount) || !j.round?.state?.[0]?.state?.spins?.length) {
    ready = false; setBusy(false); fail(new ApiError('ERR_HTTP', 0)); return { refused: true };
  }
  STATE.balance = j.balance.amount; refreshHud();
  setBusy(false);
  return showRound(j.round, mode, { skipped: G.skip });
}
// play out one round record: a new paid round, an unfinished round on launch (resume) or a replay (no wallet call)
async function showRound(round, mode, o) {
  if (G.busy) return null;
  let result = { refused: false, bonus: false };
  setBusy(true); G.skip = !!o.skipped; STATE.win = 0; refreshHud(); audio.resetEvents();
  const t0 = performance.now();
  try {
    const rec = round.state[0].state, bet = round.amount, ctx = { bet, mode, tiered: !rec.spins.some(sp => sp.kind === 'free') && !!tierOf(rec.win) }, payout = round.payout != null ? round.payout : Math.round(round.payoutMultiplier * bet);
    result.bonus = rec.spins.some(sp => sp.kind === 'free');
    // a round that shows late art (Wax Flight, a win tier, He Survives) has it loaded and on the GPU before anything moves
    if (result.bonus) await needLate('bonus');
    else if (tierOf(rec.win) || rec.spins.some(sp => sp.steps.some(s => s.t === 'max' || s.flights?.some(f => f.to === 'survive')))) await needLate('round', [...TIER_ART, 't-survives']);
    if (mode === 'SUPER' || rec.bonus?.tier === 'SUPER') {
      await loadSunArt();
      tex['t-supersunflight'] ||= wordTex('SUPER SUN FLIGHT', 112);
    }
    if (rec.bonus?.tier === 'HIDDEN') {
      if(!tex['t-hiddenflight']) tex['t-hiddenflight']=wordTex('HIDDEN FLIGHT',112);
      await loadHiddenArt();
    }
    if (o.replay) replayLine(G.replayText);
    if (o.resume) caption('FINISHING YOUR LAST ROUND');
    T('round', { mode, pay: round.payoutMultiplier, spins: rec.spins.length, resume: !!o.resume, replay: !!o.replay });
    if ((mode === 'BUY' || mode === 'SUPER') && !o.resume && rec.spins[0]?.kind === 'free') await preSpin(mode, rec.bonus ? rec.bonus.spins : rec.spins[0].of);
    for (const sp of rec.spins) {
      if (sp.kind === 'free' && !bonusState.active) await enterBonus(rec.bonus ? rec.bonus.spins : sp.of, mode, rec.bonus);
      if (sp.kind === 'free') {   // The spin's own snapshot always wins, including an empty list.
        G.skip = false; setLeft(sp.of - sp.index);
        const sc = sp.scars ?? (sp.index === 1 ? rec.bonus?.scars : null);
        if (sp.index === 1 && (mode === 'SUPER' || rec.bonus?.tier === 'SUPER') && !o.resume && sc && sc.length) await headStart(sc);
        setScars(sc);
      }
      await playSpin(sp, ctx);
    }
    if (!ctx.tiered || G.skip) showWin(Math.round(rec.win * bet));
    await clearSuns();
    if (bonusState.active) { caption(''); await exitBonus(rec.win, bet, rec.spins.filter(sp => sp.win > 0).length <= 1); setScars([]); releaseBonusArt(); }   // no bonus caption carries into base
    else if (tierOf(rec.win) && !G.skip) {
      mascot('cheer');
      await showTier(rec.win, bet);
      showWin(Math.round(rec.win * bet));
    }
    if (S.lines.children.length || S.labels.children.length) { pulseOff(true); S.lines.removeChildren().forEach(g => g.destroy({ children: true })); S.labels.removeChildren().forEach(g => g.destroy({ children: true })); }   // a capped round ends on its win step (no remove step): its comets and pay badges go here
    if (G.minRound) { const left = G.minRound * 1000 - (performance.now() - t0); if (left > 0) await new Promise(r => setTimeout(r, left)); }
    if (round.active && payout > 0 && !o.replay) { const e = await call('/wallet/end-round'); STATE.balance = e.balance.amount; }
    STATE.win = payout; refreshHud();
    caption(payout ? `ROUND WIN ${money(payout)}` : '');
    if (o.replay) replayLine(`${G.replayText}. WIN ${money(payout)} (${round.payoutMultiplier.toLocaleString('en-US', { maximumFractionDigits: 2 })}x). Press SPIN to play it again.`);
    T('roundEnd', { mode, pay: round.payoutMultiplier, win: payout, record: Math.round(rec.win * bet), shown: STATE.win, balance: STATE.balance, resume: !!o.resume, replay: !!o.replay });
  } catch (e) { console.error(e); T('error', String(e.code || e.message || e)); result.refused = true; ready = false; showError(errText(e), false); }
  G.skip = false; setBusy(false);
  return result;
}

let frames = 0, fpsT = performance.now(), fps = 60; const fpsLog = [];
main().then(() => {
  fpsT = performance.now(); frames = 0;
  app.ticker.add(() => { frames++; const now = performance.now(); if (now - fpsT >= 500) { fps = Math.round(frames * 1000 / (now - fpsT)); loadWatch(fps); fpsLog.push({ t: Math.round(now), fps, busy: G.busy }); if (fpsLog.length > 600) fpsLog.shift(); frames = 0; fpsT = now; } });
}).catch(e => { console.error(e); T('fatal', String(e && e.message || e)); document.getElementById('boot')?.remove(); showError(errText(e), false); });
