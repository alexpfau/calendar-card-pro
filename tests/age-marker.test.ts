/**
 * The `YEAR=` age marker, end to end.
 *
 * Two things about this feature make a naive test file prove nothing, and both shaped
 * what is below.
 *
 * **The read side and the write side are different objects.** The marker is read off the
 * raw event and the count is written into the display copy `groupEventsByDay` builds. A
 * test that seeds `description` and then reads `description` back would pass against an
 * implementation that scanned the display copy — which is broken for every user on the
 * default config, because `show_description` defaults to `false` and the display copy's
 * description is `''` in that case. The default-config assertions below are therefore the
 * load-bearing ones, and `show_description: true` is the *variation*, not the baseline.
 *
 * **The grammar's value is in what it rejects.** An accept-only table cannot distinguish
 * the intended pattern from `/\d{4}/`, so every accepted form here is paired with a
 * near-miss that must not match, and `Academic Year: 2025` is the fixture the grammar
 * exists for: it is a plausible timetable description that a whitespace-tolerant
 * separator turns into `(1)` on every event in the calendar half of the year.
 */

import { afterEach, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { buildConfig } from './fixtures';
import type * as Types from '../src/config/types';
import { changeYear } from '../src/interaction/popover-model';
import * as EventAge from '../src/utils/event-age';
import * as EventUtils from '../src/utils/events';
import * as Logger from '../src/utils/logger';

/** The instant every test here runs at: a plain mid-week day in 2026, well clear of any
 * year boundary, so the year read from an event is never in question for the wrong reason.
 * The January-1 case that *is* about the boundary lives in `age-marker.dst.test.ts`. */
const FROZEN_NOW = new Date('2026-06-17T10:00:00.000Z');

/** An all-day birthday on the frozen day, which is the shape every calendar produces for
 * a yearly recurring birthday. */
function birthday(
  description: string,
  summary = 'Annas Geburtstag',
  date = '2026-06-17',
): Types.CalendarEventData {
  const end = new Date(`${date}T00:00:00.000Z`);
  end.setUTCDate(end.getUTCDate() + 1);

  return {
    start: { date },
    end: { date: end.toISOString().slice(0, 10) },
    summary,
    description,
    _entityId: 'calendar.personal',
  };
}

/** The single display-copy event `groupEventsByDay` produces for one raw event. */
function displayed(
  event: Types.CalendarEventData,
  overrides: Partial<Types.Config> = {},
): Types.CalendarEventData {
  const config = buildConfig({ days_to_show: 7, ...overrides });
  const events = EventUtils.groupEventsByDay([event], config, true, 'en').flatMap(
    (day) => day.events,
  );

  expect(events).toHaveLength(1);
  return events[0];
}

describe('the YEAR marker grammar', () => {
  // Every one of these is a form somebody could reasonably type. The colon and the equals
  // sign each have a proponent on #124, so both are accepted rather than one being chosen.
  it.each([
    { description: 'YEAR=1976', year: 1976, why: 'the documented form' },
    { description: 'YEAR:1996', year: 1996, why: 'the form the reporter proposed' },
    { description: 'year=1976', year: 1976, why: 'lowercase' },
    { description: 'Year:1996', year: 1996, why: 'title case' },
    { description: 'Geboren YEAR=1996', year: 1996, why: 'after other text' },
    { description: 'Ralf\nYEAR=1996', year: 1996, why: 'on its own line' },
    { description: 'YEAR=1996\nRalf', year: 1996, why: 'on the first line' },
    { description: 'YEAR=1996.', year: 1996, why: 'followed by a full stop' },
    { description: 'YEAR=1996, Berlin', year: 1996, why: 'followed by a comma' },
    { description: 'Geboren\u00a0YEAR=1996', year: 1996, why: 'after a decoded &nbsp;' },
    { description: 'Wedding YEAR=2005', year: 2005, why: 'an anniversary, same grammar' },
  ])('reads $year from $why', ({ description, year }) => {
    expect(EventAge.readMarkerYear(description)).toBe(year);
  });

  // The half that carries the weight. Each of these is a *near* miss — text that a looser
  // grammar would accept — rather than something obviously unrelated.
  it.each([
    { description: 'Academic Year: 2025', why: 'prose puts a space after its colon' },
    { description: 'YEAR = 1976', why: 'spaces around the separator are the prose form' },
    { description: 'https://example.com/?year=2024&t=1', why: 'a query string in a link' },
    { description: 'FISCALYEAR=2024', why: 'the marker must stand as its own token' },
    { description: 'BIRTHYEAR=1996', why: 'likewise, however reasonable it looks' },
    { description: 'YEAR=19766', why: 'more than four digits is not a year' },
    { description: 'YEAR=198', why: 'fewer than four digits is not a year either' },
    { description: 'YEAR=1996_x', why: 'a word character follows the digits' },
    { description: '(YEAR=1996)', why: 'a bracket is not whitespace' },
    { description: 'The year 1976 was a good one', why: 'no separator at all' },
    { description: 'Born in 1996', why: 'a bare year is not a marker' },
    { description: '', why: 'nothing at all' },
  ])('rejects $description, because $why', ({ description }) => {
    expect(EventAge.readMarkerYear(description)).toBeNull();
  });

  it('takes the first marker when a description carries two', () => {
    expect(EventAge.readMarkerYear('YEAR=1996 and YEAR=1970')).toBe(1996);
  });

  // The prefilter must never be able to hide a marker the grammar would have read. This
  // reconciles the two against each other rather than testing the prefilter's own idea of
  // itself: any accepted form has to survive it.
  it.each([
    'YEAR=1976',
    'Geboren YEAR=1996',
    'year:1996',
    '<p>YEAR=1976</p>',
    'Geboren\u00a0YEAR=1996',
  ])('lets %s past the prefilter', (description) => {
    expect(EventAge.mayCarryAgeMarker(description)).toBe(true);
  });

  it.each(['', 'Dinner with the team', 'Born in 1996'])('spends nothing on %s', (description) => {
    expect(EventAge.mayCarryAgeMarker(description)).toBe(false);
  });
});

describe('the count itself', () => {
  it('subtracts, because the event is the birthday', () => {
    expect(EventAge.resolveAgeCount(2026, 1976)).toBe(50);
  });

  it('serves an anniversary with the same subtraction', () => {
    expect(EventAge.resolveAgeCount(2026, 2005)).toBe(21);
  });

  // The guard that does the work a plausibility range on the year would not: a feed
  // stamping the current year into every description becomes a no-op rather than
  // appending `(0)` to every title on the card.
  it('shows nothing when the marker names the event`s own year', () => {
    expect(EventAge.resolveAgeCount(2026, 2026)).toBeNull();
  });

  it('shows nothing rather than a negative number for a future year', () => {
    expect(EventAge.resolveAgeCount(2026, 2030)).toBeNull();
  });

  // No upper bound: implausible for a person, ordinary for an anniversary.
  it('does not cap a long anniversary', () => {
    expect(EventAge.resolveAgeCount(2026, 1526)).toBe(500);
  });
});

describe('appending the count to a title', () => {
  it('appends in brackets', () => {
    expect(EventAge.appendAgeCount('Annas Geburtstag', 40)).toBe('Annas Geburtstag (40)');
  });

  it('drops the leading space when there is no title to append to', () => {
    expect(EventAge.appendAgeCount('', 40)).toBe('(40)');
    expect(EventAge.appendAgeCount('   ', 40)).toBe('(40)');
  });

  it('appends after a title that already ends in a bracketed number', () => {
    // Honest rather than pretty. Suppressing the count here would silently drop it, which
    // is the worse of the two outcomes.
    expect(EventAge.appendAgeCount('Standup (2)', 40)).toBe('Standup (2) (40)');
  });
});

describe('stripping the marker out of a description', () => {
  // Exact output strings, not `not.toContain('YEAR')`. Every artifact this strip can
  // produce is a whitespace one, and a containment assertion is blind to all of them.
  it.each([
    { before: 'Geboren YEAR=1996 in Berlin', after: 'Geboren in Berlin' },
    { before: 'YEAR=1996 Geboren', after: 'Geboren' },
    { before: 'Geboren  YEAR=1996  in Berlin', after: 'Geboren in Berlin' },
    { before: 'YEAR=1996', after: '' },
    { before: 'a YEAR=1900 YEAR=1901 b', after: 'a b' },
    { before: 'Line1\nYEAR=1996\nLine2', after: 'Line1\nLine2' },
  ])('turns $before into $after', ({ before, after }) => {
    expect(EventAge.stripAgeMarker(before)).toBe(after);
  });

  // The doubled-separator case above is the one a single-character left boundary gets
  // wrong: it consumes one space of four and leaves three. Pinned separately so the
  // reason survives if the table is ever reshuffled.
  it('does not leave a run of spaces where the marker was', () => {
    expect(EventAge.stripAgeMarker('Geboren  YEAR=1996  in Berlin')).not.toMatch(/ {2}/);
  });

  it('keeps the line structure of a multi-line description', () => {
    expect(EventAge.stripAgeMarker('Agenda\nCake\nYEAR=1996\nPresents')).toBe(
      'Agenda\nCake\nPresents',
    );
  });

  it('leaves a description that only looks like a marker alone', () => {
    expect(EventAge.stripAgeMarker('Academic Year: 2025')).toBe('Academic Year: 2025');
  });
});

describe('an event on the card', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FROZEN_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // 🚨 Default config, which means `show_description: false`. This is the assertion that
  // fails against an implementation reading the display copy instead of the raw event,
  // and it is the configuration almost every card is on.
  it('shows the age with descriptions turned off', () => {
    expect(displayed(birthday('YEAR=1976')).summary).toBe('Annas Geburtstag (50)');
  });

  it('still shows no description, having read one', () => {
    expect(displayed(birthday('YEAR=1976')).description).toBe('');
  });

  it('shows the age with descriptions turned on', () => {
    const event = displayed(birthday('YEAR=1976'), { show_description: true });
    expect(event.summary).toBe('Annas Geburtstag (50)');
  });

  // The leak: the marker is card syntax, so it must not survive into the drawn text.
  it('keeps the marker out of the description it draws', () => {
    const event = displayed(birthday('Geboren YEAR=1976 in Berlin'), { show_description: true });
    expect(event.description).toBe('Geboren in Berlin');
    expect(event.description).not.toContain('YEAR');
  });

  it('draws no description at all when the marker was the whole of it', () => {
    // Not an edge case: the marker is metadata, so a description containing nothing but
    // the marker is the natural way to write one. `leaves.ts` renders the description
    // block behind a truthiness guard, so an empty string is the difference between no
    // description row and an empty one.
    expect(displayed(birthday('YEAR=1976'), { show_description: true }).description).toBe('');
  });

  it('reads a marker wrapped in the HTML a rich-text calendar produces', () => {
    expect(displayed(birthday('<p>Geboren <b>YEAR=1976</b></p>')).summary).toBe(
      'Annas Geburtstag (50)',
    );
  });

  // The fixture that must not match, at the level that matters — the whole pipeline, not
  // just the regex.
  it('leaves a timetable description alone', () => {
    const event = displayed(birthday('Academic Year: 2025'), { show_description: true });
    expect(event.summary).toBe('Annas Geburtstag');
    expect(event.description).toBe('Academic Year: 2025');
  });

  it('leaves an event with no description alone', () => {
    const event = displayed({ ...birthday(''), description: undefined });
    expect(event.summary).toBe('Annas Geburtstag');
  });

  // Recognized but suppressed. The marker still goes, because showing raw card syntax
  // with no number beside it is the worst of the available outcomes.
  it('removes a marker whose count is suppressed', () => {
    const event = displayed(birthday('YEAR=2026'), { show_description: true });
    expect(event.summary).toBe('Annas Geburtstag');
    expect(event.description).toBe('');
  });

  it('does not touch the raw event it was handed', () => {
    // The transform belongs to the display copy. Writing it back would persist into
    // `this.events` and the cache, and compound on every render.
    const raw = birthday('YEAR=1976');
    displayed(raw);
    expect(raw.summary).toBe('Annas Geburtstag');
    expect(raw.description).toBe('YEAR=1976');
  });

  it('is stable across repeated renders', () => {
    const raw = birthday('YEAR=1976');
    expect(displayed(raw).summary).toBe('Annas Geburtstag (50)');
    expect(displayed(raw).summary).toBe('Annas Geburtstag (50)');
  });
});

