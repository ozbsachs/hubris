// HUBRIS win tiers: BIG / MEGA / EPIC / MAX. A full-screen moment: veil, turning gold rays, the tier lettering over the carved plaque,
// the amount counting up inside the plaque. The tier word steps up as the count passes each line (never shows the total early).
// Tap (or SPIN / Space) jumps the count to the end. Lines are in base-bet multiples.
import { centerOn, spr, fitW, fitBox, plaque, amount, burst, screenLayer, waitTap, cardGo, fitAward } from './fxkit.js';
import { audio } from './audio.js';

export const TIERS = [{ at: 20, key: 't-bigwin', ms: 2400 }, { at: 50, key: 't-megawin', ms: 3600 }, { at: 150, key: 't-epicwin', ms: 5000 }, { at: 15000, key: 't-maxwin', ms: 5600 }];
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
  ramp([1.28, 0.02], [0.86, 0], [0.52, -0.01]),             // BIG: bronze
  null,                                                       // MEGA: the painted silver and gold
  ramp([1.95, 0.03], [0.98, -0.04], [0.32, -0.02], 0.9),     // EPIC: molten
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
// own metal. Per level (BIG, MEGA, EPIC, MAX): more rays (a second, counter-turning ray layer from MEGA, a third from EPIC), brighter
// and warmer light, a denser spark burst, a glow behind the plaque, a plaque pump, the mascot cheering again, and from EPIC a camera
// shake and a steady ember fountain.
const LOOK = [
  { rays: 0xffd8a8, a: 0.72, spin: 1.0, glow: 0.0, gTint: 0xe0a070, n: 26, pump: 1.0, shake: 0, embers: 0, veil: 0x070403 },
  { rays: 0xfff0c8, a: 0.9, spin: 1.35, glow: 0.35, gTint: 0xfff0d0, n: 40, pump: 1.05, shake: 0, embers: 0, veil: 0x07060a },
  { rays: 0xff9a40, a: 1.0, spin: 1.8, glow: 0.65, gTint: 0xff6a20, n: 58, pump: 1.09, shake: 7, embers: 1, veil: 0x160502 },
  { rays: 0xfff6e0, a: 1.0, spin: 2.4, glow: 0.9, gTint: 0xfff0c0, n: 80, pump: 1.14, shake: 12, embers: 2, veil: 0x1a0e04 },
];
// x: the round's total in bet multiples, bet: the base bet (units). onCount(units): the HUD WIN follows the plaque's count, so the
// total is never shown early behind the veil. Resolves when the moment has gone.
export async function showTier(x, bet, onCount) {
  const top = tierOf(x); if (!top) return;
  const { PIXI, tween, wait, E, T, hold } = X;
  X.G.skip = false;
  T('tier', { x, key: top.key });
  const k = TIERS.indexOf(top), MT = metals(k);
  const L = screenLayer(0.0), { c, W, H } = L, u = Math.min(W, H), portrait = W / H < 1.2;
  tween(L.veil, { alpha: 1 }, 1); L.veil.clear().rect(0, 0, W, H).fill({ color: 0x050403, alpha: 0.8 }); L.veil._fill = 0.8; L.veil.alpha = 0; tween(L.veil, { alpha: 1 }, 220);
  const cx = W / 2, cy = H * (portrait ? 0.45 : 0.5);
  const g = new PIXI.Container(); c.addChild(g);   // everything but the veil: the camera shake moves this
  const ray = (k, a0) => { const r = spr('rays'); r.blendMode = 'add'; r.position.set(cx, cy); fitW(r, u * k); r.alpha = 0; r.rotation = a0; g.addChild(r); return r; };
  const rays = ray(1.25, 0), rays2 = ray(1.45, Math.PI / 18), rays3 = ray(1.05, Math.PI / 36);   // offset half a ray: the count doubles
  rays2.visible = rays3.visible = false; const lite = !!X.PHONE;   // phone: two ray layers at most and a thinner ember fountain (CPU budget)
  const glow = spr('glow'); glow.blendMode = 'add'; glow.position.set(cx, cy + u * 0.02); glow.alpha = 0; g.addChild(glow);
  tween(rays, { alpha: LOOK[0].a }, 400);
  let lv = 0, t0 = 0, quake = 0;
  const spinRays = t => {
    if (rays.destroyed || !glow._kx) return; const L0 = LOOK[lv], dt = Math.min(100, t.deltaMS); t0 += dt;
    rays.rotation += dt * 0.00018 * L0.spin; rays2.rotation -= dt * 0.00013 * L0.spin; rays3.rotation += dt * 0.00026 * L0.spin;
    const br = 1 + 0.06 * Math.sin(t0 / 260);   // the light breathes faster as the tier climbs
    rays.scale.set(rays._k * br); if (glow.alpha > 0) { const b = 1 + 0.05 * Math.sin(t0 / 180); glow.scale.set(glow._kx * b, glow._ky * b); }
    if (quake > 0) { quake = Math.max(0, quake - dt); const k = L0.shake * quake / 420; g.position.set((Math.random() * 2 - 1) * k, (Math.random() * 2 - 1) * k); } else if (g.x || g.y) g.position.set(0, 0);
    if (L0.embers && !X.G.skip && Math.random() < dt / ((L0.embers > 1 ? 70 : 120) * (lite ? 2.5 : 1))) burst(fx, cx + (Math.random() - 0.5) * pw * 0.9, cy + P.h * 0.5, { n: 2, speed: u * 0.35, life: 1400, size: Math.max(0.12, u / 3000), grav: -u * 0.25, angle: -Math.PI / 2, spread: 0.8, tint: [0xffd080, 0xff8a3a] });
  };
  X.app.ticker.add(spinRays);
  rays._k = rays.scale.x;
  const pw = Math.min(W * 0.92, u * 1.15), P = plaque(pw); P.c.position.set(cx, cy + u * 0.08); g.addChild(P.c);
  const stone = P.c.children[0]; stone.texture = MT.plaque(0);   // same size as the painted plaque: the panel box stays in register
  glow.width = pw * 1.25; glow.height = P.h * 1.6; glow._kx = glow.scale.x; glow._ky = glow.scale.y;
  fitAward(c, cx, cy, pw, 0.45);
  P.c.scale.set(0.5); tween(P.c.scale, { x: 1, y: 1 }, 420, E.back);
  const fx = new PIXI.Container(); g.addChild(fx);
  const level = i => {   // step the light and the metal up to tier i (never down)
    if (i <= lv && i) return; const L1 = LOOK[i]; lv = i;
    for (const r of [rays, rays2, rays3]) r.tint = L1.rays;
    if (i >= 1) { rays2.visible = true; tween(rays2, { alpha: L1.a * 0.7 }, 300); } if (i >= 2 && !lite) { rays3.visible = true; tween(rays3, { alpha: L1.a * 0.8 }, 300); }
    tween(rays, { alpha: L1.a }, 240); glow.tint = L1.gTint; tween(glow, { alpha: L1.glow }, 300);
    L.veil.tint = 0xffffff; L.veil.clear().rect(0, 0, W, H).fill({ color: L1.veil, alpha: 0.8 });
    if (i) {
      stone.texture = MT.plaque(i); if (!X.G.skip) flare(stone, P.c, stone.scale.x, 1.08, 360);   // the plaque turns to the new metal with a flash
      const s0 = P.c.scale.x >= 0.99 ? 1 : P.c.scale.x; P.c.scale.set(s0 * L1.pump * 1.06); tween(P.c.scale, { x: L1.pump, y: L1.pump }, 380, E.back);
    }
    if (L1.shake && !X.G.skip) quake = 420;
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
    burst(fx, cx, word.y, { n: LOOK[lv].n, speed: u * (0.6 + 0.12 * lv), life: 1100 + 150 * lv, size: Math.max(0.16, u / 2400) * (1 + 0.12 * lv), grav: u * 0.5, tint: lv >= 2 ? [0xffffff, 0xffc070, 0xff8a3a] : lv === 0 ? [0xffd0a0, 0xe0a070] : undefined });
    T('tierWord', key);
  };
  setWord(TIERS[0].key);
  const total = Math.round(x * bet); let num = null, shown = -1;
  const o = { v: 0 }, dur = top.ms, plan = countPlan(top, total, bet, dur);
  let jumped = false; waitTap(L.veil, dur + 99999).then(() => { if (jumped) return; jumped = true; X.skipNow(); X.G.skip = false; });
  const run = tween(o, { v: 1 }, dur, E.lin, (e, p) => {
    const q = jumped ? { v: total, i: k } : plan(p);
    setWord(TIERS[q.i].key);   // the segment's word: never past the top tier, one at a time
    if (q.v !== shown) {
      shown = q.v; audio.cue('tick', p); const was = num;   // the digits are rewritten in place (no new container each tick)
      num = amount(q.v, P.panel.w * 0.86, P.panel.h * 0.62, true, num); centerOn(num, cx + P.panel.x + P.panel.w / 2, P.c.y + P.panel.y + P.panel.h / 2); if (!was) g.addChild(num);
      if (onCount) onCount(q.v);
    }
    if (jumped) o.v = 1;
  });
  await run; jumped = true; audio.cue('countEnd', top.key);
  const was = num; num = amount(total, P.panel.w * 0.86, P.panel.h * 0.62, true, num); centerOn(num, cx + P.panel.x + P.panel.w / 2, P.c.y + P.panel.y + P.panel.h / 2); if (!was) g.addChild(num);
  if (onCount) onCount(total);
  setWord(top.key);
  cardGo();   // release the tap listener
  await hold('tier');
  await wait(1200);
  X.app.ticker.remove(spinRays);
  await tween(c, { alpha: 0 }, 260); c.destroy({ children: true }); MT.free();
}
