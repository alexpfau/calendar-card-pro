/**
 * The Day List's days without boxes (backlog item 1084): Safari walks every box on the page for each
 * step of a scroll, so only the days near those in view have any. Nothing a reader sees may tell: a day
 * has them again before it is come to, read or measured, and what changed in it meanwhile moves nothing.
 *
 * Wednesday, November 18, 2026, 10:00 UTC, in the lab `month-run.test.ts` uses: October to December are
 * drawn, each day 100 px and the list 600.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import {
  type CardUnderTest,
  REST,
  dayOf,
  eventsFrom,
  finger,
  lab,
  list,
  mount,
  press,
  scroll,
  setUpLab,
  settle,
  turn,
  words,
} from './helpers/month-run-lab';
import { cardStyles } from '../src/rendering/styles';

setUpLab();

const days = (card: CardUnderTest) => [
  ...list(card).querySelectorAll<HTMLElement>('.month-days-day'),
];
const rests = (day: HTMLElement) => day.hasAttribute('data-rests');
/** The days with boxes, first and last. */
const boxed = (card: CardUnderTest) => {
  const near = days(card).filter((day) => !rests(day));
  // One stretch but for the last day drawn, which is as tall as the list needs it.
  const all = days(card);
  const from = all.indexOf(near[0]);
  const stretch = all.slice(from).findIndex(rests);
  return [near[0].dataset.day, all[from + stretch - 1].dataset.day];
};
/** Days in view that have none. */
const empty = (card: CardUnderTest) => {
  const at = list(card).scrollTop;
  return days(card)
    .filter(
      (day) => rests(day) && day.offsetTop < at + 600 && day.offsetTop + day.offsetHeight > at,
    )
    .map((day) => day.dataset.day);
};
const under = (card: CardUnderTest, day: string) =>
  dayOf(card, day).offsetTop - list(card).scrollTop;

describe('a day far from those in view', () => {
  it('has no boxes and is as tall as it was, and one near has them', async () => {
    const card = await mount();
    // Three lists of 600 px either way of 600 in view, from November 18.
    expect(boxed(card)).toEqual(['2026-10-31', '2026-12-11']);
    const all = days(card);
    expect(all.filter(rests)).toHaveLength(all.length - 42 - 1);
    expect(rests(all[all.length - 1])).toBe(false);
    expect(all.map((day) => day.offsetTop - all[0].offsetTop)).toEqual(
      all.map((_day, index) => 100 * index),
    );
  });

  it('draws nothing, whatever rule lays it out, today’s from the to-do file as well', () => {
    const [hides, ...others] = declarations(cardStyles.cssText).filter(({ selectors }) =>
      selectors.some((one) => one.includes('.month-days-day[data-rests]')),
    );
    expect(others).toEqual([]);
    expect([hides.property, hides.value]).toEqual(['display', 'none !important']);
    // On paper the days are all there.
    expect(hides.at).toEqual(['@media screen']);
  });

  it('has them before a scroll comes to it, however far each step goes', async () => {
    const card = await mount();
    const box = list(card);
    for (const [step, count] of [
      [60, 30],
      [500, 8],
      [-700, 8],
      [-90, 20],
    ]) {
      for (let each = 0; each < count; each += 1) {
        box.scrollTop += step;
        box.dispatchEvent(new Event('scroll'));
        expect(empty(card)).toEqual([]);
        await settle(card, 16);
      }
    }
    // And no more are left with them than a list at rest has.
    await settle(card, REST);
    expect(days(card).filter((day) => !rests(day)).length).toBeLessThanOrEqual(44);
  });

  it('has them as another day is pressed, turned to or gone to by key, before its place is read', async () => {
    const card = await mount();
    const top = (day: string) => [under(card, day), empty(card)];
    expect(rests(dayOf(card, '2026-10-26'))).toBe(true);
    await press(card, '2026-10-26');
    expect(top('2026-10-26')).toEqual([0, []]);
    await turn(card, 'home');
    expect(top('2026-11-18')).toEqual([0, []]);
    await turn(card, 'next');
    expect(top('2026-12-01')).toEqual([0, []]);
    list(card).dispatchEvent(
      new KeyboardEvent('keydown', { key: 'End', bubbles: true, composed: true, cancelable: true }),
    );
    expect(empty(card)).toEqual([]);
  });

  it('is given one again for an item in it to be brought up', async () => {
    const card = await mount();
    const day = dayOf(card, '2026-10-27');
    expect(rests(day)).toBe(true);
    card._month.bringItem(day.querySelector('.event-interactive')!);
    expect(rests(day)).toBe(false);
  });
});

