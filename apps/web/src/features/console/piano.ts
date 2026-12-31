// Playing the keys, on the Yamaha or with the mouse
import type { Lead } from '../../shared/engine/synths';
import { inputOf, put, selectOf } from './dom';
import { actionOf, isControl, noteName } from './key-map';
import { showKey } from './key-strip';
import { type Sound, soundNow, withSound } from './sound';
import { current } from './state';

// Letting go does what fits the key as it was pressed, even when its role has
// changed since.
type Held = { readonly letGo: () => void; readonly isNote: boolean };
const held = new Map<number, Held>();
const pressed = new Set<number>();
// Notes that ring on while the pedal is down
const sustained = new Set<number>();
let isPedalDown = false;

// The nearest note of the track's scale
const snap = (midi: number) => {
  if (!inputOf('snap').checked) {
    return midi;
  }
  const { root, scale } = current();
  const fits = (note: number) =>
    scale.includes((((note - root) % 12) + 12) % 12);
  const step = [0, -1, 1, -2, 2].find((by) => fits(midi + by));
  return midi + (step ?? 0);
};

const letGo = (midi: number) => {
  sustained.delete(midi);
  held.get(midi)?.letGo();
  held.delete(midi);
};

const play = ({ ctx, engine, bend }: Sound, midi: number, touch: number) => {
  letGo(midi);
  if (isControl(midi)) {
    const action = actionOf(midi);
    if (action?.up) {
      held.set(midi, { letGo: action.up, isNote: false });
    }
    action?.down();
    return;
  }
  // Hard and gentle touches end up close together, so nothing jumps out.
  const vel = 0.5 + 0.35 * touch;
  const lead = selectOf('lead').value as Lead;
  const note = engine.note(lead, snap(midi), { vel, bend });
  held.set(midi, { letGo: () => note.stop(ctx.currentTime), isNote: true });
};

export const releaseKey = (midi: number) => {
  pressed.delete(midi);
  showKey(midi, false);
  if (isPedalDown && held.get(midi)?.isNote) {
    sustained.add(midi);
  } else {
    letGo(midi);
  }
};

// `touch` goes from 0 to 1.
export const pressKey = (midi: number, touch: number) => {
  pressed.add(midi);
  showKey(midi, true);
  put(
    'touched',
    `Letzte Taste ${noteName(midi)}, Anschlag ${Math.round(touch * 127)}`,
  );
  const sound = soundNow();
  if (sound?.ctx.state === 'running') {
    play(sound, midi, touch);
    return;
  }
  withSound((started) => {
    play(started, midi, touch);
    if (!pressed.has(midi)) {
      // Let go of while the sound started up
      releaseKey(midi);
    }
  });
};

export const setPedal = (isDown: boolean) => {
  isPedalDown = isDown;
  if (!isDown) {
    for (const midi of sustained) {
      letGo(midi);
    }
  }
};

// Takes the wheel's place from -1 to 1.
export const bendTo = (x: number) => {
  const sound = soundNow();
  sound?.bend.offset.setTargetAtTime(x * 200, sound.ctx.currentTime, 0.005);
};

// The keyboard is gone: nothing may stay pressed.
export const releaseAll = () => {
  isPedalDown = false;
  for (const midi of new Set([...pressed, ...held.keys()])) {
    releaseKey(midi);
  }
  bendTo(0);
};
