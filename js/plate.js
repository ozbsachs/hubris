// HUBRIS "volatility you can see" (polish bar s7 line 21), front end only, outcomes stay exactly as the books say:
//  - the logo plate (Recraft art) with WIN UP TO 15,000x (Recraft lettering + the carved digits): laptop top-left over the sky,
//    phone in a band under the BALANCE / WIN / BET row. upTo() gives the same line for the bonus intro cards and the Fate Wheel.
//  - the near-trigger tease: 2 sun discs landed with reels still to stop -> those reels spin slower, the sun face pulses, the
//    board darkens a little. spinBoard() in game.js asks tease*() here; skip and turbo shorten it like every other wait.
let X;
const CAP = '15,000x';
const P = { plate: null, tease: null, phone: false };

export function initPlate(ctx) {
  X = ctx;
  const { PIXI, S } = X;
  // the plate lives in the HUD (screen units)
  P.plate = new PIXI.Container(); S.hud.addChildAt(P.plate, 0);
  P.logo = new PIXI.Sprite(X.tex['logo-small']); P.logo.anchor.set(0.5, 0); P.plate.addChild(P.logo);
  P.line = upTo(100, true); P.plate.addChild(P.line);
  // phone: two lines, WIN UP TO (lettering) over 15,000x (digits)
  const blk = new PIXI.Container(), wd = new PIXI.Sprite(X.wordTex('WIN UP TO', 96)); wd.anchor.set(0.5, 0);
  const n = carved(CAP, 100), wordH = 80;
  wd.scale.set(wordH / wd.texture.height); n.position.set(0, wordH + 6); blk.addChild(wd, n);
  blk._w = Math.max(wd.width, n._w); blk._h = wordH + 6 + 100; P.blk = blk; P.plate.addChild(blk);
  // living base (75-fresh-review #12): a soft light sweeps across the logo every 2.7 s. Baked once into a short strip of frames (the
  // logo's own shape filled with a moving band, drawn in a canvas), shown additive over the logo; no mask, so no extra render pass.
  P.glint = new PIXI.Sprite(PIXI.Texture.EMPTY); P.glint.anchor.set(0.5, 0); P.glint.blendMode = 'add'; P.glint.visible = false; P.glint.eventMode = 'none'; P.plate.addChild(P.glint);
  P.gt = 0; X.app.ticker.add(t => glintTick(Math.min(100, t.deltaMS)));
  P.teaseLayer = new PIXI.Container(); S.wellBox.addChildAt(P.teaseLayer, S.wellBox.getChildIndex(S.fxTop));
}

const GLINT_N = 14, GLINT_EVERY = 2700, GLINT_MS = 760;
function glintFrames() {   // baked one frame per call (a quiet tick each), so no single frame pays for all of them; null until done
  if (P.gDone) return P.gFrames;
  if (P.gFail) return null;
  try {
    const src = X.tex['logo-small'].source.resource, w = 320, h = Math.round(w * X.tex['logo-small'].height / X.tex['logo-small'].width);
    if (!src) return null;
    P.gFrames = P.gFrames || [];
    { const i = P.gFrames.length; P.gFrames.push(X.canvasTex(w, h, (g) => {
      g.drawImage(src, 0, 0, w, h); g.globalCompositeOperation = 'source-in';
      const u = i / (GLINT_N - 1), x = -w * 0.35 + u * w * 1.7, gr = g.createLinearGradient(x - h * 0.6, 0, x + h * 0.6, h);
      gr.addColorStop(0, 'rgba(255,230,170,0)'); gr.addColorStop(0.5, 'rgba(255,240,200,0.85)'); gr.addColorStop(1, 'rgba(255,230,170,0)');
      g.fillStyle = gr; g.fillRect(0, 0, w, h);
    })); }
    if (P.gFrames.length >= GLINT_N) P.gDone = true;
  } catch (e) { P.gFail = true; X.T('glintErr', String(e && e.message || e)); }
  return P.gDone ? P.gFrames : null;
}
function glintTick(dt) {
  P.glint.visible = false; return;   // no idle UI motion (Oz 12-18): the logo never glints on its own
  if (!P.logo || !P.logo.visible || !P.plate.visible) { P.glint.visible = false; return; }
  if (!P.gDone && !X.G.busy) glintFrames();   // bake a frame on a quiet tick
  P.gt = (P.gt + dt) % GLINT_EVERY;
  if (P.gt > GLINT_MS) { P.glint.visible = false; return; }
  const F = P.gDone ? P.gFrames : null; if (!F) return;
  const u = P.gt / GLINT_MS, i = Math.min(F.length - 1, Math.floor(u * F.length));
  P.glint.texture = F[i]; P.glint.visible = true; P.glint.alpha = 0.42 * Math.sin(Math.PI * u);
  P.glint.position.copyFrom(P.logo.position); P.glint.width = P.logo.width; P.glint.height = P.logo.height;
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
  const w = new PIXI.Sprite(X.wordTex(win ? 'WIN UP TO' : 'UP TO', 96)); w.anchor.set(0, 0.5); w.scale.set(h * 0.86 / w.texture.height);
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
  const lw = Math.min(w * 0.94, maxH * 1.9), lh = lw * X.tex['logo-small'].height / X.tex['logo-small'].width;
  P.logo.scale.set(lw / X.tex['logo-small'].width); P.logo.position.set(x + w / 2, y);
  const lineH = Math.min(lw * 0.095, (lw * 0.94) / (P.line._w / 100) * 1);
  const k = Math.min(lineH / 100, lw * 0.94 / P.line._w);
  P.line.scale.set(k); P.line.position.set(x + w / 2, y + lh + lw * 0.02);
  const bottom = P.line.y + 100 * k;
  X.RECTS.plate = rectOf(P.plate);
  return bottom;
}
// phone: the band (x, y, w, h) under the HUD row: logo on the left, WIN UP TO over 15,000x on the right
export function placePlatePhone(x, y, w, h, stacked) {
  P.phone = true; P.line.visible = false; P.blk.visible = true;
  const ar = X.tex['logo-small'].width / X.tex['logo-small'].height, bw = P.blk._w, bh = P.blk._h;
  if (stacked) {   // Popout S: keep the two-line prize legible, then fit the logo above it.
    const k = Math.min((w - 2) / bw, 29 / bh), lh = Math.min(w / ar, h - bh * k - 1);
    P.logo.scale.set(lh / X.tex['logo-small'].height); P.logo.position.set(x + w / 2, y);
    P.blk.scale.set(k); P.blk.position.set(x + w / 2, y + lh + 1);
    X.RECTS.plate = rectOf(P.plate);
    return X.RECTS.plate.y + X.RECTS.plate.h;
  }
  let lh = h, lw = lh * ar, k = h * 0.92 / bh, gap = h * 0.25;
  if (lw + gap + bw * k > w) { const s = w / (lw + gap + bw * k); lw *= s; lh *= s; k *= s; gap *= s; }
  const tot = lw + gap + bw * k, x0 = x + (w - tot) / 2;
  P.logo.scale.set(lw / X.tex['logo-small'].width); P.logo.position.set(x0 + lw / 2, y + (h - lh) / 2);
  P.blk.scale.set(k); P.blk.position.set(x0 + lw + gap + bw * k / 2, y + (h - bh * k) / 2);
  X.RECTS.plate = rectOf(P.plate);
}
function rectOf(o) { const b = o.getBounds(); return { x: b.x, y: b.y, w: b.width, h: b.height }; }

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
