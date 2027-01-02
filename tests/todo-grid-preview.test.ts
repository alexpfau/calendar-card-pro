/**
 * The to-do an open add form is adding, shown on Grid (backlog item 930): the form's to-do half has
 * one there as its event half has its block, drawn as Grid will draw the to-do once it is added,
 * following every field, gone with the form, and handed over to the real one with neither a gap nor
 * a double. With the real `todos.js` behind the card's own loader; only Home Assistant and the
 * layout (`layOutGrid`) are fakes.
 *
 * Wednesday, June 17, 2026, 10:00 UTC. Every name is invented.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { choose } from './helpers/choice';
import { pressDaySpace } from './helpers/day-space';
import { pickEventDate } from './helpers/event-date-picker';
import { layOutGrid, setPlaneHeight } from './helpers/grid-geometry';
import { pickTime } from './helpers/time-picker';
import { dueRow } from './helpers/todo-due';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { withoutComments } from './helpers/without-comments';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import type * as PopoverModel from '../src/interaction/popover-model';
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
const ERRANDS = 'todo.errands';
const DATES = 'todo.dates';

type Hit = { timestamp: number; minute?: number; allDay?: boolean; lane?: string };
type Drawn = HTMLElement & {
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};
type Card = Drawn & {
  setConfig(config: Record<string, unknown>): void;
  _runDayPress(press: 'add', hit: Hit | undefined): void;
};
type Popover = Drawn & { showDialog(params: unknown): void };

/** Chores and Errands keep times; Dates keeps days alone. */
const LISTS = {
  [CHORES]: { state: '1', attributes: { supported_features: 127, friendly_name: 'Chores' } },
  [ERRANDS]: { state: '0', attributes: { supported_features: 127, friendly_name: 'Errands' } },
  [DATES]: { state: '0', attributes: { supported_features: 31, friendly_name: 'Dates' } },
};

function home(writable: boolean) {
  const fake = fakeTodoHass({ lists: LISTS });
  const hass = {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: {
        entity_id: ANNA,
        state: 'off',
        attributes: { friendly_name: 'Anna', ...(writable && { supported_features: 7 }) },
        last_changed: '2026-06-17T08:00:00Z',
      },
    },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callApi: () => Promise.resolve(structuredClone(saved)),
    callService: () => {},
    callWS: fake.hass.connection!.sendMessagePromise,
  } as unknown as Types.Hass;
  return { fake, hass };
}

/** An event of Anna's on Thursday. */
const SWIMMING = {
  summary: 'Swimming',
  start: { dateTime: '2026-06-18T09:00:00Z' },
  end: { dateTime: '2026-06-18T10:00:00Z' },
};

/** Anna's events. */
let saved: unknown[] = [];
let recorder: Recorder;
let at: ReturnType<typeof home>;
let card: Card;
let popover: Popover | undefined;
let unlayOut: () => void;

const shown = () => [card, popover].filter((each) => each !== undefined);

const CONFIG = {
  type: 'custom:calendar-card-pro',
  entities: [ANNA],
  todo_lists: [CHORES, { entity: ERRANDS, color: '#00897b' }, DATES],
  view: 'grid',
  scroll: 'off',
  start_date: '2026-06-15',
  days_to_show: 5,
  day_tap_action: { action: 'add-event' },
  toolbar: { show: true },
  todos: { sidebar: 'closed' },
};

async function mount(config: Record<string, unknown> = {}, writable = true): Promise<void> {
  at = home(writable);
  card = document.createElement('calendar-card-pro-dev') as unknown as Card;
  card.setConfig({ ...CONFIG, ...config });
  card.hass = at.hass;
  // As Home Assistant shows a dialog: one element, reused.
  card.addEventListener('show-dialog', (ev) => {
    const { dialogTag, dialogParams } = (
      ev as Event & { detail: { dialogTag: string; dialogParams: PopoverModel.PopoverParams } }
    ).detail;
    const fresh = !popover;
    popover ??= document.createElement(dialogTag) as Popover;
    popover.hass = at.hass;
    popover.showDialog(dialogParams);
    if (fresh) document.body.appendChild(popover);
  });
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, 1200);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
  for (const list of new Set(at.fake.subscriptions.map(({ listId }) => listId))) {
    at.fake.push(list, []);
  }
  await play();
}

