/**
 * `hover_highlight` and `press_animation`: a card that turns an answer to the pointer off draws
 * every stylesheet it and its panels hold with that state never matching (`pointer-feedback.ts`).
 *
 * Three things are pinned. The rewrite says what a card draws with the pointer nowhere over it, or
 * nothing pressed, and nothing else: on every stylesheet the card and its panels adopt, a copy
 * keeps every declaration and every at-rule as written, and only the states change. The states
 * themselves are an inventory: every attribute a selector reads is either one of the four states
 * or named here as no state of the pointer, so a hover drawn later on an attribute of its own fails
 * until `HOVER_STATES` or `PRESS_STATES` takes it. And the card and its panels hold the copies only
 * while an answer is off: a card with both answers adopts the sheets it always did.
 *
 * happy-dom matches no `:hover` or `:active`, so what a browser draws under the pointer is read from
 * the sheets each root holds; it was rendered in Chromium and WebKit for the pull request.
 */

import { type CSSResult, css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import { declarations } from './helpers/css-declarations';
import { fakeTodoHass } from './helpers/todo-fakes';
import type * as Types from '../src/config/types';
import { DAY_PANEL_TAG } from '../src/rendering/day-panel';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
import { identityStyles } from '../src/rendering/identity-styles';
import { OVERLAY_TAG } from '../src/rendering/overlay';
import {
  FULL_FEEDBACK,
  HOVER_STATES,
  NEVER_MATCHES,
  PRESS_STATES,
  type PointerFeedback,
  REVEALS,
  applyPointerFeedback,
  pointerFeedback,
  rewriteSelectors,
  selectorWords,
  withoutPointerStates,
} from '../src/rendering/pointer-feedback';
import { SEARCH_PANEL_TAG } from '../src/rendering/search-panel';
import { cardStyles } from '../src/rendering/styles';
import { todoSeamStyles } from '../src/rendering/todo-styles';
import { todoStyles } from '../src/todos/styles';
import * as Loader from '../src/utils/todos-loader';
import '../src/calendar-card-pro';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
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

const NO_HOVER: PointerFeedback = { hover: false, press: true };
const NO_PRESS: PointerFeedback = { hover: true, press: false };
const NEITHER: PointerFeedback = { hover: false, press: false };

/** The panels the card opens, each a Lit element with its stylesheets. */
const PANEL_TAGS = [EVENT_POPOVER_TAG, DAY_PANEL_TAG, SEARCH_PANEL_TAG, OVERLAY_TAG];

/** Every stylesheet the card, its to-do seams, `todos.js` and its panels adopt, by name. */
const SHEETS: ReadonlyArray<readonly [string, string]> = [
  ['card', cardStyles.cssText],
  // The filter's faces and Only, which every card drawing the filter adopts.
  ['identities', identityStyles.cssText],
  ['seams', todoSeamStyles.cssText],
  ['todos', todoStyles(css).cssText],
  ...PANEL_TAGS.flatMap((tag) =>
    (customElements.get(tag) as unknown as { elementStyles: CSSResult[] }).elementStyles
      .filter((style) => style !== cardStyles)
      .map((style, index) => [`${tag} ${index}`, style.cssText] as const),
  ),
];

/** Whether a selector draws on a state, read fresh so a global pattern's position never carries. */
const draws = (pattern: RegExp, selector: string) => new RegExp(pattern.source).test(selector);

/** Whether a selector is one of the reveals `hover_highlight` keeps. */
const reveals = (selector: string) => REVEALS.map(selectorWords).includes(selectorWords(selector));

describe('the rewrite', () => {
  it('keeps every stylesheet as written while both answers are on', () => {
    for (const [name, text] of SHEETS) {
      expect(
        rewriteSelectors(text, (selector) => selector),
        name,
      ).toBe(text);
      expect(withoutPointerStates(text, FULL_FEEDBACK), name).toBe(text);
    }
  });

  it('turns a state off rule for rule: what is under the pointer never, what is not always', () => {
    const text = `
      /* .note:hover, kept */
      @media (hover: hover) {
        .row:hover, .row:focus-visible { background: var(--wash) }
        .line:not([data-ring-hover]):hover > .ring { content: ':hover' }
      }
      .row:not(:hover) .aside { opacity: 0 }
      .row:active, .day[data-add-pressed] { background: red }
      .todo-row:hover > .todo-info { visibility: visible }
      .chip[aria-pressed='true'] { color: blue }
      @keyframes spin { from { transform: none } }
    `;

    expect(withoutPointerStates(text, NO_HOVER)).toBe(`
      /* .note:hover, kept */
      @media (hover: hover) {
        .row${NEVER_MATCHES}, .row:focus-visible { background: var(--wash) }
        .line:not(${NEVER_MATCHES})${NEVER_MATCHES} > .ring { content: ':hover' }
      }
      .row:not(${NEVER_MATCHES}) .aside { opacity: 0 }
      .row:active, .day[data-add-pressed] { background: red }
      .todo-row:hover > .todo-info { visibility: visible }
      .chip[aria-pressed='true'] { color: blue }
      @keyframes spin { from { transform: none } }
    `);
    expect(withoutPointerStates(text, NO_PRESS)).toBe(`
      /* .note:hover, kept */
      @media (hover: hover) {
        .row:hover, .row:focus-visible { background: var(--wash) }
        .line:not([data-ring-hover]):hover > .ring { content: ':hover' }
      }
      .row:not(:hover) .aside { opacity: 0 }
      .row${NEVER_MATCHES}, .day${NEVER_MATCHES} { background: red }
      .todo-row:hover > .todo-info { visibility: visible }
      .chip[aria-pressed='true'] { color: blue }
      @keyframes spin { from { transform: none } }
    `);
  });

  it('keeps telling a press on a ring from one on its line with hover off', () => {
    const ring = '.todo-checkable[data-ring-hover]:active > .todo-line-ring::after';
    const line = ".todo-line[role='button']:not([data-ring-hover]):active";
    const text = `${ring} { background: red } ${line} { box-shadow: none }`;
    expect(withoutPointerStates(text, NO_HOVER)).toBe(text);
    const todos = withoutPointerStates(todoStyles(css).cssText, NO_HOVER);
    const selectors = new Set(declarations(todos).flatMap((d) => d.selectors));
    expect(selectors.has(ring)).toBe(true);
    expect(selectors.has(line)).toBe(true);
  });

  it('keeps a reveal however the build has collapsed its whitespace', () => {
    expect(withoutPointerStates('.todo-row:hover>.todo-info{visibility:visible}', NO_HOVER)).toBe(
      '.todo-row:hover>.todo-info{visibility:visible}',
    );
    expect(selectorWords('\n  .todo-row:hover   >  .todo-info ')).toBe(
      '.todo-row:hover>.todo-info',
    );
  });

  it.each([
    ['hover', NO_HOVER],
    ['press', NO_PRESS],
    ['both', NEITHER],
  ] as const)('changes only selectors with %s off, on every stylesheet', (_name, feedback) => {
    for (const [name, text] of SHEETS) {
      const before = declarations(text);
      const after = declarations(withoutPointerStates(text, feedback));
      expect(after.length, name).toBe(before.length);
      const shape = (list: typeof before) =>
        list.map(({ at, property, value }) => ({ at, property, value }));
      expect(shape(after), name).toEqual(shape(before));
      for (const { selectors } of after) {
        for (const selector of selectors) {
          if (!feedback.press)
            expect(draws(PRESS_STATES, selector), `${name}: ${selector}`).toBe(false);
          // A press keeps its hovers, which then only say where the press is; a selector that
          // never matches may keep what it likes.
          const pressed = draws(PRESS_STATES, selector) || selector.includes(NEVER_MATCHES);
          if (!feedback.hover && !reveals(selector) && !pressed) {
            expect(draws(HOVER_STATES, selector), `${name}: ${selector}`).toBe(false);
          }
        }
      }
    }
  });

  it('keeps reveals that the stylesheets still draw', () => {
    const selectors = new Set(
      SHEETS.flatMap(([, text]) =>
        declarations(text).flatMap((d) => d.selectors.map(selectorWords)),
      ),
    );
    expect(REVEALS.filter((reveal) => !selectors.has(selectorWords(reveal)))).toEqual([]);
  });

  /**
   * Every attribute a selector reads, by whether it is a state of the pointer. A hover or a press
   * drawn later on an attribute of its own, as the ring's hover is drawn on `data-ring-hover`, is
   * missing from both lists and fails here until it is placed: in `HOVER_STATES` or `PRESS_STATES`,
   * so the options turn it off, or below, as something else.
   */
  it('knows every attribute a selector reads', () => {
    const STATES = ['data-add-pressed', 'data-ring-hover'];
    const NOT_STATES = [
      'aria-checked',
      'aria-disabled',
      'aria-expanded',
      // An all-day event on a day of Grid that is drawn beside those in view (styles/grid-slide.ts).
      'aria-hidden',
      // A toggle's state, pressed on or off, not a press in progress.
      'aria-pressed',
      'aria-selected',
      // An avatar whose picture failed to load, which shows its letters instead.
      'data-avatar-failed',
      // A one-line entry's tags and avatar giving way to its title (utils/month-line-fit.ts).
      // How the mode button is drawn: its word, a shorter one or a pictogram.
      'data-form',
      // Words over a day that an earlier one says already (rendering/said-once.ts).
      'data-again',
      'data-said-above',
      // A Summary with more days the way it is scrolled (rendering/days-run.ts).
      'data-goes-on',
      // A month whose weeks scroll (rendering/weeks-run.ts).
      'data-scrolls',
      // What an item the last line of a short month's day ends with is drawn beside.
      'data-ends',
      'data-given',
      // A list's words that read against the dashboard, for their cut (backlog item 1041).
      'data-reads',
      'data-rests',
      // A day of Day Cards beside those in view, while it moves (styles/grid-slide.ts).
      'style',
      // What a Grid marker gives up for a title that scrolls (todos/marker-fit.ts).
      'data-yields',
      'data-gives-way',
      // An event being drawn by a drag in Grid, which a drag needs to see.
      'data-add-draft',
      // The sidebar's line naming a list with something overdue further down (backlog item 912).
      // How Now & Next stand on their tile: words over an event, side by side, on one line, uncut.
      'data-above',
      'data-beside',
      'data-one-line',
      'data-whole',
      'data-ahead',
      'data-at',
      // A Summary's line that gives up its trips' days or its times for a title (backlog item 769).
      'data-bare',
      'data-block-key',
      'data-can-add',
      // How many avatars overlap in a list avatar's place, for a wrapped title's indent (849).
      'data-count',
      'data-custom',
      'data-docks',
      'data-drag',
      'data-dragging',
      'data-drop',
      'data-drop-over',
      'data-end',
      'data-grabbed',
      // The dates of Grid as the all-day rows come from under them or go back there (hours-shift.ts).
      'data-covers',
      'data-grid-cut',
      'data-grid-label-cut',
      'data-grid-label-omitted',
      'data-grid-title-alone',
      'data-grid-title-cut',
      'data-grid-title-fit',
      'data-grid-title-gap',
      'data-grid-title-labels',
      'data-grid-title-lines',
      'data-grid-weather-fit',
      // Keeps a popover's revealed control in place until a press on it ends.
      'data-held',
      // A pointer come to rest on a row's faces, which keeps its (i) out of reach (DESIGN A35).
      'data-info-held',
      // A row the keyboard's focus left, which takes its (i) away without motion (DESIGN A35).
      'data-info-still',
      // A Summary's count that stands in its snippets' place.
      'data-instead',
      'data-label-failed',
      'data-lanes-before',
      // The last of Grid's all-day rows as they go with their day, and once they have (hours-shift.ts).
      'data-leaves',
      'data-left',
      // An event a drag carries in Grid, drawn over the now line.
      'data-lifted',
      'data-list-head',
      // On a Summary's line while its snippets are measured.
      'data-measured',
      'data-month',
      'data-move-origin',
      'data-narrow',
      'data-on-line',
      'data-opens',
      // A day of a week that slides by: the one open, or one the card does not offer (week-row.ts).
      'data-open',
      'data-out',
      // Mutes the card's ripple under a press that answers with a wash of its own.
      'data-own-press',
      'data-pinned',
      'data-placed',
      // Keeps text unselected while a finger holds a row to lift it.
      'data-press',
      'data-probe',
      'data-raised',
      // Full size drawn edge to edge, as on a phone (`overlay: { size: screen }`).
      'data-screen',
      // A to-do's title on a line under its label, avatar and faces (utils/grid-title-fit.ts).
      'data-scroll-below',
      'data-scroll-labels',
      // A list something of which has scrolled under the day's name over it (edge-fade.ts).
      'data-scrolled-under',
      // A week that slides by, whose own numbers are out of sight (week-row.ts).
      'data-slides',
      // An area something of which has scrolled under what stays at its start (edge-fade.ts).
      'data-scrolled-beside',
      'data-sheet-drag',
      'data-shown',
      'data-stacked',
      // A list of a profile shown alone in the sidebar (backlog item 912).
      'data-tile',
      // A month that shades its ranges' days.
      'data-tints',
      'data-title-cut',
      'data-title-fit',
      'data-title-motion',
      'data-title-unhyphenated',
      'data-todo-place',
      // A page of Month while it turns (page-turn.ts).
      'data-turns',
      'data-under',
      'data-unlaid',
      'data-untimed',
      'data-week',
      'dir',
      'disabled',
      // What a Summary's lines have no room for.
      'hidden',
      'in-overlay',
      'open',
      'role',
      'tabindex',
    ];
    const read = new Set<string>();
    for (const [, text] of SHEETS) {
      for (const { selectors } of declarations(text)) {
        for (const selector of selectors) {
          for (const [, name] of selector.matchAll(/\[([\w-]+)/g)) read.add(name);
        }
      }
    }
    expect([...read].sort()).toEqual([...STATES, ...NOT_STATES].sort());
    for (const state of STATES) {
      expect(draws(HOVER_STATES, `[${state}]`) || draws(PRESS_STATES, `[${state}]`), state).toBe(
        true,
      );
    }
  });

  /**
   * A touch screen keeps the last element tapped hovered until the next tap lands elsewhere, so a
   * hover painted for every pointer stays on what a finger pressed. Every hover paints only under a
   * pointer that can hover, but what turns a paint off (`transparent`, Home Assistant's ripple held
   * still under a control) and the reveals. `data-ring-hover` cannot stay behind a finger: the card
   * sets it for a mouse alone (`todos/ring.ts`), so only `:hover` is read here.
   */
  it('paints every hover only for a pointer that can hover', () => {
    const sticky = SHEETS.flatMap(([name, text]) =>
      declarations(text)
        .filter(
          (d) =>
            !d.at.some((at) => /\(\s*hover\s*:\s*hover\s*\)/.test(at)) &&
            !d.property.startsWith('--ha-ripple-') &&
            d.value !== 'transparent',
        )
        .flatMap((d) =>
          d.selectors
            .filter((selector) => /:hover(?![\w-])/.test(selector) && !reveals(selector))
            .map((selector) => `${name}: ${selector} { ${d.property} }`),
        ),
    );
    expect(sticky).toEqual([]);
  });

  it('rewrites a <style> once per change of answers, where sheets cannot be adopted', () => {
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    const text = '.row:hover { color: red } .row:active { color: blue }';
    style.textContent = text;
    root.appendChild(style);
    const writes = vi.spyOn(style, 'textContent', 'set');

    applyPointerFeedback(root, NO_HOVER);
    expect(style.textContent).toBe(withoutPointerStates(text, NO_HOVER));
    // An update that changes nothing neither reads the text back nor rewrites it.
    const reads = vi.spyOn(style, 'textContent', 'get');
    applyPointerFeedback(root, NO_HOVER);
    expect(reads).not.toHaveBeenCalled();
    reads.mockRestore();
    expect(writes).toHaveBeenCalledTimes(1);

    applyPointerFeedback(root, FULL_FEEDBACK);
    expect(style.textContent).toBe(text);
    applyPointerFeedback(root, FULL_FEEDBACK);
    expect(writes).toHaveBeenCalledTimes(2);
  });

  it('reads the options, anything but false keeping an answer', () => {
    expect(pointerFeedback({})).toBe(FULL_FEEDBACK);
    expect(pointerFeedback({ hover_highlight: true, press_animation: undefined })).toBe(
      FULL_FEEDBACK,
    );
    expect(pointerFeedback({ hover_highlight: false })).toEqual(NO_HOVER);
    expect(pointerFeedback({ press_animation: false })).toEqual(NO_PRESS);
  });
});

// ---------------------------------------------------------------------------------------------
// The card and its panels
// ---------------------------------------------------------------------------------------------

const ANNA = 'calendar.anna';
const CHORES = 'todo.ccp_test_anna';
const NOW = new Date(Date.UTC(2026, 5, 17, 10, 0));

interface CardUnderTest extends HTMLElement {
  setConfig(config: unknown): void;
  hass?: unknown;
  fitToWidth(widthPx: number): void;
  readonly updateComplete: Promise<boolean>;
}

/** Anna's day: an event in the afternoon, and four before it, so a month's day runs to "+N more". */
const EVENTS = [
  {
    summary: 'Dentist',
    start: { dateTime: '2026-06-17T14:00:00Z' },
    end: { dateTime: '2026-06-17T15:00:00Z' },
  },
  ...['Standup', 'Review', 'Lunch', 'Planning'].map((summary, hour) => ({
    summary,
    start: { dateTime: `2026-06-17T${hour + 11}:00:00Z` },
    end: { dateTime: `2026-06-17T${hour + 11}:30:00Z` },
  })),
];

function hass(extra: Record<string, unknown> = {}) {
  return {
    states: {
      [ANNA]: {
        entity_id: ANNA,
        state: 'off',
        attributes: { supported_features: 7, friendly_name: 'Anna' },
      },
    },
    locale: { language: 'en' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callService: () => {},
    callApi: vi.fn((_method: string, path: string) =>
      Promise.resolve(path.startsWith(`calendars/${ANNA}`) ? EVENTS : []),
    ),
    localize: (key: string) => key,
    ...extra,
  };
}

async function settle(card: CardUnderTest): Promise<void> {
  for (let round = 0; round < 4; round += 1) {
    await new Promise((resolve) => setImmediate(resolve));
    await card.updateComplete;
  }
}

async function mount(overrides: Partial<Types.Config>): Promise<CardUnderTest> {
  const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
  card.setConfig(
    buildConfig({
      entities: [ANNA],
      days_to_show: 3,
      tap_action: { action: 'navigate', navigation_path: '/lovelace/1' },
      toolbar: { show: true, search: true },
      ...overrides,
    }),
  );
  card.hass = hass();
  document.body.appendChild(card);
  await settle(card);
  card.fitToWidth(900);
  await settle(card);
  return card;
}

/** The text of every stylesheet a root draws with, adopted or in a `<style>` of its own. */
function drawnText(root: ShadowRoot): string {
  const adopted = root.adoptedStyleSheets.map((sheet) =>
    Array.from(sheet.cssRules, (rule) => rule.cssText).join('\n'),
  );
  const styles = Array.from(root.children)
    .filter((child) => child instanceof HTMLStyleElement)
    .map((style) => style.textContent ?? '');
  return [...adopted, ...styles].join('\n');
}

/**
 * Whether a root draws anything on a state: a hover outside the reveals and the presses, which keep
 * theirs, and outside a selector that never matches.
 */
function drawsStates(root: ShadowRoot): { hover: boolean; press: boolean } {
  const selectors = declarations(drawnText(root)).flatMap((d) => d.selectors);
  return {
    hover: selectors.some(
      (selector) =>
        draws(HOVER_STATES, selector) &&
        !reveals(selector) &&
        !draws(PRESS_STATES, selector) &&
        !selector.includes(NEVER_MATCHES),
    ),
    press: selectors.some((selector) => draws(PRESS_STATES, selector)),
  };
}

let surfaces: Array<HTMLElement & { readonly updateComplete?: Promise<boolean> }> = [];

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

async function open(card: CardUnderTest, selector: string): Promise<HTMLElement> {
  const control = card.shadowRoot!.querySelector<HTMLElement>(selector);
  expect(control, selector).not.toBeNull();
  const before = surfaces.length;
  control!.click();
  for (let round = 0; round < 6; round += 1) {
    await settle(card);
    await Promise.all(surfaces.map((surface) => surface.updateComplete));
  }
  expect(surfaces.length, `a panel from ${selector}`).toBe(before + 1);
  return surfaces[surfaces.length - 1];
}

const activeElement = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, 'activeElement')!;

beforeEach(() => {
  localStorage.clear();
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(NOW);
  // happy-dom's `ShadowRoot.activeElement` throws while focus is in another shadow tree, a
  // panel's, where a browser answers null (as in tap-highlight.test.ts).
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
  document.addEventListener('show-dialog', manager);
});

afterEach(() => {
  document.removeEventListener('show-dialog', manager);
  surfaces = [];
  document.body.replaceChildren();
  Object.defineProperty(ShadowRoot.prototype, 'activeElement', activeElement);
  vi.useRealTimers();
});

describe('the card', () => {
  // Chips draw each profile's avatar, which adopts the profiles' sheet (backlog item 821).
  const CHIPS = {
    entities: [ANNA, 'calendar.ben'],
    toolbar: { show: true, search: true, legend: 'chips' },
  } as Partial<Types.Config>;

  it('adopts its stylesheets as written while both answers are on', async () => {
    const card = await mount(CHIPS);
    expect(card.shadowRoot!.adoptedStyleSheets).toEqual([
      cardStyles.styleSheet,
      identityStyles.styleSheet,
    ]);
    expect(drawsStates(card.shadowRoot!)).toEqual({ hover: true, press: true });
  });

  it.each([
    ['hover_highlight', { hover_highlight: false }, { hover: false, press: true }],
    ['press_animation', { press_animation: false }, { hover: true, press: false }],
    ['both', { hover_highlight: false, press_animation: false }, { hover: false, press: false }],
  ] as const)('draws no state %s turns off, and again once it is on', async (_name, off, drawn) => {
    const card = await mount({ ...CHIPS, ...off });
    const root = card.shadowRoot!;
    expect(root.adoptedStyleSheets).toHaveLength(2);
    expect(root.adoptedStyleSheets[0]).not.toBe(cardStyles.styleSheet);
    expect(root.adoptedStyleSheets[1]).not.toBe(identityStyles.styleSheet);
    expect(drawsStates(root)).toEqual(drawn);

    card.setConfig(buildConfig({ entities: [ANNA], days_to_show: 3 }));
    await settle(card);
    expect(root.adoptedStyleSheets).toEqual([cardStyles.styleSheet]);
  });

  it("turns Home Assistant's ripple off with the answer it draws", async () => {
    const ripple = async (overrides: Partial<Types.Config>) => {
      const card = await mount(overrides);
      const style = card.shadowRoot!.querySelector<HTMLElement>('ha-card')!.style;
      return [
        style.getPropertyValue('--ha-ripple-hover-opacity'),
        style.getPropertyValue('--ha-ripple-pressed-opacity'),
      ];
    };
    expect(await ripple({})).toEqual(['0.04', '0.12']);
    expect(await ripple({ hover_highlight: false })).toEqual(['0', '0.12']);
    expect(await ripple({ press_animation: false })).toEqual(['0.04', '0']);
  });

  const PANELS = [
    ["an event's details", {}, '.event-interactive'],
    ['the Day Panel', { view: 'month', tap_action: { action: 'none' } }, '.month-more'],
    ['the search panel', {}, '.search-button'],
  ] as const;

  it.each(PANELS)('hands its answers off to %s', async (_name, overrides, opener) => {
    const card = await mount({ ...overrides, hover_highlight: false, press_animation: false });
    const panel = await open(card, opener);
    expect(drawsStates(panel.shadowRoot!)).toEqual({ hover: false, press: false });
  });

  it.each(PANELS)(
    'leaves %s as written while both answers are on',
    async (_n, overrides, opener) => {
      const card = await mount(overrides);
      const panel = await open(card, opener);
      const type = customElements.get(panel.localName) as unknown as { elementStyles: CSSResult[] };
      expect(panel.shadowRoot!.adoptedStyleSheets.slice(0, type.elementStyles.length)).toEqual(
        type.elementStyles.map((style) => style.styleSheet),
      );
      expect(drawsStates(panel.shadowRoot!)).toEqual({ hover: true, press: true });
    },
  );

  it("draws the profiles' sheet after the Day Panel's own, so the card's rows there keep their avatars", async () => {
    // The panel draws the card's rows with the card's sheet among its own; ahead of it, the
    // summary's hanging indent for an avatar lost to the card's padding and clipped the avatar.
    const card = await mount({
      view: 'month',
      tap_action: { action: 'none' },
      entities: undefined,
      config_version: 7,
      profiles: [{ id: 'anna', name: 'Anna', color: '#e91e63', calendars: [ANNA] }],
    } as Partial<Types.Config>);
    const panel = await open(card, '.month-more');
    const sheets = panel.shadowRoot!.adoptedStyleSheets;
    const type = customElements.get(panel.localName) as unknown as { elementStyles: CSSResult[] };
    expect(sheets.indexOf(identityStyles.styleSheet!)).toBe(type.elementStyles.length);
    expect(sheets.indexOf(identityStyles.styleSheet!)).toBeGreaterThan(
      sheets.indexOf(cardStyles.styleSheet!),
    );
  });

  it("draws the to-dos' stylesheets with its answers, and lets them go with its lists", async () => {
    const lists = fakeTodoHass({ lists: { [CHORES]: '1' } });
    const card = document.createElement('calendar-card-pro-dev') as unknown as CardUnderTest;
    const config = {
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      days_to_show: 3,
      todo_lists: [CHORES],
      hover_highlight: false,
    };
    card.setConfig(config);
    const calendars = hass();
    card.hass = {
      ...lists.hass,
      ...calendars,
      states: { ...lists.hass.states, ...calendars.states },
    };
    document.body.appendChild(card);
    await settle(card);
    await Promise.allSettled(
      vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value),
    );
    await settle(card);
    lists.push(CHORES, [{ uid: '1', summary: 'Water the plants', status: 'needs_action' }]);
    await settle(card);

    const root = card.shadowRoot!;
    expect(root.adoptedStyleSheets.length).toBe(3);
    expect(root.adoptedStyleSheets).not.toContain(todoSeamStyles.styleSheet);
    expect(drawsStates(root)).toEqual({ hover: false, press: true });

    // Without lists, the card holds its own sheet alone again, its copy, and no to-do sheet stays.
    card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], hover_highlight: false });
    await settle(card);
    expect(root.adoptedStyleSheets).toHaveLength(1);
    expect(drawsStates(root)).toEqual({ hover: false, press: true });
    expect(drawnText(root)).not.toContain('.todo-row');
  });
});
