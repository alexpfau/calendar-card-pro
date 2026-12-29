import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { html, render as litRender } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EVENTS, FROZEN_NOW, buildConfig } from './fixtures';
import type * as Types from '../src/config/types';
import { LAYOUT_OF } from '../src/config/v8/modes';
import * as ViewConfig from '../src/config/view';
import * as Column from '../src/rendering/column';
import * as Grid from '../src/rendering/grid';
import * as LaneRender from '../src/rendering/lanes';
import * as MonthRender from '../src/rendering/month';
import * as Render from '../src/rendering/render';
import * as Styles from '../src/rendering/styles';
import { WeekRowController } from '../src/rendering/week-row';
import * as EventUtils from '../src/utils/events';
import * as Lanes from '../src/utils/lanes';
import * as MonthDay from '../src/utils/month-day';
import * as Paging from '../src/utils/paging';

/**
 * The day container's state classes are public API.
 *
 * `today`, `tomorrow`, `future-day` and `weekend` are what every card-mod recipe in
 * `docs/features/class-names.md` lists, so they are a contract with users rather than
 * an implementation detail — renaming one or dropping it from a view breaks styling in
 * a way that produces no error, no warning and no failing render.
 *
 * Nothing covered this before. The shared fixture spans 2026-06-17..19, which is
 * Wednesday to Friday, so `weekend` was never true in any existing test: the list
 * snapshot pinned `day-table today`, `day-table tomorrow future-day` and
 * `day-table future-day`, and a change to the weekend branch would have left all 36
 * assertions passing. That is the specific hole this file closes — it deliberately
 * renders across a Fri/Sat/Sun/Mon run so both states of the predicate are exercised
 * in both views.
 *
 * ## Why both views, in one file
 *
 * The two renderers build their day container independently — `render.ts` for the
 * table row group, `column.ts` for the grid cell — so "column view emits the same
 * state classes as list view" is an invariant with two separate implementations and no
 * shared code path to enforce it. Asserting them side by side is what makes a
 * divergence fail here rather than surface later as a card-mod rule that silently
 * stops matching when a user switches view.
 *
 * Until this file, `weekend` was in fact asymmetric: column view carried it on
 * `.day-column`, list view only on the inner `.date-column` date cell. A single
 * weekend rule could therefore not be written for both views.
 */

/** Friday through Monday — the shortest span containing both weekend and weekday days. */
const WEEKEND_SPAN: Types.CalendarEventData[] = [
  {
    start: { dateTime: '2026-06-19T10:00:00.000Z' },
    end: { dateTime: '2026-06-19T11:00:00.000Z' },
    summary: 'Friday',
    _entityId: 'calendar.personal',
  },
  {
    start: { dateTime: '2026-06-20T10:00:00.000Z' },
    end: { dateTime: '2026-06-20T11:00:00.000Z' },
    summary: 'Saturday',
    _entityId: 'calendar.personal',
  },
  {
    start: { dateTime: '2026-06-21T10:00:00.000Z' },
    end: { dateTime: '2026-06-21T11:00:00.000Z' },
    summary: 'Sunday',
    _entityId: 'calendar.personal',
  },
  {
    start: { dateTime: '2026-06-22T10:00:00.000Z' },
    end: { dateTime: '2026-06-22T11:00:00.000Z' },
    summary: 'Monday',
    _entityId: 'calendar.personal',
  },
];

/** `days_to_show` must reach Monday the 22nd, six days past the frozen Wednesday. */
const SPAN_CONFIG = { days_to_show: 10 };

/**
 * A month of 2026's heading in English, as the card hands it to the toolbar.
 *
 * @param month - Zero-based month
 * @param form - The month in full or short
 * @returns The heading, in runs
 */
const monthHeading = (month: number, form: Paging.MonthForm = 'long'): Paging.MonthHeadingText =>
  Paging.monthHeadingParts(new Date(2026, month, 1), 'en', form);

/**
 * Column view ships `show_empty_days: true` (`COLUMN_DEFAULT_OVERRIDES` in `view.ts`)
 * because a grid has to fill
 * every column, so it renders 10 day containers where list view renders the 4 that hold
 * events. Turning it off is what makes the two day *sets* comparable; without it a
 * cross-view assertion compares Friday against Wednesday and fails for a reason that has
 * nothing to do with the classes under test.
 */
const COLUMN_SPAN_CONFIG = {
  ...SPAN_CONFIG,
  view: 'column' as const,
  column: { show_empty_days: false },
};

function classesOf(container: ParentNode, selector: string): string[][] {
  return Array.from(container.querySelectorAll(selector)).map((element) =>
    Array.from(element.classList).sort(),
  );
}

function renderList(config: Types.Config): HTMLElement {
  const days = EventUtils.groupEventsByDay(WEEKEND_SPAN, config, false, 'en', 'list');
  const container = document.createElement('div');
  litRender(Render.renderGroupedEvents(days, config, 'en', undefined, null), container);
  return container;
}

