/**
 * The card opened full size in the overlay: what opens it, what it opens on, what it carries in
 * and what it keeps out, how it closes, and the keys inside it.
 *
 * Wednesday, November 18, 2026, 10:00 UTC; Mondays first. Names are invented.
 */
import type { CSSResult } from 'lit';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { choiceKey, writeHidden, writeRaw } from './helpers/device-choice';
import { computesBackground, fakeCanvas } from './helpers/fake-canvas';
import { headingDatePicker, pickHeadingDay } from './helpers/heading-date-picker';
import { pickView } from './helpers/pick-view';
import { memoryStorage } from './memory-storage';
import { spyOnPopovers } from './popover-spy';
import * as Constants from '../src/config/constants';
import { DOCK_MIN_WIDTH } from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import { resolveColumnFit } from '../src/config/view';
import { measureEdges } from '../src/rendering/edge-fade';
import { CardOverlay, MAX_WIDTH, OVERLAY_TAG, type OverlayParams } from '../src/rendering/overlay';
import {
  FADE_IN_EASING,
  FADE_IN_MS,
  GHOST_MS,
  GROW_EASING,
  GROW_FROM,
  GROW_MS,
  shellStyles,
} from '../src/rendering/popover-shell';
import { readChoices } from '../src/utils/card-memory';
import * as EventUtils from '../src/utils/events';
import { dialogsAbove } from '../src/utils/open-dialogs';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  deprecation: vi.fn(),
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

const NOW = new Date('2026-11-18T10:00:00Z');
const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';

interface RawEvent {
  summary: string;
  start: { dateTime: string };
  end: { dateTime: string };
  calendar: string;
}

const timed = (calendar: string, summary: string, date: string, from: string, to: string) => ({
  calendar,
  summary,
  start: { dateTime: `${date}T${from}:00Z` },
  end: { dateTime: `${date}T${to}:00Z` },
});

const EVENTS: RawEvent[] = [
  timed(ANNA, 'Standup', '2026-11-18', '08:00', '08:15'),
  timed(BEN, 'Football', '2026-11-19', '17:30', '19:00'),
  timed(ANNA, 'Dentist', '2026-11-26', '14:00', '15:00'),
];

interface CardUnderTest extends HTMLElement {
  _dayPresses: { date: string; hours: string };
  _day: { readonly dayIsOpen: boolean };
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  preview: boolean;
  overlayFrame?: unknown;
  readonly updateComplete: Promise<boolean>;
  updateEvents(force?: boolean): Promise<void>;
  handleAction(action: Types.ActionConfig): void;
  readonly config: Types.Config;
  fitToWidth(width: number): void;
}

interface OverlayUnderTest extends HTMLElement {
  hass?: Types.Hass;
  showDialog(params: OverlayParams): void;
  closeDialog(): boolean;
  readonly updateComplete: Promise<boolean>;
}

/** Answers no size: the cards are never measured here. */
class SilentResizeObserver {
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function hass(): Types.Hass {
  const state = (id: string, name: string) => ({
    entity_id: id,
    state: 'off',
    attributes: { friendly_name: name, supported_features: 7 },
  });
  return {
    states: { [ANNA]: state(ANNA, 'Anna'), [BEN]: state(BEN, 'Ben') },
    locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
    config: { country: 'DE' },
    themes: { darkMode: false },
    entities: {},
    connection: {
      subscribeMessage: vi.fn((_callback: unknown, message: { type: string }) =>
        message.type === 'calendar/event/subscribe'
          ? Promise.reject({ code: 'unknown_command' })
          : Promise.resolve(() => {}),
      ),
      subscribeEvents: vi.fn().mockResolvedValue(() => {}),
    },
    callWS: vi.fn().mockResolvedValue({}),
    localize: (key: string) => key,
    formatEntityState: (_stateObj: unknown, value?: string) => String(value ?? ''),
    callApi: vi.fn((_method: string, path: string) => {
      const [, id, query] = /^calendars\/([^?]+)\?(.*)$/.exec(path)!;
      const params = new URLSearchParams(query);
      const from = Date.parse(params.get('start')!);
      const to = Date.parse(params.get('end')!);
      return Promise.resolve(
        EVENTS.filter(
          (event) =>
            event.calendar === id &&
            Date.parse(event.start.dateTime) < to &&
            Date.parse(event.end.dateTime) > from,
        ).map(({ calendar: _calendar, ...event }) => ({ ...event })),
      );
    }),
    callService: vi.fn(),
  } as unknown as Types.Hass;
}

const BASE = {
  view: 'list',
  entities: [ANNA, BEN],
  first_day_of_week: 'monday',
  days_to_show: 7,
  title: 'Family',
  toolbar: { show: true, navigation: true, view_switcher: false, legend: 'menu' },
  tap_action: { action: 'overlay' },
};

/** An action a card hands to Home Assistant, told by its name. */
const SCRIPT = (name: string) => ({ action: 'perform-action', perform_action: `script.${name}` });

/** Every dialog a card asked Home Assistant to open. */
let dialogs: Array<{ dialogTag: string; dialogParams: unknown }> = [];
/** The overlay the dialog manager's stand-in made, once it has made one. */
let overlay: OverlayUnderTest | null = null;
/** How many times the overlay said it closed. */
let closed = 0;

/**
 * Home Assistant's dialog manager, as far as `show-dialog` goes: the dialog made once, handed
 * `hass`, shown, and attached.
 */
function manager(event: Event): void {
  const detail = (event as CustomEvent<{ dialogTag: string; dialogParams: OverlayParams }>).detail;
  dialogs.push(detail);
  if (detail.dialogTag !== OVERLAY_TAG) return;
  if (!overlay) {
    overlay = document.createElement(OVERLAY_TAG) as OverlayUnderTest;
    overlay.addEventListener('dialog-closed', () => (closed += 1));
  }
  overlay.hass = (event.target as CardUnderTest).hass;
  overlay.showDialog(detail.dialogParams);
  if (!overlay.isConnected) document.body.appendChild(overlay);
}

/** The card the overlay holds. */
const inner = (): CardUnderTest | null =>
  overlay?.shadowRoot?.querySelector<CardUnderTest>('.frame > *') ?? null;

async function settle(): Promise<void> {
  for (let round = 0; round < 3; round += 1) {
    await vi.advanceTimersByTimeAsync(0);
    await overlay?.updateComplete;
    await inner()?.updateComplete;
  }
}

async function mount(config: Record<string, unknown> = {}): Promise<CardUnderTest> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig({ ...BASE, ...config });
  card.hass = hass();
  document.body.appendChild(card);
  await card.updateEvents(true);
  await card.updateComplete;
  return card;
}

/** Opens the overlay from the card's tap. */
async function open(card: CardUnderTest): Promise<CardUnderTest> {
  card.handleAction(card.config.tap_action);
  await settle();
  return inner()!;
}

const lastParams = (): OverlayParams =>
  dialogs.filter(({ dialogTag }) => dialogTag === OVERLAY_TAG).slice(-1)[0]
    .dialogParams as OverlayParams;

/**
 * A pointer's press on a toolbar button: a click with a count, as a browser fires for a mouse,
 * where a key's click has none.
 */
