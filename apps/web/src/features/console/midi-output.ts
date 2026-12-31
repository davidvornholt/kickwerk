// What goes to the Yamaha: its own sound on and off, and the clock for its
// Groove Creator.
import type { StepReport } from '../../shared/engine/core';
import { inputOf } from './dom';
import { toPerformance } from './timing';

const TICK = 0xf8;
const START = 0xfa;
const STOP = 0xfc;
const CONTROLLER = 0xb0;
const LOCAL_CONTROL = 122;
const TICKS_PER_BEAT = 24;
const TICKS_PER_SIXTEENTH = 6;
// A tick that is later than this comes from a blocked page.
const LATE_MS = 30;

let port: MIDIOutput | null = null;
let isRunning = false;
let isStartAsked = false;
// When the last message is due that was sent ahead
let lastDue = 0;
// When the last stop is due. A start has to come after it.
let stopDue = 0;

const send = (bytes: ReadonlyArray<number>, when?: number) => {
  try {
    port?.send(bytes, when);
  } catch {
    // The keyboard was unplugged; it is found again once it is back.
    port = null;
  }
};

export const setLocalSound = (isOn: boolean) =>
  send([CONTROLLER, LOCAL_CONTROL, isOn ? 127 : 0]);

export const askClockStart = () => {
  isStartAsked = inputOf('clockout').checked;
};

export const stopClock = () => {
  if (isRunning) {
    send([STOP]);
    // What was sent ahead can't be taken back and may hold a start.
    if (lastDue > performance.now()) {
      stopDue = lastDue + 1;
      send([STOP], stopDue);
    }
  }
  isRunning = false;
  isStartAsked = false;
};

export const connectOutput = (output: MIDIOutput | null, playing: boolean) => {
  const isFresh = output !== null && output !== port;
  if (output !== port) {
    // The device from before gets its own sound back.
    stopClock();
    if (inputOf('local').checked) {
      setLocalSound(true);
    }
    stopDue = 0;
  }
  port = output;
  if (isFresh && inputOf('local').checked) {
    setLocalSound(false);
  }
  if (isFresh && playing) {
    askClockStart();
  }
};

// Sends the ticks of a sixteenth.
export const sendClock = (ctx: AudioContext, t: number, step: StepReport) => {
  if (!(inputOf('clockout').checked && port)) {
    return;
  }
  const heard = toPerformance(ctx, t);
  if (heard < performance.now() - LATE_MS) {
    // Instead of a burst of late ticks, the keyboard starts again at the next
    // bar.
    stopClock();
    isStartAsked = true;
    return;
  }
  const at = heard - Number(inputOf('offset').value);
  const tick = 60_000 / step.bpm / TICKS_PER_BEAT;
  if (isStartAsked && step.sixteenth === 0 && at - 1 > stopDue) {
    isStartAsked = false;
    isRunning = true;
    send([START], at - 1);
  }
  for (let i = 0; i < TICKS_PER_SIXTEENTH; i += 1) {
    send([TICK], at + i * tick);
  }
  lastDue = at + (TICKS_PER_SIXTEENTH - 1) * tick;
};
