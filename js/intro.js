// Painted prologue. The cards are a separate screen, never a game state or an extra spin.
import { inscription, metalNumber } from './lettering.js';

// The canvas opens a dialog on pointerup. On touch devices the browser can then
// target the new dialog with the same tap's compatibility mouse events. Only a
// press that began inside this dialog may click it. Keyboard clicks have detail 0.
export function mountPanel(el) {
  let pressed = false;
  el.addEventListener('pointerdown', () => { pressed = true; }, true);
  el.addEventListener('pointercancel', () => { pressed = false; }, true);
  const guard = e => {
    if (!pressed && e.detail > 0) { e.preventDefault(); e.stopImmediatePropagation(); }
    if (e.type === 'click') pressed = false;
  };
  el.addEventListener('mousedown', guard, true);
  el.addEventListener('click', guard, true);
  document.body.appendChild(el);
}

let root, timer, trace, pending = 0, entered = () => {};
export const introOpen = () => !!root;
export function closeIntro() {
  pending = 0;   // a splash still decoding its art never mounts
  entered();
  if (!root) return;
  clearInterval(timer);
  // Short exit: the screen is already gone for the game (introOpen is false), the painting fades over the board.
  const el = root; root = null;
  el.classList.add('hi-out'); el.style.pointerEvents = 'none';
  // A splash whose entrance has not started yet (still held for its first frame) goes at once.
  if (el.classList.contains('hi-prep') || matchMedia('(prefers-reduced-motion: reduce)').matches) el.remove();
  else setTimeout(() => el.remove(), 260);
  trace('introClose');
}

// Every picture on the splash, decoded before it is shown, so it never paints as flat boxes and text.
const portraitSky = () => innerWidth / innerHeight <= 1.1;
const ART = ['assets/ui/logo-clean@0.5x.webp', 'assets/bonus/banner.webp', 'assets/bonus/bg-eclipse.jpg', 'assets/bonus/bg-father.jpg', 'assets/bonus/bg-wax.jpg',
  'assets/fx/sundisc.webp', 'assets/fx/crest.webp', 'assets/fx/feather.webp', 'assets/rigs/mascot/mascot.png', 'assets/rigs/s-scatter/s-scatter.png'];
const decoded = new Map();
function decodeArt() {
  const list = [...ART, portraitSky() ? 'assets/ui/bg-port@0.72x.jpg' : 'assets/ui/bg-land@0.72x.jpg'];
  return Promise.all(list.map(src => {
    if (!decoded.has(src)) { const img = new Image(); img.src = src; decoded.set(src, img.decode().then(() => img, () => img)); }
    return decoded.get(src);
  }));
}
const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);

// Registered crops from mascot.atlas, positioned over the exact pose picked for HUBRIS.
// The wing roots stay behind the torso, and the cloth has its own delayed beat.
const parts = [
  ['far', 1014, 1, 252, 339, 592, 74],
  ['near', 560, 1, 452, 489, 5, 22],
  ['tail', 1, 554, 327, 200, 105, 470],
  ['legs', 1464, 1, 380, 226, 129, 587],
  ['arm', 1268, 1, 194, 337, 622, 16],
  ['body', 1, 1, 557, 551, 94, 159],
];
export const figure = parts.map(([name, sx, sy, w, h, x, y]) =>
  `<i class="hi-${name}" style="left:${x / 8.5}%;top:${y / 8.5}%;width:${w / 8.5}%;height:${h / 8.5}%;background-size:${204800 / w}% ${75500 / h}%;background-position:${sx * 100 / (2048 - w)}% ${sy * 100 / (755 - h)}%"></i>`
).join('');

