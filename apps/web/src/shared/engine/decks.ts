// Starts and ends a recording that plays instead of the synths.
import type { Core } from './core';
import { settle } from './nodes';
import { calm } from './noises';
import { keep, playBar, preload, release } from './recordings';

// The recording after this one
export const after = ({ recordings }: Core, i: number) =>
  (i + 1) % recordings.tracks.length;

// Only the recordings that play, come next or are chosen stay in memory.
export const prune = (core: Core) => {
  const { recordings, st } = core;
  const wanted = [st.deck?.i, st.mix?.deck, st.queueDeck, st.resume];
  if (st.deck) {
    wanted.push(after(core, st.deck.i));
  }
  keep(
    recordings,
    new Set(wanted.filter((i) => i !== undefined && i !== null)),
  );
};

export const stock = (core: Core, i: number) => {
  prune(core);
  preload(core.recordings, after(core, i));
};

export const enterDeck = (core: Core, i: number, t: number, bar = 0) => {
  const { mixer, recordings, st } = core;
  calm(core, t);
  playBar(recordings, i, bar, { at: t });
  st.deck = { i, bar, loop: bar, led: false };
  st.section = 'deck';
  st.resume = i;
  if (st.queueDeck === i) {
    st.queueDeck = null;
  }
  st.step = 0;
  settle(mixer.sweep.frequency, 10, t);
  mixer.rumble.gain.setTargetAtTime(0, t, 0.03);
  stock(core, i);
};

export const leaveDeck = ({ recordings, st }: Core, t: number, fade = 0.02) => {
  release(recordings, t, fade);
  st.deck = null;
};
