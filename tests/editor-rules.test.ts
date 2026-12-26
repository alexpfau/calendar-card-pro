/**
 * The editor's side of a calendar's `rules`: the row operations, and Fold Into Rules, which turns
 * a calendar listed once per keyword into one entry with rules.
 *
 * The fold is offered only where it draws every event as the card drew it, so the decisive test
 * renders both cards over the same events in List, Grid and Month and compares the markup, for
 * each shape the fold recognizes. The detection cases pin each condition by its negative: a card
 * one condition away from folding is not offered.
 */
import { render as litRender } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW, buildConfig } from './fixtures';
import { withoutComments } from './helpers/without-comments';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import * as EditorProfiles from '../src/rendering/editor/profiles';
import * as Rules from '../src/rendering/editor/rules';
import * as Grid from '../src/rendering/grid';
import * as Render from '../src/rendering/render';
import * as EventUtils from '../src/utils/events';

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

type Raw = Record<string, unknown>;

/** The documented keyword table: one entry per keyword, the catch-all last. */
const KEYWORD_TABLE: Raw = {
  filter_duplicates: true,
  profiles: [
    {
      name: 'Family',
      calendars: [
        { entity: 'calendar.family', allowlist: 'swim', label: 'mdi:swim' },
        { entity: 'calendar.family', allowlist: 'meeting', label: 'mdi:briefcase' },
        {
          entity: 'calendar.family',
          allowlist: 'birthday',
          label: 'mdi:cake-variant',
          color: '#e91e63',
        },
        {
          entity: 'calendar.family',
          allowlist: 'garbage|recycling',
          label: 'mdi:trash-can',
          color: '#43a047',
        },
        { entity: 'calendar.family', blocklist: 'swim|meeting|birthday|garbage|recycling' },
      ],
    },
    { name: 'Ben', calendars: ['calendar.ben'] },
  ],
};

/** Split By Words' partition: one keyword, and the rest blocking it. */
const SPLIT: Raw = {
  profiles: [
    {
      name: 'Work',
      color: '#00897b',
      calendars: [
        { entity: 'calendar.work', allowlist: 'Teams|Zoom', label: '💻', color: '#6264a7' },
        { entity: 'calendar.work', blocklist: 'Teams|Zoom', label: '🏢' },
      ],
    },
  ],
};

/** The editor's working form of a card. */
const working = (raw: Raw): Types.Config =>
  EditorProfiles.toWorking(raw) as unknown as Types.Config;

/** The card after Fold Into Rules on its first candidate, in the profile shape. */
function folded(raw: Raw): Raw {
  const config = working(raw);
  const [candidate] = Rules.foldCandidates(config);
  expect(candidate, 'the card offers a fold').toBeDefined();
  return EditorProfiles.toNested({
    ...config,
    entities: Rules.foldEntries(config.entities, candidate),
  } as unknown as Raw);
}

const offered = (raw: Raw): number => Rules.foldCandidates(working(raw)).length;

/** A copy of the keyword table with one calendar entry changed. */
function withEntry(index: number, change: Raw, top: Raw = {}): Raw {
  const [family, ...others] = KEYWORD_TABLE.profiles as Raw[];
  const calendars = [...(family.calendars as Raw[])];
  calendars[index] = { ...calendars[index], ...change };
  for (const key of Object.keys(change)) {
    if (change[key] === undefined) delete calendars[index][key];
  }
  return { ...KEYWORD_TABLE, ...top, profiles: [{ ...family, calendars }, ...others] };
}

/** One event on 17 June 2026 at an hour, on a calendar. */
function event(summary: string, entityId: string, hour: number): Types.CalendarEventData {
  const at = String(hour).padStart(2, '0');
  return {
    summary,
    start: { dateTime: `2026-06-17T${at}:00:00.000Z` },
    end: { dateTime: `2026-06-17T${at}:45:00.000Z` },
    _entityId: entityId,
  };
}

const TITLES = [
  'Teams call',
  'Swim practice',
  'Team meeting',
  'Swim meeting',
  "Ben's birthday",
  'Recycling day',
  'Dentist',
  'Office day',
];

/** A card, as it reads the YAML, drawn in one layout over the same events as every other. */
function draw(raw: Raw, view: Types.EffectiveView): string {
  const month = view === 'month' ? { start_date: '2026-06-01', days_to_show: 42 } : {};
  const config = buildConfig({
    ...(Config.readProfileConfig(raw).config as Partial<Types.Config>),
    view,
    days_to_show: 1,
    time_grid: { start_time: '08:00', end_time: '23:00' },
    ...month,
  } as Partial<Types.Config>);
  const effective = ViewConfig.resolveEffectiveConfig(config, view);
  const events = TITLES.flatMap((title, index) =>
    ['calendar.family', 'calendar.work', 'calendar.ben'].map((id) => event(title, id, 12 + index)),
  );
  const days = EventUtils.groupEventsByDay(
    EventUtils.processEvents(events, config),
    config,
    false,
    'en',
    view,
  );
  const container = document.createElement('div');
  litRender(
    view === 'grid'
      ? Grid.renderGridGroupedEvents(days, effective, 'en', undefined, null, FROZEN_NOW)
      : view === 'month'
        ? Render.renderMonthGroupedEvents(days, new Date(2026, 5, 1), effective, 'en', 12, null)
        : Render.renderGroupedEvents(days, effective, 'en', undefined, null, false),
    container,
  );
  return withoutComments(container).innerHTML.replace(/>\s+</g, '><');
}

