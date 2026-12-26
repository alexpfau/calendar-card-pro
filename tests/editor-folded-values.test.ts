/**
 * Every folded setting row names the value that applies (backlog item 307). A setting folds only
 * at its default, and a default left unset, because the setting follows another one or because
 * nothing is the answer, drew an empty value column: "Today's Weekday Color" said nothing where
 * "Weekday Color" beside it said "Primary Text". `unset.ts` holds the one rule.
 *
 * Walks every page in every scope and every calendar entry's page, on a card that stores nothing
 * but its calendars, so every row is at its default and folded.
 */
import { describe, expect, it } from 'vitest';

import {
  editLayout,
  fakeHass,
  goEntry,
  goOverview,
  goPage,
  keysOf,
  mountEditor,
} from './helpers/editor-host';
import type * as Types from '../src/config/types';
import { topicsFor } from '../src/rendering/editor/pages';
import { FOLLOWS, unsetWord } from '../src/rendering/editor/unset';
import { WORKSPACES, scopeOf } from '../src/rendering/editor/workspace';

/** A Home Assistant that names its own actions, as the real one does: "Nothing" for `none`. */
const HASS = fakeHass({
  localize: (key: string) =>
    key.startsWith('ui.panel.lovelace.editor.action-editor.actions.')
      ? key.slice(key.lastIndexOf('.') + 1)
      : key,
});

/**
 * The folded rows on the open page whose value column is empty.
 *
 * @param root - The editor's shadow root
 * @param where - The page and scope, for the report
 * @returns The rows, as "where id"
 */
function emptyRows(root: ShadowRoot, where: string): string[] {
  return [...root.querySelectorAll('.setting-head.folds')]
    .filter((head) => !head.querySelector('.setting-value')?.textContent?.trim())
    .map((head) => `${where} ${head.parentElement?.getAttribute('data-setting')}`);
}

describe('a folded value', () => {
  /**
   * The value column of a folded row on the open page.
   *
   * @param root - The editor's shadow root
   * @param id - Field id
   * @returns The words, or undefined where the row draws none
   */
  const folded = (root: ShadowRoot, id: string): string | undefined =>
    root
      .querySelector(`[data-setting="${id}"] > .setting-head.folds .setting-value`)
      ?.textContent?.trim();

  it('carries the unit its control shows, and names a transparent color as none', async () => {
    const editor = await mountEditor(
      { type: 'custom:calendar-card-pro', config_version: 5, entities: ['calendar.anna'] },
      { hass: HASS },
    );
    const root = editor.shadowRoot!;
    await goPage(editor, 'taps_refresh');
    expect(folded(root, 'actions:refresh_interval')).toBe('30 min');
    await goPage(editor, 'which_events');
    expect(folded(root, 'events:past_event_opacity')).toBe('60%');
    await editLayout(editor, 'grid');
    await goPage(editor, 'size_spacing');
    expect(folded(root, 'layout:time_grid.min_day_width')).toBe('100px');
    await editLayout(editor, 'month');
    await goPage(editor, 'day_header');
    expect(folded(root, 'layout:month.today_background_color')).toBe('None');
  });

  it('names what a gated setting uses, as its page draws it', async () => {
    const editor = await mountEditor(
      {
        type: 'custom:calendar-card-pro',
        // A calendar's own icon label: an older card's lone one becomes the profile's avatar
        // (backlog item 845).
        config_version: 7,
        profiles: [
          {
            id: 'anna',
            calendars: [{ entity: 'calendar.anna', label: 'mdi:home-heart', show_avatar: false }],
          },
        ],
        filter_duplicates: true,
        show_progress_bar: true,
        weather_entity: 'weather.home',
        list: { weather: { position: 'both' } },
        column: { weather: { position: 'both' } },
        time_grid: { weather: { position: 'both' } },
      },
      { hass: HASS },
    );
    const root = editor.shadowRoot!;
    await editLayout(editor, 'list');
    await goPage(editor, 'which_events');
    expect(folded(root, 'content:duplicate_accent_color')).toBe("First Calendar's Color");
    await goPage(editor, 'events');
    expect(folded(root, 'events:progress_bar_width')).toBe('Depends on Time Position');
    await goPage(editor, 'weather');
    expect(folded(root, 'weather:weather.date.color')).toBe('Primary Text');
    expect(folded(root, 'weather:weather.event.color')).toBe('Secondary Text');
    // Columns always draws the bar on a row of its own.
    await editLayout(editor, 'column');
    await goPage(editor, 'events');
    expect(folded(root, 'events:progress_bar_width')).toBe('80%');
    await goPage(editor, 'weather');
    expect(folded(root, 'weather:weather.event.color')).toBe('Secondary Text');
    // Grid's Event Color is the calendar's by default, and the weather beside an event takes it.
    await editLayout(editor, 'grid');
    await goPage(editor, 'weather');
    expect(folded(root, 'weather:weather.event.color')).toBe('Calendar Color');
    // Layout Defaults reaches List, Columns and Grid, whose bars differ.
    await editLayout(editor, 'shared');
    await goPage(editor, 'events');
    expect(folded(root, 'events:progress_bar_width')).toBe('Depends on Layout');
    await goEntry(editor, keysOf(editor, 'entry')[0]);
    expect(folded(root, 'calendar:label_icon_color')).toBe(
      'Text Color, or Calendar Color in Lanes',
    );
  });
});

