/**
 * One hover for every to-do checkbox (backlog item 731): every ring a press checks off draws the
 * card's wash in a disc behind it under a real pointer, in every place the card draws one, and a
 * hovered ring never draws a check.
 *
 * The walk renders each place with the real `todos.js` behind the card's own loader, collects
 * every to-do ring it finds there, and reconciles each against the stylesheet's own hover rules:
 * a ring a press checks off must match one of them once its target is hovered, and a ring that
 * cannot be checked off must match none. The rules are read from the stylesheet rather than
 * restated, and the places from what the card draws, so a new place that draws its ring another
 * way, or a hover rule that drops a target, fails here. happy-dom matches no `:hover`, so the
 * hovered state is written as an attribute the rules are rewritten to read.
 *
 * Wednesday, June 17, 2026, 10:00 UTC; Mondays first. Every name is invented.
 */

import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import { declarations } from './helpers/css-declarations';
import { layOutGrid, setDateWidth, setPlaneHeight } from './helpers/grid-geometry';
import { pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { shellStyles } from '../src/rendering/popover-shell';
import { cardStyles, generateCustomPropertiesObject } from '../src/rendering/styles';
import { todoSeamStyles } from '../src/rendering/todo-styles';
import { deepActive } from '../src/todos/checkoff';
import type { RowModel } from '../src/todos/model';
import { ringMarks } from '../src/todos/ring';
import { todoStyles } from '../src/todos/styles';
import * as EntityColors from '../src/utils/entity-colors';
import * as EventUtils from '../src/utils/events';
import * as Loader from '../src/utils/todos-loader';
import '../src/calendar-card-pro';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

const NOW = new Date('2026-06-17T10:00:00Z');
const ANNA = 'calendar.anna';
const CHORES = 'todo.chores';
const SCHOOL = 'todo.school';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  readonly updateComplete: Promise<boolean>;
};

/** Chores: date-only, timed, overdue and completed to-dos; School: a list nobody may change. */
const LISTS: Record<string, unknown[]> = {
  [CHORES]: [
    pushed('c1', 'Call the dentist', { due: '2026-06-17' }),
    pushed('c2', 'Feed the cat', { due: '2026-06-17T14:30:00Z' }),
    pushed('c3', 'Pick up the parcel', { due: '2026-06-18' }),
    pushed('c4', 'Return the library books', { due: '2026-06-15' }),
    pushed('c5', 'Water the plants', { due: '2026-06-17', status: 'completed' }),
  ],
  [SCHOOL]: [
    pushed('s1', 'Field trip form', { due: '2026-06-17' }),
    pushed('s2', 'Library card', { due: '2026-06-18', status: 'completed' }),
  ],
};

function fakeHass(): Types.Hass {
  const state = (id: string, name: string, features: number) => ({
    entity_id: id,
    state: '1',
    attributes: { friendly_name: name, supported_features: features },
    last_changed: '2026-06-17T08:00:00Z',
    last_updated: '2026-06-17T08:00:00Z',
  });
  return {
    states: {
      [ANNA]: state(ANNA, 'Anna', 127),
      [CHORES]: state(CHORES, 'Chores', 127),
      [SCHOOL]: state(SCHOOL, 'School', 0),
    },
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    language: 'en',
    config: { country: 'DE', time_zone: 'UTC', version: '2026.6.0' },
    themes: { darkMode: false },
    user: { id: 'u-anna', is_admin: true },
    entities: {},
    devices: {},
    areas: {},
    connection: {
      subscribeMessage: (
        callback: (message: unknown) => void,
        message: Record<string, unknown>,
      ) => {
        if (message.type !== 'todo/item/subscribe') {
          return Promise.reject({ code: 'unknown_command' });
        }
        const items = LISTS[message.entity_id as string] ?? [];
        setTimeout(() => callback({ items: structuredClone(items) }), 0);
        return Promise.resolve(() => {});
      },
      subscribeEvents: () => Promise.resolve(() => {}),
      sendMessagePromise: () => new Promise(() => {}),
      addEventListener: () => {},
      removeEventListener: () => {},
    },
    callWS: () => new Promise(() => {}),
    callService: () => Promise.resolve({}),
    callApi: () => Promise.resolve([]),
    localize: () => '',
    formatEntityState: (_state: unknown, value?: string) => String(value ?? ''),
  } as unknown as Types.Hass;
}

