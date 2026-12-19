// HUBRIS scene motion (polish bar s7 line 15: at least two slow loops in the scene, base and bonus). Behind the board and the
// mascot, over the painted sky (base bg-land / bg-port, bonus bg-wax):
//  - two mist bands drifting across the sea and the clouds at different speeds and sizes (a 512 px soft cloud texture made
//    once in a canvas, tiling sideways, so it never shows an edge);
//  - the sun's light breathing behind the board (a 9 s loop) and a cold glint over the sea (a 13 s loop).
// Warm in Wax Flight, cold in the base game. Darker and softer than the board, so the eye stays on the reels. Cheap: four
// sprites, no filters, one ticker.
let X, L = null;
export function initScene(ctx) {
  X = ctx; const { PIXI, S, app } = X;
  const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
  let seed = 11; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 46; i++) {
    const x = rnd() * 512, y = 72 + rnd() * 112, r = 26 + rnd() * 40, a = 0.16 + rnd() * 0.30;   // every blob fades out inside the 256 px height
    for (const dx of [-512, 0, 512]) {   // drawn three times across the seam: the texture tiles sideways with no edge
      const gr = g.createRadialGradient(x + dx, y, 0, x + dx, y, r); gr.addColorStop(0, `rgba(255,255,255,${a})`); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.beginPath(); g.ellipse(x + dx, y, r * 1.9, r, 0, 0, Math.PI * 2); g.fill();
    }
  }
  const mist = PIXI.Texture.from(c);
  L = new PIXI.Container(); L.eventMode = 'none';
  app.stage.addChildAt(L, app.stage.getChildIndex(S.ambient));   // over both skies, under the falling feathers, the board and the mascot
  const band = () => { const t = new PIXI.TilingSprite({ texture: mist, width: 16, height: 16 }); L.addChild(t); return t; };
  const glow = () => { const s = new PIXI.Sprite(X.tex.glow); s.anchor.set(0.5); s.blendMode = 'add'; L.addChild(s); return s; };
  Object.assign(L, { high: band(), far: band(), near: band(), sun: glow(), sea: glow(), t: 0 });
  L.high.blendMode = 'screen';   // living base (75-fresh-review #12): a third, slow cloud bank high in the sky (not on phones: CPU budget)
  if (X.PHONE) L.high.visible = false;
  L.far.blendMode = 'screen'; L.near.blendMode = 'screen';
  // Hubris Bet (75-fresh-review #6): while ANTE is on the sky warms (a warm wash from the top and the sun's light grows), the frame's
  // Sun face glows and breathes, and the BET readout carries a warm halo that pulses gently. All of it eases in and out over 0.7 s and
  // is gone when ANTE is off. Light only: sprites over the painting, no new frames, no texture.
  const wash = canvasWash(); L.warm = new PIXI.Sprite(wash); L.warm.blendMode = 'add'; L.warm.alpha = 0; L.addChild(L.warm);
  L.crest = new PIXI.Sprite(X.tex.glow); L.crest.anchor.set(0.5); L.crest.blendMode = 'add'; L.crest.tint = 0xffa040; L.crest.alpha = 0; L.crest.eventMode = 'none';
  S.wellBox.addChildAt(L.crest, S.wellBox.getChildIndex(S.fxTop));
  L.halo = new PIXI.Sprite(X.tex.glow); L.halo.anchor.set(0.5); L.halo.blendMode = 'add'; L.halo.tint = 0xff8a30; L.halo.alpha = 0; L.halo.eventMode = 'none'; S.hud.addChildAt(L.halo, 0);
  L.ante = 0; L.haloT = 0;
  app.ticker.add(tick); X.onLayout.push(layoutScene);
  S.scene = L;
}
function canvasWash() {   // a warm light from the top of the sky, fading out by the middle (drawn once)
  return X.canvasTex(8, 256, (g, w, h) => { const r = g.createLinearGradient(0, 0, 0, h); r.addColorStop(0, 'rgba(255,150,60,0.55)'); r.addColorStop(0.45, 'rgba(255,120,40,0.18)'); r.addColorStop(1, 'rgba(255,110,40,0)'); g.fillStyle = r; g.fillRect(0, 0, w, h); });
}
function layoutScene({ W, Hh, portrait }) {
  const u = Math.min(W, Hh);
  // each band is exactly one texture high, so the mist fades out top and bottom (no edge line)
  const kf = u / 330, kn = u / 520;
  const kh = u / 240; L.high.width = W; L.high.tileScale.set(kh, kh * 0.8); L.high.height = 256 * kh * 0.8; L.high.y = Hh * 0.10 - 128 * kh * 0.8;
  L.far.width = W; L.far.tileScale.set(kf); L.far.height = 256 * kf; L.far.y = Hh * 0.30 - 128 * kf;
  L.near.width = W; L.near.tileScale.set(kn); L.near.height = 256 * kn; L.near.y = Hh * 0.74 - 128 * kn;
  L.sun.position.set(W / 2, portrait ? Hh * 0.12 : Hh * 0.18); L.sun.width = L.sun.height = Math.max(W, Hh) * 0.95;
  L.sea.position.set(W * 0.5, Hh * 0.9); L.sea.width = W * 1.3; L.sea.height = Hh * 0.45;
  L.warm.width = W; L.warm.height = Hh * 0.75;
  if (X.faces && X.FR()) { const F = X.faces(); L.crest.position.set(F.sun.x, F.sun.y); L._crestW = X.FR().k * 900; }
  L.haloT = 0;
}
// the BET readout's centre and size in screen px (the label and the number together)
function betBox() {
  const S = X.S, a = S.words && S.words.bet, n = S.nums && S.nums.bet; if (!a || !n || !a.visible) return null;
  const b1 = a.getBounds(), b2 = n.getBounds(), x0 = Math.min(b1.x, b2.x), y0 = Math.min(b1.y, b2.y), x1 = Math.max(b1.x + b1.width, b2.x + b2.width), y1 = Math.max(b1.y + b1.height, b2.y + b2.height);
  return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, w: x1 - x0, h: y1 - y0 };
}
function tick(t) {
  const dt = Math.min(100, t.deltaMS); L.t += dt;
  const bonus = X.S.bonusBg && X.S.bonusBg.visible && X.S.bonusBg.alpha > 0.5, s = L.t / 1000;
  // Hubris Bet: ease 0..1 toward the switch (about 0.7 s each way)
  const want = X.anteOn && X.anteOn() && X.spinMode && X.spinMode() === 'ANTE' && !bonus ? 1 : 0;
  L.ante += Math.sign(want - L.ante) * Math.min(Math.abs(want - L.ante), dt / 700); const A = L.ante;
  L.warm.visible = L.halo.visible = A > 0.002;
  // the frame's Sun face breathes its own light all the time (a faint 4.6 s glow); Hubris Bet turns it up and speeds it up
  const sb = 0.5 + 0.5 * Math.sin(s * 2 * Math.PI / 4.6);
  L.crest.width = L.crest.height = (L._crestW || 420) * (0.8 + 0.06 * sb); L.crest.alpha = bonus ? 0 : 0.07 + 0.07 * sb;
  if (A > 0.002) {
    const br = 0.5 + 0.5 * Math.sin(s * 2 * Math.PI / 3.2);   // one slow breath for the crest and the bet marker
    L.warm.alpha = A * (0.30 + 0.06 * br);
    const cw = (L._crestW || 420) * ((0.8 + 0.06 * sb) * (1 - A) + (1 + 0.08 * br) * A); L.crest.width = L.crest.height = cw; L.crest.alpha = A * (0.42 + 0.22 * br) + (1 - A) * L.crest.alpha;
    L.haloT -= dt; if (L.haloT <= 0) { L.haloT = 400; L.box = betBox(); }
    if (L.box) { L.halo.position.set(L.box.x, L.box.y); L.halo.width = L.box.w * 1.7; L.halo.height = L.box.h * 2.1; L.halo.alpha = A * 0.42; }   // steady while on: no idle UI pulse (Oz 12-18)
    if (X.S.words && X.S.words.bet) X.S.words.bet.tint = mix(0xffffff, 0xffc890, A * 0.75);
  } else if (X.S.words && X.S.words.bet && X.S.words.bet.tint !== 0xffffff) X.S.words.bet.tint = 0xffffff;
  // the base sky read as a still at 0.26 / 0.22 (motion under 4%): three banks now, a touch stronger and a little faster, each
  // breathing on its own slow loop. Soft blobs only (no edges), so the scene's detail count barely moves (clutter budget).
  L.high.tilePosition.x += dt * 0.009; L.far.tilePosition.x -= dt * 0.016; L.near.tilePosition.x += dt * 0.028;   // about 9, 16 and 28 px a second
  L.high.tint = L.far.tint = L.near.tint = bonus ? 0xf2c890 : mix(0x9fb3c2, 0xe8c4a0, L.ante);
  L.high.alpha = 0.20 + 0.07 * Math.sin(s * 2 * Math.PI / 23 + 2);
  L.far.alpha = 0.33 + 0.07 * Math.sin(s * 2 * Math.PI / 11 + 0.7); L.near.alpha = 0.30 + 0.08 * Math.sin(s * 2 * Math.PI / 17);
  L.sun.tint = bonus ? 0xffb050 : mix(0xf28c28, 0xff9a40, L.ante); L.sun.alpha = (bonus ? 0.20 : 0.11 + 0.08 * L.ante) + (bonus ? 0.10 : 0.07) * (0.5 + 0.5 * Math.sin(s * 2 * Math.PI / 9));
  L.sea.tint = bonus ? 0xf2a050 : 0x4f8fb0; L.sea.alpha = 0.05 + 0.06 * (0.5 + 0.5 * Math.sin(s * 2 * Math.PI / 13 + 1.3));
}
function mix(a, b, k) {
  k = Math.max(0, Math.min(1, k)); const c = (s) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * k);
  return (c(16) << 16) | (c(8) << 8) | c(0);
}
