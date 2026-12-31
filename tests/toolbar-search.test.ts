/**
 * Searching from the toolbar, on the real card: the magnifier, the year-wide load behind the
 * panel and when it is asked again, what a term finds as the card's own rows draw it, and what a
 * pick does: page the card to the day and ring the event there.
 *
 * The toolbar defaults to hidden, so every DOM gate built from default config sees no magnifier
 * and no search at all, although `search` defaults to on inside a shown toolbar (backlog item
 * 182); every case here turns the toolbar on and names `search` as well. The pure half (the
 * window, folding, order, cap and ring identity) is `search.test.ts`; the panel alone is
 * `search-panel.test.ts`; how the magnifier costs the switcher's words and never folds is pinned
 * beside the other buttons' fold in `toolbar-buttons.test.ts`.
 *
 * Home Assistant's dialog manager is played by a stand-in that does what it does with
 * `show-dialog`: makes the panel once, hands it `hass`, calls `showDialog` and attaches it. Fetches
 * answer from a fixed set of events per calendar, overlapping the window asked for, as Home
 * Assistant's calendar API does.
 */

import { render } from 'lit';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { buildConfig } from './fixtures';
import { CHOICES_KEY, choiceKey, writeHidden } from './helpers/device-choice';
import { drawnText } from './helpers/drawn-text';
import { pickHeadingDay } from './helpers/heading-date-picker';
import { templateConnection } from './helpers/template-connection';
import { withoutComments } from './helpers/without-comments';
import { homeAssistantFiles, installPolyfill, removePolyfill } from './intl-polyfill';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import * as CalendarChanges from '../src/interaction/calendar-changes';
import { DAY_PANEL_TAG, type DayPanelParams } from '../src/rendering/day-panel';
import { SEARCH_PANEL_TAG, type SearchPanelParams } from '../src/rendering/search-panel';
import { forgetIntlFormats } from '../src/translations/intl-locales';
import * as EventUtils from '../src/utils/events';
import * as LiveCalendars from '../src/utils/live-calendars';
import * as Logger from '../src/utils/logger';
import type * as Search from '../src/utils/search';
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

/** Wednesday, June 17, 2026, mid-morning; the unit project runs on UTC. */
const NOW = new Date(Date.UTC(2026, 5, 17, 10, 0));

const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';

/** The year-wide window, as the load asks Home Assistant for it from NOW. */
const WIDE = 'start=2025-06-17T00:00:00.000Z&end=2027-06-18T00:00:00.000Z';

interface RawEvent {
  summary: string;
  start: { dateTime?: string; date?: string };
  end: { dateTime?: string; date?: string };
  location?: string;
  description?: string;
  uid?: string;
}

const timed = (start: string, end: string, summary: string, extra: Partial<RawEvent> = {}) => ({
  summary,
  start: { dateTime: start },
  end: { dateTime: end },
  ...extra,
});

/** What each calendar holds. Names are invented. */
let calendars: Record<string, RawEvent[]>;

function defaultCalendars(): Record<string, RawEvent[]> {
  return {
    [ANNA]: [
      timed('2026-06-18T07:00:00Z', '2026-06-18T08:00:00Z', 'Swim', { uid: 'swim-1' }),
      timed('2026-12-08T15:30:00Z', '2026-12-08T16:00:00Z', 'Dentist check-up', {
        uid: 'dentist-1',
        location: 'Dental Clinic, 12 High Street, Germany',
      }),
      timed('2026-01-10T09:00:00Z', '2026-01-10T10:00:00Z', 'Dentist cleaning', {
        uid: 'dentist-0',
      }),
      // Outside the year either side: never found.
      timed('2025-03-01T09:00:00Z', '2025-03-01T10:00:00Z', 'Dentist long ago'),
      timed('2027-08-01T09:00:00Z', '2027-08-01T10:00:00Z', 'Dentist far ahead'),
    ],
    [BEN]: [
      timed('2026-09-02T16:00:00Z', '2026-09-02T17:00:00Z', 'Piano', {
        uid: 'piano-1',
        description: 'Bring the sheet music for the recital',
      }),
    ],
  };
}

/** Calendars whose year-wide request fails, and requests held until a test lets them answer. */
const failing = new Set<string>();
/** Calendars whose pages fail to load, the year-wide window apart. */
const failingPages = new Set<string>();
let holdWide = false;
const held: Array<() => void> = [];
/** Months whose page requests are held: a page that has not loaded yet. */
const heldMonths = new Set<string>();

const callApi = vi.fn(async (_method: string, path: string) => {
  const [, id, query] = /^calendars\/([^?]+)\?(.*)$/.exec(path)!;
  const params = new URLSearchParams(query);
  const start = Date.parse(params.get('start')!);
  const end = Date.parse(params.get('end')!);
  const wide = query === WIDE;
  if (wide && holdWide) await new Promise<void>((resolve) => held.push(resolve));
  if (!wide && heldMonths.has(params.get('start')!.slice(0, 7))) {
    await new Promise<void>((resolve) => held.push(resolve));
  }
  if ((wide ? failing : failingPages).has(id)) throw new Error(`${id} is down`);
  const at = (point: RawEvent['start']) => Date.parse(point.dateTime ?? `${point.date}T00:00:00Z`);
  return (calendars[id] ?? []).filter((e) => at(e.start) < end && at(e.end) > start);
});

/** The calendars asked for the year-wide window, in the order asked. */
function wideRequests(): string[] {
  return callApi.mock.calls
    .map(([, path]) => path)
    .filter((path) => path.endsWith(`?${WIDE}`))
    .map((path) => path.slice('calendars/'.length, path.indexOf('?')));
}

const STRINGS: Record<string, string> = {
  'ui.common.search': 'Search',
  'ui.common.close': 'Close',
  'ui.common.refresh': 'Refresh',
  'ui.components.calendar.today': 'Today',
  'ui.components.calendar.event_retrieval_error': 'Could not retrieve events for calendars',
};

function hass(localize: (key: string) => string = (key) => STRINGS[key] ?? '') {
  return {
    states: Object.fromEntries(
      [
        [ANNA, 'Anna'],
        [BEN, 'Ben'],
      ].map(([id, name]) => [
        id,
        { entity_id: id, state: 'off', attributes: { supported_features: 7, friendly_name: name } },
      ]),
    ),
    locale: { language: 'en' },
    callApi,
    localize,
  };
}

interface CardUnderTest extends HTMLElement {
  setConfig(config: unknown): void;
  hass?: unknown;
  preview: boolean;
  editMode: boolean;
  hidden: boolean;
  readonly updateComplete: Promise<boolean>;
}

interface PanelUnderTest extends HTMLElement {
  hass?: unknown;
  showDialog(params: SearchPanelParams): void;
  closeDialog(): boolean;
  readonly updateComplete: Promise<boolean>;
}

const SEARCH_ON: Types.ToolbarConfig = { show: true, search: true };

function configFor(overrides: Partial<Types.Config> = {}, toolbar = SEARCH_ON): Types.Config {
  return buildConfig({ entities: [ANNA, BEN], days_to_show: 7, toolbar, ...overrides });
}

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

/** Let the loads, and the renders after them, finish. */
async function settle(card: CardUnderTest): Promise<void> {
  for (let round = 0; round < 6; round += 1) {
    await new Promise((resolve) => setImmediate(resolve));
    await card.updateComplete;
  }
}

/** Deliver a width the way the browser does, and let the settle delay run. */
async function measure(card: CardUnderTest, width: number): Promise<void> {
  const observer = RecordingResizeObserver.instances.find(({ observed }) =>
    observed.includes(card),
  )!;
  observer.callback([{ contentRect: { width } }]);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle(card);
}

async function mount(
  config: Types.Config,
  options: {
    flag?: 'preview' | 'editMode';
    localize?: (key: string) => string;
    width?: number;
    hass?: unknown;
  } = {},
): Promise<CardUnderTest> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig(config);
  if (options.flag) card[options.flag] = true;
  card.hass = options.hass ?? hass(options.localize);
  document.body.appendChild(card);
  await settle(card);
  await measure(card, options.width ?? 784);
  return card;
}

const root = (card: CardUnderTest): ShadowRoot => card.shadowRoot!;

function magnifier(card: CardUnderTest): HTMLButtonElement | null {
  return root(card).querySelector<HTMLButtonElement>('.search-button');
}

/** The controls in one group of the action row, in order, each by its first two classes. */
function controls(card: CardUnderTest, group: '.toolbar-start' | '.toolbar-end'): string[] {
  return Array.from(root(card).querySelectorAll(`.toolbar-actions > ${group} > *`)).map((element) =>
    element.className.split(' ').slice(0, 2).join(' '),
  );
}

/** The element focus is on, through every shadow root. */
function deepActive(): HTMLElement | null {
  let active = document.activeElement as HTMLElement | null;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement as HTMLElement;
  return active;
}

/**
 * Home Assistant's dialog manager, as far as `show-dialog` goes: one panel, made once, handed
 * `hass` and shown; and, as Home Assistant does, the element focus was on when it opened noted,
 * and focused again a frame after the panel says it has closed.
 */
const manager = {
  requests: [] as SearchPanelParams[],
  returnFocusTo: [] as Array<HTMLElement | null>,
  panel: null as PanelUnderTest | null,
  listener(event: Event): void {
    const detail = (event as CustomEvent<{ dialogTag: string; dialogParams: SearchPanelParams }>)
      .detail;
    if (detail?.dialogTag !== SEARCH_PANEL_TAG) return;
    manager.requests.push(detail.dialogParams);
    const target = deepActive();
    manager.returnFocusTo.push(target);
    if (!manager.panel) {
      const panel = document.createElement(SEARCH_PANEL_TAG) as PanelUnderTest;
      panel.addEventListener('dialog-closed', () => {
        const returnTo = manager.returnFocusTo[manager.returnFocusTo.length - 1];
        deepActive()?.blur();
        requestAnimationFrame(() => setTimeout(() => returnTo?.focus()));
      });
      manager.panel = panel;
    }
    manager.panel.hass = (event.target as CardUnderTest).hass;
    manager.panel.showDialog(detail.dialogParams);
    if (!manager.panel.isConnected) document.body.appendChild(manager.panel);
  },
};

