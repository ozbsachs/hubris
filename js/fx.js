// HUBRIS effects: the painted wild looks (fire, water, sun multiplier), the particles, the Icarus flight (Rigby rig
// `flight`: takeoff, fly, burn, drag, survive) and the mascot reactions (gasp, flinch, cheer).
// Art: Recraft paintings cut by tools/cut-fx.py into assets/fx/. Rigs: Rigby2D, played on Rigby's own PixiJS runtime.
// game.js hands in its scene and helpers through initFx(); nothing here touches the round flow or the HUD.
let C = null;                    // context from game.js
const flames = new Set();        // flickering flame overlays on burning cells
const discs = new Set();         // turning sun discs
const FILES = ['fire.jpg', 'water.jpg', 'sundisc.png', 'flame.png', 'burst.png', 'ember.png', 'crest.png', 'splash.png', 'feather.png', 'spray.png'];
const rnd = (a, b) => a + Math.random() * (b - a);

export async function initFx(ctx) {
  C = ctx;
  const { PIXI, tex } = C;
  await Promise.all(FILES.map(async f => { tex['fx-' + f.split('.')[0]] = await PIXI.Assets.load('assets/fx/' + f); }));
  try { C.rigData.flight = await C.loadRigby('assets/rigs/flight/flight.json', 'assets/rigs/flight/flight.atlas'); }
  catch (e) { C.rigData.flight = null; C.T('fallback', { from: 'rig flight', to: 'still', why: String(e && e.message || e) }); }
  // a soft dark pool behind the multiplier digits (light and shade only, not art)
  tex.shade = canvasTex(PIXI, 128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, 'rgba(8,4,2,.92)'); r.addColorStop(.6, 'rgba(8,4,2,.7)'); r.addColorStop(1, 'rgba(8,4,2,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); });
  C.app.ticker.add(tick);
  prewarm();
}
// draw every effect once off screen at load, so the first flight never stalls on texture upload, shader compile or rig setup
function prewarm() {
  const { PIXI, app, tex } = C, box = new PIXI.Container();
  for (const f of FILES) { const s = new PIXI.Sprite(tex['fx-' + f.split('.')[0]]); s.width = s.height = 8; s.blendMode = 'add'; box.addChild(s); }
  box.addChild(new PIXI.TilingSprite({ texture: tex['fx-water'], width: 8, height: 8 }));
  box.addChild(new PIXI.Graphics().rect(0, 0, 8, 8).fill({ color: 0, alpha: 0.5 }));
  let sk = null;
  if (C.rigData.flight) try { sk = new C.RigbySkeleton(C.rigData.flight, { animation: 'burn', loop: false, autoUpdate: false }); sk.update(0.3); sk.scale.set(0.02); box.addChild(sk); } catch (e) {}
  const rt = PIXI.RenderTexture.create({ width: 16, height: 16 });
  try { app.renderer.render({ container: box, target: rt }); } catch (e) { C.T('prewarmErr', String(e.message || e)); }
  if (sk) { sk.removeFromParent(); flyerPool.push(sk); }   // never destroyed: a destroyed mesh rig takes its shared shader with it
  box.destroy({ children: true }); rt.destroy(true);
}
const flyerPool = [];
function canvasTex(PIXI, w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); return PIXI.Texture.from(c); }

let clock = 0;
function tick(t) {
  clock += t.deltaMS;
  for (const f of flames) { if (f.destroyed || !f.parent) { flames.delete(f); continue; } const k = f._ph + clock / 140; f.scale.y = f._sy * (1 + 0.1 * Math.sin(k) + 0.05 * Math.sin(k * 2.7)); f.scale.x = f._sx * (1 + 0.04 * Math.sin(k * 1.9)); f.alpha = 0.55 + 0.15 * Math.sin(k * 1.3); }
  for (const d of discs) { if (d.destroyed || !d.parent) { discs.delete(d); continue; } d.rotation += t.deltaMS * 0.00035; }
}

