/**
 * What a folded setting says it uses while nothing names a value for it (backlog item 307): the
 * value column is never empty where the editor can name what applies. One rule: a setting that
 * follows another one says so, "Same as Weekday Color"; any other setting names what it does,
 * "No Limit", "None", "Theme Default".
 *
 * No DOM and no Lit here, so the tests can call it directly.
 */

import { type FieldId, parseFieldId } from './field-index';
import { type EditorWorkspace, viewForWorkspace } from './workspace';
import type * as Types from '../../config/types';
import * as ViewConfig from '../../config/view';
import { isAccentTextSentinel } from '../../utils/entity-colors';

/** Resolves one of the editor's own strings by its literal key, with its values. */
export type Translate = (key: string, values?: Readonly<Record<string, string>>) => string;

/** The setting each setting that follows another follows, by name. */
export const FOLLOWS: Readonly<Record<string, string>> = {
  weekend_weekday_color: 'weekday_color',
  weekend_day_color: 'day_color',
  weekend_month_color: 'month_color',
  today_weekday_color: 'weekday_color',
  today_day_color: 'day_color',
  today_month_color: 'month_color',
  week_separator_color: 'week_number_background_color',
};

/**
 * The progress bar's width while Progress Bar Width is unset, in the layouts where one width
 * always applies: 80% on the row of its own Columns gives it, all of a Grid block.
 */
const PROGRESS_BAR_WIDTH: Partial<Record<EditorWorkspace, string>> = {
  column: '80%',
  grid: '100%',
};

/**
 * What the width depends on everywhere else, by the string that names it. In List it is 60px
 * beside the time and 80% on a row of its own, which Time Position's title placement gives it.
 * Layout Defaults reaches every layout that draws the bar, so there it depends on the layout.
 */
const PROGRESS_BAR_DEPENDS_ON: Partial<Record<EditorWorkspace, string>> = {
  list: 'time_position',
};

/** Where a setting is drawn: the layout whose page draws it, and that scope's configuration. */
export interface UnsetScope {
  readonly workspace?: EditorWorkspace;
  /** The configuration resolved for the scope, each layout's defaults included. */
  readonly config?: Readonly<Types.Config>;
}

/**
 * The words for a setting whose value is unset, or `undefined` where the field's own value words
 * are the answer.
 *
 * @param id - The field
 * @param t - The editor's strings
 * @param label - Names a card setting by its option name: "Weekday Color"
 * @param tile - Whether today's date is drawn as a tile, whose digits take the tile's own ink
 * @param where - The scope that draws the setting, where its value depends on it
 * @returns The words
 */
