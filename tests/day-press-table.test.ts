/**
 * What a press on a day's date and one beside it do, in every form a day is drawn in, on the card
 * and at full size, by what the card writes for a day's tap (backlog item 966). One rule: where the
 * rest of the day adds an event, the date alone opens the day; where it opens the day too, the two
 * are one press area. The forms are one list (`helpers/day-press-forms.ts`), which the table in a
 * browser is measured from as well.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DAY_FORMS, DAY_TAPS, type DayForm, dayFormCard } from './helpers/day-press-forms';
import { cardWithDays, startDays, stopDays } from './helpers/opened-day-card';
import { LAYOUTS, LAYOUT_NAMES, appliesToMode, modesOf } from '../src/config/v8/layouts';
import { dayAddOn } from '../src/rendering/activation';
import { DAY_PANEL_TAG, EVENT_POPOVER_TAG } from '../src/rendering/dialog-names';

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
      ['agenda', 'list', 'columns'],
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
