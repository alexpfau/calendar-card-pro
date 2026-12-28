import { describe, expect, it, onTestFinished, vi } from 'vitest';

import type * as Types from '../src/config/types';
import type { Draft, PopoverParams } from '../src/interaction/popover-model';
import type { RepeatEnd } from '../src/interaction/rrule';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';

/**
 * What a change of this and all future events sends for a series that ends (`series-end.ts`), so that
 * Home Assistant's Local Calendar keeps its dates with every version of `ical` it may have.
 *
 * Each row was tried on these versions, on December 27, 2026: the calendar written to with what the
 * popover sends, serialized, opened again and its dates listed. 14.4.0 did as 14.3.1 did, and those
 * after 14.5.0 as that one. The two figures are how many dates nine Tuesdays, or what is said, had
 * after what the popover sent before; with the rule in the table all have the third.
 */
const TRIED = ['14.3.1', '14.4.0', '14.5.0', '14.6.0', '15.0.0', '16.0.0'];

const CALENDAR = 'calendar.ben';
const HOUR = 3600000;
const DAY = 24 * HOUR;

type Row = Pick<
  Types.CalendarEventData,
  'summary' | 'uid' | 'rrule' | 'recurrence_id' | 'start' | 'end'
>;

/** The dates of a series as Home Assistant answers with them, at four in the afternoon there. */
const series = (rrule: string, days: readonly string[], offset = '+00:00'): Row[] =>
  days.map((day) => ({
    summary: 'Swim',
    uid: '4d7aa704-023c-11f2-9083-960745467cfe',
    rrule,
    recurrence_id: `${day.replace(/-/g, '')}T160000`,
    start: { dateTime: `${day}T16:00:00${offset}` },
    end: { dateTime: `${day}T17:00:00${offset}` },
  }));
const every = (first: string, days: number, count: number) =>
  Array.from({ length: count }, (_, index) =>
    new Date(Date.parse(first) + index * days * DAY).toISOString().slice(0, 10),
  );
const TUESDAYS = every('2026-11-03', 7, 9);
const NINE = 'FREQ=WEEKLY;COUNT=9;BYDAY=TU';
const nine = (rrule = NINE) => series(rrule, TUESDAYS);
const allDay = (rows: Row[]): Row[] =>
  rows.map((row) => {
    const day = row.start.dateTime!.slice(0, 10);
    const next = new Date(Date.parse(day) + DAY).toISOString().slice(0, 10);
    return {
      ...row,
      recurrence_id: day.replace(/-/g, ''),
      start: { date: day },
      end: { date: next },
    };
  });
/** Without some of its dates, as after deleting them. */
const without = (rows: Row[], ...gone: number[]) =>
  rows.filter((_, index) => !gone.includes(index));
/** With one of its dates changed alone, which has no rule any more. */
const alone = (rows: Row[], at: number) =>
  rows.map((row, index) => (index === at ? { ...row, rrule: null } : row));

type Change = (draft: Draft) => Partial<Draft>;
type Popover = HTMLElement & {
  hass?: Types.Hass;
  _draft: Draft;
  showDialog(params: PopoverParams): void;
  readonly updateComplete: Promise<boolean>;
  _update(changes: Partial<Draft>): void;
  _setTimes(times: Draft['times']): void;
  _requestClose(mode: 'save', range: string): boolean;
};

const title: Change = () => ({});
const by =
  (time: number): Change =>
  ({ times }) => ({
    times: {
      ...times,
      start: new Date(times.start.getTime() + time),
      end: new Date(times.end.getTime() + time),
    },
  });
const [later, earlier, nextDay] = [by(HOUR), by(-HOUR), by(DAY)];
const wholeDay: Change = ({ times }) => ({
  times: { ...times, allDay: true, end: new Date(times.start) },
});
const rule =
  (changes: { interval?: number; end?: RepeatEnd; freq?: 'daily' }): Change =>
  ({ repeat }) =>
    repeat.kind === 'rule'
      ? {
          repeat: {
            kind: 'rule',
            rule: { ...repeat.rule, ...changes, ...(changes.freq && { weekdays: [] }) },
          },
        }
      : {};
