/**
 * A list's add row in the To-dos view (spec §7.6, backlog items 502, 543 and 562): it opens into a
 * small form on focus, offering only what the list keeps, its date and time in menus of presets;
 * Return in the title adds and keeps it open for the next one, Add closes it, Return in the notes
 * starts a line; Cancel discards; Escape steps back; a press elsewhere keeps the draft, which
 * outlives switching list, destination and layout; the draft's (i) carries it into the full form;
 * and a row's (i) is drawn in the To-dos view only, out of the Tab order. Only Home Assistant is a
 * fake.
 */

import { css } from 'lit';
import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import '../src/calendar-card-pro';
import { declarations } from './helpers/css-declarations';
import { pickDatePickerDay, readDatePicker } from './helpers/event-date-picker';
import { fakeTodoHass, pushed } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type * as Types from '../src/config/types';
import { closeMenu } from '../src/rendering/menu';
import { PRESS_CLICK_WAIT, presets } from '../src/todos/add-row';
import { retire } from '../src/todos/motion';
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

const field = (card: Card) => $<HTMLTextAreaElement>(card, '.todo-add-field')!;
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

/** The date or time button, or its native field while a menu's last row has it open. */
const picker = (card: Card, which: 'date' | 'time') =>
  $(card, `.todo-picker[data-picker="${which}"], .todo-add-${which}`);

/** The pills Priority and Assigned to are not: the date and time, the list and the notes. */
const DUE_PILLS =
  '.todo-add-pickers > :not(.todo-picker-priority, .todo-picker-assignees, .todo-pill-clear, dialog)';

/**
 * A pill's words, or its name where it is its icon alone (backlog item 847), or a native field's
 * type while it is open.
 */
const pillWords = (each: Element) =>
  each instanceof HTMLInputElement
    ? `[${each.type}]`
    : each.classList.contains('todo-picker-bare')
      ? each.getAttribute('aria-label')
      : text(each.querySelector('.todo-picker-words') ?? each);

/** The words of the date and time buttons, then "Required" where it shows, in order. */
const pickers = (card: Card) => $$(card, DUE_PILLS).map(pillWords);

/** A menu: its dialog, and its rows' words in order. */
const menu = (card: Card, which: 'date' | 'time') =>
  $<HTMLDialogElement>(card, `dialog[data-menu="${which}"]`);
const rows = (card: Card, which: 'date' | 'time') =>
  [...(menu(card, which)?.querySelectorAll<HTMLElement>('.layout-menu-row') ?? [])].map((row) =>
    text(row.querySelector('.layout-menu-label')),
  );

/** Opens a menu with its button and picks its row with the words given, as a press does. */
async function choose(card: Card, which: 'date' | 'time', words: string): Promise<void> {
  const button = $(card, `.todo-picker[data-picker="${which}"]`);
  expect(button, which).not.toBeNull();
  button!.click();
  await settle([card]);
  expect(menu(card, which)?.open, `${which} menu`).toBe(true);
  const row = [...menu(card, which)!.querySelectorAll<HTMLElement>('.layout-menu-row')].find(
    (each) => text(each.querySelector('.layout-menu-label')) === words,
  );
  expect(row, words).toBeDefined();
  row!.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
  await settle([card]);
}

/**
 * Sets a native field as the browser's picker does: a value and its `change`, with no key behind
 * them; the row takes it a task later.
 */
async function pickedTime(card: Card, value: string): Promise<void> {
  const box = $<HTMLInputElement>(card, '.todo-add-time')!;
  box.value = value;
  box.dispatchEvent(new Event('input', { bubbles: true }));
  box.dispatchEvent(new Event('change', { bubbles: true }));
  await vi.advanceTimersByTimeAsync(0);
  await settle([card]);
}

/**
 * Types into a native field key by key as Chromium does: a digit's value is taken inside its
 * `keypress`, an arrow's inside its `keydown`, each firing `input` and `change` there as soon as
 * every part holds a number, so a time typed 0, 9, 3, 0 reads '', '', 09:03, then 09:30. The key's
 * down and its press come as two tasks.
 */
async function typeKeys(
  card: Card,
  box: HTMLInputElement,
  keys: Array<[string, string]>,
  engine: 'chromium' | 'webkit' = 'chromium',
) {
  const takes = (value: string) => {
    if (value === box.value) return;
    box.value = value;
    box.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    // WebKit fires `change` only as focus leaves.
    if (engine === 'chromium') box.dispatchEvent(new Event('change', { bubbles: true }));
  };
  for (const [name, value] of keys) {
    const init = { key: name, bubbles: true, composed: true, cancelable: true };
    const arrow = name.startsWith('Arrow');
    box.dispatchEvent(new KeyboardEvent('keydown', init));
    if (arrow) takes(value);
    await vi.advanceTimersByTimeAsync(0);
    if (!arrow) {
      box.dispatchEvent(new KeyboardEvent('keypress', init));
      takes(value);
    }
    box.dispatchEvent(new KeyboardEvent('keyup', init));
    await vi.advanceTimersByTimeAsync(0);
    await settle([card]);
  }
}

/**
 * Types into a time field as WebKit does, measured in Safari 27.2 with real keys: Tab moves among
 * the hour, minute and AM/PM, and a digit joins the preceding one only if the part allows it.
 * The value stays empty until every part is set. Then each key fires `input` after `keypress`;
 * `change` comes only as focus leaves, which a test sends itself.
 */
async function webkitKeys(card: Card, box: HTMLInputElement, keys: string[]): Promise<void> {
  const pad = (n: number) => String(n).padStart(2, '0');
  const set = /^(\d{2}):(\d{2})$/.exec(box.value)?.map(Number);
  const parts: Array<number | undefined> = set
    ? [set[1] % 12 || 12, set[2], set[1] >= 12 ? 1 : 0]
    : [undefined, undefined, undefined];
  const max = [12, 59];
  let at = 0;
  let typed = '';
  for (const name of keys) {
    const init = { key: name, bubbles: true, composed: true, cancelable: true };
    box.dispatchEvent(new KeyboardEvent('keydown', init));
    if (name === 'Tab') {
      at += 1;
      typed = '';
    } else {
      box.dispatchEvent(new KeyboardEvent('keypress', init));
      if (at === 2) parts[2] = /^p$/i.test(name) ? 1 : 0;
      else {
        typed = Number(typed + name) <= max[at] ? typed + name : name;
        parts[at] = Number(typed);
      }
      if (parts.every((part) => part !== undefined)) {
        const [hour, minute, pm] = parts as number[];
        box.value = `${pad((hour % 12) + pm * 12)}:${pad(minute)}`;
        box.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      }
    }
    box.dispatchEvent(new KeyboardEvent('keyup', init));
    await vi.advanceTimersByTimeAsync(0);
    await settle([card]);
  }
}

const calls = (at: Home) =>
  at.fake.calls.map((call) => [call.message.service, call.message.service_data]);

