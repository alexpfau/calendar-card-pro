/**
 * Where a day's date stands at the top of the rows it heads: its weekday level with the title of the
 * first event beside it, so that both are read as one line. List, its lanes and Column List all take it
 * from here, whether by `date_vertical_alignment: top` or because their dates always stand there.
 *
 * The room over the date is a box of its own, whose two halves are set in the event's and the weekday's
 * font sizes: a font size need not be a length (`large`, `150%`), and one in a variable is known to the
 * browser alone (`.date-level` in `styles/list.ts`). What counts a column's height reads that box.
 */

import { type TemplateResult, html, nothing } from 'lit';
import { styleMap } from 'lit/directives/style-map.js';

import * as Leaves from './leaves';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';

/**
 * The room over a List day's date.
 *
 * @param config - Configuration, resolved for List
 * @param timestamp - The day
 * @returns The box, or nothing in a List whose dates never stand at the top and in a Summary
 */
export function renderDateLevel(
  config: Types.Config,
  timestamp: number,
): TemplateResult | typeof nothing {
  const asked = config.date_vertical_alignment === 'top' || ViewConfig.isColumnList(config);
  if (!asked || ViewConfig.summaryLines(config) !== undefined) return nothing;
  const { isToday, isPast } = Leaves.classifyDay(timestamp);
  // A day drawn at a scale of its own has a weekday of its own size.
  const scale = Leaves.dateScale(config, isToday, isPast);
  const weekday = scale !== 1 && Leaves.scaleDateSize(config.weekday_font_size, scale);
  return html`<div
    class="date-level"
    style=${weekday ? styleMap({ '--date-level-weekday': weekday }) : nothing}
  ></div>`;
}