describe('what changes in it meanwhile', () => {
  /** Where three days in view stand, which nothing may move. */
  const view = (card: CardUnderTest) =>
    ['2026-11-18', '2026-11-19', '2026-11-22'].map((day) => under(card, day));

  it('is measured with the draw that changes it, and moves nothing in view', async () => {
    const card = await mount();
    const [before, at] = [view(card), list(card).scrollTop];
    expect(rests(dayOf(card, '2026-10-12'))).toBe(true);
    lab.dayPx = (day) => (day === '2026-10-12' ? 250 : 100);
    const start = Date.parse('2026-10-12');
    lab.anna = eventsFrom(start, start + 86_400_000);
    await card.refreshEvents();
    await settle(card, REST);
    expect(dayOf(card, '2026-10-12').offsetHeight).toBe(250);
    expect(rests(dayOf(card, '2026-10-12'))).toBe(true);
    expect([view(card), list(card).scrollTop]).toEqual([before, at]);
  });

  it('is nothing where a draw goes through its titles and finds nothing to do', async () => {
    const card = await mount({ title_max_lines: 1, time_position: 'title' });
    const far = days(card).filter(rests);
    expect(far.length).toBeGreaterThan(40);
    const changed: string[] = [];
    const watch = new MutationObserver((records) => {
      for (const { target } of records) changed.push((target as HTMLElement).className);
    });
    // A class taken off a title that hasn't it is a change as well, and each one gives a day its boxes.
    far.forEach((day) => watch.observe(day, { subtree: true, attributeFilter: ['class'] }));
    card.requestUpdate();
    await settle(card, REST);
    expect(changed).toEqual([]);
    watch.disconnect();
  });

  it('is measured anew for all of them as one in reach is another height by itself, as in another font', async () => {
    const card = await mount();
    const before = view(card)[0];
    lab.dayPx = () => 120;
    // What the browser says of it: the days are taller by now.
    for (const heard of lab.widths) heard(900);
    card.requestUpdate();
    await settle(card, REST);
    expect(new Set(days(card).map((day) => day.offsetHeight))).toEqual(new Set([120]));
    expect(view(card)[0]).toBe(before);
  });

  it('is put right out of sight where nothing told of it, with what is in view where it was', async () => {
    const card = await mount();
    // Days far off alone, as by a font only what is on them is drawn in.
    lab.dayPx = (day) => (day < '2026-10-30' ? 150 : 100);
    expect(dayOf(card, '2026-10-29').offsetHeight).toBe(100);
    for (let day = 17; day > 5; day -= 1) {
      const at = `2026-11-${String(day).padStart(2, '0')}`;
      const [stood, next] = [list(card).scrollTop, dayOf(card, at).offsetTop];
      scroll(card, at);
      // Nothing is scrolled for it: the room above the days takes it.
      expect(list(card).scrollTop - stood, at).toBe(next - stood);
      expect(under(card, at), at).toBe(0);
      expect(empty(card)).toEqual([]);
      await settle(card, 16);
    }
    expect(dayOf(card, '2026-10-29').offsetHeight).toBe(150);
  });

  it('goes with its boxes as the list leaves the page', async () => {
    const card = await mount();
    const [box] = [list(card)];
    card.remove();
    expect(box.querySelectorAll('[data-rests]')).toHaveLength(0);
    document.body.append(card);
    await settle(card, REST);
    expect(boxed(card)).toEqual(['2026-10-31', '2026-12-11']);
  });
});

