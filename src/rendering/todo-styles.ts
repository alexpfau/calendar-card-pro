/**
 * The eager to-do seams' stylesheet: the sidebar button, the switcher's To-dos entry and its
 * split form, the title row, the To-dos view's heading row, the dock and the list chips (spec
 * §6.1, §8.2, §9.1, §9.5). Apart from the card's own stylesheet, and adopted only by a card with to-do lists
 * (`adoptTodoSeams`), so a card without them adopts exactly the sheets it always did. The
 * surfaces themselves are styled by `todos.js`.
 */

import { type CSSResult, css } from 'lit';

import {
  EVENT_FOCUS_RING,
  EVENT_WASH_HOVER,
  EVENT_WASH_HOVER_WITHOUT_COLOR_MIX,
  EVENT_WASH_PRESSED,
  EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX,
  SELECTED_SEGMENT_SHADOW,
  TOOLBAR_FILLS,
  TOOLBAR_FILLS_WITHOUT_COLOR_MIX,
} from './styles';

export const todoSeamStyles: CSSResult = css`
  /* The sidebar and the To-dos view are drawn outside the toolbar, and those of their controls
     with a fill of their own are the toolbar's kind: they take the toolbar's fills themselves,
     which their rest, hover and press read, the theme's accent over its gray (backlog item 511),
     and the steps a segment lays over its track (558). The view's title menu is the month's
     button, which rests on nothing and washes as the month's does, so it reads none of them. The
     sidebar's Today | Lists are tabs in its heading, which read none either (backlog item 559). */
  .todo-surface {
    ${TOOLBAR_FILLS}
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .todo-surface {
      ${TOOLBAR_FILLS_WITHOUT_COLOR_MIX}
    }
  }

  /* A to-do's row, line, pill, marker and "+N more" wash and ring as an event and the card's own
     "+N more" do, in the event's own values, which todos.js reads from these (backlog items 499
     and 511). On the card, in the card's accent; a to-do declares its own washes in its list's
     color (todos.js, backlog item 732), and what has no list's color, a "+N more", reads these. */
  ha-card {
    --todo-row-wash-hover: ${EVENT_WASH_HOVER};
    --todo-row-wash-pressed: ${EVENT_WASH_PRESSED};
    --todo-row-focus-ring: ${EVENT_FOCUS_RING};
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    ha-card {
      --todo-row-wash-hover: ${EVENT_WASH_HOVER_WITHOUT_COLOR_MIX};
      --todo-row-wash-pressed: ${EVENT_WASH_PRESSED_WITHOUT_COLOR_MIX};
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

  @supports not (color: color-mix(in srgb, red, blue)) {
    .todos-button.pressed {
      background: var(--calendar-card-toolbar-fill-pressed);
    }
  }

  /* Open, it still closes the sidebar on a press, so it answers as the toolbar's controls do: the
     step over its own fill, which outweighs the toolbar's hover and press (backlog item 558). */
  @media (hover: hover) {
    .todos-button.pressed:hover {
      background-image: linear-gradient(
        var(--calendar-card-toolbar-step-hover),
        var(--calendar-card-toolbar-step-hover)
      );
    }
  }

  .todos-button.pressed:active {
    background-image: linear-gradient(
      var(--calendar-card-toolbar-step-pressed),
      var(--calendar-card-toolbar-step-pressed)
    );
  }

  .todos-button:dir(rtl) .toolbar-button-icon {
    transform: scaleX(-1);
  }

  .todos-button.overdue::after {
    content: '';
    position: absolute;
    top: 5px;
    inset-inline-end: 5px;
    width: 8px;
    height: 8px;
    border-radius: 50%;
    /* Its ink comes with todos.js, as the overdue class does, which only that file's counts set. */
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

  /* Raised, To-dos separates itself, and the hairline would show at its rounded start. */
  .view-switcher-segment.todos-entry.selected::before {
    content: none;
  }

  /* Collapsed with To-dos: the layout pill and the To-dos segment on one track, at most 90px. */
  .view-switcher.split {
    display: inline-flex;
    align-items: center;
    max-width: 90px;
  }

  /* The pill is a segment of the track here, as tall and as round as To-dos beside it, and drawn
     as one: raised, as the switcher raises its selected segment, while a layout shows, and in the
     secondary color on the track while To-dos does, stepping under the pointer and a press as an
     unselected segment does. Raised, it still opens the menu, so it answers with the step over its
     own fill, as the open sidebar's button does (backlog item 713). */
  .view-switcher.split .view-switcher-pill {
    width: 50px;
    height: 30px;
    border-radius: 15px;
    background: none;
    color: var(--secondary-text-color);
  }

  .view-switcher.split .view-switcher-pill[aria-pressed='true'] {
    background: var(--calendar-card-toolbar-selected);
    background-color: var(
      --calendar-card-toolbar-selected-surface,
      var(--calendar-card-toolbar-selected)
    );
    color: var(--primary-text-color);
    box-shadow: ${SELECTED_SEGMENT_SHADOW};
  }

  /* Its touch area, as the first segment of a track has: 44px tall and out past the track's start,
     but not into To-dos. As a 36px button it reached 44px; at 30px the button's own 4px left it
     38px. */
  .view-switcher.split .view-switcher-pill::before {
    inset-block: -7px;
    inset-inline: -7px 0;
  }

  @media (hover: hover) {
    .view-switcher.split .view-switcher-pill[aria-pressed='false']:hover {
      background: var(--calendar-card-toolbar-step-hover);
    }

    .view-switcher.split .view-switcher-pill[aria-pressed='true']:hover {
      background-image: linear-gradient(
        var(--calendar-card-toolbar-step-hover),
        var(--calendar-card-toolbar-step-hover)
      );
    }
  }

  .view-switcher.split .view-switcher-pill[aria-pressed='false']:active {
    background: var(--calendar-card-toolbar-step-pressed);
  }

  .view-switcher.split .view-switcher-pill[aria-pressed='true']:active {
    background-image: linear-gradient(
      var(--calendar-card-toolbar-step-pressed),
      var(--calendar-card-toolbar-step-pressed)
    );
  }

  .view-switcher.split > .view-switcher-segment {
    width: 34px;
    padding: 0;
  }

  /* The title row without a toolbar: the title, wrapping within its own block, and at the row's
     end +, the minimal switcher and, in an overlay, Close, centered on the title's first line,
     one line of it tall. The row keeps the title's margin below it, with a title or without. The
     end is a .card-toolbar for the toolbar's fills, without the toolbar's inset.
     Where the end does not fit beside the title's longest word, it takes a line of its own above
     the title and wraps there, its controls at the line's end: the title's words never run under
     the controls, a long title never pushes Close down, and in an overlay narrower than about
     200px Close stays inside the card. Lines stack from the bottom, so flex-end is the top of a
     line, where the end sits beside a title that fits, exactly as before. The title's width is
     its longest word, which only the wrapping reads: beside the end it grows into the room left.
     The row takes the title's size, so 1em is one title in it, whatever unit title_font_size is
     written in; the gap between its lines keeps 8px between the controls and the title even
     where the end's negative margin leaves part of the controls outside it. */
  .todo-title-row {
    display: flex;
    flex-wrap: wrap-reverse;
    align-items: flex-end;
    font-size: var(--calendar-card-font-size-title, var(--ha-card-header-font-size, 24px));
    column-gap: 8px;
    row-gap: max(8px, calc(8px + (36px - 1.33em) / 2));
    margin-block-end: 16px;
  }

  .todo-title-row > .card-header {
    flex: 1 1 auto;
    width: min-content;
    min-width: 0;
    margin-block-end: 0;
    font-size: 1em;
  }

  /* An untitled row's placeholder draws nothing here, and as a flex item it would wrap onto an
     empty line of its own, the row's gap with it, wherever the end only just fits. */
  .todo-title-row > .card-header-placeholder {
    display: none;
  }

  .todo-title-end {
    display: flex;
    flex: none;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-end;
    gap: 8px;
    max-inline-size: 100%;
    /* 1.33em is one line of the title. The controls are 36px tall, so a line of them, wrapped or
       not, is centered on the title's first line by the margin. */
    margin-block: calc((1.33em - 36px) / 2);
    margin-inline-start: auto;
    padding-inline-start: 0;
  }

  /* The room kept for + is as tall as +, so a line it holds alone, in an overlay too narrow for
     the controls on one line, does not grow, moving the switcher and Close, when + arrives. */
  .todo-title-end > .todos-slot {
    block-size: 36px;
  }

  /* The To-dos view's heading row: the title as the small label it is over the month, drawn in
     the view's pane over the pane's own heading, as the dock draws it over the calendar, so it
     sits beside the rail and moves with the pane when the rail goes. It starts where the pane's
     heading does, in every layout. */
  .toolbar-heading.todos-body {
    margin-bottom: 0;
    padding-inline-start: 0;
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

  /* List starts the card 8px in, where every other layout starts it 16px in, and its toolbar adds
     the 8px back. The dock and the To-dos view do the same, so the sidebar and the rail stand
     where they stand in every layout; the dock's gap gives the 8px back, so List's own column,
     and the title over it, start where they always did. */
  ha-card:not(.column-view, .grid-view, .month-view) > .todo-dock,
  ha-card:not(.column-view, .grid-view, .month-view) > .todo-view {
    margin-inline-start: 8px;
  }

  ha-card:not(.column-view, .grid-view, .month-view) > .todo-dock {
    gap: 8px;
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

  @supports not (color: color-mix(in srgb, red, blue)) {
    .todo-sidebar {
      background: rgba(128, 128, 128, 0.06);
    }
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

  /* The viewport's height unit for the two rules below: dvh only where it is understood, set as a
     unit rather than written into each rule twice, since a declaration holding var() parses
     everywhere and a dvh form would override the vh one where dvh is unknown (spec 7.9). */
  ha-card {
    --todo-vh: 1vh;
  }

  @supports (height: 1dvh) {
    ha-card {
      --todo-vh: 1dvh;
    }
  }

  /* A mixed card that starts on To-dos has measured nothing: this height, under its own cap, until
     its first switch to a layout. */
  ha-card.todo-cold {
    height: min(480px, 70 * var(--todo-vh));
  }

  /* A to-do-only card from 720px: a floor that brings its body to 360px, the chrome measured into
     --todo-chrome-block-size, under the viewport's cap and the author's (--todo-cap), which win. */
  ha-card.todo-floor {
    max-height: min(90 * var(--todo-vh), var(--todo-cap, 100000px));
    min-height: min(
      360px + var(--todo-chrome-block-size, 0px),
      90 * var(--todo-vh),
      var(--todo-cap, 100000px)
    );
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

  /* A list's chip carries an 8px ring in its start padding, which tells it from a calendar. The
     ring is drawn on ::after: a chip's ::before is its invisible touch area, 44px tall, and a
     ring drawn there took it, so a list's chip answered a press only 24px tall. A person's chip,
     a calendar with the lists that belong to it, carries the ring too, gray while none of their
     to-dos show; its tint follows their events (backlog item 563). */
  .legend-chip.todo-list,
  .legend-chip.person {
    position: relative;
    padding-inline-start: 18px;
  }

  .legend-chip.todo-list::after,
  .legend-chip.person::after {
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

  .legend-chip.person.todos-off::after {
    border-color: var(--secondary-text-color);
  }

  /* A person partly shown, their chip mixed: the ring is half filled, its leading half solid, so
     "some" is a shape of its own at 8px, between the open ring and nothing, rather than another
     color of the ring. It holds for all three ways of being partly shown, as the one mixed state
     the chip is announced in and the one next press does, and changes nothing else: the tint
     still follows their events, the width and the press are as they were, and the menu keeps its
     own mixed checkbox (backlog item 585, finding 43). It is drawn in an ink of their color, 40%
     of it in the text color, which holds 3:1 on the tint, the toolbar's gray and the pressed tint
     for every color, the palest yellow included; the color itself fell to 1.2:1 on its own tint.
     Without color-mix() the ink is the color. */
  .legend-chip.person {
    --calendar-card-legend-mark: var(--calendar-card-legend-color);
    --calendar-card-legend-lead: right;
  }

  @supports (color: color-mix(in srgb, red, blue)) {
    .legend-chip.person {
      --calendar-card-legend-mark: color-mix(
        in srgb,
        var(--calendar-card-legend-color) 40%,
        var(--primary-text-color)
      );
    }
  }

  .legend-chip.person:dir(rtl) {
    --calendar-card-legend-lead: left;
  }

  .legend-chip.person[aria-checked='mixed']::after {
    border-color: var(--calendar-card-legend-mark);
    background: linear-gradient(
        to var(--calendar-card-legend-lead),
        var(--calendar-card-legend-mark) 50%,
        transparent 50%
      )
      border-box;
  }

  /* Forced colors drop the tint and recolor every ring alike, so on, partly and off drew the same
     chip. Each keeps a shape of its own in system colors: on, the open ring; partly, the half
     disc; off, a dotted ring with the name in GrayText. */
  @media (forced-colors: active) {
    .legend-chip.person::after {
      forced-color-adjust: none;
      border-color: ButtonText;
    }

    .legend-chip.person[aria-checked='mixed']::after {
      border-color: ButtonText;
      background: linear-gradient(
          to var(--calendar-card-legend-lead),
          ButtonText 50%,
          transparent 50%
        )
        border-box;
    }

    .legend-chip.person[aria-checked='false'] {
      color: GrayText;
    }

    .legend-chip.person[aria-checked='false']::after {
      border-color: GrayText;
      border-style: dotted;
    }
  }

  /* The filter's menu with lists (backlog item 571). Its two sections, Calendars and To-do lists,
     space their rows as the menu spaces a card's without lists, which draws no sections (unspaced,
     they touched), and the second is set apart by a hairline. A person: their row, a button
     opening their split beside it, and the split under it, their calendar and each of their
     lists, hanging from a guide line under the person's checkbox. The button rests on nothing, as
     the rows do, and a short hairline before its chevron says it is a control of its own. */
  .legend-menu-section,
  .legend-menu-person,
  .legend-menu-split {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .legend-menu-section + .legend-menu-section {
    margin-block-start: 4px;
    padding-block-start: 4px;
    border-block-start: 1px solid var(--divider-color);
  }

  .legend-menu-split {
    margin-inline-start: 18px;
    padding-inline-start: 8px;
    border-inline-start: 1px solid var(--divider-color);
  }

  .legend-menu-person-head {
    display: flex;
    gap: 2px;
  }

  .legend-menu-person-head > .legend-menu-row {
    flex: 1 1 auto;
    min-width: 0;
  }

  .legend-menu-disclose {
    position: relative;
    display: flex;
    flex: none;
    align-items: center;
    justify-content: center;
    width: 44px;
    margin: 0;
    padding: 0;
    border: none;
    border-radius: 8px;
    background: transparent;
    color: var(--secondary-text-color);
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  .legend-menu-disclose::before {
    content: '';
    position: absolute;
    inset-block: 12px;
    inset-inline-start: -1px;
    width: 1px;
    background: var(--divider-color);
  }

  .legend-menu-disclose svg {
    width: 20px;
    height: 20px;
    fill: currentColor;
  }

  .legend-menu-disclose[aria-expanded='true'] svg {
    transform: rotate(180deg);
  }

  @media (hover: hover) {
    .legend-menu-disclose:hover {
      background: var(--calendar-card-toolbar-step-hover);
    }
  }

  .legend-menu-disclose:active {
    background: var(--calendar-card-toolbar-step-pressed);
  }

  .legend-menu-disclose:focus {
    outline: none;
  }

  .legend-menu-disclose:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  /* Set in as far as the rows' checkboxes; its section's 2px gap and its own 2px under it keep it
     close to the rows it heads. */
  .legend-menu-heading {
    padding: 6px 10px 2px;
    font-size: 12px;
    font-weight: 500;
    color: var(--secondary-text-color);
  }

  /* Forced colors drop the fills that say the sidebar button, the To-dos entry and the split's
     layout pill are pressed, so
     an outline in the system's selection color says it instead, except while the keyboard focus
     ring is drawn there (spec 16). The overdue dot, a fill too, is drawn in the Mark color with a
     text-colored edge, so it shows on any system background. */
  @media (forced-colors: active) {
    .todos-button.pressed:not(:focus-visible),
    .view-switcher-segment.todos-entry.selected:not(:focus-visible),
    .view-switcher.split .view-switcher-pill[aria-pressed='true']:not(:focus-visible) {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }

    /* Under the pointer and pressed they answer as every control does there (HOVER MOTION in the
       card's stylesheet, backlog item 732), outweighing the outline that says they are pressed. */
    @media (hover: hover) {
      .todos-button.pressed:hover:not(:focus-visible),
      .view-switcher-segment.todos-entry.selected:hover:not(:focus-visible),
      .view-switcher.split .view-switcher-pill[aria-pressed='true']:hover:not(:focus-visible) {
        outline: 1px dashed Highlight;
        outline-offset: -1px;
      }
    }

    .todos-button.pressed:active:not(:focus-visible),
    .view-switcher-segment.todos-entry.selected:active:not(:focus-visible),
    .view-switcher.split .view-switcher-pill[aria-pressed='true']:active:not(:focus-visible) {
      outline: 3px double Highlight;
      outline-offset: -3px;
    }

    .todos-button.overdue::after {
      forced-color-adjust: none;
      background: Mark;
      box-shadow: 0 0 0 1px CanvasText;
    }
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
