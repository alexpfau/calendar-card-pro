/**
 * Grid view's own rules: the hour axis, the day headers, the all-day band, the time body with its
 * blocks and banners, and the now indicator. Month's bars are Grid's banners and take their rules.
 * Each piece's place in the card's one stylesheet (`styles.ts` › `PIECES`) is part of the
 * cascade.
 */

import { type CSSResult, css } from 'lit';

import { PINNED_GROUND } from './pinned';
import {
  EVENT_WASH_HOVER,
  EVENT_WASH_HOVER_WITHOUT_COLOR_MIX,
  EVENT_WASH_PRESSED,
  EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX,
} from './wash';
// Imported by name rather than reached through ViewConfig so that the one declaration
// interpolating them stays inside prettier's 100-column limit. The qualified form is
// four characters too long, and prettier answers that by breaking the declaration
// across two lines -- which changes the emitted text from `4px 8px` to `4px\n  8px`
// and fails the stylesheet assertion that pins it. Do not "tidy" these back.
import { GRID_AXIS_PADDING_END_PX, GRID_AXIS_PADDING_START_PX } from '../../config/view';

/**
 * The hour and slot rule pattern, as two background layers.
 *
 * Painted in two places that have to agree to the pixel: `.grid-rules`, behind every
 * block, and `.grid-event-backdrop-rules`, which repaints them under a stacked block that
 * hides what is beneath it. One fragment rather than two copies, so the copy cannot drift off the
 * grid. Every stop is a percentage of the gradient box, which both painters size to the
 * band's height; the properties it reads are written once, on `.grid-container`.
 */
const GRID_RULE_GRADIENTS = css`
  repeating-linear-gradient(
    to bottom,
    var(--calendar-card-grid-slot-color) var(--calendar-card-grid-slot-offset)
      calc(var(--calendar-card-grid-slot-offset) + var(--calendar-card-grid-rule-width)),
    transparent
      calc(var(--calendar-card-grid-slot-offset) + var(--calendar-card-grid-rule-width))
      calc(var(--calendar-card-grid-slot-offset) + var(--calendar-card-grid-slot-pct))
  ),
  repeating-linear-gradient(
    to bottom,
    var(--calendar-card-grid-rule-color) var(--calendar-card-grid-hour-offset)
      calc(var(--calendar-card-grid-hour-offset) + var(--calendar-card-grid-rule-width)),
    transparent
      calc(var(--calendar-card-grid-hour-offset) + var(--calendar-card-grid-rule-width))
      calc(var(--calendar-card-grid-hour-offset) + var(--calendar-card-grid-hour-pct))
  )
`;

/** A new event a press draws, and an event a drag has lifted. */
export const gridDraftStyles: CSSResult = css`
  /* A new event the card is adding, while a press draws it and while the popover adds it, is
     drawn by the grid's own templates as the block or the banner it will be once saved, so
     every option that styles an event styles it. Each sits in an element of its own that lays
     out as though it were not there: the block is placed against the day's plane as any block
     is, and the banner on the all-day band's grid, where with no row of its own it takes the
     first row free across its days, beside the banners or in one more row below them. Nothing
     in it answers a press. */
  .grid-new-event {
    display: contents;
  }

  .grid-new-event > * {
    pointer-events: none;
  }

  /* An event a drag moves is drawn the same way, as itself at its new times, and its own block
     fades where it was, as Calendar on macOS leaves it while it is moved. Once dropped, the block
     is gone from there until the refresh brings the event in its new place, and so is the
     backdrop a raised block is drawn over, which would otherwise mask that empty place. */
  .grid-event[data-move-origin] {
    opacity: 0.35;
  }

  .grid-event[data-move-origin='dropped'] {
    visibility: hidden;
  }

  .grid-event-backdrop:has(+ .grid-event[data-move-origin='dropped']) {
    visibility: hidden;
  }

  /* While a tap on a day adds, a hold on a grid's empty slot or its all-day band draws a new
     event, so the browser's own long press, selecting a word or a link's callout, is turned
     off there. While it runs another action, the slot is a target all the same. */
  .grid-container.takes-hours .grid-day-body,
  .grid-container.takes-hours .grid-allday-band {
    -webkit-touch-callout: none;
    -webkit-user-select: none;
    user-select: none;
  }
`;

