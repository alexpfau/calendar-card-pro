import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { FROZEN_NOW } from './fixtures';
import { noticeOf, withPopovers } from './helpers/popover-api';
import type { PopoverRequest } from './popover-spy';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { forgetMoves, moveEvent } from '../src/interaction/event-moves';
import * as Times from '../src/interaction/event-times';
import { measureEdges } from '../src/rendering/edge-fade';
import type { NoticeHost } from '../src/rendering/notice';
import { clearPageStore } from '../src/utils/events';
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

/**
 * Moving an event in a grid by drag (backlog item 181), under the gesture model in
 * docs/architecture.md: where the popover can change an event (`event_tap_action` or
 * `event_hold_action` is `details`), a mouse pressed on its block and dragged, or a finger held
 * on it and dragged, moves it by quarter hours and across days, and lets it go there. A single
 * event is written at once; a repeating one opens its popover at the new times to ask which
 * occurrences move.
 *
 * happy-dom computes no layout, so each day's time area is stubbed to a known geometry: day
 * columns 100 px wide from x = 50, the time areas from y = 80, a pixel a minute over the
 * default band of 07:00 to 22:00. The unit project runs in UTC.
 */

interface Card extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  readonly updateComplete: Promise<boolean>;
}

const ANNA = 'calendar.anna';
const READ_ONLY = 'calendar.holidays';
const STATES = {
  [ANNA]: { entity_id: ANNA, state: 'off', attributes: { supported_features: 7 } },
  // Creates and deletes, but cannot update.
  [READ_ONLY]: { entity_id: READ_ONLY, state: 'off', attributes: { supported_features: 3 } },
};
const DENTIST = {
  summary: 'Dentist',
  start: { dateTime: '2026-06-17T14:00:00Z' },
  end: { dateTime: '2026-06-17T15:00:00Z' },
  location: 'Main Street 1',
  uid: 'uid-dentist',
};
const SWIM = {
  summary: 'Swim',
  start: { dateTime: '2026-06-18T09:00:00Z' },
  end: { dateTime: '2026-06-18T10:00:00Z' },
  uid: 'uid-swim',
  rrule: 'FREQ=WEEKLY;BYDAY=TH',
  recurrence_id: '20260618T090000Z',
};
const TRIP = {
  summary: 'Night train',
  start: { dateTime: '2026-06-17T20:00:00Z' },
  end: { dateTime: '2026-06-18T08:00:00Z' },
  uid: 'uid-trip',
};

const LUNCH = {
  summary: 'Lunch',
  start: { dateTime: '2026-06-18T12:00:00Z' },
  end: { dateTime: '2026-06-18T13:00:00Z' },
  uid: 'uid-lunch',
};

const DETAILS = { event_tap_action: { action: 'details' } } as const;
const ON_HOLD = { event_hold_action: { action: 'details' } } as const;

/** The y of a wall-clock time in the stubbed time areas. */
const Y = (hour: number, minute = 0) => 80 + hour * 60 + minute - 7 * 60;
/** The x in the middle of a day's column: 0 is June 17. */
const X = (column: number) => 100 + column * 100;

async function mount(
  config: Record<string, unknown>,
  events: unknown[] = [DENTIST],
  write: (message: Record<string, unknown>) => Promise<unknown> = async () => undefined,
) {
  const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
  card.setConfig({
    entities: [ANNA],
    days_to_show: 3,
    show_empty_days: true,
    view: 'grid',
    scroll: 'off',
    ...config,
  });
  const callWS = vi.fn(write);
  card.hass = {
    states: STATES as unknown as Types.Hass['states'],
    locale: { language: 'en', time_format: '24' },
    callApi: vi.fn(async () => events),
    callService: vi.fn(),
    callWS,
    localize: () => '',
  } as unknown as Types.Hass;

  const dialogs: PopoverRequest[] = [];
  const notes: string[] = [];
  const toasts: Toast[] = [];
  card.addEventListener('show-dialog', (ev) =>
    dialogs.push((ev as Event & { detail: PopoverRequest }).detail),
  );
  card.addEventListener('hass-notification', (ev) => {
    const detail = (ev as Event & { detail: Toast }).detail;
    notes.push(detail.message);
    toasts.push(detail);
  });
  document.body.appendChild(card);
  const first = (events[0] as { summary: string }).summary;
  await vi.waitFor(() => expect(card.shadowRoot?.textContent).toContain(first));
  stubGeometry(card);
  const writes = () =>
    callWS.mock.calls
      .map(([message]) => message)
      .filter((message) => String(message.type).startsWith('calendar/event/'));
  return { card, dialogs, notes, toasts, writes, callWS };
}

/** What Home Assistant's `hass-notification` is handed. */
interface Toast {
  message: string;
  action?: { text: string; action: () => void };
  duration?: number;
}

function stubGeometry(card: Card) {
  for (const [index, body] of all(card, '.grid-day-body').entries()) {
    placeAt(body, { left: 50 + index * 100, top: 80, width: 100, height: 900 });
  }
}

const all = <T extends Element = HTMLElement>(card: Card, selector: string): T[] =>
  Array.from(card.shadowRoot!.querySelectorAll<T>(selector));
const bodies = (card: Card) => all(card, '.grid-day-body');
/** The grid's own block of an event, by its title; never the one a drag draws. */
const block = (card: Card, title: string) =>
  all(card, '.grid-event').find(
    (element) =>
      !element.closest('.grid-new-event') &&
      element.querySelector('.event-title')?.textContent?.includes(title),
  )!;
/** The block a drag draws, and where: each day's time area holding one. */
const drawn = (card: Card) =>
  all(card, '.grid-new-event').map((host) => host.closest<HTMLElement>('.grid-day-body'));
/** What the drawn block reads: title, then time. */
const label = (card: Card) => {
  const moved = card.shadowRoot!.querySelector('.grid-new-event > .event');
  if (!moved) return null;
  const text = (selector: string) =>
    (moved.querySelector(selector)?.textContent ?? '').replace(/\s+/g, ' ').trim();
  return `${text('.event-title')}\n${text('.time-actual')}`;
};
const origin = (card: Card, title: string) =>
  block(card, title)?.getAttribute('data-move-origin') ?? null;

/**
 * A crammed grid's events area, 250 px wide, scrolling its days under an hour axis pinned 50 px
 * wide at its start (backlog item 663).
 */
function pinAxis(card: Card): { scrollTo(left: number): void } {
  const area = card.shadowRoot!.querySelector('.content-container')!;
  placeAt(area, { left: 0, top: 0, width: 250, height: 1000 });
  Object.defineProperty(area, 'clientLeft', { configurable: true, value: 0 });
  Object.defineProperty(area, 'clientWidth', { configurable: true, value: 250 });
  let scrollLeft = 0;
  Object.defineProperty(area, 'scrollLeft', { configurable: true, get: () => scrollLeft });
  placeAt(card.shadowRoot!.querySelector('.grid-container > .grid-axis')!, {
    left: 0,
    top: 80,
    width: 50,
    height: 900,
  });
  return {
    scrollTo: (left) => {
      scrollLeft = left;
    },
  };
}

function placeAt(
  element: Element,
  rect: { left: number; top: number; width: number; height: number },
) {
  vi.spyOn(element, 'getBoundingClientRect').mockReturnValue({
    ...rect,
    x: rect.left,
    y: rect.top,
    right: rect.left + rect.width,
    bottom: rect.top + rect.height,
    toJSON: () => rect,
  } as DOMRect);
}

function pointer(
  target: EventTarget,
  type: string,
  x: number,
  y: number,
  pointerType = 'mouse',
  pointerId = 1,
): Event {
  const ev = new Event(type, { bubbles: true, composed: true, cancelable: true });
  target.dispatchEvent(
    Object.assign(ev, {
      pointerId,
      button: 0,
      isPrimary: pointerId === 1,
      pointerType,
      clientX: x,
      clientY: y,
    }),
  );
  return ev;
}

/** A drag from one point to another, its pointer-down on what it starts on. */
function drag(
  from: Element,
  start: [number, number],
  end: [number, number],
  pointerType = 'mouse',
): void {
  pointer(from, 'pointerdown', ...start, pointerType);
  if (pointerType !== 'mouse') hold();
  pointer(from, 'pointermove', start[0], start[1] + 20, pointerType);
  pointer(from, 'pointermove', ...end, pointerType);
  pointer(from, 'pointerup', ...end, pointerType);
}

const hold = () => vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 1);
/** Lets what waits on answers go on: the read before a write, the write, and the load after it. */
const settle = async () => {
  for (let turn = 0; turn < 3; turn++) await vi.advanceTimersByTimeAsync(0);
};
const dentistMovedTo = (dtstart: string, dtend: string) => ({
  type: 'calendar/event/update',
  entity_id: ANNA,
  uid: 'uid-dentist',
  event: { summary: 'Dentist', dtstart, dtend, location: 'Main Street 1' },
});

/** Whether a fetch looks for one event about to be written, a month either way, not for the days shown. */
const readsOne = (path: unknown) => {
  const query = new URLSearchParams(String(path).split('?')[1]);
  return Date.parse(query.get('end')!) - Date.parse(query.get('start')!) > 60 * 86400000;
};

/**
 * Holds every later fetch of the card's events until the test answers it, as the refresh after
 * a write that has not come back yet.
 *
 * @param card - The card whose fetches to hold
 * @param events - What the fetches answer with
 * @param before - What a search for one event is answered with, at once
 * @returns Answers the fetches under way with the events
 */
function holdFetches(
  card: Card,
  events: unknown[],
  before: unknown[] = [DENTIST],
): () => Promise<void> {
  const waiting: Array<(events: unknown) => void> = [];
  vi.mocked(card.hass.callApi).mockImplementation((_method, path) =>
    readsOne(path) ? Promise.resolve(before) : new Promise((resolve) => waiting.push(resolve)),
  );
  const release = () => {
    for (const resolve of waiting.splice(0)) resolve(events);
  };
  onTestFinished(release);
  return async () => {
    await settle();
    expect(waiting.length).toBeGreaterThan(0);
    release();
    await settle();
  };
}

