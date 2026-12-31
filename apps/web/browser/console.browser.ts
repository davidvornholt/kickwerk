import {
  type AccessibilityViolation,
  scanWcag22AaViolations,
} from '@davidvornholt/browser-testing/axe';
import type * as playwright from '@playwright/test';
import { expect, test } from '@playwright/test';

// Opens the app as a fresh checkout has it, without the private recordings, and
// with a Yamaha that the test plays.
const open = async (page: playwright.Page) => {
  await page.route('**/set/index.json', (route) =>
    route.fulfill({ status: 404 }),
  );
  await page.addInitScript(() => {
    const port = {
      name: 'Digital Keyboard',
      manufacturer: 'Yamaha',
      state: 'connected',
    };
    const input = { ...port, onmidimessage: null };
    const sent: Array<{ status: number; due: number }> = [];
    const send = ([status]: ReadonlyArray<number>, due = performance.now()) =>
      sent.push({ status, due });
    const access = {
      inputs: new Map([['in', input]]),
      outputs: new Map([['out', { ...port, send }]]),
      onstatechange: null,
    };
    Object.assign(navigator, {
      requestMIDIAccess: () => Promise.resolve(access),
    });
    Object.assign(globalThis, { yamaha: input, sent });
  });
  await page.goto('/');
  await expect(page.getByText('Digital Keyboard verbunden')).toBeVisible();
};

const sendMidi = (page: playwright.Page, ...data: ReadonlyArray<number>) =>
  page.evaluate((bytes) => {
    const { yamaha } = globalThis as unknown as {
      yamaha: { onmidimessage: (event: { data: Array<number> }) => void };
    };
    yamaha.onmidimessage({ data: [...bytes] });
  }, data);

const play = (page: playwright.Page) => page.locator('#play');
const bar = (page: playwright.Page) => page.locator('#pos');
const next = (page: playwright.Page) => page.locator('.map .next');

// Eleven lanes share the height of the waveforms, so on a laptop's screen their
// names, which silence them, can't be 24 px high.
const isLaneName = (violation: AccessibilityViolation) =>
  violation.id === 'target-size' &&
  violation.nodes.every((node) => node.includes('stumm schalten'));

test('is accessible', async ({ page }) => {
  await open(page);
  const violations = await scanWcag22AaViolations(page);
  expect(violations.filter((one) => !isLaneName(one))).toEqual([]);
  await page.getByRole('button', { name: 'Einstellungen' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  expect(await scanWcag22AaViolations(page)).toEqual([]);
});

test('plays a track, changes over and stops', async ({ page }) => {
  await open(page);
  await page.getByRole('cell', { name: 'Stahl' }).click();
  await expect(play(page)).toHaveText('Stopp');
  await expect(page.locator('#now-track')).toHaveText('Stahl');
  await expect(bar(page)).toHaveText('2');

  await page.keyboard.press('n');
  await expect(next(page)).toContainText('Drop');
  await page.keyboard.press('Enter');
  await expect(page.locator('#now-section')).toHaveText('Drop');

  await page.getByRole('cell', { name: 'Asche' }).click();
  await expect(next(page)).toContainText('Übergang zu');
  await expect(next(page)).toContainText('Asche');
  await page.keyboard.press('Escape');
  await expect(next(page)).not.toContainText('Asche');

  await page.keyboard.press(' ');
  await expect(next(page)).toContainText('Schluss');
  await page.getByRole('button', { name: 'Sofort' }).click();
  await expect(play(page)).toHaveText('Start');
});

test('follows the keys of the Yamaha', async ({ page }) => {
  await open(page);
  // C4 starts the first track of the list.
  await sendMidi(page, 0x90, 60, 90);
  await sendMidi(page, 0x80, 60, 0);
  await expect(play(page)).toHaveText('Stopp');

  const pad = page.getByRole('button', { name: 'Kick weg' });
  await sendMidi(page, 0x90, 45, 90);
  await expect(page.locator('#keys .down')).toHaveText('Kick weg');
  await expect
    .poll(() => page.evaluate(() => globalThis.kickwerk?.engine.isHolding()))
    .toBe(true);
  // The mouse passing over the key doesn't let go of it.
  await page.locator('#keys .down').hover();
  await page.mouse.move(0, 0);
  await expect(page.locator('#keys .down')).toHaveText('Kick weg');
  await sendMidi(page, 0x80, 45, 0);
  await expect
    .poll(() => page.evaluate(() => globalThis.kickwerk?.engine.isHolding()))
    .toBe(false);
  await expect(pad).toBeVisible();

  // The two upper octaves play along.
  await sendMidi(page, 0x90, 80, 90);
  await expect(page.getByText('Letzte Taste G♯5, Anschlag 90')).toBeVisible();
  await sendMidi(page, 0x80, 80, 0);
  await expect(page.locator('#keys .down')).toHaveCount(0);
});

test('stops the Groove Creator for good', async ({ page }) => {
  await open(page);
  // The clock messages in the order in which they are due
  const received = () =>
    page.evaluate(() => {
      const { sent } = globalThis as unknown as {
        sent: ReadonlyArray<{ status: number; due: number }>;
      };
      return sent
        .filter(({ status }) => status >= 0xf8)
        .toSorted((a, b) => a.due - b.due)
        .map(({ status }) => status);
    });
  const setClock = (isOn: boolean) =>
    page.locator('#clockout').evaluate((box: HTMLInputElement, on) => {
      box.checked = on;
      box.dispatchEvent(new Event('change'));
    }, isOn);
  await setClock(true);
  await page.getByRole('cell', { name: 'Stahl' }).click();
  await expect.poll(received).toContain(0xfa);
  await setClock(false);
  expect((await received()).at(-1)).toBe(0xfc);
});

test('counts down to midnight', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 31, 23, 59, 29) });
  await open(page);
  // On New Year's Eve the first key starts it.
  await sendMidi(page, 0x90, 80, 90);
  await sendMidi(page, 0x80, 80, 0);
  await expect(page.locator('#now-section')).toHaveText('Countdown');
  await expect(page.locator('#now-track')).toHaveText('Weite');
});
