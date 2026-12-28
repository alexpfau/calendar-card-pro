/**
 * What a press on a day's date and one beside it do, in every form a day is drawn in, on the card
 * and at full size, by what the card writes for a day's tap (backlog item 966). One rule: where the
 * rest of the day adds an event, the date alone opens the day; where it opens the day too, the two
 * are one press area. The forms are one list (`helpers/day-press-forms.ts`), which the table in a
 * browser is measured from as well.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { DAY_FORMS, DAY_TAPS, type DayForm, dayFormCard } from './helpers/day-press-forms';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { LAYOUTS, LAYOUT_NAMES, appliesToMode, modesOf } from '../src/config/v8/layouts';
import { dayAddOn } from '../src/rendering/activation';
import { DAY_PANEL_TAG, EVENT_POPOVER_TAG } from '../src/rendering/dialog-names';
import { cardStyles } from '../src/rendering/styles';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

type Tap = keyof typeof DAY_TAPS;
type Place = 'date' | 'beside';

const TAPS = Object.keys(DAY_TAPS) as Tap[];

/** Where each view names a day: its date and the room around it. */
const HEADS = '.date-column, .column-day-header, .grid-day-header, .month-day-list-header';

async function mount(form: DayForm, tap: Tap, full: boolean) {
  const card = await cardWithDays({ entities: undefined, ...dayFormCard(form, tap) }, form.width);
  if (full) {
    card.element.overlayFrame = { close: () => {} };
    card.element.requestUpdate();
    await card.settle();
  }
  if (form.opened) {
    card.element._day.openDay(new Date(2026, 2, 17));
    await vi.advanceTimersByTimeAsync(350);
    await card.settle();
  }
  return card;
}

type Card = Awaited<ReturnType<typeof mount>>;

/** What a mouse lands on at the date's words, and just beside them. */
function placesOf(card: Card): Record<Place, HTMLElement> {
  const cell = card.root.querySelector<HTMLElement>(
    '.month-container:not(.month-narrow) .month-day',
  );
  if (cell) {
    const date = cell.nextElementSibling!.querySelector<HTMLElement>('.day')!;
    // The date takes a press itself only where it is a button; else it falls through to the cell.
    return { date: dayAddOn(date) === undefined ? cell : date, beside: cell };
  }
  const head = [...card.root.querySelectorAll<HTMLElement>(HEADS)].find((each) =>
    each.textContent?.trim(),
  )!;
  return { date: head.querySelector<HTMLElement>('.day, .month-day-list-form')!, beside: head };
}

/** What a press beside the date does, then one on it, on a card that is as it was in between. */
async function pressed(form: DayForm, tap: Tap, full: boolean): Promise<[string, string]> {
  const card = await mount(form, tap, full);
  if (form.lanes) expect(card.root.querySelector('.lane-header'), 'its lanes').not.toBeNull();
  if (form.room) expect(card.root.querySelectorAll('.grid-day-header')).toHaveLength(form.room);
  const press = async (place: Place) => {
    const [before, asked] = [card.day(), card.dialogTags().length];
    await card.clickOn(placesOf(card)[place]);
    const did = card
      .dialogTags()
      .slice(asked)
      .map((tag) => (tag === DAY_PANEL_TAG ? 'panel' : tag === EVENT_POPOVER_TAG ? 'add' : tag));
    if (card.day() !== before) {
      did.push('open');
      card.element._day.leaveDay();
      await vi.advanceTimersByTimeAsync(350);
      await card.settle();
    }
    return did.join(' ') || 'nothing';
  };
  const beside = await press('beside');
  return [await press('date'), beside];
}

/** The rule: what a press on the date does, and one beside it. */
function rule(form: DayForm, tap: Tap, full: boolean): readonly [string, string] {
  if (form.day === 'open') {
    const does = full || tap === 'add-event' ? 'add' : 'nothing';
    return [does, does];
  }
  if (tap === 'add-event') return ['open', 'add'];
  return tap === 'day-panel' ? ['panel', 'panel'] : ['open', 'open'];
}

const RULED = DAY_FORMS.filter(({ day }) => day !== 'year' && day !== 'heading');

beforeEach(startDays);
afterEach(stopDays);

