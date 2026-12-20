/**
 * `secondary_calendar`: the same day in a second calendar, drawn small beside each date.
 *
 * Two halves. A card that leaves the option unset, or sets a value it does not take, must draw
 * exactly what it drew before the option existed: every seam hands back the very value it was
 * given (`withSecondaryDate`, `withCellSecondary`, `withSecondaryLine`), so not even a Lit marker
 * moves, and no layout draws a second date. A card that sets it draws the date in the List's date
 * column, on Columns' and Grid's header lines, in Wide Month cells with the month named on its
 * 1st and on the page's first day, under the Day List's title and in a Month cell's name.
 */
import { html, render as litRender, nothing } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildConfig } from './fixtures';
import { SECONDARY_CALENDARS } from '../src/config/secondary-calendars';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import * as Column from '../src/rendering/column';
import * as Grid from '../src/rendering/grid';
import * as Leaves from '../src/rendering/leaves';
import * as Month from '../src/rendering/month';
import * as Render from '../src/rendering/render';
import { forgetIntlFormats } from '../src/translations/intl-locales';
import * as EventUtils from '../src/utils/events';
import {
  hebrewNumeral,
  secondaryCalendarOf,
  secondaryDate,
  secondaryDayNumber,
} from '../src/utils/secondary-date';

// Sunday 13 December 2026, 08:00 UTC: 3 Tevet 5787, 4 Rajab 1448. The unit project runs on UTC.
const NOW = new Date('2026-12-13T08:00:00.000Z');
const DAY = new Date(2026, 11, 13);
const FIRST_OF_TEVET = new Date(2026, 11, 11);

const EVENTS: Types.CalendarEventData[] = [
  {
    summary: 'Workshop',
    start: { dateTime: '2026-12-13T09:00:00.000Z' },
    end: { dateTime: '2026-12-13T10:00:00.000Z' },
    _entityId: 'calendar.anna',
  },
  {
    summary: 'Dentist with Ben',
    start: { dateTime: '2026-12-14T11:00:00.000Z' },
    end: { dateTime: '2026-12-14T12:00:00.000Z' },
    _entityId: 'calendar.ben',
  },
];

const VIEWS: Types.EffectiveView[] = ['list', 'column', 'grid', 'month'];

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  forgetIntlFormats();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  forgetIntlFormats();
});

function draw(view: Types.EffectiveView, overrides: Partial<Types.Config> = {}): HTMLElement {
  const month = view === 'month' ? { start_date: '2026-11-29', days_to_show: 42 } : {};
  const config = buildConfig({
    view,
    days_to_show: 3,
    time_grid: { start_time: '08:00', end_time: '20:00' },
    entities: ['calendar.anna', 'calendar.ben'],
    ...overrides,
    ...month,
  } as Partial<Types.Config>);
  const effective = ViewConfig.resolveEffectiveConfig(config, view);
  const days = EventUtils.groupEventsByDay(EVENTS, config, false, 'en', view);
  const container = document.createElement('div');
  litRender(
    view === 'grid'
      ? Grid.renderGridGroupedEvents(days, effective, 'en', undefined, null, NOW)
      : view === 'column'
        ? Column.renderColumnGroupedEvents(days, effective, 'en', undefined, null, false)
        : view === 'month'
          ? Render.renderMonthGroupedEvents(days, new Date(2026, 11, 1), effective, 'en', 4, null)
          : Render.renderGroupedEvents(days, effective, 'en', undefined, null, false),
    container,
  );
  return container;
}

// A named Wide Month date draws its forms narrowest first, so its widest is its last child.
const secondaries = (container: HTMLElement) =>
  [...container.querySelectorAll('.secondary-date')].map((each) =>
    (each.lastElementChild ?? each).textContent?.trim(),
  );