function pointerClick(button: HTMLElement): void {
  button.dispatchEvent(
    new MouseEvent('click', { bubbles: true, composed: true, detail: 1, clientX: 40, clientY: 20 }),
  );
}

/** The element focus is on, through every shadow root. */
function deepActive(): HTMLElement | null {
  let active = document.activeElement as HTMLElement | null;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement as HTMLElement;
  return active;
}

const originalResizeObserver = globalThis.ResizeObserver;
const activeElement = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, 'activeElement')!;

beforeEach(() => {
  // happy-dom's `ShadowRoot.activeElement` throws while focus is in another shadow tree, where a
  // browser answers null.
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
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.stubGlobal('localStorage', memoryStorage());
  EventUtils.clearPageStore();
  globalThis.ResizeObserver = SilentResizeObserver as unknown as typeof ResizeObserver;
  dialogs = [];
  overlay = null;
  closed = 0;
  document.addEventListener('show-dialog', manager);
});

afterEach(() => {
  Object.defineProperty(ShadowRoot.prototype, 'activeElement', activeElement);
  document.removeEventListener('show-dialog', manager);
  document.body.replaceChildren();
  globalThis.ResizeObserver = originalResizeObserver;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('opening the overlay', () => {
  it('opens the card in Grid, with the toolbar, and the overlay named after the card', async () => {
    const card = await mount();
    const opened = await open(card);

    expect(opened.localName).toBe('calendar-card-pro-dev');
    expect(opened.overlayFrame).toBeDefined();
    expect(opened.config.view).toBe('grid');
    expect(opened.shadowRoot!.querySelector('.grid-container, .grid-view, .time-grid')).not.toBe(
      null,
    );
    expect(overlay!.shadowRoot!.querySelector('dialog')!.getAttribute('aria-label')).toBe('Family');
    expect(overlay!.shadowRoot!.querySelector('dialog')!.open).toBe(true);
    // Nothing on the dashboard's card says it is in an overlay.
    expect(card.overlayFrame).toBeUndefined();
    expect(card.shadowRoot!.querySelector('.close-button')).toBe(null);
  });

  it('fills the overlay rather than taking the card’s own height', async () => {
    const opened = await open(await mount({ max_height: '200px', card_height: '300px' }));
    const card = opened.shadowRoot!.querySelector<HTMLElement>('ha-card')!;
    expect(card.style.getPropertyValue('--calendar-card-content-flex')).toBe('1 1 0');
    expect(card.style.getPropertyValue('height')).toBe('');
    expect(opened.config.max_height).toBe('none');
  });

  it('opens on the date in view, as a layout switch carries it', async () => {
    const card = await mount();
    card
      .shadowRoot!.querySelector<HTMLButtonElement>('.date-navigation-segment:last-child')!
      .click();
    await card.updateComplete;
    const opened = await open(card);

    expect(lastParams().day).toEqual(new Date(2026, 10, 25));
    expect(
      (opened as unknown as { _pages: { pageRequested: string | null } })._pages.pageRequested,
    ).toBe('2026-11-25');
  });

  it('draws the days that fit its width from its first frame, without waiting for it to settle', async () => {
    // A phone's overlay: the card laid out 390 pixels wide. The card's own resize observer stays
    // silent here, as it is until a frame has been laid out.
    const realRect = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.localName === 'calendar-card-pro-dev'
        ? new DOMRect(0, 0, 390, 0)
        : realRect.call(this);
    });
    const opened = await open(await mount());
    const fit = resolveColumnFit('grid', opened.config, 390, null);
    expect(fit.columns).toBeGreaterThan(0);
    expect(fit.columns).toBeLessThan(7);
    expect(opened.shadowRoot!.querySelectorAll('.grid-head > .grid-day-header')).toHaveLength(
      fit.columns,
    );
  });

  it('lists every event of a narrow month’s day and scrolls them, with no "+N more"', async () => {
    // A phone's overlay again, on a busy day: six events on Wednesday, November 18.
    const realRect = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.localName === 'calendar-card-pro-dev'
        ? new DOMRect(0, 0, 390, 0)
        : realRect.call(this);
    });
    const busy = ['09', '10', '11', '12', '13'].map((hour) =>
      timed(BEN, `Meeting ${hour}`, '2026-11-18', `${hour}:00`, `${hour}:30`),
    );
    EVENTS.push(...busy);
    onTestFinished(() => {
      EVENTS.splice(EVENTS.length - busy.length, busy.length);
    });
    const rowsOf = (card: CardUnderTest) =>
      card.shadowRoot!.querySelector<HTMLElement>('.month-day-list > .month-day-list-rows')!;

    const month = { day_list: { scroll: 'off' } };
    const opened = await open(await mount({ overlay: { view: 'month', month } }));
    const rows = rowsOf(opened);
    expect(rows.classList.contains('scrolls')).toBe(true);
    expect(rows.querySelectorAll('td.event')).toHaveLength(6);
    expect(opened.shadowRoot!.querySelector('.month-day-list-more')).toBe(null);
    expect(opened.shadowRoot!.querySelector('.month-day-list-probe')).toBe(null);
    // Its rows open the event, so they take focus and the box does not.
    expect(rows.hasAttribute('tabindex')).toBe(false);

    // Where a tap on an event does nothing, the box takes focus itself, named for its day.
    await overlay!.closeDialog();
    await vi.advanceTimersByTimeAsync(400);
    const still = rowsOf(
      await open(
        await mount({ overlay: { view: 'month', month, event_tap_action: { action: 'none' } } }),
      ),
    );
    expect(still.getAttribute('tabindex')).toBe('0');
    expect(still.getAttribute('role')).toBe('group');
    expect(still.getAttribute('aria-label')).toBe('Wednesday, November 18, 2026');
  });

  it('has the list run on through the days on a phone, unless it is told not to', async () => {
    const realRect = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.localName === 'calendar-card-pro-dev'
        ? new DOMRect(0, 0, 390, 0)
        : realRect.call(this);
    });
    const opened = await open(await mount({ overlay: { view: 'month' } }));
    const root = opened.shadowRoot!;
    expect(root.querySelector('.month-under > .month-side > .month-days')).not.toBeNull();
    expect(root.querySelector('.month-day-list-more')).toBeNull();
  });

  it('lists every row of a narrow month’s day in a list that scrolls, at its top for each day', async () => {
    const realRect = HTMLElement.prototype.getBoundingClientRect;
    vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
      this: HTMLElement,
    ) {
      if (this.localName === 'calendar-card-pro-dev') return new DOMRect(0, 0, 390, 0);
      return realRect.call(this);
    });
    const busy = ['09', '10', '11', '12', '13'].map((hour) =>
      timed(BEN, `Meeting ${hour}`, '2026-11-18', `${hour}:00`, `${hour}:30`),
    );
    EVENTS.push(...busy);
    onTestFinished(() => {
      EVENTS.splice(EVENTS.length - busy.length, busy.length);
    });

    const month = { day_list: { scroll: 'off' } };
    const card = await mount({ overlay: { view: 'month', month } });
    const opened = await open(card);
    expect(opened.hasAttribute('in-overlay')).toBe(true);
    expect(card.hasAttribute('in-overlay')).toBe(false);
    const list = opened.shadowRoot!.querySelector<HTMLElement>('.month-day-list')!;
    const box = list.querySelector<HTMLElement>('.month-day-list-rows.scrolls')!;
    expect(box.querySelectorAll('td.event')).toHaveLength(6);
    // Nothing but its fade says that it goes on.
    expect(list.querySelector('button')).toBeNull();
    for (const [name, value] of Object.entries({ clientHeight: 200, scrollHeight: 400 })) {
      Object.defineProperty(box, name, { value, configurable: true });
    }
    measureEdges(box);
    expect(box.style.getPropertyValue('mask-image')).toContain('calc(100% - 32px)');

    // A finger leaves it running: that ends, or a phone would go on with it in the other day.
    const made: string[] = [];
    new MutationObserver(() => made.push(box.style.overflow)).observe(box, {
      attributeFilter: ['style'],
    });
    const touch = (type: string) => {
      const ev = new Event(type, { bubbles: true });
      box.dispatchEvent(Object.assign(ev, { changedTouches: [{ identifier: 1, target: box }] }));
    };
    touch('touchstart');
    box.scrollTop = 100;
    box.dispatchEvent(new Event('scroll'));
    touch('touchend');
    (opened as unknown as { _month: { selectMonthDay(day: number): void } })._month.selectMonthDay(
      new Date(2026, 10, 19).getTime(),
    );
    await settle();
    expect(box.isConnected).toBe(true);
    expect(box.scrollTop).toBe(0);
    expect(made).toContain('hidden');
  });

  it('opens on its own home from the card’s home', async () => {
    const opened = await open(await mount());
    expect(lastParams().day).toBe(null);
    expect(
      (opened as unknown as { _pages: { pageRequested: string | null } })._pages.pageRequested,
    ).toBe(null);
  });

  it('opens a day inside, and adds on its hours, where the card leaves a day’s tap to its own', async () => {
    for (const card of [{}, { day_tap_action: { action: 'none' } }]) {
      const opened = await open(await mount(card));
      expect(opened.config.day_tap_action).toEqual({ action: 'open-day' });
      expect(opened._dayPresses).toMatchObject({ date: 'open', hours: 'add' });
    }
    const kept = await open(await mount({ overlay: { day_tap_action: { action: 'none' } } }));
    expect(kept.config.day_tap_action).toEqual({ action: 'none' });
  });

  // Real presses and what they send: the resolved options read alike whichever of them wins.
  it.each([
    ['nothing of its own', {}, 'day', 'add'],
    ['none on the card', { day_tap_action: { action: 'none' } }, 'day', 'add'],
    ['the card’s add-event', { day_tap_action: { action: 'add-event' } }, 'day', 'add'],
    ['a tap of its own', { overlay: { tap_action: SCRIPT('own') } }, 'own', 'add'],
    [
      'a tap of its own, and days that open',
      { overlay: { tap_action: SCRIPT('own'), day_tap_action: { action: 'open-day' } } },
      'day',
      'add',
    ],
    ['none of its own', { overlay: { day_tap_action: { action: 'none' } } }, 'card', 'card'],
    [
      'none of its own, and no tap',
      { overlay: { day_tap_action: { action: 'none' }, tap_action: { action: 'none' } } },
      undefined,
      undefined,
    ],
  ])('answers a press on a day and on an hour with %s', async (_name, over, date, hour) => {
    const sent: string[] = [];
    const hear = (ev: Event) =>
      sent.push((ev as CustomEvent).detail.config.tap_action.perform_action.slice(7));
    document.addEventListener('hass-action', hear);
    const press = async (find: (card: CardUnderTest) => Element | undefined) => {
      document.body.replaceChildren();
      overlay = null;
      dialogs = [];
      sent.length = 0;
      const toolbar = { ...BASE.toolbar, overlay: true };
      const card = await mount({ toolbar, tap_action: SCRIPT('card'), ...over });
      pointerClick(card.shadowRoot!.querySelector<HTMLElement>('.overlay-button')!);
      await settle();
      const opened = inner()!;
      const target = find(opened)!;
      expect(target).toBeDefined();
      const at = { bubbles: true, composed: true, cancelable: true, clientX: 5, clientY: 5 };
      const pointer = { ...at, pointerId: 1, isPrimary: true, button: 0, pointerType: 'mouse' };
      target.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: 1 }));
      target.dispatchEvent(new PointerEvent('pointerup', pointer));
      await settle();
      const adds = dialogs.some(({ dialogTag }) => /event-popover/.test(dialogTag));
      return [...sent, ...(opened._day.dayIsOpen ? ['day'] : []), ...(adds ? ['add'] : [])].join();
    };
    try {
      const header = (card: CardUnderTest) =>
        card.shadowRoot!.querySelectorAll('.grid-day-header .column-date-content')[2];
      const hours = (card: CardUnderTest) => card.shadowRoot!.querySelectorAll('.grid-day-body')[2];
      expect(await press(header)).toBe(date ?? '');
      expect(await press(hours)).toBe(hour ?? '');
    } finally {
      document.removeEventListener('hass-action', hear);
    }
  });

  it('opens nothing while the card is being edited', async () => {
    const card = await mount();
    card.preview = true;
    await card.updateComplete;
    card.handleAction(card.config.tap_action);
    await settle();
    expect(dialogs).toEqual([]);
  });
});

