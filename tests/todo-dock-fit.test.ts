/**
 * The sidebar's fit check against the layouts' own width rules (spec §6.2, backlog item 476):
 * beside a docked sidebar, Columns and Grid keep their form, fitted at the calendar column's width
 * by the same fit the card makes of its own width, so they may draw fewer days there, and the
 * sidebar does not dock where they would fall back to List. Each case runs a card with lists, the
 * same card without, and a mirror of it without lists given the width the first card's layout
 * has (the calendar column's beside a drawn sidebar), side by side through the same widths,
 * growing and then shrinking past each threshold, and compares what each draws at every step.
 */

import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { declarations } from './helpers/css-declarations';
import { choiceKey, readWidth, writeView } from './helpers/device-choice';
import { clearDocumentCache } from './helpers/dock-month';
import { pickView } from './helpers/pick-view';
import { fakeTodoHass } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import * as TodoConfig from '../src/config/todo-config';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import { HOLD_MS } from '../src/todos/drag';
import { todoStyles } from '../src/todos/styles';
import * as Loader from '../src/utils/todos-loader';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  preview: boolean;
  requestedView: string;
  effectiveView: string;
  updateComplete: Promise<unknown>;
};

type PagingCard = Card & { _pages: { goToPage(day: Date): void; pageRequested: string | null } };

const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const CHORES = 'todo.chores';
const WIDTH_CARD = {
  type: 'custom:calendar-card-pro',
  entities: [ANNA],
  view: 'list',
  todo_lists: [CHORES],
  toolbar: { show: true, reset: true },
};

let recorder: Recorder;

beforeEach(() => {
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  recorder.install();
  localStorage.clear();
});

afterEach(() => {
  document.body.replaceChildren();
  // A date format the card keeps holds the clock it was made under, and that one every timer still to run,
  // with the card that set it: the file came to the heap's limit with cards long gone from the page.
  vi.clearAllTimers();
  recorder.uninstall();
  vi.useRealTimers();
  clearDocumentCache();
});

/** Home Assistant with one calendar and one list. */
function home(): Types.Hass {
  const fake = fakeTodoHass({
    lists: { [CHORES]: { state: '0', attributes: { supported_features: 127 } } },
  });
  return {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: { entity_id: ANNA, state: 'off', attributes: { friendly_name: 'Anna' } },
      [BEN]: { entity_id: BEN, state: 'off', attributes: { friendly_name: 'Ben' } },
    },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callApi: () => Promise.resolve([]),
    callService: () => {},
  } as unknown as Types.Hass;
}

/** Mounts a card, unmeasured. */
async function mount(config: Record<string, unknown>, hass: Types.Hass): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...config });
  card.hass = hass;
  document.body.appendChild(card);
  await settle([card]);
  return card;
}