describe('Fold Into Rules draws every event as before', () => {
  it.each<[string, Types.EffectiveView, Raw, string]>([
    ['the keyword table', 'list', KEYWORD_TABLE, 'mdi:trash-can'],
    ['the keyword table', 'grid', KEYWORD_TABLE, 'mdi:trash-can'],
    ['the keyword table', 'month', KEYWORD_TABLE, 'mdi:trash-can'],
    ['a split by words', 'list', SPLIT, '💻'],
    ['a split by words', 'grid', SPLIT, '💻'],
    ['a split by words', 'month', SPLIT, '💻'],
  ])('for %s in %s', (_name, view, raw, drawn) => {
    const before = draw(raw, view);
    expect(before).toContain(drawn);
    expect(draw(folded(raw), view)).toBe(before);
  });

  it('writes one entry with a rule per keyword, in their order', () => {
    const [family] = folded(KEYWORD_TABLE).profiles as Raw[];
    expect(family.calendars).toEqual([
      {
        entity: 'calendar.family',
        rules: [
          { words: 'swim', label: 'mdi:swim' },
          { words: 'meeting', label: 'mdi:briefcase' },
          { words: 'birthday', label: 'mdi:cake-variant', color: '#e91e63' },
          { words: 'garbage|recycling', label: 'mdi:trash-can', color: '#43a047' },
        ],
      },
    ]);
  });

  it('keeps how a keyword matched, and the label of everything else', () => {
    const [work] = folded({
      profiles: [
        {
          name: 'Work',
          calendars: [
            {
              entity: 'calendar.work',
              allowlist: 'Teams',
              filter_match: 'whole_words',
              label: '💻',
            },
            {
              entity: 'calendar.work',
              blocklist: 'Teams',
              filter_match: 'whole_words',
              label: '🏢',
            },
          ],
        },
      ],
    }).profiles as Raw[];
    expect(work.calendars).toEqual([
      {
        entity: 'calendar.work',
        label: '🏢',
        filter_match: 'whole_words',
        rules: [{ words: 'Teams', match: 'whole_words', label: '💻' }],
      },
    ]);
  });
});

