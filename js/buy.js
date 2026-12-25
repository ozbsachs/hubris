// HUBRIS flight selection. Prices arrive from the authenticated modes or rules.json.
// Never display modeCost's base fallback as a quote for a mode which is not live yet.
import { carveTitles, metalNumber } from './lettering.js';
import { closeIntro, mountPanel, figure } from './intro.js';

let X, M, resize, selected, SF;
export function initBuy(ctx) {
  X = ctx;
  // Sun Flight's head start comes from the rules data (rules.json superFlight). initRules runs right after this, in the same task.
  queueMicrotask(() => X.ruleBook?.then(d => { SF = d.superFlight || null; }, () => {}));
}
export const buyOpen = () => !!M;
export function closeBuy() {
  if (!M) return;
  resize.disconnect();
  window.removeEventListener('resize', bounds);
  M.remove(); M = selected = null;
  delete X.RECTS.buyMenu;
  X.T('buyClose');
}

function bounds() {
  if (!M) return;
  // Layout box, not the painted one: the entrance scale and the confirm turn must not shrink the reported panel.
  const shop = M.querySelector('.hb-shop'), wrap = shop.parentNode;
  X.RECTS.buyMenu = { x: wrap.offsetLeft + shop.offsetLeft, y: wrap.offsetTop + shop.offsetTop, w: shop.offsetWidth, h: shop.offsetHeight };
}

function quote(mode) {
  const { STATE } = X, m = STATE.modes[mode];
  if (![m?.cost, m?.costMultiplier, STATE.prices?.[mode]].some(n => Number.isFinite(+n) && +n > 0)) return null;
  const factor = X.modeCost(mode);
  if (!Number.isFinite(factor) || factor <= 0) return null;
  return { mode, factor, price: Math.round(STATE.bet * factor), bet: STATE.bet };
}

export function openBuy() {
  if (X.G.busy || X.G.noBuy || M) return;
  closeIntro();
  M = document.createElement('div'); M.id = 'hb-buy';
  M.setAttribute('role', 'dialog'); M.setAttribute('aria-modal', 'true');
  M.setAttribute('aria-label', X.socialText('Bonus Buy'));
  M.innerHTML = `<style>${css}</style><div class="hb-wrap"><div class="hb-shop" tabindex="-1"></div></div>`;
  mountPanel(M);
  M.addEventListener('click', e => {
    if (e.target === M) { closeBuy(); return; }
    const button = e.target.closest('button');
    if (!button || button.disabled || X.G.busy || X.G.noBuy) return;
    const mode = button.dataset.mode;
    if (mode === 'back') { back(); return; }
    if (mode === 'bet-' || mode === 'bet+') {   // the bet steps here too: every price on the panel follows it
      X.stepBet(mode === 'bet+' ? 1 : -1); selected = null; draw('refresh');
      const k = M.querySelector(`[data-mode="${mode}"]`); if (k && !k.disabled) k.focus({ preventScroll: true });
      return;
    }
    if (mode === 'ANTE') {
      const on = X.anteOn();
      if (on || quote('ANTE')) { X.setAnte(!on); draw('ante'); M.querySelector('[data-mode=ANTE]').focus({ preventScroll: true }); }
      return;
    }
    const q = quote(mode);
    if (!q || q.price > X.STATE.balance) { selected = null; draw('refresh'); return; }
    if (!selected || selected.mode !== mode || selected.price !== q.price || selected.bet !== q.bet) {
      selected = q; draw('confirm'); X.T('buyConfirm', mode); return;
    }
    closeBuy(); X.T('buy', mode); X.playRound(mode);
  });
  M.addEventListener('keydown', e => {
    // A held Space or Enter cannot activate both steps.
    if (e.code === 'Space' || e.key === 'Enter') { e.stopPropagation(); if (e.repeat) e.preventDefault(); }
    if (e.key === 'Escape') { e.preventDefault(); back(); }
  });
  resize = new ResizeObserver(bounds);
  resize.observe(M.querySelector('.hb-shop'));
  window.addEventListener('resize', bounds);
  draw('open');
  X.T('buyOpen', quote('BUY')?.factor ?? null);
}

