// HUBRIS tumble: Wax Flight around the board. The intro card (painting, name, spins won, the rule, UP TO 15,000x, Icarus, TAP TO
// START), the SPINS LEFT plaque where BONUS BUY sits, TOTAL WIN over the win amount, the Wax Flight sky with drifting feathers and
// wax drops, and the outro card with the total counting up through the win tiers. The board itself (scars, tumbles, flights)
// is game.js. Everything comes from the book; nothing here decides an outcome.
import { centerOn, spr, fitW, fitH, fitBox, cover, plaque, amount, burst, screenLayer, waitTap, cardGo, autoCard, fitAward } from './fxkit.js';
import { tierOf, TIERS, metals, countPlan, flare } from './wintier.js';
import { upTo } from './plate.js';
import { audio } from './audio.js';

let X;
const B = { active: false, left: -1, plaque: null, solar: false };
export const bonusState = B;

export function initBonus(ctx) {
  X = ctx;
  const { PIXI, S, app } = X;
  S.bonusBg = new PIXI.Sprite(X.tex['bg-wax']); S.bonusBg.alpha = 0; S.bonusBg.visible = false; app.stage.addChildAt(S.bonusBg, 1);
  S.ambient = new PIXI.Container(); app.stage.addChildAt(S.ambient, 2);
  S.crown = spr('fx-sundisc'); S.crown.visible = false; S.ambient.addChild(S.crown);
  app.ticker.add(ambientTick);
  X.onLayout.push(layoutBonus);
}

// ---------- Sun Flight: its own sky (bonus/bg-sun*), carved SUN FLIGHT lettering, the head start named from rules.json ----------
// Wax Flight is sepia under an orange sun; Sun Flight is white-hot noon: bleached gold sky, pale turquoise sea, gold-white frame.
const SUN_ART = { 'bg-sun-full': 'assets/bonus/bg-sun-full.jpg', 'bg-sun': 'assets/bonus/bg-sun.jpg' };
let sunLoad = null, sunRules = null;
function loadSunArt() {
  if (sunLoad) return sunLoad;
  const { PIXI, tex } = X;
  const one = (k, url) => PIXI.Assets.load(url).then(t => {
    if (k === 'bg-sun') {   // the play sky is drawn small once (as bg-wax is): no canvas weave behind the reels
      const sc = Math.min(1, 440 / Math.max(t.width, t.height));
      tex[k] = X.canvasTex(Math.round(t.width * sc), Math.round(t.height * sc), (g, w, h) => { g.imageSmoothingQuality = 'high'; g.drawImage(t.source.resource, 0, 0, w, h); });
    } else tex[k] = t;
  });
  const title = (X.PHONE ? 'assets/ui/t-sunflight@0.5x.webp' : 'assets/ui/t-sunflight.webp');
  sunLoad = Promise.all([...Object.entries(SUN_ART).map(([k, u]) => one(k, u)), one('t-sunflight', title),
    fetch('assets/rules.json').then(r => r.json()).then(d => { sunRules = d.superFlight || null; }).catch(() => {})])
    .catch(e => { sunLoad = null; X.T('fallback', { from: 'sun flight art', to: 'wax flight art', why: String(e && e.message || e) }); });
  return sunLoad;
}
const sunReady = () => !!(X.tex['bg-sun-full'] && X.tex['bg-sun'] && X.tex['t-sunflight']);
function sunRule() {
  const d = sunRules;
  return d ? `A HEAD START: ${d.startScars} FIRE SCARS ALREADY ON THE BOARD, AND EVERY SUN LANDS AT x${d.minSun} OR HIGHER.` : 'A HEAD START: FIRE SCARS ALREADY ON THE BOARD, AND HIGHER SUNS.';
}

