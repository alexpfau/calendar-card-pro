import { readFileSync } from 'node:fs';

import { render as litRender } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { EVENTS, FROZEN_NOW, SINGLE_EVENT, WEATHER, buildConfig } from './fixtures';
import type * as Types from '../src/config/types';
import * as Render from '../src/rendering/render';
import { generateCustomPropertiesObject } from '../src/rendering/styles';
import * as EventUtils from '../src/utils/events';

/**
 * The list-view DOM equality gate.
 *
 * The list's leaf renderers live in `leaves.ts` and are shared with the column view, so
 * a change made for one view can silently alter the other. The list's DOM is supposed to
 * stay **byte-identical** across any such change; this file is what makes that checkable
 * instead of asserted.
 *
 * ## What is rendered, and into what
 *
 * The pipeline under test is `groupEventsByDay` → `renderGroupedEvents` → Lit, which is
 * exactly what `calendar-card-pro.ts` `render()` does for the populated case. The card
 * element itself is deliberately **not** constructed. Doing so would require a fake
 * `hass`, a mocked `callApi`, and awaiting an async fetch — none of which this gate is
 * about, and all of which could fail for reasons unrelated to the DOM. Rendering the
 * pure functions directly isolates the shared rendering surface.
 *
 * The two functions kept together on purpose: grouping decides day boundaries,
 * ordering and which events survive, and rendering turns that into the table. A change
 * to either shows up here, which is what "the list DOM must not change" means.
 *
 * ## Clock
 *
 * `render.ts` reads the current date to decide today, weekend and past-event state
 * (`events.ts` calls `new Date()` in eight places), so the same fixture serialized on
 * two different days produces two different DOMs. Fake timers freeze `Date.now()` and
 * the `new Date()` constructor globally, which covers dayjs too since dayjs has no
 * independent clock. This needs **zero production changes** — no `now` parameter
 * threaded through the shared leaf renderers.
 *
 * ## Baselines and the update path
 *
 * Snapshots are committed under `tests/__snapshots__/`. A change to list DOM therefore
 * appears in the PR diff as a snapshot change a reviewer has to look at, which is the
 * point — an intended change is approved by reviewing that diff and re-running with
 * `npx vitest run -u`. A gate with no sanctioned update path gets deleted the first
 * time the DOM legitimately changes; this one has one, and it is loud.
 */

/**
 * Lit leaves three kinds of comment marker in the DOM. Verified by inspecting real
 * output rather than assumed, because stripping a marker that never appears is dead
 * code that reads like a guarantee:
 *
 * - `<!--?lit$095926250$-->` — carries a **per-render random id**. Left in, every
 *   snapshot would differ from every other run. This strip is what makes the gate
 *   possible at all.
 * - `<!---->` — an empty marker; no information, removed for readability.
 * - `<!--?-->` — deterministic, and marks where a conditional branch sits.
 *   Deliberately **kept**: it is stable across runs, and its presence or absence is
 *   real signal about which branch rendered.
 *
 * Whitespace between tags is collapsed onto separate lines so a diff points at the
 * element that changed rather than at one enormous line.
 */
function serialize(container: HTMLElement): string {
  return container.innerHTML
    .replace(/<!--\?lit\$[0-9]+\$-->/g, '')
    .replace(/<!---->/g, '')
    .replace(/>\s+</g, '>\n<')
    .trim();
}

/** Runs the real pipeline and returns normalized markup. */
interface RenderOpts {
  isExpanded?: boolean;
  language?: string;
  weather?: Types.WeatherForecasts;
  hass?: Types.Hass | null;
}

function renderListContainer(
  events: Types.CalendarEventData[],
  config: Types.Config,
  { isExpanded = false, language = 'en', weather, hass }: RenderOpts = {},
): HTMLElement {
  const days = EventUtils.groupEventsByDay(events, config, isExpanded, language);
  const container = document.createElement('div');
  litRender(Render.renderGroupedEvents(days, config, language, weather, hass), container);
  return container;
}

function renderList(
  events: Types.CalendarEventData[],
  config: Types.Config,
  opts: RenderOpts = {},
): string {
  const container = renderListContainer(events, config, opts);
  return serialize(container);
}

function timedEvent(
  date: string,
  startHour: string,
  endHour: string,
  summary: string,
  extra: Partial<Types.CalendarEventData> = {},
): Types.CalendarEventData {
  return {
    start: { dateTime: `${date}T${startHour}:00.000Z` },
    end: { dateTime: `${date}T${endHour}:00.000Z` },
    summary,
    _entityId: 'calendar.personal',
    ...extra,
  };
}

/**
 * iCal all-day events carry `date` rather than `dateTime`, and their `end` is
 * **exclusive** — so a single-day event on the 17th ends on the 18th. Getting that
 * wrong silently turns a single-day fixture into a multi-day one, which is exactly
 * the distinction the `show_single_allday_time` tests below depend on.
 */
