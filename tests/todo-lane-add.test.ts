/**
 * A press in a list's own lane adds a to-do to that list (backlog item 503), with the real
 * `todos.js` behind the card's own loader: the add form opens in To-do mode on the lane's first
 * list that can take one, due on the day pressed, and in Grid at the quarter hour pressed where the
 * list keeps times. The lane's other lists are in the form's picker, its mode is never remembered,
 * and a calendar's lane adds an event as it always did. Where none of the lane's lists can take a
 * to-do, or the card is being edited, the press does what it did before. Only Home Assistant is a
 * fake.
 *
 * happy-dom computes no layout, so in Grid each day's time area is stubbed 150px wide from x = 50,
 * a pixel a minute from y = 80 over the default hours of 07:00 to 22:00: with three lanes, the
 * first day's slices are x 50 to 100, 100 to 150 and 150 to 200, left to right.
 *
 * Friday, November 20, 2026, 10:00 UTC. Every name is invented.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { choiceAt, choose } from './helpers/choice';
import { pressDaySpace } from './helpers/day-space';
import { CHOICES_KEY } from './helpers/device-choice';
import { dueRow, dueWords } from './helpers/todo-due';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import type * as PopoverModel from '../src/interaction/popover-model';
import { calendarList, laneList } from '../src/todos/add';
import type { Model } from '../src/todos/model';
import * as Loader from '../src/utils/todos-loader';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

const ANNA = 'calendar.anna';
const BEN = 'calendar.ben';
/** Ben's lane, his profile's. */
const BEN_LANE = 'profile:ben';
const CHORES = 'todo.chores';
const GROCERIES = 'todo.groceries';
const GARDEN = 'todo.garden';
const NOTES = 'todo.notes';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  editMode?: boolean;
  updateComplete: Promise<unknown>;
};

type Popover = Card & { showDialog(params: unknown): void };

/**
 * Chores keeps dates, times and notes; Groceries keeps dates alone; Garden keeps none; Notes can
 * take no new to-do.
 */
const LISTS = {
  [CHORES]: { state: '0', attributes: { supported_features: 127, friendly_name: 'Chores' } },
  [GROCERIES]: { state: '0', attributes: { supported_features: 23, friendly_name: 'Groceries' } },
  [GARDEN]: { state: '0', attributes: { supported_features: 15, friendly_name: 'Garden' } },
  [NOTES]: { state: '0', attributes: { supported_features: 0, friendly_name: 'Notes' } },
};

/**
 * Home Assistant with the lists and Anna's and Ben's calendars, which take new events where
 * `writable`. Ben has Football on Saturday from 10:00 to 11:00.
 */
function home(writable = true) {
  const fake = fakeTodoHass({ lists: LISTS });
  const calendar = (id: string, name: string) => ({
    entity_id: id,
    state: 'off',
    attributes: { friendly_name: name, ...(writable && { supported_features: 7 }) },
    last_changed: '2026-11-20T08:00:00Z',
  });
  const hass = {
    ...fake.hass,
    states: { ...fake.hass.states, [ANNA]: calendar(ANNA, 'Anna'), [BEN]: calendar(BEN, 'Ben') },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callApi: (_method: string, path: string) =>
      Promise.resolve(
        path.includes(`${BEN}?`)
          ? [
              {
                summary: 'Football',
                start: { dateTime: '2026-11-21T10:00:00Z' },
                end: { dateTime: '2026-11-21T11:00:00Z' },
                uid: 'football',
              },
            ]
          : [],
      ),
    callService: () => {},
  } as unknown as Types.Hass;
  return { fake, hass };
}

type Home = ReturnType<typeof home>;

/** Chores and Groceries share the Household lane, after Anna's and Ben's. */
const HOUSEHOLD = [
  { entity: CHORES, lane: 'Household' },
  { entity: GROCERIES, lane: 'Household' },
];

const CARD = {
  entities: [ANNA, BEN],
  lanes: true,
  days_to_show: 2,
  show_empty_days: true,
  day_tap_action: { action: 'add-event' },
  todo_lists: HOUSEHOLD,
  view: 'list',
};

let recorder: Recorder;
let requests: Array<{ dialogTag: string; dialogParams: PopoverModel.PopoverParams }>;

beforeEach(() => {
  requests = [];
  localStorage.clear();
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  recorder.install();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.restoreAllMocks();
  recorder.uninstall();
});

/** Mounts a card, measured, `todos.js` in, every list delivered. */
async function mount(config: Record<string, unknown>, at: Home, width = 1200): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ type: 'custom:calendar-card-pro', ...config });
  card.hass = at.hass;
  card.addEventListener('show-dialog', (ev) =>
    requests.push((ev as Event & { detail: (typeof requests)[number] }).detail),
  );
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, width);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
  for (const id of Object.keys(LISTS)) at.fake.push(id, [pushed(`${id}-1`, 'Something')]);
  await settle([card]);
  return card;
}

