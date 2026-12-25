/**
 * The browser's Back closes an opened day (backlog item 772): one entry for it, none left that a
 * Back would seem to do nothing on, and none added while a Back is answered.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { answerNullForFocusElsewhere } from './helpers/active-element';
import { type FakeHistory, fakeHistory } from './helpers/fake-history';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { fireHassAction } from '../src/interaction/actions';
import type * as DayHistory from '../src/interaction/day-history';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

answerNullForFocusElsewhere();
beforeEach(startDays);
afterEach(stopDays);

const KEY = 'calendar-card-pro-day';
const arrive = () => vi.advanceTimersByTimeAsync(20);

/** A card's day, as the history sees it. */
class Day implements DayHistory.HistoryDay {
  open = false;
  onPage = true;
  full = false;
  levels = true;
  constructor(private readonly _of: DayHistory.DayHistory) {}
  isConnected = () => this.onPage;
  inFullSize = () => this.full;
  dialogLevels = () => this.levels;
  showAgain = () => {
    this.open = true;
  };
  hide = () => {
    this.open = false;
  };
  async press(): Promise<void> {
    this.open = true;
    void this._of.opened(this);
    await vi.advanceTimersByTimeAsync(0);
  }
  async leave(): Promise<void> {
    this.open = false;
    this._of.closed(this);
    await arrive();
  }
}

const listeners: Array<[EventTarget, string, EventListenerOrEventListenerObject]> = [];

/** A page just loaded: a module of its own, which knows no day yet. */
async function load(): Promise<{ day(): Day; of: DayHistory.DayHistory }> {
  unload();
  vi.restoreAllMocks();
  vi.resetModules();
  for (const target of [window, document]) {
    const add = target.addEventListener.bind(target);
    vi.spyOn(target, 'addEventListener').mockImplementation(((
      type: string,
      heard: EventListener,
      options?: AddEventListenerOptions,
    ) => {
      listeners.push([target, type, heard]);
      add(type, heard, options);
    }) as typeof target.addEventListener);
  }
  const { dayHistory } = await import('../src/interaction/day-history');
  if (dayHistory.waitsHere) dayHistory.listen();
  await arrive();
  return { day: () => new Day(dayHistory), of: dayHistory };
}

/** Takes away what the page before heard, as leaving it does. */
function unload(): void {
  for (const [target, type, heard] of listeners.splice(0)) target.removeEventListener(type, heard);
}

const hidden = (value: boolean) => {
  Object.defineProperty(document, 'hidden', { configurable: true, get: () => value });
  document.dispatchEvent(new Event('visibilitychange'));
};

