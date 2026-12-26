/**
 * Per-to-do filtering and the filter's Only (backlog item 823), on a real card with `todos.js` in.
 *
 * A to-do shows when its list's chip is on and nobody is assigned it, or one of its assignees'
 * chips is on; a shared space's chip off hides its whole list. Only is a selection of its own:
 * one chip's calendars and lists, and a person's to-dos on every other list, or the to-dos nobody
 * took, with the chips' own choices left as they were. Only Home Assistant is a fake.
 */

import { render } from 'lit';
import { describe, expect, it, vi } from 'vitest';

import {
  CHOICES_KEY,
  choiceKey,
  readOnly,
  storedChoices,
  writeOnly,
} from './helpers/device-choice';
import { pushed } from './helpers/todo-fakes';
import {
  $,
  ANNA,
  CHORES,
  type Card,
  ERRANDS,
  LIST_CARD,
  SHOPPING,
  home,
  mount,
  text,
  useMoveCard,
} from './helpers/todo-move-card';
import { deliverWidth, settle } from './helpers/zero-impact';
import * as Constants from '../src/config/constants';
import type { DayPanelParams } from '../src/rendering/day-panel';
import { LEGEND_CHANGED_EVENT, type LegendChange } from '../src/rendering/legend';
import { rowShown } from '../src/todos/session';
import { ONLY_UNASSIGNED, configFingerprint } from '../src/utils/view-choice';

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
  config_version: 7,
  entities: undefined,
  profiles: [
    { id: 'maya', name: 'Maya', person: 'person.maya' },
    { id: 'ben', name: 'Ben', person: 'person.ben', calendars: [ANNA], todo_lists: [ERRANDS] },
    { id: 'leo', name: 'Leo' },
    { id: 'cafe', name: 'Café', color: '#8d6e63', todo_lists: [CHORES] },
  ],
  todo_lists: undefined,
  toolbar: { show: true, legend: 'chips' },
};

