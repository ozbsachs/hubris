// HUBRIS win tiers: BIG / MEGA / EPIC / MAX. A full-screen moment: a veil in the tier's colour, the tier lettering over the carved plaque,
// the amount counting up inside the plaque. The tier word steps up as the count passes each line (never shows the total early).
// Tap (or SPIN / Space) jumps the count to the end. Lines are in base-bet multiples.
import { centerOn, spr, fitW, fitBox, plaque, amount, burst, screenLayer, waitTap, cardGo, fitAward } from './fxkit.js';
import { audio } from './audio.js';
import { runCount, flash, coinBurst, buildPlan } from './bells.js';

// Seller pass (W1 to W3): six named steps, no gap longer than about 6x. The new words MAGMA and ENIGMA are cut from the painted
// MEGA WIN lettering (tools/seller-words.py), so all six words share one face, bevel and extrusion. Each tier owns a colour that
// rises in heat: steel blue, sea teal, gold, orange, red, sun white.
export const TIERS = [{ at: 20, key: 't-bigwin', ms: 2400 }, { at: 50, key: 't-megawin', ms: 3600 }, { at: 150, key: 't-epicwin', ms: 5000 },
  { at: 500, key: 't-magma', ms: 5600 }, { at: 2500, key: 't-enigma', ms: 6600 }, { at: 15000, key: 't-maxwin', ms: 7600 }];
const NUMF = [];   // one colour matrix per tier, kept (seven tiny objects), applied to the amount: the carved gold digits turn to the tier's colour
export const setNum = (num, i) => { if (!num || !X) return; if (!NUMF[i]) { const f = new X.PIXI.ColorMatrixFilter(); f.matrix = METAL[i]; NUMF[i] = f; } num.filters = [NUMF[i]]; };
export const tierOf = x => { let t = null; for (const q of TIERS) if (x >= q.at - 1e-9) t = q; return t; };

let X;
export function initWinTier(ctx) { X = ctx; }


