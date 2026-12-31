import { FIRST_BPM } from '../music/journey';
import type { Channel, Layer, Part, Recording, Section } from '../music/types';
import { createKit, type Kit } from './kit';
import { createMixer, FIRST_ECHO_BPM, type Mixer } from './mixer';
import { createRecordings, type LeadIn, type Recordings } from './recordings';
import { randomFrom } from './synthesis';

// A sixteenth as it is reported to the display once it is scheduled
export type StepReport = {
  readonly track: number;
  readonly deck: number | null;
  readonly section: Section;
  readonly journey: number;
  readonly bar: number;
  readonly bars: number;
  readonly sixteenth: number;
  // The bar within the whole track
  readonly at: number;
  readonly bpm: number;
  readonly barSeconds: number;
};

export type HitKind = EffectName | 'count' | 'end' | 'kick' | 'midnight';

export type Listeners = {
  readonly onStep: (t: number, step: StepReport) => void;
  readonly onHit: (t: number, kind: HitKind, value?: number) => void;
};

// What a transition leads to
export type Destination =
  | { readonly deck: number; readonly track?: undefined }
  | { readonly deck?: undefined; readonly track: number };

export type Mix = Destination & {
  // Bars and beats that have passed
  n: number;
  beats: number;
  readonly from: number;
  readonly next: number;
  // The bar at which the old track is gone and the tempo starts to glide
  readonly over: number;
  readonly drums: LeadIn | null;
};

export type Deck = {
  readonly i: number;
  bar: number;
  loop: number | null;
  // Whether the stems have begun to leave towards a chosen part
  led: boolean;
};

export type Transport = {
  playing: boolean;
  track: number;
  section: Section;
  // Sixteenths within the current section
  step: number;
  bpm: number;
  target: number;
  next: number;
  // Whether parts follow one another, and whether tracks do
  auto: boolean;
  chain: boolean;
  journey: number;
  bars: number;
  pass: number;
  queueSection: Part | null;
  queueTrack: number | null;
  queueDeck: number | null;
  queuePart: number | null;
  // The recording whose part was chosen
  queueFrom: number | null;
  midnight: number | null;
  phase: 'count' | 'wait' | null;
  // A recording that plays instead of the synths
  deck: Deck | null;
  resume: number;
  seek: number | null;
  mix: Mix | null;
  now: boolean;
  back: boolean;
  // A choice or a jump led into the outro, so the next track is due.
  handOver: boolean;
  // Counts the starts, so that a late report of an old ending is recognised
  run: number;
};

// A sixteenth that has been scheduled
export type Step = {
  readonly t: number;
  readonly sixteenth: number;
  readonly length: number;
  readonly tonality: Pick<Recording, 'root' | 'scale'>;
};

export type FillName = 'riser' | 'roll';
export type EffectName = FillName | 'clap' | 'crash' | 'impact' | 'stab';
export type HoldName = 'gate' | 'kick' | 'stutter';

export type Fill = {
  readonly advance: (t: number, length: number) => void;
  readonly end: (t: number, interrupted?: boolean) => void;
};

type Waiting = {
  readonly fits: (sixteenth: number) => boolean;
  readonly fire: (step: Step) => void;
};

export type Core = {
  readonly ctx: BaseAudioContext;
  readonly listeners: Listeners;
  readonly mixer: Mixer;
  readonly kit: Kit;
  readonly st: Transport;
  recordings: Recordings;
  // Bars played of the ending, or -1 while it waits for its phrase
  ending: number | null;
  random: () => number;
  echoBpm: number;
  // Ends of the rising noises
  readonly rises: Set<(at: number) => void>;
  readonly drives: Map<number, Float32Array<ArrayBuffer>>;
  // The last few sixteenths, so a press can still land on the very next one
  readonly grid: Array<Step>;
  // Effects wait for the next place in the bar where they belong.
  readonly waiting: Map<EffectName | HoldName, Waiting>;
  readonly holds: Map<HoldName, boolean>;
  readonly held: Map<HoldName, (on: boolean, t: number) => void>;
  readonly fills: Map<FillName, Fill>;
  gated: boolean;
  kickHeld: boolean;
  hardness: number;
  readonly mutes: Set<Layer>;
  readonly levels: Record<Channel, number>;
};

const createTransport = (): Transport => ({
  playing: false,
  track: 0,
  section: 'intro',
  step: 0,
  bpm: FIRST_BPM,
  target: FIRST_BPM,
  next: 0,
  auto: true,
  chain: false,
  journey: 0,
  bars: 0,
  pass: 0,
  queueSection: null,
  queueTrack: null,
  queueDeck: null,
  queuePart: null,
  queueFrom: null,
  midnight: null,
  phase: null,
  deck: null,
  resume: 0,
  seek: null,
  mix: null,
  now: false,
  back: false,
  handOver: false,
  run: 0,
});

export const createCore = (
  ctx: BaseAudioContext,
  listeners: Listeners,
): Core => {
  const mixer = createMixer(ctx);
  return {
    ctx,
    listeners,
    mixer,
    kit: createKit(ctx),
    st: createTransport(),
    recordings: createRecordings(ctx, [], {
      to: mixer.recordings,
      meters: mixer.meters,
    }),
    ending: null,
    random: randomFrom(2027),
    echoBpm: FIRST_ECHO_BPM,
    rises: new Set(),
    drives: new Map(),
    grid: [],
    waiting: new Map(),
    holds: new Map(),
    held: new Map(),
    fills: new Map(),
    gated: false,
    kickHeld: false,
    hardness: 1,
    mutes: new Set(),
    levels: { drums: 1, bass: 1, melody: 1 },
  };
};

// Forgets every choice that has not been carried out yet.
export const clearQueue = (st: Transport) => {
  st.queueSection = null;
  st.queueTrack = null;
  st.queueDeck = null;
};
