/**
 * What a profile without a name of its own goes by where its conditions hide a calendar from the
 * viewer: the first calendar or list they see, never the hidden one, in every name, initial and
 * picture the card gives it. On a real card, `todos.js` in; only Home Assistant is a fake.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';

import { choiceAt } from './helpers/choice';
import { pushed } from './helpers/todo-fakes';
import {
  $,
  ANNA,
  CHORES,
  CHORE_ITEMS,
  type Card,
  SHOPPING,
  details,
  home,
  mount as mountCard,
  text,
  useMoveCard,
} from './helpers/todo-move-card';
import { settle } from './helpers/zero-impact';
import * as Loader from '../src/utils/todos-loader';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

useMoveCard();
beforeEach(() => localStorage.clear());

const SECRET = 'calendar.secret';
const SCHOOL = 'calendar.school';
const NAME = 'Quiet clinic';
/** Its name, its initials, its icon, its color and its id. */
const HIDDEN = /Quiet clinic|QC|mdi:secret|calendar\.secret|#123abc/;
const deny = [{ condition: 'user', users: ['mia'] }];

type Viewed = Card & {
  fitToWidth(width: number): void;
  _todoRoster(): { people: ReadonlyArray<{ token: string; name: string; avatar?: unknown }> };
};

const places = () => {
  const at = home();
  for (const [id, name] of [
    [SECRET, NAME],
    [SCHOOL, 'School'],
  ]) {
    Object.assign(at.hass.states, {
      [id]: {
        ...at.hass.states[ANNA],
        entity_id: id,
        attributes: { friendly_name: name, icon: `mdi:${id.split('.')[1]}` },
      },
    });
  }
  return at;
};

/** The card seen by someone else, as signing in as them would. */
const signIn = async (card: Card, id: string) => {
  card.hass = { ...card.hass, user: { id } } as typeof card.hass;
  await settle([card]);
};

/** Everything a card says of someone: its text, and its parts' names, tooltips, icons and colors. */
const said = (root: ParentNode): string =>
  [
    root.textContent ?? '',
    ...[...root.querySelectorAll('*')].flatMap((element) =>
      ['aria-label', 'title', 'alt', 'aria-description', 'icon', 'style'].map((name) =>
        element.getAttribute(name),
      ),
    ),
  ].join(' | ');

/** What the card last asked Home Assistant to show. */
let asked: { dialogTag: string; dialogParams: unknown } | undefined;

/** A card of an unnamed profile with two calendars and of Ben, opened at full size, where the first is hidden. */
async function fullSize(
  legend: 'menu' | 'chips',
  view = 'list',
  anna: Record<string, unknown> = {},
  at = places(),
  card: Record<string, unknown> = {},
): Promise<Viewed> {
  const opener = await mountCard(
    {
      title: 'Family',
      config_version: 7,
      view,
      entities: undefined,
      profiles: [
        { id: 'anna', calendars: [SECRET, ANNA], todo_lists: [CHORES], ...anna },
        { id: 'ben', name: 'Ben', calendars: [SCHOOL] },
      ],
      list: { lanes: 'entity' },
      column: { lanes: 'entity' },
      time_grid: { lanes: 'entity' },
      todos: { sidebar: 'open', sidebar_min_rows: 2 },
      toolbar: { show: true, legend },
      overlay: { entities: [{ entity: SECRET, visibility: deny }, ANNA, SCHOOL] },
      ...card,
    },
    at,
  );
  opener.addEventListener('show-dialog', (event) => {
    asked = (event as Event & { detail: typeof asked }).detail;
  });
  (opener as unknown as { _openOverlay(): void })._openOverlay();
  const dialog = document.createElement(asked!.dialogTag) as HTMLElement & {
    hass: unknown;
    showDialog(params: unknown): void;
  };
  dialog.hass = opener.hass;
  dialog.showDialog(asked!.dialogParams);
  document.body.append(dialog);
  await settle([dialog as unknown as Card, opener]);
  const full = dialog.shadowRoot!.querySelector('calendar-card-pro-dev') as unknown as Viewed;
  full.fitToWidth(1200);
  await settle([full]);
  await Promise.allSettled(vi.mocked(Loader.loadTodos).mock.results.map((result) => result.value));
  await settle([full]);
  at.fake.push(CHORES, CHORE_ITEMS);
  await settle([full]);
  return full;
}

