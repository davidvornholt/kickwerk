// Plays prepared recordings bar by bar: four stems per track, jumps and loops on the bar line.
// tools/prepare-set.py describes and writes the files in public/set/, which stay out of Git.
export const STEMS = [
  { id: 'drums', name: 'Schlagzeug' },
  { id: 'bass', name: 'Bass' },
  { id: 'other', name: 'Melodie und Klänge' },
  { id: 'vocals', name: 'Stimmen' },
];
export const CUES = ['intro', 'groove', 'break', 'build', 'drop', 'outro'];
const LOOP = 8;

export const createSet = (ctx, dest, tracks) => {
  const mutes = Object.fromEntries(STEMS.map((s) => [s.id, false]));
  const bus = ctx.createGain();
  bus.connect(dest);
  const gains = {};
  let soft = 1; // level of the drums, lowered for a gentler sound
  for (const { id } of STEMS) {
    gains[id] = ctx.createGain();
    gains[id].connect(bus);
  }
  const loaded = new Map(); // track number → promise of buffers, then the buffers
  let sources = [];
  let held = false;

  const load = (i) => {
    if (loaded.has(i)) return Promise.resolve(loaded.get(i));
    const job = Promise.all(STEMS.map(async ({ id }) => {
      const r = await fetch(`set/${tracks[i].file}-${id}.opus`);
      if (!r.ok) throw new Error(`${tracks[i].file}-${id}: ${r.status}`);
      return [id, await ctx.decodeAudioData(await r.arrayBuffer())];
    })).then((list) => {
      const buffers = Object.fromEntries(list);
      loaded.set(i, buffers);
      return buffers;
    });
    loaded.set(i, job);
    job.catch(() => loaded.delete(i));
    return job;
  };

  // Each loaded track takes several hundred megabytes, so only neighbours stay.
  const keep = (...wanted) => {
    for (const i of loaded.keys()) if (!wanted.includes(i)) loaded.delete(i);
  };

  const release = (t, fade = 0.008) => {
    for (const { src, g } of sources) {
      g.gain.setValueAtTime(1, t);
      g.gain.linearRampToValueAtTime(0, t + fade);
      src.stop(t + fade + 0.01);
    }
    sources = [];
  };

  const play = (i, bar, t) => {
    release(t);
    const buffers = loaded.get(i);
    for (const { id } of STEMS) {
      const src = ctx.createBufferSource();
      src.buffer = buffers[id];
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(1, t + 0.004);
      src.connect(g);
      g.connect(gains[id]);
      src.start(t, tracks[i].bars[bar]);
      src.onended = () => g.disconnect();
      sources.push({ src, g });
    }
  };

  const applyMutes = () => {
    for (const { id } of STEMS) gains[id].gain.setTargetAtTime(mutes[id] || (held && (id === 'drums' || id === 'bass')) ? 0 : id === 'drums' ? soft : 1, ctx.currentTime, 0.02);
  };

  return {
    tracks, mutes, load, keep, play, release, LOOP,
    ready: (i) => loaded.has(i) && !(loaded.get(i) instanceof Promise),
    barCount: (i) => tracks[i].bars.length - 1,
    barLength: (i, bar) => tracks[i].bars[bar + 1] - tracks[i].bars[bar],
    // The part a bar belongs to is the last cue at or before it.
    partAt(i, bar) {
      let best = 'groove';
      let from = -1;
      for (const [part, b] of tracks[i].parts) if (b <= bar && b > from) [best, from] = [part, b];
      return { part: best, from: Math.max(0, from) };
    },
    // The next occurrence after `bar`, or the first one in the track.
    find(i, part, bar) {
      const all = tracks[i].parts.filter(([p]) => p === part).map(([, b]) => b);
      return all.find((b) => b > bar) ?? all[0] ?? null;
    },
    mute(id) {
      mutes[id] = !mutes[id];
      applyMutes();
    },
    drums(level) {
      soft = level;
      applyMutes();
    },
    hold(on) {
      held = on;
      applyMutes();
    },
  };
};
