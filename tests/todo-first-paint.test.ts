/**
 * A card with to-do lists appears once (backlog item 690): it waits for `todos.js` before its first
 * draw (`FIRST_PAINT_HOLD`), and that draw holds its events, its to-dos from the snapshot an
 * earlier page kept (`src/todos/cache.ts`), and, at a width where the sidebar docks, the sidebar
 * and `◧`, decided from the width the card has then rather than after `WIDTH_SETTLE_DELAY`.
 *
 * Friday, November 20, 2026, 10:00 UTC. Every name is invented.
 */

import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import '../src/calendar-card-pro';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import type { TodoRuntime } from '../src/todos/kit';
import { LINGER } from '../src/todos/store';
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

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
  updated(changed: Map<string, unknown>): void;
};

const CARD = {
  type: 'custom:calendar-card-pro',
  entities: [ANNA],
  todo_lists: [CHORES],
  toolbar: { show: true },
};

const ITEMS = [pushed('w1', 'Water the plants'), pushed('b1', 'Bins out')];

/** Home Assistant with one list and one calendar with one event. */
function home() {
  const fake = fakeTodoHass({
    lists: { [CHORES]: { state: '2', attributes: { supported_features: 127 } } },
  });
  const asked: string[] = [];
  const hass = {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: { entity_id: ANNA, state: 'off', attributes: { friendly_name: 'Anna' } },
    },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callApi: (_method: string, path: string) =>
      asked.push(path) &&
      Promise.resolve(
        path.startsWith(`calendars/${ANNA}`)
          ? [
              {
                summary: 'Swimming',
                start: { dateTime: '2026-11-20T15:00:00Z' },
                end: { dateTime: '2026-11-20T16:00:00Z' },
              },
            ]
          : [],
      ),
    callService: () => {},
  } as unknown as Types.Hass;
  return { fake, hass, asked };
}

/** What a card shows in a frame. */
function shows(card: Card) {
  const root = card.shadowRoot!;
  const count = (selector: string) => root.querySelectorAll(selector).length;
  return {
    drawn: count('ha-card') > 0,
    events: count('.event-title'),
    todos: [...root.querySelectorAll('.todo-sb .todo-title')]
      .filter((each) => !each.closest('.todo-sb-probes'))
      .map((each) => each.textContent),
    sidebar: count('.todo-sb'),
    button: count('.todos-button'),
  };
}

/** Lays a card out before its first draw, as Home Assistant does; happy-dom gives nothing a box. */
function layOut(card: Card): void {
  card.style.width = '1200px';
  card.getBoundingClientRect = () => new DOMRect(0, 0, 1200, 0);
}

/** A card that records what it shows after each of its updates. */
function recorded(
  at: ReturnType<typeof home>,
  withHass = true,
): { card: Card; frames: ReturnType<typeof shows>[] } {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  const frames: ReturnType<typeof shows>[] = [];
  const updated = card.updated.bind(card);
  card.updated = (changed) => {
    updated(changed);
    frames.push(shows(card));
  };
  card.setConfig(CARD);
  if (withHass) card.hass = at.hass;
  layOut(card);
  return { card, frames };
}

let recorder: Recorder;

beforeEach(() => {
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  recorder.install();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  recorder.uninstall();
  localStorage.clear();
});

/** Lays the sidebar's scroller out at a size for the rest of the test; happy-dom lays out nothing. */
function scrollerReads(width: number, height: number): void {
  for (const side of ['clientWidth', 'clientHeight'] as const) {
    const real = Object.getOwnPropertyDescriptor(HTMLElement.prototype, side)!;
    const value = side === 'clientWidth' ? width : height;
    Object.defineProperty(HTMLElement.prototype, side, {
      configurable: true,
      get(this: HTMLElement) {
        return this.matches('.todo-sb-scroll') ? value : real.get!.call(this);
      },
    });
    onTestFinished(() => {
      Object.defineProperty(HTMLElement.prototype, side, real);
    });
  }
}

