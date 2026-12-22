/**
 * A calendar's `rules` give its events a label and a color by the words in their titles.
 *
 * The rules are applied while events are processed, as a copy of the entry each event carries in
 * `_matchedConfig` (`events.ts` › `entryForTitle`), so every reader of that stamp draws the rule's
 * look. These cases pin what a rule decides and what it leaves to the calendar: which rule wins,
 * how its words match, its label over the calendar's, its color over the calendar's and the
 * profile's, and the places a copy of an entry must still count and sort as the entry.
 */
import { render as litRender } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW, buildConfig } from './fixtures';
import * as Config from '../src/config/config';
import { flattenProfiles } from '../src/config/profiles';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import * as Grid from '../src/rendering/grid';
import * as Render from '../src/rendering/render';
import * as EventUtils from '../src/utils/events';
import * as Logger from '../src/utils/logger';
import * as TemplateValues from '../src/utils/template-values';
import * as WordMatch from '../src/utils/word-match';

vi.mock('../src/utils/word-match', async (importOriginal) => {
  const original = await importOriginal<typeof import('../src/utils/word-match')>();
  return { ...original, wordPattern: vi.fn(original.wordPattern) };
});

/** A timed event on 17 June 2026 (`FROZEN_NOW`'s day) on one calendar. */
function event(summary: string, entityId = 'calendar.family', hour = 12): Types.CalendarEventData {
  const at = String(hour).padStart(2, '0');
  return {
    summary,
    start: { dateTime: `2026-06-17T${at}:00:00.000Z` },
    end: { dateTime: `2026-06-17T${at}:30:00.000Z` },
    _entityId: entityId,
  };
}

/** Each title's matched entry after processing, in order. */
function matched(
  entities: Types.Config['entities'],
  titles: string[],
  overrides: Partial<Types.Config> = {},
): Array<Types.EntityConfig | undefined> {
  const config = buildConfig({ entities, ...overrides });
  return EventUtils.processEvents(
    titles.map((title, index) => event(title, 'calendar.family', 12 + index)),
    config,
  ).map((each) => each._matchedConfig);
}

const RULES: Types.TitleRule[] = [
  { words: 'swim', label: 'mdi:swim' },
  { words: 'meeting', label: 'mdi:briefcase' },
  { words: 'birthday', label: '🎂', color: '#e91e63' },
  { words: 'garbage|recycling', label: 'mdi:trash-can', color: '#43a047' },
];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_NOW);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('normalizing rules', () => {
  it('keeps a rule with words and drops what the card cannot read', () => {
    expect(
      Config.normalizeRules([
        { words: 'swim', label: 'mdi:swim', color: ' red ', extra: 1 },
        { words: 'U:', match: 'start' },
        { words: 'gym', match: 'anywhere', label: ['person.anna', { tag: 'Gym' }] },
        { words: 'x', match: 'sideways', label: '', color: 3 },
        { words: 'y', label: [] },
        { words: '   ', label: 'mdi:x' },
        { label: 'mdi:x' },
        'swim',
        null,
      ]),
    ).toEqual([
      { words: 'swim', label: 'mdi:swim', color: 'red' },
      { words: 'U:', match: 'start' },
      { words: 'gym', label: ['person.anna', { tag: 'Gym' }] },
      { words: 'x' },
      { words: 'y', label: [] },
    ]);
  });

  it('reads no rules as none at all, so an entry without them is unchanged', () => {
    expect(Config.normalizeRules(undefined)).toBeUndefined();
    expect(Config.normalizeRules([])).toBeUndefined();
    expect(Config.normalizeRules({ words: 'swim' })).toBeUndefined();
    expect(Config.normalizeRules([{ words: '' }])).toBeUndefined();
    const [entry] = Config.normalizeEntities([{ entity: 'calendar.family', label: '👪' }]);
    expect(JSON.stringify(entry)).toBe('{"entity":"calendar.family","label":"👪"}');
  });

  it('reaches the entry from a profile calendar', () => {
    const flat = flattenProfiles(
      [{ name: 'Family', calendars: [{ entity: 'calendar.family', rules: RULES }] }],
      undefined,
    );
    expect(Config.normalizeEntities(flat.entities)[0].rules).toEqual(RULES);
  });
});

