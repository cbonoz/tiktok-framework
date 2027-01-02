#!/usr/bin/env python3
"""Series planner for the nostalgia format.

The account we're studying (@blue.eyed.romantic) runs *series*, not one-offs:
a monthly wish, the last days of a season, core memories, soundscapes.  This
script turns that into concrete, unique concept rows for concepts.json.

    python3 series.py --list
    python3 series.py --plan monthly_wish
    python3 series.py --add monthly_wish
    python3 series.py --plan last_days
    python3 series.py --add last_days

Rules stay the same as hand-written concepts: every line is unique and
normalised-deduped by build_nostalgia.py, every concept is single-use.

Other lanes from the research are kept as prompts (--list) rather than
auto-added, because each needs a new scene or a specific memory to be good:
    before_memory   "before this becomes another memory" (present-tense footage)
    core_memory     "it feels like five years ago" (one sensory detail)
    era             early-2000s object/sound series
    mini_arc        a 3-part arc, e.g. the end of summer
"""
import argparse
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)

import build_nostalgia as B  # noqa: E402

MONTHS = ["january", "february", "march", "april", "may", "june",
          "july", "august", "september", "october", "november", "december"]

# month -> (scene, mood, texture)
MONTH_LOOK = {
    "january": ("radiator_window", "winter", "snow"),
    "february": ("porch_light", "winter", "snow"),
    "march": ("snow_field", "cold", "wind"),
    "april": ("rain_window", "cold", "rain"),
    "may": ("summer_dusk", "summer", "wind"),
    "june": ("pool_lights", "summer", "cicadas"),
    "july": ("waves_dusk", "summer", "cicadas"),
    "august": ("summer_dusk", "summer", "cicadas"),
    "september": ("staircase", "autumn", "rain"),
    "october": ("autumn_road", "autumn", "wind"),
    "november": ("kitchen_window", "autumn", "rain"),
    "december": ("christmas_lights", "winter", "snow"),
}


def monthly_wish(year=2027):
    rows = []
    for i, m in enumerate(MONTHS):
        scene, mood, tex = MONTH_LOOK[m]
        day = "02" if m == "january" else "01"
        rows.append(dict(
            id=f"wish-{m}", line=f"i hope {m} is kind to us",
            scene=scene, mood=mood, texture=tex,
            anchor=f"{i + 1:02d}-{day}", seconds=14,
            series="monthly_wish", arc=f"kind-us-{year}",
        ))
    return rows


def last_days(year=2027):
    return [
        dict(id="last-slow-week-summer", line="the last slow week of summer",
             scene="waves_dusk", mood="summer", texture="cicadas",
             anchor="08-24", seconds=14, series="last_days", arc=f"last-days-{year}"),
        dict(id="evening-the-air-turned", line="the evening the air turned",
             scene="autumn_road", mood="autumn", texture="wind",
             anchor="09-12", seconds=14, series="last_days", arc=f"last-days-{year}"),
        dict(id="last-quiet-week-before-winter", line="the last quiet week before winter",
             scene="fog_road", mood="cold", texture="wind",
             anchor="11-16", seconds=14, series="last_days", arc=f"last-days-{year}"),
        dict(id="december-ran-out-first", line="december ran out before we did",
             scene="snow_field", mood="winter", texture="snow",
             anchor="12-30", seconds=14, series="last_days", arc=f"last-days-{year}"),
    ]


SERIES = {
    "monthly_wish": monthly_wish,
    "last_days": last_days,
}

PROMPTS = {
    "before_memory": "present-tense scene + text: 'before this becomes another memory' "
                     "(holiday lights coming down, late-summer light on the kitchen floor)",
    "core_memory": "one specific sensory detail: 'it feels like five years ago' — "
                   "cartoon jingle, grass smell, living-room light at 4pm",
    "era": "early-2000s object/sound: flip phone ringtone, CD wallet, dial-up, mall fountain",
    "mini_arc": "3-part arc, e.g. end of summer: pool-last-day / screen door / first cool night",
    "soundscape": "seasonal bed: rain on windows (autumn), cicadas + lawnmower (summer), "
                  "snow hush (winter) — use the `texture` field",
}


def all_planned():
    out = []
    for name, fn in SERIES.items():
        out += fn()
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__,
                                 formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--list", action="store_true")
    g.add_argument("--plan", metavar="SERIES")
    g.add_argument("--add", metavar="SERIES")
    ap.add_argument("--year", type=int, default=2027)
    a = ap.parse_args()

    if a.list:
        print("series you can generate:")
        for name, fn in SERIES.items():
            print(f"  {name:<14} {len(fn(a.year))} concepts")
        print("\nprompts for other lanes (add a scene, then write the concept by hand):")
        for name, txt in PROMPTS.items():
            print(f"  {name:<14} {txt}")
        return

    name = a.plan or a.add
    if name not in SERIES:
        raise SystemExit(f"unknown series {name!r}; try --list")
    rows = SERIES[name](a.year)
    if a.plan:
        for r in rows:
            print(f"{r['anchor']}  {r['id']:<26} {r['scene']:<17} {r['mood']:<7} "
                  f"{r.get('texture') or '-':<8} {r['line']}")
        return

    data = B.load_concepts()
    have = {B.norm(c.get("line", "")) for c in data["concepts"]}
    ids = {c.get("id") for c in data["concepts"]}
    added = 0
    for r in rows:
        if B.norm(r["line"]) in have or r["id"] in ids:
            continue
        c = dict(r)
        c.update(status="available", channel=None, used_slug=None, used_at=None)
        data["concepts"].append(c)
        have.add(B.norm(r["line"]))
        ids.add(r["id"])
        added += 1
    errs = B.validate_concepts(data)
    if errs:
        print("not saved — validation failed:")
        for e in errs:
            print(" -", e)
        sys.exit(1)
    B.save_concepts(data)
    print(f"added {added} concepts from {name} ({len(rows) - added} already present)")


if __name__ == "__main__":
    main()
