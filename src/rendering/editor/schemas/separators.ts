/**
 * Separator schema rows.
 */

import { blockScope, bool, color, text } from './common';
import * as Types from '../../../config/types';
import * as ViewConfig from '../../../config/view';
import * as Helpers from '../../../utils/helpers';
import type { HaFormSchema } from '../ha-form';
import type { SchemaCtx } from '../panels';
import { drawsLanes } from './layout';

const RULES = ['day', 'week', 'month'] as const;

/**
 * Builds the Separators panel schema: every rule dividing one day, week or month from the next,
 * and in Grid also the gutter those rules sit in and the rules running across the grid.
 *
 * The color and size of a month's name are built only while it or a week's dates are on, which they
 * style as well, as the date column's month size and color are only while the month is shown. Which layouts offer them is `VIEW_SCOPE`'s to say.
 *
 * @param view - View the card is configured to render
 * @param blockKey - Config key holding this view's override block, if it has one
 * @param weekDates - Whether the layout can write a week's dates, as Agenda can
 * @param named - Whether a month's name or a week's dates are drawn
 * @param lanes - Whether the layout draws lanes, which the line between two lanes parts
 * @returns The panel's schema
 */
const separatorsSchema = Helpers.memoizeLast(
  (
    view: Types.EffectiveView,
    blockKey: string | undefined,
    weekDates: boolean,
    named: boolean,
    lanes: boolean,
  ): HaFormSchema[] => {
    const boundaryRules = [
      ...RULES.flatMap((rule) => [
        text(`${rule}_separator_width`),
        color(`${rule}_separator_color`),
      ]),
      ...(weekDates ? [bool('week_separator_label')] : []),
      bool('month_separator_label'),
      ...(named
        ? [color('month_separator_label_color'), text('month_separator_label_font_size')]
        : []),
      // The line between two lanes, in the layouts that draw lanes as columns or rows
      // (`VIEW_SCOPE`), only while the layout draws them (gates.ts › lane_rules).
      ...(lanes ? [text('lane_separator_width'), color('lane_separator_color')] : []),
    ];

    if (view !== 'grid' || blockKey === undefined) return boundaryRules;

    return [
      // `day_spacing` stays at the top level of the form; `routeForKey` decides which block it
      // is written to. The hour and band keys are grid-only and are read from the block.
      text('day_spacing'),
      ...boundaryRules,
      blockScope(blockKey, [
        text('hour_line_width'),
        color('hour_line_color'),
        text('allday_band_line_width'),
        color('allday_band_line_color'),
      ]),
    ];
  },
);

/**
 * Builds the Separators panel schema.
 *
 * @param ctx - Schema context
 * @returns The panel's schema
 */
export function buildSeparatorsSchema(ctx: SchemaCtx): HaFormSchema[] {
  const block = ViewConfig.viewBlockFor(ctx.view);

  // Gated on the block owning the keys rather than on the view merely having one, the
  // same test these fields were gated on while they were in Layout.
  return separatorsSchema(
    ctx.view,
    block?.onlyKeys.includes('hour_line_width') === true ? block.blockKey : undefined,
    ctx.workspace !== 'shared' && ViewConfig.isBlockOnly('week_separator_label', ctx.view),
    ctx.config.month_separator_label === true ||
      (ctx.config as Types.AgendaOverrides).week_separator_label === true,
    drawsLanes(ctx),
  );
}
