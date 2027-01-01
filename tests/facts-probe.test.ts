/**
 * The few dates of a second calendar an opened day's room is measured by, held to every date around them in
 * every language the card has (backlog item 1103).
 */
import { describe, expect, it } from 'vitest';

import { SECONDARY_CALENDARS } from '../src/config/secondary-calendars';
import { widestSecondary } from '../src/rendering/facts-probe';
import { CARD_LANGUAGES } from '../src/translations/language-codes';
import { secondaryDate } from '../src/utils/secondary-date';

/** As the copies are written: every figure as wide as the next, and a Hebrew day in its widest letters. */
const evened = (text: string) => text.replace(/\d/g, '0').replace(/^[א-ת]+[׳״][א-ת]?(?= )/, 'כ״ה');

describe.each(SECONDARY_CALENDARS)('the widest dates of %s', (calendar) => {
  it('are among the few that are measured, in every language', () => {
    for (const language of CARD_LANGUAGES) {
      const kept = widestSecondary(new Date(2027, 0, 4), language, {
        secondary_calendar: calendar,
      });
      expect(kept.length, language).toBeGreaterThan(0);
      expect(kept.length, language).toBeLessThanOrEqual(16);
      // Each by its words, in as many figures as it has at most.
      const words = (text: string) => text.replace(/0/g, '');
      const most = new Map<string, number>();
      for (const text of kept) {
        most.set(words(text), Math.max(text.length, most.get(words(text)) ?? 0));
      }
      const least = kept.length < 16 ? 0 : Math.min(...kept.map((text) => text.length));
      for (let day = 0; day < 1096; day++) {
        const { text } = secondaryDate(new Date(2026, 0, 1 + day), calendar, language, 'full')!;
        const even = evened(text);
        // One left out is no longer than any that is measured.
        if (even.length > least) {
          expect(most.get(words(even)), `${language}: ${text}`).toBeGreaterThanOrEqual(even.length);
        }
      }
    }
  });
});