function layoutBonus() {
  const { S, app } = X, W = app.screen.width, H = app.screen.height;
  if (S.bonusBg.texture) { const k = Math.max(W / S.bonusBg.texture.width, H / S.bonusBg.texture.height); S.bonusBg.scale.set(k); S.bonusBg.x = (W - S.bonusBg.texture.width * k) / 2; S.bonusBg.y = (H - S.bonusBg.texture.height * k) / 2; }
  const sun = X.RECTS.sun;
  S.crown.position.set(sun.x + sun.w / 2, sun.y + sun.h * 0.78);
  S.crown.width = S.crown.height = sun.w * 2.30;
  if (B.plaque) placePlaque();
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
  S.btn.buy.visible = !X.G.noBuy; S.btn.buy.eventMode = X.G.noBuy ? 'none' : 'static';   // the jurisdiction may hide the buy
  S.words.win.texture = X.tex['w-win'];
  if (B.plaque) { B.plaque.destroy({ children: true }); B.plaque = null; }
  delete X.RECTS.spinsLeft;
  X.relayout();
}
// the stone is built once per size; a new count only rewrites the digits and the word (it was rebuilt twice every free spin)
function placePlaque() {
  const b = X.S.buySpot, w = b.w, h = b.h;   // the spot BONUS BUY sits in (wider than the square slab)
  const p = B.plaque;
  // On a phone the remaining count takes the entire old key, without a
  // downscaled desktop banner around it. Keep the label at the digit baseline.
  if (w < 100) {
    if (!p._small || p._w !== w || p._h !== h) {
      p.removeChildren().forEach(k => k.destroy({ children: true }));
      p._P = null; p._n = null; p._w = w; p._h = h; p._k = 1;
      const word = p._small = new X.PIXI.Sprite(X.wordTex('LEFT', 72));
      word.anchor.set(0.5); fitBox(word, w * 0.90, Math.min(16, h * 0.28)); p.addChild(word);
    }
    p.scale.set(1); p.position.set(b.x, b.y);
    if (B.left >= 0) {
      const n = amount(B.left, w * 0.88, Math.min(34, h * 0.48), false, p._n);
      if (!p._n) { p.addChild(n); p._n = n; }
      const nh = n._h * n.scale.y, wh = p._small.height;
      n.position.set(0, -(nh + wh + 3) / 2); p._small.y = (nh + 3) / 2;
    }
    X.RECTS.spinsLeft = { x: b.x - w / 2, y: b.y - h / 2, w, h };
    return;
  }
  // laptop and wide screens (81-fresh-review #5: the count in the small banner was about 12 px tall, the smallest label on
  // screen): the count takes the BUY key's whole footprint (b.tall, the key is hidden in the bonus), a large carved number over
  // SPINS LEFT with no banner round it, as on the phone, so it reads at the size of BALANCE and TOTAL WIN
  const th = Math.max(h, b.tall || 0);
  if (!p._stack || p._w !== w || p._h !== th) {
    p.removeChildren().forEach(k => k.destroy({ children: true }));
    p._P = null; p._small = null; p._n = null; p._word = null; p._w = w; p._h = th; p._k = 1; p._stack = true;
  }
  p.scale.set(1); p.position.set(b.x, b.y);
  if (B.left >= 0) {
    const key = B.left === 1 ? 't-spinleft' : 't-spinsleft';
    let word = p._word; if (!word) { word = p._word = spr(key, 0.5, 0.5); p.addChild(word); } else word.texture = X.tex[key];
    fitBox(word, w * 0.94, th * 0.26);
    const n = amount(B.left, w * 0.9, th * 0.66, false, p._n); if (!p._n) { p._n = n; p.addChild(n); }
    const nh = n._h * n.scale.y, gap = th * 0.02, tot = nh + gap + word.height, y0 = -tot / 2;
    n.position.set(0, y0); word.position.set(0, y0 + nh + gap + word.height / 2);
  }
  X.RECTS.spinsLeft = { x: b.x - w / 2, y: b.y - th / 2, w, h: th };
}
export function setLeft(n) {
  B.left = n; X.T('spinsLeft', n);
  if (B.plaque) { placePlaque(); const pl = B.plaque; X.tween(pl.scale, { x: pl.scale.x * 1.08, y: pl.scale.y * 1.08 }, 90).then(() => { if (B.plaque === pl && !pl.destroyed) pl.scale.set(pl._k); }); }
}

