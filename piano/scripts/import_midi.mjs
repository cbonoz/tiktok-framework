// Converts a standard MIDI file (type 0/1) into a falling-keys chart module.
// Usage:
//   node scripts/import_midi.mjs --in songs/clair-de-lune.mid \
//     --out songs/clair-de-lune.mjs --title "Clair de Lune" --artist "Claude Debussy" \
//     --subtitle "Suite bergamasque" --max 62 --shift 0.8 --maxvis 1.0 --output clair-de-lune.mp4
import fs from 'node:fs';

const args = {};
for (let i = 2; i < process.argv.length; i += 2) args[process.argv[i].replace(/^--/, '')] = process.argv[i + 1];

const MIDI_IN = args.in;
const OUT = args.out;
const MAX_T = args.max ? parseFloat(args.max) : Infinity;
const SHIFT = args.shift ? parseFloat(args.shift) : 0;
const MAX_VIS = args.maxvis ? parseFloat(args.maxvis) : 1.0;
const MIN_VIS = 0.11;
const TAIL = args.tail ? parseFloat(args.tail) : 2.4;

const buf = fs.readFileSync(MIDI_IN);
const fmt = buf.readUInt16BE(8);
const ntr = buf.readUInt16BE(10);
const ppq = buf.readUInt16BE(12);

function readTracks() {
  let off = 14;
  const tracks = [];
  for (let t = 0; t < ntr; t++) {
    const id = buf.toString('ascii', off, off + 4);
    const len = buf.readUInt32BE(off + 4);
    off += 8;
    const end = off + len;
    let p = off, tick = 0, running = 0;
    const vlq = () => { let v = 0, b; do { b = buf[p++]; v = (v << 7) | (b & 0x7f); } while (b & 0x80); return v; };
    const evs = [];
    while (p < end) {
      tick += vlq();
      let b = buf[p];
      if (b & 0x80) { running = b; p++; } else b = running;
      if (b === 0xff) {
        const type = buf[p++]; const l = vlq(); const data = buf.subarray(p, p + l); p += l;
        evs.push({ tick, kind: 'meta', mtype: type, data: Buffer.from(data) });
      } else if (b === 0xf0 || b === 0xf7) {
        const l = vlq(); p += l;
      } else {
        const hi = b & 0xf0, ch = b & 0x0f;
        const d1 = buf[p++];
        const d2 = (hi === 0xc0 || hi === 0xd0) ? null : buf[p++];
        evs.push({ tick, kind: 'midi', hi, ch, d1, d2 });
      }
    }
    tracks.push({ id, evs });
    off = end;
  }
  return tracks;
}

const tracks = readTracks();
const tempos = [];
tracks.forEach((tr) => tr.evs.forEach((e) => {
  if (e.kind === 'meta' && e.mtype === 0x51) tempos.push({ tick: e.tick, us: (e.data[0] << 16) | (e.data[1] << 8) | e.data[2] });
}));
tempos.sort((a, b) => a.tick - b.tick);
if (!tempos.length) tempos.push({ tick: 0, us: 500000 });
function tickToSec(tk) {
  let sec = 0, prev = 0, cur = tempos[0].us;
  for (const t of tempos) {
    if (t.tick > tk) break;
    sec += (t.tick - prev) / ppq * (cur / 1e6);
    prev = t.tick; cur = t.us;
  }
  return sec + (tk - prev) / ppq * (cur / 1e6);
}

// collect notes per track, with active stacks per pitch
const trackNotes = tracks.map((tr) => {
  const notes = [];
  const active = new Map(); // pitch -> array of {tick, vel}
  for (const e of tr.evs) {
    if (e.kind !== 'midi') continue;
    if (e.hi === 0x90 && e.d2 > 0) {
      const k = e.d1;
      if (!active.has(k)) active.set(k, []);
      active.get(k).push({ tick: e.tick, vel: e.d2 });
    } else if (e.hi === 0x80 || (e.hi === 0x90 && e.d2 === 0)) {
      const stack = active.get(e.d1);
      if (stack && stack.length) {
        const n = stack.shift();
        const on = tickToSec(n.tick), off = tickToSec(e.tick);
        notes.push({ t: on, dur: Math.max(0.05, off - on), midi: e.d1, vel: n.vel });
      }
    }
  }
  return notes;
});

