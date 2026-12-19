// HUBRIS Stake Engine launch pieces, modelled on AFTERHOURS build/engine/stake/stake.js (itself from Time's Up's Stake build):
// the RGS address from rgs_url, a clean error panel (never a blank screen), bet levels filtered by the RGS config, the replay
// launch (replay=true&game&version&mode&event&amount) and the rules lines Engine asks for (bet range, RTP and max win per mode,
// disclaimer). Stake launches the game as .../index.html?sessionID&rgs_url&lang&currency&device&social.
import { socialText } from './locale.js';
const Q = new URLSearchParams(location.search);
const host = (Q.get('rgs_url') || '').trim();
const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?(\/|$)/.test(host);
export const RGS_BASE = !host ? '' : /^https?:\/\//.test(host) ? host.replace(/\/+$/, '') : `${local || location.protocol === 'http:' ? 'http' : 'https'}://${host.replace(/\/+$/, '')}`;
export const REPLAY = Q.get('replay') === 'true';
export class ApiError extends Error { constructor(code, status, message) { super(code); this.code = code; this.status = status; this.detail = message; } }

const ERR_TEXT = {
  ERR_LAUNCH: 'The game could not reach its server. Reload the game from the lobby.',
  ERR_IPB: 'Not enough balance for this spin. Lower the bet or add to your balance.',
  ERR_GLE: 'A limit on your account stops this spin.',
  ERR_IS: 'Your session has ended. Reload the game to continue.',
  ERR_ATE: 'Your session has expired. Reload the game to continue.',
  ERR_UE: 'Something went wrong. Reload the game to finish any open round.',
  ERR_VAL: 'That request was not accepted. Reload the game and try again.',
  ERR_LOC: 'The game is not available where you are.',
  ERR_GEN: 'Something went wrong on the server. Reload the game to finish any open round.',
  ERR_NET: 'Connection problem. Check your connection and reload the game to finish any open round.',
  ERR_HTTP: 'The server sent something unexpected. Reload the game to finish any open round.',
};
export function errText(e) {
  const code = e && (e.code || e.message);
  if (REPLAY) return code === 'ERR_NET' ? 'Connection problem. Check your connection and try again.' : 'This replay could not be loaded. Check the link and try again.';
  return socialText(ERR_TEXT[code] || ERR_TEXT.ERR_GEN);
}
// the panel: game fonts only, one button. RELOAD for anything that needs a new launch, OK for a note that can be closed
export function showError(msg, canClose) {
  injectCss();
  let box = document.getElementById('hb-err');
  if (!box) { box = document.createElement('div'); box.id = 'hb-err'; box.setAttribute('role', 'alertdialog'); box.innerHTML = '<div class="he-box"><h2>HUBRIS</h2><p class="he-msg"></p><div class="he-btns"></div></div>'; document.body.appendChild(box); }
  box.querySelector('.he-msg').textContent = msg;
  const btns = box.querySelector('.he-btns'); btns.innerHTML = '';
  const b = document.createElement('button'); b.type = 'button';
  if (canClose) { b.textContent = 'OK'; b.onclick = () => box.classList.remove('on'); } else { b.textContent = 'RELOAD'; b.onclick = () => location.reload(); }
  btns.appendChild(b); box.classList.add('on');
}
export function fail(e) { const code = e && (e.code || e.message); showError(errText(e), code === 'ERR_IPB' || code === 'ERR_GLE'); }

// bet levels: the RGS list, kept to minBet..maxBet on the stepBet grid; the default level when it is on the list
export function betLevels(c) {
  c = c || {}; const API = 1e6;
  const all = (c.betLevels && c.betLevels.length ? c.betLevels : [c.minBet || API]).map(Number);
  const ok = all.filter(l => (!c.minBet || l >= c.minBet) && (!c.maxBet || l <= c.maxBet) && (!c.stepBet || l % c.stepBet === 0));
  const levels = ok.length ? ok : all, def = levels.includes(+c.defaultBetLevel) ? +c.defaultBetLevel : levels[0];
  return { levels, def };
}
export const replayParams = () => ({ game: Q.get('game') || '', version: Q.get('version') || '', mode: (Q.get('mode') || 'BASE').toUpperCase(), event: Q.get('event') || '', amount: Math.round(+Q.get('amount') || 1e6) });

