// Runs actions at given times of an offline rendering, and keeps the live
// lookahead, so that a pad sees the same transport state as on stage.
const LOOKAHEAD = 0.18;
const TICK = 0.1;
const BLOCK = 128;

export const createSchedule = (ctx: OfflineAudioContext) => {
  const seconds = ctx.length / ctx.sampleRate;
  // One suspension per audio block, even if several pads are pressed together
  const blocks = new Map<number, Array<() => void>>();
  const actionsAt = (time: number) => {
    const block = Math.floor((time * ctx.sampleRate) / BLOCK);
    const actions = blocks.get(block) ?? [];
    blocks.set(block, actions);
    return actions;
  };
  return {
    at: (time: number, action: () => void) => {
      if (time < seconds) {
        actionsAt(time).push(action);
      }
    },
    // Has to be called before the rendering starts. Resolves once every action
    // has run.
    run: (tick: (until: number) => void) => {
      for (let i = 0; i * TICK < seconds; i += 1) {
        actionsAt(i * TICK);
      }
      return Promise.all(
        [...blocks].map(async ([block, actions]) => {
          await ctx.suspend((block * BLOCK) / ctx.sampleRate);
          try {
            tick(ctx.currentTime + LOOKAHEAD);
            for (const action of actions) {
              action();
            }
          } finally {
            await ctx.resume();
          }
        }),
      );
    },
  };
};

export type Schedule = ReturnType<typeof createSchedule>;
