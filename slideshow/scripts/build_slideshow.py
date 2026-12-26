#!/usr/bin/env python3
"""Build a slideshow lesson video from a lesson JSON.

Usage:
  python3 build_slideshow.py lessons/devils-interval.json
  python3 build_slideshow.py lessons/four-chords.json --out ../../slideshow

Output: slideshow/slideshow-<slug>.mp4 (1080x1920, 30 fps, H.264 + AAC bed)
Each slide is an editorial 9:16 card rendered by headless Chrome from
template.html. A quiet synthesized chord bed (music-theory friendly) is muxed
in: `"audio": "progression" | "tritone" | "none"`.

Requires: Chrome + ffmpeg (no Python packages).
"""
import argparse, html, json, math, os, shutil, subprocess, sys, tempfile, wave

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)                       # slideshow/
TEMPLATE = os.path.join(ROOT, "template.html")
FPS = 30
SR = 48000

CHROME_CANDIDATES = [
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    "/Applications/Chromium.app/Contents/MacOS/Chromium",
    shutil.which("google-chrome") or "",
    shutil.which("chromium") or "",
]
FFMPEG = shutil.which("ffmpeg") or "/opt/homebrew/bin/ffmpeg"


def esc(s):
    # accept pre-escaped entities in lesson JSON (&ldquo; &#9837; ...) and re-escape safely
    return html.escape(html.unescape(str(s or "")))


def find_chrome():
    for c in CHROME_CANDIDATES:
        if c and os.path.exists(c):
            return c
    sys.exit("No Chrome/Chromium found for headless rendering.")


# ---------------------------------------------------------------- slide HTML
def cover_html(s):
    title = esc(s.get("title", "")).replace("\n", "<br>")
    if s.get("accent"):
        title += ' <span class="accent">' + esc(s["accent"]).replace("\n", "<br>") + "</span>"
    sub = f'<div class="sub">{esc(s.get("sub", ""))}</div>' if s.get("sub") else ""
    return (f'<div class="kicker">{esc(s.get("eyebrow", ""))}</div>'
            f'<div class="title">{title}</div>{sub}')


def point_html(s):
    big = str(s.get("big", ""))
    cls = "big"
    if len(big) > 22:
        cls += " small"
    elif len(big) > 12:
        cls += " medium"
    body = f'<div class="body">{s.get("body", "")}</div>' if s.get("body") else ""
    head = f'<div class="headline">{esc(s.get("headline", ""))}</div>' if s.get("headline") else ""
    kick = f'<div class="kicker">{esc(s.get("kicker", ""))}</div>' if s.get("kicker") else ""
    return (f'{kick}<div class="{cls}">{esc(big)}</div>{head}{body}')


def quote_html(s):
    return (f'<div class="kicker">{esc(s.get("kicker", "QUOTE"))}</div>'
            f'<div class="title small">&ldquo;{esc(s.get("text", ""))}&rdquo;</div>'
            f'<div class="sub">&mdash; {esc(s.get("by", ""))}</div>')


def outro_html(s):
    bullets = "".join(f"<li>{esc(b)}</li>" for b in s.get("bullets", []))
    ul = f'<ul class="points">{bullets}</ul>' if bullets else ""
    src = f'<div class="source">{esc(s.get("source", ""))}</div>' if s.get("source") else ""
    return (f'<div class="kicker">{esc(s.get("kicker", "THE TAKEAWAY"))}</div>'
            f'<div class="title small">{esc(s.get("title", "")).replace(chr(10), "<br>")}</div>'
            f'{ul}{src}')


RENDERERS = {"cover": cover_html, "point": point_html, "quote": quote_html, "outro": outro_html}


def build_html(lesson, idx, total):
    slide = lesson["slides"][idx]
    kind = slide.get("kind", "point")
    if kind not in RENDERERS:
        sys.exit(f"unknown slide kind {kind!r}")
    tpl = open(TEMPLATE, encoding="utf-8").read()
    dots = "".join('<span class="on"></span>' if i == idx else "<span></span>" for i in range(total))
    out = (tpl.replace("{{TOP_LEFT}}", esc(lesson.get("topic", "")))
              .replace("{{TOP_RIGHT}}", f"{idx + 1:02d} / {total:02d}")
              .replace("{{CONTENT}}", RENDERERS[kind](slide))
              .replace("{{DOTS}}", dots)
              .replace("{{FOOT_TAG}}", esc(lesson.get("tag", "a short lesson"))))
    return out