function back() { if (selected) { selected = null; draw('back'); } else closeBuy(); }
// kind picks the motion: open (panel and card entrance), confirm and back (the panel turns), ante (the switch knob travels), refresh (none).
function draw(kind = 'refresh') {
  const panel = M.querySelector('.hb-shop'), on = X.anteOn(), ante = quote('ANTE');
  const key = (mode, name, disabled = false) =>
    `<button type="button" data-mode="${mode}" ${disabled ? 'disabled' : ''}>${name}</button>`;
  const price = q => q ? `<span class="hb-sum" data-units="${q.price}"></span>` : '<span class="hb-wait">Unavailable</span>';
  // Each card is one of the game's own paintings with its figure: Daedalus warns, Icarus flies, the Sun waits.
  const ART = { ANTE: '<img src="assets/bonus/daedalus.webp" alt="">', BUY: `<div class="hb-icarus">${figure}</div>`,
    SUPER: `<img src="assets/fx/sundisc.webp" alt="">${SF ? '<span class="hb-min"></span>' : ''}` };
  const card = (mode, name, rule) => {
    const bet = mode === 'ANTE', q = bet ? ante : quote(mode), short = !bet && q && q.price > X.STATE.balance;
    return `<article class="hb-${mode}"><i class="card-sun" aria-hidden="true"></i><h3>${name}</h3><div class="hb-art" aria-hidden="true">${ART[mode]}</div><p>${short ? 'Not enough balance.' : rule}</p>
      <div class="hb-action"><div class="hb-rate">${price(q)}${bet && q ? '<small>per spin</small>' : ''}</div>${bet ? key('ANTE', on ? 'On' : 'Off', !q && !on) : key(mode, 'Buy', !q || short)}</div></article>`;
  };
  const spins = X.bonusSpins ? `${X.bonusSpins} free spins` : 'Free spins';
  const options = {
    ANTE: ['Hubris Bet', 'More chances to start a flight.'],
    BUY: ['Wax Flight', `${spins}. Fire scars stay.`],
    SUPER: ['Super Sun Flight', SF ? `${spins}. ${SF.startScars} fire scars to start. Suns x${SF.minSun} or higher.` : `${spins} with a head start.`],
  };
  panel.classList.toggle('hb-confirm', !!selected);
  panel.parentNode.classList.toggle('hb-confirm', !!selected);
  panel.dataset.anim = kind;
  const choices = selected ? card(selected.mode, ...options[selected.mode]) : Object.entries(options).map(([mode, info]) => card(mode, ...info)).join('');
  panel.innerHTML = `
    <header><h2>${selected ? 'Confirm flight' : 'Bonus Buy'}</h2>
      <footer>${key('back', 'Back')}</footer></header>
    <div class="hb-options">${choices}</div>
    <div class="hb-base">${selected ? '' : key('bet-', '−', X.STATE.betIdx <= 0)}<strong>Bet</strong>${price({ price: X.STATE.bet })}${selected ? '' : key('bet+', '+', X.STATE.betIdx >= X.STATE.levels.length - 1)}</div>`;
  for (const key of panel.querySelectorAll('.hb-base button')) {
    key.setAttribute('aria-label', X.socialText(key.dataset.mode === 'bet-' ? 'Decrease bet' : 'Increase bet'));
  }
  X.socialize(panel);
  if (!selected) {
    const toggle = panel.querySelector('[data-mode=ANTE]');
    toggle.setAttribute('aria-pressed', String(on));
    toggle.setAttribute('aria-label', X.socialText('Hubris Bet'));
  }
  for (const node of panel.querySelectorAll('.hb-sum')) node.append(metalNumber(X, X.money(+node.dataset.units)));
  carveTitles(panel, 'h2, h3, strong, button');
  const min = panel.querySelector('.hb-min'); if (min) min.append(metalNumber(X, 'x' + SF.minSun));
  panel.focus({ preventScroll: true }); bounds();
}

// Direct test hook, retaining the existing forced-book path.