/** Opens the dialogs Home Assistant's dialog manager would. */
function dialogManager(): () => void {
  const listener = (event: Event) => {
    const detail = (event as CustomEvent<{ dialogTag: string; dialogParams: unknown }>).detail;
    if (!customElements.get(detail.dialogTag)) return;
    const dialog = document.createElement(detail.dialogTag) as HTMLElement & {
      hass?: unknown;
      showDialog(params: unknown): void;
    };
    dialog.hass = (event.target as Card).hass;
    dialog.showDialog(detail.dialogParams);
    document.body.appendChild(dialog);
  };
  document.addEventListener('show-dialog', listener);
  return () => document.removeEventListener('show-dialog', listener);
}

async function play(card: Card, ms = 1000): Promise<void> {
  const elements = () => [
    card,
    ...document.body.querySelectorAll<HTMLElement & { updateComplete?: Promise<unknown> }>('*'),
  ];
  await settle(elements());
  for (let step = 0; step < ms; step += 50) {
    vi.advanceTimersByTime(50);
    await settle(elements(), 1);
  }
  await settle(elements());
}

async function mount(config: Record<string, unknown>, width: number): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro',
    entities: [ANNA],
    todo_lists: [CHORES, SCHOOL],
    days_to_show: 3,
    ...config,
    todos: { sidebar: 'closed', sidebar_min_rows: 3, ...(config.todos as object | undefined) },
  });
  card.hass = fakeHass();
  document.body.appendChild(card);
  await play(card, 0);
  deliverWidth(card, width);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await play(card);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await play(card);
  return card;
}

/** Every root the card draws into: its own and each dialog's. */
function roots(card: Card): ParentNode[] {
  const all: ParentNode[] = [card.shadowRoot!];
  for (const element of document.body.querySelectorAll('*')) {
    if (element !== card && element.shadowRoot) all.push(element.shadowRoot);
  }
  return all;
}

const RINGS = 'input[type="checkbox"], .todo-ring, .todo-line-ring';

/** Every to-do ring the card draws, a measuring probe's aside. */
function ringsOf(card: Card): HTMLElement[] {
  return roots(card)
    .flatMap((root) => [...root.querySelectorAll<HTMLElement>(RINGS)])
    .filter((ring) => !ring.closest('[data-measure], .todo-board-probe'))
    .filter((ring) => ring.matches('.todo-ring, .todo-line-ring') || !!ring.closest('[data-key]'));
}

/** Whether a press on a ring checks its to-do off: a live checkbox, or a dense line's ring. */
const checkable = (ring: HTMLElement) =>
  ring.matches('input[type="checkbox"]')
    ? ring.getAttribute('aria-disabled') !== 'true'
    : ring.matches('.todo-line-ring') && !!ring.parentElement?.matches('.todo-checkable');

/**
 * The stylesheet's hover rules for a ring's disc, written to read a `data-hovered` attribute for
 * `:hover`: each as a selector a ring itself matches.
 */
function hoverRules(): string[] {
  return declarations(todoStyles(css).cssText)
    .filter((d) => d.property === 'background' && d.at.some((at) => at.includes('(hover: hover)')))
    .filter((d) => !d.at.some((at) => at.startsWith('@supports not')))
    .flatMap((d) => d.selectors)
    .filter((selector) => /::after$/.test(selector) && /:hover|\[data-ring-hover\]/.test(selector))
    .filter((selector) => /\.todo-(line-)?ring\b[^>]*::after$/.test(selector))
    .map((selector) => selector.replace(/:hover\b/g, '[data-hovered]').replace(/::after$/, ''));
}

