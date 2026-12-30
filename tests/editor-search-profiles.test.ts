/**
 * Profiles in search (backlog item 821): a profile's page is found by its name, its Home Assistant
 * person and what it holds; each of its own settings by its words; and a calendar's results lead
 * with its profile.
 */
import { describe, expect, it } from 'vitest';

import { searchIndex } from './helpers/search-index';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import * as Profiles from '../src/rendering/editor/profiles';
import { search } from '../src/rendering/editor/search';

const hass = {
  states: {
    'person.anna': {
      entity_id: 'person.anna',
      state: 'home',
      attributes: { friendly_name: 'Anna Berg' },
    },
    'calendar.work': {
      entity_id: 'calendar.work',
      state: 'off',
      attributes: { friendly_name: 'Office' },
    },
  },
} as unknown as Types.Hass;

const working = Profiles.open({
  config_version: 7,
  profiles: [
    { id: 'anna', name: 'Anna', person: 'person.anna', calendars: ['calendar.work'] },
    { id: 'family', name: 'Family', color: '#ff9800', todo_lists: ['todo.groceries'] },
  ],
}).working;
const config = { ...Config.DEFAULT_CONFIG, ...working } as unknown as Types.Config;

/** What a query finds, each row as its target and its trail. */
function found(query: string): string[] {
  return search(searchIndex(config, { workspace: 'list', hass, raw: working }), query).map(
    ({ entry }) => {
      const { target } = entry;
      const what =
        target.kind === 'profile'
          ? `profile:${target.id}${target.setting ? `.${target.setting}` : ''}`
          : target.kind;
      return `${what} | ${entry.crumbs.join(' › ')}`;
    },
  );
}

describe('profiles in search', () => {
  it('finds a profile’s page by its name, its person and the calendars it holds', () => {
    for (const query of ['Anna', 'Anna Berg', 'Office', 'calendar.work']) {
      expect(found(query), query).toContain('profile:anna | Profiles');
    }
    expect(found('groceries')).toContain('profile:family | Profiles');
    // Control: a word nothing holds finds no profile.
    expect(found('zebra').filter((row) => row.startsWith('profile'))).toEqual([]);
  });

  it('finds each profile’s own settings, under its name', () => {
    expect(found('who sees')).toEqual(
      expect.arrayContaining([
        'profile:anna.visibility | Anna',
        'profile:family.visibility | Family',
      ]),
    );
    expect(found('lane')).toContain('profile:family.lane | Family');
  });

  it('leads a calendar’s results with its profile', () => {
    expect(found('exclude')).toContain('entry-field | Anna › Office › Which Events');
  });

  it('lands on no chip, lane or conditions of a calendar’s or a list’s own (DESIGN A28)', () => {
    const targets = (query: string) =>
      search(searchIndex(config, { workspace: 'list', hass, raw: working }), query).flatMap(
        ({ entry }) =>
          entry.target.kind === 'entry-field' || entry.target.kind === 'todo-list-field'
            ? [entry.target.id]
            : [],
      );
    const removed = [
      'calendar:show_in_legend',
      'calendar:hidden_by_default',
      'calendar:lane',
      'calendar:visibility',
      'todo_list:lane_mode',
      'todo_list:link_calendar',
      'todo_list:lane',
      'todo_list:visibility',
    ];
    for (const query of [
      'lane',
      'calendar filter',
      'hidden by default',
      'who sees',
      'conditions',
    ]) {
      expect(
        targets(query).filter((id) => removed.includes(id)),
        query,
      ).toEqual([]);
    }
    // The control: the same search still lands on a calendar's own fields.
    expect(targets('exclude')).toContain('calendar:blocklist');
    // And on the profile's own, where they now live.
    expect(found('lane')).toContain('profile:anna.lane | Anna');
    expect(found('who sees')).toContain('profile:anna.visibility | Anna');
  });

  it('says a calendar’s and a list’s unset Own Color is their profile’s, by name', () => {
    const value = (query: string, kind: string, id: string) =>
      search(searchIndex(config, { workspace: 'list', hass, raw: working }), query).find(
        ({ entry }) => entry.target.kind === kind && 'id' in entry.target && entry.target.id === id,
      )?.entry.value;
    expect(value('own color', 'entry-field', 'calendar:accent_color_mode')).toBe('Same as Anna');
    expect(value('own color', 'todo-list-field', 'todo_list:color')).toBe('Same as Family');
  });
});