describe('the forms', () => {
  const formsOf = (layout: string, mode: string) =>
    DAY_FORMS.filter((form) => form.layout === layout && form.mode === mode);

  it('hold every mode, and every mode that draws lanes with them', () => {
    const places = LAYOUT_NAMES.flatMap((layout) =>
      modesOf(layout).map((mode) => ({ layout, mode })),
    );
    expect(places.length).toBeGreaterThan(10);
    const missing = places.filter(({ layout, mode }) => formsOf(layout, mode).length === 0);
    expect(missing).toEqual([]);
    const laned = places.filter((place) => appliesToMode('lanes', place));
    expect(laned.map(({ mode }) => mode)).toEqual(['list', 'day_cards', 'day', 'days']);
    expect(laned.filter(({ layout, mode }) => !formsOf(layout, mode).some((f) => f.lanes))).toEqual(
      [],
    );
  });

  it('hold what a mode of its own arranges its days by', () => {
    const own = [
      ['agenda', 'column_list', 'column_width'],
      ['agenda', 'day_cards', 'arrange'],
    ] as const;
    for (const [layout, mode, key] of own) {
      const { modes } = LAYOUTS[layout];
      expect((modes as Record<string, { own: ReadonlyArray<string> }>)[mode].own).toContain(key);
      expect(formsOf(layout, mode).some(({ block }) => block && key in block)).toBe(true);
    }
  });
});

describe('a press on a day', () => {
  describe.each([
    ['on the card', false, RULED, TAPS],
    // Where an event is added, which is what sets the date apart, on forms that keep their dates:
    // full size always draws the heading, which then names the opened day.
    [
      'at full size',
      true,
      RULED.filter(({ card }) => !card || !('toolbar' in card)),
      ['add-event'] as Tap[],
    ],
  ] as const)('%s', (_where, full, forms, taps) => {
    it.each(forms.map((form) => [form.name, form] as const))(
      '%s',
      async (_name, form) => {
        const did: Record<string, readonly string[]> = {};
        const says: Record<string, readonly string[]> = {};
        for (const tap of taps) {
          did[tap] = await pressed(form, tap, full);
          document.body.replaceChildren();
          says[tap] = rule(form, tap, full);
        }
        expect(did).toEqual(says);
      },
      30_000,
    );
  });

  it.each(RULED.filter(({ day }) => day === 'date').map((form) => [form.name, form] as const))(
    '%s: the keyboard opens it by the date’s own button',
    async (_name, form) => {
      const card = await mount(form, 'add-event', false);
      const { date, beside } = placesOf(card);
      const button = date.closest<HTMLElement>('[role="button"]')!;
      expect(button.classList.contains('day-opens-apart')).toBe(true);
      expect(button.contains(beside)).toBe(false);
      expect(button.getAttribute('aria-label')).toMatch(/^Open Day, /);
      button.focus();
      await card.key('Enter');
      expect(card.day()).not.toBeNull();
    },
    30_000,
  );
});

/** A finger's tap a browser hands to `target`, while the finger is on `under`. */
async function touchedBeside(card: Card, target: HTMLElement, under: HTMLElement) {
  Object.assign(card.root, { elementFromPoint: () => under });
  const at = { bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5 };
  const pointer = { ...at, pointerId: 1, isPrimary: true, button: 0, pointerType: 'touch' };
  target.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
  target.dispatchEvent(new PointerEvent('pointerup', pointer));
  target.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
  await vi.advanceTimersByTimeAsync(350);
  await card.settle();
}

/** What such a tap comes to: the day opened, or the day of March the new event starts on. */
const outcome = (card: Card) => {
  if (card.day()) return `opens ${card.day()}`;
  const [params] = card.dialogs() as Array<{ times?: { start: Date }; entry?: unknown }>;
  return params?.times
    ? `adds on ${params.times.start.getDate()}`
    : params
      ? 'an event'
      : 'nothing';
};

