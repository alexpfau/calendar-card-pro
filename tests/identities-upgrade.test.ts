/**
 * Every card written before people and shared spaces reads as it always did (`config/identities.ts`):
 * each calendar's loose entries with the lists linked to it, and each list linked to nothing, is an
 * identity of its own with no look, so nothing a viewer sees changes.
 *
 * Each card below is a shape a release before identities could hold: a café's shift calendar and
 * list, a family of four with personal and work calendars and a calendar split by a filter, lists
 * linked to a calendar the filter leaves out, a card-wide `home-assistant` accent, templates, label
 * arrays and modifiers, Full Size's own entities, a scalar and a repeated list, and leftover
 * `group:` keys from the v7.1 betas, which no release reads. For each, what a viewer sees is
 * summarized: the chips (name, color, face, From line, state), the menu, the ids the filter can
 * hide, the lanes (name, color, marks), each entry's color, mark and lane, and each list's name,
 * color and mark. The records were taken on the tree of v7.1.0 as it ships (the named groups
 * removed, at 0c1a3c1e3, the reading this card upgrades from), and this tree must read the same.
 * The family is read by two viewers, one Ben's conditions hide and Ben himself.
 *
 * The planted cases at the end prove the summary can tell: each writes the YAML that the reading
 * would become under one way of getting it wrong, and the summary moves.
 *
 * Friday, November 20, 2026, 10:00 UTC. Every name is invented.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { fakeTodoHass } from './helpers/todo-fakes';
import { Recorder, deliverWidth, settle } from './helpers/zero-impact';
import type * as Types from '../src/config/types';
import * as EventUtils from '../src/utils/events';

vi.mock('../src/utils/todos-loader', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/todos-loader')>();
  return {
    ...original,
    loadTodos: vi.fn((url: string) => original.loadTodos(url, () => import('../src/todos/index'))),
  };
});

type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

/** What a card holds the summary reads. */
interface CardInternals {
  config: Types.Config;
  effectiveConfig: Types.Config;
  _filterIds: string[];
  _shownLanes: ReadonlyArray<{ key: string }>;
  _laneHeads(lanes: unknown): Array<{
    key: string;
    name: string;
    accent: string;
    labels: Array<{ value: string }>;
  }>;
  _todos?: {
    chrome?(host: unknown): {
      lists: Array<{ id: string; name: string; color: string; label?: unknown }>;
    };
  };
  _todoHost: unknown;
}

interface Fixture {
  readonly config: Record<string, unknown>;
  readonly names: Readonly<Record<string, string>>;
  /** The people Home Assistant holds a picture for. */
  readonly pictures?: ReadonlyArray<string>;
  /** The signed-in user. */
  readonly user?: string;
}

const FAMILY: Fixture = {
  config: {
    lanes: true,
    toolbar: { show: true, legend: 'chips' },
    entities: [
      { entity: 'calendar.anna', label: 'person.anna', accent_color: '#e91e63', lane: 'Anna' },
      {
        entity: 'calendar.anna_work',
        label: 'person.anna',
        accent_color: '#757575',
        lane: 'Anna',
        name: 'Anna · Work',
      },
      {
        entity: 'calendar.ben',
        label: 'person.ben',
        accent_color: '#3f51b5',
        visibility: [{ condition: 'user', users: ['ben-uid'] }],
      },
      {
        entity: 'calendar.family',
        allowlist: '^Leo:',
        label: 'person.leo',
        accent_color: '#43a047',
        lane: 'Leo',
      },
      {
        entity: 'calendar.family',
        blocklist: '^Leo:',
        label: 'mdi:home',
        accent_color: '#8d6e63',
        lane: 'Home',
      },
      { entity: 'calendar.maya', label: 'person.maya', accent_color: '#ff9800', text_scale: 1.2 },
    ],
    todo_lists: [
      { entity: 'todo.anna', link_calendar: 'calendar.anna' },
      { entity: 'todo.ben', link_calendar: 'calendar.ben' },
      { entity: 'todo.maya', link_calendar: 'calendar.maya' },
      { entity: 'todo.household', label: 'mdi:home', color: '#8d6e63', lane: 'Home' },
    ],
  },
  names: {
    'calendar.anna': 'Anna',
    'calendar.anna_work': 'Work',
    'calendar.ben': 'Ben',
    'calendar.family': 'Family',
    'calendar.maya': 'Maya',
    'todo.anna': 'Anna',
    'todo.ben': 'Ben',
    'todo.maya': 'Maya',
    'todo.household': 'Household',
  },
  pictures: ['person.anna', 'person.ben', 'person.maya'],
};

