import { afterEach, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import { groupEventsByDay, processEvents } from '../src/utils/events';

afterEach(() => vi.useRealTimers());

it('runs in Santiago, where October and July have different UTC offsets', () => {
  expect(new Date(2026, 9, 15).getTimezoneOffset()).not.toBe(
    new Date(2026, 6, 15).getTimezoneOffset(),
  );
  expect(Intl.DateTimeFormat().resolvedOptions().timeZone).toBe('America/Santiago');
});

it('ends the first List segment after the second 23:xx hour, not before the event starts', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-04-04T20:00:00-03:00'));
  const config = buildConfig({
    entities: ['calendar.anna'],
    split_multiday_events: true,
    days_to_show: 3,
  });
  const events = processEvents(
    [
      {
        summary: 'Night shift',
        start: { dateTime: '2026-04-04T23:30:00-04:00' },
        end: { dateTime: '2026-04-05T05:30:00-04:00' },
        _entityId: 'calendar.anna',
      },
    ],
    config,
  );
  const segments = groupEventsByDay(events, config, false, 'en', 'list')
    .flatMap((day) => day.events)
    .filter((event) => event.summary === 'Night shift')
    .map(({ start, end }) => [start.dateTime, end.dateTime]);
  expect(segments).toEqual([
    ['2026-04-05T03:30:00.000Z', '2026-04-05T03:59:59.999Z'],
    ['2026-04-05T04:00:00.000Z', '2026-04-05T09:30:00.000Z'],
  ]);
});
