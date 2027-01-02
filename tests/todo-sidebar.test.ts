/**
 * The sidebar in a card, with the real `todos.js` behind the card's own loader (spec §6, §8.7,
 * §9.1, §9.6): what it draws in each mode, how many rows each block takes of the room it measured,
 * how it keeps every row in place while a viewer works in it and shares the room out once after,
 * its routes into the To-dos view, a filter hiding lists, and what it lets go of when it closes.
 * Only Home Assistant and the layout's sizes are fakes. Friday, November 20, 2026, 10:00 UTC.
 */

import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { declarations } from './helpers/css-declarations';
import { cssPixels } from './helpers/css-length';
import { CHOICES_KEY, storedChoices } from './helpers/device-choice';
import { fakeTodoHass, listState, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import type { PopoverParams } from '../src/interaction/popover-model';
import { DAY_PANEL_TAG, type DayPanelParams } from '../src/rendering/day-panel';
import { measureEdges } from '../src/rendering/edge-fade';
import { EVENT_POPOVER_TAG, type EventPopover } from '../src/rendering/event-popover';
import { GAP, placeAt } from '../src/rendering/popover-shell';
import { SETTLED_CLEAR_MS, TODO_GRACE_MS, modality } from '../src/todos/checkoff';
import { stepsFontSize } from '../src/todos/density';
import { SEND_TIMEOUT } from '../src/todos/ops';
import { HOLD_IDLE_MS } from '../src/todos/sidebar';
import { todoStyles } from '../src/todos/styles';
import * as Loader from '../src/utils/todos-loader';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

const ANNA = 'calendar.anna';
const CHORES = 'todo.chores';
const SHOPPING = 'todo.shopping';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
  requestUpdate(): void;
};

/** Chores keeps dates, times and notes; Shopping keeps none. */
const LISTS = {
  [CHORES]: { state: '6', attributes: { supported_features: 127, friendly_name: 'Chores' } },
  [SHOPPING]: { state: '5', attributes: { supported_features: 15, friendly_name: 'Shopping' } },
};

const CHORE_ITEMS = [
  pushed('d1', 'Dust the shelves'),
  pushed('p1', 'Paint the fence', { due: '2026-11-24' }),
  pushed('v1', 'Vacuum', { due: '2026-11-21' }),
  pushed('t1', 'Take out the recycling', { due: '2026-11-20T18:00:00Z' }),
  pushed('b1', 'Bins out', { due: '2026-11-20' }),
  pushed('w1', 'Water the plants', { due: '2026-11-19' }),
  pushed('c1', 'Clean the windows', { status: 'completed' }),
];
const SHOPPING_ITEMS = ['Milk', 'Eggs', 'Bread', 'Apples', 'Oranges'].map((name) =>
  pushed(name.toLowerCase(), name),
);

/** Home Assistant with two lists and one calendar. */
function home(options: Parameters<typeof fakeTodoHass>[0] = {}) {
  const fake = fakeTodoHass({ lists: LISTS, ...options });
  const hass = {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: {
        entity_id: ANNA,
        state: 'off',
        attributes: { friendly_name: 'Anna' },
        last_changed: '2026-11-20T08:00:00Z',
      },
    },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: options.version ?? '2026.11.0' },
    entities: {},
    callApi: () => Promise.resolve([]),
    callService: () => {},
  } as unknown as Types.Hass;
  return { fake, hass };
}

type Home = ReturnType<typeof home>;

const CARD = { todo_lists: [CHORES, SHOPPING], view: 'month', toolbar: { show: true } };

let recorder: Recorder;
let requests: Array<{ dialogTag: string; dialogParams: unknown }>;
const frames = {
  request: window.requestAnimationFrame,
  cancel: window.cancelAnimationFrame,
};

beforeEach(() => {
  requests = [];
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  // A frame on the fake clock: happy-dom's runs on the real one, whenever Node gets to it.
  window.requestAnimationFrame = (callback) =>
    setTimeout(() => callback(Date.now()), 16) as unknown as number;
  window.cancelAnimationFrame = (id) => clearTimeout(id);
  recorder.install();
});

afterEach(() => {
  document.body.replaceChildren();
  modality.keyboard = false;
  vi.useRealTimers();
  recorder.uninstall();
  window.requestAnimationFrame = frames.request;
  window.cancelAnimationFrame = frames.cancel;
});

/** Waits for every load of `todos.js` so far, and what the card does once it lands. */
async function loaded(card: Card): Promise<void> {
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
}

/** Mounts a card at a width, measured, `todos.js` in, both lists delivered. */
async function mount(
  config: Record<string, unknown>,
  at: Home,
  width = 1200,
  items: { chores?: unknown[]; shopping?: unknown[] } = {},
): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...config });
  card.hass = at.hass;
  card.addEventListener('show-dialog', (ev) =>
    requests.push((ev as Event & { detail: (typeof requests)[number] }).detail),
  );
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, width);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  await loaded(card);
  at.fake.push(CHORES, items.chores ?? CHORE_ITEMS);
  at.fake.push(SHOPPING, items.shopping ?? SHOPPING_ITEMS);
  await settle([card]);
  return card;
}

/** What the sidebar's probes and scroller measure, as a browser would lay them out. */
interface Sizes {
  height?: number;
  header?: number;
  row?: number;
  row2?: number;
  status?: number;
  more?: number;
  room?: number;
  due?: number;
  dueLong?: number;
  width?: number;
}

/** Hands the sidebar's observer its sizes, and lets it commit them in its frame. */
async function measure(card: Card, sizes: Sizes = {}): Promise<void> {
  const {
    height = 400,
    header = 45,
    row = 44,
    row2 = 60,
    status = 44,
    more = 28,
    room = 200,
    due = 50,
    dueLong = due,
    width = 320,
  } = sizes;
  const tell = (selector: string, inline: number, block: number) => {
    for (const element of $$(card, selector)) deliverWidth(element, inline, block);
  };
  tell('.todo-sb', width, height + 100);
  tell('.todo-sb-scroll', width - 16, height);
  tell('[data-measure="head"]', width - 16, header);
  tell('[data-measure="row"]', width - 16, row);
  tell('[data-measure="row2"]', width - 16, row2);
  tell('[data-measure="status"]', width - 16, status);
  tell('[data-measure="more"]', width - 16, more);
  tell('[data-measure="room"]', room, 20);
  tell('.todo-sb-due', due, 18);
  tell('.todo-sb-due-long', dueLong, 18);
  await vi.advanceTimersByTimeAsync(20);
  await settle([card]);
}

const $ = <T extends HTMLElement = HTMLElement>(card: Card, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);
const $$ = (card: Card, selector: string) => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];

/** Presses something and lets the card draw. */
async function press(card: Card, selector: string): Promise<void> {
  const target = $(card, selector);
  expect(target, selector).not.toBeNull();
  target!.click();
  await settle([card]);
}

/** A row's key, as the rows write it. */
const key = (listId: string, uid: string) => `uid\n${listId}\n${uid}`;

/**
 * The filter's row that shows and hides a calendar or a list: each sits under a profile of its own
 * here, keyed by its object id. A profile holding one list alone is drawn as that list, by the
 * list's id.
 */
const filterRow = (id: string) =>
  id.startsWith('todo.')
    ? `.legend-menu-row[data-calendar="${id}"]`
    : `.legend-menu-row[data-calendar="profile:${id.slice(id.indexOf('.') + 1)}"]`;

/** What a block draws, by uid, a placeholder as `(gone uid)`. */
function drawn(card: Card, block: string): string[] {
  return $$(card, `[data-block-key="${block}"] .todo-rows > *`).map((row) =>
    row.dataset.key ? row.dataset.key.split('\n')[2] : `(gone ${row.dataset.slot!.split('\n')[2]})`,
  );
}

/** The blocks the sidebar draws, by key. */
const blocks = (card: Card) =>
  $$(card, '.todo-sb-block[data-block-key]').map((b) => b.dataset.blockKey);

/** The text of the element, its whitespace collapsed. */
const text = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();

/** Every card's entry in what the device stores for to-dos. */
function choices(): Record<string, unknown>[] {
  return storedChoices();
}

/**
 * The to-do stylesheet's rules, one per selector, with what each declares; rules inside an
 * at-rule are read as though they stood alone, which is all these tests ask of them.
 */
const ruleCache = new Map<string, Array<{ selector: string; body: string }>>();

function styleRules(
  media: 'screen' | 'forced' = 'screen',
): Array<{ selector: string; body: string }> {
  const cached = ruleCache.get(media);
  if (cached) return cached;
  const rules = parseRules(media);
  ruleCache.set(media, rules);
  return rules;
}

/** {@link styleRules}, uncached. */
function parseRules(media: 'screen' | 'forced'): Array<{ selector: string; body: string }> {
  const sheet = todoStyles(css).cssText.replace(/\/\*[\s\S]*?\*\//g, '');
  // The forced-colors block, read apart: by default left out, so a rule for forced colors never
  // reads as winning in the default rendering; with 'forced', alone.
  const start = sheet.indexOf('@media (forced-colors: active)');
  let end = sheet.indexOf('{', start) + 1;
  for (let depth = 1; depth > 0; end += 1)
    depth += sheet[end] === '{' ? 1 : sheet[end] === '}' ? -1 : 0;
  const source =
    media === 'forced'
      ? sheet.slice(sheet.indexOf('{', start) + 1, end - 1)
      : sheet.slice(0, start) + sheet.slice(end);
  return [...source.matchAll(/([^{}]+)\{([^{}]*)\}/g)].flatMap(([, selectors, body]) =>
    // At the commas between selectors, none of those inside one's brackets.
    selectors.split(/,(?![^()]*\))/).map((selector) => ({ selector: selector.trim(), body })),
  );
}

/**
 * The value the stylesheet's winning rule gives an element for a property: the most specific rule
 * that reaches it, the later of two as specific. Enough for these rules, which hold no ids.
 */