describe('the sort the count is appended before', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FROZEN_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  // `groupEventsByDay` sorts same-time all-day events by `summary.localeCompare`, and that
  // sort runs *after* the display copies are built — so it reads whatever the count wrote.
  // A suffix sits past the character two titles differ at; a prefix would reorder the list.
  it('keeps birthdays in title order', () => {
    const config = buildConfig({ days_to_show: 7 });
    const events = EventUtils.groupEventsByDay(
      [
        birthday('YEAR=1996', 'Zoe Geburtstag'),
        birthday('YEAR=1976', 'Annas Geburtstag'),
        birthday('YEAR=1976', 'Mia Geburtstag'),
      ],
      config,
      true,
      'en',
    ).flatMap((day) => day.events);

    expect(events.map((event) => event.summary)).toEqual([
      'Annas Geburtstag (50)',
      'Mia Geburtstag (50)',
      'Zoe Geburtstag (30)',
    ]);
  });

  // The one case where the suffix does decide the order, and it is harmless: the summary
  // comparison is the last link of a chain that tries entity index first, so it only fires
  // within one calendar at one all-day start, and two people sharing a title is the only
  // way to reach it.
  it('orders two identical titles by their count', () => {
    const config = buildConfig({ days_to_show: 7 });
    const events = EventUtils.groupEventsByDay(
      [birthday('YEAR=1996', 'Geburtstag'), birthday('YEAR=1976', 'Geburtstag')],
      config,
      true,
      'en',
    ).flatMap((day) => day.events);

    expect(events.map((event) => event.summary)).toEqual(['Geburtstag (30)', 'Geburtstag (50)']);
  });
});

