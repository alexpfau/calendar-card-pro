/**
 * Where a day's date stands at the top of the rows it heads: its weekday level with the title of the
 * first event beside it, so that both are read as one line. List, its lanes and Column List all take it
 * from here, whether by `date_vertical_alignment: top` or because their dates always stand there.
 */

import { css } from 'lit';

import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';

/** What the date keeps above it, for the stylesheet and for what counts a column's height. */
export const DATE_LEVEL = css`var(--calendar-card-date-level)`;

/** Text is drawn larger than asked on a phone set so, and a length is not (`utils/text-zoom.ts`). */
const ZOOM = 'var(--calendar-card-text-zoom, 1)';

/**
 * The levels, worked out here because a font size need not be a length (`large`, `150%`) and is one only
 * once it is scaled.
 *
 * A title's middle stands 0.7 of its size under the room its event keeps at the top: its line is 1.2 of
 * it, and the 0.07 to 0.2 above that are the event's own (`.event-content` in `styles.ts`). The weekday,
 * whose line is as tall as its text, has its middle there. Never less than the pixel a table's cell keeps
 * by itself, where a weekday is larger than that room.
 *
 * A Summary's number stands in the middle of its first line, which is as tall as a snippet and starts as
 * far down. A number taller than that starts higher, as far as there is room.
 *
 * @param config - Configuration, resolved for the view being drawn
 * @returns The custom properties, none where no date stands at the top
 */
export function dateLevels(config: Types.Config): Record<string, string> {
  if (config.date_vertical_alignment !== 'top' && !ViewConfig.isColumnList(config)) return {};
  const spacing = ViewConfig.scaleLength(config.event_spacing, 1);
  if (ViewConfig.summaryLines(config) !== undefined) {
    const line = `max(26px, ${ViewConfig.scaleFontSize(config.event_font_size, 1.2)} * ${ZOOM} + 6px)`;
    const day = `${ViewConfig.scaleFontSize(config.day_font_size, 1)} * ${ZOOM}`;
    return {
      '--calendar-card-summary-date-line': line,
      '--calendar-card-summary-date-level': `max(1px, ${spacing} - max(0px, (${day} - ${line}) / 2))`,
    };
  }
  const title = ViewConfig.scaleFontSize(config.event_font_size, 0.7);
  const weekday = ViewConfig.scaleFontSize(config.weekday_font_size, 0.5);
  return {
    '--calendar-card-date-level': `max(1px, ${spacing} + (${title} - ${weekday}) * ${ZOOM})`,
  };
}
