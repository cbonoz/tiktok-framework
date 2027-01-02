#!/usr/bin/env python3
"""Fetch, cache and inspect real nature footage for the nostalgia format.

Sources are CC0 / CC BY videos on Wikimedia Commons (see footage.json for the
license, author and page link of each clip).  Files are downloaded once into
nostalgia/footage_cache/ (gitignored), never re-fetched, and capped in size
(15 MB default) — nothing huge is pulled just to try it.

    python3 footage.py --list
    python3 footage.py --fetch all
    python3 footage.py --fetch snow-wuhan beach-kochi
    python3 footage.py --info snow-wuhan
    python3 footage.py --size

The cache manifest (footage_cache/manifest.json) records sha256, bytes,
duration, resolution and fps, so a renderer can pick clips without re-probing.
"""
import argparse
import hashlib
import json
import os
import subprocess
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
FOOTAGE = os.path.join(ROOT, "footage.json")
CACHE = os.path.join(ROOT, "footage_cache")
MANIFEST = os.path.join(CACHE, "manifest.json")
FFPROBE = "/opt/homebrew/bin/ffprobe"
UA = "nostalwaves/1.0 (personal project; contact chrisdistrict@gmail.com)"


def load_footage():
    with open(FOOTAGE, encoding="utf-8") as f:
        return json.load(f)


def load_manifest():
    if os.path.exists(MANIFEST):
        try:
            with open(MANIFEST, encoding="utf-8") as f:
                return json.load(f)
        except Exception:
            pass
    return {}


def save_manifest(m):
    os.makedirs(CACHE, exist_ok=True)
    tmp = MANIFEST + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(m, f, indent=1, sort_keys=True)
    os.replace(tmp, MANIFEST)


def clip_path(c):
    ext = os.path.splitext(c["url"].split("?")[0])[1] or ".webm"
    return os.path.join(CACHE, c["id"] + ext)


def probe(path):
    try:
        out = subprocess.run(
            [FFPROBE, "-v", "error", "-select_streams", "v:0",
             "-show_entries", "stream=width,height,r_frame_rate,codec_name,duration",
             "-show_entries", "format=duration", "-of", "json", path],
            capture_output=True, text=True, timeout=60).stdout
        d = json.loads(out)
        st = (d.get("streams") or [{}])[0]
        w, h = st.get("width"), st.get("height")
        fr = st.get("r_frame_rate", "0/1")
        try:
            num, den = fr.split("/")
            fps = round(float(num) / float(den), 2) if float(den) else 0
        except Exception:
            fps = 0
        dur = st.get("duration") or (d.get("format") or {}).get("duration")
        return dict(width=w, height=h, fps=fps, duration=round(float(dur), 2) if dur else None,
                    codec=st.get("codec_name"))
    except Exception as e:
        return dict(error=str(e)[:120])


def download(url, dest, cap_bytes):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    n = 0
    h = hashlib.sha256()
    tmp = dest + ".part"
    with urllib.request.urlopen(req, timeout=120) as r, open(tmp, "wb") as f:
        total = r.headers.get("Content-Length")
        if total and int(total) > cap_bytes:
            raise RuntimeError(f"too large ({int(total) / 1e6:.1f} MB > cap {cap_bytes / 1e6:.0f} MB)")
        while True:
            chunk = r.read(262144)
            if not chunk:
                break
            n += len(chunk)
            if n > cap_bytes:
                f.close()
                os.unlink(tmp)
                raise RuntimeError(f"aborted at cap {cap_bytes / 1e6:.0f} MB")
            f.write(chunk)
            h.update(chunk)
    os.replace(tmp, dest)
    return n, h.hexdigest()


def cmd_fetch(ids, max_mb, force=False):
    data = load_footage()
    clips = {c["id"]: c for c in data["clips"]}
    man = load_manifest()
    want = list(clips) if ids == ["all"] else ids
    os.makedirs(CACHE, exist_ok=True)
    for cid in want:
        if cid not in clips:
            print("unknown clip:", cid)
            continue
        c = clips[cid]
        path = clip_path(c)
        if os.path.exists(path) and not force:
            info = man.get(cid) or {}
            print(f"cached  {cid:22s} {os.path.getsize(path) / 1e6:5.1f} MB  "
                  f"{info.get('width')}x{info.get('height')} {info.get('duration')}s")
            continue
        try:
            mb = max_mb * 1024 * 1024
            n, sha = download(c["url"], path, mb)
            info = probe(path)
            info.update(sha256=sha, bytes=n, fetched_at=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                        license=c.get("license"), author=c.get("author"), page=c.get("page"))
            man[cid] = info
            save_manifest(man)
            print(f"fetched {cid:22s} {n / 1e6:5.1f} MB  {info.get('width')}x{info.get('height')} "
                  f"fps={info.get('fps')} dur={info.get('duration')}s")
        except Exception as e:
            if os.path.exists(path + ".part"):
                os.unlink(path + ".part")
            print(f"FAILED  {cid:22s} {e}")
    return man


def cmd_list():
    data = load_footage()
    man = load_manifest()
    for c in data["clips"]:
        info = man.get(c["id"], {})
        cached = os.path.exists(clip_path(c))
        state = f"{info.get('width')}x{info.get('height')} {info.get('duration')}s" if cached else "-"
        print(f"{c['id']:22s} {c.get('license', '?'):12s} {'cache' if cached else '     '}  "
              f"{state:22s} {' '.join(c.get('tags', []))}")


def cmd_size():
    if not os.path.isdir(CACHE):
        print("no cache")
        return
    tot = 0
    for fn in sorted(os.listdir(CACHE)):
        p = os.path.join(CACHE, fn)
        if os.path.isfile(p):
            tot += os.path.getsize(p)
    print(f"footage_cache: {tot / 1e6:.1f} MB")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--list", action="store_true")
    g.add_argument("--fetch", nargs="+", metavar="ID", help="clip id(s) or 'all'")
    g.add_argument("--info", metavar="ID")
    g.add_argument("--size", action="store_true")
    ap.add_argument("--max-mb", type=float, default=None)
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    if a.list:
        cmd_list()
    elif a.size:
        cmd_size()
    elif a.info:
        man = load_manifest()
        print(json.dumps(man.get(a.info, {"error": "not cached; run --fetch " + a.info}), indent=1))
    else:
        cap = a.max_mb or float(load_footage().get("max_download_mb", 15))
        cmd_fetch(a.fetch, cap, force=a.force)


if __name__ == "__main__":
    main()
