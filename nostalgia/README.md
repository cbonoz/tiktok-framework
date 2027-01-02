# nostalgia/ — one place, one line, one song

A **14-second** "you remember this" video: a single painted scene that drifts
and pushes in very slowly, one lowercase line of text at the centre, and an
original ambient piano loop.  No cuts, no talking, no call to action.  Built
for one specific place — a car radio, a porch light, a radiator, a stair —
rather than a calendar caption.

Durations are 10–24 s (default 14 s).  This is the one format exempt from the
60 s floor the music renders follow; `auto_post.py` / `schedule_post.py` allow
nostalgia candidates from 8 s.

Like the rest of `tiktok-framework`, everything is generated from code —
no stock footage, no samples, no API.

## The concept registry is the whole idea

`concepts.json` is a **single-use idea ledger**.  Each concept is one row:

```json
{
  "id": "january-here-again",
  "line": "and january is here again",
  "scene": "snow_pines",
  "mood": "winter",
  "anchor": "01-08",
  "seconds": 14,
  "status": "available",
  "channel": null,
  "used_slug": null,
  "used_at": null
}
```

- `id` → the output slug: `nostalgia-<id>.mp4`
- `line` → the only on-screen text (lowercase, ≤ 62 chars)
- `scene` → one of the procedural scenes in `scripts/scenes.py`
- `mood` → one of the ambient beds in `scripts/audio.py` (`winter`, `autumn`, `summer`, `cold`)
- `anchor` → the calendar day the post belongs to (`MM-DD`); `--next` picks by soonest anchor
- `seconds` → 10–24 (default 14) — a nostalgia clip is short on purpose
- `status` → `available` | `used` | `retired`

**One concept = one video = one post.**  When `build_nostalgia.py` renders a
concept it immediately marks it `used` with the channel, slug and timestamp.
There is no way to render a used concept again, and the validator rejects any
new row whose normalised line duplicates an existing one.  The idea ledger is
shared by every channel — if it was used here, it is spent everywhere.

The notesandwaves posting ledger mirrors the same facts (`ideas` table, plus a
`Single-use ideas` section in `POSTS.md` / `posts.json`), and
`scripts/check_post.py <line|id|slug>` exits 1 on a used idea.  Nostalgia
excerpts are blocked in `make_excerpt.py`; you never cut a second video out of a
single-use one.

## Files

```
nostalgia/
  README.md
  concepts.json             single-use concept ledger (the source of truth)
  scripts/
    build_nostalgia.py      CLI + renderer + claim/validate logic (--revise for unpublished renders)
    scenes.py               10 procedural scenes + lowercase text overlay + plate finish
    scenes_extra.py         7 place-first scenes (car_dash, porch_light, radiator_window,
                            staircase, garage_pegboard, pool_lights, answering_machine)
    film.py                 warm filmic grade: curves, soft saturation, bloom, grain
    audio.py                felt-piano + pad + reverb + tape wow + textures
    series.py               series planner (monthly_wish, last_days, prompt lanes)
    footage.py              fetch / cache / inspect real nature footage (Wikimedia Commons)
  footage.json              curated CC0 / CC BY nature clips (license + author + page)
  footage_cache/            downloaded sources + manifest.json (gitignored, ~46 MB)
  nostalgia-<id>.mp4        rendered videos (become candidates on posts_db.py scan)
  preview-nostalgia-<id>/   QA stills (gitignored)
```

## Commands

```bash
cd ~/.hermes/workspaces/tiktok-framework

python3 nostalgia/scripts/build_nostalgia.py --validate        # schema + duplicate-line gate
python3 nostalgia/scripts/build_nostalgia.py --list            # what's available / used
python3 nostalgia/scripts/build_nostalgia.py --next            # render next by calendar anchor
python3 nostalgia/scripts/build_nostalgia.py --concept <id>    # render a specific concept
python3 nostalgia/scripts/build_nostalgia.py --concept <id> --still --at 8   # QA PNG, no claim
python3 nostalgia/scripts/build_nostalgia.py --revise <id>    # re-render a used but UNPOSTED idea in place
python3 nostalgia/scripts/series.py --list                    # series generators + open lanes
python3 nostalgia/scripts/series.py --plan monthly_wish       # dry-run a series
python3 nostalgia/scripts/series.py --add monthly_wish        # add unique rows to concepts.json
```

`--revise` only works while the slug is not in `posts.json` as posted/scheduled;
once it has been published, the only way forward is a new idea.

Needs a Python with **Pillow + numpy** (on this Mac: `/usr/bin/python3`).  A
14 s render is 1080x1920, 30 fps, H.264 + AAC (CRF 22, maxrate 5M), about
2–4 MB; expect ~20 s.  After rendering:

```bash
cd ~/.hermes/workspaces/notesandwaves
python3 posts_db.py scan          # registers nostalgia-<id> as a candidate (format=nostalgia)
python3 posts_db.py candidates
```

The daily `auto_post.py` rotation treats `format=nostalgia` like any other
candidate and prefers it when the last post was a different format.  It refuses
to schedule a nostalgia render that has no `ideas` row, so an unclaimed render
cannot leak into the calendar.

## Scenes

