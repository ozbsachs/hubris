// HUBRIS "volatility you can see" (polish bar s7 line 21), front end only, outcomes stay exactly as the books say:
//  - the logo plate (Recraft art) with WIN UP TO 15,000x (Recraft lettering + the carved digits): laptop top-left over the sky,
//    phone in a band under the BALANCE / WIN / BET row. upTo() gives the same line for the bonus intro cards and the Fate Wheel.
//  - the Sun multiplier ladder (x2 ... x250, ladder values only) as a strip on the stone rail under the sun face, inside the board
//    (laptop one row of 12, phone two rows of 6). When a Sun multiplier lands, the rungs light up one by one to the landed value.
//  - the near-trigger tease: 2 sun discs landed with reels still to stop -> those reels spin slower, the sun face pulses, the
//    board darkens a little. spinBoard() in game.js asks tease*() here; skip and turbo shorten it like every other wait.
let X;
export const LADDER = [2, 3, 4, 5, 10, 15, 20, 25, 50, 75, 100, 250];
const CAP = '15,000x';
const P = { plate: null, ladder: null, rungs: [], lit: -1, litTimer: null, tease: null, phone: false };

export function initPlate(ctx) {
  X = ctx;
  const { PIXI, S } = X;
  // the plate lives in the HUD (screen units); the ladder lives on the board (board units, above the well)
  P.plate = new PIXI.Container(); S.hud.addChildAt(P.plate, 0);
  P.logo = new PIXI.Sprite(X.tex.logo); P.logo.anchor.set(0.5, 0); P.plate.addChild(P.logo);
  P.line = upTo(100, true); P.plate.addChild(P.line);
  // phone: two lines, WIN UP TO (lettering) over 15,000x (digits)
  const blk = new PIXI.Container(), wd = new PIXI.Sprite(X.tex['t-winupto']); wd.anchor.set(0.5, 0);
  const n = carved(CAP, 100), wordH = 62;
  wd.scale.set(wordH / wd.texture.height); n.position.set(0, wordH + 6); blk.addChild(wd, n);
  blk._w = Math.max(wd.width, n._w); blk._h = wordH + 6 + 100; P.blk = blk; P.plate.addChild(blk);
  P.ladder = new PIXI.Container(); S.board.addChildAt(P.ladder, S.board.getChildIndex(S.wellBox));
  P.teaseLayer = new PIXI.Container(); S.wellBox.addChildAt(P.teaseLayer, S.wellBox.getChildIndex(S.fxTop));
}

// ---------- carved digits with a dark cut edge (reads on painted skies and on the bonus paintings) ----------
// Baked once into one texture per string (9 glyph strings would be ~40 sprites each; the ladder alone has 12 of them, and every
// sprite costs on each scene rebuild on a slow phone). Returns a Sprite whose local origin matches the old container: x centred, top at 0.
const baked = new Map();
function carved(str, h) {
  const { PIXI, numberSprite, app } = X, key = str + '|' + h;
  let t = baked.get(key);
  if (!t) {
    const c = new PIXI.Container(), o = Math.max(1.5, h * 0.06);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, s = numberSprite(str, h); s.position.set(Math.cos(a) * o, Math.sin(a) * o); s.children.forEach(g => { g.tint = 0x1a0b05; }); c.addChild(s); }
    const top = numberSprite(str, h); c.addChild(top);
    const b = c.getLocalBounds(), tx = app.renderer.generateTexture({ target: c, resolution: 2, antialias: true });
    t = { tx, ax: -b.x / b.width, ay: -b.y / b.height, w: top._w + o * 2 }; baked.set(key, t); c.destroy({ children: true });
  }
  const s = new PIXI.Sprite(t.tx); s.anchor.set(t.ax, t.ay); s._w = t.w; s._h = h; return s;
}
// "WIN UP TO 15,000x" (win=true) or "UP TO 15,000x" on one line, height h (digit height); centred on x=0, top at y=0. c._w = width
export function upTo(h, win) {
  const { PIXI, tex } = X, c = new PIXI.Container();
  const w = new PIXI.Sprite(tex[win ? 't-winupto' : 't-upto']); w.anchor.set(0, 0.5); w.scale.set(h * 0.78 / w.texture.height);
  const n = carved(CAP, h), gap = h * 0.28, tot = w.width + gap + n._w;
  w.position.set(-tot / 2, h * 0.5); n.position.set(-tot / 2 + w.width + gap + n._w / 2, 0);
  c.addChild(w, n); c._w = tot; c._h = h; return c;
}
// the same line fitted into a box (w x h), centred at (x, y)
export function upToFit(parent, x, y, w, h, win) {
  const l = upTo(100, win), k = Math.min(w / l._w, h / 100); l.scale.set(k); l.position.set(x, y - 50 * k); parent.addChild(l); return l;
}

