"""Cut a recording into the tracks that Kickwerk's set player launches.

Usage: prepare-set.py PLAN.json STEMS_DIR BARS.npy OUT_DIR

STEMS_DIR holds {drums,bass,other,vocals}.wav for the whole recording, such as Demucs writes them.
BARS.npy lists the start of every 4/4 bar in seconds; Beat This! (CPJKU) finds downbeats reliably.
PLAN.json: {"tracks": [{"file", "name", "mood", "color", "key", "root", "scale", "lead", "gain",
"start", "end", "parts": [["intro", seconds], ...]}]}. A track's "silence" {"vocals": [[from, to], ...]}
turns a stem off for a while, such as where it holds only the audience. Starts, ends and parts snap to the nearest bar line. Part names are
those of SECTIONS in tracks.js. Needs numpy, soundfile and ffmpeg.
"""
import json, pathlib, subprocess, sys
import numpy as np, soundfile as sf

plan, stems, bars_file, out = sys.argv[1:]
bars = np.load(bars_file)
out = pathlib.Path(out)
out.mkdir(parents=True, exist_ok=True)
SCALES = {"minor": [0, 2, 3, 5, 7, 8, 10], "major": [0, 2, 4, 5, 7, 9, 11], "phrygian": [0, 1, 3, 5, 7, 8, 10]}
PRE = 0.05  # seconds of audio before the first bar, so its crossfade has something to start from

snap = lambda t: int(np.abs(bars - t).argmin())
tracks = []
previous_end = None
for t in json.load(open(plan))["tracks"]:
    a, z = snap(t["start"]), snap(t["end"])
    t0 = bars[a] - PRE
    jobs = []
    for stem in ("drums", "bass", "other", "vocals"):
        src = pathlib.Path(stems) / f"{stem}.wav"
        sr = sf.info(src).samplerate
        y, _ = sf.read(src, start=int(t0 * sr), frames=int((bars[z] - t0 + 1) * sr), dtype="float32", always_2d=True)
        y = y * t.get("gain", 1) * t.get("levels", {}).get(stem, 1)
        for lo, hi in t.get("silence", {}).get(stem, []):
            at = np.arange(len(y)) / sr + t0
            y *= np.interp(at, [lo - 0.03, lo, hi, hi + 0.03], [1, 0, 0, 1]).astype("float32")[:, None]
        jobs.append(subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(sr), "-ac", "2", "-i", "-", "-ar", "48000", "-c:a", "libopus", "-b:a", "160k", str(out / f"{t['file']}-{stem}.opus")], stdin=subprocess.PIPE))
        jobs[-1].stdin.write(y.tobytes())
        jobs[-1].stdin.close()
    if any(j.wait() for j in jobs):
        sys.exit(f"ffmpeg failed for {t['name']}")
    parts = sorted({snap(s) - a: p for p, s in t["parts"] if a <= snap(s) < z}.items())
    if not parts or parts[0][0] != 0:
        parts.insert(0, (0, "intro"))
    tracks.append({
        **{k: t[k] for k in ("file", "name", "mood", "color", "key", "root", "lead")},
        "scale": SCALES[t["scale"]], "follows": previous_end == a,
        "bars": [round(float(b - t0), 5) for b in bars[a : z + 1]], "parts": [[p, b] for b, p in parts],
    })
    previous_end = z
    print(f"{t['name']}: {bars[a]:.1f}–{bars[z]:.1f} s, {z - a} bars, {240 / np.diff(bars[a : z + 1]).mean():.1f} bpm, parts {tracks[-1]['parts']}")
json.dump({"tracks": tracks}, open(out / "index.json", "w"), ensure_ascii=False)
