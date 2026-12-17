# tiktok-framework

Music visualizer videos rendered from code (no stock footage, no editor).

| Folder | Format | Songs | Outputs |
|---|---|---|---|
| `guitar/` | 3D note-by-note bass guitar breakdown (Three.js) | Seven Nation Army — The White Stripes | `guitar/seven-nation-army.mp4` |
| `piano/` | Falling-keys piano visualizer (Canvas 2D, 60fps) | Merry-Go-Round of Life — Joe Hisaishi; Clair de Lune — Debussy | `piano/merry-go-round-of-life.mp4`, `piano/clair-de-lune.mp4`, `piano/merry-go-round-of-life-bottom-up.mp4` |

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

# Piano — another song from a chart module
SONG=clair-de-lune node scripts/build_audio_sf.mjs
SONG=clair-de-lune node scripts/render.mjs --full
```

Requirements: Node 20+, FFmpeg, Google Chrome, FluidSynth (piano SFX only),
Python 3 + NumPy + Pillow (guitar project, only if you poke at reference tooling).

Generated audio (`audio*.wav`) and frame dumps are gitignored — rebuild them
from the checked-in charts, scripts and SoundFont.

## Credits / licenses

- Piano SoundFont: GeneralUser GS by S. Christian Collins (`piano/assets/GeneralUser-GS.sf2`).
- Clair de Lune MIDI: Mutopia Project (`piano/songs/clair-de-lune.mid`), composition public domain.
- All rendered audio is synthesized/rendered locally; no recordings are bundled.
