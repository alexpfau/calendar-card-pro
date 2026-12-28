/**
 * The add form shared between an event and a to-do (spec §10), with the real `todos.js` behind the
 * card's own loader: the Event | To-do switch where the card can add both, one dialog across a
 * switch, the title, notes and day carried, the mode this device remembers and when it may, the
 * entry points that open it and those that add events only, and a write that finishes after its
 * showing closed. Only Home Assistant is a fake.
 *
 * Friday, November 20, 2026, 10:00 UTC. Every name is invented.
 */

import { css, html } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { choose } from './helpers/choice';
import { declarations } from './helpers/css-declarations';
import { pressDaySpace } from './helpers/day-space';
import { storedChoices } from './helpers/device-choice';
import { openEventDatePicker, pickEventDate } from './helpers/event-date-picker';
import { labelsAlike } from './helpers/field-labels';
import { headingDatePicker } from './helpers/heading-date-picker';
import { pickView } from './helpers/pick-view';
import { dueRow, dueWords } from './helpers/todo-due';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import type * as PopoverModel from '../src/interaction/popover-model';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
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

const ANNA = 'calendar.anna';
const CHORES = 'todo.chores';
const SHOPPING = 'todo.shopping';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  editMode?: boolean;
  updateComplete: Promise<unknown>;
};

type Popover = Card & { showDialog(params: unknown): void };

/** Chores keeps dates, times and notes; Shopping keeps none. */
const LISTS = {
  [CHORES]: { state: '1', attributes: { supported_features: 127, friendly_name: 'Chores' } },
  [SHOPPING]: { state: '0', attributes: { supported_features: 15, friendly_name: 'Shopping' } },
};

/**
 * Home Assistant with both lists and Anna's calendar, which takes new events where `writable`
 * (supported_features 7), and records each event it is asked to create.
 */
function home(writable = true, hold = false) {
  const fake = fakeTodoHass({ lists: LISTS });
  const created: Record<string, unknown>[] = [];
  const holding: Array<() => void> = [];
  const send = fake.hass.connection!.sendMessagePromise as (m: unknown) => Promise<unknown>;
  const hass = {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: {
        entity_id: ANNA,
        state: 'off',
        attributes: { friendly_name: 'Anna', ...(writable && { supported_features: 7 }) },
        last_changed: '2026-11-20T08:00:00Z',
      },
    },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callApi: () => Promise.resolve([]),
    callService: () => {},
    callWS: (message: Record<string, unknown>) => {
      if (message.type !== 'calendar/event/create') return send(message);
      created.push(message);
      return hold
        ? new Promise((resolve) => holding.push(() => resolve(null)))
        : Promise.resolve(null);
    },
  } as unknown as Types.Hass;
  return { fake, hass, created, holding };
}

type Home = ReturnType<typeof home>;

const LIST_CARD = { todo_lists: [CHORES, SHOPPING], view: 'list', toolbar: { show: true } };

let recorder: Recorder;
/** Each popover a card asked Home Assistant to show. */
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
  window.dispatchEvent(new Event('blur'));
  document.body.replaceChildren();
  vi.useRealTimers();
  recorder.uninstall();
});

/** Mounts a card, measured, `todos.js` in, both lists delivered. */
async function mount(
  config: Record<string, unknown>,
  at: Home,
  width = 1200,
  chores = [pushed('w1', 'Water the plants', { due: '2026-11-21' })],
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
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
  at.fake.push(CHORES, chores);
  at.fake.push(SHOPPING, [pushed('m1', 'Milk')]);
  await settle([card]);
  return card;
}

/** The last popover a card asked for. */
const last = () => requests[requests.length - 1];

const $ = <T extends HTMLElement = HTMLElement>(card: Card, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);
const text = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\s+/g, ' ').trim();

async function press(card: Card, selector: string): Promise<void> {
  const target = $(card, selector);
  expect(target, selector).not.toBeNull();
  target!.click();
  await settle([card]);
}

/** Shows the last popover asked for, as Home Assistant does: in `into` where given, reused. */
async function shown(card: Card, at: Home, into?: Popover): Promise<Popover> {
  const request = requests[requests.length - 1];
  const element = into ?? (document.createElement(request.dialogTag) as Popover);
  element.hass = at.hass;
  element.showDialog(request.dialogParams);
  if (!into) document.body.appendChild(element);
  await settle([element, card]);
  return element;
}

const modes = (root: ShadowRoot) =>
  [...root.querySelectorAll<HTMLButtonElement>('.todo-add-switch button')].map((each) => [
    text(each),
    each.getAttribute('aria-pressed'),
  ]);

const modeButton = (root: ShadowRoot, words: string) =>
  [...root.querySelectorAll<HTMLButtonElement>('.todo-add-switch button')].find(
    (each) => text(each) === words,
  )!;

const footButton = (root: ShadowRoot, words: string) =>
  [...root.querySelectorAll<HTMLButtonElement>('.foot button')].find(
    (each) => text(each) === words,
  )!;

function type(field: HTMLInputElement | HTMLTextAreaElement, value: string): void {
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
}

/** Opens the event's times and sets its start date, as a viewer picks one. */
async function setEventStart(popover: Popover, card: Card, day: string): Promise<void> {
  const root = popover.shadowRoot!;
  root.querySelector<HTMLButtonElement>('button.time')?.click();
  await settle([popover, card]);
  await pickEventDate(root.querySelector<HTMLButtonElement>('.date-field')!, day);
  await settle([popover, card]);
}

/** Turns the to-do half's due date on, as a viewer does with its switch. */
async function dueOn(root: ShadowRoot, popover: Popover, card: Card): Promise<void> {
  const toggle = root.querySelector<HTMLInputElement>('.todo-due input[role="switch"]')!;
  toggle.checked = true;
  toggle.dispatchEvent(new Event('change'));
  await settle([popover, card]);
}

/** The event's start date as its times say, folded or open. */
function eventStart(popover: Popover): string | undefined {
  const root = popover.shadowRoot!;
  return (
    root.querySelector<HTMLButtonElement>('.date-field')?.value ??
    root.querySelector('button.time')?.textContent?.replace(/\s+/g, ' ').trim()
  );
}

function stored(): Record<string, unknown> | undefined {
  return storedChoices()[0];
}

/** Lets the card's and the dialogs' timers run, a step at a time. */
async function play(card: Card, ms = 1000): Promise<void> {
  const elements = () => [card, ...document.body.querySelectorAll<Card>('*')];
  for (let step = 0; step < ms; step += 50) {
    vi.advanceTimersByTime(50);
    await settle(elements(), 1);
  }
  await settle(elements());
}