/**
 * Every page in every scope and every calendar entry's page, on the card `config` describes.
 *
 * @param config - The card
 * @returns How many folded rows the walk saw, and those whose value column is empty
 */
async function walk(config: Record<string, unknown>): Promise<{ folded: number; empty: string[] }> {
  const editor = await mountEditor(config, { hass: HASS });
  const root = editor.shadowRoot!;
  const empty: string[] = [];
  let folded = 0;
  for (const scope of WORKSPACES) {
    await editLayout(editor, scope);
    await goOverview(editor);
    // Whole Card's pages, and the topics the scope has (Layout Defaults has no Weather).
    const pages = [
      ...[...root.querySelectorAll('[data-focus^="nav:"]')].map((row) =>
        row.getAttribute('data-focus')!.slice('nav:'.length),
      ),
      ...topicsFor(scopeOf(scope)).map((page) => page.id),
    ];
    for (const page of pages) {
      await goPage(editor, page);
      folded += root.querySelectorAll('.setting-head.folds').length;
      empty.push(...emptyRows(root, `${scope}/${page}`));
    }
  }
  for (const key of keysOf(editor, 'entry')) {
    await goEntry(editor, key);
    folded += root.querySelectorAll('.setting-head.folds').length;
    empty.push(...emptyRows(root, `entry ${key}`));
  }
  // Each to-do list's page, opened from its row on the overview.
  await goOverview(editor);
  const lists = root.querySelectorAll('[data-focus^="todo-row:"]').length;
  for (let index = 0; index < lists; index += 1) {
    await goOverview(editor);
    root.querySelector<HTMLElement>(`[data-focus="todo-row:${index}"]`)!.click();
    await editor.updateComplete;
    folded += root.querySelectorAll('.setting-head.folds').length;
    empty.push(...emptyRows(root, `todo list ${index}`));
  }
  return { folded, empty };
}

