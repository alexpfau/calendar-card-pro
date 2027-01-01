/**
 * The calendar legend, on the real card.
 *
 * The toolbar defaults to hidden, and shown it offers the legend as a menu; only `legend:
 * chips` draws chips. So every DOM gate built from default config sees no legend at all and
 * would stay green if it did nothing; each case here turns it on. The pure halves have files
 * of their own: the remembered choice in `view-choice.test.ts`, the menu's placement in
 * `legend-menu.test.ts`. This file pins how the card joins them: which events a hidden
 * calendar takes away and from where in the pipeline, that hiding fetches nothing, what is
 * remembered and for which configuration, the `hide_when_empty` exception, editing, where the
 * chips and the button sit, chips that do not fit giving way to exactly the menu's layout,
 * and the menu's lifecycle.
 *
 * happy-dom lays nothing out, so the fold is driven by stubbed measurements: the policy is
 * pinned here, and the layout it rests on can only be checked in a browser.
 */

import { mdiCalendarFilter } from '@mdi/js';
import { render as litRender } from 'lit';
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

import { buildConfig } from './fixtures';
import {
  CHOICES_KEY,
  VIEW_CHOICE_BEFORE_V8,
  readHidden,
  readView,
  storeBeforeV8,
} from './helpers/device-choice';
import { LIST_ALONE } from './helpers/pick-view';
import { expectTapControl } from './tap-control';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { buildDetailEntry, detailPermissions } from '../src/interaction/event-details';
import { measureEdges } from '../src/rendering/edge-fade';
import { LEGEND_CHANGED_EVENT, renderLegendButton } from '../src/rendering/legend';
import { MENU_CHECK_TINT } from '../src/rendering/menu-look';
import { cardStyles } from '../src/rendering/styles';
import * as EventUtils from '../src/utils/events';
import '../src/calendar-card-pro';

// A card with to-do lists loads todos.js, which never arrives here: its lists are named from the
// configuration, as a card's are before it arrives.
vi.mock('../src/utils/todos-loader', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../src/utils/todos-loader')>()),
  loadTodos: () => new Promise(() => {}),
}));

// The filter menu's marks, `check`, as A41 ships them, unless a test flips the switch, as its one
// line would.
const filterLook = vi.hoisted(() => ({
  value: 'check' as 'box' | 'check' | 'accent',
}));
vi.mock('../src/rendering/filter-menu-check', () => ({
  get FILTER_MENU_CHECK() {
    return filterLook.value;
  },
}));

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
const FAMILY = 'calendar.family';

/** What each calendar holds. Team lunch is in Anna's and Ben's alike: one event, twice. */
const HELD: Record<string, Types.CalendarEventData[]> = {
  [ANNA]: [
    {
      summary: 'Dentist',
      uid: 'dentist',
      start: { dateTime: '2026-06-17T15:00:00.000Z' },
      end: { dateTime: '2026-06-17T16:00:00.000Z' },
    },
    {
      summary: 'Team lunch',
      uid: 'lunch-anna',
      start: { dateTime: '2026-06-18T12:00:00.000Z' },
      end: { dateTime: '2026-06-18T13:00:00.000Z' },
    },
  ],
  [BEN]: [
    {
      summary: 'Football',
      uid: 'football',
      start: { dateTime: '2026-06-17T18:00:00.000Z' },
      end: { dateTime: '2026-06-17T19:00:00.000Z' },
    },
    {
      summary: 'Team lunch',
      uid: 'lunch-ben',
      start: { dateTime: '2026-06-18T12:00:00.000Z' },
      end: { dateTime: '2026-06-18T13:00:00.000Z' },
    },
  ],
  [FAMILY]: [
    {
      summary: 'Recycling',
      uid: 'recycling',
      start: { date: '2026-06-17' },
      end: { date: '2026-06-18' },
    },
  ],
};

/**
 * A toolbar holding the legend's chips and nothing else. Shown, the toolbar draws the date
 * navigation, the view switcher, add and reset by default, so each is switched off by name.
 */
const LEGEND_ONLY: Types.ToolbarConfig = {
  show: true,
  legend: 'chips',
  navigation: false,
  reset: false,
  view_switcher: false,
  add_event: false,
  refresh: false,
};

/** {@link LEGEND_ONLY} with the legend off too: the toolbar's heading row and nothing else. */
const LEGEND_OFF: Types.ToolbarConfig = { ...LEGEND_ONLY, legend: false };

const BASE: Partial<Types.Config> = {
  entities: [
    { entity: ANNA, accent_color: '#e53935' },
    { entity: BEN, accent_color: '#1e88e5' },
    FAMILY,
  ],
  days_to_show: 3,
  toolbar: LEGEND_ONLY,
  ...LIST_ALONE,
};

interface CardUnderTest extends HTMLElement {
  setConfig(config: unknown): void;
  hass?: unknown;
  preview: boolean;
  editMode: boolean;
  hidden: boolean;
  events: Types.CalendarEventData[];
  readonly groupedEvents: Types.EventsByDay[];
  readonly updateComplete: Promise<boolean>;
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

const callApi = vi.fn();

/** The calendar a request is for. */
function calendarOf(path: string): string {
  return path.split('?')[0].replace('calendars/', '');
}

function answerFromFixture(held: Record<string, Types.CalendarEventData[]> = HELD): void {
  callApi.mockImplementation(async (_method: string, path: string) => held[calendarOf(path)] ?? []);
}

const STRINGS: Record<string, string> = {
  'ui.components.calendar.my_calendars': 'My calendars',
  'ui.components.calendar.event.add': 'Add event',
  'ui.common.refresh': 'Refresh',
  'ui.common.reset': 'Reset',
  'ui.common.previous': 'Previous',
  'ui.common.next': 'Next',
};

function hass(
  names: Record<string, string> = { [ANNA]: 'Anna', [BEN]: 'Ben' },
  localize: (key: string) => string = (key) => STRINGS[key] ?? key,
): Record<string, unknown> {
  return {
    states: Object.fromEntries(
      [ANNA, BEN, FAMILY].map((id) => [
        id,
        {
          entity_id: id,
          state: 'off',
          attributes: { supported_features: 7, ...(names[id] ? { friendly_name: names[id] } : {}) },
        },
      ]),
    ),
    locale: { language: 'en' },
    callApi,
    localize,
  };
}

/** The configuration a card is given, built as Home Assistant would hand it over. */
function configFor(overrides: Partial<Types.Config> = {}): Types.Config {
  return buildConfig({ ...BASE, ...overrides });
}

/**
 * Let the load, and the renders after it, finish. Several rounds, because a load commits on
 * one turn and the card renders the commit on the next.
 */
/**
 * A whole press by a mouse, down and up, as the card's gesture reads it: a tap runs the card's
 * `tap_action` only at pointer-up, so a press that stops short of it proves nothing.
 */
function tapWithPointer(target: EventTarget): void {
  for (const type of ['pointerdown', 'pointerup']) {
    const event = new Event(type, { bubbles: true, composed: true });
    Object.defineProperties(event, {
      pointerId: { value: 1 },
      button: { value: 0 },
      isPrimary: { value: true },
      pointerType: { value: 'mouse' },
      clientX: { value: 0 },
      clientY: { value: 0 },
    });
    target.dispatchEvent(event);
  }
}

async function settle(card: CardUnderTest): Promise<void> {
  for (let round = 0; round < 4; round += 1) {
    await new Promise((resolve) => setImmediate(resolve));
    await card.updateComplete;
  }
}

async function mount(
  overrides: Partial<Types.Config> = {},
  options: {
    flag?: 'preview' | 'editMode';
    hass?: Record<string, unknown>;
    config?: Types.Config;
  } = {},
): Promise<CardUnderTest> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig(options.config ?? configFor(overrides));
  if (options.flag) card[options.flag] = true;
  card.hass = options.hass ?? hass();
  document.body.appendChild(card);
  await settle(card);
  return card;
}

/** Deliver a width the way the browser does, and let the frame and the settle delay run. */
async function measure(card: CardUnderTest, width: number): Promise<void> {
  const observer = RecordingResizeObserver.instances.find(({ observed }) =>
    observed.includes(card),
  );
  if (!observer) throw new Error('the card never asked to be observed');
  layout.card = width;
  observer.callback([{ contentRect: { width } }]);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle(card);
}

const root = (card: CardUnderTest): ShadowRoot => card.shadowRoot!;

function chips(card: CardUnderTest): HTMLButtonElement[] {
  return Array.from(root(card).querySelectorAll<HTMLButtonElement>('.legend-chip'));
}

/**
 * The key a calendar's chip is drawn and hidden under (backlog item 821): a calendar written alone
 * is a profile of its own, keyed by its object id, as the upgrade names it; any other key as it is.
 *
 * @param id - A calendar's entity id, or a key
 * @returns Its chip's key
 */
function key(id: string): string {
  return id.startsWith('calendar.') ? `profile:${id.slice('calendar.'.length)}` : id;
}

/**
 * A chip's key read back as the calendar it is, for a calendar written alone. A calendar's own id
 * is never a key, so meeting one fails: the chips, the menu, device memory and announcements all
 * key a calendar by its profile.
 *
 * @param id - A chip's key
 * @returns The calendar's entity id, or the key as it is
 */
function unkey(id: string | undefined): string | undefined {
  if (id?.startsWith('calendar.')) throw new Error(`${id} is keyed as a calendar, not a profile`);
  return id?.startsWith('profile:') ? `calendar.${id.slice('profile:'.length)}` : id;
}

/**
 * The calendars a card hides on this device, as it remembers them: under the configuration it
 * reads, which an older card's is through its upgrade, read back as calendars.
 *
 * @param card - The card
 * @returns Entity ids
 */
function remembered(card: CardUnderTest): Array<string | undefined> {
  const fingerprint = (card as unknown as { _configFingerprint: string })._configFingerprint;
  return readHidden(fingerprint).map(unkey);
}

function chip(card: CardUnderTest, id: string): HTMLButtonElement {
  return root(card).querySelector<HTMLButtonElement>(`.legend-chip[data-calendar="${key(id)}"]`)!;
}

/** Each chip as drawn: its name, whether it is pressed, and its color. */
function describeChips(card: CardUnderTest) {
  return chips(card).map((button) => ({
    name: button.querySelector('.legend-chip-label')!.textContent!.trim(),
    pressed: button.getAttribute('aria-pressed'),
    hidden: button.classList.contains('hidden-calendar'),
    color: button.style.getPropertyValue('--calendar-card-legend-color'),
  }));
}

/** The titles of the events drawn, in order. */
function titles(card: CardUnderTest): string[] {
  return Array.from(root(card).querySelectorAll('.content-container .event-title')).map((title) =>
    title.textContent!.trim(),
  );
}

async function press(card: CardUnderTest, id: string): Promise<void> {
  chip(card, id).click();
  await settle(card);
}

/** Let the next animation frame run, and the renders it causes. */
async function nextFrame(card: CardUnderTest): Promise<void> {
  vi.advanceTimersToNextFrame();
  await settle(card);
}

/** The classes of an element's children, in order. */
function childClasses(parent: Element): string[] {
  return Array.from(parent.children).map((child) => child.className);
}

/** The controls in one group of the action row, in order, each by its first two classes. */
function controls(card: CardUnderTest, group: '.toolbar-start' | '.toolbar-end'): string[] {
  return Array.from(root(card).querySelectorAll(`.toolbar-actions > ${group} > *`)).map((element) =>
    element.className.split(' ').slice(0, 2).join(' '),
  );
}

function headingRow(card: CardUnderTest): HTMLElement {
  return root(card).querySelector<HTMLElement>('.toolbar-heading')!;
}

function legendButton(card: CardUnderTest): HTMLButtonElement | null {
  return root(card).querySelector<HTMLButtonElement>('.legend-button');
}

/**
 * Whether the chips are folded into the filter's button, which a card with two profiles or more
 * draws beside its chips too, for Only.
 */
function folded(card: CardUnderTest): boolean {
  return legendButton(card) !== null && root(card).querySelector('.toolbar-legend') === null;
}

/** What the card says in place of its days while the filter hides every calendar. */
function emptied(card: CardUnderTest): string | undefined {
  return root(card).querySelector('.content-container .calendars-hidden p')?.textContent?.trim();
}

/** Which form the legend takes, as the toolbar draws it. */
function legendForm(card: CardUnderTest) {
  return {
    start: controls(card, '.toolbar-start'),
    lane: root(card).querySelector('.toolbar-legend') !== null,
    chips: chips(card).length,
    heading: headingRow(card).className,
  };
}

/** {@link legendForm} for the legend as a button and its menu, alone in the action row. */
const MENU_FORM = {
  start: ['toolbar-button legend-button', 'legend-menu checks'],
  lane: false,
  chips: 0,
  heading: 'card-toolbar toolbar-heading',
};

//-----------------------------------------------------------------------------
// LAYOUT STUBS
//-----------------------------------------------------------------------------

/**
 * What the stubbed layout reports, in CSS pixels from the card's left edge, reading left to
 * right. Zero for the card means "not laid out", which is all happy-dom ever reports.
 *
 * The heading row spans the card: the month at its start, the arrows at its end, and the chips
 * between them. `probe` is the width of the longest month in full, which the month keeps the
 * room of while the chips show; `navigation` is the arrows' group, drawn only with the date
 * navigation; `chips` is the chips' natural width. `scrollbar` is the width a page scrollbar
 * takes from the card, and from its heading row, while the chips are drawn: what chips tall
 * enough to make the page scroll do in a browser. The rest are the row's padding on each side,
 * the month's start margin, and the chips' box's padding and margin on each side, as their
 * stylesheet would compute them.
 *
 * With the defaults and no arrows, the chips get the card's width less 20px. `chip` is each chip's
 * own width, which a strip reads the first three of, and `chipGap` the gap between two chips;
 * a chip measures nothing until `chip` is set, as happy-dom's do. Chips drawn as a strip take the
 * stylesheet's wider gaps and their end gutter on top of the row's and the box's own. `only` is
 * Only's control before the chips, on a card with people.
 */
const layout = {
  card: 0,
  probe: 20,
  navigation: 104,
  chips: 0,
  chip: 0,
  chipGap: 5,
  forced: false,
  scrollbar: 0,
  gap: 0,
  rowPadding: 0,
  monthMargin: 0,
  lanePadding: 0,
  laneMargin: 0,
  only: 0,
  // What a window still growing around the card draws it at.
  scale: 1,
};

const LAYOUT_DEFAULTS = { ...layout };

/** A box `left` to `right` on the toolbar's line. */
function box(from: number, to: number): DOMRect {
  const [left, right] = [from * layout.scale, to * layout.scale];
  return {
    x: left,
    y: 0,
    left,
    top: 0,
    right,
    bottom: 40,
    width: right - left,
    height: 40,
  } as DOMRect;
}

