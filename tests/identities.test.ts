/**
 * People and shared spaces (`identities:` and `belongs_to`, `config/identities.ts`): how the card
 * reads them, and what a viewer sees once a card has them.
 *
 * Each option is turned on here at least once: an identity's `kind`, `name`, `person`, `color`,
 * `label`, `label_type`, `label_icon_color`, `label_image_size`, `show_in_legend` and
 * `hidden_by_default`, and `belongs_to` on a calendar entry and on a list. Rule T (a linked list
 * follows its calendar only where every entry of it is under one identity), rule L (a list under
 * an identity keeps its link's behavior), rule P (the lists' palette reads the entries as written)
 * and the `home-assistant` sentinel's first source are each pinned by a case that would draw
 * otherwise.
 *
 * Friday, November 20, 2026, 10:00 UTC. Every name is invented.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { fakeTodoHass } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import * as Config from '../src/config/config';
import * as Identities from '../src/config/identities';
import { overlayConfig } from '../src/config/overlay';
import type * as Types from '../src/config/types';
import { entryAvatar } from '../src/rendering/avatar';
import { identityStyles } from '../src/rendering/identity-styles';
import * as EventUtils from '../src/utils/events';
import * as TemplateValues from '../src/utils/template-values';
import { VIEW_CHOICE_STORAGE_KEY } from '../src/utils/view-choice';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

const ANNA = 'calendar.anna';
const ANNA_WORK = 'calendar.anna_work';
const BEN = 'calendar.ben';
const FAMILY = 'calendar.family';
const HOLIDAYS = 'calendar.holidays';
const ANNA_LIST = 'todo.anna';
const HOUSEHOLD = 'todo.household';
const SHOPPING = 'todo.shopping';

/**
 * A configuration as the card reads it: merged, its entries normalized, its identities applied.
 *
 * @param config - As written
 * @returns As read
 */
function read(config: Record<string, unknown>): Types.Config {
  const merged = Config.mergeConfig(
    Config.DEFAULT_CONFIG as unknown as Record<string, unknown>,
    config,
  ) as unknown as Types.Config;
  merged.entities = Config.normalizeEntities(merged.entities);
  Config.applyIdentities(merged);
  return merged;
}

const entries = (config: Types.Config): Types.EntityConfig[] =>
  config.entities as Types.EntityConfig[];

describe('normalizeIdentities', () => {
  it('keeps the first of each valid id, reads kind as shared unless person, and drops what is malformed', () => {
    const identities = Identities.normalizeIdentities([
      { id: 'anna', kind: 'person', name: ' Anna ', person: 'person.anna', color: '#e91e63' },
      { id: 'anna', kind: 'shared', name: 'Anna again' },
      { id: 'Anna' },
      { id: '1st' },
      'household',
      null,
      {
        id: 'household',
        kind: 'room',
        person: 'calendar.family',
        label: ['mdi:home', '', 3],
        label_type: 'shape',
        label_icon_color: '  ',
        label_image_size: 24,
        show_in_legend: 'no',
        hidden_by_default: true,
      },
    ]);
    expect(identities).toEqual([
      { id: 'anna', kind: 'person', name: 'Anna', person: 'person.anna', color: '#e91e63' },
      { id: 'household', kind: 'shared', label: ['mdi:home'], hidden_by_default: true },
    ]);
    expect(Identities.normalizeIdentities(undefined)).toEqual([]);
    expect(Identities.normalizeIdentities({ id: 'anna' })).toEqual([]);
  });

  it('gives a person their look and a shared space one only where it writes a color or a label', () => {
    const [anna, leo, household, bins, garden] = Identities.normalizeIdentities([
      { id: 'anna', kind: 'person', person: 'person.anna' },
      { id: 'leo', kind: 'person', name: 'leo', label_type: 'none' },
      { id: 'household', kind: 'shared', color: '#8d6e63' },
      { id: 'bins', kind: 'shared', name: 'Bins' },
      { id: 'garden', kind: 'shared', label: 'mdi:flower' },
    ]);
    expect([anna, leo, household, bins, garden].map(Identities.hasLook)).toEqual([
      true,
      true,
      true,
      false,
      true,
    ]);
    // A person's mark: their picture; a shared space's: its label alone. A person with neither is
    // drawn by their initial on their chip and lane alone.
    expect(Identities.lookLabel(anna)).toBe('person.anna');
    expect(Identities.lookLabel(leo)).toBeUndefined();
    expect(Identities.lookLabel(household)).toBeUndefined();
    expect(Identities.lookLabel(garden)).toBe('mdi:flower');
    // A color fixed by the id alone, never by order.
    expect(Identities.lookColor(anna)).toBe(Identities.paletteColor('anna'));
    expect(Identities.paletteColor('anna')).toMatch(/^var\(--[a-z-]+-color\)$/);
    expect(Identities.lookColor(household)).toBe('#8d6e63');
  });

  it('names an identity as written, else its Home Assistant person, else its id', () => {
    const [anna, ben] = Identities.normalizeIdentities([
      { id: 'anna', kind: 'person', person: 'person.anna' },
      { id: 'ben', kind: 'person', person: 'person.ben' },
    ]);
    const hass = {
      states: { 'person.anna': { attributes: { friendly_name: 'Anna Example' } } },
    } as unknown as Types.Hass;
    expect(Identities.identityName(anna, hass)).toBe('Anna Example');
    expect(Identities.identityName(ben, hass)).toBe('ben');
  });
});

