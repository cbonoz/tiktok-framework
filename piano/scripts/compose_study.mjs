#!/usr/bin/env node
// Compose an original short piano study (waltz) from music-theory rules and
// write it as a chart module the rest of the pipeline can render.
// Everything is generated deterministically from --seed: no MIDI, no samples,
// no sourced composition — original content by construction.
//
// Quality guards (hard failures, process exits 1):
//   - every note's pitch class must be in the chosen key's scale
//   - a melody note may never sound a unison / semitone / tritone against any
//     sounding left-hand note (this is what made Study No. 1 sound out of tune:
//     range clamping turned B into Bb, and free melody steps clashed)
//
// Usage:
//   node scripts/compose_study.mjs --seed 2 --out songs/original-study-2.mjs \
//        --title "Study No. 2"
//   SONG=original-study-2 node scripts/build_audio_sf.mjs
//   SONG=original-study-2 node scripts/render.mjs --full
import fs from 'node:fs';
import path from 'node:path';

function arg(name, def) {
  const i = process.argv.indexOf('--' + name);
  return i >= 0 && i + 1 < process.argv.length ? process.argv[i + 1] : def;
}

function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SEED = parseInt(arg('seed', '1'), 10);
const OUT = arg('out', 'songs/original-study-' + SEED + '.mjs');
const TITLE = arg('title', 'Study No. ' + SEED);
const ARTIST = arg('artist', 'Original');
const SLUG = path.basename(OUT, '.mjs');
const rng = mulberry32((SEED * 2654435761) >>> 0);

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const KEYS = [
  { pc: 0, mode: 'major' }, { pc: 7, mode: 'major' }, { pc: 5, mode: 'major' }, { pc: 9, mode: 'major' },
  { pc: 9, mode: 'minor' }, { pc: 2, mode: 'minor' }, { pc: 4, mode: 'minor' }, { pc: 7, mode: 'minor' },
];
const key = KEYS[Math.floor(rng() * KEYS.length)];
const steps = key.mode === 'minor' ? MINOR : MAJOR;
const tonic = 48 + key.pc;                    // C3..B3 as the left-hand home
const pcName = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'][key.pc];
const SUBTITLE = 'Waltz in ' + pcName + ' ' + key.mode + ' · generated from code';
const scalePcs = new Set(steps.map((s) => ((key.pc + s) % 12 + 12) % 12));

// scale-degree -> semitone offset above tonic (degree 0 = tonic, 7 = octave up)
function degOff(d) {
  const m = ((d % 7) + 7) % 7;
  return steps[m] + 12 * Math.floor(d / 7);
}
function degMidi(d) { return tonic + degOff(d); }
function foldInto(m, lo, hi) { let x = m; while (x < lo) x += 12; while (x > hi) x -= 12; return x; }

const BPM = 92;
const BEAT = 60 / BPM;
const BAR = BEAT * 3;                         // 3/4 waltz
const LEAD = 0.8;
const TAIL = 2.2;
const BARS = 8;
// 4-bar loop, then a cadence that lands on the tonic chord
const PROG = key.mode === 'minor'
  ? [0, 5, 2, 6, 0, 3, 4, 0]                  // i VI III VII | i iv v i
  : [0, 4, 5, 3, 0, 1, 4, 0];                 // I V vi IV   | I ii V I
const NOTES = [];
const LH = [];                                // sounding left-hand notes for clash checks
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

function add(t, dur, ring, midi, hand, vel) {
  const n = { t: +t.toFixed(3), dur: +dur.toFixed(3), ring: +ring.toFixed(3), midi, hand, vel };
  NOTES.push(n);
  if (hand === 'L') LH.push(n);
}

function soundingClash(p, t0, t1) {
  for (const l of LH) {
    if (l.t >= t1 || l.t + l.ring <= t0) continue;   // not sounding together
    if (p === l.midi) return true;                    // unison
    const d = ((p - l.midi) % 12 + 12) % 12;
    if (d === 1 || d === 11 || d === 6) return true;  // semitone / tritone
  }
  return false;
}

// rhythms in beats (start, dur)
const RHYTHMS = [
  [[0, 1], [1, 1], [2, 1]],
  [[0, 0.5], [0.5, 0.5], [1, 1], [2, 1]],
  [[0, 1], [1, 0.5], [1.5, 0.5], [2, 1]],
  [[0, 0.75], [0.75, 0.75], [1.5, 0.5], [2, 1]],
];

// ---- pass 1: full left hand (so melody checks see every bar's harmony) ----
for (let b = 0; b < BARS; b++) {
  const d = PROG[b];
  const t0 = LEAD + b * BAR;
  const bass = foldInto(degMidi(d) - 12, 36, 55);
  add(t0, BEAT * 0.95, BEAT * 2.6, bass, 'L', 0.82);
  let m0 = foldInto(degMidi(d), 48, 60);
  const third = degOff(d + 2) - degOff(d);
  const fifth = degOff(d + 4) - degOff(d);
  while (m0 + fifth > 67) m0 -= 12;
  const chord = [m0, m0 + third, m0 + fifth];
  for (const beat of [1, 2]) {
    for (const m of chord) add(t0 + beat * BEAT, BEAT * 0.8, BEAT * 1.25, m, 'L', 0.58);
  }
}

