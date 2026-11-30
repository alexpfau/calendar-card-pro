/**
 * A list's add row in the To-dos view (spec §7.6, backlog item 502): it opens into a small form on
 * focus, offering only what the list keeps; Return adds and keeps it open for the next one; Escape
 * steps back; blur keeps the draft; the draft's (i) carries it into the full form; and a row's (i)
 * is drawn in the To-dos view only, out of the Tab order. Only Home Assistant is a fake.
 */

import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { presets, weekendDays } from '../src/todos/add-row';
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
const TASKS = 'todo.tasks';
const TIMED = 'todo.timed';
const NOTED = 'todo.noted';

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

/**
 * Chores keeps everything (127); Shopping titles alone (15); Tasks dates and notes, no times (87);
 * Timed a date only with a time (103); Noted notes and no dates (79).
 */
const LISTS = {
  [CHORES]: { state: '1', attributes: { supported_features: 127, friendly_name: 'Chores' } },
  [SHOPPING]: { state: '1', attributes: { supported_features: 15, friendly_name: 'Shopping' } },
  [TASKS]: { state: '0', attributes: { supported_features: 87, friendly_name: 'Tasks' } },
  [TIMED]: { state: '0', attributes: { supported_features: 103, friendly_name: 'Timed' } },
  [NOTED]: { state: '0', attributes: { supported_features: 79, friendly_name: 'Noted' } },
};

function home() {
  const fake = fakeTodoHass({ lists: LISTS });
  const hass = {
    ...fake.hass,
    states: {
      ...fake.hass.states,
      [ANNA]: {
        entity_id: ANNA,
        state: 'off',
        attributes: { friendly_name: 'Anna' },
        last_changed: '2026-11-20T08:00:00Z',
      },
    },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {},
    callApi: () => Promise.resolve([]),
    callService: () => {},
  } as unknown as Types.Hass;
  return { fake, hass };
}

type Home = ReturnType<typeof home>;

let recorder: Recorder;
let requests: Array<{ dialogTag: string; dialogParams: unknown }>;

beforeEach(() => {
  requests = [];
  recorder = new Recorder();
  vi.useFakeTimers();
  // A Friday.
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  recorder.install();
});

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  recorder.uninstall();
});

async function loaded(card: Card): Promise<void> {
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([card]);
}

/** A card on the To-dos view, on one list, every list delivered. */
async function onList(
  listId: string,
  at: Home,
  config: Record<string, unknown> = {},
): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro',
    entities: [ANNA],
    todo_lists: Object.keys(LISTS),
    view: 'todos',
    toolbar: { show: true },
    ...config,
  });
  card.hass = at.hass;
  card.addEventListener('show-dialog', (ev) =>
    requests.push((ev as Event & { detail: (typeof requests)[number] }).detail),
  );
  document.body.appendChild(card);
  await settle([card]);
  deliverWidth(card, 1200);
  vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
  await settle([card]);
  await loaded(card);
  at.fake.push(CHORES, [pushed('w1', 'Water the plants'), pushed('d1', 'Dust the shelves')]);
  at.fake.push(SHOPPING, [pushed('m1', 'Milk')]);
  for (const id of [TASKS, TIMED, NOTED]) at.fake.push(id, []);
  await settle([card]);
  if ((config.view ?? 'todos') !== 'todos') return card;
  $(card, `.todo-rail-row[data-at="list:${listId}"]`)!.click();
  await settle([card]);
  return card;
}

const $ = <T extends HTMLElement = HTMLElement>(card: Card, selector: string) =>
  card.shadowRoot!.querySelector<T>(selector);
const $$ = (card: Card, selector: string) => [
  ...card.shadowRoot!.querySelectorAll<HTMLElement>(selector),
];
const text = (element: Element | null | undefined) =>
  element?.textContent?.replace(/\s+/g, ' ').trim();

const field = (card: Card) => $<HTMLInputElement>(card, '.todo-add-field')!;
const notes = (card: Card) => $<HTMLTextAreaElement>(card, '.todo-add-notes');