/** The last panel's source: the card's search, as the panel reads it. */
function source(): SearchPanelParams['source'] {
  return manager.requests[manager.requests.length - 1].source;
}

/** Press the magnifier, and let the panel open and the load answer. */
async function openSearch(card: CardUnderTest): Promise<PanelUnderTest> {
  magnifier(card)!.click();
  await settle(card);
  await manager.panel?.updateComplete;
  return manager.panel!;
}

function isOpen(): boolean {
  return manager.panel?.shadowRoot?.querySelector('dialog')?.open === true;
}

/** Close the panel as Escape does, and let it play its way out and focus come back. */
async function closeSearch(card: CardUnderTest): Promise<void> {
  manager.panel!.closeDialog();
  await afterClose(card);
}

/**
 * Let the card's update run, then a closing panel play its way out and the card's two frames
 * after it pass.
 */
async function afterClose(card: CardUnderTest): Promise<void> {
  await settle(card);
  vi.advanceTimersByTime(400);
  await settle(card);
  for (let frame = 0; frame < 3; frame += 1) {
    vi.advanceTimersToNextFrame();
    vi.advanceTimersByTime(1);
    await settle(card);
  }
}

/** What a term finds, as `[title, day]` per row in the order drawn. */
function found(term: string): Array<[string, string]> {
  return source()
    .find(term)
    .groups.flatMap((group) => group.hits.map(({ row }): [string, string] => [row.title, row.day]));
}

/** The hit for the event with `title` among what `term` finds: its row, and what is marked. */
function hitFor(term: string, title: string): Search.SearchHit {
  const hit = source()
    .find(term)
    .groups.flatMap((group) => group.hits)
    .find(({ row }) => row.title === title);
  if (!hit) throw new Error(`"${term}" does not find "${title}"`);
  return hit;
}

function rowFor(term: string, title: string): Search.SearchRow {
  const row = source()
    .find(term)
    .groups.flatMap((group) => group.hits.map((hit) => hit.row))
    .find((candidate) => candidate.title === title);
  if (!row) throw new Error(`no row "${title}" for "${term}"`);
  return row;
}

/** The ringed element's text, or null. */
function ringed(card: CardUnderTest): string | null {
  const ring = root(card).querySelector('.search-ring');
  return ring ? drawnText(ring) : null;
}

/** The element focused in the card, if focus is in it. */
function focused(card: CardUnderTest): Element | null {
  return root(card).activeElement;
}

/** The month the toolbar names. */
/**
 * The day opened, as the card says it: the heading names its month and year, and the events area
 * the date in full (spec B §8.1, §8.5).
 */
function openedDay(card: CardUnderTest): [string, string | undefined] {
  const label = root(card).querySelector('.content-container')?.getAttribute('aria-label') ?? '';
  return [month(card), label.match(/\w+, \w+ \d+, \d{4}$/)?.[0]];
}

function month(card: CardUnderTest): string {
  return root(card).querySelector('.toolbar-month-text')!.textContent!.trim();
}

/** Press the date navigation's previous, home or next button. */
async function navigate(card: CardUnderTest, which: 'previous' | 'home' | 'next'): Promise<void> {
  root(card)
    .querySelectorAll<HTMLButtonElement>('.date-navigation-segment')
    [{ previous: 0, home: 1, next: 2 }[which]].click();
  await settle(card);
}

/** Pick a day in the date picker, through the heading dialog. */
async function pickDay(card: CardUnderTest, day: string): Promise<void> {
  pickHeadingDay(card, day);
  await settle(card);
}

/** Type a term into the open panel. */
async function typeTerm(term: string): Promise<HTMLInputElement> {
  const field = manager.panel!.shadowRoot!.querySelector<HTMLInputElement>('input')!;
  field.value = term;
  field.dispatchEvent(new Event('input'));
  await manager.panel!.updateComplete;
  return field;
}

/** Type a term into the open panel, move to a result, and pick it with Enter. */
async function pickWithKeyboard(card: CardUnderTest, term: string, downs = 1): Promise<void> {
  const field = manager.panel!.shadowRoot!.querySelector<HTMLInputElement>('input')!;
  field.value = term;
  field.dispatchEvent(new Event('input'));
  await manager.panel!.updateComplete;
  for (let press = 0; press < downs; press += 1) {
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await manager.panel!.updateComplete;
  }
  field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  await settle(card);
}

/** The results the open panel draws, by their accessible names. */
function drawnResults(): string[] {
  return Array.from(manager.panel!.shadowRoot!.querySelectorAll('[role="option"]')).map(
    (option) => option.getAttribute('aria-label') ?? '',
  );
}

const originalResizeObserver = globalThis.ResizeObserver;

/**
 * happy-dom's `ShadowRoot.activeElement` throws while focus is in another shadow tree, here the
 * panel's field, where a browser answers null; the card reads it as its toolbar is planned.
 */
const activeElement = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, 'activeElement')!;

beforeEach(() => {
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
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'Date', 'requestAnimationFrame', 'cancelAnimationFrame'],
  });
  vi.setSystemTime(NOW);
  calendars = defaultCalendars();
  failing.clear();
  failingPages.clear();
  holdWide = false;
  held.length = 0;
  heldMonths.clear();
  callApi.mockClear();
  document.body.innerHTML = '';
  localStorage.clear();
  EventUtils.clearPageStore();
  RecordingResizeObserver.instances = [];
  globalThis.ResizeObserver = RecordingResizeObserver as unknown as typeof ResizeObserver;
  manager.requests = [];
  manager.returnFocusTo = [];
  manager.panel = null;
  document.addEventListener('show-dialog', manager.listener);
});

afterEach(() => {
  Object.defineProperty(ShadowRoot.prototype, 'activeElement', activeElement);
  document.removeEventListener('show-dialog', manager.listener);
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  globalThis.ResizeObserver = originalResizeObserver;
  vi.useRealTimers();
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});

//-----------------------------------------------------------------------------
// THE MAGNIFIER
//-----------------------------------------------------------------------------

describe('the magnifier', () => {
  it('is last in the row, after refresh, named by Home Assistant’s word for search', async () => {
    const card = await mount(configFor());

    expect(controls(card, '.toolbar-end')).toEqual([
      'toolbar-button refresh-button',
      'toolbar-button search-button',
    ]);
    const button = magnifier(card)!;
    expect(button.getAttribute('type')).toBe('button');
    expect(button.getAttribute('aria-label')).toBe('Search');
    expect(button.getAttribute('title')).toBe('Search');
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
  });

  it('is named in English for assistive technology alone where Home Assistant has no word', async () => {
    const card = await mount(configFor(), { localize: () => '' });

    expect(magnifier(card)!.getAttribute('aria-label')).toBe('Search');
    expect(magnifier(card)!.hasAttribute('title')).toBe(false);
  });

  it('is drawn by default once the toolbar shows, but not without the date navigation a pick needs', async () => {
    // On by default (backlog item 182): a toolbar that pages has search unless it says otherwise.
    const byDefault = await mount(configFor({}, { show: true }));
    expect(magnifier(byDefault)).not.toBeNull();

    const off = await mount(configFor({}, { show: true, search: false }));
    expect(magnifier(off)).toBeNull();

    const defaultNoNavigation = await mount(configFor({}, { show: true, navigation: false }));
    expect(magnifier(defaultNoNavigation)).toBeNull();

    const noNavigation = await mount(
      configFor({}, { show: true, search: true, navigation: false }),
    );
    expect(magnifier(noNavigation)).toBeNull();

    const hiddenToolbar = await mount(configFor({}, { show: false, search: true }));
    expect(magnifier(hiddenToolbar)).toBeNull();
  });

  it('is drawn while the card is being edited, and opens nothing there', async () => {
    for (const flag of ['editMode', 'preview'] as const) {
      const card = await mount(configFor(), { flag });
      expect(magnifier(card)).not.toBeNull();

      magnifier(card)!.click();
      await settle(card);

      expect(manager.requests).toEqual([]);
      expect(wideRequests()).toEqual([]);
    }
  });
});

//-----------------------------------------------------------------------------
// OPENING
//-----------------------------------------------------------------------------

describe('opening the panel', () => {
  it('asks Home Assistant’s dialog manager for it below the magnifier, which takes focus first', async () => {
    const card = await mount(configFor({ past_event_opacity: 40 }));
    const events: Array<{ dialogTag: string; dialogImport: () => Promise<unknown> }> = [];
    card.addEventListener('show-dialog', (event) =>
      events.push((event as CustomEvent).detail as (typeof events)[number]),
    );

    await openSearch(card);

    expect(events.map(({ dialogTag }) => dialogTag)).toEqual([SEARCH_PANEL_TAG]);
    await events[0].dialogImport();
    expect(customElements.get(SEARCH_PANEL_TAG)).toBeDefined();
    const params = manager.requests[0];
    expect({
      below: params.anchor?.below,
      hang: params.hang,
      dark: params.dark,
      language: params.language,
      pastOpacity: params.pastOpacity,
    }).toEqual({ below: true, hang: 'left', dark: false, language: 'en', pastOpacity: 0.4 });
    expect(isOpen()).toBe(true);
  });

  it('opens once: a second press while it is open asks for nothing more', async () => {
    const card = await mount(configFor());
    await openSearch(card);

    magnifier(card)!.click();
    await settle(card);

    expect(manager.requests).toHaveLength(1);
    expect(wideRequests()).toEqual([ANNA, BEN]);
  });

  it('puts focus on the magnifier as it opens, so focus comes back to it when it closes', async () => {
    const card = await mount(configFor());
    await openSearch(card);
    expect(manager.returnFocusTo).toEqual([magnifier(card)]);
    expect(deepActive()).toBe(manager.panel!.shadowRoot!.querySelector('input'));

    await closeSearch(card);

    expect(isOpen()).toBe(false);
    expect(focused(card)).toBe(magnifier(card));
  });

  it('puts focus on the magnifier for a key press as for a pointer’s', async () => {
    const card = await mount(configFor());
    const button = magnifier(card)!;
    button.dispatchEvent(
      new MouseEvent('click', { bubbles: true, composed: true, detail: 1, clientX: 5, clientY: 5 }),
    );
    await settle(card);

    expect(manager.returnFocusTo).toEqual([button]);
    expect(manager.requests[0].anchor?.pointerType).toBe('mouse');
  });
});

