/**
 * How much of a card a docked to-do sidebar leaves its calendar, and what a layout makes of that: the
 * rules of `todo-config.ts` asked of a layout's own fit.
 *
 * They read a configuration and a width alone, so the card, whose sidebar follows them as it is resized
 * and dragged, and the editor's table of common card widths give one answer.
 */

import * as TodoConfig from './todo-config';
import type * as Types from './types';
import * as ViewConfig from './view';
import { SIDEBAR_MIN_WIDTH } from '../todos/sidebar-width';
import { COLUMNS_LINE } from '../utils/list-columns';
import { isWideAt } from '../utils/wide-line';

/** What a card says of its sidebar. */
type Sidebar = Pick<TodoConfig.TodoSetup, 'kind' | 'sidebar' | 'sidebarWidth'>;

/** What a layout makes of the card's whole width, and of the calendar's beside open lists; null where not asked. */
export interface WidthFits {
  readonly card: ViewConfig.ColumnFit | null;
  readonly beside: ViewConfig.ColumnFit | null;
}

/** Neither width asked. */
export const NO_FITS: WidthFits = { card: null, beside: null };

/** Marks a configuration as fitted beside an open sidebar, once for each. */
const marked = new WeakMap<Types.Config, Types.Config>();

/**
 * The configuration a layout is fitted against beside an open sidebar. It holds its fewest days there
 * and scrolls to those out of view (`ViewConfig.holdsDays`), where the card has room for the layout
 * without the sidebar: opening the lists never makes a List of Day Cards or Grid. A card with no room
 * for it falls back as ever, the sidebar open or not.
 *
 * @param view - The layout asked for
 * @param config - The configuration its widths are fitted against
 * @param cardPx - The card's width
 * @param drawn - The layout on screen, whose margin the answer keeps, or null for a card first opened
 * @returns The configuration, marked where it holds; the same object for the same one
 */
export function besideListsConfig(
  view: Types.EffectiveView,
  config: Types.Config,
  cardPx: number,
  drawn: ViewConfig.ColumnFit | null,
): Types.Config {
  if (view !== 'column' && view !== 'grid') return config;
  // One just picked from another layout has the room a pick gives it.
  const isPicked = drawn !== null && drawn.view !== view && drawn.view !== 'list';
  const alone = isPicked
    ? ViewConfig.resolveColumnFitIfPicked(view, config, cardPx)
    : ViewConfig.resolveColumnFit(view, config, cardPx, drawn);
  if (alone.view !== view) return config;
  let next = marked.get(config);
  if (!next) {
    next = { ...config, _shown: { ...config._shown, besideLists: true } };
    marked.set(config, next);
  }
  return next;
}

/**
 * The widest sidebar beside a layout: Day Cards and Grid keep their form next to it, and where even the
 * narrowest one leaves them less, it is no wider than it is by itself.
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
): number => {
  if (view !== 'column' && view !== 'grid') return TodoConfig.sidebarWidthLimit(cardPx, view);
  const keeps = (calendarPx: number): boolean => {
    const px = calendarPx - margin;
    const { view: drawn } = ViewConfig.resolveColumnFit(view, config, px, null);
    return drawn === view && !ViewConfig.cramsBesideLists(view, config, px, { view, columns: 0 });
  };
  return keeps(TodoConfig.calendarWidth(cardPx, SIDEBAR_MIN_WIDTH))
    ? TodoConfig.sidebarWidthLimit(cardPx, view, keeps)
    : Math.min(TodoConfig.sidebarWidthLimit(cardPx, view), TodoConfig.sidebarWidth(cardPx));
};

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
 * @param config - The card's configuration
 * @param cardPx - The card's width
 * @param calendarPx - The calendar's width beside the sidebar
 * @returns True where it has columns there, or none to lose
 */
export const keepsListColumns = (
  config: Types.Config,
  cardPx: number,
  calendarPx: number,
): boolean => !ViewConfig.isColumnList(config) || keepsColumns(cardPx, calendarPx);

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
      : view !== 'list' || keepsListColumns(config, cardPx, calendarPx);
  const isOpen =
    TodoConfig.dockFits(cardPx) &&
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
