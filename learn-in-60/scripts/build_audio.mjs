// Synthesizes the full 60-second lesson soundtrack — melody, backing pads,
// metronome clicks and the "your turn" chimes — into audio.wav.
// Everything is generated locally with additive synthesis; no samples or
// recordings needed. Run: node scripts/build_audio.mjs
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import {
  NOTES, TIMELINE, DURATION, STEP_BPM, PREVIEW_BPM, FULL_BPM,
} from '../chart.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT_WAV = path.join(ROOT, 'audio.wav');
const TMP_WAV = path.join(ROOT, '.tmp-audio-pre.wav');

const SR = 44100;
const TOTAL = Math.ceil(DURATION * SR);
const N = Math.ceil((DURATION + 0.1) * SR);
const dryL = new Float32Array(N);
const dryR = new Float32Array(N);
const padL = new Float32Array(N);
const padR = new Float32Array(N);
const fxL = new Float32Array(N);
const fxR = new Float32Array(N);

let seed = 20261216;
function rnd() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const smooth = (x) => { x = clamp(x, 0, 1); return x * x * (3 - 2 * x); };

// ------------------------------------------------------------ piano voice
// Soft felt-piano: inharmonic additive partials, two slightly detuned strings,
// per-partial decay, gentle key-up release and a little hammer noise.
function pianoNote(startSec, ringSec, midi, vel, gain = 1) {
  const f0 = 440 * 2 ** ((midi - 69) / 12);
  const start = Math.floor(startSec * SR);
  const totalLen = Math.floor((ringSec + 0.16) * SR);
  if (start >= N) return;
  const nyq = SR * 0.45;
  const maxK = Math.min(14, Math.floor(nyq / f0));
  const bright = 0.45 + 0.55 * vel;
  const baseTau = Math.max(0.55, Math.min(3.4, 1.9 * (196 / f0) ** 0.36));
  const pan = 0.5 + ((midi - 60) / 44) * 0.26;
  const gl = Math.cos(pan * Math.PI / 2);
  const gr = Math.sin(pan * Math.PI / 2);
  const amp = 0.17 * (0.35 + 0.65 * vel) * (0.75 + 0.25 * (vel ** 2)) * gain;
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
        dryL[start + i] += y * env * gl;
        dryR[start + i] += y * env * gr;
        const nx = x * c - y * sn;
        y = x * sn + y * c;
        x = nx;
        env *= decay;
      }
    }
  }
  // key-up release window: fade the last 0.14s smoothly
  const relSamples = Math.min(Math.floor(54 / 1000 * SR), totalLen);
  const fadeStart = Math.max(relStart, totalLen - relSamples);
  for (let i = fadeStart; i < Math.min(totalLen, N - start); i++) {
    const g = 1 - (i - fadeStart) / relSamples;
    dryL[start + i] *= g;
    dryR[start + i] *= g;
  }
  // hammer / felt noise
  const hl = Math.floor(0.02 * SR);
  let hp = 0, prev = 0;
  for (let i = 0; i < hl && start + i < N; i++) {
    const n = rnd() * 2 - 1;
    hp = 0.7 * (hp + n - prev); prev = n;
    const e = Math.exp(-i / (0.0035 * SR)) * 0.018 * vel * gain;
    dryL[start + i] += hp * e * gl;
    dryR[start + i] += hp * e * gr;
  }
}

NOTES.forEach((n) => {
  const gain = n.kind === 'setup' ? 0.72 : n.kind === 'lesson' ? 0.92 : n.kind === 'preview' ? 0.96 : 1.0;
  pianoNote(n.t, n.ring, n.midi, n.vel, gain);
});