export async function showIntro(X) {
  if (root || pending || X.REPLAY || X.G.resume || X.G.busy) return;
  const ticket = pending = performance.now() || 1;
  // The rules values (WIN UP TO, spins, ladder) join the entrance when they come in time; a slow answer fills them in later.
  await within(Promise.all([decodeArt(), X.ruleBook.catch(() => null)]), 2500);
  if (pending !== ticket || root || X.G.busy) return;
  pending = 0;
  const el = document.createElement('div');
  root = el; trace = X.T;
  el.id = 'hb-intro'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'How to play HUBRIS');
  el.setAttribute('aria-modal', 'true');
  // Each card carries a long line and a short one; the popout sizes show the short one (80-fresh-review #3: the long text spilled out).
  const card = (id, art, copy, brief) => `<article class="hi-${id}"><i class="card-sun" aria-hidden="true"></i><div class="hi-art" aria-hidden="true">${art}</div>
    <h2></h2><p><span class="hi-long">${copy}</span><span class="hi-short">${brief}</span></p></article>`;
  el.innerHTML = `<style>${css}</style>
    <header><span class="hi-logo"><img src="assets/ui/logo-clean@0.5x.webp" alt="HUBRIS"></span><div class="hi-cap"></div></header>
    <section>
    ${card('sun', '<img class="hi-disc" src="assets/fx/sundisc.webp" alt=""><span></span>', 'Suns multiply every cluster they join, then burn out.', 'Suns multiply, then burn out.')}
    ${card('sea', `<div class="hi-icarus">${figure}</div><img class="hi-wave" src="assets/fx/crest.webp" alt=""><img class="hi-feather" src="assets/fx/feather.webp" alt="">`, 'All Icarus fly first. Sea washes away Sun wilds. Sun Discs stay.', 'Sun Discs survive Sea.')}
    ${card('wax', '<b></b><b></b><b></b>', '3–4 start Wax. 5–6 start Super. 7 start Hidden. 8+ win 15,000x.', '3–7 start flights. 8+ win 15,000x.')}
    </section>
    <button type="button"></button>`;
  ['Sun wilds', 'Icarus flies', 'Sun Discs'].forEach((name, i) => el.querySelectorAll('h2')[i].append(inscription(name)));
  const button = el.querySelector('button');
  button.append(inscription(navigator.maxTouchPoints ? 'Tap to continue' : 'Click to continue', 96, 'ivory'));
  el.addEventListener('click', closeIntro);
  el.addEventListener('keydown', e => {
    if (e.code === 'Space' || e.key === 'Enter' || e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation(); closeIntro();
    }
  });
  // The splash mounts with its moving parts held at almost zero opacity: the first paint and raster happen under the loader,
  // and the entrance starts only once frames run smoothly again, so a slow first frame cannot eat it.
  el.classList.add('hi-prep');
  X.introEntered = new Promise(r => { entered = r; });   // the game holds its background loading until the entrance has played
  document.body.appendChild(el); button.focus({ preventScroll: true });
  X.T('introOpen');
  // Use the same rules request as the paytable. A late response cannot mount a dismissed screen.
  X.ruleBook.then(d => {
    if (root !== el) return;
    el.querySelector('.hi-cap').append(inscription('Win up to'), metalNumber(X, d.cap.toLocaleString('en-US') + 'x'));
    const rung = el.querySelector('.hi-sun .hi-art span'), steps = d.ladder.map(n => metalNumber(X, 'x' + n));
    let i = 0;
    const advance = () => { rung.replaceChildren(steps[i]); i = (i + 1) % steps.length; };
    advance();
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) timer = setInterval(advance, 1250);
  }).catch(e => X.T('fallback', { from: 'intro values', to: 'rules only', why: String(e) }));
  await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
  smooth().then(() => { el.classList.remove('hi-prep'); setTimeout(entered, 1000); });
}
// Resolves after three frames in a row under 34 ms (or 1.5 s at most).
function smooth() {
  return new Promise(done => {
    const t0 = performance.now(); let last = 0, good = 0;
    const step = t => { if (last) good = t - last < 34 ? good + 1 : 0; last = t; if (good >= 3 || t - t0 > 1500) done(); else requestAnimationFrame(step); };
    requestAnimationFrame(step);
  });
}

