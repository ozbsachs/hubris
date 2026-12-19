// HUBRIS flight selection. Prices arrive from the authenticated modes or rules.json.
// Never display modeCost's base fallback as a quote for a mode which is not live yet.
import { carveTitles, metalNumber } from './lettering.js';
import { closeIntro, mountPanel } from './intro.js';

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
  M.innerHTML = `<style>${css}</style><div class="hb-wrap"><i class="hb-crest" aria-hidden="true"></i><div class="hb-shop" tabindex="-1"></div></div>`;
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
  const flight = (mode, name, rule) => {
    const q = quote(mode), short = q && q.price > X.STATE.balance;
    return `<article class="hb-${mode}">
      <div class="hb-paint" aria-hidden="true"></div>
      <h3>${name}</h3><p>${short ? 'Not enough balance.' : rule}</p>
      <div class="hb-action">${price(q)}${key(mode, 'Buy', !q || short)}</div>
    </article>`;
  };
  const options = {
    BUY: ['Wax Flight', X.bonusSpins ? `${X.bonusSpins} free spins with lasting fire scars.` : 'Free spins with lasting fire scars.'],
    SUPER: ['Sun Flight', SF ? `Wax Flight with ${SF.startScars} fire scars already on the board. Suns land at x${SF.minSun} or higher.` : 'Wax Flight with a head start.'],
  };
  panel.classList.toggle('hb-confirm', !!selected);
  panel.parentNode.classList.toggle('hb-confirm', !!selected);
  panel.dataset.anim = kind;
  const choices = selected ? flight(selected.mode, ...options[selected.mode]) :
    Object.entries(options).map(([mode, info]) => flight(mode, ...info)).join('');
  panel.innerHTML = `
    <header><h2>${selected ? 'Confirm flight' : 'Bonus Buy'}</h2>
      <div class="hb-base">${selected ? '' : key('bet-', '−', X.STATE.betIdx <= 0)}<strong>Bet</strong>${price({ price: X.STATE.bet })}${selected ? '' : key('bet+', '+', X.STATE.betIdx >= X.STATE.levels.length - 1)}</div></header>
    <div class="hb-options">${choices}</div>
    ${selected ? '' : `<aside><div><h3>Hubris Bet</h3><p>More chances at Wax Flight.</p></div>
      <div class="hb-rate">${price(ante)}${ante ? '<small>per spin</small>' : ''}</div>
      ${key('ANTE', on ? 'On' : 'Off', !ante && !on)}</aside>`}
    <footer>${key('back', 'Back')}${X.STATIC ? '<small>Play money only. Local sample.</small>' : ''}</footer>`;
  X.socialize(panel);
  if (!selected) {
    const toggle = panel.querySelector('[data-mode=ANTE]');
    toggle.setAttribute('aria-pressed', String(on));
    toggle.setAttribute('aria-label', X.socialText('Hubris Bet'));
  }
  for (const node of panel.querySelectorAll('.hb-sum')) node.append(metalNumber(X, X.money(+node.dataset.units)));
  carveTitles(panel, 'h2, h3, strong, button');
  // Hubris Bet is a switch: a sun knob travels along the slab and warms it when on. The carved On / Off label stays.
  const sw = panel.querySelector('[data-mode=ANTE]');
  if (sw) { sw.classList.add('hb-switch'); const knob = document.createElement('i'); knob.className = 'hb-knob'; knob.setAttribute('aria-hidden', 'true'); sw.prepend(knob); }
  panel.focus({ preventScroll: true }); bounds();
}

// Direct test hook, retaining the existing forced-book path.
export function buyNow(mode = 'BUY') { closeIntro(); closeBuy(); X.T('buy', mode); return X.playRound(mode); }

