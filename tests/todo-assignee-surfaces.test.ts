/**
 * Who a to-do is for, and its priority, on a real card (backlog item 817): faces where rows of
 * several lists meet, on a shared list's assigned rows, in a shared to-do's mark's place on a
 * calendar day, and the details' Assigned to and Priority, which save through the notes line. A
 * card with no people draws none of it. Only Home Assistant is a fake.
 */

import { css } from 'lit';
import { describe, expect, it, vi } from 'vitest';

import { declarations } from './helpers/css-declarations';
import { pushed } from './helpers/todo-fakes';
import {
  $,
  ANNA,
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
import { identityStyles } from '../src/rendering/identity-styles';
import { todoSeamStyles } from '../src/rendering/todo-styles';
import { limitedGate } from '../src/todos/assignees';
import { parseNotes, priorityOf } from '../src/todos/notes-line';
import { reasonText } from '../src/todos/popover';
import { TODO_STRINGS } from '../src/todos/strings';
import { todoStyles } from '../src/todos/styles';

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

/**
 * Everyone the details offer, in profile order: Anna and Maya, whom nothing belongs to, lead, as
 * their chips did; then the calendar Anna, no one's on this v7.2 card and so a profile of its own,
 * whose name Home Assistant gives; then Household and Ben, in their lists' places. Every profile is
 * an assignee.
 */
const EVERYONE = ['Anna', 'Maya', 'Anna', 'Household', 'Ben'];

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

  it('draws priority marks wherever it assigns, and none with `todos.priority: false`', async () => {
    const off = await onDestination(`list:${CHORES}`, {
      ...PEOPLE,
      todos: { sidebar_min_rows: 2, priority: false },
    });
    expect(row(off.card, CHORES, 'y1')?.querySelector('.todo-priority')).toBeNull();
    document.body.replaceChildren();
    // Unset, priority follows assigning, which this card does.
    const { card } = await onDestination(`list:${CHORES}`);
    const batteries = row(card, CHORES, 'y1');
    expect(text(batteries?.querySelector('.todo-title .todo-priority'))).toBe('!!!');
    expect(batteries?.querySelector('input.todo-ring')?.getAttribute('aria-label')).toBe(
      'Buy batteries, assigned to Anna, Ben, and Maya, high priority',
    );
  });
});

describe('someone the notes name whom the card does not know', () => {
  const ODD = pushed('o1', 'Water the fern', {
    due: '2026-11-20',
    description: 'CCP-META/1: assignee=https://example.com/t.gif,zoe',
  });

  it('is left off its rows, which draw as nobody’s, and never fetched as an address', async () => {
    const at = homeWithPeople();
    const card = await mount({ ...LIST_CARD, ...PEOPLE }, at, [ODD, ...CHORE_ITEMS]);
    $(card, '[data-view="todos"]')!.click();
    await settle([card]);
    $(card, `.todo-rail [data-at="list:${CHORES}"]`)!.click();
    await settle([card]);
    const fern = row(card, CHORES, 'o1');
    expect(fern?.querySelector('.todo-faces')).toBeNull();
    expect(card.shadowRoot!.querySelector('img[src^="https://example.com"]')).toBeNull();
    expect(fern?.querySelector('input.todo-ring')?.getAttribute('aria-label')).toBe(
      'Water the fern',
    );
    document.body.replaceChildren();
    // On a calendar day too, where the list's own mark stays.
    const day = await mount({ ...LIST_CARD, ...PEOPLE, view: 'list' }, homeWithPeople(), [
      ODD,
      ...CHORE_ITEMS,
    ]);
    const cell = $(day, `.todo-cell[data-key="${CSS.escape(key(CHORES, 'o1'))}"]`);
    expect(cell?.querySelector('.todo-faces')).toBeNull();
  });

  it('is still listed in the details, as “?” and Unknown, so they can be taken off', async () => {
    const { root } = await details('o1', { config: PEOPLE, chores: [ODD, ...CHORE_ITEMS] });
    const tiles = [...root.querySelectorAll('.todo-pick:not(.todo-priority-pick) .todo-tile')];
    expect(tiles.map((tile) => text(tile.querySelector('.todo-tile-name')))).toEqual([
      'Nobody',
      ...EVERYONE,
      'Unknown',
      'Unknown',
    ]);
    expect(
      tiles.slice(EVERYONE.length + 1).map((tile) => text(tile.querySelector('.todo-face'))),
    ).toEqual(['?', '?']);
    expect(root.querySelector('img[src^="https://example.com"]')).toBeNull();
  });
});