/** Whether a ring draws its disc once its target is under a mouse, as ring.ts and :hover mark it. */
function answers(ring: HTMLElement, rules: readonly string[]): boolean {
  const target = ring.parentElement!;
  target.setAttribute('data-hovered', '');
  target.setAttribute('data-ring-hover', '');
  try {
    return rules.some((rule) => ring.matches(rule));
  } finally {
    target.removeAttribute('data-hovered');
    target.removeAttribute('data-ring-hover');
  }
}

/**
 * Where a disc's wash is defined: the card, the Day Panel's rows, and a popover, whose own wash the
 * disc falls back to. Reconciled against the stylesheets that define them below.
 */
const WASHED = 'ha-card, .day-panel-rows, .light, .dark';

/** What a place's rings say: each ring's place in its markup, and whether it answers as it should. */
function audit(card: Card): { checkable: number; wrong: string[] } {
  const rules = hoverRules();
  const rings = ringsOf(card);
  const wrong = rings
    .filter(
      (ring) =>
        answers(ring, rules) !== checkable(ring) || (checkable(ring) && !ring.closest(WASHED)),
    )
    .map(
      (ring) =>
        `${ring.parentElement!.tagName.toLowerCase()}.${ring.parentElement!.className} > ${ring.tagName.toLowerCase()}.${ring.className}: ${checkable(ring) ? 'no disc' : 'a disc it should not have'}`,
    );
  return { checkable: rings.filter(checkable).length, wrong };
}

const press = async (card: Card, selector: string) => {
  const found = roots(card)
    .map((root) => root.querySelector<HTMLElement>(selector))
    .find(Boolean);
  if (!found) throw new Error(`nothing for ${selector}`);
  found.click();
  await play(card);
};

let recorder: Recorder;
let unlayOut: () => void = () => {};
let stopDialogs: () => void = () => {};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  EventUtils.clearPageStore();
  recorder = new Recorder();
  recorder.install();
  stopDialogs = dialogManager();
  EntityColors.resetEntityColors();
  setDateWidth(60);
  setPlaneHeight(900);
  document.body.replaceChildren();
});