function allDayEvent(
  startDate: string,
  endDateExclusive: string,
  summary: string,
  extra: Partial<Types.CalendarEventData> = {},
): Types.CalendarEventData {
  return {
    start: { date: startDate },
    end: { date: endDateExclusive },
    summary,
    _entityId: 'calendar.personal',
    ...extra,
  };
}

function requireElement<T extends Element = Element>(root: ParentNode, selector: string): T {
  const element = root.querySelector(selector);
  expect(element).not.toBeNull();
  return element as T;
}

function eventCellByTitle(container: ParentNode, title: string): HTMLTableCellElement {
  const titleElement = Array.from(container.querySelectorAll('.event-title')).find(
    (element) => element.textContent?.trim() === title,
  );
  expect(titleElement).toBeDefined();
  const cell = titleElement?.closest('td.event');
  expect(cell).not.toBeNull();
  return cell as HTMLTableCellElement;
}

function expectStyleColor(element: Element, expectedColor: string): void {
  const style = element.getAttribute('style')?.replace(/\s/g, '') ?? '';
  expect(style).toContain(`color:${expectedColor}`);
}

/**
 * A date part drawn in the card's own color: none inline, so the stylesheet's custom property
 * decides, and the card writes that property from the option.
 */
function expectCardColor(
  element: Element,
  config: Types.Config,
  property: string,
  expectedColor: string,
): void {
  expect(element.getAttribute('style')?.replace(/\s/g, '') ?? '').not.toContain('color:');
  expect(generateCustomPropertiesObject(config)[property]).toBe(expectedColor);
}

