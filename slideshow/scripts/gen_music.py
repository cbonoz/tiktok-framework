#!/usr/bin/env python3
"""Generate a background music bed for a slideshow lesson with ElevenLabs Music.

Usage:
  python3 gen_music.py lessons/devils-interval.json      # uses music_prompt + slug
  python3 gen_music.py --prompt "..." --out audio/x.mp3 --seconds 64

Reads ELEVENLABS_API_KEY from ~/.hermes/workspaces/.env (never printed).
Saves the track locally under slideshow/audio/<slug>.mp3 and prints ffprobe
duration/format (bitrate can be silently downgraded by the server — always
trust ffprobe, not the requested output_format).

Requires: requests. The Music API is paid-only (Creator plan verified 2026-12).
"""
import argparse, json, os, subprocess, sys, time
import requests

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))   # slideshow/
ENV = os.path.expanduser("~/.hermes/workspaces/.env")
MODELS = ["music_v2_5", "music_v2", "music_v1"]   # try newest, fall back


def api_key():
    for line in open(ENV, encoding="utf-8"):
        if line.startswith("ELEVENLABS_API_KEY="):
            return line.split("=", 1)[1].strip().strip('"').strip("'")
    sys.exit("ELEVENLABS_API_KEY not found in " + ENV)


def generate(prompt, seconds, out_path):
    key = api_key()
    ms = int(round(seconds * 1000))
    for model in MODELS:
        body = {"prompt": prompt, "music_length_ms": ms, "model_id": model,
                "force_instrumental": True, "generation_mode": "track"}
        t = time.time()
        r = requests.post("https://api.elevenlabs.io/v1/music?output_format=mp3_48000_192",
                          headers={"xi-api-key": key, "Content-Type": "application/json"},
                          json=body, timeout=600)
        if r.status_code == 200:
            os.makedirs(os.path.dirname(out_path), exist_ok=True)
            open(out_path, "wb").write(r.content)
            print(f"[{model}] ok {len(r.content)/1e6:.2f} MB in {time.time()-t:.0f}s -> {out_path}")
            return model
        print(f"[{model}] HTTP {r.status_code}: {r.text[:200]}")
        if r.status_code not in (400, 404, 422):
            sys.exit("music generation failed: " + r.text[:300])
    sys.exit("no music model accepted the request")


def probe(path):
    j = json.loads(subprocess.run(["ffprobe", "-v", "error", "-show_entries",
        "format=duration,bit_rate:stream=codec_name,sample_rate,channels,bit_rate",
        "-of", "json", path], capture_output=True, text=True).stdout or "{}")
    d = float(j.get("format", {}).get("duration", 0))
    st = (j.get("streams") or [{}])[0]
    v = subprocess.run(["ffmpeg", "-hide_banner", "-i", path, "-af", "volumedetect",
                        "-f", "null", "-"], capture_output=True, text=True)
    mean = [l.split("mean_volume:")[1].strip() for l in v.stderr.splitlines() if "mean_volume:" in l]
    print(f"  probe: {d:.1f}s  {st.get('codec_name')}  {st.get('sample_rate')} Hz  "
          f"{st.get('channels')}ch  {st.get('bit_rate')}  mean_volume={mean[0] if mean else '?'}")
    if d < 5 or (mean and float(mean[0].split()[0]) < -45):
        sys.exit("generated audio looks silent/short — not usable")
    return d


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("lesson", nargs="?")
    ap.add_argument("--prompt"); ap.add_argument("--out"); ap.add_argument("--seconds", type=float, default=66)
    a = ap.parse_args()
    if a.lesson:
        L = json.load(open(a.lesson, encoding="utf-8"))
        slug = L["slug"]; prompt = a.prompt or L.get("music_prompt")
        if not prompt:
            sys.exit("lesson JSON has no music_prompt")
        out = a.out or os.path.join(ROOT, L.get("audio_file") or f"audio/{slug}.mp3")
        secs = a.seconds if a.seconds != 66 else L.get("music_seconds", 66)
    else:
        if not a.prompt or not a.out:
            sys.exit("give a lesson JSON or --prompt and --out")
        prompt, out, secs = a.prompt, a.out, a.seconds
    model = generate(prompt, secs, out)
    with open(out + ".json", "w") as f:
        json.dump({"model": model, "prompt": prompt, "seconds": secs, "file": os.path.basename(out)}, f, indent=1)
    probe(out)


if __name__ == "__main__":
    main()
