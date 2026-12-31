/**
 * Closing the to-do sidebar gives a card back what it drew without it, and opening it again what stood
 * beside it (backlog item 1088). A layout keeps a number of days a little past the width it would first
 * draw them at, so what the lists left it must not become what the whole card is fitted from.
 *
 * Each card stands beside one like it whose lists nobody opens, given the same widths.
 */

import { describe, expect, it, vi } from 'vitest';

import {
  $,
  CHORES,
  type Card,
  home,
  macrotask,
  mount,
  toggle,
  useDockMonthHarness,
  widen,
} from './helpers/dock-month';
import { pickView } from './helpers/pick-view';
import { settle } from './helpers/zero-impact';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

useDockMonthHarness();

const CLOSED = {
  toolbar: { show: true, view_switcher_layouts: ['column', 'grid', 'list'] },
  todo_lists: [CHORES],
  todos: { sidebar: 'closed' },
};

const LAYOUTS: ReadonlyArray<[string, Record<string, unknown>]> = [
  [
    'Day Cards held at 5 of 7',
    { view: 'column', days_to_show: 7, column: { min_days_to_show: 5 } },
  ],
  ['Grid', { view: 'grid', days_to_show: 7 }],
  [
    'Grid in lanes',
    {
      view: 'grid',
      days_to_show: 5,
      lanes: true,
      entities: ['calendar.anna', 'calendar.ben', 'calendar.cleo'],
      time_grid: { min_lane_width: 80 },
    },
  ],
];

/** The layout, its mode and its days, and the page they are on. */
const stands = (card: Card) => ({
  view: card.effectiveView,
  mode: $(card, 'button.mode-button')?.textContent?.trim(),
  days: card.shadowRoot!.querySelectorAll('.day-column, .grid-day-header').length,
  dates: $(card, '.toolbar-range-text')?.textContent?.trim().replace(/\s/g, ' '),
  scrolls: (card as unknown as { _scroll: { daysScrollPx: number } })._scroll.daysScrollPx,
});

/** Two cards alike, their lists closed, at 1,400 px. */
async function pair(layout: Record<string, unknown>): Promise<[Card, Card]> {
  const hass = home();
  const cards = [
    await mount({ ...CLOSED, ...layout }, hass),
    await mount({ ...CLOSED, ...layout }, hass),
  ] as [Card, Card];
  await widen(cards, 1400);
  return cards;
}

/** Turns both a page on. */
async function turn(cards: Card[]): Promise<void> {
  for (const card of cards) {
    $(card, '.date-navigation-segment:last-child')!.click();
  }
  await settle(cards);
}

/** Shrinking, which is when a layout keeps days it would not draw afresh. */
const WIDTHS = Array.from({ length: 19 }, (_, at) => 1100 - 20 * at);

/** The layouts, each through one half of them. */
const HALVES = LAYOUTS.flatMap(([name, layout]) =>
  [WIDTHS.slice(0, 10), WIDTHS.slice(9)].map(
    (widths) => [name, `${widths[0]} to ${widths[9]} px`, layout, widths] as const,
  ),
);

