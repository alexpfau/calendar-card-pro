/**
 * The header toolbar's view switcher, on the real card.
 *
 * The toolbar defaults to hidden, so every DOM gate built from default config sees no
 * switcher and would stay green if it did nothing; each case here turns it on. The pure
 * halves — the remembered choice and the width fit — have files of their own
 * (`view-choice.test.ts`, the view resolvers). This file pins how the card joins them:
 * which view is marked, which are offered at a width, that a switch draws without
 * fetching, that it survives a reload and not an edit, and that editing neither uses it
 * nor disturbs it. It also pins the action row the switcher sits in: its place between the
 * row's start and end groups, the press guard on both toolbar rows, and the widths from
 * which the switcher names its views in words rather than pictograms.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import { CHOICES_KEY, choiceKey, readView } from './helpers/device-choice';
import { entryOf, pickView } from './helpers/pick-view';
import { computeColumnThresholdPx } from './helpers/view-oracle';
import { withoutComments } from './helpers/without-comments';
import { expectTapControl } from './tap-control';
import * as Config from '../src/config/config';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import {
  computeColumnThresholdPxFor,
  resolveColumnFit,
  resolveColumnFitIfPicked,
} from '../src/config/view';
import { cardStyles } from '../src/rendering/styles';
import * as Toolbar from '../src/rendering/toolbar';
import { VIEW_PICTOGRAMS } from '../src/rendering/view-pictograms';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

const handleAction = vi.hoisted(() => vi.fn());
vi.mock('../src/interaction/actions', () => ({ handleAction }));

/**
 * A shown toolbar holding the switcher and nothing else. A shown toolbar draws add, the date
 * navigation, refresh, search and the calendar filter by default, so each is switched off here and
 * turned back on only where a case is about it.
 */
const SWITCHER_ONLY: Types.ToolbarConfig = {
  show: true,
  add_event: false,
  navigation: false,
  reset: false,
  refresh: false,
  search: false,
  legend: false,
};

/** The switcher beside the add button, and nothing else. */
const SWITCHER_AND_ADD: Types.ToolbarConfig = { ...SWITCHER_ONLY, add_event: true };

/**
 * Seven days, every one kept in Columns: at the default 140px a day, Columns then needs about a
 * thousand pixels, while Grid sheds days down to one and draws almost anywhere. So a 400px card
 * draws a Columns pick as a list, and a 1400px card draws every layout. Columns' own default,
 * shedding down to two, has a case of its own below.
 */
const BASE: Partial<Types.Config> = {
  entities: ['calendar.anna', 'calendar.ben'],
  days_to_show: 7,
  column: { min_days_to_show: 7 },
  toolbar: SWITCHER_ONLY,
};

const NARROW = 400;
const WIDE = 1400;

interface CardUnderTest extends HTMLElement {
  setConfig(config: unknown): void;
  setLayoutPreviewSwitching(enabled: boolean): void;
  hass?: unknown;
  isInitialLoad: boolean;
  preview: boolean;
  editMode: boolean;
  requestUpdate(): void;
  updateEvents(): Promise<void>;
  readonly effectiveView: Types.EffectiveView;
  readonly effectiveConfig: Types.Config;
  readonly requestedView: Types.EffectiveView;
  _columnCount: number;
  readonly updateComplete: Promise<boolean>;
}

/** The fingerprint a card keys its device's choices by: its configuration in v8's shape's. */
const cardFingerprint = (config: unknown): string => choiceKey(config);

describe('layout trial in the paired editor preview', () => {
  it('uses the dashboard fit at startup and when explicitly picking Starting Layout', async () => {
    const raw: Partial<Types.Config> = {
      view: 'column',
      column: { min_days_to_show: 2 },
      toolbar: { ...SWITCHER_ONLY, view_switcher_layouts: ['column', 'grid'] },
    };
    const dashboard = await mount(raw);
    const preview = await mount(raw, { flag: 'preview' });
    preview.editMode = true;
    preview.setLayoutPreviewSwitching(true);

    for (const card of [dashboard, preview]) {
      await measure(card, 306);
      expect(drawnView(card), 'initial fit').toBe('list');
      await press(card, 'grid');
      expect(drawnView(card)).toBe('grid');
      await press(card, 'column');
      expect(drawnView(card), 'picked fit').toBe('column');
    }

    preview.setConfig({ ...configFor(raw), title: 'Calendar' });
    await preview.updateComplete;
    expect(drawnView(preview), 'new configuration').toBe('list');
  });

  it('scrolls a crammed layout tried in the preview, as the dashboard would draw it', async () => {
    // A List card trying Grid or Columns too narrow for their three days: the preview's own fit
    // is the one crammed, not the dashboard's List (backlog item 663).
    for (const [view, block] of [
      ['grid', 'time_grid'],
      ['column', 'column'],
    ] as const) {
      const card = await mount(
        {
          view: 'list',
          days_to_show: 3,
          [block]: { min_days_fallback: 'cramp', min_days_to_show: 3, min_day_width: 100 },
          toolbar: { ...SWITCHER_ONLY, view_switcher_layouts: ['list', view] },
        },
        { flag: 'preview' },
      );
      card.editMode = true;
      card.setLayoutPreviewSwitching(true);
      await measure(card, 260);
      await press(card, view);
      expect(drawnView(card), view).toBe(view);
      const haCard = card.shadowRoot!.querySelector('ha-card')!;
      expect(haCard.classList.contains('days-scroll'), view).toBe(true);
      card.remove();
    }
  });

  it('keeps a temporary choice out of storage and YAML, and resets it with the preview', async () => {
    const raw = configFor({
      toolbar: { ...SWITCHER_AND_ADD, view_switcher_layouts: ['list', 'column'] },
    });
    const card = await mount(raw, { flag: 'preview' });
    card.editMode = true;
    await measure(card, WIDE);
    await press(card, 'column');
    expect(drawnView(card)).toBe('list'); // Unpaired picker preview, even with both flags.

    card.setLayoutPreviewSwitching(true);
    await card.updateEvents();
    callApi.mockClear();
    const storage = vi.spyOn(Storage.prototype, 'setItem');
    const removeStorage = vi.spyOn(Storage.prototype, 'removeItem');
    const configure = vi.spyOn(card, 'setConfig');
    const emitted = vi.fn();
    card.addEventListener('config-changed', emitted);
    card.addEventListener('show-dialog', emitted);
    await press(card, 'column');
    expect(drawnView(card)).toBe('column');
    expect(card.requestedView).toBe('list');
    const add = card.shadowRoot!.querySelector<HTMLButtonElement>('.add-event-button')!;
    add.click();
    await press(card, 'list');
    expect(drawnView(card)).toBe('list');
    expect(storage).not.toHaveBeenCalled();
    expect(removeStorage).not.toHaveBeenCalled();
    expect(configure).not.toHaveBeenCalled();
    expect(emitted).not.toHaveBeenCalled();
    expect(handleAction).not.toHaveBeenCalled();
    expect(callApi).not.toHaveBeenCalled();

    await press(card, 'column');
    card.setConfig({ ...raw, title: 'Calendar' });
    await card.updateComplete;
    expect(drawnView(card)).toBe('list');

    await press(card, 'column');
    card.remove();
    document.body.append(card);
    await card.updateComplete;
    expect(drawnView(card)).toBe('list');
  });

  it.each([
    ['column', NARROW, 'column'],
    ['column', WIDE, 'column'],
    ['grid', NARROW, 'grid'],
    ['grid', WIDE, 'grid'],
    ['column', 200, 'list'],
  ] as const)('draws a %s pick at %d px like the dashboard (%s)', async (view, width, drawn) => {
    const raw: Partial<Types.Config> = {
      days_to_show: 7,
      show_empty_days: true,
      list: { days_to_show: 1 },
      column: { min_days_to_show: 2 },
      toolbar: { ...SWITCHER_AND_ADD, view_switcher_layouts: ['list', view] },
      event_tap_action: { action: 'none' },
      event_hold_action: { action: 'none' },
      day_tap_action: { action: 'none' },
    };
    const dashboard = await mount(raw);
    const preview = await mount(raw, { flag: 'preview' });
    preview.editMode = true;
    preview.setLayoutPreviewSwitching(true);
    // An edited card has no way past its toolbar, as nothing past it takes focus.
    const skip = /<button[^>]*skip-control[^>]*>[^<]*<\/button>/;
    const markup = (card: CardUnderTest) =>
      withoutComments(card.shadowRoot!).innerHTML.replace(skip, '').replace(/>\s+</g, '><');
    for (const card of [dashboard, preview]) {
      await card.updateEvents();
      await measure(card, width);
      if (segments(card).length) await press(card, view);
      else await pickFromMenu(card, view);
      expect(drawnView(card)).toBe(drawn);
    }
    expect(dashboard.shadowRoot!.querySelector('.add-event-button')).not.toBeNull();
    expect(markup(preview)).toBe(markup(dashboard));
    expect(preview._columnCount).toBe(0); // The temporary fit did not change dashboard state.
    if (view === 'column' && width === WIDE) {
      for (const card of [dashboard, preview]) await measure(card, NARROW);
      expect(drawnView(preview)).toBe('column');
      expect(markup(preview)).toBe(markup(dashboard));
    }
  });

  it.each(['preview', 'editMode'] as const)(
    'retires pairing when the %s flag clears',
    async (flag) => {
      const card = await mount({ toolbar: SWITCHER_AND_ADD }, { flag: 'preview' });
      card.editMode = true;
      card.setLayoutPreviewSwitching(true);
      await measure(card, WIDE);
      await press(card, 'column');
      expect(drawnView(card)).toBe('column');

      card[flag] = false;
      await card.updateComplete;
      expect(drawnView(card)).toBe('list');
      card[flag] = true;
      await card.updateComplete;
      await press(card, 'column');
      expect(drawnView(card)).toBe('list'); // The flags alone do not grant the capability back.

      card.preview = card.editMode = false;
      await card.updateComplete;
      const add = card.shadowRoot!.querySelector<HTMLButtonElement>('.add-event-button')!;
      expect(add.getAttribute('aria-label')).toBe('Add event');
      expect(add.hasAttribute('aria-disabled')).toBe(false);
      const opened = vi.fn();
      card.addEventListener('show-dialog', opened);
      add.click();
      expect(opened).toHaveBeenCalledOnce();
    },
  );

  it('keeps the collapsed layout menu open through an ordinary preview redraw', async () => {
    const card = await mount({ toolbar: SWITCHER_AND_ADD }, { flag: 'preview' });
    card.editMode = true;
    card.setLayoutPreviewSwitching(true);
    await measure(card, 180);
    const root = card.shadowRoot!;
    root.querySelector<HTMLButtonElement>('.view-switcher-pill')!.click();
    expect(root.querySelector('dialog.layout-menu[open]')).not.toBeNull();
    card.requestUpdate();
    await card.updateComplete;
    expect(root.querySelector('dialog.layout-menu[open]')).not.toBeNull();
    card.editMode = false;
    await card.updateComplete;
    expect(root.querySelector('dialog.layout-menu[open]')).toBeNull();
  });

  it('leaves the minimal To-dos switcher inactive', async () => {
    const card = await mount({}, { flag: 'preview' });
    card.setConfig({
      entities: ['calendar.anna'],
      todo_lists: ['todo.chores'],
      toolbar: { show: true, view_switcher: false },
    });
    card.editMode = true;
    card.setLayoutPreviewSwitching(true);
    await measure(card, WIDE);
    const root = card.shadowRoot!;
    expect(root.querySelector('.view-switcher[data-minimal]')).not.toBeNull();
    root.querySelector<HTMLButtonElement>('.view-switcher-segment[data-view="todos"]')!.click();
    await card.updateComplete;
    expect(
      root.querySelector('.view-switcher-segment[data-view="todos"]')?.getAttribute('aria-pressed'),
    ).toBe('false');
  });
});

