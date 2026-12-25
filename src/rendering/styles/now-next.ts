/**
 * Now & Next (backlog item 785), two lines above today's days. Its place in the card's one
 * stylesheet (`styles.ts` › `PIECES`) is part of the cascade: "+2 now" refines the Summary's "+N".
 */

import { type CSSResult, css } from 'lit';

/** The lines, their size and what one gives up where it is tight. */
export const nowNextStyles: CSSResult = css`
  /* ===== NOW & NEXT =====
   *
   * Between the header and the days, outside what scrolls. The lines are the size the card asks for
   * where there is room, and otherwise a share of its width, never less than a little over its
   * events' own. That is CSS alone: the box is measured by its container units, and nothing in it
   * changes how wide it is. Without container units (Safari before 16) they keep the least size. */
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

  /* "Now" and "Next" in a column of their own, so what follows each starts in one line, and so do
     their dots, however long the words are in the card's language. */
  .now-next > dl {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    align-items: center;
    row-gap: 2px;
    margin: 0;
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

  .now-next dt {
    display: flex;
    align-items: center;
    justify-content: space-between;
    align-self: start;
    min-height: calc(1.25em + 6px);
    color: var(--secondary-text-color);
    font-weight: 600;
    white-space: nowrap;
  }

  .now-next dt.now-next-now {
    color: var(--calendar-card-now-ink);
  }

  /* Two events in progress stand side by side while each has room for a few words of its title, and
     one under the other where they don't. */
  .now-next dd {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 0.5em;
    min-width: 0;
    min-height: calc(1.25em + 6px);
    margin: 0;
  }

  .now-next-event,
  .now-next-text,
  .now-next-last,
  .now-next-what,
  .now-next-time {
    display: flex;
    align-items: center;
    min-width: 0;
    white-space: nowrap;
  }

  /* Its wash and its focus ring reach a little past its words on either side. */
  .now-next-event,
  .now-next-last {
    flex: 1 1 11em;
    max-width: max-content;
  }

  /* With "+2 now" beside it, one needs that much more room. */
  .now-next-last {
    flex-basis: 15em;
    gap: 0.5em;
  }

  /* A line gives up its title's end first. Only where that would leave a few letters, under large
     text on a narrow card, does the time go under the title, so it is never cut itself. */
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

  .now-next-words {
    flex: none;
    white-space: pre;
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
    flex: none;
    color: var(--calendar-card-color-time);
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

  .now-next dd .now-next-dot {
    color: var(--calendar-card-color-time);
  }

  /* Faces and icons stay whole; a label written in words has room for a short one. */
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

  .now-next-label > .calendar-label:not(.label-emoji) {
    max-width: 6em;
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .now-next .summary-more {
    margin-inline-start: 0;
    font-size: 0.8em;
  }
`;