# ---------------------------------------------------------------- audio bed
A4 = 440.0
def midi_hz(m):
    return A4 * (2.0 ** ((m - 69) / 12.0))


def _envelope(t, dur, attack=0.7, release=1.1):
    if t < attack:
        return t / attack
    if t > dur - release:
        return max(0.0, (dur - t) / release)
    return 1.0


def _render_bed(seconds, kind):
    """Return (left, right) float lists. Pure-stdlib sine pad; one chord per step."""
    n = int(SR * seconds)
    left = [0.0] * n
    right = [0.0] * n
    if kind == "progression":
        chords = [[60, 64, 67], [55, 59, 62], [57, 60, 64], [53, 57, 60]]  # C G Am F
        step = 4.0
    elif kind == "tritone":
        chords = [[59, 65], [60, 64, 67]]   # B3+F4 (tritone) -> C major resolve
        step = 4.0
    else:
        return None, None
    t0 = 0.0
    ci = 0
    while t0 < seconds:
        notes = chords[ci % len(chords)]
        dur = min(step, seconds - t0)
        i0 = int(t0 * SR); i1 = min(n, int((t0 + dur) * SR))
        for m in notes:
            f = midi_hz(m)
            wl = 2 * math.pi * (f * 0.9993) / SR
            wr = 2 * math.pi * (f * 1.0007) / SR
            for i in range(i0, i1):
                t = (i - i0) / SR
                e = _envelope(t, dur) * 0.11
                left[i] += math.sin(wl * i) * e
                right[i] += math.sin(wr * i) * e
        t0 += step
        ci += 1
    fade = int(SR * 0.6)
    for i in range(min(fade, n)):
        g = i / fade
        left[i] *= g; right[i] *= g
        left[n - 1 - i] *= g; right[n - 1 - i] *= g
    return left, right


def write_bed(path, seconds, kind):
    left, right = _render_bed(seconds, kind)
    if left is None:
        return False
    w = wave.open(path, "w")
    w.setnchannels(2); w.setsampwidth(2); w.setframerate(SR)
    frames = bytearray()
    for l, r in zip(left, right):
        frames += int(max(-1.0, min(1.0, l)) * 32767).to_bytes(2, "little", signed=True)
        frames += int(max(-1.0, min(1.0, r)) * 32767).to_bytes(2, "little", signed=True)
    w.writeframes(bytes(frames)); w.close()
    return True



def measure_loudness(path, target=-16.0):
    """First loudnorm pass -> measured_* values for a linear-gain second pass."""
    r = subprocess.run([FFMPEG, "-hide_banner", "-i", path, "-af",
                        f"loudnorm=I={target}:TP=-1.5:LRA=11:print_format=json",
                        "-f", "null", "-"], capture_output=True, text=True)
    txt = r.stderr
    j = json.loads(txt[txt.rindex("{"): txt.rindex("}") + 1])
    return (f"loudnorm=I={target}:TP=-1.5:LRA=11:linear=true:"
            f"measured_I={j['input_i']}:measured_LRA={j['input_lra']}:"
            f"measured_TP={j['input_tp']}:measured_thresh={j['input_thresh']}:"
            f"offset={j['target_offset']}")

