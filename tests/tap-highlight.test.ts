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
 *
 * With the highlight gone, a control's own press state is its only answer, and some had none: the
 * highlight had been the whole of it. So every case also presses each control a finger can reach,
 * and requires exactly one element to answer: the control, or one around it, as a row answers for
 * its body. happy-dom matches no `:active`, so the press is an attribute standing in for it, on the
 * control and every element around it, as a browser gives `:active`, read against the `:active`
 * rules of the control's own stylesheet that paint on a touch screen. A field answers with its
 * caret or picker, and the layout already shown stays still on purpose; both are left out by name.
 */

import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import { declarations } from './helpers/css-declarations';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import type * as Types from '../src/config/types';
import type { PopoverParams } from '../src/interaction/popover-model';
import { findDayHit } from '../src/rendering/activation';
import { DAY_PANEL_TAG } from '../src/rendering/day-panel';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
import { SEARCH_PANEL_TAG } from '../src/rendering/search-panel';
import { cardStyles } from '../src/rendering/styles';
import * as Loader from '../src/utils/todos-loader';
import '../src/calendar-card-pro';

// A card with lists loads the real `todos.js` from source, as the to-do tests load it.
vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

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

/**
 * Four more of Anna's later on the day the card opens on, so a month's day runs to "+N more", one
 * with a web address for its place and one in its description.
 */
