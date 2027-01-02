/**
 * Dragging a to-do on Grid to another due date (backlog item 1129): one with a time by quarter hours
 * and days, one without by days alone, by the press that drags an event; which ones can be picked up;
 * and the one write a drop sends, drawn at once and put back where Home Assistant refuses it. With
 * the real `todos.js` behind the card's own loader; only Home Assistant and the layout
 * (`layOutGrid`, a pixel a minute from 07:00, days 150 px wide from x = 60) are fakes.
 *
 * Wednesday, June 17, 2026, 10:00 UTC. Every name is invented.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { layOutGrid, setPlaneHeight } from './helpers/grid-geometry';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { CONFIRM_TIMEOUT } from '../src/todos/ops';
import * as EventUtils from '../src/utils/events';
import * as Loader from '../src/utils/todos-loader';
import '../src/calendar-card-pro';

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
  hass?: Types.Hass;
  editMode?: boolean;
  updateComplete: Promise<unknown>;
  setConfig(config: Record<string, unknown>): void;
};
type Toast = { message: string; action?: { text: string; action(): void } };
type Point = [x: number, y: number];

const PARCEL = pushed('parcel', 'Pick up the parcel', { due: '2026-06-18T14:10:00+00:00' });
const PLANTS = pushed('plants', 'Water the plants', { due: '2026-06-17' });
const BIKE = pushed('bike', 'Bring the bike in', { due: '2026-06-17', status: 'completed' });

let recorder: Recorder;
let unlayOut: () => void;
let fake: ReturnType<typeof fakeTodoHass>;
let card: Card;
let toasts: Toast[];
let dialogs: number;

interface Setup {
  /** The list's feature bits. */
  features?: number;
  config?: Record<string, unknown>;
  /** To-dos beside the three. */
  more?: unknown[];
  /** Lists beside Chores. */
  lists?: string[];
  events?: unknown[];
}

async function mount({
  features = 127,
  config = {},
  more = [],
  lists = [],
  events = [],
}: Setup = {}): Promise<void> {
  fake = fakeTodoHass({
    lists: {
      [CHORES]: {
        state: '2',
        attributes: { supported_features: features, friendly_name: 'Chores' },
      },
      ...Object.fromEntries(
        lists.map((id) => [id, { state: '1', attributes: { supported_features: 127 } }]),
      ),
    },
  });
  card = document.createElement('calendar-card-pro-dev') as unknown as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro',
    entities: [ANNA],
    todo_lists: [CHORES],
    view: 'grid',
    start_date: '2026-06-17',
    days_to_show: 4,
    show_empty_days: true,
    todos: { sidebar: 'closed', show_completed: true },
    // Seven to ten as they fit, in place of a whole day that scrolls.
    scroll: 'off',
    ...config,
  });
  card.hass = {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: {
        entity_id: ANNA,
        state: 'off',
        attributes: { friendly_name: 'Anna', supported_features: 7 },
        last_changed: '2026-06-17T08:00:00Z',
      },
    },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callApi: () => Promise.resolve(events),
  } as unknown as Types.Hass;
  toasts = [];
  dialogs = 0;
  card.addEventListener('hass-notification', (ev) =>
    toasts.push((ev as Event & { detail: Toast }).detail),
  );
  card.addEventListener('show-dialog', () => (dialogs += 1));
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, 1200);
  await play(Constants.TIMING.WIDTH_SETTLE_DELAY + 50);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
  fake.push(CHORES, [PARCEL, PLANTS, BIKE, ...more]);
  await play();
}

async function play(ms = 300): Promise<void> {
  for (let step = 0; step < ms; step += 50) {
    vi.advanceTimersByTime(50);
    await settle([card], 1);
  }
  await settle([card]);
}

const all = (selector: string) => [...card.shadowRoot!.querySelectorAll<HTMLElement>(selector)];
const text = (element: Element) => (element.textContent ?? '').replace(/\s+/g, ' ').trim();
/** The to-do a drag draws, if any. */
const carried = () => all('.grid-new-event .todo-cal')[0];
/** What the stylesheet draws after the title of what a drag carries: when it would be due. */
const says = () =>
  all('.grid-new-event[data-lifted]')[0]?.style.getPropertyValue(
    '--calendar-card-grid-carried-time',
  );
