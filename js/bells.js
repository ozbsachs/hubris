// HUBRIS bells and whistles (HUB BELLS.md). The staged count (climb, crawl at a mark, hold, JUMP, again), the punch, the flash and the
// coins. Presentation only: the numbers it counts are the record's, nothing here changes a pay. Sounds are files (audio.js snd / bellLoop).
import { audio } from './audio.js';
import { currencyInfo } from './locale.js';
// Cut display frames down to the currency step. The final value bypasses this helper.
export function countFrame(units) {
  const step = 10 ** (6 - currencyInfo().decimals);
  return Math.floor(units / step) * step;
}
let X;
export function initBells(ctx) { X = ctx; }

// ---------- the plan: stages of [climb to a mark, hold, jump] ending in a final climb to the total ----------
// marks: [{ v, swap }] values (ascending) the count stops at. The jump after a mark is 10 to 18 percent of what is left, never past the next mark.
export function buildPlan(from, total, marks, ms, holdMs) {
  const pts = marks.filter(m => m.v > from && m.v < total * 0.985);
  const stages = []; let s0 = from;
  pts.forEach((m, i) => {
    const jf = m.jf ?? Math.min(0.18, 0.10 + 0.02 * i), next = pts[i + 1] ? pts[i + 1].v : total;
    const j = Math.min(m.v + jf * (total - m.v), m.v + (next - m.v) * 0.6);
    stages.push({ s: s0, m: m.v, j, swap: m.swap, mid: !!m.mid, i }); s0 = j;
  });
  stages.push({ s: s0, m: total, j: total, final: true });
  const climbT = Math.max(120, ms - holdMs * pts.length), wt = stages.map((g, k) => Math.sqrt(Math.max(1, g.m - g.s)) / (1 + 0.3 * k)), ws = wt.reduce((a, b) => a + b, 0);
  let t = 0; stages.forEach((g, k) => { g.t0 = t; g.climb = climbT * wt[k] / ws; g.hold = g.final ? 0 : holdMs; t += g.climb + g.hold; });
  const dur = t;
  // value at time u (ms): steady for 88 percent of the distance, then a crawl at a fifth of the speed over the last 12 percent
  const at = u => {
    let jumps = 0, v = from, crawl = 0;
    for (const g of stages) {
      const e = g.t0 + g.climb;
      if (u < e) {
        const x = (u - g.t0) / g.climb, a = 0.5946;   // 0.88 of the distance takes 0.5946 of the stage time, 0.12 takes the rest
        const f = x < a ? 0.88 * x / a : 0.88 + 0.12 * ((x - a) / (1 - a));
        v = g.s + (g.m - g.s) * f; crawl = x < a ? 0 : (x - a) / (1 - a); return { v, jumps, crawl, stage: g };
      }
      if (g.final) return { v: g.m, jumps, crawl: 1, stage: g };
      if (u < e + g.hold) return { v: g.m, jumps, crawl: 1, hold: true, stage: g };
      jumps++; v = g.j;
    }
    return { v: total, jumps, crawl: 1, stage: stages[stages.length - 1] };
  };
  return { stages, dur, at, jumps: stages.filter(g => !g.final) };
}

// run a plan through the game's tween (turbo, free-spin pace and a tap to skip all work as everywhere else)
// o: { from, total, marks, ms, holdMs, onValue(v), onJump(i, stage, value), onLand() }
export async function runCount(o) {
  const P = buildPlan(o.from || 0, o.total, o.marks || [], o.ms, o.holdMs ?? 200);
  let jumps = 0, shown = -1, held = -1; const drv = { v: 0 };
  await X.tween(drv, { v: 1 }, P.dur, X.E.lin, (e, p) => {
    const r = P.at(p * P.dur);
    if (r.hold && held !== jumps && p < 1) { held = jumps; o.onHold && o.onHold(jumps, r.stage); }
    while (jumps < r.jumps && p < 1) { const g = P.jumps[jumps]; o.onJump && o.onJump(jumps, g, g.j); jumps++; }
    const v = p >= 1 ? o.total : countFrame(Math.min(o.total, r.v));
    if (p < 1 && v < (o.from || 0)) return;
    if (v !== shown) { shown = v; o.onValue(v, r); if (o.tick !== false) audio.cue('tick', 0.15 + 0.85 * (r.crawl || 0)); }
  });
  if (shown !== o.total) o.onValue(o.total, { crawl: 1 }); o.onLand && o.onLand();
  return P;
}

