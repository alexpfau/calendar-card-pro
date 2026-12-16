/**
 * Who a to-do is for, and its priority, on a real card (backlog item 817): faces where rows of
 * several lists meet, on a shared list's assigned rows, in a shared to-do's mark's place on a
 * calendar day, and the details' Assigned to and Priority, which save through the notes line. A
 * card with no people draws none of it. Only Home Assistant is a fake.
 */

import { describe, expect, it, vi } from 'vitest';

import { pushed } from './helpers/todo-fakes';
import {
  $,
  CHORES,
  CHORE_ITEMS,
  type Card,
  ERRANDS,
  LIST_CARD,
  details,
  home,
  key,
  mount,
  text,
  useMoveCard,
} from './helpers/todo-move-card';
import { settle } from './helpers/zero-impact';
import { limitedGate } from '../src/todos/assignees';
import { parseNotes, priorityOf } from '../src/todos/notes-line';
import { reasonText } from '../src/todos/popover';
import { TODO_STRINGS } from '../src/todos/strings';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

useMoveCard();

const ANNA_PICTURE = '/api/image/serve/anna/512x512';
const BEN_PICTURE = '/api/image/serve/ben/512x512';

/** Anna, Ben and Maya, who has no Home Assistant person; Chores is Household's, Errands Ben's. */
const PEOPLE = {
  identities: [
    { id: 'anna', kind: 'person', name: 'Anna', person: 'person.anna' },
    { id: 'ben', kind: 'person', name: 'Ben', person: 'person.ben' },
    { id: 'maya', kind: 'person', name: 'Maya' },
    { id: 'household', kind: 'shared', name: 'Household', color: '#8d6e63' },
  ],
  todo_lists: [
    { entity: CHORES, belongs_to: 'household' },
    { entity: ERRANDS, belongs_to: 'ben' },
  ],
};

const RECYCLING = pushed('r1', 'Take out recycling', {
  due: '2026-11-20',
  description: 'CCP-META/1: assignee=person.ben',
});
const BATTERIES = pushed('y1', 'Buy batteries', {
  due: '2026-11-20',
  description: 'Double A\nCCP-META/1: assignee=person.anna,person.ben,maya; priority=high',
});
const CAT = pushed('f1', 'Feed the cat', { due: '2026-11-20' });
const DRILL = pushed('e1', 'Charge the drill', {
  due: '2026-11-20',
  description: 'CCP-META/1: assignee=person.anna',
});
const CHORES_NOW = [RECYCLING, BATTERIES, CAT, ...CHORE_ITEMS];

/** Home Assistant holding Anna and Ben as people, each with a picture. */
function homeWithPeople() {
  const at = home();
  const states = at.hass.states as Record<string, unknown>;
  states['person.anna'] = {
    entity_id: 'person.anna',
    state: 'home',
    attributes: { friendly_name: 'Anna', entity_picture: ANNA_PICTURE },
  };
  states['person.ben'] = {
    entity_id: 'person.ben',
    state: 'home',
    attributes: { friendly_name: 'Ben', entity_picture: BEN_PICTURE },
  };
  return at;
}

/** A card with Chores and Errands, on a To-dos destination. */
async function onDestination(destination: string, config: Record<string, unknown> = PEOPLE) {
  const at = homeWithPeople();
  const card = await mount({ ...LIST_CARD, ...config }, at, CHORES_NOW);
  at.fake.push(ERRANDS, [DRILL]);
  await settle([card]);
  $(card, '[data-view="todos"]')!.click();
  await settle([card]);
  $(card, `.todo-rail [data-at="${destination}"]`)!.click();
  await settle([card]);
  return { at, card };
}

const row = (card: Card, listId: string, uid: string, within = '.todo-view-surface') =>
  $(card, `${within} [data-key="${CSS.escape(key(listId, uid))}"]`);

/** A row's faces, each a picture's address or an initial, in order. */
const facesOf = (element: Element | null | undefined) =>
  [...(element?.querySelectorAll('.todo-face') ?? [])].map(
    (face) => face.querySelector('img')?.getAttribute('src') ?? text(face),
  );