/** Focuses the row's title, as a press or Tab does. */
async function open(card: Card): Promise<void> {
  field(card).focus();
  field(card).dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
  await settle([card]);
}

/** Types into a field of the row. */
async function type(card: Card, box: HTMLInputElement | HTMLTextAreaElement, words: string) {
  box.value = words;
  box.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  await settle([card]);
}

/** Presses a key in an element; returns the event. */
async function key(card: Card, target: Element, name: string, init: KeyboardEventInit = {}) {
  const ev = new KeyboardEvent('keydown', {
    key: name,
    bubbles: true,
    composed: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(ev);
  await settle([card]);
  return ev;
}

/** The chips' words in order: buttons, set chips and fields alike. */
const chips = (card: Card) =>
  $$(card, '.todo-add-chips > .todo-chip').map((chip) =>
    chip instanceof HTMLInputElement ? `[${chip.type}]` : text(chip),
  );

/** Presses the chip whose words are given. */
async function chip(card: Card, words: string): Promise<void> {
  const target = $$(card, '.todo-add-chips .todo-chip').find((each) => text(each) === words);
  expect(target, words).toBeDefined();
  target!.click();
  await settle([card]);
}

const calls = (at: Home) =>
  at.fake.calls.map((call) => [call.message.service, call.message.service_data]);

describe('the add row opens with what its list keeps', () => {
  it('stays one line at rest, and opens on focus', async () => {
    const card = await onList(CHORES, home());
    expect($(card, '.todo-add-more')).toBeNull();
    expect(field(card).placeholder).toBe('Add item');
    await open(card);
    expect($(card, '.todo-add-row')!.classList.contains('open')).toBe(true);
    expect(notes(card)?.getAttribute('aria-label')).toBe('Notes');
    expect(chips(card)).toEqual(['Today', 'Tomorrow', 'This Weekend', 'Next Week', 'Pick a Date…']);
    expect($<HTMLButtonElement>(card, '.todo-add-send')!.disabled).toBe(true);
    expect($(card, '.todo-add-info')?.getAttribute('aria-label')).toBe('More options');
  });

  it('names each day chip with its date, once', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    expect(
      $$(card, '.todo-add-chips > button.todo-chip')
        .slice(0, 4)
        .map((chip) => chip.getAttribute('aria-label')),
    ).toEqual([
      'Today, Friday, November 20',
      'Tomorrow, Saturday, November 21',
      'This Weekend, Saturday, November 21',
      // English weeks start on Sunday where nothing says otherwise.
      'Next Week, Sunday, November 22',
    ]);
  });

  it.each([
    ['Chores', CHORES, true, true, ['Tomorrow', 'Add Time']],
    ['Tasks', TASKS, true, true, ['Tomorrow']],
    ['Timed', TIMED, true, true, ['Tomorrow', '[time]', 'Required']],
    ['Noted', NOTED, true, false, []],
    ['Shopping', SHOPPING, false, false, []],
  ])(
    'on %s: notes %s, dates %s, then %j once a date is set',
    async (_, listId, hasNotes, dates, set) => {
      const card = await onList(listId, home());
      await open(card);
      expect(notes(card) !== null).toBe(hasNotes);
      expect(chips(card).length > 0).toBe(dates);
      if (!dates) {
        expect($(card, '.todo-add-chips')).not.toBeNull();
        return;
      }
      await chip(card, 'Tomorrow');
      expect([...chips(card), ...$$(card, '.todo-add-required').map(text)]).toEqual(set);
    },
  );
});

describe('the add row’s direction', () => {
  it('takes the card’s direction while a field is empty, and its text’s once typed', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    expect([field(card).getAttribute('dir'), notes(card)!.getAttribute('dir')]).toEqual([
      null,
      null,
    ]);
    await type(card, field(card), 'לקנות נורות');
    await type(card, notes(card)!, 'Blue');
    expect([field(card).getAttribute('dir'), notes(card)!.getAttribute('dir')]).toEqual([
      'auto',
      'auto',
    ]);
  });
});

