import { barCount, barLength, findPart, partAt } from '../music/journey';
import type { Recording } from '../music/types';
import type { Core, Deck, Mix } from './core';
import { enterDeck } from './decks';
import { ENDING_BARS, lastHit, THINS_AT, thin } from './ending';
import { fall, riser } from './noises';
import { fadeOut, isReady, playBar, preload } from './recordings';
import { MIX_BARS, SWAP, startMix } from './transition';
import { play } from './voices';

const LOOP = 8;
const PHRASE = 4;

// The bar line of a recording: `bar` is the one that comes next by itself.
type Line = {
  readonly deck: Deck;
  readonly track: Recording;
  readonly count: number;
  readonly bar: number;
  readonly t: number;
};

// Whether a phrase of four bars begins there
const startsPhrase = (track: Recording, bar: number) =>
  (bar - partAt(track, bar).from) % PHRASE === 0;

const jump = ({ recordings, st }: Core, { deck, t }: Line, bar: number) => {
  playBar(recordings, deck.i, bar, { at: t });
  deck.loop = bar;
  if (st.mix && st.mix.n >= SWAP) {
    fadeOut(recordings, 'drums', t, { fade: 0.005 });
  }
  return bar;
};

// Steps back by phrases until `bars` more fit in.
const stepBack = (core: Core, line: Line, bars: number) => {
  const missing = Math.ceil((line.bar + bars - line.count) / PHRASE);
  return jump(core, line, Math.max(0, line.bar - PHRASE * missing));
};

const barInMix = (core: Core, line: Line, mix: Mix) => {
  const { bar, count } = line;
  // The track must not run out during its last bars, so it steps back before
  // they begin.
  if (!mix.n && bar + mix.over > count) {
    return stepBack(core, line, mix.over);
  }
  return bar >= count ? jump(core, line, Math.max(0, count - MIX_BARS)) : bar;
};

// Nothing is returned once the ending is over.
const barInEnding = (core: Core, line: Line, ended: number) => {
  const { mixer, recordings } = core;
  const { count, t, track } = line;
  let { bar } = line;
  const ending = ended + 1;
  core.ending = ending;
  if (ending === 0 && bar + ENDING_BARS > count) {
    bar = stepBack(core, line, ENDING_BARS);
  }
  if (ending >= ENDING_BARS) {
    lastHit(core, t);
    return null;
  }
  const length = barLength(track, bar);
  if (ending === 2) {
    fadeOut(recordings, 'melody', t, {
      fade: length * 5.9,
      echo: mixer.delayIn,
    });
  }
  if (ending === THINS_AT) {
    thin(core, t, length);
  }
  return bar;
};

// The chosen part, unless another track has taken over since: then only its
// kind counts.
export const wantedPart = ({ st }: Core) =>
  st.queueFrom === (st.deck?.i ?? null) ? st.queuePart : null;

const barAtChoice = (core: Core, line: Line) => {
  const { mixer, st } = core;
  const { deck, t, track } = line;
  const to = st.queueSection;
  if (!to) {
    return line.bar;
  }
  const bar = wantedPart(core) ?? findPart(track, to, deck.bar) ?? line.bar;
  st.queueSection = null;
  st.now = false;
  deck.led = false;
  jump(core, line, bar);
  if (to === 'break') {
    play(core, 'impact', t, { vol: 0.25, to: mixer.fx, rev: 0.4 });
    fall(core, t, 2.5);
  } else {
    const vol = to === 'drop' ? 0.26 : 0.16;
    play(core, 'crash', t, { vol, to: mixer.fx, rev: 0.2 });
  }
  return bar;
};

// Nothing is returned when the next recording has taken over.
const barAfterEnd = (core: Core, line: Line) => {
  const { recordings, st } = core;
  const { bar, deck, t, track } = line;
  const next = deck.i + 1;
  const runsOn = st.auto && st.chain && recordings.tracks[next]?.follows;
  if (runsOn && isReady(recordings, next)) {
    enterDeck(core, next, t);
    return null;
  }
  const again =
    st.auto && !st.chain ? track.entry : Math.max(0, bar - MIX_BARS);
  return jump(core, line, again);
};

// Eight bars repeat, but a build-up always runs on into its drop.
const barInLoop = (core: Core, line: Line) => {
  const { bar, deck, track } = line;
  const { part } = partAt(track, bar);
  const leaves = partAt(track, deck.bar).part === 'build' && part !== 'build';
  if (leaves || deck.loop === null) {
    deck.loop = bar;
  }
  return part !== 'build' && bar - deck.loop >= LOOP
    ? jump(core, line, deck.loop)
    : bar;
};

const nextBar = (core: Core, line: Line): number | null => {
  const { ending, st } = core;
  const { bar, count, deck, track } = line;
  if (st.mix) {
    return barInMix(core, line, st.mix);
  }
  const phrase = startsPhrase(track, bar);
  if (ending !== null && (ending >= 0 || phrase || bar >= count)) {
    return barInEnding(core, line, ending);
  }
  if (st.queueSection && (st.now || deck.led || phrase)) {
    return barAtChoice(core, line);
  }
  if (bar >= count) {
    return barAfterEnd(core, line);
  }
  if (st.auto) {
    deck.loop = null;
    return bar;
  }
  return barInLoop(core, line);
};

// The bar before a jump leads up to it.
const leadUp = (core: Core, { deck, t, track }: Line) => {
  const { recordings, st } = core;
  if (st.mix || !st.queueSection || !startsPhrase(track, deck.bar + 1)) {
    return;
  }
  deck.led = true;
  const length = barLength(track, deck.bar);
  if (st.queueSection !== 'break') {
    riser(core, t, length, 0.12);
  }
  if (st.queueSection === 'drop') {
    for (const channel of ['drums', 'bass'] as const) {
      fadeOut(recordings, channel, t + length * 0.875, { fade: 0.02 });
    }
  }
};

// Near its end a track hands over to the next, unless the recording runs
// straight on.
const handOver = (core: Core, { count, deck, t }: Line) => {
  const { ending, recordings, st } = core;
  const free = !(st.mix || st.queueSection) && ending === null;
  const due = deck.bar === Math.max(0, count - MIX_BARS);
  if (!(st.auto && st.chain && free && due)) {
    return;
  }
  const next = deck.i + 1;
  if (next >= recordings.tracks.length) {
    startMix(core, { track: 0 }, t);
  } else if (!recordings.tracks[next].follows) {
    if (isReady(recordings, next)) {
      startMix(core, { deck: next }, t);
    } else {
      preload(recordings, next);
    }
  }
};

export const deckBar = (core: Core, deck: Deck, t: number) => {
  const { recordings, st } = core;
  const track = recordings.tracks[deck.i];
  if (st.queueSection && findPart(track, st.queueSection, deck.bar) === null) {
    st.queueSection = null;
    st.now = false;
  }
  // Taken back after the stems had begun to leave
  const dropped = deck.led && !st.queueSection;
  const line = { deck, track, count: barCount(track), bar: deck.bar + 1, t };
  const bar = nextBar(core, line);
  if (bar === null) {
    return;
  }
  if (dropped && !st.mix?.n) {
    deck.led = false;
    if (bar === line.bar) {
      playBar(recordings, deck.i, bar, { at: t });
    }
  }
  deck.bar = bar;
  st.step = 0;
  leadUp(core, line);
  handOver(core, line);
};