const css = `
#hb-intro {
  --rim: min(5vw, 7.8vh); --side: min(4.35vw, 6.7vh);
  position: fixed; inset: 0; z-index: 18; box-sizing: border-box; cursor: pointer; isolation: isolate;
  display: grid; grid-template-rows: 23% 1fr max(44px,10%); justify-items: center; align-items: center;
  padding: max(5px,env(safe-area-inset-top)) max(10px,env(safe-area-inset-right)) max(5px,env(safe-area-inset-bottom)) max(10px,env(safe-area-inset-left));
  background: #10232b url(assets/ui/bg-land@0.72x.jpg) center / cover;
  color: #ffedc2; font: 700 clamp(14px, min(1.6vw,2.8vh), 28px)/1.08 HubrisBody; text-align: center;
}
#hb-intro * { box-sizing: border-box; pointer-events: none; }
#hb-intro .hb-cut, #hb-intro .hb-metal { object-fit: contain; max-width: 100%; width: auto; }
#hb-intro header { display: flex; align-items: center; flex-direction: column; width: 100%; height: 100%; }
#hb-intro header .hi-logo { position: relative; display: block; height: 79%; aspect-ratio: 550 / 243; max-width: 74%; }
#hb-intro header img { width: 100%; height: 100%; object-fit: contain; display: block; }
/* A slow clipped glint across the logo art only (masked by the logo itself). */
#hb-intro .hi-logo:after { content: ''; position: absolute; inset: 0; mix-blend-mode: soft-light; opacity: .9;
  background: linear-gradient(105deg, transparent 38%, #fff6d8 47%, #ffffff 50%, #fff6d8 53%, transparent 62%) 110% 0 / 250% 100% no-repeat;
  -webkit-mask: url(assets/ui/logo-clean@0.5x.webp) center / contain no-repeat; mask: url(assets/ui/logo-clean@0.5x.webp) center / contain no-repeat;
  display: none; }   /* no idle UI motion (Oz 12-18): no logo glint */
#hb-intro .hi-cap { height: 21%; display: flex; justify-content: center; align-items: center; gap: .32em; }
#hb-intro .hi-cap .hb-cut { height: 74%; }
#hb-intro .hi-cap .hb-metal { height: 115%; }
#hb-intro section { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: min(1.6vw,3vh); width: min(97%, 143vh); height: 100%; align-content: start; grid-template-rows: 91%; }
#hb-intro article { position: relative; isolation: isolate; filter: drop-shadow(0 6px 6px #1008049c); animation: hi-card 360ms cubic-bezier(.2,.8,.3,1) both; }
#hb-intro article:nth-child(1) { animation-delay: 380ms; }
#hb-intro article:nth-child(2) { animation-delay: 460ms; }
#hb-intro article:nth-child(3) { animation-delay: 540ms; }
/* Entrance: logo and WIN UP TO drop and settle, the cards rise in from 12% of their height with 80 ms offsets, then the prompt. */
#hb-intro header .hi-logo { animation: hi-drop 640ms 60ms cubic-bezier(.3,.7,.4,1) both; }
#hb-intro .hi-cap { animation: hi-drop 560ms 200ms cubic-bezier(.3,.7,.4,1) both; }
#hb-intro button { animation: hi-fade 300ms 900ms ease-out both;   /* fades in once, never pulses (Oz 12-18) */ }
#hb-intro { will-change: opacity; }   /* its own layer from the hidden first frame: the loader fade and the exit fade need no re-raster */
#hb-intro.hi-out { animation: hi-leave 240ms ease-in both; }
#hb-intro article:before, #hb-intro article:after { content: ''; position: absolute; }
#hb-intro article:before { inset: calc(var(--rim)*.56); background: var(--scene) center / cover; z-index: -2; box-shadow: inset 0 -4.7em 2.6em -1.2em #0c0708ef, inset 0 2em 2em -1em #12090e; }
#hb-intro article:after { inset: 0; border-image:url(assets/frame/slim.webp) 132 / calc(var(--rim)*1.05) stretch; z-index: -1; }
#hb-intro .card-sun { position:absolute; z-index:1; left:50%; top:0; width:calc(var(--rim)*2.1); aspect-ratio:986/963; transform:translate(-50%,-30%); background:url(assets/frame/sun.webp) center / contain no-repeat; filter:drop-shadow(0 3px 4px #0009); pointer-events:none; }
#hb-intro .hi-sun { --scene: url(assets/bonus/bg-eclipse.jpg); }
#hb-intro .hi-sea { --scene: url(assets/bonus/bg-father.jpg); top: 10%; }
#hb-intro .hi-wax { --scene: url(assets/bonus/bg-wax.jpg); }
#hb-intro h2, #hb-intro p { margin: 0; position: absolute; left: 16%; width: 68%; display: flex; align-items: center; justify-content: center; }
#hb-intro h2 { top: 17%; height: 7.8%; }
#hb-intro h2 canvas { height: 100%; }
#hb-intro p { text-wrap: balance; bottom: 12%; height: 19%; text-shadow: 0 1px 3px #0c0708,0 1px 4px #0c0708; }
#hb-intro .hi-art { position: absolute; inset: 26% 11% 32%; display: grid; place-items: center; }
#hb-intro .hi-disc, #hb-intro .hi-icarus { height: 100%; width: auto; max-width: 100%; position: absolute; object-fit: contain; }
#hb-intro .hi-disc { animation: hi-sun 15s linear infinite; }
#hb-intro .hi-sun .hi-art span { position: absolute; width: 32%; display: flex; justify-content: center; }
#hb-intro .hi-sun .hi-art span canvas { max-height: 6vh; animation: hi-hit 320ms ease-out; }
#hb-intro .hi-icarus { aspect-ratio: 1; animation: hi-rise 4.4s ease-in-out infinite; }
#hb-intro .hi-icarus i { position: absolute; background: url(assets/rigs/mascot/mascot.png) no-repeat; }
#hb-intro .hi-near { transform-origin: 88% 76%; animation: hi-wing 4.4s ease-in-out infinite; }
#hb-intro .hi-far { transform-origin: 12% 78%; animation: hi-wing 4.4s ease-in-out -.2s infinite reverse; }
#hb-intro .hi-tail { transform-origin: 95% 36%; animation: hi-wing 2.2s .22s ease-in-out infinite; }
#hb-intro .hi-wave { position: absolute; bottom: -3%; width: 88%; height: 28%; animation: hi-tide 3.6s ease-in-out infinite; mask-image: linear-gradient(90deg,transparent,black 20%,black 80%,transparent); }
#hb-intro .hi-feather { position: absolute; right: 16%; top: 30%; width: 11%; animation: hi-feather 3.8s linear infinite; }
#hb-intro .hi-wax b { position: absolute; width: 46%; aspect-ratio: 147/145; background: url(assets/rigs/s-scatter/s-scatter.png) .274% 1.28% / 348.3% 153.8% no-repeat; animation: hi-disc 4.2s ease-in-out infinite; filter: drop-shadow(0 4px 6px #3d0a08); }
#hb-intro .hi-wax b:first-child { left: 2%; top: 7%; }
#hb-intro .hi-wax b:nth-child(2) { right: 2%; top: 7%; animation-delay: -.4s; }
#hb-intro .hi-wax b:last-child { top: 26%; width: 52%; animation-delay: -.8s; }
#hb-intro button { pointer-events: auto; background: none; padding: 0; border: 0; cursor: pointer; min-height: 44px; max-width: 70%; }
#hb-intro button canvas { height: clamp(19px, 3.5vh, 37px); margin: auto; }
#hb-intro button:focus { outline: 0; }
@keyframes hi-sun { to { transform: rotate(1turn); } }
@keyframes hi-drop { 0% { opacity: 0; transform: translateY(-38%); } 55% { opacity: 1; transform: translateY(5%); } 78% { transform: translateY(-1.6%); } 100% { transform: none; } }
@keyframes hi-card { from { opacity: 0; transform: translateY(12%); } }
@keyframes hi-fade { from { opacity: 0; } }
@keyframes hi-leave { to { opacity: 0; } }
@keyframes hi-pulse { 50% { transform: scale(1.06); filter: brightness(1.18); } }
@keyframes hi-glint { 0% { background-position: 110% 0; } 30%, 100% { background-position: -10% 0; } }
@keyframes hi-hit { 0% { transform: scale(.75); } 60% { transform: scale(1.09); } }
@keyframes hi-rise { 50% { transform: translate(2%, -6%) rotate(2deg); } }
@keyframes hi-wing { 50% { transform: rotate(-7deg); } }
@keyframes hi-tide { 50% { transform: translate(-2%, -14%); } }
@keyframes hi-feather { 0% { transform: translate(0,-90%) rotate(-25deg); opacity: 0; } 24%,73% { opacity: 1; } 100% { transform: translate(-40%,260%) rotate(50deg); opacity: 0; } }
@keyframes hi-disc { 50% { transform: translateY(-7%) rotate(7deg); } }
@media (max-aspect-ratio: 11/10) {
  #hb-intro { --rim: min(7vw,3.4vh); --side: min(7.2vw,3.55vh); grid-template-rows: 16% 1fr max(44px,8.6%); background-image: url(assets/ui/bg-port@0.72x.jpg); font-size: clamp(14px,min(4.4vw,2.5vh),25px); }
  #hb-intro header .hi-logo { height: 74%; }
  #hb-intro .hi-cap { height: 26%; }
  #hb-intro section { width: min(100%,66vh); grid-template: repeat(3,minmax(0,1fr)) / 100%; gap: .9vh; padding-top: 1.1vh; box-sizing: border-box; }
  #hb-intro .card-sun { transform: translate(-50%,-16%); }
  #hb-intro .hi-sea { top: 0; }
  #hb-intro h2, #hb-intro p { left: 42%; width: 50%; }
  #hb-intro h2 { top: 23%; height: 16%; }
  #hb-intro p { bottom: 19%; height: 40%; }
  #hb-intro article:before { box-shadow: inset -12em 0 4em -2em #0c0708d9; }
  #hb-intro .hi-art { inset: 20% 59% 17% 6%; }
  #hb-intro .hi-sun .hi-art span { width: 42%; }
  #hb-intro .hi-sun .hi-art span canvas { max-height: 4vh; }
  #hb-intro .hi-wax b:first-child,#hb-intro .hi-wax b:nth-child(2) { top: 15%; }
  #hb-intro .hi-wax b:last-child { top: 37%; }
}
@media (min-aspect-ratio: 11/10) and (max-height: 480px) {
  #hb-intro { --rim: 6vh; --side: 6.2vh; font-size: clamp(12px,2vw,15px); grid-template-rows: 21% 1fr 44px; }
  #hb-intro .hi-art { inset: 24% 15% 39%; }
  #hb-intro h2 { top: 14%; }
  #hb-intro p { height: 27%; bottom: 10%; left: 13%; width: 74%; }
  #hb-intro .hi-wax b { width: min(42%,14vh); }
  #hb-intro .hi-wax b:last-child { width: min(51%,16vh); }
}
#hb-intro .hi-short { display: none; }
/* Engine popout sizes (400x225, 480x270): one short line per card, kept inside the inner panel and off most of the painting. */
@media (min-aspect-ratio: 11/10) and (max-height: 300px) {
  #hb-intro .hi-long { display: none; }
  #hb-intro .hi-short { display: inline; }
  #hb-intro p { left: 12%; width: 76%; height: 25%; bottom: 11%; font-size: 11px; line-height: 1.04; }
  #hb-intro .hi-art { inset: 24% 15% 37%; }
}
/* Layers for the entrance exist from the first (hidden) frame, so starting it does not stall on raster. */
#hb-intro article, #hb-intro header .hi-logo, #hb-intro .hi-cap, #hb-intro button { will-change: transform, opacity; }
#hb-intro.hi-prep article, #hb-intro.hi-prep header .hi-logo, #hb-intro.hi-prep .hi-cap, #hb-intro.hi-prep button { animation: none; opacity: .01; }
#hb-intro.hi-prep .hi-logo:after { animation: none; }
@media (prefers-reduced-motion: reduce) { #hb-intro, #hb-intro *, #hb-intro .hi-logo:after { animation: none !important; } }
`;
