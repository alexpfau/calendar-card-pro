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
      'identity:maya',
      'identity:leo',
      'identity:ben',
      'identity:cafe',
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
    for (const where of ['.legend-chip[data-calendar="identity:%"] .legend-chip-face']) {
      expect(['maya', 'ben', 'leo'].map((who) => faceOf(where.replace('%', who)))).toEqual([
        '/api/image/maya.png',
        'mdi:coffee',
        'L',
      ]);
    }
  });

  it('gives none where the card assigns nothing', async () => {
    const { card } = await cafe({ todos: { sidebar_min_rows: 2, assignees: false } });
    expect(Object.keys(chips(card))).toEqual(['identity:ben', 'identity:cafe']);
  });

  it('hides a to-do once every one of its assignees is off, and their own list with them', async () => {
    const { card } = await cafe();
    await press(card, '.legend-chip[data-calendar="identity:ben"]');
    // Ben's own list goes; Prepare the party has Maya too, and nobody has Restock the shelf.
    expect(await titles(card)).toEqual([
      'Descale the machine',
      'Prepare the party',
      'Count the till',
      'Restock the shelf',
    ]);
    await press(card, '.legend-chip[data-calendar="identity:maya"]');
    expect(await titles(card)).toEqual(['Count the till', 'Restock the shelf']);
  });

  it('hides a shared space’s whole list with its chip, assigned to-dos included', async () => {
    const { card } = await cafe();
    await press(card, '.legend-chip[data-calendar="identity:cafe"]');
    expect(await titles(card)).toEqual(['Charge the drill']);
  });

  it('hides the to-dos of a person whose chip holds lists alone, once it is off', async () => {
    const { card } = await cafe({ entities: [ANNA] });
    expect(chips(card)['identity:ben']).toBe(true);
    await press(card, '.legend-chip[data-calendar="identity:ben"]');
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
      await press(card, `.legend-chip[data-calendar="identity:${who}"]`);
    }
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-rail [data-at="all"]');
    expect(drawn(card)).toEqual([]);
    await press(card, '.todo-sb-hidden .todo-button');
    expect(drawn(card)).toHaveLength(5);
  });

  it('keeps a person used twice shown while either of their chips is on', async () => {
    const identities = [
      ...CAFE.identities,
      { id: 'maya_work', kind: 'person', name: 'Maya · Work', person: 'person.maya' },
    ];
    const { card } = await cafe({ identities });
    await press(card, '.legend-chip[data-calendar="identity:maya"]');
    expect(await titles(card)).toContain('Descale the machine');
    await press(card, '.legend-chip[data-calendar="identity:maya_work"]');
    expect(await titles(card)).not.toContain('Descale the machine');
  });
});