describe('sending', () => {
  it('sends the title, notes and date, and stays open, emptied, for the next', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await type(card, notes(card)!, 'The blue one');
    await chip(card, 'Tomorrow');
    expect(chips(card)[0]).toBe('Tomorrow');
    expect($(card, '.todo-chip-set')?.getAttribute('aria-label')).toBe('Due date, Tomorrow');
    notes(card)!.focus();
    await key(card, notes(card)!, 'Enter');
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Bins in', due_date: '2026-11-21', description: 'The blue one' }],
    ]);
    expect(field(card).value).toBe('');
    expect(notes(card)!.value).toBe('');
    expect(chips(card)).toEqual(['Today', 'Tomorrow', 'This Weekend', 'Next Week', 'Pick a Date…']);
    expect($(card, '.todo-add-row')!.classList.contains('open')).toBe(true);
    expect(card.shadowRoot!.activeElement).toBe(field(card));
    expect($$(card, '.todo-pending-row').map(text)).toEqual(['Bins in Tomorrow · Adding…']);
  });

  it('starts a line with Shift+Return in the notes, and sends nothing', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    const ev = await key(card, notes(card)!, 'Enter', { shiftKey: true });
    expect(ev.defaultPrevented).toBe(false);
    expect(at.fake.calls).toEqual([]);
  });

  it('sends nothing while an input method composes, or with no title', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await key(card, field(card), 'Enter');
    await type(card, field(card), 'Bins in');
    await key(card, field(card), 'Enter', { isComposing: true });
    expect(at.fake.calls).toEqual([]);
  });

  it('adds a time where the list keeps one', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await chip(card, 'Tomorrow');
    await chip(card, 'Add Time');
    const time = $<HTMLInputElement>(card, '.todo-add-time')!;
    time.value = '18:30';
    time.dispatchEvent(new Event('change', { bubbles: true }));
    await settle([card]);
    expect($(card, '.todo-chip-set')?.getAttribute('aria-label')).toBe('Due date, Tomorrow, 18:30');
    await key(card, field(card), 'Enter');
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Bins in', due_datetime: '2026-11-21T18:30:00+00:00' }],
    ]);
  });

  it('asks for the time a list needs with its date, and sends once it has one', async () => {
    const at = home();
    const card = await onList(TIMED, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await chip(card, 'Tomorrow');
    await key(card, field(card), 'Enter');
    expect(at.fake.calls).toEqual([]);
    const time = $<HTMLInputElement>(card, '.todo-add-time')!;
    expect(time.getAttribute('aria-invalid')).toBe('true');
    expect($(card, '.todo-add-required.todo-error')).not.toBeNull();
    time.value = '07:15';
    time.dispatchEvent(new Event('change', { bubbles: true }));
    await settle([card]);
    await key(card, field(card), 'Enter');
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Bins in', due_datetime: '2026-11-21T07:15:00+00:00' }],
    ]);
  });

  it('sends notes and a date on a locked card, where adding stays', async () => {
    const at = home();
    const card = await onList(CHORES, at, { todos: { allow_edit: false, allow_delete: false } });
    await open(card);
    await type(card, field(card), 'Bins in');
    await type(card, notes(card)!, 'Blue');
    await chip(card, 'Today');
    await key(card, field(card), 'Enter');
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Bins in', due_date: '2026-11-20', description: 'Blue' }],
    ]);
  });

  it('says a picked day that has passed is overdue, on the chip and the pending row', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await chip(card, 'Pick a Date…');
    const date = $<HTMLInputElement>(card, '.todo-add-date')!;
    date.value = '2026-11-18';
    date.dispatchEvent(new Event('change', { bubbles: true }));
    await settle([card]);
    const set = $(card, '.todo-chip-set')!;
    expect([set.classList.contains('todo-overdue'), text(set)]).toEqual([true, 'Overdue, Wed 18']);
    await key(card, field(card), 'Enter');
    const row = $(card, '.todo-pending-row')!;
    expect([row.classList.contains('todo-overdue'), text(row)]).toEqual([
      true,
      'Bins in Overdue, Wed 18 · Adding…',
    ]);
  });

  it('puts a refused add back in an empty row when its row is pressed', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    at.fake.emit('disconnected');
    await open(card);
    await type(card, field(card), 'Bins in');
    await type(card, notes(card)!, 'Blue');
    await chip(card, 'Tomorrow');
    await key(card, field(card), 'Enter');
    expect($$(card, '.todo-pending-row.todo-failed').map(text)).toEqual([
      'Bins in Tomorrow · Not saved: offline',
    ]);
    $(card, '.todo-pending-row.todo-failed')!.click();
    await settle([card]);
    expect([field(card).value, notes(card)!.value, chips(card)[0]]).toEqual([
      'Bins in',
      'Blue',
      'Tomorrow',
    ]);
  });
});