# ---------------------------------------------------------------- render
def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("lesson")
    ap.add_argument("--out", default=None, help="output dir (default: slideshow/)")
    ap.add_argument("--keep-frames", action="store_true")
    ap.add_argument("--still", action="store_true", help="render PNGs only (no video/audio)")
    a = ap.parse_args()
    lesson = json.load(open(a.lesson, encoding="utf-8"))
    slug = lesson["slug"]
    outdir = a.out or ROOT
    work = tempfile.mkdtemp(prefix=f"slideshow-{slug}-")
    chrome = find_chrome()
    nslides = len(lesson["slides"])
    dwell = float(lesson.get("seconds_per_slide", 8))
    frames = []
    try:
        for i in range(nslides):
            html_path = os.path.join(work, f"slide_{i+1:02d}.html")
            png = os.path.join(work, f"slide_{i+1:02d}.png")
            open(html_path, "w", encoding="utf-8").write(build_html(lesson, i, nslides))
            prof = os.path.join(work, f"chrome-{i}")
            r = subprocess.run([chrome, "--headless=new", "--disable-gpu", "--hide-scrollbars",
                                "--no-first-run", f"--user-data-dir={prof}",
                                "--window-size=1080,1920", "--force-device-scale-factor=1",
                                f"--screenshot={png}", "file://" + html_path],
                               capture_output=True, text=True, timeout=120)
            if not os.path.exists(png):
                sys.exit(f"chrome render failed on slide {i+1}: {r.stderr[-400:]}")
            frames.append(png)
        if a.still:
            dst = os.path.join(outdir, f"preview-{slug}")
            shutil.rmtree(dst, ignore_errors=True); os.makedirs(dst, exist_ok=True)
            for i, p in enumerate(frames, 1):
                shutil.copyfile(p, os.path.join(dst, f"slide_{i:02d}.png"))
            print("stills:", dst); return
        seconds = dwell * nslides
        # audio: a generated track (audio_file, e.g. ElevenLabs Music via
        # gen_music.py) takes precedence over the synthesized chord bed.
        audio_src = lesson.get("audio_file")
        if audio_src:
            candidate = audio_src if os.path.isabs(audio_src) else os.path.join(ROOT, audio_src)
        else:
            candidate = None
        has_audio = bool(candidate and os.path.exists(candidate))
        bed = candidate or os.path.join(work, "bed.wav")
        if not has_audio:
            has_audio = write_bed(bed, seconds, lesson.get("audio", "none"))
        lst = os.path.join(work, "slides.txt")
        with open(lst, "w") as f:
            for i, p in enumerate(frames):
                f.write(f"file '{p}'\nduration {dwell}\n")
            f.write(f"file '{frames[-1]}'\n")      # concat quirk: last file repeated
        out = os.path.join(outdir, f"slideshow-{slug}.mp4")
        cmd = [FFMPEG, "-y", "-hide_banner", "-loglevel", "error",
               "-f", "concat", "-safe", "0", "-i", lst]
        if has_audio:
            cmd += ["-i", bed]
        cmd += ["-r", str(FPS), "-c:v", "libx264", "-preset", "slow",
                "-crf", "18", "-pix_fmt", "yuv420p"]
        if has_audio:
            target = -16 if candidate else -18
            loud = measure_loudness(bed, target) if candidate else f"loudnorm=I={target}:TP=-1.5:LRA=11"
            af = (f"afade=t=in:st=0:d=0.6,afade=t=out:st={seconds - 2.0}:d=2.0,{loud}")
            cmd += ["-c:a", "aac", "-b:a", "192k", "-ar", str(SR), "-af", af,
                    "-t", str(seconds)]
        cmd += ["-shortest", "-movflags", "+faststart", out]
        r = subprocess.run(cmd, capture_output=True, text=True, timeout=900)
        if r.returncode != 0:
            sys.exit("ffmpeg failed: " + r.stderr[-800:])
        pr = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0",
                             "-show_entries", "stream=width,height,r_frame_rate",
                             "-show_entries", "format=duration", "-of", "json", out],
                            capture_output=True, text=True)
        j = json.loads(pr.stdout or "{}")
        dur = float(j.get("format", {}).get("duration", 0))
        st = (j.get("streams") or [{}])[0]
        print(f"{out}  {dur:.1f}s  {st.get('width')}x{st.get('height')}  {st.get('r_frame_rate')}  "
              f"{os.path.getsize(out)/1e6:.1f} MB  audio={'yes' if has_audio else 'no'} "
              f"({os.path.basename(bed) if has_audio else 'silent'})")
        if a.keep_frames:
            kd = os.path.join(outdir, f"frames-{slug}")
            shutil.rmtree(kd, ignore_errors=True); os.makedirs(kd)
            for i, p in enumerate(frames, 1):
                shutil.copyfile(p, os.path.join(kd, f"slide_{i:02d}.png"))
    finally:
        shutil.rmtree(work, ignore_errors=True)


if __name__ == "__main__":
    main()