describe('the option', () => {
  it('takes the six calendars, and names none for anything else', () => {
    for (const calendar of SECONDARY_CALENDARS) {
      expect(secondaryCalendarOf({ secondary_calendar: calendar })).toBe(calendar);
    }
    for (const value of [undefined, '', 'none', 'hebrwe', 'Hebrew', 'islamic', 'gregory']) {
      expect(secondaryCalendarOf({ secondary_calendar: value })).toBeNull();
    }
  });

  it('draws nothing where the browser cannot write the calendar', () => {
    // A polyfill without the calendar's data, as `Intl` falls back: Gregorian, without an error.
    // On real timers, since fake ones install an `Intl` of their own over the stub.
    vi.useRealTimers();
    const Real = Intl.DateTimeFormat;
    class Fallback extends Real {
      resolvedOptions(): Intl.ResolvedDateTimeFormatOptions {
        return { ...super.resolvedOptions(), calendar: 'gregory' };
      }
    }
    vi.stubGlobal(
      'Intl',
      Object.assign(Object.create(Intl) as typeof Intl, { DateTimeFormat: Fallback }),
    );
    forgetIntlFormats();
    expect(secondaryDate(DAY, 'hebrew', 'en', 'short')).toBeNull();
    expect(secondaryDayNumber(DAY, 'hebrew')).toBeNull();
    const block = (config: Types.Config) => {
      const container = document.createElement('div');
      litRender(Leaves.renderDateContent(DAY, config, 'en', false), container);
      return container;
    };
    const asked = block(buildConfig({ view: 'list', secondary_calendar: 'hebrew' }));
    expect(secondaries(asked)).toEqual([]);
    expect(asked.innerHTML).toBe(block(buildConfig({ view: 'list' })).innerHTML);
  });
});

describe('the text', () => {
  it('writes each form', () => {
    expect(secondaryDate(DAY, 'hebrew', 'en', 'short')).toEqual({ text: '3 Tevet' });
    expect(secondaryDate(DAY, 'hebrew', 'en', 'cell')).toEqual({ text: '3' });
    expect(secondaryDate(DAY, 'hebrew', 'en', 'cell', true)).toEqual({
      text: '3 Tevet',
      narrower: ['3'],
    });
    expect(secondaryDate(FIRST_OF_TEVET, 'hebrew', 'en', 'cell')).toEqual({
      text: '1 Tevet',
      narrower: ['1'],
    });
    expect(secondaryDate(FIRST_OF_TEVET, 'hebrew', 'en', 'day')).toEqual({ text: '1' });
    expect(secondaryDate(DAY, 'hebrew', 'en', 'full')).toEqual({ text: '3 Tevet 5787' });
    expect(secondaryDate(DAY, 'islamic-umalqura', 'en', 'short')?.text).toBe('Rajab 4');
    expect(secondaryDate(DAY, 'islamic-civil', 'en', 'short')?.text).toBe('Rajab 3');
  });

  it('gives a named cell date its month shortened, then its day alone, to fall back on', () => {
    const page = new Date(2026, 11, 1);
    expect(secondaryDate(page, 'islamic-umalqura', 'en', 'cell', true)).toEqual({
      text: 'Jumada II 21',
      narrower: ['Jum. II 21', '21'],
    });
    // A form the short month writes alike is not offered twice; a day alone has nothing narrower.
    expect(secondaryDate(page, 'chinese', 'en', 'cell', true)?.narrower).toEqual(['23']);
    expect(secondaryDate(page, 'islamic-umalqura', 'en', 'cell')).toEqual({ text: '21' });
    expect(secondaryDate(page, 'islamic-umalqura', 'en', 'short')?.narrower).toBeUndefined();
    expect(secondaryDate(DAY, 'hebrew', 'he', 'cell', true)).toEqual({
      text: 'ג׳ בטבת',
      spoken: '3 בטבת',
      narrower: ['ג׳'],
    });
  });

  it('writes a Hebrew date in letters in a Hebrew card, and reads it in digits', () => {
    expect(secondaryDate(DAY, 'hebrew', 'he', 'short')).toEqual({
      text: 'ג׳ בטבת',
      spoken: '3 בטבת',
    });
    expect(secondaryDate(DAY, 'hebrew', 'he', 'cell')).toEqual({ text: 'ג׳', spoken: '3' });
    expect(secondaryDate(DAY, 'hebrew', 'he', 'full')).toEqual({
      text: 'ג׳ בטבת תשפ״ז',
      spoken: '3 בטבת 5787',
    });
    // Only the Hebrew calendar, only in Hebrew.
    expect(secondaryDate(DAY, 'islamic-umalqura', 'he', 'short')?.spoken).toBeUndefined();
    expect(secondaryDate(DAY, 'hebrew', 'en', 'short')?.spoken).toBeUndefined();
  });

  it.each([
    [1, 'א׳'],
    [3, 'ג׳'],
    [10, 'י׳'],
    [11, 'י״א'],
    [15, 'ט״ו'],
    [16, 'ט״ז'],
    [20, 'כ׳'],
    [29, 'כ״ט'],
    [30, 'ל׳'],
    [5787, 'תשפ״ז'],
    [5800, 'ת״ת'],
  ])('writes %i in Hebrew letters as %s', (value, letters) => {
    expect(hebrewNumeral(value)).toBe(letters);
  });

  it('writes the lunar month as a number where the language has no names for it', () => {
    expect(secondaryDate(DAY, 'chinese', 'en', 'short')?.text).toMatch(/^\d+\/\d+$/);
    expect(secondaryDate(DAY, 'chinese', 'vi', 'short')?.text).toMatch(/^\d+\/\d+$/);
    expect(secondaryDate(DAY, 'chinese', 'zh-CN', 'short')?.text).toContain('十一月');
    expect(secondaryDate(DAY, 'dangi', 'ko', 'short')?.text).toContain('11월');
  });
});

