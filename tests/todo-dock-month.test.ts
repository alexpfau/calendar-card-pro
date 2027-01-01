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
 *
 * The harness is `helpers/dock-month.ts`, and the ◧ press sweep runs from it in four identical
 * files, `todo-dock-month-press-<n>.test.ts`, so that no file outlasts a CI job's share; this one
 * checks that they take every width once.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import { storedChoices } from './helpers/device-choice';
import {
  $,
  ANNA,
  CHORES,
  type Card,
  MONTH,
  ONE_DAY,
  PRESS_PREFIX,
  PRESS_SHARDS,
  PRESS_WIDTHS,
  SWITCHER,
  WEEKS,
  deliverWidth,
  drawn,
  formOf,
  home,
  macrotask,
  mount,
  pressShardWidths,
  shape,
  sweep,
  toggle,
  useDockMonthHarness,
  widen,
} from './helpers/dock-month';
import { expectedShardFiles, shardFiles } from './helpers/file-shards';
import { pickView } from './helpers/pick-view';
import { noticeOf, withPopovers } from './helpers/popover-api';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { withoutComments } from './helpers/without-comments';
import { settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import * as TodoConfig from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import * as Menu from '../src/rendering/menu';
import type { CardNotice } from '../src/rendering/notice';
import * as DialogsLoader from '../src/utils/dialogs-loader';
import * as Loader from '../src/utils/todos-loader';
import { setYearImporter } from '../src/utils/year-loader';
import * as YearFile from '../src/year/index';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

useDockMonthHarness();

describe('Month beside the sidebar (backlog item 607)', () => {
  it('matches dashboard events, navigation, and to-do dock when switching a Columns preview', async () => {
    const config = {
      view: 'column',
      days_to_show: 7,
      show_empty_days: true,
      column: { min_days_to_show: 5 },
      event_tap_action: { action: 'none' },
      event_hold_action: { action: 'none' },
      day_tap_action: { action: 'none' },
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
      // The editor preview omits the live resize control and the keyboard's way past the toolbar, and
      // suppresses the remaining gestures.
      root.querySelector('.todo-resize')?.remove();
      root.querySelector('.skip-control')?.remove();
      root.querySelector('ha-card')!.classList.remove('swipe-paging');
      const sidebar = root.querySelector('.todo-sidebar > .todo-surface');
      sidebar?.removeAttribute('inert');
      sidebar?.classList.remove('swipe-modes');
      return withoutComments(root).innerHTML.replace(/>\s+</g, '><');
    };
    for (const [view, docked] of [
      ['column', true],
      ['list', true],
      ['column', true],
    ] as const) {
      for (const card of cards) {
        await pickView(card, view);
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
    ['without week numbers', { ...MONTH, ...ONE_DAY }],
    ['with week numbers', { ...WEEKS, ...ONE_DAY }],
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

  it('narrows and widens as ◧ opens and closes it at every width from 720 to 1,000 px, in shard files that take each width once', () => {
    // The sweep itself runs in `todo-dock-month-press-<n>.test.ts` (`helpers/dock-month.ts` ›
    // `pressShard`): one file took longer than a CI job's share, and each press sweep came within a
    // second of its limit on a slow runner.
    expect(shardFiles(PRESS_PREFIX)).toEqual(expectedShardFiles(PRESS_PREFIX, PRESS_SHARDS));
    const taken = Array.from({ length: PRESS_SHARDS }, (_, at) => pressShardWidths(at + 1)).flat();
    expect([...taken].sort((a, b) => a - b)).toEqual(PRESS_WIDTHS);
    expect(PRESS_WIDTHS).toEqual(Array.from({ length: 281 }, (_, index) => 720 + index));
    for (let shard = 1; shard <= PRESS_SHARDS; shard += 1) {
      const widths = pressShardWidths(shard);
      expect(widths, `shard ${shard}`).toEqual([...widths].sort((a, b) => a - b));
    }
  });

  it('keeps the day selected beside the sidebar, and ◧ the focus, as it narrows and widens', async () => {
    const hass = home();
    const card = await mount({ ...MONTH, todo_lists: [CHORES] }, hass);
    await widen([card], 800);
    await toggle(card);
    const day = card.shadowRoot!.querySelectorAll<HTMLElement>('.month-narrow .month-day')[17];
    day.click();
    // Its tile sets out before the card draws.
    await vi.advanceTimersByTimeAsync(200);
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
      $(card, '.view-switcher-segment[data-view="agenda"]')?.textContent?.trim() ?? null;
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
      new Set(['Agenda → Agenda vs Agenda']),
    );
    expect(besideNarrower).toBeGreaterThan(0);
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
      if (this.classList.contains('toolbar-month-probe')) {
        // The month in full, then short, then short without its year.
        const form = [...this.parentElement!.children].indexOf(this);
        return box(left, layout.full * (1 - form / 4));
      }
      if (this.classList.contains('date-navigation')) {
        return box(left + width - layout.arrows, layout.arrows);
      }
      // The shared title's budget reserves each arrow by its probe (spec B §8.2).
      if (this.classList.contains('title-arrow-probe')) return box(0, (layout.arrows - 24) / 2);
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
    month: (
      $(card, '.toolbar-month-text > [aria-hidden]') ?? $(card, '.toolbar-month-text')
    )?.textContent?.trim(),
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
    for (const view of ['grid', 'month', 'list', 'column', 'month'] as const) {
      await pickView(card, view);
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
    for (const view of ['grid', 'month'] as const) {
      await pickView(card, view);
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
  async function pick(card: Card, view: Types.SwitcherEntry): Promise<void> {
    await pickView(card, view);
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
        for (const view of [...LAYOUTS, 'todos'] as Types.SwitcherEntry[]) {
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
    (
      card as unknown as { _calendarFilter: { syncLegendFit(): void } }
    )._calendarFilter.syncLegendFit();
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

describe('lists that leave a mode no room (backlog item 763)', () => {
  /** What Home Assistant was asked to show, from now on. */
  const listen = (): string[] => {
    const shown: string[] = [];
    const hear = (ev: Event) => shown.push((ev as CustomEvent<{ message: string }>).detail.message);
    document.body.addEventListener('hass-notification', hear);
    cleanUps.push(() => document.body.removeEventListener('hass-notification', hear));
    return shown;
  };
  const cleanUps: Array<() => void> = [];
  afterEach(() => cleanUps.splice(0).forEach((end) => end()));

  const closed = (config: Record<string, unknown>) => ({
    toolbar: { show: true },
    todo_lists: [CHORES],
    todos: { sidebar: 'closed' },
    ...config,
  });
  const GOES = (mode: string) => `Lists open · Close lists to return to ${mode}`;

  it('says once as they open which mode comes back, and nothing as they close', async () => {
    const card = await mount(closed({ view: 'month' }), home());
    await widen([card], 800);
    const shown = listen();
    expect(drawn(card)).toMatchObject({ form: 'wide', button: 'false' });
    await toggle(card);
    expect(drawn(card)).toMatchObject({ form: 'narrow', button: 'true' });
    expect(shown).toEqual([GOES('Full Month')]);
    card.hass = { ...card.hass! };
    await settle([card]);
    await toggle(card);
    expect(drawn(card)).toMatchObject({ form: 'wide', button: 'false' });
    expect(shown).toEqual([GOES('Full Month')]);
    await toggle(card);
    expect(shown).toEqual([GOES('Full Month'), GOES('Full Month')]);
  });

  /** Opens the lists of a card, and says what it said and whether it still would. */
  const opens = async (
    config: Record<string, unknown>,
    width: number,
    first?: (card: Card) => Promise<void>,
  ) => {
    withPopovers();
    const card = await mount(closed(config), home());
    await widen([card], width);
    await first?.(card);
    const show = vi.spyOn(DialogsLoader.dialogsNow()!, 'showNotice');
    show.mockClear();
    await toggle(card);
    const calls = show.mock.calls.map(([{ allows }, { text }]) => ({ allows, text }));
    return { card, texts: calls.map(({ text }) => text), stands: () => calls[0].allows() };
  };
  const TWO_DAYS = { view: 'time_grid', days_to_show: 3, time_grid: { min_day_width: 330 } };
  const THREE_DAYS = {
    ...TWO_DAYS,
    time_grid: { min_day_width: 240 },
    todos: { sidebar: 'closed', sidebar_width: 440 },
  };
  const MONTH = { view: 'month' };

  it.each<[string, Record<string, unknown>, string, (card: Card) => Promise<void>, string]>([
    ['the mode picked closes them', MONTH, 'Full Month', (c) => pickMode(c, 'full_month'), '-'],
    ['◧ does', MONTH, 'Full Month', toggle, '-'],
    ['another mode is picked', MONTH, 'Full Month', (c) => pickMode(c, 'weeks'), 'weeks*'],
    ['the Day List drawn is', MONTH, 'Full Month', (c) => pickMode(c, 'day_list'), 'day_list*'],
    ['the days drawn are', TWO_DAYS, '2 Days', (c) => pickMode(c, 'day'), 'day*'],
    ['the card has room for fewer', THREE_DAYS, '3 Days', (c) => widen([c], 760), 'days*'],
    ['the card has one day’s room', TWO_DAYS, '2 Days', (c) => widen([c], 722), 'one'],
    ['the card has no room for them', TWO_DAYS, '2 Days', (c) => widen([c], 500), '-'],
  ])('takes back what it said once %s', async (_when, config, mode, act, stays) => {
    const { card, texts, stands } = await opens(config, 820);
    expect(texts).toEqual([GOES(mode)]);
    card.hass = { ...card.hass! };
    await settle([card]);
    expect(stands()).toBe(true);
    await act(card);
    await settle([card]);
    expect([stands(), drawn(card).sidebar]).toEqual([false, stays !== '-']);
    if (stays === '-') return;
    // Closing them draws what is drawn now, as it said no longer. One mode to have is no choice.
    await toggle(card);
    expect(offered(card)[0] || 'one').toContain(stays);
  });

  it('keeps it where the card holds its days past the width it would first draw them at', async () => {
    const { card, texts, stands } = await opens(TWO_DAYS, 820);
    for (const width of [750, 740, 730]) {
      await widen([card], width);
      await settle([card]);
      expect(stands(), `${width} px`).toBe(true);
    }
    await toggle(card);
    expect([texts, offered(card)[0]]).toEqual([[GOES('2 Days')], 'day days*']);
  });

  it('keeps it through widths at which closing them still brings the mode back', async () => {
    const { card, stands } = await opens(TWO_DAYS, 820);
    await widen([card], 780);
    expect([stands(), offered(card)]).toEqual([true, ['day* days', true]]);
    await toggle(card);
    expect(offered(card)[0]).toBe('day days*');
  });

  const press = async (card: Card, selector: string) => {
    $(card, selector)!.click();
    await settle([card]);
  };

  it('takes it back under a day opened meanwhile, which stays as they close', async () => {
    const opensDay = { ...MONTH, day_tap_action: { action: 'open-day' } };
    const { card, texts, stands } = await opens(opensDay, 820);
    expect([texts, stands()]).toEqual([[GOES('Full Month')], true]);
    await press(card, '.month-day-list-header');
    expect([$(card, '.day-way-back') !== null, stands()]).toEqual([true, false]);
    await toggle(card);
    expect([$(card, '.day-way-back') !== null, drawn(card).sidebar]).toEqual([true, false]);
  });

  it('says it in a month opened out of Year, and takes it back as the year returns', async () => {
    const file = async () => ({ STAMP: 'YEAR_STAMP', install: () => YearFile });
    setYearImporter(file as unknown as Parameters<typeof setYearImporter>[0]);
    const { card, texts, stands } = await opens({ view: 'year' }, 820, async (opened) => {
      Object.defineProperty(opened, 'offsetWidth', { get: () => 820 });
      await settle([opened]);
      await press(opened, '.year-month-name');
    });
    expect([texts, stands()]).toEqual([[GOES('Full Month')], true]);
    await press(card, '.day-way-back');
    expect([card.effectiveView, stands()]).toEqual(['year', false]);
  });

  it('asks whether it is still true only while it stands', async () => {
    const { card, stands } = await opens(TWO_DAYS, 820);
    const modes = (card as unknown as { _modes: { comesBack(): boolean } })._modes;
    const asked = vi.spyOn(modes, 'comesBack');
    const update = async () => {
      (card as unknown as { requestUpdate(): void }).requestUpdate();
      await settle([card]);
    };
    await update();
    expect([asked.mock.calls.length > 0, stands()]).toEqual([true, true]);
    card.shadowRoot!.querySelector<CardNotice>('calendar-card-pro-dev-notice')!.leave(true);
    expect(noticeOf(card)).toBeUndefined();
    asked.mockClear();
    await update();
    await update();
    expect(asked).not.toHaveBeenCalled();
  });

  it('takes it back where the card leaves the page, as one opened full size does', async () => {
    const { card, stands } = await opens(MONTH, 820);
    expect(stands()).toBe(true);
    card.remove();
    expect(stands()).toBe(false);
  });

  it('says nothing of a Planner, which stays with what its menu offers', async () => {
    const file = async () => ({ STAMP: 'YEAR_STAMP', install: () => YearFile });
    setYearImporter(file as unknown as Parameters<typeof setYearImporter>[0]);
    const card = await mount(closed({ view: 'year' }), home());
    // A year asks for the card's width itself.
    Object.defineProperty(card, 'offsetWidth', { get: () => 800 });
    await widen([card], 800);
    await settle([card]);
    const mode = () => $(card, '.mode-control')?.getAttribute('aria-label');
    const shown = listen();
    const offered = () =>
      [...card.shadowRoot!.querySelectorAll('.layout-menu-row b')].map((each) => each.textContent);
    const wide = offered();
    expect([mode(), wide.includes('Dates')]).toEqual(['Mode: Planner', false]);
    await toggle(card);
    expect([mode(), $(card, '.year-list')]).toEqual(['Mode: Planner', null]);
    expect($(card, '.year-planner')!.classList.contains('sideways')).toBe(true);
    expect(offered()).toHaveLength(wide.length);
    expect(offered()).not.toContain('Dates');
    expect(shown).toEqual([]);
  });

  it('says nothing where the mode stays, or where the width took it', async () => {
    const card = await mount(closed({ view: 'month' }), home());
    await widen([card], 1300);
    const shown = listen();
    await toggle(card);
    expect(drawn(card)).toMatchObject({ form: 'wide', sidebar: true });
    // A narrower card is nobody's press.
    await widen([card], 800);
    expect(drawn(card)).toMatchObject({ form: 'narrow', sidebar: true });
    expect(shown).toEqual([]);
  });

  /** The modes the menu offers, the one drawn starred, and whether the lists are open. */
  const offered = (card: Card) => [
    [...card.shadowRoot!.querySelectorAll<HTMLElement>('.mode-menu [data-mode]')]
      .map((row) => `${row.dataset.mode}${row.getAttribute('aria-checked') === 'true' ? '*' : ''}`)
      .join(' '),
    drawn(card).sidebar,
  ];
  const pickMode = async (card: Card, mode: string) => {
    $(card, `.mode-menu [data-mode="${mode}"]`)!.click();
    await settle([card]);
  };
  const said = (card: Card) => $(card, '[role="status"].todo-status, .todo-status')?.textContent;

  it('takes no mode of Month from the menu, and close for the one they leave no room alone', async () => {
    const card = await mount(closed({ view: 'month' }), home());
    await widen([card], 800);
    expect(offered(card)).toEqual(['full_month* weeks day_list', false]);
    await toggle(card);
    expect(offered(card)).toEqual(['full_month weeks day_list*', true]);
    await pickMode(card, 'weeks');
    expect(offered(card)).toEqual(['full_month weeks* day_list', true]);
    await pickMode(card, 'day_list');
    expect(offered(card)).toEqual(['full_month weeks day_list*', true]);
    expect(said(card) ?? '').not.toContain('Sidebar closed');
    await pickMode(card, 'full_month');
    await settle([card]);
    expect(offered(card)).toEqual(['full_month* weeks day_list', false]);
    expect(drawn(card)).toMatchObject({ form: 'wide', button: 'false' });
    expect(said(card)).toContain('Sidebar closed');
    expect(storedChoices()[0]).toMatchObject({ sidebarOpen: false });
    // Closed as ◧ closes them, it opens them again.
    await toggle(card);
    expect(offered(card)).toEqual(['full_month weeks day_list*', true]);
  });

  it.each([true, false])(
    'hands focus on to the mode button drawn anew as a pick closes them, from the keyboard: %s',
    async (keyed) => {
      const card = await mount(closed({ view: 'month' }), home());
      await widen([card], 800);
      await toggle(card);
      const row = $(card, '.mode-menu [data-mode="full_month"]')!;
      row.focus();
      const was = $(card, '.mode-button');
      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      // A click a key makes counts no presses.
      const click = { bubbles: true, composed: true, detail: keyed ? 0 : 1 };
      row.dispatchEvent(new MouseEvent('click', click));
      await settle([card]);
      await settle([card]);
      const button = $(card, '.mode-button')!;
      expect(button).not.toBe(was);
      expect(card.shadowRoot!.activeElement).toBe(button);
      const at = focus.mock.instances.indexOf(button);
      const quiet = keyed ? {} : { focusVisible: false };
      expect(focus.mock.calls[at]).toEqual([{ preventScroll: true, ...quiet }]);
      vi.restoreAllMocks();
    },
  );

  it('leaves focus where it went as a pick closes them', async () => {
    const card = await mount(closed({ view: 'month' }), home());
    await widen([card], 800);
    await toggle(card);
    const field = document.createElement('input');
    document.body.append(field);
    $(card, '.mode-menu [data-mode="full_month"]')!.click();
    field.focus();
    await settle([card]);
    expect(drawn(card).sidebar).toBe(false);
    expect(document.activeElement).toBe(field);
  });

  it('leaves a card narrow by itself its one mode, and one without ◧ what it has room for', async () => {
    const without = { toolbar: { show: true, todos: false }, todos: { sidebar: 'open' } };
    const card = await mount(closed({ view: 'month', ...without }), home());
    await widen([card], 800);
    expect(offered(card)).toEqual(['weeks day_list*', true]);
    const narrow = await mount(closed({ view: 'month' }), home());
    await widen([narrow], 500);
    expect(offered(narrow)[0]).toBe('');
  });

  it('takes no Several Days from Grid, which close them where two have no room beside them', async () => {
    const grid = { view: 'time_grid', days_to_show: 3, time_grid: { min_day_width: 330 } };
    const card = await mount(closed(grid), home());
    await widen([card], 820);
    expect(offered(card)).toEqual(['day days*', false]);
    await toggle(card);
    expect(offered(card)).toEqual(['day* days', true]);
    await pickMode(card, 'days');
    await settle([card]);
    expect(offered(card)).toEqual(['day days*', false]);
  });

  it.each<[string, Record<string, unknown>, string | undefined]>([
    [
      'Several Days',
      { view: 'time_grid', time_grid: { mode: 'days', min_lane_width: 150 } },
      'days',
    ],
    [
      'a List',
      { view: 'agenda', agenda: { lanes_fallback: 'list', min_lane_width: 300 } },
      undefined,
    ],
  ])('offers lanes in %s all the same, and closes for them', async (_name, layout, mode) => {
    const ben = 'calendar.ben';
    const hass = home();
    hass.states[ben] = { ...hass.states[ANNA], entity_id: ben } as never;
    const card = document.createElement('calendar-card-pro-dev') as Card;
    const config = {
      config_version: 8,
      profiles: [
        { name: 'Anna', calendars: [ANNA], todo_lists: [CHORES] },
        { name: 'Ben', calendars: [ben] },
      ],
      toolbar: { show: true },
      todos: { sidebar: 'closed' },
      days_to_show: 3,
      ...layout,
    };
    card.setConfig(config);
    card.hass = hass;
    document.body.appendChild(card);
    await settle([card]);
    await widen([card], 820);
    const lanes = () => {
      const button = $(card, '.mode-menu [data-switch="lanes"]');
      return [
        button?.getAttribute('aria-checked') ?? null,
        button?.getAttribute('aria-disabled') ?? null,
        drawn(card).sidebar,
      ];
    };
    const flip = async () => {
      $(card, '.mode-menu [data-switch="lanes"]')!.click();
      await settle([card]);
      await settle([card]);
    };
    expect(lanes()).toEqual(['false', null, false]);
    await toggle(card);
    if (mode) await pickMode(card, mode);
    expect(lanes()).toEqual(['false', null, true]);
    await flip();
    expect(lanes()).toEqual(['true', null, false]);
    expect(said(card)).toContain('Sidebar closed');
    // Turned off, they give no room back and close nothing.
    await flip();
    await toggle(card);
    expect(lanes()).toEqual(['false', null, true]);
    // With room beside the lists for them, nothing closes.
    await widen([card], 1300);
    await flip();
    expect(lanes()).toEqual(['true', null, true]);
  });

  /** A card of Grid with an opened day, and what its lanes switch says of it. */
  const openedDay = async (
    own: Record<string, unknown>,
    width: number,
    whole: Record<string, unknown> = {},
  ) => {
    const ben = 'calendar.ben';
    const hass = home();
    hass.states[ben] = { ...hass.states[ANNA], entity_id: ben } as never;
    const card = document.createElement('calendar-card-pro-dev') as Card;
    card.setConfig({
      config_version: 8,
      profiles: [
        { name: 'Anna', calendars: [ANNA], todo_lists: [CHORES] },
        { name: 'Ben', calendars: [ben] },
      ],
      toolbar: { show: true },
      todos: { sidebar: 'closed' },
      view: 'time_grid',
      time_grid: { mode: 'days', count: 3, lanes: false, ...own },
      day_tap_action: { action: 'open-day' },
      ...whole,
    });
    card.hass = hass;
    document.body.appendChild(card);
    await settle([card]);
    await widen([card], width);
    $(card, '.grid-day-header .day-add-button, .grid-day-header [role="button"]')!.click();
    await settle([card]);
    return card;
  };

  it.each<[string, Record<string, unknown>, number?]>([
    ['all of Grid', { min_lane_width: 300 }],
    ['Day alone', { day: { min_lane_width: 300 }, days: { min_lane_width: 80 } }],
    ['the whole card', { days: { min_lane_width: 80 } }, 300],
    ['Day, over the whole card,', { day: { min_lane_width: 300 } }, 90],
  ])(
    'offers lanes on an opened day, and closes for them as wide as %s has them',
    async (_of, own, all) => {
      const card = await openedDay(own, 900, all === undefined ? {} : { min_lane_width: all });
      const lanes = () => {
        const button = $(card, '.mode-menu [data-switch="lanes"]');
        const heads = card.shadowRoot!.querySelectorAll('.grid-lane-heads .lane-name').length;
        return [button?.getAttribute('aria-checked') ?? null, heads, drawn(card).sidebar];
      };
      const flip = async () => {
        $(card, '.mode-menu [data-switch="lanes"]')!.click();
        await settle([card]);
        await settle([card]);
      };
      expect(lanes()).toEqual(['false', 0, false]);
      await toggle(card);
      expect(lanes()).toEqual(['false', 0, true]);
      await flip();
      expect(lanes()).toEqual(['true', 2, false]);
      expect(said(card)).toContain('Sidebar closed');
      // Asked for, they wait beside the lists, and come back as those close.
      await toggle(card);
      expect(lanes()).toEqual(['false', 0, true]);
      await toggle(card);
      expect(lanes()).toEqual(['true', 2, false]);
      // Turned off, they close nothing, nor where they have room beside the lists.
      await flip();
      await widen([card], 1300);
      await toggle(card);
      await flip();
      expect(lanes()).toEqual(['true', 2, true]);
    },
  );

  it.each([
    ['Grid', { min_lane_width: 500 }, {}],
    ['the whole card', {}, { min_lane_width: 500 }],
  ])(
    'offers none on an opened day too narrow for them as wide as %s has them',
    async (_of, own, all) => {
      const card = await openedDay(own, 900, all);
      const offers = () => $(card, '.mode-menu [data-switch="lanes"]') !== null;
      expect($(card, '.day-way-back')).not.toBeNull();
      expect(offers()).toBe(false);
      await toggle(card);
      expect([offers(), drawn(card).sidebar]).toEqual([false, true]);
    },
  );

  it('closes for no mode of a year, whose Planner scrolls sideways beside them', async () => {
    const file = async () => ({ STAMP: 'YEAR_STAMP', install: () => YearFile });
    setYearImporter(file as unknown as Parameters<typeof setYearImporter>[0]);
    const card = await mount(closed({ view: 'year' }), home());
    Object.defineProperty(card, 'offsetWidth', { get: () => 800 });
    await widen([card], 800);
    await settle([card]);
    await toggle(card);
    expect(offered(card)).toEqual(['planner* month_columns', true]);
    await pickMode(card, 'month_columns');
    expect(offered(card)).toEqual(['planner month_columns*', true]);
    await pickMode(card, 'planner');
    await settle([card]);
    expect(offered(card)).toEqual(['planner* month_columns', true]);
  });
});
