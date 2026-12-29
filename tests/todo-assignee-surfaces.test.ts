/**
 * Who a to-do is for, and its priority, on a real card (backlog item 817): faces where rows of
 * several lists meet, on a shared list's assigned rows, in a shared to-do's mark's place on a
 * calendar day, and the details' Assigned to and Priority, which save through the notes line. A
 * card with no people draws none of it. Only Home Assistant is a fake.
 */

import { css } from 'lit';
import { describe, expect, it, vi } from 'vitest';

import { avatarDark, ringed } from './helpers/avatar-ring';
import { choiceAt } from './helpers/choice';
import { declarations } from './helpers/css-declarations';
import { measureInk } from './helpers/ink-canvas';
import { pushed } from './helpers/todo-fakes';
import {
  $,
  CHORES,
  CHORE_ITEMS,
  type Card,
  ERRANDS,
  INBOX,
  LIST_CARD,
  REPAIRS,
  SHOPPING,
  details,
  home,
  key,
  mount,
  text,
  useMoveCard,
} from './helpers/todo-move-card';
import { withoutComments } from './helpers/without-comments';
import { settle } from './helpers/zero-impact';
import { identityStyles } from '../src/rendering/identity-styles';
import { limitedGate } from '../src/todos/assignees';
import { avatarStyles } from '../src/todos/avatar';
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

const ANNA_PICTURE = '/api/image/serve/anna/256x256';
const BEN_PICTURE = '/api/image/serve/ben/256x256';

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
 * The same household in today's YAML (config_version 7, backlog item 821): every profile an
 * assignee by its id, Chores and the other lists under Household, Errands under Ben.
 */
