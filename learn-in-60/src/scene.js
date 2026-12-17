// Deterministic Canvas 2D renderer for "Learn it in 60 seconds".
// window.renderAt(t) draws the complete frame for any time t in [0, 60].
import {
  KEYS, KEY_BY_NAME, TIMELINE, NOTES, FINGER_NAMES, SPAWN_LEAD,
  DURATION, WIDTH as W, HEIGHT as H, STEP_BPM, FULL_BPM,
} from '/chart.mjs';

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');

const CREAM = '#FFF6E9';
const INK = '#0C1020';
const BG = '#080A15';
const MUTED = 'rgba(255,246,233,0.66)';
const FONT_D = '"Avenir Next Condensed", "Avenir Next", "Helvetica Neue", Arial, sans-serif';
const FONT_B = '"Avenir Next", "Helvetica Neue", Arial, sans-serif';
const PALETTE = ['#FF7A6B', '#FFC857', '#6FE7A6', '#5AB8FF', '#C59BFF'];
const TAU = Math.PI * 2;

// ------------------------------------------------------------------ geometry
const KEY_MARGIN = 42;
const KEY_GAP = 12;
const KEY_W = (W - KEY_MARGIN * 2 - KEY_GAP * 4) / 5; // 189.6
const KEY_H = 360;
const KEY_TOP = 1310;
const KEY_X = KEYS.map((_, i) => KEY_MARGIN + i * (KEY_W + KEY_GAP));
const KEY_CX = KEY_X.map((x) => x + KEY_W / 2);
const LANE_TOP = 500;
const SPEED = (KEY_TOP - LANE_TOP) / SPAWN_LEAD;
const TILE_W = 154;

// step colors for eyebrows/pills
const STEP_COLORS = ['#FFC857', '#FF7A6B', '#6FE7A6', '#5AB8FF'];

