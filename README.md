# tiktok-framework

Music visualizer videos rendered from code — no stock footage, no editor.

Every video is deterministic: a **chart** (notes, timing, hands) drives both the
synthesized audio and the rendered frames, so a chart can be re-rendered at any
resolution or re-cut without editing a timeline.

![Merry-Go-Round of Life — falling keys demo](docs/demo.gif)

## What's here

| Folder | Format | Song | Output |
|---|---|---|---|
| `piano/` | Falling-keys piano visualizer (Canvas 2D, 60fps) | Merry-Go-Round of Life — Joe Hisaishi | [`piano/merry-go-round-of-life.mp4`](piano/merry-go-round-of-life.mp4) |
| `piano/` | Falling-keys piano visualizer (Canvas 2D, 60fps) | Clair de Lune — Claude Debussy | [`piano/clair-de-lune.mp4`](piano/clair-de-lune.mp4) |
| `piano/` | Falling-keys piano visualizer (Canvas 2D, 60fps) | Nocturne Op. 9 No. 2 — Frédéric Chopin | [`piano/nocturne-op9-no2.mp4`](piano/nocturne-op9-no2.mp4) |
| `piano/` | Falling-keys piano visualizer (Canvas 2D, 60fps) | A Town With an Ocean View — Joe Hisaishi | [`piano/town-with-an-ocean-view.mp4`](piano/town-with-an-ocean-view.mp4) |
| `piano/` | Falling-keys piano visualizer (Canvas 2D, 60fps) | Theme from Jurassic Park — John Williams | [`piano/jurassic-park-theme.mp4`](piano/jurassic-park-theme.mp4) |
| `piano/` | Falling-keys piano visualizer (Canvas 2D, 60fps) | Super Mario Bros. Theme — Koji Kondo | [`piano/super-mario-bros-theme.mp4`](piano/super-mario-bros-theme.mp4) |
| `piano/` | Archived earlier render (bars rose upward) | Merry-Go-Round of Life | [`piano/merry-go-round-of-life-bottom-up.mp4`](piano/merry-go-round-of-life-bottom-up.mp4) |
| `variants/` | Short excerpt cuts (30s, auto-made from a posted render) | Clair de Lune (excerpt) | [`variants/clair-de-lune-excerpt-24.mp4`](variants/clair-de-lune-excerpt-24.mp4) |
| `guitar/` | 3D note-by-note bass breakdown (Three.js, 30fps) | Seven Nation Army — The White Stripes | [`guitar/seven-nation-army.mp4`](guitar/seven-nation-army.mp4) |
| `translation/` | Google-Translate-style lyric translation cut (Canvas 2D, 30fps) | Frère Jacques (French → English, public domain) | [`translation/demo-frere-jacques.mp4`](translation/demo-frere-jacques.mp4) |
| `slideshow/` | 8-slide editorial lesson deck → MP4 (Chrome + ffmpeg, 30fps) | The Devil's Interval — a music-theory lesson | [`slideshow/slideshow-devils-interval.mp4`](slideshow/slideshow-devils-interval.mp4) |
| `slideshow/` | Same format | The Four-Chord Loop — songwriting lesson | [`slideshow/slideshow-four-chords.mp4`](slideshow/slideshow-four-chords.mp4) |
| `nostalgia/` | One scene + one lowercase line + ambient piano, 14 s (PIL + ffmpeg, 30 fps) | "the cd player still says track 7" | [`nostalgia/nostalgia-cd-player-track-7.mp4`](nostalgia/nostalgia-cd-player-track-7.mp4) |

Each folder is self-contained with its own `README.md`, note chart, audio
builder, scene, and headless-Chrome + FFmpeg render pipeline.

## How the pipeline works

```mermaid
flowchart LR
  A[chart.mjs / songs/&lt;name&gt;.mjs<br/>notes: time, pitch, dur, hand] --> B[build_audio_sf.mjs<br/>chart → MIDI → FluidSynth]
  A --> C[index.html + src/scene.js<br/>Canvas 2D / Three.js]
  B --> D[headless Chrome frames<br/>60fps JPEGs]
  C --> D
  D --> E[FFmpeg<br/>H.264 + AAC → 1080x1920 MP4]
  E --> F[POSTS.md / posts.json<br/>posting ledger]
  F --> G[Buffer → TikTok]
```

