/**
 * Where a reader is in a year's list (`src/year/dates.ts`): what opens it, and what keeps the row
 * being read in its place while others come and go. Rows are 40px and names of months 30px here, in
 * an events area of 200px.
 */

import { render } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DEFAULT_CONFIG } from '../src/config/config';
import type { CalendarEventData, Config } from '../src/config/types';
import { processEvents } from '../src/utils/events';
import { YearDates } from '../src/year/dates';
import { yearMonths } from '../src/year/months';

const NOW = new Date(2026, 11, 25, 10);
const config = { ...DEFAULT_CONFIG, entities: ['calendar.family'] } as Config;
const pad = (n: number) => String(n).padStart(2, '0');
/** One event on the 10th and one on the 20th of each month of the year. */
const EVENTS = yearMonths('current', NOW).flatMap(({ year, month }) =>
  [10, 20].map((day) => event(year, month + 1, day)),
);
function event(year: number, month: number, day: number): CalendarEventData {
  const date = (at: number) => `${year}-${pad(month)}-${pad(at)}`;
  return {
    summary: date(day),
    _entityId: 'calendar.family',
    start: { date: date(day) },
    end: { date: date(day + 1) },
  } as CalendarEventData;
}

let area: HTMLElement;
let dates: YearDates;
let rowHeight: number;
let redraws: number;
let room: number;
/** The date of a row three times the card's height, as one whose title wraps. */
let tall: string;

/** The same events again are the same objects, as a card that is only drawn again has them. */
let known = new WeakMap<object, CalendarEventData[]>();
const draw = (
  events: ReadonlyArray<CalendarEventData>,
  turned = 0,
  by = config,
  loading = false,
) => {
  if (!known.has(events)) known.set(events, processEvents([...events], by));
  render(
    dates.draw({
      months: yearMonths('current', NOW, turned),
      events: known.get(events)!,
      config: by,
      name: 'A year',
      loading,
      failed: false,
      empty: 'Nothing',
      openMonth: undefined,
    }),
    area,
  );
  dates.updated();
};
const titles = () => [...area.querySelectorAll('.year-item-title')].map((each) => each.textContent);
/** The first row wholly under the month's name, and how far under the area's top it is. */
const read = () => {
  const row = [...area.querySelectorAll('.year-item')].find(
    (each) => each.getBoundingClientRect().top >= 30,
  )!;
  return [row.querySelector('.year-item-title')!.textContent, row.getBoundingClientRect().top];
};
const scroll = async (top: number) => {
  area.scrollTop = top;
  area.dispatchEvent(new Event('scroll'));
  await vi.advanceTimersToNextFrame();
};

beforeEach(() => {
  vi.useFakeTimers({ now: NOW });
  rowHeight = 40;
  redraws = 0;
  room = 200;
  tall = '';
  known = new WeakMap();
  const root = document.createElement('div').attachShadow({ mode: 'open' });
  document.body.append(root.host);
  area = document.createElement('div');
  area.className = 'content-container';
  area.style.overflowY = 'auto';
  root.append(area);
  dates = new YearDates({
    hass: () => null,
    language: () => 'en',
    eventsTappable: () => true,
    dayButtons: () => ({ name: (at) => `Open ${new Date(at).getDate()}` }),
    atRest: (run) => run(),
    onceIn: (run) => {
      run();
      return () => undefined;
    },
    root: () => root,
    requestUpdate: () => (redraws += 1),
  });
  const boxes = () => [...area.querySelectorAll('.year-earlier, .year-dates-name, .year-item')];
  const heightOf = (box: Element) => {
    if (box.classList.contains('year-dates-name')) return 30;
    return tall && box.textContent!.includes(tall) ? 600 : rowHeight;
  };
  const heights = (all: Element[]) => all.reduce((sum, box) => sum + heightOf(box), 0);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return heightOf(this);
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this === area) return new DOMRect(0, 0, 300, room);
    const all = boxes();
    // A month begins with its name.
    const at = all.indexOf(this.matches('section') ? this.firstElementChild! : this);
    return new DOMRect(
      0,
      heights(all.slice(0, Math.max(0, at))) - area.scrollTop,
      300,
      heightOf(this),
    );
  });
  Object.defineProperties(area, {
    clientHeight: { get: () => room },
    scrollHeight: { get: () => heights(boxes()) },
  });
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
  document.body.replaceChildren();
});

