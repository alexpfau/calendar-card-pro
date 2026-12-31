/**
 * The selected day's tile (backlog item 1077), on a mounted card: one key per day on every surface
 * that draws one, a hold that reaches a tile mounted after it, no wash under a press that opens the
 * day, and a number under the tile that the selection never touches.
 */
import { afterEach, beforeEach, describe, expect, it, onTestFinished } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { dayControlOn } from '../src/rendering/activation';
import { cardStyles } from '../src/rendering/styles';
import * as Zone from '../src/utils/zone';
import { createZoneEngine } from '../src/zone/index';

type Mounted = Awaited<ReturnType<typeof cardWithDays>>;

beforeEach(startDays);
afterEach(stopDays);

/** The calendar day an instant falls on, read by `Intl` in the zone the card draws in. */
function dayIn(at: number, timeZone?: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at);
}

/** Each tile drawn, with the day its own control says it stands on. */
function tiles(card: Mounted, timeZone?: string): Array<[string, string]> {
  const outside = (tile: HTMLElement) => !tile.closest('.week-row');
  return [...card.root.querySelectorAll<HTMLElement>('.day-tile')].filter(outside).map((tile) => {
    let at: number | undefined;
    // The wide month's control is the cell beside the date it draws.
    for (let each: Element | null = tile; each && at === undefined; each = each.parentElement) {
      at =
        dayControlOn(each) ??
        (each.previousElementSibling ? dayControlOn(each.previousElementSibling) : undefined);
    }
    expect(at, `a control around ${tile.dataset.day}`).toBeDefined();
    return [tile.dataset.day!, dayIn(at!, timeZone)];
  });
}

/** The keys a surface draws, each checked against its control's day. */
function keysOn(card: Mounted, timeZone?: string): string[] {
  const drawn = tiles(card, timeZone);
  for (const [key, day] of drawn) expect(key).toBe(day);
  return drawn.map(([key]) => key);
}

describe('the day key a tile carries', () => {
  it.each([undefined, 'Pacific/Honolulu'])(
    'is the same day on the wide and narrow month and the week over a day, in %s',
    async (timeZone) => {
      if (timeZone) {
        Zone.use(createZoneEngine(timeZone)!);
        onTestFinished(() => Zone.use(undefined));
      }
      const wide = await cardWithDays({ view: 'month' });
      const narrow = await cardWithDays({ view: 'month' }, 380);
      expect(narrow.root.querySelector('.month-narrow')).not.toBeNull();
      const [onWide, onNarrow] = [keysOn(wide, timeZone), keysOn(narrow, timeZone)];
      expect(onWide.length).toBeGreaterThanOrEqual(28);
      expect(onNarrow).toEqual(onWide);
      wide.element._day.openDay(Zone.at(2026, 2, 17), true);
      await wide.settle();
      const row = [...wide.root.querySelectorAll<HTMLElement>('.week-row .day-tile')];
      // Monday to Sunday around the day opened, wherever the card draws.
      expect(row.map((tile) => tile.dataset.day)).toEqual(
        [16, 17, 18, 19, 20, 21, 22].map((day) => `2026-03-${day}`),
      );
      for (const tile of row) {
        // The key the gap already reads off the week's days, and the month's for the same day.
        expect(tile.closest<HTMLElement>('.week-day')!.dataset.day).toBe(tile.dataset.day);
        expect(onWide).toContain(tile.dataset.day);
      }
      expect(
        wide.root
          .querySelector(".week-day[aria-pressed='true'] .day-tile")
          ?.getAttribute('data-day'),
      ).toBe('2026-03-17');
    },
  );
});

