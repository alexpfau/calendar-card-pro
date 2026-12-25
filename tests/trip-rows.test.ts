/**
 * What each day of a split event a day or more long says (`Types.DayRow`): List draws the event
 * whole on its first day in view and a short row on each later one, "Day 2 of 3"; Columns name
 * the day where they read "All day".
 *
 * Every case goes through the card's own grouping, and most compare with an event under a day,
 * whose split rows say nothing of a day. Pinned to UTC like the rest of the unit project; how the
 * days fall where clocks change is `day-counter.dst.test.ts` and `split-time-text.dst.test.ts`.
 */
import { render } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import type * as Types from '../src/config/types';
import { resolveEffectiveConfig } from '../src/config/view';
import { renderEventContent } from '../src/rendering/leaves';
import { buildEventPresentation } from '../src/rendering/presentation';
import { CARD_LANGUAGE_STRINGS } from '../src/translations/registry';
import * as EventUtils from '../src/utils/events';
import * as FormatUtils from '../src/utils/format';
import * as MonthDay from '../src/utils/month-day';
import '../src/calendar-card-pro';

const read = (text: string) => text.replace(/[\u2066-\u2069]/g, '').replace(/\u00a0/g, ' ');

const event = (
  summary: string,
  start: string,
  end: string,
  extra: Partial<Types.CalendarEventData> = {},
): Types.CalendarEventData => ({
  summary,
  start: start.includes('T') ? { dateTime: `${start}:00.000Z` } : { date: start },
  end: end.includes('T') ? { dateTime: `${end}:00.000Z` } : { date: end },
  _entityId: 'calendar.anna',
  ...extra,
});

/** Friday 16:00 to Sunday 17:00. */
const LAKE = event('Lake', '2026-12-11T16:00', '2026-12-13T17:00', {
  location: 'Lake house',
  description: 'Bring towels',
});
/** Wednesday, Dec 9 to Friday, Dec 18. */
const BREAK = event('Break', '2026-12-09', '2026-12-19', { location: 'School' });
/** Friday to Tuesday, over the break. */
const VISIT = event('Visit', '2026-12-11', '2026-12-16');
/** Under a day, over midnight. */
const PARTY = event('Party', '2026-12-11T20:00', '2026-12-12T01:30', { location: 'Club' });
const CHOIR = event('Choir', '2026-12-12T18:00', '2026-12-12T19:00');

interface Row {
  day: string;
  title: string;
  /** The time row, or null where the row draws none. */
  time: string | null;
  place: string;
  notes: string;
  parts: ReturnType<typeof buildEventPresentation>['contentParts'];
  event: Types.CalendarEventData;
  presented: ReturnType<typeof buildEventPresentation>;
}

/** Every row a card draws, in order, as `processEvents`, grouping and the presentation make it. */
function rows(
  events: Types.CalendarEventData[],
  overrides: Partial<Types.Config> = {},
  { view = 'list', language = 'en', expanded = false } = {} as {
    view?: Types.EffectiveView;
    language?: string;
    expanded?: boolean;
  },
): Row[] {
  const config = buildConfig({
    entities: ['calendar.anna'],
    start_date: '2026-12-11',
    days_to_show: 3,
    time_24h: true,
    show_location: true,
    show_description: true,
    split_multiday_events: true,
    ...overrides,
  });
  const effective = resolveEffectiveConfig(config, view);
  return EventUtils.groupEventsByDay(
    EventUtils.processEvents(events, config),
    config,
    expanded,
    language,
    view,
  ).flatMap((day) =>
    day.events
      .filter((row) => !row._isEmptyDay)
      .map((row) => {
        const presented = buildEventPresentation(row, effective, language);
        const parts = presented.contentParts;
        return {
          day: FormatUtils.getLocalDateKey(new Date(day.timestamp)).slice(5),
          title: row.summary ?? '',
          time: parts.shouldShowTime ? read(parts.eventTime) : null,
          place: parts.eventLocation,
          notes: parts.eventDescription,
          parts,
          event: row,
          presented,
        };
      }),
  );
}