it('opens at what comes next, at its top', () => {
  draw(EVENTS);
  expect([titles()[0], area.scrollTop]).toEqual(['2027-01-10', 0]);
});

it('slides to a day picked in the year, and back, and is read as brought there', () => {
  draw(EVENTS);
  const goes = (day: Date) => {
    const from = area.scrollTop;
    dates.show(day, true, true);
    draw(EVENTS);
    const stops = [area.scrollTop];
    for (let frame = 0; frame < 30; frame += 1) {
      vi.advanceTimersToNextFrame();
      stops.push(area.scrollTop);
    }
    expect(stops[0]).toBe(from);
    expect(new Set(stops).size).toBeGreaterThan(5);
    expect(dates.dayRead).toBeUndefined();
    return stops[stops.length - 1];
  };
  const day = new Date(2027, 5, 10);
  const there = goes(day);
  expect(read()[0]).toBe('2027-06-10');
  // Where it is brought at once as well.
  area.scrollTop = 0;
  dates.show(day);
  draw(EVENTS);
  expect(area.scrollTop).toBe(there);
  expect(goes(NOW)).toBe(0);
});

/** Presses an arrow and has the list get there. */
const step = (by: -1 | 1): boolean => {
  const leads = dates.step(by);
  vi.advanceTimersByTime(300);
  return leads;
};
/** The rows wholly in view under the month's name, by their dates. */
const clear = (foot = area.clientHeight) =>
  [...area.querySelectorAll('.year-item')].flatMap((row) => {
    const { top, bottom } = row.getBoundingClientRect();
    return top >= 30 && bottom <= foot
      ? [row.querySelector('.year-item-title')!.textContent!.slice(0, 10)]
      : [];
  });
/** The first of the days said, and the last. */
const said = () => {
  const { start, days } = dates.said!;
  const end = new Date(start.getFullYear(), start.getMonth(), start.getDate() + days - 1);
  return [start, end].map(
    (day) => `${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}`,
  );
};

it("goes on by the rows in view, says which, and turns at the year's end alone", () => {
  draw(EVENTS);
  // The fold is 40px, a month 110: the second one was cut, and goes to the top with its name.
  expect([step(1), area.scrollTop]).toEqual([true, 150]);
  expect(said()).toEqual(['2027-02-10', '2027-03-10']);
  let steps = 1;
  while (steps < 40 && step(1)) steps += 1;
  expect(area.scrollTop).toBe(area.scrollHeight - 200);
  expect(steps).toBe(7);
  expect([dates.leadsOn(1), dates.leadsOn(-1)]).toEqual([false, true]);
});

it.each([
  [200, 28],
  [103, 40],
  [122, 40],
])('says no row that is under its month, in %ipx with rows of %i', (height, each) => {
  room = height;
  rowHeight = each;
  draw(EVENTS);
  const fade = Math.min(32, (height - 30) / 3) / 2;
  for (const by of [1, -1] as const) {
    while (step(by)) {
      const rows = clear(area.clientHeight - (dates.leadsOn(1) ? fade - 1 : 0));
      // Where none is whole, that there is most of is said.
      if (rows.length > 0) expect(said()).toEqual([rows[0], rows[rows.length - 1]]);
    }
  }
});

it.each([2, 11])('says the one row that fills the card, in month %s', (month) => {
  tall = `2027-${pad(month)}-20`;
  draw(EVENTS.filter((_event, at) => at % 2 === 1));
  const isAlone = () => {
    const row = [...area.querySelectorAll('.year-item')].find((each) =>
      each.textContent!.includes(tall),
    )!;
    const { top, bottom } = row.getBoundingClientRect();
    return top <= 30 && bottom >= 200;
  };
  let alone = 0;
  while (step(1)) {
    if (!isAlone()) continue;
    alone += 1;
    expect(said()).toEqual([tall, tall]);
  }
  expect(alone).toBeGreaterThan(1);
});

