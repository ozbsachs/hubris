// HUBRIS, Stage 4 "one screen": one playable style frame on the locked math (base game only).
// PixiJS 8 (vendor/pixi.min.mjs) + Rigby2D's own PixiJS runtime (vendor/rigby-pixi.mjs) for the symbol idles and the mascot.
// Rounds come from the local mock server (tools/serve.js), which plays books sampled from the real engine.
// Plumbing reused from Time's Up (RGS contract, round flow ideas); the look is HUBRIS only.
import * as PIXI from '../vendor/pixi.min.mjs';
import { rigbyPixi } from '../vendor/rigby-pixi.mjs';
const { loadRigby, RigbySkeleton } = rigbyPixi(PIXI);
import * as FX from './fx.js';
// bonus stage modules (bonuses, bet modes, Fate Wheel, win tiers): they get one context object `X` from main()
import { BONUS_ASSETS, initKit, stepParticles, cardWaiting, cardGo } from './fxkit.js';
import { initBonus, bonusState, enterBonus, exitBonus, spinStart, landWilds, beforeFlight, afterFlight, spinFlightsDone, afterSpin, lastFlight } from './bonus.js';
import { initBuy, openBuy, buyOpen, closeBuy, buyNow } from './buy.js';
import { initFate, playWheel } from './fate.js';
import { initWinTier, showTier, tierOf } from './wintier.js';
// polish bar line 21: logo plate + WIN UP TO 15,000x, the Sun ladder strip, the near-trigger tease, the rules screen
import { initPlate, placePlateLaptop, placePlatePhone, placeLadder, ladderLand, ladderReset, teaseOn, teaseOff, teaseAddDisc, teasing } from './plate.js';
import { initRules, openRules, rulesOpen } from './rules.js';
import { audio, initAudio, onTrace } from './audio.js';   // sound: most cues come from the trace (onTrace), a few are called where they happen

// ---------- params, trace ----------
const Q = new URLSearchParams(location.search);
const RGS = (location.protocol === 'https:' ? 'https://' : 'http://') + (Q.get('rgs_url') || location.host);
const SID = Q.get('sessionID') || 'demo';
const CURRENCY = (Q.get('currency') || 'USD').toUpperCase();
const SPEED = +(Q.get('speed') || 1);          // tests may slow or speed everything
const HOLD = +(Q.get('hold') || 0);            // screenshots: pause this many ms at each key moment
const API = 1e6;
const trace = [];
const DEBUG = Q.has('debug');
const T = (ev, data) => { if (DEBUG) console.log('T', ev, JSON.stringify(data)); trace.push({ t: Math.round(performance.now()), ev, data }); if (trace.length > 400) trace.shift(); try { onTrace(ev, data); } catch (e) { console.warn('audio', e); } };

// ---------- server ----------
// static play page (no server): window.HUBRIS_STATIC (set by tools/build-static.js) or &static=1 routes every call to the in-browser
// mock RGS (rgs-local.js), same API and answers as tools/serve.js, books from books/ next to the page. Play money, local sample.
const STATIC = !!window.HUBRIS_STATIC || Q.get('static') === '1';
let LOCAL = null;
async function call(path, body) {
  if (STATIC) {
    const j = await LOCAL.call(path, Object.assign({ sessionID: SID }, body || {}));
    if (!j || j.error) throw new Error((j && j.error) || 'ERR_HTTP');
    return j;
  }
  const r = await fetch(RGS + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(Object.assign({ sessionID: SID }, body || {})) });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || j.error) throw new Error((j && j.error) || 'ERR_HTTP');
  return j;
}

// ---------- assets ----------
const SYM_IDS = ['h1-helmet', 'h2-wing', 'h3-labyrinth', 'h4-amphora', 'h5-wreath', 'l1-A', 'l2-K', 'l3-Q', 'l4-J', 'w-wild', 's-scatter'];
const IC = 9, SC = 10;
const UI = ['frame', 'bg-land', 'bg-port', 'btn-spin', 'btn-buy', 'btn-menu', 'btn-sound', 'btn-info', 'btn-turbo', 'btn-minus', 'btn-plus',
  'w-balance', 'w-win', 'w-bet', 't-sun', 't-sea', 't-survives', 't-freespins', 't-soon', 't-totalwin', 't-base', 't-boost', 't-super', 't-fate', 't-bigwin', 'logo', 't-winupto', 't-upto'];
const GLYPHS = { '0': 'd-0', '1': 'd-1', '2': 'd-2', '3': 'd-3', '4': 'd-4', '5': 'd-5', '6': 'd-6', '7': 'd-7', '8': 'd-8', '9': 'd-9', '$': 'd-dollar', 'x': 'd-x', '.': 'd-dot', ',': 'd-comma' };
const tex = {}, rigData = {};
let META, BMETA;

async function loadAll() {
  const bar = document.getElementById('bootbar');
  META = await (await fetch('assets/ui/meta.json')).json();
  const list = [];
  for (const n of UI) list.push([n, `assets/ui/${n}.${n.startsWith('bg-') ? 'jpg' : 'png'}`]);
  for (const g of Object.values(GLYPHS)) list.push([g, `assets/ui/${g}.png`]);
  for (const s of SYM_IDS) list.push(['still-' + s, `assets/sym/${s}.jpg`]);
  list.push(...BONUS_ASSETS);
  BMETA = await (await fetch('assets/bonus/meta.json')).json();
  list.push(['ground', 'assets/sym/ground.jpg']);
  let done = 0; const total = list.length + SYM_IDS.length + 1 + (STATIC ? 5 : 0);
  const tick = () => { done++; bar.style.width = Math.round(done / total * 100) + '%'; };
  const books = STATIC ? import('./rgs-local.js').then(async m => { LOCAL = m; await m.init('books/', tick); T('static', { modes: m.modeCount() }); }) : null;
  await Promise.all(list.map(async ([k, u]) => { tex[k] = await PIXI.Assets.load(u); tick(); }));
  // the game's own fonts (assets/fonts, SIL OFL): the rules text and the play-money note; never a system font
  try { await Promise.all(['700 20px HubrisTitle', '700 20px HubrisBody'].map(f => document.fonts.load(f))); } catch (e) { T('fontErr', String(e && e.message || e)); }
  if (books) await books;
  // the Rigby rigs; a rig that will not load falls back to its still and says so (E9)
  await Promise.all([...SYM_IDS, 'mascot'].map(async id => {
    try { rigData[id] = await loadRigby(`assets/rigs/${id}/${id}.json`, `assets/rigs/${id}/${id}.atlas`); }
    catch (e) { rigData[id] = null; T('fallback', { from: 'rig ' + id, to: 'still', why: String(e && e.message || e) }); console.warn('rig fallback', id, e); }
    tick();
  }));
}

