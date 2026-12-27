/**
 * How much of a card a docked to-do sidebar leaves its calendar, and whether a layout keeps its form in
 * that: the rules of `todo-config.ts` asked of a layout's own fit.
 *
 * They read a configuration and a width alone, so the card, whose sidebar follows them as it is resized
 * and dragged, and the editor's table of common card widths give one answer.
 */

import * as TodoConfig from './todo-config';
import type * as Types from './types';
import * as ViewConfig from './view';
import { COLUMNS_LINE, columnsLimit } from '../utils/list-columns';
import { isWideAt } from '../utils/wide-line';

/** What a card says of its sidebar. */
type Sidebar = Pick<TodoConfig.TodoSetup, 'kind' | 'sidebar' | 'sidebarWidth'>;

/** The narrowest calendar a List has beside the sidebar. */
const LIST_LEAST = 400;

/**
 * The widest sidebar beside a layout: Day Cards and Grid keep their form next to it.
 *
 * @param view - The layout, or the To-dos view beside its rail
 * @param config - The configuration its widths are fitted against
 * @param cardPx - The card's width
 * @param margin - Pixels kept clear of the line where the layout gives way
 * @returns The width
 */
export const widestSidebar = (
  view: Types.EffectiveView | 'todos',
  config: Types.Config,
  cardPx: number,
  margin = 0,
): number =>
  TodoConfig.sidebarWidthLimit(
    cardPx,
    view,
    view === 'column' || view === 'grid'
      ? (calendarPx) => {
          const px = calendarPx - margin;
          const { view: drawn } = ViewConfig.resolveColumnFit(view, config, px, null);
          return (
            drawn === view && !ViewConfig.cramsBesideLists(view, config, px, { view, columns: 0 })
          );
        }
      : undefined,
  );

/**
 * The sidebar's width as its author set it, no wider than the layout allows. No choice a viewer made
 * enters it.
 *
 * @param sidebar - What the card says of its sidebar
 * @param view - The layout
 * @param config - The configuration its widths are fitted against
 * @param cardPx - The card's width
 * @returns The width, or undefined where nobody set one
 */
export const authoredWidth = (
  { sidebarWidth }: Sidebar,
  view: Types.EffectiveView | 'todos',
  config: Types.Config,
  cardPx: number,
): number | undefined =>
  // Clamping exactly to the fit boundary would leave no entry margin for a fresh dock.
  sidebarWidth === undefined
    ? undefined
    : Math.min(sidebarWidth, widestSidebar(view, config, cardPx, TodoConfig.DOCK_HYSTERESIS));

/**
 * Whether a layout keeps its form at a calendar column this wide (spec §6.2): a list's room, and for Day
 * Cards and Grid their own form, fitted at that width as the card fits its own. They may draw fewer days
 * there, as a narrower card does, but docking never sends either into its fallback: not to List, and
 * not into days that scroll sideways under `min_days_fallback: cramp`; one day of Grid keeps two of its
 * lanes in view and scrolls to the rest. A month keeps it at any width from the dock's, in the form the
 * column gives it: narrow beside the sidebar where a wide one would not fit there, wide again once `◧`
 * closes it (backlog item 607).
 *
 * @param view - The layout asked for, never a fallback the card is drawing: a Day Cards drawn as a list
 *   beside the sidebar would otherwise read as a list that fits there, and keep the sidebar that made it
 *   one
 * @param config - The configuration its widths are fitted against
 * @param calendarPx - The calendar column's width
 * @param fit - How the layout fits a width, by default as one first drawn there
 * @returns Whether it keeps its form
 */
export function keepsForm(
  view: Types.EffectiveView,
  config: Types.Config,
  calendarPx: number,
  fit = (px: number): ViewConfig.ColumnFit => ViewConfig.resolveColumnFit(view, config, px, null),
): boolean {
  if (view === 'list') return calendarPx >= LIST_LEAST;
  if (view === 'month') return true;
  // Keeping its form, a layout keeps a day at least (`resolveMinDaysToShow`). Crammed is asked
  // as `_swipe.swipeAvailable` asks it of the layout once drawn there.
  const docked = fit(calendarPx);
  return docked.view === view && !ViewConfig.cramsBesideLists(view, config, calendarPx, docked);
}