const last = () => requests[requests.length - 1];
const text = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\s+/g, ' ').trim();

/** Shows the last popover asked for, as Home Assistant does. */
async function shown(card: Card, at: Home): Promise<Popover> {
  const request = last();
  const element = document.createElement(request.dialogTag) as Popover;
  element.hass = at.hass;
  element.showDialog(request.dialogParams);
  document.body.appendChild(element);
  await settle([element, card]);
  return element;
}

function pointer(target: EventTarget, type: string, x = 10, y = 10, pointerType = 'mouse'): void {
  const ev = new Event(type, { bubbles: true, composed: true, cancelable: true });
  target.dispatchEvent(
    Object.assign(ev, {
      pointerId: 1,
      button: 0,
      isPrimary: true,
      pointerType,
      clientX: x,
      clientY: y,
    }),
  );
}

/** A tap: down and up at one place. */
async function tap(card: Card, target: Element, x?: number, y?: number, type?: string) {
  pointer(target, 'pointerdown', x, y, type);
  pointer(target, 'pointerup', x, y, type);
  await settle([card]);
}

/** A list or column day's cell for a lane, on the second day drawn, which shows no event. */
const laneCell = (card: Card, lane: string) =>
  [...card.shadowRoot!.querySelectorAll<HTMLElement>(`.lane-cell[data-lane="${lane}"]`)].pop()!;

const modes = (root: ShadowRoot) =>
  [...root.querySelectorAll<HTMLButtonElement>('.todo-add-switch button')].map((each) => [
    text(each),
    each.getAttribute('aria-pressed'),
  ]);

/** Presses a half of the shared form's switch, Event or To-do. */
async function switchTo(popover: Popover, card: Card, words: string): Promise<void> {
  [...popover.shadowRoot!.querySelectorAll<HTMLButtonElement>('.todo-add-switch button')]
    .find((each) => text(each) === words)!
    .click();
  await settle([popover, card]);
}

/** The list a to-do form opened on, and the lists its picker offers. */
const listOf = (root: ShadowRoot) => {
  const choice = choiceAt(root, '.cell.calendar');
  return choice
    ? { chosen: choice.value, offered: choice.keys }
    : { chosen: text(root.querySelector('.cell.calendar .field-value')), offered: [] };
};

const stored = () => localStorage.getItem(CHOICES_KEY);