/** A to-do's own pill or marker, never the one a drag draws. */
const own = (title: string) =>
  all('.todo-grid-pill, .todo-grid-marker').find(
    (each) => text(each).includes(title) && !each.closest('.grid-new-event'),
  )!;
/** Where Grid has a to-do: its day's place, and the minute its marker stands at. */
const placeOf = (title: string) => {
  const found = own(title);
  const day = found.closest<HTMLElement>('.todo-grid-day');
  return day
    ? { day: Number(day.dataset.column), minute: Math.floor(topOf(found) - 100 + 420) }
    : { day: Number(found.style.gridColumn) - 2 };
};
const topOf = (element: Element) => element.getBoundingClientRect().top;
const X = (day: number) => 135 + day * 150;
const Y = (hour: number, minute = 0) => 100 + (hour - 7) * 60 + minute;
const haCard = () => card.shadowRoot!.querySelector('ha-card')!;

function point(target: Element, type: string, [x, y]: Point, pointerType = 'touch'): void {
  target.dispatchEvent(
    Object.assign(new Event(type, { bubbles: true, composed: true, cancelable: true }), {
      pointerId: 1,
      button: 0,
      isPrimary: true,
      pointerType,
      clientX: x,
      clientY: y,
    }),
  );
}

/** The click a browser derives from a press, at what it aims it. */
function click(target: Element): void {
  target.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
}

/** Holds a to-do with a finger until it lifts, and carries it. */
async function lift(title: string, from: Point, to: Point): Promise<void> {
  point(own(title), 'pointerdown', from);
  await play(Constants.TIMING.HOLD_THRESHOLD + 50);
  point(haCard(), 'pointermove', to);
  await settle([card]);
}

async function letGo(at: Point): Promise<void> {
  point(haCard(), 'pointerup', at);
  click(haCard());
  await settle([card]);
}

/** Each write, as the service data it went with. */
const sent = () => fake.calls.map((call) => call.message.service_data);
const messages = () => toasts.map((each) => each.message);

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-17T10:00:00Z'));
  localStorage.clear();
  EventUtils.clearPageStore();
  recorder = new Recorder();
  recorder.install();
  unlayOut = layOutGrid();
  setPlaneHeight(900);
});