// Per-tier metal (79-fresh-review-v9 #7): each tier owns a plaque and a word in its own metal: BIG bronze, MEGA the painted silver
// and gold, EPIC molten, MAX sun-white. Baked once per moment from the one painted plaque and the Recraft lettering with a colour
// matrix (one GPU pass each when the moment opens, no live filter), dropped when it closes.
// A row is a luminance ramp [scale, offset] mixed with a little of the original colour, so the gold trim and the brush work still read.
const ramp = (r, g, b, mix = 0.82) => {
  const lum = [0.299, 0.587, 0.114], row = (c, i) => [...lum.map((l, j) => l * c[0] * mix + (i === j ? 1 - mix : 0)), 0, c[1]];
  return [...row(r, 0), ...row(g, 1), ...row(b, 2), 0, 0, 0, 1, 0];
};
const METAL = [
  ramp([0.62, 0.0], [1.0, 0.01], [1.55, 0.04], 0.88),        // BIG: steel blue
  ramp([0.3, -0.02], [1.35, 0.02], [1.05, 0.0], 0.9),        // MEGA: sea teal
  ramp([1.6, 0.02], [1.22, -0.02], [0.34, -0.02], 0.9),      // EPIC: gold
  ramp([2.0, 0.02], [0.9, -0.04], [0.2, -0.02], 0.92),       // MAGMA: orange
  ramp([2.0, -0.02], [0.4, -0.04], [0.28, -0.02], 0.94),     // ENIGMA: red
  ramp([1.75, -0.08], [1.62, -0.1], [1.3, -0.1], 0.9),       // MAX: sun-white
];
// textures for tiers 0..upto: plaque(i) and word(i) (the painted ones where a tier keeps them); free() drops the baked copies
export function metals(upto) {
  const { PIXI, app, tex } = X, res = X.PHONE ? 0.6 : 1, made = [];
  const bake = (key, m) => {
    const t0 = tex[key]; if (!m || !t0) return t0;
    try {
      const c = new PIXI.Container(), s = new PIXI.Sprite(t0), f = new PIXI.ColorMatrixFilter(); f.matrix = m; s.filters = [f]; c.addChild(s);
      const t = app.renderer.generateTexture({ target: c, frame: new PIXI.Rectangle(0, 0, t0.width, t0.height), resolution: res });
      c.destroy({ children: true }); f.destroy(); made.push(t); return t;
    } catch (e) { X.T('fallback', { from: 'tier metal', to: 'painted', why: String(e && e.message || e) }); return t0; }
  };
  const P = [], Wd = [];
  for (let i = 0; i <= upto; i++) { P[i] = bake('banner', METAL[i]); Wd[i] = bake(TIERS[i].key, METAL[i]); }
  return { plaque: i => P[i] || tex.banner, word: i => Wd[i] || tex[TIERS[i].key], free: () => { for (const t of made) t.destroy(true); made.length = 0; } };
}
// The count in beats (79-fresh-review-v9 #7): the count runs up to each tier line, stops, the next word slams, a short hold, then the
// count resumes. Segment i shows tier i's word and counts from its line to the next (the last one to the total). The holds and counts
// share the tier's ms, so the moment keeps its length. plan(p), p = share of the time gone: { v: units shown, i: the tier word }.
export function countPlan(top, total, bet, dur) {
  const k = Math.max(0, TIERS.indexOf(top)), line = i => Math.min(total, Math.round(TIERS[i].at * bet));
  const hold = i => i ? Math.min(560, dur * 0.12) : Math.min(250, dur * 0.08), wt = i => i === k ? 1.5 : 1;
  let sumH = 0, sumW = 0; for (let i = 0; i <= k; i++) { sumH += hold(i); sumW += wt(i); }
  const segs = []; let t = 0;
  for (let i = 0; i <= k; i++) { const h = hold(i), n = (dur - sumH) * wt(i) / sumW; segs.push({ t0: t, h, n, lo: i ? line(i) : 0, hi: i === k ? total : line(i + 1) }); t += h + n; }
  return p => {
    const tm = p * dur; let i = 0; while (i < k && tm >= segs[i + 1].t0) i++;
    const s = segs[i], u = Math.max(0, Math.min(1, (tm - s.t0 - s.h) / Math.max(1, s.n))), e = 1 - (1 - u) * (1 - u) * (1 - u);
    return { v: p >= 1 ? total : Math.round((s.lo + (s.hi - s.lo) * e) / 1e4) * 1e4, i };
  };
}
// the slam: a hot copy of a sprite flares out over it (additive, short). s = its resting scale
export function flare(sp, parent, s, grow = 1.3, ms = 420) {
  const f = new X.PIXI.Sprite(sp.texture); f.anchor.copyFrom(sp.anchor); f.position.copyFrom(sp.position); f.blendMode = 'add'; f.alpha = 0.8;
  f.scale.set(s); parent.addChild(f);
  X.tween(f, { alpha: 0 }, ms); X.tween(f.scale, { x: s * grow, y: s * grow }, ms).then(() => { if (!f.destroyed) f.destroy(); });
}