// ---------- the wild looks on a cell ----------
function tile(key) { const s = new C.PIXI.Sprite(C.tex[key]); s.anchor.set(0.5); s.width = s.height = C.TILE; return s; }
function flameOn(layer, size) {
  const f = new C.PIXI.Sprite(C.tex['fx-flame']); f.anchor.set(0.5, 1); f.blendMode = 'add';
  const k = size / f.texture.height; f._sx = k * 1.15; f._sy = k; f.scale.set(f._sx, f._sy); f.y = C.TILE * 0.46; f._ph = Math.random() * 6.3;
  layer.addChild(f); flames.add(f); return f;
}
// carved digits with a dark cut edge all round, so a gold number reads on gold at 50 px
function carved(str, h) {
  const c = new C.PIXI.Container(), o = Math.max(2, h * 0.075);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, s = C.numberSprite(str, h); s.position.set(Math.cos(a) * o, Math.sin(a) * o); s.children.forEach(g => { g.tint = 0x120703; }); c.addChild(s); }
  const top = C.numberSprite(str, h); c.addChild(top); c._w = top._w + o * 2; return c;
}
export function multBadge(mult, maxW) {
  const c = new C.PIXI.Container(), H0 = 60;
  const xs = carved('x', H0 * 0.62), ds = carved(String(mult), H0);
  const xw = xs.children[8]._w, dw = ds.children[8]._w, gap = H0 * 0.02, W = xw + gap + dw;
  xs.position.set(-W / 2 + xw / 2, H0 * 0.38 - H0 / 2); ds.position.set(-W / 2 + xw + gap + dw / 2, -H0 / 2);
  const sh = new C.PIXI.Sprite(C.tex.shade); sh.anchor.set(0.5); sh.width = W * 1.25; sh.height = H0 * 1.55; c.addChild(sh);
  c.addChild(xs, ds); xs.x -= W * 0.05; ds.x -= W * 0.05;   // the carved digits carry right-side bearing
  const k = Math.min(C.TILE * 0.78 / H0, maxW / (W + H0 * 0.1)); c.scale.set(k);
  return c;
}
// fire and water replace the tile; the sun (multiplier) sits on burning ground with the ladder value
export function dressWild(cell, kind, mult) {
  const L = cell.wildLayer;
  if (kind === 'fire' || kind === 'water') {
    L.removeChildren(); const s = tile(kind === 'fire' ? 'fx-fire' : 'fx-water'); L.addChild(s);
    if (kind === 'fire') flameOn(L, C.TILE * 0.62);
    return s;
  }
  if (kind === 'sun') {
    if (!cell.wild) { const g = tile('fx-fire'); g.tint = 0x8a4524; L.addChild(g); }   // burnt ground, darker than a fire wild so the sun stands out
    const d = new C.PIXI.Sprite(C.tex['fx-sundisc']); d.anchor.set(0.5); d.width = d.height = C.TILE * 1.24; L.addChild(d); discs.add(d);
    const n = multBadge(mult, C.TILE * 0.96); L.addChild(n);
    return d;
  }
}