- **One source of truth** — the chart. Audio is rendered from the same notes
  the visualizer draws, so sound and picture cannot drift.
- **No recordings are bundled** — all audio is synthesized (FluidSynth +
  SoundFont for piano, pure-JS synth for bass/percussion).

## Repository layout

```
piano/                    falling-keys piano visualizer
  chart.mjs               default hand-written chart (Merry-Go-Round of Life)
  songs/<name>.mjs        generated charts (imported from MIDI)
  songs/<name>.mid        source MIDI files
  scripts/import_midi.mjs MIDI → chart module
  scripts/build_audio_sf.mjs  chart → audio via FluidSynth
  scripts/render.mjs      headless Chrome frame capture + FFmpeg encode
  src/scene.js            Canvas 2D scene (bars, keyboard, procedural hands)
  index.html              scene host page
guitar/                   3D bass-guitar breakdown (Three.js)
  chart.mjs               hand-written riff chart (patterns, loop order, drums)
  scripts/build_audio.mjs pure-JS synth bass + drums
  scripts/render.mjs      30fps render
  src/scene.js             Three.js neck, fretboard, marker, tab overlay
variants/                 short excerpt cuts made from posted renders
translation/              lyric translation cuts (Google-Translate-style split screen)
  chart.mjs               SOURCE_LANG/TARGET_LANG + LINES [{start,end,text,translation}]
  src/scene.js            white input panel (original) + grey output panel (English)
  scripts/render.mjs      30fps render; audio from audio.wav (silent if absent); CHART= for alt charts
  scripts/fetch_audio.py  original track -> audio.wav (file/URL/yt-dlp, cut, -14 LUFS)
  scripts/build_demo_audio.py  optional TTS demo audio + timing sync (credit-guarded)
slideshow/                9:16 editorial lesson cards -> MP4 (lesson / theory format)
  template.html           1080x1920 slide template (dark stat-card style, progress dots)
  lessons/<slug>.json     8-slide lesson: cover + 6 points + outro, with sources
  scripts/build_slideshow.py  lesson JSON -> Chrome PNGs -> ffmpeg MP4 (+ ElevenLabs music or synth bed)
  scripts/gen_music.py    ElevenLabs Music -> audio/<slug>.mp3 (prompt from lesson JSON)
  audio/<slug>.mp3        generated background track (kept locally, one per lesson)
nostalgia/               single-scene "one line" videos (64 s, 30 fps)
  concepts.json           single-use idea ledger (line + scene + mood + anchor; 10–24 s)
  scripts/build_nostalgia.py  concept -> 1080x1920 MP4 (claims the idea)
  scripts/scenes.py       10 procedural scenes + lowercase text overlay
  scripts/audio.py        felt piano + pad + reverb + tape wow + textures
  scripts/film.py         warm filmic grade / bloom / grain
  scripts/series.py       series planner (monthly wishes, last days)
  scripts/footage.py      fetch/cache CC0/CC BY nature clips (footage.json; cache gitignored)
  scripts/quotes.py       quote logic v2: rubric + line lint + draft ideas
  footage.json            curated real-footage registry (license + author + page)
  README.md               concept schema, dedupe rules, commands
docs/demo.gif             preview clip
POSTS.md, posts.json      posting ledger (see below)
scripts/check_post.py     ledger lookup helper
```

## Quick start

Requirements: **Node 20+**, **FFmpeg** (with `ffprobe`), **Google Chrome**, and
**FluidSynth** for piano audio (`brew install fluid-synth`).

Each folder has its own `node_modules`; run the steps from inside the folder.

```bash
# Guitar video (fast, pure-JS synth, no FluidSynth needed)
cd guitar
npm install
node scripts/build_audio.mjs
node scripts/render.mjs --full

# Piano — default song (Merry-Go-Round of Life); FluidSynth required
cd ../piano
npm install
node scripts/build_audio_sf.mjs
node scripts/render.mjs --full

# Piano — any song from a chart module
SONG=clair-de-lune      node scripts/build_audio_sf.mjs && SONG=clair-de-lune      node scripts/render.mjs --full
SONG=nocturne-op9-no2   node scripts/build_audio_sf.mjs && SONG=nocturne-op9-no2   node scripts/render.mjs --full
SONG=town-with-an-ocean-view node scripts/build_audio_sf.mjs && SONG=town-with-an-ocean-view node scripts/render.mjs --full
SONG=jurassic-park-theme node scripts/build_audio_sf.mjs && SONG=jurassic-park-theme node scripts/render.mjs --full
SONG=super-mario-bros-theme node scripts/build_audio_sf.mjs && SONG=super-mario-bros-theme node scripts/render.mjs --full
```

