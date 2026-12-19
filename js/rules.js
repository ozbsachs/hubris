// HUBRIS rules and paytable, behind the info button. A DOM page over the canvas (long text has to scroll on a phone), set in the
// game's inscription alphabet for display titles and the bundled reading face for the longer rules.
// Every number comes from assets/rules.json, which tools/make-rules-data.js writes from the tumble engine's math block.
import { carveTitles, inscription } from './lettering.js';
import { closeIntro, mountPanel } from './intro.js';
let X, DATA = null, ROOT = null;
const loadData = () => DATA || (DATA = fetch('assets/rules.json').then(r => r.json()));
export function initRules(ctx) {
  X = ctx; X.ruleBook = loadData();
  X.ruleBook.then(data => { X.bonusSpins = data.bonus.spins; }, e => X.T('rulesError', String(e)));
  injectCss();
}
export const rulesOpen = () => !!ROOT;
export function closeRules() { if (!ROOT) return; ROOT.remove(); ROOT = null; window.removeEventListener('resize', placeBackSoon); X.T('rulesClose'); }
// 81-fresh-review #7: the corner BACK key sat on the game's sound icon, which showed dimmed through the veil beside the page.
// Where a settings / info / sound key lies in the veiled margin (not under the near-opaque page) under BACK, BACK steps down
// below that row of keys, right-aligned with them; over the page (phones) it stays in the corner.
const placeBackSoon = () => setTimeout(placeBack, 80);   // after the game's own relayout
function placeBack() {
  const b = ROOT && ROOT.querySelector('.hb-close'), page = ROOT && ROOT.querySelector('.hb-page'); if (!b || !page) return;
  b.style.top = ''; b.style.right = '';
  const r = b.getBoundingClientRect(), pg = page.getBoundingClientRect(), keys = ['menu', 'info', 'sound'].map(k => X.RECTS[k]).filter(Boolean);
  const hit = keys.filter(k => k.x < r.right && k.x + k.w > r.left && k.y < r.bottom && k.y + k.h > r.top && (k.x >= pg.right || k.x + k.w <= pg.left));
  if (!hit.length) return;
  const below = Math.max(...keys.map(k => k.y + k.h)) + 8, right = Math.min(...keys.map(k => window.innerWidth - (k.x + k.w)));
  b.style.top = below + 'px'; b.style.right = Math.max(4, right) + 'px';
  X.T('rulesBack', { top: Math.round(below), right: Math.round(right) });
}

const fmtX = v => (v >= 1000 ? v.toLocaleString('en-US') : String(v)) + 'x';
const pct = v => (Math.round(v * 10000) / 100).toString() + '%';
const pay = v => { let s = v.toFixed(4).replace(/0+$/, '').replace(/\.$/, ''); return s + 'x'; };
const DIG = { '0': 'd-0', '1': 'd-1', '2': 'd-2', '3': 'd-3', '4': 'd-4', '5': 'd-5', '6': 'd-6', '7': 'd-7', '8': 'd-8', '9': 'd-9', ',': 'd-comma', 'x': 'd-x', '.': 'd-dot' };
const digits = s => [...s].map(ch => DIG[ch] ? `<img src="assets/ui/${DIG[ch]}.webp" alt="">` : '').join('');

