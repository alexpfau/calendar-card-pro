/**
 * Cards, calendars and sizes by chance, whose columns are read through from one end to the other: every
 * item is shown, once, and the way back leads over the same places. Split across the files named by
 * `COLUMNS_WALK`, since a run keeps every card it drew and these are many.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  $,
  type CardUnderTest,
  all,
  area,
  columns,
  controller,
  fake,
  mount,
  press,
  setUpColumns,
  settle,
  turn,
} from './columns-lab';
import { size } from './columns-layout';
import { shardIndices } from './file-shards';

/** The files the walk is split across. */
export const COLUMNS_WALK = { prefix: 'list-columns-walk', count: 4 } as const;

/**
 * Walks one shard's cards.
 *
 * @param shard - The shard, from 1
 */
export function walkColumns(shard: number): void {
  const mine = <T>(cases: T[]): T[] =>
    shardIndices(cases.length, shard, COLUMNS_WALK.count).map((at) => cases[at]);

  describe('reading on', () => {
    /** Numbers that come out the same every time. */
    const random = (seed: number) => (below: number) => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return (seed >>> 8) % below;
    };

    /** The rows of days in the columns in view, or of every day in one column: date and title. */
    function inView(card: CardUnderTest): string[] {
      const list = $(card, '.list-columns.beside');
      const parts = list ? [...list.children] : all(card, '.day-table');
      const first = list
        ? Math.round(area(card).scrollLeft / (parseFloat($(card, '.list-part')!.style.width) + 16))
        : 0;
      let column = 0;
      return parts.flatMap((part) => {
        if (part.classList.contains('list-break')) column += 1;
        if (list && (column < first || column >= first + controller(card)!._layout!.inView))
          return [];
        return [...part.querySelectorAll('.event-title')].map(
          (each) =>
            `${part.querySelector('.day')!.textContent!.trim()} ${each.textContent!.trim()}`,
        );
      });
    }

    const page = (card: CardUnderTest) =>
      (card as unknown as { _pages: { pageRequested: string | null } })._pages.pageRequested ??
      '2026-06-17';

    /** A card, its calendars and its room, all by chance. */
    function anyCard(seed: number) {
      const chance = random(seed);
      const one = <T>(...of: T[]): T => of[chance(of.length)];
      const days = 1 + chance(5);
      const some = () =>
        Object.fromEntries(
          Array.from(
            { length: 24 },
            (_, at) => [7 + at, one(0, 1, 2, 4, 7, 12, 26)] as const,
          ).filter(([, count]) => count > 0),
        );
      fake.june = some();
      fake.ben = Object.fromEntries(
        Object.entries(some()).map(([day, count]) => [
          day,
          Array.from({ length: Math.min(3, count as number) }, (_, at) => `Ben ${day}-${at * 7}`),
        ]),
      );
      fake.trips = Array.from({ length: chance(3) }, () => 7 + chance(20)).map((from) => [
        from,
        from + 1 + chance(3),
      ]);
      const [width, column] = [380 + chance(1100), `${200 + chance(300)}px`];
      Object.assign(size, { width, column, screen: 440 + chance(320) });
      const kind = seed % 6;
      return {
        days,
        list: {
          columns: one<string | number>('auto', 'auto', 2, 3),
          ...(kind === 1 && { event_order: 'latest_first' }),
          ...(kind === 2 && { skip_first_events: 1 + chance(20) }),
          ...(kind === 3 && { compact_events_to_show: 5 + chance(40) }),
          ...(kind === 4 && { compact_days_to_show: 1 + chance(days) }),
        },
        more: {
          days_to_show: days,
          show_empty_days: chance(3) === 0,
          profiles: [
            {
              calendars: [
                { entity: 'calendar.anna', ...(kind === 5 && { compact_events_to_show: 9 }) },
                'calendar.ben',
              ],
            },
          ],
        },
      };
    }

    /** What one column shows of a card's first pages, up to one of them, each in the order read. */
    async function oneColumn({ list, more }: ReturnType<typeof anyCard>, last: number) {
      const card = await mount({ ...list, columns: 1 }, more);
      const pages = [inView(card)];
      while (pages.length <= last) {
        await turn(card, 2);
        pages.push(inView(card));
      }
      card.remove();
      return pages;
    }

    const goTo = async (card: CardUnderTest, day: number) => {
      const { _pages } = card as unknown as { _pages: { goToPage(day: Date): void } };
      _pages.goToPage(new Date(2026, 5, day));
      await settle(card);
    };

    const cards = (count: number) => Array.from({ length: count }, (_, seed) => seed);

    // Both pages in one walk: what a stop remembers of the page before is what the way back goes by. Out
    // and back are a test each, on one card: together they took a slow runner as long as a test may.
    describe.each(mine(cards(36)))('card %i', (seed) => {
      setUpColumns(beforeAll, afterAll);

      let card: CardUnderTest;
      const left: string[] = [];
      const state = () => [page(card), ...columns(card), area(card).scrollLeft].join(' ');

      it('shows by › and by hand what one column does, once', async () => {
        const any = anyCard(seed);
        const shown = (await oneColumn(any, 1)).flat();
        const till = 17 + 2 * any.days;
        const end = `2026-06-${till}`;
        const day = (row: string) => row.split(' ')[0];
        card = await mount(any.list, any.more);
        const chance = random(seed + 100);
        /** Every row in view, stop by stop, as it is and with nothing left out. */
        const stops: string[][] = [inView(card)];
        while (page(card) < end) {
          let now = inView(card);
          if (chance(3) === 0) {
            await press(card, 'ArrowRight');
            now = inView(card);
            stops.push(now);
          }
          const every = all(card, '.day-table').flatMap((table) =>
            [...table.querySelectorAll('.event-title')].map(
              (each) =>
                `${table.querySelector('.day')!.textContent!.trim()} ${each.textContent!.trim()}`,
            ),
          );
          const last = now[now.length - 1];
          const goesOn =
            last && every.slice(every.indexOf(last) + 1).some((row) => day(row) === day(last));
          const read = new Set(stops.flat());
          left.push(state());
          await turn(card, 2);
          if (page(card) >= end) break;
          // Another stop shows again only the day the last one ended in, from its start.
          const next = inView(card);
          const again = next.filter((row) => read.has(row));
          if (again.length > 0) {
            expect(goesOn && day(next[0]) === day(last)).toBe(true);
            expect(new Set(again.map(day))).toEqual(new Set([day(last)]));
          }
          stops.push(next);
          expect(stops.length).toBeLessThan(200);
        }
        const first = [...new Set(stops.flat())];
        expect(first.filter((row) => parseInt(row) >= 17 && parseInt(row) < till)).toEqual(shown);
      });

      it('goes back by ‹ over the same stops, each as it was left', async () => {
        expect(left.length).toBeGreaterThan(0);
        for (const each of left.reverse()) {
          await turn(card, 0);
          expect(state()).toBe(each);
        }
      });
    });

    describe('from a day nothing led to', () => {
      setUpColumns();

      it.each(mine(cards(18)))('passes over nothing by ‹ either (card %i)', async (seed) => {
        const any = anyCard(seed + 50);
        const shown = (await oneColumn(any, 1)).flat();
        const card = await mount(any.list, any.more);
        await goTo(card, 17 + 2 * any.days);
        const back = new Set<string>();
        for (
          let presses = 0;
          page(card) > '2026-06-17' || area(card).scrollLeft > 0;
          presses += 1
        ) {
          expect(presses).toBeLessThan(200);
          await turn(card, 0);
          inView(card).forEach((row) => back.add(row));
        }
        expect(shown.filter((row) => !back.has(row))).toEqual([]);
      });
    });
  });
}
