// Renders a song chart through FluidSynth + a sampled piano SoundFont,
// then masters the result to audio-<SONG>.wav (or audio.wav for the default song).
// Usage: SONG=clair-de-lune node scripts/build_audio_sf.mjs
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SONG = process.env.SONG || null;
const chart = await import(SONG ? `../songs/${SONG}.mjs` : '../chart.mjs');
const { NOTES, DURATION } = chart;

const SF2 = path.join(ROOT, 'assets', 'GeneralUser-GS.sf2');
const tmpMid = path.join(ROOT, `.tmp-${SONG || 'default'}.mid`);
const tmpWav = path.join(ROOT, `.tmp-${SONG || 'default'}-raw.wav`);
const outWav = path.join(ROOT, SONG ? `audio-${SONG}.wav` : 'audio.wav');

// ------------------------------------------------------------ write MIDI
const PPQ = 480;
const TEMPO_US = 500000; // 120 BPM -> 960 ticks/second
const TPS = PPQ * 1e6 / TEMPO_US;

function vlq(n) {
  const bytes = [n & 0x7f];
  n >>= 7;
  while (n > 0) { bytes.unshift((n & 0x7f) | 0x80); n >>= 7; }
  return bytes;
}

const evs = [];
const pushMeta = (tick, type, data) => evs.push({ tick, bytes: [0xff, type, data.length, ...data] });
const pushMidi = (tick, bytes) => evs.push({ tick, bytes });

pushMeta(0, 0x03, [...Buffer.from('piano')]);
pushMeta(0, 0x51, [(TEMPO_US >> 16) & 0xff, (TEMPO_US >> 8) & 0xff, TEMPO_US & 0xff]);
pushMidi(0, [0xc0, 0]);                    // program 0: acoustic grand piano
pushMidi(0, [0xb0, 7, 105]);               // channel volume
pushMidi(0, [0xb0, 10, 64]);               // pan center
pushMidi(0, [0xb0, 91, 70]);               // reverb send

for (const n of NOTES) {
  const on = Math.max(0, Math.round(n.t * TPS));
  const off = Math.max(on + 10, Math.round((n.t + (n.ring || n.dur)) * TPS));
  const vel = Math.max(18, Math.min(127, Math.round(n.vel * 110)));
  evs.push({ tick: off, bytes: [0x80, n.midi, 0], order: 0 });
  evs.push({ tick: on, bytes: [0x90, n.midi, vel], order: 1 });
}
evs.sort((a, b) => a.tick - b.tick || (a.order ?? 2) - (b.order ?? 2));

const track = [];
let lastTick = 0;
for (const e of evs) {
  track.push(...vlq(e.tick - lastTick), ...e.bytes);
  lastTick = e.tick;
}
const endTick = Math.max(Math.round(DURATION * TPS), lastTick + 10);
track.push(...vlq(endTick - lastTick), 0xff, 0x2f, 0x00);

const header = Buffer.from([0x4d, 0x54, 0x68, 0x64, 0, 0, 0, 6, 0, 0, 0, 1, (PPQ >> 8) & 0xff, PPQ & 0xff]);
const trk = Buffer.concat([Buffer.from('MTrk'), Buffer.from([(track.length >>> 24) & 0xff, (track.length >>> 16) & 0xff, (track.length >>> 8) & 0xff, track.length & 0xff]), Buffer.from(track)]);
fs.writeFileSync(tmpMid, Buffer.concat([header, trk]));

// ------------------------------------------------------------ fluidsynth
const fsArgs = [
  '-ni',
  '-F', tmpWav,
  '-r', '44100',
  '-g', '0.85',
  '-o', 'synth.chorus.active=0',
  '-o', 'synth.reverb.active=1',
  '-o', 'synth.reverb.room-size=0.78',
  '-o', 'synth.reverb.damp=0.45',
  '-o', 'synth.reverb.width=0.65',
  '-o', 'synth.reverb.level=0.55',
  SF2, tmpMid,
];
const res = spawnSync('fluidsynth', fsArgs, { encoding: 'utf8' });
if (res.status !== 0) {
  console.error(res.stdout, res.stderr);
  throw new Error('fluidsynth failed');
}