function winning(element: Element, property: string): string | undefined {
  const specificity = (selector: string) => {
    const bare = selector.replace(/:(?:not|is|where)\(([^)]*)\)/g, ' $1 ');
    const classes = (bare.match(/[.[]|:(?!:)[\w-]+/g) ?? []).length;
    const types = (bare.match(/(?:^|[\s>+~])[a-z][\w-]*/g) ?? []).length;
    return classes * 100 + types;
  };
  let best: { rank: number; value: string } | undefined;
  for (const rule of styleRules()) {
    if (!element.matches(rule.selector)) continue;
    const value = new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`).exec(rule.body)?.[1].trim();
    const rank = specificity(rule.selector);
    if (value !== undefined && (!best || rank >= best.rank)) best = { rank, value };
  }
  return best?.value;
}

/**
 * The font size an element draws at, as a browser computes it from the to-do stylesheet and the
 * inline styles, which happy-dom does not: a custom property is taken from the nearest element
 * declaring it, inline before the stylesheet, its own var()s substituted there; and a font size
 * that substitutes to a function of a keyword, such as `max(11px, calc(small - 1px))`, is invalid
 * at computed-value time, so the element inherits its parent's size, as one declaring none does.
 * Returns the value as written, `small` or `max(11px, calc(13px - 1px))`.
 */
function drawnFontSize(element: Element): string {
  const up = (at: Element): Element | null =>
    at.parentElement ?? ((at.getRootNode() as ShadowRoot).host as Element | undefined) ?? null;
  const declared = (at: Element, property: string): string | undefined =>
    (at as HTMLElement).style?.getPropertyValue(property).trim() ||
    winning(at, property) ||
    undefined;
  const substitute = (value: string, at: Element): string | undefined => {
    const start = value.indexOf('var(');
    if (start === -1) return value;
    let depth = 0;
    let end = start + 3;
    let comma = -1;
    for (; end < value.length; end++) {
      if (value[end] === '(') depth++;
      else if (value[end] === ')' && --depth === 0) break;
      else if (value[end] === ',' && depth === 1 && comma === -1) comma = end;
    }
    const name = value.slice(start + 4, comma === -1 ? end : comma).trim();
    let found: string | undefined;
    for (let holder: Element | null = at; holder && found === undefined; holder = up(holder)) {
      const own = declared(holder, name);
      if (own !== undefined) found = substitute(own, holder);
    }
    const used = found ?? (comma === -1 ? undefined : substitute(value.slice(comma + 1, end), at));
    if (used === undefined) return undefined;
    return substitute(value.slice(0, start) + used.trim() + value.slice(end + 1), at);
  };
  const own = declared(element, 'font-size');
  const parent = up(element);
  const inherit = () => (parent ? drawnFontSize(parent) : 'medium');
  if (own === undefined || own === 'inherit') return inherit();
  const value = substitute(own, element)?.replace(/\s+/g, ' ').trim();
  if (value === undefined) return inherit();
  const words = value.includes('(')
    ? value.replace(/[a-z-]+\(/gi, ' ').replace(/[+-]?(?:\d*\.)?\d+[a-z%]*/gi, ' ')
    : '';
  return /[a-z]/i.test(words) ? inherit() : value;
}

/**
 * The to-do stylesheet's rules with the at-rule each sits in ('' for none), one per selector: what
 * the J header's states are checked by, since a hover rule must sit inside (hover: hover).
 */
function rulesIn(): Array<{ media: string; selector: string; body: string }> {
  const source = todoStyles(css).cssText.replace(/\/\*[\s\S]*?\*\//g, '');
  const out: Array<{ media: string; selector: string; body: string }> = [];
  const stack: string[] = [];
  let at = 0;
  while (at < source.length) {
    const open = source.indexOf('{', at);
    const close = source.indexOf('}', at);
    if (close === -1) break;
    if (open !== -1 && open < close) {
      const prelude = source.slice(at, open).trim();
      if (prelude.startsWith('@')) {
        stack.push(prelude);
        at = open + 1;
        continue;
      }
      const end = source.indexOf('}', open);
      for (const selector of prelude.split(',')) {
        out.push({
          media: stack.join(' '),
          selector: selector.trim(),
          body: source.slice(open + 1, end),
        });
      }
      at = end + 1;
    } else {
      stack.pop();
      at = close + 1;
    }
  }
  return out;
}

describe('the sidebar', () => {
  it.each([false, true])('names failed lists in Today with healthy rows: %s', async (hasRows) => {
    const at = home({ refuse: { [SHOPPING]: 'home_assistant_error' } });
    const card = await mount(
      { ...CARD, todos: { sidebar: 'open', sidebar_mode: 'today' } },
      at,
      1200,
      { chores: hasRows ? CHORE_ITEMS : [] },
    );
    const today = $(card, '[data-block-key="today"]')!;
    expect(text(today.querySelector('.todo-load-error-text'))).toBe("Couldn't load: Shopping");
    expect(today.textContent).not.toContain('Nothing due today');
    expect(today.textContent?.includes('Bins out')).toBe(hasRows);
  });

  it.each(['today', 'lists'])(
    'asks for a failed list again with Retry in %s, the line and focus kept while it waits (942)',
    async (mode) => {
      const at = home({ refuse: { [SHOPPING]: 'home_assistant_error' } });
      const card = await mount({ ...CARD, todos: { sidebar: 'open', sidebar_mode: mode } }, at);
      const line = () => $(card, '.todo-sidebar .todo-load-error');
      const retry = () => line()?.querySelector<HTMLButtonElement>('button');
      const words = () =>
        [...line()!.querySelector('[role="status"]')!.childNodes].find((each) =>
          each.textContent?.includes('Shopping'),
        );
      expect(text(line())).toBe("Couldn't load: Shopping Retry");
      expect(retry()!.getAttribute('aria-label')).toBe('Retry, Shopping');
      // One line, whatever else the sidebar holds, and the calendar's own button.
      expect(card.shadowRoot!.querySelectorAll('.todo-sidebar .todo-load-error')).toHaveLength(1);
      expect(retry()!.matches('.toolbar-button.fetch-error-retry')).toBe(true);

      retry()!.focus();
      const said = words();
      const asked = at.fake.subscriptions.length;
      retry()!.click();
      retry()!.click();
      await settle([card]);
      // Refused again, and said again.
      expect(text(line())).toBe("Couldn't load: Shopping Retry");
      expect(card.shadowRoot!.activeElement).toBe(retry());
      expect(words()).toBeDefined();
      expect(words()).not.toBe(said);

      delete at.fake.refuse[SHOPPING];
      retry()!.click();
      await settle([card]);
      expect(at.fake.subscriptions.length).toBe(asked + 1);
      expect(retry()!.getAttribute('aria-disabled')).toBe('true');
      expect(card.shadowRoot!.activeElement).toBe(retry());
      at.fake.push(SHOPPING, [pushed('m1', 'Oat milk', { due: '2026-06-17' })]);
      await settle([card]);
      expect(line()).toBeNull();
      expect($(card, '.todo-sidebar')!.textContent).toContain('Oat milk');
    },
  );

  it.each([true, false])(
    'draws what loaded though the keyboard is on that list’s Retry in Lists, pressed %s (942)',
    async (pressed) => {
      const refuse = { [CHORES]: 'home_assistant_error', [SHOPPING]: 'home_assistant_error' };
      const at = home({ refuse });
      const card = await mount({ ...CARD, todos: { sidebar: 'open', sidebar_mode: 'lists' } }, at);
      await measure(card, { height: 600 });
      const lines = () => $$(card, '.todo-sidebar .todo-load-error').map(text);
      expect(lines()).toEqual(["Couldn't load: Chores Retry", "Couldn't load: Shopping Retry"]);
      delete at.fake.refuse[CHORES];
      modality.keyboard = true;
      const retry = $(card, '.todo-sidebar .fetch-error-retry')!;
      retry.focus();
      if (pressed) retry.click();
      // Loads by itself otherwise, as its entity moves.
      else
        card.hass = {
          ...card.hass!,
          states: at.fake.withState(CHORES, listState(CHORES, '7')).states,
        };
      await settle([card]);
      at.fake.push(CHORES, CHORE_ITEMS);
      await settle([card]);
      expect(lines()).toEqual(["Couldn't load: Shopping Retry"]);
      expect($(card, '.todo-sidebar')!.textContent).toContain('Water the plants');
      expect(retry.isConnected).toBe(false);
      expect(card.shadowRoot!.activeElement?.closest('.todo-load-error') ?? null).toBeNull();
    },
  );

  it('hands a Retry’s focus to no other list’s once its own list loads (942)', async () => {
    const at = home({
      refuse: { [CHORES]: 'home_assistant_error', [SHOPPING]: 'home_assistant_error' },
    });
    const card = await mount({ ...CARD, todos: { sidebar: 'open', sidebar_mode: 'today' } }, at);
    const lines = () => $$(card, '.todo-sidebar .todo-load-error').map(text);
    expect(lines()).toEqual(["Couldn't load: Chores Retry", "Couldn't load: Shopping Retry"]);
    delete at.fake.refuse[CHORES];
    const retry = $(card, '.todo-sidebar .fetch-error-retry')!;
    retry.focus();
    retry.click();
    at.fake.push(CHORES, CHORE_ITEMS);
    await settle([card]);
    expect(lines()).toEqual(["Couldn't load: Shopping Retry"]);
    const active = card.shadowRoot!.activeElement;
    expect(active).not.toBeNull();
    expect(active!.closest('.todo-load-error')).toBeNull();
  });

  it('fades where it has more to scroll to, at either end, and says so as the sidebar', async () => {
    const card = await mount({ ...CARD, todos: { sidebar: 'open' } }, home());
    const scroll = $(card, '.todo-sb-scroll')!;
    Object.defineProperties(scroll, {
      clientWidth: { get: () => 250 },
      clientHeight: { get: () => 200 },
      scrollHeight: { get: () => 300 },
    });
    const mask = () => scroll.style.getPropertyValue('mask-image');
    measureEdges(scroll);
    expect(mask()).toBe(
      'linear-gradient(to bottom, #000 calc(100% - 32px), #0000 100%, #000 100%)',
    );
    expect($(card, '.todo-sidebar')!.getAttribute('aria-description')).toBe('More below');
    scroll.scrollTop = 99.5;
    scroll.dispatchEvent(new Event('scroll'));
    expect(mask()).toBe('linear-gradient(to bottom, #000 0px, #0000 0px, #000 32px)');
  });

  it('draws a block per list in Lists mode, each list’s open to-dos in due order', async () => {
    const card = await mount(CARD, home());
    await measure(card, { height: 600 });
    expect($(card, '.todo-sidebar .todo-sb')).not.toBeNull();
    expect(blocks(card)).toEqual([`list:${CHORES}`, `list:${SHOPPING}`]);
    // Overdue first, then today date-only before timed, then by due, then undated.
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1', 'v1', 'p1', 'd1']);
    const words = $$(card, `[data-block-key="list:${CHORES}"] .todo-meta`).map(text);
    // An overdue one says its day beside the word, as the peek does.
    expect(words).toEqual(['Overdue, Thu 19', 'Today', '18:00', 'Tomorrow', 'Tue']);
    const route = $(card, `[data-block-key="list:${CHORES}"] h3 .todo-route`)!;
    expect(route.getAttribute('aria-label')).toBe('Chores, 6 to-dos, 1 overdue');
    expect(text(route.querySelector('.todo-list-name'))).toBe('Chores');
    // The counts are chips after the route, not in it: the route's label already says them. A dot
    // between them, so "⊙ 1 6" never reads as 16 (backlog item 627).
    const chips = $(card, `[data-block-key="list:${CHORES}"] h3 > .todo-counts`)!;
    expect([...chips.children].map(text)).toEqual(['⊙ 1', '·', '6']);
    expect(chips.querySelector('.todo-count-sep')?.getAttribute('aria-hidden')).toBe('true');
    expect(chips.getAttribute('aria-hidden')).toBe('true');
    expect(route.querySelector('.todo-counts, .todo-badge, .todo-count')).toBeNull();
    expect(
      $(card, `[data-block-key="list:${CHORES}"] .todo-add-to`)?.getAttribute('aria-label'),
    ).toBe('Add to Chores');
    expect(text($(card, '.todo-sb-mode'))).toBe('Today 3 Lists');
    expect($(card, '.todo-sb-mode')?.getAttribute('aria-label')).toBe('Show');
    // No foot: a list's heading, "+N more" and the switcher's To-dos reach the view (backlog
    // item 559).
    expect($(card, '.todo-sb-foot, .todo-sb-open')).toBeNull();
  });

  it('puts Today first in its mode control, as the To-dos view does, and Lists second', async () => {
    localStorage.clear();
    const card = await mount(CARD, home());
    await measure(card);
    const segments = () => $$(card, '.todo-sb-mode > .todo-sb-segment');
    // Read, and reached by Tab, in this order: no segment takes a tabindex of its own.
    expect(segments().map(text)).toEqual(['Today 3', 'Lists']);
    expect(segments().map((segment) => segment.getAttribute('tabindex'))).toEqual([null, null]);
    // The author's default is still Lists, pressed in second place.
    expect(segments().map((segment) => segment.getAttribute('aria-pressed'))).toEqual([
      'false',
      'true',
    ]);
    await press(card, '.todo-sb-mode > .todo-sb-segment:first-child');
    expect(blocks(card)).toEqual(['overdue', 'today', 'coming']);
    expect(choices()[0]).toMatchObject({ sidebarMode: 'today' });
    // The device's choice comes back on a card made after it.
    card.remove();
    const again = await mount(CARD, home());
    await measure(again);
    expect(text($(again, '.todo-sb-segment[aria-pressed="true"]'))).toBe('Today 3');
    expect(blocks(again)).toEqual(['overdue', 'today', 'coming']);
  });

  it('draws a one-line row at its density’s least height, the probe it is counted by too, and a two-line row a step taller', async () => {
    const card = await mount(CARD, home());
    await measure(card);
    expect($(card, '.todo-sb.one-line')).not.toBeNull();
    const drawnRow = $(card, `[data-key="${CSS.escape(key(CHORES, 'w1'))}"]`)!;
    const one = $(card, '[data-measure="row"]')!;
    const two = $(card, '[data-measure="row2"]')!;
    const surface = $(card, '.todo-sb')!;
    // Default's least heights (backlog item 605): a one-line row 32px, or the author's row height
    // and never under 24px, and a two-line row 6px more.
    expect(winning(surface, '--todo-sb-one')).toBe('max(24px, var(--todo-sb-row-height, 32px))');
    expect(winning(surface, '--todo-sb-two-step')).toBe('6px');
    // The probe's one-line row, and every drawn one, take the one-line height; the two-line probe
    // the step more. The probe sets the height every drawn row is held at (--todo-sb-row).
    for (const row of [drawnRow, one]) {
      expect(winning(row, '--todo-sb-least'), row.className).toBe('var(--todo-sb-one)');
      // The check cell is one line of its title, whatever the row's height (backlog item 512).
      expect(winning(row.querySelector('.todo-check')!, 'block-size')).toBeUndefined();
      // No block padding: a read-only row's check cell sits inside it, and a status line fits.
      expect(winning(row.querySelector('.todo-body')!, 'padding-block')).toBe('0');
    }
    expect(winning(one, 'min-block-size')).toBe('var(--todo-sb-least)');
    expect(winning(one.querySelector('.todo-body')!, 'min-block-size')).toBe(
      'var(--todo-sb-least)',
    );
    expect(winning(two, '--todo-sb-least')).toBe(
      'calc(var(--todo-sb-one) + var(--todo-sb-two-step))',
    );
    // A drawn row and its details button are held at the probe's height, and grow by the room
    // the fill left (fill.ts › fit).
    const held = 'calc(var(--todo-sb-row, var(--todo-sb-least)) + var(--todo-sb-give-row, 0px))';
    expect(winning(drawnRow, 'min-block-size')).toBe(held);
    expect(winning(drawnRow.querySelector('.todo-body')!, 'min-block-size')).toBe(held);
    // Two lines a row, as Today mode always draws them.
    await press(card, '.todo-sb-segment[data-mode="today"]');
    await measure(card);
    const todayRow = $(card, '[data-block-key="today"] .todo-rows > .todo-row')!;
    expect(winning(todayRow, '--todo-sb-least')).toBe(
      'calc(var(--todo-sb-one) + var(--todo-sb-two-step))',
    );
    expect(winning(todayRow.querySelector('.todo-check')!, 'block-size')).toBeUndefined();
    expect(winning(todayRow.querySelector('.todo-body')!, 'min-block-size')).toBe(held);
    expect(winning(todayRow.querySelector('.todo-body')!, 'padding-block')).toBe('2px');
  });

  it('draws nothing visible until it is measured, then each list at its share', async () => {
    const card = await mount(CARD, home());
    expect($(card, '.todo-sb.unmeasured')).not.toBeNull();
    // At its minimum until measured, one row by default.
    expect(drawn(card, `list:${CHORES}`)).toHaveLength(1);
    // 400 px less two 45 px headers leaves 7 rows of 44 px, for 11; both lists are cut, and
    // their two 28 px "+N more" lines leave 5: Chores 3, Shopping 2.
    await measure(card, { height: 400 });
    expect($(card, '.todo-sb.unmeasured')).toBeNull();
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1']);
    expect(drawn(card, `list:${SHOPPING}`)).toEqual(['milk', 'eggs']);
    const route = $(card, `[data-block-key="list:${CHORES}"] h3 .todo-route`)!;
    expect(route.getAttribute('aria-label')).toBe('Chores, 6 to-dos, 1 overdue, 3 shown');
    // Room for everything: every row, and no line.
    await measure(card, { height: 600 });
    expect(drawn(card, `list:${SHOPPING}`)).toHaveLength(5);
    expect($(card, '.todo-sb-block[data-block-key] .todo-sb-more')).toBeNull();
  });

  it('shows a lone hidden row in place of "+1 more", from a list that stays cut short (625)', async () => {
    const card = await mount(CARD, home());
    // 542 px less two 45 px headers: the fill draws Chores 5 of 6 and Shopping 4 of 5, each with
    // "+1 more", leaving no room. Shopping gives Chores a row, whose 44 px take Chores' line and
    // 16 px of it: Chores whole, Shopping "+2 more", the same rows with one line fewer.
    await measure(card, { height: 542 });
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1', 'v1', 'p1', 'd1']);
    expect(drawn(card, `list:${SHOPPING}`)).toEqual(['milk', 'eggs', 'bread']);
    expect($(card, `[data-block-key="list:${CHORES}"] > .todo-sb-more`)).toBeNull();
    expect(text($(card, `[data-block-key="list:${SHOPPING}"] > .todo-sb-more`))).toBe('+2 more');
    // Where the row is no taller than the line, under a finger, it takes the line's place.
    await measure(card, { height: 542, more: 44 });
    expect($$(card, '.todo-sb-block[data-block-key] .todo-sb-more')).toHaveLength(1);
    expect($$(card, '.todo-sb-more').map(text)).not.toContain('+1 more');
  });

  it('counts Today’s two-line rows and its status row as it decides a lone row (625)', async () => {
    // Four overdue to-dos, nothing today ("Nothing due today", a 44 px status row) and five coming
    // up. 609 px less three 45 px headers and the status row leaves 430 px: seven 60 px rows, so
    // Overdue 3 and Coming Up 3, both cut, and their two 28 px lines leave six, at 3 and 3, with
    // 14 px over. Overdue's last row needs 32 px more than its line, so Coming Up gives one.
    const chores = [
      ...[15, 16, 17, 18].map((day) =>
        pushed(`o${day}`, `Overdue ${day}`, { due: `2026-11-${day}` }),
      ),
      ...[21, 22, 23, 24, 25].map((day) =>
        pushed(`c${day}`, `Errand ${day}`, { due: `2026-11-${day}` }),
      ),
    ];
    const card = await mount(CARD, home(), 1200, { chores, shopping: [] });
    await press(card, '.todo-sb-segment[data-mode="today"]');
    await measure(card, { height: 609 });
    expect($(card, '[data-block-key="today"] .todo-sb-status')).not.toBeNull();
    const line = (key: string) => $(card, `[data-block-key="${key}"] > .todo-sb-more`);
    expect(drawn(card, 'overdue')).toEqual(['o15', 'o16', 'o17', 'o18']);
    expect(line('overdue')).toBeNull();
    expect(drawn(card, 'coming')).toEqual(['c21', 'c22']);
    expect(text(line('coming'))).toBe('+3 more');
  });

  it('says under a list cut short how many more it holds, and opens its peek from there', async () => {
    const card = await mount(CARD, home());
    await measure(card, { height: 400 });
    const line = (block: string) => $(card, `[data-block-key="${block}"] > .todo-sb-more`);
    expect(text(line(`list:${CHORES}`))).toBe('+3 more');
    expect(text(line(`list:${SHOPPING}`))).toBe('+3 more');
    expect(line(`list:${CHORES}`)?.getAttribute('aria-label')).toBe('Chores: +3 more');
    // After the rows, so it reads as theirs.
    expect(line(`list:${CHORES}`)?.previousElementSibling?.classList.contains('todo-rows')).toBe(
      true,
    );
    // It opens the list's peek, as a day's opens its Day Panel (backlog item 559).
    expect(line(`list:${SHOPPING}`)?.getAttribute('aria-haspopup')).toBe('dialog');
    await press(card, `[data-block-key="list:${SHOPPING}"] > .todo-sb-more`);
    expect(requests.map((each) => each.dialogTag)).toEqual([DAY_PANEL_TAG]);
    expect(choices()).toEqual([]);
  });

  it('uses the Hebrew signed number in the hidden count and its accessible name', async () => {
    const at = home();
    at.hass.language = 'he';
    at.hass.locale = { language: 'he', time_format: '24' };
    const card = await mount({ ...CARD, language: 'he' }, at);
    await measure(card, { height: 400 });
    const line = $(card, `[data-block-key="list:${SHOPPING}"] > .todo-sb-more`);
    const count = new Intl.NumberFormat('he', { signDisplay: 'always' }).format(3);
    expect(text(line)).toBe(`עוד ${count}`);
    expect(line?.getAttribute('aria-label')).toBe(`Shopping: עוד ${count}`);
  });

  it('shares Today mode’s room out to Overdue and Coming Up once Today is whole (559, 595)', async () => {
    // Five overdue to-dos, two today, two coming up: 600 px less three 45 px headers leaves seven
    // two-line rows of 60 px. Today keeps its two, Coming Up its two, Overdue takes the three left,
    // and with its "+N more" line taken out of the room it still has three: "+2 more".
    const overdue = [15, 16, 17, 18, 19].map((day) =>
      pushed(`o${day}`, `Overdue ${day}`, { due: `2026-11-${day}` }),
    );
    const chores = [
      ...overdue,
      pushed('t1', 'Take out the recycling', { due: '2026-11-20T18:00:00Z' }),
      pushed('b1', 'Bins out', { due: '2026-11-20' }),
      pushed('v1', 'Vacuum', { due: '2026-11-21' }),
      pushed('p1', 'Paint the fence', { due: '2026-11-24' }),
    ];
    const card = await mount(CARD, home(), 1200, { chores });
    await press(card, '.todo-sb-segment[data-mode="today"]');
    await measure(card, { height: 600 });
    const line = (key: string) => $(card, `[data-block-key="${key}"] > .todo-sb-more`);
    expect(drawn(card, 'overdue')).toEqual(['o15', 'o16', 'o17']);
    expect(text(line('overdue'))).toBe('+2 more');
    expect(drawn(card, 'today')).toEqual(['b1', 't1']);
    expect(drawn(card, 'coming')).toEqual(['v1', 'p1']);
    expect(line('today')).toBeNull();
    expect(line('coming')).toBeNull();
    // Overdue's line opens its peek, as a list's does.
    await press(card, '[data-block-key="overdue"] > .todo-sb-more');
    expect(requests.map((each) => each.dialogTag)).toEqual([DAY_PANEL_TAG]);
  });

  /** Five overdue to-dos, six due today and three coming up, on Chores. */
  const crowdedToday = () => [
    ...[15, 16, 17, 18, 19].map((day) =>
      pushed(`o${day}`, `Overdue ${day}`, { due: `2026-11-${day}` }),
    ),
    ...[1, 2, 3, 4, 5, 6].map((n) => pushed(`d${n}`, `Today ${n}`, { due: '2026-11-20' })),
    ...[21, 22, 23].map((day) => pushed(`c${day}`, `Errand ${day}`, { due: `2026-11-${day}` })),
  ];

  it('never cuts Today for height; Overdue and Coming Up keep their minimum and share the rest (595)', async () => {
    const line = (card: Card, key: string) => $(card, `[data-block-key="${key}"] > .todo-sb-more`);
    const card = await mount(CARD, home(), 1200, { chores: crowdedToday(), shopping: [] });
    await press(card, '.todo-sb-segment[data-mode="today"]');
    // 900 px less three 45 px headers holds twelve 60 px rows with Overdue's line: Today its six,
    // Coming Up all three, Overdue the three left of its five.
    await measure(card, { height: 900 });
    expect(drawn(card, 'today')).toHaveLength(6);
    expect(drawn(card, 'overdue')).toEqual(['o15', 'o16', 'o17']);
    expect(text(line(card, 'overdue'))).toBe('+2 more');
    expect(drawn(card, 'coming')).toHaveLength(3);
    expect(line(card, 'coming')).toBeNull();
    // 600 px holds seven: Today's six and each other section's minimum of one do not fit, so the
    // sidebar draws those and scrolls, with no section given more than its minimum.
    await measure(card, { height: 600 });
    expect(drawn(card, 'today')).toEqual(['d1', 'd2', 'd3', 'd4', 'd5', 'd6']);
    expect(line(card, 'today')).toBeNull();
    expect(drawn(card, 'overdue')).toEqual(['o15']);
    expect(text(line(card, 'overdue'))).toBe('+4 more');
    expect(drawn(card, 'coming')).toEqual(['c21']);
    expect(text(line(card, 'coming'))).toBe('+2 more');
    // Overdue still comes first.
    expect(
      $$(card, '.todo-sb-block[data-block-key]').map((block) => block.dataset.blockKey),
    ).toEqual(['overdue', 'today', 'coming']);
  });

  it('keeps Overdue and Coming Up at sidebar_min_rows, as a list keeps it (595)', async () => {
    const card = await mount({ ...CARD, todos: { sidebar_min_rows: 3 } }, home(), 1200, {
      chores: crowdedToday(),
      shopping: [],
    });
    await press(card, '.todo-sb-segment[data-mode="today"]');
    await measure(card, { height: 400 });
    expect(drawn(card, 'overdue')).toEqual(['o15', 'o16', 'o17']);
    expect(drawn(card, 'today')).toHaveLength(6);
    expect(drawn(card, 'coming')).toEqual(['c21', 'c22', 'c23']);
  });

  it('opens the To-dos view’s Overdue unfolded from the sidebar’s Overdue, folded from Today (595)', async () => {
    const overdueRows = (card: Card) =>
      $$(card, '.todo-pane-body [data-section="overdue"] .todo-rows .todo-row');
    const toggle = (card: Card) => $(card, '.todo-pane-body .todo-overdue-toggle');
    const card = await mount(CARD, home(), 1200, { chores: crowdedToday(), shopping: [] });
    await press(card, '.todo-sb-segment[data-mode="today"]');
    await measure(card, { height: 900 });
    // Handed off before the view exists, and again once it does.
    await press(card, '[data-block-key="overdue"] h3 .todo-route');
    expect(overdueRows(card)).toHaveLength(5);
    expect(toggle(card)?.getAttribute('aria-expanded')).toBe('true');

    await press(card, '.view-switcher-segment[data-view="month"]');
    await measure(card, { height: 900 });
    await press(card, '[data-block-key="today"] h3 .todo-route');
    expect(overdueRows(card)).toHaveLength(3);
    expect(text(toggle(card))).toBe('Show 2 more overdue');

    await press(card, '.view-switcher-segment[data-view="month"]');
    await measure(card, { height: 900 });
    await press(card, '[data-block-key="overdue"] h3 .todo-route');
    expect(overdueRows(card)).toHaveLength(5);
  });

  it('keeps a list’s "+N more" line while held, empty once nothing is hidden', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const line = () => $(card, `[data-block-key="list:${CHORES}"] > .todo-sb-more`);
    $(card, '.todo-sb')!.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, composed: true }),
    );
    // The three hidden ones go elsewhere: still three drawn, nothing left to say.
    at.fake.push(
      CHORES,
      CHORE_ITEMS.filter((item) => !['p1', 'd1', 'v1'].includes(item.uid!)),
    );
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1']);
    expect(line()).not.toBeNull();
    expect(text(line())).toBe('');
    expect(line()?.getAttribute('aria-hidden')).toBe('true');
    // Let go: shared out again, and the list holds no more than it draws.
    document.dispatchEvent(new PointerEvent('pointerup'));
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS + 100);
    await settle([card]);
    expect(line()).toBeNull();
  });

  it('counts as hidden only what its block holds and no slot draws, a rescheduled row aside', async () => {
    const at = home();
    const coming = ['21', '22', '23', '24', '25', '26'].map((day, n) =>
      pushed(`c${n + 1}`, `Errand ${n + 1}`, { due: `2026-11-${day}` }),
    );
    const items = [
      pushed('w1', 'Water the plants', { due: '2026-11-19' }),
      pushed('b1', 'Bins out', { due: '2026-11-20' }),
      ...coming,
    ];
    const card = await mount(CARD, at, 1200, { chores: items, shopping: [] });
    await press(card, '.todo-sb-segment[data-mode="today"]');
    // 460 px less three headers leaves 5 rows of 60 px, and 4 once Coming Up's line is drawn:
    // Overdue 1, Today 1, Coming Up 2 of 6.
    await measure(card, { height: 460 });
    expect(drawn(card, 'coming')).toEqual(['c1', 'c2']);
    const line = () => $(card, '[data-block-key="coming"] > .todo-sb-more');
    expect(text(line())).toBe('+4 more');
    // Held, the first is moved a month out: it keeps its slot, and the four still hidden say so.
    $(card, '.todo-sb')!.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, composed: true }),
    );
    at.fake.push(
      CHORES,
      items.map((item) => (item.uid === 'c1' ? { ...item, due: '2026-12-24' } : item)),
    );
    await settle([card]);
    expect(drawn(card, 'coming')).toEqual(['c1', 'c2']);
    expect(text(line())).toBe('+4 more');
    document.dispatchEvent(new PointerEvent('pointerup'));
  });

  it('hands focus from a list’s last row that leaves to its route button, not its heading', async () => {
    const at = home();
    const card = await mount(CARD, at, 1200, { shopping: [pushed('milk', 'Milk')] });
    await measure(card, { height: 600 });
    modality.keyboard = true;
    const body = $(card, `[data-key="${CSS.escape(key(SHOPPING, 'milk'))}"] .todo-body`)!;
    body.focus();
    await settle([card]);
    // Deleted elsewhere while held by keyboard focus: a placeholder, nothing left to focus in it.
    at.fake.push(SHOPPING, []);
    await settle([card]);
    expect(drawn(card, `list:${SHOPPING}`)).toEqual(['(gone milk)']);
    expect(card.shadowRoot!.activeElement).toBe(
      $(card, `[data-block-key="list:${SHOPPING}"] h3 .todo-route`),
    );
  });

  it('hands focus from a "+N more" that goes to its list’s route', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    modality.keyboard = true;
    const button = $<HTMLButtonElement>(card, `[data-block-key="list:${CHORES}"] > .todo-sb-more`)!;
    button.focus();
    await settle([card]);
    // Held by keyboard focus, every hidden to-do goes elsewhere: the line is emptied, not a route.
    at.fake.push(
      CHORES,
      CHORE_ITEMS.filter((item) => !['p1', 'd1', 'v1'].includes(item.uid!)),
    );
    await settle([card]);
    expect($(card, `[data-block-key="list:${CHORES}"] > button.todo-sb-more`)).toBeNull();
    expect(card.shadowRoot!.activeElement).toBe(
      $(card, `[data-block-key="list:${CHORES}"] h3 .todo-route`),
    );
  });

  it('opens a peek from "+N more" even where the To-dos view is not reachable', async () => {
    const card = await mount(
      { ...CARD, toolbar: { show: true, view_switcher_layouts: ['month', 'list'] } },
      home(),
    );
    await measure(card, { height: 400 });
    const line = $(card, `[data-block-key="list:${CHORES}"] > .todo-sb-more`)!;
    // The peek needs no view to show the rest; its name, which would open the list, is no route.
    expect(line.localName).toBe('button');
    expect(text(line)).toBe('+3 more');
    await press(card, `[data-block-key="list:${CHORES}"] > .todo-sb-more`);
    const params = requests.find((each) => each.dialogTag === DAY_PANEL_TAG)
      ?.dialogParams as DayPanelParams;
    expect(params.source.dayButton).toBeUndefined();
    // No route's label says its counts here, so its heading says them in words, never the chips,
    // whose glyph and two numbers would read as one, "⊙ 16" (backlog item 627).
    const heading = $(card, `[data-block-key="list:${CHORES}"] h3`)!;
    expect(heading.querySelector('.todo-counts')?.getAttribute('aria-hidden')).toBe('true');
    expect(text(heading.querySelector('.todo-visually-hidden'))).toBe(
      ', 6 to-dos, 1 overdue, 3 shown',
    );
  });

  it('measures probes built as its rows and headers are, buttons where they hold one', async () => {
    const card = await mount(CARD, home());
    await measure(card);
    const shape = (element: Element | null): string =>
      element
        ? `${element.tagName.toLowerCase()}.${[...element.classList]
            .filter((c) => c.startsWith('todo-') && !c.startsWith('todo-sb-'))
            .sort()
            .join('.')}(${[...element.children].map(shape).join(',')})`
        : '';
    const row = $(card, `[data-key="${CSS.escape(key(CHORES, 'w1'))}"]`)!;
    const body = (element: Element) => element.querySelector(':scope > .todo-body')!;
    expect(body($(card, '[data-measure="row"]')!).tagName).toBe(body(row).tagName);
    expect(body($(card, '[data-measure="row2"]')!).tagName).toBe(body(row).tagName);
    expect(shape($(card, '[data-measure="head"] h3 > *'))).toBe(
      shape($(card, `[data-block-key="list:${CHORES}"] h3 > *`)).replace(/\(.*\)$/, '()'),
    );
    // The header's probe holds a block whole, in a box that contains its margins, so the gap
    // between two blocks is part of the chrome the fill counts (backlog item 559).
    const probe = $(card, '[data-measure="head"]')!;
    expect(probe.className).toBe('todo-sb-measure');
    expect([...probe.children].map((each) => each.className)).toEqual(['todo-sb-block']);
    const sheet = declarations(todoStyles(css).cssText).filter((decl) => !decl.at.length);
    const of = (selector: string) =>
      sheet
        .filter((decl) => decl.selectors.includes(selector))
        .map((decl) => `${decl.property}: ${decl.value}`);
    expect(of('.todo-sb-measure')).toEqual(['display: flow-root']);
    expect(of('.todo-sb-block')).toContain('margin: 0 var(--todo-sb-inset) var(--todo-sb-gap)');
  });

  it('takes two lines a row once a title’s room falls below 110 px, and one again past 118', async () => {
    const card = await mount(CARD, home());
    await measure(card, { height: 400, room: 170, due: 50 });
    expect($(card, '.todo-sb.one-line')).not.toBeNull();
    // 160 − 50 − 8 = 102: two lines, 60 px each, so 5 rows, and 4 once both lists' "+N more"
    // lines are drawn: 2 and 2.
    await measure(card, { height: 400, room: 160, due: 50 });
    expect($(card, '.todo-sb.two-line')).not.toBeNull();
    expect(drawn(card, `list:${CHORES}`)).toHaveLength(2);
    expect(drawn(card, `list:${SHOPPING}`)).toHaveLength(2);
    // 172 − 50 − 8 = 114: still two lines, inside the band.
    await measure(card, { height: 400, room: 172, due: 50 });
    expect($(card, '.todo-sb.two-line')).not.toBeNull();
    await measure(card, { height: 400, room: 180, due: 50 });
    expect($(card, '.todo-sb.one-line')).not.toBeNull();
  });

  it('refits to one line when the widest due probe leaves without a resize', async () => {
    const at = home();
    const card = await mount(CARD, at);
    const probes = $$(card, '.todo-sb-due');
    const widest = probes.find((probe) => text(probe) === 'Overdue')!;
    expect(probes.length).toBeGreaterThan(1);
    await measure(card, { room: 180, due: 40 });
    deliverWidth(widest, 100, 18);
    await vi.advanceTimersByTimeAsync(20);
    await settle([card]);
    expect($(card, '.todo-sb.two-line')).not.toBeNull();

    at.fake.push(CHORES, []);
    await settle([card]);
    expect(widest.isConnected).toBe(false);
    await vi.advanceTimersByTimeAsync(20);
    await settle([card]);
    expect($(card, '.todo-sb.one-line')).not.toBeNull();
  });

  it('says an overdue to-do’s day beside "Overdue" in Default, and "Overdue" alone in Compact', async () => {
    const overdue = (card: Card) =>
      text($(card, `[data-block-key="list:${CHORES}"] [data-key] .todo-overdue-word`));
    const card = await mount(CARD, home());
    await measure(card, { height: 600, room: 180, due: 50 });
    expect($(card, '.todo-sb.one-line')).not.toBeNull();
    expect(overdue(card)).toMatch(/^Overdue, \S/);
    // Beside the title, the day is left out where it would leave the title less than its room.
    await measure(card, { height: 600, room: 180, due: 50, dueLong: 120 });
    expect($(card, '.todo-sb.one-line')).not.toBeNull();
    expect(overdue(card)).toBe('Overdue');
    // Two lines a row: the due stands under the title, as long.
    await measure(card, { height: 600, room: 160, due: 50 });
    expect($(card, '.todo-sb.two-line')).not.toBeNull();
    expect(overdue(card)).toMatch(/^Overdue, \S/);
    document.body.replaceChildren();

    const compact = await mount({ ...CARD, todos: { sidebar_density: 'compact' } }, home());
    await measure(compact, { height: 600, room: 160, due: 50 });
    expect($(compact, '.todo-sb.two-line')).not.toBeNull();
    expect(overdue(compact)).toBe('Overdue');
  });

  it('lays its two-line probe out in two lines whichever mode it draws', async () => {
    const card = await mount(CARD, home());
    await measure(card);
    expect($(card, '.todo-sb.one-line')).not.toBeNull();
    const oneLine = styleRules()
      .map((rule) => rule.selector)
      .filter((selector) => selector.includes('.one-line'));
    const row = $(card, `[data-key="${CSS.escape(key(CHORES, 'w1'))}"] .todo-text`)!;
    // The control: the one-line rules reach a row drawn.
    expect(oneLine.some((selector) => row.matches(selector))).toBe(true);
    const probe = [...$(card, '[data-measure="row2"]')!.querySelectorAll('*')];
    expect(
      probe.flatMap((element) =>
        oneLine
          .filter((selector) => element.matches(selector))
          .map((s) => `${s} ⟵ ${element.className}`),
      ),
    ).toEqual([]);
  });

  it('holds every row it draws at its mode’s measured height, an undated one included', async () => {
    const card = await mount(CARD, home());
    const surface = () => $(card, '.todo-sb')!;
    await measure(card, { room: 200, row: 44, row2: 60 });
    expect(surface().style.getPropertyValue('--todo-sb-row')).toBe('44px');
    await measure(card, { room: 160, due: 50, row: 44, row2: 60 });
    expect(surface().classList.contains('two-line')).toBe(true);
    expect(surface().style.getPropertyValue('--todo-sb-row')).toBe('60px');
    const milk = $(card, `[data-key="${CSS.escape(key(SHOPPING, 'milk'))}"]`)!;
    expect(milk.querySelector('.todo-meta')).toBeNull();
    const holding = styleRules().filter(
      (rule) =>
        /min-block-size:\s*calc\(var\(--todo-sb-row\b/.test(rule.body) &&
        milk.matches(rule.selector),
    );
    expect(holding).toHaveLength(1);
    // Nothing the probes are made of takes the drawn rows' height.
    for (const element of $$(card, '.todo-sb-probes *')) {
      expect(holding.some((rule) => element.matches(rule.selector))).toBe(false);
    }
  });

  it('keeps every row in place while held, and shares the room out once after', async () => {
    const at = home();
    const card = await mount(CARD, at);
    // Seven rows and both lists' "+N more" lines: Chores 4, Shopping 3.
    await measure(card, { height: 460 });
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1', 'v1']);

    await press(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] input`);
    // Water the plants is deleted elsewhere and a new to-do arrives: a placeholder, nothing new.
    const without = CHORE_ITEMS.filter((item) => item.uid !== 'w1');
    at.fake.push(CHORES, [...without, pushed('n1', 'New item')]);
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)).toEqual(['(gone w1)', 'b1', 't1', 'v1']);
    expect(
      $<HTMLInputElement>(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] input`)?.checked,
    ).toBe(true);
    // The header counts at once.
    expect(
      $(card, `[data-block-key="list:${CHORES}"] h3 .todo-route`)?.getAttribute('aria-label'),
    ).toBe('Chores, 5 to-dos, 4 shown');
    // Measured afresh while held: nothing moves either.
    await measure(card, { height: 600 });
    expect(drawn(card, `list:${CHORES}`)).toEqual(['(gone w1)', 'b1', 't1', 'v1']);

    // The window ends; the write is sent, acknowledged and confirmed.
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'b1', status: 'completed' },
    ]);
    at.fake.calls[0].resolve();
    at.fake.push(CHORES, [
      ...without.map((item) => (item.uid === 'b1' ? { ...item, status: 'completed' } : item)),
      pushed('n1', 'New item'),
    ]);
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)).toEqual(['(gone w1)', 'b1', 't1', 'v1']);
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS - 100);
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)).toEqual(['(gone w1)', 'b1', 't1', 'v1']);

    // Quiet for 5 s: one recount, the placeholder and the checked row gone, the new one drawn.
    await vi.advanceTimersByTimeAsync(200);
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)).toEqual(['t1', 'v1', 'p1', 'd1', 'n1']);
  });

  it('is held by a pointer down in it, and by keyboard focus, never by a tap’s focus', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const sidebar = $(card, '.todo-sb')!;
    const changed = () =>
      at.fake.push(
        CHORES,
        CHORE_ITEMS.filter((item) => item.uid !== 'w1'),
      );
    const restore = () => at.fake.push(CHORES, CHORE_ITEMS);

    // A pointer down holds it until it is up and 5 s have passed.
    sidebar.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    changed();
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)[0]).toBe('(gone w1)');
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS * 3);
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)[0]).toBe('(gone w1)');
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS);
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)[0]).toBe('b1');

    // Keyboard focus inside holds it for as long as it stays.
    restore();
    await settle([card]);
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS);
    modality.keyboard = true;
    $(card, `[data-key="${CSS.escape(key(CHORES, 't1'))}"] .todo-body`)!.focus();
    changed();
    await settle([card]);
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS * 3);
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)[0]).toBe('(gone w1)');

    // The same focus, left by a tap: it holds only the 5 s after the tap.
    modality.keyboard = false;
    restore();
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS);
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)[0]).toBe('w1');
    changed();
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)[0]).toBe('b1');
  });

  it('is held while a popover it opened is open', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    await press(card, `[data-key="${CSS.escape(key(CHORES, 't1'))}"] .todo-body`);
    expect(requests).toHaveLength(1);
    at.fake.push(
      CHORES,
      CHORE_ITEMS.filter((item) => item.uid !== 'w1'),
    );
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS * 3);
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)[0]).toBe('(gone w1)');
  });

  it('refits on save when the sidebar Add tips a full block into overflow', async () => {
    const at = home();
    const card = await mount({ ...CARD, todo_lists: [SHOPPING] }, at);
    const block = `list:${SHOPPING}`;
    const more = () => text($(card, `[data-block-key="${block}"] > .todo-sb-more`));
    await measure(card, { height: 45 + 5 * 44 });
    expect(drawn(card, block)).toHaveLength(5);
    expect(more()).toBeUndefined();

    const add = $<HTMLButtonElement>(card, `[data-block-key="${block}"] .todo-add-to`)!;
    modality.keyboard = true;
    add.focus();
    add.click();
    await settle([card]);
    const params = requests.find((request) => request.dialogTag === EVENT_POPOVER_TAG)!
      .dialogParams as PopoverParams;
    const dialog = document.createElement(EVENT_POPOVER_TAG) as EventPopover;
    dialog.hass = at.hass;
    dialog.showDialog(params);
    document.body.appendChild(dialog);
    await settle([card, dialog]);
    const title = dialog.shadowRoot!.querySelector<HTMLTextAreaElement>('textarea.title')!;
    title.value = 'Pears';
    title.dispatchEvent(new Event('input'));
    title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
    expect(at.fake.calls[0].message).toMatchObject({
      service: 'add_item',
      service_data: { item: 'Pears' },
    });
    at.fake.calls[0].resolve();
    at.fake.push(SHOPPING, [...SHOPPING_ITEMS, pushed('pears', 'Pears')]);
    await settle([card, dialog]);
    expect(drawn(card, block)).toHaveLength(4);
    expect(more()).toBe('+2 more');
  });

  it.each(['lists', 'today'] as const)(
    'refits %s across the overflow threshold on subscription pushes without a resize',
    async (mode) => {
      const at = home();
      const card = await mount(
        { ...CARD, todo_lists: [CHORES], todos: { sidebar_mode: mode } },
        at,
        1200,
        { chores: [] },
      );
      const rows = Array.from({ length: 5 }, (_, i) =>
        pushed(`row-${i}`, `Task ${i + 1}`, { due: '2026-11-19' }),
      );
      const block = mode === 'lists' ? `list:${CHORES}` : 'overdue';
      const more = () => text($(card, `[data-block-key="${block}"] > .todo-sb-more`));
      at.fake.push(CHORES, rows);
      await settle([card]);
      await measure(card, {
        height: mode === 'lists' ? 45 + 5 * 44 : 2 * 45 + 44 + 5 * 60,
      });
      expect(drawn(card, block)).toHaveLength(5);
      expect(more()).toBeUndefined();

      // A push during a press waits for release, not the five-second quiet window.
      $(card, '.todo-sb')!.dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true, composed: true }),
      );
      const sixth = pushed('sixth', 'Another task', { due: '2026-11-19' });
      at.fake.push(CHORES, [...rows, sixth]);
      await settle([card]);
      expect(drawn(card, block)).toHaveLength(5);
      expect(more()).toBeUndefined();
      document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      await vi.advanceTimersByTimeAsync(16);
      await settle([card]);
      expect(drawn(card, block)).toHaveLength(4);
      expect(more()).toBe('+2 more');

      at.fake.push(CHORES, [...rows, { ...sixth, status: 'completed' }]);
      await settle([card]);
      expect(drawn(card, block)).toHaveLength(5);
      expect(more()).toBeUndefined();
    },
  );

  it('keeps the plan through a touch scroll without extending it on an ordinary release', async () => {
    const at = home();
    const card = await mount({ ...CARD, todo_lists: [SHOPPING] }, at);
    const block = `list:${SHOPPING}`;
    const more = () => text($(card, `[data-block-key="${block}"] > .todo-sb-more`));
    await measure(card, { height: 45 + 5 * 44 });
    const down = () =>
      $(card, '.todo-sb')!.dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch', pointerId: 1 }),
      );
    const end = (type: string) =>
      document.dispatchEvent(new PointerEvent(type, { pointerType: 'touch', pointerId: 1 }));
    down();
    at.fake.push(SHOPPING, [...SHOPPING_ITEMS, pushed('pears', 'Pears')]);
    await settle([card]);
    end('pointercancel');
    await vi.advanceTimersByTimeAsync(4_000);
    await settle([card]);
    expect(drawn(card, block)).toHaveLength(5);
    expect(more()).toBeUndefined();

    down();
    end('pointerup');
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS - 4_000);
    await settle([card]);
    expect(drawn(card, block)).toHaveLength(4);
    expect(more()).toBe('+2 more');
  });

  it('fits fewer rows when the overflow label needs a taller measured slot', async () => {
    const at = home();
    const card = await mount({ ...CARD, todo_lists: [SHOPPING] }, at);
    const block = `list:${SHOPPING}`;
    at.fake.push(SHOPPING, [...SHOPPING_ITEMS, pushed('pears', 'Pears')]);
    await settle([card]);
    const height = 45 + 5 * 44 + 28;
    await measure(card, { height });
    expect(drawn(card, block)).toHaveLength(5);
    await measure(card, { height, more: 52 });
    expect(drawn(card, block)).toHaveLength(4);
    expect(text($(card, `[data-block-key="${block}"] > .todo-sb-more`))).toBe('+2 more');
  });

  it('holds overflow while a keyboard user is on Add without a save', async () => {
    const at = home();
    const card = await mount({ ...CARD, todo_lists: [SHOPPING] }, at);
    const block = `list:${SHOPPING}`;
    const more = () => text($(card, `[data-block-key="${block}"] > .todo-sb-more`));
    await measure(card, { height: 45 + 5 * 44 });
    modality.keyboard = true;
    const add = $<HTMLButtonElement>(card, `[data-block-key="${block}"] .todo-add-to`)!;
    add.focus();
    at.fake.push(SHOPPING, [...SHOPPING_ITEMS, pushed('pears', 'Pears')]);
    await settle([card]);
    expect(drawn(card, block)).toHaveLength(5);
    expect(more()).toBeUndefined();

    add.blur();
    await vi.advanceTimersByTimeAsync(16);
    await settle([card]);
    expect(drawn(card, block)).toHaveLength(4);
    expect(more()).toBe('+2 more');
  });

  it('draws Today mode’s three sections, its rows naming the list, Coming Up as Tomorrow', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await press(card, '.todo-sb-segment[data-mode="today"]');
    await measure(card, { height: 600 });
    expect(choices()[0]).toMatchObject({ sidebarMode: 'today' });
    expect(blocks(card)).toEqual(['overdue', 'today', 'coming']);
    expect(drawn(card, 'overdue')).toEqual(['w1']);
    expect(drawn(card, 'today')).toEqual(['b1', 't1']);
    expect(drawn(card, 'coming')).toEqual(['v1', 'p1']);
    // Each row names its list (backlog item 821), then what its due says; both on the line under
    // its title, the due first, so a title that wraps keeps the row's width.
    const meta = (block: string) =>
      $$(card, `[data-block-key="${block}"] .todo-row`).map((row) =>
        [
          text(row.querySelector('.todo-source')),
          text(row.querySelector('.todo-meta-due, .todo-meta:not(.todo-meta-sourced)')),
        ]
          .filter(Boolean)
          .join(' · '),
      );
    // Its date as the spec writes it in English, weekday first: "Thu 19" (§6.5).
    const thursday = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' }).format(
      Date.UTC(2026, 10, 19, 12),
    );
    expect(meta('overdue')).toEqual([`Chores · ${thursday} 19`]);
    for (const row of $$(card, '[data-block-key="overdue"] .todo-row')) {
      expect(row.querySelector('.todo-title-line')).toBeNull();
      const line = row.querySelector('.todo-meta')!;
      expect(line.querySelector(':scope > .todo-source')).not.toBeNull();
      expect(line.firstElementChild!.classList.contains('todo-meta-due')).toBe(true);
    }
    expect(meta('today')).toEqual(['Chores', 'Chores · 18:00']);
    expect(meta('coming')).toEqual(['Chores · Tomorrow', 'Chores · Tue']);
    const heading = (block: string) =>
      $(card, `[data-block-key="${block}"] h3 .todo-route`)?.getAttribute('aria-label');
    expect(heading('coming')).toBe('Coming Up, 2 to-dos');

    // Paint the fence done elsewhere: every to-do left in Coming Up is due tomorrow.
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((item) => (item.uid === 'p1' ? { ...item, status: 'completed' } : item)),
    );
    await settle([card]);
    expect(heading('coming')).toBe('Tomorrow, 1 to-do');
    expect(meta('coming')).toEqual(['Chores']);

    // At 18:00 only the due wording changes. Today's membership, order and counts stay put.
    await vi.advanceTimersByTimeAsync(9 * 3_600_000);
    await settle([card]);
    expect(drawn(card, 'overdue')).toEqual(['w1']);
    expect(drawn(card, 'today')).toEqual(['b1', 't1']);
    expect(meta('today')).toEqual(['Chores', 'Chores · 18:00 has passed']);
    expect(heading('today')).toBe('Today, 2 to-dos');
    expect(heading('overdue')).toBe('Overdue, 1 to-do');
    expect($(card, '[data-block-key="today"] .todo-overdue-word')).toBeNull();
  });

  it('keeps Today with "Nothing due today", and leaves out an empty Overdue and Coming Up', async () => {
    const at = home();
    const card = await mount(CARD, at, 1200, { chores: [pushed('d1', 'Dust the shelves')] });
    await press(card, '.todo-sb-segment[data-mode="today"]');
    await measure(card);
    expect(blocks(card)).toEqual(['today']);
    expect(text($(card, '[data-block-key="today"] .todo-sb-status'))).toBe('Nothing due today');
  });

  it('offers Lists alone where no list keeps dates or holds a dated to-do', async () => {
    const card = await mount({ ...CARD, todo_lists: [SHOPPING] }, home());
    await measure(card);
    expect($(card, '.todo-sb-mode')).toBeNull();
    expect(text($(card, '.todo-sb-title'))).toBe('Lists');
  });

  it('opens the To-dos view from a header and a heading, remembered in one write', async () => {
    const card = await mount(CARD, home());
    await measure(card);
    const writes = vi.spyOn(localStorage, 'setItem');
    await press(card, `[data-block-key="list:${SHOPPING}"] h3 .todo-route`);
    expect($(card, '.todo-sb')).toBeNull();
    expect($(card, '.todo-view-surface')).not.toBeNull();
    expect(text($(card, '#todo-pane-title .todo-pane-name'))).toBe('Shopping');
    expect(card.shadowRoot!.activeElement?.id).toBe('todo-pane-title');
    expect(writes.mock.calls.filter(([name]) => name === CHOICES_KEY)).toHaveLength(1);
    expect(choices()[0]).toMatchObject({ surface: 'todos', destination: `list:${SHOPPING}` });
    writes.mockRestore();

    // Back to the calendar; Today mode's Coming Up opens Scheduled, its Today heading Today.
    await press(card, '.view-switcher-segment[data-view="month"]');
    await measure(card);
    await press(card, '.todo-sb-segment[data-mode="today"]');
    await press(card, '[data-block-key="coming"] h3 .todo-route');
    expect(choices()[0]).toMatchObject({ surface: 'todos', destination: 'scheduled' });
    await press(card, '.view-switcher-segment[data-view="month"]');
    await measure(card);
    await press(card, '[data-block-key="today"] h3 .todo-route');
    expect(choices()[0]).toMatchObject({ surface: 'todos', destination: 'today' });
  });

  it('opens Scheduled at its first group after today from Coming Up, and focuses that heading', async () => {
    const card = await mount(CARD, home());
    await press(card, '.todo-sb-segment[data-mode="today"]');
    await measure(card, { height: 600 });
    // Each group heading 200px under the last in a pane that starts at 100.
    const real = HTMLElement.prototype.getBoundingClientRect;
    const layout = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        if (this.matches('.todo-pane-body')) return new DOMRect(0, 100, 400, 300);
        if (this.matches('h3.todo-group-heading')) {
          const all = [
            ...this.closest('.todo-pane-body')!.querySelectorAll('h3.todo-group-heading'),
          ];
          return new DOMRect(0, 100 + all.indexOf(this) * 200, 400, 44);
        }
        return real.call(this);
      });
    await press(card, '[data-block-key="coming"] h3 .todo-route');
    await settle([card]);

    const headings = $$(card, '.todo-pane-body h3.todo-group-heading');
    expect(headings.map(text).slice(0, 3)).toEqual(['Overdue', 'Today Nov 20', 'Tomorrow Nov 21']);
    // Past Overdue and Today's own: Tomorrow, 400px down the pane, with focus on it.
    expect($(card, '.todo-pane-body')!.scrollTop).toBe(400);
    expect(card.shadowRoot!.activeElement).toBe(headings[2]);
    layout.mockRestore();

    // The rail's own Scheduled keeps the title's focus and the pane's top.
    await press(card, '.view-switcher-segment[data-view="month"]');
    await measure(card);
    await press(card, '[data-block-key="today"] h3 .todo-route');
    expect(card.shadowRoot!.activeElement?.id).toBe('todo-pane-title');
    expect($(card, '.todo-pane-body')!.scrollTop).toBe(0);
  });

  it('opens Scheduled at Later This Month from Coming Up, where its only to-do is a week away', async () => {
    // A week from Friday, November 20 is in Coming Up and past Scheduled's near days, under the
    // section of the rest of the month and its day's small heading (backlog item 720).
    const card = await mount(CARD, home(), 1200, {
      chores: [
        pushed('b1', 'Bins out', { due: '2026-11-20' }),
        pushed('l1', 'Later', { due: '2026-11-27' }),
      ],
    });
    await press(card, '.todo-sb-segment[data-mode="today"]');
    await measure(card, { height: 600 });
    await press(card, '[data-block-key="coming"] h3 .todo-route');
    await settle([card]);
    const focused = card.shadowRoot!.activeElement as HTMLElement;
    expect(focused.tagName).toBe('H3');
    expect(text(focused)).toBe('Later This Month');
    expect(text(focused.closest('section')!.querySelector('h4')!)).toBe('Fri, Nov 27');
  });

  it('draws no route where the To-dos view is not reachable', async () => {
    const card = await mount(
      { ...CARD, toolbar: { show: true, view_switcher_layouts: ['month', 'list'] } },
      home(),
    );
    await measure(card);
    expect($(card, '.todo-sb-foot')).toBeNull();
    expect($(card, '.todo-sb-block[data-block-key] h3 button')).toBeNull();
    expect($(card, `[data-block-key="list:${CHORES}"] .todo-sb-plain`)).not.toBeNull();
    // The + still adds.
    expect($(card, `[data-block-key="list:${CHORES}"] .todo-add-to`)).not.toBeNull();
  });

  it('marks a list header so the narrow rules can tell a name with counts from one without', async () => {
    // The narrow stylesheet keeps a name clear of the + only where no counts follow it, by
    // :not(:has(~ .todo-counts)); an unreachable view puts a hidden span after the name, which is
    // why :last-child would have missed it. Pin the markup that selector reads.
    const card = await mount(
      { ...CARD, toolbar: { show: true, view_switcher_layouts: ['month', 'list'] } },
      home(),
      1200,
      { chores: [] },
    );
    await measure(card);
    const heading = $(card, `[data-block-key="list:${CHORES}"] .todo-sb-heading`)!;
    const name = heading.querySelector('.todo-route')!;
    expect(name.classList.contains('todo-sb-plain')).toBe(true);
    expect(heading.querySelector('.todo-counts')).toBeNull();
    expect(name.nextElementSibling).not.toBeNull();
    const followers = (el: Element) => {
      const out: Element[] = [];
      for (let n = el.nextElementSibling; n; n = n.nextElementSibling) out.push(n);
      return out;
    };
    expect(followers(name).some((n) => n.classList.contains('todo-counts'))).toBe(false);
    expect($(card, `[data-block-key="list:${CHORES}"] .todo-add-to`)).not.toBeNull();

    // With open tasks the counts follow the name, so the rule must not match it.
    const busy = await mount(
      { ...CARD, toolbar: { show: true, view_switcher_layouts: ['month', 'list'] } },
      home(),
    );
    await measure(busy);
    const busyName = $(busy, `[data-block-key="list:${CHORES}"] .todo-sb-heading .todo-route`)!;
    expect(followers(busyName).some((n) => n.classList.contains('todo-counts'))).toBe(true);
  });

  it('says every list is hidden, and Show Lists brings them back, calendars staying hidden', async () => {
    const card = await mount({ ...CARD, entities: [ANNA, 'calendar.ben'] }, home());
    await measure(card);
    await press(card, '.legend-button');
    for (const id of ['calendar.ben', CHORES, SHOPPING]) {
      await press(card, `:is(${filterRow(id)}) input`);
    }
    expect(blocks(card)).toEqual([]);
    expect(text($(card, '.todo-sb-hidden p'))).toBe('Every to-do list is hidden by the filter.');
    expect($(card, '.todo-sb-mode')).not.toBeNull();
    await press(card, '.todo-sb-hidden button');
    await measure(card);
    expect(blocks(card)).toEqual([`list:${CHORES}`, `list:${SHOPPING}`]);
    expect(choices().flatMap((choice) => (choice.hiddenLists as string[]) ?? [])).toEqual([]);
    expect($(card, `:is(${filterRow('calendar.ben')}) input`)).toHaveProperty('checked', false);
  });

  it('draws its owner’s mode in the editor’s preview, inert, and stores nothing', async () => {
    localStorage.clear();
    const card = await mount({ ...CARD, todos: { sidebar_mode: 'today' } }, home());
    (card as unknown as { editMode: boolean }).editMode = true;
    await settle([card]);
    await measure(card);
    expect(blocks(card)).toEqual(['overdue', 'today', 'coming']);
    expect($(card, '.todo-sb')?.hasAttribute('inert')).toBe(true);
    expect(localStorage.getItem(CHOICES_KEY)).toBeNull();
  });

  it('starts in the author’s mode, then the device’s, and starts over on Reset', async () => {
    const card = await mount({ ...CARD, toolbar: { show: true, reset: true } }, home());
    await measure(card);
    expect($(card, '.todo-sb-segment[aria-pressed="true"]')?.textContent?.trim()).toBe('Lists');
    const lit = () => !$(card, '.reset-button')!.classList.contains('unavailable');
    expect(lit()).toBe(false);
    await press(card, '.todo-sb-segment[data-mode="today"]');
    expect(lit()).toBe(true);
    await press(card, '.reset-button');
    await measure(card);
    expect(text($(card, '.todo-sb-segment[aria-pressed="true"]'))).toBe('Lists');
    expect(choices()).toEqual([]);
  });

  it('keeps the mode last chosen through the To-dos view and back', async () => {
    localStorage.clear();
    const card = await mount(CARD, home());
    await measure(card);
    const mode = () => $(card, '.todo-sb-segment[aria-pressed="true"]')?.dataset.mode;
    expect(mode()).toBe('lists');
    await press(card, '.todo-sb-segment[data-mode="today"]');
    expect(mode()).toBe('today');
    await press(card, '.view-switcher-segment[data-view="todos"]');
    expect($(card, '.todo-view-surface')).not.toBeNull();
    await press(card, '.view-switcher-segment[data-view="month"]');
    await measure(card);
    expect(mode()).toBe('today');
  });

  it('holds the mode for the card’s life where the device will not store it, until Reset', async () => {
    localStorage.clear();
    const refuse = vi.spyOn(localStorage, 'setItem').mockImplementation(() => {
      throw new DOMException('Quota exceeded', 'QuotaExceededError');
    });
    const card = await mount({ ...CARD, toolbar: { show: true, reset: true } }, home());
    await measure(card);
    const mode = () => $(card, '.todo-sb-segment[aria-pressed="true"]')?.dataset.mode;
    await press(card, '.todo-sb-segment[data-mode="today"]');
    expect(localStorage.getItem(CHOICES_KEY)).toBeNull();
    // Each of these disposes the sidebar, which makes it again on the way back.
    await press(card, '.view-switcher-segment[data-view="todos"]');
    await press(card, '.view-switcher-segment[data-view="month"]');
    await measure(card);
    expect(mode()).toBe('today');
    await press(card, '.todos-button');
    expect($(card, '.todo-sidebar')).toBeNull();
    await press(card, '.todos-button');
    await measure(card);
    expect(mode()).toBe('today');
    card.remove();
    await settle([card]);
    document.body.appendChild(card);
    await settle([card]);
    await measure(card);
    expect(mode()).toBe('today');
    await press(card, '.reset-button');
    await measure(card);
    expect(mode()).toBe('lists');
    refuse.mockRestore();
  });

  it('starts over on Reset where the device will not forget the mode it stored', async () => {
    localStorage.clear();
    const card = await mount({ ...CARD, toolbar: { show: true, reset: true } }, home());
    await measure(card);
    const mode = () => $(card, '.todo-sb-segment[aria-pressed="true"]')?.dataset.mode;
    await press(card, '.todo-sb-segment[data-mode="today"]');
    expect(choices()[0]).toMatchObject({ sidebarMode: 'today' });
    const refuse = () => {
      throw new DOMException('Denied', 'SecurityError');
    };
    const writes = vi.spyOn(localStorage, 'setItem').mockImplementation(refuse);
    const removes = vi.spyOn(localStorage, 'removeItem').mockImplementation(refuse);
    await press(card, '.reset-button');
    await measure(card);
    expect(choices()[0]).toMatchObject({ sidebarMode: 'today' });
    expect(mode()).toBe('lists');
    await press(card, '.view-switcher-segment[data-view="todos"]');
    await press(card, '.view-switcher-segment[data-view="month"]');
    await measure(card);
    expect(mode()).toBe('lists');
    writes.mockRestore();
    removes.mockRestore();
  });

  it('holds the mode it restored where the device stops answering, and lets go on an edit', async () => {
    localStorage.clear();
    const at = home();
    const first = await mount(CARD, at);
    await measure(first);
    await press(first, '.todo-sb-segment[data-mode="today"]');
    first.remove();
    await settle([first]);

    const card = await mount(CARD, at);
    await measure(card);
    const mode = () => $(card, '.todo-sb-segment[aria-pressed="true"]')?.dataset.mode;
    expect(mode()).toBe('today');
    const reads = vi.spyOn(localStorage, 'getItem').mockImplementation(() => {
      throw new DOMException('Denied', 'SecurityError');
    });
    await press(card, '.view-switcher-segment[data-view="todos"]');
    await press(card, '.view-switcher-segment[data-view="month"]');
    await measure(card);
    expect(mode()).toBe('today');
    reads.mockRestore();

    // A new configuration has chosen nothing: the sidebar still drawn follows its author.
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      ...CARD,
      title: 'Edited',
    });
    await settle([card]);
    await measure(card);
    expect($(card, '.todo-sidebar')).not.toBeNull();
    expect(mode()).toBe('lists');
  });

  it('leaves Reset unlit where the author’s Today draws Lists, no list offering it', async () => {
    localStorage.clear();
    const card = await mount(
      {
        ...CARD,
        todo_lists: [SHOPPING],
        todos: { sidebar_mode: 'today' },
        toolbar: { show: true, reset: true },
      },
      home(),
    );
    await measure(card);
    expect($(card, '.todo-sb-mode')).toBeNull();
    expect($(card, '.reset-button')!.classList.contains('unavailable')).toBe(true);
  });

  it('lights Reset for a viewer’s Lists against the author’s Today, and not once back', async () => {
    localStorage.clear();
    const card = await mount(
      { ...CARD, todos: { sidebar_mode: 'today' }, toolbar: { show: true, reset: true } },
      home(),
    );
    await measure(card);
    const lit = () => !$(card, '.reset-button')!.classList.contains('unavailable');
    expect(lit()).toBe(false);
    await press(card, '.todo-sb-segment[data-mode="lists"]');
    expect(lit()).toBe(true);
    await press(card, '.todo-sb-segment[data-mode="today"]');
    expect(lit()).toBe(false);
  });
});

describe('◧ and the sidebar’s life', () => {
  it('carries a dot and says how many are overdue while the sidebar is closed', async () => {
    const card = await mount(CARD, home());
    const button = () => $(card, '.todos-button')!;
    expect(button().classList.contains('overdue')).toBe(false);
    expect(button().getAttribute('aria-label')).toBe('To-do lists');
    await press(card, '.todos-button');
    expect($(card, '.todo-sidebar')).toBeNull();
    expect(button().classList.contains('overdue')).toBe(true);
    expect(button().getAttribute('aria-label')).toBe('To-do lists, 1 overdue');
  });

  it('lets go of its observer and its input listeners when it closes, and holds nothing', async () => {
    // Lists kept off the calendar's days, whose to-dos would hold the input listeners on their own.
    const offDays = [CHORES, SHOPPING].map((entity) => ({ entity, show_in_calendar: false }));
    const card = await mount({ ...CARD, todo_lists: offDays }, home());
    await measure(card);
    const listening = () =>
      recorder.activity().listeners.filter((line) => line.includes('src/todos/checkoff.ts'));
    const observers = () =>
      recorder.activity().observers.filter((line) => line.includes('src/todos/sidebar.ts'));
    expect(observers().some((line) => line.includes('created'))).toBe(true);
    await press(card, '.todos-button');
    expect(observers().some((line) => line.includes('disconnect'))).toBe(true);
    expect(listening()).toEqual(
      expect.arrayContaining([
        expect.stringMatching(/remove keydown/),
        expect.stringMatching(/remove pointerdown/),
      ]),
    );
  });

  it('hands focus on when ◧ goes while focused, and when the sidebar does', async () => {
    const card = await mount(CARD, home());
    await measure(card);
    $(card, '.todos-button')!.focus();
    // Narrower than the sidebar fits: ◧ goes, focus to what still leads to the to-dos, the
    // switcher's To-do (backlog item 784).
    deliverWidth(card, 700);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    expect($(card, '.todos-button')).toBeNull();
    expect(card.shadowRoot!.activeElement).toBe($(card, '[data-view="todos"]'));

    // Said by nothing: the button that went was no part of the sidebar.
    expect($(card, '.todo-status')!.textContent).toBe('');

    deliverWidth(card, 1200);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    await measure(card);
    $(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] .todo-body`)!.focus();
    deliverWidth(card, 700);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    expect($(card, '.todo-sidebar')).toBeNull();
    expect(card.shadowRoot!.activeElement).toBe($(card, '[data-view="todos"]'));
    expect($(card, '.todo-status')!.textContent).toBe('Sidebar closed');
  });

  it.each([
    ['a key moved', false, [{ preventScroll: true }]],
    ['a mouse dragged', true, [{ preventScroll: true, focusVisible: false }]],
  ])('hands focus on from a divider %s as from the sidebar', async (_how, dragged, asked) => {
    const card = await mount(CARD, home());
    await measure(card);
    const divider = $(card, '.todo-resize')!;
    divider.focus();
    // What a drag marks it with, since it shows no ring then (`resize.ts`).
    if (dragged) divider.classList.add('pointer-focus');
    const focus = vi.spyOn($(card, '[data-view="todos"]')!, 'focus');
    deliverWidth(card, 700);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    expect($(card, '.todo-resize')).toBeNull();
    expect(card.shadowRoot!.activeElement).toBe($(card, '[data-view="todos"]'));
    expect(focus.mock.calls).toEqual([asked]);
    expect($(card, '.todo-status')!.textContent).toBe('Sidebar closed');
  });

  it('keeps the sidebar open on the way back from To-dos and after a reconnect', async () => {
    const card = await mount(CARD, home());
    await measure(card);
    const shown = () => $(card, '.todo-sidebar') !== null;
    expect(shown()).toBe(true);
    await press(card, '.todos-button');
    expect(shown()).toBe(false);
    await press(card, '.todos-button');
    expect(shown()).toBe(true);
    await press(card, '.view-switcher-segment[data-view="todos"]');
    expect(shown()).toBe(false);
    await press(card, '.view-switcher-segment[data-view="month"]');
    expect(shown()).toBe(true);
    card.remove();
    await settle([card]);
    document.body.appendChild(card);
    await settle([card]);
    expect(shown()).toBe(true);
  });

  it('draws its blocks as it last measured them when it is made again, never unseen', async () => {
    const card = await mount(
      { ...CARD, todo_lists: [{ entity: CHORES, label: '/local/anna.png' }, SHOPPING] },
      home(),
    );
    expect($(card, '.todo-sb.unmeasured')).not.toBeNull();
    await measure(card, { height: 400 });
    const picture = () =>
      $(card, `[data-block-key="list:${CHORES}"] .todo-head-label img`)?.getAttribute('src');
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1']);
    expect(picture()).toBe('/local/anna.png');
    // Made again on the way back from the To-dos view, then after a reconnect, and drawn in the
    // same plan before anything is measured: unmeasured, its blocks and the list's picture were
    // hidden for a frame beside a calendar already drawn (backlog item 547).
    await press(card, '.view-switcher-segment[data-view="todos"]');
    expect($(card, '.todo-sb')).toBeNull();
    await press(card, '.view-switcher-segment[data-view="month"]');
    expect($(card, '.todo-sb.unmeasured')).toBeNull();
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1']);
    expect(picture()).toBe('/local/anna.png');
    card.remove();
    await settle([card]);
    document.body.appendChild(card);
    await settle([card]);
    expect($(card, '.todo-sb.unmeasured')).toBeNull();
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1']);
    // Another card starts unmeasured: what one measured is its own.
    const other = await mount(CARD, home());
    expect($(other, '.todo-sb.unmeasured')).not.toBeNull();
  });

  it('marks the Overdue heading’s route alone, which washes in the overdue color (backlog item 756)', async () => {
    const card = await mount({ ...CARD, view: 'list', days_to_show: 7 }, home());
    await press(card, '.todo-sb-segment[data-mode="today"]');
    const routes = $$(card, '.todo-sb-head button.todo-route');
    expect(routes.length).toBeGreaterThan(1);
    expect(
      routes
        .filter((route) => route.classList.contains('todo-route-overdue'))
        .map((route) =>
          route.querySelector('.todo-list-name')!.classList.contains('todo-sb-section-overdue'),
        ),
    ).toEqual([true]);
  });

  it('takes its own first reading over the one it was made with, though keyboard focus holds it', async () => {
    const card = await mount({ ...CARD, view: 'list', days_to_show: 7 }, home());
    await press(card, '.todo-sb-segment[data-mode="today"]');
    await measure(card, { row2: 60 });
    await press(card, '.todos-button');
    expect($(card, '.todo-sb')).toBeNull();
    // Opened again, with the keyboard on its Overdue heading at once, which holds it: it is drawn
    // from the reading it last took.
    await press(card, '.todos-button');
    modality.keyboard = true;
    $(card, '.todo-sb-section-overdue')!.closest<HTMLElement>('button')!.focus();
    await settle([card]);
    expect($(card, '.todo-sb.unmeasured')).toBeNull();
    expect($(card, '.todo-sb')!.style.getPropertyValue('--todo-sb-row')).toBe('60px');
    // Its rows measure otherwise now, the dashboard having changed while it was closed: its first
    // reading of its own is planned, hold or none, and a later one waits for the hold.
    await measure(card, { row2: 72 });
    expect($(card, '.todo-sb')!.style.getPropertyValue('--todo-sb-row')).toBe('72px');
    await measure(card, { row2: 80 });
    expect($(card, '.todo-sb')!.style.getPropertyValue('--todo-sb-row')).toBe('72px');
  });

  it('holds the plan its first reading made, where that reading is the one it was made with', async () => {
    const at = home();
    const card = await mount(
      { ...CARD, view: 'list', days_to_show: 7, todos: { sidebar_min_rows: 2 } },
      at,
    );
    await press(card, '.todo-sb-segment[data-mode="today"]');
    await measure(card);
    await press(card, '.todos-button');
    await press(card, '.todos-button');
    modality.keyboard = true;
    $(card, '.todo-sb-section-overdue')!.closest<HTMLElement>('button')!.focus();
    // The same room as when it closed: its own first reading all the same, which the hold the
    // keyboard on its heading started then keeps.
    await measure(card);
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((item) => (item.uid === 'b1' ? { ...item, status: 'completed' } : item)),
    );
    await settle([card]);
    expect(drawn(card, 'today')).toEqual(['(gone b1)', 't1']);
  });
});