const times = (count: number): Change => rule({ end: { kind: 'after', count } });

interface Where {
  range?: string;
  platform?: string;
  timeZone?: string;
  /** The days an integration answers for at most. */
  most?: number;
  /** The calendar to move it to, of the same integration. */
  to?: string;
  /** Takes what Home Assistant is asked for. */
  asked?: string[];
}

/** Saves a change from one of the dates on, and answers with the event sent. */
async function send(
  rows: readonly Row[],
  at: number,
  change: Change,
  {
    range = 'THISANDFUTURE',
    platform = 'local_calendar',
    timeZone = 'UTC',
    most = Infinity,
    to = CALENDAR,
    asked = [],
  }: Where = {},
): Promise<Record<string, unknown>> {
  const sent: Array<Record<string, unknown>> = [];
  const el = document.createElement(EVENT_POPOVER_TAG) as Popover;
  const time = (bound: Row['start']) => Date.parse((bound.dateTime ?? bound.date)!);
  el.hass = {
    states: {},
    entities: { [CALENDAR]: { platform }, [to]: { platform } },
    config: { time_zone: timeZone },
    localize: () => '',
    callWS: async (message: Record<string, unknown>) => {
      if (message.type === 'map_tiles/access_token') throw { code: 'unknown_command' };
      if (/event\/(?:create|update)$/.test(String(message.type))) sent.push(message);
    },
    callApi: async (_method: string, path: string) => {
      asked.push(path);
      const query = new URL(path, 'http://home.invalid').searchParams;
      const start = Date.parse(query.get('start')!);
      const end = Math.min(Date.parse(query.get('end')!), start + most * DAY);
      return rows.filter((row) => time(row.start) < end && time(row.end!) > start);
    },
  } as unknown as Types.Hass;
  const row = rows[at];
  el.showDialog({
    mode: 'event',
    calendarId: CALENDAR,
    entry: {
      summary: row.summary,
      uid: row.uid,
      rrule: row.rrule,
      recurrence_id: row.recurrence_id,
      dtstart: row.start.dateTime ?? row.start.date,
      dtend: row.end!.dateTime ?? row.end!.date,
    },
    canEdit: true,
    canDelete: true,
    color: 'red',
    calendars: [
      { id: CALENDAR, name: 'Ben', color: 'red' },
      { id: 'calendar.anna', name: 'Anna', color: 'blue' },
    ],
    language: 'en',
    hour24: true,
    dark: false,
    updated: () => undefined,
  } as PopoverParams);
  document.body.append(el);
  onTestFinished(() => el.remove());
  const { times: moved, ...rest } = change(el._draft);
  if (moved) el._setTimes(moved);
  el._update({ summary: 'Swim lesson', calendarId: to, ...rest });
  el._requestClose('save', range);
  await vi.waitFor(() => expect(sent).toHaveLength(1));
  return sent[0].event as Record<string, unknown>;
}

const OPEN = 'FREQ=WEEKLY;BYDAY=TU';
/** Nine Tuesdays changed from the fifth on, whose first part ends a second before that one. */
const PART = `${OPEN};UNTIL=20261201T155959`;
const ENDS = `${OPEN};UNTIL=20261229T160000`;