const lines = (found: Row[]) => found.map(({ day, title, time }) => `${day} ${title}: ${time}`);

beforeEach(() => {
  vi.useFakeTimers();
  // Thursday, the day before the lake.
  vi.setSystemTime(new Date('2026-12-10T10:00:00Z'));
});

afterEach(() => vi.useRealTimers());

describe('a trip in List', () => {
  it('is drawn whole on the day it begins, and short on each later one', () => {
    const found = rows([LAKE]);
    expect(lines(found)).toEqual([
      '12-11 Lake: 16:00 until Sunday, Dec 13 at 17:00',
      '12-12 Lake: Day 2 of 3',
      '12-13 Lake: Until 17:00 · day 3 of 3',
    ]);
    expect(found.map(({ place, notes }) => [place, notes])).toEqual([
      ['Lake house', 'Bring towels'],
      ['', ''],
      ['', ''],
    ]);
  });

  it('reads its first day exactly as the event reads unsplit', () => {
    const shown = {
      show_countdown: true,
      show_duration: true,
      show_time_left: true,
      allday_badge: 'time',
    } as Partial<Types.Config>;
    for (const [source, start] of [
      [LAKE, '2026-12-11'],
      [VISIT, '2026-12-11'],
      [BREAK, '2026-12-09'],
    ] as const) {
      const at = { ...shown, start_date: start, show_past_events: true };
      const [first] = rows([source], at);
      const [whole] = rows([source], { ...at, split_multiday_events: false });
      expect(first.parts, source.summary).toEqual(whole.parts);
    }
  });

  it('begins without its end under show_end_time: false, and names it on every row after', () => {
    const off = { show_end_time: false };
    expect(rows([LAKE], off).map(({ time }) => time)).toEqual([
      '16:00',
      'Day 2 of 3',
      'Until 17:00 · day 3 of 3',
    ]);
    // Begun before the first day in view, it names the end there, which nothing else says.
    expect(rows([LAKE], { ...off, start_date: '2026-12-12' })[0].time).toBe(
      'Until Sunday, Dec 13 at 17:00 · day 2 of 3',
    );
    // An all-day event has no end time to leave out.
    expect(rows([VISIT], off)[0].time).toBe('All day, until Tuesday, Dec 15');
  });

  it('names its real end and the day where it began before the first day in view', () => {
    const found = rows([BREAK]);
    expect(lines(found)).toEqual([
      '12-11 Break: Until Friday, Dec 18 · day 3 of 10',
      '12-12 Break: Day 4 of 10',
      '12-13 Break: Day 5 of 10',
    ]);
    expect(found.map(({ place }) => place)).toEqual(['School', '', '']);

    // A timed one names its time there too, and never its start, which is not that day's.
    expect(lines(rows([LAKE], { start_date: '2026-12-12' }))).toEqual([
      '12-12 Lake: Until Sunday, Dec 13 at 17:00 · day 2 of 3',
      '12-13 Lake: Until 17:00 · day 3 of 3',
    ]);
    expect(
      rows([LAKE], { start_date: '2026-12-13' }).map(({ time, place }) => [time, place]),
    ).toEqual([['Until 17:00 · day 3 of 3', 'Lake house']]);
  });

  it('starts from today where its past days are hidden, and from its start where they show', () => {
    vi.setSystemTime(new Date('2026-12-12T10:00:00Z'));
    expect(lines(rows([LAKE], { show_past_events: false }))).toEqual([
      '12-12 Lake: Ends tomorrow at 17:00 · day 2 of 3',
      '12-13 Lake: Until 17:00 · day 3 of 3',
    ]);
    const all = rows([LAKE], { show_past_events: true });
    expect(lines(all)).toEqual([
      '12-11 Lake: 16:00, ends tomorrow at 17:00',
      '12-12 Lake: Day 2 of 3',
      '12-13 Lake: Until 17:00 · day 3 of 3',
    ]);
    // Friday is over, whatever is left of the trip.
    expect(all.map(({ presented }) => presented.isPastEvent)).toEqual([true, false, false]);
  });

  it('leaves an event under a day its split rows as they were', () => {
    const found = rows([PARTY]);
    expect(lines(found)).toEqual([
      '12-11 Party: 20:00 until Saturday, Dec 12 at 1:30',
      '12-12 Party: Until 1:30',
    ]);
    expect(found.map(({ place }) => place)).toEqual(['Club', 'Club']);
    expect(found.every(({ event: row }) => row._dayOfEvent === undefined)).toBe(true);
  });

  it('draws one row, without a day, where splitting is off for the card or the calendar', () => {
    const whole = ['12-11 Lake: 16:00 until Sunday, Dec 13 at 17:00'];
    expect(lines(rows([LAKE], { split_multiday_events: false }))).toEqual(whole);
    expect(
      lines(
        rows([LAKE], { entities: [{ entity: 'calendar.anna', split_multiday_events: false }] }),
      ),
    ).toEqual(whole);
  });

  it('gives each entry that draws an event its own first row', () => {
    // Two entries of one calendar hold the same event, and two calendars one of the same name.
    const twice = rows([LAKE, { ...LAKE, _entityId: 'calendar.ben' }], {
      entities: ['calendar.anna', { entity: 'calendar.anna', label: 'Again' }, 'calendar.ben'],
    });
    expect(twice.filter(({ day }) => day === '12-11').map(({ place }) => place)).toEqual([
      'Lake house',
      'Lake house',
      'Lake house',
    ]);
    expect(twice.filter(({ day }) => day === '12-12').map(({ place }) => place)).toEqual([
      '',
      '',
      '',
    ]);
  });

  it('counts a merged trip as one, whichever calendar stands for each day', () => {
    // Anna's calendar shows weekdays only, so Ben's copy stands for the weekend.
    const found = rows([LAKE, { ...LAKE, _entityId: 'calendar.ben' }], {
      filter_duplicates: true,
      entities: [{ entity: 'calendar.anna', days_of_week: 'weekdays' }, 'calendar.ben'],
    });
    expect(found.map(({ day, event: row, place }) => [day, row._entityId, place])).toEqual([
      ['12-11', 'calendar.anna', 'Lake house'],
      ['12-12', 'calendar.ben', ''],
      ['12-13', 'calendar.ben', ''],
    ]);
  });

  it('gives each lane its own first row of a trip two calendars hold', () => {
    const found = rows([LAKE, { ...LAKE, _entityId: 'calendar.ben' }], {
      filter_duplicates: true,
      lanes: true,
      entities: ['calendar.anna', 'calendar.ben'],
    });
    expect(
      found.filter(({ place }) => place !== '').map(({ day, event: row }) => [day, row._entityId]),
    ).toEqual([
      ['12-11', 'calendar.anna'],
      ['12-11', 'calendar.ben'],
    ]);
  });

  it('keeps a private trip private on every day', () => {
    const found = rows([LAKE], { entities: [{ entity: 'calendar.anna', private: true }] });
    expect(lines(found)).toEqual([
      '12-11 Private: 16:00 until Sunday, Dec 13 at 17:00',
      '12-12 Private: Day 2 of 3',
      '12-13 Private: Until 17:00 · day 3 of 3',
    ]);
    expect(found.every(({ place, notes }) => place === '' && notes === '')).toBe(true);
  });
});

