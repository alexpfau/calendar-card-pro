/**
 * A calendar's tinted days (`day_tint`) across a change of clock, in both of Month's forms.
 *
 * The wide month joins an event over its days as it does a bar; the narrow one reads the Day
 * Lists, which hand an event over split into its days, and works out from its own dates whether it
 * goes on past the week. Both are local-calendar arithmetic that UTC cannot get wrong. March 2026's
 * six weeks (February 23 to April 5, Mondays first) hold every project's change: New York's on
 * March 8, Berlin's and the Azores' on March 29, where the Azores have no 00:00, and Sydney's on
 * April 5.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import * as ViewConfig from '../src/config/view';
import * as MonthRender from '../src/rendering/month';
import * as EventUtils from '../src/utils/events';
import * as MonthDay from '../src/utils/month-day';
import * as MonthTints from '../src/utils/month-tints';

const SCHOOL = 'calendar.school';

/** All-day events by their first day and the day after their last. */
const EVENTS = [
  // From a Thursday over every change; its last day is a Saturday, and April 5 is not in it.
  ['Break', '2026-03-05', '2026-04-05'],
  // The days the clocks change on, alone.
  ['New York', '2026-03-08', '2026-03-09'],
  ['Berlin', '2026-03-29', '2026-03-30'],
  ['Sydney', '2026-04-05', '2026-04-06'],
].map(([summary, from, until]) => ({ summary, start: { date: from }, end: { date: until } }));

const EXPECTED = [
  [],
  ['Break 3+4>', 'New York 6+1'],
  ['<Break 0+7>'],
  ['<Break 0+7>'],
  ['Berlin 6+1', '<Break 0+7>'],
  ['<Break 0+6', 'Sydney 6+1'],
];

const said = (tints: ReadonlyArray<MonthTints.MonthTint>) =>
  tints
    .map(
      ({ event, placement: p }) =>
        `${p.continuesBefore ? '<' : ''}${event.summary} ${p.columnIndex}+${p.span}${p.continuesAfter ? '>' : ''}`,
    )
    .sort((a, b) => a.replace('<', '').localeCompare(b.replace('<', '')));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 2, 15, 10));
});

afterEach(() => {
  vi.useRealTimers();
});

describe('tinted days across a change of clock', () => {
  const config = ViewConfig.resolveEffectiveConfig(
    buildConfig({
      view: 'month',
      entities: [{ entity: SCHOOL, day_tint: true }],
      first_day_of_week: 'monday',
    }),
    'month',
  );
  const start = ViewConfig.monthRowsStart(new Date(2026, 2, 1), 1);
  const processed = () =>
    EventUtils.processEvents(
      EVENTS.map((event) => ({ ...event, _entityId: SCHOOL })),
      config,
    );

  it('runs in a zone whose offset moves, or proves nothing', () => {
    expect(new Date(2026, 0, 15).getTimezoneOffset()).not.toBe(
      new Date(2026, 6, 15).getTimezoneOffset(),
    );
  });

  it('covers the event’s own days in the wide month', () => {
    const page = { ...config, start_date: '2026-02-23', days_to_show: ViewConfig.MONTH_DAYS };
    const days = EventUtils.groupEventsByDay(processed(), page, false, 'en', 'month');
    const weeks = MonthRender.monthWeeks(days, start, 4, undefined, 6, undefined, config);
    expect(weeks.map(({ tints }) => said(tints))).toEqual(EXPECTED);
  });

  it('covers the same days in the narrow month', () => {
    const lists = MonthDay.monthDayLists(processed(), config, start, ViewConfig.MONTH_DAYS, 'en');
    const weeks = MonthDay.monthRows(start, 6).map((starts, row) =>
      said(
        MonthTints.narrowTints(
          starts.map((_, column) => lists[row * 7 + column]),
          starts,
        ),
      ),
    );
    expect(weeks).toEqual(EXPECTED);
  });
});
