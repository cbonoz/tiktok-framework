// Synthesizes the full bass + drum backing track to audio.wav
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { NOTES, DRUMS, DURATION, OPEN_FREQ } from '../chart.mjs';

const SR = 44100;
const N = Math.ceil((DURATION + 0.2) * SR);
const L = new Float32Array(N);
const R = new Float32Array(N);

// deterministic noise
let seed = 1337;
function rnd() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296 * 2 - 1;
}

function addSample(i, v, pan = 0.5) {
  if (i < 0 || i >= N) return;
  L[i] += v * Math.cos((pan) * Math.PI / 2);
  R[i] += v * Math.sin((pan) * Math.PI / 2);
}

// ---------- Bass (octave-down fuzz bass) ----------
function bassNote(t, dur, freq, gain) {
  const start = Math.floor(t * SR);
  const rel = 0.09;
  const len = Math.floor((dur + rel) * SR);
  let ph = 0, ph2 = 0, phSub = 0;
  const w = 2 * Math.PI * freq / SR;
  const w2 = 2 * Math.PI * freq * 1.004 / SR;
  const wSub = 2 * Math.PI * (freq / 2) / SR;
  let lp = 0, lp2 = 0, hpPrev = 0, hp = 0, dcPrev = 0;
  const lpCoef = 0.085; // ~600Hz one-pole
  for (let i = 0; i < len; i++) {
    const tt = i / SR;
    ph += w; ph2 += w2; phSub += wSub;
    const saw1 = 2 * ((ph / (2 * Math.PI)) % 1) - 1;
    const saw2 = 2 * ((ph2 / (2 * Math.PI)) % 1) - 1;
    const pulse = Math.sin(ph + 0.475) > 0 ? 1 : -1;
    const sub = Math.sin(phSub);
    let x = 0.45 * saw1 + 0.32 * saw2 + 0.28 * pulse + 0.55 * sub;
    // drive
    x = Math.tanh(x * 2.6);
    // lowpass 2x
    lp += lpCoef * (x - lp);
    lp2 += lpCoef * (lp - lp2);
    // highpass ~35Hz
    hp = 0.994 * (hp + lp2 - hpPrev); hpPrev = lp2;
    // amp envelope
    const attack = Math.min(1, tt / 0.004);
    const decay = 0.62 + 0.38 * Math.exp(-tt / 0.16);
    let env = attack * decay;
    if (tt > dur) env *= Math.max(0, 1 - (tt - dur) / rel) ** 1.5;
    const v = hp * env * gain * 0.52;
    L[start + i] += v;
    R[start + i] += v;
  }
}

let lastOn = null;
for (const n of NOTES) {
  const f = OPEN_FREQ[n.string] * 2 ** (n.fret / 12);
  const accent = lastOn !== null && Math.abs(n.t - lastOn) < 0.05 ? 0.78 : 1.0;
  bassNote(n.t, n.dur, f, 0.95 * accent);
  lastOn = n.t;
}

// ---------- Drums ----------
function kick(t, gain) {
  const start = Math.floor(t * SR);
  const len = Math.floor(0.32 * SR);
  let ph = 0;
  for (let i = 0; i < len; i++) {
    const tt = i / SR;
    const f = 46 + 95 * Math.exp(-tt * 34);
    ph += 2 * Math.PI * f / SR;
    const env = Math.exp(-tt * 11) * Math.min(1, tt / 0.001);
    let v = Math.sin(ph) * env;
    // click
    if (i < 160) v += rnd() * 0.35 * (1 - i / 160);
    const s = Math.tanh(v * 1.5) * 0.62 * gain;
    L[start + i] += s; R[start + i] += s;
  }
}
function snare(t, gain) {
  const start = Math.floor(t * SR);
  const len = Math.floor(0.24 * SR);
  let hp1 = 0, hp2 = 0, prev = 0, ph = 0;
  for (let i = 0; i < len; i++) {
    const tt = i / SR;
    let n = rnd();
    // crude bandpass: highpass then lowpass
    hp1 = 0.82 * (hp1 + n - prev); prev = n;
    hp2 += 0.45 * (hp1 - hp2);
    const nEnv = Math.exp(-tt * 26);
    ph += 2 * Math.PI * (188 + 30 * Math.exp(-tt * 40)) / SR;
    const tone = Math.sin(ph) * Math.exp(-tt * 30) * 0.8;
    const v = (hp2 * 0.9 * nEnv + tone) * 0.42 * gain;
    L[start + i] += v * 0.92; R[start + i] += v * 1.08;
  }
}
function hat(t, gain, open) {
  const start = Math.floor(t * SR);
  const len = Math.floor((open ? 0.22 : 0.07) * SR);
  let prev = 0, hp = 0;
  const dec = open ? 18 : 80;
  for (let i = 0; i < len; i++) {
    const tt = i / SR;
    const n = rnd();
    hp = 0.72 * (hp + n - prev); prev = n;
    const v = hp * Math.exp(-tt * dec) * 0.22 * gain;
    L[start + i] += v * 0.85; R[start + i] += v * 1.15;
  }
}

for (const d of DRUMS) {
  if (d.kind === 'kick') kick(d.t, d.gain);
  else if (d.kind === 'snare') snare(d.t, d.gain);
  else hat(d.t, d.gain, d.open);
}

// ---------- Master: soft clip, fades, normalize ----------
// global fade in / out
const fadeIn = 0.02 * SR;
const fadeOut = 0.45 * SR;
const total = Math.floor(DURATION * SR);
let peak = 0;
for (let i = 0; i < total; i++) {
  let g = 1;
  if (i < fadeIn) g *= i / fadeIn;
  if (i > total - fadeOut) g *= Math.max(0, (total - i) / fadeOut);
  let l = Math.tanh(L[i] * 1.25) * g;
  let r = Math.tanh(R[i] * 1.25) * g;
  L[i] = l; R[i] = r;
  peak = Math.max(peak, Math.abs(l), Math.abs(r));
}
const norm = 0.92 / peak;

// WAV output
const bytes = 44 + total * 4;
const buf = Buffer.alloc(bytes);
buf.write('RIFF', 0); buf.writeUInt32LE(bytes - 8, 4); buf.write('WAVE', 8);
buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28);
buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(total * 4, 40);
for (let i = 0; i < total; i++) {
  const l = Math.max(-1, Math.min(1, L[i] * norm));
  const r = Math.max(-1, Math.min(1, R[i] * norm));
  buf.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(r * 32767), 44 + i * 4 + 2);
}
fs.writeFileSync(new URL('../audio.wav', import.meta.url), buf);
// loudness normalize for social playback (-14 LUFS, -1.0 dBTP)
{
  const wavPath = fileURLToPath(new URL('../audio.wav', import.meta.url));
  const lnTmp = fileURLToPath(new URL('../.tmp-audio-ln.wav', import.meta.url));
  const ln = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', wavPath, '-af', 'loudnorm=I=-14:TP=-1.0:LRA=11', '-ar', '48000', '-c:a', 'pcm_s16le', lnTmp]);
  if (ln.status === 0) { fs.copyFileSync(lnTmp, wavPath); fs.rmSync(lnTmp, { force: true }); }
  else console.warn('loudnorm skipped');
}
console.log(`audio.wav written: ${DURATION.toFixed(2)}s, peak ${peak.toFixed(2)}, notes ${NOTES.length}, drums ${DRUMS.length}`);
