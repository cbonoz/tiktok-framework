#!/usr/bin/env python3
"""Nostalgia format — one place, one line, one song.

A concept is a JSON row: a lowercase line, a procedural scene, a music mood, and
a calendar anchor.  This script paints the scene, animates it, synthesises an
ambient bed, encodes a 1080x1920 / 30 fps / 64 s MP4, and marks the concept as
**used** so the same idea is never made a second time.

Concept registry: nostalgia/concepts.json
Output:           nostalgia/nostalgia-<concept-id>.mp4

Usage:
  python3 build_nostalgia.py --list
  python3 build_nostalgia.py --next                 # next available by calendar anchor
  python3 build_nostalgia.py --concept january-here-again
  python3 build_nostalgia.py --concept <id> --still # one PNG at t=8 s (preview, no claim)
  python3 build_nostalgia.py --validate             # schema/uniqueness gate (exit 1 on error)

Rules enforced here:
  * one render per concept id (the slug is `nostalgia-<id>`) — existing file = refuse
  * no two concepts may share a normalised line (the line IS the idea)
  * used concepts are terminal; never re-render, never re-post
"""
import argparse
import json
import math
import os
import random
import re
import subprocess
import sys
import tempfile
import time
import zlib
from datetime import date, datetime, timezone

from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)                      # nostalgia/
REPO = os.path.dirname(ROOT)                      # tiktok-framework/
sys.path.insert(0, HERE)

from audio import MOODS, TEXTURES, write_music   # noqa: E402
from film import FilmLook                         # noqa: E402
import footage as FT                               # noqa: E402
from scenes import SCENE_KEYS, add_text, make_scene, make_text_overlay  # noqa: E402

CONCEPTS = os.path.join(ROOT, "concepts.json")
FOOTAGE_JSON = os.path.join(ROOT, "footage.json")
OUTDIR = ROOT
FPS = 30
W, H = 1080, 1920
DEFAULT_SECONDS = 14
MIN_SECONDS, MAX_SECONDS = 10, 24
FFMPEG = "/opt/homebrew/bin/ffmpeg"
CHANNEL = "notesandwaves"
SCRIPT = os.path.basename(__file__)


# ------------------------------------------------------------------ registry
def norm(s):
    return re.sub(r"[^a-z0-9]+", " ", (s or "").lower()).strip()


def _footage_ids():
    try:
        with open(FOOTAGE_JSON, encoding="utf-8") as f:
            return {c["id"] for c in json.load(f).get("clips", [])}
    except Exception:
        return set()


def load_concepts(path=CONCEPTS):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def save_concepts(data, path=CONCEPTS):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=1, ensure_ascii=False)
        f.write("\n")
    os.replace(tmp, path)


def validate_concepts(data=None):
    """Return a list of error strings (empty = valid)."""
    data = data or load_concepts()
    errs = []
    cs = data.get("concepts")
    if not isinstance(cs, list) or not cs:
        return ["concepts.json: 'concepts' must be a non-empty list"]
    ids, lines = {}, {}
    for i, c in enumerate(cs):
        where = f"concept[{i}] {c.get('id', '?')}"
        cid = c.get("id", "")
        if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", cid):
            errs.append(f"{where}: id must be lowercase-hyphenated")
        if cid in ids:
            errs.append(f"{where}: duplicate id")
        ids[cid] = c
        line = c.get("line", "")
        if not line or line[0].islower() is False:
            errs.append(f"{where}: line must be a lowercase fragment")
        if len(line) > 62:
            errs.append(f"{where}: line too long ({len(line)} chars)")
        n = norm(line)
        if not n:
            errs.append(f"{where}: empty line")
        elif n in lines:
            errs.append(f"{where}: duplicate idea — same line as {lines[n]}")
        else:
            lines[n] = cid
        if c.get("footage"):
            fid = c["footage"] if isinstance(c["footage"], str) else (c["footage"] or {}).get("id")
            if fid not in _footage_ids():
                errs.append(f"{where}: unknown footage id {fid!r}")
        elif c.get("scene") not in SCENE_KEYS:
            errs.append(f"{where}: unknown scene {c.get('scene')!r}")
        mood = c.get("mood", "winter")
        if mood not in MOODS:
            errs.append(f"{where}: unknown mood {mood!r}")
        anchor = c.get("anchor", "")
        if not re.fullmatch(r"(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])", anchor):
            errs.append(f"{where}: anchor must be MM-DD")
        status = c.get("status", "available")
        if status not in ("available", "used", "retired"):
            errs.append(f"{where}: bad status {status!r}")
        if status == "used":
            if c.get("used_slug") != f"nostalgia-{cid}":
                errs.append(f"{where}: used_slug must be nostalgia-{cid}")
            if not c.get("used_at"):
                errs.append(f"{where}: used concept needs used_at")
            if not c.get("channel"):
                errs.append(f"{where}: used concept needs channel")
        secs = c.get("seconds", DEFAULT_SECONDS)
        if not isinstance(secs, (int, float)) or not (MIN_SECONDS <= secs <= MAX_SECONDS):
            errs.append(f"{where}: seconds must be {MIN_SECONDS}-{MAX_SECONDS} (nostalgia is a short format)")
    # a used slug must not collide with a different concept
    slugs = [c.get("used_slug") for c in cs if c.get("status") == "used"]
    if len(slugs) != len(set(slugs)):
        errs.append("duplicate used_slug in registry")
    return errs