// ---------- particles (painted sprites from the fx sheet) ----------
export function particles(x, y, kind, n, spread, layer) {
  const P = C.PIXI, to = layer || C.S.fxTop;
  for (let i = 0; i < n; i++) {
    let key, s, dx, dy, ms, add = false, rot = 0;
    if (kind === 'fire' || kind === 'ember') {
      const tongue = kind === 'fire' && i % 3 === 0;
      key = tongue ? 'fx-flame' : 'fx-ember'; add = true; s = tongue ? rnd(0.12, 0.22) : rnd(0.18, 0.42);
      dx = rnd(-30, 30); dy = tongue ? rnd(-50, -25) : rnd(-110, -50); ms = rnd(420, 720);
    } else if (kind === 'foam') {
      key = i % 2 ? 'fx-spray' : 'fx-splash'; s = rnd(0.12, 0.3); dx = rnd(-30, 30); dy = rnd(-60, -25); ms = rnd(380, 620);
    } else if (kind === 'feather') {
      key = 'fx-feather'; s = rnd(0.16, 0.26); dx = rnd(-60, 60); dy = rnd(40, 110); ms = rnd(700, 1000); rot = rnd(-2.5, 2.5);
    } else continue;
    const p = new P.Sprite(C.tex[key]); p.anchor.set(0.5); if (add) p.blendMode = 'add';
    p.x = x + rnd(-0.5, 0.5) * spread; p.y = y + rnd(-0.3, 0.3) * spread; p.scale.set(s); p.rotation = rnd(-0.4, 0.4); to.addChild(p);
    C.tween(p, { x: p.x + dx, y: p.y + dy, alpha: 0, rotation: p.rotation + rot }, ms, C.E.out).then(() => p.destroy());
    if (kind !== 'feather') C.tween(p.scale, { x: s * 0.5, y: s * 0.5 }, ms, C.E.in);
  }
}
export function burst(x, y, size, layer, key = 'fx-burst', ms = 380) {
  const b = new C.PIXI.Sprite(C.tex[key]); b.anchor.set(0.5); b.blendMode = key === 'fx-burst' ? 'add' : 'normal'; b.position.set(x, y);
  const k = size / Math.max(b.texture.width, b.texture.height); b.scale.set(k * 0.3); (layer || C.S.fxTop).addChild(b);
  C.tween(b.scale, { x: k, y: k }, ms, C.E.out); return C.tween(b, { alpha: 0 }, ms, C.E.in).then(() => b.destroy());
}
function glowAt(x, y, size, tint, layer) {
  const g = new C.PIXI.Sprite(C.tex.glow); g.anchor.set(0.5); g.blendMode = 'add'; g.tint = tint; g.position.set(x, y); g.width = g.height = size; g.alpha = 0;
  (layer || C.S.fxTop).addChild(g); return g;
}

// ---------- mascot reactions (only after their event; his feet stay on the spot: the clips never move his root) ----------
export function mascotReact(name) {
  const m = C.S.mascot; if (!m || !m.animationNames.includes(name)) return;
  try { m.play(name, false, 0.12); m.queue('idle', true, 0.3); C.T('mascot', name); } catch (e) { C.T('fallback', { from: 'mascot ' + name, to: 'idle', why: String(e.message || e) }); }
}

