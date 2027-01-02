/**
 * The eager to-do seams (spec §6.2, §6.3, §8.1–8.3, §9.1–9.2, §8.6): the switcher's entries, the
 * fold planner's pinning and its guard, the dock's fit and starting state, `◧`, the split
 * switcher, the minimal switcher and the title row, the body switch and what the device keeps of
 * it, and the overlay's share. A card without lists is the zero-impact suite's.
 */

import { mdiClipboardCheck } from '@mdi/js';
import { css, html, nothing } from 'lit';
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  onTestFinished,
  vi,
} from 'vitest';

import '../src/calendar-card-pro';
import { declarations } from './helpers/css-declarations';
import { CHOICES_KEY, storedChoices } from './helpers/device-choice';
import { pickView } from './helpers/pick-view';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Config from '../src/config/config';
import * as Constants from '../src/config/constants';
import { overlayConfig } from '../src/config/overlay';
import * as TodoConfig from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import type { View } from '../src/config/v8/types';
import { viewCssClass } from '../src/config/view';
import { TODO_TARGET_CLASS, startsOnRowLink } from '../src/rendering/activation';
import { fullSizePreview } from '../src/rendering/editor/full-size';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
import { identityStyles } from '../src/rendering/identity-styles';
import * as MonthRender from '../src/rendering/month';
import { cardStyles } from '../src/rendering/styles';
import {
  EVENT_WASH_HOVER,
  EVENT_WASH_HOVER_WITHOUT_COLOR_MIX,
  EVENT_WASH_PRESSED,
  EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX,
} from '../src/rendering/styles/wash';
import { type TodoLeaves, setTodoLeaves, todoLeavesOf } from '../src/rendering/todo-seam';
import { todoSeamStyles } from '../src/rendering/todo-styles';
import * as Toolbar from '../src/rendering/toolbar';
import { todoStyles } from '../src/todos/styles';
import * as Fold from '../src/utils/toolbar-fold';
import { yearStyles } from '../src/year/styles';

/** A value with its whitespace collapsed, as `declarations` reads one. */
const flat = (value: string): string => value.replace(/\s+/g, ' ').trim();

// The card's own load of todos.js never settles here, so a runtime a test hands a card is never
// replaced by a load that lands, or fails, after it; on a slow machine it otherwise could.
vi.mock('../src/utils/todos-loader', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/utils/todos-loader')>()),
  loadTodos: () => new Promise(() => {}),
}));

// Nor does a card wait for that load before it first draws (`FIRST_PAINT_HOLD`), which here
// would be a wait of the whole hold on every mount: these tests hand the card its runtime.
const HOLD = Constants.TIMING.FIRST_PAINT_HOLD;
beforeAll(() => {
  Constants.TIMING.FIRST_PAINT_HOLD = 0;
});
afterAll(() => {
  Constants.TIMING.FIRST_PAINT_HOLD = HOLD;
});

const ANNA = 'calendar.anna';
const CHORES = 'todo.chores';
const LAYOUTS = ['list', 'column', 'grid', 'month', 'year'] as const;

/** What the switcher offers for them. */
const ENTRIES = ['agenda', 'time_grid', 'month', 'year'] as const;

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
  requestedView: Types.EffectiveView;
  effectiveView: Types.EffectiveView;
  requestUpdate(): void;
};

/** A Home Assistant that refuses every subscription and returns no events. */
function hass(): Types.Hass {
  const state = (id: string, name: string, value = 'off') => ({
    entity_id: id,
    state: value,
    attributes: { friendly_name: name, supported_features: 127 },
    last_changed: '2026-11-20T08:00:00Z',
  });
  return {
    states: { [ANNA]: state(ANNA, 'Anna'), [CHORES]: state(CHORES, 'Chores', '2') },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    connection: {
      subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
      subscribeEvents: () => Promise.resolve(() => {}),
      addEventListener: () => {},
    },
    callApi: (_method: string, path: string) =>
      Promise.resolve(
        path.startsWith(`calendars/${ANNA}`)
          ? [
              {
                summary: 'Swimming',
                start: { dateTime: '2026-11-20T15:00:00Z' },
                end: { dateTime: '2026-11-20T16:00:00Z' },
              },
            ]
          : [],
      ),
    callService: () => {},
  } as unknown as Types.Hass;
}

let recorder: Recorder;

beforeEach(() => {
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  recorder.install();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  recorder.uninstall();
});

/** Mounts a card at a width, its first measurement delivered and settled. */
async function mount(config: Record<string, unknown>, width = 1200): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...config });
  card.hass = hass();
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, width);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  return card;
}

const $ = <T extends Element = HTMLElement>(card: Card, selector: string) =>
  card.shadowRoot!.querySelector<T & HTMLElement>(selector);
const $$ = (card: Card, selector: string) => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];

/** What the device stores for to-dos, every card's entry in it. */
function stored(): Record<string, unknown>[] {
  return storedChoices();
}

const LIST_CARD = { todo_lists: [CHORES], toolbar: { show: true } };

describe('the switcher entries', () => {
  /** Every combination the toolbar's own tests reach, written as YAML would. */
  const corpus = LAYOUTS.flatMap((view) =>
    [undefined, [], ['list'], ['list', 'month'], ['month', 'todos'], [...LAYOUTS]].flatMap(
      (layouts) =>
        [true, false].flatMap((show) =>
          [undefined, false].map((switcher) => ({
            view,
            toolbar: {
              show,
              ...(layouts && { view_switcher_layouts: layouts }),
              ...(switcher === false && { view_switcher: false }),
            },
          })),
        ),
    ),
  );

  it('equal switcherOffers on every card without lists', () => {
    for (const config of corpus) {
      const merged = { ...config, entities: [ANNA] } as unknown as Types.Config;
      const setup = TodoConfig.resolveTodoSetup(merged as never, merged);
      expect([config, Config.switcherEntries(merged, setup)]).toEqual([
        config,
        Config.switcherOffers(merged),
      ]);
    }
  });

  it.each([
    [undefined, 'list', ['list', 'column', 'grid', 'month', 'year', 'todos']],
    [['list', 'todos'], 'list', ['list', 'todos']],
    [['list', 'grid', 'month'], 'list', ['list', 'grid', 'month']],
    [['list', 'grid', 'month'], 'todos', ['list', 'grid', 'month', 'todos']],
    [['month', 'todos'], 'month', ['month', 'todos']],
  ])('offer To-dos per §8.1 for view_switcher_layouts %j and view %s', (layouts, view, entries) => {
    const raw = {
      entities: [ANNA],
      todo_lists: [CHORES],
      view,
      toolbar: { show: true, ...(layouts && { view_switcher_layouts: layouts }) },
    };
    const merged = raw as unknown as Types.Config;
    expect(Config.switcherEntries(merged, TodoConfig.resolveTodoSetup(raw, merged))).toEqual(
      entries,
    );
  });

  it('offer nothing on a to-do-only card, whose body is the To-dos view alone', async () => {
    const raw = {
      entities: [],
      todo_lists: [CHORES],
      view: 'list',
      toolbar: { show: true, view_switcher_layouts: ['list', 'column'] },
    };
    const merged = raw as unknown as Types.Config;
    const setup = TodoConfig.resolveTodoSetup(raw, merged);
    expect(setup.kind).toBe('todo-only');
    expect(Config.switcherEntries(merged, setup)).toEqual([]);
    const card = await mount(raw);
    expect($(card, '.view-switcher')).toBeNull();
    (card as unknown as { _switcher: { chooseLayout(view: string): void } })._switcher.chooseLayout(
      'column',
    );
    await settle([card]);
    expect(card.requestedView).toBe('list');
    expect(stored()).toEqual([]);
  });
});

describe('the fold planner with ◧', () => {
  const row = (
    start: Fold.StartControl['kind'][],
    views: number,
    todos = true,
  ): Fold.ActionRow => ({
    start: start.map((kind) => (kind === 'button' ? { kind, index: 0 } : { kind })) as never,
    end: ['refresh', 'search'],
    views,
    insetPx: Constants.UI.TOOLBAR_ROW_INSET.month,
    todos,
  });
  const words = (layouts: View[], start: number, end = 2) =>
    Fold.switcherLabelWidth(layouts, true) + Fold.groupWidth(start) + Fold.groupWidth(end);

  it('pins ◧ and the control after it, and only while ◧ leads', () => {
    expect(Fold.pinnedCount(row(['todos', 'filter', 'add'], 5))).toBe(2);
    expect(Fold.pinnedCount(row(['todos'], 5))).toBe(1);
    expect(Fold.pinnedCount(row(['filter', 'add', 'button'], 5))).toBe(1);
    expect(Fold.pinnedCount(row([], 5))).toBe(0);
  });

  it('pins every control up to the filter, which the menu has no row for, after + too (549)', () => {
    expect(Fold.pinnedCount(row(['todos', 'add', 'filter', 'button', 'button'], 5))).toBe(3);
    expect(Fold.pinnedCount(row(['add', 'filter', 'button', 'button'], 5))).toBe(2);
    expect(Fold.pinnedCount(row(['todos', 'add', 'button'], 5))).toBe(2);
    const plan = Fold.planStartGroup(row(['todos', 'add', 'filter', 'button', 'button'], 5), 300);
    expect(plan.visible.map((control) => control.kind)).toEqual(['todos', 'add', 'filter']);
    expect(Fold.narrowestStartIcons(row(['add', 'filter', 'button', 'button'], 5))).toBe(3);
  });

  it('puts + after the filter, on a card with lists too, in either body (670)', () => {
    const legend = { folded: true } as NonNullable<Toolbar.HeaderToolbar['legend']>;
    const add = { onActivate: () => {} } as unknown as Toolbar.AddEventButton;
    const todos = { onActivate: () => {} } as unknown as Toolbar.TodosButton;
    const kinds = (toolbar: Partial<Toolbar.HeaderToolbar>) =>
      Toolbar.startControls(toolbar as Toolbar.HeaderToolbar).map((control) => control.kind);
    expect(kinds({ legend, addEvent: add })).toEqual(['filter', 'add']);
    expect(kinds({ todos, legend, addEvent: add })).toEqual(['todos', 'filter', 'add']);
    expect(kinds({ todos, legend, addSlot: true, body: 'todos' })).toEqual([
      'todos',
      'filter',
      'add',
    ]);
    expect(kinds({ todos, legend })).toEqual(['todos', 'filter']);
  });

  it("names only the folded controls the To-dos body's menu draws a row for", () => {
    // The To-dos body keeps add's room in the row where no shown list takes a new to-do, and its
    // menu draws no row for it then: focus leaving the menu's button goes to the first it showed.
    const legend = { folded: true } as NonNullable<Toolbar.HeaderToolbar['legend']>;
    const todos = { onActivate: () => {} } as unknown as Toolbar.TodosButton;
    const button = { icon: 'mdi:lamp', label: 'Lamp', onActivate: () => {} };
    const overflow: Fold.StartControl[] = [
      { kind: 'add' },
      { kind: 'button', index: 0 },
      { kind: 'button', index: 1 },
    ];
    const toolbar = (todoAdd?: Toolbar.AddEventButton) =>
      ({
        todos,
        legend,
        body: 'todos',
        ...(todoAdd ? { todoAdd } : { addSlot: true }),
        customButtons: [button, button],
        startFold: { plan: { visible: [], overflow } },
      }) as unknown as Toolbar.HeaderToolbar;

    expect(Toolbar.menuControls(toolbar())).toEqual(overflow.slice(1));
    const add = { onActivate: () => {} } as unknown as Toolbar.AddEventButton;
    expect(Toolbar.menuControls(toolbar(add))).toEqual(overflow);
    expect(Toolbar.menuControls({} as Toolbar.HeaderToolbar)).toEqual([]);
  });

  it('gives the widths of §9.2, pictograms and words', () => {
    const all = row(['todos', 'filter', 'add'], 5);
    expect(Fold.cardWidthFor(all, 3)).toBe(430);
    expect(words([...ENTRIES], 3)).toBe(584);
    expect(words([...ENTRIES], 3, 3)).toBe(628);
    expect(Fold.cardWidthFor(row(['todos', 'add'], 5), 2)).toBe(386);
    expect(Fold.cardWidthFor(row(['filter', 'add'], 5), 2)).toBe(386);
    expect(Fold.cardWidthFor(row(['filter', 'add'], 2), 2)).toBe(284);
    expect(words(['agenda'], 2)).toBe(360);
    expect(Fold.cardWidthFor({ ...row(['filter', 'add'], 5), spacerPx: 44 }, 2)).toBe(430);
  });

  it('never folds ◧ or the filter, and folds the rest two at a time', () => {
    const plan = Fold.planStartGroup(row(['todos', 'filter', 'add', 'button', 'button'], 5), 300);
    expect(plan.visible.map((control) => control.kind)).toEqual(['todos', 'filter']);
    expect(plan.overflow).toHaveLength(3);
    const three = Fold.planStartGroup(row(['todos', 'filter', 'add'], 5), 200);
    expect(three.overflow).toEqual([]);
    expect(Fold.narrowestStartIcons(row(['todos', 'filter', 'add'], 5))).toBe(3);
    expect(Fold.narrowestStartIcons(row(['todos'], 5))).toBe(1);
    expect(Fold.narrowestStartIcons(row(['todos', 'filter', 'add', 'button'], 5))).toBe(3);
  });

  it('never collapses the minimal switcher, and folds its start group as ever', () => {
    const fixed = { ...row(['filter', 'add', 'button', 'button'], 2), fixed: true };
    const plan = Fold.planRow(fixed, 120);
    expect(plan.collapsed).toBe(false);
    expect(plan.visible.map((control) => control.kind)).toEqual(['filter']);
    expect(Fold.nextPlan(fixed, plan)).toBeNull();
    expect(Fold.planRow({ ...fixed, fixed: false }, 120).collapsed).toBe(true);
    const narrow = Fold.planRow(fixed, 2000, { atLeast: 0, collapse: true });
    expect([narrow.collapsed, narrow.overflow]).toEqual([false, []]);
  });

  it('asks for the collapse only once nothing is left to fold, and nothing after it', () => {
    const pinned = row(['todos', 'filter', 'add'], 5);
    const wide = Fold.planRow(pinned, 1000);
    expect(Fold.nextPlan(pinned, wide)).toEqual({ atLeast: 0, collapse: true });
    expect(Fold.nextPlan(pinned, { ...wide, collapsed: true })).toBeNull();
    const buttons = row(['filter', 'add', 'button', 'button'], 5);
    expect(Fold.nextPlan(buttons, Fold.planRow(buttons, 1000))).toEqual({
      atLeast: 2,
      collapse: false,
    });
    expect(Fold.nextPlan(row(['todos'], 0), Fold.planRow(row(['todos'], 0), 1000))).toBeNull();
  });

  const starts: Fold.StartControl['kind'][][] = [
    ['todos', 'filter', 'add'],
    ['todos', 'filter'],
    ['todos'],
    ['todos', 'filter', 'add', 'button', 'button', 'button'],
    ['filter', 'add', 'button', 'button'],
  ];
  it.each(starts.map((start) => [start]))(
    'reaches a fixed point when the guard keeps asking, for %j',
    (start) => {
      for (const views of [0, 2, 5]) {
        const actionRow = row(start, views);
        // From the widest plan, as the guard starts on a row the arithmetic thought fits.
        let plan = Fold.planRow(actionRow, 2000);
        const seen = [JSON.stringify(plan)];
        let steps = 0;
        for (let request = Fold.nextPlan(actionRow, plan); request; steps += 1) {
          plan = Fold.planRow(actionRow, 2000, request);
          const key = JSON.stringify(plan);
          expect(seen).not.toContain(key);
          seen.push(key);
          expect(seen.length).toBeLessThanOrEqual(start.length + 2);
          request = Fold.nextPlan(actionRow, plan);
        }
        if (views > 0) expect(steps).toBeGreaterThan(0);
        expect(plan.collapsed || views === 0).toBe(true);
        expect(plan.visible.length).toBeGreaterThanOrEqual(Fold.pinnedCount(actionRow));
      }
    },
  );
});

describe('the dock', () => {
  it('sizes the sidebar per §6.2', () => {
    expect([900, 1000, 1104, 1400].map(TodoConfig.sidebarWidth)).toEqual([261, 290, 320, 320]);
    expect(TodoConfig.calendarWidth(1200)).toBe(864);
  });

  it('docks from 720 px, and opens by itself where the layout has its room, with 4 px of hysteresis', () => {
    expect([719, 720].map(TodoConfig.dockFits)).toEqual([false, true]);
    const auto = { ...TodoConfig.NO_TODOS, sidebar: 'auto' as const };
    const opens = (from: number, open: boolean) =>
      TodoConfig.sidebarOpens(auto, 'grid', 1000, undefined, open, (px) => px >= from);
    const line = TodoConfig.calendarWidth(1000);
    expect([opens(line, false), opens(line - 4, false)]).toEqual([false, true]);
    expect([opens(line, true), opens(line + 1, true)]).toEqual([true, false]);
  });

  it('starts as §6.3 says: the device, then the policy, Month closed under 1,000 px', () => {
    const setup = (sidebar: Types.TodoSidebarPolicy) => ({ ...TodoConfig.NO_TODOS, sidebar });
    const opens = TodoConfig.sidebarOpens;
    expect(opens(setup('auto'), 'month', 999, undefined, true)).toBe(false);
    expect(opens(setup('auto'), 'month', 1000, undefined, true)).toBe(true);
    expect(opens(setup('auto'), 'month', 1003, undefined, false)).toBe(false);
    expect(opens(setup('auto'), 'month', 1004, undefined, false)).toBe(true);
    expect(opens(setup('auto'), 'grid', 900, undefined, false)).toBe(true);
    expect(opens(setup('open'), 'month', 900, undefined, false)).toBe(true);
    expect(opens(setup('closed'), 'list', 1400, undefined, true)).toBe(false);
    expect(opens(setup('closed'), 'list', 1400, true, false)).toBe(true);
    expect(opens(setup('open'), 'list', 1400, false, true)).toBe(false);
  });
});