Preview helpers (no full render):

```bash
node scripts/render.mjs --preview 27     # one still → preview_27.png
node scripts/render.mjs --sheet          # 9-up contact sheet → sheet.png
QRY="hands=0" node scripts/render.mjs --preview 27   # keyboard-only variant (no hands)
```

Generated audio (`audio*.wav`) and frame dumps are gitignored — rebuild them
from the checked-in charts, scripts and SoundFont. `docs/demo.gif` is a short
preview clip; the full videos are the MP4 files listed above.

## Adding a new piano song

1. Drop a MIDI file in `piano/songs/<name>.mid` (single-track or 2-track).
2. Import it into a chart module:
   ```bash
   cd piano
   node scripts/import_midi.mjs --in songs/<name>.mid --out songs/<name>.mjs \
     --title "Song Title" --artist "Composer" --subtitle "Album / Opus" \
     --max 60 --shift 0.8 --maxvis 1.8 --tail 2.4 --output <name>.mp4
   ```
   `--max` = excerpt length in seconds, `--shift` = lead-in, `--maxvis` = how
   long a held note's bar stays visible.
3. Build audio and render: `SONG=<name> node scripts/build_audio_sf.mjs && SONG=<name> node scripts/render.mjs --full`.
4. Add a caption for the slug in the posting ledger's caption bank (outside
   this repo) before scheduling.

The chart contract is documented in [`piano/README.md`](piano/README.md).

## Adding a new guitar song

The guitar scene is hand-authored per riff: copy `guitar/chart.mjs`, change
`BPM`, `PATTERNS` (each entry `[beatInLoop, durationInBeats, string, fret]`),
`ORDER` and `DRUM_START_LOOP`. The audio synth and the 3D renderer both read
from it. See [`guitar/README.md`](guitar/README.md).

## Original studies (composed from code)

`piano/scripts/compose_study.mjs` writes a brand-new short piano study as a
chart module — no MIDI, no sourced melody. A seeded generator picks a key and
mode, a 4-chord progression (`i–VI–III–VII` or `I–V–vi–IV`), a waltz left hand
and a diatonic right-hand melody that resolves on the tonic.

```bash
cd piano
node scripts/compose_study.mjs --seed 1 --out songs/original-study-1.mjs --title "Study No. 1"
SONG=original-study-1 node scripts/build_audio_sf.mjs
SONG=original-study-1 node scripts/render.mjs --full
```

The result follows the same chart contract, so `SONG=original-study-1` works
with all preview/render helpers. Output is deterministic per `--seed`; pick a
new seed for a new piece.

## Explainer overlays ("Sound, explained" mode)

The piano scene can burn in a hook line, timed callouts, and a one-hand focus so
the same render doubles as a short explainer clip:

```bash
cd piano
# hook text for the first seconds + dim the right hand
HOOK="Watch the left hand carry the melody" FOCUS=L \
  SONG=clair-de-lune node scripts/render.mjs --preview 1.4

# timed callouts (start-end: text, pipe separated)
CALLOUTS="8-14: The left hand keeps the pulse | 14-20: Melody enters up top" FOCUS=L \
  SONG=clair-de-lune node scripts/render.mjs --preview 9
```

| Env | Query param | Effect |
|---|---|---|
| `HOOK` | `hook` | Bold pill text, top-centre, shown from 0.1s for `HOOKDUR` seconds |
| `HOOKDUR` | `hookdur` | Hook duration in seconds (default 3.4) |
| `CALLOUTS` | `callouts` | `start-end: text` entries separated by `|`, fade in/out |
| `FOCUS` | `focus` | `L` or `R` — desaturates the other hand's bars/keys |
| `REVEAL` | `reveal` | Quiz mode: hide the title card behind a `?` until this second, then fade the answer in |
| `QRY` | — | Raw extra query string (e.g. `hands=0` for keyboard-only) |

