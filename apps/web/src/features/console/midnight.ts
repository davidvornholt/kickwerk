// The countdown, by the clock of the computer
import { inputOf } from './dom';
import { forgetCounts } from './reports';
import { type Sound, soundNow } from './sound';
import { view } from './state';
import { toContext } from './timing';

// The countdown track needs this many seconds before the drop.
const LEAD_IN = 92;

export const midnight: {
  // Wall-clock time of the drop, in ms
  target: number | null;
  // A test run hands back to the real countdown.
  isRehearsal: boolean;
} = { target: null, isRehearsal: false };

export const nextMidnight = () => {
  const now = new Date();
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + 1,
  ).getTime();
};

export const arm = (time: number | null) => {
  midnight.target = time;
  const engine = soundNow()?.engine;
  if (!engine || (time !== null && !engine.st.phase)) {
    return;
  }
  // Also before another countdown replaces a running one
  engine.disarm();
  view.count = null;
  forgetCounts();
};

export const armAsChosen = () => {
  midnight.isRehearsal = false;
  arm(inputOf('arm').checked ? nextMidnight() : null);
};

export const rehearse = () => {
  midnight.isRehearsal = true;
  arm(Date.now() + 50_000);
};

// After the countdown was broken off, it would start the music again at once.
export const giveUpCountdown = () => {
  if (!midnight.isRehearsal) {
    inputOf('arm').checked = false;
  }
  armAsChosen();
};

export const armFirst = () => {
  if (inputOf('arm').checked && midnight.target === null) {
    arm(nextMidnight());
  }
};

// Runs with the engine's timer. `begin` starts the countdown track.
export const watchMidnight = ({ ctx, engine }: Sound, begin: () => void) => {
  const { target } = midnight;
  if (target === null) {
    return;
  }
  if (Date.now() > target + 1000) {
    // The sound stood still over midnight: the drop comes now, or not at all.
    if (engine.st.phase) {
      engine.armMidnight(ctx.currentTime);
    } else {
      engine.disarm();
    }
    const box = inputOf('arm');
    if (!midnight.isRehearsal) {
      box.checked = false;
    }
    midnight.target = box.checked ? nextMidnight() : null;
    midnight.isRehearsal = false;
    return;
  }
  const when = toContext(ctx, performance.now() + (target - Date.now()));
  const left = when - ctx.currentTime;
  // Once the drop is scheduled, its time must not be armed a second time.
  if (engine.st.phase || left > 1) {
    engine.armMidnight(when);
  }
  if (!engine.st.playing && left < LEAD_IN && left > 1) {
    begin();
  }
};