describe('which rule an event takes', () => {
  const entities = [{ entity: 'calendar.family', label: '👪', rules: RULES }];

  it('gives each event the label of the first rule its title holds', () => {
    const labels = matched(entities, [
      'Swim practice',
      'Team meeting',
      'Swim meeting',
      "Ben's birthday",
      'Recycling day',
      'Dentist',
    ]).map((entry) => entry?.label);
    expect(labels).toEqual(['mdi:swim', 'mdi:briefcase', 'mdi:swim', '🎂', 'mdi:trash-can', '👪']);
  });

  it('follows the order of the rules, not of the words in the title', () => {
    const swapped = [{ entity: 'calendar.family', rules: [RULES[1], RULES[0]] }];
    expect(matched(swapped, ['Swim meeting'])[0]?.label).toBe('mdi:briefcase');
  });

  it('matches regardless of case, and outside ASCII', () => {
    const rules = [{ words: 'café', label: '☕' }];
    expect(
      matched([{ entity: 'calendar.family', rules }], ['CAFÉ with Anna', 'cafe']).map(
        (entry) => entry?.label,
      ),
    ).toEqual(['☕', undefined]);
  });

  it('matches whole words, or at the start, where a rule says so', () => {
    const rules: Types.TitleRule[] = [
      { words: 'u:', match: 'start', label: 'U' },
      { words: 'swim', match: 'whole_words', label: 'mdi:swim' },
    ];
    expect(
      matched(
        [{ entity: 'calendar.family', rules }],
        ['U: dentist', 'Menu: pasta', 'Swim', 'Swimming'],
      ).map((entry) => entry?.label),
    ).toEqual(['U', undefined, 'mdi:swim', undefined]);
  });

  it('matches a code ending in punctuation with no space after it', () => {
    const rules: Types.TitleRule[] = [{ words: 'UB:', match: 'start', label: 'U' }];
    expect(
      matched([{ entity: 'calendar.family', rules }], ['UB:Dentist', 'UB: Lunch', 'UBahn']).map(
        (entry) => entry?.label,
      ),
    ).toEqual(['U', 'U', undefined]);
  });

  it('reads its words as a pattern, as allowlist does', () => {
    const rules = [{ words: '^(pe|gym)\\b', label: 'mdi:run' }];
    expect(
      matched([{ entity: 'calendar.family', rules }], ['PE kit', 'Gym class', 'Big gym']).map(
        (entry) => entry?.label,
      ),
    ).toEqual(['mdi:run', 'mdi:run', undefined]);
  });

  it('lets a rule that sets nothing keep the calendar look and stop the rules after it', () => {
    const rules = [{ words: 'swim meeting' }, ...RULES];
    const [first, second] = matched(
      [{ entity: 'calendar.family', label: '👪', rules }],
      ['Swim meeting', 'Swim practice'],
    );
    expect(first?.label).toBe('👪');
    expect(first?._matchedRule).toBeUndefined();
    expect(second?.label).toBe('mdi:swim');
  });

  it('matches no rule on an event without a title', () => {
    const rules = [{ words: '.*', label: 'mdi:help' }];
    expect(matched([{ entity: 'calendar.family', rules }], [''])[0]?.label).toBeUndefined();
  });

  it('does nothing on a private entry', () => {
    const [entry] = matched(
      [{ entity: 'calendar.family', private: true, label: '🔒', rules: RULES }],
      ['Swim practice'],
    );
    expect(entry?.label).toBe('🔒');
    expect(entry?._matchedRule).toBeUndefined();
  });

  it('never shows or hides an event', () => {
    const titles = ['Swim', 'Dentist', 'Birthday'];
    expect(matched([{ entity: 'calendar.family', rules: RULES }], titles)).toHaveLength(3);
    expect(
      matched([{ entity: 'calendar.family', allowlist: 'swim', rules: RULES }], titles),
    ).toHaveLength(1);
  });

  it('stamps one copy per entry and rule, across processing runs', () => {
    const config = buildConfig({ entities: [{ entity: 'calendar.family', rules: RULES }] });
    const first = EventUtils.processEvents([event('Swim')], config)[0]._matchedConfig;
    const again = EventUtils.processEvents([event('Swim lesson')], config)[0]._matchedConfig;
    expect(again).toBe(first);
    expect(EventUtils.entryOf(first!)).toBe(config.entities[0]);
  });
});

