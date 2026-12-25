/**
 * Which of the action row's start controls the row draws, which fold into its menu, and whether
 * the view switcher draws its layouts or collapses into one button that lists them.
 *
 * The action row holds, from its start, on a card with to-do lists `◧`, then the calendar filter's
 * button, add and the configuration's own buttons; the view switcher in its middle; reset, refresh, a search control and, in an overlay, Close at its end.
 * As a card narrows, the row gives way in a fixed order: the switcher's words become pictograms
 * first, then the start group's controls move into one menu button, from its end: the last of the
 * configuration's buttons first, then the earlier ones, then add. The filter never moves, nor
 * anything before it (`pinnedCount`), so the narrowest the group gets is those controls
 * and the menu button. Then the switcher collapses into one 60px button, the selected layout's
 * pictogram and a caret, which opens a menu of the layouts. The start group stays at its narrowest while it does, so nothing comes back into the
 * row as the card narrows. The end group never folds: a row too narrow even for that wraps it onto
 * a line of its own, as the row always has.
 *
 * Never exactly one control moves into the menu, since the menu button takes the room that
 * control did: two move when the menu first appears, and the last two come back together when it
 * goes. The start group may take all the room the switcher and the end group leave, not half of
 * it, so the switcher moves off center before a control is hidden, as the row's flex layout lets
 * it.
 *
 * Every width the plan rests on is the stylesheet's, and the stylesheet tests reconcile each: a
 * command is `UI.TOOLBAR_COMMAND_WIDTH` wide, two controls stand `UI.TOOLBAR_COMMAND_GAP` apart in
 * a group and between the row's three parts, the switcher's pictograms are
 * `UI.TOOLBAR_SWITCHER_SEGMENT_WIDTH` each on a track padded `UI.TOOLBAR_SWITCHER_TRACK_PADDING`,
 * and the row stands `UI.TOOLBAR_ROW_INSET` in from the card's edges. So the plan is arithmetic on
 * the card's width, and pure. Every plan it makes is one line tall, which is what lets the card
 * make it at render, inside its resize observer's callback, with no frame's delay and no
 * hysteresis: no plan changes the card's height, so none can feed back into the width it was
 * made for.
 */

import * as Constants from '../config/constants';
import type { View } from '../config/v8/types';

/** One control of the action row's start group. */
export type StartControl =
  /** The to-do sidebar's button, `◧`, first wherever it is drawn. */
  | { readonly kind: 'todos' }
  | { readonly kind: 'filter' }
  | { readonly kind: 'add' }
  /** A button of the configuration's own, by its place in the list as resolved. */
  | { readonly kind: 'button'; readonly index: number };

/**
 * One control of the action row's end group. `search` is the slot for a search control at its
 * end, counted wherever the card draws one; `overlay` opens the card full size, after it, and
 * `close` is the overlay's Close in the same place.
 */
export type EndControl = 'reset' | 'refresh' | 'search' | 'overlay' | 'close';

/** What the action row holds, as the plan reckons with it. */
export interface ActionRow {
  /** The start group's controls in the order drawn (`Toolbar.startControls`). */
  start: ReadonlyArray<StartControl>;
  /** The end group's controls in the order drawn. */
  end: ReadonlyArray<EndControl>;
  /** How many views the switcher draws, or none without a switcher; To-dos counts as one. */
  views: number;
  /** How far the row's content stands in from the card's edges, both together. */
  insetPx: number;
  /** Whether the switcher offers To-dos beside the layouts. */
  todos?: boolean;
  /**
   * Whether the switcher never collapses: the minimal one, a layout and To-dos, which has no menu
   * to collapse into (`Toolbar.ViewSwitcher.fixed`).
   */
  fixed?: boolean;
  /**
   * The room kept for `◧` where it is not drawn but will be, `◧` and its gap, so a switch between
   * the calendar and the To-dos view moves nothing. Not a control: never pinned, folded or
   * focused.
   */
  spacerPx?: number;
}

/** The start group's controls the row draws, and those its menu holds, each in order. */
export interface StartPlan {
  visible: ReadonlyArray<StartControl>;
  overflow: ReadonlyArray<StartControl>;
}