describe('a limit', () => {
  const EVENTS = [BREAK, VISIT, CHOIR];
  /** Every row of the window, unlimited: the two trips on each day, and the choir. */
  const ALL = [
    '12-11 Break',
    '12-11 Visit',
    '12-12 Break',
    '12-12 Visit',
    '12-12 Choir',
    '12-13 Break',
    '12-13 Visit',
  ];
  const names = (found: Row[]) => found.map(({ day, title }) => `${day} ${title}`);

  it('counts every day a trip covers, for the card and for a calendar', () => {
    expect(names(rows(EVENTS))).toEqual(ALL);
    expect(names(rows(EVENTS, { compact_events_to_show: 4 }))).toEqual(ALL.slice(0, 4));
    expect(
      names(rows(EVENTS, { entities: [{ entity: 'calendar.anna', compact_events_to_show: 3 }] })),
    ).toEqual(ALL.slice(0, 3));
    // Expanded, no limit applies, and the rows before it read the same.
    const limited = rows(EVENTS, { compact_events_to_show: 4 });
    const expanded = rows(EVENTS, { compact_events_to_show: 4 }, { expanded: true });
    expect(names(expanded)).toEqual(ALL);
    expect(lines(expanded).slice(0, 4)).toEqual(lines(limited));
  });

  it('is continued by a second card that skips as many: together they draw every row once', () => {
    const first = rows(EVENTS, { compact_events_to_show: 3 });
    const second = rows(EVENTS, { skip_first_events: 3 });
    expect([...names(first), ...names(second)]).toEqual(ALL);
    // The second card draws each trip's first row there with its end and its details.
    expect(lines(second)).toEqual([
      '12-12 Visit: Until Tuesday, Dec 15 · day 2 of 5',
      '12-12 Choir: 18:00 - 19:00',
      '12-13 Break: Until Friday, Dec 18 · day 5 of 10',
      '12-13 Visit: Day 3 of 5',
    ]);
  });

  it('counts trips by their days only while they are split', () => {
    expect(
      names(rows(EVENTS, { split_multiday_events: false, compact_events_to_show: 3 })),
    ).toEqual(['12-11 Break', '12-11 Visit', '12-12 Choir']);
  });

  it('keeps the end and the details on the earliest day drawn, latest first', () => {
    expect(lines(rows([BREAK], { event_order: 'latest_first' }))).toEqual([
      '12-13 Break: Day 5 of 10',
      '12-12 Break: Day 4 of 10',
      '12-11 Break: Until Friday, Dec 18 · day 3 of 10',
    ]);
  });
});

