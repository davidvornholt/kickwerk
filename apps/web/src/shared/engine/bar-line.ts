// Decides at each bar line what comes next.
import { isPart, JOURNEY } from '../music/journey';
import { TRACKS } from '../music/tracks';
import { enter, setCountTempo, setTrack } from './arrangement';
import type { Core, Destination, Mix } from './core';
import { deckBar, wantedPart } from './deck-bar';
import { after, enterDeck, leaveDeck, stock } from './decks';
import { ENDING_BARS, lastHit, THINS_AT, thin } from './ending';
import { fall, riser } from './noises';
import { isReady, playBar, preload } from './recordings';
import { endMix, MIX_BARS, mixBar, SWAP, startMix } from './transition';
import { play } from './voices';

const PHRASE = 4;

// The track after this one. The New Year track waits for midnight, and after
// the last one the set goes on.
const following = ({ recordings, st }: Core): Destination => {
  const next = st.track + 1;
  if (next < TRACKS.length - 1) {
    return { track: next };
  }
  st.pass += 1;
  return isReady(recordings, st.resume) ? { deck: st.resume } : { track: 0 };
};

// Takes the transition back: the old track returns in full. True when that
// has dealt with the bar.
const takeBack = (core: Core, t: number) => {
  const { mixer, recordings, st } = core;
  st.back = false;
  if (!st.mix || st.section === 'mix') {
    return false;
  }
  endMix(core, t);
  mixer.pre.gain.setTargetAtTime(0.8, t, 0.01);
  const rumble = st.deck ? 0 : TRACKS[st.track].rumble * 0.5;
  mixer.rumble.gain.setTargetAtTime(rumble, t, 0.02);
  const { deck } = st;
  if (!deck) {
    return false;
  }
  const next = deck.bar + 1;
  st.resume = deck.i;
  stock(core, deck.i);
  deckBar(core, deck, t);
  if (st.deck === deck && deck.bar === next) {
    playBar(recordings, deck.i, next, { at: t });
  }
  return true;
};

const loadChosen = ({ recordings, st }: Core) => {
  if (st.queueDeck !== null) {
    preload(recordings, st.queueDeck); // again, if it failed
  }
  if (st.chain && !st.deck && st.track >= TRACKS.length - 2) {
    preload(recordings, st.resume);
  }
};

const passMixBar = (core: Core, mix: Mix, t: number) => {
  const { st } = core;
  if (mixBar(core, mix, t)) {
    st.now &&= st.queueSection !== null;
  } else if (st.deck) {
    deckBar(core, st.deck, t);
  }
};

// Another choice replaces a transition only while the old track still plays in
// full.
const canMix = ({ st }: Core) => !st.now && (!st.mix || st.mix.n < SWAP);

const chosenTrack = ({ recordings, st }: Core): Destination | null => {
  if (st.queueDeck !== null && isReady(recordings, st.queueDeck)) {
    return { deck: st.queueDeck };
  }
  return st.queueTrack === null ? null : { track: st.queueTrack };
};

// Changes over to another track. True when that has dealt with the bar.
const changeTrack = (core: Core, t: number) => {
  const { recordings, st } = core;
  if (core.ending !== null && st.now) {
    st.now = false;
    endMix(core, t);
    lastHit(core, t);
    return true;
  }
  loadChosen(core);
  const chosen = chosenTrack(core);
  if (chosen && st.now) {
    endMix(core, t);
    if (chosen.deck !== undefined) {
      st.now = false;
      enterDeck(core, chosen.deck, t, recordings.tracks[chosen.deck].entry);
      return true;
    }
  } else if (st.mix && st.now) {
    st.mix.n = MIX_BARS + 1;
  }
  if (chosen && canMix(core)) {
    endMix(core, t);
    startMix(core, chosen, t);
    if (st.deck) {
      deckBar(core, st.deck, t);
    }
    return true;
  }
  if (st.mix) {
    passMixBar(core, st.mix, t);
    return true;
  }
  if (st.deck && st.queueTrack === null) {
    deckBar(core, st.deck, t);
    return true;
  }
  return false;
};

const startWait = (core: Core, t: number) => {
  const { fx } = core.mixer;
  setTrack(core, TRACKS.length - 1, t);
  setCountTempo(core, t);
  enter(core, 'wait', t);
  play(core, 'impact', t, { vol: 0.35, to: fx, rev: 0.5 });
  fall(core, t, 4);
};