/** Gives both cards a width, and waits for it to settle and `todos.js` to land. */
async function widen(cards: Card[], width: number): Promise<void> {
  for (const card of cards) deliverWidth(card, width);
  await vi.advanceTimersByTimeAsync(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle(cards);
}

/** What a card draws: its layout, its day columns, and whether the sidebar docks. */
function drawn(card: Card): { view: string; days: number; docked: boolean } {
  const root = card.shadowRoot!;
  return {
    view: card.effectiveView,
    days: root.querySelectorAll('.day-column, .grid-day-header').length,
    docked: !!root.querySelector('.todo-sidebar'),
  };
}

function divider(card: Card) {
  return card.shadowRoot!.querySelector<HTMLElement>('.todo-resize');
}

function displayedWidth(card: Card) {
  return card.shadowRoot!.querySelector<HTMLElement>('.todo-sidebar')?.style.inlineSize;
}

async function resizeKey(card: Card, key: string, shiftKey = false) {
  divider(card)!.dispatchEvent(
    new KeyboardEvent('keydown', {
      key,
      shiftKey,
      bubbles: true,
      composed: true,
      cancelable: true,
    }),
  );
  await settle([card]);
}

/** The fingerprint a card keys its device's choices by: its configuration in v8's shape's. */
const cardFingerprint = (config: unknown): string => choiceKey(config);

describe('the sidebar width', () => {
  it('does not activate storage or render a divider on a card without lists', async () => {
    const card = await mount({ view: 'list', todos: { sidebar_width: 340 } }, home());
    await widen([card], 1040);
    expect(divider(card)).toBeNull();
    expect(recorder.storageCalls).not.toContain('getItem calendar_card_pro_card_memory');
  });

  it('uses the YAML default, previews mouse moves, snaps to the baseline, and resets', async () => {
    const config = { ...WIDTH_CARD, todos: { sidebar_width: 301 } };
    const key = cardFingerprint(config);
    const card = await mount(config, home());
    await widen([card], 1040);
    expect(displayedWidth(card)).toBe('301px');
    const separator = divider(card)!;
    expect(separator.getAttribute('role')).toBe('separator');
    expect(separator.getAttribute('aria-controls')).toBe('todo-sidebar');
    expect(separator.getAttribute('aria-valuetext')).toBe('Card default · 301 px');
    const pointer = (type: string, clientX: number, pointerType = 'mouse') =>
      separator.dispatchEvent(
        new PointerEvent(type, { clientX, pointerId: 8, pointerType, button: 0, cancelable: true }),
      );
    const move = async (x: number) => {
      pointer('pointermove', x);
      vi.advanceTimersToNextFrame();
      await settle([card]);
    };
    pointer('pointerdown', 300);
    await move(305);
    expect(displayedWidth(card)).toBe('301px');
    await move(355);
    expect(displayedWidth(card)).toBe('356px');
    expect(readWidth(key)).toBeUndefined();
    await resizeKey(card, 'Escape');
    expect(displayedWidth(card)).toBe('301px');
    pointer('pointerdown', 300);
    pointer('pointerup', 420);
    await settle([card]);
    expect(displayedWidth(card)).toBe('421px');
    expect(readWidth(key)).toBe(421);
    expect(separator.hasAttribute('data-custom')).toBe(true);
    expect(separator.querySelector('.todo-resize-tick')).toBeNull();
    pointer('pointerdown', 420);
    pointer('pointerup', 421);
    await settle([card]);
    expect(displayedWidth(card)).toBe('421px');
    separator.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await settle([card]);
    expect(displayedWidth(card)).toBe('421px');
    pointer('pointerdown', 420);
    pointer('pointerup', 420);
    separator.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await settle([card]);
    expect(displayedWidth(card)).toBe('301px');
    expect(readWidth(key)).toBeUndefined();
  });

  it('uses logical arrow directions in RTL, batches keyboard changes, and returns to Automatic', async () => {
    const config = { ...WIDTH_CARD, language: 'he' };
    const key = cardFingerprint(config);
    const card = await mount(config, home());
    await widen([card], 1040);
    divider(card)!.style.direction = 'rtl';
    await resizeKey(card, 'ArrowLeft', true);
    expect(displayedWidth(card)).toBe('349px');
    expect(readWidth(key)).toBeUndefined();
    vi.advanceTimersByTime(400);
    expect(readWidth(key)).toBe(349);
    await resizeKey(card, 'Home');
    expect(displayedWidth(card)).toBe('180px');
    await resizeKey(card, 'ArrowLeft', true);
    expect(displayedWidth(card)).toBe('228px');
    await resizeKey(card, 'ArrowLeft', true);
    expect(displayedWidth(card)).toBe('276px');
    await resizeKey(card, 'ArrowLeft', true);
    expect(displayedWidth(card)).toBe('301px');
    expect(divider(card)!.hasAttribute('data-custom')).toBe(false);
    await resizeKey(card, 'End');
    expect(displayedWidth(card)).toBe('440px');
    await resizeKey(card, 'Enter');
    expect(displayedWidth(card)).toBe('301px');
    vi.advanceTimersByTime(400);
    expect(readWidth(key)).toBeUndefined();
  });

  it('can narrow from Automatic at 760 px and restores that same 256 px default', async () => {
    const card = await mount(WIDTH_CARD, home());
    await widen([card], 760);
    expect(displayedWidth(card)).toBe('256px');
    await resizeKey(card, 'Home');
    expect(displayedWidth(card)).toBe('180px');
    expect(card.shadowRoot!.querySelector('.todo-sidebar')?.hasAttribute('data-narrow')).toBe(true);
    await resizeKey(card, 'Enter');
    expect(displayedWidth(card)).toBe('256px');
    expect(card.shadowRoot!.querySelector('.todo-sidebar')?.hasAttribute('data-narrow')).toBe(
      false,
    );
  });

  it('leaves modified browser shortcuts alone when the divider has focus', async () => {
    const card = await mount(WIDTH_CARD, home());
    await widen([card], 1040);
    const separator = divider(card)!;
    separator.focus();
    for (const modifier of ['altKey', 'ctrlKey', 'metaKey']) {
      expect(
        separator.dispatchEvent(
          new KeyboardEvent('keydown', { key: 'ArrowLeft', [modifier]: true, cancelable: true }),
        ),
      ).toBe(true);
    }
    await settle([card]);
    expect(displayedWidth(card)).toBe('301px');
  });

  it('scopes the saved width to the view path and YAML, ignoring it in preview', async () => {
    const config = { ...WIDTH_CARD, todos: { sidebar_width: 310 } };
    const path = location.pathname;
    try {
      const card = await mount(config, home());
      await widen([card], 1040);
      await resizeKey(card, 'End');
      card.remove(); // Flush a keyboard change even when leaving before the idle timer.
      const same = await mount(config, home());
      const changed = await mount({ ...config, title: 'Household' }, home());
      await widen([same, changed], 1040);
      expect(displayedWidth(same)).toBe('440px');
      expect(displayedWidth(changed)).toBe('310px');
      same.preview = true;
      await settle([same]);
      expect(displayedWidth(same)).toBe('310px');
      expect(divider(same)).toBeNull();
      same.preview = false;
      await settle([same]);
      expect(displayedWidth(same)).toBe('440px');
      await widen([same], 760);
      expect(displayedWidth(same)).toBe('320px');
      await widen([same], 1040);
      expect(displayedWidth(same)).toBe('440px');
      history.replaceState(null, '', `${path.replace(/\/$/, '')}/other-view`);
      const other = await mount(config, home());
      await widen([other], 1040);
      expect(displayedWidth(other)).toBe('310px');
      history.replaceState(null, '', path);
      await widen([same], 600);
      expect(divider(same)).toBeNull();
      const calls = recorder.storageCalls.length;
      same.shadowRoot!.querySelector<HTMLElement>('.reset-button')!.click();
      await settle([same]);
      const writes = recorder.storageCalls
        .slice(calls)
        .filter((call) => /^(set|remove)Item calendar_card_pro_card_memory/.test(call));
      expect(writes).toHaveLength(1);
      await widen([same], 1040);
      expect(displayedWidth(same)).toBe('310px');
      expect(readWidth(cardFingerprint(config), path)).toBeUndefined();
    } finally {
      history.replaceState(null, '', path);
    }
  });

  it.each([
    ['column', 'column'],
    ['grid', 'time_grid'],
  ])('keeps %s docked and Automatic open at the card baseline', async (view, sizing) => {
    const config = { ...WIDTH_CARD, view, days_to_show: 7, [sizing]: { min_day_width: '175px' } };
    const card = await mount(config, home());
    const control = await mount(config, home());
    await widen([card], 1040);
    await resizeKey(card, 'End');
    expect(displayedWidth(card)).toBe('440px');
    await widen([card, control], 960);
    expect(drawn(control)).toMatchObject({ view, docked: true });
    expect(drawn(control).days).toBeGreaterThanOrEqual(3);
    expect(drawn(card)).toMatchObject({ view, docked: true });
    expect(drawn(card).days).toBeLessThan(3);
    expect(displayedWidth(card)).toBe('432px');
  });

  it.each([
    ['column', 'column', 'list'],
    ['grid', 'time_grid', 'cramp'],
  ])('caps %s before the minimum days would fall back or cramp', async (view, sizing, fallback) => {
    const card = await mount(
      {
        ...WIDTH_CARD,
        view,
        days_to_show: 7,
        [sizing]: { min_day_width: '175px', min_days_to_show: 3, min_days_fallback: fallback },
      },
      home(),
    );
    await widen([card], 1400);
    await resizeKey(card, 'End');
    expect(displayedWidth(card)).toBe('440px');
    await widen([card], 1040);
    expect(drawn(card)).toEqual({ view, docked: true, days: 3 });
    expect(Number.parseInt(displayedWidth(card)!, 10)).toBeLessThan(440);
    expect(Number.parseInt(displayedWidth(card)!, 10)).toBeGreaterThan(301);
  });

  it.each([
    ['column', 'column', 'list'],
    ['grid', 'time_grid', 'cramp'],
  ])(
    'docks %s on first load even when the authored width needs clamping',
    async (view, sizing, fallback) => {
      const card = await mount(
        {
          ...WIDTH_CARD,
          view,
          days_to_show: 7,
          todos: { sidebar: 'open', sidebar_width: 440 },
          [sizing]: { min_day_width: '175px', min_days_to_show: 3, min_days_fallback: fallback },
        },
        home(),
      );
      await widen([card], 1040);
      expect(drawn(card)).toEqual({ view, docked: true, days: 3 });
      expect(Number.parseInt(displayedWidth(card)!, 10)).toBeLessThan(440);
      expect(Number.parseInt(displayedWidth(card)!, 10)).toBeGreaterThan(301);
    },
  );
});

/** Widths from `from` to `to` and back, in steps. */
function sweep(from: number, to: number, step: number): number[] {
  const up: number[] = [];
  for (let width = from; width <= to; width += step) up.push(width);
  return [...up, ...[...up].reverse().slice(1)];
}

const CASES: ReadonlyArray<[string, Record<string, unknown>, number, number]> = [
  ['Columns with 4 days', { view: 'column', days_to_show: 4 }, 720, 1400],
  ['Columns with 7 days', { view: 'column', days_to_show: 7 }, 720, 1600],
  ['Grid with 7 days', { view: 'grid', days_to_show: 7 }, 720, 1600],
  ['Grid with 3 days', { view: 'grid', days_to_show: 3 }, 720, 1200],
  ['Grid with 7 days, right to left', { view: 'grid', days_to_show: 7, language: 'he' }, 720, 1600],
];

/** What one step of a sweep drew, for the failure message. */
function line(width: number, lists: ReturnType<typeof drawn>, plain: ReturnType<typeof drawn>) {
  return `${width}: ${lists.view}/${lists.days}${lists.docked ? ' docked' : ''} vs ${plain.view}/${plain.days}`;
}

describe('the sidebar’s own edge', () => {
  type Press = { pointerType?: string; y?: number; isPrimary?: boolean };
  const press = (target: Element, type: string, x: number, options: Press = {}) =>
    target.dispatchEvent(
      new PointerEvent(type, {
        clientX: x,
        clientY: options.y ?? 200,
        pointerId: 12,
        pointerType: options.pointerType ?? 'touch',
        isPrimary: options.isPrimary ?? true,
        button: 0,
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );
  const prevented = (target: Element, type: string) => {
    const event = new Event(type, { bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    return event.defaultPrevented;
  };
  const step = async (card: Card) => {
    vi.advanceTimersToNextFrame();
    await settle([card]);
  };
  const config = { ...WIDTH_CARD, todos: { sidebar_width: 301 } };
  const key = () => cardFingerprint(config);

  it('sits on the sidebar’s edge in both reading directions', () => {
    const rules = declarations(todoStyles(css).cssText).filter((decl) =>
      decl.selectors.some((selector) => /\.todo-resize(-tick)?\b/.test(selector)),
    );
    const value = (selector: string, property: string, at = '') =>
      rules.find(
        (decl) =>
          decl.selectors.includes(selector) && decl.property === property && decl.at.join() === at,
      )?.value;
    // Placed by logical properties alone, so a reading direction mirrors it with the sidebar.
    expect(
      rules.filter((decl) =>
        /^(left|right|margin-(left|right)|padding-(left|right))$/.test(decl.property),
      ),
    ).toEqual([]);
    expect(value('.todo-resize', 'inset-inline-start')).toBe(
      'calc(var(--todo-separator-offset) - var(--todo-resize-inside))',
    );
    expect(value('.todo-resize', 'inline-size')).toBe(
      'calc(var(--todo-resize-inside) + var(--todo-resize-outside))',
    );
    // Both sides of the edge, for a mouse and where a finger may press.
    expect([
      value('.todo-resize', '--todo-resize-inside'),
      value('.todo-resize', '--todo-resize-outside'),
    ]).toEqual(['4px', '4px']);
    expect([
      value('.todo-resize', '--todo-resize-inside', '@media (any-pointer: coarse)'),
      value('.todo-resize', '--todo-resize-outside', '@media (any-pointer: coarse)'),
    ]).toEqual(['6px', 'var(--todo-resize-gap)']);
    // The mouse's grip, and the keyboard's ring, sit 4px either side of the edge for any pointer.
    expect(value('.todo-resize-grip', 'inset-inline-start')).toBe(
      'calc(var(--todo-resize-inside) - 4px)',
    );
    expect(value('.todo-resize-grip', 'inline-size')).toBe('8px');
    expect(value('.todo-resize-grip', 'cursor')).toBe('col-resize');
    expect(value('.todo-resize', 'cursor')).toBeUndefined();
    // No guide line in the gap, at rest or on hover: the cursor alone marks the edge, and the
    // edge's line shows only while a finger holds it or a drag is under way.
    expect(rules.filter((decl) => decl.selectors.some((s) => s.includes(':hover')))).toEqual([]);
    expect(
      rules
        .filter((decl) => decl.property === 'opacity' && !decl.at.length)
        .map((decl) => [decl.selectors.join(), decl.value]),
    ).toEqual([
      ['.todo-resize::before', '0'],
      ['.todo-resize.holding::before', '1'],
      ['.todo-resize.resizing::before', '1'],
    ]);
  });

  it.each([
    ['ltr', 1],
    ['rtl', -1],
  ])('drags the edge with a mouse in %s', async (direction, sign) => {
    const card = await mount(config, home());
    await widen([card], 1040);
    const separator = divider(card)!;
    separator.style.direction = direction;
    press(separator, 'pointerdown', 300, { pointerType: 'mouse' });
    press(separator, 'pointermove', 300 + sign * 50, { pointerType: 'mouse' });
    await step(card);
    expect(displayedWidth(card)).toBe('351px');
    press(separator, 'pointerup', 300 + sign * 50, { pointerType: 'mouse' });
    await settle([card]);
    expect(readWidth(key())).toBe(351);
  });

  it.each([
    ['touch', 'ltr', 1],
    ['touch', 'rtl', -1],
    ['pen', 'ltr', 1],
  ])('drags the edge with %s after a hold, in %s', async (pointerType, direction, sign) => {
    const card = await mount(config, home());
    await widen([card], 1040);
    const separator = divider(card)!;
    separator.style.direction = direction;
    const haCard = card.shadowRoot!.querySelector('ha-card')!;
    let reached = 0;
    haCard.addEventListener('pointerdown', () => reached++);
    press(separator, 'pointerdown', 300, { pointerType });
    // The edge's own press: the calendar's swipe and hold never arm for it.
    expect(reached).toBe(0);
    expect(separator.classList.contains('holding')).toBe(true);
    // Until the hold takes, the page may scroll, and the finger has nothing yet.
    expect(prevented(separator, 'touchmove')).toBe(false);
    vi.advanceTimersByTime(HOLD_MS - 50);
    press(separator, 'pointermove', 300 + sign * 3, { pointerType });
    await settle([card]);
    expect(separator.classList.contains('resizing')).toBe(false);
    expect(displayedWidth(card)).toBe('301px');
    vi.advanceTimersByTime(50);
    expect(separator.classList.contains('holding')).toBe(false);
    expect(separator.classList.contains('resizing')).toBe(true);
    // Once it has, the page and the sidebar’s swipe stay still, and no callout opens.
    expect(prevented(separator, 'touchmove')).toBe(true);
    expect(prevented(separator, 'contextmenu')).toBe(true);
    press(separator, 'pointermove', 300 + sign * 63, { pointerType });
    await step(card);
    expect(displayedWidth(card)).toBe('361px');
    press(separator, 'pointerup', 300 + sign * 63, { pointerType });
    await settle([card]);
    expect(displayedWidth(card)).toBe('361px');
    expect(readWidth(key())).toBe(361);
    expect(separator.classList.contains('resizing')).toBe(false);
    expect(prevented(separator, 'touchmove')).toBe(false);
  });

  it('never resizes for a short press, a swipe, a scroll or a second finger', async () => {
    const card = await mount(config, home());
    await widen([card], 1040);
    const separator = divider(card)!;
    const still = async () => {
      vi.advanceTimersByTime(HOLD_MS * 2);
      await step(card);
      expect(separator.classList.contains('resizing')).toBe(false);
      expect(separator.classList.contains('holding')).toBe(false);
      expect(displayedWidth(card)).toBe('301px');
    };
    // A tap.
    press(separator, 'pointerdown', 300);
    vi.advanceTimersByTime(HOLD_MS / 2);
    press(separator, 'pointerup', 300);
    await still();
    // A sideways swipe that sets off before the hold takes.
    press(separator, 'pointerdown', 300);
    vi.advanceTimersByTime(50);
    press(separator, 'pointermove', 312);
    await still();
    press(separator, 'pointermove', 380);
    press(separator, 'pointerup', 380);
    await still();
    // A scroll, which the browser takes over.
    press(separator, 'pointerdown', 300);
    press(separator, 'pointermove', 300, { y: 212 });
    press(separator, 'pointercancel', 300, { y: 212 });
    await still();
    press(separator, 'pointerdown', 300);
    press(separator, 'pointercancel', 300);
    await still();
    // A second finger.
    press(separator, 'pointerdown', 300, { isPrimary: false });
    await still();
    expect(readWidth(key())).toBeUndefined();
  });

  it('does not reset on a double-tap, but shows the way back when the hold takes', async () => {
    const card = await mount(config, home());
    await widen([card], 1040);
    await resizeKey(card, 'End');
    expect(displayedWidth(card)).toBe('440px');
    const separator = divider(card)!;
    const tap = () => {
      press(separator, 'pointerdown', 300);
      vi.advanceTimersByTime(80);
      press(separator, 'pointerup', 300);
    };
    tap();
    vi.advanceTimersByTime(100);
    tap();
    separator.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    await settle([card]);
    expect(displayedWidth(card)).toBe('440px');
    press(separator, 'pointerdown', 300);
    expect(separator.classList.contains('touch')).toBe(false);
    vi.advanceTimersByTime(HOLD_MS);
    expect(separator.classList.contains('touch')).toBe(true);
    expect(separator.querySelector('.todo-resize-arrow')?.textContent).toBe('←');
    expect(separator.querySelector('.todo-resize-touch-hint')?.textContent).toContain(
      'Card default',
    );
    press(separator, 'pointerup', 162);
    await settle([card]);
    expect(displayedWidth(card)).toBe('301px');
    expect(separator.hasAttribute('data-custom')).toBe(false);
    expect(readWidth(key())).toBeUndefined();
  });

  it('offers the mouse reset hint only after resting on the grip and removes it on leaving', async () => {
    const card = await mount(config, home());
    await widen([card], 1040);
    await resizeKey(card, 'End');
    const separator = divider(card)!;
    const grip = separator.querySelector('.todo-resize-grip')!;
    const inspecting = () => separator.classList.contains('inspect');
    grip.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'touch' }));
    vi.advanceTimersByTime(350);
    expect(inspecting()).toBe(false);
    grip.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    vi.advanceTimersByTime(349);
    expect(inspecting()).toBe(false);
    vi.advanceTimersByTime(1);
    expect(inspecting()).toBe(true);
    expect(separator.querySelector('.todo-resize-mouse-hint')?.textContent).toContain(
      'Double-click',
    );
    grip.dispatchEvent(new PointerEvent('pointerleave', { pointerType: 'mouse' }));
    expect(inspecting()).toBe(false);
  });

  it('gives a mouse only the grip where a finger’s strip is wider', async () => {
    const card = await mount(config, home());
    await widen([card], 1040);
    const separator = divider(card)!;
    const grip = separator.querySelector<HTMLElement>('.todo-resize-grip')!;
    grip.getBoundingClientRect = () => ({ left: 297, right: 305, width: 8 }) as DOMRect;
    const haCard = card.shadowRoot!.querySelector('ha-card')!;
    let reached = 0;
    haCard.addEventListener('pointerdown', () => reached++);
    // Beside the grip, in the gap a finger may hold, a mouse press is the card's as before.
    press(separator, 'pointerdown', 315, { pointerType: 'mouse' });
    expect(reached).toBe(1);
    expect(separator.classList.contains('resizing')).toBe(false);
    press(separator, 'pointerup', 315, { pointerType: 'mouse' });
    press(separator, 'pointerdown', 301, { pointerType: 'mouse' });
    expect(reached).toBe(1);
    expect(separator.classList.contains('resizing')).toBe(false);
    press(separator, 'pointerup', 341, { pointerType: 'mouse' });
    await settle([card]);
    expect(displayedWidth(card)).toBe('341px');
  });

  it('lets a second contact end a hold or a drag', async () => {
    const card = await mount(config, home());
    await widen([card], 1040);
    const separator = divider(card)!;
    const other = (pointerType = 'touch') =>
      card.shadowRoot!.querySelector('ha-card')!.dispatchEvent(
        new PointerEvent('pointerdown', {
          pointerId: 40,
          pointerType,
          isPrimary: pointerType !== 'touch',
          button: 0,
          bubbles: true,
          composed: true,
        }),
      );
    press(separator, 'pointerdown', 300);
    vi.advanceTimersByTime(HOLD_MS / 2);
    other();
    vi.advanceTimersByTime(HOLD_MS);
    expect(separator.classList.contains('resizing')).toBe(false);
    press(separator, 'pointerup', 300);
    press(separator, 'pointerdown', 300);
    vi.advanceTimersByTime(HOLD_MS);
    press(separator, 'pointermove', 360);
    await step(card);
    expect(displayedWidth(card)).toBe('361px');
    other('mouse');
    await settle([card]);
    expect(separator.classList.contains('resizing')).toBe(false);
    expect(displayedWidth(card)).toBe('301px');
    press(separator, 'pointerup', 360);
    await settle([card]);
    expect(displayedWidth(card)).toBe('301px');
    expect(readWidth(key())).toBeUndefined();
  });

  it('keeps a drag through a child’s lost capture, and follows one whose capture failed', async () => {
    const card = await mount(config, home());
    await widen([card], 1040);
    const separator = divider(card)!;
    press(separator, 'pointerdown', 300);
    vi.advanceTimersByTime(HOLD_MS);
    separator
      .querySelector('.todo-resize-grip')!
      .dispatchEvent(new PointerEvent('lostpointercapture', { pointerId: 12, bubbles: true }));
    press(separator, 'pointermove', 340);
    await step(card);
    expect(displayedWidth(card)).toBe('341px');
    press(separator, 'pointerup', 340);
    await settle([card]);
    separator.setPointerCapture = () => {
      throw new Error('no such pointer');
    };
    press(separator, 'pointerdown', 340, { pointerType: 'mouse' });
    // Released off the strip, where only the window hears it.
    document.body.dispatchEvent(
      new PointerEvent('pointerup', { clientX: 380, pointerId: 12, bubbles: true }),
    );
    await settle([card]);
    expect(separator.classList.contains('resizing')).toBe(false);
    expect(displayedWidth(card)).toBe('381px');
  });

  it('scrolls the sidebar beneath it for a wheel, not the page', async () => {
    const card = await mount(config, home());
    await widen([card], 1040);
    const separator = divider(card)!;
    const root = card.shadowRoot!;
    const scroller = root.querySelector<HTMLElement>('.todo-sb-scroll')!;
    scroller.style.overflowY = 'auto';
    Object.defineProperty(scroller, 'scrollHeight', { value: 900 });
    Object.defineProperty(scroller, 'clientHeight', { value: 300 });
    root.elementsFromPoint = () => [separator, scroller];
    const wheel = new WheelEvent('wheel', { deltaY: 40, bubbles: true, cancelable: true });
    separator.dispatchEvent(wheel);
    expect([scroller.scrollTop, wheel.defaultPrevented]).toEqual([40, true]);
    // Over the gap, nothing beneath scrolls, and the page takes the wheel.
    root.elementsFromPoint = () => [separator, separator.parentElement!];
    const gap = new WheelEvent('wheel', { deltaY: 40, bubbles: true, cancelable: true });
    separator.dispatchEvent(gap);
    expect([scroller.scrollTop, gap.defaultPrevented]).toEqual([40, false]);
  });

  it('keeps the keyboard on the separator and describes the Enter shortcut', async () => {
    const card = await mount(config, home());
    await widen([card], 1040);
    const separator = divider(card)!;
    expect(separator.getAttribute('tabindex')).toBe('0');
    await resizeKey(card, 'ArrowRight', true);
    expect(displayedWidth(card)).toBe('349px');
    const description = separator.getAttribute('aria-describedby');
    expect(separator.querySelector(`#${description}`)?.textContent).toBe('Enter to reset');
    await resizeKey(card, 'Enter');
    expect(displayedWidth(card)).toBe('301px');
  });
});

describe('the sidebar’s fit check against Columns and Grid', () => {
  it.each(CASES)(
    '%s docks where it keeps its form, drawing the days the calendar column fits',
    async (_, layout, from, to) => {
      const hass = home();
      const withLists = await mount({ ...layout, todo_lists: [CHORES] }, hass);
      const without = await mount(layout, hass);
      const mirror = await mount(layout, hass);
      const seen: string[] = [];
      let docked = 0;
      let fewer = 0;
      let states = '';
      for (const width of sweep(from, to, 8)) {
        await widen([withLists, without], width);
        const lists = drawn(withLists);
        const plain = drawn(without);
        await widen([mirror], lists.docked ? TodoConfig.calendarWidth(width) : width);
        const mirrored = drawn(mirror);
        seen.push(`${line(width, lists, plain)}, mirror ${mirrored.view}/${mirrored.days}`);
        const at = `at ${width} px, after ${seen.slice(-4).join('; ')}`;
        if (lists.docked) {
          docked += 1;
          if (lists.days < plain.days) fewer += 1;
          // Docked, the layout keeps the form it has across the card, with a day at least where
          // that form has days.
          expect(lists.view, at).toBe(plain.view);
          if (lists.view !== 'list') expect(lists.days, at).toBeGreaterThan(0);
        } else {
          // Undocked, it draws what it draws across the card.
          expect({ view: lists.view, days: lists.days }, at).toEqual({
            view: plain.view,
            days: plain.days,
          });
        }
        // Either way, what a card without lists draws at the width the layout has.
        expect({ view: lists.view, days: lists.days }, at).toEqual({
          view: mirrored.view,
          days: mirrored.days,
        });
        states += lists.docked ? '1' : '0';
      }
      // Proves the sweep reached widths where the sidebar does dock, and that it docks at most
      // once on the way up and leaves at most once on the way down, never flickering at its line.
      expect(docked, seen.join('\n')).toBeGreaterThan(0);
      expect(states, seen.join('\n')).toMatch(/^0*1+0*$/);
      // A grid of seven days draws fewer of them beside the sidebar somewhere in the sweep.
      if (layout.view === 'grid' && layout.days_to_show === 7) {
        expect(fewer, seen.join('\n')).toBeGreaterThan(0);
      }
    },
    90_000,
  );

  it.each([
    ['Columns with 4 days', { view: 'column', days_to_show: 4 }],
    [
      'paging Columns with 7 days, down to 4',
      { view: 'column', days_to_show: 7, toolbar: { show: true }, column: { min_days_to_show: 4 } },
    ],
    ['Columns with 7 days', { view: 'column', days_to_show: 7 }],
  ])(
    '%s holds still at its dock line, a pixel at a time and twice at each width',
    async (_, layout) => {
      const hass = home();
      const card = await mount({ ...layout, todo_lists: [CHORES] }, hass);
      const minimum = TodoConfig.DOCK_MIN_WIDTH;
      const stride = 8;
      const widthAt = (step: number) => minimum + step * stride;
      let low = -1;
      let high = Math.floor((1800 - minimum) / stride);
      await widen([card], widthAt(high));
      expect(drawn(card).docked, 'never docked').toBe(true);
      // Find the same coarse entry sample without drawing every narrower width first.
      // Approach each probe undocked so the return line does not affect the search.
      while (high - low > 1) {
        await widen([card], minimum - 1);
        const step = Math.floor((low + high) / 2);
        await widen([card], widthAt(step));
        if (drawn(card).docked) high = step;
        else low = step;
      }
      const line = widthAt(high);
      const start = line - 16;
      let states = '';
      const seen: string[] = [];
      for (const width of sweep(start, line + 16, 1)) {
        await widen([card], width);
        const first = drawn(card);
        await widen([card], width);
        const again = drawn(card);
        seen.push(`${width}: ${first.view}/${first.days}${first.docked ? ' docked' : ''}`);
        expect(again, `twice at ${width} px, after ${seen.slice(-4).join('; ')}`).toEqual(first);
        states += first.docked ? '1' : '0';
      }
      // It enters on the way up and leaves on the way down, the widest it leaves at narrower than
      // where it entered by the hysteresis at least.
      expect(states, seen.join('\n')).toMatch(/^0+1+0+$/);
      const enters = start + states.indexOf('1');
      const lastDocked = start + (states.length - 1 - states.lastIndexOf('1'));
      expect(line, 'a line the layout draws, above the narrowest dock').toBeGreaterThan(
        TodoConfig.DOCK_MIN_WIDTH + 16,
      );
      expect(enters - lastDocked, seen.join('\n')).toBeGreaterThanOrEqual(
        TodoConfig.DOCK_HYSTERESIS,
      );
    },
  );

  /**
   * Backlog item 663: Automatic opens the sidebar beside Columns or Grid only where they keep
   * three days there (`TodoConfig.AUTO_DOCK_MIN_DAYS`). At 740 px a paging week keeps two days in
   * the 468 px calendar column and four across the card, so Automatic leaves the four; at 800 px it
   * keeps three in 528 px, and opens. Open docks wherever the layout keeps its form, two days
   * included, and the sidebar button still opens it under Automatic.
   */
  /**
   * Under `cramp` a fresh fit reports its floor whatever the width, so the cram check beside the
   * sidebar is made afresh as well: asked with the floor as the layout on screen, it granted the
   * band a crammed layout already drawn keeps, and Automatic opened into crammed columns 32px
   * sooner than it opens beside the list fallback. Both now open at one line.
   */
  it('opens Automatic at the same line whether three days fall back or cramp', async () => {
    const hass = home();
    const lines: number[] = [];
    for (const fallback of ['list', 'cramp']) {
      const card = await mount(
        {
          view: 'column',
          days_to_show: 7,
          toolbar: { show: true },
          todo_lists: [CHORES],
          column: { min_days_to_show: 3, min_days_fallback: fallback },
        },
        hass,
      );
      let line = 0;
      for (let width = 720; width <= 800 && !line; width += 1) {
        await widen([card], width);
        if (drawn(card).docked) line = width;
      }
      expect(drawn(card), fallback).toEqual({ view: 'column', days: 3, docked: true });
      lines.push(line);
      card.remove();
    }
    expect(lines[0]).toBeGreaterThan(TodoConfig.DOCK_MIN_WIDTH);
    expect(lines[1]).toBe(lines[0]);
  }, 120_000);

  it('opens Automatic beside a paging week only where three days stay beside it', async () => {
    const hass = home();
    const week = { view: 'column', days_to_show: 7, toolbar: { show: true } };
    const auto = await mount({ ...week, todo_lists: [CHORES] }, hass);
    const open = await mount({ ...week, todo_lists: [CHORES], todos: { sidebar: 'open' } }, hass);
    const plain = await mount(week, hass);

    await widen([auto, open, plain], 740);
    expect(drawn(plain)).toEqual({ view: 'column', days: 4, docked: false });
    expect(drawn(auto)).toEqual({ view: 'column', days: 4, docked: false });
    // A second measurement at the same width keeps it so: the four days on screen grant no
    // margin to the two the calendar column would hold.
    await widen([auto], 740);
    expect(drawn(auto)).toEqual({ view: 'column', days: 4, docked: false });
    expect(drawn(open)).toEqual({ view: 'column', days: 2, docked: true });
    expect(auto.shadowRoot!.querySelector('.todos-button')).not.toBeNull();

    await widen([auto, open, plain], 800);
    expect(drawn(auto)).toEqual({ view: 'column', days: 3, docked: true });
    expect(drawn(open)).toEqual({ view: 'column', days: 3, docked: true });
  });

  it('docks a 7-day Grid at 960 px with fewer days beside the sidebar than across the card', async () => {
    const hass = home();
    const withLists = await mount({ view: 'grid', days_to_show: 7, todo_lists: [CHORES] }, hass);
    const without = await mount({ view: 'grid', days_to_show: 7 }, hass);
    const beside = await mount({ view: 'grid', days_to_show: 7 }, hass);
    await widen([withLists, without], 960);
    await widen([beside], TodoConfig.calendarWidth(960));
    const plain = drawn(without);
    expect(plain.view).toBe('grid');
    expect(drawn(withLists)).toEqual({ view: 'grid', days: drawn(beside).days, docked: true });
    expect(drawn(beside).days).toBeLessThan(plain.days);
  });

  /** Eight people's lanes in Grid: 512 px at the least, more than the calendar column has. */
  const EIGHT_LANES = {
    view: 'grid',
    lanes: true,
    time_grid: { min_lane_width: 64 },
    entities: Array.from({ length: 8 }, (_, at) => `calendar.person_${at}`),
    todo_lists: [CHORES],
  };

  /** Presses `◧`, which every layout has from 720 px on. */
  async function pressLists(card: Card): Promise<void> {
    card.shadowRoot!.querySelector<HTMLElement>('.todos-button')!.click();
    await settle([card]);
  }

  /** How wide each day is held as the days scroll sideways, 0 where they fit. */
  const heldAt = (card: Card) =>
    (card as unknown as { _scroll: { daysScrollPx: number } })._scroll.daysScrollPx;

  it.each<[string, Record<string, unknown>]>([
    // Without the arrows no day is out of reach, so all four are kept.
    [
      'Columns with 4 days',
      { view: 'column', days_to_show: 4, toolbar: { show: true, navigation: false } },
    ],
    [
      'Columns held at 5 of 7',
      { view: 'column', days_to_show: 7, column: { min_days_to_show: 5 } },
    ],
    ['Grid held at 5 of 7', { view: 'grid', days_to_show: 7, time_grid: { min_days_to_show: 5 } }],
    [
      'Grid held at 2 days of 400px',
      {
        view: 'grid',
        days_to_show: 5,
        time_grid: { min_days_to_show: 2, min_day_width: 400, min_days_fallback: 'cramp' },
      },
    ],
    [
      'Grid with one day of 400px that its author crams',
      {
        view: 'grid',
        days_to_show: 1,
        time_grid: { min_day_width: 400, min_days_fallback: 'cramp' },
      },
    ],
    [
      'Grid with one day of 600px',
      { view: 'grid', days_to_show: 3, time_grid: { min_day_width: 600 } },
    ],
    [
      'Grid in lanes, 2 days at least',
      { ...EIGHT_LANES, days_to_show: 3, time_grid: { min_days_to_show: 2 } },
    ],
  ])(
    '%s stay the layout they are beside open lists, at every width and both ways (1088)',
    async (name, layout) => {
      const hass = home();
      const toolbar = { show: true };
      const plain = await mount({ toolbar, ...layout }, hass);
      const open = await mount(
        { toolbar, ...layout, todo_lists: [CHORES], todos: { sidebar: 'open' } },
        hass,
      );
      let held = 0;
      for (const width of sweep(712, 1400, 16)) {
        await widen([plain, open], width);
        const at = `${width} px`;
        expect(drawn(open), at).toMatchObject({ view: drawn(plain).view, docked: width >= 720 });
        expect(open.shadowRoot!.querySelectorAll('.todos-button'), at).toHaveLength(
          width >= 720 ? 1 : 0,
        );
        // Part of the next day is always seen of days that scroll.
        const room = TodoConfig.calendarWidth(width);
        if (width >= 720 && heldAt(open) > 0) {
          held += 1;
          expect(heldAt(open), at).toBeLessThan(0.82 * room);
        }
      }
      // One day alone takes what room there is, with nothing beside it to scroll to.
      if (name.includes('one day')) expect(held).toBe(0);
      else expect(held).toBeGreaterThan(0);
    },
    90_000,
  );

  it('opens beside 4 Columns only when asked, and scrolls them there rather than draw List', async () => {
    const hass = home();
    const bar = { toolbar: { show: true, navigation: false } };
    const withLists = await mount(
      { view: 'column', days_to_show: 4, todo_lists: [CHORES], ...bar },
      hass,
    );
    const without = await mount({ view: 'column', days_to_show: 4 }, hass);
    const beside = await mount({ view: 'column', days_to_show: 4 }, hass);
    await widen([withLists, without], 900);
    await widen([beside], TodoConfig.calendarWidth(900));
    expect(drawn(without)).toEqual({ view: 'column', days: 4, docked: false });
    // A card as wide as the calendar column falls back to List, so the lists don't open by themselves.
    expect(drawn(beside).view).toBe('list');
    expect(drawn(withLists)).toEqual({ view: 'column', days: 4, docked: false });
    await pressLists(withLists);
    expect(drawn(withLists)).toEqual({ view: 'column', days: 4, docked: true });
    await widen([withLists], 800);
    expect(drawn(withLists)).toEqual({ view: 'column', days: 4, docked: true });
    expect(heldAt(withLists)).toBeGreaterThan(0);
    // The card's own width still says when it falls back, the lists open or not.
    await widen([withLists, without], 500);
    expect(drawn(without).view).toBe('list');
    expect(drawn(withLists).view).toBe('list');
  });

  it('opens where Grid would cram its days beside the sidebar only when asked', async () => {
    const hass = home();
    const layout = {
      view: 'grid',
      days_to_show: 7,
      time_grid: { min_days_to_show: 7, min_days_fallback: 'cramp' },
    };
    const withLists = await mount(
      { ...layout, toolbar: { show: true }, todo_lists: [CHORES] },
      hass,
    );
    const without = await mount(layout, hass);
    // Seven days fit across 1,000 px, and not in the 694 px calendar column, where they would
    // be narrower than their minimum width.
    await widen([withLists, without], 1000);
    expect(drawn(without)).toEqual({ view: 'grid', days: 7, docked: false });
    expect(drawn(withLists)).toEqual({ view: 'grid', days: 7, docked: false });
    await pressLists(withLists);
    expect(drawn(withLists)).toEqual({ view: 'grid', days: 7, docked: true });
    await pressLists(withLists);
    expect(drawn(withLists).docked).toBe(false);
    // Wide enough for seven days beside it, it opens by itself.
    (withLists as unknown as { _resetToConfiguration(): void })._resetToConfiguration();
    await widen([withLists], 1400);
    expect(drawn(withLists)).toEqual({ view: 'grid', days: 7, docked: true });
  });

  it('docks a paging Columns card with fewer days, and refits them as ◧ closes and opens it', async () => {
    const hass = home();
    const layout = { view: 'column', days_to_show: 7, toolbar: { show: true } };
    const card = await mount({ ...layout, todo_lists: [CHORES] }, hass);
    const without = await mount(layout, hass);
    const beside = await mount(layout, hass);
    await widen([card, without], 1100);
    await widen([beside], TodoConfig.calendarWidth(1100));
    const across = drawn(without);
    const docked = drawn(beside);
    expect(across.view).toBe('column');
    expect(docked.view).toBe('column');
    expect(docked.days).toBeLessThan(across.days);
    expect(drawn(card)).toEqual({ ...docked, docked: true });
    // Closed, it draws what a card without lists that width does.
    const toggle = () => card.shadowRoot!.querySelector<HTMLElement>('.todos-button')!.click();
    toggle();
    await settle([card]);
    await widen([beside], 1100);
    expect(card.shadowRoot!.querySelector('.todo-sidebar')).toBeNull();
    expect(drawn(beside)).toEqual({ ...across, docked: false });
    expect(drawn(card)).toEqual({ ...across, docked: false });
    toggle();
    await settle([card]);
    // Opened again, what stood beside the lists, whatever the whole card held meanwhile
    // (`todo-dock-return.test.ts`).
    expect(drawn(card)).toEqual({ ...docked, docked: true });
  });

  it('recognizes Columns home when switching from a List beside its sidebar', async () => {
    vi.setSystemTime(new Date('2026-06-17T10:00:00Z'));
    const card = (await mount(
      {
        todo_lists: [CHORES],
        todos: { sidebar: 'open' },
        view: 'list',
        days_to_show: 7,
        start_date: 'start_of_week',
        first_day_of_week: 'monday',
        column: { min_days_to_show: 4, min_day_width: 140 },
        toolbar: { show: true, navigation: true, view_switcher: true },
      },
      home(),
    )) as PagingCard;
    await widen([card], 760);
    expect(drawn(card)).toMatchObject({ view: 'list', docked: true });
    // A layout switch into List can carry a start date inside its home week.
    card._pages.goToPage(new Date('2026-06-17T00:00:00Z'));
    await settle([card]);
    expect(card._pages.pageRequested).toBe('2026-06-17');

    await pickView(card, 'column');
    await settle([card]);
    expect(drawn(card)).toMatchObject({ view: 'column', docked: true });
    expect(card._pages.pageRequested).toBeNull();
  });

  it('docks a card being edited by the layout it draws there, not by a layout the switcher picked', async () => {
    const hass = home();
    const plain = {
      view: 'column',
      days_to_show: 4,
      toolbar: { show: true, view_switcher: true, view_switcher_layouts: ['column', 'list'] },
    };
    const layout = { ...plain, todo_lists: [CHORES] };
    // This device picked List; the editor's preview draws the configured Columns.
    writeView(choiceKey({ type: 'custom:calendar-card-pro', entities: [ANNA], ...layout }), 'list');
    const card = await mount(layout, hass);
    expect(card.requestedView).toBe('list');
    card.preview = true;
    await settle([card]);
    // At 700 px, too narrow for a sidebar at all: Columns across the card.
    await widen([card], 700);
    expect(drawn(card)).toEqual({ view: 'column', days: 4, docked: false });
    // Proves the preview docks Columns, fitted at the calendar column's width: what a card
    // without lists draws there.
    const beside = await mount(plain, hass);
    for (const width of [900, 1400]) {
      await widen([card], width);
      await widen([beside], TodoConfig.calendarWidth(width));
      expect(drawn(beside).view, `${width}`).toBe('column');
      expect(drawn(beside).docked, `${width}`).toBe(false);
      expect(drawn(card), `${width}`).toEqual({ ...drawn(beside), docked: true });
    }
  });

  it('opens by itself beside one day of lanes that scroll, and not beside several days left with one', async () => {
    const hass = home();
    const one = await mount({ ...EIGHT_LANES, days_to_show: 1 }, hass);
    const several = await mount({ ...EIGHT_LANES, days_to_show: 3 }, hass);
    for (const width of [716, 724, 800, 960]) {
      await widen([one, several], width);
      expect(drawn(one), `${width} px`).toEqual({ view: 'grid', days: 1, docked: width > 720 });
      expect(drawn(several).docked, `${width} px`).toBe(false);
    }
    // Every lane is there still, a scroll away.
    expect(one.shadowRoot!.querySelectorAll('.lane-header')).toHaveLength(8);
    await widen([one], 716);
    expect(drawn(one).docked).toBe(false);
  });

  it.each([
    // Lists that open by themselves leave more than half of the eight lanes whole; 720 px leaves two.
    ['auto', 5],
    ['open', 2],
  ])(
    'opens beside one day of lanes: by itself while enough of them are whole, else at every width (%s)',
    async (sidebar, least) => {
      const lane = 180;
      const card = await mount(
        {
          ...EIGHT_LANES,
          days_to_show: 1,
          time_grid: { min_lane_width: lane },
          todos: { sidebar },
        },
        home(),
      );
      const states: string[] = [];
      for (const width of sweep(720, 1440, 24)) {
        await widen([card], width);
        const { view, days, docked } = drawn(card);
        expect({ view, days }, `${width} px`).toEqual({ view: 'grid', days: 1 });
        states.push(docked ? '1' : '0');
        if (!docked) continue;
        // What a day has beside the hour axis and the card's padding, in lanes as wide as drawn.
        const { _scroll, config } = card as unknown as {
          _scroll: { daysScrollPx: number };
          config: Types.Config;
        };
        const beside = ViewConfig.computeColumnThresholdPxFor(config, 1, 'grid') - 8 * lane;
        const room = TodoConfig.calendarWidth(width) - beside;
        expect((room * 8) / _scroll.daysScrollPx, `${width} px`).toBeGreaterThan(least - 0.01);
      }
      expect(states.join('')).toMatch(least === 2 ? /^1+$/ : /^0+1+0+$/);
    },
  );

  it('stays closed by itself where only two of four lanes would be whole', async () => {
    const card = await mount(
      {
        ...EIGHT_LANES,
        entities: EIGHT_LANES.entities.slice(0, 4),
        days_to_show: 1,
        time_grid: { min_lane_width: 180 },
      },
      home(),
    );
    // 417 px of hours beside the lists at 760 px hold two lanes of 180, at 1,040 px three.
    await widen([card], 760);
    expect(drawn(card)).toEqual({ view: 'grid', days: 1, docked: false });
    await widen([card], 1040);
    expect(drawn(card).docked).toBe(true);
  });

  it('counts the hours as wide as a size only the page can say draws them', async () => {
    const font = { px: 28 };
    const computed = window.getComputedStyle.bind(window);
    const spy = vi
      .spyOn(window, 'getComputedStyle')
      .mockImplementation((element, pseudo) =>
        element.closest('ha-card > .grid-scale-probe')
          ? ({ fontSize: `${font.px}px` } as CSSStyleDeclaration)
          : computed(element, pseudo),
      );
    const people = (time_font_size: string) => ({
      ...EIGHT_LANES,
      entities: EIGHT_LANES.entities.slice(0, 3),
      days_to_show: 1,
      time_grid: { min_lane_width: 180, time_font_size },
    });
    const hass = home();
    const written = await mount(people('28px'), hass);
    const relative = await mount(people('1.75rem'), hass);
    const assumed = await mount(people('12px'), hass);
    const docks: string[] = [];
    for (const width of sweep(720, 1000, 20)) {
      await widen([written, relative, assumed], width);
      expect(drawn(relative), `${width} px`).toEqual(drawn(written));
      docks.push(`${drawn(relative).docked}/${drawn(assumed).docked}`);
    }
    expect(docks).toContain('false/true');
    // The page draws them smaller, and the sidebar is decided anew.
    await widen([written, relative, assumed], 740);
    expect(drawn(relative).docked).toBe(false);
    font.px = 12;
    (relative as unknown as { requestUpdate(): void }).requestUpdate();
    await settle([relative]);
    expect(drawn(relative)).toEqual(drawn(assumed));
    expect(drawn(relative).docked).toBe(true);
    spy.mockRestore();
  });

  it('keeps the dock as it was while a day is open over another layout', async () => {
    type Opening = Card & { _day: { openDay(day: Date, focus: boolean): void; dropDay(): void } };
    const hass = home();
    const layout = { ...EIGHT_LANES, toolbar: { show: true } };
    // A month docks at 800 px but opens the lists by itself from 1,000 px only; List keeps them.
    for (const [view, docked] of [
      ['list', true],
      ['month', false],
    ] as const) {
      const card = (await mount({ ...layout, view }, hass)) as Opening;
      await widen([card], 800);
      expect(drawn(card).docked, view).toBe(docked);
      card._day.openDay(new Date(2026, 10, 21), false);
      await settle([card]);
      expect(drawn(card), view).toMatchObject({ view: 'grid', days: 1, docked });
      await widen([card], 804);
      expect(drawn(card), view).toMatchObject({ view: 'grid', docked });
    }
  });

  it('refits a docked lane grid to the calendar column when a calendar comes into view', async () => {
    const wide = '(min-width: 600px)';
    const matching = new Set<string>();
    const listeners = new Set<() => void>();
    vi.stubGlobal(
      'matchMedia',
      vi.fn((query: string) => ({
        media: query,
        get matches() {
          return matching.has(query);
        },
        addEventListener: (_: string, listener: () => void) => listeners.add(listener),
        removeEventListener: (_: string, listener: () => void) => listeners.delete(listener),
      })),
    );
    try {
      const hass = home();
      // Ben's lane shows only on a wide screen: a second lane makes every day wider.
      const layout = {
        view: 'grid',
        days_to_show: 7,
        lanes: true,
        entities: [ANNA, { entity: BEN, visibility: [{ condition: 'screen', media_query: wide }] }],
      };
      const card = await mount({ ...layout, todo_lists: [CHORES] }, hass);
      const beside = await mount(layout, hass);
      const width = 1400;
      await widen([card], width);
      await widen([beside], TodoConfig.calendarWidth(width));
      expect(drawn(card)).toEqual({ ...drawn(beside), docked: true });
      matching.add(wide);
      for (const listener of [...listeners]) listener();
      await vi.advanceTimersByTimeAsync(0);
      await settle([card, beside]);
      const sidebar = card.shadowRoot!.querySelector<HTMLElement>('.todo-sidebar');
      // The card is as wide as it was: the sidebar keeps its width, and the grid refits its lanes
      // to the calendar column's width, as a card without lists that wide does.
      expect(sidebar?.style.inlineSize).toBe(`${TodoConfig.sidebarWidth(width)}px`);
      expect(drawn(beside).view).toBe('grid');
      expect(drawn(card)).toEqual({ ...drawn(beside), docked: true });
    } finally {
      vi.unstubAllGlobals();
    }
  });

  /** A Columns card that keeps every day, with Grid in its switcher, and the same without lists. */
  const KEEPS_EVERY_DAY = {
    view: 'column',
    days_to_show: 7,
    column: { min_days_to_show: 7, min_day_width: '100px' },
    toolbar: { show: true, view_switcher: true, view_switcher_layouts: ['column', 'grid'] },
  };

  it('decides the dock again when Reset brings back a layout the lists do not open beside', async () => {
    const hass = home();
    const card = await mount({ ...KEEPS_EVERY_DAY, todo_lists: [CHORES] }, hass);
    await widen([card], 960);
    expect(drawn(card)).toEqual({ view: 'column', days: 7, docked: false });
    await pickView(card, 'grid');
    await settle([card]);
    expect(drawn(card)).toMatchObject({ view: 'grid', docked: true });
    (card as unknown as { _resetToConfiguration(): void })._resetToConfiguration();
    await settle([card]);
    // Seven columns fit across 960 px and not beside the sidebar, so it leaves them the card.
    expect(drawn(card)).toEqual({ view: 'column', days: 7, docked: false });
  });

  it('decides the dock again when editing starts and ends, for the layout drawn each time', async () => {
    const hass = home();
    const card = await mount({ ...KEEPS_EVERY_DAY, todo_lists: [CHORES] }, hass);
    await widen([card], 960);
    await pickView(card, 'grid');
    await settle([card]);
    expect(drawn(card)).toMatchObject({ view: 'grid', docked: true });
    const grid = drawn(card);
    // The preview draws the configured Columns, which keep every day only across the card.
    card.preview = true;
    await settle([card]);
    expect(drawn(card)).toEqual({ view: 'column', days: 7, docked: false });
    // Editing over, the dashboard's Grid docks again with the days it drew.
    card.preview = false;
    await settle([card]);
    expect(drawn(card)).toEqual(grid);
  });

  it('keeps the dock a width decided before the first render, as the overlay’s card has it', async () => {
    const hass = home();
    const card = document.createElement('calendar-card-pro-dev') as Card & {
      fitToWidth(width: number): void;
    };
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      view: 'grid',
      days_to_show: 7,
      time_grid: { min_days_to_show: 6 },
      todo_lists: [CHORES],
    });
    card.hass = hass;
    // Seven days fit across 980 px; beside the sidebar six would, inside the hysteresis band.
    card.fitToWidth(980);
    document.body.appendChild(card);
    await settle([card]);
    expect(drawn(card)).toEqual({ view: 'grid', days: 7, docked: false });
  });

  it('decides the dock again for an edit that starts and ends before the first render', async () => {
    const hass = home();
    const layout = { ...KEEPS_EVERY_DAY, view: 'grid', todo_lists: [CHORES] };
    // This device picked Columns; the preview draws the configured Grid.
    writeView(
      choiceKey({ type: 'custom:calendar-card-pro', entities: [ANNA], ...layout }),
      'column',
    );
    const card = document.createElement('calendar-card-pro-dev') as Card & {
      fitToWidth(width: number): void;
    };
    card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA], ...layout });
    card.hass = hass;
    // Docked for the preview's Grid, then the preview ends before anything is drawn.
    card.preview = true;
    card.fitToWidth(960);
    card.preview = false;
    document.body.appendChild(card);
    await settle([card]);
    expect(card.requestedView).toBe('column');
    expect(drawn(card)).toEqual({ view: 'column', days: 7, docked: false });
  });
});
