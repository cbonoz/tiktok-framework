// DEMO chart — Santa Lucia (Neapolitan song, Teodoro Cottrau, 1849; public domain).
// Audio: Tito Schipa, 1922 78rpm (archive.org item
// 78_santa-lucia-daylight-is-waning_tito-schipa-gaetano-braga_gbia0190919a),
// 16.0–86.0s segment. Timings measured from that recording with whisper
// (small, Italian). Rendered via:
//   CHART=demo/santa-lucia.chart.mjs AUDIO=demo/santa-lucia.wav OUT=demo-santa-lucia.mp4
//   node scripts/render.mjs --full
export const SONG = 'Santa Lucia';
export const ARTIST = 'Tito Schipa (1922) — Teodoro Cottrau, 1849';
export const SOURCE_LANG = 'Italian';
export const TARGET_LANG = 'English';
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 30;
export const OUTPUT = 'demo-santa-lucia.mp4';
export const DURATION = 70.0;

// Timings are relative to the 70s cut (recording 16.0–86.0s).
export const LINES = [
  { start: 0.7, end: 6.0, text: "Sul mare luccica l'astro d'argento", translation: 'The silver star shines on the sea' },
  { start: 6.0, end: 12.0, text: "Placida è l'onda, prospero è il vento", translation: 'Calm is the wave, fair is the wind' },
  { start: 12.0, end: 18.0, text: "Sul mare luccica l'astro d'argento", translation: 'The silver star shines on the sea' },
  { start: 18.0, end: 24.0, text: "Placida è l'onda, prospero è il vento", translation: 'Calm is the wave, fair is the wind' },
  { start: 24.0, end: 31.0, text: "Venite all'agile barchetta mia", translation: 'Come to my nimble little boat' },
  { start: 31.0, end: 37.0, text: 'Santa Lucia! Santa Lucia!', translation: 'Santa Lucia! Santa Lucia!' },
  { start: 37.0, end: 44.0, text: "Venite all'agile barchetta mia", translation: 'Come to my nimble little boat' },
  { start: 44.0, end: 52.0, text: 'Santa Lucia! Santa Lucia!', translation: 'Santa Lucia! Santa Lucia!' },
  { start: 58.0, end: 64.0, text: 'Con questo zeffiro così soave', translation: 'With this breeze so gentle' },
  { start: 64.0, end: 70.0, text: "Oh, com'è bello star sulla nave!", translation: 'Oh, how beautiful to be on the boat!' },
];
