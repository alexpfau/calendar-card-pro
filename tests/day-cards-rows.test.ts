/**
 * Day Cards in two rows (`agenda.day_cards.arrange`, backlog item 770): when a second row is drawn,
 * what each holds, how the width moves between them, and the field in the visual editor.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { drawnText as text } from './helpers/drawn-text';
import {
  changeField,
  editLayout,
  lastConfig,
  mountEditor,
  openPageOf,
  valueOf,
} from './helpers/editor-host';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import type { SchemaCtx } from '../src/rendering/editor/panels';
import { widthTableRows } from '../src/rendering/editor/schemas/layout';
import '../src/calendar-card-pro';

vi.mock('../src/utils/logger', () => ({
  warn: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  debug: vi.fn(),
  setLogLevel: vi.fn(),
  initializeLogger: vi.fn(),
  printVersionInfo: vi.fn(),
}));

/** What the card's own configuration comes to, from v8's. */
function configOf(dayCards: object = {}, rest: object = {}): Types.Config {
  const card = document.createElement('calendar-card-pro-dev') as unknown as {
    setConfig(config: object): void;
    config: Types.Config;
  };
  card.setConfig({
    config_version: 8,
    card_height: 'auto',
    view: 'agenda',
    agenda: { mode: 'day_cards', day_cards: { arrange: 'two_rows', ...dayCards } },
    profiles: [{ id: 'anna', name: 'Anna', calendars: ['calendar.anna'] }],
    toolbar: { show: true },
    days_to_show: 7,
    ...rest,
  });
  return card.config;
}

const fitted = (config: Types.Config, width: number, from: ViewConfig.ColumnFit | null = null) => {
  const { view, columns, rows } = ViewConfig.resolveColumnFit('column', config, width, from);
  return view === 'list' ? 'list' : rows ? `${columns} in two` : `${columns}`;
};

describe('how many days a width holds', () => {
  it('is all of them in one row where they fit, else twice what fits', () => {
    const at = (config: Types.Config, ...widths: number[]) =>
      widths.map((width) => fitted(config, width));
    // One day takes 140 px and its gutter; six fit from 938 px, four from 638, three from 488.
    const week = ['7', '7 in two', '7 in two', '6 in two', '4 in two', '2 in two'];
    expect(at(configOf(), 1100, 960, 640, 500, 340, 200)).toEqual(week);
    expect(at(configOf({}, { days_to_show: 14 }), 960, 640)).toEqual(['12 in two', '8 in two']);
    expect(at(configOf({}, { days_to_show: 1 }), 960, 200)).toEqual(['1', '1']);
    expect(at(configOf({ arrange: 'strip' }), 960, 640)).toEqual(['6', '4']);
  });

  it('goes by the days drawn against the fewest asked for', () => {
    // Without arrows no day is left out: two rows hold the week down to four across, then the list.
    const fixed = configOf({}, { toolbar: { show: false } });
    expect([fitted(fixed, 640), fitted(fixed, 500)]).toEqual(['7 in two', 'list']);
    const least = configOf({ min_days_to_show: 6 });
    expect([fitted(least, 500), fitted(least, 340)]).toEqual(['6 in two', 'list']);
    const cramp = configOf({ min_days_to_show: 6, min_days_fallback: 'cramp' });
    expect([fitted(cramp, 500), fitted(cramp, 340)]).toEqual(['6 in two', '6']);
    expect(ViewConfig.columnFitCrams('column', cramp, 340, { view: 'column', columns: 6 })).toBe(
      true,
    );
  });

  it('keeps what is drawn a little past each width', () => {
    const week = configOf();
    const one = { view: 'column', columns: 7 } as const;
    const two = { ...one, rows: 2 } as const;
    // One row holds seven days from 1,072 px.
    expect([fitted(week, 1075, two), fitted(week, 1075, one)]).toEqual(['7 in two', '7']);
    expect([fitted(week, 1060, two), fitted(week, 1060, one)]).toEqual(['7 in two', '7']);
    expect([fitted(week, 1090, two), fitted(week, 1050, one)]).toEqual(['7', '7 in two']);
    // Four across hold it from 622 px, and any number up to six leaves it as it is.
    expect([800, 950, 615].map((width) => fitted(week, width, two))).toEqual(
      Array(3).fill('7 in two'),
    );
    expect(fitted(week, 600, two)).toBe('6 in two');
  });

  it('is one row on a card with a height, whoever gives it', () => {
    for (const rest of [
      { card_height: '500px' },
      { card_max_height: '500px' },
      { height: '300px' },
      { max_height: '300px' },
    ]) {
      expect(fitted(configOf({}, rest), 960)).toBe('6');
    }
    const config = configOf();
    expect(fitted({ ...config, _shown: { hosted: true } }, 960)).toBe('6');
  });

  it('is what the editor’s table of widths says', () => {
    const { bands, fallbackBelowPx } = ViewConfig.describeColumnLayoutBands(configOf());
    expect(bands).toEqual([
      { columns: 7, minWidthPx: 1088 },
      { columns: 7, rows: 2, minWidthPx: 638 },
      { columns: 6, rows: 2, minWidthPx: 488 },
      { columns: 4, rows: 2, minWidthPx: 338 },
      { columns: 2, rows: 2, minWidthPx: 188 },
    ]);
    expect(fallbackBelowPx).toBe(188);
  });
});

