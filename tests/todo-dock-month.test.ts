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
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { withoutComments } from './helpers/without-comments';
import { settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import * as TodoConfig from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import * as Menu from '../src/rendering/menu';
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
  setLayoutPreviewSwitching(enabled: boolean): void;
  hass?: Types.Hass;
  preview: boolean;
  editMode: boolean;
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
async function mount(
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
  it('matches dashboard events, navigation, and to-do dock when switching a Columns preview', async () => {
    const config = {
      view: 'column',
      days_to_show: 7,
      show_empty_days: true,
      column: { min_days_to_show: 5 },
      event_tap_action: { action: 'none' },
      event_hold_action: { action: 'none' },
      todo_lists: [CHORES],
      todos: { sidebar: 'open' },
      toolbar: { show: true, navigation: true, view_switcher_layouts: ['column', 'list'] },
    };
    const events = [
      { summary: 'Dentist', start: { date: '2026-11-20' }, end: { date: '2026-11-21' } },
    ];
    const cards: Card[] = [];
    for (const preview of [false, true]) {
      const fake = fakeTodoHass({ lists: { [CHORES]: '1' } });
      const base = home();
      const hass: Types.Hass = {
        ...base,
        ...fake.hass,
        states: { ...base.states, ...fake.hass.states },
        language: 'en',
        locale: base.locale,
        callApi: async () => events,
      };
      const card = await mount(config, hass, preview);
      cards.push(card);
      await widen([card], 800);
      expect(fake.live(CHORES)).toHaveLength(1);
      fake.push(CHORES, [pushed('1', 'Buy milk')]);
      await settle([card]);
    }

    const [dashboard, preview] = cards;
    const markup = (card: Card) => {
      const root = card.shadowRoot!.cloneNode(true) as ShadowRoot;
      // The editor preview omits the live resize control and suppresses the remaining gestures.
      root.querySelector('.todo-resize')?.remove();
      root.querySelector('ha-card')!.classList.remove('swipe-paging');
      const sidebar = root.querySelector('.todo-sidebar > .todo-surface');
      sidebar?.removeAttribute('inert');
      sidebar?.classList.remove('swipe-modes');
      return withoutComments(root).innerHTML.replace(/>\s+</g, '><');
    };
    for (const [view, docked] of [
      ['column', false],
      ['list', true],
      ['column', false],
    ] as const) {
      for (const card of cards) {
        $(card, `.view-switcher-segment[data-view="${view}"]`)!.click();
        await settle([card]);
        expect(drawn(card)).toMatchObject({ view, sidebar: docked });
        expect($(card, '.content-container')!.textContent).toContain('Dentist');
        expect($(card, '.date-navigation-segment')).not.toBeNull();
        if (docked) expect($(card, '.todo-sidebar')!.textContent).toContain('Buy milk');
      }
      if (docked) {
        expect($(dashboard, '.todo-resize')).not.toBeNull();
        expect($(preview, '.todo-resize')).toBeNull();
        const dashboardSidebar = $(dashboard, '.todo-sidebar > .todo-surface')!;
        const previewSidebar = $(preview, '.todo-sidebar > .todo-surface')!;
        expect(dashboardSidebar.hasAttribute('inert')).toBe(false);
        expect(previewSidebar.hasAttribute('inert')).toBe(true);
        expect(dashboardSidebar.classList.contains('swipe-modes')).toBe(true);
        expect(previewSidebar.classList.contains('swipe-modes')).toBe(false);
      }
      expect(markup(preview)).toBe(markup(dashboard));
    }
    const before = markup(preview);
    $(preview, '.date-navigation-segment:last-child')!.click();
    await settle([preview]);
    expect(markup(preview)).toBe(before);
  });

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

  it('plans the toolbar at the card’s width with ◧ open or closed, as a card drawn either way does', async () => {
    // The action row spans the card beside the sidebar too, so it is planned at the card's width
    // in both states (spec §6.2, backlog item 617). Planned at the calendar column's beside the
    // sidebar, as it was, ◧ turned the switcher's words into pictograms and back, moving every
    // segment under the finger.
    const hass = home();
    const labels = (card: Card) =>
      $(card, '.view-switcher-segment[data-view="list"]')?.textContent?.trim() ?? null;
    const seen: string[] = [];
    let besideNarrower = 0;
    for (const [policy, width] of [
      ['closed', 800],
      ['open', 800],
      ['closed', 760],
    ] as const) {
      // Every layout in the switcher, whose words need more room than the calendar column has.
      const config = { view: 'list', toolbar: { show: true }, todo_lists: [CHORES] };
      const card = await mount({ ...config, todos: { sidebar: policy } }, hass);
      await widen([card], width);
      const before = labels(card);
      await toggle(card);
      const after = { ...drawn(card), labels: labels(card) };
      const needs = (card as unknown as { _toolbarLabelMinWidthPx: number })
        ._toolbarLabelMinWidthPx;
      if (needs > TodoConfig.calendarWidth(width)) besideNarrower += 1;
      // Drawn by the configuration alone, not the press just remembered.
      localStorage.clear();
      const fresh = await mount(
        { ...config, todos: { sidebar: after.sidebar ? 'open' : 'closed' } },
        hass,
      );
      await widen([fresh], width);
      const drawnFresh = { ...drawn(fresh), labels: labels(fresh) };
      seen.push(`${policy} at ${width} px: ${before} → ${after.labels} vs ${drawnFresh.labels}`);
      expect(after, `${policy} at ${width} px`).toEqual(drawnFresh);
      expect(after.labels, `${policy} at ${width} px`).toBe(before);
      card.remove();
      fresh.remove();
    }
    // The switcher drew its words in every state, though the calendar column beside the sidebar is
    // narrower than they need, so the press would have changed them at the column's width.
    expect(new Set(seen.map((line) => line.split(': ')[1])), seen.join('\n')).toEqual(
      new Set(['List → List vs List']),
    );
    expect(besideNarrower).toBe(3);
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

describe('the month heading beside the sidebar (backlog item 615)', () => {
  /** The heading row's inline padding, either side, as the stylesheet draws it. */
  const PAD = 17;
  /**
   * The heading row as a browser lays it out: across the toolbar's width less its padding, the
   * calendar column's beside the sidebar; the title's block at its start, `shift` away from it as
   * while the sidebar slides; the month 8px before the block, as its picker button is pulled
   * back; the months in full `full` wide; the arrows at the row's end.
   */
  const layout = { card: 803, full: 210, arrows: 100, shift: 0 };

  function stubHeading(card: Card): void {
    const box = (left: number, width: number) =>
      ({
        x: left,
        y: 0,
        left,
        right: left + width,
        width,
        top: 0,
        bottom: 40,
        height: 40,
      }) as DOMRect;
    const row = () => {
      const docked = card.shadowRoot!.querySelector('.todo-sidebar:not([data-motion])') !== null;
      const toolbar = docked ? TodoConfig.calendarWidth(layout.card) : layout.card;
      return { left: layout.card - toolbar + PAD, width: toolbar - 2 * PAD };
    };
    const realRect = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const { left, width } = row();
      if (this === card) return box(0, layout.card);
      if (this.classList.contains('toolbar-heading')) return box(left, width);
      if (this.classList.contains('toolbar-identity')) return box(left + layout.shift, 300);
      if (this.classList.contains('toolbar-month')) return box(left + layout.shift - 8, 260);
      if (this.classList.contains('toolbar-month-probe')) return box(left, layout.full);
      if (this.classList.contains('date-navigation')) {
        return box(left + width - layout.arrows, layout.arrows);
      }
      return realRect.call(this);
    });
    const realStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const style = realStyle(element, pseudo);
      return (element as HTMLElement).classList?.contains('toolbar-heading')
        ? ({
            ...style,
            direction: 'ltr',
            columnGap: '8px',
            paddingLeft: '0px',
            paddingRight: '0px',
          } as CSSStyleDeclaration)
        : style;
    });
  }

  afterEach(() => vi.restoreAllMocks());

  /** The month the heading names, and whether the row draws it short. */
  const heading = (card: Card) => ({
    month: $(card, '.toolbar-month-text')?.textContent?.trim(),
    short: $(card, '.toolbar-heading')!.classList.contains('short-month'),
  });

  /** A Month card at 803 px with the sidebar open beside it, its heading row laid out. */
  async function docked(full: number): Promise<Card> {
    Object.assign(layout, { full, shift: 0 });
    const card = await mount(
      {
        ...MONTH,
        toolbar: { show: true, view_switcher_layouts: ['list', 'column', 'grid', 'month'] },
        todo_lists: [CHORES],
        todos: { sidebar: 'open' },
      },
      home(),
    );
    stubHeading(card);
    await widen([card], layout.card);
    expect(drawn(card).sidebar).toBe(true);
    return card;
  }

  /** Measures the heading again, as any render does. */
  async function measure(card: Card): Promise<void> {
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    await settle([card]);
  }

  it('names the month in full where it fits beside the sidebar, in every layout and on every page', async () => {
    // 210px of months, the gap and 100px of arrows fit in the calendar column's 497px row.
    const card = await docked(210);
    const seen: string[] = [];
    const check = async (step: string, month: string) => {
      await measure(card);
      seen.push(`${step}: ${JSON.stringify(heading(card))}`);
      expect(heading(card), seen.join('\n')).toEqual({ month, short: false });
    };
    await check('opened', 'November 2026');
    for (const view of ['grid', 'month', 'list', 'column', 'month']) {
      $(card, `.view-switcher-segment[data-view="${view}"]`)!.click();
      await settle([card]);
      expect(card.effectiveView).toBe(view);
      await check(`→ ${view}`, 'November 2026');
    }
    $(card, '.date-navigation-segment:last-child')!.click();
    await settle([card]);
    await check('next page', 'December 2026');
    await toggle(card);
    await check('closed', 'December 2026');
  });

  it('shortens it beside the sidebar where it does not fit there, and only there', async () => {
    // 420px of months, the gap and the arrows need 528px of the 497px row, and fit across the card.
    const card = await docked(420);
    for (const view of ['grid', 'month']) {
      $(card, `.view-switcher-segment[data-view="${view}"]`)!.click();
      await settle([card]);
      await measure(card);
      expect(heading(card), view).toEqual({ month: 'Nov 2026', short: true });
    }
    await toggle(card);
    await measure(card);
    expect(heading(card)).toEqual({ month: 'November 2026', short: false });
  });

  it('shortens it as the card narrows the calendar column past it, with nothing else to draw', async () => {
    // The action row is planned at the card's width, so the heading's own threshold, read at the
    // calendar column's width, is the one thing that can tell the card to draw again here.
    const card = await docked(210);
    const fit = () =>
      (card as unknown as { _monthFit: { fullFromPx: number } })._monthFit.fullFromPx;
    const narrower = layout.card - 4;
    // Months in full that fit beside the sidebar at 803 px, and not at 799 px.
    const target = (TodoConfig.calendarWidth(layout.card) + TodoConfig.calendarWidth(narrower)) / 2;
    layout.full += target - fit();
    await measure(card);
    expect(fit()).toBeCloseTo(target);
    expect(heading(card)).toEqual({ month: 'November 2026', short: false });
    try {
      layout.card = narrower;
      deliverWidth(card, narrower);
      await settle([card]);
      expect(heading(card), 'as the width arrives').toEqual({ month: 'Nov 2026', short: true });
      await vi.advanceTimersByTimeAsync(Constants.TIMING.WIDTH_SETTLE_DELAY);
      await settle([card]);
      expect(heading(card), 'once it settles').toEqual({ month: 'Nov 2026', short: true });
    } finally {
      layout.card = 803;
    }
  });

  it.each([
    // Opening: the title's block is drawn where it stood across the card, the row already beside
    // the sidebar. The month in full must not be judged to fit there.
    ['opens', 420, -(layout.card - TodoConfig.calendarWidth(layout.card)), 'Nov 2026'],
    // Closing: drawn where it stood beside the sidebar, the row across the card again.
    ['closes', 210, layout.card - TodoConfig.calendarWidth(layout.card), 'November 2026'],
  ] as const)(
    'measures it alike while the sidebar slides as it %s',
    async (_, full, shift, month) => {
      const card = await docked(full);
      await measure(card);
      const settled = heading(card);
      expect(settled.month).toBe(month);
      layout.shift = shift;
      await measure(card);
      expect(heading(card)).toEqual(settled);
      layout.shift = 0;
      await measure(card);
      expect(heading(card)).toEqual(settled);
    },
  );
});