//-----------------------------------------------------------------------------
// THE YEAR-WIDE LOAD
//-----------------------------------------------------------------------------

describe('the year-wide load', () => {
  it('asks each calendar once, a year back and a year ahead, without a live subscription', async () => {
    const card = await mount(
      configFor({
        entities: [ANNA, BEN, { entity: ANNA, event_type: 'all_day' }],
      } as Partial<Types.Config>),
    );
    const lease = vi.spyOn(LiveCalendars, 'lease');

    await openSearch(card);

    expect(wideRequests()).toEqual([ANNA, BEN]);
    expect(lease).not.toHaveBeenCalled();
  });

  it('is kept for the next opening, and typing asks nothing', async () => {
    const card = await mount(configFor());
    await openSearch(card);
    found('d');
    found('dentist');
    await closeSearch(card);

    await openSearch(card);
    found('swim');

    expect(wideRequests()).toEqual([ANNA, BEN]);
  });

  it('is asked again after a calendar is written to', async () => {
    const card = await mount(configFor());
    await openSearch(card);
    await closeSearch(card);

    EventUtils.advanceWriteGeneration();
    await openSearch(card);

    expect(wideRequests()).toEqual([ANNA, BEN, ANNA, BEN]);
  });

  it('is asked again after a calendar it covers changes live', async () => {
    const card = await mount(configFor());
    const changes = vi.spyOn(LiveCalendars, 'eventChanges').mockReturnValue(4);
    await openSearch(card);
    await closeSearch(card);
    expect(new Set(changes.mock.calls.flatMap(([ids]) => [...ids]))).toEqual(new Set([ANNA, BEN]));

    changes.mockReturnValue(5);
    await openSearch(card);

    expect(wideRequests()).toEqual([ANNA, BEN, ANNA, BEN]);
  });

  it('is asked again once the card’s refresh interval has passed, and not before', async () => {
    const card = await mount(configFor({ refresh_interval: 30 }));
    await openSearch(card);
    await closeSearch(card);

    vi.setSystemTime(NOW.getTime() + 29 * 60_000);
    await openSearch(card);
    await closeSearch(card);
    expect(wideRequests()).toEqual([ANNA, BEN]);

    vi.setSystemTime(NOW.getTime() + 30 * 60_000 + 1_000);
    await openSearch(card);
    expect(wideRequests()).toEqual([ANNA, BEN, ANNA, BEN]);
  });

  it('is asked again on a new day, for that day’s year either side', async () => {
    const card = await mount(configFor({ refresh_interval: 24 * 60 }));
    await openSearch(card);
    await closeSearch(card);

    vi.setSystemTime(Date.UTC(2026, 5, 18, 0, 0, 1));
    await openSearch(card);

    const paths = callApi.mock.calls.map(([, path]) => path);
    expect(paths).toContain(
      `calendars/${ANNA}?start=2025-06-18T00:00:00.000Z&end=2027-06-19T00:00:00.000Z`,
    );
  });

  it('is asked again when the card’s calendars change', async () => {
    const card = await mount(configFor());
    await openSearch(card);
    await closeSearch(card);

    card.setConfig(configFor({ entities: [ANNA] } as Partial<Types.Config>));
    await settle(card);
    await openSearch(card);

    expect(wideRequests()).toEqual([ANNA, BEN, ANNA]);
  });

  it('names a calendar that could not be loaded, and asks it alone again at the next opening', async () => {
    failing.add(BEN);
    const card = await mount(configFor());
    const panel = await openSearch(card);

    expect(source().failed).toEqual(['Ben']);
    expect(panel.shadowRoot!.querySelector('.note.error')!.textContent).toBe(
      'Could not retrieve events for calendars: Ben',
    );
    // Its year is not searched: the card's own days are not all of it.
    expect(found('piano')).toEqual([]);
    await closeSearch(card);

    failing.clear();
    await openSearch(card);

    expect(wideRequests()).toEqual([ANNA, BEN, BEN]);
    expect(source().failed).toEqual([]);
    expect(found('piano')).toEqual([['Piano', '2026-09-02']]);
  });

  it('waits for the calendars alone, with a to-do list listed among them', async () => {
    // A to-do list is skipped by every load (`EventUtils.calendarEntityIds`), so search must not
    // wait for its answer: it would load for ever, never say a term found nothing, and never ask
    // a failed calendar again.
    vi.spyOn(Logger, 'error').mockImplementation(() => undefined);
    failing.add(BEN);
    const card = await mount(configFor({ entities: [ANNA, BEN, 'todo.shopping'] }));
    const panel = await openSearch(card);

    expect(source().loading).toBe(false);
    expect(source().failed).toEqual(['Ben']);
    // The field's spinner, which a term shows while anything is still loading.
    await typeTerm('nothing like it');
    expect(panel.shadowRoot!.querySelector('.field-mark > .field-wait')).toBeNull();
    await closeSearch(card);

    failing.clear();
    await openSearch(card);

    expect(wideRequests()).toEqual([ANNA, BEN, BEN]);
    expect(source().loading).toBe(false);
    expect(source().failed).toEqual([]);
  });

  it('finds what the card already holds until a calendar answers', async () => {
    holdWide = true;
    const card = await mount(configFor());
    await openSearch(card);

    expect(source().loading).toBe(true);
    expect(found('swim')).toEqual([['Swim', '2026-06-18']]);
    expect(found('dentist')).toEqual([]);

    held.splice(0).forEach((answer) => answer());
    await settle(card);

    expect(source().loading).toBe(false);
    expect(found('dentist')).toEqual([
      ['Dentist check-up', '2026-12-08'],
      ['Dentist cleaning', '2026-01-10'],
    ]);
  });
});

//-----------------------------------------------------------------------------
// WHAT IT FINDS
//-----------------------------------------------------------------------------