function stubLayout(): void {
  const realRect = HTMLElement.prototype.getBoundingClientRect;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const width = (host: ParentNode | null) =>
      layout.card - (host?.querySelector('.toolbar-legend') ? layout.scrollbar : 0);
    if (this.localName === 'calendar-card-pro-dev') return box(0, width(this.shadowRoot));

    const row = this.closest('.toolbar-heading');
    if (!row) return realRect.call(this);
    const rowEnd = width(row);
    const arrows = row.querySelector('.date-navigation') ? layout.navigation : 0;
    const monthStart = layout.rowPadding + layout.monthMargin;
    const arrowsStart = rowEnd - layout.rowPadding - arrows;
    // The chips' box sits between the month and the arrows, a gap from each, and is squeezed to
    // nothing rather than below it when they leave it no room.
    const laneStart = monthStart + layout.probe + layout.gap + layout.laneMargin;
    const laneEnd = Math.max(laneStart, arrowsStart - layout.gap - layout.laneMargin);
    const classes = this.classList;

    if (classes.contains('toolbar-heading')) return box(0, rowEnd);
    if (classes.contains('toolbar-month')) return box(monthStart, monthStart + layout.probe);
    if (classes.contains('toolbar-month-probe')) {
      // The date in full, then short, then short without its year, which a day's name has none of.
      const forms = [...this.parentElement!.children].map((probe) => probe.textContent);
      const form = forms.indexOf(this.textContent);
      return box(monthStart, monthStart + layout.probe * (1 - form / 4));
    }
    if (classes.contains('date-navigation')) return box(arrowsStart, arrowsStart + arrows);
    if (classes.contains('toolbar-legend')) return box(laneStart, laneEnd);
    if (classes.contains('legend-chips')) {
      const start = laneStart + layout.lanePadding;
      return box(start, start + layout.chips);
    }
    if (classes.contains('legend-chip') && layout.chip > 0) return box(0, layout.chip);
    if (classes.contains('legend-only-control') && layout.only > 0) return box(0, layout.only);
    return realRect.call(this);
  });
  const realStyle = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const style = realStyle(element, pseudo);
    const classes = (element as HTMLElement).classList;
    const px = (value: number) => `${value}px`;
    if (classes?.contains('toolbar-heading')) {
      return {
        ...style,
        direction: 'ltr',
        paddingLeft: px(layout.rowPadding),
        paddingRight: px(layout.rowPadding),
        columnGap: px(layout.gap + (classes.contains('chips-scroll') ? 8 : 0)),
      } as CSSStyleDeclaration;
    }
    if (classes?.contains('legend-chips')) {
      return { ...style, columnGap: px(layout.chipGap) } as CSSStyleDeclaration;
    }
    if (classes?.contains('legend-only-control')) {
      // Only's control holds the gap after it to the row's narrower one beside a strip.
      const strip = (element as HTMLElement).parentElement?.classList.contains('chips-scroll');
      return { ...style, marginInlineEnd: px(strip ? -8 : 0) } as CSSStyleDeclaration;
    }
    if (classes?.contains('toolbar-month')) {
      return {
        ...style,
        marginLeft: px(layout.monthMargin),
        marginInlineStart: px(layout.monthMargin),
      } as CSSStyleDeclaration;
    }
    if (classes?.contains('toolbar-legend')) {
      // A strip pads itself 4px more each side and gives back 4px at its start only. In forced
      // colors a side with more chips draws a 1px line, its padding 1px less.
      const strip = classes.contains('scrolls') ? 4 : 0;
      const line = (side: string) =>
        layout.forced && strip && (element as HTMLElement).hasAttribute(`data-${side}`) ? 1 : 0;
      return {
        ...style,
        paddingLeft: px(layout.lanePadding + strip - line('left')),
        paddingRight: px(layout.lanePadding + strip - line('right')),
        borderLeftWidth: px(line('left')),
        borderRightWidth: px(line('right')),
        marginLeft: px(layout.laneMargin - strip),
        marginRight: px(layout.laneMargin),
      } as CSSStyleDeclaration;
    }
    return style;
  });
}

const originalResizeObserver = globalThis.ResizeObserver;

beforeEach(() => {
  vi.useFakeTimers({
    toFake: ['setTimeout', 'clearTimeout', 'Date', 'requestAnimationFrame', 'cancelAnimationFrame'],
  });
  vi.setSystemTime(NOW);
  callApi.mockReset();
  answerFromFixture();
  document.body.innerHTML = '';
  localStorage.clear();
  EventUtils.clearPageStore();
  RecordingResizeObserver.instances = [];
  globalThis.ResizeObserver = RecordingResizeObserver as unknown as typeof ResizeObserver;
  Object.assign(layout, LAYOUT_DEFAULTS);
});

afterEach(() => {
  document.body.innerHTML = '';
  vi.restoreAllMocks();
  globalThis.ResizeObserver = originalResizeObserver;
  vi.useRealTimers();
  localStorage.clear();
});

//-----------------------------------------------------------------------------
// THE CHIPS
//-----------------------------------------------------------------------------

describe('the calendar legend', () => {
  it('draws nothing of its own while it is switched off', async () => {
    const card = await mount({
      title: 'Family',
      toolbar: { show: true, add_event: false, legend: false },
    });

    expect(root(card).querySelector('.toolbar-legend')).toBeNull();
    expect(legendButton(card)).toBeNull();
    expect(root(card).querySelector('.legend-menu')).toBeNull();
    expect(root(card).querySelector('.header-container')!.className).toBe(
      'header-container has-toolbar',
    );
  });

  it('draws one chip per calendar after the month, in the order first named', async () => {
    // Anna is listed twice, as an `event_type` split would list her: one chip, colored by
    // her first block. Family has no name in Home Assistant and is named by its id, as the
    // fetch-failure notice names it.
    const card = await mount({
      title: 'Family',
      entities: [
        { entity: ANNA, accent_color: '#e53935' },
        { entity: BEN, accent_color: '#1e88e5' },
        { entity: ANNA, accent_color: '#000000' },
        FAMILY,
      ],
    });
    const header = root(card).querySelector('.header-container')!;

    // The filter's button alone in the action row, for Only; the title in the heading row over the
    // month.
    expect(header.className).toBe('header-container has-toolbar');
    expect(childClasses(header)).toEqual([
      'card-toolbar toolbar-actions',
      'card-toolbar toolbar-heading chips-shown',
      'legend-status',
    ]);
    expect(childClasses(headingRow(card))).toEqual([
      'toolbar-identity',
      'toolbar-legend',
      'toolbar-heading-end',
    ]);
    expect(childClasses(root(card).querySelector('.toolbar-identity')!)).toEqual([
      'card-header',
      'toolbar-month',
    ]);
    // Without the date navigation the end group is there, and empty.
    expect(childClasses(root(card).querySelector('.toolbar-heading-end')!)).toEqual([]);
    expect(describeChips(card)).toEqual([
      { name: 'Anna', pressed: 'true', hidden: false, color: '#e53935' },
      { name: 'Ben', pressed: 'true', hidden: false, color: '#1e88e5' },
      {
        name: FAMILY,
        pressed: 'true',
        hidden: false,
        color: String(buildConfig().accent_color),
      },
    ]);
  });

  it('names a calendar by the name the configuration gives it, from whichever block holds it', async () => {
    // Anna's name is on her second block only, and Ben's carries spaces: the calendar's name
    // is read from the whole list and trimmed. Family has no name in Home Assistant at all.
    const card = await mount({
      title: 'Family',
      entities: [
        { entity: ANNA, accent_color: '#e53935' },
        { entity: BEN, accent_color: '#1e88e5', name: '  Ben at school  ' },
        { entity: ANNA, accent_color: '#000000', name: 'Anna at work' },
        { entity: FAMILY, name: 'Home' },
      ],
    });

    expect(describeChips(card).map(({ name }) => name)).toEqual([
      'Anna at work',
      'Ben at school',
      'Home',
    ]);
    // Still one chip per calendar, keyed by its id, however it is named.
    expect(chips(card).map((button) => unkey(button.dataset.calendar))).toEqual([
      ANNA,
      BEN,
      FAMILY,
    ]);
  });

  it("is a group named by Home Assistant's own words, or in English for assistive technology", async () => {
    const named = await mount();
    const lane = root(named).querySelector('.toolbar-legend')!;
    expect(lane.getAttribute('role')).toBe('group');
    expect(lane.getAttribute('aria-label')).toBe('My calendars');

    document.body.innerHTML = '';
    const unnamed = await mount({}, { hass: hass(undefined, (key) => key) });
    expect(root(unnamed).querySelector('.toolbar-legend')!.getAttribute('aria-label')).toBe(
      'Calendars',
    );
  });

  it('sits between the month and the arrows, which keep the row end, and marks the row while it does', async () => {
    const toolbar: Types.ToolbarConfig = {
      show: true,
      navigation: true,
      add_event: true,
      view_switcher: false,
      reset: false,
    };
    /** The heading row's children, with the end group's own children after it. */
    const headingLayout = (card: CardUnderTest) => [
      ...childClasses(headingRow(card)),
      childClasses(root(card).querySelector('.toolbar-heading > .toolbar-heading-end')!),
    ];
    const withChips = await mount({ title: 'Family', toolbar: { ...toolbar, legend: 'chips' } });

    expect(childClasses(root(withChips).querySelector('.header-container')!)).toEqual([
      'card-toolbar toolbar-actions',
      'card-toolbar toolbar-heading chips-shown',
      'legend-status',
    ]);
    expect(headingLayout(withChips)).toEqual([
      'toolbar-identity',
      'toolbar-legend',
      'toolbar-heading-end',
      ['date-navigation'],
    ]);
    expect(controls(withChips, '.toolbar-start')).toEqual([
      'toolbar-button legend-button',
      'legend-menu checks',
      'toolbar-button add-event-button',
    ]);

    // The same card offering a menu: the button leads the action row, before add, and the
    // heading row is the month and the arrows at its end alone, unmarked.
    document.body.innerHTML = '';
    const withMenu = await mount({ title: 'Family', toolbar: { ...toolbar, legend: 'menu' } });

    expect(headingRow(withMenu).className).toBe('card-toolbar toolbar-heading');
    expect(headingLayout(withMenu)).toEqual([
      'toolbar-identity',
      'toolbar-heading-end',
      ['date-navigation'],
    ]);
    expect(controls(withMenu, '.toolbar-start')).toEqual([
      'toolbar-button legend-button',
      'legend-menu checks',
      'toolbar-button add-event-button',
    ]);
  });

  it('hides a calendar on a press, fetching nothing, and shows it again on the next', async () => {
    const card = await mount();
    const requests = callApi.mock.calls.length;
    expect(titles(card)).toEqual(['Recycling', 'Dentist', 'Football', 'Team lunch', 'Team lunch']);

    await press(card, BEN);
    expect(titles(card)).toEqual(['Recycling', 'Dentist', 'Team lunch']);
    expect(describeChips(card).map(({ pressed, hidden }) => [pressed, hidden])).toEqual([
      ['true', false],
      ['false', true],
      ['true', false],
    ]);

    await press(card, BEN);
    expect(titles(card)).toEqual(['Recycling', 'Dentist', 'Football', 'Team lunch', 'Team lunch']);
    expect(callApi.mock.calls.length).toBe(requests);
  });

  it('keeps a press on a chip, or beside one, from becoming a press on the card', async () => {
    const card = await mount({ tap_action: { action: 'more-info' } });
    const fired: Event[] = [];
    card.addEventListener('hass-action', (ev) => fired.push(ev));

    tapWithPointer(chip(card, BEN));
    chip(card, BEN).click();
    tapWithPointer(root(card).querySelector('.toolbar-legend')!);
    root(card)
      .querySelector('.toolbar-legend')!
      .dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    expect(fired).toEqual([]);

    // The control: the same press on the days is the card's.
    tapWithPointer(root(card).querySelector('.content-container')!);
    expect(fired).toHaveLength(1);
  });

  it('stops the card presenting itself as a button, and hands its tap to a control', async () => {
    const card = await mount({ tap_action: { action: 'more-info' } });
    const haCard = root(card).querySelector('ha-card')!;

    expect(haCard.getAttribute('role')).toBeNull();
    expectTapControl(haCard);
  });
});

//-----------------------------------------------------------------------------
// WHICH FORM
//-----------------------------------------------------------------------------

describe('the form the legend takes', () => {
  /** A layout with room for the chips several times over, at every width used below. */
  function roomyLayout(): void {
    stubLayout();
    Object.assign(layout, { card: 900, chips: 100 });
  }

  it("is the button and its menu under 'menu' at any width, never the chips", async () => {
    roomyLayout();
    // The control: under `chips` this layout draws the chips, and keeps them at every width.
    const chipped = await mount({ title: 'Family' });
    for (const width of [380, 2000]) {
      await measure(chipped, width);
      await nextFrame(chipped);
      expect(chips(chipped)).toHaveLength(3);
    }
    document.body.innerHTML = '';

    const card = await mount({ title: 'Family', toolbar: { ...LEGEND_ONLY, legend: 'menu' } });
    expect(legendForm(card)).toEqual(MENU_FORM);

    // Each width delivered as the browser does, with the frame the legend's own pass runs in.
    for (const width of [380, 900, 2000]) {
      await measure(card, width);
      await nextFrame(card);
      expect(legendForm(card)).toEqual(MENU_FORM);
    }
  });

  it.each<unknown>([true, 'chip', 'lane'])(
    'reads legend: %s as the menu, neither as chips nor as off',
    async (value) => {
      roomyLayout();
      const card = await mount({
        title: 'Family',
        toolbar: { ...LEGEND_ONLY, legend: value as Types.ToolbarConfig['legend'] },
      });
      await measure(card, 900);
      await nextFrame(card);

      expect(legendForm(card)).toEqual(MENU_FORM);
    },
  );
});

//-----------------------------------------------------------------------------
// WHAT A HIDDEN CALENDAR TAKES AWAY
//-----------------------------------------------------------------------------

