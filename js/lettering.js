// HUBRIS inscription alphabet. All capitals are cut on a 100-unit cap height.
// Wedge terminals, a split apex on M, and a descending R leg repeat the cuts in the stonework.
const cuts = {
  A: [83, 'M0 100L9 91L37 8L35 0H48L76 91L83 100H50L56 92L51 75H25L20 92L27 100ZM29 62H47L38 30Z'],
  B: [75, 'M0 0H40Q68 0 68 24Q68 40 54 46Q73 51 73 71Q73 100 41 100H0L8 91V9ZM27 12V41H36Q49 41 49 26Q49 12 36 12ZM27 53V88H38Q53 88 53 70Q53 53 37 53Z'],
  C: [73, 'M69 0V31L56 15Q20 2 20 51Q20 95 54 86L71 67L68 94Q59 101 41 101Q0 101 0 51Q0 0 43 0Q55 0 62 5Z'],
  D: [80, 'M0 0H36Q78 0 78 49Q78 100 36 100H0L8 91V9ZM27 12V88H35Q58 88 58 49Q58 12 35 12Z'],
  E: [70, 'M0 0H66V25L54 13H26V42H47L56 34V63L47 55H26V87H55L69 72L66 100H0L8 91V9Z'],
  F: [66, 'M0 0H65V26L52 13H26V44H46L55 36V65L46 57H26V91L36 100H0L8 91V9Z'],
  G: [81, 'M72 0V29L58 15Q20 3 20 51Q20 95 55 87V62L44 53H80L73 62V94Q61 101 42 101Q0 101 0 51Q0 0 43 0Q56 0 65 5Z'],
  H: [83, 'M0 0H34L27 9V42H56V9L49 0H83L75 9V91L83 100H49L56 91V55H27V91L34 100H0L8 91V9Z'],
  I: [37, 'M0 0H37L28 9V91L37 100H0L9 91V9Z'],
  J: [58, 'M20 0H57L49 9V72Q49 102 20 102Q8 102 0 96V71L12 87Q30 95 30 73V9Z'],
  K: [82, 'M0 0H34L27 9V45L57 9L51 0H80L42 44L75 92L82 100H55L27 55V91L34 100H0L8 91V9Z'],
  L: [67, 'M0 0H36L27 9V87H51L67 70L63 100H0L8 91V9Z'],
  M: [101, 'M0 0H29L51 61L73 0H101L93 9V91L101 100H67L74 91V32L48 102L22 32V91L30 100H0L8 91V9Z'],
  N: [85, 'M0 0H26L62 65V9L54 0H84L76 9V100H61L22 31V91L30 100H0L8 91V9Z'],
  O: [83, 'M41 0Q82 0 82 50Q82 101 41 101Q0 101 0 50Q0 0 41 0ZM41 12Q20 12 20 50Q20 89 41 89Q62 89 62 50Q62 12 41 12Z'],
  P: [73, 'M0 0H40Q71 0 71 30Q71 61 39 61H27V91L36 100H0L8 91V9ZM27 12V49H37Q52 49 52 30Q52 12 37 12Z'],
  Q: [86, 'M41 0Q82 0 82 50Q82 78 65 92L85 106L57 102L50 99Q46 101 41 101Q0 101 0 50Q0 0 41 0ZM41 12Q20 12 20 50Q20 88 40 88L30 71L53 82Q62 76 62 50Q62 12 41 12Z'],
  R: [80, 'M0 0H40Q70 0 70 28Q70 48 52 54L71 91L80 103L55 99L35 58H27V91L35 100H0L8 91V9ZM27 12V46H37Q51 46 51 29Q51 12 37 12Z'],
  S: [68, 'M62 0V29L49 15Q18 5 18 24C18 42 66 41 66 71Q66 101 32 101Q14 101 2 95V68L18 85Q47 96 47 76C47 55 0 61 0 28Q0 0 31 0Q45 0 55 5Z'],
  T: [76, 'M0 0H76V27L63 13H47V91L56 100H20L29 91V13H13L0 27Z'],
  U: [84, 'M0 0H35L27 9V66Q27 87 43 87Q61 87 61 66V9L53 0H84L76 9V66Q76 101 42 101Q8 101 8 66V9Z'],
  V: [82, 'M0 0H34L27 9L44 72L62 9L55 0H82L75 10L46 100H33L7 10Z'],
  W: [112, 'M0 0H32L26 9L39 71L55 2H65L81 71L94 9L87 0H112L106 9L85 100H71L57 41L43 100H28L7 9Z'],
  X: [80, 'M0 0H34L29 8L43 36L59 8L53 0H80L51 47L79 100H46L51 92L36 61L19 92L24 100H0L29 49Z'],
  Y: [79, 'M0 0H34L28 8L43 41L59 8L53 0H79L50 55V91L59 100H22L31 91V55Z'],
  Z: [72, 'M3 0H71L25 87H57L71 72L68 100H0L45 13H16L3 27Z'],
  ' ': [28], '.': [19, 'M0 91L9 81L18 91L9 101Z'], ':': [19, 'M0 32L9 22L18 32L9 42ZM0 84L9 74L18 84L9 94Z'],
  ',': [19, 'M0 89L10 80L19 89L6 111H1L6 98Z'], '-': [39, 'M0 46H39L33 59H0Z'],
  '+': [65, 'M26 19H39V45H65V58H39V84H26V58H0V45H26Z'], '=': [62, 'M0 32H62V44H0ZM0 60H62V72H0Z'],
};

