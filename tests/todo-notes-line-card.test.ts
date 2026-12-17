/**
 * The notes line on a real card (backlog item 817): a card that reads it never shows it as notes,
 * in a row, in the edit row or in a to-do's details, and keeps it on every edit and move made
 * there; a card with both switches off shows it as the notes it is. Only Home Assistant is a fake.
 */

import { describe, expect, it, vi } from 'vitest';

import { pushed } from './helpers/todo-fakes';
import {
  $,
  ANNA,
  CHORES,
  CHORE_ITEMS,
  type Card,
  DUST,
  ERRANDS,
  LIST_CARD,
  adds,
  details,
  home,
  key,
  lastPopoverParams,
  mount,
  text,
  useMoveCard,
} from './helpers/todo-move-card';
import { settle } from './helpers/zero-impact';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

useMoveCard();

const LINE = 'CCP-META/1: assignee=person.ben; priority=high';
const PLUMBER = pushed('p1', 'Call the plumber', { description: `Kitchen sink\n${LINE}` });
const ITEMS = [...CHORE_ITEMS, PLUMBER];
const READS = { todos: { sidebar_min_rows: 2, priority: true } };

/** The `update_item` calls sent, their service data. */
const updates = (at: ReturnType<typeof home>) =>
  at.fake.calls
    .filter((call) => call.message.service === 'update_item')
    .map((call) => call.message.service_data);

/** A card on Chores' page in the To-dos view, with the configuration given over the list card's. */
async function onChores(config: Record<string, unknown> = {}) {
  const at = home();
  const card = await mount({ ...LIST_CARD, ...config }, at, ITEMS);
  $(card, '[data-view="todos"]')!.click();
  await settle([card]);
  $(card, `.todo-rail [data-at="list:${CHORES}"]`)!.click();
  await settle([card]);
  return { at, card };
}

const plumber = (card: Card) => $(card, `[data-key="${CSS.escape(key(CHORES, 'p1'))}"]`)!;

/** Opens the plumber's row for editing, as a finger does. */
async function editPlumber(card: Card) {
  plumber(card)
    .querySelector('.todo-title')!
    .dispatchEvent(
      new PointerEvent('click', { bubbles: true, composed: true, cancelable: true, detail: 1 }),
    );
  await settle([card]);
}

/** Types into the edit row's field, then saves on Ctrl+Return. */
async function typeAndSave(card: Card, selector: string, value: string) {
  const box = $<HTMLTextAreaElement>(card, `.todo-edit-row ${selector}`)!;
  box.value = value;
  box.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  await settle([card]);
  box.dispatchEvent(
    new KeyboardEvent('keydown', {
      key: 'Enter',
      ctrlKey: true,
      bubbles: true,
      composed: true,
      cancelable: true,
    }),
  );
  await settle([card]);
}

describe('a card with both switches off', () => {
  // Every profile takes assignments, so a card of several lists has assigning on unless it says
  // otherwise (backlog item 821).
  const OFF = { todos: { sidebar_min_rows: 2, assignees: false, priority: false } };

  it('still hides the line, and keeps it when its notes are edited', async () => {
    const { at, card } = await onChores(OFF);
    expect(text(plumber(card).querySelector('.todo-notes'))).toBe('Kitchen sink');
    expect(card.shadowRoot!.innerHTML).not.toContain('CCP-META');
    await editPlumber(card);
    expect($<HTMLTextAreaElement>(card, '.todo-edit-row .todo-add-notes')!.value).toBe(
      'Kitchen sink',
    );
    await typeAndSave(card, '.todo-add-notes', 'Bathroom');
    expect(updates(at)).toEqual([{ item: 'p1', description: `Bathroom\n${LINE}` }]);
  });
});