describe("a day's tiles held", () => {
  it('hides those drawn at once, draws those mounted later hidden, and shows them again unasked', async () => {
    const card = await cardWithDays({ view: 'month' });
    const held = () =>
      [...card.root.querySelectorAll<HTMLElement>('.day-tile[data-held]')].map(
        (tile) => tile.dataset.day,
      );
    card.element._holdTile('2026-03-17');
    expect(held()).toEqual(['2026-03-17']);
    // A day not drawn yet: its tile comes in held, from the first frame it is in.
    card.element._holdTile('2026-04-14');
    expect(held()).toEqual([]);
    const added: string[] = [];
    const watch = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === 'attributes') added.push((record.target as HTMLElement).dataset.day!);
      }
    });
    watch.observe(card.root, { subtree: true, attributeFilter: ['data-held'] });
    await card.click('.date-navigation-segment[aria-label^="Next"]');
    expect(held()).toEqual(['2026-04-14']);
    expect(added).toEqual([]);
    let asked = 0;
    const update = card.element.requestUpdate.bind(card.element);
    card.element.requestUpdate = (...args: Parameters<typeof update>) => {
      asked += 1;
      return update(...args);
    };
    card.element._releaseTile('2026-04-14');
    expect(held()).toEqual([]);
    expect(asked).toBe(0);
    watch.disconnect();
  });

  it('lets go only of the day it holds', async () => {
    const card = await cardWithDays({ view: 'month' });
    card.element._holdTile('2026-03-17');
    card.element._releaseTile('2026-03-18');
    expect(card.root.querySelector('.day-tile[data-held]')?.getAttribute('data-day')).toBe(
      '2026-03-17',
    );
  });
});

describe('a press on a day of the wide month', () => {
  const press = (card: Mounted, day: number) => {
    const target = card.date(day);
    const at = { bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5 };
    target.dispatchEvent(
      new PointerEvent('pointerdown', {
        ...at,
        pointerId: 1,
        isPrimary: true,
        button: 0,
        buttons: 1,
        pointerType: 'mouse',
      }),
    );
    return [...card.root.querySelectorAll('[data-add-pressed]')];
  };

  it('washes nothing where it opens the day, since the tile is the feedback', async () => {
    const card = await cardWithDays({ view: 'month' });
    expect(card.root.querySelector<HTMLElement>('.month-container')!.dataset.opens).toBe('day');
    expect(press(card, 19)).toEqual([]);
  });

  it('keeps the wash where it adds', async () => {
    const card = await cardWithDays({ view: 'month', day_tap_action: { action: 'add-event' } });
    expect(card.root.querySelector<HTMLElement>('.month-container')!.dataset.opens).not.toBe('day');
    expect(press(card, 19)).toHaveLength(1);
  });
});

describe('a tile in forced colors', () => {
  // The rules a browser in forced colors applies, with every feature the today rules ask for, in
  // cascade order: what the last one says is what is painted.
  const applies = (at: readonly string[]) =>
    at.every((rule) => !rule.startsWith('@media') || rule === '@media (forced-colors: active)');
  const painted = (selector: string, property: string) =>
    declarations(cardStyles.cssText)
      .filter((d) => d.selectors.includes(selector) && d.property === property && applies(d.at))
      .sort((a, b) => b.index - a.index)[0]?.value;

  it.each(['.day-tile', '.day.today-tile .day-tile'])(
    "takes the system's own pair: %s",
    (selector) => {
      expect([painted(selector, 'background'), painted(selector, 'color')]).toEqual([
        'Highlight',
        'HighlightText',
      ]);
    },
  );
});

describe('the number under a tile', () => {
  it.each([900, 380])('is drawn alike whether its day is selected or not, %s px', async (width) => {
    const card = await cardWithDays({ view: 'month', past_date_opacity: 40 }, width);
    const number = (day: number) => {
      const tile = card.root.querySelector<HTMLElement>(`.day-tile[data-day="2026-03-${day}"]`)!;
      const parent = tile.parentElement!;
      return [
        parent.className.replace(/\s+/g, ' '),
        // As happy-dom spells it, which changes when a value is written again unchanged.
        parent.getAttribute('style')?.replace(/:\s+/g, ':'),
        parent.querySelector('.day-n')?.outerHTML,
      ];
    };
    const before = [number(12), number(19)];
    card.element._pages.keepHeadingDay(new Date(2026, 2, 12));
    card.element.requestUpdate();
    await card.settle();
    const selected = () =>
      card.root.querySelector(
        ".month-day[aria-selected='true'] + .month-date .day-tile, .month-day.month-selected .day-tile",
      );
    expect(selected()?.getAttribute('data-day')).toBe('2026-03-12');
    const after = [number(12), number(19)];
    card.element._pages.keepHeadingDay(new Date(2026, 2, 19));
    card.element.requestUpdate();
    await card.settle();
    expect(selected()?.getAttribute('data-day')).toBe('2026-03-19');
    expect([after, [number(12), number(19)]]).toEqual([before, before]);
  });
});

/**
 * Rule 7's fixtures: how far each part of another month's day shows, at rest, as the card's own
 * top-level rules say, multiplied down from the grid. Selection can't change the number's, and the
 * tile over it shows whole.
 */
