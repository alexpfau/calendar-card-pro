import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW } from './fixtures';
import type { PopoverRequest } from './popover-spy';
import { expectTapControl } from './tap-control';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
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
 * Adding an event where a press lands: `day_tap_action: add-event` (a tap on a day where it
 * shows no event), the card's own `add-event` action in `tap_action` and `hold_action`, and
 * `event_hold_action: details` beside them, under the gesture model in docs/architecture.md.
 *
 * Every option here defaults off, so a suite built from default config sees none of it; each
 * case turns its option on, and the off-states that must add nothing are cases of their own.
 * A press opens the card's event popover at once, through Home Assistant's `show-dialog`, which
 * nothing answers here, so each request is read off that event.
 *
 * happy-dom computes no layout, so where a day is found from the pointer's position rather
 * than from the element under it (a grid's time area, its all-day band, the space under a
 * short column) the elements' client rects are stubbed to a known geometry.
 */

interface Card extends HTMLElement {
  setConfig(config: Record<string, unknown>): void;
  hass: Types.Hass;
  preview: boolean;
  editMode: boolean;
  requestUpdate(): void;
  readonly updateComplete: Promise<boolean>;
  _day: { readonly dayAsked: Date | null; readonly dayIsOpen: boolean; leaveDay(): void };
  _calendarFilter: { hiddenCalendars: ReadonlySet<string> };
  _holdIndicator: HTMLElement | null;
}

interface HassActionDetail {
  action: string;
  config: { tap_action?: { action: string }; hold_action?: { action: string } };
}

const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
const HOLIDAYS = 'calendar.holidays';

const STATES = {
  [ANNA]: { entity_id: ANNA, state: 'off', attributes: { supported_features: 7 } },
  [BEN]: { entity_id: BEN, state: 'off', attributes: { supported_features: 1 } },
  [HOLIDAYS]: { entity_id: HOLIDAYS, state: 'off', attributes: { supported_features: 0 } },
};

/** June 17 to 19: an event on the 17th, an all-day one on the 18th, nothing on the 19th. */
const EVENTS = [
  {
    summary: 'Dentist',
    start: { dateTime: '2026-06-17T14:00:00Z' },
    end: { dateTime: '2026-06-17T15:00:00Z' },
    uid: 'uid-dentist',
  },
  { summary: 'Sports day', start: { date: '2026-06-18' }, end: { date: '2026-06-19' } },
];

/** The days the card covers, at local midnight. The unit project runs in UTC. */
const JUNE = (day: number, hour = 0) => new Date(2026, 5, day, hour);

/** The span a new event opens with on a day, as `[start, end]`: from the hour, for an hour. */
const SPAN = (day: number, hour: number, minute = 0) =>
  [new Date(2026, 5, day, hour, minute), new Date(2026, 5, day, hour + 1, minute)] as const;

const ADD = { day_tap_action: { action: 'add-event' } } as const;

async function mount(
  config: Record<string, unknown>,
  { states = STATES, ready = 'Dentist' }: { states?: object; ready?: string } = {},
) {
  const card = document.createElement('calendar-card-pro-dev') as unknown as Card;
  card.setConfig({
    entities: [HOLIDAYS, ANNA, BEN],
    days_to_show: 3,
    show_empty_days: true,
    ...config,
  });
  card.hass = {
    states: states as unknown as Types.Hass['states'],
    locale: { language: 'en', time_format: '24' },
    callApi: vi.fn(async (_method: string, path: string) =>
      path.startsWith(`calendars/${ANNA}?`) ? EVENTS : [],
    ),
    callService: vi.fn(),
    localize: (key: string) => (key === 'ui.components.calendar.event.add' ? 'Add event' : key),
  } as unknown as Types.Hass;

  const dialogs: PopoverRequest[] = [];
  const hassActions: HassActionDetail[] = [];
  card.addEventListener('show-dialog', (ev) =>
    dialogs.push((ev as Event & { detail: PopoverRequest }).detail),
  );
  card.addEventListener('hass-action', (ev) =>
    hassActions.push((ev as Event & { detail: HassActionDetail }).detail),
  );

  document.body.appendChild(card);
  await vi.waitFor(() => expect(textOf(card)).toContain(ready));
  return { card, dialogs, hassActions };
}

const root = (card: Card): ShadowRoot => card.shadowRoot!;
const textOf = (card: Card): string => root(card).textContent ?? '';
const all = <T extends Element = HTMLElement>(card: Card, selector: string): T[] =>
  Array.from(root(card).querySelectorAll<T>(selector));

/** Each day's button: the list's date, or the column and grid header's. */
const dayButtons = (card: Card) => all(card, '.day-add-button, .day-opens-apart');

/** What holds each day's date, whose space around it is the day's. */
const daySpace = (card: Card) => all(card, '.date-column, .column-day-header');