describe('a card that reads the line', () => {
  it('draws a to-do’s notes without it, and searches none of it', async () => {
    const { card } = await onChores(READS);
    expect(text(plumber(card).querySelector('.todo-notes'))).toBe('Kitchen sink');
    expect(card.shadowRoot!.innerHTML).not.toContain('CCP-META');
  });

  it('edits the notes in place and keeps the line, and sends no notes for a new title', async () => {
    const { at, card } = await onChores(READS);
    await editPlumber(card);
    expect($<HTMLTextAreaElement>(card, '.todo-edit-row .todo-add-notes')!.value).toBe(
      'Kitchen sink',
    );
    await typeAndSave(card, '.todo-add-field', 'Call the plumber today');
    at.fake.calls[0].resolve();
    at.fake.push(CHORES, [...CHORE_ITEMS, { ...PLUMBER, summary: 'Call the plumber today' }]);
    await settle([card]);
    await editPlumber(card);
    await typeAndSave(card, '.todo-add-notes', 'Kitchen sink, and the tap');
    expect(updates(at)).toEqual([
      { item: 'p1', rename: 'Call the plumber today' },
      { item: 'p1', description: `Kitchen sink, and the tap\n${LINE}` },
    ]);
  });

  it('keeps the line when its details save new notes, and shows them without it', async () => {
    const { at, root, press, type } = await details('p1', { config: READS, chores: ITEMS });
    expect(root.querySelector<HTMLTextAreaElement>('textarea.notes')!.value).toBe('Kitchen sink');
    await type('textarea.notes', 'Bathroom');
    await press('Save');
    expect(updates(at)).toEqual([{ item: 'p1', description: `Bathroom\n${LINE}` }]);
  });

  it('stops, sending nothing, where the notes changed elsewhere after typing in them began', async () => {
    const { at, root, press, type, draw } = await details('p1', { config: READS, chores: ITEMS });
    await type('textarea.notes', 'Bathroom');
    at.fake.push(CHORES, [
      ...CHORE_ITEMS,
      { ...PLUMBER, description: `Kitchen sink and the tap\n${LINE}` },
    ]);
    await draw();
    await press('Save');
    expect(updates(at)).toEqual([]);
    expect(text(root.querySelector('[role="alert"], .error'))).toContain('Not saved');
  });

  it('stops where the notes changed elsewhere after a row’s edit of them was handed to its details', async () => {
    const { at, card } = await onChores(READS);
    await editPlumber(card);
    const box = $<HTMLTextAreaElement>(card, '.todo-edit-row .todo-add-notes')!;
    box.value = 'Bathroom';
    box.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await settle([card]);
    $(card, '.todo-edit-row .todo-add-info')!.click();
    await settle([card]);
    const element = document.createElement('calendar-card-pro-dev-event-popover') as Card & {
      showDialog(params: unknown): void;
    };
    element.hass = at.hass;
    element.showDialog(lastPopoverParams());
    document.body.appendChild(element);
    await settle([element, card]);
    const root = element.shadowRoot!;
    expect(root.querySelector<HTMLTextAreaElement>('textarea.notes')!.value).toBe('Bathroom');
    at.fake.push(CHORES, [...CHORE_ITEMS, { ...PLUMBER, description: `Kitchen and tap\n${LINE}` }]);
    await settle([element, card]);
    [...root.querySelectorAll<HTMLButtonElement>('button')]
      .find((each) => text(each) === 'Save')!
      .click();
    await settle([element, card]);
    expect(updates(at)).toEqual([]);
    expect(text(root.querySelector('[role="alert"], .error'))).toContain('Not saved');
  });

  it('moves a to-do with its line, its drafted notes included', async () => {
    const { at, pick, press, type } = await details('p1', { config: READS, chores: ITEMS });
    await type('textarea.notes', 'Bathroom');
    await pick(ERRANDS);
    await press('Save');
    expect(adds(at).map((call) => call.message.service_data)).toEqual([
      { item: 'Call the plumber', description: `Bathroom\n${LINE}` },
    ]);
  });

  it('moves a to-do with its notes as stored where none were drafted', async () => {
    const { at, pick, press } = await details('p1', { config: READS, chores: ITEMS });
    await pick(ERRANDS);
    await press('Save');
    expect(adds(at).map((call) => call.message.service_data)).toEqual([
      { item: 'Call the plumber', description: `Kitchen sink\n${LINE}` },
    ]);
  });

  it('says nothing of the priority a move to a list that keeps notes carries over', async () => {
    const { root, pick } = await details('p1', { config: READS, chores: ITEMS });
    await pick(ERRANDS);
    const said = [...root.querySelectorAll('.todo-move-line')].map(text).join(' ');
    expect(said).toContain('Moves it as a new to-do.');
    expect(said).not.toMatch(/priority|assignee/i);
  });

  it('says the line is lost on a list that keeps no notes, though no notes are drawn', async () => {
    const line = pushed('d1', DUST.summary, { description: LINE });
    const { root, pick } = await details('d1', {
      config: READS,
      chores: [...CHORE_ITEMS.filter((item) => item !== DUST), line],
    });
    expect(root.querySelector<HTMLTextAreaElement>('textarea.notes')!.value).toBe('');
    await pick('todo.shopping');
    // No notes of its own to lose, only its line: the move says what goes (DESIGN A3).
    const said = text(root.querySelector('.todo-move-line'));
    expect(said).toContain("Its assignee and priority won't carry over to Shopping.");
    expect(said).not.toContain("Shopping doesn't keep notes.");
  });
});

