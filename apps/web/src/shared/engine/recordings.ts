// Plays prepared recordings bar by bar: three stems per track, jumps and loops
// on the bar line. prepare-set.py describes and writes the files in
// public/set/, which stay out of Git.
import { barLength, CHANNELS, leadTempo, perChannel } from '../music/journey';
import type { Channel, Recording } from '../music/types';
import { filter, gain, type meter } from './nodes';

type Stem = Channel | 'lead';
type Stems = Record<Stem, AudioBuffer>;

type Source = {
  readonly channel: Channel;
  readonly node: AudioBufferSourceNode;
  readonly level: GainNode;
  readonly low: BiquadFilterNode | null;
  gone: boolean;
};

export type Recordings = {
  readonly ctx: BaseAudioContext;
  readonly tracks: ReadonlyArray<Recording>;
  readonly loading: Map<number, Promise<Stems>>;
  readonly loaded: Map<number, Stems>;
  readonly gains: Record<Channel, GainNode>;
  readonly levels: Record<Channel, number>;
  // Rendering outruns loading, so there everything is loaded up front.
  readonly keepAll: boolean;
  sources: ReadonlyArray<Source>;
  // Level of the drums, lowered for a gentler sound
  soft: number;
  // Whether drums and bass are held back
  held: boolean;
};

export const createRecordings = (
  ctx: BaseAudioContext,
  tracks: ReadonlyArray<Recording>,
  options: {
    readonly to: AudioNode;
    readonly meters: Record<Channel, ReturnType<typeof meter>>;
    readonly keepAll?: boolean;
  },
): Recordings => ({
  ctx,
  tracks,
  loading: new Map(),
  loaded: new Map(),
  gains: perChannel((channel) => {
    const node = gain(ctx, 1, options.to);
    node.connect(options.meters[channel]);
    return node;
  }),
  levels: perChannel(() => 1),
  keepAll: options.keepAll ?? false,
  sources: [],
  soft: 1,
  held: false,
});

const fetchStem = async (ctx: BaseAudioContext, file: string) => {
  const response = await fetch(`/set/${file}.opus`);
  if (!response.ok) {
    throw new Error(`${file}: ${response.status}`);
  }
  return ctx.decodeAudioData(await response.arrayBuffer());
};

const fetchStems = async (
  ctx: BaseAudioContext,
  file: string,
): Promise<Stems> => {
  const [drums, bass, melody, lead] = await Promise.all(
    (['drums', 'bass', 'melody', 'lead'] as const).map((stem) =>
      fetchStem(ctx, `${file}-${stem}`),
    ),
  );
  return { drums, bass, melody, lead };
};

export const isReady = ({ loaded }: Recordings, i: number) => loaded.has(i);

export const load = async (recordings: Recordings, i: number) => {
  const { ctx, tracks, loading, loaded } = recordings;
  if (loaded.has(i) || !tracks[i]) {
    return;
  }
  const job = loading.get(i) ?? fetchStems(ctx, tracks[i].file);
  loading.set(i, job);
  try {
    const stems = await job;
    // Unless it isn't wanted any more
    if (loading.get(i) === job) {
      loaded.set(i, stems);
    }
  } finally {
    if (loading.get(i) === job) {
      loading.delete(i);
    }
  }
};

// Loads a recording that nothing waits for. One that fails is asked for again
// at the next bar that needs it.
export const preload = (recordings: Recordings, i: number) => {
  load(recordings, i).catch(() => undefined);
};

// Each loaded track takes several hundred megabytes, so only neighbours stay.
export const keep = (recordings: Recordings, wanted: ReadonlySet<number>) => {
  if (recordings.keepAll) {
    return;
  }
  for (const store of [recordings.loading, recordings.loaded]) {
    for (const i of store.keys()) {
      if (!wanted.has(i)) {
        store.delete(i);
      }
    }
  }
};

// Drums and bass end on the beat. The melody overlaps, so that no jump cuts a
// note off.
export const release = (recordings: Recordings, t: number, fade?: number) => {
  for (const { channel, node, level, gone } of recordings.sources) {
    const length = fade ?? (channel === 'melody' ? 0.35 : 0.008);
    if (gone) {
      level.gain.cancelAndHoldAtTime(t);
    } else {
      level.gain.setValueAtTime(1, t);
    }
    level.gain.linearRampToValueAtTime(0, t + length);
    node.stop(t + length + 0.01);
  }
  recordings.sources = [];
};

// Takes one stem out of the playing track, on request into an echo.
export const fadeOut = (
  recordings: Recordings,
  channel: Channel,
  t: number,
  { fade, echo }: { readonly fade: number; readonly echo?: AudioNode },
) => {
  for (const source of recordings.sources) {
    if (source.channel === channel && !source.gone) {
      source.gone = true;
      if (echo) {
        const send = gain(recordings.ctx, 0, echo);
        send.gain.setValueAtTime(0, t);
        send.gain.linearRampToValueAtTime(
          0.35 * recordings.levels[channel],
          t + fade * 0.7,
        );
        source.node.connect(send);
      }
      source.level.gain.setValueAtTime(1, t);
      source.level.gain.linearRampToValueAtTime(0, t + fade);
      source.node.stop(t + fade + 0.01);
    }
  }
};

