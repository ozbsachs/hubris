// HUBRIS buy menu: Duel Boost toggle (1.5x ante), Bonus Buy (100x, Wax Flight), Super Bonus (300x, Father and Son with Daedalus
// on reel 6 and a guided Icarus on spin 1), Fate Wheel (220x). Prices come from the server's bet modes, shown in carved digits for the
// current bet. A buy asks once (BUY / BACK) and then plays one round of that mode through game.js. Reads on a phone: one column,
// big rows, each row is one tap target.
import { spr, fitBox, amount } from './fxkit.js';

let X, M = null;
export function initBuy(ctx) { X = ctx; }
export const buyOpen = () => !!M;
export function closeBuy() { if (M) { M.destroy({ children: true }); M = null; X.T('buyClose'); } }

const ROWS = [
  { mode: 'BOOST', title: 't-boost', line: 'l-boost', toggle: true },
  { mode: 'BUY', title: 't-waxflight', line: 'l-wax' },
  { mode: 'SUPER', title: 't-super', line: 'l-father' },
  { mode: 'FATE', title: 't-fate', line: 'l-fate' },
];

function plate(w, h, lit) {
  return new X.PIXI.Graphics().roundRect(-w / 2, -h / 2, w, h, h * 0.28).fill({ color: lit ? 0x3a1410 : 0x14100d, alpha: 0.96 }).stroke({ width: Math.max(2, h * 0.05), color: lit ? 0xe2c27a : 0xb08a3e });
}

export function openBuy() {
  if (X.G.busy || M) return;
  const { PIXI, app, STATE, T } = X;
  const W = app.screen.width, H = app.screen.height, portrait = W / H < 1.2;
  const c = new PIXI.Container(); M = c; X.S.overlay.addChild(c);
  const veil = new PIXI.Graphics().rect(0, 0, W, H).fill({ color: 0x050403, alpha: 0.8 }); veil.eventMode = 'static'; veil.on('pointertap', closeBuy); c.addChild(veil);
  const pw = portrait ? W * 0.94 : Math.min(W * 0.62, H * 1.15), rowH = portrait ? Math.min(H * 0.135, pw * 0.36) : Math.min(H * 0.15, pw * 0.2);
  const headH = rowH * 0.62, ph = headH + rowH * ROWS.length + rowH * 0.25 + rowH * 0.6;
  const px = (W - pw) / 2, py = Math.max(8, (H - ph) / 2);
  const panel = new PIXI.Graphics().roundRect(px, py, pw, ph, 18).fill({ color: 0x14100d, alpha: 0.97 }).stroke({ width: 3, color: 0xb08a3e }); panel.eventMode = 'static'; c.addChild(panel);
  const head = spr('t-bonusbuy'); fitBox(head, pw * 0.6, headH * 0.66); head.position.set(W / 2, py + headH * 0.58); c.addChild(head);
  const pad = pw * 0.04;
  ROWS.forEach((row, i) => {
    const y0 = py + headH + i * rowH, cy = y0 + rowH / 2;
    const cost = X.modeCost(row.mode);
    const g = new PIXI.Graphics().roundRect(px + pad, y0 + rowH * 0.06, pw - pad * 2, rowH * 0.88, 12).fill({ color: row.toggle && STATE.boost ? 0x2a120e : 0x1d1712 }).stroke({ width: 2, color: 0x5a4224 });
    g.eventMode = 'static'; g.cursor = 'pointer'; c.addChild(g);
    const leftW = (pw - pad * 2) * 0.6;
    const t = spr(row.title, 0, 0.5); fitBox(t, leftW * 0.95, rowH * 0.34); t.position.set(px + pad * 2, y0 + rowH * 0.33); c.addChild(t);
    const l = spr(row.line, 0, 0.5); fitBox(l, leftW * 0.95, rowH * 0.17); l.position.set(px + pad * 2, y0 + rowH * 0.66); l.alpha = 0.85; c.addChild(l);
    const rx = px + pw - pad * 2 - (pw - pad * 2) * 0.17;
    // price for the current bet (the base bet x the mode's cost)
    const price = amount(Math.round(STATE.bet * cost), (pw - pad * 2) * 0.3, rowH * 0.22); price.position.set(rx, y0 + rowH * 0.14); c.addChild(price);
    const bw = (pw - pad * 2) * 0.27, bh = rowH * 0.36;
    const b = plate(bw, bh, row.toggle ? STATE.boost : true); b.position.set(rx, y0 + rowH * 0.66); c.addChild(b);
    const bt = spr(row.toggle ? (STATE.boost ? 't-on' : 't-off') : 't-buy'); fitBox(bt, bw * 0.7, bh * 0.62); bt.position.set(rx, y0 + rowH * 0.66); c.addChild(bt);
    g.on('pointertap', () => {
      if (row.toggle) { STATE.boost = !STATE.boost; X.refreshHud(); T('boost', STATE.boost); closeBuy(); openBuy(); return; }
      confirm(row, cost);
    });
  });
  const by = py + ph - rowH * 0.42, back = plate(pw * 0.3, rowH * 0.42, false); back.position.set(W / 2, by); back.eventMode = 'static'; back.cursor = 'pointer'; back.on('pointertap', closeBuy); c.addChild(back);
  const bk = spr('t-back'); fitBox(bk, pw * 0.2, rowH * 0.26); bk.position.set(W / 2, by); c.addChild(bk);
  if (X.STATIC) {   // the static play page: say plainly it is play money on a local sample (small text in the game's own font, assets/fonts)
    const note = new PIXI.Text({ text: 'PLAY MONEY ONLY. LOCAL SAMPLE OF THE MATH, NO REAL MONEY.', style: { fontFamily: 'HubrisBody', fontWeight: '700', fontSize: Math.max(11, Math.round(rowH * 0.12)), fill: 0xb08a3e, letterSpacing: 1 } });
    note.anchor.set(0.5); note.position.set(W / 2, py + headH + ROWS.length * rowH + rowH * 0.11); if (note.width > pw * 0.92) note.scale.set(pw * 0.92 / note.width); c.addChild(note);
  }
  X.RECTS.buyMenu = { x: px, y: py, w: pw, h: ph };
  T('buyOpen');
}

