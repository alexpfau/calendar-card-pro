/**
 * A day that answers a tap, in every view: its button, its wash under a pointer and while
 * pressed, and how that wash fits the space each view's lines give a day.
 * Each piece's place in the card's one stylesheet (`styles.ts` › `PIECES`) is part of the
 * cascade.
 */

import { type CSSResult, css } from 'lit';

import { EVENT_WASH_HOVER, EVENT_WASH_PRESSED, WASH_GROUND } from './wash';

/** The washes of a day that adds an event or runs an action, and the space they fill. */
export const dayPressStyles: CSSResult = css`
  /* ===== DAYS THAT ADD AN EVENT =====
   * With day_tap_action set to add-event, a tap on a day where it shows no event opens Home
   * Assistant's new-event dialog there, and each day's date (list) or header (column, grid) is
   * a button that does the same from the keyboard. Set to one of Home Assistant's actions, a tap
   * there runs it instead, with the same washes and buttons. The washes match an untinted event's: the
   * card's own hover color at 8% under a real pointer, its pressed color at 16% while pressed.
   *
   * The pressed wash is set by the recognizer rather than by :active, because most of a day's
   * empty space is no element of its own: the space under a short column, a grid's all-day
   * band and its time area. It marks the day's element with data-add-pressed for as long as the
   * press lasts, and the rules below wash the day's date or header, or in a grid's time area
   * the hour pressed, from the two custom properties it sets beside the attribute. Attributes
   * inside the card are invisible to the grid's structure observers, which an element added for
   * the wash would not be. The hour's wash is the body's ::before, which paints before the day's
   * plane and so under its events. */
  .day-add-button {
    cursor: pointer;
  }

  .date-column:has(.day-add-button) {
    cursor: pointer;
  }

  /* The hover and the press only name the wash, in --calendar-card-day-add-wash; a layer of the
     day's own paints it, fitted to the lines around the day (THE DAY'S WASH, below), so nothing
     the day holds moves for it. A pinned column header (Column view) paints the same property
     over its ground. */
  @media (hover: hover) {
    .date-column:has(.day-add-button):hover {
      --calendar-card-day-add-wash: ${EVENT_WASH_HOVER};
    }

    /* Apart from the date's, which a browser without :has() drops with any list holding it. */
    .column-day-header.day-add-button:hover {
      --calendar-card-day-add-wash: ${EVENT_WASH_HOVER};
    }
  }

  .day-table[data-add-pressed] td.date-column,
  .lane-day[data-add-pressed] > .date-column,
  .day-column[data-add-pressed] .column-day-header {
    --calendar-card-day-add-wash: ${EVENT_WASH_PRESSED};
  }

  .grid-day-body[data-add-pressed]::before {
    content: '';
    position: absolute;
    inset-inline: 0;
    top: var(--calendar-card-add-hour-top, 0);
    height: var(--calendar-card-add-hour-height, 0);
    background-color: ${WASH_GROUND};
    pointer-events: none;
  }

  /* Without color-mix() (Safari before 16.2) the three washes above are invalid once their
     var() is substituted, and a day would answer a tap with nothing at all. The accent cannot
     be made translucent there, so they wash in a neutral gray at the same strengths, which
     darkens a light card and lightens a dark one alike. The two hover selectors are separate
     rules here, since a browser without :has() (Chrome before 105) drops a whole list holding
     one, and would lose the column header's wash with it. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    @media (hover: hover) {
      .date-column:has(.day-add-button):hover {
        --calendar-card-day-add-wash: rgba(128, 128, 128, 0.08);
      }

      .column-day-header.day-add-button:hover {
        --calendar-card-day-add-wash: rgba(128, 128, 128, 0.08);
      }
    }

    .day-table[data-add-pressed] td.date-column,
    .lane-day[data-add-pressed] > .date-column,
    .day-column[data-add-pressed] .column-day-header {
      --calendar-card-day-add-wash: rgba(128, 128, 128, 0.16);
    }

    .grid-day-body[data-add-pressed]::before {
      background-color: rgba(128, 128, 128, 0.16);
    }
  }

  /* ===== THE DAY'S WASH =====
   * The wash is a layer of the day's own, behind its date: a pseudo-element drawn under the
   * day's content (a date cell isolates it; a header's date box stands over it), so it takes no
   * room and nothing the day holds moves. It fills
   * the space the card's lines give the day: where lanes draw lines, from line to line, square,
   * the lines left showing; where nothing bounds the day, a tile in the events' radius, clear
   * of the events. Where a header's text starts at the header's own edge (Column and Grid
   * without lanes), the wash starts there too, as the content clips anything further out at
   * the first day. Its geometry is the same hovered, pressed and at rest; only its color
   * changes, so the motion's fade is the layer's.
   *
   * List: the date cell, 8px in at its start, which is the content's edge and the rules', and
   * 10px short of the events, clear of a to-do's ring where the day line runs, in the events'
   * radius, as tall as the day. */
  .day-table td.date-column:has(.day-add-button),
  .lane-matrix > .lane-day > .date-column:has(.day-add-button) {
    isolation: isolate;
  }

  .day-table td.date-column:has(.day-add-button)::before,
  .lane-matrix:not(.lane-matrix-scrolls) > .lane-day > .date-column:has(.day-add-button)::before {
    content: '';
    position: absolute;
    z-index: -1;
    background-color: var(--calendar-card-day-add-wash, transparent);
    pointer-events: none;
  }

  /* A rule of its own, as a browser without :has() drops a whole list holding one. */
  .column-day-header.day-add-button::after {
    content: '';
    position: absolute;
    background-color: var(--calendar-card-day-add-wash, transparent);
    pointer-events: none;
  }

  /* Without :has() (Safari before 15.4, Chrome before 105, Firefox before 121) no date cell can
     find its button, and a pressed date washes its whole cell, as it did before the layer: a lane
     date as an image over its ground, which while the lanes scroll is opaque and set later; and
     Grid's header, which keeps its own layer there (Grid, below), is pressed itself. */
  @supports not selector(:has(a)) {
    .day-table[data-add-pressed] td.date-column {
      background-color: var(--calendar-card-day-add-wash);
    }

    .lane-day[data-add-pressed] > .date-column {
      background-image: linear-gradient(
        var(--calendar-card-day-add-wash),
        var(--calendar-card-day-add-wash)
      );
    }

    .grid-day-header[data-add-pressed] > .column-day-header {
      --calendar-card-day-add-wash: ${EVENT_WASH_PRESSED};
    }

    @supports not (color: color-mix(in srgb, red, blue)) {
      .grid-day-header[data-add-pressed] > .column-day-header {
        --calendar-card-day-add-wash: rgba(128, 128, 128, 0.16);
      }
    }
  }

  .day-table td.date-column:has(.day-add-button)::before {
    inset-block: 0;
    inset-inline: 8px 10px;
    border-radius: var(--calendar-card-event-border-radius);
  }

  /* List with lanes: from the band's edge, 8px in from the date cell, to the near side of the
     line beside the dates, and from the rule above the day to the rule below it. The first day
     holds the room under the band's rule inside its cell; every other day reaches up over the
     room under the rule above it. A day's rule is day_spacing below the day and day_spacing above
     the next; a week's rule keeps day_spacing on both sides, a month's one and a half times that
     (SEPARATOR_SPACING); with no rule between two days, each takes half the space between them. A
     month rule that names its month stands on its name's line, and the wash stops at its top. */
  .lane-matrix > .lane-day {
    --calendar-card-day-wash-above: 0px;
    --calendar-card-day-wash-below: var(--calendar-card-day-spacing);
  }

  .lane-matrix > :is(.separator, .week-separator) + .lane-day {
    --calendar-card-day-wash-above: var(--calendar-card-day-spacing);
  }

  .lane-matrix > .month-separator + .lane-day {
    --calendar-card-day-wash-above: calc(1.5 * var(--calendar-card-day-spacing));
  }

  .lane-matrix > .lane-day + .lane-day {
    --calendar-card-day-wash-above: calc(0.5 * var(--calendar-card-day-spacing));
  }

  .lane-matrix > .lane-day:has(+ .lane-day) {
    --calendar-card-day-wash-below: calc(0.5 * var(--calendar-card-day-spacing));
  }

  .lane-matrix > .lane-day:has(+ .week-separator) {
    --calendar-card-day-wash-below: calc(2 * var(--calendar-card-day-spacing));
  }

  .lane-matrix > .lane-day:has(+ .month-separator) {
    --calendar-card-day-wash-below: calc(2.5 * var(--calendar-card-day-spacing));
  }

  /* A week's row of numbers keeps half its rule's spacing on either side (renderWeekRow): half
     day_spacing at a week, three quarters at a month, which only a row naming its month shows.
     An unnamed row at a month keeps a quarter of day_spacing clear of the wash. */
  .lane-matrix > .lane-day:has(+ .week-row-table) {
    --calendar-card-day-wash-below: calc(0.5 * var(--calendar-card-day-spacing));
  }

  .lane-matrix > .week-row-table + .lane-day {
    --calendar-card-day-wash-above: calc(0.5 * var(--calendar-card-day-spacing));
  }

  .lane-matrix > .lane-day:has(+ .week-row-table .month-separator-labeled) {
    --calendar-card-day-wash-below: calc(0.75 * var(--calendar-card-day-spacing));
  }

  .lane-matrix > .week-row-table:has(.month-separator-labeled) + .lane-day {
    --calendar-card-day-wash-above: calc(0.75 * var(--calendar-card-day-spacing));
  }

  /* The same where the days scroll on, each in a part of its own with what stands over it. The card
     notes on each what the next one begins with (days-run.ts): asked with :has(), every day is styled
     anew as one comes or goes. */
  .days-part[data-under='near'] > .lane-day {
    --calendar-card-day-wash-below: calc(0.5 * var(--calendar-card-day-spacing));
  }

  .days-part[data-under='week'] > .lane-day {
    --calendar-card-day-wash-below: calc(2 * var(--calendar-card-day-spacing));
  }

  .days-part[data-under='month'] > .lane-day {
    --calendar-card-day-wash-below: calc(2.5 * var(--calendar-card-day-spacing));
  }

  .lane-matrix:not(.lane-matrix-scrolls) > .lane-day > .date-column:has(.day-add-button)::before {
    inset-block: calc(-1 * var(--calendar-card-day-wash-above))
      calc(-1 * var(--calendar-card-day-wash-below));
    inset-inline: 8px calc(-0.5 * (var(--calendar-card-lane-gap) - 1px));
  }

  /* While the lanes scroll, the date's two layers are its ground: the tail under it and the strip
     beside it that carries the line (LIST VIEW: LANES). Washed, the strip reaches from the band's
     edge over the date and up over the room under the rule above, behind the date's content
     with the tail, and draws its own ground and line as layers only where it stood, so a
     translucent card's ground is never laid twice; the wash, the top layer, stops a pixel short
     of the line and at the rule below. At rest both are as they were. */
  @media (hover: hover) {
    .lane-matrix-scrolls > .lane-day > .date-column:has(.day-add-button):hover::before,
    .lane-matrix-scrolls > .lane-day > .date-column:has(.day-add-button):hover::after {
      z-index: -1;
    }

    .lane-matrix-scrolls > .lane-day > .date-column:has(.day-add-button):hover::after {
      inset-block-start: calc(-1 * var(--calendar-card-day-wash-above));
      inset-inline-start: 8px;
      inline-size: auto;
      border-inline-end-color: transparent;
      background-color: transparent;
      background-image:
        linear-gradient(var(--calendar-card-day-add-wash), var(--calendar-card-day-add-wash)),
        linear-gradient(var(--calendar-card-lane-head-rule), var(--calendar-card-lane-head-rule)),
        linear-gradient(var(--calendar-card-pinned-ground, transparent) 0 0);
      background-origin: border-box;
      background-repeat: no-repeat;
      background-size:
        calc(100% - 1px)
          calc(
            100% - var(--calendar-card-lane-date-tail, 0px) + var(--calendar-card-day-wash-below)
          ),
        1px calc(100% - var(--calendar-card-day-wash-above)),
        calc(0.5 * (var(--calendar-card-lane-gap) + 1px))
          calc(100% - var(--calendar-card-day-wash-above));
      background-position:
        left top,
        right bottom,
        right bottom;
    }

    .lane-matrix-scrolls:dir(rtl) > .lane-day > .date-column:has(.day-add-button):hover::after {
      background-position:
        right top,
        left bottom,
        left bottom;
    }
  }

  .lane-matrix-scrolls > .lane-day[data-add-pressed] > .date-column:has(.day-add-button)::before,
  .lane-matrix-scrolls > .lane-day[data-add-pressed] > .date-column:has(.day-add-button)::after {
    z-index: -1;
  }

  .lane-matrix-scrolls > .lane-day[data-add-pressed] > .date-column:has(.day-add-button)::after {
    inset-block-start: calc(-1 * var(--calendar-card-day-wash-above));
    inset-inline-start: 8px;
    inline-size: auto;
    border-inline-end-color: transparent;
    background-color: transparent;
    background-image:
      linear-gradient(var(--calendar-card-day-add-wash), var(--calendar-card-day-add-wash)),
      linear-gradient(var(--calendar-card-lane-head-rule), var(--calendar-card-lane-head-rule)),
      linear-gradient(var(--calendar-card-pinned-ground, transparent) 0 0);
    background-origin: border-box;
    background-repeat: no-repeat;
    background-size:
      calc(100% - 1px)
        calc(100% - var(--calendar-card-lane-date-tail, 0px) + var(--calendar-card-day-wash-below)),
      1px calc(100% - var(--calendar-card-day-wash-above)),
      calc(0.5 * (var(--calendar-card-lane-gap) + 1px))
        calc(100% - var(--calendar-card-day-wash-above));
    background-position:
      left top,
      right bottom,
      right bottom;
  }

  .lane-matrix-scrolls:dir(rtl)
    > .lane-day[data-add-pressed]
    > .date-column:has(.day-add-button)::after {
    background-position:
      right top,
      left bottom,
      left bottom;
  }

  /* In forced colors a gradient is not drawn, and the strip would lose the ground that covers the
     lanes passing under it: there it stays as it stands at rest, and the date's outline (HOVER
     MOTION) answers the pointer and the press. */
  @media (forced-colors: active) {
    @media (hover: hover) {
      .lane-matrix-scrolls > .lane-day > .date-column:has(.day-add-button):hover::after {
        inset-block-start: 0;
        inset-inline-start: auto;
        inline-size: calc(0.5 * (var(--calendar-card-lane-gap) + 1px));
        border-inline-end-color: var(--calendar-card-lane-head-rule);
        background-color: var(--calendar-card-pinned-ground, transparent);
        background-image: none;
      }
    }

    .lane-matrix-scrolls > .lane-day[data-add-pressed] > .date-column:has(.day-add-button)::after {
      inset-block-start: 0;
      inset-inline-start: auto;
      inline-size: calc(0.5 * (var(--calendar-card-lane-gap) + 1px));
      border-inline-end-color: var(--calendar-card-lane-head-rule);
      background-color: var(--calendar-card-pinned-ground, transparent);
      background-image: none;
    }
  }

  /* A header's layer needs no stacking of its own: everything a header holds is its date's box,
     which stands over the layer at z-index 2. Isolating the header instead made Chromium
     rasterize the header row differently from one render to the next, a level of one in a few
     hundred pixels, with nothing hovered.

     Column view: the header, a tile in the events' radius that stops halfway down the room above
     the first event. Grid: the header from line to line, its top corners rounded, standing on
     the line under the headers. The rule under a header, where day_header_separator_width draws
     one, stands over the wash (.column-header-separator). */
  .column-day-header.day-add-button::after {
    inset: 0 0 calc(var(--calendar-card-column-header-gap, 8px) / 2);
    border-radius: var(--calendar-card-event-border-radius);
  }

  /* Grid: the day's column box carries the wash, as tall as the row of dates, which a header
     taller than another's sets, so every day's wash stands on the line under the dates. It holds
     nothing but the header, whose date's box stands over the layer. Where :has() is unknown the
     header keeps its own layer, as tall as its own content. */
  .grid-day-header > .column-day-header.day-add-button::after {
    inset: 0;
    border-end-start-radius: 0;
    border-end-end-radius: 0;
  }

  @supports selector(:has(a)) {
    .grid-day-header > .column-day-header.day-add-button::after {
      content: none;
      background-color: transparent;
    }

    .grid-day-header:has(> .column-day-header.day-add-button) {
      position: relative;
    }

    .grid-day-header:has(> .column-day-header.day-add-button)::before {
      content: '';
      position: absolute;
      inset: 0;
      border-start-start-radius: var(--calendar-card-event-border-radius);
      border-start-end-radius: var(--calendar-card-event-border-radius);
      background-color: var(--calendar-card-day-add-wash, transparent);
      pointer-events: none;
    }

    @media (hover: hover) {
      .grid-day-header:has(> .column-day-header.day-add-button:hover) {
        --calendar-card-day-add-wash: ${EVENT_WASH_HOVER};
      }
    }

    /* As specific as the hover, and after it, so a mouse's press shows pressed. */
    .grid-day-header[data-add-pressed]:has(> .column-day-header.day-add-button) {
      --calendar-card-day-add-wash: ${EVENT_WASH_PRESSED};
    }

    /* A day in named lanes answers with its names as its date does, so the two light up as one, from
       the date's top to the line under the names, which stand over the layer. A count or a Retry in
       a name is pressed for itself, and lights nothing else. */
    .grid-day-named:has(> .grid-day-header > .column-day-header.day-add-button) {
      position: relative;
      cursor: pointer;
    }

    .grid-day-named > .grid-day-header:has(> .column-day-header.day-add-button) {
      position: static;
    }

    .grid-day-named > .grid-day-header:has(> .column-day-header.day-add-button) + .grid-lane-heads {
      position: relative;
    }

    @media (hover: hover) {
      .grid-day-named:has(> .grid-day-header > .day-add-button):has(> :hover):where(
          :not(:has(.grid-lane-heads :is(button, [role='button']):hover))
        ) {
        --calendar-card-day-add-wash: ${EVENT_WASH_HOVER};
      }
    }

    .grid-day-named:has(> .grid-day-header[data-add-pressed] > .day-add-button) {
      --calendar-card-day-add-wash: ${EVENT_WASH_PRESSED};
    }

    /* Where the lanes scroll under a date that stays in view, the layer stays with the date, and the
       names have one of their own. */
    ha-card.days-scroll
      .grid-container.lanes-across
      .grid-day-header:has(> .column-day-header.day-add-button)
      + .grid-lane-heads {
      z-index: 0;
    }

    ha-card.days-scroll
      .grid-container.lanes-across
      .grid-day-header:has(> .column-day-header.day-add-button)
      + .grid-lane-heads::before {
      content: '';
      position: absolute;
      z-index: -1;
      inset: 0;
      background-color: var(--calendar-card-day-add-wash, transparent);
      pointer-events: none;
    }

    @supports not (color: color-mix(in srgb, red, blue)) {
      @media (hover: hover) {
        .grid-day-header:has(> .column-day-header.day-add-button:hover) {
          --calendar-card-day-add-wash: rgba(128, 128, 128, 0.08);
        }
      }

      .grid-day-header[data-add-pressed]:has(> .column-day-header.day-add-button) {
        --calendar-card-day-add-wash: rgba(128, 128, 128, 0.16);
      }

      @media (hover: hover) {
        .grid-day-named:has(> .grid-day-header > .day-add-button):has(> :hover):where(
            :not(:has(.grid-lane-heads :is(button, [role='button']):hover))
          ) {
          --calendar-card-day-add-wash: rgba(128, 128, 128, 0.08);
        }
      }

      .grid-day-named:has(> .grid-day-header[data-add-pressed] > .day-add-button) {
        --calendar-card-day-add-wash: rgba(128, 128, 128, 0.16);
      }
    }
  }
`;

/** The day's button under the keyboard, and the card's ripple while a day is pressed. */
export const dayButtonStyles: CSSResult = css`
  .day-add-button:focus {
    outline: none;
  }

  .day-add-button:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  /* A press on a day is the day's, as one on an event is the event's: the card's ripple is
     muted while one is down, and while a day's button is under the pointer or focused. */
  ha-card:has(
      [data-add-pressed],
      [data-add-draft],
      .day-add-button:hover,
      .day-add-button:focus-visible
    )
    > ha-ripple {
    --ha-ripple-hover-opacity: 0;
    --ha-ripple-pressed-opacity: 0;
  }
`;