describe('what a term finds', () => {
  it('is every event of the year either side, upcoming first, never one outside it', async () => {
    const card = await mount(configFor());
    await openSearch(card);

    expect(found('dentist')).toEqual([
      ['Dentist check-up', '2026-12-08'],
      ['Dentist cleaning', '2026-01-10'],
    ]);
  });

  it('spans the whole year whatever days a layout’s own block shows', async () => {
    const card = await mount(configFor({ list: { days_to_show: 3 } } as Partial<Types.Config>));
    await openSearch(card);

    expect(found('dentist')).toEqual([
      ['Dentist check-up', '2026-12-08'],
      ['Dentist cleaning', '2026-01-10'],
    ]);
  });

  it('includes the past whatever show_past_events says, since a search spans its own days', async () => {
    const card = await mount(configFor({ show_past_events: false }));
    await openSearch(card);

    expect(found('cleaning')).toEqual([['Dentist cleaning', '2026-01-10']]);
  });

  it('draws the location as the rows do, its country removed, and marks a match only there', async () => {
    const card = await mount(
      configFor({
        show_location: true,
        show_description: true,
        remove_location_country: true,
      } as Partial<Types.Config>),
    );
    await openSearch(card);

    const row = rowFor('high street', 'Dentist check-up');
    expect(row.location).toBe('Dental Clinic, 12 High Street');
    expect(hitFor('high street', 'Dentist check-up').location).toEqual([18, 29]);
    // The popover shows the country, so a search finds it there, with nothing in the row to mark.
    expect(found('germany')).toEqual([['Dentist check-up', '2026-12-08']]);
    expect(hitFor('germany', 'Dentist check-up').location).toBeUndefined();
    expect(found('recital')).toEqual([['Piano', '2026-09-02']]);
  });

  it('finds a location and a description the card does not draw, as the popover shows them', async () => {
    const card = await mount(
      configFor({ show_location: false, show_description: false } as Partial<Types.Config>),
    );
    await openSearch(card);

    expect(found('high street')).toEqual([['Dentist check-up', '2026-12-08']]);
    expect(found('recital')).toEqual([['Piano', '2026-09-02']]);
    // Nothing drawn, so nothing to mark.
    expect(rowFor('high street', 'Dentist check-up').location).toBe('');
    expect(hitFor('high street', 'Dentist check-up').location).toBeUndefined();
  });

  it('finds a hidden location as the calendar’s replacement writes it', async () => {
    const card = await mount(
      configFor({
        entities: [
          {
            entity: ANNA,
            show_location: false,
            replace_field: 'location',
            replace_pattern: 'Dental Clinic',
            replace_with: 'Smile Studio',
          },
          BEN,
        ],
      } as Partial<Types.Config>),
    );
    await openSearch(card);

    expect(found('smile studio')).toEqual([['Dentist check-up', '2026-12-08']]);
    expect(found('dental clinic')).toEqual([]);
  });

  it('finds every location of a merged row, one its calendar keeps off the rows included', async () => {
    const review = (location: string, uid: string) =>
      timed('2026-06-20T09:00:00Z', '2026-06-20T10:00:00Z', 'Review', { uid, location });
    calendars[ANNA].push(review('Hall A', 'review-a'));
    calendars[BEN].push(review('Hall B', 'review-b'));
    const card = await mount(
      configFor({
        show_location: true,
        filter_duplicates: 'merge_locations',
        entities: [ANNA, { entity: BEN, show_location: false }],
      } as Partial<Types.Config>),
    );
    await openSearch(card);

    expect(rowFor('review', 'Review').location).toBe('Hall A');
    expect(found('hall b')).toEqual([['Review', '2026-06-20']]);
  });

  it('never finds a private calendar’s location or description, drawn or not', async () => {
    const card = await mount(
      configFor({
        show_location: true,
        show_description: true,
        entities: [
          { entity: ANNA, private: true },
          { entity: BEN, private: true },
        ],
      } as Partial<Types.Config>),
    );
    await openSearch(card);

    expect(found('high street')).toEqual([]);
    expect(found('recital')).toEqual([]);
    // Control: the same card finds both once the calendars are not private.
    await closeSearch(card);
    card.remove();
    manager.panel = null;
    const open = await mount(configFor({ show_location: false, show_description: false }));
    await openSearch(open);
    expect(found('high street')).toHaveLength(1);
    expect(found('recital')).toHaveLength(1);
  });

  it('reads a title with the calendar’s replacements made, as its rows draw it', async () => {
    const card = await mount(
      configFor({
        entities: [{ entity: ANNA, replace_pattern: 'Dentist', replace_with: 'Teeth' }, BEN],
      } as Partial<Types.Config>),
    );
    await openSearch(card);

    expect(found('dentist')).toEqual([]);
    expect(found('teeth')).toEqual([
      ['Teeth check-up', '2026-12-08'],
      ['Teeth cleaning', '2026-01-10'],
    ]);
  });

  it('leaves out what the card is set up not to show', async () => {
    const card = await mount(
      configFor({
        entities: [{ entity: ANNA, blocklist: 'cleaning' }, BEN],
      } as Partial<Types.Config>),
    );
    await openSearch(card);

    expect(found('dentist')).toEqual([['Dentist check-up', '2026-12-08']]);
  });

  it('leaves out an event that starts outside the hours a calendar keeps', async () => {
    const card = await mount(
      configFor({
        entities: [{ entity: ANNA, starts_after: '12:00' }, BEN],
      } as Partial<Types.Config>),
    );
    await openSearch(card);

    // The check-up starts at 15:30 and the cleaning at 09:00.
    expect(found('dentist')).toEqual([['Dentist check-up', '2026-12-08']]);
  });

  it('leaves out a calendar the filter hides', async () => {
    const card = await mount(configFor({}, { ...SEARCH_ON, legend: 'chips' }));
    // Ben's calendar's profile, named for its object id.
    root(card)
      .querySelector<HTMLButtonElement>('.legend-chip[data-calendar="profile:ben"]')!
      .click();
    await settle(card);
    await openSearch(card);

    expect(found('piano')).toEqual([]);
    expect(found('dentist')).toHaveLength(2);
  });

  it('updates the displayed results when another tab hides a calendar without refetching', async () => {
    const config = configFor({}, { ...SEARCH_ON, legend: 'chips' });
    const card = await mount(config);
    const panel = await openSearch(card);
    const input = await typeTerm('piano');
    expect(drawnResults()).toHaveLength(1);
    const before = wideRequests();

    // Keyed by the configuration in v8's shape, as the card keys it, and by Ben's profile.
    const fingerprint = choiceKey(config);
    writeHidden(fingerprint, ['profile:ben']);
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: CHOICES_KEY,
        newValue: localStorage.getItem(CHOICES_KEY),
        storageArea: localStorage,
      }),
    );
    await settle(card);
    await panel.updateComplete;

    expect(input.value).toBe('piano');
    expect(drawnResults()).toEqual([]);
    expect(wideRequests()).toEqual(before);
  });

  it('repaints an open result when a calendar color template changes without refetching', async () => {
    const net = templateConnection();
    const template = '{{ states("sensor.event_color") }}';
    const card = await mount(
      configFor({
        accent_color: 'gray',
        entities: [ANNA, { entity: BEN, accent_color: template }],
      }),
      { hass: { ...hass(), connection: net.connection } },
    );
    const panel = await openSearch(card);
    const input = await typeTerm('piano');
    const ink = () =>
      panel
        .shadowRoot!.querySelector<HTMLElement>('.result')
        ?.style.getPropertyValue('--event-color');
    expect(ink()).toBe('gray');
    const requests = callApi.mock.calls.length;

    expect(net.requests.map((request) => request.template)).toEqual([template]);
    net.requests[0].push({ result: 'purple' });
    await settle(card);
    await panel.updateComplete;

    expect(ink()).toBe('purple');
    expect(input.value).toBe('piano');
    expect(callApi).toHaveBeenCalledTimes(requests);
  });

  it('finds an event two calendars share once, as filter_duplicates draws it', async () => {
    const shared = timed('2026-10-01T09:00:00Z', '2026-10-01T10:00:00Z', 'Parents evening', {
      uid: 'school-1',
    });
    calendars[ANNA].push(shared);
    calendars[BEN].push(shared);

    const apart = await mount(configFor());
    await openSearch(apart);
    expect(found('parents')).toHaveLength(2);
    await closeSearch(apart);
    apart.remove();
    manager.panel = null;

    const once = await mount(configFor({ filter_duplicates: true }));
    await openSearch(once);
    expect(found('parents')).toEqual([['Parents evening', '2026-10-01']]);
  });

  it('finds a merged event by what a later day alone draws, and names every calendar there', async () => {
    // Saturday to Monday in both calendars, drawn a row a day; Ben's copy is drawn on weekdays
    // alone, so Monday's row is the merged one, listing both halls and both calendars.
    for (const [id, hall] of [
      [ANNA, 'Hall A'],
      [BEN, 'Hall B'],
    ] as const) {
      calendars[id].push(
        timed('2026-06-20T15:00:00Z', '2026-06-22T11:00:00Z', 'Conference', {
          uid: 'conference-1',
          location: hall,
        }),
      );
    }
    const card = await mount(
      configFor({
        entities: [ANNA, { entity: BEN, days_of_week: 'weekdays' }],
        filter_duplicates: 'merge_locations',
        split_multiday_events: true,
        duplicate_accent_color: '#3f51b5',
      } as Partial<Types.Config>),
    );
    await openSearch(card);

    const rows = source()
      .find('conference')
      .groups.flatMap((group) => group.hits.map((hit) => hit.row));
    expect(rows.map(({ day, location, calendar }) => [day, location, calendar])).toEqual([
      ['2026-06-20', 'Hall A', 'Anna'],
      ['2026-06-22', 'Hall A · Hall B', 'Anna, Ben'],
    ]);
    expect(new Set(rows.map(({ id }) => id)).size).toBe(2);
    // Each is dated by the event it is, and only Monday's takes the merged accent.
    expect(rows.map(({ dayText }) => dayText)).toEqual([rows[0].dayText, rows[0].dayText]);
    expect(rows[1].color).not.toBe(rows[0].color);
    expect(found('hall b')).toEqual([['Conference', '2026-06-22']]);
  });

  it('lists each copy of an event a calendar listed twice draws twice, the keyboard reaching both', async () => {
    const card = await mount(
      configFor({ entities: [ANNA, { entity: ANNA }, BEN] } as Partial<Types.Config>),
    );
    const panel = await openSearch(card);

    expect(found('check-up')).toEqual([
      ['Dentist check-up', '2026-12-08'],
      ['Dentist check-up', '2026-12-08'],
    ]);
    const ids = source()
      .find('check-up')
      .groups.flatMap((group) => group.hits.map((hit) => hit.row.id));
    expect(new Set(ids).size).toBe(2);

    const field = panel.shadowRoot!.querySelector<HTMLInputElement>('input')!;
    field.value = 'check-up';
    field.dispatchEvent(new Event('input'));
    await panel.updateComplete;
    const active: Array<string | null> = [];
    for (let press = 0; press < 3; press += 1) {
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      await panel.updateComplete;
      active.push(field.getAttribute('aria-activedescendant'));
    }
    expect(active).toEqual(['search-option-0', 'search-option-1', 'search-option-0']);
  });

  it('finds in grid view only what the grid draws, inside the hours it shows', async () => {
    calendars[BEN].push(
      timed('2026-06-20T19:00:00Z', '2026-06-20T20:00:00Z', 'Evening choir', { uid: 'g-1' }),
      timed('2026-06-20T09:00:00Z', '2026-06-20T10:00:00Z', 'Morning run', { uid: 'g-2' }),
      // Across midnight, outside the hours on both of its days.
      timed('2026-06-20T23:00:00Z', '2026-06-21T06:00:00Z', 'Night shift', { uid: 'g-3' }),
      // Across midnight, inside them on its first day only.
      timed('2026-06-21T21:00:00Z', '2026-06-22T01:00:00Z', 'Late concert', { uid: 'g-4' }),
      // Across midnight, inside them on its second day only, which the grid draws as a day of
      // its own.
      timed('2026-06-22T23:00:00Z', '2026-06-23T19:00:00Z', 'Overnight drive', { uid: 'g-5' }),
      // Inside them, at a place the grid does not show unless its block asks it to, and found
      // there all the same, as the popover shows it.
      timed('2026-06-23T19:30:00Z', '2026-06-23T20:30:00Z', 'Quiz night', {
        uid: 'g-6',
        location: 'Harbor tavern',
      }),
    );
    const terms = ['choir', 'run', 'shift', 'concert', 'drive', 'harbor'];
    const config = {
      time_grid: { start_time: '18:00', end_time: '22:00' },
    } as Partial<Types.Config>;

    // Where the hours scroll through the whole day, each is there to go to.
    for (const [scroll, counts] of [
      ['off', [1, 0, 0, 1, 1, 1]],
      ['auto', [1, 1, 1, 1, 1, 1]],
    ] as const) {
      const grid = await mount(configFor({ ...config, view: 'grid', scroll }), { width: 1100 });
      expect((grid as unknown as { effectiveView: string }).effectiveView).toBe('grid');
      await openSearch(grid);
      expect(terms.map((term) => found(term).length)).toEqual(counts);
      await closeSearch(grid);
      grid.remove();
      manager.panel = null;
    }

    const list = await mount(configFor({ ...config, view: 'list' }));
    await openSearch(list);
    expect(terms.map((term) => found(term).length)).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it('tells apart two multi-day events that share a title and times, each found by its own words', async () => {
    calendars[ANNA].push(
      timed('2026-06-20T15:00:00Z', '2026-06-22T11:00:00Z', 'Conference', {
        uid: 'conf-a',
        location: 'Hall A',
      }),
      timed('2026-06-20T15:00:00Z', '2026-06-22T11:00:00Z', 'Conference', {
        uid: 'conf-b',
        location: 'Hall B',
      }),
    );
    for (const view of ['list', 'grid'] as const) {
      // The grid hides locations by default; drawn, each result shows its own.
      const card = await mount(
        configFor({
          view,
          split_multiday_events: true,
          show_location: true,
          time_grid: { show_location: true },
        } as Partial<Types.Config>),
        { width: 1100 },
      );
      await openSearch(card);

      expect(
        source()
          .find('conference')
          .groups.flatMap((group) => group.hits.map(({ row }) => row.location)),
      ).toEqual(['Hall A', 'Hall B']);
      expect(found('hall b')).toEqual([['Conference', '2026-06-20']]);
      await closeSearch(card);
      card.remove();
      manager.panel = null;
    }
  });

  it('names each result’s calendar and writes its day and time as the card does', async () => {
    const card = await mount(configFor());
    await openSearch(card);

    const row = rowFor('dentist', 'Dentist check-up');
    expect({
      calendar: row.calendar,
      dayText: row.dayText,
      timeText: row.timeText,
      month: row.month,
    }).toEqual({
      calendar: 'Anna',
      dayText: 'Tue, Dec 8',
      timeText: '3:30 PM - 4:00 PM',
      month: 'December 2026',
    });
  });
});