// ---------- tweens (one runner; skip finishes everything at once) ----------
const tweens = new Set();
const E = { lin: t => t, out: t => 1 - (1 - t) * (1 - t) * (1 - t), in: t => t * t, inOut: t => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2,
  back: t => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); } };
const G = { turbo: false, skip: false, busy: false, sound: true };
const pace = () => (G.turbo ? 0.5 : 1) / SPEED * (G.skip ? 0.04 : 1);
function tween(obj, to, ms, ease = E.out, onUpdate) {
  return new Promise(res => {
    const from = {}; for (const k in to) from[k] = obj[k];
    const tw = { obj, to, from, dur: Math.max(1, ms * pace()), t: 0, ease, onUpdate, res };
    tweens.add(tw);
  });
}
const wait = ms => tween({}, {}, ms);
function stepTweens(dt) {
  for (const tw of [...tweens]) {
    tw.t += dt; const p = Math.min(1, tw.t / tw.dur), e = tw.ease(p);
    try {
      for (const k in tw.to) tw.obj[k] = tw.from[k] + (tw.to[k] - tw.from[k]) * e;
      if (tw.onUpdate) tw.onUpdate(e, p);
    } catch (err) { tweens.delete(tw); tw.res(); T('tweenErr', String(err && err.message || err)); continue; }   // a target destroyed mid-tween never stalls the round
    if (!(p < 1)) { tweens.delete(tw); tw.res(); }
  }
}
function skipNow() { if (!G.busy) return; G.skip = true; for (const tw of [...tweens]) tw.t = tw.dur; T('skip'); }
// screenshots: &hold=<ms> pauses at every key moment; &holdat=<name>:<n> pauses only at the n-th time that moment comes (with &hold, default 10 min)
const HOLDAT = (Q.get('holdat') || '').split(':'), holdSeen = {};
async function hold(name) {
  T('hold', name); holdSeen[name] = (holdSeen[name] || 0) + 1;
  if (HOLDAT[0]) { if (name === HOLDAT[0] && holdSeen[name] === +(HOLDAT[1] || 1)) { T('holding', name); await new Promise(r => setTimeout(r, HOLD || 600000)); } return; }
  if (HOLD) await new Promise(r => setTimeout(r, HOLD));
}

function canvasTex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return PIXI.Texture.from(c); }
// ---------- effect art: painted tiles and particles, the flight rig and the mascot reactions live in fx.js ----------
async function makeFxTextures() {
  // the soft light used under the flight and behind the turbo button (a light, not a painting)
  const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
  const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(255,214,130,1)'); r.addColorStop(.5, 'rgba(242,140,40,.45)'); r.addColorStop(1, 'rgba(242,140,40,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128);
  tex.glow = PIXI.Texture.from(c);
  await FX.initFx({ PIXI, app, S, tex, rigData, loadRigby, RigbySkeleton, tween, wait, E, G, T, hold, pace: () => pace(), CELL, TILE, H, numberSprite,
    dimAll, undimAll, giveRig, cellXY, showWord, FR: () => FR, META: () => META });
  tex.fire = tex['fx-fire']; tex.water = tex['fx-water'];
}

// ---------- carved number strings ----------
function numberSprite(str, height) {
  const c = new PIXI.Container(); let x = 0; const gh = META.digits.glyphs['0'][1];
  for (const ch of str) { const k = GLYPHS[ch]; if (!k) continue; const s = new PIXI.Sprite(tex[k]); s.scale.set(height / gh); s.x = x; c.addChild(s); x += s.width * (ch === '.' || ch === ',' ? 0.92 : 0.86); }
  c.pivot.set(x / 2, 0); c._w = x; c._h = height; return c;
}
const money = units => { const v = units / API, s = v.toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ','); return (CURRENCY === 'USD' ? '$' : '') + s; };

// ---------- app + scene ----------
const app = new PIXI.Application();
const S = {};   // scene parts
const BOARD = { cell: 100 };
let FR;         // frame geometry in board units

async function main() {
  initAudio({ T, G });
  await app.init({ resizeTo: window, background: '#0d0b0a', antialias: true, resolution: Math.min(window.devicePixelRatio || 1, 2), autoDensity: true, preference: 'webgl' });
  await loadAll();
  await makeFxTextures();
  initModules();
  document.getElementById('boot').remove();
  document.body.appendChild(app.canvas);
  app.ticker.add(t => stepTweens(t.deltaMS)); app.ticker.add(pulseTick); app.ticker.add(t => stepParticles(t.deltaMS));
  buildScene();
  initBonus(X);
  initPlate(X); initRules(X);
  layout();
  window.addEventListener('resize', layout);
  window.addEventListener('keydown', e => { if (e.code === 'Space') { if (rulesOpen()) return; e.preventDefault(); if (buyOpen()) return; onSpin(); } });
  await auth();
  T('ready');
}

function frameGeometry(cs) {
  const [fw, fh] = META.frame, [wx0, wy0, wx1, wy1] = META.frameWell, k = 600 / (wx1 - wx0);
  const left = wx0 * k * cs, right = (fw - wx1) * k * cs, top = wy0 * k, bottom = (fh - wy1) * k;
  return { k, cs, left, right, top, bottom, w: left + 600 + right, h: top + 600 + bottom, wellX: left, wellY: top,
    stoneTop: META.stoneY[0] * k, stoneBottom: top + 600 + (META.stoneY[1] - wy1) * k };
}

