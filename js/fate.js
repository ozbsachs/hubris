// HUBRIS Fate Wheel: the painted wheel (Recraft) turns and lands on the fate the book already holds (the engine drew it:
// 49% Sun duel, 49% Sea duel, 1% max win, 1% He Survives), then the real spin plays it. The wheel only shows the draw.
// Layout of the face: the sun half on the left, the sea half on the right, the two rare wedges sit on the seam,
// MAX WIN at the top, HE SURVIVES at the bottom. The pointer (the sun ornament) is at the top.
import { spr, fitW, fitBox, burst, screenLayer, waitTap, cardGo, autoCard } from './fxkit.js';
import { upToFit } from './plate.js';
import { audio } from './audio.js';

let X;
export function initFate(ctx) { X = ctx; }

const WEDGE = 11;   // degrees each rare wedge is drawn on the face (wider than its 1% so it can be seen; the odds are in the rules)
const deg = d => d * Math.PI / 180;
function landAngle(fate) {   // angle on the face (0 = top, clockwise) that ends under the pointer
  const r = Math.random();
  if (fate === 'max') return (r - 0.5) * WEDGE * 0.6;
  if (fate === 'heSurvives') return 180 + (r - 0.5) * WEDGE * 0.6;
  if (fate === 'seaDuel') return 20 + r * 140;
  return 200 + r * 140;   // sunDuel
}