/** The innermost element showing `text`, where a real pointer lands. */
function leafShowing(card: Card, text: string): Element {
  const leaves = all(card, '*').filter(
    (el) => el.children.length === 0 && el.textContent?.includes(text),
  );
  expect(leaves.length, `something shows ${text}`).toBeGreaterThan(0);
  return leaves[0];
}

function pointer(target: Element, type: string, x = 0, y = 0): void {
  const ev = new Event(type, { bubbles: true, composed: true });
  target.dispatchEvent(
    Object.assign(ev, {
      pointerId: 1,
      button: 0,
      isPrimary: true,
      pointerType: 'mouse',
      clientX: x,
      clientY: y,
    }),
  );
}

const click = (target: Element, detail = 0) =>
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail }));

/** A press and release where it started, then the click a browser derives from them. */
function tap(target: Element, x = 0, y = 0): void {
  pointer(target, 'pointerdown', x, y);
  pointer(target, 'pointerup', x, y);
  click(target, 1);
}

/** A press held past the hold threshold, then released. */
function hold(target: Element, x = 0, y = 0): void {
  pointer(target, 'pointerdown', x, y);
  vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 1);
  pointer(target, 'pointerup', x, y);
  click(target);
}

function key(target: Element, type: 'keydown' | 'keyup', name: string, repeat = false) {
  target.dispatchEvent(
    new KeyboardEvent(type, { key: name, repeat, bubbles: true, composed: true, cancelable: true }),
  );
}

/** Stub an element's client rect. */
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

/**
 * Let anything a press deferred run. The popover opens synchronously, so this only matters to a
 * count that must stay where it is: it gives a late or second open the chance to show up.
 */
const settle = () => vi.advanceTimersByTimeAsync(0);

/** What the popovers opened on a new event asked for, as `[calendar, start, end]`. */
const adds = (dialogs: PopoverRequest[]) =>
  dialogs
    .filter(
      ({ dialogTag, dialogParams }) =>
        dialogTag === EVENT_POPOVER_TAG && dialogParams.mode === 'new',
    )
    .map(({ dialogParams }) => [
      dialogParams.calendarId,
      dialogParams.times?.start,
      dialogParams.times?.end,
    ]);

