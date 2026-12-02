/**
 * The highlight a touch browser paints over a press, on the card and on what it opens over the
 * page.
 *
 * Chromium highlights the largest element under the finger that still shows a hand cursor
 * (`BestTapNode`), in that element's `-webkit-tap-highlight-color`. A card with a tap of its own
 * draws a pointer on `ha-card`, and everything in it inherits it, so from a toolbar control the
 * highlighted element is `ha-card`: every press on a control on a touch screen washed the whole
 * card in the browser's gray, `rgba(0, 0, 0, 0.18)`, while the card's ripple and its `tap_action`
 * stayed still. The controls' own transparent highlight never applied, since the color is the
 * highlighted element's. The same held for the filter's menu, a narrow month's day and "+N more",
 * and a tap on the card itself drew the gray under its ripple.
 *
 * WebKit on iOS highlights the nearest element that answers a click instead: a button, a link or a
 * form control, or anything listening for a click. Every control of the card answers a press with
 * a wash of its own, so any highlight is a second answer to the same press. On a card without a tap
 * of its own the highlight was the page's, which Home Assistant makes a faint gray on a dashboard.
 * The Day Panel, an event's details, the search panel and the card full size are drawn above Home
 * Assistant's own view, whose transparent highlight does not reach them, so there a press on a row
 * took WebKit's `rgba(0, 0, 0, 0.4)`: a gray box with square corners under the row's rounded wash,
 * as recorded on an iPhone in a sidebar list's Day Panel.
 *
 * happy-dom computes `cursor` with inheritance but drops `-webkit-tap-highlight-color`, so the walk
 * to the highlighted element runs on computed styles and recorded click listeners, and its color is
 * read from the rules of the stylesheet each element sits under, then its ancestors', as the
 * property inherits. The flash itself was measured in Chromium with a screencast, before and after,
 * and the panel's gray read in WebKit from Home Assistant's own page; this file pins its cause, for
 * every element the card and its panels draw. That a press on a control runs no `tap_action` while
 * a tap on the card still does is pinned in `add-event-button.test.ts`, and that the card keeps its
 * ripple in `card-wrapper-dom.test.ts`.
 */

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import type * as Types from '../src/config/types';
import { cardStyles } from '../src/rendering/styles';
import '../src/calendar-card-pro';

/**
 * Every element listening for a click, as WebKit on iOS reads it to choose what a tap highlights.
 * Recorded from here on, before the card draws anything; Lit binds `@click` through this method,
 * on the prototype happy-dom's elements inherit it from, which is not the global `EventTarget`.
 */
const CLICK_LISTENERS = new WeakMap<EventTarget, number>();
const CLICK_EVENTS = new Set(['click', 'mousedown', 'mouseup']);
let LISTENING: { addEventListener: EventTarget['addEventListener'] } =
  document.createElement('div');
while (!Object.prototype.hasOwnProperty.call(LISTENING, 'addEventListener')) {
  LISTENING = Object.getPrototypeOf(LISTENING);
}
const TARGET = LISTENING as EventTarget;
const nativeAdd = TARGET.addEventListener;
const nativeRemove = TARGET.removeEventListener;
TARGET.addEventListener = function (this: EventTarget, type: string, ...rest) {
  if (CLICK_EVENTS.has(type) && rest[0]) {
    CLICK_LISTENERS.set(this, (CLICK_LISTENERS.get(this) ?? 0) + 1);
  }
  return nativeAdd.call(this, type, ...rest);
} as EventTarget['addEventListener'];
TARGET.removeEventListener = function (this: EventTarget, type: string, ...rest) {
  if (CLICK_EVENTS.has(type) && rest[0]) {
    CLICK_LISTENERS.set(this, Math.max(0, (CLICK_LISTENERS.get(this) ?? 0) - 1));
  }
  return nativeRemove.call(this, type, ...rest);
} as EventTarget['removeEventListener'];
afterAll(() => {
  TARGET.addEventListener = nativeAdd;
  TARGET.removeEventListener = nativeRemove;
});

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

const TAP: Types.ActionConfig = { action: 'navigate', navigation_path: '/lovelace/1' };