describe('a hidden calendar', () => {
  it("hands a duplicate to the next calendar shown, merged from that calendar's copy alone", async () => {
    const card = await mount({ filter_duplicates: true });
    const lunch = () =>
      card.groupedEvents.flatMap((day) => day.events).filter((e) => e.summary === 'Team lunch');

    expect(lunch()).toHaveLength(1);
    expect(lunch()[0]._entityId).toBe(ANNA);
    expect(lunch()[0]._mergedFrom).toHaveLength(2);

    await press(card, ANNA);

    expect(lunch()).toHaveLength(1);
    expect(lunch()[0]._entityId).toBe(BEN);
    expect(lunch()[0]._mergedFrom).toBeUndefined();
    expect(titles(card)).toEqual(['Recycling', 'Football', 'Team lunch']);
  });

  it('lets the details dialog edit a merged row once only one of its calendars is shown', async () => {
    // A row merged from two calendars cannot be edited or deleted: which copy would change?
    // With one of them hidden it is that calendar's own event again.
    const card = await mount({ filter_duplicates: true });
    const permissions = () => {
      const lunch = card.groupedEvents
        .flatMap((day) => day.events)
        .find((e) => e.summary === 'Team lunch')!;
      return detailPermissions(card.hass as Types.Hass, lunch, buildDetailEntry(lunch)!, {
        allowEdit: true,
        allowDelete: true,
        failedEntities: [],
      } as never);
    };

    expect(permissions()).toEqual({ canEdit: false, canDelete: false });
    await press(card, ANNA);
    expect(permissions().canDelete).toBe(true);
  });

  it('counts for nothing against the compact limits', async () => {
    const card = await mount({ compact_events_to_show: 2 });
    expect(titles(card)).toEqual(['Recycling', 'Dentist']);

    await press(card, ANNA);
    expect(titles(card)).toEqual(['Recycling', 'Football']);
  });

  it.each(['column', 'grid'] as const)('draws none of its events in %s view', async (view) => {
    const card = await mount({ view });
    const text = () => root(card).querySelector('.content-container')!.textContent!;
    expect(text()).toContain('Football');
    expect(text()).toContain('Recycling');

    await press(card, BEN);
    await press(card, FAMILY);

    expect(text()).not.toContain('Football');
    expect(text()).not.toContain('Recycling');
    expect(text()).toContain('Dentist');
  });

  it('keeps the card and its chips while hide_when_empty would hide it', async () => {
    const card = await mount({ hide_when_empty: true });

    for (const id of [ANNA, BEN, FAMILY]) await press(card, id);

    expect(emptied(card)).toBe('Every calendar is hidden by the filter.');
    expect(card.hidden).toBe(false);
    expect(card.style.display).toBe('');
    expect(chips(card)).toHaveLength(3);
  });

  it.each(['list', 'column', 'grid', 'month'] as const)(
    'says so in place of the days in %s once every calendar is hidden, and Show all shows them (782)',
    async (view) => {
      const card = await mount({ view, toolbar: { ...LEGEND_ONLY, legend: 'menu' } });
      const days = '.day-table, .column-grid, .grid-container, .month-container';
      const show = () => root(card).querySelector<HTMLButtonElement>('.calendars-hidden-show');
      const toggle = async (id: string) => {
        root(card)
          .querySelector<HTMLInputElement>(`.legend-menu-row[data-calendar="${key(id)}"] input`)!
          .click();
        await settle(card);
      };

      await toggle(ANNA);
      await toggle(BEN);
      expect(emptied(card)).toBeUndefined();
      await toggle(FAMILY);
      expect(emptied(card)).toBe('Every calendar is hidden by the filter.');
      expect(root(card).querySelector(days)).toBeNull();

      show()!.focus();
      show()!.click();
      await settle(card);
      expect(emptied(card)).toBeUndefined();
      expect(root(card).querySelector(days)).not.toBeNull();
      // The button went with its press, so the filter's takes the focus.
      expect(root(card).activeElement).toBe(legendButton(card));
    },
  );

  it('leaves hide_when_empty to act as it always has while every calendar is shown', async () => {
    // The control for the case above: the exception is the hidden calendars, not the legend.
    answerFromFixture({});
    const card = await mount({ hide_when_empty: true });

    expect(card.hidden).toBe(true);
    expect(card.style.display).toBe('none');
  });

  it('is said once a chip is pressed, and by the chip itself for as long as it is hidden', async () => {
    const card = await mount();
    const says = () => [
      root(card).querySelector('.legend-status')!.textContent!.trim(),
      chip(card, ANNA).getAttribute('aria-description'),
    ];
    expect(says()).toEqual(['', null]);
    await press(card, ANNA);
    expect(says()).toEqual(['Hidden: Anna', 'Hidden: Anna']);
    await press(card, BEN);
    expect(says()).toEqual(['Hidden: Anna, Ben', 'Hidden: Anna']);
    await press(card, ANNA);
    expect(says()).toEqual(['Hidden: Ben', null]);
    await press(card, BEN);
    expect(says()).toEqual(['Everyone shown.', null]);
  });

  it('is said anew after another copy of the card chose in between', async () => {
    const card = await mount();
    const other = await mount();
    const said = () => root(card).querySelector('.legend-status')!.textContent!.trim();
    await press(card, ANNA);
    expect(said()).toBe('Hidden: Anna');
    await press(other, ANNA);
    await settle(card);
    expect(said()).toBe('');
    await press(card, ANNA);
    expect(said()).toBe('Hidden: Anna');
  });

  it('is shown again, and toggles nothing, while the card is being edited', async () => {
    storeBeforeV8(configFor(), { hidden: [BEN] });
    const card = await mount({}, { flag: 'preview' });

    expect(titles(card)).toContain('Football');
    expect(describeChips(card).every(({ pressed }) => pressed === 'true')).toBe(true);
    await press(card, ANNA);
    expect(titles(card)).toContain('Dentist');
    // The preview moves nothing either.
    expect(localStorage.getItem(VIEW_CHOICE_BEFORE_V8)).toContain(BEN);
    expect(localStorage.getItem(CHOICES_KEY)).toBeNull();

    // Leaving the editor brings the device's choice back, from the same events.
    const events = card.events;
    card.preview = false;
    await settle(card);
    expect(card.events).toBe(events);
    expect(titles(card)).not.toContain('Football');
    expect(chip(card, BEN).getAttribute('aria-pressed')).toBe('false');
  });

  it('fetches nothing, and keeps a page that is still loading dimmed', async () => {
    const card = await mount({
      days_to_show: 7,
      start_date: 'start_of_week',
      first_day_of_week: 'monday',
      toolbar: { ...LEGEND_ONLY, navigation: true },
    });
    // The next page never answers.
    callApi.mockImplementation(() => new Promise(() => undefined));
    root(card).querySelectorAll<HTMLButtonElement>('.date-navigation-segment')[2].click();
    await settle(card);
    const requests = callApi.mock.calls.length;
    expect(root(card).querySelector('.content-container')!.classList).toContain('page-pending');

    await press(card, BEN);

    expect(callApi.mock.calls.length).toBe(requests);
    expect(root(card).querySelector('.content-container')!.classList).toContain('page-pending');
  });
});

//-----------------------------------------------------------------------------
// MEMORY
//-----------------------------------------------------------------------------

describe('the hidden calendars a device remembers', () => {
  it('survive a reload of the same configuration, and not an edit', async () => {
    const first = await mount();
    await press(first, BEN);
    expect(remembered(first)).toEqual([BEN]);

    document.body.innerHTML = '';
    const reloaded = await mount();
    expect(titles(reloaded)).not.toContain('Football');
    expect(chip(reloaded, BEN).getAttribute('aria-pressed')).toBe('false');

    document.body.innerHTML = '';
    const edited = await mount({ title: 'Family' });
    expect(titles(edited)).toContain('Football');
  });

  it('are remembered without a view switcher, and beside a view the switcher chose', async () => {
    storeBeforeV8(configFor(), { view: 'grid' });
    const card = await mount();
    // The view choice moves to the configuration the card reads, through its upgrade.
    const fingerprint = (card as unknown as { _configFingerprint: string })._configFingerprint;

    await press(card, ANNA);

    expect(readView(fingerprint)).toBe('grid');
    expect(remembered(card)).toEqual([ANNA]);
    await press(card, ANNA);
    expect(readView(fingerprint)).toBe('grid');
    expect(remembered(card)).toEqual([]);
  });

  it('leave out any calendar the configuration no longer shows', async () => {
    storeBeforeV8(configFor(), { hidden: ['calendar.zoe', BEN] });
    const card = await mount();

    expect(describeChips(card).map(({ name, pressed }) => [name, pressed])).toEqual([
      ['Anna', 'true'],
      ['Ben', 'false'],
      [FAMILY, 'true'],
    ]);
  });

  it('are shared at once by another card with the same configuration', async () => {
    // Two cards with one configuration share one remembered choice. Each takes up what the
    // other hides, so neither writes a stale set over the other's on its next press.
    const first = await mount();
    const second = await mount();

    await press(first, BEN);
    expect(chip(second, BEN).getAttribute('aria-pressed')).toBe('false');
    expect(titles(second)).not.toContain('Football');

    await press(second, ANNA);
    expect(remembered(second)).toEqual([BEN, ANNA]);
    expect(chip(first, ANNA).getAttribute('aria-pressed')).toBe('false');
  });

  it('are not taken up from a card with another configuration', async () => {
    const first = await mount();
    const other = await mount({ title: 'Family' });

    await press(first, BEN);

    expect(chip(other, BEN).getAttribute('aria-pressed')).toBe('true');
  });

  it('are not read for a card without the legend', async () => {
    const config = configFor({
      ...LIST_ALONE,
      toolbar: { show: true, add_event: false, view_switcher: false, legend: false },
    });
    storeBeforeV8(config, { hidden: [BEN] });
    const card = await mount({}, { config });

    expect(titles(card)).toContain('Football');
    expect(localStorage.getItem(VIEW_CHOICE_BEFORE_V8)).toContain(BEN);
  });
});

//-----------------------------------------------------------------------------
// LEFT OUT
//-----------------------------------------------------------------------------

describe('a calendar left out of the legend', () => {
  /** Ben's events are drawn, and the filter has no place for him. */
  const BEN_OUT: Partial<Types.Config> = {
    entities: [
      { entity: ANNA, accent_color: '#e53935' },
      { entity: BEN, accent_color: '#1e88e5', show_in_legend: false },
      FAMILY,
    ],
  };

  /** Every calendar left out. */
  const ALL_OUT: Partial<Types.Config> = {
    entities: [ANNA, BEN, FAMILY].map((entity) => ({ entity, show_in_legend: false })),
  };

  const menuRows = (card: CardUnderTest) =>
    Array.from(root(card).querySelectorAll<HTMLElement>('.legend-menu-row')).map((row) =>
      unkey(row.dataset.calendar),
    );

  it('has no chip, and its events show as before', async () => {
    const card = await mount(BEN_OUT);

    expect(chips(card).map((button) => unkey(button.dataset.calendar))).toEqual([ANNA, FAMILY]);
    expect(titles(card)).toEqual(['Recycling', 'Dentist', 'Football', 'Team lunch', 'Team lunch']);

    // The control: the calendars still listed still hide.
    await press(card, ANNA);
    expect(titles(card)).toEqual(['Recycling', 'Football', 'Team lunch']);
  });

  it('has no row in the menu', async () => {
    const card = await mount({ ...BEN_OUT, toolbar: { ...LEGEND_ONLY, legend: 'menu' } });

    expect(menuRows(card)).toEqual([ANNA, FAMILY]);
  });

  it('is left out, or kept, by the first block of the calendar that says which', async () => {
    // Anna's first block says nothing and her second leaves her out; Family's first block keeps
    // it and its second would leave it out. One chip per calendar either way.
    const card = await mount({
      entities: [
        { entity: ANNA, event_type: 'timed' },
        { entity: ANNA, event_type: 'all_day', show_in_legend: false },
        BEN,
        { entity: FAMILY, show_in_legend: true },
        { entity: FAMILY, show_in_legend: false },
      ],
    });

    expect(chips(card).map((button) => unkey(button.dataset.calendar))).toEqual([BEN, FAMILY]);
  });

  it('shows its events where a device still remembers it as hidden', async () => {
    // Remembered from before it was left out, or announced by another card: a calendar with no
    // chip has no way back, so nothing may hide it. Anna, still listed, stays hidden.
    const config = configFor({ ...BEN_OUT, toolbar: { ...LEGEND_ONLY, legend: 'menu' } });
    storeBeforeV8(config, { hidden: [BEN, ANNA] });
    const card = await mount({}, { config });

    expect(titles(card)).toEqual(['Recycling', 'Football', 'Team lunch']);
    expect(menuRows(card)).toEqual([ANNA, FAMILY]);
    expect(legendButton(card)!.classList).toContain('filtered');

    window.dispatchEvent(
      new CustomEvent(LEGEND_CHANGED_EVENT, {
        // The card's own key for the migrated configuration, and Ben's profile key.
        detail: {
          fingerprint: (card as unknown as { _configFingerprint: string })._configFingerprint,
          hidden: [key(BEN)],
          stored: true,
          source: {},
        },
      }),
    );
    await settle(card);

    expect(titles(card)).toEqual(['Recycling', 'Dentist', 'Football', 'Team lunch', 'Team lunch']);
    // Nothing listed is hidden, so the button no longer says the card is filtered.
    expect(legendButton(card)!.classList).not.toContain('filtered');
  });

  it('is left out while the card is being edited too', async () => {
    const card = await mount(BEN_OUT, { flag: 'preview' });

    expect(chips(card).map((button) => unkey(button.dataset.calendar))).toEqual([ANNA, FAMILY]);
  });

  it.each(['chips', 'menu'] as const)(
    'takes the %s away once every calendar is left out, as legend: false does',
    async (legend) => {
      const header = (card: CardUnderTest) =>
        root(card)
          .querySelector('.header-container')!
          .outerHTML.replace(/<!--\?lit\$[0-9]+\$-->/g, '')
          .replace(/<!---->/g, '');
      const control = await mount({ ...ALL_OUT, title: 'Family', toolbar: LEGEND_OFF });
      const card = await mount({
        ...ALL_OUT,
        title: 'Family',
        toolbar: { ...LEGEND_ONLY, legend },
      });

      expect(root(card).querySelector('.toolbar-legend')).toBeNull();
      expect(legendButton(card)).toBeNull();
      expect(root(card).querySelector('.legend-menu')).toBeNull();
      expect(header(card)).toBe(header(control));
      expect(titles(card)).toEqual(titles(control));
    },
  );

  it('reads no hidden calendars once every calendar is left out', async () => {
    const config = configFor({ ...ALL_OUT, toolbar: { ...LEGEND_ONLY, legend: 'menu' } });
    storeBeforeV8(config, { hidden: [BEN] });
    const card = await mount({}, { config });

    expect(titles(card)).toContain('Football');
  });
});

//-----------------------------------------------------------------------------
// THE FOLD
//-----------------------------------------------------------------------------