/** Each popover opened, as `[tag, mode, title]`: the title is the event's, for one on an event. */
const opened = (dialogs: PopoverRequest[]) =>
  dialogs.map(({ dialogTag, dialogParams }) => [
    dialogTag,
    dialogParams.mode,
    dialogParams.entry?.summary,
  ]);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_NOW);
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('day_tap_action: add-event', () => {
  it.each(['list', 'column', 'grid'])(
    'adds on the day tapped in %s view, at 9:00, in the first writable calendar',
    async (view) => {
      const { card, dialogs } = await mount({ view, ...ADD });

      expect(dayButtons(card)).toHaveLength(3);
      tap(daySpace(card)[1]);
      await settle();

      // FROZEN_NOW is 10:00 the day before. The read-only calendar listed first is passed over, and the
      // derived click that follows the tap is not a second add.
      expect(adds(dialogs)).toEqual([[ANNA, ...SPAN(18, 9)]]);
    },
  );

  it('opens the new event at the point a day was tapped, with no box', async () => {
    const { card, dialogs } = await mount({ view: 'grid', scroll: 'off', ...ADD });
    tap(daySpace(card)[1], 120, 80);
    await settle();
    const anchor = dialogs[dialogs.length - 1].dialogParams.anchor;
    expect(anchor).toMatchObject({ x: 120, y: 80 });
    expect(anchor?.rect).toBeUndefined();
  });

  it("adds on an empty day from its 'No events' line in list view", async () => {
    const { card, dialogs } = await mount(ADD);

    const empty = all(card, 'table.day-table')[2];
    tap(empty.querySelector('td.event')!.firstElementChild ?? empty);
    await settle();

    expect(adds(dialogs)).toEqual([[ANNA, ...SPAN(19, 9)]]);
  });

  it("never adds from a press on an event: with no tap of its own it is the card's", async () => {
    const { card, dialogs, hassActions } = await mount({
      ...ADD,
      event_tap_action: { action: 'none' },
      tap_action: { action: 'more-info' },
    });

    tap(leafShowing(card, 'Dentist'));
    await settle();

    expect(adds(dialogs)).toEqual([]);
    expect(hassActions.map(({ action }) => action)).toEqual(['tap']);
  });

  it('opens an event, not a new one, where the event has a tap of its own', async () => {
    const { card, dialogs } = await mount({ ...ADD, event_tap_action: { action: 'details' } });

    tap(leafShowing(card, 'Dentist'));
    await settle();

    expect(opened(dialogs)).toEqual([[EVENT_POPOVER_TAG, 'event', 'Dentist']]);
  });

  it("leaves the title to the card's tap action", async () => {
    const { card, dialogs, hassActions } = await mount({
      ...ADD,
      title: 'Family',
      tap_action: { action: 'more-info' },
    });

    tap(root(card).querySelector('.card-header')!);
    await settle();

    expect(adds(dialogs)).toEqual([]);
    expect(hassActions.map(({ action }) => action)).toEqual(['tap']);
  });

  it('adds at the quarter hour under the pointer in a grid, rounded down, for an hour', async () => {
    const { card, dialogs } = await mount({ view: 'grid', scroll: 'off', ...ADD });

    // The default band runs 07:00 to 22:00: 900 minutes over 1500 px.
    const body = all(card, '.grid-day-body')[2];
    placeAt(body, { left: 200, top: 0, width: 100, height: 1500 });
    const plane = body.querySelector('.grid-day-plane')!;
    tap(plane, 250, ((13 * 60 + 52 - 7 * 60) / 900) * 1500);
    await settle();
    tap(plane, 250, ((9 * 60 + 15 - 7 * 60) / 900) * 1500);
    await settle();

    expect(adds(dialogs)).toEqual([
      [ANNA, ...SPAN(19, 13, 45)],
      [ANNA, ...SPAN(19, 9, 15)],
    ]);
  });

  it('washes the hour pressed in a grid, and only while it is pressed', async () => {
    const { card } = await mount({ view: 'grid', scroll: 'off', ...ADD });

    const body = all(card, '.grid-day-body')[2];
    placeAt(body, { left: 200, top: 0, width: 100, height: 1500 });
    pointer(body.querySelector('.grid-day-plane')!, 'pointerdown', 250, 450);

    expect(body.hasAttribute('data-add-pressed')).toBe(true);
    // 450 px is 11:30, the start of the hour a tap adds: 270 to 330 minutes into the band.
    expect(body.style.getPropertyValue('--calendar-card-add-hour-top')).toBe(
      `${(270 / 900) * 100}%`,
    );
    expect(body.style.getPropertyValue('--calendar-card-add-hour-height')).toBe(
      `${(60 / 900) * 100}%`,
    );

    pointer(body, 'pointerup', 250, 450);
    expect(body.hasAttribute('data-add-pressed')).toBe(false);
    expect(body.style.getPropertyValue('--calendar-card-add-hour-top')).toBe('');
  });

  it("adds from a grid's all-day band on the day whose column holds the pointer", async () => {
    const { card, dialogs } = await mount({ view: 'grid', scroll: 'off', ...ADD });

    // Each day's header and time area share a column, as they do on screen.
    all(card, '.grid-day-header').forEach((header, index) =>
      placeAt(header, { left: 50 + index * 100, top: 0, width: 100, height: 40 }),
    );
    all(card, '.grid-day-body').forEach((body, index) =>
      placeAt(body, { left: 50 + index * 100, top: 80, width: 100, height: 900 }),
    );
    const band = root(card).querySelector('.grid-allday-band')!;
    pointer(band, 'pointerdown', 260, 50);
    // The day's header is washed, the day the event would go on.
    expect(all(card, '[data-add-pressed]')).toEqual([all(card, '.grid-day-header')[2]]);
    expect(all(card, '[data-add-pressed]')[0]).toBe(all(card, '.grid-day-header')[2]);
    pointer(band, 'pointerup', 260, 50);
    click(band);
    await settle();

    // An all-day event on that day, which `EventTimes` ends on its last day.
    expect(adds(dialogs)).toEqual([[ANNA, JUNE(19), JUNE(19)]]);
    expect(dialogs[dialogs.length - 1].dialogParams.times?.allDay).toBe(true);
  });

  it('never adds from a banner in the all-day band', async () => {
    const { card, dialogs } = await mount({ view: 'grid', scroll: 'off', ...ADD });

    tap(leafShowing(card, 'Sports day'));
    await settle();

    expect(adds(dialogs)).toEqual([]);
  });

  it('adds from the space under a short column on that column, and not from a gutter', async () => {
    const { card, dialogs } = await mount({ view: 'column', ...ADD });

    all(card, '.day-column').forEach((column, index) =>
      placeAt(column, { left: index * 110, top: 40, width: 100, height: 60 + index * 10 }),
    );
    const grid = root(card).querySelector('.column-grid')!;

    tap(grid, 105, 300); // the gutter between the first and second column
    tap(grid, 150, 20); // above the columns, where the week numbers go
    await settle();
    expect(adds(dialogs)).toEqual([]);

    tap(grid, 150, 300);
    await settle();
    expect(adds(dialogs)).toEqual([[ANNA, ...SPAN(18, 9)]]);
  });

  it('adds nothing from a press that moved', async () => {
    const { card, dialogs } = await mount(ADD);

    const date = dayButtons(card)[1];
    pointer(date, 'pointerdown', 10, 10);
    pointer(date, 'pointermove', 10, 10 + Constants.UI.POINTER_MOVE_TOLERANCE + 1);
    expect(date.closest('table')!.hasAttribute('data-add-pressed')).toBe(false);
    pointer(date, 'pointerup', 10, 40);
    click(date);
    await settle();

    expect(adds(dialogs)).toEqual([]);
  });

  it("keeps the card's ripple still for a press on a day, beyond the press itself", async () => {
    const { card } = await mount({ ...ADD, hold_action: { action: 'more-info' } });
    const haCard = card.shadowRoot!.querySelector('ha-card')!;
    expect(haCard.querySelector('ha-ripple')).not.toBeNull();
    tap(dayButtons(card)[1]);
    await settle();
    expect(haCard.hasAttribute('data-own-press')).toBe(true);
  });

  it("leaves a hold on a day to the card's hold action", async () => {
    const { card, dialogs, hassActions } = await mount({
      ...ADD,
      hold_action: { action: 'more-info' },
    });

    hold(dayButtons(card)[1]);
    await settle();

    expect(adds(dialogs)).toEqual([]);
    expect(hassActions.map(({ action }) => action)).toEqual(['hold']);
  });

  it.each(['list', 'column', 'grid'])(
    'opens the day by its date in %s view, pointed at, keyed or clicked by assistive technology',
    async (view) => {
      const { card, dialogs } = await mount({ view, ...ADD });
      for (const press of [
        (button: HTMLElement) => tap(button),
        (button: HTMLElement) => key(button, 'keydown', 'Enter'),
        (button: HTMLElement) => click(button),
      ]) {
        press(dayButtons(card)[1]);
        await settle();
        expect(card._day.dayAsked?.getTime()).toBe(JUNE(18).getTime());
        card._day.leaveDay();
        await settle();
      }
      expect(adds(dialogs)).toEqual([]);
    },
  );

  it.each(['list', 'column', 'grid'])(
    "names each day's button by what it opens, and describes its events by the date in %s view",
    async (view) => {
      const { card } = await mount({
        view,
        ...ADD,
        event_tap_action: { action: 'details' },
        tap_action: { action: 'more-info' },
      });

      const button = dayButtons(card)[0];
      expect(button.getAttribute('role')).toBe('button');
      expect(button.getAttribute('tabindex')).toBe('0');
      expect(button.getAttribute('aria-label')).toBe('Open Day, Wednesday, June 17, 2026');
      expect(button.hasAttribute('aria-describedby')).toBe(false);
      const id = 'calendar-card-day-2026-06-17';
      const date = root(card).querySelector(`[id="${id}"]`)!;
      expect(date.textContent).toMatch(/\b17\b/);
      // The date sits inside the button and has no name of its own, so it describes the day's
      // events by the date, never by the button's "Open Day".
      expect(button.contains(date)).toBe(true);
      expect(date.hasAttribute('aria-label')).toBe(false);
      const dentist = all(card, '[role="button"]').find((el) =>
        el.textContent?.includes('Dentist'),
      )!;
      expect(dentist.getAttribute('aria-describedby')).toBe(id);

      const ids = all(card, '[id]').map((el) => el.id);
      expect(new Set(ids).size).toBe(ids.length);
      // A button cannot hold buttons, so the card stops being one; its tap gets a control.
      const haCard = root(card).querySelector('ha-card')!;
      expect(haCard.getAttribute('role')).toBeNull();
      expectTapControl(haCard);
    },
  );

  it.each(['list', 'column', 'grid'])(
    'draws no day button where a day’s tap is nothing in %s view',
    async (view) => {
      const { card, dialogs } = await mount({ view, day_tap_action: { action: 'none' } });

      expect(dayButtons(card)).toEqual([]);
      tap(all(card, '.date-column, .column-day-header')[1]);
      await settle();
      expect(adds(dialogs)).toEqual([]);
    },
  );

  it.each(['list', 'column', 'grid'])('opens a day by default in %s view', async (view) => {
    const { card, dialogs } = await mount({ view });

    tap(dayButtons(card)[1]);
    await settle();
    expect(card._day.dayIsOpen).toBe(true);
    expect(adds(dialogs)).toEqual([]);
  });

  it("opens in the press's own task, leaving no moment to be edited or removed in first", async () => {
    // The popover is defined with the card, so nothing loads between a press and the popover
    // opening: there is no request left waiting for editing to begin or the card to leave the
    // page under, and so none to refuse once it has.
    const { card, dialogs } = await mount(ADD);

    tap(daySpace(card)[1]);

    expect(adds(dialogs)).toEqual([[ANNA, ...SPAN(18, 9)]]);
  });

  it.each(['preview', 'editMode'] as const)(
    'draws no day button and adds nothing in %s',
    async (flag) => {
      const { card, dialogs } = await mount(ADD);
      card[flag] = true;
      await card.updateComplete;

      expect(dayButtons(card)).toEqual([]);
      tap(all(card, '.date-column')[1]);
      await settle();
      expect(adds(dialogs)).toEqual([]);
    },
  );

  it('adds nothing where no calendar accepts new events, and still opens the day', async () => {
    const { card, dialogs } = await mount(ADD, {
      states: {
        ...STATES,
        [ANNA]: { ...STATES[ANNA], attributes: { supported_features: 0 } },
        [BEN]: { ...STATES[BEN], attributes: { supported_features: 0 } },
      },
    });

    // With nothing to add, the whole of the date is what opens the day.
    tap(all(card, '.date-column')[1]);
    await settle();
    expect(adds(dialogs)).toEqual([]);
    expect(card._day.dayIsOpen).toBe(true);
  });

  it.each(['details', 'expand', 'refresh', 'reset', 'back'])('reads %s as none', async (action) => {
    const { card } = await mount({ day_tap_action: { action } });
    expect(dayButtons(card)).toEqual([]);
  });

  it('reads overlay, which the card drops, as no line at all', async () => {
    const { card } = await mount({ day_tap_action: { action: 'overlay' } });
    expect(dayButtons(card).length).toBeGreaterThan(1);
  });
});