describe('reading a configuration', () => {
  const PEOPLE = [
    { id: 'anna', kind: 'person', name: 'Anna', person: 'person.anna', color: '#e91e63' },
    { id: 'household', kind: 'shared', name: 'Household', label: 'mdi:home', color: '#8d6e63' },
    { id: 'bins', kind: 'shared', name: 'Bins' },
  ];

  it('leaves a card with no identity exactly as it was, an empty list and unknown ids included', () => {
    const written = {
      entities: [{ entity: ANNA, belongs_to: 'nobody', accent_color: 'red' }, BEN],
      todo_lists: [{ entity: ANNA_LIST, belongs_to: 'nobody' }],
    };
    const none = read(written);
    expect(none._identities).toBeUndefined();
    for (const identities of [[], [{ id: 'Bad id' }]]) {
      const same = read({ ...written, identities });
      expect(same._identities).toBeUndefined();
      expect(entries(same)).toEqual(entries(none));
      expect(same.todo_lists).toEqual(none.todo_lists);
    }
    // An identity the entries do not name changes nothing about them.
    const unrelated = read({ ...written, identities: [{ id: 'leo', kind: 'person' }] });
    expect(entries(unrelated)).toEqual(entries(none));
    expect(unrelated.todo_lists).toEqual(none.todo_lists);
  });

  it('draws an entry under a look in it, and keeps its own keys as written', () => {
    const written = {
      identities: PEOPLE,
      entities: [
        { entity: ANNA, belongs_to: 'anna', accent_color: 'red', label: 'mdi:x', lane: 'Mine' },
        { entity: ANNA_WORK, belongs_to: 'anna', show_in_legend: false, label_type: 'text' },
        { entity: FAMILY, belongs_to: 'bins', accent_color: 'blue', lane: 'Bins' },
        { entity: HOLIDAYS, accent_color: 'green' },
      ],
    };
    const copy = structuredClone(written);
    const [anna, work, family, holidays] = entries(read(written));
    // The calendar keeps its own label; the identity's mark draws as its avatar ahead of it.
    expect(anna).toMatchObject({
      accent_color: '#e91e63',
      label: 'mdi:x',
      lane: 'identity:anna',
      show_in_legend: undefined,
      _ownerId: 'anna',
      _lookFrom: ANNA,
    });
    expect(work).toMatchObject({
      lane: 'identity:anna',
      show_in_legend: undefined,
      _lookFrom: ANNA,
    });
    // A shared space without a look keeps each member's look and lane, and takes its chip alone.
    expect(family).toMatchObject({ accent_color: 'blue', lane: 'Bins', _ownerId: 'bins' });
    expect(family._lookFrom).toBeUndefined();
    expect(holidays._ownerId).toBeUndefined();
    // Nothing written is touched.
    expect(written).toEqual(copy);
  });

  it('takes a list along with its calendar only where every entry of the calendar is under one identity (rule T)', () => {
    const lists = (entities: unknown[], todoLists: unknown[]) =>
      read({ identities: PEOPLE, entities, todo_lists: todoLists })._identities!.lists;
    const linked = [{ entity: ANNA_LIST, link_calendar: ANNA }];
    expect(lists([{ entity: ANNA, belongs_to: 'anna' }], linked)[ANNA_LIST]?.owner).toBe('anna');
    // A loose entry left keeps the list with the calendar.
    expect(
      lists([{ entity: ANNA, belongs_to: 'anna', allowlist: 'x' }, ANNA], linked)[ANNA_LIST],
    ).toBeUndefined();
    // A calendar split between two identities carries no list along.
    expect(
      lists(
        [
          { entity: ANNA, belongs_to: 'anna', allowlist: 'x' },
          { entity: ANNA, belongs_to: 'household' },
        ],
        linked,
      )[ANNA_LIST],
    ).toBeUndefined();
    // A list with its own belongs_to is never moved by its link.
    expect(
      lists([{ entity: ANNA, belongs_to: 'anna' }], [{ ...linked[0], belongs_to: 'household' }])[
        ANNA_LIST
      ]?.owner,
    ).toBe('household');
  });

  it('gives a list under a look its identity’s look and lane, and one without its chip alone', () => {
    const config = read({
      identities: PEOPLE,
      entities: [ANNA],
      todo_lists: [
        { entity: HOUSEHOLD, belongs_to: 'household', color: 'black', lane: 'Home' },
        { entity: SHOPPING, belongs_to: 'bins', lane: 'Shop' },
      ],
    });
    expect(config._identities!.lists).toEqual({
      [HOUSEHOLD]: {
        owner: 'household',
        look: { entity: HOUSEHOLD, label: 'mdi:home', accent_color: '#8d6e63' },
      },
      [SHOPPING]: { owner: 'bins' },
    });
    expect(config.todo_lists).toEqual([
      { entity: HOUSEHOLD, belongs_to: 'household', color: 'black', lane: 'identity:household' },
      { entity: SHOPPING, belongs_to: 'bins', lane: 'Shop' },
    ]);
  });

  it('keeps the entries as written for the lists’ palette (rule P)', () => {
    const config = read({
      identities: PEOPLE,
      entities: [{ entity: ANNA, belongs_to: 'anna', accent_color: 'red' }],
    });
    expect(config._identities!.entities[0].accent_color).toBe('red');
    expect(entries(config)[0].accent_color).toBe('#e91e63');
  });

  it('strips an overlay block’s own identities, and keeps the card’s', () => {
    const merged = overlayConfig({
      identities: PEOPLE,
      entities: [ANNA],
      overlay: { identities: [{ id: 'other', kind: 'person' }] },
    });
    expect(merged.identities).toEqual(PEOPLE);
  });

  it('collects an identity’s template colors, with no calendar under it', () => {
    const color = '{{ states("input_text.staff_color") }}';
    const icon = '{{ states("input_text.staff_icon_color") }}';
    const config = read({
      identities: [{ id: 'maya', kind: 'person', color, label_icon_color: icon }],
      entities: [ANNA],
    });
    expect([...TemplateValues.collect(config)].sort()).toEqual([color, icon].sort());
  });

  it('keeps collecting an entry’s own template once it is under an identity', () => {
    const own = '{{ states("input_text.anna_color") }}';
    const config = read({
      identities: [{ id: 'anna', kind: 'person', color: '#e91e63' }],
      entities: [
        { entity: ANNA, belongs_to: 'anna', accent_color: own },
        { entity: ANNA, allowlist: 'x' },
      ],
    });
    expect([...TemplateValues.collect(config)]).toEqual([own]);
  });
});