/** Records what the card asks of `ResizeObserver`, and hands back its callback. */
class RecordingResizeObserver {
  static instances: RecordingResizeObserver[] = [];

  readonly observed: Element[] = [];

  constructor(readonly callback: (entries: Array<{ contentRect: { width: number } }>) => void) {
    RecordingResizeObserver.instances.push(this);
  }

  observe(target: Element): void {
    this.observed.push(target);
  }

  unobserve(): void {}

  disconnect(): void {}
}

const callApi = vi.fn();

function hass(localize?: (key: string) => string): Record<string, unknown> {
  return {
    states: {
      'calendar.anna': {
        entity_id: 'calendar.anna',
        state: 'off',
        attributes: { supported_features: 7 },
      },
    },
    locale: { language: 'en' },
    callApi,
    localize:
      localize ??
      ((key: string) => (key === 'ui.components.calendar.event.add' ? 'Add event' : '')),
  };
}

/** The configuration a card is given, built as Home Assistant would hand it over. */
function configFor(overrides: Partial<Types.Config> = {}): Types.Config {
  return buildConfig({ ...BASE, ...overrides });
}

async function mount(
  overrides: Partial<Types.Config> = {},
  options: { localize?: (key: string) => string; flag?: 'preview' | 'editMode' } = {},
): Promise<CardUnderTest> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig(configFor(overrides));
  if (options.flag) card[options.flag] = true;
  card.hass = hass(options.localize);
  card.isInitialLoad = false;
  document.body.appendChild(card);
  await card.updateComplete;
  return card;
}

/** Deliver a width the way the browser does, and let the settle delay run out. */
async function measure(card: CardUnderTest, width: number): Promise<void> {
  const observer = RecordingResizeObserver.instances.find(({ observed }) =>
    observed.includes(card),
  );
  if (!observer) throw new Error('the card never asked to be observed');
  observer.callback([{ contentRect: { width } }]);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await card.updateComplete;
}

function switcher(card: CardUnderTest): HTMLElement | null {
  return card.shadowRoot!.querySelector<HTMLElement>('.view-switcher');
}

function segments(card: CardUnderTest): HTMLButtonElement[] {
  return Array.from(card.shadowRoot!.querySelectorAll<HTMLButtonElement>('.view-switcher-segment'));
}

function segment(card: CardUnderTest, view: Types.EffectiveView): HTMLButtonElement {
  return card.shadowRoot!.querySelector<HTMLButtonElement>(
    `.view-switcher-segment[data-view="${entryOf(view)}"]`,
  )!;
}

/** The view each segment stands for, and whether it is marked. */
function describeSegments(card: CardUnderTest) {
  return segments(card).map((button) => ({
    view: button.dataset.view,
    pressed: button.getAttribute('aria-pressed'),
  }));
}

/** Every segment stays pressable: none is dimmed or `aria-disabled`, at any width. */
function expectAllPressable(card: CardUnderTest): void {
  for (const button of segments(card)) {
    expect(button.hasAttribute('aria-disabled'), button.dataset.view).toBe(false);
    expect(button.classList.contains('unavailable'), button.dataset.view).toBe(false);
  }
}

/** Pick a view from the collapsed switcher's menu: open it with the pill, then press the row. */
async function pickFromMenu(card: CardUnderTest, view: Types.EffectiveView): Promise<void> {
  await pickView(card, view);
}

async function press(card: CardUnderTest, view: Types.EffectiveView): Promise<void> {
  await pickView(card, view);
}

/** Which view the content area draws, read from the card's own class. */
function drawnView(card: CardUnderTest): string {
  const classes = card.shadowRoot!.querySelector('ha-card')!.classList;
  if (classes.contains('grid-view')) return 'grid';
  if (classes.contains('column-view')) return 'column';
  return 'list';
}

/** A toolbar element's own class: its first, or its second for a `.toolbar-button`. */
function kind(el: Element): string {
  return el.classList[0] === 'toolbar-button' ? el.classList[1] : el.classList[0];
}

/** One element of the card's own, which the case expects to be there. */
function part(card: CardUnderTest, selector: string): HTMLElement {
  const el = card.shadowRoot!.querySelector<HTMLElement>(selector);
  if (!el) throw new Error(`the card draws no ${selector}`);
  return el;
}

describe('swiping across the view switcher', () => {
  const point = (
    target: EventTarget,
    type: string,
    clientX: number,
    clientY = 120,
    options: PointerEventInit = {},
  ) =>
    target.dispatchEvent(
      new PointerEvent(type, {
        bubbles: true,
        composed: true,
        pointerId: 7,
        pointerType: 'touch',
        isPrimary: true,
        clientX,
        clientY,
        ...options,
      }),
    );

  function flick(target: HTMLElement, dx: number, options?: PointerEventInit): void {
    const x = 150;
    point(target, 'pointerdown', x, 120, options);
    point(target, 'pointermove', x + dx / 2, 121, options);
    point(target, 'pointerup', x + dx, 122, options);
  }

  it.each(['ltr', 'rtl'])(
    'steps both ways in offered order in %s, without wrapping',
    async (dir) => {
      const raw: Partial<Types.Config> = {
        toolbar: { ...SWITCHER_ONLY, view_switcher_layouts: ['list', 'grid'] },
      };
      const card = await mount(raw);
      await measure(card, WIDE);
      switcher(card)!.style.direction = dir;
      const towardNext = dir === 'ltr' ? -65 : 65;
      const list = segment(card, 'list');
      const grid = segment(card, 'grid');
      flick(list, towardNext);
      await card.updateComplete;
      expect(drawnView(card)).toBe('grid');
      expect(readView(cardFingerprint(configFor(raw)))).toBe('grid');
      flick(list, towardNext);
      list.dispatchEvent(
        new MouseEvent('click', { bubbles: true, composed: true, cancelable: true, detail: 1 }),
      );
      await card.updateComplete;
      expect(drawnView(card)).toBe('grid'); // No wrap or click on the segment under the finger.
      flick(grid, -towardNext, { pointerType: 'pen' });
      await card.updateComplete;
      expect(drawnView(card)).toBe('list');
      grid.focus();
      grid.click();
      await card.updateComplete;
      expect(drawnView(card)).toBe('grid');
      expect(card.shadowRoot!.activeElement).toBe(grid);
    },
  );

  it('swipes a collapsed pill without opening its menu, then leaves a tap alone', async () => {
    const card = await mount({
      toolbar: { ...SWITCHER_ONLY, view_switcher_layouts: ['list', 'grid'] },
    });
    const pill = part(card, '.view-switcher-pill');
    const menu = card.shadowRoot!.querySelector<HTMLDialogElement>('.layout-menu')!;
    const click = () =>
      pill.dispatchEvent(
        new MouseEvent('click', { bubbles: true, composed: true, cancelable: true, detail: 1 }),
      );
    flick(pill, -65);
    click();
    await card.updateComplete;
    expect(drawnView(card)).toBe('grid');
    expect(menu.open).toBe(false);
    flick(pill, 2);
    click();
    expect(menu.open).toBe(true);
  });

  it('can swipe past a picked layout that still draws as List', async () => {
    const card = await mount({ time_grid: { min_days_to_show: 7 } });
    await measure(card, NARROW);
    flick(segment(card, 'list'), -65);
    await card.updateComplete;
    expect(card.requestedView).toBe('grid');
    expect(drawnView(card)).toBe('list');

    flick(segment(card, 'list'), -65);
    await card.updateComplete;
    expect(card.effectiveView).toBe('month');
  });

  it('ignores mouse drags, screen edges, scrolls, cancel and multiple contacts', async () => {
    const card = await mount({ toolbar: SWITCHER_ONLY });
    await measure(card, WIDE);
    const track = switcher(card)!;
    flick(track, -70, { pointerType: 'mouse' });
    flick(track, -47);
    point(track, 'pointerdown', window.innerWidth - 10);
    point(track, 'pointerup', window.innerWidth - 80);
    point(track, 'pointerdown', 150);
    point(track, 'pointermove', 145, 150);
    point(track, 'pointerup', 80);
    point(track, 'pointerdown', 150);
    point(track, 'pointercancel', 110);
    point(track, 'pointerup', 80);
    point(track, 'pointerdown', 150);
    point(document.body, 'pointerdown', 200, 120, { isPrimary: false, pointerId: 8 });
    point(track, 'pointerup', 80);
    await card.updateComplete;
    expect(drawnView(card)).toBe('list');
  });
});

const originalResizeObserver = globalThis.ResizeObserver;

beforeEach(() => {
  // The clock is held as well: a dashboard's card and its preview are drawn one after the other, and
  // compared, so a minute passing between them would move Grid's now line in one alone.
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'Date'],
    now: new Date('2026-06-17T10:00:00Z'),
  });
  handleAction.mockClear();
  callApi.mockReset();
  callApi.mockResolvedValue([]);
  document.body.innerHTML = '';
  localStorage.clear();
  RecordingResizeObserver.instances = [];
  globalThis.ResizeObserver = RecordingResizeObserver as unknown as typeof ResizeObserver;
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  globalThis.ResizeObserver = originalResizeObserver;
  vi.useRealTimers();
  localStorage.clear();
});

