"""Generative ambient bed for the nostalgia format (v2 — felt piano + pad + tape).

A slowed, close-miked felt-piano figure over soft pad chords: additive strings
with inharmonic partials, hammer tick, beating detune, a low pad, gentle wow
and low-pass "tape" roll-off, convolution reverb tail, and an optional
seasonal texture (rain, wind, cicadas, snow hush, road, tape hiss).
Pure numpy -> 48 kHz stereo WAV.  No samples, no API, no licensing.

    write_music(path, mood, seconds, seed=0, texture=None, reverb=0.44)
"""
import math
import wave

import numpy as np

SR = 48000

# Eight two-beat chords per mood, voiced for soft close harmony.  MIDI numbers.
MOODS = {
    "winter": {                      # Fmaj7 Dm7 Bbmaj7 C  Am7 Fmaj7 Bbmaj7 C
        "bpm": 58,
        "prog": [[53, 57, 60, 64], [50, 53, 57, 60], [46, 50, 53, 57], [48, 52, 55, 59],
                 [45, 48, 52, 55], [53, 57, 60, 64], [46, 50, 53, 57], [48, 52, 55, 59]],
        "melody": [69, 72, 74, 76, 72, 69],
        "air": 0.018,
    },
    "autumn": {                      # Am7 Fmaj7 C G  Am7 Fmaj7 Dm7 G
        "bpm": 56,
        "prog": [[45, 48, 52, 55], [41, 45, 48, 52], [48, 52, 55, 60], [43, 47, 50, 55],
                 [45, 48, 52, 55], [41, 45, 48, 52], [50, 53, 57, 60], [43, 47, 50, 55]],
        "melody": [72, 69, 67, 64, 67, 72],
        "air": 0.020,
    },
    "summer": {                      # Dmaj7 Bm7 G A  Bm7 G Dmaj7 A
        "bpm": 56,
        "prog": [[50, 54, 57, 61], [47, 50, 54, 57], [43, 47, 50, 54], [45, 49, 52, 56],
                 [47, 50, 54, 57], [43, 47, 50, 54], [50, 54, 57, 61], [45, 49, 52, 56]],
        "melody": [74, 73, 69, 66, 69, 74],
        "air": 0.024,
    },
    "cold": {                        # Cmaj7 Am7 Fmaj7 G  Em7 Fmaj7 Cmaj7 G
        "bpm": 54,
        "prog": [[48, 52, 55, 59], [45, 48, 52, 55], [41, 45, 48, 52], [43, 47, 50, 55],
                 [40, 43, 47, 50], [41, 45, 48, 52], [48, 52, 55, 59], [43, 47, 50, 55]],
        "melody": [71, 72, 74, 76, 74, 72],
        "air": 0.016,
    },
}

TEXTURES = ("rain", "wind", "cicadas", "snow", "road", "tape")


def _hz(m):
    return 440.0 * 2.0 ** ((m - 69) / 12.0)


def _string(freq, dur, amp, rng, bright=1.0):
    """Felt-piano string: inharmonic partials, beating pair, soft hammer tick."""
    n = max(1, int(dur * SR))
    t = np.arange(n, dtype=np.float32) / SR
    sig = np.zeros(n, dtype=np.float32)
    base = dur * 0.32
    for k in range(1, 9):
        fk = freq * k * (1.0 + 0.00032 * k * k)
        if fk > 5200.0 * bright:
            break
        ak = 1.0 if k == 1 else (0.40 / (k ** 1.65))
        dk = base / (1.0 + 0.50 * (k - 1))
        sig += ((ak * np.sin(2 * np.pi * fk * t + rng.uniform(0, 0.7))).astype(np.float32)
                * np.exp(-t / dk).astype(np.float32))
    # slightly detuned twin: slow beating, warmth
    sig += ((0.20 * np.sin(2 * np.pi * freq * 1.0032 * t + rng.uniform(0, 3.1))).astype(np.float32)
            * np.exp(-t / (base * 1.15)).astype(np.float32))
    # hammer: 10 ms soft noise tick
    na = min(n, int(0.010 * SR))
    if na:
        sig[:na] += rng.normal(0, 1, na).astype(np.float32) * np.linspace(0.10, 0.0, na, dtype=np.float32) * amp
    env = (1.0 - np.exp(-t / 0.006)).astype(np.float32)
    sig *= env * amp
    fade = min(n, int(0.04 * SR))
    sig[-fade:] *= np.linspace(1.0, 0.0, fade, dtype=np.float32)
    return sig