describe('a trip in Columns', () => {
  it('names its day where it read "All day", and keeps its details', () => {
    const found = rows([LAKE], {}, { view: 'column' });
    expect(lines(found)).toEqual([
      '12-11 Lake: 16:00 until Sunday, Dec 13 at 17:00',
      '12-12 Lake: Day 2 of 3',
      '12-13 Lake: Until 17:00 · day 3 of 3',
    ]);
    expect(found.map(({ place }) => place)).toEqual(['Lake house', 'Lake house', 'Lake house']);
    expect(lines(rows([VISIT], {}, { view: 'column' }))).toEqual([
      '12-11 Visit: Day 1 of 5',
      '12-12 Visit: Day 2 of 5',
      '12-13 Visit: Day 3 of 5',
    ]);
    // A one-day event is still all day.
    const holiday = event('Holiday', '2026-12-12', '2026-12-13');
    expect(lines(rows([holiday], {}, { view: 'column' }))).toEqual(['12-12 Holiday: All day']);
  });
});

describe('what else a row draws', () => {
  it('counts down on the first row alone, and to the whole trip', () => {
    const on = { show_countdown: true };
    expect(rows([LAKE], on).map(({ parts }) => parts.countdownStr)).toEqual([
      'tomorrow',
      null,
      null,
    ]);
    // Under way there is nothing to count, on Friday's row either, whose own day is over.
    vi.setSystemTime(new Date('2026-12-12T10:00:00Z'));
    const past = { ...on, show_past_events: true };
    expect(rows([LAKE], past).map(({ parts }) => parts.countdownStr)).toEqual([null, null, null]);
    // Over, the first row counts from the trip's end.
    vi.setSystemTime(new Date('2026-12-15T10:00:00Z'));
    const over = rows([LAKE], past).map(({ parts }) => parts);
    expect(over.map(({ countdownStr }) => countdownStr)).toEqual(['2 days ago', null, null]);
    expect(over[0].countUp).toBe(true);
  });

  it('says what is left on the first row alone, whichever day it is', () => {
    vi.setSystemTime(new Date('2026-12-13T12:00:00Z'));
    const left = (overrides: Partial<Types.Config>) =>
      rows([LAKE], { show_time_left: true, ...overrides }).map(({ parts }) =>
        parts.countdownStr === null ? null : [read(parts.countdownStr), parts.timeLeft],
      );
    expect(left({})).toEqual([['5 hr left', true]]);
    expect(left({ show_past_events: true })).toEqual([['5 hr left', true], null, null]);
    expect(left({ show_past_events: true, split_multiday_events: false })).toEqual([
      ['5 hr left', true],
    ]);
  });

  it('names the day once under the progress bar', () => {
    const drawn = (overrides: Partial<Types.Config>) =>
      rows([LAKE], { show_progress_bar: true, ...overrides }).map(({ time, parts }) => [
        time,
        parts.dayCounter,
      ]);
    expect(drawn({})).toEqual([
      ['16:00 until Sunday, Dec 13 at 17:00', 'Day 1 of 3'],
      ['Day 2 of 3', null],
      ['Until 17:00 · day 3 of 3', null],
    ]);
    // With no time row to name it, it stands where the bar would.
    expect(drawn({ show_time: false })).toEqual([
      [null, 'Day 1 of 3'],
      [null, 'Day 2 of 3'],
      [null, 'Day 3 of 3'],
    ]);
  });

  it('follows the switch for all-day events over several days, as the event does unsplit', () => {
    const times = (source: Types.CalendarEventData, overrides: Partial<Types.Config>) =>
      (['list', 'column'] as const).map((view) =>
        rows([source], overrides, { view }).map(({ time }) => time !== null),
      );
    const all = [
      [true, true, true],
      [true, true, true],
    ];
    const none = [
      [false, false, false],
      [false, false, false],
    ];
    expect(times(VISIT, { show_single_allday_time: false })).toEqual(all);
    expect(times(VISIT, { show_multiday_allday_time: false })).toEqual(none);
    expect(
      times(LAKE, { show_single_allday_time: false, show_multiday_allday_time: false }),
    ).toEqual(all);
    // The control: a one-day event follows the other switch.
    const holiday = event('Holiday', '2026-12-12', '2026-12-13');
    expect(times(holiday, { show_multiday_allday_time: false })).toEqual([[true], [true]]);
    expect(times(holiday, { show_single_allday_time: false })).toEqual([[false], [false]]);
  });

  it('keeps an all-day badge, with the day after it, and the pill around the title', () => {
    const badge = rows([VISIT], { allday_badge: 'time' }).map(({ parts }) => [
      parts.allDayBadge?.label,
      parts.eventTime,
    ]);
    expect(badge).toEqual([
      ['all day', 'until Tuesday, Dec 15'],
      ['all day', 'Day 2 of 5'],
      ['all day', 'Day 3 of 5'],
    ]);
    // Only the rows that name a day wrap it before the badge is cut: any other row, a one-day
    // event's among them, keeps the badge it had.
    const marked = (source: Types.CalendarEventData) =>
      rows([source], { allday_badge: 'time' }).map(({ event: row, parts }) => {
        const box = document.createElement('div');
        render(renderEventContent(row, buildConfig(), parts), box);
        return box.querySelector('.allday-badge')!.className;
      });
    const plain = 'allday-badge allday-pill-subtle';
    expect(marked(VISIT)).toEqual([
      plain,
      `${plain} allday-badge-day`,
      `${plain} allday-badge-day`,
    ]);
    expect(marked(event('Holiday', '2026-12-12', '2026-12-13'))).toEqual([plain]);

    const pill = rows([VISIT], { allday_badge: 'title' });
    expect(pill.every(({ parts }) => parts.titlePill !== undefined)).toBe(true);
    expect(pill[1].time).toBe('Day 2 of 5');
  });

  it('puts the day where the time goes: under the title, or beside it', () => {
    const place = (timePosition: 'below' | 'title') => {
      const later = rows([LAKE])[1];
      const box = document.createElement('div');
      render(renderEventContent(later.event, buildConfig(), later.parts, { timePosition }), box);
      return [
        box.querySelector('.summary-row .time')?.textContent?.trim() ?? null,
        box.querySelector('.time-location .time')?.textContent?.trim() ?? null,
      ].map((text) => (text === null ? null : read(text).replace(/\u2060/g, '')));
    };
    expect(place('below')).toEqual([null, 'Day 2 of 3']);
    expect(place('title')).toEqual(['Day 2 of 3', null]);
  });
});