function renderColumn(config: Types.Config): HTMLElement {
  const days = EventUtils.groupEventsByDay(WEEKEND_SPAN, config, false, 'en', 'column');
  const container = document.createElement('div');
  litRender(Column.renderColumnGroupedEvents(days, config, 'en', undefined, null), container);
  return container;
}

/**
 * `tomorrow` needs the shared fixture, not the weekend span.
 *
 * `WEEKEND_SPAN` starts on the 19th, two days after the frozen Wednesday, so no day in
 * it is ever tomorrow. Every assertion above therefore compares `tomorrow` as absent in
 * both views and passes whether the class is computed or hardcoded to `false` — which is
 * exactly what happened: dropping `tomorrow` from `column.ts` left this file green and
 * was caught only by the list snapshot, which column view has no equivalent of.
 *
 * `EVENTS` spans the frozen day and the two after it, so day 1 is genuinely tomorrow and
 * days 0 and 2 are genuinely not. Asserting the whole boolean run keeps the presence and
 * the absence in one expectation.
 */
const TOMORROW_CONFIG = { days_to_show: 3 };
const TOMORROW_COLUMN_CONFIG = {
  ...TOMORROW_CONFIG,
  view: 'column' as const,
  column: { show_empty_days: false },
};

function renderListTomorrow(config: Types.Config): HTMLElement {
  const days = EventUtils.groupEventsByDay(EVENTS, config, false, 'en', 'list');
  const container = document.createElement('div');
  litRender(Render.renderGroupedEvents(days, config, 'en', undefined, null), container);
  return container;
}

function renderColumnTomorrow(config: Types.Config): HTMLElement {
  const days = EventUtils.groupEventsByDay(EVENTS, config, false, 'en', 'column');
  const container = document.createElement('div');
  litRender(Column.renderColumnGroupedEvents(days, config, 'en', undefined, null), container);
  return container;
}

describe('day container state classes', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FROZEN_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('renders one container per day in both views, so the spans line up', () => {
    expect(classesOf(renderList(buildConfig(SPAN_CONFIG)), '.day-table')).toHaveLength(4);
    expect(classesOf(renderColumn(buildConfig(COLUMN_SPAN_CONFIG)), '.day-column')).toHaveLength(4);
  });

  it('marks Saturday and Sunday as weekend in list view', () => {
    const containers = classesOf(renderList(buildConfig(SPAN_CONFIG)), '.day-table');
    expect(containers.map((c) => c.includes('weekend'))).toEqual([false, true, true, false]);
  });

  it('marks Saturday and Sunday as weekend in column view', () => {
    const containers = classesOf(renderColumn(buildConfig(COLUMN_SPAN_CONFIG)), '.day-column');
    expect(containers.map((c) => c.includes('weekend'))).toEqual([false, true, true, false]);
  });

  it('agrees between the two views on every state class, not just weekend', () => {
    // The point of the contract: a card-mod rule written against one view has to keep
    // matching in the other. Comparing the full class sets — minus each view's own
    // container name — turns that from a convention into a check.
    const list = classesOf(renderList(buildConfig(SPAN_CONFIG)), '.day-table').map((c) =>
      c.filter((name) => name !== 'day-table'),
    );
    const column = classesOf(renderColumn(buildConfig(COLUMN_SPAN_CONFIG)), '.day-column').map(
      (c) => c.filter((name) => name !== 'day-column'),
    );

    expect(column).toEqual(list);
  });

  it('keeps weekend on the list view date cell as well, where it drives date colors', () => {
    // `.date-column.weekend` predates the container class and is what
    // `weekend_weekday_color` / `weekend_day_color` select on. Adding the class to the
    // container must not have moved it off the cell.
    const cells = classesOf(renderList(buildConfig(SPAN_CONFIG)), '.date-column');
    expect(cells.map((c) => c.includes('weekend'))).toEqual([false, true, true, false]);
  });

  it('marks the day after today as tomorrow in list view', () => {
    const containers = classesOf(renderListTomorrow(buildConfig(TOMORROW_CONFIG)), '.day-table');
    expect(containers).toHaveLength(3);
    expect(containers.map((c) => c.includes('tomorrow'))).toEqual([false, true, false]);
  });

  it('marks the day after today as tomorrow in column view', () => {
    const containers = classesOf(
      renderColumnTomorrow(buildConfig(TOMORROW_COLUMN_CONFIG)),
      '.day-column',
    );
    expect(containers).toHaveLength(3);
    expect(containers.map((c) => c.includes('tomorrow'))).toEqual([false, true, false]);
  });
});

