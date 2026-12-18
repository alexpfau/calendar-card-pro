/**
 * The inline editor's pills (backlog item 847): editing a to-do in place and adding one both offer
 * Priority and Assigned to after the date and time, in the details' order, each its icon alone
 * until something is picked and its value once it is; the row keeps the to-do's faces at its end,
 * as a closed row draws them; picks go in the notes line, only the parts that changed, and travel
 * with the (i) into the details; and the pills sit on one line that scrolls sideways, fading on
 * the side that has more. Only Home Assistant is a fake.
 */

import { css } from 'lit';
import { describe, expect, it, vi } from 'vitest';

import { choiceAt } from './helpers/choice';
import { pushed } from './helpers/todo-fakes';
import {
  $,
  CHORES,
  CHORE_ITEMS,
  type Card,
  ERRANDS,
  LIST_CARD,
  SHOPPING,
  home,
  key,
  mount,
  text,
  useMoveCard,
} from './helpers/todo-move-card';
import { settle } from './helpers/zero-impact';
import { markFades } from '../src/todos/add-row';
import { todoStyles } from '../src/todos/styles';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

useMoveCard();

const BEN_PICTURE = '/api/image/serve/ben/512x512';

/** Anna, Ben with a picture, Maya, and Household, whose lists Chores and Shopping are. */
const PROFILES = {
  config_version: 7,
  entities: undefined,
  todo_lists: undefined,
  todos: { sidebar_min_rows: 2, priority: true },
  profiles: [
    { id: 'anna', name: 'Anna', calendars: ['calendar.anna'] },
    { id: 'ben', name: 'Ben', person: 'person.ben', todo_lists: [ERRANDS] },
    { id: 'maya', name: 'Maya' },
    { id: 'household', name: 'Household', todo_lists: [CHORES, SHOPPING] },
  ],
};

const BATTERIES = pushed('y1', 'Buy batteries', {
  description: 'Double A\nCCP-META/1: assignee=person.ben,zoe; priority=high',
});
const CAT = pushed('f1', 'Feed the cat', { due: '2026-11-20' });

type Opened = { at: ReturnType<typeof home>; card: Card; dialogs: Array<Record<string, unknown>> };

/** A card on Chores' page in the To-dos view. */
async function onChores(config: Record<string, unknown> = PROFILES): Promise<Opened> {
  const at = home();
  (at.hass.states as Record<string, unknown>)['person.ben'] = {
    entity_id: 'person.ben',
    state: 'home',
    attributes: { friendly_name: 'Ben', entity_picture: BEN_PICTURE },
  };
  const card = await mount({ ...LIST_CARD, ...config }, at, [BATTERIES, CAT, ...CHORE_ITEMS]);
  const dialogs: Array<Record<string, unknown>> = [];
  card.addEventListener('show-dialog', (ev) =>
    dialogs.push((ev as CustomEvent<Record<string, unknown>>).detail),
  );
  $(card, '[data-view="todos"]')!.click();
  await settle([card]);
  $(card, `.todo-rail [data-at="list:${CHORES}"]`)!.click();
  await settle([card]);
  return { at, card, dialogs };
}

/** Opens a to-do's row for editing, as a press on its title does. */
async function edit(card: Card, uid: string): Promise<HTMLElement> {
  const title = $(card, `[data-key="${CSS.escape(key(CHORES, uid))}"] .todo-title`)!;
  title.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
  await settle([card]);
  return $(card, '.todo-edit-row')!;
}

/** Which a pill is: the menu of the row's own it opens, else Priority or Assigned to. */
const kindOf = (pill: HTMLElement) =>
  pill.dataset.picker ??
  (pill.classList.contains('todo-picker-priority') ? 'priority' : 'assignees');

/** The pills in order: which each is, and its words or, alone, its name. */
const pills = (row: Element) =>
  [...row.querySelectorAll<HTMLElement>('.todo-add-pickers > .todo-picker')].map((pill) => [
    kindOf(pill),
    pill.classList.contains('todo-picker-bare')
      ? `(${pill.getAttribute('aria-label')})`
      : text(pill.querySelector('.todo-picker-words')),
  ]);