describe('the action row across the To-dos view (backlog item 617)', () => {
  /** The switcher's form: collapsed into one button, its views in words, or in pictograms. */
  function switcherForm(card: Card): string {
    if ($(card, '.view-switcher-collapsed')) return 'collapsed';
    const switcher = $(card, '.view-switcher');
    if (!switcher) return 'none';
    return switcher.querySelector('.toolbar-button-label') ? 'words' : 'pictograms';
  }

  /** The start group's places, a control or the empty slot the To-dos view keeps for one. */
  const startPlaces = (card: Card) =>
    [...card.shadowRoot!.querySelectorAll<HTMLElement>('.toolbar-start > *')].filter(
      (place) => !place.matches('.legend-menu'),
    ).length;

  /** Picks a view in the switcher, and waits for it to draw. */
  async function pick(card: Card, view: string): Promise<void> {
    $(card, `.view-switcher [data-view="${view}"]`)!.click();
    await Promise.allSettled(
      vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value),
    );
    await settle([card]);
  }

  const LAYOUTS = ['list', 'column', 'grid', 'month'] as const;

  it.each([
    ['open', 'menu'],
    ['closed', 'menu'],
  ])(
    'keeps the switcher’s form and the start group’s places through every layout and To-dos, sidebar %s, from 400 to 1,100 px',
    async (sidebar, legend) => {
      const hass = home();
      const card = await mount(
        {
          view: 'list',
          toolbar: { show: true, legend },
          todo_lists: [CHORES],
          todos: { sidebar },
        },
        hass,
      );
      const forms = new Set<string>();
      const seen: string[] = [];
      for (let width = 400; width <= 1100; width += 10) {
        await macrotask();
        await widen([card], width);
        for (const layout of LAYOUTS) {
          await pick(card, layout);
          const before = { form: switcherForm(card), start: startPlaces(card) };
          await pick(card, 'todos');
          expect($(card, '.todo-view'), `${width} px, To-dos from ${layout}`).not.toBeNull();
          const todos = { form: switcherForm(card), start: startPlaces(card) };
          await pick(card, layout);
          const after = { form: switcherForm(card), start: startPlaces(card) };
          seen.push(`${width} ${layout}: ${JSON.stringify([before, todos, after])}`);
          const at = `at ${width} px, ${layout} ↔ To-dos: ${seen[seen.length - 1]}`;
          expect(todos, at).toEqual(before);
          expect(after, at).toEqual(before);
          forms.add(before.form);
        }
      }
      // Proves the sweep met the switcher in words and in pictograms.
      expect([...forms].sort(), seen.join('\n')).toEqual(
        expect.arrayContaining(['pictograms', 'words']),
      );
    },
    240_000,
  );

  it.each(['auto', 'open', 'closed'])(
    'draws the switcher in one form at each width, in every layout and in To-dos, with ◧ open or closed, sidebar %s, from 400 to 1,100 px',
    async (sidebar) => {
      // The action row spans the card in every state (spec §6.2), so nothing that moves only the
      // calendar column, the layout's own sidebar policy or a press of ◧ in a layout or on the
      // To-dos rail, may change how much room the switcher has.
      const hass = home();
      const card = await mount(
        {
          view: 'list',
          toolbar: { show: true },
          todo_lists: [CHORES],
          ...(sidebar === 'auto' ? {} : { todos: { sidebar } }),
        },
        hass,
      );
      const forms = new Set<string>();
      const seen: string[] = [];
      let beside = 0;
      let besideNarrower = 0;
      for (let width = 400; width <= 1100; width += 10) {
        await macrotask();
        await widen([card], width);
        const states: string[] = [];
        for (const view of [...LAYOUTS, 'todos']) {
          await pick(card, view);
          const note = async () => {
            const shown = !!$(card, '.todo-sidebar');
            const state = `${view}${shown ? ' beside the sidebar' : ''}`;
            states.push(`${state}: ${switcherForm(card)}`);
            if (shown && view !== 'todos') {
              beside += 1;
              const needs = (card as unknown as { _toolbarLabelMinWidthPx: number })
                ._toolbarLabelMinWidthPx;
              if (switcherForm(card) === 'words' && needs > TodoConfig.calendarWidth(width)) {
                besideNarrower += 1;
              }
            }
            // A change of height alone, which a browser reports with the same width.
            deliverWidth(card, width, 640);
            await settle([card]);
            states.push(`${state}, its height changed: ${switcherForm(card)}`);
          };
          await note();
          if (!$(card, '.todos-button')) continue;
          // ◧ and back, so the next view starts from the policy's own state.
          for (let press = 0; press < 2; press += 1) {
            $(card, '.todos-button')!.click();
            await settle([card]);
            await note();
          }
        }
        const line = `${width} px: ${states.join(', ')}`;
        seen.push(line);
        const at = new Set(states.map((state) => state.split(': ')[1]));
        expect(at.size, line).toBe(1);
        forms.add([...at][0]);
      }
      // Proves the sweep met the switcher in both forms, and in words beside a sidebar whose
      // calendar column is narrower than the words need.
      expect([...forms].sort(), seen.join('\n')).toEqual(
        expect.arrayContaining(['pictograms', 'words']),
      );
      expect(beside, seen.join('\n')).toBeGreaterThan(0);
      expect(besideNarrower, seen.join('\n')).toBeGreaterThan(0);
    },
    480_000,
  );

  it.each(['open', 'closed'])(
    'keeps the filter’s menu open through a change of height, beside the sidebar and after ◧, sidebar %s',
    async (sidebar) => {
      // The card closes its menus when its width moves under them. A change of height alone moves
      // nothing, whichever width the calendar column has.
      const hass = home();
      const card = await mount(
        {
          view: 'list',
          toolbar: { show: true, legend: 'menu' },
          todo_lists: [CHORES],
          todos: { sidebar },
        },
        hass,
      );
      await widen([card], 900);
      const held: string[] = [];
      const check = async (state: string) => {
        $(card, '.legend-button')!.click();
        await settle([card]);
        expect(Menu.hasOpenMenu(card.shadowRoot!, 'legend'), `${state}, opened`).toBe(true);
        deliverWidth(card, 900, 640);
        await settle([card]);
        held.push(`${state}: ${Menu.hasOpenMenu(card.shadowRoot!, 'legend')}`);
        Menu.closeMenus(card.shadowRoot!);
        await settle([card]);
      };
      const states: boolean[] = [];
      await check(`List${drawn(card).sidebar ? ' beside the sidebar' : ''}`);
      states.push(drawn(card).sidebar);
      await toggle(card);
      await check(`List after ◧${drawn(card).sidebar ? ', beside the sidebar' : ''}`);
      states.push(drawn(card).sidebar);
      await toggle(card);
      await pick(card, 'todos');
      $(card, '.todos-button')!.click();
      await settle([card]);
      await pick(card, 'list');
      await check(`List after ◧ on the rail${drawn(card).sidebar ? ', beside the sidebar' : ''}`);
      states.push(drawn(card).sidebar);
      expect(
        held.every((line) => line.endsWith('true')),
        held.join('\n'),
      ).toBe(true);
      // Proves the menu was held both beside the sidebar and without it.
      expect(new Set(states)).toEqual(new Set([true, false]));
    },
  );

  it('keeps the filter’s place in To-dos where its chips fold beside the sidebar', async () => {
    const hass = home();
    // A list of its own, linked to no calendar: the filter's button is drawn only while its chips
    // are folded, which beside the sidebar they are.
    const card = await mount(
      {
        view: 'list',
        toolbar: { show: true, legend: 'chips' },
        todo_lists: [CHORES],
        todos: { sidebar: 'open' },
      },
      hass,
    );
    await widen([card], 900);
    expect(drawn(card).sidebar).toBe(true);
    const box = (width: number) =>
      ({ left: 0, right: width, width, top: 0, bottom: 20, height: 20 }) as DOMRect;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: Element,
    ) {
      if (this === card) return box(900);
      if (this.matches('.legend-chips')) return box(800);
      if (this.matches('.toolbar-month-probe')) return box(200);
      if (this.matches('.toolbar-heading')) return box(TodoConfig.calendarWidth(900));
      return box(0);
    });
    (card as unknown as { _syncLegendFit(): void })._syncLegendFit();
    await settle([card]);
    vi.restoreAllMocks();
    expect($(card, '.legend-button')).not.toBeNull();
    const calendar = { form: switcherForm(card), start: startPlaces(card) };

    await pick(card, 'todos');
    expect($(card, '.todo-view')).not.toBeNull();
    expect({ form: switcherForm(card), start: startPlaces(card) }).toEqual(calendar);
    await pick(card, 'list');
    expect($(card, '.legend-button')).not.toBeNull();
    expect({ form: switcherForm(card), start: startPlaces(card) }).toEqual(calendar);
  });
});
