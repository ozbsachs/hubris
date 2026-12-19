// HUBRIS in-browser mock RGS for the static play page (no server). Same API and the same answers as tools/serve.js:
// /wallet/authenticate | /wallet/balance | /wallet/play | /wallet/end-round, /bet/event, /bet/replay/{game}/{version}/{mode}/{event}.
// Rounds come from the LOCAL SAMPLE books (tools/sample-books.js), which tools/build-static.js writes as gzip chunks into books/.
// Picked by the lookup-table weights like serve.js; `~force=<id>` in the sessionID forces a book. PLAY MONEY ONLY, kept in memory
// (and in localStorage when the browser allows it, per sessionID).
const API = 1e6;
const LEVELS = [100000, 200000, 400000, 600000, 800000, 1000000, 2000000, 4000000, 6000000, 8000000, 10000000, 20000000, 50000000, 100000000, 1000000000];
let BASE = 'books/', modes = {};
const cache = new Map();   // decoded chunks, last few kept

// gzip bytes to text in the browser (DecompressionStream); a host that already decoded the file is handled too
async function gunzipText(buf) {
  const u = new Uint8Array(buf);
  if (u[0] !== 0x1f || u[1] !== 0x8b) return new TextDecoder().decode(u);
  const s = new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'));
  return await new Response(s).text();
}
async function getText(file) {
  const r = await fetch(BASE + file);
  if (!r.ok) throw new Error('books: ' + file + ' ' + r.status);
  return gunzipText(await r.arrayBuffer());
}

// load the index and every lookup table (small); the books themselves load chunk by chunk when a round needs them
export async function init(base, onStep) {
  if (base) BASE = base;
  const index = JSON.parse(await getText('index.json'));
  await Promise.all(index.modes.map(async m => {
    const rows = (await getText(m.lut)).trim().split('\n').map(l => l.split(',').map(Number));
    const cum = new Float64Array(rows.length); let acc = 0; rows.forEach((r, i) => { acc += r[1]; cum[i] = acc; });
    modes[m.name] = { cost: m.cost, rows, cum, total: acc, chunks: m.chunks };
    if (onStep) onStep(m.name);
  }));
  return index;
}
export const modeCount = () => Object.keys(modes).length;

// books are in LUT order (line k = id k, ids from 1); chunk i holds ids chunks[i].first .. next first - 1
// the chunk work runs in books-worker.js (off the main thread); without Workers it falls back to the main thread below
let worker = null, wseq = 0; const wait = new Map();
try {
  worker = new Worker(new URL('./books-worker.js', import.meta.url));
  worker.onmessage = e => { const w = wait.get(e.data.id); if (!w) return; wait.delete(e.data.id); if (e.data.error) w.no(new Error(e.data.error)); else w.ok(e.data.text); };
  worker.onerror = () => { worker = null; for (const w of wait.values()) w.no(new Error('books worker failed')); wait.clear(); };
} catch (e) { worker = null; }
const fromWorker = (file, line) => new Promise((ok, no) => { const id = ++wseq; wait.set(id, { ok, no }); worker.postMessage({ id, url: new URL(BASE + file, location.href).href, line }); });
async function book(M, id) {
  let i = M.chunks.length - 1; while (i > 0 && M.chunks[i].first > id) i--;
  const ch = M.chunks[i];
  if (worker) { try { return JSON.parse(await fromWorker(ch.file, id - ch.first)); } catch (e) { console.warn('books worker, falling back', e); } }
  let lines = cache.get(ch.file);
  if (!lines) { lines = (await getText(ch.file)).split('\n'); cache.set(ch.file, lines); if (cache.size > 4) cache.delete(cache.keys().next().value); }
  return JSON.parse(lines[id - ch.first]);
}
function pick(M) {   // weighted pick with a 53-bit uniform number
  const b = new Uint32Array(2); crypto.getRandomValues(b);
  const u = ((b[0] >>> 5) * 67108864 + (b[1] >>> 6)) / 9007199254740992 * M.total;
  let lo = 0, hi = M.cum.length - 1;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (M.cum[mid] > u) hi = mid; else lo = mid + 1; }
  return lo + 1;
}

