// Stake Engine launch params the front end must honour (mock review 52, Engine Review blockers), copied from Time's Up's
// stake/js/05-stake.js (times-up-v15), the build that passed Engine's rating:
//  - currency: the symbol and decimals from Stake Engine's currency table (BTC 6, JPY 0, SC / GC after the number, ...).
//    Wins and prices are shown exactly as the RGS has them (a sub-unit amount gets the decimals it needs, up to 6);
//    the balance retains its sub-cent precision.
//  - social=true (Stake.US social casino): Engine's restricted words are swapped for the allowed ones everywhere text is
//    shown (captions, rules, settings, the buy panel); the drawn words BET / BONUS BUY / BUY are replaced by PLAY / BONUS / PLAY.
const Q = new URLSearchParams(location.search);
export let SOCIAL = Q.get('social') === 'true';
export let CURRENCY = 'USD';
// [symbol, decimals, symbol after the number]
const CUR = {USD:['$',2],CAD:['CA$',2],JPY:['¥',0],EUR:['€',2],RUB:['₽',2],CNY:['CN¥',2],PHP:['₱',2],INR:['₹',2],IDR:['Rp',0],KRW:['₩',0],BRL:['R$',2],MXN:['MX$',2],
  DKK:['KR',2,1],PLN:['zł',2,1],VND:['₫',0,1],TRY:['₺',2],CLP:['CLP',0,1],ARS:['ARS',2,1],PEN:['S/',2],NGN:['₦',2],SAR:['SAR',2,1],ILS:['ILS',2,1],AED:['AED',2,1],TWD:['NT$',2],
  NOK:['kr',2],KWD:['KD',2],JOD:['JD',2],CRC:['₡',2],TND:['TND',2,1],SGD:['SG$',2],MYR:['RM',2],OMR:['OMR',2,1],QAR:['QAR',2,1],BHD:['BD',2],
  XGC:['GC',2,1],XSC:['SC',2,1],XEC:['SC',2,1],
  BTC:['BTC',6,1],USDT:['USDT',2,1],
  EGP:['EGP',2,1],NZD:['NZ$',2],BOB:['Bs',2],GHS:['GH₵',2],KES:['KSh',2],MAD:['MAD',2,1],BAM:['KM',2],ISK:['kr',0,1],TZS:['TSh',2],UGX:['USh',0],XOF:['CFA',0,1]};
const API = 1e6, MAXD = 6;
let C;
export function setLocale(code, social) {
  const value = String(code || Q.get('currency') || '').toUpperCase();
  SOCIAL ||= social === true || ['XGC','XSC','XEC'].includes(value);
  CURRENCY = SOCIAL ? (value === 'XGC' ? 'XGC' : 'XSC') : /^[A-Z]{3,6}$/.test(value) ? value : 'USD';
  C = CUR[CURRENCY] || [CURRENCY,2,1];
}
setLocale();
export const currencyInfo = () => ({ code: CURRENCY, symbol: C[0], decimals: C[1], after: !!C[2] });
function fmt(units, d) {
  const v = units / API, s = Math.abs(v).toFixed(d).replace(/^(\d+)/, m => m.replace(/\B(?=(\d{3})+(?!\d))/g, ',')), sign = v < 0 ? '-' : '';
  return C[2] ? `${sign}${s} ${C[0]}` : `${sign}${C[0]}${s}`;
}
// exact: a sub-unit amount gets the extra decimals it needs (integer test, no float drift). rolling: a count-up's in-between value
export function money(units, rolling) {
  let d = C[1]; while (!rolling && d < MAXD && Math.round(Math.abs(units)) % 10 ** (MAXD - d) !== 0) d++;
  return fmt(units, d);
}
export function balanceMoney(units) { return money(units); }

// Engine's restricted phrases for social casino and their replacements, longest first (Time's Up's table)
const PAIRS = [["be awarded to player's accounts","appear in player's accounts"],['at the cost of','for'],['place your bets','come and play'],['bonus buy','bonus'],['buy bonus','get bonus'],
  ['win feature','play feature'],['total bet','total play'],['loss limit','stop limit'],['loss streak','miss streak'],['pay table','win table'],['paytable','win table'],['paylines','lines'],['payline','line'],
  ['payouts','wins'],['payout','win'],['pays out','won'],['paid out','win'],['pay out','win'],['cost of','can be played for'],['betting','playing'],['bets','plays'],['bet','play'],['buys','plays'],['buy','play'],
  ['bought','instantly triggered'],['purchase','play'],['wager','play'],['gamble','play'],['stake','play amount'],['cash','coins'],['money','coins'],['credit','coins'],['currency','token'],['deposit','get coins'],
  ['withdraw','redeem'],['profit','net gain'],['payer','winner'],['pays','wins'],['paid','won'],['pay','win'],['rebet','respin'],['fund','balance']];
const RE = PAIRS.map(([a, b]) => [new RegExp(`\\b${a.replace(/ /g, '\\s+')}\\b`, 'gi'), b]);
const keepCase = (src, rep) => src === src.toUpperCase() ? rep.toUpperCase() : src[0] === src[0].toUpperCase() ? rep[0].toUpperCase() + rep.slice(1) : rep;
export function socialText(s) { if (!SOCIAL || !s) return s; let out = String(s); for (const [re, rep] of RE) out = out.replace(re, m => keepCase(m, rep)); return out; }
export function socialize(root) {   // rewrite every text node (and aria-label / title / alt) under a DOM root
  if (!SOCIAL || !root) return;
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
  while ((n = w.nextNode())) { if (n.parentNode && /SCRIPT|STYLE/.test(n.parentNode.nodeName)) continue; const t = socialText(n.nodeValue); if (t !== n.nodeValue) n.nodeValue = t; }
  if (root.querySelectorAll) [root, ...root.querySelectorAll('[aria-label],[title],[alt]')].forEach(e => ['aria-label', 'title', 'alt'].forEach(a => { const v = e.getAttribute && e.getAttribute(a); if (v) { const t = socialText(v); if (t !== v) e.setAttribute(a, t); } }));
}