function buildFrame(cs) {
  // nine slices cut at the well's edges: the middle row stretches to make the well square, side columns squeeze on phones
  const f = S.frame; f.removeChildren();
  const [fw, fh] = META.frame, [wx0, wy0, wx1, wy1] = META.frameWell, g = frameGeometry(cs);
  const xs = [0, wx0, wx1, fw], ys = [0, wy0, wy1, fh], tx = [0, g.left, g.left + 600, g.w], ty = [0, g.top, g.top + 600, g.h];
  for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
    if (i === 1 && j === 1) continue;
    const t = new PIXI.Texture({ source: tex.frame.source, frame: new PIXI.Rectangle(xs[i], ys[j], xs[i + 1] - xs[i], ys[j + 1] - ys[j]) });
    const s = new PIXI.Sprite(t); s.x = tx[i]; s.y = ty[j]; s.width = tx[i + 1] - tx[i] + (i < 2 ? 0.6 : 0); s.height = ty[j + 1] - ty[j] + (j < 2 ? 0.6 : 0); f.addChild(s);
  }
  FR = g;
}

function buildScene() {
  S.bg = new PIXI.Sprite(tex['bg-land']); app.stage.addChild(S.bg);
  S.mascotLayer = new PIXI.Container(); app.stage.addChild(S.mascotLayer);
  S.board = new PIXI.Container(); app.stage.addChild(S.board);
  S.frame = new PIXI.Container(); S.board.addChild(S.frame);
  S.wellBox = new PIXI.Container(); S.board.addChild(S.wellBox);   // everything inside the well, in well units (0..600)
  S.wellBg = new PIXI.Graphics().rect(0, 0, 600, 600).fill(0x0d0b0a); S.wellBox.addChild(S.wellBg);
  S.reels = new PIXI.Container(); S.wellBox.addChild(S.reels);
  S.wellMask = new PIXI.Graphics().rect(0, 0, 600, 600).fill(0xffffff); S.wellBox.addChild(S.wellMask); S.reels.mask = S.wellMask;
  S.fx = new PIXI.Container(); S.wellBox.addChild(S.fx);
  S.fxMask = new PIXI.Graphics().rect(0, 0, 600, 600).fill(0xffffff); S.wellBox.addChild(S.fxMask); S.fx.mask = S.fxMask;
  S.fxTop = new PIXI.Container(); S.wellBox.addChild(S.fxTop);   // unmasked: the flying Icarus, words, win labels
  buildReels();
  // mascot: the Icarus rig, idle. His feet stay on one spot (house rule): only the layout moves the spot.
  if (rigData.mascot) {
    const m = new RigbySkeleton(rigData.mascot, { animation: 'idle', ticker: app.ticker });
    m.update(0); const b = m.getLocalBounds(); S.mascot = m; S.mascotBounds = { x: b.x, y: b.y, w: b.width, h: b.height };
    S.mascotLayer.addChild(m);
  } else T('fallback', { from: 'mascot rig', to: 'none', why: 'rig failed to load' });
  buildHud();
}

// ---------- reels and cells ----------
const R = 6, H = 6, CELL = 100, TILE = 98;
const rigPool = {};
function takeRig(id) {
  const key = SYM_IDS[id]; if (!rigData[key]) return null;
  const pool = rigPool[key] || (rigPool[key] = []);
  const sk = pool.pop() || new RigbySkeleton(rigData[key], { animation: 'idle', ticker: app.ticker });
  sk.autoUpdate = true; sk.scale.set(TILE / 512); sk.timeScale = 1; sk.state.setAnimation(sk.skeleton, 0, 'idle', true, 0);
  try { sk.update(Math.random() * 2.4); } catch (e) {}   // idles start out of step so the board breathes, not marches
  return sk;
}
function giveRig(sk) { if (!sk) return; sk.removeFromParent(); sk.autoUpdate = false; const key = sk._sym; (rigPool[key] || (rigPool[key] = [])).push(sk); }

class Cell {
  constructor(reel, row) {
    this.reel = reel; this.row = row;
    this.root = new PIXI.Container(); this.root.x = row; // set by layout
    this.base = new PIXI.Container(); this.root.addChild(this.base);
    this.ground = new PIXI.Sprite(tex.ground); this.ground.anchor.set(0.5); this.ground.width = this.ground.height = TILE; this.base.addChild(this.ground);
    this.still = new PIXI.Sprite(tex['still-h1-helmet']); this.still.anchor.set(0.5); this.still.width = this.still.height = TILE; this.base.addChild(this.still);
    this.wildLayer = new PIXI.Container(); this.root.addChild(this.wildLayer);
    this.rig = null; this.sym = 0; this.wild = null;
    this.root.position.set(row, 0);
  }
  setSymbol(id, live) {
    this.sym = id;
    this.still.texture = tex['still-' + SYM_IDS[id]]; this.still.width = this.still.height = TILE;
    if (this.rig) { giveRig(this.rig); this.rig = null; }
    if (live) {
      const sk = takeRig(id);
      if (sk) { sk._sym = SYM_IDS[id]; this.rig = sk; this.base.addChild(sk); this.still.visible = false; this.ground.visible = true; return; }
    }
    this.still.visible = true; this.ground.visible = false;
  }
  clearWild() { this.wildLayer.removeChildren(); this.wild = null; this.base.visible = true; }
  setWild(kind, mult) {
    // fire and water replace the tile; the sun (multiplier) sits on burning ground (painted looks in fx.js)
    if (kind !== 'fire' && kind !== 'water' && kind !== 'sun') return;
    const s = FX.dressWild(this, kind, mult);
    this.base.visible = false; this.wild = kind; if (kind === 'sun') { this.mult = mult; ladderLand(mult); }
    if (this.rig) { giveRig(this.rig); this.rig = null; }
    return s;
  }
}

function buildReels() {
  S.reelC = []; S.cells = []; S.strips = [];
  for (let r = 0; r < R; r++) {
    const rc = new PIXI.Container(); rc.x = r * CELL; S.reels.addChild(rc); S.reelC.push(rc);
    const col = []; for (let h = 0; h < H; h++) { const c = new Cell(r, h); c.root.position.set(CELL / 2, h * CELL + CELL / 2); rc.addChild(c.root); col.push(c); }
    S.cells.push(col);
    const strip = new PIXI.Container(); strip.visible = false; rc.addChild(strip);
    for (let i = 0; i < H + 2; i++) { const s = new PIXI.Sprite(tex['still-l1-A']); s.anchor.set(0.5); s.width = s.height = TILE; s.x = CELL / 2; strip.addChild(s); }
    S.strips.push(strip);
  }
  // an opening board (no win shown): a real-looking spread of the symbols
  const open = [[0, 5, 6, 1, 7, 8], [5, 2, 6, 8, 3, 7], [6, 7, 4, 5, 0, 8], [1, 8, 5, 7, 6, 2], [7, 3, 8, 6, 5, 4], [8, 6, 7, 2, 5, 1]];
  for (let r = 0; r < R; r++) for (let h = 0; h < H; h++) S.cells[r][h].setSymbol(open[r][h], true);
}