// ---------- the Icarus flight ----------
// sun and sea faces in well units (painted into the frame above and below the well)
export function faces() {
  const M = C.META(), FR = C.FR(), k = FR.k;
  return { sun: { x: (M.sunAt[0] + M.sun[0] / 2 - M.frameWell[0]) * k, y: (M.sun[1] * 0.45 - M.frameWell[1]) * k },
    sea: { x: (M.seaAt[0] + M.sea[0] / 2 - M.frameWell[0]) * k, y: 600 + (M.seaAt[1] + M.sea[1] * 0.36 - M.frameWell[3]) * k } };
}
// the full-body flight figure for other modules (the bonus stage's Last Flight climb): box with clip(name, loop), face(dir), figSk, done()
export function flyer() { return makeFlyer(null); }
function makeFlyer(c) {
  const { PIXI, S, TILE } = C, box = new PIXI.Container();
  let sk = null;
  if (C.rigData.flight) {
    try {
      // full-body figure: sized so his body is about one cell wide at scale 1, centred on the box so the game can turn him about his middle
      sk = flyerPool.pop() || new C.RigbySkeleton(C.rigData.flight, { animation: 'takeoff', loop: false });
      sk.autoUpdate = false; sk.timeScale = 1; sk.rotation = 0; sk.alpha = 1; sk.tint = 0xffffff; sk.play('takeoff', false, 0); sk.update(0); sk.autoUpdate = true;
      const b = { x: -410, y: -848, width: 820, height: 811 }, k = TILE * 1.05 / b.width;   // the figure's setup bounds (rigby pose; Pixi y down)
      sk.scale.set(k);
      sk.position.set(-(b.x + b.width / 2) * k, -(b.y + b.height / 2) * k); box.addChild(sk); box._figCx = (b.x + b.width / 2) * k; box._figK = k;
    }
    catch (e) { sk = null; C.T('fallback', { from: 'rig flight', to: 'still', why: String(e.message || e) }); }
  }
  if (!sk) { const s = new PIXI.Sprite(C.tex['still-w-wild']); s.anchor.set(0.5); s.width = s.height = TILE; box.addChild(s); }
  box.figSk = sk; S.fxTop.addChild(box); window.__hubrisFlyer = box;   // tests read where he is
  box.face = dir => { if (sk) { sk.scale.x = box._figK * dir; sk.x = -box._figCx * dir; } };   // mirror about his centre
  // the rig keeps step with turbo, skip and the slow-mo
  box.figSlow = 1; box.figTick = () => { if (sk && !sk.destroyed) sk.timeScale = box.figSlow / C.pace(); };
  C.app.ticker.add(box.figTick);
  box.clip = (name, loop = false, mix = 0.06) => { if (sk) try { sk.play(name, loop, mix); } catch (e) {} };
  box.done = () => { C.app.ticker.remove(box.figTick); if (sk) { sk.autoUpdate = false; sk.removeFromParent(); flyerPool.push(sk); } box.destroy({ children: true }); };
  return box;
}
// a curved path from a to b (quadratic, the control point bent sideways) driven by one tween
function arc(obj, a, b, bend, ms, ease) {
  const cx = (a.x + b.x) / 2 + bend, cy = (a.y + b.y) / 2, o = { t: 0 };
  return C.tween(o, { t: 1 }, ms, ease, e => { const u = 1 - e; obj.x = u * u * a.x + 2 * u * e * cx + e * e * b.x; obj.y = u * u * a.y + 2 * u * e * cy + e * e * b.y; });
}
function trail(obj, kind, every, until) {   // sparks or drops left behind while he moves
  let last = 0; const fn = t => { last += t.deltaMS; if (last > every / Math.max(0.2, 1 / C.pace())) { last = 0; particles(obj.x, obj.y + 10, kind, 1, 16); } };
  C.app.ticker.add(fn); return until.finally(() => C.app.ticker.remove(fn));
}

export async function flight(f, all) {
  const { S, CELL, TILE, H, E, tween, wait } = C;
  const c = S.cells[f.reel][f.row], [x, y] = C.cellXY(f.reel, f.row), F = faces();
  const involved = [[f.reel, f.row]];
  if (f.fire) involved.push(...f.fire);
  if (f.flood != null) for (let h = 0; h < H; h++) involved.push([f.flood, h]);
  C.T('flightStart', f.outcome);
  await C.dimAll(0.42, involved);
  // he takes off from his cell: the cell is left as bare ground, the flight rig takes his place
  if (c.rig) { C.giveRig(c.rig); c.rig = null; }
  c.still.visible = false; c.ground.visible = true;
  const ic = makeFlyer(c); ic.position.set(x, y); ic.alpha = 0; ic.scale.set(0.8);
  ic.face(f.outcome === 'sea' || x <= F.sun.x + 40 ? 1 : -1);   // he faces the sun (the art faces up and right)
  tween(ic, { alpha: 1 }, 110);
  const base = 1, up = { x, y: y - 26 };
  const ring = glowAt(x, y, CELL * 1.6, 0xffd682, S.fx); tween(ring, { alpha: 0.85 }, 140).then(() => tween(ring, { alpha: 0 }, 420).then(() => ring.destroy()));
  ic.clip('takeoff', false, 0);
  mascotReact('gasp');                                    // after the event: he has left his cell
  await Promise.all([tween(ic, { y: up.y }, 240, E.out), tween(ic.scale, { x: 1.4, y: 1.4 }, 240, E.out)]);
  await C.hold('flight-takeoff');
  ic.clip('fly', true, 0.05);
  const wordY = Math.max(70, Math.min(530, y < 300 ? y + 170 : y - 170));
  if (f.outcome === 'sun') await sunFlight(f, c, ic, x, y, up, F, wordY);
  else if (f.outcome === 'sea') await seaFlight(f, c, ic, x, y, up, F, wordY);
  else await surviveFlight(f, c, ic, x, y, up, F, wordY);
  C.T('flightResult', f.outcome);
  await C.hold('flight-' + f.outcome);
  if (!all) await C.undimAll();
}

