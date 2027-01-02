/**
 * The harness of `todo-dock-month.test.ts` and the press sweep it splits across
 * `todo-dock-month-press-<n>.test.ts`: a Month card with a to-do list beside a month without lists,
 * given widths a ResizeObserver the test drives delivers. Each file using it mocks
 * `utils/todos-loader` itself, as `vi.mock` applies to the file that calls it.
 */

import { setImmediate as nodeImmediate } from 'node:timers';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../../src/calendar-card-pro';
import { shardIndices, shardOf } from './file-shards';
import { fakeTodoHass } from './todo-fakes';
import { settle } from './zero-impact';
import * as Constants from '../../src/config/constants';
import * as TodoConfig from '../../src/config/todo-config';
import type * as Types from '../../src/config/types';
import * as Loader from '../../src/utils/todos-loader';

export type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  setLayoutPreviewSwitching(enabled: boolean): void;
  hass?: Types.Hass;
  preview: boolean;
  editMode: boolean;
  effectiveView: string;
  updateComplete: Promise<unknown>;
};

export const ANNA = 'calendar.anna';
export const CHORES = 'todo.chores';
export const MONTH = { view: 'month', toolbar: { show: true } };
export const WEEKS = { ...MONTH, show_week_numbers: 'iso' };
/**
 * What the sweeps draw at each of hundreds of widths: one day under the small month. A list that runs on
 * there draws three months of days, which has no say in the form and made a sweep take three times as
 * long. `month-run-weeks.test.ts` opens the lists on that one.
 */
export const ONE_DAY = { month: { scroll: 'off' } };
export const SWITCHER = { show: true, view_switcher_layouts: ['list', 'month'] };

/**
 * A ResizeObserver the test drives, which forgets what it stops watching. The zero-impact
 * recorder's keeps every element ever observed, which over a sweep's thousands of renders held
 * every tree they let go of.
 */
export class DrivenResizeObserver {
  static readonly live = new Set<DrivenResizeObserver>();
  readonly observed = new Set<Element>();
  constructor(readonly callback: (entries: unknown[], observer: unknown) => void) {
    DrivenResizeObserver.live.add(this);
  }
  observe(target: Element): void {
    this.observed.add(target);
  }
  unobserve(target: Element): void {
    this.observed.delete(target);
  }
  disconnect(): void {
    this.observed.clear();
    DrivenResizeObserver.live.delete(this);
  }
}

/** Tells every observer watching an element that it is this wide, as a browser would. */
export function deliverWidth(element: Element, width: number, height = 600): void {
  const box = [{ inlineSize: width, blockSize: height }];
  for (const observer of [...DrivenResizeObserver.live]) {
    if (!observer.observed.has(element)) continue;
    const contentRect = { width, height, top: 0, left: 0, right: width, bottom: height };
    observer.callback(
      [{ target: element, contentRect, borderBoxSize: box, contentBoxSize: box }],
      observer,
    );
  }
}

const activeElement = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, 'activeElement')!;

/**
 * Empties happy-dom's record of what the document's cached queries depend on, as it does itself
 * when the document changes. Every query on a connected node registers there for the `:target`
 * selector, and nothing clears it short of a change to the document itself, so it kept every
 * query result of the file: about 3.5 MB a mounted card, and 2.8 GB of the forks' 3 GB heap by
 * `todo-dock-month.test.ts`'s end, which a larger card stylesheet took past the limit. Cleared after
 * each test, that file peaks near 1.4 GB.
 */
export function clearDocumentCache(): void {
  const clear = Object.getOwnPropertySymbols(Node.prototype).find(
    (symbol) => symbol.description === 'clearCache',
  );
  if (clear) (document as unknown as Record<symbol, () => void>)[clear]();
}

/**
 * Registers the harness every file here runs under: fake timers at a fixed time, the driven
 * ResizeObserver, a `ShadowRoot.activeElement` that answers as a browser does, and a clean page.
 */
export function useDockMonthHarness(): void {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
    vi.stubGlobal('ResizeObserver', DrivenResizeObserver);
    // happy-dom's throws while focus is in another shadow tree, where a browser answers null.
    Object.defineProperty(ShadowRoot.prototype, 'activeElement', {
      ...activeElement,
      get(this: ShadowRoot) {
        try {
          return activeElement.get!.call(this);
        } catch {
          return null;
        }
      },
    });
    localStorage.clear();
  });

  afterEach(() => {
    document.body.replaceChildren();
    clearDocumentCache();
    DrivenResizeObserver.live.clear();
    Object.defineProperty(ShadowRoot.prototype, 'activeElement', activeElement);
    vi.unstubAllGlobals();
    // The card keeps its formatters, and one made under fake timers keeps their clock, with every
    // timer left on it and the test's card with them.
    vi.clearAllTimers();
    vi.useRealTimers();
  });
}

/** Home Assistant with one calendar and one list. */
export function home(): Types.Hass {
  const fake = fakeTodoHass({
    lists: { [CHORES]: { state: '0', attributes: { supported_features: 127 } } },
  });
  return {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: { entity_id: ANNA, state: 'off', attributes: { friendly_name: 'Anna' } },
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
export async function mount(
  config: Record<string, unknown>,
  hass: Types.Hass,
  preview = false,
): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  if (preview) card.preview = card.editMode = true;
  card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...config });
  card.hass = hass;
  document.body.appendChild(card);
  await settle([card]);
  if (preview) card.setLayoutPreviewSwitching(true);
  return card;
}

