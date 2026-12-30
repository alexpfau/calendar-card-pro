/**
 * Now & Next (backlog item 785), two lines above today's days. Its place in the card's one
 * stylesheet (`styles.ts` › `PIECES`) is part of the cascade: "+2 now" refines the Summary's "+N".
 */

import { type CSSResult, css } from 'lit';

/** The tile, its lines, their size and what one gives up where it is tight. */
export const nowNextStyles: CSSResult = css`
  /* ===== NOW & NEXT =====
   *
   * Between the header and the days, outside what scrolls. The lines are the size the card asks for
   * where there is room, and otherwise a share of its width, never less than a little over its
   * events' own. That is CSS alone: the box is measured by its container units, and nothing in it
   * changes how wide it is. Without container units (Safari before 16) they keep the least size.
   *
   * They lie on a tile in the toolbar's own gray, from the header's first control to the days' end.
   * List's days begin 8px before that. */
  .now-next {
    clear: both;
    container-type: inline-size;
    box-sizing: border-box;
    width: 100%;
    margin-bottom: 12px;
    padding-inline-start: 8px;
  }

  .calendar-card-pro:is(.column-view, .grid-view) .now-next {
    padding-inline-start: 0;
  }

  .now-next > dl {
    box-sizing: border-box;
    margin: 0;
    padding: 6px 12px;
    border-radius: 12px;
    background: var(--calendar-card-toolbar-fill);
    color: var(--calendar-card-color-event);
    font-size: var(--now-next-least);
    line-height: 1.25;
  }

  @supports (width: 1cqi) {
    .now-next > dl {
      font-size: max(
        var(--now-next-least),
        min(var(--calendar-card-font-size-now-next, var(--now-next-size)), 5.75cqi)
      );
    }
  }

  /* "Now" and "Next" stand before what they say, or above it where that would leave it too little:
     under large text on a narrow card, sooner for longer words. */
  .now-next-line {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
  }

  .now-next-line + .now-next-line {
    margin-top: 2px;
  }

  /* Both on one line where all of it fits whole (now-next-controller.ts), each as wide as what it
     says. Measured, the tile is as wide as that takes. */
  .now-next[data-one-line] > dl {
    display: flex;
    flex-wrap: wrap;
    column-gap: 1.6em;
  }

  .now-next[data-one-line='measured'] > dl {
    width: max-content;
  }

  .now-next[data-one-line] .now-next-line {
    flex: none;
    max-width: 100%;
    margin-top: 0;
  }

  .now-next[data-one-line]
    :is(dd, .now-next-item, .now-next-event, .now-next-what, .now-next-title, .now-next-time) {
    flex: none;
  }

  .now-next[data-one-line] .now-next-word::after {
    content: none;
  }

  /* What stands beside another is set apart by a hairline in the middle of the gap between them. Any
     element after any other is not asked for: a browser would style the whole card anew for it. */
  .now-next[data-one-line] .now-next-line + .now-next-line,
  .now-next[data-beside] dd > :not(:first-child) {
    position: relative;
  }

  .now-next[data-one-line] .now-next-line + .now-next-line::before,
  .now-next[data-beside] dd > :not(:first-child)::before {
    content: '';
    position: absolute;
    inset-block: calc(50% - 0.55em);
    inset-inline-start: -0.8em;
    border-inline-start: 1px solid var(--divider-color);
  }

  /* Both words take the width of the longer one, which each holds unseen. So what follows them starts
     in one line, and so do their dots. */
  .now-next-word {
    display: inline-grid;
  }

  .now-next-word::after {
    content: attr(data-other);
    height: 0;
    overflow: hidden;
    visibility: hidden;
  }

  .now-next dt {
    display: flex;
    flex: none;
    align-items: center;
    min-height: calc(1.25em + 6px);
    font-weight: 600;
    white-space: nowrap;
  }

  /* One color for all that is said of Now, the word, its events and their times, and the card's text
     color for all of Next, so which is which shows before a word is read. The two words and the line
     between them say it without color. The count keeps the color every "+N" has: a color of the
     author's that reads well on the tile may not on the button. */
  .now-next-now,
  .now-next-now + dd {
    color: var(--calendar-card-now-ink);
  }

  /* Two events in progress stand side by side while each has room for a few words of its title, and
     one under the other where they don't. */
  .now-next dd {
    display: flex;
    flex: 1 1 5.5em;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 1.6em;
    min-width: 0;
    min-height: calc(1.25em + 6px);
    margin: 0;
  }

  /* Alone, Next stands above its event wherever they wouldn't both fit whole beside each other. */
  .now-next:not(.now-next-missing) .now-next-line:only-child > dt:not(.now-next-now) + dd {
    flex-basis: auto;
  }

  /* A word above what it says has nothing beside it to be set apart from. The dot keeps its room, so
     hiding it never brings both back onto one line. */
  .now-next-line[data-above] > dt > .now-next-dot {
    visibility: hidden;
  }

  .now-next-event,
  .now-next-item,
  .now-next-what,
  .now-next-time {
    display: flex;
    align-items: center;
    min-width: 0;
    white-space: nowrap;
  }

  /* Its wash and its focus ring reach a little past its words on either side. */
  .now-next-event,
  .now-next-item {
    flex: 1 1 11em;
    max-width: max-content;
  }

  /* With "+2 now" beside it, one needs that much more room. */
  .now-next-last {
    flex-basis: 15em;
    flex-wrap: wrap;
    gap: 2px 0.5em;
  }

  .now-next-last > .now-next-event {
    flex-basis: 8em;
  }

  /* Which calendar is missing stands beside the event where both fit whole, else under it. As tall
     as an event, so the controller sees both on one line. */
  .now-next-failed {
    box-sizing: border-box;
    min-width: 0;
    min-height: 24px;
    padding-block: 3px;
  }

  .now-next-missing dd {
    flex-basis: 10em;
  }

  .now-next-missing dd > * {
    flex: 0 1 auto;
  }

  /* A line gives up its title's end first. Only where that would leave a few letters, under large
     text on a narrow card, does the time go under the title. A clock is never cut: words around one
     that is still too wide break between them. */
  .now-next .now-next-event {
    flex-wrap: wrap;
    box-sizing: border-box;
    min-height: 24px;
    margin-inline: -4px;
    padding: 3px 4px;
    border-radius: 4px;
  }

  .now-next-what {
    flex: 1 1 3.5em;
    max-width: max-content;
  }

  /* Its name gives way before the words around it do, which go under it where they must. */
  .now-next-text {
    display: flex;
    flex-wrap: wrap;
  }

  .now-next-words {
    min-width: 0;
    white-space: pre-wrap;
  }

  .now-next .now-next-text > .now-next-title {
    flex: 1 1 4em;
    max-width: max-content;
    white-space: nowrap;
  }

  /* The one part a line cuts. */
  .now-next .now-next-title {
    flex: 0 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    font-weight: var(--calendar-card-font-weight-event, 500);
    padding-inline: var(--calendar-card-inline-room);
    margin-inline: calc(-1 * var(--calendar-card-inline-room));
  }

  .now-next-time {
    flex: 0 1 auto;
    white-space: normal;
    font-variant-numeric: tabular-nums;
  }

  /* A round dot rather than a typed one, whose room differs on each side in every font. */
  .now-next-dot {
    flex: none;
    width: 0.2em;
    height: 0.2em;
    margin-inline: 0.35em;
    border-radius: 50%;
    background: currentColor;
  }

  /* Faces and icons stay whole; a label written in words has room for a short one where its line
     doesn't fit whole. */
  .now-next-label {
    display: inline-flex;
    flex: none;
    align-items: center;
    --calendar-card-label-image-size: 1.1em;
    --ccp-avatar-size: 1.1em;
  }

  .now-next-label > * {
    flex: none;
    margin-inline-end: 0.3em;
  }

  .now-next:not([data-one-line])
    .now-next-line:not([data-whole])
    .now-next-label
    > .calendar-label:not(.label-emoji) {
    max-width: 6em;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .now-next .summary-more {
    margin-inline-start: 0;
    font-size: 0.8em;
  }

  @media (forced-colors: active) {
    .now-next > dl {
      outline: 1px solid CanvasText;
      outline-offset: -1px;
    }
  }
`;
