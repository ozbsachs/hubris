// HUBRIS rules and paytable, behind the info button. A DOM page over the canvas (long text has to scroll on a phone), set in the
// game's own fonts (assets/fonts: Cinzel for headings, Cormorant Garamond for text, both SIL OFL), never a system font.
// Every number comes from assets/rules.json, which tools/make-rules-data.js writes from the locked math file.
let X, DATA = null, ROOT = null;
const loadData = () => DATA || (DATA = fetch('assets/rules.json').then(r => r.json()));
export function initRules(ctx) { X = ctx; loadData(); injectCss(); }
export const rulesOpen = () => !!ROOT;
export function closeRules() { if (!ROOT) return; ROOT.remove(); ROOT = null; X.T('rulesClose'); }

const fmtX = v => (v >= 1000 ? v.toLocaleString('en-US') : String(v)) + 'x';
const pct = v => (Math.round(v * 10000) / 100).toString() + '%';
const pay = v => { let s = v.toFixed(4).replace(/0+$/, '').replace(/\.$/, ''); return s + 'x'; };
const DIG = { '0': 'd-0', '1': 'd-1', '2': 'd-2', '3': 'd-3', '4': 'd-4', '5': 'd-5', '6': 'd-6', '7': 'd-7', '8': 'd-8', '9': 'd-9', ',': 'd-comma', 'x': 'd-x', '.': 'd-dot' };
const digits = s => [...s].map(ch => DIG[ch] ? `<img src="assets/ui/${DIG[ch]}.png" alt="">` : '').join('');