/** A pointer's press and release where it started, as a mouse's tap. */
function tap(target: Element, clientX = 0): void {
  for (const type of ['pointerdown', 'pointerup']) {
    const ev = new Event(type, { bubbles: true, composed: true });
    target.dispatchEvent(
      Object.assign(ev, {
        pointerId: 1,
        button: 0,
        isPrimary: true,
        pointerType: 'mouse',
        clientX,
        clientY: 0,
      }),
    );
  }
}

/** The month's cell for a day of November 2026. */
const monthCell = (card: CardUnderTest, day: number): HTMLElement =>
  [...card.shadowRoot!.querySelectorAll<HTMLElement>('.month-day')].find(
    (cell) =>
      (cell as unknown as { calendarCardMonthCell?: number }).calendarCardMonthCell ===
      new Date(2026, 10, day).getTime(),
  )!;

describe('opening on the day pressed', () => {
  it('opens on the day a tap lands on, a month’s day included, where the card’s tap opens it', async () => {
    const card = await mount({ view: 'month' });
    tap(monthCell(card, 24));
    await settle();

    expect(lastParams().day).toEqual(new Date(2026, 10, 24));
    expect(
      (inner() as unknown as { _pages: { pageRequested: string | null } })._pages.pageRequested,
    ).toBe('2026-11-24');
  });

  it('opens in Day where full size is set to one day, and keeps the pressed day through a switch', async () => {
    const card = await mount({
      view: 'month',
      list: { days_to_show: 14 },
      overlay: { view: 'grid', days_to_show: 1 },
    });
    tap(monthCell(card, 26));
    await settle();
    const full = inner()!;
    full.fitToWidth(1200);
    await settle();
    const shown = () =>
      [...full.shadowRoot!.querySelectorAll('[id^="calendar-card-day-"]')].map((head) =>
        head.id.slice('calendar-card-day-'.length),
      );
    expect(shown()).toEqual(['2026-11-26']);
    expect(full.shadowRoot!.textContent).toContain('Dentist');
    const pick = async (view: Types.EffectiveView) => {
      await pickView(full, view);
      await settle();
    };
    // Every other view there shows the days it shows on the card, the pressed one among them.
    await pick('column');
    expect(shown()).toContain('2026-11-26');
    expect(shown().length).toBeGreaterThan(1);
    await pick('month');
    expect(monthCell(full, 26)).toBeTruthy();
    await pick('list');
    expect(full.shadowRoot!.textContent).toContain('Dentist');
    await pick('grid');
    expect(shown()).toEqual(['2026-11-26']);
  });

  it('opens on the day under the pointer from an event’s line a wide month lays across its week', async () => {
    const card = await mount({ view: 'month', event_tap_action: { action: 'none' } });
    // Each day of the month a hundred pixels wide, Monday first: Thursday the 19th from 300.
    for (const cell of card.shadowRoot!.querySelectorAll<HTMLElement>('.month-day')) {
      const day = (cell as unknown as { calendarCardMonthCell: number }).calendarCardMonthCell;
      const column = (new Date(day).getDay() + 6) % 7;
      vi.spyOn(cell, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(column * 100, 0, 100, 100),
      );
    }
    const line = [...card.shadowRoot!.querySelectorAll<HTMLElement>('*')].find(
      (node) => node.children.length === 0 && node.textContent?.includes('Football'),
    )!;
    expect(line.closest('.month-day')).toBe(null);
    tap(line, 350);
    await settle();
    expect(lastParams().day).toEqual(new Date(2026, 10, 19));
  });

  it('opens on the day a list’s day tap lands on', async () => {
    const card = await mount({ show_empty_days: true });
    tap(card.shadowRoot!.querySelectorAll('.day-table')[2]);
    await settle();
    expect(lastParams().day).toEqual(new Date(2026, 10, 20));
  });

  it('leaves a day to the card’s tap where `day_tap_action` says `overlay`, which is nothing on a day', async () => {
    const day_tap_action = { action: 'overlay' };
    const still = await mount({ view: 'month', tap_action: { action: 'none' }, day_tap_action });
    tap(monthCell(still, 27));
    await settle();
    expect(dialogs).toEqual([]);

    document.body.replaceChildren();
    const opening = await mount({ view: 'month', day_tap_action });
    tap(monthCell(opening, 27));
    await settle();
    expect(lastParams().day).toEqual(new Date(2026, 10, 27));
    expect(inner()!.config.day_tap_action).toEqual({ action: 'open-day' });
  });
});

