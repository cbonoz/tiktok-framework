// Merry-Go-Round of Life (Howl's Moving Castle) — original piano arrangement
// for the falling-keys visualizer. G minor, 3/4 waltz, rubato intro.
export const TITLE = 'Merry-Go-Round of Life';
export const ARTIST = 'Joe Hisaishi';
export const SUBTITLE = "Howl's Moving Castle";

export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 60;

export const LOW = 36;   // C2
export const HIGH = 84;  // C6
export const START = 1.4; // first note hits the keyboard at this time (s)

const SEMI = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
export function midi(name) {
  const m = /^([A-G])([#b]?)(-?\d)$/.exec(name);
  return SEMI[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0) + 12 * (parseInt(m[3], 10) + 1);
}
const N = midi;

// ------------------------------------------------------------------ chords
const CHORDS = {
  Gm: {
    bass: N('G2'), chord: [N('G3'), N('Bb3'), N('D4')],
    arp: ['G2', 'D3', 'G3', 'Bb3', 'D4', 'G4'].map(midi),
  },
  Cm7: {
    bass: N('C3'), chord: [N('G3'), N('Bb3'), N('Eb4')],
    arp: ['C3', 'G3', 'C4', 'Eb4', 'G4', 'Bb4'].map(midi),
  },
  F7: {
    bass: N('F2'), chord: [N('A3'), N('C4'), N('Eb4')],
    arp: ['F2', 'C3', 'F3', 'A3', 'C4', 'Eb4'].map(midi),
  },
  Bb: {
    bass: N('Bb2'), chord: [N('F3'), N('Bb3'), N('D4')],
    arp: ['Bb2', 'F3', 'Bb3', 'D4', 'F4', 'Bb4'].map(midi),
  },
  Eb: {
    bass: N('Eb2'), chord: [N('G3'), N('Bb3'), N('Eb4')],
    arp: ['Eb2', 'Bb2', 'Eb3', 'G3', 'Bb3', 'Eb4'].map(midi),
  },
  Am7b5: {
    bass: N('A2'), chord: [N('G3'), N('C4'), N('Eb4')],
    arp: ['A2', 'E3', 'A3', 'C4', 'Eb4', 'G4'].map(midi),
  },
  D7: {
    bass: N('D2'), chord: [N('F#3'), N('A3'), N('C4')],
    arp: ['D2', 'A2', 'D3', 'F#3', 'A3', 'C4'].map(midi),
  },
};

// ------------------------------------------------------------------- form
// Each bar: { chord, bpm, lh: 'arp'|'waltz'|'waltzFull'|'roll', rh: [[note, beat, dur], ...] }
const bars = [];

// Intro (music-box rubato)
bars.push({ section: 'intro', chord: 'Gm', bpm: 86, lh: 'arp', vel: 0.42, rh: [['D4', 0, 0.5], ['G4', 0.5, 0.5], ['Bb4', 1, 0.5], ['D5', 1.5, 1.5]], rhVel: 0.7 });
bars.push({ section: 'intro', chord: 'Cm7', bpm: 86, lh: 'arp', vel: 0.42, rh: [['C5', 0, 1], ['Bb4', 1, 1], ['A4', 2, 1]], rhVel: 0.7 });
bars.push({ section: 'intro', chord: 'D7', bpm: 84, lh: 'arp', vel: 0.42, rh: [['Bb4', 0, 1], ['A4', 1, 0.5], ['F#4', 1.5, 0.5], ['A4', 2, 1]], rhVel: 0.7 });
bars.push({ section: 'intro', chord: 'Gm', bpm: 74, lh: 'arp', vel: 0.38, rh: [['G4', 0, 2.5]], rhVel: 0.65, pause: 0.35 });

const A1_CH = ['Gm', 'Cm7', 'F7', 'Bb', 'Eb', 'Am7b5', 'D7', 'Gm'];
// Build bars explicitly from per-bar melody arrays.
const CHORD_SEQ = ['Gm', 'Cm7', 'F7', 'Bb', 'Eb', 'Am7b5', 'D7', 'Gm'];
function melodyBars(melody, chords) {
  // melody: flat list with absolute beats across bars; split into bars at 3-beat boundaries
  const perBar = chords.map(() => []);
  for (const [p, beatAbs, d] of melody) {
    const bi = Math.floor(beatAbs / 3 + 1e-6);
    const b = beatAbs - bi * 3;
    perBar[bi].push([p, b, d]);
  }
  return perBar;
}

function flat(melody) {
  // input is list of bars, each a list of [pitch, beat, dur] -> absolute beats
  const out = [];
  melody.forEach((bar, bi) => {
    for (const [p, b, d] of bar) out.push([p, bi * 3 + b, d]);
  });
  return out;
}

function sectionBars({ section, melodyBarsList, chords, bpm, bpmLast, lh, vel, rhVel, lastPause = 0 }) {
  const flatMel = flat(melodyBarsList);
  const perBar = melodyBars(flatMel, chords);
  perBar.forEach((barNotes, i) => {
    const isLast = i === perBar.length - 1;
    bars.push({
      section, chord: chords[i],
      bpm: isLast && bpmLast ? bpmLast : bpm,
      lh, vel, rhVel,
      rh: barNotes,
      pause: isLast ? lastPause : 0,
    });
  });
}

// A1 — main waltz (LH: bass + chord, RH melody)
sectionBars({
  section: 'A1', melodyBarsList: [
    [['D4', 0, 0.5], ['G4', 0.5, 0.5], ['Bb4', 1, 0.5], ['D5', 1.5, 1.5]],
    [['C5', 0, 1], ['Bb4', 1, 1], ['A4', 2, 0.75], ['Bb4', 2.75, 0.25]],
    [['C5', 0, 0.5], ['A4', 0.5, 0.5], ['C5', 1, 0.5], ['Eb5', 1.5, 1.5]],
    [['D5', 0, 1.5], ['C5', 1.5, 0.5], ['Bb4', 2, 0.5], ['C5', 2.5, 0.5]],
    [['D5', 0, 1], ['C5', 1, 1], ['Bb4', 2, 1]],
    [['A4', 0, 0.5], ['G4', 0.5, 0.5], ['F#4', 1, 0.5], ['A4', 1.5, 1.5]],
    [['D5', 0, 1], ['C5', 1, 1], ['A4', 2, 0.5], ['F#4', 2.5, 0.5]],
    [['G4', 0, 2.0], ['D4', 2.75, 0.25]],
  ],
  chords: CHORD_SEQ, bpm: 126, lh: 'waltz', vel: 0.62, rhVel: 0.86,
});

// A2 — sweeping arpeggios
sectionBars({
  section: 'A2', melodyBarsList: [
    [['D4', 0, 0.5], ['G4', 0.5, 0.5], ['Bb4', 1, 0.5], ['D5', 1.5, 1.5]],
    [['C5', 0, 1], ['Bb4', 1, 1], ['A4', 2, 0.75], ['Bb4', 2.75, 0.25]],
    [['C5', 0, 0.5], ['A4', 0.5, 0.5], ['C5', 1, 0.5], ['Eb5', 1.5, 1.5]],
    [['D5', 0, 1.5], ['C5', 1.5, 0.5], ['Bb4', 2, 0.5], ['C5', 2.5, 0.5]],
    [['D5', 0, 1], ['C5', 1, 1], ['Bb4', 2, 1]],
    [['A4', 0, 0.5], ['G4', 0.5, 0.5], ['F#4', 1, 0.5], ['A4', 1.5, 0.5], ['C5', 2, 1]],
    [['D5', 0, 0.5], ['C5', 0.5, 0.5], ['A4', 1, 0.5], ['F#4', 1.5, 0.5], ['A4', 2, 1]],
    [['G4', 0, 2.5]],
  ],
  chords: CHORD_SEQ, bpm: 132, lh: 'arp', vel: 0.56, rhVel: 0.88,
});

// B — soaring lift
sectionBars({
  section: 'B', melodyBarsList: [
    [['Bb4', 0, 0.5], ['D5', 0.5, 0.5], ['G5', 1, 2]],
    [['G5', 0, 1], ['F5', 1, 0.5], ['Eb5', 1.5, 0.5], ['D5', 2, 1]],
    [['C5', 0, 0.5], ['Eb5', 0.5, 0.5], ['F5', 1, 2]],
    [['F5', 0, 1], ['Eb5', 1, 0.5], ['D5', 1.5, 0.5], ['C5', 2, 1]],
    [['Bb4', 0, 0.5], ['D5', 0.5, 0.5], ['Eb5', 1, 1], ['G5', 2, 1]],
    [['C5', 0, 0.5], ['Eb5', 0.5, 0.5], ['G5', 1, 1], ['Eb5', 2, 1]],
    [['D5', 0, 0.5], ['C5', 0.5, 0.5], ['A4', 1, 0.5], ['F#4', 1.5, 0.5], ['A4', 2, 1]],
    [['G4', 0, 1], ['D5', 1, 0.5], ['G5', 1.5, 1.5]],
  ],
  chords: CHORD_SEQ, bpm: 136, lh: 'waltzFull', vel: 0.72, rhVel: 0.95,
});

// A3 — full return with sweeping arpeggios
sectionBars({
  section: 'A3', melodyBarsList: [
    [['D4', 0, 0.5], ['G4', 0.5, 0.5], ['Bb4', 1, 0.5], ['D5', 1.5, 1.5]],
    [['C5', 0, 1], ['Bb4', 1, 1], ['A4', 2, 0.75], ['Bb4', 2.75, 0.25]],
    [['C5', 0, 0.5], ['A4', 0.5, 0.5], ['C5', 1, 0.5], ['Eb5', 1.5, 1.5]],
    [['D5', 0, 1.5], ['C5', 1.5, 0.5], ['Bb4', 2, 0.5], ['C5', 2.5, 0.5]],
    [['D5', 0, 1], ['C5', 1, 1], ['Bb4', 2, 1]],
    [['A4', 0, 0.5], ['G4', 0.5, 0.5], ['F#4', 1, 0.5], ['A4', 1.5, 0.5], ['C5', 2, 1]],
    [['D5', 0, 0.5], ['C5', 0.5, 0.5], ['A4', 1, 0.5], ['F#4', 1.5, 0.5], ['A4', 2, 1]],
    [['G4', 0, 2.5]],
  ],
  chords: CHORD_SEQ, bpm: 132, lh: 'arp', vel: 0.66, rhVel: 0.92,
});

// Outro — slowing down, final rolled chord
bars.push({
  section: 'outro', chord: 'Gm', bpm: 82, lh: 'arp', vel: 0.5, rhVel: 0.78,
  rh: [['Bb4', 0, 0.5], ['D5', 0.5, 0.5], ['G5', 1, 2.5]],
});
bars.push({
  section: 'outro', chord: 'Gm', bpm: 72, lh: 'roll', vel: 0.62, rhVel: 0.8,
  rh: [['G5', 0.25, 3.0]],
  pause: 0,
});

// ------------------------------------------------------------- events
export const NOTES = [];
let time = START;
let pedal = 0; // count of notes to extend with pedal? handled per-bar
for (const bar of bars) {
  const beatSec = 60 / bar.bpm;
  const ch = CHORDS[bar.chord];
  const push = (beat, durBeats, ringSec, m, hand, vel) => {
    const t = time + beat * beatSec;
    const dur = durBeats * beatSec;
    NOTES.push({
      t, dur: Math.max(dur, 0.08),
      ring: Math.max(ringSec, 0.12),
      midi: m, hand, vel,
      section: bar.section,
    });
  };
  const barSec = 3 * beatSec;
  // ---- left hand
  if (bar.lh === 'arp') {
    ch.arp.forEach((m, k) => {
      const beat = k * 0.5;
      const ring = Math.min((3 - beat) * beatSec + 0.35, 1.9);
      push(beat, 0.5, ring, m, 'L', bar.vel * (k === 0 ? 0.95 : 0.82));
    });
  } else if (bar.lh === 'waltz' || bar.lh === 'waltzFull') {
    push(0, 1.0, Math.min(barSec * 0.75, 1.6), ch.bass, 'L', bar.vel);
    if (bar.lh === 'waltzFull') {
      push(0, 1.0, Math.min(barSec * 0.75, 1.6), ch.bass + 12, 'L', bar.vel * 0.7);
    }
    for (const beat of [1, 2]) {
      for (const m of ch.chord) push(beat, 0.55, 1.0, m, 'L', bar.vel * 0.78);
    }
  } else if (bar.lh === 'roll') {
    const rollNotes = [...ch.arp, ch.arp[1] + 12];
    rollNotes.forEach((m, k) => {
      const beat = k * 0.07;
      push(beat + 0.0, 3.0, Math.min(barSec + 1.8, 5.5), m, 'L', bar.vel * (k === 0 ? 1.0 : 0.8));
    });
  }
  // ---- right hand
  for (const [pitch, beat, durB] of bar.rh) {
    const m = midi(pitch);
    push(beat, durB, durB * beatSec + 0.45, m, 'R', bar.rhVel);
  }
  time += barSec + (bar.pause || 0);
}

NOTES.sort((a, b) => a.t - b.t);

export const END_OF_MUSIC = Math.max(...NOTES.map(n => n.t + n.ring));
export const DURATION = Math.max(END_OF_MUSIC + 2.2, time + 2.4);

// Handy section markers (for debugging)
export const SECTION_TIMES = [];
{
  let last = null;
  for (const n of NOTES) {
    if (n.section !== last) { SECTION_TIMES.push({ section: n.section, t: n.t }); last = n.section; }
  }
}

// Note-name helpers (flats for black keys, as in the reference video)
const NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];
export function noteName(m) { return NAMES[((m % 12) + 12) % 12]; }
export function isBlack(m) { return [1, 3, 6, 8, 10].includes(((m % 12) + 12) % 12); }