//-----------------------------------------------------------------------------
// PICKING
//-----------------------------------------------------------------------------

describe('picking a result', () => {
  it.each(['grid', 'column'] as const)(
    'rings and focuses the first drawn day in %s when the event starts on a hidden day',
    async (view) => {
      const overnight = view === 'grid';
      calendars[ANNA] = [
        overnight
          ? timed('2026-06-21T22:30:00Z', '2026-06-22T09:00:00Z', 'Retreat')
          : { summary: 'Retreat', start: { date: '2026-06-20' }, end: { date: '2026-06-24' } },
      ];
      const card = await mount(
        configFor({
          view,
          start_date: 'start_of_week',
          first_day_of_week: 'monday',
          entities: overnight ? [ANNA] : [{ entity: ANNA, days_of_week: 'weekdays' }],
          scroll: 'off',
          time_grid: { start_time: '07:00', end_time: '22:00' },
          event_tap_action: { action: 'details' },
        }),
        { width: 1500 },
      );
      await openSearch(card);
      const row = rowFor('retreat', 'Retreat');
      const date = new Date(row.start).toISOString().slice(0, 10);
      expect(date).toBe(overnight ? '2026-06-21' : '2026-06-20');
      await pickWithKeyboard(card, 'retreat');
      await afterClose(card);

      expect(row.day).toBe('2026-06-22');
      expect(ringed(card)).toContain('Retreat');
      expect(focused(card)?.closest('.search-ring')).not.toBeNull();
    },
  );

  it('recognizes Grid home when narrowing brings it to the open page', async () => {
    calendars[ANNA].push(timed('2026-06-17T08:00:00Z', '2026-06-17T09:00:00Z', 'Standup'));
    const card = await mount(
      configFor({
        view: 'grid',
        start_date: 'start_of_week',
        first_day_of_week: 'monday',
        time_grid: { min_day_width: 100, show_past_events: false },
      }),
      { width: 900 },
    );
    // A layout switch can open Grid on a date inside its home week.
    (card as unknown as { _pages: { goToPage(day: Date): void } })._pages.goToPage(
      new Date('2026-06-17T00:00:00Z'),
    );
    await settle(card);
    expect(root(card).querySelector('.grid-container')!.textContent).toContain('Standup');

    await measure(card, 380);
    expect(root(card).querySelector('.grid-container')!.textContent).not.toContain('Standup');
  });

  it('opens the wide Month overflow panel on the first day that draws the result', async () => {
    const allDay = (summary: string, start: string, end: string): RawEvent => ({
      summary,
      start: { date: start },
      end: { date: end },
    });
    calendars[ANNA] = [
      ...['Alpha', 'Beta', 'Gamma', 'Delta'].map((title) =>
        allDay(title, '2026-06-22', '2026-06-25'),
      ),
      allDay('Retreat', '2026-06-20', '2026-06-24'),
    ];
    const card = await mount(
      configFor({
        view: 'month',
        entities: [{ entity: ANNA, days_of_week: 'weekdays' }],
        event_tap_action: { action: 'details' },
      }),
      { width: 1500 },
    );
    const requested = vi.fn();
    card.addEventListener('show-dialog', (event) => {
      const { dialogTag, dialogParams } = (
        event as CustomEvent<{ dialogTag: string; dialogParams: DayPanelParams }>
      ).detail;
      if (dialogTag === DAY_PANEL_TAG) requested(dialogParams.title, dialogParams.focusRinged);
    });
    await openSearch(card);
    await pickWithKeyboard(card, 'retreat');
    await afterClose(card);

    expect(requested.mock.calls).toEqual([['Monday, June 22, 2026', true]]);
  });

  it('reveals an ongoing event inside the search window without changing its dates', async () => {
    calendars[ANNA] = [
      { summary: 'Retreat', start: { date: '2025-06-16' }, end: { date: '2025-06-19' } },
    ];
    const card = await mount(configFor({ event_tap_action: { action: 'details' } }));
    await openSearch(card);
    const row = rowFor('retreat', 'Retreat');
    expect([row.start, row.end, row.day]).toEqual([
      Date.parse('2025-06-16'),
      Date.parse('2025-06-19'),
      '2025-06-17',
    ]);
    await pickWithKeyboard(card, 'retreat');
    await afterClose(card);

    expect(ringed(card)).toContain('Retreat');
    expect(focused(card)?.closest('.search-ring')).not.toBeNull();
  });

  it.each([
    ['list', 'td.event.search-ring'],
    ['column', '.column-events > .event.search-ring'],
    ['grid', '.grid-event.search-ring'],
  ] as const)(
    'pages the card in %s view to the day, and rings the event there',
    async (view, ring) => {
      const card = await mount(
        configFor({ view, event_tap_action: { action: 'details' } } as Partial<Types.Config>),
        { width: 1100 },
      );
      expect((card as unknown as { effectiveView: string }).effectiveView).toBe(view);
      await openSearch(card);

      await pickWithKeyboard(card, 'check');
      await afterClose(card);

      expect(isOpen()).toBe(false);
      expect(root(card).querySelector('.toolbar-month-text')!.textContent!.trim()).toBe(
        'December 2026',
      );
      expect(ringed(card)).toContain('Dentist check-up');
      expect(root(card).querySelectorAll('.search-ring')).toHaveLength(1);
      expect(root(card).querySelector(ring)).not.toBeNull();
    },
  );

  it.each([
    ['already loaded as the panel closes', false],
    ['loaded once the panel has gone', true],
  ])(
    'lands on the event in a crammed grid, which starts the new page first, its page %s (backlog item 725)',
    async (_, late) => {
      const card = await mount(
        configFor({
          view: 'grid',
          time_grid: { min_days_fallback: 'cramp', min_days_to_show: 7 },
          event_tap_action: { action: 'details' },
        } as Partial<Types.Config>),
        { width: 300 },
      );
      expect(root(card).querySelector('ha-card')!.classList.contains('days-scroll')).toBe(true);
      const area = root(card).querySelector<HTMLElement>('.content-container')!;
      Object.defineProperties(area, { clientWidth: { value: 300 }, scrollWidth: { value: 1000 } });
      area.scrollLeft = 650;
      // Where the browser would scroll the ringed event to, along a page started at its first day.
      const scrolledFrom: number[] = [];
      vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function (
        this: HTMLElement,
      ) {
        if (!this.classList.contains('search-ring')) return;
        scrolledFrom.push(area.scrollLeft);
        area.scrollLeft = 420;
      });

      // Held, the page is drawn, and its event ringed and scrolled to, in one update.
      if (late) ['2026-11', '2026-12'].forEach((held) => heldMonths.add(held));
      await openSearch(card);
      await pickWithKeyboard(card, 'check');
      await afterClose(card);
      if (late) expect(scrolledFrom).toEqual([]);
      held.splice(0).forEach((answer) => answer());
      await settle(card);

      expect(month(card)).toBe('December 2026');
      expect(ringed(card)).toContain('Dentist check-up');
      expect(scrolledFrom).toEqual([0]);
      expect(area.scrollLeft).toBe(420);
    },
  );

  it.each([
    ['already loaded as the panel closes', false],
    ['loaded once the panel has gone', true],
  ])(
    'lands on the event in a list whose lanes scroll, which starts the new page first, its page %s (backlog item 728)',
    async (_, late) => {
      const card = await mount(
        configFor({
          view: 'list',
          lanes: true,
          event_tap_action: { action: 'details' },
        } as Partial<Types.Config>),
        { width: 300 },
      );
      expect(root(card).querySelector('ha-card')!.classList.contains('lanes-scroll')).toBe(true);
      const area = root(card).querySelector<HTMLElement>('.content-container')!;
      Object.defineProperties(area, { clientWidth: { value: 300 }, scrollWidth: { value: 600 } });
      area.scrollLeft = 300;
      // Where the browser would scroll the ringed event to, along a page started at its first lane.
      const scrolledFrom: number[] = [];
      vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function (
        this: HTMLElement,
      ) {
        if (!this.classList.contains('search-ring')) return;
        scrolledFrom.push(area.scrollLeft);
        area.scrollLeft = 140;
      });

      if (late) ['2026-11', '2026-12'].forEach((held) => heldMonths.add(held));
      await openSearch(card);
      await pickWithKeyboard(card, 'check');
      await afterClose(card);
      if (late) {
        // The outgoing page waits as the user left it.
        expect(scrolledFrom).toEqual([]);
        expect(area.scrollLeft).toBe(300);
      }
      held.splice(0).forEach((answer) => answer());
      await settle(card);

      expect(month(card)).toBe('December 2026');
      expect(ringed(card)).toContain('Dentist check-up');
      expect(root(card).querySelector('.lane-matrix .search-ring')).not.toBeNull();
      expect(scrolledFrom).toEqual([0]);
      expect(area.scrollLeft).toBe(140);
    },
  );

  it('moves focus to the ringed event once the panel has gone, then lets the ring go', async () => {
    const card = await mount(configFor({ event_tap_action: { action: 'details' } }));
    await openSearch(card);
    await pickWithKeyboard(card, 'check');

    await afterClose(card);

    const ring = root(card).querySelector('.search-ring')!;
    const target = focused(card) as HTMLElement;
    expect(ring.contains(target) || ring === target).toBe(true);
    expect(target.matches('[role="button"][tabindex]')).toBe(true);

    vi.advanceTimersByTime(Constants.TIMING.SEARCH_RING);
    await settle(card);
    expect(ringed(card)).toBeNull();
    expect(focused(card)).toBe(target);
  });

  it('leaves focus on the magnifier where the event is no target of its own', async () => {
    const card = await mount(configFor({ event_tap_action: { action: 'none' } }));
    await openSearch(card);
    await pickWithKeyboard(card, 'check');
    await afterClose(card);

    expect(ringed(card)).toContain('Dentist check-up');
    expect(focused(card)).toBe(magnifier(card));
  });

  it('rings for two seconds from when it is drawn, by a class alone, nothing else changing', async () => {
    const card = await mount(configFor());
    await openSearch(card);
    await pickWithKeyboard(card, 'check');
    const ring = root(card).querySelector('.search-ring')!;
    expect(ring).not.toBeNull();
    // Each class list by its tokens: removing a class rewrites the attribute's spacing.
    const markup = () =>
      withoutComments(root(card).querySelector('.content-container')!).innerHTML.replace(
        /class="([^"]*)"/g,
        (_, list: string) =>
          `class="${list
            .split(/\s+/)
            .filter((name) => name && name !== 'search-ring')
            .join(' ')}"`,
      );

    await afterClose(card);
    const drawn = markup();
    for (let elapsed = 0; elapsed < Constants.TIMING.SEARCH_RING - 500; elapsed += 250) {
      vi.advanceTimersByTime(250);
      await settle(card);
    }
    expect(ring.classList.contains('search-ring')).toBe(true);

    vi.advanceTimersByTime(500);
    await settle(card);
    expect(ring.isConnected).toBe(true);
    expect(ring.classList.contains('search-ring')).toBe(false);
    expect(markup()).toBe(drawn);
  });

  describe('a timed event in grid view', () => {
    async function pickOverlap(term: string): Promise<CardUnderTest> {
      calendars[ANNA].push(
        timed('2026-12-08T15:45:00Z', '2026-12-08T16:30:00Z', 'Overlap check', { uid: 'o-1' }),
      );
      const card = await mount(
        configFor({
          view: 'grid',
          time_grid: { max_simultaneous_events: 1 },
          event_tap_action: { action: 'details' },
        } as Partial<Types.Config>),
        { width: 1100 },
      );
      await openSearch(card);
      await pickWithKeyboard(card, term);
      await afterClose(card);
      return card;
    }

    it('rings the block the column places', async () => {
      const card = await pickOverlap('Dentist check');
      expect(ringed(card)).toContain('Dentist check-up');
      expect(root(card).querySelector('.grid-event.search-ring')).not.toBeNull();
    });

    it('lists the day in its Day Panel for an event only the "+N" strip stands for', async () => {
      const asked: string[] = [];
      document.addEventListener('show-dialog', (event) =>
        asked.push((event as CustomEvent).detail.dialogTag),
      );
      const card = await pickOverlap('Overlap check');
      expect(root(card).querySelector('.grid-event-overflow, .grid-overflow')).not.toBeNull();
      expect(ringed(card)).toBeNull();
      expect(asked[asked.length - 1]).toBe('calendar-card-pro-dev-day');
      expect(root(card).querySelector('.day-way-back')).toBeNull();
    });
  });

  describe('an all-day event in grid view', () => {
    const allDay = (summary: string, uid: string): RawEvent => ({
      summary,
      uid,
      start: { date: '2026-12-08' },
      end: { date: '2026-12-09' },
    });

    async function pickHoliday(term: string): Promise<CardUnderTest> {
      calendars[ANNA].push(
        allDay('Holiday 1', 'h-1'),
        allDay('Holiday 2', 'h-2'),
        allDay('Holiday 3', 'h-3'),
        allDay('Holiday 4', 'h-4'),
      );
      const card = await mount(
        configFor({
          view: 'grid',
          event_tap_action: { action: 'details' },
        } as Partial<Types.Config>),
        { width: 1100 },
      );
      await openSearch(card);
      await pickWithKeyboard(card, term);
      await afterClose(card);
      return card;
    }

    it('brings the day\'s "+N more" into view before its panel rings a banner it folds', async () => {
      // Each scroll into view and each dialog asked for, in order.
      const order: Array<Element | string> = [];
      vi.spyOn(HTMLElement.prototype, 'scrollIntoView').mockImplementation(function (
        this: HTMLElement,
      ) {
        order.push(this);
      });
      const asked = (ev: Event) =>
        order.push((ev as CustomEvent<{ dialogTag: string }>).detail.dialogTag);
      document.addEventListener('show-dialog', asked);
      onTestFinished(() => document.removeEventListener('show-dialog', asked));

      const card = await pickHoliday('Holiday 4');
      const more = root(card).querySelector('.grid-more');
      expect(more).not.toBeNull();
      expect(order.slice(-2)).toEqual([more, DAY_PANEL_TAG]);
    });

    it('rings the banner the band draws and moves focus to it', async () => {
      const card = await pickHoliday('Holiday 1');
      expect(ringed(card)).toBe('Holiday 1');
      expect(root(card).querySelector('.grid-banner.search-ring')).not.toBeNull();
      expect((focused(card) as HTMLElement | null)?.closest('.grid-banner')).not.toBeNull();
    });
  });

  it('opens the day of an event its page leaves out, and rings it there', async () => {
    calendars[ANNA].push(
      timed('2026-12-08T08:00:00Z', '2026-12-08T09:00:00Z', 'Breakfast', { uid: 'b-1' }),
    );
    const card = await mount(
      configFor({ compact_events_to_show: 1, event_tap_action: { action: 'details' } }),
    );
    await openSearch(card);
    await pickWithKeyboard(card, 'check');
    await afterClose(card);

    // Past the card's one event a day: the day draws every one, and nothing about the card changed.
    expect(openedDay(card)).toEqual(['December 2026', 'Tuesday, December 8, 2026']);
    expect(root(card).querySelector('.day-way-back')).not.toBeNull();
    expect(ringed(card)).toContain('Dentist check-up');
    expect((focused(card) as HTMLElement | null)?.textContent).toContain('Dentist check-up');
    expect((card as unknown as { isExpanded: boolean }).isExpanded).toBe(false);
  });

  it('lists its day in the Day Panel instead on a card too low for a day', async () => {
    calendars[ANNA].push(
      timed('2026-12-08T08:00:00Z', '2026-12-08T09:00:00Z', 'Breakfast', { uid: 'b-1' }),
    );
    const card = await mount(configFor({ compact_events_to_show: 1, card_height: '140px' }));
    Object.defineProperty(root(card).querySelector('.content-container')!, 'clientHeight', {
      value: 90,
    });
    const asked: string[] = [];
    card.addEventListener('show-dialog', (event) =>
      asked.push((event as CustomEvent).detail.dialogTag),
    );
    await openSearch(card);
    asked.length = 0;
    await pickWithKeyboard(card, 'check');
    await afterClose(card);
    expect(root(card).querySelector('.day-way-back')).toBeNull();
    expect(asked).toEqual(['calendar-card-pro-dev-day']);
  });

  /** Gives the card the height the browser would measure for one too low for a day. */
  function makeLow(card: CardUnderTest): void {
    Object.defineProperty(root(card).querySelector('.content-container')!, 'clientHeight', {
      value: 90,
    });
  }

  /** Every Day Panel the card asks for from now on. */
  function dayPanels(card: CardUnderTest): DayPanelParams[] {
    const asked: DayPanelParams[] = [];
    card.addEventListener('show-dialog', (event) => {
      const { dialogTag, dialogParams } = (event as CustomEvent).detail;
      if (dialogTag === DAY_PANEL_TAG) asked.push(dialogParams);
    });
    return asked;
  }

  /** What a panel lists, drawn. */
  function panelRows(params: DayPanelParams): HTMLElement {
    const drawn = document.createElement('div');
    render(params.source.rows(), drawn);
    return drawn;
  }

  describe('on a Saturday a working week leaves out', () => {
    const WORKING_WEEK: Partial<Types.Config> = {
      view: 'grid',
      days_to_show: 5,
      start_date: 'start_of_week',
      first_day_of_week: 'monday',
      event_tap_action: { action: 'details' },
    };
    const TOOLBAR: Types.ToolbarConfig = { ...SEARCH_ON, view_switcher: false };
    beforeEach(() => {
      calendars[ANNA].push(
        timed('2027-02-27T10:00:00Z', '2027-02-27T11:00:00Z', 'Travel', { uid: 't-1' }),
        timed('2026-06-20T10:00:00Z', '2026-06-20T11:00:00Z', 'Market', { uid: 'm-1' }),
      );
    });

    it.each([
      ['travel', ['February 2027', 'Saturday, February 27, 2027'], ['22', '23', '24', '25', '26']],
      ['market', ['June 2026', 'Saturday, June 20, 2026'], ['15', '16', '17', '18', '19']],
    ])('rings %s in its day, and goes back to its week', async (term, heading, week) => {
      const card = await mount(configFor(WORKING_WEEK, TOOLBAR));
      await openSearch(card);
      await pickWithKeyboard(card, term);
      await afterClose(card);
      expect(openedDay(card)).toEqual(heading);
      expect(ringed(card)?.toLowerCase()).toContain(term);
      expect(focused(card)?.closest('.search-ring')).not.toBeNull();

      root(card).querySelector<HTMLElement>('.day-way-back')!.click();
      await settle(card);
      const days = [...root(card).querySelectorAll('.grid-day-header .day')];
      expect(days.map((day) => day.textContent!.trim())).toEqual(week);
    });

    it.each([undefined, '150px'])(
      'finds a Sunday that starts the week, before the days it draws (%s)',
      async (card_height) => {
        calendars[ANNA].push(
          timed('2026-06-21T10:00:00Z', '2026-06-21T11:00:00Z', 'Fair', { uid: 'f-1' }),
        );
        const card = await mount(
          configFor(
            {
              ...WORKING_WEEK,
              first_day_of_week: 'sunday',
              start_date: 'start_of_week+1',
              ...(card_height && { card_height }),
            },
            TOOLBAR,
          ),
        );
        if (card_height) makeLow(card);
        const panels = dayPanels(card);
        const week = () =>
          [...root(card).querySelectorAll('.grid-day-header .day')].map((day) =>
            day.textContent!.trim(),
          );
        await openSearch(card);
        await pickWithKeyboard(card, 'fair');
        await afterClose(card);
        if (card_height) {
          expect(panelRows(panels[0]).querySelector('.search-ring')?.textContent).toContain('Fair');
        } else {
          expect(openedDay(card)).toEqual(['June 2026', 'Sunday, June 21, 2026']);
          expect(ringed(card)).toContain('Fair');
          root(card).querySelector<HTMLElement>('.day-way-back')!.click();
          await settle(card);
        }
        expect(week()).toEqual(['15', '16', '17', '18', '19']);
      },
    );

    it('loads its day before a card too low for one lists it in the Day Panel', async () => {
      const card = await mount(configFor({ ...WORKING_WEEK, card_height: '150px' }, TOOLBAR));
      makeLow(card);
      const panels = dayPanels(card);
      await openSearch(card);
      await pickWithKeyboard(card, 'travel');
      await afterClose(card);
      expect(panels).toHaveLength(1);
      expect(panelRows(panels[0]).querySelector('.search-ring')?.textContent).toContain('Travel');
    });
  });

  describe('that its page leaves out', () => {
    const CAPPED: Partial<Types.Config> = {
      compact_events_to_show: 1,
      event_tap_action: { action: 'details' },
    };
    beforeEach(() => {
      calendars[ANNA].push(
        timed('2026-12-08T08:00:00Z', '2026-12-08T09:00:00Z', 'Breakfast', { uid: 'b-1' }),
      );
    });

    it.each([
      ['a press', '140px'],
      ['a key', undefined],
      ['focus moved', undefined],
      ['focus moved', '140px'],
    ])('opens nothing once %s came before its page did (%s)', async (input, card_height) => {
      const card = await mount(configFor({ ...CAPPED, ...(card_height && { card_height }) }));
      if (card_height) makeLow(card);
      const panels = dayPanels(card);
      // December's weeks, which begin in November.
      heldMonths.add('2026-11');
      await openSearch(card);
      await pickWithKeyboard(card, 'check');
      await afterClose(card);

      expect(held.length).toBeGreaterThan(0);
      const elsewhere = document.createElement('input');
      document.body.appendChild(elsewhere);
      if (input === 'a press') {
        elsewhere.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
      } else if (input === 'a key') {
        elsewhere.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
      }
      if (input === 'focus moved') elsewhere.focus();
      const kept = deepActive();
      held.forEach((answer) => answer());
      await settle(card);
      expect(month(card)).toBe('December 2026');
      expect(ringed(card)).toBeNull();
      expect(panels).toEqual([]);
      expect(deepActive()).toBe(kept);
    });

    it('opens nothing over another task with motion reduced, where search closes at once', async () => {
      vi.stubGlobal('matchMedia', (media: string) => ({
        matches: media.includes('reduce'),
        media,
        addEventListener: () => {},
        removeEventListener: () => {},
      }));
      onTestFinished(() => void vi.unstubAllGlobals());
      const card = await mount(configFor(CAPPED));
      heldMonths.add('2026-11');
      await openSearch(card);
      await pickWithKeyboard(card, 'check');
      await afterClose(card);
      const elsewhere = document.createElement('input');
      document.body.appendChild(elsewhere);
      elsewhere.focus();
      held.forEach((answer) => answer());
      await settle(card);
      expect(month(card)).toBe('December 2026');
      expect(deepActive()).toBe(elsewhere);
    });

    it('offers the picked event’s own calendar again beside another that failed', async () => {
      const CLARA = 'calendar.clara';
      calendars[CLARA] = [];
      calendars[BEN].push(
        timed('2026-12-08T10:00:00Z', '2026-12-08T11:00:00Z', 'Choir', { uid: 'c-1' }),
      );
      const card = await mount(configFor({ ...CAPPED, entities: [ANNA, BEN, CLARA] }));
      await openSearch(card);
      failingPages.add(ANNA).add(BEN);
      await pickWithKeyboard(card, 'choir');
      await afterClose(card);
      expect(root(card).querySelectorAll('.fetch-error-retry')).toHaveLength(2);
      expect(focused(card)?.getAttribute('aria-label')).toContain('Ben');
    });

    it.each([undefined, '140px'])(
      'offers its calendar again where that failed, and opens nothing without it (%s)',
      async (card_height) => {
        calendars[BEN].push(
          timed('2026-12-08T10:00:00Z', '2026-12-08T11:00:00Z', 'Choir', { uid: 'c-1' }),
        );
        const card = await mount(configFor({ ...CAPPED, ...(card_height && { card_height }) }));
        if (card_height) makeLow(card);
        const panels = dayPanels(card);
        await openSearch(card);
        failingPages.add(ANNA);
        await pickWithKeyboard(card, 'check');
        await afterClose(card);
        expect(month(card)).toBe('December 2026');
        expect(panels).toEqual([]);
        expect(focused(card)?.getAttribute('aria-label')).toContain('Anna');
        expect(focused(card)?.classList.contains('fetch-error-retry')).toBe(true);
      },
    );

    it('rings another calendar’s copy of it in the row its day merges both into', async () => {
      const shared = (uid: string) =>
        timed('2026-12-08T12:00:00Z', '2026-12-08T13:00:00Z', 'Parent evening', { uid });
      calendars[ANNA].push(shared('p-anna'));
      calendars[BEN].push(shared('p-ben'));
      const card = await mount(
        configFor({
          ...CAPPED,
          filter_duplicates: false,
          time_grid: { filter_duplicates: true },
        }),
      );
      const panels = dayPanels(card);
      await openSearch(card);
      await pickWithKeyboard(card, 'parent evening', 2);
      await afterClose(card);
      expect(openedDay(card)).toEqual(['December 2026', 'Tuesday, December 8, 2026']);
      expect(root(card).querySelectorAll('.grid-event.search-ring')).toHaveLength(1);
      expect(ringed(card)).toContain('Parent evening');
      expect(panels).toEqual([]);
    });
  });

  it('ends one ring at the next pick, and rings only the second', async () => {
    const card = await mount(configFor());
    await openSearch(card);
    await pickWithKeyboard(card, 'check');
    await afterClose(card);
    expect(ringed(card)).toContain('Dentist check-up');

    await openSearch(card);
    await pickWithKeyboard(card, 'piano');
    await afterClose(card);

    expect(root(card).querySelector('.toolbar-month-text')!.textContent!.trim()).toBe(
      'September 2026',
    );
    expect(root(card).querySelectorAll('.search-ring')).toHaveLength(1);
    expect(ringed(card)).toContain('Piano');
  });
});