describe('an opened day in the browser’s history', () => {
  let history: FakeHistory;
  const back = async (steps = -1) => {
    history.go(steps);
    await arrive();
  };
  const forward = () => back(1);

  beforeEach(() => {
    history = fakeHistory({ from: '/before', root: true });
  });
  afterEach(() => {
    expect(history.trapped).toBe(0);
    unload();
    vi.restoreAllMocks();
    Reflect.deleteProperty(document, 'hidden');
  });

  it('adds one entry at the same address, keeping Home Assistant’s own marks', async () => {
    const page = await load();
    const day = page.day();
    await day.press();
    expect(history.entries).toHaveLength(3);
    expect(history.path).toBe('/home');
    expect(history.state).toMatchObject({ from: '/before', root: true, [KEY]: { under: [] } });
    await back();
    expect(day.open).toBe(false);
    expect(history.path).toBe('/home');
    await back();
    expect(history.path).toBe('/before');
  });

  it('is stepped back over by every other way out, and Forward then changes nothing', async () => {
    const page = await load();
    const day = page.day();
    for (let time = 0; time < 5; time += 1) {
      await day.press();
      await day.leave();
    }
    expect(history.index).toBe(1);
    expect(history.entries).toHaveLength(3);
    await forward();
    expect([history.index, day.open]).toEqual([1, false]);
  });

  it('opens the day again on Forward after Back', async () => {
    const day = (await load()).day();
    await day.press();
    await back();
    await forward();
    expect([history.index, day.open]).toEqual([2, true]);
  });

  it('closes the day opened last first, and steps over both once both are gone', async () => {
    const page = await load();
    const [one, two] = [page.day(), page.day()];
    await one.press();
    await two.press();
    await back();
    expect([one.open, two.open]).toEqual([true, false]);
    await back();
    expect([one.open, two.open]).toEqual([false, false]);

    await one.press();
    await two.press();
    await one.leave();
    expect([history.index, two.open]).toEqual([3, true]);
    await two.leave();
    expect(history.index).toBe(1);
  });

  it('steps over the entries of days a reload ended', async () => {
    const before = await load();
    await before.day().press();
    await before.day().press();
    expect(history.index).toBe(3);
    await load();
    expect(history.index).toBe(1);
  });

  it('steps on over a dead entry come to by Forward, where there is more ahead', async () => {
    const before = await load();
    await before.day().press();
    history.pushState({ from: '/home' }, '', '/next');
    const page = await load();
    page.of.listen();
    await back();
    await arrive();
    expect(history.path).toBe('/home');
    expect(history.index).toBe(1);
    await forward();
    await arrive();
    expect(history.path).toBe('/next');
  });

  it('waits for a dialog closing by the same press, whose own step back comes first', async () => {
    const day = (await load()).day();
    history.replaceState({ open: false, from: '/before' }, '');
    history.pushState({ dialog: 'day-panel' }, '');
    history.back();
    await day.press();
    expect(history.entries).toHaveLength(3);
    await arrive();
    await vi.advanceTimersByTimeAsync(60);
    expect(history.index).toBe(2);
    expect(history.state).toMatchObject({ [KEY]: {} });
    expect(day.open).toBe(true);
  });

  it('opens without an entry where that dialog never closes, or the browser takes no more', async () => {
    const day = (await load()).day();
    history.pushState({ dialog: 'another' }, '');
    await day.press();
    await vi.advanceTimersByTimeAsync(2000);
    expect([day.open, history.entries.length]).toEqual([true, 3]);

    history.back();
    await arrive();
    await day.leave();
    history.refuses = true;
    await day.press();
    await day.leave();
    expect(history.index).toBe(1);
  });

  it('leaves a page a frame went on in where it is, and steps over its own entry later', async () => {
    const day = (await load()).day();
    await day.press();
    history.frames = 1;
    await day.leave();
    expect(history.index).toBe(2);
    history.pushState({}, '', '/next');
    await back();
    await arrive();
    expect(history.index).toBe(1);
  });

  it('steps over a day whose card left the page for good, but not while the page is hidden', async () => {
    const page = await load();
    const day = page.day();
    await day.press();
    day.onPage = false;
    expect(page.of.detached(day)).toBe(true);
    await vi.advanceTimersByTimeAsync(1100);
    expect(history.index).toBe(1);

    const other = page.day();
    await other.press();
    hidden(true);
    other.onPage = false;
    page.of.detached(other);
    await vi.advanceTimersByTimeAsync(5000);
    expect(history.index).toBe(2);
    other.onPage = true;
    hidden(false);
    page.of.attached(other);
    await vi.advanceTimersByTimeAsync(1100);
    expect([history.index, other.open]).toEqual([2, true]);
  });

  it('comes back to the day by Back from another page, and to the view by a link', async () => {
    const page = await load();
    const day = page.day();
    await day.press();
    history.pushState({}, '', '/next');
    day.onPage = false;
    expect(page.of.detached(day)).toBe(true);
    day.hide();
    await back();
    day.onPage = true;
    page.of.attached(day);
    expect(day.open).toBe(true);

    history.pushState({}, '', '/next');
    day.onPage = false;
    page.of.detached(day);
    history.pushState({}, '', '/home');
    day.onPage = true;
    page.of.attached(day);
    expect(day.open).toBe(false);
  });

  it('is stepped back over before the card swaps the page for another', async () => {
    const page = await load();
    const day = page.day();
    expect(page.of.leaving()).toBeUndefined();
    await day.press();
    const stepped = page.of.leaving();
    expect(day.open).toBe(false);
    await arrive();
    await stepped;
    history.replaceState({}, '', '/next');
    await back();
    expect(history.path).toBe('/before');
  });

  it('leaves the days of the other build on the page alone', async () => {
    const page = await load();
    history.pushState({ [KEY]: { id: 'calendar-card-pro:x-1', under: [] } }, '');
    const day = page.day();
    await day.press();
    await day.leave();
    expect(history.index).toBe(2);
    await arrive();
    expect(history.index).toBe(2);
  });

  describe('in full size', () => {
    /** Home Assistant's dialog manager: its entry, and what it asks the dialog as Back is pressed. */
    const openFull = () => {
      history.replaceState({ ...(history.state as object), open: false }, '');
      history.pushState({ dialog: 'calendar-card-pro-dev-overlay', open: true }, '');
    };

    it('is a level of its own, which Back closes before full size', async () => {
      const page = await load();
      openFull();
      const day = page.day();
      day.full = true;
      await day.press();
      expect(history.entries).toHaveLength(4);
      await back();
      expect(
        page.of.frameKeepsOpen(day, (history.state as { dialogData: unknown }).dialogData),
      ).toBe(true);
      expect(day.open).toBe(false);
      await back();
      expect(page.of.frameKeepsOpen(day, undefined)).toBe(false);
    });

    it('takes every entry with it as full size closes', async () => {
      const page = await load();
      openFull();
      const day = page.day();
      day.full = true;
      await day.press();
      page.of.frameCloses(day);
      await arrive();
      expect(history.index).toBe(1);
    });

    it('leaves neither entry to come back to where it is gone without closing them itself', async () => {
      const before = await load();
      openFull();
      const day = before.day();
      day.full = true;
      await day.press();
      await load();
      await arrive();
      expect(history.index).toBe(1);

      // Closed under an event's own dialog, whose entry is the one the page is on.
      const page = await load();
      openFull();
      const other = page.day();
      other.full = true;
      await other.press();
      history.pushState({ dialog: 'event' }, '');
      page.of.frameCloses(other);
      other.onPage = false;
      history.back();
      await arrive();
      await arrive();
      await arrive();
      expect(history.index).toBe(1);
    });

    it('adds none where Home Assistant hands a dialog no levels', async () => {
      const { handsDialogLevels } = await import('../src/interaction/day-history');
      expect(['2026.12.3', '2027.1.0', undefined].map(handsDialogLevels)).toEqual([
        false,
        true,
        false,
      ]);
      const page = await load();
      openFull();
      const day = page.day();
      Object.assign(day, { full: true, levels: false });
      await day.press();
      expect(history.entries).toHaveLength(3);
      page.of.frameCloses(day);
      await arrive();
      expect(history.index).toBe(2);
    });
  });
});

