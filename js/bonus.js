// HUBRIS bonuses: each one looks and plays like its own mechanic, driven only by the book's events (never an invented outcome).
//  WAX FLIGHT (bonus 1): sticky scars. Wilds made by fire and floods stay; they hold their place on screen while the reels spin.
//  FATHER AND SON (bonus 2): Daedalus walks one reel left per spin from reel 6; an Icarus on his reel or the next is guided (gold
//    line from Daedalus, GUIDED, the multiplier steps up one ladder value before the flight plays).
//  ECLIPSE (bonus 3): chain reaction. A flight set off by another flight gets a firework streak from the one that lit it, a burst,
//    a shake, and runs at turbo pace so the chain reads as one volley.
//  LAST FLIGHT: Icarus flies at the sun once more. He survives (the max win) or falls: THE FALL, 3 spins, board keeps its wilds.
// Every bonus: an intro card (painting, name, spins won, one-line rule, the character, TAP TO START), a SPINS LEFT plaque where the
// BONUS BUY button sits, TOTAL WIN in the HUD, and an outro card with the total counting up (plus the win tier if it reached one).
import { spr, fitW, fitH, fitBox, cover, plaque, amount, burst, screenLayer, waitTap, cardGo, autoCard, bonusMeta } from './fxkit.js';
import { tierOf, TIERS } from './wintier.js';
import { upToFit } from './plate.js';
import { audio } from './audio.js';

let X;
const B = { active: false, type: 0, phase: null, kinds: new Map(), dae: null, daeAt: null, plaque: null, bet: 0, mode: null, lastFlightCell: null };
export const bonusState = B;
const NAME = { 1: 't-waxflight', 2: 't-fatherson', 3: 't-eclipse' }, LINE = { 1: 'l-wax', 2: 'l-father', 3: 'l-eclipse' };
const BG = { 1: 'bg-wax', 2: 'bg-father', 3: 'bg-eclipse' };
const LADDER = [1, 2, 3, 4, 5, 10, 15, 20, 25, 50, 75, 100, 250];
const SC = 10;

export function initBonus(ctx) {
  X = ctx;
  const { PIXI, S, app } = X;
  // layers: the bonus painting over the base sky, an ambient layer (feathers, embers, fireworks), scars that hold still while
  // the reels spin, Daedalus (unmasked so his wings can lift over the top row), board effects under the words
  S.bonusBg = new PIXI.Sprite(X.tex['bg-wax']); S.bonusBg.alpha = 0; S.bonusBg.visible = false; app.stage.addChildAt(S.bonusBg, 1);
  S.ambient = new PIXI.Container(); app.stage.addChildAt(S.ambient, 2);
  S.scarLayer = new PIXI.Container(); S.wellBox.addChildAt(S.scarLayer, S.wellBox.getChildIndex(S.reels) + 1);
  S.daeLayer = new PIXI.Container(); S.wellBox.addChildAt(S.daeLayer, S.wellBox.getChildIndex(S.fxTop));
  S.bfx = new PIXI.Container(); S.wellBox.addChildAt(S.bfx, S.wellBox.getChildIndex(S.fxTop));
  app.ticker.add(ambientTick);
  X.onLayout.push(layoutBonus);
}

// ---------- layout ----------
function layoutBonus() {
  const { S, app } = X, W = app.screen.width, H = app.screen.height;
  if (S.bonusBg.texture) { const k = Math.max(W / S.bonusBg.texture.width, H / S.bonusBg.texture.height); S.bonusBg.scale.set(k); S.bonusBg.x = (W - S.bonusBg.texture.width * k) / 2; S.bonusBg.y = (H - S.bonusBg.texture.height * k) / 2; }
  if (B.plaque) { placePlaque(); fitTotalWin(W, H); }
}
// TOTAL WIN is wider than WIN: on a phone it must stay clear of the bet minus button
function fitTotalWin(W, H) {
  const { S, RECTS } = X, w = S.words.win; if (W / H >= 1.2) return;
  const maxW = W * 0.19; if (w.width > maxW) w.scale.set(w.scale.x * maxW / w.width);
  const wd = w.getBounds(), n = X.numberSprite(X.money(999999.99 * 1e6), S.hudNumH * 1.15), nw = n._w; n.destroy({ children: true });
  const gx = Math.min(wd.x, S.nums.win.x - nw / 2), gw = Math.max(wd.width, nw);
  RECTS.win = { x: gx, y: wd.y, w: gw, h: (S.nums.win.y + S.hudNumH * 1.15) - wd.y };
}