function anyClashFree(t, ring) {
  const all = [];
  for (let c = 7; c <= 14; c++) if (!soundingClash(degMidi(c), t, t + ring)) all.push(c);
  return all;
}

// ---- pass 2: right-hand melody against the completed harmony ----
let prevDeg = 7;
for (let b = 0; b < BARS; b++) {
  const d = PROG[b];
  const t0 = LEAD + b * BAR;
  const rhythm = RHYTHMS[Math.floor(rng() * RHYTHMS.length)];
  const lastBar = b === BARS - 1;
  const chordDegs = [...new Set([
    7 + (((d % 7) + 7) % 7),
    7 + ((((d + 2) % 7) + 7) % 7),
    7 + ((((d + 4) % 7) + 7) % 7),
  ])];
  rhythm.forEach(([start, durBeats], i) => {
    const t = t0 + start * BEAT;
    const dur = durBeats * BEAT * 0.92;
    const ring = durBeats * BEAT * 1.15;
    const strong = i === 0 || start === 2;
    let deg;
    if (lastBar && i === rhythm.length - 1) {
      // resolve on the tonic in whichever octave is clash-free
      const valid = [7, 14].filter((c) => !soundingClash(degMidi(c), t, t + ring));
      deg = valid.length ? valid[0] : 7;
    } else if (strong) {
      const valid = chordDegs.filter((c) => !soundingClash(degMidi(c), t, t + ring));
      const pool = valid.length ? valid : anyClashFree(t, ring);
      deg = pool.length
        ? pool.reduce((best, c) => Math.abs(c - prevDeg) < Math.abs(best - prevDeg) ? c : best, pool[0])
        : prevDeg;
    } else {
      const cands = [prevDeg - 2, prevDeg - 1, prevDeg + 1, prevDeg + 2].map((x) => clamp(x, 7, 12));
      let valid = cands.filter((c) => !soundingClash(degMidi(c), t, t + ring));
      if (!valid.length) valid = chordDegs.filter((c) => !soundingClash(degMidi(c), t, t + ring));
      if (!valid.length) valid = anyClashFree(t, ring);
      if (!valid.length) {
        console.error(`compose_study: no clash-free melody note at bar ${b + 1} (t=${t.toFixed(2)})`);
        process.exit(1);
      }
      deg = valid[Math.floor(rng() * valid.length)];
    }
    prevDeg = deg;
    add(t, dur, ring, clamp(degMidi(deg), 60, 86), 'R', 0.9);
  });
}

// ---------------------------------------------------------------- validation
NOTES.sort((a, b) => a.t - b.t || a.midi - b.midi);
const errors = [];
for (const n of NOTES) {
  if (!scalePcs.has(((n.midi % 12) + 12) % 12)) errors.push(`out-of-key note midi ${n.midi} at t=${n.t}`);
}
for (let i = 0; i < NOTES.length; i++) {
  for (let j = i + 1; j < NOTES.length && NOTES[j].t < NOTES[i].t + NOTES[i].ring; j++) {
    const a = NOTES[i], b = NOTES[j];
    if (a.hand === b.hand) continue;                   // only cross-hand relationships are constrained
    if (b.t >= a.t + a.ring) continue;
    if (a.midi === b.midi) errors.push(`unison clash at t=${b.t} midi ${a.midi}`);
    else {
      const d = ((a.midi - b.midi) % 12 + 12) % 12;
      if (d === 1 || d === 11 || d === 6) errors.push(`harsh interval (${d} semitones) at t=${b.t} midi ${a.midi}/${b.midi}`);
    }
  }
}
if (errors.length) {
  console.error('compose_study: VALIDATION FAILED');
  for (const e of errors.slice(0, 15)) console.error('  -', e);
  process.exit(1);
}

const DURATION = +(LEAD + BARS * BAR + TAIL).toFixed(1);
const OUTPUT = SLUG + '.mp4';
const names = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
const mod = `// Original study generated by scripts/compose_study.mjs (seed ${SEED}) — no sourced material.
// Validated at generation: all notes in ${pcName} ${key.mode}; no cross-hand unison/semitone/tritone clashes.
export const TITLE = ${JSON.stringify(TITLE)};
export const ARTIST = ${JSON.stringify(ARTIST)};
export const SUBTITLE = ${JSON.stringify(SUBTITLE)};
export const OUTPUT = ${JSON.stringify(OUTPUT)};

export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 60;
export const LOW = 36;    // C2
export const HIGH = 84;   // C6
export const DURATION = ${DURATION};

export const NOTES = ${JSON.stringify(NOTES)};

const NAMES = ${JSON.stringify(names)};
export function noteName(m) { return NAMES[((m % 12) + 12) % 12]; }
export function isBlack(m) { return [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12); }
`;

fs.writeFileSync(OUT, mod);
console.log('wrote', OUT, '|', SUBTITLE, '| notes:', NOTES.length, '| duration:', DURATION + 's', '| validation: OK');