describe("day_tap_action: Home Assistant's actions", () => {
  /** A script run for the day tapped, every day field in its data. */
  const SCRIPT = {
    day_tap_action: {
      action: 'perform-action',
      perform_action: 'script.add_shift',
      data: { date: '{date}', start: '{start}', end: '{end}', all_day: '{all_day}' },
    },
  } as const;

  /** The data a forwarded day tap carried, for each `hass-action` a tap dispatched. */
  const forwarded = (hassActions: HassActionDetail[]) =>
    hassActions.map(({ action, config }) => {
      const { entity, tap_action } = config as { entity?: string; tap_action?: unknown };
      return { action, entity, tap_action };
    });

  /** The script action as it reaches Home Assistant for a whole day, the 19th unless named. */
  const scriptOnDay = (date: string, end: string) => ({
    action: 'perform-action',
    perform_action: 'script.add_shift',
    data: { date, start: date, end, all_day: 'true' },
  });

  it.each(['list', 'column', 'grid'])(
    'runs it with the day tapped in %s view, on the first calendar the card shows',
    async (view) => {
      const { card, dialogs, hassActions } = await mount({ view, ...SCRIPT });

      const buttons = dayButtons(card);
      expect(buttons).toHaveLength(3);
      tap(buttons[1]);
      await settle();

      // The derived click is not a second run, and nothing opens a new event.
      expect(adds(dialogs)).toEqual([]);
      expect(forwarded(hassActions)).toEqual([
        { action: 'tap', entity: HOLIDAYS, tap_action: scriptOnDay('2026-06-18', '2026-06-19') },
      ]);
    },
  );

  it("runs it from an empty day's 'No events' line in list view", async () => {
    const { card, hassActions } = await mount(SCRIPT);

    const empty = all(card, 'table.day-table')[2];
    tap(empty.querySelector('td.event')!.firstElementChild ?? empty);
    await settle();

    expect(forwarded(hassActions).map(({ tap_action }) => tap_action)).toEqual([
      scriptOnDay('2026-06-19', '2026-06-20'),
    ]);
  });

  it('names the quarter hour tapped in a grid, with its offset, and an hour after it', async () => {
    const { card, hassActions } = await mount({ view: 'grid', scroll: 'off', ...SCRIPT });

    const body = all(card, '.grid-day-body')[2];
    placeAt(body, { left: 200, top: 0, width: 100, height: 1500 });
    tap(body.querySelector('.grid-day-plane')!, 250, ((13 * 60 + 52 - 7 * 60) / 900) * 1500);
    await settle();

    // The unit project runs in UTC.
    expect(forwarded(hassActions).map(({ tap_action }) => tap_action)).toEqual([
      {
        action: 'perform-action',
        perform_action: 'script.add_shift',
        data: {
          date: '2026-06-19',
          start: '2026-06-19T13:45:00+00:00',
          end: '2026-06-19T14:45:00+00:00',
          all_day: 'false',
        },
      },
    ]);
    // The hour is washed while pressed, as where a tap adds.
    pointer(body.querySelector('.grid-day-plane')!, 'pointerdown', 250, 450);
    expect(body.hasAttribute('data-add-pressed')).toBe(true);
    pointer(body, 'pointerup', 250, 450);
  });

  it("names the whole day from a grid's all-day band", async () => {
    const { card, hassActions } = await mount({ view: 'grid', scroll: 'off', ...SCRIPT });

    all(card, '.grid-day-header').forEach((header, index) =>
      placeAt(header, { left: 50 + index * 100, top: 0, width: 100, height: 40 }),
    );
    all(card, '.grid-day-body').forEach((body, index) =>
      placeAt(body, { left: 50 + index * 100, top: 80, width: 100, height: 900 }),
    );
    const band = root(card).querySelector('.grid-allday-band')!;
    pointer(band, 'pointerdown', 260, 50);
    pointer(band, 'pointerup', 260, 50);
    click(band);
    await settle();

    expect(forwarded(hassActions).map(({ tap_action }) => tap_action)).toEqual([
      scriptOnDay('2026-06-19', '2026-06-20'),
    ]);
  });

  it("draws nothing from a hold in a grid, which runs the card's hold action", async () => {
    const { card, dialogs, hassActions } = await mount({
      view: 'grid',
      scroll: 'off',
      ...SCRIPT,
      hold_action: { action: 'more-info' },
    });

    const body = all(card, '.grid-day-body')[2];
    placeAt(body, { left: 200, top: 0, width: 100, height: 1500 });
    const plane = body.querySelector('.grid-day-plane')!;
    pointer(plane, 'pointerdown', 250, 450);
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 1);
    expect(root(card).querySelector('.grid-new-event')).toBeNull();
    pointer(plane, 'pointermove', 250, 600);
    expect(root(card).querySelector('.grid-new-event')).toBeNull();
    pointer(plane, 'pointerup', 250, 600);
    click(plane);
    await settle();

    expect(adds(dialogs)).toEqual([]);
    expect(hassActions.map(({ action }) => action)).toEqual(['hold']);
  });

  it('runs it from the keyboard and from assistive technology', async () => {
    const { card, hassActions } = await mount(SCRIPT);
    const [first, second, third] = dayButtons(card);

    key(first, 'keydown', 'Enter');
    key(first, 'keydown', 'Enter', true);
    key(second, 'keydown', ' ');
    key(second, 'keyup', ' ');
    click(third);
    await settle();

    expect(forwarded(hassActions).map(({ tap_action }) => tap_action)).toEqual([
      scriptOnDay('2026-06-17', '2026-06-18'),
      scriptOnDay('2026-06-18', '2026-06-19'),
      scriptOnDay('2026-06-19', '2026-06-20'),
    ]);
  });

  it.each(['list', 'column', 'grid'])(
    "names each day's button by its date in %s view, as it adds nothing",
    async (view) => {
      const { card } = await mount({ view, ...SCRIPT, event_tap_action: { action: 'details' } });

      const button = dayButtons(card)[0];
      expect(button.getAttribute('role')).toBe('button');
      expect(button.getAttribute('tabindex')).toBe('0');
      expect(button.hasAttribute('aria-label')).toBe(false);
      expect(button.hasAttribute('aria-describedby')).toBe(false);
      expect(button.textContent).toMatch(/\b17\b/);
      // The day's events are still described by the date inside it.
      const dentist = all(card, '[role="button"]').find((el) =>
        el.textContent?.includes('Dentist'),
      )!;
      const date = root(card).querySelector(`[id="${dentist.getAttribute('aria-describedby')}"]`)!;
      expect(button.contains(date)).toBe(true);
    },
  );

  it('runs where no calendar accepts new events, which only adding needs', async () => {
    const { card, hassActions } = await mount(SCRIPT, {
      states: {
        ...STATES,
        [ANNA]: { ...STATES[ANNA], attributes: { supported_features: 0 } },
        [BEN]: { ...STATES[BEN], attributes: { supported_features: 0 } },
      },
    });

    tap(dayButtons(card)[1]);
    await settle();
    expect(hassActions).toHaveLength(1);
  });

  it.each(['preview', 'editMode'] as const)(
    'draws no day button and runs nothing in %s',
    async (flag) => {
      const { card, hassActions } = await mount(SCRIPT);
      card[flag] = true;
      await card.updateComplete;

      expect(dayButtons(card)).toEqual([]);
      tap(all(card, '.date-column')[1]);
      await settle();
      expect(hassActions).toEqual([]);
    },
  );

  it('encodes the day into a URL, and keeps an entity the action names', async () => {
    const { card, hassActions } = await mount({
      day_tap_action: {
        action: 'navigate',
        navigation_path: '/lovelace/shifts?day={date}&from={start}',
        entity: BEN,
      },
    });

    tap(dayButtons(card)[0]);
    await settle();

    expect(forwarded(hassActions)).toEqual([
      {
        action: 'tap',
        entity: HOLIDAYS,
        tap_action: {
          action: 'navigate',
          navigation_path: '/lovelace/shifts?day=2026-06-17&from=2026-06-17',
          entity: BEN,
        },
      },
    ]);
  });

  it('runs no url that would open other than over http or https', async () => {
    const { card, hassActions } = await mount({
      day_tap_action: { action: 'url', url_path: 'javascript:go("{date}")' },
    });

    tap(dayButtons(card)[0]);
    await settle();
    expect(hassActions).toEqual([]);
  });

  it("runs it from a wide month's empty day", async () => {
    const { card, hassActions } = await mount({ view: 'month', ...SCRIPT });

    const cell = all(card, '.month-day').find(
      (el) =>
        (el as { calendarCardMonthCell?: number }).calendarCardMonthCell === JUNE(19).getTime(),
    )!;
    tap(cell);
    await settle();

    expect(forwarded(hassActions).map(({ tap_action }) => tap_action)).toEqual([
      scriptOnDay('2026-06-19', '2026-06-20'),
    ]);
  });
});