/**
 * Closes dialogs as a browser does, with the close event queued as a task rather than dispatched
 * inside `close()`, which happy-dom does: a render can then come between the two.
 */
function queueDialogCloseEvents(): void {
  const close = HTMLDialogElement.prototype.close;
  const spy = vi.spyOn(HTMLDialogElement.prototype, 'close');
  onTestFinished(() => spy.mockRestore());
  spy.mockImplementation(function (this: HTMLDialogElement, value?: string) {
    const dispatch = this.dispatchEvent;
    this.dispatchEvent = (event: Event) => {
      if (event.type !== 'close') return dispatch.call(this, event);
      setTimeout(() => dispatch.call(this, event), 0);
      return true;
    };
    try {
      close.call(this, value);
    } finally {
      this.dispatchEvent = dispatch;
    }
  });
}

describe('a card with lists', () => {
  it('offers To-dos last, apart from the layouts, and switches the body and back', async () => {
    const card = await mount({ ...LIST_CARD, view: 'month' });
    const segments = $$(card, '.view-switcher-segment');
    expect(segments.map((segment) => segment.dataset.view)).toEqual([...ENTRIES, 'todos']);
    const todos = segments[4];
    expect(todos.classList.contains('todos-entry')).toBe(true);
    expect(todos.textContent?.trim()).toBe('To-do');

    todos.click();
    await settle([card]);
    expect($(card, '[data-view="todos"]')?.getAttribute('aria-pressed')).toBe('true');
    expect($(card, '.todo-view')).not.toBeNull();
    expect($(card, '.content-container')).toBeNull();
    expect(stored()).toEqual([expect.objectContaining({ surface: 'todos' })]);

    $(card, '[data-view="month"]')!.click();
    await settle([card]);
    expect($(card, '.todo-view')).toBeNull();
    expect(card.requestedView).toBe('month');
    expect(stored()).toEqual([expect.objectContaining({ surface: 'calendar' })]);
  });

  it('starts on To-dos where the device chose it, or the card starts there', async () => {
    const first = await mount({ ...LIST_CARD });
    $(first, '[data-view="todos"]')!.click();
    await settle([first]);
    first.remove();
    expect($(await mount({ ...LIST_CARD }), '.todo-view')).not.toBeNull();
    document.body.replaceChildren();
    const starts = await mount({
      ...LIST_CARD,
      view: 'todos',
      toolbar: { show: true, view_switcher_layouts: ['grid'] },
    });
    expect($(starts, '.todo-view')).not.toBeNull();
    expect(starts.requestedView).toBe('grid');
  });

  it('keeps To-dos beside the collapsed pill, which always names the layout', async () => {
    const card = await mount({ ...LIST_CARD, view: 'month' }, 300);
    const split = $(card, '.view-switcher.split');
    expect(split?.getAttribute('role')).toBe('group');
    const pill = $(card, '.view-switcher-pill')!;
    const todos = $(card, '.view-switcher.split > [data-view="todos"]')!;
    expect([pill.dataset.view, pill.getAttribute('aria-pressed')]).toEqual(['month', 'true']);
    expect(todos.getAttribute('aria-pressed')).toBe('false');
    todos.click();
    await settle([card]);
    expect($(card, '.view-switcher-pill')!.getAttribute('aria-pressed')).toBe('false');
    expect($(card, '.view-switcher-pill')!.dataset.view).toBe('month');
    expect($$(card, '.layout-menu-row').map((row) => row.dataset.view)).toEqual([...ENTRIES]);
  });

  /**
   * To-do is Material Design's filled clipboard with a check wherever it is drawn as a pictogram
   * (backlog item 763), framed 3 to 2 as the layouts are, so it stands as tall as theirs beside it.
   */
  it('draws To-do as a checked clipboard wherever it is a pictogram', async () => {
    const drawn = (icon: Element | null | undefined) => ({
      viewBox: icon?.getAttribute('viewBox'),
      fill: icon?.getAttribute('fill'),
      stroke: icon?.getAttribute('stroke'),
      shapes: [...(icon?.children ?? [])].map((shape) => [
        shape.localName,
        shape.getAttribute('d'),
      ]),
    });
    const expected = {
      viewBox: '-4.5 0 33 22',
      fill: 'currentColor',
      stroke: null,
      shapes: [['path', mdiClipboardCheck]],
    };
    // The split's To-dos segment, beside the collapsed pill.
    const split = await mount({ ...LIST_CARD, view: 'month' }, 300);
    expect(drawn($(split, '.view-switcher.split > [data-view="todos"] svg'))).toEqual(expected);
    // The segmented switcher's To-dos, where the segments show pictograms.
    const segmented = await mount({ ...LIST_CARD, view: 'month' }, 460);
    const segment = $(segmented, '.view-switcher-segment[data-view="todos"]')!;
    expect(segment.classList.contains('icon-only')).toBe(true);
    expect(drawn(segment.querySelector('svg'))).toEqual(expected);
  });

  /**
   * Backlog item 713: the pill is raised while a layout shows, so it carries the stand-ins the card
   * reads the raised color from under a see-through theme, as To-dos does while it shows.
   */
  it('hands the raised color’s stand-ins to whichever of the pair is pressed', async () => {
    const card = await mount({ ...LIST_CARD, view: 'month' }, 300);
    const probes = () =>
      ['.view-switcher-pill', '.view-switcher.split > [data-view="todos"]'].map(
        (selector) => $(card, selector)!.querySelectorAll(':scope > .view-switcher-probe').length,
      );
    expect(probes()).toEqual([2, 0]);
    $(card, '.view-switcher.split > [data-view="todos"]')!.click();
    await settle([card]);
    expect(probes()).toEqual([0, 2]);
  });

  /**
   * Backlog item 663: where the list stands in for Columns, the pill shows List, the layout drawn.
   * Its press back from To-dos only returns to the calendar, so the Columns pick survives and
   * comes back once the card is wide enough; it does not make the list the pick.
   */
  it('returns from To-dos to the list standing in for a pick, keeping the pick', async () => {
    const card = await mount(
      { ...LIST_CARD, view: 'column', days_to_show: 7, toolbar: { show: true, navigation: false } },
      300,
    );
    expect(card.requestedView).toBe('column');
    expect(card.effectiveView).toBe('list');
    expect($(card, '.view-switcher-pill')!.dataset.view).toBe('agenda');
    $(card, '.view-switcher.split > [data-view="todos"]')!.click();
    await settle([card]);
    $(card, '.view-switcher-pill')!.click();
    await settle([card]);
    expect($(card, '.todo-view')).toBeNull();
    expect(card.requestedView).toBe('column');
    deliverWidth(card, 1200);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    expect(card.effectiveView).toBe('column');
  });

  /**
   * The other half: a switcher with room for its segments draws List as a segment of its own, and
   * a press on it from To-dos is a pick, as anywhere else. Only the collapsed pill's press back
   * picks nothing (backlog item 663).
   */
  it('comes back from To-do to the list standing in for Day Cards, which stay picked', async () => {
    const card = await mount(
      { ...LIST_CARD, view: 'list', days_to_show: 7, toolbar: { show: true, navigation: false } },
      1200,
    );
    await pickView(card, 'column');
    await settle([card]);
    deliverWidth(card, 600);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    expect($(card, '.view-switcher-pill')).toBeNull();
    expect([card.requestedView, card.effectiveView]).toEqual(['column', 'list']);
    $(card, '[data-view="todos"]')!.click();
    await settle([card]);
    $(card, '.view-switcher-segment[data-view="agenda"]')!.click();
    await settle([card]);
    expect($(card, '.todo-view')).toBeNull();
    expect(card.requestedView).toBe('column');
    deliverWidth(card, 1200);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    expect(card.effectiveView).toBe('column');
  });

  it('returns from To-dos on the pill’s first press, and opens its menu on the next', async () => {
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    const card = await mount({ ...LIST_CARD, view: 'month' }, 300);
    $(card, '.view-switcher.split > [data-view="todos"]')!.click();
    await settle([card]);
    const pill = $(card, '.view-switcher-pill')!;
    // While To-dos shows, a press opens nothing, so the pill names no popup; its caret stays, so
    // the pill keeps its look and the room beside its pictogram is never an empty gap.
    const split = () => $(card, '.view-switcher.split')!.classList.contains('returns');
    expect([
      split(),
      pill.getAttribute('aria-haspopup'),
      pill.getAttribute('aria-expanded'),
      pill.getAttribute('aria-pressed'),
      pill.getAttribute('aria-label'),
    ]).toEqual([true, null, null, 'false', 'Layout: Month']);

    // A key's press, as a click with no detail, does what a pointer's does.
    pill.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 0 }));
    await settle([card]);
    expect($(card, '.todo-view')).toBeNull();
    expect(card.requestedView).toBe('month');
    expect(showModal).not.toHaveBeenCalled();
    expect(stored()).toEqual([expect.objectContaining({ surface: 'calendar' })]);
    expect($(card, '.view-switcher-pill')).toBe(pill);
    expect([
      split(),
      pill.getAttribute('aria-haspopup'),
      pill.getAttribute('aria-expanded'),
      pill.getAttribute('aria-pressed'),
    ]).toEqual([false, 'dialog', 'false', 'true']);

    pill.click();
    await settle([card]);
    expect(showModal).toHaveBeenCalledTimes(1);
    expect($<HTMLDialogElement>(card, '.layout-menu')!.open).toBe(true);
  });

  it('closes the pill’s open menu when the pill turns to returning, and never says it expanded', async () => {
    queueDialogCloseEvents();
    const card = await mount({ ...LIST_CARD, view: 'month' }, 200);
    const pill = () => $(card, '.view-switcher-pill')!;
    const menu = () => $<HTMLDialogElement>(card, '.layout-menu')!;
    pill().click();
    await settle([card]);
    expect([menu().open, pill().getAttribute('aria-expanded')]).toEqual([true, 'true']);
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      ...LIST_CARD,
      view: 'todos',
    });
    await settle([card]);
    await vi.advanceTimersByTimeAsync(0);
    await settle([card]);
    expect($(card, '.todo-view')).not.toBeNull();
    expect(menu().open).toBe(false);
    expect([pill().getAttribute('aria-haspopup'), pill().getAttribute('aria-expanded')]).toEqual([
      null,
      null,
    ]);
  });

  it('closes the pill’s open menu when editing turns it to returning', async () => {
    queueDialogCloseEvents();
    const card = await mount({ ...LIST_CARD, view: 'todos' }, 200);
    const pill = () => $(card, '.view-switcher-pill')!;
    const menu = () => $<HTMLDialogElement>(card, '.layout-menu')!;
    // Back on the calendar, then the menu.
    pill().click();
    await settle([card]);
    pill().click();
    await settle([card]);
    expect(menu().open).toBe(true);
    Object.assign(card, { editMode: true });
    await settle([card]);
    await vi.advanceTimersByTimeAsync(0);
    await settle([card]);
    expect($(card, '.todo-view')).not.toBeNull();
    expect(menu().open).toBe(false);
    expect([pill().getAttribute('aria-haspopup'), pill().getAttribute('aria-expanded')]).toEqual([
      null,
      null,
    ]);
  });

  it('keeps the pill on To-dos while the card is edited', async () => {
    const card = await mount({ ...LIST_CARD, view: 'todos', toolbar: { show: true } }, 300);
    Object.assign(card, { editMode: true });
    await settle([card]);
    expect($(card, '.todo-view')).not.toBeNull();
    $(card, '.view-switcher-pill')!.click();
    await settle([card]);
    expect($(card, '.todo-view')).not.toBeNull();
  });

  it('draws the minimal switcher in the title row without a toolbar, and switches both ways', async () => {
    const card = await mount({ todo_lists: [CHORES], view: 'month', title: 'Family' });
    const segments = () => $$(card, '.todo-title-row > .todo-title-end .view-switcher-segment');
    expect($(card, '.todo-title-row > .card-header')?.textContent).toBe('Family');
    expect($(card, '.todo-title-end .view-switcher')?.getAttribute('aria-label')).toBe('Layout');
    expect(
      segments().map((each) => [each.dataset.view, each.getAttribute('aria-pressed')]),
    ).toEqual([
      ['month', 'true'],
      ['todos', 'false'],
    ]);
    // Pictograms, named for assistive technology; without a toolbar the row holds no + (#1352).
    expect(segments().map((each) => each.getAttribute('aria-label'))).toEqual(['Month', 'To-do']);
    expect($$(card, '.todo-title-end > *').map((each) => each.className)).toEqual([
      'view-switcher',
    ]);

    // A press on the segment already pressed stores nothing.
    segments()[0].click();
    await settle([card]);
    expect(localStorage.getItem(CHOICES_KEY)).toBeNull();

    segments()[1].click();
    await settle([card]);
    expect($(card, '.todo-view')).not.toBeNull();
    expect(stored()).toEqual([expect.objectContaining({ surface: 'todos' })]);
    expect(segments().map((each) => each.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
    // Nor in the To-dos view: each list adds from its own card and page (#1352).
    expect($$(card, '.todo-title-end > *').map((each) => each.className)).toEqual([
      'view-switcher',
    ]);

    segments()[0].click();
    await settle([card]);
    expect($(card, '.todo-view')).toBeNull();
    expect(card.requestedView).toBe('month');
    expect(stored()).toEqual([expect.objectContaining({ surface: 'calendar' })]);
  });

  it('shows the configured body while edited, the return layout beside To-dos, and keeps it', async () => {
    const card = await mount({
      todo_lists: [CHORES],
      view: 'todos',
      toolbar: { view_switcher_layouts: ['grid', 'todos'] },
    });
    Object.assign(card, { editMode: true });
    await settle([card]);
    const segments = $$(card, '.todo-title-end .view-switcher-segment');
    expect(segments.map((each) => [each.dataset.view, each.getAttribute('aria-pressed')])).toEqual([
      ['time_grid', 'false'],
      ['todos', 'true'],
    ]);
    segments[0].click();
    await settle([card]);
    expect($(card, '.todo-view')).not.toBeNull();
  });

  it('keeps the title row without a title, and drops + where the toolbar drops it', async () => {
    const card = await mount({ todo_lists: [CHORES], toolbar: { add_event: false } });
    expect($(card, '.todo-title-row > .card-header-placeholder')).not.toBeNull();
    expect($$(card, '.todo-title-end > *').map((each) => each.className)).toEqual([
      'view-switcher',
    ]);
    $(card, '[data-view="todos"]')!.click();
    await settle([card]);
    expect($(card, '.todo-title-end .add-event-button')).toBeNull();
  });

  it('puts the minimal switcher in the switcher’s slot where the toolbar draws none, never collapsed', async () => {
    const card = await mount(
      { todo_lists: [CHORES], view: 'month', toolbar: { show: true, view_switcher: false } },
      200,
    );
    const switcher = $(card, '.toolbar-actions > .view-switcher');
    expect(switcher?.classList.contains('split')).toBe(false);
    expect(
      $$(card, '.toolbar-actions .view-switcher-segment').map((each) => each.dataset.view),
    ).toEqual(['month', 'todos']);
    expect($(card, '.view-switcher-pill')).toBeNull();
    expect($(card, '.todo-title-row')).toBeNull();
    const withSwitcher = await mount({ todo_lists: [CHORES], toolbar: { show: true } });
    expect($$(withSwitcher, '.view-switcher-segment').map((each) => each.dataset.view)).toEqual([
      ...ENTRIES,
      'todos',
    ]);
    expect($(withSwitcher, '.todo-title-row')).toBeNull();
  });

  it('keeps the action row for the minimal switcher alone, and Reset beside it is not alone', async () => {
    const toolbar = {
      show: true,
      legend: false,
      view_switcher: false,
      reset: false,
      refresh: false,
      search: false,
      overlay: false,
      add_event: false,
    };
    const card = await mount({ todo_lists: [CHORES], toolbar });
    expect($(card, '.toolbar-actions > .view-switcher')).not.toBeNull();
    const reset = await mount({ todo_lists: [CHORES], toolbar: { ...toolbar, reset: true } });
    expect($(reset, '.reset-button')?.classList.contains('alone')).toBe(false);
  });

  it('draws no switcher on a card without the To-dos view, and no row on a card of lists', async () => {
    const calendarOnly = await mount({
      todo_lists: [CHORES],
      toolbar: { view_switcher_layouts: ['month', 'list'] },
    });
    expect($(calendarOnly, '.todo-title-row')).toBeNull();
    expect($(calendarOnly, '.view-switcher')).toBeNull();
    // A card of lists alone draws its title as any card without a toolbar does, and no + (#1352).
    const todoOnly = await mount({ entities: [], todo_lists: [CHORES], title: 'Chores' });
    expect($(todoOnly, '.todo-title-row')).toBeNull();
    expect($(todoOnly, '.card-header')?.textContent).toBe('Chores');
    expect($(todoOnly, '.add-event-button')).toBeNull();
    const untitled = await mount({ entities: [], todo_lists: [CHORES] });
    expect($(untitled, '.todo-title-row')).toBeNull();
    expect($(untitled, '.add-event-button')).toBeNull();
  });

  it('keeps +’s room where no calendar can be written, for the To-dos view’s +', async () => {
    const card = await mount({ ...LIST_CARD, view: 'month' }, 600);
    const readOnly = hass();
    (readOnly.states[ANNA].attributes as { supported_features: number }).supported_features = 0;
    card.hass = readOnly;
    await settle([card]);
    expect($(card, '.toolbar-start .add-event-button')).toBeNull();
    // After the folded filter, where + would be.
    expect($$(card, '.toolbar-start > *').map((each) => each.className)).toEqual([
      'toolbar-button legend-button',
      'legend-menu checks',
      'todos-slot',
    ]);
    const writable = await mount({ ...LIST_CARD, view: 'month' }, 600);
    expect($$(writable, '.toolbar-start .add-event-button')).toHaveLength(1);
    expect($(writable, '.toolbar-start .todos-slot')).toBeNull();
  });
});