/** Gives cards a width, and waits for it to settle and `todos.js` to land. */
export async function widen(cards: Card[], width: number): Promise<void> {
  for (const card of cards) deliverWidth(card, width);
  await vi.advanceTimersByTimeAsync(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle(cards);
}

/**
 * Gives a month without lists a width. Its form is decided as the width arrives, so it needs no
 * settling, only a render.
 */
export async function shape(mirror: Card, width: number): Promise<void> {
  deliverWidth(mirror, width);
  await settle([mirror]);
}

export const $ = (card: Card, selector: string) =>
  card.shadowRoot!.querySelector<HTMLElement>(selector);

/** What a card draws: its layout, its month's form, `◧` and whether it is pressed, the sidebar. */
export function drawn(card: Card) {
  const button = $(card, '.todos-button');
  return {
    view: card.effectiveView,
    form: $(card, '.month-container.month-narrow')
      ? 'narrow'
      : $(card, '.month-container') && 'wide',
    button: button ? button.getAttribute('aria-expanded') : null,
    sidebar: !!$(card, '.todo-sidebar'),
  };
}

/** The form a month without lists draws at the width it was last given. */
export const formOf = (card: Card) => drawn(card).form;

/** Presses `◧`. */
export async function toggle(card: Card): Promise<void> {
  $(card, '.todos-button')!.click();
  await settle([card]);
}

/**
 * Ends the job, so happy-dom lets go of the nodes earlier renders left: it keeps every `WeakRef`
 * target reached in a job until the job ends, and a sweep of awaits that are all microtasks is
 * one job, which ran a sweep out of memory.
 */
export const macrotask = () => new Promise<void>((resolve) => nodeImmediate(resolve));

/** Widths from `from` to `to` and back, a pixel at a time. */
export function sweep(from: number, to: number): number[] {
  const up: number[] = [];
  for (let width = from; width <= to; width += 1) up.push(width);
  return [...up, ...[...up].reverse().slice(1)];
}

/** A width as the tests' titles write it: `1,000`. */
const px = (width: number) => width.toLocaleString('en-US');

/** The press sweep's files: `todo-dock-month-press-<n>.test.ts`. */
export const PRESS_PREFIX = 'todo-dock-month-press';

/** How many files the press sweep takes. */
export const PRESS_SHARDS = 4;

/** Every width the press sweep presses ◧ at, growing: 720 to 1,000 px. */
export const PRESS_WIDTHS: readonly number[] = Array.from(
  { length: 281 },
  (_, index) => 720 + index,
);

/**
 * The widths a shard of the press sweep takes: every fourth, from its own, so that each shard
 * still grows the card across the whole range, through both of Month's forms.
 *
 * @param shard - The shard, from 1
 * @returns Its widths, growing
 */
export function pressShardWidths(shard: number): number[] {
  return shardIndices(PRESS_WIDTHS.length, shard, PRESS_SHARDS).map((at) => PRESS_WIDTHS[at]);
}

/**
 * The press sweep at the widths this file's name gives: at each, the card is given the width, ◧ is
 * pressed twice, and after every step the card's month is drawn in the form a month without lists
 * draws, given the width the card's month has, in the same order. Called once by each
 * `todo-dock-month-press-<n>.test.ts`; `todo-dock-month.test.ts` checks that each has its file and
 * that together they take every width once.
 *
 * @param url - The calling file's `import.meta.url`
 */
export function pressShard(url: string): void {
  const shard = shardOf(url, PRESS_PREFIX, PRESS_SHARDS);
  const widths = pressShardWidths(shard);

  useDockMonthHarness();

  describe('Month beside the sidebar (backlog item 607)', () => {
    it.each([
      ['auto', 'false'],
      ['open', 'true'],
    ])(
      `narrows and widens as ◧ opens and closes it at ${widths.length} widths from ${px(widths[0])} to ${px(widths[widths.length - 1])} px, one in ${PRESS_SHARDS}, under %s`,
      async (policy, starts) => {
        const hass = home();
        const card = await mount(
          { ...MONTH, ...ONE_DAY, todo_lists: [CHORES], todos: { sidebar: policy } },
          hass,
        );
        // A month without lists, given each width the card's month has, in the same order: across
        // the card while the sidebar is closed, the calendar column's while it is open.
        const mirror = await mount({ ...MONTH, ...ONE_DAY }, hass);
        const step = async (width: number, open: boolean, at: string) => {
          await shape(mirror, open ? TodoConfig.calendarWidth(width) : width);
          const now = drawn(card);
          expect(now, at).toEqual({
            view: 'month',
            form: formOf(mirror),
            button: String(open),
            sidebar: open,
          });
          return now.form;
        };
        const opensAt = starts === 'true';
        const narrowed: number[] = [];
        let pressed = 0;
        // Each width once, growing: the sweep in `todo-dock-month.test.ts` shrinks and grows the
        // card with the sidebar open.
        for (const width of widths) {
          // Automatic opens the sidebar from 1,000 px on a Month card; two presses leave it as found.
          if (width === 1000 && policy === 'auto') continue;
          pressed += 1;
          await macrotask();
          await widen([card], width);
          const first = await step(width, opensAt, `at ${width} px`);
          await toggle(card);
          const second = await step(width, !opensAt, `at ${width} px, pressed once`);
          await toggle(card);
          await step(width, opensAt, `at ${width} px, pressed twice`);
          // Across the card, a month this wide is always wide.
          expect(opensAt ? second : first, `${width}`).toBe('wide');
          if ((opensAt ? first : second) === 'narrow') narrowed.push(width);
        }
        // Proves the presses narrowed Month somewhere in this shard, and not everywhere.
        expect(narrowed.length).toBeGreaterThan(0);
        expect(narrowed.length).toBeLessThan(pressed);
      },
      120_000,
    );
  });
}
