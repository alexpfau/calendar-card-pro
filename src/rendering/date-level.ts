/**
 * Where a day's date stands at the top of the rows it heads: its weekday level with the title of the
 * first event beside it, so that both are read as one line. List, its lanes and Column List all take it
 * from here, whether by `date_vertical_alignment: top` or because their dates always stand there.
 */

import { css } from 'lit';

/**
 * What the date keeps above it. A title's middle stands 0.7 of its size under the room its event keeps at
 * the top: its line is 1.2 of it, and the 0.07 to 0.2 above that are the event's own
 * (`.event-content` in `styles.ts`). The weekday, whose line is as tall as its text, has its middle there.
 * Never less than the pixel a table's cell keeps by itself, where a weekday is larger than that room.
 */
export const DATE_LEVEL = css`max(
  1px,
  calc(
    var(--calendar-card-event-spacing) + 0.7 * var(--calendar-card-font-size-event) - 0.5 *
      var(--calendar-card-font-size-weekday)
  )
)`;