describe('a shared list’s page', () => {
  it('draws the people assigned at the row’s end, and none on a to-do nobody has', async () => {
    const { card } = await onDestination(`list:${CHORES}`);
    const recycling = row(card, CHORES, 'r1');
    expect(facesOf(recycling?.querySelector('.todo-faces-end'))).toEqual([BEN_PICTURE]);
    expect(recycling?.querySelector('.todo-faces')?.getAttribute('aria-hidden')).toBe('true');
    expect(recycling?.querySelector('input.todo-ring')?.getAttribute('aria-label')).toBe(
      'Take out recycling, assigned to Ben',
    );
    expect(facesOf(row(card, CHORES, 'y1'))).toEqual([ANNA_PICTURE, BEN_PICTURE, 'M']);
    expect(row(card, CHORES, 'f1')?.querySelector('.todo-faces')).toBeNull();
  });

  it('draws no priority while `todos.priority` is off, and its marks once it is on', async () => {
    const off = await onDestination(`list:${CHORES}`);
    expect(row(off.card, CHORES, 'y1')?.querySelector('.todo-priority')).toBeNull();
    document.body.replaceChildren();
    const { card } = await onDestination(`list:${CHORES}`, {
      ...PEOPLE,
      todos: { sidebar_min_rows: 2, priority: true },
    });
    const batteries = row(card, CHORES, 'y1');
    expect(text(batteries?.querySelector('.todo-title .todo-priority'))).toBe('!!!');
    expect(batteries?.querySelector('input.todo-ring')?.getAttribute('aria-label')).toBe(
      'Buy batteries, assigned to Anna, Ben, and Maya, high priority',
    );
  });
});

describe('someone the notes name whom the card does not know', () => {
  it('is drawn as “?”, named Unknown, and never fetched as an address', async () => {
    const odd = pushed('o1', 'Water the fern', {
      due: '2026-11-20',
      description: 'CCP-META/1: assignee=https://example.com/t.gif,zoe',
    });
    const at = homeWithPeople();
    const card = await mount({ ...LIST_CARD, ...PEOPLE }, at, [odd, ...CHORE_ITEMS]);
    $(card, '[data-view="todos"]')!.click();
    await settle([card]);
    $(card, `.todo-rail [data-at="list:${CHORES}"]`)!.click();
    await settle([card]);
    const fern = row(card, CHORES, 'o1');
    expect(fern?.querySelector('.todo-faces img')).toBeNull();
    expect(facesOf(fern)).toEqual(['?', '?']);
    expect(fern?.querySelector('input.todo-ring')?.getAttribute('aria-label')).toBe(
      'Water the fern, assigned to Unknown and Unknown',
    );
  });
});

describe('a person’s list', () => {
  it('draws no faces under its own header, and her face where lists meet', async () => {
    const page = await onDestination(`list:${ERRANDS}`);
    expect(row(page.card, ERRANDS, 'e1')?.querySelector('.todo-faces')).toBeNull();
    document.body.replaceChildren();
    const { card } = await onDestination('today');
    // Hers by her list, whatever an assignment made elsewhere says (model A).
    expect(facesOf(row(card, ERRANDS, 'e1'))).toEqual([BEN_PICTURE]);
    // Where faces say who, the line under the title names the list alone.
    expect(row(card, ERRANDS, 'e1')?.querySelector('.todo-meta .todo-label')).toBeNull();
    expect(facesOf(row(card, CHORES, 'r1'))).toEqual([BEN_PICTURE]);
    expect(row(card, CHORES, 'f1')?.querySelector('.todo-faces')).toBeNull();
  });
});