const BUSY_DAY = ['Standup', 'Review', 'Lunch', 'Planning'].map((summary, hour) => ({
  summary,
  start: { dateTime: `2026-06-17T${hour + 11}:00:00Z` },
  end: { dateTime: `2026-06-17T${hour + 11}:30:00Z` },
  ...(summary === 'Review'
    ? { location: 'https://example.com/room', description: 'Notes at https://example.com/notes' }
    : {}),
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
  const colored = new Set<string>();
  let pressed = 0;
  readStyles(card.shadowRoot!, () => {
    for (const element of card.shadowRoot!.querySelectorAll('*')) {
      const node = highlighted(element);
      if (!node) continue;
      pressed += 1;
      const color = highlightColor(node, card);
      if (color !== 'transparent') colored.add(`${named(node)} (${color})`);
    }
  });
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
    const { controls, silent, doubled } = pressStates(card.shadowRoot!);

    expect(card.shadowRoot!.querySelector(draws), draws).not.toBeNull();
    expect(pressed).toBeGreaterThan(100);
    expect(colored).toEqual([]);
    expect(controls).toBeGreaterThan(10);
    expect(silent).toEqual([]);
    expect(doubled).toEqual([]);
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

/** A Lit stylesheet, as an element's `elementStyles` holds it. */
interface CSSResultLike {
  readonly cssText: string;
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

/** A declaration these tests ask the value of. */
const ASKED = /(?<![\w-])(?:cursor|display|visibility|pointer-events)\s*:[^;}]*/g;

/** The rules of each stylesheet that bear on what is asked, as a sheet of their own. */
const ASKED_SHEETS = new WeakMap<CSSStyleSheet, CSSStyleSheet>();

function askedSheet(sheet: CSSStyleSheet): CSSStyleSheet {
  let asked = ASKED_SHEETS.get(sheet);
  if (!asked) {
    const rules = [...sheet.cssRules].map((rule) => rule.cssText);
    const values = rules.flatMap((rule) => rule.match(ASKED) ?? []);
    // And the custom properties those values read.
    const names = values.flatMap((value) => value.match(/--[\w-]+/g) ?? []);
    asked = new CSSStyleSheet();
    asked.replaceSync(
      rules
        .filter((rule) => rule.search(ASKED) >= 0 || names.some((name) => rule.includes(name)))
        .join('\n'),
    );
    ASKED_SHEETS.set(sheet, asked);
  }
  return asked;
}

/**
 * Reads computed styles below `root` with only the rules that set what is asked of them. happy-dom
 * matches every rule of a sheet, parsed anew, against every element, some 4 ms each with the card's
 * whole stylesheet, and reads all of it again once an attribute has changed.
 *
 * @param root - A card's or a panel's shadow root
 * @param read - Reads them, and changes nothing
 * @returns What it returns
 */
function readStyles<T>(root: ParentNode, read: () => T): T {
  const roots = [root, ...deepElements(root).map((element) => element.shadowRoot)].filter(
    (each): each is ShadowRoot => each instanceof ShadowRoot,
  );
  const whole = roots.map((each) => each.adoptedStyleSheets);
  for (const each of roots) each.adoptedStyleSheets = each.adoptedStyleSheets.map(askedSheet);
  try {
    return read();
  } finally {
    roots.forEach((each, at) => (each.adoptedStyleSheets = whole[at]));
  }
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
  readStyles(root, () => {
    for (const element of deepElements(root)) {
      for (const [engine, highlight] of ENGINES) {
        const node = highlight(element);
        if (!node) continue;
        pressed[engine] = (pressed[engine] ?? 0) + 1;
        const color = pageHighlightColor(node);
        if (color !== 'transparent') colored.add(`${engine}: ${named(node)} (${color})`);
      }
    }
  });
  return { pressed, colored: [...colored] };
}

/**
 * What a control is: a native one, or an element whose role makes it one. A field that takes
 * text, a date or a time, a select and a checkbox are left out below: each answers a press with
 * what the browser draws for it, a caret and a keyboard, a picker, or its own mark turning.
 */
const CONTROL = [
  'button',
  'a[href]',
  'input',
  'select',
  'textarea',
  'summary',
  ...['button', 'link', 'checkbox', 'switch', 'tab', 'radio', 'option'].map(
    (role) => `[role="${role}"]`,
  ),
  ...['menuitem', 'menuitemcheckbox', 'menuitemradio'].map((role) => `[role="${role}"]`),
].join(', ');
const ANSWERS_ITSELF =
  'input:not([type="button"], [type="submit"], [type="reset"], [type="image"]), select, textarea';
const OUT_OF_REACH = '[hidden], [inert], [aria-hidden="true"]';

/**
 * The layout already shown, in the switcher and in its menu, the to-do sidebar's chosen tab, the
 * add form's shown mode, and the to-do view's chosen list or tile: a press on one changes nothing
 * but close its menu, and the stylesheet keeps it still on purpose (`:not(.selected)`,
 * `:not([aria-pressed='true'])`), so a wash is never taken for the selection's tint.
 */
const STILL_ON_PURPOSE = [
  '.view-switcher-segment.selected',
  '.layout-menu-row.selected',
  '.todo-sb-segment[aria-pressed="true"]',
  '.todo-add-mode[aria-pressed="true"]',
  '.todo-tile.selected',
  '.todo-rail-row.selected',
].join(', ');

/** The attribute that stands in for `:active` below. */
const PRESSED = 'data-test-pressed';

/**
 * A press as the stylesheets draw it: `:active`, which the browser gives the pressed element and
 * every element around it, and `data-add-pressed`, which the card's gesture recognizer gives the
 * day a press on a day's add button lands on (`_washDay`, pinned in `day-tap-add.test.ts`).
 */
const ACTIVE = /:active\b/;
const PRESS = /:active\b|\[data-add-pressed\]/;

/** A declaration that draws something a reader sees, rather than taking it away. */
const PAINTS =
  /^(background(-color|-image)?|box-shadow|color|opacity|text-decoration(-line)?|outline(-color)?|border(-color)?|filter|transform)$|^--.*(wash|press)/;
const DRAWS_NOTHING = /^(none|0|0px|transparent|initial|inherit|unset)$/;

/**
 * At-rules a current touch screen does not read: a real pointer's hover, forced colors, and a
 * fallback for a browser without a feature (`color-mix-fallback.test.ts` pins those).
 */
const NOT_ON_TOUCH = /\(hover: ?hover\)|forced-colors|^@supports not\b/;

/**
 * A press rule as the model reads it, one declaration each: its selector, the same with
 * {@link PRESSED} in place of `:active` and without a closing pseudo-element, that pseudo-element,
 * and where it falls in the cascade.
 */
interface PressRule {
  readonly selector: string;
  readonly base: string;
  readonly pseudo: string;
  readonly property: string;
  readonly value: string;
  readonly index: number;
}

/**
 * The text of every stylesheet a shadow root draws with, in the order it applies them: its adopted
 * sheets, each read from the element's own source where it is one of its static styles, and from
 * the CSSOM where it was adopted at runtime, as `todos.js` adopts its own and the seams'.
 *
 * @param root - A card's or a panel's shadow root
 * @returns The text
 */
function rootSheetText(root: ShadowRoot): string {
  const type = root.host.constructor as {
    elementStyles?: Array<{ cssText: string; styleSheet?: CSSStyleSheet }>;
  };
  const own = type.elementStyles ?? [];
  const adopted = [...(root.adoptedStyleSheets ?? [])];
  if (!adopted.length) return own.map((style) => style.cssText).join('\n');
  return adopted
    .map(
      (sheet) =>
        own.find((style) => style.styleSheet === sheet)?.cssText ??
        [...sheet.cssRules].map((rule) => rule.cssText).join('\n'),
    )
    .join('\n');
}

/**
 * Every rule a shadow root draws with that a press selects and a current touch screen reads.
 *
 * @param root - A card's or a panel's shadow root
 * @returns The rules, in source order
 */
function pressRulesOf(root: ShadowRoot): PressRule[] {
  return declarations(rootSheetText(root))
    .filter((d) => !d.at.some((prelude) => NOT_ON_TOUCH.test(prelude)))
    .flatMap((d) =>
      d.selectors
        .filter((selector) => PRESS.test(selector))
        .map((selector) => {
          const pseudo = /::?(before|after)$/.exec(selector)?.[0] ?? '';
          return {
            selector,
            base: selector
              .slice(0, selector.length - pseudo.length)
              .replace(new RegExp(ACTIVE.source, 'g'), `[${PRESSED}]`),
            pseudo: pseudo.replace(/^:+/, '::'),
            property: d.property,
            value: d.value,
            index: d.index,
          };
        }),
    );
}

/**
 * Presses a control as a browser does: marks it and every element around it in its shadow root
 * as pressed, as `:active` does, and a day's add button as the recognizer does, then hands each
 * element the press may paint, the control, one around it or one inside it, the press rules it
 * takes only while pressed.
 *
 * @param control - A control the card or a panel draws
 * @param rules - Its root's press rules
 * @returns The rules each element takes while pressed
 */
function pressedRules(control: Element, rules: PressRule[]): Map<Element, PressRule[]> {
  const chain: Element[] = [];
  for (let at: Element | null = control; at; at = at.parentElement) chain.push(at);
  const candidates = [...chain, ...control.querySelectorAll('*')];
  const before = rules.map((rule) => new Set(candidates.filter((c) => matches(c, rule.base))));
  const adds = (control as { calendarCardDayAdd?: number }).calendarCardDayAdd !== undefined;
  const card = chain.find((element) => element.localName === 'ha-card') ?? null;
  const day = adds
    ? (findDayHit(chain, card, { x: 0, y: 0 })?.element as Element | undefined)
    : undefined;
  for (const element of chain) element.setAttribute(PRESSED, '');
  day?.setAttribute('data-add-pressed', '');
  try {
    const taken = new Map<Element, PressRule[]>();
    rules.forEach((rule, at) => {
      for (const c of candidates) {
        if (before[at].has(c) || !matches(c, rule.base)) continue;
        taken.set(c, [...(taken.get(c) ?? []), rule]);
      }
    });
    return taken;
  } finally {
    for (const element of chain) element.removeAttribute(PRESSED);
    day?.removeAttribute('data-add-pressed');
  }
}

/**
 * What a press on a control lays on its own box, by layer: what paints the box itself or its
 * `::before`, which its positioned children cover, and its `::after`, which paints over them.
 *
 * @param control - A control the card or a panel draws
 * @returns Each layer's declarations, as `selector { property: value }`
 */
function pressLayers(control: Element): { under: string[]; over: string[] } {
  const rules = pressedRules(control, pressRulesOf(control.getRootNode() as ShadowRoot)).get(
    control,
  );
  const line = (rule: PressRule) => `${rule.selector} { ${rule.property}: ${rule.value} }`;
  return {
    under: (rules ?? [])
      .filter((rule) => rule.pseudo !== '::after')
      .filter((rule) => PAINTS.test(rule.property) && !DRAWS_NOTHING.test(rule.value))
      .map(line),
    over: (rules ?? []).filter((rule) => rule.pseudo === '::after').map(line),
  };
}

/**
 * What a press on a control draws: each element that, once every press rule it takes is weighed
 * in source order, a property for itself or a pseudo-element of its own paints. A later rule that
 * takes a wash back, as the to-do row takes its body's where `:has()` lets it wash the row, wins.
 * Specificity is not weighed: these sheets write an override after the rule it overrides.
 *
 * @param control - A control the card or a panel draws
 * @param rules - Its root's press rules
 * @returns The elements the press paints
 */
function pressAnswers(control: Element, rules: PressRule[]): Element[] {
  const painted: Element[] = [];
  for (const [element, taken] of pressedRules(control, rules)) {
    const last = new Map<string, PressRule>();
    for (const rule of taken) {
      const key = `${rule.pseudo}|${rule.property}`;
      if ((last.get(key)?.index ?? -1) < rule.index) last.set(key, rule);
    }
    const paints = [...last.values()].some(
      (rule) => PAINTS.test(rule.property) && !DRAWS_NOTHING.test(rule.value),
    );
    if (paints) painted.push(element);
  }
  return painted;
}

/**
 * Every control below `root`, through the card's and its panels' shadow roots, that a finger can
 * reach and that does not answer a press itself; and the ones of them a press draws nothing on.
 *
 * @param root - A card's or a panel's shadow root
 * @returns How many controls there are, and the silent ones
 */
function pressStates(root: ParentNode): {
  controls: number;
  names: string[];
  silent: string[];
  doubled: string[];
} {
  const silent = new Set<string>();
  const doubled = new Set<string>();
  const names = new Set<string>();
  const rules = new Map<ShadowRoot, PressRule[]>();
  // All of them before the first press, which would have every style read again.
  const controls = readStyles(root, () =>
    deepElements(root).filter((element) => {
      if (!element.matches(CONTROL) || element.matches(ANSWERS_ITSELF)) return false;
      if (element.matches(':disabled, [aria-disabled="true"]')) return false;
      if (element.closest(OUT_OF_REACH) || element.matches(STILL_ON_PURPOSE)) return false;
      const style = getComputedStyle(element);
      // The card's tap control covers the card for assistive technology and takes no pointer input:
      // a tap lands on whatever is under it, and the card's ripple answers.
      return (
        style.display !== 'none' && style.visibility !== 'hidden' && style.pointerEvents !== 'none'
      );
    }),
  );
  for (const element of controls) {
    names.add(named(element));
    const root = element.getRootNode() as ShadowRoot;
    if (!rules.has(root)) rules.set(root, pressRulesOf(root));
    const painted = pressAnswers(element, rules.get(root)!);
    if (!painted.length) silent.add(named(element));
    if (painted.length > 1) doubled.add(`${named(element)}: ${painted.map(named).join(', ')}`);
  }
  return {
    controls: controls.length,
    names: [...names],
    silent: [...silent],
    doubled: [...doubled],
  };
}

/** A repeating event on Ben's calendar, at a place a zone names, with a link in its notes. */
const REVIEW = {
  summary: 'Review',
  dtstart: '2026-06-17T07:00:00+00:00',
  dtend: '2026-06-17T07:30:00+00:00',
  location: 'Riverside Pool',
  description: 'Notes at https://example.com/notes',
  uid: 'u-review',
  rrule: 'FREQ=WEEKLY;BYDAY=WE',
  recurrence_id: '20260617T070000Z',
};
/**
 * Opens the event popover on {@link REVIEW} as Home Assistant's dialog manager does, and waits for
 * it to draw. Its tile token is answered, so a place a zone names gets a map.
 *
 * @param params - What differs from an editable, deletable event
 * @param states - Home Assistant's states
 * @returns The popover
 */
const show = async (params: Partial<PopoverParams>, states: Record<string, unknown> = {}) => {
  const surface = document.createElement(EVENT_POPOVER_TAG) as HTMLElement & {
    hass?: unknown;
    showDialog(params: PopoverParams): void;
    readonly updateComplete: Promise<boolean>;
  };
  surface.hass = {
    states,
    localize: () => '',
    callWS: vi.fn(async (message: { type: string }) =>
      message.type === 'map_tiles/access_token' ? { token: 'tok' } : undefined,
    ),
  };
  surface.showDialog({
    mode: 'event',
    calendarId: BEN,
    entry: REVIEW,
    display: {
      title: REVIEW.summary,
      location: REVIEW.location,
      description: REVIEW.description,
    },
    canEdit: true,
    canDelete: true,
    color: 'rgb(51, 102, 204)',
    calendars: [{ id: BEN, name: 'Ben', color: 'rgb(51, 102, 204)' }],
    language: 'en',
    hour24: true,
    dark: false,
    updated: vi.fn(),
    ...params,
  } as PopoverParams);
  document.body.appendChild(surface);
  await surface.updateComplete;
  await surface.updateComplete;
  return surface;
};

/** The event popover's own stylesheet. */
const EVENT_POPOVER_SHEET = () =>
  (
    customElements.get(EVENT_POPOVER_TAG) as unknown as { elementStyles: CSSResultLike[] }
  ).elementStyles
    .map((style) => style.cssText)
    .join('\n');

/** A zone named as {@link REVIEW}'s place is, so the popover draws a map. */
const POOL = {
  'zone.pool': {
    entity_id: 'zone.pool',
    state: '0',
    attributes: { friendly_name: 'Riverside Pool', latitude: 52.5, longitude: 13.45 },
  },
};

/** Every resize observer the card makes while {@link Sizing} stands in, and what each watches. */
class Sizing {
  static all: Sizing[] = [];
  readonly watched: Element[] = [];
  constructor(readonly callback: ResizeObserverCallback) {
    Sizing.all.push(this);
  }
  observe(target: Element): void {
    this.watched.push(target);
  }
  unobserve(target: Element): void {
    this.watched.splice(this.watched.indexOf(target), 1);
  }
  disconnect(): void {
    this.watched.length = 0;
  }
}

/** Hands each observer watching an element the size a browser would lay it out at. */
function tell(element: Element, width: number, height: number): void {
  const entry = {
    target: element,
    contentRect: { width, height, top: 0, left: 0, right: width, bottom: height },
    borderBoxSize: [{ inlineSize: width, blockSize: height }],
    contentBoxSize: [{ inlineSize: width, blockSize: height }],
  };
  for (const observer of Sizing.all) {
    if (observer.watched.includes(element)) {
      observer.callback([entry as unknown as ResizeObserverEntry], observer as never);
    }
  }
}

const CHORES = 'todo.chores';
const SHOPPING = 'todo.shopping';

/** Chores keeps dates, times and notes, one of them overdue and one done; Shopping keeps none. */
const LISTS = {
  [CHORES]: { state: '6', attributes: { supported_features: 127, friendly_name: 'Chores' } },
  [SHOPPING]: { state: '5', attributes: { supported_features: 15, friendly_name: 'Shopping' } },
};
const CHORE_ITEMS = [
  pushed('d1', 'Dust the shelves'),
  pushed('p1', 'Paint the fence', { due: '2026-06-19' }),
  pushed('v1', 'Vacuum', { due: '2026-06-18' }),
  pushed('t1', 'Take out the recycling', { due: '2026-06-17T18:00:00Z' }),
  pushed('b1', 'Bins out', { due: '2026-06-17' }),
  pushed('w1', 'Water the plants', { due: '2026-06-16' }),
  pushed('c1', 'Clean the windows', { status: 'completed' }),
];
const SHOPPING_ITEMS = ['Milk', 'Eggs', 'Bread', 'Apples', 'Oranges'].map((name) =>
  pushed(name.toLowerCase(), name),
);

/**
 * Mounts a card with Anna's and Ben's calendars and two lists, its `todos.js` loaded, both lists
 * delivered, and the sidebar laid out as a browser would, 400 px tall, so each list is cut short.
 *
 * @param overrides - What differs from the card
 * @param width - The card's width
 * @returns The card
 */
async function mountWithLists(
  overrides: Record<string, unknown>,
  width: number,
): Promise<CardUnderTest> {
  const lists = fakeTodoHass({ lists: LISTS });
  const calendars = hass(true);
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig({
    type: 'custom:calendar-card-pro',
    entities: [ANNA, BEN],
    days_to_show: 3,
    todo_lists: [CHORES, SHOPPING],
    toolbar: { show: true },
    ...overrides,
  });
  card.hass = {
    ...lists.hass,
    ...calendars,
    states: { ...lists.hass.states, ...calendars.states },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callService: () => {},
  };
  document.body.appendChild(card);
  await settle(card);
  card.fitToWidth(width);
  await settle(card);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle(card);
  lists.push(CHORES, CHORE_ITEMS);
  lists.push(SHOPPING, SHOPPING_ITEMS);
  await settle(card);
  const sized = (selector: string, inline: number, block: number) => {
    for (const element of card.shadowRoot!.querySelectorAll(selector)) tell(element, inline, block);
  };
  sized('.todo-sb', 320, 500);
  sized('.todo-sb-scroll', 304, 400);
  sized('[data-measure="head"]', 304, 45);
  sized('[data-measure="row"]', 304, 44);
  sized('[data-measure="row2"]', 304, 60);
  sized('[data-measure="status"]', 304, 44);
  sized('[data-measure="more"]', 304, 28);
  sized('[data-measure="room"]', 200, 20);
  sized('.todo-sb-due', 50, 18);
  await new Promise((resolve) => setTimeout(resolve, 40));
  await settle(card);
  return card;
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
    const card = await mount({ tap_action: { action: 'none' }, ...overrides } as never, {
      width,
      busy: true,
    });

    const { pressed, colored } = presses(card.shadowRoot!);
    const { controls, silent, doubled } = pressStates(card.shadowRoot!);

    expect(inCard(card, 'ha-card').classList.contains('card-interactive')).toBe(false);
    expect(pressed.Chromium).toBeGreaterThan(50);
    expect(pressed['WebKit on iOS']).toBeGreaterThan(50);
    expect(colored).toEqual([]);
    expect(controls).toBeGreaterThan(10);
    expect(silent).toEqual([]);
    expect(doubled).toEqual([]);
  });

  it('answers a press on a link in an event with the link alone', async () => {
    // A row draws its links only while a press on the event runs nothing (rowLinksOn).
    const card = await mount(
      {
        tap_action: { action: 'none' },
        event_tap_action: { action: 'none' },
        open_links: true,
        show_description: true,
      } as never,
      { width: 900, busy: true },
    );

    const links = [...card.shadowRoot!.querySelectorAll('.event-link')];
    const { silent, doubled } = pressStates(card.shadowRoot!);

    expect(links).toHaveLength(2);
    const rules = pressRulesOf(card.shadowRoot!);
    for (const link of links) expect(pressAnswers(link, rules)).toEqual([link]);
    expect(silent).toEqual([]);
    expect(doubled).toEqual([]);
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

  it("defines every wash a panel's own presses paint with", () => {
    for (const tag of [DAY_PANEL_TAG, EVENT_POPOVER_TAG, SEARCH_PANEL_TAG]) {
      // The panel's own sheets and its own washes: the Day Panel adopts the card's sheet too, and
      // takes the card's colors inline, as the card sets them.
      const type = customElements.get(tag) as unknown as { elementStyles: CSSResultLike[] };
      const text = type.elementStyles
        .filter((style) => style.cssText !== cardStyles.cssText)
        .map((style) => style.cssText)
        .join('\n');
      const all = declarations(text);
      const declared = new Set(all.map((d) => d.property).filter((name) => name.startsWith('--')));
      const used = all
        .filter((d) => PAINTS.test(d.property) && d.selectors.some((sel) => PRESS.test(sel)))
        .flatMap((d) => [...d.value.matchAll(/var\((--[\w-]+)\)/g)].map((match) => match[1]))
        .filter((name) => /-(wash|press)$/.test(name));

      expect(used.length, tag).toBeGreaterThan(0);
      expect(
        used.filter((name) => !declared.has(name)),
        tag,
      ).toEqual([]);
    }
  });

  it.each([
    ['the Day Panel, from a day\'s "+N more"', { view: 'month' }, '.month-more', '.event'],
    ["an event's details", {}, '.event-interactive', 'button'],
    [
      'the search panel, with results',
      { toolbar: { ...EVERY_CONTROL, search: true } },
      '.search-button',
      '.result',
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
    const field = surface.shadowRoot!.querySelector<HTMLInputElement>('.field-input');
    if (field) {
      field.value = 'e';
      field.dispatchEvent(new Event('input'));
      await settle(card);
      await (surface as HTMLElement & { readonly updateComplete: Promise<boolean> }).updateComplete;
    }
    const { pressed, colored } = presses(surface.shadowRoot!);
    const panel = pressStates(surface.shadowRoot!);
    const opening = pressStates(card.shadowRoot!);

    expect(
      deepElements(surface.shadowRoot!).some((element) => matches(element, draws)),
      draws,
    ).toBe(true);
    expect(pressed['WebKit on iOS']).toBeGreaterThan(0);
    expect(colored).toEqual([]);
    expect(panel.controls).toBeGreaterThan(0);
    expect(panel.silent).toEqual([]);
    expect(panel.doubled).toEqual([]);
    expect(opening.silent).toEqual([]);
    expect(opening.doubled).toEqual([]);
  });
  it('washes a pressed map over its tiles, which cover the link the press is on', async () => {
    const mapped = await show({ canEdit: false, canDelete: false }, POOL);
    await vi.waitFor(() =>
      expect(mapped.shadowRoot!.querySelector('a.map-link > img')).not.toBeNull(),
    );
    const link = mapped.shadowRoot!.querySelector('a.map-link')!;
    // The tiles are the link's own children, positioned, so they paint over its background and
    // its ::before, and only its ::after paints over them.
    const tiles = declarations(EVENT_POPOVER_SHEET()).filter(
      (d) => d.selectors.includes('.map img') && d.property === 'position',
    );

    const { under, over } = pressLayers(link);

    expect(tiles.map((d) => d.value)).toEqual(['absolute']);
    expect(under).toEqual([]);
    expect(over).toEqual([
      ".map-link:active::after { content: '' }",
      '.map-link:active::after { position: absolute }',
      '.map-link:active::after { inset: 0 }',
      '.map-link:active::after { background-image: linear-gradient(var(--press-wash), var(--press-wash)) }',
    ]);
  });

  it('answers a press on every control of an event popover, in each of its phases', async () => {
    const seen = new Set<string>();
    const check = (surface: HTMLElement) => {
      const { names, silent, doubled } = pressStates(surface.shadowRoot!);
      for (const name of names) seen.add(name);
      expect(silent).toEqual([]);
      expect(doubled).toEqual([]);
    };
    const press = async (
      surface: HTMLElement & { readonly updateComplete: Promise<boolean> },
      selector: string,
    ) => {
      const control = surface.shadowRoot!.querySelector<HTMLElement>(selector);
      expect(control, selector).not.toBeNull();
      control!.click();
      await surface.updateComplete;
      await surface.updateComplete;
    };

    // Read only: its links, and the pin that opens the place on a map.
    check(await show({ canEdit: false, canDelete: false }));
    // Read only, where a zone names the place: the map's link and its credits.
    const mapped = await show({ canEdit: false, canDelete: false }, POOL);
    await vi.waitFor(() => expect(mapped.shadowRoot!.querySelector('a.map-link')).not.toBeNull());
    check(mapped);
    // Editable: the time, then its editor with Done and the weekdays it repeats on, then Save once
    // something changed, then the question Delete asks of a repeating event, whose Delete answers a
    // press once an answer is chosen.
    const editable = await show({});
    check(editable);
    await press(editable, 'button.cell.time');
    check(editable);
    const title = editable.shadowRoot!.querySelector<HTMLInputElement>(
      'input.title, textarea.title',
    )!;
    title.dispatchEvent(new Event('focus'));
    title.value = 'Review, moved';
    title.dispatchEvent(new Event('input'));
    await editable.updateComplete;
    await editable.updateComplete;
    check(editable);
    await press(editable, '.foot > .btn:not(.end):not(.primary)');
    check(editable);
    await press(editable, '.ask input');
    check(editable);

    expect([...seen].sort()).toEqual(
      expect.arrayContaining([
        'a',
        'a.pin',
        'a.map-link',
        'button.btn.words',
        'button.btn.end.words.cancel',
        'button.btn.danger.confirm',
        'button.btn.primary',
        'button.btn.reveal',
        'button.done',
        'button.day',
        'button.day.on',
      ]),
    );
  });
  describe('on a card with to-do lists', () => {
    const resizeObserver = globalThis.ResizeObserver;

    beforeEach(() => {
      Sizing.all = [];
      globalThis.ResizeObserver = Sizing as unknown as typeof ResizeObserver;
    });

    afterEach(() => {
      globalThis.ResizeObserver = resizeObserver;
    });

    // Alone on a quiet machine these take up to 1 s; a busy runner has taken five times as long.
    it.each([
      ['in Month, beside the sidebar', { view: 'month' }, 1200, '.todo-sb .todo-body'],
      ['in the To-dos view', { view: 'todos' }, 1200, '.todo-view-surface .todo-body'],
      ['in List, its to-dos among the events', { view: 'list' }, 900, 'td.todo-cell'],
    ] as const)(
      'answers a press on every control %s',
      { timeout: 15_000 },
      async (_name, overrides, width, draws) => {
        const card = await mountWithLists(overrides, width);

        const { controls, names, silent, doubled } = pressStates(card.shadowRoot!);
        const { colored } = presses(card.shadowRoot!);

        expect(card.shadowRoot!.querySelector(draws), draws).not.toBeNull();
        expect(controls).toBeGreaterThan(10);
        expect(
          names.some((name) => name.includes('todo')),
          names.join(', '),
        ).toBe(true);
        expect(silent).toEqual([]);
        expect(doubled).toEqual([]);
        expect(colored).toEqual([]);
      },
    );

    it("answers a press on every control of a list's peek", async () => {
      const card = await mountWithLists({ view: 'month' }, 1200);

      const peek = await open(card, `[data-block-key="list:${SHOPPING}"] > .todo-sb-more`);
      const { controls, silent, doubled } = pressStates(peek.shadowRoot!);
      const { colored } = presses(peek.shadowRoot!);

      expect(peek.shadowRoot!.querySelector('.todo-row'), '.todo-row').not.toBeNull();
      expect(controls).toBeGreaterThan(4);
      expect(silent).toEqual([]);
      expect(doubled).toEqual([]);
      expect(colored).toEqual([]);
    });

    it('answers a press on every control of the add form, as an event and as a to-do', async () => {
      const card = await mountWithLists({ toolbar: { show: true, add_event: true } }, 900);

      const form = await open(card, '.add-event-button');
      const root = form.shadowRoot!;
      const modes = () => [...root.querySelectorAll<HTMLButtonElement>('button.todo-add-mode')];
      const seen: string[] = [];
      for (const mode of [0, 1]) {
        if (mode) {
          modes()[1].click();
          await settle(card);
          await (form as HTMLElement & { readonly updateComplete: Promise<boolean> })
            .updateComplete;
        }
        const { controls, names, silent, doubled } = pressStates(root);
        const { colored } = presses(root);
        seen.push(
          modes()
            .map((button) => button.getAttribute('aria-pressed'))
            .join(' '),
        );

        expect(names).toContain('button.todo-add-mode');
        expect(names).toContain('button.btn.reveal');
        expect(controls).toBeGreaterThan(1);
        expect(silent).toEqual([]);
        expect(doubled).toEqual([]);
        expect(colored).toEqual([]);
      }
      expect(seen).toEqual(['true false', 'false true']);
    });
  });
});