// ------------------------------------------------------------- tiny helpers
const clamp01 = (x) => Math.max(0, Math.min(1, x));
const lerp = (a, b, p) => a + (b - a) * p;
const easeOutCubic = (x) => 1 - Math.pow(1 - clamp01(x), 3);
const easeInOut = (x) => { x = clamp01(x); return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2; };
const easeOutBack = (x) => {
  x = clamp01(x);
  const c1 = 1.70158, c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
};
const seg = (t, a, b) => clamp01((t - a) / (b - a));
const enter = (t, start, dur = 0.42) => easeOutCubic(seg(t, start, start + dur));
const pad2 = (n) => String(n).padStart(2, '0');
const fmtTime = (t) => `${Math.floor(t / 60)}:${pad2(Math.floor(t % 60))}`;

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [n >> 16 & 255, n >> 8 & 255, n & 255];
}
function rgba(hex, a) {
  const [r, g, b] = hexToRgb(hex);
  return `rgba(${r},${g},${b},${a})`;
}
// deterministic pseudo-random from an integer seed
function rnd(seed) {
  let x = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function rr(x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function font(size, weight = 700, family = 'B') {
  ctx.font = `${weight} ${size}px ${family === 'D' ? FONT_D : FONT_B}`;
}

// Simple single-line text. x/y are relative to the chosen textAlign/baseline.
function label(str, x, y, o = {}) {
  const {
    size = 30, weight = 700, family = 'B', color = CREAM, align = 'left',
    baseline = 'alphabetic', alpha = 1, ls = 0,
  } = o;
  if (alpha <= 0.001) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  font(size, weight, family);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  if (ls) ctx.letterSpacing = `${ls}px`;
  ctx.fillText(str, x, y);
  ctx.restore();
}

function gradientLabel(str, x, y, gradient, o = {}) {
  const { size = 100, weight = 800, family = 'D', align = 'center', alpha = 1, ls = 0 } = o;
  if (alpha <= 0.001) return;
  ctx.save();
  ctx.globalAlpha *= alpha;
  font(size, weight, family);
  const w = ctx.measureText(str).width + ls * Math.max(0, str.length - 1);
  const g = ctx.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  g.addColorStop(0, gradient[0]);
  for (let i = 1; i < gradient.length; i++) g.addColorStop(i / (gradient.length - 1), gradient[i]);
  ctx.fillStyle = g;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  if (ls) ctx.letterSpacing = `${ls}px`;
  ctx.fillText(str, x, y);
  ctx.restore();
}

// Rounded pill with centered text. `x` is the pill's left edge unless
// o.center is true, in which case x is its center.
function pill(str, x, y, o = {}) {
  const {
    size = 24, weight = 700, family = 'B', color = CREAM, bg = 'rgba(255,246,233,0.07)',
    stroke = 'rgba(255,246,233,0.14)', h = 46, padX = 20, ls = 2.4, center = false,
    alpha = 1, baseline = 'middle',
  } = o;
  ctx.save();
  font(size, weight, family);
  if (ls) ctx.letterSpacing = `${ls}px`;
  const tw = ctx.measureText(str).width + ls * Math.max(0, str.length - 1);
  const w = tw + padX * 2;
  const left = center ? x - w / 2 : x;
  ctx.globalAlpha *= alpha;
  rr(left, y, w, h, h / 2);
  if (bg) { ctx.fillStyle = bg; ctx.fill(); }
  if (stroke) { ctx.strokeStyle = stroke; ctx.lineWidth = 1.5; ctx.stroke(); }
  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = baseline;
  ctx.fillText(str, left + w / 2, baseline === 'middle' ? y + h / 2 + 1 : y + h / 2);
  ctx.restore();
  return w;
}

function wrapLines(str, maxW, maxLines = 2) {
  const words = str.split(' ');
  const lines = [];
  let cur = '';
  for (const word of words) {
    const test = cur ? `${cur} ${word}` : word;
    if (ctx.measureText(test).width <= maxW || !cur) cur = test;
    else { lines.push(cur); cur = word; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].replace(/\s*\S*$/, '') + '…';
    return kept;
  }
  return lines;
}

// --------------------------------------------------------------- chart views
const previewNotes = NOTES.filter((n) => n.kind === 'preview');
const setupEvents = NOTES.filter((n) => n.kind === 'setup');
const stepNotes = TIMELINE.steps.map((s) => NOTES.filter((n) => n.kind === 'lesson' && n.step === s.number));
const fullNotes = NOTES.filter((n) => n.kind === 'full').sort((a, b) => a.t - b.t);
const notesByKey = KEYS.map((_, ki) => NOTES.filter((n) => n.finger === ki + 1).sort((a, b) => a.t - b.t));

const chunkStarts = (() => {
  const starts = [];
  for (const n of fullNotes) if (starts[n.chunk] === undefined) starts[n.chunk] = n.t;
  return starts;
})();

function fullChunkAt(t) {
  let active = -1;
  for (let i = 0; i < chunkStarts.length; i++) if (t >= chunkStarts[i]) active = i;
  return active;
}

function getMode(t) {
  const TL = TIMELINE;
  if (t >= TL.outro.start) return { mode: 'outro' };
  if (t >= TL.full.start) return { mode: 'full' };
  if (t >= TL.steps[3].pauseEnd) return { mode: 'prefull' };
  const idx = TL.steps.findIndex((s) => t >= s.start && t < s.pauseEnd);
  if (idx >= 0) {
    const step = TL.steps[idx];
    return {
      mode: 'lesson', stepIdx: idx, step, inPause: t >= step.playEnd,
      tilesNext: idx < TL.steps.length - 1 ? stepNotes[idx + 1] : fullNotes,
    };
  }
  if (t >= TL.setup.start) return { mode: 'setup', tilesNext: stepNotes[0] };
  return { mode: 'intro' };
}

// ---------------------------------------------------------------- background
const STARS = Array.from({ length: 46 }, (_, i) => ({
  x: rnd(i * 3 + 1) * W,
  y: 150 + rnd(i * 3 + 2) * (H - 300),
  r: 1 + rnd(i * 3 + 3) * 1.8,
  p: rnd(i * 5 + 9) * TAU,
  s: 0.4 + rnd(i * 7 + 2) * 0.9,
}));

function orb(x, y, r, color, a) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(color, a));
  g.addColorStop(0.55, rgba(color, a * 0.45));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function drawBackground(t) {
  ctx.fillStyle = BG;
  ctx.fillRect(0, 0, W, H);
  orb(150 + Math.sin(t * 0.13) * 80, 280 + Math.cos(t * 0.11) * 70, 520, '#FF7A6B', 0.15);
  orb(940 + Math.cos(t * 0.09) * 90, 840 + Math.sin(t * 0.10) * 110, 620, '#5AB8FF', 0.11);
  orb(110 + Math.sin(t * 0.07 + 1.2) * 70, 1600 + Math.cos(t * 0.12) * 80, 620, '#C59BFF', 0.12);
  orb(960 + Math.cos(t * 0.08) * 80, 1760 + Math.sin(t * 0.13) * 60, 500, '#6FE7A6', 0.065);

  for (const s of STARS) {
    const a = 0.07 + 0.10 * (0.5 + 0.5 * Math.sin(t * s.s + s.p));
    ctx.fillStyle = `rgba(255,246,233,${a})`;
    ctx.beginPath();
    ctx.arc(s.x, s.y, s.r, 0, TAU);
    ctx.fill();
  }
  // gentle bottom fade keeps the footer legible over the orbs
  const bot = ctx.createLinearGradient(0, 1680, 0, H);
  bot.addColorStop(0, 'rgba(8,10,21,0)');
  bot.addColorStop(1, 'rgba(8,10,21,0.6)');
  ctx.fillStyle = bot;
  ctx.fillRect(0, 1680, W, H - 1680);
}

// ------------------------------------------------------------- brand header
function drawBrand(t) {
  // left pill: equalizer + label
  const px = 56, py = 62, ph = 50, pw = 348;
  rr(px, py, pw, ph, ph / 2);
  ctx.fillStyle = 'rgba(255,246,233,0.065)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,246,233,0.14)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  const bars = [16, 27, 21, 31, 18];
  bars.forEach((h, i) => {
    const col = PALETTE[i % PALETTE.length];
    const bx = px + 30 + i * 11;
    rr(bx, py + ph / 2 - h / 2, 5, h, 2.5);
    ctx.fillStyle = col;
    ctx.fill();
  });
  label('LEARN IT IN 60', px + 96, py + ph / 2 + 1, {
    size: 25, weight: 800, family: 'D', color: CREAM, baseline: 'middle', ls: 2.6,
  });

  // timer on the right
  label(fmtTime(Math.min(DURATION, Math.max(0, t))), 1024, py + ph / 2 + 1, {
    size: 31, weight: 800, family: 'D', color: CREAM, align: 'right', baseline: 'middle', ls: 1.2,
  });
  // progress track
  const barX = 56, barY = 134, barW = W - 112, barH = 6;
  rr(barX, barY, barW, barH, 3);
  ctx.fillStyle = 'rgba(255,246,233,0.13)';
  ctx.fill();
  const p = clamp01(t / DURATION);
  if (p > 0.002) {
    const g = ctx.createLinearGradient(barX, 0, barX + barW, 0);
    g.addColorStop(0, '#FF7A6B');
    g.addColorStop(0.28, '#FFC857');
    g.addColorStop(0.52, '#6FE7A6');
    g.addColorStop(0.76, '#5AB8FF');
    g.addColorStop(1, '#C59BFF');
    rr(barX, barY, Math.max(barH, barW * p), barH, 3);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.beginPath();
    ctx.arc(barX + barW * p, barY + barH / 2, 7, 0, TAU);
    ctx.fillStyle = CREAM;
    ctx.shadowColor = 'rgba(0,0,0,0.5)';
    ctx.shadowBlur = 8;
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

// ----------------------------------------------------------------- the lane
function drawLaneGuides(t, mode) {
  for (let i = 0; i < 5; i++) {
    const col = KEYS[i].color;
    const x = KEY_X[i];
    rr(x, LANE_TOP, KEY_W, KEY_TOP - LANE_TOP - 12, 28);
    const g = ctx.createLinearGradient(0, LANE_TOP, 0, KEY_TOP);
    g.addColorStop(0, 'rgba(255,246,233,0.018)');
    g.addColorStop(0.55, 'rgba(255,246,233,0.035)');
    g.addColorStop(1, rgba(col, 0.07));
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,246,233,0.055)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  // raised keys sit on a soft shelf shadow
  const sh = ctx.createLinearGradient(0, KEY_TOP - 28, 0, KEY_TOP + 10);
  sh.addColorStop(0, 'rgba(0,0,0,0)');
  sh.addColorStop(1, 'rgba(0,0,0,0.35)');
  ctx.fillStyle = sh;
  ctx.fillRect(0, KEY_TOP - 28, W, 38);
}

function tileHeight(n) {
  return 78 + Math.min(n.dur, 1.4) * 14;
}

function drawTile(n, t, alpha = 1) {
  const spawn = n.t - SPAWN_LEAD;
  if (t < spawn || t >= n.t) return;
  const yb = KEY_TOP - (n.t - t) * SPEED;
  if (yb <= LANE_TOP) return;
  const h = tileHeight(n);
  if (yb - h >= KEY_TOP) return;
  const k = KEY_BY_NAME[n.name];
  const ki = n.finger - 1;
  const x = KEY_X[ki] + (KEY_W - TILE_W) / 2;
  const y = yb - h;
  const fade = clamp01((yb - LANE_TOP) / 78);
  const a = alpha * fade;
  if (a <= 0.002) return;

  ctx.save();
  ctx.globalAlpha *= a;
  // soft glow behind the tile
  ctx.shadowColor = rgba(k.color, 0.55);
  ctx.shadowBlur = 28;
  rr(x, y, TILE_W, h, 24);
  const g = ctx.createLinearGradient(x, y, x + TILE_W, y + h);
  g.addColorStop(0, k.color2);
  g.addColorStop(1, k.color);
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.34)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // top sheen
  rr(x + 10, y + 8, TILE_W - 20, Math.max(6, h * 0.18), 8);
  ctx.fillStyle = 'rgba(255,255,255,0.20)';
  ctx.fill();

  // note letter + finger badge
  label(n.name, x + 56, y + h / 2 + 2, {
    size: 56, weight: 800, family: 'D', color: INK, align: 'center', baseline: 'middle',
  });
  const bx = x + 118, by = y + h / 2;
  ctx.beginPath();
  ctx.arc(bx, by, 22, 0, TAU);
  ctx.fillStyle = INK;
  ctx.fill();
  label(String(n.finger), bx, by + 1, {
    size: 27, weight: 800, family: 'D', color: CREAM, align: 'center', baseline: 'middle',
  });
  ctx.restore();
}

function drawTiles(notes, t, alpha = 1) {
  if (!notes) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, LANE_TOP, W, KEY_TOP - LANE_TOP + 2);
  ctx.clip();
  for (const n of notes) {
    if (n.kind === 'setup') continue;
    if (t < n.t - SPAWN_LEAD || t >= n.t) continue;
    drawTile(n, t, alpha);
  }
  ctx.restore();
}

// ---------------------------------------------------------------- keyboard
function drawKey(i, t, active, press, badgePulse) {
  const k = KEYS[i];
  const x = KEY_X[i];
  const w = KEY_W;
  const y = KEY_TOP + press * 6;
  const h = KEY_H - press * 6;
  const cx = KEY_CX[i];
  const col = k.color;

  // outer glow
  if (active) {
    ctx.save();
    ctx.globalAlpha = 0.55;
    ctx.shadowColor = col;
    ctx.shadowBlur = 64;
    rr(x - 3, y, w + 6, h, 32);
    ctx.fillStyle = rgba(col, 0.35);
    ctx.fill();
    ctx.restore();
  }

  ctx.save();
  // key body
  ctx.shadowColor = active ? rgba(col, 0.55) : 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = active ? 38 : 30;
  ctx.shadowOffsetY = active ? 0 : 16;
  rr(x, y, w, h, 30);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  if (active) {
    g.addColorStop(0, k.color2);
    g.addColorStop(0.42, col);
    g.addColorStop(1, col);
  } else {
    g.addColorStop(0, '#FFF9EF');
    g.addColorStop(0.6, '#F8EFE1');
    g.addColorStop(1, '#E8DBC9');
  }
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = active ? 'rgba(255,255,255,0.72)' : 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // bevel/highlight at the top of the key
  rr(x + 14, y + 10, w - 28, 7, 4);
  ctx.fillStyle = active ? 'rgba(255,255,255,0.42)' : 'rgba(255,255,255,0.75)';
  ctx.fill();
  // subtle bottom lip
  rr(x + 16, y + h - 20, w - 32, 6, 3);
  ctx.fillStyle = 'rgba(12,16,32,0.10)';
  ctx.fill();

  // content scales slightly on key press
  const contentScale = 1 + 0.035 * press + 0.03 * badgePulse;
  ctx.save();
  ctx.translate(cx, y + 160);
  ctx.scale(contentScale, contentScale);
  ctx.translate(-cx, -(y + 160));

  // finger badge
  const br = 30 * (1 + 0.14 * badgePulse);
  ctx.beginPath();
  ctx.arc(cx, y + 60, br, 0, TAU);
  ctx.fillStyle = active ? INK : col;
  ctx.fill();
  if (!active) {
    ctx.strokeStyle = 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  label(String(k.finger), cx, y + 61, {
    size: 39, weight: 800, family: 'D', color: active ? CREAM : INK, align: 'center', baseline: 'middle',
  });

  label(k.fingerName.toUpperCase(), cx, y + 112, {
    size: 17, weight: 700, family: 'B', color: rgba(INK, 0.62), align: 'center', baseline: 'middle', ls: 2.4,
  });
  label(k.name, cx, y + 212, {
    size: 112, weight: 800, family: 'D', color: INK, align: 'center', baseline: 'middle',
  });
  label(k.name === 'C' ? 'MIDDLE C · C4' : `${k.name}4`, cx, y + 316, {
    size: 16, weight: 700, family: 'B', color: rgba(INK, 0.48), align: 'center', baseline: 'middle', ls: 2,
  });
  ctx.restore();
  ctx.restore();
}

function drawKeyboard(t, dim = 0) {
  if (dim >= 0.999) return;
  ctx.save();
  ctx.globalAlpha = 1 - dim;

  // determine active notes (one per key at most) and setup badge pops
  const actives = new Array(5).fill(null);
  const press = new Array(5).fill(0);
  const badgePulse = new Array(5).fill(0);
  for (let i = 0; i < 5; i++) {
    for (const n of notesByKey[i]) {
      if (t >= n.t && t < n.t + n.dur) actives[i] = n;
      if (t >= n.t && t < n.t + 0.55) {
        const age = t - n.t;
        badgePulse[i] = Math.max(badgePulse[i], Math.exp(-age * 9));
      }
    }
    if (actives[i]) {
      const n = actives[i];
      const aIn = easeOutCubic(clamp01((t - n.t) / 0.07));
      const aOut = 1 - 0.35 * easeOutCubic(clamp01((t - (n.t + n.dur - 0.08)) / 0.08));
      press[i] = Math.max(0, aIn * aOut);
    }
  }
  for (let i = 0; i < 5; i++) drawKey(i, t, !!actives[i], press[i], badgePulse[i]);

  // hit rings + particles
  for (let i = 0; i < 5; i++) {
    const col = KEYS[i].color;
    for (const n of notesByKey[i]) {
      const age = t - n.t;
      if (age < 0 || age > 0.62) continue;
      const a = 1 - age / 0.62;
      const cx = KEY_CX[i];
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      // expanding ring at the key top
      ctx.globalAlpha = a * 0.72;
      ctx.strokeStyle = col;
      ctx.lineWidth = 5 * a + 1.5;
      ctx.beginPath();
      ctx.ellipse(cx, KEY_TOP + 5, 44 + age * 250, 15 + age * 52, 0, 0, TAU);
      ctx.stroke();
      // sparks that leap up into the lane
      for (let j = 0; j < 8; j++) {
        const s = n.id * 97 + j * 31;
        const r1 = rnd(s), r2 = rnd(s + 7), r3 = rnd(s + 13);
        const angle = -Math.PI / 2 + (r1 - 0.5) * 2.5;
        const dist = age * (150 + r2 * 150);
        const px = cx + Math.cos(angle) * dist;
        const py = KEY_TOP - 8 + Math.sin(angle) * dist + 230 * age * age;
        const size = (3 + r3 * 4) * (0.45 + 0.55 * a);
        ctx.globalAlpha = a * 0.9;
        ctx.fillStyle = r1 > 0.5 ? col : CREAM;
        ctx.beginPath();
        ctx.arc(px, py, Math.max(0.5, size), 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    }
  }
  ctx.restore();
}

// ----------------------------------------------------------- notation strip
function drawStrip(step, t, inPause) {
  const ns = stepNotes[step.number - 1];
  const n = ns.length;
  const cw = 94, gap = 10, barExtra = 24, ch = 88, cy = 382;
  const total = n * cw + (n - 1) * gap + barExtra;
  const x0 = (W - total) / 2;
  const a = enter(t, step.start, 0.38);
  const slide = (1 - a) * 16;

  let activeIdx = -1;
  ns.forEach((nt, i) => { if (t >= nt.t && t < nt.t + nt.dur) activeIdx = i; });

  // bar divider sits in the extra gap between notes 4 and 5
  const barLineX = x0 + 4 * cw + 3 * gap + gap + barExtra / 2;
  ctx.save();
  ctx.globalAlpha = a * 0.9;
  ctx.strokeStyle = 'rgba(255,246,233,0.28)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(barLineX, cy + 18 + slide);
  ctx.lineTo(barLineX, cy + ch - 18 + slide);
  ctx.stroke();

  let x = x0;
  for (let i = 0; i < n; i++) {
    if (i === 4) x += barExtra;
    const nt = ns[i];
    const k = KEY_BY_NAME[nt.name];
    const isActive = !inPause && i === activeIdx;
    const isDone = !inPause && nt.t + nt.dur <= t;
    const scale = isActive ? 1.075 : 1;
    const alpha = inPause ? 1 : isActive ? 1 : isDone ? 0.5 : 0.86;

    ctx.save();
    ctx.globalAlpha = a * alpha;
    const cx = x + cw / 2;
    const midY = cy + ch / 2 + slide;
    ctx.translate(cx, midY);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -midY);

    if (isActive) {
      ctx.shadowColor = rgba(k.color, 0.75);
      ctx.shadowBlur = 26;
    }
    rr(x, cy + slide, cw, ch, 24);
    ctx.fillStyle = isActive ? k.color : rgba(k.color, inPause ? 0.25 : 0.12);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.strokeStyle = isActive ? rgba(CREAM, 0.85) : rgba(k.color, inPause ? 0.8 : 0.52);
    ctx.lineWidth = isActive ? 2.5 : 1.8;
    ctx.stroke();

    label(nt.name, x + 38, midY + 2, {
      size: 52, weight: 800, family: 'D', color: isActive ? INK : CREAM, align: 'center', baseline: 'middle',
    });
    // finger badge
    const bx = x + cw - 23, by = cy + ch - 23 + slide;
    ctx.beginPath();
    ctx.arc(bx, by, 17, 0, TAU);
    ctx.fillStyle = isActive ? INK : k.color;
    ctx.fill();
    label(String(nt.finger), bx, by + 1, {
      size: 23, weight: 800, family: 'D', color: isActive ? CREAM : INK, align: 'center', baseline: 'middle',
    });
    ctx.restore();
    x += cw + gap;
  }
  ctx.restore();
}

// -------------------------------------------------------------- full pills
const SHORT_TITLES = ['Up to G', 'First ending', 'Again, smoother', 'Home to C'];

function drawFullPills(t) {
  const x0 = 56, gap = 8, w = (W - x0 * 2 - gap * 3) / 4;
  const y = 356, h = 46;
  let active = t >= TIMELINE.full.start ? fullChunkAt(t) : -1;
  for (let i = 0; i < 4; i++) {
    const x = x0 + i * (w + gap);
    const done = active > i;
    const isActive = i === active;
    const a = enter(t, TIMELINE.steps[3].pauseEnd + i * 0.04, 0.35);
    ctx.save();
    ctx.globalAlpha = a;
    rr(x, y, w, h, h / 2);
    if (isActive) {
      ctx.fillStyle = STEP_COLORS[i];
      ctx.shadowColor = rgba(STEP_COLORS[i], 0.6);
      ctx.shadowBlur = 20;
      ctx.fill();
      ctx.shadowBlur = 0;
    } else {
      ctx.fillStyle = done ? 'rgba(255,246,233,0.10)' : 'rgba(255,246,233,0.045)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,246,233,0.13)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    const txt = done ? `✓  ${SHORT_TITLES[i]}` : `${i + 1}  ${SHORT_TITLES[i]}`;
    label(txt, x + w / 2, y + h / 2 + 1, {
      size: 23, weight: 800, family: 'D',
      color: isActive ? INK : done ? 'rgba(255,246,233,0.62)' : 'rgba(255,246,233,0.48)',
      align: 'center', baseline: 'middle', ls: 0.6,
    });
    ctx.restore();
  }
}

// ------------------------------------------------------------- phase headers
function drawIntroHeader(t) {
  const a = enter(t, -0.8, 0.5); // fully present on the very first frame
  const slide = (1 - a) * 10;
  ctx.save();
  ctx.globalAlpha = a;
  label('BEETHOVEN  ·  ODE TO JOY', 56, 204 + slide, {
    size: 27, weight: 700, color: '#FFC857', ls: 4,
  });
  label('Learn it in', 54, 308 + slide, {
    size: 102, weight: 800, family: 'D', color: CREAM,
  });
  gradientLabel('60 seconds.', 54, 412 + slide, PALETTE, {
    size: 112, weight: 800, family: 'D', align: 'left',
  });
  label('5 keys. 1 hand. No sheet music.', 58, 462 + slide, {
    size: 31, weight: 600, color: MUTED,
  });
  ctx.restore();
}

function drawSetupHeader(t) {
  const a = enter(t, TIMELINE.setup.start, 0.42);
  const slide = (1 - a) * 22;
  ctx.save();
  ctx.globalAlpha = a;
  label('FIRST, YOUR HAND', 56, 200 + slide, {
    size: 27, weight: 700, color: '#FFC857', ls: 4,
  });
  label('5 keys. 5 fingers.', 54, 300 + slide, {
    size: 94, weight: 800, family: 'D', color: CREAM,
  });
  label('Right hand — thumb on C. One finger per key.', 58, 354 + slide, {
    size: 31, weight: 600, color: MUTED,
  });
  ctx.restore();
}

function drawStepHeader(t, phase) {
  const step = phase.step;
  const i = phase.stepIdx;
  const color = STEP_COLORS[i];
  const a = enter(t, step.start, 0.42);
  const slide = (1 - a) * 22;
  const hintA = enter(t, step.start + 0.06, 0.4);
  ctx.save();
  ctx.globalAlpha = a;
  // colored dot + eyebrow
  ctx.beginPath();
  ctx.arc(66, 185 + slide, 8, 0, TAU);
  ctx.fillStyle = color;
  ctx.fill();
  label(`STEP ${step.number} OF 4`, 86, 194 + slide, {
    size: 27, weight: 700, color, ls: 4,
  });
  label(step.title, 54, 280 + slide, {
    size: 82, weight: 800, family: 'D', color: CREAM,
  });
  ctx.restore();

  ctx.save();
  ctx.globalAlpha = hintA;
  font(29, 600, 'B');
  const lines = wrapLines(step.hint, W - 112, 2);
  lines.forEach((ln, li) => {
    label(ln, 58, 324 + li * 32 + (1 - hintA) * 10, { size: 29, weight: 600, color: MUTED });
  });
  ctx.restore();

  drawStrip(step, t, phase.inPause);
}

function drawFullHeader(t) {
  const start = TIMELINE.steps[3].pauseEnd; // appears during the 0.55s hand-off
  const a = enter(t, start, 0.42);
  const slide = (1 - a) * 22;
  ctx.save();
  ctx.globalAlpha = a;
  ctx.beginPath();
  ctx.arc(66, 185 + slide, 8, 0, TAU);
  ctx.fillStyle = '#FFC857';
  ctx.fill();
  label('THE FULL TUNE', 86, 194 + slide, {
    size: 27, weight: 700, color: '#FFC857', ls: 4,
  });
  label('All together now', 54, 282 + slide, {
    size: 90, weight: 800, family: 'D', color: CREAM,
  });
  label('Both halves, back to back. Keep the beat — I’ll click it for you.', 58, 334 + slide, {
    size: 29, weight: 600, color: MUTED,
  });
  ctx.restore();
  drawFullPills(t);
}

// ------------------------------------------------------------- pause overlay
function drawPauseOverlay(t, step) {
  const pStart = step.playEnd, pEnd = step.pauseEnd;
  const dur = pEnd - pStart;
  const aIn = easeOutCubic(seg(t, pStart, pStart + 0.26));
  const aOut = 1 - easeOutCubic(seg(t, pEnd - 0.2, pEnd));
  const a = aIn * aOut;
  if (a <= 0.002) return;

  // dim the fall lane (not the notation strip or the keys)
  ctx.save();
  ctx.globalAlpha = a;
  const dim = ctx.createLinearGradient(0, LANE_TOP, 0, KEY_TOP);
  dim.addColorStop(0, 'rgba(7,9,19,0.72)');
  dim.addColorStop(1, 'rgba(7,9,19,0.44)');
  ctx.fillStyle = dim;
  ctx.fillRect(0, LANE_TOP, W, KEY_TOP - LANE_TOP);
  ctx.restore();

  const p = clamp01((t - pStart) / dur);
  const remaining = Math.max(0, pEnd - t);
  const count = Math.max(1, Math.ceil(remaining / (dur / 3)));
  const countFrac = 1 - ((remaining / (dur / 3)) % 1 || 0); // tiny visual pulse helper
  const pulse = 1 + 0.035 * Math.sin(Math.min(1, ((remaining % (dur / 3)) / (dur / 3))) * Math.PI);

  ctx.save();
  ctx.globalAlpha = a;
  ctx.translate(0, (1 - aIn) * 26 - (1 - aOut) * 8);

  const x = 76, y = 560, w = W - 152, h = 558;
  // card body
  ctx.shadowColor = 'rgba(0,0,0,0.55)';
  ctx.shadowBlur = 50;
  ctx.shadowOffsetY = 24;
  rr(x, y, w, h, 44);
  const bgGrad = ctx.createLinearGradient(0, y, 0, y + h);
  bgGrad.addColorStop(0, '#151C36');
  bgGrad.addColorStop(1, '#0D1226');
  ctx.fillStyle = bgGrad;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = 'rgba(255,246,233,0.16)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // accent strip at the top of the card
  const stripe = ctx.createLinearGradient(x + 260, 0, x + w - 260, 0);
  stripe.addColorStop(0, '#FF7A6B');
  stripe.addColorStop(0.5, '#FFC857');
  stripe.addColorStop(1, '#6FE7A6');
  rr(x + 280, y, w - 560, 6, 3);
  ctx.fillStyle = stripe;
  ctx.fill();

  // header pill
  pill('YOUR TURN', W / 2, y + 42, {
    size: 24, weight: 800, family: 'D', color: INK, bg: '#FFC857', stroke: null,
    h: 48, padX: 24, ls: 3.2, center: true,
  });
  label('Pause & try', W / 2, y + 178, {
    size: 96, weight: 800, family: 'D', color: CREAM, align: 'center', baseline: 'alphabetic',
  });
  label('Play those 2 bars. Then unpause.', W / 2, y + 226, {
    size: 31, weight: 600, color: MUTED, align: 'center',
  });

  // countdown ring
  const cx = W / 2, cy = y + 344, r = 56;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineWidth = 10;
  ctx.strokeStyle = 'rgba(255,246,233,0.12)';
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.stroke();
  ctx.strokeStyle = '#6FE7A6';
  ctx.shadowColor = 'rgba(111,231,166,0.6)';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + TAU * Math.max(0.02, 1 - p));
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(cx, cy + 2);
  ctx.scale(pulse, pulse);
  label(String(count), 0, 0, {
    size: 66, weight: 800, family: 'D', color: CREAM, align: 'center', baseline: 'middle',
  });
  ctx.restore();

  // little finger-number legend along the bottom of the card
  label(`${step.number < 4 ? `NEXT: STEP ${step.number + 1}` : 'NEXT: THE FULL TUNE'}  →`, W / 2, y + 476, {
    size: 24, weight: 700, color: 'rgba(255,246,233,0.58)', align: 'center', baseline: 'middle', ls: 2.6,
  });
  ctx.restore();
}

// ---------------------------------------------------------------- the outro
function drawCheatChip(x, y, name, finger) {
  const k = KEY_BY_NAME[name];
  const w = 68, h = 48;
  rr(x, y, w, h, 13);
  ctx.fillStyle = rgba(k.color, 0.42);
  ctx.fill();
  ctx.strokeStyle = rgba(k.color, 0.9);
  ctx.lineWidth = 1.5;
  ctx.stroke();
  label(name, x + 25, y + h / 2 + 1, {
    size: 31, weight: 800, family: 'D', color: INK, align: 'center', baseline: 'middle',
  });
  // finger badge
  ctx.beginPath();
  ctx.arc(x + 52, y + h / 2, 12.5, 0, TAU);
  ctx.fillStyle = k.color;
  ctx.fill();
  label(String(finger), x + 52, y + h / 2 + 1, {
    size: 18, weight: 800, family: 'D', color: INK, align: 'center', baseline: 'middle',
  });
}

function drawCheatCell(x, y, w, h, step, idx) {
  rr(x, y, w, h, 24);
  ctx.fillStyle = 'rgba(12,16,32,0.055)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(12,16,32,0.075)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.beginPath();
  ctx.arc(x + 27, y + 31, 5, 0, TAU);
  ctx.fillStyle = STEP_COLORS[idx];
  ctx.fill();
  label(`STEP ${idx + 1}  ·  ${SHORT_TITLES[idx]}`, x + 40, y + 37, {
    size: 22, weight: 700, color: 'rgba(12,16,32,0.70)',
  });

  const first = step.notes.slice(0, 4);
  const second = step.notes.slice(4);
  const chipW = 68, gap = 8, lx = x + 20;
  first.forEach((n, i) => drawCheatChip(lx + i * (chipW + gap), y + 56, n.name, n.finger));
  second.forEach((n, i) => drawCheatChip(lx + i * (chipW + gap), y + 112, n.name, n.finger));
}

function drawOutro(t) {
  const o = TIMELINE.outro.start;
  const el = Math.max(0, t - o);

  // confetti drifting behind the card
  const cols = [...PALETTE, CREAM];
  for (let i = 0; i < 58; i++) {
    const r1 = rnd(i * 7 + 1), r2 = rnd(i * 7 + 2), r3 = rnd(i * 7 + 3), r4 = rnd(i * 7 + 4), r5 = rnd(i * 7 + 5);
    const col = cols[i % cols.length];
    const w = 9 + r2 * 11, h = 16 + r1 * 18;
    const speed = 75 + r3 * 140;
    const x = r4 * (W + 120) - 60 + Math.sin(el * (0.5 + r2) + r5 * 6) * 48;
    const y = ((r5 * (H + 280) + el * speed) % (H + 280)) - 140;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(r5 * TAU + el * (0.9 + r1 * 1.3) * (i % 2 ? 1 : -1));
    ctx.globalAlpha = 0.45 + 0.28 * r3;
    rr(-w / 2, -h / 2, w, h, 3.5);
    ctx.fillStyle = col;
    ctx.fill();
    ctx.restore();
  }

  const headIn = easeOutCubic(seg(t, o, o + 0.36));
  const slide = (1 - headIn) * 18;

  label('60 SECONDS LATER', W / 2, 208 + slide, {
    size: 25, weight: 700, color: '#FFC857', align: 'center', ls: 4.2,
  });
  label('You just played', W / 2, 306 + slide, {
    size: 74, weight: 800, family: 'D', color: CREAM, align: 'center',
  });
  gradientLabel('Ode to Joy.', W / 2, 420 + slide, PALETTE, {
    size: 112, weight: 800, family: 'D', align: 'center',
  });
  pill('5 KEYS  ·  1 HAND  ·  NO SHEET MUSIC', W / 2, 450, {
    size: 23, weight: 800, family: 'D', color: CREAM, h: 50, padX: 26, ls: 2.6, center: true,
  });

  // CTA card slides up shortly after the headline lands.
  const cardIn = easeOutCubic(seg(t, o + 0.22, o + 0.72));
  if (cardIn <= 0.002) return;
  ctx.save();
  ctx.globalAlpha = cardIn;
  ctx.translate(0, (1 - cardIn) * 46);

  const x = 64, y = 602, w = W - 128, h = 900;
  ctx.shadowColor = 'rgba(0,0,0,0.5)';
  ctx.shadowBlur = 60;
  ctx.shadowOffsetY = 28;
  rr(x, y, w, h, 46);
  const g = ctx.createLinearGradient(0, y, 0, y + h);
  g.addColorStop(0, '#FFF7EB');
  g.addColorStop(1, '#F2E6D5');
  ctx.fillStyle = g;
  ctx.fill();
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.strokeStyle = 'rgba(255,255,255,0.65)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // small "your turn" tag
  pill('YOUR TURN', x + 52, y + 42, {
    size: 22, weight: 800, family: 'D', color: INK, bg: '#FFC857', stroke: null,
    h: 44, padX: 20, ls: 2.8,
  });
  label('Now duet it.', x + 50, y + 174, {
    size: 96, weight: 800, family: 'D', color: INK,
  });
  label('Film your right hand playing these 5 keys.', x + 54, y + 228, {
    size: 31, weight: 600, color: 'rgba(12,16,32,0.72)',
  });
  label('Then duet this video with your try.', x + 54, y + 268, {
    size: 31, weight: 600, color: 'rgba(12,16,32,0.72)',
  });

  // fake CTA button (the caption / platform UI is where the real action is)
  const btnX = x + 52, btnY = y + 296, btnW = w - 104, btnH = 86;
  rr(btnX, btnY, btnW, btnH, btnH / 2);
  ctx.fillStyle = INK;
  ctx.fill();
  const btnTxt = 'DUET YOUR ATTEMPT';
  ctx.save();
  font(31, 800, 'D');
  ctx.letterSpacing = '3px';
  const btW = ctx.measureText(btnTxt).width;
  ctx.restore();
  const contentW = 38 + 16 + btW;
  const contentX = btnX + (btnW - contentW) / 2;
  // little duet glyph: two overlapping rounded squares
  rr(contentX, btnY + btnH / 2 - 15, 22, 22, 6);
  ctx.fillStyle = '#FFC857';
  ctx.fill();
  rr(contentX + 16, btnY + btnH / 2 - 7, 22, 22, 6);
  ctx.fillStyle = '#FF7A6B';
  ctx.fill();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3;
  ctx.stroke();
  label(btnTxt, contentX + 54, btnY + btnH / 2 + 1, {
    size: 31, weight: 800, family: 'D', color: CREAM, baseline: 'middle', ls: 3,
  });

  // cheat-sheet divider
  const divText = 'SAVE THIS CHEAT SHEET  ·  #LEARNITIN60';
  font(22, 700, 'B');
  ctx.letterSpacing = '2px';
  const divW = ctx.measureText(divText).width + 2 * divText.length;
  ctx.letterSpacing = '0px';
  const dy = y + 426;
  ctx.strokeStyle = 'rgba(12,16,32,0.16)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(x + 52, dy);
  ctx.lineTo(W / 2 - divW / 2 - 16, dy);
  ctx.moveTo(W / 2 + divW / 2 + 16, dy);
  ctx.lineTo(x + w - 52, dy);
  ctx.stroke();
  label(divText, W / 2, dy + 1, {
    size: 22, weight: 700, color: 'rgba(12,16,32,0.62)', align: 'center', baseline: 'middle', ls: 2,
  });

  // 2 × 2 cheat-sheet cells
  const gridX = x + 48, gridY = y + 458;
  const cellW = (w - 96 - 16) / 2, cellH = 174, gap = 16;
  TIMELINE.steps.forEach((step, i) => {
    const cx = gridX + (i % 2) * (cellW + gap);
    const cy = gridY + Math.floor(i / 2) * (cellH + gap);
    drawCheatCell(cx, cy, cellW, cellH, step, i);
  });

  ctx.restore();
}

// --------------------------------------------------------------- footer line
function footerText(phase, t) {
  switch (phase.mode) {
    case 'intro': return 'Only 5 white keys — C, D, E, F, G.';
    case 'setup': return 'One key per finger. Your hand never moves.';
    case 'lesson':
      if (phase.inPause) return 'Play it once — then keep watching.';
      return 'Letter = which key  ·  Number = which finger';
    case 'full':
    case 'prefull': return 'Both halves. Same 5 keys. No stopping.';
    default: return '';
  }
}

function drawFooter(t, phase) {
  const str = footerText(phase, t);
  if (!str) return;
  // a small dot-matrix style divider and the hint
  ctx.save();
  ctx.globalAlpha = 0.75;
  const cx = W / 2;
  ctx.fillStyle = 'rgba(255,246,233,0.26)';
  for (let i = -5; i <= 5; i++) {
    ctx.beginPath();
    ctx.arc(cx + i * 14, 1712, 1.8, 0, TAU);
    ctx.fill();
  }
  ctx.restore();
  label(str, W / 2, 1758, {
    size: 27, weight: 600, color: MUTED, align: 'center', baseline: 'middle',
  });
}

// -------------------------------------------------------------------- render
function render(t) {
  t = Math.max(0, Math.min(DURATION, t));
  const phase = getMode(t);
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = 'source-over';
  ctx.shadowColor = 'transparent';
  ctx.shadowBlur = 0;
  ctx.shadowOffsetY = 0;
  ctx.lineWidth = 1;

  drawBackground(t);
  drawBrand(t);

  if (phase.mode === 'outro') {
    drawOutro(t);
    return;
  }

  // ----- header text
  if (phase.mode === 'intro') drawIntroHeader(t);
  else if (phase.mode === 'setup') drawSetupHeader(t);
  else if (phase.mode === 'lesson') drawStepHeader(t, phase);
  else drawFullHeader(t);

  // ----- lanes + falling note tiles
  drawLaneGuides(t, phase.mode);
  if (phase.mode === 'intro') {
    drawTiles(previewNotes, t);
  } else if (phase.mode === 'setup') {
    // the first step's notes begin falling during the hand-setup tail
    drawTiles(phase.tilesNext, t, 0.95);
  } else if (phase.mode === 'lesson') {
    drawTiles(stepNotes[phase.stepIdx], t);
    // upcoming step's first tiles fall behind the "your turn" dimming
    drawTiles(phase.tilesNext, t, phase.inPause ? 0.9 : 1);
  } else {
    drawTiles(fullNotes, t);
  }

  drawKeyboard(t);

  if (phase.mode === 'lesson' && phase.inPause) drawPauseOverlay(t, phase.step);
  drawFooter(t, phase);
}

window.renderAt = (tt) => { render(tt); return true; };

render(0);
await document.fonts.ready;
render(0);
window.__READY__ = true;
