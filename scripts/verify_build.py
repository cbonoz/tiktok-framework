#!/usr/bin/env python3
"""Build/health gate for tiktok-framework.

Checks, each independently reported (exit 1 if any fails):
  1. Python syntax of every .py file (compiled in memory, no bytecode written)
  2. JS/MJS parse with `node --check` (falls back to module parse for ESM .js)
  3. Every .json file parses
  4. Slideshow lesson JSONs: valid schema, slug, >=60 s runtime, kinds, audio files exist
  5. Slideshow Chrome smoke build (`build_slideshow.py --still` into a temp dir)
  6. scripts/check_post.py runs against the exported ledger

Usage: python3 scripts/verify_build.py
"""
import json, os, shutil, subprocess, sys, tempfile

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SKIP_DIRS = {"node_modules", ".git", "frames", "preview"}
CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
NODE_CANDIDATES = ["/opt/homebrew/bin/node", "/usr/local/bin/node", shutil.which("node") or ""]

failures = []
passes = []


def ok(msg):
    passes.append(msg)
    print("PASS", msg)


def fail(msg):
    failures.append(msg)
    print("FAIL", msg)


def walk_files(exts):
    for dirpath, dirnames, filenames in os.walk(ROOT):
        dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
        for fn in filenames:
            if os.path.splitext(fn)[1] in exts:
                yield os.path.join(dirpath, fn)


def check_python():
    bad = 0
    for p in walk_files({".py"}):
        rel = os.path.relpath(p, ROOT)
        try:
            with open(p, "r", encoding="utf-8") as f:
                compile(f.read(), p, "exec")
        except Exception as e:
            fail("python syntax %s: %s" % (rel, str(e)[:160]))
            bad += 1
    if not bad:
        ok("python syntax (%d files)" % sum(1 for _ in walk_files({".py"})))


def node_bin():
    for c in NODE_CANDIDATES:
        if c and os.path.exists(c):
            return c
    return None


def check_js():
    node = node_bin()
    if not node:
        fail("node not found (JS check skipped)")
        return
    bad = 0
    n = 0
    for p in walk_files({".js", ".mjs"}):
        n += 1
        rel = os.path.relpath(p, ROOT)
        r = subprocess.run([node, "--check", p], capture_output=True, text=True)
        if r.returncode != 0 and p.endswith(".js"):
            # ESM .js inside a commonjs package: parse as module from stdin
            with open(p, "rb") as f:
                r = subprocess.run([node, "--input-type=module", "--check"],
                                   stdin=f, capture_output=True, text=True)
        if r.returncode != 0:
            fail("js syntax %s: %s" % (rel, (r.stderr or "").strip()[:160]))
            bad += 1
    if not bad:
        ok("js syntax (%d files)" % n)


def check_json():
    bad = 0
    n = 0
    for p in walk_files({".json"}):
        n += 1
        try:
            with open(p, "r", encoding="utf-8") as f:
                json.load(f)
        except Exception as e:
            fail("json %s: %s" % (os.path.relpath(p, ROOT), str(e)[:160]))
            bad += 1
    if not bad:
        ok("json parses (%d files)" % n)


def check_lessons():
    ldir = os.path.join(ROOT, "slideshow", "lessons")
    if not os.path.isdir(ldir):
        fail("slideshow/lessons missing")
        return
    lessons = sorted(f for f in os.listdir(ldir) if f.endswith(".json"))
    if not lessons:
        fail("no lesson JSONs found")
        return
    bad = 0
    for fn in lessons:
        p = os.path.join(ldir, fn)
        try:
            L = json.load(open(p, encoding="utf-8"))
        except Exception as e:
            fail("lesson %s parse: %s" % (fn, e))
            bad += 1
            continue
        errs = []
        if not L.get("slug"):
            errs.append("missing slug")
        slides = L.get("slides") or []
        if not (6 <= len(slides) <= 12):
            errs.append("slides=%d (want 6-12)" % len(slides))
        kinds = {"cover", "point", "quote", "outro"}
        for i, s in enumerate(slides):
            if s.get("kind", "point") not in kinds:
                errs.append("slide %d bad kind %r" % (i + 1, s.get("kind")))
        total = float(L.get("seconds_per_slide", 8)) * len(slides)
        if total < 60:
            errs.append("runtime %.0fs < 60s" % total)
        af = L.get("audio_file")
        if af and not os.path.exists(os.path.join(ROOT, "slideshow", af)):
            errs.append("audio_file missing: %s" % af)
        if errs:
            fail("lesson %s: %s" % (fn, "; ".join(errs)))
            bad += 1
    if not bad:
        ok("slideshow lessons schema (%d lessons)" % len(lessons))


