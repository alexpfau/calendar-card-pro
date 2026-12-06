/**
 * The sidebar's fit check against the layouts' own width rules (spec §6.2, backlog item 476):
 * beside a docked sidebar, Columns and Grid keep their form, fitted at the calendar column's width
 * by the same fit the card makes of its own width, so they may draw fewer days there, and the
 * sidebar does not dock where they would fall back to List. Each case runs a card with lists, the
 * same card without, and a mirror of it without lists given the width the first card's layout
 * has (the calendar column's beside a drawn sidebar), side by side through the same widths,
 * growing and then shrinking past each threshold, and compares what each draws at every step.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { fakeTodoHass } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import * as TodoConfig from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import * as Loader from '../src/utils/todos-loader';
import { configFingerprint, writeViewChoice } from '../src/utils/view-choice';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  preview: boolean;
  requestedView: string;
  effectiveView: string;
  updateComplete: Promise<unknown>;
};

type PagingCard = Card & { _goToPage(day: Date): void; _pageRequested: string | null };

const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const CHORES = 'todo.chores';

let recorder: Recorder;

beforeEach(() => {
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  recorder.install();
  localStorage.clear();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  recorder.uninstall();
});

/** Home Assistant with one calendar and one list. */
function home(): Types.Hass {
  const fake = fakeTodoHass({
    lists: { [CHORES]: { state: '0', attributes: { supported_features: 127 } } },
  });
  return {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: { entity_id: ANNA, state: 'off', attributes: { friendly_name: 'Anna' } },
      [BEN]: { entity_id: BEN, state: 'off', attributes: { friendly_name: 'Ben' } },
    },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callApi: () => Promise.resolve([]),
    callService: () => {},
  } as unknown as Types.Hass;
}

/** Mounts a card, unmeasured. */
async function mount(config: Record<string, unknown>, hass: Types.Hass): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...config });
  card.hass = hass;
  document.body.appendChild(card);
  await settle([card]);
  return card;
}