describe('◧ and the sidebar', () => {
  it('is drawn first, docked, and open on a wide Month', async () => {
    const card = await mount({ ...LIST_CARD, view: 'month' }, 1200);
    const button = $(card, '.toolbar-start > :first-child')!;
    expect(button.classList.contains('todos-button')).toBe(true);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.getAttribute('aria-controls')).toBe('todo-sidebar');
    expect($(card, '.todo-dock > aside#todo-sidebar')?.style.inlineSize).toBe('320px');
    expect($(card, '.todo-dock > .todo-calendar > .toolbar-heading')).not.toBeNull();
    expect($(card, '.todo-dock > .todo-calendar > .content-container')).not.toBeNull();
  });

  it('is remembered on the device, as the viewer leaves it', async () => {
    const card = await mount({ ...LIST_CARD, view: 'month' }, 1200);
    $(card, '.todos-button')!.click();
    await settle([card]);
    expect($(card, '.todo-sidebar')).toBeNull();
    expect(stored()).toEqual([{ sidebarOpen: false }]);
    card.remove();
    const again = await mount({ ...LIST_CARD, view: 'month' }, 1200);
    expect($(again, '.todos-button')!.getAttribute('aria-expanded')).toBe('false');
  });

  it('starts closed on a Month under 1,000 px, and is neither drawn nor stored below 720', async () => {
    const month = await mount({ ...LIST_CARD, view: 'month' }, 900);
    expect($(month, '.todos-button')!.getAttribute('aria-expanded')).toBe('false');
    expect($(month, '.todo-sidebar')).toBeNull();
    const narrow = await mount({ ...LIST_CARD, view: 'list' }, 700);
    expect($$(narrow, '.todos-button, .todo-dock')).toEqual([]);
    expect(localStorage.getItem(CHOICES_KEY)).toBeNull();
  });

  it('opens on a Month of exactly 1,000 px, the policy’s own line, at the first decision', async () => {
    const card = await mount({ ...LIST_CARD, view: 'month' }, 1000);
    expect($(card, '.todos-button')!.getAttribute('aria-expanded')).toBe('true');
  });

  it('fits the layout to the calendar column beside the sidebar, and the card again without it', async () => {
    const card = await mount({ ...LIST_CARD, view: 'list' }, 1200);
    const measured = () => (card as unknown as { _measuredWidthPx: number })._measuredWidthPx;
    expect(measured()).toBe(TodoConfig.calendarWidth(1200));
    $(card, '.todos-button')!.click();
    await settle([card]);
    expect(measured()).toBe(1200);
    $(card, '.todos-button')!.click();
    await settle([card]);
    expect(measured()).toBe(TodoConfig.calendarWidth(1200));
  });

  it('plans the action row at the card’s width beside the sidebar, as it spans the card', async () => {
    // The action row runs across the card above the sidebar too (spec §6.2), so ◧ and the dock
    // leave its room alone (backlog item 617).
    const card = await mount({ ...LIST_CARD, view: 'list' }, 1200);
    const toolbar = () => (card as unknown as { _toolbarWidthPx: number })._toolbarWidthPx;
    expect($(card, '.todo-dock')).not.toBeNull();
    expect(toolbar()).toBe(1200);
    deliverWidth(card, 1300);
    expect(toolbar()).toBe(1300);
  });

  it('decides the dock again for a layout the viewer switches to', async () => {
    const measured = (card: HTMLElement) =>
      (card as unknown as { _measuredWidthPx: number })._measuredWidthPx;
    const week = {
      ...LIST_CARD,
      view: 'list',
      days_to_show: 7,
      toolbar: { show: true, view_switcher_layouts: ['column'] },
    };
    // A week's columns that keep every day would have to scroll beside the sidebar, so it closes for
    // them by itself, and `◧` stays to open it.
    const card = await mount({ ...week, column: { min_days_to_show: 7 } }, 1100);
    expect($(card, '.todo-dock')).not.toBeNull();
    await pickView(card, 'column');
    await settle([card]);
    expect($(card, '.todo-dock')).toBeNull();
    expect($(card, '.todos-button')?.getAttribute('aria-expanded')).toBe('false');
    expect(measured(card)).toBe(1100);
    await pickView(card, 'list');
    await settle([card]);
    expect($(card, '.todo-dock')).not.toBeNull();
    // Paging columns keep their form there with fewer days, so the sidebar stays beside them.
    document.body.replaceChildren();
    const paging = await mount(week, 800);
    await pickView(paging, 'column');
    await settle([paging]);
    expect($(paging, '.todo-dock')).not.toBeNull();
    expect(measured(paging)).toBe(TodoConfig.calendarWidth(800));
  });

  it('draws nothing of the lists once the configuration drops them', async () => {
    const card = await mount({
      ...LIST_CARD,
      view: 'list',
      toolbar: { show: true, legend: 'menu' },
    });
    const runtime = { attachStyles: vi.fn(), detachStyles: vi.fn(), strings: () => ({}) };
    Object.assign(card, { _todos: runtime });
    expect($(card, '.todos-button')).not.toBeNull();
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA, 'calendar.ben'],
      view: 'list',
      toolbar: { show: true, legend: 'menu' },
    });
    await settle([card]);
    expect($$(card, '.todos-button, .todo-dock, .todo-sidebar')).toEqual([]);
    expect(card.shadowRoot!.adoptedStyleSheets).not.toContain(todoSeamStyles.styleSheet);
    expect(runtime.detachStyles).toHaveBeenCalledWith(card.shadowRoot);
    expect((card as unknown as { _measuredWidthPx: number })._measuredWidthPx).toBe(1200);
    card.remove();
    document.body.appendChild(card);
    await settle([card]);
    expect(runtime.attachStyles).not.toHaveBeenCalled();
    $<HTMLInputElement>(card, '.legend-menu-row[data-calendar="profile:anna"] input')!.click();
    await settle([card]);
    // Its own filter's choice, and nothing about lists.
    expect(stored()).toEqual([{ hidden: ['profile:anna'] }]);
  });

  it('starts afresh on Reset, as on a first visit, inside the hysteresis too', async () => {
    const card = await mount(
      { ...LIST_CARD, view: 'month', toolbar: { show: true, reset: true } },
      1002,
    );
    const open = () => $(card, '.todos-button')!.getAttribute('aria-expanded');
    expect(open()).toBe('true');
    $(card, '.todos-button')!.click();
    await settle([card]);
    expect(open()).toBe('false');
    $(card, '.reset-button')!.click();
    await settle([card]);
    expect(open()).toBe('true');
  });

  it('lights Reset for the viewer’s choice alone, never for the hysteresis', async () => {
    const card = await mount(
      { ...LIST_CARD, view: 'month', toolbar: { show: true, reset: true } },
      999,
    );
    deliverWidth(card, 1002);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    card.requestUpdate();
    await settle([card]);
    expect((card as unknown as { _cardWidthPx: number })._cardWidthPx).toBe(1002);
    expect($(card, '.todos-button')!.getAttribute('aria-expanded')).toBe('false');
    expect($(card, '.reset-button')!.classList.contains('unavailable')).toBe(true);
  });

  it('leads the row wherever the card is wide enough, whatever its days take (1085, 1088)', async () => {
    const start = (card: Card) =>
      $$(card, '.toolbar-start > *').map((each) => each.className.split(' ').pop());
    const days = { min_day_width: 400, min_days_to_show: 2, min_days_fallback: 'cramp' };
    const card = await mount(
      { ...LIST_CARD, view: 'time_grid', time_grid: { days_to_show: 5, ...days } },
      800,
    );
    const drawn = ['todos-button', 'legend-button', 'checks', 'add-event-button'];
    expect(start(card)).toEqual(drawn);
    const filter = $(card, '.toolbar-start > .legend-button')!;
    filter.focus();
    // A narrow card has none, nor a hole in its place; the filter keeps its element and focus.
    for (const [width, controls] of [
      [700, drawn.slice(1)],
      [1300, drawn],
    ] as const) {
      deliverWidth(card, width);
      vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
      await settle([card]);
      expect(start(card), `${width} px`).toEqual(controls);
    }
    expect($(card, '.toolbar-start > .legend-button')).toBe(filter);
    expect(card.shadowRoot!.activeElement).toBe(filter);
  });

  it('gives its place up, undrawn, while the To-dos view shows, its room at the end', async () => {
    const card = await mount({ ...LIST_CARD, view: 'list' }, 1200);
    $(card, '[data-view="todos"]')!.click();
    await settle([card]);
    expect($(card, '.todos-button')).toBeNull();
    expect($(card, '.toolbar-start > :first-child')?.classList.contains('todos-slot')).toBe(false);
    expect($(card, '.toolbar-start > :last-child')?.classList.contains('todos-slot')).toBe(true);
    expect($(card, '.todo-sidebar')).toBeNull();
    expect((card as unknown as { _measuredWidthPx: number })._measuredWidthPx).toBe(1200);
  });

  it('shows the configured body while the card is edited, whatever the device chose', async () => {
    const first = await mount({ ...LIST_CARD, view: 'list' });
    $(first, '[data-view="todos"]')!.click();
    await settle([first]);
    const edited = await mount({ ...LIST_CARD, view: 'list' });
    expect($(edited, '.todo-view')).not.toBeNull();
    Object.assign(edited, { editMode: true });
    await settle([edited]);
    expect($(edited, '.todo-view')).toBeNull();
    expect($(edited, '[data-view="agenda"]')?.getAttribute('aria-pressed')).toBe('true');
    const starts = await mount({ ...LIST_CARD, view: 'todos' });
    Object.assign(starts, { editMode: true });
    await settle([starts]);
    expect($(starts, '.todo-view')).not.toBeNull();
  });

  it('creates no surface for a render queued before the card was removed, and again once back', async () => {
    const card = await mount({ ...LIST_CARD, view: 'list' });
    const created: string[] = [];
    const disposed: string[] = [];
    Object.assign(card, {
      _todos: {
        attachStyles() {},
        detachStyles() {},
        strings: () => ({}),
        createSurface: (_host: unknown, form: string) => {
          created.push(form);
          return {
            render: () => html`<p class="surface">${form}</p>`,
            dispose: () => disposed.push(form),
          };
        },
      },
    });
    $(card, '[data-view="todos"]')!.click();
    await settle([card]);
    expect([created, disposed]).toEqual([['view'], []]);
    card.requestUpdate();
    card.remove();
    await card.updateComplete;
    await settle([card]);
    expect([created, disposed]).toEqual([['view'], ['view']]);
    document.body.appendChild(card);
    await settle([card]);
    expect([created, disposed]).toEqual([['view', 'view'], ['view']]);
    expect($(card, '.todo-view .surface')?.textContent).toBe('view');
  });

  it('measures a to-do-only card’s chrome before todos.js is here, so its floor holds from the start', async () => {
    const card = await mount({ entities: undefined, todo_lists: [CHORES] }, 800);
    vi.spyOn($(card, 'ha-card.todo-floor')!, 'getBoundingClientRect').mockReturnValue({
      height: 360,
    } as DOMRect);
    vi.spyOn($(card, 'ha-card > .todo-view')!, 'getBoundingClientRect').mockReturnValue({
      height: 236,
    } as DOMRect);
    card.requestUpdate();
    await settle([card]);
    expect($(card, 'ha-card')!.style.getPropertyValue('--todo-chrome-block-size')).toBe('124px');
  });

  it('starts as the policy says without a toolbar, and stores nothing', async () => {
    const card = await mount({ todo_lists: [CHORES], view: 'list' }, 1200);
    expect($(card, '.todo-sidebar')).not.toBeNull();
    expect($(card, '.todos-button')).toBeNull();
    const closed = await mount({ todo_lists: [CHORES], todos: { sidebar: 'closed' } }, 1200);
    expect($(closed, '.todo-sidebar')).toBeNull();
  });
});

describe('the measured guards with lists', () => {
  /** Boxes by class, as a layout engine would give them; zero for everything else. */
  function boxes(widths: Record<string, [left: number, width: number]>) {
    return vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const hit = Object.keys(widths).find((selector) => this.matches(selector));
      const [left, width] = hit ? widths[hit] : [0, 0];
      return { left, right: left + width, width, top: 0, bottom: 20, height: 20 } as DOMRect;
    });
  }

  afterEach(() => vi.restoreAllMocks());

  it('end the toolbar row’s folds with ◧ in it, where the row never fits', async () => {
    const card = await mount({
      ...LIST_CARD,
      view: 'list',
      toolbar: { show: true, add_event: true, buttons: [{ icon: 'mdi:a' }, { icon: 'mdi:b' }] },
    });
    boxes({ '.toolbar-actions': [0, 100], '.toolbar-button, .view-switcher': [150, 40] });
    card.requestUpdate();
    for (
      let pass = 0;
      pass < 12 && (card as unknown as { isUpdatePending: boolean }).isUpdatePending;
      pass += 1
    ) {
      await card.updateComplete;
    }
    await settle([card]);
    expect((card as unknown as { isUpdatePending: boolean }).isUpdatePending).toBe(false);
    expect(
      (card as unknown as { _startFoldGuard: { request: Fold.FoldRequest } | null })._startFoldGuard
        ?.request,
    ).toEqual({ atLeast: expect.any(Number), collapse: true });
    expect($(card, '.toolbar-start > :first-child')?.classList.contains('todos-button')).toBe(true);
  });

  it('judge the legend’s chips again once the sidebar leaves the heading row wider', async () => {
    const card = await mount({ ...LIST_CARD, toolbar: { show: true, legend: 'chips' } }, 1000);
    const sidebarOpen = () => card.shadowRoot!.querySelector('.todo-sidebar') !== null;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      const width = this.matches('calendar-card-pro-dev')
        ? 1000
        : this.matches('.legend-chips')
          ? 700
          : this.matches('.toolbar-month-probe')
            ? 200
            : this.matches('.toolbar-heading')
              ? sidebarOpen()
                ? 600
                : 1000
              : 0;
      return { left: 0, right: width, width, top: 0, bottom: 20, height: 20 } as DOMRect;
    });
    (
      card as unknown as { _calendarFilter: { syncLegendFit(): void } }
    )._calendarFilter.syncLegendFit();
    await settle([card]);
    expect($(card, '.legend-chips')).toBeNull();
    $(card, '.todos-button')!.click();
    await settle([card]);
    expect(sidebarOpen()).toBe(false);
    expect($(card, '.legend-chips')).not.toBeNull();
  });

  it('fold the legend’s chips with the lists in them, once', async () => {
    const card = await mount({ ...LIST_CARD, toolbar: { show: true, legend: 'chips' } }, 1000);
    expect($(card, '.legend-chips')).not.toBeNull();
    boxes({
      'calendar-card-pro-dev': [0, 1000],
      '.legend-chips': [0, 900],
      '.toolbar-month-probe': [0, 200],
      '.toolbar-heading, .toolbar-heading-row': [0, 1000],
    });
    const filter = (
      card as unknown as { _calendarFilter: { syncLegendFit(mayUnfold?: boolean): void } }
    )._calendarFilter;
    const sync = filter.syncLegendFit;
    const syncs = vi.spyOn(filter, 'syncLegendFit');
    sync.call(filter);
    for (
      let pass = 0;
      pass < 12 && (card as unknown as { isUpdatePending: boolean }).isUpdatePending;
      pass += 1
    ) {
      await card.updateComplete;
    }
    expect((card as unknown as { isUpdatePending: boolean }).isUpdatePending).toBe(false);
    expect($(card, '.legend-chips')).toBeNull();
    expect($(card, '.legend-button')).not.toBeNull();
    expect(syncs.mock.calls.length).toBeLessThan(4);
  });
});

