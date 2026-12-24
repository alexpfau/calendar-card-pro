/**
 * Cards written before people and shared spaces, and a summary of what a viewer sees of them: the
 * chips (name, color, face, From line, state), the menu, the ids the filter can hide, the lanes
 * (name, color, marks), each entry's color, mark and lane, and each list's name, color and mark.
 * `tests/identities-upgrade.test.ts` holds this tree's reading of them to v7.1.0's, and
 * `tests/editor-conversion-card.test.ts` holds what converting them changes.
 *
 * A test file using it mocks `src/utils/todos-loader` so `todos.js` loads from source, installs a
 * `Recorder` and uses fake timers, as those two do. Every name is invented.
 */

import { vi } from 'vitest';

import { fakeTodoHass } from './todo-fakes';
import { deliverWidth, settle } from './zero-impact';
import type * as Types from '../../src/config/types';
import { entryAvatar, profileAvatar } from '../../src/rendering/avatar';
import type { AvatarData } from '../../src/todos/avatar';
import * as EventUtils from '../../src/utils/events';

export type Card = HTMLElement & {
  setConfig(config: Record<string, unknown>): void;
  hass?: Types.Hass;
  updateComplete: Promise<unknown>;
};

/** What a card holds the summary reads. */
export interface CardInternals {
  config: Types.Config;
  effectiveConfig: Types.Config;
  _calendarFilter: { filterIds: string[] };
  _lanes: {
    lanesDrawn: ReadonlyArray<{ key: string }>;
    laneHeadings(lanes: unknown): Array<{
      key: string;
      name: string;
      accent: string;
      labels: Array<{ value: string }>;
      avatar?: { data: AvatarData };
    }>;
  };
  _todos?: {
    chrome?(host: unknown): {
      lists: Array<{ id: string; name: string; color: string; label?: unknown }>;
    };
  };
  _todoHost: unknown;
}

export interface Fixture {
  readonly config: Record<string, unknown>;
  readonly names: Readonly<Record<string, string>>;
  /** The people Home Assistant holds a picture for. */
  readonly pictures?: ReadonlyArray<string>;
  /** The signed-in user. */
  readonly user?: string;
}

export const FAMILY: Fixture = {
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

export const FIXTURES: Readonly<Record<string, Fixture>> = {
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

/**
 * Home Assistant with the fixture's calendars, lists and people, Ben's calendar in purple in its
 * registry, and the fixture's viewer signed in.
 *
 * @param fixture - The card
 * @returns The `hass`
 */
export function home(fixture: Fixture): Types.Hass {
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
export async function mount(config: Record<string, unknown>, fixture: Fixture): Promise<Card> {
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
export const custom = (element: Element): string =>
  (element.getAttribute('style') ?? '')
    .replace(/^.*--calendar-card-legend-color:\s*/, '')
    .replace(/;?\s*$/, '');

/**
 * An avatar as the summary keeps it: what it draws, in its color.
 *
 * @param data - The avatar, where one is drawn
 * @returns The avatar, or null
 */
function avatarOf(data: AvatarData | undefined): string | null {
  if (data === undefined) return null;
  const { shape } = data;
  const drawn =
    shape.kind === 'picture'
      ? shape.src
      : shape.kind === 'icon'
        ? shape.icon
        : shape.kind === 'emoji'
          ? shape.text
          : shape.letters;
  return `${shape.kind} ${drawn}${data.color === undefined ? '' : ` ${data.color}`}`;
}

/**
 * The avatar ahead of a list's to-dos (`todos/list-avatar.ts`): its profile's, unless the list
 * writes `show_avatar: false`, or is that profile alone under its own name with nothing written.
 *
 * @param config - The card's configuration
 * @param id - The list
 * @param name - The list's name
 * @param hass - Home Assistant
 * @returns The avatar, or undefined
 */
function listAvatarOf(
  config: Types.Config,
  id: string,
  name: string,
  hass: Types.Hass | undefined,
): AvatarData | undefined {
  const written = (Array.isArray(config.todo_lists) ? config.todo_lists : []).find(
    (list) =>
      typeof list === 'object' && list !== null && (list as { entity?: unknown }).entity === id,
  ) as { show_avatar?: unknown } | undefined;
  if (written?.show_avatar === false) return undefined;
  const owner = config._profiles?.lists[id]?.owner;
  const profile = config._profiles?.profiles.find((each) => each.id === owner);
  if (profile === undefined) return undefined;
  const fold = (text: string | undefined) => (text ?? '').trim().toLowerCase();
  const alone =
    written?.show_avatar !== true &&
    profile.calendars.length === 0 &&
    profile.lists.length <= 1 &&
    profile.avatar === undefined &&
    profile.person === undefined &&
    fold(name) === fold(profile.name ?? name);
  return alone ? undefined : profileAvatar(profile, config, hass);
}

/**
 * What a viewer sees of a card's identities, as plain data.
 *
 * @param card - The card
 * @returns The summary
 */
export function visible(card: Card): unknown {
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
    // The label alone: the avatar or icon before it is drawn, not read (A40).
    label: row.querySelector('.legend-menu-label')?.textContent?.replace(/\s+/g, ' ').trim(),
    color: custom(row),
  }));
  const lanes = internals._lanes.laneHeadings(internals._lanes.lanesDrawn).map((head) => ({
    key: head.key,
    name: head.name,
    accent: head.accent,
    marks: head.labels.map((label) => label.value),
    avatar: avatarOf(head.avatar?.data),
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
      avatar: avatarOf(entryAvatar(entry, config, hass)?.data),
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
    avatar: avatarOf(listAvatarOf(config, list.id, list.name, hass)),
  }));
  return { chips, menu, filter: internals._calendarFilter.filterIds, lanes, entries, lists };
}