async function sunFlight(f, c, ic, x, y, up, F, wordY) {
  const { E, tween, wait, CELL } = C;
  const top = { x: F.sun.x + (x - F.sun.x) * 0.35, y: 40 };   // just under the sun, inside the well's top row
  const sg = glowAt(F.sun.x, F.sun.y, 420, 0xffb050); tween(sg, { alpha: 0.75 }, 300);
  await trail(ic, 'ember', 60, Promise.all([arc(ic, up, top, (x < 300 ? -1 : 1) * 60, 360, E.inOut), tween(ic.scale, { x: 2.1, y: 2.1 }, 360, E.out)]));
  // the sun takes him: the wing catches, wax runs
  ic.clip('burn', false, 0.04); C.T('sunTakes');
  const word = C.showWord('t-sun', 410, 0.45);   // low on the board: he is up at the sun
  particles(ic.x, ic.y, 'fire', 8, 40);
  await C.hold('flight-sun-air');
  const dir = Math.sign(ic.children[0].scale.x) || 1;
  tween(ic, { rotation: 0.35 * dir }, 200, E.out);                // recoil, head back
  await wait(230);
  // he falls back into his cell, tumbling head first, feathers left in the air
  particles(ic.x, ic.y, 'feather', 3, 30);
  await trail(ic, 'ember', 50, Promise.all([arc(ic, { x: ic.x, y: ic.y }, { x, y }, (x < 300 ? 1 : -1) * 40, 300, E.in), tween(ic.scale, { x: 1.0, y: 1.0 }, 300, E.in), tween(ic, { rotation: -2.4 * dir }, 300, E.in)]));
  tween(sg, { alpha: 0 }, 300).then(() => sg.destroy());
  ic.done();
  mascotReact('flinch');                                  // after the event: fire hits the board
  await sunLand(f, c);
  word.out();
}

async function seaFlight(f, c, ic, x, y, up, F, wordY) {
  const { E, tween, wait, CELL } = C;
  const sg = glowAt(F.sea.x, F.sea.y - 20, 420, 0x4fa3b8); tween(sg, { alpha: 0.7 }, 260);
  await Promise.all([tween(ic, { y: up.y - 34 }, 170, E.out), tween(ic.scale, { x: 1.7, y: 1.7 }, 170, E.out)]);          // he tries to climb...
  ic.clip('drag', false, 0.04); C.T('seaTakes');
  const word = C.showWord('t-sea', 190, 0.45);   // high on the board: he is going down
  await C.hold('flight-sea-air');
  // ...and the sea pulls him down his reel into the water
  const bottom = { x, y: 640 };
  await trail(ic, 'foam', 70, Promise.all([tween(ic, { y: bottom.y }, 400, E.in), tween(ic.scale, { x: 1.3, y: 1.3 }, 400, E.in), tween(ic, { rotation: 0.3 }, 400, E.in)]));
  ic.done();
  burst(x, 588, CELL * 1.5, C.S.fx, 'fx-splash', 420); particles(x, 590, 'foam', 10, 60);
  tween(sg, { alpha: 0 }, 300).then(() => sg.destroy());
  await flood(f);
  word.out();
}

