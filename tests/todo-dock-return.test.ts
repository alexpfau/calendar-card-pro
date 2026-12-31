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

/** The layouts, each through a third of them, so no case nears its limit on a slow runner. */
const PARTS = LAYOUTS.flatMap(([name, layout]) =>
  [0, 6, 12].map((from) => {
    const widths = WIDTHS.slice(from, from + 7);
    return [name, `${widths[0]} to ${widths[6]} px`, layout, widths] as const;
  }),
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

  it.each(PARTS)(
    '%s, from %s, its page turned, and opened again',
    async (_, __, layout, widths) => {
      const [card, untouched] = await pair(layout);
      await turn([card, untouched]);
      let changed = 0;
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
        // Fewer days, or as many that scroll.
        if (beside.days < before.days || beside.scrolls !== before.scrolls) changed += 1;
      }
      expect(changed).toBeGreaterThan(0);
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

  it.each(PARTS)(
    '%s, from %s, opened again where it had grown beside them',
    async (_, __, layout, widths) => {
      const [card] = await pair(layout);
      await widen([card], widths[6]);
      await toggle(card);
      for (const width of [...widths].reverse()) {
        await macrotask();
        await widen([card], width);
        const beside = stands(card);
        await toggle(card);
        await toggle(card);
        expect(stands(card), `${width} px`).toEqual(beside);
      }
    },
  );

  it.each(PARTS)(
    '%s, from %s, told the same configuration while they were open',
    async (_, __, layout, widths) => {
      const [card, untouched] = await pair(layout);
      for (const width of widths) {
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
    },
  );

  it('forgets what another configuration held', async () => {
    const layout = LAYOUTS[0][1];
    const config = (person: string) => ({
      type: 'custom:calendar-card-pro',
      entities: [`calendar.${person}`],
      ...CLOSED,
      ...layout,
    });
    const [card] = await pair(layout);
    await widen([card], 1000);
    await widen([card], 920);
    expect(stands(card).days).toBe(6);
    await toggle(card);
    card.setConfig(config('ben'));
    await settle([card]);
    if ($(card, '.todos-button')!.getAttribute('aria-expanded') === 'true') await toggle(card);
    const fresh = await mount({ ...CLOSED, ...layout, entities: ['calendar.ben'] }, home());
    await widen([fresh], 920);
    expect(stands(card)).toEqual(stands(fresh));
    expect(stands(fresh).days).toBe(5);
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