describe('the days the chips name', () => {
  it('follows the card’s first day of the week for Next Week', async () => {
    for (const [first, day] of [
      ['monday', '2026-11-23'],
      ['sunday', '2026-11-22'],
    ]) {
      const at = home();
      const card = await onList(CHORES, at, { first_day_of_week: first });
      await open(card);
      await type(card, field(card), 'Bins in');
      await chip(card, 'Next Week');
      await key(card, field(card), 'Enter');
      expect(calls(at), first).toEqual([['add_item', { item: 'Bins in', due_date: day }]]);
      card.remove();
    }
  });

  it('names a weekend from the language’s week, today within it', () => {
    // Friday, November 20, 2026.
    const friday = new Date(2026, 10, 20, 10);
    const iso = (day: Date) => `${day.getMonth() + 1}-${day.getDate()}`;
    const days = (now: Date, first: number, weekend: number[]) =>
      Object.values(presets(now, first, weekend)).map(iso);
    expect(days(friday, 1, [6, 0])).toEqual(['11-20', '11-21', '11-21', '11-23']);
    expect(days(friday, 0, [5, 6])).toEqual(['11-20', '11-21', '11-20', '11-22']);
    expect(days(new Date(2026, 10, 22, 10), 1, [6, 0])).toEqual([
      '11-22',
      '11-23',
      '11-22',
      '11-23',
    ]);
    expect(weekendDays('en-US')).toEqual([6, 0]);
    // Read from the browser's week data, which puts Israel's weekend on Friday and Saturday.
    expect(weekendDays('he')).toEqual([5, 6]);
    expect(weekendDays('not a tag')).toEqual([6, 0]);
  });
});