describe('list view DOM', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(FROZEN_NOW);
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('freezes the clock, so these snapshots are reproducible on any day', () => {
    // Guards the mechanism the rest of the file depends on. Without this, a broken
    // freeze surfaces as every snapshot failing at once with no stated cause.
    expect(new Date().toISOString()).toBe('2026-06-17T10:00:00.000Z');
  });

  it('renders the default configuration', () => {
    expect(renderList(EVENTS, buildConfig())).toMatchSnapshot();
  });

  it('renders a single event', () => {
    expect(renderList(SINGLE_EVENT, buildConfig())).toMatchSnapshot();
  });

  it('renders an empty calendar', () => {
    expect(renderList([], buildConfig())).toMatchSnapshot();
  });

  it('renders empty days when show_empty_days is on', () => {
    // A distinct render branch: placeholder events carry `_isEmptyDay` and are
    // rendered differently from real ones.
    expect(renderList(SINGLE_EVENT, buildConfig({ show_empty_days: true }))).toMatchSnapshot();
  });

  it('renders past events when show_past_events is on', () => {
    // Off by default, so without this the past-event branch is never serialized and
    // the `Past standup` fixture would be silently filtered before reaching the DOM.
    expect(renderList(EVENTS, buildConfig({ show_past_events: true }))).toMatchSnapshot();
  });

  it('renders week numbers and separators when enabled', () => {
    expect(
      renderList(
        EVENTS,
        buildConfig({
          days_to_show: 10,
          show_week_numbers: 'iso',
          week_separator_width: '1px',
          day_separator_width: '1px',
        }),
      ),
    ).toMatchSnapshot();
  });

  it('treats every spelling of zero width as no separator', () => {
    // The list renderer used to compare `day_separator_width !== '0px'` against the
    // literal. `'0px'` is the default, so every existing test agreed with the helper by
    // accident, and `'0em'` / `'0'` / `'0%'` fell through to draw a separator the user
    // had explicitly switched off. Column view never had the bug because it routed
    // through `ViewConfig.isZeroLength` from the start, so the two views disagreed on
    // the same config. This pins list view to the helper rather than to the one literal
    // the default happens to use.
    for (const width of ['0px', '0em', '0', '0%', '0rem']) {
      const container = renderListContainer(
        EVENTS,
        buildConfig({ days_to_show: 10, day_separator_width: width }),
      );
      expect(container.querySelectorAll('.separator').length).toBe(0);
    }

    // Guard against the loop above being vacuous: if `.separator` never matched
    // anything the assertion would pass whatever the renderer did.
    const drawn = renderListContainer(
      EVENTS,
      buildConfig({ days_to_show: 10, day_separator_width: '1px' }),
    );
    expect(drawn.querySelectorAll('.separator').length).toBeGreaterThan(0);
  });

  it('renders split multi-day events', () => {
    // `split_multiday_events` decomposes the Conference fixture across days, which is
    // one of the paths the shared leaf renderers must preserve.
    //
    // Until column view arrived this snapshot was byte-identical to the default one,
    // and the test asserted nothing. Splitting used to live in `processEvents`, on the
    // fetch path — which this harness deliberately skips (see the file header), so the
    // fixtures reaching the renderer had never been split whatever the option said.
    // Column view needs the answer per render rather than per fetch, so the split now
    // happens in `groupEventsByDay` and this fixture is split for the first time. The
    // snapshot changing is that gap closing, not the list DOM moving: see the
    // idempotence test below for why real cards are unaffected.
    expect(renderList(EVENTS, buildConfig({ split_multiday_events: true }))).toMatchSnapshot();
  });

  it('splits idempotently, so the fetch-time pass and the render-time pass agree', () => {
    // The load-bearing claim behind moving the split into `groupEventsByDay`: a real
    // card configured `split_multiday_events: true` has *already* been split on the
    // fetch path, so the render pass must be a no-op over it, or every list card with
    // the option on would change. Proven rather than reasoned about: group once to get
    // the split events, feed those back in, and require identical DOM.
    const config = buildConfig({ split_multiday_events: true });
    const alreadySplit = EventUtils.groupEventsByDay(EVENTS, config, false, 'en').flatMap(
      (day) => day.events,
    );

    // Guard against the test quietly becoming vacuous. Length is the wrong witness —
    // grouping filters as well as splits, so the two effects canceled here and the
    // array came back the same size. Count the multi-day fixture instead: one event in,
    // two segments out is the whole precondition this test needs.
    const conferences = (list: Types.CalendarEventData[]) =>
      list.filter((event) => event.summary === 'Conference').length;

    expect(conferences(EVENTS)).toBe(1);
    expect(conferences(alreadySplit)).toBe(2);
    expect(renderList(alreadySplit, config)).toBe(renderList(EVENTS, config));
  });

  it('renders compact mode', () => {
    expect(
      renderList(EVENTS, buildConfig({ compact_days_to_show: 2, compact_events_to_show: 3 })),
    ).toMatchSnapshot();
  });

  it('renders location and end time when enabled', () => {
    expect(
      renderList(EVENTS, buildConfig({ show_location: true, show_end_time: true })),
    ).toMatchSnapshot();
  });

  it('renders in a non-English language', () => {
    // Weekday and month names come from the translation layer, so this pins the join
    // between rendering and i18n that `check-i18n.mjs` cannot see.
    expect(
      renderList(EVENTS, buildConfig({ language: 'de' }), { language: 'de' }),
    ).toMatchSnapshot();
  });

  // Weather is pinned in its own block because it is drawn by shared leaves, and because it
  // is the one part of the render that stays inert unless forecasts are supplied — the
  // rest of this file would pass unchanged against a completely broken weather renderer.

  it('renders weather on the date column', () => {
    // `position: 'date'` drives `findDailyForecast` inside `renderDateColumn`
    // (`renderDateWeather` in `leaves.ts`).
    expect(
      renderList(EVENTS, buildConfig({ weather: { entity: 'weather.home', position: 'date' } }), {
        weather: WEATHER,
      }),
    ).toMatchSnapshot();
  });

  it('renders weather on events', () => {
    // A separate render site (`renderEventWeather` in `leaves.ts`) reading the
    // hourly forecast. Pinned separately so an extraction that fixes one and breaks the
    // other cannot pass.
    expect(
      renderList(EVENTS, buildConfig({ weather: { entity: 'weather.home', position: 'event' } }), {
        weather: WEATHER,
      }),
    ).toMatchSnapshot();
  });

  it('renders weather in both positions with the opt-in fields on', () => {
    // `show_low_temp` is opt-in and off by default, so without this snapshot the low
    // temp branch would be extracted with no baseline at all. `position: 'both'` also
    // pins that the two render sites coexist.
    expect(
      renderList(
        EVENTS,
        buildConfig({
          weather: {
            entity: 'weather.home',
            position: 'both',
            date: { show_low_temp: true, show_high_temp: true, show_conditions: true },
            event: { show_conditions: true },
          },
        }),
        { weather: WEATHER },
      ),
    ).toMatchSnapshot();
  });

  it('suppresses the low temp when a UV index is shown', () => {
    // `showLowTemp` is `show_low_temp === true && !showUvIndex && templow !== undefined`
    // (`renderDateWeather` in `leaves.ts`) — an interaction between two independent flags,
    // which is exactly the kind of condition a refactor silently drops. Both flags are on
    // here, so the snapshot must contain `weather-uv-index` and must NOT contain
    // `weather-temp-low`; the assertions below state that outright rather than trusting
    // a reader to notice an absence in 1300 lines of snapshot.
    const out = renderList(
      EVENTS,
      buildConfig({
        weather: {
          entity: 'weather.home',
          position: 'both',
          date: { show_low_temp: true, show_uv_index: true },
          event: { show_uv_index: true },
        },
      }),
      { weather: WEATHER },
    );

    expect(out).toContain('weather-uv-index');
    expect(out).not.toContain('weather-temp-low');
    expect(out).toMatchSnapshot();
  });

  // The remaining branches below are all **off by default**, which is exactly why they need
  // naming: a snapshot suite built from default config renders none of them, and would go on
  // passing while the code behind them was extracted incorrectly or lost entirely. The weather
  // gap was the first instance of this; these are the rest of it.

  it('renders the today indicator', () => {
    // `today_indicator` defaults to `false`, so `renderTodayIndicator` returns `nothing` in
    // every other test — and `parseIndicatorPosition` (`leaves.ts`) is only reachable through
    // it. That function is one of the shared leaf renderers, so without this case the gate
    // would be silent on part of the surface it exists to protect. Asserted directly as well as snapshotted, so "renders nothing" cannot pass.
    const out = renderList(EVENTS, buildConfig({ today_indicator: 'dot' }));

    expect(out).toContain('today-indicator-container');
    expect(out).toMatchSnapshot();
  });

  it('renders a custom today indicator position', () => {
    // `parseIndicatorPosition` turns a CSS-like `"x y"` string into inline styles (documented
    // in `docs/features/layout-appearance.md`; default `'15% 50%'`). Pinning a non-default position is what
    // distinguishes "the function ran" from "the function ran and its output reached the DOM".
    const out = renderList(
      EVENTS,
      buildConfig({ today_indicator: 'mdi:star', today_indicator_position: '85% 15%' }),
    );

    expect(out).toContain('today-indicator-container');
    // From the inline start, so a right-to-left card mirrors it (rtl-mirroring.test.ts).
    expect(out).toContain('inset-inline-start:85%');
    expect(out).toContain('top:15%');
    expect(out).toMatchSnapshot();
  });

  it('draws an empty today indicator position where an unwritten one is drawn', () => {
    // `today_indicator_position:` with nothing after it reaches the card as `null`, which used to
    // throw while today was being drawn. A dot at the default position is drawn within the date
    // (`pairedMarker`) and an icon beside it, so each way of drawing one is covered.
    for (const today_indicator of ['dot', 'mdi:star']) {
      const empty = buildConfig({ today_indicator });
      (empty as unknown as Record<string, unknown>).today_indicator_position = null;

      const out = renderList(EVENTS, empty);
      expect(out).toContain('today-indicator-container');
      expect(out).toBe(renderList(EVENTS, buildConfig({ today_indicator })));
    }
  });

  it('renders countdown and progress bar', () => {
    // Both default to `false`. The progress bar additionally requires a *running* event, which
    // is why the fixture set contains one straddling `FROZEN_NOW` — without it this config
    // would render no bar and the snapshot would look like coverage while providing none.
    // Both branches live in the `.event-content` subtree, drawn by the shared leaves.
    //
    // Note for whoever refactors this: `show_progress_bar` is checked **twice** — once in
    // `buildEventPresentation` when computing `progressPercentage`, and again in the
    // event-content leaves when rendering. Either guard alone is dead code, because the first already forces
    // `progressPercentage` to `null`. Mutation-testing confirmed this: removing either one
    // in isolation changes no output at all, while removing both fails 13 of these 18 tests.
    // The redundancy is harmless, but it means a refactor that keeps only one of
    // the two guards is still correct — don't treat dropping one as a regression.
    const out = renderList(EVENTS, buildConfig({ show_countdown: true, show_progress_bar: true }));

    expect(out).toContain('progress-bar');
    expect(out).toMatchSnapshot();
  });

  it('pins date color precedence for base, weekend, today, and empty overrides', () => {
    const saturdayEvent = [timedEvent('2026-06-20', '12:00', '13:00', 'Weekend lunch')];
    const weekdayEvent = [timedEvent('2026-06-18', '12:00', '13:00', 'Weekday lunch')];
    const todayEvent = [timedEvent('2026-06-17', '14:00', '15:00', 'Today meeting')];

    let container = renderListContainer(
      saturdayEvent,
      buildConfig({
        days_to_show: 5,
        weekday_color: 'var(--weekday-base)',
        day_color: 'var(--day-base)',
        month_color: 'var(--month-base)',
        weekend_weekday_color: 'var(--weekday-weekend)',
        weekend_day_color: 'var(--day-weekend)',
        weekend_month_color: 'var(--month-weekend)',
      }),
    );
    let dateColumn = requireElement(container, '.date-column');
    expect(dateColumn.classList.contains('weekend')).toBe(true);
    expectStyleColor(requireElement(dateColumn, '.weekday'), 'var(--weekday-weekend)');
    expectStyleColor(requireElement(dateColumn, '.day'), 'var(--day-weekend)');
    expectStyleColor(requireElement(dateColumn, '.month'), 'var(--month-weekend)');

    let config = buildConfig({
      days_to_show: 5,
      weekday_color: 'var(--weekday-base)',
      day_color: 'var(--day-base)',
      month_color: 'var(--month-base)',
      weekend_weekday_color: 'var(--weekday-weekend)',
      weekend_day_color: 'var(--day-weekend)',
      weekend_month_color: 'var(--month-weekend)',
    });
    container = renderListContainer(weekdayEvent, config);
    dateColumn = requireElement(container, '.date-column');
    expect(dateColumn.classList.contains('weekend')).toBe(false);
    expectCardColor(
      requireElement(dateColumn, '.weekday'),
      config,
      '--calendar-card-color-weekday',
      'var(--weekday-base)',
    );
    expectCardColor(
      requireElement(dateColumn, '.day'),
      config,
      '--calendar-card-color-day',
      'var(--day-base)',
    );
    expectCardColor(
      requireElement(dateColumn, '.month'),
      config,
      '--calendar-card-color-month',
      'var(--month-base)',
    );

    container = renderListContainer(
      todayEvent,
      buildConfig({
        days_to_show: 5,
        weekday_color: 'var(--weekday-base)',
        day_color: 'var(--day-base)',
        month_color: 'var(--month-base)',
        today_weekday_color: 'var(--weekday-today)',
        today_day_color: 'var(--day-today)',
        today_month_color: 'var(--month-today)',
      }),
    );
    dateColumn = requireElement(container, '.date-column');
    expectStyleColor(requireElement(dateColumn, '.weekday'), 'var(--weekday-today)');
    expectStyleColor(requireElement(dateColumn, '.day'), 'var(--day-today)');
    expectStyleColor(requireElement(dateColumn, '.month'), 'var(--month-today)');

    config = buildConfig({
      days_to_show: 5,
      weekday_color: 'var(--weekday-base)',
      day_color: 'var(--day-base)',
      month_color: 'var(--month-base)',
      weekend_weekday_color: '',
      weekend_day_color: '',
      weekend_month_color: '',
    });
    container = renderListContainer(saturdayEvent, config);
    dateColumn = requireElement(container, '.date-column');
    expectCardColor(
      requireElement(dateColumn, '.weekday'),
      config,
      '--calendar-card-color-weekday',
      'var(--weekday-base)',
    );
    expectCardColor(
      requireElement(dateColumn, '.day'),
      config,
      '--calendar-card-color-day',
      'var(--day-base)',
    );
    expectCardColor(
      requireElement(dateColumn, '.month'),
      config,
      '--calendar-card-color-month',
      'var(--month-base)',
    );

    vi.setSystemTime(new Date('2026-06-20T10:00:00.000Z'));
    container = renderListContainer(
      saturdayEvent,
      buildConfig({
        weekday_color: 'var(--weekday-base)',
        day_color: 'var(--day-base)',
        month_color: 'var(--month-base)',
        weekend_weekday_color: 'var(--weekday-weekend)',
        weekend_day_color: 'var(--day-weekend)',
        weekend_month_color: 'var(--month-weekend)',
        today_weekday_color: 'var(--weekday-today)',
        today_day_color: 'var(--day-today)',
        today_month_color: 'var(--month-today)',
      }),
    );
    dateColumn = requireElement(container, '.date-column');
    expectStyleColor(requireElement(dateColumn, '.weekday'), 'var(--weekday-today)');
    expectStyleColor(requireElement(dateColumn, '.day'), 'var(--day-today)');
    expectStyleColor(requireElement(dateColumn, '.month'), 'var(--month-today)');
  });

  it('renders countdown without time with an empty time-actual shell', () => {
    const container = renderListContainer(
      [timedEvent('2026-06-17', '14:00', '15:00', 'No time countdown')],
      buildConfig({ show_time: false, show_countdown: true }),
    );
    const cell = eventCellByTitle(container, 'No time countdown');
    const timeActual = requireElement(cell, '.time-actual');
    const countdown = requireElement(cell, '.time-countdown');

    expect(timeActual.children).toHaveLength(0);
    expect(timeActual.textContent?.trim()).toBe('');
    expect(countdown.textContent?.trim()).toBe('in 4 hours');
  });

  it('renders progress without time with an empty time-actual shell', () => {
    const container = renderListContainer(
      [timedEvent('2026-06-17', '09:30', '11:00', 'Running hidden time')],
      buildConfig({ show_time: false, show_progress_bar: true }),
    );
    const cell = eventCellByTitle(container, 'Running hidden time');
    const timeActual = requireElement(cell, '.time-actual');

    expect(timeActual.children).toHaveLength(0);
    expect(timeActual.textContent?.trim()).toBe('');
    expect(requireElement(cell, '.progress-bar')).toBeTruthy();
    expect(cell.querySelector('.time-countdown')).toBeNull();
  });

  /**
   * `shouldShowTime` is a three-clause condition, and the two tests above only drive
   * the first clause via the **global** `show_time`. These three cover the causes the
   * DOM shapes alone cannot distinguish: the per-entity override, and clause two with
   * its multi-day exception. Without them the gate proves the six shapes exist but not
   * that the right input selects each one.
   */
  it('honors a per-entity show_time override without affecting other entities', () => {
    const container = renderListContainer(
      [
        timedEvent('2026-06-17', '14:00', '15:00', 'Overridden entity'),
        timedEvent('2026-06-17', '16:00', '17:00', 'Inheriting entity', {
          _entityId: 'calendar.work',
        }),
      ],
      buildConfig({
        show_countdown: true,
        entities: [{ entity: 'calendar.personal', show_time: false }, 'calendar.work'],
      }),
    );

    const overridden = requireElement(
      eventCellByTitle(container, 'Overridden entity'),
      '.time-actual',
    );
    const inheriting = requireElement(
      eventCellByTitle(container, 'Inheriting entity'),
      '.time-actual',
    );

    // Same global show_time for both; only the per-entity override may differ them.
    expect(overridden.textContent?.trim()).toBe('');
    expect(inheriting.textContent?.trim()).not.toBe('');
  });

  it('hides the time on a single-day all-day event when show_single_allday_time is false', () => {
    // Tomorrow, not today: an all-day event starting today is already past at the
    // frozen 10:00, which suppresses the countdown and removes the time block
    // entirely — shape 6, where there is nothing left to assert emptiness on.
    const container = renderListContainer(
      [allDayEvent('2026-06-18', '2026-06-19', 'Single all-day')],
      buildConfig({ show_single_allday_time: false, show_countdown: true, days_to_show: 5 }),
    );
    const timeActual = requireElement(
      eventCellByTitle(container, 'Single all-day'),
      '.time-actual',
    );

    expect(timeActual.textContent?.trim()).toBe('');
  });

  it('still shows the time on a multi-day all-day event when show_single_allday_time is false', () => {
    const container = renderListContainer(
      [allDayEvent('2026-06-18', '2026-06-21', 'Multi all-day')],
      buildConfig({ show_single_allday_time: false, show_countdown: true, days_to_show: 5 }),
    );
    const timeActual = requireElement(eventCellByTitle(container, 'Multi all-day'), '.time-actual');
    const text = timeActual.textContent?.trim() ?? '';

    // Identical config to the test above — only the event's span differs.
    expect(text).not.toBe('');
    // Detection is a substring match against *translated* text, so assert the marker
    // actually appeared. Otherwise this passes for any non-empty time and the
    // exception it is meant to pin goes untested.
    expect(/until|ends today|ends tomorrow/.test(text)).toBe(true);
  });

  it('defaults one-token today indicator position to vertical center', () => {
    const container = renderListContainer(
      SINGLE_EVENT,
      buildConfig({ today_indicator: 'dot', today_indicator_position: '85%' }),
    );
    const indicator = requireElement(container, '.today-indicator');
    const style = indicator.getAttribute('style')?.replace(/\s/g, '') ?? '';

    expect(style).toContain('inset-inline-start:85%');
    expect(style).toContain('top:50%');
  });

  it.each([null, undefined, 40])('draws the today indicator without a position: %s', (written) => {
    const at = (position: unknown) => {
      const config = buildConfig({ today_indicator: 'dot' });
      const today = { ...config, today_indicator_position: position as string };
      return requireElement(
        renderListContainer(SINGLE_EVENT, today),
        '.today-indicator',
      ).getAttribute('style');
    };
    expect(at(written)).toBe(at('15% 50%'));
  });

  it('omits the month element when show_month is false', () => {
    const container = renderListContainer(SINGLE_EVENT, buildConfig({ show_month: false }));

    expect(container.querySelector('.date-column .month')).toBeNull();
  });

  it('renders descriptions only when show_description is enabled', () => {
    const event = timedEvent('2026-06-17', '14:00', '15:00', 'Described appointment', {
      description: 'Bring <b>ID</b>',
    });

    let container = renderListContainer([event], buildConfig());
    expect(
      eventCellByTitle(container, 'Described appointment').querySelector('.description'),
    ).toBeNull();

    container = renderListContainer([event], buildConfig({ show_description: true }));
    const description = requireElement(
      eventCellByTitle(container, 'Described appointment'),
      '.description',
    );

    expect(requireElement(description, 'ha-icon').getAttribute('icon')).toBe(
      'mdi:information-outline',
    );
    expect(requireElement(description, 'span').textContent?.trim()).toBe('Bring ID');
  });

  it('renders a description as text, never as markup', () => {
    // The sink that lets `stripHtmlTags` be safe without being a sanitizer. It decodes
    // `&lt;img …&gt;` into a real `<img …>` string by design, so what keeps a calendar's
    // description out of the DOM is that a row binds it as text, and, where `open_links` links
    // its addresses, that only an `http` or `https` one reaches an `href`. Binding
    // it with `unsafeHTML` turns this red — and would need a real sanitizer, not a stricter
    // scan in `format.ts`.
    const event = timedEvent('2026-06-17', '14:00', '15:00', 'Escaped markup', {
      description:
        'Note &lt;img src=x onerror=alert(1)&gt; and &lt;script&gt;alert(2)&lt;/script&gt;',
    });
    const container = renderListContainer([event], buildConfig({ show_description: true }));
    const description = requireElement(
      eventCellByTitle(container, 'Escaped markup'),
      '.description',
    );

    expect(description.querySelector('img, script')).toBeNull();
    expect(requireElement(description, 'span').textContent?.trim()).toBe(
      'Note <img src=x onerror=alert(1)> and <script>alert(2)</script>',
    );
  });

  it('omits locations when show_location is false', () => {
    const container = renderListContainer(
      [
        timedEvent('2026-06-17', '14:00', '15:00', 'Hidden location appointment', {
          location: '12 High Street',
        }),
      ],
      buildConfig({ show_location: false }),
    );

    expect(
      eventCellByTitle(container, 'Hidden location appointment').querySelector('.location'),
    ).toBeNull();
  });

  /**
   * The two tests above drive `show_location` and `show_description` from the card level
   * only. Per-entity, the value that matters is `false`: both are resolved as
   * `getEntitySetting(...) ?? config.show_*`, and the `??` is the only thing letting an
   * entity's `false` beat a card-level `true`. Written with `||` — the mutation both
   * sites survived — the entity's answer is discarded and the card-level value wins, so
   * the override silently stops working while every other test stays green.
   *
   * Each case renders a second entity that inherits. The card-level flag is identical for
   * both events, so the override is the only thing that can tell them apart, and a test
   * that broke by disabling the option outright would fail on the inheriting entity.
   */
  it('honors a per-entity show_location override without affecting other entities', () => {
    const container = renderListContainer(
      [
        timedEvent('2026-06-17', '14:00', '15:00', 'Overridden entity', {
          location: '12 High Street',
        }),
        timedEvent('2026-06-17', '16:00', '17:00', 'Inheriting entity', {
          _entityId: 'calendar.work',
          location: '34 Low Road',
        }),
      ],
      // `show_location` already defaults to true, so the card level needs no help here.
      buildConfig({
        entities: [{ entity: 'calendar.personal', show_location: false }, 'calendar.work'],
      }),
    );

    expect(eventCellByTitle(container, 'Overridden entity').querySelector('.location')).toBeNull();
    expect(
      eventCellByTitle(container, 'Inheriting entity').querySelector('.location'),
    ).not.toBeNull();
  });

  it('honors a per-entity show_description override without affecting other entities', () => {
    const container = renderListContainer(
      [
        timedEvent('2026-06-17', '14:00', '15:00', 'Overridden entity', {
          description: 'Bring ID',
        }),
        timedEvent('2026-06-17', '16:00', '17:00', 'Inheriting entity', {
          _entityId: 'calendar.work',
          description: 'Bring ID',
        }),
      ],
      // Unlike `show_location`, this one defaults to false, so the card level has to be
      // turned on for the entity's `false` to be overriding anything at all.
      buildConfig({
        show_description: true,
        entities: [{ entity: 'calendar.personal', show_description: false }, 'calendar.work'],
      }),
    );

    expect(
      eventCellByTitle(container, 'Overridden entity').querySelector('.description'),
    ).toBeNull();
    expect(
      eventCellByTitle(container, 'Inheriting entity').querySelector('.description'),
    ).not.toBeNull();
  });

  it('honors false flags in date-column weather', () => {
    const container = renderListContainer(
      SINGLE_EVENT,
      buildConfig({
        weather: {
          entity: 'weather.home',
          position: 'date',
          date: { show_conditions: false, show_high_temp: false },
        },
      }),
      { weather: WEATHER },
    );
    const weather = requireElement(container, '.date-column .weather');

    expect(weather.querySelector('ha-icon')).toBeNull();
    expect(weather.querySelector('.weather-temp-high')).toBeNull();
    expect(weather.textContent?.trim()).toBe('');
  });

  it('honors false flags in event weather', () => {
    const container = renderListContainer(
      [timedEvent('2026-06-17', '14:00', '15:00', 'Weather without icon or temp')],
      buildConfig({
        weather: {
          entity: 'weather.home',
          position: 'event',
          event: { show_conditions: false, show_temp: false },
        },
      }),
      { weather: WEATHER },
    );
    const weather = requireElement(
      eventCellByTitle(container, 'Weather without icon or temp'),
      '.event-weather',
    );

    expect(weather.querySelector('ha-icon')).toBeNull();
    expect(weather.textContent?.trim()).toBe('');
  });

  it('suppresses timed event weather when daily fallback is disabled', () => {
    const container = renderListContainer(
      [timedEvent('2026-06-18', '15:00', '16:00', 'No fallback weather')],
      buildConfig({
        weather: {
          entity: 'weather.home',
          position: 'event',
          event: { daily_forecast_fallback: false },
        },
      }),
      { weather: WEATHER },
    );

    expect(
      eventCellByTitle(container, 'No fallback weather').querySelector('.event-weather'),
    ).toBeNull();
  });

  it('suppresses event weather for past events that are still rendered', () => {
    const container = renderListContainer(
      [timedEvent('2026-06-17', '08:00', '09:00', 'Past weather suppressed')],
      buildConfig({
        show_past_events: true,
        weather: { entity: 'weather.home', position: 'event' },
      }),
      { weather: WEATHER },
    );

    const cell = eventCellByTitle(container, 'Past weather suppressed');

    expect(cell.querySelector('.event-weather')).toBeNull();
    expect(requireElement(cell, '.summary-row').children).toHaveLength(1);
  });

  it('suppresses event weather when no forecast matches', () => {
    // Five days, so the 21st is inside the window: the renderer bounds every event by the
    // view's own range, as the fetch-side trim always did for a card's real events.
    const container = renderListContainer(
      [timedEvent('2026-06-21', '12:00', '13:00', 'No forecast weather')],
      buildConfig({ days_to_show: 5, weather: { entity: 'weather.home', position: 'event' } }),
      { weather: WEATHER },
    );

    const cell = eventCellByTitle(container, 'No forecast weather');

    expect(cell.querySelector('.event-weather')).toBeNull();
    expect(requireElement(cell, '.summary-row').children).toHaveLength(1);
  });

  // Source-text guard, not a DOM assertion — deliberately.
  //
  // The renderers use three interchangeable "render nothing" idioms: `''`, `nothing`,
  // and an empty html`` template. The rendered DOM cannot tell `''` from `nothing`,
  // so no behavioral test can pin them; only reading the source can.
  //
  // Moving the event leaves out of render.ts into leaves.ts made this guard fail by
  // design, and each idiom below was re-read and confirmed unchanged before the regexes
  // were repointed. It is expected to fail again at each later extraction seam, for the
  // same reason. When it does: repoint, having first confirmed
  // every idiom survived byte-for-byte. Do not delete it, and do not "fix" it by relaxing
  // a regex to match whatever the new code happens to say.
  //
  // The `${index === 0 ? html`…` : ''}` seam in render.ts is asserted here too, so the
  // same forcing function applies to it.
  it('preserves no-output idioms at extraction seams', () => {
    const renderSource = readFileSync(`${process.cwd()}/src/rendering/render.ts`, 'utf8');
    const leavesSource = readFileSync(`${process.cwd()}/src/rendering/leaves.ts`, 'utf8');
    const eventWeatherSource = leavesSource.slice(
      leavesSource.indexOf('function renderEventWeather'),
    );

    expect(leavesSource).toMatch(
      /\$\{eventLocation\s*\? html`[\s\S]*?`\s*: ''\}\s*\$\{eventDescription/,
    );
    // Repointed twice at the weather-placement seam, and this second move restored the
    // original anchor. The own-row badge binding was first inserted between the
    // description and the closing tag; it has now moved up to sit directly after the
    // time block, so the description is once again the last child part. The `: ''` idiom
    // itself has never changed -- re-read and confirmed byte-for-byte both times -- which
    // is exactly what this guard exists to force. Anchoring on the *neighboring* token
    // rather than on `: ''` alone is deliberate: it makes any reordering of these child
    // parts fail here, because reordering can move lit's markers even when every idiom
    // survives.
    expect(leavesSource).toMatch(/\$\{eventDescription\s*\? html`[\s\S]*?`\s*: ''\}\s*<\/div>/);
    expect(leavesSource).toMatch(
      /progressPercentage !== null && config\.show_progress_bar[\s\S]*?: nothing\}\s*\$\{weatherRow\}\s*\$\{eventLocation/,
    );
    // Weather eligibility is shared with Grid accessibility. Its three exits now return
    // null to one renderer exit; every branch still renders the same empty template.
    expect(eventWeatherSource.match(/return html``;/g)).toHaveLength(1);
    const weatherEligibility = leavesSource.slice(
      leavesSource.indexOf('function eventWeatherContent'),
      leavesSource.indexOf('export interface EventContentParts'),
    );
    expect(weatherEligibility.match(/return null;/g)).toHaveLength(3);
    expect(eventWeatherSource).toMatch(/if \(!content\) return html``;/);

    // The list row's date cell renders `''`, not `nothing`, on every row but the first, and on
    // every row of a lane's column, which draws no date of its own.
    expect(renderSource).toMatch(/\$\{index === 0 && drawsDate\s*\? html`[\s\S]*?`\s*: ''\}/);
  });
});