// ------------------------------------------------------------ warm pad
// Very quiet sine/triangle pad with slow attack & release. It supplies the
// harmony in the preview and full performance; the learner never has to play it.
function padChord(startSec, durSec, rootMidi, gain = 1, longRelease = false) {
  const start = Math.floor(startSec * SR);
  const len = Math.floor((durSec + (longRelease ? 1.6 : 0.65)) * SR);
  const end = Math.min(N, start + len);
  const atk = Math.floor(Math.min(0.38, durSec * 0.3) * SR);
  const rel = Math.floor((longRelease ? 1.6 : 0.6) * SR);
  const sustainEnd = Math.max(atk + 1, len - rel);
  // major key voicing: root, fifth, octave, major third, octave
  const ratios = [0, 7, 12, 16, 19];
  const amps = [0.040, 0.030, 0.030, 0.026, 0.018];
  const pans = [-0.45, 0.25, -0.15, 0.4, 0.15];
  for (let v = 0; v < ratios.length; v++) {
    const midi = rootMidi + ratios[v];
    const f = 440 * 2 ** ((midi - 69) / 12);
    const pan = (pans[v] + 1) / 2;
    const gl = Math.cos(pan * Math.PI / 2);
    const gr = Math.sin(pan * Math.PI / 2);
    const a = amps[v] * gain;
    for (let s = -1; s <= 1; s += 2) {
      const w = 2 * Math.PI * f * (1 + s * 0.0016) / SR;
      const w2 = 2 * w, w3 = 3 * w;
      let p1 = rnd() * Math.PI * 2, p2 = rnd() * Math.PI * 2, p3 = rnd() * Math.PI * 2;
      const local = Math.min(len, N - start);
      for (let i = 0; i < local; i++) {
        let env = 1;
        if (i < atk) env = smooth(i / atk);
        else if (i > sustainEnd) env = 1 - smooth((i - sustainEnd) / Math.max(1, local - sustainEnd));
        const x = (Math.sin(w * i + p1) + 0.22 * Math.sin(w2 * i + p2) + 0.06 * Math.sin(w3 * i + p3)) * a * 0.5 * env;
        padL[start + i] += x * gl;
        padR[start + i] += x * gr;
      }
    }
  }
  // soft sub/root an octave below the pad root
  const fb = 440 * 2 ** (((rootMidi - 12) - 69) / 12);
  const wb = 2 * Math.PI * fb / SR;
  const local = Math.min(len, N - start);
  for (let i = 0; i < local; i++) {
    let env = 1;
    if (i < atk) env = smooth(i / atk);
    else if (i > sustainEnd) env = 1 - smooth((i - sustainEnd) / Math.max(1, local - sustainEnd));
    const x = Math.sin(wb * i) * 0.050 * gain * env;
    padL[start + i] += x * 0.707;
    padR[start + i] += x * 0.707;
  }
}

function addPreviewPads() {
  const p = TIMELINE.preview;
  const bar = 4 * 60 / PREVIEW_BPM;
  padChord(p.start - 0.08, bar, 48, 0.82);
  padChord(p.start - 0.08 + bar, bar, 43, 0.82);
}

function addSetupPad() {
  const s = TIMELINE.setup;
  // Barely-there C major bed under the five-finger setup.
  padChord(s.start - 0.05, s.end - s.start - 0.25, 48, 0.5);
}

function addFullPads() {
  const f = TIMELINE.full;
  const bar = 4 * 60 / FULL_BPM; // 2s
  // C | G | C | G | C | G | C | C — the last bar rings under the outro.
  const roots = [48, 43, 48, 43, 48, 43, 48, 48];
  roots.forEach((root, i) => {
    const last = i === roots.length - 1;
    if (last) padChord(f.start + i * bar, (DURATION - 1.9) - (f.start + i * bar), root, 0.95, true);
    else padChord(f.start + i * bar, bar + 0.02, root, 0.92);
  });
}

addPreviewPads();
addSetupPad();
addFullPads();

// ------------------------------------------------------------ sound effects
// Soft metronome click (woodblock-ish sine blip with a tiny transient).
function click(time, accent, amp) {
  const start = Math.floor(time * SR);
  const len = Math.floor(0.09 * SR);
  const f = accent ? 1760 : 1320;
  for (let i = 0; i < len && start + i < N; i++) {
    const tt = i / SR;
    const env = Math.exp(-tt / 0.016);
    let x = Math.sin(2 * Math.PI * f * tt) * 0.7 + Math.sin(2 * Math.PI * f * 1.5 * tt) * 0.25;
    x += (rnd() * 2 - 1) * Math.exp(-tt / 0.002) * 0.5;
    const v = x * env * amp * (accent ? 1 : 0.7);
    fxL[start + i] += v;
    fxR[start + i] += v;
  }
}

// Lesson steps: a click on every beat, accent on beat 1 of each bar.
const STEP_BEAT = 60 / STEP_BPM;
for (const step of TIMELINE.steps) {
  for (let b = 0; b < 8; b++) {
    click(step.start + b * STEP_BEAT, b % 4 === 0, 0.040);
  }
}
// Full performance: quieter guide clicks for all 8 bars.
{
  const f = TIMELINE.full;
  const beat = 60 / FULL_BPM;
  for (let b = 0; b < 32; b++) click(f.start + b * beat, b % 4 === 0, 0.026);
}

// "Your turn" chime + two quiet countdown ticks during each pause.
function chime(time, freqs, amp = 0.07, decay = 0.35) {
  const start = Math.floor(time * SR);
  const len = Math.floor(1.0 * SR);
  for (let i = 0; i < len && start + i < N; i++) {
    const tt = i / SR;
    let x = 0;
    for (const f of freqs) x += Math.sin(2 * Math.PI * f * tt) * Math.exp(-tt / decay) / freqs.length;
    const v = x * amp;
    fxL[start + i] += v * 0.75;
    fxR[start + i] += v * 1.0;
  }
}
for (const step of TIMELINE.steps) {
  const s = step.playEnd;
  chime(s + 0.01, [659.25, 987.77], 0.075, 0.34);
  click(s + 0.70, false, 0.020);
  click(s + 1.40, false, 0.020);
}