describe('the people a to-do can be given to', () => {
  it('lists each person once by token, received by the first identity linking them', () => {
    const identities = Identities.normalizeIdentities([
      { id: 'anna', kind: 'person', person: 'person.anna' },
      { id: 'anna_work', kind: 'person', person: 'person.anna' },
      { id: 'leo', kind: 'person' },
      { id: 'household', kind: 'shared' },
    ]);
    expect(Identities.rosterPeople(identities)).toEqual([
      { token: 'person.anna', identity: 'anna' },
      { token: 'leo', identity: 'leo' },
    ]);
  });

  it('takes assignees on every list but a person’s', () => {
    const config = read({
      identities: [
        { id: 'anna', kind: 'person' },
        { id: 'household', kind: 'shared' },
      ],
      entities: [ANNA],
      todo_lists: [
        { entity: ANNA_LIST, belongs_to: 'anna' },
        { entity: HOUSEHOLD, belongs_to: 'household' },
        SHOPPING,
      ],
    });
    expect(
      [ANNA_LIST, HOUSEHOLD, SHOPPING].map((id) => Identities.takesAssignees(id, config)),
    ).toEqual([false, true, true]);
  });
});

//-----------------------------------------------------------------------------
// ON THE CARD
//-----------------------------------------------------------------------------

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