def check_slideshow_smoke():
    if not os.path.exists(CHROME):
        fail("Chrome not found for slideshow smoke build")
        return
    ldir = os.path.join(ROOT, "slideshow", "lessons")
    lessons = sorted(f for f in os.listdir(ldir) if f.endswith(".json"))
    if not lessons:
        return
    tmp = tempfile.mkdtemp(prefix="verify-slideshow-")
    try:
        lesson = os.path.join(ldir, lessons[0])
        r = subprocess.run([sys.executable, os.path.join(ROOT, "slideshow", "scripts", "build_slideshow.py"),
                            lesson, "--still", "--out", tmp],
                           capture_output=True, text=True, timeout=300)
        if r.returncode != 0:
            fail("slideshow --still (%s): %s" % (lessons[0], (r.stderr or r.stdout).strip()[-200:]))
            return
        slug = json.load(open(lesson, encoding="utf-8"))["slug"]
        d = os.path.join(tmp, "preview-" + slug)
        pngs = [f for f in os.listdir(d)] if os.path.isdir(d) else []
        expect = len(json.load(open(lesson, encoding="utf-8"))["slides"])
        if len(pngs) == expect:
            ok("slideshow still render (%s, %d slides)" % (lessons[0], len(pngs)))
        else:
            fail("slideshow still render: got %d/%d PNGs" % (len(pngs), expect))
    except Exception as e:
        fail("slideshow smoke build error: %s" % str(e)[:200])
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def nostalgia_py():
    """A Python that can import PIL + numpy (the render needs them)."""
    for cand in (sys.executable, "/usr/bin/python3", "/opt/homebrew/bin/python3"):
        try:
            r = subprocess.run([cand, "-c", "import PIL, numpy"], capture_output=True, timeout=30)
            if r.returncode == 0:
                return cand
        except Exception:
            continue
    return sys.executable


def check_nostalgia():
    script = os.path.join(ROOT, "nostalgia", "scripts", "build_nostalgia.py")
    if not os.path.exists(script):
        fail("nostalgia build script missing")
        return
    r = subprocess.run([nostalgia_py(), script, "--validate"], capture_output=True, text=True)
    if r.returncode != 0:
        fail("nostalgia concepts: " + ((r.stdout or r.stderr).strip()[:300]))
        return
    ok("nostalgia concepts (%s)" % (r.stdout.strip().replace("OK — ", "")))


def check_nostalgia_smoke():
    script = os.path.join(ROOT, "nostalgia", "scripts", "build_nostalgia.py")
    concepts_file = os.path.join(ROOT, "nostalgia", "concepts.json")
    if not (os.path.exists(script) and os.path.exists(concepts_file)):
        fail("nostalgia smoke: files missing")
        return
    try:
        cs = json.load(open(concepts_file, encoding="utf-8"))["concepts"]
        pick = next((c for c in cs if c.get("status", "available") == "available"), cs[0])
    except Exception as e:
        fail("nostalgia smoke: %s" % e)
        return
    tmp = tempfile.mkdtemp(prefix="verify-nostalgia-")
    try:
        r = subprocess.run([nostalgia_py(), script, "--concept", pick["id"], "--still",
                            "--at", "4", "--out", tmp], capture_output=True, text=True, timeout=180)
        png = os.path.join(tmp, "preview-nostalgia-%s" % pick["id"], "frame-04s.png")
        if r.returncode == 0 and os.path.exists(png):
            ok("nostalgia still render (%s, %s)" % (pick["id"], pick["scene"]))
        else:
            fail("nostalgia still render (%s): %s" % (pick["id"], (r.stderr or r.stdout).strip()[-200:]))
    except Exception as e:
        fail("nostalgia smoke error: %s" % str(e)[:200])
    finally:
        shutil.rmtree(tmp, ignore_errors=True)


def check_check_post():
    p = os.path.join(ROOT, "scripts", "check_post.py")
    if not os.path.exists(p):
        fail("scripts/check_post.py missing")
        return
    r = subprocess.run([sys.executable, p, "__verify_nonsense_slug__"], capture_output=True, text=True)
    if r.returncode in (0, 1):
        ok("scripts/check_post.py runs")
    else:
        fail("scripts/check_post.py exit %s: %s" % (r.returncode, (r.stderr or "")[:160]))


def main():
    check_python()
    check_js()
    check_json()
    check_lessons()
    check_slideshow_smoke()
    check_nostalgia()
    check_nostalgia_smoke()
    check_check_post()
    print("\n%d passed, %d failed" % (len(passes), len(failures)))
    sys.exit(1 if failures else 0)


if __name__ == "__main__":
    main()