it('brings every title into view in a card hardly higher than the name, both ways', () => {
  room = 67;
  rowHeight = 42;
  draw(EVENTS);
  const seen = new Set<string>();
  // A row's title is its first line, 8px down and 18 tall.
  const read = () => {
    for (const row of area.querySelectorAll('.year-item')) {
      const top = row.getBoundingClientRect().top + 8;
      if (top >= 30 && top + 18 <= room) seen.add(row.textContent!);
    }
  };
  const walk = (by: -1 | 1) => {
    seen.clear();
    read();
    while (step(by)) read();
    return seen.size;
  };
  const all = area.querySelectorAll('.year-item').length;
  expect(all).toBeGreaterThan(20);
  expect([walk(1), walk(-1)]).toEqual([all, all]);
});

it('says nothing of a step any more once what is over is opened', () => {
  draw(EVENTS);
  step(1);
  expect(dates.said).toBeDefined();
  area.querySelector<HTMLElement>('.year-earlier')!.click();
  draw([...EVENTS]);
  expect(dates.said).toBeUndefined();
});

it('ends a step still under way as Today leads back to its top', () => {
  draw(EVENTS);
  dates.step(1);
  vi.advanceTimersByTime(60);
  expect(area.scrollTop).toBeGreaterThan(0);
  expect(area.scrollTop).toBeLessThan(150);
  dates.show(NOW);
  draw([...EVENTS]);
  vi.advanceTimersByTime(300);
  expect([area.scrollTop, dates.leadsOn(-1)]).toEqual([0, false]);
});

it('has ‹ and › named anew as an end is left or reached by hand, and not in between', async () => {
  draw(EVENTS);
  dates.updated();
  redraws = 0;
  const after: number[] = [];
  for (const top of [100, 200, 300, area.scrollHeight - 200, 300, 0]) {
    await scroll(top);
    after.push(redraws);
  }
  expect(after).toEqual([1, 1, 1, 2, 3, 4]);
});

it('opens the year before at its end, on the way back', () => {
  draw(EVENTS);
  dates.show(new Date(2026, 10, 30));
  dates.turned(-1);
  expect(dates.isSure).toBe(false);
  draw([...EVENTS]);
  expect([dates.isSure, area.scrollTop]).toEqual([true, area.scrollHeight - 200]);
});

it('goes to a day asked for while a finger left the list running, in the list itself', async () => {
  draw(EVENTS);
  const touch = (type: string) => {
    const ev = new Event(type, { bubbles: true });
    Object.assign(ev, { changedTouches: [{ identifier: 1, target: area }] });
    area.dispatchEvent(ev);
  };
  touch('touchstart');
  for (const top of [40, 80, 120]) await scroll(top);
  touch('touchend');
  const moved = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
  dates.show(new Date(2027, 2, 10));
  // A phone goes on with what a finger left a list with, unless that can't be scrolled for a moment.
  expect(area.style.overflow).toBe('hidden');
  area.style.overflowY = 'hidden';
  draw([...EVENTS]);
  expect([read()[0], moved.mock.calls.length]).toEqual(['2027-03-10', 0]);
});

it.each([
  [true, 1],
  [false, 0],
])('scrolls the page to a day only where it may: %s', (may, times) => {
  // Nothing in the card scrolls it, so the page does.
  area.style.overflowY = 'visible';
  const moved = vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
  dates.show(new Date(2027, 9, 20), may);
  draw(EVENTS);
  expect(moved).toHaveBeenCalledTimes(times);
  // Asked for once: a later draw doesn't scroll there either.
  draw([...EVENTS]);
  expect(moved).toHaveBeenCalledTimes(times);
});