describe('the view switcher', () => {
  it('confirms the fixture: a narrow card draws a Columns pick as a list, a wide one draws it', () => {
    // Guards the widths every case below relies on. Without it a change to the column or
    // grid defaults would quietly turn the narrow cases into wide ones.
    const config = configFor();

    expect(resolveColumnFitIfPicked('column', config, NARROW).view).toBe('list');
    expect(resolveColumnFitIfPicked('grid', config, NARROW).view).toBe('grid');
    expect(resolveColumnFitIfPicked('column', config, WIDE)).toEqual({
      view: 'column',
      columns: 7,
    });
  });

  it.each([
    ['the toolbar is hidden', { toolbar: { show: false, view_switcher: true } }],
    ['the switcher is off', { toolbar: { ...SWITCHER_ONLY, view_switcher: false } }],
  ])('draws nothing when %s', async (_name, overrides) => {
    const card = await mount(overrides);

    expect(switcher(card)).toBeNull();
    expect(card.shadowRoot!.querySelector('.card-toolbar')).toBeNull();
  });

  it('offers Agenda, Grid, Month and Year in that order, the configured one marked', async () => {
    const card = await mount({ view: 'column' });
    await measure(card, WIDE);

    expect(switcher(card)!.getAttribute('role')).toBe('group');
    expect(describeSegments(card)).toEqual([
      { view: 'agenda', pressed: 'true' },
      { view: 'time_grid', pressed: 'false' },
      { view: 'month', pressed: 'false' },
      { view: 'year', pressed: 'false' },
    ]);
    // Native buttons, so each is a tab stop and Enter and Space need no handling of ours.
    for (const button of segments(card)) {
      expect(button.tagName).toBe('BUTTON');
      expect(button.type).toBe('button');
    }
  });

  it('sits in the middle of the action row: filter and add before it, reset, refresh and search after', async () => {
    const card = await mount({ toolbar: { show: true, reset: true, refresh: true } });
    await measure(card, WIDE);
    const root = card.shadowRoot!;
    const actions = root.querySelector('.toolbar-actions')!;
    const kinds = (parent: Element) => Array.from(parent.children).map(kind);

    // The action row, then the heading row, which takes the placeholder in where a title
    // would be: at the start of the block it shares with the month.
    expect(
      Array.from(root.querySelector('.header-container')!.children).map((row) => row.className),
    ).toEqual(['card-toolbar toolbar-actions', 'card-toolbar toolbar-heading', 'legend-status']);
    expect(root.querySelector('.toolbar-identity')!.firstElementChild!.className).toBe(
      'card-header-placeholder',
    );
    expect(kinds(actions)).toEqual(['toolbar-start', 'view-switcher', 'toolbar-end']);
    expect(kinds(actions.querySelector('.toolbar-start')!)).toEqual([
      'legend-button',
      'legend-menu',
      'add-event-button',
    ]);
    expect(kinds(actions.querySelector('.toolbar-end')!)).toEqual([
      'reset-button',
      'refresh-button',
      'search-button',
    ]);
    // None of them is drawn in the heading row as well.
    expect(
      root.querySelectorAll('.toolbar-heading .toolbar-button, .toolbar-heading .view-switcher'),
    ).toHaveLength(0);
  });

  it("draws each view's pictogram in the text color", async () => {
    const card = await mount();
    // Room for the pictograms, not for the words.
    await measure(card, 200);
    const icon = segment(card, 'grid').querySelector('svg.view-switcher-icon')!;

    expect(icon.getAttribute('viewBox')).toBe('0 0 48 32');
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.querySelector('g')!.getAttribute('fill')).toBe('currentColor');
    expect(icon.querySelectorAll('rect')).toHaveLength(11);
  });

  it('switches the layout without fetching anything', async () => {
    const card = await mount();
    await measure(card, WIDE);
    const fetchesBefore = callApi.mock.calls.length;

    await press(card, 'grid');
    expect(card.effectiveView).toBe('grid');
    expect(drawnView(card)).toBe('grid');
    expect(segment(card, 'grid').getAttribute('aria-pressed')).toBe('true');
    expect(segment(card, 'list').getAttribute('aria-pressed')).toBe('false');

    await press(card, 'column');
    expect(drawnView(card)).toBe('column');
    expect(card._columnCount).toBe(7);

    await press(card, 'list');
    expect(drawnView(card)).toBe('list');

    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    expect(callApi.mock.calls.length).toBe(fetchesBefore);
  });

  /** A bubbling, composed pointer event carrying the fields the card's gesture reads. */
  function dispatchPointer(target: EventTarget, type: string): void {
    const event = new Event(type, { bubbles: true, composed: true });
    Object.defineProperties(event, {
      pointerId: { value: 1 },
      button: { value: 0 },
      isPrimary: { value: true },
      clientX: { value: 0 },
      clientY: { value: 0 },
    });
    target.dispatchEvent(event);
  }

  it.each([
    ['a segment', (card: CardUnderTest) => segment(card, 'grid')],
    // The gray rim around the segments belongs to the switcher, not to the card.
    ['the track around the segments', (card: CardUnderTest) => switcher(card)!],
    ['the add button', (card: CardUnderTest) => part(card, '.add-event-button')],
    ["the month's date picker", (card: CardUnderTest) => part(card, '.toolbar-month-button')],
    ['an arrow', (card: CardUnderTest) => part(card, '.date-navigation-segment')],
    // The arrows stand 4px apart, one group: a press between two is a near miss on it.
    ['the gap between two arrows', (card: CardUnderTest) => part(card, '.date-navigation')],
  ])(
    "never runs the card's tap action from %s, while the rest of the card still does",
    async (_name, target) => {
      const card = await mount({ toolbar: { show: true }, tap_action: { action: 'more-info' } });
      await measure(card, WIDE);
      const el = target(card);
      // Nothing above the card may take the press for a tap on the card either.
      const clicksOnHost = vi.fn();
      const pointerDownOnHost = vi.fn();
      card.addEventListener('click', clicksOnHost);
      card.addEventListener('pointerdown', pointerDownOnHost);

      dispatchPointer(el, 'pointerdown');
      dispatchPointer(el, 'pointerup');
      el.click();
      await card.updateComplete;
      expect(handleAction).not.toHaveBeenCalled();
      expect(clicksOnHost).not.toHaveBeenCalled();
      expect(pointerDownOnHost).not.toHaveBeenCalled();

      // The control: the same press on the events reaches the card's gesture.
      const content = card.shadowRoot!.querySelector('.content-container')!;
      dispatchPointer(content, 'pointerdown');
      dispatchPointer(content, 'pointerup');
      expect(pointerDownOnHost).toHaveBeenCalledOnce();
      expect(handleAction).toHaveBeenCalledOnce();
    },
  );

  // The rows are the card's around their controls, as the space around an event is, so the
  // card's hover does not flicker on and off as a pointer crosses them.
  it.each([
    ['a gap in the action row', (card: CardUnderTest) => part(card, '.toolbar-actions')],
    ['the room beside add', (card: CardUnderTest) => part(card, '.toolbar-start')],
    ['a gap in the heading row', (card: CardUnderTest) => part(card, '.toolbar-heading')],
    ['the room around the month', (card: CardUnderTest) => part(card, '.toolbar-month')],
    ['the block holding the month', (card: CardUnderTest) => part(card, '.toolbar-identity')],
    [
      "an untitled card's placeholder over the month",
      (card: CardUnderTest) => part(card, '.toolbar-identity > .card-header-placeholder'),
    ],
    [
      "the arrows' group at the row's end",
      (card: CardUnderTest) => part(card, '.toolbar-heading-end'),
    ],
  ])("runs the card's tap action from %s, as anywhere else on the card", async (_name, target) => {
    const card = await mount({ toolbar: { show: true }, tap_action: { action: 'more-info' } });

    dispatchPointer(target(card), 'pointerdown');
    dispatchPointer(target(card), 'pointerup');
    await card.updateComplete;
    expect(handleAction).toHaveBeenCalledOnce();
    expect(handleAction.mock.calls[0][2]).toBe('tap');
  });

  it("runs the card's hold action from the space between the controls, never from one", async () => {
    const card = await mount({ toolbar: { show: true }, hold_action: { action: 'more-info' } });
    const holdOn = async (el: Element) => {
      dispatchPointer(el, 'pointerdown');
      vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 50);
      dispatchPointer(el, 'pointerup');
      await card.updateComplete;
    };

    await holdOn(part(card, '.date-navigation'));
    await holdOn(part(card, '.add-event-button'));
    expect(handleAction).not.toHaveBeenCalled();

    await holdOn(part(card, '.toolbar-actions'));
    expect(handleAction).toHaveBeenCalledOnce();
    expect(handleAction.mock.calls[0][2]).toBe('hold');
  });

  it("still runs the card's tap action from the title drawn over the month", async () => {
    const card = await mount({
      title: 'Family',
      toolbar: { show: true },
      tap_action: { action: 'more-info' },
    });
    const title = part(card, '.toolbar-heading .toolbar-identity > h1.card-header');
    // The toolbar is drawn, so this is the small label over the month, inside the heading row,
    // which is the card's around its controls.
    expect(title.nextElementSibling?.className).toBe('toolbar-month with-picker');

    dispatchPointer(title, 'pointerdown');
    dispatchPointer(title, 'pointerup');
    expect(handleAction).toHaveBeenCalledOnce();
    expect(handleAction.mock.calls[0][2]).toBe('tap');
  });

  it('stops the card presenting itself as a button around it, and hands its tap to a control', async () => {
    const card = await mount({ tap_action: { action: 'more-info' } });
    const haCard = card.shadowRoot!.querySelector('ha-card')!;

    expect(haCard.hasAttribute('role')).toBe(false);
    expectTapControl(haCard);
  });
});