describe('the overlay', () => {
  it('takes the opener’s setup and body, and remembers nothing', async () => {
    const card = await mount({ ...LIST_CARD, view: 'month' });
    $(card, '[data-view="todos"]')!.click();
    await settle([card]);
    let detail: { dialogParams?: { todos?: TodoConfig.OverlayTodos } } | undefined;
    card.addEventListener('show-dialog', (ev) => (detail = (ev as CustomEvent).detail));
    (card as unknown as { _openOverlay(): void })._openOverlay();
    expect(detail?.dialogParams?.todos).toMatchObject({
      setup: { kind: 'mixed', lists: [CHORES] },
      surface: 'todos',
    });
    expect(detail?.dialogParams?.todos).not.toHaveProperty('destination');
    Object.assign(card, {
      _todos: { overlayState: () => ({ destination: 'list:todo.chores', railOpen: false }) },
    });
    (card as unknown as { _openOverlay(): void })._openOverlay();
    expect(detail?.dialogParams?.todos).toMatchObject({
      surface: 'todos',
      destination: 'list:todo.chores',
      railOpen: false,
    });

    const inner = document.createElement('calendar-card-pro-dev') as Card & {
      overlayFrame?: unknown;
    };
    inner.overlayFrame = { close() {}, hidden: [], todos: detail!.dialogParams!.todos };
    inner.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], view: 'month' });
    inner.hass = hass();
    document.body.appendChild(inner);
    await settle([inner]);
    expect($(inner, '.todo-view')).not.toBeNull();
    expect(stored()).toHaveLength(1);
  });

  it('offers To-dos as an authored overlay switcher says, else where the opener does', async () => {
    const open = async (overlay?: unknown) => {
      document.body.replaceChildren();
      const card = await mount({ ...LIST_CARD, view: 'month', ...(overlay ? { overlay } : {}) });
      $(card, '[data-view="todos"]')!.click();
      await settle([card]);
      let detail: { dialogParams?: { todos?: TodoConfig.OverlayTodos } } = {};
      card.addEventListener('show-dialog', (ev) => (detail = (ev as CustomEvent).detail));
      (card as unknown as { _openOverlay(): void })._openOverlay();
      return { card, todos: detail.dialogParams!.todos! };
    };
    const inherited = await open();
    expect([inherited.todos.setup.reachable, inherited.todos.setup.startsOnTodos]).toEqual([
      true,
      false,
    ]);
    const without = await open({ toolbar: { view_switcher_layouts: ['list', 'month'] } });
    expect(without.todos.setup.reachable).toBe(false);
    expect(without.todos.surface).toBe('todos');
    const inner = document.createElement('calendar-card-pro-dev') as Card & {
      overlayFrame?: unknown;
    };
    inner.overlayFrame = { close() {}, hidden: [], todos: without.todos };
    inner.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], view: 'month' });
    inner.hass = hass();
    document.body.appendChild(inner);
    await settle([inner]);
    expect($(inner, '.todo-view')).toBeNull();
    const withTodos = await open({ toolbar: { view_switcher_layouts: ['month', 'todos'] } });
    expect(withTodos.todos.setup.reachable).toBe(true);
    // A card that starts on To-dos opens the overlay on the body it shows, never on its `view`.
    document.body.replaceChildren();
    const starts = await mount({ ...LIST_CARD, view: 'todos' });
    let detail: { dialogParams?: { todos?: TodoConfig.OverlayTodos } } = {};
    starts.addEventListener('show-dialog', (ev) => (detail = (ev as CustomEvent).detail));
    (starts as unknown as { _openOverlay(): void })._openOverlay();
    expect(detail.dialogParams!.todos!.setup.startsOnTodos).toBe(false);
  });

  it('is previewed by the editor with the setup and body the full-size card opens with', async () => {
    type Inner = Card & { overlayFrame?: unknown; preview?: boolean };
    type Seen = { _todoSetup: TodoConfig.TodoSetup; _showsTodos: boolean };
    const seen = (card: Card) => {
      const { _todoSetup: setup, _showsTodos: shows } = card as unknown as Seen;
      return { kind: setup.kind, lists: setup.lists, reachable: setup.reachable, shows };
    };
    const cases: Array<[string, Record<string, unknown>]> = [
      ['kept for full size', { ...LIST_CARD, view: 'month', todos: { view_in: 'full_size' } }],
      [
        'kept, switcher without it',
        {
          ...LIST_CARD,
          view: 'list',
          overlay: { toolbar: { view_switcher_layouts: ['list', 'grid'] } },
        },
      ],
      ['own lists ignored', { ...LIST_CARD, view: 'month', overlay: { todo_lists: [] } }],
      ['lists only in overlay', { entities: [ANNA], overlay: { todo_lists: [CHORES] } }],
      ['starts on To-dos', { ...LIST_CARD, view: 'todos' }],
      [
        'starts on To-dos, switcher without it',
        {
          ...LIST_CARD,
          view: 'todos',
          overlay: { toolbar: { view_switcher_layouts: ['month', 'grid'] } },
        },
      ],
      [
        'starts on To-dos, kept for full size',
        { ...LIST_CARD, view: 'todos', todos: { view_in: 'full_size' } },
      ],
      ['lists only', { entities: [], todo_lists: [CHORES], toolbar: { show: true } }],
      [
        'a switcher naming it',
        {
          ...LIST_CARD,
          view: 'month',
          overlay: { toolbar: { view_switcher_layouts: ['month', 'todos'] } },
        },
      ],
    ];
    const comparison: Array<[string, unknown, unknown]> = [];
    for (const [name, raw] of cases) {
      document.body.replaceChildren();
      const opener = await mount(raw);
      let detail: { dialogParams?: { todos?: TodoConfig.OverlayTodos } } = {};
      opener.addEventListener('show-dialog', (ev) => (detail = (ev as CustomEvent).detail));
      (opener as unknown as { _openOverlay(): void })._openOverlay();
      const real = document.createElement('calendar-card-pro-dev') as Inner;
      real.overlayFrame = { close() {}, hidden: [], todos: detail.dialogParams?.todos };
      real.setConfig({
        type: 'custom:calendar-card-pro',
        ...overlayConfig({ entities: [ANNA], ...raw }),
      });
      real.hass = hass();
      document.body.appendChild(real);
      await settle([real]);

      const preview = fullSizePreview({ entities: [ANNA], ...raw });
      const shown = document.createElement('calendar-card-pro-dev') as Inner;
      shown.preview = true;
      shown.setConfig({
        type: 'custom:calendar-card-pro',
        ...preview.config,
        view: preview.start ?? preview.view,
      });
      shown.hass = hass();
      document.body.appendChild(shown);
      await settle([shown]);
      comparison.push([name, seen(shown), seen(real)]);
    }
    for (const [name, previewed, opened] of comparison) {
      expect({ name, ...(previewed as object) }).toEqual({ name, ...(opened as object) });
    }
    // The cases are not all alike: some offer To-dos and start on it, some neither.
    expect(
      new Set(comparison.map(([, previewed]) => JSON.stringify(previewed))).size,
    ).toBeGreaterThan(3);
  });

  it('lends the overlay the opener’s card id, so its check-offs are the opener’s', async () => {
    const card = await mount({ ...LIST_CARD, view: 'month' });
    const id = (element: Card) =>
      (element as unknown as { _todoHost: { cardId: string } })._todoHost.cardId;
    let detail: { dialogParams?: { todos?: TodoConfig.OverlayTodos } } = {};
    card.addEventListener('show-dialog', (ev) => (detail = (ev as CustomEvent).detail));
    (card as unknown as { _openOverlay(): void })._openOverlay();
    expect(detail.dialogParams!.todos!.openerCardId).toBe(id(card));
    const inner = document.createElement('calendar-card-pro-dev') as Card & {
      overlayFrame?: unknown;
    };
    inner.overlayFrame = { close() {}, hidden: [], todos: detail.dialogParams!.todos };
    inner.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], view: 'month' });
    expect(id(inner)).toBe(id(card));
    expect(id(await mount({ ...LIST_CARD }))).not.toBe(id(card));
  });

  it('gets no to-do state from a card without lists', async () => {
    const card = await mount({ toolbar: { show: true } });
    let detail: { dialogParams?: Record<string, unknown> } | undefined;
    card.addEventListener('show-dialog', (ev) => (detail = (ev as CustomEvent).detail));
    (card as unknown as { _openOverlay(): void })._openOverlay();
    expect(detail?.dialogParams).not.toHaveProperty('todos');
  });
});