describe('year_pattern extraction', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('reads a four-digit year from capture group 1, case-insensitively', () => {
    expect(EventAge.readPatternYear('born in 1980', 'BORN\\s+IN\\s+(\\d{4})')).toBe(1980);
    expect(EventAge.readPatternYear('1980-05-15', '(\\d{4})')).toBe(1980);
    expect(EventAge.readPatternYear('🎂 Anna (1985)', '\\((\\d{4})\\)')).toBe(1985);
  });

  it.each([
    { text: 'Year 980', pattern: '(\\d+)', why: 'three digits' },
    { text: 'Year 19800', pattern: '(\\d+)', why: 'five digits' },
    { text: 'Year abcd', pattern: '(\\w+)', why: 'non-digits' },
    { text: 'Year ١٩٨٠', pattern: '(.{4})', why: 'non-ASCII digits' },
    { text: 'No year here', pattern: '(\\d{4})?', why: 'optional group did not participate' },
  ])('returns null when capture group 1 holds $why', ({ text, pattern }) => {
    expect(EventAge.readPatternYear(text, pattern)).toBeNull();
  });

  it('warns once and returns null for an invalid regular expression', () => {
    const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});
    const broken = '([unclosed-year-pattern';

    expect(EventAge.readPatternYear('1980-05-15', broken)).toBeNull();
    expect(EventAge.readPatternYear('1985-06-17', broken)).toBeNull();

    const ours = warn.mock.calls.filter((call) => String(call[0]).includes(broken));
    expect(ours).toHaveLength(1);
    expect(String(ours[0][0])).toContain('not a valid regular expression');
  });

  it('warns once and returns null when the pattern has no capturing group', () => {
    const warn = vi.spyOn(Logger, 'warn').mockImplementation(() => {});
    const noGroup = '(?:\\d{4})-\\d{2}-\\d{2}';

    expect(EventAge.readPatternYear('1980-05-15', noGroup)).toBeNull();
    expect(EventAge.readPatternYear('1985-06-17', noGroup)).toBeNull();

    const ours = warn.mock.calls.filter(
      (call) =>
        String(call[0]).includes('year_pattern') &&
        String(call[0]).includes(JSON.stringify(noGroup)),
    );
    expect(ours).toHaveLength(1);
    expect(String(ours[0][0])).toContain('capturing group');
  });

  it('defaults year_field to description and falls back on unknown values', () => {
    expect(EventAge.resolveYearField(undefined)).toBe('description');
    expect(EventAge.resolveYearField('description')).toBe('description');
    expect(EventAge.resolveYearField('title')).toBe('title');
    expect(EventAge.resolveYearField('location' as Types.YearField)).toBe('description');
  });
});

