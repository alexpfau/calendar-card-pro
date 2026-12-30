/**
 * `first_day_of_week` moves the fetch window, and nothing noticed.
 *
 * `start_date` accepts a relative grammar — `start_of_week`, `monday+1w` and friends —
 * and `getTimeWindow` resolves it through `parseStartDateExpression(trimmed,
 * firstDayOfWeek, …)` (`events.ts`). So the *same* `start_date: start_of_week` produces a
 * Sunday window under `first_day_of_week: sunday` and a Monday window under `monday`.
 *
 * That makes it a fetch-affecting option, and `FETCH_TIME_KEYS` in `view.ts` lists it as
 * one. But it appeared in none of the three places that act on that classification:
 *
 * - `getBaseCacheKey`, so two different windows shared one cache entry
 * - `hasConfigChanged`, so changing it did not even ask for a refetch
 * - `generateDeterministicId`, so the card's query identity did not move with it, and a
 *   refresh that came back empty kept the previous window's events on screen
 *
 * The result was a card that kept showing the previous week's window after the setting
 * changed, until the cache TTL expired or the page was hard-reloaded. Silent, and easy to
 * read as the option not working at all.
 *
 * These tests pin both halves. They are written against a `start_date` that actually
 * depends on the setting, because one that does not — an absolute `2026-06-17` — cannot
 * tell a fixed key from a correct one.
 *
 * A later revision moved the key from the *raw* setting to the *resolved* weekday. The
 * raw value is not an identity: `first_day_of_week: system` is a single string that
 * resolves to a different weekday per Home Assistant profile, so two genuinely different
 * windows still shared one entry under it. The earlier version of this file passed
 * `'sunday'` and `'monday'` as strings and could not see that — two different strings
 * trivially produce two different keys. `getBaseCacheKey` now takes `number`, so the
 * compiler rejects the raw value at the call site and the wiring cannot regress silently.
 *
 * The query identity kept the raw string longer, and with it every key, since each key begins
 * with the identity: `system` beside `monday` split one window into two loads, and a profile
 * change under `system` moved the window without moving the identity. It takes the resolved
 * weekday now too, by the key's own rule (`Helpers.firstDayKeyPart`), and the last case below
 * reconciles the two. `first-day-of-week-identity.test.ts` pins what that changes for cards.
 */

import { describe, expect, it } from 'vitest';

import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import * as EventUtils from '../src/utils/events';
import * as FormatUtils from '../src/utils/format';
import * as Helpers from '../src/utils/helpers';
import * as StartDate from '../src/utils/start-date';

/** A config differing from the default only in the fields named. */
function config(overrides: Partial<Types.Config>): Types.Config {
  return {
    ...Config.DEFAULT_CONFIG,
    entities: ['calendar.personal'],
    ...overrides,
  } as Types.Config;
}