/** Lets the card's and the form's timers run, a step at a time. */
async function play(ms = 300): Promise<void> {
  for (let step = 0; step < ms; step += 50) {
    vi.advanceTimersByTime(50);
    await settle(shown(), 1);
  }
  await settle(shown());
}

/** A press on a day of June, at an hour or on its all-day band. */
async function press(date: number, hour?: number, lane?: string): Promise<void> {
  card._runDayPress('add', {
    timestamp: Date.UTC(2026, 5, date),
    ...(hour === undefined ? { allDay: true } : { minute: hour * 60 }),
    ...(lane !== undefined && { lane }),
  });
  await play();
}

const inForm = <T extends HTMLElement>(selector: string) =>
  popover!.shadowRoot!.querySelector<T>(selector)!;
const words = (element: Element | null | undefined) =>
  (element?.textContent ?? '')
    .replace(/[\u200e\u200f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
const button = (selector: string, name: string) =>
  [...popover!.shadowRoot!.querySelectorAll<HTMLButtonElement>(selector)].find(
    (each) => words(each) === name,
  )!;

async function show(mode: 'Event' | 'To-do'): Promise<void> {
  button('.mode-switch button', mode).click();
  await settle(shown());
}

async function type(selector: string, value: string): Promise<void> {
  const field = inForm<HTMLInputElement>(selector);
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  await settle(shown());
}

/** Opens the due's fields from its closed row. */
async function openDue(): Promise<void> {
  dueRow(popover!.shadowRoot!)!.click();
  await settle(shown());
}

/** Turns the due date, or its time, on or off. */
async function flip(which: 'date' | 'time'): Promise<void> {
  const toggles = popover!.shadowRoot!.querySelectorAll<HTMLInputElement>('.todo-due .switch');
  const toggle = toggles[which === 'date' ? 0 : 1];
  toggle.checked = !toggle.checked;
  toggle.dispatchEvent(new Event('change'));
  await settle(shown());
}

async function pickDay(value: string): Promise<void> {
  await pickEventDate(inForm<HTMLButtonElement>('.todo-due .date-field'), value);
  await settle(shown());
}

async function pickList(list: string): Promise<void> {
  choose(popover!.shadowRoot!, '.cell.calendar', list);
  await settle(shown());
}

async function add(title: string): Promise<void> {
  await type('textarea.title', title);
  button('.foot button', 'Add').click();
  await settle(shown());
}

async function close(): Promise<void> {
  inForm<HTMLButtonElement>('.reveal').click();
  await play(1000);
}

const drawn = (selector: string) => [...card.shadowRoot!.querySelectorAll<HTMLElement>(selector)];
const styleOf = (element: Element) => element.getAttribute('style') ?? '';

/** Every to-do Grid draws, as `day@place title`, the form's own marked `+`. */
const todos = () =>
  drawn('.todo-grid-marker, .todo-grid-pill:not(.todo-grid-entry)').map((element) => {
    const layer = element.closest<HTMLElement>('.todo-grid-day');
    // The page starts on Monday, June 15, and the band's first column is the hours'.
    const column = layer
      ? Number(layer.dataset.column)
      : Number(/grid-column: (\d+)/.exec(styleOf(element))![1]) - 2;
    // The drawn hours start at 07:00, as a share of their fifteen.
    const share = /--calendar-card-grid-block-top: (?:calc\()?([\d.]+)%/;
    const top = layer && Number(share.exec(styleOf(element.parentElement!))![1]);
    const minute = top === null ? 0 : Math.round(7 * 60 + (top / 100) * 15 * 60);
    const place =
      top === null ? 'band' : `${Math.floor(minute / 60)}:${String(minute % 60).padStart(2, '0')}`;
    const own = element.hasAttribute('data-add-draft') ? '+' : '';
    return `${own}${15 + column}@${place} ${words(element)}`;
  });
const events = () => drawn('.grid-new-event .grid-event, .grid-new-event .grid-banner').map(words);

/** A to-do as Grid draws it, less what tells the form's own from a saved one. */
const look = (element: HTMLElement) => {
  const copy = withoutComments(element.parentElement!);
  for (const each of copy.querySelectorAll('*')) {
    for (const name of ['data-add-draft', 'aria-hidden', 'inert', 'data-todo-focus', 'data-key']) {
      each.removeAttribute(name);
    }
    // Whether its ring checks it off: a pointer's cursor, and nothing drawn.
    each.classList.remove('todo-checkable');
  }
  return copy.outerHTML;
};

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-06-17T10:00:00Z'));
  localStorage.clear();
  saved = [];
  EventUtils.clearPageStore();
  recorder = new Recorder();
  recorder.install();
  setPlaneHeight(900);
  unlayOut = layOutGrid();
  popover = undefined;
});

afterEach(() => {
  unlayOut();
  document.body.replaceChildren();
  recorder.uninstall();
  vi.useRealTimers();
});

describe('the to-do an add form shows on Grid', { timeout: 30_000 }, () => {
  it('takes the event’s place at the hour pressed, and gives it back, each at its own time', async () => {
    await mount();
    await press(18, 13);
    expect(todos()).toEqual([]);
    expect(events()).toEqual([expect.stringContaining('New event')]);

    await show('To-do');
    expect(todos()).toEqual(['+18@13:00 New to-do']);
    expect(events()).toEqual([]);
    await openDue();
    await pickTime(inForm<HTMLButtonElement>('.todo-due .time-field'), '15:30');
    await settle(shown());
    expect(todos()).toEqual(['+18@15:30 New to-do']);

    await show('Event');
    expect(todos()).toEqual([]);
    expect(events()).toEqual([expect.stringContaining('13:00 - 14:00')]);
    await show('To-do');
    expect(todos()).toEqual(['+18@15:30 New to-do']);
    expect(events()).toEqual([]);
  });

  it('takes the event’s place where a length drawn starts, and gives the length back', async () => {
    await mount();
    const plane = drawn('.grid-day-plane')[3];
    const mouse = (type: string, hour: number) =>
      plane.dispatchEvent(
        Object.assign(new Event(type, { bubbles: true, composed: true, cancelable: true }), {
          pointerId: 1,
          button: 0,
          isPrimary: true,
          pointerType: 'mouse',
          clientX: 60 + 3 * 150 + 75,
          clientY: 100 + (hour - 7) * 60,
        }),
      );
    // Drawn upward, so it starts where the pointer was let go.
    mouse('pointerdown', 16);
    mouse('pointermove', 13);
    mouse('pointerup', 13);
    await play();
    expect(events()).toEqual([expect.stringContaining('13:00 - 16:15')]);

    await show('To-do');
    expect(todos()).toEqual(['+18@13:00 New to-do']);
    expect(events()).toEqual([]);
    // A day changed there is the event's too, as after a press; the length stays.
    await openDue();
    await pickDay('2026-06-17');
    expect(todos()).toEqual(['+17@13:00 New to-do']);

    await show('Event');
    expect(todos()).toEqual([]);
    expect(events()).toEqual([expect.stringContaining('13:00 - 16:15')]);
    expect(drawn('.grid-day-body')[2].querySelector('.grid-new-event')).not.toBeNull();
  });

  it('follows the title, the list, the day and the time', async () => {
    await mount();
    await press(18, 13);
    await show('To-do');
    await type('textarea.title', 'Water the plants');
    expect(todos()).toEqual(['+18@13:00 Water the plants']);
    const ring = () =>
      /--calendar-card-todo-ring: ([^;]*)/.exec(styleOf(drawn('[data-add-draft]')[0]))![1];
    const chores = ring();
    await pickList(ERRANDS);
    expect(ring()).not.toBe(chores);

    await openDue();
    await pickDay('2026-06-19');
    expect(todos()).toEqual(['+19@13:00 Water the plants']);

    // Without a time, and on a list that keeps none: where Grid draws a day's to-dos.
    await flip('time');
    expect(todos()).toEqual(['+19@band Water the plants']);
    await flip('time');
    expect(todos()[0]).not.toContain('band');
    await pickList(DATES);
    expect(todos()).toEqual(['+19@band Water the plants']);
  });

  it('has the card draw again for what Grid shows of it, never for its notes', async () => {
    await mount();
    await press(18, 13);
    await show('To-do');
    const asked = vi.spyOn(card as unknown as { requestUpdate(): void }, 'requestUpdate');
    await type('textarea.notes', 'The ones on the balcony');
    expect(asked).not.toHaveBeenCalled();
    await type('textarea.title', 'Water the plants');
    expect(asked).toHaveBeenCalled();
    expect(todos()).toEqual(['+18@13:00 Water the plants']);
  });

  it('shows nothing with no due date, nor on a day the card does not show', async () => {
    await mount();
    await press(18, 13);
    await show('To-do');
    await openDue();
    await flip('date');
    expect(todos()).toEqual([]);
    await flip('date');
    expect(todos()).toEqual(['+18@13:00 New to-do']);
    const days = drawn('.grid-day-body').length;
    await pickDay('2026-06-24');
    expect(todos()).toEqual([]);
    expect(drawn('.grid-day-body')).toHaveLength(days);
  });

  it('opens no day the card leaves out as empty', async () => {
    saved = [SWIMMING];
    await mount({ time_grid: { show_empty_days: false } });
    await press(18, 13);
    await show('To-do');
    // Thursday alone is drawn, in the first column.
    expect(todos()).toEqual(['+15@13:00 New to-do']);
    expect(drawn('.grid-day-body')).toHaveLength(1);
    await openDue();
    await pickDay('2026-06-19');
    expect(todos()).toEqual([]);
    expect(drawn('.grid-day-body')).toHaveLength(1);
  });

  it('shows none once the card draws another layout', async () => {
    saved = [SWIMMING];
    await mount();
    await press(18, 13);
    await show('To-do');
    expect(todos()).toHaveLength(1);
    card.setConfig({ ...CONFIG, view: 'list' });
    await play(1000);
    expect(drawn('.day-table').length).toBeGreaterThan(0);
    expect(words(card.shadowRoot!.querySelector('ha-card'))).not.toContain('New to-do');
  });

  it('shows a day’s in the all-day band from a press there', async () => {
    await mount();
    await press(18);
    expect(events()).toEqual([expect.stringContaining('New event')]);
    await show('To-do');
    expect(todos()).toEqual(['+18@band New to-do']);
    expect(events()).toEqual([]);
  });

  it('shows a day’s in the band from a press beside its date, and its event in the hours', async () => {
    await mount();
    pressDaySpace(card, 3);
    await play();
    expect(events()).toEqual([expect.stringContaining('9:00 - 10:00')]);
    await show('To-do');
    expect(todos()).toEqual(['+18@band New to-do']);
    expect(events()).toEqual([]);
    await show('Event');
    expect(todos()).toEqual([]);
    expect(events()).toEqual([expect.stringContaining('9:00 - 10:00')]);
  });

  it('is no control and is not read out, as the event’s block is not', async () => {
    await mount();
    await press(18, 13);
    await show('To-do');
    const [preview] = drawn('[data-add-draft]');
    expect(preview.getAttribute('aria-hidden')).toBe('true');
    expect(preview.hasAttribute('inert')).toBe(true);
    // What the calendar's focus chain moves between.
    expect(preview.hasAttribute('data-todo-focus')).toBe(false);
  });

  it('goes with the form, closed from either half', async () => {
    await mount();
    for (const half of ['To-do', 'Event'] as const) {
      await press(18, 13);
      await show('To-do');
      expect(todos()).toEqual(['+18@13:00 New to-do']);
      if (half === 'Event') await show('Event');
      await close();
      expect(todos()).toEqual([]);
      expect(events()).toEqual([]);
    }
  });

  it('hands over to the saved one in place, whichever of Home Assistant’s answers comes first', async () => {
    await mount();
    const plants = pushed('w1', 'Water the plants', { due: '2026-06-18T13:00:00Z' });
    await press(18, 13);
    await show('To-do');
    await add('Water the plants');
    expect(todos()).toEqual(['+18@13:00 Water the plants']);
    const preview = look(drawn('[data-add-draft]')[0]);
    at.fake.calls[0].resolve();
    await play(1000);
    // Saved, and the form closed: it stands until the list shows the real one.
    expect(todos()).toEqual(['+18@13:00 Water the plants']);
    at.fake.push(CHORES, [plants]);
    await play();
    expect(todos()).toEqual(['18@13:00 Water the plants']);
    expect(look(drawn('.todo-grid-marker')[0])).toBe(preview);

    // The list first, the form still waiting for its answer: one to-do, never two.
    await press(18, 16);
    await show('To-do');
    await add('Feed the cat');
    at.fake.push(CHORES, [plants, pushed('w2', 'Feed the cat', { due: '2026-06-18T16:00:00Z' })]);
    await settle(shown());
    expect(todos()).toEqual(['18@13:00 Water the plants', '18@16:00 Feed the cat']);
    at.fake.calls[1].resolve();
    await play(1000);
    expect(todos()).toEqual(['18@13:00 Water the plants', '18@16:00 Feed the cat']);
  });

  it('gives way to a real one no add can be given: without a uid, or one of two of its title', async () => {
    for (const arrived of [
      [pushed(null, 'Water the plants', { due: '2026-06-18T13:00:00Z' })],
      [
        pushed('w1', 'Water the plants', { due: '2026-06-18T13:00:00Z' }),
        pushed('w2', 'Water the plants', { due: '2026-06-18T16:00:00Z' }),
      ],
    ]) {
      document.body.replaceChildren();
      popover = undefined;
      await mount();
      await press(18, 13);
      await show('To-do');
      await add('Water the plants');
      at.fake.calls[0].resolve();
      await play(1000);
      at.fake.push(CHORES, arrived);
      await play();
      expect(todos()).toEqual(
        ['18@13:00 Water the plants', '18@16:00 Water the plants'].slice(0, arrived.length),
      );
    }
  });

  it('stays while another to-do takes its title', async () => {
    await mount();
    const cat = { due: '2026-06-18T16:00:00Z' };
    at.fake.push(CHORES, [pushed('w1', 'Feed the cat', cat)]);
    await play();
    await press(18, 13);
    await show('To-do');
    await add('Water the plants');
    at.fake.push(CHORES, [pushed('w1', 'Water the plants', cat)]);
    await play();
    expect(todos()).toEqual(['+18@13:00 Water the plants', '18@16:00 Water the plants']);
  });

  it('stays with the form where Home Assistant refuses the add', async () => {
    await mount();
    await press(18, 13);
    await show('To-do');
    await add('Water the plants');
    at.fake.calls[0].reject({ code: 'home_assistant_error', message: 'No' });
    await play();
    expect(todos()).toEqual(['+18@13:00 Water the plants']);
    await close();
    expect(todos()).toEqual([]);
  });

  it('shares the width with a to-do at its time as the saved one will', async () => {
    await mount();
    at.fake.push(CHORES, [pushed('w1', 'Feed the cat', { due: '2026-06-18T13:00:00Z' })]);
    await play();
    await press(18, 13);
    await show('To-do');
    expect(todos().sort()).toEqual(['+18@13:00 New to-do', '18@13:00 Feed the cat']);
    const widths = () =>
      drawn('.todo-grid-at').map(
        (each) => /width: calc\((\d+)%/.exec(each.getAttribute('style')!)?.[1],
      );
    expect(widths()).toEqual(['50', '50']);
    await close();
    expect(todos()).toEqual(['18@13:00 Feed the cat']);
  });

  it('reads as overdue on an earlier day, and today’s entry counts it meanwhile', async () => {
    await mount();
    const entry = () => drawn('.todo-grid-entry, .todo-grid-overdue').map(words);
    expect(entry()).toEqual([]);
    await press(16, 13);
    await show('To-do');
    expect(todos()).toEqual(['+16@13:00 New to-do']);
    expect(drawn('[data-add-draft]')[0].classList.contains('todo-overdue')).toBe(true);
    expect(entry()).toEqual(['1 overdue']);
    await close();
    expect(entry()).toEqual([]);
  });

  it('counts none in today’s entry on a day off the page, whatever that day holds', async () => {
    await mount({ start_date: '2026-06-17', days_to_show: 3 });
    at.fake.push(CHORES, [pushed('w1', 'Feed the cat', { due: '2026-06-16' })]);
    await play();
    const entry = () => drawn('.todo-grid-entry, .todo-grid-overdue').map(words);
    expect(entry()).toEqual(['1 overdue']);
    await press(18, 13);
    await show('To-do');
    await openDue();
    await pickDay('2026-06-16');
    expect(drawn('[data-add-draft]')).toEqual([]);
    expect(entry()).toEqual(['1 overdue']);
  });

  it('shows in its lane from a press in a lane of lists alone, the event in its calendar’s', async () => {
    await mount({ lanes: true, todo_lists: [{ entity: CHORES, lane: 'chores' }] });
    const lane = (
      card as unknown as { _lanes: { lanesDrawn: { key: string; lists?: unknown }[] } }
    )._lanes.lanesDrawn.find((each) => each.lists)!.key;
    await press(18, 13, lane);
    expect(todos()).toEqual(['+18@13:00 New to-do']);
    expect(events()).toEqual([]);
    const start = (element: Element) =>
      /inset-inline-start: calc\((\d+)%/.exec(styleOf(element))![1];
    expect(start(drawn('[data-add-draft]')[0].parentElement!)).toBe('50');
    await show('Event');
    expect(todos()).toEqual([]);
    expect(start(drawn('.grid-new-event > .grid-event')[0])).toBe('0');
  });

  it('opens the lane of a list hidden while it is empty, and gives the event its place back', async () => {
    await mount({
      lanes: true,
      todo_lists: [{ entity: CHORES, lane: 'chores', hide_when_empty: true }],
    });
    const lanes = () =>
      (card as unknown as { _lanes: { lanesDrawn: unknown[] } })._lanes.lanesDrawn.length;
    const before = lanes();
    await press(18, 13);
    await show('To-do');
    expect(todos()).toEqual(['+18@13:00 New to-do']);
    expect(lanes()).toBe(before + 1);
    await show('Event');
    expect(todos()).toEqual([]);
    expect(lanes()).toBe(before);
    expect(events()).toEqual([expect.stringContaining('13:00 - 14:00')]);
  });

  it('opens that lane in Grid alone', async () => {
    const config = {
      lanes: true,
      todo_lists: [{ entity: CHORES, lane: 'chores', hide_when_empty: true }],
    };
    await mount(config);
    const lanes = () =>
      (card as unknown as { _lanes: { lanesDrawn: unknown[] } })._lanes.lanesDrawn.length;
    const before = lanes();
    await press(18, 13);
    await show('To-do');
    expect(lanes()).toBe(before + 1);
    card.setConfig({ ...CONFIG, ...config, view: 'column' });
    await play(1000);
    expect(drawn('.column-grid')).toHaveLength(1);
    expect(lanes()).toBe(before);
  });

  it('shows from a press on a card whose calendars take no new events', async () => {
    await mount({}, false);
    await press(18, 13);
    expect(inForm('.mode-switch')).toBeNull();
    expect(todos()).toEqual(['+18@13:00 New to-do']);
  });

  it('shows none for a list the card keeps off its calendar days', async () => {
    await mount({ todo_lists: [{ entity: CHORES, show_in_calendar: false }] });
    await press(18, 13);
    await show('To-do');
    expect(todos()).toEqual([]);
  });

  it('shows the first to-do of a list hidden while it is empty', async () => {
    await mount({ todo_lists: [{ entity: CHORES, hide_when_empty: true }] });
    await press(18, 13);
    await show('To-do');
    expect(todos()).toEqual(['+18@13:00 New to-do']);
  });

  it('shows none from +, which shows no event there either', async () => {
    await mount();
    drawn('.toolbar-actions button, .toolbar button')
      .find((each) => each.getAttribute('aria-label') === 'Add')!
      .click();
    await play();
    expect(events()).toEqual([]);
    await show('To-do');
    await flip('date');
    expect(todos()).toEqual([]);
  });
});