describe('a press in a list’s own lane', () => {
  it('opens the add form in To-do mode on the lane’s first list, due on the day pressed', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await tap(card, laneCell(card, 'Household'));

    const params = last().dialogParams;
    expect(params.mode).toBe('new');
    expect(params.shared?.mode).toBe('todo');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    expect(modes(root)).toEqual([
      ['Event', 'false'],
      ['To-do', 'true'],
    ]);
    const lists = listOf(root);
    expect(lists.chosen).toBe(CHORES);
    expect(lists.offered).toEqual(expect.arrayContaining([CHORES, GROCERIES]));
    expect(dueWords(root)).toBe('Tomorrow');

    const title = root.querySelector<HTMLTextAreaElement>('textarea.cell.title')!;
    title.value = 'Descale the kettle';
    title.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([popover, card]);
    [...root.querySelectorAll<HTMLButtonElement>('.foot button')]
      .find((each) => text(each) === 'Add')!
      .click();
    await settle([popover, card]);
    expect(at.fake.calls.map((call) => call.message)).toEqual([
      expect.objectContaining({
        service: 'add_item',
        target: { entity_id: CHORES },
        service_data: { item: 'Descale the kettle', due_date: '2026-11-21' },
      }),
    ]);
    at.fake.calls[0].resolve();
    await settle([popover, card]);
    // A press in the lane names its mode for itself: nothing is remembered.
    expect(stored()).toBeNull();
  });

  it('starts on the lane’s first list as written, the others in the picker', async () => {
    const at = home();
    const card = await mount({ ...CARD, todo_lists: [...HOUSEHOLD].reverse() }, at);
    await tap(card, laneCell(card, 'Household'));
    expect(listOf((await shown(card, at)).shadowRoot!).chosen).toBe(GROCERIES);
  });

  it('adds an event in a calendar’s lane, as it always did', async () => {
    const at = home();
    const card = await mount(CARD, at);
    await tap(card, laneCell(card, BEN_LANE));
    expect(last().dialogParams.calendarId).toBe(BEN);
    expect(last().dialogParams.shared?.mode).toBe('event');
  });

  it('adds a to-do from a touch, in Columns too', async () => {
    const at = home();
    const card = await mount({ ...CARD, view: 'column' }, at);
    await tap(card, laneCell(card, 'Household'), 10, 10, 'touch');
    expect(last().dialogParams.shared?.mode).toBe('todo');
    const root = (await shown(card, at)).shadowRoot!;
    expect(listOf(root).chosen).toBe(CHORES);
    // The form starts in its title, as it does by mouse, a finger's derived events aside.
    expect(root.activeElement).toBe(root.querySelector('textarea.cell.title'));
  });

  it('opens the to-do form alone where no calendar takes a new event', async () => {
    const at = home(false);
    // Chores, under the lanes, is where a press elsewhere adds; Groceries has the lane.
    const card = await mount({ ...CARD, todo_lists: [CHORES, HOUSEHOLD[1]] }, at);
    await tap(card, laneCell(card, 'Household'));
    const params = last().dialogParams;
    expect(params.shared).toBeUndefined();
    expect(params.todo).toBeDefined();
    expect(listOf((await shown(card, at)).shadowRoot!).chosen).toBe(GROCERIES);
  });

  it('still adds under a lock on editing, which leaves adding open', async () => {
    const at = home();
    const card = await mount({ ...CARD, todos: { allow_edit: false, allow_delete: false } }, at);
    await tap(card, laneCell(card, 'Household'));
    expect(last().dialogParams.shared?.mode).toBe('todo');
  });

  it('does what it did before where none of the lane’s lists can take a to-do', async () => {
    const at = home();
    const config = {
      ...CARD,
      todo_lists: [{ entity: NOTES, lane: 'Household' }, CHORES],
    };
    const card = await mount(config, at);
    await tap(card, laneCell(card, 'Household'));
    // The form a press anywhere opens: Event, remembered, its to-do half on the card's list.
    expect(last().dialogParams.shared?.mode).toBe('event');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    [...root.querySelectorAll<HTMLButtonElement>('.todo-add-switch button')]
      .find((each) => text(each) === 'To-do')!
      .click();
    await settle([popover, card]);
    expect(listOf(root).chosen).toBe('Chores');
  });

  it('opens nothing while the card is edited', async () => {
    const at = home();
    const card = await mount(CARD, at);
    card.editMode = true;
    await settle([card]);
    await tap(card, laneCell(card, 'Household'));
    expect(requests).toEqual([]);
  });

  it('leaves a day’s own space, which no lane holds, opening the form a day opens', async () => {
    const at = home();
    const card = await mount(CARD, at);
    pressDaySpace(card);
    await settle([card]);
    expect(requests).toHaveLength(1);
    expect(last().dialogParams.calendarId).toBe(ANNA);
    expect(last().dialogParams.shared?.mode).toBe('event');
  });

  it('adds a to-do for the card’s own add-event action in the lane, and elsewhere what a pressed day adds', async () => {
    const at = home();
    const card = await mount(
      { ...CARD, day_tap_action: 'none', tap_action: { action: 'add-event' } },
      at,
    );
    await tap(card, laneCell(card, 'Household'));
    await settle([card]);
    expect(last().dialogParams.shared?.mode).toBe('todo');
    expect(listOf((await shown(card, at)).shadowRoot!).chosen).toBe(CHORES);
    requests = [];
    document
      .querySelectorAll('body > :not(calendar-card-pro-dev)')
      .forEach((each) => each.remove());
    await tap(card, laneCell(card, BEN_LANE));
    await settle([card]);
    expect(requests.map((each) => each.dialogParams.calendarId)).toEqual([BEN]);
    expect(last().dialogParams.shared?.mode).toBe('event');
  });

  it('adds a to-do for the card’s own add-event wherever it is pressed, where no calendar takes an event', async () => {
    const at = home(false);
    const card = await mount(
      { ...CARD, day_tap_action: 'none', tap_action: { action: 'add-event' } },
      at,
    );
    const haCard = card.shadowRoot!.querySelector('ha-card')!;
    expect(haCard.querySelector('.card-tap-control')?.getAttribute('aria-label')).toBe('Add to-do');
    await tap(card, laneCell(card, BEN_LANE));
    expect(last().dialogParams.shared).toBeUndefined();
    expect(last().dialogParams.todo).toBeDefined();
    await tap(card, laneCell(card, 'Household'));
    const params = last().dialogParams;
    expect(params.shared).toBeUndefined();
    expect(params.todo).toBeDefined();
    expect(listOf((await shown(card, at)).shadowRoot!).chosen).toBe(CHORES);
  });

  it('adds one for a hold there too, and for a hold elsewhere', async () => {
    const at = home(false);
    const card = await mount(
      { ...CARD, day_tap_action: 'none', hold_action: { action: 'add-event' } },
      at,
    );
    const hold = async (target: Element) => {
      pointer(target, 'pointerdown');
      vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 1);
      pointer(target, 'pointerup');
      await settle([card]);
    };
    await hold(laneCell(card, BEN_LANE));
    expect(last().dialogParams.todo).toBeDefined();
    await hold(laneCell(card, 'Household'));
    expect(requests).toHaveLength(2);
    expect(listOf((await shown(card, at)).shadowRoot!).chosen).toBe(CHORES);
  });

  it('adds none there for the card’s own add-event while the card is edited', async () => {
    const at = home(false);
    const card = await mount(
      { ...CARD, day_tap_action: 'none', tap_action: { action: 'add-event' } },
      at,
    );
    card.editMode = true;
    await settle([card]);
    await tap(card, laneCell(card, 'Household'));
    expect(requests).toEqual([]);
  });
});

