#!/usr/bin/env python3
"""Quote logic for the nostalgia format (v2).

The first lines were written like tiny poems about the landscape — "the
mountains kept the snow all week", "the lake kept the last of the light".
They read oddly because nobody has that memory.  A nostalgia line should be
a memory the viewer already owns.  The rule is simple:

    A SHARED ANCHOR + A HUMAN MOVE + A SMALL ACHE, IN PLAIN WORDS.

1. Shared anchor — an object, ritual or sensation most people of the audience
   had: porch light, school bus window, kitchen radio, streetlight buzzing,
   hose water, garage smell, the cd player in the car.
2. Human move — addressed to "you" or "we", or it names what you sensed/did/
   knew ("you knew it had snowed before you opened the curtains").  The line
   is about the reader, not an observation *about* the picture.
3. Small ache — it points at a feeling (safe, free, bored, nearly gone),
   never explains it.
4. Plain speech — 4–12 lowercase words, no punctuation, no personification,
   no clever twist ("december ran out before we did" = trying too hard).

Usage:
    python3 quotes.py --review              # lint every available concept line
    python3 quotes.py --check "you knew it was winter when the mountains turned white"
    python3 quotes.py --ideas --season winter
    python3 quotes.py --rubric
"""
import argparse
import json
import os
import random
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CONCEPTS = os.path.join(ROOT, "concepts.json")

RUBRIC = """QUOTE LOGIC v2 — the relatable-memory rule

A concept line = SHARED ANCHOR + HUMAN MOVE + SMALL ACHE, in plain words.

 1. Shared anchor: an object/ritual/sensation most viewers lived — porch
    light, school bus window, kitchen radio, cd player, streetlight buzz,
    hose water, garage smell, radiator knock, answering machine.
 2. Human move: "you / your / we / us / everyone / remember / knew / used to"
    — or a sense the reader had. Talk about the reader's memory, not the
    scenery.  The picture already shows the place; the line names the feeling.
 3. Small ache: safe, free, bored, growing up, almost over. Point at it,
    never explain it.
 4. Plain words: 4–12 lowercase words, no final punctuation, no hashtags.

BANNED
 - Landscape personification: "the lake kept the last of the light",
   "the mountains kept the snow all week", "the road held the leaves".
 - Describing the image (we can see the snow; tell us what it meant).
 - Trying-too-hard twists: "december ran out before we did".
 - Private poetry nobody actually said.

GOOD
 - "the cd player still says track 7"
 - "you knew the streetlight was on when it buzzed"
 - "the school bus windows always fogged up before you got home"
 - "you knew it had snowed before you even opened the curtains"
 - "i hope january is kind to us"
"""

HUMAN = re.compile(r"\b(you|your|you're|yours|we|us|our|everyone|everybody|"
                   r"remember|remembers|remembered|knew|know|"
                   r"used to|would|always)\b")
SENSE = re.compile(r"\b(smell|smells|smelled|sound|sounds|sounded|hear|heard|"
                   r"taste|tasted|warm|cold|heat|touch|feel|felt|quiet|fogged|"
                   r"buzzed|knocked|hummed)\b")
PERSONIFY = re.compile(
    r"\b(mountains?|lake|lakes?|river|rivers?|road|roads?|leaves|snow|sea|ocean|"
    r"water|wind|sun|moon|sky|trees?|light|night|morning|summer|winter|autumn|"
    r"december|january|november)\b"
    r"(?:\W+\w+){0,2}\W+"
    r"(kept|held|stayed|waited|watched|remembered|listened|ran|went|did|knew|"
    r"refused|carried|seemed|forgot|whispered|danced|breathed|made)\b")
SHARED = {
    "cd", "radio", "phone", "tv", "television", "bus", "school", "kitchen", "porch",
    "garage", "window", "windows", "streetlight", "mailbox", "tape", "cassette",
    "vcr", "dial", "game", "hose", "fan", "radiator", "stair", "stairs", "door",
    "machine", "player", "fridge", "freezer", "pool", "car", "van", "bike", "gym",
    "hallway", "store", "mall", "couch", "sofa", "driveway", "curtains", "bedroom",
    "blanket", "streetlights", "playground", "lunchbox", "thermostat", "sprinkler",
}


