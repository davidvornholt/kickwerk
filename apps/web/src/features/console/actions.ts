// Everything a pad, a key of the computer or a key of the Yamaha can do
import type { Engine } from '../../shared/engine/engine';
import { PARTS } from '../../shared/music/journey';
import type { Channel, Part } from '../../shared/music/types';
import { cutChannel } from './faders';
import { choosePartOf } from './parts';
import { hurry, jumpBack, jumpOn, takeBack, toggleSong } from './player';
import { withSound } from './sound';
import { chooseNext } from './track-list';

export type Action = {
  readonly name: string;
  readonly down: () => void;
  readonly up?: () => void;
};

const tap = (name: string, play: (engine: Engine) => void): Action => ({
  name,
  down: () => withSound(({ engine }) => play(engine)),
});

const hold = (
  name: string,
  play: (engine: Engine, isOn: boolean) => void,
): Action => ({
  name,
  down: () => withSound(({ engine }) => play(engine, true)),
  up: () => withSound(({ engine }) => play(engine, false)),
});

const part = (id: Part): Action => ({
  name: PARTS[id].name,
  down: () => choosePartOf(id),
});

const cut = (id: Channel, name: string): Action => ({
  name,
  down: () => cutChannel(id),
});

export const PADS = {
  kick: hold('Kick weg', (engine, isOn) => engine.holdKick(isOn)),
  stutter: hold('Stottern', (engine, isOn) => engine.stutter(isOn)),
  rattle: hold('Rattern', (engine, isOn) =>
    engine.stutter(isOn, isOn ? 16 : undefined),
  ),
  gate: hold('Gate', (engine, isOn) => engine.gate(isOn)),
  crash: tap('Crash', (engine) => engine.hit('crash')),
  impact: tap('Einschlag', (engine) => engine.hit('impact')),
  clap: tap('Clap', (engine) => engine.hit('clap')),
  roll: tap('Wirbel', (engine) => engine.hit('roll')),
  riser: tap('Anlauf', (engine) => engine.hit('riser')),
  stab: tap('Akkord', (engine) => engine.hit('stab')),
} as const;
export type PadName = keyof typeof PADS;

export const ACTIONS = {
  ...PADS,
  groove: part('groove'),
  break: part('break'),
  build: part('build'),
  drop: part('drop'),
  next: { name: 'Nächster', down: chooseNext },
  back: { name: 'Zurück', down: jumpBack },
  fwd: { name: 'Vor', down: jumpOn },
  auto: { name: 'Song', down: toggleSong },
  now: { name: 'Sofort', down: hurry },
  cancel: { name: 'Abbrechen', down: takeBack },
  // The soft hyphen lets the name break on its key.
  drums: cut('drums', 'Schlag\u00adzeug'),
  bass: cut('bass', 'Bass'),
  melody: cut('melody', 'Melodie'),
} as const;
