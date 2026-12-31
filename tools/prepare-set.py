"""Cut a recording into the tracks that Kickwerk's set player launches.

Usage: prepare-set.py PLAN.json STEMS_DIR BARS.npy OUT_DIR

STEMS_DIR holds {drums,bass,other,vocals}.wav for the whole recording, such as Demucs writes them.
BARS.npy lists the start of every 4/4 bar in seconds; Beat This! (CPJKU) finds downbeats reliably.
PLAN.json: {"tracks": [{"file", "name", "artist", "color", "key", "root", "scale", "lead", "gain",
"use": [[from, to, "whole" | "novocals"], ...], "parts": [["intro", seconds], ...],
"shift"}]}. "shift" (seconds) corrects where the kicks sit behind the bar lines.
The stretches in "use" are joined into one track; "novocals" leaves the voice stem out. Times snap to the
nearest bar line. Part names are those of SECTIONS in tracks.js. Needs numpy, soundfile and ffmpeg.

"entry" (seconds, optional) is where the track comes in after a transition.

Writes three stems per track and <file>.peaks: 150 frames a second of three bytes, the levels of
drums, bass and melody for the waveform display.
"""
import json, pathlib, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
import numpy as np, soundfile as sf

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
    for stem, y in mix.items():
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(sr), "-ac", "2", "-i", "-", "-ar", "48000", "-c:a", "libopus", "-b:a", "160k", str(out / f"{t['file']}-{stem}.opus")], input=y.tobytes(), check=True)
    levels = []
    for y in mix.values():
        edges = (np.arange(int(len(y) / sr * PEAKS)) * sr / PEAKS).astype(int)
        levels.append(np.maximum.reduceat(np.abs(y).max(1), edges))
    top = np.percentile(levels, 99.5)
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
    # The eight bars with the strongest and steadiest drums play alone while tracks change.
    drums = levels[0] ** 2
    at_bar = [int(b * PEAKS) for b in times]
    level = np.array([10 * np.log10(drums[a:z].mean() + 1e-6) for a, z in zip(at_bar[:-1], at_bar[1:])])
    score = [level[i : i + 8].mean() - 1.5 * level[i : i + 8].std() for i in range(max(1, len(level) - 8))]
    beat = int(np.argmax(score))
    entry = 0
    for a, z, first in where:
        if "entry" in t and a <= snap(t["entry"]) < z:
            entry = first + snap(t["entry"]) - a
    print(f"{t['name']}: entry {entry}, beat {beat}, {len(times) - 1} bars, {times[-1]:.0f} s, {240 / np.median(np.diff(times)):.1f} bpm, {keep}")
    return {**{k: t[k] for k in ("file", "name", "artist", "color", "key", "root", "lead")}, "scale": SCALES[t["scale"]],
            "bars": [round(float(b), 5) for b in times], "parts": keep, "entry": entry, "beat": beat, "from": where[0][0], "to": where[-1][1]}


with ThreadPoolExecutor(3) as pool:
    tracks = list(pool.map(cut, json.load(open(plan))["tracks"]))
for i, t in enumerate(tracks):
    # `follows`: the recording runs straight on from the track before.
    t["follows"] = i > 0 and tracks[i - 1]["to"] == t["from"]
for t in tracks:
    del t["from"], t["to"]
json.dump({"tracks": tracks}, open(out / "index.json", "w"), ensure_ascii=False)