describe('a card without the option draws what it always did', () => {
  const config = buildConfig({});
  const weather = html`<span class="weather"></span>`;

  it.each([undefined, 'none', 'hebrwe'])('hands back what each seam was given for %s', (value) => {
    const set = { ...config, secondary_calendar: value } as Types.Config;
    const parts = [html`<span class="day">13</span>`];
    const name = html`<span class="month-day-list-date"></span>`;
    // Nothing is asked of a card that draws no second date, the month name's size included.
    const fontSize = vi.fn(() => '12px');
    const label = vi.fn(() => '13');
    for (const content of [weather, nothing] as Array<typeof weather | typeof nothing>) {
      expect(
        Leaves.withSecondaryDate(
          content,
          DAY,
          secondaryCalendarOf(set),
          'en',
          '',
          undefined,
          fontSize,
        ),
      ).toBe(content);
    }
    const second = Month.cellSecondary(DAY, set, 'en', true);
    expect(second).toBeNull();
    expect(Month.withCellSecondary(parts, second, undefined, 'day-label', label)).toBe(parts);
    expect(fontSize).not.toHaveBeenCalled();
    expect(label).not.toHaveBeenCalled();
    expect(Month.withSecondaryLine(name, DAY, set, 'en', '')).toBe(name);
    expect(Month.monthDaySecondary(DAY, 'en', set)).toBeNull();
    expect(Month.monthCellName(DAY, 2, 'en', set)).toBe(Month.monthCellName(DAY, 2, 'en'));
  });

  it.each(VIEWS)('%s draws the same DOM unset and with a value it does not take', (view) => {
    const unset = draw(view);
    expect(secondaries(unset)).toEqual([]);
    expect(draw(view, { secondary_calendar: 'hebrwe' }).innerHTML).toBe(unset.innerHTML);
  });
});

