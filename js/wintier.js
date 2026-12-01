// HUBRIS win tiers: BIG / MEGA / EPIC / MAX. A full-screen moment: veil, turning gold rays, the tier lettering over the carved plaque,
// the amount counting up inside the plaque. The tier word steps up as the count passes each line (never shows the total early).
// Tap (or SPIN / Space) jumps the count to the end. Lines are in base-bet multiples.
import { spr, fitW, fitBox, plaque, amount, burst, screenLayer, waitTap, cardGo } from './fxkit.js';
import { audio } from './audio.js';

export const TIERS = [{ at: 20, key: 't-bigwin', ms: 2400 }, { at: 50, key: 't-megawin', ms: 3600 }, { at: 150, key: 't-epicwin', ms: 5000 }, { at: 15000, key: 't-maxwin', ms: 5600 }];
export const tierOf = x => { let t = null; for (const q of TIERS) if (x >= q.at - 1e-9) t = q; return t; };

let X;
export function initWinTier(ctx) { X = ctx; }

// x: the round's total in bet multiples, bet: the base bet (units). Resolves when the moment has gone.
export async function showTier(x, bet) {
  const top = tierOf(x); if (!top) return;
  const { PIXI, tween, wait, E, T, hold } = X;
  X.G.skip = false;
  T('tier', { x, key: top.key });
  const L = screenLayer(0.0), { c, W, H } = L, u = Math.min(W, H), portrait = W / H < 1.2;
  tween(L.veil, { alpha: 1 }, 1); L.veil.clear().rect(0, 0, W, H).fill({ color: 0x050403, alpha: 0.8 }); L.veil.alpha = 0; tween(L.veil, { alpha: 1 }, 220);
  const cx = W / 2, cy = H * (portrait ? 0.45 : 0.5);
  const rays = spr('rays'); rays.blendMode = 'add'; rays.position.set(cx, cy); fitW(rays, u * 1.25); rays.alpha = 0; c.addChild(rays);
  tween(rays, { alpha: 0.85 }, 400);
  const spinRays = t => { if (!rays.destroyed) rays.rotation += t.deltaMS * 0.00018; }; X.app.ticker.add(spinRays);
  const pw = Math.min(W * 0.92, u * 1.15), P = plaque(pw); P.c.position.set(cx, cy + u * 0.08); c.addChild(P.c);
  P.c.scale.set(0.5); tween(P.c.scale, { x: 1, y: 1 }, 420, E.back);
  const fx = new PIXI.Container(); c.addChild(fx);
  let word = null, wordKey = null;
  const setWord = key => {
    if (key === wordKey) return; wordKey = key;
    if (word) { const old = word; tween(old, { alpha: 0 }, 160).then(() => old.destroy()); }
    word = spr(key); fitBox(word, pw * 0.92, u * 0.2); const sc = word.scale.x; word.position.set(cx, cy - P.h * 0.42 - u * 0.04); word.scale.set(sc * 1.6); word.alpha = 0; c.addChild(word);
    tween(word, { alpha: 1 }, 160); tween(word.scale, { x: sc, y: sc }, 360, E.back);
    burst(fx, cx, word.y, { n: 28, speed: u * 0.7, life: 1100, size: Math.max(0.16, u / 2400), grav: u * 0.5 });
    T('tierWord', key);
  };
  setWord(TIERS[0].key);
  const total = Math.round(x * bet); let num = null, shown = -1;
  const o = { v: 0 }, dur = top.ms;
  let jumped = false; waitTap(L.veil, dur + 99999).then(() => { if (jumped) return; jumped = true; X.skipNow(); X.G.skip = false; });
  const run = tween(o, { v: 1 }, dur, E.out, e => {
    const v = jumped ? total : Math.round(total * e / 1e4) * 1e4;
    if (v !== shown) {
      shown = v; audio.cue('tick', e); if (num) num.destroy({ children: true });
      num = amount(v, P.panel.w * 0.86, P.panel.h * 0.62); num.position.set(cx + (P.panel.x + P.panel.w / 2) , P.c.y + P.panel.y + P.panel.h * 0.2); c.addChild(num);
      const xv = v / bet; for (const q of TIERS) if (xv >= q.at - 1e-9 && q.at <= top.at) setWord(q.key);
    }
    if (jumped) o.v = 1;
  });
  await run; jumped = true; audio.cue('countEnd', top.key);
  if (num) num.destroy({ children: true });
  num = amount(total, P.panel.w * 0.86, P.panel.h * 0.62); num.position.set(cx + (P.panel.x + P.panel.w / 2), P.c.y + P.panel.y + P.panel.h * 0.2); c.addChild(num);
  setWord(top.key);
  cardGo();   // release the tap listener
  await hold('tier');
  await wait(1200);
  X.app.ticker.remove(spinRays);
  await tween(c, { alpha: 0 }, 260); c.destroy({ children: true });
}