describe('chips too wide for the heading row', () => {
  /** Chips, refresh and add, so the button has company at both ends of the action row. */
  const FOLDING: Types.ToolbarConfig = {
    show: true,
    legend: 'chips',
    refresh: true,
    navigation: false,
    reset: false,
    view_switcher: false,
  };

  /** Mount a card whose chips need 500px of the 360px its heading row leaves them, at 380px. */
  async function mountFolded(overrides: Partial<Types.Config> = {}): Promise<CardUnderTest> {
    stubLayout();
    Object.assign(layout, { card: 380, chips: 500 });
    return mount({ title: 'Family', toolbar: FOLDING, ...overrides });
  }

  it('stay out where they fit, first measured while the full-size window still grows', async () => {
    stubLayout();
    // 380px less 16px on either side and 20px for the month leave room for 328px.
    Object.assign(layout, { card: 380, chips: 300, rowPadding: 16, scale: 0.1 });
    vi.spyOn(HTMLElement.prototype, 'offsetWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.localName === 'calendar-card-pro-dev' ? layout.card : 0;
    });
    const card = await mount({ title: 'Family', toolbar: FOLDING });
    expect(chips(card)).toHaveLength(3);
  });

  it('fold into a button leading the action row, in the render after the measurement', async () => {
    const card = await mountFolded();
    const header = root(card).querySelector('.header-container')!;

    expect(root(card).querySelector('.toolbar-legend')).toBeNull();
    expect(chips(card)).toEqual([]);
    expect(header.className).toBe('header-container has-toolbar');
    expect(childClasses(header)).toEqual([
      'card-toolbar toolbar-actions',
      'card-toolbar toolbar-heading',
      'legend-status',
    ]);
    expect(controls(card, '.toolbar-start')).toEqual([
      'toolbar-button legend-button',
      'legend-menu checks',
      'toolbar-button add-event-button',
    ]);
    expect(controls(card, '.toolbar-end')).toEqual(['toolbar-button refresh-button']);
    expect(childClasses(headingRow(card))).toEqual(['toolbar-identity', 'toolbar-heading-end']);
    const button = legendButton(card)!;
    expect(button.getAttribute('aria-haspopup')).toBe('dialog');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    // Folded, it shows none of them, so its name counts every calendar it lists.
    expect(button.getAttribute('aria-label')).toBe('Calendar filter, 3 calendars');
    expect(button.getAttribute('title')).toBe('My calendars');
    // A calendar with a funnel: it says what it filters, where a bare funnel did not.
    expect(button.querySelector('path')!.getAttribute('d')).toBe(mdiCalendarFilter);
  });

  it('come back after a day whose name left them no room', async () => {
    stubLayout();
    Object.assign(layout, { card: 600, chips: 200, probe: 100 });
    const card = await mount({ title: 'Family', view: 'month', toolbar: FOLDING });
    const { _day: day } = card as unknown as {
      _day: { openDay(day: Date): void; leaveDay(): void };
    };
    expect(chips(card)).toHaveLength(3);
    await measure(card, 600);

    // Wide in its short form too.
    layout.probe = 720;
    day.openDay(new Date(2026, 5, 17));
    await settle(card);
    expect([chips(card).length, legendButton(card) !== null]).toEqual([0, true]);

    layout.probe = 100;
    day.leaveDay();
    await settle(card);
    expect(chips(card)).toHaveLength(3);
  });

  /**
   * The width at which the switcher names its views in words beside the fullest action row: five
   * commands (the folded filter and add, then reset, refresh and search), a gap between each two
   * in a group.
   */
  const ALL_LABELS =
    Constants.UI.TOOLBAR_SWITCHER_LABEL_MIN_WIDTH +
    5 * Constants.UI.TOOLBAR_COMMAND_WIDTH +
    3 * Constants.UI.TOOLBAR_COMMAND_GAP;

  it.each([
    {
      // The month in full and the arrows leave the chips room for two thirds of them.
      reading: 'with room for some of the chips',
      probe: 20,
      chips: 1.5 * (ALL_LABELS - 20 - LAYOUT_DEFAULTS.navigation),
      heading: 'card-toolbar toolbar-heading',
    },
    {
      // Too narrow for every month in full beside the arrows, so the month is short.
      reading: 'with the month shortened',
      probe: ALL_LABELS,
      chips: ALL_LABELS / 2,
      heading: 'card-toolbar toolbar-heading short-month',
    },
  ])("give way to exactly the menu's layout $reading, never to a part of them", async (row) => {
    // Wide enough for the switcher's words, so the comparison covers them.
    stubLayout();
    Object.assign(layout, { card: ALL_LABELS, probe: row.probe, chips: row.chips });
    const mountWith = async (legend: Types.ToolbarConfig['legend']) => {
      const card = await mount({
        title: 'Family',
        toolbar: { show: true, reset: true, refresh: true, legend },
      });
      await measure(card, ALL_LABELS);
      await nextFrame(card);
      return card;
    };
    const folded = await mountWith('chips');
    const menu = await mountWith('menu');

    expect(chips(folded)).toEqual([]);
    expect(root(folded).querySelector('.toolbar-legend')).toBeNull();
    expect(headingRow(folded).classList.contains('chips-shown')).toBe(false);

    // What the comparison covers: the button leads the action row, before add; the views are
    // words; reset, refresh and search end it; the month is in the form this width gives it.
    expect(controls(menu, '.toolbar-start')).toEqual([
      'toolbar-button legend-button',
      'legend-menu checks',
      'toolbar-button add-event-button',
    ]);
    expect(controls(menu, '.toolbar-end')).toEqual([
      'toolbar-button reset-button',
      'toolbar-button refresh-button',
      'toolbar-button search-button',
    ]);
    expect(legendButton(menu)!.getAttribute('title')).toBe('My calendars');
    expect(
      root(menu).querySelectorAll('.view-switcher-segment .toolbar-button-label'),
    ).toHaveLength(4);
    expect(headingRow(menu).className).toBe(row.heading);

    for (const selector of ['.toolbar-actions', '.toolbar-heading']) {
      expect(root(folded).querySelector(selector)!.outerHTML).toBe(
        root(menu).querySelector(selector)!.outerHTML,
      );
    }
  });

  it('measure their room from the month and the arrows, even once those overflow the row', async () => {
    // The longest month in full and the arrows already take more than the 380px card, so the
    // chips' own box is squeezed to nothing, and says nothing about how much wider the card
    // must be.
    stubLayout();
    Object.assign(layout, {
      card: 380,
      probe: 300,
      navigation: 104,
      chips: 300,
      gap: 8,
      rowPadding: 12,
      monthMargin: -4,
      lanePadding: 2,
      laneMargin: -4,
    });
    const card = await mount({ title: 'Family', toolbar: { ...LEGEND_ONLY, navigation: true } });

    expect(folded(card)).toBe(true);
    expect(chips(card)).toEqual([]);

    // The row, less its padding on both sides, the month in full pulled back by its margin,
    // the arrows and a gap either side of the chips, less the chips' padding on both sides,
    // which their negative margins give back: negative while the month and arrows overflow.
    const room = 380 - 2 * 12 - (300 - 4) - 104 - 2 * 8 - 2 * 2 + 2 * 4;
    expect(room).toBeLessThan(0);
    const unfoldAt = Math.ceil(380 + 300 - room) + Constants.UI.LEGEND_UNFOLD_MARGIN;

    await measure(card, unfoldAt - 1);
    await nextFrame(card);
    expect(folded(card)).toBe(true);

    await measure(card, unfoldAt);
    await nextFrame(card);
    expect(folded(card)).toBe(false);
    expect(chips(card)).toHaveLength(3);
  });

  it('conclude nothing from a card that is not laid out', async () => {
    stubLayout();
    const card = await mount({ title: 'Family', toolbar: FOLDING });

    expect(root(card).querySelector('.toolbar-legend')).not.toBeNull();
    expect(folded(card)).toBe(false);
  });

  it('are drawn again a frame after the card is wide enough for them, and not before', async () => {
    // Folded at 380px with 140px missing, so the chips fit from 520px; the margin makes it
    // 522px, so a card resting on the boundary is not judged to fit and then not.
    const card = await mountFolded();
    const unfoldAt = 380 + (500 - 360) + Constants.UI.LEGEND_UNFOLD_MARGIN;

    await measure(card, unfoldAt - 1);
    await nextFrame(card);
    expect(folded(card)).toBe(true);

    layout.chips = 400;
    const observer = RecordingResizeObserver.instances.find(({ observed }) =>
      observed.includes(card),
    )!;
    layout.card = unfoldAt;
    observer.callback([{ contentRect: { width: unfoldAt } }]);
    // A render the resize causes, as a label threshold crossed with it would.
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    await settle(card);
    // The resize alone changes nothing: a fold changes the card's height, which must not
    // happen while the browser is delivering resize observations.
    expect(folded(card)).toBe(true);

    await nextFrame(card);
    expect(folded(card)).toBe(false);
    expect(root(card).querySelector('.toolbar-legend')).not.toBeNull();
  });

  it('fold again from a wider width when an unfold still does not fit', async () => {
    const card = await mountFolded();
    const unfoldAt = 380 + (500 - 360) + Constants.UI.LEGEND_UNFOLD_MARGIN;

    // Wide enough by the old reading, but a font has made the chips wider meanwhile.
    layout.chips = unfoldAt + 80;
    await measure(card, unfoldAt);
    await nextFrame(card);
    expect(folded(card)).toBe(true);

    // Not drawn again at the width that just failed, nor a little above it.
    await measure(card, unfoldAt + 50);
    await nextFrame(card);
    expect(folded(card)).toBe(true);
  });

  it('do not unfold again at a width where drawing the chips narrowed the card', async () => {
    // Drawing the chips makes the page tall enough for a 15px scrollbar, which narrows the
    // card under the chips it just drew. They fold, the scrollbar goes, the card is as wide as
    // before, and without this they would unfold again, every other frame, for good.
    const card = await mountFolded();
    const unfoldAt = 380 + (500 - 360) + Constants.UI.LEGEND_UNFOLD_MARGIN;
    const frames = async () => {
      for (let frame = 0; frame < 6; frame += 1) await nextFrame(card);
    };
    layout.scrollbar = 15;

    // Wide enough for the chips without the scrollbar, and not with it.
    await measure(card, unfoldAt);
    await frames();
    expect(folded(card)).toBe(true);

    // Wide enough with it: drawn, and they stay.
    await measure(card, unfoldAt + 18);
    await frames();
    expect(folded(card)).toBe(false);
    expect(root(card).querySelector('.toolbar-legend')).not.toBeNull();
  });

  it('name a chip whose name is cut short in a tooltip, and no other', async () => {
    stubLayout();
    vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return this.textContent?.trim() === 'Ben' ? 300 : 0;
    });
    const card = await mount({ title: 'Family' });

    expect(chip(card, BEN).getAttribute('title')).toBe('Ben');
    expect(chip(card, ANNA).hasAttribute('title')).toBe(false);
  });

  it('fold on a card narrowed below them a frame after the resize', async () => {
    stubLayout();
    Object.assign(layout, { card: 900, chips: 500 });
    const card = await mount({ title: 'Family', toolbar: FOLDING });
    expect(folded(card)).toBe(false);

    // The first width the card hears of re-renders the toolbar at once.
    layout.card = 380;
    RecordingResizeObserver.instances
      .find(({ observed }) => observed.includes(card))!
      .callback([{ contentRect: { width: 380 } }]);
    await settle(card);
    // Not inside the browser's delivery of the resize: that render leaves the chips as they are.
    expect(folded(card)).toBe(false);

    await nextFrame(card);
    expect(folded(card)).toBe(true);
  });

  it('are measured again when a calendar is renamed', async () => {
    const card = await mountFolded();

    layout.chips = 300;
    card.hass = hass({ [ANNA]: 'Anna', [BEN]: 'Benjamin' });
    await settle(card);

    expect(folded(card)).toBe(false);
    expect(chip(card, BEN).querySelector('.legend-chip-label')!.textContent!.trim()).toBe(
      'Benjamin',
    );
  });

  it('leave a button that carries a mark while a calendar is hidden', async () => {
    storeBeforeV8(configFor({ title: 'Family', toolbar: FOLDING }), { hidden: [BEN] });
    const card = await mountFolded();

    expect(legendButton(card)!.classList).toContain('filtered');
  });

  it('leave a button that stays an icon however wide the card, counting what it lists', async () => {
    const card = await mountFolded();
    // Keep the fold while the card grows: the chips are wider than any card here.
    layout.chips = 5000;

    for (const width of [400, 2000]) {
      await measure(card, width);
      expect(legendButton(card)!.querySelector('.toolbar-button-label'), `${width}px`).toBeNull();
      expect(legendButton(card)!.getAttribute('aria-label')).toBe('Calendar filter, 3 calendars');
      expect(legendButton(card)!.getAttribute('title')).toBe('My calendars');
    }
  });
});