afterEach(() => {
  unlayOut();
  unlayOut = () => {};
  stopDialogs();
  document.body.replaceChildren();
  recorder.uninstall();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

/** Each place a to-do ring is drawn, how to reach it, and how many rings it checks off at least. */
const PLACES: [string, () => Promise<Card>, number][] = [
  ['List', () => mount({ view: 'list' }, 700), 3],
  ['Columns', () => mount({ view: 'column' }, 1200), 3],
  [
    'Grid’s pills and markers',
    async () => {
      unlayOut = layOutGrid();
      return mount({ view: 'grid', days_to_show: 7 }, 1200);
    },
    3,
  ],
  ['a wide month’s lines', () => mount({ view: 'month' }, 1400), 3],
  ['a narrow month’s Day List', () => mount({ view: 'month' }, 400), 2],
  [
    'the Day Panel',
    async () => {
      const card = await mount({ view: 'list' }, 700);
      const opener = card as unknown as { _openDayPanel(day: Date, anchor: HTMLElement): void };
      opener._openDayPanel(new Date(2026, 5, 17), card.shadowRoot!.querySelector('ha-card')!);
      await play(card);
      return card;
    },
    4,
  ],
  [
    'the overdue entry’s peek',
    async () => {
      const card = await mount({ view: 'list' }, 700);
      await press(card, '.todo-entry');
      return card;
    },
    4,
  ],
  ['the sidebar’s lists', () => mount({ view: 'grid', todos: { sidebar: 'open' } }, 1200), 4],
  [
    'the sidebar’s Today, compact',
    () =>
      mount(
        {
          view: 'grid',
          todos: { sidebar: 'open', sidebar_mode: 'today', sidebar_density: 'compact' },
        },
        1200,
      ),
    3,
  ],
  ['the To-dos view’s Today', () => mount({ view: 'todos' }, 1200), 3],
  ...(['scheduled', 'completed', 'all', `list:${CHORES}`] as const).map(
    (at): [string, () => Promise<Card>, number] => [
      `the To-dos view’s ${at}`,
      async () => {
        const card = await mount({ view: 'todos' }, 1200);
        await press(card, `.todo-tile[data-at="${at}"], .todo-rail-row[data-at="${at}"]`);
        return card;
      },
      at === 'completed' ? 1 : 3,
    ],
  ),
  [
    'a to-do’s details',
    async () => {
      const card = await mount({ view: 'list' }, 700);
      await press(card, '.todo-row:not(.todo-read-only):not(.todo-completed) > .todo-body');
      return card;
    },
    4,
  ],
];

describe('one hover for every to-do checkbox (backlog items 731 and 732)', () => {
  it('reads two targets from the stylesheet: a check cell, a details’ ring among them, and a dense line', () => {
    expect(hoverRules()).toEqual([
      "label.todo-check[data-hovered] > input.todo-ring:not([aria-disabled='true'])",
      '.todo-checkable[data-ring-hover] > .todo-line-ring',
    ]);
  });

  it('draws the disc as a box of its own behind the ring, in a color every root defines', () => {
    const todo = declarations(todoStyles(css).cssText).filter((d) => d.at.length === 0);
    const of = (selector: string) =>
      todo.filter((d) => d.selectors.includes(selector)).map((d) => `${d.property}: ${d.value}`);
    for (const ring of ['input.todo-ring', '.todo-line-ring']) {
      expect(of(ring)).toContain('isolation: isolate');
      expect(of(`${ring}::after`)).toEqual(
        expect.arrayContaining([
          "content: ''",
          'position: absolute',
          'z-index: -1',
          'border-radius: 50%',
          'pointer-events: none',
        ]),
      );
    }
    // The disc is its list's color, else the card's accent, else a popover's (backlog item 732).
    const discs = declarations(todoStyles(css).cssText).filter(
      (d) =>
        d.property === 'background' &&
        d.selectors.some((selector) => /ring::after$/.test(selector)) &&
        d.at.every((at) => !at.startsWith('@supports not')),
    );
    expect(discs.map((d) => d.value.replace(/\s+/g, ' ').trim())).toEqual([
      'transparent',
      ...['hover', 'pressed'].map(
        (state) =>
          'color-mix( in srgb, var(--calendar-card-todo-ring, var(--ha-ripple-hover-color, ' +
          `var(--accent))) var(--calendar-card-disc-${state}-share, ${state === 'hover' ? 18 : 32}%), ` +
          'transparent )',
      ),
    ]);
    // Each root WASHED names defines a color the disc falls back to: the card and the Day Panel's
    // rows the card's accent, written inline from the configuration, and a popover its own.
    expect(generateCustomPropertiesObject(buildConfig({}))['--ha-ripple-hover-color']).toBeTruthy();
    const defines = (selector: string) =>
      declarations(shellStyles.cssText).some(
        (d) => d.property === '--accent' && d.selectors.includes(selector),
      );
    expect(defines('.light') && defines('.dark')).toBe(true);
  });

  it('grows the disc in from 65% as it fades in, and only fades under reduced motion', () => {
    const todo = declarations(todoStyles(css).cssText);
    const of = (selector: string, at: (rules: readonly string[]) => boolean) =>
      todo
        .filter((d) => d.selectors.includes(selector) && at(d.at))
        .map((d) => `${d.property}: ${d.value.replace(/\s+/g, ' ').trim()}`);
    const plain = (rules: readonly string[]) => rules.length === 0;
    for (const ring of ['input.todo-ring::after', '.todo-line-ring::after']) {
      expect(of(ring, plain)).toEqual(
        expect.arrayContaining([
          'transform: scale(0.65)',
          'transition: background-color 120ms ease, transform 120ms ease',
        ]),
      );
      expect(
        of(ring, (rules) => rules.some((at) => at.includes('prefers-reduced-motion'))),
      ).toEqual(['transform: none']);
    }
    // Full size wherever it shows, hovered or pressed.
    const shown = todo.filter(
      (d) =>
        d.property === 'background' &&
        d.selectors.some(
          (s) => /ring::after$/.test(s) && /:hover|:active|\[data-ring-hover\]/.test(s),
        ) &&
        d.at.every((at) => !at.startsWith('@supports not')),
    );
    expect(shown.length).toBe(2);
    for (const rule of shown) {
      expect(
        todo.some(
          (d) =>
            d.property === 'transform' &&
            d.value === 'none' &&
            d.selectors.join() === rule.selectors.join(),
        ),
        rule.selectors.join(),
      ).toBe(true);
    }
  });

  it('never draws a check on a ring under a pointer', () => {
    const previews = declarations(todoStyles(css).cssText)
      .flatMap((d) => d.selectors)
      .filter((selector) => /:hover|:active|\[data-ring-hover\]/.test(selector))
      .filter((selector) => /\.todo-(line-)?ring[^>\s]*::before$/.test(selector));
    expect(previews).toEqual([]);
  });

  it.each(PLACES)(
    'answers in %s on every ring a press checks off, and on none other',
    async (_place, reach, least) => {
      const card = await reach();
      const { checkable: count, wrong } = audit(card);
      expect(wrong).toEqual([]);
      expect(count).toBeGreaterThanOrEqual(least);
    },
  );

  it('draws no disc on a read-only list’s ring, nor on one whose check-off is on its way', async () => {
    const card = await mount({ view: 'list' }, 700);
    const rules = hoverRules();
    const rings = ringsOf(card);
    const readOnly = rings.filter((ring) => ring.closest('.todo-read-only'));
    expect(readOnly.length).toBeGreaterThan(0);
    expect(readOnly.filter((ring) => answers(ring, rules))).toEqual([]);
    const live = rings.find((ring) => ring.matches('input.todo-ring'))!;
    expect(answers(live, rules)).toBe(true);
    live.setAttribute('aria-disabled', 'true');
    expect(answers(live, rules)).toBe(false);
  });
});

describe('a lock where a press checks nothing off (backlog item 789)', () => {
  /** Each ring that stands for one to-do, whether its list is School, and what its row is called. */
  const ringsByList = (card: Card) =>
    ringsOf(card).flatMap((ring) => {
      const row = ring.closest<HTMLElement>('[data-key]');
      if (!row) return [];
      const named = row.matches('[aria-label]') ? row : row.querySelector('.todo-body')!;
      return [
        {
          school: row.dataset.key!.includes(SCHOOL),
          done: row.matches('.todo-completed'),
          marks: ['locked', 'done'].filter((mark) => ring.classList.contains(mark)),
          name: named.getAttribute('aria-label')!,
        },
      ];
    });

  it.each(PLACES)(
    'stands for the read-only list’s to-dos in %s, and says so',
    async (at, reach) => {
      const found = ringsByList(await reach());
      const read = found.filter(({ school }) => school);
      // A list's own page holds that list alone.
      expect(read.length > 0).toBe(!at.endsWith(`list:${CHORES}`));
      for (const { done, marks, name } of read) {
        expect([marks, name]).toEqual([
          done ? ['locked', 'done'] : ['locked'],
          expect.stringMatching(/, Read only(,|$)/),
        ]);
      }
      for (const { marks, name } of found.filter(({ school }) => !school)) {
        expect([marks.includes('locked'), name]).toEqual([
          false,
          expect.not.stringContaining('Read only'),
        ]);
      }
    },
  );

  // Lines have no box of their own, a to-do's details no row, and a Day List nothing is measured in
  // has only the copy it measures.
  const boxless = /lines|markers|details|Day List/;
  const rows = PLACES.filter(([at]) => !boxless.test(at));
  it.each(rows)('hands a checkbox’s focus in %s to its details button', async (_at, reach) => {
    const card = await reach();
    const keyOf = (element: Element | null) => element?.closest<HTMLElement>('[data-key]');
    const boxes = ringsOf(card).filter(
      (ring) => ring.matches('input.todo-ring') && !ring.closest('[inert]'),
    );
    // Not the first, which a day's chain could land on by itself.
    const box = boxes[boxes.length - 1];
    const { key } = keyOf(box)!.dataset;
    box.focus();
    expect(deepActive()).toBe(box);
    const hass = card.hass as Types.Hass;
    const chores = hass.states[CHORES];
    const attributes = { ...chores.attributes, supported_features: 0 };
    const next = { ...hass, states: { ...hass.states, [CHORES]: { ...chores, attributes } } };
    for (const root of roots(card)) {
      if (root instanceof ShadowRoot && 'hass' in root.host) (root.host as Card).hass = next;
    }
    await play(card);
    expect(box.isConnected).toBe(false);
    expect([deepActive()?.className, keyOf(deepActive())?.dataset.key]).toEqual([
      expect.stringContaining('todo-body'),
      key,
    ]);
  });

  it('is no ring to look at, in a column too narrow for one beside its title too', () => {
    const drawn = declarations(todoStyles(css).cssText);
    const of = (selector: string, property: string) =>
      drawn.find((each) => each.property === property && each.selectors.includes(selector))?.value;
    for (const ring of ['.todo-ring.locked', '.todo-line-ring.locked']) {
      expect([of(ring, 'border'), of(`${ring}::before`, 'mask')]).toEqual([
        'none',
        expect.stringContaining('--todo-lock-shape'),
      ]);
      expect(of(`${ring}.done::before`, 'clip-path')).toContain('--todo-check-shape');
    }
    const narrow = '.todo-cell .todo-read-only .todo-body::before';
    expect([of(narrow, 'border'), of(narrow, 'mask')]).toEqual([
      'none',
      expect.stringContaining('--todo-lock-shape'),
    ]);
  });

  it('is not what a to-do being added shows, whose ring comes with it', () => {
    const row = { checkable: false, done: false } as RowModel;
    expect([ringMarks(row), ringMarks({ ...row, adding: true })]).toEqual([' locked', '']);
  });
});

describe('a disc and a wash in the to-do’s own color (backlog item 732)', () => {
  /** The list's color a ring's disc reads: the nearest inline one above it, if any. */
  const listColor = (ring: HTMLElement) =>
    ring
      .closest<HTMLElement>('[style*="--calendar-card-todo-ring"]')
      ?.style.getPropertyValue('--calendar-card-todo-ring')
      .trim();

  it.each(PLACES)('reads its list’s color in %s', async (_place, reach) => {
    const card = await reach();
    const rings = ringsOf(card).filter(checkable);
    expect(rings.length).toBeGreaterThan(0);
    expect(rings.filter((ring) => !listColor(ring)).map((ring) => ring.outerHTML)).toEqual([]);
  });

  /**
   * Every wash the card's stylesheets paint under a pointer or a press, as the selector of the box
   * it paints: its states and the layer it is painted on taken off.
   */
  const WASHES = [cardStyles.cssText, todoSeamStyles.cssText, todoStyles(css).cssText].flatMap(
    (sheet) =>
      declarations(sheet)
        .filter(
          (d) =>
            /^(background|background-color|background-image|box-shadow)$/.test(d.property) &&
            !/^(inset 0 0 0 100vmax )?(transparent|none)$/.test(
              d.value.replace(/\s+/g, ' ').trim(),
            ) &&
            !d.at.some((at) => at.includes('forced-colors') || at.startsWith('@supports not')),
        )
        .flatMap((d) => d.selectors.map((selector) => ({ selector, value: d.value })))
        .filter(({ selector }) => /:(hover|active)\b|\[data-ring-hover\]/.test(selector))
        .map(({ selector, value }) => ({
          selector: selector
            .replace(/:not\(\[data-ring-hover\]\)/g, '')
            .replace(/:(hover|active)\b/g, '')
            .replace(/\[data-ring-hover\]/g, '')
            .replace(/::(before|after)$/, '')
            .trim(),
          ground: /--calendar-card-(wash-ground|lane-wash)\b/.test(value),
        })),
  );
  const ITEMS = '.todo-row, .todo-line, .todo-grid-pill, .todo-grid-marker, .todo-rail-row';

  // A ring holds 3:1 at rest and 2:1 under its own wash (todo-colors.test.ts), and the card's
  // item wash in another color would take it under 3:1. So no box around a ring washes in another
  // color, but in the ground wash the oracle holds a ring on: each is its own to-do, which washes
  // in its list's color, or a popover's cell, whose gray the oracle holds it on too. A press on a
  // day or an hour washes a layer the rings are not inside, which happy-dom cannot place, so the
  // ground wash it lays there is held in hover-harmony.test.ts.
  it.each(PLACES)('draws no wash of another color around a ring in %s', async (_place, reach) => {
    const card = await reach();
    const rings = ringsOf(card).filter(checkable);
    expect(rings.length).toBeGreaterThan(0);
    const stray: string[] = [];
    let found = 0;
    for (const ring of rings) {
      const own = ring.closest(ITEMS);
      for (let box = ring.parentElement; box; box = box.parentElement) {
        const washes = WASHES.filter(({ selector }) => {
          try {
            return box!.matches(selector);
          } catch {
            return false;
          }
        });
        // A popover's cell washes in the popover's own sheet, in a gray the 3:1 oracle holds.
        if (box.matches('.cell')) found += 1;
        if (washes.length === 0) continue;
        found += 1;
        const mine = own !== null && (box === own || own.contains(box));
        const other = washes.filter((wash) => !wash.ground);
        if (!mine && other.length > 0 && !box.matches('.cell, .cell *')) {
          stray.push(
            `${box.tagName.toLowerCase()}.${box.className} ← ${other.map((w) => w.selector).join(' | ')}`,
          );
        }
      }
    }
    expect([...new Set(stray)]).toEqual([]);
    // The walk finds the washes there are: every ring's own, at least.
    expect(found).toBeGreaterThanOrEqual(rings.length);
  });

  /** The dark shares written inline on the card, the Day Panel's rows and its title, in order. */
  const shares = async (dark: boolean) => {
    const card = document.createElement('calendar-card-pro-dev') as Card;
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      todo_lists: [CHORES],
      days_to_show: 3,
      view: 'list',
      event_background_opacity: 20,
      todos: { sidebar: 'closed' },
    });
    card.hass = { ...fakeHass(), themes: { darkMode: dark } } as Types.Hass;
    document.body.appendChild(card);
    await play(card, 0);
    deliverWidth(card, 700);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await play(card);
    const opener = card as unknown as { _openDayPanel(day: Date, anchor: HTMLElement): void };
    opener._openDayPanel(new Date(2026, 5, 17), card.shadowRoot!.querySelector('ha-card')!);
    await play(card);
    const panel = (selector: string) =>
      roots(card)
        .map((root) => root.querySelector<HTMLElement>(selector))
        .find(Boolean)!;
    // The rows, and the title beside them, which washes as they do.
    const [rows, head] = [panel('.day-panel-rows'), panel('.day-panel-head')];
    expect(rows && head).toBeTruthy();
    return [card.shadowRoot!.querySelector<HTMLElement>('ha-card')!, rows, head].map((element) =>
      [
        '--calendar-card-wash-hover-share',
        '--calendar-card-wash-pressed-share',
        '--calendar-card-disc-hover-share',
        '--calendar-card-disc-pressed-share',
        '--calendar-card-event-hover-share',
        '--calendar-card-event-pressed-share',
      ].map((property) => element.style.getPropertyValue(property).trim()),
    );
  };

  it('raises every share where Home Assistant draws dark, on the card and the Day Panel', async () => {
    const dark = ['13%', '25%', '24%', '34%', '17%', '30%'];
    // The title holds no event, so it takes the washes' shares and not an event's.
    const head = (all: string[]) => [...all.slice(0, 4), '', ''];
    expect(await shares(true)).toEqual([dark, dark, head(dark)]);
    document.body.replaceChildren();
    const light = ['', '', '', '', '13%', '24%'];
    expect(await shares(false)).toEqual([light, light, head(light)]);
    // The title sets its washes from them, as the rows do: it sits beside the rows, not in them.
    const washed = declarations(cardStyles.cssText).filter(
      (d) => d.property === '--calendar-card-wash-hover' && d.at.length === 0,
    );
    expect(washed.some((d) => d.selectors.includes('.day-panel-head'))).toBe(true);
  });
});

