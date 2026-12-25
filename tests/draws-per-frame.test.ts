/** The card's own limit on drawing without the browser getting a frame (`_drawsWithoutEnd`). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import * as Constants from '../src/config/constants';
import * as Logger from '../src/utils/logger';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

const LIMIT = Constants.UI.DRAWS_PER_FRAME;

/** The time of the browser's frame, which stands still until the next. */
let frame = 0;
const timeline = Object.getOwnPropertyDescriptor(document.timeline, 'currentTime')!;

beforeEach(() => {
  startDays();
  frame = 0;
  Object.defineProperty(document.timeline, 'currentTime', { get: () => frame, configurable: true });
  vi.mocked(Logger.warn).mockClear();
});
afterEach(() => {
  Object.defineProperty(document.timeline, 'currentTime', timeline);
  stopDays();
});

/** Lets every draw the card can make without a frame run. */
const run = async () => {
  for (let turn = 0; turn < 2000; turn += 1) await Promise.resolve();
};

/** The browser draws: a new frame, and what waited for it. */
const nextFrame = async () => {
  frame += 16;
  vi.advanceTimersToNextFrame();
  await run();
};

/** A card whose every update asks for the next one, `asks` times, and how often it drew. */
async function asking(asks: number) {
  const { element } = await cardWithDays({ view: 'list' });
  await nextFrame();
  let drawn = 0;
  const updated = element.updated.bind(element);
  element.updated = (changed: Map<string, unknown>) => {
    updated(changed);
    drawn += 1;
    if (drawn < asks) element.requestUpdate();
  };
  element.requestUpdate();
  await run();
  return { element, drawn: () => drawn };
}

const warnings = () =>
  vi.mocked(Logger.warn).mock.calls.filter(([text]) => String(text).includes('drawn again'));

describe('a card that asks for a draw in every update', () => {
  it('leaves the page its frames, one draw in each once past the limit, and says so once', async () => {
    const card = await asking(500);
    expect(card.drawn()).toBe(LIMIT);
    await nextFrame();
    expect(card.drawn()).toBe(LIMIT + 1);
    await nextFrame();
    expect(card.drawn()).toBe(LIMIT + 2);
    expect(warnings()).toHaveLength(1);
  });

  it('goes on after a moment in a tab that gets no frames', async () => {
    const card = await asking(500);
    const frames = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(1);
    vi.advanceTimersToNextFrame();
    await run();
    const before = card.drawn();
    await vi.advanceTimersByTimeAsync(Constants.TIMING.FRAME_WAIT);
    await run();
    expect(card.drawn()).toBe(before + 1);
    frames.mockRestore();
  });

  it('draws at once, as often as it did, up to the limit and again in the next frame', async () => {
    const asked = vi.spyOn(window, 'requestAnimationFrame');
    const card = await asking(LIMIT);
    expect(card.drawn()).toBe(LIMIT);
    await card.element.updateComplete;
    asked.mockClear();
    frame += 16;
    card.element.requestUpdate();
    await run();
    expect(card.drawn()).toBe(LIMIT + 1);
    expect(asked).not.toHaveBeenCalled();
    expect(warnings()).toEqual([]);
    asked.mockRestore();
  });
});
