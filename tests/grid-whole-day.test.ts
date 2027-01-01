/**
 * A Grid that scrolls through the whole day (backlog item 1051): on which cards it does, where it opens
 * and what keeps its place, how tall an hour is, and what it says of the events out of view. What a press
 * at its edges writes is in `grid-whole-day.dst.test.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  AREA,
  EMPTY_LINE,
  HEAD,
  type HourEvent,
  LINE,
  wholeDayCard,
} from './helpers/whole-day-card';
import { EdgeScroll, edgeSpeed, sideOf } from '../src/rendering/edge-scroll';
import { seenIn } from '../src/rendering/veil';
import { getTranslations } from '../src/translations/localize';
import { clearPageStore } from '../src/utils/events';

vi.hoisted(() => {
  // Read once as the card is loaded: this browser can clip words without scrolling them.
  vi.stubGlobal('CSS', { ...globalThis.CSS, supports: () => true });
});

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

/** The first day shown. */
const on = (hour: number, minute = 0, day = 0) => new Date(2026, 5, 16 + day, hour, minute);
const event = (summary: string, start: Date, end: Date): HourEvent => ({ summary, start, end });
const DENTIST = event('Dentist', on(9), on(10));

/** Where the hours open: the first one set, under one all-day row and its label. */
const OPENS = 7 * 60 - 24 - 8;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(on(12));
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  clearPageStore();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('which cards scroll through the whole day', () => {
  const isWhole = async (config: object) =>
    (await wholeDayCard([DENTIST], config)).card.shadowRoot.querySelector('.whole-day') !== null;

  it.each([
    ['a card with a height', {}],
    ['one that is as tall as its set hours', { card_height: undefined }],
    [
      'one from before v8',
      { config_version: undefined, profiles: undefined, entities: ['calendar.anna'] },
    ],
    ['one that says so', { scroll: 'on' }],
    [
      'one whose Agenda stops and whose Grid doesn’t',
      { scroll: 'off', time_grid: { mode: 'days', scroll: 'on' } },
    ],
  ])('%s', async (_name, config) => {
    expect(await isWhole(config)).toBe(true);
  });

  it.each([
    ['one told not to', { scroll: 'off' }],
    ['one whose Grid is told not to', { time_grid: { mode: 'days', scroll: 'off' } }],
  ])('not %s', async (_name, config) => {
    expect(await isWhole(config)).toBe(false);
  });

  it('not one on a phone', async () => {
    vi.stubGlobal('innerWidth', 390);
    expect(await isWhole({})).toBe(false);
  });
});

describe('a window that becomes a phone’s and back, round a card that keeps its width', () => {
  const resize = async (card: Awaited<ReturnType<typeof wholeDayCard>>, windowPx: number) => {
    vi.stubGlobal('innerWidth', windowPx);
    window.dispatchEvent(new Event('resize'));
    await card.settle(100);
  };
  const isWhole = (card: Awaited<ReturnType<typeof wholeDayCard>>) =>
    card.card.shadowRoot.querySelector('.whole-day') !== null;

  it('has Grid show its set hours alone, and the whole day again', async () => {
    vi.stubGlobal('innerWidth', 800);
    const card = await wholeDayCard([DENTIST]);
    expect(isWhole(card)).toBe(true);
    await resize(card, 580);
    expect(isWhole(card)).toBe(false);
    await resize(card, 800);
    expect(isWhole(card)).toBe(true);
  });

  it('is seen by a card put back, and heard by none that has left', async () => {
    vi.stubGlobal('innerWidth', 800);
    const card = await wholeDayCard([DENTIST]);
    card.card.remove();
    const draws = vi.spyOn(card.card, 'requestUpdate');
    vi.stubGlobal('innerWidth', 580);
    window.dispatchEvent(new Event('resize'));
    vi.advanceTimersByTime(1000);
    expect(draws).not.toHaveBeenCalled();
    draws.mockRestore();
    // Whatever it loads anew has it draw as well, so nothing is loaded here.
    vi.spyOn(card.card, 'updateEvents').mockResolvedValue(undefined);
    document.body.append(card.card);
    await card.settle(100);
    expect(isWhole(card)).toBe(false);
    await resize(card, 800);
    expect(isWhole(card)).toBe(true);
  });
});