describe('chips that do not all fit, while three of them do', () => {
  const LEO = 'calendar.leo';
  const MIA = 'calendar.mia';
  const FOLDING: Types.ToolbarConfig = {
    show: true,
    legend: 'chips',
    refresh: true,
    navigation: false,
    reset: false,
    view_switcher: false,
  };

  /**
   * Five chips 80px wide, 5px apart, 420px in all, at 380px: chips that fit have 344px, and the
   * strip 324px, more than the 250px three of them need.
   */
  async function mountStrip(): Promise<CardUnderTest> {
    stubLayout();
    Object.assign(layout, { card: 380, chips: 420, chip: 80, gap: 8 });
    return mount({
      title: 'Family',
      toolbar: FOLDING,
      entities: [ANNA, BEN, FAMILY, LEO, MIA],
    });
  }

  const lane = (card: CardUnderTest) => root(card).querySelector<HTMLElement>('.toolbar-legend');

  it('scroll in a strip beside the filter button, named with every calendar it lists', async () => {
    const card = await mountStrip();

    expect(lane(card)!.className).toBe('toolbar-legend scrolls');
    expect(headingRow(card).className).toBe(
      'card-toolbar toolbar-heading chips-shown chips-scroll',
    );
    expect(chips(card)).toHaveLength(5);
    // Every chip stays a toggle in a named group, whether scrolled out of sight or not.
    expect(lane(card)!.getAttribute('role')).toBe('group');
    expect(lane(card)!.getAttribute('aria-label')).toBe('My calendars');
    expect(controls(card, '.toolbar-start')).toEqual([
      'toolbar-button legend-button',
      'legend-menu checks',
      'toolbar-button add-event-button',
    ]);
    expect(legendButton(card)!.getAttribute('aria-label')).toBe('Calendar filter, 5 calendars');
    expect(legendButton(card)!.getAttribute('title')).toBe('My calendars');
    // The menu it opens is the folded legend's, every calendar in it.
    expect(root(card).querySelectorAll('dialog.legend-menu .legend-menu-row')).toHaveLength(5);
  });

  it('take the vertical wheel only while they scroll', async () => {
    const card = await mountStrip();
    const strip = lane(card)!;
    Object.defineProperties(strip, {
      scrollWidth: { get: () => 420 },
      clientWidth: { get: () => 324 },
    });
    const turn = () => {
      const event = new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaY: 50 });
      chips(card)[0].dispatchEvent(event);
      return event.defaultPrevented;
    };
    expect(turn()).toBe(true);

    await measure(card, 500);
    await nextFrame(card);
    expect(lane(card)!.classList.contains('scrolls')).toBe(false);
    expect(turn()).toBe(false);
  });

  it('fold below three, and scroll again a margin past the width that holds three', async () => {
    const card = await mountStrip();

    // At 300px the strip has 244px of the 250px: 6px short, so it scrolls again from 308px.
    await measure(card, 300);
    await nextFrame(card);
    expect(lane(card)).toBeNull();
    // Folded, the button keeps the count it had beside the strip.
    expect(legendButton(card)!.getAttribute('aria-label')).toBe('Calendar filter, 5 calendars');

    await measure(card, 307);
    await nextFrame(card);
    expect(lane(card)).toBeNull();

    await measure(card, 308);
    await nextFrame(card);
    expect(lane(card)!.className).toBe('toolbar-legend scrolls');
  });

  it.each([
    ['Month', { view: 'month' }],
    ["Grid's Day", { view: 'time_grid', time_grid: { days_to_show: 1 } }],
  ])('leave the name of %s in full, and stand still from month to month', async (_, view) => {
    stubLayout();
    Object.assign(layout, { card: 420, chips: 420, chip: 80, gap: 8 });
    const card = await mount({
      ...view,
      title: 'Family',
      toolbar: FOLDING,
      entities: [ANNA, BEN, FAMILY, LEO, MIA],
    } as Partial<Types.Config>);
    expect(lane(card)!.className).toBe('toolbar-legend scrolls');

    // Every month in the form drawn keeps its room, with the picker's arrow after it.
    const month = headingRow(card).querySelector('.toolbar-month')!;
    expect(month.querySelectorAll('.toolbar-month-reserve > span')).toHaveLength(12);
    const after = (part: string) =>
      getComputedStyle(month.querySelector(part)!).getPropertyValue('padding-inline-end');
    expect([after('.toolbar-month-slot'), after('.toolbar-month-reserve')]).toEqual([
      '24px',
      '24px',
    ]);

    // That arrow is 24px of the row, so three chips need as much more than in List (308px).
    await measure(card, 300);
    await nextFrame(card);
    expect(lane(card)).toBeNull();
    expect(month.querySelector('.toolbar-month-reserve')).toBeNull();
    await measure(card, 331);
    await nextFrame(card);
    expect(lane(card)).toBeNull();
    await measure(card, 332);
    await nextFrame(card);
    expect(lane(card)!.className).toBe('toolbar-legend scrolls');
  });

  it('are drawn as they always were once they all fit', async () => {
    const card = await mountStrip();
    const box = lane(card)!;
    Object.defineProperties(box, {
      scrollWidth: { configurable: true, get: () => 420 },
      clientWidth: { configurable: true, get: () => 324 },
      offsetWidth: { configurable: true, get: () => 324 },
      offsetHeight: { configurable: true, get: () => 44 },
      clientHeight: { configurable: true, get: () => 44 },
    });
    measureEdges(box);
    expect(box.style.maskImage).toContain('24px');

    await measure(card, 500);
    await nextFrame(card);
    expect(lane(card)).toBe(box);
    // As its resize observer would, which nothing reports to here.
    measureEdges(box);
    expect(box.className).toBe('toolbar-legend');
    expect(box.style.cssText).toBe('');
    expect(headingRow(card).className).toBe('card-toolbar toolbar-heading chips-shown');
  });

  it('stay a strip in forced colors, whose edge lines leave its room as it was', async () => {
    // A pixel short of fitting: a line read as room would make them fit, then scroll again once
    // the fit cleared it, on every update.
    stubLayout();
    Object.assign(layout, { card: 380, chips: 345, chip: 80, gap: 8, forced: true });
    const card = await mount({
      title: 'Family',
      toolbar: FOLDING,
      entities: [ANNA, BEN, FAMILY, LEO, MIA],
    });
    expect(lane(card)!.className).toBe('toolbar-legend scrolls');
    const strip = lane(card)!;
    Object.defineProperties(strip, {
      scrollWidth: { get: () => 345 },
      clientWidth: { get: () => 324 },
    });
    strip.scrollLeft = 10;
    const forms: string[] = [];
    const observer = new MutationObserver(() => forms.push(strip.className));
    observer.observe(strip, { attributes: true, attributeFilter: ['class'] });

    for (let update = 0; update < 3; update += 1) {
      (card as unknown as { requestUpdate(): void }).requestUpdate();
      await settle(card);
    }
    observer.disconnect();
    expect(forms).toEqual([]);
    expect(legendButton(card)).not.toBeNull();
  });

  it('are judged again when a calendar is renamed, drawn as chips that fit first', async () => {
    const card = await mountStrip();
    const renders: string[] = [];
    const observer = new MutationObserver(() => renders.push(lane(card)?.className ?? 'none'));
    observer.observe(root(card), { subtree: true, attributes: true, attributeFilter: ['class'] });

    card.hass = hass({ [ANNA]: 'Anna', [BEN]: 'Benjamin' });
    await settle(card);
    observer.disconnect();
    expect(renders).toContain('toolbar-legend');
    expect(lane(card)!.className).toBe('toolbar-legend scrolls');
  });
});

describe('the chips of a card with people, at tablet width', () => {
  const LEO = 'calendar.leo';
  const MIA = 'calendar.mia';
  const PEOPLE: Types.Identity[] = [
    { id: 'maya', kind: 'person', name: 'Maya', color: '#e91e63' },
    { id: 'ben', kind: 'person', name: 'Ben', label: 'mdi:coffee', color: '#3f51b5' },
    { id: 'leo', kind: 'person', name: 'Leo', color: '#00897b' },
  ];
  const TOOLBAR: Types.ToolbarConfig = { ...LEGEND_ONLY, navigation: true };

  // A card with lists waits for todos.js before it first draws (`FIRST_PAINT_HOLD`), which never
  // arrives here.
  const HOLD = Constants.TIMING.FIRST_PAINT_HOLD;
  beforeAll(() => {
    Constants.TIMING.FIRST_PAINT_HOLD = 0;
  });
  afterAll(() => {
    Constants.TIMING.FIRST_PAINT_HOLD = HOLD;
  });

  /** A café's: three people who hold nothing, the shared calendar, and Café's list. */
  const CAFE: Partial<Types.Config> = {
    identities: [
      ...PEOPLE,
      { id: 'cafe', kind: 'shared', name: 'Café', label: 'mdi:coffee-maker', color: '#8d6e63' },
    ],
    // A profile holding nothing draws no chip, so each person holds a calendar.
    entities: [
      { entity: ANNA, belongs_to: 'maya' },
      { entity: BEN, belongs_to: 'ben' },
      { entity: LEO, belongs_to: 'leo' },
      { entity: FAMILY, name: 'Shifts & Bookings', accent_color: '#ffb300' },
    ],
    todo_lists: [{ entity: 'todo.cafe', name: 'Café', belongs_to: 'cafe' }],
  };

  /** A family's: people holding calendars, a shared space, and calendars of no one's. */
  const FAMILY_OF_MANY: Partial<Types.Config> = {
    identities: [
      { id: 'anna', kind: 'person', name: 'Anna', color: '#e91e63' },
      { id: 'ben', kind: 'person', name: 'Ben', color: '#3f51b5' },
      { id: 'household', kind: 'shared', name: 'Household', label: 'mdi:home', color: '#8d6e63' },
    ],
    entities: [
      { entity: ANNA, belongs_to: 'anna' },
      { entity: BEN, belongs_to: 'ben' },
      { entity: FAMILY, belongs_to: 'household' },
      { entity: LEO, label: 'mdi:trash-can' },
      { entity: MIA, label: 'mdi:beach' },
    ],
    todo_lists: [{ entity: 'todo.household', name: 'Household', belongs_to: 'household' }],
  };

  /**
   * The heading row a 960px card leaves beside its docked sidebar, as Chromium measured it: 632px,
   * the month's widest name 210px, the arrows 80px, Only's control 79px, and chips 65px wide that
   * need 417px in all. Chips that fit have 239px, the strip 219px, and three chips with their
   * gaps 205px.
   */
  async function mountAt(config: Partial<Types.Config>): Promise<CardUnderTest> {
    stubLayout();
    Object.assign(layout, {
      card: 632,
      probe: 210,
      navigation: 80,
      chips: 417,
      chip: 65,
      gap: 8,
      lanePadding: 4,
      laneMargin: -4,
      only: 79,
    });
    return mount({ title: 'Café & Shop', toolbar: TOOLBAR, ...config });
  }

  const lane = (card: CardUnderTest) => root(card).querySelector<HTMLElement>('.toolbar-legend');

  for (const [shape, config, count] of [
    ['a café’s', CAFE, 5],
    ['a family’s', FAMILY_OF_MANY, 5],
  ] as const) {
    it(`scroll in a strip on ${shape} card, the filter's button beside them`, async () => {
      const card = await mountAt(config);

      // Charging the strip both fades as well asked for 237px of its 219px, and drew no chips.
      expect(lane(card)!.className).toBe('toolbar-legend scrolls');
      expect(chips(card)).toHaveLength(count);
      // Only is chosen in the filter's menu, never from the strip (RD3 §8).
      expect(headingRow(card).querySelector('.legend-only-control')).toBeNull();
      expect(legendButton(card)).not.toBeNull();
    });
  }

  it('still fold on a phone, and scroll again once the card is wide enough', async () => {
    const card = await mountAt(CAFE);

    await measure(card, 390);
    await nextFrame(card);
    expect(lane(card)).toBeNull();
    expect(chips(card)).toHaveLength(0);

    await measure(card, 632);
    await nextFrame(card);
    expect(lane(card)!.className).toBe('toolbar-legend scrolls');
  });
});

//-----------------------------------------------------------------------------
// THE MENU
//-----------------------------------------------------------------------------