/**
 * A list the filter hides leaves the sidebar, its Today count and `◧`'s dot, whichever way the
 * hidden set arrives (spec §9.6, §9.7): a reload, another card, another tab, the overlay, Show all
 * and Hide all, and Reset.
 */
describe('the sidebar under the filter', () => {
  const MENU = { ...CARD, toolbar: { show: true, legend: 'menu', reset: true } };
  const toggle = async (card: Card, id: string) => {
    if (!$(card, '.legend-menu-row')) await press(card, '.legend-button');
    $(card, `:is(${filterRow(id)}) input`)!.click();
    await settle([card]);
  };

  it('leaves out a hidden list after a reload', async () => {
    const at = home();
    const card = await mount(MENU, at);
    await toggle(card, SHOPPING);
    await measure(card);
    expect(blocks(card)).toEqual([`list:${CHORES}`]);
    card.remove();
    const again = await mount(MENU, at);
    await measure(again);
    expect(blocks(again)).toEqual([`list:${CHORES}`]);
  });

  it('leaves out a list another card on the page hides', async () => {
    const at = home();
    const [first, second] = [await mount(MENU, at), await mount(MENU, at)];
    await measure(second);
    expect(blocks(second)).toEqual([`list:${CHORES}`, `list:${SHOPPING}`]);
    await toggle(first, SHOPPING);
    await settle([second]);
    expect(blocks(second)).toEqual([`list:${CHORES}`]);
  });

  it('leaves out a list another tab hides', async () => {
    const at = home();
    const card = await mount(MENU, at);
    const writer = await mount(MENU, at);
    await toggle(writer, CHORES);
    writer.remove();
    // Undo the page's own announcement, so only the other tab's write can hide anything.
    (
      card as unknown as { _calendarFilter: { hiddenCalendars: Set<string> } }
    )._calendarFilter.hiddenCalendars = new Set();
    card.requestUpdate();
    await settle([card]);
    await measure(card);
    expect(blocks(card)).toEqual([`list:${CHORES}`, `list:${SHOPPING}`]);
    window.dispatchEvent(
      new StorageEvent('storage', {
        key: CHOICES_KEY,
        newValue: localStorage.getItem(CHOICES_KEY),
        storageArea: localStorage,
      }),
    );
    await settle([card]);
    expect(blocks(card)).toEqual([`list:${SHOPPING}`]);
  });

  it('leaves out of the overlay’s sidebar a list its opener hides', async () => {
    const at = home();
    const card = await mount(MENU, at);
    await toggle(card, SHOPPING);
    let detail: { dialogParams?: Record<string, unknown> } = {};
    card.addEventListener('show-dialog', (ev) => (detail = (ev as CustomEvent).detail));
    (card as unknown as { _openOverlay(): void })._openOverlay();
    const inner = document.createElement('calendar-card-pro-dev') as Card & {
      overlayFrame?: unknown;
    };
    inner.overlayFrame = { close() {}, ...detail.dialogParams };
    inner.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...MENU });
    inner.hass = at.hass;
    document.body.appendChild(inner);
    await settle([inner]);
    deliverWidth(inner, 1200);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([inner]);
    await loaded(inner);
    await measure(inner);
    expect(blocks(inner)).toEqual([`list:${CHORES}`]);
  });

  it('follows Hide all and Show all, and comes back whole on Reset', async () => {
    const at = home();
    const card = await mount(MENU, at);
    await measure(card);
    await press(card, '.legend-button');
    await press(card, '[data-action="hide-all"]');
    expect(blocks(card)).toEqual([]);
    await press(card, '[data-action="show-all"]');
    await measure(card);
    expect(blocks(card)).toEqual([`list:${CHORES}`, `list:${SHOPPING}`]);
    await toggle(card, CHORES);
    expect(blocks(card)).toEqual([`list:${SHOPPING}`]);
    await press(card, '.reset-button');
    await measure(card);
    expect(blocks(card)).toEqual([`list:${CHORES}`, `list:${SHOPPING}`]);
  });

  it('counts the shown lists alone, in the Today segment and ◧’s dot', async () => {
    const card = await mount(MENU, home());
    await measure(card);
    expect(text($(card, '.todo-sb-segment[data-mode="today"]'))).toBe('Today 3');
    await toggle(card, CHORES);
    // Shopping holds nothing dated: Today keeps its segment, as Chores keeps dates, at no count.
    expect(text($(card, '.todo-sb-segment[data-mode="today"]'))).toBe('Today');
    await press(card, '.todos-button');
    expect($(card, '.todos-button')!.classList.contains('overdue')).toBe(false);
    await toggle(card, CHORES);
    expect($(card, '.todos-button')!.classList.contains('overdue')).toBe(true);
  });
});