describe('a person assigned by her identity’s id', () => {
  // Maya, given her Home Assistant person after a to-do was assigned to her by her id.
  const LINKED = {
    ...PEOPLE,
    identities: PEOPLE.identities.map((identity) =>
      identity.id === 'maya' ? { ...identity, person: 'person.maya' } : identity,
    ),
  };
  const BY_ID = pushed('m1', 'Mop the floor', {
    due: '2026-11-20',
    description: 'CCP-META/1: assignee=maya',
  });

  it('is drawn as herself, not as someone the card does not know', async () => {
    const card = await mount({ ...LIST_CARD, ...LINKED, view: 'list' }, homeWithPeople(), [
      BY_ID,
      ...CHORE_ITEMS,
    ]);
    const cell = $(card, `.todo-cell[data-key="${CSS.escape(key(CHORES, 'm1'))}"]`);
    expect(facesOf(cell?.querySelector('.todo-faces-mark'))).toEqual(['M']);
    expect(cell?.querySelector('input.todo-ring')?.getAttribute('aria-label')).toBe(
      'Mop the floor, assigned to Maya',
    );
  });

  it('is her own tile in the details, pressed, and not a second one', async () => {
    const { root } = await details('m1', { config: LINKED, chores: [BY_ID, ...CHORE_ITEMS] });
    const tiles = [...root.querySelectorAll('.todo-pick:not(.todo-priority-pick) .todo-tile')];
    expect(tiles.map((tile) => text(tile.querySelector('.todo-tile-name')))).toEqual([
      'Nobody',
      ...EVERYONE,
    ]);
    expect(tiles[EVERYONE.indexOf('Maya') + 1].getAttribute('aria-pressed')).toBe('true');
  });
});