describe('the rows drawn', () => {
  const PLAIN = { mode: 'day_cards', day_cards: { arrange: 'two_rows' } };

  afterEach(() => {
    document.body.replaceChildren();
    vi.unstubAllGlobals();
    vi.useRealTimers();
  });

  async function mount(width: number, rest: object = {}, layout?: string) {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-11-18T10:00:00Z'));
    const heard: Array<(width: number) => void> = [];
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(private readonly _heard: (entries: unknown[]) => void) {}
        observe(target: Element): void {
          if (!target.matches('calendar-card-pro-dev')) return;
          heard.push((px) => this._heard([{ contentRect: { width: px } }]));
        }
        unobserve(): void {}
        disconnect(): void {}
      },
    );
    const card = document.createElement('calendar-card-pro-dev') as unknown as HTMLElement & {
      setConfig(config: object): void;
      hass: Types.Hass;
      layout?: string;
      updateEvents(force?: boolean): Promise<void>;
      updateComplete: Promise<boolean>;
    };
    if (layout) card.layout = layout;
    card.setConfig({
      config_version: 8,
      card_height: 'auto',
      view: 'agenda',
      agenda: { mode: 'day_cards', day_cards: { arrange: 'two_rows' }, lanes: true },
      profiles: ['anna', 'ben'].map((id) => ({ id, name: id, calendars: [`calendar.${id}`] })),
      toolbar: { show: true },
      days_to_show: 7,
      ...rest,
    });
    card.hass = {
      states: { 'calendar.anna': { attributes: { supported_features: 7 }, state: 'off' } },
      language: 'en',
      locale: { language: 'en', first_weekday: 'monday', time_format: '24' },
      config: {},
      themes: { darkMode: false },
      connection: {
        subscribeMessage: () => Promise.reject({ code: 'unknown_command' }),
        subscribeEvents: () => Promise.resolve(() => {}),
      },
      localize: (key: string) => key,
      callApi: (_method: string, path: string) =>
        Promise.resolve(
          path.includes('anna')
            ? [18, 23].map((day) => ({
                summary: `Swim ${day}`,
                start: { dateTime: `2026-11-${day}T12:00:00Z` },
                end: { dateTime: `2026-11-${day}T13:00:00Z` },
              }))
            : [],
        ),
    } as unknown as Types.Hass;
    document.body.appendChild(card);
    const resize = async (px: number) => {
      heard.forEach((each) => each(px));
      await vi.advanceTimersByTimeAsync(500);
      await card.updateComplete;
      await card.updateComplete;
    };
    await card.updateEvents(true);
    await resize(width);
    const all = (selector: string) => [...card.shadowRoot!.querySelectorAll<HTMLElement>(selector)];
    const rows = () =>
      all('.column-grid').map((row) =>
        [...row.querySelectorAll('.column-day-header .day')].map((day) => text(day)).join(' '),
      );
    return { card, resize, all, rows };
  }

  it('hold whole days in order, in tracks of one width, with names of their own', async () => {
    const { card, all, rows } = await mount(800);
    expect(rows()).toEqual(['18 19 20 21', '22 23 24']);
    expect(all('.column-grid').map((row) => row.style.gridTemplateColumns)).toEqual(
      Array(2).fill('72px repeat(4, minmax(0, 1fr))'),
    );
    const ids = all('[id]').map(({ id }) => id);
    expect(new Set(ids).size).toBe(ids.length);
    // Each event is described by the name of its own row's lane.
    for (const row of all('.column-grid')) {
      const lane = row.querySelector('.event-interactive')!.closest('.lane-cell')!;
      const name = row.querySelector(`[id="${lane.getAttribute('aria-labelledby')}"]`);
      expect(name?.className).toBe('lane-name');
    }
    expect(card.shadowRoot!.querySelectorAll('.day-rows')).toHaveLength(1);
  });

  it('come and go with the width, and focus stays on its event', async () => {
    const { card, resize, all, rows } = await mount(800);
    all('.event-interactive')
      .find((event) => text(event).includes('Swim 23'))!
      .focus();
    await resize(1250);
    expect(rows()).toEqual(['18 19 20 21 22 23 24']);
    expect(text(card.shadowRoot!.activeElement as HTMLElement)).toContain('Swim 23');
    await resize(800);
    expect(rows()).toHaveLength(2);
    expect(text(card.shadowRoot!.activeElement as HTMLElement)).toContain('Swim 23');
  });

  it('keep focus on the day it was on as the break moves, and open its page', async () => {
    const { card, resize, all, rows } = await mount(800, { agenda: PLAIN });
    const dates = () => all('.day-add-button');
    const onDate = () =>
      (card.shadowRoot!.activeElement as HTMLElement)?.getAttribute('aria-label');
    // The first date of the second row, whose button is the one a day earlier has once six are left.
    const sunday = dates()[4];
    const name = sunday.getAttribute('aria-label');
    expect(text(sunday.querySelector('.day'))).toBe('22');
    sunday.focus();
    await resize(520);
    expect(rows()).toEqual(['18 19 20', '21 22 23']);
    expect(onDate()).toBe(name);

    // The last day, which six leave out: its page opens on it.
    await resize(800);
    dates()[6].focus();
    const last = onDate();
    await resize(520);
    expect(rows()[0].startsWith('24')).toBe(true);
    expect(onDate()).toBe(last);
  });

  it('keep focus on a date beside a day’s add button too', async () => {
    const { card, resize, all } = await mount(800, { day_tap_action: { action: 'add-event' } });
    const date = all('.day-opens-apart').find((each) => text(each).includes('22'))!;
    const name = date.getAttribute('aria-label');
    date.focus();
    for (const width of [1250, 800, 520]) {
      await resize(width);
      const active = card.shadowRoot!.activeElement!;
      expect(active.className, `${width}px`).toContain('day-opens-apart');
      expect(active.getAttribute('aria-label')).toBe(name);
    }
  });

  it('open the list in their place on the day being read, where it shows fewer', async () => {
    const { card, resize, all } = await mount(800, {
      agenda: {
        mode: 'day_cards',
        day_cards: { arrange: 'two_rows', min_days_to_show: 7 },
        list: { days_to_show: 2 },
      },
    });
    all('.event-interactive')
      .find((event) => text(event).includes('Swim 23'))!
      .focus();
    await resize(480);
    expect(all('.column-grid')).toHaveLength(0);
    expect(text(all('.day-table .day')[0])).toBe('23');
    expect(text(card.shadowRoot!.activeElement as HTMLElement)).toContain('Swim 23');
  });

  /** A card of a calendar no other card had, whose pages are none of them held yet. */
  const fresh = (name: string) => ({
    profiles: [{ id: name, name, calendars: [`calendar.anna_${name}`] }],
  });

  it('take a place back only where nobody has put focus since', async () => {
    const outside = document.createElement('button');
    for (const where of ['nowhere', 'in the card', 'outside']) {
      const { card, resize, all } = await mount(800, fresh(where.replace(/ /g, '_')));
      document.body.appendChild(outside);
      all('.day-add-button')[6].focus();
      const name = card.shadowRoot!.activeElement!.getAttribute('aria-label');
      // The page of the last day is long in coming.
      let answer = () => {};
      const { callApi } = card.hass;
      const wait = new Promise<void>((resolve) => (answer = resolve));
      card.hass.callApi = ((...args: Parameters<typeof callApi>) =>
        wait.then(() => callApi(...args))) as typeof callApi;
      await resize(520);
      const chosen = where === 'outside' ? outside : all('.mode-button')[0];
      expect(all('.content-container.page-pending'), where).toHaveLength(1);
      if (where !== 'nowhere') chosen.focus();
      answer();
      await resize(520);
      const active = card.shadowRoot!.activeElement ?? document.activeElement;
      if (where === 'nowhere') expect(active!.getAttribute('aria-label')).toBe(name);
      else expect(active, where).toBe(chosen);
      card.remove();
    }
  });

  it('keep the event with focus in view as the lanes’ names move over them', async () => {
    const box = (top: number, bottom: number) =>
      ({ top, bottom, left: 0, right: 380, width: 380, height: bottom - top }) as DOMRect;
    // The names take rows of their own, which puts the event further down than the area shows.
    for (const [focused, at, scrolled] of [
      [true, 340, 70],
      [false, 340, 0],
      [true, 440, 0],
    ] as const) {
      const { card, resize, all } = await mount(530, { height: '300px' });
      const area = all('.content-container')[0];
      const over = () => all('.names-over').length > 0;
      const event = all('.event-interactive')[0];
      area.getBoundingClientRect = () => box(100, 400);
      event.getBoundingClientRect = () => {
        const top = at + (over() ? 90 : 0) - area.scrollTop;
        return box(top, top + 40);
      };
      Object.defineProperty(area, 'scrollHeight', { configurable: true, value: 900 });
      Object.defineProperty(area, 'clientHeight', { configurable: true, value: 300 });
      if (focused) event.focus();
      await resize(387);
      expect(over()).toBe(true);
      if (focused) expect(card.shadowRoot!.activeElement).toBe(event);
      expect(area.scrollTop, `${focused} from ${at}`).toBe(scrolled);
      card.remove();
    }
  });

  it('take no press on the days left while another page is loading', async () => {
    const { card, resize, all } = await mount(800, fresh('late'));
    const opened: string[] = [];
    card.addEventListener('show-dialog', (ev) =>
      opened.push((ev as CustomEvent<{ dialogTag: string }>).detail.dialogTag),
    );
    const press = (target: HTMLElement, detail = 1) => {
      for (const type of ['pointerdown', 'pointerup'])
        target.dispatchEvent(
          new PointerEvent(type, {
            bubbles: true,
            composed: true,
            cancelable: true,
            pointerId: 1,
            isPrimary: true,
            button: 0,
          }),
        );
      target.dispatchEvent(
        new MouseEvent('click', { bubbles: true, composed: true, cancelable: true, detail }),
      );
    };
    const key = (target: HTMLElement, name: string) => {
      const ev = new KeyboardEvent('keydown', {
        key: name,
        bubbles: true,
        composed: true,
        cancelable: true,
      });
      target.dispatchEvent(ev);
      return ev.defaultPrevented;
    };
    const event = () => all('.event-interactive')[0];
    press(event());
    await vi.waitFor(() => expect(opened).toHaveLength(1));
    document.querySelectorAll('[role="dialog"], dialog').forEach((each) => each.remove());

    all('.day-add-button')[6].focus();
    const name = card.shadowRoot!.activeElement!.getAttribute('aria-label');
    let answer = () => {};
    const { callApi } = card.hass;
    const wait = new Promise<void>((resolve) => (answer = resolve));
    card.hass.callApi = ((...args: Parameters<typeof callApi>) =>
      wait.then(() => callApi(...args))) as typeof callApi;
    await resize(520);
    expect(all('.content-container.page-pending')).toHaveLength(1);
    press(event());
    press(event(), 0);
    expect(key(event(), 'Enter')).toBe(true);
    expect(key(event(), 'ArrowRight')).toBe(false);
    await vi.advanceTimersByTimeAsync(500);
    expect(opened).toHaveLength(1);
    // A date that goes with the days is no place to keep focus on.
    all('.day-add-button')[1].focus();

    answer();
    await resize(520);
    expect(card.shadowRoot!.activeElement!.getAttribute('aria-label')).toBe(name);
    press(all('.day-add-button')[0]);
    await vi.advanceTimersByTimeAsync(500);
    expect(all('.grid-container')).toHaveLength(1);
  });

  it('keep the first one’s elements as an event brings a second', async () => {
    const { card, all, rows } = await mount(800, { show_empty_days: false, days_to_show: 7 });
    // Two days hold events, four fit side by side.
    expect(rows()).toEqual(['18 23']);
    const event = all('.event-interactive')[1];
    event.focus();
    const { callApi } = card.hass;
    let more = true;
    card.hass.callApi = (async (_method: string, path: string) => [
      ...((await callApi('GET', path)) as unknown[]),
      ...(more && path.includes('ben')
        ? [19, 20, 24].map((day) => ({
            summary: `Run ${day}`,
            start: { dateTime: `2026-11-${day}T12:00:00Z` },
            end: { dateTime: `2026-11-${day}T13:00:00Z` },
          }))
        : []),
    ]) as unknown as typeof callApi;
    const grid = all('.column-grid')[0];
    await card.updateEvents(true);
    await card.updateComplete;
    expect(rows()).toEqual(['18 19 20 23', '24']);
    expect(all('.column-grid')[0]).toBe(grid);
    more = false;
    await card.updateEvents(true);
    await card.updateComplete;
    expect(rows()).toEqual(['18 23']);
    expect(all('.column-grid')[0]).toBe(grid);
  });

  it('count their weeks as one run of days', async () => {
    // November 23, a Monday, is the second row's second day.
    const weeks = (all: (selector: string) => HTMLElement[]) =>
      all('.column-grid').map((row) =>
        [...row.querySelectorAll<HTMLElement>('.column-week-number')]
          .filter((week) => week.style.visibility !== 'hidden')
          .map((week) => text(week))
          .join(' '),
      );
    const options = {
      show_week_numbers: 'iso',
      show_current_week_number: true,
      week_separator_width: '3px',
      week_separator_color: 'red',
    };
    const shown = await mount(800, options);
    expect(weeks(shown.all)).toEqual(['47', '48']);
    const line = (all: (selector: string) => HTMLElement[]) =>
      all('.column-grid')[1].style.getPropertyValue('--calendar-card-day-rows-rule');
    expect(line(shown.all)).toBe('');
    shown.card.remove();
    const hidden = await mount(800, {
      ...options,
      show_current_week_number: false,
      first_day_of_week: 'sunday',
    });
    // From Sunday the week starts with the second row: its number and its rule are there.
    expect(weeks(hidden.all)).toEqual(['', '48']);
    expect(line(hidden.all)).toBe('max(2px, 3px) solid red');
  });

  it('are one in a slot with rows of its own', async () => {
    const { rows } = await mount(800, { grid_options: { rows: 8 } }, 'grid');
    expect(rows()).toHaveLength(1);
  });
});

