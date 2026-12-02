/**
 * What a folded setting says it uses while nothing names a value for it (backlog item 307): the
 * value column is never empty where the editor can name what applies. One rule: a setting that
 * follows another one says so, "Same as Weekday Color"; any other setting names what it does,
 * "No Limit", "None", "Theme Default".
 *
 * No DOM and no Lit here, so the tests can call it directly.
 */

import { type FieldId, parseFieldId } from './field-index';
import type { EditorWorkspace } from './workspace';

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
  month_separator_label_color: 'month_separator_color',
  week_separator_color: 'week_number_background_color',
};

/**
 * The progress bar's width while Progress Bar Width is unset, in the layouts where one width
 * always applies: 80% on the row of its own Columns gives it, all of a Grid block. In List it is
 * 60px beside the time and 80% on a row of its own under Time Position's title placement, so it
 * depends on that, as it does in Layout Defaults.
 */
const PROGRESS_BAR_WIDTH: Partial<Record<EditorWorkspace, string>> = {
  column: '80%',
  grid: '100%',
};

/**
 * The words for a setting whose value is unset, or `undefined` where the field's own value words
 * are the answer.
 *
 * @param id - The field
 * @param t - The editor's strings
 * @param label - Names a card setting by its option name: "Weekday Color"
 * @param tile - Whether today's date is drawn as a tile, whose digits take the tile's own ink
 * @param workspace - The layout whose page draws the setting, where its value depends on it
 * @returns The words
 */
export function unsetWord(
  id: FieldId,
  t: Translate,
  label: (name: string) => string,
  tile = false,
  workspace?: EditorWorkspace,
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
        return t('value.none');
      // The entry's calendar's own lane.
      case 'lane':
        return t('value.own_lane');
      // An icon label without a color of its own is drawn in the text around it.
      case 'label_icon_color':
        return t('value.text_color');
      default:
        return undefined;
    }
  }
  // The weather's text colors, unset: the date's weather in the primary text color, an event's in
  // the secondary, as the stylesheet falls back to.
  if (id === 'weather:weather.date.color') return t('color.theme.primary_text');
  if (id === 'weather:weather.event.color') return t('color.theme.secondary_text');
  switch (name) {
    case 'title_font_size':
    case 'title_color':
      return t('value.theme_default');
    // Left empty, an event kept from two or more calendars keeps the first one's color.
    case 'duplicate_accent_color':
      return t('value.first_calendar_color');
    // Unset, the bar takes its place's width; see PROGRESS_BAR_WIDTH.
    case 'progress_bar_width':
      return (
        (workspace && PROGRESS_BAR_WIDTH[workspace]) ??
        t('value.depends_on', { label: label('time_position') })
      );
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
    default:
      return undefined;
  }
}
