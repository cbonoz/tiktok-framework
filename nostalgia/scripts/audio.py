"""Generative ambient bed for the nostalgia format.

A quiet felt-piano arpeggio over a slow four-chord loop, with a low root and a
little air.  Pure numpy -> 48 kHz stereo WAV.  No samples, no API, no licensing.

    write_music(path, mood, seconds, seed)
"""
import math
import wave

import numpy as np

SR = 48000

# Four-bar chord loops, voiced for soft close harmony.  MIDI note numbers.
MOODS = {
    "winter": {                      # Fmaj7 | Dm7 | Bbmaj7 | C
        "bpm": 58,
        "prog": [[53, 57, 60, 64], [50, 53, 57, 60], [46, 50, 53, 57], [48, 52, 55, 59]],
        "melody": [69, 72, 74, 76, 72, 69],
        "air": 0.020,
    },
    "autumn": {                      # Am7 | Fmaj7 | C | G
        "bpm": 56,
        "prog": [[45, 48, 52, 55], [41, 45, 48, 52], [48, 52, 55, 60], [43, 47, 50, 55]],
        "melody": [72, 69, 67, 64, 67, 72],
        "air": 0.022,
    },
    "summer": {                      # Dmaj7 | Bm7 | G | A
        "bpm": 56,
        "prog": [[50, 54, 57, 61], [47, 50, 54, 57], [43, 47, 50, 54], [45, 49, 52, 56]],
        "melody": [74, 73, 69, 66, 69, 74],
        "air": 0.026,
    },
    "cold": {                        # Cmaj7 | Am7 | Fmaj7 | G
        "bpm": 54,
        "prog": [[48, 52, 55, 59], [45, 48, 52, 55], [41, 45, 48, 52], [43, 47, 50, 55]],
        "melody": [71, 72, 74, 76, 74, 72],
        "air": 0.018,
    },
}


def _hz(m):
    return 440.0 * 2.0 ** ((m - 69) / 12.0)


def _note(freq, dur, amp):
    """Soft struck-string tone with two decaying partials."""
    n = max(1, int(dur * SR))
    t = np.arange(n, dtype=np.float32) / SR
    env = (1.0 - np.exp(-t / 0.012)) * np.exp(-t / (dur * 0.34))
    sig = (np.sin(2 * np.pi * freq * t)
           + 0.28 * np.sin(4 * np.pi * freq * t) * np.exp(-t * 1.3)
           + 0.10 * np.sin(6 * np.pi * freq * t) * np.exp(-t * 1.9))
    sig *= env * amp
    fade = min(n, int(0.03 * SR))
    sig[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)
    return sig


def _add(buf, start, sig, pan=0.5):
    i0 = int(start * SR)
    if i0 >= len(buf) or i0 < 0:
        return
    n = min(len(sig), len(buf) - i0)
    buf[i0:i0 + n] += sig[:n]


def _render_channel(seconds, mood, rng, right=None):
    M = MOODS.get(mood) or MOODS["winter"]
    bpm = M["bpm"]
    beat = 60.0 / bpm
    bar = 4.0 * beat
    prog = M["prog"]
    n = int(seconds * SR)
    out = np.zeros(n, dtype=np.float32)
    bars = int(math.ceil(seconds / bar)) + 1
    pattern = [0, 1, 2, 3, 2, 1, 2, 3]
    for b in range(bars):
        ch = prog[b % len(prog)]
        # root (low, long)
        _add(out, b * bar, _note(_hz(ch[0] - 12), min(5.5, seconds), 0.20))
        # eighth-note arpeggio, humanised
        for e in range(8):
            note = ch[pattern[e] % 4] + (12 if (e in (3, 6) and b % 2 == 0) else 0)
            t0 = b * bar + e * (beat / 2.0) + rng.uniform(-0.012, 0.012)
            amp = 0.10 + 0.035 * rng.random()
            _add(out, t0, _note(_hz(note), 2.6, amp))
        # a sparse top note every other bar
        if b % 2 == 0:
            m = M["melody"][(b // 2) % len(M["melody"])]
            _add(out, b * bar + 1.5 * beat, _note(_hz(m), 3.2, 0.07))
    return out


def write_music(path, mood, seconds, seed=0):
    """Write a stereo 48 kHz 16-bit WAV of the given length."""
    rng = np.random.default_rng(seed)
    n = int(seconds * SR)
    L = _render_channel(seconds, mood, rng)
    R = _render_channel(seconds, mood, rng)
    # tiny decorrelation: R is a hair later and quieter in the highs
    d = int(0.011 * SR)
    R = np.concatenate([np.zeros(d, dtype=np.float32), R[:-d]]) * 0.97

    # simple multi-tap room (cross-fed so it opens up)
    def tap(x, shift, gain):
        y = np.zeros_like(x)
        y[shift:] = x[:-shift]
        return y * gain

    L2 = L + tap(R, int(0.089 * SR), 0.16) + tap(L, int(0.173 * SR), 0.12) + tap(R, int(0.293 * SR), 0.07)
    R2 = R + tap(L, int(0.097 * SR), 0.16) + tap(R, int(0.181 * SR), 0.12) + tap(L, int(0.307 * SR), 0.07)

    # air: very quiet filtered noise
    air_amp = MOODS.get(mood, MOODS["winter"])["air"]
    for ch in (L2, R2):
        nz = rng.normal(0, 1, n).astype(np.float32)
        k = 96
        sm = np.convolve(nz, np.ones(k, dtype=np.float32) / k, mode="same")
        ch += sm * air_amp

    peak = max(float(np.max(np.abs(L2))), float(np.max(np.abs(R2))), 1e-6)
    g = 0.86 / peak
    L2 = np.tanh(L2 * g * 1.05)
    R2 = np.tanh(R2 * g * 1.05)

    stereo = np.empty((n, 2), dtype=np.int16)
    stereo[:, 0] = np.clip(L2 * 32767, -32768, 32767).astype(np.int16)
    stereo[:, 1] = np.clip(R2 * 32767, -32768, 32767).astype(np.int16)
    with wave.open(path, "wb") as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes(stereo.tobytes())
    return path