describe('closing the to-do sidebar gives the card back what it drew', () => {
  it('holds six days again that the card keeps past the width it first draws them at', async () => {
    const [card] = await pair(LAYOUTS[0][1]);
    await widen([card], 1000);
    await widen([card], 920);
    expect(stands(card)).toMatchObject({ view: 'column', days: 6 });
    await toggle(card);
    expect(stands(card)).toMatchObject({ view: 'column', days: 5 });
    await toggle(card);
    expect(stands(card)).toMatchObject({ view: 'column', days: 6 });
  });

  it.each(HALVES)(
    '%s, from %s, its page turned, and opened again',
    async (_, __, layout, widths) => {
      const [card, untouched] = await pair(layout);
      await turn([card, untouched]);
      const counts = new Set<number>();
      for (const width of widths) {
        await macrotask();
        await widen([card, untouched], width);
        const before = stands(untouched);
        expect(stands(card), `${width} px`).toEqual(before);
        await toggle(card);
        const beside = stands(card);
        await toggle(card);
        expect(stands(card), `${width} px, closed`).toEqual(before);
        await toggle(card);
        expect(stands(card), `${width} px, opened again`).toEqual(beside);
        await toggle(card);
        counts.add(before.days - beside.days);
      }
      expect(Math.max(...counts)).toBeGreaterThan(0);
    },
  );

  it.each(LAYOUTS)('%s, resized while they were open', async (_, layout) => {
    const [card, untouched] = await pair(layout);
    for (const [at, width] of WIDTHS.entries()) {
      await macrotask();
      await widen([card, untouched], width);
      if (at % 4 === 1 || at % 4 === 3) await toggle(card);
      if (at % 4 === 3 || at % 4 === 0) {
        expect(stands(card), `${width} px`).toEqual(stands(untouched));
      }
    }
  });

  it.each(LAYOUTS)('%s, opened again where it had grown beside them', async (_, layout) => {
    const [card] = await pair(layout);
    await widen([card], 740);
    await toggle(card);
    for (const width of [...WIDTHS].reverse()) {
      await macrotask();
      await widen([card], width);
      const beside = stands(card);
      await toggle(card);
      await toggle(card);
      expect(stands(card), `${width} px`).toEqual(beside);
    }
  });

  it.each(LAYOUTS)('%s, told the same configuration while they were open', async (_, layout) => {
    const [card, untouched] = await pair(layout);
    for (const width of WIDTHS) {
      await macrotask();
      await widen([card, untouched], width);
      await toggle(card);
      card.setConfig({
        type: 'custom:calendar-card-pro',
        entities: ['calendar.anna'],
        ...CLOSED,
        ...layout,
      });
      await settle([card]);
      await toggle(card);
      expect(stands(card), `${width} px`).toEqual(stands(untouched));
    }
  });

  it.each([
    ['goes back to the page left for the day read to stay in view', false],
    ['stays on a page turned to since', true],
  ])('%s', async (_, turned) => {
    const [card] = await pair(LAYOUTS[0][1]);
    await turn([card]);
    await widen([card], 1000);
    const before = stands(card);
    // Read out of the events' places on the page, which happy-dom has none of.
    const reading = (card as unknown as { _reading: { hold(): unknown } })._reading;
    const read = vi.spyOn(reading, 'hold').mockReturnValue({ day: '2026-12-02', page: null });
    await toggle(card);
    expect([before.dates, stands(card).dates]).toEqual(['Nov 27 – Dec 2', 'Dec 2 – 6']);
    if (turned) {
      await turn([card]);
      read.mockReturnValue(null);
    }
    await toggle(card);
    expect(stands(card)).toEqual(turned ? { ...before, dates: 'Dec 7 – 12' } : before);
  });

  it.each([1100, 980, 900, 860, 820, 780])(
    'gives a layout picked beside them the days a pick gives it, at %i px',
    async (width) => {
      const seen: Array<ReturnType<typeof stands>[]> = [];
      // One after the other, as what a device chose is stored for both.
      for (const open of [false, true]) {
        localStorage.clear();
        const card = await mount({ ...CLOSED, view: 'list', days_to_show: 7 }, home());
        await widen([card], width);
        const drawn: ReturnType<typeof stands>[] = [];
        for (const view of ['column', 'grid'] as const) {
          if (open) await toggle(card);
          await pickView(card, view);
          await settle([card]);
          if (open) await toggle(card);
          drawn.push(stands(card));
        }
        seen.push(drawn);
        card.remove();
      }
      expect(seen[1]).toEqual(seen[0]);
      expect(seen[0].map(({ view }) => view)).toEqual(['column', 'grid']);
    },
  );
});
