// HUBRIS rules and paytable, behind the info button. A DOM page over the canvas (long text has to scroll on a phone), set in the
// game's inscription alphabet for display titles and the bundled reading face for the longer rules.
// Generated at release time from the v3 export and its independently checked trigger rates.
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

function flightTable(d,showAnte){
  const b=d.bonus,S=d.superFlight,t=d.tiers,r=d.roam;
  const group=n=>n.toLocaleString('en-US');
  const rows=[
    ['3','Wax Flight',t.WAX3.spins],['4','Wax Flight',t.WAX4.spins],
    ['5','Super Sun Flight',t.SUPER5.spins],['6','Super Sun Flight',t.SUPER6.spins],
    ['7','Hidden Flight',t.HIDDEN.spins],['8+','Max Win',0]
  ];
  const rate=(mode,s)=>Number((100*d.odds[mode].discs[s]).toFixed(6))+'%';
  const chance=(mode,s)=>group(Math.round(1/d.odds[mode].discs[s]));
  const limit=n=>n+Math.floor((b.maxSpins-n)/b.retrigger)*b.retrigger;
  const pair=i=>r.multipliers[i].map(x=>x+'x').join(' and ');
  return [
    '<h2>Sun Discs</h2>',
    '<div class="hb-row"><img class="hb-ic" src="assets/sym/s-scatter.jpg" alt=""><p>Count the <b>Sun Discs</b> after the last tumble of a base spin. They do not form clusters. The table shows the award and the chance per spin.</p></div>',
    '<table class="hb-modes hb-flights"><tr><th>Discs</th><th>Award</th><th>Base</th>'+(showAnte?'<th>Hubris Bet</th>':'')+'</tr>',
    ...rows.map(([s,label,n])=>'<tr><td>'+s+'</td><td><b>'+label+'</b><br>'+(n?n+' free spins':fmtX(d.cap)+' now')+'</td><td>'+rate('BASE',s)+'</td>'+(showAnte?'<td>'+rate('ANTE',s)+'</td>':'')+'</tr>'),
    '</table>',
    '<p>Eight or more Discs end the round immediately at <b>'+fmtX(d.cap)+'</b>, including everything already won. This happens about once in '+chance('BASE','8+')+' base spins. No free spins follow.</p>',
    '<div class="hb-bonus"><h3>Wax Flight</h3><p>Three Discs start '+t.WAX3.spins+' free spins. Four start '+t.WAX4.spins+'. Wax Flight starts with no scars.</p></div>',
    '<div class="hb-bonus"><h3>Super Sun Flight</h3><p>Five Discs start '+t.SUPER5.spins+' free spins. Six start '+t.SUPER6.spins+'. You begin with '+S.startScars+' fire scars. Every new Sun is at least '+S.minSun+'x.</p></div>',
    '<div class="hb-bonus"><h3>Hidden Flight</h3><p>Seven Discs start '+t.HIDDEN.spins+' free spins, about 1 in '+chance('BASE','7')+' base spins'+(showAnte?' with or without Hubris Bet':'')+'. These free spins award at least '+fmtX(t.HIDDEN.minBonusWin)+' in total, subject to the round limit. Hidden Flight cannot retrigger.</p>',
    '<p>Two roaming wilds stay through every tumble, winning cluster and Sea wash. Symbols fall past them. Each moves '+r.step.join(' or ')+' grid steps between spins. They never overlap or swap places.</p>',
    '<p>They start at <b>'+pair(0)+'</b>, rise to <b>'+pair(1)+'</b> on spin '+r.boostAt[0]+' and reach <b>'+pair(2)+'</b> on spin '+r.boostAt[1]+'. They combine with other wilds under the same cluster rules.</p></div>',
    '<h3>Fire scars</h3><p>Wax Flight and Super Sun Flight open each free spin with at least '+b.minIcarus+' Icarus symbols. Hidden Flight opens each with at least '+b.hiddenMinIcarus+'. Each Sun created by a flight leaves a scar on its starting cell, even if the Sea washes that Sun away. Scars stay until the free spins end.</p>',
    '<p>On a scar, flights that resolve to Sun or Sea go to the <b>Sun about '+Math.round(100*b.scarSunP)+'%</b> of the time and the <b>Sea about '+Math.round(100*(1-b.scarSunP))+'%</b>. A Sun formed there moves up one multiplier step, for example from 5x to 10x, up to '+group(d.ladder.at(-1))+'x. More scars on the same cell still add only one step.</p>',
    '<h3>More spins</h3><p>During Wax Flight and Super Sun Flight, 3 or more Sun Discs at the end of a free spin add '+b.retrigger+' spins if the full award fits within '+b.maxSpins+' spins. A '+t.WAX3.spins+'-spin start can reach '+limit(t.WAX3.spins)+' spins. A '+t.WAX4.spins+'-spin start can reach '+limit(t.WAX4.spins)+'. Extra Discs on a free spin never change the flight or trigger the instant maximum.</p>'
  ].join('\n');
}