// ---------- pictures ----------
// the readout (or any container) punches: up fast, settles with a little overshoot
export function punch(node, f, ms = 300) {
  if (!node || node.destroyed) return;
  if (node._pk) { node._pk.f = Math.max(node._pk.f, f); node._pk.t = 0; return; }
  const base = node.scale.x, st = node._pk = { f, t: 0 };
  const tick = tk => {
    if (node.destroyed) { X.app.ticker.remove(tick); return; }
    st.t += tk.deltaMS; const u = Math.min(1, st.t / ms), k = u < 0.2 ? u / 0.2 : 1 - Math.pow((u - 0.2) / 0.8, 0.6) * 1.0 + Math.sin((u - 0.2) * 9) * 0.02 * (1 - u);
    node.scale.set(base * (1 + (st.f - 1) * Math.max(0, k)));
    if (u >= 1) { node.scale.set(base); node._pk = null; X.app.ticker.remove(tick); }
  };
  X.app.ticker.add(tick);
}
// one bright flash (additive glow) at a point of the overlay
export function flash(x, y, size, ms = 260, tint = 0xfff0c0, a = 0.9) {
  const g = new X.PIXI.Sprite(X.tex.glow); g.anchor.set(0.5); g.blendMode = 'add'; g.tint = tint; g.alpha = a; g.position.set(x, y);
  g.width = g.height = size; X.S.overlay.addChild(g);
  let t = 0; const tick = tk => { t += tk.deltaMS; const u = Math.min(1, t / ms); g.alpha = a * (1 - u); g.scale.set(g.scale.x * 1.012); if (u >= 1) { X.app.ticker.remove(tick); if (!g.destroyed) g.destroy(); } }; X.app.ticker.add(tick);
}
const coinTex = () => X.tex['fx-sundisc'] || X.tex.glow;
// n coins fly from a point to a point (stage px) and are gone on arrival; onLand once, when the last one arrives
export function coinFly(from, to, n, onLand) {
  const T = coinTex(), k = Math.max(14, Math.min(26, X.app.screen.height * 0.03)) / T.width, list = [];
  for (let i = 0; i < n; i++) {
    const c = new X.PIXI.Sprite(T); c.anchor.set(0.5); c.scale.set(k * (0.8 + Math.random() * 0.4)); c.position.set(from.x, from.y); c.tint = 0xffd060;
    X.S.overlay.addChild(c); list.push({ c, d: i * 38 + Math.random() * 30, t: 0, life: 460 + Math.random() * 140, sx: from.x + (Math.random() - 0.5) * 40, sy: from.y + (Math.random() - 0.5) * 30, arc: -(50 + Math.random() * 90), side: (Math.random() - 0.5) * 120 });
  }
  let left = n; const tick = tk => {
    for (const o of list) {
      if (o.done) continue; o.t += tk.deltaMS; if (o.t < o.d) { o.c.visible = false; continue; } o.c.visible = true;
      const u = Math.min(1, (o.t - o.d) / o.life), e = u * u * (3 - 2 * u);
      o.c.x = o.sx + (to.x - o.sx) * e + o.side * Math.sin(u * Math.PI) * (1 - u); o.c.y = o.sy + (to.y - o.sy) * e + o.arc * Math.sin(u * Math.PI); o.c.rotation = u * 6; o.c.alpha = u > 0.85 ? (1 - u) / 0.15 : 1;
      if (u >= 1) { o.done = true; o.c.destroy(); if (--left === 0) { X.app.ticker.remove(tick); onLand && onLand(); } }
    }
  };
  X.app.ticker.add(tick);
}
// a radial coin burst (one shot, gone inside 700 ms)
export function coinBurst(at, n = 10, ms = 650) {
  const T = coinTex(), k = Math.max(14, Math.min(24, X.app.screen.height * 0.028)) / T.width, list = [];
  for (let i = 0; i < n; i++) {
    const c = new X.PIXI.Sprite(T); c.anchor.set(0.5); c.scale.set(k * (0.8 + Math.random() * 0.4)); c.position.set(at.x, at.y); c.tint = 0xffd060; X.S.overlay.addChild(c);
    const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, v = 260 + Math.random() * 300; list.push({ c, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0 });
  }
  const tick = tk => {
    let alive = 0; for (const o of list) { if (o.c.destroyed) continue; o.t += tk.deltaMS; const s = o.t / 1000; o.c.x += o.vx * tk.deltaMS / 1000; o.vy += 900 * tk.deltaMS / 1000; o.c.y += o.vy * tk.deltaMS / 1000; o.c.rotation += 0.15; o.c.alpha = Math.max(0, 1 - o.t / ms); if (o.t >= ms) o.c.destroy(); else alive++; }
    if (!alive) X.app.ticker.remove(tick);
  };
  X.app.ticker.add(tick);
}
// the WIN readout: where coins land and what punches
export const readoutAt = () => { const r = X.RECTS.win; return r ? { x: r.x + r.w / 2, y: r.y + r.h / 2, w: r.w, h: r.h } : { x: X.app.screen.width * 0.2, y: X.app.screen.height * 0.92, w: 120, h: 50 }; };
export function readoutPunch(f, fl = true) { const n = X.S.nums && X.S.nums.win; const r = readoutAt(); punch(n, f, 300); if (fl) flash(r.x, r.y, Math.max(r.w, 140) * 1.5, 240, 0xfff0c0, f > 1.2 ? 0.8 : 0.55); }

