/**
 * Styles for the editor chassis around Home Assistant form controls.
 */

import { css } from 'lit';

export default css`
  /* Every ring the editor draws, focus first, in one color: the theme's primary mixed half and
     half with its text color in oklab. The primary alone measures 3.26:1 on Home Assistant's light
     card, 2.59:1 on the gray of a calendar's strip or the status bar and 2.98:1 on the chosen
     layout row's tint. On the default theme the mix measures 6.7:1 on the gray and 7.7:1 on the
     tint, and 5.4:1 or more against every background and divider this sheet paints, in light and
     dark. It moves toward the color the theme sets its text in, so other primaries clear 3:1 on
     the default themes as well: each of Material's nineteen hues does. A custom theme can still
     fall below it, with a mid-gray text color and a light primary; no fixed mix clears every
     theme, the text color alone included. With a gray text color, as every default theme has, the
     ring keeps the primary's hue. Without color-mix(), Safari before 16.2, the ring is the text
     color itself. A ring must not touch a color it does not clear, such as the primary of a frame
     or the text color of a tooltip: tests/editor-focus-ring.test.ts holds the rings, the surfaces,
     the frames the rings reach and the tooltips. */
  /* A phone draws its own gray flash on whatever is tapped, over the pressed fill the editor
     draws itself: WebKit on a link, button, input or label, Chromium on the nearest pointer
     target. The editor's controls answer a press themselves (the Pressed section at the end of
     this sheet), so the flash is turned off on each element this sheet draws. The property
     inherits across shadow boundaries, so it is not set on :host, which would pass it into Home
     Assistant's own controls, and nothing above the editor turns it off for them: the elements
     Home Assistant draws are put back on the page's value, and what they hold inherits that. */
  :host {
    --calendar-card-editor-focus-ring: var(--primary-text-color);
    --calendar-card-editor-accent-ink: var(--primary-text-color);
  }

  * {
    -webkit-tap-highlight-color: transparent;
  }

  ha-form,
  ha-card-conditions-editor {
    -webkit-tap-highlight-color: initial;
  }

  @supports (color: color-mix(in oklab, red, blue)) {
    :host {
      --calendar-card-editor-focus-ring: color-mix(
        in oklab,
        var(--primary-color) 50%,
        var(--primary-text-color)
      );
      --calendar-card-editor-accent-ink: color-mix(
        in oklab,
        var(--primary-color) 40%,
        var(--primary-text-color)
      );
    }
  }

  /* Every word the editor writes in the theme's primary, and every icon in it that rests on a gray
     or on the primary's own tint, in one ink: the card's event ink with the primary as its source,
     as the filter menu's Show All and Hide All take it (the card's "The ink an accent-colored event
     writes its text in"). The primary itself is no text color: Home Assistant's measures 3.26:1 on
     the light card and about 2.7:1 on its own 18% tint, where a word wants 4.5:1. Mixed toward the
     text color, the same declaration darkens it on a light theme and lightens it on a dark one, and
     the relative-color tier puts the chroma back, so it keeps the primary's hue. Two fifths of the
     primary rather than the card's 45%: a word here also rests on the gray a hover lays under it,
     where a yellow primary at 45% read 4.2:1 on the light theme. With that share it holds 4.5:1 on
     the card, its gray and every primary tint the sheet paints, for each of Material's primaries on
     the default themes (tests/editor-accent-ink.test.ts). Without color-mix() it is the text color
     itself, which gives up only the hue. The primary stays where it is no text: a fill, a border,
     a radio, a check box's accent. Gated as the card's relative
     colors are (#731, #742). */
  @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
    (width: round(1px, 1px)) {
    :host {
      --calendar-card-editor-accent-ink: oklab(
        from color-mix(in oklab, var(--primary-color) 40%, var(--primary-text-color)) l
          calc(a * 2.2) calc(b * 2.2)
      );
    }
  }

  .card-config {
    display: flex;
    flex-direction: column;
    padding: 0 0 4px;
  }

  .config-migration {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 16px;
    border-inline-start: 3px solid var(--primary-color);
    border-radius: 4px;
    background: var(--secondary-background-color);
    line-height: 1.4;
  }

  .misplaced-options {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 16px;
    padding: 12px;
    border-inline-start: 3px solid var(--warning-color, #ffa600);
    border-radius: 4px;
    background: var(--secondary-background-color);
    line-height: 1.4;
  }

  .misplaced-options ul {
    margin: 4px 0 0;
    padding-inline-start: 20px;
  }

  .old-options {
    margin: 0;
    padding-inline-start: 20px;
    line-height: 1.4;
  }

  .misplaced-options li,
  .old-options li {
    padding: 2px 0;
  }

  .misplaced-options code,
  .old-options code,
  .audit-meta code {
    font-family: var(--code-font-family, monospace);
    overflow-wrap: anywhere;
  }

  .misplaced-taken {
    color: var(--secondary-text-color);
  }

  /* The banner and its ✕ share one frame, drawn from Home Assistant's theme variables so it
     reads as native in any theme; rgb-primary-color is the primary color as an r, g, b triple,
     which Home Assistant derives for every theme. The fallback triple is its default blue. */
  .quick-setup-entry {
    display: flex;
    align-items: center;
    gap: 4px;
    padding-inline-end: 4px;
    border: 1px solid rgba(var(--rgb-primary-color, 3, 169, 244), 0.32);
    border-radius: var(--ha-card-border-radius, 12px);
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.08);
    transition: background-color 0.15s ease-in-out;
  }

  /* The banner and its ✕ rest on its tint, and answer by deepening it: under a real pointer, so
     the state does not stick after a tap on a touch screen, and while pressed (backlog item 558). */
  @media (hover: hover) {
    .quick-setup-entry:has(.quick-setup-banner:hover) {
      background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
    }
  }

  .quick-setup-entry:has(.quick-setup-banner:active) {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.22);
  }

  .quick-setup-banner {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 16px;
    min-width: 0;
    min-height: 76px;
    padding-block: 14px;
    padding-inline: 16px 4px;
    border: none;
    border-radius: inherit;
    background: none;
    color: var(--primary-text-color);
    cursor: pointer;
    font: inherit;
    text-align: start;
  }

  .quick-setup-banner .nav-chevron {
    fill: var(--calendar-card-editor-accent-ink);
  }

  .quick-setup-dismiss {
    align-self: flex-start;
    margin-top: 4px;
  }

  @media (hover: hover) {
    .icon-button.quick-setup-dismiss:hover {
      background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
    }
  }

  .icon-button.quick-setup-dismiss:active {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.22);
  }

  .quick-setup-banner:focus-visible {
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: -2px;
  }

  .quick-setup-badge {
    flex: none;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    background: var(--primary-color);
    color: var(--text-primary-color, #fff);
    --mdc-icon-size: 24px;
  }

  .quick-setup-text {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .quick-setup-name {
    font-size: 16px;
    font-weight: 500;
  }

  .quick-setup-line {
    color: var(--secondary-text-color);
    font-size: 14px;
  }

  /* Quick Setup in the step-by-step tasks' shared look: the examples as rows in one card, each a
     toggle button with a radio mark, the example's icon and its two lines, and ↗ to its page. */
  .quick-setup-intro {
    margin: 0;
  }

  /* Two classes, so the row wins over the shared .wizard-option, which comes later. */
  .wizard-option.story-option {
    flex-direction: row;
    align-items: center;
    gap: 0;
    padding: 0 4px 0 0;
  }

  /* The row Starting Layout's choices share: its mark, its picture and its lines in a line. */
  .story-tile,
  .display-choice {
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
  }

  .story-tile {
    flex: 1;
    min-height: 64px;
    padding: 10px 8px 10px 16px;
    border: none;
    border-radius: inherit;
    background: none;
    color: var(--primary-text-color);
    cursor: pointer;
    font: inherit;
    text-align: start;
  }

  .story-tile:focus-visible {
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: -2px;
  }

  .story-radio {
    flex: none;
    box-sizing: border-box;
    width: 20px;
    height: 20px;
    border: 2px solid var(--secondary-text-color);
    border-radius: 50%;
  }

  .story-tile[aria-pressed='true'] .story-radio {
    border-color: var(--primary-color);
    background: var(--primary-color);
    box-shadow: inset 0 0 0 3px var(--card-background-color, #fff);
  }

  .story-icon {
    flex: none;
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: 50%;
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.12);
    --mdc-icon-size: 20px;
  }

  .story-icon .icon {
    fill: var(--calendar-card-editor-accent-ink);
  }

  .story-text,
  .display-choice > .display-text {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
    padding: 0;
  }

  .story-name {
    font-weight: 500;
  }

  .story-detail,
  .display-choice .display-description {
    color: var(--secondary-text-color);
    font-size: 12px;
    line-height: 1.4;
  }

  .story-link {
    --mdc-icon-size: 20px;
  }

  .story-link .icon {
    fill: var(--secondary-text-color);
  }

  /* Step 4's switches sit in a card, inset as the preferences under More are. */
  /* Scrolled to its top, a step keeps its heading's ring whole. */
  .quick-setup {
    padding-top: 6px;
  }

  .quick-setup-form.boxed {
    display: block;
    padding: 4px 16px;
    border: 1px solid var(--divider-color);
    border-radius: var(--ha-card-border-radius, 12px);
  }

  /* A step in parts, each under its heading, as Layouts and Taps are. */
  .quick-setup-part {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 8px;
  }

  .quick-setup-heading {
    margin: 0;
    font-size: 16px;
    font-weight: 500;
    line-height: 1.4;
  }

  /* Who uses the card: a row each, its questions under it while it is open. */
  .wizard-option.member {
    gap: 0;
    padding: 0;
  }

  .member-chevron {
    flex: none;
    margin-inline-start: auto;
    fill: var(--secondary-text-color);
  }

  .member.open .member-chevron {
    transform: rotate(180deg);
  }

  .member-body {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 0 16px 12px;
  }

  .member-shared {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .member-offers {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
  }

  /* A question of a part that asks more than one. */
  .answer-question {
    margin: 8px 0 0;
    font-weight: 500;
  }

  /* An answer's row: its mark, its picture and its lines, the whole row pressed. */
  .wizard-option.answer {
    padding: 0;
  }

  .wizard-option .answer-row {
    align-items: center;
    min-height: 48px;
    padding: 8px 16px;
    border-radius: inherit;
  }

  .wizard-option.answer:has(input:focus-visible) {
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: -4px;
  }

  .wizard-option.answer input:focus-visible {
    outline: none;
  }

  /* Review: what Apply leaves, then what it replaces, each a card of rows, a name beside its
     value; on a narrow pane a long value wraps under its name. The rows of one page stand under its
     name, which says where to change them later. */
  .quick-setup-groups {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .quick-setup-place {
    margin: 0;
    padding-bottom: 4px;
    font-size: 12px;
    font-weight: 500;
    line-height: 1.4;
  }

  .quick-setup-review {
    margin: 0;
  }

  .quick-setup-review > div,
  .quick-setup-replaced li {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0 16px;
    padding: 8px 0;
  }

  .quick-setup-place + .quick-setup-review > div:first-child,
  .quick-setup-review > div + div,
  .quick-setup-replaced li + li {
    border-top: 1px solid var(--divider-color);
  }

  .quick-setup-review dt,
  .quick-setup-replaced li > :first-child {
    color: var(--secondary-text-color);
  }

  /* The example's colors, and every layout with its days, one to a line. */
  .quick-setup-swatches,
  .quick-setup-layouts {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .quick-setup-swatches {
    display: flex;
    flex-wrap: wrap;
    gap: 4px 12px;
  }

  .quick-setup-swatches li {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .quick-setup-review .quick-setup-swatches {
    justify-content: flex-end;
  }

  /* People and shared spaces, one under the other: what each holds is a line, not a word. */
  .quick-setup-review .quick-setup-swatches.listed {
    flex-direction: column;
    align-items: flex-start;
  }

  .quick-setup-swatches.listed li {
    align-items: baseline;
    text-align: start;
  }

  .quick-setup-swatches.listed .cal-dot {
    flex: none;
  }

  .quick-setup-colors {
    margin-top: 12px;
  }

  .quick-setup-review dd,
  .quick-setup-change {
    margin: 0;
    margin-inline-start: auto;
    text-align: end;
  }

  .quick-setup-replaces {
    margin: 0;
    font-weight: 500;
  }

  .quick-setup-replaced ul {
    margin: 0;
    padding: 0;
    list-style: none;
  }

  /* What no row says, and the YAML: one line each until opened. */
  .quick-setup-folded {
    gap: 0;
  }

  .quick-setup-fold {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    min-height: 44px;
    margin: -12px -16px;
    padding: 0 16px;
    border-radius: inherit;
    cursor: pointer;
    font-weight: 500;
    list-style: none;
  }

  .quick-setup-fold > .icon {
    fill: var(--secondary-text-color);
  }

  .quick-setup-fold::-webkit-details-marker {
    display: none;
  }

  .quick-setup-folded[open] > .quick-setup-fold > .icon {
    rotate: 180deg;
  }

  .quick-setup-folded[open] > .quick-setup-fold {
    margin-bottom: 4px;
  }

  .quick-setup-fold:focus-visible,
  .quick-setup-yaml:focus-visible {
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: -4px;
  }

  .quick-setup-yaml {
    margin: 0;
    padding: 8px;
    overflow-x: auto;
    font-family: var(--ha-font-family-code, monospace);
    font-size: 12px;
    line-height: 1.5;
  }

  .quick-setup-show-all {
    align-self: flex-start;
    margin-inline-start: -12px;
  }

  .wizard-actions-end {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    margin-inline-start: auto;
  }

  .width-table {
    border: 1px solid var(--divider-color);
    border-radius: var(--ha-card-border-radius, 12px);
    padding: 12px;
  }

  .width-table-title {
    color: var(--primary-text-color);
    font-weight: 500;
    margin-bottom: 8px;
  }

  .width-table table {
    border-collapse: collapse;
    width: 100%;
  }

  .width-table td {
    padding: 2px 0;
    vertical-align: baseline;
  }

  .width-table-width {
    color: var(--primary-text-color);
    font-variant-numeric: tabular-nums;
    padding-right: 12px !important;
    text-align: right;
    white-space: nowrap;
    width: 1%;
  }

  .width-table-layout {
    color: var(--secondary-text-color);
  }

  /* The fit summary's head cells: the layouts across the top, each width down the side. */
  .fit-summary th {
    font-weight: 400;
    padding: 2px 8px 2px 0;
    text-align: start;
    vertical-align: baseline;
  }

  .fit-summary tr:first-child th {
    color: var(--primary-text-color);
    font-weight: 500;
  }

  .fit-summary td.width-table-layout {
    padding-inline-end: 8px;
  }

  /* Four layouts across outgrow a 320px pane: the table scrolls inside its own region. */
  .width-table-scroll {
    overflow-x: auto;
  }

  .width-table-scroll:focus-visible {
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: 2px;
  }

  .width-table + .width-table {
    margin-top: 12px;
  }

  .width-table-note {
    color: var(--secondary-text-color);
    font-size: 12px;
    line-height: 1.3;
    margin-top: 10px;
  }

  /* Undo and Redo above the migration choice. */
  .filter-bar:not(.search-row) {
    padding-bottom: 12px;
  }

  /* The overview's search row: the field takes the width, Undo and Redo sit at its end. Home
     Assistant's field is 56px tall and reserves 8px for a helper line below it, so the 48px
     buttons are aligned with the box rather than with the form: 4px down from its top. */
  .search-row {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 0 6px;
  }

  /* The field and, while it holds a query, its ✕. Where the row is narrower than 340px, as on a
     320px phone, the field takes the whole row and the tools move to a line under it, at its end:
     beside them and the ✕ the field kept no room to type in. Wider, the basis is negative, which
     counts as 0, and the field shares the row as before. */
  .search-field {
    display: flex;
    flex: 1 1 calc((340px - 100%) * 999);
    align-items: flex-start;
    gap: 6px;
    min-width: 0;
  }

  .search-row .filter-form {
    flex: 1;
    min-width: 0;
  }

  .search-row .history-controls {
    margin-top: 4px;
    margin-inline-start: auto;
  }

  /* The search field's ✕, beside Home Assistant's box rather than in it, centered on its 56px. */
  .search-row .search-clear {
    margin-top: 6px;
  }

  .filter-empty {
    color: var(--primary-text-color);
    padding: 24px 8px;
    text-align: center;
  }

  /* The action row sits above the settings rather than below them, so it is visible when
     the row opens instead of after a scroll. That puts the one destructive action where the
     user lands, so Remove is held against the far edge by an auto start margin, apart from the
     two moves, and on a narrow row it wraps onto a line of its own. A toolbar button's row lays
     out Move Up, Move Down and Remove this way. */
  .button-actions {
    border-bottom: 1px solid var(--divider-color);
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
    padding-bottom: 8px;
  }

  .button-actions-safe {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .button-actions .destructive {
    margin-inline-start: auto;
  }

  /* Home Assistant's own Visibility editor, under an entry page's Who Sees It. Its helper reads
     as a form field's helper does, above the editor rather than below it, since the editor grows
     downward as conditions are added. */
  .entity-visibility {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .entity-visibility-helper {
    color: var(--secondary-text-color);
    font-size: 12px;
    line-height: 1.4;
  }

  /* Every text button is a 44px target in weight 500, as Home Assistant's buttons are, and lays
     out an icon beside its label rather than on the text's baseline. */
  .text-button {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    min-height: 44px;
    background: none;
    border: none;
    border-radius: 22px;
    color: var(--calendar-card-editor-accent-ink);
    cursor: pointer;
    font: inherit;
    font-size: 14px;
    font-weight: 500;
    padding: 6px 12px;
  }

  /* Remove is the only action in this row that discards anything, and the only one with
     no inverse: a card editor has no undo, and the block's settings go with it. It takes
     the color Home Assistant gives a destructive action everywhere else rather than
     sitting in a row of four buttons that all look equally safe. */
  .text-button.destructive {
    color: var(--error-color, #db4437);
  }

  /* An inline text action (Reset, Remove, Undo, Edit List, a calendar row's strip) keeps its 44px
     target, but draws its hover, pressed and focus fill as a pill inset 6px top and bottom, 32px
     on one line, so the fill hugs its words rather than dwarfing the line beside it. An add action
     and a filled button draw a fill of their own instead. */
  .text-button:not(.filled, .add-action),
  .strip-button {
    position: relative;
    isolation: isolate;
  }

  .text-button:not(.filled, .add-action)::before,
  .strip-button::before {
    content: '';
    position: absolute;
    inset: 6px 0;
    z-index: -1;
    border-radius: 16px;
  }

  /* Neutral under a real pointer, as Home Assistant's own rows in this dialog are, and the primary
     while pressed; a destructive one presses in the error color instead (backlog item 558). */
  @media (hover: hover) {
    .text-button:not(.filled, .add-action):hover:not(:disabled)::before,
    .strip-button:hover:not(:disabled)::before {
      background: var(--secondary-background-color);
    }
  }

  .text-button:not(.filled, .add-action):active:not(:disabled)::before,
  .strip-button:active:not(:disabled)::before {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
  }

  .text-button.destructive:active:not(:disabled)::before {
    background: color-mix(in srgb, var(--error-color, #db4437) 14%, transparent);
  }

  .text-button:not(.filled, .add-action):focus-visible,
  .strip-button:focus-visible {
    outline: none;
  }

  .text-button:not(.filled, .add-action):focus-visible::before,
  .strip-button:focus-visible::before {
    box-shadow: 0 0 0 2px var(--calendar-card-editor-focus-ring);
  }

  /* High-contrast modes drop every box shadow, and with it the ring above: an outline there,
     whose color the system then chooses. */
  @media (forced-colors: active) {
    .text-button:not(.filled, .add-action):focus-visible,
    .strip-button:focus-visible {
      outline: 2px solid var(--calendar-card-editor-focus-ring);
      outline-offset: -4px;
    }
  }

  /* A filled button keeps its color under the pointer and while pressed, a shade darker, so its
     label keeps its contrast in a dark theme too. */
  @media (hover: hover) {
    .text-button.filled:hover:not(:disabled) {
      background-image: linear-gradient(rgba(0, 0, 0, 0.12), rgba(0, 0, 0, 0.12));
    }
  }

  .text-button.filled:active:not(:disabled) {
    background-image: linear-gradient(rgba(0, 0, 0, 0.2), rgba(0, 0, 0, 0.2));
  }

  .text-button.filled:active:not(:disabled) {
    background-image: linear-gradient(rgba(0, 0, 0, 0.2), rgba(0, 0, 0, 0.2));
  }

  .text-button:disabled {
    color: var(--disabled-text-color);
    cursor: default;
  }

  /* An icon beside a button's label takes the label's color, disabled and destructive included,
     rather than the theme's icon color. */
  .with-icon,
  .strip-button {
    --mdc-icon-size: 18px;
  }

  .with-icon {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .with-icon .icon,
  .strip-button .icon {
    fill: currentcolor;
  }

  /* --- Overview and pages ---------------------------------------------------
     Drawn by the editor itself from Home Assistant's theme variables. Every target is at least
     44px tall, nothing but the bar saying which mode is edited is sticky, and labels wrap rather
     than truncate. */
  .overview,
  .page {
    display: flex;
    flex-direction: column;
    gap: 20px;
  }

  .icon {
    flex: none;
    width: var(--mdc-icon-size, 24px);
    height: var(--mdc-icon-size, 24px);
    fill: var(--icon-primary-color, currentcolor);
  }

  .icon-button {
    flex: none;
    display: inline-grid;
    place-items: center;
    width: 44px;
    height: 44px;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: none;
    color: var(--primary-text-color);
    cursor: pointer;
  }

  /* Every control in the editor answers as its text buttons do: neutral under a real pointer, so
     the state does not stick after a tap on a touch screen, and the primary while pressed, which
     tells a touch that it took. Where a control holds a control of its own, the inner one answers
     and the outer stays still (backlog item 558). */
  @media (hover: hover) {
    .icon-button:hover,
    .nav-row:hover,
    .display-choice:hover,
    .chip-choice:not(:has(input:checked)):hover {
      background: var(--secondary-background-color);
    }
  }

  .icon-button:focus-visible,
  .audit-edit:focus-visible,
  .nav-row:focus-visible,
  .text-button:focus-visible,
  .link:focus-visible,
  .field:focus-visible,
  .heading:focus-visible,
  .page-title:focus-visible,
  .wizard-title:focus-visible,
  .display-choice:has(input:focus-visible),
  .chip-choice:has(input:focus-visible) {
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: 2px;
  }

  .heading:focus:not(:focus-visible),
  .page-title:focus:not(:focus-visible),
  .wizard-title:focus:not(:focus-visible),
  .field:focus:not(:focus-visible) {
    outline: none;
  }

  /* Headings and titles take focus only when the editor moves it there, and show its ring only
     after the keyboard. WebKit matches focus-visible on that focus after a press or a tap too, so
     the editor marks a pointer as the last input itself (pointer, set in element.ts). */
  :host([pointer]) .heading:focus,
  :host([pointer]) .page-title:focus,
  :host([pointer]) .wizard-title:focus,
  :host([pointer]) .field:focus,
  :host([pointer]) .add-dialog-head h2:focus {
    outline: none;
  }

  .label {
    padding: 0;
    color: var(--primary-text-color);
    font-weight: 500;
  }

  .hint,
  .page-line {
    margin: 0;
    color: var(--secondary-text-color);
    font-size: 12px;
    line-height: 1.45;
  }

  .page-line {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    --mdc-icon-size: 16px;
  }

  /* A card-built control's helper sits where Home Assistant's own helpers sit, inset from the
     field's edge. */
  .field .hint:not(.color-kept),
  .displays > .hint,
  .chip-group ~ .hint,
  .entity-visibility-helper {
    padding-inline: 16px;
  }

  .displays,
  .chips {
    display: flex;
    flex-direction: column;
    gap: 8px;
    min-width: 0;
    margin: 0;
    padding: 0;
    border: none;
  }

  .chip-choices {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  /* Start Date's choices are native radios drawn as the toggle chips are: the circle hidden, the
     chosen one tinted with a check, so the state never rests on color alone. The radio keeps the
     arrow keys and the group's name; it takes no pointer events. Positioned, so the hidden radio's
     containing block is its own chip: left unpositioned, it was Home Assistant's dialog body,
     across the shadow boundary, and WebKit scrolled that body to the radio whenever it took focus,
     preventScroll or not. A hidden input's chip or row must always be positioned. */
  .chip-choice {
    position: relative;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    padding: 0 14px;
    border: 1px solid var(--divider-color);
    border-radius: 22px;
    cursor: pointer;
    font-size: 14px;
    --mdc-icon-size: 18px;
  }

  .chip-choice input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .chip-choice:has(input:checked) {
    border-color: transparent;
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.18);
    color: var(--calendar-card-editor-accent-ink);
  }

  .chip-choice:has(input:checked) .icon {
    fill: currentcolor;
  }

  .display-choice:has(input:checked) {
    border-color: var(--primary-color);
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.08);
  }

  input[type='radio'] {
    accent-color: var(--primary-color);
  }

  /* A fieldset's legend is no flex item, so the gap under it is its own. */
  .chips > legend,
  .displays > legend {
    margin-bottom: 8px;
  }

  /* Orange, as the mockup draws it, so the line stands out: the warning color mixed toward the
     text color, as the card's today tile mixes its digits, since the warning color alone is under
     2:1 on a light theme. At 55% the 12px text measures 4.8 to 5.0 to 1 on stock HA light (#fff,
     #fafafa), 10.6 to 11.7 on stock HA dark (#1c1c1c, #111) and 4.9 to 5.3 on a Material light
     theme warning in #ff9800. The eye takes the same color, the plain warning color being under
     3:1 on a light theme. Without color-mix() the line keeps the hint's secondary text color. */
  .scope-preview {
    display: flex;
    align-items: center;
    gap: 8px;
    font-weight: 500;
    --mdc-icon-size: 18px;
  }

  .scope-preview .icon {
    fill: currentcolor;
  }

  .scope-preview-text {
    flex: 1 1 auto;
    min-width: 0;
  }

  @supports (color: color-mix(in oklab, red, blue)) {
    .scope-preview {
      color: color-mix(in oklab, var(--warning-color, #ffa600) 55%, var(--primary-text-color));
    }
  }

  /* Starting Layout: a row per layout, stacked, each in the shape of Quick Setup's example rows
     (the row, text and line rules there are shared): the radio, the layout's picture, then its
     name over its description, so every name and description stays whole in every language at
     any width. Native radios, so the arrow keys move from row to row. Each row is a frame of its
     own, the chosen one in the primary color and tinted. */
  .display-choices {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .display-choice {
    box-sizing: border-box;
    min-height: 44px;
    padding: 8px 12px;
    border: 1px solid var(--divider-color);
    border-radius: 12px;
    cursor: pointer;
  }

  .display-choice input {
    flex: none;
    width: 20px;
    height: 20px;
    margin: 0;
  }

  .display-image {
    flex: none;
    width: 48px;
    height: 32px;
    object-fit: contain;
  }

  .display-text {
    display: flex;
    flex-direction: column;
    padding-top: 2px;
  }

  .display-label {
    font-weight: 500;
  }

  .display-description {
    color: var(--secondary-text-color);
    font-size: 12px;
    line-height: 1.35;
  }

  .display-choice .display-description {
    overflow-wrap: break-word;
  }

  /* Layouts: Starting Layout's rows, each split in two. The radio sits in a zone of its own at the
     start, behind a divider, and is the one thing that picks the layout the card opens in; the rest
     of the row is a button that opens the layout's page. The row keeps its frame and the chosen
     one its tint, so the choice reads as before. */
  .display-choice.layout-choice {
    align-items: stretch;
    gap: 0;
    padding: 0;
    cursor: default;
  }

  /* Each half draws its own fill under the pointer and while pressed, so the row draws none; the
     chosen row keeps its tint. */
  @media (hover: hover) {
    .display-choice.layout-choice:not(:has(input:checked)):hover {
      background: none;
    }
  }

  /* Each half rounds the corners it shares with the row, to the row's 12px less its 1px border, so
     its fill follows the frame rather than squaring off across it. The frame does not clip, so the
     row's focus ring is never cut. Logical corners, so a right-to-left editor needs no rule of its
     own. */
  .layout-pick {
    flex: none;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 52px;
    min-height: 48px;
    border-inline-end: 1px solid var(--divider-color);
    border-start-start-radius: 11px;
    border-end-start-radius: 11px;
    cursor: pointer;
  }

  .layout-open {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    min-height: 48px;
    padding: 8px 4px 8px 12px;
    border: none;
    border-radius: 0;
    border-start-end-radius: 11px;
    border-end-end-radius: 11px;
    background: none;
    color: var(--primary-text-color);
    cursor: pointer;
    font: inherit;
    text-align: start;
  }

  @media (hover: hover) {
    .layout-pick:hover,
    .layout-open:hover {
      background: var(--secondary-background-color);
    }
  }

  /* Drawn 4px in, so the row's own fill lies on both sides of the ring: at 2px it touched the
     chosen row's frame, which is the primary color itself. */
  .layout-open:focus-visible {
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: -4px;
  }

  .layout-open > .display-text {
    flex: 1;
    min-width: 0;
  }

  .row-group > .frame-hint {
    padding: 0 16px 4px;
  }

  .layout-block > .layout-defaults {
    margin-inline: 0;
  }

  /* Layout Defaults ends the Layouts block 12px above its edge, so it rounds its bottom corners as
     a list's last row does: the frame's radius less its border and those 12px, which at the
     default radius is nothing. */
  .layout-block > .layout-defaults:last-child > .nav-row:last-child {
    border-bottom-left-radius: calc(var(--ha-card-border-radius, 12px) - 13px);
    border-bottom-right-radius: calc(var(--ha-card-border-radius, 12px) - 13px);
  }

  .layouts-help {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin-bottom: 4px;
  }

  .layouts-help .text-button {
    display: inline;
    min-height: 0;
    padding: 0;
    font-size: inherit;
    vertical-align: baseline;
  }

  .row-group {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--divider-color);
    border-radius: var(--ha-card-border-radius, 12px);
    padding: 4px 0;
  }

  /* A row at the frame's top or bottom rounds the two corners it shares with it: the frame's
     radius less its 1px border and the 4px between it and the rows. That puts the fill's curve
     inside the frame's, touching it at the sides, where a square corner would cross it. A theme
     radius taller than the heading above a list's first row would reach that row too, which this
     leaves square. The frame does not clip, so a focused row's ring is never cut. */
  .row-group > .rows:first-child > .nav-row:first-child,
  .row-group > .result:first-child > .nav-row {
    border-top-left-radius: calc(var(--ha-card-border-radius, 12px) - 5px);
    border-top-right-radius: calc(var(--ha-card-border-radius, 12px) - 5px);
  }

  .row-group > .rows:last-child > .nav-row:last-child,
  .row-group > .result:last-child > .nav-row,
  .row-group > .nav-row:last-child {
    border-bottom-left-radius: calc(var(--ha-card-border-radius, 12px) - 5px);
    border-bottom-right-radius: calc(var(--ha-card-border-radius, 12px) - 5px);
  }

  .row-group > .heading {
    padding: 8px 16px 4px;
  }

  .heading {
    margin: 0;
    color: var(--primary-text-color);
    font-size: 14px;
    font-weight: 500;
    line-height: 1.4;
  }

  .nav-row {
    display: flex;
    align-items: center;
    gap: 16px;
    width: 100%;
    min-height: 56px;
    padding: 8px 16px;
    border: none;
    background: none;
    color: var(--primary-text-color);
    cursor: pointer;
    font: inherit;
    text-align: start;
  }

  .nav-icon,
  .nav-chevron {
    color: var(--secondary-text-color);
  }

  .nav-chevron:dir(rtl) {
    transform: scaleX(-1);
  }

  .nav-text {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .nav-summary {
    color: var(--secondary-text-color);
    font-size: 12px;
    line-height: 1.45;
  }

  /* A page header is two rows at every width: Back and the title, which keeps the whole first
     row, then the actions at the second row's end. Sharing one row, a long title wrapped beside
     them, at some widths and not others, and the actions dropped to a row of their own at others. */
  .page-head {
    display: grid;
    grid-template-columns: 48px minmax(0, 1fr);
    align-items: center;
    gap: 0 8px;
    margin-inline-start: -8px;
  }

  /* A page header's actions, Search Settings first, sit together at the second row's end. */
  .head-actions {
    display: flex;
    grid-column: 1 / -1;
    justify-self: end;
    align-items: center;
  }

  .head-actions .history-controls {
    margin-inline-start: 0;
  }

  .head-search {
    width: 48px;
    height: 48px;
  }

  /* Undo and Redo: at the end of the overview's search row and of every page header. */
  .history-controls {
    display: flex;
    justify-content: flex-end;
    margin-inline-start: auto;
  }

  .history-button {
    width: 48px;
    height: 48px;
  }

  .history-button:disabled {
    color: var(--disabled-text-color, #bdbdbd);
    cursor: default;
  }

  @media (hover: hover) {
    .history-button:disabled:hover {
      background: none;
    }
  }

  /* Pick From Preview, after Undo and Redo, tinted while a pick is on. */
  .search-row .pick-button {
    margin-top: 4px;
  }

  .pick-button[aria-pressed='true'] {
    color: var(--calendar-card-editor-accent-ink);
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
  }

  .pick-button[aria-pressed='true'] .icon {
    fill: currentcolor;
  }

  /* The overview header's ⋯ menu of preferences: under its button, at the row's end, and never
     wider than the dialog leaves on a phone. Each item is a 48px target with a check column. */
  .menu-wrap {
    position: relative;
    flex: none;
  }

  .search-row .menu-wrap {
    margin-top: 4px;
  }

  .menu-button {
    width: 48px;
    height: 48px;
  }

  .menu {
    position: absolute;
    inset-inline-end: 0;
    top: calc(100% + 4px);
    z-index: 4;
    display: flex;
    flex-direction: column;
    width: max-content;
    max-width: min(320px, calc(100vw - 48px));
    padding: 4px 0;
    border: 1px solid var(--divider-color);
    border-radius: 8px;
    background: var(--card-background-color, var(--primary-background-color));
    box-shadow: var(--ha-card-box-shadow, 0 2px 8px rgba(0, 0, 0, 0.2));
  }

  .menu-item {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    min-height: 48px;
    padding: 10px 16px 10px 12px;
    border: none;
    background: none;
    color: var(--primary-text-color);
    cursor: pointer;
    font: inherit;
    text-align: start;
  }

  .menu-item:focus-visible {
    background: var(--secondary-background-color);
  }

  @media (hover: hover) {
    .menu-item:hover {
      background: var(--secondary-background-color);
    }
  }

  .menu-item:active {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
  }

  .menu-item:focus-visible {
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: -2px;
  }

  /* The first and last items round the corners they share with the menu: its 8px less its 1px
     border and 4px padding. */
  .menu-item:first-child {
    border-top-left-radius: 3px;
    border-top-right-radius: 3px;
  }

  .menu-item:last-child {
    border-bottom-left-radius: 3px;
    border-bottom-right-radius: 3px;
  }

  /* A checkbox's box, empty or checked, so an item reads as off as plainly as it reads as on. */
  .menu-check {
    flex: none;
    box-sizing: border-box;
    display: grid;
    place-items: center;
    width: 18px;
    height: 18px;
    margin: 1px;
    border: 2px solid var(--secondary-text-color);
    border-radius: 2px;
    --mdc-icon-size: 16px;
  }

  .menu-check.checked {
    border-color: var(--primary-color);
    background: var(--primary-color);
    color: var(--text-primary-color, #fff);
  }

  .menu-check .icon {
    fill: currentcolor;
  }

  .menu-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .menu-note {
    color: var(--secondary-text-color);
    font-size: 12px;
    line-height: 1.4;
  }

  /* What the editor draws while its language is on its way. */
  .loading {
    margin: 16px 0;
    color: var(--secondary-text-color);
  }

  /* The line a removal or an applied story leaves, until the next change. */
  .status-bar {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 4px 4px 12px;
    border-radius: 8px;
    background: var(--secondary-background-color);
  }

  .status-text {
    flex: 1;
    min-width: 0;
  }

  /* A fresh card's note on the calendar it was started with, and Change Calendar. */
  .started-with {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    color: var(--secondary-text-color);
    font-size: 14px;
  }

  /* The upgrade's receipt: its sentences, then its two buttons, which wrap under them. */
  .upgrade-receipt {
    flex-wrap: wrap;
    padding: 8px 4px 4px 12px;
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.08);
  }

  .upgrade-receipt .status-text {
    flex-basis: 100%;
  }

  .upgrade-actions {
    display: flex;
    flex-wrap: wrap;
    margin-inline-start: -12px;
  }

  /* Each calendar whose hidden field the details now show, with Make It Private under it. */
  .upgrade-details {
    flex-basis: 100%;
    margin: 4px 0 0;
    padding: 0;
    list-style: none;
  }

  .upgrade-details li {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    margin-top: 4px;
  }

  .upgrade-details .text-button {
    margin-inline-start: -12px;
  }

  .page-head .icon-button:not(.head-search):dir(rtl),
  .page-foot .icon:dir(rtl) {
    transform: scaleX(-1);
  }

  /* A title focused when its page opens draws its ring 4 px out (2 px off its edge, 2 px wide), so
     the subtitle starts that far under it, clear of the ring. */
  .page-titles {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .page-title {
    margin: 0;
    font-size: 18px;
    font-weight: 500;
  }

  .page-sub {
    color: var(--secondary-text-color);
    font-size: 12px;
  }

  .page-group {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  /* Each heading of a page and what it holds is a card, as Home Assistant draws its own, so which
     settings belong together reads at a glance on a long page. Its text sits 16 px inside the
     edge, as in Home Assistant's cards: 12 px here and the 4 px every row keeps. */
  .page > .page-group:not(.audit-group) {
    padding: 12px;
    border: 1px solid var(--ha-card-border-color, var(--divider-color));
    border-radius: var(--ha-card-border-radius, 12px);
  }

  .page > .page-group:not(.audit-group) > .heading,
  .page > .page-group:not(.audit-group) > .hint,
  .page > .page-group:not(.audit-group) > .page-line,
  .page > .page-group:not(.audit-group) > .gate-line {
    padding-inline: 4px;
  }

  .page > .page-group > .heading {
    font-size: 15px;
    font-weight: 600;
  }

  .page-foot {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0 16px;
    padding-top: 12px;
    border-top: 1px solid var(--divider-color);
  }

  /* The page's documentation, at the end of the foot's line: opens the site in a new tab. */
  .docs-link {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 44px;
    color: var(--calendar-card-editor-accent-ink);
    font-size: 14px;
    font-weight: 500;
    text-decoration: none;
    --mdc-icon-size: 18px;
  }

  @media (hover: hover) {
    .docs-link:hover {
      text-decoration: underline;
    }
  }

  .page-foot .text-button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    min-height: 44px;
  }

  /* A link is a 24px target both ways, WCAG's least: a layout named by one character, as Japanese
     names Columns and Month (列, 月), is half that wide, and two side by side came closer than
     their targets allow. Its words are centered in the room this leaves. */
  .link {
    min-height: 24px;
    min-width: 24px;
    padding: 0;
    border: none;
    background: none;
    color: var(--calendar-card-editor-accent-ink);
    cursor: pointer;
    font: inherit;
    text-decoration: underline;
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: 4px;
    border-radius: 4px;
  }

  /* Use a Pattern and Use Words: a small link under their list, in line with its helper. */
  /* Use a Pattern or Use Words: an inline text action as Reset is, its words where a link's were. */
  .word-mode {
    align-self: flex-start;
    margin-inline-start: 4px;
    font-size: 13px;
  }

  /* --- Show what applies -----------------------------------------------------
     The line under a field with what its state words leave out and its Reset or Remove; a
     heading's Add row and gate lines. */
  /* A family's Remove, under the heading it removes. */
  .heading-action {
    margin-top: -12px;
  }

  .field-line {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    color: var(--secondary-text-color);
    font-size: 12px;
    line-height: 1.45;
    --mdc-icon-size: 16px;
  }

  .field-line-body {
    flex: 1;
    min-width: 0;
  }

  /* Stored Settings: a row per stored line, its label, value and the lines under them as
     one button, and its strip under it while open. */
  .audit-head,
  .audit-row,
  .audit-line,
  .audit-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 8px;
  }

  /* A basis of its own, so a long "Go to {name}" moves to a line of its own on a phone rather
     than squeezing the calendar's name into a narrow column beside it. */
  .audit-head .heading {
    flex: 1 1 12em;
  }

  .audit-head > .cal-badge-text + .heading {
    flex-basis: min(12em, 50%);
    min-inline-size: 0;
    overflow-wrap: anywhere;
  }

  .audit-head > .cal-badge-text ~ .text-button {
    max-inline-size: 100%;
    min-inline-size: 0;
    overflow-wrap: anywhere;
  }

  .audit-meta {
    color: var(--secondary-text-color);
    font-size: 12px;
  }

  .audit-row {
    flex-direction: column;
    align-items: stretch;
    border-top: 1px solid var(--divider-color);
  }

  .audit-row > .strip {
    margin-bottom: 8px;
  }

  /* "Grid Has Its Own: 5", a line each under the tags. */
  .audit-own {
    flex-basis: 100%;
  }

  .audit-text {
    flex: 1;
    min-width: 0;
    padding: 4px 0;
  }

  .audit-edit {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    justify-content: center;
    gap: 2px;
    width: 100%;
    min-height: 48px;
    padding: 4px 0;
    border: none;
    background: none;
    color: inherit;
    font: inherit;
    text-align: start;
    cursor: pointer;
  }

  .audit-line {
    justify-content: space-between;
  }

  .audit-value {
    overflow-wrap: anywhere;
  }

  .tag {
    padding: 0 6px;
    border-radius: 8px;
    background: var(--secondary-background-color);
    color: var(--primary-text-color);
  }

  /* Not in Use: text in the primary text color on a warning tint, since the warning color as
     text on a light theme is under 2:1. */
  .tag.warning {
    background: rgba(var(--rgb-warning-color, 255, 166, 0), 0.24);
    color: var(--primary-text-color);
  }

  .field-note,
  .gate-line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 8px;
    margin: 0;
  }

  .gate-line {
    color: var(--secondary-text-color);
    font-size: 12px;
    line-height: 1.45;
  }

  /*
    Reset or Remove under a field names what it leaves, "Reset to Follow Home Assistant", on one
    line at any width: a value too long for the line ends in an ellipsis rather than wrapping
    the button under its icon.
  */
  .line-button {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    max-width: 100%;
    min-height: 44px;
    font-size: 13px;
    white-space: nowrap;
    --mdc-icon-size: 16px;
  }

  .line-text {
    overflow: hidden;
    text-overflow: ellipsis;
  }

  /* --- A setting's head row -------------------------------------------------
     Every setting has a 44 px head row drawn the same folded and open, one grid of three columns:
     name and, while folded, value, which ends next to the chevron; the chevron; ⓘ, at the row's
     end on every row, so it lines up down every page. Under the name, the setting's facts, none of
     them pressable. Nothing of the editor's sits inside Home Assistant's field box, which an open
     setting draws below its head, so nothing covers the box's arrow, clear button, spinner or
     suffix, and nothing in the head moves when the setting opens: a second press lands where the
     first did. A switch keeps Home Assistant's own row, label and switch, across the name and
     chevron columns, so every switch ends where the chevrons end. */
  .setting {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  /* Settings read as one list. The space after an open one is its own, so opening a setting
     never moves its head. */
  .setting + .setting {
    margin-top: -8px;
  }

  .setting.open {
    padding-bottom: 8px;
  }

  .setting-head {
    position: relative;
    display: grid;
    grid-template-columns: minmax(0, 1fr) 32px 44px;
    align-items: start;
    min-height: 44px;
    border-radius: 4px;
  }

  .setting-head > .setting-text,
  .setting-head > .setting-control {
    grid-column: 1;
    grid-row: 1;
  }

  .setting-head > .setting-text {
    margin-inline-end: 4px;
  }

  /* A switch has no chevron: Home Assistant's switch row takes its column. */
  .setting-head.switch > .setting-control {
    grid-column: 1 / 3;
  }

  .setting-head.switch .setting-end {
    display: none;
  }

  /* Home Assistant centers its switch on a label that wraps, so ⓘ follows it. */
  .setting-head.switch > .setting-tools > * {
    align-self: center;
  }

  /* The row's fill is its toggle's, whose target covers the row (.setting-toggle::after). ⓘ and
     Reset or Remove sit above it and answer for themselves, so the row stays still while one of
     them is under the pointer or pressed, as a calendar's row does for its handle (backlog item
     558). Keyed on :hover and :active alone, the row took both from any control inside it. */
  @media (hover: hover) {
    .setting-head.folds:has(> .setting-toggle:hover) {
      background: var(--secondary-background-color);
    }
  }

  .setting-head.folds:has(> .setting-toggle:active) {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
  }

  /* A setting's facts, under its name, inside the row they belong to: Set, what the value
     reaches, where it comes from, each in a form of its own, and a line for each layout that uses
     something else. None of them can be pressed, so none of them is drawn as a button: no fill, no
     border, no link color. They let a press through to the row's toggle. */
  .setting-head > .setting-facts {
    grid-column: 1 / 3;
    grid-row: 2;
    margin-top: -10px;
    padding: 0 0 10px;
    padding-inline-start: 4px;
    pointer-events: none;
  }

  .setting-head.switch > .setting-facts {
    margin-top: 0;
  }

  /* Reset or Remove after Set: a 44 px target, so its line is 44 px tall, starting in the space
     under the name, which is never a target on a stored setting. It stays 16 px clear of the ⓘ
     column, and under a switch, whose whole label row toggles it, 16 px below that row. */
  .setting-facts.has-actions {
    align-items: center;
    min-height: 44px;
    padding-inline-end: 16px;
  }

  .setting-head > .setting-facts.has-actions {
    margin-top: -12px;
    padding-bottom: 0;
  }

  .setting-head.switch > .setting-facts.has-actions {
    margin-top: 8px;
  }

  .setting-facts .line-button {
    pointer-events: auto;
  }

  .setting-facts {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 2px 12px;
    color: var(--secondary-text-color);
    font-size: 12px;
    line-height: 16px;
    --mdc-icon-size: 14px;
  }

  .fact {
    display: inline-flex;
    align-items: flex-start;
    gap: 4px;
  }

  .fact .icon {
    flex: none;
    width: 14px;
    height: 14px;
    margin-top: 1px;
    fill: currentcolor;
  }

  /* Set: a dot in the primary color and the word, in the text color. A status, never a link. */
  .fact-set {
    align-items: center;
    color: var(--primary-text-color);
    font-weight: 500;
  }

  .fact-set::before {
    content: '';
    flex: none;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--primary-color);
  }

  /* A layout's own value: a line of its own, after that layout's icon. */
  .fact-layout {
    flex-basis: 100%;
  }

  .setting-text {
    display: flex;
    align-items: baseline;
    gap: 0 8px;
    min-width: 0;
    padding: 12px 0;
    padding-inline-start: 4px;
    color: var(--primary-text-color);
    font: inherit;
    line-height: 20px;
    text-align: start;
  }

  .setting-toggle {
    border: none;
    background: none;
    cursor: pointer;
  }

  /* The whole row is the toggle; ⓘ sits above it. */
  .setting-toggle::after {
    content: '';
    position: absolute;
    inset: 0;
    border-radius: 4px;
  }

  .setting-toggle:focus-visible {
    outline: none;
  }

  .setting-toggle:focus-visible::after {
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: 2px;
  }

  /* At least as wide as the name's longest word, so the value gives way before a word splits. */
  .setting-name {
    flex: 1 1 0;
    min-width: min-content;
  }

  /* A long label breaks between words only; a word longer than the whole line is the one case
     that breaks inside it. */
  .setting-label {
    overflow-wrap: break-word;
    hyphens: manual;
  }

  /* One line, cut with an ellipsis, so a folded head is as tall open as folded and an opened
     setting leaves no gap where a long value wrapped. It ends next to the chevron. Up to 45% of
     the row, so the name, which says what the setting is, keeps the rest to wrap in. */
  .setting-value {
    flex: 0 1 auto;
    max-width: 45%;
    margin-inline-start: auto;
    overflow: hidden;
    color: var(--secondary-text-color);
    font-size: 13px;
    text-align: end;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* Kept in place while open, so the row wraps the same in both states. */
  .setting-kept {
    visibility: hidden;
  }

  /* A switch: Home Assistant's own row, label and switch, starts the head, and ⓘ sits on its
     line. Home Assistant draws that line, 24 px, at the top of a 56 px box it keeps out of reach,
     so the box is moved down to center the line in the 44 px head, and the empty part below it is
     taken back. */
  .setting-head.switch {
    align-items: flex-start;
  }

  .setting-head.switch .setting-control {
    margin-top: 10px;
    padding-inline-start: 4px;
  }

  .setting-control {
    min-width: 0;
  }

  /* The chevron and ⓘ each take a column of the head; they sit above the toggle. */
  .setting-tools {
    display: contents;
  }

  .setting-tools > * {
    position: relative;
    z-index: 1;
    grid-row: 1;
  }

  .setting-head > .setting-tools > .setting-end {
    grid-column: 2;
  }

  .setting-head > .setting-tools > .setting-info,
  .setting-head > .setting-tools > .setting-slot {
    grid-column: 3;
  }

  .setting-target {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-width: 44px;
    min-height: 44px;
    padding: 0 2px;
    border: none;
    border-radius: 22px;
    background: none;
    color: var(--secondary-text-color);
    cursor: pointer;
    font: inherit;
  }

  .setting-target:focus-visible {
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: -2px;
  }

  .setting-info {
    --mdc-icon-size: 20px;
  }

  @media (hover: hover) {
    .setting-info:hover {
      color: var(--primary-text-color);
    }
  }

  /* Pressed, too, so a touch on ⓘ answers there rather than on the row around it. */
  .setting-info:active {
    color: var(--primary-text-color);
  }

  .setting-slot {
    flex: none;
    width: 44px;
  }

  /* The chevron's slot is kept where nothing folds, so ⓘ lines up down the page. */
  .setting-end {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 32px;
    min-height: 44px;
    color: var(--secondary-text-color);
    pointer-events: none;
    --mdc-icon-size: 20px;
  }

  /* A helper, set apart from the facts above it: the body's own text, after a rule, with no box
     around it, so it reads as words about the setting rather than as a control. */
  .setting-help {
    margin: 0 4px 4px;
    padding-inline-start: 10px;
    border-inline-start: 2px solid var(--divider-color);
    color: var(--primary-text-color);
    font-size: 13px;
  }

  .setting-help[hidden] {
    display: none;
  }

  /* A phone's dialog: the value gives its width to the name, which matters more. */
  :host([narrow]) .setting-value {
    display: none;
  }

  /* No value to give way: a word longer than the whole line is the one that breaks. */
  :host([narrow]) .setting-name {
    min-width: 0;
  }

  /* A setting a gate withholds, in its place: its name, and under it, where its facts would be,
     when it appears. Beside the name, the sentence sat where values sit and read on from it. */
  .setting-gated {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 2px;
    min-height: 44px;
    padding: 12px 0 10px;
    padding-inline: 4px 76px;
    color: var(--secondary-text-color);
  }

  .setting-gated > .setting-label {
    line-height: 20px;
  }

  .setting-gated-when {
    font-size: 12px;
    line-height: 16px;
  }

  /* A gate line shared by several settings reads as a sentence, the width of the card. */
  .setting-gated > .setting-gated-when:only-child {
    padding: 0;
    line-height: 1.45;
  }

  .setting-gated:has(> .setting-gated-when:only-child) {
    padding-inline-end: 0;
  }

  /* A heading with nothing to edit until its part is on, or an entity chosen: Off or No Entity
     beside its title, then the button that changes that, then one line naming what it holds. */
  .heading-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0 12px;
  }

  .heading-row > .heading {
    flex: 1 1 auto;
    padding-inline: 4px;
    font-size: 15px;
    font-weight: 600;
  }

  .heading-state {
    color: var(--secondary-text-color);
    font-size: 13px;
  }

  .heading-row > .line-button {
    margin-inline-end: -8px;
  }

  .off-group > .gate-summary {
    margin: -8px 0 0;
  }

  /* --- The calendar list and entry pages ------------------------------------
     A row per entry; a calendar listed more than once gets a row of its own, its entries indented
     under it. Every target is at least 44px. */
  .cal-list,
  .cal-group {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .cal-list {
    gap: 8px;
  }

  .cal-row {
    display: flex;
    align-items: center;
    gap: 4px;
    min-height: 56px;
    border: 1px solid var(--divider-color);
    border-radius: 12px;
  }

  .cal-row-entry {
    margin-inline-start: 28px;
  }

  /* The overview's Calendars block is one card, as Settings and More are (the D03 mockup): its
     heading and Add Calendar inside it, and a calendar's rows set apart from the next calendar's
     by a divider rather than by a border of their own. The divider is each calendar's bottom
     edge, so it follows the order the keyboard grab previews, which moves rows by CSS order.
     The toolbar's button list keeps a bordered card per row. */
  /* The overview's framed blocks: Calendars, and Starting Layout around Card Displays. */
  .cal-block,
  .layout-block {
    padding: 4px 0 12px;
    border: 1px solid var(--divider-color);
    border-radius: var(--ha-card-border-radius, 12px);
  }

  .cal-block > .heading,
  .layout-block > .heading {
    padding-top: 8px;
  }

  .cal-block > :not(.cal-list),
  .layout-block > * {
    margin-inline: 16px;
  }

  .cal-block .cal-list,
  .cal-block .cal-group {
    gap: 0;
  }

  .cal-block .cal-group {
    border-bottom: 1px solid var(--divider-color);
  }

  .cal-block .cal-row {
    border: none;
    border-radius: 0;
  }

  /* An entry under its calendar's row hangs from a line under the calendar's drag handle. */
  .cal-block .cal-row-entry {
    margin-inline-start: 19px;
    border-inline-start: 2px solid var(--divider-color);
  }

  /* Its dot, label and name start where a single row's do: the handle's 40px, the row's 4px gap
     and the body's own 4px, 48px in all, less the 19px margin and the 2px line. */
  .cal-block .cal-row-entry > .cal-body {
    padding-inline-start: 27px;
  }

  .cal-block .strip {
    margin: 0 8px 8px;
  }

  .cal-block .cal-list > .status-bar {
    margin: 4px 8px;
  }

  /* Hovering a row's body fills the whole row, its handle and ⋮ included, and so does pressing it,
     in the primary. */
  @media (hover: hover) {
    .cal-block .cal-row:has(> .cal-body:hover) {
      background: var(--secondary-background-color);
    }
  }

  .cal-block .cal-body {
    border-radius: 0;
  }

  @media (hover: hover) {
    .cal-block .cal-body:hover {
      background: none;
    }
  }

  .cal-block .cal-group.grabbed {
    border-radius: 8px;
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: -2px;
  }

  /* A profile's page frames each of its calendars' and lists' rows on their own, so the one the
     keyboard grab holds is ringed outside its rows, in the gap between them. */
  .profile-child-list > .cal-group.grabbed {
    border-radius: 12px;
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: 2px;
  }

  .cal-body {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    min-height: 56px;
    padding: 8px 4px 8px 16px;
    border: none;
    border-radius: 12px;
    background: none;
    color: var(--primary-text-color);
    cursor: pointer;
    font: inherit;
    text-align: start;
  }

  .drag-handle + .cal-body,
  .drag-spacer + .cal-body {
    padding-inline-start: 4px;
  }

  .cal-body:focus-visible,
  .cal-filter:focus-visible {
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: 2px;
  }

  /* A row's body and its drag handle answer the pointer with a fill, as every control in the editor
     does: given the ring, a row under the pointer read as the keyboard's (backlog item 558). In a
     calendar's block the row draws it for the body, above. */
  @media (hover: hover) {
    .cal-body:hover,
    .drag-handle:hover {
      background: var(--secondary-background-color);
    }
  }

  /* --- Reordering -------------------------------------------------------------
     A calendar's drag handle. Only the handle stops touch scrolling, so a finger on the rest of
     a row still scrolls the dialog. While the keyboard grab holds a calendar its row is marked
     and the list shows the preview order by CSS order (views/calendars.ts); while a pointer drags
     one, it and the rows it passes move by transform (views/reorder.ts). */
  .drag-handle {
    flex: none;
    align-self: stretch;
    display: flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    min-height: 44px;
    padding: 0;
    border: none;
    border-radius: 12px;
    background: none;
    color: var(--secondary-text-color);
    cursor: grab;
    touch-action: none;
  }

  .row-more[aria-expanded='true'] {
    background: var(--secondary-background-color);
  }

  .drag-handle:focus-visible {
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: -4px;
  }

  .drag-handle[aria-pressed='true'] {
    color: var(--calendar-card-editor-accent-ink);
  }

  /* --- One mode at a time --------------------------------------
     The bar at a topic's top says which mode an edit is for and stays in view while the page
     scrolls under it, so its ground is opaque: the theme's gray while every mode is edited, the
     primary's tint and frame while one is by itself. The choice is a pill of the card's own ground
     in it, framed, so it never rests on color alone. Drawn unlike the toggle chips, any number of
     which can be on: here one always is. */
  .mode-slot {
    position: sticky;
    top: 0;
    z-index: 2;
  }

  .mode-bar {
    position: relative;
    z-index: 0;
    box-sizing: border-box;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px 4px;
    padding: 3px 4px;
    border: 1px solid var(--divider-color);
    border-radius: 12px;
    background: var(--secondary-background-color);
  }

  /* Where the dialog's pane that could scroll never does (views/pinned-bar.ts). */
  .mode-bar.pinned {
    position: fixed;
  }

  .mode-bar.one {
    border-color: var(--primary-color);
    background: var(--card-background-color);
  }

  /* The tint over the card's ground, under the choices. */
  .mode-bar.one::before {
    content: '';
    position: absolute;
    z-index: -1;
    inset: 0;
    border-radius: 11px;
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.18);
  }

  /* What the keyboard moves to stays clear of the bar, two rows of it on a phone. */
  .mode-slot ~ * :is([data-focus], [data-field], .heading) {
    scroll-margin-top: 108px;
  }

  .mode-lead {
    padding-inline: 8px 2px;
    color: var(--primary-text-color);
    font-size: 14px;
    font-weight: 500;
  }

  /* On a phone the lead takes a small line of its own, so the choices fit the one under it. */
  :host([narrow]) .mode-lead {
    flex-basis: 100%;
    padding-top: 4px;
    font-size: 12px;
    line-height: 16px;
  }

  :host([narrow]) .mode-bar {
    column-gap: 0;
  }

  :host([narrow]) .mode-choice {
    padding: 0 6px;
  }

  .mode-choice {
    min-height: 44px;
    padding: 0 10px;
    border: 1px solid transparent;
    border-radius: 9px;
    background: none;
    color: var(--primary-text-color);
    cursor: pointer;
    font: inherit;
    font-size: 14px;
  }

  .mode-choice[aria-pressed='true'] {
    border-color: var(--calendar-card-editor-accent-ink);
    background: var(--card-background-color);
    color: var(--calendar-card-editor-accent-ink);
    font-weight: 500;
  }

  @media (hover: hover) {
    .mode-choice:hover:not([aria-pressed='true']) {
      background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
    }
  }

  .mode-choice:active:not([aria-pressed='true']),
  .mode-choice[aria-pressed='true']:active {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.22);
  }

  .mode-choice:focus-visible {
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: -4px;
  }

  .mode-line {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0 16px;
    margin-top: -12px;
  }

  .mode-only {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    cursor: pointer;
  }

  .mode-only input {
    width: 20px;
    height: 20px;
    margin: 0;
    accent-color: var(--primary-color);
    cursor: inherit;
  }

  /* --- Chips and the toolbar ------------------------------------
     Toggle chips: native buttons, pressed with a check and the primary color, so the state never
     rests on color alone. An unpressable chip stays focusable and shows its reason inside it.
     Toggle chips and Start Date's radio chips share one size, 44px tall with 8px between them.
     A pressed toolbar control with a choice has a qualifier line under the chips, drawn unlike
     them: native radios or checkboxes under a legend, set in by a rule at its start, so a line
     never reads as more chips. The toolbar's own buttons are the
     calendar list's rows, each bordered as one card that opens in place. The group is not .chips,
     which Start Date's radio chips use as a column. */
  .chip-group {
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }

  .chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 44px;
    padding: 0 14px;
    border: 1px solid var(--divider-color);
    border-radius: 22px;
    background: none;
    color: var(--primary-text-color);
    cursor: pointer;
    font: inherit;
    font-size: 14px;
    --mdc-icon-size: 18px;
  }

  .chip[aria-pressed='true'] {
    border-color: transparent;
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.18);
    color: var(--calendar-card-editor-accent-ink);
  }

  .chip[aria-pressed='true'] .icon {
    fill: currentcolor;
  }

  .chip[aria-disabled='true'] {
    color: var(--disabled-text-color, #bdbdbd);
    cursor: default;
  }

  .chip-needs,
  .chip-yaml {
    font-size: 12px;
  }

  /* A chip answers as the editor's other controls do; a pressed one keeps its tint under the
     pointer and deepens it, so hover never reads as unpressing it. */
  @media (hover: hover) {
    .chip:hover:not([aria-disabled='true'], [aria-pressed='true']) {
      background: var(--secondary-background-color);
    }

    .chip[aria-pressed='true']:hover:not([aria-disabled='true']) {
      background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.22);
    }
  }

  .chip:active:not([aria-disabled='true'], [aria-pressed='true']) {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
  }

  .chip[aria-pressed='true']:active:not([aria-disabled='true']) {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.26);
  }

  .chip:focus-visible,
  .chip-group:focus-visible,
  .qualifier:focus-visible {
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: 2px;
  }

  .chip-group:focus:not(:focus-visible),
  .qualifier:focus:not(:focus-visible) {
    outline: none;
  }

  .qualifiers {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .qualifier {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
    margin: 0;
    padding: 0 0 0 12px;
    border: none;
    border-inline-start: 2px solid var(--divider-color);
  }

  .qualifier > legend {
    padding: 0;
  }

  .qualifier-choices {
    display: flex;
    flex-wrap: wrap;
    column-gap: 16px;
  }

  /* Each choice is a 44px target: the native control, its name, and a kept one's reason. */
  .qualifier-choice {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    cursor: pointer;
  }

  .qualifier-choice input {
    width: 20px;
    height: 20px;
    margin: 0;
    accent-color: var(--primary-color);
    cursor: inherit;
  }

  .qualifier-choice.kept {
    color: var(--secondary-text-color);
    cursor: default;
  }

  .qualifier-choice.kept input {
    filter: grayscale(1);
    opacity: 0.7;
  }

  .qualifier-kept {
    font-size: 12px;
  }

  .chip-source {
    color: var(--secondary-text-color);
  }

  /* A stored value that does nothing now: the warning's icon, the words in the text color. */
  .inactive-line {
    flex-wrap: nowrap;
    align-items: flex-start;
    color: var(--primary-text-color);
    --mdc-icon-size: 16px;
  }

  .inactive-line > .icon {
    flex: none;
    margin-top: 1px;
    fill: var(--warning-color, #ffa600);
  }

  .inactive-line > span {
    flex: 1 1 auto;
  }

  /* The facts of a control with no head row, first on the line under it. */
  .field-line .setting-facts {
    margin-bottom: 4px;
  }

  .button-row {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--divider-color);
    border-radius: 12px;
  }

  .button-row > .cal-row {
    border: none;
  }

  /* The border and the shadow beside it draw one 2px ring, so both take the ring's color: a
     primary border beside it would touch the ring with a color it does not clear. */
  .button-row.grabbed {
    border-color: var(--calendar-card-editor-focus-ring);
    box-shadow: 0 0 0 1px var(--calendar-card-editor-focus-ring);
  }

  .button-body {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 0 12px 12px;
  }

  /* A calendar entry's rules under its Name & Look: a title and what rules do, the rows, which
     share the toolbar buttons' look, and Add Rule. */
  .rules {
    display: flex;
    flex-direction: column;
    gap: 8px;
    margin-top: 16px;
  }

  .rules-title {
    margin: 0;
    font-size: var(--ha-font-size-l, 16px);
    font-weight: var(--ha-font-weight-medium, 500);
  }

  .rules .hint {
    margin: 0;
  }

  .rules .add-rule {
    align-self: flex-start;
  }

  /* The offer under a calendar's entries on its profile's page, indented to the rows' text. */
  .fold-offer {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
    padding: 4px 12px 8px 48px;
  }

  .fold-offer .hint {
    margin: 0;
  }

  .cal-list > :not([data-reorder]) {
    order: var(--bar, 0);
  }

  .cal-block .cal-body:focus-visible {
    outline-offset: -2px;
  }

  .cal-list.dragging {
    user-select: none;
  }

  .cal-list.dragging > [data-reorder] {
    transition: transform 0.15s ease;
  }

  .cal-list.dragging > .lifted {
    position: relative;
    z-index: 1;
    border-radius: 12px;
    background: var(--card-background-color);
    box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
    transition: none;
    cursor: grabbing;
  }

  .grab-status {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0;
    padding: 4px 8px;
    border-radius: 8px;
    background: var(--secondary-background-color);
    color: var(--secondary-text-color);
    font-size: 12px;
    line-height: 1.6;
    --mdc-icon-size: 16px;
  }

  .grab-status kbd {
    padding: 0 4px;
    border: 1px solid var(--divider-color);
    border-radius: 4px;
    font: inherit;
  }

  .cal-dot {
    flex: none;
    width: 12px;
    height: 12px;
    border-radius: 50%;
    background: var(--cal-dot, var(--primary-color));
  }

  /* Keep the compact slot for glyphs, pictures and rows without a label. */
  .cal-badge {
    flex: none;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 24px;
    height: 24px;
    overflow: hidden;
    font-size: 18px;
    line-height: 1;
    white-space: nowrap;
    --mdc-icon-size: 22px;
  }

  .cal-badge img {
    width: 24px;
    height: 24px;
    object-fit: contain;
  }

  .cal-badge-text {
    flex: 0 1 auto;
    inline-size: auto;
    min-inline-size: 24px;
    max-inline-size: min(40%, 7em);
  }

  .cal-badge-word {
    min-inline-size: 0;
    line-height: 24px;
    overflow: hidden;
    text-align: start;
    text-overflow: ellipsis;
  }

  .cal-text {
    flex: 1;
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .cal-summary {
    display: flex;
    align-items: center;
    gap: 4px;
    color: var(--secondary-text-color);
    font-size: 12px;
    line-height: 1.45;
    --mdc-icon-size: 16px;
  }

  .cal-missing,
  .entry-notice.warning .icon {
    fill: var(--warning-color);
  }

  .strip {
    display: flex;
    flex-wrap: wrap;
    gap: 4px;
    padding: 4px;
    border-radius: 12px;
    background: var(--secondary-background-color);
  }

  /* On a phone a row's menu is one column, an action a line, rather than wrapping into ragged
     columns of two. */
  :host([narrow]) .strip {
    flex-direction: column;
    flex-wrap: nowrap;
  }

  .strip-button {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    min-height: 44px;
    padding: 4px 12px;
    border: none;
    border-radius: 8px;
    background: none;
    color: var(--calendar-card-editor-accent-ink);
    cursor: pointer;
    font: inherit;
    font-size: 14px;
    text-align: start;
  }

  .strip-button.destructive {
    color: var(--error-color, #db4437);
  }

  .strip-button:disabled {
    color: var(--disabled-text-color, #bdbdbd);
    cursor: default;
  }

  .strip-text {
    display: flex;
    flex-direction: column;
  }

  .strip-keys,
  .strip-note {
    color: var(--secondary-text-color);
    font: inherit;
    font-size: 12px;
  }

  .cal-empty {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 4px;
    padding: 16px;
    text-align: center;
  }

  .cal-empty p {
    margin: 0;
  }

  /* A prompt in an empty field of the editor's own, in the secondary text color in every engine:
     WebKit's default gray held 2.35:1 on the card, Chromium's 4.6:1. */
  input::placeholder {
    color: var(--secondary-text-color);
    opacity: 1;
  }

  .cal-filter {
    min-height: 44px;
    padding: 0 12px;
    border: 1px solid var(--divider-color);
    border-radius: 8px;
    background: var(--card-background-color);
    color: var(--primary-text-color);
    font: inherit;
  }

  .add-calendar {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  /* --- People and shared spaces (backlog item 821) ------------------------------
     A face is a round mark in its color: a picture, an icon or an initial. It is decorative, the
     name beside it says who it is. A shared space with no look of its own draws a gray one. */
  .face {
    flex: none;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 40px;
    height: 40px;
    overflow: hidden;
    border: 2px solid var(--face-color, var(--divider-color));
    border-radius: 50%;
    color: var(--face-color, var(--secondary-text-color));
    font-size: 16px;
    font-weight: 500;
    --mdc-icon-size: 22px;
  }

  .face img {
    width: 100%;
    height: 100%;
    object-fit: cover;
  }

  .face .icon {
    fill: currentcolor;
  }

  .people-kind {
    color: var(--secondary-text-color);
    font-size: 13px;
    font-weight: 400;
  }

  .people-sources {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 12px;
  }

  .people-source {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    --mdc-icon-size: 16px;
  }

  .people-source .icon,
  .people-source-icon {
    fill: var(--secondary-text-color);
  }

  .people-sources-list {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .people-source-row .cal-body.static {
    cursor: default;
  }

  .people-note,
  .people-ask {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
    margin: 4px 0 8px;
    color: var(--secondary-text-color);
    font-size: 14px;
  }

  .people-belongs {
    display: flex;
    align-items: center;
    gap: 12px;
    padding: 12px 16px;
    border-radius: 12px;
    background: var(--secondary-background-color);
  }

  .people-belongs .cal-text {
    flex: 1;
  }

  .people-page-face {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .people-page-face .cal-title {
    font-size: 16px;
    font-weight: 500;
  }

  /* --- Profiles (backlog item 821) --------------------------------------------------------
     The landing's Profiles block (A34): its title with Add at the header's end and the line under
     it, a profile's row with its bold name, its avatar and the calendars and lists it holds, a
     lock after a private one, then All Calendars & Lists as a row shaped like the overview's
     others; and the Add dialog, the editor's own, over Home Assistant's. */
  .profiles-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 4px 12px;
  }

  .profiles-block > .profiles-hint {
    margin-block: -8px 0;
  }

  .profile-list .cal-title {
    font-weight: 500;
  }

  /* All Calendars & Lists spans the block, as the profiles' rows do, 4px under the last one's
     divider and 4px above the frame's edge, rounding its bottom corners as a list's last row does
     (.row-group): the frame's radius less its border and those 4px. */
  .cal-block > .profiles-all {
    margin-inline: 0;
    margin-block: -8px -8px;
  }

  .profiles-all > .nav-row {
    border-bottom-left-radius: calc(var(--ha-card-border-radius, 12px) - 5px);
    border-bottom-right-radius: calc(var(--ha-card-border-radius, 12px) - 5px);
  }

  /* A calendar's later entries on a profile's page keep the place of the handle its first one
     carries, which moves them all. */
  .drag-spacer {
    flex: none;
    width: 40px;
  }

  .ccp-avatar.profile-avatar {
    --ccp-avatar-size: 36px;
    font-size: 15px;
  }

  .profile-children {
    display: flex;
    flex-wrap: wrap;
    gap: 2px 12px;
  }

  .profile-child {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    --mdc-icon-size: 16px;
  }

  .profile-child .icon,
  .profile-lock {
    fill: var(--secondary-text-color);
  }

  /* A private calendar's lock, secondary to the name it follows, at one size on every row. */
  .profile-lock {
    --mdc-icon-size: 15px;
    flex: none;
  }

  .add-dialog {
    box-sizing: border-box;
    inline-size: min(560px, calc(100vw - 32px));
    max-block-size: calc(100vh - 64px);
    padding: 0;
    border: none;
    border-radius: 16px;
    background: var(--card-background-color, var(--primary-background-color));
    /* Raised on a dark theme, as Material lifts a dialog there: a white overlay over the card's
       surface, 6% while the editor is drawn dark (--calendar-card-avatar-dark is 1 then, and unset
       in light). Home Assistant's dark card gray sat 28 against a page of 19 under the scrim. */
    background-image: linear-gradient(
      rgba(255, 255, 255, calc(var(--calendar-card-avatar-dark, 0) * 0.06)),
      rgba(255, 255, 255, calc(var(--calendar-card-avatar-dark, 0) * 0.06))
    );
    color: var(--primary-text-color);
  }

  .add-dialog[open] {
    display: flex;
    flex-direction: column;
  }

  /* Home Assistant's own scrim. The browser's tenth of black left a dark theme's dialog the
     page's own gray beside it (1.04:1), as if it were part of the editor. */
  .add-dialog::backdrop {
    background: rgba(0, 0, 0, 0.32);
  }

  .add-dialog-head,
  .add-dialog-actions {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding: 12px 16px;
  }

  .add-dialog-head h2 {
    margin: 0;
    font-size: 20px;
    font-weight: 500;
  }

  .add-dialog-body {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 0 16px;
    overflow: auto;
  }

  .add-dialog-actions {
    justify-content: flex-end;
  }

  .add-offers {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 4px;
  }

  .add-offer {
    max-inline-size: 100%;
    overflow-wrap: anywhere;
    text-align: start;
  }

  /* Move & Copy (A9) and All Calendars & Lists: the step header and progress in the dialog's
     head, radio and checkbox rows grouped under each profile's avatar and name, the review's
     sections, and the line a move leaves beside a profile it emptied. */
  .move-dialog-head {
    flex-direction: column;
    align-items: stretch;
  }

  .move-dialog-head .wizard-head {
    margin: 0;
  }

  .move-spacer {
    flex: 1;
  }

  .move-finder {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .move-search input,
  .move-new-name input {
    box-sizing: border-box;
    inline-size: 100%;
    min-block-size: 44px;
    padding: 8px 12px;
    border: 1px solid var(--divider-color);
    border-radius: 8px;
    background: var(--card-background-color, var(--primary-background-color));
    color: var(--primary-text-color);
    font: inherit;
  }

  .move-new {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding-inline-start: 32px;
  }

  .move-new-name {
    display: flex;
    flex-direction: column;
    gap: 4px;
  }

  .move-groups {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .move-group-head {
    display: flex;
    align-items: center;
    gap: 8px;
    margin: 0 0 4px;
    font-size: 15px;
    font-weight: 500;
  }

  .move-group-head .ccp-avatar,
  .move-choices .ccp-avatar {
    --ccp-avatar-size: 28px;
    font-size: 12px;
    flex: none;
  }

  .move-source-label {
    display: flex;
    align-items: center;
    gap: 12px;
    min-block-size: 44px;
    padding: 4px 8px;
    cursor: pointer;
  }

  .move-source-label input {
    flex: none;
    inline-size: 20px;
    block-size: 20px;
    margin: 0;
  }

  .move-source.checked {
    border-radius: 8px;
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.08);
  }

  .move-reason {
    color: var(--secondary-text-color);
    font-style: italic;
  }

  .move-review {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .move-review-head {
    margin: 0;
    font-size: 15px;
    font-weight: 500;
  }

  .move-review-lines {
    margin: 0;
    padding-inline-start: 20px;
  }

  .move-check {
    display: flex;
    align-items: center;
    gap: 12px;
    min-block-size: 44px;
    cursor: pointer;
  }

  .move-check input {
    flex: none;
    inline-size: 20px;
    block-size: 20px;
    margin: 0;
  }

  /* The review: Who Sees It and the to-dos as tinted boxes, the warning one in the warning color
     with its checkbox inside, a line between it and its checkbox. */
  .move-review {
    gap: 12px;
  }

  .move-review-head {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .move-review-text {
    margin: 0;
  }

  .move-callout {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: 12px 16px;
    border-radius: var(--ha-card-border-radius, 12px);
    background: var(--secondary-background-color);
  }

  .move-callout .move-review-text {
    color: var(--secondary-text-color);
  }

  .move-callout.warning {
    background: rgba(var(--rgb-warning-color, 255, 166, 0), 0.24);
  }

  .move-callout.warning .move-review-text {
    color: var(--primary-text-color);
  }

  .move-callout-icon {
    --mdc-icon-size: 22px;
    flex: none;
    color: color-mix(in oklab, var(--warning-color, #ffa600) 55%, var(--primary-text-color));
  }

  .move-callout .move-check {
    margin-block-start: 4px;
    border-block-start: 1px solid var(--divider-color);
  }

  .move-review-line {
    margin: 0;
    color: var(--secondary-text-color);
  }

  .move-review-line strong {
    color: var(--primary-text-color);
    font-weight: 500;
  }

  /* Each calendar or list moved: its name, then its looks under the profile it leaves and the one
     it goes to, the new side tinted, as the design's review draws them. */
  .move-compare {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .move-compare-head {
    display: flex;
    align-items: center;
    gap: 12px;
    margin: 0;
    font-size: 15px;
    font-weight: 500;
  }

  .move-compare-table {
    inline-size: 100%;
    border-collapse: separate;
    border-spacing: 0;
    table-layout: fixed;
  }

  .move-compare-table th,
  .move-compare-table td {
    padding: 8px;
    border-block-end: 1px solid var(--divider-color);
    text-align: start;
    vertical-align: middle;
    font-weight: 400;
    overflow-wrap: anywhere;
  }

  .move-compare-table tbody tr:last-child > * {
    border-block-end: none;
  }

  .move-compare-table thead th,
  .move-compare-table thead td {
    vertical-align: bottom;
  }

  .move-compare-table tbody th {
    inline-size: 30%;
    padding-inline-start: 0;
    color: var(--secondary-text-color);
  }

  .move-compare-table .to {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.1);
  }

  .move-compare-table thead .to {
    border-start-start-radius: 12px;
    border-start-end-radius: 12px;
  }

  .move-compare-table tbody tr:last-child .to {
    border-end-start-radius: 12px;
    border-end-end-radius: 12px;
  }

  .move-compare-table tr.same td {
    color: var(--secondary-text-color);
  }

  .move-compare-table tr.changed td.to {
    font-weight: 500;
  }

  .move-compare-side {
    display: block;
    color: var(--secondary-text-color);
    font-size: 13px;
  }

  .move-compare-who {
    display: flex;
    align-items: center;
    gap: 8px;
    color: var(--primary-text-color);
    font-weight: 500;
  }

  .move-compare-who .ccp-avatar {
    --ccp-avatar-size: 28px;
    font-size: 12px;
    flex: none;
  }

  .move-compare-value {
    display: inline-flex;
    align-items: center;
    gap: 8px;
  }

  .move-prefix {
    min-inline-size: 0;
    max-inline-size: 100%;
  }

  .move-prefix .ccp-avatar {
    --ccp-avatar-size: 24px;
    font-size: 11px;
    flex: none;
  }

  .move-prefix .cal-badge:not(.cal-badge-text) {
    inline-size: auto;
    min-inline-size: 24px;
    max-inline-size: 100%;
  }

  .move-prefix .cal-badge {
    font-size: 15px;
  }

  .move-prefix .cal-badge-text {
    max-inline-size: 100%;
  }

  .move-swatch {
    flex: none;
    inline-size: 14px;
    block-size: 14px;
    border-radius: 50%;
  }

  .move-swatch.neutral {
    box-sizing: border-box;
    border: 2px solid var(--secondary-text-color);
  }

  .create-offers {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 4px 8px;
  }

  .create-offers .hint {
    flex-basis: 100%;
    margin: 0;
  }

  .create-dialog {
    inline-size: min(440px, calc(100vw - 32px));
  }

  .create-warning {
    color: var(--warning-color, var(--secondary-text-color));
  }

  /* --- All Calendars & Lists ------------------------------------------------
     One framed list, as the overview's Calendars & Lists block: each profile's head on a tint,
     its avatar ringed as on the Profiles list, its calendars and lists as 44px rows indented under
     it, with an inset hairline between them, their kind icons neutral (backlog items 852 and 868,
     DESIGN A42). Heads, rows and the line beside a held row are siblings placed by CSS order, so
     the keyboard grab shows a row in another profile without taking its handle out of the DOM. */
  .sources-move-copy {
    margin-inline-start: auto;
  }

  .move-search {
    position: relative;
  }

  .move-search-icon {
    position: absolute;
    inset-inline-start: 12px;
    top: 50%;
    transform: translateY(-50%);
    color: var(--secondary-text-color);
    pointer-events: none;
  }

  .move-search:has(.move-search-icon) input {
    padding-inline-start: 44px;
  }

  .src-list {
    gap: 0;
    border: 1px solid var(--divider-color);
    border-radius: var(--ha-card-border-radius, 12px);
  }

  /* A head is ruled above and below, full width; the row drawn before it has no hairline of its
     own, which would show through the head's translucent tint and rule, and a head drawn under
     another takes that one's rule (move-copy.ts › drawnPlaces). */
  .src-head {
    margin: 0;
    border-top: 1px solid var(--divider-color);
    border-bottom: 1px solid var(--divider-color);
    background: var(--secondary-background-color);
    font: inherit;
  }

  @supports (color: color-mix(in srgb, red, blue)) {
    .src-head {
      background: color-mix(in srgb, var(--primary-text-color) 4%, transparent);
    }
  }

  .src-head:first-child {
    border-top: none;
    border-start-start-radius: inherit;
    border-start-end-radius: inherit;
  }

  .src-head.stacked {
    border-top: none;
  }

  .src-head.last {
    border-bottom: none;
    border-end-start-radius: inherit;
    border-end-end-radius: inherit;
  }

  .src-head-button {
    display: flex;
    align-items: center;
    gap: 12px;
    box-sizing: border-box;
    inline-size: 100%;
    min-block-size: 48px;
    padding: 6px 12px 6px 14px;
    border: none;
    border-radius: inherit;
    background: none;
    color: var(--primary-text-color);
    cursor: pointer;
    font: inherit;
    font-size: 15px;
    font-weight: 600;
    text-align: start;
  }

  .src-head-button:focus-visible {
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: -4px;
  }

  .src-head .ccp-avatar {
    --ccp-avatar-size: 32px;
    flex: none;
    font-size: 13px;
  }

  /* The count, or what a dragged row would take from the profile, on one line, so the head keeps
     its height while a drag measures the list once. */
  .src-head-name {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  /* The count keeps its room where the head is short of it, as on a phone, and the name gives way:
     "Grandparents Weekend House" ellipsized rather than "· 1 list" lost. Capped, so the longer
     words of a drag never take the name whole. */
  .src-head-count {
    flex-shrink: 0;
    min-width: 0;
    max-inline-size: 70%;
    margin-inline-start: auto;
    overflow: hidden;
    color: var(--secondary-text-color);
    font-size: 12px;
    font-weight: 400;
    letter-spacing: 0.01em;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .src-list .nav-chevron {
    --mdc-icon-size: 18px;
    fill: var(--secondary-text-color);
  }

  /* A drag into another profile marks its head with a bar in that profile's color, else the
     focus ring's. */
  .src-head.target {
    box-shadow: inset 4px 0 0 var(--src-color, var(--calendar-card-editor-focus-ring));
  }

  .src-list > .cal-group {
    position: relative;
    gap: 0;
  }

  /* A border rather than a fill, so forced colors keep it. */
  .src-list > .cal-group::after {
    content: '';
    position: absolute;
    inset-block-end: 0;
    inset-inline: 56px 16px;
    border-bottom: 1px solid var(--divider-color);
    opacity: 0.65;
    pointer-events: none;
  }

  /* Nor does a held row, whose ring it would cross. */
  .src-list > .cal-group.end::after,
  .src-list > .cal-group.grabbed::after {
    display: none;
  }

  /* The last row's hover and press fill keep to the frame's rounded corners. */
  .src-list > .cal-group.last > .cal-row:last-child {
    border-end-start-radius: calc(var(--ha-card-border-radius, 12px) - 1px);
    border-end-end-radius: calc(var(--ha-card-border-radius, 12px) - 1px);
  }

  .src-list .cal-row,
  .src-list .cal-body {
    min-height: 44px;
    border: none;
    border-radius: 0;
  }

  .src-list .cal-row {
    gap: 2px;
    padding-inline: 10px 4px;
  }

  .src-list .cal-body {
    gap: 10px;
    padding: 6px 4px;
  }

  /* The handle keeps the full secondary ink: dimmed, it measured under 3:1. */
  .src-list .drag-handle {
    --mdc-icon-size: 18px;
    width: 36px;
  }

  .src-list .row-more {
    --mdc-icon-size: 20px;
    width: 40px;
    height: 40px;
    color: var(--secondary-text-color);
  }

  .src-list .cal-body:focus-visible {
    outline-offset: -2px;
  }

  @media (hover: hover) {
    .src-list .cal-row:has(> .cal-body:hover) {
      background: var(--secondary-background-color);
    }
  }

  /* The row draws the body's hover and press, so the body draws neither. */
  .src-list .cal-body {
    background: none;
  }

  .src-list > .cal-group.grabbed {
    border-radius: 8px;
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: -2px;
  }

  .src-gap {
    flex: none;
    inline-size: 8px;
  }

  /* A row's kind, neutral as the Profiles list draws it: the color is its profile's avatar's. */
  .src-kind {
    --mdc-icon-size: 18px;
    flex: none;
    fill: var(--secondary-text-color);
  }

  .src-name {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    font-size: 14px;
    font-weight: 400;
  }

  .src-list .strip {
    margin: 0 8px 8px;
  }

  /* No rule under it: a head or the frame's edge always follows. */
  .src-empty {
    margin: 0;
    padding: 12px 16px;
    padding-inline-start: 48px;
    color: var(--secondary-text-color);
    font-size: 13px;
  }

  .src-extra > .grab-status,
  .src-extra > .src-question {
    margin: 4px 8px;
  }

  /* Where a pointer drag would drop: a line at no height, so drawing it moves no row. */
  .src-drop {
    position: relative;
    z-index: 2;
    block-size: 0;
  }

  .src-drop::before {
    content: '';
    position: absolute;
    inset-inline: 8px;
    top: -1px;
    border-top: 2px solid var(--calendar-card-editor-focus-ring);
  }

  .src-drop-tag {
    position: absolute;
    inset-inline-end: 16px;
    top: 0;
    transform: translateY(-50%);
    padding: 0 8px;
    border: 1px solid var(--calendar-card-editor-focus-ring);
    border-radius: 10px;
    background: var(--card-background-color, var(--primary-background-color));
    color: var(--primary-text-color);
    font-size: 12px;
    line-height: 18px;
    white-space: nowrap;
  }

  .src-question {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 8px 12px;
    border-radius: 8px;
    background: var(--secondary-background-color);
  }

  .src-question > p {
    display: flex;
    gap: 8px;
    margin: 0;
    font-size: 13px;
    --mdc-icon-size: 18px;
  }

  .src-question > p > svg {
    flex: none;
    color: var(--warning-color, var(--secondary-text-color));
  }

  .src-question-actions {
    display: flex;
    justify-content: flex-end;
    gap: 8px;
  }

  .people-look-toggle {
    align-self: stretch;
    justify-content: flex-start;
  }

  .people-look-value {
    margin-inline-start: auto;
    color: var(--secondary-text-color);
  }

  .people-subheading {
    margin: 8px 0 0;
    font-size: 15px;
    font-weight: 500;
  }

  /* A profile's Color is a group of choices, not a box: no frame, as every field around it has
     none. Doubled to win over .color-panel, which comes later and frames the Own Color panel; and
     WebKit drew that frame broken beside the legend. */
  .people-color.people-color {
    margin: 0;
    padding: 0;
    border: none;
    border-radius: 0;
  }

  /* --- Converting an existing card (backlog item 822) ---------------------------
     A candidate's before and after: a small table, its chip drawn as a dot or a face before its
     name. The faces and dots are the people block's and the color control's, smaller. */
  .conversion-line {
    --mdc-icon-size: 18px;
  }

  .conversion-line > .icon {
    fill: var(--secondary-text-color);
  }

  .conversion-candidates {
    display: flex;
    flex-direction: column;
    gap: 16px;
  }

  .conversion-candidate {
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 8px;
  }

  .conversion-preview {
    border-collapse: collapse;
    font-size: 14px;
  }

  .conversion-preview th,
  .conversion-preview td {
    padding: 4px 16px 4px 0;
    text-align: start;
    vertical-align: middle;
  }

  .conversion-preview th {
    color: var(--secondary-text-color);
    font-size: 12px;
    font-weight: 500;
  }

  .conversion-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
  }

  .conversion-chip .face,
  .conversion-chip .color-dot {
    width: 20px;
    height: 20px;
    border-width: 1px;
    font-size: 11px;
    --mdc-icon-size: 14px;
  }

  .conversion-changes {
    margin: 0;
    padding-inline-start: 20px;
    color: var(--secondary-text-color);
    font-size: 13px;
    line-height: 1.45;
  }

  .conversion-shared {
    gap: 12px;
  }

  .conversion-shortcut {
    align-items: flex-start;
  }

  .conversion-shortcut .cal-text {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .add-calendar-actions,
  .entry-steps {
    display: flex;
    flex-wrap: wrap;
    justify-content: flex-end;
    gap: 8px;
  }

  .entry-steps {
    justify-content: space-between;
  }

  .text-button.filled {
    padding-inline: 16px;
    background: var(--primary-color);
    color: var(--text-primary-color, #fff);
  }

  .text-button.filled .icon {
    fill: currentcolor;
  }

  /* Disabled, a filled button steps back as a plain one does: a faint fill of the text color and
     the disabled ink. The theme's disabled color under white text read as enabled on a dark theme,
     where it is a dark gray (9.4:1). */
  .text-button.filled:disabled {
    background: rgba(127, 127, 127, 0.12);
    color: var(--disabled-text-color);
  }

  /* An add action (Add Calendar, Add Button) is its list's one primary action, so it is a tonal
     pill rather than a link. */
  .text-button.add-action {
    align-self: flex-start;
    padding: 0 16px 0 12px;
    border-radius: 22px;
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
    font-weight: 500;
  }

  @media (hover: hover) {
    .text-button.add-action:hover:not(:disabled) {
      background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.22);
    }
  }

  .text-button.add-action:active:not(:disabled) {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.3);
  }

  .entry-notice {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin: 0;
    padding: 8px 12px;
    border-radius: 8px;
    background: var(--secondary-background-color);
    font-size: 14px;
    --mdc-icon-size: 20px;
  }

  /* The jump list: Edit Here beside the count, the tag saying why a setting is not drawn, a
     helper-only match's phrase, and a calendar's row under its folded result. Each result is one
     button. */
  .result-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  .result {
    display: flex;
    align-items: center;
  }

  /* The query's words in a label, tinted rather than the browser's yellow, which ignores the
     theme. The text keeps its own color, so its contrast is the label's. */
  .results mark {
    border-radius: 2px;
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.2);
    color: inherit;
    font-weight: 500;
  }

  .result-tag,
  .result-phrase {
    color: var(--secondary-text-color);
    font-size: 12px;
    line-height: 1.45;
  }

  .result-tag {
    font-style: italic;
  }

  .result-entry {
    padding-inline-start: 40px;
  }

  .result-go {
    flex-shrink: 0;
    color: var(--calendar-card-editor-accent-ink);
    font-size: 14px;
  }

  .result--edit {
    flex-direction: column;
    align-items: stretch;
    gap: 4px;
    padding: 8px 16px;
  }

  .result--info .nav-row {
    cursor: default;
  }

  /* --- The step-by-step tasks ----------------------------------------------
     Quick Setup and Split This Calendar share one look (views/wizard.ts): a header with a round
     badge, the task's heading and its step line, a segmented progress bar, choices as radio rows in
     one card, a card for each thing a step holds, and the actions above a divider. Split sits among
     a page's fields, so it is framed; Quick Setup takes the editor's place and is not. */
  .wizard {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .wizard.framed {
    padding: 12px 16px;
    border: 1px solid var(--divider-color);
    border-radius: var(--ha-card-border-radius, 12px);
  }

  .wizard-head {
    display: flex;
    align-items: center;
    gap: 12px;
  }

  .wizard-badge {
    flex: none;
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
    --mdc-icon-size: 22px;
  }

  .wizard-badge .icon {
    fill: var(--calendar-card-editor-accent-ink);
  }

  .wizard-titles {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .wizard-title {
    margin: 0;
    font-size: 18px;
    font-weight: 500;
    line-height: 1.3;
  }

  /* Clear of the ring around the heading, which takes focus as a step opens. */
  .wizard-step {
    margin: 4px 0 0;
    color: var(--secondary-text-color);
    font-size: 12px;
    line-height: 1.45;
  }

  .wizard-close {
    margin-inline-end: -8px;
  }

  .wizard-progress {
    display: flex;
    gap: 4px;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .wizard-progress > li {
    flex: 1;
    height: 4px;
    border-radius: 2px;
    background: var(--divider-color);
  }

  .wizard-progress > .done,
  .wizard-progress > .current {
    background: var(--primary-color);
  }

  /* No overflow clipping on the card, so a focused radio's ring is never cut: the rows round
     their own outer corners instead. */
  .wizard-options {
    display: flex;
    flex-direction: column;
    border: 1px solid var(--divider-color);
    border-radius: var(--ha-card-border-radius, 12px);
  }

  .wizard-option {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 16px;
  }

  .wizard-option + .wizard-option {
    border-top: 1px solid var(--divider-color);
  }

  .wizard-option:first-child {
    border-start-start-radius: inherit;
    border-start-end-radius: inherit;
  }

  .wizard-option:last-child {
    border-end-start-radius: inherit;
    border-end-end-radius: inherit;
  }

  .wizard-option.checked {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.08);
  }

  .wizard-option input[type='radio'] {
    flex: none;
    width: 20px;
    height: 20px;
    margin: 0;
  }

  .wizard-option label {
    display: flex;
    align-items: flex-start;
    gap: 12px;
    cursor: pointer;
  }

  .wizard-card {
    display: flex;
    flex-direction: column;
    gap: 8px;
    padding: 12px 16px;
    border: 1px solid var(--divider-color);
    border-radius: var(--ha-card-border-radius, 12px);
  }

  .wizard-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    padding-top: 12px;
    border-top: 1px solid var(--divider-color);
  }

  /* Read by assistive technology, not drawn: the progress bar's step names. */
  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /*
   * Split This Calendar (D12): the row under Which Events, a refusal inside its method's row, and
   * the panel a split leaves. The task itself is drawn in the step-by-step tasks' shared look
   * above.
   */
  .split-row {
    display: flex;
    align-items: center;
    gap: 12px;
    width: 100%;
    min-height: 56px;
    padding: 8px 4px 8px 16px;
    border: 1px solid var(--divider-color);
    border-radius: 12px;
    background: none;
    color: var(--primary-text-color);
    cursor: pointer;
    font: inherit;
    text-align: start;
  }

  /* The panel a split leaves, tinted as a notice. */
  .split-done {
    display: flex;
    flex-direction: column;
    gap: 12px;
    padding: 12px 16px;
    border-radius: 12px;
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.08);
  }

  .split-part-head,
  .split-done-line {
    display: flex;
    align-items: center;
    gap: 8px;
  }

  .split-method.refused label {
    cursor: default;
    opacity: 0.6;
  }

  /* Review's counts under a part's head, set apart from it as a card's rows are. */
  .split-part .split-counts {
    padding-top: 8px;
    border-top: 1px solid var(--divider-color);
  }

  .split-refusal {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 8px 12px;
    border-radius: 8px;
    background: var(--secondary-background-color);
    font-size: 14px;
    --mdc-icon-size: 20px;
  }

  .split-refusal p,
  .split-counts,
  .split-writes,
  .split-events {
    margin: 0;
  }

  .split-refusal .icon {
    fill: var(--warning-color);
  }

  .split-counts,
  .split-writes,
  .split-events {
    color: var(--secondary-text-color);
    font-size: 14px;
  }

  .split-events {
    padding-inline-start: 0;
    list-style: none;
  }

  .wizard-note {
    padding: 8px 12px;
    border-radius: 8px;
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.08);
    color: var(--primary-text-color);
    font-size: 14px;
    --mdc-icon-size: 20px;
  }

  /* A row's New, on the list and the split's panel; the audit's tags are .audit-meta's. */
  .cal-title .tag {
    padding: 0 6px;
    border-radius: 8px;
    background: var(--primary-color);
    color: var(--text-primary-color, #fff);
    font-size: 11px;
  }

  /* The field a search result opened, Return to Results above it, highlighted for 2 s. */
  .jump {
    display: flex;
    flex-direction: column;
    gap: 8px;
  }

  .return {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    align-self: flex-start;
    min-height: 44px;
  }

  .jumped {
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: 4px;
  }

  .color-head {
    display: flex;
    align-items: center;
    gap: 4px;
  }

  .color-toggle {
    flex: 1;
    display: flex;
    align-items: center;
    gap: 12px;
    min-width: 0;
    min-height: 56px;
    padding: 0 8px 0 12px;
    border: none;
    border-bottom: 1px solid var(--divider-color);
    border-radius: 4px 4px 0 0;
    /* Home Assistant's own field fill, so Own Color reads as the Name field beside it does:
       ha-input's since 2026.5, mwc's before it. */
    background: var(
      --ha-color-form-background,
      var(--mdc-text-field-fill-color, var(--secondary-background-color))
    );
    color: var(--primary-text-color);
    cursor: pointer;
    font: inherit;
    text-align: start;
  }

  .color-control.open .color-toggle {
    border-bottom-color: var(--primary-color);
  }

  .color-toggle:focus-visible,
  .color-row:has(input:focus-visible),
  .color-swatch:has(input:focus-visible) {
    outline: 2px solid var(--calendar-card-editor-focus-ring);
    outline-offset: 2px;
  }

  .color-text {
    flex: 1;
    display: flex;
    flex-direction: column;
    min-width: 0;
  }

  .color-name {
    color: var(--secondary-text-color);
    font-size: 12px;
  }

  .color-value {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .color-dot {
    flex: none;
    display: inline-grid;
    place-items: center;
    width: 32px;
    height: 32px;
    border: 1px solid var(--divider-color);
    border-radius: 50%;
    box-sizing: border-box;
    background: var(--dot);
    color: #fff;
    --mdc-icon-size: 20px;
  }

  .color-dot.crossed {
    background: linear-gradient(
      135deg,
      transparent 46%,
      var(--secondary-text-color) 46% 54%,
      transparent 54%
    );
  }

  .color-dot .icon {
    filter: drop-shadow(0 0 1px #000);
  }

  .color-panel {
    display: flex;
    flex-direction: column;
    gap: 4px;
    margin: 4px 0 0;
    padding: 8px;
    border: 1px solid var(--divider-color);
    border-radius: 12px;
  }

  .color-row {
    position: relative;
    display: flex;
    align-items: center;
    gap: 12px;
    min-height: 44px;
    padding: 4px 8px;
    border-radius: 8px;
    cursor: pointer;
  }

  .color-row:has(input:checked) {
    background: var(--secondary-background-color);
  }

  .color-row input,
  .color-swatch input {
    position: absolute;
    opacity: 0;
    pointer-events: none;
  }

  .color-row-label {
    font-weight: 500;
  }

  .color-check {
    margin-inline-start: auto;
    fill: var(--calendar-card-editor-accent-ink);
  }

  .color-mark {
    display: inline-grid;
    place-items: center;
    width: 32px;
  }

  .color-swatches {
    display: grid;
    grid-template-columns: repeat(auto-fill, 44px);
    gap: 4px 2px;
    margin: 4px 0;
    padding: 8px 0;
    border: none;
    border-top: 1px solid var(--divider-color);
  }

  .color-swatch {
    position: relative;
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    border-radius: 50%;
    cursor: pointer;
  }

  .color-swatch .color-dot {
    width: 36px;
    height: 36px;
  }

  .color-swatch:has(input:checked) .color-dot {
    outline: 2px solid var(--primary-text-color);
    outline-offset: 2px;
  }

  /* The swatch of a color of the user's own while none is chosen: a hue wheel behind a plus, in the
     text color, which reads on its every hue. Chosen, it is that color, checked as a swatch is.
     The wheel is sized to the border box: sized to the padding box, as a background is by default,
     it repeats under the translucent border, which then shows the opposite edge's hue on each side
     and cuts the circle flat at top, bottom, left and right. */
  .custom-swatch.add .color-dot {
    background: conic-gradient(
        from 90deg,
        #f44336,
        #ffeb3b,
        #4caf50,
        #00bcd4,
        #3f51b5,
        #9c27b0,
        #f44336
      )
      border-box;
  }

  .custom-swatch.add .color-dot .icon {
    fill: #fff;
  }

  .custom-swatch:not(.add) .color-dot {
    outline: 2px solid var(--primary-text-color);
    outline-offset: 2px;
  }

  /* Forced colors would drop every swatch's fill, and with it the one thing that tells one color
     from the next. Where the color is what a dot shows, a choice or a value (the color control,
     Quick Setup's colors, Split's parts, Move & Copy's comparison), it keeps its color, ringed in
     the system's text color so it stands apart from any system background, the chosen one ringed
     in the selection's color; None is crossed in the text color. Where a dot only marks a calendar
     beside its name, it is a disc in the text color, as a list's dot is on the card. */
  @media (forced-colors: active) {
    .color-dot,
    .move-swatch {
      forced-color-adjust: none;
      border-color: CanvasText;
    }

    .color-dot.crossed {
      background: linear-gradient(135deg, transparent 46%, CanvasText 46% 54%, transparent 54%);
    }

    .move-swatch:not(.neutral) {
      box-shadow: 0 0 0 1px CanvasText;
    }

    .color-swatch:has(input:checked) .color-dot,
    .custom-swatch:not(.add) .color-dot {
      outline-color: Highlight;
    }

    .cal-dot {
      forced-color-adjust: none;
      background: CanvasText;
    }

    .quick-setup-swatches .cal-dot,
    .split-part-head .cal-dot,
    .split-done-row .cal-dot {
      background: var(--cal-dot, var(--primary-color));
      box-shadow: 0 0 0 1px CanvasText;
    }

    /* The mode chosen in the bar, whose frame every choice has here. */
    .mode-choice[aria-pressed='true'] {
      forced-color-adjust: none;
      background: Highlight;
      color: HighlightText;
    }

    /* A chosen chip, whose tint is dropped, says so in the selection's color. */
    .chip-choice:has(input:checked):not(:has(input:focus-visible)) {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }

  /* Clear of a focused swatch's ring, which reaches 4px past it: the tip is the text color, which
     the ring does not clear. */
  .color-tip {
    position: absolute;
    bottom: calc(100% + 6px);
    z-index: 1;
    display: none;
    padding: 2px 8px;
    border-radius: 4px;
    background: var(--primary-text-color);
    color: var(--card-background-color, #fff);
    font-size: 12px;
    white-space: nowrap;
  }

  /* A swatch under the pointer names itself only while the keyboard is neither in the color control
     nor on what holds it: the tip of a hovered swatch would lie over the ring of a focused
     neighbor, of the row above the swatches or of the field around them, which Undo focuses, in
     the text color the ring does not clear. Under a real pointer only, so a tap's tip does not
     stay on a touch screen; a press names it while it lasts. */
  @media (hover: hover) {
    .color-control:not(:has(:focus-visible), :focus-visible *) .color-swatch:hover .color-tip {
      display: block;
    }
  }

  .color-control:not(:has(:focus-visible), :focus-visible *) .color-swatch:active .color-tip,
  .color-swatch:has(input:focus-visible) .color-tip {
    display: block;
  }

  .color-custom {
    display: grid;
    grid-template-columns: auto 1fr;
    align-items: center;
    gap: 4px 12px;
    padding-inline-start: 8px;
  }

  .color-invalid {
    grid-column: 2;
    margin: 0;
    color: var(--error-color);
    font-size: 12px;
  }

  .color-yaml {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 4px 8px;
    margin: 4px 0 0;
    padding: 8px 8px 0;
    border-top: 1px solid var(--divider-color);
    color: var(--secondary-text-color);
    font-size: 12px;
  }

  .color-yaml code {
    color: var(--primary-text-color);
    overflow-wrap: anywhere;
  }

  .color-kept {
    flex-basis: 100%;
  }

  .live-region {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* --- Pressed ----------------------------------------------------------------
     Every control answers a press with a fill of its own, because the browser's tap flash is
     turned off on the editor's own elements: a phone has no hover, and a control that does not
     move under the finger reads as dead. One answer per control: a row that holds a control and
     answers the press itself (a calendar's, a toolbar button's) says so in the rule, and the
     control inside it draws nothing. The
     pressed fill is the one the inline text actions use, and a link, which has no fill, thickens
     its underline instead. A control that has a hover rule has a
     press rule after it with the hover's specificity, so source order decides, and a press never
     loses to a hover that a touch leaves behind. tests/editor-tap-highlight.test.ts walks the
     editor and fails on a control with no answer, on one with two, and on a hover that outranks
     a press. */
  .icon-button:active:not(:disabled),
  .nav-row:active,
  .layout-pick:active,
  .layout-open:active,
  .split-row:active,
  .drag-handle:active,
  .menu-item:active,
  .display-choice:active:not(.layout-choice),
  .chip-choice:not(:has(input:checked)):active,
  .color-row:active,
  .color-row:has(input:checked):active,
  .answer-row:active,
  .quick-setup-fold:active,
  .story-tile:active {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
  }

  .chip-choice:has(input:checked):active {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.28);
  }

  .color-swatch:active {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
  }

  .quick-setup-entry:has(.quick-setup-banner:active) {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.22);
  }

  /* A calendar's row fills whole under its body, handle and ⋮ included, so the body draws nothing
     of its own. Four classes' worth, as the hover rule above it is. */
  .cal-block .cal-row:has(> .cal-body:active) {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
  }

  /* A toolbar button's row is not inside a calendar block, so the rule above never reaches it. It
     fills the same way, to the same four classes' worth, and its hover is an outline alone. */
  .button-list .cal-row:has(> .cal-body:active) {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
  }

  /* A profile's page lists its calendars and lists outside a calendar block, so each row's body
     answers a press for itself, after the hover it outranks. */
  .profile-child-list .cal-row > .cal-body:active {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
  }

  /* All Calendars & Lists' rows fill whole under a press, as the overview's block's rows do. */
  .src-list .cal-row:has(> .cal-body:active) {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
  }

  /* Stored Settings' Edit button is a whole-width button with no fill of its own. */
  .audit-edit:active {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
  }

  /* A row a split leaves already sits on a faint tint, and the wash stacks on it. The secondary
     text of its summary would fall under 4.5:1 on that stack on the default dark theme, so a
     pressed row's summary takes the primary text color. */
  .split-done-row:active {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
  }

  .split-done-row:active .cal-summary {
    color: var(--primary-text-color);
  }

  .chip:active:not([aria-disabled='true']) {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.14);
  }

  .chip[aria-pressed='true']:active:not([aria-disabled='true']) {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.28);
  }

  .text-button.add-action:active:not(:disabled) {
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.3);
  }

  .color-toggle:active {
    background-image: linear-gradient(
      rgba(var(--rgb-primary-color, 3, 169, 244), 0.14),
      rgba(var(--rgb-primary-color, 3, 169, 244), 0.14)
    );
  }

  /* A link has no fill to deepen, so a press thickens its underline and lays a faint wash under
     it. Its opacity stays whole, which keeps the text and the focus ring where their contrast was
     measured, and the wash is the weakest that still reads. It was picked for the primary itself,
     which on a dark dialog surface stayed above 4.5:1 under it where a 14% wash took it below; the
     accent ink the links now take holds 4.5:1 under either. */
  .docs-link:active,
  .link:active {
    border-radius: 4px;
    background: rgba(var(--rgb-primary-color, 3, 169, 244), 0.06);
    text-decoration: underline;
    text-decoration-thickness: 2px;
  }

  /* A setting's row fills under its name through its toggle's press, in the setting section above;
     ⓘ and the target button answer for themselves. */
  .setting-info:active,
  .setting-target:active {
    color: var(--calendar-card-editor-accent-ink);
  }

  @media (prefers-reduced-motion: reduce) {
    .quick-setup-entry,
    .cal-list.dragging > [data-reorder] {
      transition: none;
    }
  }
`;