//-----------------------------------------------------------------------------
// WHILE THE PANEL IS OPEN
//-----------------------------------------------------------------------------

describe('a write while the panel is open', () => {
  it('loads the year again once, the term and the result the keyboard is on kept', async () => {
    const card = await mount(configFor());
    await openSearch(card);
    const field = await typeTerm('dent');
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await manager.panel!.updateComplete;
    expect(field.getAttribute('aria-activedescendant')).toBe('search-option-0');
    expect(drawnResults()).toEqual([
      'Dentist check-up, Tue, Dec 8, 3:30 PM - 4:00 PM, Anna',
      'Dentist cleaning, Sat, Jan 10, 9:00 AM - 10:00 AM, Anna',
    ]);

    // Another card deletes the past appointment, and says so.
    calendars[ANNA] = calendars[ANNA].filter((event) => event.uid !== 'dentist-0');
    window.dispatchEvent(
      new CustomEvent(CalendarChanges.CALENDARS_CHANGED_EVENT, {
        detail: {
          changed: { ids: [ANNA] },
          writeGeneration: EventUtils.advanceWriteGeneration(),
          source: document.createElement('div'),
        },
      }),
    );
    await settle(card);
    await manager.panel!.updateComplete;

    expect(wideRequests()).toEqual([ANNA, BEN, ANNA, BEN]);
    expect(isOpen()).toBe(true);
    expect(field.value).toBe('dent');
    expect(drawnResults()).toEqual(['Dentist check-up, Tue, Dec 8, 3:30 PM - 4:00 PM, Anna']);
    expect(field.getAttribute('aria-activedescendant')).toBe('search-option-0');

    // Typing on asks nothing more.
    await typeTerm('denti');
    expect(wideRequests()).toEqual([ANNA, BEN, ANNA, BEN]);
  });

  it('marks at once that it is loading the year again, and the year once it has', async () => {
    const card = await mount(configFor());
    await openSearch(card);
    await typeTerm('dent');
    expect(drawnResults()).toHaveLength(2);
    const waiting = () => manager.panel!.shadowRoot!.querySelector('.field-wait .spinner');
    expect(waiting()).toBeNull();

    holdWide = true;
    window.dispatchEvent(
      new CustomEvent(CalendarChanges.CALENDARS_CHANGED_EVENT, {
        detail: {
          changed: { ids: [ANNA] },
          writeGeneration: EventUtils.advanceWriteGeneration(),
          source: document.createElement('div'),
        },
      }),
    );
    await settle(card);
    await manager.panel!.updateComplete;

    // Until the calendars answer again, the search finds what the card holds, as it does the
    // first time the panel opens, and the field waits for them: a spinner in the magnifier's
    // place, drawn once the wait has lasted a second.
    expect(waiting()).not.toBeNull();
    expect(drawnResults()).toEqual([]);

    held.splice(0).forEach((answer) => answer());
    await settle(card);
    await manager.panel!.updateComplete;
    expect(waiting()).toBeNull();
    expect(drawnResults()).toHaveLength(2);
  });

  it('leaves a closed panel’s year for the next opening to decide', async () => {
    const card = await mount(configFor());
    await openSearch(card);
    await closeSearch(card);

    window.dispatchEvent(
      new CustomEvent(CalendarChanges.CALENDARS_CHANGED_EVENT, {
        detail: {
          changed: { ids: [ANNA] },
          writeGeneration: EventUtils.advanceWriteGeneration(),
          source: document.createElement('div'),
        },
      }),
    );
    await settle(card);
    expect(wideRequests()).toEqual([ANNA, BEN]);

    await openSearch(card);
    expect(wideRequests()).toEqual([ANNA, BEN, ANNA, BEN]);
  });
});