describe('first_day_of_week is treated as the fetch-affecting option it is', () => {
  /** `getBaseCacheKey` with only the resolved weekday varying. */
  function keyFor(firstDayOfWeek: number | undefined, startDate = 'start_of_week'): string {
    return EventUtils.getBaseCacheKey('inst', ['calendar.personal'], 7, startDate, firstDayOfWeek);
  }

  it('changes the cache key when the start date depends on it', () => {
    expect(keyFor(0)).not.toBe(keyFor(1));
  });

  it('still produces a stable key for two configs that agree', () => {
    // The other direction, so the key is not merely being made unique per call.
    expect(keyFor(1)).toBe(keyFor(1));
  });

  it('keeps Sunday in the key even though it resolves to zero', () => {
    // The trap the numeric contract introduces. The key used to be appended behind a
    // truthiness test, which is correct for a non-empty string and wrong for `0`:
    // Sunday would have silently produced the same key as "no weekday supplied",
    // reintroducing the collision this file exists to prevent.
    expect(keyFor(0)).not.toBe(keyFor(undefined));
  });

  it('ignores the weekday when the start date does not depend on it', () => {
    // The control for the three above. An absolute start date resolves to the same
    // window whatever the week starts on, so keying on the weekday there would split
    // one cache entry into seven for no reason.
    expect(keyFor(0, '2026-06-17')).toBe(keyFor(1, '2026-06-17'));
  });

  it('keeps the weekday in the key when the start date is padded', () => {
    // `getTimeWindow` trims before parsing, so a quoted `" start_of_week"` resolves
    // week-relatively and asks Home Assistant for a different set of days per profile.
    // The key was built from the *untrimmed* value against a regex anchored at `^`, so
    // the leading space made it look absolute and dropped the weekday — handing a
    // Sunday-start and a Monday-start profile the same entry for different windows.
    //
    // Whitespace normalization now lives with the grammar in `isWeekRelative`, which is
    // the only thing that knows `start_of_week` is the sole weekday-dependent anchor.
    expect(keyFor(0, ' start_of_week')).not.toBe(keyFor(1, ' start_of_week'));
    expect(keyFor(0, 'start_of_week ')).not.toBe(keyFor(1, 'start_of_week '));
  });

  it('drops the weekday for a weekday anchor, which does not depend on it', () => {
    // The other half of asking the grammar rather than a regex. `monday` means "the next
    // Monday from today" and lands on the same date whatever the week starts on, so the
    // old alternation — which matched every weekday prefix — was splitting one entry
    // into seven. Over-matching is only ever wasted fetches, which is why it survived,
    // but it is still wrong and the same lookup now answers both directions.
    expect(keyFor(0, 'monday')).toBe(keyFor(1, 'monday'));
    expect(keyFor(0, 'sat+3')).toBe(keyFor(1, 'sat+3'));
  });

  it('resolves system to a different weekday per profile', () => {
    // Why the key takes the resolved value rather than the raw setting: this is one
    // config string, and it is not an identity. Both halves of the composition are
    // asserted — the resolution differs, and the differing results key differently.
    const sunday = FormatUtils.getFirstDayOfWeek('system', { first_weekday: 'sunday' });
    const monday = FormatUtils.getFirstDayOfWeek('system', { first_weekday: 'monday' });

    expect(sunday).not.toBe(monday);
    expect(keyFor(sunday)).not.toBe(keyFor(monday));
  });

  it('asks for a refetch when it changes', () => {
    const previous = config({ start_date: 'start_of_week', first_day_of_week: 'sunday' });
    const current = config({ start_date: 'start_of_week', first_day_of_week: 'monday' });

    expect(Config.hasConfigChanged(previous, current)).toBe(true);
  });

  it('does not ask for a refetch when nothing data-affecting moved', () => {
    // The control. `event_font_size` is pure presentation, so a change to it must not
    // reach the API — otherwise the assertion above would pass for the wrong reason.
    const previous = config({ first_day_of_week: 'monday', event_font_size: '14px' });
    const current = config({ first_day_of_week: 'monday', event_font_size: '18px' });

    expect(Config.hasConfigChanged(previous, current)).toBe(false);
  });

  /** `generateDeterministicId` with only the resolved weekday varying. */
  function idFor(firstDayOfWeek: number | undefined, startDate = 'start_of_week'): string {
    return Helpers.generateDeterministicId(['calendar.personal'], 7, startDate, firstDayOfWeek);
  }

  it('moves the query identity when it changes', () => {
    // `_instanceId` is what the failed-refresh guard compares to decide whether the
    // events already on screen belong to the query now being asked. It was built
    // without the weekday while `hasConfigChanged` treated the weekday as
    // fetch-affecting, so the two disagreed: a Sunday → Monday change asked for a
    // refetch, the refetch came back empty, and the guard concluded the previous
    // Sunday window was still current and kept it.
    expect(idFor(0)).not.toBe(idFor(1));
  });

  it('keeps the query identity stable when the weekday does not', () => {
    // The control, in the same shape as the cache-key pair above.
    expect(idFor(1)).toBe(idFor(1));
  });

  it('keeps Sunday in the query identity even though it resolves to zero', () => {
    expect(idFor(0)).not.toBe(idFor(undefined));
  });

  it('leaves the weekday out of the query identity where it does not move the window', () => {
    // Every cache key begins with the identity, so a weekday kept in it here split one
    // window's load in two, as the raw setting once did for `system` beside `monday`.
    expect(idFor(0, '2026-06-17')).toBe(idFor(1, '2026-06-17'));
    expect(idFor(0, 'monday')).toBe(idFor(1, 'monday'));
    expect(idFor(0, '')).toBe(idFor(1, ''));
  });

  it('agrees with the cache key on where the weekday counts', () => {
    // The identity and the key are compared and nested, so they must agree on every start
    // date, not only on the ones the cases above happen to name. Both sides are measured,
    // so the reconciliation fails if either stops depending on the weekday.
    const startDates = [
      'start_of_week',
      ' start_of_week',
      'start_of_week+7',
      'start_of_week-1w',
      'end_of_week',
      'today',
      'today+3',
      'monday',
      'sat+3',
      '2026-06-17',
      '2026-06-17T08:00:00',
      '',
    ];
    const counted = (keyOf: (firstDayOfWeek: number, startDate: string) => string) =>
      startDates.filter((startDate) => keyOf(0, startDate) !== keyOf(1, startDate));

    expect(counted(idFor)).toEqual(counted(keyFor));
    // By value, so neither side can pass by ignoring the weekday everywhere.
    expect(counted(keyFor)).toEqual([
      'start_of_week',
      ' start_of_week',
      'start_of_week+7',
      'start_of_week-1w',
    ]);
  });

  it('counts the weekday for a week-relative start date written in capitals', () => {
    expect(keyFor(0, 'START_OF_WEEK')).not.toBe(keyFor(1, 'START_OF_WEEK'));
    expect(idFor(0, 'START_OF_WEEK')).not.toBe(idFor(1, 'START_OF_WEEK'));
  });
});

