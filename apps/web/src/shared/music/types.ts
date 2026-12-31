export type Layer =
  | 'bass'
  | 'brk'
  | 'hats'
  | 'hook'
  | 'kick'
  | 'pad'
  | 'perc'
  | 'rumble'
  | 'seq'
  | 'stab';

export type Channel = 'bass' | 'drums' | 'melody';

export type Part = 'break' | 'build' | 'drop' | 'groove' | 'intro' | 'outro';

// Besides the parts of a track: the wait for the countdown, the countdown, a
// playing recording, and the stretch of a transition that belongs to no track.
export type Section = Part | 'countdown' | 'deck' | 'mix' | 'wait';

export type PerPart<Value> = Partial<Record<Section, Value>>;

export type Order = PerPart<string> & { readonly reprise?: string };

export type Rows = {
  readonly rows: ReadonlyArray<string>;
  readonly order?: Order;
};

export type Chord = ReadonlyArray<number>;

export type Chords = {
  readonly bars?: number;
  readonly chords: ReadonlyArray<Chord>;
};

export type KickShape = {
  readonly f?: number;
  readonly top?: number;
  readonly sweep?: number;
  readonly decay?: number;
  readonly drive?: number;
  readonly click?: number;
  readonly tone?: number;
};

export type SynthName =
  | 'acid'
  | 'air'
  | 'bounce'
  | 'brake'
  | 'drift'
  | 'dub'
  | 'glass'
  | 'grit'
  | 'haze'
  | 'hoover'
  | 'horn'
  | 'mallet'
  | 'motor'
  | 'organ'
  | 'pick'
  | 'pluck'
  | 'pulse'
  | 'rave'
  | 'reed'
  | 'reese'
  | 'roll'
  | 'saw'
  | 'soft'
  | 'sub'
  | 'swell'
  | 'tape'
  | 'tine'
  | 'tube'
  | 'wood';

export type DrumName =
  | 'backbeat'
  | 'beads'
  | 'bell'
  | 'bkick'
  | 'block'
  | 'brush'
  | 'chank'
  | 'clang'
  | 'clangLow'
  | 'clap'
  | 'crash'
  | 'doum'
  | 'fire1'
  | 'fire2'
  | 'fire3'
  | 'ghost'
  | 'hands'
  | 'hatC'
  | 'hatC2'
  | 'hatO'
  | 'impact'
  | 'knock'
  | 'mute'
  | 'noise'
  | 'ride'
  | 'rim'
  | 'roll'
  | 'shaker'
  | 'snare'
  | 'swell'
  | 'tek'
  | 'tick'
  | 'tom'
  | 'triplet'
  | 'windDown';

export type Melody = Rows & {
  readonly sound: SynthName;
  readonly oct: number;
  readonly len: number;
  readonly vel?: number;
  readonly pan?: number;
  readonly sweep?: number;
};

export type Percussion = readonly [
  name: DrumName,
  rows: ReadonlyArray<string> | string,
  pan: number,
];

export type Track = {
  readonly name: string;
  readonly mood: string;
  readonly color: string;
  readonly bpm: number;
  readonly root: number;
  readonly scale: ReadonlyArray<number>;
  readonly key: string;
  readonly swing: number;
  readonly level?: PerPart<number>;
  readonly layers?: PerPart<ReadonlyArray<Layer>>;
  readonly kick: KickShape;
  readonly kicks?: Rows;
  readonly brokenGroove?: string;
  readonly rumble: number;
  readonly roll?: number;
  readonly hats: {
    readonly c: ReadonlyArray<string>;
    readonly o: ReadonlyArray<string>;
    readonly r: ReadonlyArray<string>;
  };
  readonly clap: ReadonlyArray<string>;
  readonly perc: ReadonlyArray<Percussion>;
  readonly fills?: ReadonlyArray<readonly [name: DrumName, row: string]>;
  readonly brk: ReadonlyArray<string> | null;
  readonly bridge?: Rows & { readonly sound: DrumName };
  readonly bass: {
    readonly sound: SynthName;
    readonly oct: number;
    readonly rows: ReadonlyArray<string>;
    readonly swing?: boolean;
    readonly follow?: boolean;
  };
  readonly seq: Melody;
  readonly hook?: Melody;
  readonly stab: Rows &
    Chords & {
      readonly sound: SynthName;
      readonly oct: number;
      readonly steps?: number;
    };
  readonly pad: Pad;
  readonly countdown?: Pad;
};

export type Pad = Chords & {
  readonly oct: number;
  readonly bars: number;
  readonly vol?: number;
  readonly drop?: string;
};

type Changes<Value> = {
  readonly [Key in keyof Value]?: NonNullable<Value[Key]> extends
    | ReadonlyArray<unknown>
    | string
    ? Value[Key]
    : Changes<Value[Key]>;
};

export type TrackSource = Track & { readonly second?: Changes<Track> };

// An excerpt of a recording, prepared by apps/web/tools/prepare-set.py
export type Recording = {
  readonly file: string;
  readonly name: string;
  readonly artist: string;
  readonly color: string;
  readonly key: string;
  readonly root: number;
  readonly scale: ReadonlyArray<number>;
  // Seconds at which each bar starts, and the end of the last one
  readonly bars: ReadonlyArray<number>;
  readonly parts: ReadonlyArray<readonly [part: Part, bar: number]>;
  readonly entry: number;
  readonly lead: {
    readonly bars: ReadonlyArray<number>;
    // Whether the lead comes from elsewhere in the track
    readonly apart: boolean;
  };
  readonly follows: boolean;
};
