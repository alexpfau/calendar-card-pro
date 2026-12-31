import { css } from 'lit';

import { SWITCH_KNOB, SWITCH_ON, SWITCH_TRACK } from '../switch-look';

/**
 * The mode button beside the date and its menu (`mode-menu.ts`). The button is one of the arrows'
 * round pills, as wide as its word; the menu is the toolbar's, with its rows. After the frame's
 * rules, whose pill and rows it refines.
 */
export const modeMenuStyles = css`
  /* ===== THE MODE BUTTON ===== */

  .mode-menu-slot {
    display: inline-flex;
    flex: none;
  }

  .mode-menu-slot + .date-navigation,
  .mode-menu-slot + .close-button {
    margin-inline-start: 8px;
  }

  /* The title's measure draws each face as the button does, without being one (spec B §8.2). */
  .mode-button,
  .title-mode-measure > .mode-control {
    gap: 0;
    width: auto;
    padding-inline: 11px 3px;
  }

  .mode-button[data-form='icon'],
  .title-mode-measure > .mode-control[data-form='icon'] {
    padding-inline: 8px 2px;
  }

  .mode-button-caret {
    flex: none;
    width: 20px;
    height: 20px;
    fill: currentColor;
    color: var(--secondary-text-color);
  }

  .large-controls .mode-button,
  .large-controls .title-mode-measure > .mode-control {
    padding-inline: 15px 6px;
  }

  .large-controls .mode-button[data-form='icon'],
  .large-controls .title-mode-measure > .mode-control[data-form='icon'] {
    padding-inline: 10px 4px;
  }

  /* Beside the pictogram the row closes up, to keep the date its year. The group at the row's end
     takes the row's gap, and the date's button, which reaches as far as it does elsewhere while there
     is room, gives up the blank ends around its caret where there is not: the last 4px first, then
     5px of the caret's own box, whose picture stays as large and in its middle. HEADING_TIGHT in
     calendar-card-pro.ts counts a pixel less than that gives, so rounding never cuts the year. */
  .toolbar-heading.tight > .toolbar-heading-end {
    margin-inline-start: -8px;
  }

  .tight .toolbar-month-button {
    padding-inline-end: 0;
  }

  .tight .toolbar-month-label::after {
    content: '';
    flex: 0 9999 auto;
    width: 4px;
  }

  .tight .toolbar-month-icon {
    flex: 0 9999 auto;
    min-width: 19px;
  }

  .tight .mode-menu-slot + .date-navigation {
    margin-inline-start: 4px;
  }

  /* Closer together, no control answers a press meant for its neighbor. */
  .tight .mode-control::before {
    inset-inline: 0 -2px;
  }

  .tight .mode-menu-slot + .date-navigation > .date-navigation-segment:first-child::before {
    inset-inline-start: -2px;
  }

  /* The button in each of its forms, out of the flow, for the card to measure whichever is drawn
     (HeadingFit). Inside a box of no size, so they never widen anything. */
  .mode-measure {
    position: absolute;
    width: 0;
    height: 0;
    overflow: hidden;
    visibility: hidden;
    pointer-events: none;
  }

  .mode-measure > .mode-control {
    position: absolute;
  }

  /* Where even the shortest date and the button's pictogram do not share the row, the controls
     stand under the date rather than cut it short. */
  .toolbar-heading.wraps {
    flex-wrap: wrap;
  }

  .toolbar-heading.wraps > .toolbar-identity {
    flex-basis: 100%;
  }

  /* A date larger than the card's width goes on in a second line rather than lose its day or month. */
  .toolbar-heading.wraps .toolbar-month-label {
    white-space: normal;
  }

  /* Every day keeps the lines the widest takes, so the controls under them never move from day to day. */
  .toolbar-heading.two-lines .toolbar-month {
    align-content: start;
    min-height: calc(2.4 * var(--calendar-card-text-em, 1em));
  }

  /* Beside a shared title they stay level with the month: only the way back goes under it. */
  .toolbar-heading.wraps:not(.shared-title-row) > .toolbar-heading-end {
    margin-block-end: 0;
    margin-inline-start: auto;
  }

  /* ===== THE MODE MENU ===== */

  .mode-menu {
    min-width: 232px;
    max-width: min(320px, calc(100vw - 16px));
  }

  .mode-menu .layout-menu-row {
    padding-block: 6px;
  }

  .mode-line,
  .mode-note {
    color: var(--secondary-text-color);
    font-size: 0.86em;
  }

  .mode-line {
    display: block;
  }

  .mode-rule {
    height: 1px;
    margin: 4px 8px;
    background: var(--divider-color, rgba(0, 0, 0, 0.12));
  }

  /* How many days or weeks: the word, Auto, fewer, the number, more. The number stands between the
     two buttons, which reach 10px past themselves on every side, so a finger has 44px. */
  .mode-count {
    display: flex;
    align-items: center;
    gap: 10px;
    min-height: 44px;
    padding-inline: 12px;
  }

  /* The menu's size, not taken of it a second time. */
  .mode-count > .mode-control {
    font-size: inherit;
  }

  .mode-count-name {
    margin-inline-end: auto;
  }

  .mode-count-value {
    min-width: 24px;
    margin-inline: -2px;
    font-weight: var(--ha-font-weight-medium, 500);
    font-variant-numeric: tabular-nums;
    text-align: center;
  }

  .mode-control.mode-step::before {
    inset-inline: -10px;
  }

  .mode-control.mode-auto {
    width: auto;
    height: auto;
    min-height: 24px;
    padding-inline: 11px;
  }

  .mode-control.mode-auto::before {
    inset-inline: -10px 0;
  }

  /* At an end it stays, dimmed, and answers neither the pointer nor a press. */
  .mode-step[aria-disabled='true'] {
    --calendar-card-toolbar-fill-hover: var(--calendar-card-toolbar-fill);
    --calendar-card-toolbar-fill-pressed: var(--calendar-card-toolbar-fill);
    cursor: default;
  }

  .mode-step[aria-disabled='true'] > .toolbar-button-icon {
    opacity: 0.38;
  }

  .mode-auto[aria-checked='true'] {
    --calendar-card-toolbar-fill: color-mix(in srgb, var(--primary-color) 28%, transparent);
    --calendar-card-toolbar-fill-hover: color-mix(in srgb, var(--primary-color) 36%, transparent);
    --calendar-card-toolbar-fill-pressed: color-mix(in srgb, var(--primary-color) 44%, transparent);
  }

  /* Without color-mix() the chosen pill is ringed instead. */
  @supports not (color: color-mix(in srgb, red, blue)) {
    .mode-auto[aria-checked='true'] {
      --calendar-card-toolbar-fill: rgba(128, 128, 128, 0.15);
      --calendar-card-toolbar-fill-hover: rgba(128, 128, 128, 0.22);
      --calendar-card-toolbar-fill-pressed: rgba(128, 128, 128, 0.29);
      box-shadow: inset 0 0 0 2px var(--primary-color);
    }
  }

  .mode-switch {
    min-height: 44px;
    padding-inline: 12px;
  }

  .mode-switch-track {
    ${SWITCH_TRACK}
    position: relative;
    flex: none;
    margin-inline-start: auto;
    background: rgba(128, 128, 128, 0.5);
  }

  .mode-switch-track::after {
    ${SWITCH_KNOB}
  }

  .mode-switch[aria-checked='true'] > .mode-switch-track {
    background: ${SWITCH_ON};
  }

  .mode-switch[aria-checked='true'] > .mode-switch-track::after {
    left: 16px;
  }

  /* No room for what it turns on, which the line under it says. */
  .mode-switch[aria-disabled='true'] {
    cursor: default;
  }

  .mode-switch[aria-disabled='true'] > .mode-switch-track {
    opacity: 0.38;
  }

  @media (prefers-reduced-motion: reduce) {
    .mode-switch-track::after {
      transition: none;
    }
  }

  /* Who has a lane of their own: a line that unfolds the list, whose checks stand in one column. */
  .lanes-choice {
    min-height: 44px;
    padding-inline: 12px 8px;
  }

  .lanes-choice-value {
    margin-inline-start: auto;
    color: var(--secondary-text-color);
    font-variant-numeric: tabular-nums;
  }

  .lanes-choice[aria-expanded='true'] > .mode-button-caret {
    transform: rotate(180deg);
  }

  .lane-check {
    gap: 12px;
    min-height: 40px;
    padding-inline: 12px;
  }

  .lane-check-box {
    display: inline-flex;
    flex: none;
    align-items: center;
    justify-content: center;
    box-sizing: border-box;
    width: 18px;
    height: 18px;
    border: 1.5px solid var(--secondary-text-color);
    border-radius: 4px;
  }

  .lane-check[aria-checked='true'] > .lane-check-box {
    border-color: var(--primary-color);
    background: var(--primary-color);
  }

  .lane-check-tick {
    flex: none;
    width: 14px;
    height: 14px;
    fill: var(--text-primary-color, #fff);
  }

  .lane-check-face {
    display: flex;
    align-items: center;
    gap: 8px;
    min-width: 0;
  }

  .lane-check-face > .lane-label {
    font-size: 0.7em;
  }

  /* The last two lanes stay: the check is there, dimmed, and answers no press. */
  .lane-check[aria-disabled='true'] {
    cursor: default;
  }

  .lane-check[aria-disabled='true'] > .lane-check-box {
    opacity: 0.38;
  }

  /* The lane the others share is hidden, and their events with it: the button says so with the dot
     the filter's button has while it hides somebody. */
  .mode-button.hiding {
    position: relative;
  }

  .mode-button.hiding::after {
    content: '';
    position: absolute;
    top: -1px;
    inset-inline-end: 1px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--primary-color);
    box-shadow: 0 0 0 2px var(--calendar-card-background-color, var(--card-background-color));
  }

  /* As wide as the rest of the menu makes it, never the reason for it. */
  .mode-note {
    width: 0;
    min-width: 100%;
    box-sizing: border-box;
    padding: 2px 12px 8px;
  }

  @media (forced-colors: active) {
    .mode-button.hiding::after {
      outline: 2px solid Highlight;
    }

    .lane-check[aria-checked='true'] > .lane-check-box {
      border-color: Highlight;
      background: Highlight;
      forced-color-adjust: none;
    }

    .lane-check-tick {
      fill: HighlightText;
    }

    .mode-auto[aria-checked='true']:not(:focus-visible) {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }

    @media (hover: hover) {
      .mode-auto[aria-checked='true']:hover:not(:focus-visible) {
        outline: 1px dashed Highlight;
        outline-offset: -1px;
      }
    }

    .mode-auto[aria-checked='true']:active:not(:focus-visible) {
      outline: 3px double Highlight;
      outline-offset: -3px;
    }

    .mode-step[aria-disabled='true'] > .toolbar-button-icon {
      opacity: 1;
      color: GrayText;
    }

    .mode-switch-track {
      border: 1px solid ButtonText;
    }

    .mode-switch-track::after {
      background: ButtonText;
    }

    .mode-switch[aria-checked='true'] > .mode-switch-track {
      background: Highlight;
      forced-color-adjust: none;
    }
  }
`;