const FIXTURES: Readonly<Record<string, Fixture>> = {
  'one-calendar': {
    config: { entities: ['calendar.anna'], toolbar: { show: true, legend: 'chips' } },
    names: { 'calendar.anna': 'Anna' },
  },
  cafe: {
    config: {
      toolbar: { show: true, legend: 'chips' },
      entities: [{ entity: 'calendar.cafe_shifts', label: 'mdi:coffee', accent_color: '#6d4c41' }],
      todo_lists: [{ entity: 'todo.cafe', label: 'mdi:clipboard-check', color: '#6d4c41' }],
    },
    names: { 'calendar.cafe_shifts': 'Shifts', 'todo.cafe': 'Café' },
  },
  'family-anna': { ...FAMILY, user: 'anna-uid' },
  'family-ben': { ...FAMILY, user: 'ben-uid' },
  'leftover-group-keys': {
    config: {
      lanes: true,
      toolbar: { show: true, legend: 'menu' },
      entities: [
        { entity: 'calendar.anna_birthdays', group: 'Birthdays', accent_color: '#8e24aa' },
        { entity: 'calendar.ben_birthdays', group: 'birthdays' },
        {
          entity: 'calendar.ben',
          group: 'Ben',
          label: 'person.ben',
          accent_color: '#3f51b5',
          lane: 'Ben',
        },
        {
          entity: 'calendar.ben_football',
          group: 'Ben',
          label: 'person.ben',
          accent_color: '#3f51b5',
          lane: 'Ben',
        },
        { entity: 'calendar.family', hidden_by_default: true },
      ],
    },
    names: {
      'calendar.anna_birthdays': 'Anna',
      'calendar.ben_birthdays': 'Ben',
      'calendar.ben': 'Ben',
      'calendar.ben_football': 'Football',
      'calendar.family': 'Family',
    },
    pictures: ['person.ben'],
  },
  'linked-lists': {
    config: {
      accent_color: 'home-assistant',
      toolbar: { show: true, legend: 'chips' },
      entities: [
        { entity: 'calendar.anna', label: 'person.anna', accent_color: '#e91e63', text_scale: 1.2 },
        { entity: 'calendar.ben', label: 'person.ben' },
        { entity: 'calendar.school', show_in_legend: false },
      ],
      todo_lists: [
        { entity: 'todo.anna', link_calendar: 'calendar.anna' },
        { entity: 'todo.ben', link_calendar: 'calendar.ben', label: 'mdi:soccer' },
        { entity: 'todo.homework', link_calendar: 'calendar.school' },
        { entity: 'todo.shopping' },
      ],
    },
    names: {
      'calendar.anna': 'Anna',
      'calendar.ben': 'Ben',
      'calendar.school': 'School',
      'todo.anna': 'Anna',
      'todo.ben': 'Ben',
      'todo.homework': 'Homework',
      'todo.shopping': 'Shopping',
    },
    pictures: ['person.anna', 'person.ben'],
  },
  'conditioned-list': {
    config: {
      toolbar: { show: true, legend: 'chips' },
      entities: [
        {
          entity: 'calendar.anna',
          label: 'person.anna',
          accent_color: '#e91e63',
          visibility: [{ condition: 'user', users: ['anna-uid'] }],
        },
      ],
      todo_lists: [
        {
          entity: 'todo.anna',
          link_calendar: 'calendar.anna',
          visibility: [{ condition: 'user', users: ['anna-uid', 'ben-uid'] }],
        },
      ],
    },
    names: { 'calendar.anna': 'Anna', 'todo.anna': 'Anna' },
    pictures: ['person.anna'],
    user: 'ben-uid',
  },
  'lane-name-and-template': {
    config: {
      lanes: true,
      toolbar: { show: true, legend: 'chips' },
      entities: [
        { entity: 'calendar.anna', label: 'person.anna', accent_color: '#e91e63', lane: 'Work' },
        {
          entity: 'calendar.ben',
          label: 'person.ben',
          accent_color:
            "{% if is_state('sun.sun','below_horizon') %}#303f9f{% else %}#3f51b5{% endif %}",
        },
      ],
    },
    names: { 'calendar.anna': 'Anna', 'calendar.ben': 'Ben' },
    pictures: ['person.anna', 'person.ben'],
  },
  'full-size-entities': {
    config: {
      toolbar: { show: true, legend: 'chips' },
      entities: [{ entity: 'calendar.anna', label: 'person.anna', accent_color: '#e91e63' }],
      overlay: { entities: ['calendar.anna'] },
    },
    names: { 'calendar.anna': 'Anna' },
    pictures: ['person.anna'],
  },
  'repeated-lists': {
    config: {
      toolbar: { show: true, legend: 'chips' },
      entities: [{ entity: 'calendar.ben', label: 'person.ben', accent_color: '#3f51b5' }],
      todo_lists: [
        'todo.ben',
        { entity: 'todo.ben', color: '#000000' },
        { entity: 'todo.ben_school', link_calendar: '  calendar.ben  ' },
      ],
    },
    names: { 'calendar.ben': 'Ben', 'todo.ben': 'Ben', 'todo.ben_school': 'School' },
    pictures: ['person.ben'],
  },
  'scalar-list': {
    config: {
      toolbar: { show: true, legend: 'chips' },
      entities: ['calendar.ben'],
      todo_lists: 'todo.shopping',
    },
    names: { 'calendar.ben': 'Ben', 'todo.shopping': 'Shopping' },
  },
  'label-types': {
    config: {
      toolbar: { show: true, legend: 'chips' },
      entities: [
        {
          entity: 'calendar.ben',
          label: 'person.ben',
          label_type: 'none',
          accent_color: '#3f51b5',
        },
        {
          entity: 'calendar.leo',
          label: 'person.leo',
          label_type: 'icon',
          accent_color: '#43a047',
        },
      ],
    },
    names: { 'calendar.ben': 'Ben', 'calendar.leo': 'Leo' },
    pictures: ['person.ben', 'person.leo'],
  },
  'card-template-accent': {
    config: {
      accent_color: '{{ states("input_text.wall_accent") }}',
      toolbar: { show: true, legend: 'chips' },
      entities: [
        { entity: 'calendar.ben', label: 'person.ben' },
        { entity: 'calendar.leo', label: 'person.leo', accent_color: '#43a047' },
      ],
    },
    names: { 'calendar.ben': 'Ben', 'calendar.leo': 'Leo' },
  },
  'registry-accent': {
    config: {
      toolbar: { show: true, legend: 'chips' },
      entities: [
        { entity: 'calendar.ben', label: 'person.ben', accent_color: 'home-assistant' },
        { entity: 'calendar.leo', label: 'person.leo' },
      ],
    },
    names: { 'calendar.ben': 'Ben', 'calendar.leo': 'Leo' },
    pictures: ['person.ben', 'person.leo'],
  },
  'card-literal-accent': {
    config: {
      accent_color: '#009ac7',
      toolbar: { show: true, legend: 'chips' },
      entities: [
        {
          entity: 'calendar.leo',
          label: 'person.leo',
          label_icon_color: '#ffffff',
          label_image_size: '28px',
        },
      ],
    },
    names: { 'calendar.leo': 'Leo' },
    pictures: ['person.leo'],
  },
  'label-arrays': {
    config: {
      toolbar: { show: true, legend: 'chips' },
      entities: [
        { entity: 'calendar.ben', label: ['person.ben'], accent_color: '#3f51b5' },
        {
          entity: 'calendar.ben_work',
          label: ['person.ben', 'mdi:briefcase'],
          accent_color: '#757575',
        },
      ],
    },
    names: { 'calendar.ben': 'Ben', 'calendar.ben_work': 'Work' },
    pictures: ['person.ben'],
  },
};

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