/**
 * Every to-do control a keyboard reaches draws the card's focus ring rather than the browser's: a
 * Month line, a List date's entry, the overdue mark and a row's (i) once drew the browser's own.
 * Each control is reconciled against the focus rules of the root it is drawn in, read from that
 * root's own stylesheets, so a rule elsewhere cannot vouch for it. happy-dom matches no
 * `:focus-visible`, so the focused state is written as an attribute the rules are rewritten to read.
 */
describe('a focus ring of the card’s own on every to-do control', () => {
  const FOCUSABLE = 'button, a[href], input, select, textarea, [tabindex], [role="button"]';

  /** The root's keyboard focus rules that draw a ring, as selectors reading `data-focused`. */
  function focusRules(root: ParentNode): string[] {
    const sheets = (root as ShadowRoot).adoptedStyleSheets ?? [];
    const text = sheets.map((sheet) => [...sheet.cssRules].map((r) => r.cssText).join('\n'));
    return declarations(text.join('\n'))
      .filter((d) => /^(outline|outline-style|box-shadow)$/.test(d.property) && d.value !== 'none')
      .filter((d) => !d.at.some((at) => at.includes('forced-colors')))
      .flatMap((d) => d.selectors)
      .filter((selector) => selector.includes(':focus-visible'))
      .map((selector) =>
        selector.replace(/:focus-visible\b/g, '[data-focused]').replace(/::(before|after)$/, ''),
      );
  }

  /**
   * Whether a control, once focused, matches a ring: on itself, on an element holding it, or on a
   * part of its own, as the sidebar's resize edge rings its grip.
   */
  function ringed(control: HTMLElement, rules: readonly string[]): boolean {
    control.setAttribute('data-focused', '');
    try {
      const holders: Element[] = [];
      for (let e: Element | null = control; e && holders.length < 4; e = e.parentElement)
        holders.push(e);
      return rules.some((rule) => {
        try {
          return holders.some((holder) => holder.matches(rule)) || !!control.querySelector(rule);
        } catch {
          return false;
        }
      });
    } finally {
      control.removeAttribute('data-focused');
    }
  }

  /** Every control of a to-do's the card draws: one whose own class names a to-do's part. */
  function controlsOf(root: ParentNode): HTMLElement[] {
    return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)]
      .filter((e) => [...e.classList].some((c) => c.startsWith('todo-')))
      .filter((e) => !e.closest('[data-measure], .todo-board-probe') && !e.hasAttribute('disabled'))
      .filter((e) => !e.matches('dialog, input[type="text"], textarea, select'));
  }

  it.each(PLACES)('draws one on every to-do control in %s', async (_place, reach) => {
    const card = await reach();
    const wrong: string[] = [];
    let count = 0;
    for (const root of roots(card)) {
      const rules = focusRules(root);
      for (const control of controlsOf(root)) {
        count++;
        if (!ringed(control, rules))
          wrong.push(`${control.localName}.${[...control.classList].join('.')}`);
      }
    }
    expect([...new Set(wrong)]).toEqual([]);
    expect(count).toBeGreaterThan(0);
  });
});
