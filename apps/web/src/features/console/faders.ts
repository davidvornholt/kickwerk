// The mixer. A level fader's gain is the square of its position, so every
// centimetre sounds alike.
import type { Engine } from '../../shared/engine/engine';
import { perChannel } from '../../shared/music/journey';
import type { Channel } from '../../shared/music/types';
import { contextOf } from './canvas';
import { element, make } from './dom';
import { hertz, percent, signed } from './format';
import { type Sound, soundNow, withSound } from './sound';

type FaderId = Channel | 'filter' | 'hardness' | 'live' | 'space' | 'volume';
type Tick = readonly [position: number, text: string];

type Design = {
  readonly id: FaderId;
  readonly name: string;
  readonly value: number;
  readonly apply: (engine: Engine, x: number) => void;
  readonly min?: number;
  // The first of a group
  readonly first?: boolean;
  readonly ticks?: ReadonlyArray<Tick>;
  readonly text?: (x: number) => string;
  // The channel its button cuts, and the key for it
  readonly cut?: { readonly channel: Channel; readonly key: string };
};

type Fader = Design & {
  readonly input: HTMLInputElement;
  readonly output: HTMLOutputElement;
  readonly button: HTMLButtonElement;
  // Level faders show their level next to them.
  readonly meter: HTMLCanvasElement | null;
  shown: number;
  // Where it stood before it was cut
  before: number;
};

const DECIBEL_TICKS: ReadonlyArray<Tick> = [
  ...[0, -3, -6, -12, -24].map(
    (level) => [10 ** (level / 40), signed(level, 0)] as const,
  ),
  [0, '∞'],
];
const PERCENT_TICKS: ReadonlyArray<Tick> = [1, 0.75, 0.5, 0.25, 0].map(
  (x) => [x, String(x * 100)] as const,
);

const decibels = (x: number) =>
  x > 0.005 ? `${signed(40 * Math.log10(x))} dB` : 'aus';

// The filter's middle is easy to hit.
const settled = (x: number) => (Math.abs(x) < 0.05 ? 0 : x);
const filterText = (x: number) => {
  if (settled(x) === 0) {
    return 'offen';
  }
  return x > 0
    ? `über ${hertz(20 * 225 ** x)}`
    : `unter ${hertz(20_000 * 0.008 ** -x)}`;
};

const channelFader = (id: Channel, name: string, key: string): Design => ({
  id,
  name,
  value: 1,
  cut: { channel: id, key },
  apply: (engine, x) => engine.setChannel(id, x * x),
});

const DESIGNS: ReadonlyArray<Design> = [
  channelFader('drums', 'Schlagzeug', 'Q'),
  channelFader('bass', 'Bass', 'W'),
  channelFader('melody', 'Melodie', 'E'),
  {
    id: 'live',
    name: 'Tasten',
    value: 0.4,
    apply: (engine, x) => engine.setLiveVolume(x),
  },
  {
    id: 'filter',
    name: 'Filter',
    value: 0,
    min: -1,
    first: true,
    ticks: [
      [1, '4,5k'],
      [0.5, '300'],
      [0, 'offen'],
      [-0.5, '1,8k'],
      [-1, '160'],
    ],
    text: filterText,
    apply: (engine, x) => engine.setFilter(settled(x)),
  },
  {
    id: 'space',
    name: 'Echo',
    value: 0,
    ticks: PERCENT_TICKS,
    text: percent,
    apply: (engine, x) => engine.setEcho(x),
  },
  {
    id: 'hardness',
    name: 'Härte',
    value: 0.6,
    ticks: PERCENT_TICKS,
    text: percent,
    apply: (engine, x) => engine.setHardness(x),
  },
  {
    id: 'volume',
    name: 'Gesamt',
    value: 0.9,
    first: true,
    apply: (engine, x) => engine.setVolume(x),
  },
];

const faders = new Map<FaderId, Fader>();
const faderOf = (id: FaderId) => {
  const fader = faders.get(id);
  if (!fader) {
    throw new Error(`There is no fader called "${id}" yet.`);
  }
  return fader;
};

const placeOf = ({ input }: Fader) => Number(input.value);

const tell = (fader: Fader) => {
  const { output, text = decibels } = fader;
  output.value = text(placeOf(fader));
};

// Tells the engine too, once there is one.
const turned = (fader: Fader) => {
  tell(fader);
  const engine = soundNow()?.engine;
  if (engine) {
    fader.apply(engine, placeOf(fader));
  }
};