describe('a list that is shorter for a moment', () => {
  /**
   * Has a list end where its days and the room under them do. As it is next laid out after a draw that
   * left it shorter, a browser moves it up by as much, and says so later as of any scroll.
   */
  function ends(card: CardUnderTest): () => number {
    const box = list(card);
    let moved = 0;
    Object.defineProperty(HTMLElement.prototype, 'scrollHeight', {
      configurable: true,
      get(this: HTMLElement) {
        if (this !== box) return 0;
        const last = days(card).slice(-1)[0];
        const room = parseFloat(box.style.getPropertyValue('--calendar-card-month-days-room'));
        return last.offsetTop + last.offsetHeight + (room || 0);
      },
    });
    const month = card._month as unknown as { syncMonthDays(): void };
    const sync = month.syncMonthDays.bind(month);
    month.syncMonthDays = () => {
      lab.laid = null;
      const most = box.scrollHeight - box.clientHeight;
      if (box.scrollTop > most) {
        box.scrollTop = most;
        moved += 1;
        setTimeout(() => box.dispatchEvent(new Event('scroll')), 20);
      }
      sync();
    };
    return () => moved;
  }

  it('stays at the month turned to in a few quick turns, as those left behind are let go of', async () => {
    const card = await mount();
    const moved = ends(card);
    // Days grow as their events come, which for the months further on is while they slide by.
    const waits = (day: string) => dayOf(card, day)?.hasAttribute('data-waits');
    lab.dayPx = (day) => (waits(day) ? 20 : day < '2027' ? 300 : 100);
    let come = () => {};
    lab.gate = new Promise((resolve) => (come = resolve));
    for (let turns = 0; turns < 3; turns += 1) await turn(card, 'next', 90);
    come();
    await settle(card, 4 * REST);
    expect(moved()).toBeGreaterThan(0);
    expect(words(card.shadowRoot!.querySelector('.toolbar-month-text'))).toBe('February 2027');
    expect(under(card, '2027-02-01')).toBe(0);
  });

  it('is a reader’s again as soon as the draw is over', async () => {
    const card = await mount();
    const month = card._month as unknown as { beforeDraw(): void; syncMonthDays(): void };
    const box = list(card);
    month.beforeDraw();
    await Promise.resolve();
    // Momentum, which the browser is still to say so of.
    box.scrollTop += 130;
    const at = box.scrollTop;
    month.syncMonthDays();
    expect(box.scrollTop).toBe(at);
  });
});

