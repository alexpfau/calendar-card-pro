import { describe, expect, it, onTestFinished, vi } from 'vitest';

import type * as Types from '../src/config/types';
import type { Draft, PopoverParams } from '../src/interaction/popover-model';
import { type RepeatEnd, parseRRule } from '../src/interaction/rrule';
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
    uid: 'u-swim',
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
  }: Where = {},
): Promise<Record<string, unknown>> {
  const sent: Array<Record<string, unknown>> = [];
  const el = document.createElement(EVENT_POPOVER_TAG) as Popover;
  const time = (bound: Row['start']) => Date.parse((bound.dateTime ?? bound.date)!);
  el.hass = {
    states: {},
    entities: { [CALENDAR]: { platform } },
    config: { time_zone: timeZone },
    localize: () => '',
    callWS: async (message: Record<string, unknown>) => {
      if (message.type === 'map_tiles/access_token') throw { code: 'unknown_command' };
      if (message.type === 'calendar/event/update') sent.push(message);
    },
    callApi: async (_method: string, path: string) => {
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
    calendars: [{ id: CALENDAR, name: 'Ben', color: 'red' }],
    language: 'en',
    hour24: true,
    dark: false,
    updated: () => undefined,
  } as PopoverParams);
  document.body.append(el);
  onTestFinished(() => el.remove());
  const { times: moved, ...rest } = change(el._draft);
  if (moved) el._setTimes(moved);
  el._update({ summary: 'Swim lesson', ...rest });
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
    ['all day', nine(), 1, wholeDay, 'failed', 10, 9, `${OPEN};UNTIL=20261229`],
    ['one date more', nine(), 1, times(10), 10, 11, 10, `${OPEN};UNTIL=20270105T235959`],
    ['one date less', nine(), 1, times(8), 8, 9, 8, `${OPEN};UNTIL=20261222T235959`],
    // Fewer than have been: the one changed stays.
    ['fewer than before it', nine(), 4, times(3), 'failed', 7, 5, `${OPEN};UNTIL=20261201T235959`],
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
    // A count it didn't have counts from the event changed.
    ['an end after five', nine(OPEN), 3, times(5), 5, 8, 8, `${OPEN};UNTIL=20261222T235959`],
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
      'five days running',
      nine(),
      1,
      rule({ freq: 'daily', end: { kind: 'after', count: 5 } }),
      'failed',
      6,
      6,
      'FREQ=DAILY;UNTIL=20261114T235959',
    ],
    // With its last date deleted, it stays deleted.
    [
      'a later time, the last deleted',
      without(nine(), 8),
      1,
      later,
      8,
      10,
      8,
      `${OPEN};UNTIL=20261222T235959`,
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
      `${OPEN};UNTIL=20261229T235959`,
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
    ['daily', 'FREQ=DAILY', every('2026-11-03', 1, 9), 2, later, '20261111'],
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
    // Its first date is read, and its last isn't: ten dates end nine years on.
    [
      'yearly',
      'FREQ=YEARLY',
      Array.from({ length: 10 }, (_, i) => `${2026 + i}-11-03`),
      1,
      later,
      '20351103',
    ],
    // Its last is read, and its first isn't.
    [
      'yearly, late',
      'FREQ=YEARLY',
      Array.from({ length: 10 }, (_, i) => `${2026 + i}-11-03`),
      8,
      later,
      '20351103',
    ],
  ])('ends %s on the day of its last', async (_what, freq, days, at, change, until) => {
    const event = await send(series(`${freq};COUNT=${days.length}`, days), at, change);
    expect(event.rrule).toBe(`${freq};UNTIL=${until}T235959`);
  });

  it('ends on its last date where that was changed alone', async () => {
    // From 14.5.0 on that date goes with the change, and one ending before it would lose it. Up to
    // 14.4.0 it stays beside the series' own, as any date changed alone does with another time.
    const event = await send(alone(nine(), 8), 1, later);
    expect(event.rrule).toBe(`${OPEN};UNTIL=20261229T235959`);
  });

  it('counts an end from the event where the date before it was too long ago to be read', async () => {
    const event = await send(series('FREQ=YEARLY', ['2024-02-29', '2028-02-29']), 1, times(2));
    expect(event.rrule).toBe('FREQ=YEARLY;UNTIL=20320229T235959');
  });

  it('counts a date changed alone in the part before as none of its own', async () => {
    const seven = `${OPEN};COUNT=7`;
    const rows = nine().map((row, at) => ({
      ...row,
      rrule: at ? (at === 1 ? PART : seven) : null,
    }));
    expect((await send(rows, 3, times(8))).rrule).toBe(`${OPEN};UNTIL=20270105T235959`);
  });

  describe('a rule the popover can’t show', () => {
    const second = 'FREQ=MONTHLY;BYDAY=TU;BYSETPOS=2';
    const days = ['2026-11-10', '2026-12-08', '2027-01-12'];

    it('ends on its last date with another time', async () => {
      const rows = series(`${second};COUNT=3`, days);
      expect((await send(rows, 1, later)).rrule).toBe(`${second};UNTIL=20270112T235959`);
      expect(await send(rows, 1, title)).not.toHaveProperty('rrule');
    });

    it('is sent as it is where a date is missing, since its last may be another', async () => {
      const rows = series(`${second};COUNT=4`, days);
      expect((await send(rows, 1, later)).rrule).toBe(`${second};COUNT=4`);
    });

    it('keeps its last date where it ends at a time', async () => {
      const rows = series(`${second};UNTIL=20270112T160000`, days);
      expect((await send(rows, 1, later)).rrule).toBe(`${second};UNTIL=20270112T235959`);
    });
  });

  it('ends on a day of Home Assistant’s, where the browser has another', async () => {
    // Four in the afternoon there is midnight here, the next day.
    const west = { timeZone: 'America/Los_Angeles' };
    const rows = (rrule: string) => series(rrule, TUESDAYS, '-08:00');
    const last = `${OPEN};UNTIL=20261229T235959`;
    expect((await send(rows(NINE), 1, later, west)).rrule).toBe(last);
    expect((await send(rows(ENDS), 1, later, west)).rrule).toBe(last);
    // Chosen on this browser's calendar, on which that Tuesday's is on Wednesday.
    const until = rule({ end: { kind: 'on', until: '2026-12-16' } });
    const chosen: Change = (draft) => ({ ...later(draft), ...until(draft) });
    expect((await send(rows(NINE), 1, chosen, west)).rrule).toBe(`${OPEN};UNTIL=20261215T235959`);
  });

  it('leaves everything else as it was', async () => {
    // Another integration may count as it likes, and take a missing rule for none.
    expect((await send(nine(), 1, title, { platform: 'other' })).rrule).toBe(NINE);
    expect((await send(nine(), 1, later, { platform: 'other' })).rrule).toBe(NINE);
    // One occurrence has no rule.
    expect(await send(nine(), 1, later, { range: '' })).not.toHaveProperty('rrule');
    // Without an end there is none to keep.
    expect((await send(nine(OPEN), 1, later)).rrule).toBe(OPEN);
    // Neither its first date nor its last is read, twenty years apart.
    const years = Array.from({ length: 20 }, (_, i) => `${2026 + i}-11-03`);
    const yearly = 'FREQ=YEARLY;COUNT=20';
    expect((await send(series(yearly, years), 9, later)).rrule).toBe(yearly);
    // Its first date or its last was deleted, and which can't be told: only the first would count.
    for (const gone of [0, 8]) {
      expect((await send(without(nine(), gone), 2, times(10))).rrule).toBe(NINE.replace('9', '10'));
    }
    // Not all the days asked for are answered, so its last date may be another.
    expect((await send(nine(), 1, later, { most: 20 })).rrule).toBe(NINE);
    // Nor in a zone the browser doesn't know.
    expect((await send(nine(), 1, later, { timeZone: 'Nowhere/Town' })).rrule).toBe(NINE);
  });
});