export const setFader = (id: FaderId, x: number) => {
  const fader = faderOf(id);
  fader.input.value = String(x);
  turned(fader);
};

export const applyFaders = ({ engine }: Sound) => {
  for (const fader of faders.values()) {
    fader.apply(engine, placeOf(fader));
  }
};

export const cutChannel = (id: Channel) =>
  withSound(() => {
    const fader = faderOf(id);
    const x = placeOf(fader);
    if (x > 0) {
      fader.before = x;
    }
    setFader(id, x > 0 ? 0 : fader.before);
  });

// How far the channels are open
export const openChannels = () => perChannel((id) => placeOf(faderOf(id)) ** 2);

const makeInput = ({ name, value, min = 0 }: Design) => {
  const input = make('input');
  Object.assign(input, { type: 'range', min, max: 1, step: 0.01 });
  // Set last, because the range limits it
  input.value = String(value);
  input.setAttribute('aria-label', name);
  return input;
};

const makeTicks = ({ min = 0, ticks = DECIBEL_TICKS }: Design) => {
  const box = make('div');
  box.className = 'ticks';
  for (const [x, text] of ticks) {
    const tick = make('i', make('b', text));
    tick.style.top = `${(100 * (1 - x)) / (1 - min)}%`;
    box.append(tick);
  }
  return box;
};

// Cuts a channel, opens the filter, or only keeps the row in line.
const makeButton = ({ id, name, cut }: Design) => {
  const button = make('button', cut?.key ?? '');
  if (cut) {
    button.title = `${name} an und aus`;
    button.addEventListener('pointerdown', () => cutChannel(cut.channel));
  } else if (id === 'filter') {
    button.textContent = '0';
    button.title = 'Filter aus';
    button.addEventListener('pointerdown', () => setFader(id, 0));
  } else {
    button.style.visibility = 'hidden';
  }
  return button;
};

const makeMeter = ({ ticks }: Design) => {
  if (ticks) {
    return null;
  }
  const meter = make('canvas');
  Object.assign(meter, { width: 7, height: 1 });
  return meter;
};

export const buildFaders = () => {
  for (const design of DESIGNS) {
    const { id, name, value, first } = design;
    const fader: Fader = {
      ...design,
      input: makeInput(design),
      output: make('output'),
      button: makeButton(design),
      meter: makeMeter(design),
      shown: 0,
      before: 1,
    };
    const { input, output, button, meter } = fader;
    faders.set(id, fader);
    tell(fader);
    input.addEventListener('input', () => turned(fader));
    input.addEventListener('dblclick', () => setFader(id, value));
    // Arrow keys jump in the track, so a fader must not keep the focus.
    input.addEventListener('pointerup', () => input.blur());
    const slot = make(
      'div',
      makeTicks(design),
      input,
      ...(meter ? [meter] : []),
    );
    slot.className = 'slot';
    const strip = make('div', make('span', name), slot, output, button);
    strip.className = first ? 'ch first' : 'ch';
    element('mixer').append(strip);
  }
};

const METER_ROW = 9;
const meterColor = (row: number, rows: number, lit: number) => {
  if (row >= lit) {
    return '#b7b3a6';
  }
  return row > rows * 0.94 ? '#e8501e' : '#1c1b18';
};

// Drawn on the scale of the fader next to it
export const drawMeter = (id: Channel | 'live' | 'volume', level: number) => {
  const fader = faderOf(id);
  const { meter } = fader;
  if (!meter) {
    return;
  }
  fader.shown = Math.max(level, fader.shown * 0.9);
  const height = meter.clientHeight;
  if (meter.height !== height) {
    meter.height = height;
  }
  const c = contextOf(meter);
  c.clearRect(0, 0, meter.width, height);
  const rows = Math.floor((height - 2 * METER_ROW) / METER_ROW);
  const lit = Math.round(Math.sqrt(Math.min(1, fader.shown)) * rows);
  for (let row = 0; row < rows; row += 1) {
    c.fillStyle = meterColor(row, rows, lit);
    c.fillRect(
      0,
      height - METER_ROW - (row + 1) * METER_ROW + 1,
      meter.width,
      METER_ROW - 1,
    );
  }
};

export const showCuts = () => {
  for (const fader of faders.values()) {
    if (fader.cut) {
      fader.button.classList.toggle('lit', placeOf(fader) > 0);
    }
  }
};