Drop the same env vars on a `--full` render to bake them into the MP4.

## Translation cuts (`translation/`)

The "Google Translate screen" format: top white panel shows the lyric in the
original language, the pale-grey panel below shows the English translation,
with the blue `French - detected ▾ / ⇄ / English ▾` header. Each line fades and
slides in on its time window from `translation/chart.mjs`.

```bash
cd translation
npm install
node scripts/render.mjs --preview 2       # one still
node scripts/render.mjs --full            # -> <OUTPUT>.mp4 with audio.wav (silent if absent)
```

- **Chart** (`chart.mjs`): `SOURCE_LANG`, `TARGET_LANG`, `DURATION`, and
  `LINES = [{start, end, text, translation}]` (times in seconds).
- **Audio = the original recording**, not TTS. `scripts/fetch_audio.py` grabs the
  track (local file, direct URL, or yt-dlp page URL), cuts `--start/--duration`,
  resamples 48 kHz stereo and loudness-normalizes −14 LUFS into `audio.wav`:
  `python3 scripts/fetch_audio.py --url <audio-url> --start 0 --duration 70`.
  The renderer muxes `audio.wav` (or `AUDIO=path`); no audio → silent MP4.
- **Demos / extra cuts**: `CHART=demo/<name>.chart.mjs AUDIO=demo/<name>.wav OUT=demo-<name>.mp4 node scripts/render.mjs --full`
  loads that chart in both scene and renderer (default is `chart.mjs`), so the
  production chart is untouched. `demo-*` files are skipped by the ledger scan.
- **Demo — Santa Lucia** (`demo-santa-lucia.mp4`, 70 s, 10 lines): Tito Schipa
  1922 78rpm (archive.org `78_santa-lucia-daylight-is-waning_...`), 16–86 s
  segment; lyrics timed from that recording with whisper `small` (Italian).
  Real 78rpm audio, no TTS.
- **Demo audio** (`scripts/build_demo_audio.py`) is optional only — ElevenLabs
  TTS per line (credit-checked) for when there is no recording; **not** the
  demo default.
- **Bella Ciao** (`translation-bella-ciao.mp4`, 70 s, 16 lines): archive.org
  `bellaciao_201912` recording (0–70 s), line timings measured from that audio
  with whisper (`small`) → real song audio under the Italian/English panels.
- **Rights**: clearing the recording/lyrics is on the uploader. Prefer
  public-domain / CC / licensed audio; do not re-upload a commercial master you
  have no rights to. Translated lyrics of a copyrighted song remain derivative.
- **In the auto-rotation** as format/category `translation` (scanned from
  `translation/*.mp4`, `demo-*` skipped); must be ≥60 s like every scheduled post.

## Slideshow lessons (`slideshow/`)

A **lesson or theory in 8 vertical slides**: editorial stat-card cards (eyebrow,
giant term or number, a one-line explanation, progress dots, source footer) cut
into a 64 s MP4. Music-theory / music-history lessons by default; any topic works.

```bash
cd slideshow
python3 scripts/build_slideshow.py lessons/devils-interval.json   # -> slideshow-devils-interval.mp4
python3 scripts/build_slideshow.py lessons/four-chords.json      # -> slideshow-four-chords.mp4
python3 scripts/build_slideshow.py lessons/devils-interval.json --still   # PNG preview per slide
```

- **Lesson file** (`lessons/<slug>.json`): `slug`, `topic` (top-left eyebrow),
  `audio` (`tritone` | `progression` | `none`), `seconds_per_slide` (8), and
  `slides` — one `cover`, six `point`, one `outro`.
- **Slide kinds**
  - `cover` — `eyebrow`, `title` + `accent` word, `sub`
  - `point` — `kicker`, `big` (auto-shrinks when long), `headline`, `body`
    (the body may use `<em>` and basic entities)
  - `quote` — `text`, `by`
  - `outro` — `title`, 3–5 `bullets`, `source`
- **Output** — 1080x1920 · 30 fps · H.264 CRF 18 · AAC 192k 48 kHz; audio bed
  loudness-normalised to −18 LUFS. 8 slides × 8 s = 64 s (clears the 60 s minimum).
