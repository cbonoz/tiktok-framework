// "Learn it in 60 seconds" — Ode to Joy (Beethoven, public domain).
// A self-contained lesson chart: five white keys, five right-hand fingers,
// four two-bar steps with a pause after each, then the full tune at 120 BPM.
// The same data drives both the video timeline and the synthesized audio.

export const TITLE = 'Ode to Joy';
export const COMPOSER = 'Ludwig van Beethoven';
export const OUTPUT = 'learn-ode-to-joy.mp4';

export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 60;
export const DURATION = 60;

// Five white keys, left to right = thumb (1) to pinky (5).
// C4 (middle C) is midi 60. Every melody note below is one of these keys.
export const KEYS = [
  { name: 'C', midi: 60, finger: 1, fingerName: 'thumb',  color: '#FF7A6B', color2: '#FFB0A6' },
  { name: 'D', midi: 62, finger: 2, fingerName: 'index',  color: '#FFC857', color2: '#FFE29A' },
  { name: 'E', midi: 64, finger: 3, fingerName: 'middle', color: '#6FE7A6', color2: '#B2F7D0' },
  { name: 'F', midi: 65, finger: 4, fingerName: 'ring',   color: '#5AB8FF', color2: '#A6D8FF' },
  { name: 'G', midi: 67, finger: 5, fingerName: 'pinky',  color: '#C59BFF', color2: '#E1CAFF' },
];
export const FINGER_NAMES = ['thumb', 'index', 'middle', 'ring', 'pinky'];
export const KEY_BY_NAME = Object.fromEntries(KEYS.map((k) => [k.name, k]));

// ---------------------------------------------------------------- the tune
// Each bar is 4 beats. Input is [noteName, beats=1]. The whole main theme
// stays inside C position: no hand movement, no black keys, no left hand.
const chunk = (...bars) => bars.flatMap((bar) =>
  bar.map(([name, beats = 1]) => {
    const k = KEY_BY_NAME[name];
    return { name, beats, midi: k.midi, finger: k.finger };
  })
);

const count = (bars) => bars.flat(2).length;
const beatsOf = (notes) => notes.reduce((s, n) => s + n.beats, 0);

const BARS = {
  upToG: [['E'], ['E'], ['F'], ['G']],
  backDown: [['G'], ['F'], ['E'], ['D']],
  cde: [['C'], ['C'], ['D'], ['E']],
  firstEnd: [['E', 1.5], ['D', 0.5], ['D', 2]],
  lastEnd: [['D', 1.5], ['C', 0.5], ['C', 2]],
};

// Two bars per step. Steps 1 and 3 are the same climb; steps 2 and 4 share
// the first bar and differ only in the ending.
export const STEPS = [
  {
    id: 1,
    title: 'Up to G',
    hint: 'Start on E — finger 3. Climb to G, then walk back down.',
    notes: chunk(BARS.upToG, BARS.backDown),
  },
  {
    id: 2,
    title: 'The first ending',
    hint: 'End on D. It sounds like a question — we’ll answer it later.',
    notes: chunk(BARS.cde, BARS.firstEnd),
  },
  {
    id: 3,
    title: 'Again, smoother',
    hint: 'Same climb as step 1. Keep your hand still and let each finger do its job.',
    notes: chunk(BARS.upToG, BARS.backDown),
  },
  {
    id: 4,
    title: 'Home to C',
    hint: 'Same as step 2 — but this time finish on C. That’s the answer.',
    notes: chunk(BARS.cde, BARS.lastEnd),
  },
];

const FULL_NOTES = STEPS.flatMap((s) => s.notes);
const SCALE_NOTES = KEYS.map((k) => ({ name: k.name, beats: 1, midi: k.midi, finger: k.finger }));

// ---------------------------------------------------------------- timeline
export const PREVIEW_BPM = 126; // fast hook: first two bars
export const STEP_BPM = 88;     // slow enough to copy
export const FULL_BPM = 120;     // the real thing
export const STEP_PAUSE = 2.1;   // "your turn" countdown
export const SPAWN_LEAD = 2.05;  // seconds a note spends falling

const r3 = (x) => Math.round(x * 1000) / 1000;
const secs = (beats, bpm) => beats * 60 / bpm;

const PREVIEW_START = 0.45;
const PREVIEW_END = PREVIEW_START + secs(beatsOf(STEPS[0].notes), PREVIEW_BPM); // 4.26
const SETUP_START = r3(PREVIEW_END + 0.18); // 4.44
const SCALE_START = 4.75;
const SCALE_GAP = 0.34;
const SETUP_END = 7.5;

