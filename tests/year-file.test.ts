/**
 * `year.js`, fetched by a page when a card first shows Year (`src/utils/year-loader.ts`). What every
 * such file shares, the dialogs among them, is in `src/utils/kit-file.ts`; `dialogs-file.test.ts`
 * holds the rest of it.
 */

import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type * as Loader from '../src/utils/year-loader';

const CARD = 'http://ha/hacsfiles/card/calendar-card-pro.js?hacstag=800';
type File = Awaited<ReturnType<Parameters<typeof Loader.setYearImporter>[0]>>;

let loader: typeof Loader;
let asked: string[];
let answers: Array<{ arrive(file?: Partial<File>): void; fail(why: string): void }>;
let said: string[];
const install = vi.fn((_kit: object) => ({ yearMonths: () => [] }) as unknown as Loader.Year);

beforeEach(async () => {
  vi.resetModules();
  vi.useFakeTimers();
  install.mockClear();
  asked = [];
  answers = [];
  said = [];
  vi.spyOn(console, 'error').mockImplementation((...all) => void said.push(all.join(' ')));
  loader = await import('../src/utils/year-loader');
  loader.setYearImporter((href) => {
    asked.push(href);
    return new Promise((resolve, reject) => {
      answers.push({
        arrive: (file) => resolve({ STAMP: 'YEAR_STAMP', install, ...file }),
        fail: (why) => reject(new Error(why)),
      });
    });
  });
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

it('is asked for once, beside the card and under its query, and handed the card’s own', async () => {
  const both = Promise.all([loader.loadYear(CARD), loader.loadYear(CARD)]);
  expect(asked).toEqual(['http://ha/hacsfiles/card/year-dev.js?hacstag=800']);
  expect(loader.loadedYear()).toBeUndefined();
  answers[0].arrive();
  const [one, other] = await both;
  expect(other).toBe(one);
  expect(loader.loadedYear()).toBe(one);
  expect(await loader.loadYear(CARD)).toBe(one);
  expect([asked.length, install.mock.calls.length]).toEqual([1, 1]);
  const Zone = await import('../src/utils/zone');
  expect(install.mock.calls[0][0]).toMatchObject({ at: Zone.at, month: Zone.month });
});

it('is refused from another build, and asked for anew', async () => {
  const first = loader.loadYear(CARD);
  answers[0].arrive({ STAMP: 'another' });
  await expect(first).rejects.toThrow('it is of another build');
  expect(install).not.toHaveBeenCalled();
  expect(said.join()).toContain('year-dev.js could not be loaded: it is of another build');
  const second = loader.loadYear(CARD);
  expect(asked[1]).toBe(`${asked[0]}&year_retry=1`);
  answers[1].arrive();
  expect(await second).toBe(loader.loadedYear());
});

it('is given up after ten seconds, each attempt once, and taken if it comes after all', async () => {
  const waits = [loader.loadYear(CARD)];
  await vi.advanceTimersByTimeAsync(5000);
  waits.push(loader.loadYear(CARD));
  const ends = waits.map((wait) => wait.catch((error: Error) => error.message));
  await vi.advanceTimersByTimeAsync(5000);
  expect(await ends[0]).toBe('nothing came in 10 seconds');
  // Asked for again by the first card while the second still waits for the attempt given up.
  const again = loader.loadYear(CARD);
  await vi.advanceTimersByTimeAsync(5000);
  expect(await ends[1]).toBe('nothing came in 10 seconds');
  void loader.loadYear(CARD);
  expect([asked.length, said.length]).toEqual([2, 1]);
  answers[0].arrive();
  await vi.advanceTimersByTimeAsync(0);
  expect(loader.loadedYear()).toBeDefined();
  answers[1].arrive();
  expect(await again).toBe(loader.loadedYear());
  expect(install).toHaveBeenCalledTimes(1);
});