describe('Fold Into Rules is offered only where it is exact', () => {
  it('is offered for both shapes', () => {
    expect(offered(KEYWORD_TABLE)).toBe(1);
    expect(offered(SPLIT)).toBe(1);
  });

  it.each<[string, Raw]>([
    ['the catch-all blocks a word of its own', withEntry(4, { blocklist: 'swim|holiday' })],
    ['the catch-all is not last', withEntry(4, {}, {})],
    [
      'a layout keeps duplicates',
      withEntry(0, {}, { column: { filter_duplicates: false }, view: 'column' }),
    ],
    ['an allowlist the card cannot read', withEntry(0, { allowlist: '(swim' })],
    ['a keyword entry blocks words too', withEntry(0, { blocklist: 'canceled' })],
    ['a keyword entry counts down alone', withEntry(1, { show_countdown: true })],
    ['a keyword entry reads the location', withEntry(1, { filter_field: 'location' })],
    ['a keyword entry has no label where the rest has one', withEntry(1, { label: undefined })],
    ['the calendar is private', withEntry(0, {}, {})],
    ['an entry caps its events', withEntry(4, { compact_events_to_show: 2 })],
    ['the calendar already has rules', withEntry(4, { rules: [{ words: 'x', label: 'y' }] })],
    ['no entry takes everything else', withEntry(4, { allowlist: 'dentist' })],
  ])('not where %s', (name, raw) => {
    let card = raw;
    if (name === 'the catch-all is not last') {
      const [family, ...others] = raw.profiles as Raw[];
      const calendars = family.calendars as Raw[];
      card = {
        ...raw,
        profiles: [{ ...family, calendars: [calendars[4], ...calendars.slice(0, 4)] }, ...others],
      };
    }
    if (name === 'the calendar is private') {
      const [family, ...others] = raw.profiles as Raw[];
      card = {
        ...raw,
        profiles: [
          {
            ...family,
            calendars: (family.calendars as Raw[]).map((each) => ({ ...each, private: true })),
          },
          ...others,
        ],
      };
    }
    if (name === 'a keyword entry has no label where the rest has one') {
      card = withEntry(4, { label: '👪' });
      const [family, ...others] = card.profiles as Raw[];
      const calendars = [...(family.calendars as Raw[])];
      calendars[1] = Object.fromEntries(
        Object.entries(calendars[1]).filter(([key]) => key !== 'label'),
      );
      card = { ...card, profiles: [{ ...family, calendars }, ...others] };
    }
    expect(offered(card)).toBe(0);
  });

  it('not where the card opened full size keeps duplicates', () => {
    expect(offered({ ...KEYWORD_TABLE, overlay: { filter_duplicates: false } })).toBe(0);
  });

  it('not where the catch-all blocks a space, which the card applies', () => {
    expect(offered(withEntry(4, { blocklist: ' ' }))).toBe(0);
  });

  it('not where a keyword color is read at render time', () => {
    expect(offered(withEntry(0, { color: 'home-assistant' }))).toBe(0);
    expect(offered(withEntry(1, { color: "{{ 'red' }}" }))).toBe(0);
  });

  it('not for a split whose two lists hold different words, repeated or not', () => {
    const [work] = SPLIT.profiles as Raw[];
    const calendars = [...(work.calendars as Raw[])];
    calendars[0] = { ...calendars[0], allowlist: 'Teams|Zoom' };
    calendars[1] = { ...calendars[1], blocklist: 'Teams|Teams' };
    expect(offered({ profiles: [{ ...work, calendars }] })).toBe(0);
  });

  it("keeps the calendar's name the card reads, past a blank one", () => {
    const [family, ...others] = KEYWORD_TABLE.profiles as Raw[];
    const calendars = (family.calendars as Raw[]).map((each, at) =>
      at === 0 ? { ...each, name: ' ' } : at === 4 ? { ...each, name: 'Family calendar' } : each,
    );
    const [after] = folded({ ...KEYWORD_TABLE, profiles: [{ ...family, calendars }, ...others] })
      .profiles as Raw[];
    expect((after.calendars as Raw[])[0].name).toBe('Family calendar');
  });

  it('not where another calendar sits between the entries', () => {
    const [family, ...others] = KEYWORD_TABLE.profiles as Raw[];
    const calendars = [...(family.calendars as Raw[])];
    calendars.splice(2, 0, { entity: 'calendar.school' });
    expect(offered({ ...KEYWORD_TABLE, profiles: [{ ...family, calendars }, ...others] })).toBe(0);
  });

  it("not where the fold would change a profile's Automatic color", () => {
    // The profile writes no color, so it takes its first calendar's: the swim entry's teal.
    expect(offered(withEntry(0, { color: 'teal' }))).toBe(0);
    // Written on the profile, the fold moves nothing.
    const [family, ...others] = withEntry(0, { color: 'teal' }).profiles as Raw[];
    expect(offered({ ...KEYWORD_TABLE, profiles: [{ ...family, color: 'navy' }, ...others] })).toBe(
      1,
    );
  });

  it('not for a split whose rest blocks other words', () => {
    const [work] = SPLIT.profiles as Raw[];
    const calendars = [...(work.calendars as Raw[])];
    calendars[1] = { ...calendars[1], blocklist: 'Teams|Zoom|Webex' };
    expect(offered({ profiles: [{ ...work, calendars }] })).toBe(0);
  });
});

describe('rule rows', () => {
  it('store only what a rule sets', () => {
    expect(
      Rules.withChanges(
        { words: 'swim', label: 'mdi:swim', extra: 1 },
        { match: 'anywhere', label: '', color: ' teal ' },
      ),
    ).toEqual({ words: 'swim', extra: 1, color: 'teal' });
    expect(Rules.withChanges(undefined, { match: 'start' })).toEqual({ words: '', match: 'start' });
    expect(Rules.withChanges({ label: 'mdi:swim' }, { label: 'person.anna' })).toEqual({
      label: 'person.anna',
    });
  });

  it('edit supported single labels and keep mixed or unfamiliar ones in YAML', () => {
    expect(Rules.editableLabelMode(undefined)).toBe('icon');
    expect(Rules.editableLabelMode('mdi:swim')).toBe('icon');
    expect(Rules.editableLabelMode('🏊')).toBe('text');
    expect(Rules.editableLabelMode('/local/swim.png')).toBe('image');
    expect(Rules.editableLabelMode('person.anna')).toBe('person');
    expect(Rules.editableLabelMode('home-assistant')).toBe('home_assistant');
    expect(Rules.editableLabelMode(['person.anna', 'mdi:run'])).toBeUndefined();
    expect(Rules.editableLabelMode('other:run')).toBe('icon');
  });

  it('know which rules the card skips', () => {
    expect(Rules.ruleApplies({ words: 'swim' })).toBe(true);
    expect(Rules.ruleApplies({ words: ' ' })).toBe(false);
    expect(Rules.ruleApplies({ words: '(swim' })).toBe(false);
    expect(Rules.ruleApplies({ words: 'a\\-b', match: 'whole_words' })).toBe(false);
  });
});