interface CardInternals {
  effectiveConfig: Types.Config;
  _shownLanes: ReadonlyArray<{ key: string }>;
  _laneHeads(lanes: unknown): Array<{
    key: string;
    name: string;
    accent: string;
    labels: Array<{ value: string }>;
    avatar?: { profile: string; data: { shape: unknown } };
  }>;
  _shownEvents: Types.CalendarEventData[];
  _todos?: {
    chrome?(host: unknown): { lists: Array<{ id: string; color: string; label?: unknown }> };
  };
  _todoHost: unknown;
}

let recorder: Recorder;

beforeEach(() => {
  localStorage.clear();
  recorder = new Recorder();
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-11-20T10:00:00Z'));
  recorder.install();
});

afterEach(() => {
  document.body.replaceChildren();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.useRealTimers();
  recorder.uninstall();
});

const NAMES: Record<string, string> = {
  [ANNA]: 'Anna',
  [ANNA_WORK]: 'Work',
  [BEN]: 'Ben',
  [FAMILY]: 'Family',
  [HOLIDAYS]: 'Holidays',
  [ANNA_LIST]: 'Anna',
  [HOUSEHOLD]: 'Household',
  [SHOPPING]: 'Shopping',
};

/** The icons Home Assistant holds for Anna's two calendars. */
const ICONS: Record<string, string | undefined> = {
  [ANNA]: 'mdi:account',
  [ANNA_WORK]: 'mdi:briefcase',
};

/** Each calendar holds one event today, named for it. */
function home(): Types.Hass {
  const lists = Object.fromEntries(
    Object.entries(NAMES)
      .filter(([id]) => id.startsWith('todo.'))
      .map(([id, name]) => [
        id,
        { state: '0', attributes: { supported_features: 127, friendly_name: name } },
      ]),
  );
  const fake = fakeTodoHass({ lists });
  const states: Record<string, unknown> = { ...fake.hass.states };
  for (const [id, name] of Object.entries(NAMES)) {
    if (id.startsWith('todo.')) continue;
    states[id] = {
      entity_id: id,
      state: 'off',
      attributes: { friendly_name: name, supported_features: 7, icon: ICONS[id] },
      last_changed: '2026-11-20T08:00:00Z',
    };
  }
  states['person.anna'] = {
    entity_id: 'person.anna',
    state: 'home',
    attributes: { friendly_name: 'Anna', entity_picture: '/api/image/anna.png' },
  };
  return {
    ...fake.hass,
    states,
    user: { id: 'anna-uid' },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {
      [ANNA]: { entity_id: ANNA, color: 'purple', icon: 'mdi:account' },
      [ANNA_WORK]: { entity_id: ANNA_WORK, color: 'teal', icon: 'mdi:briefcase' },
    },
    callApi: (_method: string, path: string) => {
      const id = path.replace('calendars/', '').split('?')[0];
      return Promise.resolve(
        id in NAMES && !id.startsWith('todo.')
          ? [
              {
                summary: `${NAMES[id]} event`,
                uid: id,
                start: { dateTime: '2026-11-20T12:00:00Z' },
                end: { dateTime: '2026-11-20T13:00:00Z' },
              },
            ]
          : [],
      );
    },
    callService: () => {},
  } as unknown as Types.Hass;
}