describe(`a series that ends, kept by ical ${TRIED.join(', ')}`, () => {
  it.each<
    [string, Row[], number, Change, before: number | string, from145: number, now: number, string?]
  >([
    // Left out, the count it has is kept, less the dates before.
    ['its title, from the second', nine(), 1, title, 9, 10, 9],
    ['its title, from the last', nine(), 8, title, 9, 17, 9],
    ['its title, all day', allDay(nine()), 1, title, 9, 10, 9],
    // From its first date on both take the count as it is.
    ['a later time, from the first', nine(), 0, later, 9, 9, 9, NINE],
    ['a later time, from the second', nine(), 1, later, 8, 10, 9, `${OPEN};UNTIL=20261229T235959`],
    [
      'a later time, from the last',
      nine(),
      8,
      later,
      'failed',
      17,
      9,
      `${OPEN};UNTIL=20261229T235959`,
    ],
    ['an earlier time', nine(), 1, earlier, 9, 10, 9, `${OPEN};UNTIL=20261229T235959`],
    ['another day', nine(), 1, nextDay, 9, 10, 9, 'FREQ=WEEKLY;BYDAY=WE;UNTIL=20261230T235959'],
    ['one date more', nine(), 1, times(10), 10, 11, 10, `${OPEN};UNTIL=20270105T235959`],
    ['one date less', nine(), 1, times(8), 8, 9, 8, `${OPEN};UNTIL=20261222T235959`],
    [
      'every other week, from the third',
      nine(),
      2,
      rule({ interval: 2 }),
      10,
      11,
      9,
      'FREQ=WEEKLY;INTERVAL=2;BYDAY=TU;UNTIL=20270209T235959',
    ],
    [
      'an end after five, from the first',
      nine(OPEN),
      0,
      times(5),
      5,
      5,
      5,
      `${NINE.replace('9', '5')}`,
    ],
    [
      'one date less, from the first, the last deleted',
      without(nine(), 8),
      0,
      times(8),
      8,
      8,
      8,
      NINE.replace('9', '8'),
    ],
    // An end on a day.
    ['its title, ending on a day', nine(ENDS), 1, title, 9, 9, 9, ENDS],
    [
      'a later time in a first part',
      nine(PART).slice(0, 4),
      1,
      later,
      5,
      5,
      4,
      `${OPEN};UNTIL=20261130T235959`,
    ],
    [
      'a later time, ending on a day',
      nine(ENDS),
      1,
      later,
      9,
      9,
      9,
      `${OPEN};UNTIL=20261229T170000Z`,
    ],
    // Moved past its end, the event changed was gone.
    [
      'another day for the last',
      nine(ENDS),
      8,
      nextDay,
      8,
      8,
      9,
      'FREQ=WEEKLY;BYDAY=WE;UNTIL=20261230T235959',
    ],
  ])('%s', async (_what, rows, at, change, _before, _from145, _now, rrule) => {
    const event = await send(rows, at, change);
    expect(event.summary).toBe('Swim lesson');
    expect(event.rrule).toBe(rrule);
    expect('rrule' in event).toBe(rrule !== undefined);
  });

  it.each<[string, string, string[], number, Change, string]>([
    ['every third day', 'FREQ=DAILY;INTERVAL=3', every('2026-11-03', 3, 9), 2, later, '20261127'],
    [
      'on two weekdays, every other week',
      'FREQ=WEEKLY;INTERVAL=2;BYDAY=TU,SU',
      ['2026-11-03', '2026-11-08', '2026-11-17', '2026-11-22', '2026-12-01', '2026-12-06'],
      1,
      times(8),
      '20261220',
    ],
    [
      'on the 31st',
      'FREQ=MONTHLY',
      ['2026-10-31', '2026-12-31', '2027-01-31', '2027-03-31'],
      1,
      times(6),
      '20270731',
    ],
    [
      'on the last Friday',
      'FREQ=MONTHLY;BYDAY=-1FR',
      ['2026-10-30', '2026-11-27', '2026-12-25', '2027-01-29'],
      1,
      times(6),
      '20270326',
    ],
    [
      'on the second Tuesday',
      'FREQ=MONTHLY;BYDAY=+2TU',
      ['2026-10-13', '2026-11-10', '2026-12-08', '2027-01-12'],
      1,
      times(6),
      '20270309',
    ],
    [
      'on the last of the month',
      'FREQ=MONTHLY;BYMONTHDAY=-1',
      ['2026-10-31', '2026-11-30', '2026-12-31', '2027-01-31'],
      1,
      times(5),
      '20270228',
    ],
  ])('ends %s on the day of its last', async (_what, freq, days, at, change, until) => {
    const event = await send(series(`${freq};COUNT=${days.length}`, days), at, change);
    expect(event.rrule).toBe(`${freq};UNTIL=${until}T235959`);
  });

  describe('a rule the popover can’t show', () => {
    const second = 'FREQ=MONTHLY;BYDAY=TU;BYSETPOS=2';
    const days = ['2026-11-10', '2026-12-08', '2027-01-12'];

    it('keeps its count for another title alone', async () => {
      const rows = series(`${second};COUNT=3`, days);
      expect((await send(rows, 1, later)).rrule).toBe(`${second};COUNT=3`);
      expect(await send(rows, 1, title)).not.toHaveProperty('rrule');
    });

    it('keeps its last date where it ends at a time', async () => {
      const rows = series(`${second};UNTIL=20270112T160000`, days);
      expect((await send(rows, 1, later)).rrule).toBe(`${second};UNTIL=20270112T235959`);
      // Deleted, it would be back.
      const rest = without(rows, 2);
      expect((await send(rest, 1, later)).rrule).toBe(`${second};UNTIL=20270112T160000`);
    });
  });

  it('ends on a day of Home Assistant’s, where the browser has another', async () => {
    // Four in the afternoon there is midnight here, the next day.
    const west = { timeZone: 'America/Los_Angeles' };
    const rows = (rrule: string) => series(rrule, TUESDAYS, '-08:00');
    const last = `${OPEN};UNTIL=20261229T235959`;
    expect((await send(rows(NINE), 1, later, west)).rrule).toBe(last);
    expect((await send(rows(ENDS), 1, later, west)).rrule).toBe(last);
  });

  describe('sends what the draft writes, as for any other calendar', () => {
    const FIVE = 'FREQ=DAILY;COUNT=5;BYDAY=MO,TU,WE,TH,FR';
    const DAILY = 'FREQ=DAILY;COUNT=5';
    const OTHER = 'FREQ=DAILY;INTERVAL=2;COUNT=9';
    const FIVE_LEFT = NINE.replace('9', '5');
    const REST = series(FIVE_LEFT, TUESDAYS.slice(4));
    const week = ['2027-03-01', '2027-03-02', '2027-03-03', '2027-03-04', '2027-03-05'];
    const FIRST_MONDAYS = 'FREQ=MONTHLY;COUNT=4;BYDAY=MO;BYSETPOS=1';
    const mondays = ['2027-03-01', '2027-04-05', '2027-05-03', '2027-06-07'];
    const years = (count: number) => Array.from({ length: count }, (_, i) => `${2027 + i}-03-01`);
    const SEVEN = 'FREQ=YEARLY;COUNT=7';
    const hundred = `${OPEN};COUNT=100`;
    const back = by(-DAY);
    const everyDay: Change = () => ({
      repeat: {
        kind: 'rule',
        rule: { freq: 'daily', interval: 1, weekdays: [], end: { kind: 'after', count: 5 } },
      },
    });

    it.each<[string, Row[], number, Change, rule: string, Where?]>([
      // From the first date on every version takes the count, whatever the rule.
      ['workdays moved from the first', series(FIVE, week), 0, nextDay, FIVE],
      ['workdays all day from the first', allDay(series(FIVE, week)), 0, nextDay, FIVE],
      // Which day the last moves to can't be told of a rule the popover can't show.
      ['a rule it can’t show, moved', series(FIRST_MONDAYS, mondays), 1, back, FIRST_MONDAYS],
      ['a rule it can’t show, for another', series(FIVE, week), 1, everyDay, 'FREQ=DAILY;COUNT=5'],
      // Up to 14.4.0 a file's series kept in a zone would lose the day before, instead of failing.
      ['days on end', series(DAILY, week), 2, later, DAILY],
      ['days on end, one date more', series(DAILY, week), 2, times(6), DAILY.replace('5', '6')],
      // Nor the date two days before, where its process runs on a clock 25 hours ahead.
      ['every other day', series(OTHER, every('2027-03-01', 2, 9)), 3, later, OTHER],
      // Up to 14.4.0 a file's series was refused, and with an end the deleted Tuesday came back.
      // Nor a date a file excludes at another time, which nothing shows.
      ['all day', nine(), 1, wholeDay, NINE],
      ['a date deleted after it', without(nine(), 6), 3, later, NINE],
      ['a date deleted before it', without(nine(), 1), 3, later, NINE],
      ['a date changed alone after it', alone(nine(), 6), 3, later, NINE],
      ['a date changed alone before it', alone(nine(), 1), 3, later, NINE],
      [
        'a part of a series changed before',
        [...nine(PART).slice(0, 4), ...REST],
        6,
        later,
        FIVE_LEFT,
      ],
      // From 14.5.0 on one a file adds after the last is gone, unless the count sent reaches it.
      [
        'another title, one added after it',
        series(NINE, every('2026-11-03', 7, 10)),
        1,
        title,
        NINE,
      ],
      [
        'another title, one added and one deleted',
        without(series(NINE, every('2026-11-03', 7, 10)), 6),
        1,
        title,
        NINE,
      ],
      // One a file adds a week after the last makes up for one deleted.
      [
        'a date deleted and another added',
        without(series(NINE, every('2026-11-03', 7, 10)), 6),
        3,
        later,
        NINE,
      ],
      ['the last date deleted', without(nine(), 8), 1, later, NINE],
      ['the first date deleted', without(nine(), 0), 1, later, NINE],
      ['a deleted anniversary', without(allDay(series(SEVEN, years(7))), 6), 1, nextDay, SEVEN],
      // Up to 14.4.0 it would stay beside the series' own, and with an end before it be lost after.
      ['the last date changed alone', alone(nine(), 8), 1, later, NINE],
      [
        'ten years, too long to be read',
        series('FREQ=YEARLY;COUNT=10', years(10)),
        1,
        later,
        'FREQ=YEARLY;COUNT=10',
      ],
      // Seven hundred days hold a hundred Mondays, and this answer ten of them.
      [
        'a short answer',
        series(hundred, every('2027-03-02', 7, 100)),
        2,
        earlier,
        hundred,
        { most: 750 },
      ],
      // Up to 14.4.0 the date changed would stay too, where its process runs a day behind.
      [
        'a series far east',
        series(NINE, TUESDAYS, '+13:00'),
        1,
        later,
        NINE,
        { timeZone: 'Pacific/Tongatapu' },
      ],
      ['an answer without the event', nine(), 1, later, NINE, { most: 20 }],
      ['a zone the browser doesn’t know', nine(), 1, later, NINE, { timeZone: 'Nowhere/Town' }],
      ['no end', nine(OPEN), 1, later, OPEN],
      ['a count of no more than have been', nine(), 4, times(4), NINE.replace('9', '4')],
      // Counted from the first date on up to 14.4.0, and from the event changed after.
      ['a count where there was none', nine(OPEN), 3, times(5), `${NINE.replace('9', '5')}`],
      [
        'a count of another repeat',
        nine(),
        1,
        rule({ freq: 'daily', end: { kind: 'after', count: 5 } }),
        'FREQ=DAILY;COUNT=5',
      ],
      ['the title, for another integration', nine(), 1, title, NINE, { platform: 'other' }],
      ['a later time, for another integration', nine(), 1, later, NINE, { platform: 'other' }],
      [
        'a part ending early, for another integration',
        nine(PART).slice(0, 4),
        1,
        later,
        `${OPEN};UNTIL=20261201T170000Z`,
        { platform: 'other' },
      ],
    ])('of %s', async (_what, rows, at, change, sent, where) => {
      expect((await send(rows, at, change, where)).rrule).toBe(sent);
    });

    it('of a series a file keeps in a zone, and of an end chosen anew, where clocks change', async () => {
      // Ten in New York, whose clocks change on March 14: an hour less here from then on.
      const ends = 'FREQ=WEEKLY;UNTIL=20270322T140000Z;BYDAY=MO';
      const rows = [
        ...series(ends, ['2027-03-01', '2027-03-08'], '-05:00'),
        ...series(ends, ['2027-03-15', '2027-03-22'], '-04:00'),
      ].map((row) => JSON.parse(JSON.stringify(row).replace(/T16:00/g, 'T10:00')) as Row);
      const files = rows.map((row) => ({
        ...row,
        recurrence_id: row.recurrence_id!.replace('T16', 'T10'),
      }));
      const there = { timeZone: 'America/New_York' };
      const kept = 'FREQ=WEEKLY;BYDAY=MO;UNTIL=20270322T160000Z';
      for (const platform of ['local_calendar', 'other']) {
        expect((await send(files, 1, later, { ...there, platform })).rrule).toBe(kept);
        const moved = await send(files, 1, later, { ...there, platform, to: 'calendar.anna' });
        expect(moved.rrule).toBe(kept);
      }
      const until = rule({ end: { kind: 'on', until: '2027-03-15' } });
      expect((await send(files, 1, until, there)).rrule).toBe(
        'FREQ=WEEKLY;BYDAY=MO;UNTIL=20270315T150000Z',
      );
    });

    it('of a rule or a file with more than one time a day', async () => {
      // Three a day, the last day's first one alone: that is there at eight with any other start.
      const HOURS = 'FREQ=DAILY;BYHOUR=8,16,18;UNTIL=20270305T155959';
      const day = (date: string) =>
        [8, 16, 18].map((hour) => {
          const at = String(hour).padStart(2, '0');
          return JSON.parse(
            JSON.stringify(series(HOURS, [date])[0])
              .replace(/T16/g, `T${at}`)
              .replace(/T17:00/g, `T${at}:30`),
          ) as Row;
        });
      const rows = [...week.slice(0, 4).flatMap(day), day(week[4])[0]];
      for (const to of [CALENDAR, 'calendar.anna']) {
        expect((await send(rows, 1, by(-8 * HOUR), { to })).rrule).toBe(HOURS);
      }
      const counted = rows.map((row) => ({ ...row, rrule: 'FREQ=DAILY;BYHOUR=8,16,18;COUNT=13' }));
      for (const [at, change] of [
        [1, title],
        [1, later],
        [4, title],
        [4, later],
      ] as const) {
        expect((await send(counted, at, change)).rrule).toBe(counted[0].rrule);
      }
      // One more date a file gives the first part's last day but one, at eight.
      const part = nine(PART).slice(0, 4);
      const extra = { ...part[2], recurrence_id: '20261117T080000' };
      extra.start = { dateTime: '2026-11-17T08:00:00+00:00' };
      extra.end = { dateTime: '2026-11-17T09:00:00+00:00' };
      expect((await send([...part, extra], 1, later)).rrule).toBe(`${OPEN};UNTIL=20261201T170000Z`);
    });

    it('of one occurrence, which has no rule', async () => {
      expect(await send(nine(), 1, later, { range: '' })).not.toHaveProperty('rrule');
    });
  });

  it('leaves the rule out for another title with a date deleted, which 14.5.0 brings back', async () => {
    expect(await send(without(nine(), 6), 1, title)).not.toHaveProperty('rrule');
  });

  it('ends the copy in another Local Calendar where the part moved there does', async () => {
    const rows = nine(PART).slice(0, 4);
    const both = { to: 'calendar.anna' };
    expect((await send(rows, 0, later, both)).rrule).toBe(`${OPEN};UNTIL=20261130T235959`);
    expect((await send(rows, 0, title, both)).rrule).toBe(PART);
    expect((await send(rows, 0, later, { ...both, platform: 'other' })).rrule).toBe(
      `${OPEN};UNTIL=20261201T170000Z`,
    );
  });

  it('reads further only to count the dates of a series it has to', async () => {
    const hundred = series(`${OPEN};COUNT=100`, every('2027-03-02', 7, 100));
    const days = async (change: Change, where?: Where) => {
      const asked: string[] = [];
      await send(hundred, 2, change, { ...where, asked });
      const query = new URL(asked[0], 'http://home.invalid').searchParams;
      return Math.round((Date.parse(query.get('end')!) - Date.parse(query.get('start')!)) / DAY);
    };
    expect(await days(title)).toBe(806);
    expect(await days(later, { platform: 'other' })).toBe(806);
    expect(await days(later)).toBe(1400);
  });

  it('refuses for what the shorter span shows, and for no more', async () => {
    // Two years on, one date was changed alone: from the first day on it would go, which isn't new.
    const SEVEN = 'FREQ=YEARLY;COUNT=7';
    const rows = alone(
      series(
        SEVEN,
        Array.from({ length: 7 }, (_, i) => `${2027 + i}-03-01`),
      ),
      4,
    );
    expect((await send(rows, 0, later)).rrule).toBe(SEVEN);
  });
});