describe('narrow cards', () => {
  /** A Grid that keeps its seven days, so a phone draws a list in its place. */
  const WIDE_GRID: Partial<Types.Config> = { time_grid: { min_days_to_show: 7 } };

  it('keeps a view the card is too narrow for pressable, and marks the list that stands in', async () => {
    // The switcher marks what draws, so it never says Grid over a list (backlog item 663);
    // the pick is still remembered, and drawn once there is room.
    const config = configFor(WIDE_GRID);
    const card = await mount(WIDE_GRID);
    await measure(card, NARROW);
    expectAllPressable(card);

    await press(card, 'grid');
    expect(drawnView(card)).toBe('list');
    expect(describeSegments(card)).toEqual([
      { view: 'agenda', pressed: 'true' },
      { view: 'time_grid', pressed: 'false' },
      { view: 'month', pressed: 'false' },
      { view: 'year', pressed: 'false' },
    ]);
    expect(readView(cardFingerprint(config))).toBe('grid');
    expectAllPressable(card);
  });

  it('draws the picked view once the card is wide enough for it', async () => {
    const card = await mount(WIDE_GRID);
    await measure(card, NARROW);
    await press(card, 'grid');
    expect(drawnView(card)).toBe('list');

    await measure(card, WIDE);
    expect(drawnView(card)).toBe('grid');
    expect(segment(card, 'grid').getAttribute('aria-pressed')).toBe('true');
  });

  it('marks Agenda while its list stands in for a remembered view, and the view once it is back', async () => {
    const card = await mount(WIDE_GRID);
    await measure(card, WIDE);
    await press(card, 'grid');

    await measure(card, NARROW);
    expect(drawnView(card)).toBe('list');
    expect(card.requestedView).toBe('grid');
    expect(segment(card, 'grid').getAttribute('aria-pressed')).toBe('false');
    expect(segment(card, 'list').getAttribute('aria-pressed')).toBe('true');

    await measure(card, WIDE);
    expect(drawnView(card)).toBe('grid');
    expect(segment(card, 'grid').getAttribute('aria-pressed')).toBe('true');
    expect(segment(card, 'list').getAttribute('aria-pressed')).toBe('false');
  });

  it('makes Agenda the choice when it is pressed with its list standing in for a pick', async () => {
    // Agenda is marked already, but the press still lets the pick go: on a card whose `view` is
    // List, it is the way back to it (backlog item 663).
    const config = configFor(WIDE_GRID);
    const card = await mount(WIDE_GRID);
    await measure(card, WIDE);
    await press(card, 'grid');
    await measure(card, NARROW);
    expect(segment(card, 'list').getAttribute('aria-pressed')).toBe('true');

    segment(card, 'list').click();
    await card.updateComplete;
    expect(readView(cardFingerprint(config))).toBeUndefined();
    expect(card.requestedView).toBe('list');

    await measure(card, WIDE);
    expect(drawnView(card)).toBe('list');
  });

  it('leaves Day Cards out of the menu where they cannot be drawn, and holds a pick of them', async () => {
    const card = await mount();
    await measure(card, WIDE);
    await press(card, 'column');
    await measure(card, NARROW);
    expect(drawnView(card)).toBe('list');
    const modes = [...card.shadowRoot!.querySelectorAll<HTMLElement>('[data-mode]')];
    expect(modes.map((row) => row.dataset.mode)).toEqual(['list', 'summary']);
    await measure(card, WIDE);
    expect(drawnView(card)).toBe('column');
  });

  /**
   * A view on screen keeps its layout until the card is half a hysteresis band narrower than
   * it needs to enter it. A window narrowing into that band leaves Columns drawn — and the
   * switcher once judged a pick by the entry threshold, so after switching away Columns was
   * dimmed and could not be picked again, though the card had drawn it a moment before.
   */
  it('keeps a layout on offer after switching away from it inside the hysteresis band', async () => {
    const config = configFor();
    const inBand = computeColumnThresholdPx(config, 'column') - 8;
    // The two rules this case lies between: entering refuses the width, staying allows it.
    expect(resolveColumnFit('column', config, inBand, null).view).toBe('list');
    expect(resolveColumnFitIfPicked('column', config, inBand).view).toBe('column');

    const card = await mount();
    await measure(card, WIDE);
    await press(card, 'column');
    await measure(card, inBand);
    expect(drawnView(card)).toBe('column');

    await press(card, 'list');
    expectAllPressable(card);

    await press(card, 'column');
    expect(drawnView(card)).toBe('column');
    expect(card._columnCount).toBe(7);

    // The next settled measurement must agree with the press, not undo it.
    await measure(card, inBand);
    expect(drawnView(card)).toBe('column');
  });

  /**
   * The same band from the other side: a card loaded there opens on the list, because the
   * configured layout needs its entry width to start in. It is still offered, exactly as it
   * would be after a detour through another layout, and pressing it draws it.
   */
  it('offers the configured layout the list stands in for inside the band, and draws it', async () => {
    const config = configFor({ view: 'column' });
    const inBand = computeColumnThresholdPx(config, 'column') - 8;

    const card = await mount({ view: 'column' });
    await measure(card, inBand);
    expect(drawnView(card)).toBe('list');
    const mode = (name: string) =>
      card.shadowRoot!.querySelector(`[data-mode="${name}"]`)!.getAttribute('aria-checked');
    expect([mode('list'), mode('day_cards')]).toEqual(['true', 'false']);

    await press(card, 'column');
    expect(drawnView(card)).toBe('column');
    expect(card._columnCount).toBe(7);

    await measure(card, inBand);
    expect(drawnView(card)).toBe('column');
  });

  /**
   * A pick is fitted by the pick rule until a measurement confirms it. The first
   * measurement of a fresh card has nothing to start from, so without that a reload at the
   * width the pick was granted at drew the list, and so did a press made before the width
   * settled.
   */
  it('keeps a pick made inside the band across a reload at the same width', async () => {
    const inBand = computeColumnThresholdPx(configFor(), 'column') - 8;
    const first = await mount();
    await measure(first, WIDE);
    await press(first, 'column');
    await measure(first, inBand);
    expect(drawnView(first)).toBe('column');
    first.remove();

    const second = await mount();
    await measure(second, inBand);
    expect(drawnView(second)).toBe('column');
    expect(second._columnCount).toBe(7);
  });

  it('keeps a pick made before the first width settled', async () => {
    const inBand = computeColumnThresholdPx(configFor(), 'column') - 8;
    const card = await mount();
    // Before a width, the switcher is collapsed, so the pick is made from its menu.
    await pickFromMenu(card, 'column');
    await measure(card, inBand);
    expect(drawnView(card)).toBe('column');
  });

  /**
   * Item 381: a switcher that left out List vanished on a phone where only one of its layouts
   * fit, so the other could not be reached. Every offered layout is pressable now, and the list
   * a Columns pick draws keeps Columns marked, so it is also the way back from Month.
   */
  it.each([
    ['Columns and Month', ['column', 'month'], 'month'],
    ['Columns and Grid', ['column', 'grid'], 'grid'],
  ] as const)(
    'draws the switcher on a phone where %s alone are offered, and reaches both',
    async (_name, offered, other) => {
      const card = await mount({
        view: 'column',
        toolbar: { ...SWITCHER_ONLY, view_switcher_layouts: [...offered] },
      });
      await measure(card, NARROW);

      expect(drawnView(card)).toBe('list');
      expect(describeSegments(card)).toEqual([
        { view: 'agenda', pressed: 'true' },
        { view: entryOf(other), pressed: 'false' },
      ]);
      expectAllPressable(card);

      await press(card, other);
      expect(card.effectiveView).toBe(other);
      expect(segment(card, other).getAttribute('aria-pressed')).toBe('true');

      segment(card, 'column').click();
      await card.updateComplete;
      expect(drawnView(card)).toBe('list');
      expect(segment(card, 'column').getAttribute('aria-pressed')).toBe('true');
    },
  );

  it('draws the switcher whatever the width, wherever two layouts are offered', async () => {
    const card = await mount({
      time_grid: { min_days_to_show: 7 },
      toolbar: { ...SWITCHER_ONLY, view_switcher_layouts: ['list', 'column', 'grid'] },
    });

    for (const width of [NARROW, WIDE]) {
      await measure(card, width);
      expect(segments(card).map((button) => button.dataset.view)).toEqual(['agenda', 'time_grid']);
      expectAllPressable(card);
    }
  });

  it('draws Columns with its default floor on a phone that pages, two days of seven', async () => {
    // Columns sheds days down to two before it falls back where the arrows reach the rest, so
    // without the fixture's floor a phone draws it rather than a list.
    const card = await mount({
      view: 'column',
      column: {},
      toolbar: { ...SWITCHER_ONLY, navigation: true },
    });
    await measure(card, NARROW);

    expect(drawnView(card)).toBe('column');
    expect(card._columnCount).toBe(2);
  });

  it('falls back to the list on a phone where nothing pages to the days Columns would shed', async () => {
    const card = await mount({ view: 'column', column: {} });
    await measure(card, NARROW);

    expect(drawnView(card)).toBe('list');
  });
});

/**
 * How many days a pick draws. A seven-day grid on a phone: the card is 374px wide, where a
 * fresh load draws two days, and a third would sit 3px narrower than `min_day_width`. A pick
 * once judged the layout as though all seven days were on screen and kept the margin a layout
 * on screen keeps, so switching to the list and back, or opening a remembered grid, drew three
 * days the card never opens with, their titles cut short and their date headers run together.
 */
describe('how many days a pick draws', () => {
  const PHONE = 374;
  const GRID: Partial<Types.Config> = {
    view: 'grid',
    list: { days_to_show: 3 },
    time_grid: { start_time: '07:00', end_time: '22:00', hour_height: '36px' },
  };

  function dayHeaders(card: CardUnderTest): number {
    return card.shadowRoot!.querySelectorAll('.grid-day-header').length;
  }

  it('confirms the fixture: a fresh grid and the margin a grid on screen keeps disagree', () => {
    // Without this, a change to the grid defaults could move the phone out of the band
    // between the two rules, and every case below would pass without testing anything.
    const config = configFor(GRID);
    expect(resolveColumnFit('grid', config, PHONE, null).columns).toBe(2);
    expect(resolveColumnFit('grid', config, PHONE, { view: 'grid', columns: 7 }).columns).toBe(3);
  });

  it('switches back to the configured grid with the days a fresh load draws', async () => {
    const card = await mount(GRID);
    await measure(card, PHONE);
    expect(drawnView(card)).toBe('grid');
    expect(card._columnCount).toBe(2);
    expect(dayHeaders(card)).toBe(2);

    await press(card, 'list');
    expect(drawnView(card)).toBe('list');
    await press(card, 'grid');
    expect(drawnView(card)).toBe('grid');
    expect(card._columnCount).toBe(2);
    expect(dayHeaders(card)).toBe(2);

    // The next settled measurement agrees with the press.
    await measure(card, PHONE);
    expect(card._columnCount).toBe(2);
  });

  it('draws a picked grid, and a reload of it, with the days a fresh grid draws', async () => {
    const first = await mount({ ...GRID, view: 'list' });
    await measure(first, PHONE);
    await press(first, 'grid');
    expect(drawnView(first)).toBe('grid');
    expect(first._columnCount).toBe(2);
    first.remove();

    const second = await mount({ ...GRID, view: 'list' });
    await measure(second, PHONE);
    expect(drawnView(second)).toBe('grid');
    expect(second._columnCount).toBe(2);
  });

  /**
   * The margin is the resize hysteresis, and stays: a grid drawing three days keeps them while
   * the card narrows into the band, and a card drawing two needs the full entry width before it
   * takes a third, so a card on the boundary settles rather than flapping. A switch away and back
   * is a fresh start, and draws what a fresh load draws at that width.
   */
  it('keeps the resize margin, and a switch back draws what a fresh load draws', async () => {
    const config = configFor(GRID);
    const enterThree = 80 + 3 * 101 + 16;
    // Pins the arithmetic the widths below are derived from, so a moved default fails here.
    expect(resolveColumnFit('grid', config, enterThree, null).columns).toBe(3);
    expect(resolveColumnFit('grid', config, enterThree - 1, null).columns).toBe(2);

    const card = await mount(GRID);
    await measure(card, enterThree);
    expect(card._columnCount).toBe(3);

    await measure(card, PHONE);
    expect(card._columnCount).toBe(3);
    await measure(card, PHONE);
    expect(card._columnCount).toBe(3);

    await press(card, 'list');
    await press(card, 'grid');
    expect(card._columnCount).toBe(2);

    await measure(card, enterThree - 1);
    expect(card._columnCount).toBe(2);
    await measure(card, enterThree);
    expect(card._columnCount).toBe(3);
  });
});