describe('the seams’ stylesheet', () => {
  const seams = declarations(todoSeamStyles.cssText);
  const value = (selector: string, property: string) =>
    seams.filter((decl) => decl.selectors.includes(selector) && decl.property === property).pop()
      ?.value;

  it('lets a low card have a sidebar lower than the one a growing card gets', () => {
    // As a min-height the 320px would run past the foot of a lower card, and take the calendar along.
    expect(value('.todo-sidebar', 'min-height')).toBe('0');
    expect(value('.todo-sidebar::before', 'height')).toBe('320px');
    expect(value('.todo-sidebar::before', 'max-height')).toBe('100%');
    expect(value('.todo-dock', 'grid-template-rows')).toBe('minmax(0, 1fr)');
  });

  /**
   * Backlog item 713: the split's layout pill is pressed while a layout shows, as To-dos is while
   * To-dos shows, and is drawn so: raised in the selected segment's own values, as tall and as
   * round as To-dos beside it, and in the unselected segment's color while To-dos shows.
   */
  it('raises the split’s layout pill as the selected segment while a layout shows', () => {
    const card = declarations(cardStyles.cssText).filter((decl) => decl.at.length === 0);
    const own = (selector: string, property: string) =>
      card.filter((decl) => decl.selectors.includes(selector) && decl.property === property).pop()
        ?.value;
    const PILL = '.view-switcher.split .view-switcher-pill';
    const PRESSED = `${PILL}[aria-pressed='true']`;
    for (const property of ['background', 'background-color', 'color', 'box-shadow']) {
      expect(value(PRESSED, property), property).toBe(
        own('.view-switcher-segment.selected', property),
      );
    }
    for (const property of ['height', 'border-radius']) {
      expect(value(PILL, property), property).toBe(own('.view-switcher-segment', property));
    }
    expect(value(PILL, 'color')).toBe(own('.view-switcher-segment', 'color'));
    // Its touch area stays 44px tall, as a segment's, though its box is 30px.
    expect(value(`${PILL}::before`, 'inset-block')).toBe(
      own('.view-switcher-segment::before', 'inset-block'),
    );
    expect(
      parseFloat(value(PILL, 'height')!) - 2 * parseFloat(value(`${PILL}::before`, 'inset-block')!),
    ).toBe(44);
    expect(value(`${PILL}::before`, 'inset-inline')).toBe('-7px 0');
  });

  /**
   * Backlog item 585, finding 43: a person partly shown has a chip of its own look, the ring half
   * filled on its leading side, in an ink of their color, and nothing else changes; forced colors
   * keep on, partly and off apart.
   */
  it('half fills a partly shown person’s ring, toward the leading side, and nothing else', () => {
    const MIXED = ".legend-chip.person[aria-checked='mixed']::after";
    const top = (selector: string) =>
      seams
        .filter((decl) => decl.at.length === 0 && decl.selectors.join() === selector)
        .map((decl) => [decl.property, decl.value]);
    expect(top(MIXED)).toEqual([
      ['border-color', 'var(--calendar-card-legend-mark)'],
      [
        'background',
        'linear-gradient( to var(--calendar-card-legend-lead), var(--calendar-card-legend-mark) 50%, transparent 50% ) border-box',
      ],
    ]);
    // Drawn after the gray ring of no lists shown, at its specificity, so a person whose calendar
    // shows and whose lists are all hidden is drawn partly shown too.
    const at = (selector: string) =>
      seams.find((decl) => decl.at.length === 0 && decl.selectors.includes(selector))!.index;
    expect(at(MIXED)).toBeGreaterThan(at('.legend-chip.person.todos-off::after'));
    // The leading side: right of the start in a left-to-right card, left in a right-to-left one.
    expect(top('.legend-chip.person')).toEqual([
      ['--calendar-card-legend-mark', 'var(--calendar-card-legend-color)'],
      ['--calendar-card-legend-lead', 'right'],
    ]);
    expect(top('.legend-chip.person:dir(rtl)')).toEqual([['--calendar-card-legend-lead', 'left']]);
    // The ink: 40% of the color in the text color, which holds 3:1 where the color does not.
    expect(
      seams
        .filter(
          (decl) =>
            decl.at.join() === '@supports (color: color-mix(in srgb, red, blue))' &&
            decl.selectors.includes('.legend-chip.person'),
        )
        .map((decl) => [decl.property, decl.value]),
    ).toEqual([
      [
        '--calendar-card-legend-mark',
        'color-mix( in srgb, var(--calendar-card-legend-color) 40%, var(--primary-text-color) )',
      ],
    ]);
    // Forced colors: on an open ring, partly the half disc, off a dotted ring and a gray name.
    const forced = seams
      .filter(
        (decl) =>
          decl.at.join() === '@media (forced-colors: active)' &&
          decl.selectors.some((selector) => selector.startsWith('.legend-chip.person')),
      )
      .map((decl) => [decl.selectors.join(), decl.property, decl.value]);
    expect(forced).toEqual([
      ['.legend-chip.person::after', 'forced-color-adjust', 'none'],
      ['.legend-chip.person::after', 'border-color', 'ButtonText'],
      [MIXED, 'border-color', 'ButtonText'],
      [
        MIXED,
        'background',
        'linear-gradient( to var(--calendar-card-legend-lead), ButtonText 50%, transparent 50% ) border-box',
      ],
      [".legend-chip.person[aria-checked='false']", 'color', 'GrayText'],
      [".legend-chip.person[aria-checked='false']::after", 'border-color', 'GrayText'],
      [".legend-chip.person[aria-checked='false']::after", 'border-style', 'dotted'],
    ]);
  });

  it('draws a list chip’s ring on ::after, leaving every chip’s touch area on ::before', () => {
    // A chip's ::before reaches 10px above and below its 24px, so it answers a press 44px tall
    // (stylesheet.test.ts). A list chip's ring drawn on ::before took that box, and the chip
    // answered only 24px tall: Chromium and WebKit hit the chips' box 15px off a list chip's
    // middle, and the chip itself off a calendar chip's.
    const touchArea = /\.legend-chip[^\s,]*::before/;
    expect(seams.filter((decl) => decl.selectors.some((s) => touchArea.test(s)))).toEqual([]);
    expect(value('.legend-chip.todo-list::after', 'content')).toBe("''");
    expect(value('.legend-chip.todo-list::after', 'width')).toBe('8px');
    expect(value('.legend-chip.todo-list::after', 'border')).toBe(
      '1.5px solid var(--calendar-card-legend-color)',
    );
    // The area itself, from the card's own sheet, which reaches a list chip too.
    const card = declarations(cardStyles.cssText).filter(
      (decl) => decl.at.length === 0 && decl.selectors.includes('.legend-chip::before'),
    );
    expect(card.map((decl) => [decl.property, decl.value])).toEqual(
      expect.arrayContaining([
        ['content', "''"],
        ['inset-block', '-10px'],
      ]),
    );
  });

  it('takes the dot’s halo out of the keyboard’s ring on the switcher, where the two meet', () => {
    const halo = seams.filter(
      (decl) =>
        decl.property === 'box-shadow' && /overdue:focus-visible/.test(decl.selectors.join()),
    );
    // Not in forced colors, whose thin edge is what sets the dot apart there.
    expect(halo.map((decl) => [decl.at, decl.selectors, decl.value])).toEqual([
      [
        ['@media (forced-colors: none)'],
        ['.view-switcher-segment.overdue:focus-visible::after'],
        'none',
      ],
    ]);
  });

  it('says a pressed to-do control and the overdue dot in forced colors, where fills are dropped', () => {
    // The controls whose pressed state is a fill alone, the split's layout pill among them (backlog
    // item 713), and the dot that is one, in either sheet.
    const pressed = /todos-button|todos-entry|todo-sb-segment|todo-tile-dot/;
    const forced = [...seams, ...declarations(todoStyles(css).cssText)]
      .filter((decl) => decl.at.includes('@media (forced-colors: active)'))
      .filter((decl) => decl.selectors.some((selector) => pressed.test(selector)))
      .map((decl) => [decl.selectors.join(', '), decl.property, decl.value]);
    expect(forced).toEqual([
      [
        ".todos-button.pressed:not(:focus-visible), .view-switcher.split .view-switcher-pill[aria-pressed='true']:not(:focus-visible)",
        'outline',
        '2px solid Highlight',
      ],
      [
        ".todos-button.pressed:not(:focus-visible), .view-switcher.split .view-switcher-pill[aria-pressed='true']:not(:focus-visible)",
        'outline-offset',
        '-2px',
      ],
      // Under the pointer and pressed they answer as every control does (backlog item 732).
      [
        ".todos-button.pressed:hover:not(:focus-visible), .view-switcher.split .view-switcher-pill[aria-pressed='true']:hover:not(:focus-visible)",
        'outline',
        '1px dashed Highlight',
      ],
      [
        ".todos-button.pressed:hover:not(:focus-visible), .view-switcher.split .view-switcher-pill[aria-pressed='true']:hover:not(:focus-visible)",
        'outline-offset',
        '-1px',
      ],
      [
        ".todos-button.pressed:active:not(:focus-visible), .view-switcher.split .view-switcher-pill[aria-pressed='true']:active:not(:focus-visible)",
        'outline',
        '3px double Highlight',
      ],
      [
        ".todos-button.pressed:active:not(:focus-visible), .view-switcher.split .view-switcher-pill[aria-pressed='true']:active:not(:focus-visible)",
        'outline-offset',
        '-3px',
      ],
      [
        '.todos-button.overdue::after, .view-switcher-segment.overdue::after',
        'forced-color-adjust',
        'none',
      ],
      ['.todos-button.overdue::after, .view-switcher-segment.overdue::after', 'background', 'Mark'],
      [
        '.todos-button.overdue::after, .view-switcher-segment.overdue::after',
        'box-shadow',
        '0 0 0 1px CanvasText',
      ],
      // Today's overdue dot on its tile, as ◧'s (backlog item 559).
      ['.todo-tile-dot', 'forced-color-adjust', 'none'],
      ['.todo-tile-dot', 'background', 'Mark'],
      ['.todo-tile-dot', 'box-shadow', '0 0 0 1px CanvasText'],
      // On a chosen tile, filled in Highlight, ringed in its text color (backlog item 756).
      ['.todo-tile.selected .todo-tile-dot', 'box-shadow', '0 0 0 1px HighlightText'],
      // The sidebar's shown mode is underlined, not filled, and keeps its line.
      [".todo-sb-segment[aria-pressed='true']", 'text-decoration-color', 'ButtonText'],
    ]);
    // The To-dos entry is a selected segment as any layout's is, and takes the card's own outline,
    // which a card without lists draws too: every selected layout tab says so in forced colors.
    const segment = declarations(cardStyles.cssText)
      .filter((decl) => decl.at.includes('@media (forced-colors: active)'))
      .filter((decl) => decl.selectors.some((selector) => selector.includes('.selected')))
      .filter((decl) =>
        decl.selectors.some((selector) => selector.includes('view-switcher-segment')),
      )
      .map((decl) => [decl.selectors.join(', '), decl.property, decl.value]);
    expect(segment).toEqual([
      ['.view-switcher-segment.selected:not(:focus-visible)', 'outline', '2px solid Highlight'],
      ['.view-switcher-segment.selected:not(:focus-visible)', 'outline-offset', '-2px'],
      [
        '.view-switcher-segment.selected:hover:not(:focus-visible)',
        'outline',
        '1px dashed Highlight',
      ],
      ['.view-switcher-segment.selected:hover:not(:focus-visible)', 'outline-offset', '-1px'],
      [
        '.view-switcher-segment.selected:active:not(:focus-visible)',
        'outline',
        '3px double Highlight',
      ],
      ['.view-switcher-segment.selected:active:not(:focus-visible)', 'outline-offset', '-3px'],
    ]);
  });

  it('hands a to-do’s row a List view event’s washes and focus ring, by value', () => {
    // Backlog item 499: what todos.js paints a row with is read here, from the card's own rules
    // for an event's button, so a change to an event's wash or ring reaches the rows.
    const card = declarations(cardStyles.cssText);
    const event = (selector: string, property: string, at: string[] = []) =>
      card
        .filter(
          (decl) =>
            decl.selectors.includes(selector) &&
            decl.property === property &&
            decl.at.join(' ') === at.join(' '),
        )
        .map((decl) => decl.value);
    const row = (property: string, at: string[] = []) =>
      seams
        .filter(
          (decl) =>
            decl.selectors.includes('ha-card') &&
            decl.property === property &&
            decl.at.join(' ') === at.join(' '),
        )
        .map((decl) => decl.value);
    const hover = row('--todo-row-wash-hover');
    const pressed = row('--todo-row-wash-pressed');
    expect(hover).toHaveLength(1);
    expect(pressed).toHaveLength(1);
    expect(
      event('.event-button:hover::before', 'background-color', ['@media (hover: hover)']),
    ).toEqual(hover);
    expect(event('.event-button:active::before', 'background-color')).toEqual(pressed);
    const gray = ['@supports not (color: color-mix(in srgb, red, blue))'];
    expect(row('--todo-row-wash-hover', gray)).toEqual(
      event('.event-button:hover::before', 'background-color', [...gray, '@media (hover: hover)']),
    );
    expect(row('--todo-row-wash-pressed', gray)).toEqual(
      event('.event-button:active::before', 'background-color', gray),
    );
    expect(row('--todo-row-focus-ring')).toEqual(
      event('.event-button:focus-visible::after', 'outline'),
    );
  });

  it('hands the Day Panel’s rows the washes ha-card gives a to-do’s row, by value (537)', () => {
    // The Day Panel draws in a root of its own, which this stylesheet never reaches, so its
    // to-dos washed nothing under the pointer while its events did.
    const todo = declarations(todoStyles(css).cssText);
    const at = (sheet: typeof seams, selector: string, property: string, where: string[]) =>
      sheet
        .filter(
          (decl) =>
            decl.selectors.includes(selector) &&
            decl.property === property &&
            decl.at.join(' ') === where.join(' '),
        )
        .map((decl) => decl.value);
    const gray = ['@supports not (color: color-mix(in srgb, red, blue))'];
    for (const property of ['--todo-row-wash-hover', '--todo-row-wash-pressed']) {
      for (const where of [[], gray]) {
        const card = at(seams, 'ha-card', property, where);
        expect(card, `${property} ${where}`).toHaveLength(1);
        expect(at(todo, '.day-panel-rows', property, where), `${property} ${where}`).toEqual(card);
      }
    }
  });

  it('never hides the collapsed pill’s caret, in either body', () => {
    expect(seams.filter((decl) => decl.selectors.some((at) => at.includes('caret')))).toEqual([]);
  });

  it('keeps the widths the fold plan reckons with', () => {
    const { UI } = Constants;
    expect(value('.view-switcher.split', 'max-width')).toBe(`${UI.TOOLBAR_SWITCHER_SPLIT_WIDTH}px`);
    const pill = parseFloat(value('.view-switcher.split .view-switcher-pill', 'width')!);
    const segment = parseFloat(value('.view-switcher.split > .view-switcher-segment', 'width')!);
    expect(segment).toBe(UI.TOOLBAR_SWITCHER_SEGMENT_WIDTH);
    expect(pill + segment).toBeLessThanOrEqual(UI.TOOLBAR_SWITCHER_SPLIT_WIDTH);
    expect(value('.todos-slot', 'width')).toBe(`${UI.TOOLBAR_COMMAND_WIDTH}px`);
    expect(1000 - TodoConfig.sidebarWidth(1000) - parseFloat(value('.todo-dock', 'gap')!)).toBe(
      TodoConfig.calendarWidth(1000),
    );
  });

  it('holds the title row’s and the To-dos heading row’s rules by value', () => {
    const own = [
      '.todo-title-row',
      '.todo-title-row > .card-header',
      '.todo-title-row > .card-header-placeholder',
      '.todo-title-end',
      '.todo-title-end > .todos-slot',
      '.toolbar-heading.todos-body',
    ];
    expect(
      seams
        .filter((decl) => decl.selectors.some((selector) => own.includes(selector)))
        .map((decl) => [decl.selectors.join(', '), decl.property, decl.value]),
    ).toEqual([
      ['.todo-title-row', 'display', 'flex'],
      // Where the end does not fit beside the title's longest word it takes a line of its own,
      // above the title, so a long title never pushes Close down: lines stack from the bottom,
      // and flex-end is then the top of a line, where the end sits beside a title as before.
      ['.todo-title-row', 'flex-wrap', 'wrap-reverse'],
      ['.todo-title-row', 'align-items', 'flex-end'],
      // The title's own size, so 1em is the title's in the row, the title and the end alike.
      [
        '.todo-title-row',
        'font-size',
        'var(--calendar-card-font-size-title, var(--ha-card-header-font-size, 24px))',
      ],
      ['.todo-title-row', 'column-gap', '8px'],
      // 8px between the end's 36px controls and the title, whatever of them the end's negative
      // margin leaves outside it in a small title.
      ['.todo-title-row', 'row-gap', 'max(8px, calc(8px + (36px - 1.33em) / 2))'],
      ['.todo-title-row', 'margin-block-end', '16px'],
      // The title's longest word decides where the end wraps, a width Safari 15 knows too; beside
      // the end the title still takes the room left.
      ['.todo-title-row > .card-header', 'flex', '1 1 auto'],
      ['.todo-title-row > .card-header', 'width', 'min-content'],
      ['.todo-title-row > .card-header', 'min-width', '0'],
      ['.todo-title-row > .card-header', 'margin-block-end', '0'],
      ['.todo-title-row > .card-header', 'font-size', '1em'],
      // An untitled row's empty placeholder takes no part, so the end alone decides the wrap.
      ['.todo-title-row > .card-header-placeholder', 'display', 'none'],
      ['.todo-title-end', 'display', 'flex'],
      ['.todo-title-end', 'flex', 'none'],
      // On a line of its own, never wider than the row: Close wraps rather than leaves the card.
      ['.todo-title-end', 'flex-wrap', 'wrap'],
      ['.todo-title-end', 'align-items', 'center'],
      ['.todo-title-end', 'justify-content', 'flex-end'],
      ['.todo-title-end', 'gap', '8px'],
      ['.todo-title-end', 'max-inline-size', '100%'],
      // A line of 36px controls centered on one line of the title, which a second line adds to.
      ['.todo-title-end', 'margin-block', 'calc((1.33em - 36px) / 2)'],
      ['.todo-title-end', 'margin-inline-start', 'auto'],
      ['.todo-title-end', 'padding-inline-start', '0'],
      // The room kept for + as tall as +, so a line it holds alone does not grow when + arrives.
      ['.todo-title-end > .todos-slot', 'block-size', '36px'],
      ['.toolbar-heading.todos-body', 'margin-bottom', '0'],
      ['.toolbar-heading.todos-body', 'padding-inline-start', '0'],
    ]);
    // The title's own size and line height, which the row's are read from.
    const card = declarations(cardStyles.cssText).filter((decl) =>
      decl.selectors.includes('.card-header'),
    );
    expect(card.find((decl) => decl.property === 'font-size')?.value).toBe(
      'var(--calendar-card-font-size-title, var(--ha-card-header-font-size, 24px))',
    );
    expect(card.find((decl) => decl.property === 'line-height')?.value).toBe('1.33');
    // The 36px the end's margin centers: every control it can hold is that tall.
    const height = (selector: string) =>
      declarations(cardStyles.cssText).find(
        (decl) => decl.selectors.includes(selector) && decl.property === 'height',
      )?.value;
    expect(['.toolbar-button', '.view-switcher'].map(height)).toEqual(['36px', '36px']);
  });

  it('starts List’s dock and To-dos view 8px in, as its toolbar, giving the dock’s gap back', () => {
    const list = 'ha-card:not(.column-view, .grid-view, .month-view, .year-view)';
    expect(
      seams
        .filter((decl) => decl.selectors.some((selector) => selector.startsWith(list)))
        .map((decl) => [decl.selectors.join(', '), decl.property, decl.value]),
    ).toEqual([
      [`${list} > .todo-dock, ${list} > .todo-view`, 'margin-inline-start', '8px'],
      [`${list} > .todo-dock`, 'gap', '8px'],
    ]);
    // Where List starts the card, and where its toolbar adds the rest of every other layout's.
    const card = declarations(cardStyles.cssText);
    expect(
      card.find((decl) => decl.selectors.includes('ha-card') && decl.property === 'padding')?.value,
    ).toBe(
      'calc(var(--calendar-card-spacing-additional) + 16px) 16px calc(var(--calendar-card-spacing-additional) + 16px) 8px',
    );
    expect(
      card.find(
        (decl) =>
          decl.selectors.includes('.card-toolbar') && decl.property === 'padding-inline-start',
      )?.value,
    ).toBe('8px');
    // So List's calendar column starts where it did: 8 + 8 before the sidebar's 16, 8 after it.
    expect(8 + parseFloat(value(`${list} > .todo-dock`, 'gap')!)).toBe(
      parseFloat(value('.todo-dock', 'gap')!),
    );
  });

  it.each(['list', 'column', 'grid', 'month', 'year'] as const)(
    'stands the sidebar in line with the buttons over it: %s',
    (view) => {
      const card = document.createElement('ha-card');
      card.className = `calendar-card-pro ${viewCssClass(view)}`;
      card.innerHTML = '<div class="card-toolbar"></div><div class="todo-dock"></div>';
      const [toolbar, dock] = card.children;
      const sheet = [cardStyles, todoSeamStyles, yearStyles].flatMap((css) =>
        declarations(css.cssText).filter(({ at }) => at.length === 0),
      );
      /** The last value a property gets on an element, from the rules for every card or for this view. */
      const last = (element: Element, property: string) =>
        sheet
          .filter(
            (decl) =>
              decl.property === property &&
              decl.selectors.some((each) => !each.includes(':dir') && element.matches(each)),
          )
          .pop()?.value;
      // Grid names its inset, which other rules of its own take.
      const px = (value = '0') =>
        parseFloat(value.replace(/^var\((--[\w-]+)\)$/, (_, name: string) => last(card, name)!));
      const base = sheet.filter(({ property }) => property === 'padding');
      const side = (selector: string, at: number) =>
        px(
          base
            .find(({ selectors }) => selectors.includes(selector))!
            .value.replace(/calc\([^]*?\) \+ 16px\)/g, '0px')
            .split(' ')[at],
        );
      const own = last(card, 'padding-inline-start') ?? last(card, 'padding-inline');
      // A card's start side: its left, and its right from right to left.
      for (const start of [side('ha-card', 3), side('ha-card:dir(rtl)', 1)]) {
        const padding = own === undefined ? start : px(own);
        const inset = padding + px(last(dock, 'margin-inline-start'));
        expect(inset).toBe(16);
        expect(padding + px(last(toolbar, 'padding-inline-start'))).toBe(inset);
        // And the calendar beside it starts as far from it in all of them, List's own 8px in.
        expect(px(last(dock, 'gap')) + (view === 'list' ? 8 : 0)).toBe(16);
      }
    },
  );

  it('grows the popover’s title and notes with their words, with nothing to drag', () => {
    const todo = declarations(todoStyles(css).cssText);
    const of = (selector: string) =>
      todo
        .filter((decl) => decl.selectors.includes(selector))
        .map((decl) => [decl.property, decl.value]);
    expect(of('.todo-pop-head textarea.title')).toEqual([
      ['display', 'block'],
      ['resize', 'none'],
      ['overflow', 'hidden'],
      ['field-sizing', 'content'],
    ]);
    expect(of('.todo-panel textarea.notes')).toEqual([
      ['display', 'block'],
      ['resize', 'none'],
      ['overflow-y', 'auto'],
      ['field-sizing', 'content'],
      ['max-block-size', '15em'],
    ]);
  });

  it('sets the pane’s heading in the month heading’s type, its words at the top of the row', () => {
    const todo = declarations(todoStyles(css).cssText);
    const of = (selector: string) =>
      todo
        .filter((decl) => decl.selectors.includes(selector))
        .map((decl) => [decl.property, decl.value]);
    expect(of('.todo-pane-heading')).toEqual([
      // A list's mark at a pane title's size (backlog item 559).
      ['--todo-mark', '28px'],
      ['--todo-mark-dot', '16px'],
      ['display', 'flex'],
      ['align-items', 'baseline'],
      ['gap', '0.3333em'],
      ['min-inline-size', '0'],
      ['margin', '0'],
      ['color', 'var(--calendar-card-color-title, var(--primary-text-color))'],
      ['font-size', 'var(--calendar-card-font-size-title, var(--ha-card-header-font-size, 24px))'],
      ['font-weight', 'var(--ha-font-weight-normal, 400)'],
      ['letter-spacing', '-0.012em'],
      ['line-height', '1.2'],
    ]);
    expect(of('.todo-pane-name')).toContainEqual([
      'font-weight',
      'var(--ha-font-weight-bold, 700)',
    ]);
    // A list's tag, quieter: three quarters of the name's size, regular, in the secondary color,
    // on its baseline. No count is drawn there; a page's stand at its row's end (DESIGN A44).
    expect(
      todo
        .filter((decl) => decl.selectors.join(', ') === '.todo-pane-heading .todo-tag')
        .map((decl) => [decl.property, decl.value]),
    ).toEqual([
      ['font-size', '0.75em'],
      ['letter-spacing', '0'],
    ]);
    expect(
      todo
        .filter((decl) => decl.selectors.includes('.todo-count'))
        .map((decl) => [decl.property, decl.value]),
    ).toEqual([
      // "12+", a list still loading or failed, on a right-to-left card too (backlog item 1042).
      ['direction', 'ltr'],
      ['unicode-bidi', 'isolate'],
      ['color', 'var(--secondary-text-color)'],
      ['font-weight', '400'],
    ]);
    expect(of('.todo-title-words')).toContainEqual(['gap', '0.3333em']);
    // The month's own, which it matches.
    const month = declarations(cardStyles.cssText);
    const monthOf = (selector: string, property: string) =>
      month.find((decl) => decl.selectors.includes(selector) && decl.property === property)?.value;
    for (const property of ['color', 'font-size', 'font-weight', 'letter-spacing', 'line-height']) {
      expect([property, monthOf('.toolbar-month', property)]).toEqual(
        of('.todo-pane-heading').find(([name]) => name === property),
      );
    }
    expect(monthOf('.toolbar-month-name', 'font-weight')).toBe('var(--ha-font-weight-bold, 700)');
    const pane = todo.filter((decl) => decl.selectors.includes('.todo-pane-title'));
    expect(pane.find((decl) => decl.property === 'align-items')?.value).toBe('flex-start');
  });

  it('matches Clear’s type on the sort button and aligns it to the title’s baseline', () => {
    const todo = declarations(todoStyles(css).cssText);
    const card = declarations(cardStyles.cssText);
    const prop = (decls: typeof todo, selector: string, property: string) =>
      decls.find((decl) => decl.selectors.includes(selector) && decl.property === property)?.value;

    // Typography matches .todo-clear (inherited card font at weight 500) while keeping gray ink.
    expect(prop(card, '.toolbar-month-button', 'font')).toBe('inherit');
    expect(prop(todo, '.todo-clear', 'font')).toBe('inherit');
    expect(prop(todo, '.todo-pane-title .todo-sort', 'font-size')).toBeUndefined();
    expect(prop(todo, '.todo-pane-title .todo-sort', 'font-weight')).toBe(
      prop(todo, '.todo-clear', 'font-weight'),
    );
    expect(prop(todo, '.todo-pane-title .todo-sort', 'font-weight')).toBe('500');
    expect(prop(todo, '.todo-pane-title .todo-sort', 'color')).toBe('var(--secondary-text-color)');

    // Heading and sort button share one flex baseline; icon stays centered on the label text,
    // while the ::after strut holds the same baseline in the narrow icon-only form.
    expect(prop(todo, '.todo-pane-title > .todo-pane-heading', 'align-self')).toBe('baseline');
    expect(prop(todo, '.todo-pane-title .todo-sort', 'align-self')).toBe('baseline');
    expect(prop(todo, '.todo-pane-title .todo-sort', 'align-items')).toBe('center');
    expect(prop(todo, '.todo-pane-title .todo-sort', 'min-inline-size')).toBe('44px');
    expect(prop(todo, '.todo-pane-title .todo-sort', 'min-block-size')).toBe('0');
    expect(prop(todo, '.todo-pane-title .todo-sort', 'padding-block')).toBe('4px');
    expect(prop(todo, '.todo-pane-title .todo-sort > span', 'align-self')).toBe('baseline');
    expect(prop(todo, '.todo-pane-title .todo-sort > span', 'margin-inline-start')).toBe('6px');
    expect(prop(todo, '.todo-pane-title .todo-sort::after', 'content')).toBe("'\\200B'");
    expect(prop(todo, '.todo-pane-title .todo-sort::after', 'align-self')).toBe('baseline');

    // Both title-row pills (.todo-title-menu and .todo-sort) reach 44px vertically via the
    // inherited ::before pseudo-element (keeping inset-inline: 0) and are vertically clipped to
    // .todo-pane-title so neither overhangs into card padding, the header, or the pane body;
    // every focus ring in the row is drawn inside its own box so the clip never trims it.
    expect(prop(card, '.toolbar-month-button::before', 'content')).toBe("''");
    expect(prop(card, '.toolbar-month-button::before', 'position')).toBe('absolute');
    expect(prop(card, '.toolbar-month-button::before', 'inset-inline')).toBe('0');
    expect(prop(todo, '.todo-pane-title .toolbar-month-button::before', 'content')).toBeUndefined();
    expect(prop(todo, '.todo-pane-title .toolbar-month-button::before', 'inset-block')).toBe(
      'min(0px, calc(100% - 44px))',
    );
    expect(prop(todo, '.todo-pane-title', 'clip-path')).toBe('inset(0 -8px)');
    expect(prop(todo, '.todo-pane-heading:focus-visible', 'outline-offset')).toBe('-2px');
    expect(prop(todo, '.todo-pane-title .todo-sort:focus-visible', 'outline-offset')).toBe('-2px');
  });

  it('ends every tile’s count at one edge, Today’s mark before it on its line', () => {
    const todo = declarations(todoStyles(css).cssText);
    const of = (selector: string) =>
      todo
        .filter((decl) => decl.selectors.includes(selector))
        .map((decl) => [decl.property, decl.value]);
    // A count too wide for its cell spills toward the disc, not past the end: a flex row packed at
    // its end, in a column that may shrink below it. Never on two lines; Today's overdue is a dot
    // on its icon, so its digits sit where the others' do (backlog item 559).
    expect(of('.todo-tile')).toContainEqual(['grid-template-columns', 'auto minmax(0, 1fr)']);
    expect(of('.todo-tile-count')).toEqual(
      expect.arrayContaining([
        ['display', 'flex'],
        ['align-items', 'baseline'],
        ['justify-content', 'flex-end'],
        ['white-space', 'nowrap'],
      ]),
    );
    expect(of('.todo-tile-count > .todo-overdue-mark')).toEqual([]);
  });

  it('draws the title menu as the month’s button, which reads none of the toolbar’s fills', () => {
    const card = declarations(cardStyles.cssText);
    const todo = declarations(todoStyles(css).cssText);
    const on = (decls: typeof seams, selector: string) =>
      decls
        .filter((decl) => decl.selectors.includes(selector))
        .map((decl) => [decl.at.join(), decl.property, decl.value]);
    // The month's button rests on nothing and washes as an event does (backlog item 558), so the
    // seams give the title menu nothing, and its hover and press are the month's own washes.
    expect(on(seams, '.todo-title-menu')).toEqual([]);
    const washes = card
      .filter(
        (decl) =>
          /^background/.test(decl.property) &&
          (decl.selectors.includes('.toolbar-month-button:hover') ||
            decl.selectors.includes('.toolbar-month-button:active')),
      )
      .map((decl) => [decl.at.join(), decl.selectors[decl.selectors.length - 1], decl.value]);
    expect(washes).toEqual([
      ['@media (hover: hover)', '.toolbar-month-button:hover', flat(EVENT_WASH_HOVER.cssText)],
      ['', '.toolbar-month-button:active', flat(EVENT_WASH_PRESSED.cssText)],
      [
        '@supports not (color: color-mix(in srgb, red, blue)),@media (hover: hover)',
        '.toolbar-month-button:hover',
        EVENT_WASH_HOVER_WITHOUT_COLOR_MIX.cssText,
      ],
      [
        '@supports not (color: color-mix(in srgb, red, blue))',
        '.toolbar-month-button:active',
        EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX.cssText,
      ],
    ]);
    // Its pill, hover, press, ring and caret are the month's rules (toolbar-month-button and
    // toolbar-month-icon): todos.js gives the button nothing of its own to drift from them, only
    // the color its washes are mixed from, its list's where it names one (backlog item 756,
    // pinned in hover-harmony.test.ts).
    expect(
      on(todo, '.todo-title-menu').filter(([, property]) => !property.startsWith('--')),
    ).toEqual([]);
    expect(on(todo, '.todo-title-menu').map(([, property]) => property)).toEqual([
      '--calendar-card-state-color',
      '--calendar-card-wash-hover',
      '--calendar-card-wash-pressed',
      '--todo-row-wash-hover',
      '--todo-row-wash-pressed',
      '--calendar-card-wash-hover',
      '--calendar-card-wash-pressed',
    ]);
    expect(on(todo, '.toolbar-month-button')).toEqual([]);
    expect(on(todo, '.toolbar-month-icon')).toEqual([]);
    for (const selector of ['.toolbar-month-button:hover', '.toolbar-month-button:focus-visible']) {
      expect(card.some((decl) => decl.selectors.includes(selector))).toBe(true);
    }
    // Pulled back by the pill's start padding, as the month is, so its words stay in place.
    const monthPad = card.find(
      (decl) =>
        decl.selectors.includes('.toolbar-month-button') && decl.property === 'padding-inline',
    )!.value;
    const pullBack = (decls: typeof seams, selector: string) =>
      decls.find(
        (decl) => decl.selectors.includes(selector) && decl.property === 'margin-inline-start',
      )?.value;
    expect(pullBack(card, '.toolbar-month.with-picker')).toBe(`-${monthPad.split(' ')[0]}`);
    expect(pullBack(todo, '.todo-pane-heading.with-menu')).toBe(`-${monthPad.split(' ')[0]}`);
  });

  it('leaves the overdue dot’s ink to todos.js, which sets the dot and defines it on the card', () => {
    expect(seams.filter((decl) => decl.property === '--todo-dot-ink')).toEqual([]);
    const ink = declarations(todoStyles(css).cssText).filter(
      (decl) => decl.property === '--todo-dot-ink',
    );
    // Each tier on the card, and the floor a browser without color-mix() can draw (spec 17.1).
    expect(ink.map((decl) => [decl.at.join(), decl.selectors.join()])).toEqual([
      ['', ':host'],
      ['@supports not (color: color-mix(in srgb, red, blue))', ':host'],
      ['@supports (color: color-mix(in oklab, red, blue))', ':host'],
      [
        '@supports (color: oklch(from red l c h)) and (content-visibility: auto) and (width: round(1px, 1px))',
        ':host',
      ],
    ]);
    expect(ink[1].value).toBe('var(--warning-color, #ffa600)');
  });

  it('is adopted once by a card with lists, after the card’s own sheets', async () => {
    const card = await mount({ ...LIST_CARD });
    card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...LIST_CARD });
    await settle([card]);
    const sheets = card.shadowRoot!.adoptedStyleSheets;
    expect(sheets.filter((sheet) => sheet === todoSeamStyles.styleSheet)).toHaveLength(1);
    expect(sheets[sheets.length - 1]).toBe(todoSeamStyles.styleSheet);
    // A card drawing avatars, as every chip does, adopts the profiles' sheet right after the
    // card's own and ahead of the seams', so the seams' rules still win a tie (backlog item 821).
    const chips = await mount({ ...LIST_CARD, toolbar: { show: true, legend: 'chips' } });
    const drawn = chips.shadowRoot!.adoptedStyleSheets;
    expect(drawn[drawn.length - 1]).toBe(todoSeamStyles.styleSheet);
    expect(drawn.indexOf(identityStyles.styleSheet!)).toBe(1);
  });
});

