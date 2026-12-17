/**
 * Per-to-do filtering and the filter's Only (backlog item 823), on a real card with `todos.js` in.
 *
 * A to-do shows when its list's chip is on and nobody is assigned it, or one of its assignees'
 * chips is on; a shared space's chip off hides its whole list. Only is a selection of its own:
 * one chip's calendars and lists, and a person's to-dos on every other list, or the to-dos nobody
 * took, with the chips' own choices left as they were. Only Home Assistant is a fake.
 */

import { describe, expect, it, vi } from 'vitest';

import { pushed } from './helpers/todo-fakes';
import {
  $,
  ANNA,
  CHORES,
  type Card,
  ERRANDS,
  LIST_CARD,
  home,
  mount,
  text,
  useMoveCard,
} from './helpers/todo-move-card';
import { settle } from './helpers/zero-impact';
import { LEGEND_CHANGED_EVENT, type LegendChange } from '../src/rendering/legend';
import { rowShown } from '../src/todos/session';
import {
  ONLY_UNASSIGNED,
  VIEW_CHOICE_STORAGE_KEY,
  configFingerprint,
  readOnlyChoice,
  writeOnlyChoice,
} from '../src/utils/view-choice';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

useMoveCard();

const line = (who: string) => `CCP-META/1: assignee=${who}`;

/** On Chores, Café's list: Maya's, Ben's, both of theirs, Leo's and nobody's. */
const JOBS = [
  pushed('m1', 'Descale the machine', { description: line('person.maya') }),
  pushed('b1', 'Order oat milk', { description: line('person.ben') }),
  pushed('mb', 'Prepare the party', { description: line('person.maya,person.ben') }),
  pushed('l1', 'Count the till', { description: line('leo') }),
  pushed('n1', 'Restock the shelf'),
];

/** On Errands, Ben's own list. */
const BENS = [pushed('e1', 'Charge the drill')];

/**
 * A café: Maya and Leo hold nothing, Ben holds his calendar and his list, and Café's list takes
 * assignees.
 */
const CAFE = {
  view: 'list',
  identities: [
    { id: 'maya', kind: 'person', name: 'Maya', person: 'person.maya' },
    { id: 'ben', kind: 'person', name: 'Ben', person: 'person.ben' },
    { id: 'leo', kind: 'person', name: 'Leo' },
    { id: 'cafe', kind: 'shared', name: 'Café', color: '#8d6e63' },
  ],
  entities: [{ entity: ANNA, belongs_to: 'ben' }],
  todo_lists: [
    { entity: CHORES, belongs_to: 'cafe' },
    { entity: ERRANDS, belongs_to: 'ben' },
  ],
  toolbar: { show: true, legend: 'chips' },
};

type Hosted = Card & {
  _todoHost: { hiddenLists(): ReadonlyArray<string> };
  _activeHiddenCalendars: ReadonlySet<string>;
};

/** A café card in List, its sidebar docked in Lists mode, its lists delivered. */
async function cafe(config: Record<string, unknown> = {}, at = home()) {
  const card = await mount({ ...LIST_CARD, ...CAFE, ...config }, at, JOBS, [], []);
  at.fake.push(ERRANDS, BENS);
  await settle([card]);
  return { at, card };
}

const press = async (card: Card, selector: string) => {
  $(card, selector)!.click();
  await settle([card]);
};

/** The to-dos the To-dos view draws on All, by title. */
const drawn = (card: Card) =>
  [...card.shadowRoot!.querySelectorAll('.todo-pane .todo-row[data-key] .todo-title')].map((each) =>
    text(each),
  );

/**
 * The to-dos the To-dos view draws on All, by title, read from it and then back in List, where the
 * chips are drawn.
 */
async function titles(card: Card) {
  await press(card, '[data-view="todos"]');
  await press(card, '.todo-rail [data-at="all"]');
  const seen = drawn(card);
  await press(card, '[data-view="list"]');
  return seen;
}

/** The chips, by key, each with whether it shows. */
const chips = (card: Card) =>
  Object.fromEntries(
    [...card.shadowRoot!.querySelectorAll<HTMLElement>('.legend-chip')].map((chip) => [
      chip.dataset.calendar,
      !chip.classList.contains('hidden-calendar'),
    ]),
  );

/** Shows only a chip from the filter menu's row, as a phone does. */
async function onlyFromMenu(card: Card, name: string) {
  await press(card, `.legend-menu-only[aria-label="Show only ${name}"]`);
}