/**
 * Home Assistant with the fixture's calendars, lists and people, Ben's calendar in purple in its
 * registry, and the fixture's viewer signed in.
 *
 * @param fixture - The card
 * @returns The `hass`
 */
function home(fixture: Fixture): Types.Hass {
  const lists = Object.fromEntries(
    Object.entries(fixture.names)
      .filter(([id]) => id.startsWith('todo.'))
      .map(([id, name]) => [
        id,
        { state: '0', attributes: { supported_features: 127, friendly_name: name } },
      ]),
  );
  const fake = fakeTodoHass({ lists });
  const states: Record<string, unknown> = { ...fake.hass.states };
  for (const [id, name] of Object.entries(fixture.names)) {
    if (id.startsWith('todo.')) continue;
    states[id] = {
      entity_id: id,
      state: 'off',
      attributes: { friendly_name: name, supported_features: 7 },
      last_changed: '2026-11-20T08:00:00Z',
    };
  }
  for (const person of ['person.anna', 'person.ben', 'person.leo', 'person.maya']) {
    const picture = fixture.pictures?.includes(person);
    states[person] = {
      entity_id: person,
      state: 'home',
      attributes: {
        friendly_name: person.slice('person.'.length),
        ...(picture && { entity_picture: `/api/image/${person}.png` }),
      },
      last_changed: '2026-11-20T08:00:00Z',
    };
  }
  return {
    ...fake.hass,
    states,
    user: { id: fixture.user ?? 'anna-uid' },
    locale: { language: 'en', time_format: '24' },
    language: 'en',
    config: { time_zone: 'UTC', version: '2026.11.0' },
    entities: {
      'calendar.ben': { entity_id: 'calendar.ben', color: 'purple', icon: 'mdi:soccer' },
    },
    callApi: () => Promise.resolve([]),
    callService: () => {},
  } as unknown as Types.Hass;
}