describe('a tap in a list’s own slice of Grid', () => {
  const Y = (hour: number, minute = 0) => 80 + hour * 60 + minute - 7 * 60;
  // Anna's, Ben's and Household's slices of the second day, left to right.
  const SECOND = 150;
  const X = { [ANNA]: 75 + SECOND, [BEN]: 125 + SECOND, Household: 175 + SECOND };

  async function grid(at: Home, config: Record<string, unknown> = {}, rtl = false) {
    const card = await mount({ ...CARD, view: 'grid', scroll: 'off', ...config }, at);
    const bodies = [...card.shadowRoot!.querySelectorAll<HTMLElement>('.grid-day-body')];
    for (const [index, body] of bodies.entries()) {
      const rect = { left: 50 + index * 150, top: 80, width: 150, height: 900 };
      vi.spyOn(body, 'getBoundingClientRect').mockReturnValue({
        ...rect,
        x: rect.left,
        y: rect.top,
        right: rect.left + rect.width,
        bottom: rect.top + rect.height,
        toJSON: () => rect,
      } as DOMRect);
    }
    if (rtl) {
      const real = window.getComputedStyle.bind(window);
      vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
        const style = real(element, pseudo);
        return bodies.includes(element as HTMLElement)
          ? ({ ...style, direction: 'rtl' } as CSSStyleDeclaration)
          : style;
      });
    }
    return { card, plane: bodies[1].querySelector('.grid-day-plane')! };
  }

  it('opens the to-do form at the quarter hour pressed, on a list that keeps times', async () => {
    const at = home();
    const { card, plane } = await grid(at);
    await tap(card, plane, X.Household, Y(10, 20));
    expect(last().dialogParams.shared?.mode).toBe('todo');
    // No new event's block is drawn for a to-do.
    expect(card.shadowRoot!.querySelector('.grid-new-event')).toBeNull();
    const root = (await shown(card, at)).shadowRoot!;
    expect(listOf(root).chosen).toBe(CHORES);
    expect(dueWords(root)).toBe('Tomorrow, 10:15');
  });

  it('opens it on the day alone for a list that keeps no times', async () => {
    const at = home();
    const { card, plane } = await grid(at, { todo_lists: [...HOUSEHOLD].reverse() });
    await tap(card, plane, X.Household, Y(10, 20));
    const root = (await shown(card, at)).shadowRoot!;
    expect(listOf(root).chosen).toBe(GROCERIES);
    expect(dueWords(root)).toBe('Tomorrow');
    expect(root.querySelector('#todo-kept')).toBeNull();
  });

  it('says a list keeping no dates does not keep the day pressed', async () => {
    const at = home();
    const { card, plane } = await grid(at, { todo_lists: [{ entity: GARDEN, lane: 'Household' }] });
    await tap(card, plane, X.Household, Y(10, 20));
    const root = (await shown(card, at)).shadowRoot!;
    expect(listOf(root).chosen).toBe('Garden');
    expect(text(root.querySelector('#todo-kept'))).toBe("Garden doesn't keep dates.");
  });

  it('keeps the time pressed for the list picked, where the first list keeps none', async () => {
    const at = home();
    const { card, plane } = await grid(at, { todo_lists: [...HOUSEHOLD].reverse() });
    await tap(card, plane, X.Household, Y(10, 20));
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    choose(root, '.cell.calendar', CHORES);
    await settle([popover, card]);
    expect(dueWords(root)).toBe('Tomorrow, 10:15');
    choose(root, '.cell.calendar', GROCERIES);
    await settle([popover, card]);
    expect(dueWords(root)).toBe('Tomorrow');
    expect(root.querySelector('#todo-kept')).toBeNull();

    // A time set by hand is the viewer's: a list picked after keeps it.
    choose(root, '.cell.calendar', CHORES);
    await settle([popover, card]);
    dueRow(root)!.click();
    await settle([popover, card]);
    const time = root.querySelector<HTMLInputElement>('.todo-due input[type="time"]')!;
    time.value = '11:00';
    time.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
    await settle([popover, card]);
    for (const id of [GROCERIES, CHORES]) {
      choose(root, '.cell.calendar', id);
      await settle([popover, card]);
    }
    expect(root.querySelector<HTMLInputElement>('.todo-due input[type="time"]')?.value).toBe(
      '11:00',
    );
  });

  it('adds a to-do anywhere where no calendar takes a new event, the lane’s own in its lane', async () => {
    const at = home(false);
    const { card, plane } = await grid(at, { todo_lists: [GROCERIES, HOUSEHOLD[0]] });
    await tap(card, plane, X[BEN], Y(10, 20));
    expect(last().dialogParams.shared).toBeUndefined();
    const elsewhere = (await shown(card, at)).shadowRoot!;
    expect(listOf(elsewhere).chosen).toBe(GROCERIES);
    expect(dueWords(elsewhere)).toMatch(/^Tomorrow/);
    await tap(card, plane, X.Household, Y(10, 20));
    expect(last().dialogParams.todo).toBeDefined();
    const root = (await shown(card, at)).shadowRoot!;
    expect(listOf(root).chosen).toBe(CHORES);
    expect(dueWords(root)).toBe('Tomorrow, 10:15');
  });

  it('adds a to-do for the card’s own add-event in the slice, at the quarter hour pressed', async () => {
    const at = home(false);
    const { card, plane } = await grid(at, {
      day_tap_action: 'none',
      tap_action: { action: 'add-event' },
    });
    await tap(card, plane, X[BEN], Y(10, 20));
    expect(dueWords((await shown(card, at)).shadowRoot!)).toBe('Tomorrow, 10:15');
    await tap(card, plane, X.Household, Y(10, 20));
    expect(requests).toHaveLength(2);
    const root = (await shown(card, at)).shadowRoot!;
    expect(listOf(root).chosen).toBe(CHORES);
    expect(dueWords(root)).toBe('Tomorrow, 10:15');
  });

  it('adds the lane’s own to-do for a hold lifted where it began, as a tap there does', async () => {
    const at = home();
    // Groceries is the card's first list, and Chores has the lane.
    const { card, plane } = await grid(at, { todo_lists: [GROCERIES, HOUSEHOLD[0]] });
    pointer(plane, 'pointerdown', X.Household, Y(10, 20), 'touch');
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 1);
    pointer(plane, 'pointerup', X.Household, Y(10, 20), 'touch');
    await settle([card]);
    expect(requests).toHaveLength(1);
    expect(last().dialogParams.shared?.mode).toBe('todo');
    expect(card.shadowRoot!.querySelector('.grid-new-event')).toBeNull();
    const root = (await shown(card, at)).shadowRoot!;
    expect(listOf(root).chosen).toBe(CHORES);
    expect(dueWords(root)).toBe('Tomorrow, 10:15');
  });

  it('offers a to-do due on the first day of what is drawn across the all-day band', async () => {
    const at = home();
    // An all-day event gives the grid its band.
    Object.assign(at.hass, {
      callApi: async (_method: string, path: string) =>
        path.includes(`${BEN}?`)
          ? [{ summary: 'Fair', start: { date: '2026-11-21' }, end: { date: '2026-11-22' } }]
          : [],
    });
    const { card } = await grid(at);
    const band = card.shadowRoot!.querySelector<HTMLElement>('.grid-allday-band')!;
    const headers = [...card.shadowRoot!.querySelectorAll<HTMLElement>('.grid-day-header')];
    for (const [index, header] of headers.entries()) {
      const rect = { left: 50 + index * 150, top: 20, width: 150, height: 40 };
      vi.spyOn(header, 'getBoundingClientRect').mockReturnValue({
        ...rect,
        x: rect.left,
        y: rect.top,
        right: rect.left + rect.width,
        bottom: rect.top + rect.height,
        toJSON: () => rect,
      } as DOMRect);
    }
    const draw = async (from: number, ...days: number[]) => {
      pointer(band, 'pointerdown', 75 + from * 150, 40, 'touch');
      vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 1);
      for (const day of days) pointer(band, 'pointermove', 75 + day * 150, 40, 'touch');
      pointer(band, 'pointerup', 75 + (days[days.length - 1] ?? from) * 150, 40, 'touch');
      await settle([card]);
      const { times, shared } = last().dialogParams;
      const length = (times!.end.getTime() - times!.start.getTime()) / 86_400_000;
      return { allDay: times!.allDay, length, shared: shared?.mode };
    };
    const still = await draw(0);
    expect(still).toMatchObject({ allDay: true, shared: 'event' });
    expect(await draw(0, 1, 0)).toEqual(still);
    for (const [from, to] of [
      [0, 1],
      [1, 0],
    ]) {
      expect(await draw(from, to)).toEqual({ ...still, length: still.length + 1 });
      const popover = await shown(card, at);
      await switchTo(popover, card, 'To-do');
      // Chores keeps times, and the band names none.
      expect(listOf(popover.shadowRoot!).chosen).toBe(CHORES);
      expect(dueWords(popover.shadowRoot!)).toBe('Today');
      popover.remove();
    }
  });

  it('adds from a lane whose lists take no to-do as anywhere else, and leaves the card’s tap where no list does', async () => {
    const at = home(false);
    const other = await grid(at, {
      todo_lists: [{ entity: NOTES, lane: 'Household' }, CHORES],
    });
    await tap(other.card, other.plane, X.Household, Y(12));
    expect(listOf((await shown(other.card, at)).shadowRoot!).chosen).toBe('Chores');
    document.body.replaceChildren();
    requests = [];

    const { card, plane } = await grid(at, {
      todo_lists: [{ entity: NOTES, lane: 'Household' }],
      tap_action: { action: 'more-info', entity: ANNA },
    });
    const infos: unknown[] = [];
    card.addEventListener('hass-action', (ev) => infos.push(ev));
    await tap(card, plane, X[ANNA], Y(12));
    await tap(card, plane, X.Household, Y(12));
    expect(infos).toHaveLength(2);
    expect(requests).toEqual([]);
  });

  it('adds a to-do where a finger in the lane was handed the event beside it', async () => {
    const at = home(false);
    const { card, plane } = await grid(at);
    const football = plane.querySelector<HTMLElement>('.grid-event[data-lane]')!;
    expect(football.dataset.lane).toBe(BEN_LANE);
    // Chromium hands a finger beside an event to the event, at the finger's own position.
    Object.assign(card.shadowRoot!, { elementFromPoint: () => plane });
    await tap(card, football, X.Household, Y(10, 20), 'touch');
    expect(last().dialogParams.todo).toBeDefined();
  });

  it('adds one for the card’s own add-event where a finger in the lane was handed the event beside it', async () => {
    for (const writable of [false, true]) {
      requests = [];
      const at = home(writable);
      const { card, plane } = await grid(at, {
        day_tap_action: 'none',
        tap_action: { action: 'add-event' },
      });
      const football = plane.querySelector<HTMLElement>('.grid-event[data-lane]')!;
      Object.assign(card.shadowRoot!, { elementFromPoint: () => plane });
      await tap(card, football, X.Household, Y(10, 20), 'touch');
      // The to-do form alone, or the shared form in To-do mode where a calendar takes events too.
      const params = last()?.dialogParams;
      if (writable) expect(params?.shared?.mode).toBe('todo');
      else expect(params?.todo).toBeDefined();
      document.body.replaceChildren();
    }
  });

  it('opens on an event in a calendar’s slice, whatever was added last, and offers a to-do at that time', async () => {
    const at = home();
    const { card, plane } = await grid(at);
    await tap(card, plane, X[BEN], Y(10, 20));
    expect(last().dialogParams.calendarId).toBe(BEN);
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    expect(modes(root)).toEqual([
      ['Event', 'true'],
      ['To-do', 'false'],
    ]);
    // The new event's block stands for the event half alone, and keeps its length.
    const block = () => card.shadowRoot!.querySelector('.grid-new-event');
    const redraw = async () => {
      (card as unknown as { requestUpdate(): void }).requestUpdate();
      await settle([card]);
    };
    // Read once drawn again, as the switch back has it: happy-dom writes a style set on an element
    // differently from one the element was made with.
    await redraw();
    const drawn = block()?.outerHTML;
    expect(drawn).toBeDefined();
    await switchTo(popover, card, 'To-do');
    expect(block()).toBeNull();
    await redraw();
    expect(block()).toBeNull();
    expect(listOf(root).chosen).toBe(CHORES);
    expect(dueWords(root)).toBe('Tomorrow, 10:15');
    await switchTo(popover, card, 'Event');
    expect(block()?.outerHTML).toBe(drawn);
    // An add from Grid leaves what + opens on as it was.
    last().dialogParams.shared!.added('todo');
    expect(stored()).toBeNull();
  });

  /** Draws from one hour to another, a finger once held and a mouse at once. */
  async function draw(
    { card, plane }: Awaited<ReturnType<typeof grid>>,
    from: number,
    to: number,
    { x = X[BEN], type = 'touch' } = {},
  ) {
    pointer(plane, 'pointerdown', x, Y(from), type);
    if (type === 'touch') vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 1);
    if (to !== from) pointer(plane, 'pointermove', x, Y(to), type);
    pointer(plane, 'pointerup', x, Y(to), type);
    await settle([card]);
  }
  /** 13:00 to 16:15 on the second day: a length holds the quarter hour it ends in. */
  const DRAWN = {
    start: new Date('2026-11-21T13:00:00Z'),
    end: new Date('2026-11-21T16:15:00Z'),
  };

  it('adds what a tap would where a finger is held and lifted in place', async () => {
    const ha = home();
    await draw(await grid(ha), 12, 12);
    expect(requests).toHaveLength(1);
    expect(last().dialogParams.shared?.mode).toBe('event');
  });

  it('offers a to-do due where a drawn length starts, and keeps the length for the event', async () => {
    for (const type of ['touch', 'mouse']) {
      for (const [from, to] of [
        [13, 16],
        [16, 13],
      ]) {
        const ha = home();
        const drawn = await grid(ha);
        const { card } = drawn;
        await draw(drawn, from, to, { type });
        const span = { allDay: false, ...DRAWN };
        expect(last().dialogParams).toMatchObject({ calendarId: BEN, times: span });
        const popover = await shown(card, ha);
        const root = popover.shadowRoot!;
        expect(modes(root)).toEqual([
          ['Event', 'true'],
          ['To-do', 'false'],
        ]);
        const words = () => text(root.querySelector('.time'));
        const block = () => text(card.shadowRoot!.querySelector('.grid-new-event'));
        const event = { words: words(), block: block() };
        expect(event.block).toContain('13:00 - 16:15');

        await switchTo(popover, card, 'To-do');
        expect(block()).toBeUndefined();
        expect(listOf(root).chosen).toBe(CHORES);
        expect(dueWords(root)).toBe('Tomorrow, 13:00');
        // What the to-do half alone holds: its time, and a list that keeps none.
        dueRow(root)!.click();
        await settle([popover, card]);
        const time = root.querySelector<HTMLInputElement>('.todo-due input[type="time"]')!;
        time.value = '08:30';
        time.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
        choose(root, '.cell.calendar', GROCERIES);
        await settle([popover, card]);

        await switchTo(popover, card, 'Event');
        expect({ words: words(), block: block() }).toEqual(event);
        // An add from Grid leaves what + opens on as it was.
        last().dialogParams.shared!.added('todo');
        expect(stored()).toBeNull();
        document.body.replaceChildren();
      }
    }
  });

  it('dates the to-do to the day alone on a list that keeps no times', async () => {
    const ha = home();
    const drawn = await grid(ha, { todo_lists: [...HOUSEHOLD].reverse() });
    await draw(drawn, 13, 16);
    const popover = await shown(drawn.card, ha);
    await switchTo(popover, drawn.card, 'To-do');
    expect(listOf(popover.shadowRoot!).chosen).toBe(GROCERIES);
    expect(dueWords(popover.shadowRoot!)).toBe('Tomorrow');
  });

  it('opens on Event for a length drawn in a list’s own lane, its to-do on that lane’s list', async () => {
    const ha = home();
    // Groceries is the card's first list, and Chores has the lane.
    const drawn = await grid(ha, { todo_lists: [GROCERIES, HOUSEHOLD[0]] });
    await draw(drawn, 13, 16, { x: X.Household });
    expect(last().dialogParams.shared?.mode).toBe('event');
    expect(last().dialogParams.times).toMatchObject(DRAWN);
    const popover = await shown(drawn.card, ha);
    await switchTo(popover, drawn.card, 'To-do');
    expect(listOf(popover.shadowRoot!).chosen).toBe(CHORES);
    expect(dueWords(popover.shadowRoot!)).toBe('Tomorrow, 13:00');
  });

  it('draws an event alone where the card has no list, or none that takes a to-do', async () => {
    for (const todo_lists of [undefined, [{ entity: NOTES, lane: 'Household' }]]) {
      const drawn = await grid(home(), { todo_lists });
      await draw(drawn, 13, 16);
      expect(last().dialogParams.times).toMatchObject(DRAWN);
      expect(last().dialogParams.shared).toBeUndefined();
      document.body.replaceChildren();
    }
  });

  it('draws nothing where no calendar takes a new event', async () => {
    const at = home(false);
    const { card, plane } = await grid(at);
    pointer(plane, 'pointerdown', X[BEN], Y(12), 'touch');
    vi.advanceTimersByTime(Constants.TIMING.HOLD_THRESHOLD + 1);
    await settle([card]);
    expect(card.shadowRoot!.querySelector('.grid-new-event')).toBeNull();
    pointer(plane, 'pointerup', X[BEN], Y(12), 'touch');
    await settle([card]);
  });

  it('reads the slices right to left', async () => {
    const at = home();
    const { card, plane } = await grid(at, {}, true);
    // Right to left, Household's slice is the leftmost, where Anna's is left to right.
    await tap(card, plane, X[ANNA], Y(10, 20));
    expect(last().dialogParams.shared?.mode).toBe('todo');
    await tap(card, plane, X.Household, Y(12));
    expect(last().dialogParams.calendarId).toBe(ANNA);
    expect(last().dialogParams.shared?.mode).toBe('event');
  });
});