describe('focus after a press', () => {
  // Home Assistant's dialog manager gives focus back to whatever held it when the popover
  // opened, by script, and a browser rings such a focus; a press by pointer must leave none
  // behind. The keyboard keeps it.
  const focused = (card: Card) => root(card).activeElement;

  it.each([
    [
      'an event',
      { event_tap_action: { action: 'details' } },
      (card: Card) =>
        all(card, '[role="button"]').find((el) => el.textContent?.includes('Dentist'))!,
    ],
  ] as const)(
    'leaves no focus in the card after a pointer opens %s',
    async (_name, config, target) => {
      const { card, dialogs } = await mount(config);

      const button = target(card);
      button.focus(); // what a mouse press does to a focusable element
      expect(focused(card)).toBe(button);
      tap(button);
      await settle();

      expect(dialogs).toHaveLength(1);
      expect(focused(card)).toBeNull();
    },
  );

  it('keeps the focus of a key that opens it', async () => {
    const { card, dialogs } = await mount({ event_tap_action: { action: 'details' } });

    const button = all(card, '[role="button"]').find((el) => el.textContent?.includes('Dentist'))!;
    button.focus();
    key(button, 'keydown', 'Enter');
    await settle();

    expect(dialogs).toHaveLength(1);
    expect(focused(card)).toBe(button);
  });

  it.each([
    [1, null],
    [0, 'kept'],
  ] as const)('the add button: a click with detail %i leaves focus %s', async (detail, kept) => {
    const { card, dialogs } = await mount({
      toolbar: {
        show: true,
        navigation: false,
        view_switcher: false,
        reset: false,
        refresh: false,
        legend: false,
      },
    });

    const button = root(card).querySelector<HTMLElement>('.add-event-button')!;
    button.focus();
    button.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail }));
    await settle();

    expect(dialogs).toHaveLength(1);
    expect(focused(card)).toBe(kept ? button : null);
  });
});