describe('the toolbar’s Open Full Size button', () => {
  it('carries a Narrow Month heading pick and keeps the opener’s weeks in Wide Month', async () => {
    const card = await mount({
      view: 'month',
      start_date: '2026-11-18',
      month: { start: 'week', weeks: 3 },
      overlay: { view: 'month' },
      toolbar: { ...BASE.toolbar, overlay: true },
    });
    card.fitToWidth(320);
    await card.updateComplete;
    expect(card.shadowRoot!.querySelector('.month-narrow')).not.toBeNull();
    const rangeOf = (card: CardUnderTest) =>
      card.shadowRoot!.querySelector('.toolbar-range-text')!.textContent!.trim();
    const range = rangeOf(card);
    pickHeadingDay(card, '2026-11-29');
    await card.updateComplete;
    expect(rangeOf(card)).toBe(range);
    pointerClick(card.shadowRoot!.querySelector<HTMLButtonElement>('.overlay-button')!);
    await settle();
    const opened = inner()!;
    opened.fitToWidth(900);
    await settle();
    expect(rangeOf(opened)).toBe(range);
    expect(headingDatePicker(opened).date).toEqual(new Date(2026, 10, 29));
    expect(
      opened.shadowRoot!.querySelector('.month-day[aria-selected="true"] + .month-date .day')
        ?.textContent,
    ).toBe('29');
  });

  it.each([
    ['list', '2026-11-25', undefined],
    ['month', '2026-11-29', '2026-11-29'],
  ] as const)(
    'in Full Size, carries the picked day only when the layout changes to %s',
    async (view, expected, headingDay) => {
      const card = await mount({
        start_date: '2026-11-18',
        overlay: { view },
        toolbar: { ...BASE.toolbar, overlay: true },
      });
      pickHeadingDay(card, '2026-11-29');
      await card.updateComplete;
      pointerClick(card.shadowRoot!.querySelector<HTMLButtonElement>('.overlay-button')!);
      await settle();
      expect(lastParams().day?.toISOString().slice(0, 10)).toBe(expected);
      expect(lastParams().headingDay?.toISOString().slice(0, 10)).toBe(headingDay);
      if (view === 'month') {
        expect(
          inner()?.shadowRoot?.querySelector('.month-day[aria-selected="true"]'),
        ).not.toBeNull();
      }
    },
  );

  it('in Full Size, carries it into the layout this device last chose there', async () => {
    const config = {
      start_date: '2026-11-18',
      overlay: { view: 'list' as const },
      toolbar: { ...BASE.toolbar, overlay: true },
    };
    writeRaw(choiceKey({ ...BASE, ...config }), 'full.view', 'month');
    const card = await mount(config);
    pickHeadingDay(card, '2026-11-29');
    await card.updateComplete;
    pointerClick(card.shadowRoot!.querySelector<HTMLButtonElement>('.overlay-button')!);
    await settle();
    expect(lastParams().headingDay?.toISOString().slice(0, 10)).toBe('2026-11-29');
    expect(inner()?.shadowRoot?.querySelector('.month-container')).not.toBeNull();
  });

  it('is off until the toolbar asks for it', async () => {
    const card = await mount();
    expect(card.shadowRoot!.querySelector('.overlay-button')).toBe(null);
  });

  it('ends the top row, named in the card’s words, and opens the overlay from where it is', async () => {
    const card = await mount({
      tap_action: { action: 'none' },
      toolbar: { ...BASE.toolbar, overlay: true },
    });
    const button = card.shadowRoot!.querySelector<HTMLButtonElement>(
      '.toolbar-end > .overlay-button',
    )!;
    expect(button.getAttribute('aria-label')).toBe('Open full size');
    expect(button.title).toBe('Open full size');
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
    expect(button.parentElement!.lastElementChild).toBe(button);

    pointerClick(button);
    await settle();
    expect(lastParams().pointer).toBe(true);
    expect(lastParams().from).toMatchObject({ x: 0, y: 0, pointerType: 'mouse' });
    // Close stands in its place inside, where nothing opens another overlay.
    const opened = inner()!;
    expect(opened.shadowRoot!.querySelector('.overlay-button')).toBe(null);
    expect(opened.shadowRoot!.querySelector('.toolbar-end > .close-button')).not.toBe(null);
  });

  it('is named in the card’s language, which Home Assistant has no word for', async () => {
    const card = await mount({ language: 'de', toolbar: { ...BASE.toolbar, overlay: true } });
    expect(card.shadowRoot!.querySelector('.overlay-button')!.getAttribute('aria-label')).toBe(
      'In voller Größe öffnen',
    );
  });

  it('does nothing while the card is being edited', async () => {
    const card = await mount({ toolbar: { ...BASE.toolbar, overlay: true } });
    card.preview = true;
    await card.updateComplete;
    pointerClick(card.shadowRoot!.querySelector<HTMLButtonElement>('.overlay-button')!);
    await settle();
    expect(dialogs).toEqual([]);
  });
});

