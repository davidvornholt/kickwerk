import { COUNT_SECONDS } from './arrangement';
import type { Core } from './core';
import { kickAt, type Moment } from './drums';
import { clamp, play } from './voices';

// Sixteenths in a second at the countdown's tempo
const PER_SECOND = 8;
export const COUNT_STEPS = COUNT_SECONDS * PER_SECOND;

const strokeEvery = (bar: number) => {
  if (bar < 12) {
    return 4;
  }
  return bar < 14 ? 2 : 1;
};

export const countdown = (core: Core, { bar, s, t }: Moment) => {
  const { fx, layers } = core.mixer;
  const place = bar * 16 + s;
  const left = (COUNT_STEPS - place) / PER_SECOND;
  if (left > 10) {
    if (s % 4 === 0) {
      kickAt(core, t, { vol: 0.35 + bar * 0.03 });
    }
    if (s % 8 === 0) {
      play(core, 'rim', t, { vol: 0.2, to: fx, rev: 0.4 });
    }
  } else if (Number.isInteger(left)) {
    // The drum carries across the room, the short strike marks its exact onset.
    play(core, 'doum', t, { vol: 0.66, to: fx, rate: 0.84, rev: 0.17 });
    play(core, 'tick', t, { vol: 0.4, to: fx, rev: 0.18 });
    core.listeners.onHit(t, 'count', left);
  }
  const rolls = bar >= 8 && left > 1 && !Number.isInteger(left);
  if (rolls && s % strokeEvery(bar) === 0) {
    play(core, 'ghost', t, {
      vol: 0.06 + 0.016 * (bar - 8),
      to: layers.perc,
      rate: 0.9 + (bar - 8) * 0.08,
      rev: 0.15,
    });
  }
};

// Start at the burst so the launch whistles don't cover the chord.
const BURST = 0.75;

export const midnightHit = (core: Core, t: number) => {
  const to = core.mixer.fx;
  for (const [i, name] of (['fire1', 'fire2', 'fire3'] as const).entries()) {
    play(core, name, t + 0.4 + i * 0.82, {
      vol: 0.2,
      to,
      offset: BURST,
      pan: i % 2 ? 0.7 : -0.6,
      rev: 0.4,
    });
  }
  play(core, 'bell', t, { vol: 0.27, to, rev: 0.4 });
  core.listeners.onHit(t, 'midnight');
};

// Moves to the sixteenth of the countdown that comes at or after the next one
// to be scheduled.
export const joinCount = ({ st }: Core, midnight: number) => {
  const from = midnight - COUNT_SECONDS;
  st.step = clamp(
    Math.ceil((st.next - from) * PER_SECOND - 1e-6),
    0,
    COUNT_STEPS,
  );
  st.next = from + st.step / PER_SECOND;
};