/** The whole row's plan: the start group's, and whether the switcher collapses. */
export interface RowPlan extends StartPlan {
  /** True where the switcher draws one button for its layouts, which a menu then lists. */
  collapsed: boolean;
}

/**
 * Folds the card asks for beyond what the width calls for, where the row it drew at a width still
 * did not fit on one line (`_syncStartFoldFit`).
 */
export interface FoldRequest {
  /** The fewest start controls to fold. */
  atLeast: number;
  /** Whether to collapse the switcher, which follows only once no start control is left to fold. */
  collapse: boolean;
}

/**
 * The width a group of icons takes in the action row.
 *
 * @param icons - How many icons the group holds
 * @returns Each icon's width and the gap between two, in CSS pixels
 */
export function groupWidth(icons: number): number {
  const { TOOLBAR_COMMAND_WIDTH: icon, TOOLBAR_COMMAND_GAP: gap } = Constants.UI;
  return icons <= 0 ? 0 : icons * icon + (icons - 1) * gap;
}

/**
 * The view switcher's width drawn as pictograms.
 *
 * @param views - How many views it draws
 * @returns Its width in CSS pixels, nothing for no view
 */
export function switcherWidth(views: number): number {
  const { TOOLBAR_SWITCHER_SEGMENT_WIDTH: segment, TOOLBAR_SWITCHER_TRACK_PADDING: padding } =
    Constants.UI;
  return views <= 0 ? 0 : views * segment + 2 * padding;
}

/**
 * The card width from which the switcher shows its views in words, alone in its row: the width
 * every view's words need (`UI.TOOLBAR_SWITCHER_LABEL_MIN_WIDTH`), less the segment of each view
 * it does not offer, its word (`UI.TOOLBAR_SWITCHER_WORD_WIDTH`) and the segment's padding on
 * both sides (`UI.TOOLBAR_SWITCHER_SEGMENT_PADDING`).
 *
 * @param views - The layouts the switcher offers
 * @param todos - Whether it offers To-do as well
 * @returns The width in CSS pixels
 */
export function switcherLabelWidth(views: ReadonlyArray<View>, todos = false): number {
  const {
    TOOLBAR_SWITCHER_LABEL_MIN_WIDTH: every,
    TOOLBAR_SWITCHER_WORD_WIDTH: words,
    TOOLBAR_SWITCHER_SEGMENT_PADDING: padding,
    TOOLBAR_SWITCHER_TODOS_WORD_WIDTH: todosWord,
  } = Constants.UI;
  return Object.entries(words)
    .filter(([view]) => !views.includes(view as View))
    .reduce(
      (width, [, word]) => width - 2 * padding - word,
      every + (todos ? 2 * padding + todosWord : 0),
    );
}

/**
 * The card width the action row needs to stand on one line, the switcher as pictograms and the
 * start group drawn as this many icons. The start and end groups are drawn even when empty, so
 * the gaps between the row's parts are there whatever they hold.
 *
 * @param row - What the row holds
 * @param startIcons - How many icons the start group draws, the menu button counted
 * @returns The width in CSS pixels
 */
export function cardWidthFor(row: ActionRow, startIcons: number): number {
  const gap = Constants.UI.TOOLBAR_COMMAND_GAP;
  const switcher = row.views > 0 ? switcherWidth(row.views) + gap : 0;
  return (
    row.insetPx +
    (row.spacerPx ?? 0) +
    groupWidth(startIcons) +
    gap +
    switcher +
    groupWidth(row.end.length)
  );
}

/**
 * How many of the start group's first controls never fold: every one up to the filter, which the
 * menu has no row for, so it is never folded away, wherever it is drawn; and two while a drawn
 * `◧` leads, so the control after it stays beside it. One otherwise.
 *
 * @param row - What the row holds
 * @returns The pinned controls
 */
export function pinnedCount(row: ActionRow): number {
  const filter = row.start.findIndex((control) => control.kind === 'filter');
  return Math.min(row.start.length, Math.max(row.start[0]?.kind === 'todos' ? 2 : 1, filter + 1));
}

/**
 * Plans the start group for a card this wide: the most controls that fit on the row's one line,
 * the rest in the menu, never exactly one of them.
 *
 * Where even the group's first control and the menu button do not fit, the plan is still those
 * two, and the row wraps its end group, as it does without a menu.
 *
 * @param row - What the row holds
 * @param cardPx - The card's width
 * @param atLeast - The fewest controls to fold, which the card asks for where the row it drew at
 *   this width still did not fit on one line; the width alone decides with none
 * @returns The controls drawn, and the controls in the menu
 */