describe('the add row opens with what its list keeps', () => {
  it('reads Add to-do in the card’s language, whatever Home Assistant calls an item', async () => {
    const at = home();
    at.hass = {
      ...at.hass,
      localize: (key: string) =>
        key === 'ui.panel.lovelace.cards.todo-list.add_item' ? 'Eintrag hinzufügen' : '',
    } as Home['hass'];
    const card = await onList(CHORES, at, { language: 'de' });
    expect(field(card).placeholder).toBe('Aufgabe hinzufügen');
    expect(field(card).getAttribute('aria-label')).toBe('Aufgabe hinzufügen');
  });

  it('stays one line at rest, and opens on focus into the title, notes, a date, Cancel and Add', async () => {
    const card = await onList(CHORES, home());
    expect($(card, '.todo-add-controls')).toBeNull();
    expect(field(card).placeholder).toBe('Add to-do');
    await open(card);
    expect($(card, '.todo-add-row')!.classList.contains('open')).toBe(true);
    expect(notes(card)?.getAttribute('aria-label')).toBe('Notes');
    expect(pickers(card)).toEqual(['Add Date']);
    expect(picker(card, 'date')?.getAttribute('aria-haspopup')).toBe('dialog');
    expect($<HTMLButtonElement>(card, '.todo-add-send')!.disabled).toBe(true);
    expect(text($(card, '.todo-add-cancel'))).toBe('Cancel');
    expect($(card, '.todo-add-info')?.getAttribute('aria-label')).toBe('More options');
    // Option 1's order: the title, the notes, the date, then Priority and Assigned to, each its
    // icon alone (backlog item 847), Cancel, Add, then the (i), which hands the draft on, drawn at
    // the title's end.
    expect(
      $$(card, '.todo-add-row textarea, .todo-add-row button')
        .filter((each) => !each.closest('dialog'))
        .map((each) => each.className),
    ).toEqual([
      'todo-add-field',
      'todo-add-notes',
      'todo-picker',
      'todo-picker todo-picker-priority todo-picker-bare',
      'todo-picker todo-picker-assignees todo-picker-bare',
      'todo-add-cancel',
      'todo-add-send',
      'todo-add-info',
    ]);
  });

  it('names each day in the date menu with its date, once, its day in its icon', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    const dated = [...menu(card, 'date')!.querySelectorAll<HTMLElement>('.layout-menu-row')];
    expect(rows(card, 'date')).toEqual([
      'No date',
      'Today',
      'Tomorrow',
      'This Weekend',
      'Next Week',
      'Pick a Date…',
    ]);
    expect(dated.map((row) => row.getAttribute('aria-label'))).toEqual([
      'No date',
      'Today, Friday, November 20',
      'Tomorrow, Saturday, November 21',
      'This Weekend, Saturday, November 21',
      // English weeks start on Sunday where nothing says otherwise.
      'Next Week, Sunday, November 22',
      'Pick a Date…',
    ]);
    expect(dated.map((row) => text(row.querySelector('.todo-add-hint')))).toEqual([
      '',
      'Fri, Nov 20',
      'Sat, Nov 21',
      'Sat, Nov 21',
      'Sun, Nov 22',
      '',
    ]);
    expect(dated.map((row) => text(row.querySelector('.todo-add-day text')) ?? '')).toEqual([
      '',
      '20',
      '21',
      '21',
      '22',
      '',
    ]);
    expect(dated.map((row) => row.getAttribute('aria-pressed'))).toEqual([
      'true',
      'false',
      'false',
      'false',
      'false',
      'false',
    ]);
  });

  it.each([
    ['Chores', CHORES, true, true, ['Tomorrow', 'Add Time']],
    ['Tasks', TASKS, true, true, ['Tomorrow']],
    ['Timed', TIMED, true, true, ['Tomorrow', 'Add Time', 'Required']],
    ['Noted', NOTED, true, false, []],
    ['Shopping', SHOPPING, false, false, []],
  ])(
    'on %s: notes %s, dates %s, then %j once a date is set',
    async (_, listId, hasNotes, dates, set) => {
      const card = await onList(listId, home());
      await open(card);
      expect(notes(card) !== null).toBe(hasNotes);
      expect(pickers(card).length > 0).toBe(dates);
      expect(menu(card, 'date') !== null).toBe(dates);
      if (!dates) {
        expect($(card, '.todo-add-actions')).not.toBeNull();
        return;
      }
      await choose(card, 'date', 'Tomorrow');
      expect(pickers(card)).toEqual(set);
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

describe('the title', () => {
  it('wraps as the notes do, a line break pasted in becoming a space', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    expect(field(card).tagName).toBe('TEXTAREA');
    await type(card, field(card), 'Bins\nin');
    expect(field(card).value).toBe('Bins in');
  });

  it('starts where the titles below do, in their size, with no line under it', () => {
    const sheet = todoStyles(css).cssText.replace(/\s+/g, ' ');
    // The row takes the to-do rows' columns, its title the text's column, no inset of its own.
    expect(sheet).toContain(
      '.todo-add-row { display: grid; grid-template-columns: auto minmax(0, 1fr) auto auto; align-items: baseline;',
    );
    expect(sheet).toContain(
      '.todo-add-field, .todo-add-notes { box-sizing: border-box; display: block; inline-size: 100%; min-inline-size: 0; margin: 0; padding-inline: 0; border: 0;',
    );
    expect(sheet).toContain(
      '.todo-add-field { grid-column: 2 / -1; grid-row: 1; max-block-size: 12em; padding-block: max(6px, calc((44px - 1.4em) / 2)); font-size: var(--calendar-card-font-size-event, inherit); line-height: 1.4; }',
    );
    expect(sheet).toContain(
      '.todo-add-field:focus-visible, .todo-add-notes:focus-visible { outline: none; }',
    );
    // Its ring is the rows', in the title's font: the cell's own rule, nothing of the add row's.
    expect(sheet).not.toMatch(/\.todo-add-row > \.todo-check \{[^}]*font-size/);
    // In the titles' size wherever it is drawn, iOS included, under any at-rule (backlog item 599):
    // Home Assistant's viewport keeps WebKit from zooming into a smaller field as it takes focus.
    const all = declarations(todoStyles(css).cssText);
    const sizes = (pattern: RegExp) =>
      all
        .filter(
          (each) =>
            each.selectors.some((selector) => pattern.test(selector)) &&
            /^font(-size)?$/.test(each.property),
        )
        .map((each) => [each.at.join(' '), each.property, each.value]);
    const title = sizes(/^\.todo-title$/).filter(([at]) => at === '');
    expect(title).toEqual([['', 'font-size', 'var(--calendar-card-font-size-event, inherit)']]);
    expect(sizes(/\.todo-add-field$/)).toEqual([['', 'font', 'inherit'], title[0]]);
  });
});

describe('sending', () => {
  it('sends the title, notes and date, and stays open, emptied, for the next', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await type(card, notes(card)!, 'The blue one');
    await choose(card, 'date', 'Tomorrow');
    expect(pickers(card)[0]).toBe('Tomorrow');
    expect(picker(card, 'date')?.getAttribute('aria-label')).toBe('Due date, Tomorrow');
    expect(picker(card, 'date')?.classList.contains('is-set')).toBe(true);
    await key(card, field(card), 'Enter');
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Bins in', due_date: '2026-11-21', description: 'The blue one' }],
    ]);
    expect(field(card).value).toBe('');
    expect(notes(card)!.value).toBe('');
    expect(pickers(card)).toEqual(['Add Date']);
    expect($(card, '.todo-add-row')!.classList.contains('open')).toBe(true);
    expect(card.shadowRoot!.activeElement).toBe(field(card));
    expect($$(card, '.todo-pending-row').map(text)).toEqual(['Bins in Tomorrow · Adding…']);
  });

  it('closes back into its line with Add, emptied, focus left where the press put it', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await type(card, notes(card)!, 'The blue one');
    await choose(card, 'date', 'Tomorrow');
    const add = $<HTMLButtonElement>(card, '.todo-add-send')!;
    add.focus();
    add.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
    await settle([card]);
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Bins in', due_date: '2026-11-21', description: 'The blue one' }],
    ]);
    expect($(card, '.todo-add-row')!.classList.contains('open')).toBe(false);
    expect([field(card).value, notes(card), $(card, '.todo-add-pickers')]).toEqual([
      '',
      null,
      null,
    ]);
    // No title focused, which would bring up a phone's keyboard for nothing.
    expect(card.shadowRoot!.activeElement).not.toBe(field(card));
    expect($$(card, '.todo-pending-row').map(text)).toEqual(['Bins in Tomorrow · Adding…']);
    // The next one starts from the closed line, as the first did.
    await open(card);
    expect($(card, '.todo-add-row')!.classList.contains('open')).toBe(true);
    expect(pickers(card)).toEqual(['Add Date']);
  });

  it('closes with Add from the keyboard and with Ctrl+Return, the closed title focused', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    // A key's click on a button, as Return and Space give it, with focus on it.
    const add = $<HTMLButtonElement>(card, '.todo-add-send')!;
    add.focus();
    add.click();
    await settle([card]);
    expect($(card, '.todo-add-row')!.classList.contains('open')).toBe(false);
    expect(card.shadowRoot!.activeElement).toBe(field(card));
    // Typing opens it again.
    await type(card, field(card), 'Mop');
    expect($(card, '.todo-add-row')!.classList.contains('open')).toBe(true);
    notes(card)!.focus();
    await key(card, notes(card)!, 'Enter', { ctrlKey: true });
    expect($(card, '.todo-add-row')!.classList.contains('open')).toBe(false);
    expect(card.shadowRoot!.activeElement).toBe(field(card));
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Bins in' }],
      ['add_item', { item: 'Mop' }],
    ]);
  });

  it('starts a line with Return in the notes, and sends with Ctrl or Cmd+Return there', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    for (const shiftKey of [false, true]) {
      const ev = await key(card, notes(card)!, 'Enter', { shiftKey });
      expect(ev.defaultPrevented).toBe(false);
    }
    expect(at.fake.calls).toEqual([]);
    const ev = await key(card, notes(card)!, 'Enter', { metaKey: true });
    expect(ev.defaultPrevented).toBe(true);
    expect(calls(at)).toEqual([['add_item', { item: 'Bins in' }]]);
    await type(card, field(card), 'Mop');
    await key(card, notes(card)!, 'Enter', { ctrlKey: true });
    expect(calls(at)[1]).toEqual(['add_item', { item: 'Mop' }]);
  });

  it('sends with Shift+Return in the title, which holds no line breaks', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    const ev = await key(card, field(card), 'Enter', { shiftKey: true });
    expect(ev.defaultPrevented).toBe(true);
    expect(calls(at)).toEqual([['add_item', { item: 'Bins in' }]]);
  });

  it('sends nothing while an input method composes, or with no title', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await key(card, field(card), 'Enter');
    await type(card, notes(card)!, 'Only notes');
    await key(card, notes(card)!, 'Enter', { metaKey: true });
    expect($<HTMLButtonElement>(card, '.todo-add-send')!.disabled).toBe(true);
    await type(card, field(card), 'Bins in');
    await key(card, field(card), 'Enter', { isComposing: true });
    expect(at.fake.calls).toEqual([]);
    // Safari's committing Return: composing is already false, and keyCode is 229.
    await key(card, field(card), 'Enter', { keyCode: 229 });
    expect(at.fake.calls).toEqual([]);
  });

  it('adds a time from the menu, in the card’s clock, or one picked', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await choose(card, 'date', 'Tomorrow');
    expect(rows(card, 'time')).toEqual([
      'No time',
      'Morning',
      'Noon',
      'Afternoon',
      'Evening',
      'Night',
      'Pick a Time…',
    ]);
    expect(
      [...menu(card, 'time')!.querySelectorAll('.todo-add-hint')].map((hint) => text(hint)),
    ).toEqual(['', '9:00', '12:00', '15:00', '18:00', '21:00', '']);
    await choose(card, 'time', 'Evening');
    expect(pickers(card)).toEqual(['Tomorrow', '18:00']);
    expect(picker(card, 'time')?.getAttribute('aria-label')).toBe('Time, 18:00');
    await key(card, field(card), 'Enter');
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Bins in', due_datetime: '2026-11-21T18:00:00+00:00' }],
    ]);

    await type(card, field(card), 'Mop');
    await choose(card, 'date', 'Tomorrow');
    await choose(card, 'time', 'Pick a Time…');
    expect(pickers(card)).toEqual(['Tomorrow', '[time]']);
    await pickedTime(card, '18:30');
    expect(pickers(card)).toEqual(['Tomorrow', '18:30']);
    expect(card.shadowRoot!.activeElement).toBe(picker(card, 'time'));
    await key(card, field(card), 'Enter');
    expect(calls(at)[1]).toEqual([
      'add_item',
      { item: 'Mop', due_datetime: '2026-11-21T18:30:00+00:00' },
    ]);
  });

  it.each([
    [{}, '300'],
    [{ minute_step: 30 }, '1800'],
  ])('steps Pick a Time…’s minutes by minute_step %j (issue #1123)', async (config, step) => {
    const at = home();
    const card = await onList(CHORES, at, config);
    await open(card);
    await choose(card, 'date', 'Tomorrow');
    await choose(card, 'time', 'Pick a Time…');
    expect($<HTMLInputElement>(card, '.todo-add-time')!.getAttribute('step')).toBe(step);
  });

  it('opens Pick a Time… again on a time off the step with single-minute steps (issue #1123)', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await choose(card, 'date', 'Tomorrow');
    await choose(card, 'time', 'Pick a Time…');
    const time = $<HTMLInputElement>(card, '.todo-add-time')!;
    await typeKeys(card, time, [
      ['0', '00:00'],
      ['9', '09:00'],
      ['0', '09:00'],
      ['7', '09:07'],
    ]);
    // Held at the step it opened with while it is typed in.
    expect(time.getAttribute('step')).toBe('300');
    await key(card, time, 'Enter');
    expect(pickers(card)).toEqual(['Tomorrow', '9:07']);
    await choose(card, 'time', 'Pick a Time…');
    const again = $<HTMLInputElement>(card, '.todo-add-time')!;
    expect([again.value, again.getAttribute('step')]).toEqual(['09:07', '60']);
  });

  it('keeps a time typed key by key in its field until Return, never taking a part of it', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await choose(card, 'date', 'Tomorrow');
    await choose(card, 'time', 'Pick a Time…');
    const time = $<HTMLInputElement>(card, '.todo-add-time')!;
    // It opens whole, tomorrow at the current hour, and every key keeps it whole.
    expect(time.value).toBe('10:00');
    await typeKeys(card, time, [
      ['0', '00:00'],
      ['9', '09:00'],
      ['3', '09:03'],
    ]);
    // 09:03 is whole, and still only on its way to 09:30.
    expect([$(card, '.todo-add-time'), card.shadowRoot!.activeElement]).toEqual([time, time]);
    expect(pickers(card)).toEqual(['Tomorrow', '[time]']);
    // An arrow steps a part in its key's down.
    await typeKeys(card, time, [
      ['0', '09:30'],
      ['ArrowUp', '09:31'],
    ]);
    expect([$(card, '.todo-add-time'), pickers(card)]).toEqual([time, ['Tomorrow', '[time]']]);
    await typeKeys(card, time, [['ArrowDown', '09:30']]);
    // Safari's committing Return (keyCode 229) takes nothing: it is the input method's.
    const committed = await key(card, time, 'Enter', { keyCode: 229 });
    expect([committed.defaultPrevented, pickers(card)]).toEqual([false, ['Tomorrow', '[time]']]);
    const ev = await key(card, time, 'Enter');
    expect([ev.defaultPrevented, pickers(card)]).toEqual([true, ['Tomorrow', '9:30']]);
    expect(card.shadowRoot!.activeElement).toBe(picker(card, 'time'));
    await key(card, field(card), 'Enter');
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Bins in', due_datetime: '2026-11-21T09:30:00+00:00' }],
    ]);
  });

  it.each(['cancel', 'detach'] as const)(
    'discards the open picker when the inline Add row is closed by %s',
    async (by) => {
      const at = home();
      const card = await onList(TASKS, at);
      await open(card);
      await type(card, field(card), 'Take out the bins');
      await choose(card, 'date', 'Pick a Date…');
      const date = await readDatePicker(card.shadowRoot!);
      if (by === 'cancel') $(card, '.todo-add-cancel')!.click();
      else card.remove();
      expect(card.shadowRoot!.contains(date)).toBe(false);
      await settle([card]);
      expect(calls(at)).toEqual([]);
    },
  );

  it('opens the required time menu only after picking a day and closing the date picker', async () => {
    const at = home();
    const card = await onList(TIMED, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    const touch = (clientX: number, clientY: number) =>
      new PointerEvent('click', {
        bubbles: true,
        detail: 1,
        pointerType: 'touch',
        clientX,
        clientY,
      });
    const pill = picker(card, 'date')!;
    vi.spyOn(pill, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 100, 80, 28));
    pill.click();
    await settle([card]);
    const opener = [
      ...menu(card, 'date')!.querySelectorAll<HTMLButtonElement>('.layout-menu-row'),
    ].find((row) => text(row.querySelector('.layout-menu-label')) === 'Pick a Date…')!;
    vi.spyOn(opener, 'getBoundingClientRect').mockReturnValue(new DOMRect(200, 200, 80, 28));
    opener.dispatchEvent(touch(240, 214));
    const date = await readDatePicker(card.shadowRoot!);
    expect(date.shadowRoot!.querySelector('.day[tabindex="0"]')?.getAttribute('data-key')).toBe(
      '2026-11-20',
    );
    expect(
      date.shadowRoot!.querySelector('.day[aria-selected="true"], .day[aria-pressed="true"]'),
    ).toBeNull();
    expect(menu(card, 'time')).toBeNull();
    expect(pickers(card)).toEqual(['Add Date']);
    const day = date.shadowRoot!.querySelector('.day[data-key="2026-11-25"]')!;
    day.dispatchEvent(touch(284, 214));
    date.shadowRoot!.querySelector('.foot .today')!.dispatchEvent(touch(240, 214));
    expect(date.isConnected).toBe(true);
    day.dispatchEvent(touch(140, 114));
    await vi.advanceTimersByTimeAsync(0);
    await settle([card]);
    expect([
      date.isConnected,
      pickers(card)[0],
      menu(card, 'time')?.open,
      calls(at).length,
    ]).toEqual([false, 'Wed, Nov 25', true, 0]);
    const morning = [
      ...menu(card, 'time')!.querySelectorAll<HTMLButtonElement>('.layout-menu-row'),
    ].find((each) => text(each.querySelector('.layout-menu-label')) === 'Morning')!;
    await vi.advanceTimersByTimeAsync(499);
    const repeat = new MouseEvent('click', {
      bubbles: true,
      composed: true,
      cancelable: true,
      detail: 1,
      clientX: 140,
      clientY: 114,
    });
    expect(morning.dispatchEvent(repeat)).toBe(false);
    expect(menu(card, 'time')?.open).toBe(true);
    morning.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 0 }));
    await vi.advanceTimersByTimeAsync(1);
    await settle([card]);
    await key(card, field(card), 'Enter');
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Bins in', due_datetime: '2026-11-25T09:00:00+00:00' }],
    ]);
  });

  it('takes a time WebKit typed part by part, on Return or as focus leaves (backlog item 562)', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await choose(card, 'date', 'Tomorrow');
    await choose(card, 'time', 'Pick a Time…');
    let time = $<HTMLInputElement>(card, '.todo-add-time')!;
    // The hour, Tab, the minutes: AM/PM is set already, so the field is whole after every key.
    await webkitKeys(card, time, ['9', 'Tab', '3', '0']);
    expect([time.value, pickers(card)]).toEqual(['09:30', ['Tomorrow', '[time]']]);
    const ev = await key(card, time, 'Enter');
    expect([ev.defaultPrevented, pickers(card)]).toEqual([true, ['Tomorrow', '9:30']]);
    expect(card.shadowRoot!.activeElement).toBe(picker(card, 'time'));

    // Again from the time set, then left with a press beside it: its `change`, then its blur.
    await choose(card, 'time', 'Pick a Time…');
    time = $<HTMLInputElement>(card, '.todo-add-time')!;
    expect(time.value).toBe('09:30');
    await webkitKeys(card, time, ['Tab', '4', '5', 'Tab', 'p']);
    expect(pickers(card)).toEqual(['Tomorrow', '[time]']);
    const cancel = $(card, '.todo-add-cancel')!;
    cancel.focus();
    time.dispatchEvent(new Event('change', { bubbles: true }));
    time.dispatchEvent(new FocusEvent('blur', { relatedTarget: cancel }));
    await vi.advanceTimersByTimeAsync(0);
    await settle([card]);
    expect([pickers(card), card.shadowRoot!.activeElement]).toEqual([
      ['Tomorrow', '21:45'],
      cancel,
    ]);
    await key(card, field(card), 'Enter');
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Bins in', due_datetime: '2026-11-21T21:45:00+00:00' }],
    ]);
  });

  it('picks a day on a list that keeps only dates', async () => {
    const at = home();
    const card = await onList(TASKS, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await choose(card, 'date', 'Pick a Date…');
    await pickDatePickerDay(await readDatePicker(card.shadowRoot!), '2026-11-25');
    await settle([card]);
    expect(calls(at)).toEqual([]);
    expect(pickers(card)).toEqual(['Wed, Nov 25']);
    await key(card, field(card), 'Enter');
    expect(calls(at)).toEqual([['add_item', { item: 'Bins in', due_date: '2026-11-25' }]]);
  });

  it('opens on the draft’s chosen day and preserves a native time as it draws', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await choose(card, 'date', 'Tomorrow');
    await choose(card, 'date', 'Pick a Date…');
    const date = await readDatePicker(card.shadowRoot!);
    expect(date.shadowRoot!.querySelector('.day[tabindex="0"]')?.getAttribute('data-key')).toBe(
      '2026-11-21',
    );
    date.closeDialog();
    await settle([card]);
    await choose(card, 'time', 'Evening');
    await choose(card, 'time', 'Pick a Time…');
    expect($<HTMLInputElement>(card, '.todo-add-time')!.value).toBe('18:00');
    await key(card, $(card, '.todo-add-time')!, 'Escape');
    await choose(card, 'time', 'No time');
    await choose(card, 'time', 'Pick a Time…');
    const time = $<HTMLInputElement>(card, '.todo-add-time')!;
    expect(time.value).toBe('10:00');
    await webkitKeys(card, time, ['8']);
    // An hour later it would open on 11:00; the field keeps what was typed through a draw.
    vi.setSystemTime(new Date('2026-11-20T11:00:00Z'));
    at.fake.push(CHORES, [pushed('w1', 'Water the plants')]);
    await settle([card]);
    expect([$(card, '.todo-add-time'), time.value]).toEqual([time, '08:00']);
  });

  it('opens Pick a Time… on an hour still ahead on the draft’s day, across midnight too (backlog item 562)', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    await type(card, field(card), 'Bins in');
    const opensOn = async (day: string) => {
      await choose(card, 'date', day);
      await choose(card, 'time', 'Pick a Time…');
      const value = $<HTMLInputElement>(card, '.todo-add-time')!.value;
      await key(card, $(card, '.todo-add-time')!, 'Escape');
      return value;
    };
    // At 10:00: today the next full hour; tomorrow, where 11:00 today is not, the current hour.
    expect([await opensOn('Today'), await opensOn('Tomorrow')]).toEqual(['11:00', '10:00']);
    // At 23:30 the next full hour is tomorrow's: today stays at 23:00, never midnight past.
    vi.setSystemTime(new Date('2026-11-20T23:30:00Z'));
    expect([await opensOn('Today'), await opensOn('Tomorrow')]).toEqual(['23:00', '00:00']);
  });

  it('backs out of a field nobody typed in as focus leaves it, the draft kept as it was (backlog item 562)', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    /** A press elsewhere: focus goes to the title, and the field it left blurs. */
    const leaveTime = async () => {
      const box = $<HTMLInputElement>(card, '.todo-add-time')!;
      field(card).focus();
      box.dispatchEvent(new FocusEvent('blur', { relatedTarget: field(card) }));
      await vi.advanceTimersByTimeAsync(0);
      await settle([card]);
    };
    await choose(card, 'date', 'Tomorrow');
    await choose(card, 'time', 'Pick a Time…');
    await leaveTime();
    expect(pickers(card)).toEqual(['Tomorrow', 'Add Time']);
    await choose(card, 'time', 'Evening');
    await choose(card, 'time', 'Pick a Time…');
    await leaveTime();
    await choose(card, 'date', 'Pick a Date…');
    (await readDatePicker(card.shadowRoot!)).closeDialog();
    await settle([card]);
    expect(pickers(card)).toEqual(['Tomorrow', '18:00']);
    await key(card, field(card), 'Enter');
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Bins in', due_datetime: '2026-11-21T18:00:00+00:00' }],
    ]);
  });

  it('backs out of a field nobody typed in as another list is pressed (backlog item 562)', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    await type(card, field(card), 'Bins in');
    await choose(card, 'date', 'Tomorrow');
    await choose(card, 'time', 'Pick a Time…');
    const time = $<HTMLInputElement>(card, '.todo-add-time')!;
    const rail = (list: string) => $(card, `.todo-rail-row[data-at="list:${list}"]`)!;
    rail(TASKS).focus();
    time.dispatchEvent(new FocusEvent('blur', { relatedTarget: rail(TASKS) }));
    rail(TASKS).click();
    await vi.advanceTimersByTimeAsync(0);
    await settle([card]);
    rail(CHORES).click();
    await settle([card]);
    expect(pickers(card)).toEqual(['Tomorrow', 'Add Time']);
  });

  it('takes an untouched field with Return, and sends what it shows with Add (backlog item 562)', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await choose(card, 'date', 'Tomorrow');
    await choose(card, 'time', 'Pick a Time…');
    await key(card, $(card, '.todo-add-time')!, 'Enter');
    expect(pickers(card)).toEqual(['Tomorrow', '10:00']);
    await choose(card, 'time', 'No time');
    await choose(card, 'time', 'Pick a Time…');
    $(card, '.todo-add-send')!.dispatchEvent(
      new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }),
    );
    await settle([card]);
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Bins in', due_datetime: '2026-11-21T10:00:00+00:00' }],
    ]);
  });

  it('sends what an untouched field shows when Add is pressed, its blur first, in either engine', async () => {
    // A press on Add blurs the field before its click: toward Add in Chromium and Firefox, toward
    // nothing in WebKit, which focuses no pressed button. Either way Add takes the field.
    for (const toward of ['add', 'nothing'] as const) {
      const at = home();
      const card = await onList(CHORES, at);
      await open(card);
      await type(card, field(card), 'Bins in');
      await choose(card, 'date', 'Tomorrow');
      await choose(card, 'time', 'Pick a Time…');
      const add = $<HTMLButtonElement>(card, '.todo-add-send')!;
      const time = $<HTMLInputElement>(card, '.todo-add-time')!;
      expect(card.shadowRoot!.activeElement).toBe(time);
      add.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
      if (toward === 'add') add.focus();
      else time.blur();
      await settle([card]);
      // Released on Add: its click follows in the same task.
      add.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, composed: true }));
      add.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
      await vi.advanceTimersByTimeAsync(0);
      await settle([card]);
      expect(calls(at), toward).toEqual([
        ['add_item', { item: 'Bins in', due_datetime: '2026-11-21T10:00:00+00:00' }],
      ]);
      card.remove();
    }
  });

  it('sends what an untouched field shows when a tap on Add blurs it after its release', async () => {
    // A tap's release on Add comes first; its mouse events, the field's blur and Add's click among
    // them, follow in a later task, in iOS WebKit and often in Android Chromium.
    for (const toward of ['add', 'nothing'] as const) {
      const at = home();
      const card = await onList(CHORES, at);
      await open(card);
      await type(card, field(card), 'Bins in');
      await choose(card, 'date', 'Tomorrow');
      await choose(card, 'time', 'Pick a Time…');
      const add = $<HTMLButtonElement>(card, '.todo-add-send')!;
      const touch = (type: string) =>
        add.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            composed: true,
            pointerId: 2,
            pointerType: 'touch',
          }),
        );
      touch('pointerdown');
      touch('pointerup');
      await vi.advanceTimersByTimeAsync(50);
      if (toward === 'add') add.focus();
      else $<HTMLInputElement>(card, '.todo-add-time')!.blur();
      add.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
      await vi.advanceTimersByTimeAsync(PRESS_CLICK_WAIT);
      await settle([card]);
      expect(calls(at), toward).toEqual([
        ['add_item', { item: 'Bins in', due_datetime: '2026-11-21T10:00:00+00:00' }],
      ]);
      card.remove();
    }
  });

  it('keeps a second tap on Add whole while the first one’s wait runs out', async () => {
    // The first tap never clicks and leaves the field focused; the second comes before the first's
    // wait ends, and its blur and click come after it.
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await choose(card, 'date', 'Tomorrow');
    await choose(card, 'time', 'Pick a Time…');
    const add = $<HTMLButtonElement>(card, '.todo-add-send')!;
    const tap = () => {
      for (const type of ['pointerdown', 'pointerup']) {
        add.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            composed: true,
            pointerId: 3,
            pointerType: 'touch',
          }),
        );
      }
    };
    tap();
    await vi.advanceTimersByTimeAsync(PRESS_CLICK_WAIT / 2);
    expect(card.shadowRoot!.activeElement).toBe($(card, '.todo-add-time'));
    tap();
    await vi.advanceTimersByTimeAsync(PRESS_CLICK_WAIT / 2 + 50);
    $<HTMLInputElement>(card, '.todo-add-time')!.blur();
    add.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
    await vi.advanceTimersByTimeAsync(PRESS_CLICK_WAIT);
    await settle([card]);
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Bins in', due_datetime: '2026-11-21T10:00:00+00:00' }],
    ]);
  });

  it('backs out of an untouched field when a press on Add never becomes its click', async () => {
    // Each press blurs the field and ends with no click on Add: Add disabled while there is no
    // title, a release away from it with its click there or none, a touch the browser takes for a
    // scroll, and a tap released on Add whose click never comes. The field backs out as for any
    // other press, so the next send carries no time nobody picked.
    for (const ending of [
      'disabled',
      'clicked away',
      'released away',
      'canceled',
      'tapped',
    ] as const) {
      const at = home();
      const card = await onList(CHORES, at);
      await open(card);
      if (ending !== 'disabled') await type(card, field(card), 'Bins in');
      await choose(card, 'date', 'Tomorrow');
      await choose(card, 'time', 'Pick a Time…');
      const add = $<HTMLButtonElement>(card, '.todo-add-send')!;
      expect(add.disabled, ending).toBe(ending === 'disabled');
      const pointer = (type: string, target: EventTarget) =>
        target.dispatchEvent(
          new PointerEvent(type, { bubbles: true, composed: true, pointerId: 1 }),
        );
      pointer('pointerdown', add);
      if (ending === 'tapped') pointer('pointerup', add);
      $<HTMLInputElement>(card, '.todo-add-time')!.blur();
      // A disabled control may hear nothing more of the press, so nothing waits for its end.
      if (ending === 'canceled') pointer('pointercancel', add);
      else if (ending === 'released away' || ending === 'clicked away') {
        pointer('pointerup', document.body);
      }
      if (ending === 'clicked away') {
        document.body.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      }
      await vi.advanceTimersByTimeAsync(0);
      await settle([card]);
      if (ending === 'tapped' || ending === 'released away') {
        // A release with no click yet may still bring one, so the field waits for it.
        expect($(card, '.todo-add-time'), ending).not.toBeNull();
        await vi.advanceTimersByTimeAsync(PRESS_CLICK_WAIT);
        await settle([card]);
      }
      expect(pickers(card), ending).toEqual(['Tomorrow', 'Add Time']);
      if (ending === 'disabled') await type(card, field(card), 'Bins in');
      await key(card, field(card), 'Enter');
      expect(calls(at), ending).toEqual([
        ['add_item', { item: 'Bins in', due_date: '2026-11-21' }],
      ]);
      card.remove();
    }
  });

  it('counts a field typed back to the value it opened on as chosen (backlog item 562)', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    await type(card, field(card), 'Bins in');
    await choose(card, 'date', 'Tomorrow');
    await choose(card, 'time', 'Pick a Time…');
    const time = $<HTMLInputElement>(card, '.todo-add-time')!;
    await webkitKeys(card, time, ['1', '0']);
    expect(time.value).toBe('10:00');
    field(card).focus();
    time.dispatchEvent(new FocusEvent('blur', { relatedTarget: field(card) }));
    await vi.advanceTimersByTimeAsync(0);
    await settle([card]);
    expect(pickers(card)).toEqual(['Tomorrow', '10:00']);
    // The next field starts untouched again: left as it opened, it is backed out of.
    await choose(card, 'time', 'No time');
    await choose(card, 'time', 'Pick a Time…');
    const again = $<HTMLInputElement>(card, '.todo-add-time')!;
    field(card).focus();
    again.dispatchEvent(new FocusEvent('blur', { relatedTarget: field(card) }));
    await settle([card]);
    expect(pickers(card)).toEqual(['Tomorrow', 'Add Time']);
  });

  it('says the time in the card’s 12-hour clock where the card keeps one', async () => {
    const at = home();
    (at.hass as unknown as { locale: { time_format: string } }).locale.time_format = '12';
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await choose(card, 'date', 'Tomorrow');
    expect(
      [...menu(card, 'time')!.querySelectorAll('.todo-add-hint')].map((hint) => text(hint)),
    ).toEqual(
      // Each drawn alone, so isolated as an event row's reading is.
      ['', '9:00 AM', '12:00 PM', '3:00 PM', '6:00 PM', '9:00 PM', ''].map((time) =>
        time ? `\u2068${time}\u2069` : time,
      ),
    );
  });

  it('opens the time a list needs with its date, and asks for it at Add', async () => {
    const at = home();
    const card = await onList(TIMED, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    const time = () => menu(card, 'time');
    await choose(card, 'date', 'Tomorrow');
    // Picking the day opened the time menu, which offers no "No time" here.
    expect(time()?.open).toBe(true);
    expect(rows(card, 'time')[0]).toBe('Morning');
    time()!.close();
    await settle([card]);
    expect($<HTMLButtonElement>(card, '.todo-add-send')!.disabled).toBe(false);
    $(card, '.todo-add-send')!.click();
    await settle([card]);
    expect(at.fake.calls).toEqual([]);
    expect(time()?.open).toBe(true);
    expect(picker(card, 'time')?.getAttribute('aria-invalid')).toBe('true');
    expect(picker(card, 'time')?.getAttribute('aria-describedby')).toBe(
      $(card, '.todo-add-required.todo-error')?.id,
    );
    time()!.close();
    await choose(card, 'time', 'Morning');
    expect(picker(card, 'time')?.getAttribute('aria-invalid')).toBeNull();
    await key(card, field(card), 'Enter');
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Bins in', due_datetime: '2026-11-21T09:00:00+00:00' }],
    ]);
  });

  it('sends an undated to-do from a list that keeps a date only with a time', async () => {
    const at = home();
    const card = await onList(TIMED, at);
    await open(card);
    // No date chosen, so no time is asked for: Return, Add and Ctrl+Return each send it undated.
    await type(card, field(card), 'Bins in');
    await key(card, field(card), 'Enter');
    await type(card, field(card), 'Mop');
    $(card, '.todo-add-send')!.click();
    await settle([card]);
    await open(card);
    await type(card, field(card), 'Dust');
    await key(card, field(card), 'Enter', { ctrlKey: true });
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Bins in' }],
      ['add_item', { item: 'Mop' }],
      ['add_item', { item: 'Dust' }],
    ]);
  });

  it('sends notes and a date on a locked card, where adding stays', async () => {
    const at = home();
    const card = await onList(CHORES, at, { todos: { allow_edit: false, allow_delete: false } });
    await open(card);
    await type(card, field(card), 'Bins in');
    await type(card, notes(card)!, 'Blue');
    await choose(card, 'date', 'Today');
    await key(card, field(card), 'Enter');
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Bins in', due_date: '2026-11-20', description: 'Blue' }],
    ]);
  });

  it('says a picked day that has passed is overdue, on its button and the pending row', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await choose(card, 'date', 'Pick a Date…');
    await pickDatePickerDay(await readDatePicker(card.shadowRoot!), '2026-11-18');
    await settle([card]);
    const button = picker(card, 'date')!;
    expect([button.classList.contains('todo-overdue'), pickers(card)[0]]).toEqual([
      true,
      'Overdue, Wed 18',
    ]);
    // A day no row names is checked as Pick a Date…, its date beside it.
    const own = menu(card, 'date')!.querySelector('.layout-menu-row.selected');
    expect([
      text(own?.querySelector('.layout-menu-label')),
      text(own?.querySelector('.todo-add-hint')),
    ]).toEqual(['Pick a Date…', 'Wed, Nov 18']);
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
    await choose(card, 'date', 'Tomorrow');
    await key(card, field(card), 'Enter');
    expect($$(card, '.todo-pending-row.todo-failed').map(text)).toEqual([
      'Bins in Tomorrow · Not saved: The connection to Home Assistant was lost.',
    ]);
    $(card, '.todo-pending-row.todo-failed')!.click();
    await settle([card]);
    expect([field(card).value, notes(card)!.value, pickers(card)[0]]).toEqual([
      'Bins in',
      'Blue',
      'Tomorrow',
    ]);
  });

  it('keeps a refused add whose title another add’s item was first shown for (backlog item 647)', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await key(card, field(card), 'Enter');
    await type(card, field(card), 'Bins in');
    await key(card, field(card), 'Enter');
    at.fake.push(CHORES, [
      pushed('w1', 'Water the plants'),
      pushed('d1', 'Dust the shelves'),
      pushed('n', 'Bins in'),
    ]);
    await settle([card]);
    const adds = at.fake.calls.filter((call) => call.message.service === 'add_item');
    adds[0].reject({ code: 'invalid', message: 'Locked' });
    await settle([card]);
    // The refused one says so, to be taken back, rather than going as though it had landed. The item
    // is the other's, which is drawn as the item alone.
    expect($$(card, '.todo-pending-row').map(text)).toEqual(['Bins in Not saved: Locked']);
    expect($$(card, '.todo-row[data-key] .todo-title').map(text)).toEqual([
      'Water the plants',
      'Dust the shelves',
      'Bins in',
    ]);
  });

  it('keeps a refused add while another is being typed, its row pressed', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    at.fake.emit('disconnected');
    await open(card);
    await type(card, field(card), 'Bins in');
    await key(card, field(card), 'Enter');
    await type(card, field(card), 'Milk');
    $(card, '.todo-pending-row.todo-failed')!.click();
    await settle([card]);
    // Neither is lost: the field keeps what is typed, and the refused add stays to be taken back.
    expect([field(card).value, $$(card, '.todo-pending-row.todo-failed').map(text)]).toEqual([
      'Milk',
      ['Bins in Not saved: The connection to Home Assistant was lost.'],
    ]);
    expect(card.shadowRoot!.activeElement).toBe(field(card));
    // Emptied, the field takes it back when its row is pressed.
    await type(card, field(card), '');
    $(card, '.todo-pending-row.todo-failed')!.click();
    await settle([card]);
    expect([field(card).value, $$(card, '.todo-pending-row.todo-failed')]).toEqual(['Bins in', []]);
  });
});

