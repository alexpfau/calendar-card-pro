import { describe, expect, it, onTestFinished, vi } from 'vitest';

import type { Hass, WebSocketMessage } from '../src/config/types';
import * as GridMove from '../src/interaction/grid-move';
import { getTranslations } from '../src/translations/localize';
import '../src/calendar-card-pro';

/**
 * An event a drag moves in a grid, on the days the clocks change (`grid-move.ts`).
 *
 * Runs under the four general DST projects. A drag moves an event to a day by
 * calendar days and to a time by wall-clock quarter hours, and keeps its length in time. The
 * obvious "simplification", moving by the pointer's distance in milliseconds, lands the event an
 * hour off from wherever a change lies between where it was and where it went. The oracle is
 * `Intl.DateTimeFormat` in the zone under test, not the `Date` getters the code is built from.
 * No zone is uniquely required: each has two days the clocks change, and any of the four
 * catches either mistake.
 */

const ZONE = Intl.DateTimeFormat().resolvedOptions().timeZone;

/** The wall-clock date, hour and minute of an instant, in the zone under test. */
function wallClock(date: Date): string {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: ZONE,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(date)
      .map(({ type, value }) => [type, value]),
  );
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}

/** The local midnights of 2026 on which the day is not 24 hours long. */
function changeDays(): number[] {
  const days: number[] = [];
  for (
    let d = new Date(2026, 0, 1);
    d.getFullYear() === 2026;
    d = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1)
  ) {
    const next = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
    if (next.getTime() - d.getTime() !== 86_400_000) days.push(d.getTime());
  }
  return days;
}

const HOUR = 3_600_000;

function shortDay(): Date {
  const short = changeDays().find((time) => {
    const day = new Date(time);
    return (
      new Date(day.getFullYear(), day.getMonth(), day.getDate() + 1).getTime() - time === 23 * HOUR
    );
  });
  if (short === undefined) throw new Error(`No 23-hour day found in ${ZONE}`);
  return new Date(short);
}