describe('a calendar day', () => {
  it('draws an assigned shared to-do’s first face in its mark’s place in Month, then "+N"', async () => {
    const at = homeWithPeople();
    const card = await mount({ ...LIST_CARD, ...PEOPLE }, at, CHORES_NOW);
    const line = (uid: string) =>
      $(card, `.month-line[data-key="${CSS.escape(key(CHORES, uid))}"]`);
    const lead = line('y1')?.querySelector('.month-line-label .todo-faces-month');
    expect(facesOf(lead)).toEqual([ANNA_PICTURE, '+2']);
    expect(line('y1')?.getAttribute('aria-label')).toContain(
      'Buy batteries, assigned to Anna, Ben, and Maya',
    );
    // Nobody assigned: the list's own mark, if it has one, as before.
    expect(line('f1')?.querySelector('.todo-faces')).toBeNull();
  });
});

describe('a List day', () => {
  const cell = (card: Card, uid: string) =>
    $(card, `.todo-cell[data-key="${CSS.escape(key(CHORES, uid))}"]`);

  it('puts an assigned shared to-do’s faces in its mark’s place, outlined, up to three', async () => {
    const at = homeWithPeople();
    const card = await mount({ ...LIST_CARD, ...PEOPLE, view: 'list' }, at, CHORES_NOW);
    const mark = cell(card, 'r1')?.querySelector('.todo-title > .todo-faces-mark');
    expect(facesOf(mark)).toEqual([BEN_PICTURE]);
    expect(facesOf(cell(card, 'y1')?.querySelector('.todo-faces-mark'))).toEqual([
      ANNA_PICTURE,
      BEN_PICTURE,
      'M',
    ]);
    expect(cell(card, 'f1')?.querySelector('.todo-faces')).toBeNull();
  });

  it('draws them after the title in a lane, whose header says where it lives', async () => {
    const at = homeWithPeople();
    const card = await mount(
      { ...LIST_CARD, ...PEOPLE, view: 'list', lanes: true },
      at,
      CHORES_NOW,
    );
    const title = cell(card, 'r1')?.querySelector('.todo-title');
    expect(title?.querySelector('.todo-faces-mark')).toBeNull();
    expect(facesOf(title?.querySelector('.todo-faces-after'))).toEqual([BEN_PICTURE]);
  });
});

describe('a Grid day', () => {
  it('puts the faces in the label’s place on a pill', async () => {
    const at = homeWithPeople();
    const card = await mount({ ...LIST_CARD, ...PEOPLE, view: 'grid' }, at, CHORES_NOW);
    const pill = $(card, `.todo-grid-pill[data-key="${CSS.escape(key(CHORES, 'r1'))}"]`);
    expect(facesOf(pill?.querySelector('.todo-grid-label > .todo-faces-mark'))).toEqual([
      BEN_PICTURE,
    ]);
    expect(pill?.getAttribute('aria-label')).toContain('Take out recycling, assigned to Ben');
  });
});

describe('a card without people', () => {
  it('draws no faces and no marks, however its notes read', async () => {
    const { card } = await onDestination(`list:${CHORES}`, {
      todos: { sidebar_min_rows: 2, priority: false },
    });
    expect(card.shadowRoot!.querySelector('.todo-faces')).toBeNull();
    expect(card.shadowRoot!.querySelector('.todo-priority')).toBeNull();
  });
});