describe('folded rows', () => {
  it('name the value that applies on every page, in every scope, and on every entry', async () => {
    const { folded, empty } = await walk({
      type: 'custom:calendar-card-pro',
      config_version: 5,
      entities: ['calendar.anna', 'calendar.ben', 'calendar.anna'],
      // On, so what a countdown does is drawn, on the card's pages and each calendar's.
      show_countdown: true,
    });
    // The walk saw rows to judge: an empty list from no rows proves nothing.
    expect(folded).toBeGreaterThan(200);
    expect(empty).toEqual([]);
  });

  it('name it as well on a card that opens the gates most settings sit behind (backlog item 593)', async () => {
    // A card storing only its calendars keeps a setting behind a gate unbuilt, so the walk above
    // never folds it. This one opens what most gates ask for: duplicates filtered; countdowns,
    // progress bars, locations, descriptions and empty days shown; week numbers and separators;
    // a toolbar with its controls; a compact limit and a tap action; lanes in List and Columns;
    // weather beside dates and events in every layout; and calendars labeled with an icon, a
    // picture and text.
    const weather = { weather: { position: 'both' } };
    const { folded, empty } = await walk({
      type: 'custom:calendar-card-pro',
      config_version: 6,
      entities: [
        { entity: 'calendar.anna', label: 'mdi:home-heart' },
        { entity: 'calendar.ben', label: '/local/ben.png' },
        { entity: 'calendar.cleo', label: 'C' },
      ],
      filter_duplicates: true,
      show_countdown: true,
      show_progress_bar: true,
      show_location: true,
      show_description: true,
      show_empty_days: true,
      show_week_numbers: 'iso',
      day_separator_width: '1px',
      week_separator_width: '1px',
      month_separator_width: '2px',
      compact_events_to_show: 3,
      tap_action: { action: 'expand' },
      toolbar: {
        show: true,
        navigation: true,
        search: true,
        view_switcher: true,
        legend: 'chips',
        add_event: true,
      },
      weather_entity: 'weather.home',
      list: { ...weather, lanes: true },
      column: { ...weather, lanes: true },
      time_grid: weather,
      month: { weather: { position: 'event' } },
      // And to-do lists: one in a calendar's lane, one labeled with an icon in a lane of its own.
      todo_lists: [
        { entity: 'todo.chores', link_calendar: 'calendar.anna' },
        { entity: 'todo.shopping', label: 'mdi:cart' },
      ],
    });
    expect(folded).toBeGreaterThan(200);
    expect(empty).toEqual([]);
  });

  it('say which setting one follows, and what today’s digits take on the tile', () => {
    const t = (key: string, values?: Readonly<Record<string, string>>): string =>
      `${key}${values ? JSON.stringify(values) : ''}`;
    const label = (name: string): string => `<${name}>`;
    expect(unsetWord('day_header:today_weekday_color', t, label)).toBe(
      'value.same_as{"label":"<weekday_color>"}',
    );
    expect(unsetWord('day_header:today_day_color', t, label, true)).toBe('value.tile_ink');
    expect(unsetWord('day_header:today_day_color', t, label, false)).toBe(
      'value.same_as{"label":"<day_color>"}',
    );
    // A calendar with no Location Icon of its own draws the map marker, as its helper says. The
    // walk above reaches it once the card's last scope shows locations, which Month does and
    // Grid did not.
    expect(unsetWord('calendar:location_icon', t, label)).toBe('value.map_marker');
    // What the settings behind a gate use while unset (backlog item 593).
    expect(unsetWord('calendar:label_icon_color', t, label)).toBe('value.text_or_calendar_color');
    expect(unsetWord('content:duplicate_accent_color', t, label)).toBe(
      'value.first_calendar_color',
    );
    expect(unsetWord('weather:weather.date.color', t, label)).toBe('color.theme.primary_text');
    expect(unsetWord('weather:weather.event.color', t, label)).toBe('color.theme.secondary_text');
    // Where the scope's Event Color is the calendar's, as Grid's is by default.
    expect(
      unsetWord('weather:weather.event.color', t, label, false, {
        config: { event_color: 'accent' } as Types.Config,
      }),
    ).toBe('color.calendar_color');
    // Month draws no progress bar (VIEW_SCOPE), so it is not asked.
    expect(
      (['shared', 'list', 'column', 'grid'] as const).map((workspace) =>
        unsetWord('events:progress_bar_width', t, label, false, { workspace }),
      ),
    ).toEqual([
      'value.depends_on{"label":"layouts.layout"}',
      'value.depends_on{"label":"<time_position>"}',
      '80%',
      '100%',
    ]);
    expect(unsetWord('separators:month_separator_label_color', t, label)).toBe(
      'value.same_as{"label":"<month_separator_color>"}',
    );
    // The week-number pill is today's tile until it has colors of its own, and the week
    // separator is the pill's background (backlog item 325).
    expect(unsetWord('day_header:week_number_background_color', t, label, true)).toBe(
      'value.tile_ink',
    );
    expect(unsetWord('day_header:week_number_background_color', t, label, false)).toBe(
      'value.depends_on{"label":"<today_indicator_color>"}',
    );
    for (const tile of [true, false]) {
      expect(unsetWord('day_header:week_number_color', t, label, tile)).toBe(
        'value.depends_on{"label":"<week_number_background_color>"}',
      );
    }
    expect(unsetWord('separators:week_separator_color', t, label)).toBe(
      'value.same_as{"label":"<week_number_background_color>"}',
    );
    // By value, so a setting that comes to follow the wrong one fails as surely as a lost one.
    expect(FOLLOWS).toEqual({
      weekend_weekday_color: 'weekday_color',
      weekend_day_color: 'day_color',
      weekend_month_color: 'month_color',
      today_weekday_color: 'weekday_color',
      today_day_color: 'day_color',
      today_month_color: 'month_color',
      month_separator_label_color: 'month_separator_color',
      week_separator_color: 'week_number_background_color',
    });
  });
});