function confirm(row, cost) {
  const { PIXI, app, STATE, T } = X;
  closeBuy();
  const W = app.screen.width, H = app.screen.height, u = Math.min(W, H), portrait = W / H < 1.2;
  const c = new PIXI.Container(); M = c; X.S.overlay.addChild(c);
  const veil = new PIXI.Graphics().rect(0, 0, W, H).fill({ color: 0x050403, alpha: 0.84 }); veil.eventMode = 'static'; c.addChild(veil);
  const pw = portrait ? W * 0.92 : Math.min(W * 0.5, H * 0.95), ph = pw * (portrait ? 0.95 : 0.62), px = (W - pw) / 2, py = (H - ph) / 2;
  c.addChild(new PIXI.Graphics().roundRect(px, py, pw, ph, 18).fill({ color: 0x14100d, alpha: 0.97 }).stroke({ width: 3, color: 0xb08a3e }));
  const t = spr(row.title); fitBox(t, pw * 0.84, ph * 0.17); t.position.set(W / 2, py + ph * 0.16); c.addChild(t);
  const l = spr(row.line); fitBox(l, pw * 0.86, ph * 0.08); l.position.set(W / 2, py + ph * 0.32); c.addChild(l);
  const price = amount(Math.round(STATE.bet * cost), pw * 0.7, ph * 0.17); price.position.set(W / 2, py + ph * 0.43); c.addChild(price);
  const can = STATE.balance >= Math.round(STATE.bet * cost);
  const bw = pw * 0.36, bh = ph * 0.16, yb = py + ph * 0.8;
  const buy = plate(bw, bh, can); buy.position.set(W / 2 + pw * 0.21, yb); buy.alpha = can ? 1 : 0.4; c.addChild(buy);
  const bt = spr('t-buy'); fitBox(bt, bw * 0.6, bh * 0.6); bt.position.set(buy.x, yb); bt.alpha = buy.alpha; c.addChild(bt);
  const back = plate(bw, bh, false); back.position.set(W / 2 - pw * 0.21, yb); c.addChild(back);
  const bk = spr('t-back'); fitBox(bk, bw * 0.6, bh * 0.6); bk.position.set(back.x, yb); c.addChild(bk);
  back.eventMode = 'static'; back.cursor = 'pointer'; back.on('pointertap', () => { closeBuy(); openBuy(); });
  veil.on('pointertap', closeBuy);
  if (can) { buy.eventMode = 'static'; buy.cursor = 'pointer'; buy.on('pointertap', () => { closeBuy(); T('buy', row.mode); X.playRound(row.mode); }); }
  X.RECTS.buyConfirm = { x: px, y: py, w: pw, h: ph };
  T('buyConfirm', row.mode);
}

// test hook: buy a mode without the taps (same path as the BUY button)
export function buyNow(mode) { closeBuy(); X.T('buy', mode); return X.playRound(mode); }