const STEP_START = 7.5;
const stepPlayLen = secs(8, STEP_BPM); // 5.4545s

let cursor = STEP_START;
const steps = STEPS.map((step, i) => {
  const start = r3(cursor);
  const playEnd = r3(cursor + stepPlayLen);
  const pauseEnd = r3(playEnd + STEP_PAUSE);
  cursor = pauseEnd;
  return { ...step, number: i + 1, start, playEnd, pauseEnd, total: stepPlayLen };
});

const FULL_START = r3(cursor + 0.55);
const FULL_END = r3(FULL_START + secs(beatsOf(FULL_NOTES), FULL_BPM));

export const TIMELINE = {
  preview: { start: PREVIEW_START, end: r3(PREVIEW_END), bpm: PREVIEW_BPM },
  setup: { start: SETUP_START, scaleStart: SCALE_START, end: SETUP_END, gap: SCALE_GAP },
  steps,
  full: { start: FULL_START, end: FULL_END, bpm: FULL_BPM },
  outro: { start: FULL_END, end: DURATION },
};

// ---------------------------------------------------------------- events
// Every scheduled melody note, in chronological order. `dur` is how long the
// key is held visually; `ring` is how long the piano tone is allowed to sound.
const scheduled = [];
let nextId = 1;

function schedule(notes, start, bpm, meta = {}) {
  const out = [];
  let t = start;
  notes.forEach((n, i) => {
    const dur = secs(n.beats, bpm);
    const isLast = i === notes.length - 1;
    const ringTail = meta.ringTail ?? 0.4;
    const finalTail = meta.finalTail ?? ringTail;
    const ev = {
      id: nextId++,
      name: n.name,
      midi: n.midi,
      finger: n.finger,
      beats: n.beats,
      t: r3(t),
      dur: r3(dur),
      ring: r3(dur + (isLast ? finalTail : ringTail)),
      vel: meta.vel ?? 0.78,
      kind: meta.kind,
      step: meta.step ?? 0,
      stepIndex: i,
      stepCount: notes.length,
      chunk: meta.chunk ?? 0,
    };
    t += dur;
    out.push(ev);
    scheduled.push(ev);
  });
  return out;
}

// Teaser: first two bars at 126 BPM.
const previewNotes = schedule(STEPS[0].notes, PREVIEW_START, PREVIEW_BPM, {
  kind: 'preview', vel: 0.86, ringTail: 0.55, finalTail: 1.1,
});

// Hand setup: C D E F G, one finger at a time. The visual scene does not draw
// falling tiles for these — they only light each key as its finger appears.
const setupNotes = [];
SCALE_NOTES.forEach((n, i) => {
  const ev = {
    id: nextId++,
    name: n.name,
    midi: n.midi,
    finger: n.finger,
    beats: 1,
    t: r3(SCALE_START + i * SCALE_GAP),
    dur: 0.3,
    ring: 1.05,
    vel: 0.62,
    kind: 'setup',
    step: 0,
    stepIndex: i,
    stepCount: SCALE_NOTES.length,
    chunk: 0,
  };
  setupNotes.push(ev);
  scheduled.push(ev);
});

// Four slow steps, each with its own "your turn" pause.
const stepNotes = [];
steps.forEach((step, i) => {
  stepNotes.push(...schedule(step.notes, step.start, STEP_BPM, {
    kind: 'lesson', step: step.number, vel: 0.78, ringTail: 0.42, finalTail: 1.05,
  }));
});

// Full performance at 120 BPM. `chunk` is the step number (0..3) this note
// belongs to, so the scene can highlight the current two-bar section.
const fullNotes = schedule(FULL_NOTES, FULL_START, FULL_BPM, {
  kind: 'full', vel: 0.86, ringTail: 0.5, finalTail: 2.2,
});
// Tag every full-tune note with the step it came from (the ending steps have
// seven notes, not eight, so simply dividing the index by 8 would drift).
{
  let at = 0;
  STEPS.forEach((step, s) => {
    step.notes.forEach(() => { fullNotes[at++].chunk = s; });
  });
  if (at !== fullNotes.length) throw new Error('full tune chunk tagging drifted');
}

// Make sure every step fills its two 4/4 bars.
for (const step of STEPS) {
  if (beatsOf(step.notes) !== 8) throw new Error(`step ${step.id}: expected 8 beats, got ${beatsOf(step.notes)}`);
}
if (count(STEPS.map((s) => s.notes)) !== count(FULL_NOTES)) throw new Error('full tune count mismatch');

export const NOTES = scheduled;

// Add a derived `fingerColorKey` for consumers that want a direct lookup.
export const noteColor = (finger) => KEYS[finger - 1].color;
