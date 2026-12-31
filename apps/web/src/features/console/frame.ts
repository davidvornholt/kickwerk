// Draws the page for each picture of the screen.
import type { StepReport } from '../../shared/engine/core';
import type { Engine } from '../../shared/engine/engine';
import {
  BAR,
  CHANNELS,
  isPart,
  isRecording,
  PARTS,
  type Playable,
  partsOf,
} from '../../shared/music/journey';
import { TRACKS } from '../../shared/music/tracks';
import { isBigScreen } from './big-screen';
import { canvasOf, element, inputOf, put } from './dom';
import { drawMeter, openChannels, showCuts } from './faders';
import { loudnessIn, signed, two } from './format';
import { labelKeys } from './key-strip';
import { buildLaneNames, showLaneLevels } from './lane-names';
import { midnight, nextMidnight } from './midnight';
import { drawOverview } from './overview';
import { hoverPlace } from './overview-pointer';
import { showWaiting } from './pads';
import { buildParts, showParts } from './parts';
import { showPlan } from './plan';
import { expireStop, isStopAsked, showEnd } from './player';
import { nextHeard, type Report } from './reports';
import { type Sound, soundNow } from './sound';
import { drawSpectrum } from './spectrum';
import { drawStage } from './stage';
import { artistOf, current, library, position, view } from './state';
import { heardBy } from './timing';
import { scrollToShown, showList } from './track-list';
import { drawWave, type Levels, remember } from './wave';

const COUNTDOWN_BARS = 16;
// The numbers change slowly enough to be read.
const TELL_MS = 200;

let shownTrack: Playable | null = null;
let told = 0;
// The peak level, falling slowly
let peak = 0;

// The place in the track. The countdown runs towards the last drop.
const placeOf = ({ at, bar, deck, journey, section, track }: StepReport) => {
  if (deck !== null || section === 'mix') {
    return at;
  }
  const { parts } = partsOf(TRACKS[track]);
  const part = parts.at(journey);
  if (part && part.id === section) {
    return part.from + Math.min(bar, part.to - part.from - 1);
  }
  const drop = parts.findLast(({ id }) => id === 'drop')?.from ?? 0;
  return (
    drop - (section === 'countdown' ? COUNTDOWN_BARS - bar : COUNTDOWN_BARS)
  );
};

const showStep = (t: number, step: StepReport) => {
  const { track, deck, section, bar, bars, sixteenth, bpm, barSeconds } = step;
  Object.assign(view, {
    track,
    deck,
    section,
    bar,
    bars,
    sixteenth,
    bpm,
    barSeconds,
    since: t,
    at: placeOf(step),
  });
};

const showReport = (one: Report, { st }: Engine, now: number) => {
  if (one.kind === 'step') {
    showStep(one.t, one.step);
  } else if (one.kind === 'kick') {
    view.kick = now;
  } else if (one.kind === 'count') {
    view.count = one.value ?? null;
  } else if (one.kind === 'midnight') {
    view.count = null;
    view.party = now;
  } else if (one.kind === 'end' && one.value === st.run) {
    showEnd();
    view.at = 0;
  }
};

const catchUp = ({ ctx, engine }: Sound, now: number) => {
  const { contextTime, performanceTime } = heardBy(ctx);
  view.now = contextTime + (now - performanceTime) / 1000;
  for (let one = nextHeard(view.now); one; one = nextHeard(view.now)) {
    showReport(one, engine, now);
  }
};

const sectionName = () => {
  const { playing, section } = view;
  if (!(playing && section)) {
    return 'Bereit';
  }
  if (isPart(section)) {
    return PARTS[section].name;
  }
  return { mix: 'Übergang', wait: 'Vorlauf', countdown: 'Countdown', deck: '' }[
    section
  ];
};

const tempoNow = (track: Playable) => {
  if (view.playing) {
    return view.bpm;
  }
  return isRecording(track) ? BAR / (track.bars[1] - track.bars[0]) : track.bpm;
};

const showClock = () => {
  const target = midnight.target ?? nextMidnight();
  const left = Math.max(0, Math.ceil((target - Date.now()) / 1000));
  const hours = Math.floor(left / 3600);
  put('clock', `${hours}:${two(Math.floor(left / 60) % 60)}:${two(left % 60)}`);
  const real = inputOf('arm').checked
    ? 'Bis Mitternacht'
    : 'Mitternacht, Countdown aus';
  put('clock-label', midnight.isRehearsal ? 'Probe' : real);
};