export function planStartGroup(row: ActionRow, cardPx: number, atLeast = 0): StartPlan {
  const { start } = row;
  // The pinned controls never fold, and a menu never holds one control alone.
  const foldable = start.length - pinnedCount(row);
  if (foldable < 2) return { visible: start, overflow: [] };

  const fits = (icons: number) => cardWidthFor(row, icons) <= cardPx;
  let hidden = 0;
  if (!fits(start.length)) {
    hidden = 2;
    // Each fold beyond the second frees one icon's room and its gap; the menu button stays.
    while (hidden < foldable && !fits(start.length - hidden + 1)) hidden += 1;
  }
  hidden = Math.max(hidden, atLeast);
  if (hidden === 1) hidden = 2;
  hidden = Math.min(hidden, foldable);

  return {
    visible: start.slice(0, start.length - hidden),
    overflow: start.slice(start.length - hidden),
  };
}

/**
 * How many icons the start group draws at its narrowest, the menu button counted: its pinned
 * controls and the menu button, or every control where folding would leave a menu holding one.
 *
 * @param row - What the row holds
 * @returns The icons
 */
export function narrowestStartIcons(row: ActionRow): number {
  const pinned = pinnedCount(row);
  const foldable = row.start.length - pinned;
  return pinned + (foldable >= 2 ? 1 : foldable);
}

/**
 * The card width below which the switcher collapses: the width the row needs on one line with
 * the start group at its narrowest and the switcher as pictograms. Nothing without a switcher;
 * for one that never collapses (`ActionRow.fixed`), the width below which the row wraps.
 *
 * @param row - What the row holds
 * @returns The width in CSS pixels, or 0 for a row with no switcher
 */
export function collapseBelow(row: ActionRow): number {
  return row.views > 0 ? cardWidthFor(row, narrowestStartIcons(row)) : 0;
}

/**
 * Plans the whole row for a card this wide: the start group as `planStartGroup` plans it, and the
 * switcher collapsed where even the start group's narrowest leaves it no room
 * (`collapseBelow`), so the switcher collapses only once every start control that can fold has.
 *
 * Without hysteresis, as the start group's plan: every plan is one line as tall as every other,
 * so none can move the width it was made for.
 *
 * @param row - What the row holds
 * @param cardPx - The card's width
 * @param request - Folds asked for beyond what the width calls for; none by default
 * @returns The plan
 */
export function planRow(
  row: ActionRow,
  cardPx: number,
  request: FoldRequest = { atLeast: 0, collapse: false },
): RowPlan {
  const collapsed =
    row.views > 0 && !row.fixed && (request.collapse || cardPx < collapseBelow(row));
  // Collapsing, the start group stays at its narrowest even where the pill would leave it room.
  const atLeast = collapsed ? row.start.length : request.atLeast;
  return { ...planStartGroup(row, cardPx, atLeast), collapsed };
}

/**
 * The next legal plan after the one drawn, for a row that still does not fit on one line: one
 * more of the start group's controls into the menu (two where the menu first appears), and once
 * none is left to fold, the switcher collapsed. The planner and the measured guard
 * (`_syncStartFoldFit`) share it, so the guard never asks for a fold the planner cannot make.
 *
 * @param row - What the row holds
 * @param plan - The plan drawn
 * @returns The folds to ask for, or null where none is left and the row wraps
 */
export function nextPlan(row: ActionRow, plan: RowPlan): FoldRequest | null {
  const folded = plan.overflow.length;
  const foldable = row.start.length - pinnedCount(row);
  if (foldable >= 2 && folded < foldable) {
    return { atLeast: folded === 0 ? 2 : folded + 1, collapse: false };
  }
  return row.views > 0 && !row.fixed && !plan.collapsed
    ? { atLeast: folded, collapse: true }
    : null;
}

//-----------------------------------------------------------------------------
// THE LEGEND'S CHIPS
//-----------------------------------------------------------------------------

/**
 * How the heading row draws the legend's chips: all of them in place (`fit`), in a strip that
 * scrolls sideways and fades on a side with more (`scroll`), or folded into the filter's button
 * (`fold`).
 */
