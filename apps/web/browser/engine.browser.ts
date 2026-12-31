import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';
import type { EngineTests } from '../src/app/fuzz';

const STEPS = 5000;
const SECTIONS = [
  'break',
  'build',
  'countdown',
  'deck',
  'drop',
  'groove',
  'intro',
  'mix',
  'outro',
  'wait',
];

const openTests = async (page: playwright.Page) => {
  await page.goto('/fuzz.html');
  await page.waitForFunction(() => globalThis.engineTests !== undefined);
};

// They render nothing, but still take a while.
test.describe.configure({ timeout: 120_000 });

test('no old bug is back', async ({ page }) => {
  await openTests(page);
  const wrong = await page.evaluate(() =>
    (globalThis.engineTests as EngineTests).playScenes(),
  );
  expect(wrong).toEqual([]);
});

for (const seed of [1, 2, 3]) {
  test(`random hands don't confuse the engine, seed ${seed}`, async ({
    page,
  }) => {
    await openTests(page);
    const result = await page.evaluate(
      ([first, steps]) =>
        (globalThis.engineTests as EngineTests).pressAtRandom(first, steps),
      [seed, STEPS],
    );
    expect(result.fault).toBeNull();
    // They got everywhere.
    expect(result.sections).toEqual(SECTIONS);
    expect(result.ends).toBeGreaterThan(0);
  });
}
