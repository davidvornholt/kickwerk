import { beforeEach, expect, it } from 'bun:test';
import type { StepReport } from '../../shared/engine/core';
import {
  askClockStart,
  connectOutput,
  sendClock,
  stopClock,
} from './midi-output';

const START = 0xfa;
const STOP = 0xfc;
const LOCAL_OFF = [0xb0, 122, 0];
const LOCAL_ON = [0xb0, 122, 127];
const BPM = 120;
const SIXTEENTH = 0.125;

type Sent = { readonly bytes: ReadonlyArray<number>; readonly due: number };

class Input {
  readonly checked = true;
  readonly value = '0';
}
const page = new Input();

const device = () => {
  const sent: Array<Sent> = [];
  const send = (bytes: ReadonlyArray<number>, due = performance.now()) => {
    sent.push({ bytes, due });
  };
  return { sent, port: { send } as unknown as MIDIOutput };
};

// Its clock is the one of performance.now().
const ctx = {
  getOutputTimestamp: () => {
    const now = performance.now();
    return { contextTime: now / 1000, performanceTime: now };
  },
} as AudioContext;

const step = (sixteenth: number) => ({ sixteenth, bpm: BPM }) as StepReport;

// What starts and stops the Groove Creator, in the order in which it is due
const received = (sent: ReadonlyArray<Sent>) =>
  sent
    .toSorted((a, b) => a.due - b.due)
    .map(({ bytes: [status] }) => status)
    .filter((status) => status === START || status === STOP);

beforeEach(() => {
  Reflect.set(globalThis, 'HTMLInputElement', Input);
  Reflect.set(globalThis, 'document', { querySelector: () => page });
  connectOutput(null, false);
});

it('starts again only after the last stop', () => {
  const { sent, port } = device();
  connectOutput(port, false);
  const now = performance.now() / 1000;
  askClockStart();
  sendClock(ctx, now + 0.1, step(0));
  stopClock();
  askClockStart();
  // Still before the stop that was sent ahead
  sendClock(ctx, now + 0.11, step(0));
  expect(received(sent).at(-1)).toBe(STOP);
  sendClock(ctx, now + 0.11 + 16 * SIXTEENTH, step(0));
  expect(received(sent).at(-1)).toBe(START);
});

it('gives a device its own sound back when another takes its place', () => {
  const first = device();
  const second = device();
  connectOutput(first.port, true);
  sendClock(ctx, performance.now() / 1000 + 0.1, step(0));
  connectOutput(second.port, true);
  expect(first.sent.map(({ bytes }) => bytes)).toContainEqual(LOCAL_ON);
  expect(received(first.sent).at(-1)).toBe(STOP);
  expect(second.sent.map(({ bytes }) => bytes)).toEqual([LOCAL_OFF]);
});