// ---------- the Wax Flight sky ----------
function bgTo(on) {
  const { S, tween } = X;
  if (on) {
    const sun = B.solar && sunReady();
    S.bonusBg.texture = X.tex[sun ? 'bg-sun' : 'bg-wax']; S.bonusBg.visible = true;
    // hue field per mode: base blue-grey (untinted), Wax sepia, Sun Flight white-gold (the noon painting, toned down a little so the HUD reads)
    S.bonusBg.tint = sun ? 0xe6dcc4 : B.solar ? 0xff6b45 : 0xffe7bf;
    S.crown.visible = B.solar; S.frame.tint = sun ? 0xfff4d6 : B.solar ? 0xff9359 : 0xffdfb7;
    S.wellBg.tint = sun ? 0xfff0c8 : B.solar ? 0xff9055 : 0xffd8b0;
    layoutBonus(); return tween(S.bonusBg, { alpha: 1 }, 500);
  }
  S.crown.visible = false; S.frame.tint = S.wellBg.tint = 0xffffff;
  return tween(S.bonusBg, { alpha: 0 }, 500).then(() => { S.bonusBg.visible = false; });
}
const amb = { on: false, t: 0, next: 0, items: [] };
function ambientTick(t) {
  const dt = t.deltaMS; if (!amb.on && !amb.items.length) return;
  const W = X.app.screen.width, H = X.app.screen.height, u = Math.min(W, H);
  amb.t += dt;
  if (X.S.crown.visible) X.S.crown.rotation += dt * 0.00010;
  if (amb.on && amb.t >= amb.next && amb.items.length < (X.PHONE ? 8 : X.G.loaded ? 12 : 20)) {
    amb.t = 0; amb.next = 260 + Math.random() * 300;
    const f = !B.solar && Math.random() < 0.6 ? spr('feather') : spr('spark'); f.x = Math.random() * W; f.y = B.solar ? H + 2 : -40; f.alpha = 0.70;
    if (f.texture === X.tex.spark) { f.blendMode = 'add'; f.tint = B.solar ? 0xffd27a : 0xf28c28; f.scale.set(u / 1400); } else f.scale.set(u / 1500 * (0.6 + Math.random() * 0.6));
    amb.items.push({ s: f, vx: (Math.random() - .5) * 20, vy: u * (0.05 + Math.random() * 0.06) * (B.solar ? -2 : 1), sw: Math.random() * 6 }); X.S.ambient.addChild(f);
  }
  // the drift stays in the scene (79-fresh-review-v9 #13): it already draws under the HUD, and it fades out before it reaches any
  // UI piece (buttons, plate, BALANCE / WIN / BET), so nothing drifts across them
  if ((amb.ui = (amb.ui || 0) - dt) <= 0) { amb.ui = 400; amb.rects = uiRects(u * 0.035); }
  for (let i = amb.items.length - 1; i >= 0; i--) {
    const it = amb.items[i], s = it.s; it.sw += dt * 0.002; s.x += (it.vx + Math.sin(it.sw) * 18) * dt / 1000; s.y += it.vy * dt / 1000; s.rotation = Math.sin(it.sw) * 0.5;
    const near = amb.rects.some(r => s.x > r.x && s.x < r.x2 && s.y > r.y && s.y < r.y2);
    it.a = Math.max(0, Math.min(1, (it.a ?? 1) + (near ? -dt / 160 : dt / 500)));
    if (!amb.on) it.fade = (it.fade ?? 1) - dt / 600;
    s.alpha = 0.70 * it.a * Math.max(0, it.fade ?? 1);
    if (s.y > H + 60 || s.y < -60 || s.x < -60 || s.alpha <= 0) { s.destroy(); amb.items[i] = amb.items[amb.items.length - 1]; amb.items.pop(); }
  }
}

// UI pieces in screen units, grown by m (layout keeps X.RECTS current; the spins-left plaque counts too)
const UI_KEYS = ['plate', 'menu', 'info', 'sound', 'spin', 'buy', 'turbo', 'auto', 'minus', 'plus', 'balance', 'win', 'bet', 'betWord', 'spinsLeft'];
function uiRects(m) {
  const R = X.RECTS, out = [];
  for (const k of UI_KEYS) { const r = R[k]; if (r && r.w > 0) out.push({ x: r.x - m, y: r.y - m, x2: r.x + r.w + m, y2: r.y + r.h + m }); }
  return out;
}