// ---- sessions (play money; each sessionID is its own wallet) ----
const sessions = {};
const store = {
  get(id) { try { const v = localStorage.getItem('hubris-play-money:' + id); return v == null ? null : +v; } catch (e) { return null; } },
  set(id, v) { try { localStorage.setItem('hubris-play-money:' + id, String(v)); } catch (e) {} },
};
function session(id) {
  if (!sessions[id]) {
    const o = {}; String(id).split('~').slice(1).forEach(kv => { const [k, v] = kv.split('='); o[k] = v; });
    const cur = (o.cur || 'USD').toUpperCase(), scale = ['JPY', 'KRW', 'IDR', 'VND', 'CLP', 'ISK', 'UGX', 'XOF'].includes(cur) ? 100 : 1;
    const saved = o.bal == null && !o.force ? store.get(id) : null;   // forced test sessions always start fresh
    sessions[id] = { balance: saved != null && saved > 0 ? saved : Math.round((o.bal != null ? +o.bal : 10000) * API * scale), currency: cur, levels: o.levels ? o.levels.split(',').map(Number) : LEVELS.map(l => l * scale),
      def: o.def ? +o.def : 0, step: o.step ? +o.step : 0, round: null, betID: 0, force: o.force ? +o.force : 0, persist: o.bal == null && !o.force,
      flags: { socialCasino: o.social === '1', disabledFullscreen: false, disabledTurbo: o.turbo === '0', disabledSuperTurbo: o.superturbo === '0', disabledAutoplay: o.auto === '0',
        disabledSlamstop: o.slam === '0', disabledSpacebar: o.space === '0', disabledBuyFeature: o.buy === '0', displayNetPosition: o.net === '1', displayRTP: o.rtp === '1',
        displaySessionTimer: o.timer === '1', minimumRoundDuration: +(o.min || 0) }, auth: false };
  }
  return sessions[id];
}
const err = code => ({ error: code, message: code });
const bal = S => ({ amount: S.balance, currency: S.currency });
const save = (id, S) => { if (S.persist) store.set(id, S.balance); };

// one request: same path and body as the HTTP server, returns the same JSON
export async function call(p, body) {
  body = body || {};
  if (p.startsWith('/wallet/') || p === '/bet/event') {
    if (!body.sessionID) return err('ERR_IS');
    const S = session(body.sessionID);
    if (p === '/wallet/authenticate') {
      S.auth = true;
      return { balance: bal(S), config: { gameID: 'hubris', minBet: S.levels[0], maxBet: S.levels[S.levels.length - 1], stepBet: S.step || S.levels[0], defaultBetLevel: S.def || S.levels[Math.min(5, S.levels.length - 1)], betLevels: S.levels,
        betModes: Object.fromEntries(Object.entries(modes).map(([k, m]) => [k, { cost: m.cost }])), jurisdiction: S.flags }, round: S.round && S.round.active ? S.round : null };
    }
    if (!S.auth) return err('ERR_IS');
    if (p === '/wallet/balance') return { balance: bal(S) };
    if (p === '/wallet/play') {
      const M = modes[body.mode], amount = +body.amount;
      if (!M || !Number.isInteger(amount) || !S.levels.includes(amount)) return err('ERR_VAL');
      if (S.round && S.round.active) return err('ERR_VAL');
      const cost = Math.round(amount * M.cost); if (S.balance < cost) return err('ERR_IPB');
      const id = S.force && S.force <= M.rows.length ? S.force : pick(M), b = await book(M, id);
      S.balance -= cost;
      S.round = { betID: ++S.betID, amount, payout: Math.round(b.payoutMultiplier / 100 * amount), payoutMultiplier: b.payoutMultiplier / 100, costMultiplier: M.cost, active: b.payoutMultiplier > 0, mode: body.mode, event: null, state: b.events };
      save(body.sessionID, S);
      return { balance: bal(S), round: S.round };
    }
    if (p === '/wallet/end-round') {
      if (!S.round || !S.round.active) return err('ERR_VAL');
      S.balance += S.round.payout; S.round.active = false; save(body.sessionID, S); return { balance: bal(S) };
    }
    if (p === '/bet/event') { if (S.round) S.round.event = String(body.event); return { event: String(body.event) }; }
    return err('ERR_VAL');
  }
  const rp = p.match(/^\/bet\/replay\/([^/]+)\/([^/]+)\/([^/]+)\/(\d+)$/);
  if (rp) {
    const M = modes[decodeURIComponent(rp[3])], id = +rp[4];
    if (!M || id < 1 || id > M.rows.length) return { error: 'NOT_FOUND', message: 'Replay data not found.' };
    const b = await book(M, id); return { payoutMultiplier: b.payoutMultiplier / 100, costMultiplier: M.cost, state: b.events };
  }
  return err('ERR_VAL');
}
