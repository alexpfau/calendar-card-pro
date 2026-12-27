/**
 * The browser's Back closes an opened day (backlog item 772): one entry for it, none left that a
 * Back would seem to do nothing on, and none added while a Back is answered.
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { type FakeHistory, fakeHistory } from './helpers/fake-history';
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

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  document.body.replaceChildren();
  sessionStorage.clear();
});

const KEY = 'calendar-card-pro-day';
const record = (state: unknown) => state as Record<string, unknown>;
const arrive = () => vi.advanceTimersByTimeAsync(20);

/** A card's day, as the history sees it. */
class Day implements DayHistory.HistoryDay {
  open = false;
  onPage = true;
  constructor(private readonly _of: DayHistory.DayHistory) {}
  isConnected = () => this.onPage;
  showAgain = () => {
    this.open = true;
  };
  hide: DayHistory.HistoryDay['hide'] = () => {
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

let loads = 1_700_000_000_000;

/** A page just loaded: a module of its own, which knows no day yet. */
async function load(): Promise<{ day(): Day; of: DayHistory.DayHistory }> {
  unload();
  vi.restoreAllMocks();
  vi.resetModules();
  for (const target of [window, document]) {
    const add = target.addEventListener.bind(target);
    const remove = target.removeEventListener.bind(target);
    vi.spyOn(target, 'removeEventListener').mockImplementation(((
      type: string,
      heard: EventListener,
    ) => {
      const at = listeners.findIndex((each) => each[1] === type && each[2] === heard);
      if (at >= 0) listeners.splice(at, 1);
      remove(type, heard);
    }) as typeof target.removeEventListener);
    vi.spyOn(target, 'addEventListener').mockImplementation(((
      type: string,
      heard: EventListener,
      options?: AddEventListenerOptions,
    ) => {
      listeners.push([target, type, heard]);
      add(type, heard, options);
    }) as typeof target.addEventListener);
  }
  // Another page to the ids of its days, as a reload makes it.
  Object.defineProperty(performance, 'timeOrigin', { configurable: true, value: (loads += 1) });
  const { dayHistory } = await import('../src/interaction/day-history');
  dayHistory.resume();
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
    vi.stubGlobal('navigator', { userAgent: 'Chrome/143.0.0.0 Safari/537.36' });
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
    // `from` is the page behind the entry: a subview's back arrow then closes the day.
    expect(history.state).toMatchObject({ from: '/home', root: true, [KEY]: { under: [] } });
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
    await load();
    await back();
    await arrive();
    expect(history.path).toBe('/home');
    expect(history.index).toBe(1);
    await forward();
    await arrive();
    expect(history.path).toBe('/next');
  });

  it('passes a dead entry on the second Forward where the browser says no direction', async () => {
    vi.unstubAllGlobals();
    history = fakeHistory({ from: '/before' }, false);
    const before = await load();
    await before.day().press();
    await before.day().press();
    history.pushState({ from: '/home' }, '', '/next');
    await load();
    await back();
    // What a frame may have added here the browser doesn't say, so the page is drawn first.
    expect(history.index).toBe(3);
    await vi.advanceTimersByTimeAsync(3100);
    expect(history.index).toBe(1);
    await forward();
    await arrive();
    await arrive();
    expect(history.path).toBe('/next');

    // With nothing ahead it comes back to the page, rather than stay on an entry of no day's.
    await back();
    await arrive();
    history.entries.splice(4);
    await forward();
    await vi.advanceTimersByTimeAsync(4200);
    await arrive();
    expect(history.index).toBe(1);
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

    // Nothing is left listening for the dialog's step, asked for every 50 ms meanwhile.
    expect(listeners).toEqual([]);
    history.back();
    await arrive();
    await day.leave();
    history.refuses = true;
    await day.press();
    await day.leave();
    expect(history.index).toBe(1);
  });