describe('the filter with lists', () => {
  const MENU = { ...LIST_CARD, toolbar: { show: true, legend: 'menu' } };
  // Every list is under a profile, and chips are keyed by it. Chores, with no calendar, is a
  // profile of its own holding one list, so the menu draws it as that list, by the list's id.
  const KEY: Record<string, string> = { [ANNA]: 'profile:anna', [CHORES]: 'profile:chores' };
  const MENU_KEY: Record<string, string> = { [ANNA]: 'profile:anna', [CHORES]: CHORES };
  const row = (card: Card, id: string) =>
    $<HTMLLabelElement>(card, `.legend-menu-row[data-calendar="${MENU_KEY[id]}"]`)!;
  const checked = (card: Card, id: string) =>
    row(card, id).querySelector<HTMLInputElement>('input')!.checked;
  const toggle = async (card: Card, id: string) => {
    row(card, id).querySelector<HTMLInputElement>('input')!.click();
    await settle([card]);
  };

  it('draws one section, Profiles, in the order written, and a ringed chip for each list', async () => {
    const card = await mount(MENU);
    const sections = $$(card, '.legend-menu-list > .legend-menu-section');
    // One heading over every profile, Chores' list among them where it is written; Not assigned
    // stands on its own after it, set apart with no heading (A23).
    expect(sections.map((section) => section.getAttribute('aria-label'))).toEqual([
      'Profiles',
      null,
    ]);
    expect(sections[1].classList.contains('legend-menu-own')).toBe(true);
    expect(sections[1].querySelector('.legend-menu-label')!.textContent).toBe('Not assigned');
    expect($(card, '.legend-menu-list')!.hasAttribute('role')).toBe(false);
    expect(
      [...sections[0].querySelectorAll('.legend-menu-label')].map((label) => label.textContent),
    ).toEqual(['Anna', 'Chores']);
    expect(row(card, CHORES).style.getPropertyValue('--calendar-card-legend-color')).toBe(
      'var(--primary-color)',
    );
    const chips = await mount({ ...LIST_CARD, toolbar: { show: true, legend: 'chips' } }, 1400);
    const chip = $(chips, `.legend-chip[data-calendar="${KEY[CHORES]}"]`);
    expect(chip?.classList.contains('todo-list')).toBe(true);
    expect(chip?.getAttribute('aria-description')).toBe('To-do lists');
    expect(
      $(chips, `.legend-chip[data-calendar="${KEY[ANNA]}"]`)?.hasAttribute('aria-description'),
    ).toBe(false);
  });

  it('spaces the rows of each section as the menu spaces a card’s without lists', async () => {
    const card = await mount(MENU);
    // The sections hold the rows and the people, so the list's own gap spaced only the two of
    // them, and the rows inside each touched. A card of two profiles offers Only, whose button
    // shares each row; Chores, a profile holding one list alone, is drawn as that list.
    expect(
      $$(card, '.legend-menu-section').flatMap((section) =>
        [...section.children].map((child) => child.className),
      ),
    ).toEqual([
      'legend-menu-heading',
      'legend-menu-only-row',
      'legend-menu-only-row',
      'legend-menu-only-row legend-menu-unassigned',
    ]);
    /** A rule's declarations, by its selector. */
    const of = (sheet: string, selector: string) =>
      declarations(sheet)
        .filter(({ at, selectors }) => at.length === 0 && selectors.includes(selector))
        .map(({ property, value }) => `${property}: ${value}`);
    // The rows scroll in the list, which holds every section.
    expect(of(todoSeamStyles.cssText, '.legend-menu-section')).toEqual(
      of(cardStyles.cssText, '.legend-menu-list').filter(
        (declaration) => !/^(min-height|overflow|overscroll)/.test(declaration),
      ),
    );
    expect(of(todoSeamStyles.cssText, '.legend-menu-section')).toEqual([
      'display: flex',
      'flex-direction: column',
      'gap: 2px',
    ]);
    // A section's heading keeps 2px of its own under it, besides the gap (backlog item 571).
    expect(of(todoSeamStyles.cssText, '.legend-menu-heading')).toContain('padding: 6px 10px 2px');
  });

  it('keeps a hidden list beside a hidden calendar, across a reload', async () => {
    const card = await mount(MENU);
    await toggle(card, CHORES);
    expect(checked(card, CHORES)).toBe(false);
    expect(stored()).toEqual([{ hiddenLists: [CHORES] }]);
    await toggle(card, ANNA);
    expect(stored()).toEqual([{ hiddenLists: [CHORES], hidden: [KEY[ANNA]] }]);
    card.remove();
    // Restored with the configuration, before the card is attached and reads storage again.
    const fresh = document.createElement('calendar-card-pro-dev') as Card;
    fresh.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...MENU });
    expect([
      ...(fresh as unknown as { _calendarFilter: { hiddenCalendars: Set<string> } })._calendarFilter
        .hiddenCalendars,
    ]).toEqual(expect.arrayContaining([KEY[ANNA], CHORES]));
    const again = await mount(MENU);
    expect([checked(again, CHORES), checked(again, ANNA)]).toEqual([false, false]);
  });

  it('takes up a list another card on the page hides', async () => {
    const [first, second] = [await mount(MENU), await mount(MENU)];
    await toggle(first, CHORES);
    await settle([second]);
    expect(checked(second, CHORES)).toBe(false);
  });

  it('takes up another tab’s write, calendars and lists together', async () => {
    const card = await mount(MENU);
    const writer = await mount(MENU);
    await toggle(writer, CHORES);
    await toggle(writer, ANNA);
    writer.remove();
    const tab = () =>
      window.dispatchEvent(
        new StorageEvent('storage', {
          key: CHOICES_KEY,
          newValue: localStorage.getItem(CHOICES_KEY),
          storageArea: localStorage,
        }),
      );
    // The page's own announcement has reached this card; undo it, so only the other tab's write
    // can hide anything.
    (
      card as unknown as { _calendarFilter: { hiddenCalendars: Set<string> } }
    )._calendarFilter.hiddenCalendars = new Set();
    card.requestUpdate();
    await settle([card]);
    expect([checked(card, ANNA), checked(card, CHORES)]).toEqual([true, true]);
    tab();
    await settle([card]);
    expect([checked(card, ANNA), checked(card, CHORES)]).toEqual([false, false]);
  });

  it('keeps a hidden list storage would not take, as it keeps such a calendar', async () => {
    const [card, other] = [await mount(MENU), await mount(MENU)];
    // A full device.
    const real = localStorage;
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => real.getItem(key),
      setItem: (key: string, value: string) => {
        if (key === CHOICES_KEY) throw new DOMException('full', 'QuotaExceededError');
        real.setItem(key, value);
      },
      removeItem: (key: string) => real.removeItem(key),
    });
    await toggle(card, CHORES);
    await toggle(card, ANNA);
    vi.stubGlobal('localStorage', real);
    expect(localStorage.getItem(CHOICES_KEY)).toBeNull();
    // Taken off the page and put back, it reads storage again.
    card.remove();
    document.body.appendChild(card);
    await settle([card]);
    expect([checked(card, ANNA), checked(card, CHORES)]).toEqual([false, false]);
    // Another card of the configuration heard the change, and keeps it too.
    other.remove();
    document.body.appendChild(other);
    await settle([other]);
    expect([checked(other, ANNA), checked(other, CHORES)]).toEqual([false, false]);
  });

  it('shows every list again once another tab clears storage', async () => {
    const card = await mount(MENU);
    await toggle(card, CHORES);
    await toggle(card, ANNA);
    localStorage.clear();
    window.dispatchEvent(new StorageEvent('storage', { key: null, storageArea: localStorage }));
    await settle([card]);
    expect([checked(card, ANNA), checked(card, CHORES)]).toEqual([true, true]);
  });

  it('shows and hides the lists with Show all and Hide all', async () => {
    const card = await mount(MENU);
    $(card, '[data-action="hide-all"]')!.click();
    await settle([card]);
    expect([checked(card, ANNA), checked(card, CHORES)]).toEqual([false, false]);
    $(card, '[data-action="show-all"]')!.click();
    await settle([card]);
    expect([checked(card, ANNA), checked(card, CHORES)]).toEqual([true, true]);
  });

  it('hands the overlay the lists it hides', async () => {
    const card = await mount(MENU);
    await toggle(card, CHORES);
    let detail: { dialogParams?: { hidden: string[]; todos?: TodoConfig.OverlayTodos } } = {};
    card.addEventListener('show-dialog', (ev) => (detail = (ev as CustomEvent).detail));
    (card as unknown as { _openOverlay(): void })._openOverlay();
    expect(detail.dialogParams?.hidden).toEqual([CHORES]);
    expect(detail.dialogParams?.todos?.hiddenLists).toEqual([CHORES]);
    const inner = document.createElement('calendar-card-pro-dev') as Card & {
      overlayFrame?: unknown;
    };
    inner.overlayFrame = { close() {}, ...detail.dialogParams };
    inner.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...MENU });
    inner.hass = hass();
    document.body.appendChild(inner);
    await settle([inner]);
    expect(checked(inner, CHORES)).toBe(false);
  });

  it('forgets every to-do choice on Reset', async () => {
    const card = await mount({
      ...LIST_CARD,
      toolbar: { show: true, legend: 'menu', reset: true },
    });
    expect($(card, '.reset-button')!.classList.contains('unavailable')).toBe(true);
    $(card, '[data-view="todos"]')!.click();
    await settle([card]);
    // The body alone lights it.
    expect($(card, '.reset-button')!.classList.contains('unavailable')).toBe(false);
    // The filter acts on the calendar, so the To-dos body hides it (spec §7.10): back there first.
    $(card, '[data-view="agenda"]')!.click();
    await settle([card]);
    await toggle(card, CHORES);
    $(card, '[data-view="todos"]')!.click();
    await settle([card]);
    const reset = $(card, '.reset-button')!;
    reset.click();
    await settle([card]);
    expect(localStorage.getItem(CHOICES_KEY) ?? '').not.toContain(CHORES);
    expect(stored()).toEqual([]);
    expect(checked(card, CHORES)).toBe(true);
    expect($(card, '.todo-view')).toBeNull();
  });
});