describe('another month read', () => {
  afterEach(() => vi.restoreAllMocks());

  it('is named a few frames later and drawn once the scroll rests, and its events asked for at once', async () => {
    const card = await mount();
    const draws = vi.spyOn(card as unknown as { performUpdate(): void }, 'performUpdate');
    // December is there and drawn by the time it is come to.
    scroll(card, '2026-11-20');
    await settle(card, REST);
    draws.mockClear();
    lab.asked.length = 0;
    scroll(card, '2026-12-01');
    await settle(card, 16);
    // Not in the frame the weeks set out in.
    expect(words(card.shadowRoot!.querySelector('.toolbar-month-text'))).toBe('November 2026');
    expect(lab.asked).toEqual(['2026-12-28']);
    await settle(card, 64);
    expect(words(card.shadowRoot!.querySelector('.toolbar-month-text'))).toBe('December 2026');
    expect(draws).not.toHaveBeenCalled();
    await settle(card, REST);
    expect(words(card.shadowRoot!.querySelector('.toolbar-month-text'))).toBe('December 2026');
    expect(days(card)[days(card).length - 1].dataset.day).toBe('2027-01-31');
  });

  it('is named as it is come to, however fast, and its days stand out, without a draw', async () => {
    const card = await mount();
    const name = () => words(card.shadowRoot!.querySelector('.toolbar-month-text'));
    const fades = (day: string) =>
      card
        .shadowRoot!.querySelector(`.month-track .month-day:has([data-day="${day}"])`)!
        .classList.contains('other-month');
    const draws = vi.spyOn(card as unknown as { performUpdate(): void }, 'performUpdate');
    scroll(card, '2026-11-28');
    await settle(card, REST);
    draws.mockClear();
    /** Scrolls on by so much every 80 ms, and says what the list and the heading name each time. */
    const runs = async (px: number, steps: number) => {
      for (let step = 0; step < steps; step += 1) {
        list(card).scrollTop += px;
        list(card).dispatchEvent(new Event('scroll'));
        await settle(card, 80);
        const top = days(card).filter((day) => day.offsetTop <= list(card).scrollTop + 12);
        const read = top[top.length - 1].dataset.day! < '2026-12' ? 'November' : 'December';
        expect(name()).toBe(`${read} 2026`);
      }
    };
    // A day of 100 px every 320 ms, and back, and a fling's.
    await runs(25, 24);
    expect([fades('2026-11-30'), fades('2026-12-02')]).toEqual([true, false]);
    await runs(-25, 20);
    expect([fades('2026-11-30'), fades('2026-12-02')]).toEqual([false, true]);
    await runs(150, 5);
    expect(draws).not.toHaveBeenCalled();
    await settle(card, REST);
    expect(draws).toHaveBeenCalled();
    expect(name()).toBe('December 2026');
  });

  it.each([
    ['a day pressed', (card: CardUnderTest) => press(card, '2026-11-26')],
    ['Home', (card: CardUnderTest) => turn(card, 'home')],
    [
      'a scroll',
      async (card: CardUnderTest) => {
        scroll(card, '2026-11-24');
        await settle(card, 100);
      },
    ],
  ])('has its days stand back again as %s leads back to the one before', async (_by, back) => {
    const card = await mount();
    const cells = () => [
      ...card.shadowRoot!.querySelectorAll<HTMLElement>('.month-track .month-day'),
    ];
    const standsOut = () => [
      ...new Set(
        cells()
          .filter((cell) => !cell.classList.contains('other-month'))
          .map((cell) => cell.querySelector<HTMLElement>('[data-day]')!.dataset.day!.slice(0, 7)),
      ),
    ];
    // December is there and drawn by the time it is come to.
    scroll(card, '2026-11-20');
    await settle(card, REST);
    const draws = vi.spyOn(card as unknown as { performUpdate(): void }, 'performUpdate');
    scroll(card, '2026-12-01');
    await settle(card, 100);
    expect(draws).not.toHaveBeenCalled();
    expect(standsOut()).toEqual(['2026-12']);
    await back(card);
    await settle(card, 2 * REST);
    expect(words(card.shadowRoot!.querySelector('.toolbar-month-text'))).toBe('November 2026');
    expect(standsOut()).toEqual(['2026-11']);
    // And it draws on from there.
    scroll(card, '2026-12-02');
    await settle(card, 2 * REST);
    expect(standsOut()).toEqual(['2026-12']);
  });

  it('is called by its full name too where the title has a shorter one', async () => {
    const card = await mount();
    const step = { month: 'short', mode: 'full', budget: undefined, tight: false };
    Object.assign(card, { _sharedTitleStep: () => step });
    // Draws once as it rests, and has December by the time it is come to.
    scroll(card, '2026-11-20');
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    await settle(card, REST);
    const title = () =>
      ['.toolbar-month-text', '.toolbar-month-label .label-name'].map((each) =>
        words(card.shadowRoot!.querySelector(each)),
      );
    expect(title()).toEqual(['Nov 2026', 'November 2026']);
    const draws = vi.spyOn(card as unknown as { performUpdate(): void }, 'performUpdate');
    scroll(card, '2026-12-01');
    await settle(card, 100);
    expect(draws).not.toHaveBeenCalled();
    expect(title()).toEqual(['Dec 2026', 'December 2026']);
  });
});

