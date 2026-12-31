// The ending: at a phrase the last eight bars begin, they thin out, and a
// struck chord rings on alone.
import type { Core } from './core';
import { leaveDeck } from './decks';
import { letGo } from './effects';
import { settle } from './nodes';
import { calm, riser } from './noises';
import { currentTonality, thirdOf } from './tonality';
import { play, tone } from './voices';

export const ENDING_BARS = 8;
// The bar at which it begins to thin out
export const THINS_AT = 4;

export const thin = (core: Core, t: number, bar: number) => {
  const { frequency } = core.mixer.sweep;
  frequency.setValueAtTime(20, t);
  frequency.exponentialRampToValueAtTime(260, t + 4 * bar);
  riser(core, t + 2 * bar, 2 * bar, 0.12);
};

export const lastHit = (core: Core, t: number) => {
  const { listeners, mixer, st } = core;
  const { root, scale } = currentTonality(core);
  if (st.deck) {
    leaveDeck(core, t);
  }
  core.ending = null;
  st.queueSection = null;
  st.playing = false;
  st.section = 'groove';
  letGo(core, t);
  calm(core, t);
  settle(mixer.sweep.frequency, 10, t);
  mixer.rumble.gain.setTargetAtTime(0, t, 0.03);
  play(core, 'impact', t, { vol: 0.5, to: mixer.pads, rev: 0.5 });
  play(core, 'crash', t, { vol: 0.3, to: mixer.pads, rev: 0.5 });
  for (const [i, n] of [0, 7, 12, 12 + thirdOf(scale), 19].entries()) {
    tone(core, {
      sound: 'air',
      midi: 36 + (root % 12) + n,
      t,
      to: mixer.pads,
      dur: 2.6,
      vel: 0.8 - i * 0.08,
      open: 0.5,
    });
  }
  listeners.onHit(t, 'end', st.run);
};

export const dropEnding = (core: Core, t: number) => {
  const { ending, mixer, st } = core;
  if (ending === null) {
    return;
  }
  if (ending > 0 || (ending === 0 && !st.deck)) {
    const { frequency } = mixer.sweep;
    frequency.cancelScheduledValues(t);
    frequency.setTargetAtTime(10, t, 0.02);
  }
  if (ending > 0 && st.deck) {
    st.deck.led = true; // its stems come back at the next bar
  }
  core.ending = null;
};
