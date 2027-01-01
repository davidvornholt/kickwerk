"""Cut a recording into the tracks that Kickwerk's set player launches.

Usage: prepare-set.py PLAN.json STEMS_DIR BARS.npy OUT_DIR

The app plays what is in apps/web/public/set, which stays out of Git.

STEMS_DIR holds {drums,bass,other,vocals}.wav for the whole recording, such as Demucs writes them.
BARS.npy lists the start of every 4/4 bar in seconds; Beat This! (CPJKU) finds downbeats reliably.
PLAN.json: {"tracks": [{"file", "name", "artist", "color", "key", "root", "scale", "lead", "gain",
"use": [[from, to, "whole" | "novocals"], ...], "parts": [["intro", seconds], ...],
"shift", "quiet": [[stem, from, to, dB], ...]}]}. "quiet" turns a stem down for a moment. "shift" (seconds) corrects where the kicks sit behind the bar lines.
The stretches in "use" are joined into one track; "novocals" leaves the voice stem out. Times snap to the
nearest bar line. Part names are those of PARTS in journey.ts. Needs numpy, scipy, soundfile and ffmpeg.

"entry" (seconds, optional) is where the track comes in after a transition.

Writes three stems per track, <file>-lead with the drums for transitions, and <file>.peaks: 150 frames a second of eight bytes, the levels of
kick, snare, hi-hats, sub bass, bass and the melody's lows, mids and highs for the waveform display.
"""
import json, pathlib, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt

plan, stems, bars_file, out = sys.argv[1:]
bars = np.load(bars_file)
out = pathlib.Path(out)
out.mkdir(parents=True, exist_ok=True)
SCALES = {"minor": [0, 2, 3, 5, 7, 8, 10], "major": [0, 2, 4, 5, 7, 9, 11], "phrygian": [0, 1, 3, 5, 7, 8, 10]}
EDGE = 0.05  # seconds of audio kept around a stretch, for the crossfades
FADE = 0.012  # crossfade between two stretches
PEAKS = 150

snap = lambda t: int(np.abs(bars - t).argmin())
sr = sf.info(pathlib.Path(stems) / "drums.wav").samplerate


def read(stem, a, z):
    y, _ = sf.read(pathlib.Path(stems) / f"{stem}.wav", start=int(a * sr), frames=int((z - a) * sr), dtype="float32", always_2d=True)
    return y


