#!/usr/bin/env python3
"""Build demo audio for translation/chart.mjs with ElevenLabs TTS (one call per line).

- Uses ELEVENLABS_API_KEY from the environment (or ~/.hermes/workspaces/.env).
- Checks remaining ElevenLabs credits against the exact character count first.
- Caches mp3s in translation/demo/ so reruns cost 0 credits.
- Measures real clip durations, assembles audio.wav (48 kHz, -14 LUFS) and
  rewrites chart.mjs timings so lyrics/translation line up with the voice.

Cost: 1 credit ≈ 1 character of TTS. For the default 4-line French demo ≈ 110 chars.
"""
import json, os, re, subprocess, sys, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEMO = os.path.join(ROOT, "demo")
AUDIO = os.path.join(ROOT, "audio.wav")
CHART = os.path.join(ROOT, "chart.mjs")
VOICE = "EXAVITQu4vr4xnSDxMaL"          # Sarah (premade) — multilingual v2 reads French
MODEL = "eleven_multilingual_v2"
LEAD, GAP, TAIL = 0.5, 0.35, 0.8

LINES = [
    ("Frère Jacques, frère Jacques", "Brother John, brother John"),
    ("Dormez-vous ? Dormez-vous ?", "Are you sleeping? Are you sleeping?"),
    ("Sonnez les matines ! Sonnez les matines !", "Ring the morning bells! Ring the morning bells!"),
    ("Ding ! Ding ! Dong !", "Ding! Ding! Dong!"),
]


def get_key():
    k = os.environ.get("ELEVENLABS_API_KEY")
    if k:
        return k
    env = os.path.expanduser("~/.hermes/workspaces/.env")
    if os.path.exists(env):
        for line in open(env):
            line = line.strip()
            if line.startswith("ELEVENLABS_API_KEY="):
                return line.split("=", 1)[1].strip().strip('"').strip("'")
    print("ELEVENLABS_API_KEY not set (env or ~/.hermes/workspaces/.env)"); sys.exit(2)


def api(path, key, data=None, ctype="application/json"):
    req = urllib.request.Request(
        "https://api.elevenlabs.io" + path,
        data=json.dumps(data).encode() if data is not None else None,
        headers={"xi-api-key": key, "Content-Type": ctype},
    )
    return urllib.request.urlopen(req, timeout=120).read()


def dur(path):
    return float(subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path],
        capture_output=True, text=True, timeout=30).stdout.strip())


def main():
    key = get_key()
    chars = sum(len(t) for t, _ in LINES)
    sub = json.loads(api("/v1/user/subscription", key))
    left = (sub.get("character_limit") or 0) - (sub.get("character_count") or 0)
    print(f"ElevenLabs credits: {left} left; demo needs ~{chars}. Skipping guarded if not enough.")
    if left < chars + 50:
        print("not enough credits - aborting"); sys.exit(1)

    os.makedirs(DEMO, exist_ok=True)
    clips = []
    for i, (fr, _en) in enumerate(LINES):
        mp3 = os.path.join(DEMO, f"line_{i}.mp3")
        if not os.path.exists(mp3):
            print(f"TTS line {i}: {fr!r}")
            body = api(f"/v1/text-to-speech/{VOICE}?output_format=mp3_44100_128", key,
                       {"text": fr, "model_id": MODEL})
            open(mp3, "wb").write(body)
        wav = os.path.join(DEMO, f"line_{i}.wav")
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", mp3,
                        "-ar", "48000", "-ac", "2", "-c:a", "pcm_s16le", wav], check=True)
        clips.append((wav, dur(wav)))

    # silence helpers
    def silence(seconds, name):
        p = os.path.join(DEMO, name)
        subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "lavfi",
                        "-i", "anullsrc=channel_layout=stereo:sample_rate=48000",
                        "-t", f"{seconds:.3f}", "-c:a", "pcm_s16le", p], check=True)
        return p

    parts = [silence(LEAD, "sil_lead.wav")]
    spans = []
    cursor = LEAD
    for i, (wav, d) in enumerate(clips):
        spans.append((round(cursor, 2), round(cursor + d, 2)))
        parts.append(wav)
        cursor += d
        if i < len(clips) - 1:
            g = silence(GAP, f"sil_gap{i}.wav")
            parts.append(g); cursor += GAP
    tail = silence(TAIL, "sil_tail.wav")
    parts.append(tail)
    total = round(cursor + TAIL, 2)

    lst = os.path.join(DEMO, "concat.txt")
    open(lst, "w").write("".join(f"file '{p}'\n" for p in parts))
    raw = os.path.join(DEMO, "audio_raw.wav")
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-f", "concat", "-safe", "0", "-i", lst,
                    "-c", "copy", raw], check=True)
    # loudness-normalize for social (-14 LUFS, -1.0 dBTP, 48 kHz)
    subprocess.run(["ffmpeg", "-y", "-v", "error", "-i", raw, "-af",
                    "loudnorm=I=-14:TP=-1.0:LRA=11", "-ar", "48000", "-c:a", "pcm_s16le", AUDIO], check=True)
    print("wrote", AUDIO, f"{total}s, {len(spans)} lines")

    # rewrite chart timings (preserve header fields by regenerating the module)
    lines_js = ",\n".join(
        f"  {{ start: {s}, end: {e}, text: {json.dumps(fr)}, translation: {json.dumps(en)} }}"
        for (fr, en), (s, e) in zip(LINES, spans))
    chart = f"""// Timed lyric-translation chart: each line pairs the original text with its
// English translation and a [start, end] window in seconds.
// Demo song: Frère Jacques (public domain). Audio built by scripts/build_demo_audio.py.
export const SONG = 'Frère Jacques';
export const ARTIST = 'Traditional (public domain)';
export const SOURCE_LANG = 'French';
export const TARGET_LANG = 'English';
export const WIDTH = 1080;
export const HEIGHT = 1920;
export const FPS = 30;
export const OUTPUT = 'demo-frere-jacques.mp4';
export const DURATION = {total};

export const LINES = [
{lines_js},
];
"""
    open(CHART, "w").write(chart)
    print("updated", CHART, "DURATION", total)


if __name__ == "__main__":
    main()
