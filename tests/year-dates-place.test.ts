/**
 * Where a reader is in a year's list (`src/year/dates.ts`): what opens it, and what keeps the row
 * being read in its place while others come and go. Rows are 40px and names of months 30px here, in
 * an events area of 200px.
 */

import { render } from 'lit';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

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

const draw = (events: ReadonlyArray<CalendarEventData>, turned = 0) => {
  render(
    dates.draw({
      months: yearMonths('current', NOW, turned),
      events: processEvents([...events], config),
      config,
      name: 'A year',
      loading: false,
      failed: false,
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
    root: () => root,
    requestUpdate: () => undefined,
  });
  const boxes = () => [...area.querySelectorAll('.year-earlier, .year-dates-name, .year-item')];
  const heightOf = (box: Element) => (box.classList.contains('year-dates-name') ? 30 : 40);
  const heights = (all: Element[]) => all.reduce((sum, box) => sum + heightOf(box), 0);
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return heightOf(this);
  });
  vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (this: Element) {
    if (this === area) return new DOMRect(0, 0, 300, 200);
    const all = boxes();
    const at = all.indexOf(this);
    return new DOMRect(0, heights(all.slice(0, Math.max(0, at))) - area.scrollTop, 300, 40);
  });
  Object.defineProperties(area, {
    clientHeight: { get: () => 200 },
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