describe('a finger beside a date, which Chromium hands to a control near it', () => {
  const formOf = (name: string) => DAY_FORMS.find((form) => form.name === name)!;
  const headsOf = (card: Card) =>
    [...card.root.querySelectorAll<HTMLElement>(HEADS)].filter(
      (each) => each.textContent?.trim() && !each.parentElement!.closest('.grid-day-header'),
    );
  const dateIn = (head: HTMLElement) => head.querySelector<HTMLElement>('.day-opens-apart')!;

  it.each(['List', 'Day Cards, one row', 'Day List, beside the month'])(
    '%s: adds on the day under it, not to open the event',
    async (name) => {
      const card = await mount(formOf(name), 'add-event', false);
      const event = card.root.querySelector<HTMLElement>(
        '.event-button, .column-events .event-interactive',
      )!;
      const [head] = headsOf(card);
      const day = new Date(dayAddOn(dateIn(head))!).getDate();
      await touchedBeside(card, event, head);
      expect(outcome(card)).toBe(`adds on ${day}`);
    },
  );

  it.each(['Day Cards, one row, lanes', 'Grid, several days', 'Grid, several days, lanes'])(
    '%s: adds on the day under it, not to open the next, and still opens its own',
    async (name) => {
      const next = await mount(formOf(name), 'add-event', false);
      const [first, second] = headsOf(next);
      await touchedBeside(next, dateIn(second), first);
      expect(outcome(next)).toBe('adds on 16');
      document.body.replaceChildren();

      const own = await mount(formOf(name), 'add-event', false);
      const [head] = headsOf(own);
      await touchedBeside(own, dateIn(head), head);
      expect(outcome(own)).toBe('opens 2026-03-16');
    },
  );

  it('Full Month: adds on the day under it, not to open the one before', async () => {
    const card = await mount(formOf('Full Month'), 'add-event', false);
    const number = (day: number) =>
      [...card.root.querySelectorAll<HTMLElement>('.day-opens-apart')].find(
        (each) => dayAddOn(each) === new Date(2026, 2, day).getTime(),
      )!;
    const cell = number(18).closest('.month-date')!.previousElementSibling as HTMLElement;
    await touchedBeside(card, number(17), cell);
    expect(outcome(card)).toBe('adds on 18');
  });

  it('keeps the browser’s choice where the whole day opens', async () => {
    const card = await mount(formOf('List'), 'none written', false);
    const [head] = headsOf(card);
    await touchedBeside(card, card.root.querySelector<HTMLElement>('.event-button')!, head);
    expect(outcome(card)).toBe('an event');
  });

  it('never opens the date picker from a lane’s name over an opened day', async () => {
    const card = await mount(formOf('An opened day, lanes'), 'none written', false);
    const picker = card.root.querySelector<HTMLElement>('.toolbar-month-button')!;
    const click = () =>
      picker.dispatchEvent(
        new MouseEvent('click', { bubbles: true, composed: true, cancelable: true, detail: 1 }),
      );
    const touch = { bubbles: true, composed: true, pointerId: 1, isPrimary: true, button: 0 };
    card.root
      .querySelector('.grid-lane-heads .lane-name')!
      .dispatchEvent(new PointerEvent('pointerdown', { ...touch, pointerType: 'touch' }));
    click();
    expect(card.dialogs()).toEqual([]);
  });

  it('opens the date picker from a press of its own right after one on a lane’s name', async () => {
    const card = await mount(formOf('An opened day, lanes'), 'none written', false);
    const picker = card.root.querySelector<HTMLElement>('.toolbar-month-button')!;
    const touch = { bubbles: true, composed: true, pointerId: 1, isPrimary: true, button: 0 };
    for (const on of [card.root.querySelector('.grid-lane-heads .lane-name')!, picker]) {
      on.dispatchEvent(new PointerEvent('pointerdown', { ...touch, pointerType: 'touch' }));
      on.dispatchEvent(new PointerEvent('pointerup', { ...touch, pointerType: 'touch' }));
    }
    picker.dispatchEvent(
      new MouseEvent('click', { bubbles: true, composed: true, cancelable: true, detail: 1 }),
    );
    expect(card.dialogs()).toHaveLength(1);
  });
});

/** What the last rule of exactly this selector gives a property, outside any condition. */
const says = (selector: string, property: string) =>
  declarations(cardStyles.cssText)
    .filter((each) => each.selectors.includes(selector) && each.property === property)
    .filter(({ at }) => at.length === 0)
    .map(({ value }) => value)
    .pop();