describe('the days the menu names', () => {
  it('follows the card’s first day of the week for Next Week', async () => {
    for (const [first, day] of [
      ['monday', '2026-11-23'],
      ['sunday', '2026-11-22'],
    ]) {
      const at = home();
      const card = await onList(CHORES, at, { first_day_of_week: first });
      await open(card);
      await type(card, field(card), 'Bins in');
      await choose(card, 'date', 'Next Week');
      await key(card, field(card), 'Enter');
      expect(calls(at), first).toEqual([['add_item', { item: 'Bins in', due_date: day }]]);
      card.remove();
    }
  });

  it('names the weekend’s first day ahead, today within it, however its days are ordered', () => {
    // Friday, November 20, 2026.
    const friday = new Date(2026, 10, 20, 10);
    const iso = (day: Date) => `${day.getMonth() + 1}-${day.getDate()}`;
    const days = (now: Date, first: number, weekend: number[]) =>
      Object.values(presets(now, first, weekend)).map(iso);
    // Saturday and Sunday, as the card's resolver lists them: Sunday first.
    expect(days(friday, 1, [0, 6])).toEqual(['11-20', '11-21', '11-21', '11-23']);
    expect(days(friday, 1, [6, 0])).toEqual(['11-20', '11-21', '11-21', '11-23']);
    expect(days(friday, 0, [5, 6])).toEqual(['11-20', '11-21', '11-20', '11-22']);
    // Sunday alone, and Thursday and Friday.
    expect(days(friday, 1, [0])).toEqual(['11-20', '11-21', '11-22', '11-23']);
    expect(days(new Date(2026, 10, 21, 10), 1, [4, 5])).toEqual([
      '11-21',
      '11-22',
      '11-26',
      '11-23',
    ]);
    expect(days(new Date(2026, 10, 22, 10), 1, [0, 6])).toEqual([
      '11-22',
      '11-23',
      '11-22',
      '11-23',
    ]);
  });

  it('clears the date with No date, and the time with it', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    await type(card, field(card), 'Bins in');
    await choose(card, 'date', 'Tomorrow');
    await choose(card, 'time', 'Noon');
    await choose(card, 'date', 'No date');
    expect(pickers(card)).toEqual(['Add Date']);
    await choose(card, 'date', 'Today');
    expect(pickers(card)).toEqual(['Today', 'Add Time']);
  });

  it('ends a set date or time with an × that clears it as No date and No time do (DESIGN A29)', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    const clears = () =>
      $$(card, '.todo-add-pickers > .todo-pill-clear').map((each) => [
        each.getAttribute('aria-label'),
        each.previousElementSibling?.getAttribute('data-picker'),
      ]);
    // Add Date and Add Time hold nothing to clear.
    expect(clears()).toEqual([]);
    await type(card, field(card), 'Bins in');
    await choose(card, 'date', 'Tomorrow');
    await choose(card, 'time', 'Noon');
    // Each × follows its own pill, which draws it at its end.
    expect(clears()).toEqual([
      ['Clear, Due date', 'date'],
      ['Clear, Time', 'time'],
    ]);
    for (const which of ['date', 'time'] as const) {
      expect(picker(card, which)!.lastElementChild?.classList.contains('todo-pill-x'), which).toBe(
        true,
      );
    }
    const date = picker(card, 'date');
    $$(card, '.todo-pill-clear')[1].click();
    await settle([card]);
    expect(pickers(card)).toEqual(['Tomorrow', 'Add Time']);
    expect(card.shadowRoot!.activeElement).toBe(picker(card, 'time'));
    // The date's × takes the time with it, as No date does.
    await choose(card, 'time', 'Noon');
    $$(card, '.todo-pill-clear')[0].click();
    await settle([card]);
    expect(pickers(card)).toEqual(['Add Date']);
    // The same button, so focus never leaves the row.
    expect(picker(card, 'date')).toBe(date);
    expect(card.shadowRoot!.activeElement).toBe(date);
    expect(clears()).toEqual([]);
    await choose(card, 'date', 'Tomorrow');
    expect(pickers(card)).toEqual(['Tomorrow', 'Add Time']);
    await choose(card, 'date', 'No date');
    await key(card, field(card), 'Enter');
    expect(calls(at)).toEqual([['add_item', { item: 'Bins in' }]]);
  });

  it('draws no × on a time its list asks for, whose menu offers no No time', async () => {
    const card = await onList(TIMED, home());
    await open(card);
    await choose(card, 'date', 'Tomorrow');
    // The time menu opens on its own once a date is picked.
    const noon = [...menu(card, 'time')!.querySelectorAll<HTMLElement>('.layout-menu-row')].find(
      (each) => text(each.querySelector('.layout-menu-label')) === 'Noon',
    )!;
    noon.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
    await settle([card]);
    expect(pickers(card).slice(0, 2)).toEqual(['Tomorrow', '12:00']);
    expect(
      $$(card, '.todo-add-pickers > .todo-pill-clear').map((each) =>
        each.getAttribute('aria-label'),
      ),
    ).toEqual(['Clear, Due date']);
  });
});