export async function openRules() {
  if (ROOT || X.G.busy) return;
  closeIntro();
  const d = await loadData(); if (ROOT) return;
  const bet = X.STATE.bet, money = units => X.money(Math.round(units));
  // words: math/tumble/TUMBLE-RULES.md (the math helper's rules lines); every number comes from rules.json (the math)
  const M = [['Base game', d.prices.BASE, 'One spin of the base game.']];
  if (!X.G.noBuy) {
    for (const [mode, name, rule] of [
      ['BUY', 'Wax Flight', `Starts Wax Flight with ${d.bonus.spins} free spins.`],
      ['SUPER', 'Sun Flight', d.superFlight ? `Starts Wax Flight with ${d.superFlight.startScars} fire scars already on the board, and its Suns land at x${d.superFlight.minSun} or higher.` : 'Starts Wax Flight with a head start.'],
      ['ANTE', 'Hubris Bet', 'Increases the chance of Wax Flight on each spin until switched off.'],
    ]) {
      const m = X.STATE.modes[mode];
      if (d.prices[mode] || m?.cost || m?.costMultiplier) M.push([name, X.modeCost(mode), rule]);
    }
  }
  const el = document.createElement('div'); el.id = 'hb-rules'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Rules and paytable');
  el.innerHTML = `
  <div class="hb-scroll" tabindex="-1"><div class="hb-page">
    <header>
      <img class="hb-logo" src="assets/ui/logo-clean.webp" alt="HUBRIS">
      <div class="hb-upto"><span class="hb-word"></span><span class="hb-dig" aria-label="${fmtX(d.cap)}">${digits(d.cap.toLocaleString('en-US') + 'x')}</span></div>
      <p class="hb-key"><b>Max win ${fmtX(d.cap)}</b> the bet &middot; <b>RTP ${d.rtp.toFixed(2)}%</b> in the base game</p>
    </header>

    <h2>How it pays</h2>
    <p>HUBRIS is played on 6 columns and 6 rows. <b>5 or more matching symbols touching</b> up, down, left or right form a cluster and pay. The bigger the cluster, the bigger the pay, up to 15 symbols and more. Every cluster on the board pays at once.</p>
    <h3>Tumbles</h3>
    <p>Winning symbols vanish, the symbols above fall down, and new symbols drop in from the top. Tumbles go on for as long as new clusters form. The WIN box counts up after every tumble, so it always shows the round's total so far.</p>

    <h2>Paytable</h2>
    <p class="hb-small">Pay for one cluster by its size, in multiples of the total bet.</p>
    <div class="hb-pay">${d.pay.map(p => `
      <div class="hb-sym"><img src="assets/sym/${p.id}.jpg" alt=""><div><div class="hb-name">${p.name}</div>
        <table>${[0, 1, 2, 5, 10].map(i => `<tr><td>${d.sizes[i]}</td><td>${pay(p.pays[i])}</td></tr>`).join('')}</table></div></div>`).join('')}
    </div>
    <details class="hb-full"><summary>Every size</summary><table class="hb-modes"><tr><th>Symbol</th>${d.sizes.map(z => `<th>${z}</th>`).join('')}</tr>
      ${d.pay.map(p => `<tr><td><b>${p.name}</b></td>${p.pays.map(v => `<td>${pay(v)}</td>`).join('')}</tr>`).join('')}</table></details>

    <h2>Icarus</h2>
    <div class="hb-row"><img class="hb-ic" src="assets/sym/w-wild.jpg" alt=""><p>When no new cluster forms, each Icarus on the board flies, one after another, and the tumbles start again after each flight.</p></div>
    <ul>
      <li><b>Sun</b>: his cell becomes a <b>Sun</b>, a wild with a multiplier.</li>
      <li><b>Sea</b>: the sea washes his whole column away and new symbols fall in.</li>
      <li><b>He Survives</b>: very rarely Icarus reaches the sun and the round pays the max win of ${fmtX(d.cap)}.</li>
    </ul>
    <h3>Suns</h3>
    <p>A Sun is a <b>wild</b>: it joins any cluster it touches, and a cluster with a Sun in it is <b>multiplied by the Sun</b>.</p>
    <p>A Sun stays on the board, falling with the tumbles, until it joins a win. In that tumble it counts in <b>every cluster it is part of</b>, then it <b>vanishes with the winning symbols</b>.</p>
    <p>When Suns in a cluster touch, they <b>multiply each other</b> (x2 next to x5 = x10); Suns that do not touch <b>add</b> (x2 and a lone x5 = x7). The game shows the sum on the cluster every time.</p>
    <p>Sun values are always one of these:</p>
    <div class="hb-ladder">${d.ladder.map(v => `<span>x${v}</span>`).join('')}</div>

    <h2>Wax Flight (free spins)</h2>
    <div class="hb-row"><img class="hb-ic" src="assets/sym/s-scatter.jpg" alt=""><p><b>3 or more Sun Discs</b> on the board when a spin ends start <b>Wax Flight</b> with ${d.bonus.spins} free spins. The Sun Disc pays nothing itself.</p></div>
    <div class="hb-bonus"><h3>Fire scars</h3><p>${d.bonus.minIcarus ? `Every free spin brings at least ${d.bonus.minIcarus} Icarus. ` : ''}Every Sun leaves a <b>fire scar</b> on its cell for the rest of Wax Flight. The scars feed the flights that follow: a Sun that lands on a fire scar goes up one step in the list above (x2 becomes x3, x5 becomes x10, up to x250).</p></div>
    <div class="hb-bonus"><h3>More spins</h3><p>3 or more Sun Discs in a free spin add ${d.bonus.retrigger} more free spins, up to ${d.bonus.maxSpins} free spins in all.</p></div>

    ${M.length > 1 ? `<h2>Bonus Buy</h2>
    <p>Start Wax Flight with ${d.bonus.spins} free spins for ${X.modeCost('BUY').toLocaleString('en-US')}x the bet.${X.STATE.modes.SUPER || d.prices.SUPER ? ` Start Sun Flight for ${X.modeCost('SUPER').toLocaleString('en-US')}x the bet: Wax Flight that begins with ${d.superFlight ? d.superFlight.startScars + ' ' : ''}fire scars already on the board${d.superFlight ? `, with Suns from x${d.superFlight.minSun} up` : ''}.` : ''}${X.STATE.modes.ANTE || d.prices.ANTE ? ` Hubris Bet costs ${X.modeCost('ANTE').toLocaleString('en-US')}x the bet per spin and makes Wax Flight more likely on every spin.` : ''} Choose a flight and confirm the price to start. Wax Flight follows the same rules as in the base game. ${M.some(([name]) => name === 'Hubris Bet') ? 'Hubris Bet changes the price of each spin, including autoplay. Turn it off to return to the base price.' : ''}</p>` : ''}

    <h2>Bet modes</h2>
    <table class="hb-modes"><tr><th>Mode</th><th>Price</th><th>At your bet</th></tr>
      ${M.map(([n, p, t]) => `<tr><td><b>${n}</b><br><span>${t}</span></td><td>${p}x</td><td>${money(bet * p)}</td></tr>`).join('')}
    </table>

    <h2>Controls</h2>
    <ul>
      <li><b>SPIN</b> plays one round at the bet shown. During a round, SPIN or a tap on the board skips to its end.${X.G.noSpace ? '' : ' The Space key does the same as SPIN.'}</li>
      <li><b>- and +</b> beside BET lower and raise the bet, one step at a time, between rounds.</li>
      ${X.G.noBuy ? '' : '<li><b>BUY</b> opens the flight menu: Wax Flight, Sun Flight and the Hubris Bet switch.</li>'}
      ${X.autoDisabled() ? '' : '<li>The <b>circling arrows</b> open autoplay.</li>'}
      <li>The <b>bolt</b> sets the speed: normal, turbo (one bolt) and super turbo (two bolts).</li>
      <li>The <b>speaker</b> turns all sound on or off. The <b>M</b> key turns the music on or off.</li>
      <li>The <b>gear</b> opens settings: <b>Sound</b> and <b>Music</b> switch on or off, the <b>Music volume</b> and <b>Effects volume</b> sliders set how loud each is${X.STATE.flags?.disabledTurbo ? '' : ', and <b>Normal</b>, <b>Turbo</b> and <b>Super turbo</b> set the speed'}.</li>
      <li>The <b>i</b> opens these rules.</li>
      <li><b>Back</b> closes any panel (settings, rules, autoplay or the flight menu) without changing anything. The Escape key does the same.</li>
      ${X.G.noBuy ? '' : '<li>In the flight menu, <b>BUY</b> on a flight opens a confirm screen with its price: <b>BUY</b> there starts it, <b>Back</b> cancels. The Hubris Bet switch turns the higher spin price on or off.</li>'}
    </ul>

    <h2>Good to know</h2>
    <ul>
      <li>Max win is <b>${fmtX(d.cap)}</b> the bet. A round that reaches it ends there and pays ${fmtX(d.cap)}.</li>
      <li>RTP (return to player) is <b>${d.rtp.toFixed(2)}%</b>. It is a long-run average over very many rounds, not a promise for any session.</li>
      <li>Each round's result is decided when the round starts. The tumbles and the flights only show it.</li>
      ${X.autoDisabled && X.autoDisabled() ? '' : '<li><b>Autoplay</b> (the circling arrows beside SPIN): opens a panel; pick 10, 25, 50 or 100 spins at the price shown to start. The button counts the spins left. Autoplay stops when Wax Flight starts, when the balance cannot pay the next spin, or when you press SPIN or the autoplay button. Win screens close on their own while it runs.</li>'}
      <li><b>Speed</b> (the bolt beside SPIN): normal, turbo (one bolt) and super turbo (two bolts). Tap SPIN or the board during a round to skip to its end.</li>
      ${X.STATIC ? '<li>This page is play money only, on a local sample of the math. No real money.</li>' : ''}
    </ul>
    ${X.rulesExtra(X.G.noBuy && !X.REPLAY ? { ...d, prices: { BASE: d.prices.BASE } } : d, money, X.STATE.levels, X.REPLAY)}
    <div class="hb-foot"><button class="hb-back" type="button">Back</button></div>
  </div></div>
  <button class="hb-close" type="button" aria-label="Close">Back</button>`;
  mountPanel(el); ROOT = el; X.socialize(el);   // Stake.US: Engine's restricted words swapped
  el.querySelector('.hb-word').append(inscription('Win up to'));
  carveTitles(el, 'h2, h3, .hb-name, .hb-back, .hb-close');
  el.querySelectorAll('.hb-back, .hb-close').forEach(b => b.addEventListener('click', closeRules));
  el.addEventListener('keydown', e => { if (e.key === 'Escape') closeRules(); });
  el.querySelector('.hb-scroll').focus({ preventScroll: true });
  placeBack(); window.addEventListener('resize', placeBackSoon);
  X.T('rulesOpen');
}

