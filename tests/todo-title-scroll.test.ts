/**
 * Scroll Long Titles on the to-dos of a calendar day (backlog item 1038): in List, in Columns and
 * in Month's Day List and Day Panel a to-do's title is drawn as an event's scrolling title is, in
 * the classes the card measures and moves, so the card's one title motion runs both. Everywhere
 * else a to-do keeps its own title. The real `todos.js` behind the card's own loader; what a
 * browser lays out, the widths included, is handed in.
 *
 * Friday, November 20, 2026, 10:00 UTC. Every name is invented.
 */

import { describe, expect, it, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { layOutMonthList } from './helpers/month-geometry';
import { pushed } from './helpers/todo-fakes';
import {
  ANNA,
  CHORES,
  type Card,
  SHOPPING,
  home,
  mount,
  text,
  useMoveCard,
} from './helpers/todo-move-card';
import { deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { partOn } from '../src/rendering/editor/views/pick';
import { todoStyles } from '../src/todos/styles';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

const LONG = 'Call the electrician about an extra circuit for the garage';
const TODAY = [
  pushed('p1', LONG, { due: '2026-11-20' }),
  pushed('p2', 'להשקות את הצמחים', { due: '2026-11-20' }),
];
const ON = { scroll_long_titles: true, todo_lists: [CHORES, SHOPPING] };

/** The titles of the to-dos in the rows of the calendar's days. */
const dayTitles = (root: ParentNode) => [
  ...root.querySelectorAll<HTMLElement>('.todo-cell .todo-title'),
];

/** What a title scrolls with: the box that clips it, and the words that move. */
const scrolling = (title: Element) => ({
  row: title.matches('.summary-scroll'),
  clip: title.querySelector<HTMLElement>(':scope > .event-title.title-scrollable'),
  words: title.querySelector<HTMLElement>(
    ':scope > .event-title.title-scrollable > .event-title-scroll',
  ),
});

describe('a to-do’s title on a calendar day with scroll_long_titles', () => {
  useMoveCard();

  it.each(['list', 'column'])('is drawn as an event’s scrolling title in %s', async (view) => {
    const card = await mount({ ...ON, view }, home(), TODAY);
    const titles = dayTitles(card.shadowRoot!);
    expect(titles.map(text)).toEqual([LONG, 'להשקות את הצמחים']);
    for (const title of titles) {
      const { row, words } = scrolling(title);
      expect(row).toBe(true);
      expect(text(words)).toBe(text(title));
      expect(title.closest('.todo-cell')!.matches('.todo-scrolls')).toBe(true);
    }
    // In its own direction, as an event's, so the cut and the motion start from its beginning.
    expect(titles.map((title) => scrolling(title).clip!.getAttribute('dir'))).toEqual([
      'ltr',
      'rtl',
    ]);
  });

  it('is drawn so in a narrow month’s Day List', async () => {
    const unlayOut = layOutMonthList({ room: 400 });
    try {
      const card = await mount({ ...ON, view: 'month' }, home(), TODAY);
      deliverWidth(card, 375);
      vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
      await settle([card]);
      const titles = dayTitles(card.shadowRoot!.querySelector('.month-day-list')!);
      expect(titles.map(text)).toEqual([LONG, 'להשקות את הצמחים']);
      for (const title of titles) expect(scrolling(title).words).not.toBeNull();
    } finally {
      unlayOut();
    }
  });

  it.each([
    [{ month: { scroll_long_titles: true } }, true],
    [{ time_grid: { scroll_long_titles: true } }, false],
  ])('follows Month in the Day Panel, from Grid too: %o', async (blocks, drawn) => {
    const card = (await mount(
      { ...ON, scroll_long_titles: false, view: 'grid', ...blocks },
      home(),
      TODAY,
    )) as Card & { _openDayPanel(day: Date, anchor: HTMLElement): void };
    let panel: (HTMLElement & { hass: unknown; showDialog(params: unknown): void }) | undefined;
    card.addEventListener('show-dialog', (ev) => {
      const { dialogTag, dialogParams } = (ev as CustomEvent).detail;
      panel = document.createElement(dialogTag) as typeof panel;
      panel!.hass = card.hass;
      panel!.showDialog(dialogParams);
      document.body.appendChild(panel!);
    });
    card._openDayPanel(new Date(), card);
    await settle([card, panel as never]);
    const titles = dayTitles(panel!.shadowRoot!);
    expect(titles.map(text)).toEqual([LONG, 'להשקות את הצמחים']);
    for (const title of titles) expect(scrolling(title).words !== null).toBe(drawn);
  });

  it.each([
    [false, true],
    [true, false],
  ])(
    'follows the Day List a narrow Month gives way to, the card’s %s and its %s',
    async (whole, own) => {
      // No mode is written: the Month turns into its Day List by itself, and so do its events.
      const unlayOut = layOutMonthList({ room: 400 });
      try {
        const card = await mount(
          {
            config_version: 8,
            entities: undefined,
            profiles: [{ name: 'Anna', calendars: [ANNA], todo_lists: [CHORES] }],
            view: 'month',
            scroll_long_titles: whole,
            month: { day_list: { scroll_long_titles: own } },
          },
          home(),
          // Nothing lays out here, so the list stands on the month's first day.
          TODAY.map((item) => ({ ...item, due: '2026-11-01' })),
        );
        deliverWidth(card, 375);
        vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
        await settle([card]);
        const titles = dayTitles(card.shadowRoot!.querySelector('.month-day-list')!);
        expect(titles.map(text)).toEqual([LONG, 'להשקות את הצמחים']);
        for (const title of titles) expect(scrolling(title).words !== null).toBe(own);
      } finally {
        unlayOut();
      }
    },
  );

  const cards: ReadonlyArray<readonly ['list' | 'column' | 'month', unknown]> = [
    ...(['list', 'column'] as const).flatMap((view) =>
      [undefined, null, false, true].map((whole) => [view, whole] as const),
    ),
    ['month', false],
    ['month', true],
  ];
  it.each(cards)(
    'scrolls in %s wherever the events beside it do, the card’s %s, whatever its own',
    async (view, whole) => {
      const unlayOut = view === 'month' ? layOutMonthList({ room: 400 }) : undefined;
      const drawn: boolean[] = [];
      try {
        for (const own of [undefined, null, false, true]) {
          const at = home();
          at.hass.callApi = (() =>
            Promise.resolve([
              {
                summary: 'Lunch with Ben at the old harbor',
                start: { dateTime: '2026-11-20T12:00:00Z' },
                end: { dateTime: '2026-11-20T13:00:00Z' },
              },
            ])) as Types.Hass['callApi'];
          const card = await mount(
            { ...ON, view, scroll_long_titles: whole, [view]: { scroll_long_titles: own } },
            at,
            TODAY,
          );
          if (view === 'month') {
            deliverWidth(card, 375);
            vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
            await settle([card]);
          }
          const root = card.shadowRoot!.querySelector(
            view === 'month' ? '.month-day-list' : '.content-container',
          )!;
          const event = [...root.querySelectorAll('.event-title:not(.todo-title-text)')].find(
            (title) => text(title)?.startsWith('Lunch with Ben'),
          );
          expect(event, `${own}`).toBeDefined();
          const scrolls = event!.querySelector('.event-title-scroll') !== null;
          const titles = dayTitles(root);
          expect(titles, `${own}`).toHaveLength(2);
          for (const title of titles) {
            expect(scrolling(title).words !== null, `${own}`).toBe(scrolls);
          }
          drawn.push(scrolls);
          card.remove();
          localStorage.clear();
        }
      } finally {
        unlayOut?.();
      }
      expect(drawn.slice(2)).toEqual([false, true]);
    },
  );

  it('follows the layout’s own block', async () => {
    const setup = { ...ON, scroll_long_titles: false, column: { scroll_long_titles: true } };
    const columns = await mount({ ...setup, view: 'column' }, home(), TODAY);
    expect(scrolling(dayTitles(columns.shadowRoot!)[0]).words).not.toBeNull();
    const list = await mount({ ...setup, view: 'list' }, home(), TODAY);
    expect(scrolling(dayTitles(list.shadowRoot!)[0]).words).toBeNull();
  });

  it('keeps its label out of the words that move', async () => {
    const card = await mount(
      { ...ON, view: 'list', todo_lists: [{ entity: CHORES, label: 'Home' }, SHOPPING] },
      home(),
      TODAY,
    );
    const [title] = dayTitles(card.shadowRoot!);
    expect(text(title.querySelector(':scope > .todo-label'))).toBe('Home');
    expect(text(scrolling(title).words)).toBe(LONG);
  });

  it('is measured and marked by the card where it is too long, as an event’s is', async () => {
    const card = (await mount({ ...ON, view: 'list' }, home(), TODAY)) as Card & {
      _measureTitleScroll(): void;
    };
    const [long, short] = dayTitles(card.shadowRoot!).map(scrolling);
    for (const [title, width] of [
      [long, 300],
      [short, 80],
    ] as const) {
      Object.defineProperty(title.words!, 'offsetWidth', { value: width, configurable: true });
      Object.defineProperty(title.clip!, 'clientWidth', { value: 100, configurable: true });
    }
    card._measureTitleScroll();
    expect(long.clip!.classList.contains('title-overflowing')).toBe(true);
    expect(long.clip!.style.getPropertyValue('--calendar-card-title-scroll-distance')).toBe(
      '200px',
    );
    expect(short.clip!.classList.contains('title-overflowing')).toBe(false);
  });

  it('stays part of its list for a pick from the preview', async () => {
    const card = await mount({ ...ON, view: 'list' }, home(), TODAY);
    const { words } = scrolling(dayTitles(card.shadowRoot!)[0]);
    const path: Element[] = [];
    for (let at: Element | null = words; at; at = at.parentElement) path.push(at);
    expect(partOn(path)?.target).toEqual({ todoList: true });
  });

  it.each(['list', 'column'])(
    'leaves a to-do’s title as it was in %s where it is off',
    async (view) => {
      const card = await mount({ ...ON, scroll_long_titles: false, view }, home(), TODAY);
      const [title] = dayTitles(card.shadowRoot!);
      expect(title.className).toBe('todo-title');
      expect(title.childElementCount).toBe(0);
      expect(title.closest('.todo-cell')!.matches('.todo-scrolls')).toBe(false);
    },
  );

  it('leaves every other to-do as it is: the sidebar, a wide month and Grid’s band', async () => {
    for (const view of ['list', 'month', 'grid']) {
      const card = await mount({ ...ON, view, todos: { sidebar: 'open' } }, home(), TODAY);
      const root = card.shadowRoot!;
      expect(root.querySelector('.todo-sb .todo-title'), view).not.toBeNull();
      const moving = [...root.querySelectorAll('.event-title-scroll')].filter(
        (words) => text(words) === LONG && !words.closest('.todo-cell'),
      );
      expect(moving, view).toEqual([]);
      card.remove();
    }
  });
});

describe('the look of a to-do’s scrolling title', () => {
  const of = (selector: string) =>
    Object.fromEntries(
      declarations(String(todoStyles))
        .filter((each) => each.selectors.includes(selector))
        .map(({ property, value }) => [property, value]),
    );

  it('keeps the to-do’s own ink, and what stands beside the words at its width', () => {
    expect(of('.todo-cell.todo-scrolls .todo-title > .todo-title-text')).toMatchObject({
      flex: '0 1 auto',
      color: 'inherit',
      'font-weight': 'inherit',
    });
    expect(of('.todo-cell.todo-scrolls .todo-title > :not(.todo-title-text)')).toEqual({
      flex: 'none',
    });
  });

  it('lays its line out as an event’s: the label’s parts on it, centered, cut at the row’s edge', () => {
    expect(of('.todo-cell.todo-scrolls .todo-title > .todo-label')).toMatchObject({
      display: 'contents',
    });
    expect(of('.todo-cell.todo-scrolls .todo-title')).toMatchObject({
      'align-items': 'center',
      overflow: 'hidden',
      'overflow-x': 'clip',
      'overflow-y': 'visible',
    });
    // As a grid, WebKit set the row's height before a wrapped label had its width.
    expect(of('.todo-cell.todo-scrolls > .todo-row')).toEqual({ display: 'flex' });
    expect(of('.todo-cell.todo-scrolls > .todo-row > .todo-body')).toEqual({
      flex: '1 1 0',
      'min-inline-size': '0',
    });
    // The button a list that can't be changed draws its whole row in is a grid too.
    expect(of('.todo-cell.todo-scrolls .todo-body.todo-body-whole')).toEqual({ display: 'flex' });
    expect(of('.todo-cell.todo-scrolls .todo-body-whole > .todo-text')).toEqual({
      flex: '1 1 0',
      'min-inline-size': '0',
    });
    // What the circle and a time beside the title are set on, whatever leads the line.
    expect(of('.todo-cell.todo-scrolls .todo-title::before')).toEqual({
      content: expect.stringContaining('200B'),
      flex: 'none',
      'inline-size': '0',
    });
  });

  it('keeps its label whole or gives the title a line below, as the card measures', () => {
    // The marks are set in scroll-label-width.test.ts.
    expect(of('.todo-cell.todo-scrolls .todo-title[data-scroll-labels] > .todo-label > *')).toEqual(
      { 'flex-shrink': '0', 'white-space': 'nowrap' },
    );
    expect(of('.todo-cell.todo-scrolls .todo-title[data-scroll-below]')).toEqual({
      'flex-wrap': 'wrap',
    });
    // What breaks the line, and then the priority and the title on the next.
    const below = '.todo-cell.todo-scrolls .todo-title[data-scroll-below]';
    expect(of(`${below}::after`)).toMatchObject({ order: '1', 'flex-basis': '100%' });
    expect(of(`${below} > .todo-priority`)).toEqual({ order: '2' });
    expect(of(`${below} > .todo-title-text`)).toEqual({ order: '2', flex: '1 1 1px' });
  });

  it('keeps a time beside it on the same line', () => {
    // Whatever stands before it, it keeps a useful start, a priority counted, or the time goes below.
    const title = '.todo-cell.todo-scrolls.todo-time-beside .todo-title';
    expect(of(title)).toEqual({ flex: '1 1 2em', 'min-inline-size': '0' });
    expect(of(`${title}:has(> .todo-priority)`)).toEqual({ 'flex-basis': '3.25em' });
    expect(of('.todo-cell.todo-scrolls.todo-time-beside .todo-meta')).toMatchObject({
      flex: 'none',
      'max-inline-size': 'calc(60% - 12px)',
    });
    // Where the title is on the line below its label, the time stands on that line with it.
    const below =
      '.todo-cell.todo-scrolls.todo-time-beside .todo-title[data-scroll-below] + .todo-meta';
    expect(of(below)).toEqual({
      'flex-direction': 'row',
      'align-items': 'baseline',
      'align-self': 'flex-end',
    });
    expect(of(`${below}::before`)).toMatchObject({ content: expect.stringContaining('200B') });
  });
});

describe('an event’s look on a to-do’s label and its Grid marker', () => {
  const of = (selector: string) =>
    declarations(String(todoStyles))
      .filter((each) => each.selectors.includes(selector))
      .map(({ property, value }) => `${property}: ${value}`);

  it('draws a list’s words in the row’s own weight, as a calendar’s before an event', () => {
    expect(of(':where(.todo-cell .todo-title > .todo-label)')).toEqual(['font-weight: normal']);
  });

  it('keeps those words in the text color beside a title in event_color', () => {
    expect(
      of('.todo-cell .todo-row:not(.todo-completed):not(.todo-overdue) .todo-title > .todo-label'),
    ).toEqual(['color: var(--primary-text-color)']);
  });

  it('takes event_color for its title in Grid, its label in the text color beside it', () => {
    const color = 'color: var(--calendar-card-color-event, var(--primary-text-color))';
    for (const part of ['.todo-grid-pill', '.todo-grid-marker']) expect(of(part)).toContain(color);
    expect(of('.todo-grid-marker:not(.todo-completed) > .todo-grid-label')).toEqual([
      'color: var(--primary-text-color)',
    ]);
    // Overdue, unsaved and completed keep the inks they have, whatever color is written.
    for (const state of ['overdue', 'unsaved']) {
      expect(of(`.todo-grid-marker.todo-${state} .todo-grid-title`)).toHaveLength(1);
    }
    expect(of('.todo-grid-marker.todo-completed')).toHaveLength(1);
  });

  it('keeps a scrolling title a start in Grid, its label’s words cut before it', () => {
    // What gives way after them is todo-marker-fit.test.ts's.
    const fits = ".todo-grid-marker[data-yields~='fit']";
    expect(of('.todo-grid-scrolls > .todo-grid-title')).toContain('color: inherit');
    expect(of(`${fits} > .todo-grid-title`)).toEqual([
      'flex: 1 0 clamp(2em, 40%, 4em)',
      'max-inline-size: max-content',
    ]);
    expect(of(".todo-grid-scrolls[data-yields~='fit'] > .todo-grid-title")).toEqual([
      'flex-basis: 2em',
    ]);
    expect(of(`${fits} > .todo-grid-label > .todo-label`)).toEqual([
      'min-inline-size: 0',
      'overflow: hidden',
      'text-overflow: ellipsis',
    ]);
  });
});