describe("the menu the legend's button opens", () => {
  const MENU: Types.ToolbarConfig = { ...LEGEND_ONLY, legend: 'menu' };

  async function mountMenu(overrides: Partial<Types.Config> = {}): Promise<CardUnderTest> {
    return mount({ title: 'Family', toolbar: MENU, ...overrides });
  }

  const button = (card: CardUnderTest) => legendButton(card)!;
  const dialog = (card: CardUnderTest) =>
    root(card).querySelector<HTMLDialogElement>('dialog.legend-menu')!;
  const row = (card: CardUnderTest, id: string) =>
    root(card).querySelector<HTMLInputElement>(
      `.legend-menu-row[data-calendar="${key(id)}"] .legend-menu-check`,
    )!;

  async function open(card: CardUnderTest): Promise<void> {
    button(card).click();
    await settle(card);
  }

  /** Report the button and the menu at fixed places, as a browser would lay them out. */
  function placeButtonAndMenu(card: CardUnderTest): void {
    // Own properties, since happy-dom lays nothing out.
    Object.defineProperty(button(card), 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ left: 300, top: 50, right: 336, bottom: 86, width: 36, height: 36 }),
    });
    Object.defineProperty(dialog(card), 'getBoundingClientRect', {
      configurable: true,
      value: () => ({ left: 0, top: 0, right: 200, bottom: 150, width: 200, height: 150 }),
    });
  }

  it('opens as a modal list of every calendar, each a checkbox', async () => {
    const card = await mountMenu();
    const showModal = vi.spyOn(HTMLDialogElement.prototype, 'showModal');
    await open(card);

    // Modal, because that is what reaches the top layer past the card's clipping.
    expect(showModal).toHaveBeenCalledTimes(1);
    expect(dialog(card).open).toBe(true);
    expect(button(card).getAttribute('aria-expanded')).toBe('true');
    expect(dialog(card).getAttribute('aria-label')).toBe('My calendars');
    const rows = Array.from(root(card).querySelectorAll('.legend-menu-row')).map((element) => [
      element.querySelector('.legend-menu-label')!.textContent!.trim(),
      (element.querySelector('input') as HTMLInputElement).checked,
    ]);
    expect(rows).toEqual([
      ['Anna', true],
      ['Ben', true],
      [FAMILY, true],
    ]);
  });

  it('lists each calendar by the name the configuration gives it, else by Home Assistant’s', async () => {
    const card = await mountMenu({
      entities: [
        { entity: ANNA, accent_color: '#e53935', name: 'Anna at work' },
        { entity: BEN, accent_color: '#1e88e5' },
        { entity: FAMILY, name: 'Home' },
      ],
    });
    await open(card);

    const rows = Array.from(root(card).querySelectorAll('.legend-menu-row')).map((element) => [
      unkey((element as HTMLElement).dataset.calendar),
      element.querySelector('.legend-menu-label')!.textContent!.trim(),
    ]);
    expect(rows).toEqual([
      [ANNA, 'Anna at work'],
      [BEN, 'Ben'],
      [FAMILY, 'Home'],
    ]);
  });

  it('hides a calendar from its checkbox, and stays open on the same node', async () => {
    const card = await mountMenu();
    await open(card);
    const node = dialog(card);

    row(card, BEN).click();
    await settle(card);

    expect(titles(card)).not.toContain('Football');
    expect(row(card, BEN).checked).toBe(false);
    expect(dialog(card)).toBe(node);
    expect(node.open).toBe(true);
    expect(button(card).classList).toContain('filtered');
  });

  it("is placed beside its button, its left edge on the button's", async () => {
    const card = await mountMenu();
    placeButtonAndMenu(card);

    await open(card);

    expect([dialog(card).style.left, dialog(card).style.top]).toEqual(['300px', '90px']);
  });

  it("puts its right edge on the button's in a card read right to left", async () => {
    const card = await mountMenu();
    placeButtonAndMenu(card);
    const realStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const style = realStyle(element, pseudo);
      return element === button(card)
        ? ({ ...style, direction: 'rtl' } as CSSStyleDeclaration)
        : style;
    });

    await open(card);

    // The button ends at 336px, so the 200px menu starts at 136px.
    expect([dialog(card).style.left, dialog(card).style.top]).toEqual(['136px', '90px']);
  });

  it('keeps where a long list was scrolled to when the card updates under it', async () => {
    const card = await mountMenu();
    await open(card);
    let scrolled = 120;
    Object.defineProperty(dialog(card).querySelector('.legend-menu-list'), 'scrollTop', {
      configurable: true,
      get: () => scrolled,
      set: (value: number) => {
        scrolled = value;
      },
    });
    // A real menu measured with its height cleared has nothing to scroll, and is back at its
    // top by the time it is measured.
    Object.defineProperty(dialog(card), 'getBoundingClientRect', {
      configurable: true,
      value: () => {
        scrolled = 0;
        return { left: 0, top: 0, right: 200, bottom: 600, width: 200, height: 600 };
      },
    });

    card.hass = hass();
    await settle(card);

    expect(scrolled).toBe(120);
  });

  it.each([188, 117])(
    'turns a page to the next row not shown clear of the fades, none passed over (%ipx high)',
    async (height) => {
      const card = await mountMenu();
      await open(card);
      const list = dialog(card).querySelector<HTMLElement>('.legend-menu-list')!;
      // Twenty rows of 44px, 2px apart, over a box that fades 32px at either edge.
      list.replaceChildren(
        ...Array.from({ length: 20 }, () => {
          const each = document.createElement('div');
          each.className = 'legend-menu-row';
          return each;
        }),
      );
      const rows = [...list.children];
      const end = 20 * 46 - 2 - height;
      let top = 0;
      Object.defineProperty(list, 'scrollTop', {
        configurable: true,
        get: () => top,
        set: (to: number) => (top = Math.max(0, Math.min(end, to))),
      });
      list.getBoundingClientRect = () => new DOMRect(0, 0, 200, height);
      rows.forEach((each, index) => {
        each.getBoundingClientRect = () => new DOMRect(0, index * 46 - top, 200, 44);
      });
      const clear = () =>
        rows.flatMap((each, index) => {
          const box = each.getBoundingClientRect();
          const from = top > 0 ? 32 : 0;
          return box.top >= from - 1 && box.bottom <= height - (top < end ? 32 : 0) + 1
            ? [index]
            : [];
        });
      for (const name of ['PageDown', 'PageUp']) {
        const seen = new Set(clear());
        let presses = 0;
        for (let at = -1; at !== top; presses += 1) {
          at = top;
          dialog(card).dispatchEvent(new KeyboardEvent('keydown', { key: name, cancelable: true }));
          clear().forEach((index) => seen.add(index));
        }
        expect(seen.size, name).toBe(20);
        expect(presses, name).toBeLessThan(height > 150 ? 12 : 22);
      }
    },
  );

  it('closes when the card changes width under it', async () => {
    const card = await mountMenu();
    await measure(card, 380);
    await open(card);

    await measure(card, 381);

    expect(dialog(card).open).toBe(false);
  });

  it('stays open through an update that has nothing to do with it', async () => {
    const card = await mountMenu();
    await open(card);
    const node = dialog(card);

    card.hass = hass();
    await settle(card);

    expect(dialog(card)).toBe(node);
    expect(node.open).toBe(true);
  });

  it('closes on Escape and hands focus back to its button', async () => {
    const card = await mountMenu();
    await open(card);

    dialog(card).dispatchEvent(new Event('cancel'));
    dialog(card).close();
    await settle(card);

    expect(dialog(card).open).toBe(false);
    expect(button(card).getAttribute('aria-expanded')).toBe('false');
    expect(root(card).activeElement).toBe(button(card));
  });

  it('closes on a press outside it, and not on one on its own padding', async () => {
    const card = await mountMenu();
    await open(card);
    vi.spyOn(dialog(card), 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 100,
      right: 300,
      bottom: 300,
      width: 200,
      height: 200,
    } as DOMRect);

    dialog(card).dispatchEvent(new MouseEvent('click', { clientX: 150, clientY: 150 }));
    expect(dialog(card).open).toBe(true);

    dialog(card).dispatchEvent(new MouseEvent('click', { clientX: 500, clientY: 150 }));
    await settle(card);
    expect(dialog(card).open).toBe(false);
    expect(root(card).activeElement).toBe(button(card));
  });

  it('keeps a press on its button, or inside it, from becoming a press on the card', async () => {
    const card = await mountMenu({ tap_action: { action: 'more-info' } });
    const fired: Event[] = [];
    card.addEventListener('hass-action', (ev) => fired.push(ev));

    tapWithPointer(button(card));
    tapWithPointer(dialog(card));
    expect(fired).toEqual([]);

    // The control: the same press on the days is the card's.
    tapWithPointer(root(card).querySelector('.content-container')!);
    expect(fired).toHaveLength(1);
  });

  it('closes on a second press of its button', async () => {
    const card = await mountMenu();
    await open(card);
    await open(card);

    expect(dialog(card).open).toBe(false);
    expect(button(card).getAttribute('aria-expanded')).toBe('false');
  });

  /** Open the menu with a click a pointer made, which counts one press. */
  async function press(card: CardUnderTest): Promise<void> {
    button(card).dispatchEvent(
      new MouseEvent('click', { detail: 1, bubbles: true, composed: true }),
    );
    await settle(card);
  }

  it('takes focus itself when a press opens it, so nothing in it is focused by a press', async () => {
    // WebKit counts the dialog's own choice of its first control as keyboard focus, and rang
    // that control, then the first calendar, after a click. The menu draws no ring of its own,
    // and Tab reaches Show all, its first control, from it.
    const card = await mountMenu();
    const focus = vi.spyOn(dialog(card), 'focus');

    await press(card);

    expect(dialog(card).open).toBe(true);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(focus).toHaveBeenCalledWith({ preventScroll: true });
    expect(root(card).activeElement).toBe(dialog(card));
    expect(dialog(card).getAttribute('tabindex')).toBe('-1');
  });

  it('leaves focus where the dialog puts it when a key opens it', async () => {
    // Enter and Space click a button with no presses counted, and the dialog's own choice is
    // where a keyboard wants to be: whichever of Show all and Hide all is on offer.
    const card = await mountMenu();
    const focus = vi.spyOn(dialog(card), 'focus');

    button(card).dispatchEvent(
      new MouseEvent('click', { detail: 0, bubbles: true, composed: true }),
    );
    await settle(card);

    expect(dialog(card).open).toBe(true);
    expect(focus).not.toHaveBeenCalled();
  });

  it('gives its button focus without a ring after a press opened it and a press outside closed it', async () => {
    // The menu held focus, which WebKit carries over to the button as the keyboard's when a
    // script focuses it, so a plain focus rang the button after nothing but presses; leaving it
    // to the browser put focus back on the card, which a press had focused, and rang the card.
    const card = await mountMenu();
    await press(card);
    const focus = vi.spyOn(button(card), 'focus');
    vi.spyOn(dialog(card), 'getBoundingClientRect').mockReturnValue({
      left: 100,
      top: 100,
      right: 300,
      bottom: 300,
      width: 200,
      height: 200,
    } as DOMRect);

    dialog(card).dispatchEvent(new MouseEvent('click', { clientX: 500, clientY: 150 }));
    await settle(card);

    expect(dialog(card).open).toBe(false);
    expect(button(card).getAttribute('aria-expanded')).toBe('false');
    expect(focus.mock.calls).toEqual([[{ preventScroll: true, focusVisible: false }]]);
  });

  it('still hands focus back to its button on Escape after a press opened it', async () => {
    const card = await mountMenu();
    await press(card);
    expect(root(card).activeElement).toBe(dialog(card));

    dialog(card).dispatchEvent(new Event('cancel'));
    dialog(card).close();
    await settle(card);

    expect(dialog(card).open).toBe(false);
    expect(root(card).activeElement).toBe(button(card));
  });

  it('closes on a scroll of the page that moves its button, and not on one inside it', async () => {
    const card = await mountMenu();
    await open(card);

    dialog(card).dispatchEvent(new Event('scroll', { composed: true }));
    expect(dialog(card).open).toBe(true);

    // happy-dom lays nothing out, so the scroll moves the button by hand.
    vi.spyOn(button(card), 'getBoundingClientRect').mockReturnValue({
      top: -40,
      left: 0,
      right: 36,
      bottom: -4,
      width: 36,
      height: 36,
    } as DOMRect);
    window.dispatchEvent(new Event('scroll'));
    await settle(card);
    expect(dialog(card).open).toBe(false);
  });

  it('closes when editing starts, and opens on nothing while it lasts', async () => {
    const card = await mountMenu();
    await open(card);

    card.editMode = true;
    await settle(card);
    expect(dialog(card).open).toBe(false);

    await open(card);
    expect(dialog(card).open).toBe(false);
  });

  it('closes before the card hides itself', async () => {
    // Every calendar shown again and nothing to show: hide_when_empty acts, and a modal menu
    // left open over a hidden card would keep the page inert under nothing.
    answerFromFixture({});
    storeBeforeV8(configFor({ title: 'Family', toolbar: MENU, hide_when_empty: true }), {
      hidden: [BEN],
    });
    const card = await mountMenu({ hide_when_empty: true });
    expect(card.hidden).toBe(false);
    await open(card);

    row(card, BEN).click();
    await settle(card);

    expect(card.hidden).toBe(true);
    expect(dialog(card).open).toBe(false);
  });

  it('closes when the configuration takes the legend away, and when the card leaves the page', async () => {
    const card = await mountMenu();
    await open(card);
    const node = dialog(card);

    // The toolbar stays, with its default controls; only the legend goes.
    card.setConfig(configFor({ title: 'Family', toolbar: { show: true, legend: false } }));
    await settle(card);
    expect(node.open).toBe(false);

    card.setConfig(configFor({ title: 'Family', toolbar: MENU }));
    await settle(card);
    await open(card);
    const again = dialog(card);
    expect(again.open).toBe(true);

    card.remove();
    expect(again.open).toBe(false);
  });

  /** The colors a theme gives the menu, as the browser computes them on the dialog. */
  interface MenuColors {
    surface: string;
    ink: string;
    page: string;
    image?: string;
    /** The card background as written, where it is no plain color; the surface otherwise. */
    value?: string;
  }

  /**
   * Compute the menu's colors from a theme, as a browser would: the card background and the page
   * color on the two hidden stand-ins drawn inside the menu, and the menu's text. happy-dom
   * resolves no theme variables, so those are stubbed; everything else computes as it does, the
   * dialog's own background included, which is not the theme's here, so a painter reading the
   * menu's own background rather than its stand-in's reads nothing. The stand-ins are told by
   * their class, so a probe added for each read gets the color too, and the tests that count
   * added elements fail on the count rather than on the paint when one comes back.
   */
  function themeTheMenu(card: CardUnderTest, colors: MenuColors): void {
    const realStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const style = realStyle(element, pseudo);
      if (element.parentNode === dialog(card) && element.matches('.legend-menu-page')) {
        return { ...style, backgroundColor: colors.page } as CSSStyleDeclaration;
      }
      if (element.parentNode === dialog(card) && element.matches('.legend-menu-surface')) {
        const value = colors.value ?? colors.image ?? colors.surface;
        return {
          ...style,
          backgroundColor: colors.surface,
          backgroundImage: colors.image ?? 'none',
          getPropertyValue: (name: string) =>
            name === '--calendar-card-surface-value' ? value : style.getPropertyValue(name),
        } as CSSStyleDeclaration;
      }
      if (element !== dialog(card)) return style;
      return { ...style, color: colors.ink } as CSSStyleDeclaration;
    });
  }

  /** The opaque color handed to the stylesheet for the menu's background color, or ''. */
  function surfaceOf(card: CardUnderTest): string {
    return dialog(card).style.getPropertyValue('--calendar-card-legend-menu-surface');
  }

  /**
   * A 2D canvas that reads back the one color painted on it, for the `#rrggbb`, `rgb()` and
   * `rgba()` forms a browser serializes a computed color in. happy-dom has no canvas; a value
   * it cannot read leaves the previous fill style in place, as a browser's canvas does.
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

  /** A card background at 40% over a dark gray page, with white text. */
  const SEE_THROUGH: MenuColors = {
    surface: 'rgba(10, 10, 10, 0.4)',
    ink: 'rgb(255, 255, 255)',
    page: '#2c2c2e',
  };

  /** Home Assistant's default dark theme. */
  const OPAQUE: MenuColors = {
    surface: 'rgb(28, 28, 28)',
    ink: 'rgb(225, 225, 225)',
    page: '#111111',
  };

  it("paints itself opaque, over the page color, where the theme's card background is see-through", async () => {
    // The menu floats over the events, with nothing of the wallpaper or the blur such a theme
    // puts behind its cards, so a see-through surface shows the events through every row.
    const card = await mountMenu();
    stubCanvas();
    themeTheMenu(card, SEE_THROUGH);

    await open(card);

    expect(surfaceOf(card)).toBe('rgb(30, 30, 32)');
  });

  it("leaves an opaque theme's menu exactly as the stylesheet paints it", async () => {
    // Its own color goes back unchanged, rather than nothing: the stylesheet's fallback is the
    // theme's card background, which a theme may write as a shorthand, `#1c1c1c no-repeat` say,
    // and a shorthand is no background color, so the fallback would leave the menu transparent.
    const card = await mountMenu();
    stubCanvas();
    themeTheMenu(card, OPAQUE);

    await open(card);

    expect(surfaceOf(card)).toBe('rgb(28, 28, 28)');
  });

  it('leaves a card background that is an opaque gradient as it is', async () => {
    // The computed background color under a gradient is transparent whether the gradient is
    // or not, so it is the stops that say this one covers the menu. Nothing is laid under it:
    // its own color goes back unchanged, transparent, because the stylesheet's fallback cannot
    // take a background color out of a value that also draws an image (`surfaceColor`).
    const card = await mountMenu();
    stubCanvas();
    themeTheMenu(card, {
      ...OPAQUE,
      surface: 'rgba(0, 0, 0, 0)',
      image: 'linear-gradient(rgb(18, 52, 86), rgb(254, 220, 186))',
    });

    await open(card);

    expect(surfaceOf(card)).toBe('rgba(0, 0, 0, 0)');
  });

  it('hands back the color of an opaque card background that also draws an image', async () => {
    // A background value with an image and a color is no background color, so without this the
    // fallback would drop the color and leave only the image.
    const card = await mountMenu();
    stubCanvas();
    themeTheMenu(card, {
      ...OPAQUE,
      image: 'url("https://example.com/card.png")',
    });

    await open(card);

    expect(surfaceOf(card)).toBe('rgb(28, 28, 28)');
  });

  it("never writes over the menu's own background", async () => {
    // The color goes to the stylesheet in a custom property. Written over the background, it
    // beat a card-mod rule coloring the menu, and taking it off to read the stylesheet's color
    // again caught a card-mod transition halfway.
    const card = await mountMenu();
    stubCanvas();
    themeTheMenu(card, SEE_THROUGH);
    await open(card);
    card.hass = hass();
    await settle(card);

    expect(surfaceOf(card)).toBe('rgb(30, 30, 32)');
    expect(dialog(card).style.background).toBe('');
    expect(dialog(card).style.backgroundColor).toBe('');
    expect(dialog(card).style.backgroundImage).toBe('');
  });

  it('lays the page color under a card background that is a see-through gradient', async () => {
    const card = await mountMenu();
    stubCanvas();
    themeTheMenu(card, {
      ...OPAQUE,
      surface: 'rgba(0, 0, 0, 0)',
      image: 'linear-gradient(rgb(18, 52, 86), rgba(0, 0, 0, 0.5))',
    });

    await open(card);

    // The gradient stays, painted over the page color.
    expect(surfaceOf(card)).toBe('rgb(17, 17, 17)');
  });

  it('follows a theme changed while it is open, at the next update', async () => {
    const card = await mountMenu();
    stubCanvas();
    const colors = { ...SEE_THROUGH };
    themeTheMenu(card, colors);
    await open(card);
    expect(surfaceOf(card)).toBe('rgb(30, 30, 32)');

    Object.assign(colors, OPAQUE);
    card.hass = hass();
    await settle(card);
    expect(surfaceOf(card)).toBe('rgb(28, 28, 28)');

    Object.assign(colors, { surface: 'rgba(128, 128, 128, 0.3)', page: 'rgb(84, 80, 76)' });
    card.hass = hass();
    await settle(card);
    expect(surfaceOf(card)).toBe('rgb(97, 94, 92)');
  });

  it.each([
    ['a see-through', SEE_THROUGH, 'rgb(30, 30, 32)'],
    ['an opaque', OPAQUE, 'rgb(28, 28, 28)'],
  ] as const)(
    'adds and removes no element while it paints, under %s theme',
    async (_theme, colors, painted) => {
      // The card's mutation observers take an element added or removed anywhere in it for a
      // change of the grid's structure. The page color is read off a stand-in drawn inside the
      // menu, so an update while it is open changes no element, whichever way the theme leans.
      const card = await mountMenu({ view: 'grid' });
      stubCanvas();
      themeTheMenu(card, colors);
      await open(card);
      expect(surfaceOf(card)).toBe(painted);

      const records: MutationRecord[] = [];
      const observer = new MutationObserver((batch) => records.push(...batch));
      observer.observe(root(card), { childList: true, subtree: true });
      card.hass = hass();
      await settle(card);
      records.push(...observer.takeRecords());
      observer.disconnect();

      const elements = records.flatMap((record) =>
        [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)].filter(
          (node) => node instanceof Element,
        ),
      );
      expect(elements).toEqual([]);
      expect(dialog(card).open).toBe(true);
      expect(surfaceOf(card)).toBe(painted);
    },
  );

  it.each([
    ['a see-through', SEE_THROUGH],
    ['an opaque', OPAQUE],
  ] as const)(
    "refits none of a grid's blocks for updates while it is open, under %s theme",
    async (_theme, colors) => {
      // An element added or removed in the card refits every block of a grid, so a probe added
      // for each read refitted the grid on every update the open menu was painted again for.
      const card = await mountMenu({ view: 'grid' });
      stubCanvas();
      themeTheMenu(card, colors);
      await open(card);
      const grid = card as unknown as {
        _grid: { gridDisclosureObserver: ResizeObserver | null; reconcileGridStructure(): void };
      };
      expect(grid._grid.gridDisclosureObserver).not.toBeNull();
      const refits = vi.spyOn(grid._grid, 'reconcileGridStructure');

      for (let update = 0; update < 5; update += 1) {
        card.hass = hass();
        await settle(card);
      }
      expect(dialog(card).open).toBe(true);
      expect(refits).not.toHaveBeenCalled();

      // The control, so a count of nothing is not a counter that cannot count: an element added
      // in the card is a change of the grid's structure.
      root(card).querySelector('.grid-day-body')!.append(document.createElement('div'));
      await settle(card);
      expect(refits).toHaveBeenCalledTimes(1);
    },
  );

  it('paints nothing of its own where there is no canvas to read the colors', async () => {
    // Its own color, see-through, goes back unchanged: nothing is laid under it.
    const card = await mountMenu();
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    themeTheMenu(card, SEE_THROUGH);

    await open(card);

    expect(dialog(card).open).toBe(true);
    expect(surfaceOf(card)).toBe('rgba(10, 10, 10, 0.4)');
  });
});