def cut(t):
    pieces, times, where, at = {s: [] for s in ("drums", "bass", "melody")}, [], [], EDGE
    shift = t.get("shift", 0)
    for n, (lo, hi, how) in enumerate(t["use"]):
        a, z = snap(lo), snap(hi)
        last = n == len(t["use"]) - 1
        start, end = bars[a] + shift - (EDGE if n == 0 else 0), bars[z] + shift + (1 if last else FADE)
        for stem, parts in pieces.items():
            y = read("other" if stem == "melody" else stem, start, end)
            if stem == "melody" and how == "whole":
                y += read("vocals", start, end)
            for name, qa, qz, db in t.get("quiet", []):
                if name == stem:
                    at_ = start + np.arange(len(y)) / sr
                    y *= (10 ** (np.interp(at_, [qa - 0.01, qa, qz, qz + 0.05], [0, db, db, 0]) / 20)).astype("float32")[:, None]
            ramp = np.linspace(0, 1, int(FADE * sr), dtype="float32")[:, None]
            if n:
                k = len(ramp)
                y[:k] *= np.sqrt(ramp)
                y[:k] += parts[-1][-k:] * np.sqrt(ramp[::-1])
                parts[-1] = parts[-1][:-k]
            parts.append(y)
        where.append((a, z, len(times)))
        times += [at + b - bars[a] for b in bars[a:z]]
        at += bars[z] - bars[a]
    times.append(at)
    mix = {s: np.concatenate(p) * t.get("gain", 1) for s, p in pieces.items()}
    def encode(stem, y):
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(sr), "-ac", "2", "-i", "-", "-ar", "48000", "-c:a", "libopus", "-b:a", "160k", str(out / f"{t['file']}-{stem}.opus")], input=y.tobytes(), check=True)
    for stem, y in mix.items():
        encode(stem, y)
    levels = []
    band = lambda stem, kind, f: sosfilt(butter(4, f, kind, fs=sr, output="sos"), mix[stem].mean(1))
    for y in (band("drums", "low", 130), band("drums", "band", [180, 4000]), band("drums", "high", 6000), band("bass", "low", 75), band("bass", "high", 75),
              band("melody", "low", 400), band("melody", "band", [400, 2000]), band("melody", "high", 2000)):
        edges = (np.arange(int(len(y) / sr * PEAKS)) * sr / PEAKS).astype(int)
        levels.append(np.maximum.reduceat(np.abs(y), edges))
    # Each lane fills its own height, but one that is nearly silent stays small.
    top = np.percentile(levels, 99.5, axis=1)
    top = np.maximum(top, top.max() * 0.12)
    (out / f"{t['file']}.peaks").write_bytes((np.minimum(np.stack(levels, 1) / top, 1) * 255).astype("uint8").tobytes())
    parts = {}
    for name, s in t["parts"]:
        for a, z, first in where:
            if a <= snap(s) < z:
                parts[first + snap(s) - a] = name
    # Where a stretch begins between two parts, it continues the one before.
    for a, z, first in where:
        if first not in parts:
            parts[first] = ([p for p, s in sorted(t["parts"], key=lambda p: p[1]) if snap(s) <= a] or ["intro"])[-1]
    keep = []
    for bar, name in sorted(parts.items()):
        if not keep or keep[-1][0] != name:
            keep.append([name, bar])
    # Eight bars of drums lead into the entry during a transition. They come from the whole recording,
    # so they may lie before the first stretch, even where somebody sings.
    a0, z0, _ = where[0]
    options = [snap(t["entry"])] if "entry" in t else range(a0, a0 + min(48, int((z0 - a0) * 0.55)) + 1, 4)
    options = [e for e in options if e >= 8]
    y = np.abs(read("drums", bars[options[0] - 8] + shift, bars[options[-1] + 4] + shift)).max(1)
    def level(bar):
        o = bars[options[0] - 8]
        v = y[int((bars[bar] - o) * sr) : int((bars[bar + 1] - o) * sr)]
        beats = np.array_split(v, 4)
        return 10 * np.log10(np.array([(b**2).mean() for b in beats]) + 1e-6)
    level_of = lambda v, at, b: 10 * np.log10((v[int(at[b] * sr) : int(at[b + 1] * sr)] ** 2).mean() + 1e-6)
    def score(e):
        run = np.concatenate([level(b) for b in range(e - 8, e)])
        after = np.concatenate([level(b) for b in range(e, e + 4)])
        return run.mean() - 1.5 * run.std() - 0.7 * abs(run.mean() - after.mean()) - 0.1 * (e - a0)
    e = max(options, key=score)
    entry = e - a0
    first, points = e - 8, score(e)
    if points < -24 and "entry" not in t:
        # Nothing before the entry carries the transition, so steady drums from inside the track do.
        inside = np.array([level_of(mix["drums"], times, b) for b in range(len(times) - 1)])
        first = a0 + int(np.argmax([inside[b : b + 8].mean() - 1.5 * inside[b : b + 8].std() for b in range(min(z0 - a0, len(inside)) - 8)]))
        entry = min((bar for bar, name in parts.items() if name in ("groove", "drop")), default=0)
    lead = [bars[b] - bars[first] + EDGE for b in range(first, first + 10)]
    y = read("drums", bars[first] + shift - EDGE, bars[first + 9] + shift + 0.2) * t.get("gain", 1)
    # Alone, the drums should sound nearly as loud as the full track that follows.
    full = sum(mix.values())[int(times[entry] * sr) : int(times[min(entry + 8, len(times) - 1)] * sr)]
    rms = lambda v: 10 * np.log10((v**2).mean() + 1e-9)
    boost = float(np.clip(rms(full) - rms(y) + 1, -2, 3))
    encode("lead", y * 10 ** (boost / 20))
    print(f"{t['name']}: entry {entry}, lead from {first - a0} ({points:.1f}), {boost:+.1f} dB, {len(times) - 1} bars, {times[-1]:.0f} s, {240 / np.median(np.diff(times)):.1f} bpm, {keep}")
    return {**{k: t[k] for k in ("file", "name", "artist", "color", "key", "root")}, "scale": SCALES[t["scale"]],
            "bars": [round(float(b), 5) for b in times], "parts": keep, "entry": entry, "lead": {"bars": [round(float(b), 5) for b in lead], "apart": first + 8 != a0 + entry}, "from": where[0][0], "to": where[-1][1]}


with ThreadPoolExecutor(3) as pool:
    tracks = list(pool.map(cut, json.load(open(plan))["tracks"]))
for i, t in enumerate(tracks):
    # `follows`: the recording runs straight on from the track before.
    t["follows"] = i > 0 and tracks[i - 1]["to"] == t["from"]
for t in tracks:
    del t["from"], t["to"]
json.dump({"tracks": tracks}, open(out / "index.json", "w"), ensure_ascii=False)