describe('a café card: people with no calendars, and one shared list', () => {
  const CAFE = {
    identities: [
      { id: 'maya', kind: 'person', name: 'Maya' },
      { id: 'ben', kind: 'person', name: 'Ben', person: 'person.ben' },
      { id: 'cafe', kind: 'shared', name: 'Café', color: '#8d6e63' },
    ],
    todo_lists: [
      { entity: CHORES, belongs_to: 'cafe' },
      { entity: ERRANDS, belongs_to: 'ben' },
    ],
  };
  type Hosted = Card & {
    _todoHost: {
      roster(): {
        people: ReadonlyArray<{
          token: string;
          profile: string;
          name: string;
          person?: string;
          avatar?: { shape: { kind: string; letters?: string } };
        }>;
        takesAssignees(listId: string): boolean;
        ownerOf?(listId: string): string | undefined;
      };
    };
  };

  it('hands over every profile, and assigns on every list that keeps notes', async () => {
    const { card } = await onChores(CAFE);
    const roster = (card as Hosted)._todoHost.roster();
    // Every profile, in the card's order, its id the token: Maya, whom nothing belongs to, leads;
    // the calendar Anna is a profile of its own; Café and Ben follow in their lists' places.
    expect(
      roster.people.map(({ token, profile, name, person, avatar }) => ({
        token,
        profile,
        name,
        person,
        letters: avatar?.shape.letters,
      })),
    ).toEqual([
      { token: 'maya', profile: 'maya', name: 'Maya', letters: 'M' },
      { token: 'anna', profile: 'anna', name: 'Anna', letters: 'A' },
      { token: 'cafe', profile: 'cafe', name: 'Café', letters: 'C' },
      { token: 'ben', profile: 'ben', name: 'Ben', person: 'person.ben', letters: 'B' },
    ]);
    // A list is the profile's it sits under, by its id.
    expect([roster.ownerOf?.(CHORES), roster.ownerOf?.(ERRANDS)]).toEqual(['cafe', 'ben']);
    expect([roster.takesAssignees(CHORES), roster.takesAssignees(ERRANDS)]).toEqual([true, true]);
    // The same roster while the configuration stays, so the model is not built again for it.
    expect((card as Hosted)._todoHost.roster()).toBe(roster);
  });

  it('reads the line with assigning on by itself, priority off', async () => {
    const { at, card } = await onChores(CAFE);
    expect(text(plumber(card).querySelector('.todo-notes'))).toBe('Kitchen sink');
    await editPlumber(card);
    await typeAndSave(card, '.todo-add-notes', 'Kitchen sink, and the tap');
    expect(updates(at)).toEqual([
      { item: 'p1', description: `Kitchen sink, and the tap\n${LINE}` },
    ]);
  });

  it('still hides the line where `assignees: false` turns assigning off', async () => {
    const { card } = await onChores({ ...CAFE, todos: { assignees: false } });
    expect(text(plumber(card).querySelector('.todo-notes'))).toBe('Kitchen sink');
  });

  it('hands over its one profile, and assigns on no list, on a card with one profile', async () => {
    const { card } = await onChores({
      entities: [],
      todo_lists: [],
      profiles: [{ id: 'home', calendars: [ANNA], todo_lists: [CHORES, ERRANDS] }],
    });
    const roster = (card as Hosted)._todoHost.roster();
    // Named by its first calendar, as it writes no name; nobody else to give a to-do to.
    expect(roster.people.map(({ token, name }) => [token, name])).toEqual([['home', 'Anna']]);
    expect([roster.takesAssignees(CHORES), roster.takesAssignees(ERRANDS)]).toEqual([false, false]);
  });
});
