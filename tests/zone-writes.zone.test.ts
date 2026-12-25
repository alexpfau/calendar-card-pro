/**
 * What the card writes, read from a time zone other than the browser's (backlog item 900): an
 * event's times from its form, a repeat rule, a Grid move or draft, a day's action fields, and a
 * to-do's due, as service data and as it is read back. Each pair of browser zone (the project's)
 * and server zone is run as `helpers/zone-pairs.ts` describes; the to-do modules take the layer
 * through their own binding, as the kit hands it to `todos.js`.
 */
import { describe, expect, it } from 'vitest';

import { ANCHORS, SERVER_ZONES, differential, halfHoursAround } from './helpers/zone-pairs';

const HOUR = 3_600_000;

describe.each(SERVER_ZONES)('server zone %s', (server) => {
  it('writes event times, repeat rules, moves and drafts as a browser in that zone does', async () => {
    const { expected, actual } = await differential(server, async ({ Zone }) => {
      const Times = await import('../src/interaction/event-times');
      const RRule = await import('../src/interaction/rrule');
      const Move = await import('../src/interaction/grid-move');
      const Draft = await import('../src/interaction/grid-draft');
      const AddEvent = await import('../src/interaction/add-event');
      const DayActions = await import('../src/interaction/day-actions');
      const Dates = await import('../src/utils/dates');
      const json = (value: unknown) => JSON.stringify(value);
      return ANCHORS.flatMap((anchor) =>
        halfHoursAround(anchor)
          .filter((_, i) => i % 3 === 0)
          .map((at) => {
            const d = new Date(at);
            const times = Times.timesFromEntry(
              d.toISOString(),
              new Date(at + 2 * HOUR).toISOString(),
            )!;
            const key = Dates.getLocalDateKey(d);
            const next = Dates.getLocalDateKey(Dates.addDays(d, 1));
            const allDay = Times.setAllDay(times, true, 9);
            const day = Dates.startOfDay(d).getTime();
            return [
              Times.timeValue(d),
              Times.dateValue(d),
              json(Times.writeTimes(times)),
              json(Times.writeTimes(allDay)),
              json(Times.writeTimes(Times.setAllDay(allDay, false, 9))),
              json(Times.writeTimes(Times.restoreTimes(allDay, times))),
              json(Times.writeTimes(Times.moveStart(times, Times.withDate(d, next)!, 'date'))),
              json(Times.writeTimes(Times.moveStart(times, Times.withTime(d, '02:30')!))),
              json(Times.timesFromEntry(key, next)),
              json(Times.timesFromEntry(`${key}T02:30:00`, `${key}T03:30:00`)),
              ...(['daily', 'weekly', 'monthly', 'yearly'] as const).map((freq) =>
                RRule.buildRRule(
                  { ...RRule.defaultRule(freq, d), end: RRule.defaultEnd('on', freq, d) },
                  { allDay: false, start: d },
                ),
              ),
              json(RRule.monthlyOptions(d)),
              json(RRule.parseRRule(`FREQ=WEEKLY;UNTIL=${key.replace(/-/g, '')}T225959Z`)),
              json(
                Move.movedTimes(
                  times,
                  { timestamp: at, minute: Zone.hours(d) * 60 + Zone.minutes(d) },
                  { timestamp: day + 30 * HOUR, minute: 23 * 60 + 15 },
                ),
              ),
              json(
                Draft.timedDraft(
                  { timestamp: day, minute: 90 },
                  { timestamp: day, minute: 150 },
                  true,
                ),
              ),
              json(Draft.allDayDraft(day, Dates.addDays(d, 2).getTime())),
              Draft.dayOf(at),
              json(AddEvent.newEventTimes(d)),
              json(AddEvent.newEventTimesOn(day, undefined, d)),
              json(AddEvent.newEventTimesOn(day, 150, d)),
              json(AddEvent.newEventDate(Dates.startOfDay(d), 7, d)),
              json(AddEvent.newEventDate(Dates.startOfDay(Dates.addDays(d, 3)), 7, d)),
              json(DayActions.dayFields(day, 125)),
              Zone.key() === '' ? 'native' : 'zoned',
            ]
              .slice(0, -1)
              .join(' | ');
          }),
      );
    });
    expect(actual).toEqual(expected);
  });

  it('writes and reads to-do dues as a browser in that zone does', async () => {
    const { expected, actual } = await differential(server, async ({ Zone }) => {
      (await import('../src/todos/zone')).useZone(Zone);
      const Due = await import('../src/todos/due');
      const Writes = await import('../src/todos/writes');
      const Today = await import('../src/todos/today');
      const json = (value: unknown) => JSON.stringify(value);
      return ANCHORS.flatMap((anchor) => {
        const day = anchor.slice(0, 10);
        const texts = [
          day,
          `${day}T23:59:59Z`,
          `${day}T23:59:59+01:00`,
          `${day}T23:59:59-05:00`,
          `${day}T23:59:59+05:45`,
          `${day}T23:59:59`,
          `${day}T02:30:00`,
        ];
        return [
          ...texts.map((text) => json([Due.parseDue(text, true), Due.parseDue(text, false)])),
          ...halfHoursAround(anchor)
            .filter((_, i) => i % 4 === 0)
            .map((at) => {
              const due = Due.parseDue(Writes.localIso(at), true);
              return [
                Writes.localIso(at),
                json(Due.dueState(due, true, at + 20 * HOUR)),
                Due.nextBoundary([due], at - HOUR),
                Today.periodOf(at),
                Today.periodEnd(Today.periodOf(at), at),
              ].join(' | ');
            }),
        ];
      });
    });
    expect(actual).toEqual(expected);
  });
});
