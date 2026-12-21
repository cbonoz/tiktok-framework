# tiktok-framework

Music visualizer videos rendered from code (no stock footage, no editor).

![Merry-Go-Round of Life — falling keys demo](docs/demo.gif)

## Videos

| Folder | Format | Song | Output |
|---|---|---|---|
| `piano/` | Falling-keys piano visualizer (Canvas 2D, 60fps) | Merry-Go-Round of Life — Joe Hisaishi | [`piano/merry-go-round-of-life.mp4`](piano/merry-go-round-of-life.mp4) |
| `piano/` | Falling-keys piano visualizer (Canvas 2D, 60fps) | Clair de Lune — Claude Debussy | [`piano/clair-de-lune.mp4`](piano/clair-de-lune.mp4) |
| `piano/` | Falling-keys piano visualizer (Canvas 2D, 60fps) | Nocturne Op. 9 No. 2 — Frédéric Chopin | [`piano/nocturne-op9-no2.mp4`](piano/nocturne-op9-no2.mp4) |
| `piano/` | Falling-keys piano visualizer (Canvas 2D, 60fps) | A Town With an Ocean View — Joe Hisaishi (Kiki's Delivery Service) | [`piano/town-with-an-ocean-view.mp4`](piano/town-with-an-ocean-view.mp4) |
| `piano/` | Falling-keys piano visualizer (Canvas 2D, 60fps) | Theme from Jurassic Park — John Williams | [`piano/jurassic-park-theme.mp4`](piano/jurassic-park-theme.mp4) |
| `piano/` | Falling-keys piano visualizer (Canvas 2D, 60fps) | Super Mario Bros. Theme — Koji Kondo | [`piano/super-mario-bros-theme.mp4`](piano/super-mario-bros-theme.mp4) |
| `piano/` | Archived earlier render (bars rose upward) | Merry-Go-Round of Life | [`piano/merry-go-round-of-life-bottom-up.mp4`](piano/merry-go-round-of-life-bottom-up.mp4) |
| `guitar/` | 3D note-by-note bass guitar breakdown (Three.js, 30fps) | Seven Nation Army — The White Stripes | [`guitar/seven-nation-army.mp4`](guitar/seven-nation-army.mp4) |

Each folder is self-contained with its own `README.md`, note chart, audio
builder, scene, and headless-Chrome + FFmpeg render pipeline.

## Quick start

```bash
# Guitar video
cd guitar && npm install
node scripts/build_audio.mjs
node scripts/render.mjs --full

# Piano — default song (Merry-Go-Round of Life)
cd piano && npm install
brew install fluid-synth            # sampled piano audio
node scripts/build_audio_sf.mjs
node scripts/render.mjs --full

# Piano — any song from a chart module
SONG=clair-de-lune node scripts/build_audio_sf.mjs
SONG=clair-de-lune node scripts/render.mjs --full

SONG=nocturne-op9-no2 node scripts/build_audio_sf.mjs
SONG=nocturne-op9-no2 node scripts/render.mjs --full

SONG=town-with-an-ocean-view node scripts/build_audio_sf.mjs
SONG=town-with-an-ocean-view node scripts/render.mjs --full

SONG=jurassic-park-theme node scripts/build_audio_sf.mjs
SONG=jurassic-park-theme node scripts/render.mjs --full

SONG=super-mario-bros-theme node scripts/build_audio_sf.mjs
SONG=super-mario-bros-theme node scripts/render.mjs --full
```

Requirements: Node 20+, FFmpeg, Google Chrome, FluidSynth (piano SFX only).

Generated audio (`audio*.wav`) and frame dumps are gitignored — rebuild them
from the checked-in charts, scripts and SoundFont. `docs/demo.gif` is a short
preview clip; the full videos are the MP4 files listed above.

## Credits / licenses

- Piano SoundFont: GeneralUser GS by S. Christian Collins (`piano/assets/GeneralUser-GS.sf2`).
- MIDI sources: Mutopia Project — Clair de Lune (Debussy, L75) and Nocturne Op. 9 No. 2 (Chopin, Op. 9 No. 2); A Town With an Ocean View MIDI arrangement by Kenzie Smith Piano (kenziesmithpiano.com). Jurassic Park theme MIDI from the Simplified Piano tutorials tutorial; Super Mario Bros. Theme piano MIDI from a free YouTube piano-cover tutorial. Compositions by Claude Debussy, Frédéric Chopin, Joe Hisaishi, John Williams and Koji Kondo.
- All rendered audio is synthesized/rendered locally; no recordings are bundled.

## Posting ledger

- [`POSTS.md`](POSTS.md) — what has been posted/scheduled to TikTok
  ([@notesandwaves](https://www.tiktok.com/@notesandwaves)) and which renders
  are still unused. Check it before making a video re-using a song.
- [`posts.json`](posts.json) — same data, machine-readable.
- `python3 scripts/check_post.py <slug|song|keyword>` — exits 1 if the
  song/slug is already posted or scheduled.