describe('a press while a flung list runs out', () => {
  /** What was made of whether the list scrolls, in the order it was. */
  function scrolling(card: CardUnderTest): string[] {
    const box = list(card);
    const { style } = box;
    const made: string[] = [];
    const heard = new Proxy(style, {
      get(real, name) {
        if (name === 'removeProperty') {
          return (each: string) => {
            if (each === 'overflow') made.push('');
            return real.removeProperty(each);
          };
        }
        const own = Reflect.get(real, name);
        return typeof own === 'function' ? own.bind(real) : own;
      },
      set(real, name, to) {
        if (name === 'overflow') made.push(to);
        return Reflect.set(real, name, to);
      },
    });
    Object.defineProperty(box, 'style', { configurable: true, get: () => heard });
    return made;
  }

  /** A finger flings the list on and lifts, and it runs on by itself for as long. */
  async function fling(card: CardUnderTest, ms: number) {
    const on = async (px: number) => {
      list(card).scrollTop += px;
      list(card).dispatchEvent(new Event('scroll'));
      await settle(card, 16);
    };
    finger(list(card), 'touchstart', 1);
    for (let step = 0; step < 4; step += 1) await on(20);
    finger(list(card), 'touchend', 1);
    for (let at = 0; at < ms; at += 16) await on(4);
  }

  it.each([
    ['›', (card: CardUnderTest) => turn(card, 'next'), '2026-12-01'],
    ['Home', (card: CardUnderTest) => turn(card, 'home'), '2026-11-18'],
    ['a day', (card: CardUnderTest) => press(card, '2026-11-25'), '2026-11-25'],
  ])('ends that for %s, before the list goes there', async (_name, to, day) => {
    const card = await mount();
    const made = scrolling(card);
    await fling(card, 300);
    expect(made).toEqual([]);
    await to(card);
    await settle(card, 2 * REST);
    // Once, and it scrolls again.
    expect(made).toEqual(['hidden', '']);
    expect(under(card, day)).toBe(0);
  });

  it('ends it all the same once the card kept the place as a day above grew', async () => {
    const card = await mount({}, 900, { toolbar: { show: true, navigation: false } });
    const { _landing: landing } = (
      card as unknown as { _month: { _days: { _landing: { readonly ahead: number } } } }
    )._month._days;
    scroll(card, '2026-11-10');
    await settle(card, REST);
    const made = scrolling(card);
    await fling(card, 300);
    const [was, ahead] = [list(card).scrollTop, landing.ahead];
    lab.dayPx = (day) => (day === '2026-11-02' ? 250 : 100);
    // Two draws before the scroll that makes is heard of.
    for (let draw = 0; draw < 2; draw += 1) {
      card.requestUpdate();
      await settle(card);
    }
    expect([list(card).scrollTop - was, made]).toEqual([150, []]);
    list(card).scrollTop += 4;
    list(card).dispatchEvent(new Event('scroll'));
    // The correction is no way of the fling's.
    expect(Math.abs(landing.ahead - ahead)).toBeLessThan(20);
    await press(card, '2026-11-25');
    await settle(card, REST);
    expect(made).toEqual(['hidden', '']);
    expect(under(card, '2026-11-25')).toBe(0);
  });

  it('takes nothing from a list at rest, or one a finger has only touched', async () => {
    const card = await mount();
    const made = scrolling(card);
    await turn(card, 'next');
    await fling(card, 300);
    await settle(card, REST);
    await turn(card, 'next');
    finger(list(card), 'touchstart', 1);
    finger(list(card), 'touchend', 1);
    await turn(card, 'home');
    await settle(card, REST);
    expect(made).toEqual([]);
  });
});