// The last bars of a synth track. True when that has dealt with the bar.
const endingBar = (core: Core, t: number, bar: number) => {
  const { st } = core;
  if (core.ending === null) {
    return false;
  }
  const seconds = 240 / st.bpm;
  const done = bar >= st.bars;
  if (core.ending >= 0) {
    core.ending += 1;
    if (core.ending >= ENDING_BARS) {
      lastHit(core, t);
      return true;
    }
  } else if (bar % PHRASE === 0 || done) {
    if (st.section === 'outro' && !done) {
      core.ending = bar;
    } else {
      core.ending = 0;
      st.journey = JOURNEY.length - 1;
      enter(core, 'outro', t);
    }
  } else {
    return false;
  }
  if (core.ending === THINS_AT) {
    thin(core, t, seconds);
  }
  return true;
};

const enterTrack = (core: Core, i: number, t: number) => {
  const { st } = core;
  setTrack(core, i, t);
  st.queueTrack = null;
  const { section: now } = st;
  const stays = isPart(now) && now !== 'break' && now !== 'build';
  const section = st.queueSection ?? (stays ? now : 'groove');
  st.queueSection = null;
  st.journey = JOURNEY.indexOf(section);
  enter(core, section, t);
};

// Changes over to a chosen part. True when that has dealt with the bar.
const changePart = (core: Core, t: number, bar: number) => {
  const { st } = core;
  const to = st.queueSection;
  if (!to) {
    return false;
  }
  if (st.now || bar % PHRASE === 0) {
    st.now = false;
    const next = JOURNEY.indexOf(to, st.journey + 1);
    st.journey = wantedPart(core) ?? (next < 0 ? JOURNEY.indexOf(to) : next);
    enter(core, to, t);
    st.handOver = to === 'outro';
    st.queueSection = null;
    return true;
  }
  // The bar before it leads up to it.
  if (to !== 'break' && st.section !== 'build' && bar % PHRASE === 3) {
    riser(core, t, 240 / st.bpm, 0.12);
  }
  return false;
};

const LEAD_BARS = 4;

const nextPart = (core: Core, t: number) => {
  const { st } = core;
  if (st.section === 'build') {
    st.journey = JOURNEY.indexOf('drop', st.journey);
    enter(core, 'drop', t);
    return;
  }
  if (st.auto) {
    // A finished track starts over at its groove.
    const next = st.journey + 1;
    st.journey = next < JOURNEY.length ? next : JOURNEY.indexOf('groove');
    enter(core, JOURNEY[st.journey], t);
    if (st.chain && st.section === 'outro') {
      startMix(core, following(core), t);
    }
    return;
  }
  // Otherwise a section repeats until you choose another one.
  const leads = st.section === 'intro' || st.section === 'break';
  st.step = leads ? 16 * LEAD_BARS : 0;
};

// An outro that was chosen or jumped into hands over right away.
const handOver = (core: Core, t: number) => {
  const { ending, st } = core;
  if (!st.handOver) {
    return false;
  }
  st.handOver = false;
  const free = ending === null && !st.queueSection;
  if (!(st.auto && st.chain && st.section === 'outro' && free)) {
    return false;
  }
  startMix(core, following(core), t);
  return true;
};

const ownBar = (core: Core, t: number) => {
  const { st } = core;
  const bar = Math.floor(st.step / 16);
  if (handOver(core, t) || endingBar(core, t, bar)) {
    return;
  }
  if (st.queueTrack !== null) {
    enterTrack(core, st.queueTrack, t);
    return;
  }
  if (!changePart(core, t, bar) && bar >= st.bars) {
    nextPart(core, t);
  }
};

export const barLine = (core: Core, t: number) => {
  const { st } = core;
  if (st.back && takeBack(core, t)) {
    return;
  }
  if (st.phase === 'wait') {
    endMix(core, t);
  } else if (changeTrack(core, t)) {
    return;
  }
  st.now &&= st.queueSection !== null;
  if (st.deck) {
    st.resume = after(core, st.deck.i);
    leaveDeck(core, t, st.phase === 'wait' ? 2 : 0.02);
  }
  if (st.phase === 'wait') {
    if (st.section !== 'wait') {
      startWait(core, t);
    }
    return;
  }
  if (st.section === 'deck' || st.section === 'mix') {
    st.section = 'groove';
  }
  ownBar(core, t);
};
