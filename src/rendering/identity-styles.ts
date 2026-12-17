/**
 * The faces on the calendar filter's chips for profiles (`config/profiles.ts`),
 * and the filter's Only (backlog item 823): apart from the card's own stylesheet, and adopted only
 * by a card with an identity
 * (`syncIdentityStyles`), so a card without one adopts exactly the sheets it always did.
 */

import { type CSSResult, css } from 'lit';

import { originalOf } from './pointer-feedback';

export const identityStyles: CSSResult = css`
  /* A face sits at the chip's start, a circle as tall as the chip's text, tinted in the chip's
     color behind a picture that does not fill it, an icon or an initial. */
  .legend-chip.faced {
    gap: 5px;
    padding-inline-start: 3px;
  }

  .legend-chip-face {
    display: inline-grid;
    flex: none;
    place-items: center;
    inline-size: 18px;
    block-size: 18px;
    overflow: hidden;
    border-radius: 50%;
    background: color-mix(
      in srgb,
      var(--calendar-card-legend-color) 22%,
      var(--card-background-color, #fff)
    );
    outline: 1px solid var(--calendar-card-legend-color);
    font-size: 11px;
    font-weight: 700;
    line-height: 1;
  }

  .large-controls .legend-chip.faced {
    padding-inline-start: 4px;
  }

  .large-controls .legend-chip-face {
    inline-size: 24px;
    block-size: 24px;
    font-size: 13px;
  }

  .legend-chip-face > .label-image {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .legend-chip-face > .label-icon {
    --mdc-icon-size: 14px;
    display: inline-flex;
  }

  .large-controls .legend-chip-face > .label-icon {
    --mdc-icon-size: 18px;
  }

  .legend-chip-face > .calendar-label {
    max-inline-size: 100%;
    overflow: hidden;
    font-size: inherit;
  }

  /* A faced chip with lists keeps the 8px ring that says so (todo-styles.ts), and its open, half
     and gray states, as a badge on the face's lower end edge, on a disc of the card so it reads
     over a picture; drawn at a list chip's place it stood on the face's initial or icon. The face
     keeps its own start padding. */
  .legend-chip.faced.todo-list,
  .legend-chip.faced.person {
    padding-inline-start: 3px;
  }

  .legend-chip.faced.todo-list::after,
  .legend-chip.faced.person::after {
    inset-inline-start: 14px;
    margin-top: 2px;
    background-color: var(--card-background-color, #fff);
    box-shadow: 0 0 0 1px var(--card-background-color, #fff);
  }

  .large-controls .legend-chip.faced.todo-list,
  .large-controls .legend-chip.faced.person {
    padding-inline-start: 4px;
  }

  .large-controls .legend-chip.faced.todo-list::after,
  .large-controls .legend-chip.faced.person::after {
    inset-inline-start: 20px;
    margin-top: 4px;
  }

  .legend-chip.faced.person[aria-checked='mixed']::after {
    background: linear-gradient(
        to var(--calendar-card-legend-lead),
        var(--calendar-card-legend-mark) 50%,
        transparent 50%
      )
      border-box var(--card-background-color, #fff);
  }

  @media (forced-colors: active) {
    .legend-chip.faced.todo-list::after,
    .legend-chip.faced.person::after {
      background-color: Canvas;
      box-shadow: 0 0 0 1px Canvas;
    }

    .legend-chip.faced.person[aria-checked='mixed']::after {
      background: linear-gradient(
          to var(--calendar-card-legend-lead),
          ButtonText 50%,
          transparent 50%
        )
        border-box Canvas;
    }
  }

  .legend-chip.hidden-calendar .legend-chip-face {
    filter: grayscale(1);
    opacity: 0.6;
    outline-color: transparent;
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .legend-chip-face {
      background: var(--card-background-color, #fff);
    }
  }

  @media (forced-colors: active) {
    .legend-chip-face {
      forced-color-adjust: none;
      background: Canvas;
      color: CanvasText;
      outline-color: CanvasText;
    }
  }

  /* ===== ONLY (backlog item 823) ===== */

  /* Only's control leads the chips, outside the strip's fade: a compact outlined button in the
     theme's accent, Only with a chevron while everyone shows and Show all while one does. Both words
     sit in one grid cell, the one not shown kept invisible, so the button keeps the room of the
     wider and the chips beside it never move when it changes. Centered on the month's capitals as
     the chips are, with a 44px target. */
  .legend-only-control {
    flex: none;
    margin-block-end: calc(var(--calendar-card-heading-middle, 15px) - 16px);
  }

  /* The strip's wider gap stands between the title and the control; the control keeps the row's
     8px to the strip in both forms, so the chips' room reads the same whichever is drawn. */
  .chips-scroll > .legend-only-control {
    margin-inline-end: -8px;
  }

  .legend-only {
    position: relative;
    display: inline-grid;
    box-sizing: border-box;
    height: 32px;
    margin: 0;
    padding: 0 12px;
    border: 1px solid var(--primary-color);
    border-radius: 16px;
    background: transparent;
    --calendar-card-accent-ink-source: var(--primary-color);
    color: var(--calendar-card-accent-ink, var(--primary-color));
    font-family: inherit;
    font-size: var(--ha-font-size-m, 14px);
    font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1;
    white-space: nowrap;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .legend-only::before {
    content: '';
    position: absolute;
    inset: -6px -4px;
  }

  .legend-only-word {
    display: inline-flex;
    grid-area: 1 / 1;
    align-items: center;
    justify-content: center;
    gap: 6px;
  }

  .legend-only-word.unseen {
    visibility: hidden;
  }

  .legend-only-chevron {
    inline-size: 12px;
    block-size: 12px;
    fill: currentColor;
  }

  .legend-only.shown {
    background: color-mix(in srgb, var(--primary-color) 12%, transparent);
  }

  .legend-only:focus,
  .legend-only-choice:focus,
  .legend-menu-only:focus,
  .legend-only-clear:focus {
    outline: none;
  }

  .legend-only:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: 2px;
  }

  /* The accent as text, held to the contrast the menu's commands hold, in their first two tiers
     (.legend-menu-action in styles.ts); the relative-color tier stays in the card's own sheet. */
  .legend-only,
  .legend-menu-only {
    --calendar-card-accent-ink: color-mix(
      in srgb,
      var(--calendar-card-accent-ink-source) 30%,
      var(--primary-text-color)
    );
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .legend-only,
    .legend-menu-only {
      --calendar-card-accent-ink: var(--primary-text-color);
    }
  }

  @supports (color: color-mix(in oklab, red, blue)) {
    .legend-only,
    .legend-menu-only {
      --calendar-card-accent-ink: color-mix(
        in oklab,
        var(--calendar-card-accent-ink-source) 45%,
        var(--primary-text-color)
      );
    }
  }

  @media (hover: hover) {
    .legend-only:hover {
      background: color-mix(in srgb, var(--primary-color) 8%, transparent);
    }
  }

  .large-controls .legend-only-control {
    margin-block-end: calc(var(--calendar-card-heading-middle, 15px) - 18px);
  }

  .large-controls .legend-only {
    height: 36px;
    border-radius: 18px;
  }

  /* The picker, "Show only": every chip with its face, in two columns where they fit, and Not
     assigned under a hairline. The one shown is tinted in its color and checked. */
  .legend-only-menu {
    box-sizing: border-box;
    inline-size: min(400px, calc(100vw - 16px));
  }

  .legend-only-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding-inline: 10px 0;
    margin-block-end: 4px;
  }

  .legend-only-heading {
    font-size: var(--ha-font-size-l, 16px);
    font-weight: var(--ha-font-weight-medium, 500);
  }

  .legend-only-choices {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 2px;
  }

  .legend-only-unassigned-choice {
    margin-block-start: 6px;
    padding-block-start: 6px;
    border-block-start: 1px solid var(--divider-color);
  }

  .legend-only-choice {
    display: flex;
    align-items: center;
    gap: 12px;
    box-sizing: border-box;
    inline-size: 100%;
    min-block-size: 44px;
    margin: 0;
    padding-block: 4px;
    padding-inline: 10px 12px;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--primary-text-color);
    font-family: inherit;
    font-size: inherit;
    font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1.2;
    text-align: start;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .legend-only-choice.chosen {
    background: color-mix(in srgb, var(--calendar-card-legend-color) 20%, transparent);
  }

  .legend-only-choice:focus-visible,
  .legend-menu-only:focus-visible,
  .legend-only-clear:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  @media (hover: hover) {
    .legend-only-choice:not(.chosen):hover,
    .legend-menu-only:hover {
      background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    }
  }

  /* A press washes Only's controls as it washes the menu's rows (styles.ts › .legend-menu-row):
     every card with two or more profiles draws them now (backlog item 821). */
  .legend-only:active,
  .legend-only-choice:not(.chosen):active,
  .legend-menu-only:active,
  .legend-only-clear:active {
    transition-duration: var(--calendar-card-motion-press, 15ms);
    background: var(--calendar-card-wash-pressed);
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .legend-only:active,
    .legend-only-choice:not(.chosen):active,
    .legend-menu-only:active,
    .legend-only-clear:active {
      background: rgba(128, 128, 128, 0.16);
    }
  }

  @media (forced-colors: active) {
    .legend-only:active:not(:focus-visible),
    .legend-only-choice:active:not(:focus-visible),
    .legend-menu-only:active:not(:focus-visible),
    .legend-only-clear:active:not(:focus-visible) {
      outline: 3px double Highlight;
      outline-offset: -3px;
    }
  }

  .legend-only-name {
    flex: 1 1 auto;
    min-width: 0;
    overflow-wrap: anywhere;
  }

  .legend-only-check {
    flex: none;
    inline-size: 18px;
    block-size: 18px;
    fill: currentColor;
  }

  .legend-only-mark {
    flex: none;
  }

  .legend-only-dot {
    inline-size: 12px;
    block-size: 12px;
    margin-inline: 3px;
    border-radius: 50%;
    background: var(--calendar-card-legend-color);
  }

  .legend-only-unassigned {
    display: inline-grid;
    place-items: center;
    inline-size: 18px;
    block-size: 18px;
    color: var(--secondary-text-color);
  }

  .legend-only-unassigned > svg {
    inline-size: 18px;
    block-size: 18px;
    fill: currentColor;
  }

  .legend-only-status {
    position: absolute;
    inline-size: 1px;
    block-size: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* The filter menu's rows each end in Only, a text button outside the row's label so it never
     toggles the chip: in the accent, as the menu's commands are, with a 44px target. */
  .legend-menu-only-row {
    display: flex;
    align-items: center;
  }

  .legend-menu-only-row > .legend-menu-row {
    flex: 1 1 auto;
    min-width: 0;
  }

  .legend-menu-plain {
    cursor: default;
  }

  .legend-menu-only {
    flex: none;
    box-sizing: border-box;
    min-block-size: 44px;
    min-inline-size: 58px;
    margin: 0;
    padding-inline: 12px;
    border: none;
    border-inline-start: 1px solid var(--divider-color);
    border-radius: 0 8px 8px 0;
    background: transparent;
    --calendar-card-accent-ink-source: var(--primary-color);
    color: var(--calendar-card-accent-ink, var(--primary-color));
    font-family: inherit;
    font-size: inherit;
    font-weight: var(--ha-font-weight-medium, 500);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .legend-menu-only[aria-pressed='true'] {
    background: color-mix(in srgb, var(--primary-color) 12%, transparent);
  }

  /* The line that says what Only shows where its control is not drawn: one pill under the
     heading, its × showing everyone again, the line 44px tall while it is there. */
  .legend-only-line {
    display: flex;
    align-items: center;
    min-block-size: 44px;
    margin-block: -4px 4px;
  }

  .legend-only-pill {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    box-sizing: border-box;
    min-block-size: 28px;
    padding-inline: 4px 2px;
    border-radius: 14px;
    background: color-mix(in srgb, var(--calendar-card-legend-color) 24%, transparent);
    color: var(--primary-text-color);
    font-size: var(--ha-font-size-m, 14px);
    font-weight: var(--ha-font-weight-medium, 500);
  }

  .legend-only-pill > .legend-only-dot {
    margin-inline: 4px 0;
  }

  .legend-only-clear {
    position: relative;
    display: inline-grid;
    place-items: center;
    inline-size: 24px;
    block-size: 24px;
    margin: 0;
    padding: 0;
    border: none;
    border-radius: 50%;
    background: transparent;
    color: inherit;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .legend-only-clear::before {
    content: '';
    position: absolute;
    inset: -10px;
  }

  .legend-only-clear > svg {
    inline-size: 16px;
    block-size: 16px;
    fill: currentColor;
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .legend-only.shown,
    .legend-only-choice.chosen,
    .legend-menu-only[aria-pressed='true'],
    .legend-only-pill {
      background: var(--calendar-card-toolbar-fill);
    }
  }

  @media (forced-colors: active) {
    .legend-only,
    .legend-only-pill {
      border: 1px solid ButtonText;
    }

    .legend-only-choice.chosen,
    .legend-menu-only[aria-pressed='true'] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }
`;

const adopted = new WeakSet<ShadowRoot>();

/**
 * Adds the faces' stylesheet to a card's root while it has an identity, and takes it off again
 * once it has none; as a `<style>` element where constructable style sheets are missing. A root
 * that never had one is left alone.
 *
 * @param root - The card's shadow root
 * @param wanted - Whether the card has an identity
 */
export function syncIdentityStyles(root: ShadowRoot, wanted: boolean): void {
  const sheet = identityStyles.styleSheet;
  if (wanted) {
    if (adopted.has(root)) return;
    adopted.add(root);
    if (sheet) {
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
      return;
    }
    const style = document.createElement('style');
    style.textContent = identityStyles.cssText;
    style.dataset.identities = '';
    root.appendChild(style);
    return;
  }
  if (!adopted.delete(root)) return;
  // The root may hold the pointer answers' copy of it (`pointer-feedback.ts`), not the sheet.
  if (sheet) {
    root.adoptedStyleSheets = root.adoptedStyleSheets.filter((each) => originalOf(each) !== sheet);
  }
  root.querySelector('style[data-identities]')?.remove();
}
