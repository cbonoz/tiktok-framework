# Slideshow lessons — a theory in 8 slides

Editorial stat-card slides rendered to a 9:16 MP4: one **cover**, six
**point** slides (big term or number + a one-line explanation), one **outro**
with takeaways and sources. Music-theory and music-history lessons by default;
any topic works.

| Lesson | Output | Length |
|---|---|---|
| The Devil's Interval (`lessons/devils-interval.json`) | [`slideshow-devils-interval.mp4`](slideshow-devils-interval.mp4) | 64 s · 1080x1920 · 30 fps · music `audio/devils-interval.mp3` |
| The Four-Chord Loop (`lessons/four-chords.json`) | [`slideshow-four-chords.mp4`](slideshow-four-chords.mp4) | 64 s · 1080x1920 · 30 fps · music `audio/four-chords.mp3` |
| The Twelve-Bar Blues (`lessons/twelve-bar-blues.json`) | [`slideshow-twelve-bar-blues.mp4`](slideshow-twelve-bar-blues.mp4) | 64 s · 1080x1920 · 30 fps · music `audio/twelve-bar-blues.mp3` |

## Build

```bash
cd slideshow
python3 scripts/build_slideshow.py lessons/devils-interval.json
python3 scripts/build_slideshow.py lessons/four-chords.json
python3 scripts/build_slideshow.py lessons/devils-interval.json --still   # preview PNGs only

# (re)generate the background music (ElevenLabs Music API, Creator+)
python3 scripts/gen_music.py lessons/devils-interval.json   # -> audio/devils-interval.mp3
```

Needs only Google Chrome + `ffmpeg`/`ffprobe` — no Python packages and no Node
dependencies. The script writes `slideshow-<slug>.mp4` next to this README.

## Lesson JSON

```json
{
  "slug": "four-chords",
  "topic": "SONGWRITING",
  "tag": "a lesson in 8 slides",
  "audio": "progression",
  "seconds_per_slide": 8,
  "slides": [
    {"kind": "cover", "eyebrow": "SONGWRITING · LESSON 02",
     "title": "The Four-Chord", "accent": "Loop", "sub": "One progression, hundreds of hits."},
    {"kind": "point", "kicker": "STEP 01 · THE LOOP", "big": "I–V–vi–IV",
     "headline": "The pop progression", "body": "In C major: C – G – Am – F."},
    {"kind": "outro", "kicker": "THE TAKEAWAY", "title": "Four chords, endless songs.",
     "bullets": ["...", "..."], "source": "Sources: ..."}
  ]
}
```

- **cover** — `eyebrow`, `title` (+ `accent` shown in the accent colour), `sub`
- **point** — `kicker`, `big`, `headline`, `body` (place `<em>` and entities like
  `&#9837;` in `body`; text fields are entity-safe)
- **quote** — `text`, `by`
- **outro** — `title` (`\n` for a line break), `bullets`, `source`
- **audio_file** — path (relative to `slideshow/`) of a generated music track,
  e.g. `audio/devils-interval.mp3`; used when it exists (66 s source, faded and
  trimmed to the 64 s video, two-pass loudnorm to −16 LUFS). Generate it from
  the lesson's `music_prompt` with `scripts/gen_music.py`.
- **audio** — fallback only (no `audio_file`): `tritone` (B–F then C-major
  resolve) · `progression` (C–G–Am–F) · `none`; pure-Python sine bed

## Music (`audio/`)

Each lesson has a 66 s instrumental generated with the **ElevenLabs Music API**
(`music_v2_5`, `force_instrumental: true`, 48 kHz stereo 192 kbps MP3 — the
server serves full 192 kbps on Creator; verify with ffprobe). The prompt lives
in the lesson JSON as `music_prompt`, and the sidecar `<track>.mp3.json` records
model, prompt and length.

- `audio/devils-interval.mp3` — sparse felt piano + cello drone, slow, unsettled
  tritone harmony (continuous bed, no silence gaps).
- `audio/four-chords.mp3` — warm upright piano, acoustic guitar, light brushed
  drums, mid-tempo pop around the four-chord loop.

Tracks are downloaded once and kept locally in `audio/` (committed with the
lesson) — nothing is fetched at video build time. Re-run `gen_music.py` only
when you want a new take; delete the file to fall back to the synth bed.
`gen_music.py` needs `requests` and `ELEVENLABS_API_KEY` in
`~/.hermes/workspaces/.env` (never printed).
- `seconds_per_slide` × slide count is the runtime — keep it ≥ 60 s for
  scheduled posts (8 × 8 s = 64 s)

## Render details

- Chrome: `--headless=new --window-size=1080,1920 --force-device-scale-factor=1
  --screenshot=...` per slide (`template.html` is 1080x1920 CSS px).
- Video: concat demuxer, H.264 CRF 18 / yuv420p / 30 fps; AAC 192k 48 kHz;
  audio loudness-normalised to −18 LUFS; `-movflags +faststart`.
- Fonts: system stack (`-apple-system`, Helvetica Neue) — no webfonts.
- `preview-<slug>/` (still PNGs) and `frames-<slug>/` are gitignored working
  folders (`--still`, `--keep-frames`).

## Writing a lesson

1. One idea per lesson; the cover promises a question, the outro answers it.
2. Six points max, each `big` value a concrete term/number (6 semitones, V7,
   1865, I–V–vi–IV) and 1–2 sentences of body (about 880 px wide, 38 px type).
3. Facts carry a source on the outro slide; avoid invented stats.
4. Rebuild, then check a frame (or run `--still` and open the PNG) before posting.

## Ideas

- Why A = 440 Hz (ISO 16, 1975) · relative minors · the
  circle of fifths in 8 cards · how a song is mixed (a lesson in 8 cards) ·
  why the 1990s snare sounds like that · the Dorian mode.