- **Music** — each lesson ships a 66 s instrumental bed generated with the
  ElevenLabs Music API (`python3 scripts/gen_music.py lessons/<slug>.json` →
  `audio/<slug>.mp3`, 48 kHz stereo 192 kbps, prompt in the lesson JSON's
  `music_prompt`). The builder uses `audio_file` when present (fade in 0.6 s /
  fade out 2 s, two-pass loudnorm to −16 LUFS, trimmed to 64 s). Fallback with
  no file: a pure-Python chord bed (`audio`: `tritone` | `progression` | `none`).
  Needs a Creator plan (`POST /v1/music`); key is read from
  `~/.hermes/workspaces/.env` (`ELEVENLABS_API_KEY`).
- **In rotation** — filenames start `slideshow-` → the ledger scan tags format
  `slideshow`, category `theory`, rights `original_writing` (eligible for the
  auto-rotation, unlike the experimental `original-*` studies).
- **Lessons shipped**
  - `devils-interval` — the tritone, *mi contra fa*, the V7 engine, Wagner's
    Tristan chord, blues / The Simpsons / Black Sabbath (sources on slide 8).
  - `four-chords` — the I–V–vi–IV axis loop, why it never resolves, songs,
    the vi–IV–I–V rotation, the minor i–VI–III–VII version.

To add a lesson: copy a JSON, change `slug` + slides, rebuild. Keep each slide
to a headline and 1–2 sentences (the body is ~38 px and about 880 px wide —
longer copy clips vertically), and cite sources on the outro. `preview-*/` and
`frames-*/` are working folders and gitignored.

## Content formats (variety rotation)

Mix **formats**, not just songs, so consecutive posts don't look alike:

| Format | Built with | Purpose |
|---|---|---|
| Visualizer | full render as-is | satisfying, recognisable |
| Explainer | `HOOK` + `CALLOUTS` + `FOCUS` | learning — saves and shares |
| Quiz | `REVEAL` + `HOOK="Name this piece"` | comment guesses |
| Excerpt | 22–38s cut in `variants/` (`make_excerpt`) | fast filler, daily cadence |
| Guitar 3D | `guitar/` Three.js bass breakdown | different instrument/visual style |
| Keys-only | `QRY=hands=0` (no hands) | minimal alternate look |
| Translation | `translation/` split-screen (original + English line) | global-song / lyric-curiosity format |
| Slideshow lesson | `slideshow/` lesson JSON → 8 editorial cards → MP4 | teaching — theory / history, saves |
| Original study | `compose_study.mjs` | experimental, **not in auto-rotation** |
| Nostalgia | `nostalgia/` concept JSON → 14 s scene + line + piano | mood / memory — single-use ideas |

The scheduler reads each candidate's `format` tag (derived from the filename:
`<base>-quiz`, `<base>-explain`, `<base>-keys`, `*-excerpt-*`, `original-*`,
`translation-*` → `translation`, `slideshow-*` → `slideshow`,
`nostalgia-*` → `nostalgia`, `seven-nation-army` → `guitar-3d`, else `visualizer`) and prefers a format different from the last post before applying
category/artist variety.

**Minimum length: 60 seconds** for music renders; **nostalgia is the exception**
(10–24 s, floor 8 s in `auto_post.py` / `schedule_post.py`, `format == 'nostalgia'`).
The scheduler only considers other candidates with `duration_s >= 60`;
excerpt maker only produces 60 s+ cuts (sources need ≥66 s) and never cuts a
nostalgia clip. The original 47.8 s Super Mario cut was retired, then **regenerated
as the extended 95.6 s two-pass version** with current audio/encode settings
and re-enabled in rotation; the 30 s jurassic excerpt stays retired.

Variant renders use `OUT=` so they don't overwrite the base MP4:
`SONG=clair-de-lune REVEAL=62 HOOK="Name this piece" OUT=clair-de-lune-quiz.mp4 node scripts/render.mjs --full`.

### Composer quality guard (`compose_study.mjs`)

The original-study composer refuses to emit a chart that fails a hard
validator: every pitch class must be in the selected key, and no melody note
may sound a unison / semitone / tritone against any sounding left-hand note
(cross-bar included). On failure it exits 1. Left hand is written in full
before the melody so ring-over into the next bar is checked. Generated
originals are marked `rights = original` and are kept out of the auto-rotation
until a person auditions them.

## Posting ledger

The repo carries a static ledger of what's been published so the same song is
never posted twice.