describe('what comes in and what stays out', () => {
  it('opens an event inside where the card leaves a tap on one to its own, which opened it', async () => {
    const card = await mount({ event_tap_action: { action: 'none' } });
    const tapOn = (root: ShadowRoot, summary: string) => {
      const event = Array.from(root.querySelectorAll<HTMLElement>('.event, .grid-event')).find(
        (el) => el.textContent?.includes(summary),
      )!;
      const leaves = Array.from(event.querySelectorAll('*')).filter((el) =>
        el.textContent?.includes(summary),
      );
      const target = leaves[leaves.length - 1] ?? event;
      for (const type of ['pointerdown', 'pointerup']) {
        target.dispatchEvent(
          Object.assign(new Event(type, { bubbles: true, composed: true }), {
            pointerId: 1,
            button: 0,
            isPrimary: true,
            clientX: 0,
            clientY: 0,
          }),
        );
      }
      target.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    };
    const popovers = spyOnPopovers();
    onTestFinished(popovers.stop);

    // On the card, a tap on an event is a tap on the card, which opens it full size.
    expect(card.shadowRoot!.querySelectorAll('.event-interactive')).toHaveLength(0);
    tapOn(card.shadowRoot!, 'Football');
    await settle();
    const opened = inner()!;
    expect(opened).not.toBe(null);
    expect(popovers.opened).not.toHaveBeenCalled();

    // Inside, the same tap opens the event.
    tapOn(opened.shadowRoot!, 'Football');
    await settle();
    expect(popovers.opened).toHaveBeenCalledTimes(1);
    expect(popovers.opened.mock.calls[0][0].entry?.summary).toBe('Football');
  });

  it('starts with the calendars the card’s legend hides, and changes nothing of what it keeps', async () => {
    const config = { ...BASE, toolbar: { ...BASE.toolbar, view_switcher: true } };
    // Keyed by the configuration in v8's shape, as the card keys it, and by Ben's profile.
    const fingerprint = choiceKey(config);
    writeHidden(fingerprint, ['profile:ben']);
    const card = await mount({ toolbar: config.toolbar });
    const stored = readChoices(fingerprint);
    const opened = await open(card);

    expect(lastParams().hidden).toEqual(['profile:ben']);
    expect(opened.shadowRoot!.textContent).not.toContain('Football');

    // A layout picked inside is the full size's alone, and kept as its own. Unmeasured, the switcher
    // is collapsed, so the pick is made from its menu.
    opened.shadowRoot!.querySelector<HTMLButtonElement>('.view-switcher-pill')!.click();
    await settle();
    opened
      .shadowRoot!.querySelector<HTMLButtonElement>('.layout-menu-row[data-view="month"]')!
      .click();
    await settle();
    expect(opened.shadowRoot!.querySelector('.month-container')).not.toBe(null);
    const { 'full.view': own, ...rest } = readChoices(fingerprint);
    expect([own.value, rest]).toEqual(['month', stored]);
    expect(card.shadowRoot!.querySelector('.month-container')).toBe(null);
  });
});

describe('the calendar filter inside', () => {
  const scope = (card: CardUnderTest) =>
    card.shadowRoot!.querySelector('.legend-menu-scope')?.textContent;

  it('says that it ends with full size, which the card’s own doesn’t', async () => {
    const card = await mount();
    const opened = await open(card);
    expect(scope(opened)).toBe('In this dialog only. Closing full size discards these choices.');
    expect(scope(card)).toBe('Hides calendars in every layout, on this device.');
  });
});