/** Every control the toolbar has, the overlay's button and one of the configuration's own. */
const EVERY_CONTROL: Types.ToolbarConfig = {
  show: true,
  overlay: true,
  reset: true,
  legend: 'menu',
  buttons: [{ icon: 'mdi:lamp', name: 'Hall lamp', tap_action: { action: 'none' } }],
};

interface CardUnderTest extends HTMLElement {
  setConfig(config: unknown): void;
  hass?: unknown;
  overlayFrame?: { close(): void; readonly hidden: ReadonlyArray<string> };
  fitToWidth(widthPx: number): void;
  readonly updateComplete: Promise<boolean>;
}

/** Four more of Anna's on the day the card opens on, so a month's day runs to "+N more". */
const BUSY_DAY = ['Standup', 'Review', 'Lunch', 'Planning'].map((summary, hour) => ({
  summary,
  start: { dateTime: `2026-06-17T0${hour + 6}:00:00Z` },
  end: { dateTime: `2026-06-17T0${hour + 6}:30:00Z` },
}));

function hass(busy = false) {
  const state = (id: string, name: string) => ({
    entity_id: id,
    state: 'off',
    attributes: { supported_features: 7, friendly_name: name },
  });
  return {
    states: { [ANNA]: state(ANNA, 'Anna'), [BEN]: state(BEN, 'Ben') },
    locale: { language: 'en' },
    callApi: vi.fn((_method: string, path: string) =>
      Promise.resolve(
        path.startsWith(`calendars/${ANNA}`)
          ? [
              {
                summary: 'Dentist',
                start: { dateTime: '2026-06-17T14:00:00Z' },
                end: { dateTime: '2026-06-17T15:00:00Z' },
              },
              { summary: 'Fair', start: { date: '2026-06-18' }, end: { date: '2026-06-19' } },
              ...(busy ? BUSY_DAY : []),
            ]
          : [],
      ),
    ),
    localize: (key: string) => key,
  };
}

async function settle(card: CardUnderTest): Promise<void> {
  for (let round = 0; round < 4; round += 1) {
    await new Promise((resolve) => setImmediate(resolve));
    await card.updateComplete;
  }
}

async function mount(
  overrides: Partial<Types.Config>,
  {
    width,
    overlay = false,
    busy = false,
  }: { width?: number; overlay?: boolean; busy?: boolean } = {},
): Promise<CardUnderTest> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  if (overlay) card.overlayFrame = { close: () => {}, hidden: [] };
  card.setConfig(
    buildConfig({
      entities: [ANNA, BEN],
      days_to_show: 3,
      tap_action: TAP,
      toolbar: EVERY_CONTROL,
      ...overrides,
    }),
  );
  card.hass = hass(busy);
  document.body.appendChild(card);
  await settle(card);
  if (width !== undefined) {
    card.fitToWidth(width);
    await settle(card);
  }
  return card;
}

/** A stylesheet's rules that set the tap highlight, in source order. */
type HighlightRules = ReadonlyArray<{ selectors: string[]; value: string }>;

/**
 * The rules of a stylesheet's text that set the tap highlight, in source order.
 *
 * @param cssText - The stylesheet
 * @returns Its rules that set one
 */
