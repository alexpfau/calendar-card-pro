/**
 * The eager to-do seams' stylesheet: the sidebar button, the switcher's To-dos entry and its
 * split form, the capsule, the title row, the dock and the list chips (spec §6.1, §8.2, §8.3,
 * §9.1, §9.5). Apart from the card's own stylesheet, and adopted only by a card with to-do lists
 * (`adoptTodoSeams`), so a card without them adopts exactly the sheets it always did. The
 * surfaces themselves are styled by `todos.js`.
 */

import { type CSSResult, css } from 'lit';

export const todoSeamStyles: CSSResult = css`
  /* The overdue dot's ink (spec 17.1), on the card so the view's Today tile reads it too: the
     warning color, then an sRGB floor, an Oklab mix and the chroma put back, each where the browser
     has it. A theme's --calendar-card-todo-overdue paints the dot instead. */
  :host {
    --todo-dot-ink: var(--warning-color, #ffa600);
    --todo-dot-ink: color-mix(
      in srgb,
      var(--warning-color, #ffa600) 55%,
      var(--primary-text-color)
    );
  }

  @supports (color: color-mix(in oklab, red, blue)) {
    :host {
      --todo-dot-ink: color-mix(
        in oklab,
        var(--warning-color, #ffa600) 70%,
        var(--primary-text-color)
      );
    }
  }

  @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
    (width: round(1px, 1px)) {
    :host {
      --todo-dot-ink: oklab(
        from color-mix(in oklab, var(--warning-color, #ffa600) 70%, var(--primary-text-color)) l
          calc(a * 1.8) calc(b * 1.8)
      );
    }
  }

  /* The room kept for the sidebar button where it will be drawn, so nothing moves on a switch. */
  .todos-slot {
    flex: none;
    width: 36px;
  }

  .todos-button {
    position: relative;
  }

  .todos-button.pressed {
    background: color-mix(in srgb, var(--primary-color) 16%, var(--calendar-card-toolbar-fill));
    color: var(--primary-color);
  }

  .todos-button:dir(rtl) .toolbar-button-icon {
    transform: scaleX(-1);
  }

  .todos-button.overdue::after,
  .todo-capsule.overdue::after {
    content: '';
    position: absolute;
    top: 5px;
    inset-inline-end: 5px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: var(--calendar-card-todo-overdue, var(--todo-dot-ink));
    box-shadow: 0 0 0 2px var(--calendar-card-background-color, var(--card-background-color));
  }

  /* A hairline before To-dos, inside its start padding, so it costs the switcher no width. */
  .view-switcher-segment.todos-entry {
    position: relative;
  }

  .view-switcher-segment.todos-entry::before {
    content: '';
    position: absolute;
    inset-block: 8px;
    inset-inline-start: 0;
    width: 1px;
    background: var(--divider-color, rgba(128, 128, 128, 0.3));
  }

  /* Collapsed with To-dos: the layout pill and the To-dos segment on one track, at most 90px. */
  .view-switcher.split {
    display: inline-flex;
    align-items: center;
    max-width: 90px;
  }

  .view-switcher.split .view-switcher-pill {
    width: 50px;
    background: none;
  }

  .view-switcher.split > .view-switcher-segment {
    width: 34px;
    padding: 0;
  }

  /* The capsule: the To-dos view's way in where no switcher is drawn, 36px tall, a 44px target. */
  .todo-capsule {
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    min-height: 36px;
    padding-inline: 12px;
    border: 0;
    border-radius: 18px;
    background: var(--calendar-card-toolbar-fill);
    color: inherit;
    font: inherit;
    font-weight: 500;
    cursor: pointer;
  }

  .todo-capsule::before {
    content: '';
    position: absolute;
    inset: -4px 0;
  }

  .todo-capsule .view-switcher-icon {
    width: 24px;
    height: 16px;
  }

  .todo-title-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
  }

  /* The dock: the sidebar at the inline start, 16px, then the calendar column, which keeps the
     events area's scrolling; the sidebar's own content never sizes it. */
  .todo-dock {
    display: grid;
    grid-template-columns: auto minmax(0, 1fr);
    gap: 16px;
    flex: 1 1 auto;
    min-height: 0;
  }

  .todo-calendar {
    display: flex;
    flex-direction: column;
    min-width: 0;
    min-height: 0;
  }

  .todo-calendar > .content-container {
    flex: 1;
    min-height: 0;
  }

  .todo-sidebar {
    position: relative;
    min-height: 320px;
    border-radius: var(--ha-card-border-radius, 12px);
    background: color-mix(in srgb, var(--primary-text-color) 3%, transparent);
  }

  /* The To-dos view takes the events area's place and its share: from a basis of nothing where
     the card has a height of its own, a Sections slot or a card height, so it fits that height and
     scrolls inside it rather than growing the slot; its own height otherwise (card-size.ts). */
  .todo-view {
    display: flex;
    flex: var(--calendar-card-content-flex, 1 1 auto);
    flex-direction: column;
    min-height: 0;
  }

  /* A mixed card that starts on To-dos has measured nothing: this height, under its own cap, until
     its first switch to a layout. The dvh form stands only where dvh is understood: a declaration
     holding var() parses everywhere and would override the vh one where it is not (spec 7.9). */
  ha-card.todo-cold {
    height: min(480px, 70vh);
  }

  /* A to-do-only card from 720px: a floor that brings its body to 360px, the chrome measured into
     --todo-chrome-block-size, under the viewport's cap and the author's (--todo-cap), which win. */
  ha-card.todo-floor {
    max-height: min(90vh, var(--todo-cap, 100000px));
    min-height: min(
      calc(360px + var(--todo-chrome-block-size, 0px)),
      90vh,
      var(--todo-cap, 100000px)
    );
  }

  @supports (height: 1dvh) {
    ha-card.todo-cold {
      height: min(480px, 70dvh);
    }
    ha-card.todo-floor {
      max-height: min(90dvh, var(--todo-cap, 100000px));
      min-height: min(
        calc(360px + var(--todo-chrome-block-size, 0px)),
        90dvh,
        var(--todo-cap, 100000px)
      );
    }
  }

  .todo-load-failed {
    margin: 0;
    padding: 12px 0;
    color: var(--secondary-text-color);
  }

  .todo-status {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* A list's chip carries an 8px ring in its start padding, which tells it from a calendar. */
  .legend-chip.todo-list {
    position: relative;
    padding-inline-start: 18px;
  }

  .legend-chip.todo-list::before {
    content: '';
    position: absolute;
    top: 50%;
    inset-inline-start: 6px;
    width: 8px;
    height: 8px;
    margin-top: -4px;
    border: 1.5px solid var(--calendar-card-legend-color);
    border-radius: 50%;
    box-sizing: border-box;
  }

  .legend-menu-heading {
    padding: 8px 12px 4px;
    font-size: 12px;
    font-weight: 500;
    color: var(--secondary-text-color);
  }
`;

const adopted = new WeakSet<ShadowRoot>();

/**
 * Adds the seams' stylesheet to a card's root once, after the sheets it holds; as a `<style>`
 * element where constructable style sheets are missing, as on iOS 15.
 *
 * @param root - The card's shadow root
 */
export function adoptTodoSeams(root: ShadowRoot): void {
  if (adopted.has(root)) return;
  adopted.add(root);
  const sheet = todoSeamStyles.styleSheet;
  if (sheet) {
    root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
    return;
  }
  const style = document.createElement('style');
  style.textContent = todoSeamStyles.cssText;
  style.dataset.todoSeams = '';
  root.appendChild(style);
}

/**
 * Takes the seams' stylesheet off a root again, for a card whose configuration lost its lists.
 *
 * @param root - The card's shadow root
 */
export function releaseTodoSeams(root: ShadowRoot): void {
  if (!adopted.delete(root)) return;
  const sheet = todoSeamStyles.styleSheet;
  if (sheet) root.adoptedStyleSheets = root.adoptedStyleSheets.filter((each) => each !== sheet);
  root.querySelector('style[data-todo-seams]')?.remove();
}