const PROFILES = {
  config_version: 7,
  entities: undefined,
  todo_lists: undefined,
  profiles: [
    { id: 'anna', name: 'Anna', person: 'person.anna', calendars: ['calendar.anna'] },
    { id: 'ben', name: 'Ben', person: 'person.ben', todo_lists: [ERRANDS] },
    { id: 'maya', name: 'Maya' },
    {
      id: 'household',
      name: 'Household',
      color: '#8d6e63',
      todo_lists: [CHORES, SHOPPING, REPAIRS, INBOX],
    },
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

/**
 * Who stands in a list's avatar's place on a calendar day (`people.ts` › slotAvatar): each
 * assignee's avatar, a picture's address or its letters, overlapping where there are several,
 * then "+N".
 */
const slotOf = (element: Element | null | undefined) =>
  [
    ...(element?.querySelectorAll(
      ':scope > .ccp-avatar.row-avatar, :scope > .todo-slot-stack > .ccp-avatar.row-avatar',
    ) ?? []),
  ].map((each) => each.querySelector('img')?.getAttribute('src') ?? text(each));

/**
 * A dropdown row of the details (`popover.ts` › pickers): its value, and its menu's options, the
 * card's one menu (`rendering/choice-menu.ts`).
 */
function dropdown(root: ShadowRoot, which: 'assignees' | 'priority') {
  const wrap = () => root.querySelector<HTMLElement>(`.todo-pick[data-pick="${which}"]`);
  const all = () => choiceAt(root, `.todo-pick[data-pick="${which}"]`)?.options ?? [];
  return {
    row: () => wrap()?.querySelector<HTMLButtonElement>('.todo-pick-row') ?? null,
    menu: () => choiceAt(root, `.todo-pick[data-pick="${which}"]`)?.menu ?? null,
    value: () =>
      text(
        wrap()?.querySelector('.field-value > span:last-child') ??
          wrap()?.querySelector('.field-value'),
      ),
    options: () =>
      all().map((option) => [
        text(option.querySelector('.choice-word')),
        option.getAttribute('aria-selected') === 'true',
      ]),
    option: (word: string) =>
      all().find((option) => text(option.querySelector('.choice-word')) === word),
  };
}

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

  it('sets a wide month line’s priority marks in its title’s size (backlog item 874)', () => {
    // In the day's font they stood 19.2px tall beside a 14.4px title and pushed every later line
    // of their week 4.8px down, in Chromium and WebKit alike.
    const sheet = declarations(todoStyles(css).cssText);
    const sizes = (selector: string) =>
      sheet
        .filter((d) => d.selectors.includes(selector) && d.property === 'font-size')
        .map((d) => d.value);
    expect(sizes('.todo-line > .todo-priority')).toEqual(['var(--calendar-card-font-size-event)']);
    expect(sizes('.todo-line > .todo-line-ring')).toEqual(sizes('.todo-line > .todo-priority'));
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
    // Its words say nobody the card knows has it (DESIGN §3).
    expect(fern?.querySelector('input.todo-ring')?.getAttribute('aria-label')).toBe(
      'Water the fern, Household, not assigned',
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

  it('is silent in the details, shown nowhere, and kept when someone is picked', async () => {
    const { at, root, draw, press } = await details('o1', {
      config: PROFILES,
      chores: [ODD, ...CHORE_ITEMS],
    });
    const people = dropdown(root, 'assignees');
    // Unknown tokens read as nobody: no face, no "?", no Unknown (DESIGN §3).
    expect(people.value()).toBe('None');
    people.row()!.click();
    await draw();
    expect(people.options()).toEqual([
      ['None', true],
      ['Anna', false],
      ['Ben', false],
      ['Maya', false],
      ['Household', false],
    ]);
    expect(root.querySelector('img[src^="https://example.com"]')).toBeNull();
    people.option('Ben')!.click();
    await draw();
    await press('Save');
    expect(
      at.fake.calls
        .filter((call) => call.message.service === 'update_item')
        .map((call) => call.message.service_data),
    ).toEqual([
      {
        item: 'o1',
        description: 'CCP-META/1: assignee=ben,https://example.com/t.gif,zoe',
      },
    ]);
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
    expect(slotOf(cell?.querySelector('.todo-avatar-lead'))).toEqual(['M']);
    expect(cell?.querySelector('input.todo-ring')?.getAttribute('aria-label')).toBe(
      'Mop the floor, assigned to Maya',
    );
  });

  it('is her own row in the details, checked, and not a second one', async () => {
    const { root, draw } = await details('m1', {
      config: PROFILES,
      chores: [BY_ID, ...CHORE_ITEMS],
    });
    const people = dropdown(root, 'assignees');
    expect(people.value()).toBe('Maya');
    people.row()!.click();
    await draw();
    expect(people.options()).toEqual([
      ['None', false],
      ['Anna', false],
      ['Ben', false],
      ['Maya', true],
      ['Household', false],
    ]);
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

  it('draws a profile with no avatar by its initials at a row’s end, as its chip names it (DESIGN A45, N25)', async () => {
    // Maya, renamed with two words and writing avatar: none, is assigned Buy batteries.
    const config = {
      ...PROFILES,
      profiles: PROFILES.profiles.map((profile) =>
        profile.id === 'maya' ? { ...profile, name: 'Maya Lee', avatar: 'none' } : profile,
      ),
    };
    const { card } = await onDestination('today', config);
    const faces = row(card, CHORES, 'y1')?.querySelector('.todo-faces-end');
    const initial = faces?.querySelector('.todo-face-initial > span');
    expect(text(initial)).toBe('ML');
    expect(initial?.classList.contains('todo-face-pair')).toBe(true);
    // At a pair's size, as an avatar's two letters are drawn.
    expect(ruleOf(todoStyles(css).cssText, '.todo-face > span.todo-face-pair')['font-size']).toBe(
      'calc(var(--todo-face) * 0.48 * 44 / 56)',
    );
  });

  it('draws a face’s letters smaller where they would reach past its circle (backlog item 894)', async () => {
    // Each letter's ink 90 either side of its center at 100px: two reach 1.844 font sizes from
    // it, past the stylesheet's wide pair, 48 × 38 / 56 = 32.6 hundredths of the face, and take
    // 45 / 1.844 = 24.4.
    const ink = measureInk(90);
    try {
      const config = {
        ...PROFILES,
        profiles: PROFILES.profiles.map((profile) =>
          profile.id === 'maya' ? { ...profile, name: 'ഝൌ മൊ', avatar: 'none' } : profile,
        ),
      };
      const { card } = await onDestination('today', config);
      const initial = row(card, CHORES, 'y1')?.querySelector(
        '.todo-faces-end .todo-face-initial > span',
      );
      expect(text(initial)).toBe('ഝൌമൊ');
      expect(initial?.classList.contains('todo-face-wide')).toBe(true);
      expect(initial?.getAttribute('style')).toBe('font-size: calc(var(--todo-face) * 0.244)');
    } finally {
      ink.restore();
    }
  });

  it('holds a view row’s (i) for a pointer come to rest on its faces, not one moving on from its body (DESIGN A35)', async () => {
    const { card } = await onDestination('today');
    const enter = (el: Element | null | undefined) =>
      el?.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    const own = row(card, ERRANDS, 'e1');
    expect(own?.querySelector('.todo-info')).not.toBeNull();
    enter(own?.querySelector('.todo-faces-hold'));
    expect(own?.hasAttribute('data-info-held')).toBe(true);
    // A pointer moving on from the row's body holds nothing.
    own?.removeAttribute('data-info-held');
    own?.querySelector('.todo-faces-hold')?.dispatchEvent(
      new PointerEvent('pointerenter', {
        pointerType: 'mouse',
        relatedTarget: own.querySelector('.todo-body'),
      }),
    );
    expect(own?.hasAttribute('data-info-held')).toBe(false);
  });
});

describe('a calendar day', () => {
  it('draws an assigned shared to-do’s assignees overlapping in its list avatar’s place in Month', async () => {
    const at = homeWithPeople();
    const card = await mount({ ...LIST_CARD, ...PEOPLE }, at, CHORES_NOW);
    const line = (uid: string) =>
      $(card, `.month-line[data-key="${CSS.escape(key(CHORES, uid))}"]`);
    const lead = line('y1')?.querySelector('.month-line-label');
    expect(slotOf(lead)).toEqual([ANNA_PICTURE, BEN_PICTURE, 'M']);
    expect(lead?.querySelector('.todo-slot-stack')?.getAttribute('data-count')).toBe('3');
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

  it('puts an assigned shared to-do’s assignees in its list avatar’s place, overlapping', async () => {
    const at = homeWithPeople();
    const card = await mount({ ...LIST_CARD, ...PEOPLE, view: 'list' }, at, CHORES_NOW);
    const lead = cell(card, 'r1')?.querySelector('.todo-title > .todo-avatar-lead');
    expect(slotOf(lead)).toEqual([BEN_PICTURE]);
    // One draws as the list's own avatar would, with no stack around it.
    expect(lead?.querySelector('.todo-slot-stack')).toBeNull();
    expect(slotOf(cell(card, 'y1')?.querySelector('.todo-avatar-lead'))).toEqual([
      ANNA_PICTURE,
      BEN_PICTURE,
      'M',
    ]);
    expect(cell(card, 'f1')?.querySelector('.todo-faces, .todo-slot-more')).toBeNull();
  });

  it('overlaps three assignees then "+N", a neutral avatar of the same size (backlog item 849)', async () => {
    // Errands is Ben's, whose avatar its rows draw, so he counts as drawn there too.
    const at = homeWithPeople();
    const card = await mount({ ...LIST_CARD, ...PEOPLE, view: 'list' }, at, CHORES_NOW);
    at.fake.push(ERRANDS, [
      pushed('g1', 'Clean the gutters', {
        due: '2026-11-20',
        description: 'CCP-META/1: assignee=maya,anna,household,ben',
      }),
    ]);
    await settle([card]);
    const lead = $(
      card,
      `.todo-cell[data-key="${CSS.escape(key(ERRANDS, 'g1'))}"] .todo-avatar-lead`,
    );
    const stack = lead?.querySelector(':scope > .todo-slot-stack');
    // In the order the line names them, Ben past the third.
    expect(slotOf(stack)).toEqual(['M', ANNA_PICTURE, 'H', '+1']);
    expect(stack?.getAttribute('data-count')).toBe('4');
    const more = stack?.lastElementChild;
    expect(more?.classList.contains('todo-slot-more')).toBe(true);
    expect(more?.classList.contains('ccp-avatar-neutral')).toBe(true);
    expect(more?.classList.contains('row-avatar')).toBe(true);
  });

  it('draws an assignee exactly as the list’s own avatar, so assigning a list’s owner changes nothing', async () => {
    // Errands is Ben's: a to-do on it given to Ben looks as one given to nobody (A17).
    const at = homeWithPeople();
    const card = await mount({ ...LIST_CARD, ...PEOPLE, view: 'list' }, at, CHORES_NOW);
    at.fake.push(ERRANDS, [
      pushed('e2', 'Oil the hinges', {
        due: '2026-11-20',
        description: 'CCP-META/1: assignee=ben',
      }),
      pushed('e3', 'Wash the car', { due: '2026-11-20' }),
    ]);
    await settle([card]);
    const lead = (uid: string) =>
      withoutComments(
        $(card, `.todo-cell[data-key="${CSS.escape(key(ERRANDS, uid))}"] .todo-avatar-lead`)!,
      ).innerHTML;
    expect(lead('e3')).toContain(BEN_PICTURE);
    expect(lead('e2')).toBe(lead('e3'));
  });

  it('draws them after the title in a lane, whose header says where it lives', async () => {
    const at = homeWithPeople();
    const card = await mount(
      { ...LIST_CARD, ...PEOPLE, view: 'list', lanes: true },
      at,
      CHORES_NOW,
    );
    const title = cell(card, 'r1')?.querySelector('.todo-title');
    expect(title?.querySelector(':scope > .todo-avatar-lead')).toBeNull();
    expect(facesOf(title?.querySelector('.todo-faces-after'))).toEqual([BEN_PICTURE]);
  });
});

describe('a Grid day', () => {
  it('puts the faces in the label’s place on a pill', async () => {
    const at = homeWithPeople();
    const card = await mount({ ...LIST_CARD, ...PEOPLE, view: 'grid' }, at, CHORES_NOW);
    const pill = $(card, `.todo-grid-pill[data-key="${CSS.escape(key(CHORES, 'r1'))}"]`);
    expect(slotOf(pill?.querySelector('.todo-grid-label'))).toEqual([BEN_PICTURE]);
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

  it('takes no priority unless it sets one, while it assigns nothing', async () => {
    const unset = await onDestination(`list:${CHORES}`, {
      todos: { sidebar_min_rows: 2, assignees: false },
    });
    expect(unset.card.shadowRoot!.querySelector('.todo-priority')).toBeNull();
    // Its notes line is still read and hidden: every card does (DESIGN §3).
    expect(text(row(unset.card, CHORES, 'y1')?.querySelector('.todo-notes'))).toBe('Double A');
    document.body.replaceChildren();
    const set = await onDestination(`list:${CHORES}`, {
      todos: { sidebar_min_rows: 2, assignees: false, priority: true },
    });
    expect(text(row(set.card, CHORES, 'y1')?.querySelector('.todo-title .todo-priority'))).toBe(
      '!!!',
    );
  });

  it('announces Overdue alongside assignees and priority on a read-only row', async () => {
    const at = homeWithPeople();
    const chores = at.hass.states[CHORES] as { attributes: Record<string, unknown> };
    at.hass.states[CHORES] = {
      ...chores,
      attributes: { ...chores.attributes, supported_features: 64 },
    } as never;
    const overdueItem = pushed('y1', 'Buy batteries', {
      due: '2026-11-19',
      description: 'Double A\nCCP-META/1: assignee=person.anna,person.ben,maya; priority=high',
    });
    const card = await mount(
      { ...LIST_CARD, ...PEOPLE, todos: { sidebar_min_rows: 2, priority: true } },
      at,
      [overdueItem],
    );
    $(card, '[data-view="todos"]')!.click();
    await settle([card]);
    $(card, `.todo-rail [data-at="list:${CHORES}"]`)!.click();
    await settle([card]);
    const button = row(card, CHORES, 'y1')?.querySelector('button.todo-body-whole');
    expect(button?.getAttribute('aria-label')).toBe(
      'Buy batteries, Overdue, assigned to Anna, Ben, and Maya, high priority, Open, Read only',
    );
  });
});

describe('the details', () => {
  const config = { ...PROFILES, todos: { sidebar_min_rows: 2, priority: true } };
  const updates = (at: ReturnType<typeof home>) =>
    at.fake.calls
      .filter((call) => call.message.service === 'update_item')
      .map((call) => call.message.service_data);

  it('toggle profiles and pick a priority, and save them in the notes line in pick order', async () => {
    const { at, root, press, draw } = await details('r1', { config, chores: CHORES_NOW });
    const people = dropdown(root, 'assignees');
    const priority = dropdown(root, 'priority');
    expect(people.value()).toBe('Ben');
    expect(priority.value()).toBe('None');
    expect(people.row()!.getAttribute('aria-label')).toBe('Assigned to, Ben');
    expect(people.row()!.getAttribute('aria-expanded')).toBe('false');
    people.row()!.click();
    await draw();
    expect(people.row()!.getAttribute('aria-expanded')).toBe('true');
    expect(people.row()!.getAttribute('aria-haspopup')).toBe('listbox');
    expect(people.menu()!.open).toBe(true);
    expect(people.option('Ben')!.getAttribute('role')).toBe('option');
    expect(people.option('Ben')!.closest('[role="listbox"]')).not.toBeNull();
    // None, then a line, then every profile.
    expect(people.option('Anna')!.previousElementSibling?.className).toBe('choice-menu-line');
    expect(people.options()).toEqual([
      ['None', false],
      ['Anna', false],
      ['Ben', true],
      ['Maya', false],
      ['Household', false],
    ]);
    // A choice of several, whose picks toggle and leave the menu open, in the order picked.
    expect(
      people.menu()!.querySelector('[role="listbox"]')!.getAttribute('aria-multiselectable'),
    ).toBe('true');
    people.option('Maya')!.click();
    await draw();
    expect(people.menu()!.open).toBe(true);
    people.option('Anna')!.click();
    await draw();
    expect(people.options().filter(([, checked]) => checked)).toEqual([
      ['Anna', true],
      ['Ben', true],
      ['Maya', true],
    ]);
    expect(people.row()!.getAttribute('aria-label')).toBe('Assigned to, Ben, Maya, and Anna');
    people.option('Ben')!.click();
    await draw();
    expect(people.menu()!.open).toBe(true);
    expect(people.row()!.getAttribute('aria-label')).toBe('Assigned to, Maya and Anna');
    people.menu()!.dispatchEvent(
      new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        composed: true,
        cancelable: true,
      }),
    );
    await draw();
    expect(people.menu()!.open).toBe(false);
    priority.row()!.click();
    await draw();
    expect(priority.options()).toEqual([
      ['None', true],
      ['Low', false],
      ['Medium', false],
      ['High', false],
    ]);
    priority.option('Medium')!.click();
    await draw();
    expect(priority.value()).toBe('Medium');
    expect(text(root.querySelector('[data-pick="priority"] .field-value .todo-priority'))).toBe(
      '!!',
    );
    await press('Save');
    expect(updates(at)).toEqual([
      { item: 'r1', description: 'CCP-META/1: assignee=maya,anna; priority=medium' },
    ]);
  });

  it('ring each face in its profile’s color, as everywhere else to-dos draw one', async () => {
    const { root } = await details('y1', { config, chores: CHORES_NOW });
    const faces = [...root.querySelectorAll('.todo-panel .ccp-avatar')];
    expect(faces.length).toBeGreaterThanOrEqual(3);
    expect(faces.every(ringed)).toBe(true);
  });

  it('ring each face within a dark card’s bounds, and a light card’s within its own', async () => {
    for (const dark of [true, false]) {
      const { element, root, draw } = await details('y1', { config, chores: CHORES_NOW });
      const popover = element as unknown as { _params: Record<string, unknown> };
      popover._params = { ...popover._params, dark };
      await draw();
      const faces = [...root.querySelectorAll('.todo-panel .ccp-avatar')];
      expect(faces.length).toBeGreaterThanOrEqual(3);
      expect(faces.map(avatarDark), dark ? 'dark' : 'light').toEqual(
        faces.map(() => (dark ? '1' : '0')),
      );
      element.remove();
    }
  });

  it('show several assignees as their faces, each checked, and take one off', async () => {
    const { at, root, press, draw } = await details('y1', { config, chores: CHORES_NOW });
    const people = dropdown(root, 'assignees');
    // Their faces, overlapping, and every name in the row's name and tooltip, none in its value.
    const value = root.querySelector('[data-pick="assignees"] .field-value')!;
    expect(facesOf(value)).toEqual(['A', 'B', 'M']);
    expect(text(value)).not.toContain('Anna');
    expect(people.row()!.getAttribute('aria-label')).toBe('Assigned to, Anna, Ben, and Maya');
    expect(people.row()!.getAttribute('title')).toBe('Assigned to, Anna, Ben, and Maya');
    people.row()!.click();
    await draw();
    expect(people.options().filter(([, checked]) => checked)).toEqual([
      ['Anna', true],
      ['Ben', true],
      ['Maya', true],
    ]);
    expect(
      people.option('Anna')!.closest('[role="listbox"]')!.getAttribute('aria-multiselectable'),
    ).toBe('true');
    people.option('Ben')!.click();
    await draw();
    expect(people.menu()!.open).toBe(true);
    await press('Save');
    // An older build's person.anna is written as Anna's id once her Assigned to is edited (A1).
    expect(updates(at)).toEqual([
      { item: 'y1', description: 'Double A\nCCP-META/1: assignee=anna,maya; priority=high' },
    ]);
  });

  it('move through a menu with the keys, and close it with Escape back on its row', async () => {
    const { root, draw } = await details('r1', { config, chores: CHORES_NOW });
    const people = dropdown(root, 'assignees');
    people
      .row()!
      .dispatchEvent(
        new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, composed: true }),
      );
    await draw();
    // Focus lands on the row checked.
    expect(text((root.activeElement as Element)?.querySelector('.choice-word'))).toBe('Ben');
    const key = async (name: string) => {
      const escape = new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        composed: true,
        cancelable: true,
      });
      root.activeElement!.dispatchEvent(escape);
      await draw();
      return escape;
    };
    await key('ArrowDown');
    expect(text((root.activeElement as Element)?.querySelector('.choice-word'))).toBe('Maya');
    await key('ArrowDown');
    expect(text((root.activeElement as Element)?.querySelector('.choice-word'))).toBe('Household');
    await key('ArrowDown');
    expect(text((root.activeElement as Element)?.querySelector('.choice-word'))).toBe('None');
    await key('End');
    expect(text((root.activeElement as Element)?.querySelector('.choice-word'))).toBe('Household');
    // A press on the open menu's row closes it, focus on the row.
    people.row()!.click();
    await draw();
    expect(people.menu()!.open).toBe(false);
    expect(root.activeElement).toBe(people.row());
    people.row()!.click();
    await draw();
    const escape = await key('Escape');
    // The menu's Escape is its own: the popover's dialog never hears it as a cancel.
    expect(escape.defaultPrevented).toBe(true);
    expect(people.menu()!.open).toBe(false);
    expect(root.activeElement).toBe(people.row());
  });

  it('stop a save where the person picked was changed elsewhere meanwhile', async () => {
    const { at, root, press, draw } = await details('r1', { config, chores: CHORES_NOW });
    const people = dropdown(root, 'assignees');
    people.row()!.click();
    await draw();
    people.option('Maya')!.click();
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

  it('save a change of order alone, the token it does not know kept last', async () => {
    const sweep = pushed('g2', 'Sweep the yard', {
      due: '2026-11-20',
      description: 'CCP-META/1: assignee=anna,ben,zoe',
    });
    const { at, root, press, draw } = await details('g2', {
      config,
      chores: [sweep, ...CHORES_NOW],
    });
    const people = dropdown(root, 'assignees');
    people.row()!.click();
    await draw();
    people.option('Anna')!.click();
    await draw();
    people.option('Anna')!.click();
    await draw();
    expect(people.row()!.getAttribute('aria-label')).toBe('Assigned to, Ben and Anna');
    await press('Save');
    expect(updates(at)).toEqual([{ item: 'g2', description: 'CCP-META/1: assignee=ben,anna,zoe' }]);
  });

  it('take everyone off with None, which closes the menu', async () => {
    const { at, root, press, draw } = await details('r1', { config, chores: CHORES_NOW });
    const people = dropdown(root, 'assignees');
    people.row()!.click();
    await draw();
    people.option('Anna')!.click();
    await draw();
    people.option('None')!.click();
    await draw();
    expect(people.menu()!.open).toBe(false);
    expect(people.value()).toBe('None');
    await press('Save');
    expect(updates(at)).toEqual([{ item: 'r1', description: null }]);
  });

  it('offer Assigned to on a person’s list too, which hands its to-dos out', async () => {
    const { root } = await details('r1', {
      config: {
        ...config,
        profiles: [
          ...PROFILES.profiles
            .slice(0, 3)
            .map((profile) =>
              profile.id === 'ben' ? { ...profile, todo_lists: [CHORES, ERRANDS] } : profile,
            ),
          { ...PROFILES.profiles[3], todo_lists: [SHOPPING, REPAIRS, INBOX] },
        ],
      },
      chores: CHORES_NOW,
    });
    expect(root.querySelector('.todo-pick[data-pick="assignees"]')).not.toBeNull();
    expect(root.querySelector('.todo-pick[data-pick="priority"]')).not.toBeNull();
  });

  it('offer no Assigned to on a card with one profile, Priority all the same', async () => {
    const { root } = await details('r1', {
      config: { ...config, profiles: [{ ...PROFILES.profiles[3], calendars: ['calendar.anna'] }] },
      chores: CHORES_NOW,
    });
    expect(root.querySelector('.todo-pick[data-pick="assignees"]')).toBeNull();
    expect(root.querySelector('.todo-pick[data-pick="priority"]')).not.toBeNull();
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
    expect(limitedGate(hass, 'todo.tasks', () => 'x'.repeat(8193), open)()).toBe('too_long');
    expect(limitedGate(hass, 'todo.tasks', () => 'x'.repeat(8192), open)()).toBeNull();
  });

  it('counts characters, not code units, and leaves a list with no known limit alone', () => {
    expect(limitedGate(hass, 'todo.tasks', () => '😀'.repeat(8192), open)()).toBeNull();
    expect(limitedGate(hass, 'todo.other', () => 'x'.repeat(20000), open)()).toBeNull();
  });

  it('says the card’s own reason first', () => {
    expect(
      limitedGate(
        hass,
        'todo.tasks',
        () => 'x'.repeat(9000),
        () => 'offline',
      )(),
    ).toBe('offline');
  });
});

describe('a priority this card does not know', () => {
  it('on a later line gives way to an earlier valid one, which stays the line', () => {
    const notes = 'Milk\nCCP-META/1: priority=high\nCCP-META/1: priority=urgent';
    const parsed = parseNotes(notes);
    expect(priorityOf(parsed.line)).toBe(3);
    expect(parsed.body).toBe('Milk');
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

describe('several faces overlapping (backlog item 849)', () => {
  it('draw nothing between them, at a row’s end, in the details and in a list avatar’s place', () => {
    const sheet = todoStyles(css).cssText;
    const face = ruleOf(sheet, '.todo-face + .todo-face');
    expect(face['margin-inline-start']).toBe('calc(var(--todo-face) * -0.23)');
    const slot = ruleOf(sheet, '.todo-slot-stack > .ccp-avatar.row-avatar:not(:last-child)');
    expect(slot['margin-inline-end']).toBe('calc(var(--ccp-avatar-diameter) * -0.23)');
    for (const each of declarations(sheet)) {
      if (each.at.some((at) => at.includes('forced-colors'))) continue;
      if (!each.selectors.some((one) => /todo-face \+ \.todo-face|todo-slot-stack/.test(one)))
        continue;
      expect([each.selectors, each.property]).not.toEqual([
        expect.anything(),
        expect.stringMatching(/^(box-shadow|border|outline)/),
      ]);
    }
  });

  it('hang a wrapped title after the whole stack', () => {
    const sheet = todoStyles(css).cssText;
    expect(
      ruleOf(sheet, ".todo-title:has(> .todo-avatar-lead > .todo-slot-stack[data-count='3'])")[
        '--todo-slot-span'
      ],
    ).toBe('2.54');
  });
});

describe('an avatar’s ring', () => {
  const avatars = avatarStyles(css).cssText;
  const rule = (selector: string) => {
    const out: Record<string, string> = {};
    for (const each of declarations(avatars)) {
      if (each.at.length === 0 && each.selectors.includes(selector))
        out[each.property] = each.value;
    }
    return out;
  };

  it('is one hairline, drawn above whatever the circle holds, its width one token', () => {
    const ring = rule('.ccp-avatar::after');
    expect(ring.position).toBe('absolute');
    expect(ring['box-shadow']).toBe(
      'inset 0 0 0 var(--ccp-avatar-ring, 0px) var(--ccp-avatar-ring-color)',
    );
    // No other rule draws a ring or a border on an avatar, the chips' faces included.
    for (const each of declarations(avatars)) {
      if (each.at.some((at) => at.includes('forced-colors'))) continue;
      if (each.property === 'box-shadow' || each.property.startsWith('border')) {
        expect(each.selectors, each.property).toEqual(
          each.property === 'box-shadow' ? ['.ccp-avatar::after'] : expect.anything(),
        );
      }
    }
    expect(identityStyles.cssText).not.toContain('.legend-chip-face > .ccp-avatar::after');
  });

  it('paints nothing behind a picture, which the circle alone clips', () => {
    expect(rule('.ccp-avatar.ccp-avatar-picture:not([data-avatar-failed])').background).toBe(
      'transparent',
    );
    expect(rule('.ccp-avatar-img')['border-radius']).toBeUndefined();
  });
});

describe('a faced chip', () => {
  const faces = identityStyles.cssText;
  const avatars = avatarStyles(css).cssText;

  it('draws no ring for its lists, which covered its face, and dims its face while partly shown', () => {
    for (const selector of [
      '.legend-chip.faced.person::after',
      '.legend-chip.faced.todo-list::after',
    ]) {
      expect(ruleOf(faces, selector).content, selector).toBe('none');
    }
    // Any chip with members: a profile of calendars alone, one of them hidden from the menu, too.
    const partly = ruleOf(faces, ".legend-chip.faced[aria-checked='mixed'] .legend-chip-face");
    expect(Number(partly.opacity)).toBeGreaterThan(0);
    expect(Number(partly.opacity)).toBeLessThan(1);
    // Partly shown whichever part is hidden: never gray, as a chip whose calendars alone are hidden
    // is drawn hidden-calendar; and gray once every member is hidden, as its checkbox counts them.
    expect(partly.filter).toBe('none');
    expect(ruleOf(faces, ".legend-chip.faced[aria-checked='false'] .legend-chip-face").filter).toBe(
      'grayscale(1)',
    );
  });

  it('sets initials on a fixed tone of the color, the letters the color moved only as needed', () => {
    // Backlog item 851, rule R: deep disc on a light card, pale on a dark one.
    const chip = declarations(faces).filter((each) =>
      each.selectors.includes(
        '.legend-chip-face:not(.legend-only-mark, .legend-menu-face) > .ccp-avatar.ccp-avatar-initials',
      ),
    );
    const at = chip.map((each) => each.at.join(' | '));
    expect(new Set(at)).toEqual(
      new Set([
        '@supports (color: oklch(from red l c h)) and (content-visibility: auto) and (width: round(1px, 1px)) | @media (forced-colors: none)',
      ]),
    );
    const value = (property: string) => chip.find((each) => each.property === property)?.value;
    expect(value('background')).toBe(
      'oklch( from var(--ccp-avatar-color) calc(0.3 * (1 - var(--ccp-chip-dark)) + 0.94 * var(--ccp-chip-dark)) calc(min(c, 0.1) * (1 - var(--ccp-chip-dark)) + min(c, 0.08) * var(--ccp-chip-dark)) h )',
    );
    expect(value('color')).toBe(
      'oklch( from var(--ccp-avatar-color) calc(max(l, 0.86) * (1 - var(--ccp-chip-dark)) + min(l, 0.44) * var(--ccp-chip-dark)) calc( min(c, 0.1 + clamp(0, (l - 0.86) * 100000, 1)) * (1 - var(--ccp-chip-dark)) + min(c, 0.14 + clamp(0, (0.44 - l) * 100000, 1)) * var(--ccp-chip-dark) ) h )',
    );
    // A failed picture's letters take it too; no other face does, and not the menu's, which sits
    // on the menu's untinted surface (A40).
    expect(
      declarations(faces).some((each) =>
        each.selectors.includes(
          '.legend-chip-face:not(.legend-only-mark, .legend-menu-face) > .ccp-avatar.ccp-avatar-picture[data-avatar-failed]',
        ),
      ),
    ).toBe(true);
  });

  it('gives initials on a pill or block tinted in their color the same fixed tone, and nowhere else', () => {
    // DESIGN A38: a letter keeps its circle on a Grid or Month block, a banner, an all-day title
    // pill but a filled or an outline one, and a to-do's pill and marker in Grid, where the tinted disc measured 1.00 to 1.17:1
    // against its surface. Pinned whole, so a surface dropped or a row on the card added both fail.
    const toned = declarations(faces).find(
      (each) =>
        each.property === 'background' &&
        each.value.startsWith('oklch( from var(--ccp-avatar-color) calc(0.3'),
    );
    expect(toned?.selectors).toEqual([
      '.legend-chip-face:not(.legend-only-mark, .legend-menu-face) > .ccp-avatar.ccp-avatar-initials',
      '.legend-chip-face:not(.legend-only-mark, .legend-menu-face) > .ccp-avatar.ccp-avatar-picture[data-avatar-failed]',
      ':is(.grid-event, .grid-banner, .todo-grid-pill, .todo-grid-marker) .ccp-avatar.ccp-avatar-initials',
      ':is(.grid-event, .grid-banner, .todo-grid-pill, .todo-grid-marker) .ccp-avatar.ccp-avatar-picture[data-avatar-failed]',
      '.allday-title-pill:not(.allday-pill-filled):not(.allday-pill-outline) .ccp-avatar.ccp-avatar-initials',
      '.allday-title-pill:not(.allday-pill-filled):not(.allday-pill-outline) .ccp-avatar.ccp-avatar-picture[data-avatar-failed]',
    ]);
  });

  it('centers an icon on its circle, with none of the margin the card gives every ha-icon', () => {
    expect(ruleOf(avatars, '.ccp-avatar-mdi').margin).toBe('0');
  });
});

describe('an icon avatar’s glyph', () => {
  /** The APCA tier's glyph color, as written: its threshold and its three coefficients. */
  const tier = declarations(avatarStyles(css).cssText).find(
    (each) =>
      each.property === '--ccp-avatar-glyph-ink' &&
      each.at.some((at) => at.includes('pow(')) &&
      each.selectors.includes('.ccp-avatar.ccp-avatar-icon'),
  );
  const numbers = (tier?.value ?? '').match(
    /clamp\( ?0, ?\( ?([\d.]+) - \( ?([\d.]+) \* pow\(max\(r, 0\), 2\.4\) \+ ([\d.]+) \* pow\(max\(g, 0\), 2\.4\) \+ ([\d.]+) \*/,
  );

  /**
   * White or black on a disc, as the tier's own numbers choose.
   *
   * @param hex - The disc, `#rrggbb`
   * @returns The glyph
   */
  const glyph = (hex: string): 'white' | 'black' => {
    const [threshold, kr, kg, kb] = numbers!.slice(1).map(Number);
    const [r, g, b] = [1, 3, 5].map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255);
    return threshold - (kr * r ** 2.4 + kg * g ** 2.4 + kb * b ** 2.4) > 0 ? 'white' : 'black';
  };

  it('is white on a mid-tone where APCA reads white clearer, and black on a light disc', () => {
    expect(numbers).not.toBeNull();
    // Home Assistant's palette: WCAG 2 put black on the first six.
    for (const hex of ['#4caf50', '#f44336', '#2196f3', '#009688', '#e91e63', '#ff6f22']) {
      expect(glyph(hex), hex).toBe('white');
    }
    for (const hex of ['#3f51b5', '#795548']) expect(glyph(hex), hex).toBe('white');
    for (const hex of ['#ffeb3b', '#cddc39', '#ffc107', '#ff9800', '#8bc34a', '#00bcd4']) {
      expect(glyph(hex), hex).toBe('black');
    }
  });
});

describe('All’s rows under their header (backlog item 846)', () => {
  const all = declarations(todoStyles(css).cssText);
  /** A declaration's value, under `media` where one is named, else outside every at-rule. */
  const value = (selector: string, property: string, media?: string) =>
    all.find(
      (each) =>
        each.selectors.includes(selector) &&
        each.property === property &&
        (media ? each.at.includes(media) : each.at.length === 0),
    )?.value;
  const plus = '.todo-sb-head .todo-add-to';
  const info = '.todo-board-card .todo-row > .todo-info';
  const faces = '.todo-board-card .todo-row > .todo-faces-hold';
  // The (i)'s column at a row's end, where a pointer that hovers without being fine draws it
  // (backlog item 846, DESIGN A35).
  const column = () =>
    value('.todo-view-surface .todo-row > .todo-info', 'inline-size', '@media (hover: hover)');
  const px = (length: string | undefined) => Number(/^(\d+)px$/.exec(length ?? '')?.[1]);
  const HOVER = '@media (hover: hover)';

  it('draws a tile’s open add row’s (i) in the column a hovering row keeps for its own', () => {
    expect(px(column())).toBe(36);
    expect(value(info, 'inline-size', HOVER)).toBeUndefined();
    const tile = column();
    // A tile's open add row draws its (i) there too (backlog item 848).
    expect(value('.todo-board-card .todo-add-row > .todo-add-info', 'inline-size')).toBe(tile);
  });

  it('ends the header’s count as far from the tile’s end as its mark starts from its start (DESIGN A30)', () => {
    // No + stands after the count any more, so it keeps no column for one.
    const end = value('.todo-card-head .todo-counts', 'margin-inline-end');
    expect(end).toBe('calc(var(--todo-axis) - var(--todo-mark) / 2)');
    expect(value('.todo-route > .todo-head-label', 'margin-inline')?.startsWith(`${end} `)).toBe(
      true,
    );
  });

  it('draws the (i)’s hover on a circle the size of a list header’s +, not on its whole target', () => {
    // The sidebar's +, the one a list header still draws: a 24px circle centered in its target.
    expect(value(`${plus}::before`, 'inset')).toBe('calc(50% - 12px)');
    expect(value('.todo-info::before', 'inset')).toBe(value(`${plus}::before`, 'inset'));
    // A draft's (i) the same (backlog item 848).
    expect(value('.todo-add-info::before', 'inset')).toBe(value('.todo-info::before', 'inset'));
    expect(value('.todo-info::before', 'border-radius')).toBe('50%');
    // Forced colors outline the same circle, never the whole target.
    const outlined = all
      .filter((each) => each.at.some((at) => at.includes('forced-colors')))
      .flatMap((each) => each.selectors)
      .filter((selector) => /^\.todo-(add-)?info:/.test(selector));
    expect([...new Set(outlined)].sort()).toEqual([
      '.todo-add-info:active:not(:focus-visible)::before',
      '.todo-add-info:hover:not(:focus-visible)::before',
      '.todo-info:active:not(:focus-visible)::before',
      '.todo-info:hover:not(:focus-visible)::before',
    ]);
  });

  it('keeps no (i) column where no hover draws one, and one where a coarse pointer hovers (DESIGN A35)', () => {
    const view = '.todo-view-surface .todo-row > .todo-faces-hold';
    // A touch screen: the faces stand at the row's end, 8px in; their
    // box runs on to the edge, so a press beside them still opens the row.
    expect(value(view, 'margin-inline-end')).toBe('0');
    expect(value(view, 'padding-inline-end')).toBe('8px');
    expect(value(faces, 'padding-inline-end')).toBeUndefined();
    // A pointer that hovers but is not fine keeps the (i)'s column.
    const tile = value('.todo-view-surface .todo-row > .todo-info', 'inline-size', HOVER);
    expect(value(view, 'padding-inline-end', HOVER)).toBe('0');
    // A row open for editing draws its (i) after its faces, in that column, on any screen.
    expect(value('.todo-view-surface .todo-add-row > .todo-add-info', 'inline-size')).toBe(tile);
    expect(value('.todo-view-surface .todo-add-row > .todo-faces-hold', 'margin-inline-end')).toBe(
      '0',
    );
    // The gap before the faces is theirs, so the row stays washed across it.
    expect(value('.todo-row > .todo-faces-hold', 'margin-inline')).toBe('0 8px');
    expect(value('.todo-row > .todo-faces-hold', 'padding-inline-start')).toBe('4px');
    // A row's faces at its end take the size a one-line row draws them at before its due.
    expect(value('.todo-faces-end', '--todo-face')).toBe(value('.todo-faces-due', '--todo-face'));
  });

  it('stands a row’s faces on its title’s first line, its ring’s line, not its middle (DESIGN A46)', () => {
    // Where the row's track is shared, the faces' box is a subgrid of it and its faces a line on
    // the row's baseline, each centered on the cap height as the check cell's ring is.
    const SUBGRID = '@supports (grid-template-rows: subgrid) and (not (-moz-appearance: none))';
    const CAP = '@supports (height: 1cap)';
    const at = (selector: string, property: string, ...rules: string[]) =>
      all.find(
        (each) =>
          each.selectors.includes(selector) &&
          each.property === property &&
          each.at.length === rules.length &&
          rules.every((rule) => each.at.includes(rule)),
      )?.value;
    const hold = '.todo-row > .todo-faces-hold';
    expect(at(hold, 'display', SUBGRID)).toBe('grid');
    expect(at(hold, 'grid-template-rows', SUBGRID)).toBe('subgrid');
    expect(at(`${hold} > .todo-faces`, 'align-self', SUBGRID)).toBe('baseline');
    expect(at(`${hold} > .todo-faces > .todo-face`, 'inset-block-start', SUBGRID, CAP)).toBe(
      'calc(0.5ex - 0.5cap)',
    );
    // Its box still runs the row's height, so the row stays washed and pressable across it.
    expect(value(hold, 'align-self')).toBe('stretch');
    // The To-dos view's rows take the same rule, centering nothing of their own.
    expect(value('.todo-view-surface .todo-row > .todo-faces-hold', 'align-items')).toBeUndefined();
  });

  it('stands a row’s (i) on that line beside its faces, its target where it was (DESIGN A47)', () => {
    const SUBGRID = '@supports (grid-template-rows: subgrid) and (not (-moz-appearance: none))';
    const CAP = '@supports (height: 1cap)';
    const A35 = '@supports selector(:dir(ltr)) and selector(:has(*))';
    const FINE = '@media (hover: hover) and (pointer: fine) and (forced-colors: none)';
    const at = (selector: string, property: string, ...rules: string[]) =>
      all.find(
        (each) =>
          each.selectors.includes(selector) &&
          each.property === property &&
          each.at.length === rules.length &&
          rules.every((rule, index) => each.at[index] === rule),
      )?.value;
    const own = '.todo-row > .todo-info';
    const icon = `${own} > .todo-icon`;
    const circle = `${own}::before`;
    const target = `${own}::after`;
    const face = '.todo-row > .todo-faces-hold > .todo-faces > .todo-face';
    const height = px(value('.todo-info', 'block-size'));
    const size = px(value('.todo-icon', 'block-size'));
    const ring = px(at(circle, 'block-size', SUBGRID, HOVER));
    expect([height, size, ring]).toEqual([44, 20, 24]);
    // A line on the row's baseline holding the circle and the icon, in the faces' font, that
    // takes no height of its own: each centered half an x-height above the baseline where a face
    // is, or half a cap height, lifted as a ring is.
    expect(at(own, 'align-self', SUBGRID, HOVER)).toBe('baseline');
    expect(at(own, 'display', SUBGRID, HOVER)).toBe('block');
    expect(at(own, 'line-height', SUBGRID, HOVER)).toBe('0');
    expect(at(own, 'font', SUBGRID, HOVER)).toBe('inherit');
    expect(at(face, 'vertical-align', SUBGRID)).toBe('middle');
    expect(at(icon, 'vertical-align', SUBGRID, HOVER)).toBe('middle');
    expect(at(circle, 'vertical-align', SUBGRID, HOVER)).toBe('middle');
    expect(at(face, 'inset-block-start', SUBGRID, CAP)).toBe('calc(0.5ex - 0.5cap)');
    expect(at(icon, 'vertical-align', SUBGRID, CAP)).toBe(`calc(0.5cap - ${size / 2}px)`);
    expect(at(circle, 'vertical-align', SUBGRID, CAP)).toBe(`calc(0.5cap - ${ring / 2}px)`);
    // The circle's margins leave the line the icon's width, so both center on one point.
    expect(at(circle, 'margin-inline', SUBGRID, HOVER)).toBe(
      `-${(ring - size) / 2}px -${ring - (ring - size) / 2}px`,
    );
    // The button's own box holds no height, the circle's line running out of it, and its margins
    // bring its edges back to the baseline, so the row's height and its title stay where they
    // were.
    expect(at(own, 'padding-block', SUBGRID, HOVER)).toBe('0');
    expect(at(own, 'block-size', SUBGRID, HOVER)).toBe('0');
    const reach = (unit: string) =>
      `calc(-${ring / 2}px - 0.5${unit}) calc(${ring / 2}px + 0.5${unit})`;
    expect(at(own, 'margin-block', SUBGRID, HOVER)).toBe(reach('ex'));
    expect(at(own, 'margin-block', SUBGRID, CAP)).toBe(reach('cap'));
    // Its target is placed down from the row's top, not from the button, so it never reaches above
    // the row: the button's 44px box as it stood, centered on the row, and up to the row's top,
    // with the button's rounded ends. Its inline place is the button's own, in its column.
    expect(at(own, 'position', SUBGRID, HOVER)).toBe('static');
    expect(at(target, 'position', SUBGRID, HOVER)).toBe('absolute');
    expect(at(target, 'display', SUBGRID, HOVER)).toBe('block');
    expect(at(target, 'inset-block-start', SUBGRID, HOVER)).toBe('0');
    expect(
      all.some(
        (each) =>
          each.selectors.includes(target) &&
          /^(inset|inset-inline.*|left|right)$/.test(each.property),
      ),
    ).toBe(false);
    expect(at(target, 'block-size', SUBGRID, HOVER)).toBe(
      `max(${height}px, calc(50% + ${height / 2}px))`,
    );
    expect(at(target, 'inline-size', SUBGRID, HOVER)).toBe('inherit');
    expect(at(target, 'border-radius', SUBGRID, HOVER)).toBe(
      `${px(column()) / 2}px / ${height / 2}px`,
    );
    expect(value('.todo-info', 'border-radius')).toBe('50%');
    // The button takes no pointer, its line included, so the target is the whole of it; under a
    // fine pointer the target takes the states the button takes elsewhere: none at rest or held,
    // and the pointer while its row is hovered or focused.
    expect(at(own, 'pointer-events', SUBGRID, HOVER)).toBe('none');
    expect(at(target, 'pointer-events', SUBGRID, HOVER)).toBe('auto');
    const states = (selector: string) => at(selector, 'pointer-events', A35, FINE, SUBGRID);
    const row = '.todo-view-surface .todo-row';
    expect(states(`${row}:hover > .todo-info`)).toBe('none');
    expect(states(`${row}:focus-within > .todo-info`)).toBe('none');
    expect(states(`${row} > .todo-info::after`)).toBe('none');
    expect(states(`${row}[data-info-held] > .todo-info::after`)).toBe('none');
    expect(states(`${row}:hover:not([data-info-held]) > .todo-info::after`)).toBe('auto');
    expect(states(`${row}:focus-within:not([data-info-held]) > .todo-info::after`)).toBe('auto');
    // Under a fine pointer it is a grid item at no width rather than laid over the row, which
    // shares no baseline.
    const view = '.todo-view-surface .todo-row > .todo-info';
    expect(at(view, 'position', A35, FINE)).toBe('absolute');
    expect(at(view, 'position', A35, FINE, SUBGRID)).toBe('static');
    expect(at(view, 'margin-inline-start', A35, FINE, SUBGRID)).toBe(`-${px(column())}px`);
    expect(at(view, 'margin-block', A35, FINE, SUBGRID)).toBe(reach('ex'));
    expect(at(view, 'margin-block', A35, FINE, SUBGRID, CAP)).toBe(reach('cap'));
  });
});