/** A page that shows the card until its list has delivered, then leaves. */
async function earlierPage(at: ReturnType<typeof home>): Promise<ReturnType<typeof shows>> {
  const { card } = recorded(at);
  document.body.appendChild(card);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((each) => each.value));
  await settle([card]);
  deliverWidth(card, 1200);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  at.fake.push(CHORES, ITEMS);
  await settle([card]);
  const shown = shows(card);
  expect(shown.todos.length).toBeGreaterThan(0);
  card.remove();
  // The list is let go of, as a new page starts without it.
  vi.advanceTimersByTime(LINGER);
  await settle([]);
  return shown;
}

/** `todos.js` held back until the test lets it in. */
function heldLoad(): () => Promise<void> {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => (release = resolve));
  const load = vi.mocked(Loader.loadTodos);
  const real = load.getMockImplementation()!;
  load.mockImplementationOnce((url: string) => gate.then(() => real(url) as Promise<TodoRuntime>));
  return async () => {
    release();
    await Promise.allSettled(load.mock.results.map((each) => each.value));
  };
}

it.each([true, false])(
  'shows the module failure notice at ten seconds and replaces it on arrival (to-do only: %s)',
  async (only) => {
    const at = home();
    const release = heldLoad();
    const card = document.createElement('calendar-card-pro-dev') as Card;
    card.setConfig(only ? { ...CARD, entities: [] } : CARD);
    card.hass = at.hass;
    layOut(card);
    document.body.appendChild(card);
    await settle([]);
    await vi.advanceTimersByTimeAsync(9_999);
    await settle([card]);
    const notice = () => card.shadowRoot!.querySelector('.todo-load-failed');
    expect(notice()).toBeNull();
    const sidebar = () => card.shadowRoot!.querySelector('.todo-sidebar');
    if (!only) expect(sidebar()?.getAttribute('aria-busy')).toBe('true');

    await vi.advanceTimersByTimeAsync(1);
    await settle([card]);
    expect(notice()?.textContent?.replace(/\s+/g, ' ').trim()).toBe("Couldn't load: To-do lists");
    if (!only) expect(sidebar()?.getAttribute('aria-busy')).toBe('false');

    await release();
    await settle([card]);
    at.fake.push(CHORES, ITEMS);
    await settle([card]);
    expect(notice()).toBeNull();
    expect(card.shadowRoot!.querySelector('.todo-surface')?.textContent).toContain(
      'Water the plants',
    );
  },
);