describe('a rule that does not compile', () => {
  it('is skipped with one console line, and the rules after it still run', () => {
    const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});
    const rules = [{ words: '(unclosed-902', label: 'mdi:x' }, ...RULES];
    for (let run = 0; run < 3; run++) {
      expect(
        matched([{ entity: 'calendar.family', rules }], ['Swim', '(unclosed-902 swim']).map(
          (entry) => entry?.label,
        ),
      ).toEqual(['mdi:swim', 'mdi:swim']);
    }
    expect(warn.mock.calls.filter(([message]) => String(message).includes('unclosed-902'))).toEqual(
      [[expect.stringContaining('calendar.family'), expect.anything()]],
    );
  });

  it('compiles each expression once, whatever the events and entries', () => {
    const pattern = vi.mocked(WordMatch.wordPattern);
    const rules = [{ words: 'compile-once-902', label: 'mdi:x' }];
    const before = pattern.mock.calls.filter(([words]) => words === 'compile-once-902').length;
    matched(
      [
        { entity: 'calendar.family', rules },
        { entity: 'calendar.family', allowlist: 'x', rules },
      ],
      ['a', 'b', 'compile-once-902 c', 'xd'],
    );
    matched([{ entity: 'calendar.family', rules }], ['e', 'f']);
    const after = pattern.mock.calls.filter(([words]) => words === 'compile-once-902').length;
    expect(after - before).toBe(1);
  });
});

describe("a rule's label", () => {
  it("replaces the calendar's label and how it is read", () => {
    const [entry] = matched(
      [{ entity: 'calendar.family', label: 'Fam', label_type: 'tag', rules: RULES }],
      ['Swim'],
    );
    expect(entry?.label).toBe('mdi:swim');
    expect(entry?.label_type).toBeUndefined();
  });

  it("takes the calendar's label away with an empty list", () => {
    const rules = [{ words: 'swim', label: [], color: 'teal' }];
    const [entry] = matched([{ entity: 'calendar.family', label: 'Fam', rules }], ['Swim']);
    expect(entry?.label).toEqual([]);
  });

  it("leaves the calendar's label and its type to a rule that sets only a color", () => {
    const rules = [{ words: 'swim', color: 'teal' }];
    const [entry] = matched(
      [{ entity: 'calendar.family', label: 'Fam', label_type: 'none', rules }],
      ['Swim'],
    );
    expect(entry?.label).toBe('Fam');
    expect(entry?.label_type).toBe('none');
  });

  const drawLabels = (view: Types.EffectiveView): string[] => {
    const month = view === 'month' ? { start_date: '2026-06-01', days_to_show: 42 } : {};
    const config = buildConfig({
      view,
      days_to_show: 1,
      time_grid: { start_time: '08:00', end_time: '20:00' },
      entities: [{ entity: 'calendar.family', label: '👪', rules: RULES }],
      ...month,
    } as Partial<Types.Config>);
    const effective = ViewConfig.resolveEffectiveConfig(config, view);
    const events = EventUtils.processEvents(
      [event('Swim practice', 'calendar.family', 12), event('Dentist', 'calendar.family', 14)],
      config,
    );
    const days = EventUtils.groupEventsByDay(events, config, false, 'en', view);
    const container = document.createElement('div');
    litRender(
      view === 'grid'
        ? Grid.renderGridGroupedEvents(days, effective, 'en', undefined, null, FROZEN_NOW)
        : view === 'month'
          ? Render.renderMonthGroupedEvents(days, new Date(2026, 5, 1), effective, 'en', 4, null)
          : Render.renderGroupedEvents(days, effective, 'en', undefined, null, false),
      container,
    );
    return [...container.querySelectorAll('.calendar-label, .label-icon')].map(
      (node) => node.getAttribute('icon') ?? node.textContent?.trim() ?? '',
    );
  };

  it.each<Types.EffectiveView>(['list', 'grid', 'month'])(
    'is drawn in %s where the calendar draws its own',
    (view) => {
      expect(drawLabels(view)).toEqual(['mdi:swim', '👪']);
    },
  );

  it('draws a picture at a size in em, as the calendar sets it', () => {
    const config = buildConfig({
      entities: [
        {
          entity: 'calendar.family',
          label_image_size: '1.5em',
          rules: [{ words: 'swim', label: '/local/swim.png' }],
        },
      ],
    });
    const days = EventUtils.groupEventsByDay(
      EventUtils.processEvents([event('Swim')], config),
      config,
      false,
      'en',
    );
    const container = document.createElement('div');
    litRender(Render.renderGroupedEvents(days, config, 'en', undefined, null, false), container);
    const image = container.querySelector<HTMLElement>('.label-image');
    expect(image?.getAttribute('src')).toBe('/local/swim.png');
    expect(container.innerHTML).toContain('1.5em');
  });
});

