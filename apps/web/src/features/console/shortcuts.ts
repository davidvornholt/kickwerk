// The keys of the computer
import { ACTIONS } from './actions';
import { toggleBigScreen } from './big-screen';
import { dialogOf } from './dom';
import type { Pad } from './pads';
import { canHurry } from './plan';
import { hurry, jumpBack, jumpOn, toggle, toggleChain } from './player';
import { soundNow } from './sound';

const SHORTCUTS: Readonly<Record<string, () => void>> = {
  q: ACTIONS.drums.down,
  w: ACTIONS.bass.down,
  e: ACTIONS.melody.down,
  a: ACTIONS.auto.down,
  i: toggleChain,
  u: ACTIONS.next.down,
  x: ACTIONS.groove.down,
  c: ACTIONS.break.down,
  v: ACTIONS.build.down,
  n: ACTIONS.drop.down,
  b: toggleBigScreen,
  escape: ACTIONS.cancel.down,
  arrowleft: jumpBack,
  arrowright: jumpOn,
};

const isElsewhere = (event: KeyboardEvent) =>
  event.repeat ||
  event.ctrlKey ||
  event.metaKey ||
  event.altKey ||
  event.target instanceof HTMLSelectElement ||
  dialogOf('settings').open;

export const wireShortcuts = (pads: ReadonlyMap<string, Pad>) => {
  document.addEventListener('keydown', (event) => {
    if (isElsewhere(event)) {
      return;
    }
    const key = event.key.toLowerCase();
    if (key === ' ') {
      event.preventDefault();
      // Otherwise the space bar would press the button too.
      if (document.activeElement instanceof HTMLButtonElement) {
        document.activeElement.blur();
      }
      toggle();
    } else if (key === 'enter' && canHurry(soundNow()?.engine)) {
      event.preventDefault();
      hurry();
    } else {
      pads.get(key)?.press();
      SHORTCUTS[key]?.();
    }
  });
  document.addEventListener('keyup', ({ key }) =>
    pads.get(key.toLowerCase())?.release(),
  );
  window.addEventListener('blur', () => {
    for (const pad of pads.values()) {
      pad.release();
    }
  });
};