// ---------- HUD: SPINS LEFT plaque in the BONUS BUY spot, TOTAL WIN over the win amount ----------
function hudOn() {
  const { S } = X;
  S.btn.buy.visible = false; S.btn.buy.eventMode = 'none';
  S.words.win.texture = X.tex['t-totalwin'];
  B.plaque = new X.PIXI.Container(); S.hud.addChild(B.plaque); B.left = -1;
  X.relayout();
}
function hudOff() {
  const { S } = X;
  S.btn.buy.visible = true; S.btn.buy.eventMode = 'static';
  S.words.win.texture = X.tex['w-win'];
  if (B.plaque) { B.plaque.destroy({ children: true }); B.plaque = null; }
  X.relayout();
}
function placePlaque() {
  const b = X.S.btn.buy, w = b.texture.width * b._sc, h = b.texture.height * b._sc;
  const p = B.plaque; p.removeChildren();
  const P = plaque(w * 1.04); p.addChild(P.c); p.position.set(b.x, b.y);
  if (P.h > h * 1.15) p.scale.set(h * 1.15 / P.h); else p.scale.set(1);
  if (B.left >= 0) {
    const ph = P.panel.h, n = amount(B.left, ph * 0.9, ph * 0.62, false), word = spr(B.left === 1 ? 't-spinleft' : 't-spinsleft', 0, 0.5); fitH(word, ph * 0.42);
    const gap = ph * 0.14, tot = n._w * n.scale.x + gap + word.width, x0 = P.panel.x + (P.panel.w - tot) / 2;
    n.position.set(x0 + n._w * n.scale.x / 2, P.panel.y + ph * 0.19); word.position.set(x0 + n._w * n.scale.x + gap, P.panel.y + ph * 0.5);
    p.addChild(n); p.addChild(word);
  }
  X.RECTS.spinsLeft = (() => { const r = p.getBounds(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })();
}
function setLeft(n) { B.left = n; if (B.plaque) { placePlaque(); X.tween(B.plaque.scale, { x: B.plaque.scale.x * 1.08, y: B.plaque.scale.y * 1.08 }, 90).then(() => B.plaque && placePlaque()); } X.T('spinsLeft', n); }

// ---------- background and ambient loops ----------
function bgTo(key) {
  const { S, tween } = X;
  if (key) { S.bonusBg.texture = X.tex[key]; S.bonusBg.visible = true; layoutBonus(); return tween(S.bonusBg, { alpha: 1 }, 500); }
  return tween(S.bonusBg, { alpha: 0 }, 500).then(() => { S.bonusBg.visible = false; });
}
const amb = { kind: 0, t: 0, next: 0, items: [] };
function ambientTick(t) {
  const dt = t.deltaMS; if (!amb.kind && !amb.items.length) return;
  const W = X.app.screen.width, H = X.app.screen.height, u = Math.min(W, H);
  amb.t += dt;
  if (amb.kind && amb.t >= amb.next) {
    amb.t = 0;
    if (amb.kind === 1) {        // Wax Flight: feathers and burning wax drops fall through the light
      amb.next = 260 + Math.random() * 300;
      const f = Math.random() < 0.6 ? spr('feather') : spr('spark'); f.x = Math.random() * W; f.y = -40; f.alpha = 0.85;
      if (f.texture === X.tex.spark) { f.blendMode = 'add'; f.tint = 0xf28c28; f.scale.set(u / 1400); } else f.scale.set(u / 1500 * (0.6 + Math.random() * 0.6));
      amb.items.push({ s: f, vx: (Math.random() - .5) * 20, vy: u * (0.05 + Math.random() * 0.06), sw: Math.random() * 6, life: 1 }); X.S.ambient.addChild(f);
    } else if (amb.kind === 2) { // Father and Son: a few feathers drift across the dusk
      amb.next = 700 + Math.random() * 700;
      const f = spr('feather'); f.x = W + 30; f.y = Math.random() * H * 0.7; f.alpha = 0.7; f.scale.set(u / 1600 * (0.6 + Math.random() * 0.5));
      amb.items.push({ s: f, vx: -u * (0.05 + Math.random() * 0.04), vy: u * 0.012, sw: Math.random() * 6, life: 1 }); X.S.ambient.addChild(f);
    } else if (amb.kind === 3) { // Eclipse: fireworks bloom in the black sky
      amb.next = 650 + Math.random() * 800;
      const x = W * (0.08 + Math.random() * 0.84), y = H * (0.08 + Math.random() * 0.35);
      const cols = [[0xffe2a0, 0xf28c28], [0xffffff, 0xd9a441], [0xf28c28, 0x8c1c13], [0xb8e0e0, 0xffffff]][(Math.random() * 4) | 0];
      burst(X.S.ambient, x, y, { n: 26, speed: u * 0.22, life: 1500, size: u / 900, tint: cols, grav: u * 0.06 });
    }
  }
  for (const it of [...amb.items]) {
    const s = it.s; it.sw += dt * 0.002; s.x += (it.vx + Math.sin(it.sw) * 18) * dt / 1000; s.y += it.vy * dt / 1000; s.rotation = Math.sin(it.sw) * 0.5;
    if (!amb.kind) s.alpha -= dt / 600;
    if (s.y > H + 60 || s.x < -60 || s.alpha <= 0) { s.destroy(); amb.items.splice(amb.items.indexOf(it), 1); }
  }
}

// ---------- the intro card ----------
async function card(opts) {
  const { PIXI, tween, wait, E, T, hold, tex, rigData, RigbySkeleton } = X;
  X.G.skip = false;
  const L = screenLayer(0), { c, W, H } = L, u = Math.min(W, H), portrait = W / H < 1.2;
  L.veil.clear().rect(0, 0, W, H).fill({ color: 0x050403, alpha: 1 }); L.veil.alpha = 0;
  await tween(L.veil, { alpha: 1 }, 260);
  const art = new PIXI.Container(); c.addChild(art); art.alpha = 0;
  if (opts.paint) { const p = spr(opts.paint); cover(p, W, H); art.addChild(p); }
  const vg = new PIXI.Sprite(tex.vignette); vg.width = W; vg.height = H; art.addChild(vg);
  const rays = spr('rays'); rays.blendMode = 'add'; rays.position.set(W / 2, H * 0.52); fitW(rays, u * 1.3); rays.alpha = 0.3; art.addChild(rays);
  const turn = t => { if (!rays.destroyed) rays.rotation += t.deltaMS * 0.00012; }; X.app.ticker.add(turn);
  // the character(s)
  const figs = [];
  const figH = H * (portrait ? 0.3 : 0.4), figY = H * (portrait ? 0.62 : 0.66);
  if (opts.dae) { const d = spr('daedalus', 0.5, 1); fitH(d, figH * 1.05); d.position.set(W / 2 + (opts.icarus ? -u * 0.2 : 0), figY + figH / 2); art.addChild(d); figs.push(d); }
  if (opts.icarus && rigData.mascot) {
    const sk = new RigbySkeleton(rigData.mascot, { animation: 'idle', ticker: X.app.ticker }); sk.update(0);
    const b = sk.getLocalBounds(), k = figH * (opts.dae ? 0.62 : 0.8) / b.height; sk.scale.set(k);
    const fx = W / 2 + (opts.dae ? u * 0.22 : 0), fy = figY + (opts.dae ? figH * 0.1 : 0);
    sk.position.set(fx - (b.x + b.width / 2) * k, fy - (b.y + b.height / 2) * k); if (opts.tint) sk.tint = opts.tint; art.addChild(sk); figs.push(sk);
  }
  // name, what was won, the rule, tap
  const name = spr(opts.name); fitBox(name, W * 0.88, u * (portrait ? 0.13 : 0.15)); name.position.set(W / 2, H * (portrait ? 0.13 : 0.14)); art.addChild(name);
  let y2 = name.y + name.height / 2 + u * 0.06;
  if (opts.spins) {
    const n = X.numberSprite(String(opts.spins), u * 0.085), fsw = spr('t-freespins', 0, 0.5); fitH(fsw, u * 0.07);
    const gap = u * 0.025, tot = n._w + gap + fsw.width, row = new PIXI.Container();
    n.position.set(n._w / 2, -u * 0.0425); fsw.position.set(n._w + gap, 0); row.addChild(n); row.addChild(fsw);
    if (tot > W * 0.9) row.scale.set(W * 0.9 / tot);
    row.position.set(W / 2 - tot * row.scale.x / 2, y2); art.addChild(row);
    y2 += u * 0.085 * row.scale.x;
  }
  // how big it can go: UP TO 15,000x on every bonus card (polish bar line 21)
  if (opts.upto) { const l = upToFit(art, W / 2, y2 + u * (portrait ? 0.075 : 0.055), W * 0.86, u * (portrait ? 0.08 : 0.06), false); l.alpha = 0; X.tween(l, { alpha: 1 }, 500); X.RECTS.cardUpTo = (() => { const b = l.getBounds(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })(); }
  if (opts.line) { const l = spr(opts.line); fitBox(l, W * 0.9, u * 0.05); l.position.set(W / 2, H * (portrait ? 0.82 : 0.86)); art.addChild(l); }
  const tap = spr('t-taptostart'); fitBox(tap, W * 0.6, u * 0.05); tap.position.set(W / 2, H * (portrait ? 0.9 : 0.94)); art.addChild(tap);
  const pul = t => { if (!tap.destroyed) tap.alpha = 0.8 + 0.2 * Math.sin(performance.now() / 260); }; X.app.ticker.add(pul);
  name.scale.set(name.scale.x * 1.4); const ns = name.scale.x / 1.4;
  await tween(art, { alpha: 1 }, 420);
  tween(name.scale, { x: ns, y: ns }, 420, E.back);
  burst(art, W / 2, name.y, { n: 30, speed: u * 0.6, life: 1100, size: Math.max(0.16, u / 2400), grav: u * 0.3 });
  T('card', opts.name);
  await hold('card-' + opts.name);
  if (opts.under) await opts.under();   // swap the board's background underneath while the card covers it (no seam)
  await waitTap(L.veil, opts.auto || autoCard());
  X.app.ticker.remove(pul); X.app.ticker.remove(turn);
  await tween(c, { alpha: 0 }, 380);
  for (const f of figs) if (f.destroy) f.destroy();
  c.destroy({ children: true });
}

// ---------- enter / exit ----------
export async function enterBonus(type, bet, mode) {
  const { T } = X;
  Object.assign(B, { active: true, type, phase: 'free', bet, mode, kinds: new Map(), daeAt: null, lastFlightCell: null });
  T('bonusEnter', { type, mode });
  await card({ name: NAME[type], spins: type === 3 ? 8 : 10, upto: true, line: LINE[type], paint: BG[type] + '-full', icarus: true, dae: type === 2, tint: type === 3 ? 0xd8c0a0 : undefined,
    under: async () => { await bgTo(BG[type]); amb.kind = type; hudOn(); setLeft(type === 3 ? 8 : 10); } });
}

export async function exitBonus(totalX, bet) {
  const { PIXI, tween, wait, E, T, hold } = X;
  X.G.skip = false;
  T('bonusExit', totalX);
  const L = screenLayer(0), { c, W, H } = L, u = Math.min(W, H), portrait = W / H < 1.2;
  L.veil.clear().rect(0, 0, W, H).fill({ color: 0x050403, alpha: 0.86 }); L.veil.alpha = 0; await tween(L.veil, { alpha: 1 }, 300);
  const p = spr(BG[B.type] + '-full'); cover(p, W, H); p.alpha = 0; c.addChild(p); tween(p, { alpha: 0.45 }, 400);
  const vg = new PIXI.Sprite(X.tex.vignette); vg.width = W; vg.height = H; c.addChild(vg);
  const cx = W / 2, cy = H * (portrait ? 0.46 : 0.5);
  const rays = spr('rays'); rays.blendMode = 'add'; rays.position.set(cx, cy); fitW(rays, u * 1.3); rays.alpha = 0.6; c.addChild(rays);
  const turn = t => { if (!rays.destroyed) rays.rotation += t.deltaMS * 0.00016; }; X.app.ticker.add(turn);
  const tw = spr('t-totalwin'); fitBox(tw, W * 0.86, u * 0.14); tw.position.set(cx, cy - u * (portrait ? 0.24 : 0.26)); c.addChild(tw);
  const fxl = new PIXI.Container(); c.addChild(fxl);
  const pw = Math.min(W * 0.92, u * 1.15), P = plaque(pw); P.c.position.set(cx, cy + u * 0.02); c.addChild(P.c);
  P.c.scale.set(0.5); tween(P.c.scale, { x: 1, y: 1 }, 420, E.back);
  const top = tierOf(totalX), total = Math.round(totalX * bet), dur = top ? Math.min(top.ms, 4200) : 1800;
  let num = null, shown = -1, word = null, wordKey = null, jumped = false;
  const put = v => { if (num) num.destroy({ children: true }); num = amount(v, P.panel.w * 0.86, P.panel.h * 0.62); num.position.set(cx + P.panel.x + P.panel.w / 2, P.c.y + P.panel.y + P.panel.h * 0.2); c.addChild(num); };
  const setWord = key => {
    if (key === wordKey) return; wordKey = key; if (word) word.destroy(); X.T('tierWord', key);
    word = spr(key); fitBox(word, W * 0.8, u * 0.12); const sc = word.scale.x; word.position.set(cx, P.c.y + P.h / 2 + u * 0.08); word.scale.set(sc * 1.5); c.addChild(word);
    tween(word.scale, { x: sc, y: sc }, 320, E.back); burst(fxl, cx, word.y, { n: 24, speed: u * 0.6, life: 1000, size: Math.max(0.16, u / 2400), grav: u * 0.4 });
  };
  waitTap(L.veil, dur + 99999).then(() => { if (jumped) return; jumped = true; X.skipNow(); X.G.skip = false; });
  const o = { v: 0 };
  await tween(o, { v: 1 }, dur, E.out, e => {
    const v = jumped ? total : Math.round(total * e / 1e4) * 1e4; if (v === shown) return; shown = v; audio.cue('tick', e); put(v);
    const xv = v / bet; for (const q of TIERS) if (top && q.at <= top.at && xv >= q.at - 1e-9) setWord(q.key);
  });
  jumped = true; put(total); if (top) setWord(top.key); cardGo(); audio.cue('countEnd', 'outro');
  burst(fxl, cx, P.c.y, { n: 34, speed: u * 0.8, life: 1200, size: Math.max(0.16, u / 2400), grav: u * 0.35 });
  T('outro', totalX);
  await hold('outro');
  await waitTap(L.veil, Math.min(autoCard(), 4000)); cardGo();
  // back to the base game under the card
  amb.kind = 0; clearBoardBonus(); hudOff(); bgTo(null);
  X.app.ticker.remove(turn);
  await tween(c, { alpha: 0 }, 380); c.destroy({ children: true });
  B.active = false; B.type = 0; B.phase = null;
}
function clearBoardBonus() {
  const { S } = X;
  S.scarLayer.removeChildren(); S.bfx.removeChildren();
  if (B.dae) { B.dae.destroy({ children: true }); B.dae = null; } B.daeAt = null;
}

// ---------- per spin ----------
function madeSet(ev) {
  const made = new Set(), H = X.H;
  for (const f of ev.flights || []) { made.add(f.reel * H + f.row); (f.fire || []).forEach(([r, h]) => made.add(r * H + h)); if (f.flood != null) for (let h = 0; h < H; h++) made.add(f.flood * H + h); }
  return made;
}
const isDae = (ev, w) => ev.daedalus && ev.daedalus.reel === w.reel && ev.daedalus.row === w.row;
// carried wilds: on the board before any flight (scars, kept wilds in The Fall, Daedalus)
function carried(ev) { const made = madeSet(ev); return (ev.wilds || []).filter(w => !made.has(w.reel * X.H + w.row)); }

function scarSprite(kind) {
  const c = new X.PIXI.Container(); X.dressWild({ wildLayer: c, wild: null }, kind === 'water' ? 'water' : 'fire');   // the painted fire / water wild look (fx.js)
  c.addChild(new X.PIXI.Graphics().rect(-X.TILE / 2 + 3, -X.TILE / 2 + 3, X.TILE - 6, X.TILE - 6).stroke({ width: 4, color: kind === 'water' ? 0x9fd0cc : 0xffc061, alpha: 0.85 }));
  return c;
}

// called before spinBoard: counter, scars held over the spinning reels, Daedalus walks (returns the walk's promise)
export function spinStart(ev) {
  if (!B.active) return null;
  const { S } = X;
  if (ev.of != null) setLeft(ev.of - ev.spin);
  S.scarLayer.removeChildren();
  for (const w of carried(ev)) { if (isDae(ev, w)) continue; const k = B.kinds.get(w.reel * X.H + w.row) || 'fire'; const s = scarSprite(k); const [x, y] = X.cellXY(w.reel, w.row); s.position.set(x, y); S.scarLayer.addChild(s); }
  return ev.daedalus ? walkDaedalus(ev.daedalus) : null;
}

// after the reels land: the carried wilds go onto the cells (game.js preWilds is skipped while a bonus runs)
export function landWilds(ev) {
  const { S, tex, PIXI } = X;
  for (const w of carried(ev)) {
    const c = S.cells[w.reel][w.row];
    if (isDae(ev, w)) {
      c.clearWild(); const g = new PIXI.Sprite(tex.ground); g.anchor.set(0.5); g.width = g.height = X.TILE; g.tint = 0x6a5a3a; c.wildLayer.addChild(g);
      const gl = new PIXI.Sprite(tex.glow); gl.anchor.set(0.5); gl.blendMode = 'add'; gl.width = gl.height = X.TILE * 1.1; gl.alpha = 0.6; c.wildLayer.addChild(gl);
      c.wildLayer.addChild(new PIXI.Graphics().rect(-X.TILE / 2 + 3, -X.TILE / 2 + 3, X.TILE - 6, X.TILE - 6).stroke({ width: 4, color: 0xe2c27a }));
      c.base.visible = false; c.wild = 'dae'; if (c.rig) { c.base.visible = false; }
      continue;
    }
    if (w.mult > 1) c.setWild('sun', w.mult);
    else { const k = B.kinds.get(w.reel * X.H + w.row) || 'fire'; c.setWild(k); c.wildLayer.addChild(new PIXI.Graphics().rect(-X.TILE / 2 + 3, -X.TILE / 2 + 3, X.TILE - 6, X.TILE - 6).stroke({ width: 4, color: k === 'water' ? 0x9fd0cc : 0xffc061, alpha: 0.85 })); }
  }
  S.scarLayer.removeChildren();
}

// ---------- Daedalus ----------
function daeSprite() {
  const { PIXI } = X, c = new PIXI.Container();
  const gl = new PIXI.Sprite(X.tex.glow); gl.anchor.set(0.5); gl.blendMode = 'add'; gl.width = 150; gl.height = 150; gl.y = -55; gl.alpha = 0.45; c.addChild(gl);
  const d = spr('daedalus', 0.5, 1); fitH(d, 118); c.addChild(d); c._fig = d; c._glow = gl;
  const t0 = performance.now();
  c._tick = () => { if (c.destroyed) return; const t = (performance.now() - t0) / 1000; d.scale.y = d.scale.x * (1 + 0.018 * Math.sin(t * 2.1)); gl.alpha = 0.38 + 0.12 * Math.sin(t * 1.7); };
  X.app.ticker.add(c._tick); c.on('destroyed', () => X.app.ticker.remove(c._tick));
  return c;
}
async function walkDaedalus(to) {
  const { S, tween, E, CELL } = X;
  const tx = to.reel * CELL + CELL / 2, ty = to.row * CELL + CELL - 2;
  const from = B.daeAt; B.daeAt = { ...to };
  X.T('daedalus', to);
  if (!B.dae || !from || to.reel > from.reel) {
    if (B.dae) { const old = B.dae; B.dae = null; tween(old, { x: old.x - 120, alpha: 0 }, 420, E.in).then(() => old.destroy({ children: true })); }
    const d = daeSprite(); d.position.set(680, ty); d.alpha = 0; S.daeLayer.addChild(d); B.dae = d;
    tween(d, { alpha: 1 }, 260);
    return hop(d, tx, ty, 640);
  }
  return hop(B.dae, tx, ty, 520);
}
function hop(d, tx, ty, ms) {
  const { tween, E } = X, x0 = d.x, y0 = d.y, o = { t: 0 };
  return tween(o, { t: 1 }, ms, E.inOut, () => { if (d.destroyed) return; d.x = x0 + (tx - x0) * o.t; d.y = y0 + (ty - y0) * o.t - Math.sin(o.t * Math.PI) * 26; d.rotation = Math.sin(o.t * Math.PI) * -0.08; }).then(() => { if (!d.destroyed) { d.position.set(tx, ty); d.rotation = 0; } });
}

// ---------- flights ----------
let turboWas = null;
export async function beforeFlight(f, ev, i) {
  if (!B.active) return;
  const { S, tween, wait, E, T, hold, cellXY, PIXI, CELL } = X;
  const [x, y] = cellXY(f.reel, f.row);
  if (f.guided && B.dae) {
    // Daedalus guides: a gold line from his hand to the Icarus, GUIDED, the multiplier steps up one ladder value
    T('guided', { reel: f.reel, row: f.row, mult: f.mult || null, outcome: f.outcome });
    const dr = B.daeAt; await X.dimAll(0.38, [[f.reel, f.row], [dr.reel, dr.row]]);
    tween(B.dae._glow, { alpha: 1 }, 200); tween(B.dae._glow.scale, { x: B.dae._glow.scale.x * 1.4, y: B.dae._glow.scale.y * 1.4 }, 300, E.back);
    const hx = B.dae.x + (x < B.dae.x ? -36 : 36), hy = B.dae.y - 70;
    const beam = new PIXI.Sprite(X.tex.beam); beam.anchor.set(0, 0.5); beam.blendMode = 'add'; beam.position.set(hx, hy); beam.rotation = Math.atan2(y - hy, x - hx);
    const len = Math.hypot(x - hx, y - hy); beam.width = 1; beam.height = 30; S.bfx.addChild(beam);
    const flow = setInterval(() => { if (beam.destroyed) return clearInterval(flow); const k = Math.random(); burst(S.bfx, hx + (x - hx) * k, hy + (y - hy) * k, { n: 2, speed: 40, life: 500, size: 0.6, grav: 0 }); }, 40);
    tween(B.dae, { rotation: Math.max(-0.25, Math.min(0.25, (x - B.dae.x) / 900)) }, 200);
    await tween(beam, { width: len }, 260, E.out);
    const ring = new PIXI.Graphics().rect(-CELL / 2 + 2, -CELL / 2 + 2, CELL - 4, CELL - 4).stroke({ width: 7, color: 0xffe2a0 }); ring.position.set(x, y); S.bfx.addChild(ring);
    const [dx, dy] = X.cellXY(dr.reel, dr.row);
    const ring2 = new PIXI.Graphics().rect(-CELL / 2 + 2, -CELL / 2 + 2, CELL - 4, CELL - 4).stroke({ width: 7, color: 0xe2c27a }); ring2.position.set(dx, dy); S.bfx.addChild(ring2);
    // the arc: gold beads from his cell over to the Icarus, lifted well above the cells so it reads on a phone even next door
    const arc = new PIXI.Container(); S.bfx.addChild(arc);
    const same = dx === x, side = x > 300 ? -1 : 1;   // same reel: the arc swings out sideways toward the middle of the board
    const mx = same ? x + side * CELL * 1.5 : (dx + x) / 2, my = same ? (dy + y) / 2 - CELL * 0.6 : Math.min(dy, y) - CELL * 0.95, NB = 16;
    for (let k = 0; k <= NB; k++) {
      const t = k / NB, bx = (1 - t) * (1 - t) * dx + 2 * (1 - t) * t * mx + t * t * x, by = (1 - t) * (1 - t) * (dy - CELL * 0.3) + 2 * (1 - t) * t * my + t * t * (y - CELL * 0.3);
      const b = new PIXI.Sprite(X.tex.spark); b.anchor.set(0.5); b.blendMode = 'add'; b.position.set(bx, Math.max(-30, by)); b.scale.set(0.4 + 0.3 * Math.sin(t * Math.PI)); b.alpha = 0; arc.addChild(b);
      tween(b, { alpha: 1 }, 120 + k * 22);
    }
    burst(S.bfx, x, y, { n: 18, speed: 160, life: 700, size: 0.7, grav: 0 });
    const word = X.showWord('t-guided', Math.max(50, Math.min(550, y <= dy ? y - 95 : y + 95)), 0.42);   // on the far side of the Icarus from Daedalus
    word.s.x = Math.max(word.s.width / 2 + 6, Math.min(600 - word.s.width / 2 - 6, x));   // over the guided Icarus, inside the well
    let num = null;
    if (f.mult && f.outcome !== 'sea') {
      const mi = LADDER.indexOf(f.mult), prev = mi > 1 ? LADDER[mi - 1] : f.mult;
      // the carved multiplier badge the sun wild wears (fx.js), one ladder value lower, then it steps up
      num = X.multBadge(prev, X.TILE * 0.96); num.position.set(x, y); S.bfx.addChild(num);
      await wait(380);
      num.destroy({ children: true }); num = X.multBadge(f.mult, X.TILE * 0.96); num.position.set(x, y); const k0 = num.scale.x; num.scale.set(k0 * 1.6); S.bfx.addChild(num);
      X.fxBurst(x, y, X.TILE * 1.6, S.bfx);
      tween(num.scale, { x: k0, y: k0 }, 300, E.back); burst(S.bfx, x, y, { n: 24, speed: 200, life: 800, size: 0.9, grav: 60 });
    }
    await hold('guided');
    await wait(520);
    await Promise.all([word.out(), tween(beam, { alpha: 0 }, 200), tween(ring, { alpha: 0 }, 200), tween(ring2, { alpha: 0 }, 200), tween(arc, { alpha: 0 }, 200)]);
    clearInterval(flow); beam.destroy(); ring.destroy(); ring2.destroy(); arc.destroy({ children: true }); if (num) num.destroy({ children: true });
    tween(B.dae, { rotation: 0 }, 200); tween(B.dae._glow, { alpha: 0.45 }, 300); B.dae._glow.width = B.dae._glow.height = 150;
  }
  if (f.chain && B.type === 3) {
    // Eclipse: the flight that lit this one sends a streak across, the Icarus is set off
    const src = B.lastFlightCell || [300, -40];
    T('chain', { reel: f.reel, row: f.row });
    const s = new PIXI.Sprite(X.tex.spark); s.anchor.set(0.5); s.blendMode = 'add'; s.scale.set(1.1); s.position.set(src[0], src[1]); S.bfx.addChild(s);
    const o = { t: 0 }, sx = src[0], sy = src[1];
    await tween(o, { t: 1 }, 240, E.in, () => { s.x = sx + (x - sx) * o.t; s.y = sy + (y - sy) * o.t - Math.sin(o.t * Math.PI) * 50; if (Math.random() < 0.6) burst(S.bfx, s.x, s.y, { n: 1, speed: 20, life: 380, size: 0.5, grav: 0, tint: 0xffd27a }); });
    s.destroy();
    firework(x, y);
    await hold('chain');
    if (turboWas === null) turboWas = X.G.turbo;
    X.G.turbo = true;   // the chain runs as one volley
  }
}
export async function afterFlight(f, ev) {
  if (!B.active) return;
  const H = X.H, idx = (r, h) => r * H + h;
  if (f.fire) for (const [r, h] of f.fire) if (!(B.kinds.get(idx(r, h)) === 'water' && f.outcome === 'survive')) B.kinds.set(idx(r, h), 'fire');
  if (f.flood != null) for (let h = 0; h < H; h++) B.kinds.set(idx(f.flood, h), 'water');
  if (!B.kinds.has(idx(f.reel, f.row))) B.kinds.set(idx(f.reel, f.row), f.outcome === 'sea' ? 'water' : 'fire');
  const [x, y] = X.cellXY(f.reel, f.row); B.lastFlightCell = [x, y];
  if (B.type === 3) firework(x, y, 0.7);
}
export function spinFlightsDone() { if (turboWas !== null) { X.G.turbo = turboWas; turboWas = null; } B.lastFlightCell = null; }
function firework(x, y, k = 1) {
  const { S } = X;
  const cols = [[0xffe2a0, 0xf28c28, 0xffffff], [0xffffff, 0xd9a441], [0xf28c28, 0xffd27a, 0x8c1c13]][(Math.random() * 3) | 0];
  X.fxBurst(x, y, X.TILE * 2.2 * k, S.bfx);   // the painted fire burst (fx.js) under the firework sparks
  X.particles(x, y, 'ember', Math.round(8 * k), X.TILE * 0.6);
  burst(S.bfx, x, y, { n: Math.round(38 * k), speed: 300 * k, life: 900, size: 0.85, tint: cols, grav: 140 });
  burst(S.bfx, x, y, { n: Math.round(12 * k), speed: 90, life: 600, size: 1.4, tint: 0xffffff, grav: 0 });
  shake(5 * k);
}
function shake(a) {
  const w = X.S.wellBox, o = { t: 0 };
  X.tween(o, { t: 1 }, 260, X.E.lin, () => { const d = a * (1 - o.t); w.pivot.set((Math.random() - .5) * d, (Math.random() - .5) * d); }).then(() => w.pivot.set(0, 0));
}

// ---------- after a spin: retrigger notice; base trigger highlight ----------
async function showScatters(ev, wordKey) {
  const { S, tween, wait, dimAll, undimAll, H } = X;
  const cells = []; for (let r = 0; r < 6; r++) for (let h = 0; h < H; h++) if (ev.grid[r][h] === SC) cells.push([r, h]);
  if (!cells.length) return;
  await dimAll(0.35, cells);
  for (const [r, h] of cells) { const c = S.cells[r][h]; const [x, y] = X.cellXY(r, h); burst(S.bfx, x, y, { n: 20, speed: 160, life: 800, size: 0.8, grav: 0 }); tween(c.root.scale, { x: 1.18, y: 1.18 }, 220, X.E.back).then(() => tween(c.root.scale, { x: 1, y: 1 }, 260)); }
  const w = wordKey ? X.showWord(wordKey, 300, 0.7) : null;
  await X.hold('scatters'); await wait(1000);
  if (w) await w.out();
  await undimAll();
}
export async function afterSpin(ev) {
  if (B.active && ev.retrigger) { X.T('retrigger'); await showScatters(ev, 't-lastflight'); }
  if (ev.kind === 'base' && ev.trigger && ev.via === 'scatters') { X.T('trigger', ev.trigger); await showScatters(ev, NAME[ev.trigger]); }
}

// ---------- Last Flight ----------
export async function lastFlight(ev) {
  const { S, PIXI, tween, wait, E, T, hold, rigData, RigbySkeleton, dimAll, undimAll } = X;
  T('lastFlight', ev.survived);
  setLeft(0);
  const mas = S.mascot; if (mas) tween(mas, { alpha: 0 }, 300);   // one Icarus on screen: the base mascot steps out while he flies
  await card({ name: 't-lastflight', upto: true, line: 'l-lastflight', auto: Math.min(autoCard(), 2600), icarus: true, paint: 'bg-wax-full' });
  await dimAll(0.3, []);
  const FR = X.FR(), sunY = X.META.sun[1] * FR.k * 0.42 - FR.top;   // the sun face painted on the frame, in well units
  // Icarus lifts off the middle of the board and climbs to the sun painted on the frame
  const fly = new PIXI.Container(); fly.position.set(300, 470); S.fxTop.addChild(fly);
  const gl = new PIXI.Sprite(X.tex.glow); gl.anchor.set(0.5); gl.blendMode = 'add'; gl.scale.set(1.4); fly.addChild(gl);
  // the full-body flight rig from fx.js (takeoff, then the fly loop; burn on The Fall, survive when he makes it), about 210 px tall
  const fb = X.flyer(); fly.addChild(fb); fb.scale.set(210 / (X.TILE * 1.05 * 811 / 820)); fb.face(1);
  const sk = fb.figSk; fb.clip('takeoff'); setTimeout(() => !fb.destroyed && fb.clip('fly', true, 0.1), 300);
  const sunGlow = new PIXI.Sprite(X.tex.glow); sunGlow.anchor.set(0.5); sunGlow.blendMode = 'add'; sunGlow.position.set(300, sunY); sunGlow.scale.set(1); sunGlow.alpha = 0.4; S.fxTop.addChild(sunGlow);
  const drift = setInterval(() => { if (!fly.destroyed) burst(S.fxTop, fly.x + (Math.random() - .5) * 60, fly.y + 30, { n: 1, key: 'feather', speed: 30, life: 1400, size: 0.5, grav: 60 }); }, 90);
  tween(sunGlow.scale, { x: 4.5, y: 4.5 }, 1700); tween(sunGlow, { alpha: 0.95 }, 1700);
  const o = { t: 0 };
  await tween(o, { t: 1 }, 1700, E.inOut, () => { fly.y = 470 + (sunY + 70 - 470) * o.t; fly.x = 300 + Math.sin(o.t * Math.PI * 3) * 26 * (1 - o.t); fly.scale.set(1 - 0.25 * o.t); if (sk) sk.tint = lerpTint(0xffffff, 0xffb070, o.t); });
  shake(6); await hold('lastflight-climb'); await wait(500);
  clearInterval(drift);
  if (ev.survived) {
    T('lastFlightSurvive'); fb.clip('survive', false, 0.08);
    const flash = new PIXI.Graphics().rect(-200, -400, 1000, 1400).fill(0xfff4d8); flash.alpha = 0; S.fxTop.addChild(flash);
    await tween(flash, { alpha: 0.9 }, 160);
    burst(S.fxTop, 300, sunY + 60, { n: 90, speed: 520, life: 1600, size: 1.3, grav: 120, tint: [0xffe2a0, 0xffffff, 0xf28c28] });
    tween(fly.scale, { x: 1.6, y: 1.6 }, 600); tween(fly, { alpha: 0 }, 600);
    await tween(flash, { alpha: 0 }, 600);
    const w = X.showWord('t-survives', 300, 0.95); await hold('lastflight-survive'); await wait(1400); await w.out();
    flash.destroy();
  } else {
    T('theFall');
    // the wax gives: the burn clip, drips, he tumbles past the board into the sea
    fb.clip('burn', false, 0.08);
    for (let i = 0; i < 6; i++) setTimeout(() => !fly.destroyed && burst(S.fxTop, fly.x, fly.y, { n: 6, speed: 60, life: 900, size: 0.6, grav: 400, tint: 0xf28c28 }), i * 70);
    tween(sunGlow, { alpha: 0.3 }, 500);
    const o2 = { t: 0 };
    await tween(o2, { t: 1 }, 1100, E.in, () => { fly.y = sunY + 70 + (720 - sunY - 70) * o2.t; fly.rotation = o2.t * 2.6; if (sk) sk.tint = lerpTint(0xffb070, 0x8fb0b0, o2.t); });
    burst(S.fxTop, 300, 640, { n: 50, key: 'foam', speed: 320, life: 1100, size: 1.2, grav: 380, angle: -Math.PI / 2, spread: 1.6 });
    shake(8);
    const w = X.showWord('t-thefall', 300, 0.8); await hold('lastflight-fall'); await wait(1100); await w.out();
  }
  fb.done(); fly.destroy({ children: true }); sunGlow.destroy();   // the rig goes back to fx.js' pool (a destroyed mesh rig breaks later rigs)
  await undimAll();
  if (mas) tween(mas, { alpha: 1 }, 400);
  if (!ev.survived) {
    B.phase = 'fall';
    await card({ name: 't-thefall', spins: 3, line: 'l-fall', paint: 'bg-wax-full', icarus: true, tint: 0xa8c0c0, under: async () => setLeft(3) });
  }
}
function lerpTint(a, b, t) { const ch = (c, s) => (c >> s) & 255; const m = s => Math.round(ch(a, s) + (ch(b, s) - ch(a, s)) * t); return (m(16) << 16) | (m(8) << 8) | m(0); }
