import { render as litRender } from 'lit';
import { describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import * as Grid from '../src/rendering/grid';
import * as Render from '../src/rendering/render';
import { forgetIntlFormats } from '../src/translations/intl-locales';
import { CARD_LANGUAGES } from '../src/translations/language-codes';
import * as EventUtils from '../src/utils/events';
import { formatEventTime, formatTime, isolateClockReadings } from '../src/utils/format';

/**
 * A 12-hour time carries its language's own day period where `Intl` writes one: `午前11:00`,
 * `오전 11:00`, `11:00 ص`, `du. 9:05`, `9:05 em`. The card wrote `11:00 AM` in every language
 * but Japanese, Korean and Chinese, so an Arabic or Swedish card was translated except for its
 * times. A language whose period `Intl` writes as AM and PM in some spelling (`a. m.`, `am`) keeps
 * the card's AM and PM byte for byte.
 *
 * The expectations are written out rather than taken from `Intl`, which is what the code reads:
 * deriving them would only restate it. They are Node 24's CLDR; a browser's may differ, and the
 * card follows the browser's.
 */

const morning = new Date(2026, 10, 10, 11, 0);
const afternoon = new Date(2026, 10, 10, 12, 30);
const evening = new Date(2026, 10, 10, 21, 5);

describe('12-hour times in the language of the card', () => {
  it('runs on a build with full locale data', () => {
    expect(new Intl.DateTimeFormat('ja', { hour: 'numeric', hour12: true }).format(morning)).toBe(
      '午前11時',
    );
  });

  const TABLE: [string, string, string, string][] = [
    ['ar', '11:00 ص', '12:30 م', '9:05 م'],
    ['bg', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['ca', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['cs', '11:00 dop.', '12:30 odp.', '9:05 odp.'],
    ['da', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['de', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['el', '11:00 π.μ.', '12:30 μ.μ.', '9:05 μ.μ.'],
    ['en', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['en-gb', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['es', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['et', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['eu', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['fi', '11:00 ap.', '12:30 ip.', '9:05 ip.'],
    ['fr', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['he', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['hr', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['hu', 'de. 11:00', 'du. 12:30', 'du. 9:05'],
    ['is', '11:00 f.h.', '12:30 e.h.', '9:05 e.h.'],
    ['it', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['ja', '午前11:00', '午後12:30', '午後9:05'],
    ['ko', '오전 11:00', '오후 12:30', '오후 9:05'],
    ['lt', '11:00 priešpiet', '12:30 popiet', '9:05 popiet'],
    ['lv', '11:00 priekšp.', '12:30 pēcp.', '9:05 pēcp.'],
    ['nb', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['nl', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['nn', '11:00 f.m.', '12:30 e.m.', '9:05 e.m.'],
    ['pl', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['pt', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['ro', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['ru', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['sk', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['sl', '11:00 dop.', '12:30 pop.', '9:05 pop.'],
    ['sr', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['sr-latn', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['sv', '11:00 fm', '12:30 em', '9:05 em'],
    ['th', '11:00 AM', '12:30 PM', '9:05 PM'],
    ['tr', 'ÖÖ 11:00', 'ÖS 12:30', 'ÖS 9:05'],
    ['uk', '11:00 дп', '12:30 пп', '9:05 пп'],
    ['vi', '11:00 SA', '12:30 CH', '9:05 CH'],
    ['zh-cn', '上午11:00', '下午12:30', '下午9:05'],
    ['zh-tw', '上午11:00', '下午12:30', '下午9:05'],
  ];

  it('covers every card language', () => {
    expect(TABLE.map(([language]) => language).sort()).toEqual([...CARD_LANGUAGES].sort());
  });

  it.each(TABLE)('writes %s as %j, %j and %j', (language, am, noon, pm) => {
    expect(formatTime(morning, false, false, language)).toBe(am);
    expect(formatTime(afternoon, false, false, language)).toBe(noon);
    expect(formatTime(evening, false, false, language)).toBe(pm);
  });

  it('keeps the padding and the 24-hour clock as they were', () => {
    expect(formatTime(evening, false, true, 'ja')).toBe('午後09:05');
    expect(formatTime(evening, true, false, 'ja')).toBe('21:05');
    expect(formatTime(evening, false)).toBe('9:05 PM');
  });

  it('writes an event row in the day period of the card', () => {
    const config = buildConfig({ time_24h: false });
    const event = {
      summary: 'Anna',
      start: { dateTime: morning.toISOString() },
      end: { dateTime: afternoon.toISOString() },
    } as Types.CalendarEventData;
    expect(formatEventTime(event, config, 'ja')).toBe('午前11:00 - 午後12:30');
    expect(formatEventTime(event, config, 'en')).toBe('11:00 AM - 12:30 PM');
  });

  it('keeps a day period beside its digits when a line wraps', () => {
    // The space after AM and PM becomes a no-break one when drawn; Korean's before the time too.
    expect(isolateClockReadings(formatTime(morning, false, false, 'ko'))).toBe(
      '\u2068오전\u00a011:00\u2069',
    );
    expect(isolateClockReadings('11:00 AM')).toBe('\u206811:00\u00a0AM\u2069');
  });

  it('keeps an Arabic reading whole after Arabic words, as a number is', () => {
    // A reading after a right-to-left letter is isolated and followed by a RIGHT-TO-LEFT MARK, as
    // AM and PM are; Arabic's own period is a right-to-left letter, so the isolate reads it so.
    const end = formatTime(new Date(2026, 10, 10, 0, 30), false, false, 'ar');
    expect(isolateClockReadings(`ينتهي غدًا الساعة ${end}`)).toBe(
      'ينتهي غدًا الساعة \u206812:30\u00a0ص\u2069\u200f',
    );
    const start = formatTime(evening, false, false, 'ar');
    expect(isolateClockReadings(`${start} - ${end}`)).toBe(
      '\u20689:05\u00a0م\u2069 - \u206812:30\u00a0ص\u2069',
    );
  });

  it('isolates a right-to-left day period after a left-to-right word', () => {
    // An Arabic card whose language file has not arrived writes English words around Arabic
    // readings; after "at" the reading left alone put ص at the far end of a right-to-left line.
    const end = formatTime(new Date(2026, 10, 10, 0, 30), false, false, 'ar');
    expect(isolateClockReadings(`until Saturday at ${end}`)).toBe(
      'until Saturday at \u206812:30\u00a0ص\u2069',
    );
    // A reading whose period is a left-to-right letter still joins the word before it.
    expect(isolateClockReadings('Ends tomorrow at 12:30 AM')).toBe(
      'Ends tomorrow at 12:30\u00a0AM',
    );
  });

  it('takes a day period only beside its minutes, and only where no letter follows it', () => {
    formatTime(evening, false, false, 'sv');
    expect(isolateClockReadings('9:05 em')).toBe('\u20689:05\u00a0em\u2069');
    // A word that only begins like a period, or a period with no time before it, is text.
    expect(isolateClockReadings('9:05 emil')).toBe('9:05 emil');
    expect(isolateClockReadings('9 em')).toBe('9 em');
  });

  it('keeps a day period that opens a time line as Intl writes it', () => {
    const config = buildConfig({ time_24h: false });
    const event = {
      summary: 'Anna',
      start: { dateTime: evening.toISOString() },
      end: { dateTime: new Date(2026, 10, 10, 22, 0).toISOString() },
    } as Types.CalendarEventData;
    expect(formatEventTime(event, config, 'hu')).toBe('du. 9:05 - du. 10:00');
  });

  it('asks for the period of the reading’s own hour', () => {
    // WebKit's Chinese names the evening apart from the afternoon, 晚上 and 下午; a period taken
    // once for every afternoon wrote "晚上1:05" for five past one.
    const Real = Intl.DateTimeFormat;
    // A function, not an arrow: the card calls it with `new`.
    const evenings = vi.spyOn(Intl, 'DateTimeFormat').mockImplementation(function (
      locales?: string | string[],
      options?: Intl.DateTimeFormatOptions,
    ) {
      const real = new Real(locales, options);
      if (!options?.hour12 || [locales].flat()[0] !== 'zh-cn') return real;
      return {
        formatToParts: (date: Date) =>
          real
            .formatToParts(date)
            .map((part) =>
              part.type === 'dayPeriod' && date.getHours() >= 19
                ? { ...part, value: '晚上' }
                : part,
            ),
      } as Intl.DateTimeFormat;
    } as unknown as typeof Intl.DateTimeFormat);
    forgetIntlFormats();
    try {
      expect(formatTime(new Date(2026, 10, 10, 13, 5), false, false, 'zh-cn')).toBe('下午1:05');
      expect(formatTime(evening, false, false, 'zh-cn')).toBe('晚上9:05');
    } finally {
      evenings.mockRestore();
      forgetIntlFormats();
    }
  });

  it.each(['grid', 'month'] as const)(
    'writes the times on %s in the day period of the card',
    (view) => {
      // Thursday 12 to Sunday 15 November 2026, on UTC: a block or line starting 11:00, and an
      // overnight one whose later day reads its end.
      const events = [
        {
          summary: 'Anna',
          start: { dateTime: '2026-11-12T11:00:00Z' },
          end: { dateTime: '2026-11-12T12:30:00Z' },
        },
        {
          summary: 'Ben',
          start: { dateTime: '2026-11-13T21:00:00Z' },
          end: { dateTime: '2026-11-14T09:05:00Z' },
        },
      ] as Types.CalendarEventData[];
      const config = buildConfig({
        view,
        time_24h: false,
        start_date: view === 'month' ? '2026-10-26' : '2026-11-12',
        days_to_show: view === 'month' ? 42 : 3,
      });
      const effective = ViewConfig.resolveEffectiveConfig(config, view);
      const days = EventUtils.groupEventsByDay(events, config, false, 'ja', view);
      const container = document.createElement('div');
      litRender(
        view === 'grid'
          ? Grid.renderGridGroupedEvents(days, effective, 'ja', undefined, null, morning)
          : Render.renderMonthGroupedEvents(days, new Date(2026, 9, 26), effective, 'ja', 4, null),
        container,
      );
      const text = container.textContent!.replace(/[\u2066-\u2069\u200f]/g, '');
      expect(text).toContain('午前11:00');
      expect(text).toContain('午前9:05');
    },
  );
});