export async function playWheel(fate) {
  const { PIXI, tween, wait, E, T, hold, tex } = X;
  X.G.skip = false; T('wheelStart', fate);
  const L = screenLayer(0), { c, W, H } = L, u = Math.min(W, H), portrait = W / H < 1.2;
  tween(L.veil, { alpha: 1 }, 1); L.veil.clear().rect(0, 0, W, H).fill({ color: 0x050403, alpha: 0.84 }); L.veil.alpha = 0; await tween(L.veil, { alpha: 1 }, 240);
  const R = Math.min(W * 0.42, H * (portrait ? 0.28 : 0.3)), cx = W / 2, cy = H * (portrait ? 0.47 : 0.5);
  const title = spr('t-fate'); fitBox(title, W * 0.8, u * 0.1); title.position.set(cx, cy - R - u * 0.13); c.addChild(title);
  const rays = spr('rays'); rays.blendMode = 'add'; rays.position.set(cx, cy); fitW(rays, R * 3.2); rays.alpha = 0.35; c.addChild(rays);
  const wheel = new PIXI.Container(); wheel.position.set(cx, cy); c.addChild(wheel);
  const face = spr('wheel'); fitW(face, R * 2); wheel.addChild(face);
  // the two rare wedges, painted over the seam, inside the bronze rim
  const rimIn = R * 0.83, hub = R * 0.13;
  const wedge = (a0, col, edge) => {
    const g = new PIXI.Graphics(); g.moveTo(0, 0); g.arc(0, 0, rimIn, deg(a0 - WEDGE / 2 - 90), deg(a0 + WEDGE / 2 - 90)); g.lineTo(0, 0);
    g.fill({ color: col }).stroke({ width: Math.max(1.5, R * 0.012), color: edge }); wheel.addChild(g); return g;
  };
  wedge(0, 0xd9a441, 0x5a3a12); wedge(180, 0x0d0b0a, 0xe2c27a);
  const ic1 = spr('sunorn'); fitW(ic1, R * 0.2); ic1.position.set(0, -(hub + rimIn) * 0.62); wheel.addChild(ic1);
  const ic2 = new PIXI.Sprite(tex['still-w-wild']); ic2.anchor.set(0.5); ic2.width = ic2.height = R * 0.17; ic2.position.set(0, (hub + rimIn) * 0.62);
  const m2 = new PIXI.Graphics().circle(0, (hub + rimIn) * 0.62, R * 0.08).fill(0xffffff); wheel.addChild(m2); ic2.mask = m2; wheel.addChild(ic2);
  // halves named in the lettering
  const ls = spr('t-sunduel'), lw = spr('t-seaduel'); fitW(ls, R * 0.62); fitW(lw, R * 0.62);
  ls.position.set(-R * 0.45, 0); ls.rotation = -Math.PI / 2; lw.position.set(R * 0.45, 0); lw.rotation = Math.PI / 2; wheel.addChild(ls); wheel.addChild(lw);
  const hubC = new PIXI.Graphics().circle(0, 0, hub * 0.55).fill({ color: 0x000000, alpha: 0 }); wheel.addChild(hubC);
  // pointer: the gold sun ornament above the wheel, pointing down at the face
  const ptr = spr('sunorn', 0.5, 0.85); fitW(ptr, R * 0.42); ptr.position.set(cx, cy - R * 0.9); c.addChild(ptr);
  const tick = new PIXI.Graphics().poly([-R * 0.05, 0, R * 0.05, 0, 0, R * 0.09]).fill(0xe2c27a).stroke({ width: 2, color: 0x5a3a12 }); tick.position.set(cx, cy - R * 0.93); c.addChild(tick);
  // how big it can go: UP TO 15,000x beside the wheel on a laptop, under the result on a phone (polish bar line 21)
  const upL = portrait ? upToFit(c, cx, cy + R + u * 0.25, W * 0.86, u * 0.075, false) : upToFit(c, (cx - R - u * 0.05) / 2, cy, (cx - R) * 0.82, u * 0.075, false);
  X.RECTS.fateUpTo = (() => { const b = upL.getBounds(); return { x: b.x, y: b.y, w: b.width, h: b.height }; })();
  wheel.scale.set(0.6); wheel.alpha = 0; tween(wheel, { alpha: 1 }, 200); await tween(wheel.scale, { x: 1, y: 1 }, 380, E.back);
  // spin: wind back, fast turns, slow to the drawn slice
  const a = landAngle(fate), turns = 5;
  const end = deg(-(a) - 360 * turns);
  await tween(wheel, { rotation: deg(12) }, 260, E.out);
  T('wheelSpin', fate);
  await hold('wheel-spinning');
  const o = { r: wheel.rotation };
  let lastSeg = 0;
  await tween(o, { r: end }, 4200, t => 1 - Math.pow(1 - t, 3.4), () => {
    wheel.rotation = o.r; const seg = Math.floor(-o.r / deg(30));
    if (seg !== lastSeg) { lastSeg = seg; audio.cue('wheelTick'); ptr.rotation = 0.12; tween(ptr, { rotation: 0 }, 120, E.out); }
  });
  wheel.rotation = end;
  T('wheelLand', fate);
  // the result: the slice flares, its name stamps in
  const key = { sunDuel: 't-sunduel', seaDuel: 't-seaduel', max: 't-maxwin', heSurvives: 't-survives' }[fate];
  const col = fate === 'seaDuel' ? [0xb8e0e0, 0x2f4a44, 0xffffff] : fate === 'heSurvives' ? [0xffffff, 0xd9a441, 0x7fa7a0] : [0xffe2a0, 0xf28c28, 0xffffff];
  burst(c, cx, cy - R * 0.6, { n: 60, speed: u * 0.8, life: 1300, size: Math.max(0.18, u / 2200), tint: col, grav: u * 0.4 });
  const w = spr(key); fitBox(w, W * 0.86, u * 0.1); const sc = w.scale.x; w.position.set(cx, cy + R + u * 0.09); w.scale.set(sc * 1.7); w.alpha = 0; c.addChild(w);
  tween(w, { alpha: 1 }, 160); await tween(w.scale, { x: sc, y: sc }, 380, E.back);
  await hold('wheel-landed');
  await waitTap(L.veil, Math.min(autoCard(), 1800)); cardGo();
  await tween(c, { alpha: 0 }, 300); c.destroy({ children: true });
}