/**
 * This Weekend and the calendar's weekend are one answer (RV2 finding 11). Both come from Home
 * Assistant's country, else its language, through the card's one resolver, which the to-dos take
 * through their kit; the card's own `language` option words the date and decides nothing else.
 * Each home below is one where reading the card's language, as the date menu once did, picks
 * another day, so a menu that stops asking the card fails it.
 */
describe('This Weekend is the weekend the calendar tints', () => {
  const HOMES = [
    {
      name: 'an Israeli home running Home Assistant in German',
      config: { country: 'IL' },
      language: 'de',
      tinted: ['11-20', '11-21'],
    },
    {
      name: 'an Indian home running Home Assistant in English',
      config: { country: 'IN' },
      language: 'en',
      tinted: ['11-22'],
    },
    {
      name: 'a Hebrew Home Assistant with no country set',
      config: {},
      language: 'he',
      tinted: ['11-20', '11-21'],
    },
    {
      name: 'an English Home Assistant with no country set (the control)',
      config: {},
      language: 'en',
      tinted: ['11-21', '11-22'],
    },
  ];

  /** A home with the country and Home Assistant language given, its card in English. */
  function homeIn(config: { country?: string }, language: string): Home {
    const at = home();
    at.hass = {
      ...at.hass,
      locale: { ...at.hass.locale!, language },
      language,
      config: { ...at.hass.config, ...config },
    };
    return at;
  }

  const monthDay = (date: Date) => `${date.getMonth() + 1}-${date.getDate()}`;

  it.each(HOMES)('for $name', async ({ config, language, tinted }) => {
    const grid = await onList(CHORES, homeIn(config, language), {
      language: 'en',
      view: 'grid',
      days_to_show: 7,
    });
    const headers = $$(grid, '.grid-day-header');
    expect(headers, 'a week of days').toHaveLength(7);
    // The grid opens today, Friday November 20, a column a day.
    const shaded = headers.flatMap((header, index) =>
      header.classList.contains('weekend') ? [monthDay(new Date(2026, 10, 20 + index))] : [],
    );
    expect(shaded).toEqual(tinted);
    grid.remove();

    const card = await onList(CHORES, homeIn(config, language), { language: 'en' });
    await open(card);
    const weekend = [...menu(card, 'date')!.querySelectorAll<HTMLElement>('.layout-menu-row')]
      .map((row) => row.getAttribute('aria-label') ?? '')
      .find((label) => label.startsWith('This Weekend'));
    const day = Number(/November (\d+)/.exec(weekend ?? '')?.[1]);
    // The first tinted day ahead, or today on a tinted day.
    expect(monthDay(new Date(2026, 10, day))).toBe(shaded[0]);
  });
});

describe('the menus', () => {
  it('move between their rows with the arrows, Home and End, wrapping', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    const dialog = menu(card, 'date')!;
    const all = [...dialog.querySelectorAll<HTMLElement>('.layout-menu-row')];
    all[0].focus();
    await key(card, all[0], 'ArrowUp');
    expect(card.shadowRoot!.activeElement).toBe(all[all.length - 1]);
    await key(card, all[all.length - 1], 'ArrowDown');
    expect(card.shadowRoot!.activeElement).toBe(all[0]);
    await key(card, all[0], 'End');
    expect(card.shadowRoot!.activeElement).toBe(all[all.length - 1]);
    await key(card, all[all.length - 1], 'Home');
    expect(card.shadowRoot!.activeElement).toBe(all[0]);
  });

  it('keep Escape and Ctrl+Return to themselves, so the draft stays', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    picker(card, 'date')!.click();
    await settle([card]);
    const heard: string[] = [];
    card.shadowRoot!.addEventListener('keydown', (ev) => heard.push((ev as KeyboardEvent).key));
    await key(card, menu(card, 'date')!.querySelector('.layout-menu-row')!, 'Escape');
    expect([heard, field(card).value]).toEqual([[], 'Bins in']);
    // Nor does Ctrl+Return in a menu send the draft under it.
    await key(card, menu(card, 'date')!.querySelector('.layout-menu-row')!, 'Enter', {
      ctrlKey: true,
    });
    expect(at.fake.calls).toEqual([]);
  });

  it('put focus back on their button after a key’s pick', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    picker(card, 'date')!.click();
    await settle([card]);
    const today = [...menu(card, 'date')!.querySelectorAll<HTMLElement>('.layout-menu-row')][1];
    today.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 0 }));
    await settle([card]);
    expect(menu(card, 'date')!.open).toBe(false);
    expect(card.shadowRoot!.activeElement).toBe(picker(card, 'date'));
  });

  it('keep their button as a first date is picked or cleared, for focus to go back to', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    const button = picker(card, 'date');
    await choose(card, 'date', 'Tomorrow');
    expect([picker(card, 'date'), pickers(card)]).toEqual([button, ['Tomorrow', 'Add Time']]);
    await choose(card, 'date', 'No date');
    expect([picker(card, 'date'), pickers(card)]).toEqual([button, ['Add Date']]);
  });

  /**
   * Closes a menu as WebKit and Firefox on macOS do after a press opened it: focus goes back to the
   * card, outside the row, as the dialog closes. Focus starts in the menu, where opening it put it.
   */
  function closingToCard(card: Card, which: 'date' | 'time') {
    const dialog = menu(card, which)!;
    (dialog.querySelector<HTMLElement>('[autofocus]') ?? dialog).focus();
    const away = $(card, '.todo-rail-row')!;
    const close = dialog.close.bind(dialog);
    dialog.close = () => {
      const was = card.shadowRoot!.activeElement ?? dialog;
      close();
      away.focus();
      was.dispatchEvent(
        new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget: away }),
      );
    };
    return away;
  }

  it('keep an empty row open as a press picks Pick a Date…, where focus went back to the card', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    picker(card, 'date')!.click();
    await settle([card]);
    closingToCard(card, 'date');
    const row = [...menu(card, 'date')!.querySelectorAll<HTMLElement>('.layout-menu-row')].pop()!;
    row.focus();
    row.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
    await settle([card]);
    await vi.advanceTimersByTimeAsync(0);
    await settle([card]);
    expect($(card, '.todo-add-controls')).not.toBeNull();
    const date = await readDatePicker(card.shadowRoot!);
    expect(date.shadowRoot!.querySelector('dialog')?.open).toBe(true);
  });

  it('close an empty row once a scroll closed their menu with focus left outside it', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    picker(card, 'date')!.click();
    await settle([card]);
    closingToCard(card, 'date');
    closeMenu(menu(card, 'date')!, 'scroll');
    await settle([card]);
    expect($(card, '.todo-add-controls')).not.toBeNull();
    await vi.advanceTimersByTimeAsync(0);
    await settle([card]);
    expect($(card, '.todo-add-controls')).toBeNull();
  });
});

describe('stepping back', () => {
  it('discards the draft with Cancel and closes the row', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await type(card, notes(card)!, 'Blue');
    await choose(card, 'date', 'Tomorrow');
    $(card, '.todo-add-cancel')!.dispatchEvent(
      new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }),
    );
    await settle([card]);
    expect([field(card).value, $(card, '.todo-add-controls')]).toEqual(['', null]);
    expect(at.fake.calls).toEqual([]);
    // From the keyboard, focus goes back to the closed title, which stays closed.
    await open(card);
    await type(card, field(card), 'Mop');
    $(card, '.todo-add-cancel')!.dispatchEvent(
      new MouseEvent('click', { bubbles: true, composed: true, detail: 0 }),
    );
    await settle([card]);
    expect([card.shadowRoot!.activeElement, $(card, '.todo-add-controls')]).toEqual([
      field(card),
      null,
    ]);
  });

  it('clears the draft on Escape, then closes the row, then lets Escape go on', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    await type(card, field(card), 'Bins in');
    await choose(card, 'date', 'Tomorrow');
    let ev = await key(card, field(card), 'Escape');
    expect([ev.defaultPrevented, field(card).value, pickers(card)[0]]).toEqual([
      true,
      '',
      'Add Date',
    ]);
    expect($(card, '.todo-add-controls')).not.toBeNull();
    ev = await key(card, field(card), 'Escape');
    expect([ev.defaultPrevented, $(card, '.todo-add-controls')]).toEqual([true, null]);
    ev = await key(card, field(card), 'Escape');
    expect(ev.defaultPrevented).toBe(false);
  });

  it('puts focus back in its own row, never in a copy of it playing its way out', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    await type(card, field(card), 'Mop');
    const row = $(card, '.todo-add-row')!;
    const copy = row.cloneNode(true) as HTMLElement;
    row.before(copy);
    retire(copy);
    const cancel = row.querySelector<HTMLElement>('.todo-add-cancel')!;
    cancel.focus();
    cancel.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 0 }));
    await settle([card]);
    expect(card.shadowRoot!.activeElement).toBe(row.querySelector('.todo-add-field'));
  });

  it('closes an empty row from its notes, and keeps it closed as focus goes back', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    notes(card)!.focus();
    const ev = await key(card, notes(card)!, 'Escape');
    expect([ev.defaultPrevented, $(card, '.todo-add-controls')]).toEqual([true, null]);
    expect(card.shadowRoot!.activeElement).toBe(field(card));
  });

  it('closes a picked time’s field first, and clears the draft with one more press', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    await type(card, field(card), 'Bins in');
    await choose(card, 'date', 'Tomorrow');
    await choose(card, 'time', 'Pick a Time…');
    await key(card, $(card, '.todo-add-time')!, 'Escape');
    expect([$(card, '.todo-add-time'), pickers(card)]).toEqual([null, ['Tomorrow', 'Add Time']]);
    await choose(card, 'time', 'Evening');
    await key(card, field(card), 'Escape');
    expect([field(card).value, pickers(card)]).toEqual(['', ['Add Date']]);
  });

  it('keeps the row open while a press on a button blurs the title, as WebKit’s does', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    const date = picker(card, 'date')!;
    date.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    field(card).blur();
    field(card).dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget: null }),
    );
    await settle([card]);
    expect(date.isConnected).toBe(true);
    date.click();
    document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
    await vi.advanceTimersByTimeAsync(0);
    await settle([card]);
    expect(menu(card, 'date')?.open).toBe(true);
  });

  it('stays open for Add Date pressed from an empty title, as WebKit on iOS orders a tap (backlog item 600)', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    const date = picker(card, 'date')!;
    const tap = { bubbles: true, composed: true, pointerId: 2, pointerType: 'touch' };
    // The finger lands and lifts; a task or more later come the title's blur, toward nothing, and
    // the click.
    date.dispatchEvent(new PointerEvent('pointerdown', tap));
    date.dispatchEvent(new PointerEvent('pointerup', tap));
    await vi.advanceTimersByTimeAsync(40);
    field(card).blur();
    field(card).dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget: null }),
    );
    await settle([card]);
    expect(date.isConnected).toBe(true);
    date.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
    await vi.advanceTimersByTimeAsync(0);
    await settle([card]);
    expect(menu(card, 'date')?.open).toBe(true);
    const tomorrow = [
      ...menu(card, 'date')!.querySelectorAll<HTMLElement>('.layout-menu-row'),
    ].find((each) => text(each.querySelector('.layout-menu-label')) === 'Tomorrow')!;
    tomorrow.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
    await settle([card]);
    // A date chosen first, the title is still to type.
    expect([pickers(card), field(card).value]).toEqual([['Tomorrow', 'Add Time'], '']);
  });

  it('closes a row a press left once the press is over, where nothing in it took focus', async () => {
    // Over with the click its release brings, or, where none follows, as WebKit on iOS sends none
    // for a tap on nothing that takes one, a moment after the release.
    for (const click of [true, false]) {
      const card = await onList(CHORES, home());
      await open(card);
      const controls = $(card, '.todo-add-controls')!;
      controls.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
      field(card).blur();
      field(card).dispatchEvent(
        new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget: null }),
      );
      await settle([card]);
      expect($(card, '.todo-add-controls')).not.toBeNull();
      document.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
      if (click) controls.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
      await vi.advanceTimersByTimeAsync(0);
      await settle([card]);
      expect($(card, '.todo-add-controls') === null, `click: ${click}`).toBe(click);
      await vi.advanceTimersByTimeAsync(PRESS_CLICK_WAIT);
      await settle([card]);
      expect($(card, '.todo-add-controls'), `click: ${click}`).toBeNull();
      card.remove();
    }
  });

  it('closes an empty row a tap elsewhere leaves, in either order of blur and release', async () => {
    for (const order of ['blur first', 'release first'] as const) {
      const card = await onList(CHORES, home());
      await open(card);
      const away = $(card, '.todo-rail-row')!;
      const tap = { bubbles: true, composed: true, pointerId: 2, pointerType: 'touch' };
      const blur = () => {
        field(card).blur();
        field(card).dispatchEvent(
          new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget: null }),
        );
      };
      away.dispatchEvent(new PointerEvent('pointerdown', tap));
      if (order === 'blur first') blur();
      away.dispatchEvent(new PointerEvent('pointerup', tap));
      if (order === 'release first') blur();
      await vi.advanceTimersByTimeAsync(0);
      await settle([card]);
      expect($(card, '.todo-add-controls'), order).toBeNull();
      card.remove();
    }
  });

  it('closes an empty date picker on Escape without setting a due, writing, or losing the draft', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await choose(card, 'date', 'Pick a Date…');
    const date = await readDatePicker(card.shadowRoot!);
    const escape = new Event('cancel', { cancelable: true });
    date.shadowRoot!.querySelector('dialog')!.dispatchEvent(escape);
    await settle([card]);
    expect([
      escape.defaultPrevented,
      date.isConnected,
      field(card).value,
      pickers(card),
      calls(at),
    ]).toEqual([true, false, 'Bins in', ['Add Date'], []]);
    expect(card.shadowRoot!.activeElement).toBe(picker(card, 'date'));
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
    expect([field(card).value, $(card, '.todo-add-controls') !== null]).toEqual(['Bins in', true]);

    await type(card, field(card), '');
    field(card).dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget: away }),
    );
    await settle([card]);
    expect($(card, '.todo-add-controls')).toBeNull();
  });
});