describe('the press that opened it', () => {
  /** A press by `pointerType` on what holds `summary`, or on `ha-card` itself for none. */
  const press = (
    root: ShadowRoot,
    summary: string | null,
    pointerType: string,
    held = false,
  ): Element => {
    let target: Element = root.querySelector('ha-card')!;
    if (summary) {
      const leaves = Array.from(root.querySelectorAll('*')).filter(
        (el) => el.childElementCount === 0 && el.textContent?.includes(summary),
      );
      target = leaves[leaves.length - 1];
    }
    const pointer = (type: string) =>
      target.dispatchEvent(
        Object.assign(new Event(type, { bubbles: true, composed: true, cancelable: true }), {
          pointerId: 1,
          button: 0,
          isPrimary: true,
          pointerType,
          clientX: 5,
          clientY: 5,
        }),
      );
    pointer('pointerdown');
    if (held) vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 1);
    pointer('pointerup');
    return target;
  };

  /**
   * What a browser derives from a lifting finger, sent where it lifted: no press before it, and
   * each counting the tap.
   */
  const derived = (target: Element): boolean[] =>
    ['mousedown', 'mouseup', 'click'].map((type) => {
      const ev = new MouseEvent(type, {
        bubbles: true,
        composed: true,
        cancelable: true,
        detail: 1,
      });
      target.dispatchEvent(ev);
      return ev.defaultPrevented;
    });

  /** The leaf of an event drawn inside the overlay. */
  const leaf = (summary: string) =>
    Array.from(inner()!.shadowRoot!.querySelectorAll('*')).find(
      (el) => el.childElementCount === 0 && el.textContent?.includes(summary),
    )!;

  /** A `touchend` reaching the card, as the lifting finger's does; whether it was refused. */
  const touchend = (card: CardUnderTest): boolean => {
    const ev = new Event('touchend', { bubbles: true, composed: true, cancelable: true });
    card.shadowRoot!.querySelector('ha-card')!.dispatchEvent(ev);
    return ev.defaultPrevented;
  };

  it.each([
    ['tap', 'tap_action', false],
    ['hold', 'hold_action', true],
  ] as const)(
    'refuses the touchend of the finger whose %s opened it, and only that one',
    async (_gesture, action, held) => {
      const card = await mount({
        tap_action: { action: 'none' },
        [action]: { action: 'overlay' },
      });
      expect(touchend(card)).toBe(false);

      press(card.shadowRoot!, null, 'touch', held);
      // A task on, the ripple's own touchend has gone first (`RippleRelease`), which no browser
      // can be told to refuse, so it leaves the finger's to be.
      expect(card.shadowRoot!.querySelector('ha-card > ha-ripple')).not.toBe(null);
      await settle();
      expect(inner()).not.toBe(null);
      expect(touchend(card)).toBe(true);
      // Once: the next touch is the page's again.
      expect(touchend(card)).toBe(false);
    },
  );

  it.each(['mouse', 'pen'])('leaves touchend alone when a %s opened it', async (pointerType) => {
    const card = await mount();
    press(card.shadowRoot!, null, pointerType);
    await settle();
    expect(inner()).not.toBe(null);
    expect(touchend(card)).toBe(false);
  });

  it.each(['touch', 'pen'])(
    'swallows what a %s sends its card as it lifts, which would open the event under it',
    async (pointerType) => {
      const card = await mount();
      const popovers = spyOnPopovers();
      onTestFinished(popovers.stop);
      press(card.shadowRoot!, null, pointerType);
      await settle();
      expect(lastParams().lifted).toBe(true);
      const opened = inner()!;

      const football = leaf('Football');
      expect(derived(football)).toEqual([true, true, true]);
      await settle();
      expect(popovers.opened).not.toHaveBeenCalled();

      // A press of its own is its own, at once.
      press(opened.shadowRoot!, 'Football', pointerType);
      derived(football);
      await settle();
      expect(popovers.opened).toHaveBeenCalledTimes(1);
      expect(popovers.opened.mock.calls[0][0].entry?.summary).toBe('Football');
    },
  );

  it('acts on a click inside once the moment has passed, or when a mouse opened it', async () => {
    const popovers = spyOnPopovers();
    onTestFinished(popovers.stop);

    // A finger, and a click on an event later on.
    const card = await mount();
    press(card.shadowRoot!, null, 'touch');
    await settle();
    await vi.advanceTimersByTimeAsync(GHOST_MS + 1);
    expect(derived(leaf('Football'))).toEqual([false, false, false]);
    await settle();
    expect(popovers.opened).toHaveBeenCalledTimes(1);

    // A mouse, whose click goes where its press began, and the same click at once.
    overlay!.closeDialog();
    await vi.advanceTimersByTimeAsync(400);
    press(card.shadowRoot!, null, 'mouse');
    await settle();
    expect(lastParams().lifted).toBe(false);
    expect(derived(leaf('Football'))).toEqual([false, false, false]);
    await settle();
    expect(popovers.opened).toHaveBeenCalledTimes(2);
  });

  it('answers a key or assistive technology at once, and still swallows what the finger sends', async () => {
    const popovers = spyOnPopovers();
    onTestFinished(popovers.stop);
    const card = await mount();
    press(card.shadowRoot!, null, 'touch');
    await settle();

    // Assistive technology's click, which no pointer made, counts no tap.
    leaf('Football').dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await settle();
    expect(popovers.opened).toHaveBeenCalledTimes(1);
    expect(derived(leaf('Football'))).toEqual([true, true, true]);
    await settle();
    expect(popovers.opened).toHaveBeenCalledTimes(1);

    // A key pressed in it leaves the guard up for what the finger may still owe, and the
    // keyboard's own click goes through.
    overlay!.closeDialog();
    await vi.advanceTimersByTimeAsync(400);
    press(card.shadowRoot!, null, 'touch');
    await settle();
    leaf('Football').dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Shift', bubbles: true, composed: true }),
    );
    expect(derived(leaf('Football'))).toEqual([true, true, true]);
    leaf('Football').dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await settle();
    expect(popovers.opened).toHaveBeenCalledTimes(2);
  });

  it('swallows nothing after the toolbar’s button, whose click came once the finger had lifted', async () => {
    const popovers = spyOnPopovers();
    onTestFinished(popovers.stop);
    const card = await mount({
      tap_action: { action: 'none' },
      toolbar: { ...BASE.toolbar, overlay: true },
    });
    const button = card.shadowRoot!.querySelector<HTMLButtonElement>('.overlay-button')!;
    const tap = new MouseEvent('click', { bubbles: true, composed: true, detail: 1 });
    button.dispatchEvent(Object.assign(tap, { pointerType: 'touch' }));
    await settle();
    expect(lastParams().from).toMatchObject({ pointerType: 'touch' });
    expect(lastParams().lifted).toBe(false);

    expect(derived(leaf('Football'))).toEqual([false, false, false]);
    await settle();
    expect(popovers.opened).toHaveBeenCalledTimes(1);
  });
});

describe('closing the overlay', () => {
  it('closes on Close, named by Home Assistant’s word, and lets its card go', async () => {
    const opened = await open(await mount());
    const close = opened.shadowRoot!.querySelector<HTMLButtonElement>(
      '.toolbar-end .close-button',
    )!;
    expect(close.getAttribute('aria-label')).toBe('Close');

    close.click();
    await settle();
    await vi.advanceTimersByTimeAsync(400);
    await settle();
    expect(closed).toBe(1);
    expect(opened.isConnected).toBe(false);
    expect(overlay!.shadowRoot!.querySelector('dialog')!.open).toBe(false);
  });

  it('has the card on the page say what a write came to once it has closed', async () => {
    const card = await mount();
    const opened = await open(card);
    const heard: Array<[Element, unknown]> = [];
    const listen = (event: Event) =>
      heard.push([event.target as Element, (event as CustomEvent).detail]);
    document.addEventListener('hass-notification', listen);
    onTestFinished(() => document.removeEventListener('hass-notification', listen));
    const say = (message: string) =>
      (opened as unknown as { _notify(notice: { text: string }): void })._notify({
        text: message,
      });
    say('Moved to 11:00');
    opened.shadowRoot!.querySelector<HTMLButtonElement>('.toolbar-end .close-button')!.click();
    await settle();
    await vi.advanceTimersByTimeAsync(400);
    await settle();
    expect(opened.isConnected).toBe(false);
    say('Moved to 12:00');
    expect(heard.map(([, detail]) => detail)).toEqual([
      { message: 'Moved to 11:00' },
      { message: 'Moved to 12:00' },
    ]);
    expect(heard[1][0]).toBe(card);
  });

  it('closes over a page navigated to from inside it, and not for a change on its own', async () => {
    await open(await mount());
    const here = location.href;
    window.dispatchEvent(new CustomEvent('location-changed'));
    await settle();
    expect(closed).toBe(0);
    history.pushState(null, '', '/elsewhere');
    window.dispatchEvent(new CustomEvent('location-changed'));
    history.replaceState(null, '', here);
    await settle();
    expect(closed).toBe(1);
  });

  it('is no entry of Home Assistant’s, but over a dialog of its own', async () => {
    const card = await mount();
    const asked = async (state: object) => {
      history.replaceState(state, '');
      await open(card);
      history.replaceState(null, '');
      return (dialogs[dialogs.length - 1] as unknown as { addHistory: boolean }).addHistory;
    };
    expect(await asked({ from: '/before' })).toBe(false);
    expect(await asked({ dialog: 'ha-more-info-dialog' })).toBe(true);
  });

  it('takes a day opened in it along where the card returns to its start', async () => {
    const card = await mount({ idle_return: { minutes: 5, devices: 'all' } });
    const opened = await open(card);
    (opened as unknown as { _day: { openDay(day: Date): void } })._day.openDay(new Date(NOW));
    await settle();
    // Full size and its day are both levels of the page (`day-history.ts`).
    expect(JSON.stringify(history.state).match(/"id"/g)).toHaveLength(2);
    const steps = vi.spyOn(history, 'go');
    const [above] = dialogsAbove(card);
    expect(above.close()).toBe(true);
    await settle();
    expect([steps.mock.calls, closed, above.isOpen()]).toEqual([[[-2]], 1, false]);
  });

  it('says that it is open to a card that may return, and listens to no typing for any other', async () => {
    const typing = async (over: Record<string, unknown>) => {
      document.body.replaceChildren();
      overlay = null;
      const listens: Array<[EventTarget, string]> = [];
      const listen = CardOverlay.prototype.addEventListener;
      vi.spyOn(CardOverlay.prototype, 'addEventListener').mockImplementation(function (
        this: EventTarget,
        ...args: Parameters<EventTarget['addEventListener']>
      ) {
        listens.push([this, args[0]]);
        return listen.apply(this as CardOverlay, args as never);
      });
      const card = await mount(over);
      await open(card);
      vi.restoreAllMocks();
      const heard = listens.filter(([on, type]) => type === 'input' && on === overlay).length;
      expect(listens.length).toBeGreaterThan(0);
      return [heard, dialogsAbove(card).length];
    };
    expect(await typing({})).toEqual([0, 0]);
    expect(await typing({ idle_return: { minutes: 5 } })).toEqual([0, 0]);
    expect(await typing({ idle_return: { minutes: 5, devices: 'all' } })).toEqual([1, 1]);
  });

  it('closes for `back` inside it, rather than leaving the page', async () => {
    const back = vi.spyOn(window.history, 'back');
    const opened = await open(await mount({ hold_action: { action: 'back' } }));
    opened.handleAction(opened.config.hold_action);
    await settle();
    expect(closed).toBe(1);
    expect(back).not.toHaveBeenCalled();
  });

  it('draws Close at the end of the heading row when the toolbar holds nothing else', async () => {
    const opened = await open(
      await mount({ overlay: { toolbar: { show: false, view_switcher: false } } }),
    );
    expect(opened.shadowRoot!.querySelector('.toolbar-actions')).toBe(null);
    expect(opened.shadowRoot!.querySelector('.toolbar-heading-end > .close-button')).not.toBe(null);
  });

  it('starts focus on Close, ringed, when no pointer opened it', async () => {
    const opened = await open(await mount());
    await settle();
    expect(lastParams().pointer).toBe(false);
    expect(deepActive()).toBe(opened.shadowRoot!.querySelector('.close-button'));
  });

  it('starts focus on the overlay itself after a pointer’s press, which shows no ring', async () => {
    const card = await mount({ toolbar: { ...BASE.toolbar, overlay: true } });
    pointerClick(card.shadowRoot!.querySelector<HTMLButtonElement>('.overlay-button')!);
    await settle();
    const frame = overlay!.shadowRoot!.querySelector<HTMLElement>('.frame')!;
    expect(deepActive()).toBe(frame);
    expect(frame.getAttribute('tabindex')).toBe('-1');
  });
});