describe('on the way back from a month', () => {
  /** The list as it is on the page, which scrolls it, and what scrolled that. */
  const onPage = () => {
    area.style.overflowY = 'visible';
    return vi.spyOn(window, 'scrollBy').mockImplementation(() => undefined);
  };

  it.each([
    ['another month', new Date(2027, 9, 20)],
    ['the one it was opened from', undefined],
  ])('scrolls the page for no answer that comes after it: %s', async (_name, month) => {
    const moved = onPage();
    draw(EVENTS);
    const back = () => {
      // Read further down than it is drawn next.
      area.scrollTop = 500;
      draw([...EVENTS]);
      dates.leave();
      render(null, area);
      area.scrollTop = 0;
      if (month) {
        dates.show(month);
        dates.showMonth();
      }
      dates.comesBack();
      moved.mockClear();
    };
    back();
    draw([], 0, config, true);
    draw(EVENTS.slice(0, 4), 0, config, true);
    draw(EVENTS);
    expect(moved).not.toHaveBeenCalled();
    // With all of it there at once it may, as part of the step.
    if (!month) return;
    back();
    draw([...EVENTS]);
    expect(moved).toHaveBeenCalledTimes(1);
  });

  it('keeps the month being read where it stood, though the list had no row then', async () => {
    const bins = Array.from({ length: 11 }, (_, at) =>
      [2, 16].map((day) => ({ ...event(2027, at + 1, day), summary: 'Bins' })),
    ).flat();
    // One event is over, and folded away.
    const quiet = [event(2026, 12, 1), ...bins];
    draw(quiet);
    expect(area.querySelectorAll('.year-item')).toHaveLength(0);
    const july = () =>
      [...area.querySelectorAll('.year-dates-month')]
        .find((each) => each.textContent!.includes('July'))!
        .getBoundingClientRect().top;
    await scroll(area.scrollTop + july() - 20);
    expect([july(), dates.dayInView()]).toEqual([20, new Date(2027, 6, 1)]);
    dates.leave();
    render(null, area);
    area.scrollTop = 0;
    dates.comesBack();
    draw([...quiet, event(2027, 3, 12), event(2027, 11, 12)]);
    expect(area.querySelectorAll('.year-item')).toHaveLength(2);
    expect(july()).toBe(20);
  });
});

it('keeps the row being read where it is as others come and go above it', async () => {
  draw(EVENTS);
  await scroll(500);
  const before = read();
  draw([...EVENTS, event(2026, 12, 28), event(2027, 1, 12)]);
  expect([titles().slice(0, 3), read()]).toEqual([
    ['2026-12-28', '2027-01-10', '2027-01-12'],
    before,
  ]);
  draw(EVENTS);
  expect(read()).toEqual(before);
});

it('goes on with the next row where the one being read is gone', async () => {
  draw(EVENTS);
  await scroll(500);
  const [title, top] = read();
  const next = titles()[titles().indexOf(title as string) + 1];
  draw(EVENTS.filter(({ summary }) => summary !== title));
  expect(read()).toEqual([next, top]);
});

it('stays at its top where it was read there', () => {
  draw(EVENTS);
  draw([...EVENTS, event(2026, 12, 28)]);
  expect(area.scrollTop).toBe(0);
});

it('brings a day into view, and unfolds what is over for a day among it', () => {
  dates.show(new Date(2027, 4, 15));
  draw(EVENTS);
  expect(read()).toEqual(['2027-05-20', 30]);
  expect(titles()[0]).toBe('2027-01-10');
  dates.show(new Date(2026, 11, 15));
  draw(EVENTS);
  expect(titles()[0]).toBe('2026-12-10');
  expect(read()).toEqual(['2026-12-20', 30]);
});

it('says which day is read once somebody scrolled, and finds the place again later', async () => {
  draw(EVENTS);
  expect(dates.dayInView()).toBeUndefined();
  await scroll(500);
  const before = read();
  expect(dates.dayInView()).toEqual(new Date(`${before[0]}T00:00`));
  dates.leave();
  render(null, area);
  area.scrollTop = 0;
  draw(EVENTS);
  expect(read()).toEqual(before);
});

it('says which day somebody scrolled to, and none that it was brought to or put back at', async () => {
  dates.show(new Date(2027, 4, 15));
  draw(EVENTS);
  await scroll(area.scrollTop);
  expect([area.scrollTop > 0, dates.dayRead]).toEqual([true, undefined]);
  // Rows come in above it, and the list moves by itself.
  draw([...EVENTS, event(2026, 12, 28), event(2027, 1, 12)]);
  await scroll(area.scrollTop);
  expect(dates.dayRead).toBeUndefined();
  await scroll(area.scrollTop + 80);
  expect(dates.dayRead).toEqual(dates.dayInView());
  expect(dates.dayRead).toBeInstanceOf(Date);
  dates.show(new Date(2027, 4, 15));
  expect(dates.dayRead).toBeUndefined();
});