const randStill = () => tex['still-' + SYM_IDS[Math.random() < 0.06 ? IC : Math.floor(Math.random() * 9)]];

// one spin of the board: wind-up, reels spin, land left to right with a bounce. Tap skips.
async function spinBoard(rec) {
  const pre = rec.pre || rec.grid;
  for (let r = 0; r < R; r++) for (let h = 0; h < H; h++) { const c = S.cells[r][h]; c.clearWild(); c.root.tint = 0xffffff; c.root.scale.set(1); c.root.alpha = 1; }
  ladderReset();
  // wind-up
  await Promise.all(S.reelC.map((rc, r) => tween(rc, { y: -14 }, 110, E.out)));
  const spinning = S.reelC.map(() => true), speed = 3.2;   // cells per 100 ms
  const offs = S.reelC.map(() => 0);
  for (let r = 0; r < R; r++) {
    for (const c of S.cells[r]) c.root.visible = false;
    S.strips[r].visible = true; S.strips[r].children.forEach(s => { s.texture = randStill(); s.width = s.height = TILE; });
  }
  const spinTick = t => {
    for (let r = 0; r < R; r++) if (spinning[r]) {
      offs[r] += t.deltaMS * speed * CELL / 100 * (G.turbo ? 1.35 : 1) * (teasing() ? 0.42 : 1);   // the tease slows the reels still spinning
      while (offs[r] >= CELL) { offs[r] -= CELL; const ch = S.strips[r].children; const last = ch[ch.length - 1]; S.strips[r].removeChild(last); last.texture = randStill(); last.width = last.height = TILE; S.strips[r].addChildAt(last, 0); }
      S.strips[r].children.forEach((s, i) => { s.y = (i - 1) * CELL + CELL / 2 + offs[r]; s.scale.y = s.scale.x * 1.08; });
    }
  };
  app.ticker.add(spinTick);
  S.reelC.forEach(rc => { rc.y = 0; });
  T('spinStart');
  await wait(380);
  const stagger = 115;
  let discs = 0;   // sun-disc scatters landed so far (near-trigger tease, visual only: the book already holds the result)
  for (let r = 0; r < R; r++) {
    if (r) await wait(stagger + (teasing() ? (r === R - 1 ? 900 : 620) : 0));
    spinning[r] = false; S.strips[r].visible = false;
    const col = S.cells[r];
    for (let h = 0; h < H; h++) { col[h].setSymbol(pre[r][h], false); col[h].root.visible = true; }
    S.reelC[r].y = -CELL * 1.2;
    wait(110).then(() => audio.reelStop(r, pre));   // the thud when the reel first meets its place (the back ease crosses home early)
    tween(S.reelC[r], { y: 0 }, 260, E.back).then(() => { for (let h = 0; h < H; h++) col[h].setSymbol(pre[r][h], true); T('reelLand', r); });
    for (let h = 0; h < H; h++) if (pre[r][h] === SC) { discs++; if (teasing()) teaseAddDisc(col[h]); }
    if (!teasing() && discs >= 2 && r < R - 1) {
      const dc = []; for (let rr = 0; rr <= r; rr++) for (let h = 0; h < H; h++) if (pre[rr][h] === SC) dc.push(S.cells[rr][h]);
      teaseOn(dc); teaseDim(r, true); T('teaseAt', { reel: r, discs }); await wait(260); await hold('tease');
    } else if (teasing()) teaseDim(r, true);
  }
  await wait(270);
  if (teasing()) { await hold('tease-landed'); teaseDim(R - 1, false); await teaseOff(); }
  app.ticker.remove(spinTick);
  for (let r = 0; r < R; r++) { S.reelC[r].y = 0; for (let h = 0; h < H; h++) if (!S.cells[r][h].rig && rigData[SYM_IDS[pre[r][h]]]) S.cells[r][h].setSymbol(pre[r][h], true); }
  T('land');
}

// tease: the landed reels darken a little (sun discs stay lit), the reels still spinning dim with them; off restores
function teaseDim(upTo, on) {
  const d = 0xa8a8a8;
  for (let r = 0; r < R; r++) {
    const landed = r <= upTo;
    if (landed) for (let h = 0; h < H; h++) { const c = S.cells[r][h]; c.root.tint = on && c.sym !== SC ? d : 0xffffff; }
    S.strips[r].tint = on && !landed ? d : 0xffffff;
  }
}

// ---------- dim helper ----------
function dimAll(level, except) {
  const ex = new Set((except || []).map(([r, h]) => r * H + h)), o = { v: 0 }, from = [];
  for (let r = 0; r < R; r++) for (let h = 0; h < H; h++) from.push(S.cells[r][h].root.tint);
  const target = Math.round(255 * level);
  return tween(o, { v: 1 }, 160, E.out, e => {
    for (let r = 0; r < R; r++) for (let h = 0; h < H; h++) { const c = S.cells[r][h]; const t = ex.has(r * H + h) ? 255 : Math.round(255 + (target - 255) * e); c.root.tint = (t << 16) | (t << 8) | t; }
  });
}
function undimAll() { return dimAll(1); }

// ---------- words over the board ----------
function showWord(key, y = 300, scale = 0.62) {
  const s = new PIXI.Sprite(tex[key]); s.anchor.set(0.5); s.x = 300; s.y = y; const sc = Math.min(scale * 600 / s.texture.width * 1.0, 1.25); s.scale.set(sc * 0.6); s.alpha = 0;
  S.fxTop.addChild(s);
  tween(s, { alpha: 1 }, 140); tween(s.scale, { x: sc, y: sc }, 260, E.back);
  return { s, out: async () => { await tween(s, { alpha: 0 }, 200); s.destroy(); } };
}
function particles(x, y, kind, n, spread) { FX.particles(x, y, kind, n, spread); }