/** A Priority or Assigned to pill, the card's dropdown (`kit.menu.choice`). */
const pickPill = (row: Element, which: string) => choiceAt(row, `.todo-picker-${which}`)!;

/**
 * Picks an option of a Priority or Assigned to pill's menu, by its words, as a press does, then
 * closes Assigned to's, which stays open for more (backlog item 849), with Escape.
 */
async function choose(card: Card, row: Element, which: string, words: string) {
  pickPill(row, which).trigger.click();
  await settle([card]);
  const choice = pickPill(row, which);
  expect(choice.menu.open, which).toBe(true);
  const option = choice.options.find((each) => each.dataset.label === words);
  expect(option, words).toBeDefined();
  option!.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail: 1 }));
  await settle([card]);
  const after = pickPill(row, which);
  if (after.menu.open) {
    after.menu.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );
    await settle([card]);
  }
}

/** A menu's options' words, in order. */
const menuWords = (row: Element, which: string) => pickPill(row, which).labels;

const writes = (at: Opened['at'], service: string) =>
  at.fake.calls
    .filter((call) => call.message.service === service)
    .map((call) => call.message.service_data);

describe('a to-do edited in place', () => {
  it('shows its priority and assignee as values, in the details’ order, its face before the (i)', async () => {
    const { card } = await onChores();
    const row = await edit(card, 'y1');
    // An undated to-do: Add Date keeps its words, and no time pill shows until a date is set.
    expect(pills(row)).toEqual([
      ['date', 'Add Date'],
      ['priority', 'High'],
      ['assignees', 'Ben'],
    ]);
    // The level's own marks stand in for the icon, as the row draws them before its title.
    const priority = pickPill(row, 'priority').trigger;
    expect(text(priority.querySelector('.todo-priority'))).toBe('!!!');
    expect(priority.querySelector('svg.todo-icon')).toBeNull();
    const assigned = pickPill(row, 'assignees').trigger;
    expect(assigned.getAttribute('aria-label')).toBe('Assigned to, Ben');
    expect(assigned.querySelector('.todo-face img')?.getAttribute('src')).toBe(BEN_PICTURE);
    expect(assigned.querySelector('svg.todo-icon')).toBeNull();
    // The face the closed row drew at its end, kept in its place before the (i).
    const faces = row.querySelector('.todo-faces-hold')!;
    expect(faces.nextElementSibling?.classList.contains('todo-add-info')).toBe(true);
    expect(faces.querySelector('img')?.getAttribute('src')).toBe(BEN_PICTURE);
    // A someone the card does not know is never shown, here or in the menu.
    expect(menuWords(row, 'assignees')).toEqual(['None', 'Anna', 'Ben', 'Maya', 'Household']);
    expect(menuWords(row, 'priority')).toEqual(['None', 'Low', 'Medium', 'High']);
    // A profile's name reads in its own direction in a right-to-left menu.
    expect(
      pickPill(row, 'assignees').options.map((each) =>
        each.querySelector('.choice-word')?.getAttribute('dir'),
      ),
    ).toEqual(['auto', 'auto', 'auto', 'auto', 'auto']);
    // Ben is held, and the line parts None from the profiles.
    expect(pickPill(row, 'assignees').value).toBe('ben');
    expect(pickPill(row, 'priority').value).toBe('3');
  });

  it('draws a pill with nothing picked as its icon alone, Add Time only once dated', async () => {
    const { card } = await onChores();
    let row = await edit(card, 'd1');
    expect(pills(row)).toEqual([
      ['date', 'Add Date'],
      ['priority', '(Priority, None)'],
      ['assignees', '(Assigned to, None)'],
    ]);
    for (const which of ['priority', 'assignees']) {
      const pill = pickPill(row, which).trigger;
      expect(pill.querySelector('.todo-picker-words'), which).toBeNull();
      expect(pill.querySelector('svg.todo-icon'), which).not.toBeNull();
      expect(text(pill.querySelector('svg.todo-icon title')), which).toBe(
        which === 'priority' ? 'Priority' : 'Assigned to',
      );
    }
    expect(row.querySelector('.todo-faces-hold')).toBeNull();
    // Dated, its time pill shows, its icon alone.
    row = await edit(card, 'f1');
    expect(pills(row)).toEqual([
      ['date', 'Today'],
      ['time', '(Add Time)'],
      ['priority', '(Priority, None)'],
      ['assignees', '(Assigned to, None)'],
    ]);
    // Every pill is a button a key reaches; the bar itself is no tab stop.
    for (const pill of row.querySelectorAll<HTMLElement>('.todo-add-pickers > .todo-picker')) {
      expect(pill.tagName).toBe('BUTTON');
      expect(pill.getAttribute('tabindex')).toBeNull();
    }
    expect(row.querySelector('.todo-add-pickers')!.hasAttribute('tabindex')).toBe(false);
  });

  it('saves only the parts of the notes line it changed, every other one and its notes kept', async () => {
    const { at, card } = await onChores();
    let row = await edit(card, 'y1');
    await choose(card, row, 'priority', 'Low');
    expect(pills(row)[1]).toEqual(['priority', 'Low']);
    await settle([card]);
    $<HTMLTextAreaElement>(card, '.todo-edit-row .todo-add-field')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }),
    );
    await settle([card]);
    expect(writes(at, 'update_item')).toEqual([
      { item: 'y1', description: 'Double A\nCCP-META/1: assignee=person.ben,zoe; priority=low' },
    ]);
    // A pick adds someone to a to-do nobody had.
    row = await edit(card, 'd1');
    await choose(card, row, 'assignees', 'Maya');
    expect(pills(row)[2]).toEqual(['assignees', 'Maya']);
    expect(text(row.querySelector('.todo-faces-hold'))).toBe('M');
    await choose(card, row, 'priority', 'Medium');
    $<HTMLTextAreaElement>(card, '.todo-edit-row .todo-add-field')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }),
    );
    await settle([card]);
    expect(writes(at, 'update_item')[1]).toEqual({
      item: 'd1',
      description: 'CCP-META/1: assignee=maya; priority=medium',
    });
  });

  it('adds someone after whom it held, in the order picked, the tokens it does not know kept', async () => {
    const { at, card } = await onChores();
    const row = await edit(card, 'y1');
    await choose(card, row, 'assignees', 'Anna');
    await choose(card, row, 'priority', 'High');
    $<HTMLTextAreaElement>(card, '.todo-edit-row .todo-add-field')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }),
    );
    await settle([card]);
    expect(writes(at, 'update_item')).toEqual([
      { item: 'y1', description: 'Double A\nCCP-META/1: assignee=ben,anna,zoe; priority=high' },
    ]);
  });

  it('shows several as their faces, every name in its name and tooltip, and takes one off', async () => {
    const { at, card } = await onChores();
    const row = await edit(card, 'y1');
    await choose(card, row, 'assignees', 'Anna');
    let pill = pickPill(row, 'assignees').trigger;
    expect(pill.querySelector('.todo-picker-words')).toBeNull();
    expect(pill.querySelector('.todo-faces-stack')!.children).toHaveLength(2);
    expect(pill.getAttribute('aria-label')).toBe('Assigned to, Ben and Anna');
    expect(pill.getAttribute('title')).toBe('Assigned to, Ben and Anna');
    await choose(card, row, 'assignees', 'Ben');
    pill = pickPill(row, 'assignees').trigger;
    expect(pills(row)[2]).toEqual(['assignees', 'Anna']);
    expect(pill.hasAttribute('title')).toBe(false);
    $<HTMLTextAreaElement>(card, '.todo-edit-row .todo-add-field')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }),
    );
    await settle([card]);
    expect(writes(at, 'update_item')).toEqual([
      { item: 'y1', description: 'Double A\nCCP-META/1: assignee=anna,zoe; priority=high' },
    ]);
  });

  it('clears a set Priority or Assigned to with the × at its end, focus back on the pill (DESIGN A29)', async () => {
    const { at, card } = await onChores();
    const row = await edit(card, 'y1');
    const clears = () =>
      [...row.querySelectorAll<HTMLElement>('.todo-add-pickers > .todo-pill-clear')].map((each) =>
        each.getAttribute('aria-label'),
      );
    // Add Date holds nothing to clear; each set pill draws its × at its end.
    expect(clears()).toEqual(['Clear, Priority', 'Clear, Assigned to']);
    for (const which of ['priority', 'assignees']) {
      expect(pickPill(row, which).trigger.lastElementChild?.classList.contains('todo-pill-x')).toBe(
        true,
      );
    }
    const priority = pickPill(row, 'priority').trigger;
    row.querySelector<HTMLElement>('.todo-pill-clear')!.click();
    await settle([card]);
    expect(pills(row)[1]).toEqual(['priority', '(Priority, None)']);
    // The same button, so focus never leaves the row.
    expect(pickPill(row, 'priority').trigger).toBe(priority);
    expect(card.shadowRoot!.activeElement).toBe(priority);
    row.querySelector<HTMLElement>('.todo-pill-clear')!.click();
    await settle([card]);
    expect(pills(row)[2]).toEqual(['assignees', '(Assigned to, None)']);
    expect(card.shadowRoot!.activeElement).toBe(pickPill(row, 'assignees').trigger);
    expect(clears()).toEqual([]);
    $<HTMLTextAreaElement>(card, '.todo-edit-row .todo-add-field')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }),
    );
    await settle([card]);
    // As None does: the profiles it knew go, and a token it does not know stays.
    expect(writes(at, 'update_item')).toEqual([
      { item: 'y1', description: 'Double A\nCCP-META/1: assignee=zoe' },
    ]);
  });

  it('ends every set pill alike past its ×, a pill of faces padded alike at both ends (DESIGN A29)', () => {
    const sheet = todoStyles(css)
      .cssText.replace(/\/\*[\s\S]*?\*\//g, '')
      .replace(/\s+/g, ' ');
    const rule = (selector: string) =>
      sheet.match(
        new RegExp(`(?:^|\\}) ?${selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} \\{([^}]*)\\}`),
      )?.[1] ?? '';
    const px = (body: string, prop: string) => {
      const value = new RegExp(`(?:^|;) ?${prop}: ([^;]+);`).exec(body)?.[1];
      expect(value, prop).toMatch(/^\d+(\.\d+)?px$/);
      return parseFloat(value!);
    };
    // The end padding is the bar's one value, read by every pill that clears and by the ×'s
    // button alike; nothing else sets it, so no pill, an Assigned to pill of faces among them,
    // ends nearer its × than another (backlog item 869).
    const end = px(rule('.todo-add-pickers'), '--todo-pill-end');
    expect(sheet.match(/--todo-pill-end:/g)).toHaveLength(1);
    expect(rule('.todo-picker.todo-picker-clears')).toBe(
      ' padding-inline-end: var(--todo-pill-end); ',
    );
    // A pill of faces has the same padding at its end as at its start.
    expect(px(rule('.todo-picker-people'), 'padding-inline-start')).toBe(end);
    // Its faces' box holds nothing but its circles, so the gap before the × is the pill's own, as
    // after a date's words: every rule reaching an Assigned to pill or faces in a pill, pinned by
    // value.
    expect(
      sheet
        .match(
          /[^{}@]*(?:todo-picker-(?:people|faces)|todo-picker\b[^{}]*todo-face)[^{}]*\{[^}]*\}/g,
        )!
        .map((each) => each.trim()),
    ).toEqual([
      '.todo-picker-people { padding-inline-start: 4px; }',
      '.todo-picker-people .todo-picker-words { max-inline-size: 10em; overflow: hidden; text-overflow: ellipsis; }',
      '.todo-picker .todo-faces { --todo-face: 1.45em; }',
    ]);
    // The button over the × is centered on it: it comes back over the pill's end by the bar's
    // gap, the pill's border, its end padding and its own size, then gives the end back.
    const border = parseFloat(/border: (\d+)px solid/.exec(rule('.todo-picker'))![1]);
    const x = rule('.todo-picker > .todo-pill-x');
    const clear = rule('.todo-pill-clear');
    expect(clear).toContain(
      'margin-inline: calc(-1 * (var(--todo-pills-gap) + 1px + var(--todo-pill-end) + 20px)) calc(1px + var(--todo-pill-end));',
    );
    const size = px(clear, 'inline-size');
    expect(size).toBe(20);
    expect(border + end + size / 2).toBe(
      border + end + px(x, 'margin-inline') + px(x, 'inline-size') / 2,
    );
  });

  it('keeps a token that arrived meanwhile when a refused pick is sent again', async () => {
    const { at, card } = await onChores();
    let row = await edit(card, 'y1');
    await choose(card, row, 'assignees', 'Anna');
    // Another device adds someone this card does not know before the row is left.
    const moved = pushed('y1', 'Buy batteries', {
      description: 'Double A\nCCP-META/1: assignee=person.ben,zoe,kai; priority=high',
    });
    at.fake.push(CHORES, [moved, CAT, ...CHORE_ITEMS]);
    await settle([card]);
    $<HTMLTextAreaElement>(card, '.todo-edit-row .todo-add-field')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }),
    );
    await settle([card]);
    // Refused, as the people it changes moved; pressed again, it opens on the pick.
    expect(writes(at, 'update_item')).toEqual([]);
    expect(
      text($(card, `[data-key="${CSS.escape(key(CHORES, 'y1'))}"] .todo-line-status`)),
    ).toMatch(/^Not saved/);
    row = await edit(card, 'y1');
    expect(pickPill(row, 'assignees').trigger.getAttribute('aria-label')).toBe(
      'Assigned to, Ben and Anna',
    );
    $<HTMLTextAreaElement>(card, '.todo-edit-row .todo-add-field')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }),
    );
    await settle([card]);
    expect(writes(at, 'update_item')).toEqual([
      { item: 'y1', description: 'Double A\nCCP-META/1: assignee=ben,anna,zoe,kai; priority=high' },
    ]);
  });

  it('draws whom it sent at the closed row’s end while the write is out', async () => {
    const { card } = await onChores();
    const row = await edit(card, 'd1');
    await choose(card, row, 'assignees', 'Maya');
    $<HTMLTextAreaElement>(card, '.todo-edit-row .todo-add-field')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }),
    );
    await settle([card]);
    expect(text($(card, `[data-key="${CSS.escape(key(CHORES, 'd1'))}"] .todo-faces-end`))).toBe(
      'M',
    );
  });

  it('hands a pick to the details through its (i), unsaved', async () => {
    const { at, card, dialogs } = await onChores();
    const row = await edit(card, 'd1');
    await choose(card, row, 'assignees', 'Maya');
    await choose(card, row, 'priority', 'Low');
    row.querySelector<HTMLElement>('.todo-add-info')!.click();
    await settle([card]);
    expect(writes(at, 'update_item')).toEqual([]);
    const element = document.createElement(
      dialogs[dialogs.length - 1].dialogTag as string,
    ) as Card & {
      showDialog(params: unknown): void;
    };
    element.hass = at.hass;
    element.showDialog(dialogs[dialogs.length - 1].dialogParams);
    document.body.appendChild(element);
    await settle([element, card]);
    const value = (which: string) =>
      text(element.shadowRoot!.querySelector(`.todo-pick[data-pick="${which}"] .field-value`));
    expect(value('assignees')).toContain('Maya');
    expect(value('priority')).toContain('Low');
  });

  it('has the details’ Save stop where the people it picked changed elsewhere meanwhile', async () => {
    const { at, card, dialogs } = await onChores();
    const row = await edit(card, 'd1');
    await choose(card, row, 'assignees', 'Maya');
    row.querySelector<HTMLElement>('.todo-add-info')!.click();
    await settle([card]);
    const element = document.createElement(
      dialogs[dialogs.length - 1].dialogTag as string,
    ) as Card & { showDialog(params: unknown): void };
    element.hass = at.hass;
    element.showDialog(dialogs[dialogs.length - 1].dialogParams);
    document.body.appendChild(element);
    await settle([element, card]);
    // Another device gives it to Anna while the details are open.
    const taken = pushed('d1', 'Dust the shelves', { description: 'CCP-META/1: assignee=anna' });
    at.fake.push(CHORES, [
      BATTERIES,
      CAT,
      ...CHORE_ITEMS.map((item) => (item.uid === 'd1' ? taken : item)),
    ]);
    await settle([element, card]);
    const save = [...element.shadowRoot!.querySelectorAll<HTMLButtonElement>('button')].find(
      (each) => text(each) === 'Save',
    );
    save!.click();
    await settle([element, card]);
    expect(writes(at, 'update_item')).toEqual([]);
  });
});