it('keeps the row in its place on the screen as the list grows past the card and scrolls in it', () => {
  // Two months of one row each fit the area of 200px, and the page has scrolled past their top.
  draw([event(2027, 1, 10), event(2027, 2, 10)]);
  const at = () => {
    const row = [...area.querySelectorAll('.year-item')].find(
      (each) => each.querySelector('.year-item-title')!.textContent === '2027-02-10',
    )!;
    return row.getBoundingClientRect().top;
  };
  expect([area.scrollTop, at()]).toEqual([0, 100]);
  draw([event(2027, 1, 10), event(2027, 1, 20), event(2027, 1, 28), event(2027, 2, 10)]);
  expect([area.scrollTop, at()]).toEqual([80, 100]);
});

it('keeps the row in its place as rows wrap anew at another width', async () => {
  let width = 1000;
  vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(() => width);
  draw(EVENTS);
  await scroll(500);
  const [title, top] = read();
  // Every row wraps to two lines, which the list hears of only as it is drawn again.
  rowHeight = 80;
  width = 320;
  await scroll(500);
  draw(EVENTS);
  expect(read()).toEqual([title, top]);
  // And back, as events come in.
  rowHeight = 40;
  width = 1000;
  draw([...EVENTS]);
  expect(read()).toEqual([title, top]);
});

it('keeps its place while the year is loaded anew', async () => {
  draw(EVENTS);
  await scroll(500);
  const before = read();
  dates.forget();
  draw([]);
  area.scrollTop = 0;
  draw(EVENTS);
  expect(read()).toEqual(before);
});

describe('focus', () => {
  const control = (title: string, selector = '.event-button') =>
    [...area.querySelectorAll('.year-item')]
      .find((row) => row.querySelector('.year-item-title')!.textContent === title)
      ?.querySelector<HTMLElement>(selector);
  const active = () => (area.getRootNode() as ShadowRoot).activeElement;
  const without = (title: string) => EVENTS.filter(({ summary }) => summary !== title);

  it('goes to the same control of the next row where its own is gone', () => {
    draw(EVENTS);
    control('2027-02-10', '.year-item-day')!.focus();
    draw(without('2027-02-10'));
    expect(active()).toBe(control('2027-02-20', '.year-item-day'));
    draw(without('2027-02-20'));
    expect(active()).toBe(control('2027-03-10', '.year-item-day'));
  });

  it('goes to what unfolds a row that midnight folded away', () => {
    draw([event(2026, 12, 25), ...EVENTS]);
    control('2026-12-25')!.focus();
    vi.setSystemTime(new Date(2026, 11, 26, 0, 1));
    draw([event(2026, 12, 25), ...EVENTS]);
    expect(active()).toBe(area.querySelector('.year-earlier'));
  });

  it('goes on once the details of a row that is gone have closed', async () => {
    const dialog = document.createElement('dialog');
    const close = document.createElement('button');
    dialog.append(close);
    document.body.append(dialog);
    draw(EVENTS);
    control('2027-02-10')!.focus();
    control('2027-02-10')!.blur();
    await vi.advanceTimersByTimeAsync(100);
    close.focus();
    await vi.advanceTimersByTimeAsync(600);
    draw(without('2027-02-10'));
    expect(document.activeElement).toBe(close);
    close.blur();
    draw(without('2027-02-10'));
    expect(active()).toBe(control('2027-02-20'));
  });

  it('goes to a row where none of the old ones is left, else to what says the year is empty', () => {
    draw(EVENTS);
    control('2027-02-10')!.focus();
    draw([event(2027, 6, 1)]);
    expect(active()).toBe(control('2027-06-01'));
    draw([]);
    expect(active()).toBe(area.querySelector('.year-dates-says'));
  });

  it('leaves what unfolds the past for the first row, once nothing is over', () => {
    draw([event(2026, 12, 2), ...EVENTS]);
    area.querySelector<HTMLElement>('.year-earlier')!.focus();
    draw(EVENTS.slice(2));
    expect(active()).toBe(control('2027-01-10'));
  });

  it('is not taken back later from a reader who had left before the row went', async () => {
    const field = document.createElement('input');
    document.body.append(field);
    draw(EVENTS);
    control('2027-02-10')!.focus();
    field.focus();
    draw(without('2027-02-10'));
    await vi.advanceTimersByTimeAsync(600);
    field.blur();
    draw([...without('2027-02-10'), event(2027, 5, 1)]);
    expect(active()).toBeNull();
  });

  it('is never taken from anything else', async () => {
    const other = document.createElement('button');
    document.body.append(other);
    draw(EVENTS);
    control('2027-02-10')!.focus();
    other.focus();
    draw(without('2027-02-10'));
    expect(document.activeElement).toBe(other);
    await vi.advanceTimersByTimeAsync(600);
    // Nor given to a row once nothing has it, by a press on the page.
    draw(EVENTS);
    control('2027-02-10')!.focus();
    control('2027-02-10')!.blur();
    await vi.advanceTimersByTimeAsync(600);
    draw(without('2027-02-10'));
    expect(active()).toBeNull();
  });
});