describe('the renderers’ and the popover’s seams', () => {
  /** A layout's mark of a day's to-dos, holding a child so a test can tell it drew. */
  const mark = (layout: string, todos: unknown) =>
    html`<span class="todo-day" data-layout=${layout} data-todos=${String(todos)}><b></b></span>`;
  const leaves: TodoLeaves = {
    gridMarks: () => ({ days: [], minutesPerPx: 1, rulePx: 1, dayPx: Infinity }),
    // Each day's to-dos after Grid's own parts, never in their place.
    grid: (input) => ({
      bandRows: 0,
      band: [],
      head: [],
      plane: input.days.filter(Boolean).map((todos) => mark('grid', todos)),
      more: [],
      reserve: [],
    }),
    // The day's events in their own order, then one row marking its to-dos.
    rows: (layout, todos, rows) => [
      ...rows.events.map((_event, index) => rows.event(index, index, rows.events.length + 1)),
      layout === 'column'
        ? mark(layout, todos)
        : html`<tr>
            <td class="event">${mark(layout, todos)}</td>
          </tr>`,
    ],
    // The day's snippets, then one marking its to-dos.
    summary: (todos, snippets) => [
      ...snippets.events.map((_event, index) => snippets.event(index)),
      mark('summary', todos),
    ],
    inLane: (_todos, lane, lanes) => lane === lanes[0],
    rowAt: (_todos, events, row) => (row < events.length ? row : undefined),
    scaleAt: () => undefined,
    count: () => 1,
    more: () => '',
    month: (todos) => ({ owns: [], name: '', onMore: 0, items: mark('month', todos) }),
    monthKeeps: () => false,
    monthHolds: () => ({ tracks: new Set(), more: false, mark: false }),
    monthPromotes: () => false,
    // The day's events, then one segment standing for its to-dos.
    narrow: (_todos, events) => ({
      name: '',
      items: [],
      marks: [...events.map((_event, event) => ({ event })), { color: 'rgb(1, 2, 3)' }],
    }),
    beside: () => nothing,
    dated: () => undefined,
  };
  /** A template's text, its nested templates' included. */
  const text = (result: unknown): string =>
    JSON.stringify(result, (_, value) => (typeof value === 'function' ? undefined : value));

  afterEach(() => setTodoLeaves(undefined));

  it('are reached only where a day holds to-dos and the leaves are here', () => {
    expect(todoLeavesOf([{ todos: ['x'] }])).toBeUndefined();
    setTodoLeaves(leaves);
    expect(todoLeavesOf([{}, { todos: undefined }])).toBeUndefined();
    expect(todoLeavesOf([{}, { todos: ['x'] }])).toBe(leaves);
  });

  /** A card in a layout, with a runtime that puts one to-do on every day. */
  async function projected(view: string, width: number, extra = {}) {
    const card = await mount({ todo_lists: [CHORES], view, days_to_show: 3, ...extra }, width);
    const runtime = {
      composeTodoDays: (days: Types.EventsByDay[]) =>
        days.map((day) => ({ ...day, todos: [`todo-${day.timestamp}`] })),
      todosOn: (start: Date, days: number) =>
        Array.from({ length: days }, (_, each) => [
          `todo-${new Date(start.getFullYear(), start.getMonth(), start.getDate() + each).getTime()}`,
        ]),
      leaves,
    };
    Object.assign(card, { _todos: { ...runtime, attachStyles() {}, strings: () => ({}) } });
    setTodoLeaves(leaves);
    card.requestUpdate();
    await settle([card]);
    return card;
  }

  it('draws a lane day through the list leaf', async () => {
    const card = await projected('list', 1200, {
      entities: [ANNA, 'calendar.ben'],
      lanes: true,
    });
    expect($(card, '.list-lane-matrix, .lane-head, [class*="lane"]')).not.toBeNull();
    expect($$(card, '.todo-day[data-layout="list"]').length).toBeGreaterThan(0);
  });

  it('draw a Day List with to-dos and no events through the leaf, with no “No events”', () => {
    setTodoLeaves(leaves);
    const config = Config.DEFAULT_CONFIG as unknown as Types.Config;
    const list = (todos?: unknown) =>
      MonthRender.renderMonthDayList(
        new Date(2026, 10, 20),
        [],
        config,
        'en',
        null,
        false,
        undefined,
        undefined,
        3,
        undefined,
        undefined,
        todos,
      );
    expect(text(list(['t']))).toContain('day-rows');
    expect(text(list(['t']))).not.toContain('month-day-list-empty');
    expect(text(list())).toContain('month-day-list-empty');
  });

  it.each([
    ['list', 1200, 'list'],
    ['column', 1200, 'column'],
    ['grid', 1200, 'grid'],
    ['month', 1200, 'month'],
  ])('compose and draw %s at %i px through the %s leaf', async (view, width, layout) => {
    const card = await projected(view, width);
    const days = $$(card, `.todo-day[data-layout="${layout}"]`);
    expect(days.length).toBeGreaterThan(0);
    expect(days.every((day) => day.dataset.todos?.startsWith('todo-'))).toBe(true);
    expect(days.every((day) => day.childElementCount > 0)).toBe(true);
  });

  it('compose and draw a narrow month through the narrow leaf, its to-dos its capsules’ segments', async () => {
    const card = await projected('month', 300);
    const days = $$(card, '.month-narrow .month-day');
    expect(days.length).toBeGreaterThan(0);
    for (const day of days) {
      const segments = [...day.querySelectorAll<HTMLElement>('.month-narrow-mark')];
      expect(segments[segments.length - 1]?.style.backgroundColor).toBe('rgb(1, 2, 3)');
    }
  });

  it('hand the Day List’s and the Day Panel’s rows their day’s to-dos', () => {
    setTodoLeaves(leaves);
    const event = {
      summary: 'Swimming',
      start: { dateTime: '2026-11-20T15:00:00Z' },
      end: { dateTime: '2026-11-20T16:00:00Z' },
    } as Types.CalendarEventData;
    const config = Config.DEFAULT_CONFIG as unknown as Types.Config;
    const rows = (todos?: unknown) =>
      MonthRender.renderMonthDayRows(
        [event],
        config,
        'en',
        null,
        false,
        undefined,
        undefined,
        false,
        todos,
      );
    expect(text(rows(['t']))).toContain('day-rows');
    expect(text(rows())).not.toContain('day-rows');
  });

  it('hand the Day List and the Day Panel their day’s to-dos', async () => {
    const raw = { entities: [ANNA], todo_lists: [CHORES], view: 'month' };
    const setup = TodoConfig.resolveTodoSetup(raw, raw as unknown as Types.Config);
    // In the overlay the Day List runs through every day, each with every row.
    const card = document.createElement('calendar-card-pro-dev') as Card & {
      overlayFrame?: unknown;
    };
    card.overlayFrame = { close() {}, hidden: [], todos: { setup, surface: 'calendar' } };
    card.setConfig({ type: 'custom:calendar-card-pro', ...raw });
    card.hass = hass();
    document.body.appendChild(card);
    await settle([card]);
    deliverWidth(card, 300);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    Object.assign(card, {
      _todos: {
        composeTodoDays: (days: Types.EventsByDay[]) =>
          days.map((day) => ({ ...day, todos: [`todo-${day.timestamp}`] })),
        todosOn: (start: Date, days: number) =>
          Array.from({ length: days }, (_, each) => [
            `todo-${new Date(start.getFullYear(), start.getMonth(), start.getDate() + each).getTime()}`,
          ]),
        leaves,
        attachStyles() {},
        strings: () => ({}),
      },
    });
    setTodoLeaves(leaves);
    card.requestUpdate();
    await settle([card]);
    const today = `todo-${new Date(2026, 10, 20).getTime()}`;
    const own = '.month-days-day[data-day="2026-11-20"] .todo-day[data-layout="day-rows"]';
    expect($(card, own)?.dataset.todos).toBe(today);

    let detail: { dialogParams?: { source: { rows(): { values: unknown[] } } } } = {};
    card.addEventListener('show-dialog', (ev) => (detail = (ev as CustomEvent).detail));
    (card as unknown as { _openDayPanel(day: Date, anchor: HTMLElement): void })._openDayPanel(
      new Date(2026, 10, 20),
      card,
    );
    const panel = detail.dialogParams!.source.rows();
    expect(text(panel)).toContain('day-rows');
    expect(text(panel)).toContain(today);
  });

  it('host controls from the first paint on a card with lists, so the card is no button', async () => {
    const plain = await mount({ entities: ['calendar.ben'], tap_action: { action: 'more-info' } });
    expect($(plain, 'ha-card')?.getAttribute('role')).toBe('button');
    const listed = await mount({
      entities: ['calendar.ben'],
      todo_lists: [CHORES],
      tap_action: { action: 'more-info' },
    });
    expect($(listed, 'ha-card')?.hasAttribute('role')).toBe(false);
    expect($(listed, '.card-tap-control')).not.toBeNull();
  });

  it('keep a press on a to-do target its own, as a row link’s is', () => {
    const card = document.createElement('div');
    const target = document.createElement('button');
    target.className = TODO_TARGET_CLASS;
    card.appendChild(target);
    expect(startsOnRowLink([target, card], card)).toBe(true);
    expect(startsOnRowLink([document.createElement('button'), card], card)).toBe(false);
  });

  it('let the popover draw a to-do’s session in place of an event’s, and dispose of it', async () => {
    const session = {
      render: vi.fn(() => html`<p class="todo-session">Water the plants</p>`),
      dispose: vi.fn(),
    };
    const popover = document.createElement(EVENT_POPOVER_TAG) as HTMLElement & {
      showDialog(params: unknown): void;
      updateComplete: Promise<unknown>;
    };
    popover.showDialog({ mode: 'event', calendarId: ANNA, todo: session });
    document.body.appendChild(popover);
    await settle([popover]);
    expect(popover.shadowRoot!.querySelector('.todo-session')?.textContent).toBe(
      'Water the plants',
    );
    popover.remove();
    expect(session.dispose).toHaveBeenCalledTimes(1);
  });

  it('end a session once when detached and then reused for another', async () => {
    const session = () => ({
      render: vi.fn(() => html`<p>Water the plants</p>`),
      dispose: vi.fn(),
    });
    const [first, second] = [session(), session()];
    const popover = document.createElement(EVENT_POPOVER_TAG) as HTMLElement & {
      showDialog(params: unknown): void;
    };
    popover.showDialog({ mode: 'event', calendarId: ANNA, todo: first });
    document.body.appendChild(popover);
    await settle([popover as never]);
    popover.remove();
    expect(first.dispose).toHaveBeenCalledTimes(1);
    const drawn = first.render.mock.calls.length;
    // Attached again before anything new is shown: a disposed session is never drawn.
    document.body.appendChild(popover);
    (popover as unknown as { requestUpdate(): void }).requestUpdate();
    await settle([popover as never]);
    expect(first.render).toHaveBeenCalledTimes(drawn);
    popover.showDialog({ mode: 'event', calendarId: ANNA, todo: second });
    await settle([popover as never]);
    expect(first.dispose).toHaveBeenCalledTimes(1);
    expect(second.render).toHaveBeenCalled();
    popover.remove();
    expect([first.dispose.mock.calls.length, second.dispose.mock.calls.length]).toEqual([1, 1]);
  });

  it('end a to-do’s session once on close, and the one a new session replaces', async () => {
    const session = () => ({
      render: vi.fn(() => html`<p>Water the plants</p>`),
      dispose: vi.fn(),
    });
    const [first, second] = [session(), session()];
    const popover = document.createElement(EVENT_POPOVER_TAG) as HTMLElement & {
      showDialog(params: unknown): void;
      _closeNow(): void;
    };
    popover.showDialog({ mode: 'event', calendarId: ANNA, todo: first });
    document.body.appendChild(popover);
    await settle([popover as never]);
    popover.showDialog({ mode: 'event', calendarId: ANNA, todo: second });
    expect([first.dispose.mock.calls.length, second.dispose.mock.calls.length]).toEqual([1, 0]);
    popover._closeNow();
    popover.remove();
    expect([first.dispose.mock.calls.length, second.dispose.mock.calls.length]).toEqual([1, 1]);
  });
});

describe('a to-do control’s hover and press (backlog item 511)', () => {
  const todo = declarations(todoStyles(css).cssText);
  /** Every paint the to-do sheet gives a selector under the pointer or pressed, outside forced colors. */
  const states = todo.filter(
    (decl) =>
      !decl.at.some((at) => at.includes('forced-colors')) &&
      decl.selectors.some((selector) => /:(hover|active)\b/.test(selector)) &&
      /^(background|background-color|box-shadow)$/.test(decl.property),
  );

  it('paints every hover and press in the card’s own colors, never a gray of its own', () => {
    expect(states.length).toBeGreaterThan(10);
    // The toolbar's fills and steps, an event's washes and a day's: each the theme's accent. A
    // checkbox's disc is its list's own color, else the card's accent, else the popover's (backlog
    // items 731 and 732).
    const tokens =
      /var\(--(calendar-card-toolbar-(fill|step)-(hover|pressed)|todo-row-wash-(hover|pressed)|calendar-card-day-add-wash)(, var\(--(hover|press)-wash\))?\)/;
    // An event's own wash, laid on a layer of its own on an untinted card's days with to-dos: in
    // List by the card's formula from its cell, in Columns by the event's own washes, its inset
    // shadow kept clear (backlog item 864).
    const eventWash =
      /^(color-mix\( in srgb, var\(--todo-day-event-ink\) var\(--calendar-card-event-(hover|pressed)-share, var\(--calendar-card-wash-(hover|pressed)-share, \d+%\)\), transparent \)|var\(--calendar-card-wash-(hover|pressed)\)|inset 0 0 0 100vmax transparent)$/;
    for (const decl of states) {
      // A wash cleared where the row takes it, the confirming button's own red pill (a
      // darker fixed red, backlog item 758), or a card token. Without color-mix() an accent cannot be made translucent,
      // so a gray stands in, as the card's own does.
      const allowed =
        decl.value === 'transparent' ||
        decl.at.some((at) => at.startsWith('@supports not (color: color-mix')) ||
        (decl.selectors.every((selector) => selector.includes('.todo-danger')) &&
          ['#b22424', '#9e2020'].includes(decl.value)) ||
        tokens.test(decl.value) ||
        eventWash.test(decl.value) ||
        /^color-mix\( in srgb, var\(--calendar-card-todo-ring, var\(--ha-ripple-hover-color, var\(--accent\)\)\) var\(--calendar-card-disc-(hover|pressed)-share, \d+%\), transparent \)$/.test(
          decl.value,
        );
      expect(allowed, `${decl.selectors.join(', ')} { ${decl.property}: ${decl.value} }`).toBe(
        true,
      );
    }
    expect(todo.filter((decl) => /--todo-(hover|press)-fill/.test(decl.property))).toEqual([]);
  });

  it('answers in every to-do control that opens, adds or presses something', () => {
    const hovered = new Set(
      states
        .filter((decl) => decl.at.includes('@media (hover: hover)'))
        // A dense line stands still while its ring is under a mouse (backlog item 732).
        .flatMap((decl) =>
          decl.selectors.map((selector) =>
            selector.replace(/:hover.*$/, '').replace(':not([data-ring-hover])', ''),
          ),
        ),
    );
    for (const control of [
      '.todo-sb-head button.todo-route',
      '.todo-sb-head .todo-add-to',
      'button.todo-sb-more',
      '.todo-tile:not(.selected)',
      '.todo-rail-row:not(.selected)',
      '.todo-card-head button.todo-route',
      '.todo-fold',
      '.todo-more',
      '.todo-button:not([disabled])',
      '.todo-info',
      '.todo-add-info',
      '.todo-row > .todo-body',
      // Only where they open something: a static overdue summary does not answer.
      ".todo-line[role='button']",
      'button.todo-grid-pill',
      'button.todo-grid-marker',
      'button.todo-entry',
      'button.todo-grid-overdue',
    ]) {
      expect(hovered, control).toContain(control);
    }
    // The sidebar's tabs answer as a tab does, not with a fill: the other one is underlined under
    // a pointer (backlog item 559).
    expect(
      todo
        .filter(
          (decl) =>
            decl.at.includes('@media (hover: hover)') &&
            decl.selectors.includes(".todo-sb-segment:not([aria-pressed='true']):hover"),
        )
        .map((decl) => `${decl.property}: ${decl.value}`),
    ).toEqual([
      'color: var(--primary-text-color)',
      'text-decoration: underline',
      'text-underline-offset: 0.35em',
    ]);
  });

  it('gives the sidebar and the To-dos view the toolbar’s fills, and the card the event’s washes', () => {
    const seams = declarations(todoSeamStyles.cssText);
    const on = (selector: string, property: string) =>
      seams
        .filter(
          (decl) =>
            decl.at.length === 0 && decl.selectors.includes(selector) && decl.property === property,
        )
        .map((decl) => decl.value);
    const toolbar = declarations(cardStyles.cssText).filter((decl) =>
      decl.selectors.includes('.card-toolbar'),
    );
    for (const fill of [
      '--calendar-card-toolbar-fill-hover',
      '--calendar-card-toolbar-fill-pressed',
    ]) {
      expect(on('.todo-surface', fill)).toEqual(
        toolbar
          .filter((decl) => decl.at.length === 0 && decl.property === fill)
          .map((decl) => decl.value),
      );
    }
    expect(on('ha-card', '--todo-row-wash-hover')).toHaveLength(1);
    expect(on('ha-card', '--todo-row-wash-pressed')).toHaveLength(1);
  });

  it('rounds every to-do wash the pointer draws, as the controls beside it are (542)', () => {
    // A selector's last compound: its classes and its pseudo-element, without its tag, its
    // attributes, its :not() and its states, so `button.todo-sb-more:hover` is `.todo-sb-more`.
    const last = (selector: string) => {
      const compound = selector
        .replace(/:has\((?:[^()]|\([^()]*\))*\)/g, '')
        .split(/\s*[>+~\s]\s*/)
        .pop()!;
      const bare = compound
        .replace(/:not\((?:[^()]|\([^()]*\))*\)/g, '')
        .replace(/\[[^\]]*\]/g, '')
        .replace(/:(hover|active)\b/g, '');
      return {
        classes: bare.match(/\.[\w-]+/g) ?? [],
        pseudo: /::[\w-]+/.exec(bare)?.[0] ?? '',
      };
    };
    // A Month to-do's line is drawn as the card's own line, whose corners it keeps.
    const drawnAs: Record<string, string> = { '.todo-line': '.month-line' };
    const rounded = [...todo, ...declarations(cardStyles.cssText)]
      .filter((decl) => /^border(-\w+)*-radius$/.test(decl.property) && !/^0\w*$/.test(decl.value))
      .flatMap((decl) => decl.selectors.map(last));
    const hovered = states
      .filter((decl) => decl.value !== 'transparent' && decl.at.includes('@media (hover: hover)'))
      .flatMap((decl) => decl.selectors)
      .filter((selector) => /:hover\b/.test(selector))
      // A to-do control's, not the card's own date cell, which a day line holds.
      .filter((selector) => last(selector).classes.some((name) => name.startsWith('.todo-')));
    expect(hovered.length).toBeGreaterThan(15);
    const square = hovered
      // Without :has the details button washes alone, a fallback; with it the row does.
      .filter((selector) => selector !== '.todo-row > .todo-body:hover')
      .filter((selector) => {
        const { classes, pseudo } = last(selector);
        const drawn = [...classes, ...classes.map((name) => drawnAs[name]).filter(Boolean)];
        return !rounded.some(
          (each) =>
            each.pseudo === pseudo &&
            each.classes.length > 0 &&
            each.classes.every((name) => drawn.includes(name)),
        );
      });
    expect(square).toEqual([]);
  });
});