describe('Picture Size in search', () => {
  // The page draws Picture Size only for a picture or a person. A jump must not offer it where
  // that control is absent.
  const raw = {
    config_version: 7,
    profiles: [
      {
        id: 'anna',
        name: 'Anna',
        avatar: '/local/anna.png',
        avatar_size: '32px',
        calendars: ['calendar.work'],
      },
      { id: 'ben', name: 'Ben', avatar: 'person.anna', calendars: ['calendar.work'] },
      { id: 'leo', name: 'Leo', avatar: 'mdi:account', calendars: ['calendar.work'] },
      { id: 'family', name: 'Family', calendars: ['calendar.work'] },
    ],
  };
  const opened = Profiles.open(raw);
  const sized = { ...Config.DEFAULT_CONFIG, ...opened.working } as unknown as Types.Config;

  function sizedHits(query: string) {
    return search(searchIndex(sized, { workspace: 'list', hass, raw: opened.working }), query)
      .filter(({ entry }) => entry.target.kind === 'profile')
      .map(({ entry }) => {
        const target = entry.target;
        return target.kind === 'profile'
          ? { id: target.id, setting: target.setting, focus: target.focus }
          : undefined;
      });
  }

  it('finds Picture Size only where the page draws it', () => {
    const hits = sizedHits('picture size');
    expect(hits).toEqual(
      expect.arrayContaining([
        { id: 'anna', setting: 'avatar_size', focus: 'profile-avatar-size' },
        { id: 'ben', setting: 'avatar_size', focus: 'profile-avatar-size' },
      ]),
    );
    expect(hits.filter((hit) => hit?.id === 'leo' || hit?.id === 'family')).toEqual([]);
    expect(sizedHits('avatar_size').map((hit) => hit?.id)).toEqual(['anna', 'ben']);
  });
});