/** The grid itself. */
export const gridStyles: CSSResult = css`
  /* ===== GRID VIEW STYLES ===== */

  /* Same 16px inset as column view, and for the same reason: the axis gutter is the
     first track, so the card must supply the whole horizontal inset itself or the
     hour labels sit inboard of the title.

     Named rather than written twice, because the band rules below have to cancel it
     exactly. A literal repeated in three rules is a literal that drifts in two of them. */
  .calendar-card-pro.grid-view {
    --calendar-card-grid-inset: 16px;
    padding-inline: var(--calendar-card-grid-inset);
  }

  .calendar-card-pro.grid-view .card-header {
    margin-inline-start: 0;
  }

  /* The events area's clip, out at the card's inline start, so the now pill can reach into the
     card's padding beside the hour axis (.grid-now-pill). Its own padding stands for the card's,
     so nothing inside it moves, and nothing else in the grid draws there. Not while a crammed
     grid scrolls its days in the area, which would then scroll them under the padding. */
  .calendar-card-pro.grid-view:not(.days-scroll) .content-container {
    margin-inline-start: calc(-1 * var(--calendar-card-grid-inset));
    padding-inline-start: var(--calendar-card-grid-inset);
  }

  /* As in column view: the toolbar's 8px stands for the title's margin, gone here. */
  .calendar-card-pro.grid-view .card-toolbar {
    padding-inline-start: 0;
  }

  /* One grid for the whole view. The four rows -- week numbers, day headers, the
     all-day band, the time body -- all resolve against this single column template,
     which is what keeps the axis measuring the columns it is drawn beside. Laying the
     rows out independently is the classic way for an axis to end up a few pixels out.

     The body row takes its height from a custom property rather than from content,
     because a time axis has a height whether or not anything is scheduled. Under a
     fixed height the property is overridden with a share of the content area instead,
     down to a readable floor an hour, and nothing needs recomputing: every block inside is
     positioned as a percentage.

     The all-day row is auto and keeps its banners under any height, at most
     allday_band_max_rows rows of them, so only the hours give height back. */
  .grid-container {
    display: grid;
    grid-template-rows:
      auto auto auto
      var(--calendar-card-grid-body-height, 720px);
    width: 100%;
    /* Out to the card's edges and back in again, which nets to no change in where a
       track starts: width is 100% of the padded card, the padding restores the inset,
       and the border box lands exactly on the card's own edges.

       It was introduced so the band rules could reach the card's edges and they no longer
       do — they stop at the day tracks, where the hour rules stop. What it still buys is
       the cramp fallback: overflow-x: auto scrolls this element, so the inset has to be
       inside the scrollable area or a cramped grid scrolls within a 16px frame instead of
       edge to edge. Canceling the inset against the card rather than against this
       element's own padding is what would put it outside, which is 16px of phantom scroll
       nobody asked for.

       🚨 That is measured rather than reasoned, and the falsifier is cheap: deploy, open a
       card with more day columns than fit at min_days_fallback: cramp, narrow the window
       to a phone width, and read this element's clientWidth and its box against the card's.
       With the pair it spans the card; with both declarations zeroed it is inset 16px at
       each end and the scrolling strip is 32px narrower, while the columns and every track
       position stay exactly where they were. A run in which the two arms agree has not
       cramped -- check the scroll overflow is non-zero before believing either. */
    margin-inline: calc(-1 * var(--calendar-card-grid-inset));
    padding-inline: var(--calendar-card-grid-inset);
    --calendar-card-grid-event-gap: 1px;
    /* --calendar-card-grid-rule-width is NOT declared here. It is hour_line_width, and
       the renderer writes it on this element, because three declarations a long way apart
       have to agree on it: the gradients below paint the rule, .grid-boundary-body-end
       closes the body with one, and a block's clearance above has to clear one. A default
       here as well would be a fourth opinion and a literal duplicated in a file the
       renderer cannot see.

       It is deliberately NOT day_separator_width, which is the vertical rule between two
       days -- somebody widening those is asking for heavier day boundaries, not for
       twenty-four heavier hour lines. That is the whole reason the two are separate keys. */
  }

  /* A crammed grid keeps each day at min_day_width and the events area scrolls them sideways,
     as it scrolls crammed Columns (backlog item 663). The grid drops the margin and padding that
     reach the card's edges, which the area would clip on one side, so its tracks start where they
     do unscrolled. The hour axis stays at the start of the area on a ground of its own (Pinned
     ground), so the hours stay readable beside whichever days are in view, with a corner over it in
     the head's rows and another in the band's, so the headers and banners scrolled past pass under
     it. Only where the axis is drawn (axis-pinned): without labels its track holds nothing to keep.

     The axis and both corners stand a rung above the body's ladder (the closing rule at 3), and
     the pinned rows a rung above where they otherwise stand, so the hours scroll under the pinned
     band and head as they do in every grid, axis included. Inside a pinned row its corner is on
     that row's own ladder, above its headers or banners. */
  ha-card.days-scroll .grid-container {
    margin-inline: 0;
    padding-inline: 0;
  }

  ha-card.days-scroll .grid-container > .grid-axis,
  ha-card.days-scroll .grid-container.axis-pinned > .grid-head::before,
  ha-card.days-scroll .grid-container.axis-pinned > .grid-allday-row::before {
    position: sticky;
    inset-inline-start: 0;
    z-index: 4;
    ${PINNED_GROUND}
  }

  ha-card.days-scroll .grid-container.axis-pinned > .grid-head::before,
  ha-card.days-scroll .grid-container.axis-pinned > .grid-allday-row::before {
    content: '';
    grid-column: 1;
    /* Taking a press, which reaches no day: neither row carries one. */
    pointer-events: auto;
  }

  /* The head's rows, and the band's own below them. */
  ha-card.days-scroll .grid-container.axis-pinned > .grid-head::before {
    grid-row: 1 / -1;
  }

  ha-card.days-scroll .grid-container.axis-pinned > .grid-allday-row::before {
    grid-row: 3;
  }

  /* The pill's track sticks with the axis, drawn over it on the same rung. */
  ha-card.days-scroll .grid-container > .grid-now-pill-track {
    position: sticky;
    inset-inline-start: 0;
    z-index: 4;
  }

  /* One day whose lanes scroll (backlog item 773): its date stays in view beside the hour axis, as
     wide as the day's part of the card, while the lanes pass under it
     (ScrollController._holdDayHead), and so does an all-day event no single lane holds, and a
     to-do without one. */
  ha-card.days-scroll .grid-container.lanes-across > .grid-head > :not(.grid-day-named),
  ha-card.days-scroll .grid-container.lanes-across > .grid-head .grid-day-header,
  ha-card.days-scroll .grid-container.lanes-across .grid-allday-band > :not(.grid-band-lanes),
  ha-card.days-scroll .grid-container.lanes-across .grid-band-whole,
  ha-card.days-scroll .grid-container.lanes-across .todo-grid-across > .todo-grid-marker {
    position: sticky;
    inset-inline-start: var(--calendar-card-grid-day-start, 0px);
    justify-self: start;
    max-inline-size: var(--calendar-card-grid-day-room, 100%);
  }

  ha-card.days-scroll .grid-container.lanes-across > .grid-head > .grid-day-header,
  ha-card.days-scroll .grid-container.lanes-across .grid-allday-band > :not(.grid-band-lanes),
  ha-card.days-scroll .grid-container.lanes-across .grid-band-whole,
  ha-card.days-scroll .grid-container.lanes-across .todo-grid-across > .todo-grid-marker {
    inline-size: 100%;
    box-sizing: border-box;
  }

  /* Their ring, avatar and words clear of the fade beside the hours, once lanes lie under them
     (edge-fade.ts › FADE). */
  ha-card.days-scroll
    .content-container[data-scrolled-beside]
    .grid-container.lanes-across
    :is(.grid-band-whole, .todo-grid-across > .todo-grid-marker) {
    padding-inline-start: 32px;
  }

  ha-card.days-scroll .grid-container > .grid-allday-row[data-pinned] {
    z-index: 5;
  }

  ha-card.days-scroll .grid-container > .grid-head[data-pinned] {
    z-index: 6;
  }

  /* ----- Time axis ----- */

  .grid-axis {
    position: relative;
    box-sizing: border-box;
    /* Interpolated, not written out, because the width fitter subtracts exactly this
       padding before scaling its axis reservation by time_font_size and adds it back
       after -- padding is fixed where the labels are not. A literal here would be a
       second copy of a number that arithmetic elsewhere depends on matching, and the
       drift would show up as mis-fitted day columns rather than as a visible defect. */
    padding-inline: ${GRID_AXIS_PADDING_START_PX}px ${GRID_AXIS_PADDING_END_PX}px;
    /* Labels are clamped to their half-line inset below. This is still needed when a
       user makes the content area shorter than one line: the axis owns the clipping
       instead of extending the calendar beyond its configured height. */
    overflow: hidden;
  }

  .grid-axis-sizer {
    visibility: hidden;
    pointer-events: none;
    /* Size only the width. Stacking invisible labels otherwise adds scrollable overflow
       below a compressed time body even though the visible labels all fit inside it. */
    height: 0;
    overflow: hidden;
  }

  .grid-axis-sizer span {
    display: block;
    font-size: var(--calendar-card-font-size-time);
    line-height: 1;
    white-space: nowrap;
  }

  /* The renderer clamps top between half-line insets, so this centers on its rule while
     it fits and remains inside a compressed axis. Right-aligned against the gutter's
     inner edge, which is where the eye looks for a scale. */
  .grid-axis-label {
    position: absolute;
    top: clamp(0px, calc(var(--calendar-card-grid-axis-label-top) - 0.5em), calc(100% - 1em));
    inset-inline-end: 8px;
    font-size: var(--calendar-card-font-size-time);
    line-height: 1;
    color: var(--secondary-text-color);
    white-space: nowrap;
  }

  /* Two repeating gradients rather than an element per slot: a week at a 15-minute
     resolution would otherwise cost several hundred empty divs. Each pattern starts at
     the next clock boundary rather than at the configured band edge, so a 06:30 band
     still rules whole hours at 07:00, 08:00 and onward.

     🚨 No opacity here, and its absence is load-bearing. These lines and the vertical day
     rules are one system in the reader's eye, so they have to carry the same ink, and an
     element opacity dims only one of the two. They carry the same ink at the shipped
     defaults, and each family now has its own option to say so: hour_line_color arrives
     here as --calendar-card-grid-rule-color, day_separator_color paints the verticals, and
     both ship var(--divider-color) at 75%. Dimming belongs in those defaults,
     where a user who supplies a color still gets exactly what they asked for -- an
     opacity here would halve theirs too, and it would halve only one of the two families.

     Before the split, the verticals and the horizontals were literally the same option,
     which guaranteed agreement and made disagreement impossible to ask for. Now agreement
     is a default rather than a mechanism: a user can rule the paper one gray and box the
     days in another, which is the point.

     The two patterns coincide exactly at the shipped slot_minutes: 60, and painting one
     pattern twice is NOT a no-op, because translucent ink composites. That is why the
     renderer sends --calendar-card-grid-slot-color as transparent whenever the slot is the
     hour; see renderRules for the measurement. Below the hour it sends the real color and
     the overlap is kept, so a rule that is both a slot boundary and an hour boundary reads
     heavier than one that is only a slot boundary. */
  .grid-rules {
    background-image: ${GRID_RULE_GRADIENTS};
    /* The topmost line of the body belongs to the band's lower frame rule, and this is
       what stops the gradient drawing it a second time. A band opening on the hour puts a
       gradient rule at 0%, exactly where that frame rule is, and translucent ink does not
       merge -- it composites, so the overlap paints darker than either and reads as a thin
       rule stacked on a thicker one.

       Masking rather than offsetting, and rather than insetting. A repeating gradient
       tiles in BOTH directions from its first stop, so an offset of one whole period is
       the same phase as none at all -- measured on the deployed build, an hour offset of
       6.666667% against a 6.666667% period still painted a rule at the top. Insetting the
       layer would work and would cost alignment: the percentages resolve against the
       painting box, so a box one pixel shorter puts every rule up to half a pixel out from
       the blocks it exists to align with. A mask changes no geometry at all.

       The prefixed form is for Chrome 117 to 119, which is inside grid view's floor -- the
       view already requires subgrid, which is Chrome 117, and unprefixed mask-image is
       Chrome 120. */
    -webkit-mask-image: linear-gradient(
      to bottom,
      transparent 0 var(--calendar-card-grid-rule-width),
      #000 var(--calendar-card-grid-rule-width)
    );
    mask-image: linear-gradient(
      to bottom,
      transparent 0 var(--calendar-card-grid-rule-width),
      #000 var(--calendar-card-grid-rule-width)
    );
    pointer-events: none;
  }

  /* ----- The grid's own rules -----

     🚨 Both families take their color from --calendar-card-grid-rule-paint, written
     inline by the renderer, rather than from an inline background-color. That is not
     indirection for its own sake: happy-dom's CSS value parser drops any declaration it
     cannot parse, and the shipped grid default is a color-mix(), so an inline
     background-color is stored as the empty string and every DOM assertion about a rule's
     color silently stops measuring anything. Custom properties are stored verbatim. The
     same trap is recorded on .grid-event for calc() containing var().


     One painting ladder, and every rung is load-bearing:

       .grid-weekend    plain grid item   the tints, behind everything
       .grid-today
       .grid-rules      plain grid item   the hour lines
       .grid-day-body   position relative the blocks, above all three (in .grid-day-plane)
       .grid-separator  z-index 1         the vertical day rules, above the blocks
       .grid-now-dot    z-index 2         today's now dot, above both
       .grid-allday-band z-index 2        banners paint over the rules crossing the band
       .grid-boundary   z-index 3         the band's own rules, never covered by a banner
       .grid-now-line   z-index 3         both now lines, over the rule closing the hours
       .grid-now-rail
       .grid-head       z-index 4         the rows above the hours while pinned, over all
                                          of the above as the hours scroll under it; the
                                          band, its rules and their pieces of the tints and
                                          day rules keep their own rungs inside it

     The band's rung is what lets the day rules run through it: without it a spanning
     banner would be crossed by them and read as chopped into days, which is why they used
     to stop at the band instead. */
  .grid-separator {
    background-color: var(--calendar-card-grid-rule-paint);
    pointer-events: none;
    z-index: 1;
  }

  .grid-boundary {
    background-color: var(--calendar-card-grid-rule-paint);
    pointer-events: none;
    z-index: 3;
    /* No align-self and no inline margin, and both absences are deliberate. Which edge of
       its row a rule sits on depends on whether there is an all-day band to grow up into,
       so the renderer writes it rather than the stylesheet. The negative margin existed
       only to cancel the card's own inset and reach the card's edges — past the hour axis,
       which macOS Calendar leaves clear, and out over the padding, which made the grid
       read as framed by the card rather than ruled inside it. The rules span the day
       tracks only now, which is the range renderRules already uses, so every horizontal
       rule in the grid starts and stops on the same two lines and there is no inset left
       to escape. */
  }

  /* The rule closing the body at the configured end time. Its height is here rather than
     inline because it has to match the hour rules exactly, and the hour rules take their
     thickness from this same property — one value read twice, rather than a literal
     repeated in a file the stylesheet cannot see. */
  .grid-boundary-body-end {
    height: var(--calendar-card-grid-rule-width);
  }

  /* ----- Day headers ----- */

  /* The rows above the hours in two boxes that stay at the top of the scrolling events area while
     the hours scroll under them: .grid-head holds the week numbers and the day headers, and
     .grid-allday-row the all-day band, with the band's piece of each tint and day rule and the
     band's own rules. A card with a card_height, a card_max_height, a max_height or a Sections
     slot scrolls its whole grid once the hours reach their floor, and without them the dates and
     the all-day events scrolled away with them.

     Boxes rather than sticky items, because each row would need a top offset equal to the height
     of the rows above it, which is content: a header grows with its weather, its font sizes and
     its today tile. The band's box spans the head's rows as well as its own, with nothing in
     them, so pinned at the top of the area it holds the band just under the head with no offset
     at all. It takes no pointer, so what is pressed in the head's rows is the head, as before,
     and the band takes the pointer back. Both axes are subgrids spanning their rows and every
     column, so every item inside lands on the track it had as a child of .grid-container, and
     the unscrolled card is drawn as before.

     Unpinned neither has a z-index or makes a stacking context, so their children paint on the
     rungs of the grid's own ladder as they did before the boxes existed, among them a now dot at
     the band's lower edge that overlaps the band's piece of a tint. */
  .grid-head,
  .grid-allday-row {
    grid-column: 1 / -1;
    display: grid;
    grid-template-columns: subgrid;
    grid-template-rows: subgrid;
  }

  .grid-head {
    grid-row: 1 / span 2;
  }

  .grid-allday-row {
    grid-row: 1 / span 3;
    pointer-events: none;
  }

  .grid-allday-row > .grid-allday-band {
    pointer-events: auto;
  }

  /* Pinned only while they leave the hours room, which the card measures and marks with
     data-pinned (headPin in utils/head-pin.ts): the head and the band while together they take at
     most two thirds of the area; the head alone, marked data-pinned="alone", while only it does,
     the band then scrolling under it with the hours; and neither on a card shorter still, which
     would be left little or nothing of the hours to scroll through.

     z-index 4 and 5 put them above every rung of the painting ladder in the body (the separators
     at 1, the now dot at 2, the closing rule and the now lines at 3), which scroll under them, and the head above
     the band's box, which spans its rows. Each also becomes a stacking context, in which its own
     children keep the same ladder among themselves.

     The ground (Pinned rows, above) is the card's own background, so nothing scrolled under them
     shows through, the corner over the hour axis included, which is why both span that column
     too. With the band pinned its box grounds the head's rows as well, so the head lays none of
     its own, or a translucent background would be laid twice there.

     A crammed grid pins as any grid does: its days scroll sideways in the events area too
     (ha-card.days-scroll), the one scroll container both ways, where the pinned rows move up a
     rung each, over its sticky axis (backlog item 663). */
  .grid-head[data-pinned],
  .grid-allday-row[data-pinned] {
    position: sticky;
    top: 0;
  }

  .grid-allday-row[data-pinned] {
    z-index: 4;
  }

  .grid-head[data-pinned] {
    z-index: 5;
  }

  /* Without subgrids (Safari before 16, Chrome before 117) every subgrid declaration above is
     dropped, and each box becomes a grid with no tracks of its own: the band's box stacks the band
     in its first row, over the dates, and the days lose their columns. There the head, the band's
     box and the band each take the grid's columns, written on them by renderGridGroupedEvents
     (rendering/grid.ts), and its gutter, and the band's box stands in its own row, under the head
     rather than across the head's rows, which it can no longer leave as tall as the head's. Pinned
     with the head it therefore stays the head's height down, which the card measures and writes on
     the grid (_writeHeadPin in rendering/scroll-controller.ts).

     The head's two rows are named as well: rows it only finds by what it holds are implicit, and
     the corner over a crammed grid's axis, spanning 1 / -1, would then cover the first alone. */
  @supports not (grid-template-columns: subgrid) {
    .grid-head,
    .grid-allday-row,
    .grid-allday-row > .grid-allday-band {
      column-gap: var(--calendar-card-grid-gap, 0px);
    }

    .grid-head {
      grid-template-rows: auto auto;
    }

    .grid-allday-row {
      grid-row: 3;
    }

    .grid-allday-row[data-pinned] {
      top: var(--calendar-card-grid-band-top, 0px);
    }
  }

  /* What scrolls under the pinned rows is brought into view below them, by focus or by a search
     ring, rather than at the area's top edge under them: the hours, and the band while it
     scrolls under the head alone. A margin on what scrolls rather than a padding on the area,
     which would also apply to what is pinned and scroll the area back to its top whenever the
     head's day button or a pinned banner took focus. The card writes the height of what is pinned
     on the area, and none while nothing is. Asking the head for that as well, a sibling of what
     scrolls, had a browser style every event anew whenever a day or an event came or went. So had
     asking the band in front of what it holds, for a day of another view whose name is pinned: the
     pinned band sets the height to nothing for itself instead. */
  .grid-day-body *,
  .grid-allday-row * {
    scroll-margin-top: var(--calendar-card-pinned-head-height, 0px);
  }

  .grid-allday-row[data-pinned] {
    --calendar-card-pinned-head-height: 0px;
  }

  .grid-day-header {
    min-width: 0;
  }

  /* A day in lanes with its lanes' names under its date (lane_headers): each over its own slice of
     the hours, at the foot of the header, so every day's names share a line whatever its date
     draws. A name stands beside its avatar and is cut where it doesn't fit; where fewer than about
     three letters of it would, the avatar stands alone and the name is left to a screen reader. */
  .grid-day-named {
    min-width: 0;
    display: flex;
    flex-direction: column;
    justify-content: space-between;
  }

  .grid-lane-heads {
    display: grid;
    padding-block-end: 4px;
  }

  .grid-lane-heads > .lane-header {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-content: start;
    align-items: center;
    gap: 0 4px;
    padding-inline: calc(var(--calendar-card-grid-event-gap) + 2px);
    font-size: var(--calendar-card-font-size-event);
    line-height: 1.5;
  }

  .grid-lane-heads .lane-label {
    grid-column: 1;
    font-size: 0.667em;
  }

  /* Cut at its own end, whichever way the card reads, and beside its avatar all the same. */
  .grid-lane-heads .lane-name {
    display: block;
    grid-column: 2;
  }

  .grid-lane-heads > .lane-header:dir(ltr) > .lane-name {
    text-align: left;
  }

  .grid-lane-heads > .lane-header:dir(rtl) > .lane-name {
    text-align: right;
  }

  .grid-lane-heads .lane-unmarked > .lane-name {
    grid-column: 1 / -1;
  }

  @container (max-width: 4em) {
    .grid-lane-heads > :not(.lane-unmarked) > .lane-name {
      position: absolute;
      width: 1px;
      height: 1px;
      margin: 0;
      clip-path: inset(50%);
    }
  }

  /* ----- A card too low for the dates and the band -----

     Where a height of its own leaves less than two hours under them (GridRoom.low), each date
     takes one line, its weekday and number, and a count of the day's all-day items stands beside it
     in place of the band. The month is left to a screen reader. */

  /* The dates' line of 20px as it is drawn (utils/text-zoom.ts), and 2px on either side. */
  .grid-low {
    --calendar-card-grid-low-line: calc(4px + 20px * var(--calendar-card-text-zoom, 1));
  }

  /* Where the column is too narrow for all of it, the weekday goes, never a digit: it wraps onto a
     line of its own, which wrap-reverse puts under the number's, out of the one line shown. */
  .grid-low .column-date-content {
    display: flex;
    flex-wrap: wrap-reverse;
    align-items: center;
    align-content: flex-end;
    gap: 24px 4px;
    height: var(--calendar-card-grid-low-line);
    overflow: hidden;
    white-space: nowrap;
  }

  .grid-low .column-date-content::before {
    content: none;
  }

  /* Holds the number's line as tall as the row, with the weekday beside it or gone. */
  .grid-low .column-date-content::after {
    content: '';
    height: var(--calendar-card-grid-low-line);
    margin-inline-start: -4px;
  }

  .grid-low .column-date-content .weekday,
  .grid-low .column-date-content .day {
    font-size: 14px;
    line-height: 20px;
  }

  .grid-low .column-date-content .day:not(.today-tile) {
    min-height: 0;
  }

  .grid-low .column-date-content .month {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }

  .grid-low .grid-day-header {
    display: flex;
    align-items: center;
  }

  .grid-low .column-day-header {
    flex: 0 1 auto;
    min-width: 0;
    padding-bottom: 0;
  }

  .grid-low .grid-day-header > .grid-more {
    flex: none;
    height: 24px;
    font-size: min(14px, 1em);
    z-index: 3;
  }

  .grid-head > .column-week-number {
    justify-self: start;
    margin-bottom: 2px;
  }

  /* ----- All-day band ----- */

  /* Its own nested grid so banners can span day columns while the band as a whole
     spans the outer grid's full width. The row template is set inline from the number
     of rows the packing actually needed, or one for a new all-day event the card is
     adding on days without one (renderGridGroupedEvents), so an empty band costs no
     height. */
  .grid-allday-band {
    display: grid;
    row-gap: 2px;
    /* Clear space for each rule plus the same 2px of breathing room at each end, so the
       banners sit evenly between the two rules whatever widths the user gave them. The
       rules are drawn at z-index 3 and would otherwise cut across the first and last
       banner.

       One property per edge, because the two rules are separate options now:
       day_header_separator_width above, allday_band_line_width below. A single frame width
       doubled for the lower edge was right only while the lower rule was a fixed multiple
       of the upper one, and it would silently mis-pad the band the moment either moved.

       The fallback is 0px rather than a width on purpose: the properties are written on
       every grid, so reaching a fallback means the whole custom-property chain is broken,
       and 2px of plain inset is a better thing to fail to than a frame's worth of padding
       around rules that are not there. */
    padding-block-start: calc(var(--calendar-card-grid-band-top-width, 0px) + 2px);
    padding-block-end: calc(var(--calendar-card-grid-band-bottom-width, 0px) + 2px);
    /* Above the vertical day rules, which now run through this row: a spanning banner has
       to paint over them or it reads as chopped into days. See the ladder above. */
    z-index: 2;
    /* Keeps the rows at their own height should anything else in its row be taller. */
    align-content: start;
  }

  /* One day's band in its lanes (backlog item 773): a column a lane, each under its lane's name and
     as wide as the lane's events in the hours: the gaps are what keeps those off their lane's edges
     and each other. */
  .grid-band-lanes {
    grid-column: 2;
    display: grid;
    gap: 2px calc(2 * var(--calendar-card-grid-event-gap));
    align-content: start;
    padding-inline: var(--calendar-card-grid-event-gap);
  }

  .grid-banner {
    display: flex;
    align-items: center;
    /* The card sets box-sizing only where a box needs it, not globally. These
       positioned grid boxes combine percentage sizing with padding or borders, so
       content-box would add the decoration outside the geometry the renderer wrote. */
    box-sizing: border-box;
    min-width: 0;
    padding: 1px 6px;
    /* A pill, and the ends are load-bearing rather than decoration: a fully rounded end
       is what says the event genuinely starts or ends there. The two continuation rules
       below square an end back off to the block radius wherever it does not, so the
       shape carries the same claim the arrow marks do — readable at a glance, before
       anyone looks for a glyph. Clamped to half the height by the browser, so the value
       only has to be larger than any banner can be tall.

       🚨 No accent bar, unlike every other event surface in the card. A banner already
       carries its calendar's color as its whole fill, so a bar on top of that said nothing
       a reader could not see — and when it was a border, against a rounded cap it curved
       into a crescent, which read as a second shape stuck to the pill rather than as an
       edge. macOS Calendar draws none either. The timed blocks keep theirs: they are tinted
       at 20% and need a bar to name the calendar. */
    border-radius: 999px;
  }

  /* A day's "+N more" in the all-day band: on its own row, as tall as a banner, its text in the
     banner title's size and line height with the banner's padding around it, so a row it opens is
     a banner's height and a day with one lines up with its neighbors. Drawn as a month's is. */
  .grid-more {
    box-sizing: border-box;
    justify-self: stretch;
    min-width: 0;
    padding: 1px 0;
    overflow: hidden;
    border: none;
    border-radius: 4px;
    background: none;
    font: inherit;
    font-size: var(--calendar-card-font-size-event);
    line-height: 1.2;
    color: var(--secondary-text-color);
    white-space: pre;
    cursor: pointer;
    display: flex;
    align-items: center;
  }

  .grid-more > * {
    flex: none;
  }

  /* Its padding, which gives way too, after the words, where a long number needs it. */
  .grid-more:not([data-ends])::before,
  .grid-more:not([data-ends])::after {
    content: '';
    flex: 0 1 6px;
  }

  /* The words give way before the number does, which cut would say a smaller count. Where they
     don't fit whole they fall to a second line, under the empty box that holds the first, and
     that line is out of sight. */
  .grid-more > .grid-more-words {
    display: flex;
    flex: 0 1000 auto;
    flex-wrap: wrap;
    align-content: start;
    min-width: 0;
    height: calc(1.2 * var(--calendar-card-text-em, 1em));
    overflow: hidden;
  }

  .grid-more-words::before {
    content: '';
    height: calc(1.2 * var(--calendar-card-text-em, 1em));
  }

  @media (hover: hover) {
    .grid-more:hover {
      background-color: ${EVENT_WASH_HOVER};
    }
  }

  .grid-more:active {
    background-color: ${EVENT_WASH_PRESSED};
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    @media (hover: hover) {
      .grid-more:hover {
        background-color: ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX};
      }
    }

    .grid-more:active {
      background-color: ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX};
    }
  }

  .grid-more:focus {
    outline: none;
  }

  /* The count beside a low card's date, whole whatever its digits. */
  .grid-more[data-ends] {
    position: relative;
    flex: none;
    min-width: 24px;
    padding-inline: 3px 5px;
    overflow: visible;
    font-weight: 500;
    justify-content: flex-end;
  }

  /* Its press reaches a little under its row. */
  .grid-more[data-ends]::after {
    content: '';
    position: absolute;
    inset: 0 0 -4px;
  }

  .grid-more:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  /* Squared back off where the event carries on past the window edge. Logical corners,
     so the squared end follows the text direction the same way the marks below do. */
  .grid-banner.continues-before {
    border-start-start-radius: 4px;
    border-end-start-radius: 4px;
  }

  .grid-banner.continues-after {
    border-start-end-radius: 4px;
    border-end-end-radius: 4px;
  }

  /* The banner's only text, so it carries event_font_size and the banner around it does not,
     as .summary carries it in a timed block. Both used to, and a relative size applied
     twice: 1.5em drew a banner title at 2.25x. */
  .grid-banner-title {
    font-size: var(--calendar-card-font-size-event);
    font-weight: var(--calendar-card-font-weight-event, 500);
    line-height: 1.2;
    color: var(--calendar-card-color-event);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    /* Room at its inline edges; see "Marks above and below the line". */
    padding-inline: var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room));
  }

  /* One line, cut along the inline axis for its ellipsis; see "Marks above and below the
     line". A flex item of the banner, so it keeps the min-width: 0 a hidden overflow gave it. */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .grid-banner-title {
      overflow-x: clip;
      overflow-y: visible;
      min-width: 0;
    }
  }

  /* In Grid, a banner's label leads its title inside it, inline, so a banner too narrow for both cuts it
     with the title's ellipsis rather than dropping it whole (bannerTitle in grid.ts). A banner is
     one line of text high, as a Month line is, so its picture stays the text's height whatever
     label_image_size says; the day's panel and the List rows draw rows, which take it. Each part
     is followed by a real space, so a banner named by its text reads "Anna Vacation" rather than
     "AnnaVacation", and a merged duplicate's "Anna Ben"; the parts give up their own gaps for it. */
  .grid-banner-label {
    --calendar-card-label-image-size: 1em;
  }

  .grid-banner-label > * {
    margin-inline-end: 0;
  }

  /* A picture or an icon is centered on the title's capitals, as the emoji and words beside it
     are (backlog item 496). vertical-align: middle centers it on half the x-height, which sat it
     about a tenth of the text's size low; raising its bottom edge by half the cap height less half
     its own height centers it instead, inside the line, so the banner keeps its height. The icon
     is made a box of the same 1em, its inner icon a block, so the one rule fits both. Where the
     cap unit is not known, 0.7em stands in for the cap height. */
  .grid-banner-label > .label-image,
  .grid-banner-label > .label-icon {
    vertical-align: -0.15em;
    vertical-align: calc(0.5cap - 0.5em);
  }

  .grid-banner-label > .label-icon {
    display: inline-block;
    --ha-icon-display: block;
  }

  /* The event runs past the window edge. Drawn as content rather than as a border so
     it travels with the text direction. The marks are read from custom properties, with these
     marks as their fallbacks, so a right-to-left banner can point them the other way. */
  .grid-banner.continues-before .grid-banner-title::before {
    content: var(--calendar-card-banner-carry-before, '\\25C2\\00A0');
  }

  .grid-banner.continues-after .grid-banner-title::after {
    content: var(--calendar-card-banner-carry-after, '\\00A0\\25B8');
  }

  /* Reading right to left, an event carries on to the left of the window and comes in from its
     right, so the marks point that way: the glyphs are no mirrored characters, and the
     left-to-right ones would point back at the banner's own title. A grid's banner and a
     month's bar alike, since the bar is the banner. */
  .grid-banner:dir(rtl) {
    --calendar-card-banner-carry-before: '\\25B8\\00A0';
    --calendar-card-banner-carry-after: '\\00A0\\25C2';
  }

  /* A timed event drawn as a banner (multiday_banners): its start time, its title and its end
     time, with the end pushed to the banner's far end so each time sits in its own day's
     column and needs no date.

     The banner takes the event font size itself, and its title and times inherit it, so the
     container queries below measure in the same em the text is set in. Applied to the title
     as well as the banner, a relative size would compound, as the note on .grid-banner-title
     says; inherit takes the banner's computed size, which is the one the title had.

     Positioned for .grid-event-accessible, the empty element carrying the banner's name. */
  .grid-banner-timed {
    position: relative;
    container: calendar-card-grid-banner / inline-size;
    font-size: var(--calendar-card-font-size-event);
  }

  .grid-banner-timed .grid-banner-title {
    font-size: inherit;
  }

  .grid-banner-content {
    display: flex;
    flex: 1 1 auto;
    align-items: center;
    gap: 0.5em;
    min-width: 0;
  }

  .grid-banner-time {
    flex: none;
    font-size: inherit;
    line-height: 1.2;
    color: var(--calendar-card-color-event);
    white-space: nowrap;
  }

  .grid-banner-time-end {
    margin-inline-start: auto;
  }

  /* The times give way before the title: first the end, then the start, so a narrow banner
     still names its event. Measured in the banner's own width, so a banner spanning five
     narrow columns keeps its times where a one-day banner beside it drops them. The widths
     are the times, the gap and a few words of title, and 12-hour readings are longer.
     An event shorter than a day, which stands here for want of a lane, keeps its start at any width:
     without it, it would read as an all-day one, and its title is cut instead.
     Without container queries, before Safari 16, the times always show. */
  @container calendar-card-grid-banner (width < 12em) {
    .grid-banner-two-times .grid-banner-time-end {
      display: none;
    }
  }

  @container calendar-card-grid-banner (width < 8em) {
    .grid-banner-content:not(.grid-banner-short) .grid-banner-time {
      display: none;
    }
  }

  @container calendar-card-grid-banner (width < 16em) {
    .grid-banner-long-times.grid-banner-two-times .grid-banner-time-end {
      display: none;
    }
  }

  @container calendar-card-grid-banner (width < 11em) {
    .grid-banner-long-times:not(.grid-banner-short) .grid-banner-time {
      display: none;
    }
  }

  /* A banner's event length (show_duration), after its title: "Weekend away (3 days)". The
     banner carries the event font size, as a timed one does, so the container query below
     measures in the em the text is set in, and the title inherits it rather than compounding a
     relative size. The length goes before anything else in a narrow banner, the times included,
     and never cuts the title short or is cut itself: below the widths here it is not drawn. The
     mark that the event carries on past the window follows the length while it is drawn, so it
     stays at the banner's end. Widths are the length's words and a few words of title; 12-hour
     times are longer. Without container queries, before Safari 16, the length always shows. */
  .grid-banner-lasts {
    container: calendar-card-grid-banner / inline-size;
    font-size: var(--calendar-card-font-size-event);
  }

  .grid-banner-lasts .grid-banner-title {
    font-size: inherit;
  }

  .grid-banner-duration {
    flex: none;
    margin-inline-start: 0.35em;
    font-size: inherit;
    font-weight: var(--calendar-card-font-weight-event, 500);
    line-height: 1.2;
    color: var(--calendar-card-color-event);
    white-space: nowrap;
  }

  .grid-banner-timed .grid-banner-duration {
    margin-inline-start: 0;
  }

  .grid-banner-lasts.continues-after .grid-banner-title::after {
    content: none;
  }

  .grid-banner-lasts.continues-after .grid-banner-duration::after {
    content: var(--calendar-card-banner-carry-after, '\\00A0\\25B8');
  }

  @container calendar-card-grid-banner (width < 10em) {
    .grid-banner-duration {
      display: none;
    }

    .grid-banner-lasts.continues-after .grid-banner-title::after {
      content: var(--calendar-card-banner-carry-after, '\\00A0\\25B8');
    }
  }

  @container calendar-card-grid-banner (width < 20em) {
    .grid-banner-timed .grid-banner-duration {
      display: none;
    }

    .grid-banner-timed.grid-banner-lasts.continues-after .grid-banner-title::after {
      content: var(--calendar-card-banner-carry-after, '\\00A0\\25B8');
    }
  }

  @container calendar-card-grid-banner (width < 24em) {
    .grid-banner-long-times .grid-banner-duration {
      display: none;
    }

    .grid-banner-lasts.continues-after .grid-banner-long-times .grid-banner-title::after {
      content: var(--calendar-card-banner-carry-after, '\\00A0\\25B8');
    }
  }

  /* ----- Time body ----- */

  .grid-day-body {
    position: relative;
    min-width: 0;
  }

  /* What of a day lies past the hours in view, counted at either end of them: over the events and
     both now lines, under the rows pinned above. The layer is the day's, so where the hours scroll
     each count stays at its end of what is seen of the day. */
  /* While the dates over a new grid's hours are measured (_sizeHours). */
  .grid-container[data-unlaid] > :is(.grid-axis, .grid-day-body) {
    display: none;
  }

  .grid-past {
    position: absolute;
    inset-block: 0;
    inset-inline-start: calc(100% * var(--lane, 0) / var(--lanes, 1));
    width: calc(100% / var(--lanes, 1));
    display: flex;
    flex-direction: column;
    align-items: center;
    pointer-events: none;
    z-index: 3;
  }

  .grid-past-mark {
    position: sticky;
    top: calc(var(--calendar-card-pinned-head-height, 0px) + 4px);
    display: flex;
    align-items: center;
    gap: 2px;
    max-width: calc(100% - 4px);
    margin: 4px 2px;
    padding: 0;
    padding-inline: 4px 7px;
    border: none;
    border-radius: 9px;
    background: var(--secondary-background-color, #e8eaed);
    color: var(--primary-text-color);
    box-shadow: 0 0 0 1px var(--calendar-card-background-color, var(--card-background-color));
    font: inherit;
    font-size: 11px;
    font-weight: 500;
    line-height: 18px;
    white-space: nowrap;
    cursor: pointer;
    pointer-events: auto;
    -webkit-tap-highlight-color: transparent;
  }

  @media (hover: hover) {
    .grid-past-mark:hover {
      background-image: linear-gradient(
        var(--calendar-card-wash-hover),
        var(--calendar-card-wash-hover)
      );
    }
  }

  .grid-past-mark:active {
    background-image: linear-gradient(
      var(--calendar-card-wash-pressed),
      var(--calendar-card-wash-pressed)
    );
  }

  .grid-past-mark[hidden] {
    display: none;
  }

  .grid-past-mark[data-end='after'] {
    top: auto;
    bottom: 4px;
    margin-top: auto;
  }

  /* Clear of the fade at the foot of the hours. */
  .whole-day .grid-past-mark[data-end='after'] {
    bottom: 14px;
  }

  .grid-past-mark[data-beside] {
    align-self: flex-end;
  }

  /* A finger's reach around it. */
  .grid-past-mark::after {
    content: '';
    position: absolute;
    inset: -5px;
  }

  .grid-past-mark > svg {
    flex: none;
    width: 12px;
    height: 12px;
    fill: currentColor;
  }

  .grid-past-mark:focus {
    outline: none;
  }

  .grid-past-mark:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: 1px;
  }

  /* An event that began before the hours in view keeps its words at the top of what is seen of it
     (grid-past.ts), as many lines as fit there. Its block clips without being a scroller of its own,
     which the words would stick to instead; where a browser can't, they scroll away as they are. */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .whole-day .grid-event[data-grid-cut],
    .whole-day .grid-event[data-grid-cut] > .grid-event-disclosure {
      overflow: clip;
    }

    .whole-day .grid-event[data-grid-cut] > .grid-event-disclosure > .event-content {
      position: sticky;
      top: calc(var(--calendar-card-pinned-head-height, 0px) + 2px);
      flex: none;
      height: auto;
      overflow: clip;
    }

    .whole-day .grid-event[data-grid-cut] > .grid-event-disclosure > .event-content > * {
      flex-shrink: 0;
    }
  }

  /* The blocks' own layer, exactly the size of the day body. It exists to be a size
     container: a raised block's backdrop repaints the hour rules, and has to size that copy
     to the band's height to land it on the real ones. 100cqh is that height, and a
     percentage cannot say it -- inside the backdrop, a percentage means the backdrop.

     A wrapper rather than the body itself, so the now line and its dot stay out of whatever
     the container does to painting. Chrome 155 makes no stacking context of a size
     container, but the specification once applied layout containment with it, which does;
     on the body that would trap both under the vertical day rules at z-index 1,
     which they are meant to cross. Here it could trap only the blocks, which carry
     no z-index of their own and already paint below those rules. */
  .grid-day-plane {
    position: absolute;
    inset: 0;
    container-type: size;
  }

  /* ----- A lane whose calendar failed -----

     Its part of each day is shaded under the blocks, and says once why, over them, in view under the
     rows pinned at the top however far the hours are scrolled. Neither takes a press but its Retry. */
  .grid-lane-untold,
  .grid-lane-says {
    position: absolute;
    top: 0;
    bottom: 0;
    inset-inline-start: calc(100% * var(--lane) / var(--lanes));
    width: calc(100% / var(--lanes));
    pointer-events: none;
  }

  .grid-lane-untold {
    background-color: color-mix(in srgb, var(--primary-text-color) 5%, transparent);
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .grid-lane-untold {
      background-color: rgba(128, 128, 128, 0.12);
    }
  }

  .grid-lane-says {
    z-index: 4;
    container-type: inline-size;
  }

  /* On a ground of its own, as the hours' rules and the now line would run through the words, and
     below where the hours fade out under the pinned rows. */
  .grid-lane-says > div {
    position: sticky;
    top: calc(var(--calendar-card-pinned-head-height, 0px) + 24px);
    display: flex;
    flex-direction: column;
    align-items: center;
    width: fit-content;
    max-width: 100%;
    margin: 8px auto 0;
    padding: 2px 6px;
    box-sizing: border-box;
    border-radius: 14px;
  }

  .grid-lane-says .lane-name {
    max-width: 100%;
    overflow: hidden;
    font-size: 12px;
    font-weight: 500;
    line-height: 16px;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .grid-lane-says .fetch-error-retry {
    pointer-events: auto;
  }

  /* ----- Weekend shading -----

     Grid only, and the option is grid-only too, so there is no shared property here and
     no rule for the other two views' day containers. A grid column stands the full height
     of the band whatever is in it, which is what makes the tint a stripe; a column-view
     column is only as tall as that day's events, so the same tint would end at a different
     height on every day and read as a rendering fault.

     Its own element rather than a background on the day body, because it spans the all-day
     band as well: see renderWeekendStripes. The weekend class stays on the header and the
     body regardless, since a card-mod rule targeting either predates this and still works.

     The fallback is transparent rather than a color: the renderer writes the property only
     when the resolved value paints something, so absence is the off state.

     The color itself is deliberately not a fixed gray. A theme token mixed down to a few
     percent darkens a light theme and lightens a dark one, which is what a weekend tint
     has to do to survive both. */
  .grid-weekend {
    background-color: var(--calendar-card-grid-weekend, transparent);
    pointer-events: none;
  }

  /* ----- Today's tint -----

     The weekend stripe's twin for today's column, off unless today_background_color is set:
     same rows, same rung, so it lies under the rules, the now lines and the blocks exactly as
     the weekend tint does. Where today is a weekend day the renderer leaves today out of the
     weekend run, so this replaces that tint rather than stacking a second translucent color
     on it. The fallback is transparent for the same reason as the weekend's. */
  .grid-today {
    background-color: var(--calendar-card-grid-today, transparent);
    pointer-events: none;
  }

  /* Absolute, because a block's position is its start time. min-height is what keeps a
     ten-minute event legible, and it belongs here rather than in the placement math:
     CSS resolves it against the band's real pixel height, which the geometry module
     deliberately does not know. */
  .grid-event,
  .grid-event-backdrop {
    position: absolute;
    /* See .grid-banner: height is a percentage of the time band, and padding/borders
       must live inside that percentage or events visually run past their end rule. */
    box-sizing: border-box;
    overflow: hidden;
    --calendar-card-grid-block-floor: 14px;
    --calendar-card-grid-block-min-height: min(var(--calendar-card-grid-block-floor), 100%);
    min-height: var(--calendar-card-grid-block-min-height);
    max-height: 100%;
    padding: 2px 4px;
    /* Where the text starts: the accent bar's 3px inset, the bar, then 3px clear of it, so
       the bar sits centered in its gutter. One expression, because three things have to
       agree on it: this padding, the compact disclosure's start and the continuation marks'
       start. The bar itself is absolutely positioned (.grid-event > .event-accent-bar). */
    --calendar-card-grid-text-start: calc(6px + var(--calendar-card-line-width-vertical));
    padding-inline-start: var(--calendar-card-grid-text-start);
    border-radius: 4px;
    /* No font-size: .summary inside carries event_font_size, as in list and column view.
       The block carried it too, so a relative size compounded three times on the way to
       the title (1.5em drew it at 3.375x), and the time, location, description, weather,
       progress bar and overflow label measured their own relative sizes against the event
       size. They now measure against the card's text, which the block passes down. So does
       an em written in vertical_line_width, as in list and column view, or in
       hour_line_width, as the hour rules themselves already did. Nothing needs the block
       to carry the event size: the rungs below query block height in px, and the title
       fitter reads the title's computed size. */
    line-height: 1.25;
    container: calendar-card-grid-event / size;
    /* The block's clearance from the hour rule it starts on and the one it ends at. The
       same gap it already keeps from its column edges, so a block clears its neighbors by
       one value on all four sides -- an event at 13:00 sits UNDER the 13:00 rule instead of
       hanging off it, the way macOS Calendar draws it.

       🚨 The two edges are NOT symmetric, and reading them as symmetric is what left a
       block flush against the rule above it for three releases. An hour rule is painted
       DOWNWARD from its boundary, occupying the first pixel of the hour it opens -- so a
       block placed one pixel past its own boundary lands on the rule's lower edge with no
       background between the two, while at the other end the next rule starts a pixel
       after the block stops and that gap is visible. Measured on the deployed build at
       one device pixel per CSS pixel: the rule painted at row 711 and the block's first
       row was 712, against a clear row 758 below a block ending at 757.

       So the upper clearance has to cover the rule's own thickness as well as the gap,
       and the lower one must not: adding it there would push the block a pixel clear of a
       rule it is already a pixel clear of.

       The renderer writes the two percentages and, per edge, an override where this default
       is wrong for that block. An edge the default fits -- a lone block on a rule -- says
       nothing and inherits it. The overrides:

       - A clipped edge writes 0px: the block is cut off there rather than ending there.
       - An edge off every rule keeps no rule allowance. A start there writes the gap alone,
         and an end there writes 0px. There is no line to clear, the allowance only stood
         the block a pixel below its own start time, and with no clearance below a block's
         height no longer depends on whether anything starts beneath it.
       - Two blocks that touch in time, one ending at the instant the next starts directly
         beneath it, are separated by one line instead of by both clearances, which added up
         to three pixels of empty grid that read as time passing. Off a rule the two cases
         above already make that line the gap. On one, the upper block writes 0px below and
         the lower one writes the larger of the rule width and the gap, so the rule itself
         is the seam and hour_line_width: 0 still leaves two blocks of one color apart.

       The composition lives in the stylesheet rather than in the
       renderer because the geometry module knows minutes and percentages and deliberately
       not pixels -- a percentage of a band whose height is still a custom property cannot
       express one pixel, so the two have to meet at the browser.

       Short blocks use the minimum-height floor. Clamp that marker upward at the band's
       end so final-second events stay visible without adding scroll overflow. */
    --calendar-card-grid-block-gap-above: calc(
      var(--calendar-card-grid-event-gap) + var(--calendar-card-grid-rule-width)
    );
    --calendar-card-grid-block-gap-below: var(--calendar-card-grid-event-gap);
    top: clamp(
      0px,
      calc(var(--calendar-card-grid-block-top) + var(--calendar-card-grid-block-gap-above)),
      calc(100% - var(--calendar-card-grid-block-min-height))
    );
    height: calc(
      var(--calendar-card-grid-block-height) - var(--calendar-card-grid-block-gap-above) - var(
          --calendar-card-grid-block-gap-below
        )
    );
  }

  .grid-event-accessible {
    position: absolute;
    inset: 0;
    pointer-events: none;
  }

  .grid-event-disclosure,
  .grid-event-disclosure .event-content {
    display: flex;
    flex-direction: column;
    min-height: 0;
    height: 100%;
  }

  .grid-event-disclosure .summary-row {
    --calendar-card-grid-title-eligible: 0;
    display: none;
    flex: 0 0 auto;
    min-height: 0;
    overflow: hidden;
    padding-inline: var(--calendar-card-event-row-room);
    margin-inline: calc(-1 * var(--calendar-card-event-row-room));
  }

  /* Flex: 0 0 auto, so the row is as tall as its title and hides nothing above or below it but
     marks; the block's own edge and the title's clamp do the cutting. See "Marks above and
     below the line". */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .grid-event-disclosure .summary-row {
      overflow-x: clip;
      overflow-y: visible;
    }
  }

  /* No hanging indent in a grid block: a wrapped line starts at the block's text edge, as
     an unlabeled title's does. List and column view hang wrapped lines under the first
     glyph, which reads as a column of text beside the label. A grid lane is a few words
     wide, so there the indent spends a label's width on every line and leaves the block's
     left edge ragged under the picture.

     Here rather than on the label rules, so it covers every label shape, a merged run of
     several included, without naming them: the hanging indent rules are each one class and
     one :has() argument, the same weight as this, and come earlier. */
  .grid-event-disclosure .summary {
    min-height: 0;
    padding-block: var(--calendar-card-summary-ink-room, 0px) 0;
    margin-top: calc(-1 * var(--calendar-card-summary-ink-room, 0px));
    padding-inline-start: var(--calendar-card-summary-inline-room);
    text-indent: 0;
  }

  .grid-event-disclosure .summary,
  .grid-event-disclosure .event-title {
    -webkit-line-clamp: var(--calendar-card-grid-title-lines-compact);
  }

  .grid-event-disclosure .event-title {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    overflow: hidden;
    --calendar-card-title-inline-room: var(--calendar-card-inline-room);
    /* Break at spaces, and inside a word only when that word cannot fit a line on its
       own. The default here inserted soft hyphens, so a lane-split block rendered
       Conference as Con-fer-en and read as three words. Plain normal is worse than
       either: a word wider than the block then overflows and is clipped horizontally,
       and because the clamp was never reached there is no ellipsis to say so — the
       block showed Conferen with the ce silently gone. break-word keeps every
       character on screen, which is the one property a calendar block cannot trade
       away, since an unreadable title is still identifiable and a truncated one is
       not. */
    overflow-wrap: break-word;
    word-break: normal;
    hyphens: manual;
  }

  /* Hides what passes its top and bottom only where it clamps: under a limit, or once the card
     cuts it (the cut rule below). See "Marks above and below the line". */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .grid-event-disclosure .event-title {
      overflow-x: clip;
      overflow-y: var(--calendar-card-title-overflow);
    }
  }

  /* One element per word, from splitTitleWords, and it replaces the break-word above for
     every word in a script written with spaces. break-word kept every character on screen,
     and in a lane narrower than one word that meant breaking inside it: three overlapping
     events at 1024px read "Quarte / rly / review" and "Sprin / t / plann". A word is now a
     unit the line breaks around, never inside, and one too wide for the block is cut and
     ends in an ellipsis -- "Quarte… / review" -- so the rest of the title still reads, and
     the cut is marked rather than silent, which is the failure the note above records.

     inline-block is what gives one word its own clip and its own ellipsis; nothing that
     stays inline can. max-width: 100% is the line's width, because the title is inline
     inside the summary when labels share its line, so a word never claims more than a
     whole line. top alignment is load-bearing: an inline-block that clips its overflow
     takes its bottom margin edge as its baseline, which would lift every word above the
     label beside it on the first line. Space between words stays a text node and is where
     the line breaks; splitTitleWords also splits after the hyphen in a compound so it can
     still wrap there.

     Scripts written without spaces (Han, kana, Thai and the like) are left as text, so
     break-word above still wraps them between characters. */
  .grid-event-disclosure .title-word {
    display: inline-block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    vertical-align: top;
    padding-inline: var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room));
  }

  /* A word clips for its own ellipsis, which is the inline axis alone. */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .grid-event-disclosure .title-word {
      overflow-x: clip;
      overflow-y: visible;
    }
  }

  /* A picture or icon label is centered on the title's text, as in list and column view,
     where the label and the title are both aligned middle. Top-aligned words sit higher
     than middle puts the label, so the label hung low: in WebKit its center sat 0.94px
     below the text's at the default 12px, and further at larger sizes. So where such a
     label shares the line, the words are aligned middle too, from the same baseline: the
     title goes back to the baseline, or middle would be measured from one the title's own
     middle had already moved. Middle places a box by its midpoint, so it is free of the
     bottom-edge baseline that rules out baseline above.

     Only for titles split into words and only while the words are inline-blocks; the fit
     modes that make them inline again leave the title as text, aligned middle like the
     label. Measured in WebKit, the label's center now sits 0.02px from the text's.
     Chromium places the words the same way under either rule, and draws text on whole
     pixels, which leaves it a fraction of a pixel off, by as much as in list view. */
  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .summary:not(.summary-scroll):has(> .label-icon, > .label-image):has(> .event-title .title-word)
    > .event-title {
    vertical-align: baseline;
  }

  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .summary:not(.summary-scroll):has(> .label-icon, > .label-image)
    .title-word {
    vertical-align: middle;
  }

  /* A text label is not broken inside a word, as a title word is not: a word too wide for its
     line is cut with an ellipsis, "Da…" for David in a narrow lane, rather than reading
     "Davi / d" above its title. The host marks only a label holding such a word
     (cutGridLabels in grid-title-fit.ts), so one whose words all fit is laid out as it always
     was. A marked label still wraps between its words and after a hyphen, so "Anna Workshop"
     reads "Anna / Works…": only the word that cannot fit is cut, at the end of its own line,
     where nothing is left to break it. The fitted title, which lays labels out on one line of
     their own, takes the mark off, and a block in a lane showing its labels alone puts it back
     where a text label is too wide for that line even at the smallest size
     (fitCompactGridTitles). An inline-block, as a title word is, for its own clip and ellipsis:
     no wider than the line, aligned top where its baseline would be its bottom edge, and keeping
     the room at its inline edges every box that cuts text keeps ("Marks above and below the
     line"), with its 4px gap to the title. Beside a picture or an icon it is aligned middle, as
     every label there is. */
  .grid-event-disclosure .calendar-label[data-grid-label-cut] {
    display: inline-block;
    max-width: 100%;
    overflow: hidden;
    text-overflow: ellipsis;
    overflow-wrap: normal;
    hyphens: manual;
    vertical-align: top;
    padding-inline: var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room))
      calc(4px - var(--calendar-card-inline-room));
  }

  /* One that reads against the card is cut at its own end, its gap to the title at its start. */
  .grid-event-disclosure
    .calendar-label:is([data-grid-label-cut='ltr'], [data-grid-label-cut='rtl']) {
    margin-inline: calc(4px - var(--calendar-card-inline-room))
      calc(-1 * var(--calendar-card-inline-room));
  }

  .grid-event-disclosure .calendar-label[data-grid-label-cut='ltr'] {
    direction: ltr;
  }

  .grid-event-disclosure .calendar-label[data-grid-label-cut='rtl'] {
    direction: rtl;
  }

  .grid-event-disclosure
    .summary:has(> .label-icon, > .label-image)
    > .calendar-label[data-grid-label-cut] {
    vertical-align: middle;
  }

  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .grid-event-disclosure .calendar-label[data-grid-label-cut] {
      overflow-x: clip;
      overflow-y: visible;
    }
  }

  /* A scrolling title whose text labels leave it no readable room beside them takes a line of
     its own below them, across the block, where it scrolls as it would anywhere. Beside them it
     was squeezed to nothing: in a 40px lane, "David" and no title at all. The labels are those
     reserveScrollingLabelWidths leaves unreserved (grid-title-fit.ts), so a run that leaves the
     title a useful start keeps its line beside it. They wrap between their words, never inside
     one, and a word too wide for its line is cut with "…", as beside a title that wraps
     (cutGridLabels). Only in the normal fit: the measuring, compact and blank fits lay the line
     out themselves. */
  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .summary-scroll:not([data-scroll-labels]):has(> .calendar-label:not(.label-emoji)) {
    flex-wrap: wrap;
  }

  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .summary-scroll:not([data-scroll-labels]):has(> .calendar-label:not(.label-emoji))
    > .event-title.title-scrollable {
    flex-basis: 100%;
  }

  /* The gap the last label keeps before the title, which is below it now. Each kind of label by its
     name, a lock among the icons: a universal selector behind a :has() had a browser style whole days
     anew, in every view, wherever a :has() of any kind was to be asked again. */
  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .summary-scroll:not([data-scroll-labels]):has(> .calendar-label:not(.label-emoji))
    > :where(.calendar-label, .label-icon, .label-image):has(+ .event-title) {
    margin-inline-end: 0;
  }

  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .summary-scroll:not([data-scroll-labels])
    > .calendar-label:not(.label-emoji) {
    min-width: 0;
  }

  /* The first word of a labeled title fits the rest of the label's line, and is cut with its
     own ellipsis when it is wider: "Birth… / lunch" beside a picture. Without this a word
     too wide for what the labels leave wraps below them, and the label sits alone on the
     first line. The host measures the label run, whatever shapes it holds, and publishes it
     only where the word's first character and an ellipsis fit beside it; see leadGridTitles
     in grid-title-fit.ts. Unset, this is the max-width every word has. */
  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .title-words
    > .title-word:first-child {
    max-width: calc(100% - var(--calendar-card-grid-title-label-run, 0px));
  }

  /* A title running past its block stops at the last line that fits whole, and that line
     ends in an ellipsis. For a title split into words the host marks the word to end on:
     it draws the ellipsis inside its own clip, narrowed to the room left on its line, and
     everything after it is taken out: words, and the runs of Han, kana or Thai text that
     sit among them, each in an element of its own so that it can be. So the cut is on a
     word boundary, or inside the one word when even that is too wide, and there is exactly
     one ellipsis either way: a word the clip shortens draws its own in place of this one.

     A line clamp is the obvious tool and does the wrong thing here, in Chromium and WebKit
     alike. It cannot shorten a word box, so to make room for its ellipsis it hides the last
     one, which left a picture label beside a bare ellipsis, or it draws the ellipsis past
     the edge where the block clips it in half. It is kept for the case it handles well, a
     line ending in text the browser breaks itself, which it shortens character by character,
     and only where that text leaves it room for its ellipsis without touching the word box
     before it. See cutGridTitleLines in grid-title-fit.ts.

     After the first-word rule and as specific, so a cut on the first word wins. */
  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .title-words
    > .title-word[data-grid-title-cut] {
    max-width: var(--calendar-card-grid-title-cut-room);
  }

  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .title-words
    > .title-word[data-grid-title-cut]::after {
    content: '\\2026';
  }

  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .title-words
    > .title-word[data-grid-title-cut]
    ~ * {
    display: none;
  }

  /* The clamp half of the cut, for a title ending in text rather than in a word. Outranks
     every rung, container queries included, and only ever matches or tightens one: the host
     counts the lines inside whatever clamp the rung already set.

     The padding goes too. An unlabeled title is its own clamping box, and its 2px of bottom
     padding sits inside the clip, so the top of the first hidden line showed through it as a
     sliver under the title. A labeled title clamps on the summary, which has none here. */
  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .summary[data-grid-title-lines],
  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure
    .summary[data-grid-title-lines]
    > .event-title {
    -webkit-line-clamp: var(--calendar-card-grid-title-fit-lines);
    padding-bottom: 0;
    overflow-y: hidden;
    --calendar-card-summary-ink-room: 0.375em;
    --calendar-card-title-ink-room: 0.375em;
  }

  /* Clamp the whole title line. A grid summary has no padding of its own, so the room above its
     first line is the title's whole room. */
  .grid-event-disclosure .summary:not(.summary-scroll):has(> .event-title:not(:only-child)) {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    --calendar-card-summary-ink-room: var(--calendar-card-title-ink-room);
  }

  /* The 2px an unlabeled title keeps under its text, for a labeled one. Grid's summary has no
     padding of its own, so the space under a title is the title's 2px of bottom padding, which
     an unlabeled title keeps because it is its own clamping box. A labeled title is inline in
     the summary, where bottom padding takes no room, so its text sat a fraction of a pixel above
     the row below it, and an emoji in it touched a progress bar there. Not for a cut title:
     the cut drops the padding, through which the next line showed (the cut rule above). Nor in
     the short-block fallback, whose one-line summary has no padding at all (the compact rules
     below): there the 2px counted against the few pixels the title is fitted into, and a
     labeled 15-minute block was left blank. Nor where the block has no room for it: the host
     sets data-grid-title-gap='yielded' wherever these 2px alone would cost a row or a line,
     because they are spacing and the row is content. A one-hour block at hour_height: 36px lost its time
     row to them. See applyGridDisclosureSafety. */
  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank'],
      [data-grid-title-gap='yielded']
    )
    .grid-event-disclosure
    .summary:not(.summary-scroll):not([data-grid-title-lines]):has(
      > .event-title:not(:only-child)
    ) {
    padding-bottom: 2px;
  }

  /* The same 2px for the titles that drop their own: a scrolling one beside a label, to center on
     it, and a cut one, so the next line cannot show through. Without it the title sat as close
     to the time as a wrapped line of the time does, and closer than the weather's 2px margin
     (backlog item 681). A margin, outside the cut; it gives way as the padding above does, and
     where no row is left below the title. */
  .grid-event:not(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank'],
      [data-grid-title-gap='yielded'],
      [data-grid-title-alone]
    )
    .grid-event-disclosure
    .summary:is(.summary-scroll:has(> :not(.event-title)), [data-grid-title-lines]) {
    margin-bottom: 2px;
  }

  /* The same 2px under every other title, its own bottom padding, given way on the same terms.
     Kept, it cost a one-hour block on the hour its time row at hour_height: 35px or 36px, the
     Family Hub's, while one starting at a quarter past, 2px taller for clearing no hour line,
     kept it. A labeled title is inline, where the padding takes no room, so this changes
     nothing there. */
  .grid-event[data-grid-title-gap='yielded'] .grid-event-disclosure .event-title {
    padding-bottom: 0;
  }

  .grid-event-disclosure
    .summary:not(.summary-scroll):has(> .event-title:not(:only-child))
    > .event-title {
    display: inline;
    --calendar-card-title-ink-room: 0px;
    --calendar-card-title-inline-room: 0px;
  }

  /* A grid title carries its own direction (dir="auto", see renderEventTitle in leaves.ts),
     so that a title running against the dashboard is cut at its own end. That would also
     move an uncut title to its own side, a Hebrew title hugging the right of a block on an
     English dashboard, apart from the time beneath it. These keep it on the dashboard's
     side, as every other line of the block is. text-align: match-parent says the same in
     one line and does not work: Chromium resolves it against the title's own direction.
     :dir() reads the document's dir attribute, which Home Assistant sets with its own
     direction. A labeled title is inline, so the summary aligns it and these do nothing. */
  .grid-event-disclosure .summary:dir(ltr) > .event-title {
    text-align: left;
  }

  .grid-event-disclosure .summary:dir(rtl) > .event-title {
    text-align: right;
  }

  .grid-event-disclosure .label-icon,
  .grid-event-disclosure .label-image {
    unicode-bidi: isolate;
  }

  .grid-event-disclosure .time-location,
  .grid-event-disclosure .time,
  .grid-event-disclosure .location,
  .grid-event-disclosure .description,
  .grid-event-disclosure .event-weather {
    flex: 0 0 auto;
  }

  /* The detail rows run to the block's own padding, as its title and time already do. The
     12px end gutter list and column view keep broke words a block fits: "Bring" split as
     "Brin" / "g" in blocks 58 to 69px wide. */
  .grid-event-disclosure .location,
  .grid-event-disclosure .description,
  .grid-event-disclosure .event-weather {
    margin-inline-end: 0;
  }

  .grid-event-disclosure .time,
  .grid-event-disclosure .time-actual,
  .grid-event-disclosure .time-text {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Room at the inline edges of the two that clip; see "Marks above and below the line". The
     row keeps the 12px end margin every .time has, less the room. */
  .grid-event-disclosure .time {
    padding-inline: var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room))
      calc(12px - var(--calendar-card-inline-room));
  }

  .grid-event-disclosure .time-actual {
    padding-inline: var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room));
  }

  /* The time row is one line wide by measurement (grid-time-fit.ts), so only its inline axis is
     cut; see "Marks above and below the line". */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .grid-event-disclosure .time,
    .grid-event-disclosure .time-actual {
      overflow-x: clip;
      overflow-y: visible;
    }
  }

  .grid-event-disclosure .time {
    flex-wrap: nowrap;
  }

  /* The title keeps 2px already. Add the time's half-leading beyond that at larger fonts,
     in its own em so relative authored sizes are resolved only once. Spacing yields first. */
  .grid-event:not([data-grid-title-gap='yielded'])
    .grid-event-disclosure
    .time-location
    > .time:first-child {
    margin-top: max(0px, calc(0.1em - 2px));
  }

  .grid-event-disclosure .time .time-actual .time-text {
    overflow: visible;
    text-overflow: clip;
    white-space: normal;
  }

  /* Grid is the only view that forbids the time from wrapping, so it is the only one where
     a too-narrow row has to end somewhere rather than flow onto a second line. Left alone
     it ends mid-glyph: the span carrying the time inherits display: -webkit-box from the
     time_max_lines rule, and a -webkit-box cannot draw a text-overflow ellipsis at all,
     while the clamp that would draw its own is none at the shipped default of 0. The
     result is a flat vertical cut through a digit — "10:00 - 12" with the colon of the
     second time sheared in half.

     This is a backstop now rather than the primary defense, and it is worth saying why it
     is still here. grid-time-fit.ts measures the row against its block and hides it rather
     than let it be cut, so in a settled layout nothing reaches this rule. What it covers
     is the frame between a resize and the measurement that follows it, where the class
     from the previous layout is still on the element and the block beneath it has already
     changed width. A sheared glyph for one frame is a rendering artifact; without this
     rule it is a sheared glyph that persists until something else provokes a re-measure.

     Note also that an ellipsis is not neutral inside a clock reading. "🕐 10:00 - 1…" on
     an event ending at 12:00 does not read as truncated, it reads as ending at one o'clock
     — which is why the fit ladder drops the whole end time rather than trimming it, and
     why this rule is not allowed to become the way a narrow row is handled.

     Blockifying the span in grid restores the ellipsis and costs nothing, because the
     clamp it replaces cannot act here: display: block is what -webkit-line-clamp needs and
     does not get, so this path's time_max_lines clamp is off in grid whatever the option
     says. The other path, a time folded with its countdown, is reset in the next rule.

     🚨 That used to be argued from white-space instead -- "nowrap pins this text to one
     line, so no line count above one is reachable" -- and the wrapped rung made the
     premise false without touching the conclusion. Two lines are now reachable in grid.
     The conclusion survives because it never depended on the line count: this rule is
     unconditional within .grid-event-disclosure, so the clamp is disabled on a wrapped row
     and an unwrapped one alike. Nor could it reach the second line if it were on, since
     that line is a sibling block box rather than a line box of this element.

     So time_max_lines: 1 does not collapse the wrapped rung, and should not. The second
     line is an authored structural break chosen by the fit ladder against the block's own
     height, not text that wrapped because it ran out of room -- verified live by setting
     the option on the card and watching the row stay at two lines. Note the ellipsis
     declarations on .time and .time-actual above cannot do this job — the first has no
     inline content of its own and the second is a flex container, and text-overflow
     applies to neither.

     The end time sits inside this span rather than beside it, so the child combinator here
     does not reach it and it keeps flowing inline — on every rung but one. The wrapped
     rung blockifies it deliberately, under .grid-time-wrap, and carries its own overflow
     and text-overflow because of it; see that rule below before concluding from this
     paragraph that .time-end is never a block. That nesting is still what lets the ladder
     hide an end time without blockifying anything.

     Scoped to .grid-event-disclosure deliberately. Outside grid the same span keeps
     white-space: normal and an .time-actual that does not hide its overflow, so it wraps
     instead of slicing; list and column were measured at zero clipped rows and must stay
     that way. .time-text keeps its own path, which wraps by design so a folded countdown
     breaks inside itself. */
  .grid-event-disclosure .time .time-actual > span:not(.time-text):not(.allday-badge) {
    display: block;
    text-overflow: ellipsis;
    padding-top: 0;
    margin-top: 0;
  }

  /* time_max_lines has a second clamp path the rule above never reaches. With a countdown
     showing, the time sits inside .time-text and is clamped by the .time-text > span rule,
     whose display and line count both come from these two properties. Grid lets that span
     wrap (white-space: normal, so the countdown can break inside itself), and a -webkit-box
     time there threw the fit ladder off: at time_max_lines: 1 the row was measured as not
     fitting and hidden, so a block with a countdown lost its time entirely, at any width.

     Resetting the properties to what time_max_lines: 0 writes, rather than overriding the
     two declarations that read them, keeps both paths in one place and leaves every grid
     row exactly as it renders with the option unset. That is what makes the option inert
     here, which is how VIEW_SCOPE describes it. */
  .grid-event-disclosure {
    --calendar-card-time-display: inline;
    --calendar-card-time-max-lines: none;
    --calendar-card-time-overflow: visible;
    --calendar-card-time-ink-room: 0px;
    --calendar-card-time-inline-room: 0px;
  }

  /* The event starts before or ends after the visible band. */
  .grid-event.clipped-top,
  .grid-event-backdrop.clipped-top {
    border-start-start-radius: 0;
    border-start-end-radius: 0;
  }

  .grid-event.clipped-bottom,
  .grid-event-backdrop.clipped-bottom {
    border-end-start-radius: 0;
    border-end-end-radius: 0;
  }

  /* The marks start where the text starts, 3px clear of the accent bar, which runs on to the
     clipped edge itself. */
  .grid-event.clipped-top::before,
  .grid-event.clipped-bottom::after {
    content: '';
    position: absolute;
    inset-inline: var(--calendar-card-grid-text-start) 4px;
    border-block-start: 1px dashed currentColor;
    opacity: 0.45;
    pointer-events: none;
  }

  /* The continuation dashes sit ON the block's own edge, not inside it. Both offsets are
     0 and both marks are drawn with border-block-start, which is what makes the pair
     symmetric in painted rows despite reading asymmetrically: the pseudo-element's height
     is its border and nothing else, so top: 0 paints the block's FIRST row and bottom: 0
     paints its LAST — the border sits at the top of a one-pixel box whose bottom is on the
     block's bottom edge.

     🚨 The pixel they used to be inset by is the whole defect. Measured on the deployed
     build at one device pixel per CSS pixel, on a clipped block in a 07:00-21:00 band: at
     bottom: 1px the dash row was 1 above the closing rule with a row of block background
     between them, so a mark meaning "this event continues" read as a second, fainter line
     beside the grid line. At bottom: 0 the dash row IS the rule row.

     Which is only legible because the rules are translucent. The closing rule and the
     band's lower rule are both z-index 3 and paint over the blocks, so an opaque rule
     would hide the mark rather than carry it; the shipped grays are a color-mix at half
     strength, so the dashes composite through. Where the cadence draws no closing rule the
     dashes stand alone on the block's last row, which is the honest answer there. */
  .grid-event.clipped-top::before {
    top: 0;
  }

  .grid-event.clipped-bottom::after {
    bottom: 0;
  }

  /* A grid block is always a box, tinted or not: it has corners, a hover wash, and an
     outline when raised. So its accent bar always sits inside it, 3px from the start edge and
     from the top and bottom, round at both ends, whatever event_background_opacity says:
     the tint switch the list and column bars read does not apply here, and grid blocks never
     join. Where the event runs past the
     visible hours the bar runs on to that edge with a square end, as the block's own corners
     square off there: the event does not end, so neither does its bar. */
  .grid-event > .event-accent-bar {
    inset-inline-start: 3px;
    inset-block: 3px;
    border-radius: 999px;
  }

  .grid-event.clipped-top > .event-accent-bar {
    inset-block-start: 0;
    border-start-start-radius: 0;
    border-start-end-radius: 0;
  }

  .grid-event.clipped-bottom > .event-accent-bar {
    inset-block-end: 0;
    border-end-start-radius: 0;
    border-end-end-radius: 0;
  }

  /* A grid block keeps its focus ring as its own outline, inset 2px, and the outline paints
     under the block's positioned children. The bar sits 3px clear of it everywhere but a
     clipped edge, where it runs on to the edge itself and crossed the ring there for its own
     width. While the block has keyboard focus the bar stops at the ring's inner edge
     instead; the ring is what has to read as whole then. The 2px is the ring's width
     (.event-interactive:focus-visible), not the bar's inset. */
  .grid-event.clipped-top.event-interactive:focus-visible > .event-accent-bar {
    inset-block-start: 2px;
  }

  .grid-event.clipped-bottom.event-interactive:focus-visible > .event-accent-bar {
    inset-block-end: 2px;
  }

  .grid-event-disclosure .time,
  .grid-event-disclosure .location,
  .grid-event-disclosure .description,
  .grid-event-disclosure .event-weather,
  .grid-event-disclosure .progress-bar-row {
    display: none;
  }

  /* Container-query rungs are calibrated for the default typography. A theme or an explicit
     event_font_size can make a disclosed row taller than the rung that revealed it; the host
     measures that actual overflow and adds this class so no detail row is shown half-clipped.
     The time, location, description and weather rungs ask no height beyond the title's, so
     for those rows this is the whole decision. */
  .grid-event-disclosure .grid-event-detail-clipped {
    display: none !important;
  }

  @container calendar-card-grid-event (min-height: 19px) {
    .grid-event-disclosure .summary-row {
      --calendar-card-grid-title-eligible: 1;
      display: flex;
    }
  }

  @container calendar-card-grid-event (min-height: 36px) {
    .grid-event-disclosure .summary,
    .grid-event-disclosure .event-title {
      -webkit-line-clamp: var(--calendar-card-grid-title-lines-medium);
    }
  }

  /* The renderer deliberately knows only percentages; the browser alone knows whether a
     30-minute block became 24px or 44px in this card. Height container queries keep that
     pixel decision in CSS, inside the shadow root, so the geometry module never gains a
     hidden pixel scale.

     The rungs below move two independent things: which rows are revealed, and how many
     lines the title may take. Only the first is live in the shipped default. Title lines
     ride on title_max_lines, which defaults to 0 meaning unlimited, and an unlimited
     title resolves every rung to none — so by default the title simply wraps and the
     block's own overflow: hidden cuts it off at the bottom. The ladder of 1, 2 and 3
     lines applies only once a user sets a limit, and it is that configured case the
     clamp is written for: the title waits until one full row fits, adds a second line
     only when there is room, and yields back to one line when the time row appears.

     This rung is the one place a width also has to be asked about, because the two axes
     are independent: block height is duration times hour_height, block width is day width
     divided by the number of concurrent columns, so a two-hour event is the same 96px tall
     whether it is 400px or 37px wide. Height alone therefore reveals a time row into blocks
     that cannot hold one — a measured 29.2 by 89 block clears any height test and has 0.66px
     less than a bare "10:00" needs.

     But the width cannot be a number here. This rung used to carry and (min-width: 60px),
     measured at the shipped 12px type as the clock icon's 18px plus "10:00" plus an
     ellipsis, and it was right about all three of those figures and wrong about the
     question. Two things were wrong with it. It spent the first 18px of every row on a
     decorative clock — 39% of a 45.9px lane — before spending anything on the time, so a
     block with room for "10:00" three times over showed nothing. And the ellipsis it was
     calibrated around is a false statement inside a clock reading: at 72.9px the row
     painted "10:00 - 1…" for an event ending at 12:00, which reads as one o'clock. An
     ellipsis is honest on a title and a lie on a time.

     A constant also cannot follow time_font_size, a theme's type scale, a themed
     --calendar-card-icon-size-time, the hour's digit count ("9:00" is 6px narrower than
     "10:00") or a 12-hour locale, where the same row needs 69px rather than 48. So the
     width question moved to the host, which measures the row it is about to draw and gives
     up the icon, then the end time, before it gives up the row: see grid-time-fit.ts. The
     host publishes the answer as .grid-time-fits and this rung reads it, which is also why
     the reveal cannot be written as a container query — a container query condition cannot
     read a custom property, so there is no way to put a measured width back into this
     selector.

     The height went the same way. This rung opened at 40px, a margin from when the reveal
     was CSS-only, and once the host measured, the margin hid rows that fit: a one-hour event
     at hour_height: 40px, like a stacked block above an event covering it an hour in, has a
     33px box, and at event_font_size: 13px its title and time rows end 32.8px down it. The
     time was hidden and the title centered alone. Like the width, the answer moves with the
     type scale, so no constant is right in both directions.

     So the rung opens with the title's, at 19px, and applyGridDisclosureSafety measures the
     height: it withdraws the row wherever the block's content overflows with it, as it
     already did for enlarged text in taller blocks. A withdrawn row is display: none, a row
     its rollback restores sits wholly below a title that already overflows, and a stacked
     block's text box ends where the covering event begins and hides its overflow. So no
     time row is drawn under another event, and none is left half-clipped once the block is
     measured. Between a resize and the pass that follows it a stale class can show one for
     a frame, the same frame the width backstop above is written for. Below 19px there is
     no title row, and the title fitter's compact modes hide .time-location. */
  @container calendar-card-grid-event (min-height: 19px) {
    .grid-event-disclosure:where(.grid-time-fits) .time {
      display: block;
    }
  }

  /* Location, description and event weather open at the title's rung as well, for the same
     reason the time row does: the host measures the block and fits them, so a fixed height
     can only hide a row that fits. They used to wait for 72px, a margin from 9f8d9bde, when
     the reveal was CSS-only, and it outlived the measuring pass that made it unnecessary. At
     the shipped 12px type and the default 48px hour height, a 90-minute block has 66px of
     content and its title, time and a one-line location end 49px down it, yet the block drew
     its title and time and stopped; a location first appeared at 105 minutes.

     applyGridDisclosureSafety settles these rows as it settles the time: it clamps a row to
     the lines the block has left, then withdraws it, description first, then location, then
     weather, and the time last of all, so an extra row never costs the time its place. A
     wrapped end time gives way only to a row that is then drawn: one withdrawn anyway hands
     the line back. The title is cut against the block, and past its second line against the
     time (linesBesideTime), never against these rows, so revealing them earlier cannot
     shorten it either. The fit moves with event_font_size,
     hour_height, the theme and every *_max_lines, which is why it is measured rather than
     written here. */
  @container calendar-card-grid-event (min-height: 19px) {
    .grid-event-disclosure .location,
    .grid-event-disclosure .description,
    .grid-event-disclosure .event-weather {
      display: flex;
    }
  }

  /* Event weather wraps between its words and never inside one, as a title does. A word wider
     than the block's line runs past it instead, and applyGridDisclosureSafety measures that
     (grid-weather-fit.ts): it leaves the condition's words out, then the UV index, keeping the
     icon and the temperature, and the row where they do not fit either. Breaking inside a word
     drew a tall block in a narrow lane as "Par / tly / clo / udy", one fragment a line. A row
     the pass has not measured yet runs past its line for that frame, inside the block's clip. */
  .grid-event-disclosure .time-location .event-weather .event-weather-text {
    overflow-wrap: normal;
  }

  .grid-event-disclosure .event-weather[data-grid-weather-fit~='condition'] .weather-condition,
  .grid-event-disclosure .event-weather[data-grid-weather-fit~='uv'] .weather-uv-index {
    display: none;
  }

  .grid-event-disclosure .event-weather[data-grid-weather-fit='none'] {
    display: none;
  }

  /* The title yields its second line to the time row, but only from 40px, the threshold
     the reveal used to share. Below it the title keeps the two lines the 36px rung gave it,
     and the time appears only beside a title that took one, because the measuring pass
     withdraws it otherwise. That is a priority, not a fit, and measurement cannot settle
     it: the pass withdraws a time row that does not fit but never hands the title back the
     line the clamp took for it. Opening this with the reveal at 19px would cost a 36-39px
     block a title line whenever its time row is then withdrawn.

     The class sits on the clamp as well as on the reveal, so in a block too narrow for a
     time the title keeps its two lines instead of shortening for a row that never arrives.
     Writing it inside :where() is what lets that keep working: a plain .grid-time-fits
     would raise these selectors to 0,3,0 and beat the later 72px and 96px rungs, stranding
     a tall narrow block on the compact clamp. :where() contributes nothing, so source order
     decides, and this rung must follow the 36px one. */
  @container calendar-card-grid-event (min-height: 40px) {
    .grid-event-disclosure:where(.grid-time-fits) .summary,
    .grid-event-disclosure:where(.grid-time-fits) .event-title {
      -webkit-line-clamp: var(--calendar-card-grid-title-lines-compact);
    }
  }

  /* The end time is drawn inline, not inline-block, and that is load-bearing rather than
     tidy. .time span above makes every span in a time row an inline-block, and an
     inline-block is a block container: white space at the start of its first line is
     removed, so the separator this element leads with would vanish and the row would read
     "10:0012:00". An inline box is not the start of a line and keeps it.

     🚨 Resetting display alone is half the job, and the missing half was a visible defect.
     That same .time span rule also sets vertical-align: middle, which it is entitled to:
     on an inline-block that re-centers the box on the surrounding text. Taking the display
     back to inline does not take the alignment back with it, and on an inline box middle
     means something else -- the box center is aligned to the parent's baseline plus half
     its x-height, which is not where the parent's own text sits. The start time is an
     anonymous inline on that baseline, so the two halves of one clock reading end up on
     two baselines.

     Measured, because it is small enough to argue away: every one-line grid row on the
     dashboard, 74 of 74 across four views, drew its end time exactly 0.625px lower than
     its start. Injecting vertical-align: baseline on this element took all 74 to exactly
     zero, which is what makes this the cause rather than a plausible candidate.

     That count is a reading of one dashboard on 2026-09-20 and is deliberately not
     reproducible: the corpus changed days later when three capture cards stopped setting
     show_end_time: false, which moves the population of this very element. It is recorded
     as the evidence that settled a defect, not as a figure anyone should expect to obtain
     again. What survives is the A/B -- offset on every row with middle, zero on every row
     with baseline -- and that reproduces on any row that draws a split range.

     🚨 Deliberately NOT scoped to .grid-event-disclosure, though grid is the only view
     that can reach it today. .time-end is emitted only under splitTimeEnd, and grid.ts is
     its only caller -- so a grid-scoped rule is correct now and arms both traps above for
     the next view that sets that flag. Such a view would emit the element, inherit
     inline-block and middle from .time span, fall outside a scoped reset, and reproduce
     both the swallowed separator and the 0.625px split, with this paragraph sitting one
     file away explaining the whole thing for the case it happens to cover. The unscoped
     form costs nothing to check -- the element does not exist elsewhere, so the rule is
     inert everywhere else by construction -- and it is the correct default for any view
     that draws a split range, not a grid quirk. The rungs below still scope themselves to
     grid, because those are decisions the fit ladder makes and it only runs there.
     See tests/grid-dom.test.ts, which reconciles this against splitTimeEnd's callers. */
  .time .time-actual .time-end {
    display: inline;
    vertical-align: baseline;
  }

  /* An end carrying a duration (show_duration) holds its time and the duration as spans of their
     own, so the fit ladder can give up the time and keep the duration. Reset as the end is above,
     for the same two reasons: an inline-block reading would swallow the space it leads with. */
  .time .time-actual .time-end > .time-end-reading,
  .time .time-actual .time-end > .time-duration {
    display: inline;
    vertical-align: baseline;
  }

  /* The rungs of the fit ladder that give something up. All are set by the host, which
     measured this exact row rather than assuming a type scale - see grid-time-fit.ts. The
     icon goes first because the block's own position already says this is a time; the end
     time goes onto a second line next, where there is one to spare, and is given up
     altogether only after that, because the block's bottom edge already draws it. On a
     block running past midnight it does not, and the end goes with its day count, leaving
     the start. */
  .grid-event-disclosure.grid-time-no-icon .time .time-actual > ha-icon {
    display: none;
  }

  .grid-event-disclosure.grid-time-no-end .time .time-actual .time-end {
    display: none;
  }

  /* Rung 4: the end time goes and the duration after it stays, on the start's line. */
  .grid-event-disclosure.grid-time-no-end-reading .time .time-actual .time-end-reading {
    display: none;
  }

  /* A folded countdown that fits no line goes before the time does: where its separator cannot
     follow even the start time, where its words are wider than the lane, or where the block has
     no line to spare for words that no rung keeps beside the time. See grid-time-fit.ts. */
  .grid-event-disclosure.grid-time-no-countdown .time .time-actual .time-text > .time-countdown {
    display: none;
  }

  /* With its countdown left out, the time is a clock reading alone and must not break, as it
     cannot without one: .time-text wraps so a countdown can break inside itself, and its
     overflow-wrap split "10:00" into "10:0" and "0" where the reading fitted its lane to the
     pixel. Firefox lays out in sixtieths of a pixel, so that is a lane it meets. */
  .grid-event-disclosure.grid-time-no-countdown .time .time-actual .time-text {
    white-space: nowrap;
  }

  /* The wrapped rung, where the lane is too narrow for the range on one line but the block
     has a spare line to put the end time on. Blockifying this element is the whole
     mechanism: the outer span is already a block in grid, so making the end time a block
     too gives exactly two line boxes, decided here rather than by the browser. That matters
     more than it looks. white-space stays nowrap throughout, so the overflow-wrap:
     break-word inherited from .summary never gets a break opportunity and cannot shatter a
     clock reading into "10:0" / "0 -"; and with no break opportunity the separator cannot
     be orphaned onto a line of its own either. Both failure modes are removed by
     construction, not tuned around.

     The leading space the comment above works to preserve is stripped here, deliberately:
     that same block-container rule reads "- 12:00" rather than " - 12:00", which is what
     the second line wants. The inline rule is untouched for every other view and rung.

     Set by the host only where the row measured narrow enough AND the block had the height
     to spare - see grid-time-fit.ts and applyGridDisclosureSafety.

     🚨 overflow and text-overflow are both required here, and for the same reason the
     backstop above exists rather than for tidiness. Blockifying this element takes it out
     of its parent's line box, so the ellipsis declared on that parent stops reaching it and
     line two reverts to text-overflow's initial clip. Measured in the stale-class frame the
     backstop is written for -- the wrap class from the previous layout still on a block
     that has already narrowed -- line two rendered "- 12:" with the colon cut vertically in
     half, the exact artifact that rule prevents one line up. text-overflow alone does not
     fix it: it needs a scroll container on this element, because overflow: hidden lives on
     .time-actual and does not inherit. Both declarations were A/B'd live against the same
     row; with only text-overflow it still sheared.

     Line one needs nothing. Its text becomes an anonymous block box inside the outer span,
     and Chromium applies that span's ellipsis to it -- verified rather than assumed, in the
     same capture that caught line two. */
  .grid-event-disclosure.grid-time-wrap .time .time-actual .time-end {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    /* Room at its inline edges; see "Marks above and below the line". */
    padding-inline: var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room));
  }

  /* The wrapped rung of a time with a countdown folded into it. The countdown follows the end
     time and breaks wherever the line runs out, as the weather row's chips do, so the end time
     has to stay inline for it to follow: as a block, it ended its line, and the countdown
     started a third one with its dot. A line break before the end time puts it on its own line
     instead, and the space it leads with falls away at the start of that line, as the block's
     did. The fit ladder measured this shape, with the separator kept on the end time's line and
     the countdown's words left to flow (grid-time-fit.ts), so the end time and the separator
     after it fit their line. A row without a countdown keeps the block above. */
  .grid-event-disclosure.grid-time-wrap .time .time-actual .time-text .time-end {
    display: inline;
    overflow: visible;
    text-overflow: clip;
    padding-inline: 0;
    margin-inline: 0;
  }

  .grid-event-disclosure.grid-time-wrap .time .time-actual .time-text .time-end::before {
    content: '\\A';
    white-space: pre;
  }

  /* The countdown's words flow in whatever room the time leaves them, as the weather chips do,
     and like them they break inside a word only when one cannot fit a line on its own (the fit
     ladder used to hide such a row rather than let a word run past the lane), and are never
     hyphenated. The card hyphenates its text, and WebKit split "tomorrow" across the end of the
     time's line rather than move it whole to the next. */
  .grid-event-disclosure .time .time-actual .time-text > .time-countdown {
    overflow-wrap: break-word;
    hyphens: manual;
  }

  /* The progress bar earns its own rung. It is the one row here whose value is highest
     exactly while an event is short — a meeting happening right now — so it never waited for
     the 72px that location and description once did. It does not open with them at the
     title's rung either: it is drawn above the time rather than below it, so a bar the fit
     test keeps on its one forgiven pixel pushes the time past the block's edge, as measured
     below.

     48px is measured rather than reasoned. It was set when, in a browser at the shipped
     fonts, the title row was 18.8px and the row carrying the time plus the bar 27.4px, so the
     content needed 46.2px, rounded up. Note these rungs query the CONTENT box, because
     .grid-event sets container-type through the container shorthand with a size type, while
     the block's own 4px of vertical padding sits outside it — so a rung of 48 is reached by
     a block that measures 52px on screen. An earlier 52 here was picked from arithmetic and
     carried 6px of dead slack, which pushed the bar out of every one-hour event at any
     normal density.

     The rows have shrunk since, and lowering the rung looked as if it would bring the bar to
     a one-hour event. It cannot. Measured in Chromium, WebKit and Firefox at the default
     48px hour height, a one-hour block is 45px on screen and 41px of content, and its title,
     bar and time together need 41.8px: with the rung at 40px the bar appears and the time
     runs 0.8px past the block in all three. So the rung stays, a one-hour event draws its
     title and time and stops, and the bar arrives from about 52px of block. Measure again
     before moving it; these numbers drift with every row's spacing.

     Grid always renders the progress row first and keeps it hidden below this rung, so there
     the row after it is the first one drawn, and it takes the first row's spacing until the
     bar appears above it. */
  .grid-event-disclosure .time-location > .progress-bar-row:first-child + * {
    margin-top: 0;
  }

  @container calendar-card-grid-event (min-height: 48px) {
    .grid-event-disclosure .progress-bar-row {
      display: block;
    }

    .grid-event-disclosure .time-location > .progress-bar-row:first-child + * {
      margin-top: 2px;
    }
  }

  @container calendar-card-grid-event (min-height: 72px) {
    .grid-event-disclosure .summary,
    .grid-event-disclosure .event-title {
      -webkit-line-clamp: var(--calendar-card-grid-title-lines-medium);
    }
  }

  @container calendar-card-grid-event (min-height: 96px) {
    .grid-event-disclosure .summary,
    .grid-event-disclosure .event-title {
      -webkit-line-clamp: var(--calendar-card-grid-title-lines-expanded);
    }
  }

  /* Compact only: scale the group, not its query container. Positioned against the block's
     padding box, which is the whole block, so its start is the text start the padding gives
     the normal state. */
  .grid-event:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure {
    position: absolute;
    inset-block: 1px;
    inset-inline: var(--calendar-card-grid-text-start) 4px;
    height: auto;
    justify-content: center;
  }

  .grid-event.clipped-top:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure {
    inset-block-start: 2px;
  }

  .grid-event.clipped-bottom:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure {
    inset-block-end: 2px;
  }

  .grid-event:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .event-content {
    height: auto;
  }

  .grid-event[data-grid-title-fit] .summary-row {
    transform: translateY(var(--calendar-card-grid-title-shift, 0px));
  }

  .grid-event:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .summary-row {
    display: flex;
    overflow: visible;
  }

  .grid-event:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .summary {
    display: flex !important;
    align-items: center;
    min-width: 0;
    padding: 0;
    margin: 0;
    text-indent: 0;
    overflow: visible;
    white-space: nowrap;
    -webkit-line-clamp: unset;
    zoom: var(--calendar-card-grid-title-scale, 1);
  }

  .grid-event:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .summary
    > :not(.event-title) {
    flex: 0 0 auto;
    white-space: nowrap;
  }

  .grid-event:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .summary
    > .event-title {
    display: block !important;
    flex: 1 1 auto;
    min-width: 0;
    padding: 0 var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room));
    text-overflow: ellipsis;
    -webkit-line-clamp: unset;
    --calendar-card-title-ink-room: 0px;
  }

  /* A label that leaves its title no start is cut short to give it one: about four letters and the
     cut, or a shorter title whole. The label takes the rest, or is left out (below) where not even
     a letter of it fits there (fitCompactGridTitles in grid-title-fit.ts). */
  .grid-event:is([data-grid-title-fit='measuring'], [data-grid-title-fit='compact'])
    .summary
    > .calendar-label[data-grid-label-cut] {
    flex: 0 1 auto;
    min-width: 0;
  }

  .grid-event:is([data-grid-title-fit='measuring'], [data-grid-title-fit='compact'])
    .summary:has(> .calendar-label[data-grid-label-cut])
    > .event-title {
    flex: 1 0 4em;
    max-width: max-content;
  }

  /* One line, cut along the inline axis for its ellipsis and nowhere else. See "Marks above and
     below the line". */
  @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
    .grid-event:is(
        [data-grid-title-fit='measuring'],
        [data-grid-title-fit='compact'],
        [data-grid-title-fit='blank']
      )
      .summary
      > .event-title {
      overflow-x: clip;
      overflow-y: visible;
    }
  }

  /* The compact title is one line with one ellipsis at its end, as it was before titles
     were split into words. Inline words lay out exactly like the single text node they
     replaced, so a word that would cross the end is cut mid-word by that ellipsis rather
     than dropped whole, which is what an inline-block at a line's end would do. */
  .grid-event:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .title-word {
    display: inline;
    max-width: none;
    overflow: visible;
    vertical-align: baseline;
    padding-inline: 0;
    margin-inline: 0;
  }

  /* A fitted (compact) title scrolls with scroll_long_titles like any other one-line title,
     but its ellipsis above outranks the clip a moving title takes, and an ellipsis can hide an
     inline-block wider than its line whole, leaving "…" alone. So a fitted title that moves
     gives the ellipsis up, and keeps it while pending or with reduce motion on. Measuring and
     blank blocks hold the text still: one is being laid out, the other shows nothing. */
  @media (prefers-reduced-motion: no-preference) {
    .grid-event[data-grid-title-fit='compact']
      .summary
      > .event-title.title-scrollable.title-overflowing:not([data-title-motion='pending']) {
      text-overflow: clip;
    }
  }

  .grid-event:is([data-grid-title-fit='measuring'], [data-grid-title-fit='blank'])
    .event-title-scroll {
    display: inline !important;
    animation: none !important;
    transform: none !important;
    will-change: auto;
  }

  .grid-event:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .time-location {
    display: none;
  }

  .grid-event:is([data-grid-title-fit='measuring'], [data-grid-title-fit='blank']):not(
      [data-grid-title-labels]
    )
    .summary-row {
    visibility: hidden;
  }

  /* A blank block in a lane shows its labels alone, on the one line the fitted title would have
     had, where it has no room for a title (fitCompactGridTitles in grid-title-fit.ts). Grid view
     draws no lane headers, so a block's label is what says whose it is. Only the title, and
     anything in its row beside the summary, is hidden: nothing is made visible, so a block that
     is itself hidden, as a dropped event's origin is until the card refreshes, hides its labels
     with it. */
  .grid-event[data-grid-title-fit='blank'][data-grid-title-labels]
    :is(.summary > .event-title, .summary-row > :not(.summary)) {
    visibility: hidden;
  }

  /* Showing its labels alone, a block cuts a text label too wide for its one line
     (fitCompactGridTitles). The label then takes whatever room the labels before it leave, a
     picture's say, rather than a line of its own beside them, and the title, which is not
     shown, takes none. */
  .grid-event[data-grid-title-fit='blank'] .summary > .calendar-label[data-grid-label-cut] {
    flex: 0 1 auto;
    min-width: 0;
  }

  .grid-event[data-grid-title-fit='blank']
    .summary:has(> .calendar-label[data-grid-label-cut])
    > .event-title {
    flex: 0 0 0;
  }

  /* Where not even a letter and "…" of a text label fit beside a picture, an icon or an emoji,
     the text label is left out and the others are shown alone. */
  .grid-event[data-grid-title-fit='blank'] .summary > [data-grid-label-omitted] {
    display: none;
  }

  /* A text label and a private event's lock give way to the title, in every mode of the one-line
     fallback. */
  .grid-event .summary > :is(.private-lock, .calendar-label)[data-grid-label-omitted] {
    display: none;
  }

  /* ----- Cascaded overlaps -----

     overlap_layout: cascade draws a later event over part of a longer one. Two things
     make that safe, and both live here.

     A RAISED block is painted over an earlier one and hides it. It cannot simply be
     translucent like every other block: its tint would composite over the tint beneath, so a
     block stacked on its own calendar would darken and one stacked on another calendar
     would blend into a third color. The renderer draws a BACKDROP just before it, in the
     same box, which rebuilds what a block standing alone has under it -- the card, the
     weekend tint, the hour and slot rules -- and the block is then filled like any other,
     its tint landing on that copy. It matches a standalone block in color and ruling, and
     nothing of the block beneath shows. Never text, which the layout keeps out from under it.

     A sibling rather than a layer of the block, because the copied rules have to be sized
     to the band's height, which is 100cqh against .grid-day-plane. Inside the block, 100cqh
     would mean the block, which is a size container for its own text rungs. The copy is the
     real pattern (GRID_RULE_GRADIENTS), shifted up by the backdrop's own top: the same clamp
     .grid-event computes, restated in container units because a percentage in
     background-position does not mean the band. The renderer writes that top in cqh for
     the purpose; it is the same number it writes as a percentage for the block.

     🚨 The weekend tint and the rules are masked by the card color's own alpha, and that is
     what keeps a translucent card right. The card color is the backdrop's base, so on a card
     at 40% the base hides only 40% of what is beneath: the real rules and the real weekend
     tint still show through at 60%, and copies drawn at full strength on top made the lines
     visibly heavier inside a stacked block and the weekend tint lighter. Masked by the base's
     alpha, each copy adds exactly what the base took away. On an opaque card the mask is
     solid and changes nothing. The block beneath still shows through a translucent card at
     the same 60%; nothing in CSS can take that away, and it is what everything behind the
     card does too.

     The rules carry .grid-rules' own mask as well, in the same container units: the body's
     first row belongs to the band's frame rule, so the copy must not draw there either. Only
     a backdrop touching the body's top -- a clipped one -- ever reaches that row.

     It also carries a hairline outline in its own accent, at 20% strength. Two events
     from one calendar have identical fills, so a block stacked on another of its calendar
     otherwise has no edge at all, its accent bar sitting inside it. The accent rather than
     white or black,
     so the line reads as part of the event rather than as a frame around it. Drawn on the
     accessible layer's pseudo-element, which spans the block's padding box exactly, at
     z-index -1, which paints it over the fill and under the text like an inset shadow, so
     it takes no room from the text and none of the sizes below have to know about it.

     The outline runs around all four sides. While the bar was a border on the block's
     leading edge, that side was left to the bar, because an outline beside it read as a bar
     thicker than every unstacked block's; the bar now sits 3px inside the block, so the
     outline is the block's edge on that side as on the others. Only raised blocks carry any
     of this: a block beneath has nothing on top of it to be told apart from.

     A CONTENT-LIMITED block has part of it covered by a later one. Its text keeps to the
     uncovered part: above its first nested block, and before the first later block to its
     right. The renderer writes that part as two unitless ratios and the conversion to a
     size happens here, because it needs pixels the geometry module may not know -- the
     block's padding, the room its accent bar takes, and the gaps around it.

     The disclosure then becomes the size container instead of the block, so every rung
     below answers for the space the text really has. A block nothing covers keeps the
     container on itself, exactly as before.

     Across, the text's chrome is the same in both states: the text start, the 4px padding
     at the end and the column gap on either side (--calendar-card-grid-text-chrome). In the
     normal state 100% is the block's content box, so all of it is added back before scaling
     and taken off after. In the compact state the disclosure is positioned against the
     padding box, which is the whole block, so only the two gaps are added back, and all of
     the chrome is still taken off. Down, the normal state adds back the 2px padding above
     and below; the compact one is inset 1px above and below instead, which is what the 2px
     in its formula pays for. Every formula resolves to exactly the uncovered size at a
     ratio of 1. */
  /* The outline below sits at z-index -1, which only lands above the fill when the block
     is its own stacking context. Size containment alone does not make it one. */
  .grid-event-raised {
    isolation: isolate;
  }

  /* Shares .grid-event's box, so the two cannot be placed apart, and gives back what a
     block needs and a backdrop must not have: the size container would make 100cqh mean the
     backdrop instead of the band, and the padding would inset its layers. */
  .grid-event-backdrop {
    --calendar-card-grid-backdrop-base: var(
      --calendar-card-background-color,
      var(--card-background-color)
    );
    --calendar-card-grid-backdrop-rules-y: calc(
      -1 *
        clamp(
          0px,
          calc(var(--calendar-card-grid-raised-top) + var(--calendar-card-grid-block-gap-above)),
          calc(100cqh - min(var(--calendar-card-grid-block-floor), 100cqh))
        )
    );
    container: none;
    padding: 0;
    background-color: var(--calendar-card-grid-backdrop-base);
    pointer-events: none;
  }

  .grid-event-backdrop-ground,
  .grid-event-backdrop-rules {
    position: absolute;
    inset: 0;
  }

  .grid-event-backdrop-ground {
    -webkit-mask-image: linear-gradient(
      var(--calendar-card-grid-backdrop-base),
      var(--calendar-card-grid-backdrop-base)
    );
    mask-image: linear-gradient(
      var(--calendar-card-grid-backdrop-base),
      var(--calendar-card-grid-backdrop-base)
    );
  }

  .grid-day-body.weekend .grid-event-backdrop-ground {
    background-color: var(--calendar-card-grid-weekend, transparent);
  }

  /* Today's tint, repainted the same way, and only where it is set. Unset, the first rule
     resolves to transparent, which a weekday's ground already was, and the second falls back
     to the weekend tint, which a weekend day's already was; so a card without the option
     paints what it painted before it. Set, it wins on a weekend day too, as the stripe does. */
  .grid-day-body.today .grid-event-backdrop-ground {
    background-color: var(--calendar-card-grid-today, transparent);
  }

  .grid-day-body.today.weekend .grid-event-backdrop-ground {
    background-color: var(
      --calendar-card-grid-today,
      var(--calendar-card-grid-weekend, transparent)
    );
  }

  .grid-event-backdrop-rules {
    background-image: ${GRID_RULE_GRADIENTS};
    background-size: 100% 100cqh;
    background-position: 0 var(--calendar-card-grid-backdrop-rules-y);
    background-repeat: no-repeat;
    -webkit-mask-image: linear-gradient(
      to bottom,
      transparent 0 var(--calendar-card-grid-rule-width),
      #000 var(--calendar-card-grid-rule-width)
    );
    mask-image: linear-gradient(
      to bottom,
      transparent 0 var(--calendar-card-grid-rule-width),
      #000 var(--calendar-card-grid-rule-width)
    );
    -webkit-mask-size: 100% 100cqh;
    mask-size: 100% 100cqh;
    -webkit-mask-position: 0 var(--calendar-card-grid-backdrop-rules-y);
    mask-position: 0 var(--calendar-card-grid-backdrop-rules-y);
    -webkit-mask-repeat: no-repeat;
    mask-repeat: no-repeat;
  }

  .grid-event-raised > .grid-event-accessible::before {
    content: '';
    position: absolute;
    inset: 0;
    z-index: -1;
    box-sizing: border-box;
    border: 1px solid
      color-mix(in srgb, var(--calendar-card-event-accent-bar-color, transparent) 20%, transparent);
    border-radius: 4px;
    pointer-events: none;
  }

  .grid-event-raised.clipped-top > .grid-event-accessible::before {
    border-start-start-radius: 0;
    border-start-end-radius: 0;
  }

  .grid-event-raised.clipped-bottom > .grid-event-accessible::before {
    border-end-start-radius: 0;
    border-end-end-radius: 0;
  }

  /* Without color-mix() (Safari before 16.2) the shorthand above is invalid, and a raised block
     loses its edge against the one it overlaps. The accent cannot be made translucent there, so
     the edge is a neutral gray at the mix's strength. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    .grid-event-raised > .grid-event-accessible::before {
      border: 1px solid rgba(128, 128, 128, 0.2);
    }
  }

  .grid-event.grid-event-content-limited {
    container: none;
  }

  .grid-event.grid-event-content-limited .grid-event-disclosure {
    --calendar-card-grid-text-gaps: calc(
      var(--calendar-card-grid-block-gap-above) + var(--calendar-card-grid-block-gap-below)
    );
    --calendar-card-grid-text-gutters: calc(2 * var(--calendar-card-grid-event-gap));
    --calendar-card-grid-text-chrome: calc(
      var(--calendar-card-grid-text-start) + 4px + var(--calendar-card-grid-text-gutters)
    );
    container: calendar-card-grid-event / size;
    height: calc(
      var(--calendar-card-grid-text-block-ratio, 1) *
        (100% + 4px + var(--calendar-card-grid-text-gaps)) -
        (4px + var(--calendar-card-grid-text-gaps)) - var(--calendar-card-grid-text-below, 0px)
    );
    width: calc(
      var(--calendar-card-grid-text-inline-ratio, 1) *
        (100% + var(--calendar-card-grid-text-chrome)) - var(--calendar-card-grid-text-chrome)
    );
    overflow: hidden;
    /* Room at its inline start, where the block's own padding lies beyond it, for the first
       letter of each row; see "Marks above and below the line". Its end is where the block
       covering this one begins, and stays the edge of the text. */
    padding-inline-start: var(--calendar-card-grid-block-room);
    margin-inline-start: calc(-1 * var(--calendar-card-grid-block-room));
  }

  .grid-event.grid-event-content-limited:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure {
    inset-block-end: auto;
    inset-inline-end: auto;
    height: calc(
      var(--calendar-card-grid-text-block-ratio, 1) * (100% + var(--calendar-card-grid-text-gaps)) -
        (2px + var(--calendar-card-grid-text-gaps)) - var(--calendar-card-grid-text-below, 0px)
    );
    width: calc(
      var(--calendar-card-grid-text-inline-ratio, 1) *
        (100% + var(--calendar-card-grid-text-gutters)) - var(--calendar-card-grid-text-chrome)
    );
  }

  /* A to-do's circle at its end leaves no title's room beside it (circledLayout in grid.ts): the
     text starts under the circle, across the whole event, in a space of its own the fitting never
     sees. What leads the title, its avatar or its first label, stays beside the circle. */
  .grid-event-under-todo {
    --calendar-card-grid-text-below: var(--calendar-card-grid-text-under);
  }

  .grid-event.grid-event-under-todo .grid-event-disclosure {
    position: relative;
    overflow: visible;
    inset-block-start: var(--calendar-card-grid-text-below);
    padding-inline-start: 0;
    margin-inline-start: 0;
  }

  .grid-event.grid-event-under-todo:is(
      [data-grid-title-fit='measuring'],
      [data-grid-title-fit='compact'],
      [data-grid-title-fit='blank']
    )
    .grid-event-disclosure {
    position: absolute;
  }

  .grid-event.grid-event-under-todo[data-grid-title-fit] .grid-event-lead {
    margin-block-start: 1px;
  }

  .grid-event-lead {
    position: absolute;
    inset-block-start: calc(
      var(--calendar-card-grid-todo-middle) - var(--calendar-card-grid-text-below) - 2px
    );
    inset-inline-start: 0;
    display: flex;
    max-width: calc(100% - 24px);
    overflow: hidden;
    font-size: var(--calendar-card-font-size-event);
    line-height: 1.2;
    white-space: nowrap;
    transform: translateY(-50%);
  }

  .past-event .grid-event-lead {
    opacity: var(--calendar-card-past-event-opacity, 0.6);
  }

  .grid-event-lead > :not(:first-child) {
    display: none;
  }

  /* Beside the circle, where an event is no taller: the letters there is room for. */
  .grid-event.grid-event-beside-todo .grid-event-disclosure {
    --calendar-card-grid-text-chrome: calc(
      var(--calendar-card-grid-text-start) + var(--calendar-card-grid-text-gutters)
    );
  }

  .grid-event.grid-event-beside-todo[data-grid-title-fit='blank']:not([data-grid-title-labels])
    .summary-row {
    visibility: inherit;
  }

  .grid-event.grid-event-beside-todo[data-grid-title-fit='blank'] .summary > .event-title {
    text-overflow: clip;
  }

  /* Stands in for events the column had no room to draw. Dashed so it reads as a
     placeholder rather than as an event in its own right.

     A narrow strip, sized for its count by grid-overflow-strip.ts, so the count gets the
     full width rather than a block's text padding. A count wider still, two digits in a
     large font, is let out past the dashes rather than clipped: a +12 cut down to a +1
     would undercount what is hidden, and that is the one thing this block exists not to
     do. */
  .grid-event-overflow {
    display: flex;
    align-items: center;
    justify-content: center;
    padding-inline: 0;
    overflow: visible;
    border: 1px dashed var(--secondary-text-color);
    background: transparent;
    color: var(--secondary-text-color);
  }

  .grid-event-overflow-label {
    font-size: var(--calendar-card-font-size-time);
    white-space: nowrap;
  }

  /* It opens the day's panel, and the whole strip is what a press answers. */
  button.grid-event-overflow-label {
    position: absolute;
    inset: 0;
    margin: 0;
    padding: 0;
    overflow: visible;
    border: none;
    border-radius: inherit;
    background: none;
    font-family: inherit;
    font-weight: inherit;
    line-height: inherit;
    color: inherit;
    text-align: center;
    cursor: pointer;
  }

  @media (hover: hover) {
    button.grid-event-overflow-label:hover {
      background-color: ${EVENT_WASH_HOVER};
    }
  }

  button.grid-event-overflow-label:active {
    background-color: ${EVENT_WASH_PRESSED};
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    @media (hover: hover) {
      button.grid-event-overflow-label:hover {
        background-color: ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX};
      }
    }

    button.grid-event-overflow-label:active {
      background-color: ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX};
    }
  }

  button.grid-event-overflow-label:focus {
    outline: none;
  }

  button.grid-event-overflow-label:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  /* ===== The now indicator =====

     Four parts, all in one color: --calendar-card-grid-now-ink, the now ink a list row writes
     "Now" in (.event-now, above), mixed from the now_color Grid resolves, which the renderer
     writes as --calendar-card-grid-now-color: time_grid's now_color, else the card's own. Darker
     than the stored color on a light card and lighter on a dark one, so the pill's time, written
     in the page's background color, and both lines stand off the card in either.

       .grid-now-pill   on the hour axis, the current time in the page's color on the ink,
                        hiding the hour labels it covers (.grid-axis-pill .grid-axis-label,
                        below); its end meets the first day's leading rule, where the lines begin
       .grid-now-rail   a faint line at the same height across every day of the window, from
                        the pill on, so the pill and today's line read as one line through the week
       .grid-now-line   today's own line, solid, from its dot to the column's end
       .grid-now-dot    centered on today's leading day rule; left out where today is the first
                        day and the pill is drawn, since the line then starts at the pill

     Drawn only while the window holds today and the time is inside the band; elsewhere none of
     it is.

     Every part is centered on the time. The two lines are borders rather than filled boxes:
     a browser rounds a border's width to whole device pixels once, and a box's edges each on
     its own, so a filled line came out a device pixel thicker at some minutes than at others
     where the scale is not whole. Both have the same top in boxes of the same height, so they
     round alike and meet without a step.

     The dot and the pill are taller than the line by a multiple of 2px, so half of that is whole
     pixels and they round as the line does; where round() is missing or wrong (Chrome before
     125, Safari before 17) the pill can sit half a pixel off it.

     A border's width is rounded down, so below 1.34 device pixels a CSS pixel 1.5px would be a
     single one, too thin to see from across a room on a tablet at 1.33. There it is two, and on
     a screen at about 1 it is the one it would be, written as such so it is centered. */
  .grid-container {
    --calendar-card-grid-now-width: 1.5px;
    --calendar-card-grid-now-faint: 0.15;
    --calendar-card-grid-now-pill-height: 1.26em;
  }

  @media (max-resolution: 1.34dppx) {
    .grid-container {
      --calendar-card-grid-now-width: 1.7px;
    }
  }

  @media (max-resolution: 1.19dppx) {
    .grid-container {
      --calendar-card-grid-now-width: 1px;
      --calendar-card-grid-now-faint: 0.2;
    }
  }

  @supports (width: round(1px, 2px)) and (contain-intrinsic-size: 1px) {
    .grid-container {
      --calendar-card-grid-now-pill-height: calc(
        var(--calendar-card-grid-now-width) +
          round(1.26em - var(--calendar-card-grid-now-width), 2px)
      );
    }
  }

  /* Over everything the hours draw: the blocks with their text, accent bars, faces and rings, the
     to-dos, the vertical day rules at z-index 1, and at z-index 3 with the rule closing the hours,
     which comes before it in the grid and would cover it in the last minute. One line, so nothing
     of it can stand a pixel off the rest. Under what opens over the grid: the rows pinned above the
     hours, a crammed grid's pinned axis, and an event while a drag moves it (below). It takes no
     press.

     It starts at the dot's center, half the gutter before the column, which on the first day is
     the pill's end, and runs past the column's end across the gutter and over the next day's
     rule. The last day has no rule after it, and the renderer sets --calendar-card-grid-now-end
     to 0px there, so it ends at its own edge. */
  .grid-now-line {
    position: absolute;
    inset-inline: calc(-0.5 * var(--calendar-card-grid-gap, 0px))
      calc(-1 * var(--calendar-card-grid-now-end, var(--calendar-card-grid-gap, 0px)));
    margin-top: calc(-0.5 * var(--calendar-card-grid-now-width));
    border-top: var(--calendar-card-grid-now-width) solid var(--calendar-card-grid-now-ink);
    pointer-events: none;
    z-index: 3;
  }

  /* What a press in the hours holds, an event it draws or moves or a to-do it moves, floats over the
     line until it is let go, coming after it in the day, ringed in its own color. The card marks
     what it draws it into (GridEditsController._paintWanted). A to-do's marker or pill comes as .grid-carried. */
  .grid-new-event[data-lifted] > .grid-event,
  .grid-new-event[data-lifted] > .grid-event-backdrop {
    z-index: 3;
  }

  .grid-new-event[data-lifted] > .grid-event {
    --calendar-card-state-color: var(--calendar-card-event-accent-bar-color);
  }

  .grid-new-event[data-lifted] > :is(.grid-event, .grid-banner),
  .grid-new-event[data-lifted] .grid-carried {
    box-shadow: 0 0 0 1px var(--calendar-card-state-color);
  }

  /* When it starts, after the title, where it has no time row to say so: a block its fit left none
     (markUntimed), and a to-do's marker. The time is never cut; the title gives way to it on the
     one line they share. In the color of the event's own times, a to-do's in the secondary ink. */
  .grid-new-event[data-lifted] > .grid-event[data-untimed] .summary-row::after,
  .grid-new-event[data-lifted] .grid-carried::after {
    content: '· ' var(--calendar-card-grid-carried-time);
    flex: none;
    white-space: nowrap;
    color: var(--secondary-text-color);
    zoom: var(--calendar-card-grid-carried-scale, 1);
  }

  .grid-new-event[data-lifted] > .grid-event[data-untimed] .summary-row::after {
    margin-inline-start: 0.3em;
    font-size: var(--calendar-card-font-size-event);
    line-height: inherit;
    color: var(--calendar-card-color-time);
  }

  /* Too narrow for both, as a lane of a phone's day: the time alone, smaller where it is wider still
     (fitCarriedTime). */
  .grid-new-event[data-lifted] > .grid-event[data-untimed~='alone'] .summary {
    display: none !important;
  }

  .grid-new-event[data-lifted] > .grid-event[data-untimed~='alone'] .summary-row::after,
  .grid-new-event[data-lifted] .grid-carried[data-untimed]::after {
    margin-inline-start: 0;
    content: var(--calendar-card-grid-carried-time);
  }

  .grid-new-event[data-lifted] > .grid-event[data-untimed] .summary-row {
    display: flex;
    justify-content: flex-start;
    align-items: center;
    visibility: visible;
  }

  .grid-new-event[data-lifted] > .grid-event[data-untimed] .summary {
    flex: 0 1 auto;
    width: auto;
    min-width: 0;
    white-space: nowrap;
  }

  /* Nothing under the title, which would lift it off the time's line. */
  .grid-new-event[data-lifted] > .grid-event[data-untimed] :is(.summary, .event-title) {
    padding-block-end: 0 !important;
  }

  /* Where even the time alone is too wide, its bar gives way before its size does, as a to-do's ring. */
  .grid-new-event[data-lifted] > .grid-event[data-untimed~='bare'] {
    --calendar-card-grid-text-start: 3px;
    padding-inline-end: 1px;
  }

  .grid-new-event[data-lifted] > .grid-event[data-untimed~='bare'] > .event-accent-bar {
    display: none;
  }

  .grid-new-event[data-lifted] > .grid-event[data-untimed] .event-title {
    display: block;
    min-width: 0;
    text-overflow: ellipsis;
  }

  .grid-new-event[data-lifted] > .grid-event[data-untimed] .title-word {
    display: inline;
    max-width: none;
  }

  /* Under the pinned rows none of it is drawn, whatever their ground: a transparent card's hides
     nothing, and the line would run through the all-day events. The line's own place in the
     scrolling area, less the pinned rows' height, times all four parts, so they go together as the
     line meets the rows. Without named scroll timelines (Safari before 26) it is as hidden as what
     else scrolls there. */
  @supports (timeline-scope: --a) {
    .grid-container {
      timeline-scope: --calendar-card-now;
    }

    .grid-now-line {
      view-timeline: --calendar-card-now block;
      view-timeline-inset: var(--calendar-card-pinned-head-height, 0px) 0px;
    }

    .grid-head[data-pinned] ~ .grid-now-pill-track,
    .grid-head[data-pinned] ~ .grid-now-rail,
    .grid-head[data-pinned] ~ .grid-day-body > .grid-now-line,
    .grid-head[data-pinned] ~ .grid-day-body > .grid-now-dot {
      animation: calendar-card-now-under-head linear both;
      animation-timeline: --calendar-card-now;
      animation-range: exit 0% exit 100%;
    }
  }

  @keyframes calendar-card-now-under-head {
    to {
      visibility: hidden;
    }
  }

  /* The dot that marks which column the line belongs to, centered on the day's leading rule:
     the gutter's middle, half the gutter before the column. Over the blocks and the day rules.
     8px taller than the line, so the two round alike. */
  .grid-now-dot {
    --calendar-card-grid-now-dot: calc(var(--calendar-card-grid-now-width) + 8px);
    position: absolute;
    inset-inline-start: calc(
      -0.5 * (var(--calendar-card-grid-gap, 0px) + var(--calendar-card-grid-now-dot))
    );
    width: var(--calendar-card-grid-now-dot);
    height: var(--calendar-card-grid-now-dot);
    margin-top: calc(-0.5 * var(--calendar-card-grid-now-dot));
    border-radius: 50%;
    background: var(--calendar-card-grid-now-ink);
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
    /* A hairline of the card's own color around it, so the dot stands off the day rule it sits
       on and off an event's fill. */
    box-shadow: 0 0 0 1px var(--calendar-card-background-color, var(--card-background-color));
    pointer-events: none;
    z-index: 2;
  }

  /* The faint line across every day, one element over all of them, from where the pill ends, the
     first day's leading rule (below). On today's line's rung, over the events, the to-dos and the
     rule closing the hours: beneath the events it was gone wherever one lay over another, since
     such a block is drawn on an opaque ground. A small share of the color, so the text it crosses
     stays easy to read, the same on past and future days, and a little more where the line is a
     single pixel wide. Before the day bodies in
     the grid, so today's line and an event a drag moves are over it. */
  .grid-now-rail {
    grid-column: 2 / -1;
    grid-row: 4;
    position: relative;
    pointer-events: none;
    z-index: 3;
  }

  .grid-now-rail::before {
    content: '';
    position: absolute;
    inset-inline: 0;
    top: var(--calendar-card-grid-now-top);
    margin-top: calc(-0.5 * var(--calendar-card-grid-now-width));
    border-top: var(--calendar-card-grid-now-width) solid var(--calendar-card-grid-now-ink);
    opacity: var(--calendar-card-grid-now-faint);
    pointer-events: none;
  }

  /* The time, bold at the hour labels' size, in the page's color on the ink, as tall as a
     label's line and a quarter, and fully rounded. Tabular digits, so it holds one width as the
     minutes change.

     It keeps the axis where the hour labels put it. Its end meets the first day's leading rule,
     half the gutter past the axis, where the lines begin, and it reaches back past the labels into
     the card's inline padding, which the events area keeps unclipped in Grid for it
     (.grid-view:not(.days-scroll) .content-container). Kept inside the axis vertically at the
     band's ends.

     Its place across is set on .grid-now-pill-anchor around it, a zero-width strip down the axis,
     and its room in the sizer on .grid-now-pill-sample around its copy there, both in the axis's
     own font: the gutter and the card's padding may be written in em, which on the pill itself
     would be the time's em, not the grid's. */
  .grid-now-pill,
  .grid-now-pill-sample > span {
    font-size: var(--calendar-card-font-size-time);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    line-height: var(--calendar-card-grid-now-pill-height);
    padding-inline: 0.33em;
    white-space: nowrap;
  }

  /* The axis's cell over the axis, widened by the pill's reach and end, so a clip both ways keeps
     it in the band. Inside the axis, which clipped top and bottom alone, Safari cut its start. */
  .grid-now-pill-track {
    position: relative;
    margin-inline: calc(-1 * var(--calendar-card-grid-pill-reach))
      calc(-1 * var(--calendar-card-grid-pill-end));
    overflow: hidden;
    pointer-events: none;
  }

  /* How far the pill may reach before the axis, into the card's padding: all of it but 3px, so it
     stands clear of the card's edge. A crammed grid's events area scrolls, which clips at its own
     edge where the axis starts, so there it may reach none. And how far past the axis it ends: at
     the first day's leading rule, half the gutter on, where the faint line and today's line
     begin. */
  .grid-container {
    --calendar-card-grid-pill-reach: calc(var(--calendar-card-grid-inset, 0px) - 3px);
    --calendar-card-grid-pill-end: calc(0.5 * var(--calendar-card-grid-gap, 0px));
  }

  ha-card.days-scroll .grid-container {
    --calendar-card-grid-pill-reach: 0px;
  }

  /* The pill-wide reading (22:58) in the axis's hidden sizer, less what the pill takes from beyond
     the axis: its reach, the axis's own padding and its end past the axis. At the shipped sizes
     that is about the width of an hour label, so the axis keeps the labels' width. Where it is
     not, a larger time font or a padding a theme took away, the axis widens just enough for the
     pill, whether or not today is shown, so paging never moves the days. */
  .grid-axis-sizer .grid-now-pill-sample {
    font-size: inherit;
    line-height: inherit;
    height: 0;
    margin-inline-start: calc(
      -1 *
        (
          var(--calendar-card-grid-pill-reach) +
            ${GRID_AXIS_PADDING_START_PX + GRID_AXIS_PADDING_END_PX}px +
            var(--calendar-card-grid-pill-end)
        )
    );
  }

  .grid-now-pill-anchor {
    position: absolute;
    inset-block: 0;
    inset-inline-end: 0;
    pointer-events: none;
  }

  .grid-now-pill {
    position: absolute;
    inset-inline-end: 0;
    top: clamp(
      0px,
      calc(var(--calendar-card-grid-now-top) - 0.5 * var(--calendar-card-grid-now-pill-height)),
      calc(100% - var(--calendar-card-grid-now-pill-height))
    );
    border-radius: 0.63em;
    background: var(--calendar-card-grid-now-ink);
    /* Printed without backgrounds too, as the lines are, which are borders. */
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
    /* The page's background rather than the card's, as the filled all-day pill's ink: the card's
       may be transparent, and the time would be drawn in nothing. */
    color: var(
      --primary-background-color,
      var(--calendar-card-background-color, var(--card-background-color))
    );
    text-align: center;
  }

  /* The faint line, and the line of a first day that is today, start where the pill ends. */
  .grid-now-rail {
    margin-inline-start: calc(
      var(--calendar-card-grid-pill-end) - var(--calendar-card-grid-gap, 0px)
    );
  }

  .grid-now-line-from-pill {
    inset-inline-start: calc(
      var(--calendar-card-grid-pill-end) - var(--calendar-card-grid-gap, 0px)
    );
  }

  /* An hour label the pill covers is not drawn, as a label under a badge would be: it moves a
     whole axis down, where the axis clips it. Measured in pixels from the label's center to the
     pill's, both as placed, clamps included, so it holds at any hour height, under a fixed height
     that compresses the hours and at any label cadence; the two meet once that distance is under
     the pill's half height, 0.63 of a label's em, and a label's ink, 0.4 of it. max(d, -d) is the
     distance's size, which needs no abs(). The overlap is scaled by a hundred thousand, so the
     move is a step: a label overlapping by a thousandth of a pixel already goes the whole axis.
     Scaled by a thousand, one a few hundredths of a pixel inside the cutoff moved by only some of
     the axis, and stood beside the wrong hour. */
  .grid-axis-pill .grid-axis-label {
    --calendar-card-grid-label-at: clamp(
      0px,
      calc(var(--calendar-card-grid-axis-label-top) - 0.5em),
      calc(100% - 1em)
    );
    --calendar-card-grid-label-off: calc(
      var(--calendar-card-grid-label-at) +
        0.5em - clamp(0.63em, var(--calendar-card-grid-now-top), calc(100% - 0.63em))
    );
    top: calc(
      var(--calendar-card-grid-label-at) +
        clamp(
          0px,
          calc(
            (
                1.03em - max(
                    var(--calendar-card-grid-label-off),
                    -1 * var(--calendar-card-grid-label-off)
                  )
              ) *
              100000
          ),
          100%
        )
    );
  }

  /* Forced colors drop backgrounds and recolor borders. The pill, today's line and the dot take
     system colors instead: the pill as a highlight, the line and dot in the text color. The faint
     line is decoration, and is left out. */
  @media (forced-colors: active) {
    .grid-now-pill,
    .grid-now-dot {
      forced-color-adjust: none;
      background: CanvasText;
      box-shadow: none;
    }

    .grid-now-pill {
      background: Highlight;
      color: HighlightText;
    }

    .grid-now-line {
      border-color: CanvasText;
    }

    .grid-now-rail {
      display: none;
    }
  }
`;