async function mount(config: Record<string, unknown>): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({
    type: 'custom:calendar-card-pro',
    days_to_show: 2,
    toolbar: { show: true, legend: 'chips' },
    ...config,
  });
  card.hass = home();
  document.body.appendChild(card);
  deliverWidth(card, 1400);
  for (let round = 0; round < 6; round++) {
    await settle([card]);
    await vi.advanceTimersByTimeAsync(50);
  }
  return card;
}

const chip = (card: Card, id: string) =>
  card.shadowRoot!.querySelector<HTMLElement>(`.legend-chip[data-calendar="${id}"]`);
const chipIds = (card: Card) =>
  [...card.shadowRoot!.querySelectorAll<HTMLElement>('.legend-chip')].map(
    (each) => each.dataset.calendar,
  );
const titles = (card: Card) =>
  (card as unknown as CardInternals)._shownEvents.map((event) => event.summary);

const FAMILY_CARD = {
  identities: [
    { id: 'anna', kind: 'person', name: 'Anna', person: 'person.anna', color: '#e91e63' },
    { id: 'household', kind: 'shared', name: 'Household', label: 'mdi:home', color: '#8d6e63' },
    { id: 'bins', kind: 'shared', name: 'Bins' },
  ],
  entities: [
    { entity: ANNA, belongs_to: 'anna', accent_color: 'red' },
    { entity: ANNA_WORK, belongs_to: 'anna', accent_color: 'gray' },
    { entity: FAMILY, belongs_to: 'bins', accent_color: '#2196f3' },
    { entity: BEN, belongs_to: 'bins', accent_color: '#795548' },
    HOLIDAYS,
  ],
  todo_lists: [
    { entity: ANNA_LIST, link_calendar: ANNA },
    { entity: HOUSEHOLD, belongs_to: 'household' },
    SHOPPING,
  ],
};

describe('the chips of a card with identities', () => {
  it('draws one chip per identity, where its first source was, with a face only under a look', async () => {
    const card = await mount(FAMILY_CARD);
    expect(chipIds(card)).toEqual([
      'identity:anna',
      'identity:bins',
      HOLIDAYS,
      'identity:household',
      SHOPPING,
    ]);
    const anna = chip(card, 'identity:anna')!;
    expect(anna.textContent).toContain('Anna');
    expect(anna.getAttribute('style')).toContain('#e91e63');
    expect(anna.querySelector('.legend-chip-face img')?.getAttribute('src')).toBe(
      '/api/image/anna.png',
    );
    // Her calendars and her list, split in the menu as a person's always were.
    expect(anna.getAttribute('role')).toBe('checkbox');

    const bins = chip(card, 'identity:bins')!;
    expect(bins.querySelector('.legend-chip-face')).toBeNull();
    expect(bins.dataset.sources).toBe('From Family and Ben');
    expect(bins.getAttribute('style')).toContain('#2196f3');

    const household = chip(card, 'identity:household')!;
    expect(household.querySelector('.legend-chip-face ha-icon')?.getAttribute('icon')).toBe(
      'mdi:home',
    );
    expect(chip(card, HOLIDAYS)!.querySelector('.legend-chip-face')).toBeNull();
  });

  it('draws a person’s initial where nothing else is there', async () => {
    const card = await mount({
      identities: [{ id: 'leo', kind: 'person', name: 'leo' }],
      entities: [{ entity: BEN, belongs_to: 'leo' }],
    });
    expect(chip(card, 'identity:leo')!.querySelector('.ccp-avatar-letters')?.textContent).toBe('L');
    expect(chip(card, 'identity:leo')!.getAttribute('style')).toContain(
      Identities.paletteColor('leo'),
    );
  });

  it('hides everything under an identity with one press, and stores its key', async () => {
    const card = await mount(FAMILY_CARD);
    expect(titles(card)).toContain('Anna event');
    chip(card, 'identity:anna')!.click();
    await settle([card]);
    expect(titles(card)).not.toContain('Anna event');
    expect(titles(card)).not.toContain('Work event');
    expect(titles(card)).toContain('Holidays event');
    expect(localStorage.getItem(VIEW_CHOICE_STORAGE_KEY)).toContain('identity:anna');
  });

  it('starts an identity hidden and leaves one out of the filter by its own switches', async () => {
    const card = await mount({
      identities: [
        { id: 'anna', kind: 'person', hidden_by_default: true },
        { id: 'bins', kind: 'shared', show_in_legend: false },
      ],
      entities: [
        { entity: ANNA, belongs_to: 'anna' },
        { entity: BEN, belongs_to: 'bins' },
        HOLIDAYS,
      ],
    });
    expect(chipIds(card)).toEqual(['identity:anna', HOLIDAYS]);
    expect(chip(card, 'identity:anna')!.getAttribute('aria-pressed')).toBe('false');
    expect(titles(card)).toEqual(['Ben event', 'Holidays event']);
  });

  it('adopts the faces’ stylesheet only on a card with an identity', async () => {
    const sheet = identityStyles.styleSheet;
    const plain = await mount({ entities: [ANNA] });
    expect(plain.shadowRoot!.adoptedStyleSheets).not.toContain(sheet);
    const people = await mount(FAMILY_CARD);
    expect(people.shadowRoot!.adoptedStyleSheets).toContain(sheet);
  });
});