describe(`a moved event on the days the clocks change, in ${ZONE}`, () => {
  it('runs in a zone with DST', () => {
    expect(new Date(2026, 0, 15).getTimezoneOffset()).not.toBe(
      new Date(2026, 6, 15).getTimezoneOffset(),
    );
    expect(changeDays()).toHaveLength(2);
  });

  it('lands at the same wall-clock time a day across a change, as long as it was', () => {
    for (const midnight of changeDays()) {
      const change = new Date(midnight);
      const before = new Date(change.getFullYear(), change.getMonth(), change.getDate() - 1);
      const after = new Date(change.getFullYear(), change.getMonth(), change.getDate() + 1);
      const start = new Date(before.getFullYear(), before.getMonth(), before.getDate(), 10);
      const times = { allDay: false, start, end: new Date(start.getTime() + HOUR) };

      // Grabbed at 10:30 the day before, let go at 10:30 the day after: two days on.
      const moved = GridMove.movedTimes(
        times,
        { timestamp: before.getTime(), minute: 630 },
        { timestamp: after.getTime(), minute: 630 },
      );
      expect(moved).toBeDefined();
      if (!moved) continue;
      expect(wallClock(moved.start)).toBe(`${wallClock(after).slice(0, 10)} 10:00`);
      expect(moved.end.getTime() - moved.start.getTime()).toBe(HOUR);
    }
  });

  it('moves by wall-clock quarter hours on the day of a change, after the change', () => {
    for (const midnight of changeDays()) {
      const day = wallClock(new Date(midnight)).slice(0, 10);
      const change = new Date(midnight);
      const start = new Date(change.getFullYear(), change.getMonth(), change.getDate(), 8);
      const times = { allDay: false, start, end: new Date(start.getTime() + 2 * HOUR) };

      const moved = GridMove.movedTimes(
        times,
        { timestamp: midnight, minute: 500 },
        { timestamp: midnight, minute: 680 },
      );
      expect(moved).toBeDefined();
      if (!moved) continue;
      expect(wallClock(moved.start)).toBe(`${day} 11:00`);
      expect(moved.end.getTime() - moved.start.getTime()).toBe(2 * HOUR);
    }
  });

  it('refuses a 24-hour event on the short day but accepts an exact fit', () => {
    const spring = shortDay();
    const previous = new Date(spring.getFullYear(), spring.getMonth(), spring.getDate() - 1);
    const start = new Date(previous.getFullYear(), previous.getMonth(), previous.getDate() - 1);
    const grab = { timestamp: start.getTime(), minute: 0 };
    const destination = { timestamp: spring.getTime(), minute: 0 };
    const move = (hours: number) =>
      GridMove.movedTimes(
        { allDay: false, start, end: new Date(start.getTime() + hours * HOUR) },
        grab,
        destination,
      );
    expect(move(24)).toBeUndefined();
    expect(move(23)).toEqual({
      allDay: false,
      start: spring,
      end: new Date(spring.getFullYear(), spring.getMonth(), spring.getDate() + 1),
    });
  });

  it('notifies without writing when a drag crosses a valid slot and drops on the short day', async () => {
    const spring = shortDay();
    const date = (days: number, hour = 0) =>
      new Date(spring.getFullYear(), spring.getMonth(), spring.getDate() + days, hour);
    vi.useFakeTimers();
    vi.setSystemTime(date(-2, 6));
    const card = document.createElement('calendar-card-pro-dev') as HTMLElement & {
      setConfig(config: Record<string, unknown>): void;
      hass: Hass;
    };
    onTestFinished(() => {
      card.remove();
      localStorage.clear();
      vi.restoreAllMocks();
      vi.useRealTimers();
    });

    const entity = 'calendar.anna';
    const callWS = vi.fn(async (message: WebSocketMessage): Promise<never> => {
      throw new Error(`Unexpected WebSocket call: ${message.type}`);
    });
    const notices: string[] = [];
    card.addEventListener('hass-notification', (event) =>
      notices.push((event as CustomEvent<{ message: string }>).detail.message),
    );
    card.setConfig({ entities: [entity], view: 'grid', days_to_show: 3, show_empty_days: true });
    card.hass = {
      states: {
        [entity]: { entity_id: entity, state: 'off', attributes: { supported_features: 7 } },
      },
      locale: { language: 'en', time_format: '24' },
      callService: vi.fn(),
      callWS,
      callApi: async () => [
        {
          uid: 'uid-day-shift',
          summary: 'Day shift',
          start: { dateTime: date(-2).toISOString() },
          end: { dateTime: date(-1).toISOString() },
        },
      ],
      localize: (key: string) =>
        key === 'ui.components.calendar.event.invalid_duration' ? 'Invalid event duration' : '',
    };
    document.body.append(card);
    const root = card.shadowRoot!;
    const origin = () => root.querySelector('.grid-day-body .grid-event');
    await vi.waitFor(() => expect(origin()?.textContent).toContain('Day shift'));
    const days = [...root.querySelectorAll('.grid-day-body')];
    expect(days).toHaveLength(3);
    const left = (column: number) => 50 + column * 100;
    days.forEach((day, column) => {
      vi.spyOn(day, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(left(column), 80, 100, 900),
      );
    });
    const block = origin()!;
    const pointer = (type: string, column: number) =>
      block.dispatchEvent(
        new PointerEvent(type, {
          bubbles: true,
          composed: true,
          cancelable: true,
          pointerId: 1,
          isPrimary: true,
          pointerType: 'mouse',
          clientX: left(column) + 50,
          clientY: 400,
        }),
      );
    const lifted = () => root.querySelector('.grid-new-event');

    pointer('pointerdown', 0);
    pointer('pointermove', 1);
    expect(lifted()?.closest('.grid-day-body')).toBe(days[1]);
    pointer('pointermove', 2);
    expect(lifted()?.closest('.grid-day-body')).toBe(days[1]);
    pointer('pointerup', 2);
    await vi.advanceTimersByTimeAsync(0);

    expect(callWS).not.toHaveBeenCalled();
    expect(notices).toEqual(['Invalid event duration']);
    expect(lifted()).toBeNull();
  });
});