describe('the details', () => {
  const config = { ...PEOPLE, todos: { sidebar_min_rows: 2, priority: true } };
  const updates = (at: ReturnType<typeof home>) =>
    at.fake.calls
      .filter((call) => call.message.service === 'update_item')
      .map((call) => call.message.service_data);

  it('pick people and a priority, and save them in the notes line', async () => {
    const { at, root, press, draw } = await details('r1', { config, chores: CHORES_NOW });
    const tile = (name: string) =>
      [...root.querySelectorAll<HTMLButtonElement>('.todo-tile')].find(
        (each) => text(each.querySelector('.todo-tile-name')) === name,
      )!;
    const button = tile;
    const tiles = [...root.querySelectorAll('.todo-pick .todo-tile')].map((tile) =>
      text(tile.querySelector('.todo-tile-name')),
    );
    expect(tiles).toEqual(['Nobody', 'Anna', 'Ben', 'Maya', 'None', 'Low', 'Medium', 'High']);
    expect(button('Ben')?.getAttribute('aria-pressed')).toBe('true');
    expect(button('Nobody')?.getAttribute('aria-pressed')).toBe('false');
    tile('Maya').click();
    tile('Medium').click();
    await draw();
    expect(button('Medium')?.getAttribute('aria-checked')).toBe('true');
    await press('Save');
    expect(updates(at)).toEqual([
      { item: 'r1', description: 'CCP-META/1: assignee=person.ben,maya; priority=medium' },
    ]);
  });

  it('stop a save where the people picked were changed elsewhere meanwhile', async () => {
    const { at, root, press, draw } = await details('r1', { config, chores: CHORES_NOW });
    [...root.querySelectorAll<HTMLButtonElement>('.todo-tile')]
      .find((each) => text(each.querySelector('.todo-tile-name')) === 'Maya')!
      .click();
    await draw();
    at.fake.push(CHORES, [
      { ...RECYCLING, description: 'CCP-META/1: assignee=person.anna' },
      ...CHORES_NOW.slice(1),
    ]);
    await draw();
    await press('Save');
    expect(updates(at)).toEqual([]);
    expect(text(root.querySelector('.error'))).toBe(`Not saved: ${TODO_STRINGS.en.reasonChanged}`);
  });

  it('take everyone off with Nobody', async () => {
    const { at, root, press, draw } = await details('r1', { config, chores: CHORES_NOW });
    root.querySelector<HTMLButtonElement>('.todo-pick .todo-tile')!.click();
    await draw();
    await press('Save');
    expect(updates(at)).toEqual([{ item: 'r1', description: null }]);
  });

  it('offer no Assigned to on a person’s list, which is hers alone', async () => {
    const { root } = await details('r1', {
      config: { ...config, todo_lists: [{ entity: CHORES, belongs_to: 'ben' }] },
      chores: CHORES_NOW,
    });
    expect(root.querySelector('.todo-pick:not(.todo-priority-pick)')).toBeNull();
    expect(root.querySelector('.todo-priority-pick')).not.toBeNull();
  });
});

describe('what a refused write says', () => {
  it('names each reason the notes line can refuse for', () => {
    const s = TODO_STRINGS.en;
    expect(['changed', 'newer', 'too_long'].map((reason) => reasonText(reason, s))).toEqual([
      s.reasonChanged,
      s.reasonNewer,
      s.reasonTooLong,
    ]);
    expect(reasonText('changed', s)).not.toBe(s.reasonUnknown);
  });
});

describe('the notes limit on adds and moves', () => {
  const hass = { entities: { 'todo.tasks': { platform: 'google_tasks' } } } as never;
  const open = () => null;

  it('refuses notes longer than the list’s integration keeps', () => {
    expect(limitedGate(hass, 'todo.tasks', 'x'.repeat(8193), open)()).toBe('too_long');
    expect(limitedGate(hass, 'todo.tasks', 'x'.repeat(8192), open)()).toBeNull();
  });

  it('counts characters, not code units, and leaves a list with no known limit alone', () => {
    expect(limitedGate(hass, 'todo.tasks', '😀'.repeat(8192), open)()).toBeNull();
    expect(limitedGate(hass, 'todo.other', 'x'.repeat(20000), open)()).toBeNull();
  });

  it('says the card’s own reason first', () => {
    expect(limitedGate(hass, 'todo.tasks', 'x'.repeat(9000), () => 'offline')()).toBe('offline');
  });
});

describe('a priority this card does not know', () => {
  it('on a later line gives way to an earlier valid one, which stays the line', () => {
    const notes = 'Milk\nCCP-META/1: priority=high\nCCP-META/1: priority=urgent';
    const parsed = parseNotes(notes);
    expect(priorityOf(parsed.line)).toBe(3);
    expect(parsed.body).toBe('Milk\nCCP-META/1: priority=urgent');
  });

  it('is still read as the line where no earlier one is valid', () => {
    const parsed = parseNotes('Milk\nCCP-META/1: assignee=person.ben; priority=urgent');
    expect(parsed.body).toBe('Milk');
    expect(priorityOf(parsed.line)).toBeUndefined();
  });
});
