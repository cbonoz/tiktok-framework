# Translation cuts (`translation/`)

The "Google Translate screen" lyric format: the top white panel shows the
original-language line, the pale-grey panel below shows the English
translation, under the familiar blue header (`French - detected ▾  ⇄  English ▾`).
Each timed line fades and slides in at its start second.

Output: 1080×1920, 30 fps, H.264 high CRF 17, AAC 192 kbps 48 kHz.

![demo] — `demo-frere-jacques.mp4` (Frère Jacques, French → English, 9.87s)

## How it works

```
chart.mjs  →  index.html + src/scene.js  →  headless Chrome frames (JPEG q98)
                                                   ↓
audio.wav (optional, or AUDIO=path)  →  FFmpeg  →  <OUTPUT>.mp4
```

- `chart.mjs` — the only content file:
  - `SOURCE_LANG`, `TARGET_LANG` (header labels)
  - `DURATION`, `FPS`, `WIDTH`, `HEIGHT`, `OUTPUT`
  - `LINES = [{ start, end, text, translation }]` — seconds; `end` is
    informational (a line stays up until the next line starts)
- `src/scene.js` — Canvas 2D scene. White input panel, grey output panel,
  blue header with `detected ▾`, swap glyph, target language; 78 px dark text
  wrapped and vertically centred; 0.22s fade + 18 px slide on each line change.
- `scripts/render.mjs` — local HTTP server + Playwright (`playwright-core`,
  system Chrome) + FFmpeg. `--preview <t>` for a still, `--full` for the MP4.
  Silent track if no audio file is present. `CHART=demo/x.chart.mjs` loads an
  alternate chart in both the renderer and the page (default `../chart.mjs`).
- `scripts/fetch_audio.py` — **original audio** helper: local file, direct URL,
  or a page URL (yt-dlp), cuts `--start/--duration`, resamples 48 kHz stereo,
  normalizes −14 LUFS into `audio.wav`.
- `scripts/build_demo_audio.py` — optional ElevenLabs TTS fallback when no
  recording is available (credit-guarded; **not** the demo default).

## Demo — Santa Lucia (70 s, original 78rpm audio)

- `demo-santa-lucia.mp4`: 1080×1920, 30 fps, 70.0 s, Italian → English, 10 lines.
  Audio: Tito Schipa, 1922 78rpm (archive.org `78_santa-lucia-daylight-is-waning_
  tito-schipa-gaetano-braga_gbia0190919a`), 16–86 s segment, −14 LUFS. Line
  timings measured from that recording with whisper (`small`, Italian).
- Chart: `demo/santa-lucia.chart.mjs`; not in the posting rotation (`demo-*` is
  skipped by the ledger scan).

```bash
python3 scripts/fetch_audio.py --file /path/to/slucia.mp3 --start 16 --duration 70 --out demo/santa-lucia.wav
CHART=demo/santa-lucia.chart.mjs AUDIO=demo/santa-lucia.wav OUT=demo-santa-lucia.mp4 node scripts/render.mjs --full
```

## Current production cut — Bella Ciao (70 s)

- `translation-bella-ciao.mp4`: 1080×1920, 30 fps, 70.0 s, Italian → English,
  16 lines. Audio: archive.org item `bellaciao_201912` (`BellaCiao.mp3`, 0–70 s
  segment; traditional Italian folk song). Line timings measured from that
  recording with whisper (`small`, Italian) — real song audio, no TTS.
- Scheduled Dec 24, 10:15 AM ET (Buffer `6b2c723bcf4001168b464aec`); registered
  in the posting ledger as format/category `translation`, duration 70 s.

```bash
# rebuild audio (original recording) + render
python3 scripts/fetch_audio.py --url "https://archive.org/download/bellaciao_201912/BellaCiao.mp3" --start 0 --duration 70
node scripts/render.mjs --full     # -> translation-bella-ciao.mp4
```

## Make a cut

1. Write the lines in `chart.mjs` (original + English, start/end seconds).
2. Get the original audio: `python3 scripts/fetch_audio.py --url <track> --start S --duration D`
   (or `--file`), or pass `AUDIO=path` at render time. **Clear the rights first**
   — prefer public-domain / CC / licensed recordings; do not re-upload a
   commercial master you have no rights to. TTS is only a demo fallback.
3. Render:

```bash
cd translation
npm install
node scripts/render.mjs --preview 2      # still → preview_2.png
node scripts/render.mjs --full           # → translation-bella-ciao.mp4
OUT=my-cut.mp4 AUDIO=my-track.wav node scripts/render.mjs --full
```

## Optional TTS fallback (ElevenLabs, credit-guarded)

`scripts/build_demo_audio.py`:
- Reads `ELEVENLABS_API_KEY` from env or `~/.hermes/workspaces/.env`.
- Checks remaining credits against the exact character count first
  (1 credit ≈ 1 TTS character; Creator plan ≈ 130k/month).
- One TTS call per line (`eleven_multilingual_v2`, voice Sarah), cached as
  `demo/line_N.mp3` — reruns cost 0.
- Measures real clip durations, assembles `audio.wav` (lead 0.5s, gap 0.35s,
  tail 0.8s, loudness-normalized), and rewrites `chart.mjs` timings to match.
- The checked-in 4-line demo used ~116 credits.

## Rights / safety

- **Audio:** anything you did not create needs rights — use TTS/original audio,
  a licensed track, or a cleared instrumental. Do not rip songs from TikTok,
  YouTube or Spotify.
- **Lyrics + translation:** a translation is a derivative of the lyrics; the
  original song's lyric copyright still applies. Keep cuts short, attribute
  the song, and prefer public-domain / original / licensed material.
- Demo song: *Frère Jacques* — traditional, public domain.

## Ideas next

- [ ] Auto-translate a pasted lyric: call a translation API from a builder script
  to fill `translation` when creating `chart.mjs` (not wired yet).
- [ ] Add romanization line (Japanese/Korean) above the English line.
- [ ] Karaoke-style word highlight inside the active line.
- [x] Register output as a `translation`-format candidate in the posting ledger
  (now scanned from `translation/*.mp4`; `demo-*` skipped; min 60 s).