describe('a card with lists, on a page after one that showed them', () => {
  it('draws once: events, to-dos from the cache, the sidebar and ◧ in its first frame', async () => {
    const at = home();
    const before = await earlierPage(at);

    const release = heldLoad();
    const { card, frames } = recorded(at);
    document.body.appendChild(card);
    await settle([]);
    // Waiting for todos.js: nothing drawn, not even the loading line.
    expect(card.shadowRoot!.childElementCount).toBe(0);
    expect(frames).toEqual([]);

    await release();
    await settle([card]);
    expect(frames[0]).toEqual({ ...before, drawn: true, events: 1, sidebar: 1, button: 1 });

    // The list delivers what the page kept: nothing more is drawn differently.
    at.fake.push(CHORES, ITEMS);
    deliverWidth(card, 1200);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    expect(new Set(frames.map((frame) => JSON.stringify(frame))).size).toBe(1);
  });

  it('measures its sidebar before the first frame is painted, not a frame later', async () => {
    const at = home();
    await earlierPage(at);
    // Laid out as a browser lays the sidebar out; happy-dom lays out nothing.
    const real = Element.prototype.getBoundingClientRect;
    const layout = vi.spyOn(Element.prototype, 'getBoundingClientRect');
    onTestFinished(() => layout.mockRestore());
    layout.mockImplementation(function (this: Element) {
      if (!this.closest('.todo-sb')) return real.call(this);
      return { width: 300, height: this.matches('.todo-sb') ? 600 : 40 } as DOMRect;
    });
    scrollerReads(300, 600);
    const sidebars: boolean[] = [];
    const { card } = recorded(at);
    const updated = card.updated;
    card.updated = (changed) => {
      updated(changed);
      const sidebar = card.shadowRoot!.querySelector('.todo-sb');
      if (sidebar) sidebars.push(sidebar.classList.contains('unmeasured'));
    };
    document.body.appendChild(card);
    await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((each) => each.value));
    await settle([card]);
    // Drawn unmeasured once, and measured in the update that follows in the same task, before
    // any frame: no animation frame or observer report has run.
    expect(sidebars.slice(0, 2)).toEqual([true, false]);
  });

  it('corrects a reading taken at once by the observer’s first report, in the same frame', async () => {
    const at = home();
    await earlierPage(at);
    // Read at once with rows shorter than the observer's, which reads the layout, then reports it.
    const real = Element.prototype.getBoundingClientRect;
    const layout = vi.spyOn(Element.prototype, 'getBoundingClientRect');
    onTestFinished(() => layout.mockRestore());
    layout.mockImplementation(function (this: Element) {
      if (!this.closest('.todo-sb')) return real.call(this);
      return { width: 300, height: this.matches('.todo-sb') ? 900 : 40 } as DOMRect;
    });
    scrollerReads(300, 900);
    const { card } = recorded(at);
    document.body.appendChild(card);
    await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((each) => each.value));
    await settle([card]);
    const sidebar = () => card.shadowRoot!.querySelector('.todo-sb')!;
    const fit = () => sidebar().getAttribute('style');
    const tall = fit();
    expect(sidebar().classList.contains('unmeasured')).toBe(false);

    // The fake reports one element at a time; a browser's first report carries them all, the
    // row probe that reads otherwise among them.
    deliverWidth(sidebar().querySelector('[data-measure="row"]')!, 300, 50);
    await settle([card]);
    expect(tall).toContain('--todo-sb-row: 40px');
    expect(fit()).toContain('--todo-sb-row: 50px');
  });

  it('draws the first reading the observer reports in the frame it reports it', async () => {
    const at = home();
    await earlierPage(at);
    // Laid out only after its first draw, as Home Assistant places a card a frame or more later.
    const { card } = recorded(at);
    document.body.appendChild(card);
    await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((each) => each.value));
    await settle([card]);
    const sidebar = () => card.shadowRoot!.querySelector('.todo-sb')!;
    expect(sidebar().classList.contains('unmeasured')).toBe(true);

    for (const element of [
      sidebar(),
      ...sidebar().querySelectorAll('.todo-sb-scroll, [data-measure]'),
    ]) {
      deliverWidth(element, 300, element.matches('.todo-sb-scroll') ? 600 : 40);
    }
    // No frame has run: the report itself drew the reading.
    await settle([card]);
    expect(sidebar().classList.contains('unmeasured')).toBe(false);
  });

  it('asks for its calendars at once, not after the hold, when nothing is cached', async () => {
    const at = home();
    const release = heldLoad();
    const { card, frames } = recorded(at);
    document.body.appendChild(card);
    await settle([]);
    expect(frames).toEqual([]);
    expect(at.asked.some((path) => path.startsWith(`calendars/${ANNA}`))).toBe(true);
    await release();
  });

  it('draws at once once its configuration drops its lists during the hold', async () => {
    const at = home();
    const release = heldLoad();
    const { card, frames } = recorded(at);
    document.body.appendChild(card);
    await settle([]);
    expect(frames).toEqual([]);

    card.setConfig({ ...CARD, todo_lists: undefined });
    await settle([card]);
    expect(frames[0]).toMatchObject({ drawn: true, sidebar: 0, button: 0 });
    await release();
  });

  it('keeps one hold when its configuration is set again, and ends it with the lists', async () => {
    const at = home();
    const first = heldLoad();
    const { card, frames } = recorded(at);
    document.body.appendChild(card);
    await settle([]);
    // Set again with its lists, as Lovelace and the editor set a configuration again.
    const second = heldLoad();
    card.setConfig(CARD);
    await settle([]);
    expect(frames).toEqual([]);

    card.setConfig({ ...CARD, todo_lists: undefined });
    await settle([card]);
    expect(frames[0]).toMatchObject({ drawn: true, sidebar: 0 });
    await Promise.all([first(), second()]);
  });

  it('ends the hold when installing todos.js throws, rather than wait it out', async () => {
    const at = home();
    const load = vi.mocked(Loader.loadTodos);
    const real = load.getMockImplementation()!;
    load.mockImplementationOnce((url: string) =>
      (real(url) as Promise<TodoRuntime>).then((runtime) => {
        const attach = runtime.attachStyles;
        runtime.attachStyles = () => {
          runtime.attachStyles = attach;
          throw new Error('attachStyles');
        };
        return runtime;
      }),
    );
    const { card, frames } = recorded(at);
    document.body.appendChild(card);
    await Promise.allSettled(load.mock.results.map((each) => each.value));
    await settle([card]);
    expect(frames[0]).toMatchObject({ drawn: true });
  });

  it('lets go of its update at once when it is removed during the hold, waiting for nothing after', async () => {
    const at = home();
    const release = heldLoad();
    const { card } = recorded(at);
    document.body.appendChild(card);
    await settle([]);
    let complete = false;
    void card.updateComplete.then(() => (complete = true));
    card.remove();
    await settle([]);
    expect(complete).toBe(true);
    await release();
  });

  it('waits for todos.js after a card is removed and reattached before its first draw', async () => {
    const at = home();
    const release = heldLoad();
    const { card, frames } = recorded(at);
    document.body.appendChild(card);
    await settle([]);
    card.remove();
    document.body.appendChild(card);
    await settle([]);
    expect(frames).toHaveLength(0);
    await release();
    await settle([card]);
    expect(frames[0]?.sidebar).toBe(1);
  });

  it('draws nothing off the page, and waits for todos.js once put back after that update ran', async () => {
    const at = home();
    const release = heldLoad();
    const { card, frames } = recorded(at);
    document.body.appendChild(card);
    await settle([]);
    card.remove();
    await card.updateComplete;
    document.body.appendChild(card);
    await settle([]);
    expect(frames).toHaveLength(0);
    expect(card.shadowRoot!.querySelector('ha-card')).toBeNull();
    await release();
    await settle([card]);
    expect(frames[0]).toMatchObject({ drawn: true, sidebar: 1 });
  });

  it('reads its kept to-dos with a hass that arrives as todos.js installs', async () => {
    const at = home();
    await earlierPage(at);
    // Installed before the card has a hass, which arrives before the hold's update runs.
    const load = vi.mocked(Loader.loadTodos);
    const real = load.getMockImplementation()!;
    let card!: Card;
    load.mockImplementationOnce((url: string) => {
      const runtime = real(url) as Promise<TodoRuntime>;
      void runtime.then(() => undefined).then(() => (card.hass = at.hass));
      return runtime;
    });
    const made = recorded(at, false);
    card = made.card;
    document.body.appendChild(card);
    await Promise.allSettled(load.mock.results.map((each) => each.value));
    await settle([card]);
    expect(made.frames[0]?.todos.length).toBeGreaterThan(0);
  });

  it('decides its dock from the width it has as it draws, not a width reported before', async () => {
    const at = home();
    await earlierPage(at);
    const release = heldLoad();
    const { card, frames } = recorded(at);
    document.body.appendChild(card);
    await settle([]);
    // A width the observer reported while Home Assistant still laid the card out, waiting out
    // `WIDTH_SETTLE_DELAY`: too narrow to dock.
    deliverWidth(card, 500);
    await release();
    await settle([card]);
    expect(frames[0]).toMatchObject({ sidebar: 1 });
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    expect(shows(card)).toMatchObject({ sidebar: 1, button: 1 });
  });

  it('draws without todos.js once the hold has passed, its to-dos following', async () => {
    const at = home();
    await earlierPage(at);
    const release = heldLoad();
    const { card, frames } = recorded(at);
    document.body.appendChild(card);
    await settle([]);
    expect(frames).toEqual([]);

    vi.advanceTimersByTime(Constants.TIMING.FIRST_PAINT_HOLD - 1);
    await settle([]);
    expect(frames).toEqual([]);
    vi.advanceTimersByTime(1);
    await settle([card]);
    expect(frames[0]).toMatchObject({ drawn: true, todos: [] });

    // The file landing late draws the to-dos it kept, as before the hold existed.
    await release();
    deliverWidth(card, 1200);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([card]);
    expect(shows(card).todos.length).toBeGreaterThan(0);
  });
});