describe('the calendar a new event starts in', () => {
  const LEGEND = {
    toolbar: {
      show: true,
      legend: true,
      add_event: true,
      navigation: false,
      view_switcher: false,
      reset: false,
      refresh: false,
    },
  };

  it.each([
    ['a day', (card: Card) => tap(daySpace(card)[0])],
    ['the add button', (card: Card) => click(root(card).querySelector('.add-event-button')!)],
  ])('skips a calendar the legend hides, from %s', async (_name, press) => {
    const { card, dialogs } = await mount({ ...ADD, ...LEGEND });
    // The filter hides profiles: Anna's calendar's, named for its object id.
    card._calendarFilter.hiddenCalendars = new Set(['profile:anna']);
    card.requestUpdate();
    await card.updateComplete;

    press(card);
    await settle();

    expect(adds(dialogs).map(([calendar]) => calendar)).toEqual([BEN]);
  });

  it('takes the first writable calendar when the legend hides every one', async () => {
    const { card, dialogs } = await mount({ ...ADD, ...LEGEND });
    card._calendarFilter.hiddenCalendars = new Set(['profile:anna', 'profile:ben']);
    card.requestUpdate();
    await card.updateComplete;

    click(root(card).querySelector('.add-event-button')!);
    await settle();

    expect(adds(dialogs).map(([calendar]) => calendar)).toEqual([ANNA]);
  });
});

