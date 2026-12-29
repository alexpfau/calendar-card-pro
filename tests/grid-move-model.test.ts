import { describe, expect, it } from 'vitest';

import type { DetailEntry } from '../src/interaction/event-details';
import * as GridMove from '../src/interaction/grid-move';

/**
 * What a drag that moves an event in a grid computes (backlog item 181), without the card: where
 * the pointer puts the event, which events it may move, and what the drop writes. The unit
 * project runs in UTC; `grid-move.dst.test.ts` runs the clock changes.
 */

const JUNE = (day: number, hour: number, minute = 0) => new Date(2026, 5, day, hour, minute);
const timed = (start: Date, end: Date) => ({ allDay: false, start, end });
const entry = (dtstart: string, dtend: string, extra: Partial<DetailEntry> = {}): DetailEntry => ({
  summary: 'Dentist',
  dtstart,
  dtend,
  uid: 'uid-dentist',
  ...extra,
});
const at = (day: number, minute: number) => ({ timestamp: JUNE(day, 12).getTime(), minute });

describe('isOffCalendar', () => {
  const card = { left: 40, right: 360, top: 0, bottom: 990 };
  const point = (clientX: number, clientY: number, pointerType: string) => ({
    clientX,
    clientY,
    pointerType,
  });

  it.each([
    ['mouse', 12],
    ['touch', 24],
    ['pen', 24],
  ])('lets a %s slip %i px past each edge, and no further', (type, slip) => {
    for (const [x, y, dx, dy] of [
      [40, 500, -1, 0],
      [360, 500, 1, 0],
      [200, 0, 0, -1],
      [200, 990, 0, 1],
    ]) {
      const past = (by: number) => point(x + dx * by, y + dy * by, type);
      expect(GridMove.isOffCalendar(card, past(slip))).toBe(false);
      expect(GridMove.isOffCalendar(card, past(slip + 1))).toBe(true);
    }
  });

  it.each([
    ['after the days', { left: 240, right: 350, top: 100, bottom: 980 }, 1, 240],
    ['before them', { left: 50, right: 160, top: 100, bottom: 980 }, -1, 160],
  ])('ends at a sidebar %s, by the same slip', (_name, sidebar, over, edge) => {
    for (const [type, slip] of [
      ['mouse', 12],
      ['touch', 24],
    ] as const) {
      const at = (by: number, y = 500) => point(edge + over * by, y, type);
      expect(GridMove.isOffCalendar(card, at(slip), sidebar)).toBe(false);
      expect(GridMove.isOffCalendar(card, at(slip + 1), sidebar)).toBe(true);
      // The header over it is the card's.
      expect(GridMove.isOffCalendar(card, at(slip + 1, 99), sidebar)).toBe(false);
    }
  });

  it('ends below the last hour where room is left under it, by the same slip', () => {
    for (const [type, slip] of [
      ['mouse', 12],
      ['touch', 24],
    ] as const) {
      const off = (y: number, end?: number) =>
        GridMove.isOffCalendar(card, point(200, y, type), undefined, end);
      expect([off(600 + slip, 600), off(600 + slip + 1, 600)]).toEqual([false, true]);
      expect(off(600 + slip + 1)).toBe(false);
    }
  });

  it('has no outside before the card has a size', () => {
    const none = { left: 0, right: 0, top: 0, bottom: 0 };
    expect(GridMove.isOffCalendar(none, point(900, 900, 'mouse'))).toBe(false);
  });
});

describe('preciseMinuteAt', () => {
  const rect = { top: 100, height: 900 };

  it('reads the minute linearly, with its fraction', () => {
    expect(GridMove.preciseMinuteAt(rect, 100, 420, 1320)).toBe(420);
    expect(GridMove.preciseMinuteAt(rect, 550.5, 420, 1320)).toBe(870.5);
  });

  it('holds a pointer above or below the area to its edges', () => {
    expect(GridMove.preciseMinuteAt(rect, 0, 420, 1320)).toBe(420);
    expect(GridMove.preciseMinuteAt(rect, 5000, 420, 1320)).toBe(1320);
  });

  it('answers the first minute for an area with no height or no span', () => {
    expect(GridMove.preciseMinuteAt({ top: 0, height: 0 }, 50, 420, 1320)).toBe(420);
    expect(GridMove.preciseMinuteAt(rect, 500, 600, 600)).toBe(600);
  });
});

describe('movableTimes', () => {
  it('takes a timed event on one day, an end at the next midnight included', () => {
    expect(GridMove.movableTimes(entry('2026-06-17T14:00:00Z', '2026-06-17T15:00:00Z'))).toEqual(
      timed(JUNE(17, 14), JUNE(17, 15)),
    );
    expect(
      GridMove.movableTimes(entry('2026-06-17T22:00:00Z', '2026-06-18T00:00:00Z')),
    ).toBeDefined();
    expect(
      GridMove.movableTimes(entry('2026-06-17T14:00:00Z', '2026-06-17T14:00:00Z')),
    ).toBeDefined();
  });

  it.each([
    ['an all-day event', '2026-06-17', '2026-06-18'],
    ['one running into the next day', '2026-06-17T22:00:00Z', '2026-06-18T00:01:00Z'],
    ['one ending before it starts', '2026-06-17T14:00:00Z', '2026-06-17T13:00:00Z'],
    ['one whose start cannot be read', 'soon', '2026-06-17T13:00:00Z'],
  ])('leaves out %s', (_name, dtstart, dtend) => {
    expect(GridMove.movableTimes(entry(dtstart, dtend))).toBeUndefined();
  });
});