/**
 * Every class named on `docs/features/class-names.md`, or in a recipe on `theming.md` beside it, has
 * to exist.
 *
 * This is the gate that was missing. All three original recipes selected `.day-table`,
 * which only list view emits, so they silently did nothing in column view — no error, no
 * warning, just a rule that never matched. `check:docs` cannot see this: it validates
 * links, anchors and defaults, not whether a CSS selector corresponds to rendered DOM.
 *
 * While writing the replacement docs this check immediately paid for itself, rejecting
 * `.event-time` and `.event-location` — plausible names that do not exist. The real
 * classes are `.time` and `.location`. Without this test that correction would have
 * shipped as the same defect it was meant to fix.
 */
describe('theming.md card-mod selectors', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FROZEN_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  /**
   * Grid's edge cases, which no ordinary fixture reaches: two events starting together, so
   * a grid limited to one lane per start draws the `+N` block; an event drawn over a longer
   * one; events running past the visible hours; and banners running past the visible days.
   */
  const GRID_EDGES: Types.CalendarEventData[] = [
    {
      start: { dateTime: '2026-06-18T13:00:00.000Z' },
      end: { dateTime: '2026-06-18T14:00:00.000Z' },
      summary: 'Lane one',
      _entityId: 'calendar.personal',
    },
    {
      start: { dateTime: '2026-06-18T13:00:00.000Z' },
      end: { dateTime: '2026-06-18T14:00:00.000Z' },
      summary: 'Lane two',
      _entityId: 'calendar.personal',
    },
    // Drawn over the longer event below it, so it is raised.
    {
      start: { dateTime: '2026-06-19T13:00:00.000Z' },
      end: { dateTime: '2026-06-19T17:00:00.000Z' },
      summary: 'Long workshop',
      _entityId: 'calendar.personal',
    },
    {
      start: { dateTime: '2026-06-19T14:00:00.000Z' },
      end: { dateTime: '2026-06-19T15:00:00.000Z' },
      summary: 'Call inside it',
      _entityId: 'calendar.personal',
    },
    // Past the visible hours at either end, so clipped at the top and at the bottom.
    {
      start: { dateTime: '2026-06-20T05:00:00.000Z' },
      end: { dateTime: '2026-06-20T08:00:00.000Z' },
      summary: 'Early flight',
      _entityId: 'calendar.personal',
    },
    {
      start: { dateTime: '2026-06-20T21:00:00.000Z' },
      end: { dateTime: '2026-06-20T23:30:00.000Z' },
      summary: 'Late show',
      _entityId: 'calendar.personal',
    },
    // All-day events running past the first and the last visible day.
    {
      start: { date: '2026-06-15' },
      end: { date: '2026-06-18' },
      summary: 'Trip already under way',
      _entityId: 'calendar.personal',
    },
    {
      start: { date: '2026-06-25' },
      end: { date: '2026-06-30' },
      summary: 'Trip still to come',
      _entityId: 'calendar.personal',
    },
  ];

  const noop = (): void => {};
  const HANDLERS = {
    keyDown: noop,
    keyUp: noop,
    click: noop,
    pointerDown: noop,
    pointerMove: noop,
    pointerUp: noop,
    pointerCancel: noop,
    pointerLeave: noop,
    lostPointerCapture: noop,
  };

  /**
   * Every class the two pages name, from four places.
   *
   * - Code blocks, anywhere a dot follows a boundary. The leading boundary matters: without
   *   it `calendar.family` in an `entities:` list reads as a class named `family`.
   * - Selector lines in code blocks, every class in them, so the `selected` in
   *   `.view-switcher-segment.selected {` is checked as well as the segment.
   * - Dotted spans in prose. The `.event-time` mistake this test caught was written in a
   *   prose sentence, not in a recipe, and a version that scanned only code blocks passed
   *   straight over it. An undotted `` `weekend_day_color` `` is an option name, not a class.
   * - The first column of a table headed `Class`, dotted or not, since `today` and
   *   `weekend` are listed there bare.
   *
   * @param markdown - Page source
   * @returns The class names, sorted
   */
  function extractDocumentedClasses(markdown: string): string[] {
    const found = new Set<string>();
    const collect = (text: string): void => {
      for (const match of text.matchAll(/(?:^|[\s,{}()>+~])\.([a-z][a-z0-9-]*)/gm)) {
        found.add(match[1]);
      }
    };
    const collectCompound = (selector: string): void => {
      for (const match of selector.matchAll(/\.([a-z][a-z0-9-]*)/g)) found.add(match[1]);
    };
    for (const block of markdown.matchAll(/```(?:yaml|css)\n([\s\S]*?)```/g)) {
      collect(block[1]);
      for (const line of block[1].split('\n')) {
        const trimmed = line.trim();
        if (trimmed.endsWith('{') || trimmed.endsWith(',')) collectCompound(trimmed.split('{')[0]);
      }
    }
    for (const span of markdown.matchAll(/`(\.[A-Za-z0-9_.-]+)`/g)) {
      collect(` ${span[1].replace(/\./g, ' .')}`);
    }
    let inClassTable = false;
    for (const line of markdown.split('\n')) {
      if (!line.startsWith('|')) {
        inClassTable = false;
        continue;
      }
      const first = line.split('|')[1].trim();
      if (first === 'Class') {
        inClassTable = true;
        continue;
      }
      if (!inClassTable || /^-+$/.test(first)) continue;
      for (const token of first.matchAll(/`\.?([a-z][a-z0-9-]*)`/g)) found.add(token[1]);
    }
    return [...found].sort();
  }

  /**
   * The page without its To-do Classes section, whose classes only a card with to-do lists draws,
   * once `todos.js` has arrived. No render here reaches them; `editor-pick-todos.test.ts` holds
   * that section against the cards with lists it draws.
   *
   * @param markdown - Page source
   * @returns The page, that section left out
   */
  function withoutTodoClasses(markdown: string): string {
    const section = /^## \S+ To-do Classes\n[\s\S]*?(?=^#{2,3} )/m;
    expect(markdown).toMatch(section);
    return markdown.replace(section, '');
  }

  function documentedClasses(): string[] {
    // `process.cwd()` matches `editor-schema.test.ts`; vitest runs from the repo root.
    return extractDocumentedClasses(
      withoutTodoClasses(
        ['theming.md', 'class-names.md']
          .map((page) => readFileSync(join(process.cwd(), 'docs/features', page), 'utf8'))
          .join('\n'),
      ),
    );
  }

  function renderedClasses(): Set<string> {
    const union = new Set<string>();
    const collect = (container: ParentNode): void => {
      container
        .querySelectorAll('*')
        .forEach((element) => element.classList.forEach((name) => union.add(name)));
    };
    // Optional branches are turned on deliberately: a class only reachable behind an
    // off-by-default option is absent from a default render, and would be reported as a
    // documentation error rather than as the missing coverage it is. Events are rendered
    // tappable for the same reason, since the event-tap hooks exist only then.
    const base = {
      days_to_show: 10,
      show_past_events: true,
      show_location: true,
      show_time: true,
    };
    for (const view of ['list', 'column', 'grid'] as const) {
      // EVENTS covers location, past events, all-day rendering and, at the frozen 10:00, a
      // running event and grid's now line; WEEKEND_SPAN is the only set that reaches a
      // Saturday; GRID_EDGES holds grid's edge cases. Each set is drawn once more with an
      // `event_gap`, whose classes exist only while a gap is set.
      for (const [events, gap] of [EVENTS, WEEKEND_SPAN, GRID_EDGES].flatMap(
        (set) =>
          [
            [set, '0px'],
            [set, '6px'],
          ] as const,
      )) {
        const config = buildConfig(
          view === 'list'
            ? { ...base, event_gap: gap }
            : { ...base, event_gap: gap, view, time_grid: { max_simultaneous_events: 1 } },
        );
        const days = EventUtils.groupEventsByDay(events, config, false, 'en', view);
        const container = document.createElement('div');
        litRender(
          view === 'list'
            ? Render.renderGroupedEvents(days, config, 'en', undefined, null, true)
            : view === 'column'
              ? Column.renderColumnGroupedEvents(days, config, 'en', undefined, null, true)
              : Grid.renderGridGroupedEvents(
                  days,
                  ViewConfig.resolveEffectiveConfig(config, 'grid'),
                  'en',
                  undefined,
                  null,
                  FROZEN_NOW,
                  undefined,
                  undefined,
                  true,
                ),
          container,
        );
        collect(container);
      }
    }
    // Grid once more with one band row, which a day of two all-day events gives to "+N more":
    // the conference's first day, given a fair beside it.
    {
      const config = buildConfig({ ...base, view: 'grid', time_grid: { allday_band_max_rows: 1 } });
      const conference = EVENTS.find((event) => event.summary === 'Conference')!;
      const fair = { ...conference, summary: 'Fair', end: { date: '2026-06-19' } };
      const container = document.createElement('div');
      litRender(
        Grid.renderGridGroupedEvents(
          EventUtils.groupEventsByDay([...EVENTS, fair], config, false, 'en', 'grid'),
          ViewConfig.resolveEffectiveConfig(config, 'grid'),
          'en',
          undefined,
          null,
          FROZEN_NOW,
        ),
        container,
      );
      expect(container.querySelector('.grid-more')).not.toBeNull();
      collect(container);
    }
    // Grid once more opening the day before, so today is its second day and keeps the dot its
    // now line starts at: a first day that is today starts its line at the now pill instead.
    {
      const config = buildConfig({ ...base, view: 'grid', start_date: '2026-06-16' });
      const container = document.createElement('div');
      litRender(
        Grid.renderGridGroupedEvents(
          EventUtils.groupEventsByDay(EVENTS, config, false, 'en', 'grid'),
          ViewConfig.resolveEffectiveConfig(config, 'grid'),
          'en',
          undefined,
          null,
          FROZEN_NOW,
        ),
        container,
      );
      expect(container.querySelector('.grid-now-dot')).not.toBeNull();
      collect(container);
    }
    // A date that is a button stands in a heading, which in Day Cards has a class of its own.
    {
      const config = buildConfig({ ...base, view: 'column' });
      const days = EventUtils.groupEventsByDay(EVENTS, config, false, 'en', 'column');
      const container = document.createElement('div');
      litRender(
        Column.renderColumnGroupedEvents(days, config, 'en', undefined, null, true, {
          name: () => 'Open Day',
        }),
        container,
      );
      collect(container);
    }
    // `time_position: title` marks each event body whose time it puts on the title's line, and
    // draws the box that holds it, the same way in both agenda views, so one list render per
    // layout is enough to draw the classes: a wrapping title, and one capped at two lines.
    for (const extra of [{}, { title_max_lines: 2 }]) {
      const config = buildConfig({ ...base, time_position: 'title', ...extra });
      const days = EventUtils.groupEventsByDay(EVENTS, config, false, 'en', 'list');
      const container = document.createElement('div');
      litRender(Render.renderGroupedEvents(days, config, 'en', undefined, null, true), container);
      collect(container);
    }
    // Every other render starts on the frozen day, so none draws a day before it. The class is
    // the same on every day container, so one list render that starts two days earlier draws it.
    {
      const config = buildConfig({ ...base, start_date: '2026-06-15', show_empty_days: true });
      const days = EventUtils.groupEventsByDay(EVENTS, config, false, 'en', 'list');
      const container = document.createElement('div');
      litRender(Render.renderGroupedEvents(days, config, 'en', undefined, null, true), container);
      collect(container);
    }
    // Time left marks a running event's countdown place, and in list view shares a box with the
    // progress bar on the time row; neither is on by default. EVENTS runs one at the frozen 10:00.
    {
      const config = buildConfig({ ...base, show_time_left: true, show_progress_bar: true });
      const days = EventUtils.groupEventsByDay(EVENTS, config, false, 'en', 'list');
      const container = document.createElement('div');
      litRender(Render.renderGroupedEvents(days, config, 'en', undefined, null, true), container);
      collect(container);
    }
    // A calendar's text_scale marks each of its events, and no calendar carries one by default.
    // The class is the same in every view, so one list render draws it.
    {
      const config = buildConfig({
        ...base,
        entities: [{ entity: 'calendar.personal', text_scale: 0.8 }],
      } as Partial<Types.Config>);
      const days = EventUtils.groupEventsByDay(EVENTS, config, false, 'en', 'list');
      const container = document.createElement('div');
      litRender(Render.renderGroupedEvents(days, config, 'en', undefined, null, true), container);
      collect(container);
    }
    // A month rule and the month's name on it are drawn only where a month rule is set and the
    // list crosses into another month, which no other render here does.
    {
      const config = buildConfig({
        ...base,
        start_date: '2026-06-15',
        days_to_show: 20,
        show_empty_days: true,
        month_separator_width: '1px',
        month_separator_label: true,
      });
      const days = EventUtils.groupEventsByDay(EVENTS, config, false, 'en', 'list');
      const container = document.createElement('div');
      litRender(Render.renderGroupedEvents(days, config, 'en', undefined, null, true), container);
      collect(container);
    }
    // Each week's dates over its first day are asked for, in either view.
    for (const view of ['list', 'column'] as const) {
      const config = buildConfig({
        ...base,
        view,
        first_day_of_week: 'monday',
        show_empty_days: true,
        [view]: { week_separator_label: true, week_separator_width: '1px' },
      });
      const days = EventUtils.groupEventsByDay(EVENTS, config, false, 'en', view);
      const container = document.createElement('div');
      const draw = view === 'list' ? Render.renderGroupedEvents : Column.renderColumnGroupedEvents;
      litRender(draw(days, config, 'en', undefined, null), container);
      expect(container.querySelector('.week-dates')).not.toBeNull();
      collect(container);
    }
    // Countdowns are off by default, and a finished event's count-up is drawn only while they are
    // on. EVENTS holds events that have ended at the frozen 10:00, so one list render draws both
    // classes, in the same element every view draws.
    {
      const config = buildConfig({ ...base, show_countdown: true });
      const days = EventUtils.groupEventsByDay(EVENTS, config, false, 'en', 'list');
      const container = document.createElement('div');
      litRender(Render.renderGroupedEvents(days, config, 'en', undefined, null, true), container);
      collect(container);
    }
    // Today's tint is off by default, and grid view draws its stripe only while it is set, so
    // one grid render with it on is what draws `.grid-today`. The clock is frozen inside the
    // window these events fill, so today is on screen.
    {
      const config = buildConfig({
        ...base,
        view: 'grid',
        time_grid: { today_background_color: 'rgb(1, 2, 3)' },
      });
      const days = EventUtils.groupEventsByDay(EVENTS, config, false, 'en', 'grid');
      const container = document.createElement('div');
      litRender(
        Grid.renderGridGroupedEvents(
          days,
          ViewConfig.resolveEffectiveConfig(config, 'grid'),
          'en',
          undefined,
          null,
          FROZEN_NOW,
          undefined,
          undefined,
          true,
        ),
        container,
      );
      collect(container);
    }
    // Lanes are off by default. List draws them as a column each, side by side and scrolling, and
    // Columns as a row each; two calendars, one labeled and one not, so a header draws a label and
    // its name, and one its initial, and a day with nothing on draws its notice across the lanes.
    // The card says its lanes scroll on itself. Its weeks are numbered, so List draws the first
    // week's number in the row naming the lanes.
    for (const view of ['list', 'column'] as const) {
      const config = buildConfig({
        ...base,
        view,
        lanes: true,
        show_empty_days: true,
        show_week_numbers: 'iso',
        entities: [
          { entity: 'calendar.personal', name: 'Anna', label: 'A' },
          { entity: 'calendar.ben', name: 'Ben' },
        ],
      } as Partial<Types.Config>);
      const effective = ViewConfig.resolveEffectiveConfig(config, view);
      const days = EventUtils.groupEventsByDay(EVENTS, config, false, 'en', view);
      const heads = LaneRender.laneHeads(Lanes.laneUniverse(effective, view), effective, null);
      for (const scrolls of view === 'list' ? [false, true] : [false]) {
        const container = document.createElement('div');
        litRender(
          view === 'list'
            ? Render.renderGroupedEvents(
                days,
                effective,
                'en',
                undefined,
                null,
                true,
                undefined,
                undefined,
                {
                  heads,
                  scrolls,
                },
              )
            : Column.renderColumnGroupedEvents(
                days,
                effective,
                'en',
                undefined,
                null,
                true,
                undefined,
                heads,
              ),
          container,
        );
        collect(container);
      }
    }
    {
      const container = document.createElement('div');
      litRender(
        Render.renderMainCardStructure(
          // What a weekend's dates have behind them, which the card's own class goes by.
          { [Styles.WEEKEND_DATES]: 'gray' },
          'Family',
          html`<div></div>`,
          HANDLERS,
          false,
          false,
          'list',
          false,
          false,
          undefined,
          {},
          false,
          false,
          'idle',
          false,
          undefined,
          false,
          true,
        ),
        container,
      );
      collect(container);
    }
    // Month, in both forms, on June's six weeks from June 1, with week numbers and a labeled
    // calendar so every part of a day, a line and the gutter is drawn. Wide twice: with room for
    // four lines, so lines show, and for one, so "+N more" does, the trips crossing a week as
    // bars that continue. Narrow with a busy day chosen, whose list draws tappable rows, and
    // with an empty one, whose list says so.
    {
      const config = ViewConfig.resolveEffectiveConfig(
        buildConfig({
          ...base,
          view: 'month',
          first_day_of_week: 'monday',
          show_week_numbers: 'iso',
          entities: [{ entity: 'calendar.personal', label: 'P' }],
        } as Partial<Types.Config>),
        'month',
      );
      const rowsStart = new Date(2026, 5, 1);
      const events = [...EVENTS, ...WEEKEND_SPAN, ...GRID_EDGES];
      const drawn = { ...config, start_date: '2026-06-01', days_to_show: ViewConfig.MONTH_DAYS };
      const days = EventUtils.groupEventsByDay(events, drawn, false, 'en', 'month');
      const dayLists = MonthDay.monthDayLists(events, config, rowsStart, 42, 'en');
      for (const [capacity, options] of [
        [4, { more: noop }],
        [1, { more: noop }],
        // None of a busy day's events fitted, so its list draws "+N more" alone.
        [4, { narrow: { selected: new Date(2026, 5, 17), dayLists, shown: 0 } }],
        [4, { narrow: { selected: new Date(2026, 5, 2), dayLists } }],
      ] as const) {
        const container = document.createElement('div');
        litRender(
          MonthRender.renderMonthGroupedEvents(
            days,
            rowsStart,
            config,
            'en',
            capacity,
            null,
            true,
            options,
          ),
          container,
        );
        collect(container);
      }
      // A past line's time on a tinted day, and in a color the card sets, is marked so it fades
      // differently (RV3 20); neither is drawn without a past line on a tinted day or a
      // time_color. Today's tint on, so today's lines that ended before the frozen 10:00 are on it.
      const marked = ViewConfig.resolveEffectiveConfig(
        buildConfig({
          ...base,
          view: 'month',
          first_day_of_week: 'monday',
          time_color: 'rgb(1, 2, 3)',
          month: { today_background_color: 'rgb(4, 5, 6)' },
        } as Partial<Types.Config>),
        'month',
      );
      const container = document.createElement('div');
      litRender(
        MonthRender.renderMonthGroupedEvents(
          EventUtils.groupEventsByDay(
            events,
            { ...marked, start_date: '2026-06-01', days_to_show: ViewConfig.MONTH_DAYS },
            false,
            'en',
            'month',
          ),
          rowsStart,
          marked,
          'en',
          4,
          null,
          true,
          { more: noop },
        ),
        container,
      );
      expect(container.querySelector('.month-line.on-tint.own-time-color')).not.toBeNull();
      collect(container);
    }
    // The card around the days: its header with a toolbar holding both controls, and the
    // notice naming a calendar that failed to load. Rendered once per view, because the
    // root carries the view's class.
    // With a title and room for labels in each view, untitled and icon-only once, and once
    // with the date navigation, so every row and month class of the toolbar is drawn: the
    // month as plain text without the navigation and as the picker's button with it, in its
    // short form on the icon-only card. The legend is chips with a hidden calendar's wherever
    // there is room for labels, and folded into its button and menu on the icon-only card;
    // refresh shows each way a refresh someone asked for can end on two of the others.
    for (const [view, title, labeled, paging, refreshPhase] of [
      ['list', 'Family', true, false, 'idle'],
      ['column', 'Family', true, false, 'done'],
      ['grid', 'Family', true, false, 'failed'],
      ['list', undefined, false, false, 'idle'],
      ['list', 'Family', true, true, 'turning'],
      ['month', 'Family', true, false, 'idle'],
    ] as const) {
      const container = document.createElement('div');
      litRender(
        Render.renderMainCardStructure(
          {},
          title,
          html`<div></div>`,
          HANDLERS,
          false,
          false,
          view,
          false,
          false,
          Render.renderFetchErrorNotice(
            [{ key: 'calendar.ben', names: ['Ben'], retry: () => {} }],
            'en',
          ),
          {
            labeled,
            heading: {
              text: monthHeading(5, labeled ? 'long' : 'short'),
              reserve: [0, 8].map((month) => monthHeading(month, labeled ? 'long' : 'short')),
              full: [0, 8].map((month) => monthHeading(month)),
              short: !labeled,
              range: 'Jun 17 – 23',
            },
            viewSwitcher: {
              views: [
                { view: 'agenda', label: 'Agenda' },
                { view: 'time_grid', label: 'Grid' },
                { view: 'month', label: 'Month' },
              ],
              selected: LAYOUT_OF[view].layout,
              name: 'Layout',
              currentName: 'Layout: Agenda',
              inert: false,
              onSelect: noop,
            },
            // Lit beside labels, showing its check after a press on the grid card, and hidden on
            // the icon-only card, so all three of its states are drawn.
            reset: {
              label: 'Reset',
              active: labeled && view !== 'grid',
              confirmation: view === 'grid' ? 'showing' : undefined,
              onActivate: noop,
            },
            refresh: {
              label: 'Refresh',
              phase: refreshPhase,
              // The turning case is a load the card started itself.
              unasked: refreshPhase === 'turning',
              onActivate: noop,
            },
            addEvent: { label: 'Add event', onActivate: noop },
            legend: {
              calendars: [
                { id: 'calendar.anna', name: 'Anna', color: 'red', shown: true },
                { id: 'calendar.ben', name: 'Ben', color: 'blue', shown: false },
                // A profile of two calendars, its split open, so its members are drawn.
                {
                  id: 'profile:family',
                  name: 'Family',
                  color: 'green',
                  shown: true,
                  calendars: [
                    { id: 'calendar.family', name: 'Family', color: 'green', shown: true },
                    { id: 'calendar.school', name: 'School', color: 'teal', shown: true },
                  ],
                },
              ],
              opened: new Map([['profile:family', true]]),
              name: 'My calendars',
              folded: !labeled,
              inert: false,
              startsHidden: new Set<string>(),
              hiddenName: 'Hidden: {names}',
              scopeText: 'Hides calendars in every layout, on this device.',
              status: '',
              showAllLabel: 'Show all',
              hideAllLabel: 'Hide all',
              onToggle: noop,
              onSetAll: noop,
            },
            navigation: paging
              ? {
                  homeName: 'Today',
                  previousName: 'Previous',
                  nextName: 'Next',
                  inert: false,

                  homeConfirming: true,
                  onPrevious: noop,
                  onHome: noop,
                  onNext: noop,
                  onOpenPicker: noop,
                }
              : undefined,
          },
          true,
        ),
        container,
      );
      collect(container);
    }
    // A shared screen turning a page: reset alone in its row, so `.alone`, and the days
    // dimmed while the next page's events load, so `.page-pending`.
    const turning = document.createElement('div');
    litRender(
      Render.renderMainCardStructure(
        {},
        'Family',
        html`<div></div>`,
        HANDLERS,
        false,
        false,
        'list',
        false,
        false,
        Render.renderFetchErrorNotice(
          [{ key: 'calendar.ben', names: ['Ben'], retry: () => {} }],
          'en',
        ),
        {
          labeled: true,
          heading: {
            text: monthHeading(5),
            reserve: [0, 8].map((month) => monthHeading(month)),
            full: [0, 8].map((month) => monthHeading(month)),
            short: false,
            range: 'Jun 17 – 23',
          },
          reset: { label: 'Reset', active: true, onActivate: noop },
        },
        true,
        true,
      ),
      turning,
    );
    collect(turning);
    // The filter hiding every calendar, in place of the days.
    const emptied = document.createElement('div');
    litRender(Render.renderCalendarsHidden('en', undefined, noop), emptied);
    collect(emptied);
    // The line naming the calendars a load still waits for, hidden and then shown (backlog item
    // 837), drawn only while a slow load is out.
    for (const shown of [null, { names: ['Ben'], language: 'en' }]) {
      const waiting = document.createElement('div');
      litRender(Render.renderWaitingNotice(shown, noop), waiting);
      collect(waiting);
    }
    // A touch screen's toolbar: larger arrows and chips, search, and two buttons of the
    // configuration's own, drawn in the row and then folded into the start's menu.
    const buttons = ['mdi:lightbulb', 'mdi:fan'].map((icon) => ({
      icon,
      label: icon,
      tooltip: icon,
      onActivate: noop,
    }));
    for (const folded of [false, true]) {
      const container = document.createElement('div');
      litRender(
        Render.renderMainCardStructure(
          // What a weekend's dates have behind them, which the card's own class goes by.
          { [Styles.WEEKEND_DATES]: 'gray' },
          'Family',
          html`<div></div>`,
          HANDLERS,
          false,
          false,
          'list',
          false,
          false,
          undefined,
          {
            labeled: true,
            large: true,
            heading: {
              text: monthHeading(5),
              reserve: [0, 8].map((month) => monthHeading(month)),
              full: [0, 8].map((month) => monthHeading(month)),
              short: false,
              range: 'Jun 17 – 23',
            },
            search: { label: 'Search', onActivate: noop },
            addEvent: { label: 'Add event', onActivate: noop },
            customButtons: buttons,
            startFold: folded
              ? {
                  plan: {
                    visible: [{ kind: 'add' }],
                    overflow: buttons.map((_, index) => ({ kind: 'button', index })),
                  },
                  menuName: 'Menu',
                  inert: false,
                }
              : undefined,
          },
          true,
          true,
        ),
        container,
      );
      collect(container);
    }
    // The week over a single day, which the card draws beside its days.
    const week = document.createElement('div');
    litRender(
      new WeekRowController({
        cardFirstWeekday: () => 1,
        cardRightToLeft: () => false,
        effectiveLanguage: () => 'en',
        emptyDays: () => 'known',
        failedCalendars: () => [],
        hass: () => undefined,
        heightGiven: () => false,
        isConnected: () => true,
        lanesDrawn: () => true,
        loadedDays: () => null,
        marksConfig: () => buildConfig({ view: 'month' }),
        offers: () => true,
        pageLoad: () => {
          throw new Error('nothing is loaded here');
        },
        renderRoot: () => undefined,
        requestUpdate: noop,
        showDay: noop,
        shownEvents: () => [],
        shownOf: (events) => events,
        todosOn: () => undefined,
      }).render(new Date(2026, 5, 17), false),
      week,
    );
    collect(week);
    return union;
  }

  it('reads compound selectors and class tables, not only leading dots', () => {
    const sample = [
      '```yaml',
      'entities:',
      '  - calendar.family',
      'card_mod:',
      '  style: |',
      '    ha-card .view-switcher-segment.never-rendered {',
      '      color: red;',
      '    }',
      '```',
      '',
      '| Class          | Applied when |',
      '| -------------- | ------------ |',
      '| `bare-class`   | always       |',
      '',
      '| Option          | Default |',
      '| --------------- | ------- |',
      '| `not-a-class`   | -       |',
    ].join('\n');
    expect(extractDocumentedClasses(sample)).toEqual([
      'bare-class',
      'never-rendered',
      'view-switcher-segment',
    ]);
  });

  it('names only classes the card actually renders', () => {
    const rendered = renderedClasses();
    const unknown = documentedClasses().filter((name) => !rendered.has(name));
    expect(unknown).toEqual([]);
  });

  it('documents both day containers, so no recipe is silently single-view', () => {
    const documented = documentedClasses();
    expect(documented).toContain('day-table');
    expect(documented).toContain('day-column');
  });
});