describe('the date as a finger finds it', () => {
  /** Where the stylesheet makes something of a date's answer past its box, and how far, in px. */
  const reaches = declarations(cardStyles.cssText).filter(
    ({ property, value, at, selectors }) =>
      at.length === 0 &&
      /^inset(-block)?$/.test(property) &&
      value.includes('-') &&
      selectors.every((each) => /::(before|after)$/.test(each) && !each.includes(':focus')),
  );
  const px = (value: string) => value.split(/\s+/).map(parseFloat);

  // One line of a date is some 20px tall, two or more 48px, as measured in Chromium and WebKit.
  const LINE = 20;
  const DATES = RULED.filter(({ day }) => day === 'date');

  it.each(
    DATES.flatMap((form) =>
      (['add-event', 'none written'] as const).map((tap) => [form.name, tap, form] as const),
    ),
  )('%s, %s: is tall enough to press', async (_name, tap, form) => {
    const card = await mount(form, tap, false);
    const dates = [...card.root.querySelectorAll<HTMLElement>('.day-opens-apart, .day-add-button')];
    expect(dates.length).toBeGreaterThan(0);
    for (const date of dates) {
      const words = date.querySelector('.month-day-list-form') ?? date;
      // A date whose number stands under its weekday is tall by itself.
      if (!date.closest('.summary-day') && words === date) {
        expect(date.querySelectorAll('.weekday, .day').length, date.className).toBe(2);
        continue;
      }
      const list = date.closest('.month-days') ? 14 : 12;
      const tall = reaches
        .filter(({ selectors }) =>
          selectors.some((each) => {
            const of = each.replace(/::(before|after)$/, '');
            return words.matches(of) || date.matches(of);
          }),
        )
        .map(({ value }) => px(value.replace(/calc\([^)]*\)\)/, `-${list}px`)))
        .map(([top, , bottom = top]) => LINE - top - bottom);
      // Summary's whole row opens the day where nothing apart does, 34px tall.
      if (tap === 'none written' && date.closest('.summary-day')) continue;
      expect(Math.max(...tall), date.className).toBeGreaterThanOrEqual(34);
    }
  });

  it('leaves the row under a name its own, and the line beside a name the day’s', () => {
    // A name that stays at the top has rows scrolled under it: its reach ends with its line.
    expect(says('.month-day-list-header.day-add-button::after', 'inset-block-end')).toBe('0');
    const own = says('.day-opens-apart .month-day-list-form::before', 'inset')!;
    expect(own.split(' ').pop()).toBe('-2px');
    // Its other forms, wrapped out of sight under it, stand further off than their own room above.
    const reach = 'var(--calendar-card-date-reach, 12px)';
    expect(own).toContain(reach);
    expect(says('.day-opens-apart .month-day-list-fit', 'row-gap')).toBe(`calc(0.75em + ${reach})`);
    // And over it the next day's name comes up, whose room above would lie on it.
    const stays = '.month-days-day[data-pinned] .month-day-list-heading';
    expect(says(stays, 'z-index')).toBe('2');
  });

  it('is less in a month’s cell, whose other lines and days begin around it', () => {
    // Its number is 16px tall, 6px under the day's edge.
    const [value] = reaches
      .filter(({ selectors }) => selectors.includes('.month-date > .day-opens-apart::before'))
      .map((each) => each.value);
    expect(value).toBe('-6px min(0px, calc(100% - 22px))');
  });
});

describe('the name over a day’s list, shortened where the line has no room for it', () => {
  it.each(['Day List, under the month', 'Day List, beside the month'])(
    '%s: only the form shown takes the press, and the line’s spare room is the day’s',
    async (name) => {
      const form = DAY_FORMS.find((each) => each.name === name)!;
      const card = await mount(form, 'add-event', false);
      const button = card.root.querySelector<HTMLElement>('.month-day-list-header > *')!;
      const drawn = [...button.querySelectorAll('.month-day-list-form')];
      expect(drawn.length).toBeGreaterThan(3);
      // Every form, whichever the width shows, is followed by the box that takes the spare room.
      for (const each of drawn) {
        expect(each.nextElementSibling?.className).toBe('month-day-list-room');
      }
      document.body.replaceChildren();
      const whole = await mount(form, 'none written', false);
      expect(whole.root.querySelector('.month-day-list-room')).toBeNull();
    },
  );

  it('is as wide as its words, by the stylesheet', () => {
    const button = '.month-day-list-header > .day-opens-apart';
    const shown = '.day-opens-apart .month-day-list-form';
    expect(says(button, 'pointer-events')).toBe('none');
    expect(says(shown, 'pointer-events')).toBe('auto');
    expect(says(shown, 'width')).toBe('max-content');
    // A greatest width would keep a form too long for the line on it, and a form that grows, as one
    // that is no button does, would take the spare room.
    expect(says(shown, 'max-width')).toBeUndefined();
    expect(says(shown, 'flex')).toBe('none');
    expect(says('.day-opens-apart .month-day-list-room', 'flex')).toBe('1000000 0 0');
  });
});
