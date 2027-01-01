// Writes the levels of a track's layers for the waveform display instead of
// its sound: `/render.html?id=test&track=0&waves=1`, with the server started as
// for render.ts. After a change to the track, the <name>-peaks it writes
// belongs in apps/web/public/waves/<name>.peaks, which stays out of Git.
import { createEngine } from '../../shared/engine/engine';
import { postResult } from '../../shared/library';
import { BAR, partsOf, waveFile } from '../../shared/music/journey';
import { TRACKS } from '../../shared/music/tracks';
import { createSchedule } from './schedule';

const SAMPLE_RATE = 24_000;
const START = 0.05;
// Frames a second in the .peaks files
const FRAMES = 150;

const loudestIn = (samples: Float32Array, frame: number) => {
  let top = 0;
  const end = (START + (frame + 1) / FRAMES) * SAMPLE_RATE;
  let i = Math.floor((START + frame / FRAMES) * SAMPLE_RATE);
  while (i < end) {
    top = Math.max(top, Math.abs(samples[i]));
    i += 1;
  }
  return top;
};

export const renderWaves = async (number: number) => {
  const track = TRACKS[number];
  const seconds = (partsOf(track).total * BAR) / track.bpm;
  const length = SAMPLE_RATE * (Math.ceil(seconds) + 1);
  // One channel for each layer and one for the effects
  const channels = 11;
  const ctx = new OfflineAudioContext(channels, length, SAMPLE_RATE);
  const engine = createEngine(ctx);
  engine.analyser.disconnect();
  ctx.destination.channelInterpretation = 'discrete';
  const merger = ctx.createChannelMerger(channels);
  merger.connect(ctx.destination);
  for (const [i, lane] of Object.values(engine.lanes).entries()) {
    lane.connect(merger, 0, i);
  }
  engine.st.track = number;
  engine.start(START);
  const planned = createSchedule(ctx).run(engine.tick);
  const [sound] = await Promise.all([ctx.startRendering(), planned]);
  const frames = Math.floor(seconds * FRAMES);
  const lanes = Array.from({ length: channels }, (_, channel) => {
    const samples = sound.getChannelData(channel);
    return Float32Array.from({ length: frames }, (__, frame) =>
      loudestIn(samples, frame),
    );
  });
  // Each lane fills its height, but one that is nearly silent stays small.
  const tops = lanes.map((lane) => lane.toSorted()[Math.floor(frames * 0.995)]);
  const least = Math.max(...tops) * 0.12;
  const peaks = Uint8Array.from({ length: frames * channels }, (_, i) => {
    const lane = i % channels;
    const level = lanes[lane][Math.floor(i / channels)];
    return Math.min(1, level / Math.max(tops[lane], least)) * 255;
  });
  await postResult(waveFile(track).replace('.peaks', '-peaks'), peaks);
};