// Escalation (75-fresh-review #7): each step up the count makes the moment bigger in light and motion, and (79 #7) each tier has its
// own metal. Per level (BIG, MEGA, EPIC, MAX): the veil and the plaque and word take the tier's colour and metal, a denser spark burst,
// a glow behind the plaque, a plaque pump, the mascot cheering again, a new tier comes out and slams in, and from EPIC a camera
// shake and a steady ember fountain.
const LOOK = [
  { hot: 0xc8dcff, a: 0.7, spin: 1.0, glow: 0.0, gTint: 0x80a8e8, n: 26, pump: 1.0, shake: 0, embers: 0, veil: 0x03050c },
  { hot: 0xa0ffe0, a: 0.85, spin: 1.3, glow: 0.35, gTint: 0x50e0b8, n: 40, pump: 1.05, shake: 0, embers: 0, veil: 0x02090a },
  { hot: 0xffe08a, a: 0.95, spin: 1.6, glow: 0.55, gTint: 0xffc840, n: 52, pump: 1.08, shake: 5, embers: 1, veil: 0x0e0802 },
  { hot: 0xff9a40, a: 1.0, spin: 1.9, glow: 0.7, gTint: 0xff7a20, n: 62, pump: 1.1, shake: 8, embers: 1, veil: 0x160602 },
  { hot: 0xff5a38, a: 1.0, spin: 2.2, glow: 0.8, gTint: 0xff4020, n: 72, pump: 1.12, shake: 10, embers: 2, veil: 0x1a0402 },
  { hot: 0xfff6e0, a: 1.0, spin: 2.9, glow: 1.0, gTint: 0xfff0c0, n: 100, pump: 1.17, shake: 14, embers: 2, veil: 0x1a0e04 },
];
// the marks of a tiered count: every tier line the win passes (the plate swaps on the jump after it), plus a midpoint wherever a stage would run past 3.5 s
export function tierMarks(k, total, bet, ms, holdMs) {
  let m = []; for (let i = 0; i <= k; i++) if (TIERS[i].at * bet < total * 0.985) m.push({ v: TIERS[i].at * bet, swap: i ? i : null });
  for (let pass = 0; pass < 4; pass++) {
    const P = buildPlan(0, total, m, ms, holdMs); let grew = false;
    for (const g of P.stages) if (g.climb > 3500) { m.push({ v: (g.s + g.m) / 2, mid: true }); grew = true; }
    if (!grew) break; m.sort((a, b) => a.v - b.v);
  }
  return m;
}
// A new tier COMES OUT toward the player (to 1.35 in 180 ms, a little tilt) and SLAMS back (90 ms). onSlam runs once, on the slam.
// shake: the node also jolts for 300 ms after the slam (the tier plate shakes its whole layer itself and passes false).
export function comeOutSlam(node, onSlam, shake = false) {
  const base = node.scale.x, rot0 = node.rotation, px = node.x, py = node.y, t0 = performance.now(); let slammed = false;
  const tick = () => {
    const t = performance.now() - t0; if (node.destroyed) { X.app.ticker.remove(tick); return; }
    if (t < 180) { const e = 1 - Math.pow(1 - t / 180, 3); node.scale.set(base * (1 + 0.35 * e)); node.rotation = rot0 + 0.05 * e; }
    else if (t < 270) { const e = (t - 180) / 90; node.scale.set(base * (1.35 - 0.35 * e * e)); node.rotation = rot0 + 0.05 * (1 - e); }
    else { node.scale.set(base); node.rotation = rot0; if (shake && t < 570) { const k = 8 * (1 - (t - 270) / 300); node.position.set(px + (Math.random() * 2 - 1) * k, py + (Math.random() * 2 - 1) * k); } else { node.position.set(px, py); X.app.ticker.remove(tick); } }
    if (t >= 270 && !slammed) { slammed = true; onSlam && onSlam(); }
  };
  X.app.ticker.add(tick);
}
// x: the round's total in bet multiples, bet: the base bet (units). onCount(units): the HUD WIN follows the plaque's count, so the
// total is never shown early behind the veil. Resolves when the moment has gone.
export async function showTier(x, bet, onCount) {
  const top = tierOf(x); if (!top) return;
  const { PIXI, tween, wait, E, T, hold } = X;
  X.G.skip = false;
  T('tier', { x, key: top.key });
  X.caption('');   // the last tumble line does not stay lit beside the plaque
  const k = TIERS.indexOf(top), MT = metals(k);
  const L = screenLayer(0.0), { c, W, H } = L, u = Math.min(W, H), portrait = W / H < 1.2;
  tween(L.veil, { alpha: 1 }, 1); L.veil.clear().rect(0, 0, W, H).fill({ color: 0x050403, alpha: 0.8 }); L.veil._fill = 0.8; L.veil.alpha = 0; tween(L.veil, { alpha: 1 }, 220);
  const cx = W / 2, cy = H * (portrait ? 0.45 : 0.5);
  const g = new PIXI.Container(); c.addChild(g);   // everything but the veil: the camera shake moves this
  const lite = !!X.PHONE;   // phone: a thinner ember fountain (CPU budget). No ray fans, no light cone behind the plate (Oz 12-19: reads as AI); the tier's colour is in the dim and the plate
  let lv = 0, t0 = 0, quake = 0;
  const tierTick = t => {
    if (!c.parent || c.destroyed) return; const L0 = LOOK[lv], dt = Math.min(100, t.deltaMS); t0 += dt;
    if (quake > 0) { quake = Math.max(0, quake - dt); const k = Math.max(7, L0.shake) * quake / 420; g.position.set((Math.random() * 2 - 1) * k, (Math.random() * 2 - 1) * k); } else if (g.x || g.y) g.position.set(0, 0);
    if (L0.embers && !X.G.skip && Math.random() < dt / ((L0.embers > 1 ? 70 : 120) * (lite ? 2.5 : 1))) burst(fx, cx + (Math.random() - 0.5) * pw * 0.9, cy + P.h * 0.5, { n: 2, speed: u * 0.35, life: 1400, size: Math.max(0.12, u / 3000), grav: -u * 0.25, angle: -Math.PI / 2, spread: 0.8, tint: [0xffd080, 0xff8a3a] });
  };
  X.app.ticker.add(tierTick);
  const pw = Math.min(W * 0.92, u * 1.15), P = plaque(pw); P.c.position.set(cx, cy + u * 0.08); g.addChild(P.c);
  const stone = P.c.children[0]; stone.texture = MT.plaque(0);   // same size as the painted plaque: the panel box stays in register
  fitAward(c, cx, cy, pw, 0.45);
  P.c.scale.set(0.5); tween(P.c.scale, { x: 1, y: 1 }, 420, E.back);
  const fx = new PIXI.Container(); g.addChild(fx);
  const level = i => {   // step the light and the metal up to tier i (never down)
    if (i <= lv && i) return; const L1 = LOOK[i]; lv = i;
    L.veil._color = L1.veil; X.refitLayers(X.app.screen.width, X.app.screen.height);   // redrawn edge to edge in the fitted card's own units (a plain W x H box left bright strips at the screen's sides)
    if (i) {
      stone.texture = MT.plaque(i); if (!X.G.skip) flare(stone, P.c, stone.scale.x, 1.08, 360);   // the plaque turns to the new metal with a flash
      const s0 = P.c.scale.x >= 0.99 ? 1 : P.c.scale.x; P.c.scale.set(s0 * L1.pump * 1.06); tween(P.c.scale, { x: L1.pump, y: L1.pump }, 380, E.back);
    }
    if (i && !X.G.skip) quake = 420;
    if (i && X.mascot) X.mascot('cheer');
    T('tierLevel', i);
  };
  let word = null, wordKey = null;
  const setWord = key => {
    if (key === wordKey) return; wordKey = key; const idx = Math.max(0, TIERS.findIndex(q => q.key === key)); level(idx);
    if (word) { const old = word; tween(old, { alpha: 0 }, 120).then(() => old.destroy()); }
    word = spr(key); word.texture = MT.word(idx); fitBox(word, pw * 0.92, u * 0.2); const sc = word.scale.x * (LOOK[lv].pump * 0.5 + 0.5); word.position.set(cx, cy - P.h * 0.42 - u * 0.04); word.scale.set(sc * 1.6); word.alpha = 0; g.addChild(word);
    const w0 = word;
    tween(word, { alpha: 1 }, 120); tween(word.scale, { x: sc, y: sc }, 300, E.back).then(() => { if (idx && !w0.destroyed && !X.G.skip) flare(w0, g, sc); });   // the slam lands, then flares
    burst(fx, cx, word.y, { n: LOOK[lv].n, speed: u * (0.6 + 0.12 * lv), life: 1100 + 150 * lv, size: Math.max(0.16, u / 2400) * (1 + 0.12 * lv), grav: u * 0.5, tint: lv >= 2 ? [0xffffff, LOOK[lv].gTint, LOOK[lv].hot] : lv === 0 ? [0xffd0a0, 0xe0a070] : undefined });
    T('tierWord', key);
  };
  setWord(TIERS[0].key);
  const total = Math.round(x * bet); let num = null; const pf = { f: 1 };
  // the staged count (BELLS.md s3): climb, crawl to a tier line, hold, JUMP (the plate swaps there), again, then land
  const lvl = X.G.turbo === 2 ? 2 : X.G.turbo ? 1 : 0, ms = Math.min(22000, 5000 + 3250 * k) * (lvl === 2 ? 0.35 : 1), holdMs = 480;   // first tier about 5 s, each above adds 3.25 s; the hold carries the OUT and the SLAM
  const marks = lvl === 2 ? (k ? [{ v: TIERS[k].at * bet, swap: k }] : []) : tierMarks(k, total, bet, ms, holdMs);
  const put = v => { const was = num; num = amount(v, P.panel.w * 0.92, P.panel.h * 1.12, true, num); num._bs = num.scale.x; num.scale.set(num._bs * pf.f); setNum(num, lv); centerOn(num, cx + P.panel.x + P.panel.w / 2, P.c.y + P.panel.y + P.panel.h / 2); if (!was) g.addChild(num); if (onCount) onCount(v); };
  const pump = f => { pf.f = f; const t0 = performance.now(), tick = () => { const u = Math.min(1, (performance.now() - t0) / 320); pf.f = 1 + (f - 1) * Math.pow(1 - u, 2); if (num && !num.destroyed) { num.scale.set(num._bs * pf.f); centerOn(num, cx + P.panel.x + P.panel.w / 2, P.c.y + P.panel.y + P.panel.h / 2); } if (u >= 1) X.app.ticker.remove(tick); }; X.app.ticker.add(tick); };
  const plateXY = () => { const q = P.c.getGlobalPosition(); return { x: q.x, y: q.y }; };
  // a new tier comes out and slams (comeOutSlam): shake, flash, the stinger, then the count takes off faster
  const umph = to => { T('tierOut', to); comeOutSlam(P.c, () => { if (jumped || c.destroyed) return; setWord(TIERS[to].key); quake = 420; flash(plateXY().x, plateXY().y, u * 1.0, 300, LOOK[Math.min(to, 5)].gTint, 1); audio.snd('champagnePop', 1.0); T('tierSlam', to); }); };
  let jumped = false; waitTap(L.veil, 99999999).then(() => { if (jumped) return; jumped = true; X.skipNow(); });
  audio.winDuck(ms / 1000 + 2.5, k >= 2 ? 0.3 : 0.45);
  if (k >= 1 && lvl < 2) audio.bellLoop('coinShower', true);   // tier 2 and up: coins pour through the whole count
  window.__counting = 1; await runCount({
    from: 0, total, marks, ms, holdMs, onValue: put,
    onHold: (i, gg) => { if (gg.swap != null && !X.G.skip && lvl < 2) umph(gg.swap); },
    onJump: (i, gg) => {
      T('tierJump', { i, at: Math.round(gg.m / bet), swap: gg.swap ?? null });
      const swap = gg.swap != null; if (swap && (X.G.skip || lvl === 2)) setWord(TIERS[gg.swap].key);   // normally swapped on the slam
      audio.snd('bellHit', audio.ladder(i)); pump(Math.min(1.45, 1.25 + 0.04 * i)); flash(plateXY().x, plateXY().y, u * 0.9, 300, LOOK[lv].gTint);
      coinBurst(plateXY(), 10 + 2 * Math.min(i, 5)); if (swap && (X.G.skip || lvl === 2)) audio.snd('champagnePop', 1.0);
    },
    onLand: () => {},
  });
  // A late word swap can start the win loop. Resolve it before the final count-end cue.
  jumped = true; setWord(top.key);
  audio.bellLoop('coinShower', false); audio.cue('countEnd', top.key); audio.snd('cashRegister', 1.0);
  if (k >= 2) audio.snd('crowdCheer', 1.0);
  pump(1.35); flash(plateXY().x, plateXY().y, u * 1.1, 360, LOOK[k].gTint); coinBurst(plateXY(), 16);
  put(total);
  window.__counting = 0; cardGo();   // release the tap listener
  await hold('tier');
  L.veil.once('pointertap', X.skipNow);
  await wait(k === TIERS.length - 1 ? 3200 : 2000);   // the win sits (BELLS.md s3): the number stays, still, before anything leaves
  L.veil.off('pointertap', X.skipNow);
  X.app.ticker.remove(tierTick);
  await tween(c, { alpha: 0 }, 260); c.destroy({ children: true }); MT.free();
}
