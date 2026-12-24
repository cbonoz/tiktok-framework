// Translation-cut scene: a Google-Translate-style split screen.
//   top    (white)     — the original-language lyric line ("input" panel)
//   bottom (pale grey) — the English translation ("output" panel)
// Rendered headlessly frame-by-frame; no external assets, no network.
// Chart is normally ../chart.mjs; `?chart=/demo/<file>.mjs` (served from the
// translation root) selects an alternative chart — how demos are rendered.
const CHART_PARAM = new URLSearchParams(location.search).get('chart');
const chart = await import(CHART_PARAM || '../chart.mjs');
const {
  SOURCE_LANG, TARGET_LANG, WIDTH, HEIGHT, FPS, DURATION, LINES,
} = chart;

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');

const W = WIDTH;
const H = HEIGHT;
const HEADER_H = 172;
const SPLIT = 796;               // top panel ends / bottom panel starts
const BOTTOM_SAFE = 210;         // keep clear of TikTok's caption UI
const PAD_X = 64;

const BLUE = '#1a73e8';
const INK = '#202124';
const GREY = '#5f6368';
const LINE = '#dadce0';
const OUT_BG = '#f4f6f9';

const FONT = '"Helvetica Neue", Helvetica, Arial, "Hiragino Sans", "Noto Sans", sans-serif';

function wrap(text, font, maxW) {
  ctx.font = font;
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; }
    else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

function drawBlock(text, { top, bottom, size }) {
  const font = `500 ${size}px ${FONT}`;
  const lines = wrap(text, font, W - PAD_X * 2);
  const lh = size * 1.28;
  const blockH = lines.length * lh;
  const midY = (top + bottom) / 2;
  const y0 = midY - blockH / 2 + lh / 2;
  ctx.font = font;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = INK;
  lines.forEach((l, i) => ctx.fillText(l, PAD_X, y0 + i * lh));
}

function activeLine(t) {
  let cur = null;
  for (const l of LINES) if (t >= l.start) cur = l;
  return cur;
}

function renderAt(t) {
  // ---- background ----
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = OUT_BG;
  ctx.fillRect(0, SPLIT, W, H - SPLIT);

  // ---- header bar ----
  ctx.fillStyle = LINE;
  ctx.fillRect(0, HEADER_H - 2, W, 2);
  const hy = HEADER_H / 2 + 2;
  ctx.font = `500 46px ${FONT}`;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = BLUE;
  ctx.textAlign = 'left';
  ctx.fillText(`${SOURCE_LANG} - detected  ▾`, PAD_X, hy);
  ctx.textAlign = 'right';
  ctx.fillText(`${TARGET_LANG}  ▾`, W - PAD_X, hy);
  ctx.fillStyle = GREY;
  ctx.font = `400 54px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('⇄', W / 2, hy);

  // ---- divider between panels ----
  ctx.fillStyle = '#d9dde3';
  ctx.fillRect(0, SPLIT, W, 2);

  // ---- lyric line (fade + slide in when the line changes) ----
  const cur = activeLine(t);
  if (cur) {
    const a = Math.min(1, Math.max(0, (t - cur.start) / 0.22));
    const slide = (1 - a) * 18;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(0, slide);
    drawBlock(cur.text, { top: HEADER_H + 20, bottom: SPLIT - 20, size: 78 });
    drawBlock(cur.translation, { top: SPLIT + 20, bottom: H - BOTTOM_SAFE, size: 78 });
    ctx.restore();
  }

  // ---- subtle progress bar ----
  // (omitted: the reference format has no progress indicator)
}

window.renderAt = (t) => { renderAt(t); };
window.DURATION = DURATION;
window.FPS = FPS;
const q = new URLSearchParams(location.search);
renderAt(q.has('t') ? parseFloat(q.get('t')) : 0);
window.__READY__ = true;