describe('what a device remembers', () => {
  it('keeps a switch across a reload of the same configuration', async () => {
    const first = await mount();
    await measure(first, WIDE);
    await press(first, 'grid');
    first.remove();

    const second = await mount();
    expect(second.effectiveView).toBe('grid');
    await measure(second, WIDE);
    expect(segment(second, 'grid').getAttribute('aria-pressed')).toBe('true');
  });

  it('resets when the configuration changes', async () => {
    const card = await mount();
    await measure(card, WIDE);
    await press(card, 'grid');

    card.setConfig(configFor({ title: 'Family' }));
    await card.updateComplete;
    expect(card.effectiveView).toBe('list');
  });

  /**
   * The stated limit of keying a choice by the configuration: nothing tells a card which
   * configuration it replaced, because Home Assistant builds a fresh card for a changed one.
   * So a configuration changed back to exactly what it was finds its choice again. Pinned so
   * the docs that say so stay true.
   */
  it('finds the choice again when the configuration is changed back exactly', async () => {
    const card = await mount();
    await measure(card, WIDE);
    await press(card, 'grid');

    card.setConfig(configFor({ title: 'Family' }));
    await card.updateComplete;
    card.setConfig(configFor());
    await card.updateComplete;
    expect(card.effectiveView).toBe('grid');
  });

  it('stores nothing for the configured view itself', async () => {
    const card = await mount({ view: 'grid' });
    await measure(card, WIDE);
    await press(card, 'list');
    expect(localStorage.getItem(CHOICES_KEY)).not.toBeNull();

    await press(card, 'grid');
    expect(localStorage.getItem(CHOICES_KEY)).toBeNull();
  });

  it('ignores a remembered view once the switcher is turned off', async () => {
    const first = await mount();
    await measure(first, WIDE);
    await press(first, 'grid');
    first.remove();

    const off = await mount({ toolbar: { ...SWITCHER_ONLY, view_switcher: false } });
    expect(off.effectiveView).toBe('list');
  });

  it('works without storage, for as long as the page lives', async () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    const card = await mount();
    await measure(card, WIDE);

    await press(card, 'grid');
    expect(drawnView(card)).toBe('grid');
    setItem.mockRestore();
  });
});

describe.each<'preview' | 'editMode'>(['preview', 'editMode'])('while %s is set', (flag) => {
  it('marks the configured view, offers every view, and a press changes nothing', async () => {
    const card = await mount({ view: 'column' }, { flag });
    await measure(card, NARROW);

    expect(drawnView(card)).toBe('column');
    expect(describeSegments(card)).toEqual([
      { view: 'agenda', pressed: 'true' },
      { view: 'time_grid', pressed: 'false' },
      { view: 'month', pressed: 'false' },
      { view: 'year', pressed: 'false' },
    ]);

    await press(card, 'grid');
    expect(drawnView(card)).toBe('column');
    expect(localStorage.getItem(CHOICES_KEY)).toBeNull();
  });

  it("shows the configured view over a remembered one, and leaves the dashboard's fit alone", async () => {
    const card = await mount();
    await measure(card, WIDE);
    await press(card, 'column');
    expect(card._columnCount).toBe(7);

    card[flag] = true;
    await card.updateComplete;
    expect(drawnView(card)).toBe('list');
    expect(segment(card, 'list').getAttribute('aria-pressed')).toBe('true');

    // A width measured while editing keeps fitting the view the dashboard asks for.
    await measure(card, 1200);
    card[flag] = false;
    await card.updateComplete;
    expect(drawnView(card)).toBe('column');
    expect(card._columnCount).toBe(7);
  });

  /**
   * The configured view shown while editing is fitted for that display alone. A resize that
   * changes its day columns, and nothing the dashboard draws, must still re-render it.
   */
  it('refits the configured view it shows when a resize changes only its day columns', async () => {
    const overrides: Partial<Types.Config> = { view: 'column', column: { min_days_to_show: 1 } };
    const config = configFor(overrides);
    const six = computeColumnThresholdPxFor(config, 6, 'column') + 20;
    const five = computeColumnThresholdPxFor(config, 5, 'column') + 20;
    expect(resolveColumnFit('column', config, six, null).columns).toBe(6);
    expect(resolveColumnFit('column', config, five, null).columns).toBe(5);
    // Both on one side of the switcher's threshold, so no change to its words re-renders.
    const threshold = Constants.UI.TOOLBAR_SWITCHER_LABEL_MIN_WIDTH;
    expect(five >= threshold).toBe(six >= threshold);

    const card = await mount(overrides);
    await measure(card, WIDE);
    await press(card, 'list');

    card[flag] = true;
    await card.updateComplete;
    await measure(card, six);
    expect(card.shadowRoot!.querySelectorAll('.day-column')).toHaveLength(6);

    await measure(card, five);
    expect(card.shadowRoot!.querySelectorAll('.day-column')).toHaveLength(5);
  });
});