describe("a rule's color", () => {
  const accent = (
    entities: Types.Config['entities'],
    title: string,
    hass: Types.Hass | null = null,
    registry?: ReadonlyMap<string, string>,
  ): string => {
    const config = buildConfig({ entities });
    const [processed] = EventUtils.processEvents([event(title)], config);
    return EventUtils.getEntityAccentColorWithOpacity(
      'calendar.family',
      config,
      undefined,
      processed,
      registry,
      hass,
    );
  };

  it("colors the event over the calendar's own color", () => {
    const entities = [{ entity: 'calendar.family', accent_color: 'navy', rules: RULES }];
    expect(accent(entities, "Ben's birthday")).toBe('#e91e63');
    expect(accent(entities, 'Swim')).toBe('navy');
    expect(accent(entities, 'Dentist')).toBe('navy');
  });

  it("colors the event over its profile's color", () => {
    const flat = flattenProfiles(
      [{ name: 'Family', color: 'teal', calendars: [{ entity: 'calendar.family', rules: RULES }] }],
      undefined,
    );
    const entities = Config.normalizeEntities(flat.entities);
    expect(accent(entities, 'Dentist')).toBe('teal');
    expect(accent(entities, 'Recycling')).toBe('#43a047');
  });

  it("falls back to the calendar's color while a template draws nothing yet", () => {
    const rules = [{ words: 'swim', color: "{{ 'red' if is_state('sun.sun', 'up') }}" }];
    const entities = [{ entity: 'calendar.family', accent_color: 'navy', rules }];
    expect(TemplateValues.collect(buildConfig({ entities }))).toContain(rules[0].color);
    expect(accent(entities, 'Swim')).toBe('navy');
  });

  it('follows Home Assistant where it holds a color, and the calendar where it holds none', () => {
    const rules = [{ words: 'swim', color: 'home-assistant' }];
    const entities = [{ entity: 'calendar.family', accent_color: 'navy', rules }];
    expect(accent(entities, 'Swim', null, new Map([['calendar.family', 'orange']]))).toBe('orange');
    expect(accent(entities, 'Swim', null, new Map())).toBe('navy');
  });
});