describe('a profile named after a calendar this viewer does not see', () => {
  it.each(['menu', 'chips'] as const)(
    'goes by one they do, in the filter as %s',
    async (legend) => {
      const full = await fullSize(legend);
      expect(said(full.shadowRoot!)).not.toMatch(HIDDEN);
      expect(
        $(full, legend === 'menu' ? '.legend-menu-row' : '.legend-chip')!.textContent,
      ).toContain('Anna');

      // Someone who may see it reads the name it has always had, and back again.
      await signIn(full, 'mia');
      expect(said(full.shadowRoot!)).toContain(NAME);
      await signIn(full, 'anna');
      expect(said(full.shadowRoot!)).not.toMatch(HIDDEN);
    },
  );

  it.each(['list', 'column', 'grid'])(
    'goes by one they do in its lane, on its events and in the sidebar, in %s',
    async (view) => {
      const full = await fullSize('menu', view);
      expect($(full, '.todo-sidebar')).not.toBeNull();
      expect(said(full.shadowRoot!)).not.toMatch(HIDDEN);
      await signIn(full, 'mia');
      expect(said(full.shadowRoot!)).toContain(NAME);
    },
  );

  it('does not go by its id either, where the calendar has no name', async () => {
    const at = places();
    delete (at.hass.states[SECRET].attributes as Record<string, unknown>).friendly_name;
    const full = await fullSize('chips', 'column', {}, at);
    expect(said(full.shadowRoot!)).not.toMatch(HIDDEN);
    await signIn(full, 'mia');
    expect(said(full.shadowRoot!)).toContain(SECRET);
  });

  it('takes no color or icon from it, where the profile has a name of its own', async () => {
    const at = places();
    const registry = [
      { entity_id: SECRET, options: { calendar: { color: '#123abc' } } },
      { entity_id: ANNA, options: { calendar: { color: '#00aa55' } } },
    ];
    Object.assign(at.hass, { callWS: () => Promise.resolve(registry) });
    const look = { name: 'Anna', color: 'home-assistant', avatar: 'home-assistant' };
    const full = await fullSize('chips', 'column', look, at);
    await settle([full]);
    expect(said(full.shadowRoot!)).not.toMatch(HIDDEN);
    expect(said(full.shadowRoot!)).toContain('#00aa55');
    await signIn(full, 'mia');
    expect(said(full.shadowRoot!)).toContain('#123abc');
  });

  it('lends no look to a list they do see, where they see none of its calendars', async () => {
    const at = places();
    const registry = [{ entity_id: SECRET, options: { calendar: { color: '#123abc' } } }];
    Object.assign(at.hass, { callWS: () => Promise.resolve(registry) });
    const look = { name: 'Anna', color: 'home-assistant', avatar: 'home-assistant' };
    const full = await fullSize('chips', 'list', { calendars: [SECRET], ...look }, at);
    await settle([full]);
    expect($(full, '.todo-sidebar')).not.toBeNull();
    expect(said(full.shadowRoot!)).not.toMatch(HIDDEN);
    await signIn(full, 'mia');
    expect(said(full.shadowRoot!)).toContain('#123abc');
  });

  it('does not go by the name another profile gives a calendar both hold', async () => {
    const card = await mountCard(
      {
        config_version: 7,
        view: 'column',
        entities: undefined,
        profiles: [
          { id: 'clinic', calendars: [{ entity: SCHOOL, name: NAME }], visibility: deny },
          { id: 'school', calendars: [SCHOOL] },
          { id: 'anna', name: 'Anna', calendars: [ANNA] },
        ],
        column: { lanes: 'entity' },
        toolbar: { show: true, legend: 'chips' },
      },
      places(),
    );
    const named = () => (card as unknown as { _calendarName(id: string): string })._calendarName;
    expect(said(card.shadowRoot!)).not.toMatch(HIDDEN);
    expect($(card, '.legend-chip')!.textContent).toContain('School');
    expect(named().call(card, SCHOOL)).toBe('School');
    await signIn(card, 'mia');
    expect(said(card.shadowRoot!)).toContain(NAME);
  });

  describe('what full size is called', () => {
    const opened = async (card: Record<string, unknown>) => {
      await fullSize('chips', 'list', {}, places(), card);
      return (asked!.dialogParams as { label: string }).label;
    };

    it('is the title, where the card has one', async () => {
      expect(await opened({ title: 'Family' })).toBe('Family');
    });

    it('is the first calendar, where nothing on the card has conditions', async () => {
      expect(await opened({ title: undefined, overlay: {} })).toBe(NAME);
    });

    it('is no calendar, where the card or its full size has any', async () => {
      expect(await opened({ title: undefined })).toBe('Open full size');
      const profiles = [
        { id: 'anna', calendars: [ANNA], todo_lists: [CHORES] },
        { id: 'clinic', calendars: [SECRET], visibility: deny },
      ];
      expect(await opened({ title: undefined, profiles, overlay: {} })).toBe('Open full size');
    });
  });

  it('is not kept for a viewer who sees another that looks the same', async () => {
    const at = places();
    at.hass.states[SCHOOL].attributes.friendly_name = NAME;
    const only = (id: string) => [{ condition: 'user', users: [id] }];
    const card = (await mountCard(
      {
        config_version: 7,
        entities: undefined,
        profiles: [
          { id: 'clinic', calendars: [SECRET], avatar: 'none', visibility: only('mia') },
          { id: 'school', calendars: [SCHOOL], avatar: 'none', visibility: only('ben') },
          { id: 'anna', name: 'Anna', calendars: [ANNA], todo_lists: [CHORES] },
        ],
        toolbar: { show: true },
      },
      at,
    )) as Viewed;
    const tokens = () => card._todoRoster().people.map(({ token }) => token);
    await signIn(card, 'mia');
    expect(tokens()).toEqual(['clinic', 'anna']);
    await signIn(card, 'ben');
    expect(tokens()).toEqual(['school', 'anna']);
  });

  it('is nobody to assign to where they see nothing of it', async () => {
    const card = (await mountCard(
      {
        config_version: 7,
        entities: undefined,
        profiles: [
          { id: 'clinic', calendars: [SECRET], visibility: deny },
          { id: 'anna', name: 'Anna', calendars: [ANNA], todo_lists: [CHORES] },
          { id: 'ben', name: 'Ben', todo_lists: [SHOPPING], visibility: deny },
        ],
        toolbar: { show: true },
      },
      places(),
    )) as Viewed;
    const names = () => card._todoRoster().people.map(({ name }) => name);
    // Ben is hidden too, and a name of his own makes no difference (backlog item 953).
    expect(names()).toEqual(['Anna']);
    expect(said(card.shadowRoot!)).not.toMatch(HIDDEN);
    await signIn(card, 'mia');
    expect(names()).toEqual([NAME, 'Anna', 'Ben']);
  });

  describe('whom a to-do is assigned to', () => {
    const clinic = { id: 'clinic', calendars: [SECRET], visibility: deny };
    const config = {
      config_version: 7,
      entities: undefined,
      todo_lists: undefined,
      profiles: [
        clinic,
        { id: 'anna', name: 'Anna', calendars: [ANNA], todo_lists: [CHORES] },
        { id: 'ben', name: 'Ben', todo_lists: [SHOPPING] },
      ],
    };
    const VISIT = pushed('v1', 'Book the visit', {
      due: '2026-11-20',
      description: 'CCP-META/1: assignee=clinic',
    });

    it('is passed over on its row, on a day and in search, as someone unknown is', async () => {
      const card = await mountCard({ ...config, toolbar: { show: true } }, places(), [VISIT]);
      expect(said(card.shadowRoot!)).toContain('Book the visit');
      expect(said(card.shadowRoot!)).not.toMatch(HIDDEN);
      $(card, '[data-view="todos"]')!.click();
      await settle([card]);
      expect(said(card.shadowRoot!)).toContain('Book the visit');
      expect(said(card.shadowRoot!)).not.toMatch(HIDDEN);
      await signIn(card, 'mia');
      expect(said(card.shadowRoot!)).toContain(NAME);
    });

    it('is kept through an edit by someone who does not see them', async () => {
      const { at, root, draw, press } = await details('v1', { config, chores: [VISIT] });
      const pick = () => choiceAt(root, '.todo-pick[data-pick="assignees"]')!;
      root.querySelector<HTMLElement>('.todo-pick[data-pick="assignees"] .todo-pick-row')!.click();
      await draw();
      expect(pick().options.map((each) => text(each.querySelector('.choice-word')))).toEqual([
        'None',
        'Anna',
        'Ben',
      ]);
      expect(said(root)).not.toMatch(HIDDEN);
      pick()
        .options.find((each) => text(each.querySelector('.choice-word')) === 'Ben')!
        .click();
      await draw();
      await press('Save');
      const written = at.fake.calls.filter((call) => call.message.service === 'update_item');
      expect(written.map((call) => call.message.service_data)).toEqual([
        { item: 'v1', description: 'CCP-META/1: assignee=ben,clinic' },
      ]);
    });
  });
});