describe('a to-do added inline', () => {
  /** Chores' add row, open. */
  async function addRow(card: Card) {
    const field = $<HTMLTextAreaElement>(
      card,
      `.todo-add-row[data-list="${CHORES}"] .todo-add-field`,
    )!;
    field.focus();
    field.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    await settle([card]);
    return { field, row: () => $(card, `.todo-add-row[data-list="${CHORES}"]`)! };
  }

  it('offers the same pills, keeps a pick as a draft, and adds it in the notes line', async () => {
    const { at, card } = await onChores();
    const { field, row } = await addRow(card);
    expect(pills(row())).toEqual([
      ['date', 'Add Date'],
      ['priority', '(Priority, None)'],
      ['assignees', '(Assigned to, None)'],
    ]);
    await choose(card, row(), 'priority', 'High');
    await choose(card, row(), 'assignees', 'Ben');
    expect(pills(row())).toEqual([
      ['date', 'Add Date'],
      ['priority', 'High'],
      ['assignees', 'Ben'],
    ]);
    // A pick alone is a draft, which keeps the row open with its face.
    expect(row().classList.contains('open')).toBe(true);
    expect(row().querySelector('.todo-faces-hold img')?.getAttribute('src')).toBe(BEN_PICTURE);
    field.value = 'Buy stamps';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    field.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }),
    );
    await settle([card]);
    expect(writes(at, 'add_item')).toEqual([
      { item: 'Buy stamps', description: 'CCP-META/1: assignee=ben; priority=high' },
    ]);
    // Emptied for the next, its pills with nothing picked again.
    expect(pills(row()).slice(1)).toEqual([
      ['priority', '(Priority, None)'],
      ['assignees', '(Assigned to, None)'],
    ]);
  });

  it('hands a pick to the add form through its (i)', async () => {
    const { at, card, dialogs } = await onChores();
    const { field, row } = await addRow(card);
    field.value = 'Buy stamps';
    field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    await choose(card, row(), 'assignees', 'Anna');
    await choose(card, row(), 'priority', 'Medium');
    row().querySelector<HTMLElement>('.todo-add-info')!.click();
    await settle([card]);
    const element = document.createElement(
      dialogs[dialogs.length - 1].dialogTag as string,
    ) as Card & {
      showDialog(params: unknown): void;
    };
    element.hass = at.hass;
    element.showDialog(dialogs[dialogs.length - 1].dialogParams);
    document.body.appendChild(element);
    await settle([element, card]);
    const value = (which: string) =>
      text(element.shadowRoot!.querySelector(`.todo-pick[data-pick="${which}"] .field-value`));
    expect(value('assignees')).toContain('Anna');
    expect(value('priority')).toContain('Medium');
  });

  it('offers neither on a list that keeps no notes, nor Priority where the card turns it off', async () => {
    let { card } = await onChores();
    $(card, `.todo-rail [data-at="list:${SHOPPING}"]`)!.click();
    await settle([card]);
    const shopping = $<HTMLTextAreaElement>(
      card,
      `.todo-add-row[data-list="${SHOPPING}"] .todo-add-field`,
    )!;
    shopping.focus();
    shopping.dispatchEvent(new FocusEvent('focusin', { bubbles: true, composed: true }));
    await settle([card]);
    expect($(card, `.todo-add-row[data-list="${SHOPPING}"] .todo-picker`)).toBeNull();
    document.body.replaceChildren();
    ({ card } = await onChores({ ...PROFILES, todos: { sidebar_min_rows: 2, priority: false } }));
    const row = await edit(card, 'd1');
    expect(pills(row).map(([which]) => which)).toEqual(['date', 'assignees']);
  });
});