describe("a rule's color among the card's colors", () => {
  const automatic = (rules: unknown, extra: Record<string, unknown> = {}): string | undefined => {
    const flat = flattenProfiles(
      [
        { name: 'Family', calendars: [{ entity: 'calendar.family', rules, ...extra }] },
        { name: 'Ben', calendars: ['calendar.ben'] },
      ],
      undefined,
    );
    return flat.projection.profiles[1].color;
  };

  it('is kept clear of by Automatic colors, where the card applies the rule', () => {
    const none = automatic(undefined);
    const rules = [{ words: 'swim', color: none }];
    expect(automatic(rules)).not.toBe(none);
    expect(automatic(rules, { private: true })).toBe(none);
    expect(automatic([{ words: ' ', color: none }])).toBe(none);
    expect(automatic([{ words: '(swim', color: none }])).toBe(none);
  });
});

describe('a copy of an entry still counts as the entry', () => {
  it('caps the entry once, whatever looks its events took', () => {
    const config = buildConfig({
      entities: [{ entity: 'calendar.family', compact_events_to_show: 2, rules: RULES }],
    } as Partial<Types.Config>);
    const events = EventUtils.processEvents(
      ['Swim', 'Meeting', 'Birthday', 'Dentist'].map((title, index) =>
        event(title, 'calendar.family', 12 + index),
      ),
      config,
    );
    const days = EventUtils.groupEventsByDay(events, config, false, 'en');
    expect(days.flatMap((day) => day.events.map((each) => each.summary))).toEqual([
      'Swim',
      'Meeting',
    ]);
  });
});

describe('merged duplicates', () => {
  it("draws each calendar's look, the rule's where one matched", () => {
    const config = buildConfig({
      filter_duplicates: true,
      entities: [
        { entity: 'calendar.anna', label: 'A', rules: [{ words: 'swim', label: 'mdi:swim' }] },
        { entity: 'calendar.ben', label: 'B' },
      ],
    });
    const events = EventUtils.processEvents(
      [event('Swim practice', 'calendar.anna'), event('Swim practice', 'calendar.ben')],
      config,
    );
    const days = EventUtils.groupEventsByDay(events, config, false, 'en');
    const container = document.createElement('div');
    litRender(Render.renderGroupedEvents(days, config, 'en', undefined, null, false), container);
    expect(container.querySelectorAll('.summary')).toHaveLength(1);
    expect(
      [...container.querySelectorAll('.calendar-label, .label-icon')].map(
        (node) => node.getAttribute('icon') ?? node.textContent?.trim(),
      ),
    ).toEqual(['mdi:swim', 'B']);
  });

  it('lists merged locations in the order of the entries, a rule copy at its entry', () => {
    const config = buildConfig({
      filter_duplicates: 'merge_locations',
      // Anna's swim is admitted by her second entry, listed after Ben's, so her location follows
      // his; her calendar's first entry would put it first.
      entities: [
        { entity: 'calendar.anna', allowlist: 'dentist' },
        { entity: 'calendar.ben' },
        { entity: 'calendar.anna', blocklist: 'dentist', rules: [{ words: 'swim', label: 'S' }] },
      ],
    });
    const events = EventUtils.processEvents(
      [
        { ...event('Swim practice', 'calendar.anna'), location: 'Pool A' },
        { ...event('Swim practice', 'calendar.ben'), location: 'Pool B' },
      ],
      config,
    );
    const days = EventUtils.groupEventsByDay(events, config, false, 'en');
    const [row] = days.flatMap((day) => day.events);
    expect(row._mergedLocations?.map((part) => part.location)).toEqual(['Pool B', 'Pool A']);
  });
});

describe('the people a rule names', () => {
  it("are watched with the entry's own", () => {
    expect(
      EventUtils.labelsOf({
        entity: 'calendar.family',
        label: 'person.anna',
        rules: [{ words: 'gym', label: ['person.ben', 'mdi:run'] }],
      }),
    ).toEqual(['person.anna', 'person.ben', 'mdi:run']);
  });
});