describe('where the hours stand', () => {
  it('keeps the first hour in view where a day’s all-day events take more over it', async () => {
    const card = await wholeDayCard([DENTIST]);
    await card.scroll(600);
    // Scrolled so, 10:00 stands right under the dates, however high they are.
    card.card._pages.turnPage(1);
    await card.over(84);
    expect(card.top()).toBe(600);
    card.card._pages.turnPage(1);
    await card.over(HEAD);
    expect(card.top()).toBe(600);
  });

  it.each([
    [
      'the first one, where that is before the set hours',
      [event('Early', on(5, 0, 1), on(6, 0, 1))],
      5,
    ],
    [
      'the first one after they begin',
      [event('Lunch', on(12, 0, 1), on(13, 0, 1)), event('Tea', on(16, 0, 1), on(17, 0, 1))],
      12,
    ],
  ])('opens one day taller than its card at %s', async (_name, events, hour) => {
    const card = await wholeDayCard(
      events,
      { days_to_show: 1, card_height: '400px', time_grid: { mode: 'day', hour_height: '60px' } },
      true,
      300,
    );
    const draws = vi.spyOn(card.card._gridRoom, 'drawsFirst');
    card.card._pages.turnPage(1);
    await card.settle(1200);
    // One day is drawn whole at once, wherever in it that is.
    expect(draws.mock.results.map(({ value }) => value)).not.toEqual([]);
    expect(draws.mock.results.every(({ value }) => value === undefined)).toBe(true);
    const first = card.block(events[0].summary);
    // In view, with a little over it.
    const seen = hour * 60 - card.top();
    expect(first).toBeDefined();
    expect(seen).toBeGreaterThan(0);
    expect(seen).toBeLessThan(120);
  });

  it('opens with the first set hour on top, and keeps the place while paging', async () => {
    const card = await wholeDayCard([DENTIST]);
    expect(card.top()).toBe(OPENS);
    await card.scroll(700);
    card.card._pages.turnPage(1);
    await card.settle(500);
    expect(card.top()).toBe(700);
    card.card._pages.turnHome();
    await card.settle(500);
    expect(card.top()).toBe(OPENS);
  });

  it('keeps the hour somebody scrolled to from several days to one of them, and back', async () => {
    const card = await wholeDayCard([DENTIST]);
    const open = async () => {
      card.card._day.openDay(on(0, 0, 1));
      await card.settle(500);
    };
    const leave = async () => {
      card.card._day.leaveDay();
      await card.settle(500);
    };
    await card.scroll(700);
    await open();
    expect([card.card._day.dayIsOpen, card.top()]).toEqual([true, 700]);
    await leave();
    expect(card.top()).toBe(700);
    await open();
    await card.scroll(600);
    await leave();
    expect(card.top()).toBe(600);
  });

  it('stands at the first set hour again on a new day', async () => {
    const card = await wholeDayCard([DENTIST]);
    await card.scroll(700);
    vi.setSystemTime(on(0, 1, 1));
    card.card.requestUpdate();
    await card.settle(61_000);
    expect(card.top()).toBe(OPENS);
  });

  it('gives an hour the same height whatever the all-day band holds', async () => {
    const hour = (card: Awaited<ReturnType<typeof wholeDayCard>>) =>
      parseFloat(card.area().style.getPropertyValue('--calendar-card-grid-hour'));
    const plain = hour(await wholeDayCard([DENTIST]));
    // 15 hours in what the dates, one all-day row and the room over the first label leave.
    expect(plain).toBeCloseTo((AREA - HEAD - 24 - 8) / 15, 2);
    const trips = Array.from({ length: 4 }, (_, at) => event(`Trip ${at}`, on(0), on(0, 0, 3)));
    document.body.replaceChildren();
    expect(hour(await wholeDayCard([DENTIST, ...trips]))).toBe(plain);
  });

  it('has the hours of an empty day stand as on any other, its line where an all-day row would be', async () => {
    // High enough for the set hours, so a day opens at the first of them.
    const card = await wholeDayCard([event('Dentist', on(9, 0, 1), on(10, 0, 1))], {}, true, 1000);
    const hour = () => card.area().style.getPropertyValue('--calendar-card-grid-hour');
    /** Opens a day, its head so high, and says how tall an hour is and how far down the first one stands. */
    const opened = async (day: number, head: number) => {
      card.card._day.openDay(on(0, 0, day));
      await card.settle(100);
      await card.over(head);
      const stands = [hour(), head - card.top()];
      // Of the day in view: one beside it may hold nothing either way.
      const isEmpty = seenIn(card.card.shadowRoot, '.grid-head .day-empty').length > 0;
      card.card._day.leaveDay();
      await card.settle(100);
      await card.over(HEAD);
      return { stands, isEmpty };
    };
    const full = await opened(1, HEAD);
    const empty = await opened(2, HEAD + EMPTY_LINE);
    expect([full.isEmpty, empty.isEmpty]).toEqual([false, true]);
    expect(empty.stands[0]).toBe(full.stands[0]);
    // The line is a pixel taller than the row.
    expect(Math.abs(Number(empty.stands[1]) - Number(full.stands[1]))).toBeLessThanOrEqual(1);
  });
});