describe('the pill bar', () => {
  /** A bar of a given room, scrolled so far, read one way or the other. */
  function bar(width: number, content: number, scrolled: number, direction = 'ltr') {
    const element = document.createElement('div');
    element.style.direction = direction;
    document.body.appendChild(element);
    Object.defineProperty(element, 'clientWidth', { value: width });
    Object.defineProperty(element, 'scrollWidth', { value: content });
    element.scrollLeft = scrolled;
    Object.defineProperty(element, 'scrollLeft', { value: scrolled });
    markFades(element);
    return element.dataset.fade;
  }

  it('fades the side that has more, whichever way it reads, and neither where all fit', () => {
    expect(bar(300, 300, 0)).toBeUndefined();
    expect(bar(300, 500, 0)).toBe('right');
    expect(bar(300, 500, 100)).toBe('both');
    expect(bar(300, 500, 200)).toBe('left');
    // Right to left, the start is the right, and browsers count the scroll from zero down.
    expect(bar(300, 500, 0, 'rtl')).toBe('left');
    expect(bar(300, 500, -100, 'rtl')).toBe('both');
    expect(bar(300, 500, -200, 'rtl')).toBe('right');
  });

  it('never wraps its pills, scrolls sideways with no scrollbar, and fades by a mask', () => {
    const sheet = todoStyles(css).cssText.replace(/\s+/g, ' ');
    const rule = sheet.match(/\.todo-add-pickers \{[^}]*\}/)![0];
    for (const decl of [
      'flex-wrap: nowrap;',
      'overflow-x: auto;',
      'overflow-y: hidden;',
      'scrollbar-width: none;',
      'scroll-padding-inline: 28px;',
    ]) {
      expect(rule).toContain(decl);
    }
    expect(sheet).toContain(
      ".todo-add-pickers[data-fade='right'] { -webkit-mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent); mask-image: linear-gradient(to right, #000 calc(100% - 28px), transparent); }",
    );
    expect(sheet).toContain(".todo-add-pickers[data-fade='left'] {");
    expect(sheet).toContain(".todo-add-pickers[data-fade='both'] {");
  });

  it('sets its pills in the notes’ size, with smaller icons, and no caret', () => {
    const sheet = todoStyles(css).cssText.replace(/\s+/g, ' ');
    const size = (selector: string) =>
      sheet.match(new RegExp(`${selector} \\{[^}]*?font-size: ([^;]+);`))?.[1];
    expect(size('\\.todo-picker')).toBe(size('\\.todo-add-notes'));
    expect(size('\\.todo-picker')).toBe('var(--calendar-card-font-size-time, 0.9em)');
    expect(sheet).toContain(
      '.todo-picker .todo-icon { flex: none; inline-size: 1.2em; block-size: 1.2em;',
    );
    expect(sheet).not.toContain('todo-caret');
  });
});
