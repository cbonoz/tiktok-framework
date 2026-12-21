#!/usr/bin/env python3
"""Check whether a song/slug is already posted on @notesandwaves. Exit 1 if used."""
import json, os, sys
here = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
data = json.load(open(os.path.join(here, "posts.json")))
q = " ".join(sys.argv[1:]).lower().strip()
if not q:
    print("usage: check_post.py <slug|song|keyword>"); sys.exit(2)
hits = [p for p in data["posts"]
        if q in (p.get("slug") or "").lower()
        or q in (p.get("song") or "").lower()
        or q in (p.get("caption") or "").lower()
        or (p.get("video_sha256") or "").startswith(q)]
if hits:
    print("ALREADY POSTED/SCHEDULED:")
    for p in hits:
        print(" ", p["status"], p.get("due_at") or p.get("sent_at"), p["slug"], "-", (p.get("caption") or "")[:70])
    sys.exit(1)
avail = [c for c in data["candidates"]
         if c["status"] == "unused" and (q in c["slug"].lower() or q in (c["song"] or "").lower())]
if avail:
    print("Not posted yet. Unused render(s) exist:", ", ".join(c["slug"] for c in avail))
else:
    print("Not posted. No matching unused render — new video idea is clear.")
