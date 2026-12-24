# Falling-keys piano visualizer

1080×1920, 60fps "falling keys" piano videos in the style of @keys.falling.
The framework is song-agnostic: a chart module describes the notes, a renderer
draws falling/burning note bars, a glowing keyboard and animated hands, and an
audio builder turns the same chart into piano audio.

See the [root README](../README.md) for the posting ledger, quick start, and
roadmap ideas.

## Outputs

| File | Song | Length | Audio |
|---|---|---|---|
| `merry-go-round-of-life.mp4` | Merry-Go-Round of Life — Joe Hisaishi | 63.4s | Sampled grand piano (FluidSynth) |
| `clair-de-lune.mp4` | Clair de Lune — Claude Debussy | 66.2s | Sampled grand piano (FluidSynth) |
| `nocturne-op9-no2.mp4` | Nocturne Op. 9 No. 2 — Frédéric Chopin | 85.5s | Sampled grand piano (FluidSynth) |
| `town-with-an-ocean-view.mp4` | A Town With an Ocean View — Joe Hisaishi (Kiki's Delivery Service) | 86.0s | Sampled grand piano (FluidSynth) |
| `jurassic-park-theme.mp4` | Theme from Jurassic Park — John Williams | 40.6s | Sampled grand piano (FluidSynth) |
| `super-mario-bros-theme.mp4` | Super Mario Bros. Theme — Koji Kondo (extended: full theme played twice) | 95.6s | Sampled grand piano (FluidSynth) |
| `merry-go-round-of-life-bottom-up.mp4` | Merry-Go-Round of Life (archived earlier render: bars emerged upward) | 63.4s | Additive synth |

## Rebuild

```bash
npm install
brew install fluid-synth            # for the sampled piano renderer

# Clair de Lune (MIDI-derived chart, sampled piano)
SONG=clair-de-lune node scripts/build_audio_sf.mjs
SONG=clair-de-lune node scripts/render.mjs --full

# Merry-Go-Round of Life (default chart, sampled piano)
node scripts/build_audio_sf.mjs
node scripts/render.mjs --full

# Nocturne Op. 9 No. 2 (Chopin, MIDI-derived chart, sampled piano)
SONG=nocturne-op9-no2 node scripts/build_audio_sf.mjs
SONG=nocturne-op9-no2 node scripts/render.mjs --full

# A Town With an Ocean View (Hisaishi / Kiki's Delivery Service, anime)
SONG=town-with-an-ocean-view node scripts/build_audio_sf.mjs
SONG=town-with-an-ocean-view node scripts/render.mjs --full

# Theme from Jurassic Park (John Williams, easy piano arrangement)
SONG=jurassic-park-theme node scripts/build_audio_sf.mjs
SONG=jurassic-park-theme node scripts/render.mjs --full

# Super Mario Bros. Theme (Koji Kondo, piano cover arrangement)
SONG=super-mario-bros-theme node scripts/build_audio_sf.mjs
SONG=super-mario-bros-theme node scripts/render.mjs --full
```

Preview helpers (add `SONG=<name>` for a non-default song):

```bash
node scripts/render.mjs --preview 27     # single still -> preview_27.png
node scripts/render.mjs --sheet          # 9-up contact sheet -> sheet.png
QRY="hands=0" node scripts/render.mjs --preview 27   # keyboard-only variant
```

## Explainer overlays

Env knobs (also query params on `index.html`, encoded by `render.mjs`):

| Env | Effect |
|---|---|
| `HOOK="Watch the left hand"` | Bold text pill near the top for the first seconds |
| `HOOKDUR=3.4` | Seconds the hook stays on screen |
| `CALLOUTS="8-14: The left hand keeps the pulse \| 14-20: Melody enters"` | Timed captions, fade in/out |
| `FOCUS=L` / `FOCUS=R` | Desaturates the other hand's bars and keys so one hand reads clearly |
| `REVEAL=14.0` | Quiz mode: hides the title card behind a `?` until this second, then fades the title in |

```bash
SONG=clair-de-lune HOOK="Watch the left hand carry the melody" FOCUS=L \
  node scripts/render.mjs --preview 1.4
```

Use the same env vars with `--full` to bake the overlays into the MP4.

## Project layout

- `chart.mjs` — default chart: Merry-Go-Round of Life (G minor, 3/4 waltz,
  rubato intro, tempo map 86→74→126→132→136→132→82→72 BPM, chord voicings,
  left-hand waltz/arpeggio/roll patterns, right-hand melody, keyboard C2–C6).
- `songs/clair-de-lune.mjs` — generated chart module for Clair de Lune
  (157 notes, 66.2s excerpt, keyboard C2–C6, `OUTPUT: "clair-de-lune.mp4"`).
- `songs/nocturne-op9-no2.mjs` — generated chart module for Chopin's Nocturne
  Op. 9 No. 2 (515 notes, 0–81s excerpt, keyboard G1–E6, 34 white keys).
- `songs/nocturne-op9-no2.mid` — source MIDI.
- `songs/town-with-an-ocean-view.mjs` — generated chart module for
  Hisaishi's A Town With an Ocean View (399 notes, 0–83.6s excerpt,
  keyboard C2–E6, 31 white keys; single-track MIDI split at C4).
- `songs/town-with-an-ocean-view.mid` — source MIDI.
- `songs/jurassic-park-theme.mjs` — generated chart module for the Jurassic
  Park theme (150 notes, 40.6s, keyboard E2–C6, 27 white keys; single-track
  MIDI split at C4, held notes up to 2.2s).