// ---------- the Icarus flight ----------
const cellXY = (r, h) => [r * CELL + CELL / 2, h * CELL + CELL / 2];
const flight = (f, all) => FX.flight(f, all);   // takeoff, flight to the sun or the sea, He Survives slow-mo, the landing (fx.js)

// after the flights the board must match the engine's record exactly (stacks, chain flights, sticky scars)
function reconcile(rec) {
  const W = new Map(rec.wilds.map(w => [w.reel * H + w.row, w]));
  for (let r = 0; r < R; r++) for (let h = 0; h < H; h++) {
    const c = S.cells[r][h], w = W.get(r * H + h);
    if (w) { if (w.mult > 1 && c.wild !== 'sun') c.setWild('sun', w.mult); else if (!c.wild) c.setWild('fire'); }
    else { if (c.wild) c.clearWild(); if (c.sym !== rec.grid[r][h] || (!c.rig && rigData[SYM_IDS[rec.grid[r][h]]])) c.setSymbol(rec.grid[r][h], true); }
    c.root.scale.set(1);
  }
}
// wilds already on the board when it lands (sticky scars, Daedalus): shown at once, before any flight
function preWilds(rec) {
  const made = new Set();
  for (const f of rec.flights || []) { made.add(f.reel * H + f.row); (f.fire || []).forEach(([r, h]) => made.add(r * H + h)); if (f.flood != null) for (let h = 0; h < H; h++) made.add(f.flood * H + h); }
  for (const w of rec.wilds) if (!made.has(w.reel * H + w.row)) { const c = S.cells[w.reel][w.row]; if (w.mult > 1) c.setWild('sun', w.mult); else c.setWild(rec.daedalus && rec.daedalus.reel === w.reel && rec.daedalus.row === w.row ? 'water' : 'fire'); }
}

// ---------- wins ----------
function winCells(rec, way) {
  const W = new Set(rec.wilds.map(w => w.reel * H + w.row)), out = [];
  for (let r = 0; r < way.count; r++) for (let h = 0; h < H; h++) { const i = r * H + h; if (W.has(i) || rec.grid[r][h] === way.symbol) out.push([r, h]); }
  return out;
}
function winLabel(units, x, y, size = 64) {
  const c = new PIXI.Container(); const n = numberSprite(money(units), size); const w = n._w + size * 0.9, hgt = size * 1.45;
  const plate = new PIXI.Graphics().roundRect(-w / 2, -hgt * 0.18, w, hgt, hgt * 0.3).fill({ color: 0x0d0b0a, alpha: 0.82 }).stroke({ width: 3, color: 0xb08a3e });
  c.addChild(plate); c.addChild(n); c.position.set(Math.max(w / 2 + 4, Math.min(600 - w / 2 - 4, x)), y - size / 2); S.fxTop.addChild(c);
  c.scale.set(0.6); c.alpha = 0; tween(c, { alpha: 1 }, 120); tween(c.scale, { x: 1, y: 1 }, 240, E.back);
  return { c, out: async () => { await tween(c, { alpha: 0 }, 150); c.destroy({ children: true }); } };
}
const pulses = new Set();
function pulse(cells, on) {
  for (const p of pulses) { p.c.root.scale.set(1); if (p.c.rig) p.c.rig.timeScale = 1; }
  pulses.clear();
  if (!on) return;
  for (const [r, h] of cells) { const c = S.cells[r][h]; pulses.add({ c, t0: performance.now() }); if (c.rig) c.rig.timeScale = 2.2; }
}
const pulseTick = () => { const now = performance.now(); for (const p of pulses) p.c.root.scale.set(1 + 0.07 * Math.sin((now - p.t0) / 120)); };

async function showWins(rec, bet) {
  const ways = (rec.ways || []).filter(w => w.pay > 0).sort((a, b) => b.pay - a.pay);
  if (!ways.length) return;
  const all = []; const seen = new Set();
  for (const w of ways) for (const rc of winCells(rec, w)) { const k = rc[0] * H + rc[1]; if (!seen.has(k)) { seen.add(k); all.push(rc); } }
  const spinUnits = Math.round(rec.pay * bet);
  pulse(all, true); await dimAll(0.35, all);
  const lab = winLabel(spinUnits, 300, 300, 72); T('winAll', rec.pay);
  await hold('win');
  await wait(900); await lab.out();
  if (ways.length > 1) for (const w of ways.slice(0, 4)) {   // each way in turn, its own total, no maths in the label
    const cells = winCells(rec, w); pulse(cells, true); await dimAll(0.35, cells);
    const ys = cells.map(c => c[1]), my = (Math.min(...ys) + Math.max(...ys) + 1) / 2 * CELL;
    const l = winLabel(Math.round(w.pay * bet), (w.count / 2) * CELL, Math.max(60, Math.min(560, my)), 56); T('winWay', w.name);
    await wait(700); await l.out();
  }
  pulse(null, false); await undimAll();
}