const css = `
#hb-buy {
  --rim:min(4.6vw,7.2vh); --side:min(4vw,6.2vh); --bh:clamp(44px,7.2vh,66px);
  position:fixed; inset:0; z-index:20; display:flex; align-items:center; justify-content:center;
  padding:max(8px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));
  color:#ffedc2; font:700 clamp(15px,min(1.45vw,2.6vh),25px)/1.08 HubrisBody; font-variant-numeric:lining-nums; text-align:center;
  background:radial-gradient(ellipse at 50% 45%,#0c1a2299,#04070af2 82%),url(assets/ui/bg-land@0.72x.jpg) center / cover; animation:hb-fade 200ms ease-out both;
}
#hb-buy, #hb-buy * { box-sizing:border-box; }
#hb-buy h2,#hb-buy h3,#hb-buy p { margin:0; }
#hb-buy .hb-wrap { width:min(100%,150vh); height:min(100%,900px); display:flex; justify-content:center; }
#hb-buy .hb-shop { position:relative; width:100%; height:100%; min-height:0; overflow:hidden auto; overscroll-behavior:contain; touch-action:pan-y; outline:0;
  display:grid; grid-template-rows:auto minmax(0,1fr); gap:min(2.2vh,18px); }
#hb-buy .hb-cut,#hb-buy .hb-metal { display:block; max-width:100%; object-fit:contain; }
/* Bonus paintings above a single bet control. No box round it all: the three framed paintings are the menu. */
#hb-buy header { display:grid; grid-template-columns:1fr auto 1fr; align-items:center; gap:min(1vh,8px) 10px; }
#hb-buy h2 { grid-area:1 / 2; } #hb-buy h2 .hb-cut { height:clamp(22px,5.4vh,48px); }
#hb-buy .hb-base { grid-area:2 / 1 / auto / -1; display:flex; align-items:center; justify-content:center; gap:12px; }
#hb-buy .hb-base strong .hb-cut { height:clamp(16px,2.9vh,26px); }
#hb-buy .hb-base .hb-metal { height:clamp(24px,4.4vh,40px); max-width:none; }
#hb-buy footer { grid-area:1 / 3; justify-self:end; display:flex; align-items:center; gap:8px; }
#hb-buy footer small { font-size:13px; max-width:120px; }
#hb-buy .hb-options { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:min(1.4vw,2.4vh); min-height:0; }
/* A card: the painting fills it, the figure stands in the middle, the carved frame goes round (the intro cards' frame). */
#hb-buy article { position:relative; isolation:isolate; min-width:0; min-height:0; display:grid; grid-template-rows:auto minmax(0,1fr) auto auto; justify-items:center; gap:min(1vh,8px);
  padding:calc(var(--rim)*1.5) calc(var(--rim)*.85) calc(var(--rim)*.85); filter:drop-shadow(0 8px 8px #05030299); }
#hb-buy article:before,#hb-buy article:after { content:''; position:absolute; pointer-events:none; }
#hb-buy article:before { inset:calc(var(--rim)*.56); z-index:-2; background:var(--scene); box-shadow:inset 0 -9.5em 4.5em -2em #0a0608f2,inset 0 5.2em 2.6em -1em #0a0608ee; }
#hb-buy article:after { inset:0; z-index:-1; border-image:url(assets/frame/slim.webp) 132 / calc(var(--rim)*1.05) stretch; }
#hb-buy .card-sun { position:absolute; z-index:1; left:50%; top:0; width:calc(var(--rim)*2.1); aspect-ratio:986/963; transform:translate(-50%,-30%); background:url(assets/frame/sun.webp) center / contain no-repeat; filter:drop-shadow(0 3px 4px #0009); pointer-events:none; }
#hb-buy .hb-ANTE { --scene:url(assets/bonus/bg-father-full.jpg) 72% center / cover; }
#hb-buy .hb-BUY { --scene:url(assets/bonus/bg-wax-full.jpg) center / cover; }
#hb-buy .hb-SUPER { --scene:radial-gradient(circle at 50% 42%,#ffe9a8 0,#ffb338 26%,#ec6a17 58%,#9c2a0e 100%),url(assets/bonus/bg-sun-full.jpg) center / cover; }
#hb-buy .hb-SUPER:before { background-blend-mode:multiply,normal; }
#hb-buy h3 { max-width:100%; } #hb-buy h3 .hb-cut { height:clamp(18px,3.9vh,36px); }
#hb-buy .hb-art { position:relative; width:100%; height:100%; min-height:0; display:grid; place-items:center; container-type:size; }
#hb-buy .hb-art>img,#hb-buy .hb-icarus { position:absolute; height:100%; max-width:100%; object-fit:contain; filter:drop-shadow(0 6px 8px #0008); }
#hb-buy .hb-icarus { width:min(100cqw,100cqh); height:min(100cqw,100cqh); max-width:none; }
#hb-buy .hb-icarus i { position:absolute; background:url(assets/rigs/mascot/mascot.png) no-repeat; }
#hb-buy .hb-art span { position:absolute; width:34%; display:flex; justify-content:center; } #hb-buy .hb-art span .hb-metal { height:clamp(26px,6.6vh,62px); }
#hb-buy p { text-wrap:balance; text-shadow:0 1px 3px #0a0608,0 1px 5px #0a0608; min-height:2.16em; display:flex; align-items:center; }
#hb-buy .hb-action { width:100%; display:grid; justify-items:center; gap:min(.8vh,6px); }
#hb-buy .hb-sum .hb-metal { height:clamp(25px,4.9vh,46px); } #hb-buy .hb-sum { max-width:100%; }
#hb-buy .hb-rate { display:flex; align-items:center; justify-content:center; gap:6px; max-width:100%; min-width:0; } #hb-buy .hb-rate small { font-size:.86em; white-space:nowrap; text-shadow:0 1px 4px #0a0608; }
#hb-buy .hb-confirm .hb-options { grid-template-columns:min(100%,66vh); justify-content:center; box-sizing:border-box; padding-top:1.6vh; }
#hb-buy button { font:inherit; display:grid; place-items:center; padding:6px 10px; width:min(100%,190px); min-height:44px; height:var(--bh); border:0; background:none; position:relative; isolation:isolate; cursor:pointer; }
#hb-buy button .hb-cut { height:clamp(16px,3.1vh,28px); }
#hb-buy button:before { content:''; position:absolute; inset:0; z-index:-1; border-image:url(assets/keys/slab-fire.webp) 24% fill / 13px stretch; filter:none; }
#hb-buy button[data-mode=back]:before,#hb-buy button[aria-pressed=false]:before,#hb-buy .hb-base button:before { border-image-source:url(assets/keys/slab.webp); filter:none; }
#hb-buy footer button { width:clamp(76px,11vw,130px); }
#hb-buy .hb-base button { --bh:44px; width:44px; padding:0; font-size:26px; line-height:1; }
#hb-buy button:disabled { opacity:.46; cursor:default; }
#hb-buy button:active:enabled { transform:translateY(1px) scale(.97); }
#hb-buy button:focus-visible { outline:2px solid #f9d183; outline-offset:1px; }
@media (hover:hover) { #hb-buy button:hover:enabled { filter:brightness(1.14); } }
#hb-buy .hb-wait { color:#e7cda2; }
/* Motion only when it opens, turns to confirm or goes back */
#hb-buy .hb-shop[data-anim=open] article { animation:hb-card 360ms cubic-bezier(.2,.8,.3,1) both; }
#hb-buy .hb-shop[data-anim=open] article:nth-child(2) { animation-delay:80ms; } #hb-buy .hb-shop[data-anim=open] article:nth-child(3) { animation-delay:160ms; }
#hb-buy .hb-shop[data-anim=confirm] article,#hb-buy .hb-shop[data-anim=back] article { animation:hb-card 260ms cubic-bezier(.2,.8,.3,1) both; }
@keyframes hb-fade { from { opacity:0; } }
@keyframes hb-card { from { opacity:0; transform:translateY(8%); } }
@media (max-aspect-ratio:11/10) {   /* phone portrait: three wide paintings, the figure on the left */
  #hb-buy { --rim:min(7vw,3.3vh); --side:min(7.2vw,3.5vh); --bh:clamp(44px,5.6vh,58px); font-size:clamp(14px,min(4.1vw,2.1vh),24px); background:radial-gradient(ellipse at 50% 45%,#0c1a2299,#04070af2 90%),url(assets/ui/bg-port@0.72x.jpg) center / cover; }
  #hb-buy .hb-wrap { width:min(100%,70vh); height:min(100%,1180px); }
  #hb-buy h2 .hb-cut { height:clamp(22px,min(7.4vw,3.8vh),50px); }
  #hb-buy .hb-options { grid-template:repeat(3,minmax(0,1fr)) / 100%; gap:min(1vh,10px); }
  #hb-buy .hb-shop:not(.hb-confirm) article { grid-template:auto minmax(0,1fr) auto / 34% minmax(0,1fr); gap:min(.7vh,7px) 4%; }
  #hb-buy .hb-shop:not(.hb-confirm) article:before { box-shadow:inset -14em 0 5em -3em #0a0608e6; }
  #hb-buy .hb-shop:not(.hb-confirm) .hb-art { grid-area:1 / 1 / -1 / 2; }
  #hb-buy .hb-shop:not(.hb-confirm) :is(h3,p,.hb-action) { grid-column:2; }
  #hb-buy h3 .hb-cut { height:clamp(17px,min(5.6vw,2.9vh),36px); }
  #hb-buy .hb-shop:not(.hb-confirm) .hb-action { grid-template-columns:minmax(0,1fr) minmax(76px,42%); align-items:center; }
  #hb-buy .hb-shop:not(.hb-confirm) .hb-rate { flex-direction:column; gap:0; }
  #hb-buy .hb-art span .hb-metal { height:clamp(22px,4vh,44px); }
  #hb-buy button .hb-cut { height:clamp(16px,2.4vh,26px); }
  #hb-buy .hb-confirm .hb-options { grid-template:min(100%,62vh) / 100%; align-content:center; }
}
@media (min-aspect-ratio:11/10) and (max-height:515px) {   /* phone on its side: one header row */
  #hb-buy { --rim:6vh; --side:5.6vh; font-size:13.5px; }
  #hb-buy .hb-wrap { width:min(100%,205vh); }
  #hb-buy .hb-shop { gap:4px; }
  #hb-buy .hb-base { grid-area:1 / 1; justify-content:flex-start; gap:7px; }
  #hb-buy article { gap:3px; }
  #hb-buy .hb-action { grid-template-columns:minmax(0,1fr) minmax(70px,46%); align-items:center; }
  #hb-buy .hb-rate { flex-direction:column; gap:0; } #hb-buy .hb-rate small { font-size:12px; line-height:1; }
  #hb-buy .hb-confirm .hb-options { grid-template-columns:min(100%,100vh); }
}
@media (min-aspect-ratio:11/10) and (max-height:320px) {   /* popout: no room for the rule line, the rules page has it */
  #hb-buy { --rim:13px; --side:13px; padding:4px 6px; }
  #hb-buy p { display:none; }
  #hb-buy article { grid-template-rows:auto minmax(0,1fr) auto; padding:21px 11px 11px; }
  #hb-buy .hb-confirm p { display:flex; min-height:0; font-size:12px; } #hb-buy .hb-confirm article { grid-template-rows:auto minmax(0,1fr) auto auto; } #hb-buy .hb-confirm .hb-options { grid-template-columns:min(100%,150vh); }
  #hb-buy .hb-action { grid-template-columns:minmax(0,1fr) minmax(48px,48%); gap:3px; }
  #hb-buy .hb-base { gap:3px; } #hb-buy .hb-base strong { display:none; }
  #hb-buy h2 .hb-cut { height:19px; } #hb-buy h3 .hb-cut { height:15px; } #hb-buy button .hb-cut { height:14px; } #hb-buy button { padding:4px 5px; }
  #hb-buy .hb-sum .hb-metal { height:20px; } #hb-buy footer button { width:62px; } #hb-buy footer small { display:none; }
}

#hb-buy .hb-shop { grid-template-rows:auto minmax(0,1fr) auto; }
#hb-buy header small { grid-area:1 / 1; font-size:13px; text-align:left; max-width:180px; opacity:.86; }
@media (max-aspect-ratio:11/10) {
  #hb-buy header { grid-template-columns:minmax(0,1fr) auto; gap:3px 12px; }
  #hb-buy header h2 { grid-area:1 / 1; justify-self:start; }
  #hb-buy header small { grid-area:2 / 1; max-width:none; }
  #hb-buy header footer { grid-area:1 / 2 / 3 / 3; }
  #hb-buy footer button { width:clamp(62px,20vw,106px); padding:6px; }
}
@media (max-height:320px) { #hb-buy header small { display:none; } }
#hb-buy .hb-base { grid-area:3 / 1; justify-self:center; display:grid; grid-template-columns:var(--k) minmax(80px,auto) var(--k);
  grid-template-rows:auto auto; column-gap:clamp(9px,1.7vw,26px); row-gap:1px; justify-items:center; --k:clamp(44px,7.2vh,66px); }
#hb-buy .hb-base strong { grid-area:1 / 2; }
#hb-buy .hb-base strong .hb-cut { height:clamp(12px,2.3vh,23px); }
#hb-buy .hb-base .hb-sum { grid-area:2 / 2; }
#hb-buy .hb-base .hb-metal { height:clamp(21px,4vh,38px); }
#hb-buy .hb-base button { grid-area:1 / 1 / 3 / 2; width:var(--k); height:var(--k); }
#hb-buy .hb-base button:last-child { grid-column:3; }
#hb-buy .hb-base button:before { border-image:none; background:url(assets/keys/key-minus.webp) center / contain no-repeat; }
#hb-buy .hb-base button:last-child:before { background-image:url(assets/keys/key-plus.webp); }
#hb-buy .hb-base button .hb-cut { display:none; }
@media (max-height:320px) { #hb-buy .hb-base .hb-sum { grid-row:1 / 3; } }
@media (prefers-reduced-motion:reduce) { #hb-buy, #hb-buy * { animation:none !important; } }
`;
