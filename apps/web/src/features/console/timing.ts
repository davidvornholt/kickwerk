// Converts between the audio clock and performance.now(), including the
// output's delay.
export const heardBy = (ctx: AudioContext) => {
  const { contextTime = 0, performanceTime = 0 } = ctx.getOutputTimestamp();
  return performanceTime > 0
    ? { contextTime, performanceTime }
    : { contextTime: ctx.currentTime, performanceTime: performance.now() };
};

export const toPerformance = (ctx: AudioContext, t: number) => {
  const { contextTime, performanceTime } = heardBy(ctx);
  return performanceTime + (t - contextTime) * 1000;
};

export const toContext = (ctx: AudioContext, moment: number) => {
  const { contextTime, performanceTime } = heardBy(ctx);
  return contextTime + (moment - performanceTime) / 1000;
};