// ---------- HUD ----------
function button(key, onTap) {
  const s = new PIXI.Sprite(tex[key]); s.anchor.set(0.5); s.eventMode = 'static'; s.cursor = 'pointer';
  s.on('pointerdown', () => { s._down = true; s.scale.set(s._sc * 0.93); });
  s.on('pointerupoutside', () => { s._down = false; s.scale.set(s._sc); });
  s.on('pointerup', () => { if (!s._down) return; s._down = false; s.scale.set(s._sc); if (key !== 'btn-spin') audio.cue('click'); onTap(); });
  s._sc = 1; S.hud.addChild(s); return s;
}
function setSize(s, w) { s._sc = w / s.texture.width; s.scale.set(s._sc); }
function buildHud() {
  S.hud = new PIXI.Container(); app.stage.addChild(S.hud);
  S.btn = {
    spin: button('btn-spin', onSpin), buy: button('btn-buy', () => openBuy()), menu: button('btn-menu', () => openBuy()),
    info: button('btn-info', () => openRules()), sound: button('btn-sound', () => { G.sound = !G.sound; S.btn.sound.alpha = G.sound ? 1 : 0.5; T('sound', G.sound); }),
    turbo: button('btn-turbo', () => { G.turbo = !G.turbo; drawTurbo(); T('turbo', G.turbo); }),
    minus: button('btn-minus', () => stepBet(-1)), plus: button('btn-plus', () => stepBet(1)),
  };
  S.btn.sound.alpha = G.sound ? 1 : 0.5;   // the stored Sound switch (audio.js)
  S.turboGlow = new PIXI.Sprite(tex.glow); S.turboGlow.anchor.set(0.5); S.turboGlow.blendMode = 'add'; S.turboGlow.visible = false; S.hud.addChildAt(S.turboGlow, 0);
  S.words = { balance: new PIXI.Sprite(tex['w-balance']), win: new PIXI.Sprite(tex['w-win']), bet: new PIXI.Sprite(tex['w-bet']) };
  for (const w of Object.values(S.words)) { w.anchor.set(0.5, 0); S.hud.addChild(w); }
  S.nums = { balance: new PIXI.Container(), win: new PIXI.Container(), bet: new PIXI.Container() };
  for (const n of Object.values(S.nums)) S.hud.addChild(n);
  S.overlay = new PIXI.Container(); app.stage.addChild(S.overlay);
  // tapping the board skips
  S.wellBg.eventMode = 'static'; S.wellBg.on('pointertap', () => skipNow());
}
function drawTurbo() { S.turboGlow.visible = G.turbo; S.btn.turbo.tint = G.turbo ? 0xfff0c0 : 0xffffff; }
const STATE = { balance: 0, win: 0, bet: 0, levels: [], betIdx: 0, boost: false, modes: {} };
function setNum(key, units, height) {
  const c = S.nums[key]; c.removeChildren(); const n = numberSprite(money(units), height || c._h || 30); c.addChild(n); c._w = n._w;
}
function refreshHud() { const h = S.hudNumH || 30; setNum('balance', STATE.balance, h); setNum('win', STATE.win, h * 1.15); setNum('bet', Math.round(STATE.bet * (STATE.boost ? modeCost('BOOST') : 1)), h); }   // BET shows what a spin costs (Duel Boost 1.5x)
const modeCost = m => (STATE.modes[m] && STATE.modes[m].cost) || 1;
function stepBet(d) { if (G.busy) return; STATE.betIdx = Math.max(0, Math.min(STATE.levels.length - 1, STATE.betIdx + d)); STATE.bet = STATE.levels[STATE.betIdx]; refreshHud(); T('bet', STATE.bet); }
function setBusy(b) { G.busy = b; for (const k of ['buy', 'menu', 'info', 'minus', 'plus']) S.btn[k].alpha = b ? 0.45 : 1; }

// ---------- the context the bonus stage modules use (they call these as they are) ----------
const X = {};
function initModules() {
  Object.assign(X, { PIXI, app, S, tex, rigData, RigbySkeleton, tween, wait, E, G, T, hold, skipNow, showWord, numberSprite, money, winLabel, particles, cellXY, dimAll, undimAll,
    canvasTex, STATIC, dressWild: FX.dressWild, multBadge: FX.multBadge, flyer: FX.flyer, fxBurst: FX.burst, R, H, CELL, TILE, STATE, RECTS, onLayout, refreshHud, modeCost, playRound, relayout: () => layout(), FR: () => FR, faces: FX.faces, pace: () => pace(), get META() { return META; } });
  initKit(X, BMETA); initBuy(X); initFate(X); initWinTier(X);
}

