/**
 * Month beside the to-do sidebar (backlog item 607). From 720 px a Month card docks the sidebar as
 * every other layout does, in the form the calendar column gives it: narrow beside the sidebar
 * where its days would be too narrow there, wide again once `◧` closes it. Each case compares the
 * card with a card without lists given the width its month has, through the same widths in the
 * same order, so the form is the one the month's own width rule draws, hysteresis included.
 *
 * Every width is delivered once and nothing measures the card again, as on a card whose height
 * stays put: a browser measures a card again when its height changes, which hid a month left in
 * the form of a width it no longer has.
 */

import { setImmediate as nodeImmediate } from 'node:timers';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { fakeTodoHass } from './helpers/todo-fakes';
import { settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import * as TodoConfig from '../src/config/todo-config';
import type * as Types from '../src/config/types';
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
  effectiveView: string;
  updateComplete: Promise<unknown>;
};

const ANNA = 'calendar.anna';
const CHORES = 'todo.chores';
const MONTH = { view: 'month', toolbar: { show: true } };
const WEEKS = { ...MONTH, show_week_numbers: 'iso' };
const SWITCHER = { show: true, view_switcher_layouts: ['list', 'month'] };

/**
 * A ResizeObserver the test drives, which forgets what it stops watching. The zero-impact
 * recorder's keeps every element ever observed, which over a sweep's thousands of renders held
 * every tree they let go of.
 */