afterEach(() => {
  document.body.replaceChildren();
  unlayOut();
  recorder.uninstall();
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe('a to-do with a time', () => {
  it('is carried by quarter hours and days, saved where it is let go, and put back by Undo', async () => {
    await mount();
    await lift('parcel', [X(1), Y(14, 15)], [X(2), Y(15, 2)]);
    expect(text(carried())).toBe('Pick up the parcel');
    expect(says()).toBe('"14:55"');
    expect(all('.grid-day-plane').findIndex((plane) => plane.contains(carried()))).toBe(2);
    expect(own('parcel').getAttribute('data-move-origin')).toBe('lifted');
    expect(sent()).toEqual([]);

    await letGo([X(2), Y(15, 2)]);
    // Its due date alone, so what else changed meanwhile is kept, and drawn there before any answer.
    expect(sent()).toEqual([{ item: 'parcel', due_datetime: '2026-06-19T14:55:00+00:00' }]);
    expect(carried()).toBeUndefined();
    expect(placeOf('parcel')).toMatchObject({ day: 2, minute: 14 * 60 + 56 });
    expect(own('parcel').hasAttribute('data-move-origin')).toBe(false);
    expect([toasts, dialogs]).toEqual([[], 0]);

    fake.calls[0].resolve();
    fake.push(CHORES, [{ ...PARCEL, due: '2026-06-19T14:55:00+00:00' }, PLANTS, BIKE]);
    await play();
    expect(messages()).toEqual(['Moved to Fri 14:55']);
    expect(toasts[0].action!.text).toBe('Undo');
    toasts[0].action!.action();
    await play();
    expect(sent()[1]).toEqual({ item: 'parcel', due_datetime: '2026-06-18T14:10:00+00:00' });
    expect(placeOf('parcel').day).toBe(1);
  });

  it('waits with Undo until its list has shown the drop, which holds it until then', async () => {
    await mount();
    await lift('parcel', [X(1), Y(14, 15)], [X(2), Y(14, 15)]);
    await letGo([X(2), Y(14, 15)]);
    fake.calls[0].resolve();
    await play();
    toasts[0].action!.action();
    await play();
    expect(sent()).toHaveLength(1);
    fake.push(CHORES, [{ ...PARCEL, due: '2026-06-19T14:10:00+00:00' }, PLANTS, BIKE]);
    await play();
    expect(sent()[1]).toEqual({ item: 'parcel', due_datetime: '2026-06-18T14:10:00+00:00' });
    expect(messages()).toEqual(['Moved to Fri 14:10']);
  });

  it('stays in the hours drawn, wherever in it the finger took it', async () => {
    await mount();
    await lift('parcel', [X(1), Y(14, 30)], [X(1), Y(7)]);
    expect(says()).toBe('"7:10"');
    point(haCard(), 'pointermove', [X(1), Y(14, 30)]);
    await letGo([X(1), Y(14, 30)]);
    await lift('parcel', [X(1), Y(14)], [X(1), Y(21, 59)]);
    expect(says()).toBe('\"21:55\"');
    await letGo([X(1), Y(21, 59)]);
    expect(sent()).toEqual([{ item: 'parcel', due_datetime: '2026-06-18T21:55:00+00:00' }]);
  });

  it('stays under the finger where the days lose their last to-do meanwhile', async () => {
    await mount();
    await lift('parcel', [X(1), Y(14, 15)], [X(2), Y(14, 15)]);
    fake.push(CHORES, []);
    await play();
    expect(text(carried())).toBe('Pick up the parcel');
    expect(says()).toBe('"14:10"');
  });

  it('is dragged by a mouse at once, but not by its ring, which checks it off', async () => {
    await mount();
    const ring = own('parcel').querySelector('.todo-line-ring')!;
    const box = { left: X(1) - 70, right: X(1) - 58, top: 0, bottom: 900 } as DOMRect;
    // Its own, not a spy: the prototype's is the layout's, which a spy here would replace.
    (ring as HTMLElement).getBoundingClientRect = () => box;
    point(own('parcel'), 'pointerdown', [X(1) - 64, Y(14, 15)], 'mouse');
    point(haCard(), 'pointermove', [X(1), Y(16)], 'mouse');
    await settle([card]);
    expect(carried()).toBeUndefined();
    point(haCard(), 'pointerup', [X(1), Y(16)], 'mouse');

    point(own('parcel'), 'pointerdown', [X(1), Y(14, 15)], 'mouse');
    point(haCard(), 'pointermove', [X(1), Y(16, 15)], 'mouse');
    await settle([card]);
    expect(says()).toBe('"16:10"');
    await letGo([X(1), Y(16, 15)]);
    expect(sent()).toEqual([{ item: 'parcel', due_datetime: '2026-06-18T16:10:00+00:00' }]);
  });

  it('keeps the press when the card takes the contact from it, as a real touch has it do', async () => {
    await mount();
    haCard().setPointerCapture = () => {};
    await lift('parcel', [X(1), Y(14, 15)], [X(2), Y(15)]);
    point(own('parcel'), 'lostpointercapture', [X(2), Y(15)]);
    expect(carried()).toBeDefined();
    point(haCard(), 'lostpointercapture', [X(2), Y(15)]);
    expect(carried()).toBeUndefined();
  });

  it('is not lifted by a finger beside it, which a browser hands to it', async () => {
    await mount();
    const root = card.shadowRoot!;
    root.elementFromPoint = () => all('.grid-day-body')[1];
    await lift('parcel', [X(1), Y(14, 5)], [X(2), Y(15)]);
    expect(carried()).toBeUndefined();
    await letGo([X(2), Y(15)]);
    root.elementFromPoint = () => own('parcel').querySelector('.todo-grid-title');
    await lift('parcel', [X(1), Y(14, 15)], [X(2), Y(15)]);
    expect(carried()).toBeDefined();
  });

  it('opens its details where it is held and let go in place, once', async () => {
    await mount();
    await lift('parcel', [X(1), Y(14, 15)], [X(1), Y(14, 17)]);
    point(haCard(), 'pointerup', [X(1), Y(14, 17)]);
    click(own('parcel'));
    await settle([card]);
    expect([dialogs, sent()]).toEqual([1, []]);
  });

  it('goes back on Escape and where it is let go where it was, saving nothing', async () => {
    await mount();
    await lift('parcel', [X(1), Y(14, 15)], [X(3), Y(9)]);
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', cancelable: true }));
    await settle([card]);
    expect(carried()).toBeUndefined();
    await letGo([X(3), Y(9)]);
    await lift('parcel', [X(1), Y(14, 15)], [X(3), Y(9)]);
    expect(carried()).toBeDefined();
    point(haCard(), 'pointermove', [X(1), Y(14, 15)]);
    await letGo([X(1), Y(14, 15)]);
    expect([dialogs, sent(), toasts]).toEqual([0, [], []]);
  });

  it('is put back where Home Assistant refuses it, and says why', async () => {
    await mount();
    const before = placeOf('parcel');
    await lift('parcel', [X(1), Y(14, 15)], [X(1), Y(17)]);
    await letGo([X(1), Y(17)]);
    expect(placeOf('parcel')).not.toEqual(before);
    fake.calls[0].reject({ code: 'home_assistant_error', message: 'The list is full' });
    await play();
    expect(placeOf('parcel')).toEqual(before);
    expect(messages()).toEqual(['Pick up the parcel: Not saved: The list is full']);
  });

  it('says so where its list never shows what Home Assistant took', async () => {
    await mount();
    const before = placeOf('parcel');
    await lift('parcel', [X(1), Y(14, 15)], [X(1), Y(17)]);
    await letGo([X(1), Y(17)]);
    fake.calls[0].resolve();
    await play(CONFIRM_TIMEOUT + 100);
    expect(messages()).toEqual(['Moved to 16:55', 'Pick up the parcel: Not confirmed yet']);
    expect(placeOf('parcel')).toEqual(before);
  });

  it.each([
    ['its due date was changed', { due: '2026-06-18T15:10:00+00:00' }],
    ['it was checked off', { status: 'completed' }],
  ])('sends nothing where %s elsewhere while it was carried', async (_what, change) => {
    await mount();
    await lift('parcel', [X(1), Y(14, 15)], [X(1), Y(17)]);
    fake.push(CHORES, [{ ...PARCEL, ...change }, PLANTS, BIKE]);
    await settle([card]);
    await letGo([X(1), Y(17)]);
    expect(sent()).toEqual([]);
    expect(messages()).toEqual([
      'Pick up the parcel: Not saved: It was changed somewhere else in the meantime.',
    ]);
  });
});

it('sends nothing where its list stopped allowing it while it was carried', async () => {
  for (const features of [127 & ~4, 127 & ~32]) {
    await mount();
    await lift('parcel', [X(1), Y(14, 15)], [X(1), Y(17)]);
    const list = card.hass!.states[CHORES];
    const attributes = { ...list.attributes, supported_features: features };
    card.hass = {
      ...card.hass!,
      states: { ...card.hass!.states, [CHORES]: { ...list, attributes } },
    } as Types.Hass;
    await settle([card]);
    await letGo([X(1), Y(17)]);
    expect(sent()).toEqual([]);
    expect(messages()).toHaveLength(1);
    card.remove();
  }
});

describe('a to-do without a time', () => {
  it('goes to the day it is let go over, the hours too, and gets no time', async () => {
    await mount();
    await lift('plants', [X(0), 80], [X(3), Y(12)]);
    expect(carried().closest('.grid-allday-band')).not.toBeNull();
    expect(carried().style.gridColumn).toBe('5');
    // In the row it came from, so the band is as tall as it was.
    expect(carried().style.gridRow).toBe(own('plants').style.gridRow);
    await letGo([X(3), Y(12)]);
    expect(sent()).toEqual([{ item: 'plants', due_date: '2026-06-20' }]);
    expect(placeOf('plants')).toEqual({ day: 3 });
    fake.calls[0].resolve();
    await play();
    expect(messages()).toEqual(['Moved to Saturday']);
  });

  it('carried down its own day stays there and opens nothing, which a slip of the finger still does', async () => {
    await mount();
    await lift('plants', [X(0), 80], [X(0), Y(12)]);
    expect(carried()).toBeDefined();
    await letGo([X(0), Y(12)]);
    expect([dialogs, sent(), toasts]).toEqual([0, [], []]);
    await lift('plants', [X(0), 80], [X(0), 84]);
    await letGo([X(0), 84]);
    expect([dialogs, sent()]).toEqual([1, []]);
  });
});

describe('hours that move under a to-do', () => {
  it('end the drag of one with a time, and not of one that goes by its day', async () => {
    await mount();
    await lift('parcel', [X(1), Y(14, 15)], [X(2), Y(15)]);
    setPlaneHeight(800);
    point(haCard(), 'pointermove', [X(3), Y(15)]);
    await settle([card]);
    expect(carried()).toBeUndefined();
    await letGo([X(3), Y(15)]);

    await lift('plants', [X(0), 80], [X(2), Y(12)]);
    setPlaneHeight(700);
    point(haCard(), 'pointermove', [X(3), Y(12)]);
    await settle([card]);
    expect(carried()).toBeDefined();
    await letGo([X(3), Y(12)]);
    expect(sent()).toEqual([{ item: 'plants', due_date: '2026-06-20' }]);
  });
});

describe('among lanes', () => {
  const BEN = 'todo.ben';
  const HOME = 'todo.home';
  const LANES = {
    entities: undefined,
    todo_lists: undefined,
    config_version: 8,
    view: 'time_grid',
    days_to_show: 1,
    start_date: '2026-06-18',
    lanes: true,
    profiles: [
      { id: 'anna', name: 'Anna', calendars: [ANNA], todo_lists: [CHORES] },
      { id: 'ben', name: 'Ben', todo_lists: [BEN] },
      { id: 'home', name: 'Home', lane: false, todo_lists: [HOME] },
    ],
  };
  const lanes = async (events: unknown[] = []) => {
    const due = '2026-06-18';
    await mount({ config: LANES, lists: [BEN, HOME], events });
    fake.push(CHORES, [PARCEL]);
    fake.push(BEN, [pushed('books', 'Return the books', { due })]);
    fake.push(HOME, [
      pushed('bins', 'Take the bins out', { due }),
      pushed('stamps', 'Buy stamps', { due: `${due}T12:10:00+00:00` }),
    ]);
    await play();
  };

  it('of one day, is carried in its own, or across them all where its list has none', async () => {
    await lanes();
    const where = () => [carried().style.gridColumn, carried().style.gridRow];
    for (const [title, column] of [
      ['books', '2'],
      ['bins', '1 / span 2'],
    ]) {
      await lift(title, [X(0), 80], [X(0), Y(12)]);
      expect(where(), title).toEqual([column, own(title).style.gridRow]);
      expect(carried().closest('.grid-band-lanes'), title).not.toBeNull();
      await letGo([X(0), Y(12)]);
    }
    await lift('parcel', [X(0), Y(14, 15)], [X(0), Y(15, 15)]);
    const at = carried().closest<HTMLElement>('.todo-grid-at')!;
    expect(at.classList.contains('todo-grid-across')).toBe(false);
    expect(at.style.width).toBe(own('parcel').closest<HTMLElement>('.todo-grid-at')!.style.width);
  });

  it('keeps its time over the all-day band it stands in, and takes an hour it is brought to', async () => {
    const hour = (at: number) => `2026-06-18T${String(at).padStart(2, '0')}:00:00+00:00`;
    await lanes([
      { summary: 'Office', uid: 'o', start: { dateTime: hour(8) }, end: { dateTime: hour(20) } },
    ]);
    expect(own('stamps').matches('.todo-grid-pill')).toBe(true);
    await lift('stamps', [X(0), 80], [X(0), 90]);
    expect([text(carried()).includes('Buy stamps'), says()]).toEqual([true, '"12:10"']);
    expect(carried().closest('.todo-grid-across')).not.toBeNull();
    point(haCard(), 'pointermove', [X(0), Y(17)]);
    await settle([card]);
    expect(says()).toBe('"16:55"');
    point(haCard(), 'pointermove', [X(0), 90]);
    await settle([card]);
    expect([text(carried()).includes('Buy stamps'), says()]).toEqual([true, '"12:10"']);
    await letGo([X(0), 90]);
    expect([dialogs, sent()]).toEqual([0, []]);
    // Nor does one that never left the band open its details, unless it stayed put.
    for (const [down, opened] of [
      [15, 0],
      [2, 1],
    ]) {
      await lift('stamps', [X(0), 80], [X(0), 80 + down]);
      await letGo([X(0), 80 + down]);
      expect([dialogs, sent()]).toEqual([opened, []]);
    }
  });

  it.each([
    ['over', 12.5, 1],
    ['clear of', 11, 0],
  ])('lies under an event moved %s it in any of them', async (_where, hour, over) => {
    const at = Y(hour);
    await lanes([
      {
        summary: 'Piano',
        uid: 'p',
        start: { dateTime: '2026-06-18T09:00:00+00:00' },
        end: { dateTime: '2026-06-18T10:00:00+00:00' },
      },
    ]);
    const raised = () => all('.grid-new-event .grid-event-raised').length;
    const piano = all('.grid-event').find((each) => text(each).includes('Piano'))!;
    point(piano, 'pointerdown', [X(0), Y(9, 30)]);
    await play(Constants.TIMING.HOLD_THRESHOLD + 50);
    // While it is held, whatever is under it; once it is let go, over the to-do alone.
    point(haCard(), 'pointermove', [X(0), Y(11)]);
    await settle([card]);
    expect([all('.grid-new-event').length, raised()]).toEqual([1, 1]);
    point(haCard(), 'pointermove', [X(0), at]);
    card.hass!.callWS = (() => new Promise(() => {})) as never;
    await letGo([X(0), at]);
    (card as unknown as { requestUpdate(): void }).requestUpdate();
    await settle([card]);
    expect([all('.grid-new-event').length, raised()]).toEqual([1, over]);
  });
});

it('takes its Undo back once the card may not change it any more', async () => {
  await mount();
  await lift('parcel', [X(1), Y(14, 15)], [X(1), Y(17)]);
  await letGo([X(1), Y(17)]);
  fake.calls[0].resolve();
  fake.push(CHORES, [{ ...PARCEL, due: '2026-06-18T16:55:00+00:00' }, PLANTS, BIKE]);
  await play();
  const { attributes } = card.hass!.states[CHORES];
  const may = async (features: number) => {
    const list = { ...card.hass!.states[CHORES] };
    list.attributes = { ...attributes, supported_features: features };
    card.hass = { ...card.hass!, states: { ...card.hass!.states, [CHORES]: list } } as Types.Hass;
    await settle([card]);
  };
  await may(127 & ~4);
  toasts[0].action!.action();
  await play();
  expect([sent().length, messages()]).toEqual([1, ['Moved to 16:55']]);
  await may(127);
  toasts[0].action!.action();
  await play();
  expect(sent()).toHaveLength(2);
});

it('drags one that shares its time with another, which stays', async () => {
  await mount({ more: [pushed('stamps', 'Buy stamps', { due: '2026-06-18T14:15:00+00:00' })] });
  await lift('parcel', [X(1), Y(14, 15)], [X(2), Y(16)]);
  expect(carried()).toBeDefined();
  await letGo([X(2), Y(16)]);
  expect(sent()).toHaveLength(1);
  expect(sent()[0]).toMatchObject({ item: 'parcel' });
});

describe('a to-do that stays put', () => {
  const cases: Array<[why: string, title: string, setup: Setup]> = [
    ['its list takes no changes', 'parcel', { features: 127 & ~4 }],
    ['its list takes no times', 'parcel', { features: 127 & ~32 }],
    ['its list takes no dates alone', 'plants', { features: 127 & ~16 }],
    ['the card is locked', 'parcel', { config: { todos: { allow_edit: false } } }],
    ['it is checked off', 'bike', {}],
    [
      'it is the overdue entry',
      '1 overdue',
      { more: [pushed('books', 'Return the books', { due: '2026-06-15' })] },
    ],
  ];
  it.each(cases)('where %s', async (_why, title, setup) => {
    await mount(setup);
    expect(own(title)).toBeDefined();
    await lift(title, [X(1), Y(14, 15)], [X(2), Y(16)]);
    expect(carried()).toBeUndefined();
    await letGo([X(2), Y(16)]);
    expect([sent(), toasts]).toEqual([[], []]);
  });

  it('while the card is being edited', async () => {
    await mount();
    card.editMode = true;
    await settle([card]);
    await lift('parcel', [X(1), Y(14, 15)], [X(2), Y(16)]);
    expect(carried()).toBeUndefined();
  });

  it('while an earlier drop of it is being saved', async () => {
    await mount();
    await lift('parcel', [X(1), Y(14, 15)], [X(2), Y(16)]);
    await letGo([X(2), Y(16)]);
    await lift('parcel', [X(2), Y(16)], [X(3), Y(16)]);
    expect(carried()).toBeUndefined();
    await letGo([X(3), Y(16)]);
    expect(sent()).toHaveLength(1);
  });
});
