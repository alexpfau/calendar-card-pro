/**
 * A small month whose list beside it runs on without an end (backlog item 776): the months on either
 * side are loaded as a reader comes near them, the weeks follow the day being read, and the page of the
 * card goes along at rest.
 * The page and its sizes are `month-run-lab.ts`'s; `month-run-weeks.test.ts` has the weeks by hand and
 * over the list.
 */
import { describe, expect, it, vi } from 'vitest';

import { CHORES } from './helpers/dock-month';
import {
  $,
  CONFIG,
  type CardUnderTest,
  REST,
  cellOf,
  cells,
  dayOf,
  eventsFrom,
  finger,
  hass,
  key,
  keyOf,
  lab,
  list,
  mount,
  press,
  read,
  scroll,
  seen,
  setUpLab,
  settle,
  turn,
  words,
} from './helpers/month-run-lab';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { TIMING } from '../src/config/constants';
import type * as Types from '../src/config/types';
import { weeksLack } from '../src/rendering/month';
import { TURN } from '../src/rendering/sheet-slide';
import * as EventUtils from '../src/utils/events';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

setUpLab();

describe('a list read on past the month', () => {
  it('takes the month along a week at a time, and names the month of the day read', async () => {
    const card = await mount();
    expect(seen(card)).toEqual(['November 2026', '2026-11-18', '2026-10-26']);
    await read(card, '2026-11-19', '2026-11-22');
    // The fourth week stands still, and past it each week read moves the month by one.
    expect(seen(card)).toEqual(['November 2026', '2026-11-22', '2026-10-26']);
    await read(card, '2026-11-23', '2026-11-30');
    expect(seen(card)).toEqual(['November 2026', '2026-11-30', '2026-11-09']);
    await read(card, '2026-12-01', '2026-12-07');
    expect(seen(card)).toEqual(['December 2026', '2026-12-07', '2026-11-16']);
    expect($(card, '.month-container').getAttribute('aria-label')).toBe('December 2026');
    // The days of every other month stand back from it.
    const back = cells(card, '.other-month').map((cell) => keyOf(cell).slice(0, 7));
    expect(back).toHaveLength(cells(card).length - 31);
    expect(back).not.toContain('2026-12');
  });

  it('asks for a month once, as the page it is, and for no more as the page goes along', async () => {
    const card = await mount();
    // Twelve days from the end of what the page holds, nobody having scrolled.
    expect(lab.asked).toEqual(['2026-10-26']);
    scroll(card, '2026-11-19');
    await settle(card);
    // The one ahead first.
    expect(lab.asked).toEqual(['2026-10-26', '2026-11-30', '2026-09-28']);
    // Drawn once the reader rests, as nobody is about to see it.
    expect(words(dayOf(card, '2026-12-20'))).not.toContain('Swim');
    await settle(card, REST);
    expect(words(dayOf(card, '2026-12-20'))).toContain('Swim 2026-12-20');

    await read(card, '2026-11-20', '2026-12-04');
    expect(card._pages.pageShown).toBeNull();
    await settle(card, REST);
    expect(card._pages.pageShown).toBe('2026-12-01');
    // January, which December has beside it now.
    expect(lab.asked).toEqual(['2026-10-26', '2026-11-30', '2026-09-28', '2026-12-28']);
    expect(seen(card)).toEqual(['December 2026', '2026-12-04', '2026-11-09']);
    await turn(card, 'next');
    expect(seen(card)[0]).toBe('January 2027');
    // And the one a further turn leads to.
    expect(lab.asked.slice(4)).toEqual(['2027-02-01']);
  });

  it('holds the next month near the end of its own, though nobody has scrolled', async () => {
    vi.setSystemTime(new Date('2026-11-27T10:00:00Z'));
    await mount();
    expect(lab.asked).toEqual(['2026-10-26', '2026-11-30']);
  });

  it('holds it as well where its own events were at hand, and nothing draws the card again', async () => {
    vi.setSystemTime(new Date('2026-11-27T10:00:00Z'));
    const first = await mount({ scroll: 'off' });
    expect(lab.asked).toEqual(['2026-10-26']);
    first.remove();
    lab.widths = [];
    await mount();
    expect(lab.asked).toEqual(['2026-10-26', '2026-11-30']);
  });

  it('never says a day is free before its month has come, and stays with the reader as it does', async () => {
    const card = await mount();
    let answer = () => {};
    lab.gate = new Promise((resolve) => (answer = resolve));
    scroll(card, '2026-11-19');
    await settle(card);
    expect(
      words(dayOf(card, '2026-10-20').querySelector('.month-day-list-rows, .month-day-list')),
    ).not.toContain('No events');
    expect(words(dayOf(card, '2026-10-20'))).toContain('Loading calendar events...');
    expect(cellOf(card, '2026-10-20').getAttribute('aria-label')).toBe('Tuesday, October 20, 2026');
    // Eleven days up, past what the page holds, two thirds into a day still to come.
    scroll(card, '2026-10-20', 60);
    await settle(card, REST);
    // Its month isn't here, so the page waits.
    expect(card._pages.pageShown).toBeNull();
    const at = list(card).scrollTop;
    const below = dayOf(card, '2026-10-21').offsetTop - at;
    lab.dayPx = (day) => (day < '2026-10-26' ? 250 : 100);
    answer();
    await settle(card, REST);
    expect(words(dayOf(card, '2026-10-20'))).toContain('Swim 2026-10-20');
    // What stood under the reader stands there still, and nothing was scrolled for it.
    expect(dayOf(card, '2026-10-21').offsetTop - list(card).scrollTop).toBe(below);
    expect(list(card).scrollTop).toBe(at);
    expect(card._pages.pageShown).toBe('2026-10-01');
  });
});

it('goes back to its start day and weeks as `idle_return` brings the card home', async () => {
  for (const day of ['2026-11-29']) {
    const card = await mount();
    scroll(card, day);
    await settle(card, REST);
    expect(seen(card)[1]).toBe(day);
    // As `_returnToStart` does; going home alone turns no page where the card is there.
    card._pages.goToPage(null);
    card._month.monthToStart();
    card.requestUpdate();
    await settle(card, REST);
    expect(seen(card)).toEqual(['November 2026', '2026-11-18', '2026-10-26']);
    expect(list(card).scrollTop).toBe(dayOf(card, '2026-11-18').offsetTop);
  }
});

