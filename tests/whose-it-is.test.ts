/**
 * Every event and every to-do says whose it is to a screen reader (backlog item 783), once: its
 * profile, and its calendar or list too where the profile holds several, whatever its row draws.
 * Each case is a whole card, read as assistive technology names its controls: a control's own
 * `aria-label`, else its text, what is hidden from assistive technology left out.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW } from './fixtures';
import { pushed } from './helpers/todo-fakes';
import { mountStory, settle, shadow } from './story-card';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import { cardStyles } from '../src/rendering/styles';
import { ownerAndSource, saysName } from '../src/todos/names';
import { announce, eventOwners } from '../src/utils/label-names';

afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

const at = (hour: number, day = 17) => new Date(Date.UTC(2026, 5, day, hour)).toISOString();
const timed = (summary: string, hour: number, day = 17) => ({
  summary,
  start: { dateTime: at(hour, day) },
  end: { dateTime: at(hour + 1, day) },
});

const PAYLOAD = {
  'calendar.anna': [timed('Dentist', 11), timed('Concert', 16, 18)],
  'calendar.anna_job': [timed('Standup', 12)],
  'calendar.ben': [
    timed('Gym', 14, 18),
    timed('Concert', 16, 18),
    { summary: 'Trip', start: { date: '2026-06-17' }, end: { date: '2026-06-18' } },
  ],
};

const named = (id: string, name: string, extra: object = {}) => ({
  entity_id: id,
  state: 'on',
  attributes: { friendly_name: name, ...extra },
});
const STATES = {
  'person.anna': named('person.anna', 'Anna Berg', { entity_picture: '/api/image/anna.png' }),
  'calendar.anna': named('calendar.anna', 'Private'),
  'calendar.anna_job': named('calendar.anna_job', 'Job'),
  'calendar.ben': named('calendar.ben', 'Ben'),
};

type Look = Record<string, unknown>;
const anna = (look: Look = {}, job: Look = look) => ({
  id: 'anna',
  name: 'Anna',
  calendars: [
    { entity: 'calendar.anna', ...look },
    { entity: 'calendar.anna_job', ...job },
  ],
});
const annaAlone = (look: Look = {}) => ({
  id: 'anna',
  name: 'Anna',
  calendars: [{ entity: 'calendar.anna', ...look }],
});
const ben = (look: Look = {}) => ({
  id: 'ben',
  name: 'Ben',
  calendars: [{ entity: 'calendar.ben', ...look }],
});
const OFF = { show_avatar: false };

async function mount(
  config: Look,
  items: object = {},
  payload: object = PAYLOAD,
): Promise<ShadowRoot> {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(FROZEN_NOW);
  const card = await mountStory(
    {
      type: 'custom:calendar-card-pro-dev',
      days_to_show: 2,
      event_tap_action: { action: 'details' },
      ...config,
    },
    { payload: payload as never, states: STATES as never, todoItems: items as never },
  );
  await settle(card);
  return shadow(card);
}

/** What an element says: its name, else its text and its pictures' names, in order. */
function said(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? '';
  if (!(node instanceof Element) || node.getAttribute('aria-hidden') === 'true') return '';
  const label = node.getAttribute('aria-label') ?? node.getAttribute('alt');
  if (label !== null) return ` ${label} `;
  return [...node.childNodes].map(said).join('');
}