describe('movedTimes', () => {
  const dentist = timed(JUNE(17, 14), JUNE(17, 15));

  it('moves by whole quarter hours, to the nearest', () => {
    expect(GridMove.movedTimes(dentist, at(17, 870), at(17, 877))).toEqual(dentist);
    expect(GridMove.movedTimes(dentist, at(17, 870), at(17, 878))).toEqual(
      timed(JUNE(17, 14, 15), JUNE(17, 15, 15)),
    );
    expect(GridMove.movedTimes(dentist, at(17, 870), at(17, 800))).toEqual(
      timed(JUNE(17, 12, 45), JUNE(17, 13, 45)),
    );
  });

  it('moves across days, either way, keeping the time of day', () => {
    expect(GridMove.movedTimes(dentist, at(17, 870), at(19, 870))).toEqual(
      timed(JUNE(19, 14), JUNE(19, 15)),
    );
    expect(GridMove.movedTimes(dentist, at(17, 870), at(16, 990))).toEqual(
      timed(JUNE(16, 16), JUNE(16, 17)),
    );
  });

  it('keeps the minute within its quarter, and the seconds, and the length', () => {
    const odd = timed(new Date(2026, 5, 17, 14, 10, 30, 5), new Date(2026, 5, 17, 14, 55, 30, 5));
    expect(GridMove.movedTimes(odd, at(17, 860), at(17, 830))).toEqual(
      timed(new Date(2026, 5, 17, 13, 40, 30, 5), new Date(2026, 5, 17, 14, 25, 30, 5)),
    );
  });

  it('keeps it on the day: no earlier than its first quarter, ending by midnight at the latest', () => {
    const early = timed(JUNE(17, 0, 20), JUNE(17, 1, 20));
    expect(GridMove.movedTimes(early, at(17, 50), at(17, 0))).toEqual(
      timed(JUNE(17, 0, 5), JUNE(17, 1, 5)),
    );
    const late = timed(JUNE(17, 23, 10), JUNE(17, 23, 40));
    expect(GridMove.movedTimes(late, at(17, 1400), at(17, 1440))).toEqual(
      timed(JUNE(17, 23, 25), JUNE(17, 23, 55)),
    );
    const evening = timed(JUNE(17, 21), JUNE(17, 23));
    expect(GridMove.movedTimes(evening, at(17, 1300), at(19, 1440))).toEqual(
      timed(JUNE(19, 22), JUNE(20, 0)),
    );
    const long = timed(JUNE(17, 8), JUNE(17, 20));
    expect(GridMove.movedTimes(long, at(17, 600), at(17, 1200))).toEqual(
      timed(JUNE(17, 12), JUNE(18, 0)),
    );
    const untilMidnight = timed(JUNE(17, 22), JUNE(18, 0));
    expect(GridMove.movedTimes(untilMidnight, at(17, 1330), at(17, 1400))).toEqual(untilMidnight);
  });
});

describe('moveWrite', () => {
  it('writes the event as stored at its new times, in UTC', () => {
    const stored = entry('2026-06-17T14:00:00Z', '2026-06-17T15:00:00Z', {
      summary: '  Dentist ',
      location: 'Main Street 1',
      description: '',
    });
    expect(GridMove.moveWrite(stored, timed(JUNE(18, 9), JUNE(18, 10)))).toEqual({
      summary: '  Dentist ',
      dtstart: '2026-06-18T09:00:00Z',
      dtend: '2026-06-18T10:00:00Z',
      location: 'Main Street 1',
      description: '',
    });
  });

  it('leaves out a field the event does not carry, rather than writing it empty', () => {
    const write = GridMove.moveWrite(
      entry('2026-06-17T14:00:00Z', '2026-06-17T15:00:00Z'),
      timed(JUNE(18, 9), JUNE(18, 10)),
    );
    expect(write).not.toHaveProperty('location');
    expect(write).not.toHaveProperty('description');
    expect(write).not.toHaveProperty('rrule');
  });
});

describe('isMoveOrigin', () => {
  const key = {
    entityId: 'calendar.anna',
    uid: 'uid-swim',
    recurrenceId: '20260618T090000Z',
    times: timed(JUNE(18, 9), JUNE(18, 10)),
  };
  const swim = entry('2026-06-18T09:00:00Z', '2026-06-18T10:00:00Z', {
    uid: 'uid-swim',
    recurrence_id: '20260618T090000Z',
  });

  it('is the same event, at the same times', () => {
    expect(GridMove.isMoveOrigin(key, 'calendar.anna', swim)).toBe(true);
  });

  it.each([
    ['another calendar', 'calendar.ben', swim],
    ['another event', 'calendar.anna', { ...swim, uid: 'uid-other' }],
    ['another occurrence', 'calendar.anna', { ...swim, recurrence_id: '20260625T090000Z' }],
    [
      'the event where a refresh has put it since',
      'calendar.anna',
      { ...swim, dtstart: '2026-06-18T11:00:00Z' },
    ],
    ['the event with another end', 'calendar.anna', { ...swim, dtend: '2026-06-19T10:00:00Z' }],
    [
      'the event as an all-day one',
      'calendar.anna',
      { ...swim, dtstart: '2026-06-18', dtend: '2026-06-19' },
    ],
    ['no event', 'calendar.anna', undefined],
  ])('is not %s', (_name, entityId, candidate) => {
    expect(GridMove.isMoveOrigin(key, entityId, candidate)).toBe(false);
  });
});
