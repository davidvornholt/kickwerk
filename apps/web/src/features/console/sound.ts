// The sound starts with the first click or key, because the browser asks for
// one.
import { createEngine, type Engine } from '../../shared/engine/engine';
import { sendClock } from './midi-output';
import { report } from './reports';
import { view } from './state';

const SAMPLE_RATE = 48_000;

export type Sound = {
  readonly ctx: AudioContext;
  readonly engine: Engine;
  // The pitch wheel, in cents
  readonly bend: ConstantSourceNode;
};

declare global {
  // For looking into a running session from the browser's console
  // biome-ignore lint/nursery/useVarsOnTop: only var declares a global.
  var kickwerk: (Sound & { view: typeof view; bootMs: number }) | undefined;
}

let sound: Sound | null = null;
let booting: Promise<Sound> | null = null;
const preparations: Array<(sound: Sound) => void> = [];

// Nothing until the first click
export const soundNow = () => sound;

export const whenBooted = (prepare: (sound: Sound) => void) => {
  preparations.push(prepare);
};

const goOn = (ctx: AudioContext) => {
  // Refused while there is no sound device; the next change tries again.
  ctx.resume().catch(() => undefined);
};

const firstBoot = async () => {
  const began = performance.now();
  const ctx = new AudioContext({
    latencyHint: 'interactive',
    sampleRate: SAMPLE_RATE,
  });
  // When the sound device goes away for a moment, go on as soon as there is
  // one again.
  ctx.addEventListener('statechange', () => {
    if (ctx.state !== 'running') {
      goOn(ctx);
    }
  });
  const engine = createEngine(ctx, {
    onStep: (t, step) => {
      report({ t, kind: 'step', step });
      sendClock(ctx, t, step);
    },
    onHit: (t, kind, value) => report({ t, kind, value }),
  });
  const bend = ctx.createConstantSource();
  bend.offset.value = 0;
  bend.start();
  const made = { ctx, engine, bend };
  sound = made;
  for (const prepare of preparations) {
    prepare(made);
  }
  globalThis.kickwerk = { ...made, view, bootMs: performance.now() - began };
  await ctx.resume();
  return made;
};

const boot = () => {
  if (sound && sound.ctx.state !== 'running') {
    goOn(sound.ctx);
  }
  booting ??= firstBoot();
  return booting;
};

export const withSound = (then: (sound: Sound) => Promise<void> | void) => {
  boot().then(then).catch(reportError);
};
