/** The card's own limit on drawing without the browser getting a frame (`_drawsWithoutEnd`). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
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
afterEach(async () => {
  // A spy a failed test left in place would reach the next test.
  vi.restoreAllMocks();
  Object.defineProperty(document.timeline, 'currentTime', timeline);
  await stopDays();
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

/**
 * Hands the card `times` new `hass` objects in the current frame, each changing only an entity the
 * card does not show, as Home Assistant does after a long frame. Each is an update of its own,
 * which `shouldUpdate` skips.
 */
async function hassBurst(element: { hass: Types.Hass }, times: number) {
  for (let at = 0; at < times; at += 1) {
    const { hass } = element;
    element.hass = {
      ...hass,
      states: { ...hass.states, 'sensor.elsewhere': { state: String(at) } },
    } as unknown as Types.Hass;
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
  }
}

describe('a burst of hass changes that draw nothing', () => {
  it('leaves the limit to draws: no warning, and the next draw is at once', async () => {
    const card = await asking(1);
    expect(card.drawn()).toBe(1);
    const updates = vi.fn();
    const scheduled = card.element.scheduleUpdate.bind(card.element);
    card.element.scheduleUpdate = () => (updates(), scheduled());
    await hassBurst(card.element, 4 * LIMIT);
    expect(updates).toHaveBeenCalledTimes(4 * LIMIT);
    expect(card.drawn()).toBe(1);
    const asked = vi.spyOn(window, 'requestAnimationFrame');
    card.element.requestUpdate();
    await run();
    expect(card.drawn()).toBe(2);
    expect(asked).not.toHaveBeenCalled();
    expect(warnings()).toEqual([]);
    asked.mockRestore();
  });

  it('still stops a card drawing without end at the limit, the burst before it counting nothing', async () => {
    const { element } = await cardWithDays({ view: 'list' });
    await nextFrame();
    await hassBurst(element, 2 * LIMIT);
    let drawn = 0;
    const updated = element.updated.bind(element);
    element.updated = (changed: Map<string, unknown>) => {
      updated(changed);
      drawn += 1;
      if (drawn < 500) element.requestUpdate();
    };
    element.requestUpdate();
    await run();
    expect(drawn).toBe(LIMIT);
    await nextFrame();
    expect(drawn).toBe(LIMIT + 1);
    expect(warnings()).toHaveLength(1);
  });
});

describe('a card that asks for a draw in every update', () => {
  it('lets hass changes that draw nothing pass once the frame is used up, and the next frame starts afresh', async () => {
    const card = await asking(LIMIT);
    expect(card.drawn()).toBe(LIMIT);
    const asked = vi.spyOn(window, 'requestAnimationFrame');
    await hassBurst(card.element, 3);
    expect(asked).not.toHaveBeenCalled();
    frame += 16;
    await hassBurst(card.element, 3);
    card.element.requestUpdate();
    await run();
    expect(card.drawn()).toBe(LIMIT + 1);
    expect(asked).not.toHaveBeenCalled();
    expect(warnings()).toEqual([]);
    asked.mockRestore();
  });

  it('lets a write of the value a property already holds pass, as Lit drops it', async () => {
    const card = await asking(LIMIT);
    const asked = vi.spyOn(window, 'requestAnimationFrame');
    card.element.preview = card.element.preview;
    await hassBurst(card.element, 1);
    expect(asked).not.toHaveBeenCalled();
    expect(card.drawn()).toBe(LIMIT);
    expect(warnings()).toEqual([]);
  });

  it('puts off a real change of a property, sent with hass that draws nothing', async () => {
    const card = await asking(LIMIT);
    const asked = vi.spyOn(window, 'requestAnimationFrame');
    card.element.preview = !card.element.preview;
    await hassBurst(card.element, 1);
    expect(asked).toHaveBeenCalled();
    expect(card.drawn()).toBe(LIMIT);
    await nextFrame();
    expect(card.drawn()).toBe(LIMIT + 1);
  });

  it('says nothing of a draw it put off that then draws nothing', async () => {
    const card = await asking(LIMIT);
    const { hass } = card.element;
    card.element.hass = {
      ...hass,
      states: { ...hass.states, 'calendar.anna': { ...hass.states['calendar.anna'], state: 'on' } },
    };
    await run();
    card.element.hass = hass;
    await run();
    await nextFrame();
    expect(card.drawn()).toBe(LIMIT);
    expect(warnings()).toEqual([]);
  });

  it('spends no frame on a draw it put off that then draws nothing', async () => {
    const card = await asking(LIMIT);
    const { hass } = card.element;
    // A state the card shows changes, and changes back before the frame it waits for.
    card.element.hass = {
      ...hass,
      states: { ...hass.states, 'calendar.anna': { ...hass.states['calendar.anna'], state: 'on' } },
    };
    await run();
    card.element.hass = hass;
    await run();
    expect(card.drawn()).toBe(LIMIT);
    await nextFrame();
    expect(card.drawn()).toBe(LIMIT);
    const asked = vi.spyOn(window, 'requestAnimationFrame');
    card.element.requestUpdate();
    await run();
    expect(card.drawn()).toBe(LIMIT + 1);
    expect(asked).not.toHaveBeenCalled();
    asked.mockRestore();
  });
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
