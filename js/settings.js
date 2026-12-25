// HUBRIS settings, behind the menu button: Sound, Music, the two volumes, and the game speed (normal, turbo, super turbo).
// A small DOM panel over the canvas in the game's own fonts (assets/fonts), like the rules page. Values are kept by audio.js
// (sound, music, volumes) and game.js (speed) in localStorage.
import { carveTitles, inscription } from './lettering.js';
import { closeIntro, mountPanel } from './intro.js';
let X, ROOT = null;
export function initSettings(ctx) { X = ctx; injectCss(); }
export const settingsOpen = () => !!ROOT;
// One click on the speaker opens a volume popover right under it (BELLS.md s10): the slider is focused, drag or click sets it, a click
// anywhere else closes it, the speaker inside mutes. One slider moves music and effects together; the two exact sliders stay in Settings.
let POP = null;
export const volumeOpen = () => !!POP;
export function closeVolume() { if (!POP) return; POP.el.remove(); document.removeEventListener('pointerdown', POP.away, true); POP = null; X.T('volumeClose'); }
export function toggleVolume(hit) {
  if (POP) { closeVolume(); return; }
  injectCss(); const A = X.audio, cv = X.app.canvas, cr = cv.getBoundingClientRect(), k = cr.width / X.app.screen.width;
  const el = document.createElement('div'); el.id = 'hb-vol'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Volume');
  const pct = () => A.soundOn ? Math.round(Math.max(A.musicVol, A.sfxVol) * 100) : 0;
  el.innerHTML = `<button type="button" class="hv-mute" aria-label="Mute"></button><input type="range" aria-label="Volume" min="0" max="100" value="${pct()}"><span class="hv-n">${pct()}</span>`;
  const r = el.querySelector('input'), mute = el.querySelector('.hv-mute'), n = el.querySelector('.hv-n');
  const paint = () => { const v = A.soundOn ? +r.value : 0; r.style.setProperty('--v', v + '%'); n.textContent = v; mute.classList.toggle('off', !A.soundOn || v === 0); };
  document.body.appendChild(el);
  const w = el.offsetWidth, h = el.offsetHeight, cx = cr.left + (hit.x + hit.w / 2) * k, top = cr.top + (hit.y + hit.h) * k + 8;
  el.style.left = Math.max(6, Math.min(innerWidth - w - 6, cx - w / 2)) + 'px'; el.style.top = Math.min(innerHeight - h - 6, top) + 'px';
  r.addEventListener('input', () => { const v = +r.value; if (!A.soundOn && v > 0) { A.setSound(true); X.soundChanged(true); } A.setMusicVolume(v); A.setSfxVolume(v); paint(); X.T('volume', v); });
  mute.addEventListener('click', () => { const on = !A.soundOn; A.setSound(on); X.soundChanged(on); if (on && +r.value === 0) { r.value = 60; A.setMusicVolume(60); A.setSfxVolume(60); } paint(); });
  const away = e => { if (!el.contains(e.target)) { closeVolume(); } };
  POP = { el, away }; setTimeout(() => document.addEventListener('pointerdown', away, true), 0);
  el.addEventListener('keydown', e => { if (e.key === 'Escape') closeVolume(); });
  paint(); r.focus({ preventScroll: true }); X.T('volumeOpen');
}
export function closeSettings() { if (!ROOT) return; ROOT.remove(); ROOT = null; X.T('settingsClose'); }