/**
 * Whether Day Cards or Grid keeps {@link TodoConfig.AUTO_DOCK_MIN_DAYS} days at a calendar column this
 * wide, or every day where it shows fewer: where the sidebar's `auto` opens it beside them
 * (`TodoConfig.sidebarOpens`). A layout that falls back or crams there keeps none.
 *
 * Fitted afresh, as a card first opened at that width fits, never with the margin the layout on screen
 * keeps: undocked, that layout holds more days than it would beside the sidebar, and its margin let a
 * second measurement at the same width open the sidebar the first kept closed. `sidebarOpens` holds the
 * line with the dock's own hysteresis instead.
 *
 * @param view - The layout
 * @param config - The configuration its widths are fitted against
 * @param calendarPx - The calendar column's width
 * @returns Whether it keeps that many days
 */
export function keepsDays(
  view: 'column' | 'grid',
  config: Types.Config,
  calendarPx: number,
): boolean {
  const fit = ViewConfig.resolveColumnFit(view, config, calendarPx, null);
  const least = Math.min(TodoConfig.AUTO_DOCK_MIN_DAYS, ViewConfig.layoutDays(config, view));
  // Crammed is asked afresh too: under `cramp` a fresh fit reports its floor, and asking with
  // that as the layout on screen would grant it the band a cramp already drawn keeps.
  return (
    fit.view === view &&
    fit.columns >= least &&
    !ViewConfig.cramsBesideLists(view, config, calendarPx, { view, columns: 0 }, true)
  );
}

/**
 * Whether columns keep their room beside the sidebar, or had none without it.
 *
 * @param cardPx - The card's width
 * @param calendarPx - The calendar's width beside the sidebar
 * @returns Whether they do
 */
export const keepsColumns = (cardPx: number, calendarPx: number): boolean =>
  !isWideAt(cardPx, false, COLUMNS_LINE) || isWideAt(calendarPx, false, COLUMNS_LINE);

/**
 * Whether a list keeps its columns beside the sidebar, which opens by itself only where it leaves them.
 *
 * @param columns - Whether the list may stand in more than one, viewers' choice counted
 * @param config - The card's configuration
 * @param cardPx - The card's width
 * @param calendarPx - The calendar's width beside the sidebar
 * @returns True where it has columns there, or none to lose
 */
export const keepsListColumns = (
  columns: boolean,
  config: Types.Config,
  cardPx: number,
  calendarPx: number,
): boolean =>
  !columns ||
  (ViewConfig.asksForLanes(config, 'list') &&
    ViewConfig.resolveViewOption(config, 'lanes', 'list')) ||
  keepsColumns(cardPx, calendarPx);

/**
 * From which card width a month opens the sidebar by itself: later where a list stands beside its weeks.
 *
 * @param withList - Whether one does
 * @returns The width
 */
export const monthOpensFrom = (withList: boolean): number => (withList ? 1200 : 1000);

/**
 * The width a layout has on a card first opened at a width, its sidebar docked and open or not as its
 * author set it: what each layout's own width rules then apply to.
 *
 * @param sidebar - What the card says of its sidebar
 * @param view - The layout
 * @param config - The card's configuration
 * @param cardPx - The card's width
 * @returns The calendar's width
 */
export function freshCalendarWidth(
  sidebar: TodoConfig.TodoSetup,
  view: Types.EffectiveView,
  config: Types.Config,
  cardPx: number,
): number {
  if (sidebar.kind !== 'mixed') return cardPx;
  const width = authoredWidth(sidebar, view, config, cardPx);
  const roomy = (calendarPx: number): boolean =>
    view === 'column' || view === 'grid'
      ? keepsDays(view, config, calendarPx)
      : view !== 'list' ||
        keepsListColumns((columnsLimit(config.list?.columns) ?? 1) > 1, config, cardPx, calendarPx);
  const isOpen =
    TodoConfig.dockFits(cardPx, (px) => keepsForm(view, config, px), false, width) &&
    TodoConfig.sidebarOpens(
      sidebar,
      view,
      cardPx,
      undefined,
      true,
      roomy,
      width,
      monthOpensFrom(ViewConfig.monthMode(config) === 'day_list'),
    );
  return isOpen ? TodoConfig.calendarWidth(cardPx, width) : cardPx;
}