describe('the words', () => {
  it('open the day on a small letter after the end, but for German', () => {
    const last = (language: string) => rows([LAKE], {}, { language })[2].time;
    expect(last('de')).toBe('Bis 17:00 · Tag 3 von 3');
    expect(last('fr')).toBe("Jusqu'à 17:00 · jour 3 sur 3");
    expect(last('el')).toBe('Έως 17:00 · ημέρα 3 από 3');
    expect(last('ja')).toBe('～ 17:00 · 3日目（全3日）');
  });

  it('are there in every card language, on every day', () => {
    for (const [language, strings] of Object.entries(CARD_LANGUAGE_STRINGS)) {
      const counter = (day: number) => FormatUtils.formatDayOfEvent(day, 3, language);
      const [first, second, last] = rows([LAKE], {}, { language }).map(({ time }) => time ?? '');
      expect(first, language).not.toContain(' · ');
      expect(second, language).toBe(read(FormatUtils.capitalizeFirstLetter(counter(2))));
      expect(last.split(' · ')[1]?.toLowerCase(), language).toBe(counter(3).toLowerCase());
      expect(last, language).not.toContain('{');
      expect(strings.dayOfEvent, language).toBeTruthy();
    }
  });
});

describe("Month's lists of a day", () => {
  it('name every day as Columns do, since each shows one day by itself', () => {
    const config = resolveEffectiveConfig(
      buildConfig({ entities: ['calendar.anna'], view: 'month', time_24h: true }),
      'month',
    );
    const found = MonthDay.monthDayLists(
      EventUtils.processEvents([LAKE], config),
      config,
      new Date('2026-12-11T00:00:00Z'),
      3,
      'en',
    ).flat();
    // The day keeps its words together, with spaces that do not break.
    expect(
      found.map((row) => FormatUtils.formatEventTime(row, config, 'en').replace(/\u00a0/g, ' ')),
    ).toEqual(['16:00 until Sunday, Dec 13 at 17:00', 'Day 2 of 3', 'Until 17:00 · day 3 of 3']);
    // None is a short row, so each keeps its event's details.
    expect(found.map((row) => row._dayOfEvent?.row)).toEqual(['column', 'column', 'column']);
  });
});