def lint(line):
    """Return a list of human-readable problems (empty list = fine)."""
    s = (line or "").strip()
    out = []
    words = s.split()
    if not s:
        return ["empty line"]
    if s != s.lower():
        out.append("not lowercase")
    if re.search(r"[.!?]$", s):
        out.append("ends with punctuation")
    if len(words) < 4:
        out.append(f"too short ({len(words)} words)")
    if len(words) > 12:
        out.append(f"too long ({len(words)} words > 12)")
    if len(s) > 62:
        out.append(f"over 62 chars ({len(s)})")
    if PERSONIFY.search(s):
        out.append("personification — landscape acting like a person")
    toks = set(re.findall(r"[a-z']+", s))
    human = bool(HUMAN.search(s))
    sense = bool(SENSE.search(s))
    obj = bool(toks & SHARED)
    if not (human or sense or obj):
        out.append("no shared anchor or human move")
    if not human and not obj and sense:
        out.append("only a description — add a human move (you/we/everyone) or a shared object")
    if re.search(r"\b(before we did|had the last|would have|if only)\b", s):
        out.append("trying-too-hard twist")
    return out


def review(show_ok=False):
    data = json.load(open(CONCEPTS, encoding="utf-8"))
    rows = [c for c in data["concepts"] if c.get("status", "available") == "available"]
    flagged = 0
    for c in rows:
        probs = lint(c.get("line", ""))
        if probs:
            flagged += 1
            print(f"FLAG {c['id']:<28} {c.get('line')!r}")
            for p in probs:
                print("      -", p)
        elif show_ok:
            print(f"OK   {c['id']:<28} {c.get('line')}")
    print(f"{flagged} of {len(rows)} available lines flagged")
    return flagged


# ---- draft ideas: only memory stems that pass the lint --------------------
MEMORY = {
    "winter": ["the radiator knocking", "the porch light", "the streetlight buzzing on",
               "the car not starting", "the smell of wood smoke", "gloves drying on the radiator",
               "the sound of a snowplow", "the kitchen radio"],
    "summer": ["the screen door", "the ice cream truck", "the hose water",
               "the ceiling fan", "the pool closing", "the smell of cut grass",
               "the sound of a lawnmower", "the sprinkler"],
    "autumn": ["the school bus", "the smell of a new binder", "the matches at the bonfire",
               "the school gym floor", "the sound of leaves under your bike", "the jacket from last year"],
    "all": ["the kitchen radio", "the answering machine", "the cd player",
            "the tv guide", "the phone on the wall", "the same blanket",
            "the streetlights coming on", "the drawer that never closed"],
}
TEMPLATES = {
    "winter": ["you knew it was winter when {d}", "you can still smell {d}",
               "winter always sounded like {d}", "{d} meant it was finally winter"],
    "summer": ["you knew it was summer when {d}", "summer always smelled like {d}",
               "you can still hear {d}", "{d} meant summer was here"],
    "autumn": ["you knew school was back when {d}", "autumn smelled like {d}",
               "you can still hear {d}", "{d} meant summer was over"],
    "all": ["you knew it was {season} when {d}", "everyone had {d}",
            "you can still {verb} {d}", "nothing says {season} like {d}"],
}
VERBS = ["smell", "hear", "remember"]


def ideas(season="all", n=10, seed=0):
    rng = random.Random(seed)
    pool = MEMORY.get(season, MEMORY["all"])
    tmpls = TEMPLATES.get(season, TEMPLATES["all"])
    out, seen = [], set()
    tries = 0
    while len(out) < n and tries < 400:
        tries += 1
        d = rng.choice(pool)
        t = rng.choice(tmpls)
        line = t.format(d=d, season=season, verb=rng.choice(VERBS))
        if line in seen or lint(line):
            continue
        seen.add(line)
        out.append(line)
    return out


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--review", action="store_true", help="lint available concept lines")
    g.add_argument("--check", metavar="LINE", help="lint one draft line")
    g.add_argument("--ideas", action="store_true", help="draft lines from memory stems")
    g.add_argument("--rubric", action="store_true", help="print the quote rubric")
    ap.add_argument("--season", default="all", choices=["all", "winter", "summer", "autumn"])
    ap.add_argument("--n", type=int, default=10)
    ap.add_argument("--seed", type=int, default=0)
    ap.add_argument("--ok", action="store_true", help="also show passing lines in --review")
    a = ap.parse_args()
    if a.rubric:
        print(RUBRIC)
    elif a.review:
        review(a.ok)
    elif a.check:
        probs = lint(a.check)
        print("OK" if not probs else "FLAG")
        for p in probs:
            print(" -", p)
    else:
        for i, line in enumerate(ideas(a.season, a.n, a.seed), 1):
            print(f"{i:2d}. {line}")


if __name__ == "__main__":
    main()
