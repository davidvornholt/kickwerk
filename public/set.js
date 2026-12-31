// Plays prepared recordings bar by bar: three stems per track, jumps and loops on the bar line.
// tools/prepare-set.py describes and writes the files in public/set/, which stay out of Git.
export const STEMS = ['drums', 'bass', 'melody'];
export const CUES = ['intro', 'groove', 'break', 'build', 'drop', 'outro'];
const LOOP = 8;

export const createSet = (ctx, dest, tracks, meters = {}) => {
  const levels = Object.fromEntries(STEMS.map((id) => [id, 1]));
  const bus = ctx.createGain();
  bus.connect(dest);
  const gains = {};
  let soft = 1; // level of the drums, lowered for a gentler sound
  for (const id of STEMS) {
    gains[id] = ctx.createGain();
    gains[id].connect(bus);
    if (meters[id]) gains[id].connect(meters[id]);
  }
  const loaded = new Map(); // track number → promise of buffers, then the buffers
  let sources = [];
  let held = false;

  const load = (i) => {
    if (loaded.has(i)) return Promise.resolve(loaded.get(i));
    const job = Promise.all(
      [...STEMS, 'lead'].map(async (id) => {
        const r = await fetch(`set/${tracks[i].file}-${id}.opus`);
        if (!r.ok) throw new Error(`${tracks[i].file}-${id}: ${r.status}`);
        return [id, await ctx.decodeAudioData(await r.arrayBuffer())];
      }),
    ).then((list) => {
      const buffers = Object.fromEntries(list);
      if (loaded.get(i) === job) loaded.set(i, buffers); // unless it isn't wanted any more
      return buffers;
    });
    loaded.set(i, job);
    job.catch(() => loaded.get(i) === job && loaded.delete(i));
    return job;
  };

  // Each loaded track takes several hundred megabytes, so only neighbours stay.
  const keep = (...wanted) => {
    for (const i of loaded.keys()) if (!wanted.includes(i)) loaded.delete(i);
  };

  // Drums and bass end on the beat; the melody overlaps, so that no jump cuts a note off.
  const release = (t, fade) => {
    for (const { id, src, g, gone } of sources) {
      const f = fade ?? (id === 'melody' ? 0.35 : 0.008);
      if (gone) g.gain.cancelAndHoldAtTime(t);
      else g.gain.setValueAtTime(1, t);
      g.gain.linearRampToValueAtTime(0, t + f);
      src.stop(t + f + 0.01);
    }
    sources = [];
  };
  // Takes one stem out of the playing track, on request into an echo.
  const fadeOut = (id, t, fade, echo) => {
    for (const s of sources) {
      if (s.id !== id || s.gone) continue;
      s.gone = true;
      if (echo) {
        const send = ctx.createGain();
        send.gain.value = 0;
        send.gain.setValueAtTime(0, t);
        send.gain.linearRampToValueAtTime(0.35 * levels[id], t + fade * 0.7);
        s.src.connect(send);
        send.connect(echo);
      }
      s.g.gain.setValueAtTime(1, t);
      s.g.gain.linearRampToValueAtTime(0, t + fade);
      s.src.stop(t + fade + 0.01);
    }
  };
  // The drums lose their kick at once and the rest of them over `fade` seconds.
  const thinOut = (t, fade) => {
    for (const s of sources) if (s.id === 'drums' && !s.gone) s.low.frequency.setTargetAtTime(260, t, 0.012);
    fadeOut('drums', t, fade);
  };
  // Eight bars of drums that lead into the entry of track `i`: first quiet and without the low end,
  // until open() is called. The caller sets their speed beat by beat.
  const drumsOnly = (i, t, fade) => {
    const { bars } = tracks[i].lead;
    const src = ctx.createBufferSource();
    src.buffer = loaded.get(i).lead;
    const low = ctx.createBiquadFilter();
    low.type = 'highpass';
    low.frequency.value = 240;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.15, t);
    g.gain.linearRampToValueAtTime(0.9, t + fade);
    src.connect(low);
    low.connect(g);
    g.connect(gains.drums);
    src.start(t, bars[0] + Math.max(0, ctx.currentTime - t));
    src.onended = () => g.disconnect();
    let over = false;
    return {
      speed: (x, at) => src.playbackRate.setValueAtTime(x, at),
      // Seconds between two beats at the original speed, `n` beats after the start.
      beat: (n) => {
        const k = Math.min(n >> 2, bars.length - 2);
        return (bars[k + 1] - bars[k]) / 4;
      },
      tail: tracks[i].lead.apart,
      // When the lead comes from elsewhere in the track, it lingers a bar without its low end.
      fadeInto(at, bar) {
        over = true;
        src.playbackRate.setValueAtTime((bars[9] - bars[8]) / bar, at);
        low.frequency.setTargetAtTime(240, at, 0.005);
        g.gain.setValueAtTime(0.6, at);
        g.gain.linearRampToValueAtTime(0, at + bar);
        src.stop(at + bar);
      },
      open(at) {
        low.frequency.setTargetAtTime(10, at, 0.012);
        g.gain.cancelScheduledValues(at);
        g.gain.setValueAtTime(1, at);
      },
      end(at, fade = 0.01) {
        if (over) return;
        over = true;
        g.gain.cancelScheduledValues(at);
        g.gain.setValueAtTime(1, at);
        g.gain.linearRampToValueAtTime(0, at + fade);
        src.stop(at + fade + 0.01);
      },
    };
  };
  const lead = (i) => ({ tempo: 960 / (tracks[i].lead.bars[8] - tracks[i].lead.bars[4]) });

  // `into` is how much of the bar has already passed, from 0 to 1.
  const play = (i, bar, due, into = 0) => {
    const t = Math.max(due, ctx.currentTime); // when the page was blocked, it joins later in the bar
    release(t);
    const buffers = loaded.get(i);
    const { bars } = tracks[i];
    for (const id of STEMS) {
      const src = ctx.createBufferSource();
      src.buffer = buffers[id];
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(1, t + 0.004);
      const low = ctx.createBiquadFilter();
      if (id === 'drums') {
        low.type = 'highpass';
        low.frequency.value = 10;
        src.connect(low);
        low.connect(g);
      } else src.connect(g);
      g.connect(gains[id]);
      src.start(t, bars[bar] + into * (bars[bar + 1] - bars[bar]) + t - due);
      src.onended = () => g.disconnect();
      sources.push({ id, src, g, low });
    }
  };

  const apply = (t = ctx.currentTime) => {
    for (const id of STEMS) gains[id].gain.setTargetAtTime(held && id !== 'melody' ? 0 : levels[id] * (id === 'drums' ? soft : 1), t, 0.02);
  };

  return {
    tracks,
    load,
    keep,
    play,
    release,
    fadeOut,
    thinOut,
    drumsOnly,
    lead,
    LOOP,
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
    level(id, x) {
      levels[id] = x;
      apply();
    },
    drums(level) {
      soft = level;
      apply();
    },
    hold(on, t) {
      held = on;
      apply(t);
    },
  };
};