/** The names of every control (an inline label's own box parts it from the title on screen) and every named block holding a title, in order. */
function names(root: ParentNode, title: string): string[] {
  return [...root.querySelectorAll('[role="button"], button, input')]
    .map((control) =>
      said(control)
        .replace(/[\u2066-\u2069\u200e\u200f]/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((name) => name.includes(title));
}

const VIEWS = ['list', 'column', 'grid', 'month'] as const;

describe.each(['list', 'column'] as const)('a trip over several days, in %s', (view) => {
  it('says on every day whose it is and which of its days that is', async () => {
    const trip = { summary: 'Camp', start: { date: '2026-06-17' }, end: { date: '2026-06-20' } };
    for (const look of [OFF, {}, { ...OFF, label: '🏕️ Ben' }]) {
      const root = await mount(
        {
          view,
          days_to_show: 3,
          split_multiday_events: true,
          profiles: [annaAlone(look), ben(look)],
        },
        {},
        { 'calendar.ben': [trip] },
      );
      const rows = names(root, 'Camp');
      expect(rows).toHaveLength(3);
      for (const row of rows) expect(row.match(/Ben/g)).toHaveLength(1);
      expect(rows[1]).toMatch(/Camp,? Day 2 of 3$/);
      expect(rows[2]).toMatch(/Camp,? Day 3 of 3$/);
      document.body.replaceChildren();
    }
  });
});

describe.each(VIEWS)('whose an event is, in %s', (view) => {
  it('is said where neither a face nor a label is drawn', async () => {
    const root = await mount({ view, profiles: [anna(OFF), ben(OFF)] });
    expect(names(root, 'Dentist')[0]).toMatch(/^Anna, Private, Dentist/);
    expect(names(root, 'Standup')[0]).toMatch(/^Anna, Job, Standup/);
    expect(names(root, 'Gym')[0]).toMatch(/^Ben, Gym/);
    expect(names(root, 'Trip')[0]).toMatch(/^Ben, Trip/);
  });

  it('is said on a card written before profiles', async () => {
    const root = await mount({ view, entities: ['calendar.anna', 'calendar.ben'] });
    expect(names(root, 'Dentist')[0]).toMatch(/^Private, Dentist/);
    expect(names(root, 'Gym')[0]).toMatch(/^Ben, Gym/);
  });

  it('is said once where a face says it, and the calendar with it where there are several', async () => {
    const root = await mount({ view, profiles: [anna(), ben()] });
    expect(root.querySelector('.ccp-avatar')).not.toBeNull();
    expect(names(root, 'Gym')[0]).toMatch(/^Ben,? Gym/);
    expect(names(root, 'Gym')[0].match(/Ben/g)).toHaveLength(1);
    expect(names(root, 'Standup')[0]).toMatch(/^Anna, Job, Standup/);
    expect(names(root, 'Standup')[0].match(/Anna/g)).toHaveLength(1);
  });

  it('is said once where a visible label says it, and beside one that does not', async () => {
    const root = await mount({
      view,
      profiles: [annaAlone({ ...OFF, label: '👩 Anna' }), ben({ ...OFF, label: 'Sports' })],
    });
    expect(names(root, 'Dentist')[0].match(/Anna/g)).toHaveLength(1);
    expect(names(root, 'Gym')[0]).toMatch(/^Ben, Sports,? ?Gym/);
  });

  it('is said once where a face and a label both draw it', async () => {
    const root = await mount({
      view,
      profiles: [annaAlone({ label: '👩 Anna' }), ben({ label: 'Ben' })],
    });
    expect(names(root, 'Dentist')[0].match(/Anna/g)).toHaveLength(1);
    expect(names(root, 'Gym')[0].match(/Ben/g)).toHaveLength(1);
    // Both are still drawn.
    expect(root.querySelector('.ccp-avatar')).not.toBeNull();
    const labels = [...root.querySelectorAll('.calendar-label')].map((each) => each.textContent);
    expect(labels).toEqual(expect.arrayContaining(['👩 Anna', 'Ben']));
  });

  it('is said beside a rule’s label, which is a style and not the owner', async () => {
    const rules = [{ words: 'Dentist', label: 'Anna health' }];
    const root = await mount({ view, profiles: [annaAlone({ ...OFF, rules }), ben(OFF)] });
    expect(names(root, 'Dentist')[0]).toMatch(/^Anna, Anna health,? ?Dentist/);
  });

  it('names everyone a merged duplicate came from', async () => {
    for (const look of [OFF, {}]) {
      const root = await mount({
        view,
        filter_duplicates: true,
        profiles: [annaAlone(look), ben(look)],
      });
      expect(names(root, 'Concert')).toHaveLength(1);
      expect(names(root, 'Concert')[0]).toMatch(/^Anna, Ben,? Concert/);
      document.body.replaceChildren();
    }
  });

  it('is all a private event adds to its time', async () => {
    const root = await mount({ view, profiles: [annaAlone({ ...OFF, private: true }), ben(OFF)] });
    expect(names(root, 'Dentist')).toEqual([]);
    expect(names(root, 'Private')[0]).toMatch(/^Anna, Private[ ,]*[\d:]+/);
  });

  it('is left out on a card of one calendar, where it is the same on every event', async () => {
    const root = await mount({ view, profiles: [annaAlone(OFF)] });
    expect(names(root, 'Dentist')[0]).toMatch(/^Dentist/);
    expect(root.querySelector('.label-name')).toBeNull();
  });
});

describe('whose an event is, where its profile draws a person', () => {
  const household = { ...annaAlone(), name: 'Household', person: 'person.anna' };

  it.each(VIEWS)('is the profile’s name, never the person’s, in %s', async (view) => {
    for (const look of [{}, { avatar: 'person.anna' }]) {
      const root = await mount({ view, profiles: [{ ...household, ...look }, ben()] });
      expect(root.querySelector('.ccp-avatar-picture')).not.toBeNull();
      expect(names(root, 'Dentist')[0]).toMatch(/^Household,? Dentist/);
      // Where a row leaves it to the face, the face says it: no text stands in for a wrong name.
      const faces = [...root.querySelectorAll('.ccp-avatar-picture:not([aria-hidden])')];
      if (view === 'list' || view === 'column') expect(faces).not.toEqual([]);
      for (const face of faces) expect(said(face).trim()).toBe('Household');
    }
  });

  it('is left to a face only where the face is read by the owner’s name', () => {
    const event = { summary: 'Zoo', _entityId: 'calendar.anna' } as never;
    const owner = { id: 'a', name: 'Household', calendar: 'X', several: false, alone: false };
    const says = (name: string, labels: object[] = []) =>
      announce(event, [owner], labels as never, [{ id: 'a', name }]);
    expect(says('Household').drawn).toBe(true);
    expect(says('Anna Berg')).toEqual({ names: ['Household'], drawn: false });
    // Nor beside a label that is: the face would still say another name.
    expect(says('Anna Berg', [{ value: 'Household', type: 'text' }]).drawn).toBe(false);
  });
});

describe('whose an event is, in a lane', () => {
  it.each(['list', 'column'] as const)('is said by the event, not twice, in %s', async (view) => {
    for (const look of [OFF, {}]) {
      const root = await mount({ view, lanes: true, profiles: [annaAlone(look), ben(look)] });
      expect(names(root, 'Gym')[0]).toMatch(/^Ben, Gym/);
      const gym = [...root.querySelectorAll('[role="button"]')].find((each) =>
        each.textContent?.includes('Gym'),
      )!;
      expect(gym.getAttribute('aria-describedby')).toMatch(/^\S+$/);
      document.body.replaceChildren();
    }
  });

  it('leaves the header describing an event of one of several who share it', async () => {
    const root = await mount({
      view: 'list',
      lanes: true,
      profiles: [
        { ...annaAlone(OFF), lane: 'Parents' },
        { ...ben(OFF), lane: 'Parents' },
      ],
    });
    const gym = [...root.querySelectorAll('[role="button"]')].find((each) =>
      each.textContent?.includes('Gym'),
    );
    if (root.querySelector('.lane-header')) {
      expect(gym!.getAttribute('aria-describedby')).toMatch(/calendar-card-lane-0$/);
    }
    expect(names(root, 'Gym')[0]).toMatch(/^Ben, Gym/);
  });
});

describe('whose a to-do is', () => {
  const lists = {
    'todo.anna': [
      pushed('a1', 'Buy stamps', { due: '2026-06-17' }),
      pushed('a2', 'Call Leo', { due: '2026-06-17', description: 'CCP-META/1: assignee=ben' }),
    ],
    'todo.bins': [pushed('b1', 'Bins out', { due: '2026-06-17' })],
    'todo.shop': [pushed('s1', 'Milk', { due: '2026-06-17' })],
  };
  const quiet = (entity: string) => ({ entity, ...OFF });
  const PROFILES = [
    { ...annaAlone(OFF), todo_lists: [quiet('todo.anna')] },
    ben(OFF),
    { id: 'home', name: 'Household', todo_lists: [quiet('todo.bins'), quiet('todo.shop')] },
  ];

  it.each(['list', 'column', 'grid', 'month'] as const)(
    'is said in its name, in %s',
    async (view) => {
      const root = await mount({ view, profiles: PROFILES, month: { height: '900px' } }, lists);
      const stamps = names(root, 'Buy stamps');
      // A dense day keeps some of them behind its "+N more".
      if (view === 'list' || view === 'column') expect(stamps.length).toBeGreaterThan(0);
      for (const name of stamps) expect(name).toMatch(/\bAnna\b/);
      for (const name of names(root, 'Bins out')) expect(name).toMatch(/Household, todo\.bins/);
      // Given to someone, it is theirs, and its list's owner is not said to have it.
      for (const name of names(root, 'Call Leo')) {
        expect(name).toContain('assigned to Ben');
        expect(name).not.toMatch(/\bAnna\b/);
      }
    },
  );

  it('is said in a lane of its own profile, given to it there', async () => {
    const mine = {
      'todo.anna': [
        pushed('a1', 'Buy stamps', { due: '2026-06-17', description: 'CCP-META/1: assignee=anna' }),
      ],
    };
    const root = await mount({ view: 'list', lanes: true, profiles: PROFILES.slice(0, 2) }, mine);
    for (const name of names(root, 'Buy stamps')) expect(name).toContain('assigned to Anna');
    expect(names(root, 'Buy stamps').length).toBeGreaterThan(0);
  });

  it('is left to its description on a card of one list', async () => {
    const root = await mount(
      { view: 'list', profiles: [{ id: 'anna', name: 'Anna', todo_lists: ['todo.anna'] }] },
      { 'todo.anna': [pushed('a1', 'Buy stamps', { due: '2026-06-17' })] },
    );
    for (const name of names(root, 'Buy stamps')) expect(name).not.toContain('Anna');
  });
});

describe('the owners of an event', () => {
  const { config: read, profiles } = Config.readProfileConfig({
    config_version: 7,
    profiles: [
      { id: 'family', name: 'Family', calendars: ['calendar.ben'] },
      { id: 'anna', name: 'Anna', calendars: ['calendar.anna', 'calendar.anna_job'] },
    ],
  });
  const config = Config.mergeConfig(
    Config.DEFAULT_CONFIG as unknown as Record<string, unknown>,
    read,
  ) as unknown as Types.Config;
  config.entities = Config.normalizeEntities(config.entities);
  Config.applyProfiles(config, profiles!);
  const entry = (entity: string) =>
    (config.entities as Types.EntityConfig[]).find((each) => each.entity === entity)!;
  const event = {
    summary: 'Zoo',
    _entityId: 'calendar.anna',
    _matchedConfig: entry('calendar.anna'),
  };
  const hassNaming = (name: string) =>
    ({
      states: { ...STATES, 'calendar.anna': named('calendar.anna', name) },
    }) as unknown as Types.Hass;

  it('are read once while Home Assistant stays, and again once it does not', () => {
    const hass = hassNaming('Sports');
    const [first] = eventOwners(event as never, config, hass);
    expect(first).toMatchObject({ name: 'Anna', calendar: 'Sports', several: true });
    expect(eventOwners(event as never, config, hass)[0]).toBe(first);
    expect(eventOwners(event as never, config, hassNaming('School'))[0].calendar).toBe('School');
  });

  it('read no more of Home Assistant than they say, once for every view', () => {
    const read: string[] = [];
    const states = new Proxy(STATES as Record<string, unknown>, {
      get: (all, id: string) => (read.push(id), all[id]),
    });
    const hass = { states } as unknown as Types.Hass;
    const own = { ...event, _entityId: 'calendar.ben', _matchedConfig: entry('calendar.ben') };
    // A profile's name alone, where it holds one calendar: nothing to read, of it or of the others.
    const [family] = eventOwners(own as never, config, hass);
    expect(announce(own as never, [family], []).names).toEqual(['Family']);
    expect(read).toEqual([]);
    // Its calendars' names where it holds two, read once for the views' own configurations too.
    for (const view of [config, { ...config, days_to_show: 9 }]) {
      const owners = eventOwners(event as never, view, hass);
      expect(announce(event as never, owners, []).names).toEqual(['Anna', 'Private']);
    }
    expect(read).toEqual(['calendar.anna', 'calendar.anna_job']);
  });

  it('are read again for other profiles, lists or no Home Assistant at all', () => {
    const hass = hassNaming('Sports');
    const renamed = config._profiles!.profiles.map((each) => ({ ...each, name: 'Zoe' }));
    const others = { ...config, _profiles: { ...config._profiles!, profiles: renamed } };
    expect(eventOwners(event as never, others, hass)[0].name).toBe('Zoe');
    const [first] = eventOwners(event as never, config, hass);
    expect(eventOwners(event as never, { ...config }, hass)[0]).toBe(first);
    const lists = { ...config, todo_lists: [] } as unknown as Types.Config;
    expect(eventOwners(event as never, lists, hass)[0]).not.toBe(first);
    const bare = { entities: ['calendar.x'] } as unknown as Types.Config;
    expect(eventOwners({ _entityId: 'calendar.x' } as never, bare)[0].name).toBe('calendar.x');
  });

  it('are each named, one whose name another’s calendar holds included', () => {
    const merged = {
      ...event,
      _mergedFrom: [
        { entityId: 'calendar.ben', config: entry('calendar.ben') },
        { entityId: 'calendar.anna', config: entry('calendar.anna') },
      ],
    };
    const owners = eventOwners(merged as never, config, hassNaming('Anna and Family'));
    expect(announce(merged as never, owners, []).names).toEqual(['Family', 'Anna and Family']);
  });
});

describe('what a day holds, in the words of its name', () => {
  const heldOn = async (config: Look) => {
    const due = { due: '2026-06-17' };
    const items = { 'todo.groceries': [pushed('m', 'Milk', due), pushed('b', 'Bread', due)] };
    const { host } = await mount({ view: 'month', ...config }, items);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const card = host as any;
    return card
      ._countDays(card._shownEvents, new Date(2026, 5, 17), 2)
      .map(({ says }: { says: string }) => says);
  };

  it('says each owner once, with all that is theirs by calendar and list', async () => {
    const list = { todo_lists: [{ entity: 'todo.groceries', name: 'Groceries' }] };
    expect(await heldOn({ profiles: [{ ...anna(), ...list }, ben()] })).toEqual([
      'Ben: Trip, Anna, Private: Dentist, Job: Standup, Groceries: Milk, Bread',
      'Ben: Gym, Concert, Anna, Private: Concert',
    ]);
    expect((await heldOn({ profiles: [{ ...annaAlone(), ...list }, ben()] }))[0]).toBe(
      'Ben: Trip, Anna: Dentist, Groceries: Milk, Bread',
    );
  });

  it('says nobody where everything is one calendar’s', async () => {
    expect(await heldOn({ profiles: [annaAlone()] })).toEqual(['Dentist', 'Concert']);
  });
});

describe('names', () => {
  it('are said by words that hold them whole', () => {
    expect(saysName('👩 Anna', 'anna')).toBe(true);
    expect(saysName("Anna's calendar", 'Anna')).toBe(true);
    expect(saysName('Annabel', 'Anna')).toBe(false);
    expect(saysName('Joanna and Anna', 'Anna')).toBe(true);
    expect(saysName('calendar.anna', 'Anna')).toBe(false);
    expect(ownerAndSource('Anna', 'Anna Work')).toEqual(['Anna Work']);
    expect(ownerAndSource('Anna', 'Job')).toEqual(['Anna', 'Job']);
  });

  it('are read out, never drawn, and never copied with a row', () => {
    const rule = cardStyles.cssText.match(/\.label-name\s*\{([^}]*)\}/)?.[1];
    expect(rule).toMatch(/[^-]user-select:\s*none;/);
    expect(rule).toMatch(/-webkit-user-select:\s*none;/);
    expect(rule).toMatch(/position:\s*absolute;/);
    expect(rule).toMatch(/clip-path:\s*inset\(50%\);/);
  });
});