/**
 * Mounts a card, at a width that fits every chip, with `todos.js` arrived.
 *
 * @param config - The card's configuration
 * @param fixture - Its Home Assistant
 * @returns The card
 */
async function mount(config: Record<string, unknown>, fixture: Fixture): Promise<Card> {
  const card = document.createElement('calendar-card-pro-dev') as Card;
  card.setConfig({ type: 'custom:calendar-card-pro', days_to_show: 3, ...config });
  card.hass = home(fixture);
  document.body.appendChild(card);
  deliverWidth(card, 1400);
  for (let round = 0; round < 6; round++) {
    await settle([card]);
    await vi.advanceTimersByTimeAsync(50);
  }
  return card;
}

/** A color as the summary keeps it. */
const custom = (element: Element): string =>
  (element.getAttribute('style') ?? '')
    .replace(/^.*--calendar-card-legend-color:\s*/, '')
    .replace(/;?\s*$/, '');

/**
 * What a viewer sees of a card's identities, as plain data.
 *
 * @param card - The card
 * @returns The summary
 */
function visible(card: Card): unknown {
  const root = card.shadowRoot!;
  const internals = card as unknown as CardInternals;
  const config = internals.effectiveConfig;
  const hass = card.hass;
  const registry = new Map([['calendar.ben', 'purple']]);
  const chips = [...root.querySelectorAll<HTMLElement>('.legend-chip')].map((chip) => ({
    id: chip.dataset.calendar,
    name: chip.querySelector('.legend-chip-label')?.textContent?.trim(),
    color: custom(chip),
    face: chip.querySelector('.legend-chip-face') !== null,
    sources: chip.dataset.sources ?? null,
    state: chip.getAttribute('aria-pressed') ?? chip.getAttribute('aria-checked'),
  }));
  const menu = [...root.querySelectorAll<HTMLElement>('.legend-menu-row')].map((row) => ({
    id: row.dataset.calendar ?? row.dataset.person,
    label: row.textContent?.replace(/\s+/g, ' ').trim(),
    color: custom(row),
  }));
  const lanes = internals._laneHeads(internals._shownLanes).map((head) => ({
    key: head.key,
    name: head.name,
    accent: head.accent,
    marks: head.labels.map((label) => label.value),
  }));
  const entries = (config.entities as Types.EntityConfig[]).map((entry) => {
    const admitted = { _entityId: entry.entity, _matchedConfig: entry } as Types.CalendarEventData;
    return {
      entity: entry.entity,
      accent: EventUtils.getEntityAccentColorWithOpacity(
        entry.entity,
        config,
        undefined,
        admitted,
        registry,
        hass,
      ),
      marks: EventUtils.resolveLabelParts(entry.entity, config, admitted, hass).map((label) => [
        label.value,
        label.type ?? null,
        label.iconColor ?? null,
      ]),
      lane: entry.lane ?? entry.entity,
      size: entry.label_image_size ?? null,
      scale: entry.text_scale ?? null,
    };
  });
  const lists = (internals._todos?.chrome?.(internals._todoHost).lists ?? []).map((list) => ({
    id: list.id,
    name: list.name,
    color: list.color,
    label: list.label ?? null,
  }));
  return { chips, menu, filter: internals._filterIds, lanes, entries, lists };
}

