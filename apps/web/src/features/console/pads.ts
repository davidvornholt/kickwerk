// The effects, held or tapped
import type { Engine } from '../../shared/engine/engine';
import { ACTIONS, PADS, type PadName } from './actions';
import { element, make, RELEASES } from './dom';
import { keyOf, noteName } from './key-map';
import { withSound } from './sound';
import { position, view } from './state';

type Row = 'hold' | 'tap';
export const PAD_KEYS: ReadonlyArray<
  readonly [name: PadName, key: string, row: Row]
> = [
  ['kick', 's', 'hold'],
  ['stutter', 'd', 'hold'],
  ['rattle', 'r', 'hold'],
  ['gate', 't', 'hold'],
  ['crash', 'f', 'tap'],
  ['impact', 'g', 'tap'],
  ['clap', 'h', 'tap'],
  ['roll', 'j', 'tap'],
  ['riser', 'k', 'tap'],
  ['stab', 'l', 'tap'],
];

export type Pad = {
  readonly press: () => void;
  readonly release: () => void;
};

const buttons = new Map<PadName, HTMLButtonElement>();

// Roll and riser end on a bar line that is at least half a bar away, and the
// pad shows how long that takes.
const showRun = (button: HTMLButtonElement) => {
  const left = view.playing ? 1 - (position() % 1) : 1;
  const bars = left < 0.5 ? left + 1 : left;
  button.style.setProperty('--d', `${bars * view.barSeconds}s`);
  button.classList.remove('run');
  // Asking for the size makes the animation start anew.
  button.getBoundingClientRect();
  button.classList.add('run');
};

const makePad = (name: PadName, key: string): Pad => {
  const { name: label, ...action } = PADS[name] as (typeof ACTIONS)['kick'];
  const midi = keyOf(ACTIONS[name]);
  const button = make(
    'button',
    make('span', label),
    make('em', midi === null ? '' : noteName(midi)),
    make('kbd', key.toUpperCase()),
  );
  buttons.set(name, button);
  let isPressed = false;
  const press = () => {
    isPressed = true;
    withSound(() => {
      // Let go of while the sound started up
      if (!isPressed && action.up) {
        return;
      }
      button.classList.toggle('down', isPressed);
      action.down();
      if (name === 'roll' || name === 'riser') {
        showRun(button);
      }
    });
  };
  const release = () => {
    if (isPressed) {
      isPressed = false;
      button.classList.remove('down');
      action.up?.();
    }
  };
  button.addEventListener('pointerdown', (event) => {
    if (event.button === 0) {
      press();
    }
  });
  for (const kind of RELEASES) {
    button.addEventListener(kind, release);
  }
  button.addEventListener('keydown', ({ key: pressed, repeat }) => {
    if (pressed === 'Enter' && !repeat) {
      press();
    }
  });
  button.addEventListener('keyup', ({ key: released }) => {
    if (released === 'Enter') {
      release();
    }
  });
  button.addEventListener('animationend', () => button.classList.remove('run'));
  return { press, release };
};

// Returns the pads by their key.
export const buildPads = (): ReadonlyMap<string, Pad> =>
  new Map(
    PAD_KEYS.map(([name, key, row]) => {
      const pad = makePad(name, key);
      const button = buttons.get(name);
      if (button) {
        element(row).append(button);
      }
      return [key, pad];
    }),
  );

// A pad waits for the place in the bar where it fits.
export const showWaiting = (engine: Engine | undefined) => {
  for (const [name, button] of buttons) {
    // Both of them use the engine's stutter.
    const isStutter = name === 'stutter' || name === 'rattle';
    const isWaiting = engine?.isWaiting(name === 'rattle' ? 'stutter' : name);
    const isMine = !isStutter || button.classList.contains('down');
    button.classList.toggle('wait', Boolean(isWaiting) && isMine);
  }
};