describe('stepping back', () => {
  it('clears the draft on Escape, then closes the row, then lets Escape go on', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    await type(card, field(card), 'Bins in');
    await chip(card, 'Tomorrow');
    let ev = await key(card, field(card), 'Escape');
    expect([ev.defaultPrevented, field(card).value, chips(card)[0]]).toEqual([true, '', 'Today']);
    expect($(card, '.todo-add-more')).not.toBeNull();
    ev = await key(card, field(card), 'Escape');
    expect([ev.defaultPrevented, $(card, '.todo-add-more')]).toEqual([true, null]);
    ev = await key(card, field(card), 'Escape');
    expect(ev.defaultPrevented).toBe(false);
  });

  it('closes an empty row from its notes, and keeps it closed as focus goes back', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    notes(card)!.focus();
    const ev = await key(card, notes(card)!, 'Escape');
    expect([ev.defaultPrevented, $(card, '.todo-add-more')]).toEqual([true, null]);
    expect(card.shadowRoot!.activeElement).toBe(field(card));
  });

  it('closes an empty time field first, and clears a set time’s draft with one more press', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    await type(card, field(card), 'Bins in');
    await chip(card, 'Tomorrow');
    await chip(card, 'Add Time');
    await key(card, $(card, '.todo-add-time')!, 'Escape');
    expect([$(card, '.todo-add-time'), chips(card)]).toEqual([null, ['Tomorrow', 'Add Time']]);

    await chip(card, 'Add Time');
    const time = $<HTMLInputElement>(card, '.todo-add-time')!;
    time.value = '18:30';
    time.dispatchEvent(new Event('change', { bubbles: true }));
    await settle([card]);
    await key(card, field(card), 'Escape');
    expect([field(card).value, chips(card)[0]]).toEqual(['', 'Today']);
  });

  it('keeps the row open while a press on a chip blurs the title, as WebKit’s does', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    const tomorrow = $$(card, '.todo-add-chips .todo-chip').find(
      (each) => text(each) === 'Tomorrow',
    )!;
    tomorrow.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    field(card).blur();
    field(card).dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget: null }),
    );
    await settle([card]);
    expect(tomorrow.isConnected).toBe(true);
    tomorrow.click();
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(0);
    await settle([card]);
    expect(chips(card)[0]).toBe('Tomorrow');
  });

  it('closes a row a press left once the press is over, where nothing in it took focus', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    $(card, '.todo-add-more')!.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, composed: true }),
    );
    field(card).blur();
    field(card).dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget: null }),
    );
    await settle([card]);
    expect($(card, '.todo-add-more')).not.toBeNull();
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(0);
    await settle([card]);
    expect($(card, '.todo-add-more')).toBeNull();
  });

  it('closes an open date field first, and keeps the draft', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    await type(card, field(card), 'Bins in');
    await chip(card, 'Pick a Date…');
    const ev = await key(card, $(card, '.todo-add-date')!, 'Escape');
    expect([ev.defaultPrevented, $(card, '.todo-add-date'), field(card).value]).toEqual([
      true,
      null,
      'Bins in',
    ]);
  });

  it('keeps a draft open when focus leaves, and closes an empty one', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    await type(card, field(card), 'Bins in');
    const away = $(card, '.todo-rail-row')!;
    away.focus();
    field(card).dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget: away }),
    );
    await settle([card]);
    expect([field(card).value, $(card, '.todo-add-more') !== null]).toEqual(['Bins in', true]);

    await type(card, field(card), '');
    field(card).dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget: away }),
    );
    await settle([card]);
    expect($(card, '.todo-add-more')).toBeNull();
  });
});

