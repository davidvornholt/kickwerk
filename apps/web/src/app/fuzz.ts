import { pressAtRandom } from '../features/fuzz/random-hands';
import { playScenes } from '../features/fuzz/scenes';

export type EngineTests = {
  readonly playScenes: typeof playScenes;
  readonly pressAtRandom: typeof pressAtRandom;
};

declare global {
  var engineTests: EngineTests | undefined;
}

globalThis.engineTests = { playScenes, pressAtRandom };