describe('a draft', () => {
  it('outlives switching list, destination and layout', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    await type(card, field(card), 'Bins in');
    await type(card, notes(card)!, 'Blue');
    await choose(card, 'date', 'Tomorrow');
    const back = async () => {
      $(card, `.todo-rail-row[data-at="list:${CHORES}"]`)!.click();
      await settle([card]);
      expect([field(card).value, notes(card)?.value, pickers(card)[0]]).toEqual([
        'Bins in',
        'Blue',
        'Tomorrow',
      ]);
    };
    $(card, `.todo-rail-row[data-at="list:${SHOPPING}"]`)!.click();
    await settle([card]);
    expect(field(card).value).toBe('');
    await back();
    $(card, '.todo-tile[data-at="all"]')!.click();
    await settle([card]);
    await back();
    $(card, '[data-view="month"]')!.click();
    await settle([card]);
    expect($(card, '.todo-add-row')).toBeNull();
    $(card, '[data-view="todos"]')!.click();
    await settle([card]);
    await back();
  });

  it('stays with a card taken off the page and put back', async () => {
    const card = await onList(CHORES, home());
    await open(card);
    await type(card, field(card), 'Bins in');
    card.remove();
    await settle([card]);
    document.body.appendChild(card);
    await settle([card]);
    expect(field(card).value).toBe('Bins in');
  });

  it('is shared with the card’s full-size overlay, even while the card is off the page', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    (card as unknown as { _openOverlay(): void })._openOverlay();
    const { config, todos } = requests[requests.length - 1].dialogParams as {
      config: Record<string, unknown>;
      todos: unknown;
    };
    const inner = document.createElement('calendar-card-pro-dev') as Card & {
      overlayFrame?: unknown;
    };
    inner.overlayFrame = { close() {}, hidden: [], todos };
    inner.setConfig(config);
    inner.hass = at.hass;
    document.body.appendChild(inner);
    await settle([inner]);
    deliverWidth(inner, 1200);
    vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
    await settle([inner, card]);
    $(inner, `.todo-rail-row[data-at="list:${CHORES}"]`)!.click();
    await settle([inner]);
    expect(field(inner).value).toBe('Bins in');
    // The card leaves the page and comes back while the overlay is open. Off the page, it is no
    // longer drawn for the overlay's drafts: its rows let go of it.
    card.remove();
    await settle([card, inner]);
    const repaint = vi.spyOn(card as unknown as { _repaintInPlace(): void }, '_repaintInPlace');
    try {
      await type(inner, field(inner), 'Bins in and out');
      expect(repaint).not.toHaveBeenCalled();
    } finally {
      repaint.mockRestore();
    }
    document.body.appendChild(card);
    await settle([card, inner]);
    expect(field(card).value).toBe('Bins in and out');
    await type(card, field(card), 'Bins out');
    await settle([inner]);
    expect(field(inner).value).toBe('Bins out');
  });

  it('is a card’s own, never another card’s', async () => {
    const at = home();
    const first = await onList(CHORES, at);
    await open(first);
    await type(first, field(first), 'Bins in');
    const second = await onList(CHORES, at);
    expect(field(second).value).toBe('');
    expect(field(first).value).toBe('Bins in');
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
    await choose(card, 'date', 'Tomorrow');
    $(card, '.todo-add-info')!.click();
    await settle([card]);
    const root = await popover(card, at);
    expect(root.querySelector<HTMLTextAreaElement>('textarea.cell.title')?.value).toBe('Bins in');
    // Read as text until they are pressed, as in a to-do's details.
    expect(text(root.querySelector('.cell.notes .lines')!)).toBe('The blue one');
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
    await choose(card, 'date', 'Tomorrow');
    menu(card, 'time')?.close();
    $(card, '.todo-add-info')!.click();
    await settle([card]);
    const root = await popover(card, at);
    expect(root.querySelector<HTMLButtonElement>('.todo-due .date-field')?.value).toBe(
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

  it('draws the open row, its buttons and their icons in system colors where colors are forced', () => {
    const sheet = todoStyles(css).cssText.replace(/\s+/g, ' ');
    const forced = sheet.slice(sheet.indexOf('@media (forced-colors: active)'));
    for (const rule of [
      '.todo-add-row.open { outline: 1px solid CanvasText; }',
      '.todo-add-row.open:focus-within { outline: 2px solid Highlight; }',
      '.todo-picker, .todo-add-cancel, .todo-add-send { border: 1px solid ButtonText; }',
      '.todo-picker .todo-icon, .todo-add-choice .todo-icon, .todo-add-info .todo-icon, .todo-info .todo-icon { color: inherit; }',
      '.todo-picker.is-set { border-color: Highlight; }',
      '.todo-add-field:focus-visible, .todo-add-notes:focus-visible { outline: 2px solid Highlight; }',
    ])
      expect(forced).toContain(rule);
  });

  it('draws a native field blank while its value is not whole, in the secondary text color', async () => {
    const sheet = todoStyles(css).cssText.replace(/\s+/g, ' ');
    expect(sheet).toContain('input.todo-picker.todo-blank { color: var(--secondary-text-color); }');
    const card = await onList(CHORES, home());
    await open(card);
    await type(card, field(card), 'Bins in');
    await choose(card, 'date', 'Tomorrow');
    await choose(card, 'time', 'Pick a Time…');
    const time = $<HTMLInputElement>(card, '.todo-add-time')!;
    // It opens whole (backlog item 562).
    expect(time.classList.contains('todo-blank')).toBe(false);
    // A part cleared, as WebKit gives it: `input` at once, `change` only as focus leaves.
    time.value = '';
    time.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    expect(time.classList.contains('todo-blank')).toBe(true);
    time.value = '09:30';
    time.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    expect(time.classList.contains('todo-blank')).toBe(false);
  });

  it('gives a finger 44 px for the pills, Cancel and Add', () => {
    const sheet = todoStyles(css).cssText.replace(/\s+/g, ' ');
    const coarse = sheet.slice(sheet.indexOf('@media (pointer: coarse) { .todo-add-cancel'));
    expect(coarse).toContain(
      '.todo-add-cancel, .todo-add-send { min-block-size: 44px; border-radius: 22px; }',
    );
    // A pill is drawn 36 px tall and reaches 4 px past each edge, inside the bar's 4 px padding.
    expect(coarse).toContain(
      '.todo-picker { position: relative; min-block-size: 36px; border-radius: 18px; }',
    );
    expect(coarse).toContain(
      ".todo-picker::after { content: ''; position: absolute; inset: -4px -3px; }",
    );
    expect(sheet).toContain('.todo-add-pickers { display: flex; flex: 1 1 0%; flex-wrap: nowrap;');
    expect(sheet).toMatch(/\.todo-add-pickers \{[^}]* margin: -4px; padding: 4px;/);
  });

  it('draws Add in the theme’s primary color, its text the theme’s text on it, else black or white', () => {
    const sheet = todoStyles(css).cssText.replace(/\s+/g, ' ');
    // The fill is the primary itself, with no shade of the card's own (backlog item 562).
    expect(sheet).toContain(
      '.todo-add-send { padding-inline: 16px; background: var(--primary-color); color: var(--todo-add-on); }',
    );
    expect(sheet).not.toContain('--todo-add-fill');
    // The theme's text on its primary, as Home Assistant's buttons draw it. Where the theme sets
    // none: white, then black or white from the primary's luminance, then contrast-color(), each
    // tier where the browser has it; the relative colors behind the crash guard (#731, #742). The
    // wash is the opposite of whichever text was taken.
    expect(sheet).toContain(
      '--todo-add-contrast: #fff; --todo-add-on: var(--text-primary-color, var(--todo-add-contrast)); --todo-add-away: #000;',
    );
    const relative = sheet.indexOf(
      '@supports (color: color(from red xyz-d65 x y z)) and (content-visibility: auto) and (width: round(1px, 1px))',
    );
    const contrast = sheet.indexOf('@supports (color: contrast-color(red))');
    expect(relative).toBeGreaterThan(-1);
    expect(contrast).toBeGreaterThan(relative);
    expect(sheet.slice(relative, contrast)).toContain(
      '--todo-add-contrast: color( from var(--primary-color) xyz-d65 calc(0.9505 * clamp(0, (0.179 - y) * 100000, 1)) clamp(0, (0.179 - y) * 100000, 1) calc(1.089 * clamp(0, (0.179 - y) * 100000, 1)) ); --todo-add-away: color( from var(--todo-add-on) xyz-d65 calc(0.9505 * clamp(0, (0.179 - y) * 100000, 1)) clamp(0, (0.179 - y) * 100000, 1) calc(1.089 * clamp(0, (0.179 - y) * 100000, 1)) );',
    );
    expect(sheet.slice(contrast)).toContain(
      '--todo-add-contrast: contrast-color(var(--primary-color)); --todo-add-away: contrast-color(var(--todo-add-on));',
    );
    // A pointer over it and a press lay the color away from its text over the fill.
    expect(sheet).toContain(
      '--todo-add-hover: color-mix(in srgb, var(--todo-add-away) 8%, transparent); --todo-add-press: color-mix(in srgb, var(--todo-add-away) 16%, transparent);',
    );
    expect(sheet).toContain(
      '@media (hover: hover) { .todo-add-send:not([disabled]):hover { background-image: linear-gradient(var(--todo-add-hover), var(--todo-add-hover)); } }',
    );
    expect(sheet).toContain(
      '.todo-add-send:not([disabled]):active { background-image: linear-gradient(var(--todo-add-press), var(--todo-add-press)); }',
    );
    expect(sheet).toContain(
      '.todo-picker.is-set { background: var(--todo-selected); color: var(--todo-chosen-ink); }',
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
      "@media (hover: hover) { .todo-row > .todo-info { display: grid; visibility: hidden; } .todo-row:hover > .todo-info, .todo-row:focus-within > .todo-info, .todo-row > .todo-info[aria-expanded='true'] { visibility: visible; } }",
    );
  });
});

describe('Notes, in every to-do form (backlog item 505)', () => {
  it('names a to-do’s notes Notes in its details', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    $(card, '.todo-rows .todo-row .todo-info')!.click();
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

/**
 * Today in sections (backlog items 546 and 575): Overdue for earlier days, Any Time, then Morning,
 * Afternoon and Tonight, each but Overdue ending with an add row while a list takes its to-dos,
 * empty or not, on every width: the section sets the day, a chip the list, which the card
 * remembers, and a period starts a to-do at its next time, so none is overdue as it lands, or asks
 * for one once it has no full hour left. A draft whose time passed or whose list stopped taking it
 * says so and sends nothing until the viewer chooses again. The clock is UTC here; the zones are
 * `todo-today.dst.test.ts`'s.
 */
describe('Today in sections (backlog item 546)', () => {
  /** A card on Today at a moment, Chores and Tasks holding the to-dos given. */
  async function onToday(
    at: Home,
    moment: string,
    chores: ReturnType<typeof pushed>[] = TODAY_CHORES,
  ): Promise<Card> {
    vi.setSystemTime(new Date(moment));
    const card = await onList(CHORES, at);
    at.fake.push(CHORES, chores);
    at.fake.push(TASKS, [pushed('k1', 'Pick up the parcel', { due: '2026-11-20' })]);
    await settle([card]);
    $(card, '.todo-tile[data-at="today"]')!.click();
    await settle([card]);
    return card;
  }

  const TODAY_CHORES = [
    pushed('o1', 'Pay the bill', { due: '2026-11-18' }),
    pushed('a1', 'Water the plants', { due: '2026-11-20' }),
    pushed('m1', 'Feed the cat', { due: '2026-11-20T08:30:00Z' }),
    pushed('p1', 'Call the school', { due: '2026-11-20T13:00:00Z' }),
    pushed('t1', 'Take the bins out', { due: '2026-11-20T18:00:00Z' }),
  ];

  const sections = (card: Card) =>
    $$(card, 'section.todo-section').map((each) => each.dataset.section);
  // A row of several lists names its list after its title (backlog item 821), read here before
  // what the line under the title says.
  const rowsOf = (card: Card, section: string) =>
    $$(card, `.todo-rows[data-group="today:${section}"] .todo-row`).map((row) => [
      text(row.querySelector('.todo-title')),
      [
        text(row.querySelector('.todo-source')),
        text(row.querySelector('.todo-meta-due, .todo-meta:not(.todo-meta-sourced)')),
      ]
        .filter(Boolean)
        .join(' · '),
    ]);
  const addRow = (card: Card, section: string) =>
    $(card, `.todo-add-row[data-row="today:${section}"]`);
  const fieldOf = (card: Card, section: string) =>
    addRow(card, section)!.querySelector<HTMLTextAreaElement>('.todo-add-field')!;
  const said = (card: Card, section: string) => {
    const box = fieldOf(card, section);
    return [
      box.getAttribute('aria-label'),
      text(card.shadowRoot!.getElementById(box.getAttribute('aria-describedby')!.split(' ')[0])),
    ];
  };
  async function openRow(card: Card, section: string): Promise<void> {
    fieldOf(card, section).focus();
    fieldOf(card, section).dispatchEvent(
      new FocusEvent('focusin', { bubbles: true, composed: true }),
    );
    await settle([card]);
  }
  /** The list chip's menu, opened from a section's row: each row's name, and whether it can be chosen. */
  async function listMenu(card: Card, section: string): Promise<Array<[string, boolean]>> {
    addRow(card, section)!.querySelector<HTMLElement>('[data-picker="list"]')!.click();
    await settle([card]);
    const dialog = addRow(card, section)!.querySelector<HTMLDialogElement>(
      'dialog[data-menu="list"]',
    )!;
    expect(dialog.open).toBe(true);
    return [...dialog.querySelectorAll<HTMLElement>('.layout-menu-row')].map((row) => [
      row.getAttribute('aria-label')!,
      row.getAttribute('aria-disabled') !== 'true',
    ]);
  }
  async function pickList(card: Card, section: string, name: string): Promise<void> {
    const row = [
      ...addRow(card, section)!.querySelectorAll<HTMLElement>(
        'dialog[data-menu="list"] .layout-menu-row',
      ),
    ].find((each) => each.getAttribute('aria-label') === name)!;
    row.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
    await settle([card]);
  }

  it('draws Overdue, Any Time and the periods, a time earlier today kept in its period', async () => {
    const card = await onToday(home(), '2026-11-20T10:40:00Z');
    expect(sections(card)).toEqual(['overdue', 'anyTime', 'morning', 'afternoon', 'tonight']);
    expect($$(card, 'section.todo-section > h3').map(text)).toEqual([
      'Overdue',
      'Any Time',
      'Morning',
      'Afternoon',
      'Tonight',
    ]);
    expect($(card, 'section[data-section="overdue"] > h3')!.className).toContain(
      'todo-overdue-heading',
    );
    // Under Overdue's heading a row says its day alone; in a period an earlier time says Overdue.
    expect(rowsOf(card, 'overdue')).toEqual([['Pay the bill', 'Chores · Wed 18']]);
    // Today's order: ties keep each list's own order, across lists.
    expect(rowsOf(card, 'anyTime')).toEqual([
      ['Pick up the parcel', 'Tasks'],
      ['Water the plants', 'Chores'],
    ]);
    expect(rowsOf(card, 'morning')).toEqual([['Feed the cat', 'Chores · 8:30 has passed']]);
    expect(rowsOf(card, 'afternoon')).toEqual([['Call the school', 'Chores · 13:00']]);
    expect(rowsOf(card, 'tonight')).toEqual([['Take the bins out', 'Chores · 18:00']]);
    // Every section is laid out in a column of its own where the pane is wide (styles.ts).
    expect($$(card, '.todo-today-column').map((column) => column.children.length)).toEqual([
      2, 1, 1, 1,
    ]);
  });

  it('ends each section but Overdue with an add row, a period’s at its next time', async () => {
    const at = home();
    const card = await onToday(at, '2026-11-20T10:40:00Z');
    expect($$(card, '.todo-add-row').map((row) => row.dataset.row)).toEqual([
      'today:anyTime',
      'today:morning',
      'today:afternoon',
      'today:tonight',
    ]);
    expect(said(card, 'anyTime')).toEqual(['Add to-do, Any Time', 'Today, Chores']);
    expect(said(card, 'morning')).toEqual(['Add to-do, Morning', '11:00, Chores']);
    expect(said(card, 'afternoon')).toEqual(['Add to-do, Afternoon', '12:00, Chores']);
    expect(said(card, 'tonight')).toEqual(['Add to-do, Tonight', '17:00, Chores']);
    // Where an add lands is said, not drawn at the row's end, where it read as a to-do's own time
    // (backlog item 599).
    expect(
      $$(card, '.todo-add-row').map((row) => [...row.children].map((each) => each.className)),
    ).toEqual(Array(4).fill(['todo-check', 'todo-add-field', 'todo-visually-hidden']));
    // Open, the section sets the day: a list chip and the time, no date; Any Time has no time.
    await openRow(card, 'afternoon');
    expect([...addRow(card, 'afternoon')!.querySelectorAll(DUE_PILLS)].map(pillWords)).toEqual([
      '12:00',
      'Chores',
    ]);
    await type(card, fieldOf(card, 'afternoon'), 'Buy stamps');
    await key(card, fieldOf(card, 'afternoon'), 'Enter');
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Buy stamps', due_datetime: '2026-11-20T12:00:00+00:00' }],
    ]);
    await openRow(card, 'anyTime');
    expect([...addRow(card, 'anyTime')!.querySelectorAll(DUE_PILLS)].map(pillWords)).toEqual([
      'Chores',
    ]);
    await type(card, fieldOf(card, 'anyTime'), 'Ring Ben');
    await key(card, fieldOf(card, 'anyTime'), 'Enter');
    expect(calls(at)[1]).toEqual(['add_item', { item: 'Ring Ben', due_date: '2026-11-20' }]);
  });

  it('offers every list that can add, says why one cannot, and remembers the list chosen', async () => {
    const card = await onToday(home(), '2026-11-20T10:40:00Z');
    await openRow(card, 'morning');
    expect(await listMenu(card, 'morning')).toEqual([
      ['Chores', true],
      ["Shopping doesn't keep dates.", false],
      ["Tasks doesn't keep times.", false],
      ['Timed', true],
      ["Noted doesn't keep dates.", false],
    ]);
    // A list that keeps a day only with a time takes nothing Any Time adds.
    await openRow(card, 'anyTime');
    expect(await listMenu(card, 'anyTime')).toEqual([
      ['Chores', true],
      ["Shopping doesn't keep dates.", false],
      ['Tasks', true],
      ["Noted doesn't keep dates.", false],
    ]);
    await pickList(card, 'anyTime', 'Tasks');
    // Tasks keeps no times, so the periods stay on Chores.
    expect(said(card, 'morning')[1]).toBe('11:00, Chores');
    $<HTMLElement>(card, '.todo-tile[data-at="all"]')!.click();
    await settle([card]);
    $<HTMLElement>(card, '.todo-tile[data-at="today"]')!.click();
    await settle([card]);
    expect(said(card, 'anyTime')[1]).toBe('Today, Tasks');
    await openRow(card, 'tonight');
    await listMenu(card, 'tonight');
    await pickList(card, 'tonight', 'Timed');
    expect(said(card, 'afternoon')[1]).toBe('12:00, Timed');
    // Timed takes nothing Any Time adds, so Any Time starts on the first list that does.
    expect(said(card, 'anyTime')[1]).toBe('Today, Chores');
  });

  // RV1 finding 60: a card's drafts and the list its section rows chose were kept in page-wide
  // maps by card id, which nothing cleared. They are kept on a book held weakly by a token of the
  // card's own, which its overlay's frame carries, so they go with the card and its overlay.
  it('keeps the drafts and the list chosen with the card, by a token its overlay shares', async () => {
    const books: Array<
      [unknown, { drafts?: Map<string, { title: string }>; remembered?: string }]
    > = [];
    const set = vi.spyOn(WeakMap.prototype, 'set');
    let card: Card;
    try {
      card = await onToday(home(), '2026-11-20T10:40:00Z');
      await openRow(card, 'anyTime');
      await listMenu(card, 'anyTime');
      await pickList(card, 'anyTime', 'Tasks');
      await type(card, fieldOf(card, 'anyTime'), 'Bins in');
      for (const [key, value] of set.mock.calls) {
        if ((value as { drafts?: unknown } | null)?.drafts instanceof Map) {
          books.push([key, value as (typeof books)[number][1]]);
        }
      }
    } finally {
      set.mockRestore();
    }
    const owner = (card as unknown as { _todoHost: { draftOwner: object } })._todoHost.draftOwner;
    expect(books).toHaveLength(1);
    const [key, book] = books[0];
    expect(key).toBe(owner);
    expect(book.remembered).toBe(TASKS);
    expect([...book.drafts!.values()].map((draft) => [draft.title, draft])).toEqual([
      ['Bins in', expect.objectContaining({ listId: TASKS })],
    ]);
    // The overlay is handed the same token, and so writes into the same book.
    (card as unknown as { _openOverlay(): void })._openOverlay();
    const { todos } = requests[requests.length - 1].dialogParams as {
      todos: { draftOwner?: object };
    };
    expect(todos.draftOwner).toBe(owner);
  });

  /** What a section's open row draws among its pickers, by their words. */
  const pickersOf = (card: Card, section: string) =>
    [...addRow(card, section)!.querySelectorAll(DUE_PILLS)].map(pillWords);

  it('keeps a period’s add row once no full hour is left, asking for a time (backlog item 575)', async () => {
    const at = home();
    const card = await onToday(at, '2026-11-20T10:40:00Z');
    expect(said(card, 'morning')[1]).toBe('11:00, Chores');
    // Nothing else draws the card at 11:00: the view's own hour does.
    await vi.advanceTimersByTimeAsync(20 * 60_000 + 1);
    await settle([card]);
    expect(rowsOf(card, 'morning')).toHaveLength(1);
    // At rest it names its list alone, the time being the viewer's to choose.
    expect(said(card, 'morning')).toEqual(['Add to-do, Morning', 'Today, Chores']);
    expect(said(card, 'afternoon')[1]).toBe('12:00, Chores');
    await openRow(card, 'morning');
    expect(pickersOf(card, 'morning')).toEqual(['Add Time', 'Required', 'Chores']);
    await type(card, fieldOf(card, 'morning'), 'Buy stamps');
    await key(card, fieldOf(card, 'morning'), 'Enter');
    // Nothing goes without a time, which would put it under Any Time: the time menu opens instead.
    expect(calls(at)).toEqual([]);
    const time = addRow(card, 'morning')!.querySelector<HTMLDialogElement>(
      'dialog[data-menu="time"]',
    )!;
    expect(time.open).toBe(true);
    expect(
      [...time.querySelectorAll('.layout-menu-label')].map((each) => text(each)),
    ).not.toContain('No time');
    expect(addRow(card, 'morning')!.querySelector('.todo-add-required.todo-error')).not.toBeNull();
    // A time the viewer chooses is theirs, even one already passed.
    await pickTime(card, 'morning', 'Morning');
    await key(card, fieldOf(card, 'morning'), 'Enter');
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Buy stamps', due_datetime: '2026-11-20T09:00:00+00:00' }],
    ]);
  });

  it('draws every section with its add row, empty or not, on every width (backlog item 575)', async () => {
    const card = await onToday(
      home(),
      '2026-11-20T12:30:00Z',
      TODAY_CHORES.filter((item) => item.uid !== 'm1'),
    );
    expect(sections(card)).toEqual(['overdue', 'anyTime', 'morning', 'afternoon', 'tonight']);
    expect(rowsOf(card, 'morning')).toEqual([]);
    expect($$(card, '.todo-add-row').map((row) => row.dataset.row)).toEqual([
      'today:anyTime',
      'today:morning',
      'today:afternoon',
      'today:tonight',
    ]);
    expect(said(card, 'afternoon')[1]).toBe('13:00, Chores');
    // Nothing in the stylesheet hides a section or its column, at any width.
    const hiding = declarations(todoStyles(css).cssText).filter(
      (each) =>
        (each.property === 'display' && each.value === 'none') ||
        (each.property === 'visibility' && each.value === 'hidden'),
    );
    const today = $$(card, 'section.todo-section, .todo-today-column, .todo-today-columns');
    expect(today.length).toBeGreaterThan(5);
    for (const element of today) {
      for (const each of hiding) {
        for (const selector of each.selectors) {
          if (selector.includes(':host')) continue;
          expect(element.matches(selector), `${selector} hides ${element.className}`).toBe(false);
        }
      }
    }
  });

  it('leaves out a period no list can add to while it holds nothing', async () => {
    vi.setSystemTime(new Date('2026-11-20T10:40:00Z'));
    const at = home();
    const card = await onList(TASKS, at, { todo_lists: [TASKS] });
    at.fake.push(TASKS, [pushed('k1', 'Pick up the parcel', { due: '2026-11-20' })]);
    await settle([card]);
    $(card, '.todo-tile[data-at="today"]')!.click();
    await settle([card]);
    // Tasks keeps no times, so no part of the day can be added to or hold a to-do.
    expect(sections(card)).toEqual(['anyTime']);
    expect($$(card, '.todo-add-row').map((row) => row.dataset.row)).toEqual(['today:anyTime']);
  });

  it('keeps a draft whose time passed, says so, and sends it only at a time chosen', async () => {
    const at = home();
    const card = await onToday(at, '2026-11-20T10:40:00Z');
    await openRow(card, 'morning');
    await type(card, fieldOf(card, 'morning'), 'Buy stamps');
    await vi.advanceTimersByTimeAsync(20 * 60_000 + 30_000);
    await settle([card]);
    // Morning has no full hour left, but the draft keeps its row.
    const note = addRow(card, 'morning')!.querySelector('.todo-add-stale');
    expect(text(note)).toBe('11:00 has passed');
    const described = fieldOf(card, 'morning').getAttribute('aria-describedby')!.split(' ');
    expect(
      described.map((id) => text(addRow(card, 'morning')!.querySelector(`[id="${id}"]`))),
    ).toContain('11:00 has passed');
    const timeChip = addRow(card, 'morning')!.querySelector('[data-picker="time"]')!;
    expect(timeChip.classList.contains('is-error')).toBe(true);
    expect(timeChip.classList.contains('todo-overdue')).toBe(false);
    await key(card, fieldOf(card, 'morning'), 'Enter');
    expect(calls(at)).toEqual([]);
    const time = addRow(card, 'morning')!.querySelector<HTMLDialogElement>(
      'dialog[data-menu="time"]',
    )!;
    expect(time.open).toBe(true);
    // A time the viewer chooses is theirs, even one already passed.
    const row = [...time.querySelectorAll<HTMLElement>('.layout-menu-row')].find(
      (each) => text(each.querySelector('.layout-menu-label')) === 'Morning',
    )!;
    row.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
    await settle([card]);
    expect(addRow(card, 'morning')!.querySelector('.todo-add-stale')).toBeNull();
    await key(card, fieldOf(card, 'morning'), 'Enter');
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Buy stamps', due_datetime: '2026-11-20T09:00:00+00:00' }],
    ]);
  });

  it('asks an empty row left open past its period’s last hour for a time, never 11:00', async () => {
    const at = home();
    const card = await onToday(at, '2026-11-20T10:40:00Z');
    await openRow(card, 'morning');
    expect(pickersOf(card, 'morning')).toEqual(['11:00', 'Chores']);
    await vi.advanceTimersByTimeAsync(20 * 60_000 + 30_000);
    await settle([card]);
    // Nothing was typed or chosen before the hour, so nothing passed: it asks for a time.
    expect(pickersOf(card, 'morning')).toEqual(['Add Time', 'Required', 'Chores']);
    await type(card, fieldOf(card, 'morning'), 'Buy stamps');
    expect(addRow(card, 'morning')!.querySelector('.todo-add-stale')).toBeNull();
    await key(card, fieldOf(card, 'morning'), 'Enter');
    expect(calls(at)).toEqual([]);
  });

  /** Picks a row of a section row's time menu, by its words, as a press does. */
  async function pickTime(card: Card, section: string, words: string): Promise<void> {
    const time = addRow(card, section)!.querySelector<HTMLDialogElement>(
      'dialog[data-menu="time"]',
    )!;
    if (!time.open) {
      addRow(card, section)!.querySelector<HTMLElement>('[data-picker="time"]')!.click();
      await settle([card]);
    }
    const row = [...time.querySelectorAll<HTMLElement>('.layout-menu-row')].find(
      (each) => text(each.querySelector('.layout-menu-label')) === words,
    )!;
    row.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
    await settle([card]);
  }

  it('moves a draft left overnight onto today once its time is chosen again', async () => {
    const at = home();
    const card = await onToday(at, '2026-11-20T22:30:00Z');
    await openRow(card, 'tonight');
    await type(card, fieldOf(card, 'tonight'), 'Feed the fish');
    await vi.advanceTimersByTimeAsync(9.5 * 3_600_000);
    await settle([card]);
    expect(text(addRow(card, 'tonight')!.querySelector('.todo-add-stale'))).toBe(
      'Fri 20 has passed',
    );
    await key(card, fieldOf(card, 'tonight'), 'Enter');
    expect(calls(at)).toEqual([]);
    await pickTime(card, 'tonight', 'Evening');
    expect(addRow(card, 'tonight')!.querySelector('.todo-add-stale')).toBeNull();
    await key(card, fieldOf(card, 'tonight'), 'Enter');
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Feed the fish', due_datetime: '2026-11-21T18:00:00+00:00' }],
    ]);
  });

  it('sends a stale draft at a time typed in its own field with Cmd+Return', async () => {
    const at = home();
    const card = await onToday(at, '2026-11-20T10:40:00Z');
    await openRow(card, 'morning');
    await type(card, fieldOf(card, 'morning'), 'Buy stamps');
    await vi.advanceTimersByTimeAsync(20 * 60_000 + 30_000);
    await settle([card]);
    await pickTime(card, 'morning', 'Pick a Time…');
    const box = addRow(card, 'morning')!.querySelector<HTMLInputElement>('.todo-add-time')!;
    box.value = '11:30';
    box.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await key(card, box, 'Enter', { metaKey: true });
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Buy stamps', due_datetime: '2026-11-20T11:30:00+00:00' }],
    ]);
  });

  /** Moves focus out of a section's row to the rail, as Tab or a press elsewhere does. */
  async function leaveRow(card: Card, section: string): Promise<void> {
    const away = $<HTMLElement>(card, '.todo-tile[data-at="all"]')!;
    away.focus();
    fieldOf(card, section).dispatchEvent(
      new FocusEvent('focusout', { bubbles: true, composed: true, relatedTarget: away }),
    );
    await settle([card]);
  }

  it('keeps a row past its last hour while Escape leaves focus in it, and after', async () => {
    const card = await onToday(home(), '2026-11-20T10:50:00Z');
    await openRow(card, 'morning');
    await type(card, fieldOf(card, 'morning'), 'Buy stamps');
    await vi.advanceTimersByTimeAsync(10 * 60_000 + 30_000);
    await settle([card]);
    // The first Escape lets the draft go, the second closes the row, focus kept in its title.
    await key(card, fieldOf(card, 'morning'), 'Escape');
    await key(card, fieldOf(card, 'morning'), 'Escape');
    expect(addRow(card, 'morning')).not.toBeNull();
    expect(addRow(card, 'morning')!.classList.contains('open')).toBe(false);
    expect(card.shadowRoot!.activeElement).toBe(fieldOf(card, 'morning'));
    // Once focus leaves, the row stays, as every section's does, its time the viewer's to choose.
    await leaveRow(card, 'morning');
    expect(said(card, 'morning')[1]).toBe('Today, Chores');
  });

  it('keeps a row past its last hour while a keyed Cancel puts focus back in its title', async () => {
    const card = await onToday(home(), '2026-11-20T10:50:00Z');
    await openRow(card, 'morning');
    await type(card, fieldOf(card, 'morning'), 'Buy stamps');
    await vi.advanceTimersByTimeAsync(10 * 60_000 + 30_000);
    await settle([card]);
    const cancel = addRow(card, 'morning')!.querySelector<HTMLButtonElement>('.todo-add-cancel')!;
    cancel.focus();
    cancel.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 0 }));
    await settle([card]);
    expect(addRow(card, 'morning')).not.toBeNull();
    expect(card.shadowRoot!.activeElement).toBe(fieldOf(card, 'morning'));
  });

  it('keeps a refused add’s row past its period’s last hour, with its words to restore', async () => {
    const at = home();
    const card = await onToday(at, '2026-11-20T15:50:00Z');
    at.fake.emit('disconnected');
    await openRow(card, 'afternoon');
    await type(card, fieldOf(card, 'afternoon'), 'Buy stamps');
    await key(card, fieldOf(card, 'afternoon'), 'Enter');
    await leaveRow(card, 'afternoon');
    await vi.advanceTimersByTimeAsync(10 * 60_000 + 30_000);
    await settle([card]);
    const failed = () => $(card, 'section[data-section="afternoon"] .todo-pending-row.todo-failed');
    expect(text(failed())).toBe(
      'Buy stamps 16:00 has passed · Not saved: The connection to Home Assistant was lost.',
    );
    failed()!.click();
    await settle([card]);
    expect(fieldOf(card, 'afternoon').value).toBe('Buy stamps');
  });

  it('takes a refused add back on the list it was sent to, another chosen since (backlog item 644)', async () => {
    const at = home();
    const card = await onToday(at, '2026-11-20T10:40:00Z');
    at.fake.emit('disconnected');
    await openRow(card, 'anyTime');
    await type(card, fieldOf(card, 'anyTime'), 'Ring Ben');
    await type(card, addRow(card, 'anyTime')!.querySelector('.todo-add-notes')!, 'About Friday');
    await key(card, fieldOf(card, 'anyTime'), 'Enter');
    await openRow(card, 'anyTime');
    await listMenu(card, 'anyTime');
    await pickList(card, 'anyTime', 'Tasks');
    expect(said(card, 'anyTime')[1]).toBe('Today, Tasks');
    $(card, 'section[data-section="anyTime"] .todo-pending-row.todo-failed')!.click();
    await settle([card]);
    expect([
      fieldOf(card, 'anyTime').value,
      addRow(card, 'anyTime')!.querySelector<HTMLTextAreaElement>('.todo-add-notes')!.value,
      said(card, 'anyTime')[1],
    ]).toEqual(['Ring Ben', 'About Friday', 'Today, Chores']);
  });

  it('keeps a draft on the list it was begun on, and asks again once that list stops taking it', async () => {
    const at = home();
    const card = await onToday(at, '2026-11-20T10:40:00Z');
    await openRow(card, 'afternoon');
    await type(card, fieldOf(card, 'afternoon'), 'Call Ben');
    card.hass = {
      ...at.hass,
      states: {
        ...at.hass.states,
        [CHORES]: {
          ...at.hass.states[CHORES],
          attributes: { supported_features: 87, friendly_name: 'Chores' },
        },
      },
    } as Types.Hass;
    await settle([card]);
    expect(text(addRow(card, 'afternoon')!.querySelector('.todo-add-stale'))).toBe(
      "Chores doesn't keep times.",
    );
    await key(card, fieldOf(card, 'afternoon'), 'Enter');
    expect(calls(at)).toEqual([]);
    expect(
      addRow(card, 'afternoon')!.querySelector<HTMLDialogElement>('dialog[data-menu="list"]')!.open,
    ).toBe(true);
    await pickList(card, 'afternoon', 'Timed');
    expect(addRow(card, 'afternoon')!.querySelector('.todo-add-stale')).toBeNull();
    await key(card, fieldOf(card, 'afternoon'), 'Enter');
    expect(at.fake.calls.map((call) => call.message.target)).toEqual([{ entity_id: TIMED }]);
    expect(calls(at)).toEqual([
      ['add_item', { item: 'Call Ben', due_datetime: '2026-11-20T12:00:00+00:00' }],
    ]);
  });

  describe('Overdue folded to its first three (backlog item 595)', () => {
    /** Six overdue to-dos, oldest first, and Today's own. */
    const OVERDUE = [11, 12, 13, 14, 15, 16].map((day) =>
      pushed(`o${day}`, `Overdue ${day}`, { due: `2026-11-${day}` }),
    );
    const overdueTitles = (card: Card) => rowsOf(card, 'overdue').map(([title]) => title);
    const toggle = (card: Card) => $(card, 'section[data-section="overdue"] .todo-overdue-toggle');

    it('starts folded where today holds to-dos, a native disclosure after its rows', async () => {
      const card = await onToday(home(), '2026-11-20T10:40:00Z', [
        ...OVERDUE,
        pushed('a1', 'Water the plants', { due: '2026-11-20' }),
      ]);
      expect(overdueTitles(card)).toEqual(['Overdue 11', 'Overdue 12', 'Overdue 13']);
      const button = toggle(card)!;
      expect(button.tagName).toBe('BUTTON');
      expect(button.getAttribute('type')).toBe('button');
      expect(button.getAttribute('aria-expanded')).toBe('false');
      expect(text(button)).toBe('Show 3 more overdue');
      // After Overdue's rows, before Any Time.
      expect(button.previousElementSibling?.classList.contains('todo-rows')).toBe(true);
      expect(sections(card)).toEqual(['overdue', 'anyTime', 'morning', 'afternoon', 'tonight']);

      button.focus();
      button.click();
      await settle([card]);
      expect(overdueTitles(card)).toHaveLength(6);
      // Focus moves to the first row it brought, which is drawn above the button.
      expect(card.shadowRoot!.activeElement?.closest<HTMLElement>('.todo-row')?.dataset.key).toBe(
        `uid\n${CHORES}\no14`,
      );
      // The same button now collapses.
      expect(toggle(card)).toBe(button);
      expect(button.getAttribute('aria-expanded')).toBe('true');
      expect(text(button)).toBe('Show less');

      // A check-off keeps it open.
      $(card, `[data-key="${CSS.escape(`uid\n${CHORES}\no11`)}"] input`)!.click();
      await settle([card]);
      expect(toggle(card)!.getAttribute('aria-expanded')).toBe('true');
      expect(overdueTitles(card)).toHaveLength(6);

      button.focus();
      button.click();
      await settle([card]);
      expect(overdueTitles(card)).toEqual(['Overdue 11', 'Overdue 12', 'Overdue 13']);
      expect(button.getAttribute('aria-expanded')).toBe('false');
      // Folding keeps focus on the button.
      expect(card.shadowRoot!.activeElement).toBe(button);
    });

    it('keeps the viewer’s choice while on Today, and folds again once they come back', async () => {
      const card = await onToday(home(), '2026-11-20T10:40:00Z', [
        ...OVERDUE,
        pushed('a1', 'Water the plants', { due: '2026-11-20' }),
      ]);
      toggle(card)!.click();
      await settle([card]);
      // A resize redraws without folding it.
      deliverWidth(card, 700, 400);
      await settle([card]);
      expect(overdueTitles(card)).toHaveLength(6);
      $<HTMLElement>(card, '.todo-tile[data-at="all"]')!.click();
      await settle([card]);
      $<HTMLElement>(card, '.todo-tile[data-at="today"]')!.click();
      await settle([card]);
      expect(overdueTitles(card)).toHaveLength(3);
    });

    it('starts open where today holds none, read from Today’s rows and not its count', async () => {
      const at = home();
      vi.setSystemTime(new Date('2026-11-20T10:40:00Z'));
      const card = await onList(CHORES, at);
      at.fake.push(CHORES, OVERDUE);
      at.fake.push(TASKS, []);
      await settle([card]);
      // Today's tile counts the overdue to-dos all the same.
      expect(text($(card, '.todo-tile[data-at="today"] .todo-tile-count'))).toBe('6');
      $(card, '.todo-tile[data-at="today"]')!.click();
      await settle([card]);
      expect(overdueTitles(card)).toHaveLength(6);
      expect(toggle(card)!.getAttribute('aria-expanded')).toBe('true');
      // A to-do for today arriving later leaves it open.
      at.fake.push(TASKS, [pushed('k1', 'Pick up the parcel', { due: '2026-11-20' })]);
      await settle([card]);
      expect(rowsOf(card, 'anyTime')).toHaveLength(1);
      expect(overdueTitles(card)).toHaveLength(6);
    });

    it.each([
      ['timed earlier today', '2026-11-20T08:30:00Z', 'morning'],
      ['timed later today', '2026-11-20T18:00:00Z', 'tonight'],
    ])('starts folded where today holds only a to-do %s', async (_name, due, period) => {
      const at = home();
      vi.setSystemTime(new Date('2026-11-20T10:40:00Z'));
      const card = await onList(CHORES, at);
      at.fake.push(CHORES, [...OVERDUE, pushed('t1', 'Feed the cat', { due })]);
      at.fake.push(TASKS, []);
      await settle([card]);
      $(card, '.todo-tile[data-at="today"]')!.click();
      await settle([card]);
      expect(rowsOf(card, 'anyTime')).toEqual([]);
      expect(rowsOf(card, period)).toHaveLength(1);
      expect(overdueTitles(card)).toEqual(['Overdue 11', 'Overdue 12', 'Overdue 13']);
      expect(toggle(card)!.getAttribute('aria-expanded')).toBe('false');
    });

    it('shows a fourth overdue to-do rather than a button for one', async () => {
      const card = await onToday(home(), '2026-11-20T10:40:00Z', [
        ...OVERDUE.slice(0, 4),
        pushed('a1', 'Water the plants', { due: '2026-11-20' }),
      ]);
      expect(overdueTitles(card)).toHaveLength(4);
      expect(toggle(card)).toBeNull();
    });
  });
});