function highlightRules(cssText: string): HighlightRules {
  return [...cssText.replace(/\/\*[\s\S]*?\*\//g, '').matchAll(/([^{}@;]+)\{([^{}]*)\}/g)].flatMap(
    ([, prelude, body]) => {
      const value = /-webkit-tap-highlight-color\s*:\s*([^;]+)/.exec(body)?.[1].trim();
      return value ? [{ selectors: prelude.split(',').map((part) => part.trim()), value }] : [];
    },
  );
}

/** The rules of the card's stylesheet that set the tap highlight, in source order. */
const HIGHLIGHT_RULES = highlightRules(cardStyles.cssText);

/** Whether an element matches a selector, a selector happy-dom cannot parse matching nothing. */
function matches(element: Element, selector: string): boolean {
  try {
    return element.matches(selector);
  } catch {
    return false;
  }
}

/** The element's parent in the flat tree: its slot, its parent, or its shadow root's host. */
function flatParent(element: Element): Element | null {
  const parent = element.assignedSlot ?? element.parentElement;
  if (parent) return parent;
  const root = element.parentNode;
  return root instanceof ShadowRoot ? root.host : null;
}

const cursorOf = (element: Element) => getComputedStyle(element).cursor;

/**
 * The element a touch browser highlights for a press on `target`, as Chromium chooses it: the
 * nearest element that sets a cursor, if that is a hand, and then each parent while it still
 * shows one. Null where no hand cursor shows, which takes no highlight.
 *
 * @param target - The element under the finger
 * @returns The highlighted element, or null
 */
function highlighted(target: Element): Element | null {
  let element: Element | null = target;
  while (element && cursorOf(element) === 'auto') element = flatParent(element);
  if (!element || cursorOf(element) !== 'pointer') return null;
  for (let parent = flatParent(element); parent && cursorOf(parent) === 'pointer';) {
    element = parent;
    parent = flatParent(parent);
  }
  return element;
}

/**
 * The tap highlight color the card's stylesheet gives an element, inherited as the property is:
 * its own rules' last value, else its parent's, up to the card's host. Past that it is the page's,
 * the browser's gray unless Home Assistant sets one.
 *
 * @param element - An element of the card
 * @param host - The card
 * @returns The color as written, or `the page's`
 */
function highlightColor(element: Element, host: Element): string {
  for (let at: Element | null = element; at && at !== host; at = flatParent(at)) {
    const own = HIGHLIGHT_RULES.filter((rule) => rule.selectors.some((sel) => matches(at!, sel)));
    if (own.length) return own[own.length - 1].value;
  }
  return "the page's";
}

/** An element, as a failure names it. */
const named = (element: Element) =>
  `${element.tagName.toLowerCase()}${element.classList.length ? `.${[...element.classList].join('.')}` : ''}`;

/** Every element the card draws whose press a touch browser would highlight in a color. */
function highlightedInColor(card: CardUnderTest): { pressed: number; colored: string[] } {
  const elements = [...card.shadowRoot!.querySelectorAll('*')];
  const colored = new Set<string>();
  let pressed = 0;
  for (const element of elements) {
    const node = highlighted(element);
    if (!node) continue;
    pressed += 1;
    const color = highlightColor(node, card);
    if (color !== 'transparent') colored.add(`${named(node)} (${color})`);
  }
  return { pressed, colored: [...colored] };
}

const inCard = (card: CardUnderTest, selector: string) =>
  card.shadowRoot!.querySelector<HTMLElement>(selector)!;

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
});

afterEach(() => {
  document.body.innerHTML = '';
  localStorage.clear();
  vi.useRealTimers();
});

describe('the tap highlight on a card with a tap of its own', () => {
  it('lands on the whole card from a toolbar control, and stops at a chip', async () => {
    const card = await mount({ toolbar: { ...EVERY_CONTROL, legend: 'chips' } }, { width: 900 });
    const haCard = inCard(card, 'ha-card');

    expect(haCard.classList.contains('card-interactive')).toBe(true);
    for (const selector of [
      '.refresh-button',
      '.view-switcher-segment',
      '.date-navigation-segment',
      '.toolbar-month-button',
      '.overlay-button',
      '.custom-button',
      '.content-container',
    ]) {
      expect(highlighted(inCard(card, selector)), selector).toBe(haCard);
    }
    // The chips sit in a row that shows no hand, so a chip is its own highlight, in its own color.
    const chip = inCard(card, '.legend-chip');
    expect(highlighted(chip)).toBe(chip);
    expect(highlightColor(chip, card)).toBe('transparent');
  });

  it.each([
    ['in List, with the filter as a menu', {}, { width: 900 }, '.legend-menu-row'],
    [
      'in List, with the filter as chips',
      { toolbar: { ...EVERY_CONTROL, legend: 'chips' } },
      { width: 900 },
      '.legend-chip',
    ],
    ['in a narrow List, its controls folded', {}, { width: 300 }, '.custom-menu-row'],
    ['in the wide Month', { view: 'month' }, { width: 900 }, '.month-container .event'],
    ['in the narrow Month', { view: 'month' }, { width: 360 }, '.month-narrow .month-date'],
    ['full size, with Close', {}, { width: 900, overlay: true }, '.close-button'],
  ] as const)('draws none on a press anywhere %s', async (_name, overrides, options, draws) => {
    const card = await mount(overrides as Partial<Types.Config>, options);

    const { pressed, colored } = highlightedInColor(card);

    expect(card.shadowRoot!.querySelector(draws), draws).not.toBeNull();
    expect(pressed).toBeGreaterThan(100);
    expect(colored).toEqual([]);
  });
});