//-----------------------------------------------------------------------------
// SHOW ALL & HIDE ALL
//-----------------------------------------------------------------------------

describe("the menu's Show all and Hide all", () => {
  const MENU: Types.ToolbarConfig = { ...LEGEND_ONLY, legend: 'menu' };

  /** Ben's events are drawn, and the filter has no place for him. */
  const BEN_OUT: Partial<Types.Config> = {
    entities: [
      { entity: ANNA, accent_color: '#e53935' },
      { entity: BEN, accent_color: '#1e88e5', show_in_legend: false },
      FAMILY,
    ],
  };

  async function mountMenu(
    overrides: Partial<Types.Config> = {},
    options: { flag?: 'preview' | 'editMode' } = {},
  ): Promise<CardUnderTest> {
    return mount({ title: 'Family', toolbar: MENU, ...overrides }, options);
  }

  /** What an emptied card says. */
  const EMPTIED = 'Every calendar is hidden by the filter.';

  const dialog = (card: CardUnderTest) =>
    root(card).querySelector<HTMLDialogElement>('dialog.legend-menu')!;
  const action = (card: CardUnderTest, which: 'show-all' | 'hide-all') =>
    root(card).querySelector<HTMLButtonElement>(`.legend-menu-action[data-action="${which}"]`)!;
  const check = (card: CardUnderTest, id: string) =>
    root(card).querySelector<HTMLInputElement>(
      `.legend-menu-row[data-calendar="${key(id)}"] .legend-menu-check`,
    )!;

  /** Each button as drawn: its words, and whether it is on offer. */
  function describeActions(card: CardUnderTest) {
    return Array.from(root(card).querySelectorAll<HTMLButtonElement>('.legend-menu-action')).map(
      (button) => ({
        action: button.dataset.action,
        text: button.textContent!.trim(),
        unavailable: button.classList.contains('unavailable'),
        ariaDisabled: button.getAttribute('aria-disabled'),
      }),
    );
  }

  /** Each calendar's row, by id, and whether its box is ticked. */
  function rows(card: CardUnderTest): Array<[string, boolean]> {
    return Array.from(root(card).querySelectorAll<HTMLElement>('.legend-menu-row')).map((row) => [
      unkey(row.dataset.calendar)!,
      row.querySelector<HTMLInputElement>('.legend-menu-check')!.checked,
    ]);
  }

  async function open(card: CardUnderTest): Promise<void> {
    legendButton(card)!.click();
    await settle(card);
  }

  async function pressAction(card: CardUnderTest, which: 'show-all' | 'hide-all'): Promise<void> {
    action(card, which).click();
    await settle(card);
  }

  /** Every change the card announces to the others on the page, from now on. */
  function recordAnnouncements(): Array<{ hidden: ReadonlyArray<string> }> {
    const heard: Array<{ hidden: ReadonlyArray<string> }> = [];
    const listener = (ev: Event) => {
      const detail = (ev as CustomEvent).detail as { hidden: ReadonlyArray<string> };
      heard.push({ ...detail, hidden: detail.hidden.map((id) => unkey(id)!) });
    };
    window.addEventListener(LEGEND_CHANGED_EVENT, listener);
    onTestFinished(() => window.removeEventListener(LEGEND_CHANGED_EVENT, listener));
    return heard;
  }

  it('sit above the calendars, side by side, Show all first', async () => {
    const card = await mountMenu();
    await open(card);

    expect(childClasses(dialog(card))).toEqual([
      'legend-menu-actions',
      'legend-menu-list',
      'legend-menu-scope',
      'legend-menu-status',
      'legend-menu-surface',
      'legend-menu-page',
    ]);
    // Show all has nothing to show while every calendar is shown, and says so.
    expect(describeActions(card)).toEqual([
      { action: 'show-all', text: 'Show all', unavailable: true, ariaDisabled: 'true' },
      { action: 'hide-all', text: 'Hide all', unavailable: false, ariaDisabled: null },
    ]);
    for (const button of root(card).querySelectorAll('.legend-menu-action')) {
      expect(button.getAttribute('type')).toBe('button');
      // Unavailable is not disabled: the button stays a tab stop.
      expect((button as HTMLButtonElement).disabled).toBe(false);
    }
  });

  it("are named in the card's language", async () => {
    const card = await mountMenu({ language: 'de' });

    expect(describeActions(card).map(({ text }) => text)).toEqual([
      'Alle anzeigen',
      'Alle ausblenden',
    ]);
  });

  it('hide every calendar listed with Hide all, fetching nothing, and keep the menu open', async () => {
    const card = await mountMenu();
    await open(card);
    const node = dialog(card);
    const requests = callApi.mock.calls.length;
    const heard = recordAnnouncements();

    await pressAction(card, 'hide-all');

    expect(emptied(card)).toBe(EMPTIED);
    expect(rows(card)).toEqual([
      [ANNA, false],
      [BEN, false],
      [FAMILY, false],
    ]);
    expect(callApi.mock.calls.length).toBe(requests);
    expect(remembered(card)).toEqual([ANNA, BEN, FAMILY]);
    expect(heard.map(({ hidden }) => hidden)).toEqual([[ANNA, BEN, FAMILY]]);
    expect(dialog(card)).toBe(node);
    expect(node.open).toBe(true);
    expect(legendButton(card)!.classList).toContain('filtered');
    expect(describeActions(card).map(({ unavailable }) => unavailable)).toEqual([false, true]);
  });

  it('show every calendar again with Show all, and remember that too', async () => {
    storeBeforeV8(configFor({ title: 'Family', toolbar: MENU }), { hidden: [BEN, FAMILY] });
    const card = await mountMenu();
    await open(card);
    expect(titles(card)).toEqual(['Dentist', 'Team lunch']);
    const requests = callApi.mock.calls.length;
    const heard = recordAnnouncements();

    await pressAction(card, 'show-all');

    expect(titles(card)).toEqual(['Recycling', 'Dentist', 'Football', 'Team lunch', 'Team lunch']);
    expect(rows(card).every(([, checked]) => checked)).toBe(true);
    expect(callApi.mock.calls.length).toBe(requests);
    expect(remembered(card)).toEqual([]);
    expect(heard.map(({ hidden }) => hidden)).toEqual([[]]);
    expect(dialog(card).open).toBe(true);
    expect(legendButton(card)!.classList).not.toContain('filtered');
    expect(describeActions(card).map(({ unavailable }) => unavailable)).toEqual([true, false]);
  });

  it('show one calendar alone with Hide all and then its checkbox', async () => {
    // The use the buttons were asked for: one person's week on a family card, in two presses.
    const card = await mountMenu();
    await open(card);

    await pressAction(card, 'hide-all');
    check(card, BEN).click();
    await settle(card);

    expect(titles(card)).toEqual(['Football', 'Team lunch']);
    expect(rows(card)).toEqual([
      [ANNA, false],
      [BEN, true],
      [FAMILY, false],
    ]);
    // With one calendar shown, both buttons are on offer again.
    expect(describeActions(card).map(({ unavailable }) => unavailable)).toEqual([false, false]);
  });

  it('are said by a status in the menu, over the line saying how far they reach', async () => {
    const card = await mountMenu();
    await open(card);
    const said = () => dialog(card).querySelector('[role="status"]')!.textContent;
    const scope = dialog(card).querySelector('.legend-menu-scope')!;
    expect(scope.textContent).toBe('Hides calendars in every layout, on this device.');
    expect(dialog(card).getAttribute('aria-describedby')).toBe(scope.id);

    expect(said()).toBe('');
    await pressAction(card, 'hide-all');
    expect(said()).toBe('Hidden: Anna, Ben, calendar.family');
    // A checkbox says its own state, and this who is still hidden.
    check(card, BEN).click();
    await settle(card);
    expect(said()).toBe('Hidden: Anna, calendar.family');
    await pressAction(card, 'show-all');
    expect(said()).toBe('Everyone shown.');
  });

  it('are taken up at once by another card with the same configuration', async () => {
    const first = await mountMenu();
    const second = await mountMenu();

    await pressAction(first, 'hide-all');
    expect(emptied(second)).toBe(EMPTIED);

    await pressAction(second, 'show-all');
    expect(titles(first)).toContain('Football');
  });

  it('leave a calendar left out of the filter shown, and count it for nothing', async () => {
    const card = await mountMenu(BEN_OUT);
    await open(card);

    await pressAction(card, 'hide-all');

    // Ben's events stay; Hide all is spent once every calendar the menu lists is hidden.
    expect(titles(card)).toEqual(['Football', 'Team lunch']);
    expect(rows(card)).toEqual([
      [ANNA, false],
      [FAMILY, false],
    ]);
    expect(remembered(card)).toEqual([ANNA, FAMILY]);
    expect(describeActions(card).map(({ unavailable }) => unavailable)).toEqual([false, true]);

    await pressAction(card, 'show-all');
    expect(titles(card)).toEqual(['Recycling', 'Dentist', 'Football', 'Team lunch', 'Team lunch']);
  });

  it('do nothing while unavailable: nothing is written, announced or redrawn', async () => {
    const card = await mountMenu();
    await open(card);
    const heard = recordAnnouncements();
    const stored = localStorage.getItem(CHOICES_KEY);

    await pressAction(card, 'show-all');

    expect(heard).toEqual([]);
    expect(localStorage.getItem(CHOICES_KEY)).toBe(stored);
    expect(titles(card)).toEqual(['Recycling', 'Dentist', 'Football', 'Team lunch', 'Team lunch']);

    // The control: the same probe hears Hide all.
    await pressAction(card, 'hide-all');
    expect(heard).toHaveLength(1);
  });

  it('mark the one on offer as where a key that opens the menu leaves focus', async () => {
    // The dialog's own focusing reads autofocus; happy-dom runs none of it, so this pins the
    // attribute, and a browser shows where focus lands. Never both: at most one is unavailable.
    const autofocused = (card: CardUnderTest) =>
      Array.from(root(card).querySelectorAll<HTMLElement>('.legend-menu-action'))
        .filter((button) => button.hasAttribute('autofocus'))
        .map((button) => button.dataset.action);
    const card = await mountMenu();
    expect(autofocused(card)).toEqual(['hide-all']);

    await open(card);
    await pressAction(card, 'hide-all');
    expect(autofocused(card)).toEqual(['show-all']);

    check(card, BEN).click();
    await settle(card);
    expect(autofocused(card)).toEqual(['show-all']);
  });

  it('keep focus on the button a key pressed, once that press leaves it unavailable', async () => {
    const card = await mountMenu();
    await open(card);
    const hideAll = action(card, 'hide-all');
    hideAll.focus();

    await pressAction(card, 'hide-all');

    expect(action(card, 'hide-all')).toBe(hideAll);
    expect(hideAll.classList).toContain('unavailable');
    expect(root(card).activeElement).toBe(hideAll);
  });

  it('do nothing while the card is being edited', async () => {
    const card = await mountMenu({}, { flag: 'preview' });
    const heard = recordAnnouncements();

    await pressAction(card, 'hide-all');

    expect(titles(card)).toEqual(['Recycling', 'Dentist', 'Football', 'Team lunch', 'Team lunch']);
    expect(heard).toEqual([]);
    expect(localStorage.getItem(CHOICES_KEY)).toBeNull();
  });

  it('close the menu before Show all lets hide_when_empty hide the card', async () => {
    // A modal menu left open over a hidden card would keep the page inert under nothing.
    answerFromFixture({});
    storeBeforeV8(configFor({ title: 'Family', toolbar: MENU, hide_when_empty: true }), {
      hidden: [BEN],
    });
    const card = await mountMenu({ hide_when_empty: true });
    await open(card);

    await pressAction(card, 'show-all');

    expect(card.hidden).toBe(true);
    expect(dialog(card).open).toBe(false);
  });

  describe('where chips are asked for', () => {
    const CHIPS: Types.ToolbarConfig = {
      show: true,
      legend: 'chips',
      refresh: true,
      navigation: false,
      reset: false,
      view_switcher: false,
    };

    it('are in the menu the chips fold into, and work there', async () => {
      stubLayout();
      Object.assign(layout, { card: 380, chips: 500 });
      const card = await mount({ title: 'Family', toolbar: CHIPS });
      expect(chips(card)).toEqual([]);
      await open(card);

      expect(describeActions(card).map(({ text }) => text)).toEqual(['Show all', 'Hide all']);
      await pressAction(card, 'hide-all');
      expect(emptied(card)).toBe(EMPTIED);
      expect(dialog(card).open).toBe(true);
    });

    it('are never among the chips themselves', async () => {
      const card = await mount({ title: 'Family', toolbar: CHIPS });

      expect(chips(card).map((button) => unkey(button.dataset.calendar))).toEqual([
        ANNA,
        BEN,
        FAMILY,
      ]);
      expect(root(card).querySelector('.toolbar-legend')!.textContent).not.toMatch(
        /Show all|Hide all/,
      );
    });
  });
});

//-----------------------------------------------------------------------------
// THE FILTER MENU'S CHECKS
//-----------------------------------------------------------------------------

