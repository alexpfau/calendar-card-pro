/**
 * The docked sidebar beside the calendar (backlog items 619 and 662). Its heading starts at the top
 * of the dock, level with the calendar column's, its blocks the density's room under it, and its
 * panel runs on to the card's foot; the lanes' band takes the blocks' corners, which the card reads
 * and writes on the dock (`_syncDockRadius`), and is the first row of the events area. The band's
 * top is not the first block's: lining them up left a tall, empty heading over the lists.
 *
 * happy-dom lays nothing out, so where the heading and the panel stand is read from the
 * stylesheets. The pixels were measured in Chromium and WebKit, light and dark, at 747, 1,000 and
 * 1,400px, in List with lanes, Columns and Month, with three lists and one short one.
 */

import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { declarations } from './helpers/css-declarations';
import { fakeTodoHass } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import { freshCalendarWidth } from '../src/config/beside-lists';
import * as Constants from '../src/config/constants';
import { resolveTodoSetup } from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import { cardStyles } from '../src/rendering/styles';
import { todoSeamStyles } from '../src/rendering/todo-styles';
import { todoStyles } from '../src/todos/styles';
import * as Loader from '../src/utils/todos-loader';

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
  config: Types.Config;
  updateComplete: Promise<unknown>;
};

const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const CHORES = 'todo.chores';

// Its resize observers are what a width reaches the card through (`deliverWidth`).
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
  vi.restoreAllMocks();
  vi.useRealTimers();
  recorder.uninstall();
});

/** Home Assistant with two calendars and one list. */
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

/** Mounts a card at a width, and waits for `todos.js` to land. */
async function mount(config: Record<string, unknown>, width = 1100): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA, BEN], ...config });
  card.hass = home();
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, width);
  await vi.advanceTimersByTimeAsync(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
  return card;
}

const $ = (card: Card, selector: string) => card.shadowRoot!.querySelector<HTMLElement>(selector);

const LANES = { lanes: true, todo_lists: [CHORES], todos: { sidebar: 'open' } };

/** Gives every sidebar block a corner radius, then draws the card again, which reads it. */
async function corners(card: Card, radius: string): Promise<HTMLElement> {
  vi.restoreAllMocks();
  const computed = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
    element.classList.contains('todo-sb-block')
      ? ({ borderStartStartRadius: radius } as CSSStyleDeclaration)
      : computed(element, pseudo),
  );
  (card as unknown as { requestUpdate(): void }).requestUpdate();
  await settle([card]);
  return $(card, 'ha-card > .todo-dock')!;
}

describe('what the editor says of a card first opened at a width', () => {
  it.each<[string, Record<string, unknown>]>([
    ['auto', {}],
    ['open', { sidebar: 'open' }],
    ['open and wide', { sidebar: 'open', sidebar_width: 420 }],
    ['closed', { sidebar: 'closed' }],
  ])(
    'is where the card opens its sidebar, and how wide: %s',
    async (_, todos) => {
      // With date navigation, so days shed; without it seven Day Cards can end inside the band a card on
      // screen keeps, where the first measurement and the second differ.
      const toolbar = { show: true, navigation: true, todos: true };
      for (const view of ['list', 'column', 'grid', 'month'] as const) {
        for (const width of [700, 768, 1000, 1280]) {
          const card = await mount(
            {
              view,
              toolbar,
              days_to_show: 7,
              todo_lists: [CHORES],
              todos,
              list: { columns: 'auto' },
            },
            width,
          );
          const setup = resolveTodoSetup({}, card.config);
          const drawn = (card as unknown as { _layoutWidth(px: number): number })._layoutWidth(
            width,
          );
          expect(freshCalendarWidth(setup, view, card.config, width), `${view} ${width}`).toBe(
            drawn,
          );
          card.remove();
        }
      }
    },
    60_000,
  );
});