describe('the To-dos view’s rail and scrolling (backlog items 541 and 544)', () => {
  const todo = declarations(todoStyles(css).cssText);
  const card = declarations(cardStyles.cssText);

  it('hands a scroll that reaches the rail’s or a pane’s end on to the page, but in the overlay (541)', () => {
    // As the card's own events do, which keep no scroll of theirs.
    const overscroll = (sheet: typeof todo) =>
      sheet
        .filter((decl) => decl.property.startsWith('overscroll-behavior'))
        .map((decl) => [decl.selectors.join(', '), decl.value]);
    expect(overscroll(todo)).toEqual([
      // A menu's rows keep it, as its dialog did when it was what scrolled.
      ['.todo-menu .todo-menu-choices', 'contain'],
      [':host([in-overlay]) .todo-rail-scroll, :host([in-overlay]) .todo-pane-body', 'contain'],
      // The inline editor's pill bar scrolls sideways alone (backlog item 847): a swipe past its
      // end goes no further, where it would turn into the browser's back gesture. Up and down
      // still reach the page.
      ['.todo-add-pickers', 'contain'],
      // The List Switcher's row the same (backlog item 904).
      ['.todo-sb-switcher', 'contain'],
    ]);
    expect(
      todo.find(
        (decl) =>
          decl.selectors.includes('.todo-add-pickers') && decl.property.startsWith('overscroll'),
      )?.property,
    ).toBe('overscroll-behavior-inline');
    // Sideways, List's columns keep theirs as the pill bar does.
    expect(
      overscroll(card.filter(({ property }) => property !== 'overscroll-behavior-x')).filter(
        ([selectors]) => selectors.includes('content-container'),
      ),
      // A Summary keeps its own only while more days come.
    ).toEqual([['.content-container[data-goes-on]', 'contain']]);
  });

  it('marks where the view is by an opaque tint of its own color, a bold ink and no line (756)', () => {
    // A tile in its icon's color, a list in its own, each mixed with the text color first and laid
    // over a 5% step of the text color, so a list as light or as dark as the rail still steps off
    // it; one look in the rail and the title menu alike, and no frame anywhere.
    const tight = (value: string) =>
      value.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')');
    const of = (selector: string, at = '') =>
      todo
        .filter((decl) => decl.selectors.includes(selector) && decl.at.join(' ') === at)
        .map((decl) => `${decl.property}: ${tight(decl.value)}`);
    expect(of('.todo-tile')).toContain('--todo-sel-color: var(--todo-disc, var(--primary-color))');
    expect(of('.todo-rail-row')).toContain(
      '--todo-sel-color: var(--calendar-card-todo-ring, var(--primary-color))',
    );
    const floor = [
      '--todo-sel-bg: rgba(127, 127, 127, 0.22)',
      '--todo-sel-ink: var(--primary-text-color)',
      'background: var(--todo-sel-bg)',
      'color: var(--todo-sel-ink)',
    ];
    expect(of('.todo-tile.selected')).toEqual(floor);
    expect(of('.todo-rail-row.selected')).toEqual(floor);
    const srgb = '@supports (color: color-mix(in srgb, red, blue))';
    const oklab = '@supports (color: color-mix(in oklab, red, blue))';
    const lch =
      '@supports (color: oklch(from red l c h)) and (content-visibility: auto) and (width: round(1px, 1px))';
    const card = 'var(--calendar-card-background-color, var(--card-background-color))';
    expect(of('.todo-rail-row.selected', srgb)).toEqual([
      '--todo-sel-ground: color-mix(in srgb, var(--todo-sel-color) 64%, var(--primary-text-color))',
      `--todo-sel-base: color-mix(in srgb, var(--primary-text-color) 5%, ${card})`,
      '--todo-sel-bg: color-mix(in srgb, var(--todo-sel-ground) 30%, var(--todo-sel-base))',
      '--todo-sel-ink: color-mix(in srgb, var(--todo-sel-ground) 30%, var(--primary-text-color))',
      // Where relative colors are unknown, the overdue count takes the ink, which holds 4.5:1.
      '--todo-sel-overdue: var(--todo-sel-ink)',
    ]);
    expect(of('.todo-rail-row.selected', oklab)).toEqual([
      '--todo-sel-bg: color-mix(in oklab, var(--todo-sel-ground) 34%, var(--todo-sel-base))',
      '--todo-sel-ink: color-mix(in oklab, var(--todo-sel-ground) 34%, var(--primary-text-color))',
      '--todo-sel-overdue: var(--todo-sel-ink)',
    ]);
    expect(of('.todo-rail-row.selected', lch)).toEqual([
      '--todo-sel-bg: oklab(from color-mix(in oklab, var(--todo-sel-ground) 34%, var(--todo-sel-base)) l calc(a * 2) calc(b * 2))',
      '--todo-sel-ink: oklab(from color-mix(in oklab, var(--todo-sel-ground) 34%, var(--primary-text-color)) l calc(a * 2.2) calc(b * 2.2))',
      // The overdue count at the ink's lightness, in the warning color's hue (review of 756).
      '--todo-sel-overdue: oklab(from color-mix(in oklab, oklab(from var(--todo-sel-ink) l 0 0 / 1), oklab(from var(--warning-color, #ffa600) 0.5 a b / 1)) calc((l * 2 - 0.5) + 0.05 * clamp(-1, (l * 2 - 1) * 1000, 1)) calc(a * 0.9) calc(b * 0.9) / 1)',
    ]);
    // Completed is gray among gray tiles: a deeper step of the text color, its icon turned over.
    expect(of(".todo-tile.selected[data-at='completed']", srgb)).toEqual([
      `--todo-sel-bg: color-mix(in srgb, var(--primary-text-color) 24%, ${card})`,
      '--todo-sel-ink: var(--primary-text-color)',
    ]);
    expect(of(".todo-tile.selected[data-at='completed'] .todo-tile-disc")).toEqual([
      'background: var(--primary-text-color)',
      'color: var(--primary-background-color, #fff)',
    ]);
    // No frame: nothing chosen draws a line, outside forced colors.
    expect(
      todo
        .filter(
          (decl) =>
            !decl.at.some((at) => at.includes('forced-colors')) &&
            decl.selectors.some((selector) =>
              /\.(todo-tile|todo-rail-row)\.selected\b/.test(selector),
            ) &&
            /^(box-shadow|outline|border)/.test(decl.property) &&
            !decl.selectors.every((selector) => selector.includes('.todo-tile-dot')) &&
            // The keyboard's ring is its own, not a frame around the choice.
            !decl.selectors.every((selector) => selector.includes(':focus-visible')),
        )
        .map((decl) => `${decl.selectors.join(', ')} { ${decl.property} }`),
    ).toEqual([]);
    expect(of('.todo-tile.selected .todo-tile-name')).toEqual([
      'color: var(--todo-sel-ink)',
      'font-weight: 700',
    ]);
    // A name and counts in the sidebar's own colors keep them when chosen; the keyboard's ring takes
    // the ink, which holds 4.5:1 on the tint; Completed's icon is black or white, never the card's
    // background, which may be transparent.
    expect(of('.todo-rail .todo-rail-row.selected > .todo-list-name.todo-list-heading')).toEqual([
      'color: var(--todo-sb-name-color, var(--todo-sel-ink))',
      'font-weight: 700',
    ]);
    expect(of('.todo-rail .todo-rail-row.selected .todo-count')).toEqual([
      'color: var(--todo-sb-meta-color, var(--todo-sel-ink))',
      'font-weight: 600',
    ]);
    // The keyboard's ring is black and white, one inside the other, so one of the two holds on
    // any tint and whatever shows through it; where the tint's luminance can be read, the inner
    // one is the one that holds.
    expect(of('.todo-rail-row.selected:focus-visible')).toEqual([
      '--todo-sel-ring: #000',
      'outline-color: var(--todo-sel-ring)',
      'outline-offset: -4px',
      'box-shadow: inset 0 0 0 2px #fff',
    ]);
    expect(
      of(
        '.todo-rail-row.selected:focus-visible',
        '@supports (color: color(from red xyz-d65 x y z)) and (content-visibility: auto) and (width: round(1px, 1px))',
      ),
    ).toEqual([
      '--todo-sel-ring: color(from var(--todo-sel-bg) xyz-d65 calc(0.9505 * round(clamp(0, (0.179 - y) * 100000, 1), 1)) round(clamp(0, (0.179 - y) * 100000, 1), 1) calc(1.089 * round(clamp(0, (0.179 - y) * 100000, 1), 1)) / 1)',
      'box-shadow: inset 0 0 0 2px color(from var(--todo-sel-ring) xyz-d65 calc(0.9505 - x) calc(1 - y) calc(1.089 - z) / 1)',
    ]);
    expect(
      of(
        ".todo-tile.selected[data-at='completed'] .todo-tile-disc",
        '@supports (color: color(from red xyz-d65 x y z)) and (content-visibility: auto) and (width: round(1px, 1px))',
      ),
    ).toEqual([
      'color: color(from var(--primary-text-color) xyz-d65 calc(0.9505 * round(clamp(0, (0.179 - y) * 100000, 1), 1)) round(clamp(0, (0.179 - y) * 100000, 1), 1) calc(1.089 * round(clamp(0, (0.179 - y) * 100000, 1), 1)) / 1)',
    ]);
    // The overdue count keeps an amber ink, the theme's overdue color first.
    expect(of('.todo-rail-row.selected .todo-badge')).toEqual([
      'color: var(--calendar-card-todo-overdue, var(--todo-sel-overdue, var(--primary-text-color)))',
      'font-weight: 600',
    ]);
    expect(
      todo.filter((decl) =>
        decl.selectors.some((selector) => selector.startsWith('.todo-menu .todo-rail-row')),
      ),
    ).toEqual([]);
  });

  it('fills where the view is in the system’s selection colors in forced colors (756)', () => {
    const forced = (selector: string) =>
      todo
        .filter(
          (decl) =>
            decl.at.includes('@media (forced-colors: active)') && decl.selectors.includes(selector),
        )
        .map((decl) => `${decl.property}: ${decl.value}`);
    // Set as specifically as Completed's own tokens, so they win there too.
    for (const selector of [
      '.todo-tile.selected',
      '.todo-tile.selected[data-at]',
      '.todo-rail-row.selected',
    ]) {
      expect(forced(selector)).toEqual([
        'forced-color-adjust: none',
        '--todo-sel-bg: Highlight',
        '--todo-sel-ink: HighlightText',
        '--todo-sel-overdue: HighlightText',
        'background: Highlight',
        'color: HighlightText',
        'outline: 2px solid Highlight',
      ]);
    }
    expect(forced('.todo-rail .todo-rail-row.selected .todo-badge')).toEqual([
      'color: HighlightText',
    ]);
    expect(forced('.todo-tile.selected[data-at] .todo-tile-disc')).toEqual([
      'background: HighlightText',
      'color: Highlight',
    ]);
    expect(forced('.todo-tile.selected .todo-tile-disc *')).toEqual(['color: Highlight']);
    expect(forced('.todo-rail-row.selected .todo-dot')).toEqual(['background: HighlightText']);
    // What the sidebar's colors and a label's inline icon color paint stays out of the selection.
    for (const selector of [
      '.todo-rail .todo-rail-row.selected > .todo-list-name.todo-list-heading',
      '.todo-rail .todo-rail-row.selected .todo-count',
    ]) {
      expect(forced(selector)).toEqual(['color: HighlightText']);
    }
    expect(forced('.todo-rail-row.selected .label-icon')).toEqual([
      'color: HighlightText !important',
    ]);
    expect(forced('.todo-rail-row.selected:focus-visible')).toEqual([
      'outline: 2px solid HighlightText',
      'outline-offset: -4px',
      'box-shadow: none',
    ]);
  });

  it('answers the pointer on a tile in its icon’s color, over the toolbar’s gray (756)', () => {
    const tight = (value: string) =>
      value.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')');
    const ink =
      'color-mix(in srgb, var(--calendar-card-state-color) 72%, var(--primary-text-color))';
    expect(
      todo
        .filter(
          (decl) =>
            decl.selectors.join(', ') === '.todo-tile' &&
            /^--calendar-card-(state|toolbar)/.test(decl.property),
        )
        .map((decl) => [decl.at.join(' '), decl.property, tight(decl.value)]),
    ).toEqual([
      ['', '--calendar-card-state-color', 'var(--todo-disc, var(--ha-ripple-hover-color))'],
      [
        '',
        '--calendar-card-toolbar-fill-hover',
        `color-mix(in srgb, ${ink} var(--calendar-card-wash-hover-share, 9%), var(--calendar-card-toolbar-fill))`,
      ],
      [
        '',
        '--calendar-card-toolbar-fill-pressed',
        `color-mix(in srgb, ${ink} var(--calendar-card-wash-pressed-share, 18%), var(--calendar-card-toolbar-fill))`,
      ],
      [
        '@supports not (color: color-mix(in srgb, red, blue))',
        '--calendar-card-toolbar-fill-hover',
        'rgba(128, 128, 128, 0.22)',
      ],
      [
        '@supports not (color: color-mix(in srgb, red, blue))',
        '--calendar-card-toolbar-fill-pressed',
        'rgba(128, 128, 128, 0.29)',
      ],
    ]);
  });

  it('names a list with almost no hue in less of it, and rims every dot, so White and Black read (756)', () => {
    const tight = (value: string) =>
      value.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')');
    const lch =
      '@supports (color: oklch(from red l c h)) and (content-visibility: auto) and (width: round(1px, 1px))';
    // In the relative tier the list's color goes into the name's mix at an opacity falling with
    // its chroma, which the mix weighs as a smaller share, and the mix is made opaque again.
    expect(
      todo
        .filter(
          (decl) =>
            decl.property === '--todo-heading-ink' &&
            decl.at.join(' ') === lch &&
            decl.selectors.includes('.todo-list-heading'),
        )
        .map((decl) => tight(decl.value)),
    ).toEqual([
      'oklab(from color-mix(in oklab, oklch(from var(--calendar-card-todo-ring, var(--primary-color)) l c h / calc(alpha * clamp(0.45, c * 20, 1))) 45%, var(--primary-text-color)) l calc(a * 2.2) calc(b * 2.2) / 1)',
    ]);
    const on = (selector: string, at: string) =>
      todo
        .filter((decl) => decl.selectors.join(', ') === selector && decl.at.join(' ') === at)
        .map((decl) => `${decl.property}: ${tight(decl.value)}`);
    expect(on('.todo-dot', '@supports (color: color-mix(in oklab, red, blue))')).toEqual([
      'box-shadow: inset 0 0 0 1px color-mix(in oklab, var(--calendar-card-todo-ring) 50%, var(--primary-text-color))',
    ]);
    // A dot's fill is dropped in forced colors: it is drawn in the system's text color.
    expect(on('.todo-dot', '@media (forced-colors: active)')).toEqual([
      'forced-color-adjust: none',
      'background: CanvasText',
      'box-shadow: none',
    ]);
  });

  it('draws Overdue’s “Show N more” in the overdue ink, after the “+N more” it is (756)', () => {
    const at = (selector: string, property: string) =>
      todo.findIndex(
        (decl) =>
          decl.at.length === 0 &&
          decl.selectors.join(', ') === selector &&
          decl.property === property,
      );
    expect(todo[at('.todo-overdue-toggle', 'color')].value).toBe(
      'var(--calendar-card-todo-overdue, var(--todo-overdue-ink))',
    );
    expect(at('.todo-overdue-toggle', 'color')).toBeGreaterThan(at('.todo-more', 'color'));
  });

  it('sets My Lists’ rows 40px tall and 4px apart, so two never touch (544)', () => {
    const value = (sheet: typeof todo, selector: string, property: string) =>
      sheet
        .filter(
          (decl) =>
            decl.at.length === 0 && decl.selectors.includes(selector) && decl.property === property,
        )
        .map((decl) => decl.value);
    const height = ['40px'];
    const gap = ['4px'];
    // The toolbar's menus set theirs as the choice menu does instead: rows that touch, washed
    // within their own 8px corners, 36px tall under a mouse (styles.ts, THE CARD'S MENUS).
    expect([
      value(card, '.layout-menu-row', 'min-height'),
      value(card, '.layout-menu-list', 'gap'),
    ]).toEqual([['36px'], []]);
    expect(value(todo, '.todo-rail-row', 'min-block-size')).toEqual(height);
    expect(value(todo, '.todo-rail .todo-rail-row + .todo-rail-row', 'margin-block-start')).toEqual(
      gap,
    );
    // The rail in the sidebar's column draws them at its density's height (backlog item 605), the
    // same gap apart.
    expect(value(todo, '.todo-rail .todo-rail-row', 'min-block-size')).toEqual(['36px']);
    // The title menu holds the same rows in a column that far apart already.
    expect(value(todo, '.todo-menu .todo-menu-choices', 'gap')).toEqual(gap);
  });
});