describe('add-event as the card action', () => {
  it('adds on the day a hold lands on', async () => {
    const { card, dialogs } = await mount({ hold_action: { action: 'add-event' } });

    hold(all(card, '.date-column')[1]);
    await settle();

    expect(adds(dialogs)).toEqual([[ANNA, ...SPAN(18, 9)]]);
  });

  it("adds on an event's own day when the hold lands on it", async () => {
    const { card, dialogs } = await mount({ hold_action: { action: 'add-event' } });

    hold(leafShowing(card, 'Sports day'));
    await settle();

    expect(adds(dialogs)).toEqual([[ANNA, ...SPAN(18, 9)]]);
  });

  it('adds at the quarter hour under a hold in a grid, through an event', async () => {
    const { card, dialogs } = await mount({
      view: 'grid',
      scroll: 'off',
      hold_action: { action: 'add-event' },
    });

    const body = all(card, '.grid-day-body')[0];
    placeAt(body, { left: 0, top: 0, width: 100, height: 1500 });
    const dentist = all(card, '.grid-event').find((el) => el.textContent?.includes('Dentist'))!;
    hold(dentist, 50, ((14 * 60 + 20 - 7 * 60) / 900) * 1500);
    await settle();

    expect(adds(dialogs)).toEqual([[ANNA, ...SPAN(17, 14, 15)]]);
  });

  it('adds on the day of a wide month under a hold on an event’s line', async () => {
    const { card, dialogs } = await mount({
      view: 'month',
      event_tap_action: { action: 'details' },
      hold_action: { action: 'add-event' },
    });

    // Each week's days side by side, 100px wide, from Sunday; its lines lie across them.
    for (const week of all(card, '.month-week')) {
      [...week.querySelectorAll('.month-day')].forEach((cell, index) =>
        placeAt(cell, { left: index * 100, top: 0, width: 100, height: 100 }),
      );
    }
    hold(leafShowing(card, 'Sports day'), 450, 40);
    await settle();

    expect(adds(dialogs)).toEqual([[ANNA, ...SPAN(18, 9)]]);
  });

  it('adds on a month’s day pressed with Enter', async () => {
    const { card, dialogs } = await mount({
      view: 'month',
      tap_action: { action: 'add-event' },
      day_tap_action: { action: 'none' },
    });

    const cell = all(card, '.month-day').find(
      (el) =>
        (el as { calendarCardMonthCell?: number }).calendarCardMonthCell === JUNE(19).getTime(),
    )!;
    cell.focus();
    key(cell, 'keydown', 'Enter');
    await settle();

    expect(adds(dialogs)).toEqual([[ANNA, ...SPAN(19, 9)]]);
  });

  it('adds on the date the add button uses where no day is under the press', async () => {
    const { card, dialogs } = await mount({ title: 'Family', tap_action: { action: 'add-event' } });

    tap(root(card).querySelector('.card-header')!);
    await settle();
    key(root(card).querySelector('ha-card')!, 'keydown', 'Enter');
    await settle();

    // Today is in the page, so the add button's date: now, the moment of the press, which the
    // new event takes the hour of. Fake time stands still between the presses and here.
    const now = new Date(Date.now());
    expect(now.getHours()).toBe(FROZEN_NOW.getHours());
    expect([now.getDate(), now.getHours()]).toEqual([17, 10]);
    expect(adds(dialogs)).toEqual([
      [ANNA, ...SPAN(17, 10)],
      [ANNA, ...SPAN(17, 10)],
    ]);
  });

  it('is no action while the card is edited: no tab stop, no hold indicator, nothing added', async () => {
    const { card, dialogs } = await mount({
      tap_action: { action: 'add-event' },
      hold_action: { action: 'add-event' },
    });
    card.preview = true;
    await card.updateComplete;

    const haCard = root(card).querySelector('ha-card')!;
    expect(haCard.getAttribute('tabindex')).toBeNull();
    pointer(all(card, '.date-column')[1], 'pointerdown');
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 1);
    expect(card._holdIndicator).toBeNull();
    pointer(all(card, '.date-column')[1], 'pointerup');
    await settle();

    expect(adds(dialogs)).toEqual([]);
  });

  it('is no action where no calendar accepts new events', async () => {
    const readOnly = { [HOLIDAYS]: STATES[HOLIDAYS] };
    const { card, dialogs } = await mount(
      { entities: [HOLIDAYS], tap_action: { action: 'add-event' } },
      { states: readOnly, ready: '19' },
    );

    expect(root(card).querySelector('ha-card')!.getAttribute('tabindex')).toBeNull();
    tap(all(card, '.date-column')[0]);
    await settle();
    expect(adds(dialogs)).toEqual([]);
  });
});

