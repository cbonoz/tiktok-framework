// Timed lyric-translation chart — Bella Ciao (Traditional Italian folk song,
// public-domain lyrics/melody). Audio: archive.org item bellaciao_201912
// (BellaCiao.mp3, 126.7s), 0–70s segment, used as the video soundtrack.
// Line timings measured from that recording with whisper (small model).
export const SONG = 'Bella Ciao';
export const ARTIST = 'Traditional Italian folk song';
export const SOURCE_LANG = 'Italian';
export const TARGET_LANG = 'English';
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 30;
export const OUTPUT = 'translation-bella-ciao.mp4';
export const DURATION = 70.0;

export const LINES = [
  { start: 0.0, end: 5.0, text: 'Sta mattina mi sono alzato', translation: 'This morning I got up' },
  { start: 5.0, end: 9.0, text: 'O bella ciao, bella ciao, bella ciao, ciao, ciao, ciao', translation: 'Oh goodbye beautiful, goodbye beautiful, goodbye beautiful, bye, bye, bye' },
  { start: 9.0, end: 13.0, text: 'Sta mattina mi sono alzato', translation: 'This morning I got up' },
  { start: 13.0, end: 17.0, text: "E ho trovato l'invasor", translation: 'And I found the invader' },
  { start: 17.0, end: 21.0, text: 'O partigiano, portami via', translation: 'Oh partisan, take me with you' },
  { start: 21.0, end: 25.0, text: 'O bella ciao, bella ciao, bella ciao, ciao, ciao, ciao', translation: 'Oh goodbye beautiful, goodbye beautiful, goodbye beautiful, bye, bye, bye' },
  { start: 25.0, end: 29.0, text: 'O partigiano, portami via', translation: 'Oh partisan, take me with you' },
  { start: 29.0, end: 35.0, text: 'Ché mi sento di morir', translation: "For I feel I'm going to die" },
  { start: 35.0, end: 40.0, text: 'E se io muoio da partigiano', translation: 'And if I die as a partisan' },
  { start: 40.0, end: 44.0, text: 'O bella ciao, bella ciao, bella ciao, ciao, ciao, ciao', translation: 'Oh goodbye beautiful, goodbye beautiful, goodbye beautiful, bye, bye, bye' },
  { start: 44.0, end: 48.0, text: 'E se muoio da partigiano', translation: 'And if I die as a partisan' },
  { start: 48.0, end: 52.0, text: 'Tu mi devi seppellir', translation: 'You must bury me' },
  { start: 52.0, end: 56.0, text: 'E seppellirmi su la montagna', translation: 'And bury me up on the mountain' },
  { start: 56.0, end: 60.5, text: 'O bella ciao, bella ciao, bella ciao, ciao, ciao, ciao', translation: 'Oh goodbye beautiful, goodbye beautiful, goodbye beautiful, bye, bye, bye' },
  { start: 60.5, end: 65.0, text: 'E seppellirmi su la montagna', translation: 'And bury me up on the mountain' },
  { start: 65.0, end: 69.5, text: "Sotto l'ombra di un bel fior", translation: 'Under the shade of a beautiful flower' },
];