describe('the (i)', () => {
  /** Shows the last popover asked for, as Home Assistant does. */
  async function popover(card: Card, at: Home): Promise<ShadowRoot> {
    const request = requests[requests.length - 1];
    const element = document.createElement(request.dialogTag) as Card & {
      showDialog(params: unknown): void;
    };
    element.hass = at.hass;
    element.showDialog(request.dialogParams);
    document.body.appendChild(element);
    await settle([element, card]);
    return element.shadowRoot!;
  }

  it('carries the draft into the full form, which empties the row once it adds', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await type(card, notes(card)!, 'The blue one');
    await chip(card, 'Tomorrow');
    $(card, '.todo-add-info')!.click();
    await settle([card]);
    const root = await popover(card, at);
    expect(root.querySelector<HTMLTextAreaElement>('textarea.cell.title')?.value).toBe('Bins in');
    const description = root.querySelector<HTMLTextAreaElement>('textarea.cell.notes');
    expect(description?.value).toBe('The blue one');
    [...root.querySelectorAll<HTMLButtonElement>('button')]
      .find((each) => text(each) === 'Add')!
      .click();
    await settle([card]);
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Bins in', due_date: '2026-11-21', description: 'The blue one' }],
    ]);
    at.fake.calls[0].resolve();
    await settle([card]);
    expect(field(card).value).toBe('');
  });

  it('carries a day picked on a list that needs a time, for the form to ask for the time', async () => {
    const at = home();
    const card = await onList(TIMED, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await chip(card, 'Tomorrow');
    $(card, '.todo-add-info')!.click();
    await settle([card]);
    const root = await popover(card, at);
    expect(root.querySelector<HTMLInputElement>('.todo-due input[type="date"]')?.value).toBe(
      '2026-11-21',
    );
  });

  it('draws a row’s (i) in the To-dos view only, out of the Tab order, opening its details', async () => {
    const at = home();
    const card = await onList(CHORES, at, { view: 'month' });
    expect($$(card, '.todo-sb .todo-row').length).toBeGreaterThan(0);
    expect($$(card, '.todo-sb .todo-info')).toEqual([]);
    $(card, '[data-view="todos"]')!.click();
    await settle([card]);
    $(card, `.todo-rail-row[data-at="list:${CHORES}"]`)!.click();
    await settle([card]);
    const infos = $$(card, '.todo-rows .todo-row > .todo-info');
    expect(infos.length).toBe($$(card, '.todo-rows .todo-row').length);
    expect(infos.map((each) => each.getAttribute('tabindex'))).toEqual(['-1', '-1']);
    infos[1].click();
    await settle([card]);
    const root = await popover(card, at);
    expect(root.querySelector<HTMLTextAreaElement>('textarea.cell.title')?.value).toBe(
      'Dust the shelves',
    );
  });

  it('draws the open row, its chips, Add and their icons in system colors where colors are forced', () => {
    const sheet = todoStyles(css).cssText.replace(/\s+/g, ' ');
    const forced = sheet.slice(sheet.indexOf('@media (forced-colors: active)'));
    for (const rule of [
      '.todo-add-row.open { outline: 1px solid CanvasText; }',
      '.todo-chip, .todo-add-send { border: 1px solid ButtonText; }',
      '.todo-chip .todo-icon, .todo-add-info .todo-icon, .todo-info .todo-icon { color: inherit; }',
      '.todo-chip-set { border-color: Highlight; }',
      '.todo-add-field:focus-visible, .todo-add-notes:focus-visible { outline: 2px solid Highlight; }',
    ])
      expect(forced).toContain(rule);
  });

  it('gives a finger 44 px for each chip, its × and Add', () => {
    const sheet = todoStyles(css).cssText.replace(/\s+/g, ' ');
    const coarse = sheet.slice(sheet.indexOf('@media (pointer: coarse)'));
    for (const rule of [
      '.todo-chip { min-block-size: 44px;',
      '.todo-chip-clear { inline-size: 44px; block-size: 44px; }',
      // Two classes: .todo-button, which sets 36 px, comes later in the sheet.
      '.todo-button.todo-add-send { min-block-size: 44px;',
    ])
      expect(coarse).toContain(rule);
    expect(sheet.indexOf('.todo-button {')).toBeGreaterThan(
      sheet.indexOf('@media (pointer: coarse)'),
    );
  });

  it('draws a row’s (i) only for a pointer that hovers, while the row is hovered or holds focus', () => {
    const sheet = todoStyles(css).cssText.replace(/\s+/g, ' ');
    // Their own 44 px round button, which no other rule of the sheet draws for them.
    expect(sheet).toContain(
      '.todo-add-info, .todo-info { flex: none; display: grid; place-items: center; inline-size: 44px; block-size: 44px; padding: 0; border: 0; border-radius: 50%; background: none;',
    );
    // Centered in the row, as the row's text and ring stand on their baseline (backlog item 512).
    expect(sheet).toContain('.todo-row > .todo-info { display: none; align-self: center; }');
    expect(sheet).toContain(
      '@media (hover: hover) { .todo-row > .todo-info { display: grid; visibility: hidden; } .todo-row:hover > .todo-info, .todo-row:focus-within > .todo-info { visibility: visible; } }',
    );
  });
});

describe('Notes, in every to-do form (backlog item 505)', () => {
  it('names a to-do’s notes Notes in its details', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    $(card, '.todo-rows .todo-row .todo-body')!.click();
    await settle([card]);
    const request = requests[requests.length - 1];
    const element = document.createElement(request.dialogTag) as Card & {
      showDialog(params: unknown): void;
    };
    element.hass = at.hass;
    element.showDialog(request.dialogParams);
    document.body.appendChild(element);
    await settle([element, card]);
    const box = element.shadowRoot!.querySelector<HTMLTextAreaElement>('textarea:not(.title)');
    expect([box?.getAttribute('aria-label'), box?.placeholder]).toEqual(['Notes', 'Notes']);
  });
});