describe('year_pattern and year_field on the card', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FROZEN_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  function withEntity(
    event: Types.CalendarEventData,
    entityConfig: Partial<Types.EntityConfig>,
    cardOverrides: Partial<Types.Config> = {},
  ): Types.CalendarEventData {
    const matched: Types.EntityConfig = {
      entity: 'calendar.personal',
      ...entityConfig,
    };
    const withMatched: Types.CalendarEventData = { ...event, _matchedConfig: matched };
    return displayed(withMatched, {
      entities: [matched],
      ...cardOverrides,
    });
  }

  const MAILBOX_PATTERN = '^\\*\\s*\\d{1,2}[\\s.-]+\\S+?[\\s.-]+(\\d{4})\\b';
  const NEXTCLOUD_PATTERN = '\\(\\*?(\\d{4})\\)\\s*$';
  const NEXTCLOUD_STRIP = '\\s*\\(\\*?\\d{4}\\)\\s*$';

  // mailbox.org / Open-Xchange birthday calendar (#1275): `DESCRIPTION: * 21 Dec 1944`,
  // `year_field` omitted (defaults to `description`), `show_description` defaults to `false`.
  it('reads a mailbox.org birth date from the description with default settings', () => {
    const raw = birthday('* 21 Dec 1944', '🎂 Anna');
    const event = withEntity(raw, { year_pattern: MAILBOX_PATTERN });

    expect(event.summary).toBe('🎂 Anna (82)');
    expect(event.description).toBe('');
    expect(raw.summary).toBe('🎂 Anna');
    expect(raw.description).toBe('* 21 Dec 1944');
  });

  it.each([
    { description: '* 02-Jan-1996', expected: '🎂 Anna (30)', why: 'hyphen-separated month' },
    { description: '* 21.12.1944', expected: '🎂 Anna (82)', why: 'numeric dot date' },
    { description: '* 21 Mär 1944', expected: '🎂 Anna (82)', why: 'localized month name' },
    {
      description: '* 21 Dec 1944 updated 2024',
      expected: '🎂 Anna (82)',
      why: 'trailing year after birth date',
    },
    {
      description: 'No birth year on file',
      expected: '🎂 Anna',
      why: 'contact without birth year',
    },
  ])('handles mailbox.org variant: $why', ({ description, expected }) => {
    const event = withEntity(birthday(description, '🎂 Anna'), { year_pattern: MAILBOX_PATTERN });
    expect(event.summary).toBe(expected);
  });

  // Unlike `YEAR=`, a matched `year_pattern` never strips the provider's description text.
  it('keeps a mailbox.org description intact when show_description is on', () => {
    const event = withEntity(
      birthday('* 21 Dec 1944', '🎂 Anna'),
      { year_pattern: MAILBOX_PATTERN },
      { show_description: true },
    );

    expect(event.summary).toBe('🎂 Anna (82)');
    expect(event.description).toBe('* 21 Dec 1944');
  });

  // Nextcloud `contact_birthdays` has no `DESCRIPTION` and places the birth year at the
  // end of `SUMMARY` (`🎂 Anna (1996)` or `Anna (*1996)`).
  it('reads Nextcloud birth years from the title when year_field is title', () => {
    const modern = withEntity(birthday('', '🎂 Anna (1996)'), {
      year_field: 'title',
      year_pattern: NEXTCLOUD_PATTERN,
    });
    expect(modern.summary).toBe('🎂 Anna (1996) (30)');

    const legacy = withEntity(birthday('', 'Anna (*1996)'), {
      year_field: 'title',
      year_pattern: NEXTCLOUD_PATTERN,
    });
    expect(legacy.summary).toBe('Anna (*1996) (30)');
  });

  // `year_pattern` runs before `replace_pattern` on the title, so a Nextcloud calendar can
  // strip `(1996)` / `(*1996)` with `replace_pattern` and still append `(30)` in one pass,
  // while anchoring to `$` leaves an earlier parenthesized year untouched.
  it('pairs a Nextcloud title year_pattern with replace_pattern to replace the year with the age', () => {
    const modern = withEntity(birthday('', '🎂 Anna (1996)'), {
      year_field: 'title',
      year_pattern: NEXTCLOUD_PATTERN,
      replace_field: 'title',
      replace_pattern: NEXTCLOUD_STRIP,
    });
    expect(modern.summary).toBe('🎂 Anna (30)');

    const earlierYear = withEntity(birthday('', '🎂 Anna (2001) (1996)'), {
      year_field: 'title',
      year_pattern: NEXTCLOUD_PATTERN,
      replace_field: 'title',
      replace_pattern: NEXTCLOUD_STRIP,
    });
    expect(earlierYear.summary).toBe('🎂 Anna (2001) (30)');
  });

  it('computes leap-day birthdays on non-leap occurrences by subtracting years', () => {
    vi.setSystemTime(new Date(2026, 1, 28, 10, 0, 0));
    const feb28Occurrence: Types.CalendarEventData = {
      start: { date: '2026-02-28' },
      end: { date: '2026-03-01' },
      summary: '🎂 Ben',
      description: '* 29 Feb 2000',
      _entityId: 'calendar.personal',
    };
    const event = withEntity(feb28Occurrence, { year_pattern: MAILBOX_PATTERN });
    expect(event.summary).toBe('🎂 Ben (26)');
  });

  it('suppresses the age when replace_pattern withholds the whole title', () => {
    const replacedWhole = withEntity(birthday('* 21 Dec 1944', '🎂 Anna'), {
      year_pattern: MAILBOX_PATTERN,
      replace_field: 'title',
      replace_with: 'Busy',
    });
    expect(replacedWhole.summary).toBe('Busy');

    const blanked = withEntity(birthday('', '🎂 Anna (1996)'), {
      year_field: 'title',
      year_pattern: NEXTCLOUD_PATTERN,
      replace_field: 'title',
      replace_pattern: '.*',
    });
    expect(blanked.summary).toBe('');
  });

  it('reads only the configured field', () => {
    // Description field ignores a year in the title.
    const descOnly = withEntity(birthday('No date', '🎂 Anna (1996)'), {
      year_pattern: NEXTCLOUD_PATTERN,
    });
    expect(descOnly.summary).toBe('🎂 Anna (1996)');

    // Title field ignores a year in the description.
    const titleOnly = withEntity(birthday('* 21 Dec 1944', '🎂 Anna'), {
      year_field: 'title',
      year_pattern: MAILBOX_PATTERN,
    });
    expect(titleOnly.summary).toBe('🎂 Anna');
  });

  it('strips HTML and decodes entities from the description before running year_pattern', () => {
    const event = withEntity(birthday('<p>*&nbsp;21&nbsp;Dec&nbsp;<b>1944</b></p>', '🎂 Anna'), {
      year_pattern: MAILBOX_PATTERN,
    });
    expect(event.summary).toBe('🎂 Anna (82)');
  });

  it('prefers year_pattern over YEAR= while still stripping YEAR= from the description', () => {
    const event = withEntity(
      birthday('Born 1980-05-15 YEAR=1990', 'Anna'),
      { year_pattern: 'Born\\s+(\\d{4})' },
      { show_description: true },
    );

    expect(event.summary).toBe('Anna (46)');
    expect(event.description).toBe('Born 1980-05-15');
  });

  it('keeps a matched year_pattern authoritative even when its year suppresses the age', () => {
    // Pattern matches 2030 (future -> null count); must NOT fall back to YEAR=1980,
    // and must still strip the YEAR= marker from the visible description.
    const event = withEntity(
      birthday('Born 2030-05-15 YEAR=1980', 'Anna'),
      { year_pattern: 'Born\\s+(\\d{4})' },
      { show_description: true },
    );

    expect(event.summary).toBe('Anna');
    expect(event.description).toBe('Born 2030-05-15');
  });

  it('falls back to YEAR= when year_pattern does not match or fails to compile', () => {
    const unmatched = withEntity(birthday('YEAR=1976', 'Anna'), {
      year_pattern: 'Born:\\s*(\\d{4})',
    });
    expect(unmatched.summary).toBe('Anna (50)');

    vi.spyOn(Logger, 'warn').mockImplementation(() => {});
    const invalid = withEntity(birthday('YEAR=1976', 'Anna'), {
      year_pattern: '([bad-pattern-fallback',
    });
    expect(invalid.summary).toBe('Anna (50)');
  });

  it('never leaks an age on a private calendar', () => {
    const event = withEntity(birthday('1980-05-15', 'Anna'), {
      year_pattern: '(\\d{4})',
      private: true,
    });
    expect(event.summary).toBe('Private');
  });

  it('scopes year_pattern to the calendar that configures it', () => {
    const birthdays: Types.EntityConfig = {
      entity: 'calendar.birthdays',
      year_pattern: '(\\d{4})',
    };
    const work: Types.EntityConfig = {
      entity: 'calendar.work',
    };
    const config = buildConfig({ days_to_show: 7, entities: [birthdays, work] });
    const events = EventUtils.groupEventsByDay(
      [
        {
          ...birthday('1980-05-15', 'Anna'),
          _entityId: 'calendar.birthdays',
          _matchedConfig: birthdays,
        },
        { ...birthday('Project 2020', 'Ben'), _entityId: 'calendar.work', _matchedConfig: work },
      ],
      config,
      true,
      'en',
    ).flatMap((day) => day.events);

    expect(events.map((e) => e.summary)).toEqual(['Anna (46)', 'Ben']);
  });
});