describe('keys inside the overlay', () => {
  it('leaves a month’s arrows to the month, which the guard on the page behind hears after it', async () => {
    const opened = await open(await mount({ overlay: { view: 'month' } }));
    const today = [
      ...opened.shadowRoot!.querySelectorAll<HTMLElement>('.month-container [role="gridcell"]'),
    ].find((cell) => cell.getAttribute('aria-label')!.startsWith('Wednesday, November 18'))!;
    today.focus();

    const down = new KeyboardEvent('keydown', {
      key: 'ArrowDown',
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    today.dispatchEvent(down);
    await settle();

    expect(deepActive()?.getAttribute('aria-label')).toMatch(/^Wednesday, November 25/);
  });

  it('keeps Page Down from scrolling the dashboard behind, where nothing inside takes it', async () => {
    const opened = await open(await mount());
    const close = opened.shadowRoot!.querySelector<HTMLElement>('.close-button')!;
    const key = new KeyboardEvent('keydown', {
      key: 'PageDown',
      bubbles: true,
      composed: true,
      cancelable: true,
    });
    close.dispatchEvent(key);
    expect(key.defaultPrevented).toBe(true);
  });
});

describe('how the overlay opens and closes', () => {
  /** Every animation played, as its keyframes and timing. */
  const played = () => {
    const animate = vi.spyOn(HTMLElement.prototype, 'animate');
    onTestFinished(() => animate.mockRestore());
    return () =>
      animate.mock.calls.map(([keyframes, options]) => ({
        keyframes,
        options: options as KeyframeAnimationOptions,
      }));
  };

  /** Opens an overlay by hand, as Home Assistant would, from a press at a point. */
  async function openFrom(from?: { x: number; y: number }): Promise<OverlayUnderTest> {
    const element = document.createElement(OVERLAY_TAG) as OverlayUnderTest;
    element.addEventListener('dialog-closed', () => (closed += 1));
    element.hass = hass();
    element.showDialog({
      cardTag: 'calendar-card-pro-dev',
      language: 'en',
      config: { entities: [ANNA], view: 'grid', toolbar: { show: true } },
      day: null,
      hidden: [],
      label: 'Family',
      from,
      pointer: true,
    });
    document.body.appendChild(element);
    overlay = element;
    await settle();
    return element;
  }

  it('grows out of the press as a popover does, from a tenth of its size, and fades in', async () => {
    const calls = played();
    const element = await openFrom({ x: 120, y: 80 });
    const frame = element.shadowRoot!.querySelector<HTMLElement>('.frame')!;
    // The frame is unmeasured here, at 0, 0, so the press is where it grows from on the frame.
    expect(frame.style.transformOrigin).toBe('120px 80px');
    expect(calls()).toEqual([
      {
        keyframes: [{ transform: 'scale(0.1)' }, { transform: 'scale(1)' }],
        options: { duration: 230, easing: 'cubic-bezier(0.33, 1, 0.68, 1)' },
      },
      {
        keyframes: [{ opacity: 0 }, { opacity: 1 }],
        options: { duration: 180, easing: 'cubic-bezier(0, 0, 0.58, 1)' },
      },
    ]);
  });

  it('is never narrower than the sidebar docks on for an opener with lists, where the screen is as wide as that', () => {
    const sheet = declarations((CardOverlay.styles as CSSResult).cssText);
    const width = (at: string, selector: string) =>
      sheet.find(
        (d) => d.at.join() === at && d.selectors.join() === selector && d.property === 'width',
      )?.value;
    // A card without lists draws 92% of the screen as it always did.
    expect(width('', 'dialog')).toBe(`min(92vw, ${MAX_WIDTH}px)`);
    // One with lists never goes under the floor, in the screens that are not a phone's.
    const rule = width('@media (min-width: 600px) and (min-height: 500px)', 'dialog[data-docks]')!;
    expect(rule.replace(/\s+/g, ' ')).toBe(
      `min( max(92vw, ${DOCK_MIN_WIDTH}px, var(--overlay-dock-width, 0px)), 100vw, max(${MAX_WIDTH}px, var(--overlay-dock-width, 0px)) )`,
    );
    const widthAt = (vw: number, dock = 0) =>
      Math.min(Math.max(vw * 0.92, DOCK_MIN_WIDTH, dock), vw, Math.max(MAX_WIDTH, dock));
    // An opener that docked its sidebar at 1,120px stays that wide on a 1,120px screen, which
    // 92% of it, 1,030px, is not; on a narrower one it is the screen.
    expect(widthAt(1120)).toBe(1030.4);
    expect(widthAt(1120, 1120)).toBe(1120);
    expect(widthAt(1000, 1120)).toBe(1000);
    for (const vw of [720, 747, 783, 800])
      expect(widthAt(vw)).toBeGreaterThanOrEqual(DOCK_MIN_WIDTH);
    expect(widthAt(1000)).toBe(920);
    expect(widthAt(2400)).toBe(MAX_WIDTH);
  });

  it('fills the screen edge to edge where `size: screen` asks, as on a phone, and not otherwise', async () => {
    const panel = await open(await mount());
    expect(lastParams().screen).toBeUndefined();
    expect(overlay!.shadowRoot!.querySelector('dialog')!.hasAttribute('data-screen')).toBe(false);
    expect('size' in panel.config).toBe(false);

    document.body.replaceChildren();
    overlay = null;
    const screen = await open(await mount({ overlay: { size: 'screen', view: 'month' } }));
    expect(lastParams().screen).toBe(true);
    expect(overlay!.shadowRoot!.querySelector('dialog')!.hasAttribute('data-screen')).toBe(true);
    // The size is the overlay's; its card takes the rest of the block.
    expect('size' in screen.config).toBe(false);
    expect(screen.config.view).toBe('month');

    // The phone's declarations, on any screen, after the rule for an opener with lists.
    const sheet = declarations((CardOverlay.styles as CSSResult).cssText);
    const PHONE = '@media (max-width: 599.98px), (max-height: 499.98px)';
    const of = (at: string, selector: string) =>
      sheet
        .filter((d) => d.at.join() === at && d.selectors.join() === selector)
        .map(({ property, value }) => [property, value]);
    expect(of('', 'dialog[data-screen]')).toEqual(of(PHONE, 'dialog'));
    expect(of('', 'dialog[data-screen] .frame')).toEqual(of(PHONE, '.frame'));
    expect(of('', 'dialog[data-screen] .frame')).toContainEqual(['border-radius', '0']);
    const docks = sheet.find((d) => d.selectors.join() === 'dialog[data-docks]')!;
    const fills = sheet.find(
      (d) => d.selectors.join() === 'dialog[data-screen]' && d.property === 'width',
    )!;
    expect(fills.value).toBe('100vw');
    expect(fills.index).toBeGreaterThan(docks.index);
  });

  it('is solid from edge to edge under a theme that makes its cards see-through (backlog item 928)', async () => {
    fakeCanvas();
    let background = 'rgba(0, 0, 0, 0)';
    computesBackground(
      (element) => element.classList.contains('frame'),
      () => ({ background, page: 'rgb(1, 2, 3)' }),
    );
    const element = await openFrom();
    const frame = element.shadowRoot!.querySelector<HTMLElement>('.frame')!;
    // On the frame itself, so no edge of it is left out.
    expect(frame.style.backgroundColor).toBe('rgb(1, 2, 3)');

    // Another theme while it is open: an opaque one leaves the window to the stylesheet.
    background = 'rgb(255, 255, 255)';
    element.hass = { ...element.hass!, themes: { darkMode: false } } as Types.Hass;
    await vi.waitFor(() => expect(frame.style.backgroundColor).toBe(''));
  });

  it('marks the dialog of an opener with lists, and no other', async () => {
    const without = await openFrom();
    expect(without.shadowRoot!.querySelector('dialog')!.hasAttribute('data-docks')).toBe(false);
    document.body.replaceChildren();
    const element = document.createElement(OVERLAY_TAG) as OverlayUnderTest;
    element.hass = hass();
    element.showDialog({
      cardTag: 'calendar-card-pro-dev',
      language: 'en',
      config: { entities: [ANNA], view: 'month' },
      day: null,
      hidden: [],
      label: 'Family',
      pointer: true,
      todos: { sidebarOpen: true },
    } as unknown as OverlayParams);
    document.body.appendChild(element);
    overlay = element;
    await settle();
    expect(element.shadowRoot!.querySelector('dialog')!.hasAttribute('data-docks')).toBe(true);
  });

  it("carries the opener's docked width to the dialog, and nothing without one", async () => {
    const open = async (extra: Record<string, unknown>) => {
      document.body.replaceChildren();
      const element = document.createElement(OVERLAY_TAG) as OverlayUnderTest;
      element.hass = hass();
      element.showDialog({
        cardTag: 'calendar-card-pro-dev',
        language: 'en',
        config: { entities: [ANNA], view: 'month' },
        day: null,
        hidden: [],
        label: 'Family',
        pointer: true,
        todos: { sidebarOpen: true },
        ...extra,
      } as unknown as OverlayParams);
      document.body.appendChild(element);
      overlay = element;
      await settle();
      return element.shadowRoot!.querySelector('dialog')!;
    };
    expect((await open({ dockWidth: 1119.2 })).style.getPropertyValue('--overlay-dock-width')).toBe(
      '1120px',
    );
    expect((await open({})).style.getPropertyValue('--overlay-dock-width')).toBe('');
  });

  it('opens exactly as the popovers do', () => {
    const popover = shellStyles.cssText;
    expect(popover).toContain(`pop-grow ${GROW_MS}ms ${GROW_EASING}`);
    expect(popover).toContain(`pop-fade ${FADE_IN_MS}ms ${FADE_IN_EASING}`);
    expect(popover).toMatch(
      new RegExp(
        `@keyframes pop-grow\\s*\\{\\s*from\\s*\\{\\s*transform:\\s*scale\\(${GROW_FROM}\\)`,
      ),
    );
  });

  it('grows out of its middle where nothing says where it was opened from', async () => {
    await openFrom();
    expect(overlay!.shadowRoot!.querySelector<HTMLElement>('.frame')!.style.transformOrigin).toBe(
      'center',
    );
  });

  it('shrinks back toward the press and fades as it closes, as a popover does', async () => {
    const element = await openFrom({ x: 120, y: 80 });
    const calls = played();
    element.closeDialog();
    await settle();
    expect(calls().slice(0, 2)).toEqual([
      {
        keyframes: [{ transform: 'scale(1)' }, { transform: 'scale(0.15)' }],
        options: { duration: 180, easing: 'cubic-bezier(0.37, 0, 0.63, 1)', fill: 'forwards' },
      },
      {
        keyframes: [{ opacity: '1' }, { opacity: 0 }],
        options: { duration: 180, easing: 'ease', fill: 'forwards' },
      },
    ]);
    expect(element.shadowRoot!.querySelector<HTMLElement>('.frame')!.style.transformOrigin).toBe(
      '120px 80px',
    );
    await vi.advanceTimersByTimeAsync(400);
    expect(closed).toBe(1);
  });

  it('plays nothing where the system asks for less motion', async () => {
    const matchMedia = window.matchMedia;
    window.matchMedia = ((query: string) =>
      ({ matches: query.includes('reduce'), media: query }) as MediaQueryList) as typeof matchMedia;
    onTestFinished(() => {
      window.matchMedia = matchMedia;
    });
    const calls = played();
    const element = await openFrom({ x: 120, y: 80 });
    element.closeDialog();
    await settle();
    expect(calls()).toEqual([]);
    expect(element.shadowRoot!.querySelector('dialog')!.open).toBe(false);
  });
});