const css = `
#hb-buy {
  position:fixed; inset:0; z-index:20; display:flex; align-items:center; justify-content:center;
  padding:max(8px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));
  color:#ffebc3; font:700 clamp(16px,2.5vh,23px)/1.1 HubrisBody; background:radial-gradient(ellipse at 50% 50%,#0a0507c8,#050304f0 78%);
  animation:hb-fade 200ms ease-out both;
}
#hb-buy, #hb-buy * { box-sizing:border-box; }
/* The panel: a Carved Slab frame around the dimmed base sky, a gold sun crest on its top edge (the splash cards' crest). */
#hb-buy .hb-wrap { position:relative; width:min(820px,100%); max-height:100%; display:flex; flex-direction:column; perspective:1400px;
  filter:drop-shadow(0 14px 18px #000b); animation:hb-pop 300ms cubic-bezier(.2,.9,.3,1.1) both; }
#hb-buy .hb-wrap.hb-confirm { width:min(485px,100%); }
#hb-buy .hb-crest { position:absolute; left:50%; top:0; z-index:2; width:clamp(50px,9.5vh,84px); aspect-ratio:272/250; transform:translate(-50%,-60%);
  background:url(assets/bonus/sunorn.webp) center / contain no-repeat; pointer-events:none; filter:drop-shadow(0 3px 3px #0009); animation:hb-crest 520ms 120ms cubic-bezier(.3,.7,.4,1) both; }
#hb-buy .hb-shop { --pad:clamp(9px,2vh,19px); width:100%; max-height:100%; min-height:0; overflow:auto; overscroll-behavior:contain; touch-action:pan-y;
  outline:0; display:grid; gap:var(--pad); border:var(--pad) solid transparent; border-image:url(assets/ui/slab-blank.webp) 24% stretch;
  background:radial-gradient(ellipse at 50% -10%,#5a2c1640,transparent 58%) padding-box,linear-gradient(#1a100cb8,#0c0706e0) padding-box,url(assets/ui/bg-land@0.72x.jpg) center 30% / cover padding-box;
  box-shadow:inset 0 0 0 1px #000,inset 0 4px 12px #000d; padding:var(--pad); transform-origin:50% 50%; }
#hb-buy .hb-shop[data-anim=confirm] { animation:hb-turn 380ms cubic-bezier(.2,.8,.3,1) both; }
#hb-buy .hb-shop[data-anim=back] { animation:hb-turn-back 380ms cubic-bezier(.2,.8,.3,1) both; }
#hb-buy .hb-shop.hb-confirm { width:100%; }
#hb-buy h2,#hb-buy h3,#hb-buy p { margin:0; }
#hb-buy header,#hb-buy aside,#hb-buy .hb-base,#hb-buy footer,#hb-buy .hb-action { display:flex; align-items:center; justify-content:space-between; gap:8px; }
/* A carved gold line under the title row. */
#hb-buy header { position:relative; padding-bottom:max(3px,calc(var(--pad)*.45)); }
#hb-buy header:after { content:''; position:absolute; left:2%; right:2%; bottom:0; height:2px; background:linear-gradient(90deg,transparent,#894320 14%,#f8cf75 50%,#894320 86%,transparent); box-shadow:0 1px 0 #0008; }
#hb-buy .hb-base { max-width:52%; min-width:0; }
#hb-buy h2,#hb-buy h3 { min-width:0; }
#hb-buy .hb-cut,#hb-buy .hb-metal { max-width:100%; object-fit:contain; height:1.33em; }
#hb-buy .hb-metal { height:1.75em; }
#hb-buy h2 .hb-cut { height:1em; }
#hb-buy h3 .hb-cut { height:1.08em; }
#hb-buy .hb-base .hb-cut { height:1em; }
#hb-buy .hb-base strong { flex-shrink:0; }
#hb-buy .hb-sum { min-width:0; }
/* The bet in the header keeps its full size (79-fresh-review-v9 #10: it was squeezed to ~7 px on a phone); the title gives way. */
#hb-buy .hb-base .hb-sum { flex-shrink:0; }
#hb-buy .hb-base .hb-metal { max-width:none; width:auto; height:1.45em; }
@media (max-height: 320px) { #hb-buy .hb-base .hb-metal { height:1.65em; } }
#hb-buy .hb-options { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:var(--pad); }
#hb-buy .hb-confirm .hb-options { grid-template-columns:100%; }
/* Cards: dark stone with a bronze rim, the painting set in a carved recess. */
#hb-buy article { position:relative; background:linear-gradient(#2c1a14,#170d0b); box-shadow:0 0 0 1px #0b0504,0 0 0 2px #8a5a2c99,0 6px 12px #0009;
  display:grid; grid-template-rows:minmax(80px,21vh) auto 1fr auto; gap:8px; align-items:center; text-align:center; transition:transform 160ms ease-out,box-shadow 160ms ease-out; }
#hb-buy .hb-SUPER { background:linear-gradient(#2c1822,#170c12); }
#hb-buy .hb-shop[data-anim=open] article { animation:hb-card 360ms cubic-bezier(.2,.8,.3,1) both; }
#hb-buy .hb-shop[data-anim=open] article:nth-child(1) { animation-delay:120ms; }
#hb-buy .hb-shop[data-anim=open] article:nth-child(2) { animation-delay:200ms; }
#hb-buy .hb-shop[data-anim=open] aside { animation:hb-fade 300ms 300ms ease-out both; }
#hb-buy .hb-shop[data-anim=open] footer { animation:hb-fade 300ms 360ms ease-out both; }
#hb-buy .hb-paint { position:relative; overflow:hidden; align-self:stretch; box-shadow:inset 0 0 0 1px #000a,inset 0 -16px 16px -10px #0c0708d0,inset 0 10px 12px -10px #0c0708b0;
  background:url(assets/fx/feather.webp) center 55% / auto 84% no-repeat,url(assets/bonus/bg-wax.jpg) center 39% / cover; }
/* Sun Flight: the noon painting, warmed (79-fresh-review-v9 #9) but no longer burnt flat (80-fresh-review #7): a soft heat ramp keeps
   the white sun disc and its gold ring, warms the sky towards the edges and lets the sea read below, still hotter than Wax Flight. */
#hb-buy .hb-SUPER .hb-paint { background:radial-gradient(ellipse 70% 80% at 50% 26%,#fff 0 24%,#ffd49c 50%,#ee8c46 84%,#cf6c2c 100%) center / cover,
  url(assets/bonus/bg-sun.jpg) center 36% / cover; background-blend-mode:multiply,normal; filter:sepia(.26) saturate(1.55) contrast(1.15) brightness(.97); }
/* A slow, faint light pass over each painting, the two cards out of step. */
#hb-buy .hb-paint:after { content:''; position:absolute; top:0; bottom:0; left:0; width:45%; pointer-events:none;
  background:linear-gradient(100deg,transparent 0,#fff1cc00 20%,#fff1cc38 50%,#fff1cc00 80%,transparent 100%); transform:translateX(-110%); animation:hb-glint 5600ms 900ms ease-in-out infinite; }
#hb-buy .hb-paint:after { display:none; }   /* no idle light sweep over the cards (Oz 12-18) */
#hb-buy article h3 { display:flex; justify-content:center; }
#hb-buy article p { padding:0 9px; text-wrap:balance; }
#hb-buy .hb-action { padding:0 var(--pad) var(--pad); }
#hb-buy .hb-wait { color:#d7ba90; font-size:.95em; }
#hb-buy aside { position:relative; }
#hb-buy .hb-rate { max-width:32%; text-align:center; margin-left:auto; }
#hb-buy .hb-rate small { display:block; margin-top:-3px; }
#hb-buy button { --bh:clamp(44px,7vh,66px); font:inherit; display:grid; place-items:center; padding:6px 8px; width:clamp(78px,13vw,134px); min-height:44px; height:var(--bh); border:0;
  background:none; position:relative; isolation:isolate; cursor:pointer; flex-shrink:0; transition:transform 120ms ease-out,filter 150ms ease-out; }
#hb-buy button:before { content:''; position:absolute; inset:0; z-index:-1; border-image:url(assets/ui/slab-blank.webp) 24% fill / 13px stretch; filter:brightness(.6) sepia(.65) saturate(3.8) hue-rotate(338deg); transition:filter 220ms ease-out; }
#hb-buy button[data-mode=back]:before,#hb-buy button[aria-pressed=false]:before { filter:brightness(.5) saturate(.6); }
#hb-buy button:disabled { opacity:.46; cursor:default; }
#hb-buy .hb-base button { --bh:clamp(34px,5.2vh,46px); width:var(--bh); min-height:34px; min-width:34px; padding:0; font-size:1.25em; line-height:1; flex-shrink:0; }
#hb-buy .hb-base button:before { filter:brightness(.55) saturate(.6); }
#hb-buy button:active:enabled { transform:translateY(1px) scale(.97); transition-duration:80ms; }
#hb-buy button:focus-visible { outline:2px solid #f9d183; outline-offset:1px; }
@media (hover:hover) {
  #hb-buy button:hover:enabled { transform:translateY(-1px); filter:brightness(1.14); }
  #hb-buy button:active:enabled { transform:translateY(1px) scale(.97); }
  #hb-buy article:hover { transform:translateY(-2px); box-shadow:0 0 0 1px #0b0504,0 0 0 2px #d9a441aa,0 10px 16px #000a; }
  #hb-buy .hb-switch[aria-pressed=true]:hover:enabled { filter:drop-shadow(0 0 7px #ffad4acc) brightness(1.1); }
}
/* Hubris Bet switch: a sun knob slides along a carved groove; on, the slab warms and glows. */
#hb-buy .hb-switch { --ks:calc(var(--bh) - 14px); width:clamp(98px,14vw,150px); padding:6px 10px 6px calc(var(--ks) + 14px); }
#hb-buy .hb-switch[aria-pressed=true] { padding:6px calc(var(--ks) + 14px) 6px 10px; filter:drop-shadow(0 0 7px #ffad4a99); }
#hb-buy .hb-switch[aria-pressed=true]:before { filter:brightness(.66) sepia(.7) saturate(4.2) hue-rotate(340deg); }
#hb-buy .hb-switch:after { content:''; position:absolute; z-index:-1; left:7px; right:7px; top:50%; height:calc(var(--ks)*.5); transform:translateY(-50%); border-radius:99px;
  background:linear-gradient(#0a0504cc,#2a1810aa); box-shadow:inset 0 2px 3px #000c,0 1px 0 #ffffff22; transition:background 220ms; }
#hb-buy .hb-switch[aria-pressed=true]:after { background:linear-gradient(#5a1d06cc,#c05f1855); }
#hb-buy .hb-knob { position:absolute; top:7px; left:7px; width:var(--ks); height:var(--ks); background:url(assets/bonus/sunorn.webp) center / contain no-repeat;
  filter:grayscale(.75) brightness(.62) drop-shadow(0 2px 2px #000a); pointer-events:none; }
#hb-buy .hb-switch[aria-pressed=true] .hb-knob { left:calc(100% - var(--ks) - 7px); filter:drop-shadow(0 0 6px #ffc66ad0) drop-shadow(0 2px 2px #000a); }
#hb-buy .hb-shop[data-anim=ante] .hb-switch[aria-pressed=true] .hb-knob { animation:hb-knob-on 300ms cubic-bezier(.3,.8,.3,1.15) both; }
#hb-buy .hb-shop[data-anim=ante] .hb-switch[aria-pressed=false] .hb-knob { animation:hb-knob-off 300ms cubic-bezier(.3,.8,.3,1.15) both; }
#hb-buy .hb-shop[data-anim=ante] .hb-switch[aria-pressed=true] { animation:hb-warm 420ms ease-out both; }
#hb-buy .hb-shop[data-anim=ante] .hb-switch .hb-cut { animation:hb-fade 220ms 120ms ease-out both; }
#hb-buy footer { justify-content:center; }
@keyframes hb-fade { from { opacity:0; } }
@keyframes hb-pop { from { opacity:0; transform:scale(.9); } }
@keyframes hb-crest { from { opacity:0; transform:translate(-50%,-120%) rotate(-30deg); } }
@keyframes hb-card { from { opacity:0; transform:translateY(12%); } }
@keyframes hb-turn { from { opacity:.15; transform:rotateY(-70deg); } }
@keyframes hb-turn-back { from { opacity:.15; transform:rotateY(70deg); } }
@keyframes hb-glint { 0% { transform:translateX(-110%); } 30%,100% { transform:translateX(250%); } }
@keyframes hb-knob-on { from { left:7px; transform:rotate(-200deg); filter:grayscale(.75) brightness(.62); } }
@keyframes hb-knob-off { from { left:calc(100% - var(--ks) - 7px); transform:rotate(200deg); filter:none; } }
@keyframes hb-warm { from { filter:drop-shadow(0 0 0 #ffad4a00); } 45% { filter:drop-shadow(0 0 14px #ffc66a); } }
@media (max-width: 610px) {
  #hb-buy .hb-shop { --pad:10px; }
  #hb-buy .hb-options { grid-template-columns:100%; }
  #hb-buy article { grid-template: auto 1fr auto / 30% minmax(0,1fr); text-align:left; gap:5px 8px; }
  #hb-buy .hb-paint { grid-row:1/4; background-size:80% auto,cover; }
  #hb-buy .hb-SUPER .hb-paint { background-size:cover; }
  #hb-buy article h3 { justify-content:flex-start; margin-top:10px; }
  #hb-buy article p { padding:0 4px 0 0; }
  #hb-buy .hb-action { padding:0 5px 6px 0; }
  #hb-buy aside { gap:5px; }
  #hb-buy .hb-rate { max-width:27%; }
  #hb-buy button { width:72px; }
  #hb-buy .hb-switch { width:92px; }
  #hb-buy h2 .hb-cut { height:.83em; }
  #hb-buy aside p,#hb-buy .hb-wait { font-size:15px; }
}
@media (max-width: 610px) and (min-height: 516px) {
  /* phone portrait: the title on its own row, the bet row under it at full size */
  #hb-buy header { flex-wrap:wrap; justify-content:center; row-gap:6px; }
  #hb-buy header h2 { flex:1 1 100%; display:flex; justify-content:center; }
  #hb-buy .hb-base { max-width:none; justify-content:center; gap:12px; }
}
@media (max-height: 515px) {
  #hb-buy .hb-shop { --pad:6px; }
  #hb-buy .hb-wrap { max-width:740px; }
  #hb-buy .hb-crest { display:none; }
  #hb-buy article { grid-template: auto auto auto / 29% minmax(0,1fr); text-align:left; gap:4px 8px; }
  #hb-buy .hb-paint { grid-row:1/4; background-size:78% auto,cover; }
  #hb-buy .hb-SUPER .hb-paint { background-size:cover; }
  #hb-buy article h3 { justify-content:flex-start; padding-top:6px; }
  #hb-buy article p { padding:0 6px 0 0; }
  #hb-buy .hb-action { padding:0 5px 6px 0; }
  #hb-buy .hb-rate { display:flex; align-items:center; gap:6px; }
  #hb-buy .hb-rate small { margin-top:0; white-space:nowrap; }
  #hb-buy .hb-options { grid-template-columns:repeat(2,minmax(0,1fr)); }
}
@media (max-height: 320px) {
  /* Share the heading row with Back. Keep the entire bottom row for the toggle. */
  #hb-buy { padding:max(4px,var(--safe-top)) max(6px,var(--safe-right)) max(4px,var(--safe-bottom)) max(6px,var(--safe-left)); font-size:14px; }
  #hb-buy .hb-shop { --pad:4px; grid-template-columns:minmax(0,1fr) auto; }
  #hb-buy header { padding-bottom:0; }
  #hb-buy header:after { display:none; }
  #hb-buy footer { grid-area:1 / 2; flex-direction:row-reverse; }
  #hb-buy footer small { max-width:86px; }
  /* 80-fresh-review #2: the bet group kept its 52% cap and spilled under BACK. Here it takes its natural width, the title gives way. */
  #hb-buy header { gap:6px; min-width:0; }
  #hb-buy .hb-base { max-width:none; flex-shrink:0; gap:5px; }
  #hb-buy header h2 { flex:0 1 auto; display:flex; }
  #hb-buy footer { padding-left:12px; }
  #hb-buy footer button { width:60px; }
  #hb-buy .hb-options,#hb-buy aside { grid-column:1 / -1; }
  #hb-buy button { width:68px; }
  #hb-buy .hb-switch { --ks:28px; width:84px; }
  #hb-buy article { grid-template-columns:22% minmax(0,1fr); gap:0 5px; }
  #hb-buy article h3 { margin-top:0; padding-top:2px; }
  #hb-buy article p { padding-right:3px; font-size:12.5px; line-height:1.02; }
  #hb-buy .hb-shop:not(.hb-confirm) .hb-paint { grid-row:1 / 3; }
  #hb-buy .hb-shop:not(.hb-confirm) .hb-action { grid-column:1 / -1; padding:0 4px; }
}
@media (prefers-reduced-motion: reduce) { #hb-buy, #hb-buy *, #hb-buy *:before, #hb-buy *:after { animation:none !important; transition:none !important; } }
`;
