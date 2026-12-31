// Recordings that exist only as numbers, so that the tests run without the
// private ones
import type { Part, Recording } from '../../shared/music/types';

const BAR_SECONDS = 1.6;
const PARTS: ReadonlyArray<readonly [part: Part, bar: number]> = [
  ['intro', 0],
  ['groove', 8],
  ['break', 16],
  ['build', 24],
  ['drop', 32],
];

const makeUp = (i: number): Recording => {
  const barsOf = (count: number) =>
    Array.from(
      { length: count + 1 },
      (_, bar) => 0.05 + bar * (BAR_SECONDS + i * 0.03),
    );
  // They differ in tempo, in length and in whether they have an intro.
  const parts = PARTS.map(
    ([part, bar]) => [part, bar > 8 ? bar + i * 4 : bar] as const,
  );
  return {
    file: `t${i}`,
    name: `T${i}`,
    artist: '',
    color: '',
    key: '',
    root: 60 + i,
    scale: [0, 2, 3, 5, 7, 8, 10],
    bars: barsOf(52 + i * 4),
    parts: i % 2 ? parts.slice(1) : parts,
    entry: i % 2 ? 8 : 0,
    lead: { bars: barsOf(9), apart: i > 2 },
    follows: i === 2,
  };
};

export const MADE_UP = [0, 1, 2, 3, 4].map(makeUp);

// Any file has a second of silence in it.
export const createSilentContext = () => {
  const ctx = new OfflineAudioContext(2, 48_000, 48_000);
  const silence = ctx.createBuffer(2, 48_000, 48_000);
  ctx.decodeAudioData = () => Promise.resolve(silence);
  globalThis.fetch = Object.assign(
    () => Promise.resolve(new Response('')),
    globalThis.fetch,
  );
  return ctx;
};

// Lets loading go on, which a timer would do too slowly
const { port1, port2 } = new MessageChannel();
export const pause = () =>
  new Promise((resolve) => {
    port1.onmessage = resolve;
    port2.postMessage(null);
  });