export function openSettings() {
  if (ROOT) return;
  closeIntro();
  const A = X.audio, el = document.createElement('div'); el.id = 'hb-set'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-label', 'Settings');
  const row = (label, inner) => `<div class="hs-row"><span>${label}</span><div>${inner}</div></div>`;
  const tog = (id, on) => `<button type="button" class="hs-tog${on ? ' on' : ''}" aria-label="${id}" aria-pressed="${on}" data-k="${id}">${on ? 'ON' : 'OFF'}</button>`;
  el.innerHTML = `<div class="hs-panel">
    <h2>Settings</h2>
    ${row('Sound', tog('sound', A.soundOn))}
    ${row('Music', tog('music', A.musicOn))}
    ${row('Music volume', `<input type="range" aria-label="Music volume" min="0" max="100" value="${Math.round(A.musicVol * 100)}" data-k="mvol">`)}
    ${row('Effects volume', `<input type="range" aria-label="Effects volume" min="0" max="100" value="${Math.round(A.sfxVol * 100)}" data-k="svol">`)}
    ${X.STATE.flags?.disabledTurbo ? '' : row('Speed', ['Normal', 'Turbo', 'Super turbo'].map((n, i) => `<button type="button" class="hs-sp${X.speed() === i ? ' on' : ''}" aria-pressed="${X.speed() === i}" data-sp="${i}">${n}</button>`).join(''))}
    <p class="hs-note">${X.G.noSkip ? '' : 'Tap the board or SPIN to speed up the current spin: everything still plays, only faster. '}${X.G.noSpace ? '' : 'Space does the same as SPIN.'}</p>
    <button type="button" class="hs-close">Back</button>
  </div>`;
  mountPanel(el); ROOT = el; X.socialize(el);   // Stake.US: Engine's restricted words swapped
  carveTitles(el, 'h2,button');
  el.querySelector('.hs-panel').tabIndex = -1; el.querySelector('.hs-panel').focus({ preventScroll: true });
  el.addEventListener('click', e => { if (e.target === el) closeSettings(); });
  el.querySelector('.hs-close').addEventListener('click', closeSettings);
  el.querySelectorAll('.hs-tog').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.k, on = !b.classList.contains('on');
    if (k === 'sound') { A.setSound(on); X.soundChanged(on); } else A.setMusic(on);
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    b.replaceChildren(inscription(on ? 'ON' : 'OFF')); X.T('setting', { k, on });
  }));
  const fillTo = r => r.style.setProperty('--v', r.value + '%');   // the gold part of the drawn track
  el.querySelectorAll('input[type=range]').forEach(r => { fillTo(r); r.addEventListener('input', () => { fillTo(r); if (r.dataset.k === 'mvol') A.setMusicVolume(+r.value); else A.setSfxVolume(+r.value); }); });
  el.querySelectorAll('.hs-sp').forEach(b => b.addEventListener('click', () => {
    X.setSpeed(+b.dataset.sp); el.querySelectorAll('.hs-sp').forEach(o => {
      o.classList.toggle('on', o === b); o.setAttribute('aria-pressed', String(o === b));
    }); X.T('setting', { k: 'speed', v: +b.dataset.sp });
  }));
  el.addEventListener('keydown', e => { if (e.key === 'Escape') closeSettings(); });
  X.T('settingsOpen');
}

