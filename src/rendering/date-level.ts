/**
 * Where a day's date stands at the top of the rows it heads: its weekday level with the title of the
 * first event beside it, so that both are read as one line. List, its lanes and Column List all take it
 * from here, whether by `date_vertical_alignment: top` or because their dates always stand there.
 *
 * The room over the date is a box of its own, with a part in the cell's font, one in the event's and one
 * in the weekday's: a font size need not be a length (`large`, `150%`), and one in a variable is known to the
 * browser alone (`.date-level` in `styles/list.ts`). What counts a column's height reads that box.
 */

import { type TemplateResult, html, nothing } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';

import * as Leaves from './leaves';
import * as TextScale from './text-scale';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';

/**
 * The room over a List day's date.
 *
 * @param config - Configuration, resolved for List
 * @param timestamp - The day
 * @param scale - The scale the row that begins the day here is drawn at, its calendar's or its list's
 * @returns The box, or nothing in a List whose dates never stand at the top and in a Summary
 */
export function renderDateLevel(
  config: Types.Config,
  timestamp: number,
  scale: number,
): TemplateResult | typeof nothing {
  const asked = config.date_vertical_alignment === 'top' || ViewConfig.isColumnList(config);
  if (!asked || ViewConfig.summaryLines(config) !== undefined) return nothing;
  const { isToday, isPast } = Leaves.classifyDay(timestamp);
  // A day drawn at a scale of its own has a weekday of its own size.
  const own = Leaves.dateScale(config, isToday, isPast);
  const event = '--calendar-card-font-size-event';
  const sizes = {
    [event]: TextScale.textScaleProperties(config, scale)[event],
    '--calendar-card-font-size-weekday':
      own === 1 ? undefined : Leaves.scaleDateSize(config.weekday_font_size, own),
  };
  const style = Object.values(sizes).some(Boolean) ? styleMap(sizes) : nothing;
  // prettier-ignore
  return html`<div class="date-level" style=${style}><div></div></div>`;
}