describe('words or pictograms', () => {
  const WITH_SWITCHER = Constants.UI.TOOLBAR_SWITCHER_LABEL_MIN_WIDTH;
  const {
    TOOLBAR_COMMAND_WIDTH: ICON,
    TOOLBAR_COMMAND_GAP: GAP,
    TOOLBAR_SWITCHER_SEGMENT_PADDING: PADDING,
    TOOLBAR_SWITCHER_WORD_WIDTH: WORD,
  } = Constants.UI;

  /** Home Assistant's words for every command the action row can hold. */
  const EVERY_LABEL: Readonly<Record<string, string>> = {
    'ui.components.calendar.event.add': 'Add event',
    'ui.common.reset': 'Reset',
    'ui.common.refresh': 'Refresh',
    'ui.common.search': 'Search',
    'ui.components.calendar.my_calendars': 'My calendars',
  };

  /**
   * Home Assistant answering with every label but one.
   *
   * @param missing - The key it has no words for, if any
   * @returns A `localize`
   */
  function labelsWithout(missing?: string): (key: string) => string {
    return (key) => (key === missing ? '' : (EVERY_LABEL[key] ?? ''));
  }

  /** A shown toolbar with every control off, for a case to turn on what it is about. */
  const NOTHING: Types.ToolbarConfig = {
    show: true,
    navigation: false,
    add_event: false,
    view_switcher: false,
    reset: false,
    refresh: false,
    search: false,
    legend: false,
  };

  /** Every command the action row can hold, beside the date navigation. */
  const EVERY_COMMAND: Types.ToolbarConfig = {
    ...NOTHING,
    navigation: true,
    add_event: true,
    view_switcher: true,
    reset: true,
    refresh: true,
    search: true,
    legend: 'menu',
  };

  /** How many controls the action row draws, and how many of them are words. */
  function actionRowWords(card: CardUnderTest) {
    const controls = Array.from(
      card.shadowRoot!.querySelectorAll(
        '.toolbar-actions .toolbar-button, .toolbar-actions .view-switcher-segment',
      ),
    );
    return {
      controls: controls.length,
      words: controls.filter((control) => control.querySelector('.toolbar-button-label')).length,
    };
  }

  function wordsDrawn(card: CardUnderTest): boolean {
    return card.shadowRoot!.querySelector('.toolbar-button-label') !== null;
  }

  /** Render again with nothing changed, as any update from Home Assistant would. */
  async function rerender(card: CardUnderTest): Promise<void> {
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    await card.updateComplete;
  }

  it.each([
    ['the switcher alone', SWITCHER_ONLY, WITH_SWITCHER],
    ['the switcher beside the add button', SWITCHER_AND_ADD, WITH_SWITCHER + ICON],
  ])(
    'names the views of %s in words from its width, and draws their pictograms below it',
    async (_name, toolbar, threshold) => {
      const card = await mount({ toolbar });

      await measure(card, threshold - 1);
      for (const button of segments(card)) {
        expect(button.querySelector('.toolbar-button-label')).toBeNull();
        expect(button.querySelector('svg.view-switcher-icon')).not.toBeNull();
        expect(button.classList.contains('icon-only')).toBe(true);
      }
      expect(segment(card, 'column').getAttribute('aria-label')).toBe('Agenda');
      expect(segment(card, 'column').getAttribute('title')).toBe('Agenda');

      // Words, and only words: no pictogram beside them, and nothing to name them twice.
      await measure(card, threshold);
      expect(segments(card).map((button) => button.textContent!.trim())).toEqual([
        'Agenda',
        'Grid',
        'Month',
        'Year',
      ]);
      for (const button of segments(card)) {
        expect(button.querySelector('svg')).toBeNull();
        expect(button.classList.contains('icon-only')).toBe(false);
      }
      expect(segment(card, 'column').hasAttribute('aria-label')).toBe(false);
      expect(segment(card, 'column').hasAttribute('title')).toBe(false);
    },
  );

  /**
   * The switcher's words need its own width, and every command beside it its icon, with a gap
   * between two in a group. The date navigation and
   * the filter's chips are the heading row's, and count for nothing here. Each width is written
   * out rather than worked out, so a change to the rule shows up as a change to this table.
   */
  it.each<[string, Types.ToolbarConfig, number, number, number]>([
    ['the switcher alone', { view_switcher: true }, WITH_SWITCHER, 4, 4],
    ['the switcher and add', { view_switcher: true, add_event: true }, WITH_SWITCHER + ICON, 5, 4],
    ['the switcher and reset', { view_switcher: true, reset: true }, WITH_SWITCHER + ICON, 5, 4],
    [
      'the switcher, add and the folded filter',
      { view_switcher: true, add_event: true, legend: 'menu' },
      WITH_SWITCHER + 2 * ICON + GAP,
      6,
      4,
    ],
    [
      'the switcher, add and reset',
      { view_switcher: true, add_event: true, reset: true },
      WITH_SWITCHER + 2 * ICON,
      6,
      4,
    ],
    [
      'the switcher, reset and refresh',
      { view_switcher: true, reset: true, refresh: true },
      WITH_SWITCHER + 2 * ICON + GAP,
      6,
      4,
    ],
    ['every command', EVERY_COMMAND, WITH_SWITCHER + 5 * ICON + 3 * GAP, 9, 4],
    [
      'the switcher and add, the filter drawn as chips',
      { view_switcher: true, add_event: true, legend: 'chips' },
      WITH_SWITCHER + ICON,
      5,
      4,
    ],
    // Fewer layouts on offer: each one left out gives back its word and the segment's padding.
    [
      'a switcher offering the list and month',
      { view_switcher: true, view_switcher_layouts: ['list', 'month'] },
      WITH_SWITCHER - (2 * PADDING + WORD.time_grid) - (2 * PADDING + WORD.year),
      2,
      2,
    ],
    [
      'a switcher offering grid, beside the list the card opens in, and add',
      { view_switcher: true, view_switcher_layouts: ['grid'], add_event: true },
      WITH_SWITCHER - (2 * PADDING + WORD.month) - (2 * PADDING + WORD.year) + ICON,
      3,
      2,
    ],
  ])(
    'names the views beside %s from its own width',
    async (_name, controls, threshold, count, words) => {
      const card = await mount(
        { toolbar: { ...NOTHING, ...controls } },
        { localize: labelsWithout() },
      );

      await measure(card, threshold - 1);
      expect(actionRowWords(card)).toEqual({ controls: count, words: 0 });

      await measure(card, threshold);
      expect(actionRowWords(card)).toEqual({ controls: count, words });
    },
  );

  it('keeps every command an icon at any width, named by its tooltip', async () => {
    const card = await mount({ toolbar: EVERY_COMMAND }, { localize: labelsWithout() });
    await measure(card, WIDE * 2);

    const commands = Array.from(
      card.shadowRoot!.querySelectorAll<HTMLButtonElement>('.toolbar-actions .toolbar-button'),
    );
    expect(commands.map((button) => button.getAttribute('title'))).toEqual([
      'My calendars',
      'Add event',
      'Reset',
      'Refresh',
      'Search',
    ]);
    for (const button of commands) {
      expect(button.querySelector('.toolbar-button-label')).toBeNull();
      expect(button.querySelector('svg.toolbar-button-icon')).not.toBeNull();
      // The filter's button also says how many it lists.
      expect(button.getAttribute('aria-label')).toBe(
        button.classList.contains('legend-button')
          ? 'Calendar filter, 2 calendars'
          : button.getAttribute('title'),
      );
    }
    // The views beside them are words at this width.
    expect(actionRowWords(card).words).toBe(4);

    // Without the switcher, the row has no words at all.
    document.body.innerHTML = '';
    const noSwitcher = await mount(
      { toolbar: { ...EVERY_COMMAND, view_switcher: false } },
      { localize: labelsWithout() },
    );
    await measure(noSwitcher, WIDE * 2);
    expect(wordsDrawn(noSwitcher)).toBe(false);
  });

  it.each([
    ['add', 'ui.components.calendar.event.add', '.add-event-button', 'Add event'],
    ['reset', 'ui.common.reset', '.reset-button', 'Reset'],
    ['refresh', 'ui.common.refresh', '.refresh-button', 'Refresh'],
    [
      'the folded filter',
      'ui.components.calendar.my_calendars',
      '.legend-button',
      'Calendar filter, 2 calendars',
    ],
  ])(
    'names the views in words while %s has no words of its own, which it is named in English',
    async (_name, missing, selector, english) => {
      const card = await mount({ toolbar: EVERY_COMMAND }, { localize: labelsWithout(missing) });
      await measure(card, WIDE);

      // The views are the card's own words, so a command Home Assistant cannot name does not
      // take them away.
      expect(actionRowWords(card).words).toBe(4);
      // The command is named for assistive technology in English, and shows no tooltip: an
      // English word on a card in another language would be worse than none.
      const button = part(card, selector);
      expect(button.getAttribute('aria-label')).toBe(english);
      expect(button.hasAttribute('title')).toBe(false);
    },
  );

  /** How the stubbed layout places the action row's controls, the views in words. */
  type RowLayout = 'fits' | 'wraps' | 'overflows-end' | 'overflows-start';

  /**
   * happy-dom lays nothing out, so the action row is described to the card the way a browser
   * would report it: a 700px row with its controls side by side on one line, except that, while
   * the views are words, the last one drops to a second line while the row wraps, and one reaches
   * past an edge while it overflows. Drawn as pictograms the row fits, as it does in a browser at
   * these widths. Only the boxes the card reads are described; everything else keeps happy-dom's
   * empty one.
   *
   * @param layout - The layout to report at the moment of reading
   * @returns The spy
   */
  function reportActionRow(layout: () => RowLayout) {
    const original = HTMLElement.prototype.getBoundingClientRect;
    return vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      const row = this.closest('.toolbar-actions');
      if (!row) return original.call(this);
      const box = (left: number, top: number, width: number) =>
        ({
          x: left,
          y: top,
          left,
          top,
          width,
          height: 36,
          right: left + width,
          bottom: top + 36,
        }) as DOMRect;
      if (this === row) return box(0, 0, 700);

      const controls = Array.from(row.querySelectorAll('.toolbar-button, .view-switcher'));
      const index = controls.indexOf(this);
      if (index === -1) return original.call(this);
      const last = index === controls.length - 1;
      const mode = row.querySelector('.toolbar-button-label') ? layout() : 'fits';
      if (mode === 'wraps' && last) return box(0, 44, 100);
      if (mode === 'overflows-end' && last) return box(650, 0, 100);
      if (mode === 'overflows-start' && index === 0) return box(-20, 0, 100);
      return box(index * 110, 0, 100);
    });
  }

  /** A card width the views are words at, with room either side of it to measure. */
  const LABELED_WIDTH = WITH_SWITCHER + ICON + 60;

  it.each<[string, RowLayout]>([
    ['wraps onto a second line', 'wraps'],
    ["reaches past the row's end", 'overflows-end'],
    ["reaches past the row's start, as in a right-to-left card", 'overflows-start'],
  ])(
    'draws the pictograms while the row with the words %s, until the card is wider',
    async (_name, broken) => {
      let layout: RowLayout = broken;
      reportActionRow(() => layout);
      const card = await mount({ toolbar: SWITCHER_AND_ADD });

      await measure(card, LABELED_WIDTH);
      await card.updateComplete;
      expect(wordsDrawn(card)).toBe(false);
      expect(segment(card, 'grid').getAttribute('aria-label')).toBe('Grid');

      // From here the words would fit, so only the card keeps them off: narrower, and at the
      // very width they did not fit at, a render still draws pictograms.
      layout = 'fits';
      for (const width of [LABELED_WIDTH - 20, LABELED_WIDTH]) {
        await measure(card, width);
        await rerender(card);
        expect(wordsDrawn(card)).toBe(false);
      }

      // Wider than the width it overflowed at: the words are tried again, and now they fit.
      await measure(card, LABELED_WIDTH + 20);
      await card.updateComplete;
      expect(wordsDrawn(card)).toBe(true);
    },
  );

  it('keeps the words off for another title at the same width, not for another language', async () => {
    let layout: RowLayout = 'wraps';
    reportActionRow(() => layout);
    const card = await mount({ title: 'Familienkalender', toolbar: SWITCHER_AND_ADD });
    await measure(card, LABELED_WIDTH);
    await card.updateComplete;
    expect(wordsDrawn(card)).toBe(false);

    // The title is drawn over the month, in the heading row: a shorter one makes no room in
    // the action row, so the words are not tried again, although the row would now fit.
    layout = 'fits';
    card.setConfig(configFor({ title: 'Family', toolbar: SWITCHER_AND_ADD }));
    await card.updateComplete;
    await card.updateComplete;
    expect(part(card, 'h1.card-header').textContent).toBe('Family');
    expect(wordsDrawn(card)).toBe(false);

    // The control: another language changes the row's own words, so at the same width they
    // are tried again, and drawn.
    card.setConfig(configFor({ title: 'Family', language: 'de', toolbar: SWITCHER_AND_ADD }));
    await card.updateComplete;
    await card.updateComplete;
    expect(segments(card).map((button) => button.textContent!.trim())).toEqual([
      'Agenda',
      'Zeitraster',
      'Monat',
      'Jahr',
    ]);
  });

  it('tries the words again at the same width once the switcher offers other layouts', async () => {
    let layout: RowLayout = 'wraps';
    reportActionRow(() => layout);
    const card = await mount({ toolbar: SWITCHER_AND_ADD });
    await measure(card, LABELED_WIDTH);
    await card.updateComplete;
    expect(wordsDrawn(card)).toBe(false);

    layout = 'fits';
    card.setConfig(
      configFor({
        toolbar: { ...SWITCHER_AND_ADD, view_switcher_layouts: ['list', 'grid', 'month'] },
      }),
    );
    await card.updateComplete;
    await card.updateComplete;
    expect(segments(card).map((button) => button.textContent!.trim())).toEqual([
      'Agenda',
      'Grid',
      'Month',
    ]);
  });

  it("names each view in the card's language", async () => {
    const card = await mount({ language: 'de' });
    await measure(card, WIDE);

    expect(segments(card).map((button) => button.textContent!.trim())).toEqual([
      'Agenda',
      'Zeitraster',
      'Monat',
      'Jahr',
    ]);
  });
});

describe('the resolved toolbar the card reads', () => {
  it('is the one place a toolbar default comes from', () => {
    // What every case in this file starts from: the switcher, and nothing else.
    expect(Config.resolveToolbar(configFor())).toEqual({
      show: true,
      navigation: false,
      addEvent: false,
      viewSwitcher: true,
      modeButton: true,
      switcherViews: ['list', 'column', 'grid', 'month', 'year'],
      reset: false,
      refresh: false,
      search: false,
      overlay: false,
      legend: false,
      size: 'normal',
      buttons: [],
      todos: true,
    });
    // What it switches off: a shown toolbar draws every control but reset and Open Full Size by
    // default, search included (backlog item 182).
    expect(Config.resolveToolbar(buildConfig({ toolbar: { show: true } }))).toEqual({
      show: true,
      navigation: true,
      addEvent: true,
      viewSwitcher: true,
      modeButton: true,
      switcherViews: ['list', 'column', 'grid', 'month', 'year'],
      reset: false,
      refresh: true,
      search: true,
      overlay: false,
      legend: 'menu',
      size: 'normal',
      buttons: [],
      todos: true,
    });
  });
});

describe('a switch is drawn at once', () => {
  it("keeps the padding each view sets out of the card's transition", () => {
    // Home Assistant's ha-card transitions all of its properties, and list pads the card's
    // start 8px where column and grid pad it 16px, so every switch to or from list slid the
    // card's contents 8px over 300ms. The card names what may transition instead, pinned by
    // value so neither the padding nor `all` can come back in.
    const css = cardStyles.cssText.replace(/\/\*[\s\S]*?\*\//g, '');
    const rule = /\}\s*ha-card\s*\{([^}]*)\}/.exec(css)![1];
    const properties = /transition-property:\s*([^;]+);/
      .exec(rule)?.[1]
      .split(',')
      .map((property) => property.trim());

    expect(properties).toEqual(['background-color', 'border-color', 'box-shadow', 'color']);
  });
});

