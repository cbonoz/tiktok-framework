# Seven Nation Army — note-by-note visualizer

A 60s, 1080×1920, 30fps TikTok-style video in the style of @thenotebounce's
*Hotel California* breakdown: a 3D bass neck, animated finger, highlighted
string, scrolling tab and a synthesized octave-down fuzz bass + drums.

See the [root README](../README.md) for the posting ledger, quick start, and
roadmap ideas.

Output: `seven-nation-army.mp4`

## Rebuild

```bash
npm install
node scripts/build_audio.mjs        # writes audio.wav (synthesized bass + drums)
node scripts/render.mjs --full      # renders frames in headless Chrome -> mp4
```

Preview helpers:

```bash
node scripts/render.mjs --preview 10.66   # single still -> preview_<t>.png
node scripts/render.mjs --sheet           # 9-up contact sheet -> sheet.png
```

## Files

- `chart.mjs` — tempo (124 BPM), riff patterns, loop order, drum pattern.
- `scripts/build_audio.mjs` — pure-JS synth: driven saw/pulse bass with sub,
  kick, snare, hats; writes `audio.wav`.
- `index.html` — dark navy stage, scrolling tab overlay, title typography.
- `src/scene.js` — Three.js guitar (fretboard, frets, inlays, headstock,
  pegs, strings, 3D fret numbers), marker + ghost trail, glow/ring, lighting,
  camera drift, deterministic `renderAt(t)` entry point.
- `scripts/render.mjs` — static server + playwright-core (system Chrome),
  frame capture and ffmpeg encode/mux.

## Notes

- The bass in the original is an octave-down guitar, so pitches are
  synthesized at E2/G2/D2/C2/B1 (A-string frets 7,7,10,7,5,3,2).
- Arrangement: 15 two-bar loops (main riff, chorus variant, E-string bridge)
  with drums entering on loop 3, ending on a held E.
- Everything is original/synthesized — no copyrighted audio or footage is used.