describe('event_hold_action: details', () => {
  const HOLD_DETAILS = {
    event_tap_action: { action: 'none' },
    event_hold_action: { action: 'details' },
  } as const;

  it("opens an event on a hold, with no hold action of the card's, after the indicator", async () => {
    const { card, dialogs } = await mount(HOLD_DETAILS);

    const dentist = leafShowing(card, 'Dentist');
    pointer(dentist, 'pointerdown');
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 1);
    expect(card._holdIndicator).not.toBeNull();
    pointer(dentist, 'pointerup');
    click(dentist);
    await settle();

    expect(opened(dialogs)).toEqual([[EVENT_POPOVER_TAG, 'event', 'Dentist']]);
  });

  it("leaves a tap on the event to the card's tap action", async () => {
    const { card, dialogs, hassActions } = await mount({
      ...HOLD_DETAILS,
      tap_action: { action: 'more-info' },
    });

    tap(leafShowing(card, 'Dentist'));
    await settle();

    expect(dialogs).toEqual([]);
    expect(hassActions.map(({ action }) => action)).toEqual(['tap']);
  });

  it('makes the event a button that Enter opens', async () => {
    const { card, dialogs } = await mount(HOLD_DETAILS);

    const button = all(card, '[role="button"]').find((el) => el.textContent?.includes('Dentist'))!;
    expect(button.getAttribute('tabindex')).toBe('0');
    key(button, 'keydown', 'Enter');
    await settle();

    expect(opened(dialogs)).toEqual([[EVENT_POPOVER_TAG, 'event', 'Dentist']]);
  });

  it("leaves a hold on an event to the card's hold action by default", async () => {
    const { card, dialogs, hassActions } = await mount({ hold_action: { action: 'more-info' } });

    hold(leafShowing(card, 'Dentist'));
    await settle();

    expect(dialogs).toEqual([]);
    expect(hassActions.map(({ action }) => action)).toEqual(['hold']);
  });

  it('arms no hold on an event that has none, on a card with none', async () => {
    const { card } = await mount({ event_tap_action: { action: 'details' } });

    pointer(leafShowing(card, 'Dentist'), 'pointerdown');
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 1);

    expect(card._holdIndicator).toBeNull();
  });
});