describe('inline add row sets its list’s accent (backlog item 840)', () => {
  it('sets --calendar-card-todo-ring on .todo-add-row and colors its pickers via .todo-add-row rules', async () => {
    const card = await onList(CHORES, home());
    const row = $(card, '.todo-add-row')!;
    expect(row.style.getPropertyValue('--calendar-card-todo-ring')).not.toBe('');
    await open(card);
    // Date picker at rest and when set lives inside the .todo-add-row carrying --calendar-card-todo-ring.
    expect(picker(card, 'date')?.closest('.todo-add-row')).toBe(row);
    const sheet = declarations(todoStyles(css).cssText);
    expect(
      sheet.some(
        (decl) =>
          decl.at.length === 0 &&
          decl.selectors.includes('.todo-add-row .todo-picker') &&
          decl.property === '--calendar-card-toolbar-step-hover' &&
          decl.value === 'var(--calendar-card-wash-hover)',
      ),
    ).toBe(true);
    // Overdue pickers still win over .todo-add-row .todo-picker.
    const overdueStep = sheet.find(
      (decl) =>
        decl.at.length === 0 &&
        decl.selectors.includes('.todo-picker.todo-overdue') &&
        decl.property === '--calendar-card-toolbar-step-hover',
    );
    const addStep = sheet.find(
      (decl) =>
        decl.at.length === 0 &&
        decl.selectors.includes('.todo-add-row .todo-picker') &&
        decl.property === '--calendar-card-toolbar-step-hover',
    );
    expect(overdueStep!.index).toBeGreaterThan(addStep!.index);
  });
});

