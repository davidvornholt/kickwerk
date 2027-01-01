// Presses random controls for a long time and watches whether the engine ever
// hangs or loses track of what it is doing.
import type { EffectName } from '../../shared/engine/core';
import { createEngine, type Engine } from '../../shared/engine/engine';
import { TRACKS } from '../../shared/music/tracks';
import type { Part } from '../../shared/music/types';
import { createSilentContext, MADE_UP, pause } from './made-up';

const TICK = 0.5;
// Steps after which a transition or a chosen track must be over or there
const PATIENCE = 160;
const LOGGED = 6;

type Random = () => number;

// The same numbers for the same seed
const createRandom = (seed: number): Random => {
  let x = seed;
  return () => {
    x = (x * 48_271) % 2_147_483_647;
    return x / 2_147_483_647;
  };
};

type Hand = {
  readonly name: string;
  // How often it moves, in a thousand steps
  readonly often: number;
  // Returns whether there was something to do.
  readonly move: (engine: Engine, random: Random, now: number) => void;
};

const PARTS: ReadonlyArray<Part> = ['groove', 'break', 'build', 'drop'];
const EFFECTS: ReadonlyArray<EffectName> = ['crash', 'clap', 'roll', 'stab'];
const pick = <Item>(items: ReadonlyArray<Item>, random: Random) =>
  items[Math.floor(random() * items.length)];

const chooseAnything = (engine: Engine, random: Random) => {
  if (random() < 0.6) {
    void engine.chooseRecording(Math.floor(random() * MADE_UP.length));
  } else {
    engine.chooseTrack(Math.floor(random() * TRACKS.length));
  }
};

const HANDS: ReadonlyArray<Hand> = [
  { name: 'choose', often: 50, move: chooseAnything },
  {
    name: 'part',
    often: 40,
    move: (engine, random) => engine.choosePart(pick(PARTS, random)),
  },
  { name: 'cancel', often: 30, move: (engine) => engine.cancel() },
  {
    name: 'seek',
    often: 20,
    move: (engine, random) => engine.seek(random() < 0.5 ? -4 : 4),
  },
  {
    name: 'song',
    often: 5,
    move: ({ st }) => {
      st.auto = !st.auto;
    },
  },
  {
    name: 'chain',
    often: 5,
    move: ({ st }) => {
      st.chain = !st.chain;
    },
  },
  { name: 'hurry', often: 8, move: (engine) => engine.hurry() },
  { name: 'finish', often: 4, move: (engine) => engine.finish() },
  {
    name: 'effects',
    often: 4,
    move: (engine, random) => {
      for (const effect of EFFECTS) {
        engine.hit(effect);
      }
      const isOn = random() < 0.5;
      engine.holdKick(isOn);
      engine.stutter(isOn);
      engine.gate(isOn);
    },
  },
  {
    // Choosing the same again takes it back.
    name: 'choose again',
    often: 4,
    move: (engine) => {
      const { queueDeck, queueTrack } = engine.st;
      if (queueDeck !== null) {
        void engine.chooseRecording(queueDeck);
      } else if (queueTrack !== null) {
        engine.chooseTrack(queueTrack);
      }
    },
  },
  { name: 'stop', often: 2, move: (engine) => engine.stop() },
  {
    name: 'arm',
    often: 2,
    move: (engine, random, now) => {
      if (engine.st.midnight === null) {
        engine.armMidnight(now + 40 + 80 * random());
      }
    },
  },
  { name: 'disarm', often: 1.5, move: (engine) => engine.disarm() },
  {
    // The audio clock stood still.
    name: 'correct',
    often: 2.5,
    move: ({ armMidnight, st }, random) => {
      if (st.phase && st.midnight !== null) {
        armMidnight(st.midnight + 4 * random() - 2);
      }
    },
  },
];

const nextHand = (random: Random) => {
  let left = random() * 1000;
  return HANDS.find(({ often }) => {
    left -= often;
    return left < 0;
  });
};

// Counts how long something has lasted.
const createPatience = () => {
  let steps = 0;
  return (isWaiting: boolean) => {
    steps = isWaiting ? steps + 1 : 0;
    return steps > PATIENCE;
  };
};

const createWatch = (engine: Engine) => {
  const { st } = engine;
  const isMixEndless = createPatience();
  const isChoiceForgotten = createPatience();
  const isTrackChosen = () => st.queueDeck !== null || st.queueTrack !== null;
  const hasReason = () =>
    isTrackChosen() ||
    st.mix !== null ||
    st.queueSection !== null ||
    engine.barsLeft() !== null;
  // Returns what is wrong.
  return (now: number): string | undefined => {
    const faults: ReadonlyArray<readonly [name: string, isThere: boolean]> = [
      ['a stuck clock', !(st.next >= now && st.next <= now + 1)],
      ['a strange tempo', !(st.bpm > 100 && st.bpm < 200)],
      ['a transition without a target', st.section === 'mix' && !st.mix],
      ['an endless transition', isMixEndless(st.mix !== null)],
      ['a chosen track that never comes', isChoiceForgotten(isTrackChosen())],
      ['a key held after the end', engine.isHolding() && !st.playing],
      [
        'something to cancel, but nothing chosen',
        engine.isPending() && !hasReason(),
      ],
    ];
    return faults.find(([, isThere]) => isThere)?.[0];
  };
};

const begin = async (engine: Engine, random: Random, now: number) => {
  if (random() < 0.3) {
    engine.st.section = 'intro';
    engine.st.journey = 0;
    engine.start(now);
    return;
  }
  const i = Math.floor(random() * MADE_UP.length);
  await engine.load(i);
  engine.startDeck(i, now);
};

// Returns the first thing that went wrong, and how much was tried.
export const pressAtRandom = async (seed: number, steps: number) => {
  const random = createRandom(seed);
  const engine = createEngine(createSilentContext());
  engine.attach(MADE_UP);
  const watch = createWatch(engine);
  const moves: Array<string> = [];
  const sections = new Set<string>();
  let now = 0.05;
  let ends = 0;
  let fault: string | undefined;
  await begin(engine, random, now);
  for (let step = 0; step < steps && !fault; step += 1) {
    now += TICK;
    engine.tick(now);
    const hasEnded = !engine.st.playing;
    fault = hasEnded && engine.isHolding() ? 'a key held after the end' : fault;
    if (hasEnded) {
      ends += 1;
      await begin(engine, random, now + 0.05);
      engine.tick(now + 0.1);
    }
    fault ??= watch(now);
    sections.add(engine.st.section);
    const hand = nextHand(random);
    if (hand && !fault) {
      moves.push(`${hand.name}@${step}`);
      hand.move(engine, random, now);
    }
    await pause();
  }
  const story = `${moves.slice(-LOGGED).join(', ')}: ${JSON.stringify(engine.st)}`;
  return {
    fault: fault ? `${fault} after ${story}` : null,
    moves: moves.length,
    sections: [...sections].sort(),
    ends,
  };
};