// ---------- the intro card ----------
async function card(spins) {
  const { PIXI, tween, E, T, hold, tex, rigData } = X;
  X.G.skip = false;
  const L = screenLayer(1), { c } = L;
  L.veil.alpha = 0;   // the painting cross-fades straight over the board (79-fresh-review-v9 #14: no black frame on the cut); the veil comes up under it once it is in
  const art = new PIXI.Container(); c.addChild(art); art.alpha = 0;
  const sun = B.solar && sunReady();
  const p = spr(sun ? 'bg-sun-full' : tex['bg-wax-full'] ? 'bg-wax-full' : 'bg-wax');
  if (B.solar && !sun) p.tint = 0xff8052;
  const vg = new PIXI.Sprite(tex.vignette), rays = spr('rays');
  rays.blendMode = 'add'; rays.alpha = 0.3; art.addChild(p, vg, rays);
  if (sun) { vg.alpha = 0.55; rays.tint = 0xffe2a0; }   // the noon painting stays bright under the card
  const turn = t => { if (!rays.destroyed) rays.rotation += t.deltaMS * 0.00012; }; X.app.ticker.add(turn);
  const fig = rigData.mascot ? cardFig() : null;
  let bounds, rule;
  if (fig) {
    fig.update(0); const b = fig.getLocalBounds();
    bounds = { x: b.x, y: b.y, width: b.width, height: b.height }; art.addChild(fig);
  }
  const nameKey = sun ? 't-sunflight' : 't-waxflight';
  const title = new PIXI.Container(), name = spr(nameKey), row = new PIXI.Container();
  const number = X.numberSprite(String(spins), 100), word = fitH(spr('t-freespins', 0, 0.5), 82);
  const rowW = number._w + 28 + word.width;
  number.position.set(number._w / 2, -50); word.position.set(number._w + 28, 0);
  row.addChild(number, word); row.pivot.x = rowW / 2;
  const limit = upTo(100, false), tap = spr('t-taptostart');
  title.addChild(name); art.addChild(title, row, limit, tap);
  // Keep the rig, title motion and tap listener alive when a phone turns.
  // On wide screens the figure stands alongside the copy instead of below it.
  c._refit = (W, H) => {
    c.scale.set(1); c.position.set(0, 0);
    const r = X.safeScreen(W, H), wide = W / H >= 1.2;
    const u = Math.min(r.w, r.h), x = r.x + r.w * (wide ? 0.31 : 0.5);
    const y = t => r.y + r.h * t, width = r.w * (wide ? 0.52 : 0.88);
    cover(p, W, H); vg.width = W; vg.height = H;
    const fx = r.x + r.w * (wide ? (sun ? 0.70 : 0.78) : 0.50), fy = y(wide ? (sun ? 0.40 : 0.53) : (sun ? 0.53 : 0.565));
    fitW(rays, u * 1.3); rays.position.set(fx, fy);
    if (fig) {
      const k = Math.min(r.h * (wide ? 0.67 : 0.28) / bounds.height, r.w * (wide ? 0.36 : 0.70) / bounds.width);
      fig.scale.set(k); fig.position.set(fx - (bounds.x + bounds.width / 2) * k, fy - (bounds.y + bounds.height / 2) * k);
    }
    fitBox(name, width, Math.min(r.h * 0.155, u * 0.21)); title.position.set(x, y(wide ? 0.19 : 0.125));
    row.scale.set(Math.min(width / rowW, u * 0.087 / 100)); row.position.set(x, y(wide ? 0.365 : 0.255));
    const ratio = Math.min(width / limit._w, u * 0.07 / 100);
    limit.scale.set(ratio); limit.position.set(x, y(wide ? 0.50 : 0.345) - ratio * 50);
    if (rule) rule.destroy({ children: true });
    rule = X.inscription(sun ? sunRule() : 'EVERY SUN LEAVES A FIRE SCAR. LAND ANOTHER THERE FOR A BIGGER SUN.', Math.max(13, u * (wide ? 0.036 : 0.041)), width, r.h * (wide ? 0.17 : 0.115));
    rule.position.set(x, y(wide ? 0.665 : 0.79)); art.addChild(rule);
    fitBox(tap, width * 0.8, u * 0.057); tap.position.set(x, y(wide ? 0.855 : 0.918));
  };
  X.refitLayers(X.app.screen.width, X.app.screen.height);
  const pul = () => {};   // TAP TO START stays still (Oz 12-18: UI never animates on its own)
  title.scale.set(0.90);
  await Promise.all([tween(art, { alpha: 1 }, 520, E.inOut), tween(title.scale, { x: 1, y: 1 }, 520, E.back)]);
  L.veil.alpha = 1;
  const u = Math.min(X.app.screen.width, X.app.screen.height);
  burst(art, title.x, title.y, { n: 30, speed: u * 0.6, life: 1100, size: Math.max(0.16, u / 2400), grav: u * 0.3 });
  T('card', nameKey);
  await hold('card');
  await bgTo(true); X.S.bg.renderable = false; amb.on = true; hudOn(); setLeft(spins);
  await waitTap(L.veil, Math.min(autoCard(), 4000));   // 81-fresh-review #9: carries on by itself after 4 s (tap or SPIN still skips; autoplay keeps 2.5 s)
  X.app.ticker.remove(pul); X.app.ticker.remove(turn);
  await tween(c, { alpha: 0 }, 380);
  if (fig) { fig.removeFromParent(); fig.autoUpdate = false; figPool = fig; }   // kept for the next card
  c.destroy({ children: true });
}
// the card's Icarus: one skeleton made in idle time (prewarmCard) and reused, not built on the frame the card opens
let figPool = null;
function cardFig() {
  const f = figPool || new X.RigbySkeleton(X.rigData.mascot, { animation: 'idle', ticker: X.app.ticker }); figPool = null;
  f.scale.set(1); f.position.set(0, 0); f.autoUpdate = true; return f;
}
export function prewarmCard() { setTimeout(() => loadSunArt(), 4000);   // the Sun Flight art comes in idle time, after the boot
  prewarmMascot(); }