describe("the selected segment's surface", () => {
  /** The colors a theme gives the selected segment, as the browser computes them on it. */
  interface SegmentColors {
    surface: string;
    ink: string;
    page: string;
    image?: string;
    /** The selected color as written, where it is no plain color; the surface otherwise. */
    value?: string;
  }

  /** What the switcher raises: its selected segment, or the split's layout pill while pressed. */
  const RAISED = '.view-switcher-segment.selected, .view-switcher-pill[aria-pressed="true"]';

  /**
   * Compute the selected segment's colors from a theme, as a browser would: the selected color
   * and the page color on the two stand-ins drawn inside the selected segment, and the segment's
   * text. happy-dom resolves no theme variables, so those are stubbed; every other element
   * computes as it does. Read at the moment of the call, so a press that moves the selection
   * moves the theme's colors with it.
   */
  function themeTheSegment(colors: SegmentColors): void {
    const realStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const style = realStyle(element, pseudo);
      if (element.matches(`:is(${RAISED}) > .view-switcher-page`)) {
        return { ...style, backgroundColor: colors.page } as CSSStyleDeclaration;
      }
      if (element.matches(`:is(${RAISED}) > .view-switcher-probe`)) {
        const value = colors.value ?? colors.image ?? colors.surface;
        return {
          ...style,
          backgroundColor: colors.surface,
          backgroundImage: colors.image ?? 'none',
          getPropertyValue: (name: string) =>
            name === '--calendar-card-surface-value' ? value : style.getPropertyValue(name),
        } as CSSStyleDeclaration;
      }
      if (!element.matches(RAISED)) return style;
      return { ...style, color: colors.ink } as CSSStyleDeclaration;
    });
  }

  /**
   * A 2D canvas that reads back the one color painted on it, for the `#rrggbb`, `rgb()` and
   * `rgba()` forms a browser serializes a computed color in. happy-dom has no canvas.
   */
  function stubCanvas(): void {
    let fillStyle = '#000000';
    let pixel = [0, 0, 0, 0];
    const read = (value: string): number[] | undefined => {
      const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(value);
      if (hex) return [...hex.slice(1).map((pair) => parseInt(pair, 16)), 255];
      const fn = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(value);
      if (!fn) return undefined;
      return [Number(fn[1]), Number(fn[2]), Number(fn[3]), Math.round(Number(fn[4] ?? 1) * 255)];
    };
    const context = {
      get fillStyle() {
        return fillStyle;
      },
      set fillStyle(value: string) {
        if (read(value)) fillStyle = value;
      },
      clearRect: () => {
        pixel = [0, 0, 0, 0];
      },
      fillRect: () => {
        pixel = read(fillStyle)!;
      },
      getImageData: () => ({ data: Uint8ClampedArray.from(pixel) }),
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as RenderingContext,
    );
  }

  /**
   * `CSS.supports` for a background color, as a browser answers it: one color, a function such as
   * `rgb()`, `light-dark()` or `color-mix()` included, and not an image or a shorthand. happy-dom
   * answers true for any value at all, and hands out a new `CSS` on every read, so the global is
   * replaced rather than spied on.
   */
  function stubBackgroundColors(): void {
    vi.stubGlobal('CSS', {
      supports: (property: string, value?: string) => {
        if (property !== 'background-color' || value === undefined) return true;
        let outer = value.trim();
        for (let previous = ''; previous !== outer;) {
          previous = outer;
          outer = outer.replace(/\([^()]*\)/g, '');
        }
        return outer !== '' && !/\s/.test(outer) && !/gradient$|^url$|^image/.test(outer);
      },
    });
  }

  /** A property of the selected segment as the stylesheet declares it, whitespace collapsed. */
  function declaredSelected(property: string): string {
    const css = cardStyles.cssText.replace(/\/\*[\s\S]*?\*\//g, '');
    const body = /\.view-switcher-segment\.selected\s*\{([^}]*)\}/.exec(css)?.[1] ?? '';
    const value = new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+);`).exec(body)?.[1];
    return value?.replace(/\s+/g, ' ').trim() ?? '';
  }

  /** A light glass theme: a gray card at 30% over a dark page, under white text. */
  const SEE_THROUGH: SegmentColors = {
    surface: 'rgba(128, 128, 128, 0.3)',
    ink: 'rgb(255, 255, 255)',
    page: 'rgb(84, 80, 76)',
  };

  /** Home Assistant's default light theme. */
  const OPAQUE: SegmentColors = {
    surface: 'rgb(255, 255, 255)',
    ink: 'rgb(33, 33, 33)',
    page: '#fafafa',
  };

  /** Each segment's view and the opaque color handed to the stylesheet for it, if any. */
  function inlineColors(card: CardUnderTest) {
    return segments(card).map((button) => [
      button.dataset.view,
      button.style.getPropertyValue('--calendar-card-toolbar-selected-surface'),
    ]);
  }

  /** The opaque color handed to the stylesheet for one segment, or ''. */
  function surfaceOf(card: CardUnderTest, view: Types.EffectiveView): string {
    return segment(card, view).style.getPropertyValue('--calendar-card-toolbar-selected-surface');
  }

  it("paints the selected view opaque, over the page color, where the card's background is see-through", async () => {
    // The segment is raised out of its track in the card's own background. Under such a theme
    // the track and the wallpaper showed through it, so it read as part of the track.
    stubCanvas();
    themeTheSegment(SEE_THROUGH);
    const card = await mount();
    await measure(card, WIDE);

    expect(inlineColors(card)).toEqual([
      ['agenda', 'rgb(97, 94, 92)'],
      ['time_grid', ''],
      ['month', ''],
      ['year', ''],
    ]);
  });

  /**
   * Backlog item 713: the split's layout pill is raised as the selected segment is while a layout
   * shows, so a see-through theme paints it opaque too, and takes the paint off once To-dos shows.
   */
  it('paints the split’s raised layout pill as it paints a selected segment', () => {
    stubCanvas();
    themeTheSegment(SEE_THROUGH);
    const root = document.createElement('div');
    const probes =
      '<span class="view-switcher-probe"></span><span class="view-switcher-probe view-switcher-page"></span>';
    root.innerHTML = `<div class="view-switcher split"><div class="view-switcher-collapsed"><button class="toolbar-button view-switcher-pill" aria-pressed="true">${probes}</button></div><button class="view-switcher-segment todos-entry" aria-pressed="false"></button></div>`;
    const pill = root.querySelector<HTMLElement>('.view-switcher-pill')!;
    const todos = root.querySelector<HTMLElement>('.todos-entry')!;
    const painted = () => {
      Toolbar.paintSelectedView(root);
      return [pill, todos].map((el) =>
        el.style.getPropertyValue('--calendar-card-toolbar-selected-surface'),
      );
    };
    expect(painted()).toEqual(['rgb(97, 94, 92)', '']);

    // To-dos shows: the same pill, no longer pressed, loses its paint to the segment.
    pill.setAttribute('aria-pressed', 'false');
    todos.append(...pill.querySelectorAll('.view-switcher-probe'));
    todos.classList.add('selected');
    todos.setAttribute('aria-pressed', 'true');
    expect(painted()).toEqual(['', 'rgb(97, 94, 92)']);
  });

  it("leaves an opaque theme's switcher exactly as the stylesheet paints it", async () => {
    stubCanvas();
    stubBackgroundColors();
    themeTheSegment(OPAQUE);
    const card = await mount();
    await measure(card, WIDE);

    expect(inlineColors(card)).toEqual([
      ['agenda', ''],
      ['time_grid', ''],
      ['month', ''],
      ['year', ''],
    ]);
  });

  it.each([
    ['a shorthand without an image', '#1c1c1c no-repeat'],
    ['a shorthand naming its box', '#1c1c1c padding-box'],
    ['a shorthand in another color syntax', 'rgb(28 28 28) no-repeat scroll'],
  ])(
    'hands the color back where the selected color is %s, which the background color cannot take',
    async (_name, value) => {
      // A card-mod rule writing --calendar-card-toolbar-selected that way: the shorthand paints
      // the segment, but the stylesheet's background color falls back to the same value, which
      // is no background color, so with nothing handed back the segment went transparent and
      // the track showed through it.
      stubCanvas();
      stubBackgroundColors();
      themeTheSegment({ ...OPAQUE, surface: 'rgb(28, 28, 28)', value });
      const card = await mount();
      await measure(card, WIDE);

      expect(inlineColors(card)).toEqual([
        ['agenda', 'rgb(28, 28, 28)'],
        ['time_grid', ''],
        ['month', ''],
        ['year', ''],
      ]);
    },
  );

  it('writes nothing for a selected color written as a color function', async () => {
    // The default selected color is light-dark() over the card background, and a theme may mix
    // its own with color-mix(): both are background colors, so nothing is handed back for them.
    stubCanvas();
    stubBackgroundColors();
    themeTheSegment({
      ...OPAQUE,
      value: 'light-dark(rgb(255, 255, 255), color-mix(in srgb, rgb(225, 225, 225) 22%, #1c1c1c))',
    });
    const card = await mount();
    await measure(card, WIDE);

    expect(surfaceOf(card, 'list')).toBe('');
  });

  it('moves the paint with the selection', async () => {
    // Lit reuses the buttons from one render to the next, so the one the selection left would
    // otherwise keep its color beside the one it moved to.
    stubCanvas();
    themeTheSegment(SEE_THROUGH);
    const card = await mount();
    await measure(card, WIDE);

    await press(card, 'grid');

    expect(drawnView(card)).toBe('grid');
    expect(inlineColors(card)).toEqual([
      ['agenda', ''],
      ['time_grid', 'rgb(97, 94, 92)'],
      ['month', ''],
      ['year', ''],
    ]);
  });

  it('follows a theme changed since, at the next update', async () => {
    stubCanvas();
    const colors = { ...SEE_THROUGH };
    themeTheSegment(colors);
    const card = await mount();
    await measure(card, WIDE);
    expect(surfaceOf(card, 'list')).toBe('rgb(97, 94, 92)');

    Object.assign(colors, OPAQUE);
    card.hass = hass();
    await card.updateComplete;
    expect(surfaceOf(card, 'list')).toBe('');

    Object.assign(colors, { surface: 'rgba(10, 10, 10, 0.4)', page: '#2c2c2e' });
    card.hass = hass();
    await card.updateComplete;
    expect(surfaceOf(card, 'list')).toBe('rgb(30, 30, 32)');
  });

  it("never writes over the segment's own background", async () => {
    // The color goes to the stylesheet in a custom property. Written over the background, it
    // beat a card-mod rule coloring the segment under the pointer, and taking it off to read the
    // stylesheet's color again caught a card-mod transition halfway and read it as opaque.
    stubCanvas();
    themeTheSegment(SEE_THROUGH);
    const card = await mount();
    await measure(card, WIDE);
    await press(card, 'grid');
    card.hass = hass();
    await card.updateComplete;

    expect(surfaceOf(card, 'grid')).toBe('rgb(97, 94, 92)');
    expect(segments(card).map((button) => button.style.backgroundColor)).toEqual(['', '', '', '']);
    expect(declaredSelected('background')).toBe('var(--calendar-card-toolbar-selected)');
    expect(declaredSelected('background-color')).toBe(
      'var( --calendar-card-toolbar-selected-surface, var(--calendar-card-toolbar-selected) )',
    );
  });

  it('keeps a see-through gradient, over the opaque color', async () => {
    // The color is handed to the background color only, so an image the selected color draws
    // stays on top. A gradient's computed background color is transparent, so the page color
    // alone goes under it.
    stubCanvas();
    themeTheSegment({
      ...SEE_THROUGH,
      surface: 'rgba(0, 0, 0, 0)',
      image: 'linear-gradient(rgba(255, 0, 0, 0.5), rgba(0, 0, 255, 0.5))',
    });
    const card = await mount();
    await measure(card, WIDE);

    expect(surfaceOf(card, 'list')).toBe('rgb(84, 80, 76)');
  });

  it('adds and removes no element while it paints', async () => {
    // The card's mutation observers take an element added or removed anywhere in it for a change
    // of the grid's structure, and refit every block. The stand-ins the colors are read off are
    // drawn with the selected segment, so an update that changes nothing else changes no element.
    stubCanvas();
    themeTheSegment(SEE_THROUGH);
    const card = await mount({ view: 'grid' });
    await measure(card, WIDE);
    expect(surfaceOf(card, 'grid')).toBe('rgb(97, 94, 92)');

    const records: MutationRecord[] = [];
    const observer = new MutationObserver((batch) => records.push(...batch));
    observer.observe(card.shadowRoot!, { childList: true, subtree: true });
    card.hass = hass();
    await card.updateComplete;
    await Promise.resolve();
    observer.disconnect();

    const elements = records.flatMap((record) =>
      [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)].filter(
        (node) => node instanceof Element,
      ),
    );
    expect(elements).toEqual([]);
    expect(surfaceOf(card, 'grid')).toBe('rgb(97, 94, 92)');
  });

  it('paints nothing of its own where there is no canvas to read the colors', async () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    themeTheSegment(SEE_THROUGH);
    const card = await mount();
    await measure(card, WIDE);

    expect(segment(card, 'list').classList.contains('selected')).toBe(true);
    expect(surfaceOf(card, 'list')).toBe('');
  });
});

/**
 * Item 397: on a phone the reported card's row wrapped its end group onto a second line, since
 * its two start controls are too few for a menu. Below the width its segments need, the switcher
 * now collapses into one button, the selected view's pictogram and a caret, which opens a menu of
 * the views. The planner's thresholds are pinned in `toolbar-fold.test.ts`; this pins the card.
 */
describe('collapsing on a narrow card', () => {
  /** The reported card's toolbar: the filter folded, add, three layouts, reset, refresh, search. */
  const REPORTED: Partial<Types.Config> = {
    entities: ['calendar.anna', 'calendar.ben'],
    toolbar: {
      show: true,
      add_event: true,
      legend: 'menu',
      navigation: true,
      reset: true,
      refresh: true,
      search: true,
    },
  };

  const pill = (card: CardUnderTest) =>
    card.shadowRoot!.querySelector<HTMLButtonElement>('.view-switcher-pill');
  const menu = (card: CardUnderTest) =>
    card.shadowRoot!.querySelector<HTMLDialogElement>('dialog.layout-menu');
  const rows = (card: CardUnderTest) =>
    Array.from(card.shadowRoot!.querySelectorAll<HTMLButtonElement>('.layout-menu-row[data-view]'));

  /** A width as the browser reports it, with no settle delay run and nothing else updating. */
  async function observe(card: CardUnderTest, width: number): Promise<void> {
    const observer = RecordingResizeObserver.instances.find(({ observed }) =>
      observed.includes(card),
    )!;
    observer.callback([{ contentRect: { width } }]);
    await card.updateComplete;
  }

  async function openMenu(card: CardUnderTest): Promise<void> {
    pill(card)!.click();
    await card.updateComplete;
  }

  it('collapses below 396px and draws the segments again from it, through the observer alone', async () => {
    const card = await mount(REPORTED);
    await measure(card, 396);
    expect(switcher(card)).not.toBeNull();
    expect(pill(card)).toBeNull();
    // The filter and add, both drawn: two controls cannot fold, so the switcher is next.
    expect(card.shadowRoot!.querySelectorAll('.toolbar-start > .toolbar-button')).toHaveLength(2);

    await observe(card, 395);
    expect(switcher(card)).toBeNull();
    expect(pill(card)).not.toBeNull();
    expect(card.shadowRoot!.querySelectorAll('.toolbar-start > .toolbar-button')).toHaveLength(2);

    await observe(card, 396);
    expect(pill(card)).toBeNull();
    expect(describeSegments(card)).toHaveLength(4);
  });

  it('draws it collapsed before the card has a width, so the first width only gives room back', async () => {
    const card = await mount(REPORTED);
    expect(pill(card)).not.toBeNull();
    expect(switcher(card)).toBeNull();
  });

  it.each([
    ['ltr', 1],
    ['rtl', -1],
  ])(
    'has a pick from its menu slide in from the side its button would be on, reading %s',
    async (reading, way) => {
      const played: Array<string | undefined> = [];
      const original = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');
      Object.defineProperty(Element.prototype, 'animate', {
        configurable: true,
        value(this: Element, [from]: Keyframe[]) {
          if (this.matches('.content-container')) played.push(from.transform as string | undefined);
          return { cancel: () => {} };
        },
      });
      // A pick draws the reset button, which folds the start group and gives the switcher its room.
      const card = await mount({ ...REPORTED, toolbar: { ...REPORTED.toolbar, reset: false } });
      await measure(card, 300);
      const picks: Array<[string, string[]]> = [];
      const entries = rows(card).map((row) => row.dataset.view!);
      const last = 'month';
      for (const entry of [last, entries[1], entries[1], last, entries[0]]) {
        pill(card)!.style.direction = reading;
        await openMenu(card);
        rows(card)
          .find((row) => row.dataset.view === entry)!
          .click();
        await card.updateComplete;
        picks.push([entry, played.splice(0) as string[]]);
      }
      if (original) Object.defineProperty(Element.prototype, 'animate', original);
      else Reflect.deleteProperty(Element.prototype, 'animate');
      const later = [`translateX(${20 * way}px)`];
      const earlier = [`translateX(${-20 * way}px)`];
      expect(picks.map(([, from]) => from)).toEqual([later, earlier, [], later, earlier]);
    },
  );

  it('names the switcher in either form, and the button by the view it holds', async () => {
    const card = await mount(REPORTED);
    await measure(card, 396);
    expect(switcher(card)!.getAttribute('aria-label')).toBe('Layout');

    await measure(card, 350);
    const button = pill(card)!;
    expect(button.tagName).toBe('BUTTON');
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe('Layout: Agenda');
    expect(button.getAttribute('title')).toBe('Layout: Agenda');
    // The selected view's own pictogram, the one its segment draws, and the caret.
    expect(button.querySelector('svg.view-switcher-icon')!.querySelectorAll('rect')).toHaveLength(
      VIEW_PICTOGRAMS.list.length,
    );
    expect(button.querySelector('svg.view-switcher-caret')).not.toBeNull();
    // Still the row's middle part, between the start and end groups.
    expect(
      Array.from(card.shadowRoot!.querySelector('.toolbar-actions')!.children).map(
        (child) => child.classList[0],
      ),
    ).toEqual(['toolbar-start', 'view-switcher-collapsed', 'toolbar-end']);
  });

  it('opens a menu of every view, in the switcher’s order, the selected one marked', async () => {
    const card = await mount(REPORTED);
    await measure(card, 350);
    await openMenu(card);

    expect(menu(card)!.open).toBe(true);
    expect(menu(card)!.getAttribute('aria-label')).toBe('Layout');
    expect(pill(card)!.getAttribute('aria-expanded')).toBe('true');
    expect(
      rows(card).map((row) => [
        row.dataset.view,
        row.textContent!.trim(),
        row.getAttribute('role'),
        row.getAttribute('aria-selected'),
        row.hasAttribute('aria-pressed'),
        row.hasAttribute('autofocus'),
        row.querySelector('.layout-menu-check') !== null,
      ]),
    ).toEqual([
      ['agenda', 'Agenda', 'option', 'true', false, true, true],
      ['time_grid', 'Grid', 'option', 'false', false, false, false],
      ['month', 'Month', 'option', 'false', false, false, false],
      ['year', 'Year', 'option', 'false', false, false, false],
    ]);
    // It picks one value, so it reads as a list of options rather than a group of toggles.
    expect(menu(card)!.querySelector('.layout-menu-list')!.getAttribute('role')).toBe('listbox');
  });

  it('switches to the view picked, closes, and shows that view on the button', async () => {
    const card = await mount(REPORTED);
    await measure(card, 350);
    await openMenu(card);
    rows(card)[1].click();
    await card.updateComplete;

    expect(menu(card)!.open).toBe(false);
    expect(card.requestedView).toBe('grid');
    expect(pill(card)!.dataset.view).toBe('time_grid');
    expect(pill(card)!.getAttribute('aria-label')).toBe('Layout: Grid');
    // A key's pick hands focus back to the button.
    expect(card.shadowRoot!.activeElement).toBe(pill(card));
  });

  it('shows the list a narrow card draws, not the view asked for in its place', async () => {
    const card = await mount({ ...REPORTED, time_grid: { min_days_to_show: 7 } });
    await measure(card, 350);
    await openMenu(card);
    rows(card)[1].click();
    await card.updateComplete;

    expect(drawnView(card)).toBe('list');
    expect(card.requestedView).toBe('grid');
    expect(pill(card)!.dataset.view).toBe('agenda');
    expect(pill(card)!.getAttribute('aria-label')).toBe('Layout: Agenda');
  });

  it("names the button in the card's language", async () => {
    const card = await mount({ ...REPORTED, language: 'de' });
    await measure(card, 350);
    expect(pill(card)!.getAttribute('aria-label')).toBe('Layout: Agenda');
  });

  it('opens nothing while the card is being edited, and shows the configured view', async () => {
    const card = await mount({ ...REPORTED, view: 'grid' }, { flag: 'editMode' });
    await measure(card, 350);
    expect(pill(card)!.dataset.view).toBe('time_grid');
    await openMenu(card);
    expect(menu(card)!.open).toBe(false);
  });

  it('moves between the rows with the arrows, Home and End, wrapping at either end', async () => {
    const card = await mount(REPORTED);
    await measure(card, 350);
    await openMenu(card);
    const key = (from: HTMLElement, name: string) => {
      const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
      from.dispatchEvent(event);
      return event.defaultPrevented;
    };
    const focused = () => (card.shadowRoot!.activeElement as HTMLElement).dataset.view;

    rows(card)[0].focus();
    expect(key(rows(card)[0], 'ArrowDown')).toBe(true);
    expect(focused()).toBe('time_grid');
    key(rows(card)[1], 'End');
    expect(focused()).toBe('year');
    key(rows(card)[3], 'ArrowDown');
    expect(focused()).toBe('agenda');
    key(rows(card)[0], 'ArrowUp');
    expect(focused()).toBe('year');
    key(rows(card)[3], 'Home');
    expect(focused()).toBe('agenda');
    // Every other key keeps its meaning.
    expect(key(rows(card)[0], 'Tab')).toBe(false);
    expect(key(rows(card)[0], 'a')).toBe(false);
  });

  it('hands focus across when the switcher changes form under it', async () => {
    const card = await mount(REPORTED);
    await measure(card, 396);
    segment(card, 'list').focus();

    await observe(card, 395);
    expect(card.shadowRoot!.activeElement).toBe(pill(card));

    await observe(card, 396);
    expect(card.shadowRoot!.activeElement).toBe(segment(card, 'list'));
  });

  it('closes its menu once the switcher draws its segments again', async () => {
    const card = await mount(REPORTED);
    await measure(card, 350);
    await openMenu(card);
    const dialog = menu(card)!;
    expect(dialog.open).toBe(true);

    await measure(card, 396);
    expect(dialog.open).toBe(false);
    expect(pill(card)).toBeNull();
  });
});
