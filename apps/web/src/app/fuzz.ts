import { pressAtRandom } from '../features/fuzz/random-hands';
import { playScenes } from '../features/fuzz/scenes';

export type EngineTests = {
  readonly playScenes: typeof playScenes;
  readonly pressAtRandom: typeof pressAtRandom;
};

declare global {
  // biome-ignore lint/nursery/useVarsOnTop: only var declares a global.
  var engineTests: EngineTests | undefined;
}

globalThis.engineTests = { playScenes, pressAtRandom };