export function unsetWord(
  id: FieldId,
  t: Translate,
  label: (name: string) => string,
  tile = false,
  where: UnsetScope = {},
): string | undefined {
  const { scope, name } = parseFieldId(id);
  if (name === 'today_day_color' && tile) return t('value.tile_ink');
  // The pill is today's tile until it is given colors of its own; without a tile it is still a
  // wash of the indicator color. Its number is a deeper shade of its background, or the text
  // color behind a strong one, which these words cannot see, so they name what decides it.
  if (name === 'week_number_background_color') {
    return tile
      ? t('value.tile_ink')
      : t('value.depends_on', { label: label('today_indicator_color') });
  }
  if (name === 'week_number_color') {
    return t('value.depends_on', { label: label('week_number_background_color') });
  }
  const follows = FOLLOWS[name];
  if (follows !== undefined) return t('value.same_as', { label: label(follows) });
  if (scope === 'calendar') {
    switch (name) {
      case 'color':
      case 'text_scale':
      // Left empty, the card's limit applies.
      case 'compact_events_to_show':
      case 'countdown_max_days':
        return t('value.follow_card');
      case 'allday_expires_at':
        return t('value.end_of_day');
      // Unset, the hours run from or to midnight: no limit on that side.
      case 'starts_after':
      case 'starts_before':
        return t('value.no_limit');
      // The marker the location row draws while the calendar names no icon of its own.
      case 'location_icon':
        return t('value.map_marker');
      // A picture as tall as the text beside it.
      case 'label_image_size':
        return t('value.text_height');
      case 'allowlist':
      case 'blocklist':
      case 'replace_pattern':
      case 'replace_with':
      case 'year_pattern':
        return t('value.none');
      // An icon label without a color of its own is drawn in the text around it, and in a lane's
      // header in the lane's color, which is the calendar's.
      case 'label_icon_color':
        return t('value.text_or_calendar_color');
      default:
        return undefined;
    }
  }
  // The weather's text colors, unset: the date's weather in the primary text color, as the
  // stylesheet falls back to. An event's is the secondary text color, except where the scope's
  // Event Color is the calendar's, as Grid's is by default: the weather beside an event then takes
  // the calendar's color as well (`accentTextProperties`).
  if (id === 'weather:weather.date.color') return t('color.theme.primary_text');
  if (id === 'weather:weather.event.color') {
    return isAccentTextSentinel(where.config?.event_color)
      ? t('color.calendar_color')
      : t('color.theme.secondary_text');
  }
  switch (name) {
    // What Agenda's lists give it (`ViewConfig.MONTH_MARK`), the only ones that draw a month's name.
    case 'month_separator_label_color':
      return t('color.theme.secondary_text');
    case 'title_font_size':
    case 'title_color':
      return t('value.theme_default');
    // `now-next.ts` › `renderNowNext`.
    case 'now_next_font_size':
      return `1.5 × ${label('event_font_size')}`;
    // Left empty, an event kept from two or more calendars keeps the first one's color.
    case 'duplicate_accent_color':
      return t('value.first_calendar_color');
    // Unset, the bar takes its place's width; see PROGRESS_BAR_WIDTH.
    case 'progress_bar_width': {
      const fixed = where.workspace && PROGRESS_BAR_WIDTH[where.workspace];
      if (fixed) return fixed;
      const on = where.workspace && PROGRESS_BAR_DEPENDS_ON[where.workspace];
      return t('value.depends_on', { label: on ? label(on) : t('layouts.layout') });
    }
    case 'weekend_background_color':
      return t('value.none');
    case 'column_width':
      return ViewConfig.COLUMN_LIST_WIDTH;
    // Month's narrow form follows the card's Card Height and its cap, and so does a compact List.
    case 'narrow_card_height':
    case 'compact_card_height':
      return t('value.same_as', { label: t('height_mode') });
    case 'narrow_card_max_height':
    case 'compact_card_max_height':
      return t('value.same_as', { label: t('maximum_height') });
    case 'compact_events_to_show':
    case 'compact_days_to_show':
    case 'countdown_max_days':
      return t('value.no_limit');
    case 'skip_first_events':
      return t('value.none');
    // Return After: without minutes, nothing returns.
    case 'minutes':
      return t('summary.off');
    case 'sidebar_width':
      return t('todos.sidebar.option.auto.label');
    // The sidebar's sizes, left empty, are the density's (backlog item 605).
    case 'sidebar_list_name_font_size':
    case 'sidebar_todo_font_size':
    case 'sidebar_secondary_font_size':
    case 'sidebar_row_height':
      return t('value.depends_on', { label: label('todos.sidebar_density') });
    case 'sidebar_list_name_color':
      return t('value.list_color');
    case 'sidebar_todo_color':
      return t('color.theme.primary_text');
    case 'sidebar_secondary_color':
      return t('color.theme.secondary_text');
    // Unset, a layout drawing lanes as columns or rows rules its days quietly and any other
    // draws no rule (`ViewConfig.daySeparatorRule`); Layout Defaults reaches both.
    case 'day_separator_width': {
      const view = where.workspace === undefined ? undefined : viewForWorkspace(where.workspace);
      if (view === undefined) return t('value.none_or_lane_day_rule');
      return where.config?.lanes === true && ViewConfig.VIEW_SCOPE.lane_separator_width.has(view)
        ? t('value.lane_day_rule')
        : t('value.none');
    }
    default:
      return undefined;
  }
}