describe('lanes and looks', () => {
  it('gives an identity with a look one lane, named and marked as it, and leaves the rest theirs', async () => {
    const card = await mount({ ...FAMILY_CARD, lanes: true, view: 'list' });
    const internals = card as unknown as CardInternals;
    const heads = internals._laneHeads(internals._shownLanes);
    expect(heads.map((head) => [head.key, head.name])).toEqual([
      ['identity:anna', 'Anna'],
      [FAMILY, 'Family'],
      [BEN, 'Ben'],
      [HOLIDAYS, 'Holidays'],
      ['identity:household', 'Household'],
    ]);
    expect(heads[0].accent).toBe('#e91e63');
    // The header draws the profile's avatar, her picture, which her rows then leave out.
    expect(heads[0].avatar?.profile).toBe('anna');
    expect(heads[0].avatar?.data.shape).toMatchObject({
      kind: 'picture',
      src: '/api/image/anna.png',
    });
  });

  it('colors a list under an identity with its look, and every other list as before (rule P)', async () => {
    const without = await mount({ ...FAMILY_CARD, identities: [] });
    const listsOf = (card: Card) =>
      Object.fromEntries(
        (
          (card as unknown as CardInternals)._todos?.chrome?.(
            (card as unknown as CardInternals)._todoHost,
          ).lists ?? []
        ).map((list) => [list.id, list]),
      );
    const before = listsOf(without);
    document.body.replaceChildren();
    const card = await mount(FAMILY_CARD);
    const after = listsOf(card);
    // Anna's list follows her calendar under her (rule T), Household's is its own.
    expect(after[ANNA_LIST].color).toBe('#e91e63');
    expect(after[ANNA_LIST].label).toEqual({
      members: { label: 'person.anna' },
      entity: ANNA,
    });
    expect(after[HOUSEHOLD].color).toBe('#8d6e63');
    // A list under no identity keeps its palette color.
    expect(after[SHOPPING].color).toBe(before[SHOPPING].color);
  });

  it('reads home-assistant on an identity from its first source, for every entry under it', async () => {
    const card = await mount({
      identities: [
        { id: 'anna', kind: 'person', color: 'home-assistant', label: 'home-assistant' },
      ],
      entities: [
        { entity: ANNA, belongs_to: 'anna' },
        { entity: ANNA_WORK, belongs_to: 'anna' },
      ],
    });
    const config = (card as unknown as CardInternals).effectiveConfig;
    const registry = new Map([
      [ANNA, 'purple'],
      [ANNA_WORK, 'teal'],
    ]);
    for (const entry of config.entities as Types.EntityConfig[]) {
      expect(EventUtils.getEntryAccentColor(entry, config, registry)).toBe('purple');
      // Its mark is its avatar now: the icon of its first source, for every entry under it.
      const avatar = entryAvatar(entry, config, card.hass);
      expect(avatar?.shape).toEqual({ kind: 'icon', icon: 'mdi:account' });
    }
  });

  it('keeps a linked list’s text scale and conditions under an identity (rule L)', async () => {
    const config = read({
      identities: [{ id: 'household', kind: 'shared', color: '#8d6e63' }],
      entities: [{ entity: ANNA, text_scale: 1.2 }],
      todo_lists: [{ entity: ANNA_LIST, link_calendar: ANNA, belongs_to: 'household' }],
    });
    // The link stays as written, so its conditions and scale are read as before.
    expect(config.todo_lists).toEqual([
      {
        entity: ANNA_LIST,
        link_calendar: ANNA,
        belongs_to: 'household',
        lane: 'identity:household',
      },
    ]);
    expect(config._identities!.lists[ANNA_LIST].look?.accent_color).toBe('#8d6e63');
  });

  it('keeps a calendar’s own label and its modifiers under an identity', () => {
    const [entry] = entries(
      read({
        identities: [
          {
            id: 'garden',
            kind: 'shared',
            label: 'mdi:flower',
            label_type: 'icon',
            label_icon_color: 'white',
            label_image_size: 28,
          },
        ],
        entities: [{ entity: ANNA, belongs_to: 'garden', label_icon_color: 'black' }],
      }),
    );
    expect(entry.label).toBeUndefined();
    expect(entry.label_icon_color).toBe('black');
  });
});