  describe('beside a frame, whose steps are in the same history', () => {
    /** A frame in the shadow root of a card, as Home Assistant's web page card draws one. */
    const frame = () => {
      const card = document.body.appendChild(document.createElement('div'));
      card.attachShadow({ mode: 'open' }).append(document.createElement('iframe'));
      return card;
    };

    it('takes no step of the frame back, whichever way the day ends', async () => {
      frame();
      const page = await load();
      const day = page.day();
      await day.press();
      history.frameGoesOn();
      await day.leave();
      expect(history.index).toBe(3);
      await vi.advanceTimersByTimeAsync(5000);
      expect(history.index).toBe(3);

      // A day opened now has an entry of its own over the frame's step, so Back closes it first.
      await day.press();
      await back();
      expect([history.index, day.open]).toEqual([3, false]);
      await day.press();
      history.frameGoesOn();
      day.onPage = false;
      page.of.detached(day);
      await vi.advanceTimersByTimeAsync(5000);
      expect([history.index, day.open]).toEqual([5, false]);
    });

    it('nor one that took the place of a dialog’s, which leaves the history as long', async () => {
      frame();
      const day = (await load()).day();
      await day.press();
      history.pushState({ dialog: 'event' }, '');
      await back();
      history.frameGoesOn();
      expect(history.entries).toHaveLength(4);
      await day.leave();
      await vi.advanceTimersByTimeAsync(5000);
      expect(history.index).toBe(3);
    });

    it('nor one come back to from another page, or found by a reload', async () => {
      frame();
      const day = (await load()).day();
      await day.press();
      history.frameGoesOn();
      await day.leave();
      history.pushState({}, '', '/next');
      await vi.advanceTimersByTimeAsync(5000);
      await back();
      await vi.advanceTimersByTimeAsync(5000);
      expect(history.index).toBe(3);
      await load();
      await vi.advanceTimersByTimeAsync(5000);
      expect(history.index).toBe(3);
    });

    it.each([
      ['Chrome/143.0.0.0 Safari/537.36', 1],
      // Whose list of entries keeps one a frame's step has replaced, so it settles nothing.
      ['Version/26.0 Safari/605.1.15', 2],
    ])(
      'steps over its own after a dialog as far as the browser tells: %s',
      async (agent, index) => {
        vi.stubGlobal('navigator', { userAgent: agent });
        frame();
        const day = (await load()).day();
        await day.press();
        history.pushState({ dialog: 'event' }, '');
        await back();
        await day.leave();
        await vi.advanceTimersByTimeAsync(5000);
        expect(history.index).toBe(index);
      },
    );

    it('stays in doubt where the history is full, and steps back there on a page without one', async () => {
      const card = frame();
      const day = (await load()).day();
      history.keeps = 50;
      for (let time = 0; time < 60; time += 1) history.pushState({}, '', '/home');
      await day.press();
      expect(history.length).toBe(50);
      history.frameGoesOn();
      await vi.advanceTimersByTimeAsync(5000);
      await day.leave();
      expect(history.index).toBe(49);

      history.pushState({}, '', '/home');
      card.remove();
      await day.press();
      await day.leave();
      expect(history.index).toBe(48);
    });
  });

  it('steps back after a dialog where the browser says little, on a page without a frame', async () => {
    vi.unstubAllGlobals();
    history = fakeHistory({ from: '/before' }, false);
    const day = (await load()).day();
    await day.press();
    history.pushState({ dialog: 'event' }, '');
    await back();
    await day.leave();
    expect(history.index).toBe(1);

    // And under a dialog still open, whose own Back comes to the entry.
    await day.press();
    history.pushState({ dialog: 'event' }, '');
    await day.leave();
    await back();
    await arrive();
    expect(history.index).toBe(1);
  });

  it('counts no removed card’s day, whichever closes first', async () => {
    const page = await load();
    const [one, two] = [page.day(), page.day()];
    await one.press();
    await two.press();
    one.onPage = false;
    page.of.detached(one);
    await vi.advanceTimersByTimeAsync(1100);
    expect([history.index, one.open]).toEqual([3, false]);
    await two.leave();
    expect(history.index).toBe(1);

    // By the browser's Back too, and right after the card went.
    one.onPage = true;
    await one.press();
    await two.press();
    one.onPage = false;
    page.of.detached(one);
    await back();
    await arrive();
    expect([history.index, two.open]).toEqual([1, false]);
  });

  it('marks its entry in the write that adds it, where the browser takes no second one', async () => {
    const day = (await load()).day();
    history.takes = 1;
    await day.press();
    history.takes = Infinity;
    expect([history.index, day.open]).toEqual([2, true]);
    expect(history.state).toHaveProperty(KEY);
    await back();
    expect([history.index, day.open]).toEqual([1, false]);
  });

  it('keeps an entry for the day opened last once many lie under it', async () => {
    const page = await load();
    const days = [page.day(), page.day()];
    await days[0].press();
    for (let time = 1; time < 30; time += 1) {
      await days[time % 2].press();
      await days[(time + 1) % 2].leave();
    }
    await days[0].press();
    await days[1].leave();
    expect([days[0].open, history.index > 1]).toEqual([true, true]);
    await back();
    await arrive();
    expect([days[0].open, history.index]).toEqual([false, 1]);
  });

  it('adds no more entries once many lie under a day, and leaves none of them behind', async () => {
    const page = await load();
    const days = [page.day(), page.day()];
    await days[0].press();
    for (let time = 1; time < 60; time += 1) {
      await days[time % 2].press();
      await days[(time + 1) % 2].leave();
    }
    expect(history.length).toBeLessThan(16);
    await days[1].leave();
    await days[0].leave();
    if (history.index > 1) await back();
    await arrive();
    expect(history.index).toBe(1);
    await back();
    expect(history.path).toBe('/before');
  });