describe('a card with the option', () => {
  it('draws just the alternate day beside the Gregorian day in List', () => {
    const list = draw('list', { secondary_calendar: 'hebrew' });
    const lines = [...list.querySelectorAll('.date-column .list-date-line')];
    expect(
      lines.map((line) => [...line.querySelectorAll('bdi')].map((part) => part.textContent)),
    ).toEqual([
      ['13', '3'],
      ['14', '4'],
    ]);
    expect(lines[0].previousElementSibling?.classList.contains('weekday')).toBe(true);
    expect(lines[0].nextElementSibling?.classList.contains('month')).toBe(true);
    expect(lines[0].querySelector('.secondary-date')?.getAttribute('title')).toBe('3 Tevet 5787');
  });

  it('does not add the month name to the inline day on the first of a second month', () => {
    const config = buildConfig({ view: 'list', secondary_calendar: 'hebrew' });
    const container = document.createElement('div');
    litRender(Leaves.renderDateContent(FIRST_OF_TEVET, config, 'en', false), container);
    expect(container.querySelector('.secondary-date bdi')?.textContent).toBe('1');
    expect(container.querySelector('.label-name')?.textContent).toBe('1 Tevet 5787');
  });

  it.each(['column', 'grid'] as const)('draws it on the header’s first line in %s', (view) => {
    const drawn = draw(view, { secondary_calendar: 'islamic-umalqura' });
    expect(secondaries(drawn)).toEqual(['Rajab 4', 'Rajab 5', 'Rajab 6']);
    const first = drawn.querySelector<HTMLElement>('.column-date-content .secondary-date');
    expect(first?.style.gridRow).toBe('1');
    expect(first?.style.textOverflow).toBe('ellipsis');
  });

  it('draws the day in each Wide Month cell, naming the month on its 1st and the page’s first', () => {
    const drawn = secondaries(draw('month', { secondary_calendar: 'hebrew' }));
    // The page opens on Dec 1, 21 Kislev; Dec 11 is 1 Tevet.
    expect(drawn[0]).toBe('21 Kislev');
    expect(drawn[1]).toBe('22');
    expect(drawn[10]).toBe('1 Tevet');
    expect(drawn[12]).toBe('3');
  });

  it('draws a named date’s narrower forms first, so the first that fits shows', () => {
    const drawn = draw('month', { secondary_calendar: 'islamic-umalqura' });
    const first = drawn.querySelector<HTMLElement>('.month-date .secondary-date');
    // Dec 1 is 21 Jumada II, the page's first day: its month is named, so it carries every form.
    expect(first?.style.flexWrap).toBe('wrap');
    expect(first?.style.height).toBe('1em');
    // The hidden lines start a line down, so no tall mark on them reaches the line drawn.
    expect(first?.style.rowGap).toBe('1em');
    const [narrower, widest] = [...(first?.children ?? [])] as HTMLElement[];
    expect(widest.textContent).toBe('Jumada II 21');
    expect(widest.style.flexGrow).toBe('1000000');
    expect(narrower.style.flexBasis).toBe('0px');
    expect(narrower.style.flexWrap).toBe('wrap');
    expect(narrower.style.rowGap).toBe('1em');
    const [dayLevel, short] = [...narrower.children] as HTMLElement[];
    expect(short.textContent).toBe('Jum. II 21');
    const [none, day] = [...dayLevel.children] as HTMLElement[];
    expect(day.textContent).toBe('21');
    // Where even the day does not fit, nothing is drawn: never a cut-off digit or an ellipsis.
    expect(none.textContent).toBe('');
    expect(none.style.flexBasis).toBe('0px');
    expect(first?.innerHTML).not.toContain('ellipsis');
    // A day alone chooses the same way, between itself and nothing.
    const plain = drawn.querySelectorAll<HTMLElement>('.month-date .secondary-date')[1];
    expect(plain.style.flexWrap).toBe('wrap');
    expect(plain.style.textOverflow).toBe('');
    const [nothingDrawn, alone] = [...plain.children] as HTMLElement[];
    expect(alone.textContent).toBe('22');
    expect(alone.style.flexGrow).toBe('1000000');
    expect(nothingDrawn.textContent).toBe('');
  });

  it('says the date in full in a Month cell’s name', () => {
    const cells = draw('month', { secondary_calendar: 'hebrew' }).querySelectorAll(
      '[role="gridcell"]',
    );
    const name = [...cells].map((cell) => cell.getAttribute('aria-label') ?? '')[12];
    expect(name).toContain('December 13, 2026');
    expect(name).toContain('3 Tevet 5787');
  });

  it('describes a tappable event’s day as both dates are read, not as they are drawn', () => {
    const second = Month.cellSecondary(
      DAY,
      buildConfig({ secondary_calendar: 'hebrew' }),
      'he',
      false,
    );
    expect(second).toEqual({ text: 'ג׳', spoken: '3' });
    const container = document.createElement('div');
    litRender(
      html`<div id="date">
        ${Month.withCellSecondary(
          [html`<span class="day">13</span>`],
          second,
          undefined,
          'day-label',
          () => 'label text',
        )}
      </div>`,
      container,
    );
    // The id a tappable event's aria-describedby names is the hidden label, after the parts.
    const label = container.querySelector('#day-label');
    expect(label?.className).toBe('label-name');
    expect(label?.textContent).toBe('label text');
    expect(container.querySelector('#date')?.lastElementChild).toBe(label);
    const cells = draw('month', { secondary_calendar: 'hebrew' });
    const dates = [...cells.querySelectorAll('.month-date')];
    // Without tappable events no date carries an id, with the option set or not.
    expect(dates.filter((date) => date.id !== '')).toEqual([]);
  });

  it('says both dates in the Wide Month date’s description, digits for letters', () => {
    const config = ViewConfig.resolveEffectiveConfig(
      buildConfig({ view: 'month', secondary_calendar: 'hebrew', language: 'he' }),
      'month',
    );
    const days = EventUtils.groupEventsByDay(EVENTS, config, false, 'he', 'month');
    const container = document.createElement('div');
    litRender(
      Render.renderMonthGroupedEvents(days, new Date(2026, 11, 1), config, 'he', 4, null, true),
      container,
    );
    const workshop = [...container.querySelectorAll<HTMLElement>('[aria-describedby]')].find(
      (event) => event.textContent?.includes('Workshop'),
    );
    const described = container.querySelector(`#${workshop?.getAttribute('aria-describedby')}`);
    expect(described?.className).toBe('label-name');
    expect(described?.textContent).toContain('13');
    expect(described?.textContent).toContain('3 בטבת 5787');
    expect(described?.textContent).not.toContain('ג׳');
  });

  it('draws it on a line under the Day List’s title', () => {
    const config = buildConfig({ view: 'month', secondary_calendar: 'hebrew' });
    const container = document.createElement('div');
    litRender(Month.renderMonthDayList(DAY, [], config, 'en'), container);
    expect(secondaries(container)).toEqual(['3 Tevet 5787']);
  });

  it('keeps the full Hebrew date available without reading the short label twice', () => {
    const config = buildConfig({
      view: 'list',
      secondary_calendar: 'hebrew',
      today_indicator: 'tile',
    });
    const container = document.createElement('div');
    const weather = html`<span class="weather">21°</span>`;
    litRender(Leaves.renderDateContent(DAY, config, 'he', true, weather), container);
    const line = container.querySelector('.list-date-line');
    const alternate = line?.querySelector('.secondary-date[aria-hidden="true"]');
    expect(alternate?.querySelector('bdi')?.textContent).toBe('ג׳');
    expect(line?.querySelector('.today-tile bdi')?.textContent).toBe('13');
    expect(container.querySelector('.label-name')?.textContent).toBe('3 בטבת 5787');
    expect(container.querySelector('.label-name')?.closest('.list-date-line')).toBeNull();
    expect(container.querySelector('.weather')?.closest('.list-date-line')).toBeNull();
    expect(container.querySelector('[role="button"], [tabindex]')).toBeNull();
  });
});