describe('per-to-do filtering', () => {
  it('gives a person who holds nothing a chip of their own, ahead of the rest', async () => {
    const { card } = await cafe();
    expect(Object.keys(chips(card))).toEqual([
      'profile:maya',
      'profile:leo',
      'profile:ben',
      'profile:cafe',
    ]);
  });

  it('draws the look of a person who holds nothing, on her chip and in Only’s picker', async () => {
    const at = home();
    Object.assign(at.hass.states, {
      'person.maya': {
        entity_id: 'person.maya',
        state: 'home',
        attributes: { friendly_name: 'Maya', entity_picture: '/api/image/maya.png' },
        last_changed: '2026-11-20T08:00:00Z',
      },
    });
    const identities = [
      { id: 'maya', kind: 'person', name: 'Maya', person: 'person.maya' },
      { id: 'ben', kind: 'person', name: 'Ben', label: 'mdi:coffee' },
      { id: 'leo', kind: 'person', name: 'Leo' },
      { id: 'cafe', kind: 'shared', name: 'Café', color: '#8d6e63' },
    ];
    const { card } = await cafe({ identities, entities: [ANNA] }, at);
    const faceOf = (selector: string) => {
      const face = $(card, selector)!;
      return (
        face.querySelector('img')?.getAttribute('src') ??
        face.querySelector('ha-icon')?.getAttribute('icon') ??
        text(face.querySelector('.legend-chip-initial'))
      );
    };
    for (const where of [
      '.legend-chip[data-calendar="profile:%"] .legend-chip-face',
      '.legend-only-choice[data-only="profile:%"] .legend-only-mark',
    ]) {
      expect(['maya', 'ben', 'leo'].map((who) => faceOf(where.replace('%', who)))).toEqual([
        '/api/image/maya.png',
        'mdi:coffee',
        'L',
      ]);
    }
  });

  it('gives none where the card assigns nothing', async () => {
    const { card } = await cafe({ todos: { sidebar_min_rows: 2, assignees: false } });
    expect(Object.keys(chips(card))).toEqual(['profile:ben', 'profile:cafe']);
  });

  it('hides a to-do once every one of its assignees is off, and their own list with them', async () => {
    const { card } = await cafe();
    await press(card, '.legend-chip[data-calendar="profile:ben"]');
    // Ben's own list goes; Prepare the party has Maya too, and nobody has Restock the shelf.
    expect(await titles(card)).toEqual([
      'Descale the machine',
      'Prepare the party',
      'Count the till',
      'Restock the shelf',
    ]);
    await press(card, '.legend-chip[data-calendar="profile:maya"]');
    expect(await titles(card)).toEqual(['Count the till', 'Restock the shelf']);
  });

  it('hides a shared space’s whole list with its chip, assigned to-dos included', async () => {
    const { card } = await cafe();
    await press(card, '.legend-chip[data-calendar="profile:cafe"]');
    expect(await titles(card)).toEqual(['Charge the drill']);
  });

  it('hides the to-dos of a person whose chip holds lists alone, once it is off', async () => {
    const { card } = await cafe({ entities: [ANNA] });
    expect(chips(card)['profile:ben']).toBe(true);
    await press(card, '.legend-chip[data-calendar="profile:ben"]');
    expect(await titles(card)).toEqual([
      'Descale the machine',
      'Prepare the party',
      'Count the till',
      'Restock the shelf',
    ]);
  });

  it('brings back the lists its people emptied with Show Lists', async () => {
    const at = home();
    const card = await mount({ ...LIST_CARD, ...CAFE }, at, JOBS.slice(0, 4), [], []);
    at.fake.push(ERRANDS, BENS);
    await settle([card]);
    for (const who of ['maya', 'leo', 'ben']) {
      await press(card, `.legend-chip[data-calendar="profile:${who}"]`);
    }
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-rail [data-at="all"]');
    expect(drawn(card)).toEqual([]);
    await press(card, '.todo-sb-hidden .todo-button');
    expect(drawn(card)).toHaveLength(5);
  });

  it('reads a person used twice as the first profile linking her, whose chip alone holds her', async () => {
    const identities = [
      ...CAFE.identities,
      { id: 'maya_work', kind: 'person', name: 'Maya · Work', person: 'person.maya' },
    ];
    const { card } = await cafe({ identities });
    // `person.maya`, written by an older build, is Maya's: the first profile linking her.
    await press(card, '.legend-chip[data-calendar="profile:maya_work"]');
    expect(await titles(card)).toContain('Descale the machine');
    await press(card, '.legend-chip[data-calendar="profile:maya_work"]');
    await press(card, '.legend-chip[data-calendar="profile:maya"]');
    expect(await titles(card)).not.toContain('Descale the machine');
    expect(await titles(card)).toContain('Prepare the party');
  });
});

