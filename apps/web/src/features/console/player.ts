// Starting, stopping and moving around in what plays
import { NEW_YEAR, partsOf } from '../../shared/music/journey';
import { askClockStart, stopClock } from './midi-output';
import { giveUpCountdown, watchMidnight } from './midnight';
import { forgetReports } from './reports';
import { type Sound, withSound } from './sound';
import { type Choice, current, library, view } from './state';

const LOOKAHEAD = 0.18;
const START_DELAY = 0.08;
const JUMP = 4;

// Where to start, chosen while stopped
let pendingBar = 0;
let starts = 0;
// In the countdown, stopping takes a second word, "Sofort". This is when it was
// asked for.
let asked = 0;
const ASK_MS = 6000;

export const isStopAsked = () => asked > 0;

export const expireStop = (sound: Sound | null, now: number) => {
  if (asked && (!sound?.engine.st.phase || now - asked > ASK_MS)) {
    asked = 0;
  }
};

const start = async ({ ctx, engine }: Sound, { recorded, i }: Choice) => {
  starts += 1;
  const mine = starts;
  if (!recorded) {
    engine.st.track = i;
    view.deck = null;
  }
  engine.st.section = 'intro';
  engine.st.journey = 0;
  if (recorded) {
    engine.st.resume = i;
    await engine.load(i);
    if (mine !== starts) {
      // Something else was chosen while it loaded.
      return;
    }
    engine.startDeck(i, ctx.currentTime + START_DELAY, pendingBar);
  } else {
    engine.start(ctx.currentTime + START_DELAY);
    if (pendingBar) {
      engine.seek(pendingBar);
    }
  }
  pendingBar = 0;
  view.playing = true;
  askClockStart();
  // Only keeps the screen on, so it may fail.
  navigator.wakeLock?.request('screen').catch(() => undefined);
};

export const showEnd = () => {
  view.playing = false;
  view.count = null;
  forgetReports();
  stopClock();
};

// Runs every 25 ms.
export const pump = (sound: Sound) => {
  const { ctx, engine } = sound;
  watchMidnight(sound, () => {
    pendingBar = 0;
    start(sound, { recorded: false, i: NEW_YEAR }).catch(reportError);
  });
  if (engine.st.playing) {
    engine.tick(ctx.currentTime + LOOKAHEAD);
  }
};

// Starts a track, now or at the next bar.
export const choose = (choice: Choice) =>
  withSound(async (sound) => {
    const { engine } = sound;
    const { recorded, i } = choice;
    if (engine.st.playing) {
      if (recorded) {
        await engine.chooseRecording(i);
      } else {
        engine.chooseTrack(i);
      }
      return;
    }
    pendingBar = 0;
    if (recorded) {
      view.deck = i;
    } else {
      Object.assign(view, { deck: null, track: i });
    }
    await start(sound, choice);
  });

// Sets where the track starts while it is stopped.
export const startAt = (bar: number) => {
  view.at = bar;
  pendingBar = bar;
};

export const jump = (bars: number) =>
  withSound(({ engine }) => {
    if (engine.st.playing) {
      engine.seek(bars);
      return;
    }
    const { total } = partsOf(current());
    startAt(Math.max(0, Math.min(total - 1, view.at + bars)));
  });
export const jumpBack = () => jump(-JUMP);
export const jumpOn = () => jump(JUMP);

export const toggleSong = () =>
  withSound(({ engine: { st } }) => {
    st.auto = !st.auto;
  });
export const toggleChain = () =>
  withSound(({ engine: { st } }) => {
    st.chain = !st.chain;
  });

export const takeBack = () =>
  withSound(({ engine }) => {
    asked = 0;
    engine.cancel();
  });

export const hurry = () =>
  withSound(({ engine }) => {
    if (!asked) {
      engine.hurry();
      return;
    }
    asked = 0;
    engine.stop();
    showEnd();
    giveUpCountdown();
  });

// Stopping lets the track end by itself.
export const toggle = () =>
  withSound(async (sound) => {
    const { engine } = sound;
    if (engine.st.playing) {
      if (engine.st.phase) {
        asked = asked ? 0 : performance.now();
      } else {
        engine.finish();
      }
      return;
    }
    pendingBar = Math.floor(view.at);
    await start(
      sound,
      view.deck === null
        ? { recorded: false, i: view.track }
        : { recorded: true, i: view.deck },
    );
  });

export const attachRecordings = ({ engine }: Sound) => {
  if (library.recordings.length > 0) {
    engine.attach(library.recordings);
    // Loaded again, with its error, when it is started
    engine.load(engine.st.resume).catch(() => undefined);
  }
};
