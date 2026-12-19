// HUBRIS shared helpers for the bonus stage (bonus.js, buy.js, wintier.js): screen-space particles, light rays,
// the carved plaque, full-screen cards that wait for a tap. Everything takes the game context `X` built in game.js.
// No fonts anywhere: every word is Recraft lettering (src/assets/ui/t-*.webp, l-*.webp), every number the carved digits.

export const BONUS_ASSETS = [
  // lettering (tools/cut-bonus-art.py)
  ...['t-waxflight', 't-fatherson', 't-eclipse', 't-lastflight', 't-thefall', 't-megawin', 't-epicwin', 't-maxwin', 't-guided', 't-taptostart',
    't-spinsleft', 't-spinleft', 't-sunduel', 't-seaduel', 't-buy', 't-back', 't-on', 't-off', 't-bonusbuy',
    'l-wax', 'l-father', 'l-eclipse', 'l-lastflight', 'l-fall', 'l-boost', 'l-fate'].map(k => [k, `assets/ui/${k}.webp`]),
  ...['daedalus', 'banner', 'sunorn', 'wheel'].map(k => [k, `assets/bonus/${k}.webp`]),
  ...['bg-wax', 'bg-father', 'bg-eclipse', 'bg-wax-full', 'bg-father-full', 'bg-eclipse-full'].map(k => [k, `assets/bonus/${k}.jpg`]),
];

let X, BM;
export function initKit(ctx, bonusMeta) { X = ctx; BM = bonusMeta; makeTextures(); }
export const bonusMeta = () => BM;