describe('the field', () => {
  it('counts the days cramp holds, and no second row in a slot of rows', () => {
    const cramp = configOf({ min_days_to_show: 5, min_days_fallback: 'cramp' });
    expect(ViewConfig.fitAtWidth(cramp, 'column', 360)).toEqual({ kind: 'narrower', days: 5 });
    const table = (rest: object) => {
      const config = configOf({}, rest);
      return widthTableRows({ config, view: 'column', language: 'en' } as unknown as SchemaCtx);
    };
    const says = (rest: object) => table(rest).some(({ layout }) => layout.includes('two rows'));
    expect(says({})).toBe(true);
    expect(says({ grid_options: { rows: 'auto' } })).toBe(true);
    expect(says({ grid_options: { rows: 8 } })).toBe(false);
  });

  const ROWS = 'layout:column.arrange';
  const dayCards = (editor: Parameters<typeof lastConfig>[0]) =>
    (lastConfig(editor)?.agenda as { day_cards?: Record<string, unknown> } | undefined)?.day_cards;

  it('writes two rows, and nothing for one', async () => {
    const editor = await mountEditor({
      type: 'custom:calendar-card-pro',
      config_version: 8,
      card_height: 'auto',
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
      agenda: { mode: 'day_cards' },
      days_to_show: 7,
    });
    await editLayout(editor, 'column');
    await openPageOf(editor, ROWS);
    expect(valueOf(editor, ROWS)).toBe('strip');
    await changeField(editor, ROWS, 'two_rows');
    expect(dayCards(editor)).toEqual({ arrange: 'two_rows' });
    expect(editor.shadowRoot!.textContent).toContain('7 days in two rows');
    await changeField(editor, 'layout:column.min_day_width', 160);
    await changeField(editor, ROWS, 'strip');
    expect(dayCards(editor)).toEqual({ min_day_width: 160 });
  });

  it('has the widths follow a phone folded and opened, until the editor closes', async () => {
    const window_ = (width: number, height: number) => {
      vi.stubGlobal('innerWidth', width);
      vi.stubGlobal('outerWidth', width);
      vi.stubGlobal('outerHeight', height);
      vi.stubGlobal('screen', { width: 466, height: 678 });
      window.dispatchEvent(new Event('resize'));
    };
    window_(951, 669);
    // Ten rows unfolded beside other layouts, which leave its days one row, and as tall as its days on
    // a phone.
    const editor = await mountEditor({
      type: 'custom:calendar-card-pro',
      config_version: 8,
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
      toolbar: { show: true, view_switcher: true },
      agenda: { mode: 'day_cards', day_cards: { arrange: 'two_rows' } },
      days_to_show: 7,
    });
    await editLayout(editor, 'column');
    await openPageOf(editor, ROWS);
    const says = async (width: number, height: number) => {
      window_(width, height);
      await editor.updateComplete;
      return editor.shadowRoot!.textContent!.includes('7 days in two rows');
    };
    expect([await says(951, 669), await says(466, 678), await says(951, 669)]).toEqual([
      false,
      true,
      false,
    ]);
    const updates = vi.spyOn(editor, 'requestUpdate');
    editor.remove();
    updates.mockClear();
    window_(466, 678);
    expect(updates).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