describe('Only', () => {
  it('shows a person’s own and every to-do assigned to them, and hides the rest', async () => {
    const { card } = await cafe();
    await onlyFromMenu(card, 'Maya');
    expect(await titles(card)).toEqual(['Descale the machine', 'Prepare the party']);
    expect(chips(card)).toEqual({
      'profile:maya': true,
      'profile:leo': false,
      'profile:ben': false,
      'profile:cafe': false,
    });
    // Ben's calendar hides with everything else that is not Maya's.
    expect((card as Hosted)._activeHiddenCalendars.has('profile:ben')).toBe(true);
  });

  it('shows a person with sources everything of theirs, and their to-dos elsewhere', async () => {
    const { card } = await cafe();
    await onlyFromMenu(card, 'Ben');
    // Errands, Ben's, comes before Café's Chores, as the lists follow their profiles.
    expect(await titles(card)).toEqual(['Charge the drill', 'Order oat milk', 'Prepare the party']);
    expect((card as Hosted)._activeHiddenCalendars.has('profile:ben')).toBe(false);
  });

  it('shows the to-dos nobody took under Not assigned, whoever’s list they are on', async () => {
    const { card } = await cafe();
    await onlyFromMenu(card, 'Not assigned');
    // Charge the drill, on Ben's Errands, is assigned to nobody: a list says whose it is no more.
    expect(await titles(card)).toEqual(['Charge the drill', 'Restock the shelf']);
  });

  it('reads a to-do as its rows draw it: nobody’s for a stranger, hers by her identity’s id', async () => {
    const { at, card } = await cafe();
    at.fake.push(CHORES, [
      ...JOBS,
      pushed('z1', 'Water the fern', { description: line('zoe') }),
      pushed('m2', 'Wipe the counter', { description: line('maya') }),
    ]);
    await settle([card]);
    await onlyFromMenu(card, 'Not assigned');
    expect(await titles(card)).toEqual(['Charge the drill', 'Restock the shelf', 'Water the fern']);
    await onlyFromMenu(card, 'Maya');
    expect(await titles(card)).toEqual([
      'Descale the machine',
      'Prepare the party',
      'Wipe the counter',
    ]);
  });

  it('shows a shared space’s whole list, and nothing else', async () => {
    const { card } = await cafe();
    await onlyFromMenu(card, 'Café');
    expect(await titles(card)).toEqual(JOBS.map((job) => job.summary));
  });

  it('leaves the chips’ own choices alone, and brings them back with Show all', async () => {
    const { card } = await cafe();
    await press(card, '.legend-chip[data-calendar="profile:leo"]');
    await press(card, '.legend-only-choice[data-only="profile:maya"]');
    await press(card, '.legend-only-menu [data-action="show-all"]');
    expect(chips(card)).toEqual({
      'profile:maya': true,
      'profile:leo': false,
      'profile:ben': true,
      'profile:cafe': true,
    });
  });

  it('turns a chip pressed under it from what it showed, the others coming back as they were', async () => {
    const { card } = await cafe();
    await onlyFromMenu(card, 'Maya');
    await press(card, '.legend-chip[data-calendar="profile:ben"]');
    expect($(card, '.legend-only-line')).toBeNull();
    expect(chips(card)).toEqual({
      'profile:maya': true,
      'profile:leo': true,
      'profile:ben': true,
      'profile:cafe': true,
    });
    await onlyFromMenu(card, 'Maya');
    await press(card, '.legend-chip[data-calendar="profile:maya"]');
    expect(chips(card)['profile:maya']).toBe(false);
    expect(chips(card)['profile:ben']).toBe(true);
    // A gray chip of one person alone shows them.
    await press(card, '.legend-chip[data-calendar="profile:maya"]');
    await onlyFromMenu(card, 'Maya');
    await press(card, '.legend-chip[data-calendar="profile:leo"]');
    expect(chips(card)['profile:leo']).toBe(true);
  });

  it('reads from its control, never a name, and says its state in its name', async () => {
    const { card } = await cafe();
    const control = $(card, '.legend-only')!;
    expect(control.getAttribute('aria-label')).toBe('Only, everyone shown');
    await press(card, '.legend-only-choice[data-only="profile:maya"]');
    expect(control.getAttribute('aria-label')).toBe(
      'Show all or change selection, only Maya shown',
    );
    expect(text($(card, '.legend-only-status'))).toBe('Only Maya shown.');
    expect(
      [...card.shadowRoot!.querySelectorAll('.legend-only-choice')].map((choice) => [
        text(choice.querySelector('.legend-only-name')),
        choice.getAttribute('aria-pressed'),
      ]),
    ).toEqual([
      ['Maya', 'true'],
      ['Leo', 'false'],
      ['Ben', 'false'],
      ['Café', 'false'],
      ['Not assigned', 'false'],
    ]);
    // The one shown, pressed again, shows everyone.
    await press(card, '.legend-only-choice[data-only="profile:maya"]');
    expect(control.getAttribute('aria-label')).toBe('Only, everyone shown');
    expect(text($(card, '.legend-only-status'))).toBe('Everyone shown.');
  });

  it('draws a line saying what it shows in the To-dos view, which draws no chips', async () => {
    const { card } = await cafe();
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-rail [data-at="all"]');
    expect($(card, '.legend-only-line')).toBeNull();
    await onlyFromMenu(card, 'Maya');
    expect(drawn(card)).toEqual(['Descale the machine', 'Prepare the party']);
    expect(text($(card, '.legend-only-pill-name'))).toBe('Only Maya');
    expect($(card, '.legend-only-clear')!.getAttribute('aria-label')).toBe('Show all');
  });

  it('is remembered on the device, and forgotten by Reset', async () => {
    const at = home();
    const toolbar = { show: true, legend: 'chips', reset: true };
    const { card } = await cafe({ toolbar }, at);
    await onlyFromMenu(card, 'Maya');
    const stored = JSON.parse(localStorage.getItem(VIEW_CHOICE_STORAGE_KEY)!);
    expect(Object.values(stored.choices)).toEqual([
      expect.objectContaining({ only: 'profile:maya' }),
    ]);
    card.remove();
    const again = await cafe({ toolbar }, at);
    expect(await titles(again.card)).toEqual(['Descale the machine', 'Prepare the party']);
    await press(again.card, '.reset-button');
    expect(await titles(again.card)).toHaveLength(JOBS.length + BENS.length);
    expect(localStorage.getItem(VIEW_CHOICE_STORAGE_KEY)).toBeNull();
  });

  it('starts over under a changed configuration, as the chips do', async () => {
    const at = home();
    const { card } = await cafe({}, at);
    await onlyFromMenu(card, 'Maya');
    card.remove();
    const edited = await cafe({ title: 'Café & Shop' }, at);
    expect(await titles(edited.card)).toHaveLength(JOBS.length + BENS.length);
  });

  it('is taken up by another card with the same configuration', async () => {
    const at = home();
    const first = await cafe({}, at);
    const changes: LegendChange[] = [];
    const listen = (ev: Event) => changes.push((ev as CustomEvent<LegendChange>).detail);
    window.addEventListener(LEGEND_CHANGED_EVENT, listen);
    const second = await cafe({}, at);
    await onlyFromMenu(first.card, 'Maya');
    window.removeEventListener(LEGEND_CHANGED_EVENT, listen);
    expect(changes[changes.length - 1]?.only).toBe('profile:maya');
    await settle([second.card]);
    expect(await titles(second.card)).toEqual(['Descale the machine', 'Prepare the party']);
  });

  it('shows everyone while the chip it shows is not drawn for this viewer', async () => {
    const at = home();
    const config = {
      ...LIST_CARD,
      ...CAFE,
      todo_lists: [
        { entity: CHORES, belongs_to: 'cafe', visibility: [{ condition: 'user', users: ['u'] }] },
        { entity: ERRANDS, belongs_to: 'ben' },
      ],
    };
    writeOnlyChoice(
      configFingerprint({ type: 'custom:calendar-card-pro', ...config }),
      'profile:cafe',
    );
    const card = await mount(config, at, JOBS, [], []);
    at.fake.push(ERRANDS, BENS);
    await settle([card]);
    // Café's one list is hidden from this viewer: no chip of Café's, so no Only of it.
    expect(chips(card)['profile:cafe']).toBeUndefined();
    expect((card as Hosted)._activeHiddenCalendars.size).toBe(0);
    expect(await titles(card)).toEqual(['Charge the drill']);
  });

  it('shows everyone while the card is being edited', async () => {
    const { card } = await cafe();
    await onlyFromMenu(card, 'Maya');
    (card as Card & { editMode: boolean }).editMode = true;
    await settle([card]);
    expect((card as Hosted)._activeHiddenCalendars.size).toBe(0);
  });

  it('is not offered on a card with one profile', async () => {
    const at = home();
    const alone = {
      ...LIST_CARD,
      entities: [],
      todo_lists: [],
      profiles: [{ id: 'home', calendars: [ANNA], todo_lists: [CHORES, ERRANDS] }],
    };
    const card = await mount(
      { ...alone, toolbar: { show: true, legend: 'chips' } },
      at,
      JOBS,
      [],
      [],
    );
    expect($(card, '.legend-chip')).not.toBeNull();
    expect($(card, '.legend-only')).toBeNull();
    card.setConfig({
      type: 'custom:calendar-card-pro',
      ...alone,
      toolbar: { show: true, legend: 'menu' },
    });
    await settle([card]);
    await press(card, '.legend-button');
    expect($(card, '.legend-menu-only')).toBeNull();
  });
});