// ---------- layout (laptop 16:9 and phone portrait) ----------
const RECTS = {};
const onLayout = [];   // bonus stage hooks (background cover, the SPINS LEFT plaque)
function place(s, cx, cy, w) { setSize(s, w); s.x = cx; s.y = cy; }
function layout() {
  const W = app.screen.width, Hh = app.screen.height, portrait = W / Hh < 1.2;
  // background: cover
  S.bg.texture = tex[portrait ? 'bg-port' : 'bg-land'];
  const bs = Math.max(W / S.bg.texture.width, Hh / S.bg.texture.height); S.bg.scale.set(bs); S.bg.x = (W - S.bg.texture.width * bs) / 2; S.bg.y = (Hh - S.bg.texture.height * bs) / 2;
  buildFrame(portrait ? 0.5 : 1);
  S.wellBox.position.set(FR.wellX, FR.wellY);
  let sb, bx, by;
  const m = Math.round(Math.min(W, Hh) * 0.02);
  if (!portrait) {
    sb = Math.min((Hh - m * 2) / FR.h, (W * 0.44) / FR.w);
    bx = (W - FR.w * sb) / 2; by = (Hh - FR.h * sb) / 2;
  } else {
    sb = Math.min((W - m) / FR.w, (Hh * 0.70) / FR.h);
    bx = (W - FR.w * sb) / 2; by = m * 0.5;
  }
  S.board.scale.set(sb); S.board.position.set(bx, by);
  const boardR = { x: bx, y: by, w: FR.w * sb, h: FR.h * sb };
  const well = { x: bx + FR.wellX * sb, y: by + FR.wellY * sb, w: 600 * sb, h: 600 * sb };
  const stone = { x: bx, y: by + FR.stoneTop * sb, w: FR.w * sb, h: (FR.stoneBottom - FR.stoneTop) * sb };
  const sunW = META.sun[0] * FR.k, sunH = META.sun[1] * FR.k, sunX = FR.left + (META.sunAt[0] - META.frameWell[0]) * FR.k;
  const sunR = { x: bx + sunX * sb, y: by, w: sunW * sb, h: Math.max(0, FR.stoneTop) * sb };
  const seaX = FR.left + (META.seaAt[0] - META.frameWell[0]) * FR.k;
  const seaR = { x: bx + seaX * sb, y: by + FR.stoneBottom * sb, w: META.sea[0] * FR.k * sb, h: (FR.h - FR.stoneBottom) * sb };
  Object.assign(RECTS, { well, stone, sun: sunR, sea: seaR });
  placeLadder(portrait);   // the Sun ladder strip on the rail under the sun face (board units)
  const B = S.btn;
  if (!portrait) {
    // right column: small buttons, BALANCE, WIN, BET -/+, SPIN with turbo, BONUS BUY
    const zx = boardR.x + boardR.w, zw = W - zx, cx = zx + zw / 2, u = Math.min(zw * 0.8, Hh * 0.42);
    const small = Math.min(u * 0.22, Hh * 0.085);
    let y = m + small / 2 + Hh * 0.02;
    place(B.menu, cx - small * 1.2, y, small); place(B.info, cx, y, small); place(B.sound, cx + small * 1.2, y, small);
    y += small / 2 + Hh * 0.05;
    S.hudNumH = Math.round(Math.min(u * 0.11, Hh * 0.042));
    const wordH = S.hudNumH * 0.78;
    for (const [k, w] of Object.entries(S.words)) w.scale.set(wordH / w.texture.height);
    S.words.balance.position.set(cx, y); y += wordH + 4; S.nums.balance.position.set(cx, y); y += S.hudNumH + Hh * 0.03;
    S.words.win.position.set(cx, y); y += wordH + 4; S.nums.win.position.set(cx, y); y += S.hudNumH * 1.15 + Hh * 0.03;
    S.words.bet.position.set(cx, y); y += wordH + 4; S.nums.bet.position.set(cx, y);
    const pm = small * 0.82; place(B.minus, cx - u * 0.42, y + S.hudNumH / 2, pm); place(B.plus, cx + u * 0.42, y + S.hudNumH / 2, pm);
    y += Math.max(S.hudNumH, pm) + Hh * 0.05;
    const spin = Math.min(u * 0.52, Hh * 0.22);
    place(B.spin, cx, y + spin / 2, spin); place(B.turbo, cx + spin / 2 + small * 0.75, y + spin / 2, small * 0.9);
    y += spin + Hh * 0.035;
    place(B.buy, cx, y + u * 0.75 * 216 / 590 / 2, u * 0.75);
    // the logo plate: top of the left zone, over the sky
    const plateBottom = placePlateLaptop(m * 2, m * 1.5, boardR.x - m * 4, Hh * 0.3);
    // mascot: left zone, feet on a fixed spot near the bottom, never up into the plate
    if (S.mascot) {
      const zw2 = boardR.x - m * 2, footY = Hh - m - Hh * 0.04;
      const mh = Math.min(Hh * 0.78, zw2 * 0.98 / (S.mascotBounds.w / S.mascotBounds.h), footY - plateBottom - m * 2), ms = mh / S.mascotBounds.h;
      S.mascot.scale.set(ms); const footX = m + zw2 / 2;
      S.mascot.x = footX - (S.mascotBounds.x + S.mascotBounds.w / 2) * ms; S.mascot.y = footY - (S.mascotBounds.y + S.mascotBounds.h) * ms;
      RECTS.mascot = { x: footX - S.mascotBounds.w * ms / 2, y: footY - mh, w: S.mascotBounds.w * ms, h: mh };
    }
  } else {
    const small = Math.min(W * 0.105, Hh * 0.05), top = boardR.y + boardR.h + m * 0.6;
    place(B.menu, m + small / 2, m + small / 2, small); place(B.sound, W - m - small / 2, m + small / 2, small);
    place(B.info, m + small * 1.68, m + small / 2, small);   // top-left beside the menu, clear of the sun and the stone
    // controls row under the board: mascot | SPIN | turbo + buy
    const plateH = Math.round(Hh * 0.062);   // the logo plate band at the bottom
    const rowH = Math.min(Hh - top - m - Hh * 0.095 - plateH, W * 0.36);
    const spin = Math.min(rowH * 0.92, W * 0.27);
    place(B.spin, W / 2, top + rowH / 2, spin);
    const rx = W / 2 + spin / 2 + (W - (W / 2 + spin / 2)) / 2;
    place(B.turbo, rx, top + rowH * 0.25, small * 0.95);
    place(B.buy, rx, top + rowH * 0.72, Math.min(W * 0.3, (W / 2 - spin / 2) * 0.86));
    if (S.mascot) {
      const zw2 = W / 2 - spin / 2 - m * 1.5, mh = Math.min(rowH * 1.02, zw2 / (S.mascotBounds.w / S.mascotBounds.h)), ms = mh / S.mascotBounds.h;
      S.mascot.scale.set(ms); const footX = m + zw2 / 2, footY = top + rowH;
      S.mascot.x = footX - (S.mascotBounds.x + S.mascotBounds.w / 2) * ms; S.mascot.y = footY - (S.mascotBounds.y + S.mascotBounds.h) * ms;
      RECTS.mascot = { x: footX - S.mascotBounds.w * ms / 2, y: footY - mh, w: S.mascotBounds.w * ms, h: mh };
    }
    // HUD row at the bottom: BALANCE | WIN | BET -/+
    const hy = top + rowH + Hh * 0.012; S.hudNumH = Math.round(Math.min(W * 0.045, Hh * 0.024));
    const wordH = S.hudNumH * 0.8;
    for (const w of Object.values(S.words)) w.scale.set(wordH / w.texture.height);
    const cols = [W * 0.2, W * 0.5, W * 0.8];
    S.words.balance.position.set(cols[0], hy); S.nums.balance.position.set(cols[0], hy + wordH + 3);
    S.words.win.position.set(cols[1], hy); S.nums.win.position.set(cols[1], hy + wordH + 3);
    S.words.bet.position.set(cols[2], hy); S.nums.bet.position.set(cols[2], hy + wordH + 3);
    const pm = small * 0.72; place(B.minus, cols[2] - W * 0.145, hy + wordH * 0.9, pm); place(B.plus, cols[2] + W * 0.145, hy + wordH * 0.9, pm);
    const py = Math.max(hy + wordH + 3 + S.hudNumH * 1.15, B.minus.y + pm / 2) + m * 0.8;
    placePlatePhone(m, py, W - m * 2, Math.max(16, Math.min(Hh - m - py, plateH * 1.25)));
  }
  S.turboGlow.position.set(B.turbo.x, B.turbo.y); S.turboGlow.width = S.turboGlow.height = B.turbo.width * 1.9;
  refreshHud();
  for (const k in B) { const b = B[k].getBounds(); RECTS[k] = { x: b.x, y: b.y, w: b.width, h: b.height }; }
  // HUD groups use their widest possible amount so a big balance never runs into a neighbour
  for (const k of ['balance', 'win', 'bet']) {
    const wd = S.words[k].getBounds(), n = numberSprite(money(k === 'bet' ? 100000 * API : 999999.99 * API), k === 'win' ? S.hudNumH * 1.15 : S.hudNumH);
    const nw = Math.min(n._w, k === 'bet' ? n._w : n._w); n.destroy({ children: true });
    const gx = Math.min(wd.x, S.nums[k].x - nw / 2), gw = Math.max(wd.width, nw);
    RECTS[k] = { x: gx, y: wd.y, w: gw, h: (S.nums[k].y + (k === 'win' ? S.hudNumH * 1.15 : S.hudNumH)) - wd.y };
  }
  RECTS.portrait = portrait; RECTS.cell = 100 * sb;
  for (const f of onLayout) f({ W, Hh, portrait });
  T('layout', { W, Hh, portrait, cell: Math.round(100 * sb) });
}