describe('a pick whose page the card left before it loaded', () => {
  /**
   * Holds the load of the page a pick on December 8 opens. The default switcher offers month, so
   * that load starts with the weeks a month view of the page would show, which begin in November.
   */
  const holdDecemberPage = () => {
    heldMonths.add('2026-11');
    heldMonths.add('2026-12');
  };

  it('rings nothing when that page is shown later', async () => {
    const card = await mount(configFor({ event_tap_action: { action: 'details' } }));
    await openSearch(card);
    holdDecemberPage();
    await pickWithKeyboard(card, 'check');
    await afterClose(card);
    expect(ringed(card)).toBeNull();

    await navigate(card, 'home');
    heldMonths.clear();
    held.splice(0).forEach((answer) => answer());
    await settle(card);
    expect(month(card)).toBe('June 2026');

    await pickDay(card, '2026-12-08');
    await afterClose(card);
    expect(month(card)).toBe('December 2026');
    expect(root(card).querySelector('td.event')!.textContent).toContain('Dentist check-up');
    expect(ringed(card)).toBeNull();
    expect(focused(card)).not.toBe(root(card).querySelector('td.event [role="button"]'));
  });

  it('still rings once the page it asked for loads late, where the card stayed', async () => {
    const card = await mount(configFor({ event_tap_action: { action: 'details' } }));
    await openSearch(card);
    holdDecemberPage();
    await pickWithKeyboard(card, 'check');
    await afterClose(card);
    expect(ringed(card)).toBeNull();

    held.splice(0).forEach((answer) => answer());
    await settle(card);
    await afterClose(card);
    expect(month(card)).toBe('December 2026');
    expect(ringed(card)).toContain('Dentist check-up');
  });
});

