/**
 * Where Grid draws a block's top edge, for what it places as a block starting at a minute without
 * being one (`grid.ts` › `placeAtMinute`): a to-do's marker. The same two values `.grid-event`
 * composes every event block's top with in the stylesheet, so a to-do and an event at the same
 * minute share their top edge to the pixel.
 *
 * Restated rather than interpolated there, because the stylesheet a card without to-do lists
 * adopts must read byte for byte as it was recorded (`tests/todo-zero-impact.test.ts`), whitespace
 * included. `tests/todo-grid.test.ts` holds the two copies to each other, so a change to one that
 * is not made to the other fails.
 */

/**
 * A block's default clearance above its start: the block gap, and the rule it starts on, which is
 * painted downward from its boundary (`.grid-event` in `styles/grid.ts` explains the asymmetry).
 */
export const GRID_BLOCK_GAP_ABOVE =
  'calc(var(--calendar-card-grid-event-gap) + var(--calendar-card-grid-rule-width))';

/**
 * A block's top: its start's share of the band, then its clearance above, held inside the band by
 * its minimum height. An element placed with it declares `--calendar-card-grid-block-min-height`,
 * or the clamp is invalid and its top is `auto`.
 */
export const GRID_BLOCK_TOP =
  'clamp(0px, calc(var(--calendar-card-grid-block-top) + var(--calendar-card-grid-block-gap-above)), ' +
  'calc(100% - var(--calendar-card-grid-block-min-height)))';

/**
 * How tall an event's block is drawn at least, in pixels: `--calendar-card-grid-block-floor` in the
 * stylesheet, restated for the same reason as the two above and held to it by the same test.
 */
export const GRID_BLOCK_FLOOR_PX = 14;

/**
 * How far a to-do's marker takes a press past its box, above and below, in pixels, so its target is
 * 24 px tall: `.todo-grid-marker::before` in the to-dos' stylesheet, held to it by the same test.
 */
export const TODO_MARKER_REACH_PX = 1;
