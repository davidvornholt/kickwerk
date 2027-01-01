// Renders a stretch of music offline, so that its sound can be measured.
// With the server started as `PORT=4799 RENDER_DIR=/tmp/out bun
// apps/web/src/app/server.ts`, `/render.html?id=test&track=0&dur=60` writes raw
// stereo 32-bit float samples to /tmp/out/test-pcm. The address says what: `track=0`, or `deck=0&n=2` for the first two
// recordings, `section=drop`, `dur=60`, and what happens on the way, such as
// `hit=1:clap,4.2:roll&space=2:0.75,5:0&finish=20`.
import type { EffectName, StepReport } from '../../shared/engine/core';
import { createEngine, type Engine } from '../../shared/engine/engine';
import type { Lead } from '../../shared/engine/synths';
import { fetchRecordings, postResult } from '../../shared/library';
import { JOURNEY, LAYERS } from '../../shared/music/journey';
import type { Part } from '../../shared/music/types';
import { createSchedule, type Schedule } from './schedule';
import { renderWaves } from './waves';

const SAMPLE_RATE = 48_000;
const START = 0.05;

type Log = Array<ReadonlyArray<number | string | undefined>>;

const numberIn = (query: URLSearchParams, name: string, usual: number) =>
  Number(query.get(name) ?? usual);

// What can happen on the way, each with a time and a value
const CONTROLS: Record<string, (engine: Engine, value: string) => void> = {
  hit: (engine, value) => engine.hit(value as EffectName),
  space: (engine, value) => engine.setEcho(Number(value)),
  filter: (engine, value) => engine.setFilter(Number(value)),
  stutter: (engine, value) => engine.stutter(value === '1'),
  kick: (engine, value) => engine.holdKick(value === '1'),
  gate: (engine, value) => engine.gate(value === '1'),
};

const planControls = (
  engine: Engine,
  query: URLSearchParams,
  { at }: Schedule,
) => {
  for (const [name, apply] of Object.entries(CONTROLS)) {
    for (const entry of query.getAll(name).flatMap((x) => x.split(','))) {
      const [time, value] = entry.includes(':')
        ? entry.split(':')
        : ['0', entry];
      at(Number(time), () => apply(engine, value));
    }
  }
  if (query.has('finish')) {
    at(numberIn(query, 'finish', 0), engine.finish);
  }
  if (query.has('stop')) {
    at(numberIn(query, 'stop', 0), engine.stop);
  }
};

// Plays a little melody on top.
const planMelody = (engine: Engine, lead: Lead, { at }: Schedule) => {
  engine.setLiveVolume(0.4);
  for (const [i, midi] of [72, 75, 79, 84, 82, 79, 75, 74].entries()) {
    at(4.25 + i, () => {
      const { stop } = engine.note(lead, midi, { vel: 0.72 });
      stop(4.75 + i);
    });
  }
};

const startRecording = async (
  engine: Engine,
  query: URLSearchParams,
  { at }: Schedule,
) => {
  const first = numberIn(query, 'deck', 0);
  const recordings = await fetchRecordings();
  engine.attach(recordings, true);
  // Rendering outruns loading, so everything is loaded up front.
  const wanted = Array.from(
    { length: numberIn(query, 'n', 1) },
    (_, i) => first + i,
  );
  await Promise.all(wanted.map(engine.load));
  engine.st.auto = query.get('auto') !== '0';
  engine.st.chain = query.get('chain') !== '0';
  engine.startDeck(first, START, numberIn(query, 'at', 0));
  if (query.has('section')) {
    engine.choosePart(query.get('section') as Part);
  }
  // `to=t3` is the fourth own track, `to=3` the fourth recording.
  const to = query.get('to');
  if (to) {
    at(numberIn(query, 'when', 6.25), () => {
      if (to.startsWith('t')) {
        engine.chooseTrack(Number(to.slice(1)));
      } else {
        engine.st.queueDeck = Number(to);
      }
    });
  }
};

const startTrack = (engine: Engine, query: URLSearchParams) => {
  engine.st.track = numberIn(query, 'track', 0);
  const section = query.get('section') as Part | null;
  if (section) {
    engine.st.section = section;
    engine.st.journey = JOURNEY.indexOf(section);
  }
  if (!query.has('stopped')) {
    engine.start(START);
  }
};

const interleave = (sound: AudioBuffer) => {
  const left = sound.getChannelData(0);
  const right = sound.getChannelData(1);
  return Float32Array.from({ length: sound.length * 2 }, (_, i) =>
    i % 2 ? right[(i - 1) / 2] : left[i / 2],
  );
};

const renderSound = async (id: string, query: URLSearchParams) => {
  const seconds = numberIn(query, 'dur', 60);
  const ctx = new OfflineAudioContext(2, SAMPLE_RATE * seconds, SAMPLE_RATE);
  const log: Log = [];
  const engine = createEngine(ctx, {
    onStep: (t: number, step: StepReport) => {
      if (step.sixteenth === 0) {
        const { track, section, bar, bpm } = step;
        log.push([t, track, section, bar, bpm]);
      }
    },
    onHit: (t, kind, value) => {
      if (kind !== 'kick') {
        log.push([t, kind, value]);
      }
    },
  });
  const schedule = createSchedule(ctx);
  if (query.has('midnight')) {
    engine.armMidnight(numberIn(query, 'midnight', 0));
  }
  if (query.has('deck')) {
    await startRecording(engine, query, schedule);
  } else {
    startTrack(engine, query);
  }
  // Starting resets both.
  engine.setHardness(numberIn(query, 'hard', 1));
  const solo = query.get('solo');
  for (const { id: layer } of LAYERS) {
    if (solo && layer !== solo) {
      engine.mute(layer);
    }
  }
  planControls(engine, query, schedule);
  const lead = query.get('live');
  if (lead) {
    planMelody(engine, lead as Lead, schedule);
  }
  const planned = schedule.run(engine.tick);
  const [sound] = await Promise.all([ctx.startRendering(), planned]);
  await postResult(`${id}-pcm`, interleave(sound));
  await postResult(`${id}-log`, JSON.stringify({ seconds, log }));
};

export const renderFromAddress = async (query: URLSearchParams) => {
  const id = query.get('id') ?? 'test';
  try {
    if (query.has('waves')) {
      await renderWaves(numberIn(query, 'track', 0));
      await postResult(`${id}-log`, '{}');
    } else {
      await renderSound(id, query);
    }
  } catch (error) {
    await postResult(
      `${id}-err`,
      error instanceof Error ? (error.stack ?? error.message) : String(error),
    );
  }
};