it('slides the heading the way the reader goes, and leaves out the number of the week it opens on', async () => {
  const slides: string[] = [];
  const animate = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');
  Element.prototype.animate = function (this: Element, frames: unknown) {
    if (this.matches('.toolbar-month-text')) {
      slides.push((frames as [{ transform: string }])[0].transform);
    }
    return { cancel: () => {} } as Animation;
  };
  const card = await mount({}, 900, {
    show_week_numbers: 'iso',
    show_current_week_number: false,
  });
  const numbers = () =>
    [...card.shadowRoot!.querySelectorAll('.month-track .month-week')]
      .filter((week) => !words(week.querySelector('.month-week-number')))
      .map((week) => keyOf(week.querySelector('.month-day')!));
  expect(numbers()).toEqual(['2026-10-26']);
  scroll(card, '2026-11-19');
  await settle(card, REST);
  expect(slides).toEqual([]);
  // On the way already, and not a second time with the draw once the reader rests.
  scroll(card, '2026-12-01');
  await settle(card, 100);
  expect(slides).toEqual(['translateY(0.8em)']);
  await settle(card, REST);
  scroll(card, '2026-11-30');
  await settle(card, REST);
  expect(slides).toEqual(['translateY(0.8em)', 'translateY(-0.8em)']);
  expect(numbers()).toEqual(['2026-10-26']);
  if (animate) Object.defineProperty(Element.prototype, 'animate', animate);
  else Reflect.deleteProperty(Element.prototype, 'animate');
});

describe('the month after it was sent somewhere', () => {
  it('has its 1st on top, and moves nothing with the first scroll', async () => {
    const card = await mount();
    await turn(card, 'next');
    expect(seen(card)).toEqual(['December 2026', '2026-12-01', '2026-11-30']);
    await read(card, '2026-12-01', '2026-12-06');
    expect(seen(card)).toEqual(['December 2026', '2026-12-06', '2026-11-30']);
    // Back over its start, two weeks at a time until the week read is among the middle ones.
    await read(card, '2026-12-05', '2026-11-29');
    expect(seen(card)[2]).toBe('2026-11-16');
    await read(card, '2026-11-28', '2026-11-22');
    expect(seen(card)[2]).toBe('2026-11-02');
  });

  it('comes home from anywhere in its own month, and back from the next before the page went along', async () => {
    const card = await mount();
    scroll(card, '2026-11-29');
    await settle(card, REST);
    await turn(card, 'home');
    expect(seen(card)).toEqual(['November 2026', '2026-11-18', '2026-10-26']);

    scroll(card, '2026-12-02');
    await settle(card, 16);
    expect(card._pages.pageShown).toBeNull();
    await turn(card, 'previous');
    expect(seen(card)).toEqual(['November 2026', '2026-11-18', '2026-10-26']);
  });

  it('never moves under a press, not even on another month’s day', async () => {
    const card = await mount();
    await press(card, '2026-12-05');
    expect(seen(card)).toEqual(['December 2026', '2026-12-05', '2026-10-26']);
    expect(list(card).scrollTop).toBe(dayOf(card, '2026-12-05').offsetTop);
    await settle(card, REST);
    expect(card._pages.pageShown).toBe('2026-12-01');
    expect(seen(card)).toEqual(['December 2026', '2026-12-05', '2026-10-26']);
    // Read on from there it follows, two weeks for the first and one for the next.
    await read(card, '2026-12-06', '2026-12-07');
    expect(seen(card)[2]).toBe('2026-11-09');
  });
});

describe('a scroll past the first day drawn', () => {
  /** The day at the top of the list, where one is there. */
  const top = (card: CardUnderTest) => {
    const at = list(card).scrollTop;
    return [...list(card).querySelectorAll<HTMLElement>('[data-day]')].find(
      (day) => day.offsetTop <= at && at < day.offsetTop + lab.dayPx(day.dataset.day!),
    )?.dataset.day;
  };
  const jump = async (card: CardUnderTest, by: number) => {
    const at = dayOf(card, '2026-10-01').offsetTop - by;
    list(card).scrollTop = at;
    list(card).dispatchEvent(new Event('scroll'));
    await settle(card);
    return at;
  };

  it('is the day as far back, drawn there with nothing scrolled for it', async () => {
    const card = await mount();
    const at = await jump(card, 9_000);
    // Ninety days before October 1.
    expect([top(card), list(card).scrollTop]).toEqual(['2026-07-03', at]);
    expect(seen(card)).toEqual(['July 2026', '2026-07-03', '2026-06-15']);
    // And from there on as ever.
    scroll(card, '2026-06-28');
    await settle(card, REST);
    expect([top(card), card._pages.pageShown]).toEqual(['2026-06-28', '2026-06-01']);
  });

  it('leaves what is still in view where it is, whatever stands above it', async () => {
    const card = await mount();
    lab.dayPx = (day) => (day < '2026-10-01' ? 170 : 100);
    const at = await jump(card, 250);
    expect(dayOf(card, '2026-10-01').offsetTop - at).toBe(250);
    expect(list(card).scrollTop).toBe(at);
    expect(top(card)).toBe('2026-09-29');
    expect(seen(card)[1]).toBe('2026-09-29');
  });

  it('has room for the next once it is at rest, but never under a finger', async () => {
    const card = await mount();
    const lead = () =>
      parseFloat(list(card).style.getPropertyValue('--calendar-card-month-days-lead'));
    finger(list(card), 'touchstart', 1);
    await jump(card, 30_000);
    await settle(card, REST);
    const day = top(card);
    expect([lead() < 20_000, day]).toEqual([true, '2025-12-05']);
    const within = list(card).scrollTop - dayOf(card, day!).offsetTop;
    finger(list(card), 'touchend', 1);
    list(card).scrollTop += 110;
    list(card).dispatchEvent(new Event('scroll'));
    await settle(card, REST);
    expect([lead(), top(card)]).toEqual([40_000, '2025-12-06']);
    expect(list(card).scrollTop - dayOf(card, day!).offsetTop).toBe(within + 110);
  });

  it('is drawn at the browser’s own start under a finger too, with nothing scrolled for it', async () => {
    const card = await mount();
    const box = list(card);
    let at = box.scrollTop;
    const written = vi.fn();
    Object.defineProperty(box, 'scrollTop', {
      configurable: true,
      get: () => at,
      set: (px: number) => {
        written(px);
        at = px;
      },
    });
    // On a day that has left the list by the time the finger does.
    const under = dayOf(card, '2026-11-18');
    finger(under, 'touchstart', 1);
    at = 0;
    box.dispatchEvent(new Event('scroll'));
    await settle(card, REST);
    const day = top(card)!;
    expect(day < '2025-10-01').toBe(true);
    expect(written).not.toHaveBeenCalled();
    const within = Math.abs(dayOf(card, day).offsetTop);
    expect(under.isConnected).toBe(false);
    // Lifted, it is scrolled to where the same day has room above it again.
    finger(under, 'touchend', 1);
    await settle(card, REST);
    expect(written).toHaveBeenCalledOnce();
    expect([top(card), at - dayOf(card, day).offsetTop]).toEqual([day, within]);
    expect(box.style.getPropertyValue('--calendar-card-month-days-lead')).toBe('40000px');
  });

  it('is evened once no finger that came onto the list is left, and by no list but its own', async () => {
    const card = await mount();
    const lead = () =>
      parseFloat(list(card).style.getPropertyValue('--calendar-card-month-days-lead'));
    const heading = dayOf(card, '2026-11-18');
    // Two on one row, of which one goes, then another elsewhere on the screen, which stays.
    finger(heading, 'touchstart', 1);
    finger(heading, 'touchstart', 2);
    await jump(card, 30_000);
    finger(heading, 'touchend', 1);
    await settle(card, REST);
    expect(lead()).toBeLessThan(20_000);
    finger(document.body, 'touchstart', 3);
    finger(heading, 'touchend', 2);
    await settle(card, REST);
    expect(lead()).toBe(40_000);

    // One that lifts from a list gone meanwhile does nothing to the next.
    const old = dayOf(card, seen(card)[1]!);
    finger(old, 'touchstart', 4);
    for (const width of [500, 900]) {
      for (const heard of lab.widths) heard(width);
      await settle(card, REST);
    }
    expect(list(card).contains(old)).toBe(false);
    const days = [...list(card).querySelectorAll<HTMLElement>('[data-day]')];
    const other = days.find((day) => day !== old)!;
    finger(other, 'touchstart', 5);
    list(card).scrollTop = days[0].offsetTop - 30_000;
    list(card).dispatchEvent(new Event('scroll'));
    await settle(card, REST);
    finger(old, 'touchend', 4);
    await settle(card, REST);
    expect(lead()).toBeLessThan(20_000);
    finger(other, 'touchcancel', 5);
    await settle(card, REST);
    expect(lead()).toBe(40_000);
  });

  it('goes by Home and End to the ends of the month read, and on to the next', async () => {
    const card = await mount();
    dayOf(card, '2026-11-18').querySelector<HTMLElement>('.month-days-back')!.focus();
    const went: Array<string | undefined> = [];
    // Only a list's height below what is drawn can come to the top.
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get(this: HTMLElement) {
        const days = this.querySelectorAll<HTMLElement>('.month-days-day');
        return days.length > 0 ? days[days.length - 1].offsetTop + 100 : 0;
      },
    });
    for (const name of ['Home', 'Home', 'End', 'End']) {
      await key(card, name);
      const box = list(card);
      box.scrollTop = Math.min(box.scrollTop, box.scrollHeight - box.clientHeight);
      box.dispatchEvent(new Event('scroll'));
      await settle(card, REST);
      went.push(top(card));
    }
    expect(went).toEqual(['2026-11-01', '2026-10-01', '2026-10-31', '2026-11-30']);
  });
});