function injectCss() {
  if (document.getElementById('hb-set-css')) return;
  const s = document.createElement('style'); s.id = 'hb-set-css';
  s.textContent = `
#hb-vol { position: fixed; z-index: 19; display: flex; align-items: center; gap: 10px; padding: 8px 14px 8px 10px; color: #e2c27a; font: 700 16px/1 HubrisBody; background: #14100df5; border: 3px solid #5a4224; border-radius: 6px; box-shadow: 0 6px 18px rgba(0,0,0,.6), inset 0 0 0 1px #2a211a; }
#hb-vol * { box-sizing: border-box; }
#hb-vol .hv-mute { width: 34px; height: 34px; border: 0; padding: 0; cursor: pointer; background: url(assets/ui/btn-sound.webp) center/contain no-repeat; }
#hb-vol .hv-mute { position: relative; }
#hb-vol .hv-mute.off { opacity: .45; }
#hb-vol .hv-mute.off::after { content: ''; position: absolute; left: 3px; right: 3px; top: 50%; height: 3px; background: #e2c27a; transform: rotate(-40deg); }
#hb-vol .hv-n { width: 2.2em; text-align: right; }
#hb-vol input[type=range] { -webkit-appearance: none; appearance: none; width: 150px; height: 34px; margin: 0; background: transparent; cursor: pointer; --v: 50%; outline: none; }
#hb-vol input[type=range]::-webkit-slider-runnable-track { height: 10px; border-radius: 5px; border: 2px solid #5a4224; background: linear-gradient(90deg, #d9a441 var(--v), #1d1712 var(--v)); }
#hb-vol input[type=range]::-moz-range-track { height: 10px; border-radius: 5px; border: 2px solid #5a4224; background: linear-gradient(90deg, #d9a441 var(--v), #1d1712 var(--v)); }
#hb-vol input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; width: 22px; height: 22px; margin-top: -8px; border-radius: 50%; background: #e2c27a; border: 3px solid #5a4224; }
#hb-vol input[type=range]::-moz-range-thumb { width: 16px; height: 16px; border-radius: 50%; background: #e2c27a; border: 3px solid #5a4224; }
#hb-vol input[type=range]:focus-visible::-webkit-slider-thumb { outline: 2px solid #fff3c4; }
#hb-set { position: fixed; inset: 0; z-index: 20; background: rgba(5,4,3,.82); display: flex; align-items: center; justify-content: center; color: #d8c7a3; font: 700 18px/1.4 HubrisBody; }
#hb-set { padding:max(8px,env(safe-area-inset-top)) max(12px,env(safe-area-inset-right)) max(8px,env(safe-area-inset-bottom)) max(12px,env(safe-area-inset-left)); }
#hb-set, #hb-set * { box-sizing: border-box; }
#hb-set .hs-panel { width:min(540px,100%); max-height:100%; overflow:auto; overscroll-behavior:contain; touch-action:pan-y; outline:none; background:#14100df5 padding-box; border:clamp(12px,2.5vh,24px) solid transparent; border-image:url(assets/frame/slim.webp) 132 stretch; padding:10px 16px 8px; }
#hb-set h2 { font: 700 22px/1.2 HubrisTitle; color: #e2c27a; letter-spacing: .04em; margin: 0 0 12px; text-align: center; }
#hb-set .hs-row { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 9px 0; border-bottom: 1px solid #2a211a; }
#hb-set .hs-row > div { display: flex; gap: 6px; flex-wrap: wrap; justify-content: flex-end; }
#hb-set .hb-cut { height:1.2em; object-fit:contain; max-width:100%; margin:auto; }
#hb-set button { appearance:none; position:relative; isolation:isolate; min-width:64px; min-height:44px; font-size:15px; background:none; border:0; padding:7px 12px; cursor:pointer; }
#hb-set button:before { content:''; position:absolute; inset:0; z-index:-1; border-image:url(assets/keys/slab.webp) 24% fill / 13px stretch; }
#hb-set button.on:before { border-image-source:url(assets/keys/slab-fire.webp); filter:none; }
#hb-set button:active { transform:scale(.96); }
#hb-set input[type=range] { -webkit-appearance: none; appearance: none; width: min(200px, 40vw); height: 44px; margin:0; background: transparent; cursor: pointer; --v: 50%; }
#hb-set input[type=range]::-webkit-slider-runnable-track { height: 10px; border-radius: 5px; border: 2px solid #5a4224; background: linear-gradient(90deg, #d9a441 var(--v), #1d1712 var(--v)); }
#hb-set input[type=range]::-moz-range-track { height: 10px; border-radius: 5px; border: 2px solid #5a4224; background: linear-gradient(90deg, #d9a441 var(--v), #1d1712 var(--v)); }
#hb-set input[type=range]::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 22px; height: 22px; margin-top: -8px; border-radius: 6px; border: 2px solid #3a2a16; background: linear-gradient(#f0dca8, #b08a3e); box-shadow: 0 2px 3px #000a; }
#hb-set input[type=range]::-moz-range-thumb { width: 18px; height: 18px; border-radius: 6px; border: 2px solid #3a2a16; background: linear-gradient(#f0dca8, #b08a3e); }
#hb-set button:focus, #hb-set input:focus { outline: none; } #hb-set button:focus-visible, #hb-set input:focus-visible { box-shadow: 0 0 0 3px #e2c27a66; }
#hb-set .hs-note { font-size: 15px; color: #bfae8c; margin: 12px 0 8px; }
#hb-set .hs-close { display: block; margin: 6px auto 0; padding: 8px 18px; border-color: #b08a3e; }
@media (max-width: 520px) {
  #hb-set { font-size:16px; }
  #hb-set .hs-panel { padding:8px 12px; }
  #hb-set .hs-row { padding:4px 0; gap:6px; }
  #hb-set .hs-row:has(.hs-sp) { display:block; }
  #hb-set .hs-row:has(.hs-sp)>div { display:grid; grid-template-columns:1fr .85fr 1.5fr; gap:4px; }
  #hb-set button { font-size:13px; padding:6px; min-width:54px; }
  #hb-set .hs-close { min-width:100px; }
}
@media (min-width:521px) and (max-height:570px) {
  #hb-set .hs-panel { display:grid; width:min(720px,100%); padding:8px 12px; grid-template-columns:1fr 1fr; gap:4px 16px; font-size:16px; }
  #hb-set h2,#hb-set .hs-row:has(.hs-sp) { grid-column:1/-1; margin:0; }
  #hb-set .hs-row { padding:0; gap:6px; }
  #hb-set input[type=range] { width:min(150px,23vw); }
  #hb-set .hs-note { margin:0; line-height:1.15; }
  #hb-set .hs-close { align-self:center; }
}
`;
  document.head.appendChild(s);
}
