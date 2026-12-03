/**
 * The docked sidebar lined up with the calendar beside it (backlog item 619): its first block
 * starts where the calendar's events area does, which in List and Columns is the top of the lanes'
 * band, and the band's top corners are the blocks'. The card measures the line and writes it on the
 * dock (`_syncDockLine`); `todos.js` takes it as the room under the sidebar's heading, and the
 * to-do seams as the room over the calendar where the sidebar's heading is the taller.
 *
 * happy-dom lays nothing out, so the boxes the card reads are given here, the sidebar's as the
 * stylesheet would place them; that the band is the events area's first row is read from the DOM
 * and the stylesheets. The pixels themselves were measured in Chromium and WebKit, at every width
 * from 720px, where the sidebar first docks, to 1,800px, both densities, with and without a title
 * and a toolbar: the band's top and the first block's top agree to the pixel, as do their corners.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { declarations } from './helpers/css-declarations';
import { fakeTodoHass } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { cardStyles } from '../src/rendering/styles';
import { todoSeamStyles } from '../src/rendering/todo-styles';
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
  config: Types.Config;
  updateComplete: Promise<unknown>;
};

const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const CHORES = 'todo.chores';

// Its resize observers are what a width reaches the card through (`deliverWidth`).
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
  vi.restoreAllMocks();
  vi.useRealTimers();
  recorder.uninstall();
});

/** Home Assistant with two calendars and one list. */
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

/** Mounts a card at a width, and waits for `todos.js` to land. */
async function mount(config: Record<string, unknown>, width = 1100): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA, BEN], ...config });
  card.hass = home();
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, width);
  await vi.advanceTimersByTimeAsync(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
  return card;
}

const $ = (card: Card, selector: string) => card.shadowRoot!.querySelector<HTMLElement>(selector);

/** A box at a top, the bottom given where it is read. */
const box = (top: number, bottom = top + 10) =>
  ({ top, bottom, left: 0, right: 0, width: 0, height: bottom - top, x: 0, y: top }) as DOMRect;

/**
 * Gives the dock, the events area and the sidebar's heading their boxes, and places the sidebar's
 * scroller as its stylesheet does: under the heading, by the larger of the density's room and the
 * room the dock asks for. Then draws the card again, which reads them.
 */
async function lay(
  card: Card,
  boxes: { area: number; headBottom: number; radius?: string },
): Promise<HTMLElement> {
  vi.restoreAllMocks();
  const dock = $(card, 'ha-card > .todo-dock')!;
  const ownAfter = 4;
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    if (this.classList.contains('todo-dock')) return box(80, 980);
    // A box under a translation is drawn moved by it, as a browser draws one mid-animation.
    if (this.classList.contains('content-container')) return box(boxes.area + risen(this));
    if (this.classList.contains('todo-sb-mode') || this.classList.contains('todo-sb-title')) {
      return box(80, boxes.headBottom);
    }
    if (this.classList.contains('todo-sb-scroll')) {
      const asked = Number.parseFloat(dock.style.getPropertyValue('--todo-dock-head-after')) || 0;
      return box(boxes.headBottom + Math.max(ownAfter, asked));
    }
    return box(0, 0);
  });
  const computed = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) =>
    element.classList.contains('todo-sb-block')
      ? ({ borderStartStartRadius: boxes.radius ?? '10px' } as CSSStyleDeclaration)
      : computed(element, pseudo),
  );
  (card as unknown as { requestUpdate(): void }).requestUpdate();
  await settle([card]);
  return dock;
}

/** The vertical translation an element is drawn under, from its inline `transform`. */
function risen(element: HTMLElement): number {
  const matrix = /^matrix\(([^)]*)\)$/.exec(element.style.transform);
  return matrix ? Number.parseFloat(matrix[1].split(',')[5]) : 0;
}

/**
 * Plays every animation as a browser would hold its first frame: a `translateY` keyframe is laid on
 * the element as the matrix its computed style then reads, until the animation finishes.
 *
 * @returns Ends what is playing
 */