def concept_by_id(cid):
    for c in load_concepts()["concepts"]:
        if c["id"] == cid:
            return c
    raise SystemExit(f"no such concept: {cid}")


def _days_until(anchor, today):
    m, d = (int(x) for x in anchor.split("-"))
    # next occurrence of this calendar day from today (0 = today)
    for year in (today.year, today.year + 1):
        try:
            target = date(year, m, d)
        except ValueError:
            target = date(year, m, min(d, 28))
        if target >= today:
            return (target - today).days
    return 999


def next_concept(today=None):
    today = today or date.today()
    avail = [c for c in load_concepts()["concepts"] if c.get("status", "available") == "available"]
    if not avail:
        raise SystemExit("nostalgia registry has no available concepts; add one to concepts.json")
    return sorted(avail, key=lambda c: (_days_until(c["anchor"], today), c["id"]))[0]


def mark_used(cid, slug, path=CONCEPTS):
    data = load_concepts(path)
    for c in data["concepts"]:
        if c["id"] == cid:
            if c.get("status") != "available":
                raise SystemExit(f"{cid} is not available (status={c.get('status')})")
            c["status"] = "used"
            c["channel"] = CHANNEL
            c["used_slug"] = slug
            c["used_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
            break
    else:
        raise SystemExit(f"no such concept: {cid}")
    save_concepts(data, path)


# ------------------------------------------------------------------ render
def build_base(concept):
    rng = random.Random(f"{concept['id']}|{concept.get('seed', 0)}")
    return make_scene(concept["scene"], rng)


def _footage_pick(concept):
    f = concept.get("footage")
    if isinstance(f, str):
        return f, {}
    return (f or {}).get("id"), dict(f or {})


def render_footage(concept, outdir=OUTDIR, still=False, still_t=8.0, force=False):
    """Render a concept whose plate is real CC footage instead of a painted scene."""
    cid = concept["id"]
    slug = f"nostalgia-{cid}"
    seconds = int(concept.get("seconds", DEFAULT_SECONDS))
    fid, opts = _footage_pick(concept)
    clips = {c["id"]: c for c in FT.load_footage().get("clips", [])}
    if fid not in clips:
        raise SystemExit(f"unknown footage id: {fid}")
    clip = clips[fid]
    path = FT.clip_path(clip)
    if not os.path.exists(path):
        print("footage not cached — fetching", fid)
        FT.cmd_fetch([fid], float(FT.load_footage().get("max_download_mb", 15)))
    info = FT.probe(path)
    dur = float(info.get("duration") or 0)
    if dur <= 0:
        raise SystemExit(f"cannot probe footage {path}: {info}")
    speed = float(opts.get("speed") or 0)
    start = float(opts["start"]) if "start" in opts else -1.0
    if not speed:
        speed = 1.0 if dur >= seconds + 0.4 else max(0.25, round((dur - 0.25) / seconds, 3))
    need = seconds * speed
    if start < 0:
        start = round(min(dur - need - 0.2, dur * 0.25), 2) if dur > need + 0.6 else 0.0
    start = max(0.0, start)

    if still:
        os.makedirs(os.path.join(outdir, f"preview-{slug}"), exist_ok=True)
        ss = start + max(0.0, min(need - 0.1, still_t * speed))
        dst = os.path.join(outdir, f"preview-{slug}", f"frame-{int(still_t):02d}s.png")
        vf = (f"scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H},"
              "curves=master='0/0.055 0.5/0.51 1/0.95',"
              "eq=saturation=0.82:contrast=0.97:brightness=0.015:gamma=1.02,"
              "gblur=sigma=0.35,colorbalance=rs=-0.02:bs=0.03:rh=0.03:bh=-0.02")
        r = subprocess.run([FFMPEG, "-y", "-hide_banner", "-loglevel", "error", "-ss", f"{ss:.2f}",
                            "-i", path, "-frames:v", "1", "-vf", vf, dst], capture_output=True, text=True)
        if r.returncode != 0:
            raise SystemExit("ffmpeg still failed: " + (r.stderr or "")[-300:])
        img = Image.open(dst).convert("RGB")
        add_text(img, concept["line"])
        img.save(dst)
        return dst

    out = os.path.join(outdir, f"{slug}.mp4")
    if os.path.exists(out):
        if not force:
            raise SystemExit(f"refusing to overwrite existing render: {out}")
        os.remove(out)

    work = tempfile.mkdtemp(prefix=f"nostalgia-{cid}-")
    wav = os.path.join(work, "bed.wav")
    write_music(wav, concept.get("mood", "winter"), seconds,
                seed=zlib.crc32(cid.encode()) & 0x7fffffff,
                texture=concept.get("texture"), reverb=0.44)
    ov_path = os.path.join(work, "text.png")
    ov, *_ = make_text_overlay(concept["line"])
    ov.save(ov_path)

    vf = (
        f"[0:v]trim=start={start:.3f}:duration={need:.3f},setpts=(PTS-STARTPTS)/{speed:.4f},fps=30,"
        f"scale={W}:{H}:force_original_aspect_ratio=increase:flags=lanczos,crop={W}:{H},"
        "curves=master='0/0.055 0.5/0.51 1/0.95',"
        "eq=saturation=0.82:contrast=0.97:brightness=0.015:gamma=1.02,"
        "gblur=sigma=0.35,colorbalance=rs=-0.02:bs=0.03:rh=0.03:bh=-0.02,"
        "noise=alls=4:allf=t+u,vignette=angle=PI/4.6,"
        f"fade=t=in:st=0:d=1.0,fade=t=out:st={seconds - 1.8:.1f}:d=1.8[v0];"
        "[1:v]format=rgba[txt];[v0][txt]overlay=0:0:format=auto,format=yuv420p[v]"
    )
    meta = (f"Footage: {clip.get('title', '')} by {clip.get('author', '')} "
            f"({clip.get('license', '')}) {clip.get('page', '')}")
    cmd = [FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
           "-stream_loop", "-1", "-i", path,
           "-loop", "1", "-framerate", "30", "-i", ov_path,
           "-i", wav,
           "-filter_complex", vf, "-map", "[v]", "-map", "2:a",
           "-af", (f"afade=t=in:st=0:d=0.8,afade=t=out:st={seconds - 2.0:.1f}:d=2.0,"
                   "loudnorm=I=-16:TP=-1.5:LRA=11"),
           "-c:v", "libx264", "-preset", "medium", "-crf", "21",
           "-maxrate", "5M", "-bufsize", "10M",
           "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
           "-t", str(seconds), "-shortest", "-movflags", "+faststart",
           "-metadata", "comment=" + meta, out]
    t0 = time.time()
    r = subprocess.run(cmd, capture_output=True, text=True)
    try:
        for fn in os.listdir(work):
            os.unlink(os.path.join(work, fn))
        os.rmdir(work)
    except OSError:
        pass
    if r.returncode != 0:
        raise SystemExit("ffmpeg footage failed: " + (r.stderr or "")[-400:])
    print(f"rendered {out}  {seconds}s  {W}x{H}@{FPS}  {os.path.getsize(out) / 1e6:.1f} MB  "
          f"in {time.time() - t0:.0f}s  [footage {fid} {info.get('width')}x{info.get('height')} "
          f"speed={speed} start={start}]")
    return out


def render(concept, outdir=OUTDIR, still=False, still_t=8.0, force=False):
    if concept.get("footage"):
        return render_footage(concept, outdir=outdir, still=still, still_t=still_t, force=force)
    cid = concept["id"]
    slug = f"nostalgia-{cid}"
    seconds = int(concept.get("seconds", DEFAULT_SECONDS))
    scene = build_base(concept)
    look = FilmLook(seed=zlib.crc32(cid.encode()) & 0x7fffffff, w=W, h=H)
    scene.base = look.bloom_plate(scene.base)

    if still:
        os.makedirs(os.path.join(outdir, f"preview-{slug}"), exist_ok=True)
        img = scene.base.copy()
        scene.draw(img, still_t)
        img = look.apply(img, 0)
        add_text(img, concept["line"])
        dst = os.path.join(outdir, f"preview-{slug}", f"frame-{int(still_t):02d}s.png")
        img.save(dst, quality=95)
        return dst

    out = os.path.join(outdir, f"{slug}.mp4")
    if os.path.exists(out):
        if not force:
            raise SystemExit(f"refusing to overwrite existing render: {out}")
        os.remove(out)

    work = tempfile.mkdtemp(prefix=f"nostalgia-{cid}-")
    wav = os.path.join(work, "bed.wav")
    write_music(wav, concept.get("mood", "winter"), seconds,
                seed=zlib.crc32(cid.encode()) & 0x7fffffff,
                texture=concept.get("texture"), reverb=0.44)

    nframes = int(seconds * FPS)
    cmd = [
        FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
        "-f", "rawvideo", "-pix_fmt", "rgb24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-",
        "-i", wav,
        "-vf", f"fade=t=in:st=0:d=1.0,fade=t=out:st={seconds - 1.8}:d=1.8,format=yuv420p",
        "-af", (f"afade=t=in:st=0:d=0.8,afade=t=out:st={seconds - 2.0}:d=2.0,"
                "loudnorm=I=-16:TP=-1.5:LRA=11"),
        "-c:v", "libx264", "-preset", "medium", "-crf", "22", "-maxrate", "5M", "-bufsize", "10M",
        "-c:a", "aac", "-b:a", "192k", "-ar", "48000",
        "-shortest", "-movflags", "+faststart", out,
    ]
    proc = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    t0 = time.time()
    # slow push + drift: crop a moving window from a slightly oversized plate,
    # keeping the text overlay pinned (sharp) above it.
    K = 1.10
    big = scene.base.resize((int(W * K), int(H * K)), Image.LANCZOS)
    overlay, *_ = make_text_overlay(concept["line"])
    rng = random.Random(f"cam|{cid}")
    ph1, ph2 = rng.uniform(0, 6.28), rng.uniform(0, 6.28)
    try:
        for i in range(nframes):
            t = i / FPS
            zoom = 1.028 + 0.052 * (t / max(seconds, 1))
            cw, ch = int(W * K / zoom), int(H * K / zoom)
            mx, my = big.width - cw, big.height - ch
            ox = int(mx * (0.5 + 0.44 * math.sin(t * 0.24 + ph1)))
            oy = int(my * (0.5 + 0.44 * math.sin(t * 0.19 + ph2)))
            img = big.crop((ox, oy, ox + cw, oy + ch)).resize((W, H), Image.BILINEAR)
            scene.draw(img, t)
            img = look.apply(img, i)
            img.paste(overlay, (0, 0), overlay)
            proc.stdin.write(img.tobytes())
        proc.stdin.close()
        rc = proc.wait()
    finally:
        if proc.poll() is None:
            proc.kill()
    os.unlink(wav)
    os.rmdir(work)
    if rc != 0:
        if os.path.exists(out):
            os.remove(out)
        raise SystemExit(f"ffmpeg failed ({rc})")
    print(f"rendered {out}  {seconds}s  {W}x{H}@{FPS}  "
          f"{os.path.getsize(out) / 1e6:.1f} MB  in {time.time() - t0:.0f}s")
    return out


# ------------------------------------------------------------------ cli
def cmd_list():
    today = date.today()
    for c in load_concepts()["concepts"]:
        d = _days_until(c["anchor"], today)
        flag = "  <-- next" if c.get("status", "available") == "available" and d == min(
            _days_until(x["anchor"], today) for x in load_concepts()["concepts"]
            if x.get("status", "available") == "available") else ""
        print(f"{c.get('status', 'available'):<9} {c['anchor']}  {c['id']:<26} {c['scene']:<17} {c['line']!r}{flag}")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--list", action="store_true")
    g.add_argument("--validate", action="store_true")
    g.add_argument("--next", action="store_true", help="render the next available concept by calendar")
    g.add_argument("--concept", metavar="ID", help="render (or preview) a specific concept id")
    g.add_argument("--revise", metavar="ID", help="re-render an UNPUBLISHED used concept (same slug, better render)")
    ap.add_argument("--still", action="store_true", help="preview: one PNG at --at seconds; no claim")
    ap.add_argument("--at", type=float, default=8.0, help="still frame time in seconds (default 8)")
    ap.add_argument("--out", default=OUTDIR, help="output directory (default: nostalgia/)")
    a = ap.parse_args()

    if a.list:
        cmd_list()
        return
    if a.validate:
        errs = validate_concepts()
        if errs:
            print("FAIL")
            for e in errs:
                print(" -", e)
            sys.exit(1)
        cs = load_concepts()["concepts"]
        used = sum(1 for c in cs if c.get("status") == "used")
        retired = sum(1 for c in cs if c.get("status") == "retired")
        avail = sum(1 for c in cs if c.get("status", "available") == "available")
        print(f"OK — {len(cs)} concepts, {used} used, {retired} retired, {avail} available")
        try:
            import quotes as Q
            for c in cs:
                if c.get("status", "available") == "available":
                    probs = Q.lint(c.get("line", ""))
                    if probs:
                        print(f"WARN quote {c['id']}: {c.get('line')!r} — {'; '.join(probs)}",
                              file=sys.stderr)
        except Exception:
            pass
        return

    if a.revise:
        c = concept_by_id(a.revise)
        slug = f"nostalgia-{c['id']}"
        if c.get("status") != "used":
            raise SystemExit(f"{slug} is {c.get('status')}; --revise is for unused-in-post used renders (use --concept to make it)")
        try:
            pj = json.load(open(os.path.join(REPO, "posts.json"), encoding="utf-8"))
            posted = {x.get("slug") for x in pj.get("posts", []) if x.get("status") in ("posted", "scheduled", "sent")}
        except Exception:
            posted = set()
        if slug in posted:
            raise SystemExit("refusing: that slug is already posted/scheduled — revising would publish twice; add a new concept")
        lockdir = os.path.join(ROOT, ".locks")
        os.makedirs(lockdir, exist_ok=True)
        lock = os.path.join(lockdir, f"{c['id']}.lock")
        try:
            fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
            os.write(fd, str(os.getpid()).encode())
            os.close(fd)
        except FileExistsError:
            raise SystemExit(f"another build holds the lock for {c['id']}")
        try:
            out = render(c, outdir=a.out, force=True)
            data = load_concepts()
            for x in data["concepts"]:
                if x["id"] == c["id"]:
                    x["revised_at"] = datetime.now(timezone.utc).isoformat(timespec="seconds")
            save_concepts(data)
        finally:
            try:
                os.unlink(lock)
            except OSError:
                pass
        print("revised:", c["id"], "->", os.path.relpath(out, REPO))
        return

    if a.next:
        c = next_concept()
    else:
        c = concept_by_id(a.concept)

    cid, slug = c["id"], f"nostalgia-{c['id']}"
    if a.still:
        dst = render(c, outdir=a.out, still=True, still_t=a.at)
        print("still:", dst)
        return

    # claim: refuse if already used, or if a render exists, or a lock is held
    if c.get("status", "available") != "available":
        raise SystemExit(f"{slug} is {c.get('status')}; concepts are single-use — add a new concept instead")
    if os.path.exists(os.path.join(a.out, f"{slug}.mp4")):
        raise SystemExit(f"{slug}.mp4 already exists; concepts are single-use")
    lockdir = os.path.join(ROOT, ".locks")
    os.makedirs(lockdir, exist_ok=True)
    lock = os.path.join(lockdir, f"{cid}.lock")
    try:
        fd = os.open(lock, os.O_CREAT | os.O_EXCL | os.O_WRONLY)
        os.write(fd, str(os.getpid()).encode())
        os.close(fd)
    except FileExistsError:
        raise SystemExit(f"another build holds the lock for {cid} (remove {lock} if stale)")
    try:
        out = render(c, outdir=a.out)
        mark_used(cid, slug)
    finally:
        try:
            os.unlink(lock)
        except OSError:
            pass
    print("claimed concept:", cid, "->", os.path.relpath(out, REPO))


if __name__ == "__main__":
    main()