describe('a list under one person', () => {
  it('draws whom its to-dos are assigned to, under its own header and where lists meet', async () => {
    // Errands is Ben's, and Charge the drill is assigned to Anna: an assignment says who, on
    // every list, whoever the list is under.
    const page = await onDestination(`list:${ERRANDS}`);
    expect(facesOf(row(page.card, ERRANDS, 'e1')?.querySelector('.todo-faces-end'))).toEqual([
      ANNA_PICTURE,
    ]);
    document.body.replaceChildren();
    const { card } = await onDestination('today');
    const own = row(card, ERRANDS, 'e1');
    expect(facesOf(own?.querySelector('.todo-faces-hold'))).toEqual([ANNA_PICTURE]);
    // Where the lists of several profiles meet, a row names its list after its title, its
    // profile's avatar leading it (backlog item 821, design §7); the line under the title no
    // longer names it.
    expect(own?.querySelector('.todo-source img')?.getAttribute('src')).toBe(BEN_PICTURE);
    expect(text(own?.querySelector('.todo-source-name'))).toBe('Errands');
    expect(own?.querySelector('.todo-meta .todo-label')).toBeNull();
    expect(facesOf(row(card, CHORES, 'r1')?.querySelector('.todo-faces-hold'))).toEqual([
      BEN_PICTURE,
    ]);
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

  it('takes no priority unless it sets one, since it assigns nothing', async () => {
    // One profile holding everything: a card assigns only where it has two or more.
    const alone = {
      entities: [],
      todo_lists: [],
      profiles: [{ id: 'home', calendars: [ANNA], todo_lists: [CHORES, ERRANDS] }],
    };
    const unset = await onDestination(`list:${CHORES}`, {
      ...alone,
      todos: { sidebar_min_rows: 2 },
    });
    expect(unset.card.shadowRoot!.querySelector('.todo-priority')).toBeNull();
    // Its notes line is notes like any other.
    expect(text(row(unset.card, CHORES, 'y1')?.querySelector('.todo-notes'))).toContain(
      'CCP-META/1',
    );
    document.body.replaceChildren();
    const set = await onDestination(`list:${CHORES}`, {
      ...alone,
      todos: { sidebar_min_rows: 2, priority: true },
    });
    expect(text(row(set.card, CHORES, 'y1')?.querySelector('.todo-title .todo-priority'))).toBe(
      '!!!',
    );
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
    expect(tiles).toEqual(['Nobody', ...EVERYONE, 'None', 'Low', 'Medium', 'High']);
    expect(button('Ben')?.getAttribute('aria-pressed')).toBe('true');
    expect(button('Nobody')?.getAttribute('aria-pressed')).toBe('false');
    tile('Maya').click();
    tile('Medium').click();
    await draw();
    expect(button('Medium')?.getAttribute('aria-checked')).toBe('true');
    await press('Save');
    expect(updates(at)).toEqual([
      // Ben's legacy `person.ben` is written back as his profile's id, the token every pick takes.
      { item: 'r1', description: 'CCP-META/1: assignee=ben,maya; priority=medium' },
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

  it('offer Assigned to on a list under one person, as on every list that keeps notes', async () => {
    const { root } = await details('r1', {
      config: { ...config, todo_lists: [{ entity: CHORES, belongs_to: 'ben' }] },
      chores: CHORES_NOW,
    });
    const tiles = [...root.querySelectorAll('.todo-pick:not(.todo-priority-pick) .todo-tile')];
    // Household holds nothing here, so it leads with Anna and Maya; Ben holds Chores.
    expect(tiles.map((tile) => text(tile.querySelector('.todo-tile-name')))).toEqual([
      'Nobody',
      'Anna',
      'Maya',
      'Household',
      'Anna',
      'Ben',
    ]);
    expect(tiles[5].getAttribute('aria-pressed')).toBe('true');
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

describe('the To-dos view’s rail beside the details’ picker', () => {
  it('keeps its tiles’ own look: a filled grid, its names wrapping', async () => {
    const { card } = await onDestination('today');
    const tile = $(card, '.todo-rail .todo-tile[data-at="scheduled"]')!;
    const style = getComputedStyle(tile);
    expect(style.display).toBe('grid');
    expect(style.backgroundColor === '' || style.backgroundColor === 'transparent').toBe(false);
    expect(style.borderRadius).toBe('10px');
    expect(getComputedStyle(tile.querySelector('.todo-tile-name')!).whiteSpace).not.toBe('nowrap');
  });
});

/**
 * What a stylesheet's rules outside any at-rule set for a selector, the later winning, read as text.
 *
 * @param sheet - The stylesheet's text
 * @param selector - One selector, as written
 * @returns Each property's value
 */
function ruleOf(sheet: string, selector: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const each of declarations(sheet)) {
    if (each.at.length === 0 && each.selectors.includes(selector)) out[each.property] = each.value;
  }
  return out;
}

describe('a face in a mark’s place', () => {
  const sheet = todoStyles(css).cssText;

  it('is its ring’s size in every layout, so it is never the larger of the two', () => {
    const ring = (selector: string) => ruleOf(sheet, selector)['--todo-ring-size'];
    const face = (selector: string) => ruleOf(sheet, selector)['--todo-face'];
    // A List or Columns day's row, a wide month's line and a Grid pill, each in its own font.
    expect(face('.todo-faces-mark')).toBe(ring('.column-events > .todo-cell .todo-check'));
    // A Columns row too narrow for its check, whose ring is drawn before its body instead.
    const narrow = (selector: string, property: string) =>
      declarations(sheet).find(
        (each) =>
          each.at.some((at) => at.includes('todo-cell (width < 140px)')) &&
          each.selectors.includes(selector) &&
          each.property === property,
      )?.value;
    expect(narrow('.todo-cell .todo-title > .todo-faces-mark', '--todo-face')).toBe(
      narrow('.todo-cell .todo-body::before', '--todo-ring-size'),
    );
    expect(narrow('.todo-cell .todo-title > .todo-faces-mark', 'font-size')).toBe(
      narrow('.todo-cell .todo-body::before', 'font-size'),
    );
    expect(face('.todo-faces-month')).toBe(ring('.todo-line > .todo-line-ring'));
    expect(face('.todo-grid-label > .todo-faces-mark')).toBe(ring('.todo-line-ring'));
  });

  it('draws its outline inside its box, where a clipping label cannot cut it off', () => {
    for (const selector of ['.todo-faces-mark > .todo-face', '.todo-faces-month > .todo-face']) {
      const rule = ruleOf(sheet, selector);
      expect(rule.border, selector).toMatch(/solid/);
      expect(rule['box-shadow'], selector).toBe('none');
    }
    expect(ruleOf(sheet, '.todo-face')['box-sizing']).toBe('border-box');
  });
});

describe('a faced chip with lists', () => {
  const px = (value: string | undefined) => Number.parseFloat(value ?? 'NaN');

  it('carries its lists’ ring on the face’s rim, not over its initial or icon', () => {
    const seams = todoSeamStyles.cssText;
    const faces = identityStyles.cssText;
    const ring = ruleOf(seams, '.legend-chip.person::after');
    for (const large of [false, true]) {
      const at = large ? '.large-controls ' : '';
      const face = {
        ...ruleOf(faces, '.legend-chip-face'),
        ...ruleOf(faces, `${at}.legend-chip-face`),
      };
      const chip = {
        ...ruleOf(faces, '.legend-chip.faced.person'),
        ...ruleOf(faces, `${at}.legend-chip.faced.person`),
      };
      const badge = {
        ...ring,
        ...ruleOf(faces, '.legend-chip.faced.person::after'),
        ...ruleOf(faces, `${at}.legend-chip.faced.person::after`),
      };
      const radius = px(face['inline-size']) / 2;
      const faceX = px(chip['padding-inline-start']) + radius;
      // The ring stands from 50% of the chip's height, as the face is centered on it.
      const ringX = px(badge['inset-inline-start']) + px(badge.width) / 2;
      const ringY = px(badge['margin-top']) + px(badge.height) / 2;
      const off = Math.hypot(ringX - faceX, ringY);
      expect(Math.abs(off - radius), large ? 'large' : 'default').toBeLessThanOrEqual(1.5);
    }
  });
});