describe('a focused row of a trip', () => {
  it('keeps its focus as an event comes in above it', async () => {
    const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
      setConfig(config: unknown): void;
      hass: unknown;
      updateEvents(force: boolean): Promise<void>;
      readonly updateComplete: Promise<boolean>;
    };
    let answer = [LAKE];
    card.setConfig({
      entities: ['calendar.anna'],
      start_date: '2026-12-11',
      days_to_show: 3,
      split_multiday_events: true,
    });
    card.hass = {
      states: { 'calendar.anna': { entity_id: 'calendar.anna', state: 'off', attributes: {} } },
      locale: { language: 'en' },
      callApi: () => Promise.resolve(answer.map((source) => ({ ...source }))),
    };
    document.body.appendChild(card);
    const events = async () => {
      await card.updateEvents(true);
      await card.updateComplete;
      return [...card.shadowRoot!.querySelectorAll<HTMLElement>('.event')];
    };
    const saturday = (await events())[1];
    saturday.tabIndex = 0;
    saturday.focus();
    expect(card.shadowRoot!.activeElement).toBe(saturday);

    // An all-day event of an earlier title sorts above the trip's Saturday.
    answer = [LAKE, event('Advent', '2026-12-12', '2026-12-13')];
    const after = await events();
    expect(after.map((row) => row.querySelector('.summary')?.textContent?.trim())).toEqual([
      'Lake',
      'Advent',
      'Lake',
      'Lake',
    ]);
    expect(after[2]).toBe(saturday);
    expect(card.shadowRoot!.activeElement).toBe(saturday);
    card.remove();
  });
});