function prewarmMascot() { if (!figPool && X.rigData.mascot) try { figPool = new X.RigbySkeleton(X.rigData.mascot, { animation: 'idle', ticker: X.app.ticker }); figPool.autoUpdate = false; } catch (e) {} }

export async function enterBonus(spins, mode) {
  Object.assign(B, { active: true, solar: mode === 'SUPER' });
  if (B.solar) await Promise.race([loadSunArt(), new Promise(r => setTimeout(r, 8000))]);
  X.T('bonusEnter', { type: 1, mode });
  await card(spins);
}

// the outro: TOTAL WIN counting up in the plaque, the tier word stepping up as it passes each line
export async function exitBonus(totalX, bet) {
  const { PIXI, tween, E, T, hold } = X;
  X.G.skip = false;
  T('bonusExit', totalX);
  const L = screenLayer(0), { c, W, H } = L, u = Math.min(W, H), portrait = W / H < 1.2;
  L.veil.clear().rect(0, 0, W, H).fill({ color: 0x050403, alpha: 0.86 }); L.veil._fill = 0.86; L.veil.alpha = 0; await tween(L.veil, { alpha: 1 }, 300);
  const sun = B.solar && sunReady();
  const p = spr(sun ? 'bg-sun-full' : X.tex['bg-wax-full'] ? 'bg-wax-full' : 'bg-wax'); cover(p, W, H); p.alpha = 0; if (B.solar && !sun) p.tint = 0xff8052; c.addChild(p); tween(p, { alpha: 0.45 }, 400);
  const vg = new PIXI.Sprite(X.tex.vignette); vg.width = W; vg.height = H; c.addChild(vg);
  const cx = W / 2, cy = H * (portrait ? 0.46 : 0.5);
  const rays = spr('rays'); rays.blendMode = 'add'; rays.position.set(cx, cy); fitW(rays, u * 1.3); rays.alpha = 0.6; c.addChild(rays);
  const turn = t => { if (!rays.destroyed) rays.rotation += t.deltaMS * 0.00016; }; X.app.ticker.add(turn);
  const tw = spr('t-totalwin'); fitBox(tw, W * 0.86, u * 0.14); tw.position.set(cx, cy - u * (portrait ? 0.27 : 0.29)); c.addChild(tw);
  const fxl = new PIXI.Container(); c.addChild(fxl);
  const pw = Math.min(W * 0.92, u * 1.15), P = plaque(pw); P.c.position.set(cx, cy + u * 0.02); c.addChild(P.c);
  fitAward(c, cx, cy, pw, 0.46, p, vg);
  P.c.scale.set(0.5); tween(P.c.scale, { x: 1, y: 1 }, 420, E.back);
  const top = tierOf(totalX), total = Math.round(totalX * bet), dur = top ? Math.min(top.ms, 4200) : 1800;
  // each tier in its own metal (plaque and word), and the count stops at each tier line for the word to slam (wintier.js)
  const MT = top ? metals(TIERS.indexOf(top)) : null, stone = P.c.children[0], plan = top ? countPlan(top, total, bet, dur) : null;
  let num = null, shown = -1, word = null, wordKey = null, jumped = false;
  const put = v => { const was = num; num = amount(v, P.panel.w * 0.86, P.panel.h * 0.62, true, num); centerOn(num, cx + P.panel.x + P.panel.w / 2, P.c.y + P.panel.y + P.panel.h / 2); if (!was) c.addChild(num); };
  const setWord = key => {
    if (key === wordKey) return; wordKey = key; if (word) word.destroy(); T('tierWord', key);
    const idx = TIERS.findIndex(q => q.key === key); stone.texture = MT.plaque(idx); if (idx && !X.G.skip) flare(stone, P.c, stone.scale.x, 1.08, 360);
    word = spr(key); word.texture = MT.word(idx); fitBox(word, W * 0.8, u * 0.12); const sc = word.scale.x; word.position.set(cx, P.c.y + P.h / 2 + u * 0.08); word.scale.set(sc * 1.5); c.addChild(word);
    const w0 = word; tween(word.scale, { x: sc, y: sc }, 300, E.back).then(() => { if (idx && !w0.destroyed && !X.G.skip) flare(w0, c, sc); });
    burst(fxl, cx, word.y, { n: 24 + 10 * idx, speed: u * 0.6, life: 1000, size: Math.max(0.16, u / 2400), grav: u * 0.4 });
  };
  waitTap(L.veil, dur + 99999).then(() => { if (jumped) return; jumped = true; X.skipNow(); X.G.skip = false; });
  const o = { v: 0 };
  await tween(o, { v: 1 }, dur, top ? E.lin : E.out, (e, p) => {
    const q = jumped ? { v: total, i: top ? TIERS.indexOf(top) : -1 } : plan ? plan(p) : { v: Math.round(total * e / 1e4) * 1e4, i: -1 };
    if (q.i >= 0) setWord(TIERS[q.i].key);   // the segment's word: highest tier reached only, one at a time
    if (q.v === shown) return; shown = q.v; audio.cue('tick', p); put(q.v);
  });
  jumped = true; put(total); if (top) setWord(top.key); cardGo(); audio.cue('countEnd', 'outro');
  burst(fxl, cx, P.c.y, { n: 34, speed: u * 0.8, life: 1200, size: Math.max(0.16, u / 2400), grav: u * 0.35 });
  T('outro', totalX);
  await hold('outro');
  await waitTap(L.veil, Math.min(autoCard(), 4000)); cardGo();
  amb.on = false; hudOff(); X.S.bg.renderable = true; bgTo(false);
  X.app.ticker.remove(turn);
  await tween(c, { alpha: 0 }, 380); c.destroy({ children: true }); if (MT) MT.free();
  if (sun) for (const k of ['bg-sun-full', 't-sunflight']) { const t = X.tex[k]; if (t && t.source) try { t.source.unload(); } catch (e) {} }   // GPU copy only; it uploads again next time
  B.active = false;
}
