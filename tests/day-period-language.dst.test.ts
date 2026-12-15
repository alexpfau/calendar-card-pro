import { describe, expect, it } from 'vitest';

import { formatTime } from '../src/utils/format';

/**
 * A 12-hour reading's day period comes from `Intl` for the reading's own hour, so it has to name
 * the hour the wall clock shows, on the days the clocks change as on any other. Under `TZ=UTC`
 * the local hour and the UTC hour are the same number every day, so a period taken from the UTC
 * hour would pass there and be wrong for half the evening in every other zone.
 *
 * The oracle is `Intl`'s own whole reading, which the card does not use: it takes only the period
 * and its side, and writes the digits itself. The languages are those where the two write the
 * digits alike (no padded hour, a colon), so the readings must match character for character
 * once spaces are made plain. No zone is uniquely required here; every one this file runs under
 * has hours where a UTC-hour period would differ.
 */

const LANGUAGES = ['ar', 'cs', 'el', 'hu', 'ja', 'ko', 'sv', 'tr', 'uk', 'vi', 'zh-cn', 'en'];

const HOUR = 3_600_000;

/** Every instant on the hour, and at :05 past, across the two days around each clock change. */
function aroundChanges(year: number): Date[] {
  const instants: Date[] = [];
  let previous = new Date(year, 0, 1).getTimezoneOffset();
  for (
    let at = new Date(year, 0, 1).getTime();
    at < new Date(year + 1, 0, 1).getTime();
    at += HOUR
  ) {
    const offset = new Date(at).getTimezoneOffset();
    if (offset !== previous) {
      for (let step = at - 24 * HOUR; step < at + 24 * HOUR; step += HOUR) {
        instants.push(new Date(step), new Date(step + 5 * 60_000));
      }
      previous = offset;
    }
  }
  return instants;
}

describe('a 12-hour day period across the clock changes', () => {
  it('runs in a zone whose clocks change', () => {
    expect(new Date(2026, 0, 15).getTimezoneOffset()).not.toBe(
      new Date(2026, 6, 15).getTimezoneOffset(),
    );
    expect(aroundChanges(2026).length).toBe(2 * 2 * 48);
  });

  it.each(LANGUAGES)('names the hour the clock shows in %s', (language) => {
    const intl = new Intl.DateTimeFormat(language, {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    let compared = 0;
    for (const at of aroundChanges(2026)) {
      expect(formatTime(at, false, false, language), at.toISOString()).toBe(
        intl.format(at).replace(/\s/g, ' '),
      );
      compared++;
    }
    expect(compared).toBe(192);
  });
});