describe('what an identity’s switches and look reach', () => {
  const ANNA_CARD = (identity: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
    identities: [{ id: 'anna', kind: 'person', name: 'Anna', color: '#e91e63', ...identity }],
    entities: [{ entity: ANNA, belongs_to: 'anna' }, HOLIDAYS],
    todo_lists: [{ entity: ANNA_LIST, belongs_to: 'anna' }, SHOPPING],
    ...extra,
  });
  const hidden = (card: Card) => [
    ...(card as unknown as { _activeHiddenCalendars: ReadonlySet<string> })._activeHiddenCalendars,
  ];
  const filterIds = (card: Card) => (card as unknown as { _filterIds: string[] })._filterIds;

  it('starts an identity’s lists hidden with its calendars, and keeps a list shown once shown', async () => {
    const config = ANNA_CARD({ hidden_by_default: true });
    const card = await mount(config);
    expect(hidden(card).sort()).toEqual(['identity:anna', ANNA_LIST]);

    // Shown from the menu's split: the list alone.
    (card as unknown as { _toggleCalendar(id: string): void })._toggleCalendar(ANNA_LIST);
    await settle([card]);
    expect(hidden(card)).toEqual(['identity:anna']);
    card.remove();

    const again = await mount(config);
    expect(hidden(again)).toEqual(['identity:anna']);
    // Reset hides both again.
    (again as unknown as { _resetToConfiguration(): void })._resetToConfiguration();
    await settle([again]);
    expect(hidden(again).sort()).toEqual(['identity:anna', ANNA_LIST]);
  });

  it('leaves an identity’s lists out of the filter with its calendars', async () => {
    const card = await mount(ANNA_CARD({ show_in_legend: false }));
    expect(filterIds(card)).toEqual([HOLIDAYS, SHOPPING]);
    expect(chipIds(card)).toEqual([HOLIDAYS, SHOPPING]);
  });

  it('keeps an identity’s lane while its list shows and its calendars are hidden', async () => {
    const card = await mount(ANNA_CARD({}, { lanes: true, view: 'list' }));
    const lanes = () => (card as unknown as CardInternals)._shownLanes.map((lane) => lane.key);
    expect(lanes()).toContain('identity:anna');
    (card as unknown as { _toggleCalendar(id: string): void })._toggleCalendar('identity:anna');
    await settle([card]);
    expect(lanes()).toContain('identity:anna');
    (card as unknown as { _toggleCalendar(id: string): void })._toggleCalendar(ANNA_LIST);
    await settle([card]);
    expect(lanes()).not.toContain('identity:anna');
  });

  it('keeps an identity’s chip in its place when a condition hides its calendars', async () => {
    const card = await mount({
      identities: [{ id: 'anna', kind: 'person', name: 'Anna' }],
      entities: [
        {
          entity: ANNA,
          belongs_to: 'anna',
          visibility: [{ condition: 'user', users: ['someone-else'] }],
        },
        HOLIDAYS,
      ],
      todo_lists: [{ entity: ANNA_LIST, belongs_to: 'anna' }],
    });
    expect(chipIds(card)).toEqual(['identity:anna', HOLIDAYS]);
  });

  it('draws color alone for label: none', async () => {
    const card = await mount({
      identities: [{ id: 'anna', kind: 'person', name: 'Anna', label: 'none' }],
      entities: [{ entity: ANNA, belongs_to: 'anna' }],
    });
    expect(chip(card, 'identity:anna')!.querySelector('.legend-chip-face')).toBeNull();
    expect(chip(card, 'identity:anna')!.textContent).not.toContain('none');
  });

  it('gives an unrelated list the palette color it had, whatever a calendar’s look becomes (rule P)', async () => {
    const config = (identities: unknown[]) => ({
      identities,
      entities: [{ entity: ANNA, belongs_to: 'anna', accent_color: '#ffffff' }],
      todo_lists: [{ entity: ANNA_LIST, link_calendar: ANNA, belongs_to: 'other' }, SHOPPING],
    });
    const colorOf = (card: Card, id: string) =>
      (card as unknown as CardInternals)._todos
        ?.chrome?.((card as unknown as CardInternals)._todoHost)
        .lists.find((list) => list.id === id)?.color;
    const plain = await mount(config([]));
    const before = colorOf(plain, SHOPPING);
    plain.remove();
    const card = await mount(
      config([
        { id: 'anna', kind: 'person', name: 'Anna', color: '#926bc7' },
        { id: 'other', kind: 'shared', name: 'Other' },
      ]),
    );
    expect(colorOf(card, SHOPPING)).toBe(before);
  });
});