// Tracks with notes; assign hands: if 2 note tracks, track order = upper (R) / lower (L)
const noteTracks = trackNotes.map((notes, i) => ({ i, notes })).filter((t) => t.notes.length > 0);
let handFor = {};
if (noteTracks.length === 2) {
  // determine upper/lower by mean pitch
  const means = noteTracks.map((t) => t.notes.reduce((s, n) => s + n.midi, 0) / t.notes.length);
  const upper = means[0] >= means[1] ? noteTracks[0] : noteTracks[1];
  const lower = upper === noteTracks[0] ? noteTracks[1] : noteTracks[0];
  handFor[upper.i] = 'R'; handFor[lower.i] = 'L';
} else if (noteTracks.length === 1) {
  // single track: split by pitch relative to median
  handFor[noteTracks[0].i] = 'auto';
} else {
  throw new Error('no note tracks in MIDI');
}

const events = [];
noteTracks.forEach(({ i, notes }) => {
  for (const n of notes) {
    if (n.t >= MAX_T) continue;
    let hand = handFor[i];
    if (hand === 'auto') hand = n.midi >= 60 ? 'R' : 'L';
    events.push({ t: n.t + SHIFT, dur: n.dur, midi: n.midi, vel: n.vel / 127, hand });
  }
});
events.sort((a, b) => a.t - b.t || a.midi - b.midi);
if (!events.length) throw new Error('no notes in range');

const MIDI_MIN = Math.min(...events.map((e) => e.midi));
const MIDI_MAX = Math.max(...events.map((e) => e.midi));
let low = Math.max(21, Math.min(48, MIDI_MIN - 1));     // comfortable keyboard window
let high = Math.min(108, Math.max(84, MIDI_MAX + 1));
const isBlackKey = (m) => [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12);
while (low > 21 && isBlackKey(low)) low--;
while (high < 108 && isBlackKey(high)) high++;

const outNotes = events.map((e) => ({
  t: +e.t.toFixed(3),
  dur: +Math.min(Math.max(e.dur, MIN_VIS), MAX_VIS).toFixed(3),
  ring: +e.dur.toFixed(3),
  midi: e.midi,
  hand: e.hand,
  vel: +Math.min(1, Math.max(0.25, 0.45 + 0.55 * e.vel)).toFixed(3),
}));
const lastEnd = Math.max(...outNotes.map((n) => n.t + n.ring));
const duration = +(lastEnd + TAIL).toFixed(2);

const moduleSrc = `// Auto-generated by scripts/import_midi.mjs from ${MIDI_IN.split('/').pop()}
// ${args.title || ''} — ${args.artist || ''}
export const TITLE = ${JSON.stringify(args.title || 'Untitled')};
export const ARTIST = ${JSON.stringify(args.artist || '')};
export const SUBTITLE = ${JSON.stringify(args.subtitle || '')};
export const OUTPUT = ${JSON.stringify(args.output || 'video.mp4')};

export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 60;

export const LOW = ${low};   // ${['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'][low % 12]}${Math.floor(low / 12) - 1}
export const HIGH = ${high}; // ${['C','Db','D','Eb','E','F','Gb','G','Ab','A','Bb','B'][high % 12]}${Math.floor(high / 12) - 1}

export const DURATION = ${duration};

export const NOTES = ${JSON.stringify(outNotes)};

const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export function noteName(m) { return NAMES[((m % 12) + 12) % 12]; }
export function isBlack(m) { return [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12); }
`;
fs.writeFileSync(OUT, moduleSrc);
console.log(`wrote ${OUT}: ${outNotes.length} notes, range ${MIDI_MIN}..${MIDI_MAX}, keyboard ${low}..${high}, duration ${duration}s`);