describe('a card written before identities', () => {
  for (const [name, fixture] of Object.entries(FIXTURES)) {
    it(`reads the same: ${name}`, async () => {
      const card = await mount(fixture.config, fixture);
      await expect(`${JSON.stringify(visible(card), null, 2)}\n`).toMatchFileSnapshot(
        `./__snapshots__/identities-upgrade/${name}.txt`,
      );
    });
  }
});

describe('the summary', () => {
  /** The summary of a card, as written and then as a planted reading would make it. */
  async function both(
    fixture: Fixture,
    planted: Record<string, unknown>,
  ): Promise<[unknown, unknown]> {
    const before = visible(await mount(fixture.config, fixture));
    document.body.replaceChildren();
    localStorage.clear();
    return [before, visible(await mount({ ...fixture.config, ...planted }, fixture))];
  }

  it('moves where a leftover group: key is read as a unit', async () => {
    const fixture = FIXTURES['leftover-group-keys'];
    const entities = (fixture.config.entities as Array<Record<string, unknown>>).map((entry) =>
      typeof entry.group === 'string' ? { ...entry, belongs_to: entry.group.toLowerCase() } : entry,
    );
    const [before, after] = await both(fixture, {
      entities,
      identities: [
        { id: 'birthdays', kind: 'shared', name: 'Birthdays' },
        { id: 'ben', kind: 'shared', name: 'Ben' },
      ],
    });
    expect(after).not.toEqual(before);
  });

  it('moves where an implicit identity draws a face', async () => {
    const fixture = FIXTURES['one-calendar'];
    const [before, after] = await both(fixture, {
      entities: [{ entity: 'calendar.anna', belongs_to: 'anna' }],
      identities: [
        { id: 'anna', kind: 'person', name: 'Anna', color: 'var(--primary-color, #03a9f4)' },
      ],
    });
    expect(after).not.toEqual(before);
  });

  it('moves where a linked list is read as an identity of its own', async () => {
    const fixture = FIXTURES['linked-lists'];
    const lists = (fixture.config.todo_lists as Array<Record<string, unknown>>).map((list) =>
      list.entity === 'todo.anna' ? { ...list, belongs_to: 'own' } : list,
    );
    const [before, after] = await both(fixture, {
      todo_lists: lists,
      identities: [{ id: 'own', kind: 'shared', name: 'Anna' }],
    });
    expect(after).not.toEqual(before);
  });

  it('moves where each entry of a calendar is read as an identity of its own', async () => {
    const fixture = FIXTURES['family-anna'];
    const entities = (fixture.config.entities as Array<Record<string, unknown>>).map(
      (entry, index) =>
        entry.entity === 'calendar.family' ? { ...entry, belongs_to: `family_${index}` } : entry,
    );
    const [before, after] = await both(fixture, {
      entities,
      identities: [
        { id: 'family_3', kind: 'shared', name: 'Family' },
        { id: 'family_4', kind: 'shared', name: 'Family' },
      ],
    });
    expect(after).not.toEqual(before);
  });
});
