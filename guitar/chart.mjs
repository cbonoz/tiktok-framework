// Seven Nation Army — note chart shared by the audio synth and the renderer.
export const BPM = 124;
export const BEAT = 60 / BPM;
export const T0 = 0.9;           // first note starts here
export const LOOPS = 15;
export const LOOP = 8 * BEAT;    // 2 bars of 4/4
export const DURATION = T0 + LOOPS * LOOP + 1.6; // ~60.56s

export const FPS = 30;
export const WIDTH = 1080;
export const HEIGHT = 1920;

// 4-string bass, E A D G from low to high; pitches sit an octave below a
// standard bass to match the octave-down guitar tone of the original.
export const OPEN_FREQ = { E: 41.203, A: 55.0, D: 73.416, G: 98.0 };
export const OPEN_MIDI = { E: 28, A: 33, D: 38, G: 43 };

// Pattern entries: [beatInLoop, durationInBeats, string, fret]
const PATTERNS = {
  A: [
    [0, 1, 'A', 7],
    [1, 1, 'A', 7],
    [2, 1, 'A', 10],
    [3, 0.5, 'A', 7],
    [3.5, 0.5, 'A', 5],
    [4, 2, 'A', 3],
    [6, 2, 'A', 2],
  ],
  B: [
    [0, 1, 'A', 7],
    [1, 1, 'A', 7],
    [2, 1, 'A', 10],
    [3, 0.5, 'A', 7],
    [3.5, 0.5, 'A', 5],
    [4, 1, 'A', 3],
    [5, 1, 'A', 5],
    [6, 0.5, 'A', 3],
    [6.5, 1.5, 'A', 2],
  ],
  C: [
    ...Array.from({ length: 8 }, (_, i) => [i * 0.5, 0.5, 'E', 3]),
    ...Array.from({ length: 8 }, (_, i) => [4 + i * 0.5, 0.5, 'E', 5]),
  ],
};

export const ORDER = ['A', 'A', 'A', 'A', 'A', 'A', 'C', 'A', 'B', 'A', 'B', 'A', 'B', 'C', 'A'];

export const DRUM_START_LOOP = 2;

export const NOTES = [];
ORDER.forEach((name, i) => {
  for (const [b, d, str, fret] of PATTERNS[name]) {
    NOTES.push({
      t: T0 + i * LOOP + b * BEAT,
      dur: d * BEAT,
      string: str,
      fret,
      loop: i,
      pattern: name,
    });
  }
});

// Final held note
NOTES.push({
  t: T0 + LOOPS * LOOP,
  dur: 1.25 * BEAT,
  string: 'A',
  fret: 7,
  loop: LOOPS,
  pattern: 'END',
});
NOTES.sort((a, b) => a.t - b.t);

// Drums: list of {t, kind, gain}
export const DRUMS = [];
for (let i = DRUM_START_LOOP; i < LOOPS; i++) {
  const base = T0 + i * LOOP;
  for (let bar = 0; bar < 2; bar++) {
    const b0 = base + bar * 4 * BEAT;
    // kick on 1 and 3, snare on 2 and 4
    DRUMS.push({ t: b0 + 0 * BEAT, kind: 'kick', gain: 1.0 });
    DRUMS.push({ t: b0 + 2 * BEAT, kind: 'kick', gain: 0.9 });
    DRUMS.push({ t: b0 + 1 * BEAT, kind: 'snare', gain: 0.85 });
    DRUMS.push({ t: b0 + 3 * BEAT, kind: 'snare', gain: 0.85 });
    // eighth-note hats
    for (let e = 0; e < 8; e++) {
      const isOpen = e === 7 && bar === 1;
      DRUMS.push({
        t: b0 + e * 0.5 * BEAT,
        kind: 'hat',
        gain: e % 2 === 0 ? 0.55 : 0.32,
        open: isOpen,
      });
    }
  }
}
DRUMS.sort((a, b) => a.t - b.t);
