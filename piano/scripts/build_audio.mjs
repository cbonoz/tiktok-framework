// Synthesizes a soft felt-piano rendering of the arrangement to audio.wav
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const SONG = process.env.SONG || null;
const { NOTES, DURATION } = await import(SONG ? `../songs/${SONG}.mjs` : '../chart.mjs');

const SR = 44100;
const N = Math.ceil((DURATION + 0.1) * SR);
const L = new Float32Array(N);
const R = new Float32Array(N);

let seed = 20241216;
function rnd() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}

// ------------------------------------------------------------ piano voice
// Additive synthesis with inharmonic partials, two slightly detuned strings,
// per-partial exponential decay, soft hammer noise.
function pianoNote(startSec, ringSec, midi, vel, idx) {
  const f0 = 440 * 2 ** ((midi - 69) / 12);
  const start = Math.floor(startSec * SR);
  const totalLen = Math.floor((ringSec + 0.16) * SR);
  if (start >= N) return;
  const nyq = SR * 0.45;
  const maxK = Math.min(14, Math.floor(nyq / f0));
  const bright = 0.45 + 0.55 * vel;
  const baseTau = Math.max(0.55, Math.min(3.4, 1.9 * (196 / f0) ** 0.36));
  const pan = 0.5 + ((midi - 60) / 44) * 0.28;
  const gl = Math.cos(pan * Math.PI / 2);
  const gr = Math.sin(pan * Math.PI / 2);
  const amp = 0.17 * (0.35 + 0.65 * vel) * (0.75 + 0.25 * (vel ** 2));
  const relStart = Math.floor(ringSec * SR);

  for (let k = 1; k <= maxK; k++) {
    const inh = Math.sqrt(1 + 0.00032 * k * k);
    const fk = f0 * k * inh;
    if (fk > nyq) break;
    const a = amp / Math.pow(k, 1.55 - 0.55 * bright);
    const tau = baseTau / (1 + 0.42 * (k - 1));
    const decay = Math.exp(-1 / (tau * SR));
    for (let s = 0; s < 2; s++) {
      const det = 1 + (s === 0 ? -0.0007 : 0.0007) + (rnd() - 0.5) * 0.0003;
      const w = 2 * Math.PI * fk * det / SR;
      let c = Math.cos(w), sn = Math.sin(w);
      let ph = rnd() * Math.PI * 2;
      let x = Math.cos(ph), y = Math.sin(ph);
      let env = a * 0.5;
      const end = Math.min(totalLen, N - start);
      for (let i = 0; i < end; i++) {
        dL[start + i] += y * env * gl;
        dR[start + i] += y * env * gr;
        // rotate oscillator
        const nx = x * c - y * sn;
        y = x * sn + y * c;
        x = nx;
        env *= decay;
        if (i === relStart) env *= 0.9; // tiny key-up dip; release handled below
      }
    }
  }
  // key-up release window: fade the last 0.14s smoothly
  const relSamples = Math.min(Math.floor(0.14 * SR), totalLen);
  const fadeStart = Math.max(relStart, totalLen - relSamples);
  for (let i = fadeStart; i < Math.min(totalLen, N - start); i++) {
    const g = 1 - (i - fadeStart) / relSamples;
    dL[start + i] *= g;
    dR[start + i] *= g;
  }
  // hammer / felt noise
  const hl = Math.floor(0.02 * SR);
  let hp = 0, prev = 0;
  for (let i = 0; i < hl && start + i < N; i++) {
    const n = rnd() * 2 - 1;
    hp = 0.7 * (hp + n - prev); prev = n;
    const e = Math.exp(-i / (0.0035 * SR)) * 0.018 * vel;
    dL[start + i] += hp * e * gl;
    dR[start + i] += hp * e * gr;
  }
}

const dL = new Float32Array(N);
const dR = new Float32Array(N);

NOTES.forEach((n, i) => {
  const ring = n.ring;
  pianoNote(n.t, ring, n.midi, n.vel, i);
});

// ------------------------------------------------------------- mix + reverb
// Freeverb-ish reverb with 4 damped combs + 2 allpasses per channel.
function reverb(input, delays, fb, damp) {
  const out = new Float32Array(input.length);
  const combs = delays.map((d) => ({ buf: new Float32Array(d), idx: 0, store: 0 }));
  const aps = [225, 556].map((d) => ({ buf: new Float32Array(d), idx: 0 }));
  for (let i = 0; i < input.length; i++) {
    const x = input[i] * 0.12;
    let acc = 0;
    for (const c of combs) {
      const y = c.buf[c.idx];
      c.store = y * (1 - damp) + c.store * damp;
      c.buf[c.idx] = x + c.store * fb;
      c.idx = (c.idx + 1) % c.buf.length;
      acc += y;
    }
    for (const a of aps) {
      const b = a.buf[a.idx];
      const y = -acc + b;
      a.buf[a.idx] = acc + b * 0.5;
      a.idx = (a.idx + 1) % a.buf.length;
      acc = y;
    }
    out[i] = acc;
  }
  return out;
}

const send = new Float32Array(N);
for (let i = 0; i < N; i++) send[i] = (dL[i] + dR[i]) * 0.5;
const wetL = reverb(send, [1557, 1617, 1491, 1422], 0.82, 0.32);
const wetR = reverb(send, [1580, 1640, 1514, 1445], 0.82, 0.32);

const WET = 0.75;
for (let i = 0; i < N; i++) {
  L[i] = dL[i] + wetL[i] * WET;
  R[i] = dR[i] + wetR[i] * WET;
}

// master: fades + normalize
const total = Math.floor(DURATION * SR);
const fadeIn = 0.02 * SR;
const fadeOut = 1.1 * SR;
let peak = 0;
for (let i = 0; i < total; i++) {
  let g = 1;
  if (i < fadeIn) g *= i / fadeIn;
  if (i > total - fadeOut) g *= Math.max(0, (total - i) / fadeOut);
  L[i] = Math.tanh(L[i] * 1.1) * g;
  R[i] = Math.tanh(R[i] * 1.1) * g;
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const norm = 0.9 / peak;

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
{
  const outUrl = SONG ? new URL(`../audio-${SONG}.wav`, import.meta.url) : new URL('../audio.wav', import.meta.url);
  const outPath = fileURLToPath(outUrl);
  fs.writeFileSync(outUrl, buf);
  // loudness normalize for social playback (-14 LUFS, -1.0 dBTP)
  const lnTmp = fileURLToPath(new URL('../.tmp-audio-ln.wav', import.meta.url));
  const ln = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', outPath, '-af', 'loudnorm=I=-14:TP=-1.0:LRA=11', '-ar', '48000', '-c:a', 'pcm_s16le', lnTmp]);
  if (ln.status === 0) { fs.copyFileSync(lnTmp, outPath); fs.rmSync(lnTmp, { force: true }); }
  else console.warn('loudnorm skipped');
}
console.log(`audio.wav written: ${DURATION.toFixed(2)}s, ${NOTES.length} notes, peak ${peak.toFixed(3)}`);