describe("the filter menu's checks and profile names (DESIGN A37, A41)", () => {
  const MENU: Types.ToolbarConfig = { ...LEGEND_ONLY, legend: 'menu' };
  const PEOPLE: Partial<Types.Config> = {
    entities: [
      { entity: ANNA, accent_color: '#e53935' },
      { entity: BEN, accent_color: '#f5f5f5' },
    ],
  };
  const WHITE = 'rgb(255, 255, 255)';
  const TEXT = 'rgb(33, 33, 33)';
  /** Each check's tint, as a browser resolves it: Anna's holds 3:1 on white, Ben's pale one does not. */
  const TINT: Record<string, string> = { [ANNA]: 'rgb(150, 40, 40)', [BEN]: 'rgb(200, 200, 200)' };
  /** A row's press wash, in its profile's color. */
  const WASH = 'rgba(150, 40, 40, 0.18)';
  /**
   * Each name's ink: Anna's holds; Ben's holds 3.15:1 at rest and only 2.31:1 under the wash, so
   * only the pressed test gives it up.
   */
  const NAME_TINT: Record<string, string> = {
    [ANNA]: 'rgb(150, 40, 40)',
    [BEN]: 'rgb(145, 145, 145)',
  };

  const dialog = (card: CardUnderTest) =>
    root(card).querySelector<HTMLDialogElement>('dialog.legend-menu')!;
  const check = (card: CardUnderTest, id: string) =>
    root(card).querySelector<HTMLInputElement>(
      `.legend-menu-row[data-calendar="${key(id)}"] .legend-menu-check`,
    )!;
  const fallback = (card: CardUnderTest, id: string) =>
    check(card, id).style.getPropertyValue('--calendar-card-menu-row-check-fallback');
  const nameOf = (card: CardUnderTest, id: string) =>
    root(card).querySelector<HTMLElement>(
      `.legend-menu-row[data-calendar="${key(id)}"] .legend-menu-name`,
    )!;

  /** A canvas that reads back the `rgb()` and `rgba()` colors these tests paint on it. */
  function stubCanvas(): void {
    let fill = '#000000';
    let pixel = [0, 0, 0, 0];
    const read = (value: string): number[] | undefined => {
      const fn = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(value);
      if (!fn) return undefined;
      return [Number(fn[1]), Number(fn[2]), Number(fn[3]), Math.round(Number(fn[4] ?? 1) * 255)];
    };
    const context = {
      get fillStyle() {
        return fill;
      },
      set fillStyle(value: string) {
        if (read(value)) fill = value;
      },
      clearRect: () => {
        pixel = [0, 0, 0, 0];
      },
      fillRect: () => {
        pixel = read(fill)!;
      },
      getImageData: () => ({ data: Uint8ClampedArray.from(pixel) }),
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      context as unknown as RenderingContext,
    );
  }

  /**
   * The colors a browser resolves, which happy-dom does not: a white menu with dark text, its
   * stand-in carrying the primary's tint, and each check its own tint and its row's wash.
   */
  function themeTheMenu(card: CardUnderTest): void {
    const realStyle = window.getComputedStyle.bind(window);
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
      const style = realStyle(element, pseudo);
      if (element === dialog(card)) {
        return { ...style, backgroundColor: WHITE, color: TEXT } as CSSStyleDeclaration;
      }
      if (element.matches('.legend-menu-surface')) {
        return {
          ...style,
          backgroundColor: WHITE,
          color: 'rgb(0, 92, 161)',
          outlineColor: 'rgba(11, 131, 185, 0.18)',
          getPropertyValue: (name: string) =>
            name === '--calendar-card-surface-value' ? WHITE : style.getPropertyValue(name),
        } as CSSStyleDeclaration;
      }
      if (element.matches('.legend-menu-check, .legend-menu-name')) {
        const id = [ANNA, BEN].find(
          (each) => element === check(card, each) || element === nameOf(card, each),
        );
        const tint = element.matches('.legend-menu-name') ? NAME_TINT : TINT;
        return {
          ...style,
          textDecorationColor: id ? tint[id] : TEXT,
          columnRuleColor: WASH,
        } as CSSStyleDeclaration;
      }
      return style;
    });
  }

  beforeEach(() => {
    onTestFinished(() => {
      filterLook.value = 'check';
    });
  });

  for (const look of ['check', 'accent'] as const) {
    it(`${look}: keeps each row's tint where it holds 3:1, and gives the text color where it does not`, async () => {
      filterLook.value = look;
      const card = await mount({ title: 'Family', toolbar: MENU, ...PEOPLE });
      stubCanvas();
      themeTheMenu(card);
      legendButton(card)!.click();
      await settle(card);

      expect(dialog(card).open).toBe(true);
      expect([...dialog(card).classList]).toEqual(
        look === 'check' ? ['legend-menu', 'checks'] : ['legend-menu', 'checks', 'accent'],
      );
      // Measured on the menu's surface, resting and under the row's press wash.
      expect(fallback(card, ANNA)).toBe('');
      expect(fallback(card, BEN)).toBe(TEXT);
    });
  }

  it('box: draws the boxes, and tests no row', async () => {
    filterLook.value = 'box';
    const card = await mount({ title: 'Family', toolbar: MENU, ...PEOPLE });
    stubCanvas();
    themeTheMenu(card);
    legendButton(card)!.click();
    await settle(card);

    expect([...dialog(card).classList]).toEqual(['legend-menu']);
    expect([fallback(card, ANNA), fallback(card, BEN)]).toEqual(['', '']);
  });

  it('tests no name, and leaves every name in the text color: the color is the ring (A42)', async () => {
    const card = await mount({ title: 'Family', toolbar: MENU, ...PEOPLE });
    stubCanvas();
    themeTheMenu(card);
    legendButton(card)!.click();
    await settle(card);

    expect([...dialog(card).classList]).toEqual(['legend-menu', 'checks']);
    // Ben's pale check still falls back; his name, never colored, is never tested.
    expect(fallback(card, BEN)).toBe(TEXT);
    expect(
      [ANNA, BEN].map((id) =>
        nameOf(card, id).style.getPropertyValue('--calendar-card-menu-row-check-fallback'),
      ),
    ).toEqual(['', '']);
  });

  it("gives a profile's chevron the menu's text color where its ink would not hold 3:1 (backlog item 893)", async () => {
    const card = await mount({
      title: 'Family',
      toolbar: MENU,
      config_version: 7,
      entities: undefined,
      todo_lists: undefined,
      profiles: [
        { id: 'anna', name: 'Anna', color: '#e53935', calendars: [ANNA, FAMILY] },
        { id: 'ben', name: 'Ben', color: '#1e88e5', calendars: [BEN, 'calendar.leo'] },
      ],
    } as Partial<Types.Config>);
    stubCanvas();
    themeTheMenu(card);
    // Each chevron's ink, carried as the stylesheet carries it: Anna's the default theme's
    // secondary text color, 4.8:1 on white; Ben's a theme's pale one, 1.6:1.
    const INK: Record<string, string> = {
      'profile:anna': 'rgb(114, 114, 114)',
      'profile:ben': 'rgb(208, 208, 208)',
    };
    // Laid over the themed menu's colors, which the spy already returns.
    const spy = vi.mocked(window.getComputedStyle);
    const themed = spy.getMockImplementation()!;
    spy.mockImplementation((element, pseudo) => {
      const style = themed(element, pseudo);
      if (!element.matches('.legend-menu-disclose')) return style;
      const person = element
        .closest('.legend-menu-person-head')
        ?.querySelector<HTMLElement>('[data-person]')?.dataset.person;
      return {
        ...style,
        textDecorationColor: INK[person ?? ''],
        columnRuleColor: 'rgba(11, 131, 185, 0.18)',
      } as CSSStyleDeclaration;
    });
    legendButton(card)!.click();
    await settle(card);

    const fallbacks = [...dialog(card).querySelectorAll<HTMLElement>('.legend-menu-disclose')].map(
      (button) => button.style.getPropertyValue('--calendar-card-menu-disclose-fallback'),
    );
    expect(fallbacks).toEqual(['', TEXT]);
  });

  it('gives a row whose profile name is cut after two lines the full name as its tooltip (backlog item 893)', async () => {
    const LONG = 'Alexandra Konstantinopoulou-Whitfield';
    const card = await mount({
      title: 'Family',
      toolbar: MENU,
      config_version: 7,
      entities: undefined,
      todo_lists: undefined,
      profiles: [
        { id: 'alex', name: LONG, calendars: [ANNA, FAMILY] },
        { id: 'ben', name: 'Ben', calendars: [BEN] },
      ],
    } as Partial<Types.Config>);
    // Layout, which happy-dom has none of: a long name runs past its two lines, a short one fits.
    const cut = (element: HTMLElement) =>
      element.matches('.legend-menu-name') && (element.textContent ?? '').length > 20;
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(40);
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return cut(this) ? 60 : 40;
    });
    const titles = () =>
      [...dialog(card).querySelectorAll<HTMLElement>('.legend-menu-row')].map((row) =>
        row.getAttribute('title'),
      );
    const directions = () =>
      [...dialog(card).querySelectorAll<HTMLElement>('.legend-menu-name')].map((name) =>
        name.getAttribute('dir'),
      );
    // Closed, the menu has no layout, and nothing is marked.
    expect(titles()).toEqual([null, null]);
    expect(directions()).toEqual([null, null]);
    legendButton(card)!.click();
    await settle(card);
    expect(titles()).toEqual([LONG, null]);
    // The cut name reads in its own direction, so its ellipsis ends it; a name that fits is left
    // as drawn.
    expect(directions()).toEqual(['auto', null]);
  });

  it("marks a profile's own name, and the calendars and lists in its split as its members", async () => {
    const card = await mount({
      title: 'Family',
      toolbar: MENU,
      config_version: 7,
      entities: undefined,
      todo_lists: undefined,
      profiles: [
        {
          id: 'anna',
          name: 'Anna',
          color: '#e53935',
          calendars: [ANNA, FAMILY],
        },
        { id: 'ben', name: 'Ben', color: '#1e88e5', calendars: [BEN] },
      ],
    } as Partial<Types.Config>);
    legendButton(card)!.click();
    await settle(card);
    const disclose = root(card).querySelector<HTMLButtonElement>(
      '.legend-menu-person-head .legend-menu-disclose',
    )!;
    disclose.click();
    await settle(card);

    const names = [...dialog(card).querySelectorAll('.legend-menu-name')].map((each) =>
      each.textContent!.trim(),
    );
    expect(names).toEqual(['Anna', 'Ben']);
    const split = [...dialog(card).querySelectorAll('.legend-menu-split .legend-menu-label')];
    expect(split.map((each) => each.className)).toEqual([
      'legend-menu-label legend-menu-member',
      'legend-menu-label legend-menu-member',
    ]);
    // The split carries no color: its rows are in the text color (A42).
    expect(
      dialog(card).querySelector<HTMLElement>('.legend-menu-split')!.getAttribute('style'),
    ).toBe(null);

    // A member is never tested against its row, as it is never drawn in an ink that could fail.
    stubCanvas();
    themeTheMenu(card);
    const themed = vi.mocked(window.getComputedStyle).getMockImplementation()!;
    vi.mocked(window.getComputedStyle).mockImplementation((element, pseudo) => {
      const style = themed(element, pseudo);
      if (element !== split[0] && element !== split[1]) return style;
      return {
        ...style,
        // The second holds 3.15:1 at rest and not under its row's wash.
        textDecorationColor: element === split[1] ? 'rgb(145, 145, 145)' : 'rgb(150, 40, 40)',
        columnRuleColor: WASH,
      } as CSSStyleDeclaration;
    });
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    await settle(card);
    expect(
      split.map((each) =>
        (each as HTMLElement).style.getPropertyValue('--calendar-card-menu-row-check-fallback'),
      ),
    ).toEqual(['', '']);
  });

  it("names a profile of one list as the profile, and a lone list's chip not at all", () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    onTestFinished(() => container.remove());
    const noop = () => {};
    litRender(
      renderLegendButton({
        calendars: [
          // A profile holding one list: its row is the list's, its name the profile's. Drawn as a
          // list's chip, as a profile of lists alone is.
          {
            id: 'profile:cafe',
            name: 'Café',
            color: '#e53935',
            shown: true,
            bare: true,
            listish: true,
            parts: [{ id: 'todo.cafe', name: 'Orders', color: '#1e88e5', shown: true }],
          },
          // A list's chip among the profiles, as one whose profile the filter leaves out.
          { id: 'todo.shop', name: 'Shop', color: '#43a047', shown: true, listish: true },
        ],
        name: 'Calendars',
        folded: true,
        inert: false,
        startsHidden: new Set<string>(),
        hiddenName: 'Hidden: {names}',
        scopeText: 'Hides calendars in every layout, on this device.',
        status: '',
        showAllLabel: 'Show all',
        hideAllLabel: 'Hide all',
        onToggle: noop,
        onSetAll: noop,
      }),
      container,
    );
    const label = (id: string) =>
      container.querySelector<HTMLElement>(
        `.legend-menu-row[data-calendar="${id}"] .legend-menu-label`,
      )!;
    expect(label('todo.cafe').className).toBe('legend-menu-label legend-menu-name');
    expect(label('todo.cafe').getAttribute('style')).toBe(null);
    expect(label('todo.shop').className).toBe('legend-menu-label');
  });

  it('sets names bold and members regular, both in the text color', () => {
    const flat = cardStyles.cssText.replace(/\s+/g, ' ');
    expect(flat).toContain(
      '.legend-menu.checks .legend-menu-row { font-weight: var(--ha-font-weight-normal, 400); }',
    );
    expect(flat).toContain(
      '.legend-menu.checks .legend-menu-name { font-weight: var(--ha-font-weight-bold, 700); }',
    );
    // No rule colors a name or a member, nor gives one an ink of its own.
    expect(flat).not.toMatch(/\.legend-menu-(?:name|member)[^{]*\{[^}]*(?:color|ink)/);
    expect(flat).not.toContain('--calendar-card-legend-profile-color');
  });

  it("reads the menus' ink for the check, and carries the tint and the wash it is tested on", () => {
    const flat = cardStyles.cssText.replace(/\s+/g, ' ');
    expect(flat).toContain(
      `.legend-menu { --calendar-card-menu-check-ink: ${MENU_CHECK_TINT.cssText.replace(/\s+/g, ' ')}; }`,
    );
    const checks = flat.slice(
      flat.indexOf('.legend-menu.checks .legend-menu-check { --calendar-card-filter-check-tint'),
    );
    expect(checks).toMatch(/^[^}]*var\( --calendar-card-menu-check-ink,/);
    expect(checks).toMatch(
      /^[^}]*color: var\(--calendar-card-menu-row-check-fallback, var\(--calendar-card-filter-check-tint\)\);/,
    );
    expect(checks).toMatch(
      /^[^}]*text-decoration-color: var\(--calendar-card-filter-check-tint\);/,
    );
    expect(checks).toMatch(/^[^}]*column-rule-color: var\(--calendar-card-wash-pressed\);/);
  });
});
