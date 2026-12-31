import { TRACKS } from '../music/tracks';
import type { Core } from './core';

// The key of a recording or, without one, of a synth track
export const currentTonality = (
  { recordings, st }: Core,
  { deck, track }: { readonly deck: number | null; readonly track: number } = {
    deck: st.deck?.i ?? null,
    track: st.track,
  },
) => (deck === null ? TRACKS[track] : recordings.tracks[deck]);

// Notes of the scale that a struck chord needs
export const thirdOf = (scale: ReadonlyArray<number>) =>
  scale.includes(3) ? 3 : 4;