const showNumbers = (track: Playable, tempo: number) => {
  put('play', view.playing ? 'Stopp' : 'Start');
  put('now-track', track.name);
  put('now-artist', artistOf(track));
  put('now-section', sectionName());
  put('now-bar', view.playing ? `${view.bar + 1}/${view.bars}` : '');
  put('pos', String(Math.max(1, Math.floor(view.at) + 1)));
  put('of', `/${partsOf(track).total}`);
  put('bpm', signed(tempo));
  put('key', track.key);
  showClock();
};

const samples = new Float32Array(1024);
const loudnessOf = (analyser: AnalyserNode) => {
  analyser.getFloatTimeDomainData(samples);
  let top = 0;
  for (const x of samples) {
    top = Math.max(top, Math.abs(x));
  }
  return top;
};

const showMeters = ({ analyser, meters, lanes }: Engine): Levels => {
  for (const id of [...CHANNELS, 'live'] as const) {
    drawMeter(id, loudnessOf(meters[id]));
  }
  const top = loudnessOf(analyser);
  drawMeter('volume', top);
  peak = Math.max(top, peak * 0.985);
  return Object.fromEntries(
    Object.entries(lanes).map(([id, lane]) => [id, loudnessOf(lane)]),
  );
};

const showAudio = ({ ctx }: Sound) => {
  const delay = ctx.baseLatency + (ctx.outputLatency || 0);
  put(
    'audio',
    `${signed(ctx.sampleRate / 1000, 0)} kHz, Verzögerung ${Math.round(1000 * delay)} ms`,
  );
  // Only newer versions of Chromium count them.
  const { playbackStats } = ctx as AudioContext & {
    readonly playbackStats?: { readonly underrunEvents?: number };
  };
  const dropouts = playbackStats?.underrunEvents;
  put('dropouts', dropouts === undefined ? '' : `Aussetzer ${dropouts}`);
};

const drawScope = (sound: Sound | null, track: Playable, now: number) => {
  const levels = sound ? showMeters(sound.engine) : {};
  if (view.playing) {
    remember(now, levels);
  }
  const heard = {
    track,
    bar: position(),
    peaks: library.peaks.get(track) ?? null,
    open: openChannels(),
    muted: sound?.engine.mutedLayers() ?? {},
    levels,
  };
  drawWave(canvasOf('wave'), {
    ...heard,
    now,
    playing: view.playing,
    barMs: view.barSeconds * 1000,
  });
  drawOverview(canvasOf('overview'), { ...heard, hover: hoverPlace() });
  drawSpectrum(canvasOf('spectrum'), sound?.engine.analyser ?? null);
  if (now - told > TELL_MS) {
    told = now;
    put('peak', loudnessIn(view.playing ? peak : 0));
    showLaneLevels(heard);
    if (sound) {
      showAudio(sound);
    }
  }
};

const showSwitches = (engine: Engine | undefined) => {
  const isLeaving = isStopAsked() || (engine?.barsLeft() ?? null) !== null;
  element('play').classList.toggle('ask', isLeaving);
  element('auto').classList.toggle('lit', engine?.st.auto ?? true);
  element('chain').classList.toggle('lit', engine?.st.chain ?? false);
  showWaiting(engine);
  showCuts();
};

const drawPage = (now: number) => {
  const sound = soundNow();
  if (sound) {
    catchUp(sound, now);
  }
  const track = current();
  if (shownTrack !== track) {
    shownTrack = track;
    labelKeys();
    buildParts();
    buildLaneNames(track);
    scrollToShown();
  }
  expireStop(sound, now);
  const engine = sound?.engine;
  const tempo = tempoNow(track);
  showNumbers(track, tempo);
  showList(engine?.st, tempo);
  showParts(engine?.st);
  showPlan(engine);
  showSwitches(engine);
  if (isBigScreen()) {
    const { target } = midnight;
    drawStage(canvasOf('stage'), engine?.analyser ?? null, target);
  } else {
    drawScope(sound, track, now);
  }
};

export const startFrames = () => {
  const frame = () => {
    requestAnimationFrame(frame);
    drawPage(performance.now());
  };
  frame();
};