function holdFirstFrames(): () => void {
  const playing: Array<() => void> = [];
  vi.spyOn(Element.prototype, 'animate').mockImplementation(function (
    this: Element,
    keyframes: Keyframe[] | PropertyIndexedKeyframes | null,
  ) {
    const element = this as HTMLElement;
    const first = (keyframes as Keyframe[])[0]?.transform;
    const rise = /^translateY\((-?[\d.]+)px\)$/.exec(String(first ?? ''));
    if (rise) element.style.transform = `matrix(1, 0, 0, 1, 0, ${rise[1]})`;
    let finish!: () => void;
    const finished = new Promise<void>((resolve) => {
      finish = () => {
        element.style.removeProperty('transform');
        resolve();
      };
    });
    playing.push(finish);
    return { finished, cancel: finish } as unknown as Animation;
  });
  return () => playing.splice(0).forEach((end) => end());
}

const LANES = { lanes: true, todo_lists: [CHORES], todos: { sidebar: 'open' } };

describe('the docked sidebar’s first block, level with the events area', () => {
  it('takes the room under the sidebar’s heading that reaches the events area', async () => {
    const card = await mount({ ...LANES, view: 'list' });
    expect($(card, '.todo-sidebar .todo-sb'), 'the sidebar docks').not.toBeNull();
    // The calendar's heading row and its gap end 40.8px down; the sidebar's tabs 32px down.
    const dock = await lay(card, { area: 120.8, headBottom: 112 });
    expect(dock.style.getPropertyValue('--todo-dock-head-after')).toBe('8.8px');
    expect(dock.style.getPropertyValue('--todo-dock-pad')).toBe('');
    expect(dock.style.getPropertyValue('--todo-dock-radius')).toBe('10px');
  });

  it('starts the calendar lower where the sidebar’s heading reaches past the events area', async () => {
    // No toolbar: nothing stands over the events area in the calendar column, and the sidebar's
    // tabs and their own 4px take 36px.
    const card = await mount({ ...LANES, view: 'column', toolbar: { show: false } }, 1400);
    expect($(card, '.todo-sidebar .todo-sb'), 'the sidebar docks').not.toBeNull();
    const dock = await lay(card, { area: 80, headBottom: 112, radius: '8px' });
    expect(dock.style.getPropertyValue('--todo-dock-head-after')).toBe('0px');
    expect(dock.style.getPropertyValue('--todo-dock-pad')).toBe('36px');
    expect(dock.style.getPropertyValue('--todo-dock-radius')).toBe('8px');
    // Read again with that room in place, the events area's own top is what it was: the reading
    // never feeds itself.
    const again = await lay(card, { area: 116, headBottom: 112, radius: '8px' });
    expect(again.style.getPropertyValue('--todo-dock-pad')).toBe('36px');
  });

  it('reads where the events area rests while a layout fades in, so nothing moves as it ends', async () => {
    // A layout picked rises 6px into place (`_syncLayoutFade`); once it ends nothing changes size,
    // so nothing measures again, and the line read mid-rise is the line that stays.
    const card = await mount({
      ...LANES,
      view: 'list',
      toolbar: { show: true, view_switcher: true },
    });
    const dock = await lay(card, { area: 120.8, headBottom: 112 });
    expect(dock.style.getPropertyValue('--todo-dock-head-after')).toBe('8.8px');
    const finish = holdFirstFrames();
    for (const view of ['column', 'grid', 'month', 'list']) {
      $(card, `[data-view="${view}"]`)!.click();
      await settle([card]);
      const area = $(card, '.todo-calendar > .content-container')!;
      expect(risen(area), `${view} is rising`).toBe(Constants.UI.LAYOUT_FADE_RISE);
      expect(dock.style.getPropertyValue('--todo-dock-head-after'), view).toBe('8.8px');
      expect(dock.style.getPropertyValue('--todo-dock-pad'), view).toBe('');
      finish();
      (card as unknown as { requestUpdate(): void }).requestUpdate();
      await settle([card]);
      expect(dock.style.getPropertyValue('--todo-dock-head-after'), `${view} at rest`).toBe(
        '8.8px',
      );
    }
  });

  it('writes nothing where the sidebar does not dock, and lets go of what it wrote', async () => {
    const card = await mount({ ...LANES, view: 'list' });
    const dock = await lay(card, { area: 120.8, headBottom: 112 });
    expect(dock.style.getPropertyValue('--todo-dock-head-after')).not.toBe('');
    card.setConfig({ type: 'custom:calendar-card-pro', entities: [ANNA, BEN], lanes: true });
    await settle([card]);
    expect($(card, '.todo-dock')).toBeNull();
  });
});