  it('gives a subview come to by a bookmark a page behind it', async () => {
    vi.unstubAllGlobals();
    history = fakeHistory(null);
    const day = (await load()).day();
    await day.press();
    expect(history.state).toMatchObject({ from: '/home' });
    await back();
    expect(history.state).toBeNull();
  });

  it('keeps what was written into the address while the day was open', async () => {
    const page = await load();
    const [one, two] = [page.day(), page.day()];
    history.replaceState(history.state, '', '/home?filter=original');
    const heard: string[] = [];
    const reader = () => heard.push(location.search);
    window.addEventListener('popstate', reader);
    onTestFinished(() => window.removeEventListener('popstate', reader));

    await one.press();
    history.replaceState(history.state, '', '/home?filter=changed');
    await two.press();
    history.replaceState(history.state, '', '/home?filter=again');
    await back();
    expect(history.search).toBe('?filter=again');
    await one.leave();
    expect([history.index, history.search]).toEqual([1, '?filter=again']);
    expect(new Set(heard)).toEqual(new Set(['?filter=again']));

    // Not onto another page, nor from one.
    await back();
    expect([history.path, history.search]).toEqual(['/before', '']);
  });

  it('hears the browser only once this tab has had an entry', async () => {
    const heard = () => listeners.map(([, type]) => type).sort();
    const page = await load();
    expect(heard()).toEqual([]);
    await page.day().press();
    expect(heard()).toEqual(['popstate', 'popstate', 'visibilitychange']);
    // After a reload on another page too, whose Back leads to it.
    history.pushState({}, '', '/next');
    await load();
    expect(heard()).toHaveLength(3);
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
    // Over for good, so a card put back later is not left open without its entry.
    expect([history.index, day.open]).toEqual([1, false]);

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
    day.hide('left');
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

  it('takes every day open on it back before that, and makes a second swap wait for the first', async () => {
    const page = await load();
    const [one, two] = [page.day(), page.day()];
    await one.press();
    await two.press();
    const first = page.of.leaving();
    expect([one.open, two.open]).toEqual([false, false]);
    const second = page.of.leaving();
    expect(page.of.stepping).toBeDefined();
    await arrive();
    await Promise.all([first, second]);
    expect(history.index).toBe(1);
    expect(page.of.stepping).toBeUndefined();
  });

  it('leaves the days of the other build on the page alone', async () => {
    const page = await load();
    history.pushState({ [KEY]: { id: 'calendar-card-pro:x-1', at: 3, under: [] } }, '');
    const day = page.day();
    await day.press();
    await day.leave();
    expect(history.index).toBe(2);
    await arrive();
    expect(history.index).toBe(2);
  });

  describe('with a dialog among the levels', () => {
    /** A dialog of the card's, which may stay where it is asked. */
    class Modal extends Day {
      readonly modal = true;
      stays = 0;
      asked: string[] = [];
      override hide: DayHistory.HistoryDay['hide'] = (asked) => {
        this.asked.push(asked);
        if (asked !== 'left' && this.stays > 0) {
          this.stays -= 1;
          return false;
        }
        this.open = false;
        return true;
      };
    }

    it('steps over those a reload ended at once, whatever the browser says of a frame', async () => {
      vi.stubGlobal('navigator', { userAgent: 'Version/26.0 Safari/605.1.15' });
      document.body.append(document.createElement('iframe'));
      const before = await load();
      await new Modal(before.of).press();
      await new Modal(before.of).press();
      expect(history.index).toBe(3);
      await load();
      await arrive();
      expect(history.index).toBe(1);
    });

    it('steps over those a reload ended where the browser counted them late', async () => {
      vi.stubGlobal('navigator', { userAgent: 'Version/26.0 Safari/605.1.15' });
      document.body.append(document.createElement('iframe'));
      history.countsLate = true;
      const before = await load();
      for (let level = 0; level < 3; level += 1) {
        await new Modal(before.of).press();
        await vi.advanceTimersByTimeAsync(100);
      }
      expect(history.index).toBe(4);
      await load();
      await arrive();
      expect(history.index).toBe(1);
    });

    it.each([
      ['Chrome/143.0.0.0 Safari/537.36', 1],
      // Which can't say whose the entry ahead is by then.
      ['Version/26.0 Safari/605.1.15', 2],
    ])(
      'steps back over its own beside a frame after one of Home Assistant’s, where told: %s',
      async (agent, index) => {
        vi.stubGlobal('navigator', { userAgent: agent });
        document.body.append(document.createElement('iframe'));
        const page = await load();
        const modal = new Modal(page.of);
        await modal.press();
        history.pushState({ dialog: 'ha-more-info-dialog' }, '');
        await back();
        expect(modal.open).toBe(true);
        await modal.leave();
        expect(history.index).toBe(index);
      },
    );

    it.each([
      ['steps over its own at once where nothing lay between', 0, 1],
      ['but not over a step a frame had taken', 1, 3],
    ])('coming back from the page navigated to, %s', async (_what, framed, index) => {
      vi.stubGlobal('navigator', { userAgent: 'Version/26.0 Safari/605.1.15' });
      document.body.append(document.createElement('iframe'));
      const page = await load();
      const modal = new Modal(page.of);
      await modal.press();
      if (framed) history.frameGoesOn();
      history.pushState({}, '', '/next');
      window.dispatchEvent(new CustomEvent('location-changed', { detail: { replace: false } }));
      expect(modal.open).toBe(false);
      await vi.advanceTimersByTimeAsync(100);
      await back();
      await arrive();
      expect(history.index).toBe(index);
      if (framed) return;
      // And on from the page before, past it to the one after.
      await back();
      await back(1);
      expect(history.path).toBe('/home');
      await back(1);
      expect(history.path).toBe('/next');
    });

    it('nor takes such an entry in its own’s place for one a reload ended', async () => {
      const page = await load();
      const modal = new Modal(page.of);
      await modal.press();
      const copy = { ...record(history.state), foreign: true };
      await back();
      history.pushState(copy, '', '/home?from=kiosk');
      await load();
      await vi.advanceTimersByTimeAsync(5000);
      expect([history.index, history.search]).toEqual([2, '?from=kiosk']);
      expect(history.state).toMatchObject({ foreign: true });
    });

    it('leaves such an entry after a reload too, or where the browser names none', async () => {
      history = fakeHistory({ from: '/before' }, false);
      const page = await load();
      await new Modal(page.of).press();
      history.pushState({ ...record(history.state) }, '', '/next');
      await load();
      history.pushState({}, '', '/later');
      await vi.advanceTimersByTimeAsync(5000);
      await back();
      await vi.advanceTimersByTimeAsync(5000);
      expect([history.index, history.path]).toEqual([3, '/next']);
    });

    it('takes no step back that a script had a frame take under it', async () => {
      document.body.append(document.createElement('iframe'));
      const page = await load();
      const modal = new Modal(page.of);
      await modal.press();
      history.frameGoesOn();
      await modal.leave();
      await vi.advanceTimersByTimeAsync(5000);
      expect(history.index).toBe(3);
    });

    it.each([
      ['another page', '/next?from=kiosk'],
      ['this one at another address', '/home?from=kiosk'],
    ])('leaves the entry a script added with a copy of its state: %s', async (_what, url) => {
      const page = await load();
      const modal = new Modal(page.of);
      await modal.press();
      history.pushState({ ...record(history.state), foreign: true }, '', url);
      await modal.leave();
      await vi.advanceTimersByTimeAsync(5000);
      expect(history.index).toBe(3);
      expect(`${history.path}${history.search}`).toBe(url);
      expect(history.state).toMatchObject({ foreign: true });
      // Its own, under that, is still stepped over as Back comes to it.
      await back();
      await vi.advanceTimersByTimeAsync(5000);
      expect(history.index).toBe(1);
    });

    it('steps off the entry of one that closed on the way back to it, wherever Forward leads', async () => {
      vi.unstubAllGlobals();
      history = fakeHistory({ from: '/before' }, false);
      const page = await load();
      const modal = new Modal(page.of);
      await modal.press();
      modal.stays = 1;
      history.go(-1);
      await vi.advanceTimersByTimeAsync(7);
      page.of.closed(modal);
      await arrive();
      expect(history.index).toBe(1);
    });

    it('goes back to the entry of one that stays, past the days under it', async () => {
      const page = await load();
      const day = page.day();
      await day.press();
      const modal = new Modal(page.of);
      await modal.press();
      modal.stays = 1;
      await back(-2);
      await arrive();
      expect([modal.open, day.open, history.index]).toEqual([true, true, 3]);
      await back();
      expect([modal.open, day.open, history.index]).toEqual([false, true, 2]);
      expect(modal.asked).toEqual(['back', 'back']);
    });

    it('keeps the card from swapping the page under one that stays', async () => {
      const page = await load();
      const modal = new Modal(page.of);
      await modal.press();
      modal.stays = 1;
      const swapped = vi.fn();
      void page.of.leaving()!.then(swapped);
      await arrive();
      expect([modal.open, swapped.mock.calls.length, history.index]).toEqual([true, 0, 2]);
      void page.of.leaving()!.then(swapped);
      await arrive();
      expect([modal.open, swapped.mock.calls.length, history.index]).toEqual([false, 1, 1]);
    });
  });
});