describe('where the add row sits (backlog item 848)', () => {
  /** A group's drawn order: each row's title, each sent copy's, the add row as ADD, "+N more". */
  const order = (card: Card, group: string) =>
    [...($(card, `.todo-rows[data-group="${group}"]`)?.children ?? [])].flatMap((each) =>
      each.classList.contains('todo-add-row')
        ? ['ADD']
        : each.classList.contains('todo-pending')
          ? [...each.querySelectorAll('.todo-title')].map((title) => `sent ${text(title)}`)
          : each.classList.contains('todo-more')
            ? ['MORE']
            : [text(each.querySelector('.todo-title'))],
    );
  const many = (count: number, due?: string) =>
    Array.from({ length: count }, (_, n) =>
      pushed(`x${n}`, `Task ${String(n).padStart(2, '0')}`, due ? { due } : {}),
    );

  it('is last on a list’s page, a sent copy above it, which stays put once it lands', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    expect(order(card, `list:${CHORES}`)).toEqual(['Water the plants', 'Dust the shelves', 'ADD']);
    await open(card);
    await type(card, field(card), 'Bins in');
    await key(card, field(card), 'Enter');
    expect(order(card, `list:${CHORES}`)).toEqual([
      'Water the plants',
      'Dust the shelves',
      'sent Bins in',
      'ADD',
    ]);
    // Home Assistant takes it and sends it back at the list's end: it takes its copy's place,
    // above the row.
    at.fake.calls[0].resolve();
    at.fake.push(CHORES, [
      pushed('w1', 'Water the plants'),
      pushed('d1', 'Dust the shelves'),
      pushed('b1', 'Bins in'),
    ]);
    await settle([card]);
    expect(order(card, `list:${CHORES}`)).toEqual([
      'Water the plants',
      'Dust the shelves',
      'Bins in',
      'ADD',
    ]);
    // Typing on: the same row, focused through it all.
    expect(card.shadowRoot!.activeElement).toBe(field(card));
  });

  it('keeps a field typed in in view as what it sends lands above it, and scrolls no further', async () => {
    const at = home();
    const card = await onList(CHORES, at, { card_height: '600px' });
    await open(card);
    const body = $(card, '.todo-pane-body')!;
    const row = $(card, '.todo-add-row')!;
    vi.spyOn(body, 'getBoundingClientRect').mockReturnValue({ top: 0, bottom: 500 } as DOMRect);
    // The field stands whole in the pane until a sent copy above it pushes it 40 px past its end.
    const pushedBy = () =>
      row.previousElementSibling?.querySelector('.todo-pending-row') ? 40 : 0;
    vi.spyOn(field(card), 'getBoundingClientRect').mockImplementation(
      () => new DOMRect(0, 460 + pushedBy() - body.scrollTop, 300, 40),
    );
    body.scrollTop = 0;
    await type(card, field(card), 'Bins in');
    await key(card, field(card), 'Enter');
    expect($$(card, '.todo-pending-row')).toHaveLength(1);
    expect(body.scrollTop).toBe(40);
    // Scrolled away from it, the pane is left where the viewer put it.
    vi.spyOn(field(card), 'getBoundingClientRect').mockReturnValue({
      top: 900,
      bottom: 1000,
    } as DOMRect);
    await type(card, field(card), 'Milk');
    await key(card, field(card), 'Enter');
    expect(body.scrollTop).toBe(40);
  });

  it('keeps a whole add row whole as what it sends lands above it, scrolling once for the line', async () => {
    const at = home();
    const card = await onList(CHORES, at, { card_height: '600px' });
    await open(card);
    const body = $(card, '.todo-pane-body')!;
    const row = $(card, '.todo-add-row')!;
    const lines = () => $$(card, '.todo-pane-body .todo-row').length;
    const before = lines();
    // As laid out: each line more above the row takes it 40 px down, and the pane's scroll up. The
    // field stays in the pane after the send; the row's buttons under it go 40 px past.
    const top = () => 400 + (lines() - before) * 40 - body.scrollTop;
    vi.spyOn(body, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 300, 500));
    vi.spyOn(row, 'getBoundingClientRect').mockImplementation(
      () => new DOMRect(0, top(), 300, 100),
    );
    vi.spyOn(field(card), 'getBoundingClientRect').mockImplementation(
      () => new DOMRect(0, top(), 300, 40),
    );
    body.scrollTop = 0;
    await type(card, field(card), 'Bins in');
    await key(card, field(card), 'Enter');
    expect(body.scrollTop).toBe(40);
    // Home Assistant's own lists show the item before they answer: it takes its copy's place then,
    // so the one line never stands there twice.
    at.fake.push(CHORES, [
      pushed('w1', 'Water the plants'),
      pushed('d1', 'Dust the shelves'),
      pushed('b1', 'Bins in'),
    ]);
    await settle([card]);
    expect(order(card, `list:${CHORES}`)).toEqual([
      'Water the plants',
      'Dust the shelves',
      'Bins in',
      'ADD',
    ]);
    expect(body.scrollTop).toBe(40);
    at.fake.calls[0].resolve();
    await settle([card]);
    expect(lines()).toBe(before + 1);
    expect(body.scrollTop).toBe(40);
  });

  /** The list as the fakes deliver it, then what is new on it. */
  const landing = (...items: ReturnType<typeof pushed>[]) => [
    pushed('w1', 'Water the plants'),
    pushed('d1', 'Dust the shelves'),
    ...items,
  ];
  const copies = (card: Card) => $$(card, '.todo-pending-row').map(text);

  it('keeps the copy beside a new item of another’s, and says it was not confirmed', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await key(card, field(card), 'Enter');
    at.fake.push(CHORES, landing(pushed('p1', 'Paper towels')));
    await settle([card]);
    expect(copies(card)).toEqual(['Bins in Adding…']);
    // No answer ever comes.
    await vi.advanceTimersByTimeAsync(15_000);
    await settle([card]);
    expect(copies(card)).toEqual(['Bins in Not confirmed yet']);
    at.fake.push(CHORES, landing(pushed('p1', 'Paper towels'), pushed('b1', 'Bins in')));
    await settle([card]);
    expect(copies(card)).toEqual([]);
  });

  it('keeps the copy beside a new item of its title that is not its own', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await key(card, field(card), 'Enter');
    at.fake.push(CHORES, landing(pushed('b1', 'Bins in', { due: '2026-11-21' })));
    await settle([card]);
    expect(copies(card)).toEqual(['Bins in Adding…']);
    at.fake.push(CHORES, landing(pushed('b1', 'Bins in', { status: 'completed' })));
    await settle([card]);
    expect(copies(card)).toEqual(['Bins in Adding…']);
    at.fake.calls[0].resolve();
    await settle([card]);
    expect(copies(card)).toEqual([]);
  });

  it('gives each of two sends of one title its own item, whichever lands first', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    for (const [day, words] of [
      ['Tomorrow', 'Blue bag'],
      ['Today', 'Red bag'],
    ]) {
      await type(card, field(card), 'Bins in');
      await type(card, notes(card)!, words);
      await choose(card, 'date', day);
      await key(card, field(card), 'Enter');
    }
    const today = pushed('t1', 'Bins in', { due: '2026-11-20', description: 'Red bag' });
    const tomorrow = pushed('m1', 'Bins in', { due: '2026-11-21', description: 'Blue bag' });
    at.fake.push(CHORES, landing(today));
    await settle([card]);
    expect(copies(card)).toEqual(['Bins in Tomorrow · Adding…']);
    // Today's item moved to another day before the answer is not today's any more.
    at.fake.push(
      CHORES,
      landing(pushed('t1', 'Bins in', { due: '2026-11-22', description: 'Red bag' })),
    );
    await settle([card]);
    expect(copies(card)).toEqual(['Bins in Tomorrow · Adding…', 'Bins in Today · Adding…']);
    at.fake.push(CHORES, landing(today));
    await settle([card]);
    // Its own answer ends today's, and tomorrow's waits on for its item.
    at.fake.calls[1].resolve();
    await settle([card]);
    expect(copies(card)).toEqual(['Bins in Tomorrow · Adding…']);
    at.fake.push(CHORES, landing(today, tomorrow));
    await settle([card]);
    expect(copies(card)).toEqual([]);
  });

  it('looks at the item as it stands on each draw, and as the wait ends', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await key(card, field(card), 'Enter');
    // Its item, which the list changes before it answers: what is drawn is no longer the to-do.
    at.fake.push(CHORES, landing(pushed('b1', 'Bins in')));
    await settle([card]);
    expect(copies(card)).toEqual([]);
    at.fake.push(CHORES, landing(pushed('b1', 'Paper towels')));
    await settle([card]);
    expect(copies(card)).toEqual(['Bins in Adding…']);
    // Put right, it is again.
    at.fake.push(CHORES, landing(pushed('b1', 'Bins in')));
    await settle([card]);
    expect(copies(card)).toEqual([]);
    at.fake.push(CHORES, landing(pushed('b1', 'Paper towels')));
    await settle([card]);
    await vi.advanceTimersByTimeAsync(15_000);
    await settle([card]);
    expect(copies(card)).toEqual(['Bins in Not confirmed yet']);
  });

  it('ends quietly where its own item stands as the wait ends', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await key(card, field(card), 'Enter');
    at.fake.push(CHORES, landing(pushed('b1', 'Bins in')));
    await settle([card]);
    await vi.advanceTimersByTimeAsync(15_000);
    await settle([card]);
    expect(copies(card)).toEqual([]);
    at.fake.push(CHORES, landing(pushed('b1', 'Bins in for good')));
    await settle([card]);
    expect(copies(card)).toEqual([]);
  });

  it('draws a card’s copy away as another card’s refused add gives it the item', async () => {
    const at = home();
    const cards = [await onList(CHORES, at), await onList(CHORES, at)];
    for (const card of cards) {
      await open(card);
      await type(card, field(card), 'Bins in');
      await key(card, field(card), 'Enter');
    }
    at.fake.push(CHORES, landing(pushed('b1', 'Bins in')));
    await settle(cards);
    expect(cards.map(copies)).toEqual([[], ['Bins in Adding…']]);
    at.fake.calls[0].reject({ code: 'invalid', message: 'Locked' });
    await settle(cards);
    expect(cards.map(copies)).toEqual([['Bins in Not saved: Locked'], []]);
  });

  it('keeps the copy on All until the answer, where the tile does not draw its item', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    const full = Array.from({ length: 23 }, (_, i) => pushed(`o${i}`, `Task ${i}`));
    at.fake.push(CHORES, full);
    $(card, '.todo-tile[data-at="all"]')!.click();
    await settle([card]);
    const tile = $(card, `.todo-board-card[data-group="board:${CHORES}"]`)!;
    const title = tile.querySelector<HTMLTextAreaElement>('.todo-add-field')!;
    title.focus();
    title.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    await settle([card]);
    await type(card, title, 'Bins in');
    await key(card, title, 'Enter');
    at.fake.push(CHORES, [...full, pushed('b1', 'Bins in')]);
    await settle([card]);
    expect(tile.querySelectorAll('.todo-row[data-key]').length).toBeLessThan(23);
    expect(copies(card)).toEqual(['Bins in Adding…']);
    at.fake.calls[0].resolve();
    await settle([card]);
    expect(copies(card)).toEqual([]);
  });

  it('draws the copy again, refused, where the item that took its place was another’s', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    await open(card);
    await type(card, field(card), 'Bins in');
    await key(card, field(card), 'Enter');
    at.fake.push(CHORES, [
      pushed('w1', 'Water the plants'),
      pushed('d1', 'Dust the shelves'),
      pushed('b1', 'Bins in'),
    ]);
    await settle([card]);
    expect($(card, '.todo-pending-row')).toBeNull();
    at.fake.calls[0].reject({ code: 'home_assistant_error', message: 'The list is full' });
    await settle([card]);
    expect(text($(card, '.todo-pending-row.todo-failed .todo-title'))).toBe('Bins in');
    expect(text($(card, '.todo-pending-row.todo-failed'))).toContain('The list is full');
  });

  it.each([
    ['to add', '.todo-add-row', '.todo-add-field'],
    ['to edit', '.todo-edit-row', '[data-key] .todo-body'],
  ])(
    'scrolls a row opened %s clear of the fade, once no press is on it',
    async (_, row, target) => {
      const card = await onList(CHORES, home(), { card_height: '600px' });
      const body = $(card, '.todo-pane-body')!;
      for (const [name, value] of Object.entries({
        clientHeight: 500,
        scrollHeight: 900,
        offsetHeight: 500,
      })) {
        Object.defineProperty(body, name, { value, configurable: true });
      }
      // The row opened stands 20px over the pane's foot: 16px of it in the 36 kept clear there.
      const rect = Element.prototype.getBoundingClientRect;
      const boxes = vi
        .spyOn(Element.prototype, 'getBoundingClientRect')
        .mockImplementation(function (this: Element) {
          if (this === body) return new DOMRect(0, 0, 300, 500);
          return this.matches(`${row}.open`) ? new DOMRect(0, 380, 300, 100) : rect.call(this);
        });
      // The pane's fade and a ring's room, which happy-dom keeps as the shorthand alone.
      const style = window.getComputedStyle.bind(window);
      const styles = vi
        .spyOn(window, 'getComputedStyle')
        .mockImplementation((element, pseudo) =>
          element === body
            ? ({ scrollPaddingTop: '0px', scrollPaddingBottom: '36px' } as CSSStyleDeclaration)
            : style(element, pseudo),
        );
      // Its glide ends at once, which happy-dom's never do.
      const glides = vi
        .spyOn(Element.prototype, 'animate')
        .mockImplementation(
          () => ({ finished: Promise.resolve(), cancel: () => undefined }) as unknown as Animation,
        );
      onTestFinished(() => {
        glides.mockRestore();
        boxes.mockRestore();
        styles.mockRestore();
      });
      const scrollBy = vi.fn();
      body.scrollBy = scrollBy as typeof body.scrollBy;

      const press = { bubbles: true, composed: true, pointerId: 7 };
      $(card, target)!.dispatchEvent(new PointerEvent('pointerdown', press));
      if (row === '.todo-add-row') {
        await open(card);
        expect($(card, `${row}.open`)).not.toBeNull();
        expect(scrollBy).not.toHaveBeenCalled();
      }
      $(card, target)!.dispatchEvent(new MouseEvent('click', { ...press, detail: 1 }));
      await vi.advanceTimersByTimeAsync(400);
      await settle([card]);
      expect($(card, `${row}.open`)).not.toBeNull();
      expect(scrollBy.mock.calls.map(([to]) => to.top)).toEqual([16]);
    },
  );

  it('keeps a typed field in view as a copy above it lands and goes, near the pane’s top', async () => {
    const at = home();
    const card = await onList(CHORES, at, { card_height: '600px' });
    await open(card);
    const body = $(card, '.todo-pane-body')!;
    const row = $(card, '.todo-add-row')!;
    const sent = () => !!row.previousElementSibling?.querySelector('.todo-pending-row');
    vi.spyOn(body, 'getBoundingClientRect').mockReturnValue({ top: 0, bottom: 500 } as DOMRect);
    // Near the pane's top while its copy stands above it; 44 px higher, past the top, once it goes.
    vi.spyOn(field(card), 'getBoundingClientRect').mockImplementation(
      () => (sent() ? { top: 10, bottom: 50 } : { top: -34, bottom: 6 }) as DOMRect,
    );
    await type(card, field(card), 'Bins in');
    await key(card, field(card), 'Enter');
    expect(sent()).toBe(true);
    body.scrollTop = 100;
    at.fake.calls[0].resolve();
    at.fake.push(CHORES, [
      pushed('w1', 'Water the plants'),
      pushed('d1', 'Dust the shelves'),
      pushed('b1', 'Bins in'),
    ]);
    await settle([card]);
    expect(sent()).toBe(false);
    expect(body.scrollTop).toBe(66);
  });

  it('keeps its row, and focus in it, when a list’s first to-do arrives', async () => {
    const at = home();
    const card = await onList(SHOPPING, at);
    at.fake.push(SHOPPING, []);
    await settle([card]);
    expect(order(card, `list:${SHOPPING}`)).toEqual(['ADD']);
    expect(text($(card, '.todo-empty'))).toBe('All done');
    await open(card);
    const row = $(card, '.todo-add-row');
    at.fake.push(SHOPPING, [pushed('m1', 'Milk')]);
    await settle([card]);
    expect(order(card, `list:${SHOPPING}`)).toEqual(['Milk', 'ADD']);
    expect($(card, '.todo-add-row')).toBe(row);
    expect(card.shadowRoot!.activeElement).toBe(field(card));
  });

  it('stays above "+N more" on a list’s page and in a Today section that pages', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    at.fake.push(CHORES, many(32, '2026-11-20'));
    await settle([card]);
    expect(order(card, `list:${CHORES}`).slice(-3)).toEqual(['Task 29', 'ADD', 'MORE']);
    $(card, '.todo-tile[data-at="today"]')!.click();
    await settle([card]);
    expect(order(card, 'today:anyTime').slice(-3)).toEqual(['Task 29', 'ADD', 'MORE']);
  });

  it('ends each of All’s tiles above its "+N more", where the header draws no +', async () => {
    const at = home();
    const card = await onList(CHORES, at);
    at.fake.push(CHORES, many(8));
    await settle([card]);
    $(card, '.todo-tile[data-at="all"]')!.click();
    await settle([card]);
    const tile = $(card, `.todo-board-card[data-group="board:${CHORES}"]`)!;
    expect(order(card, `board:${CHORES}`)).toEqual([
      'Task 00',
      'Task 01',
      'Task 02',
      'Task 03',
      'Task 04',
      'ADD',
    ]);
    // The tile's "+N more" follows its rows' group, the add row last in it.
    expect(tile.querySelector('.todo-rows + .todo-more')).not.toBeNull();
    expect(tile.querySelector('.todo-add-to')).toBeNull();
    // A tile's draft is its own: the list's page keeps another.
    expect(tile.querySelector('.todo-add-row')!.getAttribute('data-row')).toBe(`board:${CHORES}`);
  });
});