describe('a card with lists alone and people', () => {
  it('draws the filter’s button, with Only on its rows', async () => {
    const at = home();
    const card = await mount(
      { ...LIST_CARD, ...CAFE, entities: [], toolbar: { show: true, legend: 'chips' } },
      at,
      JOBS,
      [],
      [],
    );
    at.fake.push(ERRANDS, BENS);
    await settle([card]);
    expect($(card, '.legend-button')).not.toBeNull();
    await press(card, '.todo-rail [data-at="all"]');
    await onlyFromMenu(card, 'Maya');
    expect(drawn(card)).toEqual(['Descale the machine', 'Prepare the party']);
  });
});

describe('the rule for a row', () => {
  const list = { id: CHORES, assigns: true } as Parameters<typeof rowShown>[0];
  const row = (assignees: string[]) =>
    ({ meta: { notes: null, assignees, newer: false } }) as unknown as Parameters<
      typeof rowShown
    >[1];

  it('shows a row while one of its assignees is on, or nobody is assigned', () => {
    const off = { off: new Set(['person.ben']) };
    expect(rowShown(list, row([]), off)).toBe(true);
    expect(rowShown(list, row(['person.ben']), off)).toBe(false);
    expect(rowShown(list, row(['person.ben', 'leo']), off)).toBe(true);
    // An assignee the card does not know is never off.
    expect(rowShown(list, row(['person.zoe']), off)).toBe(true);
  });

  it('reads no assignees on a list that does not assign here', () => {
    const quiet = { ...list, assigns: false } as Parameters<typeof rowShown>[0];
    expect(rowShown(quiet, row(['person.ben']), { off: new Set(['person.ben']) })).toBe(true);
  });

  it('under Only, shows a list of its own whole, and of others its person’s or nobody’s', () => {
    const maya = { off: new Set<string>(), only: { whole: new Set([ERRANDS]), assignedTo: 'm' } };
    expect(rowShown({ ...list, id: ERRANDS }, row(['b']), maya)).toBe(true);
    expect(rowShown(list, row(['m', 'b']), maya)).toBe(true);
    expect(rowShown(list, row(['b']), maya)).toBe(false);
    expect(rowShown(list, row([]), maya)).toBe(false);
    const nobody = { off: new Set<string>(), only: { whole: new Set<string>(), unassigned: true } };
    expect(rowShown(list, row([]), nobody)).toBe(true);
    expect(rowShown(list, row(['b']), nobody)).toBe(false);
  });
});

describe('Only’s device memory', () => {
  it('keeps Only beside the view and the hidden calendars, and forgets it alone', () => {
    const fingerprint = configFingerprint({ a: 1 });
    expect(writeOnlyChoice(fingerprint, ONLY_UNASSIGNED)).toBe(true);
    expect(readOnlyChoice(fingerprint)).toBe(ONLY_UNASSIGNED);
    expect(writeOnlyChoice(fingerprint, undefined)).toBe(true);
    expect(readOnlyChoice(fingerprint)).toBeUndefined();
    expect(localStorage.getItem(VIEW_CHOICE_STORAGE_KEY)).toBeNull();
  });
});