describe('the docked sidebar beside the calendar', () => {
  it('writes the blocks’ corners on the dock, and nothing that moves the sidebar or the calendar', async () => {
    const card = await mount({ ...LANES, view: 'list' });
    expect($(card, '.todo-sidebar .todo-sb'), 'the sidebar docks').not.toBeNull();
    const dock = await corners(card, '10px');
    expect(dock.style.getPropertyValue('--todo-dock-radius')).toBe('10px');
    expect(dock.getAttribute('style')).toBe('--todo-dock-radius: 10px;');
    const again = await corners(card, '8px');
    expect(again.style.getPropertyValue('--todo-dock-radius')).toBe('8px');
    // A radius it cannot read is left to the band's own.
    const unread = await corners(card, '');
    expect(unread.style.getPropertyValue('--todo-dock-radius')).toBe('');
  });

  it('writes nothing where the sidebar does not dock', async () => {
    const card = await mount({ ...LANES, view: 'list' });
    expect((await corners(card, '10px')).style.getPropertyValue('--todo-dock-radius')).toBe('10px');
    card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA, BEN], lanes: true });
    await settle([card]);
    expect($(card, '.todo-dock')).toBeNull();
  });

  it('starts its heading at the dock’s top, its blocks the density’s room under it, and runs its panel to the foot', () => {
    // Backlog item 662: no room is added over the sidebar or under its heading to meet the band,
    // nothing lowers the calendar beside it, and the panel never ends under a short list.
    const sheet = declarations(todoStyles(css).cssText).filter((decl) => !decl.at.length);
    const value = (selector: string, property: string) =>
      sheet
        .filter((decl) => decl.selectors.includes(selector) && decl.property === property)
        .map((decl) => decl.value);
    expect(value('.todo-sb-mode', 'margin')).toEqual([
      '0 var(--todo-sb-tab-inset) var(--todo-sb-tab-after)',
    ]);
    expect(value('.todo-sb-title', 'margin')).toEqual([
      '0 calc(var(--todo-sb-tab-inset) + 4px) var(--todo-sb-tab-after)',
    ]);
    // The panel is drawn where :has is understood, and the region's own panel elsewhere.
    const panel = declarations(todoStyles(css).cssText).filter(
      (decl) => decl.selectors.includes('.todo-sb::before') && decl.property === 'inset',
    );
    expect(panel.map((decl) => decl.value)).toEqual(['0']);
    expect(value('.todo-sb', 'inset')).toEqual(['0']);
    const sidebar = [...sheet, ...declarations(todoSeamStyles.cssText)].filter(
      (decl) =>
        decl.selectors.some((selector) => /^\.todo-(sidebar|calendar)$/.test(selector)) &&
        /^(margin|padding|inset|top)/.test(decl.property),
    );
    expect(sidebar).toEqual([]);
  });
});

describe('the events area’s top is the band’s', () => {
  it('draws the band as the first row of the events area, in List and in Columns', async () => {
    for (const view of ['list', 'column']) {
      const card = await mount({ ...LANES, view });
      const area = $(card, '.todo-calendar > .content-container')!;
      const host = area.firstElementChild as HTMLElement;
      expect(host.matches('.lane-matrix, .column-grid.with-lanes'), view).toBe(true);
      // The lines are laid over the grid (absolute in List, behind the band in Columns); the first
      // row drawn is the band.
      const rows = [...host.children].filter((child) => !child.matches('.lane-rule, .lane-rail'));
      expect(rows[0].matches(view === 'list' ? '.lane-heads' : '.lane-band'), view).toBe(true);
      document.body.replaceChildren();
    }
  });

  it('keeps the band flush with the top of its grid, in the stylesheet', () => {
    const card = declarations(cardStyles.cssText);
    const value = (selector: string, property: string) =>
      card.filter((decl) => decl.selectors.includes(selector) && decl.property === property);
    // List: the band starts at the top of the row and ends at its single divider.
    expect(value('.lane-matrix', 'padding-top')).toEqual([]);
    expect(value('.lane-matrix', 'padding-block-start')).toEqual([]);
    expect(value('.lane-matrix > .lane-heads::before', 'inset-block')[0].value).toBe('0 1px');
    // Columns: the dates start at the top of the grid, and the band with them.
    expect(value('.column-grid.with-lanes', 'padding-block-start')).toEqual([]);
    expect(value('.column-grid.with-lanes > .lane-band', 'margin-block-start')).toEqual([]);
  });

  it('gives the band the corners the dock carries', () => {
    const card = declarations(cardStyles.cssText);
    const radius = card.filter((decl) => decl.property === '--calendar-card-lane-band-radius');
    expect(radius.map((decl) => [decl.selectors, decl.value])).toEqual([
      [['.lane-matrix', '.column-grid.with-lanes'], 'var(--todo-dock-radius, 10px)'],
    ]);
    // Every top corner the band draws reads it: List's, and List's corner while it scrolls.
    // Columns' band has no color of its own, so no corner.
    for (const selector of [
      '.lane-matrix > .lane-heads::before',
      '.lane-matrix-scrolls > .lane-heads > .lane-corner::before',
    ]) {
      const start = card.find(
        (decl) =>
          decl.selectors.includes(selector) && decl.property === 'border-start-start-radius',
      );
      expect(start?.value, selector).toBe('var(--calendar-card-lane-band-radius)');
    }
    const columns = card.filter((decl) =>
      decl.selectors.includes('.column-grid.with-lanes > .lane-band'),
    );
    expect(columns.length).toBeGreaterThan(0);
    expect(columns.filter((decl) => /radius|background/.test(decl.property))).toEqual([]);
  });
});