describe('the sidebar’s slots and geometry', () => {
  /** Holds the sidebar with a pointer down in it. */
  const hold = (card: Card) =>
    $(card, '.todo-sb')!.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, composed: true }),
    );
  /** Lets go, and waits out the 5 s after. */
  const letGo = async (card: Card) => {
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS);
    await settle([card]);
  };

  it('keeps its line mode and row height while held, and takes the new ones on release', async () => {
    const card = await mount(CARD, home());
    await measure(card, { room: 170, due: 50 });
    const surface = () => $(card, '.todo-sb')!;
    const before = drawn(card, `list:${CHORES}`);
    hold(card);
    // 160 − 50 − 8 = 102 would take two lines a row.
    await measure(card, { room: 160, due: 50 });
    expect(surface().classList.contains('one-line')).toBe(true);
    expect(surface().style.getPropertyValue('--todo-sb-row')).toBe('44px');
    expect(drawn(card, `list:${CHORES}`)).toEqual(before);
    await letGo(card);
    expect(surface().classList.contains('two-line')).toBe(true);
    expect(surface().style.getPropertyValue('--todo-sb-row')).toBe('60px');
  });

  /** What the sidebar's fit wrote: each growth (backlog item 605), and no end for its panel. */
  const fitOf = (card: Card) => {
    const style = $(card, '.todo-sb')!.style;
    return Object.fromEntries(
      ['give-row', 'give-head', 'give-gap', 'give-foot', 'panel-end'].map((name) => [
        name,
        style.getPropertyValue(`--todo-sb-${name}`),
      ]),
    );
  };
  const FEW = { chores: CHORE_ITEMS.slice(4, 6), shopping: SHOPPING_ITEMS.slice(0, 1) };

  it('grows a short sidebar’s rows, headers and gaps in full, and runs its panel to the foot', async () => {
    const card = await mount(CARD, home(), 1200, FEW);
    // 2 headers of 45 and 3 rows of 44 use 222 of 600 px: 378 left, 26 of it growth in full.
    await measure(card, { height: 600 });
    expect([drawn(card, `list:${CHORES}`), drawn(card, `list:${SHOPPING}`)]).toEqual([
      ['w1', 'b1'],
      ['milk'],
    ]);
    expect(fitOf(card)).toEqual({
      'give-row': '2px',
      'give-head': '4px',
      'give-gap': '4px',
      'give-foot': '2px',
      'panel-end': '',
    });
    expect($(card, '.todo-sb')!.classList.contains('todo-sb-ease')).toBe(false);
  });

  it('shares a cut sidebar’s spare room, its "+N more" lines counted, and keeps its panel full', async () => {
    const card = await mount(CARD, home());
    // 2 headers of 45, 6 rows of 44 and 2 lines of 28 use 410 of 437 px: 26 to share out.
    await measure(card, { height: 437 });
    expect([drawn(card, `list:${CHORES}`).length, drawn(card, `list:${SHOPPING}`).length]).toEqual([
      3, 3,
    ]);
    expect($$(card, '.todo-sb-scroll > .todo-sb-block .todo-sb-more')).toHaveLength(2);
    // Rounding leaves 6 px. Keep the 4 px formerly given to the blocks below the last block.
    expect(fitOf(card)).toEqual({
      'give-row': '1px',
      'give-head': '3px',
      'give-gap': '3px',
      'give-foot': '1px',
      'panel-end': '',
    });
    expect($(card, '.todo-sb')!.style.getPropertyValue('--todo-sb-fit-tail')).toBe('4px');
    expect(declared('.todo-sb-scroll > .todo-sb-block:last-child')['margin-block-end']).toContain(
      'var(--todo-sb-fit-tail, 0px)',
    );
  });

  it('grows the two-line rows by their own growth, and a row the author sized not at all', async () => {
    const card = await mount({ ...CARD, todos: { sidebar_mode: 'today' } }, home(), 1200, FEW);
    await measure(card, { height: 600 });
    expect(fitOf(card)['give-row']).toBe('4px');
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      ...CARD,
      todos: { sidebar_mode: 'today', sidebar_row_height: '2.5em' },
    });
    await settle([card]);
    await measure(card, { height: 601 });
    expect(fitOf(card)).toMatchObject({ 'give-row': '', 'give-head': '4px' });
  });

  it('grows compact’s parts by compact’s growth, under its class', async () => {
    const card = await mount({ ...CARD, todos: { sidebar_density: 'compact' } }, home(), 1200, FEW);
    await measure(card, { height: 600 });
    expect($(card, '.todo-sb')!.classList.contains('density-compact')).toBe(true);
    expect(fitOf(card)).toMatchObject({
      'give-row': '2px',
      'give-head': '2px',
      'give-gap': '2px',
      'give-foot': '2px',
    });
  });

  /** Every declaration of one exact selector outside any at-rule, by property. */
  const declared = (selector: string) =>
    Object.fromEntries(
      declarations(todoStyles(css).cssText)
        .filter((decl) => !decl.at.length && decl.selectors.includes(selector))
        .map((decl) => [decl.property, decl.value]),
    );

  it('sizes each density by value: Default pads its cards and names lists at 15px, Compact sits on the same card unpadded', () => {
    // Backlog item 623: Default keeps each list's content 4px in from its card's sides and top and
    // 6px under its last row, its names at 15px, its rows from 32px; Compact keeps Default's card,
    // its pictures, insets, icons and corners, without that padding, its names at 13.5px and its
    // rows from 28px. Pinned whole, so a part added to either, or dropped, is a deliberate edit.
    expect(declared('.todo-sb.todo-surface')).toEqual({
      '--todo-sb-tab-size': '13px',
      '--todo-sb-tab-height': '32px',
      '--todo-sb-tab-gap': '10px',
      '--todo-sb-tab-inset': '10px',
      '--todo-sb-tab-after': '4px',
      '--todo-sb-inset': '6px',
      '--todo-sb-gap': '6px',
      '--todo-sb-pad-inline': '4px',
      '--todo-sb-pad-top': '4px',
      '--todo-sb-foot': '6px',
      '--todo-sb-radius': '10px',
      '--todo-sb-head': '32px',
      '--todo-sb-tile': '26px',
      '--todo-sb-name-size': '15px',
      '--todo-sb-title-size': 'max(12px, calc(var(--calendar-card-font-size-event, 14px) - 1px))',
      '--todo-sb-meta-size': 'max(11px, calc(var(--calendar-card-font-size-time, 12px) - 1px))',
      '--todo-sb-title-leading': '1.28',
      '--todo-sb-meta-leading': '1.25',
      '--todo-sb-one': 'max(24px, var(--todo-sb-row-height, 32px))',
      '--todo-sb-two-step': '6px',
      '--todo-sb-status': '34px',
      '--todo-sb-more': '28px',
      '--todo-sb-chevron': '16px',
      '--todo-sb-add-icon': '18px',
      '--todo-sb-check-inset': '2px',
      '--todo-sb-meta-mark': '12px',
      '--todo-axis': '18px',
      '--todo-lead': '34px',
      '--todo-edge': '10px',
      '--todo-mark': '20px',
      '--todo-mark-dot': '10px',
    });
    expect(declared('.todo-sb.todo-surface.density-compact')).toEqual({
      '--todo-sb-tab-size': '12px',
      '--todo-sb-tab-height': '28px',
      '--todo-sb-tab-gap': '8px',
      '--todo-sb-tab-after': '2px',
      '--todo-sb-pad-inline': '0px',
      '--todo-sb-pad-top': '0px',
      '--todo-sb-foot': '2px',
      '--todo-sb-tile': '24px',
      '--todo-sb-name-size': '13.5px',
      '--todo-sb-title-size': 'max(12.5px, calc(var(--calendar-card-font-size-event, 14px) * 0.9))',
      '--todo-sb-meta-size': 'max(11px, calc(var(--calendar-card-font-size-time, 12px) * 0.9))',
      '--todo-sb-title-leading': '1.2',
      '--todo-sb-meta-leading': '1.15',
      '--todo-sb-one': 'max(24px, var(--todo-sb-row-height, 28px))',
      '--todo-sb-two-step': '4px',
    });
  });

  it('makes only the headers, Add and mode tabs 44px under a finger, not "+N more"', () => {
    const coarse = declarations(todoStyles(css).cssText)
      .filter(
        (decl) =>
          decl.at.join() === '@media (pointer: coarse)' &&
          decl.selectors.some((x) => x.startsWith('.todo-sb.todo-surface')),
      )
      .map((decl) => [decl.selectors.join(), decl.property, decl.value]);
    const both = '.todo-sb.todo-surface,.todo-sb.todo-surface.density-compact';
    expect(coarse).toEqual([
      [both, '--todo-sb-tab-height', '44px'],
      [both, '--todo-sb-head', '44px'],
    ]);
    // A short word such as Lists is widened to it too, by a rule that outweighs the plain one after.
    const wide = declarations(todoStyles(css).cssText).filter(
      (decl) =>
        decl.property === 'min-inline-size' &&
        decl.selectors.some((x) => x.endsWith('.todo-sb-segment')),
    );
    expect(wide.map((decl) => [decl.at.join(), decl.selectors.join(), decl.value])).toEqual([
      ['@media (pointer: coarse)', '.todo-sb-mode > .todo-sb-segment', '44px'],
      ['', '.todo-sb-segment', '36px'],
    ]);
    // A mouse keeps each density's own sizes, pinned above.
    expect(declared('.todo-sb.todo-surface')['--todo-sb-head']).toBe('32px');
    expect(declared('.todo-sb-more')).toMatchObject({
      'inline-size': 'max-content',
      'block-size': 'var(--todo-sb-more-target)',
      'margin-block': 'max(0px, calc((var(--todo-sb-more) - var(--todo-sb-more-target)) / 2))',
    });
    expect(declared('.todo-sb-probes .todo-sb-more')).toMatchObject({
      'block-size': 'max(var(--todo-sb-more), var(--todo-sb-more-target))',
      'margin-block': '0',
    });
  });

  it('pads a list’s card where it is drawn and where the fill measures it, and names it at its density’s size', async () => {
    for (const [density, name] of [
      ['default', '15px'],
      ['compact', '13.5px'],
    ] as const) {
      const card = await mount({ ...CARD, todos: { sidebar_density: density } }, home());
      await measure(card);
      const drawnBlock = $(card, `.todo-sb-scroll > [data-block-key="list:${CHORES}"]`)!;
      const headProbe = $(card, '[data-measure="head"] > .todo-sb-block')!;
      const rowProbe = $(card, '[data-measure="row"]')!.closest('.todo-sb-block')!;
      // The drawn card and both probes take the padding at its sides, so the probes' rows are
      // measured at the drawn rows' width; the header's probe holds the top and the foot, so the
      // fill counts them in every block it draws.
      for (const block of [drawnBlock, headProbe, rowProbe]) {
        expect(winning(block, 'padding-inline'), density).toBe('var(--todo-sb-pad-inline)');
        expect(winning(block, 'padding-block-start'), density).toBe('var(--todo-sb-pad-top)');
      }
      const headerCount = drawnBlock.querySelector('.todo-sb-head .todo-counts')!;
      const measuredCount = headProbe.querySelector('.todo-sb-head .todo-counts');
      expect(measuredCount?.textContent?.trim()).toBe('1');
      expect(winning(measuredCount!, 'font-size')).toBe(winning(headerCount, 'font-size'));
      expect(winning(headProbe, 'padding-block-end'), density).toBe('var(--todo-sb-foot)');
      expect(winning(drawnBlock, 'padding-block-end'), density).toBe(
        'calc(var(--todo-sb-foot) + var(--todo-sb-give-foot, 0px))',
      );
      expect(drawnFontSize($(card, '.todo-sb-scroll .todo-sb-heading')!), density).toBe(name);
      card.remove();
    }
  });

  it('keeps its fit while held, takes the new one on release, and eases only what the lists changed', async () => {
    const at = home();
    const card = await mount(CARD, at, 1200, FEW);
    // The 63 px left after two headers and three rows exceeds the growth budget.
    await measure(card, { height: 286 });
    const first = {
      'give-row': '2px',
      'give-head': '4px',
      'give-gap': '4px',
      'give-foot': '2px',
    };
    expect(fitOf(card)).toEqual({ ...first, 'panel-end': '' });
    hold(card);
    at.fake.push(SHOPPING, SHOPPING_ITEMS.slice(0, 2));
    await settle([card]);
    expect(fitOf(card)).toEqual({ ...first, 'panel-end': '' });
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(16);
    await settle([card]);
    // One row more takes 44 px, leaving 19 px to share over 28 px of growth.
    expect(fitOf(card)).toEqual({
      'give-row': '1px',
      'give-head': '2px',
      'give-gap': '2px',
      'give-foot': '1px',
      'panel-end': '',
    });
    expect($(card, '.todo-sb')!.classList.contains('todo-sb-ease')).toBe(true);
    // A new size is a new measurement, drawn without easing once the quiet window ends.
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS);
    await measure(card, { height: 360 });
    expect(fitOf(card)).toEqual({ ...first, 'panel-end': '' });
    expect($(card, '.todo-sb')!.classList.contains('todo-sb-ease')).toBe(false);
  });

  it('grows only the blocks and rows it draws, never the probes the fill counts with', () => {
    const card = document.createElement('div');
    card.innerHTML = `<div class="todo-surface todo-sb one-line"><div class="todo-sb-scroll">
      <section class="todo-sb-block"><div class="todo-sb-head"></div>
        <div class="todo-rows"><div class="todo-row"><button class="todo-body"></button></div></div>
      </section>
      <div class="todo-sb-probes"><div class="todo-sb-measure" data-measure="head"><section
        class="todo-sb-block"><div class="todo-sb-head"></div></section></div><div
        class="todo-sb-block"><div class="todo-row todo-sb-one" data-measure="row"><button
        class="todo-body"></button></div><div class="todo-sb-status" data-measure="status"></div>
        <button class="todo-sb-more" data-measure="more"></button></div></div>
    </div></div>`;
    const growing = styleRules().filter((rule) => rule.body.includes('--todo-sb-give-'));
    const probes = [...card.querySelectorAll('.todo-sb-probes, .todo-sb-probes *')];
    const drawnParts = [
      ...card.querySelectorAll(
        '.todo-sb-scroll > .todo-sb-block, .todo-sb-scroll > .todo-sb-block > .todo-sb-head, .todo-rows > .todo-row, .todo-rows > .todo-row > .todo-body',
      ),
    ];
    expect(probes.length).toBeGreaterThan(6);
    expect(growing.length).toBeGreaterThanOrEqual(4);
    for (const rule of growing)
      for (const probe of probes) expect(probe.matches(rule.selector), rule.selector).toBe(false);
    // And every part drawn is reached by one.
    for (const part of drawnParts)
      expect(
        growing.some((rule) => part.matches(rule.selector)),
        part.className,
      ).toBe(true);
  });

  it('keeps a leaving row’s drawn height in its placeholder', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card);
    const row = $(card, `[data-key="${CSS.escape(key(CHORES, 'w1'))}"]`)!;
    row.getBoundingClientRect = () => ({ height: 71 }) as DOMRect;
    hold(card);
    at.fake.push(
      CHORES,
      CHORE_ITEMS.filter((item) => item.uid !== 'w1'),
    );
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)[0]).toBe('(gone w1)');
    expect($(card, '.todo-sb-placeholder')!.getAttribute('style')).toBe('block-size:71px');
    // Drawn again while held, it keeps that height.
    card.requestUpdate();
    await settle([card]);
    expect($(card, '.todo-sb-placeholder')!.getAttribute('style')).toBe('block-size:71px');
  });

  it('leaves a placeholder for a to-do completed elsewhere while held, not a live row', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card);
    hold(card);
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((item) => (item.uid === 't1' ? { ...item, status: 'completed' } : item)),
    );
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', '(gone t1)']);
    expect($(card, `.todo-sidebar [data-key="${CSS.escape(key(CHORES, 't1'))}"]`)).toBeNull();
  });

  it('cancels a pending reading by the frame API alone, never a timer of that number', async () => {
    const card = await mount(CARD, home());
    await measure(card);
    const pending = 4242;
    const frame = vi.fn(() => pending);
    const cancelFrame = vi.fn();
    window.requestAnimationFrame = frame;
    window.cancelAnimationFrame = cancelFrame;
    const clear = vi.spyOn(globalThis, 'clearTimeout');
    deliverWidth($(card, '.todo-sb')!, 330, 520);
    expect(frame).toHaveBeenCalled();
    await press(card, '.todos-button');
    expect($(card, '.todo-sb')).toBeNull();
    expect(cancelFrame).toHaveBeenCalledWith(pending);
    expect(clear).not.toHaveBeenCalledWith(pending);
    clear.mockRestore();
  });

  it('follows a new sidebar_mode while the device has chosen none', async () => {
    localStorage.clear();
    const card = await mount(CARD, home());
    await measure(card);
    expect(text($(card, '.todo-sb-segment[aria-pressed="true"]'))).toBe('Lists');
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      ...CARD,
      todos: { sidebar_mode: 'today' },
    });
    await settle([card]);
    await measure(card);
    expect(text($(card, '.todo-sb-segment[aria-pressed="true"]'))).toMatch(/^Today/);
  });

  it('keeps date-only and timed to-dos in order when a due time passes', async () => {
    vi.setSystemTime(new Date('2026-11-20T08:59:00Z'));
    const card = await mount(CARD, home(), 1200, {
      chores: [
        pushed('a', 'Bins out', { due: '2026-11-20' }),
        pushed('b', 'Call the plumber', { due: '2026-11-20T09:00:00Z' }),
        pushed('c', 'Water the plants', { due: '2026-11-19' }),
      ],
    });
    await measure(card);
    expect(drawn(card, `list:${CHORES}`)).toEqual(['c', 'a', 'b']);

    await vi.advanceTimersByTimeAsync(60_000);
    await measure(card);

    expect(text($(card, `[data-block-key="list:${CHORES}"]`))).toContain('9:00 has passed');
    expect(drawn(card, `list:${CHORES}`)).toEqual(['c', 'a', 'b']);
  });

  it('sets every count beside a heading or a label smaller than it, in regular weight', async () => {
    const card = await mount(CARD, home());
    await measure(card, { height: 600 });
    /** A count's winning size, weight and color. */
    const look = (element: Element | null) => {
      expect(element).not.toBeNull();
      return ['font-size', 'font-weight', 'color'].map((property) => winning(element!, property));
    };
    const secondary = ['0.75em', '400', 'var(--secondary-text-color)'];
    const overdue = ['0.75em', '400', 'var(--calendar-card-todo-overdue, var(--todo-overdue-ink))'];
    // The sidebar's Today segment.
    expect(look($(card, '.todo-sb-segment[data-mode="today"] .todo-count'))).toEqual(secondary);
    // The dot between a list's counts takes its count's ink, here and on the rail (627).
    const meta = 'var(--todo-sb-meta-color, var(--secondary-text-color))';
    const sep = `[data-block-key="list:${CHORES}"] .todo-sb-head .todo-count-sep`;
    expect(winning($(card, sep)!, 'color')).toBe(meta);
    // All's list cards.
    await press(card, '.view-switcher-segment[data-view="todos"]');
    expect(winning($(card, '.todo-rail-row .todo-count-sep')!, 'color')).toBe(meta);
    await press(card, '.todo-tile[data-at="all"]');
    // There the counts take their size from .todo-counts, as the sidebar headers' do, and set
    // none of their own, which would compound to 0.56em.
    const head = `.todo-card-head`;
    expect(winning($(card, `${head} .todo-counts`)!, 'font-size')).toBe('0.75em');
    expect(winning($(card, `${head} .todo-counts`)!, 'font-weight')).toBe('400');
    expect(look($(card, `${head} .todo-count`))).toEqual([undefined, ...secondary.slice(1)]);
    expect(look($(card, `${head} .todo-badge`))).toEqual([undefined, undefined, overdue[2]]);
    // The dot between them takes the count's ink, not the heading's (backlog item 627).
    expect(look($(card, `${head} .todo-count-sep`))).toEqual([undefined, ...secondary.slice(1)]);
    // A list's Completed fold.
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    expect(look($(card, '.todo-fold .todo-count'))).toEqual(secondary);
  });

  it('draws a list header as J: the title and chevron one button, then its counts and +', async () => {
    const card = await mount(CARD, home());
    await measure(card, { height: 600 });
    const shape = (head: Element) => {
      const route = head.querySelector('h3 > .todo-route')!;
      return {
        route: [...route.children].map((child) => child.classList[child.classList.length - 1]),
        after: [...head.querySelector('h3')!.children].slice(1).map((child) => child.className),
        add: head.lastElementChild?.className,
      };
    };
    const head = $(card, `[data-block-key="list:${CHORES}"] .todo-sb-head`)!;
    expect(shape(head)).toEqual({
      route: ['todo-dot', 'todo-list-heading', 'todo-list-heading'],
      after: ['todo-counts'],
      add: 'todo-add-to',
    });
    expect(winning(head.querySelector('h3 > .todo-counts')!, 'margin-inline-start')).toBe('auto');
    expect(winning(head.querySelector('h3 > .todo-route')!, 'flex')).toBe('0 1 auto');
    // The board's cards draw the same header, a zero count drawing nothing, and no +: a list adds
    // in its card's add row (backlog item 848).
    await press(card, '.view-switcher-segment[data-view="todos"]');
    await press(card, '.todo-tile[data-at="all"]');
    const board = $(card, `.todo-board-card .todo-card-head`)!;
    const route = board.querySelector('h3 > .todo-route')!;
    expect(route.querySelector('.todo-badge, .todo-count')).toBeNull();
    expect(route.lastElementChild?.classList.contains('todo-chevron')).toBe(true);
    const counts = board.querySelector('h3 > .todo-counts')!;
    expect(counts.previousElementSibling).toBe(route);
    expect(counts.getAttribute('aria-hidden')).toBe('true');
    expect([...counts.children].map((child) => child.className)).toEqual([
      'todo-badge',
      'todo-count-sep',
      'todo-count',
    ]);
    expect(board.lastElementChild?.className).toBe('todo-card-heading');
    expect(board.querySelector('.todo-add-to')).toBeNull();
    // The counts sit at the inline end, the title shrinking to its words, here and in the sidebar.
    expect(winning(counts, 'margin-inline-start')).toBe('auto');
    expect(winning(route, 'flex')).toBe('0 1 auto');
    const empty = await mount(CARD, home(), 1200, { shopping: [] });
    await press(empty, '.view-switcher-segment[data-view="todos"]');
    await press(empty, '.todo-tile[data-at="all"]');
    const cards = [
      ...empty.shadowRoot!.querySelectorAll<HTMLElement>('.todo-board-card .todo-card-head'),
    ];
    expect(cards.map((each) => !!each.querySelector('.todo-counts'))).toEqual([true, false]);
  });

  it('paints J’s controls nothing at rest, a fill on hover where there is hover and on press', () => {
    const rules = rulesIn();
    const controls = {
      'sidebar title': { element: '.todo-sb-head button.todo-route', paint: '::before' },
      'board title': { element: '.todo-card-head button.todo-route', paint: '::before' },
      'Completed fold': { element: '.todo-fold', paint: '::before' },
      'sidebar +': { element: '.todo-sb-head .todo-add-to', paint: '::before' },
    };
    const fills = (selector: string) =>
      rules.filter(
        (rule) => rule.selector === selector && /(^|;)\s*background(-color)?:/.test(rule.body),
      );
    for (const [name, { element, paint }] of Object.entries(controls)) {
      // Nothing at rest.
      expect(
        fills(`${element}${paint}`).filter((rule) => !/transparent|none/.test(rule.body)),
        name,
      ).toEqual([]);
      // Hover only where the pointer can hover; pressed everywhere.
      const hover = fills(`${element}:hover${paint}`);
      expect(hover.length, name).toBeGreaterThan(0);
      expect(
        hover.every((rule) => rule.media.includes('(hover: hover)')),
        name,
      ).toBe(true);
      const pressed = fills(`${element}:active${paint}`);
      expect(pressed.length, name).toBeGreaterThan(0);
      expect(
        pressed.some((rule) => !rule.media.includes('(hover')),
        name,
      ).toBe(true);
      // A focus ring that hugs the painted shape.
      const ring = rules.filter(
        (rule) =>
          rule.selector === `${element}:focus-visible${paint}` && /outline-offset/.test(rule.body),
      );
      expect(ring.length, name).toBeGreaterThan(0);
    }
    // The +'s 36 px target leaves the counts uncovered: no rule pulls it over them.
    for (const element of ['.todo-sb-head .todo-add-to']) {
      const own = rules.filter((rule) => rule.selector === element);
      expect(own.map((rule) => rule.body).join(';'), element).toMatch(/inline-size:\s*36px/);
      expect(own.map((rule) => rule.body).join(';'), element).not.toMatch(
        /margin-inline-start:\s*-/,
      );
    }
    // The pill paints under the title and the fold, 26 px tall, the fold no wider than its words.
    const pill = rules.find((rule) => rule.selector === '.todo-sb-head button.todo-route::before');
    expect(pill?.body).toMatch(/inset-block:\s*9px/);
    expect(
      rules.some(
        (rule) => rule.selector === '.todo-fold' && /align-self:\s*flex-start/.test(rule.body),
      ),
    ).toBe(true);
    // The fold starts at its pane's edge: its pill sits 4 px in, so the ring outside it shows.
    const fold = rules.filter(
      (rule) => rule.selector === '.todo-fold::before' && /inset-inline/.test(rule.body),
    );
    expect(fold[fold.length - 1]?.body).toMatch(/inset-inline:\s*4px/);
    // Forced colors keep a pressed state, which the fills lose there.
    expect(
      rules.some(
        (rule) =>
          rule.media.includes('forced-colors') &&
          rule.selector === '.todo-sb-head .todo-add-to:active::before' &&
          /outline/.test(rule.body),
      ),
    ).toBe(true);
  });

  it('keeps a header’s overdue badge and tag whole beside a long name, here and on the board', async () => {
    // Chores has an overdue to-do; Shopping only takes new ones, so it reads "Add only".
    const lists = {
      ...LISTS,
      [SHOPPING]: { state: '5', attributes: { supported_features: 1, friendly_name: 'Shopping' } },
    };
    const card = await mount(CARD, home({ lists }));
    await measure(card);
    const whole = (element: Element) => {
      const rules = styleRules().filter((rule) => element.matches(rule.selector));
      return {
        flex: rules.some((rule) => /(^|[;\s])flex:\s*none\b/.test(rule.body)),
        nowrap: rules.some((rule) => /white-space:\s*nowrap\b/.test(rule.body)),
      };
    };
    const parts = (head: string) => $$(card, `${head} .todo-badge, ${head} .todo-tag`);
    for (const head of ['.todo-sb-head', '.todo-card-head']) {
      if (head === '.todo-card-head')
        await press(card, '.view-switcher-segment[data-view="todos"]');
      const found = parts(head);
      expect(found.map((part) => part.className).sort(), head).toEqual(['todo-badge', 'todo-tag']);
      for (const part of found) {
        // The sidebar's counts keep together as one run of chips.
        const kept = part.closest('.todo-counts') ?? part;
        expect(whole(kept), `${head} ${part.className}`).toEqual({ flex: true, nowrap: true });
      }
    }
  });

  it('sets its type, and the To-dos view’s, in the card’s own sizes, never a layout’s', async () => {
    // Grid draws its events at 11 px here; the to-do regions keep the card's own 16 px and 13 px.
    const card = await mount(
      {
        ...CARD,
        view: 'grid',
        event_font_size: '16px',
        time_font_size: '13px',
        time_grid: { event_font_size: '11px' },
      },
      home(),
    );
    const size = (selector: string, property: string) =>
      $(card, selector)?.style.getPropertyValue(`--calendar-card-font-size-${property}`);
    expect(size('ha-card', 'event')).toBe('11px');
    expect(size('.todo-sidebar', 'event')).toBe('16px');
    expect(size('.todo-sidebar', 'time')).toBe('13px');
    await press(card, '.view-switcher-segment[data-view="todos"]');
    expect(size('.todo-view', 'event')).toBe('16px');
    expect(size('.todo-view', 'time')).toBe('13px');
    // A CSS-wide keyword reaches for what the host inherits, as ha-card's does in List, rather
    // than for Grid's value on ha-card.
    const keyword = await mount({ ...CARD, view: 'grid', event_font_size: 'inherit' }, home());
    expect(
      keyword
        .shadowRoot!.querySelector<HTMLElement>('.todo-sidebar')!
        .style.getPropertyValue('--calendar-card-font-size-event'),
    ).toBe('var(--todo-host-font-size-event)');
    const host = styleRules().filter((rule) => rule.selector === ':host');
    expect(host.map((rule) => rule.body).join(';')).toMatch(
      /--todo-host-font-size-event:\s*var\(--calendar-card-font-size-event\)/,
    );
  });

  it('draws a header’s chevron in its title’s ink, and its counts as chips nothing presses', async () => {
    const card = await mount(CARD, home());
    await measure(card, { height: 600 });
    const head = `[data-block-key="list:${CHORES}"] .todo-sb-head`;
    const chevron = $(card, `${head} .todo-chevron`)!;
    const route = $(card, `${head} .todo-route`)!;
    // The chevron follows the name, and takes its ink from the list's color as the name does.
    expect(chevron.previousElementSibling?.classList.contains('todo-list-name')).toBe(true);
    expect(chevron.classList.contains('todo-list-heading')).toBe(true);
    expect(route.getAttribute('style')).toContain('--calendar-card-todo-ring:');
    // Its "+" passes the same ring on, so its pointer and press wash in the list's color (754).
    const add = $(card, `${head} .todo-add-to`)!;
    expect(add.getAttribute('style')).toContain('--calendar-card-todo-ring:');
    expect(add.getAttribute('style')).toBe(route.getAttribute('style'));
    const declared = (element: Element, property: string) =>
      styleRules()
        .filter((rule) => element.matches(rule.selector))
        .flatMap((rule) =>
          [...rule.body.matchAll(new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`, 'g'))].map(
            ([, value]) => value.trim(),
          ),
        );
    // The author's list name color where one is set (backlog item 605), else the list's ink.
    expect(winning(chevron, 'color')).toBe('var(--todo-sb-name-color, var(--todo-heading-ink))');
    expect(winning(chevron, 'color')).toBe(winning($(card, `${head} .todo-list-name`)!, 'color'));
    // A Today heading's word takes its section's ink, Overdue the overdue ink and Today a
    // heading ink of the primary color, and its chevron the same; Coming Up reads in the text's.
    await press(card, '.todo-sb-segment[data-mode="today"]');
    await measure(card, { height: 600 });
    const inks = {
      overdue: 'var(--calendar-card-todo-overdue, var(--todo-overdue-ink))',
      today: 'var(--todo-heading-ink)',
    };
    for (const [section, ink] of Object.entries(inks)) {
      const at = `[data-block-key="${section}"] .todo-sb-head`;
      expect(winning($(card, `${at} .todo-list-name`)!, 'color'), section).toBe(ink);
      expect(winning($(card, `${at} .todo-chevron`)!, 'color'), section).toBe(ink);
    }
    // Today's heading ink is defined where it is read: both carry .todo-list-heading.
    for (const part of ['.todo-list-name', '.todo-chevron']) {
      expect(
        $(card, `[data-block-key="today"] .todo-sb-head ${part}`)?.classList.contains(
          'todo-list-heading',
        ),
        part,
      ).toBe(true);
    }
    // In forced colors a word takes the system's text color, so its chevron gives up its ink too.
    for (const section of ['overdue', 'today']) {
      const chevron = $(card, `[data-block-key="${section}"] .todo-sb-head .todo-chevron`)!;
      const forced = styleRules('forced').filter((rule) => chevron.matches(rule.selector));
      expect(
        forced.map((rule) => /color:\s*inherit/.test(rule.body)),
        section,
      ).toContain(true);
    }
    const coming = '[data-block-key="coming"] .todo-sb-head';
    expect($(card, `${coming} .todo-list-name`)?.classList.contains('todo-list-heading')).toBe(
      false,
    );
    expect(winning($(card, `${coming} .todo-chevron`)!, 'color')).toBe('inherit');
    await press(card, '.todo-sb-segment[data-mode="lists"]');
    await measure(card, { height: 600 });
    // Shopping holds nothing overdue: one chip, never an empty one.
    const chips = (block: string) =>
      $$(card, `[data-block-key="${block}"] .todo-counts > *`).map((chip) => chip.className);
    expect(chips(`list:${CHORES}`)).toEqual(['todo-badge', 'todo-count-sep', 'todo-count']);
    expect(chips(`list:${SHOPPING}`)).toEqual(['todo-count']);
    // No chip is a button or sits in one, and none takes a pointer.
    const counts = $(card, `${head} .todo-counts`)!;
    expect(counts.closest('button')).toBeNull();
    expect(counts.querySelector('button')).toBeNull();
    expect(declared(counts, 'cursor')).toEqual(['default']);
    expect(
      styleRules().filter(
        (rule) =>
          /:hover/.test(rule.selector) && /todo-counts|todo-badge|todo-count/.test(rule.selector),
      ),
    ).toEqual([]);
    // A list with nothing open draws no chips at all.
    const empty = await mount(CARD, home(), 1200, {
      chores: [pushed('c1', 'Clean the windows', { status: 'completed' })],
    });
    await measure(empty, { height: 600 });
    expect($(empty, `[data-block-key="list:${CHORES}"] .todo-counts`)).toBeNull();
  });

  it('measures its row probes inside a block’s padding, as its rows sit', async () => {
    const card = await mount(CARD, home());
    await measure(card);
    for (const probe of ['row', 'row2', 'status', 'room']) {
      expect($(card, `[data-measure="${probe}"]`)!.closest('.todo-sb-block'), probe).not.toBeNull();
    }
  });

  it('checks a to-do off from anywhere in its 44 px check cell', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card);
    const cell = $(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] .todo-check`)!;
    cell.click();
    await settle([card]);
    expect(
      $<HTMLInputElement>(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] input`)?.checked,
    ).toBe(true);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      { item: 'b1', status: 'completed' },
    ]);
  });
});

describe('the sidebar’s text and spacing options (backlog item 605)', () => {
  const STYLED = {
    sidebar_list_name_font_size: '1.1em',
    sidebar_list_name_color: 'var(--primary-color)',
    sidebar_todo_font_size: '0.95rem',
    sidebar_todo_color: '#336699',
    sidebar_secondary_font_size: '0.8em',
    sidebar_secondary_color: 'rgb(90, 90, 90)',
    sidebar_row_height: '2.25em',
  };
  const PROPERTIES = [
    '--todo-sb-name-size',
    '--todo-sb-name-color',
    '--todo-sb-title-size',
    '--todo-sb-title-color',
    '--todo-sb-meta-size',
    '--todo-sb-meta-color',
    '--todo-sb-row-height',
  ];
  const set = (element: HTMLElement) =>
    PROPERTIES.map((name) => element.style.getPropertyValue(name));

  it('sets nothing of its own where no option is written, so the density stands', async () => {
    const card = await mount(CARD, home());
    await measure(card);
    expect(set($(card, '.todo-sb')!)).toEqual(['', '', '', '', '', '', '']);
    await press(card, '[data-view="todos"]');
    expect(set($(card, '#todo-rail')!)).toEqual(['', '', '', '', '', '', '']);
    expect($(card, '#todo-rail')!.className).toBe('todo-rail');
  });

  it('sets each option written, in any unit, on the sidebar and on the To-dos view’s rail', async () => {
    const card = await mount({ ...CARD, todos: { ...STYLED, sidebar_density: 'compact' } }, home());
    await measure(card);
    expect(set($(card, '.todo-sb')!)).toEqual(Object.values(STYLED));
    // Where the stylesheet reads each: a list's name, an open to-do's title, its meta.
    const block = `[data-block-key="list:${CHORES}"]`;
    const name = $(card, `${block} .todo-list-name`)!;
    expect(winning(name, 'color')).toBe('var(--todo-sb-name-color, var(--todo-heading-ink))');
    const row = $(card, `${block} .todo-rows > .todo-row`)!;
    expect(winning(row.querySelector('.todo-title')!, 'font-size')).toBe(
      'var(--todo-sb-title-size)',
    );
    expect(winning(row.querySelector('.todo-title')!, 'color')).toBe(
      'var(--todo-sb-title-color, var(--primary-text-color))',
    );
    expect(winning(row.querySelector('.todo-meta')!, 'font-size')).toBe('var(--todo-sb-meta-size)');
    await press(card, '[data-view="todos"]');
    const rail = $(card, '#todo-rail')!;
    expect(rail.className).toBe('todo-rail density-compact');
    expect(set(rail)).toEqual(Object.values(STYLED));
    const railRow = $(card, '#todo-rail .todo-rail-row')!;
    expect(winning(railRow, 'font-size')).toBe('var(--todo-sb-name-size)');
  });

  it.each([
    [undefined, true],
    ['12px', true],
    [' 0.85em ', true],
    ['85%', true],
    ['14px !important', true],
    ['calc(1em + 2px)', true],
    ['clamp(12px, 2vw, 16px)', true],
    ['small', false],
    ['LARGE', false],
    ['smaller', false],
    ['math', false],
    ['inherit', false],
    ['initial', false],
    ['var(--theme-size)', false],
    ['calc(var(--theme-size) * 1.1)', false],
    ['env(titlebar-area-height)', false],
    ['14', false],
    [14, false],
  ])('steps the card’s font size %j: %s', (size, steps) => {
    expect(stepsFontSize(size)).toBe(steps);
  });

  /** What each kind of sidebar text draws at, by where it is. */
  const drawnSizes = async (card: Card) => {
    const block = `[data-block-key="list:${CHORES}"]`;
    const lists = {
      title: drawnFontSize($(card, `${block} .todo-rows > .todo-row .todo-title`)!),
      ring: drawnFontSize($(card, `${block} .todo-rows > .todo-row .todo-check`)!),
      due: drawnFontSize($(card, `${block} .todo-rows > .todo-row .todo-meta`)!),
      more: drawnFontSize($(card, `${block} .todo-sb-more`)!),
      counts: drawnFontSize($(card, `${block} .todo-sb-head .todo-count`)!),
    };
    await press(card, '.todo-sb-segment[data-mode="today"]');
    await measure(card, { height: 300 });
    const today = drawnFontSize($(card, '.todo-sb-scroll .todo-rows > .todo-row .todo-meta')!);
    await press(card, '[data-view="todos"]');
    const rail = drawnFontSize($(card, '#todo-rail .todo-rail-row .todo-count')!);
    return { ...lists, today, rail };
  };

  it('draws the secondary text at a keyword time size as it is, beside a keyword event size', async () => {
    const card = await mount(
      { ...CARD, event_font_size: 'large', time_font_size: 'small' },
      home(),
    );
    await measure(card, { height: 300 });
    expect(await drawnSizes(card)).toEqual({
      title: 'large',
      ring: 'large',
      due: 'small',
      more: 'small',
      counts: 'small',
      today: 'small',
      rail: 'small',
    });
  });

  it('steps a length time size by its density, and leaves an author’s size as written', async () => {
    const card = await mount(
      {
        ...CARD,
        event_font_size: '17px',
        time_font_size: 'small',
        todos: { sidebar_density: 'compact', sidebar_secondary_font_size: '0.8em' },
      },
      home(),
    );
    await measure(card, { height: 300 });
    expect(await drawnSizes(card)).toEqual({
      title: 'max(12.5px, calc(17px * 0.9))',
      ring: 'max(12.5px, calc(17px * 0.9))',
      due: '0.8em',
      more: '0.8em',
      counts: '0.8em',
      today: '0.8em',
      rail: '0.8em',
    });
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      ...CARD,
      event_font_size: 'larger',
      time_font_size: '13px',
    });
    await settle([card]);
    await measure(card, { height: 301 });
    expect(drawnFontSize($(card, '.todo-sb .todo-rows > .todo-row .todo-meta')!)).toBe(
      'max(11px, calc(13px - 1px))',
    );
    expect(drawnFontSize($(card, '.todo-sb .todo-rows > .todo-row .todo-title')!)).toBe('larger');
  });

  it('refuses a value that would write a declaration of its own', async () => {
    const card = await mount(
      { ...CARD, todos: { sidebar_todo_color: 'red; display: none' } },
      home(),
    );
    await measure(card);
    const surface = $(card, '.todo-sb')!;
    expect(surface.style.getPropertyValue('display')).toBe('');
    expect(surface.style.getPropertyValue('--todo-sb-title-color')).toBe('');
    expect(surface.getAttribute('style')).not.toMatch(/display/);
  });
});

describe('the filter’s list rows', () => {
  it('names and colors each list as its first entry and the palette do', async () => {
    const card = await mount(
      {
        ...CARD,
        todo_lists: [CHORES, { entity: CHORES, name: 'Ignored', color: 'red' }, SHOPPING],
        toolbar: { show: true, legend: 'menu' },
      },
      home(),
    );
    await measure(card);
    await press(card, '.legend-button');
    const row = $(card, filterRow(CHORES))!;
    expect(text(row.querySelector('.legend-menu-label')!)).toBe('Chores');
    const ring = $(card, `[data-block-key="list:${CHORES}"] .todo-dot`)!
      .getAttribute('style')!
      .replace('--calendar-card-todo-ring:', '');
    expect(ring).not.toBe('red');
    expect(row.style.getPropertyValue('--calendar-card-legend-color')).toBe(ring);
  });
});

describe('a to-do’s row in the sidebar and the To-dos view', () => {
  /** Every row's check cell and its details button, the add row's cell with them. */
  async function rowsIn(card: Card): Promise<{ sidebar: HTMLElement[]; view: HTMLElement[] }> {
    await measure(card, { height: 600 });
    const sidebar = $$(card, '.todo-sb .todo-rows .todo-row:not(.todo-sb-placeholder)');
    await press(card, '.view-switcher-segment[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${CHORES}"]`);
    return { sidebar, view: $$(card, '.todo-pane-body .todo-row, .todo-add-row') };
  }

  it('starts its text 4px nearer its ring, the ring where it was, still a 40px target', async () => {
    const card = await mount(CARD, home());
    const { sidebar, view } = await rowsIn(card);
    expect(sidebar.length).toBeGreaterThan(0);
    expect(view.length).toBeGreaterThan(1);
    // Backlog item 498: the cell gives up 4px at its end and keeps as much at its start, so its
    // ring stays where the 44px cell centered it and the title starts 4px sooner.
    for (const row of view) {
      const check = row.querySelector('.todo-check')!;
      expect([
        winning(check, 'inline-size'),
        winning(check.closest('.todo-view-surface')!, '--todo-check-slot'),
        winning(check, 'padding-inline-start'),
      ]).toEqual(['var(--todo-check-slot)', '36px', 'var(--todo-check-inset)']);
    }
    // The sidebar's cell spans its density's title column, the ring centered on the rings' axis
    // after its inset (backlog item 605): 2px and 32px of 34 in Default, its axis at 18.
    for (const row of sidebar) {
      const check = row.querySelector('.todo-check')!;
      expect([
        winning(check, 'inline-size'),
        winning(check.closest('.todo-sb')!, '--todo-check-slot'),
        winning(check, 'padding-inline-start'),
      ]).toEqual([
        'var(--todo-check-slot)',
        'calc(var(--todo-lead) - var(--todo-sb-check-inset))',
        'var(--todo-sb-check-inset)',
      ]);
    }
  });

  it('leaves the List and Columns days’ check cell to its own rule', () => {
    // The sidebar's and the view's 36px and 4px reach neither a day's row nor the base cell. The
    // Day Panel's and the Day List's rows are List's (backlog item 519).
    const sizes = rulesIn()
      .filter((rule) => /\.todo-check$/.test(rule.selector) && /inline-size/.test(rule.body))
      .map((rule) => rule.selector);
    expect(sizes.filter((selector) => /todo-cell/.test(selector))).toEqual([
      '.day-table td.todo-cell .todo-check',
      '.month-day-table td.todo-cell .todo-check',
      '.column-events > .todo-cell .todo-check',
    ]);
    expect(sizes.filter((selector) => !/todo-cell/.test(selector)).sort()).toEqual([
      '.todo-check',
      '.todo-sb .todo-check',
      '.todo-view-surface .todo-check',
    ]);
  });

  it('reserves room after a scaled ring in sidebar and To-dos rows', async () => {
    const card = await mount({ ...CARD, event_font_size: '40px' }, home());
    const { sidebar, view } = await rowsIn(card);
    expect(view.some((row) => row.matches('.todo-add-row'))).toBe(true);
    // No layout here, so each row is worked out from the rules that reach it, its custom
    // properties from the nearest element declaring them. The ring is an inline box centered in
    // its slot, from the slot's start once it is wider; positions are from the row's start.
    const up = (at: Element): Element | null =>
      at.parentElement ?? ((at.getRootNode() as ShadowRoot).host as Element | undefined) ?? null;
    const varsOf = (element: Element) => {
      const seen = new Map<string, string | undefined>();
      return new Proxy({} as Record<string, string>, {
        get: (_target, name) => {
          const key = String(name);
          if (!seen.has(key)) {
            let found: string | undefined;
            for (let at: Element | null = element; at && found === undefined; at = up(at)) {
              found = winning(at, key);
            }
            seen.set(key, found);
          }
          return seen.get(key);
        },
      });
    };
    const sheet = [...rulesIn()].reverse();
    const pseudo = (selector: string, property: string) => {
      const body = sheet.find((rule) => rule.selector === selector)?.body ?? '';
      const found = new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`).exec(body)?.[1].trim();
      expect(found, `${selector} { ${property} }`).toBeDefined();
      return found!;
    };
    const fonts = [...Array.from({ length: 77 }, (_, at) => 10 + at / 2), 14 * 2.15];
    for (const [surface, rows] of [
      ['.todo-sb', sidebar],
      ['.todo-view-surface', view],
    ] as const) {
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        const check = row.querySelector('.todo-check')!;
        const vars = varsOf(check);
        const adds = row.matches('.todo-add-row');
        const title = row.querySelector('.todo-body .todo-title');
        const strip = `${surface} .todo-row > .todo-body:not(.todo-body-whole)::after`;
        const written = adds
          ? { field: winning(check, 'padding-inline-end') }
          : {
              target: pseudo(`${surface} .todo-row > label.todo-check::before`, 'inline-size'),
              margin: winning(check, 'margin-inline-end'),
              titleMargin: winning(title!, 'margin-inline-start'),
              ...(surface === '.todo-sb'
                ? {
                    stripStart: pseudo(strip, 'inset-inline-start'),
                    stripSize: pseudo(strip, 'inline-size'),
                  }
                : {}),
            };
        if (!adds) {
          if (surface === '.todo-sb') expect(pseudo(strip, 'position')).toBe('absolute');
          // The ring answers presses itself, so all of it checks the item.
          expect(winning(check.querySelector('input')!, 'pointer-events')).toBeUndefined();
        }
        for (const font of fonts) {
          const px = (value: string | undefined) => cssPixels(value ?? '0px', vars, font);
          const slot = px('var(--todo-check-slot)');
          const inset = px('var(--todo-check-inset, 0px)');
          const ring = px('var(--todo-row-ring-size)');
          const ringEnd = inset + (ring <= slot ? (slot + ring) / 2 : ring);
          const at = `${surface} ${row.className} at ${font}px, a ${ring}px ring in a ${slot}px slot`;
          if ('field' in written) {
            expect(inset + slot + px(written.field) - ringEnd, at).toBeGreaterThanOrEqual(4 - 1e-9);
            continue;
          }
          const checkEnd = px(written.target);
          const buttonStart = inset + slot + px(written.margin);
          let detailsStart = buttonStart;
          let titleStart = buttonStart + px(written.titleMargin);
          if ('stripStart' in written) {
            detailsStart = px(written.stripStart);
            expect(detailsStart + px(written.stripSize), at).toBeCloseTo(buttonStart, 9);
            titleStart = buttonStart;
          }
          expect(titleStart - ringEnd, at).toBeGreaterThanOrEqual(4 - 1e-9);
          // Every visible part of the ring checks the item, and details start just past it.
          expect(Math.max(checkEnd, inset + slot), at).toBeGreaterThanOrEqual(ringEnd - 1e-9);
          expect(detailsStart, at).toBeCloseTo(Math.max(ringEnd, inset + slot), 9);
          expect(detailsStart, at).toBeLessThanOrEqual(Math.max(checkEnd, inset + slot) + 1e-9);
        }
      }
    }
  });

  it('washes and rings as a List view event does, the ring’s cell left alone', async () => {
    const card = await mount(CARD, home());
    const { sidebar, view } = await rowsIn(card);
    const rules = rulesIn();
    // The paint only: how fast a wash fades and what forced colors draw in its place are the
    // hover system's (backlog item 732).
    const reading = (selector: string) =>
      rules.filter(
        (rule) =>
          rule.selector === selector &&
          !rule.media.includes('forced-colors') &&
          !/^(\s*transition[\w-]*:[^;]*;)+\s*$/.test(rule.body),
      );
    const has = '@supports selector(:has(*))';
    const fill = (rule: { body: string }) => rule.body.replace(/\s+/g, ' ').trim();
    const at = (selector: string) =>
      reading(selector).map((rule) => [rule.media, fill(rule)].join(' | '));
    const hover = 'background-color: var(--todo-row-wash-hover);';
    const pressed = 'background-color: var(--todo-row-wash-pressed);';
    const ring = 'outline: var(--todo-row-focus-ring); outline-offset: -2px;';
    // Backlog item 499: the whole row, while its details button is under a real pointer, and
    // pressed everywhere, as an event is, touch included; where :has is. Every row the card draws,
    // the List and Columns days', the Day List's and the Day Panel's too (backlog item 511).
    const row = '.todo-row';
    expect(at(`${row}:has(> .todo-body:hover)`)).toEqual([
      `${has} @media (hover: hover) | ${hover}`,
    ]);
    expect(at(`${row}:has(> .todo-body:active)`)).toEqual([`${has} | ${pressed}`]);
    // Without it, the button alone; with it, the button gives way, so no wash doubles.
    expect(at(`${row} > .todo-body:hover`)).toEqual([
      `@media (hover: hover) | ${hover}`,
      `${has} | background-color: transparent;`,
    ]);
    expect(at(`${row} > .todo-body:active`)).toEqual([
      ` | ${pressed}`,
      `${has} | background-color: transparent;`,
    ]);
    for (const surface of ['.todo-sb', '.todo-view-surface']) {
      // The keyboard's ring on the row in the event's values, the button's own given up for it,
      // both only where :has is, so a browser without it keeps the button's ring.
      expect(at(`${surface} ${row}:has(> .todo-body:focus-visible)`)).toEqual([`${has} | ${ring}`]);
      expect(at(`${surface} ${row} > .todo-body:focus-visible`)).toEqual([
        `${has} | outline: none;`,
      ]);
    }
    // A failed quick add, a button the width of the row, answers the same.
    const failed = '.todo-view-surface button.todo-row.todo-failed';
    expect(at(`${failed}:hover`)).toEqual([`@media (hover: hover) | ${hover}`]);
    expect(at(`${failed}:active`)).toEqual([` | ${pressed}`]);
    expect(at(`${failed}:focus-visible`)).toEqual([` | ${ring}`]);
    // Every drawn row is one these reach: its details button its direct child, read only or not.
    for (const row of [...sidebar, ...view.filter((each) => each.classList.contains('todo-row'))]) {
      expect(row.querySelector(':scope > .todo-body'), row.outerHTML).not.toBeNull();
    }
  });
});

describe('a to-do ring beside words (backlog items 510 and 512)', () => {
  /** Every declaration the to-do sheet makes for a selector, outside every at-rule, in order. */
  const of = (selector: string) =>
    declarations(todoStyles(css).cssText)
      .filter((decl) => decl.at.length === 0 && decl.selectors.includes(selector))
      .map(({ property, value }) => `${property}: ${value}`);
  const lowered = (size: string) => [`calc(${size} / 2 - 0.35em)`, `calc(${size} / 2 - 0.5cap)`];

  it('centers every ring on its text’s capitals by one rule, pinned by value', () => {
    const all = declarations(todoStyles(css).cssText);
    const at = (selector: string, rule: string) =>
      all
        .filter((decl) => decl.at.join(' ') === rule && decl.selectors.includes(selector))
        .map(({ property, value }) => `${property}: ${value}`);
    const capped = '@supports (height: 1cap)';
    // A ring in a check cell: a line of the cell, which shares its title's baseline, lowered by
    // half its size less half the cap height; 0.35em where the cap unit is unknown, the cap form
    // behind @supports, since a value holding var() is not checked until it is used.
    expect(at('.todo-check > .todo-ring', '')).toEqual([
      'display: inline-block',
      'vertical-align: calc(0.35em - var(--todo-ring-size, 1.25em) / 2)',
    ]);
    expect(at('.todo-check > .todo-ring', capped)).toEqual([
      'vertical-align: calc(0.5cap - var(--todo-ring-size, 1.25em) / 2)',
    ]);
    // A ring standing among its words' boxes, a narrow Columns row's drawn ring among them: on
    // their baseline, its bottom edge its own, moved down by the same amount.
    for (const ring of ['.todo-line-ring', '.todo-cell .todo-body::before']) {
      expect(at(ring, '').slice(0, 3), ring).toEqual([
        'align-self: baseline',
        'position: relative',
        `inset-block-start: ${lowered('var(--todo-ring-size, 1.25em)')[0]}`,
      ]);
      expect(at(ring, capped), ring).toEqual([
        `inset-block-start: ${lowered('var(--todo-ring-size, 1.25em)')[1]}`,
      ]);
    }
    // A wide month's line takes the ring's lowering off the box its height is sized from, by the
    // same amount as a margin over it, so a to-do line is as tall as an event's and the month's
    // planned pitch holds: every other ring keeps only the shift.
    expect(at('.todo-line > .todo-line-ring', '')).toContain(
      'margin-block-start: calc(0.35em - var(--todo-ring-size, 1.25em) / 2)',
    );
    expect(at('.todo-line > .todo-line-ring', capped)).toEqual([
      'margin-block-start: calc(0.5cap - var(--todo-ring-size, 1.25em) / 2)',
    ]);
    // The words they stand beside.
    for (const words of [
      '.todo-cell .todo-body > .todo-text',
      '.todo-add-row > .todo-check',
      '.todo-add-field',
      '.todo-line > .month-line-title',
      '.todo-grid-pill > .todo-grid-title',
      '.todo-grid-marker > .todo-grid-title',
      '.todo-body-whole > .todo-check',
      '.todo-body-whole > .todo-text',
    ]) {
      expect(of(words), words).toContain('align-self: baseline');
    }
    // A row: the cell and the text on one baseline, the text filling the row. Its washes' color
    // and their motion are pinned with the hover system's (backlog item 732).
    expect(of('.todo-row').filter((decl) => !/^(--|transition)/.test(decl))).toEqual([
      'position: relative',
      'display: grid',
      'grid-template-columns: auto minmax(0, 1fr)',
      'grid-auto-columns: auto',
      'grid-auto-flow: column',
      'align-items: baseline',
      'min-block-size: 44px',
      'border-radius: 10px',
    ]);
    // The text in its own column, even where a narrow row hides the check cell, as tall as the
    // row's own minimum: a percentage put a one-line row's title 10px high in WebKit.
    expect(of('.todo-row > .todo-body').filter((decl) => !decl.startsWith('transition'))).toEqual([
      'grid-column: 2',
      'min-block-size: inherit',
    ]);
    // The dot lies over the ring, so the ring holds nothing to take a baseline from.
    expect(of('.todo-ring::before').slice(0, 4)).toEqual([
      "content: ''",
      'position: absolute',
      'inset: 0',
      'margin: auto',
    ]);
    // Every check drawn in a ring beside words, the grid's and the month's included: an in-flow
    // one gave a checked ring its own bottom as its baseline, and the ring stood about 0.17em under
    // its title. A hovered ring draws no check (backlog item 731).
    const checks = new Map<string, string[]>();
    for (const decl of all.filter(({ at: rule }) => rule.length === 0)) {
      for (const selector of decl.selectors) {
        if (!/\.todo-(?:line-)?ring\b[^ >+~]*::before$/.test(selector)) continue;
        checks.set(selector, [...(checks.get(selector) ?? []), `${decl.property}: ${decl.value}`]);
      }
    }
    const drawn = [...checks].filter(([, decls]) => decls.some((d) => d.startsWith('content: ')));
    expect(drawn.map(([selector]) => selector)).toEqual(
      expect.arrayContaining(['.todo-ring::before', '.todo-line-ring.done::before']),
    );
    for (const [selector, decls] of drawn) {
      expect(decls, selector).toEqual(
        expect.arrayContaining(['position: absolute', 'inset: 0', 'margin: auto']),
      );
    }
  });

  it('draws a ring in its title’s font, the same size in every engine, its target 24px+', () => {
    // An input ring took the browser's control font, 13.33px in Chromium and 11px in WebKit.
    expect(of('.todo-ring')).toContain('font-size: inherit');
    expect(of('.todo-ring')).toContain('inline-size: var(--todo-ring-size, 1.25em)');
    expect(of('.todo-check')).toEqual([
      '--todo-ring-size: 1.25em',
      'display: block',
      'inline-size: 44px',
      'font-size: var(--calendar-card-font-size-event, inherit)',
      'text-align: center',
    ]);
    // Its target as tall as its row, which is at least 24px, from the row's top to its end, so no
    // two rows' targets overlap.
    expect(of('label.todo-check::before')).toEqual([
      "content: ''",
      'position: absolute',
      'inset-block: 0',
      'inset-inline-start: 0',
      'inline-size: inherit',
    ]);
    expect(of('.todo-row')).toContain('position: relative');
    // The add row's ring is the rows', in the title's font, which its field now takes too (backlog
    // item 543): its cell only takes its place.
    expect(of('.todo-add-row > .todo-check')).toEqual([
      'align-self: baseline',
      'grid-column: 1',
      'grid-row: 1',
    ]);
    expect(of('.todo-line > .todo-line-ring')).toEqual([
      '--todo-ring-size: 1.1em',
      'font-size: var(--calendar-card-font-size-event)',
      'margin-block-start: calc(0.35em - var(--todo-ring-size, 1.25em) / 2)',
    ]);
  });
});

//-----------------------------------------------------------------------------
// A BLOCK'S PEEK (backlog item 559)
//-----------------------------------------------------------------------------

describe('a sidebar block’s peek', () => {
  /** Presses a block's "+N more" and shows the Day Panel it asks for, as Home Assistant would. */
  const peek = async (card: Card, at: Home, key: string) => {
    const before = requests.length;
    $(card, `[data-block-key="${key}"] > button.todo-sb-more`)!.click();
    await settle([card]);
    const asked = requests.slice(before).filter((each) => each.dialogTag === DAY_PANEL_TAG);
    expect(asked).toHaveLength(1);
    const panel = document.createElement(DAY_PANEL_TAG) as HTMLElement & {
      hass?: unknown;
      updateComplete?: Promise<unknown>;
      showDialog(params: DayPanelParams): void;
    };
    panel.hass = at.hass;
    panel.showDialog(asked[0].dialogParams as DayPanelParams);
    document.body.appendChild(panel);
    await settle([card, panel]);
    return panel;
  };
  const rowsOf = (panel: HTMLElement) =>
    [...panel.shadowRoot!.querySelectorAll<HTMLElement>('.todo-peek .todo-row')].map((row) => ({
      title: text(row.querySelector('.todo-title')),
      // The list it names after its title (backlog item 821), then its line.
      meta: [text(row.querySelector('.todo-source-name')), text(row.querySelector('.todo-meta'))]
        .filter(Boolean)
        .join(' · '),
    }));
  /** Whether the peek is open: its modal open, and the card holding it as its Day Panel. */
  const isOpen = (card: Card, panel: HTMLElement) =>
    !!panel.shadowRoot!.querySelector('dialog')?.open &&
    (card as unknown as { _dayPanel: unknown })._dayPanel !== null;
  const bodyOf = (panel: HTMLElement, title: string) =>
    [...panel.shadowRoot!.querySelectorAll<HTMLElement>('.todo-peek .todo-body')].find((body) =>
      (text(body.querySelector('.todo-title')) ?? '').endsWith(title),
    );
  const focusedTitle = (panel: HTMLElement) => {
    const active = panel.shadowRoot!.activeElement as HTMLElement | null;
    return active?.classList.contains('day-panel-close')
      ? 'Close'
      : text(active?.querySelector('.todo-title') ?? null);
  };
  const more = (card: Card) => $(card, `[data-block-key="list:${CHORES}"] > .todo-sb-more`);

  it.each([500, 2_000])(
    'refits a saved Add %i ms after opening it during a peek hold',
    async (wait) => {
      const at = home();
      const card = await mount(CARD, at);
      await measure(card, { height: 2 * 45 + 10 * 44 });
      const block = `list:${SHOPPING}`;
      const shoppingMore = () => text($(card, `[data-block-key="${block}"] > .todo-sb-more`));
      expect(drawn(card, block)).toHaveLength(5);
      expect(shoppingMore()).toBeUndefined();
      const panel = await peek(card, at, `list:${CHORES}`);
      panel.shadowRoot!.querySelector<HTMLButtonElement>('.day-panel-close')!.click();
      await vi.advanceTimersByTimeAsync(4_000);

      const add = $<HTMLButtonElement>(card, `[data-block-key="${block}"] .todo-add-to`)!;
      add.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1 }));
      document.dispatchEvent(new PointerEvent('pointerup', { pointerId: 1 }));
      add.click();
      await settle([card]);
      const params = requests.find((request) => request.dialogTag === EVENT_POPOVER_TAG)!
        .dialogParams as PopoverParams;
      const dialog = document.createElement(EVENT_POPOVER_TAG) as EventPopover;
      dialog.hass = at.hass;
      dialog.showDialog(params);
      document.body.appendChild(dialog);
      await vi.advanceTimersByTimeAsync(wait);
      await settle([card, dialog]);
      const title = dialog.shadowRoot!.querySelector<HTMLTextAreaElement>('textarea.title')!;
      title.value = 'Pears';
      title.dispatchEvent(new Event('input'));
      title.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', cancelable: true }));
      at.fake.calls[0].resolve();
      at.fake.push(SHOPPING, [...SHOPPING_ITEMS, pushed('pears', 'Pears')]);
      await settle([card, dialog]);
      expect(shoppingMore()).toBe('+2 more');
    },
  );

  it('shows every to-do a list holds, two lines a row, its name opening the list', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    expect(drawn(card, `list:${CHORES}`)).toHaveLength(3);
    const panel = await peek(card, at, `list:${CHORES}`);
    const root = panel.shadowRoot!;
    expect(text(root.querySelector('#day-panel-day'))).toBe('Chores');
    // Every open to-do, in the block's order, with the list page's whole due words.
    expect(rowsOf(panel)).toEqual([
      { title: 'Water the plants', meta: 'Overdue, Thu 19' },
      { title: 'Bins out', meta: 'Today' },
      { title: 'Take out the recycling', meta: '18:00' },
      { title: 'Vacuum', meta: 'Tomorrow' },
      { title: 'Paint the fence', meta: 'Tue' },
      { title: 'Dust the shelves', meta: '' },
    ]);
    // Its counts before Close, said in words for assistive technology.
    expect(text(root.querySelector('.day-panel-head .todo-visually-hidden'))).toBe(
      '6 to-dos, 1 overdue',
    );
    // Its name opens the list, once the panel has gone.
    (root.querySelector('.day-panel-add') as HTMLElement).click();
    await vi.advanceTimersByTimeAsync(1_000);
    await settle([card]);
    expect(choices()[0]).toMatchObject({ surface: 'todos', destination: `list:${CHORES}` });
  });

  it('opens Today’s Overdue unfolded from Overdue’s peek, as its heading does (595)', async () => {
    const at = home();
    const card = await mount(CARD, at, 1200, {
      chores: [
        ...[14, 15, 16, 17, 18, 19].map((day) =>
          pushed(`o${day}`, `Overdue ${day}`, { due: `2026-11-${day}` }),
        ),
        pushed('d1', 'Bins out', { due: '2026-11-20' }),
      ],
      shopping: [],
    });
    await press(card, '.todo-sb-segment[data-mode="today"]');
    await measure(card, { height: 400 });
    const panel = await peek(card, at, 'overdue');
    (panel.shadowRoot!.querySelector('.day-panel-add') as HTMLElement).click();
    await vi.advanceTimersByTimeAsync(1_000);
    await settle([card]);
    expect($$(card, '.todo-pane-body [data-section="overdue"] .todo-rows .todo-row')).toHaveLength(
      6,
    );
    expect($(card, '.todo-overdue-toggle')!.getAttribute('aria-expanded')).toBe('true');
  });

  it('names its block in its header’s heading ink, which the to-do stylesheet mixes', async () => {
    const ink = (panel: HTMLElement) => {
      const root = panel.shadowRoot!;
      const title = root.querySelector<HTMLElement>('.day-panel-title')!;
      return {
        color: title.style.color,
        ring: root
          .querySelector<HTMLElement>('.day-panel-head')!
          .style.getPropertyValue('--calendar-card-todo-ring'),
        mixed: getComputedStyle(title).getPropertyValue('--todo-heading-ink').trim(),
      };
    };
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const header = $(card, `[data-block-key="list:${CHORES}"] .todo-list-heading`)!;
    // The list's color reaches the title, and the stylesheet mixes the same ink there as on the
    // header, in whichever tier the browser draws.
    expect(ink(await peek(card, at, `list:${CHORES}`))).toEqual({
      color: 'var(--todo-heading-ink)',
      ring: header.style.getPropertyValue('--calendar-card-todo-ring'),
      mixed: getComputedStyle(header).getPropertyValue('--todo-heading-ink').trim(),
    });
    expect(header.style.getPropertyValue('--calendar-card-todo-ring')).toMatch(/purple/);
  });

  it('opens a row’s details beside it, growing out of it, not the sidebar’s row for it (622, 624)', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const panel = await peek(card, at, `list:${CHORES}`);
    // A to-do the block shows as well, its sidebar row elsewhere on the screen. happy-dom lays
    // nothing out, so each row and its details button are given their boxes.
    const body = bodyOf(panel, 'Bins out')!;
    const row = body.closest<HTMLElement>('.todo-row')!;
    const twin = $$(card, `[data-block-key="list:${CHORES}"] .todo-row`).find((each) =>
      text(each.querySelector('.todo-title'))?.endsWith('Bins out'),
    )!;
    expect(twin.dataset.key).toBe(row.dataset.key);
    row.getBoundingClientRect = () => new DOMRect(640, 110, 330, 40);
    body.getBoundingClientRect = () => new DOMRect(684, 110, 286, 40);
    twin.getBoundingClientRect = () => new DOMRect(300, 140, 300, 32);
    twin.querySelector<HTMLElement>('.todo-body')!.getBoundingClientRect = () =>
      new DOMRect(334, 140, 266, 32);
    body.click();
    await settle([card, panel]);
    const opened = requests.filter((each) => each.dialogTag === EVENT_POPOVER_TAG);
    expect(opened).toHaveLength(1);
    const anchor = (opened[0].dialogParams as PopoverParams).anchor!;
    // The whole row, its ring included.
    expect(anchor.rect).toEqual({ left: 640, top: 110, right: 970, bottom: 150 });
    // It grows out of the row's middle, beside its edge, wherever it is placed.
    for (const width of [1400, 1000]) {
      const placed = placeAt(anchor, 300, { width, height: 900 }, 340);
      const side = placed.arrow!.side;
      expect([
        side,
        placed.left + (side === 'left' ? 0 : 340),
        placed.top + placed.arrow!.at,
      ]).toEqual(side === 'left' ? ['left', 970 + GAP, 130] : ['right', 640 - GAP, 130]);
    }
  });

  it('keeps its "+N more" while open, though what it hid is done elsewhere', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const anchor = more(card)!;
    const panel = await peek(card, at, `list:${CHORES}`);
    // Every to-do it hid, completed elsewhere: the line counts none, and stays the peek's anchor.
    const done = new Set(['v1', 'p1', 'd1']);
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((item) =>
        done.has((item as { uid: string }).uid) ? { ...item, status: 'completed' } : item,
      ),
    );
    await vi.advanceTimersByTimeAsync(1_000);
    await settle([card, panel]);
    expect(more(card)).toBe(anchor);
    expect(anchor.tagName).toBe('BUTTON');
    expect(isOpen(card, panel)).toBe(true);
    // Once the peek has gone and the sidebar let go, the line is the sidebar's own again: held with
    // nothing hidden, it is empty.
    (panel.shadowRoot!.querySelector('.day-panel-close') as HTMLElement).click();
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS + 1_000);
    at.fake.push(CHORES, CHORE_ITEMS);
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS + 1_000);
    await settle([card]);
    expect(text(more(card))).toBe('+3 more');
    $(card, '.todo-sb')!.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, composed: true }),
    );
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((item) =>
        done.has((item as { uid: string }).uid) ? { ...item, status: 'completed' } : item,
      ),
    );
    await settle([card]);
    expect(more(card)?.tagName).toBe('DIV');
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  });

  it('stays open as its last hidden to-do is checked off in it, focus back on "+N more"', async () => {
    const at = home();
    // Four to-dos, three drawn: "+1 more", the fourth's 44 px row 16 px more than its line and
    // Shopping, cut short nowhere, with no row to give it (backlog item 625).
    const card = await mount(CARD, at, 1200, {
      chores: CHORE_ITEMS.slice(2),
      shopping: SHOPPING_ITEMS.slice(0, 2),
    });
    await measure(card, { height: 340 });
    expect(text(more(card))).toBe('+1 more');
    const anchor = more(card)!;
    const panel = await peek(card, at, `list:${CHORES}`);
    const ring = () =>
      bodyOf(panel, 'Vacuum')!
        .closest('.todo-row')!
        .querySelector<HTMLInputElement>('input.todo-ring')!;
    ring().click();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS + 100);
    await settle([card, panel]);
    at.fake.calls[at.fake.calls.length - 1].resolve();
    at.fake.push(
      CHORES,
      CHORE_ITEMS.slice(2).map((item) =>
        (item as { uid: string }).uid === 'v1' ? { ...item, status: 'completed' } : item,
      ),
    );
    await vi.advanceTimersByTimeAsync(100);
    await settle([card, panel]);
    expect(more(card)).toBe(anchor);
    expect(isOpen(card, panel)).toBe(true);
    // Closed, focus goes back to it; once the sidebar lets go and the line goes, to the list.
    // A press, after which the panel gives focus back itself, as a browser's modal does after a key.
    const close = panel.shadowRoot!.querySelector<HTMLElement>('.day-panel-close')!;
    close.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    close.click();
    await vi.advanceTimersByTimeAsync(1_000);
    await settle([card, panel]);
    expect(card.shadowRoot!.activeElement).toBe(anchor);
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS + 1_000);
    await settle([card]);
    expect(more(card)).toBeNull();
    expect(card.shadowRoot!.activeElement).toBe(
      $(card, `[data-block-key="list:${CHORES}"] h3 button`),
    );
  });

  it('hands focus down its rows as one leaves, and to Close after the last (§13.3)', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const panel = await peek(card, at, `list:${CHORES}`);
    const without = async (...uids: string[]) => {
      at.fake.push(
        CHORES,
        CHORE_ITEMS.filter((item) => !uids.includes((item as { uid: string }).uid)),
      );
      await settle([card, panel]);
    };
    // Deleted elsewhere: the next row's details...
    bodyOf(panel, 'Vacuum')!.focus();
    await without('v1');
    expect(focusedTitle(panel)).toBe('Paint the fence');
    // ...the previous row's, after the last...
    bodyOf(panel, 'Dust the shelves')!.focus();
    await without('v1', 'd1');
    expect(focusedTitle(panel)).toBe('Paint the fence');
    // ...and Close, once none is left.
    await without('v1', 'd1', 'w1', 'b1', 't1', 'p1');
    expect(focusedTitle(panel)).toBe('Close');
    expect(isOpen(card, panel)).toBe(true);
  });

  /** Presses a peek row's details and shows the popover they ask for, as Home Assistant would. */
  const openDetails = async (
    card: Card,
    at: Home,
    panel: Awaited<ReturnType<typeof peek>>,
    title: string,
  ) => {
    const before = requests.length;
    bodyOf(panel, title)!.focus();
    bodyOf(panel, title)!.click();
    await settle([card, panel]);
    const asked = requests.slice(before).find((each) => each.dialogTag === EVENT_POPOVER_TAG)!;
    const details = document.createElement(EVENT_POPOVER_TAG) as HTMLElement & {
      hass?: unknown;
      updateComplete?: Promise<unknown>;
      showDialog(params: unknown): void;
      closeDialog(): boolean;
    };
    details.hass = at.hass;
    details.showDialog(asked.dialogParams);
    document.body.appendChild(details);
    await settle([card, panel, details]);
    return details;
  };
  const deleteElsewhere = (at: Home, uid: string) =>
    at.fake.push(
      CHORES,
      CHORE_ITEMS.filter((item) => (item as { uid: string }).uid !== uid),
    );

  it('hands focus on from a row that left under its details, once they close', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const panel = await peek(card, at, `list:${CHORES}`);
    const details = await openDetails(card, at, panel, 'Vacuum');
    // Deleted elsewhere while its details are open: focus is theirs until they close.
    deleteElsewhere(at, 'v1');
    await settle([card, panel, details]);
    expect(panel.shadowRoot!.activeElement).toBeNull();
    details.closeDialog();
    await vi.advanceTimersByTimeAsync(1_000);
    await settle([card, panel, details]);
    expect(focusedTitle(panel)).toBe('Paint the fence');
  });

  it('waits for its details to close, though focus has left them for the page', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const panel = await peek(card, at, `list:${CHORES}`);
    const details = await openDetails(card, at, panel, 'Vacuum');
    // Focus drops to the page while they are still open, as a browser drops it when Delete's
    // confirm gives way to its spinner, or when the details go inert on their way out; the row
    // leaves with the write's answer. The peek under the open details takes nothing.
    let active = document.activeElement;
    while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
    (active as HTMLElement | null)?.blur();
    expect(document.activeElement).toBe(document.body);
    deleteElsewhere(at, 'v1');
    await settle([card, panel, details]);
    expect(panel.shadowRoot!.activeElement).toBeNull();
    // Closed, their opener gone: the next row's details.
    details.closeDialog();
    await vi.advanceTimersByTimeAsync(1_000);
    await settle([card, panel, details]);
    expect(focusedTitle(panel)).toBe('Paint the fence');
  });

  it('lets a row that left go where focus has a place of its own', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const panel = await peek(card, at, `list:${CHORES}`);
    bodyOf(panel, 'Vacuum')!.focus();
    panel.shadowRoot!.querySelector<HTMLElement>('.day-panel-close')!.focus();
    deleteElsewhere(at, 'v1');
    await settle([card, panel]);
    expect(focusedTitle(panel)).toBe('Close');
    // Later, with focus nowhere, nothing is handed on for a row long gone.
    panel.shadowRoot!.querySelector<HTMLElement>('.day-panel-close')!.blur();
    card.requestUpdate();
    await settle([card, panel]);
    expect(panel.shadowRoot!.activeElement).toBeNull();
  });

  it('tries again on its next draw where focus could not move', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const panel = await peek(card, at, `list:${CHORES}`);
    bodyOf(panel, 'Vacuum')!.focus();
    // A row that takes no focus yet, as one inert under a modal still on its way out does.
    const focus = HTMLElement.prototype.focus;
    let refuse = true;
    const spy = vi.spyOn(HTMLElement.prototype, 'focus').mockImplementation(function (
      this: HTMLElement,
      options?: FocusOptions,
    ) {
      if (refuse && this.closest('.todo-peek')) return;
      focus.call(this, options);
    });
    try {
      deleteElsewhere(at, 'v1');
      await settle([card, panel]);
      expect(panel.shadowRoot!.activeElement).toBeNull();
      refuse = false;
      card.requestUpdate();
      await settle([card, panel]);
      expect(focusedTitle(panel)).toBe('Paint the fence');
    } finally {
      spy.mockRestore();
    }
  });

  it('stays open on the card’s updates after a narrow month’s Day Panel', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    // As a Day Panel opened in a narrow month leaves the card, which nothing resets.
    (card as unknown as { _dayPanelNarrow: boolean })._dayPanelNarrow = true;
    const panel = await peek(card, at, `list:${CHORES}`);
    card.requestUpdate();
    await vi.advanceTimersByTimeAsync(1_000);
    await settle([card, panel]);
    expect(isOpen(card, panel)).toBe(true);
  });

  it('holds the sidebar while open, and lets go once it closes', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const panel = await peek(card, at, `list:${CHORES}`);
    // A to-do added elsewhere draws nothing new in the sidebar, nor in the peek, while it is open.
    at.fake.push(CHORES, [pushed('a0', 'Air the duvets', { due: '2026-11-18' }), ...CHORE_ITEMS]);
    await settle([card]);
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS + 100);
    await settle([card, panel]);
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1']);
    expect(rowsOf(panel).map((row) => row.title)).not.toContain('Air the duvets');
    (panel.shadowRoot!.querySelector('.day-panel-close') as HTMLElement).click();
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS + 1_000);
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)[0]).toBe('a0');
  });

  it('names a section’s rows’ lists, and opens nowhere where the To-dos view is not', async () => {
    const overdue = [15, 16, 17, 18, 19].map((day) =>
      pushed(`o${day}`, `Overdue ${day}`, { due: `2026-11-${day}` }),
    );
    const at = home();
    const card = await mount(
      {
        ...CARD,
        todo_lists: [{ entity: CHORES, label: '/local/anna.png' }, SHOPPING],
        todos: { view_in: 'full_size' },
      },
      at,
      1200,
      { chores: overdue },
    );
    await press(card, '.todo-sb-segment[data-mode="today"]');
    await measure(card, { height: 400 });
    const panel = await peek(card, at, 'overdue');
    const root = panel.shadowRoot!;
    expect(text(root.querySelector('#day-panel-day'))).toBe('Overdue');
    // Its name in the heading ink mixed from the warning color, which a theme's overdue color
    // overrides.
    expect(root.querySelector<HTMLElement>('.day-panel-title')!.style.color).toBe(
      'var(--calendar-card-todo-overdue, var(--todo-heading-ink))',
    );
    expect(
      root
        .querySelector<HTMLElement>('.day-panel-head')!
        .style.getPropertyValue('--calendar-card-todo-ring'),
    ).toBe('var(--warning-color, #ffa600)');
    expect(rowsOf(panel)).toHaveLength(5);
    // Each row's list named after its title, its profile's avatar leading the source, as in the
    // sidebar: the picture its label held, which is its profile's avatar now (backlog item 821).
    expect(rowsOf(panel)[0].meta).toMatch(/^Chores · /);
    expect(
      [...root.querySelectorAll('.todo-peek .todo-source > .ccp-avatar img')].map((img) =>
        img.getAttribute('src'),
      ),
    ).toEqual(Array(5).fill('/local/anna.png'));
    // The To-dos view is the full-size card's alone: the name is no button.
    expect(root.querySelector('.day-panel-add')).toBeNull();
  });

  it('opens a to-do’s details above it, and checks one off in place, saying so (P4)', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const panel = await peek(card, at, `list:${CHORES}`);
    const root = panel.shadowRoot!;
    const row = (title: string) =>
      [...root.querySelectorAll<HTMLElement>('.todo-peek .todo-row')].find((each) =>
        (text(each.querySelector('.todo-title')) ?? '').endsWith(title),
      )!;
    // Its details, as a to-do's from a day's Day Panel: above it, which stays.
    const before = requests.length;
    (row('Vacuum').querySelector('.todo-body') as HTMLElement).click();
    // Long enough for a close to have played its way out.
    await vi.advanceTimersByTimeAsync(1_000);
    await settle([card, panel]);
    expect(requests.slice(before).map((each) => each.dialogTag)).not.toContain(DAY_PANEL_TAG);
    expect(requests.length).toBeGreaterThan(before);
    expect(isOpen(card, panel)).toBe(true);
    // Checked off in it: it stays where it is, checked, through its cancel window...
    const order = rowsOf(panel).map((each) => each.title);
    const ring = () => row('Paint the fence').querySelector('input.todo-ring') as HTMLInputElement;
    ring().click();
    await vi.advanceTimersByTimeAsync(100);
    await settle([card, panel]);
    expect(ring().checked).toBe(true);
    // ...and while the write is on its way, since it leaves only once Home Assistant's list shows
    // it done (backlog items 609 and 611)...
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    await settle([card, panel]);
    expect(rowsOf(panel).map((each) => each.title)).toEqual(order);
    expect(ring().checked).toBe(true);
    // ...and where Home Assistant refuses it, it opens again where it is, saying so. The panel
    // announces it, since the card behind it is inert.
    at.fake.calls[at.fake.calls.length - 1].reject({ code: 'failed', message: 'Refused' });
    await vi.advanceTimersByTimeAsync(100);
    await settle([card, panel]);
    expect(rowsOf(panel).map((each) => each.title)).toEqual(order);
    expect(ring().checked).toBe(false);
    expect(text(row('Paint the fence').querySelector('.todo-line-status'))).toMatch(/^Not saved/);
    expect(text(root.querySelector('.day-panel-todo-status'))).toMatch(
      /^Paint the fence: Not saved/,
    );
  });

  it('lets a row go once its check-off lands, and one completed elsewhere at once', async () => {
    // Backlog item 609: the peek kept every checked-off to-do drawn for its whole life.
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const panel = await peek(card, at, `list:${CHORES}`);
    const titles = () => rowsOf(panel).map((each) => each.title);
    const order = titles();
    expect(order).toContain('Paint the fence');
    (
      bodyOf(panel, 'Paint the fence')!
        .closest('.todo-row')!
        .querySelector('input.todo-ring') as HTMLInputElement
    ).click();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS + 100);
    await settle([card, panel]);
    // Home Assistant takes it, and the next snapshot has it completed: it stays gone.
    at.fake.calls[at.fake.calls.length - 1].resolve();
    const completed = (uids: string[]) =>
      CHORE_ITEMS.map((item) =>
        uids.includes((item as { uid: string }).uid) ? { ...item, status: 'completed' } : item,
      );
    at.fake.push(CHORES, completed(['p1']));
    await vi.advanceTimersByTimeAsync(100);
    await settle([card, panel]);
    expect(titles()).toEqual(order.filter((title) => title !== 'Paint the fence'));
    // Another device completes one: it leaves as a deleted one does, the rest staying put.
    at.fake.push(CHORES, completed(['p1', 'v1']));
    await settle([card, panel]);
    expect(titles()).toEqual(
      order.filter((title) => title !== 'Paint the fence' && title !== 'Vacuum'),
    );
  });

  it('takes a row checked off in it out of the sidebar as it leaves the peek', async () => {
    // Backlog item 611: the sidebar kept it, checked, until its hold let go, long after the peek
    // had let it go.
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1']);
    expect(text(more(card))).toBe('+3 more');
    const panel = await peek(card, at, `list:${CHORES}`);
    const titles = () => rowsOf(panel).map((row) => row.title);
    bodyOf(panel, 'Bins out')!
      .closest('.todo-row')!
      .querySelector<HTMLInputElement>('input.todo-ring')!
      .click();
    // Through its cancel window it stays in both, checked.
    await vi.advanceTimersByTimeAsync(100);
    await settle([card, panel]);
    expect(titles()).toContain('Bins out');
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1']);
    // Sent, it stays in both until Home Assistant's list shows it done...
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS);
    await settle([card, panel]);
    expect(titles()).toContain('Bins out');
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1']);
    // ...then leaves both at once, the next to-do the block held taking its slot.
    at.fake.calls[at.fake.calls.length - 1].resolve();
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((item) =>
        (item as { uid: string }).uid === 'b1' ? { ...item, status: 'completed' } : item,
      ),
    );
    await vi.advanceTimersByTimeAsync(100);
    await settle([card, panel]);
    expect(titles()).not.toContain('Bins out');
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 't1', 'v1']);
    expect(text(more(card))).toBe('+2 more');
    // The peek closed: the sidebar stays as it is through its 5 s of quiet.
    (panel.shadowRoot!.querySelector('.day-panel-close') as HTMLElement).click();
    await vi.advanceTimersByTimeAsync(1_000);
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 't1', 'v1']);
  });

  it('keeps a row checked off in it in its sidebar slot once saved, closed first', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const panel = await peek(card, at, `list:${CHORES}`);
    bodyOf(panel, 'Bins out')!
      .closest('.todo-row')!
      .querySelector<HTMLInputElement>('input.todo-ring')!
      .click();
    // Closed within its window, which closing does not end (spec §13.1): the write still goes.
    (panel.shadowRoot!.querySelector('.day-panel-close') as HTMLElement).click();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS + 100);
    await settle([card]);
    expect(at.fake.calls).toHaveLength(1);
    // Saved after the peek closed: the row is the sidebar's now, and keeps its slot, checked,
    // rather than leaving a placeholder.
    at.fake.calls[0].resolve();
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((item) =>
        (item as { uid: string }).uid === 'b1' ? { ...item, status: 'completed' } : item,
      ),
    );
    await vi.advanceTimersByTimeAsync(100);
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1']);
    expect(
      $<HTMLInputElement>(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] input`)?.checked,
    ).toBe(true);
    // Once the sidebar is left alone, it goes, the next to-do taking its place.
    await vi.advanceTimersByTimeAsync(HOLD_IDLE_MS + 1_000);
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 't1', 'v1']);
  });

  it('moves no row in the sidebar, worked in again, as a check-off from it lands', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const panel = await peek(card, at, `list:${CHORES}`);
    bodyOf(panel, 'Bins out')!
      .closest('.todo-row')!
      .querySelector<HTMLInputElement>('input.todo-ring')!
      .click();
    (panel.shadowRoot!.querySelector('.day-panel-close') as HTMLElement).click();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS + 100);
    await settle([card]);
    // The viewer checks another row in the sidebar as Home Assistant saves the first: nothing
    // moves under the finger (spec §6.6).
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'w1'))}"] input`);
    at.fake.calls[0].resolve();
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((item) =>
        (item as { uid: string }).uid === 'b1' ? { ...item, status: 'completed' } : item,
      ),
    );
    await vi.advanceTimersByTimeAsync(100);
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1']);
  });

  it('takes a to-do completed elsewhere out of the sidebar at once while it is open', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const panel = await peek(card, at, `list:${CHORES}`);
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((item) =>
        (item as { uid: string }).uid === 't1' ? { ...item, status: 'completed' } : item,
      ),
    );
    await settle([card, panel]);
    expect(rowsOf(panel).map((row) => row.title)).not.toContain('Take out the recycling');
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 'v1']);
    expect(text(more(card))).toBe('+2 more');
  });

  it('keeps drawing a row it checked as a reopen of it is taken back or refused', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const ring = `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] input`;
    // Checked in the sidebar, and confirmed: it keeps its slot, checked (spec §6.7).
    await press(card, ring);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS + 100);
    at.fake.calls[at.fake.calls.length - 1].resolve();
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((item) =>
        (item as { uid: string }).uid === 'b1' ? { ...item, status: 'completed' } : item,
      ),
    );
    await vi.advanceTimersByTimeAsync(100);
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1']);
    // Reopened, and taken back within its window: still its row, checked, not a placeholder.
    await press(card, ring);
    await press(card, ring);
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1']);
    expect($<HTMLInputElement>(card, ring)?.checked).toBe(true);
    // Reopened again, and refused: still its row, saying so.
    await press(card, ring);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS + 100);
    at.fake.calls[at.fake.calls.length - 1].reject({ code: 'failed', message: 'Refused' });
    await vi.advanceTimersByTimeAsync(100);
    await settle([card]);
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1']);
    expect(
      text($(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] .todo-line-status`)),
    ).toMatch(/^Not saved/);
  });

  it('lets a row go under it, completed elsewhere, that the sidebar took back', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] input`);
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] input`);
    expect(at.fake.calls).toHaveLength(0);
    // Taken back, it is no longer the sidebar's: completed on another device under a peek, it
    // leaves both.
    const panel = await peek(card, at, `list:${CHORES}`);
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((item) =>
        (item as { uid: string }).uid === 'b1' ? { ...item, status: 'completed' } : item,
      ),
    );
    await settle([card, panel]);
    expect(rowsOf(panel).map((row) => row.title)).not.toContain('Bins out');
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 't1', 'v1']);
  });

  it('lets a row go under it, checked off there, whose sidebar check was refused', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    // Checked in the sidebar and refused: open again, saying so.
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] input`);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS + 100);
    at.fake.calls[at.fake.calls.length - 1].reject({ code: 'failed', message: 'Refused' });
    await vi.advanceTimersByTimeAsync(100);
    await settle([card]);
    // Checked off in the peek, it is the peek's check-off, and leaves both once it lands.
    const panel = await peek(card, at, `list:${CHORES}`);
    bodyOf(panel, 'Bins out')!
      .closest('.todo-row')!
      .querySelector<HTMLInputElement>('input.todo-ring')!
      .click();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS + 100);
    at.fake.calls[at.fake.calls.length - 1].resolve();
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((item) =>
        (item as { uid: string }).uid === 'b1' ? { ...item, status: 'completed' } : item,
      ),
    );
    await vi.advanceTimersByTimeAsync(100);
    await settle([card, panel]);
    expect(rowsOf(panel).map((row) => row.title)).not.toContain('Bins out');
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 't1', 'v1']);
  });

  it('says All done in a block whose every row leaves under a peek of another', async () => {
    const at = home();
    // Shopping holds one to-do, so it draws no "+N more".
    const card = await mount(CARD, at, 1200, { shopping: [SHOPPING_ITEMS[0]] });
    await measure(card, { height: 325 });
    expect(drawn(card, `list:${SHOPPING}`)).toEqual(['milk']);
    expect(more(card)).not.toBeNull();
    // What the room left gives each part, and where the panel ends, held with the plan (605).
    const fit = $(card, '.todo-sb')!.getAttribute('style');
    expect(fit).toContain('--todo-sb-give-row');
    const panel = await peek(card, at, `list:${CHORES}`);
    // Completed on another device while Chores' peek is open: the block says so, as one planned
    // empty does, rather than drawing its header alone.
    at.fake.push(SHOPPING, [{ ...SHOPPING_ITEMS[0], status: 'completed' }]);
    await settle([card, panel]);
    expect(drawn(card, `list:${SHOPPING}`)).toEqual([]);
    expect(text($(card, `[data-block-key="list:${SHOPPING}"] .todo-sb-status`))).toBe('All done');
    // A row leaving under the peek moves neither the fit nor the panel's end.
    expect($(card, '.todo-sb')!.getAttribute('style')).toBe(fit);
  });

  it('draws a row in its slot as the peek does while its check-off ends unconfirmed', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const panel = await peek(card, at, `list:${CHORES}`);
    bodyOf(panel, 'Bins out')!
      .closest('.todo-row')!
      .querySelector<HTMLInputElement>('input.todo-ring')!
      .click();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS + 100);
    // Seen in the list's snapshot, but never answered: it ends unknown.
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((item) =>
        (item as { uid: string }).uid === 'b1' ? { ...item, status: 'completed' } : item,
      ),
    );
    await vi.advanceTimersByTimeAsync(SEND_TIMEOUT + 100);
    await settle([card, panel]);
    // Both keep it, checked and saying so.
    expect(rowsOf(panel).map((row) => row.title)).toContain('Bins out');
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1']);
    expect(text($(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] .todo-line-status`))).toBe(
      'Not confirmed yet',
    );
    // Once that has been said, both let it go together, the next to-do taking its slot.
    await vi.advanceTimersByTimeAsync(SETTLED_CLEAR_MS);
    await settle([card, panel]);
    expect(rowsOf(panel).map((row) => row.title)).not.toContain('Bins out');
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 't1', 'v1']);
  });

  it('keeps a row Home Assistant refuses in its sidebar slot and in the peek alike', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const panel = await peek(card, at, `list:${CHORES}`);
    bodyOf(panel, 'Bins out')!
      .closest('.todo-row')!
      .querySelector<HTMLInputElement>('input.todo-ring')!
      .click();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS + 100);
    await settle([card, panel]);
    at.fake.calls[at.fake.calls.length - 1].reject({ code: 'failed', message: 'Refused' });
    await vi.advanceTimersByTimeAsync(100);
    await settle([card, panel]);
    // Open again where it was in both, the row the sidebar draws next still under "+N more".
    expect(rowsOf(panel).map((row) => row.title)).toContain('Bins out');
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1']);
    expect(text(more(card))).toBe('+3 more');
    expect(
      $<HTMLInputElement>(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] input`)?.checked,
    ).toBe(false);
  });

  it('lets a row go under it that was checked in the sidebar and taken back', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    // Checked in the sidebar, and taken back within its window: nothing was sent.
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] input`);
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] input`);
    expect(at.fake.calls).toHaveLength(0);
    // Then checked off in the peek: it is the peek's check-off, and leaves both.
    const panel = await peek(card, at, `list:${CHORES}`);
    bodyOf(panel, 'Bins out')!
      .closest('.todo-row')!
      .querySelector<HTMLInputElement>('input.todo-ring')!
      .click();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS + 100);
    at.fake.calls[at.fake.calls.length - 1].resolve();
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((item) =>
        (item as { uid: string }).uid === 'b1' ? { ...item, status: 'completed' } : item,
      ),
    );
    await vi.advanceTimersByTimeAsync(100);
    await settle([card, panel]);
    expect(rowsOf(panel).map((row) => row.title)).not.toContain('Bins out');
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 't1', 'v1']);
  });

  it('leaves a row checked off in the sidebar itself in its slot while it is open', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    await press(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] input`);
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS + 100);
    await settle([card]);
    const panel = await peek(card, at, `list:${CHORES}`);
    // Its write lands while the peek is open: the sidebar's own check-off keeps its slot until the
    // hold lets go (spec §6.7).
    at.fake.calls[at.fake.calls.length - 1].resolve();
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((item) =>
        (item as { uid: string }).uid === 'b1' ? { ...item, status: 'completed' } : item,
      ),
    );
    await vi.advanceTimersByTimeAsync(100);
    await settle([card, panel]);
    expect(drawn(card, `list:${CHORES}`)).toEqual(['w1', 'b1', 't1']);
    expect(
      $<HTMLInputElement>(card, `[data-key="${CSS.escape(key(CHORES, 'b1'))}"] input`)?.checked,
    ).toBe(true);
  });

  it('hands focus on from a row its check-off took away', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const panel = await peek(card, at, `list:${CHORES}`);
    // Pressed with a pointer, its ring keeps focus but not the window, which only keyboard focus
    // holds open; the row leaves once the write lands and hands focus down the chain.
    const ring = bodyOf(panel, 'Vacuum')!
      .closest('.todo-row')!
      .querySelector('input.todo-ring') as HTMLInputElement;
    ring.focus();
    ring.click();
    await vi.advanceTimersByTimeAsync(TODO_GRACE_MS + 100);
    at.fake.calls[at.fake.calls.length - 1].resolve();
    at.fake.push(
      CHORES,
      CHORE_ITEMS.map((item) =>
        (item as { uid: string }).uid === 'v1' ? { ...item, status: 'completed' } : item,
      ),
    );
    await vi.advanceTimersByTimeAsync(100);
    await settle([card, panel]);
    expect(rowsOf(panel).map((each) => each.title)).not.toContain('Vacuum');
    expect(focusedTitle(panel)).toBe('Paint the fence');
  });

  it('washes Lists mode’s "+N more" in its list’s accent color, and leaves Today’s neutral', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await measure(card, { height: 400 });
    const choresMore = $(card, `[data-block-key="list:${CHORES}"] > button.todo-sb-more`)!;
    expect(choresMore.style.getPropertyValue('--calendar-card-todo-ring')).toMatch(/purple/);

    await press(card, '.todo-sb-segment[data-mode="today"]');
    await measure(card, { height: 220 });
    const todayMore = $(card, 'button.todo-sb-more');
    expect(todayMore?.style.getPropertyValue('--calendar-card-todo-ring')).toBe('');
  });
});
