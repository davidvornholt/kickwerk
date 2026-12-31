import { describe, expect, it } from 'bun:test';
import { barsOf, HALVES, JOURNEY, waveFile } from './journey';
import { TRACKS } from './tracks';
import type { Rows, Track } from './types';

const DRUM_ROW = /^[.\da-zA-Z]{16}$/u;
const SPACE = /\s+/u;
const LONGEST_PART = 32;

const halves = HALVES.flatMap(([first, second]) => [
  { title: `${first.name}, first half`, track: first },
  { title: `${second.name}, second half`, track: second },
]);

const drumRowsOf = (track: Track) =>
  [
    track.clap,
    track.hats.c,
    track.hats.o,
    track.hats.r,
    track.brk ?? [],
    track.stab.rows,
    track.kicks?.rows ?? [],
    track.bridge?.rows ?? [],
    track.perc.flatMap(([, rows]) => rows),
    (track.fills ?? []).map(([, row]) => row),
  ].flat();

const patternsOf = ({
  bass,
  seq,
  stab,
  kicks,
  bridge,
  hook,
}: Track): ReadonlyArray<Rows> =>
  [bass, seq, stab, kicks, bridge, hook].filter((rows) => rows !== undefined);

describe.each(halves)('$title', ({ track }) => {
  it('has drum rows that are one bar long', () => {
    for (const row of drumRowsOf(track)) {
      expect(row).toMatch(DRUM_ROW);
    }
  });

  it('has note rows of their full length', () => {
    const { bass, seq, hook } = track;
    for (const { rows, len } of [{ ...bass, len: 16 }, seq, hook].filter(
      (melody) => melody !== undefined,
    )) {
      for (const row of rows) {
        expect(row.trim().split(SPACE)).toHaveLength(len);
      }
    }
  });

  it('orders its bars by rows that exist', () => {
    for (const { rows, order } of patternsOf(track)) {
      for (const bars of Object.values(order ?? {})) {
        expect(LONGEST_PART % bars.length).toBe(0);
        for (const n of bars.replaceAll('.', '')) {
          expect(rows[Number(n)]).toBeDefined();
        }
      }
    }
  });
});

describe('the list of tracks', () => {
  it('has no name and no waveform file twice', () => {
    expect(new Set(TRACKS.map(waveFile)).size).toBe(TRACKS.length);
  });

  it('has parts in phrases of eight bars', () => {
    for (const place of JOURNEY.keys()) {
      expect(barsOf(place) % 8).toBe(0);
    }
  });
});