describe('a linked list’s home-assistant look', () => {
  it('reads the first source of the identity its calendar’s first entry draws', async () => {
    const { resolveLinks, listLabel } = await import('../src/todos/config');
    const { linkedColor } = await import('../src/todos/colors');
    const config = read({
      identities: [
        { id: 'anna', kind: 'person', color: 'home-assistant', label: 'home-assistant' },
      ],
      entities: [
        { entity: ANNA, belongs_to: 'anna' },
        { entity: ANNA_WORK, belongs_to: 'anna', allowlist: 'x' },
        ANNA_WORK,
      ],
      todo_lists: [{ entity: ANNA_LIST, link_calendar: ANNA_WORK }],
    });
    // The list stays loose, as a loose entry of its calendar remains (rule T).
    expect(config._identities!.lists[ANNA_LIST]).toBeUndefined();
    const [list] = resolveLinks(
      [{ entity: ANNA_LIST, show_in_calendar: true, link_calendar: ANNA_WORK }],
      config.entities,
    );
    expect(list.linked?.lookFrom).toBe(ANNA);
    expect(
      linkedColor(
        list.linked,
        new Map([
          [ANNA, 'purple'],
          [ANNA_WORK, 'teal'],
        ]),
      ),
    ).toBe('purple');
    // The identity's mark is its avatar, not its calendars' label, so the link carries none.
    expect(listLabel(list)).toBeUndefined();
  });
});

describe('review cases', () => {
  it('draws no picture for label: none on a person linked to Home Assistant', () => {
    const config = read({
      identities: [{ id: 'anna', kind: 'person', person: 'person.anna', label: 'none' }],
      entities: [{ entity: ANNA, belongs_to: 'anna' }],
      todo_lists: [{ entity: ANNA_LIST, belongs_to: 'anna' }],
    });
    expect(entries(config)[0].label).toBeUndefined();
    expect(config._identities!.lists[ANNA_LIST].look?.label).toBeUndefined();
  });

  it('draws a loose linked list in the look its calendar’s first entry draws (rule L′)', async () => {
    const card = await mount({
      identities: [{ id: 'anna', kind: 'person', name: 'Anna', color: '#926bc7' }],
      entities: [
        { entity: ANNA, belongs_to: 'anna' },
        { entity: ANNA, allowlist: 'x' },
      ],
      todo_lists: [{ entity: ANNA_LIST, link_calendar: ANNA }, SHOPPING],
    });
    const internals = card as unknown as CardInternals;
    const lists = internals._todos?.chrome?.(internals._todoHost).lists ?? [];
    expect(lists.find((list) => list.id === ANNA_LIST)?.color).toBe('#926bc7');
  });
});
