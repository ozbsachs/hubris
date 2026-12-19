// HUBRIS autoplay, the way Time's Up (times-up-v15 src/js/80-ui.js Auto) and AFTERHOURS (startAuto) do it:
//  - the circling-arrows Carved Slab button beside SPIN opens a panel; picking 10, 25, 50 or 100 spins (with the price of one
//    spin shown) is the confirmation step, nothing starts on one tap;
//  - BASE spins only, at the current bet; bet, Bonus Buy and the menus are locked while it runs;
//  - it stops when Wax Flight starts, when the balance cannot pay the next spin, when a round is refused, or when SPIN (or the
//    autoplay button) is pressed; SPIN then also skips the spin on screen. The button shows the spins left;
//  - win cards close on their own during autoplay (short timed close), as in Time's Up;
//  - hidden when the RGS says the jurisdiction disables it (config.jurisdiction.disabledAutoplay).
// Neither reference game has a loss limit or a single-win stop, so none is added here.
import { setAutoRunning } from './fxkit.js';
import { carveTitles, metalNumber } from './lettering.js';
import { closeIntro, mountPanel } from './intro.js';

let X, M = null;
export const Auto = { left: 0, running: false, disabled: false };
export function initAuto(ctx) { X = ctx; }
export const autoOpen = () => !!M;
export function closeAuto() { if (M) { M.remove(); M = null; delete X.RECTS.autoMenu; X.T('autoClose'); } }
export function setAutoDisabled(v) { Auto.disabled = !!v; if (X.S.btn && X.S.btn.auto) X.S.btn.auto.visible = !Auto.disabled; X.T('autoDisabled', Auto.disabled); }

export function openAuto() {
  if (Auto.running) { stopAuto('button'); return; }
  if (X.G.busy || M || Auto.disabled) return;
  closeIntro();
  const el = M = document.createElement('div'); el.id = 'hb-auto';
  el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Autoplay');
  el.innerHTML = `<style>
    #hb-auto { position:fixed; inset:0; z-index:20; display:grid; place-items:center; background:#070407d9;
      color:#ffebc3; text-align:center; font:700 clamp(16px,2.5vh,22px)/1.2 HubrisBody;
      padding:max(8px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left)); }
    #hb-auto *, #hb-auto { box-sizing:border-box; }
    #hb-auto section { width:min(100%,540px); border:clamp(12px,2.2vh,24px) solid transparent; border-image:url(assets/ui/slab-blank.webp) 24% stretch;
      display:grid; justify-items:center; align-items:center; gap:clamp(10px,2vh,24px); padding:clamp(12px,3vh,32px); outline:0;
      background:#120e0b padding-box; max-height:100%; overflow:auto; touch-action:pan-y; }
    #hb-auto h2,#hb-auto p { margin:0; text-wrap:balance; }
    #hb-auto .hb-cut { height:1.16em; max-width:100%; object-fit:contain; margin:auto; }
    #hb-auto header,#hb-auto .ha-price { display:flex; align-items:center; justify-content:center; gap:8px; max-width:100%; min-width:0; }
    #hb-auto header img { height:2.2em; }
    #hb-auto .hb-metal { max-width:55%; height:1.66em; object-fit:contain; }
    #hb-auto .ha-price { width:100%; }
    #hb-auto .ha-price strong { flex:none; max-width:44%; }
    #hb-auto .ha-choices { width:100%; display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px; }
    #hb-auto button { font:inherit; position:relative; isolation:isolate; background:none; border:0; padding:6px 12px; cursor:pointer;
       min-height:44px; height:clamp(44px,7.2vh,68px); min-width:0; }
    #hb-auto button:before { content:''; position:absolute; inset:0; z-index:-1; border-image:url(assets/ui/slab-blank.webp) 24% fill / 14px stretch; filter:brightness(.55) sepia(.6) saturate(3.8) hue-rotate(338deg); }
    #hb-auto .ha-back { width:45%; }
    #hb-auto .ha-back:before { filter:brightness(.48) saturate(.6); }
    #hb-auto button:active { transform:scale(.96); }
    #hb-auto button:focus-visible { outline:2px solid #f9d183; }
    @media(max-height:480px){ #hb-auto section{ gap:6px; padding:8px 16px; border-width:10px; } }
  </style>
  <section tabindex="-1">
    <header><img src="assets/ui/btn-auto.webp" alt=""><h2>Autoplay</h2></header>
    <p>Press SPIN to stop. Autoplay also stops when Wax Flight starts or your balance runs short.</p>
    <div class="ha-price"><strong>Each spin</strong></div>
    <div class="ha-choices">${[10,25,50,100].map(n => `<button type="button" data-count="${n}">${n} spins</button>`).join('')}</div>
    <button type="button" class="ha-back">Back</button>
  </section>`;
  mountPanel(el); X.socialize(el);
  carveTitles(el, 'h2, button, strong');
  const units = Math.round(X.STATE.bet * X.modeCost(X.spinMode()));
  el.querySelector('.ha-price').append(metalNumber(X, X.money(units)));
  el.addEventListener('click', e => {
    const key = e.target.closest('button');
    if (!key && e.target !== el) return;
    const n = +key?.dataset.count;
    closeAuto();
    if (n) startAuto(n);
  });
  el.addEventListener('keydown', e => {
    if (e.code === 'Space') e.stopPropagation();
    if (e.key === 'Escape') closeAuto();
  });
  const panel = el.querySelector('section'); panel.focus({preventScroll:true});
  const { x, y, width:w, height:h } = panel.getBoundingClientRect();
  X.RECTS.autoMenu = { x, y, w, h };
  X.T('autoOpen');
}

function drawCount() {   // the spins left, written on the button while autoplay runs (button texture px: the sprite carries the scale)
  const btn = X.S.btn && X.S.btn.auto; if (!btn) return;
  if (!btn._n) { btn._n = X.label('', 130, { fill: '#fff4d0' }); btn.addChild(btn._n); }
  btn._n.text = Auto.running ? String(Auto.left) : ''; btn._n.visible = Auto.running; btn.tint = Auto.running ? 0x9a9286 : 0xffffff;
}

export async function startAuto(n) {
  if (Auto.running || Auto.disabled) return;
  const { STATE, T } = X;
  Auto.running = true; Auto.left = n; Auto.why = null; setAutoRunning(true); X.lockForAuto(true); drawCount(); T('autoStart', n);
  let why = 'done';
  while (Auto.running && Auto.left > 0) {
    if (STATE.balance < Math.round(STATE.bet * X.modeCost(X.spinMode()))) { why = 'balance'; break; }   // the active spin cost: BASE, or ANTE while Hubris Bet is on
    Auto.left--; drawCount();
    const r = await X.playRound(X.spinMode());
    if (!r || r.refused) { why = 'refused'; break; }
    if (r.bonus) { why = 'bonus'; break; }
    if (!Auto.running) { why = Auto.why || 'button'; break; }
    await X.wait(350);
  }
  if (Auto.why) why = Auto.why;   // stopped from outside (SPIN or the button), maybe between two rounds
  Auto.running = false; Auto.left = 0; setAutoRunning(false); X.lockForAuto(false); drawCount(); T('autoStop', why);
}
export function stopAuto(why = 'button') { if (!Auto.running) return; Auto.why = why; Auto.running = false; Auto.left = 0; drawCount(); X.T('autoStopAsked', why); }