describe('what is out of view', () => {
  const EARLY = event('Early', on(5), on(6));
  const LATE = event('Late', on(22), on(23));
  const LATER = event('Later', on(23), on(23, 30));
  const words = (card: Awaited<ReturnType<typeof wholeDayCard>>) =>
    card.counts().map((each) => [each.textContent?.trim(), each.getAttribute('aria-label')]);

  it('is counted at either end of its day, as the hours scroll', async () => {
    const card = await wholeDayCard([EARLY, DENTIST, LATE, LATER]);
    expect(words(card)).toEqual([
      ['1 earlier', '1 earlier, Tuesday, June 16'],
      ['2 later', '2 later, Tuesday, June 16'],
    ]);
    // A line of the late one is in view.
    await card.scroll(22 * 60 + 20 - AREA + HEAD);
    expect(words(card).map(([shown]) => shown)).toEqual(['2 earlier', '1']);
    await card.scroll(0);
    expect(words(card).map(([shown]) => shown)).toEqual(['3 later']);
  });

  it('is what a press on its count goes to, which paging then keeps', async () => {
    const card = await wholeDayCard([EARLY, DENTIST, LATE, LATER]);
    card.counts()[1].click();
    await card.settle(20);
    // Both are in view, with a little room under the last.
    expect(card.top()).toBe(HEAD + 23 * 60 + 30 + 8 - AREA);
    card.card._pages.turnPage(1);
    await card.settle(500);
    expect(card.top()).toBe(HEAD + 23 * 60 + 30 + 8 - AREA);
    card.card._pages.turnPage(-1);
    await card.settle(500);
    card.counts()[0].click();
    await card.settle(20);
    expect(card.top()).toBe(5 * 60 - 8);
  });

  it('opens its day where the hours don’t scroll', async () => {
    vi.stubGlobal('innerWidth', 390);
    const card = await wholeDayCard([EARLY, DENTIST, LATE]);
    const opens = vi.spyOn(card.card, '_openDayPanel').mockImplementation(() => {});
    expect(words(card).map(([shown]) => shown)).toEqual(['1 earlier', '1 later']);
    card.counts()[1].click();
    expect(opens).toHaveBeenCalledOnce();
    expect(opens.mock.calls[0][0]).toEqual(on(0));
  });

  it('has no counts on a day the set hours show whole', async () => {
    vi.stubGlobal('innerWidth', 390);
    const card = await wholeDayCard([DENTIST]);
    expect(card.card.shadowRoot.querySelector('.grid-past')).toBeNull();
  });

  it('is drawn right after the first paint, once', async () => {
    const night = await wholeDayCard([event('Night shift', on(1), on(3)), DENTIST], {}, false);
    expect(night.block('Dentist')).toBeDefined();
    expect(night.block('Night shift')).toBeUndefined();
    expect(words(night).map(([shown]) => shown)).toEqual(['1 earlier']);
    await night.settle(200);
    expect(night.block('Night shift')).toBeDefined();
    // And stays drawn, whatever is drawn again.
    night.card.requestUpdate();
    await night.card.updateComplete;
    expect(night.block('Night shift')).toBeDefined();
  });
});