describe("another month's day, dimmed on its parts", () => {
  const sheet = declarations(cardStyles.cssText).filter((d) => !d.at.length);
  /** The value the last matching rule gives, or the element's own. */
  const given = (element: Element, property: string): string | undefined =>
    (element as HTMLElement).style?.getPropertyValue(property) ||
    sheet
      .filter((d) => d.property === property && d.selectors.some((s) => element.matches(s)))
      .pop()?.value;
  /** A custom property, inherited from the nearest element that gives it. */
  const inherited = (element: Element | null, name: string): string | undefined => {
    for (let each = element; each; each = each.parentElement) {
      const value = given(each, name);
      if (value) return value;
    }
    return undefined;
  };
  /** How far an element shows, all it stands in included. */
  const shows = (element: Element): number => {
    let product = 1;
    for (let each: Element | null = element; each; each = each.parentElement) {
      const value = given(each, 'opacity');
      if (!value) continue;
      const resolved = value.replace(
        /var\((--[\w-]+), ([^)]+)\)/g,
        (_all, name: string, fallback: string) => inherited(each, name) ?? fallback,
      );
      const factors = resolved
        .replace(/^calc\((.*)\)$/, '$1')
        .split('*')
        .map(Number);
      expect(factors.every(Number.isFinite), `${value} on ${each.className}`).toBe(true);
      product *= factors.reduce((a, b) => a * b, 1);
    }
    return Math.round(product * 100) / 100;
  };
  const DAY =
    '<span class="day"><span class="day-n">31</span><span class="day-tile"></span></span>';

  function wide(state: { today?: boolean; selected?: boolean }) {
    const grid = document.createElement('div');
    grid.className = 'month-container';
    grid.innerHTML = `<div class="month-day other-month${state.today ? ' today' : ''}" aria-selected="${
      state.selected ? 'true' : 'false'
    }"></div><div class="month-date">${DAY}</div><div class="month-lines"><div class="month-line"></div></div>`;
    const parts = {
      date: shows(grid.querySelector('.day-n')!),
      chips: shows(grid.querySelector('.month-line')!),
    };
    return state.selected ? { ...parts, tile: shows(grid.querySelector('.day-tile')!) } : parts;
  }

  function narrow(state: { today?: boolean; selected?: boolean; tall?: boolean }) {
    const grid = document.createElement('div');
    grid.className = `month-container month-narrow${state.tall ? ' month-tall' : ''}`;
    grid.innerHTML = `<div class="month-day other-month${state.today ? ' today' : ''}${
      state.selected ? ' month-selected' : ''
    }"><span class="month-date">${DAY}</span><span class="month-narrow-marks"></span></div>`;
    const parts = {
      date: shows(grid.querySelector('.day-n')!),
      marks: shows(grid.querySelector('.month-narrow-marks')!),
    };
    return state.selected ? { ...parts, tile: shows(grid.querySelector('.day-tile')!) } : parts;
  }

  it('dims the wide date alone, today not at all, and never the tile over it', () => {
    expect(wide({})).toEqual({ date: 0.6, chips: 1 });
    expect(wide({ today: true })).toEqual({ date: 1, chips: 1 });
    expect(wide({ selected: true })).toEqual({ date: 0.6, chips: 1, tile: 1 });
  });

  it('dims the narrow date and marks, today’s date not at all, and never the tile over it', () => {
    expect(narrow({})).toEqual({ date: 0.6, marks: 0.45 });
    expect(narrow({ today: true })).toEqual({ date: 1, marks: 0.45 });
    expect(narrow({ selected: true })).toEqual({ date: 0.6, marks: 0.45, tile: 1 });
    expect(narrow({ selected: true, tall: true })).toEqual({ date: 0.6, marks: 0.45, tile: 1 });
  });

  it('fades a past date on top of it, still not the tile', () => {
    const grid = document.createElement('div');
    grid.className = 'month-container';
    grid.innerHTML = `<div class="month-day other-month" aria-selected="true"></div><div class="month-date">${DAY}</div>`;
    grid.querySelector<HTMLElement>('.day')!.style.setProperty('--calendar-card-date-fade', '0.5');
    expect(shows(grid.querySelector('.day-n')!)).toBe(0.3);
    expect(shows(grid.querySelector('.day-tile')!)).toBe(1);
  });
});