// ---------- layout (game.js calls these from layout()) ----------
// laptop: the plate at the top of the left zone (x, y, w, maxH). Returns its bottom edge in screen px.
export function placePlateLaptop(x, y, w, maxH) {
  P.phone = false; P.line.visible = true; P.blk.visible = false;
  const lw = Math.min(w * 0.94, maxH * 1.9), lh = lw * X.tex.logo.height / X.tex.logo.width;
  P.logo.scale.set(lw / X.tex.logo.width); P.logo.position.set(x + w / 2, y);
  const lineH = Math.min(lw * 0.095, (lw * 0.94) / (P.line._w / 100) * 1);
  const k = Math.min(lineH / 100, lw * 0.94 / P.line._w);
  P.line.scale.set(k); P.line.position.set(x + w / 2, y + lh + lw * 0.02);
  const bottom = P.line.y + 100 * k;
  X.RECTS.plate = rectOf(P.plate);
  return bottom;
}
// phone: the band (x, y, w, h) under the HUD row: logo on the left, WIN UP TO over 15,000x on the right
export function placePlatePhone(x, y, w, h) {
  P.phone = true; P.line.visible = false; P.blk.visible = true;
  const ar = X.tex.logo.width / X.tex.logo.height, bw = P.blk._w, bh = P.blk._h;
  let lh = h, lw = lh * ar, k = h * 0.92 / bh, gap = h * 0.25;
  if (lw + gap + bw * k > w) { const s = w / (lw + gap + bw * k); lw *= s; lh *= s; k *= s; gap *= s; }
  const tot = lw + gap + bw * k, x0 = x + (w - tot) / 2;
  P.logo.scale.set(lw / X.tex.logo.width); P.logo.position.set(x0 + lw / 2, y + (h - lh) / 2);
  P.blk.scale.set(k); P.blk.position.set(x0 + lw + gap + bw * k / 2, y + (h - bh * k) / 2);
  X.RECTS.plate = rectOf(P.plate);
}
function rectOf(o) { const b = o.getBounds(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }

// the ladder strip on the rail above the well, under the sun's chin (board units; the well is 0..600 wide)
export function placeLadder(portrait) {
  const { PIXI } = X, L = P.ladder; L.removeChildren(); P.rungs = []; P.litScale = portrait ? 1.08 : 1.22;   // phone rungs sit tight, so the lit one grows less
  // one row on both: two rows on phone climbed over the sun's mouth. Phone widens the row out over the frame rail so the digits stay readable.
  const rows = 1, per = LADDER.length;
  const band = portrait ? 54 : 50, y1 = -6, rowH = band / rows;   // bottom of the strip just above the well's top edge
  const span = portrait ? 690 : 600, x0 = (600 - span) / 2;
  const w = span / per, FR = X.FR();
  const pad = 2;
  const bg = new PIXI.Graphics().roundRect(FR.wellX + x0 - 6, FR.wellY + y1 - band - 6, span + 12, band + 6, 10).fill({ color: 0x0d0b0a, alpha: 0.72 }).stroke({ width: 2, color: 0x5a4224 });
  L.addChild(bg);
  LADDER.forEach((v, i) => {
    const row = Math.floor(i / per), col = i % per;
    const cx = FR.wellX + x0 + col * w + w / 2, cy = FR.wellY + y1 - band + row * rowH + rowH / 2;
    const r = new PIXI.Container(); r.position.set(cx, cy);
    const glow = new PIXI.Sprite(X.tex.glow); glow.anchor.set(0.5); glow.blendMode = 'add'; glow.width = w * 1.5; glow.height = rowH * 2.2; glow.alpha = 0; r.addChild(glow);
    const plate = new PIXI.Graphics(); r.addChild(plate);
    const num = carved('x' + v, 100), k = Math.min((w - pad * 4) / num._w, (rowH - pad * 3) * 0.78 / 100);
    num.scale.set(k); num.position.set(0, -50 * k); r.addChild(num);
    r._draw = (lit, under) => { plate.clear().roundRect(-w / 2 + pad, -rowH / 2 + pad, w - pad * 2, rowH - pad * 2, 6).fill({ color: lit ? 0x8c1c13 : under ? 0x3a1410 : 0x1d1712, alpha: lit ? 1 : 0.88 }).stroke({ width: lit ? 3 : 1.5, color: lit ? 0xffe2a0 : under ? 0xb08a3e : 0x5a4224 }); };
    r._draw(false); r._glow = glow; r._g0 = glow.scale.x; r._num = num; r._a0 = 0.72 + 0.28 * (i / (LADDER.length - 1)); num.alpha = r._a0;   // higher rungs read brighter
    L.addChild(r); P.rungs.push(r);
  });
  if (P.lit >= 0) setLit(P.lit, true);
  X.RECTS.ladder = rectOf(L);
}

// ---------- lighting ----------
function setLit(idx, instant) {
  P.rungs.forEach((r, i) => {
    const on = i === idx, under = i < idx; r._draw(on, under);
    r._glow.alpha = on ? 1 : under ? 0.22 : 0; r._glow.scale.set(r._g0 * (on ? 1.5 : 1)); r.scale.set(on ? (P.litScale || 1.22) : 1);
    r._num.alpha = on || under ? 1 : r._a0;
  });
  if (idx >= 0 && P.rungs[idx]) P.ladder.addChild(P.rungs[idx]);   // the lit rung on top of its neighbours
}
// a Sun multiplier landed: the rungs light one by one up to its value (ladder values only; anything else is ignored)
export function ladderLand(mult) {
  const idx = LADDER.indexOf(mult); if (idx < 0 || !P.rungs.length) return;
  if (idx < P.lit) return;   // several Sun wilds on one spin: the ladder shows the highest
  const from = Math.max(0, P.lit + 1); P.lit = idx; X.T('ladder', mult);
  const step = Math.max(8, 55 * X.pace());
  for (let i = from; i <= idx; i++) setTimeout(() => {
    if (P.lit !== idx) return;
    setLit(i);
    const r = P.rungs[i]; if (!r) return;
    if (i === idx) { const ls = P.litScale || 1.22; r.scale.set(ls * 1.3); X.tween(r.scale, { x: ls, y: ls }, 320, X.E.back); }
  }, (i - from) * step);
}
// next spin: the ladder goes dark again
export function ladderReset() { P.lit = -1; if (P.rungs.length) setLit(-1); }

// ---------- near-trigger tease ----------
// on: the sun face pulses (a warm light over the face painted on the frame), the board darkens a little, the landed sun discs throb
export function teaseOn(discs) {
  if (P.tease) return;
  const { PIXI, S, tween, T } = X, F = X.faces();
  const g = new PIXI.Sprite(X.tex.glow); g.anchor.set(0.5); g.blendMode = 'add'; g.position.set(F.sun.x, F.sun.y); g.width = g.height = 420; g.alpha = 0; g.tint = 0xffb050;
  P.teaseLayer.addChild(g);
  const veil = new PIXI.Graphics().rect(-4000, -4000, 8000, 8000).fill({ color: 0x050403 }); veil.alpha = 0; veil.eventMode = 'none';
  X.app.stage.addChildAt(veil, X.app.stage.getChildIndex(S.board));   // the sky and the mascot darken; the board stays readable
  const t0 = performance.now();
  const tick = () => {
    const k = (performance.now() - t0) / 1000, p = 0.5 + 0.5 * Math.sin(k * Math.PI * 2 * 1.6);
    if (!g.destroyed) { g.alpha = 0.35 + 0.5 * p; g.scale.set((420 + 90 * p) / g.texture.width); }
    for (const c of discs) c.root.scale.set(1 + 0.09 * p);
  };
  X.app.ticker.add(tick);
  P.tease = { g, veil, tick, discs };
  tween(veil, { alpha: 0.34 }, 260); X.S.frame.tint = 0xb8b0a8;
  T('tease', discs.length);
}
export function teaseAddDisc(c) { if (P.tease) P.tease.discs.push(c); }
export const teasing = () => !!P.tease;
export async function teaseOff() {
  if (!P.tease) return;
  const t = P.tease; P.tease = null; X.app.ticker.remove(t.tick);
  for (const c of t.discs) c.root.scale.set(1);
  X.S.frame.tint = 0xffffff;
  await Promise.all([X.tween(t.veil, { alpha: 0 }, 220), X.tween(t.g, { alpha: 0 }, 220)]);
  t.veil.destroy(); t.g.destroy();
  X.T('teaseOff');
}
