// The names of the lanes with their levels. A click silences a layer of the
// synths.
import {
  isRecording,
  type Playable,
  secondsAt,
} from '../../shared/music/journey';
import type { Channel, Layer } from '../../shared/music/types';
import { element, make, write } from './dom';
import { loudnessIn } from './format';
import { withSound } from './sound';
import { view } from './state';
import { type Levels, RULER } from './wave';
import { FRAME_RATE, frameSize, type Lane, lanesOf } from './waveforms';

// A recording's level is the highest of the last fifth of a second.
const LOOK_BACK = FRAME_RATE / 5;

type Name = {
  readonly lane: Lane;
  readonly box: HTMLElement;
  readonly level: HTMLElement;
};
let names: ReadonlyArray<Name> = [];

const makeName = (lane: Lane, n: number, count: number): Name => {
  const { layer, name } = lane;
  const level = make('span');
  const box = make(layer ? 'button' : 'div', make('b', name), level);
  box.style.top = `calc(${RULER}px + (100% - ${RULER}px) * ${(n + 0.5) / count})`;
  if (layer) {
    box.title = `${name} stumm schalten`;
    box.addEventListener('pointerdown', () =>
      withSound(({ engine }) => engine.mute(layer)),
    );
  }
  return { lane, box, level };
};

export const buildLaneNames = (track: Playable) => {
  const lanes = lanesOf(track);
  names = lanes.map((lane, n) => makeName(lane, n, lanes.length));
  element('lanes').replaceChildren(...names.map(({ box }) => box));
};

export type Heard = {
  readonly track: Playable;
  readonly bar: number;
  readonly peaks: Uint8Array | null;
  readonly levels: Levels;
  readonly open: Readonly<Record<Channel, number>>;
  readonly muted: Partial<Readonly<Record<Layer, boolean>>>;
};

const levelOf = (
  { at, id, channel }: Lane,
  { track, bar, peaks, levels, open }: Heard,
) => {
  if (!isRecording(track)) {
    return levels[id] ?? 0;
  }
  if (!peaks) {
    return 0;
  }
  const end = Math.floor(secondsAt(track, bar) * FRAME_RATE);
  let top = 0;
  for (let i = Math.max(0, end - LOOK_BACK); i < end; i += 1) {
    top = Math.max(top, peaks[i * frameSize(track) + at] ?? 0);
  }
  return (top / 255) * (channel ? open[channel] : 1);
};

export const showLaneLevels = (heard: Heard) => {
  for (const { lane, box, level } of names) {
    const x = view.playing ? levelOf(lane, heard) : 0;
    write(level, loudnessIn(x, 0.003));
    const isOff = lane.layer !== null && Boolean(heard.muted[lane.layer]);
    box.classList.toggle('off', isOff);
  }
};