describe('the day a rule ends on', () => {
  const until = (value: string, dtstart?: string) => {
    const parsed = parseRRule(`FREQ=WEEKLY;UNTIL=${value}`, dtstart);
    return parsed.kind === 'rule' && parsed.rule.end.kind === 'on' && parsed.rule.end.until;
  };
  it.each([
    [
      'a second before that day’s event',
      '20261201T155959',
      '2026-11-03T16:00:00+01:00',
      '2026-11-30',
    ],
    ['at that day’s event', '20261201T160000', '2026-11-03T16:00:00+01:00', '2026-12-01'],
    ['at midnight', '20261201T000000', '2026-11-03T16:00:00+01:00', '2026-11-30'],
    ['in UTC, before it', '20261201T145959Z', '2026-11-03T16:00:00+01:00', '2026-11-30'],
    ['in UTC, at it', '20261201T150000Z', '2026-11-03T16:00:00+01:00', '2026-12-01'],
    ['on a date', '20261201', '2026-11-03T16:00:00+01:00', '2026-12-01'],
    ['of an all-day event', '20261201', '2026-11-03', '2026-12-01'],
    ['before the first of a month', '20270101T155959', '2026-11-03T16:00:00Z', '2026-12-31'],
    ['of no event', '20261201T155959', undefined, '2026-12-01'],
  ])('is the last it covers, ending %s', (_what, value, dtstart, day) => {
    expect(until(value, dtstart)).toBe(day);
  });
});
