import * as CHART from '/chart.mjs';

const {
  NOTES: RAW_NOTES, DURATION, LOW, HIGH, TITLE, ARTIST, SUBTITLE,
  noteName, isBlack,
} = CHART;
const W = 1080, H = 1920;

const canvas = document.getElementById('c');
const ctx = canvas.getContext('2d');

// ------------------------------------------------------------------ config
const Y_K = 1175;            // top of white keys (hit line)
const WHITE_H = 178;
const BLACK_H = 114;
let WHITE_COUNT = 0;
for (let m = LOW; m <= HIGH; m++) if (!isBlack(m)) WHITE_COUNT++;
const whiteW = W / WHITE_COUNT;
const blackW = whiteW * 0.62;
const FALL_SPEED = CHART.FALL_SPEED || 430; // px / second
const AFTERGLOW = 0.72;      // seconds a key keeps smouldering after release
const TITLE_Y = 1560;
const HAND_ALPHA = CHART.HAND_ALPHA || 0.93;
const HAND_MIN_SEP = 214;

const q = new URLSearchParams(location.search);
const QF = (k, d) => q.has(k) ? parseFloat(q.get(k)) : d;
const HANDS = q.get('hands') !== '0';

// explainer overlay params (used by the "Sound, explained" learning cuts)
const HOOK = q.get('hook') || '';
const HOOK_DUR = QF('hookdur', 3.4);
const FOCUS = (q.get('focus') || '').toUpperCase();       // 'L' or 'R' -> dim the other hand
const REVEAL = q.has('reveal') ? parseFloat(q.get('reveal')) : null; // quiz: hide title until this second
const CALLOUTS = (q.get('callouts') || '')
  .split('|').map((s) => s.trim()).filter(Boolean)
  .map((s) => {
    const m = s.match(/^([\d.]+)\s*-\s*([\d.]+)\s*:\s*(.+)$/);
    return m ? { start: parseFloat(m[1]), end: parseFloat(m[2]), text: m[3] } : null;
  })
  .filter(Boolean);

// key geometry lookup
const whiteIdx = new Map();
{
  let count = 0;
  for (let m = LOW; m <= HIGH; m++) {
    if (!isBlack(m)) { whiteIdx.set(m, count); count++; }
  }
}
const KEY = new Map();
for (let m = LOW; m <= HIGH; m++) {
  if (isBlack(m)) {
    let below = 0;
    for (let x = LOW; x < m; x++) if (!isBlack(x)) below++;
    KEY.set(m, { black: true, x: below * whiteW, w: blackW });
  } else {
    const i = whiteIdx.get(m);
    KEY.set(m, { black: false, x: (i + 0.5) * whiteW, w: whiteW, idx: i });
  }
}

const COLORS = {
  L: { main: '#c05af2', light: '#e9a9ff', deep: '#8a2fd0', keyTop: '#e6b4ff', keyBot: '#b44bf0', rgb: [198, 96, 248] },
  R: { main: '#3ee06a', light: '#b1ffc4', deep: '#1f9c48', keyTop: '#bcffce', keyBot: '#33d664', rgb: [78, 232, 122] },
};

// focus mode: desaturate the non-focused hand so learners can follow one hand at a time
if (FOCUS === 'L' || FOCUS === 'R') {
  const other = FOCUS === 'L' ? 'R' : 'L';
  COLORS[other] = { main: '#5b6273', light: '#8a92a3', deep: '#3b4150', keyTop: '#8d94a4', keyBot: '#6a7182', rgb: [120, 128, 145] };
}

// deterministic rng
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------ note precompute
const NOTES = RAW_NOTES.map((n, i) => {
  const key = KEY.get(n.midi);
  const dur = Math.max(0.1, n.dur);
  return {
    ...n, i, key, dur,
    end: n.t + dur,
    ringDur: n.ring || dur,
    h: Math.max(dur * FALL_SPEED, 52),
    x: key ? key.x : 0,
    kw: key ? (key.black ? blackW : whiteW) : whiteW,
    seed: mulberry32(i * 2654435761 + 97),
  };
}).filter((n) => n.key);
NOTES.sort((a, b) => a.t - b.t);

// ------------------------------------------------------------------ stars
const rngStars = mulberry32(77123);
const STARS = [];
for (let i = 0; i < 210; i++) {
  const depth = 0.25 + rngStars() * 0.75;
  STARS.push({
    x: rngStars() * W,
    y: rngStars() * H,
    r: 0.5 + rngStars() * 1.9 * depth,
    a: 0.22 + rngStars() * 0.65,
    tw: 0.5 + rngStars() * 2.2,
    ph: rngStars() * Math.PI * 2,
    drift: (rngStars() - 0.5) * 9 * depth,
    tint: rngStars() < 0.18 ? (rngStars() < 0.5 ? '255,225,180' : '185,210,255') : '255,255,255',
  });
}
const SPARKLES = [];
for (let i = 0; rngStars() < 0.96 && i < 15; i++) {
  SPARKLES.push({
    x: 40 + rngStars() * (W - 80),
    y: 60 + rngStars() * (H - 260),
    r: 5 + rngStars() * 7,
    a: 0.5 + rngStars() * 0.4,
    tw: 0.4 + rngStars() * 1.0,
    ph: rngStars() * Math.PI * 2,
    len: 16 + rngStars() * 26,
  });
}
const METEORS = [];
for (let i = 0; i < 12; i++) {
  METEORS.push({
    x: 120 + rngStars() * 700,
    y: 60 + rngStars() * 640,
    ang: 0.42 + rngStars() * 0.32,
    len: 120 + rngStars() * 110,
    speed: 520 + rngStars() * 260,
  });
}