// ---------- round flow ----------
async function auth() {
  const j = await call('/wallet/authenticate');
  STATE.balance = j.balance.amount; STATE.levels = j.config.betLevels; STATE.bet = j.config.defaultBetLevel; STATE.betIdx = Math.max(0, STATE.levels.indexOf(STATE.bet)); STATE.modes = j.config.betModes || {};
  refreshHud();
  if (j.round && j.round.active) { T('resume'); await call('/wallet/end-round').then(r => { STATE.balance = r.balance.amount; refreshHud(); }).catch(() => {}); }
}

// one spin of the selected base mode (Duel Boost when its toggle is on)
function onSpin() {
  if (buyOpen() || rulesOpen()) return;
  if (G.busy) { if (cardWaiting()) cardGo(); else skipNow(); return; }
  playRound(STATE.boost ? 'BOOST' : 'BASE');
}

// one paid round of any mode: debit, play every event of the book, pay out. The WIN box always shows the round's total so far.
async function playRound(mode) {
  if (G.busy) return;
  setBusy(true); G.skip = false; STATE.win = 0; refreshHud();
  try {
    let j;
    try { j = await call('/wallet/play', { mode, amount: STATE.bet }); }
    catch (e) { T('playRefused', { mode, why: String(e.message || e) }); G.skip = false; setBusy(false); return; }
    STATE.balance = j.balance.amount; refreshHud();
    const round = j.round, st = round.state[0].state, bet = round.amount;
    T('round', { mode, pay: round.payoutMultiplier, n: st.events.length });
    await playEvents(st.events, bet, mode);
    if (round.active) { const e = await call('/wallet/end-round'); STATE.balance = e.balance.amount; }
    STATE.win = round.payout; refreshHud();
    T('roundEnd', { mode, pay: round.payoutMultiplier, win: round.payout, balance: STATE.balance });
  } catch (e) { console.error(e); T('error', String(e.message || e)); }
  G.skip = false; setBusy(false);
}

const SPIN_KINDS = new Set(['base', 'free', 'fall', 'wheelSpin', 'wheelMax']);
async function playEvents(events, bet, mode) {
  let total = 0;
  for (const ev of events) {
    if (ev.kind === 'buy') continue;   // the intro plays on the bonus's first spin
    if (ev.kind === 'wheel') { await playWheel(ev.fate); continue; }
    if (ev.kind === 'lastFlight') {
      await lastFlight(ev);
      total = ev.total; STATE.win = Math.round(total * bet); refreshHud();
      continue;
    }
    if (!SPIN_KINDS.has(ev.kind)) continue;
    if ((ev.kind === 'free' || ev.kind === 'fall') && !bonusState.active) await enterBonus(ev.bonus, bet, mode);
    const walk = spinStart(ev);
    await spinBoard(ev); G.skip = false;
    if (walk) await walk;
    if (bonusState.active) landWilds(ev); else preWilds(ev);
    await hold('land');
    const fl = ev.flights || [];
    if (fl.some(f => f.six)) {   // six Icarus: all fly at once, the max win
      await dimAll(0.42, fl.map(f => [f.reel, f.row]));
      const w = showWord('t-survives', 300, 0.95);
      await Promise.all(fl.map(f => { const c = S.cells[f.reel][f.row]; const [x, y] = cellXY(f.reel, f.row); particles(x, y, 'fire', 20, 60); return tween(c.root, { alpha: 0 }, 500); }));
      await hold('six'); await w.out(); await undimAll();
    } else {
      for (let i = 0; i < fl.length; i++) { await beforeFlight(fl[i], ev, i); await flight(fl[i], false); await afterFlight(fl[i], ev); }
      spinFlightsDone();
    }
    reconcile(ev);
    total = ev.total;
    STATE.win = Math.round(total * bet); refreshHud();   // the WIN box updates as the win shows, not after
    await showWins(ev, bet);
    await afterSpin(ev);
  }
  if (bonusState.active) await exitBonus(total, bet);
  else if (tierOf(total)) await showTier(total, bet);
}

// ---------- debug surface for tests ----------
let frames = 0, fpsT = performance.now(), fps = 60, fpsLog = [];
window.__hubris = {
  trace, audio, rects: () => JSON.parse(JSON.stringify(RECTS)), get busy() { return G.busy; }, get fps() { return fps; }, fpsLog,
  spin: () => { onSpin(); return true; }, turbo: v => { G.turbo = !!v; drawTurbo(); }, state: STATE,
  buy: m => { buyNow(m); return true; }, rules: () => { openRules(); return true; }, closeRules: () => { const b = document.querySelector('#hb-rules .hb-close'); if (b) b.click(); return true; }, openBuy: () => { openBuy(); return true; }, closeBuy: () => { closeBuy(); return true; }, tap: () => cardGo(), boost: v => { STATE.boost = !!v; refreshHud(); },
  bonus: () => ({ active: bonusState.active, type: bonusState.type, phase: bonusState.phase, left: bonusState.left }), meshes: () => { let n = 0; for (const c of S.cells.flat()) if (c.rig) n++; return n; },
};
if (DEBUG) setInterval(() => console.log('T mem', JSON.stringify({ heap: performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1e6) : -1, stage: app.stage ? countKids(app.stage) : 0, tweens: tweens.size, pools: Object.values(rigPool).reduce((a, p) => a + p.length, 0) })), 1000);
function countKids(c) { let n = 1; for (const k of c.children || []) n += countKids(k); return n; }
main().then(() => {
  app.ticker.add(() => { frames++; const now = performance.now(); if (now - fpsT >= 500) { fps = Math.round(frames * 1000 / (now - fpsT)); fpsLog.push({ t: Math.round(now), fps, busy: G.busy }); if (fpsLog.length > 600) fpsLog.shift(); frames = 0; fpsT = now; } });
}).catch(e => { console.error(e); T('fatal', String(e && e.message || e)); });