// code-drawn soft shapes (light only; the painted art carries the look)
function makeTextures() {
  const { tex, canvasTex } = X;
  tex.rays = canvasTex(512, 512, (g, w, h) => {   // soft gold god-rays for win tiers and the wheel
    g.translate(w / 2, h / 2);
    for (let i = 0; i < 18; i++) {
      g.rotate(Math.PI * 2 / 18);
      const gr = g.createLinearGradient(0, 0, 0, -w / 2); gr.addColorStop(0, 'rgba(255,226,150,0.55)'); gr.addColorStop(1, 'rgba(242,140,40,0)');
      g.fillStyle = gr; g.beginPath(); g.moveTo(-6, 0); g.lineTo(-30, -w / 2); g.lineTo(30, -w / 2); g.lineTo(6, 0); g.fill();
    }
  });
  tex.feather = canvasTex(48, 96, (g, w, h) => {   // a small drifting feather
    g.translate(w / 2, h); g.strokeStyle = 'rgba(120,96,70,.9)'; g.lineWidth = 2; g.beginPath(); g.moveTo(0, 0); g.quadraticCurveTo(4, -h * .5, 0, -h + 4); g.stroke();
    const gr = g.createLinearGradient(-w / 2, 0, w / 2, 0); gr.addColorStop(0, 'rgba(236,226,206,.95)'); gr.addColorStop(1, 'rgba(196,182,160,.9)');
    g.fillStyle = gr; g.beginPath(); g.moveTo(0, -8); g.quadraticCurveTo(-w * .55, -h * .45, -2, -h + 6); g.quadraticCurveTo(w * .5, -h * .5, 0, -8); g.fill();
  });
  tex.spark = canvasTex(64, 64, (g) => { const r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,255,240,1)'); r.addColorStop(.25, 'rgba(255,214,130,.9)'); r.addColorStop(1, 'rgba(242,140,40,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); });
  tex.beam = canvasTex(64, 16, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, 'rgba(255,214,130,0)'); l.addColorStop(.5, 'rgba(255,240,200,1)'); l.addColorStop(1, 'rgba(255,214,130,0)'); g.fillStyle = l; g.fillRect(0, 0, w, h); });
  tex.vignette = canvasTex(256, 256, (g, w, h) => { const r = g.createRadialGradient(w / 2, h / 2, w * .2, w / 2, h / 2, w * .72); r.addColorStop(0, 'rgba(5,4,3,0.35)'); r.addColorStop(1, 'rgba(5,4,3,0.92)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
}

// ---------- sprites ----------
export function spr(key, ax = 0.5, ay = 0.5) { const s = new X.PIXI.Sprite(X.tex[key]); s.anchor.set(ax, ay); return s; }
export function fitW(s, w) { s.scale.set(w / s.texture.width); return s; }
export function fitH(s, h) { s.scale.set(h / s.texture.height); return s; }
export function fitBox(s, w, h) { s.scale.set(Math.min(w / s.texture.width, h / s.texture.height)); return s; }
export function cover(s, W, H) { const k = Math.max(W / s.texture.width, H / s.texture.height); s.scale.set(k); s.anchor.set(0.5); s.position.set(W / 2, H / 2); return s; }

// carved digits for an amount, fitted into a box
// put an amount dead centre on a point (its glyph row is top-anchored, and a long number is scaled down to fit)
export function centerOn(n, x, y) { n.position.set(x, y - n._h * n.scale.y / 2); return n; }
// reuse: the amount shown last tick (count-ups); its glyph sprites are rewritten in place, no new container
export function amount(units, w, h, useMoney = true, reuse) {
  const n = X.numberSprite(useMoney ? X.money(units) : String(units), h, reuse); const k = Math.min(1, w / n._w); n.scale.set(k); return n;
}

// the carved stone plaque with a dark panel; returns {c, panel:{x,y,w,h}} in its own units (width = w, centred on 0,0)
export function plaque(w) {
  const c = new X.PIXI.Container(), s = spr('banner'); fitW(s, w); c.addChild(s);
  const k = w / X.tex.banner.width, [px0, py0, px1, py1] = BM.bannerPanel, bw = X.tex.banner.width, bh = X.tex.banner.height;
  const panel = { x: (px0 - bw / 2) * k, y: (py0 - bh / 2) * k, w: (px1 - px0) * k, h: (py1 - py0) * k };
  return { c, panel, h: bh * k };
}

// ---------- screen-space particles (one shared runner, cheap: plain sprites, no filters) ----------
// Pooled sprites and a hard cap: at most CAP live (a new particle past the cap recycles the oldest one), dead ones go back to
// the pool instead of being destroyed. A Wax Flight's celebrations reached 2,600 live sprites before the cap (_process/46-lag.md).
const CAP = 360, live = new Set(), pool = [];
function retire(q) { live.delete(q); const p = q.p; if (p.destroyed) return; p.removeFromParent(); if (pool.length < CAP) pool.push(p); else p.destroy(); }
export function burst(parent, x, y, opts = {}) {
  const n = Math.ceil((opts.n || 24) * (X.PHONE ? 0.5 : 1)), key = opts.key || 'spark', speed = opts.speed || 260, life = opts.life || 900, size = opts.size || 1, grav = opts.grav ?? 220;
  if (parent.destroyed) return;
  for (let i = 0; i < n; i++) {
    if (live.size >= (X.PHONE ? 96 : CAP)) retire(live.values().next().value);
    let p = pool.pop(); while (p && p.destroyed) p = pool.pop();
    if (p) p.texture = X.tex[key]; else { p = new X.PIXI.Sprite(X.tex[key]); p.anchor.set(0.5); }
    p.blendMode = key !== 'feather' ? 'add' : 'normal'; p.rotation = 0; p.alpha = 1; p.visible = true; p.tint = 0xffffff;
    const a = opts.angle != null ? opts.angle + (Math.random() - .5) * (opts.spread || 1) : Math.random() * Math.PI * 2, v = speed * (0.45 + Math.random() * 0.75);
    p.x = x; p.y = y; p.scale.set(size * (0.35 + Math.random() * 0.7)); if (opts.tint) p.tint = Array.isArray(opts.tint) ? opts.tint[i % opts.tint.length] : opts.tint;
    parent.addChild(p); live.add({ p, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: life * (0.6 + Math.random() * 0.6), grav, spin: (Math.random() - .5) * 4 });
  }
}
export function stepParticles(dt) {
  const s = dt / 1000;
  for (const q of live) {   // deleting the current entry while iterating a Set is safe; no per-frame copy
    q.t += dt; if (q.p.destroyed || !q.p.parent) { retire(q); continue; }   // its layer was destroyed or cleared under it
    q.vy += q.grav * s; q.vx *= 0.985; q.p.x += q.vx * s; q.p.y += q.vy * s; q.p.rotation += q.spin * s;
    const k = q.t / q.life; q.p.alpha = k < 0.15 ? 1 : Math.max(0, 1 - (k - 0.15) / 0.85);
    if (k >= 1) retire(q);
  }
}
export const particleCount = () => live.size;

// ---------- full-screen cards ----------
// waitTap: resolves on a tap on the card, Space, the SPIN button (game.js routes it here) or after `auto` ms
let waiting = null;
export function cardWaiting() { return !!waiting; }
export function cardGo() { if (waiting) { const w = waiting; waiting = null; w(); return true; } return false; }
export function waitTap(target, auto) {
  return new Promise(res => {
    let done = false; const fin = () => { if (done) return; done = true; waiting = null; clearTimeout(tm); res(); };
    waiting = fin; if (target) { target.eventMode = 'static'; target.cursor = 'pointer'; target.once('pointertap', fin); }
    const tm = setTimeout(fin, auto);
  });
}
// a full-screen layer in S.overlay sized to the screen, with a veil; returns {c, W, H, veil}
export function screenLayer(alpha = 0.78) {
  const W = X.app.screen.width, H = X.app.screen.height, c = new X.PIXI.Container();
  const veil = new X.PIXI.Graphics().rect(0, 0, W, H).fill({ color: 0x050403, alpha }); veil.eventMode = 'static'; c.addChild(veil);
  veil._fill = alpha; c._W = W; c._H = H; c._veil = veil;   // a live resize scales the card to fit and redraws the veil (game.js refitLayers)
  X.S.overlay.addChild(c); return { c, W, H, veil };
}
// Scale the award by its plaque, independently of the old viewport's aspect.
// Number tweens can keep their local coordinates through a live rotation.
export function fitAward(c, cx, cy, plaqueW, portraitY, painting, vignette) {
  c._refit = (W, H) => {
    const r = X.safeScreen(W, H);
    const k = Math.min(r.w * 0.92, Math.min(r.w, r.h) * 1.15) / plaqueW;
    c.scale.set(k); c.position.set(r.x + r.w / 2 - cx * k, r.y + r.h * (W / H < 1.2 ? portraitY : 0.5) - cy * k);
    if (!painting) return;
    cover(painting, W / k, H / k);
    painting.position.set((W / 2 - c.x) / k, (H / 2 - c.y) / k);
    vignette.position.set(-c.x / k, -c.y / k); vignette.width = W / k; vignette.height = H / k;
  };
  X.refitLayers(X.app.screen.width, X.app.screen.height);
}
let autoRunning = false;
export function setAutoRunning(v) { autoRunning = !!v; }
// cards wait for a tap up to this long; during autoplay they close on their own after 2.5 s at most (Time's Up does the same)
export const autoCard = () => { const v = +(new URLSearchParams(location.search).get('autocard') || 9000); return autoRunning ? Math.min(v, 2500) : v; };