// ------------------------------------------------------------ master wav
const raw = fs.readFileSync(tmpWav);
// locate fmt + data chunks
let p = 12, fmtInfo = null, dataOff = 0, dataLen = 0;
while (p + 8 <= raw.length) {
  const id = raw.toString('ascii', p, p + 4);
  const len = raw.readUInt32LE(p + 4);
  if (id === 'fmt ') {
    fmtInfo = { format: raw.readUInt16LE(p + 8), channels: raw.readUInt16LE(p + 10), sr: raw.readUInt32LE(p + 12), bits: raw.readUInt16LE(p + 22) };
  } else if (id === 'data') {
    dataOff = p + 8; dataLen = len; break;
  }
  p += 8 + len + (len % 2);
}
if (!fmtInfo || !dataOff) throw new Error('bad wav');
if (fmtInfo.bits !== 16 || fmtInfo.format !== 1) throw new Error('unexpected wav format ' + JSON.stringify(fmtInfo));
const ch = fmtInfo.channels, sr = fmtInfo.sr;
const inSamples = Math.floor(dataLen / 2);
const frames = Math.min(Math.floor(inSamples / ch), Math.ceil(DURATION * sr));
const out = new Float32Array(frames * 2);
let peak = 0;
const fadeIn = Math.floor(0.015 * sr);
const fadeOutStart = Math.floor((DURATION - 1.6) * sr);
const fadeOutLen = Math.floor(1.6 * sr);
for (let i = 0; i < frames; i++) {
  let l = raw.readInt16LE(dataOff + i * ch * 2) / 32768;
  let r = ch > 1 ? raw.readInt16LE(dataOff + i * ch * 2 + 2) / 32768 : l;
  let g = 1;
  if (i < fadeIn) g *= i / fadeIn;
  if (i > fadeOutStart) g *= Math.max(0, 1 - (i - fadeOutStart) / fadeOutLen);
  out[i * 2] = l * g; out[i * 2 + 1] = r * g;
  peak = Math.max(peak, Math.abs(out[i * 2]), Math.abs(out[i * 2 + 1]));
}
const norm = 0.9 / peak;
const bytes = 44 + frames * 4;
const buf = Buffer.alloc(bytes);
buf.write('RIFF', 0); buf.writeUInt32LE(bytes - 8, 4); buf.write('WAVE', 8);
buf.write('fmt ', 12); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
buf.writeUInt16LE(2, 22); buf.writeUInt32LE(sr, 24); buf.writeUInt32LE(sr * 4, 28);
buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34);
buf.write('data', 36); buf.writeUInt32LE(frames * 4, 40);
for (let i = 0; i < frames; i++) {
  const l = Math.max(-1, Math.min(1, out[i * 2] * norm));
  const r = Math.max(-1, Math.min(1, out[i * 2 + 1] * norm));
  buf.writeInt16LE(Math.round(l * 32767), 44 + i * 4);
  buf.writeInt16LE(Math.round(r * 32767), 44 + i * 4 + 2);
}
fs.writeFileSync(outWav, buf);
// loudness normalize for social playback (-14 LUFS, -1.0 dBTP)
const lnTmp = path.join(ROOT, `.tmp-${SONG || 'default'}-ln.wav`);
const ln = spawnSync('ffmpeg', ['-y', '-v', 'error', '-i', outWav, '-af', 'loudnorm=I=-14:TP=-1.0:LRA=11', '-ar', '48000', '-c:a', 'pcm_s16le', lnTmp], { encoding: 'utf8' });
if (ln.status === 0 && fs.existsSync(lnTmp)) { fs.copyFileSync(lnTmp, outWav); fs.rmSync(lnTmp, { force: true }); }
else console.warn('loudnorm pass skipped:', ln.stderr);
fs.rmSync(tmpMid, { force: true });
fs.rmSync(tmpWav, { force: true });
console.log(`${path.basename(outWav)} written: ${DURATION}s, ${NOTES.length} notes, peak ${peak.toFixed(3)}`);
