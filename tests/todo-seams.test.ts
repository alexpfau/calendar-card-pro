/**
 * The eager to-do seams (spec §6.2, §6.3, §8.1–8.3, §9.1–9.2, §8.6), each behind an empty
 * `TODO_SURFACES` until a landing widens it, which these tests do: the switcher's entries, the
 * fold planner's pinning and its guard, the dock's fit and starting state, `◧`, the split
 * switcher, the capsule, the body switch and what the device keeps of it, and the overlay's
 * share. A card without lists is the zero-impact suite's; here a card with lists draws nothing new
 * while no surface is on.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Config from '../src/config/config';
import * as Constants from '../src/config/constants';
import * as TodoConfig from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import { TODO_CHOICE_STORAGE_KEY } from '../src/utils/todo-choice';
import * as Fold from '../src/utils/toolbar-fold';

const ANNA = 'calendar.anna';
const CHORES = 'todo.chores';
const LAYOUTS = ['list', 'column', 'grid', 'month'] as const;

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
  requestedView: Types.EffectiveView;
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
    callApi: () => Promise.resolve([]),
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
  TodoConfig.TODO_SURFACES.clear();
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
  const text = localStorage.getItem(TODO_CHOICE_STORAGE_KEY);
  if (text === null) return [];
  const value = JSON.parse(text) as Record<string, unknown>;
  return Object.values(
    Object.values(value).find((member) => typeof member === 'object') as object,
  ) as Record<string, unknown>[];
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

  it('equal switcherOffers on every card without lists, whatever surfaces are on', () => {
    TodoConfig.TODO_SURFACES.add('view');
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
    [undefined, 'list', ['list', 'column', 'grid', 'month', 'todos']],
    [['list', 'todos'], 'list', ['list', 'todos']],
    [['list', 'grid', 'month'], 'list', ['list', 'grid', 'month']],
    [['list', 'grid', 'month'], 'todos', ['list', 'grid', 'month', 'todos']],
    [['month', 'todos'], 'month', ['month', 'todos']],
  ])('offer To-dos per §8.1 for view_switcher_layouts %j and view %s', (layouts, view, entries) => {
    TodoConfig.TODO_SURFACES.add('view');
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

  it('offer no To-dos while the view is not on', () => {
    const raw = { entities: [ANNA], todo_lists: [CHORES], view: 'list', toolbar: { show: true } };
    const merged = raw as unknown as Types.Config;
    expect(Config.switcherEntries(merged, TodoConfig.resolveTodoSetup(raw, merged))).toEqual(
      Config.switcherOffers(merged),
    );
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
  const words = (layouts: Types.EffectiveView[], start: number, end = 2) =>
    Fold.switcherLabelWidth(layouts, true) + Fold.groupWidth(start) + Fold.groupWidth(end);

  it('pins ◧ and the control after it, and only while ◧ leads', () => {
    expect(Fold.pinnedCount(row(['todos', 'filter', 'add'], 5))).toBe(2);
    expect(Fold.pinnedCount(row(['todos'], 5))).toBe(1);
    expect(Fold.pinnedCount(row(['filter', 'add', 'button'], 5))).toBe(1);
    expect(Fold.pinnedCount(row([], 5))).toBe(0);
  });

  it('gives the widths of §9.2, pictograms and words', () => {
    const all = row(['todos', 'filter', 'add'], 5);
    expect(Fold.cardWidthFor(all, 3)).toBe(430);
    expect(words([...LAYOUTS], 3)).toBe(594);
    expect(words([...LAYOUTS], 3, 3)).toBe(638);
    expect(Fold.cardWidthFor(row(['todos', 'add'], 5), 2)).toBe(386);
    expect(Fold.cardWidthFor(row(['filter', 'add'], 5), 2)).toBe(386);
    expect(Fold.cardWidthFor(row(['filter', 'add'], 2), 2)).toBe(284);
    expect(words(['list'], 2)).toBe(343);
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
        let plan = Fold.planRow(actionRow, 200);
        const seen = [JSON.stringify(plan)];
        for (let request = Fold.nextPlan(actionRow, plan); request;) {
          plan = Fold.planRow(actionRow, 200, request);
          const key = JSON.stringify(plan);
          expect(seen).not.toContain(key);
          seen.push(key);
          expect(seen.length).toBeLessThanOrEqual(start.length + 2);
          request = Fold.nextPlan(actionRow, plan);
        }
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

  it('docks from 720 px where the layout keeps its form, with 4 px of hysteresis', () => {
    const keepsFrom = (px: number) => (calendar: number) => calendar >= px;
    expect(TodoConfig.dockFits(719, () => true, false)).toBe(false);
    const line = TodoConfig.calendarWidth(1000);
    expect(TodoConfig.dockFits(1000, keepsFrom(line), false)).toBe(false);
    expect(TodoConfig.dockFits(1000, keepsFrom(line - 4), false)).toBe(true);
    expect(TodoConfig.dockFits(1000, keepsFrom(line), true)).toBe(true);
    expect(TodoConfig.dockFits(1000, keepsFrom(line + 1), true)).toBe(false);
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

describe('a card with lists', () => {
  it('draws nothing new while no surface is on', async () => {
    const card = await mount({ ...LIST_CARD, view: 'month' });
    expect($$(card, '[data-view="todos"], .todos-button, .todo-dock, .todo-capsule')).toEqual([]);
    expect($$(card, '.view-switcher-segment')).toHaveLength(4);
    expect(localStorage.getItem(TODO_CHOICE_STORAGE_KEY)).toBeNull();
  });

  it('offers To-dos last, apart from the layouts, and switches the body and back', async () => {
    TodoConfig.TODO_SURFACES.add('view');
    const card = await mount({ ...LIST_CARD, view: 'month' });
    const segments = $$(card, '.view-switcher-segment');
    expect(segments.map((segment) => segment.dataset.view)).toEqual([...LAYOUTS, 'todos']);
    const todos = segments[4];
    expect(todos.classList.contains('todos-entry')).toBe(true);
    expect(todos.textContent?.trim()).toBe('To-dos');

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
    TodoConfig.TODO_SURFACES.add('view');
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
    TodoConfig.TODO_SURFACES.add('view');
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
    expect($$(card, '.layout-menu-row').map((row) => row.dataset.view)).toEqual([...LAYOUTS]);
  });

  it('offers the capsule where no switcher is drawn, and it switches the body both ways', async () => {
    TodoConfig.TODO_SURFACES.add('view');
    const card = await mount({ todo_lists: [CHORES] });
    const capsule = () => $(card, '.todo-title-row > .todo-capsule')!;
    expect(capsule().getAttribute('aria-label')).toBe('To-dos');
    expect(capsule().hasAttribute('aria-pressed')).toBe(false);
    capsule().click();
    await settle([card]);
    expect($(card, '.todo-view')).not.toBeNull();
    expect(capsule().textContent?.trim()).toBe('Calendar');
    capsule().click();
    await settle([card]);
    expect($(card, '.todo-view')).toBeNull();
  });

  it('puts the capsule in the switcher’s slot where the toolbar draws no switcher', async () => {
    TodoConfig.TODO_SURFACES.add('view');
    const card = await mount({
      todo_lists: [CHORES],
      toolbar: { show: true, view_switcher: false },
    });
    expect($(card, '.toolbar-actions > .todo-capsule')).not.toBeNull();
    expect($(card, '.todo-title-row')).toBeNull();
    const withSwitcher = await mount({ todo_lists: [CHORES], toolbar: { show: true } });
    expect($(withSwitcher, '.todo-capsule')).toBeNull();
  });
});

describe('◧ and the sidebar', () => {
  it('is drawn first, docked, and open on a wide Month', async () => {
    TodoConfig.TODO_SURFACES.add('sidebar');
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
    TodoConfig.TODO_SURFACES.add('sidebar');
    const card = await mount({ ...LIST_CARD, view: 'month' }, 1200);
    $(card, '.todos-button')!.click();
    await settle([card]);
    expect($(card, '.todo-sidebar')).toBeNull();
    expect(stored()).toEqual([{ sidebarOpen: false, at: expect.any(Number) }]);
    card.remove();
    const again = await mount({ ...LIST_CARD, view: 'month' }, 1200);
    expect($(again, '.todos-button')!.getAttribute('aria-expanded')).toBe('false');
  });

  it('starts closed on a Month under 1,000 px, and is neither drawn nor stored below 720', async () => {
    TodoConfig.TODO_SURFACES.add('sidebar');
    const month = await mount({ ...LIST_CARD, view: 'month' }, 900);
    expect($(month, '.todos-button')!.getAttribute('aria-expanded')).toBe('false');
    expect($(month, '.todo-sidebar')).toBeNull();
    const narrow = await mount({ ...LIST_CARD, view: 'list' }, 700);
    expect($$(narrow, '.todos-button, .todo-dock')).toEqual([]);
    expect(localStorage.getItem(TODO_CHOICE_STORAGE_KEY)).toBeNull();
  });

  it('starts as the policy says without a toolbar, and stores nothing', async () => {
    TodoConfig.TODO_SURFACES.add('sidebar');
    const card = await mount({ todo_lists: [CHORES], view: 'list' }, 1200);
    expect($(card, '.todo-sidebar')).not.toBeNull();
    expect($(card, '.todos-button')).toBeNull();
    const closed = await mount({ todo_lists: [CHORES], todos: { sidebar: 'closed' } }, 1200);
    expect($(closed, '.todo-sidebar')).toBeNull();
  });
});

describe('the overlay', () => {
  it('takes the opener’s setup and body, and remembers nothing', async () => {
    TodoConfig.TODO_SURFACES.add('view');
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

  it('gets no to-do state from a card without lists', async () => {
    const card = await mount({ toolbar: { show: true } });
    let detail: { dialogParams?: Record<string, unknown> } | undefined;
    card.addEventListener('show-dialog', (ev) => (detail = (ev as CustomEvent).detail));
    (card as unknown as { _openOverlay(): void })._openOverlay();
    expect(detail?.dialogParams).not.toHaveProperty('todos');
  });
});