it('stays on the day read as it grows taller than what is left under that', async () => {
  const card = await mount();
  scroll(card, '2026-11-20', 30);
  await settle(card, REST);
  const box = list(card);
  const days = box.querySelectorAll<HTMLElement>('.month-days-day');
  const last = days[days.length - 1];
  const under = last.offsetTop - box.scrollTop;
  // As a browser has it: never scrolled past the end, and moved up at once where that comes nearer.
  const room = () =>
    Math.max(100, parseFloat(box.style.getPropertyValue('--calendar-card-month-days-room')) || 0);
  let [height, at] = [448, box.scrollTop];
  Object.defineProperties(box, {
    clientHeight: { get: () => height },
    scrollHeight: { get: () => last.offsetTop + room() },
    scrollTop: {
      get: () => (at = Math.min(at, last.offsetTop + room() - height)),
      set: (to: number) => void (at = to),
    },
  });
  card.requestUpdate();
  await settle(card);
  height = under + 500;
  box.dispatchEvent(new Event('scroll'));
  await settle(card, REST);
  expect(box.scrollTop - dayOf(card, '2026-11-20').offsetTop).toBe(30);
});

it('goes back from a day’s first event to what stands by its name with nothing scrolled for it', async () => {
  const card = await mount({}, 900, { event_tap_action: { action: 'more-info' } });
  scroll(card, '2026-11-20', 30);
  await settle(card, REST);
  const day = dayOf(card, '2026-11-20');
  const back = day.querySelector<HTMLElement>('.month-days-back')!;
  const name = day.querySelector<HTMLElement>('.day-add-button')!;
  day.querySelector<HTMLElement>('.event-interactive')!.focus();
  for (const target of [back, name]) {
    const focus = vi.spyOn(target, 'focus');
    const ev = new KeyboardEvent('keydown', {
      key: 'Tab',
      shiftKey: true,
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    card.shadowRoot!.activeElement!.dispatchEvent(ev);
    expect([ev.defaultPrevented, focus.mock.calls]).toEqual([true, [[{ preventScroll: true }]]]);
  }
});

describe('where a reader stands, for another layout', () => {
  it('is a day scrolled to and the item under its name, and is found again', async () => {
    const card = await mount();
    expect(card._month.dayRead()).toBeNull();
    scroll(card, '2026-11-20', 30);
    await settle(card, REST);
    const read = card._month.dayRead()!;
    expect(keyOf({ calendarCardMonthCell: read.day.getTime() } as unknown as Element)).toBe(
      '2026-11-20',
    );
    const rects = vi.spyOn(Element.prototype, 'getBoundingClientRect');
    const items = [...list(card).querySelectorAll('.event-interactive')];
    const at = new Map(items.map((item, index) => [item, (index - 50) * 70]));
    rects.mockImplementation(function (this: Element) {
      const top = at.get(this) ?? 0;
      return { top, bottom: top + (at.has(this) ? 60 : 600) } as DOMRect;
    });
    // Under a name of 40 px.
    const item = card._month.dayRead()!.item!;
    expect(at.get(item)).toBe(70);
    const from = list(card).scrollTop;
    card._month.bringItem(item);
    expect(list(card).scrollTop).toBe(from + 30);
    list(card).dispatchEvent(new Event('scroll'));
    card.requestUpdate();
    await settle(card, REST);
    expect([list(card).scrollTop, seen(card)[1]]).toEqual([from + 30, '2026-11-20']);

    // Nor is one brought up read, where the day was chosen.
    await press(card, '2026-11-24');
    expect(card._month.dayRead()).toBeNull();
    card._month.bringItem(item);
    list(card).dispatchEvent(new Event('scroll'));
    expect(card._month.dayRead()).toBeNull();
  });
});

describe('a day read in the list, through another layout', () => {
  type Reads = CardUnderTest & {
    readonly effectiveView: string;
    openOn(day: null, heading: undefined, opened: boolean, read: unknown): void;
    readonly _reading: { readonly row: { readonly day: string } | null };
    readonly _switcher: { chooseLayout(view: string): void };
    readonly _month: { monthSelectedDay(): Date };
  };
  // A List as tall as its days, which has pages.
  const agenda = { mode: 'list', card_height: 'auto' };
  const both = { views: ['month', 'agenda'], agenda, days_to_show: 7 };
  const show = async (card: CardUnderTest, view: string) => {
    (card as Reads)._switcher.chooseLayout(view);
    await settle(card, REST);
    expect((card as Reads).effectiveView).toBe(view);
  };
  const reads = (card: CardUnderTest) => (card as Reads)._reading.row?.day;
  const stands = (card: CardUnderTest) => (card as Reads)._month.monthSelectedDay().toISOString();

  it('goes along with its item, which stands under its day’s name again', async () => {
    // On the day before as well, and first on both.
    lab.ben = [{ summary: 'Trip', start: { date: '2026-11-23' }, end: { date: '2026-11-26' } }];
    const calendars = ['calendar.ben', 'calendar.anna'];
    const card = await mount({}, 900, {
      ...both,
      profiles: [{ id: 'anna', name: 'Anna', calendars }],
    });
    // An event of a day of the list starts 45 px into it, under a name of 40 px.
    const rects = vi.mocked(Element.prototype.getBoundingClientRect);
    const box = rects.getMockImplementation()!;
    rects.mockImplementation(function (this: Element) {
      const day = this.closest<HTMLElement>('.month-days-day');
      if (!day || !this.matches('.event-interactive')) return box.call(this);
      const top = day.offsetTop + 45 - day.closest('.month-days')!.scrollTop;
      return { top, bottom: top + 50, height: 50, width: 300, left: 0, right: 300 } as DOMRect;
    });
    scroll(card, '2026-11-24', 2);
    await settle(card, REST);
    expect(reads(card)).toBe('2026-11-24');
    await show(card, 'list');
    // The page it is on holds the day, so today stays on it.
    expect([reads(card), card._pages.pageShown]).toEqual(['2026-11-24', null]);
    const read = (card as Reads)._reading.row;
    await show(card, 'month');
    // To the pixel where it stood.
    expect(list(card).scrollTop).toBe(dayOf(card, '2026-11-24').offsetTop + 2);
    expect(reads(card)).toBe('2026-11-24');

    // A list that never stood anywhere has it right under the day's name, which is no reading.
    const full = document.createElement('calendar-card-pro-dev') as unknown as Reads;
    full.setConfig({
      ...CONFIG,
      ...both,
      month: { mode: 'day_list' },
      profiles: [{ id: 'anna', name: 'Anna', calendars }],
    });
    full.hass = hass();
    full.openOn(null, undefined, false, read);
    document.body.appendChild(full);
    await settle(full);
    for (const heard of lab.widths) heard(900);
    await settle(full, REST);
    expect(list(full).scrollTop).toBe(dayOf(full, '2026-11-24').offsetTop + 5);
    expect(full._month.dayRead()).toBeNull();
    expect(reads(full)).toBe('2026-11-24');
  });

  it('is the one the way back leads to, whatever weeks were browsed to', async () => {
    const card = await mount({}, 900, both);
    scroll(card, '2026-11-24');
    await settle(card, REST);
    const track = $(card, '.month-track');
    track.scrollTop += 500;
    track.dispatchEvent(new Event('scroll'));
    await settle(card, REST);
    expect($(card, '.month-return')).not.toBeNull();
    expect([reads(card), stands(card).slice(0, 10)]).toEqual(['2026-11-24', '2026-11-24']);
    await show(card, 'list');
    expect(reads(card)).toBe('2026-11-24');
    await show(card, 'month');
    expect([$(card, '.month-return'), stands(card).slice(0, 10)]).toEqual([null, '2026-11-24']);
  });
});

describe('what a screen reader is told of the weeks', () => {
  const heard = (card: CardUnderTest) =>
    [...card.shadowRoot!.querySelectorAll('.month-track .month-week:not([aria-hidden])')].map(
      (week) => keyOf(week.querySelector('.month-day')!),
    );
  const range = (card: CardUnderTest) => {
    const text = $(card, '.toolbar-range-text');
    return [words(text), text.getAttribute('aria-live')];
  };

  it('is the six in view, and their dates once the reader rests, unannounced', async () => {
    const card = await mount();
    expect([heard(card).length, heard(card)[0]]).toEqual([6, '2026-10-26']);
    const [before] = range(card);
    await read(card, '2026-11-19', '2026-12-08');
    expect([heard(card).length, heard(card)[0]]).toEqual([6, '2026-11-16']);
    // The words stand while the reader goes on.
    expect(range(card)).toEqual([before, 'polite']);
    const said: Array<string | null> = [];
    const live = new MutationObserver(() =>
      said.push($(card, '.toolbar-range-text').getAttribute('aria-live')),
    );
    live.observe($(card, '.toolbar-range-text'), { characterData: true, subtree: true });
    await settle(card, REST);
    // Off until well after the frame that drew them, by which a browser goes.
    expect(range(card)).toEqual(['Nov 16 – Dec 27', 'off']);
    live.disconnect();
    expect(new Set(said)).toEqual(new Set(['off']));
    await settle(card, TIMING.DATES_UNSAID);
    expect(range(card)).toEqual(['Nov 16 – Dec 27', 'polite']);

    await turn(card, 'home', REST + TURN.ms + TIMING.READING_SETTLED);
    expect([heard(card)[0], range(card)[0]]).toEqual(['2026-10-26', before]);
  });

  it('keeps the week with focus until focus has left it', async () => {
    const card = await mount();
    cellOf(card, '2026-10-28').focus();
    await read(card, '2026-11-19', '2026-12-08');
    expect(heard(card)[0]).toBe('2026-10-26');
    cellOf(card, '2026-10-28').blur();
    await settle(card, REST);
    expect([heard(card).length, heard(card)[0]]).toEqual([6, '2026-11-16']);
  });

  it('is never left without focus as a month goes that held it', async () => {
    const card = await mount();
    const back = dayOf(card, '2026-11-25').querySelector<HTMLElement>('.month-days-back')!;
    back.focus();
    scroll(card, '2026-12-30');
    await settle(card, REST);
    scroll(card, '2027-01-30');
    await settle(card, REST);
    expect(back.isConnected).toBe(false);
    const focused = card.shadowRoot!.activeElement!;
    expect(focused.matches('.month-days-back')).toBe(true);
    expect(focused.closest<HTMLElement>('[data-day]')!.dataset.day).toBe('2027-01-30');
  });
});

describe('the keyboard in the weeks', () => {
  it('goes on past those in view, which follow it, and back to the day read', async () => {
    const card = await mount();
    cellOf(card, '2026-11-18').focus();
    // The browser would scroll the weeks' box to the day, off its whole weeks.
    const focus = vi.spyOn(HTMLElement.prototype, 'focus');
    for (let week = 0; week < 5; week += 1) await key(card, 'ArrowDown');
    expect(keyOf(card.shadowRoot!.activeElement!)).toBe('2026-12-23');
    expect(seen(card)).toEqual(['December 2026', '2026-11-18', '2026-11-16']);
    expect(focus.mock.calls.every(([options]) => options?.preventScroll)).toBe(true);
    await key(card, 'Escape');
    expect(keyOf(card.shadowRoot!.activeElement!)).toBe('2026-11-18');
  });

  it('holds the weeks where they are while it is on one of their days', async () => {
    const card = await mount();
    const cell = cellOf(card, '2026-11-18');
    cell.focus();
    const matches = cell.matches.bind(cell);
    vi.spyOn(cell, 'matches').mockImplementation(
      (selector) => selector === ':focus-visible' || matches(selector),
    );
    await read(card, '2026-11-19', '2026-12-10');
    expect(seen(card).slice(1)).toEqual(['2026-12-10', '2026-10-26']);
    cell.blur();
    await read(card, '2026-12-11', '2026-12-14');
    expect(seen(card).slice(1)).toEqual(['2026-12-14', '2026-11-23']);
  });
});

it('ends with its page on a card that turns none, whose month stands still', async () => {
  vi.setSystemTime(new Date('2026-11-27T10:00:00Z'));
  for (const toolbar of [{ show: true, navigation: false }, { show: false }]) {
    document.body.replaceChildren();
    localStorage.clear();
    EventUtils.clearPageStore();
    lab.widths = [];
    lab.asked = [];
    const card = await mount({}, 900, { toolbar });
    const days = [...list(card).querySelectorAll<HTMLElement>('[data-day]')];
    expect(days.map((day) => day.dataset.day)).toHaveLength(42);
    expect([days[0].dataset.day, days[41].dataset.day]).toEqual(['2026-10-26', '2026-12-06']);
    expect(cells(card)).toHaveLength(42);
    const month = () => [
      $(card, '.month-container').getAttribute('aria-label'),
      cells(card, '.other-month').length,
      seen(card)[2],
    ];
    const was = month();
    expect(was).toEqual(['November 2026', 12, '2026-10-26']);

    await read(card, '2026-11-28', '2026-12-06');
    await settle(card, REST);
    expect(seen(card)[1]).toBe('2026-12-06');
    expect([month(), card._pages.pageShown, lab.asked]).toEqual([was, null, ['2026-10-26']]);
    // Nothing above its first day, which is read at the very start, and the last can come to the top.
    list(card).scrollTop = 0;
    list(card).dispatchEvent(new Event('scroll'));
    expect(seen(card)[1]).toBe('2026-10-26');
    expect(dayOf(card, '2026-10-26').offsetTop).toBe(0);
    expect(list(card).style.getPropertyValue('--calendar-card-month-days-room')).toBe('600px');

    // The keyboard stops at its last week as well.
    await settle(card, REST);
    cellOf(card, '2026-12-02').focus();
    await key(card, 'ArrowDown');
    expect(keyOf(card.shadowRoot!.activeElement!)).toBe('2026-12-02');
    expect(month()).toEqual(was);
  }
});

it('keeps the place in a list that ends as a day above grows or shrinks', async () => {
  const card = await mount({}, 900, { toolbar: { show: true, navigation: false } });
  scroll(card, '2026-11-20', 30);
  await settle(card, REST);
  for (const px of [180, 40]) {
    lab.dayPx = (day) => (day === '2026-11-02' ? px : 100);
    card.requestUpdate();
    await settle(card);
    expect(list(card).scrollTop - dayOf(card, '2026-11-20').offsetTop).toBe(30);
    expect(dayOf(card, '2026-10-26').offsetTop).toBe(0);
  }
});

describe('a month held beside the page', () => {
  it('is asked for again past the cache by a refresh, and drawn anew', async () => {
    const card = await mount();
    scroll(card, '2026-11-19');
    await settle(card);
    lab.title = 'Piano';
    lab.asked = [];
    await card.refreshEvents();
    await settle(card);
    expect(lab.asked.sort()).toEqual(['2026-09-28', '2026-10-26', '2026-11-30']);
    expect(words(dayOf(card, '2026-12-20'))).toContain('Piano 2026-12-20');

    // A month further on, those around that one, and no longer October.
    scroll(card, '2026-12-02');
    await settle(card, REST);
    lab.asked = [];
    await card.refreshEvents();
    await settle(card);
    expect(lab.asked.sort()).toEqual(['2026-10-26', '2026-11-30', '2026-12-28']);
  });

  it('lists its to-dos among its events, in the weeks as well', async () => {
    const fake = fakeTodoHass({ lists: { [CHORES]: '1' } });
    const base = hass();
    lab.given = { ...base, ...fake.hass, states: { ...base.states, ...fake.hass.states } };
    lab.given = { ...lab.given, locale: base.locale, language: 'en', callApi: base.callApi };
    const card = await mount({}, 900, {
      profiles: [{ ...CONFIG.profiles[0], todo_lists: [CHORES] }],
    });
    fake.push(CHORES, [pushed('1', 'Buy milk', { due: '2026-12-20' })]);
    scroll(card, '2026-11-19');
    await settle(card, REST);
    expect(words(dayOf(card, '2026-12-20'))).toContain('Buy milk');
    // November's last week in view and those drawn after it hold the 20th of December.
    expect(cellOf(card, '2026-12-20').getAttribute('aria-label')).toContain('1 to-do');
  });

  /** A list read on by whole months, while nothing answers. */
  const unanswered = async () => {
    const card = await mount();
    let answer = () => {};
    lab.gate = new Promise((resolve) => (answer = resolve));
    lab.asked = [];
    return {
      card,
      month: async (after: number) => {
        const days = [...list(card).querySelectorAll<HTMLElement>('[data-day]')];
        scroll(card, days[days.length - 1].dataset.day!);
        await settle(card, after);
      },
      answer: async () => {
        answer();
        lab.gate = null;
        await settle(card, REST);
      },
    };
  };

  it('is asked for as others come, but at once where a reader rests', async () => {
    const { card, month, answer } = await unanswered();
    // Past four months without a stop: the first two of them alone.
    for (let each = 0; each < 4; each += 1) await month(16);
    expect(lab.asked).toEqual(['2026-11-30', '2026-12-28']);
    // The one rested on, though nothing has answered yet.
    await settle(card, REST);
    expect(lab.asked.slice(2)).toEqual(['2027-03-01']);
    const day = seen(card)[1]!;
    await answer();
    expect(words(dayOf(card, day))).toContain(`Swim ${day}`);
    // Then those on either side of it.
    expect(lab.asked.slice(3).sort()).toEqual(['2027-02-01', '2027-03-29']);
  });

  it('has at most four others on their way beside the one rested on', async () => {
    const { card, month, answer } = await unanswered();
    for (let each = 0; each < 6; each += 1) await month(250);
    expect(lab.asked).toHaveLength(5);
    const day = seen(card)[1]!;
    expect(words(dayOf(card, day))).toContain('Loading');
    await answer();
    expect(words(dayOf(card, day))).toContain(`Swim ${day}`);
  });

  it('leaves the list where none of its calendars could be loaded, and says so beside it', async () => {
    const card = await mount();
    lab.answers = false;
    scroll(card, '2026-12-20');
    await settle(card, REST);
    expect(card._pages.pageShown).toBe('2026-12-01');
    expect(list(card)).not.toBeNull();
    expect(words(card.shadowRoot!.querySelector('.fetch-error'))).toContain('Anna');
    expect(words(dayOf(card, '2026-12-20'))).not.toContain('No events');
    // The month before is there still, to go back to.
    scroll(card, '2026-11-20');
    await settle(card, REST);
    expect(words(dayOf(card, '2026-11-20'))).toContain('Swim 2026-11-20');
    expect(card.shadowRoot!.querySelector('.fetch-error')).toBeNull();

    scroll(card, '2026-12-20');
    await settle(card, REST);
    lab.answers = true;
    $(card, '.fetch-error-retry').click();
    await settle(card, 2_000);
    expect(words(dayOf(card, '2026-12-20'))).toContain('Swim 2026-12-20');
  });

  it('shades the days of its calendars that do', async () => {
    lab.ben = [{ summary: 'Break', start: { date: '2026-12-22' }, end: { date: '2027-01-04' } }];
    const card = await mount({}, 900, {
      profiles: [
        CONFIG.profiles[0],
        { id: 'ben', name: 'Ben', calendars: [{ entity: 'calendar.ben', day_tint: true }] },
      ],
    });
    scroll(card, '2026-11-19');
    await settle(card, REST);
    const shaded = cells(card).filter((cell) => cell.parentElement!.querySelector('.month-tint'));
    // The weeks of the 21st and the 28th.
    expect([keyOf(shaded[0]), shaded.length]).toEqual(['2026-12-21', 14]);
  });

  it('dims what is over by now', async () => {
    // February begins on a Monday, so its page holds no day of January, whose list is its own then.
    vi.setSystemTime(new Date('2027-01-18T12:58:00Z'));
    const card = await mount();
    scroll(card, '2027-02-01');
    await settle(card, REST);
    const over = () => dayOf(card, '2027-01-18').querySelector('.past-event') !== null;
    expect(over()).toBe(false);
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    card.requestUpdate();
    await settle(card);
    expect(over()).toBe(true);
  });

  it('dims an all-day event that is over at its set time', async () => {
    vi.setSystemTime(new Date('2027-01-18T08:58:00Z'));
    lab.ben = [{ summary: 'Glass', start: { date: '2027-01-18' }, end: { date: '2027-01-19' } }];
    const bins = { entity: 'calendar.ben', allday_expires_at: '09:00' };
    const card = await mount({}, 900, {
      profiles: [CONFIG.profiles[0], { id: 'ben', name: 'Ben', calendars: [bins] }],
    });
    scroll(card, '2027-02-01');
    await settle(card, REST);
    const over = () => words(dayOf(card, '2027-01-18').querySelector('.past-event'));
    expect(over()).toBeUndefined();
    await vi.advanceTimersByTimeAsync(4 * 60_000);
    card.requestUpdate();
    await settle(card);
    expect(over()).toContain('Glass');
  });

  it('says nothing of its days where it could not be loaded, and keeps what it has', async () => {
    const card = await mount();
    lab.answers = false;
    scroll(card, '2026-11-19');
    await settle(card, REST);
    expect(words(dayOf(card, '2026-12-20'))).not.toContain('No events');

    lab.answers = true;
    await card.refreshEvents();
    await settle(card, REST);
    expect(words(dayOf(card, '2026-12-20'))).toContain('Swim 2026-12-20');
    lab.answers = false;
    await card.refreshEvents();
    await settle(card, REST);
    expect(words(dayOf(card, '2026-12-20'))).toContain('Swim 2026-12-20');
  });

  it('leaves out what the calendar filter hides', async () => {
    const card = await mount({}, 900, {
      toolbar: { show: true, legend: 'menu' },
      profiles: [
        { ...CONFIG.profiles[0], hidden_by_default: true },
        { id: 'ben', name: 'Ben', calendars: ['calendar.ben'] },
      ],
    });
    scroll(card, '2026-11-19');
    await settle(card, REST);
    expect(words(dayOf(card, '2026-12-20'))).not.toContain('Swim');
    dayOf(card, '2026-12-20').querySelector<HTMLElement>('.calendars-hidden-show')!.click();
    await settle(card);
    expect(words(dayOf(card, '2026-12-20'))).toContain('Swim 2026-12-20');
  });

  it('is loaded for the weeks as they begin by now', async () => {
    const card = await mount({}, 900, { first_day_of_week: 'system' });
    scroll(card, '2026-11-19');
    await settle(card);
    lab.asked = [];
    card.hass = {
      ...hass(),
      locale: { language: 'en', first_weekday: 'sunday', time_format: '24' },
    } as unknown as Types.Hass;
    await settle(card, REST);
    // The first day in view stays there, in a week that begins the day before.
    expect(seen(card)).toEqual(['November 2026', '2026-11-19', '2026-10-25']);
    scroll(card, '2026-11-20');
    await settle(card, REST);
    expect(lab.asked.sort()).toEqual(['2026-09-27', '2026-11-01', '2026-11-29']);
  });

  it('follows its calendars live, as the page does', async () => {
    lab.pushes = new Map();
    const card = await mount();
    scroll(card, '2026-11-19');
    await settle(card, REST);
    expect([...lab.pushes.keys()].sort()).toEqual(['2026-09-28', '2026-10-26', '2026-11-30']);
    lab.title = 'Piano';
    lab.pushes.get('2026-11-30')!(eventsFrom(Date.UTC(2026, 10, 30), Date.UTC(2027, 0, 11)));
    await settle(card, REST);
    expect(words(dayOf(card, '2026-12-20'))).toContain('Piano 2026-12-20');
    expect(words(dayOf(card, '2026-11-20'))).toContain('Swim 2026-11-20');
    // Long after the load that began them, too.
    await settle(card, 10 * 60_000);
    lab.title = 'Choir';
    lab.pushes.get('2026-11-30')!(eventsFrom(Date.UTC(2026, 10, 30), Date.UTC(2027, 0, 11)));
    await settle(card, REST);
    expect(words(dayOf(card, '2026-12-20'))).toContain('Choir 2026-12-20');
    // The subscriptions answer, not a request.
    expect(lab.asked).toEqual([]);
    // And end as the list goes.
    for (const heard of lab.widths) heard(500);
    await settle(card, 10_000);
    expect([...lab.pushes.keys()]).toEqual(['2026-10-26']);
  });

  it('is let go once the list goes, and asked for by no card without one that runs on', async () => {
    const card = await mount();
    scroll(card, '2026-11-19');
    await settle(card);
    for (const heard of lab.widths) heard(500);
    await settle(card, REST);
    lab.asked = [];
    await card.refreshEvents();
    expect(lab.asked).toEqual(['2026-10-26']);

    vi.setSystemTime(new Date('2026-11-27T10:00:00Z'));
    for (const [month, width] of [
      [{ scroll: 'off' }, 900],
      [{}, 500],
      [{ mode: 'full_month' }, 900],
    ] as const) {
      document.body.replaceChildren();
      lab.widths = [];
      EventUtils.clearPageStore();
      localStorage.clear();
      lab.asked = [];
      await mount(month, width);
      expect(lab.asked).toEqual(['2026-10-26']);
    }
  });
});

it('lists the day read where the card turns narrow, though its page did not hold it yet', async () => {
  const card = await mount();
  await read(card, '2026-11-19', '2026-12-09');
  for (const heard of lab.widths) heard(500);
  await settle(card, REST);
  expect($(card, '.month-beside')).toBeNull();
  expect(words($(card, '.month-day-list-name'))).toBe('Wednesday, December 9, 2026');
});

it('stands where it was left once a hidden card shows again, or where it was sent meanwhile', async () => {
  const card = await mount();
  await read(card, '2026-11-19', '2026-11-27');
  scroll(card, '2026-11-27', 30);
  await settle(card, REST);
  const hide = async (now: boolean) => {
    lab.hidden = now;
    // A browser may leave both boxes at their start, and says so of the list.
    if (now) {
      list(card).scrollTop = $(card, '.month-track').scrollTop = 0;
      list(card).dispatchEvent(new Event('scroll'));
    }
    for (const heard of lab.widths) heard(900);
    await settle(card, REST);
  };
  const into = (day: string) => list(card).scrollTop - dayOf(card, day).offsetTop;
  const was = seen(card);
  await hide(true);
  await hide(false);
  expect(seen(card)).toEqual(was);
  expect(into('2026-11-27')).toBe(30);

  await hide(true);
  await turn(card, 'next');
  await hide(false);
  expect(seen(card)).toEqual(['December 2026', '2026-12-01', '2026-11-30']);
  expect(into('2026-12-01')).toBe(0);
});

it('asks of its height what the weeks need, not what they were given in a taller card', () => {
  const box = document.createElement('div');
  box.className = 'month-track';
  box.innerHTML = '<div class="month-track-weeks"><div class="month-week"></div></div>';
  const week = box.querySelector<HTMLElement>('.month-week')!;
  let needs = 72;
  const given = () =>
    week.parentElement!.style.getPropertyValue('--calendar-card-month-week-px') === '0px' ? 0 : 79;
  // Its rule is a pixel of it.
  for (const [name, more] of [
    ['scrollHeight', 0],
    ['clientHeight', 0],
    ['offsetHeight', 1],
  ] as const) {
    Object.defineProperty(week, name, { get: () => Math.max(needs, given()) + more });
  }
  Object.defineProperty(box, 'clientHeight', { get: () => 448 });
  expect(weeksLack(box)).toBeLessThanOrEqual(0);
  needs = 90;
  expect(weeksLack(box)).toBe(91 * 6 - 448);
  expect(given()).toBe(79);
});

it('changes at most four times a second for a viewer who asked for less motion', async () => {
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  const card = await mount();
  const tops = new Set<string>();
  // Six weeks in under half a second.
  for (let day = 19; day <= 60; day += 1) {
    scroll(card, new Date(Date.UTC(2026, 10, day)).toISOString().slice(0, 10));
    await vi.advanceTimersByTimeAsync(10);
    await card.updateComplete;
    tops.add(String($(card, '.month-track').scrollTop));
  }
  expect(tops.size).toBeLessThanOrEqual(3);
  await settle(card, REST);
  expect(seen(card).slice(1)).toEqual(['2026-12-30', '2026-12-07']);
});

describe('a card in another layout', () => {
  it.each(['agenda', 'time_grid'])(
    'stays on its days in %s as a month would widen',
    async (view) => {
      const card = await mount(
        { mode: 'full_month', day_list: { narrow_card_height: '760px' } },
        548,
        {
          view,
          days_to_show: 3,
          // As tall as its days, a List has pages.
          card_height: 'auto',
        },
      );
      await turn(card, 'next');
      const page = card._pages.pageShown;
      expect(page).not.toBeNull();
      for (const heard of lab.widths) heard(820);
      await settle(card);
      expect(card._pages.pageRequested).toBe(page);
    },
  );

  it('is no Month, which goes to the month of the day read', async () => {
    const card = await mount(
      { mode: 'full_month', day_list: { narrow_card_height: '760px' } },
      548,
    );
    await turn(card, 'next');
    for (const heard of lab.widths) heard(820);
    await settle(card);
    expect(card._pages.pageRequested?.slice(-2)).toBe('01');
  });
});

describe('a turn of the month and its list', () => {
  const firsts = (card: CardUnderTest) =>
    cells(card)
      .filter((_cell, at) => at % 7 === 0)
      .map(keyOf);

  const cardDays = (card: CardUnderTest) => [
    ...card.shadowRoot!.querySelectorAll<HTMLElement>('.month-days-day'),
  ];

  it('has the weeks of a month far off right under those it leaves, from before it sets off', async () => {
    const card = await mount();
    const pages = card._pages as unknown as { goToPickedDate(day: string): void };
    pages.goToPickedDate('2027-08-15');
    await settle(card, 0);
    const weeks = firsts(card);
    expect(weeks.slice(0, 7)).toEqual([
      '2026-10-26',
      '2026-11-02',
      '2026-11-09',
      '2026-11-16',
      '2026-11-23',
      '2026-11-30',
      '2027-07-26',
    ]);
    await settle(card, 2 * REST);
    expect(seen(card)).toEqual(['August 2027', '2027-08-15', '2027-07-26']);
    expect(firsts(card)).not.toContain('2026-11-02');
  });

  it.each([
    ['next', '2027-10-01'],
    ['previous', '2027-08-01'],
  ] as const)(
    'counts each arrow pressed on the way to a month far off: next, %s',
    async (to, day) => {
      const card = await mount();
      const pages = card._pages as unknown as { goToPickedDate(day: string): void };
      pages.goToPickedDate('2027-08-15');
      await settle(card, 60);
      await turn(card, 'next', 60);
      await turn(card, to, 60);
      await settle(card, 4 * REST);
      expect(seen(card)[1]).toBe(day);
    },
  );

  it('leaves the next month in view as the days before it grow with what comes in on the way', async () => {
    const card = await mount();
    for (let turns = 0; turns < 2; turns += 1) await turn(card, 'next', 100);
    const first = () => dayOf(card, '2027-01-01');
    const stood = first().offsetTop - list(card).scrollTop;
    expect(first().style.transform).not.toBe('');
    lab.dayPx = (day) => (day.startsWith('2026-12') ? 200 : 100);
    card.requestUpdate();
    await settle(card, 0);
    // All of December is 3,100 px taller; what it goes through of that is the days about to be seen.
    expect(first().offsetTop - list(card).scrollTop - stood).toBeLessThan(600);
    await settle(card, 2 * REST);
    expect([seen(card)[1], first().getAttribute('style')]).toEqual(['2027-01-01', null]);
    expect(first().offsetTop).toBe(list(card).scrollTop);
  });

  it('shows nothing but the days that slide until it is over', async () => {
    const card = await mount();
    const hides = () =>
      [...card.shadowRoot!.querySelectorAll<HTMLElement>('.month-days-run, .month-days-day')]
        .filter(({ style }) => style.visibility === 'hidden')
        .map(({ className }) => className);
    await turn(card, 'next', 60);
    expect(hides()).toEqual(['month-days-run']);
    const sliding = cardDays(card).filter(({ style }) => style.visibility === 'visible');
    expect(sliding.length).toBeGreaterThan(0);
    expect(sliding.every(({ style }) => style.transform !== '')).toBe(true);
    await settle(card, 2 * REST);
    expect(hides()).toEqual([]);
    expect(cardDays(card).some(({ style }) => style.visibility !== '')).toBe(false);
  });

  it('has its name come in once, with the press', async () => {
    const card = await mount();
    const text = $(card, '.toolbar-month-text');
    const comes = vi.spyOn(text, 'animate');
    await turn(card, 'next', 0);
    expect(words(text)).toContain('December');
    expect(comes).toHaveBeenCalledTimes(1);
    await settle(card, 3 * REST);
    expect(seen(card)[0]).toBe('December 2026');
    expect(comes).toHaveBeenCalledTimes(1);
  });

  it('ends at its day where the list was moved up on the way, as a shorter one is', async () => {
    const card = await mount();
    for (let turns = 0; turns < 2; turns += 1) await turn(card, 'next', 90);
    // By the browser, as days under it were left out.
    list(card).scrollTop -= 300;
    list(card).dispatchEvent(new Event('scroll'));
    await settle(card, 3 * REST);
    expect(seen(card)[1]).toBe('2027-01-01');
    expect(list(card).scrollTop).toBe(dayOf(card, '2027-01-01').offsetTop);
  });

  it.each([
    ['a wheel', (box: Element) => box.dispatchEvent(new WheelEvent('wheel', { deltaY: 130 }))],
    ['a key', (box: Element) => box.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))],
    ['the scroll bar', (box: Element) => box.dispatchEvent(new PointerEvent('pointerdown'))],
    [
      'a finger that has let go',
      (box: Element) => {
        finger(box, 'touchstart', 1);
        finger(box, 'touchend', 1);
      },
    ],
  ])('keeps what %s scrolled meanwhile, on top of where it leads', async (_name, hand) => {
    const card = await mount();
    await turn(card, 'next', 90);
    const box = list(card);
    hand(box);
    box.scrollTop += 130;
    box.dispatchEvent(new Event('scroll'));
    await settle(card, 3 * REST);
    expect(box.scrollTop).toBe(dayOf(card, '2026-12-01').offsetTop + 130);
    box.dispatchEvent(new Event('scroll'));
    await settle(card, REST);
    expect(seen(card).slice(0, 2)).toEqual(['December 2026', '2026-12-02']);
  });

  it('is off as the card is edited before it set off', async () => {
    const card = await mount();
    const edited = card as CardUnderTest & { editMode: boolean };
    card.shadowRoot!.querySelectorAll<HTMLElement>('.date-navigation-segment')[2].click();
    edited.editMode = true;
    await settle(card, 2 * REST);
    expect(seen(card)).toEqual(['November 2026', '2026-11-18', '2026-10-26']);
    expect(words($(card, '.month-days-status'))).toBe('');
  });

  it('leaves a day found by search to be there at once, its event ringed', async () => {
    const card = await mount();
    const pages = card._pages as unknown as { goToDay(day: Date): void };
    pages.goToDay(new Date(2026, 11, 20));
    expect(card._pages.pageRequested).toBe('2026-12-01');
  });

  it('keeps focus in the weeks as its cell goes out of what is drawn', async () => {
    const card = await mount();
    cellOf(card, '2026-11-18').focus();
    for (let turns = 0; turns < 3; turns += 1) await turn(card, 'next');
    expect(keyOf(card.shadowRoot!.activeElement as HTMLElement)).toBe('2027-02-01');
  });
});