describe('filter switches while the calendar filter is off', () => {
  // The profile page draws those switches only while the toolbar shows a calendar filter.
  // A jump must not land on a control the page does not draw.
  function filterRows(
    toolbar: Record<string, unknown> | undefined,
    query: string,
    profile: Record<string, unknown> = { id: 'anna', name: 'Anna', calendars: ['calendar.work'] },
  ) {
    const raw = {
      config_version: 7,
      ...(toolbar === undefined ? {} : { toolbar }),
      profiles: [profile],
    };
    const opened = Profiles.open(raw);
    const config = {
      ...Config.DEFAULT_CONFIG,
      ...opened.working,
      ...(toolbar === undefined ? {} : { toolbar }),
    } as unknown as Types.Config;
    return search(searchIndex(config, { workspace: 'list', hass, raw }), query)
      .filter(({ entry }) => {
        const { target } = entry;
        return (
          target.kind === 'profile' &&
          (target.setting === 'show_in_legend' || target.setting === 'hidden_by_default')
        );
      })
      .map(({ entry }) => ({
        setting: entry.target.kind === 'profile' ? entry.target.setting : undefined,
        focus: entry.target.kind === 'profile' ? entry.target.focus : undefined,
        status: entry.status,
        needs: entry.needs,
        tag: entry.tag,
      }));
  }

  it('names the calendar filter they wait on, instead of a live jump', () => {
    // The toolbar is on, so the missing piece is the filter, not the toolbar itself.
    const rows = filterRows({ show: true, legend: false }, 'calendar filter');
    expect(rows.map((row) => row.setting)).toEqual(['show_in_legend']);
    expect(rows[0]).toMatchObject({
      focus: 'profile-filter',
      status: { kind: 'gated', by: 'card:toolbar.legend' },
      needs: 'a calendar filter in the toolbar',
      tag: 'Needs a calendar filter in the toolbar',
    });
    expect(filterRows({ show: true, legend: false }, 'hidden by default')[0]).toMatchObject({
      setting: 'hidden_by_default',
      status: { kind: 'gated', by: 'card:toolbar.legend' },
    });
  });

  it('waits on the toolbar when the toolbar itself is hidden', () => {
    // Show defaults to off, so a card that never wrote the toolbar waits on it too.
    expect(filterRows(undefined, 'hidden by default')[0]).toMatchObject({
      status: { kind: 'gated', by: 'card:toolbar.show' },
      needs: 'a calendar filter in the toolbar',
    });
    expect(filterRows({ show: false, legend: 'chips' }, 'hidden by default')[0]).toMatchObject({
      status: { kind: 'gated', by: 'card:toolbar.show' },
    });
  });

  it('stays a live jump while the filter is drawn', () => {
    expect(filterRows({ show: true }, 'calendar filter')[0]?.status).toEqual({ kind: 'live' });
    expect(filterRows({ show: true, legend: 'menu' }, 'calendar filter')[0]?.status).toEqual({
      kind: 'live',
    });
    expect(filterRows({ show: true, legend: 'chips' }, 'calendar filter')[0]?.status).toEqual({
      kind: 'live',
    });
  });

  it('waits on the profile’s own Show switch when the filter lists it out', () => {
    // The filter is drawn, so Show is on the page; Hidden by Default is not, until Show is on.
    const excluded = {
      id: 'anna',
      name: 'Anna',
      calendars: ['calendar.work'],
      show_in_legend: false,
    };
    const hidden = filterRows({ show: true, legend: 'menu' }, 'hidden by default', excluded)[0];
    expect(hidden).toMatchObject({
      setting: 'hidden_by_default',
      focus: 'profile-filter',
      status: { kind: 'gated', by: 'calendar:show_in_legend' },
      needs: 'Show in Calendar Filter',
      tag: 'Needs Show in Calendar Filter',
    });
    expect(
      filterRows({ show: true, legend: 'menu' }, 'calendar filter', excluded)[0]?.status,
    ).toEqual({
      kind: 'live',
    });
  });

  it('waits on Calendar Filter on a lists-only card too', () => {
    const lists = { id: 'anna', name: 'Anna', todo_lists: ['todo.groceries'] };
    expect(filterRows({ show: true, legend: false }, 'hidden by default', lists)).toEqual([
      expect.objectContaining({
        setting: 'hidden_by_default',
        status: { kind: 'gated', by: 'card:toolbar.legend' },
        tag: 'Needs a calendar filter in the toolbar',
      }),
    ]);
    expect(filterRows({ show: true, legend: false }, 'calendar filter', lists)[0]).toMatchObject({
      setting: 'show_in_legend',
      status: { kind: 'gated', by: 'card:toolbar.legend' },
    });
    // The toolbar switch is still drawn, so a hidden toolbar keeps waiting on it.
    expect(filterRows({ show: false }, 'hidden by default', lists)[0]?.status).toEqual({
      kind: 'gated',
      by: 'card:toolbar.show',
    });
  });

  it('reads a lane as the card does before naming its profile, spaces and all', () => {
    const shared = Profiles.open({
      config_version: 7,
      profiles: [
        { id: 'demo_leo', calendars: [{ entity: 'calendar.work', name: 'Leo' }] },
        { id: 'ben', name: 'Ben', lane: ' demo_leo ' },
      ],
    }).working;
    const card = { ...Config.DEFAULT_CONFIG, ...shared } as unknown as Types.Config;
    const lane = search(searchIndex(card, { workspace: 'list', hass, raw: shared }), 'lane').find(
      ({ entry }) =>
        entry.target.kind === 'profile' &&
        entry.target.id === 'ben' &&
        entry.target.setting === 'lane',
    );
    expect(lane?.entry.value).toBe('Leo');
  });

  it('names the profile a lane is shared with, never its id (backlog item 1068)', () => {
    const shared = Profiles.open({
      config_version: 7,
      profiles: [
        { id: 'demo_leo', calendars: [{ entity: 'calendar.work', name: 'Leo' }] },
        { id: 'ben', name: 'Ben', lane: 'demo_leo' },
      ],
    }).working;
    const card = { ...Config.DEFAULT_CONFIG, ...shared } as unknown as Types.Config;
    const lane = search(searchIndex(card, { workspace: 'list', hass, raw: shared }), 'lane').find(
      ({ entry }) =>
        entry.target.kind === 'profile' &&
        entry.target.id === 'ben' &&
        entry.target.setting === 'lane',
    );
    expect(lane?.entry.value).toBe('Leo');
  });
});
