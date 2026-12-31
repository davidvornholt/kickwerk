// The page David plays on
import { fetchPeaks, fetchRecordings } from '../../shared/library';
import type { Playable } from '../../shared/music/journey';
import { TRACKS } from '../../shared/music/tracks';
import { wireBigScreen } from './big-screen';
import { element, inputOf } from './dom';
import { applyFaders, buildFaders } from './faders';
import { startFrames } from './frame';
import { buildKeys, labelKeys } from './key-strip';
import { connectMidi } from './midi-input';
import { armFirst } from './midnight';
import { wireOverview } from './overview-pointer';
import { buildPads } from './pads';
import { pressKey, releaseKey } from './piano';
import { buildSteps } from './plan';
import {
  attachRecordings,
  hurry,
  jumpBack,
  jumpOn,
  pump,
  takeBack,
  toggle,
  toggleChain,
  toggleSong,
} from './player';
import { wireSettings } from './settings';
import { wireShortcuts } from './shortcuts';
import { whenBooted, withSound } from './sound';
import { library, view } from './state';
import { buildList, chooseNext } from './track-list';

const MOUSE_TOUCH = 0.75;

const BUTTONS: Readonly<Record<string, () => void>> = {
  play: toggle,
  back: jumpBack,
  fwd: jumpOn,
  auto: toggleSong,
  chain: toggleChain,
  skip: chooseNext,
  now: hurry,
  cancel: takeBack,
};

// A worker keeps time even while the window is hidden.
const startTimer = (tick: () => void) => {
  const source = new Blob(['setInterval(() => postMessage(0), 25);'], {
    type: 'text/javascript',
  });
  const timer = new Worker(URL.createObjectURL(source));
  timer.addEventListener('message', tick);
};

const loadPeaks = async (track: Playable) => {
  const peaks = await fetchPeaks(track);
  if (peaks) {
    library.peaks.set(track, peaks);
  }
};

// On New Year's Eve the countdown is on from the first click or key.
const armOnNewYearsEve = () => {
  const today = new Date();
  if (today.getMonth() !== 11 || today.getDate() !== 31) {
    return;
  }
  inputOf('arm').checked = true;
  for (const kind of ['pointerdown', 'keydown']) {
    addEventListener(kind, () => withSound(() => undefined), { once: true });
  }
};

export const startConsole = async () => {
  // Before any control works, because the first click hands them to the engine.
  library.recordings = await fetchRecordings();
  if (library.recordings.length > 0) {
    view.deck = 0;
  }
  buildFaders();
  buildSteps();
  wireShortcuts(buildPads());
  wireSettings();
  wireOverview();
  wireBigScreen();
  for (const [id, press] of Object.entries(BUTTONS)) {
    element(id).addEventListener('click', press);
  }
  whenBooted(attachRecordings);
  whenBooted(applyFaders);
  whenBooted(armFirst);
  whenBooted((sound) => startTimer(() => pump(sound)));

  buildList();
  buildKeys({
    press: (midi) => pressKey(midi, MOUSE_TOUCH),
    release: releaseKey,
  });
  labelKeys();
  startFrames();
  armOnNewYearsEve();
  await Promise.all([
    connectMidi(),
    ...[...library.recordings, ...TRACKS].map(loadPeaks),
  ]);
};