/** What a tap on an element highlights, as each engine chooses it, or null for nothing. */
const ENGINES: ReadonlyArray<readonly [string, (target: Element) => Element | null]> = [
  ['Chromium', highlighted],
  ['WebKit on iOS', highlightedOnIos],
];

/** What WebKit treats as answering a click without a listener of its own. */
const CLICKABLE = 'a[href], button, input, select, textarea, label, summary';

/**
 * The element WebKit on iOS highlights for a press on `target`: the nearest one, itself included,
 * that answers a click, as a control does or by listening for one. Null where none does.
 *
 * @param target - The element under the finger
 * @returns The highlighted element, or null
 */
function highlightedOnIos(target: Element): Element | null {
  for (let at: Element | null = target; at; at = flatParent(at)) {
    if (matches(at, CLICKABLE) || (CLICK_LISTENERS.get(at) ?? 0) > 0) return at;
  }
  return null;
}

/** The tap highlight rules of each element's own stylesheet, by its constructor. */
const SHEETS = new Map<unknown, HighlightRules>();

/**
 * The rules an element's own stylesheet gives the tap highlight: a Lit element's styles, as it
 * adopts them into its shadow root.
 *
 * @param host - An element with a shadow root
 * @returns Its stylesheet's rules that set one
 */
function sheetOf(host: Element): HighlightRules {
  const type = host.constructor as { elementStyles?: Array<{ cssText?: string }> };
  if (!SHEETS.has(type)) {
    const text = (type.elementStyles ?? []).map((style) => style.cssText ?? '').join('\n');
    SHEETS.set(type, highlightRules(text));
  }
  return SHEETS.get(type)!;
}

/**
 * Whether a rule's selector matches an element from inside the element's own shadow root, as
 * `:host` and `:host(<selector>)` do.
 *
 * @param element - A shadow host
 * @param selector - One of its stylesheet's selectors
 * @returns Whether it matches
 */
function matchesAsHost(element: Element, selector: string): boolean {
  if (selector === ':host') return true;
  const inner = /^:host\((.+)\)$/.exec(selector)?.[1];
  return inner !== undefined && matches(element, inner);
}

/**
 * The tap highlight color an element takes on the page, inherited as the property is: at each
 * element up the flat tree, what the stylesheet of the shadow root it is in gives it, else what
 * its own stylesheet gives it as a host, else its parent's. Above every shadow root it is the
 * page's, the browser's gray or Home Assistant's.
 *
 * @param element - Any element the card or a panel draws
 * @returns The color as written, or `the page's`
 */
function pageHighlightColor(element: Element): string {
  for (let at: Element | null = element; at; at = flatParent(at)) {
    const root = at.getRootNode();
    const outer =
      root instanceof ShadowRoot
        ? sheetOf(root.host).filter((rule) => rule.selectors.some((sel) => matches(at!, sel)))
        : [];
    if (outer.length) return outer[outer.length - 1].value;
    const own = at.shadowRoot
      ? sheetOf(at).filter((rule) => rule.selectors.some((sel) => matchesAsHost(at!, sel)))
      : [];
    if (own.length) return own[own.length - 1].value;
  }
  return "the page's";
}

/** Every element below `root`, through every shadow root in it. */
function deepElements(root: ParentNode): Element[] {
  return [...root.querySelectorAll('*')].flatMap((element) => [
    element,
    ...(element.shadowRoot ? deepElements(element.shadowRoot) : []),
  ]);
}

/**
 * Every press on an element below `root` that either engine highlights, and the ones it would
 * highlight in a color.
 *
 * @param root - A card's or a panel's shadow root
 * @returns How many presses each engine highlights, and every colored highlight
 */
function presses(root: ParentNode): { pressed: Record<string, number>; colored: string[] } {
  const pressed: Record<string, number> = {};
  const colored = new Set<string>();
  for (const element of deepElements(root)) {
    for (const [engine, highlight] of ENGINES) {
      const node = highlight(element);
      if (!node) continue;
      pressed[engine] = (pressed[engine] ?? 0) + 1;
      const color = pageHighlightColor(node);
      if (color !== 'transparent') colored.add(`${engine}: ${named(node)} (${color})`);
    }
  }
  return { pressed, colored: [...colored] };
}