class DrivenResizeObserver {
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
function deliverWidth(element: Element, width: number, height = 600): void {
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
  DrivenResizeObserver.live.clear();
  Object.defineProperty(ShadowRoot.prototype, 'activeElement', activeElement);
  vi.unstubAllGlobals();
  vi.useRealTimers();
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

/** Gives cards a width, and waits for it to settle and `todos.js` to land. */
async function widen(cards: Card[], width: number): Promise<void> {
  for (const card of cards) deliverWidth(card, width);
  await vi.advanceTimersByTimeAsync(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle(cards);
}

/**
 * Gives a month without lists a width. Its form is decided as the width arrives, so it needs no
 * settling, only a render.
 */
async function shape(mirror: Card, width: number): Promise<void> {
  deliverWidth(mirror, width);
  await settle([mirror]);
}

const $ = (card: Card, selector: string) => card.shadowRoot!.querySelector<HTMLElement>(selector);

/** What a card draws: its layout, its month's form, `◧` and whether it is pressed, the sidebar. */
function drawn(card: Card) {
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
const formOf = (card: Card) => drawn(card).form;

/** Presses `◧`. */
async function toggle(card: Card): Promise<void> {
  $(card, '.todos-button')!.click();
  await settle([card]);
}

/**
 * Ends the job, so happy-dom lets go of the nodes earlier renders left: it keeps every `WeakRef`
 * target reached in a job until the job ends, and a sweep of awaits that are all microtasks is
 * one job, which ran a sweep out of memory.
 */
const macrotask = () => new Promise<void>((resolve) => nodeImmediate(resolve));

/** Widths from `from` to `to` and back, a pixel at a time. */
function sweep(from: number, to: number): number[] {
  const up: number[] = [];
  for (let width = from; width <= to; width += 1) up.push(width);
  return [...up, ...[...up].reverse().slice(1)];
}

describe('Month beside the sidebar (backlog item 607)', () => {
  it.each([
    ['without week numbers', MONTH],
    ['with week numbers', WEEKS],
  ])(
    'docks from 720 px open, %s, in the form its column gives it, a pixel at a time both ways',
    async (_, layout) => {
      const hass = home();
      const card = await mount(
        { ...layout, todo_lists: [CHORES], todos: { sidebar: 'open' } },
        hass,
      );
      const mirror = await mount(layout, hass);
      const seen: string[] = [];
      const forms = new Set<string>();
      for (const width of sweep(712, 1000)) {
        await macrotask();
        await widen([card], width);
        const now = drawn(card);
        await shape(mirror, now.sidebar ? TodoConfig.calendarWidth(width) : width);
        seen.push(`${width}: ${JSON.stringify(now)} vs ${formOf(mirror)}`);
        const at = `at ${width} px, after ${seen.slice(-3).join('; ')}`;
        expect(now.view, at).toBe('month');
        expect({ button: now.button, sidebar: now.sidebar }, at).toEqual(
          width >= TodoConfig.DOCK_MIN_WIDTH
            ? { button: 'true', sidebar: true }
            : { button: null, sidebar: false },
        );
        expect(now.form, at).toBe(formOf(mirror));
        if (now.sidebar) forms.add(now.form as string);
      }
      // Proves the sweep met both forms beside the sidebar.
      expect([...forms].sort(), seen.join('\n')).toEqual(['narrow', 'wide']);
    },
    120_000,
  );

  it.each([
    ['auto', 'false'],
    ['open', 'true'],
  ])(
    'narrows and widens as ◧ opens and closes it at every width from 720 to 1,000 px, under %s',
    async (policy, starts) => {
      const hass = home();
      const card = await mount(
        { ...MONTH, todo_lists: [CHORES], todos: { sidebar: policy } },
        hass,
      );
      // A month without lists, given each width the card's month has, in the same order: across
      // the card while the sidebar is closed, the calendar column's while it is open.
      const mirror = await mount(MONTH, hass);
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
      // Each width once, growing: the sweep above shrinks and grows the card with the sidebar open.
      const widths = Array.from({ length: 281 }, (_, index) => 720 + index);
      for (const width of widths) {
        // Automatic opens the sidebar from 1,000 px on a Month card; two presses leave it as found.
        if (width === 1000 && policy === 'auto') continue;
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
      // Proves the presses narrowed Month somewhere, and not everywhere.
      expect(narrowed.length).toBeGreaterThan(0);
      expect(narrowed.length).toBeLessThan(widths.length - 1);
    },
    120_000,
  );

  it('keeps the day selected beside the sidebar, and ◧ the focus, as it narrows and widens', async () => {
    const hass = home();
    const card = await mount({ ...MONTH, todo_lists: [CHORES] }, hass);
    await widen([card], 800);
    await toggle(card);
    const day = card.shadowRoot!.querySelectorAll<HTMLElement>('.month-narrow .month-day')[17];
    day.click();
    await settle([card]);
    const selected = $(card, '.month-day-list-header')!.textContent;
    await toggle(card);
    expect(drawn(card).form).toBe('wide');
    const button = $(card, '.todos-button')!;
    button.focus();
    button.click();
    await settle([card]);
    expect(drawn(card).form).toBe('narrow');
    expect($(card, '.month-day-list-header')!.textContent).toBe(selected);
    expect(card.shadowRoot!.activeElement).toBe($(card, '.todos-button'));
  });

  it.each([745, 800, 860, 900])(
    'draws a docked List switched to Month at %i px in Month’s own form, by the rule ◧ follows',
    async (width) => {
      const hass = home();
      const layout = { view: 'list', toolbar: SWITCHER, todo_lists: [CHORES] };
      const mirror = await mount(MONTH, hass);
      await shape(mirror, TodoConfig.calendarWidth(width));
      const beside = formOf(mirror);

      // Automatic opens List and closes Month under 1,000 px: Month across the card, wide.
      const card = await mount(layout, hass);
      await widen([card], width);
      expect(drawn(card)).toEqual({ view: 'list', form: null, button: 'true', sidebar: true });
      $(card, '.view-switcher-segment[data-view="month"]')!.click();
      await settle([card]);
      expect(drawn(card)).toEqual({ view: 'month', form: 'wide', button: 'false', sidebar: false });

      // A press remembered from List opens Month too: one rule for every layout.
      card.remove();
      localStorage.clear();
      const pressed = await mount({ ...layout, todos: { sidebar: 'closed' } }, hass);
      await widen([pressed], width);
      await toggle(pressed);
      expect(drawn(pressed).sidebar).toBe(true);
      $(pressed, '.view-switcher-segment[data-view="month"]')!.click();
      await settle([pressed]);
      expect(drawn(pressed)).toEqual({
        view: 'month',
        form: beside,
        button: 'true',
        sidebar: true,
      });
      // And so does the card drawn again on this device, which remembers both.
      pressed.remove();
      const again = await mount({ ...layout, todos: { sidebar: 'closed' } }, hass);
      await widen([again], width);
      expect(drawn(again)).toEqual({ view: 'month', form: beside, button: 'true', sidebar: true });
    },
  );

  it('plans the toolbar at the calendar column’s width after ◧, as a card drawn that way does', async () => {
    const hass = home();
    const labels = (card: Card) =>
      $(card, '.view-switcher-segment[data-view="list"]')?.textContent?.trim() ?? null;
    const seen: string[] = [];
    for (const [policy, width] of [
      ['closed', 800],
      ['open', 800],
      ['closed', 760],
    ] as const) {
      // Every layout in the switcher, whose words need more room than the calendar column has.
      const config = { view: 'list', toolbar: { show: true }, todo_lists: [CHORES] };
      const card = await mount({ ...config, todos: { sidebar: policy } }, hass);
      await widen([card], width);
      await toggle(card);
      const after = { ...drawn(card), labels: labels(card) };
      // Drawn by the configuration alone, not the press just remembered.
      localStorage.clear();
      const fresh = await mount(
        { ...config, todos: { sidebar: after.sidebar ? 'open' : 'closed' } },
        hass,
      );
      await widen([fresh], width);
      const drawnFresh = { ...drawn(fresh), labels: labels(fresh) };
      seen.push(`${policy} at ${width} px: ${after.labels} vs ${drawnFresh.labels}`);
      expect(after, `${policy} at ${width} px`).toEqual(drawnFresh);
      card.remove();
      fresh.remove();
    }
    // Proves the switcher drew its words in one state and not in the other.
    expect(new Set(seen.map((line) => line.split(': ')[1])).size, seen.join('\n')).toBe(2);
  });

  it('docks from 720 px where Month is narrow across the card too', async () => {
    const hass = home();
    // Days of 140 px: narrow across a card of 900 px, which docks as List does there.
    const layout = { ...MONTH, month: { min_day_width: 140 } };
    const card = await mount(
      { ...layout, todo_lists: [CHORES], todos: { sidebar: 'closed' } },
      hass,
    );
    await widen([card], 900);
    expect(drawn(card)).toEqual({ view: 'month', form: 'narrow', button: 'false', sidebar: false });
    await toggle(card);
    expect(drawn(card)).toEqual({ view: 'month', form: 'narrow', button: 'true', sidebar: true });
    await widen([card], 719);
    expect(drawn(card)).toEqual({ view: 'month', form: 'narrow', button: null, sidebar: false });
  });
});
