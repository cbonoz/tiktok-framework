#!/usr/bin/env python3
"""Fetch an ORIGINAL audio track for a translation cut and master it to audio.wav.

Give it a local file, a direct audio URL, or a page URL (yt-dlp):

  python3 scripts/fetch_audio.py --file /path/track.mp3 --start 46.5 --duration 64
  python3 scripts/fetch_audio.py --url "https://archive.org/download/<item>/<file>.mp3" --start 46 --duration 62
  python3 scripts/fetch_audio.py --url "https://www.youtube.com/watch?v=..." --start 46 --duration 62

What it does:
  1. obtains the source (copy / curl / `yt-dlp -f bestaudio`)
  2. cuts [--start, --start+duration] if given (otherwise uses the whole track)
  3. strips video, resamples to 48 kHz stereo, loudness-normalizes -14 LUFS / -1.0 dBTP
  4. writes translation/audio.wav (or --out) and prints source + duration

RIGHTS: this only fetches — clearing the audio is on you. Prefer public-domain /
CC / licensed tracks (e.g. archive.org), or use a cleared recording; do not
re-upload a commercial master you have no rights to.
"""
import argparse, os, shutil, subprocess, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def run(cmd, **kw):
    return subprocess.run(cmd, capture_output=True, text=True, **kw)


def main():
    ap = argparse.ArgumentParser()
    g = ap.add_mutually_exclusive_group(required=True)
    g.add_argument("--file", help="local audio/video file")
    g.add_argument("--url", help="direct audio URL or page URL (via yt-dlp)")
    ap.add_argument("--start", type=float, default=None)
    ap.add_argument("--duration", type=float, default=None)
    ap.add_argument("--out", default=os.path.join(ROOT, "audio.wav"))
    a = ap.parse_args()

    src = a.file
    if a.url:
        is_audio_file = any(a.url.lower().split("?")[0].endswith(ext)
                            for ext in (".mp3", ".m4a", ".ogg", ".wav", ".flac", ".opus"))
        if is_audio_file:
            src = os.path.join("/tmp", "translation_src_" + os.path.basename(a.url.split("?")[0]))
            r = run(["curl", "-sL", "--fail", "--max-time", "240", "-o", src, a.url])
            if r.returncode != 0:
                print("curl failed:", r.stderr[-300:]); sys.exit(1)
        else:
            ytdlp = shutil.which("yt-dlp") or "/opt/homebrew/bin/yt-dlp"
            if not os.path.exists(ytdlp):
                print("yt-dlp not found - pass a direct audio URL with --url or use --file"); sys.exit(2)
            tmpl = os.path.join("/tmp", "translation_src_%(id)s.%(ext)s")
            r = run([ytdlp, "--no-playlist", "-f", "bestaudio/best", "-o", tmpl,
                     "--print", "after_move:filepath", "--no-warnings", a.url], timeout=300)
            lines = [l for l in r.stdout.splitlines() if l.strip().startswith("/")]
            if not lines:
                print("yt-dlp failed:", (r.stdout + r.stderr)[-400:]); sys.exit(1)
            src = lines[-1]
    if not src or not os.path.exists(src):
        print("source missing:", src); sys.exit(1)

    raw = "/tmp/translation_cut_raw.wav"
    cmd = ["ffmpeg", "-y", "-v", "error"]
    if a.start is not None:
        cmd += ["-ss", str(a.start)]
    if a.duration is not None:
        cmd += ["-t", str(a.duration)]
    cmd += ["-i", src, "-vn", "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", raw]
    r = run(cmd)
    if r.returncode != 0:
        print("ffmpeg decode failed:", r.stderr[-400:]); sys.exit(1)
    r = run(["ffmpeg", "-y", "-v", "error", "-i", raw, "-af",
             "loudnorm=I=-14:TP=-1.0:LRA=11", "-ar", "48000", "-c:a", "pcm_s16le", a.out])
    if r.returncode != 0:
        print("loudnorm failed:", r.stderr[-300:]); sys.exit(1)
    dur = run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
               "-of", "csv=p=0", a.out]).stdout.strip()
    print(f"wrote {a.out}  ({dur}s)  source: {a.url or a.file}"
          + (f"  segment: {a.start}+{a.duration}s" if a.start is not None else ""))


if __name__ == "__main__":
    main()
