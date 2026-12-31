import { expect, test } from 'bun:test';
import { barsOf, HALVES, JOURNEY, TRACKS, waveFile } from '../public/tracks.js';

const both = HALVES.flatMap(([first, second]) => [
  { ...first, half: 'first' },
  { ...second, half: 'second' },
]);

test.each(both.map((t) => [`${t.name}, ${t.half} half`, t]))('%s: every drum row is one bar long', (_, t) => {
  const rows = [t.clap, t.hats.c, t.hats.o, t.hats.r, t.brk ?? [], t.stab.rows, t.kicks?.rows ?? [], t.bridge?.rows ?? [], t.perc.flatMap((p) => p[1]), (t.fills ?? []).map((f) => f[1])].flat();
  for (const row of rows) expect(row, row).toMatch(/^[.\da-zA-Z]{16}$/);
});

test.each(both.map((t) => [`${t.name}, ${t.half} half`, t]))('%s: every note row has its full length', (_, t) => {
  for (const id of ['bass', 'seq', 'hook']) for (const row of t[id]?.rows ?? []) expect(row.trim().split(/\s+/), row).toHaveLength(id === 'bass' ? 16 : t[id].len);
});

test.each(both.map((t) => [`${t.name}, ${t.half} half`, t]))('%s: the order of the bars names rows that exist', (_, t) => {
  for (const id of ['bass', 'seq', 'stab', 'kicks', 'bridge', 'hook'])
    for (const order of Object.values(t[id]?.order ?? {})) {
      for (const n of order.replaceAll('.', '')) expect(t[id].rows[n], `${id} ${n}`).toBeDefined();
      expect(32 % order.length, `${id} ${order}`).toBe(0);
    }
});

test('no two tracks share a name or a waveform file', () => {
  expect(new Set(TRACKS.map(waveFile)).size).toBe(TRACKS.length);
});

test('every part has a length in phrases of eight bars', () => {
  for (const j of JOURNEY.keys()) expect(barsOf(j) % 8).toBe(0);
});