describe('the events area’s top is the band’s', () => {
  it('draws the band as the first row of the events area, in List and in Columns', async () => {
    for (const view of ['list', 'column']) {
      const card = await mount({ ...LANES, view });
      const area = $(card, '.todo-calendar > .content-container')!;
      const host = area.firstElementChild as HTMLElement;
      expect(host.matches('.lane-matrix, .column-grid.with-lanes'), view).toBe(true);
      // The lines are laid over the grid (absolute in List, behind the band in Columns); the first
      // row drawn is the band.
      const rows = [...host.children].filter((child) => !child.matches('.lane-rule, .lane-rail'));
      expect(rows[0].matches(view === 'list' ? '.lane-heads' : '.lane-band'), view).toBe(true);
      document.body.replaceChildren();
    }
  });

  it('keeps the band flush with the top of its grid, in the stylesheet', () => {
    const card = declarations(cardStyles.cssText);
    const value = (selector: string, property: string) =>
      card.filter((decl) => decl.selectors.includes(selector) && decl.property === property);
    // List: nothing over the row naming the lanes, whose band its ::before draws edge to edge.
    expect(value('.lane-matrix', 'padding-top')).toEqual([]);
    expect(value('.lane-matrix', 'padding-block-start')).toEqual([]);
    expect(value('.lane-matrix > .lane-heads::before', 'inset-block')[0].value).toBe('0');
    // Columns: the band reaches up into the grid's top padding by exactly as much.
    const pad = value('.column-grid.with-lanes', 'padding-block-start')[0].value;
    const reach = value('.column-grid.with-lanes > .lane-band', 'margin-block-start')[0].value;
    expect(reach).toBe(`calc(-1 * (${pad.replace(/^calc\((.*)\)$/, '$1')}))`);
  });

  it('gives the band the corners the dock carries, and the calendar the room it asks for', () => {
    const card = declarations(cardStyles.cssText);
    const radius = card.filter((decl) => decl.property === '--calendar-card-lane-band-radius');
    expect(radius.map((decl) => [decl.selectors, decl.value])).toEqual([
      [['.lane-matrix', '.column-grid.with-lanes'], 'var(--todo-dock-radius, 10px)'],
    ]);
    // Every top corner the band draws reads it: List's, Columns', and List's corner while it
    // scrolls.
    for (const selector of [
      '.lane-matrix > .lane-heads::before',
      '.column-grid.with-lanes > .lane-band',
      '.lane-matrix-scrolls > .lane-heads > .lane-corner::before',
    ]) {
      const start = card.find(
        (decl) =>
          decl.selectors.includes(selector) && decl.property === 'border-start-start-radius',
      );
      expect(start?.value, selector).toBe('var(--calendar-card-lane-band-radius)');
    }
    const seams = declarations(todoSeamStyles.cssText).find(
      (decl) =>
        decl.selectors.includes('.todo-calendar') && decl.property === 'padding-block-start',
    );
    expect(seams?.value).toBe('var(--todo-dock-pad, 0px)');
  });
});

describe('a card whose lists put to-dos on its days', () => {
  it('is stamped for the fits, the day line read per layout, and only then', async () => {
    const stamped = await mount({ ...LANES, view: 'list', list: { day_line: false } });
    expect(stamped.config._todoDays).toEqual({ dayLine: { list: false, column: true } });
    expect($(stamped, 'ha-card')!.classList.contains('todo-days')).toBe(true);
    expect($(stamped, 'ha-card')!.style.getPropertyValue('--todo-day-event-size')).toBe('14px');
    document.body.replaceChildren();
    const offDays = await mount({
      ...LANES,
      todo_lists: [{ entity: CHORES, show_in_calendar: false }],
    });
    expect(offDays.config._todoDays).toBeUndefined();
    expect($(offDays, 'ha-card')!.classList.contains('todo-days')).toBe(false);
    document.body.replaceChildren();
    const none = await mount({ lanes: true });
    expect(none.config._todoDays).toBeUndefined();
  });
});