/** The panels Home Assistant's dialog manager made for a card in this test, newest last. */
let surfaces: Array<HTMLElement & { readonly updateComplete?: Promise<boolean> }> = [];

/**
 * Home Assistant's dialog manager, as far as `show-dialog` goes: makes the element the card names,
 * hands it `hass`, shows it, and attaches it to the page, as Home Assistant attaches it above its
 * own view.
 */
function manager(event: Event): void {
  const { dialogTag, dialogParams } = (
    event as CustomEvent<{ dialogTag: string; dialogParams: unknown }>
  ).detail;
  const surface = document.createElement(dialogTag) as HTMLElement & {
    hass?: unknown;
    showDialog(params: unknown): void;
  };
  surface.hass = (event.target as CardUnderTest).hass;
  surface.showDialog(dialogParams);
  document.body.appendChild(surface);
  surfaces.push(surface);
}

/**
 * Presses a control of the card and returns the panel it opened, drawn.
 *
 * @param card - The card
 * @param selector - The control
 * @returns The panel
 */
async function open(card: CardUnderTest, selector: string): Promise<HTMLElement> {
  const control = inCard(card, selector);
  expect(control, selector).not.toBeNull();
  const before = surfaces.length;
  control.click();
  for (let round = 0; round < 6; round += 1) {
    await settle(card);
    await Promise.all(surfaces.map((surface) => surface.updateComplete));
  }
  expect(surfaces.length, `a panel from ${selector}`).toBe(before + 1);
  return surfaces[surfaces.length - 1];
}

describe('the tap highlight on a card without a tap of its own', () => {
  it.each([
    ['in List', {}, 900],
    ['in Columns', { view: 'column' }, 900],
    ['in Grid', { view: 'grid' }, 900],
    ['in the wide Month', { view: 'month' }, 900],
    ['in the narrow Month', { view: 'month' }, 360],
  ] as const)('draws none on a press anywhere %s', async (_name, overrides, width) => {
    const card = await mount({ tap_action: { action: 'none' }, ...overrides } as never, { width });

    const { pressed, colored } = presses(card.shadowRoot!);

    expect(inCard(card, 'ha-card').classList.contains('card-interactive')).toBe(false);
    expect(pressed.Chromium).toBeGreaterThan(50);
    expect(pressed['WebKit on iOS']).toBeGreaterThan(50);
    expect(colored).toEqual([]);
  });
});

describe('the tap highlight on what a card opens over the page', () => {
  const activeElement = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, 'activeElement')!;

  beforeEach(() => {
    // happy-dom's `ShadowRoot.activeElement` throws while focus is in another shadow tree, a
    // panel's, where a browser answers null (as in month-keyboard.test.ts).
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
    surfaces = [];
    document.addEventListener('show-dialog', manager);
  });

  afterEach(() => {
    document.removeEventListener('show-dialog', manager);
    document.body.replaceChildren();
    Object.defineProperty(ShadowRoot.prototype, 'activeElement', activeElement);
  });

  it.each([
    ['the Day Panel, from a day\'s "+N more"', { view: 'month' }, '.month-more', '.event'],
    ["an event's details", {}, '.event-interactive', 'button'],
    [
      'the search panel',
      { toolbar: { ...EVERY_CONTROL, search: true } },
      '.search-button',
      'input',
    ],
    [
      'the card full size',
      { toolbar: { ...EVERY_CONTROL, overlay: true } },
      '.overlay-button',
      'ha-card',
    ],
  ] as const)('draws none on a press anywhere on %s', async (_name, overrides, opener, draws) => {
    const card = await mount({ tap_action: { action: 'none' }, ...overrides } as never, {
      width: 900,
      busy: true,
    });

    const surface = await open(card, opener);
    const { pressed, colored } = presses(surface.shadowRoot!);

    expect(
      deepElements(surface.shadowRoot!).some((element) => matches(element, draws)),
      draws,
    ).toBe(true);
    expect(pressed['WebKit on iOS']).toBeGreaterThan(0);
    expect(colored).toEqual([]);
  });
});