beforeEach(() => {
  forgetMoves();
  clearPageStore();
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_NOW);
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('moving an event in a grid by drag', () => {
  it('moves with a mouse, by quarter hours and across days, and writes it once on release', async () => {
    const { card, writes, dialogs } = await mount(DETAILS);
    const dentist = block(card, 'Dentist');

    // Grabbed at 14:30, half way down its hour.
    pointer(dentist, 'pointerdown', X(0), Y(14, 30));
    expect(drawn(card)).toEqual([]);
    pointer(dentist, 'pointermove', X(0), Y(14, 50));

    // Lifted: drawn as itself where it is, its own block faded under it.
    expect(drawn(card)).toEqual([bodies(card)[0]]);
    expect(origin(card, 'Dentist')).toBe('lifted');
    // Marked as lifted, which is what draws it over the now line.
    expect(all(card, '.grid-new-event[data-lifted]')).toHaveLength(1);

    // Down two hours and seven minutes, which rounds to two hours, and a day across.
    pointer(dentist, 'pointermove', X(1), Y(16, 37));
    expect(drawn(card)).toEqual([bodies(card)[1]]);
    expect(label(card)).toBe('Dentist\n16:00 - 17:00');
    expect(writes()).toEqual([]);

    const refresh = holdFetches(card, [
      {
        ...DENTIST,
        start: { dateTime: '2026-06-18T16:00:00Z' },
        end: { dateTime: '2026-06-18T17:00:00Z' },
      },
    ]);
    pointer(dentist, 'pointerup', X(1), Y(16, 37));
    await settle();

    expect(writes()).toEqual([dentistMovedTo('2026-06-18T16:00:00Z', '2026-06-18T17:00:00Z')]);
    // No popover, and the click the browser derives from the release opens none either.
    card.shadowRoot!.querySelector('ha-card')!.dispatchEvent(new MouseEvent('click'));
    expect(dialogs).toEqual([]);
    // Where it was dropped until the refresh brings it there; gone from where it was.
    expect(drawn(card)).toEqual([bodies(card)[1]]);
    expect(all(card, '.grid-new-event[data-lifted]')).toHaveLength(0);
    expect(origin(card, 'Dentist')).toBe('dropped');

    await refresh();
    await card.updateComplete;
    expect(drawn(card)).toEqual([]);
    expect(all(card, '[data-move-origin]')).toEqual([]);
    expect(bodies(card)[1].textContent).toContain('Dentist');
  });

  it('says when it starts after its title, where its block has no room for its time row', async () => {
    const { card } = await mount(DETAILS);
    const said = () =>
      all(card, '.grid-new-event')[0].style.getPropertyValue('--calendar-card-grid-carried-time');
    // No layout here: whether the fit left the block a time row, and how wide its title is.
    let rows = 1;
    const rects = vi.spyOn(HTMLElement.prototype, 'getClientRects').mockImplementation(function (
      this: HTMLElement,
    ) {
      return { length: this.matches('.time-actual') ? rows : 1 } as DOMRectList;
    });
    let room = 90;
    let line = 200;
    const title = (property: string, width: () => number) =>
      vi.spyOn(HTMLElement.prototype, property as never, 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        return this.matches('.event-title') ? width() : line;
      } as never);
    const refit = () =>
      (
        card as unknown as { _grid: { applyGridDisclosureSafety(blocks: HTMLElement[]): void } }
      )._grid.applyGridDisclosureSafety(all(card, '.grid-new-event > .grid-event'));
    const untimed = () => all(card, '.grid-new-event > .grid-event')[0].dataset.untimed;

    const dentist = block(card, 'Dentist');
    pointer(dentist, 'pointerdown', X(0), Y(14, 30));
    pointer(dentist, 'pointermove', X(0), Y(14, 50));
    expect(said()).toBe('"14:15"');
    pointer(dentist, 'pointermove', X(1), Y(16, 37));
    expect(said()).toBe('"16:00"');
    const widths: Array<{ mockRestore(): void }> = [
      title('clientWidth', () => room),
      title('scrollWidth', () => 90),
    ];
    const boxes = vi
      .spyOn(HTMLElement.prototype, 'getBoundingClientRect')
      .mockImplementation(function (this: HTMLElement) {
        return new DOMRect(0, 0, this.matches('.event-title') ? room : line, 20);
      });
    refit();
    expect(untimed()).toBeUndefined();
    rows = 0;
    refit();
    expect(untimed()).toBe('');
    // No room for a letter beside the time: the title gives way whole.
    room = 4;
    refit();
    expect(untimed()).toBe('alone');
    // No room even for the time: the bar goes too, then it is drawn smaller.
    widths.push(
      vi.spyOn(HTMLElement.prototype, 'scrollWidth', 'get').mockImplementation(function (
        this: HTMLElement,
      ) {
        return this.matches('.summary-row') ? 50 : 90;
      }),
    );
    line = 40;
    refit();
    expect(untimed()).toBe('alone bare');
    expect(
      all(card, '.grid-new-event > .grid-event')[0].style.getPropertyValue(
        '--calendar-card-grid-carried-scale',
      ),
    ).toBe('0.8');
    // The blocks the grid draws itself are never marked.
    expect(all(card, '[data-untimed]')).toHaveLength(1);
    for (const spy of [rects, boxes, ...widths]) spy.mockRestore();
  });

  it('moves on a card that leaves the event tap at its default, which opens the popover', async () => {
    const { card, writes } = await mount({});
    drag(block(card, 'Dentist'), [X(0), Y(14, 30)], [X(0), Y(11, 30)]);
    await settle();
    expect(writes()).toEqual([dentistMovedTo('2026-06-17T11:00:00Z', '2026-06-17T12:00:00Z')]);
  });

  it('says where it moved it, and Undo writes it back to the times it had', async () => {
    const { card, writes, toasts } = await mount(DETAILS);
    holdFetches(card, [DENTIST]);
    drag(block(card, 'Dentist'), [X(0), Y(14, 30)], [X(0), Y(11, 30)]);
    await settle();
    expect(writes()).toEqual([dentistMovedTo('2026-06-17T11:00:00Z', '2026-06-17T12:00:00Z')]);
    expect(drawn(card)).toEqual([bodies(card)[0]]);
    expect(toasts).toEqual([
      {
        message: 'Moved to 11:00',
        action: { text: 'Undo', action: expect.any(Function) },
        duration: Constants.TIMING.NOTICE_WITH_BUTTON,
      },
    ]);

    const moved = {
      ...DENTIST,
      start: { dateTime: '2026-06-17T11:00:00Z' },
      end: { dateTime: '2026-06-17T12:00:00Z' },
    };
    holdFetches(card, [DENTIST], [moved]);
    toasts[0].action!.action();
    await settle();
    expect(writes()).toEqual([
      dentistMovedTo('2026-06-17T11:00:00Z', '2026-06-17T12:00:00Z'),
      dentistMovedTo('2026-06-17T14:00:00Z', '2026-06-17T15:00:00Z'),
    ]);
    // Moved back before the refresh after the move brought it: the block drawn where it was
    // dropped goes, and the event is drawn where it was.
    await card.updateComplete;
    expect(drawn(card)).toEqual([]);
    expect(all(card, '[data-move-origin]')).toEqual([]);
    expect(toasts).toHaveLength(1);
  });

  describe('in a message of the card’s own', () => {
    // A modal dialog, as full size is, leaves everything outside it inert: Home Assistant's
    // notification was seen over it, and its Undo couldn't be pressed (backlog item 993).
    it('offers Undo inside the dialog that holds the card, where it can be pressed', async () => {
      withPopovers();
      const { card, writes, toasts } = await mount(DETAILS);
      const dialog = document.body.appendChild(document.createElement('dialog'));
      dialog.append(card);
      await settle();
      holdFetches(card, [DENTIST]);
      drag(block(card, 'Dentist'), [X(0), Y(14, 30)], [X(0), Y(11, 30)]);
      await settle();
      const said = noticeOf(card)!;
      expect(said).toMatchObject({ title: 'Dentist', text: 'Moved to 11:00', failed: false });
      expect(toasts).toEqual([]);
      const within = (node: Node | null): boolean =>
        node !== null &&
        (node === dialog || within(node.parentNode ?? (node as ShadowRoot).host ?? null));
      expect(within(said.button)).toBe(true);
      const moved = {
        ...DENTIST,
        start: { dateTime: '2026-06-17T11:00:00Z' },
        end: { dateTime: '2026-06-17T12:00:00Z' },
      };
      holdFetches(card, [DENTIST], [moved]);
      said.button!.click();
      await settle();
      expect(writes().map(({ event }) => (event as { dtstart: string }).dtstart)).toEqual([
        '2026-06-17T11:00:00Z',
        '2026-06-17T14:00:00Z',
      ]);
    });

    it('knows where the event stands, dropped and once the refresh has drawn it there', async () => {
      withPopovers();
      const { card } = await mount(DETAILS);
      const moved = {
        ...DENTIST,
        start: { dateTime: '2026-06-18T11:00:00Z' },
        end: { dateTime: '2026-06-18T12:00:00Z' },
      };
      const refresh = holdFetches(card, [moved]);
      drag(block(card, 'Dentist'), [X(0), Y(14, 30)], [X(1), Y(11, 30)]);
      await settle();
      const area = { left: 0, top: 0, width: 400, height: 300 };
      placeAt(card.shadowRoot!.querySelector('.content-container')!, area);
      const notice = card.shadowRoot!.querySelector('calendar-card-pro-dev-notice');
      const { box } = (notice as unknown as { _host: NoticeHost })._host;
      const at = { left: 150, top: 280, width: 100, height: 60 };
      placeAt(all(card, '.grid-new-event .grid-event')[0], at);
      // As far as the events area shows it.
      expect(box!()).toEqual({ left: 150, top: 280, right: 250, bottom: 300 });

      await refresh();
      await card.updateComplete;
      placeAt(block(card, 'Dentist'), { ...at, top: 200 });
      expect(box!()).toEqual({ left: 150, top: 200, right: 250, bottom: 260 });
      placeAt(block(card, 'Dentist'), { ...at, top: 900 });
      expect(box!()).toBeUndefined();
    });

    const MOVED = {
      ...DENTIST,
      start: { dateTime: '2026-06-17T11:00:00Z' },
      end: { dateTime: '2026-06-17T12:00:00Z' },
    };
    const move = (card: Card) => drag(block(card, 'Dentist'), [X(0), Y(14, 30)], [X(0), Y(11, 30)]);
    const hostOf = (card: Card) =>
      (
        card.shadowRoot!.querySelector('calendar-card-pro-dev-notice') as unknown as {
          _host: NoticeHost;
        }
      )._host;

    it('looks for the event in the card that says it on, once full size has closed', async () => {
      withPopovers();
      const { card: opener } = await mount(DETAILS);
      const { card: full } = await mount(DETAILS);
      const tell = vi.fn((notice, left) =>
        (opener as unknown as { _notify(...all: unknown[]): void })._notify(notice, left),
      );
      Object.assign(full, { overlayFrame: { close: vi.fn(), hidden: [], tell } });
      const refresh = holdFetches(full, [MOVED]);
      move(full);
      await settle();
      await refresh();
      expect(noticeOf(full)).toBeDefined();
      full.remove();
      await settle();
      expect(tell).toHaveBeenCalledOnce();
      expect(noticeOf(opener)).toMatchObject({ title: 'Dentist' });
      placeAt(opener.shadowRoot!.querySelector('.content-container')!, {
        left: 0,
        top: 0,
        width: 400,
        height: 900,
      });
      placeAt(block(opener, 'Dentist'), { left: 50, top: 320, width: 100, height: 60 });
      expect(hostOf(opener).box!()).toEqual({ left: 50, top: 320, right: 150, bottom: 380 });
    });

    it('knows where the event stands when it offers Retry, too', async () => {
      withPopovers();
      const { card } = await mount(DETAILS);
      const refresh = holdFetches(card, [MOVED]);
      move(card);
      await settle();
      await refresh();
      vi.mocked(card.hass.callApi).mockRejectedValue(new Error('offline'));
      noticeOf(card)!.button!.click();
      await settle();
      expect(noticeOf(card)?.button?.textContent?.trim()).toBe('Retry');
      const area = { left: 0, top: 0, width: 400, height: 900 };
      placeAt(card.shadowRoot!.querySelector('.content-container')!, area);
      const at = { left: 50, top: 320, width: 100, height: 60 };
      placeAt(block(card, 'Dentist'), at);
      expect(hostOf(card).box!()).toEqual({ left: 50, top: 320, right: 150, bottom: 380 });
    });

    it.each<[string, Record<string, unknown>]>([
      ['private', { entities: [{ entity: ANNA, private: true }] }],
      ['no longer the card’s to change', { allow_event_edit: false }],
      ['no longer on the card', { entities: [READ_ONLY] }],
    ])('goes once its calendar is %s, or is never said', async (_what, more) => {
      withPopovers();
      const { card } = await mount(DETAILS);
      const config = (card as unknown as { given: { config: Record<string, unknown> } }).given
        .config;
      move(card);
      await settle();
      expect(noticeOf(card)?.title).toBe('Dentist');
      card.setConfig({ ...config, ...more });
      await vi.waitFor(() => expect(noticeOf(card)).toBeUndefined());

      let answer: () => void = () => undefined;
      const { card: slow, writes } = await mount(
        DETAILS,
        [DENTIST],
        () => new Promise<undefined>((resolve) => (answer = () => resolve(undefined))),
      );
      move(slow);
      await settle();
      expect(writes()).toHaveLength(1);
      slow.setConfig({ ...config, ...more });
      answer();
      await settle();
      expect(noticeOf(slow)).toBeUndefined();
    });

    it.each([
      ['while it stands', false],
      ['before the answer', true],
    ])('goes where the filter hides its calendar %s', async (_when, waits) => {
      withPopovers();
      let answer: () => void = () => undefined;
      const config = {
        ...DETAILS,
        entities: [ANNA, READ_ONLY],
        toolbar: { show: true, legend: 'chips' },
      };
      const { card } = await mount(config, [DENTIST], () =>
        waits ? new Promise<void>((resolve) => (answer = resolve)) : Promise.resolve(),
      );
      move(card);
      await settle();
      expect(noticeOf(card)?.title).toBe(waits ? undefined : 'Dentist');
      all(card, '.legend-chip')[0].click();
      answer();
      await vi.advanceTimersByTimeAsync(300);
      expect(noticeOf(card)).toBeUndefined();
    });

    it('stays where another entry of its calendar became private', async () => {
      withPopovers();
      const { card } = await mount(DETAILS);
      const { config } = (card as unknown as { given: { config: Record<string, unknown> } }).given;
      move(card);
      await settle();
      const entities = [
        { entity: ANNA, private: true, allowlist: 'Doctor' },
        { entity: ANNA, blocklist: 'Doctor' },
      ];
      card.setConfig({ ...config, entities });
      await settle();
      await settle();
      expect(noticeOf(card)?.title).toBe('Dentist');
    });
  });

  it('undoes it however long the message was held', async () => {
    const { card, writes, toasts } = await mount(DETAILS);
    drag(block(card, 'Dentist'), [X(0), Y(14, 30)], [X(0), Y(11, 30)]);
    await settle();
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 10 * 60_000);
    // Another event, whose move lets go of what isn't needed of the first.
    await moveEvent(card.hass, {
      entityId: ANNA,
      uid: 'uid-other',
      from: Times.timesFromEntry('2026-06-17T09:00:00Z', '2026-06-17T10:00:00Z')!,
      to: Times.timesFromEntry('2026-06-17T10:00:00Z', '2026-06-17T11:00:00Z')!,
      began: 0,
    });
    vi.mocked(card.hass.callApi).mockImplementation(async () => [
      {
        ...DENTIST,
        start: { dateTime: '2026-06-17T11:00:00Z' },
        end: { dateTime: '2026-06-17T12:00:00Z' },
      },
    ]);
    toasts[0].action!.action();
    await settle();
    expect(writes().map(({ event }) => (event as { dtstart: string }).dtstart)).toEqual([
      '2026-06-17T11:00:00Z',
      '2026-06-17T14:00:00Z',
    ]);
  });

  it('names the day in what it says where the move took the event to another day', async () => {
    const { card, notes } = await mount({ ...DETAILS, time_24h: false });
    drag(block(card, 'Dentist'), [X(0), Y(14, 30)], [X(1), Y(16, 30)]);
    await settle();
    expect(notes).toEqual(['Moved to Thu 4:00 PM']);
  });

  it("says it in the card's language", async () => {
    const { card, toasts } = await mount({ ...DETAILS, language: 'de' });
    drag(block(card, 'Dentist'), [X(0), Y(14, 30)], [X(0), Y(11, 30)]);
    await settle();
    expect(toasts.map(({ message, action }) => [message, action?.text])).toEqual([
      ['Verschoben auf 11:00', 'Rückgängig'],
    ]);
  });

  it("shows Home Assistant's reason when moving it back is refused", async () => {
    let refuse = false;
    const { card, writes, notes, toasts } = await mount(DETAILS, [DENTIST], async () => {
      if (refuse) throw { code: 'invalid_format', message: 'Event overlaps a locked slot' };
      return undefined;
    });
    drag(block(card, 'Dentist'), [X(0), Y(14, 30)], [X(0), Y(11, 30)]);
    await settle();
    refuse = true;
    const moved = [
      {
        ...DENTIST,
        start: { dateTime: '2026-06-17T11:00:00Z' },
        end: { dateTime: '2026-06-17T12:00:00Z' },
      },
    ];
    vi.mocked(card.hass.callApi).mockImplementation(async () => moved);
    toasts[0].action!.action();
    await settle();
    expect(writes()).toHaveLength(2);
    expect(notes).toEqual(['Moved to 11:00', 'Event overlaps a locked slot']);
  });

  it('keeps the minute within its quarter, and the length, as it moves', async () => {
    const odd = {
      ...DENTIST,
      start: { dateTime: '2026-06-17T14:10:00Z' },
      end: { dateTime: '2026-06-17T14:55:00Z' },
    };
    const { card, writes } = await mount(DETAILS, [odd]);
    drag(block(card, 'Dentist'), [X(0), Y(14, 20)], [X(0), Y(13, 34)]);
    await settle();
    expect(writes()).toEqual([dentistMovedTo('2026-06-17T13:25:00Z', '2026-06-17T14:10:00Z')]);
  });

  it('opens the popover on a click that does not move, and writes nothing', async () => {
    const { card, writes, dialogs } = await mount(DETAILS);
    const dentist = block(card, 'Dentist');
    pointer(dentist, 'pointerdown', X(0), Y(14, 30));
    pointer(dentist, 'pointermove', X(0), Y(14, 33));
    pointer(dentist, 'pointerup', X(0), Y(14, 33));
    await settle();
    expect(dialogs.map(({ dialogParams }) => dialogParams.mode)).toEqual(['event']);
    expect(dialogs[0].dialogParams.moved).toBeUndefined();
    expect(writes()).toEqual([]);
    expect(drawn(card)).toEqual([]);
  });

  describe('a long press let go where it was', () => {
    it.each(['mouse', 'touch'])(
      'opens the popover by %s where a hold runs nothing, as a tap does, and writes nothing',
      async (pointerType) => {
        const { card, writes, dialogs } = await mount(DETAILS);
        const dentist = block(card, 'Dentist');
        pointer(dentist, 'pointerdown', X(0), Y(14, 30), pointerType);
        hold();
        // Lifted, as a hold on an event a drag may move lifts it.
        expect(drawn(card)).toEqual([bodies(card)[0]]);
        pointer(dentist, 'pointermove', X(0), Y(14, 33), pointerType);
        pointer(dentist, 'pointerup', X(0), Y(14, 33), pointerType);
        // The click a browser derives from the press opens no second one.
        dentist.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
        await settle();

        expect(dialogs.map(({ dialogParams }) => dialogParams.entry?.summary)).toEqual(['Dentist']);
        expect(dialogs[0].dialogParams.moved).toBeUndefined();
        expect(writes()).toEqual([]);
        expect(drawn(card)).toEqual([]);
        expect(origin(card, 'Dentist')).toBeNull();
      },
    );

    it("runs the card's hold instead, where it has one", async () => {
      const { card, writes, dialogs } = await mount({
        ...DETAILS,
        hold_action: { action: 'more-info' },
      });
      const actions: string[] = [];
      card.addEventListener('hass-action', (ev) =>
        actions.push((ev as Event & { detail: { action: string } }).detail.action),
      );
      const dentist = block(card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30));
      hold();
      pointer(dentist, 'pointerup', X(0), Y(14, 30));
      await settle();
      expect(actions).toEqual(['hold']);
      expect(dialogs).toEqual([]);
      expect(writes()).toEqual([]);
    });

    it.each(['list', 'column', 'grid', 'month'])(
      'opens the popover in %s view, where no hold action is set',
      async (view) => {
        const { card, dialogs } = await mount({ view });
        // The innermost button naming the event, which is the event's own.
        const targets = all(card, view === 'grid' ? '.grid-event' : '[role="button"]').filter(
          (element) => element.textContent?.includes('Dentist'),
        );
        const target = targets[targets.length - 1];
        pointer(target, 'pointerdown', X(0), Y(14, 30), 'touch');
        hold();
        pointer(target, 'pointerup', X(0), Y(14, 30), 'touch');
        await settle();
        expect(dialogs.map(({ dialogParams }) => dialogParams.entry?.summary)).toEqual(['Dentist']);
      },
    );
  });

  describe('off the card', () => {
    const onCard = async (events?: unknown[]) => {
      const made = await mount(DETAILS, events);
      placeAt(made.card.shadowRoot!.querySelector('ha-card')!, {
        left: 40,
        top: 0,
        width: 320,
        height: 990,
      });
      return made;
    };
    const lift = (element: Element, type: string, x: number, y: number) => {
      pointer(element, 'pointerdown', x, y, type);
      if (type !== 'mouse') hold();
      pointer(element, 'pointermove', x, y + 60, type);
    };

    it.each([
      ['mouse', 'a single event', DENTIST, X(0), Y(14, 30), 0, 'Dentist\n14:00 - 15:00'],
      ['touch', 'a single event', DENTIST, X(0), Y(14, 30), 0, 'Dentist\n14:00 - 15:00'],
      ['mouse', 'a repeating event', SWIM, X(1), Y(9, 30), 1, 'Swim\n9:00 - 10:00'],
    ])(
      'puts back, with a %s, %s let go there',
      async (type, _name, event, x, y, column, atStart) => {
        const { card, dialogs, notes, writes } = await onCard([event]);
        const element = block(card, event.summary);
        lift(element, type, x, y);
        pointer(element, 'pointermove', X(2), Y(17), type);
        expect(drawn(card)).toEqual([bodies(card)[2]]);

        // It shows that it goes back before it is let go.
        pointer(element, 'pointermove', 385, Y(17), type);
        expect(drawn(card)).toEqual([bodies(card)[column]]);
        expect(label(card)).toBe(atStart);

        pointer(element, 'pointerup', 385, Y(17), type);
        element.dispatchEvent(
          new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }),
        );
        await settle();
        expect(drawn(card)).toEqual([]);
        expect(origin(card, event.summary)).toBeNull();
        expect([writes(), dialogs, notes]).toEqual([[], [], []]);
      },
    );

    /** Has the page scroll the card and its days up, as a wheel does under a pointer that rests. */
    const scrolls = (card: Card) => {
      const page = document.documentElement;
      onTestFinished(() => {
        page.scrollTop = 0;
      });
      const boxes = [card, card.shadowRoot!.querySelector('ha-card')!, ...bodies(card)].map(
        (element) => {
          const { left, top, width, height } = element.getBoundingClientRect();
          return { element, left, top, width, height };
        },
      );
      return (to: number) => {
        page.scrollTop = to;
        for (const { element, top, ...box } of boxes) placeAt(element, { ...box, top: top - to });
        document.dispatchEvent(new Event('scroll'));
      };
    };

    it('puts it back where only the release is off the card, and moves it where only that is on it', async () => {
      const out = await onCard();
      const first = block(out.card, 'Dentist');
      lift(first, 'mouse', X(0), Y(14, 30));
      pointer(first, 'pointerup', 500, Y(16, 30));
      await settle();
      expect([out.writes(), drawn(out.card)]).toEqual([[], []]);
      out.card.remove();

      const { card, writes } = await onCard();
      const dentist = block(card, 'Dentist');
      lift(dentist, 'mouse', X(0), Y(14, 30));
      pointer(dentist, 'pointermove', 500, Y(16, 30));
      pointer(dentist, 'pointerup', X(1), Y(16, 30));
      await settle();
      expect(writes()).toEqual([dentistMovedTo('2026-06-18T16:00:00Z', '2026-06-18T17:00:00Z')]);
    });

    it('goes by where a scroll takes the card under a pointer that rests', async () => {
      const { card, writes } = await onCard();
      const scrollTo = scrolls(card);
      const dentist = block(card, 'Dentist');
      lift(dentist, 'mouse', X(0), Y(14, 30));
      expect(label(card)).toBe('Dentist\n15:00 - 16:00');
      scrollTo(60);
      expect(label(card), 'it stays under the pointer').toBe('Dentist\n16:00 - 17:00');
      scrollTo(900);
      expect(label(card), 'the card has gone from under it').toBe('Dentist\n14:00 - 15:00');
      scrollTo(120);
      expect(label(card)).toBe('Dentist\n17:00 - 18:00');
      pointer(dentist, 'pointerup', X(0), Y(15, 30));
      await settle();
      expect(writes()).toEqual([dentistMovedTo('2026-06-17T17:00:00Z', '2026-06-17T18:00:00Z')]);
    });

    it('writes nothing once a scroll has taken the card away', async () => {
      const { card, writes, dialogs } = await onCard();
      const scrollTo = scrolls(card);
      const dentist = block(card, 'Dentist');
      lift(dentist, 'mouse', X(0), Y(14, 30));
      scrollTo(900);
      pointer(dentist, 'pointerup', X(0), Y(15, 30));
      await settle();
      expect([writes(), dialogs, drawn(card)]).toEqual([[], [], []]);
    });

    it('leaves a hold that stays put the tap it is, whatever scrolls by under it', async () => {
      const { card, writes, dialogs } = await onCard();
      const scrollTo = scrolls(card);
      const dentist = block(card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30), 'touch');
      hold();
      scrollTo(60);
      expect(label(card)).toBe('Dentist\n14:00 - 15:00');
      pointer(dentist, 'pointerup', X(0) + 3, Y(14, 30) + 3, 'touch');
      await settle();
      expect(writes()).toEqual([]);
      expect(dialogs.map(({ dialogParams }) => dialogParams.entry?.summary)).toEqual(['Dentist']);
    });

    it('puts it back over the to-do sidebar beside the days', async () => {
      const { card, writes } = await onCard();
      const dock = document.createElement('div');
      dock.className = 'todo-dock';
      dock.innerHTML = '<aside class="todo-sidebar"></aside>';
      card.shadowRoot!.querySelector('ha-card')!.append(dock);
      placeAt(dock.firstElementChild!, { left: 250, top: 60, width: 110, height: 920 });
      const dentist = block(card, 'Dentist');
      lift(dentist, 'mouse', X(0), Y(14, 30));
      pointer(dentist, 'pointermove', 262, Y(16, 30));
      expect(drawn(card)).toEqual([bodies(card)[2]]);
      pointer(dentist, 'pointermove', 263, Y(16, 30));
      expect(drawn(card)).toEqual([bodies(card)[0]]);
      pointer(dentist, 'pointerup', 263, Y(16, 30));
      await settle();
      expect(writes()).toEqual([]);
    });

    it('follows the pointer again once it is back on the card', async () => {
      const { card, writes } = await onCard();
      const dentist = block(card, 'Dentist');
      lift(dentist, 'mouse', X(0), Y(14, 30));
      pointer(dentist, 'pointermove', 500, Y(16, 30));
      pointer(dentist, 'pointermove', X(1), Y(16, 30));
      expect(drawn(card)).toEqual([bodies(card)[1]]);
      pointer(dentist, 'pointerup', X(1), Y(16, 30));
      await settle();
      expect(writes()).toEqual([dentistMovedTo('2026-06-18T16:00:00Z', '2026-06-18T17:00:00Z')]);
    });

    it.each([
      ['mouse', 1002],
      ['touch', 1014],
    ])('keeps a %s’s drop at the last hour that slips just past the edge', async (type, y) => {
      const { card, writes } = await onCard();
      const dentist = block(card, 'Dentist');
      lift(dentist, type, X(0), Y(14, 30));
      pointer(dentist, 'pointermove', X(0), y, type);
      pointer(dentist, 'pointerup', X(0), y, type);
      await settle();
      expect(writes()).toEqual([dentistMovedTo('2026-06-17T21:30:00Z', '2026-06-17T22:30:00Z')]);
    });
  });

  it('draws no fade over the events while a drag holds one, and the fade again after', async () => {
    const { card } = await mount(DETAILS);
    const area = card.shadowRoot!.querySelector<HTMLElement>('.content-container')!;
    for (const [name, value] of Object.entries({ clientHeight: 300, scrollHeight: 900 })) {
      Object.defineProperty(area, name, { value, configurable: true });
    }
    measureEdges(area);
    const fades = () => area.style.getPropertyValue('mask-image') !== '';
    expect(fades()).toBe(true);
    const dentist = block(card, 'Dentist');
    pointer(dentist, 'pointerdown', X(0), Y(14, 30));
    expect(fades()).toBe(true);
    pointer(dentist, 'pointermove', X(1), Y(16, 30));
    expect(fades()).toBe(false);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    pointer(dentist, 'pointerup', X(1), Y(16, 30));
    await settle();
    expect(fades()).toBe(true);
  });

  describe('while the days or their hours move under it', () => {
    const FAIR = { summary: 'Fair', start: { date: '2026-06-17' }, end: { date: '2026-06-18' } };
    /** Where the days lie: 40 px lower under an all-day event, and by `move` for anything else. */
    const layOut = (card: Card, move: () => [number, number] = () => [0, 0]) => {
      const top = card.shadowRoot!;
      vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function (
        this: Element,
      ) {
        const index = [...top.querySelectorAll('.grid-day-body')].indexOf(this);
        if (index < 0) return new DOMRect();
        const [x, y] = move();
        const band = top.querySelector('.grid-allday-band') ? 40 : 0;
        return new DOMRect(50 + index * 100 + x, 80 + band + y, 100, 900);
      });
      for (const body of bodies(card)) vi.mocked(body.getBoundingClientRect).mockRestore();
    };
    const arrive = async (card: Card, events: unknown[]) => {
      vi.mocked(card.hass.callApi).mockResolvedValue(events);
      await (card as Card & { updateEvents(mode: string): Promise<void> }).updateEvents('reload');
      await settle();
      await card.updateComplete;
    };
    const actionsOf = (card: Card) => {
      const actions: string[] = [];
      card.addEventListener('hass-action', (ev) =>
        actions.push((ev as Event & { detail: { action: string } }).detail.action),
      );
      return actions;
    };
    /** What a press that ended without a word leaves: nothing written, opened, run or drawn. */
    const nothingOf = async (ran: Awaited<ReturnType<typeof mount>>, actions: string[]) => {
      await settle();
      ran.card.shadowRoot!.querySelector('ha-card')!.dispatchEvent(new MouseEvent('click'));
      expect(ran.writes()).toEqual([]);
      expect(ran.dialogs).toEqual([]);
      expect(actions).toEqual([]);
      expect(drawn(ran.card)).toEqual([]);
      expect(origin(ran.card, 'Dentist')).toBeNull();
    };

    it.each(['mouse', 'touch'])(
      'ends a %s drag with nothing written as an all-day event pushes the hours down',
      async (pointerType) => {
        const ran = await mount(DETAILS);
        const { card } = ran;
        const actions = actionsOf(card);
        layOut(card);
        const dentist = block(card, 'Dentist');
        pointer(dentist, 'pointerdown', X(0), Y(14, 30), pointerType);
        if (pointerType === 'touch') hold();
        else pointer(dentist, 'pointermove', X(0), Y(14, 50), pointerType);
        expect(drawn(card)).toHaveLength(1);
        await arrive(card, [DENTIST, FAIR]);
        expect(card.shadowRoot!.querySelector('.grid-allday-band')!.textContent).toContain('Fair');

        pointer(dentist, 'pointermove', X(1), Y(14, 30), pointerType);
        expect(drawn(card)).toEqual([]);
        pointer(dentist, 'pointerup', X(1), Y(14, 30), pointerType);
        await nothingOf(ran, actions);
      },
    );

    it('lifts nothing where they moved between the press and the drag', async () => {
      const ran = await mount(DETAILS);
      const actions = actionsOf(ran.card);
      layOut(ran.card);
      const dentist = block(ran.card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30));
      await arrive(ran.card, [DENTIST, FAIR]);
      pointer(dentist, 'pointermove', X(0), Y(15, 30));
      pointer(dentist, 'pointerup', X(0), Y(15, 30));
      await nothingOf(ran, actions);
    });

    it.each([
      ['down by a pixel', [0, 1]],
      ['across', [100, 0]],
    ] as const)('runs nothing at a release they moved %s before', async (_, by) => {
      const ran = await mount({ event_tap_action: { action: 'more-info' }, ...ON_HOLD });
      const actions = actionsOf(ran.card);
      let moved: readonly [number, number] = [0, 0];
      layOut(ran.card, () => [...moved]);
      const dentist = block(ran.card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30));
      pointer(dentist, 'pointermove', X(0), Y(15, 30));
      expect(drawn(ran.card)).toHaveLength(1);
      moved = by;
      pointer(dentist, 'pointerup', X(0), Y(15, 30));
      await nothingOf(ran, actions);
    });

    it('ends with the day it began on, though the grid starts a day later', async () => {
      const ran = await mount(DETAILS);
      const actions = actionsOf(ran.card);
      layOut(ran.card);
      const dentist = block(ran.card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30));
      pointer(dentist, 'pointermove', X(0), Y(15, 30));
      vi.setSystemTime(new Date('2026-06-18T00:00:05Z'));
      await arrive(ran.card, [DENTIST, LUNCH]);
      pointer(dentist, 'pointermove', X(0), Y(15, 31));
      pointer(dentist, 'pointerup', X(0), Y(15, 31));
      await settle();
      expect(ran.writes()).toEqual([]);
      expect(ran.dialogs).toEqual([]);
      expect(actions).toEqual([]);
      expect(drawn(ran.card)).toEqual([]);
    });

    it('goes on through an update that moves nothing', async () => {
      const { card, writes } = await mount(DETAILS, [DENTIST, LUNCH]);
      layOut(card);
      const dentist = block(card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30));
      pointer(dentist, 'pointermove', X(0), Y(14, 50));
      await arrive(card, [DENTIST, LUNCH, SWIM]);
      expect(card.shadowRoot!.textContent).toContain(SWIM.summary);
      pointer(dentist, 'pointermove', X(1), Y(14, 30));
      pointer(dentist, 'pointerup', X(1), Y(14, 30));
      await settle();
      expect(writes()).toEqual([dentistMovedTo('2026-06-18T14:00:00Z', '2026-06-18T15:00:00Z')]);
    });

    it('goes on where someone scrolls the hours under it', async () => {
      const { card, writes } = await mount(DETAILS);
      const area = card.shadowRoot!.querySelector('.content-container')!;
      layOut(card, () => [0, -area.scrollTop]);
      const dentist = block(card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30));
      pointer(dentist, 'pointermove', X(0), Y(14, 50));
      area.scrollTop = 60;
      pointer(dentist, 'pointermove', X(0), Y(14, 30));
      pointer(dentist, 'pointerup', X(0), Y(14, 30));
      await settle();
      expect(writes()).toEqual([dentistMovedTo('2026-06-17T15:00:00Z', '2026-06-17T16:00:00Z')]);
    });

    it('goes on through a scroll in a scaled dashboard, and one that leaves a pinned card', async () => {
      const { card, writes } = await mount(DETAILS);
      const area = card.shadowRoot!.querySelector('.content-container')!;
      layOut(card, () => [0, -0.9 * area.scrollTop]);
      const boxOf = vi.mocked(Element.prototype.getBoundingClientRect).getMockImplementation()!;
      vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (
        this: Element,
      ) {
        return this === area ? new DOMRect(0, 0, 450, 900) : boxOf.call(this);
      });
      Object.defineProperty(area, 'offsetWidth', { configurable: true, value: 500 });
      const dentist = block(card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30));
      pointer(dentist, 'pointermove', X(0), Y(14, 50));
      area.scrollTop = 100;
      document.documentElement.scrollTop = 44;
      pointer(dentist, 'pointermove', X(0), Y(14, 30));
      pointer(dentist, 'pointerup', X(0), Y(14, 30));
      document.documentElement.scrollTop = 0;
      await settle();
      expect(writes()).toEqual([dentistMovedTo('2026-06-17T15:30:00Z', '2026-06-17T16:30:00Z')]);
    });

    it.each([
      ['the page scrolls back past a pinned card', 56, 0, false],
      ['the page scrolls back past a pinned card and a row arrives', 56, 0, true],
      ['the page scrolls on', 252, -98, false],
      ['the page scrolls on and a row arrives', 252, -98, true],
    ])('ends only where the hours moved inside the card: %s', async (_, scrolled, by, arrives) => {
      const page = document.documentElement;
      const ran = await mount(DETAILS);
      const { card } = ran;
      const actions = actionsOf(card);
      page.scrollTop = 154;
      const moved = () => (page.scrollTop === 154 ? 0 : by);
      layOut(card, () => [0, moved()]);
      const boxOf = vi.mocked(Element.prototype.getBoundingClientRect).getMockImplementation()!;
      vi.mocked(Element.prototype.getBoundingClientRect).mockImplementation(function (
        this: Element,
      ) {
        return this === card ? new DOMRect(0, moved(), 400, 1000) : boxOf.call(this);
      });
      const dentist = block(card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30));
      pointer(dentist, 'pointermove', X(0), Y(15, 30));
      page.scrollTop = scrolled;
      if (arrives) await arrive(card, [DENTIST, FAIR]);
      pointer(dentist, 'pointermove', X(0) + 1, Y(15, 30));
      pointer(dentist, 'pointerup', X(0) + 1, Y(15, 30));
      page.scrollTop = 0;
      if (arrives) return nothingOf(ran, actions);
      await settle();
      expect(ran.writes()).toHaveLength(1);
    });

    it('ends where a scroll cannot have carried the hours as far as they went', async () => {
      const ran = await mount(DETAILS);
      const actions = actionsOf(ran.card);
      const area = ran.card.shadowRoot!.querySelector('.content-container')!;
      layOut(ran.card, () => [0, area.scrollTop ? -60 : 0]);
      const dentist = block(ran.card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30));
      pointer(dentist, 'pointermove', X(0), Y(14, 50));
      area.scrollTop = 40;
      pointer(dentist, 'pointermove', X(0), Y(14, 40));
      pointer(dentist, 'pointerup', X(0), Y(14, 40));
      await nothingOf(ran, actions);
    });

    it('ends where a card that grows cuts the scroll of its hours short', async () => {
      const ran = await mount(DETAILS);
      const actions = actionsOf(ran.card);
      const area = ran.card.shadowRoot!.querySelector('.content-container')!;
      let visible = 300;
      Object.defineProperty(area, 'scrollHeight', { configurable: true, value: 900 });
      Object.defineProperty(area, 'clientHeight', { configurable: true, get: () => visible });
      layOut(ran.card, () => [0, -area.scrollTop]);
      area.scrollTop = 200;
      const dentist = block(ran.card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30) - 200);
      pointer(dentist, 'pointermove', X(0), Y(14, 50) - 200);
      expect(drawn(ran.card)).toHaveLength(1);
      // Someone scrolls on, and the card grows: the browser holds the scroll to what is left of it.
      visible = 650;
      area.scrollTop = 250;
      pointer(dentist, 'pointermove', X(0) + 1, Y(14, 50) - 200);
      pointer(dentist, 'pointerup', X(0) + 1, Y(14, 50) - 200);
      await nothingOf(ran, actions);
    });

    it('ends as the grid draws other hours in the same place', async () => {
      const ran = await mount(DETAILS);
      const actions = actionsOf(ran.card);
      layOut(ran.card);
      const dentist = block(ran.card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30));
      pointer(dentist, 'pointermove', X(0), Y(14, 50));
      ran.card.setConfig({
        entities: [ANNA],
        days_to_show: 3,
        show_empty_days: true,
        view: 'grid',
        scroll: 'off',
        time_grid: { start_time: '06:00', end_time: '21:00' },
        ...DETAILS,
      });
      await settle();
      await ran.card.updateComplete;
      pointer(dentist, 'pointermove', X(0), Y(14, 51));
      pointer(dentist, 'pointerup', X(0), Y(14, 51));
      await nothingOf(ran, actions);
    });

    it('keeps the click of a finger let go where it was from what came under it, and no other', async () => {
      const { card, writes, dialogs } = await mount(DETAILS);
      layOut(card);
      const dentist = block(card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30), 'touch', 1);
      hold();
      await arrive(card, [DENTIST, FAIR]);
      const fair = card.shadowRoot!.querySelector('.grid-banner')!;
      const clicked = (pointerId: number) => {
        const click = new MouseEvent('click', {
          bubbles: true,
          composed: true,
          cancelable: true,
          detail: 1,
        });
        fair.dispatchEvent(Object.assign(click, { pointerId }));
        return click.defaultPrevented;
      };
      // Not moved, it is let go over the event that came, which a browser clicks.
      pointer(card.shadowRoot!.querySelector('ha-card')!, 'pointerup', X(0), Y(14, 30), 'touch', 1);
      expect(clicked(1)).toBe(true);
      await settle();
      expect(writes()).toEqual([]);
      expect(dialogs).toEqual([]);
      // It was that one click.
      clicked(1);
      await settle();
      expect(dialogs).toHaveLength(1);
    });

    it('lets the click of the next press through', async () => {
      const { card, dialogs } = await mount(DETAILS);
      layOut(card);
      const dentist = block(card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30));
      pointer(dentist, 'pointermove', X(0), Y(15, 30));
      await arrive(card, [DENTIST, FAIR]);
      pointer(dentist, 'pointermove', X(0), Y(15, 31));
      pointer(document.body, 'pointerup', X(0), Y(15, 31));
      const fair = card.shadowRoot!.querySelector('.grid-banner')!;
      pointer(fair, 'pointerdown', X(0), 60);
      const click = new MouseEvent('click', { bubbles: true, composed: true, detail: 1 });
      pointer(fair, 'pointerup', X(0), 60);
      fair.dispatchEvent(Object.assign(click, { pointerId: 1 }));
      await settle();
      expect(dialogs).toHaveLength(1);
    });

    it('ends as the element that captured the pointer is replaced', async () => {
      const ran = await mount(DETAILS);
      const { card } = ran;
      layOut(card);
      const dentist = block(card, 'Dentist');
      const held = card.shadowRoot!.querySelector('ha-card')!;
      pointer(dentist, 'pointerdown', X(0), Y(14, 30));
      pointer(dentist, 'pointermove', X(0), Y(15, 30));
      // The first to-do list draws a card of its own kind.
      card.setConfig({
        entities: [ANNA],
        days_to_show: 3,
        show_empty_days: true,
        view: 'grid',
        scroll: 'off',
        todo_lists: ['todo.chores'],
        ...DETAILS,
      });
      await settle();
      await card.updateComplete;
      expect(held.isConnected).toBe(false);
      expect(drawn(card)).toEqual([]);
      // Released outside, it says nothing; the pointer only passes over the card afterwards.
      const across = card.shadowRoot!.querySelector('ha-card')!;
      pointer(across, 'pointermove', X(1), Y(12));
      pointer(across, 'pointerup', X(1), Y(12));
      await settle();
      expect(ran.writes()).toEqual([]);
      expect(ran.dialogs).toEqual([]);
    });
  });

  it('writes nothing for an event let go where it was taken from', async () => {
    const { card, writes, dialogs } = await mount(DETAILS);
    const dentist = block(card, 'Dentist');
    pointer(dentist, 'pointerdown', X(0), Y(14, 30));
    pointer(dentist, 'pointermove', X(1), Y(16, 30));
    pointer(dentist, 'pointermove', X(0), Y(14, 34));
    pointer(dentist, 'pointerup', X(0), Y(14, 34));
    await settle();
    expect(writes()).toEqual([]);
    expect(dialogs).toEqual([]);
    expect(drawn(card)).toEqual([]);
    expect(origin(card, 'Dentist')).toBeNull();
  });

  it('never drops on a day scrolled under the pinned hour axis', async () => {
    const { card, writes } = await mount(DETAILS, [DENTIST, LUNCH]);
    // A crammed grid scrolled so June 17 stands under the axis, pinned 50 px wide at the area's
    // start (backlog item 663): June 18 is the first day in view.
    for (const [index, body] of bodies(card).entries()) {
      placeAt(body, { left: -50 + index * 100, top: 80, width: 100, height: 900 });
    }
    pinAxis(card);

    drag(block(card, 'Lunch'), [100, Y(12, 30)], [25, Y(15, 30)]);
    await settle();
    expect(writes()).toEqual([
      expect.objectContaining({
        uid: 'uid-lunch',
        event: expect.objectContaining({
          dtstart: '2026-06-18T15:00:00Z',
          dtend: '2026-06-18T16:00:00Z',
        }),
      }),
    ]);
  });

  it('reads the day again where it is let go, after the days scrolled under it', async () => {
    const { card, writes } = await mount(DETAILS, [DENTIST, LUNCH]);
    const area = pinAxis(card);
    // Unscrolled: June 17 in view beside the axis, June 18 after it.
    const place = (offset: number) => {
      for (const [index, body] of bodies(card).entries()) {
        placeAt(body, { left: offset + index * 100, top: 80, width: 100, height: 900 });
      }
    };
    place(50);
    const lunch = block(card, 'Lunch');
    pointer(lunch, 'pointerdown', 200, Y(12, 30));
    pointer(lunch, 'pointermove', 200, Y(12, 50));
    pointer(lunch, 'pointermove', 100, Y(15, 30));
    expect(drawn(card)).toEqual([bodies(card)[0]]);
    // Scrolled while held: June 17 goes under the axis, June 18 under the pointer.
    area.scrollTo(100);
    place(-50);
    pointer(lunch, 'pointerup', 100, Y(15, 30));
    await settle();
    expect(writes()).toEqual([
      expect.objectContaining({
        uid: 'uid-lunch',
        event: expect.objectContaining({
          dtstart: '2026-06-18T15:00:00Z',
          dtend: '2026-06-18T16:00:00Z',
        }),
      }),
    ]);
  });

  it('writes nothing where the days moved before the release with nothing scrolled', async () => {
    const { card, writes } = await mount(DETAILS, [DENTIST, LUNCH]);
    pinAxis(card);
    const place = (offset: number) => {
      for (const [index, body] of bodies(card).entries()) {
        placeAt(body, { left: offset + index * 100, top: 80, width: 100, height: 900 });
      }
    };
    place(50);
    const lunch = block(card, 'Lunch');
    pointer(lunch, 'pointerdown', 200, Y(12, 30));
    pointer(lunch, 'pointermove', 200, Y(12, 50));
    pointer(lunch, 'pointermove', 100, Y(15, 30));
    // The days read differently at the release, the area unscrolled: they moved by themselves.
    place(-50);
    pointer(lunch, 'pointerup', 100, Y(15, 30));
    await settle();
    expect(writes()).toEqual([]);
  });

  it("refuses the browser's text selection and drag while a press may move an event", async () => {
    const { card } = await mount(DETAILS);
    const dentist = block(card, 'Dentist');
    const select = () => {
      const ev = new Event('selectstart', { bubbles: true, composed: true, cancelable: true });
      dentist.dispatchEvent(ev);
      return ev.defaultPrevented;
    };
    expect(select()).toBe(false);
    pointer(dentist, 'pointerdown', X(0), Y(14, 30));
    expect(select()).toBe(true);
    pointer(dentist, 'pointerup', X(0), Y(14, 30));
    expect(select()).toBe(false);
  });

  describe('by finger', () => {
    it('lifts on a hold, follows the finger, and refuses its scroll meanwhile', async () => {
      const { card, writes } = await mount(DETAILS);
      const dentist = block(card, 'Dentist');
      const scroll = () => {
        const ev = new Event('touchmove', { bubbles: true, composed: true, cancelable: true });
        dentist.dispatchEvent(ev);
        return ev.defaultPrevented;
      };

      pointer(dentist, 'pointerdown', X(0), Y(14, 30), 'touch');
      expect(scroll()).toBe(false);
      hold();
      expect(drawn(card)).toEqual([bodies(card)[0]]);
      expect(scroll()).toBe(true);

      pointer(dentist, 'pointermove', X(2), Y(9, 30), 'touch');
      pointer(dentist, 'pointerup', X(2), Y(9, 30), 'touch');
      await settle();
      expect(writes()).toEqual([dentistMovedTo('2026-06-19T09:00:00Z', '2026-06-19T10:00:00Z')]);
      expect(scroll()).toBe(false);
    });

    it('is a scroll, moving nothing, when the finger moves before the hold', async () => {
      const { card, writes } = await mount(DETAILS);
      const dentist = block(card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30), 'touch');
      pointer(dentist, 'pointermove', X(0), Y(16, 30), 'touch');
      hold();
      pointer(dentist, 'pointermove', X(1), Y(16, 30), 'touch');
      pointer(dentist, 'pointerup', X(1), Y(16, 30), 'touch');
      await settle();
      expect(drawn(card)).toEqual([]);
      expect(writes()).toEqual([]);
    });

    it('runs the hold as it always has, held and let go where it was', async () => {
      const { card, writes, dialogs } = await mount({ ...DETAILS, ...ON_HOLD });
      const dentist = block(card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30), 'touch');
      hold();
      pointer(dentist, 'pointermove', X(0), Y(14, 34), 'touch');
      pointer(dentist, 'pointerup', X(0), Y(14, 34), 'touch');
      await settle();
      expect(writes()).toEqual([]);
      expect(dialogs.map(({ dialogParams }) => dialogParams.mode)).toEqual(['event']);
      expect(drawn(card)).toEqual([]);
    });

    it('moves by hold where only the hold opens the popover', async () => {
      const { card, writes } = await mount({ ...ON_HOLD, event_tap_action: { action: 'none' } });
      drag(block(card, 'Dentist'), [X(0), Y(14, 30)], [X(0), Y(11, 30)], 'touch');
      await settle();
      expect(writes()).toEqual([dentistMovedTo('2026-06-17T11:00:00Z', '2026-06-17T12:00:00Z')]);
    });
  });

  describe('throwing a move away', () => {
    it.each([
      [
        'Escape',
        () =>
          window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true })),
      ],
      ['a second contact', () => pointer(window, 'pointerdown', X(2), Y(9), 'touch', 2)],
    ])('on %s, writing nothing', async (_name, cancel) => {
      const { card, writes, dialogs } = await mount(DETAILS);
      const dentist = block(card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30));
      pointer(dentist, 'pointermove', X(1), Y(16, 30));
      expect(drawn(card)).toHaveLength(1);

      cancel();
      expect(drawn(card)).toEqual([]);
      expect(origin(card, 'Dentist')).toBeNull();
      pointer(dentist, 'pointerup', X(1), Y(16, 30));
      // A browser may still aim the click it derives from the press at the event.
      dentist.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
      await settle();
      expect(writes()).toEqual([]);
      expect(dialogs).toEqual([]);
    });

    it('on a canceled pointer, writing nothing', async () => {
      const { card, writes } = await mount(DETAILS);
      const dentist = block(card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30));
      pointer(dentist, 'pointermove', X(1), Y(16, 30));
      pointer(dentist, 'pointercancel', X(1), Y(16, 30));
      await settle();
      expect(drawn(card)).toEqual([]);
      expect(writes()).toEqual([]);
    });
  });

  it('draws the move until a slow refresh commits', async () => {
    const { card, writes } = await mount(DETAILS);
    const answer = holdFetches(card, [DENTIST]);
    drag(block(card, 'Dentist'), [X(0), Y(14, 30)], [X(1), Y(16, 30)]);
    await settle();
    expect(writes()).toHaveLength(1);
    expect(drawn(card)).toEqual([bodies(card)[1]]);

    await vi.advanceTimersByTimeAsync(6_000);
    expect(drawn(card)).toEqual([bodies(card)[1]]);
    await answer();
    expect(drawn(card)).toEqual([]);
    expect(all(card, '[data-move-origin]')).toEqual([]);
  });

  it("puts it back, and shows Home Assistant's reason, when the write is refused", async () => {
    const { card, writes, notes } = await mount(DETAILS, [DENTIST], async () => {
      throw { code: 'invalid_format', message: 'Event overlaps a locked slot' };
    });
    drag(block(card, 'Dentist'), [X(0), Y(14, 30)], [X(1), Y(16, 30)]);
    await settle();
    expect(writes()).toHaveLength(1);
    expect(notes).toEqual(['Event overlaps a locked slot']);
    expect(drawn(card)).toEqual([]);
    expect(origin(card, 'Dentist')).toBeNull();
  });

  describe('moves of one event that overlap', () => {
    const GONE = 'This event was changed or deleted elsewhere. This change wasn’t saved.';
    const hours = (from: number, until = from + 1) => ({
      start: { dateTime: `2026-06-17T${String(from).padStart(2, '0')}:00:00Z` },
      end: { dateTime: `2026-06-17T${String(until).padStart(2, '0')}:00:00Z` },
    });
    type Row = Record<string, unknown>;

    /** Mounts the card on a calendar that keeps what is written; what it answers can be held. */
    async function kept() {
      let row: Row | undefined = { ...DENTIST };
      const held: Array<() => void> = [];
      const hold = { reads: false, loads: false, writes: false };
      onTestFinished(() => held.splice(0).forEach((release) => release()));
      const mounted = await mount(DETAILS, [DENTIST], async ({ type, event }) => {
        if (type !== 'calendar/event/update') return;
        if (hold.writes) await new Promise<void>((resolve) => held.push(resolve));
        const { dtstart, dtend, ...rest } = event as Row;
        row = { ...row, ...rest, start: { dateTime: dtstart }, end: { dateTime: dtend } };
      });
      const { card, toasts } = mounted;
      vi.mocked(card.hass.callApi).mockImplementation(async (_method, path) => {
        if (hold[readsOne(path) ? 'reads' : 'loads']) {
          await new Promise<void>((resolve) => held.push(resolve));
        }
        return row ? [row] : [];
      });
      const from = async (hour: number, to: number) => {
        await card.updateComplete;
        stubGeometry(card);
        drag(block(card, 'Dentist'), [X(0), Y(hour, 30)], [X(0), Y(to, 30)]);
        await settle();
      };
      return {
        ...mounted,
        hold,
        from,
        release: async (which = 0) => {
          held.splice(which, 1)[0]();
          await settle();
        },
        waiting: () => held.length,
        change: (patch: Row | undefined) => (row = patch && { ...row, ...patch }),
        undo: async (which: number) => {
          toasts[which].action!.action();
          await settle();
        },
        starts: () =>
          mounted.writes().map(({ event }) => (event as { dtstart: string }).dtstart.slice(11, 13)),
      };
    }

    it('lets a newer move win over an Undo still waiting for its answer', async () => {
      const { hold, from, undo, release, starts, notes } = await kept();
      await from(14, 11);
      hold.reads = true;
      await undo(0);
      hold.reads = false;
      await from(11, 9);
      await release();
      expect(starts()).toEqual(['11', '09']);
      expect(notes).toEqual(['Moved to 11:00', 'Moved to 9:00']);
    });

    it('lets a newer move win over an older one, whichever is answered first', async () => {
      const { card, hold, from, release, starts, notes } = await kept();
      hold.reads = true;
      await from(14, 11);
      // Taken away with another event's drag, say: it is drawn where it was again.
      (card as unknown as { _edits: { dropNew(): void } })._edits.dropNew();
      await from(14, 9);
      await release(1);
      await release(0);
      expect(starts()).toEqual(['09']);
      expect(notes).toEqual(['Moved to 9:00']);
    });

    it('waits for a write under way, however long, and says only what the newest came to', async () => {
      const { card, hold, from, release, starts, notes, toasts } = await kept();
      const reads = () =>
        vi.mocked(card.hass.callApi).mock.calls.filter(([, path]) => readsOne(path)).length;
      const back = () => (card as unknown as { _edits: { dropNew(): void } })._edits.dropNew();
      hold.writes = true;
      await from(14, 11);
      // Longer than a move is remembered.
      await vi.advanceTimersByTimeAsync(65_000);
      back();
      await from(14, 10);
      back();
      await from(14, 9);
      expect(starts()).toEqual(['11']);
      expect(reads()).toBe(1);
      hold.writes = false;
      hold.reads = true;
      await release();
      // The first one landed; the one waiting is still drawn where it was dropped, and nothing said.
      expect(notes).toEqual([]);
      expect(label(card)).toContain('9:00');
      expect(reads()).toBe(2);
      await release();
      expect(starts()).toEqual(['11', '09']);
      expect(notes).toEqual(['Moved to 9:00']);
      hold.reads = false;
      toasts[0].action!.action();
      await settle();
      expect(starts()).toEqual(['11', '09', '11']);
    });

    it('draws a waiting move once where a push has the older one’s write by then', async () => {
      const { card, hold, from, release, notes } = await kept();
      hold.writes = true;
      await from(14, 11);
      (card as unknown as { _edits: { dropNew(): void } })._edits.dropNew();
      await from(14, 9);
      await vi.advanceTimersByTimeAsync(5);
      hold.writes = false;
      hold.reads = true;
      await release();
      clearPageStore();
      await (card as unknown as { refreshEvents(): Promise<void> }).refreshEvents();
      await settle();
      await card.updateComplete;
      expect(label(card)).toContain('9:00');
      expect(origin(card, 'Dentist')).toBe('dropped');
      await release();
      expect(notes).toEqual(['Moved to 9:00']);
    });

    it('shows it where another card moved it back to, once its own late write is answered', async () => {
      const { card, hold, from, release, change, starts, notes } = await kept();
      const other = await mount(DETAILS, [DENTIST]);
      vi.mocked(other.card.hass.callApi).mockImplementation(card.hass.callApi);
      other.callWS.mockImplementation(card.hass.callWS as never);
      hold.writes = true;
      await from(14, 11);
      // Written, though not answered yet, and the other card is refreshed.
      change(hours(11));
      clearPageStore();
      await (other.card as unknown as { refreshEvents(): Promise<void> }).refreshEvents();
      await other.card.updateComplete;
      stubGeometry(other.card);
      drag(block(other.card, 'Dentist'), [X(0), Y(11, 30)], [X(0), Y(14, 30)]);
      await settle();
      hold.writes = false;
      await release();
      await settle();
      expect(starts()).toEqual(['11', '14']);
      expect([...notes, ...other.notes]).toEqual(['Moved to 14:00']);
      for (const each of [card, other.card]) {
        await each.updateComplete;
        expect(drawn(each)).toEqual([]);
        expect(origin(each, 'Dentist')).toBeNull();
      }
    });

    it('takes back only the last move, once', async () => {
      const { from, undo, starts, notes } = await kept();
      await from(14, 11);
      await from(11, 9);
      await undo(0);
      expect(starts()).toEqual(['11', '09']);
      await undo(1);
      await undo(1);
      expect(starts()).toEqual(['11', '09', '11']);
      expect(notes).toEqual(['Moved to 11:00', 'Moved to 9:00']);
    });

    it('takes back to where the event stood, not to where it was still drawn', async () => {
      const { card, hold, from, undo, starts, release, waiting } = await kept();
      hold.loads = true;
      await from(14, 11);
      (card as unknown as { _edits: { dropNew(): void } })._edits.dropNew();
      await from(14, 9);
      await undo(1);
      expect(starts()).toEqual(['11', '09', '11']);
      // Left waiting, the loads would be joined by the next test's card.
      hold.loads = false;
      while (waiting() > 0) await release();
    });

    it('trusts its own times no longer once the card has drawn others', async () => {
      const { from, change, starts, notes, card } = await kept();
      await from(14, 11);
      change(hours(16));
      await (card as unknown as { refreshEvents(): Promise<void> }).refreshEvents();
      await settle();
      const drawnAt16 = from(16, 9);
      change(hours(11));
      await drawnAt16;
      expect(starts()).toEqual(['11']);
      expect(notes).toEqual(['Moved to 11:00', GONE]);
    });

    it('still knows its own times where the refresh came while it was held', async () => {
      const { card, hold, from, starts, notes, release } = await kept();
      hold.loads = true;
      await from(14, 11);
      (card as unknown as { _edits: { dropNew(): void } })._edits.dropNew();
      const dentist = block(card, 'Dentist');
      pointer(dentist, 'pointerdown', X(0), Y(14, 30));
      pointer(dentist, 'pointermove', X(0), Y(10, 30));
      hold.loads = false;
      await vi.advanceTimersByTimeAsync(5);
      await release();
      await card.updateComplete;
      pointer(card.shadowRoot!.querySelector('ha-card')!, 'pointermove', X(0), Y(9, 30));
      pointer(card.shadowRoot!.querySelector('ha-card')!, 'pointerup', X(0), Y(9, 30));
      await settle();
      expect(starts()).toEqual(['11', '09']);
      expect(notes).toEqual(['Moved to 11:00', 'Moved to 9:00']);
    });

    it('writes nothing, and offers no Undo, where it stands there already', async () => {
      const { card, from, change, starts, notes } = await kept();
      change({ ...hours(11), summary: 'Dentist, moved' });
      await from(14, 11);
      expect(starts()).toEqual([]);
      expect(notes).toEqual([]);
      await card.updateComplete;
      expect(drawn(card)).toEqual([]);
      expect(block(card, 'Dentist, moved')).toBeDefined();
    });

    it('knows the times it sent again, without their fractions of a second', async () => {
      const { change, from, undo, starts, notes, card } = await kept();
      change({
        start: { dateTime: '2026-06-17T14:00:00.123Z' },
        end: { dateTime: '2026-06-17T15:00:00.123Z' },
      });
      await (card as unknown as { refreshEvents(): Promise<void> }).refreshEvents();
      await settle();
      await from(14, 11);
      await undo(0);
      expect(starts()).toEqual(['11', '14']);
      expect(notes).toEqual(['Moved to 11:00']);
    });

    it('draws it once while it waits, where a refresh has it by then', async () => {
      const { card, hold, from, change, release, notes } = await kept();
      hold.reads = true;
      await from(14, 11);
      expect(drawn(card)).toHaveLength(1);
      change(hours(16));
      await (card as unknown as { refreshEvents(): Promise<void> }).refreshEvents();
      await settle();
      await card.updateComplete;
      expect(drawn(card)).toEqual([]);
      expect(origin(card, 'Dentist')).toBeNull();
      await release();
      expect(notes).toEqual([GONE]);
    });
  });

  describe('an event changed elsewhere meanwhile', () => {
    const GONE = 'This event was changed or deleted elsewhere. This change wasn’t saved.';
    const UNCHECKED = 'This event couldn’t be checked. This change wasn’t saved. Please try again.';
    const at = (day: number, hour: number) => ({
      start: { dateTime: `2026-06-${day}T${hour}:00:00Z` },
      end: { dateTime: `2026-06-${day}T${hour + 1}:00:00Z` },
    });
    /** Mounts the card, answering a search for one event with `there`, once it is given. */
    async function changed() {
      const held = { there: undefined as undefined | (() => unknown) };
      const mounted = await mount(DETAILS);
      const { card } = mounted;
      vi.mocked(card.hass.callApi).mockImplementation(async (_method, path) =>
        held.there && readsOne(path) ? held.there() : [DENTIST],
      );
      const dropAt = async (hour: number) => {
        drag(block(card, 'Dentist'), [X(0), Y(14, 30)], [X(0), Y(hour, 30)]);
        await settle();
      };
      return { ...mounted, held, dropAt };
    }
    const wrote = (dtstart: string, dtend: string, event: object) => ({
      type: 'calendar/event/update',
      entity_id: ANNA,
      uid: 'uid-dentist',
      event: { dtstart, dtend, ...event },
    });

    it('moves its times alone, and Undo gives back those alone', async () => {
      const { held, dropAt, writes, toasts } = await changed();
      const ORTHO = { ...DENTIST, summary: ' Orthodontist', description: 'Card', location: null };
      held.there = () => [ORTHO, LUNCH];
      await dropAt(11);
      const moved = wrote('2026-06-17T11:00:00Z', '2026-06-17T12:00:00Z', {
        summary: ' Orthodontist',
        description: 'Card',
      });
      expect(writes()).toEqual([moved]);
      held.there = () => [{ ...ORTHO, ...at(17, 11), description: 'Card, X-ray' }];
      toasts[0].action!.action();
      await settle();
      expect(writes()).toEqual([
        moved,
        wrote('2026-06-17T14:00:00Z', '2026-06-17T15:00:00Z', {
          summary: ' Orthodontist',
          description: 'Card, X-ray',
        }),
      ]);
    });

    it.each<[string, unknown[]]>([
      ['is gone', [LUNCH]],
      ['was moved', [{ ...DENTIST, ...at(18, 9) }]],
      ['takes longer', [{ ...DENTIST, end: at(17, 15).end }]],
      ['is all day', [{ ...DENTIST, start: { date: '2026-06-17' }, end: { date: '2026-06-18' } }]],
      ['repeats', [{ ...DENTIST, rrule: 'FREQ=DAILY' }]],
      ['has occurrences', [{ ...DENTIST, rrule: 'FREQ=DAILY', recurrence_id: '20260617T140000' }]],
    ])('goes back, writing nothing, where it %s now, and says so', async (_what, there) => {
      const { card, held, dropAt, writes, notes } = await changed();
      held.there = () => there;
      const loads = () =>
        vi.mocked(card.hass.callApi).mock.calls.filter(([, path]) => !readsOne(path)).length;
      const before = loads();
      await dropAt(11);
      expect(writes()).toEqual([]);
      expect(notes).toEqual([GONE]);
      expect(drawn(card)).toEqual([]);
      expect(origin(card, 'Dentist')).toBeNull();
      expect(loads()).toBeGreaterThan(before);
      held.there = () => [DENTIST];
      await dropAt(11);
      expect(writes()).toHaveLength(1);
    });

    it.each([
      ['its new title', { summary: 'Hygienist' }, ['Hygienist'], ['Moved to 11:00']],
      ['its new time', at(17, 13), [], [GONE]],
      ['that it repeats', { rrule: 'FREQ=DAILY' }, [], [GONE]],
    ])('minds %s, drawn while an older answer is on its way', async (_what, patch, wrote, said) => {
      const { card, dropAt, writes, notes } = await changed();
      const newer = [{ ...DENTIST, ...patch }];
      let reads = 0;
      vi.mocked(card.hass.callApi).mockImplementation(async (_method, path) => {
        if (!readsOne(path) || ++reads > 1) return newer;
        clearPageStore();
        await (card as unknown as { refreshEvents(): Promise<void> }).refreshEvents();
        return [DENTIST];
      });
      await dropAt(11);
      expect(reads).toBe(2);
      expect(writes().map(({ event }) => (event as { summary: string }).summary)).toEqual(wrote);
      expect(notes).toEqual(said);
    });

    it('minds what another event of the same hours, moved at once, is answered', async () => {
      const newer = { ...DENTIST, summary: 'Hygienist' };
      const other = { ...DENTIST, uid: 'uid-other', summary: 'Other' };
      const { card, writes, callWS } = await mount(DETAILS, [DENTIST]);
      const span = Times.timesFromEntry(DENTIST.start.dateTime, DENTIST.end.dateTime)!;
      const answers: Array<(rows: unknown[]) => void> = [];
      vi.mocked(card.hass.callApi).mockImplementation(
        () => new Promise((resolve) => answers.push(resolve)),
      );
      const move = (uid: string) =>
        moveEvent({ ...card.hass, callWS } as never, {
          entityId: ANNA,
          uid,
          from: span,
          to: { ...span, end: new Date(span.end.getTime() + 60_000) },
          began: Date.now(),
        });
      const first = move(DENTIST.uid);
      const second = move(other.uid);
      answers[1]([newer, other]);
      await second;
      answers[0]([DENTIST, other]);
      await settle();
      answers[2]([newer, other]);
      await first;
      expect(writes().map(({ event }) => (event as { summary: string }).summary)).toEqual([
        'Other',
        'Hygienist',
      ]);
    });

    it('writes nothing where the second read fails', async () => {
      const { card, dropAt, writes, notes } = await changed();
      let reads = 0;
      vi.mocked(card.hass.callApi).mockImplementation(async (_method, path) => {
        if (!readsOne(path)) return [{ ...DENTIST, summary: 'Hygienist' }];
        if (++reads > 1) throw new Error('offline');
        clearPageStore();
        await (card as unknown as { refreshEvents(): Promise<void> }).refreshEvents();
        return [DENTIST];
      });
      await dropAt(11);
      expect(reads).toBe(2);
      expect(writes()).toEqual([]);
      expect(notes).toEqual([UNCHECKED]);
    });

    it('refuses an Undo once it was moved on from where it was dropped', async () => {
      const { held, dropAt, writes, notes, toasts } = await changed();
      await dropAt(11);
      held.there = () => [{ ...DENTIST, ...at(19, 9) }];
      toasts[0].action!.action();
      await settle();
      expect(writes()).toHaveLength(1);
      expect(notes).toEqual(['Moved to 11:00', GONE]);
    });

    it('is dragged again from where it was before the refresh drew the first move', async () => {
      const { held, dropAt, writes, notes } = await changed();
      await dropAt(11);
      held.there = () => [{ ...DENTIST, ...at(17, 11) }];
      await dropAt(9);
      expect(writes().map(({ event }) => (event as { dtstart: string }).dtstart)).toEqual([
        '2026-06-17T11:00:00Z',
        '2026-06-17T09:00:00Z',
      ]);
      expect(notes).toEqual(['Moved to 11:00', 'Moved to 9:00']);
    });

    it('stays where it was dropped while its calendar is silent, and then goes back unwritten', async () => {
      const { card, held, dropAt, writes, notes } = await changed();
      held.there = () => new Promise(() => undefined);
      await dropAt(11);
      expect(drawn(card)).toEqual([bodies(card)[0]]);
      expect(label(card)).toContain('11:00');
      await vi.advanceTimersByTimeAsync(4900);
      expect(drawn(card)).toEqual([bodies(card)[0]]);
      expect(notes).toEqual([]);
      await vi.advanceTimersByTimeAsync(200);
      expect(drawn(card)).toEqual([]);
      expect(origin(card, 'Dentist')).toBeNull();
      expect(notes).toEqual([UNCHECKED]);
      expect(writes()).toEqual([]);
    });

    it('offers an Undo again that got no answer, which then works once', async () => {
      const { held, dropAt, writes, notes, toasts } = await changed();
      await dropAt(11);
      held.there = () => {
        throw new Error('offline');
      };
      toasts[0].action!.action();
      await settle();
      expect(writes()).toHaveLength(1);
      expect(notes).toEqual(['Moved to 11:00', UNCHECKED]);
      held.there = () => [{ ...DENTIST, ...at(17, 11) }];
      expect(toasts[1].action?.text).toBe('Retry');
      toasts[1].action!.action();
      await settle();
      toasts[1].action!.action();
      await settle();
      expect(writes().map(({ event }) => (event as { dtstart: string }).dtstart)).toEqual([
        '2026-06-17T11:00:00Z',
        '2026-06-17T14:00:00Z',
      ]);
      expect(notes).toHaveLength(2);
    });

    it.each([
      ['its end is on another day', { end: at(18, 14).end }],
      ['it is all day', { start: { date: '2026-06-17' }, end: { date: '2026-06-18' } }],
    ])('draws it once where %s by the time it is answered', async (_what, patch) => {
      const { card, held, dropAt } = await changed();
      held.there = () => new Promise(() => undefined);
      await dropAt(11);
      vi.mocked(card.hass.callApi).mockResolvedValue([{ ...DENTIST, ...patch }]);
      clearPageStore();
      await (card as unknown as { refreshEvents(): Promise<void> }).refreshEvents();
      await settle();
      await card.updateComplete;
      expect(drawn(card)).toEqual([]);
    });
  });

  describe('a repeating event', () => {
    it('opens its popover at the new times on release, and writes nothing itself', async () => {
      const { card, writes, dialogs, notes } = await mount(DETAILS, [SWIM]);
      drag(block(card, 'Swim'), [X(1), Y(9, 30)], [X(2), Y(10, 30)]);
      await settle();

      expect(writes()).toEqual([]);
      // Nothing was moved yet, so nothing to undo: the popover asks first.
      expect(notes).toEqual([]);
      expect(dialogs).toHaveLength(1);
      const params = dialogs[0].dialogParams;
      expect(params.mode).toBe('event');
      expect(params.entry?.recurrence_id).toBe('20260618T090000Z');
      expect(params.moved).toEqual({
        allDay: false,
        start: new Date('2026-06-19T10:00:00Z'),
        end: new Date('2026-06-19T11:00:00Z'),
      });
      // Beside where it was dropped, which it stays drawn at while the popover asks.
      expect(params.anchor?.rect).toEqual({ left: 250, right: 350, top: Y(10), bottom: Y(11) });
      expect(drawn(card)).toEqual([bodies(card)[2]]);
      expect(origin(card, 'Swim')).toBe('lifted');

      // Thrown away in the popover: back where it was.
      params.closed?.();
      expect(drawn(card)).toEqual([]);
      expect(origin(card, 'Swim')).toBeNull();
    });

    it('opens the popover for a series stored with its rule, never writing it without the rule', async () => {
      const series = {
        summary: 'Book club',
        start: { dateTime: '2026-06-18T18:00:00Z' },
        end: { dateTime: '2026-06-18T19:00:00Z' },
        uid: 'uid-book-club',
        rrule: 'FREQ=MONTHLY',
      };
      const { card, writes, dialogs } = await mount(DETAILS, [series]);
      drag(block(card, 'Book club'), [X(1), Y(18, 30)], [X(1), Y(20, 30)]);
      await settle();

      expect(writes()).toEqual([]);
      expect(dialogs).toHaveLength(1);
      expect(dialogs[0].dialogParams.entry?.rrule).toBe('FREQ=MONTHLY');
      expect(dialogs[0].dialogParams.moved?.start).toEqual(new Date('2026-06-18T20:00:00Z'));
    });

    it('stays where it was dropped once the popover saves it, until the refresh brings it', async () => {
      const { card, dialogs } = await mount(DETAILS, [SWIM]);
      drag(block(card, 'Swim'), [X(1), Y(9, 30)], [X(2), Y(10, 30)]);
      await settle();
      const params = dialogs[0].dialogParams;

      const refresh = holdFetches(card, [SWIM]);
      params.updated(ANNA);
      params.closed?.();
      expect(drawn(card)).toEqual([bodies(card)[2]]);
      expect(origin(card, 'Swim')).toBe('dropped');
      await refresh();
      expect(drawn(card)).toEqual([]);
      expect(all(card, '[data-move-origin]')).toEqual([]);
    });
  });

  describe('what a drag never moves', () => {
    it.each([
      ['events that open nothing', { event_tap_action: { action: 'none' } }, [DENTIST], 'Dentist'],
      [
        'events opened by a Home Assistant action',
        { event_tap_action: { action: 'more-info' } },
        [DENTIST],
        'Dentist',
      ],
      [
        'events the card may not change',
        { ...DETAILS, allow_event_edit: false },
        [DENTIST],
        'Dentist',
      ],
      [
        'a calendar that cannot update events',
        { ...DETAILS, entities: [READ_ONLY] },
        [DENTIST],
        'Dentist',
      ],
      ['an event without a uid', DETAILS, [{ ...DENTIST, uid: undefined }], 'Dentist'],
      ['an event running over two days', DETAILS, [TRIP], 'Night train'],
    ])('%s', async (_name, config, events, title) => {
      const { card, writes, dialogs } = await mount(config, events);
      const target = block(card, title);
      pointer(target, 'pointerdown', X(0), Y(20, 30));
      pointer(target, 'pointermove', X(1), Y(18, 30));
      expect(drawn(card)).toEqual([]);
      pointer(target, 'pointerup', X(1), Y(18, 30));
      await settle();
      expect(writes()).toEqual([]);
      expect(dialogs).toEqual([]);
    });

    it('in list view, where events have no hours to move along', async () => {
      const { card, writes } = await mount({ ...DETAILS, view: 'list' });
      const row = all(card, '.event-interactive')[0];
      pointer(row, 'pointerdown', 100, 100);
      pointer(row, 'pointermove', 100, 200);
      pointer(row, 'pointerup', 100, 200);
      await settle();
      expect(card.shadowRoot!.querySelector('.grid-new-event')).toBeNull();
      expect(writes()).toEqual([]);
    });
  });
});