//-----------------------------------------------------------------------------
// LIVE CHANGES
//-----------------------------------------------------------------------------

describe('live changes', () => {
  /**
   * A Home Assistant that can push: each subscription pushes its calendar's events in its window
   * on subscribing, a moment later, and again whenever `change` says the calendar changed.
   */
  function liveHass() {
    const subs: Array<{
      id: string;
      start: number;
      end: number;
      callback: (message: unknown) => void;
      closed: boolean;
    }> = [];
    const at = (point: RawEvent['start']) =>
      Date.parse(point.dateTime ?? `${point.date}T00:00:00Z`);
    const send = (sub: (typeof subs)[number]): void => {
      if (sub.closed) return;
      const events = (calendars[sub.id] ?? [])
        .filter((event) => at(event.start) < sub.end && at(event.end) > sub.start)
        .map(({ start, end, ...rest }) => ({
          ...rest,
          start: start.dateTime ?? start.date,
          end: end.dateTime ?? end.date,
          all_day: !start.dateTime,
        }));
      sub.callback({ events });
    };
    const connection = {
      connected: true,
      subscribeMessage: vi.fn(
        (
          callback: (message: unknown) => void,
          message: { type: string; entity_id: string; start: string; end: string },
        ) => {
          if (message.type !== 'calendar/event/subscribe') return Promise.resolve(() => undefined);
          const sub = {
            id: message.entity_id,
            start: Date.parse(message.start),
            end: Date.parse(message.end),
            callback,
            closed: false,
          };
          subs.push(sub);
          setTimeout(() => send(sub), 5);
          return Promise.resolve(() => {
            sub.closed = true;
          });
        },
      ),
      subscribeEvents: vi.fn(),
      addEventListener: () => undefined,
    };
    return {
      hass: { ...hass(), connection, config: { time_zone: 'UTC' } },
      change: (id: string) => subs.filter((sub) => sub.id === id).forEach(send),
      subscribed: () => subs.length,
    };
  }

  /** Let pushes arrive, and the loads and renders they cause. */
  async function flush(card: CardUnderTest): Promise<void> {
    for (let round = 0; round < 5; round += 1) {
      vi.advanceTimersByTime(10);
      await settle(card);
    }
  }

  it('drops the year for a real change to a calendar it covers, not for a new subscription or another calendar', async () => {
    const live = liveHass();
    const card = await mount(configFor(), { hass: live.hass });
    await flush(card);
    await openSearch(card);
    await closeSearch(card);
    expect(wideRequests()).toEqual([ANNA, BEN]);

    // Paging opens subscriptions for the next days, whose first pushes change nothing. Two pages
    // forward: one page stays inside June's weeks, which home already loads where Month is
    // reachable, as it is here; the second reaches July's.
    const before = live.subscribed();
    await navigate(card, 'next');
    await navigate(card, 'next');
    await flush(card);
    expect(live.subscribed()).toBeGreaterThan(before);
    await openSearch(card);
    await closeSearch(card);
    expect(wideRequests()).toEqual([ANNA, BEN]);

    // A calendar this card does not show changes.
    calendars['calendar.work'] = [];
    LiveCalendars.hold(live.hass as unknown as Types.Hass, 'calendar.work', {
      start: new Date('2026-06-17T00:00:00Z'),
      end: new Date('2026-06-24T00:00:00Z'),
    });
    await flush(card);
    calendars['calendar.work'] = [timed('2026-06-18T09:00:00Z', '2026-06-18T10:00:00Z', 'Standup')];
    live.change('calendar.work');
    await flush(card);
    await openSearch(card);
    await closeSearch(card);
    expect(wideRequests()).toEqual([ANNA, BEN]);

    // One it covers does: an event is added on a day the card has a subscription for.
    calendars[BEN] = [
      ...calendars[BEN],
      timed('2026-07-02T09:00:00Z', '2026-07-02T10:00:00Z', 'Haircut'),
    ];
    live.change(BEN);
    await flush(card);
    await openSearch(card);
    expect(wideRequests()).toEqual([ANNA, BEN, ANNA, BEN]);
  });

  it('keeps the year while the panel is open when a subscription only starts', async () => {
    const live = liveHass();
    const card = await mount(configFor(), { hass: live.hass });
    await flush(card);
    await openSearch(card);
    await typeTerm('swim');
    const subscribed = live.subscribed();

    // Another card on the page starts watching other days of a calendar this one shows.
    LiveCalendars.hold(live.hass as unknown as Types.Hass, ANNA, {
      start: new Date('2026-08-01T00:00:00Z'),
      end: new Date('2026-08-08T00:00:00Z'),
    });
    await flush(card);

    expect(live.subscribed()).toBe(subscribed + 1);
    expect(isOpen()).toBe(true);
    expect(wideRequests()).toEqual([ANNA, BEN]);
  });

  it('loads the year again at once while the panel is open, the term kept', async () => {
    const live = liveHass();
    const card = await mount(configFor(), { hass: live.hass });
    await flush(card);
    await openSearch(card);
    const field = await typeTerm('swim');
    expect(found('swim')).toEqual([['Swim', '2026-06-18']]);

    calendars[ANNA] = calendars[ANNA].filter((event) => event.uid !== 'swim-1');
    live.change(ANNA);
    await flush(card);
    await manager.panel!.updateComplete;

    expect(wideRequests()).toEqual([ANNA, BEN, ANNA, BEN]);
    expect(field.value).toBe('swim');
    expect(found('swim')).toEqual([]);
    expect(drawnResults()).toEqual([]);
  });
});

//-----------------------------------------------------------------------------
// CLOSING
//-----------------------------------------------------------------------------

describe('the panel closes', () => {
  it('when the card changes width under it', async () => {
    const card = await mount(configFor());
    await openSearch(card);

    await measure(card, 640);
    await afterClose(card);

    expect(isOpen()).toBe(false);
  });

  it('when editing starts', async () => {
    const card = await mount(configFor());
    await openSearch(card);

    card.editMode = true;
    await afterClose(card);

    expect(isOpen()).toBe(false);
  });

  it('when the card hides itself, its calendars emptied under it', async () => {
    const card = (await mount(configFor({ hide_when_empty: true }))) as CardUnderTest & {
      refreshEvents(): Promise<void>;
    };
    await openSearch(card);
    expect(card.hidden).toBe(false);

    calendars = { [ANNA]: [], [BEN]: [] };
    await card.refreshEvents();
    await afterClose(card);

    expect(card.hidden).toBe(true);
    expect(isOpen()).toBe(false);
  });

  it('when the magnifier goes away', async () => {
    const card = await mount(configFor());
    await openSearch(card);

    card.setConfig(configFor({}, { show: true, search: false }));
    await afterClose(card);

    expect(isOpen()).toBe(false);
  });

  it('when the card is taken away', async () => {
    const card = await mount(configFor());
    await openSearch(card);

    card.remove();
    vi.advanceTimersByTime(400);
    for (let round = 0; round < 4; round += 1) {
      await new Promise((resolve) => setImmediate(resolve));
    }

    expect(isOpen()).toBe(false);
  });
});

describe("under Home Assistant's Intl polyfill", () => {
  afterEach(() => {
    removePolyfill();
    forgetIntlFormats();
    vi.unstubAllGlobals();
  });

  // A German card under an Icelandic Home Assistant, searched before German has arrived: the
  // results are dated in Icelandic, the polyfill's language, and in German once it is in.
  it("dates the results again once the polyfill has the card's language, the panel open", async () => {
    installPolyfill(['is']);
    let release!: () => void;
    const gate = new Promise<void>((resolve) => (release = resolve));
    const files = homeAssistantFiles();
    vi.stubGlobal('fetch', async (url: string) => {
      await gate;
      return files.fetch(url);
    });
    const card = await mount(configFor({ language: 'de' }), {
      hass: { ...hass(), locale: { language: 'is' } },
    });
    await openSearch(card);
    await typeTerm('Dentist');
    const before = drawnResults();
    expect(rowFor('Dentist', 'Dentist check-up').month).not.toBe('Dezember 2026');

    release();
    await settle(card);
    await manager.panel!.updateComplete;

    expect(rowFor('Dentist', 'Dentist check-up').month).toBe('Dezember 2026');
    expect(drawnResults(), 'the open panel drew again').not.toEqual(before);
  });
});
