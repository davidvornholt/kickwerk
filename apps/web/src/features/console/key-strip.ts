// The picture of the Yamaha's keys. Keys that control something are drawn wider
// than those that only play, to make room for their names.
import { element, make, RELEASES } from './dom';
import {
  actionOf,
  GROUPS,
  HIGHEST,
  isControl,
  isNumber,
  isWhite,
  LOWEST,
  noteName,
} from './key-map';
import { current } from './state';

const CONTROL_WIDTH = 2.3;

const keys = new Map<number, HTMLElement>();

type Handlers = {
  readonly press: (midi: number) => void;
  readonly release: (midi: number) => void;
};

export const showKey = (midi: number, isDown: boolean) =>
  keys.get(midi)?.classList.toggle('down', isDown);

export const buildKeys = ({ press, release }: Handlers) => {
  // The pointer lets go only of what it pressed, not of keys held on the Yamaha.
  const touched = new Set<number>();
  const touch = (midi: number) => {
    touched.add(midi);
    press(midi);
  };
  for (let midi = LOWEST; midi <= HIGHEST; midi += 1) {
    const key = make('div');
    key.className = isWhite(midi) ? 'w' : 'k';
    key.addEventListener('pointerdown', ({ pointerId }) => {
      // Otherwise the pointer could not slide on to the next key.
      if (key.hasPointerCapture(pointerId)) {
        key.releasePointerCapture(pointerId);
      }
      touch(midi);
    });
    key.addEventListener('pointerenter', ({ buttons }) => {
      if (buttons && !isControl(midi)) {
        touch(midi);
      }
    });
    for (const kind of RELEASES) {
      key.addEventListener(kind, () => {
        if (touched.delete(midi)) {
          release(midi);
        }
      });
    }
    keys.set(midi, key);
    element('keys').append(key);
  }
};

const labelKey = (key: HTMLElement, midi: number) => {
  const { root, scale } = current();
  const isControlling = isControl(midi);
  const { classList } = key;
  classList.toggle('ctl', isControlling);
  classList.toggle('group', isControlling && GROUPS.has(midi));
  classList.toggle('number', isControlling && isNumber(midi));
  classList.toggle(
    'fit',
    !isControlling && scale.includes((midi - root + 120) % 12),
  );
  const isOctave = midi % 12 === 0;
  if (isControlling) {
    key.replaceChildren(
      make('span', actionOf(midi)?.name ?? ''),
      ...(isOctave ? [make('small', noteName(midi))] : []),
    );
  } else {
    // Without the octave's number
    key.textContent = isWhite(midi) ? noteName(midi).slice(0, 1) : '';
  }
};

export const labelKeys = () => {
  const widthOf = (midi: number) => (isControl(midi) ? CONTROL_WIDTH : 1);
  let sum = 0;
  for (const midi of keys.keys()) {
    sum += isWhite(midi) ? widthOf(midi) : 0;
  }
  const unit = 100 / sum;
  let left = 0;
  for (const [midi, key] of keys) {
    const white = isWhite(midi);
    const width = widthOf(midi) * unit * (white ? 1 : 0.5);
    key.style.width = `${width}%`;
    key.style.left = `${white ? left : left - width / 2}%`;
    left += white ? width : 0;
    labelKey(key, midi);
  }
};