describe('the add form shared with a to-do', () => {
  it.each([
    ['monday', 'saturday', 1, 'Monday'],
    ['system', 'saturday', 6, 'Saturday'],
    ['system', 'language', 1, 'Monday'],
  ])(
    'uses the heading calendar in the form under %s/%s',
    async (first_day_of_week, first_weekday, day, label) => {
      const at = home();
      at.hass.locale = { language: 'en-GB', first_weekday };
      const card = await mount(
        {
          ...LIST_CARD,
          language: 'en',
          first_day_of_week,
          toolbar: { show: true, navigation: true },
          month: { show_week_numbers: 'iso', today_indicator_color: 'rebeccapurple' },
        },
        at,
      );
      const heading = headingDatePicker(card);
      expect(heading.firstDay).toBe(day);
      await press(card, '.add-event-button');
      const popover = await shown(card, at);
      const root = popover.shadowRoot!;
      await press(popover, 'button.time');
      const picker = await openEventDatePicker(
        root.querySelector<HTMLButtonElement>('.date-field')!,
      );
      const calendar = picker.shadowRoot!;
      expect(
        calendar
          .querySelector('.weekdays [role="columnheader"]:nth-child(2)')
          ?.getAttribute('aria-label'),
      ).toBe(label);
      expect(
        calendar.querySelectorAll('.week:not(.weekdays) [role="rowheader"]').length,
      ).toBeGreaterThan(0);
      expect(
        calendar
          .querySelector<HTMLElement>('.picker-choices')
          ?.style.getPropertyValue('--calendar-card-today-indicator-color'),
      ).toBe('rebeccapurple');
      expect(heading.todayColor).toBe('rebeccapurple');
    },
  );

  it('names both halves’ title fields in the card’s language, whatever Home Assistant speaks', async () => {
    const at = home();
    const card = await mount({ ...LIST_CARD, language: 'de' }, at);
    await press(card, '.add-event-button');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    const named = () => {
      const title = root.querySelector('.cell.title')!;
      return [
        title.getAttribute('placeholder'),
        title.getAttribute('aria-label'),
        text(root.querySelector('#popover-title')!),
      ];
    };
    expect(named()).toEqual(['Termin hinzufügen', 'Termin hinzufügen', 'Termin hinzufügen']);
    modeButton(root, 'Aufgabe').click();
    await settle([popover, card]);
    expect(named()).toEqual(['Aufgabe hinzufügen', 'Aufgabe hinzufügen', 'Aufgabe hinzufügen']);
  });

  it('names a new event’s title in the card’s language where Home Assistant names a region of it', async () => {
    const at = home();
    at.hass = {
      ...at.hass,
      language: 'pt-BR',
      locale: { ...at.hass.locale!, language: 'pt-BR' },
    } as typeof at.hass;
    const card = await mount(LIST_CARD, at);
    await press(card, '.add-event-button');
    const root = (await shown(card, at)).shadowRoot!;
    expect(root.querySelector('.cell.title')!.getAttribute('placeholder')).toBe('Adicionar evento');
  });

  it('opens + on Event, and keeps one dialog and the focus across a switch, carrying the title, notes and day', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    expect($(card, '.add-event-button')?.getAttribute('aria-label')).toBe('Add');
    await press(card, '.add-event-button');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    expect(root.querySelector('.todo-add-switch')?.getAttribute('role')).toBe('group');
    expect(root.querySelector('.todo-add-switch')?.getAttribute('aria-label')).toBe('Add');
    expect(modes(root)).toEqual([
      ['Event', 'true'],
      ['To-do', 'false'],
    ]);
    type(
      root.querySelector<HTMLInputElement | HTMLTextAreaElement>('.cell.title')!,
      'Pack the swim bag',
    );
    await settle([popover, card]);

    const dialog = root.querySelector('dialog');
    const todo = modeButton(root, 'To-do');
    todo.focus();
    todo.click();
    await settle([popover, card]);
    expect(root.querySelector('dialog')).toBe(dialog);
    expect(modeButton(root, 'To-do')).toBe(todo);
    expect(root.activeElement).toBe(todo);
    expect(modes(root)).toEqual([
      ['Event', 'false'],
      ['To-do', 'true'],
    ]);
    // The to-do half, on the first list that keeps dates, undated from + (backlog item 844).
    expect(root.querySelector('.todo-pop-head > .bar')).not.toBeNull();
    expect(root.querySelector<HTMLInputElement | HTMLTextAreaElement>('.cell.title')!.value).toBe(
      'Pack the swim bag',
    );
    expect(text(root.querySelector('.cell.calendar'))).toContain('Chores');
    expect(root.querySelector('.todo-due .date-field')).toBeNull();
    await dueOn(root, popover, card);
    const date = root.querySelector<HTMLButtonElement>('.todo-due .date-field')!;
    expect(date.value).toBe('2026-11-20');
    // A to-do's are Notes, an event's its Description, Home Assistant's word (backlog item 505).
    expect(root.querySelector('textarea.cell.notes')?.getAttribute('aria-label')).toBe('Notes');
    type(root.querySelector<HTMLTextAreaElement>('textarea.cell.notes')!, 'Goggles are in the car');
    await pickEventDate(date, '2026-11-23');
    await settle([popover, card]);

    modeButton(root, 'Event').click();
    await settle([popover, card]);
    expect(root.querySelector('dialog')).toBe(dialog);
    expect([
      root.querySelector('.cell.notes .reveal')?.getAttribute('aria-label'),
      text(root.querySelector('.cell.notes .lines')),
    ]).toEqual(['Edit: Notes', 'Goggles are in the car']);
    expect(root.querySelector<HTMLInputElement | HTMLTextAreaElement>('.cell.title')!.value).toBe(
      'Pack the swim bag',
    );
    footButton(root, 'Add').click();
    await settle([popover, card]);
    expect(at.created).toEqual([
      expect.objectContaining({
        entity_id: ANNA,
        event: expect.objectContaining({
          summary: 'Pack the swim bag',
          description: 'Goggles are in the car',
          dtstart: expect.stringMatching(/^2026-11-23T/),
        }),
      }),
    ]);
    // Opened in the remembered mode, Event the first time, with the switch drawn: remembered.
    expect(stored()).toEqual(expect.objectContaining({ add: 'event' }));
  });

  it('reads a to-do’s notes as text with links once left, and adds what stands in their field', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '.add-event-button');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    modeButton(root, 'To-do').click();
    await settle([popover, card]);
    const field = () => root.querySelector<HTMLTextAreaElement>('textarea.notes:not(.under)');
    const LINK = 'https://example.org/paint';
    type(root.querySelector<HTMLTextAreaElement>('textarea.title')!, 'Buy paint');
    // Empty, they are their field, and stay it while they are typed.
    const box = field()!;
    box.focus();
    type(box, `See ${LINK}`);
    await settle([popover, card]);
    expect(field()?.value).toBe(`See ${LINK}`);
    // Left during a press, they stay it until the press has ended, so nothing moves under it.
    const title = root.querySelector<HTMLTextAreaElement>('textarea.title')!;
    title.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    title.focus();
    await settle([popover, card]);
    expect(field()).not.toBeNull();
    title.click();
    await settle([popover, card]);
    expect(field()).toBeNull();
    const lines = root.querySelector('.notes .lines')!;
    expect([lines.textContent, lines.querySelector('a')?.getAttribute('href')]).toEqual([
      `See ${LINK}`,
      LINK,
    ]);
    (lines as HTMLElement).click();
    await settle([popover, card]);
    expect(root.activeElement).toBe(field());
    // The one it was typed in, which Undo in it needs.
    expect(field()).toBe(box);
    type(field()!, `See ${LINK} first`);
    await settle([popover, card]);
    footButton(root, 'Add').click();
    await settle([popover, card]);
    const added = at.fake.calls.filter((call) => call.message.service === 'add_item');
    expect(added.map((call) => call.message.service_data)).toEqual([
      expect.objectContaining({ item: 'Buy paint', description: `See ${LINK} first` }),
    ]);
  });

  it('reads notes typed here as written, and leaves those without an address in their field', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '.add-event-button');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    modeButton(root, 'To-do').click();
    await settle([popover, card]);
    const box = root.querySelector<HTMLTextAreaElement>('textarea.notes')!;
    const written = async (notes: string) => {
      box.focus();
      type(box, notes);
      box.blur();
      await settle([popover, card]);
      expect(root.querySelector('textarea.notes')).toBe(box);
      const lines = root.querySelector('.notes .lines');
      return [
        box.classList.contains('under'),
        lines?.textContent,
        lines?.querySelector('a')?.getAttribute('href'),
      ];
    };
    const A = 'https://example.org/r?id=2&copy=1';
    expect(await written(`Go to ${A} after lunch`)).toEqual([true, `Go to ${A} after lunch`, A]);
    expect(await written(`Go to <${A}> after`)).toEqual([true, `Go to <${A}> after`, A]);
    expect(await written('2 < 3 &amp; <b>upstairs</b>')).toEqual([false, undefined, undefined]);
  });

  it('opens in the mode of the last Add it remembered, and remembers a switch to To-do', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '.add-event-button');
    let popover = await shown(card, at);
    let root = popover.shadowRoot!;
    modeButton(root, 'To-do').click();
    await settle([popover, card]);
    type(root.querySelector<HTMLInputElement | HTMLTextAreaElement>('.cell.title')!, 'Bins out');
    await settle([popover, card]);
    footButton(root, 'Add').click();
    await settle([popover, card]);
    expect(at.fake.calls.map((call) => call.message)).toEqual([
      expect.objectContaining({
        service: 'add_item',
        target: { entity_id: CHORES },
        service_data: { item: 'Bins out' },
      }),
    ]);
    expect(stored()?.add).toBeUndefined();
    at.fake.calls[0].resolve();
    await settle([popover, card]);
    expect(stored()).toEqual(expect.objectContaining({ add: 'todo' }));

    await press(card, '.add-event-button');
    popover = await shown(card, at);
    root = popover.shadowRoot!;
    expect(modes(root)).toEqual([
      ['Event', 'false'],
      ['To-do', 'true'],
    ]);
    expect(root.querySelector('.todo-panel')).not.toBeNull();
  });

  it('opens the To-dos view’s + on To-do, with the switch, and remembers no mode', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    expect($(card, '.toolbar-start .add-event-button')?.getAttribute('aria-label')).toBe('Add');
    await press(card, '.toolbar-start .add-event-button');
    expect(last().dialogParams.shared?.mode).toBe('todo');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    expect(modes(root)).toEqual([
      ['Event', 'false'],
      ['To-do', 'true'],
    ]);
    type(
      root.querySelector<HTMLInputElement | HTMLTextAreaElement>('.cell.title')!,
      'Dust the shelves',
    );
    await settle([popover, card]);
    footButton(root, 'Add').click();
    await settle([popover, card]);
    at.fake.calls[0].resolve();
    await settle([popover, card]);
    expect(at.fake.calls).toHaveLength(1);
    expect(stored()?.add).toBeUndefined();
  });

  it('adds from a read-only list’s page to the first list that takes one (spec §7.10)', async () => {
    const at = home();
    // Shopping takes no new to-dos: its page's + adds to Chores, the first list that does.
    const shopping = at.hass.states[SHOPPING];
    at.hass.states = {
      ...at.hass.states,
      [SHOPPING]: { ...shopping, attributes: { ...shopping.attributes, supported_features: 0 } },
    };
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`);
    const asked = requests.length;
    await press(card, '.toolbar-start .add-event-button');
    expect(requests.length).toBe(asked + 1);
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    type(
      root.querySelector<HTMLInputElement | HTMLTextAreaElement>('.cell.title')!,
      'Dust the shelves',
    );
    await settle([popover, card]);
    footButton(root, 'Add').click();
    await settle([popover, card]);
    expect(at.fake.calls.map((call) => call.message)).toEqual([
      expect.objectContaining({
        service: 'add_item',
        target: { entity_id: CHORES },
        service_data: { item: 'Dust the shelves' },
      }),
    ]);
  });

  it.each([
    [{ date_format: 'YMD' }, '2026/11/20'],
    [{ date_format: 'custom', date_format_custom: 'DD. MM. YYYY' }, '20. 11. 2026'],
  ])(
    'uses the Home Assistant date format and heading calendar in Due, and guards Add after Cancel: %o',
    async (format, expected) => {
      const at = home();
      at.hass.locale = { language: 'en', ...format, first_weekday: 'saturday' };
      const card = await mount(
        {
          ...LIST_CARD,
          first_day_of_week: 'system',
          month: { show_week_numbers: 'iso', today_indicator_color: 'rebeccapurple' },
        },
        at,
      );
      await press(card, '.add-event-button');
      const popover = await shown(card, at);
      const root = popover.shadowRoot!;
      modeButton(root, 'To-do').click();
      await settle([popover, card]);
      type(root.querySelector<HTMLInputElement | HTMLTextAreaElement>('.cell.title')!, 'Bins out');
      await settle([popover, card]);
      expect(footButton(root, 'Add')?.disabled).toBe(false);
      await dueOn(root, popover, card);
      const date = root.querySelector<HTMLButtonElement>('.todo-due .date-field')!;
      expect(text(date.querySelector('bdi'))).toBe(expected);
      const picker = await openEventDatePicker(date);
      const calendar = picker.shadowRoot!;
      expect(
        calendar
          .querySelector('.weekdays [role="columnheader"]:nth-child(2)')
          ?.getAttribute('aria-label'),
      ).toBe('Saturday');
      expect(
        calendar.querySelectorAll('.week:not(.weekdays) [role="rowheader"]').length,
      ).toBeGreaterThan(0);
      expect(
        calendar
          .querySelector<HTMLElement>('.picker-choices')
          ?.style.getPropertyValue('--calendar-card-today-indicator-color'),
      ).toBe('rebeccapurple');
      const pointer = (kind: string, clientX: number) =>
        new PointerEvent(kind, {
          bubbles: true,
          composed: true,
          cancelable: true,
          pointerType: 'touch',
          pointerId: 5,
          clientX,
          clientY: 400,
          detail: kind === 'click' ? 1 : 0,
        });
      const tap = (target: Element, clientX: number) => {
        for (const kind of ['pointerdown', 'pointerup', 'click'])
          target.dispatchEvent(pointer(kind, clientX));
      };
      let finish!: () => void;
      const finished = new Promise<void>((resolve) => (finish = resolve));
      Object.defineProperty(calendar.querySelector('.panel')!, 'animate', {
        value: () => ({ finished, cancel: vi.fn() }),
      });
      tap(calendar.querySelector('.foot button:last-child')!, 120);
      await settle([popover, card]);
      vi.advanceTimersByTime(145);
      expect(picker.isConnected).toBe(true);
      const down = pointer('pointerdown', 136);
      calendar.querySelector('dialog')!.dispatchEvent(down);
      expect(down.defaultPrevented).toBe(true);
      finish();
      await settle([picker, popover, card]);
      vi.advanceTimersByTime(255);
      const add = footButton(root, 'Add');
      add.dispatchEvent(pointer('pointerup', 136));
      expect(add.dispatchEvent(pointer('click', 136))).toBe(false);
      tap(footButton(root, 'Add'), 134);
      tap(footButton(root, 'Cancel'), 134);
      await settle([popover, card]);
      expect(picker.isConnected).toBe(false);
      expect(root.activeElement).toBe(date);
      expect(root.querySelector('dialog')?.open).toBe(true);
      expect(date.value).toBe('2026-11-20');
      expect(at.fake.calls).toEqual([]);
      vi.advanceTimersByTime(110);
      tap(footButton(root, 'Add'), 134);
      await settle([popover, card]);
      expect(at.fake.calls.map(({ message }) => message.service)).toEqual(['add_item']);
    },
  );

  it('seeds a pressed day, which a list without dates then says it does not keep', async () => {
    const at = home();
    const card = await mount(
      { ...LIST_CARD, day_tap_action: { action: 'add-event' }, show_empty_days: true },
      at,
    );
    pressDaySpace(card, 1);
    await settle([card]);
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    modeButton(root, 'To-do').click();
    await settle([popover, card]);
    expect(dueWords(root)).toBe('Tomorrow');
    choose(root, '.cell.calendar', SHOPPING);
    await settle([popover, card]);
    expect(dueRow(root)).toBeNull();
    expect(text(root.querySelector('#todo-kept'))).toBe("Shopping doesn't keep dates.");
  });

  it('leaves + undated for a to-do where the event starts on the page shown (844)', async () => {
    const at = home();
    const card = await mount({ ...LIST_CARD, start_date: '2026-11-25' }, at);
    await press(card, '.add-event-button');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    expect(eventStart(popover)).toContain('Wed, Nov 25,');
    modeButton(root, 'To-do').click();
    await settle([popover, card]);
    expect(dueWords(root)).toBeNull();
    // Unmoved, each half keeps its own day; a day chosen in one carries to the other.
    modeButton(root, 'Event').click();
    await settle([popover, card]);
    expect(eventStart(popover)).toContain('Wed, Nov 25,');
    await setEventStart(popover, card, '2026-11-27');
    modeButton(root, 'To-do').click();
    await settle([popover, card]);
    expect(dueWords(root)).toBe('Fri, Nov 27');
  });

  it.each([
    [{}, 'Tomorrow, ', '9:00', '9:00 – 10:00'],
    [{ time_two_digit_hours: true }, 'Tomorrow, ', '09:00', '09:00 – 10:00'],
    [
      { language: 'de', time_24h: false },
      'Morgen, ',
      '9:00\u00a0AM',
      '9:00\u00a0AM – 10:00\u00a0AM',
    ],
  ])(
    'says a pressed day and hour in one closed row in both halves, in the same words (%j)',
    async (config, day, due, span) => {
      const at = home();
      const card = await mount(
        { ...LIST_CARD, ...config, view: 'grid', day_tap_action: { action: 'add-event' } },
        at,
      );
      (card as unknown as { _runDayPress(press: 'add', hit: object): void })._runDayPress('add', {
        timestamp: Date.UTC(2026, 10, 21),
        minute: 9 * 60,
      });
      await settle([card]);
      const popover = await shown(card, at);
      const root = popover.shadowRoot!;
      // The row's own markup, whose rules both halves are drawn by.
      const row = () => root.querySelector<HTMLButtonElement>('button.cell.time.field')!;
      const said = () => row().querySelector('.field-label > .when')!.textContent;
      expect(said()).toBe(day + span);
      root.querySelectorAll<HTMLButtonElement>('.todo-add-switch button')[1].click();
      await settle([popover, card]);
      expect(said()).toBe(day + due);
      // Its label is its name alone, now that the day and time lead it.
      expect(row().textContent).not.toContain('Due date');
      expect(row().getAttribute('aria-label')).toBe(
        `Due date, ${day}${due.replace('\u00a0', ' ')}`,
      );
      expect(row().getAttribute('aria-expanded')).toBe('false');
    },
  );

  // A screen reader's press has no pointer. For a moment after the touch that opened the form, the
  // popover took the focus it brought for the touch's own, and put it on the title.
  it('opens the due’s fields for a press without a pointer right after a touch opened the form', async () => {
    const at = home();
    const card = await mount(
      { ...LIST_CARD, day_tap_action: { action: 'add-event' }, show_empty_days: true },
      at,
    );
    pressDaySpace(card, 1, 'touch');
    await settle([card]);
    expect(last().dialogParams.anchor?.pointerType).toBe('touch');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    modeButton(root, 'To-do').click();
    await settle([popover, card]);
    dueRow(root)!.click();
    await settle([popover, card]);
    expect(root.querySelector('.todo-due.open')!.contains(root.activeElement)).toBe(true);
  });

  it('opens the due’s fields from its row with the focus in them, and each half keeps its own open or closed', async () => {
    const at = home();
    const card = await mount(
      { ...LIST_CARD, day_tap_action: { action: 'add-event' }, show_empty_days: true },
      at,
    );
    pressDaySpace(card, 1);
    await settle([card]);
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    const half = async (mode: 'Event' | 'To-do') => {
      modeButton(root, mode).click();
      await settle([popover, card]);
    };
    const eventOpen = () => root.querySelector('.cell.time.open') !== null;
    expect(eventOpen()).toBe(false);
    await half('To-do');
    dueRow(root)!.click();
    await settle([popover, card]);
    expect(dueRow(root)).toBeNull();
    expect(root.querySelector('.todo-due.open')!.contains(root.activeElement)).toBe(true);

    await half('Event');
    expect(eventOpen()).toBe(false);
    await press(popover, 'button.cell.time');
    await half('To-do');
    expect(dueRow(root)).toBeNull();
    await half('Event');
    expect(eventOpen()).toBe(true);
  });

  it('folds the due again from its foot, as the event’s time does, keeping what was changed', async () => {
    const at = home();
    const card = await mount(
      { ...LIST_CARD, view: 'grid', day_tap_action: { action: 'add-event' } },
      at,
    );
    (card as unknown as { _runDayPress(press: 'add', hit: object): void })._runDayPress('add', {
      timestamp: Date.UTC(2026, 10, 21),
      minute: 9 * 60,
    });
    await settle([card]);
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    const fold = () => root.querySelector<HTMLButtonElement>('.cell.open > button.done:last-child');
    const chevron = () => fold()!.querySelector('svg.field-end path')!.getAttribute('d');
    const click = async (element: HTMLElement) => {
      element.click();
      await settle([popover, card]);
    };
    await click(root.querySelector<HTMLElement>('button.cell.time')!);
    const events = chevron();
    await click(modeButton(root, 'To-do'));
    await click(dueRow(root)!);
    expect(chevron()).toBe(events);
    expect(fold()!.getAttribute('aria-expanded')).toBe('true');
    expect(text(fold())).toBe('Tomorrow, 9:00');

    const time = async (value: string) => {
      const field = root.querySelector<HTMLInputElement>('.todo-due input[type="time"]')!;
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      await settle([popover, card]);
    };
    // A due that cannot be saved stays open.
    await time('');
    expect(fold()).toBeNull();
    await time('15:30');
    await click(fold()!);
    expect(dueWords(root)).toBe('Tomorrow, 15:30');
    expect(root.activeElement).toBe(dueRow(root));

    // Undated, the row with the switch is all there is.
    await click(dueRow(root)!);
    const toggle = root.querySelector<HTMLInputElement>('.todo-due .switch')!;
    toggle.checked = false;
    toggle.dispatchEvent(new Event('change'));
    await settle([popover, card]);
    expect(root.querySelector('.todo-due.open')).not.toBeNull();
    expect(fold()).toBeNull();
  });

  it.each([
    ['en', 'he', '\u200e', 'Tomorrow, 9:00'],
    ['he', 'en', '\u200f', 'מחר, 9:00'],
    ['en', 'en', '', 'Tomorrow, 9:00'],
  ])(
    'keeps the due in its language’s direction: a card in %s on a dashboard in %s',
    async (language, dashboard, mark, words) => {
      const at = home();
      Object.assign(at.hass, {
        language: dashboard,
        translationMetadata: { translations: { en: { isRTL: false }, he: { isRTL: true } } },
      });
      const card = await mount(
        { ...LIST_CARD, language, view: 'grid', day_tap_action: { action: 'add-event' } },
        at,
      );
      (card as unknown as { _runDayPress(press: 'add', hit: object): void })._runDayPress('add', {
        timestamp: Date.UTC(2026, 10, 21),
        minute: 9 * 60,
      });
      await settle([card]);
      const popover = await shown(card, at);
      const root = popover.shadowRoot!;
      root.querySelectorAll<HTMLButtonElement>('.todo-add-switch button')[1].click();
      await settle([popover, card]);
      expect(dueRow(root)!.querySelector('.time-part')!.textContent).toBe(mark + words + mark);
      expect(dueRow(root)!.getAttribute('aria-label')).toMatch(new RegExp(`${words}$`));
      dueRow(root)!.click();
      await settle([popover, card]);
      expect(root.querySelector('.todo-due button.done > span')!.textContent).toBe(
        mark + words + mark,
      );
    },
  );

  it('takes the dashboard’s direction while a field is empty, as an event’s do, and its text’s once typed', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, '.toolbar-start .add-event-button');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    const fields = () => [
      ...root.querySelectorAll<HTMLTextAreaElement>('textarea.title, textarea.notes'),
    ];
    const directions = () => fields().map((field) => field.getAttribute('dir'));
    expect(directions()).toEqual([null, null]);
    for (const field of fields()) {
      field.value = 'לקנות נורות';
      field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    }
    await settle([popover, card]);
    expect(directions()).toEqual(['auto', 'auto']);
  });

  it('draws a closed due behind an event’s clock, and Due date’s own line behind a calendar', async () => {
    const at = home();
    const card = await mount(
      { ...LIST_CARD, day_tap_action: { action: 'add-event' }, show_empty_days: true },
      at,
    );
    pressDaySpace(card, 1);
    await settle([card]);
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    const icon = (selector: string) =>
      root.querySelector(`${selector} > svg.field-icon path`)!.getAttribute('d');
    const clock = icon('button.cell.time');
    modeButton(root, 'To-do').click();
    await settle([popover, card]);
    expect(icon('button.cell.time')).toBe(clock);
    dueRow(root)!.click();
    await settle([popover, card]);
    expect(icon('.todo-due > label.row:first-child')).not.toBe(clock);
    // Time's own line, under it, has the clock.
    expect(icon('.todo-due > label.row:not(:first-child)')).toBe(clock);
    const time = root.querySelectorAll<HTMLInputElement>('.todo-due .switch')[1];
    time.checked = true;
    time.dispatchEvent(new Event('change'));
    await settle([popover, card]);
    expect(root.querySelector('.todo-due .fields input')!.classList).toContain('clock-field');
  });

  it('dates an undated to-do with a day chosen in the event’s form', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    // The To-dos view opens on All, whose + adds an undated to-do.
    await press(card, '[data-view="todos"]');
    await press(card, '.toolbar-start .add-event-button');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    expect(dueRow(root)).toBeNull();
    expect(root.querySelector<HTMLInputElement>('.todo-due .switch')!.checked).toBe(false);
    modeButton(root, 'Event').click();
    await settle([popover, card]);
    await setEventStart(popover, card, '2026-11-25');
    modeButton(root, 'To-do').click();
    await settle([popover, card]);
    expect(dueWords(root)).toBe('Wed, Nov 25');
  });

  it('starts the time a list requires once the event’s day dates the to-do', async () => {
    const at = home();
    // Replaced rather than edited: the attributes are the file's own `LISTS`, which every test shares.
    const chores = at.hass.states[CHORES];
    at.hass.states[CHORES] = {
      ...chores,
      attributes: { ...chores.attributes, supported_features: 103 },
    };
    const card = await mount(LIST_CARD, at);
    await press(card, '[data-view="todos"]');
    await press(card, '.toolbar-start .add-event-button');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    expect(root.querySelector('.todo-due input[type="time"]')).toBeNull();
    modeButton(root, 'Event').click();
    await settle([popover, card]);
    await setEventStart(popover, card, '2026-11-25');
    modeButton(root, 'To-do').click();
    await settle([popover, card]);
    // Five days out at 10:00: this hour, on that day.
    expect(root.querySelector<HTMLInputElement>('.todo-due input[type="time"]')?.value).toBe(
      '10:00',
    );
  });

  it.each([
    [{}, 5],
    [{ minute_step: 15 }, 15],
    [{ minute_step: '1' }, 1],
    [{ minute_step: 7 }, 5],
  ])(
    'steps every time field of the add form by minute_step %j (issue #1123)',
    async (config, minutes) => {
      const at = home();
      const chores = at.hass.states[CHORES];
      at.hass.states[CHORES] = {
        ...chores,
        attributes: { ...chores.attributes, supported_features: 103 },
      };
      const card = await mount({ ...LIST_CARD, ...config }, at);
      await press(card, '[data-view="todos"]');
      await press(card, '.toolbar-start .add-event-button');
      expect(requests[requests.length - 1].dialogParams.minuteStep).toBe(minutes);
      const popover = await shown(card, at);
      const root = popover.shadowRoot!;
      modeButton(root, 'Event').click();
      await settle([popover, card]);
      await setEventStart(popover, card, '2026-11-25');
      const steps = () =>
        [...root.querySelectorAll<HTMLInputElement>('input[type="time"]')].map((each) =>
          each.getAttribute('step'),
        );
      expect(steps()).toEqual([String(minutes * 60), String(minutes * 60)]);
      modeButton(root, 'To-do').click();
      await settle([popover, card]);
      expect(steps()).toEqual([String(minutes * 60)]);
      // A minute typed off the step keeps the field's step while it has focus, so Chromium's
      // two-digit entry is not started over, then steps by single minutes once the field is left.
      const time = () => root.querySelector<HTMLInputElement>('.todo-due input[type="time"]')!;
      time().dispatchEvent(new Event('focus'));
      time().value = '10:07';
      time().dispatchEvent(new Event('input'));
      await settle([popover, card]);
      expect([time().value, time().getAttribute('step')]).toEqual(['10:07', String(minutes * 60)]);
      time().dispatchEvent(new Event('blur'));
      await settle([popover, card]);
      expect([time().value, time().getAttribute('step')]).toEqual(['10:07', '60']);
    },
  );

  it('keeps a due date turned off after the event’s day was carried once', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '.add-event-button');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    await setEventStart(popover, card, '2026-11-21');
    modeButton(root, 'To-do').click();
    await settle([popover, card]);
    const date = () => root.querySelector<HTMLButtonElement>('.todo-due .date-field');
    expect(dueWords(root)).toBe('Tomorrow');
    dueRow(root)!.click();
    await settle([popover, card]);
    expect(date()?.value).toBe('2026-11-21');
    await pickEventDate(date()!, '2026-11-22');
    await settle([popover, card]);
    const toggle = root.querySelector<HTMLInputElement>('.todo-due input[role="switch"]')!;
    toggle.checked = false;
    toggle.dispatchEvent(new Event('change'));
    await settle([popover, card]);
    expect(date()).toBeNull();
    modeButton(root, 'Event').click();
    await settle([popover, card]);
    modeButton(root, 'To-do').click();
    await settle([popover, card]);
    expect(date()).toBeNull();
    // Moved again, the event's new day dates it again.
    modeButton(root, 'Event').click();
    await settle([popover, card]);
    await setEventStart(popover, card, '2026-11-24');
    modeButton(root, 'To-do').click();
    await settle([popover, card]);
    expect(date()?.value).toBe('2026-11-24');
  });

  it('says nothing of the toolbar’s today on a list without dates', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '.add-event-button');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    modeButton(root, 'To-do').click();
    await settle([popover, card]);
    choose(root, '.cell.calendar', SHOPPING);
    await settle([popover, card]);
    expect(root.querySelector('#todo-kept')).toBeNull();
  });

  /** Adds a to-do from +, so the form opens on To-do the next time. */
  async function rememberTodo(card: Card): Promise<void> {
    await press(card, '.add-event-button');
    last().dialogParams.shared!.added('todo');
    expect(stored()?.add).toBe('todo');
    await press(card, '.add-event-button');
    expect(last().dialogParams.shared?.mode, '+ opens on To-do').toBe('todo');
  }

  it('opens on Event from Grid’s days, whatever was added last, with a to-do due that day', async () => {
    const at = home();
    const card = await mount(
      { ...LIST_CARD, view: 'grid', day_tap_action: { action: 'add-event' } },
      at,
    );
    await rememberTodo(card);
    pressDaySpace(card, 1);
    await settle([card]);
    expect(last().dialogParams.shared?.mode).toBe('event');
    const popover = await shown(card, at);
    modeButton(popover.shadowRoot!, 'To-do').click();
    await settle([popover, card]);
    expect(dueWords(popover.shadowRoot!)).toBe('Tomorrow');
  });

  it('opens the card’s own add-event on both, on what was added last outside Grid', async () => {
    const at = home();
    for (const [view, mode] of [
      ['list', 'todo'],
      ['grid', 'event'],
    ]) {
      const card = await mount({ ...LIST_CARD, view, tap_action: { action: 'add-event' } }, at);
      await rememberTodo(card);
      const count = requests.length;
      expect($(card, '.card-tap-control')!.getAttribute('aria-label')).toBe('Add');
      $(card, '.card-tap-control')!.click();
      await settle([card]);
      expect(requests).toHaveLength(count + 1);
      expect(last().dialogParams.shared?.mode, view).toBe(mode);
      card.remove();
    }
  });

  it('keeps what Month added last across an add in Grid', async () => {
    const at = home();
    const card = await mount(
      { ...LIST_CARD, view: 'month', day_tap_action: { action: 'add-event' } },
      at,
      500,
    );
    const day = async () => {
      (card as unknown as { _runDayPress(...args: unknown[]): void })._runDayPress(
        'add',
        undefined,
        undefined,
        Date.now(),
        card,
      );
      await settle([card]);
      return last().dialogParams.shared!.mode;
    };
    const switchTo = async (view: Types.EffectiveView) => {
      await pickView(card, view);
      await settle([card]);
    };
    /** Saves one through the form, switched to a mode first where it opened on the other. */
    const save = async (mode: 'Event' | 'To-do') => {
      const popover = await shown(card, at);
      const root = popover.shadowRoot!;
      modeButton(root, mode).click();
      await settle([popover, card]);
      type(root.querySelector<HTMLTextAreaElement>('.cell.title')!, 'Bins out');
      await settle([popover, card]);
      footButton(root, 'Add').click();
      await settle([popover, card]);
      at.fake.calls[at.fake.calls.length - 1]?.resolve();
      await settle([popover, card]);
      popover.remove();
    };

    expect(await day()).toBe('event');
    await save('To-do');
    expect(at.fake.calls).toHaveLength(1);
    expect(await day()).toBe('todo');

    await switchTo('grid');
    expect(await day()).toBe('event');
    await save('Event');
    expect(at.created).toHaveLength(1);
    await switchTo('month');
    expect(await day(), 'a to-do added in Month, an event in Grid').toBe('todo');

    await save('Event');
    expect(await day()).toBe('event');
    await switchTo('grid');
    await day();
    await save('To-do');
    expect(at.fake.calls).toHaveLength(2);
    await switchTo('month');
    expect(await day(), 'an event added in Month, a to-do in Grid').toBe('event');
  });

  it('opens the to-do form for the card’s own add-event where only a list can take something', async () => {
    const at = home(false);
    const card = await mount({ ...LIST_CARD, tap_action: { action: 'add-event' } }, at);
    const control = $(card, '.card-tap-control')!;
    expect(control.getAttribute('aria-label')).toBe('Add to-do');
    control.click();
    await settle([card]);
    expect(last().dialogParams.shared).toBeUndefined();
    expect(last().dialogParams.todo).toBeDefined();
  });

  it('adds events alone from a toolbar button of the author’s own', async () => {
    const at = home();
    const card = await mount(
      {
        ...LIST_CARD,
        toolbar: {
          show: true,
          buttons: [{ name: 'New event', icon: 'mdi:plus', tap_action: { action: 'add-event' } }],
        },
      },
      at,
    );
    await press(card, '[aria-label="New event"]');
    expect(last().dialogParams.mode).toBe('new');
    expect(last().dialogParams.shared).toBeUndefined();
  });

  it('opens the Day Panel’s + on the shared form, in Grid too, due on its day', async () => {
    const at = home();
    // A timed to-do Grid has not placed yet is counted after its date, which opens the panel.
    const card = await mount(
      { ...LIST_CARD, view: 'grid', day_tap_action: { action: 'add-event' } },
      at,
      1200,
      [pushed('f1', 'Feed the cat', { due: '2026-11-21T09:00:00Z' })],
    );
    await press(card, '.grid-more');
    const panel = await shown(card, at);
    const add = panel.shadowRoot!.querySelector<HTMLElement>('.day-panel-add')!;
    expect(add.getAttribute('aria-label')).toBe('Add');
    add.click();
    await play(card);
    const params = last().dialogParams;
    expect(params.shared?.mode).toBe('event');
    // The panel lies over the grid, which shows nothing of what is added from it.
    expect(card.shadowRoot!.querySelector('.grid-new-event')).toBeNull();
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    modeButton(root, 'To-do').click();
    await settle([popover, card]);
    expect(dueWords(root)).toBe('Tomorrow');
  });
});

describe('an add that waits for its title', () => {
  const footWords = (root: ShadowRoot) =>
    [...root.querySelectorAll('.foot button')].map((each) => text(each));
  const title = (root: ShadowRoot) =>
    root.querySelector<HTMLInputElement | HTMLTextAreaElement>('.cell.title')!;
  const enter = (field: HTMLElement) =>
    field.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }),
    );

  /** Types into an opened form's title, Return or not, and says what its foot draws. */
  async function steps(popover: Popover, card: Card, at: Home): Promise<void> {
    const root = popover.shadowRoot!;
    const draw = () => settle([popover, card]);
    expect(footWords(root)).toEqual([]);
    // Close stays one Tab away, as on the event's form, for a screen reader with no Escape.
    expect(text(root.querySelector('.btn.reveal'))).toBe('Close');
    enter(title(root));
    await draw();
    type(title(root), '   ');
    await draw();
    expect(footWords(root)).toEqual([]);
    enter(title(root));
    await draw();
    expect(at.fake.calls).toEqual([]);
    expect(root.querySelector('.todo-pop-head')).not.toBeNull();
    type(title(root), 'Bins out');
    await draw();
    expect(footWords(root)).toEqual(['Cancel', 'Add']);
    type(title(root), '');
    await draw();
    expect(footWords(root)).toEqual([]);
    type(title(root), 'Bins out');
    await draw();
    enter(title(root));
    await draw();
    expect(at.fake.calls.map((call) => call.message.service_data)).toEqual([
      expect.objectContaining({ item: 'Bins out' }),
    ]);
  }

  it('draws no Cancel or Add in To-do mode until the title has text, as Event mode does', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '.add-event-button');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    expect(footWords(root)).toEqual([]);
    modeButton(root, 'To-do').click();
    await settle([popover, card]);
    await steps(popover, card, at);
  });

  it('waits the same in the to-do form alone, from a day and from the To-dos view’s +', async () => {
    for (const opener of ['day', 'view']) {
      document.body.replaceChildren();
      requests = [];
      const at = home(false);
      const card = await mount({ ...LIST_CARD, day_tap_action: { action: 'add-event' } }, at);
      if (opener === 'view') {
        await press(card, '[data-view="todos"]');
        await press(card, '.toolbar-start .add-event-button');
      } else {
        pressDaySpace(card);
        await settle([card]);
      }
      expect(last().dialogParams.shared, opener).toBeUndefined();
      await steps(await shown(card, at), card, at);
    }
  });

  it('waits the same from a list’s + in the sidebar', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    const plus = $(card, `[data-block-key="list:${CHORES}"] .todo-add-to`);
    expect(plus).not.toBeNull();
    plus!.click();
    await settle([card]);
    await steps(await shown(card, at), card, at);
  });

  it('warns when switching to a list that does not keep notes after picking priority or assignees', async () => {
    const at = home();
    const card = await mount(
      {
        ...LIST_CARD,
        profiles: [
          { id: 'anna', name: 'Anna', calendars: [ANNA] },
          { id: 'ben', name: 'Ben' },
        ],
        todos: { priority: true, assignees: true },
      },
      at,
    );
    await press(card, '.add-event-button');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    modeButton(root, 'To-do').click();
    await settle([popover, card]);
    // Pick Priority on Chores (keeps notes), then switch to Shopping (does not keep notes).
    root.querySelector<HTMLElement>('[aria-controls="todo-pick-priority-menu-list"]')!.click();
    await settle([popover, card]);
    const high = [
      ...root.querySelectorAll<HTMLElement>('#todo-pick-priority-menu [role="option"]'),
    ].find((each) => text(each)?.includes('High'));
    expect(high).toBeDefined();
    high!.click();
    await settle([popover, card]);
    root.querySelector<HTMLElement>('[aria-controls="todo-add-list-menu-list"]')!.click();
    await settle([popover, card]);
    const shopping = [
      ...root.querySelectorAll<HTMLElement>('#todo-add-list-menu [role="option"]'),
    ].find((each) => text(each)?.includes('Shopping'));
    expect(shopping).toBeDefined();
    shopping!.click();
    await settle([popover, card]);
    expect(text(root.querySelector('#todo-kept'))).toBe(
      "Assigned to and Priority won't carry over to Shopping.",
    );
  });
});

describe('a card whose calendars take no new events', () => {
  it('names + "Add to-do", and a day opens the to-do form with no switch', async () => {
    const at = home(false);
    const card = await mount({ ...LIST_CARD, day_tap_action: { action: 'add-event' } }, at);
    expect($(card, '.add-event-button')?.getAttribute('aria-label')).toBe('Add to-do');
    pressDaySpace(card);
    await settle([card]);
    const params = last().dialogParams;
    expect(params.todo).toBeDefined();
    expect(params.shared).toBeUndefined();
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    expect(root.querySelector('.todo-add-switch')).toBeNull();
    expect(dueWords(root)).toBe('Today');
    // The form says what + said: its title field, its heading and the dialog all read Add to-do.
    const title = root.querySelector('textarea.title')!;
    expect([title.getAttribute('placeholder'), title.getAttribute('aria-label')]).toEqual([
      'Add to-do',
      'Add to-do',
    ]);
    expect(root.querySelector('#popover-title')!.textContent!.trim()).toBe('Add to-do');
    expect(root.querySelector('dialog')!.getAttribute('aria-label')).toBe('Add to-do');
  });

  it('names + in the card’s language, in the words its form uses', async () => {
    const at = home(false);
    const card = await mount({ ...LIST_CARD, language: 'de' }, at);
    expect($(card, '.add-event-button')?.getAttribute('aria-label')).toBe('Aufgabe hinzufügen');
  });

  it('draws neither while the card is edited', async () => {
    const at = home(false);
    const card = await mount({ ...LIST_CARD, day_tap_action: { action: 'add-event' } }, at);
    card.editMode = true;
    await settle([card]);
    expect(card.shadowRoot!.querySelectorAll('.day-opens-apart')).toHaveLength(0);
    $(card, '.add-event-button')?.click();
    await settle([card]);
    expect(requests).toEqual([]);
  });
});

describe('a write that finishes after its showing', () => {
  it('lets a to-do session close only the showing it was drawn in', async () => {
    const popover = document.createElement(EVENT_POPOVER_TAG) as Popover;
    let late: (() => void) | undefined;
    const params = (keep: boolean): PopoverModel.PopoverParams => ({
      mode: 'event',
      todo: {
        render: (close) => {
          if (keep) late ??= close;
          return html`<p>To-do</p>`;
        },
        dispose: () => {},
      },
      calendarId: '',
      calendars: [],
      canEdit: false,
      canDelete: false,
      updated: () => undefined,
      language: 'en',
      hour24: true,
      dark: false,
    });
    popover.showDialog(params(true));
    document.body.appendChild(popover);
    await settle([popover]);
    expect(late).toBeDefined();
    popover.showDialog(params(false));
    await settle([popover]);
    late!();
    for (let step = 0; step < 20; step += 1) {
      vi.advanceTimersByTime(50);
      await settle([popover], 1);
    }
    expect(popover.shadowRoot!.querySelector('dialog')?.open).toBe(true);
  });

  it('remembers no mode for an event saved after its showing went away', async () => {
    const at = home(true, true);
    const card = await mount(LIST_CARD, at);
    await press(card, '.add-event-button');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    type(root.querySelector<HTMLInputElement | HTMLTextAreaElement>('.cell.title')!, 'Swimming');
    await settle([popover, card]);
    footButton(root, 'Add').click();
    await settle([popover, card]);
    expect(at.holding).toHaveLength(1);
    popover.remove();
    await settle([card]);
    at.holding[0]();
    await settle([card]);
    expect(at.created).toHaveLength(1);
    expect(stored()?.add).toBeUndefined();
  });

  it('closes nothing once the popover has closed and opened again', async () => {
    const at = home();
    const card = await mount(LIST_CARD, at);
    await press(card, '.add-event-button');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    modeButton(root, 'To-do').click();
    await settle([popover, card]);
    type(root.querySelector<HTMLInputElement | HTMLTextAreaElement>('.cell.title')!, 'Bins out');
    await settle([popover, card]);
    footButton(root, 'Add').click();
    await settle([popover, card]);
    expect(at.fake.calls).toHaveLength(1);
    footButton(root, 'Cancel').click();
    await vi.advanceTimersByTimeAsync(1000);
    await settle([popover, card]);

    // The same element shows the next one, as Home Assistant's dialog manager reuses it.
    await press(card, '.add-event-button');
    await shown(card, at, popover);
    expect(root.querySelector('dialog')?.open).toBe(true);
    at.fake.calls[0].resolve();
    await vi.advanceTimersByTimeAsync(1000);
    await settle([popover, card]);
    expect(root.querySelector('dialog')?.open).toBe(true);
    expect(root.querySelector('.todo-add-switch')).not.toBeNull();
  });
});

/**
 * The switch's shape (backlog item 522): a pill track holding pill modes, the shape the toolbar's
 * view switcher draws, where track and segments are each rounded to half their height. The
 * switch's height follows the pointer (28 px, 44 px for a finger), so it is rounded as a pill is
 * at any height rather than to a half it would have to restate.
 */
describe('the Event | To-do switch’s shape', () => {
  const at = (sheet: string, selector: string, property: string, media: string[] = []) =>
    declarations(sheet)
      .filter(
        (each) =>
          each.selectors.includes(selector) &&
          each.property === property &&
          each.at.join('|') === media.join('|'),
      )
      .map((each) => each.value);

  it('rounds the view switcher’s track and segments to half their height', () => {
    const sheet = cardStyles.cssText;
    for (const selector of ['.view-switcher', '.view-switcher-segment']) {
      const [radius] = at(sheet, selector, 'border-radius');
      const [height] = at(sheet, selector, 'height');
      expect(parseFloat(radius) * 2, selector).toBe(parseFloat(height));
    }
  });

  it('draws its track and its modes as pills, whatever height the pointer gives them', () => {
    const sheet = todoStyles(css).cssText;
    for (const selector of ['.todo-add-switch', '.todo-add-mode']) {
      expect(at(sheet, selector, 'border-radius'), selector).toEqual(['999px']);
    }
    expect(at(sheet, '.todo-add-mode', 'min-block-size', ['@media (pointer: coarse)'])).toEqual([
      '44px',
    ]);
  });

  it('draws its track and the shown mode where colors are forced, which drop their fills', () => {
    const sheet = todoStyles(css).cssText;
    const forced = ['@media (forced-colors: active)'];
    expect(at(sheet, '.todo-add-switch', 'outline', forced)).toEqual(['1px solid CanvasText']);
    const pressed = ".todo-add-mode[aria-pressed='true']:not(:focus-visible)";
    expect(at(sheet, pressed, 'outline', forced)).toEqual(['2px solid Highlight']);
    expect(at(sheet, pressed, 'outline-offset', forced)).toEqual(['-2px']);
  });
});

describe('the labels of the form’s fields', () => {
  /** Everyone's calendar and lists, so the form draws Priority and Assigned to as well. */
  const PROFILES_CARD = {
    config_version: 8,
    entities: undefined,
    profiles: [
      { id: 'anna', name: 'Anna', calendars: [ANNA], todo_lists: [CHORES] },
      { id: 'ben', name: 'Ben', todo_lists: [SHOPPING] },
    ],
    view: 'todos',
    toolbar: { show: true },
  };

  it('draws every one in the panel’s own text, on, off, open and folded', async () => {
    const at = home();
    const card = await mount(PROFILES_CARD, at);
    await press(card, '.toolbar-start .add-event-button');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    const click = async (selector: string, index = 0) => {
      root.querySelectorAll<HTMLElement>(selector)[index].click();
      await settle([popover, card]);
    };
    const rest = ['List', 'Priority', 'Assigned to'];
    expect(labelsAlike(root, 'no due date')).toEqual(['Due date', ...rest]);
    await click('.todo-due .switch');
    expect(labelsAlike(root, 'a due date')).toEqual(['Due date', 'Time', ...rest]);
    await click('.todo-due .switch', 1);
    expect(labelsAlike(root, 'a time')).toEqual(['Due date', 'Time', ...rest]);
    await click('.todo-due button.done');
    expect(labelsAlike(root, 'folded')).toEqual(rest);

    modeButton(root, 'Event').click();
    await settle([popover, card]);
    expect(labelsAlike(root, 'an event')).toEqual(['Calendar']);
    await click('button.cell.time');
    expect(labelsAlike(root, 'its times')).toEqual([
      'All day',
      'Start',
      'End',
      'Repeat',
      'Calendar',
    ]);
    choose(root, '.bounds ~ .row', 'monthly');
    await settle([popover, card]);
    expect(labelsAlike(root, 'repeating')).toHaveLength(8);
    await click('.time .switch');
    expect(labelsAlike(root, 'all day')).toHaveLength(8);
  });

  it('draws them so in a to-do’s details', async () => {
    const at = home();
    const card = await mount(PROFILES_CARD, at, 1200, [pushed('w1', 'Water the plants')]);
    await press(card, '.todo-row .todo-info');
    const popover = await shown(card, at);
    const root = popover.shadowRoot!;
    const rest = ['List', 'Priority', 'Assigned to'];
    expect(labelsAlike(root, 'undated')).toEqual(['Due date', ...rest]);
    dueRow(root)!.click();
    await settle([popover, card]);
    expect(labelsAlike(root, 'open')).toEqual(['Due date', ...rest]);
    root.querySelector<HTMLElement>('.todo-due .switch')!.click();
    await settle([popover, card]);
    expect(labelsAlike(root, 'dated')).toEqual(['Due date', 'Time', ...rest]);
  });
});