// ------------------------------------------------------------------ helpers
function rr(x, y, w, h, r) {
  const rad = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.arcTo(x + w, y, x + w, y + rad, rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
  ctx.lineTo(x + rad, y + h);
  ctx.arcTo(x, y + h, x, y + h - rad, rad);
  ctx.lineTo(x, y + rad);
  ctx.arcTo(x, y, x + rad, y, rad);
  ctx.closePath();
}

function drawBackground(t) {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#070a15');
  g.addColorStop(0.35, '#0d1226');
  g.addColorStop(0.62, '#10152c');
  g.addColorStop(0.75, '#070a16');
  g.addColorStop(1, '#05070e');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  // soft nebula blobs (slow drift)
  const blobs = [
    [880 + Math.sin(t * 0.07) * 26, 240, 540, 'rgba(130, 78, 210, 0.11)'],
    [140, 760 + Math.sin(t * 0.05 + 1) * 24, 560, 'rgba(50, 170, 120, 0.065)'],
    [540 + Math.sin(t * 0.04 + 2) * 30, 1130, 660, 'rgba(80, 110, 220, 0.075)'],
    [160, 1500, 520, 'rgba(150, 80, 210, 0.055)'],
  ];
  for (const [x, y, r, c] of blobs) {
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, c);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // vertical lane guides + octave guides
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.045)';
  ctx.lineWidth = 1.5;
  for (let i = 1; i < WHITE_COUNT; i++) {
    ctx.beginPath();
    ctx.moveTo(i * whiteW, 0);
    ctx.lineTo(i * whiteW, Y_K - 8);
    ctx.stroke();
  }
  // octave labels at C keys
  ctx.font = '600 15px "Helvetica Neue", Helvetica, Arial, sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  const firstC = LOW + ((12 - (LOW % 12)) % 12);
  for (let m = firstC; m <= HIGH; m += 12) {
    const k = KEY.get(m);
    if (!k || k.black) continue;
    const lx = (k.idx) * whiteW;
    if (lx < 8) continue;
    ctx.strokeStyle = 'rgba(255,255,255,0.085)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(lx, 0);
    ctx.lineTo(lx, Y_K - 8);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.26)';
    ctx.fillText(noteName(m) + (Math.floor(m / 12) - 1), lx + 7, Y_K - 18);
  }
  ctx.restore();

  // stars with slow drift + twinkle
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const s of STARS) {
    const a = s.a * (0.52 + 0.48 * Math.sin(t * s.tw + s.ph));
    if (a <= 0.02) continue;
    let x = (s.x + s.drift * t) % W;
    if (x < 0) x += W;
    const rg = ctx.createRadialGradient(x, s.y, 0, x, s.y, s.r * 3.2);
    rg.addColorStop(0, `rgba(${s.tint},${a})`);
    rg.addColorStop(0.35, `rgba(${s.tint},${a * 0.5})`);
    rg.addColorStop(1, `rgba(${s.tint},0)`);
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(x, s.y, s.r * 3.2, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const sp of SPARKLES) {
    const tw = 0.55 + 0.45 * Math.sin(t * sp.tw + sp.ph);
    const a = sp.a * tw;
    const rg = ctx.createRadialGradient(sp.x, sp.y, 0, sp.x, sp.y, sp.r * 2.6);
    rg.addColorStop(0, `rgba(255,255,255,${a * 0.9})`);
    rg.addColorStop(0.3, `rgba(200,220,255,${a * 0.35})`);
    rg.addColorStop(1, 'rgba(200,220,255,0)');
    ctx.fillStyle = rg;
    ctx.beginPath();
    ctx.arc(sp.x, sp.y, sp.r * 2.6, 0, Math.PI * 2);
    ctx.fill();
    const len = sp.len * (0.7 + 0.3 * tw);
    ctx.strokeStyle = `rgba(255,255,255,${a * 0.75})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(sp.x - len, sp.y); ctx.lineTo(sp.x + len, sp.y);
    ctx.moveTo(sp.x, sp.y - len * 1.25); ctx.lineTo(sp.x, sp.y + len * 1.25);
    ctx.stroke();
  }
  // occasional shooting star
  const period = 9.5;
  const cyc = Math.floor((t + 3.4) / period);
  const u = ((t + 3.4) % period) / 0.95;
  if (u < 1) {
    const me = METEORS[cyc % METEORS.length];
    const dist = me.speed * u * 0.95;
    const hx = me.x + Math.cos(me.ang) * dist;
    const hy = me.y + Math.sin(me.ang) * dist;
    const tx = hx - Math.cos(me.ang) * me.len;
    const ty = hy - Math.sin(me.ang) * me.len;
    const al = Math.sin(Math.PI * u);
    const lg = ctx.createLinearGradient(tx, ty, hx, hy);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(0.7, `rgba(210,225,255,${0.65 * al})`);
    lg.addColorStop(1, `rgba(255,255,255,${0.95 * al})`);
    ctx.strokeStyle = lg;
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(tx, ty);
    ctx.lineTo(hx, hy);
    ctx.stroke();
  }
  ctx.restore();
}

// ----------------------------------------------------- falling + burning bars
function drawBars(t) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, W, Y_K);
  ctx.clip();

  for (let i = 0; i < NOTES.length; i++) {
    const n = NOTES[i];
    const col = COLORS[n.hand];
    const w = n.kw * 0.86;
    const x = n.x - w / 2;
    const name = noteName(n.midi);

    if (t < n.t) {
      // ---- falling top-down
      const yb = Y_K - (n.t - t) * FALL_SPEED;
      if (yb < 0 || yb > Y_K + 0.5) continue;
      const h = n.h;
      const yt = yb - h;
      if (yt > Y_K) continue;

      ctx.save();
      ctx.shadowColor = n.hand === 'R' ? 'rgba(80,255,130,0.55)' : 'rgba(210,110,255,0.6)';
      ctx.shadowBlur = 14;
      const g = ctx.createLinearGradient(0, yt, 0, yb);
      g.addColorStop(0, col.light);
      g.addColorStop(0.45, col.main);
      g.addColorStop(1, col.deep);
      ctx.fillStyle = g;
      rr(x, yt, w, h, 9);
      ctx.fill();
      ctx.restore();

      ctx.strokeStyle = 'rgba(255,255,255,0.5)';
      ctx.lineWidth = 2.2;
      rr(x + 1.2, yt + 1.2, w - 2.4, h - 2.4, 8);
      ctx.stroke();
      const gloss = ctx.createLinearGradient(0, yt, 0, yt + Math.min(h, 40));
      gloss.addColorStop(0, 'rgba(255,255,255,0.35)');
      gloss.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = gloss;
      rr(x + 3, yt + 3, w - 6, Math.min(h - 6, 36), 6);
      ctx.fill();

      // approaching-key glow on the keyboard edge as the bar gets close
      const near = Math.max(0, 1 - (n.t - t) / 0.45);
      if (near > 0) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const gl = ctx.createLinearGradient(0, Y_K - 90, 0, Y_K);
        gl.addColorStop(0, `rgba(${col.rgb.join(',')},0)`);
        gl.addColorStop(1, `rgba(${col.rgb.join(',')},${0.26 * near * near})`);
        ctx.fillStyle = gl;
        ctx.fillRect(n.x - n.kw * 0.75, Y_K - 90, n.kw * 1.5, 90);
        ctx.restore();
      }

      // label (kept inside the visible part of the bar)
      const labelY = yb - Math.min(h / 2, 34) - 2;
      if (labelY > 26 && labelY < Y_K - 18) {
        ctx.font = '700 23px "Helvetica Neue", Helvetica, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(20,10,30,0.35)';
        ctx.strokeText(name, n.x, labelY);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(name, n.x, labelY);
      }
    } else if (t < n.end) {
      // ---- held: bottom pinned to the keyboard, burning down into it
      const p = (t - n.t) / n.dur;           // 0..1 burn progress
      const hr = n.h * (1 - p);              // remaining height
      if (hr < 1.5) continue;
      const yt = Y_K - hr;
      const yb = Y_K;
      const flick = 0.85 + 0.15 * Math.sin(t * 31 + n.i * 2.3);
      const fade = 1 - 0.35 * p;

      ctx.save();
      ctx.shadowColor = n.hand === 'R' ? 'rgba(80,255,130,0.6)' : 'rgba(210,110,255,0.65)';
      ctx.shadowBlur = 16;
      const g = ctx.createLinearGradient(0, yt, 0, yb);
      g.addColorStop(0, '#fffdf2');
      g.addColorStop(0.07, col.light);
      g.addColorStop(0.45, col.main);
      g.addColorStop(1, col.deep);
      ctx.globalAlpha = fade;
      ctx.fillStyle = g;
      rr(x, yt, w, hr, Math.min(9, hr / 2));
      ctx.fill();
      ctx.restore();

      // white-hot burning edge at the top of the remainder
      const glowH = Math.min(hr, 30);
      const hot = ctx.createLinearGradient(0, yt, 0, yt + glowH);
      hot.addColorStop(0, `rgba(255,255,255,${0.95 * fade})`);
      hot.addColorStop(0.28, `rgba(255,245,200,${0.8 * fade * flick})`);
      hot.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = hot;
      rr(x + 1, yt, w - 2, glowH, Math.min(6, glowH / 2));
      ctx.fill();

      ctx.strokeStyle = `rgba(255,255,255,${0.45 * fade})`;
      ctx.lineWidth = 2;
      rr(x + 1.2, yt + 1.2, w - 2.4, Math.max(1, hr - 2.4), Math.min(8, hr / 2));
      ctx.stroke();

      // label stays on the remaining bar
      if (hr > 64) {
        const labelY = Y_K - Math.min(hr / 2, 34) - 4;
        ctx.font = '700 23px "Helvetica Neue", Helvetica, Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.globalAlpha = fade * Math.min(1, (hr - 64) / 40);
        ctx.lineWidth = 4;
        ctx.strokeStyle = 'rgba(20,10,30,0.35)';
        ctx.strokeText(name, n.x, labelY);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(name, n.x, labelY);
        ctx.globalAlpha = 1;
      }
    }
  }
  ctx.restore();
}

// --------------------------------------------------------------- keyboard
function computeKeyStates(t) {
  // Map<midi, { lit, hand, held, flash, release, since, start }>
  const states = new Map();
  for (let i = 0; i < NOTES.length; i++) {
    const n = NOTES[i];
    if (t < n.t - 0.02) break;
    let lit = 0, held = false, release = 0;
    if (t >= n.t && t < n.end) {
      lit = 1; held = true;
    } else if (t >= n.end) {
      const p = (t - n.end) / AFTERGLOW;
      if (p >= 1) continue;
      lit = Math.pow(1 - p, 1.7);
      release = 1 - p;
    } else continue;
    const since = t - n.t;
    const flash = since >= 0 ? Math.exp(-since * 15) : 0;
    const prev = states.get(n.midi);
    if (!prev || (held && !prev.held) || (held === prev.held && lit > prev.lit) || (held && since < prev.since)) {
      states.set(n.midi, {
        lit: Math.max(lit, prev && held && prev.held ? prev.lit : 0),
        hand: n.hand, held, flash: Math.max(flash, prev ? (held && prev.held ? prev.flash : 0) : 0),
        release: Math.max(release, prev ? prev.release : 0),
        since, start: n.t,
      });
    }
  }
  return states;
}

function drawKeyboard(t, states) {
  // ---- glow blooms behind/around lit keys
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [m, st] of states) {
    const key = KEY.get(m);
    const [r, g, b] = COLORS[st.hand].rgb;
    const kw = key.black ? blackW : whiteW;
    const lit = st.lit;
    const bloom = Math.pow(lit, 0.65) + 0.22 * st.flash;
    const aboveH = 175;
    const ga = ctx.createLinearGradient(0, Y_K - aboveH, 0, Y_K);
    ga.addColorStop(0, `rgba(${r},${g},${b},0)`);
    ga.addColorStop(1, `rgba(${r},${g},${b},${0.30 * bloom})`);
    ctx.fillStyle = ga;
    ctx.fillRect(key.x - kw * 0.72, Y_K - aboveH, kw * 1.44, aboveH);
    const belowH = 165;
    const gb = ctx.createLinearGradient(0, Y_K + WHITE_H, 0, Y_K + WHITE_H + belowH);
    gb.addColorStop(0, `rgba(${r},${g},${b},${0.27 * bloom})`);
    gb.addColorStop(0.45, `rgba(${r},${g},${b},${0.09 * bloom})`);
    gb.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = gb;
    ctx.fillRect(key.x - kw * 0.7, Y_K + WHITE_H, kw * 1.4, belowH);
  }
  ctx.restore();

  // ---- white keys
  for (let i = 0; i < WHITE_COUNT; i++) {
    const x = i * whiteW;
    const w = whiteW;
    const g = ctx.createLinearGradient(0, Y_K, 0, Y_K + WHITE_H);
    g.addColorStop(0, '#f7f8fc');
    g.addColorStop(0.15, '#eef0f6');
    g.addColorStop(1, '#cfd4e2');
    ctx.fillStyle = g;
    rr(x + 1.5, Y_K, w - 3, WHITE_H, 4);
    ctx.fill();
    const hg = ctx.createLinearGradient(0, Y_K, 0, Y_K + 14);
    hg.addColorStop(0, 'rgba(255,255,255,0.95)');
    hg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(x + 2.5, Y_K, w - 5, 14);
  }

  // lit white keys (with afterglow: color drains from the bottom up)
  for (const [m, st] of states) {
    const key = KEY.get(m);
    if (key.black) continue;
    const col = COLORS[st.hand];
    const x = key.x - key.w / 2, w = key.w;
    ctx.save();
    ctx.shadowColor = `rgba(${col.rgb.join(',')},${0.85 * st.lit})`;
    ctx.shadowBlur = 26 * Math.pow(st.lit, 0.5);
    const g = ctx.createLinearGradient(0, Y_K, 0, Y_K + WHITE_H);
    if (st.held) {
      g.addColorStop(0, col.keyTop);
      g.addColorStop(0.5, col.main);
      g.addColorStop(1, col.keyBot);
    } else {
      const dim = 1 - st.lit;
      g.addColorStop(0, mixHex(col.keyTop, '#f7f8fc', dim * 0.25));
      g.addColorStop(0.45, mixHex(col.main, '#e9ecf4', dim * 0.75));
      g.addColorStop(1, mixHex(col.keyBot, '#d6dae6', dim * 0.9));
    }
    ctx.fillStyle = g;
    ctx.globalAlpha = 0.45 + 0.55 * st.lit;
    rr(x + 2.5, Y_K, w - 5, WHITE_H - 2, 4);
    ctx.fill();
    ctx.restore();
    // hot bottom edge while held (burning)
    if (st.held) {
      const hb = ctx.createLinearGradient(0, Y_K + WHITE_H - 46, 0, Y_K + WHITE_H);
      hb.addColorStop(0, 'rgba(255,255,255,0)');
      hb.addColorStop(1, `rgba(255,255,255,${0.28 + 0.12 * Math.sin(t * 18 + m)})`);
      ctx.fillStyle = hb;
      rr(x + 2.5, Y_K, w - 5, WHITE_H - 2, 4);
      ctx.fill();
    }
    if (st.flash > 0.02) {
      ctx.fillStyle = `rgba(255,255,255,${0.55 * st.flash})`;
      rr(x + 2.5, Y_K, w - 5, WHITE_H - 2, 4);
      ctx.fill();
    }
    const hg = ctx.createLinearGradient(0, Y_K, 0, Y_K + 22);
    hg.addColorStop(0, 'rgba(255,255,255,0.8)');
    hg.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = hg;
    ctx.fillRect(x + 3.5, Y_K, w - 7, 22);
  }

  // ---- black keys
  for (let m = LOW; m <= HIGH; m++) {
    if (!isBlack(m)) continue;
    const key = KEY.get(m);
    const x = key.x - blackW / 2;
    const g = ctx.createLinearGradient(0, Y_K, 0, Y_K + BLACK_H);
    g.addColorStop(0, '#2b3044');
    g.addColorStop(0.2, '#141826');
    g.addColorStop(1, '#04050a');
    ctx.fillStyle = g;
    ctx.shadowColor = 'rgba(0,0,0,0.55)';
    ctx.shadowBlur = 10;
    ctx.shadowOffsetY = 4;
    rr(x, Y_K - 1, blackW, BLACK_H, 6);
    ctx.fill();
    ctx.shadowColor = 'transparent';
    ctx.shadowBlur = 0;
    ctx.shadowOffsetY = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.10)';
    rr(x + 3, Y_K, blackW - 6, 10, 4);
    ctx.fill();
  }

  // lit black keys
  for (const [m, st] of states) {
    const key = KEY.get(m);
    if (!key.black) continue;
    const col = COLORS[st.hand];
    const x = key.x - blackW / 2;
    ctx.save();
    ctx.shadowColor = `rgba(${col.rgb.join(',')},${0.9 * st.lit})`;
    ctx.shadowBlur = 24 * Math.pow(st.lit, 0.5);
    const g = ctx.createLinearGradient(0, Y_K, 0, Y_K + BLACK_H);
    if (st.held) {
      g.addColorStop(0, col.light);
      g.addColorStop(0.45, col.main);
      g.addColorStop(1, col.deep);
    } else {
      const dim = 1 - st.lit;
      g.addColorStop(0, mixHex(col.light, '#1a1d2a', dim));
      g.addColorStop(0.45, mixHex(col.main, '#0c0e17', dim * 0.92));
      g.addColorStop(1, mixHex(col.deep, '#04050a', dim * 0.9));
    }
    ctx.fillStyle = g;
    ctx.globalAlpha = 0.5 + 0.5 * st.lit;
    rr(x + 1.5, Y_K - 1, blackW - 3, BLACK_H - 1, 6);
    ctx.fill();
    ctx.restore();
    if (st.flash > 0.02) {
      ctx.fillStyle = `rgba(255,255,255,${0.5 * st.flash})`;
      rr(x + 1.5, Y_K - 1, blackW - 3, BLACK_H - 1, 6);
      ctx.fill();
    }
  }
}

function hexToRgb(h) {
  const v = parseInt(h.slice(1), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}
const MIX_CACHE = new Map();
function mixHex(a, b, k) {
  k = Math.max(0, Math.min(1, k));
  const key = a + b + k.toFixed(3);
  let v = MIX_CACHE.get(key);
  if (v) return v;
  const ca = hexToRgb(a), cb = hexToRgb(b);
  const r = Math.round(ca[0] + (cb[0] - ca[0]) * k);
  const g = Math.round(ca[1] + (cb[1] - ca[1]) * k);
  const bl = Math.round(ca[2] + (cb[2] - ca[2]) * k);
  v = `rgb(${r},${g},${bl})`;
  MIX_CACHE.set(key, v);
  return v;
}

// ------------------------------------------------- sparks, embers, burn trail
function drawSparks(t) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < NOTES.length; i++) {
    const n = NOTES[i];
    if (n.t > t + 0.1) break;
    const col = COLORS[n.hand];
    const rgb = col.rgb.join(',');

    // ---- release embers (key just let go)
    const sinceEnd = t - n.end;
    if (sinceEnd >= 0 && sinceEnd < AFTERGLOW) {
      const rng = mulberry32(n.i * 104729 + 3);
      const pRe = sinceEnd / AFTERGLOW;
      for (let k = 0; k < 4; k++) {
        const ox = (rng() - 0.5) * n.kw * 1.1;
        const up = 22 + rng() * 46;
        const drift = (rng() - 0.5) * 26;
        const delay = rng() * 0.25;
        const u = (sinceEnd - delay) / 0.75;
        if (u < 0 || u > 1) continue;
        const px = n.x + ox + drift * u;
        const py = Y_K - 6 - up * u;
        const a = (1 - u) * 0.7;
        const sz = 1.3 + rng() * 1.9;
        const rg = ctx.createRadialGradient(px, py, 0, px, py, sz * 4);
        rg.addColorStop(0, `rgba(255,250,235,${a})`);
        rg.addColorStop(0.4, `rgba(${rgb},${a * 0.7})`);
        rg.addColorStop(1, `rgba(${rgb},0)`);
        ctx.fillStyle = rg;
        ctx.beginPath();
        ctx.arc(px, py, sz * 4, 0, Math.PI * 2);
        ctx.fill();
      }
      void pRe;
    }

    // ---- impact burst
    const since = t - n.t;
    if (since < 0 || since > 0.55) continue;
    const rng = mulberry32(n.i * 7919 + 13);
    const fa = Math.exp(-since * 14);
    const rg = ctx.createRadialGradient(n.x, Y_K + 6, 0, n.x, Y_K + 6, 70);
    rg.addColorStop(0, `rgba(255,255,255,${0.75 * fa})`);
    rg.addColorStop(0.35, `rgba(${rgb},${0.5 * fa})`);
    rg.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = rg;
    ctx.fillRect(n.x - 70, Y_K - 64, 140, 140);
    // soft ripple ring on the hit line
    if (since < 0.38) {
      const u = since / 0.38;
      const rad = 14 + 58 * u;
      ctx.strokeStyle = `rgba(255,255,255,${(1 - u) * 0.35})`;
      ctx.lineWidth = 2.4 * (1 - u) + 0.6;
      ctx.beginPath();
      ctx.ellipse(n.x, Y_K + 5, rad, rad * 0.36, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
    const count = 11;
    for (let p = 0; p < count; p++) {
      const ang = -Math.PI / 2 + (rng() - 0.5) * 2.0;
      const speed = 110 + rng() * 240;
      const life = 0.26 + rng() * 0.25;
      const size = 1.8 + rng() * 2.4;
      const off = rng() * 0.04;
      const dt = since - off;
      if (dt < 0 || dt > life) continue;
      const a = 1 - dt / life;
      const px = n.x + Math.cos(ang) * speed * dt;
      const py = Y_K + 4 + Math.sin(ang) * speed * dt + 360 * dt * dt;
      const tx = n.x + Math.cos(ang) * speed * Math.max(0, dt - 0.03);
      const ty = Y_K + 4 + Math.sin(ang) * speed * Math.max(0, dt - 0.03) + 360 * Math.max(0, dt - 0.03) ** 2;
      ctx.strokeStyle = `rgba(${rgb},${a * 0.85})`;
      ctx.lineWidth = size;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(px, py);
      ctx.stroke();
      ctx.fillStyle = `rgba(255,255,255,${a * 0.85})`;
      ctx.beginPath();
      ctx.arc(px, py, size * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // ---- continuous embers rising from bars that are currently burning
  for (let i = 0; i < NOTES.length; i++) {
    const n = NOTES[i];
    if (n.t > t) break;
    if (t >= n.end) continue;
    const p = (t - n.t) / n.dur;
    const hr = n.h * (1 - p);
    if (hr < 8) continue;
    const col = COLORS[n.hand];
    const rgb = col.rgb.join(',');
    const rng = mulberry32(n.i * 31337 + 5);
    const rate = 1.55;
    for (let k = 0; k < 5; k++) {
      const ph = rng();
      const jitter = rng();
      const cyc = ((t - n.t) * rate + k * 0.2 + ph) % 1;
      if (cyc > 0.55) continue;
      const u = cyc / 0.55;
      const len = (k % 2 === 0 ? 24 : 10) * (0.6 + jitter);
      const px = n.x + (jitter - 0.5) * n.kw * 0.8 + (jitter - 0.5) * 18 * u;
      const py = Y_K - 6 - u * len;
      const a = (1 - u) * 0.75;
      const sz = 1.3 + (1 - u) * 1.8;
      const rg2 = ctx.createRadialGradient(px, py, 0, px, py, sz * 4);
      rg2.addColorStop(0, `rgba(255,250,235,${a})`);
      rg2.addColorStop(0.4, `rgba(${rgb},${a * 0.75})`);
      rg2.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = rg2;
      ctx.beginPath();
      ctx.arc(px, py, sz * 4, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------- hands
// Hand geometry lives in a local frame: origin at palm centre, +y down.
const PALM = { x: -78, y: -62, w: 156, h: 132, r: 38 };
const FINGER_DEFS = [
  // screen-left → screen-right for the LEFT hand (unmirrored): pinky, ring, middle, index
  { x: -67, top: -134, w: 30, ang: -0.24 },
  { x: -24, top: -176, w: 31, ang: -0.10 },
  { x: 20, top: -194, w: 32, ang: 0.02 },
  { x: 64, top: -170, w: 31, ang: 0.13 },
];
const THUMB = { bx: 62, by: 22, cx: 108, cy: 2, tx: 136, ty: -66, w: 40 };
const OUTLINE = '#2a1c31';

// ---------------------------------------------------- hand anchor tracks
// Precomputed offline over the full timeline with look-ahead smoothing.
const HN = 240;                    // Hz
const HSTEP = 1 / HN;
const HTOTAL = Math.ceil((DURATION + 0.6) * HN);
const HAND_TRACK = { L: new Float32Array(HTOTAL), R: new Float32Array(HTOTAL) };

function restX(hand) {
  const m = hand === 'L' ? Math.min(KEY.get(LOW + 14).x, 380) : Math.max(KEY.get(LOW + 31).x, 700);
  return m;
}
function rawHandTarget(hand, tt) {
  let sw = 0, sx = 0;
  for (let i = 0; i < NOTES.length; i++) {
    const n = NOTES[i];
    if (n.t > tt) break;
    if (n.hand !== hand) continue;
    if (tt >= n.t && tt < n.end) {
      const wgt = 0.4 + n.vel;
      sw += wgt; sx += n.x * wgt;
    }
  }
  if (sw === 0) return null;
  return sx / sw;
}
function smoothZeroPhase(arr, tau) {
  const alpha = 1 - Math.exp(-HSTEP / tau);
  let y = arr[0];
  for (let i = 0; i < arr.length; i++) { y += alpha * (arr[i] - y); arr[i] = y; }
  y = arr[arr.length - 1];
  for (let i = arr.length - 1; i >= 0; i--) { y += alpha * (arr[i] - y); arr[i] = y; }
}
{
  for (const hand of ['L', 'R']) {
    const raw = new Float32Array(HTOTAL);
    const rest = hand === 'L' ? 300 : 760;
    let last = rest, lastT = -10;
    for (let j = 0; j < HTOTAL; j++) {
      const tt = j * HSTEP;
      const tx = rawHandTarget(hand, tt);
      if (tx !== null) { last = tx; lastT = tt; }
      else if (tt - lastT > 0.85) { last += (rest - last) * 0.02; }
      raw[j] = last;
    }
    smoothZeroPhase(raw, 0.115);
    // gentle personal bias so the two hands prefer their own half
    for (let j = 0; j < HTOTAL; j++) {
      raw[j] = hand === 'L' ? Math.min(500, Math.max(120, raw[j] - 40)) : Math.max(580, Math.min(960, raw[j] + 40));
    }
    HAND_TRACK[hand].set(raw);
    smoothZeroPhase(HAND_TRACK[hand], 0.05);
  }
  // de-overlap pass (keep at least HAND_MIN_SEP between hand centres)
  const L = HAND_TRACK.L, R = HAND_TRACK.R;
  for (let j = 0; j < HTOTAL; j++) {
    const d = R[j] - L[j];
    if (d < HAND_MIN_SEP) {
      const mid = (L[j] + R[j]) / 2;
      L[j] = Math.min(470, mid - HAND_MIN_SEP / 2);
      R[j] = Math.max(585, mid + HAND_MIN_SEP / 2);
    }
  }
  smoothZeroPhase(L, 0.05);
  smoothZeroPhase(R, 0.05);
}
function handXAt(hand, t) {
  const arr = HAND_TRACK[hand];
  const f = Math.max(0, Math.min(HTOTAL - 1.001, t * HN));
  const i = Math.floor(f), u = f - i;
  return arr[i] * (1 - u) + arr[i + 1] * u;
}

// ---------------------------------------------------- finger press states
function fingerStates(hand, tt) {
  // returns [pinky/leftmost, ring, middle, index/rightmost] press levels, plus thumb
  const active = [];
  for (let i = 0; i < NOTES.length; i++) {
    const n = NOTES[i];
    if (n.t > tt + 0.05) break;
    if (n.hand !== hand) continue;
    const a0 = n.t - 0.035, a1 = n.t;
    const r1 = n.end, r2 = n.end + 0.11;
    if (tt < a0 || tt > r2) continue;
    let lvl;
    if (tt < a1) lvl = (tt - a0) / (a1 - a0);
    else if (tt <= r1) lvl = 1;
    else lvl = Math.max(0, 1 - (tt - r1) / (r2 - r1));
    lvl = lvl * lvl * (3 - 2 * lvl);
    active.push({ midi: n.midi, lvl, vel: n.vel });
  }
  active.sort((a, b) => a.midi - b.midi);
  const slots = [0, 0, 0, 0];
  if (active.length) {
    const picks = [];
    if (active.length <= 4) picks.push(...active);
    else {
      for (let k = 0; k < 4; k++) picks.push(active[Math.round(k * (active.length - 1) / 3)]);
    }
    picks.forEach((n, k) => { slots[k] = Math.max(slots[k], n.lvl); });
  }
  const thumb = active.length ? Math.min(1, slots.reduce((s, v) => s + v, 0) * 0.18) : 0;
  return { slots, thumb };
}

function drawHand(t, hand) {
  const x = handXAt(hand, t);
  // last onset for bounce
  let last = -10;
  for (let i = 0; i < NOTES.length; i++) {
    const n = NOTES[i];
    if (n.t > t) break;
    if (n.hand === hand) last = n.t;
  }
  const bounce = Math.exp(-Math.max(0, t - last) * 14) * 6;
  const xv = (handXAt(hand, t + 0.05) - handXAt(hand, t - 0.05)) / 0.1;
  const tilt = Math.max(-0.09, Math.min(0.09, xv * 0.00016));
  const rotation = (hand === 'L' ? -0.045 : 0.045) + tilt;
  const scale = 0.86;
  const fs = fingerStates(hand, t);
  // screen-left → screen-right finger slots. For the unmirrored left hand local x
  // increases left→right; for the mirrored right hand it's reversed.
  const order = hand === 'L' ? [0, 1, 2, 3] : [3, 2, 1, 0];
  const mx = hand === 'L' ? 1 : -1;

  ctx.save();
  ctx.translate(x, Y_K + 118 + bounce);
  ctx.rotate(rotation);
  ctx.scale(scale * mx, scale);
  ctx.globalAlpha = HAND_ALPHA;

  // compute finger geometry
  const geos = FINGER_DEFS.map((f, idx) => {
    const slot = order.indexOf(idx);
    const press = fs.slots[slot];
    const ang = f.ang * (1 - 0.55 * press);
    const len = (-34 - f.top);                 // length from base to tip at rest
    const bx = f.x, by = -34;
    const tipX = bx + Math.sin(ang) * len;
    const tipY = f.top + press * 15;           // pressed finger reaches down toward the key
    return { f, press, bx, by, tipX, tipY };
  });

  const skin = ctx.createLinearGradient(0, -200, 0, 80);
  skin.addColorStop(0, '#fbe9d8');
  skin.addColorStop(0.5, '#f3d4b8');
  skin.addColorStop(1, '#e3b993');

  function drawShapes(pass) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    // palm
    ctx.fillStyle = pass === 'outline' ? OUTLINE : skin;
    rr(PALM.x, PALM.y, PALM.w, PALM.h, PALM.r);
    ctx.fill();
    if (pass === 'outline') { ctx.strokeStyle = OUTLINE; ctx.lineWidth = 10; ctx.stroke(); }
    // fingers
    for (const g of geos) {
      ctx.beginPath();
      ctx.moveTo(g.bx, g.by);
      ctx.lineTo(g.tipX, g.tipY);
      if (pass === 'outline') {
        ctx.strokeStyle = OUTLINE; ctx.lineWidth = g.f.w + 10; ctx.stroke();
      } else {
        ctx.strokeStyle = skin; ctx.lineWidth = g.f.w; ctx.stroke();
      }
    }
    // thumb (slight flex with chords)
    const tp = fs.thumb;
    ctx.beginPath();
    ctx.moveTo(THUMB.bx, THUMB.by);
    ctx.quadraticCurveTo(THUMB.cx, THUMB.cy - tp * 6, THUMB.tx + tp * 5, THUMB.ty + tp * 12);
    if (pass === 'outline') {
      ctx.strokeStyle = OUTLINE; ctx.lineWidth = THUMB.w + 10; ctx.stroke();
    } else {
      ctx.strokeStyle = skin; ctx.lineWidth = THUMB.w; ctx.stroke();
    }
  }
  drawShapes('outline');
  drawShapes('fill');

  // warm light tint under pressed fingers
  for (const g of geos) {
    if (g.press > 0.02) {
      ctx.strokeStyle = `rgba(255,250,235,${0.22 * g.press})`;
      ctx.lineWidth = g.f.w * 0.55;
      ctx.beginPath();
      ctx.moveTo(g.tipX, g.tipY + 6);
      ctx.lineTo(g.bx, g.by);
      ctx.stroke();
    }
  }

  // soft rim highlight on the palm (kept inside the hand silhouette)
  const rim = ctx.createLinearGradient(-78, 0, 78, 0);
  rim.addColorStop(0, 'rgba(170,110,70,0.14)');
  rim.addColorStop(0.35, 'rgba(170,110,70,0)');
  rim.addColorStop(1, 'rgba(255,255,255,0.12)');
  ctx.save();
  rr(PALM.x, PALM.y, PALM.w, PALM.h, PALM.r);
  ctx.clip();
  ctx.fillStyle = rim;
  ctx.fillRect(PALM.x, PALM.y, PALM.w, PALM.h);
  ctx.restore();

  // knuckle creases
  ctx.strokeStyle = 'rgba(150,95,65,0.34)';
  ctx.lineWidth = 3;
  for (const g of geos) {
    const fx = g.tipX + (g.bx - g.tipX) * 0.42;
    const fy = g.tipY + (g.by - g.tipY) * 0.42;
    ctx.beginPath();
    ctx.moveTo(fx - g.f.w * 0.26, fy);
    ctx.quadraticCurveTo(fx, fy + 5, fx + g.f.w * 0.26, fy);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(150,95,65,0.2)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-56, -30);
  ctx.quadraticCurveTo(0, -40, 62, -30);
  ctx.stroke();

  ctx.restore();
}

function drawHands(t) {
  if (!HANDS) return;
  // soft shadow beneath each hand
  for (const hand of ['L', 'R']) {
    const x = handXAt(hand, t);
    ctx.save();
    ctx.globalAlpha = 0.22;
    const rg = ctx.createRadialGradient(x, Y_K + 60, 10, x, Y_K + 60, 130);
    rg.addColorStop(0, 'rgba(0,0,0,0.8)');
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rg;
    ctx.fillRect(x - 140, Y_K - 70, 280, 280);
    ctx.restore();
  }
  drawHand(t, 'L');
  drawHand(t, 'R');
}

// glow hint drawn above hands so lit keys stay visible
function drawGlowOverHands(t, states) {
  if (!HANDS) return;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const [m, st] of states) {
    const key = KEY.get(m);
    const [r, g, b] = COLORS[st.hand].rgb;
    const kw = key.black ? blackW : whiteW;
    const a = 0.20 * st.lit + 0.12 * st.flash;
    if (a < 0.01) continue;
    const gr = ctx.createRadialGradient(key.x, Y_K + 70, 0, key.x, Y_K + 70, kw * 2.1);
    gr.addColorStop(0, `rgba(${r},${g},${b},${a})`);
    gr.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = gr;
    ctx.fillRect(key.x - kw * 2.1, Y_K + 70 - kw * 2.1, kw * 4.2, kw * 4.2);
  }
  ctx.restore();
}

// ------------------------------------------------------------------- title
function drawTitle(t) {
  if (REVEAL !== null && t < REVEAL) {
    // quiz mode: hide the answer behind a neutral mark until REVEAL seconds in
    const a = Math.min(1, Math.max(0, (t - 0.12) / 0.6));
    if (a > 0) {
      ctx.save();
      ctx.globalAlpha = a * 0.85;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(255,220,120,0.9)';
      ctx.font = '600 110px Georgia, "Times New Roman", serif';
      ctx.fillText('?', W / 2, TITLE_Y);
      ctx.restore();
    }
    return;
  }
  const t0 = REVEAL !== null ? REVEAL : 0.12;
  const a = Math.min(1, Math.max(0, (t - t0) / (REVEAL !== null ? 0.45 : 0.75)));
  if (a <= 0) return;
  const ease = 1 - Math.pow(1 - a, 3);
  const dy = (1 - ease) * 14;
  ctx.save();
  ctx.globalAlpha = ease;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.translate(0, dy);

  // ornament
  ctx.save();
  ctx.strokeStyle = 'rgba(255,220,120,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(W / 2 - 120, TITLE_Y - 62);
  ctx.lineTo(W / 2 - 18, TITLE_Y - 62);
  ctx.moveTo(W / 2 + 18, TITLE_Y - 62);
  ctx.lineTo(W / 2 + 120, TITLE_Y - 62);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,220,120,0.9)';
  ctx.beginPath();
  for (let i = 0; i < 8; i++) {
    const ang = (Math.PI / 4) * i - Math.PI / 2;
    const r = i % 2 === 0 ? 11 : 4.5;
    const px = W / 2 + Math.cos(ang) * r, py = (TITLE_Y - 62) + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#f7f3ea';
  ctx.font = '600 56px Georgia, "Times New Roman", serif';
  ctx.fillText(TITLE, W / 2, TITLE_Y);

  ctx.shadowBlur = 10;
  ctx.fillStyle = 'rgba(255,220,120,0.92)';
  ctx.font = '600 21px "Helvetica Neue", Helvetica, Arial, sans-serif';
  ctx.fillText(`${ARTIST.toUpperCase()}  ·  ${SUBTITLE.toUpperCase()}`, W / 2, TITLE_Y + 64);
  ctx.restore();

  // progress line under the subtitle
  const prog = Math.max(0, Math.min(1, t / DURATION));
  const pw = 250;
  const px0 = W / 2 - pw / 2, py0 = TITLE_Y + 104;
  ctx.save();
  ctx.globalAlpha = ease * 0.9;
  ctx.strokeStyle = 'rgba(255,255,255,0.14)';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(px0, py0); ctx.lineTo(px0 + pw, py0); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,220,120,0.85)';
  ctx.beginPath(); ctx.moveTo(px0, py0); ctx.lineTo(px0 + pw * prog, py0); ctx.stroke();
  ctx.fillStyle = 'rgba(255,235,170,0.95)';
  ctx.beginPath(); ctx.arc(px0 + pw * prog, py0, 3.4, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

// --------------------------------------------------------- explainer overlays
function roundRectPath(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawOverlayText(text, alpha, y, size) {
  if (alpha <= 0.01) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = `600 ${size}px "Helvetica Neue", Helvetica, Arial, sans-serif`;
  const maxW = 880;
  const words = String(text).split(/\s+/);
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? line + ' ' + w : w;
    if (ctx.measureText(test).width > maxW && line) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  if (!lines.length) { ctx.restore(); return; }
  const lh = size * 1.24;
  const totalH = lines.length * lh;
  const wmax = Math.max(...lines.map((l) => ctx.measureText(l).width));
  const padX = 38, padY = 22;
  const boxX = W / 2 - wmax / 2 - padX, boxY = y - totalH / 2 - padY;
  ctx.fillStyle = 'rgba(6, 10, 24, 0.74)';
  roundRectPath(boxX, boxY, wmax + padX * 2, totalH + padY * 2, 26);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,120,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#fff6dc';
  ctx.shadowColor = 'rgba(0,0,0,0.65)';
  ctx.shadowBlur = 10;
  lines.forEach((l, i) => ctx.fillText(l, W / 2, boxY + padY + lh * (i + 0.5)));
  ctx.restore();
}

function drawExplainer(t) {
  if (HOOK && t >= 0.1 && t <= HOOK_DUR) {
    const a = Math.min(1, (t - 0.1) / 0.35) * Math.min(1, Math.max(0, (HOOK_DUR - t) / 0.45));
    drawOverlayText(HOOK, a, 340, 56);
  }
  for (const c of CALLOUTS) {
    if (t < c.start || t > c.end) continue;
    const a = Math.min(1, (t - c.start) / 0.35) * Math.min(1, Math.max(0, (c.end - t) / 0.45));
    drawOverlayText(c.text, a, 340, 52);
  }
}

// --------------------------------------------------------------- main frame
function renderAt(t) {
  drawBackground(t);
  const states = computeKeyStates(t);
  drawBars(t);
  drawKeyboard(t, states);
  drawSparks(t);
  drawHands(t);
  drawGlowOverHands(t, states);
  drawTitle(t);

  const vg = ctx.createRadialGradient(W / 2, H * 0.46, H * 0.3, W / 2, H * 0.46, H * 0.72);
  vg.addColorStop(0, 'rgba(0,0,0,0)');
  vg.addColorStop(1, 'rgba(0,0,0,0.38)');
  ctx.fillStyle = vg;
  ctx.fillRect(0, 0, W, H);

  drawExplainer(t);
}

window.renderAt = (t) => { renderAt(t); };
window.DURATION = DURATION;
renderAt(q.has('t') ? parseFloat(q.get('t')) : 0);
window.__READY__ = true;