def _pad(chord, dur, amp, rng):
    n = max(1, int(dur * SR))
    t = np.arange(n, dtype=np.float32) / SR
    env = np.minimum(t / 1.1, 1.0) * np.clip((dur - t) / 1.5, 0.0, 1.0)
    sig = np.zeros(n, dtype=np.float32)
    for m in chord[:3]:
        f = _hz(m)
        for det in (-0.0035, 0.0, 0.0031):
            sig += (amp / 3.0) * np.sin(2 * np.pi * f * (1 + det) * t + rng.uniform(0, 6.28)).astype(np.float32)
    return sig * env.astype(np.float32)


def _add(buf, start, sig):
    i0 = int(start * SR)
    if i0 >= len(buf) or i0 < 0:
        return
    n = min(len(sig), len(buf) - i0)
    buf[i0:i0 + n] += sig[:n]


def _lowpass(x, fc):
    n = len(x)
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(n, 1.0 / SR)
    H = 1.0 / np.sqrt(1.0 + (f / fc) ** 4)
    return np.fft.irfft(X * H, n).astype(np.float32)


def _wow(x, depth=0.0011, rate=0.23, phase=0.0):
    """Very slow pitch wobble — the 'slowed tape' breath."""
    n = len(x)
    t = np.arange(n, dtype=np.float32) / SR
    idx = np.arange(n, dtype=np.float32) + depth * SR * np.sin(2 * np.pi * rate * t + phase)
    return np.interp(idx, np.arange(n, dtype=np.float32), x).astype(np.float32)