function modeTable(d,showAnte,bet,money){
  const modes=[['BASE','Base game','One base spin.']];
  if(showAnte)modes.push(
    ['ANTE','Hubris Bet','The higher price applies to each spin, including autoplay, until you switch it off.'],
    ['BUY','Wax Flight','Starts '+d.tiers.WAX3.spins+' free spins.'],
    ['SUPER','Super Sun Flight','Starts '+d.tiers.SUPER5.spins+' free spins with '+d.superFlight.startScars+' fire scars and Suns of '+d.superFlight.minSun+'x or higher.']
  );
  const rows=modes.map(([k,label,detail])=>'<tr><td><b>'+label+'</b><br><span>'+detail+'</span></td><td>'+fmtX(d.prices[k])+'</td><td>'+money(bet*d.prices[k])+'</td></tr>');
  return [
    '<h2>Modes and prices</h2>',
    '<table class="hb-modes"><tr><th>Mode</th><th>Price</th><th>At this bet</th></tr>',...rows,'</table>',
    showAnte?'<p>Hubris Bet costs '+fmtX(d.prices.ANTE)+' the base bet per spin. The chance of three or more Sun Discs rises from about 1 in '+d.odds.BASE.anyOneIn+' spins to 1 in '+d.odds.ANTE.anyOneIn+'. The chances of Hidden Flight and the instant maximum stay the same.</p>':'',
    showAnte?'<p>Direct flights skip the base spin. Their free-spin rules match the equivalent flight from Sun Discs, but the chances of individual results differ. All symbol awards and the round limit use the base bet.</p>':'',
    '<p>Approximate chance of reaching '+fmtX(d.cap)+' by any route, per round in each mode.</p>',
    '<ul>'+modes.map(([k,label])=>'<li><b>'+label+'</b> &middot; 1 in '+d.odds[k].maxOneIn.toLocaleString('en-US')+'</li>').join('')+'</ul>'
  ].join('\n');
}