describe('Only', () => {
  it('shows a person’s own and every to-do assigned to them, and hides the rest', async () => {
    const { card } = await cafe();
    await onlyFromMenu(card, 'Maya');
    expect(await titles(card)).toEqual(['Descale the machine', 'Prepare the party']);
    expect(chips(card)).toEqual({
      'identity:maya': true,
      'identity:leo': false,
      'identity:ben': false,
      'identity:cafe': false,
    });
    // Ben's calendar hides with everything else that is not Maya's.
    expect((card as Hosted)._activeHiddenCalendars.has('identity:ben')).toBe(true);
  });

  it('shows a person with sources everything of theirs, and their to-dos elsewhere', async () => {
    const { card } = await cafe();
    await onlyFromMenu(card, 'Ben');
    expect(await titles(card)).toEqual(['Order oat milk', 'Prepare the party', 'Charge the drill']);
    expect((card as Hosted)._activeHiddenCalendars.has('identity:ben')).toBe(false);
  });

  it('shows the to-dos nobody took under Not assigned, and nothing of anyone’s own', async () => {
    const { card } = await cafe();
    await onlyFromMenu(card, 'Not assigned');
    expect(await titles(card)).toEqual(['Restock the shelf']);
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
    expect(await titles(card)).toEqual(['Restock the shelf', 'Water the fern']);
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

  it('leaves the chips’ own choices alone, and brings them back once pressed again', async () => {
    const { card } = await cafe();
    await press(card, '.legend-chip[data-calendar="identity:leo"]');
    await onlyFromMenu(card, 'Maya');
    await onlyFromMenu(card, 'Maya');
    expect(chips(card)).toEqual({
      'identity:maya': true,
      'identity:leo': false,
      'identity:ben': true,
      'identity:cafe': true,
    });
  });

  it('turns a chip pressed under it from what it showed, the others coming back as they were', async () => {
    const { card } = await cafe();
    await onlyFromMenu(card, 'Maya');
    await press(card, '.legend-chip[data-calendar="identity:ben"]');
    expect($(card, '.legend-only-line')).toBeNull();
    expect(chips(card)).toEqual({
      'identity:maya': true,
      'identity:leo': true,
      'identity:ben': true,
      'identity:cafe': true,
    });
    await onlyFromMenu(card, 'Maya');
    await press(card, '.legend-chip[data-calendar="identity:maya"]');
    expect(chips(card)['identity:maya']).toBe(false);
    expect(chips(card)['identity:ben']).toBe(true);
    // A gray chip of one person alone shows them.
    await press(card, '.legend-chip[data-calendar="identity:maya"]');
    await onlyFromMenu(card, 'Maya');
    await press(card, '.legend-chip[data-calendar="identity:leo"]');
    expect(chips(card)['identity:leo']).toBe(true);
  });

  it('is chosen in the filter’s menu, each row’s Only saying whether it is shown', async () => {
    const { card } = await cafe();
    // No control of its own on the strip; the filter's button is drawn wherever Only exists.
    expect($(card, '.legend-only-control')).toBeNull();
    expect($(card, '.legend-button')).not.toBeNull();
    await onlyFromMenu(card, 'Maya');
    expect(text($(card, '.legend-only-status'))).toBe('Only Maya shown.');
    expect(
      [...card.shadowRoot!.querySelectorAll('.legend-menu-only')].map((button) => [
        button.getAttribute('aria-label'),
        button.getAttribute('aria-pressed'),
      ]),
    ).toEqual([
      ['Show only Maya', 'true'],
      ['Show only Leo', 'false'],
      ['Show only Ben', 'false'],
      ['Show only Café', 'false'],
      ['Show only Not assigned', 'false'],
    ]);
    // The one shown, pressed again, shows everyone.
    await onlyFromMenu(card, 'Maya');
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
      expect.objectContaining({ only: 'identity:maya' }),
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
    expect(changes[changes.length - 1]?.only).toBe('identity:maya');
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
      'identity:maya',
    );
    const card = await mount(config, at, JOBS, [], []);
    at.fake.push(ERRANDS, BENS);
    await settle([card]);
    // Maya holds nothing, and no list this viewer sees takes assignees: no chip of hers, no Only.
    expect(chips(card)['identity:maya']).toBeUndefined();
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

  it('is not offered on a card without people or shared spaces', async () => {
    const at = home();
    const card = await mount(
      { ...LIST_CARD, toolbar: { show: true, legend: 'chips' } },
      at,
      JOBS,
      [],
      [],
    );
    expect($(card, '.legend-chip')).not.toBeNull();
    expect($(card, '.legend-only')).toBeNull();
    card.setConfig({
      type: 'custom:calendar-card-pro',
      entities: [ANNA],
      ...LIST_CARD,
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

describe('one Only table on every surface (DESIGN A4)', () => {
  const day = { due: '2026-11-20' };
  /** On Chores, Café's list, and Errands, Ben's own: each assigned, or not, as its title says. */
  const CHORES_DAY = [
    pushed('cm', 'Chores for Maya', { ...day, description: line('person.maya') }),
    pushed('cb', 'Chores for Ben', { ...day, description: line('person.ben') }),
    pushed('cn', 'Chores for nobody', day),
    pushed('cz', 'Chores for a stranger', { ...day, description: line('person.zoe') }),
  ];
  const ERRANDS_DAY = [
    pushed('en', 'Errand for nobody', day),
    pushed('em', 'Errand for Maya', { ...day, description: line('person.maya') }),
    pushed('eb', 'Errand for Ben', { ...day, description: line('person.ben') }),
  ];

  /** The to-dos each surface draws, by title, sorted: the To-dos view, the sidebar, List's days. */
  async function surfaces(card: Card) {
    // A title's words alone: a calendar day draws an assignee's face inside it.
    const read = (selector: string) =>
      [...card.shadowRoot!.querySelectorAll(selector)]
        .map((each) => {
          const words = each.cloneNode(true) as Element;
          words.querySelectorAll('.todo-faces, .todo-priority').forEach((face) => face.remove());
          return text(words);
        })
        .sort();
    const days = read('.todo-cell[data-key] .todo-title');
    const sidebar = read('.todo-sb .todo-row[data-key] .todo-title');
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-rail [data-at="all"]');
    const view = drawn(card).sort();
    await press(card, '[data-view="list"]');
    return { days, sidebar, view };
  }

  async function table(only: string) {
    const at = home();
    const card = await mount({ ...LIST_CARD, ...CAFE }, at, CHORES_DAY, [], []);
    at.fake.push(ERRANDS, ERRANDS_DAY);
    await settle([card]);
    await onlyFromMenu(card, only);
    return surfaces(card);
  }

  it('Only Ben: his to-dos anywhere, and his own list’s untouched ones, never one given away', async () => {
    const expected = ['Chores for Ben', 'Errand for Ben', 'Errand for nobody'];
    const { days, sidebar, view } = await table('Ben');
    expect(view).toEqual(expected);
    expect(sidebar).toEqual(expected);
    expect(days).toEqual(expected);
  });

  // Until the card reads every profile's list as one that hands its to-dos out (lane Q1), it hides
  // Ben's own list under Not assigned whole. TODO(Q3): drop `.fails` once Q1 is merged in.
  it.fails('Only Not assigned: every to-do no profile has, a stranger’s included', async () => {
    const expected = ['Chores for a stranger', 'Chores for nobody', 'Errand for nobody'];
    const { days, sidebar, view } = await table('Not assigned');
    expect(view).toEqual(expected);
    expect(sidebar).toEqual(expected);
    expect(days).toEqual(expected);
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

  it('under Only, shows its person’s to-dos anywhere, and its own lists’ untouched ones (A4)', () => {
    const maya = { off: new Set<string>(), only: { whole: new Set([ERRANDS]), assignedTo: 'm' } };
    const errands = { ...list, id: ERRANDS };
    // On Maya's own list: hers, and those nobody is assigned; never one given to Ben.
    expect(rowShown(errands, row([]), maya)).toBe(true);
    expect(rowShown(errands, row(['m']), maya)).toBe(true);
    expect(rowShown(errands, row(['b']), maya)).toBe(false);
    // On another list: hers alone.
    expect(rowShown(list, row(['m', 'b']), maya)).toBe(true);
    expect(rowShown(list, row(['b']), maya)).toBe(false);
    expect(rowShown(list, row([]), maya)).toBe(false);
    const nobody = { off: new Set<string>(), only: { whole: new Set<string>(), unassigned: true } };
    expect(rowShown(list, row([]), nobody)).toBe(true);
    expect(rowShown(errands, row([]), nobody)).toBe(true);
    expect(rowShown(list, row(['b']), nobody)).toBe(false);
  });

  it('reads only the tokens the roster recognizes, an unknown one as nobody (A4)', () => {
    const roster = {
      people: [
        { token: 'm', profile: 'm', name: 'Maya' },
        { token: 'b', profile: 'b', name: 'Ben' },
      ],
      takesAssignees: () => true,
    };
    const maya = { off: new Set<string>(), only: { whole: new Set([ERRANDS]), assignedTo: 'm' } };
    const nobody = { off: new Set<string>(), only: { whole: new Set<string>(), unassigned: true } };
    const errands = { ...list, id: ERRANDS };
    // Unknown only: reads as not assigned, so under its own list's profile and Not assigned.
    expect(rowShown(errands, row(['zoe']), maya, roster)).toBe(true);
    expect(rowShown(list, row(['zoe']), maya, roster)).toBe(false);
    expect(rowShown(list, row(['zoe']), nobody, roster)).toBe(true);
    expect(rowShown(list, row(['zoe', 'b']), nobody, roster)).toBe(false);
    // A list that keeps no notes, or doesn't assign: every to-do reads as not assigned.
    const quiet = { ...errands, assigns: false };
    expect(rowShown(quiet, row(['b']), maya, roster)).toBe(true);
    expect(rowShown({ ...list, assigns: false }, row(['m']), maya, roster)).toBe(false);
    expect(rowShown({ ...list, assigns: false }, row(['m']), nobody, roster)).toBe(true);
    // Chips: an unknown assignee never hides a row.
    expect(rowShown(list, row(['zoe']), { off: new Set(['m', 'b']) }, roster)).toBe(true);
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