type Hosted = Card & {
  _todoHost: { hiddenLists(): ReadonlyArray<string> };
  _calendarFilter: { activeHiddenCalendars: ReadonlySet<string> };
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
  await press(card, '[data-view="agenda"]');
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
  it('gives a person who holds nothing a chip of their own, in the order written', async () => {
    const { card } = await cafe();
    expect(Object.keys(chips(card))).toEqual([
      'profile:maya',
      'profile:ben',
      'profile:leo',
      'profile:cafe',
    ]);
  });

  it('draws the look of a person who holds nothing on her chip', async () => {
    const at = home();
    Object.assign(at.hass.states, {
      'person.maya': {
        entity_id: 'person.maya',
        state: 'home',
        attributes: { friendly_name: 'Maya', entity_picture: '/api/image/maya.png' },
        last_changed: '2026-11-20T08:00:00Z',
      },
    });
    const profiles = CAFE.profiles.map((profile) =>
      profile.id === 'ben' ? { ...profile, person: undefined, avatar: 'mdi:coffee' } : profile,
    );
    const { card } = await cafe({ profiles }, at);
    const faceOf = (selector: string) => {
      const face = $(card, selector)!;
      return (
        face.querySelector('img')?.getAttribute('src') ??
        face.querySelector('ha-icon')?.getAttribute('icon') ??
        text(face.querySelector('.ccp-avatar-letters'))
      );
    };
    const chipFace = (who: string) =>
      faceOf(`.legend-chip[data-calendar="profile:${who}"] .legend-chip-face`);
    expect(['maya', 'ben', 'leo'].map(chipFace)).toEqual([
      '/api/image/maya.png',
      'mdi:coffee',
      'L',
    ]);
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

  it('reads an older person token as the first profile linking her, never the second (A1)', async () => {
    const profiles = [
      ...CAFE.profiles,
      { id: 'maya_work', name: 'Maya · Work', person: 'person.maya' },
    ];
    const { card } = await cafe({ profiles });
    // `person.maya` is Maya's, the first profile linking her: Maya · Work's chip keeps nothing of it.
    await press(card, '.legend-chip[data-calendar="profile:maya"]');
    expect(await titles(card)).not.toContain('Descale the machine');
    await press(card, '.legend-chip[data-calendar="profile:maya"]');
    await press(card, '.legend-chip[data-calendar="profile:maya_work"]');
    expect(await titles(card)).toContain('Descale the machine');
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
    expect((card as Hosted)._calendarFilter.activeHiddenCalendars.has('profile:ben')).toBe(true);
  });

  it('shows a person with sources everything of theirs, and their to-dos elsewhere', async () => {
    const { card } = await cafe();
    await onlyFromMenu(card, 'Ben');
    expect(await titles(card)).toEqual(['Charge the drill', 'Order oat milk', 'Prepare the party']);
    expect((card as Hosted)._calendarFilter.activeHiddenCalendars.has('profile:ben')).toBe(false);
  });

  it('shows the to-dos nobody took under Not assigned, on every list, a profile’s own too (A4)', async () => {
    const { card } = await cafe();
    await onlyFromMenu(card, 'Not assigned');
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

  it('shows a shared profile’s untouched to-dos, never those given to someone (A4)', async () => {
    const { card } = await cafe();
    await onlyFromMenu(card, 'Café');
    expect(await titles(card)).toEqual(['Restock the shelf']);
  });

  it('leaves the chips’ own choices alone, and brings them back once pressed again', async () => {
    const { card } = await cafe();
    await press(card, '.legend-chip[data-calendar="profile:leo"]');
    await onlyFromMenu(card, 'Maya');
    await onlyFromMenu(card, 'Maya');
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

  it('is chosen in the filter’s menu, each row’s Only saying whether it is shown', async () => {
    const { card } = await cafe();
    // No control of its own on the strip; the filter's button is drawn wherever Only exists.
    expect($(card, '.legend-only-control')).toBeNull();
    expect($(card, '.legend-button')).not.toBeNull();
    await onlyFromMenu(card, 'Maya');
    expect(text($(card, '.legend-menu-status'))).toBe('Only Maya shown.');
    expect(
      [...card.shadowRoot!.querySelectorAll('.legend-menu-only')].map((button) => [
        button.getAttribute('aria-label'),
        button.getAttribute('aria-pressed'),
      ]),
    ).toEqual([
      ['Show only Maya', 'true'],
      ['Show only Ben', 'false'],
      ['Show only Leo', 'false'],
      ['Show only Café', 'false'],
      ['Show only Not assigned', 'false'],
    ]);
    // The one shown, pressed again, shows everyone.
    await onlyFromMenu(card, 'Maya');
    expect(text($(card, '.legend-menu-status'))).toBe('Everyone shown.');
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
    // Show all ends Only: the line goes, and every to-do is drawn again.
    await press(card, '.legend-only-clear');
    expect($(card, '.legend-only-line')).toBeNull();
    expect(drawn(card).length).toBeGreaterThan(2);
    expect(drawn(card)).toEqual(
      expect.arrayContaining(['Descale the machine', 'Prepare the party']),
    );
  });

  it('is remembered on the device, and forgotten by Reset', async () => {
    const at = home();
    const toolbar = { show: true, legend: 'chips', reset: true };
    const { card } = await cafe({ toolbar }, at);
    await onlyFromMenu(card, 'Maya');
    expect(storedChoices()).toEqual([expect.objectContaining({ only: 'profile:maya' })]);
    card.remove();
    const again = await cafe({ toolbar }, at);
    expect(await titles(again.card)).toEqual(['Descale the machine', 'Prepare the party']);
    await press(again.card, '.reset-button');
    expect(await titles(again.card)).toHaveLength(JOBS.length + BENS.length);
    expect(storedChoices().some((choices) => 'only' in choices)).toBe(false);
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
      profiles: CAFE.profiles.map((profile) =>
        profile.id === 'cafe'
          ? { ...profile, visibility: [{ condition: 'user', users: ['u'] }] }
          : profile,
      ),
    };
    writeOnly(choiceKey({ type: 'custom:calendar-card-pro', ...config }), 'profile:cafe');
    const card = await mount(config, at, JOBS, [], []);
    at.fake.push(ERRANDS, BENS);
    await settle([card]);
    // Café's conditions hide it from this viewer: no chip of its own, and Only shows everyone.
    expect(chips(card)['profile:cafe']).toBeUndefined();
    expect((card as Hosted)._calendarFilter.activeHiddenCalendars.size).toBe(0);
    expect(await titles(card)).toEqual(['Charge the drill']);
  });

  it('shows everyone while the card is being edited', async () => {
    const { card } = await cafe();
    await onlyFromMenu(card, 'Maya');
    (card as Card & { editMode: boolean }).editMode = true;
    await settle([card]);
    expect((card as Hosted)._calendarFilter.activeHiddenCalendars.size).toBe(0);
  });

  it('is offered on a card of calendars alone, its button beside chips that fit (782)', async () => {
    const at = home();
    const card = await mount(
      {
        type: 'custom:calendar-card-pro',
        entities: [
          ANNA,
          { entity: 'calendar.ben', name: 'Ben' },
          { entity: 'calendar.leo', name: 'Leo' },
        ],
        todo_lists: undefined,
        toolbar: { show: true, legend: 'chips' },
      },
      at,
    );
    expect(Object.values(chips(card))).toEqual([true, true, true]);
    await press(card, '.legend-chip[data-calendar="profile:leo"]');
    await press(card, '.legend-button');
    // No Not assigned: nothing here is assigned.
    expect(
      [...card.shadowRoot!.querySelectorAll('.legend-menu-only')].map((button) =>
        button.getAttribute('aria-label'),
      ),
    ).toEqual(['Show only Anna', 'Show only Ben', 'Show only Leo']);
    await onlyFromMenu(card, 'Ben');
    expect(Object.values(chips(card))).toEqual([false, true, false]);
    // Pressed again, it brings back what was hidden before it.
    await onlyFromMenu(card, 'Ben');
    expect(Object.values(chips(card))).toEqual([true, true, false]);
  });

  it('draws its button beside chips only where it saves a press, on a card without lists (782)', async () => {
    const at = home();
    const card = (profiles: unknown[], legend = 'chips') =>
      mount(
        {
          type: 'custom:calendar-card-pro',
          config_version: 7,
          profiles,
          entities: undefined,
          todo_lists: undefined,
          toolbar: { show: true, legend },
        },
        at,
      );
    const anna = { id: 'anna', name: 'Anna', calendars: [ANNA] };
    const ben = { id: 'ben', name: 'Ben', calendars: ['calendar.ben'] };
    const leo = { id: 'leo', name: 'Leo', calendars: ['calendar.leo'] };
    // With two chips, a press on the other shows one alone.
    const two = await card([anna, ben]);
    expect(Object.keys(chips(two))).toHaveLength(2);
    expect($(two, '.legend-button')).toBeNull();
    // Leo holds nothing, so Only has nobody to leave out.
    const both = { ...anna, calendars: [ANNA, 'calendar.ben'] };
    const empty = await card([both, { id: 'leo', name: 'Leo' }], 'menu');
    expect($(empty, '.legend-button')).not.toBeNull();
    expect($(empty, '.legend-menu-only')).toBeNull();
    expect($(await card([anna, ben], 'menu'), '.legend-menu-only')).not.toBeNull();
    const three = await card([anna, ben, leo]);
    expect($(three, '.legend-button')).not.toBeNull();
    // The chips show who is hidden, so the button beside them says it without a dot.
    await press(three, '.legend-chip[data-calendar="profile:ben"]');
    const button = $(three, '.legend-button')!;
    expect(button.classList).not.toContain('filtered');
    expect(button.getAttribute('aria-label')).toMatch(/\. Hidden: Ben$/);
    expect(button.title).toMatch(/\. Hidden: Ben$/);
    // A name is taken as it is written, whatever a replacement would make of it.
    const odd = await card([{ ...anna, name: 'A$&B' }, ben, leo], 'menu');
    await onlyFromMenu(odd, 'A$&B');
    expect(text($(odd, '.legend-only-pill-name')!)).toBe('Only A$&B');
  });

  it('says who is really shown once it is left, where a closed menu cannot hide it (782)', async () => {
    const { card } = await cafe();
    const said = () => {
      const status = $(card, '.legend-status')!;
      expect(status.closest('dialog')).toBeNull();
      expect(status.getAttribute('role')).toBe('status');
      return text(status);
    };
    await press(card, '.legend-chip[data-calendar="profile:leo"]');
    expect(said()).toBe('Hidden: Leo');
    await onlyFromMenu(card, 'Maya');
    expect(said()).toBe('Only Maya shown.');
    await onlyFromMenu(card, 'Maya');
    expect(said()).toBe('Hidden: Leo');
    // Left by a chip, whose own state says nothing of the others that come back with it.
    await onlyFromMenu(card, 'Maya');
    await press(card, '.legend-chip[data-calendar="profile:leo"]');
    expect(said()).toBe('Everyone shown.');
    await onlyFromMenu(card, 'Maya');
    await press(card, '[data-action="show-all"]');
    expect(said()).toBe('Everyone shown.');
  });

  it('hides a profile left out of the filter while it shows another, and marks the button (782)', async () => {
    const at = home();
    const card = await mount(
      {
        type: 'custom:calendar-card-pro',
        config_version: 7,
        profiles: [
          { id: 'anna', name: 'Anna', calendars: [ANNA] },
          { id: 'ben', name: 'Ben', calendars: ['calendar.ben'] },
          { id: 'trips', name: 'Trips', show_in_legend: false, calendars: ['calendar.leo'] },
        ],
        entities: undefined,
        todo_lists: undefined,
        toolbar: { show: true, legend: 'menu' },
      },
      at,
    );
    const hidden = () => [...(card as Hosted)._calendarFilter.activeHiddenCalendars];
    const button = () => $(card, '.legend-button')!;
    expect(hidden()).toEqual([]);
    expect(button().classList).not.toContain('filtered');
    await onlyFromMenu(card, 'Anna');
    expect(hidden()).toEqual(['profile:ben', 'profile:trips']);
    expect(button().classList).toContain('filtered');
    expect(button().getAttribute('aria-label')).toMatch(/\. Only Anna$/);
    // Show all has a profile to bring back that the menu does not list.
    const showAll = $(card, '[data-action="show-all"]')!;
    expect(showAll.hasAttribute('aria-disabled')).toBe(false);
    showAll.click();
    await settle([card]);
    expect(hidden()).toEqual([]);
    expect(button().classList).not.toContain('filtered');
  });

  it('is offered on a card of two plain lists, and a choice left on the device counts', async () => {
    // Each profile one list and no one else: what an older card of lists upgrades to.
    const at = home();
    const plain = { entities: [], todo_lists: [CHORES, ERRANDS], toolbar: { show: true } };
    const rows = (card: Card) => card.shadowRoot!.querySelectorAll('.todo-row[data-key]').length;
    const first = await mount(plain, at, JOBS, [], []);
    at.fake.push(ERRANDS, BENS);
    await settle([first]);
    const all = rows(first);
    expect(all).toBeGreaterThan(0);
    expect($(first, '.legend-button')).not.toBeNull();
    expect($(first, '.legend-chip')).toBeNull();
    first.remove();

    const profiles = (first as unknown as { config: { _profiles: { profiles: { id: string }[] } } })
      .config._profiles.profiles;
    const only = `profile:${profiles[0].id}`;
    expect(writeOnly(choiceKey({ type: 'custom:calendar-card-pro', ...plain }), only)).toBe(true);
    const again = await mount(plain, at, JOBS, [], []);
    at.fake.push(ERRANDS, BENS);
    await settle([again]);
    expect(
      (again as unknown as { _calendarFilter: { onlyActive: string | null } })._calendarFilter
        .onlyActive,
    ).toBe(only);
    expect(rows(again)).toBeLessThan(all);
    expect(rows(again)).toBeGreaterThan(0);
  });

  it('is not offered on a card with lists and one profile, Only being that profile', async () => {
    const { card } = await cafe({
      profiles: [{ id: 'ben', name: 'Ben', calendars: [ANNA], todo_lists: [ERRANDS, CHORES] }],
      toolbar: { show: true, legend: 'menu' },
    });
    await press(card, '.legend-button');
    expect($(card, '.legend-menu-only')).toBeNull();
    expect($(card, '.legend-menu-unassigned')).toBeNull();
  });
});

describe('a card with lists alone and people', () => {
  it('draws the filter’s button, with Only on its rows', async () => {
    const at = home();
    const card = await mount(
      {
        ...LIST_CARD,
        ...CAFE,
        profiles: CAFE.profiles.map(({ calendars: _calendars, ...profile }) => profile),
        toolbar: { show: true, legend: 'chips' },
      },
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
    // A title's words alone: a calendar day draws an assignee's face, or its list's avatar where
    // nobody is assigned, inside it.
    const read = (selector: string) =>
      [...card.shadowRoot!.querySelectorAll(selector)]
        .map((each) => {
          const words = each.cloneNode(true) as Element;
          words
            .querySelectorAll('.todo-faces, .todo-priority, .ccp-avatar')
            .forEach((face) => face.remove());
          return text(words);
        })
        .sort();
    const days = read('.todo-cell[data-key] .todo-title');
    const sidebar = read('.todo-sb .todo-row[data-key] .todo-title');
    await press(card, '[data-view="todos"]');
    await press(card, '.todo-rail [data-at="all"]');
    const view = drawn(card).sort();
    await press(card, '[data-view="agenda"]');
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

  it('Only Not assigned: every to-do no profile has, a stranger’s included', async () => {
    const expected = ['Chores for a stranger', 'Chores for nobody', 'Errand for nobody'];
    const { days, sidebar, view } = await table('Not assigned');
    expect(view).toEqual(expected);
    expect(sidebar).toEqual(expected);
    expect(days).toEqual(expected);
  });
});

describe('a list that keeps no notes under Only (DESIGN A4)', () => {
  // Shopping keeps no notes: its to-dos are nobody's, and so its own profile's, Maya's.
  const profiles = CAFE.profiles.map((profile) =>
    profile.id === 'maya' ? { ...profile, todo_lists: [SHOPPING] } : profile,
  );
  const OAT = pushed('s1', 'Oat milk');

  async function under(only: string) {
    const at = home();
    const card = await mount({ ...LIST_CARD, ...CAFE, profiles }, at, JOBS, [], [OAT]);
    at.fake.push(ERRANDS, BENS);
    await settle([card]);
    await onlyFromMenu(card, only);
    return titles(card);
  }

  it('shows its to-dos under its own profile and under Not assigned, never under another', async () => {
    expect(await under('Maya')).toEqual(['Oat milk', 'Descale the machine', 'Prepare the party']);
    document.body.replaceChildren();
    expect(await under('Ben')).not.toContain('Oat milk');
    document.body.replaceChildren();
    expect(await under('Not assigned')).toContain('Oat milk');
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
    expect(writeOnly(fingerprint, ONLY_UNASSIGNED)).toBe(true);
    expect(readOnly(fingerprint)).toBe(ONLY_UNASSIGNED);
    expect(writeOnly(fingerprint, undefined)).toBe(true);
    expect(readOnly(fingerprint)).toBeUndefined();
    expect(localStorage.getItem(CHOICES_KEY)).toBeNull();
  });
});

describe('Only beside a calendar that failed (backlog item 863)', () => {
  /**
   * Leo's calendar fails; Ben's answers with an event today; Chores holds a to-do nobody took,
   * due today or on `on`, assigned to `who` where it names someone.
   */
  async function failing(on = '2026-11-20', who?: string) {
    const at = home();
    const lunch = {
      summary: 'Supplier lunch',
      start: { dateTime: '2026-11-20T12:00:00Z' },
      end: { dateTime: '2026-11-20T13:00:00Z' },
    };
    at.hass = {
      ...at.hass,
      callApi: (_method: string, path: string) =>
        path.startsWith('calendars/calendar.leo')
          ? Promise.reject(new Error('Internal Server Error'))
          : Promise.resolve([lunch]),
    } as typeof at.hass;
    const profiles = CAFE.profiles.map((profile) =>
      profile.id === 'leo' ? { ...profile, calendars: ['calendar.leo'] } : profile,
    );
    const due = pushed('d1', 'Sweep the terrace', {
      due: on,
      ...(who ? { description: line(who) } : {}),
    });
    const card = await mount({ ...LIST_CARD, ...CAFE, profiles }, at, [...JOBS, due], [], []);
    at.fake.push(ERRANDS, BENS);
    await settle([card]);
    return card;
  }

  const days = (card: Card) => text($(card, '.content-container'));
  const notice = (card: Card) => text($(card, '.fetch-error'));

  it('keeps the days and their to-dos where Only hides every calendar', async () => {
    const card = await failing();
    await onlyFromMenu(card, 'Not assigned');
    expect(notice(card)).toContain('calendar.leo');
    expect(days(card)).toContain('Sweep the terrace');
  });

  it('keeps them where Only hides the calendar that answered', async () => {
    const card = await failing();
    await onlyFromMenu(card, 'Café');
    expect(notice(card)).toContain('calendar.leo');
    expect(days(card)).toContain('Sweep the terrace');
  });

  it('keeps them where Only shows a person whose own calendar failed', async () => {
    const card = await failing('2026-11-20', 'leo');
    await onlyFromMenu(card, 'Leo');
    expect(notice(card)).toContain('calendar.leo');
    expect(days(card)).toContain('Sweep the terrace');
  });

  it('says the filter hides every calendar, beside the notice, where the days drawn hold no to-do', async () => {
    const card = await failing('2027-01-15');
    await onlyFromMenu(card, 'Not assigned');
    expect(notice(card)).toContain('calendar.leo');
    // Only Not assigned hides every calendar, so the days are empty because of the filter.
    expect($(card, '.content-container .calendars-hidden')).not.toBeNull();
  });

  it('says why in the Day Panel of a day that held an event, and nothing on one that held none (782)', async () => {
    const card = await failing('2026-11-22');
    await onlyFromMenu(card, 'Not assigned');
    let source: DayPanelParams['source'] | undefined;
    card.addEventListener('show-dialog', (event) => {
      source = (event as CustomEvent<{ dialogParams: DayPanelParams }>).detail.dialogParams.source;
    });
    const rows = (day: Date) => {
      (card as unknown as { _openDayPanel(day: Date, anchor: HTMLElement): void })._openDayPanel(
        day,
        $(card, '.legend-button')!,
      );
      const into = document.createElement('div');
      render(source!.rows(), into);
      return into;
    };
    // Friday the 20th holds the lunch of the calendar that answered.
    const emptied = rows(new Date(2026, 10, 20)).querySelector('.calendars-hidden');
    expect(text(emptied!.querySelector('p'))).toBe('Every calendar is hidden by the filter.');
    expect(rows(new Date(2026, 10, 21)).querySelector('.calendars-hidden')).toBeNull();
    // Its to-do is still shown, so the day is not empty.
    expect(rows(new Date(2026, 10, 22)).querySelector('.calendars-hidden')).toBeNull();
  });
});

describe('every calendar failed, beside lists that loaded', () => {
  /**
   * Ben's calendar and Leo's both fail; Chores holds a to-do nobody took, due on `on`. The card
   * draws `view` at `width`, with `config` beside the café's own.
   */
  async function allFailing(
    view: string,
    config: Record<string, unknown> = {},
    on = '2026-11-21',
    width = 1200,
  ) {
    const at = home();
    at.hass = {
      ...at.hass,
      callApi: () => Promise.reject(new Error('Internal Server Error')),
    } as typeof at.hass;
    const profiles = CAFE.profiles.map((profile) =>
      profile.id === 'leo' ? { ...profile, calendars: ['calendar.leo'] } : profile,
    );
    const due = pushed('d1', 'Sweep the terrace', { due: on });
    const card = await mount(
      { ...LIST_CARD, ...CAFE, profiles, view, ...config },
      at,
      [...JOBS, due],
      [],
      [],
    );
    at.fake.push(ERRANDS, BENS);
    await settle([card]);
    if (width !== 1200) {
      deliverWidth(card, width);
      vi.advanceTimersByTime(Constants.TIMING.WIDTH_SETTLE_DELAY);
      await settle([card]);
    }
    return card;
  }

  const days = (card: Card) => text($(card, '.content-container'));
  const notice = (card: Card) => text($(card, '.fetch-error'));

  it.each([
    ['list', {}],
    ['column', {}],
    ['grid', {}],
    ['month', {}],
    ['list', { lanes: true }],
    ['column', { lanes: true }],
    ['grid', { lanes: true }],
  ])(
    'draws the days holding to-dos in %s %j, the notice naming both calendars',
    async (view, config) => {
      const card = await allFailing(view, config);
      expect(notice(card)).toContain('calendar.leo');
      expect(notice(card)).toContain('Anna');
      expect(days(card)).toContain('Sweep the terrace');
      // Grid's lanes are slices of its hours, drawn only by the events in them.
      if (view !== 'grid') expect($(card, '.lane-header') !== null).toBe('lanes' in config);
    },
  );

  it('draws them in a narrow Month, its day marked and its Day List holding the to-do', async () => {
    const card = await allFailing('month', {}, '2026-11-21', 360);
    expect(notice(card)).toContain('calendar.leo');
    // November's page opens on Sunday the 1st, so a date's first cell is November's.
    const cells = [...card.shadowRoot!.querySelectorAll('.month-narrow .month-day')];
    const cell = (date: number) =>
      cells.find((each) => text(each.querySelector('.day')) === `${date}`)!;
    const marks = (date: number) => cell(date).querySelectorAll('.month-narrow-mark').length;
    expect([marks(20), marks(21)]).toEqual([0, 1]);
    // The test DOM measures no room for rows, so the Day List folds what it holds into "+N more".
    const list = () => [
      text($(card, '.month-day-list-name')),
      text($(card, '.month-day-list-rows')),
    ];
    expect(list()).toEqual(['Friday, November 20, 2026', '']);
    const target = cell(21);
    for (const type of ['pointerdown', 'pointerup']) {
      target.dispatchEvent(
        Object.assign(new Event(type, { bubbles: true, composed: true }), {
          pointerId: 1,
          button: 0,
          isPrimary: true,
          pointerType: 'touch',
          clientX: 10,
          clientY: 10,
        }),
      );
    }
    target.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await settle([card]);
    expect(list()).toEqual(['Saturday, November 21, 2026', '+1 more']);
  });

  it('draws them under Only Not Assigned and Only Café', async () => {
    const card = await allFailing('list');
    await onlyFromMenu(card, 'Not assigned');
    expect(notice(card)).toContain('calendar.leo');
    expect(days(card)).toContain('Sweep the terrace');
    await onlyFromMenu(card, 'Café');
    expect(notice(card)).toContain('calendar.leo');
    expect(days(card)).toContain('Sweep the terrace');
  });

  it('draws only the notice where the days drawn hold no to-do', async () => {
    const card = await allFailing('list', {}, '2027-01-15');
    expect(notice(card)).toContain('calendar.leo');
    expect($(card, '.content-container')!.children.length).toBe(0);
  });

  it('draws only the notice where Only hides every list holding a to-do on those days', async () => {
    const card = await allFailing('list');
    await onlyFromMenu(card, 'Leo');
    expect(notice(card)).toContain('calendar.leo');
    expect($(card, '.content-container')!.children.length).toBe(0);
  });
});