// ---------- the base-game count, with its size band (BELLS.md section 2 and 3) ----------
// from/to in units, bet in units. The band is the CHAIN TOTAL in bet multiples (to / bet), not the last leg: tiny under 1x, small under 3x,
// good from 3x up to the first tier. The count runs from the running total to the chain total: climb, crawl to the mark at 60 percent,
// hold, JUMP (30 percent of what is left, so it reads as a jump), crawl in, land. A short last leg of a long chain runs shorter.
export async function countBand({ from, to, bet, setWin, origin }) {
  const x = to / bet, lv = X.G.turbo === 2 ? 2 : X.G.turbo ? 1 : 0, tiny = x < 1, small = x >= 1 && x < 3;
  const share = Math.max(0.45, Math.min(1, (to - from) / Math.max(1, to)));
  const ms = (tiny ? 400 : small ? 700 : Math.min(2600, 2000 + (x - 3) * 60)) * share * (lv === 2 ? 0.4 : 1);   // the game's own pace turns this into about half in turbo
  const marks = lv === 2 ? [] : [{ v: from + (to - from) * 0.6, jf: 0.30 }], hold = tiny ? 110 : small ? 160 : 220;
  const band = tiny ? 'tiny' : small ? 'small' : 'good'; audio.cue('countBand', band);
  X.T('countStart', { band, x: +x.toFixed(2), from, to });
  audio.winDuck(tiny ? 0.9 : (ms / 1000) * 1.2 + 1.5, tiny ? 0.7 : 0.4);   // the bed steps down under every win, more from Small up
  if (tiny) audio.snd('smallWin', 0.90); else if (small) audio.snd('smallWin', 1.0);   // Good: the step's own bell is its first bell
  const at = () => { const r = readoutAt(); return { x: r.x, y: r.y - r.h * 0.2 }; };
  await runCount({
    from, total: to, marks, ms, holdMs: hold, onValue: v => setWin(v),
    onJump: (i, g) => { readoutPunch(band === 'good' ? 1.3 : 1.18, band !== 'tiny'); if (band === 'good') { audio.snd('bellHit', 1.26); coinBurst(at(), 8); } X.T('countJump', { i, v: g.j }); },
    onLand: () => {
      if (tiny) readoutPunch(1.10, false); else if (small) { readoutPunch(1.18); audio.snd('bellHit', 1.0); } else { readoutPunch(1.30); audio.snd('cashRegister', 1); coinBurst(at(), 8 + Math.floor(Math.random() * 7), 600); }
      audio.cue('countEnd', 'base'); X.T('countLand', { band, v: to });
    },
  });
}
