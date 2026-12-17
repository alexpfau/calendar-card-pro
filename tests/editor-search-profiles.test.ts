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
      expect(found(query), query).toContain('profile:anna | Calendars & Lists');
    }
    expect(found('groceries')).toContain('profile:family | Calendars & Lists');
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
});