- `songs/jurassic-park-theme.mid` — source MIDI.
- `songs/super-mario-bros-theme.mjs` — generated chart module for the Super
  Mario Bros. Theme (800 notes, 95.6s = two full passes at +47.78s, keyboard
  F2–D6, 27 white keys; 2-track MIDI with upper/lower hands). The first pass
  alone was 400 notes / 47.8s, too short for the 60s minimum.
- `songs/super-mario-bros-theme.mid` — source MIDI.
- `songs/clair-de-lune.mid` — source MIDI from the Mutopia Project.
- `scripts/import_midi.mjs` — converts any MIDI file into a `songs/<name>.mjs`
  chart (upper/lower staff → R/L hands, duration caps, excerpt trimming).
- `scripts/build_audio_sf.mjs` — chart → MIDI → FluidSynth + GeneralUser GS
  SoundFont → loudness-normalized `audio.wav` / `audio-<song>.wav`
  (−14 LUFS target, −1.0 dBTP, 48 kHz, gentle reverb, 1.6s fade-out).
- `scripts/build_audio.mjs` — original pure-JS additive synth (soft felt-piano
  tone, no external deps). Used for the archived bottom-up render; can still be
  used for any song via `SONG=<name>`.
- `index.html` + `src/scene.js` — Canvas 2D renderer with deterministic
  `renderAt(t)`:
  - **Top-down falling bars** labelled with note names, coloured by hand
    (purple = left, green = right), with a soft pre-impact glow on the key.
  - **Burn-out**: on impact the bar's bottom pins to the keyboard and the bar
    shrinks into the key over the note's length with a white-hot burning front
    and rising embers; the key stays lit for the whole note then fades through
    a ~0.7s smouldering afterglow with release embers.
  - **Smooth hands**: hand anchor tracks are precomputed offline over the full
    timeline (zero-phase / look-ahead smoothing, zone separation so the hands
    don't collide) and drawn procedurally with per-finger press articulation,
    chord-span tilt, press bounce and soft shadow. A subtle additive glow is
    drawn over the hands so active keys stay visible.
  - **Scene polish**: drifting parallax star field, twinkling stars, cross
    sparkles, occasional shooting stars, nebula drift, vertical lane guides
    with C-octave labels, impact burst + ripple ring + sparks, title card with
    fade/slide-in and a thin progress line beneath the subtitle.
- `scripts/render.mjs` — static server + playwright-core (system Chrome),
  frame-by-frame JPEG capture, FFmpeg H.264/AAC encode.
- `assets/GeneralUser-GS.sf2` — GeneralUser GS SoundFont by S. Christian
  Collins (sampled acoustic grand piano, program 0).

## Adding/changing songs

Any `songs/<name>.mjs` module exporting the chart API works:
`TITLE`, `ARTIST`, `SUBTITLE`, `OUTPUT`, `WIDTH`, `HEIGHT`, `FPS`, `LOW`,
`HIGH`, `DURATION`, `NOTES` (`{t, dur, ring, midi, hand, vel}`), `noteName`,
`isBlack`; optional `FALL_SPEED`, `HAND_ALPHA`. Run with `SONG=<name>`.
`dur` is the visual/key/burn time, `ring` is the audio release time.

Regenerate the Clair de Lune chart from its MIDI:

```bash
node scripts/import_midi.mjs --in songs/clair-de-lune.mid \
  --out songs/clair-de-lune.mjs --title "Clair de Lune" \
  --artist "Claude Debussy" --subtitle "Suite bergamasque" \
  --max 62 --shift 0.8 --maxvis 1.8 --tail 2.4 --output clair-de-lune.mp4
```

The keyboard width adapts automatically: `LOW`/`HIGH` are snapped to white keys
and `WHITE_COUNT` is derived from the chart range (29 keys for
Merry-Go-Round / Clair de Lune, 34 for the Nocturne).

Nocturne chart command:

```bash
node scripts/import_midi.mjs --in songs/nocturne-op9-no2.mid \
  --out songs/nocturne-op9-no2.mjs --title "Nocturne Op. 9 No. 2" \
  --artist "Frédéric Chopin" --subtitle "Nocturne in E-flat major" \
  --max 81 --shift 0.8 --maxvis 1.8 --tail 2.4 --output nocturne-op9-no2.mp4
```

`--max` cuts the excerpt (seconds, original MIDI time), `--shift` adds lead-in,
`--maxvis` caps how long a held note's falling bar/key stays visible (audio
still rings for the full MIDI duration via `ring`).

## Arrangement (Merry-Go-Round of Life)

| Section | Bars | Tempo | Left hand | Notes |
|---|---|---|---|---|
| Intro | 4 | 86 → 74 | broken-chord arpeggios | music-box motif, ritardando |
| A1 | 8 | 126 | bass + waltz chords | main theme |
| A2 | 8 | 132 | sweeping 8th-note arpeggios | main theme, expanded cadence |
| B | 8 | 136 | full waltz (octave bass + chords) | soaring lift to G5 |
| A3 | 8 | 132 | sweeping arpeggios | full return |
| Outro | 2 | 82 → 72 | arpeggio, then rolled chord | slows to a held Gm chord |

All audio is generated from the charts — no recordings or copyrighted audio /
footage are bundled.