async function surviveFlight(f, c, ic, x, y, up, F, wordY) {
  const { E, tween, wait, CELL, S } = C;
  const top = { x: F.sun.x + (x - F.sun.x) * 0.35, y: 60 };
  const sg = glowAt(F.sun.x, F.sun.y, 440, 0xffb050), wg = glowAt(F.sea.x, F.sea.y - 20, 440, 0x4fa3b8);
  tween(sg, { alpha: 0.75 }, 300);
  await trail(ic, 'ember', 60, Promise.all([arc(ic, up, top, (x < 300 ? -1 : 1) * 60, 360, E.inOut), tween(ic.scale, { x: 2.1, y: 2.1 }, 360, E.out)]));
  ic.clip('burn', false, 0.04); particles(ic.x, ic.y, 'fire', 6, 40);
  await wait(110);
  // SLOW-MO: the world nearly stops, the sea rises to meet the sun, both faces glare
  ic.figSlow = 0.25; C.T('slowmo');
  const veil = new C.PIXI.Graphics().rect(0, 0, 600, 600).fill({ color: 0x050403, alpha: 1 }); veil.alpha = 0; S.fxTop.addChildAt(veil, 0);
  tween(veil, { alpha: 0.5 }, 220); tween(wg, { alpha: 0.8 }, 260);
  tween(ic.scale, { x: 2.4, y: 2.4 }, 700, E.inOut);
  // the sea reaches up for him from below while the sun burns him from above
  const reach = new C.PIXI.Sprite(C.tex['fx-crest']); reach.anchor.set(0.5, 0.3); reach.x = 300; reach.y = 700; reach.scale.set(660 / reach.texture.width); S.fxTop.addChild(reach);
  const rm = new C.PIXI.Graphics().rect(0, 0, 600, 600).fill(0xffffff); S.fxTop.addChild(rm); reach.mask = rm;
  tween(reach, { y: 520 }, 700, E.out);
  await C.hold('flight-survive-slow');
  await wait(640);
  // he breaks free: flame out, wings wide, a flash of gold and teal
  ic.figSlow = 1; ic.clip('survive', false, 0.05); C.T('survives');
  mascotReact('cheer');                                   // after the event: he survived
  const flash = glowAt(ic.x, ic.y, 900, 0xfff0c8); flash.alpha = 1; tween(flash, { alpha: 0 }, 520).then(() => flash.destroy());
  particles(ic.x, ic.y, 'ember', 10, 60); particles(ic.x, ic.y + 20, 'foam', 8, 60);
  const word = C.showWord('t-survives', 300, 0.9);
  tween(veil, { alpha: 0 }, 400).then(() => veil.destroy()); tween(reach, { y: 720, alpha: 0 }, 420, E.in).then(() => { reach.destroy(); rm.destroy(); });
  await Promise.all([tween(ic, { y: ic.y - 70 }, 520, E.out), wait(420)]);
  await tween(ic, { alpha: 0, y: ic.y - 140 }, 260, E.in); ic.done();
  tween(sg, { alpha: 0 }, 300).then(() => sg.destroy()); tween(wg, { alpha: 0 }, 300).then(() => wg.destroy());
  // both land at once: the wave climbs his reel while his cell burns into the multiplier
  await Promise.all([f.flood != null ? flood(f) : null, wait(90).then(() => sunLand(f, c))]);
  await word.out();
}