describe('the list a lane’s press adds to', () => {
  const list = (id: string, add = true) => ({ id, can: { add }, keeps: { date: false } });
  const model = { lists: [list(CHORES), list(GROCERIES), list(NOTES, false)] } as unknown as Model;

  it('is the lane’s first that takes a to-do and the filter shows, never another list', () => {
    expect(laneList(model, [NOTES, GROCERIES, CHORES], new Set())).toBe(GROCERIES);
    expect(laneList(model, [GROCERIES, CHORES], new Set([GROCERIES]))).toBe(CHORES);
    // Never a list the filter hides (backlog item 670).
    expect(laneList(model, [GROCERIES], new Set([GROCERIES]))).toBeUndefined();
    expect(laneList(model, [NOTES, 'todo.elsewhere'], new Set())).toBeUndefined();
  });

  it('is, on the calendar, the first the filter shows, and none where it hides every one (670)', () => {
    expect(calendarList(model, new Set([CHORES]))).toBe(GROCERIES);
    expect(calendarList(model, new Set([CHORES, GROCERIES]))).toBeUndefined();
  });
});

describe.each([
  ['list', { view: 'agenda', agenda: { mode: 'list' } }],
  ['column', { view: 'agenda', agenda: { mode: 'day_cards' } }],
  ['grid', { view: 'time_grid', scroll: 'off', time_grid: { mode: 'days' } }],
] as const)('a lane whose only calendar the viewer may not see, in %s', (view, layout) => {
  /** Anna holds a list in Ben's lane, whose calendar the other user sees alone. */
  const card = (anna: object, more: object[] = []) => ({
    ...layout,
    config_version: 8,
    lanes: true,
    days_to_show: 2,
    show_empty_days: true,
    profiles: [
      {
        id: 'ben',
        name: 'Ben',
        calendars: [BEN],
        visibility: [{ condition: 'user', users: ['u-ben'] }],
      },
      { id: 'mia', name: 'Mia', calendars: [ANNA] },
      { id: 'anna', name: 'Anna', todo_lists: [CHORES], ...anna },
      ...more,
    ],
  });
  const names = (on: Card) => [
    ...new Set(
      [...on.shadowRoot!.querySelectorAll('.lane-header .lane-name')].map((name) => text(name)),
    ),
  ];
  const drawn = (on: Card) => text(on.shadowRoot!.querySelector('.content-container')) ?? '';
  const counted = (on: Card) =>
    ViewConfig.laneFit((on as unknown as { _fitConfig: Types.Config })._fitConfig, view)?.count;

  it('stays for the lists of a profile they do see, which the width counts', async () => {
    const at = home();
    const on = await mount(card({ lane: 'ben' }), at);
    at.fake.push(CHORES, [pushed('due', 'Water plants', { due: '2026-11-21' })]);
    await settle([on]);
    expect(names(on)).toEqual(['Mia', 'Anna']);
    expect(drawn(on)).toContain('Water plants');
    expect(counted(on)).toBe(2);

    // Ben's calendar shown, the lane is his, where it was.
    on.hass = { ...at.hass, user: { id: 'u-ben' } } as unknown as Types.Hass;
    await settle([on]);
    expect(names(on)).toEqual(['Ben', 'Mia']);
    expect(drawn(on)).toContain('Water plants');
    expect(counted(on)).toBe(2);
    on.hass = { ...at.hass } as unknown as Types.Hass;
    await settle([on]);
    expect(names(on)).toEqual(['Mia', 'Anna']);
    expect(drawn(on)).toContain('Water plants');
  });

  it('goes where they see no list of it either', async () => {
    const at = home();
    const visibility = [{ condition: 'user', users: ['u-ben'] }];
    const on = await mount(card({ lane: 'ben', visibility }), at);
    at.fake.push(CHORES, [pushed('due', 'Water plants', { due: '2026-11-21' })]);
    await settle([on]);
    expect(names(on)).not.toContain('Anna');
    expect(names(on)).not.toContain('Ben');
    expect(drawn(on)).not.toContain('Water plants');
  });
});