def _render_channel(seconds, mood, rng):
    M = MOODS.get(mood) or MOODS["winter"]
    beat = 60.0 / M["bpm"]
    unit = 2.0 * beat                  # one chord = two beats
    prog = M["prog"]
    n = int(seconds * SR)
    out = np.zeros(n, dtype=np.float32)
    nunits = int(math.ceil(seconds / unit)) + 1
    for u in range(nunits):
        ch = prog[u % len(prog)]
        # low root
        _add(out, u * unit, _string(_hz(ch[0] - 12), min(4.5, seconds), 0.15, rng, bright=0.62))
        # four soft arpeggio notes per chord, humanised
        for e in range(4):
            note = ch[e] + (12 if (e == 3 and u % 2 == 1) else 0)
            t0 = u * unit + e * (beat / 2.0) + rng.uniform(-0.012, 0.012)
            amp = 0.075 + 0.030 * rng.random()
            _add(out, t0, _string(_hz(note), 2.4, amp, rng, bright=0.95))
        # a sparse top note every third chord
        if u % 3 == 0:
            m = M["melody"][(u // 3) % len(M["melody"])]
            _add(out, u * unit + 1.5 * beat, _string(_hz(m), 3.2, 0.055, rng, bright=1.05))
    # warm pad every four chords (≈ eight beats)
    for u in range(0, nunits, 4):
        ch = prog[u % len(prog)]
        dur = min(4 * unit, max(1.0, seconds - u * unit + 0.8))
        _add(out, u * unit, _pad(ch, dur, 0.028, rng))
    return out


def _reverb(x, rng, rt=1.35, mix=0.44):
    """Smooth exponential-noise impulse response convolved via FFT."""
    n_ir = int(SR * rt)
    tt = np.arange(n_ir, dtype=np.float32) / SR
    ir = rng.normal(0, 1, n_ir).astype(np.float32) * np.exp(-tt * (6.9 / rt))
    k = 24
    ir = np.convolve(ir, np.ones(k, dtype=np.float32) / k, mode="same")
    ir[:int(0.012 * SR)] *= 0.12
    n = len(x)
    nfft = 1 << int(np.ceil(np.log2(n + n_ir)))
    wet = np.fft.irfft(np.fft.rfft(x, nfft) * np.fft.rfft(ir, nfft), nfft)[:n].astype(np.float32)
    rms_x = float(np.sqrt(np.mean(x ** 2)) + 1e-9)
    rms_w = float(np.sqrt(np.mean(wet ** 2)) + 1e-9)
    return x + wet * (rms_x / rms_w) * mix


def _texture(kind, n, rng):
    """Quiet seasonal bed, normalised to unit RMS.  None if kind is unknown."""
    if not kind or kind not in TEXTURES:
        return None
    t = np.arange(n, dtype=np.float32) / SR
    nz = rng.normal(0, 1, n).astype(np.float32)

    def smooth(a, k):
        return np.convolve(a, np.ones(k, dtype=np.float32) / k, mode="same")

    if kind == "rain":
        sig = (nz - smooth(nz, 90)) * (0.72 + 0.28 * np.sin(2 * np.pi * 0.11 * t + rng.uniform(0, 6.3)))
        sig = smooth(sig, 14)
        for _ in range(int(len(t) / SR * 5)):
            i = rng.integers(0, max(1, n - 4000))
            m = rng.integers(200, 1800)
            sig[i:i + m] += (rng.normal(0, 1, m).astype(np.float32)
                             * np.hanning(m).astype(np.float32) * rng.uniform(0.05, 0.16))
    elif kind == "wind":
        sig = smooth(nz, 500) * (0.55 + 0.45 * np.sin(2 * np.pi * 0.06 * t + rng.uniform(0, 6.3)))
    elif kind == "snow":
        sig = smooth(nz, 1200) * (0.8 + 0.2 * np.sin(2 * np.pi * 0.045 * t + rng.uniform(0, 6.3)))
    elif kind == "road":
        sig = smooth(nz, 260) * (0.5 + 0.2 * np.sin(2 * np.pi * 0.05 * t + rng.uniform(0, 6.3)))
    elif kind == "cicadas":
        band = smooth(nz, 22) - smooth(nz, 140)
        am = 0.5 + 0.5 * np.sin(2 * np.pi * 6.2 * t) ** 2
        sig = band * am * (0.75 + 0.25 * np.sin(2 * np.pi * 0.09 * t + rng.uniform(0, 6.3)))
    else:  # tape
        sig = (nz - smooth(nz, 200)) * 0.5
        for _ in range(18):
            i = rng.integers(0, max(1, n - 400))
            m = rng.integers(30, 260)
            sig[i:i + m] += rng.normal(0, 1, m).astype(np.float32) * rng.uniform(0.4, 1.0)
    rms = float(np.sqrt(np.mean(sig ** 2)) + 1e-9)
    return sig / rms


def write_music(path, mood, seconds, seed=0, texture=None, reverb=0.44):
    """Write a stereo 48 kHz 16-bit WAV of the given length."""
    rng = np.random.default_rng(seed)
    n = int(seconds * SR)
    L = _render_channel(seconds, mood, rng)
    R = _render_channel(seconds, mood, rng)

    # tiny decorrelation: R is a hair later and quieter in the highs
    d = int(0.011 * SR)
    R = np.concatenate([np.zeros(d, dtype=np.float32), R[:-d]]) * 0.97

    # multi-tap room plus a soft FFT reverb tail
    def tap(x, shift, gain):
        y = np.zeros_like(x)
        y[shift:] = x[:-shift]
        return y * gain

    L2 = L + tap(R, int(0.089 * SR), 0.16) + tap(L, int(0.173 * SR), 0.12) + tap(R, int(0.293 * SR), 0.07)
    R2 = R + tap(L, int(0.097 * SR), 0.16) + tap(R, int(0.181 * SR), 0.12) + tap(L, int(0.307 * SR), 0.07)
    if reverb:
        L2 = _reverb(L2, rng, mix=reverb)
        R2 = _reverb(R2, rng, mix=reverb)

    # "slowed tape" character: gentle wow + high roll-off
    L2 = _wow(L2, phase=0.0)
    R2 = _wow(R2, phase=1.7)
    L2 = _lowpass(L2, 6200.0)
    R2 = _lowpass(R2, 6200.0)

    # air: very quiet filtered noise
    air_amp = MOODS.get(mood, MOODS["winter"])["air"]
    for ch in (L2, R2):
        nz = rng.normal(0, 1, n).astype(np.float32)
        k = 96
        sm = np.convolve(nz, np.ones(k, dtype=np.float32) / k, mode="same")
        ch += sm * air_amp

    # seasonal texture under the music
    tex = _texture(texture, n, rng)
    if tex is not None:
        base_rms = float(np.sqrt(np.mean(L2 ** 2)) + 1e-9)
        L2 = L2 + tex * base_rms * 0.16
        R2 = R2 + np.roll(tex, 211) * base_rms * 0.16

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