/**
 * Where the day the clocks go back reads one quarter hour twice, as `[first, second]`: the
 * second quarter of the hour that comes round twice, which leaves a quarter of that hour above
 * it and below it, wherever the change falls. In the Azores it falls at midnight.
 */
function repeatedQuarter(): [Date, Date] {
  const [midnight] = changeDays().filter((day) => {
    const d = new Date(day);
    return new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1).getTime() - day > 86_400_000;
  });
  const seen = new Map<string, number>();
  const pairs: Array<[Date, Date]> = [];
  for (let t = midnight; t < midnight + 26 * HOUR; t += 15 * 60_000) {
    const wall = wallClock(new Date(t));
    const first = seen.get(wall);
    if (first !== undefined) pairs.push([new Date(first), new Date(t)]);
    seen.set(wall, t);
  }
  if (pairs.length < 3) throw new Error('no repeated hour');
  return pairs[1];
}

describe(`a moved event in the hour the clocks pass twice, in ${ZONE}`, () => {
  it.each([
    ['in its second passing, a quarter down', 'second', 15],
    ['in its second passing, a quarter up', 'second', -15],
    ['in its first passing, a quarter down', 'first', 15],
    ['in its first passing, a quarter up', 'first', -15],
  ])('moves %s by exactly a quarter hour of time', (_name, passing, by) => {
    const [first, second] = repeatedQuarter();
    const start = passing === 'second' ? second : first;
    const times = { allDay: false, start, end: new Date(start.getTime() + 15 * 60_000) };
    const minute = start.getHours() * 60 + start.getMinutes();

    const moved = GridMove.movedTimes(
      times,
      { timestamp: start.getTime(), minute },
      { timestamp: start.getTime(), minute: minute + by },
    );
    if (!moved) throw new Error('The quarter-hour event should fit');
    // `Date` reads a wall-clock time the clocks pass twice as its first passing, so a move down
    // from the second passing would otherwise land three quarters of an hour earlier.
    expect(moved.start.getTime() - start.getTime()).toBe(by * 60_000);
    expect(moved.end.getTime() - moved.start.getTime()).toBe(15 * 60_000);
  });
});

describe(`what the notification after a move says, in ${ZONE}`, () => {
  const EN = getTranslations('en');
  // January, where every zone the suite runs under is off UTC, so a reading taken in UTC differs.
  const to = new Date(Date.UTC(2026, 0, 14, 12, 15));
  const span = (start: Date) => ({ allDay: false, start, end: new Date(start.getTime() + HOUR) });
  // The card writes a 24-hour reading without a leading zero unless `time_two_digit_hours`.
  const clock = (date: Date) => wallClock(date).slice(11).replace(/^0/, '');
  const weekday = (date: Date) =>
    new Intl.DateTimeFormat('en-US', { timeZone: ZONE, weekday: 'short' }).format(date);

  it('is off UTC in January, so a UTC reading would differ', () => {
    expect(new Date(2026, 0, 14).getTimezoneOffset()).not.toBe(0);
  });

  it('gives the new start on the local clock', () => {
    const message = GridMove.movedMessage(span(new Date(to.getTime() - HOUR)), span(to), EN, true);
    expect(message).toBe(`Moved to ${clock(to)}`);
  });

  it('names the local weekday where the move crossed a local day', () => {
    const message = GridMove.movedMessage(
      span(new Date(to.getTime() - 24 * HOUR)),
      span(to),
      EN,
      true,
    );
    expect(message).toBe(`Moved to ${weekday(to)} ${clock(to)}`);
  });

  it('writes a 12-hour time in the language of the card, as its rows do', () => {
    // The oracle is Intl's own Arabic reading of the local clock, with its spaces made plain.
    const reading = new Intl.DateTimeFormat('ar', {
      timeZone: ZONE,
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
      .format(to)
      .replace(/\s/g, ' ');
    const AR = getTranslations('ar');
    const message = GridMove.movedMessage(
      span(new Date(to.getTime() - HOUR)),
      span(to),
      AR,
      false,
      false,
      'ar',
    );
    expect(message).toBe(AR.movedTo.replace('{time}', reading));
    expect(reading).toMatch(/[صم]$/);
  });
});