// SUN lands: his cell burns into the multiplier wild, fire runs to the 4 side cells
async function sunLand(f, c) {
  const { E, tween, wait, CELL, TILE, S } = C, [x, y] = C.cellXY(f.reel, f.row);
  const d = c.setWild('sun', f.mult || 2); c.root.tint = 0xffffff; C.T('sunLand', f.mult || 2);
  c.wildLayer.scale.set(0.2); tween(c.wildLayer.scale, { x: 1, y: 1 }, 300, E.back);
  burst(x, y, CELL * 2.1); particles(x, y, 'fire', 12, 50);
  await wait(110);
  await Promise.all((f.fire || []).map(async ([r, h]) => {
    const cc = S.cells[r][h], [fx, fy] = C.cellXY(r, h);
    if (cc.wild === 'sun') return;
    // a tongue of flame runs from his cell into the neighbour
    const t = new C.PIXI.Sprite(C.tex['fx-flame']); t.anchor.set(0.5, 0.9); t.blendMode = 'add'; t.position.set(x, y);
    t.rotation = Math.atan2(fy - y, fx - x) + Math.PI / 2; const k = CELL * 0.9 / t.texture.height; t.scale.set(k * 0.3, k * 0.2); S.fxTop.addChild(t);
    await Promise.all([tween(t, { x: fx, y: fy }, 160, E.in), tween(t.scale, { x: k, y: k }, 160, E.out)]);
    tween(t, { alpha: 0 }, 160).then(() => t.destroy());
    burst(fx, fy, CELL * 1.3, null, 'fx-burst', 300); particles(fx, fy, 'fire', 6, 60);
    const s = cc.setWild('fire'); cc.root.tint = 0xffffff; cc.wildLayer.alpha = 0; cc.wildLayer.scale.set(0.6);
    await Promise.all([tween(cc.wildLayer, { alpha: 1 }, 180), tween(cc.wildLayer.scale, { x: 1, y: 1 }, 240, E.back)]);
  }));
}

// SEA lands: a wave climbs his reel from the sea and floods it wild; the flood's stack flips the next reel (engine rule)
export async function flood(f) {
  const { E, tween, wait, CELL, H, S, PIXI } = C, r = f.flood, x0 = r * CELL;
  const col = new PIXI.Container(); S.fx.addChild(col); C.T('flood', r);
  const body = new PIXI.TilingSprite({ texture: C.tex['fx-water'], width: CELL, height: 1 }); body.tileScale.set(CELL / C.tex['fx-water'].width); body.x = x0; body.y = 600; body.alpha = 0.95; col.addChild(body);
  const crest = new PIXI.Sprite(C.tex['fx-crest']); crest.anchor.set(0.5, 0.78); const ck = CELL * 1.7 / crest.texture.width; crest.scale.set(ck); crest.x = x0 + CELL / 2; crest.y = 600; col.addChild(crest);
  const o = { p: 0 }; let flooded = H;
  await tween(o, { p: 1 }, 460, E.inOut, e => {
    const hgt = 640 * e; body.y = 600 - hgt; body.height = Math.max(1, hgt); body.tilePosition.y = -hgt * 0.4; crest.y = 600 - hgt; crest.scale.y = ck * (1 + 0.15 * Math.sin(e * 9));
    const lvl = Math.floor((600 - hgt + 40) / CELL);
    while (flooded > lvl && flooded > 0) { flooded--; const cc = S.cells[r][flooded]; if (cc.wild !== 'sun') { cc.setWild('water'); cc.root.tint = 0xffffff; } particles(x0 + CELL / 2, flooded * CELL + 20, 'foam', 4, 70); }
  });
  for (let h = 0; h < H; h++) { const cc = S.cells[r][h]; if (!cc.wild) { cc.setWild('water'); cc.root.tint = 0xffffff; } }
  burst(x0 + CELL / 2, 10, CELL * 1.4, null, 'fx-splash', 380);
  tween(col, { alpha: 0 }, 220).then(() => col.destroy({ children: true }));
  if (f.stack && f.stack.rows && f.stack.rows.length) {
    await Promise.all(f.stack.rows.map(async (h, i) => {
      const cc = S.cells[f.stack.reel][h]; if (cc.wild) return;
      await wait(i * 30); await tween(cc.root.scale, { x: 0 }, 110, E.in); cc.setSymbol(f.stack.symbol, true); cc.root.tint = 0xffffff; await tween(cc.root.scale, { x: 1 }, 130, E.out);
    }));
  }
}