// A soft shimmer arpeggio on the outro card, plus a short whoosh into the
// full performance. Both are deliberately quiet.
function bell(time, f, amp, decay = 0.6) {
  const start = Math.floor(time * SR);
  const len = Math.floor(1.8 * SR);
  for (let i = 0; i < len && start + i < N; i++) {
    const tt = i / SR;
    const env = Math.exp(-tt / decay);
    const x = (Math.sin(2 * Math.PI * f * tt) + 0.35 * Math.sin(2 * Math.PI * f * 2.01 * tt) * Math.exp(-tt / (decay * 0.5))) * amp * env;
    fxL[start + i] += x * 0.85;
    fxR[start + i] += x;
  }
}
{
  const o = TIMELINE.outro.start;
  [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => bell(o + 0.10 + i * 0.105, f, 0.055, 0.55));
}

function whoosh(endTime, dur, amp) {
  const len = Math.floor(dur * SR);
  const start = Math.floor(endTime * SR) - len;
  let lpL = 0, lpR = 0, prev = 0;
  for (let i = 0; i < len; i++) {
    const idx = start + i;
    if (idx < 0 || idx >= N) { prev = 0; continue; }
    const p = i / len; // 0..1
    const n1 = rnd() * 2 - 1, n2 = rnd() * 2 - 1;
    const hpL = 0.84 * (lpL + n1 - prev);
    lpL = hpL; prev = n1;
    const hp = 0.92 * lpR + n2 * 0.25;
    lpR = hp;
    const env = Math.pow(p, 2.4) * (1 - Math.pow(p, 12));
    fxL[idx] += lpL * env * amp;
    fxR[idx] += lpR * env * amp;
  }
}
whoosh(TIMELINE.full.start, 0.85, 0.040);
whoosh(TIMELINE.outro.start, 0.7, 0.030);

// ------------------------------------------------------------- mix + reverb
// Freeverb-ish reverb: 4 damped combs + 2 allpasses per channel.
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

const L = new Float32Array(N);
const R = new Float32Array(N);
const send = new Float32Array(N);
for (let i = 0; i < N; i++) {
  L[i] = dryL[i] + padL[i] * 1.0 + fxL[i] * 1.15;
  R[i] = dryR[i] + padR[i] * 1.0 + fxR[i] * 1.15;
  // Reverb is fed mostly by the melodic dry signal; pads and clicks stay clean.
  send[i] = ((dryL[i] + dryR[i]) * 0.5) + ((padL[i] + padR[i]) * 0.5) * 0.6 + ((fxL[i] + fxR[i]) * 0.5) * 0.35;
}
const wetL = reverb(send, [1557, 1617, 1491, 1422], 0.82, 0.32);
const wetR = reverb(send, [1580, 1640, 1514, 1445], 0.82, 0.32);
const WET = 0.68;

let peak = 0;
const fadeIn = Math.floor(0.03 * SR);
const fadeOutStart = Math.floor((DURATION - 1.25) * SR);
const fadeOutLen = TOTAL - fadeOutStart;
for (let i = 0; i < TOTAL; i++) {
  let g = 1;
  if (i < fadeIn) g *= i / fadeIn;
  if (i > fadeOutStart) g *= Math.max(0, 1 - (i - fadeOutStart) / fadeOutLen);
  L[i] = Math.tanh((L[i] + wetL[i] * WET) * 1.12) * g;
  R[i] = Math.tanh((R[i] + wetR[i] * WET) * 1.12) * g;
  peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i]));
}
const norm = 0.9 / peak;

const bytes = 44 + TOTAL * 4;
const buf = Buffer.alloc(bytes);
buf.write('RIFF', 0); buf.writeUInt32LE(bytes - 8, 4); buf.write('WAVE', 8);
buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
buf.writeUInt16LE(2, 22); buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28);
buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(TOTAL * 4, 40);
for (let i = 0; i < TOTAL; i++) {
  const l = clamp(L[i] * norm, -1, 1);
  const r = clamp(R[i] * norm, -1, 1);
  buf.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(r * 32767), 44 + i * 4 + 2);
}
fs.writeFileSync(TMP_WAV, buf);

// Loudness-normalize to social playback (-15 LUFS, -1.2 dBTP).
const ln = spawnSync('ffmpeg', [
  '-y', '-v', 'error', '-i', TMP_WAV,
  '-af', 'loudnorm=I=-15:TP=-1.2:LRA=11', '-ar', '44100', '-c:a', 'pcm_s16le', OUT_WAV,
], { encoding: 'utf8' });
if (ln.status === 0 && fs.existsSync(OUT_WAV)) {
  fs.rmSync(TMP_WAV, { force: true });
} else {
  fs.copyFileSync(TMP_WAV, OUT_WAV);
  fs.rmSync(TMP_WAV, { force: true });
  console.warn('loudnorm pass skipped:', ln.stderr);
}
console.log(`audio.wav written: ${DURATION}s, ${NOTES.length} melody notes, peak ${peak.toFixed(3)}`);