// The drums lose their kick at once and the rest of them over `fade` seconds.
export const thinOut = (recordings: Recordings, t: number, fade: number) => {
  for (const { channel, gone, low } of recordings.sources) {
    if (channel === 'drums' && !gone) {
      low?.frequency.setTargetAtTime(260, t, 0.012);
    }
  }
  fadeOut(recordings, 'drums', t, { fade });
};

const FULL_RANGE = 10;

// `into` is how much of the bar has already passed, from 0 to 1.
export const playBar = (
  recordings: Recordings,
  i: number,
  bar: number,
  { at, into = 0 }: { readonly at: number; readonly into?: number },
) => {
  const { ctx, loaded, tracks, gains } = recordings;
  const stems = loaded.get(i);
  if (!stems) {
    throw new Error(`${tracks[i].file} plays before it has loaded`);
  }
  // When the page was blocked, it joins later in the bar.
  const t = Math.max(at, ctx.currentTime);
  release(recordings, t);
  const start = tracks[i].bars[bar] + into * barLength(tracks[i], bar) + t - at;
  recordings.sources = CHANNELS.map((channel) => {
    const node = ctx.createBufferSource();
    node.buffer = stems[channel];
    const level = gain(ctx, 1, gains[channel]);
    level.gain.setValueAtTime(0, t);
    level.gain.linearRampToValueAtTime(1, t + 0.004);
    const low =
      channel === 'drums'
        ? filter(ctx, ['highpass', FULL_RANGE, 1], level)
        : null;
    node.connect(low ?? level);
    node.start(t, start);
    node.addEventListener('ended', () => level.disconnect());
    return { channel, node, level, low, gone: false };
  });
};

export type LeadIn = {
  // Seconds between two beats at the original speed, `n` beats after the start
  readonly beat: (n: number) => number;
  readonly speed: (rate: number, at: number) => void;
  readonly open: (at: number) => void;
  // Whether the lead lingers when the track enters
  readonly lingers: boolean;
  readonly linger: (at: number, bar: number) => void;
  readonly end: (at: number) => void;
};

// Eight bars of drums that lead into the entry of track `i`: first quiet and
// without the low end, until open() is called. The caller sets their speed
// beat by beat.
export const leadIn = (
  recordings: Recordings,
  i: number,
  t: number,
  fade: number,
): LeadIn => {
  const { ctx, loaded, tracks, gains } = recordings;
  const { bars, apart } = tracks[i].lead;
  const node = ctx.createBufferSource();
  node.buffer = loaded.get(i)?.lead ?? null;
  const level = gain(ctx, 1, gains.drums);
  const { gain: volume } = level;
  volume.setValueAtTime(0.15, t);
  volume.linearRampToValueAtTime(0.9, t + fade);
  const low = filter(ctx, ['highpass', 240, 1], level);
  node.connect(low);
  node.start(t, bars[0] + Math.max(0, ctx.currentTime - t));
  node.addEventListener('ended', () => level.disconnect());
  let over = false;
  return {
    beat: (n) => {
      const k = Math.min(Math.floor(n / 4), bars.length - 2);
      return (bars[k + 1] - bars[k]) / 4;
    },
    speed: (rate, at) => {
      node.playbackRate.setValueAtTime(rate, at);
    },
    open: (at) => {
      low.frequency.setTargetAtTime(FULL_RANGE, at, 0.012);
      volume.cancelScheduledValues(at);
      volume.setValueAtTime(1, at);
    },
    lingers: apart,
    linger: (at, bar) => {
      over = true;
      node.playbackRate.setValueAtTime((bars[9] - bars[8]) / bar, at);
      low.frequency.setTargetAtTime(240, at, 0.005);
      volume.setValueAtTime(0.6, at);
      volume.linearRampToValueAtTime(0, at + bar);
      node.stop(at + bar);
    },
    end: (at) => {
      if (over) {
        return;
      }
      over = true;
      volume.cancelScheduledValues(at);
      volume.setValueAtTime(1, at);
      volume.linearRampToValueAtTime(0, at + 0.01);
      node.stop(at + 0.02);
    },
  };
};

export const tempoOf = ({ tracks }: Recordings, i: number) =>
  leadTempo(tracks[i]);

const applyLevels = (recordings: Recordings, t: number) => {
  const { gains, held, levels, soft } = recordings;
  for (const channel of CHANNELS) {
    const level = levels[channel] * (channel === 'drums' ? soft : 1);
    gains[channel].gain.setTargetAtTime(
      held && channel !== 'melody' ? 0 : level,
      t,
      0.02,
    );
  }
};

export const setLevel = (
  recordings: Recordings,
  channel: Channel,
  level: number,
) => {
  recordings.levels[channel] = level;
  applyLevels(recordings, recordings.ctx.currentTime);
};

export const setDrums = (recordings: Recordings, level: number) => {
  recordings.soft = level;
  applyLevels(recordings, recordings.ctx.currentTime);
};

export const holdBack = (recordings: Recordings, on: boolean, t: number) => {
  recordings.held = on;
  applyLevels(recordings, t);
};