describe('the title of an event that began before the hours in view', () => {
  const cutOf = (block: HTMLElement) => [
    'gridCut' in block.dataset,
    block.querySelector<HTMLElement>('.event-content')!.style.maxHeight,
  ];

  it('stays at the top of what is seen of it, with as much under it as there is room for', async () => {
    const card = await wholeDayCard([event('Training', on(6), on(9))]);
    const block = card.block('Training')!;
    const lines = block.querySelector('.event-content')!.children.length;
    // happy-dom lays no text out, so the fit takes the title for one that has no room.
    delete block.dataset.gridTitleFit;
    card.card._gridPast.whole([block]);
    card.card._gridPast.again();
    // It began half an hour before the first hour seen, so it is there from the start.
    expect(cutOf(block)).toEqual([true, `${lines * LINE}px`]);
    await card.scroll(7 * 60);
    expect(cutOf(block)).toEqual([true, `${lines * LINE}px`]);
    // One line left of it.
    await card.scroll(9 * 60 - LINE - 5);
    expect(cutOf(block)).toEqual([true, `${LINE}px`]);
    // None: it scrolls away with its block, and is counted.
    await card.scroll(9 * 60 - LINE / 2);
    expect(cutOf(block)).toEqual([false, '']);
    expect(card.counts()).toHaveLength(1);
    await card.scroll(5 * 60);
    expect(cutOf(block)).toEqual([false, '']);
  });
});

describe('the hours moving under an event held at their edge', () => {
  const seen = { top: 100, bottom: 500 };

  it('go faster the further past it the pointer is, and not in between', () => {
    expect(edgeSpeed(300, seen)).toBe(0);
    expect(edgeSpeed(132, seen)).toBe(0);
    expect(edgeSpeed(468, seen)).toBe(0);
    expect(edgeSpeed(116, seen)).toBe(-240);
    expect(edgeSpeed(484, seen)).toBe(240);
    expect(edgeSpeed(20, seen)).toBe(-480);
    expect(edgeSpeed(900, seen)).toBe(480);
    // A short area keeps most of itself still.
    expect(edgeSpeed(130, { top: 100, bottom: 160 })).toBe(0);
    expect(edgeSpeed(100, { top: 100, bottom: 100 })).toBe(0);
  });

  it('and the days move on at their side edge, past the hour axis, in the order they are read', () => {
    const area = document.createElement('div');
    const axis = area.appendChild(document.createElement('div'));
    axis.className = 'grid-axis';
    let axisAt = new DOMRect(40, 0, 50, 500);
    area.getBoundingClientRect = () => new DOMRect(40, 0, 400, 500);
    axis.getBoundingClientRect = () => axisAt;
    // Days from 90 to 440: what is within 32 pixels of either end, or past it.
    expect([60, 100, 121, 122, 300, 408, 409, 500].map((x) => sideOf(x, area, false))).toEqual([
      -1, -1, -1, 0, 0, 0, 1, 1,
    ]);
    // From the right, the axis is at the right and the days go on toward the left.
    axisAt = new DOMRect(390, 0, 50, 500);
    expect([30, 71, 72, 358, 359, 420].map((x) => sideOf(x, area, true))).toEqual([
      1, 1, 0, 0, -1, -1,
    ]);
    // A narrow one keeps most of its days still: a sixth of them at each side.
    area.getBoundingClientRect = () => new DOMRect(40, 0, 110, 500);
    expect([50, 100, 140].map((x) => sideOf(x, area, true))).toEqual([1, 0, -1]);
  });

  it('wait first, are followed once, and stop with the press', () => {
    const area = document.createElement('div');
    let speed = 480;
    const edge = new EdgeScroll(
      () => speed,
      () => {},
      () => edge.follow(area),
    );
    // What each step moves is followed as it happens, and must start no second one.
    let top = 0;
    Object.defineProperty(area, 'scrollTop', {
      get: () => top,
      set: (to: number) => {
        top = Math.min(1000, to);
      },
    });
    edge.follow(area);
    vi.advanceTimersByTime(240);
    expect(top).toBe(0);
    vi.advanceTimersByTime(1010);
    expect(top).toBeGreaterThan(450);
    expect(top).toBeLessThan(510);
    speed = 0;
    vi.advanceTimersByTime(500);
    const rests = top;
    vi.advanceTimersByTime(500);
    expect(top).toBe(rests);
    speed = 480;
    edge.follow(area);
    edge.stop();
    vi.advanceTimersByTime(1000);
    expect(top).toBe(rests);
    edge.follow(area);
    vi.advanceTimersByTime(5000);
    expect(top).toBe(1000);
    expect(vi.getTimerCount()).toBe(0);
  });
});

it('names both counts in every language', () => {
  // English stands in for a language that has none.
  const english = getTranslations('en');
  for (const language of ['de', 'fr', 'he', 'zh-cn']) {
    const own = getTranslations(language);
    expect(own.countEarlier).toContain('{count}');
    expect(own.countEarlier).not.toBe(english.countEarlier);
    expect(own.countLater).not.toBe(english.countLater);
  }
});