- [`POSTS.md`](POSTS.md) — human-readable: posted/scheduled table, unused
  renders (with rights flag), posted renders.
- [`posts.json`](posts.json) — machine-readable copy (slug, song, artist,
  category, status, due/sent time, caption, video path, sha256), plus the
  `ideas` array: single-use concept ideas already spent (never reuse one on
  any channel — `scripts/check_post.py <line|id>` exits 1 on a used idea).
- `python3 scripts/check_post.py <slug|song|keyword>` — exits `1` if the
  song/slug is already posted or scheduled; otherwise says whether an unused
  render exists.

How posts happen: a scheduler picks the next unused render (real renders before
short excerpts, rotation across categories so consecutive posts differ), picks
a caption, and schedules it through Buffer to TikTok. After each post the
ledger is regenerated and committed here. The scheduler/automation scripts live
outside this repo.

## Known limitations

- **Piano charts are piano only** — `import_midi.mjs` splits a MIDI onto two
  hands; dense multi-instrument MIDI will need pre-simplification.
- **Guitar needs a hand-written chart per riff** (no MIDI importer yet).
- **Rendering is CPU/Chrome-bound** — a 60s 60fps render takes several minutes;
  previews (`--preview`, `--sheet`) are much faster for checking a scene.
- **No burned-in captions beyond the explainer overlays** — hook text and timed
  callouts are drawn by the piano scene; the guitar scene has no overlay layer.
- **Only vertical 9:16** is rendered.

## Ideas / next use cases

- **Music-theory explainers** — the falling-keys scene now has a hook text /
  timed callout / one-hand focus layer (see "Explainer overlays"). Next step:
  auto-generate callouts from the chart (chord/interval labels) so explainer
  cuts need no manual timing.
- **More auto-imported songs** — a batch `import_midi` job over public-domain
  MIDI (Mutopia) gives an endless supply of new renders with no manual chart
  writing.
- **Optional ElevenLabs audio layer** — local synthesis stays the default (zero
  API cost). On the **Creator** plan ElevenLabs output is commercially licensed
  and TTS, SFX and Music are available via API, so a short narration, sonic
  logo or SFX accents could be added to explainer cuts. Credits are the budget:
  1 credit ≈ 1 character of TTS (~130k credits/month on Creator). Gate any call
  behind an env flag plus a credit check so the default pipeline never spends
  credits. (API image/video need Pro; Creator has those in the UI only.)
- **Guitar MIDI/tab importer** — turn ASCII tab or MIDI into the `PATTERNS`
  format so the 3D neck works for any riff, not just Seven Nation Army.
- **Other instrument scenes** — drums (step sequencer grid), synth/pad (chord
  visualizer), voice (pitch contour). Same chart contract, new `scene.js`.
- **Exports for other formats** — 1:1 / 16:9 crops for Reels/Shorts/YouTube
  from the same frame render; optional burned captions.
- **"Guess the song" / quiz format** — render only a snippet with the title
  hidden, reveal at the end.
- **Compare/duet videos** — original vs piano, or two hands isolated, side by
  side in one frame.
- **Thumbnail / title-card generator** — the scene already renders a title
  card; expose a `--thumb` mode for cover images.
- **Deeper ledger** — auto-create an issue or markdown entry per new render so
  the queue of upcoming posts is visible on GitHub.

## Credits / licenses

- Piano SoundFont: GeneralUser GS by S. Christian Collins (`piano/assets/GeneralUser-GS.sf2`).
- MIDI sources: Mutopia Project — Clair de Lune (Debussy, L75) and Nocturne Op. 9 No. 2 (Chopin, Op. 9 No. 2); A Town With an Ocean View MIDI arrangement by Kenzie Smith Piano (kenziesmithpiano.com). Jurassic Park theme MIDI from the Simplified Piano tutorials tutorial; Super Mario Bros. Theme piano MIDI from a free YouTube piano-cover tutorial. Compositions by Claude Debussy, Frédéric Chopin, Joe Hisaishi, John Williams and Koji Kondo.
- All rendered audio is synthesized/rendered locally; no recordings are bundled.
- Note on rights: composition copyright still applies to arrangements of
  in-copyright works (Hisaishi, Williams, Kondo, White Stripes) — prefer
  public-domain pieces for guaranteed-safe uploads.