describe('a card’s opened day and the browser’s Back', () => {
  const OPENS = { view: 'month', day_tap_action: { action: 'open-day' } };
  let history: FakeHistory;
  const step = async (card: { settle(): Promise<void> }, steps: number) => {
    history.go(steps);
    await arrive();
    await card.settle();
  };

  beforeEach(() => {
    history = fakeHistory();
  });
  afterEach(() => expect(history.trapped).toBe(0));

  it('closes on Back, opens again on Forward at the day last shown, however many were turned', async () => {
    const card = await cardWithDays(OPENS);
    await card.pressDate(19);
    for (let turn = 0; turn < 3; turn += 1) {
      await card.click('.date-navigation-segment[aria-label="Next"]');
    }
    expect([card.day(), history.entries.length]).toEqual(['2026-03-22', 3]);
    await step(card, -1);
    expect([card.day(), card.heading()]).toEqual([null, 'March 2026']);
    await step(card, 1);
    expect(card.day()).toBe('2026-03-22');
  });

  it.each([
    ['its way back', (card: Card) => card.click('.day-way-back')],
    ['Escape', (card: Card) => card.key('Escape')],
    ['another view', (card: Card) => card.click('.view-switcher-segment:not(.selected)')],
    [
      'another configuration',
      async (card: Card) => card.element.setConfig({ ...card.config, title: 'Home' }),
    ],
    ['editing', async (card: Card) => void (card.element.editMode = true)],
  ])('leaves no entry behind by %s', async (_name, leave) => {
    const card = await cardWithDays(OPENS);
    await card.pressDate(19);
    expect(history.index).toBe(2);
    await leave(card);
    await card.settle();
    await arrive();
    expect([card.day(), history.index]).toEqual([null, 1]);
    // Over for good: Forward does not bring it back.
    await step(card, 1);
    await arrive();
    expect([card.day(), history.index]).toEqual([null, 1]);
  });

  it('steps back first where the card’s own action swaps the page', async () => {
    const swap = { action: 'navigate', navigation_path: '/next', navigation_replace: true };
    const card = await cardWithDays({ ...OPENS, tap_action: swap });
    await card.pressDate(19);
    fireHassAction(card.element, { tap_action: swap }, 'tap');
    expect(card.actions()).toHaveLength(0);
    await arrive();
    await card.settle();
    expect([card.day(), history.index, card.actions().length]).toEqual([null, 1, 1]);
  });
});

type Card = Awaited<ReturnType<typeof cardWithDays>>;
