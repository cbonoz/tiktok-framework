// Timed lyric-translation chart: each line pairs the original text with its
// English translation and a [start, end] window in seconds.
// Demo song: Frère Jacques (public domain). Audio built by scripts/build_demo_audio.py.
export const SONG = 'Frère Jacques';
export const ARTIST = 'Traditional (public domain)';
export const SOURCE_LANG = 'French';
export const TARGET_LANG = 'English';
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 30;
export const OUTPUT = 'demo-frere-jacques.mp4';
export const DURATION = 9.87;

export const LINES = [
  { start: 0.5, end: 2.26, text: "Fr\u00e8re Jacques, fr\u00e8re Jacques", translation: "Brother John, brother John" },
  { start: 2.61, end: 4.24, text: "Dormez-vous ? Dormez-vous ?", translation: "Are you sleeping? Are you sleeping?" },
  { start: 4.59, end: 6.91, text: "Sonnez les matines ! Sonnez les matines !", translation: "Ring the morning bells! Ring the morning bells!" },
  { start: 7.26, end: 9.07, text: "Ding ! Ding ! Dong !", translation: "Ding! Ding! Dong!" },
];
