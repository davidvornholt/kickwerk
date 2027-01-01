// Bugs that were there once
import type { HitKind } from '../../shared/engine/core';
import { createEngine, type Engine } from '../../shared/engine/engine';
import { NEW_YEAR } from '../../shared/music/journey';
import { createSilentContext, MADE_UP, pause } from './made-up';

const START = 0.05;
const TICK = 0.2;
const PAUSES = 4;

type Stage = {
  readonly engine: Engine;
  readonly hits: Array<HitKind>;
  // Plays on for some seconds, or until something has happened. Returns whether
  // it has.
  readonly run: (seconds: number, until?: () => boolean) => Promise<boolean>;
};

type Scene = {
  readonly name: string;
  // The recording it starts with, or none for the first own track
  readonly first: number | null;
  // Returns whether all went well.
  readonly play: (stage: Stage) => Promise<boolean>;
};

const SCENES: ReadonlyArray<Scene> = [
  {
    name: 'a jump during the ending',
    first: 0,
    play: async ({ engine, run }) => {
      engine.seek(40);
      await run(1);
      engine.finish();
      const isEnding = await run(30, () => (engine.barsLeft() ?? 9) < 5);
      engine.seek(4);
      await run(30);
      return isEnding && engine.st.playing && Number.isFinite(engine.st.next);
    },
  },
  {
    name: 'a start behind the end of a recording',
    first: 0,
    play: async ({ engine, run }) => {
      engine.stop();
      await engine.load(1);
      engine.startDeck(1, engine.st.next, 9999);
      await run(1);
      return engine.st.playing && Number.isFinite(engine.st.next);
    },
  },
  {
    name: 'the next recording after a transition was taken back',
    first: 0,
    play: async ({ engine, run }) => {
      void engine.chooseRecording(3);
      const isMixing = await run(4, () => engine.st.mix !== null);
      engine.cancel();
      await run(4);
      return isMixing && !engine.st.mix && engine.isReady(1);
    },
  },
  {
    name: 'a recording chosen while the tempo changes',
    first: 0,
    play: async ({ engine, run }) => {
      void engine.chooseRecording(4);
      const isMixing = await run(40, () => engine.st.section === 'mix');
      void engine.chooseRecording(2);
      const isThere = await run(40, () => engine.st.deck?.i === 2);
      return isMixing && isThere;
    },
  },
  {
    name: 'a part of the recording that has just ended',
    first: null,
    play: async ({ engine, run }) => {
      engine.choosePart('drop', 32, 0);
      await run(20);
      return engine.st.playing && engine.st.section === 'drop';
    },
  },
  {
    name: 'letting go right before the end',
    first: null,
    play: async ({ engine, run }) => {
      engine.holdKick(true);
      await run(3);
      engine.finish();
      engine.hurry();
      engine.holdKick(false);
      await run(4);
      return !(engine.st.playing || engine.isHolding());
    },
  },
  {
    name: 'the end during a transition',
    first: null,
    play: async ({ engine, run }) => {
      engine.chooseTrack(3);
      const isMixing = await run(4, () => engine.st.mix !== null);
      engine.finish();
      engine.hurry();
      await run(2.5);
      return isMixing && !engine.st.playing;
    },
  },
  {
    name: 'the count after the countdown was taken back',
    first: null,
    play: async ({ engine, hits, run }) => {
      engine.armMidnight(40);
      const isCounting = await run(60, () => hits.includes('count'));
      engine.disarm();
      hits.length = 0;
      await run(12);
      return (
        isCounting && !hits.includes('count') && engine.st.section === 'drop'
      );
    },
  },
  {
    name: 'a track chosen during the countdown',
    first: null,
    play: async ({ engine, run }) => {
      engine.armMidnight(40);
      await run(30);
      engine.chooseTrack(2);
      await run(13);
      const { mix, section, track } = engine.st;
      return section === 'drop' && !mix && track === NEW_YEAR;
    },
  },
  {
    name: 'another choice in the middle of a transition',
    first: 0,
    play: async ({ engine, run }) => {
      const { st } = engine;
      engine.chooseTrack(3);
      const isMixing = await run(10, () => st.mix?.n === 3);
      engine.chooseTrack(5);
      const isFirstThere = await run(30, () => st.track === 3 && !st.mix);
      const isSecondThere = await run(30, () => st.track === 5);
      return isMixing && isFirstThere && isSecondThere;
    },
  },
  {
    name: 'a part asked for at once during a transition',
    first: null,
    play: async ({ engine, run }) => {
      engine.chooseTrack(3);
      const isMixing = await run(10, () => engine.st.mix?.n === 3);
      engine.choosePart('drop');
      engine.hurry();
      await run(6);
      return isMixing && engine.st.track === 3 && engine.st.section === 'drop';
    },
  },
  {
    name: 'the outro chosen with the chain on',
    first: null,
    play: async ({ engine, run }) => {
      engine.st.chain = true;
      engine.choosePart('outro', 8);
      engine.hurry();
      await run(5);
      return engine.st.mix?.track === 1;
    },
  },
  {
    name: 'a new countdown during the old one',
    first: null,
    play: async ({ engine, run }) => {
      engine.armMidnight(40);
      await run(20);
      engine.disarm();
      engine.armMidnight(9000);
      await run(5);
      return !engine.st.phase && engine.st.next < 40;
    },
  },
  {
    name: 'the place among the recordings after leaving one at once',
    first: 1,
    play: async ({ engine, run }) => {
      engine.chooseTrack(2);
      engine.hurry();
      await run(4);
      return engine.st.deck === null && engine.st.resume === 2;
    },
  },
  {
    name: 'a jump into the outro with the chain on',
    first: null,
    play: async ({ engine, run }) => {
      engine.st.chain = true;
      engine.seek(139);
      await run(3);
      return engine.st.mix?.track === 1;
    },
  },
];

const setUp = async (first: number | null): Promise<Stage> => {
  const hits: Array<HitKind> = [];
  const engine = createEngine(createSilentContext(), {
    onHit: (_, kind) => {
      hits.push(kind);
    },
  });
  engine.attach(MADE_UP);
  if (first === null) {
    engine.start(START);
  } else {
    await engine.load(first);
    engine.startDeck(first, START);
  }
  let now = START;
  const run = async (seconds: number, until = () => false) => {
    const end = now + seconds;
    while (now < end && !until()) {
      engine.tick(now + TICK);
      for (let i = 0; i < PAUSES; i += 1) {
        await pause();
      }
      now += TICK;
    }
    return until();
  };
  return { engine, hits, run };
};

// Returns the scenes that went wrong.
export const playScenes = async () => {
  const wrong: Array<string> = [];
  for (const { name, first, play } of SCENES) {
    const isFine = await play(await setUp(first));
    if (!isFine) {
      wrong.push(name);
    }
  }
  return wrong;
};
