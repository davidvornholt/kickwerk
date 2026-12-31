// What the Yamaha's keys do: three octaves control the app, the two above them
// play along.
import { ACTIONS, type Action } from './actions';
import { inputOf } from './dom';
import { chooseNumber, hasNumber } from './track-list';

export const LOWEST = 36;
export const HIGHEST = 96;
const PLAY_FROM = 72;
// The third octave starts the first tracks of the list.
const NUMBERS_FROM = 60;

// The white keys where another kind of control begins
export const GROUPS: ReadonlySet<number> = new Set([
  36,
  43,
  45,
  48,
  53,
  59,
  NUMBERS_FROM,
  PLAY_FROM,
]);

const CONTROLS: ReadonlyMap<number, Action> = new Map<number, Action>([
  [36, ACTIONS.break],
  [37, ACTIONS.crash],
  [38, ACTIONS.build],
  [39, ACTIONS.impact],
  [40, ACTIONS.drop],
  [41, ACTIONS.groove],
  [42, ACTIONS.clap],
  [43, ACTIONS.next],
  [44, ACTIONS.roll],
  [45, ACTIONS.kick],
  [46, ACTIONS.riser],
  [47, ACTIONS.stutter],
  [48, ACTIONS.back],
  [49, ACTIONS.stab],
  [50, ACTIONS.fwd],
  [51, ACTIONS.cancel],
  [52, ACTIONS.auto],
  [53, ACTIONS.drums],
  [54, ACTIONS.rattle],
  [55, ACTIONS.bass],
  [56, ACTIONS.gate],
  [57, ACTIONS.melody],
  [59, ACTIONS.now],
]);

const NOTES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'H'];
export const isWhite = (midi: number) => NOTES[midi % 12].length === 1;
export const noteName = (midi: number) =>
  `${NOTES[midi % 12]}${Math.floor(midi / 12) - 1}`;

export const isControl = (midi: number) =>
  inputOf('control').checked && midi < PLAY_FROM;
export const isNumber = (midi: number) =>
  midi >= NUMBERS_FROM && midi < PLAY_FROM;

export const actionOf = (midi: number): Action | null => {
  if (isNumber(midi)) {
    const n = midi - NUMBERS_FROM;
    return hasNumber(n)
      ? { name: String(n + 1), down: () => chooseNumber(n) }
      : null;
  }
  return CONTROLS.get(midi) ?? null;
};

export const keyOf = (action: Action) => {
  for (const [midi, other] of CONTROLS) {
    if (other === action) {
      return midi;
    }
  }
  return null;
};