export type ChipStripMode = 'fit' | 'scroll' | 'fold';

/** What the chips measured, laid out, for {@link chipStripPlan}. */
export interface ChipStripMeasure {
  /** Every chip's natural width together, with the gaps between them. */
  neededPx: number;
  /**
   * The room the heading row leaves chips that fit: the row less the month in full, the arrows,
   * and the row's gap either side of the chips (`FilterController._legendChipsRoom`).
   */
  fitRoomPx: number;
  /**
   * The first three chips' widths, in order, fewer on a legend with fewer. A width of nothing
   * means the card is not laid out, and then the strip is never offered.
   */
  firstChipsPx: ReadonlyArray<number>;
  /** The gap between two chips. */
  chipGapPx: number;
}

/** What the heading row does with the chips, and how far it is from drawing them. */
export interface ChipStripPlan {
  mode: ChipStripMode;
  /**
   * When folded, how much more room the row needs before it draws the chips again, in either
   * form: all of them, or the strip. Nothing otherwise.
   */
  shortPx: number;
}

/**
 * The room a scrolling strip leaves its chips, from the room chips that fit have: its gaps either
 * side are wider, and it keeps a gutter at its end for a focus ring.
 *
 * @param fitRoomPx - The room chips that fit have
 * @returns The strip's room for its chips
 */
export function stripRoom(fitRoomPx: number): number {
  return (
    fitRoomPx -
    2 * (Constants.UI.LEGEND_STRIP_GAP - Constants.UI.LEGEND_ROW_GAP) -
    Constants.UI.LEGEND_STRIP_GUTTER
  );
}

/**
 * The inverse of {@link stripRoom}: the room chips that fit would have, from a strip's.
 *
 * @param stripRoomPx - The strip's room for its chips
 * @returns The room chips that fit have
 */
export function fitRoomFromStrip(stripRoomPx: number): number {
  return stripRoomPx - stripRoom(0);
}

/**
 * The narrowest strip worth scrolling: three complete chips and the two gaps between them. Read
 * from the chips as drawn, so a card with short names scrolls where one with long names folds.
 * Fewer than three chips never scroll: all of them would have to show, which is chips that fit.
 *
 * The fades are not counted. They mask the strip's ends rather than take room from it, and only
 * on a side with more: at rest the strip starts at its start, so the one fade drawn falls on
 * whatever follows the third chip, or at the narrowest on the third chip's own end, and a chip
 * given keyboard focus is scrolled clear of them (`edge-fade.ts`). Counting
 * both fades folded cards with people at tablet widths, where Only's control takes its room
 * before the chips: three whole chips fitted there, as the docs promise, and none were drawn.
 *
 * @param measure - What the chips measured
 * @returns The width, or null when there are fewer than three chips or no layout to read
 */
export function stripMinimum(measure: ChipStripMeasure): number | null {
  const three = measure.firstChipsPx.slice(0, 3);
  if (three.length < 3 || three.some((width) => !(width > 0))) return null;
  return three.reduce((sum, width) => sum + width, 0) + 2 * measure.chipGapPx;
}

/**
 * Whether the legend's chips fit the heading row, scroll in it, or fold into the filter's button.
 *
 * Chips that fit are drawn as they always were. Chips that do not scroll while the strip still
 * shows three complete chips (`stripMinimum`), and fold below that, as they did before there was
 * a strip, so a phone folds where a tablet scrolls. The rule reads nothing the form drawn changes,
 * so a strip never flips back and forth with the layout it causes.
 *
 * @param measure - What the chips measured
 * @returns What to draw, and when folded, how short the row is
 */
export function chipStripPlan(measure: ChipStripMeasure): ChipStripPlan {
  const fitShort = measure.neededPx - measure.fitRoomPx;
  if (fitShort <= 0.5) return { mode: 'fit', shortPx: 0 };
  const minimum = stripMinimum(measure);
  if (minimum === null) return { mode: 'fold', shortPx: fitShort };
  const stripShort = minimum - stripRoom(measure.fitRoomPx);
  if (stripShort <= 0) return { mode: 'scroll', shortPx: 0 };
  return { mode: 'fold', shortPx: Math.min(fitShort, stripShort) };
}
