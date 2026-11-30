/**
 * Where today's overdue entry goes beside a narrow month's Day List header (backlog item 507): on
 * the day's line where the day's name, at its least, and the entry as wide as it draws share it,
 * else under the name. The header and the entry are the list's own children, so nothing wraps
 * them; `todos.js` measures the entry and marks it `data-under`. happy-dom lays nothing out, so
 * the sizes are handed in as a browser computes them, and the observer records what it watches.
 * In a file of its own, so the observer `todos.js` makes on first use is this one.
 *
 * Friday, November 20, 2026, 10:00 UTC. Every name is invented.
 */

import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { pushed } from './helpers/todo-fakes';
import { ANNA, CHORES, type Card, type Home, home, useMoveCard } from './helpers/todo-move-card';
import { deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import { cardStyles } from '../src/rendering/styles';
import { todoStyles } from '../src/todos/styles';
import * as Loader from '../src/utils/todos-loader';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

/** An observer that records what it watches, for the test to call; made by {@link watching}. */
interface Watch {
  readonly watched: Set<Element>;
  readonly callback: (entries: Array<{ target: Element }>) => void;
}

/** Every one made in this file: `todos.js` makes its own once and keeps it across tests. */
const made: Watch[] = [];

/**
 * The observer the page has, the recorder's, recording what each one watches as well, so the
 * card's own width still arrives through it.
 */
function watching(): void {
  const Base = globalThis.ResizeObserver as unknown as new (
    callback: (entries: Array<{ target: Element }>) => void,
  ) => { observe(target: Element): void; unobserve(target: Element): void };
  class Recorded extends Base implements Watch {
    readonly watched = new Set<Element>();
    constructor(readonly callback: (entries: Array<{ target: Element }>) => void) {
      super(callback);
      made.push(this);
    }
    observe(target: Element) {
      super.observe(target);
      this.watched.add(target);
    }
    unobserve(target: Element) {
      super.unobserve(target);
      this.watched.delete(target);
    }
  }
  vi.stubGlobal('ResizeObserver', Recorded);
}

/** The watch that holds the entry, and the entry. */
const entryWatch = (card: Card) => {
  const after = card.shadowRoot!.querySelector<HTMLElement>('.month-day-list > .todo-dl-after');
  return { after, watch: made.find((each) => after && each.watched.has(after)) };
};

/** The sizes a browser computes, for the list, its header and the entry. */
function sized(sizes: { line: number; font: number; entry: number; padding?: number }) {
  const real = window.getComputedStyle.bind(window);
  return vi.spyOn(window, 'getComputedStyle').mockImplementation((element: Element) => {
    const of = (values: Record<string, string>) =>
      ({
        ...values,
        getPropertyValue: (name: string) => values[name] ?? '',
      }) as unknown as CSSStyleDeclaration;
    if (element.matches('.month-day-list')) {
      return of({
        width: `${sizes.line}px`,
        paddingInlineStart: '0px',
        paddingInlineEnd: '0px',
        borderInlineStartWidth: '0px',
        borderInlineEndWidth: '0px',
        fontSize: `${sizes.font}px`,
      });
    }
    if (element.matches('.month-day-list-header')) {
      const padding = `${sizes.padding ?? 0}px`;
      return of({
        fontSize: `${sizes.font}px`,
        paddingInlineStart: padding,
        paddingInlineEnd: padding,
      });
    }
    if (element.matches('.todo-dl-after')) {
      return of({ width: `${sizes.entry}px`, '--todo-dl-gap': '8px' });
    }
    return real(element);
  });
}

/** A to-do due two days ago, which today's entry counts. */
const LATE = pushed('l1', 'Return the parcel', { due: '2026-11-18' });

describe('today’s overdue entry beside a narrow month’s Day List header', () => {
  useMoveCard();
  let at: Home;

  beforeEach(() => {
    watching();
    at = home();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  /** A narrow month, its Day List on today, `todos.js` in and Chores delivered. */
  async function narrow(): Promise<Card> {
    const card = document.createElement('calendar-card-pro-dev') as Card;
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      view: 'month',
      todo_lists: [CHORES],
    });
    card.hass = at.hass;
    document.body.appendChild(card);
    await settle([card]);
    deliverWidth(card, 375);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    await Promise.allSettled(
      vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value),
    );
    await settle([card]);
    at.fake.push(CHORES, [LATE]);
    await settle([card]);
    return card;
  }

  it('goes under the day’s name where the name at its least and the entry do not share the line', async () => {
    const card = await narrow();
    const { after, watch } = entryWatch(card);
    expect(after).not.toBeNull();
    // Its list is watched too, once the entry is in it, so a list that narrows moves it as an
    // entry that widens does.
    expect(watch!.watched.has(after!.parentElement!)).toBe(true);
    // The line the report found too narrow: 220px, the name's least 7em of 14px, a translated
    // entry 177.58px wide. 98 + 8 + 177.58 > 220.
    const narrowed = sized({ line: 220, font: 14, entry: 177.58 });
    watch!.callback([{ target: after!.parentElement! }]);
    // Placed on the next frame, never from the observer's own callback.
    expect(after!.hasAttribute('data-under')).toBe(false);
    vi.advanceTimersToNextFrame();
    expect(after!.hasAttribute('data-under')).toBe(true);
    narrowed.mockRestore();
    // A wider line holds both: 98 + 8 + 177.58 <= 320.
    const widened = sized({ line: 320, font: 14, entry: 177.58 });
    watch!.callback([{ target: after! }]);
    vi.advanceTimersToNextFrame();
    expect(after!.hasAttribute('data-under')).toBe(false);
    widened.mockRestore();
    // A header that adds an event keeps 6px inside at either end for its ring (backlog item 532),
    // which the name's least does not give up: 98 + 12 + 8 + 177.58 > 290 >= 98 + 8 + 177.58.
    const padded = sized({ line: 290, font: 14, entry: 177.58, padding: 6 });
    watch!.callback([{ target: after! }]);
    vi.advanceTimersToNextFrame();
    expect(after!.hasAttribute('data-under')).toBe(true);
    padded.mockRestore();
    const unpadded = sized({ line: 290, font: 14, entry: 177.58 });
    watch!.callback([{ target: after! }]);
    vi.advanceTimersToNextFrame();
    expect(after!.hasAttribute('data-under')).toBe(false);
    unpadded.mockRestore();
    // Where the line is less than the name's least, the name takes it all and the entry goes under.
    const tiny = sized({ line: 90, font: 16, entry: 40 });
    watch!.callback([{ target: after! }]);
    vi.advanceTimersToNextFrame();
    expect(after!.hasAttribute('data-under')).toBe(true);
    tiny.mockRestore();
  });

  it('is placed as it is drawn, before the browser paints it', async () => {
    const reported = sized({ line: 220, font: 14, entry: 177.58 });
    const card = await narrow();
    const { after } = entryWatch(card);
    // No observer has reported anything and no frame has passed: placed a microtask after Lit
    // put it in its list.
    expect(after!.hasAttribute('data-under')).toBe(true);
    reported.mockRestore();
  });

  it('lets an entry go once it leaves the page, and its list', async () => {
    const card = await narrow();
    const { after, watch } = entryWatch(card);
    const list = after!.parentElement!;
    at.fake.push(CHORES, []);
    await settle([card]);
    expect(after!.isConnected).toBe(false);
    watch!.callback([{ target: after! }, { target: list }]);
    expect(watch!.watched.has(after!)).toBe(false);
    expect(watch!.watched.has(list)).toBe(false);
  });

  it('places it from the stylesheet alone: under the name, the name the whole line', async () => {
    const card = await narrow();
    const rules = [...card.shadowRoot!.adoptedStyleSheets]
      .flatMap((sheet) => [...sheet.cssRules])
      .filter((rule): rule is CSSStyleRule => 'selectorText' in rule);
    const of = (selector: string) =>
      rules.find((rule) => rule.selectorText === selector)?.style.cssText ?? '';
    expect(of('.month-day-list > .todo-dl-after[data-under]')).toContain(
      'grid-area: 2 / 1 / auto / -1',
    );
    expect(
      of('.month-day-list:has(> .todo-dl-after[data-under]) > .month-day-list-header'),
    ).toContain('grid-column: 1 / -1');
  });
});

/**
 * The thresholds at which the entry gives up its words are English's, measured with the name at
 * its least, 7em. A header that adds an event keeps padding inside for its ring (backlog item 532),
 * so its list asks the same questions of a container 2 × that padding wider.
 */
describe('the entry’s thresholds beside a header that adds an event', () => {
  it('are the others’ widened by the header’s padding at both ends', () => {
    const [padding] = declarations(cardStyles.cssText)
      .filter(
        (each) =>
          each.at.length === 0 &&
          each.selectors.includes('.month-day-list-header.day-add-button') &&
          each.property === 'padding-inline',
      )
      .map((each) => parseFloat(each.value));
    expect(padding).toBe(6);
    const sheet = todoStyles(css).cssText.replace(/\s+/g, ' ');
    expect(sheet).toContain(
      '.month-day-list:has(> .todo-dl-after):has(> .month-day-list-header.day-add-button) { container-name: todo-dl-head-add; }',
    );
    for (const width of ['15em', '19em']) {
      expect(sheet).toContain(`@container todo-dl-head (width < ${width})`);
      expect(sheet).toContain(
        `@container todo-dl-head-add (width < calc(${width} + ${padding * 2}px))`,
      );
    }
  });
});