describe('a start date names its own query and cache entry, in any case', () => {
  // Expressions are case-insensitive, and `Today`, `THU` and `START_OF_WEEK` hold a `T` of their
  // own. The key and the identity once cut every start date at its first `T`, meant for an ISO
  // date-time, so `Today+7` was keyed as no start date: two cards on different windows shared one
  // entry and one identity, and overwrote each other.
  const NOW = new Date('2026-06-17T10:00:00Z');
  const startDates = [
    '',
    'today',
    'Today+7',
    'TODAY+14',
    'THU',
    'Tue+1w',
    'START_OF_WEEK',
    'Start_of_Week+7',
    '2026-06-17',
    '2026-06-24',
    '2026-06-24T08:00:00',
    '2026-03-16T00:30:00+02:00',
    '2026-03-16T00:30:00-02:00',
  ];
  const windowOf = (startDate: string): string =>
    StartDate.getTimeWindow(7, startDate, 1, NOW).start.toISOString();

  it('keeps apart any two that resolve to different windows', () => {
    const shared: string[] = [];
    for (const a of startDates) {
      for (const b of startDates) {
        if (a >= b || windowOf(a) === windowOf(b)) continue;
        const key = (s: string) => EventUtils.getBaseCacheKey('inst', ['calendar.anna'], 7, s, 1);
        const id = (s: string) => Helpers.generateDeterministicId(['calendar.anna'], 7, s, 1);
        if (key(a) === key(b)) shared.push(`key: ${a} | ${b}`);
        if (id(a) === id(b)) shared.push(`id: ${a} | ${b}`);
      }
    }
    expect(shared).toEqual([]);
    // The sample holds windows that differ, so the loop above compared something.
    expect(new Set(startDates.map(windowOf)).size).toBeGreaterThan(5);
  });

  it('names an ISO date-time by the day it resolves to', () => {
    expect(Helpers.startDateKeyPart('2026-06-24T08:00:00')).toBe('2026-06-24');
    expect(Helpers.startDateKeyPart(' 2026-03-16T00:30:00+02:00 ')).toBe('2026-03-15');
    expect(Helpers.startDateKeyPart('2026-03-16T00:30:00-02:00')).toBe('2026-03-16');
    expect(Helpers.startDateKeyPart('2026-03-15T12:00:00Z')).toBe('2026-03-15');
    expect(Helpers.startDateKeyPart('Today+7')).toBe('Today+7');
    expect(Helpers.startDateKeyPart('THU')).toBe('THU');
    expect(Helpers.startDateKeyPart(undefined)).toBe('');
  });
});