export async function openRules() {
  if (ROOT || X.G.busy) return;
  closeIntro();
  const d = await loadData(); if (ROOT) return;
  const bet = X.STATE.bet, money = units => X.money(Math.round(units));
  const showAnte = !X.G.noBuy || !!X.REPLAY;
  const el = document.createElement('div'); el.id = 'hb-rules'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', X.socialText('Rules and paytable'));
  el.innerHTML = `
  <div class="hb-scroll" tabindex="-1"><div class="hb-page">
    <header>
      <img class="hb-logo" src="assets/ui/logo-clean.webp" alt="HUBRIS">
      <div class="hb-upto"><span class="hb-word"></span><span class="hb-dig" aria-label="${fmtX(d.cap)}">${digits(d.cap.toLocaleString('en-US') + 'x')}</span></div>
      <p class="hb-key"><b>Max win ${fmtX(d.cap)}</b> the bet &middot; <b>RTP ${d.rtp.toFixed(2)}%</b> in every mode</p>
    </header>

    <h2>Clusters</h2>
    <p>HUBRIS has 6 columns and 6 rows. A cluster needs <b>5 or more matching symbols</b> connected up, down, left or right. Diagonal contact does not count. A wild may join a cluster that contains at least one matching regular symbol. All clusters on the board win together.</p>
    <h3>Tumbles</h3>
    <p>After the opening flights, winning symbols disappear, symbols above them fall and new symbols drop in. The two roaming wilds in Hidden Flight stay in place. Tumbles continue until no more clusters form or the round reaches the maximum. WIN tracks the round total.</p>
    <h2>Paytable</h2>
    <p class="hb-small">Each amount is for one cluster, in multiples of the base bet. Clusters of 15 or more use the final column. Open Every size for all amounts.</p>
    <div class="hb-pay">${d.pay.map(p => `
      <div class="hb-sym"><img src="assets/sym/${p.id}-astra.png" alt=""><div><div class="hb-name">${p.name}</div>
        <table>${[0, 1, 2, 5, 10].map(i => `<tr><td>${d.sizes[i]}</td><td>${pay(p.pays[i])}</td></tr>`).join('')}</table></div></div>`).join('')}
    </div>
    <details class="hb-full"><summary>Every size</summary><table class="hb-modes"><tr><th>Symbol</th>${d.sizes.map(z => `<th>${z}</th>`).join('')}</tr>
      ${d.pay.map(p => `<tr><td><b>${p.name}</b></td>${p.pays.map(v => `<td>${pay(v)}</td>`).join('')}</tr>`).join('')}</table></details>

    <h2>Icarus</h2>
    <div class="hb-row"><img class="hb-ic" src="assets/sym/w-wild-astra.png" alt=""><p><b>Every Icarus on the opening board flies at the same time</b>, before the first cluster is scored. No more Icarus symbols arrive during that spin.</p></div>
    <ul>
      <li><b>Sun.</b> Icarus becomes a Sun wild with a multiplier.</li>
      <li><b>Sea.</b> The Sea replaces the symbols in that column, including ordinary Sun wilds formed in the same wave. Sun Discs and the two roaming wilds in Hidden Flight stay in place.</li>
      <li><b>Survival.</b> If Icarus survives, the round ends at the maximum of ${fmtX(d.cap)}, including earlier wins.</li>
    </ul>
    <h3>Sun wilds</h3>
    <p>Each wild counts towards the size of every cluster it joins. An ordinary Sun falls with the tumbles and disappears after contributing to a win. Sun wilds never form a cluster on their own.</p>
    <p>Within a cluster, wilds connected horizontally or vertically multiply one another. Add the products of separate groups, then multiply the cluster amount by that total. A 2x wild touching a 5x wild gives 10x. The same wilds separated by a regular symbol give 7x.</p>
    <p>Sun multipliers follow these steps.</p>
    <div class="hb-ladder">${d.ladder.map(v => `<span>x${v}</span>`).join('')}</div>
    ${flightTable(d,showAnte)}
    ${modeTable(d,showAnte,bet,money)}

    <h2>Controls</h2>
    <ul>
      ${X.REPLAY ? '<li><b>SPIN</b> starts this replay, or plays it again after the result. No balance is used.</li>' : '<li><b>SPIN</b> plays one round at the price shown.</li>'}
      <li>${X.G.noSkip ? '' : 'Tap the board or SPIN to speed up the current spin: everything still plays, only faster. '}${X.G.noSpace ? '' : 'Space does the same as SPIN. '}Tap a flight card to continue.</li>
      ${X.REPLAY?'':'<li><b>− and +</b> beside BET, including in the flight menu, change the base bet by one step between rounds.</li>'}
      ${X.G.noBuy ? '' : '<li><b>BUY</b> opens the flight menu: Wax Flight, Super Sun Flight and the Hubris Bet switch.</li>'}
      ${X.autoDisabled() ? '' : '<li>The <b>circling arrows</b> open autoplay.</li>'}
      ${X.REPLAY || X.STATE.flags?.disabledTurbo ? '' : '<li>The <b>bolt</b> cycles through normal, turbo and super turbo.</li>'}
      <li>The <b>speaker</b> opens the volume slider. Tap its speaker to mute or restore all sound. The <b>M</b> key turns the music on or off.</li>
      <li>The <b>gear</b> opens settings: <b>Sound</b> and <b>Music</b> switch on or off, the <b>Music volume</b> and <b>Effects volume</b> sliders set how loud each is${X.STATE.flags?.disabledTurbo ? '' : ', and <b>Normal</b>, <b>Turbo</b> and <b>Super turbo</b> set the speed'}.</li>
      <li>The <b>i</b> opens these rules.</li>
      <li><b>Back</b> closes any panel (settings, rules, autoplay or the flight menu) and keeps any settings you changed. The Escape key does the same.</li>
      ${X.G.noBuy ? '' : '<li>In the flight menu, <b>BUY</b> on a flight opens a confirm screen with its price: <b>BUY</b> there starts it, <b>Back</b> cancels. The Hubris Bet switch turns the higher spin price on or off.</li>'}
    </ul>

    <h2>Good to know</h2>
    <ul>
      <li>Max win is <b>${fmtX(d.cap)}</b> the bet. A round that reaches it ends there and awards ${fmtX(d.cap)}.</li>
      <li>RTP (return to player) is <b>${d.rtp.toFixed(2)}%</b>. It is a long-run average over very many rounds, not a promise for any session.</li>
      <li>Each round's result is decided when the round starts. The tumbles and the flights only show it.</li>
      ${X.autoDisabled && X.autoDisabled() ? '' : '<li><b>Autoplay</b> (the circling arrows beside SPIN): opens a panel; pick 10, 25, 50 or 100 spins at the price shown to start. The button counts the spins left. Autoplay stops when free spins start, when the balance is too low for the next spin, or when you press SPIN or the autoplay button. Win screens close on their own while it runs.</li>'}
      <li>Expand <b>Every size</b> for the complete symbol table. Tap it again to collapse the table.</li>
      
    </ul>
    ${X.rulesExtra(X.G.noBuy && !X.REPLAY ? { ...d, prices: { BASE: d.prices.BASE } } : d, money, X.STATE.levels, X.REPLAY).replace(/>Sun Flight</g,'>Super Sun Flight<')}
    <div class="hb-foot"><button class="hb-back" type="button">Back</button></div>
  </div></div>
  <button class="hb-close" type="button" aria-label="Close">Back</button>`;
  mountPanel(el); ROOT = el; X.socialize(el);   // Stake.US: Engine's restricted words swapped
  for (const i of el.querySelectorAll('.hb-sym img, .hb-ic')) { const u = X.symPic(i.getAttribute('src').match(/sym\/(.+?)(?:-astra[.]png|[.]jpg)/)[1]); if (u) i.src = u; }   // the board's own bare symbols, not the old framed tiles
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
#hb-rules .hb-row { display: flex; gap: 12px; align-items: center; } #hb-rules .hb-ic { width: 72px; height: 72px; border-radius: 8px; flex: none; }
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
#hb-rules button:before { content:''; position:absolute; inset:0; z-index:-1; border-image:url(assets/keys/slab.webp) 24% fill / 13px stretch; }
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
@media (min-width: 521px) { #hb-rules .hb-pay { grid-template-columns: repeat(3, 1fr); } #hb-rules .hb-sym { gap: 14px; padding: 8px 14px; } #hb-rules .hb-sym img { width: 84px; height: 84px; } }   /* nine symbols, three rows of three */
@media (max-width: 1080px) {   /* BACK would lie on the page: the text scrolls under a solid strip instead of behind the key */
  #hb-rules { background: #14100d; } #hb-rules .hb-scroll { top: calc(62px + env(safe-area-inset-top)); padding-top: 0; } #hb-rules .hb-page { padding-top: 10px; }
}
@media (max-width: 520px) {
  #hb-rules .hb-sym:last-child:nth-child(odd) { grid-column: 1 / -1; justify-content: center; }
  #hb-rules .hb-sym { padding: 8px 5px; }
  #hb-rules .hb-sym td { padding-right: 4px; }
  #hb-rules .hb-pay { grid-template-columns: repeat(auto-fit,minmax(153px,1fr)); }
  #hb-rules .hb-modes td { padding: 7px 3px; font-size: 14px; }
  #hb-rules .hb-modes td span { font-size: 14px; }
  #hb-rules .hb-modes td:not(:first-child) { overflow-wrap:anywhere; white-space:normal; }
}
`;
  s.textContent += '#hb-rules table.hb-flights td:nth-child(2){text-align:left;white-space:normal} #hb-rules .hb-flights td:first-child{color:#f0dca8;text-align:center;font-weight:bold} #hb-rules .hb-flights th{overflow-wrap:anywhere} @media(max-width:520px){#hb-rules .hb-flights td,#hb-rules .hb-flights th{padding:7px 3px;font-size:13px}#hb-rules table.hb-flights td:nth-child(n+3){font-variant-numeric:tabular-nums;white-space:nowrap}}';
  document.head.appendChild(s);
}