| key | picture | notes |
|---|---|---|
| `snow_pines` | looking up through snow-loaded pine boughs at an overcast sky | the reference shot; snow falls past the text |
| `snow_field` | snowfield, fence posts, far tree line | |
| `streetlight_snow` | a single sodium lamp over an empty road at night | snow catches the light |
| `rain_window` | rain running down a window, blurred street lights behind | |
| `autumn_road` | tree-lined road at dusk, leaves crossing the frame | |
| `summer_dusk` | blue dusk, tree line, drifting fireflies | |
| `waves_dusk` | sea at dusk with a slow shimmer | |
| `kitchen_window` | one warm window in a dark house in the snow | |
| `christmas_lights` | roofline strung with warm bulbs, twinkling | |
| `fog_road` | fog drifting across a road at first light | |
| *footage* | real Commons clip (see footage.json) | `"footage": "<id>"` instead of `"scene"` |
| `car_dash` | inside a car at night: rain on the glass, green radio says TRACK 7 | |
| `porch_light` | a porch light, door and snow-covered steps | |
| `radiator_window` | radiator under a snowy window, mug on the sill, bed corner | |
| `staircase` | looking up a staircase; one worn step, light from a landing window | |
| `garage_pegboard` | a pegboard of tools over a workbench, hammer in the middle | |
| `pool_lights` | an outdoor pool at dusk, lane rope, underwater lights | |
| `answering_machine` | a landline table in the hall, a red "2" blinking | |

All scenes are drawn at 2x and downsampled once; per-frame work is particles,
glows and a slow camera push over the painted plate.  The text overlay is
composited at native sharpness every frame (never zoomed), with a soft dark
scrim so it reads on every scene.

**Writing the line** (the difference between a mood post and a lazy one):
- Name a thing, not a month. "the cd player still says track 7" not "and
  January is here again".
- Lowercase, 5–11 words, one concrete object + one small action or unwanted
  persistence ("still", "was", "had").
- It should feel like something a specific person remembers, not a greeting
  card. No explanation, no hashtags in the line, no second sentence.
- Retired ideas are retired: do not reword one to get it past the validator.

## Look and sound (v3)

- **Plate finish** (`scenes._plate_look`): every painted plate gets soft focus
  toward the edges, low-frequency mottling and fine grain, so flat fills stop
  reading as vector shapes.
- **Filmic grade** (`film.py`): faded blacks, warm highlights / cool shadows,
  −9% saturation, static highlight bloom on the plate, and coarse animated
  grain per frame.  Text is overlaid after the grade so it stays clean cream.
- **Audio** (`audio.py`): felt-piano strings (additive with inharmonic partials,
  beating detune, soft hammer tick) over a low pad, two-beat chord progression
  (8 chords/mood), convolution reverb, gentle tape wow and ~6.2 kHz roll-off
  for the "slowed" feel.  Optional `texture` field layers a quiet seasonal bed:
  `rain`, `wind`, `cicadas`, `snow`, `road`, `tape` (mixed at 0.16 of music RMS).

## Real footage (CC0 / CC BY)

A concept can use a real nature clip instead of a painted scene:

```json
{
  "id": "mountains-kept-snow",
  "line": "the mountains kept the snow all week",
  "footage": "mountains-rasuwa",
  "mood": "winter", "texture": "wind", "anchor": "01-09", "seconds": 14
}
```

- `footage.json` is the curated registry: 8 clips from Wikimedia Commons, all
  **CC0 / Public domain / CC BY** (no BY-SA), recorded with title, author,
  license, page URL, source URL and tags.  Mostly vertical 1080x1920 sources.
- `scripts/footage.py --fetch all|id…` downloads each file once into
  `footage_cache/` (gitignored), with a hard **15 MB per-file cap**; the
  manifest records sha256, bytes, duration, resolution and fps.  `--list`
  shows what is cached, `--size` the disk use.  Nothing is fetched again once
  cached; renders refuse to download more than the cap.
- Rendering (`render_footage` in build_nostalgia.py) is one ffmpeg pass:
  loop/trim → slow to fill 14 s when the source is short (auto speed, min
  0.25x) → scale/crop 1080x1920 → film grade (`curves` fade + highlight
  compression, saturation 0.82, slight blur, color balance, grain, vignette)
  → fade → overlay the text PNG → ambient bed → H.264 CRF 21 / maxrate 5M.
  Output ~7–10 MB for 14 s, ~22 s render.
- **Attribution:** for CC BY clips `auto_post.py` appends
  `Footage: <author> (<license>).` to the caption when it schedules the post.
  CC0 clips need none.  The clip's credit and page URL are also in the mp4
  comment metadata.
- Sourcing rule: Commons metadata API only for candidates; check the contact
  sheet / frame before keeping a clip; delete rejects from the cache and
  registry.  Prefer vertical 1080x1920 over horizontal 1080p (horizontal needs
  a 1.78x crop-upscale).

## Series planner

`series.py` turns reference-account lanes into unique concept rows:

- `monthly_wish` — 12 × "i hope <month> is kind to us", anchored to the 1st
  (Jan 2), each with its own scene/mood/texture.
- `last_days` — the last days of a season (4 rows, Aug–Dec).
- `--list` also shows lanes that need a new scene or a specific memory before
  they are worth adding: before_memory, core_memory, era, mini_arc, soundscape.

Generated rows carry `series` and `arc` fields and are deduped against the
whole registry exactly like hand-written ones.

## Adding a concept

1. Append a row to `concepts.json` with a **new** `id` and a **new** line (never
   reword an existing one — the validator checks the normalised line).
2. Run `--validate`.
3. Render with `--next` / `--concept`; `scan` in notesandwaves; done.

Rules of thumb for a line: lower-case fragment, 4–10 words, no explanation, no
hashtags, no "you" telling the viewer how to feel — just the place and time.

## Quality bar

- Duration 10–24 s (default 14 s) — the exception to the 60 s floor for music renders.
- 1080x1920, 30 fps, CRF 22 / maxrate 5M, AAC 192 kbps 48 kHz, −16 LUFS.
- Every concept once; every render one post; never an excerpt of a nostalgia clip.
- Scene must be a place, not a wallpaper: one recognisable object that the line names or implies.