function injectCss() {
  if (document.getElementById('hb-rules-css')) return;
  const s = document.createElement('style'); s.id = 'hb-rules-css';
  s.textContent = `
#hb-rules { position: fixed; inset: 0; z-index: 20; background: rgba(5,4,3,.9); color: #d8c7a3; font: 700 18px/1.45 HubrisBody; font-variant-numeric: lining-nums; touch-action: pan-y; -webkit-user-select: text; user-select: text; }
#hb-rules * { box-sizing: border-box; }
#hb-rules .hb-scroll { position: absolute; inset: 0; overflow-y: auto; overscroll-behavior: contain; -webkit-overflow-scrolling: touch; outline: none; scrollbar-width: thin; scrollbar-color: #8a6a32 #14100d; }
#hb-rules .hb-scroll::-webkit-scrollbar { width: 10px; }
#hb-rules .hb-scroll::-webkit-scrollbar-track { background: #14100d; }
#hb-rules .hb-scroll::-webkit-scrollbar-thumb { background: #8a6a32; border-radius: 5px; border: 2px solid #14100d; }
#hb-rules .hb-page { max-width: 860px; margin: 0 auto; padding: 72px 22px 40px; background: linear-gradient(#14100dcc, #14100df0); border-left: 2px solid #5a4224; border-right: 2px solid #5a4224; min-height: 100%; }
#hb-rules header { text-align: center; }
#hb-rules .hb-logo { width: min(440px, 86%); height: auto; display: block; margin: 0 auto 8px; }
#hb-rules .hb-upto { display: flex; align-items: center; justify-content: center; gap: 12px; flex-wrap: wrap; }
#hb-rules .hb-word { height: 34px; width: auto; }
#hb-rules .hb-dig { display: inline-flex; align-items: flex-end; height: 46px; filter: drop-shadow(0 2px 0 #1a0b05) drop-shadow(0 0 2px #1a0b05); }
#hb-rules .hb-dig img { height: 46px; width: auto; margin-right: -2px; }
#hb-rules .hb-key { margin: 10px 0 0; color: #e2c27a; }
#hb-rules h2 { font: 700 22px/1.2 HubrisTitle; color: #e2c27a; letter-spacing: .04em; margin: 34px 0 10px; padding-bottom: 6px; border-bottom: 1px solid #5a4224; }
#hb-rules h3 { font: 700 16px/1.25 HubrisTitle; color: #e2c27a; margin: 16px 0 6px; }
#hb-rules p { margin: 8px 0; } #hb-rules b { color: #f0dca8; }
#hb-rules ul { margin: 8px 0; padding-left: 20px; } #hb-rules li { margin: 6px 0; }
#hb-rules .hb-pay { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 10px; }
#hb-rules .hb-sym { display: flex; gap: 10px; align-items: center; background: #1d1712; border: 1px solid #5a4224; border-radius: 10px; padding: 8px; }
#hb-rules .hb-sym img { width: 64px; height: 64px; border-radius: 6px; flex: none; }
#hb-rules .hb-name { font: 700 13px/1.2 HubrisTitle; color: #e2c27a; margin-bottom: 3px; }
#hb-rules .hb-sym table { border-collapse: collapse; font-size: 16px; font-variant-numeric: lining-nums tabular-nums; } #hb-rules .hb-sym td { padding: 0 8px 0 0; }
#hb-rules .hb-sym td:first-child { color: #b08a3e; }
#hb-rules .hb-row { display: flex; gap: 12px; align-items: center; } #hb-rules .hb-ic { width: 72px; height: 72px; border-radius: 8px; flex: none; border: 1px solid #5a4224; }
#hb-rules .hb-small { font-size: 15px; color: #bfae8c; }
#hb-rules .hb-ladder { display: flex; flex-wrap: wrap; gap: 6px; }
#hb-rules .hb-ladder span { font: 700 17px/1 HubrisTitle; color: #f0dca8; background: #3a1410; border: 1px solid #b08a3e; border-radius: 7px; padding: 7px 9px; }
#hb-rules .hb-ladder span:last-child { background: #5a1a0e; border-color: #e2c27a; }
#hb-rules .hb-bonus { background: #1d1712; border: 1px solid #5a4224; border-radius: 10px; padding: 4px 12px; margin: 10px 0; }
#hb-rules table.hb-modes { width: 100%; border-collapse: collapse; margin: 6px 0; }
#hb-rules .hb-modes th { font: 700 13px/1.2 HubrisTitle; color: #b08a3e; text-align: left; padding: 6px; border-bottom: 1px solid #5a4224; }
#hb-rules .hb-modes td { padding: 8px 6px; border-bottom: 1px solid #2a211a; vertical-align: top; } #hb-rules .hb-modes td span { font-size: 15px; color: #bfae8c; }
#hb-rules .hb-modes td:not(:first-child) { white-space: nowrap; text-align: right; color: #f0dca8; }
#hb-rules button { appearance: none; background: none; position:relative; isolation:isolate; border:0; cursor:pointer; padding:8px 18px; font-size:16px; }
#hb-rules button:before { content:''; position:absolute; inset:0; z-index:-1; border-image:url(assets/ui/slab-blank.webp) 24% fill / 13px stretch; filter:brightness(.48) saturate(.6); }
#hb-rules button:focus { outline: none; } #hb-rules button:focus-visible { box-shadow: 0 0 0 3px #e2c27a66; }
#hb-rules .hb-close { position: absolute; }
#hb-rules details.hb-full { margin: 10px 0; overflow-x: auto; } #hb-rules details.hb-full summary { cursor: pointer; color: #e2c27a; font: 700 15px/1.3 HubrisTitle; }
#hb-rules details.hb-full td, #hb-rules details.hb-full th { font-size: 14px; padding: 4px 5px; }
#hb-rules .hb-foot { text-align: center; margin-top: 28px; }
@media (max-width: 520px) { #hb-rules { font-size: 16px; } #hb-rules .hb-page { padding: 64px 14px 32px; border: 0; } #hb-rules h2 { font-size: 19px; }
  #hb-rules .hb-word { height: 24px; } #hb-rules .hb-dig, #hb-rules .hb-dig img { height: 34px; } #hb-rules .hb-close { top: 10px; right: 10px; }
  #hb-rules .hb-pay { grid-template-columns: 1fr 1fr; } #hb-rules .hb-sym img { width: 48px; height: 48px; } #hb-rules .hb-sym td { font-size: 14px; } }
#hb-rules .hb-cut { height: 1.2em; max-width: 100%; object-fit: contain; object-position: left; }
#hb-rules .hb-word .hb-cut { height: 100%; }
#hb-rules .hb-scroll { padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left); touch-action: pan-y; }
#hb-rules .hb-close { top: calc(10px + env(safe-area-inset-top)); right: calc(25px + env(safe-area-inset-right)); }
#hb-rules button, #hb-rules details.hb-full summary { min-height: 44px; }
#hb-rules .hb-page { background: #14100df5; border: none; }
#hb-rules .hb-sym { min-width: 0; gap: 6px; }
#hb-rules details.hb-full { touch-action: pan-x pan-y; }
@media (max-width: 520px) {
  #hb-rules .hb-sym { padding: 8px 5px; }
  #hb-rules .hb-sym td { padding-right: 4px; }
  #hb-rules .hb-pay { grid-template-columns: repeat(auto-fit,minmax(153px,1fr)); }
  #hb-rules .hb-modes td { padding: 7px 3px; font-size: 14px; }
  #hb-rules .hb-modes td span { font-size: 14px; }
  #hb-rules .hb-modes td:not(:first-child) { overflow-wrap:anywhere; white-space:normal; }
}
`;
  document.head.appendChild(s);
}