/** What the rows count by, and the details show and change a year by. */
describe('the notes as stored', () => {
  /** Plain notes, the words shown of them, and what is left with the marker that counts taken out. */
  it.each<[raw: string, body: string, out: string]>([
    ['YEAR=1971', '', ''],
    ['\n\nYEAR=1971\n\n', '', '\n\n\n'],
    ['Cake\nYEAR=1971', 'Cake', 'Cake'],
    ['Cake\r\nTea\r\nYEAR=1971\r\nPie  ', 'Cake\r\nTea\r\nPie  ', 'Cake\r\nTea\r\nPie  '],
    ['YEAR=1971\r\nCake', 'Cake', 'Cake'],
    ['Cake\n  year:1971 \nPie', 'Cake\nPie', 'Cake\nPie'],
    ['Cake\nYEAR=1971 today', 'Cake\ntoday', 'Cake\ntoday'],
    ['Born YEAR=1971 in Bath 👩', 'Born in Bath 👩', 'Born in Bath 👩'],
    ['\n\nCake YEAR=1971', '\n\nCake', '\n\nCake'],
    ['a YEAR=1971 or year:0089', 'a or', 'a or year:0089'],
    ['YEAR=1971 year:1972', '', 'year:1972'],
    ['Tea & Cake > Pie YEAR=1971', 'Tea & Cake > Pie', 'Tea & Cake > Pie'],
  ])('tells the words from the marker, and changes its year in place: %j', (raw, body, out) => {
    const notes = EventAge.splitNotes(raw);
    expect(notes).toMatchObject({ body, year: 1971 });
    expect(raw.slice(notes.at)).toMatch(/^year[:=]1971/i);
    expect(changeYear(raw, '')).toBe(out);
    const changed = changeYear(raw, '1999');
    expect(changed).toBe(raw.replace('1971', '1999'));
    expect(changeYear(changed, '1971')).toBe(raw);
  });

  it('changes the first of several, and reads a character no text should hold as the card does', () => {
    expect(changeYear('a YEAR=1971 year:1980 b', '1999')).toBe('a YEAR=1999 year:1980 b');
    expect(changeYear('Cake \0YEAR=1950 YEAR=1971', '1999')).toBe('Cake \0YEAR=1950 YEAR=1999');
    const markup = '<b>Cake</b> \0YEAR=1950 YEAR=1971';
    expect(EventAge.splitNotes(markup)).toMatchObject({ body: markup, year: 1971 });
  });

  // Markup is changed by hand, whatever stands in it: the year is only shown.
  it.each<[raw: string, body: string]>([
    ['A<br>YEAR=1971<br>B', 'A<br>B'],
    ['<p>YEAR=1971</p><p>Pie</p>', '<p></p><p>Pie</p>'],
    ['Cake<div>YEAR=1971</div> year:1980', 'Cake<div></div>'],
    ['<td>Cake</td><td>YEAR=1971</td>', '<td>Cake</td><td></td>'],
    ['Cake<br class="new">YEAR=1971', 'Cake<br class="new">'],
    ['Born&nbsp;YEAR=1971', 'Born'],
    ['Tea &amp; Cake YEAR=1971', 'Tea &amp; Cake'],
    [
      '<a href="https://example.org/?year=2020">A</a> YEAR=1971',
      '<a href="https://example.org/?year=2020">A</a>',
    ],
    ['<a title="x YEAR=1971" href="#">A</a> YEAR=1971', '<a title="x YEAR=1971" href="#">A</a>'],
  ])(
    'hides a marker that surely stands in the text of markup, and changes none: %j',
    (raw, body) => {
      const notes = EventAge.splitNotes(raw);
      expect(notes).toMatchObject({ body, year: 1971 });
      expect(notes.at).toBeUndefined();
      for (const year of ['', '1999']) expect(changeYear(raw, year)).toBe(raw);
    },
  );

  it.each([
    '<a href="https://example.org/ticket">Tickets</a><br>YEAR=<i>1971</i>',
    '<span title="x YEAR=1971">YEAR=<i>1971</i></span>',
    '<!-- YEAR=1971 -->Birthday YEAR=<i>1971</i>',
    '<a title="x < y > YEAR=1971" href="https://example.org">Ticket</a> YEAR=1971',
    '<a title="A > B YEAR=1971" href="#">Tickets</a> YEAR=1971',
    '<a title=x>Tickets</a> YEAR=1971',
    'Cake YEAR=&#49;971',
    'I <3 cake YEAR=1971',
  ])('leaves notes as they are where a marker may stand elsewhere: %j', (raw) => {
    const notes = EventAge.splitNotes(raw);
    expect(notes).toMatchObject({ body: raw, year: 1971 });
    expect(notes.at).toBeUndefined();
    for (const year of ['', '1999']) expect(changeYear(raw, year)).toBe(raw);
  });

  it.each([
    'Cake',
    '',
    'YEAR = 1971',
    'YEAR=19711',
    'Academic Year: 2025',
    'https://example.com/?a=1&year=2024',
    'FISCALYEAR=2024',
    'fiscal<b>year=2024</b>',
    '<a href="https://example.com" title="x year=1971">Cake</a>',
  ])('finds no marker where the card counts none: %j', (raw) => {
    expect(EventAge.splitNotes(raw)).toEqual({ body: raw, year: null, markers: [] });
  });

  it('counts on the card what it counts here, a marker on a line of HTML too', () => {
    vi.useFakeTimers();
    vi.setSystemTime(FROZEN_NOW);
    onTestFinished(() => void vi.useRealTimers());
    const shown = displayed(birthday('Cake<br>YEAR=1976<br>Pie'), { show_description: true });
    expect(shown.summary).toBe('Annas Geburtstag (50)');
    expect(shown.description).toBe('CakePie');
  });

  it('reads notes full of open tags and quotes in linear time', () => {
    const start = performance.now();
    for (const piece of ['<', '<a="', "<a =' ", '<p', '= "', '  ']) {
      EventAge.splitNotes(piece.repeat(20_000) + ' YEAR=1971');
      EventAge.splitNotes(piece.repeat(20_000) + '> YEAR=1971');
    }
    expect(performance.now() - start).toBeLessThan(4000);
  });
});