describe('a card whose lists put to-dos on its days', () => {
  it('is stamped for the fits, the day line read per layout, and only then', async () => {
    const stamped = await mount({ ...LANES, view: 'list', list: { day_line: false } });
    expect(stamped.config._todoDays).toEqual({
      dayLine: { list: false, column: true },
      scale: 1,
    });
    expect($(stamped, 'ha-card')!.classList.contains('todo-days')).toBe(true);
    expect($(stamped, 'ha-card')!.style.getPropertyValue('--todo-day-event-size')).toBe('14px');
    document.body.replaceChildren();
    const offDays = await mount({
      ...LANES,
      todo_lists: [{ entity: CHORES, show_in_calendar: false }],
    });
    expect(offDays.config._todoDays).toBeUndefined();
    expect($(offDays, 'ha-card')!.classList.contains('todo-days')).toBe(false);
    document.body.replaceChildren();
    const none = await mount({ lanes: true });
    expect(none.config._todoDays).toBeUndefined();
  });

  it('says so while its layout’s events are tinted, which keep their washes as they were, on every card (864, 870)', async () => {
    const tinted = (card: Awaited<ReturnType<typeof mount>>) =>
      $(card, 'ha-card')!.classList.contains('events-tinted');
    const plain = await mount({ ...LANES, view: 'list' });
    expect(tinted(plain)).toBe(false);
    document.body.replaceChildren();
    // Read per layout, as the tint is.
    const listTinted = await mount({
      ...LANES,
      view: 'list',
      list: { event_background_opacity: 20 },
    });
    expect(tinted(listTinted)).toBe(true);
    document.body.replaceChildren();
    const otherTinted = await mount({
      ...LANES,
      view: 'list',
      column: { event_background_opacity: 20 },
    });
    expect(tinted(otherTinted)).toBe(false);
    document.body.replaceChildren();
    // Whether to-dos stand on the days or not, and with no lists at all, since every card's
    // untinted events take the washes that start before their edge (backlog item 870).
    const offDays = await mount({
      ...LANES,
      event_background_opacity: 20,
      todo_lists: [{ entity: CHORES, show_in_calendar: false }],
    });
    expect(tinted(offDays)).toBe(true);
    document.body.replaceChildren();
    const noLists = await mount({ lanes: true, event_background_opacity: 20 });
    expect(tinted(noLists)).toBe(true);
    document.body.replaceChildren();
    const columns = await mount({ view: 'column', event_background_opacity: 20 });
    expect(tinted(columns)).toBe(true);
    document.body.replaceChildren();
    // Grid and Month draw neither wash, and never say so.
    const grid = await mount({ view: 'grid', event_background_opacity: 20 });
    expect(tinted(grid)).toBe(false);
    document.body.replaceChildren();
    const month = await mount({ view: 'month', event_background_opacity: 20 });
    expect(tinted(month)).toBe(false);
  });
});