// Words and currency signs use the same cut keyline and a short lower extrusion.
// Non-Latin currency signs and punctuation are measured in the bundled typeface.
export function inscription(text, height = 96, color = 'gold') {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const font = '700 132px HubrisTitle';
  g.font = font;
  const letters = [...String(text).toUpperCase()].map(ch => {
    const cut = cuts[ch];
    return cut ? [cut[0], cut[1] && new Path2D(cut[1]), null] : [g.measureText(ch).width, null, ch];
  });
  const width = letters.reduce((w, [advance]) => w + advance + 8, 10);
  const k = Math.min(height / 128, 4096 / width);
  c.width = Math.max(1, Math.ceil(width * k)); c.height = Math.ceil(128 * k);
  g.scale(k, k); g.translate(9, 9); g.font = font; g.lineJoin = 'round';
  const ivory = color === 'ivory';
  const paint = (dy, ink, weight) => {
    g.save(); g.translate(0, dy); g.lineWidth = weight || 1;
    g.fillStyle = g.strokeStyle = ink;
    for (const [advance, path, ch] of letters) {
      if (path) { if (weight) g.stroke(path); else g.fill(path, 'evenodd'); }
      else if (ch) { if (weight) g.strokeText(ch, 0, 98); else g.fillText(ch, 0, 98); }
      g.translate(advance + 8, 0);
    }
    g.restore();
  };
  paint(6, '#120906', 13);
  paint(0, '#1c0d06', 12);
  paint(4, '#894320', 6);
  paint(-1, '#fff2bd', 3);
  paint(1, ivory ? '#fff0cf' : '#f8cf75');
  g.save(); g.beginPath(); g.moveTo(-8, 60); g.lineTo(width, 48); g.lineTo(width, 115); g.lineTo(-8, 115); g.clip();
  paint(1, ivory ? '#f1d7a2' : '#e6a445');
  g.restore();
  c.setAttribute('role', 'img'); c.setAttribute('aria-label', text); c.className = 'hb-cut';
  return c;
}

const words = new Map();
export function carvedTexture(PIXI, text, height = 96, color = 'gold', cache = true) {
  const id = [text, height, color].join('|');
  if (cache && words.has(id)) return words.get(id);
  const t = PIXI.Texture.from(inscription(text, height, color), true);
  if (cache) {
    // The caller can still be displaying an older texture after its entry expires.
    if (words.size >= 48) words.delete(words.keys().next().value);
    words.set(id, t);
  }
  return t;
}

// Replace only display titles. The long-form rules, table and accessible descriptions remain selectable.
export function carveTitles(parent, selector, color = 'gold') {
  for (const node of parent.querySelectorAll(selector)) {
    const text = node.textContent.trim();
    if (!text) continue;
    // keep the words as real, visually hidden text: page text, translation, search and Engine's rules review still read the title
    const sr = document.createElement('span'); sr.textContent = text;
    sr.style.cssText = 'position:absolute;width:1px;height:1px;margin:-1px;padding:0;overflow:hidden;clip:rect(0 0 0 0);clip-path:inset(50%);white-space:nowrap;border:0';
    const art = inscription(text, 96, color); art.setAttribute('aria-hidden', 'true'); art.removeAttribute('role'); art.removeAttribute('aria-label');
    node.replaceChildren(art, sr);
  }
}

// Compose the actual game glyphs for amounts in DOM panels, with the same spacing as numberSprite.
export function metalNumber(X, text) {
  const c = document.createElement('canvas'), g = c.getContext('2d');
  const keys = { ',': 'comma', '.': 'dot', '$': 'dollar' };
  const parts = [...text].map(ch => {
    const tex = X.tex['d-' + (keys[ch] || ch)];
    const img = tex?.source.resource || (ch !== ' ' && inscription(ch, 96, 'ivory'));
    const width = img ? 96 * img.width / img.height : 21;
    return { img, width, step: width * (ch === ',' || ch === '.' ? .92 : .86) };
  });
  c.width = Math.ceil(parts.reduce((w, p, i) => w + (i === parts.length - 1 ? p.width : p.step), 0));
  c.height = 96; let x = 0;
  for (const { img, width, step } of parts) { if (img) g.drawImage(img, x, 0, width, 96); x += step; }
  c.setAttribute('role', 'img'); c.setAttribute('aria-label', text); c.className = 'hb-metal';
  return c;
}