// rules: RTP and max win per mode (from rules.json, which make-rules-data.js measures from the Engine lookup tables when they exist),
// bet range from the RGS, the disclaimer (Stake's text, as Time's Up and AFTERHOURS shipped it)
export function rulesExtra(d, money, levels, replay) {
  const names = { BASE: 'Base game', BUY: 'Wax Flight', SUPER: 'Sun Flight', ANTE: 'Hubris Bet' }, modes = Object.keys(d.prices);
  const rtp = m => (d.rtpByMode && d.rtpByMode[m] != null ? d.rtpByMode[m] : d.rtp), mx = m => (d.maxWinByMode && d.maxWinByMode[m] != null ? d.maxWinByMode[m] : d.cap);
  const rows = modes.map(m => `<tr><td><b>${names[m] || m}</b></td><td>${d.prices[m].toLocaleString('en-US')}x</td><td>${(+rtp(m)).toFixed(2)}%</td><td>${(+mx(m)).toLocaleString('en-US')}x</td></tr>`).join('');
  return `<h2>RTP and max win by mode</h2>
    <table class="hb-modes"><tr><th>Mode</th><th>Price</th><th>RTP</th><th>Max win</th></tr>${rows}</table>
    <p class="hb-small">Price and max win are in multiples of the bet. RTP is a long-run average over very many rounds.</p>
    ${levels && levels.length && !replay ? `<h2>Bet range</h2><p>Bets from <b>${money(Math.min(...levels))}</b> to <b>${money(Math.max(...levels))}</b> per spin, in ${levels.length} steps set by the game server. A mode's price is its multiple of the bet.</p>` : ''}
    <h2>Fair play</h2>
    <p>Each round is independent of every other round. The result of every round is decided by the game server before it is shown; the tumbles and the flights only play it out.</p>
    <h2>Disclaimer</h2>
    <p>Malfunction voids all wins and plays. A consistent internet connection is required. In the event of a disconnection, reload the game to finish any uncompleted rounds. The expected return is calculated over many plays. The game display is not representative of any physical device and is for illustrative purposes only. Winnings are settled according to the amount received from the Remote Game Server and not from events within the web browser. TM and &copy; 2026 Engine.</p>
    <p class="hb-small">HUBRIS&trade; and &copy; 2026 Hooligans Studios. All rights reserved.</p>`;
}

function injectCss() {
  if (document.getElementById('hb-err-css')) return;
  const s = document.createElement('style'); s.id = 'hb-err-css';
  s.textContent = `
#hb-err { position: fixed; inset: 0; z-index: 40; display: none; align-items: center; justify-content: center; background: rgba(5,4,3,.82); }
#hb-err.on { display: flex; }
#hb-err .he-box { max-width: min(460px, 88vw); background: #14100d; border: 2px solid #b08a3e; border-radius: 14px; padding: 22px 24px; text-align: center; color: #d8c7a3; font: 700 18px/1.4 HubrisBody; }
#hb-err h2 { font: 700 22px/1.2 HubrisTitle; color: #e2c27a; letter-spacing: .06em; margin: 0 0 10px; }
#hb-err .he-msg { margin: 0 0 16px; }
#hb-err button { -webkit-appearance: none; appearance: none; background: #3a1410; color: #f0dca8; border: 2px solid #e2c27a; border-radius: 12px; padding: 10px 26px; font: 700 18px/1 HubrisTitle; letter-spacing: .08em; cursor: pointer; }
/* Match the replay space above the playfield in layout(), including the safe inset. */
#hb-replay { position: fixed; left: 50%; top: calc(var(--safe-top) + 5px); transform: translateX(-50%); z-index: 15;
  box-sizing: border-box; width: max-content; max-width: calc(100% - 12px - 2 * max(var(--safe-left),var(--safe-right)));
  background: #14100de6; border: 1px solid #b08a3e; border-radius: 10px; padding: 4px 12px;
  color: #f0dca8; font: 700 15px/1.2 HubrisTitle; text-align: center; text-wrap: balance; pointer-events: none; }
@media (max-width: 900px), (max-height: 520px), (max-aspect-ratio: 6/5) {
  #hb-replay { top: calc(var(--safe-top) + 2px); padding: 2px 7px; border-radius: 6px; font: 700 clamp(11px,3vw,13px)/1.1 HubrisTitle; }
}
@media (max-height: 300px) {
  #hb-replay { padding: 1px 6px; font-size: 11px; }
}
@media (max-width: 430px) {
  /* Mixed-case body lettering leaves room for six-decimal replay results. */
  #hb-replay { font-family: HubrisBody; font-size: clamp(10px,3.1vw,12px); }
}
`;
  document.head.appendChild(s);
}
export function replayLine(text) { injectCss(); let el = document.getElementById('hb-replay'); if (!el) { el = document.createElement('div'); el.id = 'hb-replay'; el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); } el.textContent = socialText(text); }