describe('the way back from a day', () => {
  const rowOf = (title: string) =>
    [...area.querySelectorAll<HTMLElement>('.year-item')].find(
      (row) => row.querySelector('.year-item-title')!.textContent === title,
    )!;
  /** Opens a row's day, which is drawn in the list's place, and scrolls that. */
  const open = (title?: string) => {
    dates.opens(title === undefined ? undefined : rowOf(title));
    render(null, area);
    area.scrollTop = 0;
  };
  const back = (day: Date) =>
    dates
      .buttonFor(day)
      ?.closest('.year-item')
      ?.querySelector('.year-item-title')!
      .textContent!.split(', ')
      .pop();

  it('leaves the row where it was, whatever came in above it', async () => {
    draw(EVENTS);
    await scroll(500);
    const [title, top] = read();
    open(title as string);
    draw([...EVENTS, event(2026, 12, 28), event(2027, 1, 12), event(2027, 1, 13)]);
    expect(rowOf(title as string).getBoundingClientRect().top).toBe(top);
    draw(EVENTS);
    // The same events again are not worked out anew.
    open(title as string);
    draw(EVENTS);
    expect(rowOf(title as string).getBoundingClientRect().top).toBe(top);
  });

  it('leads to the row pressed, or the next one where that is gone, for one opening', () => {
    const same = ['A', 'B', 'C', 'D'].map((summary) => ({ ...event(2027, 1, 10), summary }));
    const day = new Date(2027, 0, 10);
    draw(same);
    open('C');
    draw(same);
    expect(back(day)).toBe('C');
    draw(same.filter(({ summary }) => summary !== 'C'));
    expect(back(day)).toBe('D');
    // One a search opened knows nothing of it.
    draw(same);
    open();
    draw(same);
    expect(back(day)).toBe('A');
  });

  it('leads to a row of the day itself, and to one that only opens another day last', () => {
    vi.setSystemTime(new Date(2026, 11, 26, 10));
    const course = { ...event(2026, 12, 24), end: { date: '2026-12-31' }, summary: 'Course' };
    const weekdays = {
      ...config,
      entities: [{ entity: 'calendar.family', days_of_week: 'weekdays' }, 'calendar.halls'],
    } as Config;
    const concert = { ...event(2026, 12, 26), summary: 'Concert', _entityId: 'calendar.halls' };
    const lunch = { ...event(2026, 12, 28), summary: 'Lunch', _entityId: 'calendar.halls' };
    const backs = () => [26, 28].map((at) => back(new Date(2026, 11, at)));
    draw([course as CalendarEventData, concert, lunch], 0, weekdays);
    expect(backs()).toEqual(['Concert', 'Lunch']);
    draw([course as CalendarEventData, concert], 0, weekdays);
    expect(titles().map((each) => each!.split(', ')[1])).toEqual(['Course', 'Concert']);
    expect(backs()).toEqual(['Concert', 'Course']);
  });
});