export async function openRules() {
  if (ROOT || X.G.busy) return;
  const d = await loadData(); if (ROOT) return;
  const bet = X.STATE.bet, money = units => X.money(Math.round(units));
  const M = [
    ['Base game', d.prices.BASE, 'One spin of the base game.'],
    ['Duel Boost', d.prices.BOOST, 'A base spin with Icarus wilds landing about twice as often.'],
    ['Bonus Buy', d.prices.BUY, 'Starts Wax Flight.'],
    ['Super Bonus Buy', d.prices.SUPER, 'Starts Father and Son with Daedalus already on reel 6 and a guided Icarus on spin 1.'],
    ['Fate Wheel', d.prices.FATE, 'The wheel picks a fate, then a real spin plays it.'],
  ];
  const lfOdds = Math.round(1 / d.lastFlightSurvive).toLocaleString('en-US');
  const [fSun, fSea, fMax, fHS] = d.fate, [oSun, oSea, oHS] = d.flight;
  const el = document.createElement('div'); el.id = 'hb-rules'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Rules and paytable');
  el.innerHTML = `
  <div class="hb-scroll" tabindex="-1"><div class="hb-page">
    <header>
      <img class="hb-logo" src="assets/ui/logo.png" alt="HUBRIS">
      <div class="hb-upto"><img class="hb-word" src="assets/ui/t-winupto.png" alt="WIN UP TO"><span class="hb-dig" aria-label="${fmtX(d.cap)}">${digits(d.cap.toLocaleString('en-US') + 'x')}</span></div>
      <p class="hb-key"><b>Max win ${fmtX(d.cap)}</b> the bet &middot; <b>RTP ${d.rtp.toFixed(2)}%</b> in every bet mode</p>
    </header>

    <h2>How it pays</h2>
    <p>Six reels, six rows: <b>46,656 ways</b>. A way pays left to right from reel 1 when the same symbol lands on 3 or more reels in a row. Every matching symbol on a reel adds ways. Pays below are for one way, in multiples of the total bet. When a way runs through Sun multiplier wilds, it pays the <b>sum</b> of their multipliers.</p>

    <h2>Paytable</h2>
    <p class="hb-small">Reels in a row (6, 5, 4, 3) and the pay for one way, in multiples of the total bet.</p>
    <div class="hb-pay">${d.pay.map(p => `
      <div class="hb-sym"><img src="assets/sym/${p.id}.jpg" alt=""><div><div class="hb-name">${p.name}</div>
        <table>${[3, 2, 1, 0].map(i => `<tr><td>${i + 3}</td><td>${pay(p.pays[i])}</td></tr>`).join('')}</table></div></div>`).join('')}
    </div>

    <h2>Icarus wild</h2>
    <div class="hb-row"><img class="hb-ic" src="assets/sym/w-wild.jpg" alt=""><p>Icarus stands in for every pay symbol. Every Icarus that lands takes flight before wins are counted, and leaves with the spin:</p></div>
    <ul>
      <li><b>The Sun</b> (about ${pct(oSun)} of flights): his cell becomes a <b>Sun multiplier wild</b> and fire spreads to the 4 cells beside it (up, down, left, right), which turn wild.</li>
      <li><b>The Sea</b> (about ${pct(oSea)}): the sea floods his whole reel wild.</li>
      <li><b>He Survives</b> (about ${pct(oHS)}, 1 flight in ${Math.round(1 / oHS)}): both happen, and after the spin pays, <b>Eclipse</b> starts.</li>
      <li><b>Six Icarus</b> on one spin pays the max win, ${fmtX(d.cap)}.</li>
    </ul>
    <h3>The Sun ladder</h3>
    <p>A Sun multiplier is always one of these values, never another. The strip under the sun face lights up to the value that lands.</p>
    <div class="hb-ladder">${d.ladder.map(v => `<span>x${v}</span>`).join('')}</div>

    <h2>Sun disc scatter and the bonuses</h2>
    <div class="hb-row"><img class="hb-ic" src="assets/sym/s-scatter.jpg" alt=""><p>The sun disc pays nothing itself. 3, 4 or 5 anywhere start a bonus. Every bonus has Icarus wilds on its reels, and every bonus can reach ${fmtX(d.cap)}.</p></div>
    <div class="hb-bonus"><h3>3 discs: Wax Flight, 10 free spins</h3><p>Fire and floods stay. Every plain wild made by fire or a flood sticks for the rest of the bonus. Icarus lands fresh each spin and leaves; his multiplier cell pays on that spin only.</p></div>
    <div class="hb-bonus"><h3>4 discs: Father and Son, 10 free spins</h3><p>Daedalus is a walking wild. He enters on reel 6 and moves one reel left each spin; when he walks off reel 1 a new Daedalus enters on reel 6. An Icarus on his reel or the reel next to it is <b>guided</b>: his flight takes the better outcome for that board, and his multiplier climbs one step up the ladder.</p></div>
    <div class="hb-bonus"><h3>5 discs (or He Survives): Eclipse, 8 free spins</h3><p>A chain reaction. More Icarus per spin, and fire or a flood that reaches another Icarus sets him off too, until nothing new fires.</p></div>

    <h2>Last Flight</h2>
    <p>About 1 bonus in 7, 3 or more sun discs land during the bonus (once per bonus). Icarus flies at the sun once more. About 1 time in ${lfOdds} <b>he survives: ${fmtX(d.cap)}</b>. Otherwise it is <b>The Fall</b>: 3 more spins, each with a guaranteed Icarus, and the board keeps every wild the bonus made.</p>

    <h2>Bet modes</h2>
    <table class="hb-modes"><tr><th>Mode</th><th>Price</th><th>At your bet</th></tr>
      ${M.map(([n, p, t]) => `<tr><td><b>${n}</b><br><span>${t}</span></td><td>${p}x</td><td>${money(bet * p)}</td></tr>`).join('')}
    </table>

    <h2>Fate Wheel: the true odds</h2>
    <table class="hb-modes"><tr><th>Fate</th><th>Chance</th></tr>
      <tr><td><b>Sun duel</b><br><span>One Icarus lands and wins the Sun.</span></td><td>${pct(fSun)}</td></tr>
      <tr><td><b>Sea duel</b><br><span>One Icarus lands and wins the Sea.</span></td><td>${pct(fSea)}</td></tr>
      <tr><td><b>Max win</b><br><span>${fmtX(d.cap)}.</span></td><td>${pct(fMax)}</td></tr>
      <tr><td><b>He Survives</b><br><span>Into Eclipse.</span></td><td>${pct(fHS)}</td></tr>
    </table>
    <p>The wheel draws the two rare wedges wider than 1% so you can see them; the chances above are the real ones. Apart from the max win slice, a Fate Wheel round pays under ${fmtX(d.fateUnder)}.</p>

    <h2>Good to know</h2>
    <ul>
      <li>Max win is <b>${fmtX(d.cap)}</b> the bet. A round that reaches it ends there and pays ${fmtX(d.cap)}.</li>
      <li>RTP (return to player) is <b>${d.rtp.toFixed(2)}%</b> in every bet mode. It is a long-run average over very many rounds, not a promise for any session.</li>
      <li>Each round's result is decided when the round starts. The flights, the tease of a near bonus and the wheel only show it.</li>
      <li>Malfunction voids all pays and plays.</li>
      ${X.STATIC ? '<li>This page is play money only, on a local sample of the math. No real money.</li>' : ''}
    </ul>
    <div class="hb-foot"><button class="hb-back" type="button"><img src="assets/ui/t-back.png" alt="BACK"></button></div>
  </div></div>
  <button class="hb-close" type="button" aria-label="Close"><img src="assets/ui/t-back.png" alt="BACK"></button>`;
  document.body.appendChild(el); ROOT = el;
  el.querySelectorAll('.hb-back, .hb-close').forEach(b => b.addEventListener('click', closeRules));
  el.addEventListener('keydown', e => { if (e.key === 'Escape') closeRules(); });
  el.querySelector('.hb-scroll').focus({ preventScroll: true });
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
#hb-rules button { -webkit-appearance: none; appearance: none; background: #1d1712; border: 2px solid #b08a3e; border-radius: 12px; cursor: pointer; padding: 8px 18px; }
#hb-rules button:focus { outline: none; } #hb-rules button:focus-visible { box-shadow: 0 0 0 3px #e2c27a66; }
#hb-rules button img { height: 26px; width: auto; display: block; }
#hb-rules .hb-close { position: absolute; top: 12px; right: 18px; background: #14100df2; }
#hb-rules .hb-foot { text-align: center; margin-top: 28px; }
@media (max-width: 520px) { #hb-rules { font-size: 16px; } #hb-rules .hb-page { padding: 64px 14px 32px; border: 0; } #hb-rules h2 { font-size: 19px; }
  #hb-rules .hb-word { height: 24px; } #hb-rules .hb-dig, #hb-rules .hb-dig img { height: 34px; } #hb-rules .hb-close { top: 10px; right: 10px; }
  #hb-rules .hb-pay { grid-template-columns: 1fr 1fr; } #hb-rules .hb-sym img { width: 48px; height: 48px; } #hb-rules .hb-sym td { font-size: 14px; } }
`;
  document.head.appendChild(s);
}