/** Gives both cards a width, and waits for it to settle and `todos.js` to land. */
async function widen(cards: Card[], width: number): Promise<void> {
  for (const card of cards) deliverWidth(card, width);
  await vi.advanceTimersByTimeAsync(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle(cards);
}

/** What a card draws: its layout, its day columns, and whether the sidebar docks. */
function drawn(card: Card): { view: string; days: number; docked: boolean } {
  const root = card.shadowRoot!;
  return {
    view: card.effectiveView,
    days: root.querySelectorAll('.day-column, .grid-day-header').length,
    docked: !!root.querySelector('.todo-sidebar'),
  };
}

/** Widths from `from` to `to` and back, in steps. */
function sweep(from: number, to: number, step: number): number[] {
  const up: number[] = [];
  for (let width = from; width <= to; width += step) up.push(width);
  return [...up, ...[...up].reverse().slice(1)];
}

const CASES: ReadonlyArray<[string, Record<string, unknown>, number, number]> = [
  ['Columns with 4 days', { view: 'column', days_to_show: 4 }, 720, 1400],
  ['Columns with 7 days', { view: 'column', days_to_show: 7 }, 720, 1600],
  ['Grid with 7 days', { view: 'grid', days_to_show: 7 }, 720, 1600],
  ['Grid with 3 days', { view: 'grid', days_to_show: 3 }, 720, 1200],
  ['Grid with 7 days, right to left', { view: 'grid', days_to_show: 7, language: 'he' }, 720, 1600],
];

/** What one step of a sweep drew, for the failure message. */
function line(width: number, lists: ReturnType<typeof drawn>, plain: ReturnType<typeof drawn>) {
  return `${width}: ${lists.view}/${lists.days}${lists.docked ? ' docked' : ''} vs ${plain.view}/${plain.days}`;
}

describe('the sidebar’s fit check against Columns and Grid', () => {
  it.each(CASES)(
    '%s docks where it keeps its form, drawing the days the calendar column fits',
    async (_, layout, from, to) => {
      const hass = home();
      const withLists = await mount({ ...layout, todo_lists: [CHORES] }, hass);
      const without = await mount(layout, hass);
      const mirror = await mount(layout, hass);
      const seen: string[] = [];
      let docked = 0;
      let fewer = 0;
      let states = '';
      for (const width of sweep(from, to, 8)) {
        await widen([withLists, without], width);
        const lists = drawn(withLists);
        const plain = drawn(without);
        await widen([mirror], lists.docked ? TodoConfig.calendarWidth(width) : width);
        const mirrored = drawn(mirror);
        seen.push(`${line(width, lists, plain)}, mirror ${mirrored.view}/${mirrored.days}`);
        const at = `at ${width} px, after ${seen.slice(-4).join('; ')}`;
        if (lists.docked) {
          docked += 1;
          if (lists.days < plain.days) fewer += 1;
          // Docked, the layout keeps the form it has across the card, with a day at least where
          // that form has days.
          expect(lists.view, at).toBe(plain.view);
          if (lists.view !== 'list') expect(lists.days, at).toBeGreaterThan(0);
        } else {
          // Undocked, it draws what it draws across the card.
          expect({ view: lists.view, days: lists.days }, at).toEqual({
            view: plain.view,
            days: plain.days,
          });
        }
        // Either way, what a card without lists draws at the width the layout has.
        expect({ view: lists.view, days: lists.days }, at).toEqual({
          view: mirrored.view,
          days: mirrored.days,
        });
        states += lists.docked ? '1' : '0';
      }
      // Proves the sweep reached widths where the sidebar does dock, and that it docks at most
      // once on the way up and leaves at most once on the way down, never flickering at its line.
      expect(docked, seen.join('\n')).toBeGreaterThan(0);
      expect(states, seen.join('\n')).toMatch(/^0*1+0*$/);
      // A grid of seven days draws fewer of them beside the sidebar somewhere in the sweep.
      if (layout.view === 'grid' && layout.days_to_show === 7) {
        expect(fewer, seen.join('\n')).toBeGreaterThan(0);
      }
    },
    90_000,
  );

  it.each([
    ['Columns with 4 days', { view: 'column', days_to_show: 4 }],
    [
      'paging Columns with 7 days, down to 4',
      { view: 'column', days_to_show: 7, toolbar: { show: true }, column: { min_days_to_show: 4 } },
    ],
    ['Columns with 7 days', { view: 'column', days_to_show: 7 }],
  ])(
    '%s holds still at its dock line, a pixel at a time and twice at each width',
    async (_, layout) => {
      const hass = home();
      const card = await mount({ ...layout, todo_lists: [CHORES] }, hass);
      let line = 0;
      for (let width = 720; width <= 1800 && !line; width += 8) {
        await widen([card], width);
        if (drawn(card).docked) line = width;
      }
      expect(line, 'never docked').toBeGreaterThan(0);
      let states = '';
      const seen: string[] = [];
      for (const width of sweep(line - 16, line + 16, 1)) {
        await widen([card], width);
        const first = drawn(card);
        await widen([card], width);
        const again = drawn(card);
        seen.push(`${width}: ${first.view}/${first.days}${first.docked ? ' docked' : ''}`);
        expect(again, `twice at ${width} px, after ${seen.slice(-4).join('; ')}`).toEqual(first);
        states += first.docked ? '1' : '0';
      }
      // It enters on the way up and leaves on the way down, the widest it leaves at narrower than
      // where it entered by the hysteresis at least.
      expect(states, seen.join('\n')).toMatch(/^0+1+0+$/);
      const enters = line - 16 + states.indexOf('1');
      const lastDocked = line - 16 + (states.length - 1 - states.lastIndexOf('1'));
      expect(line, 'a line the layout draws, above the narrowest dock').toBeGreaterThan(
        TodoConfig.DOCK_MIN_WIDTH + 16,
      );
      expect(enters - lastDocked, seen.join('\n')).toBeGreaterThanOrEqual(
        TodoConfig.DOCK_HYSTERESIS,
      );
    },
  );

  /**
   * Backlog item 663: Automatic opens the sidebar beside Columns or Grid only where they keep
   * three days there (`TodoConfig.AUTO_DOCK_MIN_DAYS`). At 740 px a paging week keeps two days in
   * the 468 px calendar column and four across the card, so Automatic leaves the four; at 800 px it
   * keeps three in 528 px, and opens. Open docks wherever the layout keeps its form, two days
   * included, and the sidebar button still opens it under Automatic.
   */
  /**
   * Under `cramp` a fresh fit reports its floor whatever the width, so the cram check beside the
   * sidebar is made afresh as well: asked with the floor as the layout on screen, it granted the
   * band a crammed layout already drawn keeps, and Automatic opened into crammed columns 32px
   * sooner than it opens beside the list fallback. Both now open at one line.
   */
  it('opens Automatic at the same line whether three days fall back or cramp', async () => {
    const hass = home();
    const lines: number[] = [];
    for (const fallback of ['list', 'cramp']) {
      const card = await mount(
        {
          view: 'column',
          days_to_show: 7,
          toolbar: { show: true },
          todo_lists: [CHORES],
          column: { min_days_to_show: 3, min_days_fallback: fallback },
        },
        hass,
      );
      let line = 0;
      for (let width = 720; width <= 800 && !line; width += 1) {
        await widen([card], width);
        if (drawn(card).docked) line = width;
      }
      expect(drawn(card), fallback).toEqual({ view: 'column', days: 3, docked: true });
      lines.push(line);
      card.remove();
    }
    expect(lines[0]).toBeGreaterThan(TodoConfig.DOCK_MIN_WIDTH);
    expect(lines[1]).toBe(lines[0]);
  }, 120_000);

  it('opens Automatic beside a paging week only where three days stay beside it', async () => {
    const hass = home();
    const week = { view: 'column', days_to_show: 7, toolbar: { show: true } };
    const auto = await mount({ ...week, todo_lists: [CHORES] }, hass);
    const open = await mount({ ...week, todo_lists: [CHORES], todos: { sidebar: 'open' } }, hass);
    const plain = await mount(week, hass);

    await widen([auto, open, plain], 740);
    expect(drawn(plain)).toEqual({ view: 'column', days: 4, docked: false });
    expect(drawn(auto)).toEqual({ view: 'column', days: 4, docked: false });
    // A second measurement at the same width keeps it so: the four days on screen grant no
    // margin to the two the calendar column would hold.
    await widen([auto], 740);
    expect(drawn(auto)).toEqual({ view: 'column', days: 4, docked: false });
    expect(drawn(open)).toEqual({ view: 'column', days: 2, docked: true });
    expect(auto.shadowRoot!.querySelector('.todos-button')).not.toBeNull();

    await widen([auto, open, plain], 800);
    expect(drawn(auto)).toEqual({ view: 'column', days: 3, docked: true });
    expect(drawn(open)).toEqual({ view: 'column', days: 3, docked: true });
  });

  it('docks a 7-day Grid at 960 px with fewer days beside the sidebar than across the card', async () => {
    const hass = home();
    const withLists = await mount({ view: 'grid', days_to_show: 7, todo_lists: [CHORES] }, hass);
    const without = await mount({ view: 'grid', days_to_show: 7 }, hass);
    const beside = await mount({ view: 'grid', days_to_show: 7 }, hass);
    await widen([withLists, without], 960);
    await widen([beside], TodoConfig.calendarWidth(960));
    const plain = drawn(without);
    expect(plain.view).toBe('grid');
    expect(drawn(withLists)).toEqual({ view: 'grid', days: drawn(beside).days, docked: true });
    expect(drawn(beside).days).toBeLessThan(plain.days);
  });

  it('does not dock a 4-day Columns card measured first at 900 px, where it would draw List', async () => {
    const hass = home();
    const withLists = await mount({ view: 'column', days_to_show: 4, todo_lists: [CHORES] }, hass);
    const without = await mount({ view: 'column', days_to_show: 4 }, hass);
    const beside = await mount({ view: 'column', days_to_show: 4 }, hass);
    await widen([withLists, without], 900);
    await widen([beside], TodoConfig.calendarWidth(900));
    expect(drawn(without)).toEqual({ view: 'column', days: 4, docked: false });
    // Beside the sidebar it would fall back to List, so the sidebar stays out.
    expect(drawn(beside).view).toBe('list');
    expect(drawn(withLists)).toEqual({ view: 'column', days: 4, docked: false });
  });

  it('does not dock where Grid would cram its days beside the sidebar', async () => {
    const hass = home();
    const layout = {
      view: 'grid',
      days_to_show: 7,
      time_grid: { min_days_to_show: 7, min_days_fallback: 'cramp' },
    };
    const withLists = await mount({ ...layout, todo_lists: [CHORES] }, hass);
    const without = await mount(layout, hass);
    // Seven days fit across 1,000 px, and not in the 694 px calendar column, where they would
    // be narrower than their minimum width.
    await widen([withLists, without], 1000);
    expect(drawn(without)).toEqual({ view: 'grid', days: 7, docked: false });
    expect(drawn(withLists)).toEqual({ view: 'grid', days: 7, docked: false });
    // Wide enough for seven days beside it, it docks.
    await widen([withLists], 1400);
    expect(drawn(withLists)).toEqual({ view: 'grid', days: 7, docked: true });
  });

  it('docks a paging Columns card with fewer days, and refits them as ◧ closes and opens it', async () => {
    const hass = home();
    const layout = { view: 'column', days_to_show: 7, toolbar: { show: true } };
    const card = await mount({ ...layout, todo_lists: [CHORES] }, hass);
    const without = await mount(layout, hass);
    const beside = await mount(layout, hass);
    await widen([card, without], 1100);
    await widen([beside], TodoConfig.calendarWidth(1100));
    const across = drawn(without);
    const docked = drawn(beside);
    expect(across.view).toBe('column');
    expect(docked.view).toBe('column');
    expect(docked.days).toBeLessThan(across.days);
    expect(drawn(card)).toEqual({ ...docked, docked: true });
    // Each press refits the days to the width the layout now has, as a card without lists given
    // that width draws them, inside the same hysteresis band.
    const toggle = () => card.shadowRoot!.querySelector<HTMLElement>('.todos-button')!.click();
    toggle();
    await settle([card]);
    await widen([beside], 1100);
    expect(card.shadowRoot!.querySelector('.todo-sidebar')).toBeNull();
    expect(drawn(beside)).toEqual({ ...across, docked: false });
    expect(drawn(card)).toEqual({ ...across, docked: false });
    toggle();
    await settle([card]);
    await widen([beside], TodoConfig.calendarWidth(1100));
    expect(drawn(beside).view).toBe('column');
    expect(drawn(beside).days).toBeLessThan(across.days);
    expect(drawn(card)).toEqual({ ...drawn(beside), docked: true });
  });

  it('recognizes Columns home when switching from a List that undocks its sidebar', async () => {
    vi.setSystemTime(new Date('2026-06-17T10:00:00Z'));
    const card = (await mount(
      {
        todo_lists: [CHORES],
        todos: { sidebar: 'open' },
        view: 'list',
        days_to_show: 7,
        start_date: 'start_of_week',
        first_day_of_week: 'monday',
        column: { min_days_to_show: 4, min_day_width: 140 },
        toolbar: { show: true, navigation: true, view_switcher: true },
      },
      home(),
    )) as PagingCard;
    await widen([card], 760);
    expect(drawn(card)).toMatchObject({ view: 'list', docked: true });
    // A layout switch into List can carry a start date inside its home week.
    card._goToPage(new Date('2026-06-17T00:00:00Z'));
    await settle([card]);
    expect(card._pageRequested).toBe('2026-06-17');

    card.shadowRoot!.querySelector<HTMLButtonElement>('[data-view="column"]')!.click();
    await settle([card]);
    expect(drawn(card)).toMatchObject({ view: 'column', docked: false });
    expect(card._pageRequested).toBeNull();
  });

  it('docks a card being edited by the layout it draws there, not by a layout the switcher picked', async () => {
    const hass = home();
    const plain = {
      view: 'column',
      days_to_show: 4,
      toolbar: { show: true, view_switcher: true, view_switcher_layouts: ['column', 'list'] },
    };
    const layout = { ...plain, todo_lists: [CHORES] };
    // This device picked List; the editor's preview draws the configured Columns.
    writeViewChoice(
      configFingerprint({ type: 'custom:calendar-card-pro', entities: [ANNA], ...layout }),
      'list',
    );
    const card = await mount(layout, hass);
    expect(card.requestedView).toBe('list');
    card.preview = true;
    await settle([card]);
    // At 700 px, too narrow for a sidebar at all: Columns across the card.
    await widen([card], 700);
    expect(drawn(card)).toEqual({ view: 'column', days: 4, docked: false });
    // Proves the preview docks Columns, fitted at the calendar column's width: what a card
    // without lists draws there.
    const beside = await mount(plain, hass);
    for (const width of [900, 1400]) {
      await widen([card], width);
      await widen([beside], TodoConfig.calendarWidth(width));
      expect(drawn(beside).view, `${width}`).toBe('column');
      expect(drawn(beside).docked, `${width}`).toBe(false);
      expect(drawn(card), `${width}`).toEqual({ ...drawn(beside), docked: true });
    }
  });

  it('refits a docked lane grid to the calendar column when a calendar comes into view', async () => {
    const wide = '(min-width: 600px)';
    const matching = new Set<string>();
    const listeners = new Set<() => void>();
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        media: query,
        get matches() {
          return matching.has(query);
        },
        addEventListener: (_: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
      })),
    );
    try {
      const hass = home();
      // Ben's lane shows only on a wide screen: a second lane makes every day wider.
      const layout = {
        view: 'grid',
        days_to_show: 7,
        lanes: true,
        entities: [ANNA, { entity: BEN, visibility: [{ condition: 'screen', media_query: wide }] }],
      };
      const card = await mount({ ...layout, todo_lists: [CHORES] }, hass);
      const beside = await mount(layout, hass);
      const width = 1400;
      await widen([card], width);
      await widen([beside], TodoConfig.calendarWidth(width));
      expect(drawn(card)).toEqual({ ...drawn(beside), docked: true });
      matching.add(wide);
      for (const listener of [...listeners]) listener();
      await vi.advanceTimersByTimeAsync(0);
      await settle([card, beside]);
      const sidebar = card.shadowRoot!.querySelector<HTMLElement>('.todo-sidebar');
      // The card is as wide as it was: the sidebar keeps its width, and the grid refits its lanes
      // to the calendar column's width, as a card without lists that wide does.
      expect(sidebar?.style.inlineSize).toBe(`${TodoConfig.sidebarWidth(width)}px`);
      expect(drawn(beside).view).toBe('grid');
      expect(drawn(card)).toEqual({ ...drawn(beside), docked: true });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  /** A Columns card that keeps every day, with Grid in its switcher, and the same without lists. */
  const KEEPS_EVERY_DAY = {
    view: 'column',
    days_to_show: 7,
    column: { min_days_to_show: 7, min_day_width: '100px' },
    toolbar: { show: true, view_switcher: true, view_switcher_layouts: ['column', 'grid'] },
  };

  it('decides the dock again when Reset brings back a layout that does not keep its form', async () => {
    const hass = home();
    const card = await mount({ ...KEEPS_EVERY_DAY, todo_lists: [CHORES] }, hass);
    await widen([card], 960);
    expect(drawn(card)).toEqual({ view: 'column', days: 7, docked: false });
    card.shadowRoot!.querySelector<HTMLElement>('[data-view="grid"]')!.click();
    await settle([card]);
    expect(drawn(card)).toMatchObject({ view: 'grid', docked: true });
    (card as unknown as { _resetToConfiguration(): void })._resetToConfiguration();
    await settle([card]);
    // Seven columns fit across 960 px and not beside the sidebar, so it leaves them the card.
    expect(drawn(card)).toEqual({ view: 'column', days: 7, docked: false });
  });

  it('decides the dock again when editing starts and ends, for the layout drawn each time', async () => {
    const hass = home();
    const card = await mount({ ...KEEPS_EVERY_DAY, todo_lists: [CHORES] }, hass);
    await widen([card], 960);
    card.shadowRoot!.querySelector<HTMLElement>('[data-view="grid"]')!.click();
    await settle([card]);
    expect(drawn(card)).toMatchObject({ view: 'grid', docked: true });
    const grid = drawn(card);
    // The preview draws the configured Columns, which keep every day only across the card.
    card.preview = true;
    await settle([card]);
    expect(drawn(card)).toEqual({ view: 'column', days: 7, docked: false });
    // Editing over, the dashboard's Grid docks again with the days it drew.
    card.preview = false;
    await settle([card]);
    expect(drawn(card)).toEqual(grid);
  });

  it('keeps the dock a width decided before the first render, as the overlay’s card has it', async () => {
    const hass = home();
    const card = document.createElement('calendar-card-pro-dev') as Card & {
      fitToWidth(width: number): void;
    };
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      view: 'grid',
      days_to_show: 7,
      time_grid: { min_days_to_show: 6 },
      todo_lists: [CHORES],
    });
    card.hass = hass;
    // Seven days fit across 980 px; beside the sidebar six would, inside the hysteresis band.
    card.fitToWidth(980);
    document.body.appendChild(card);
    await settle([card]);
    expect(drawn(card)).toEqual({ view: 'grid', days: 7, docked: false });
  });

  it('decides the dock again for an edit that starts and ends before the first render', async () => {
    const hass = home();
    const layout = { ...KEEPS_EVERY_DAY, view: 'grid', todo_lists: [CHORES] };
    // This device picked Columns; the preview draws the configured Grid.
    writeViewChoice(
      configFingerprint({ type: 'custom:calendar-card-pro', entities: [ANNA], ...layout }),
      'column',
    );
    const card = document.createElement('calendar-card-pro-dev') as Card & {
      fitToWidth(width: number): void;
    };
    card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...layout });
    card.hass = hass;
    // Docked for the preview's Grid, then the preview ends before anything is drawn.
    card.preview = true;
    card.fitToWidth(960);
    card.preview = false;
    document.body.appendChild(card);
    await settle([card]);
    expect(card.requestedView).toBe('column');
    expect(drawn(card)).toEqual({ view: 'column', days: 7, docked: false });
  });
});
