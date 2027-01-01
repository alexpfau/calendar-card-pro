/**
 * The to-do surfaces' one stylesheet, built with the card's own css tag from the kit, since
 * `todos.js` carries no Lit of its own. Comments here are stripped from the build like the
 * card's (`rollup.config.mjs` › `stripCssComments`), and `check:docs` reads it beside
 * `rendering/styles.ts` for the theme's documented defaults (Check 24).
 *
 * Adopted per root (spec §20.1): the card's, and the popover's while it holds a to-do session. Every
 * rule uses logical properties, so a right-to-left dashboard mirrors it; every directional
 * chevron mirrors too, and rings and the overdue mark do not (spec §6.9).
 */

import type { CSSResult } from 'lit';

import { accentLineStyles, avatarRingStyles, avatarStyles } from './avatar';
import type { TodoKit } from './kit';

/**
 * The stylesheet, for one kit.
 *
 * @param css - The card's css tag (never quoted in backticks here: the build's comment stripper
 *   reads a backtick after the word as a stylesheet opening)
 * @param choice - The card's dropdown menu's look (`rendering/choice-menu.ts`), for a choice drawn on
 *   the card itself
 * @returns The stylesheet
 */
export function todoStyles(css: TodoKit['lit']['css'], choice?: CSSResult): CSSResult {
  const choiceSheet = choice ?? css``;
  // A profile's color as a ring on every avatar the to-do surfaces and a to-do's details draw
  // (backlog item 1055), as the filter's menu draws it (DESIGN A42), but in the List Switcher, whose
  // own ring says which list is chosen. The face holds its avatar as its child. One scope each, not
  // one :is() list: the sheet's readers and older browsers take a selector list at its commas.
  // prettier-ignore
  const surfaces = css`.todo-surface :not(.todo-sb-choice-face) >`;
  // prettier-ignore
  const details = css`.todo-panel :not(.todo-sb-choice-face) >`;
  // The List Switcher's mark, built here rather than in the sheet: a template nested in an
  // interpolation would end the comment stripper's scan of the sheet at its first backtick.
  // prettier-ignore
  const switcherMark = accentLineStyles(css, css`.todo-sb-choice[aria-pressed='true'] .todo-sb-choice-face`, css`--todo-sb-mark`, css`var(--calendar-card-todo-ring, var(--todo-chosen-ink))`, css`var(--primary-text-color)`);
  return css`
    ${choiceSheet}

    /* Every to-do surface sizes from its own box, so a long title never widens its column. */
    .todo-surface {
      box-sizing: border-box;
      min-inline-size: 0;
    }

    .todo-search-ring {
      outline: 2px solid var(--primary-color);
      outline-offset: -2px;
      animation: ccp-search-ring 2s ease-out forwards;
    }

    @media (prefers-reduced-motion: reduce) {
      .todo-search-ring {
        animation: none;
      }
    }

    /* A Grid pill or marker takes focus itself, and its focus ring is the search ring's own
       outline, so with keyboard focus the ring stays rather than fading away and coming back. */
    .todo-grid-pill.todo-search-ring:focus-visible,
    .todo-grid-marker.todo-search-ring:focus-visible {
      animation: none;
    }

    /* The event and time sizes as the card's host inherits them, before a layout writes its own
       on ha-card: what a CSS-wide keyword in event_font_size or time_font_size reaches for on
       the to-do regions, as it does on ha-card in a layout that keeps the top-level value. */
    :host {
      --todo-host-font-size-event: var(--calendar-card-font-size-event);
      --todo-host-font-size-time: var(--calendar-card-font-size-time);
    }

    /* The inks of spec 17.1, each a recipe over a source as the card's accent ink is: an sRGB
       floor, an Oklab mix that keeps the hue, and a relative-color tier that puts the chroma back.
       A theme overrides them through the public tokens, read with these as fallbacks. */
    .todo-surface,
    .todo-panel,
    .todo-cal {
      --todo-check-shape: polygon(0 51%, 16% 35%, 38% 57%, 84% 11%, 100% 27%, 38% 89%);
      /* Material Design's lock-outline, cropped to its ink: the ring of a to-do that can't be
         checked off. The filled lock leads a private event's title. */
      --todo-lock-shape: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='4 1 16 21'%3E%3Cpath d='M12,17C10.89,17 10,16.1 10,15C10,13.89 10.89,13 12,13A2,2 0 0,1 14,15A2,2 0 0,1 12,17M18,20V10H6V20H18M18,8A2,2 0 0,1 20,10V20A2,2 0 0,1 18,22H6C4.89,22 4,21.1 4,20V10C4,8.89 4.89,8 6,8H7V6A5,5 0 0,1 12,1A5,5 0 0,1 17,6V8H18M12,3A3,3 0 0,0 9,6V8H15V6A3,3 0 0,0 12,3Z'/%3E%3C/svg%3E");
      /* Material Design's format-list-bulleted, cropped to its ink. */
      --todo-group-shape: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='2 3 19.5 18'%3E%3Cpath d='M7,5H21V7H7V5M7,13V11H21V13H7M4,4.5A1.5,1.5 0 0,1 5.5,6A1.5,1.5 0 0,1 4,7.5A1.5,1.5 0 0,1 2.5,6A1.5,1.5 0 0,1 4,4.5M4,10.5A1.5,1.5 0 0,1 5.5,12A1.5,1.5 0 0,1 4,13.5A1.5,1.5 0 0,1 2.5,12A1.5,1.5 0 0,1 4,10.5M7,19V17H21V19H7M4,16.5A1.5,1.5 0 0,1 5.5,18A1.5,1.5 0 0,1 4,19.5A1.5,1.5 0 0,1 2.5,18A1.5,1.5 0 0,1 4,16.5Z'/%3E%3C/svg%3E");
      --todo-overdue-ink: color-mix(
        in srgb,
        var(--warning-color, #ffa600) 30%,
        var(--primary-text-color)
      );
      --todo-error-ink: color-mix(
        in srgb,
        var(--error-color, #db4437) 30%,
        var(--primary-text-color)
      );
      /* A completed to-do's title (decision A33): the secondary ink at 60%, so it reads as done,
         fainter than an event's time and a past event's title. Drawn see-through, so it holds on
         Grid's wash and a day's tint as on the card. */
      --todo-done-ink: color-mix(in srgb, var(--secondary-text-color) 60%, transparent);
      --todo-tint: color-mix(in srgb, var(--primary-text-color) 3%, transparent);
      /* The inline editor's rows, adding and editing alike (backlog item 755). */
      --todo-editor-shade: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
      /* Cancel in words, on that shade and on the Clear question's tint: the secondary ink with a
         fifth of the text's, so it steps back from the text yet holds 4.5:1 on the shade, where
         the secondary ink alone fell to 4.3:1 in the default light theme (backlog item 757). */
      --todo-cancel-ink: color-mix(
        in srgb,
        var(--secondary-text-color) 80%,
        var(--primary-text-color)
      );
      --todo-selected: color-mix(
        in srgb,
        var(--primary-color) 16%,
        var(--calendar-card-toolbar-fill, transparent)
      );
      /* A chosen date or time on the add row's button, on the selected fill. */
      --todo-chosen-ink: color-mix(in srgb, var(--primary-color) 30%, var(--primary-text-color));
      /* Add's text on its fill, the theme's primary color, as the popovers' Save: the theme's
         --text-primary-color, Home Assistant's text on its primary (white unless a theme names
         another), and where nothing sets it --todo-add-contrast, black or white, whichever reads
         better on the fill (backlog item 558).
         --todo-add-away is the opposite of the text, which Add's hover and press lay over the
         fill. Worked out below where the browser can; white text and a black wash where it cannot. */
      --todo-add-contrast: #fff;
      --todo-add-on: var(--text-primary-color, var(--todo-add-contrast));
      --todo-add-away: #000;
      --todo-add-hover: rgba(0, 0, 0, 0.08);
      --todo-add-press: rgba(0, 0, 0, 0.16);
    }

    /* A list's name in its heading ink, "+N more" on a list's card or page, and the Day Panel's
       title where a sidebar block's peek names its block in it (backlog item 559), mixed from
       the ring the element or its ancestor passes on. */
    .todo-list-heading,
    .todo-more,
    .todo-edit-done,
    .todo-clear,
    .day-panel-title {
      --todo-heading-ink: color-mix(
        in srgb,
        var(--calendar-card-todo-ring, var(--primary-color)) 30%,
        var(--primary-text-color)
      );
    }

    /* One grid for a list's name wherever it is named (backlog item 559). Its mark, a picture, an
       icon or its dot, is centered on the axis a row's ring stands on, 22px from where the row
       starts, and its words start where a row's title does, 40px from it; static headings, a
       status line and "+N more" start 12px in, where a ring's edge is. A mark is 24px beside a
       list's name, in a header, a rail row and a Completed group, and 28px beside a pane's title;
       a dot 12px and 16px. */
    .todo-surface {
      --todo-axis: 22px;
      --todo-lead: 40px;
      --todo-edge: 12px;
      --todo-mark: 24px;
      --todo-mark-dot: 12px;
    }

    .todo-pane-heading {
      --todo-mark: 28px;
      --todo-mark-dot: 16px;
    }

    /* The overdue dot's ink, on the card, whose ◧ draws the dot (the seams' stylesheet) and
       whose Today tile's dot takes it too; brighter than the overdue text's, as a mark is small.
       A theme's --calendar-card-todo-overdue paints the dot instead. */
    :host {
      --todo-dot-ink: color-mix(
        in srgb,
        var(--warning-color, #ffa600) 55%,
        var(--primary-text-color)
      );
    }

    /* Without color-mix() each ink above is invalid wherever it is read, so the floors here. */
    @supports not (color: color-mix(in srgb, red, blue)) {
      :host {
        --todo-dot-ink: var(--warning-color, #ffa600);
      }
      .todo-surface,
      .todo-panel,
      .todo-cal,
      .todo-list-heading,
      .todo-more,
      .todo-edit-done,
      .todo-clear,
      .day-panel-title {
        --todo-overdue-ink: var(--primary-text-color);
        --todo-error-ink: var(--primary-text-color);
        --todo-done-ink: var(--secondary-text-color);
        --todo-heading-ink: var(--primary-text-color);
        --todo-tint: rgba(127, 127, 127, 0.06);
        --todo-editor-shade: rgba(127, 127, 127, 0.12);
        --todo-cancel-ink: var(--secondary-text-color);
        --todo-selected: rgba(127, 127, 127, 0.16);
        --todo-chosen-ink: var(--primary-text-color);
      }
    }

    @supports (color: color-mix(in oklab, red, blue)) {
      :host {
        --todo-dot-ink: color-mix(
          in oklab,
          var(--warning-color, #ffa600) 70%,
          var(--primary-text-color)
        );
      }
      .todo-surface,
      .todo-panel,
      .todo-cal {
        --todo-overdue-ink: color-mix(
          in oklab,
          var(--warning-color, #ffa600) 45%,
          var(--primary-text-color)
        );
        --todo-error-ink: color-mix(
          in oklab,
          var(--error-color, #db4437) 45%,
          var(--primary-text-color)
        );
        --todo-chosen-ink: color-mix(in oklab, var(--primary-color) 45%, var(--primary-text-color));
        --todo-add-hover: color-mix(in srgb, var(--todo-add-away) 8%, transparent);
        --todo-add-press: color-mix(in srgb, var(--todo-add-away) 16%, transparent);
      }
      .todo-list-heading,
      .todo-more,
      .todo-edit-done,
      .todo-clear,
      .day-panel-title {
        --todo-heading-ink: color-mix(
          in oklab,
          var(--calendar-card-todo-ring, var(--primary-color)) 45%,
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
      .todo-surface,
      .todo-panel,
      .todo-cal {
        --todo-overdue-ink: oklab(
          from color-mix(in oklab, var(--warning-color, #ffa600) 45%, var(--primary-text-color)) l
            calc(a * 2.2) calc(b * 2.2)
        );
        --todo-error-ink: oklab(
          from color-mix(in oklab, var(--error-color, #db4437) 45%, var(--primary-text-color)) l
            calc(a * 2.2) calc(b * 2.2)
        );
        --todo-chosen-ink: oklab(
          from color-mix(in oklab, var(--primary-color) 45%, var(--primary-text-color)) l
            calc(a * 2.2) calc(b * 2.2)
        );
      }
      /* A list whose color has almost no hue, white or black or a gray, is named in less of it, so
         its name still reads where the card is as light or as dark as the list (backlog item 756):
         the color goes into the mix at an opacity that falls with its chroma, which the mix weighs
         as a smaller share (27% for no hue at all), and the result is made opaque again. Any
         color with a hue keeps its 45%. A white list's name on a light card was 4.46:1, a black
         list's on a dark one 2.64:1. */
      .todo-list-heading,
      .todo-more,
      .todo-edit-done,
      .todo-clear,
      .day-panel-title {
        --todo-heading-ink: oklab(
          from
            color-mix(
              in oklab,
              oklch(
                  from var(--calendar-card-todo-ring, var(--primary-color)) l c h /
                    calc(alpha * clamp(0.45, c * 20, 1))
                )
                45%,
              var(--primary-text-color)
            )
            l calc(a * 2.2) calc(b * 2.2) / 1
        );
      }
    }

    /* Add's text from the primary's luminance, where contrast-color() is unknown: in XYZ, y is the
       relative luminance WCAG 2 reads, and 0.179 is where black and white hold the same contrast,
       so below it the text is white, written in XYZ as D65's white, and above it black. Behind
       content-visibility and round() as every relative color here, since the primary may be a
       color-mix() (#731, #742). */
    @supports (color: color(from red xyz-d65 x y z)) and (content-visibility: auto) and
      (width: round(1px, 1px)) {
      .todo-surface,
      .todo-panel,
      .todo-cal {
        --todo-add-contrast: color(
          from var(--primary-color) xyz-d65 calc(0.9505 * clamp(0, (0.179 - y) * 100000, 1))
            clamp(0, (0.179 - y) * 100000, 1) calc(1.089 * clamp(0, (0.179 - y) * 100000, 1))
        );
        --todo-add-away: color(
          from var(--todo-add-on) xyz-d65 calc(0.9505 * clamp(0, (0.179 - y) * 100000, 1))
            clamp(0, (0.179 - y) * 100000, 1) calc(1.089 * clamp(0, (0.179 - y) * 100000, 1))
        );
      }
    }

    @supports (color: contrast-color(red)) {
      .todo-surface,
      .todo-panel,
      .todo-cal {
        --todo-add-contrast: contrast-color(var(--primary-color));
        --todo-add-away: contrast-color(var(--todo-add-on));
      }
    }

    /* ===== The To-dos view (spec 7) ===== */

    .todo-view-surface {
      display: flex;
      flex: 1 1 auto;
      flex-direction: column;
      gap: 16px;
      min-block-size: 0;
    }

    .todo-view-surface.two-panes {
      flex-direction: row;
    }

    .todo-dock,
    .todo-view-surface.two-panes {
      position: relative;
    }

    /* The separator straddles the sidebar's own edge, which a pointer drags and the cursor alone
       marks. Its grip is the mouse's, 4px each side of the edge; where a finger may press, the
       strip takes 6px of the sidebar's empty padding and the whole gap, short of its rows and of
       the calendar's first column. */
    .todo-resize {
      --todo-resize-gap: 16px;
      --todo-resize-inside: 4px;
      --todo-resize-outside: 4px;
      position: absolute;
      inset-block: 0;
      inset-inline-start: calc(var(--todo-separator-offset) - var(--todo-resize-inside));
      inline-size: calc(var(--todo-resize-inside) + var(--todo-resize-outside));
      z-index: 2;
      outline: none;
      user-select: none;
      -webkit-user-select: none;
      -webkit-touch-callout: none;
      touch-action: pan-y;
    }

    ha-card:not(.column-view):not(.grid-view):not(.month-view):not(.year-view)
      > .todo-dock
      > .todo-resize {
      --todo-resize-gap: 8px;
    }

    @media (any-pointer: coarse) {
      .todo-resize {
        --todo-resize-inside: 6px;
        --todo-resize-outside: var(--todo-resize-gap);
      }
    }

    /* The edge while a finger holds it, taking the accent as the hold takes, and while it drags. */
    .todo-resize::before {
      content: '';
      position: absolute;
      inset-block: 6px;
      inset-inline-start: calc(var(--todo-resize-inside) - 1.5px);
      inline-size: 3px;
      border-radius: 2px;
      background: var(--primary-color);
      opacity: 0;
      pointer-events: none;
    }

    .todo-resize.holding::before {
      opacity: 1;
      transition: opacity 350ms linear 150ms;
    }

    /* Without the fade, the edge takes the accent once the hold has taken. */
    @media (prefers-reduced-motion: reduce) {
      .todo-resize.holding::before {
        opacity: 0;
        transition: none;
      }
    }

    .todo-resize.resizing::before {
      opacity: 1;
    }

    /* Capture hands the drag's cursor to the strip, so it keeps the grip's. */
    .todo-resize.resizing {
      cursor: col-resize;
    }

    /* The keyboard's ring marks the edge too, whatever the strip's size. */
    .todo-resize-grip {
      position: absolute;
      inset-block: 0;
      inset-inline-start: calc(var(--todo-resize-inside) - 4px);
      inline-size: 8px;
      cursor: col-resize;
    }

    .todo-resize:focus-visible:not(.pointer-focus) > .todo-resize-grip {
      outline: 2px solid var(--primary-text-color);
      outline-color: color-mix(in srgb, var(--primary-color), var(--primary-text-color));
      outline-offset: -2px;
    }

    .todo-resize-label {
      position: absolute;
      inset-block-start: 5.5rem;
      inset-inline-start: calc(100% + 8px);
      max-inline-size: 14rem;
      display: none;
      inline-size: max-content;
      padding: 4px 8px;
      border: 1px solid var(--divider-color, var(--secondary-text-color));
      border-radius: 6px;
      background: var(--ha-card-background, var(--card-background-color));
      color: var(--primary-text-color);
      font:
        12px/1.4 system-ui,
        sans-serif;
      pointer-events: none;
    }

    .todo-resize:focus-visible:not(.pointer-focus) > .todo-resize-label,
    .todo-resize.resizing > .todo-resize-label,
    .todo-resize[data-custom].inspect > .todo-resize-label {
      display: block;
    }

    .todo-resize-key-hint,
    .todo-resize-touch-hint,
    .todo-resize:focus-visible:not(.pointer-focus) .todo-resize-mouse-hint,
    .todo-resize.resizing .todo-resize-mouse-hint {
      display: none;
    }

    .todo-resize:focus-visible:not(.pointer-focus) .todo-resize-key-hint,
    .todo-resize.touch .todo-resize-touch-hint {
      display: inline;
    }

    .todo-resize-arrow {
      display: inline-block;
      transform: scaleX(var(--todo-resize-direction, 1));
    }

    /* The rail takes the sidebar's width, so the left column keeps it across a switch: the card
       writes the sidebar's own figure (--todo-rail-size), 29% of the card rather than of the view
       (backlog item 559), and the same rule stands in until it has. It is the sidebar's panel too.
       It scrolls on its own, and a scroll that reaches its end goes on to the page, as the card's
       events and the sidebar do (backlog item 541); in the overlay it stays in the rail, below. */
    .todo-rail {
      flex: none;
      display: flex;
      flex-direction: column;
      inline-size: var(--todo-rail-size, clamp(256px, 29%, 320px));
      box-sizing: border-box;
      overflow: hidden;
      border-radius: var(--ha-card-border-radius, 12px);
      background: var(--todo-tint);
    }

    /* Its rows scroll inside the panel, which stays whole where they fade (edge-fade.ts). */
    .todo-rail-scroll {
      flex: 1 1 auto;
      min-block-size: 0;
      box-sizing: border-box;
      overflow-x: hidden;
      overflow-y: auto;
      padding: 6px;
    }

    .todo-pane {
      flex: 1 1 auto;
      display: flex;
      flex-direction: column;
      min-inline-size: 0;
      min-block-size: 0;
    }

    /* The heading at the row's top, so its words sit where the month's do under the card's title,
       with the rail and without it: the title menu fills the row, a heading beside the rail does
       not. The vertical clip bounds both title-row pills' 44px ::before hit areas to the row's top
       and bottom so neither overhangs into the card's top padding, the header, or the pane body,
       while -8px inline keeps .todo-pane-heading.with-menu (-8px) unclipped in LTR and RTL;
       top-layer <dialog> menus escape clip-path. */
    .todo-pane-title {
      display: flex;
      align-items: flex-start;
      gap: 8px;
      flex: none;
      min-block-size: 44px;
      clip-path: inset(0 -8px);
    }

    /* The heading and sort button share one baseline so the sort label aligns with the list title
       text rather than the bottom of a picture beside it (backlog item 745). The row keeps
       align-items: flex-start so the heading stays at the top whenever the sort button is absent. */
    .todo-pane-title > .todo-pane-heading {
      align-self: baseline;
    }

    /* Same weight as Clear (500) on the inherited card font, keeping secondary-text gray. Its
       baseline comes from the label span and a zero-width ::after strut (for the narrow icon-only
       form), while align-items: center keeps the icon centered on the text. Reserving 44px inline
       keeps the narrow icon-only hit target inside the pane, while the ::before hit area expands
       vertically to 44px without pulling the pill down to the row's bottom. */
    .todo-pane-title .todo-sort {
      align-self: baseline;
      align-items: center;
      flex: 0 0 auto;
      justify-content: center;
      gap: 0;
      min-inline-size: 44px;
      min-block-size: 0;
      max-inline-size: 40%;
      margin-inline-start: auto;
      padding-block: 4px;
      padding-inline: 8px;
      color: var(--secondary-text-color);
      font-weight: 500;
      line-height: max(20px, 1.4em);
    }

    .todo-pane-title .todo-sort > span {
      align-self: baseline;
      min-inline-size: 0;
      margin-inline-start: 6px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .todo-pane-title .todo-sort::after {
      content: '\\200B';
      align-self: baseline;
      inline-size: 0;
      overflow: hidden;
    }

    /* A page's counts at the title row's end, before a list's Sort by, as the sidebar's rows draw
       them (DESIGN A30, A44), as close together as theirs: on the title's baseline, in Sort by's
       size, Sort by after them at the pill's own padding. */
    .todo-pane-title > .todo-counts {
      align-self: baseline;
      gap: 4px;
      font-size: inherit;
      line-height: max(20px, 1.4em);
    }

    .todo-pane-title > .todo-counts + .todo-sort {
      margin-inline-start: 0;
    }

    /* Expand both title-row pills (.todo-title-menu and .todo-sort) to a 44px vertical hit area
       while inheriting inset-inline: 0; .todo-pane-title clips any vertical overhang to the row. */
    .todo-pane-title .toolbar-month-button::before {
      inset-block: min(0px, calc(100% - 44px));
    }

    /* Drawn inside the pill, as the title menu's ring is, so it never crosses the row's edge. */
    .todo-pane-title .todo-sort:focus-visible {
      outline-offset: -2px;
    }

    /* In the month heading's type, which it stands in for: the title's size and color, the name
       bold as the month's is. Gaps in em, so they follow the title's size. */
    .todo-pane-heading {
      display: flex;
      align-items: baseline;
      gap: 0.3333em;
      min-inline-size: 0;
      margin: 0;
      color: var(--calendar-card-color-title, var(--primary-text-color));
      font-size: var(--calendar-card-font-size-title, var(--ha-card-header-font-size, 24px));
      font-weight: var(--ha-font-weight-normal, 400);
      letter-spacing: -0.012em;
      line-height: 1.2;
    }

    /* A list's "· Read only", a quieter size on the name's baseline: what the heading holds, not
       part of its name. Its counts stand at the row's end (.todo-counts). */
    .todo-pane-heading .todo-tag {
      font-size: 0.75em;
      letter-spacing: 0;
    }

    .todo-pane-heading:focus {
      outline: none;
    }

    /* Every other count beside a heading or a label reads smaller than it, in regular weight, as
       the pane's and the list headers' do (.todo-counts): the sidebar's Today segment and a list's
       Completed fold. An overdue count keeps its ink. */
    .todo-sb-segment > .todo-count,
    .todo-fold > .todo-count {
      font-size: 0.75em;
      font-weight: 400;
    }

    /* Drawn inside the heading, matching .todo-title-menu and .todo-sort, so it stays whole inside
       .todo-pane-title's vertical clip and never crosses the header above it. */
    .todo-pane-heading:focus-visible {
      outline: 2px solid var(--calendar-card-focus-ring-color);
      outline-offset: -2px;
    }

    .todo-pane-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: var(--ha-font-weight-bold, 700);
    }

    /* The title menu is the month's button (toolbar-month-button, toolbar-month-icon): its pill,
       hover, press, focus ring and touch target, and its caret right after the words. Its heading
       is pulled back by the pill's start padding, as the month's holder is, so the words stay where
       they are without the menu. On the heading rather than the button, whose max-width would
       otherwise cut its words by as much. */
    .todo-pane-heading.with-menu {
      margin-inline-start: -8px;
    }

    /* The keyboard's ring is drawn inside the pill, which is exactly the title's line tall: outside
       it, as the month's is, it crossed the title over it (backlog item 559). */
    .todo-pane-heading .todo-title-menu:focus-visible {
      outline-offset: -2px;
    }

    /* The name, a list's tag and the count on one baseline, spaced as the heading sets them. */
    .todo-title-words {
      display: flex;
      align-items: baseline;
      gap: 0.3333em;
      min-inline-size: 0;
    }

    /* The title menu takes the card's menu frame alone: its tiles and lists keep the padding and
       line height they were drawn with. */
    .layout-menu.todo-menu {
      padding: 6px;
      line-height: 1.4;
    }

    .todo-menu .todo-menu-choices {
      display: flex;
      flex-direction: column;
      min-block-size: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      gap: 4px;
      min-inline-size: 260px;
      padding: 8px;
    }

    .todo-pane-body {
      flex: 1 1 auto;
      min-block-size: 0;
      overflow-x: hidden;
      overflow-y: auto;
    }

    /* The overlay's page is dimmed behind it and stays where it is: a scroll that reaches the end
       of the rail or the pane there stays in it, as the overlay's Day List's does. */
    :host([in-overlay]) .todo-rail-scroll,
    :host([in-overlay]) .todo-pane-body {
      overscroll-behavior: contain;
    }

    .todo-notice,
    .todo-empty {
      margin: 0;
      padding: 12px 0;
      color: var(--secondary-text-color);
    }

    /* Tiles grow with their text and fall to one column where two would overflow. */
    .todo-tiles {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 8.5em), 1fr));
      gap: 8px;
    }

    .todo-tile {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      grid-template-areas:
        'disc count'
        'name name';
      align-items: center;
      gap: 6px 8px;
      min-block-size: 56px;
      padding: 8px var(--todo-edge);
      border: 0;
      border-radius: 12px;
      background: var(--calendar-card-toolbar-fill, rgba(127, 127, 127, 0.08));
      color: inherit;
      font: inherit;
      text-align: start;
      cursor: pointer;
    }

    .todo-tile-disc {
      position: relative;
      grid-area: disc;
      display: grid;
      place-items: center;
      inline-size: 28px;
      block-size: 28px;
      border-radius: 50%;
      background: var(--todo-disc);
      color: var(--text-primary-color, #fff);
    }

    /* Today's "has overdue" is a dot on its icon, as ◧ carries one, in the dot's ink (spec 17.1),
       so a "⊙ N" always counts overdue to-dos where it shows (backlog item 559). Ringed in the
       card's background, so it stands off the disc in any color. */
    .todo-tile-dot {
      position: absolute;
      inset-block-start: -1px;
      inset-inline-end: -1px;
      inline-size: 8px;
      block-size: 8px;
      border-radius: 50%;
      background: var(--calendar-card-todo-overdue, var(--todo-dot-ink));
      box-shadow: 0 0 0 2px var(--card-background-color, var(--ha-card-background, #fff));
    }

    /* Every count keeps the end edge. A count too wide for a narrow tile spills toward the disc,
       not past the edge. */
    .todo-tile-count {
      grid-area: count;
      display: flex;
      align-items: baseline;
      justify-content: flex-end;
      gap: 0.25em;
      font-size: 20px;
      font-weight: 600;
      white-space: nowrap;
    }

    /* A name longer than its tile, as Greek's Scheduled is, is hyphenated in its own language
       where the browser can, and broken where it cannot, rather than spilling past the edge. */
    .todo-tile-name {
      grid-area: name;
      font-weight: 500;
      hyphens: auto;
      overflow-wrap: anywhere;
    }

    /* A row of My Lists, 40px with 4px between, as the toolbar's menus set theirs, so a selected row
       and a hovered one beside it never touch (backlog item 544). Its list's name is a list's title
       on the one grid (backlog item 559): its mark on the rings' axis, its name in the list's ink,
       and its overdue badge and count at the end, as a header draws them. */
    .todo-rail-row {
      display: flex;
      align-items: center;
      inline-size: 100%;
      min-block-size: 40px;
      padding-inline: 0 var(--todo-edge);
      border: 0;
      border-radius: 10px;
      background: none;
      color: inherit;
      font: inherit;
      font-size: 16px;
      font-weight: 600;
      text-align: start;
      cursor: pointer;
    }

    /* The name hugs its words, so a left-to-right name stays beside its mark in a right-to-left
       card, where dir="auto" would set a growing box's words at its far end. */
    .todo-rail-row > .todo-list-name {
      flex: 0 1 auto;
    }

    .todo-rail-row > .todo-counts {
      padding-inline-start: 8px;
    }

    /*
      The rail stands in the sidebar's column and takes its density (backlog item 605): its list
      rows on the sidebar's grid, in its name size and the author's name color where set, 36px tall
      and 4px apart, as the toolbar's menus set theirs, so a selected row and a hovered one beside it
      never touch (backlog item 544);
      their counts in the secondary text's size; and its four tiles two by two. The title menu a
      narrow card opens draws the same rows and tiles at its own sizes, its choices a column 4px
      apart already.
    */
    .todo-rail {
      --todo-sb-name-size: 14px;
      --todo-sb-meta-size: max(11px, calc(var(--calendar-card-font-size-time, 12px) - 1px));
      --todo-axis: 18px;
      --todo-lead: 34px;
      --todo-edge: 10px;
      --todo-mark: 20px;
      --todo-mark-dot: 10px;
    }

    .todo-rail.density-compact {
      --todo-sb-name-size: 13.5px;
      --todo-sb-meta-size: max(11px, calc(var(--calendar-card-font-size-time, 12px) * 0.9));
      --todo-axis: 16px;
      --todo-lead: 32px;
      --todo-edge: 8px;
      --todo-mark: 18px;
    }

    /* Two tiles fill the rail, even with a classic scrollbar. The half-width minimum caps the
       grid at two columns; the 7.8em floor lets it fall to one if text zoom leaves no room for
       two. Equal rows and an explicit line height keep the tiles the same height in the card and
       its full-size overlay, which inherit different line heights. */
    .todo-rail .todo-tiles {
      grid-template-columns: repeat(
        auto-fit,
        minmax(min(100%, max(7.8em, calc((100% - 6px) / 2))), 1fr)
      );
      grid-auto-rows: 1fr;
      gap: 6px;
      font-size: 14px;
      line-height: 1.6;
    }

    .todo-rail .todo-tile {
      gap: 4px 6px;
      min-block-size: 52px;
      padding: 6px var(--todo-edge);
      border-radius: 10px;
    }

    .todo-rail .todo-tile-disc {
      inline-size: 24px;
      block-size: 24px;
    }

    .todo-rail .todo-tile-disc .todo-icon {
      inline-size: 16px;
      block-size: 16px;
    }

    .todo-rail .todo-tile-count {
      font-size: 18px;
    }

    .todo-rail .todo-tile-name {
      font-size: 13px;
    }

    .todo-rail .todo-rail-heading {
      min-block-size: 36px;
      margin-block-start: 6px;
      font-size: 13px;
    }

    .todo-rail .todo-rail-row {
      min-block-size: 36px;
      border-radius: 8px;
      font-size: var(--todo-sb-name-size);
    }

    .todo-rail .todo-rail-row > .todo-list-name.todo-list-heading {
      color: var(--todo-sb-name-color, var(--todo-heading-ink));
    }

    .todo-rail .todo-rail-row > .todo-counts {
      gap: 4px;
      padding-inline-start: 6px;
      font-size: var(--todo-sb-meta-size);
    }

    .todo-rail .todo-rail-row .todo-count,
    .todo-rail .todo-rail-row .todo-count-sep {
      color: var(--todo-sb-meta-color, var(--secondary-text-color));
    }

    .todo-rail .todo-rail-row + .todo-rail-row {
      margin-block-start: 4px;
    }

    /* A profile's group in My Lists (backlog item 821): its row and its fold control on one line,
       the control a 36px square at the end that turns its chevron down while the group is open,
       and its lists indented under it by the rings' axis. */
    .todo-rail-group {
      display: flex;
      align-items: stretch;
      gap: 2px;
    }

    .todo-rail-group > .todo-rail-row {
      flex: 1 1 auto;
      min-inline-size: 0;
    }

    .todo-rail-fold {
      display: inline-grid;
      flex: none;
      place-items: center;
      inline-size: 36px;
      min-block-size: 36px;
      padding: 0;
      border: 0;
      border-radius: 8px;
      background: none;
      color: var(--secondary-text-color);
      cursor: pointer;
    }

    .todo-rail-fold > .todo-chevron {
      margin: 0;
      transition: transform 150ms ease;
    }

    .todo-rail-fold[aria-expanded='true'] > .todo-chevron {
      transform: rotate(90deg);
    }

    .todo-rail-fold:focus-visible {
      outline: 2px solid var(--primary-color);
      outline-offset: -2px;
    }

    .todo-rail-children {
      display: flex;
      flex-direction: column;
      gap: 4px;
      margin-block-start: 4px;
      padding-inline-start: calc(var(--todo-axis, 18px) - 6px);
    }

    .todo-rail .todo-rail-children > .todo-rail-row + .todo-rail-row {
      margin-block-start: 0;
    }

    .todo-rail .todo-rail-group,
    .todo-rail .todo-rail-children + .todo-rail-row,
    .todo-rail .todo-rail-row + .todo-rail-group,
    .todo-rail .todo-rail-group + .todo-rail-row {
      margin-block-start: 4px;
    }

    /* The title menu's choices are a column 4px apart already. */
    .todo-menu-choices .todo-rail-group,
    .todo-menu-choices .todo-rail-children {
      margin-block-start: 0;
    }

    /* A folded group's row names the list shown, which it holds: "Anna · Work". */
    .todo-rail-holding {
      flex: 0 1 auto;
      overflow: hidden;
      min-inline-size: 0;
      margin-inline-start: 0.35em;
      color: var(--secondary-text-color);
      font-weight: 400;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    /* A list's pane under a grouped profile names the profile first: "Anna · Work". */
    .todo-pane-sep {
      margin-inline: 0.35em;
      color: var(--secondary-text-color);
    }

    .todo-pane-profile {
      flex: 0 1 auto;
    }

    .todo-tile:focus-visible,
    .todo-rail-row:focus-visible,
    .todo-body:focus-visible,
    .todo-press:focus-visible,
    .todo-route:focus-visible,
    .todo-button:focus-visible,
    .todo-add-to:focus-visible,
    .todo-sb-more:focus-visible,
    .todo-fold:focus-visible,
    .todo-more:focus-visible,
    .todo-grid-pill:focus-visible,
    .todo-grid-marker:focus-visible,
    .todo-grid-overdue:focus-visible,
    .todo-line:focus-visible,
    .todo-entry:focus-visible,
    .todo-mark-overdue:focus-visible {
      outline: 2px solid var(--calendar-card-focus-ring-color);
      outline-offset: -2px;
    }

    .todo-list-name {
      flex: 1 1 auto;
      min-inline-size: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .todo-list-heading,
    .todo-route .todo-list-name {
      color: var(--todo-heading-ink);
    }

    /* A count with a list still loading or failed is written "12+" on a right-to-left card too, where
       its + went to the other side. */
    .todo-count {
      direction: ltr;
      unicode-bidi: isolate;
    }

    .todo-count,
    .todo-count-sep,
    .todo-tag {
      color: var(--secondary-text-color);
      font-weight: 400;
    }

    .todo-badge,
    .todo-overdue-word {
      color: var(--calendar-card-todo-overdue, var(--todo-overdue-ink));
    }

    /*
      A list header's overdue badge and tag ("⊙ 2", "· Read only"), in the sidebar and on the
      board, keep their words together: beside a long list name they would otherwise shrink and
      break at their space, while the name, which ellipsizes, gives way.
    */
    .todo-route > .todo-badge,
    .todo-route > .todo-tag {
      flex: none;
      white-space: nowrap;
    }

    .todo-dot {
      flex: none;
      inline-size: 10px;
      block-size: 10px;
      border-radius: 50%;
      background: var(--calendar-card-todo-ring);
    }

    /* A dot keeps a rim of its own color mixed halfway to the text color, so a list as light or as
       dark as what it stands on, White or Yellow on a light card, Navy or Black on a dark one, still
       shows its dot (backlog item 756); on any other color the rim is a deeper shade of it. */
    @supports (color: color-mix(in oklab, red, blue)) {
      .todo-dot {
        box-shadow: inset 0 0 0 1px
          color-mix(in oklab, var(--calendar-card-todo-ring) 50%, var(--primary-text-color));
      }
    }

    /* A list's label (todos-loader.ts, todoListLabel): before a to-do's title, as a calendar's
       label leads an event's, drawn by the card's own label rules. A picture keeps the text's
       height, as a Month line's does: the rows, lines and markers around it are measured at it. */
    .todo-label {
      --calendar-card-label-image-size: 1em;
    }

    /* Centered on the title's text as an event's picture or icon is (backlog item 570): the card
       sets an event's title middle beside one, or centers both in a flex row, while a to-do's
       title stays on its baseline, so a picture's middle aligned with the baseline plus half an x,
       a pixel or two under the words in every surface. Made a centered row exactly one of the
       title's lines tall, set at the line's top, the label's picture centers on the line, which
       centers the words; the words, the ring and the row stay where they were. It holds no text,
       so WebKit's line clamp counts no line in it: a zero-width space giving it the title's
       baseline instead put a "…" after every clamped title in a narrow month's Day List. A label
       with words in it keeps its place on the baseline, as a row of words cannot wrap. */
    @supports (block-size: 1lh) {
      .todo-title > .todo-avatar-lead {
        display: inline-flex;
        align-items: center;
        block-size: 1lh;
        vertical-align: top;
        text-indent: 0;
      }

      .todo-title > .todo-label:has(> .label-image):not(:has(> .calendar-label)),
      .todo-title > .todo-label:has(> .label-icon):not(:has(> .calendar-label)) {
        display: inline-flex;
        align-items: center;
        block-size: 1lh;
        vertical-align: top;
        text-indent: 0;
      }
    }

    /* In a list's dot's place where the list is named, drawn as a lane's header draws its label:
       a picture round, an icon in the list's color. A lane's picture is ringed in its color, which
       tells lanes apart at a glance; beside a list's name, which is in that color, a ring only
       framed the face (backlog item 497). The mark's size wherever it is (backlog item 559): a
       picture and an icon fill it, the icon's own padding keeping it as large to the eye, and a
       label of several parts grows past it. */
    .todo-head-label {
      display: inline-flex;
      flex: none;
      align-items: center;
      justify-content: center;
      min-inline-size: var(--todo-mark);
      block-size: var(--todo-mark);
      color: var(--calendar-card-todo-ring);
    }

    .todo-head-label .todo-label {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      --calendar-card-label-image-size: var(--todo-mark);
    }

    .todo-head-label .label-image {
      inline-size: var(--todo-mark);
      block-size: var(--todo-mark);
      object-fit: cover;
      margin: 0;
      border-radius: 50%;
    }

    .todo-head-label .label-icon {
      --mdc-icon-size: var(--todo-mark);
      margin: 0;
    }

    .todo-head-label .calendar-label {
      margin: 0;
      font-size: calc(var(--todo-mark) * 0.8);
    }

    /* A list's profile's avatar fills the mark as its picture did (backlog item 821), its own
       label after it at a label's gap. */
    .todo-head-label > .ccp-avatar {
      --ccp-avatar-size: var(--todo-mark);
    }

    /* The avatar's own gap is for a label after it; alone, the mark's margins place the name. */
    .todo-head-label > .ccp-avatar:last-child {
      margin-inline-end: 0;
    }

    .todo-head-label > .ccp-avatar + .todo-label {
      margin-inline-start: 2px;
    }

    /* Where a list's name leads a line, a header's route, a rail row and a Completed group's
       heading: its mark centered on the rings' axis and its name on the titles' column, by the
       mark's margins (backlog item 559). The line starts at the rows' start and puts no gap of its
       own between the two. */
    .todo-route > .todo-head-label,
    .todo-rail-row > .todo-head-label,
    .todo-group-heading > .todo-head-label {
      margin-inline: calc(var(--todo-axis) - var(--todo-mark) / 2)
        calc(var(--todo-lead) - var(--todo-axis) - var(--todo-mark) / 2);
    }

    /* A profile's avatar where its name leads a line (backlog item 821): a grouped block's header in
       the sidebar, a group's row in the rail and its overview's title, on the rings' axis as a
       list's mark is, at the mark's size. */
    .todo-route > .todo-head-avatar,
    .todo-rail-row > .todo-head-avatar {
      --ccp-avatar-size: var(--todo-mark);
      margin-inline: calc(var(--todo-axis) - var(--todo-mark) / 2)
        calc(var(--todo-lead) - var(--todo-axis) - var(--todo-mark) / 2);
    }

    .todo-route > .todo-dot,
    .todo-rail-row > .todo-dot,
    .todo-group-heading > .todo-dot {
      inline-size: var(--todo-mark-dot);
      block-size: var(--todo-mark-dot);
      margin-inline: calc(var(--todo-axis) - var(--todo-mark-dot) / 2)
        calc(var(--todo-lead) - var(--todo-axis) - var(--todo-mark-dot) / 2);
    }

    /* A route with no mark, a section of the sidebar's Today mode, starts its word 12px in, where a
       static heading's does. */
    .todo-route > .todo-list-name:first-child {
      margin-inline-start: var(--todo-edge);
    }

    /* The name's tag and chevron keep their own spaces, as the route puts none between its parts. */
    .todo-route > .todo-tag {
      margin-inline-start: 0.3em;
    }

    .todo-route > .todo-chevron {
      margin-inline-start: 2px;
    }

    /* Beside a pill's or a marker's title, which gives way first; in a marker too narrow for both,
       the label is cut at the marker's end rather than drawn past it. */
    .todo-grid-label {
      display: inline-flex;
      flex: 0 1 auto;
      align-items: center;
      min-inline-size: 0;
      overflow: hidden;
    }

    .todo-grid-label ~ .todo-grid-title {
      flex-shrink: 1000;
    }

    /* Words that read against the card are cut at their own end: a Latin name in a right-to-left
       card lost its first letters. In their direction, their gap to the title is at their start. */
    .todo-grid-label > .todo-label[data-reads] {
      min-inline-size: 0;
      overflow: hidden;
    }

    .todo-grid-label > .todo-label[data-reads] > .calendar-label {
      margin-inline: 4px 0;
    }

    .todo-grid-label > .todo-label[data-reads='ltr'] {
      direction: ltr;
    }

    .todo-grid-label > .todo-label[data-reads='rtl'] {
      direction: rtl;
    }

    /* A timed to-do in the band, ahead of its label and title as a banner's start time is. */
    .todo-grid-time {
      flex: none;
      white-space: nowrap;
    }

    /* A picture or icon centered on the title's line, as an event's is on its title (backlog item
       601). The title stands on its baseline, so its line starts where a pill's or marker's content
       does, the baseline group's place; the label, centered on the content and setting its
       picture in a line of its own, put the picture's middle on the baseline plus half an x, up to
       2.7px under the words. Made a row exactly one of the title's lines tall, at that line's
       place, centering what it holds, the picture centers on the line, which centers the words;
       the words, the ring and the box stay where they were. A label with words in it keeps its
       place, as on a calendar day (the 1lh rule above). */
    @supports (block-size: 1lh) {
      .todo-grid-label:has(> .todo-label > .label-image):not(:has(.calendar-label)),
      .todo-grid-label:has(> .todo-label > .label-icon):not(:has(.calendar-label)),
      .todo-grid-label:has(> .ccp-avatar):not(:has(.calendar-label)),
      .todo-grid-label:has(> .todo-slot-stack):not(:has(.calendar-label)) {
        align-self: flex-start;
        block-size: 1lh;
      }

      .todo-grid-label > .todo-label:has(> .label-image):not(:has(> .calendar-label)),
      .todo-grid-label > .todo-label:has(> .label-icon):not(:has(> .calendar-label)) {
        display: inline-flex;
        align-items: center;
      }
    }

    /* In a pane's title, a list's mark is its own size (--todo-mark), centered on the title's line
       rather than set on its baseline, which sat it above the words (backlog item 500), and its
       name starts on the titles' column, as the rows' titles under it do (backlog item 559). The
       mark starts the line, so the dot, smaller, is centered in a mark's room. */
    .todo-pane-heading > .todo-head-label,
    .todo-title-words > .todo-head-label {
      align-self: center;
      margin-inline: 0 calc(var(--todo-lead) - var(--todo-mark) - 0.3333em);
    }

    /* A profile's avatar before its overview's name, or before a grouped list's (backlog item 821),
       at a list mark's size and place. */
    .todo-pane-heading > .todo-head-avatar,
    .todo-title-words > .todo-head-avatar {
      --ccp-avatar-size: var(--todo-mark);
      align-self: center;
      margin-inline: 0 calc(var(--todo-lead) - var(--todo-mark) - 0.3333em);
    }

    /* A grouped list's own mark after the profile's name sits beside it, not on the rings' axis,
       at a mark's size; its label sits close to its name, as on a tile's header on All. */
    .todo-pane-whose > .todo-dot,
    .todo-pane-own > .todo-dot {
      align-self: center;
      inline-size: var(--todo-mark-dot);
      block-size: var(--todo-mark-dot);
      margin-inline: 0 0.3333em;
    }

    .todo-pane-own > .todo-head-label {
      align-self: center;
    }

    /* A grouped list's names (DESIGN A25): the profile's, then the list's, on one line. The list's
       comes first in order, and the line runs backward and wraps, so where both do not fit the
       profile's name, its separator and the dot wrap onto a second line, which is clipped, and
       the list's label and name follow the avatar as a tile's header on All draws them; where the
       list's alone does not fit, its name is cut with an ellipsis. Clipped to the first line's
       height, which neither a name's line nor a mark exceeds. */
    .todo-pane-fit {
      display: flex;
      flex: 0 1 auto;
      flex-flow: row-reverse wrap;
      justify-content: flex-end;
      align-items: baseline;
      column-gap: 0.3333em;
      row-gap: 0;
      min-inline-size: 0;
      max-block-size: max(1.2em, var(--todo-mark));
      overflow: hidden;
      overflow: clip;
    }

    .todo-pane-own,
    .todo-pane-whose {
      display: flex;
      align-items: baseline;
      gap: 0.3333em;
      min-inline-size: 0;
    }

    .todo-pane-own {
      flex: 0 1 auto;
      order: -1;
    }

    .todo-pane-whose {
      flex: none;
    }

    .todo-pane-heading > .todo-dot,
    .todo-title-words > .todo-dot {
      align-self: center;
      inline-size: var(--todo-mark-dot);
      block-size: var(--todo-mark-dot);
      margin-inline: calc((var(--todo-mark) - var(--todo-mark-dot)) / 2)
        calc(var(--todo-lead) - (var(--todo-mark) + var(--todo-mark-dot)) / 2 - 0.3333em);
    }

    /* Where rows of several lists meet, in the To-dos view's Today and Scheduled and the sidebar's
       Today mode, a row's list's label leads the line under its title, beside the list's name,
       so every title starts on the titles' column (backlog item 559): a picture round, an icon in
       the list's color, at 14px, centered on the line as a title's label is on its own. Where the
       row names its list in a source (backlog item 821), the label leads that source alike, and a
       tile's title (backlog item 912). */
    .todo-meta > .todo-label,
    .todo-source > .todo-label,
    .todo-sb-tile > .todo-label {
      display: inline-flex;
      align-items: center;
      margin-inline-end: 4px;
      color: var(--calendar-card-todo-ring);
      vertical-align: middle;
      --calendar-card-label-image-size: 14px;
    }

    /* In a source, the label sits one space from the list's name, as "💼 Work" would in text: the
       source's own gap is that space, so the label adds none of its own. */
    .todo-source > .todo-label {
      margin-inline-end: 0;
    }

    @supports (block-size: 1lh) {
      .todo-meta > .todo-label,
      .todo-source > .todo-label {
        block-size: 1lh;
        vertical-align: top;
      }
    }

    .todo-meta > .todo-label .label-image,
    .todo-source > .todo-label .label-image,
    .todo-sb-tile > .todo-label .label-image {
      inline-size: 14px;
      block-size: 14px;
      margin: 0;
      border-radius: 50%;
      object-fit: cover;
    }

    .todo-meta > .todo-label .label-icon,
    .todo-source > .todo-label .label-icon,
    .todo-sb-tile > .todo-label .label-icon {
      --mdc-icon-size: 14px;
      margin: 0;
    }

    .todo-meta > .todo-label .calendar-label,
    .todo-source > .todo-label .calendar-label,
    .todo-sb-tile > .todo-label .calendar-label {
      margin: 0;
    }

    /* Its parts keep the 4px each kind of label holds at its end, as an event's do, and the pill's
       gap after it is taken back, so its title starts where an event's starts after the same
       label (backlog item 679). */
    .todo-grid-label {
      margin-inline-end: -0.3em;
    }

    .todo-icon {
      flex: none;
      inline-size: 20px;
      block-size: 20px;
      fill: currentColor;
    }

    .todo-chevron:dir(rtl) {
      transform: scaleX(-1);
    }

    /* ===== Rows (spec 6.7, 16): the ring in a 44px check cell, then the details button ===== */

    .todo-rows {
      display: flex;
      flex-direction: column;
    }

    /* A row is its check cell and its text, on one baseline (Rings Beside Words, below). Its text
       fills the row's height and centers its lines in it, so the cell follows the first line
       wherever that falls; what follows the text, as its (i), takes a column of its own. A read-only
       row is one button, which holds both. */
    .todo-row {
      position: relative;
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      grid-auto-columns: auto;
      grid-auto-flow: column;
      align-items: baseline;
      min-block-size: 44px;
      border-radius: 10px;
    }

    /* The row's own minimum, a length, rather than 100% of it: WebKit placed a body whose height
       was a percentage of its grid area on the row's baseline before resolving that height, so a
       one-line row's centered title sat 10px above the row's middle and out of its top edge. */
    .todo-row > .todo-body,
    .todo-row > .todo-text {
      grid-column: 2;
      min-block-size: inherit;
    }

    .todo-row > .todo-text {
      justify-content: center;
    }

    .todo-row > .todo-body-whole {
      grid-column: 1 / -1;
    }

    .todo-body.todo-body-whole {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr);
      align-content: center;
    }

    .todo-body-whole > .todo-check,
    .todo-body-whole > .todo-text {
      align-self: baseline;
    }

    /* In the sidebar and the To-dos view a row answers the pointer and the keyboard as a List view
       event does (backlog item 499): washed while its details button is under a real pointer or
       pressed, and ringed while the keyboard is on it, the whole row in the event's own values
       (todo-styles.ts). The ring's cell checks the to-do off rather than opening it, and washes
       nothing. A quick add that failed is a button the width of the row, which puts its words back
       in the field, and answers the same. Without :has the details button washes alone and keeps
       its own ring; with it the row takes both, and the button's wash gives way, so none doubles. */
    @media (hover: hover) {
      .todo-row > .todo-body:hover,
      .todo-view-surface button.todo-row.todo-failed:hover {
        background-color: var(--todo-row-wash-hover);
      }
    }

    .todo-row > .todo-body:active,
    .todo-view-surface button.todo-row.todo-failed:active {
      background-color: var(--todo-row-wash-pressed);
    }

    .todo-view-surface button.todo-row.todo-failed:focus-visible {
      outline: var(--todo-row-focus-ring);
      outline-offset: -2px;
    }

    @supports selector(:has(*)) {
      /* A row's faces open it as its body does, so the row stays washed while they are under the
         pointer or pressed (DESIGN A30); only its (i) answers on its own. */
      @media (hover: hover) {
        .todo-row:has(> .todo-body:hover),
        .todo-row:has(> .todo-faces-hold:hover) {
          background-color: var(--todo-row-wash-hover);
        }
      }

      .todo-row:has(> .todo-body:active),
      .todo-row:has(> .todo-faces-hold:active) {
        background-color: var(--todo-row-wash-pressed);
      }

      .todo-row > .todo-body:hover,
      .todo-row > .todo-body:active {
        background-color: transparent;
      }

      .todo-sb .todo-row > .todo-body:focus-visible,
      .todo-view-surface .todo-row > .todo-body:focus-visible,
      .todo-view-surface .todo-row > .todo-body > .todo-press:focus-visible,
      .todo-peek .todo-row > .todo-body:focus-visible {
        outline: none;
      }

      .todo-sb .todo-row:has(> .todo-body:focus-visible),
      .todo-view-surface .todo-row:has(> .todo-body:focus-visible),
      .todo-view-surface .todo-row:has(> .todo-body > .todo-press:focus-visible),
      .todo-peek .todo-row:has(> .todo-body:focus-visible) {
        outline: var(--todo-row-focus-ring);
        outline-offset: -2px;
      }

      /* A link in its notes answers for itself, so the row stays as it is under it. */
      .todo-row:has(> .todo-body .event-link:hover),
      .todo-row:has(> .todo-body .event-link:active) {
        background-color: transparent;
      }
    }

    /* ===== Rings Beside Words (backlog item 512) =====
       Every to-do ring that stands beside text is centered on the middle of that text's capitals,
       by one rule: the ring stands on the text's baseline and is lowered by half its size less
       half the cap height, so its center sits half a cap height above the baseline, whatever the
       font, size, line height or number of lines. Centering the two boxes on each other put a
       ring between a two-line row's lines, and below or above a title whose line height was not
       the ring's. A ring in a check cell is set in a line of the cell, which shares the text's
       baseline (vertical-align, lowered by the same amount); a ring beside its words in a line of
       boxes is a box on their baseline, its bottom edge taken as its own (moved down by the same
       amount). Its size is --todo-ring-size, set by its cell or itself, and it is drawn in its
       text's font: an input ring inherits it rather than the browser's control font, which made
       it 16.7px in Chromium and 13.75px in WebKit (backlog item 510). The cap unit's stand-in is
       0.35em, written apart, behind @supports: a value holding var() is not checked until it is
       used, so an engine without the unit would take the cap form and lose both. A Columns row too
       narrow for its check cell draws its ring before its title, by the second form. */
    .todo-check > .todo-ring {
      display: inline-block;
      vertical-align: calc(0.35em - var(--todo-ring-size, 1.25em) / 2);
    }

    .todo-line-ring,
    .todo-cell .todo-body::before {
      align-self: baseline;
      position: relative;
      inset-block-start: calc(var(--todo-ring-size, 1.25em) / 2 - 0.35em);
    }

    @supports (height: 1cap) {
      .todo-check > .todo-ring {
        vertical-align: calc(0.5cap - var(--todo-ring-size, 1.25em) / 2);
      }

      .todo-line-ring,
      .todo-cell .todo-body::before {
        inset-block-start: calc(var(--todo-ring-size, 1.25em) / 2 - 0.5cap);
      }
    }

    /* The words a ring stands beside, and a check cell beside a field, on one baseline. */
    .todo-cell .todo-body > .todo-text,
    .todo-add-row > .todo-check,
    .todo-add-field,
    .todo-line > .month-line-title,
    .todo-grid-pill > .todo-grid-title,
    .todo-grid-marker > .todo-grid-title {
      align-self: baseline;
    }

    /* A wide month's line is set in the day's font and its title in the events'; its ring is drawn
       in the title's, at about the size it had in the day's. */
    .todo-line > .todo-line-ring {
      --todo-ring-size: 1.1em;
      font-size: var(--calendar-card-font-size-event);
    }

    /* Its priority's marks in the title's font too, as its label is: in the day's, they stood a
       third taller than the title, and every later line of their week sat 4.8px lower (backlog
       item 874). */
    .todo-line > .todo-priority {
      font-size: var(--calendar-card-font-size-event);
    }

    /* The ring is lowered by a relative shift, which leaves its whole height above the baseline in
       the line's layout: every to-do line came out 1.5 to 2.2px taller than the pitch the month
       plans its lines by, so a week of them overflowed its cell and cut the last ring. A margin
       over it of the same amount takes that much from the box the line is sized from, which then
       stops where the ring is drawn, still inside the title's own line box. */
    .todo-line > .todo-line-ring {
      margin-block-start: calc(0.35em - var(--todo-ring-size, 1.25em) / 2);
    }

    @supports (height: 1cap) {
      .todo-line > .todo-line-ring {
        margin-block-start: calc(0.5cap - var(--todo-ring-size, 1.25em) / 2);
      }
    }

    /* The check cell is one line in the title's font, as wide as its target, so the row keeps its
       text's height. Its target is as tall as the row (at least 24px, spec 4.1), drawn over it from
       the row's top to its end and from the row's start, where the cell stands, as wide as the
       cell, so two rows' targets never overlap and none reaches the title. */
    .todo-check {
      --todo-ring-size: 1.25em;
      display: block;
      inline-size: 44px;
      font-size: var(--calendar-card-font-size-event, inherit);
      text-align: center;
    }

    label.todo-check::before {
      content: '';
      position: absolute;
      inset-block: 0;
      inset-inline-start: 0;
      inline-size: inherit;
    }

    /* The whole cell checks its box, not the ring alone (spec 4.1). */
    label.todo-check {
      cursor: pointer;
    }

    /* In the To-dos view, a to-do's text starts 4px closer to its ring, about as far from it as a
       reminders list sets its titles (backlog item 498): the cell gives up 4px at its end, and
       keeps the ring where it was with as much at its start. Still a 40px target. The sidebar sets
       its cell by its density, and the List and Columns days size their own, to an event row's
       rhythm. */
    .todo-view-surface {
      --todo-check-slot: 36px;
      --todo-check-inset: 4px;
      --todo-row-ring-size: 1.25em;
    }

    .todo-view-surface .todo-check {
      inline-size: var(--todo-check-slot);
      padding-inline-start: var(--todo-check-inset);
    }

    .todo-cell,
    .todo-view-surface,
    .todo-sb {
      --todo-ring-clearance: max(
        0px,
        (var(--todo-row-ring-size) - var(--todo-check-slot)) / 2 + 4px,
        var(--todo-row-ring-size) - var(--todo-check-slot) + 4px
      );
      --todo-ring-overflow: max(0px, var(--todo-row-ring-size) - var(--todo-check-slot));
    }

    /* A ring wider than its slot overflows toward the title from the slot's start. The check
       target reaches its far edge, and details start there, so every visible part of the ring
       checks the item and the first point past it opens details. */
    .todo-cell .todo-row > label.todo-check::before,
    .todo-view-surface .todo-row > label.todo-check::before,
    .todo-sb .todo-row > label.todo-check::before {
      inline-size: max(
        var(--todo-check-slot),
        var(--todo-check-inset, 0px) + var(--todo-row-ring-size)
      );
    }

    .todo-view-surface .todo-add-row > span.todo-check,
    .todo-sb .todo-add-row > span.todo-check {
      padding-inline-end: var(--todo-ring-clearance);
    }

    /* Keep the check box and the row's baseline intact. The margin is outside the check target,
       and the details button's hit area extends back over it from the ring's edge. */
    .todo-cell .todo-row .todo-check,
    .todo-view-surface .todo-body-whole > .todo-check,
    .todo-sb .todo-row .todo-check {
      margin-inline-end: var(--todo-ring-clearance);
    }

    .todo-sb .todo-add-row > span.todo-check {
      margin-inline-end: 0;
    }

    .todo-cell .todo-row > .todo-body:not(.todo-body-whole)::after,
    .todo-sb .todo-row > .todo-body:not(.todo-body-whole)::after {
      content: '';
      position: absolute;
      inset-block: 0;
      inset-inline-start: calc(
        var(--todo-check-inset, 0px) + var(--todo-check-slot) + var(--todo-ring-overflow)
      );
      font-size: var(--todo-check-font, var(--calendar-card-font-size-event, inherit));
      inline-size: calc(var(--todo-ring-clearance) - var(--todo-ring-overflow));
    }

    /* Chromium does not hit-test the masked details button outside its box, so the button starts
       at the ring's edge, and the title takes the rest of the clearance inside it, in the title's
       font and on the row's check side. */
    .todo-view-surface .todo-row > label.todo-check {
      margin-inline-end: var(--todo-ring-overflow);
    }

    .todo-view-surface .todo-row > label.todo-check + .todo-body .todo-title {
      margin-inline-start: calc(var(--todo-ring-clearance) - var(--todo-ring-overflow));
    }

    .todo-view-surface .todo-row:dir(ltr) > label.todo-check + .todo-body .todo-title:dir(rtl),
    .todo-view-surface .todo-row:dir(rtl) > label.todo-check + .todo-body .todo-title:dir(ltr) {
      margin-inline-start: 0;
      margin-inline-end: calc(var(--todo-ring-clearance) - var(--todo-ring-overflow));
    }

    .todo-ring {
      position: relative;
      box-sizing: border-box;
      display: block;
      inline-size: var(--todo-ring-size, 1.25em);
      block-size: var(--todo-ring-size, 1.25em);
      margin: 0;
      font-size: inherit;
      border: 2px solid var(--calendar-card-todo-ring, var(--primary-color));
      border-radius: 50%;
      background: transparent;
      appearance: none;
      -webkit-appearance: none;
    }

    /* The ring gives a little under a press (backlog item 459). */
    input.todo-ring {
      cursor: pointer;
      transition: transform 120ms ease;
    }

    input.todo-ring:active {
      transform: scale(0.88);
    }

    /* The check is laid over the ring rather than in it, so the ring holds nothing to take a baseline
       from and stands on its bottom edge (Rings Beside Words). Checked, it pops: it grows from 40%
       to a touch past full size and settles, over 280 ms on a light overshoot, about 6% past full;
       unchecked, it shrinks back in 120 ms (backlog item 459). */
    .todo-ring::before {
      content: '';
      position: absolute;
      inset: 0;
      margin: auto;
      inline-size: 0.6em;
      block-size: 0.6em;
      clip-path: var(--todo-check-shape);
      background: var(--calendar-card-todo-ring, var(--primary-color));
      opacity: 0;
      transform: scale(0.4);
      transition:
        opacity 120ms ease,
        transform 120ms ease;
    }

    input.todo-ring:checked::before,
    .todo-ring.done::before {
      opacity: 1;
      transform: scale(1);
      transition:
        opacity 80ms ease,
        transform 280ms cubic-bezier(0.34, 1.56, 0.64, 1);
    }

    input.todo-ring:focus-visible {
      outline: 2px solid var(--calendar-card-focus-ring-color);
      outline-offset: 2px;
    }

    /* A scrolling List's dates stand over what passes under them, down to the line before the
       first lane, and a ring keeps 1.5px from that line at the least: its focus outline stays
       within that, rather than under the dates' ground. */
    .lane-matrix-scrolls input.todo-ring:focus-visible {
      outline-width: 1.5px;
      outline-offset: 0;
    }

    input.todo-ring[aria-disabled='true'] {
      cursor: default;
    }

    .todo-ring.thin {
      --todo-ring-size: 16px;
      border-width: 1px;
    }

    /* A ring on a panel's glass (the Day Panel's rows, a to-do's Completed row) stands on the glass
       as it shows over the card, solid inside and for 2px around (backlog item 513). The glass lets
       through whatever is under it, the card's text, a filled event or another panel, and nothing
       a ring's color does holds 3:1 against all of that; against this backing it holds as it does on
       the card. Layered as the glass is: the cell's tint where the ring is in a cell, the glass,
       a sheet's dim, the theme's card background, and Canvas under a translucent one. Over a plain
       card the backing is the color around it already. */
    dialog.light,
    dialog.dark {
      --todo-ring-dim: transparent;
      --todo-ring-ground: var(--ha-card-background, var(--card-background-color, Canvas));
    }

    dialog.sheet.light,
    dialog.sheet.dark {
      --todo-ring-dim: rgba(0, 0, 0, 0.25);
    }

    dialog.light .cell,
    dialog.dark .cell {
      --todo-ring-tint: var(--cell);
    }

    @media (hover: hover) {
      dialog.light .cell:hover,
      dialog.dark .cell:hover {
        --todo-ring-tint: var(--cell-hover);
      }
    }

    dialog.light .todo-ring,
    dialog.dark .todo-ring {
      background:
        linear-gradient(var(--todo-ring-tint, transparent) 0 0),
        linear-gradient(var(--pop-bg) 0 0),
        linear-gradient(var(--todo-ring-dim) 0 0),
        linear-gradient(var(--todo-ring-ground) 0 0) Canvas;
      box-shadow:
        0 0 0 2px var(--todo-ring-tint, transparent),
        0 0 0 2px var(--pop-bg),
        0 0 0 2px var(--todo-ring-dim),
        0 0 0 2px var(--todo-ring-ground),
        0 0 0 2px Canvas;
    }

    .todo-ring.dotted {
      border-style: dotted;
    }

    .todo-ring.pending {
      opacity: 0.4;
    }

    /* ===== One hover for every checkbox (backlog items 731 and 732) =====
       Every ring a press checks off answers the pointer in a disc behind the ring, in its list's
       color: 18% of it hovered, 32% pressed (24% and 34% in a dark theme, darkStrengths), raw rather
       than mixed toward the text color, so it reads as the list's even on its row's own wash. The
       disc grows in from 65% as it fades in, over the 120 ms a sidebar heading's + takes, and
       without growing under reduced motion. A check is drawn only once the to-do is checked, so a
       hovered ring never looks done. The disc is a quarter of the ring past it, 24px around a row's
       ring, and less past a dense ring: inside a Grid pill, and cut at the top and bottom by a wide
       month's line, which is barely taller than its ring. Its targets are the three a press checks
       off through: a row's check cell, a details' Done row, and a dense line's ring under a mouse
       (ring.ts). A read-only to-do draws no input, and a check-off on its way is aria-disabled, so
       neither answers. Outside the card, where no list's color is set, the card's accent, else the
       popover's. The ring isolates, so the disc stands on the ground under the ring rather than
       behind its row's fill. */
    input.todo-ring,
    .todo-line-ring {
      isolation: isolate;
    }

    input.todo-ring::after,
    .todo-line-ring::after {
      content: '';
      position: absolute;
      inset: calc(var(--todo-ring-size, 1.25em) * -0.26);
      z-index: -1;
      border-radius: 50%;
      background: transparent;
      pointer-events: none;
      transform: scale(0.65);
      transition:
        background-color 120ms ease,
        transform 120ms ease;
    }

    .todo-line-ring::after {
      inset: calc(var(--todo-ring-size, 1.25em) * -0.18);
    }

    @media (hover: hover) {
      label.todo-check:hover > input.todo-ring:not([aria-disabled='true'])::after,
      .todo-checkable[data-ring-hover] > .todo-line-ring::after {
        background: color-mix(
          in srgb,
          var(--calendar-card-todo-ring, var(--ha-ripple-hover-color, var(--accent)))
            var(--calendar-card-disc-hover-share, 18%),
          transparent
        );
        transform: none;
      }
    }

    label.todo-check:active > input.todo-ring:not([aria-disabled='true'])::after,
    .todo-checkable[data-ring-hover]:active > .todo-line-ring::after {
      background: color-mix(
        in srgb,
        var(--calendar-card-todo-ring, var(--ha-ripple-hover-color, var(--accent)))
          var(--calendar-card-disc-pressed-share, 32%),
        transparent
      );
      transform: none;
    }

    @supports not (color: color-mix(in srgb, red, blue)) {
      @media (hover: hover) {
        label.todo-check:hover > input.todo-ring:not([aria-disabled='true'])::after,
        .todo-checkable[data-ring-hover] > .todo-line-ring::after {
          background: rgba(128, 128, 128, 0.16);
        }
      }

      label.todo-check:active > input.todo-ring:not([aria-disabled='true'])::after,
      .todo-checkable[data-ring-hover]:active > .todo-line-ring::after {
        background: rgba(128, 128, 128, 0.28);
      }
    }

    @media (prefers-reduced-motion: reduce) {
      input.todo-ring::after,
      .todo-line-ring::after {
        transform: none;
      }
    }

    .todo-body {
      display: flex;
      flex: 1 1 auto;
      align-items: center;
      min-inline-size: 0;
      min-block-size: 44px;
      padding-block: 4px;
      padding-inline: 0 8px;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: start;
      cursor: pointer;
    }

    .todo-text {
      display: flex;
      flex-direction: column;
      min-inline-size: 0;
    }

    /* A row whose notes hold a web address (backlog item 1026, row.ts): its body is a box, laid out
       as the button every other row's is, and its button fills it under the text, which a press
       goes through to the box. No word of it is selected, as none in a button is. */
    div.todo-body {
      position: relative;
      box-sizing: border-box;
      -webkit-user-select: none;
      user-select: none;
    }

    .todo-press {
      position: absolute;
      inset: 0;
      padding: 0;
      border: 0;
      background: none;
      cursor: pointer;
    }

    .todo-press ~ * {
      position: relative;
    }

    /* Cut notes stay where they are: a box that hides what runs over still scrolls to a link the
       pointer drags or the keyboard reaches, and stayed scrolled. Browsers without clip keep hidden. */
    div.todo-body .todo-notes,
    div.todo-body .todo-note-line {
      overflow: clip;
    }

    /* WebKit draws an address that ends cut notes at the end of the last line, after its shortened
       words, though the text is only as wide as its longest line, so the address ran out of it.
       Such notes have the row's whole width there. Only they do: elsewhere a press beside short
       words is the row's, not theirs. */
    @supports (font: -apple-system-body) {
      div.todo-body > .todo-text:has(> .todo-notes-more) {
        flex-grow: 1;
      }
    }

    /* A link the keyboard is on shows whole, though its lines were cut (as an event's does). */
    .todo-notes:has(> .event-link:focus-visible) {
      -webkit-line-clamp: none;
      line-clamp: none;
    }

    /* Its ring stands out past its words, and past the box where they begin or end it. */
    .todo-notes:has(.event-link:focus-visible),
    .todo-note-line:has(> .event-link:focus-visible) {
      overflow: visible;
    }

    /* The mask that fades the body beside the (i) hides what stands out of it, so the body starts
       before the ring does. No word moves. */
    div.todo-body:has(.event-link:focus-visible) {
      margin-inline-start: -3px;
      padding-inline-start: 3px;
    }

    .todo-note-line:has(> .event-link:focus-visible) {
      white-space: normal;
      overflow-wrap: anywhere;
    }

    /* The link's own menu, which a finger held on it opens as on any link; the row's hold is its
       body's alone (Dragging, below). */
    .todo-body .event-link {
      -webkit-touch-callout: default;
    }

    .todo-title {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: var(--calendar-card-font-size-event, inherit);
    }

    /* A row's title and the list it comes from, on one line, where a profile's block in the
       sidebar's Lists mode shares one queue among its lists (backlog item 821): the source right
       after the title, in the size and ink of the line under the title; where the line runs out,
       its name is cut short faster than the title. Rows where the smart groups gather lists name
       theirs under the title instead, in the line under it. */
    .todo-title-line {
      display: flex;
      align-items: baseline;
      column-gap: 6px;
      min-inline-size: 0;
    }

    .todo-title-line > .todo-title {
      flex: 0 1 auto;
      min-inline-size: 0;
    }

    .todo-source {
      display: inline-flex;
      flex: 0 3 auto;
      align-items: center;
      gap: 3px;
      min-inline-size: 0;
      font-size: var(--calendar-card-font-size-time, 0.85em);
      color: var(--secondary-text-color);
      white-space: nowrap;
    }

    /* The title's line aligns the source by its baseline, and a flex box takes its baseline from
       its first item: an avatar's bottom edge where one leads, which lifted the source about 3px
       above the title. A zero-width space in the source's own font gives it the baseline of its
       text, whatever leads it, a name hidden where the row is narrow included; the name sits on
       that baseline, and the avatar and the label center on the line it makes. The margin takes
       back the gap after it. */
    .todo-source::before {
      content: '\\200B';
      align-self: baseline;
      margin-inline-end: -3px;
    }

    .todo-source-name {
      overflow: hidden;
      align-self: baseline;
      min-inline-size: 0;
      text-overflow: ellipsis;
    }

    .todo-source > .ccp-avatar {
      --ccp-avatar-size: 1.15em;
    }

    /* On the title's line a source never gives way below what it can still say (DESIGN A26): its
       label, and about four characters of a longer name, cut with an ellipsis; a name of four or
       fewer keeps all of it, and the title gives way first. The longer name may break anywhere,
       one line drawn, so that much is all it asks of the line. */
    .todo-title-line > .todo-source {
      min-inline-size: auto;
    }

    .todo-title-line > .todo-source > .todo-source-keep {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 1;
      min-inline-size: var(--todo-source-keep, 3.2em);
      white-space: normal;
      word-break: break-all;
    }

    .todo-meta,
    .todo-line-status {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-size: var(--calendar-card-font-size-time, 0.85em);
      color: var(--secondary-text-color);
    }

    /* A source under a title follows the due after a middle dot, all on the due's baseline, a
       space either side of the dot. Where the line runs short, the list's name alone gives way,
       cut with an ellipsis; the due keeps its width unless it is wider than the line itself. The
       source takes the line's size, which it would otherwise shrink a second time. */
    .todo-meta.todo-meta-sourced {
      display: flex;
      align-items: baseline;
      column-gap: 0.25em;
    }

    .todo-meta-due {
      overflow: hidden;
      flex: none;
      max-inline-size: 100%;
      text-overflow: ellipsis;
    }

    .todo-meta-dot {
      flex: none;
    }

    .todo-meta.todo-meta-sourced > .todo-source {
      font-size: inherit;
      line-height: inherit;
    }

    /* A to-do's notes under its title (backlog item 720), before the line under it: the meta
       line's size and ink, the writer's own line breaks kept, eight lines at most, the eighth
       ending in an ellipsis where they run on. A word or an address too long for the row breaks
       rather than widening it. */
    /* On All's list cards, a line or two, each cut to one line (backlog item 755). */
    .todo-notes.todo-note-lines {
      display: block;
      -webkit-line-clamp: none;
      line-clamp: none;
    }

    .todo-note-line {
      display: block;
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }

    .todo-notes {
      display: -webkit-box;
      overflow: hidden;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 8;
      line-clamp: 8;
      font-size: var(--calendar-card-font-size-time, 0.85em);
      color: var(--secondary-text-color);
      white-space: pre-line;
      overflow-wrap: anywhere;
    }

    .todo-line-status,
    .todo-error,
    .todo-danger {
      color: var(--todo-error-ink);
    }

    /* An edit on its way, which has not failed (backlog item 755). */
    .todo-line-status.todo-line-quiet {
      color: var(--secondary-text-color);
    }

    /* A row's title takes the completed ink over the ring's pop, and leaves it as fast. */
    .todo-row .todo-title {
      transition: color 200ms ease;
    }

    /* Done reads in the completed ink, dimmed, never struck through (decision A33): the title in
       the done ink, its avatar and faces as a hidden chip's face, and its ring and check half its
       owner's color, half the secondary gray, so it still says whose it was. The mix is taken on
       the row, where its ring color is set, and paints the ring's border and check; the hover
       disc keeps the owner's color, and the system's colors replace both (forced-colors, below). */
    .todo-completed .todo-title {
      color: var(--calendar-card-todo-completed-ink, var(--todo-done-ink));
    }

    .todo-completed {
      --todo-done-ring: color-mix(
        in srgb,
        var(--calendar-card-todo-ring, var(--primary-color)) 50%,
        var(--secondary-text-color)
      );
    }

    @supports not (color: color-mix(in srgb, red, blue)) {
      .todo-completed {
        --todo-done-ring: var(--calendar-card-todo-ring, var(--primary-color));
      }
    }

    .todo-completed .todo-ring,
    .todo-completed .todo-line-ring {
      border-color: var(--todo-done-ring);
    }

    .todo-completed input.todo-ring::before,
    .todo-completed .todo-ring.done::before,
    .todo-completed .todo-line-ring.done::before {
      background: var(--todo-done-ring);
    }

    .todo-completed .ccp-avatar,
    .todo-completed .todo-face,
    .todo-completed .todo-slot-stack,
    .todo-completed .todo-faces-stack {
      filter: grayscale(1);
      opacity: 0.6;
    }

    /* A stack fades as one, so its faces don't show through each other. */
    .todo-completed .todo-slot-stack > .ccp-avatar,
    .todo-completed .todo-faces-stack > .todo-face {
      filter: none;
      opacity: 1;
    }

    .todo-busy {
      opacity: 0.6;
    }

    .todo-group {
      display: flex;
      flex-direction: column;
    }

    /* A static heading, a group's and the rail's My Lists, in one style that starts where a
       ring's edge is, 44px tall as a header is (backlog item 559). */
    .todo-group-heading,
    .todo-rail-heading {
      display: flex;
      align-items: center;
      min-block-size: 44px;
      margin: 0;
      padding-inline-start: var(--todo-edge);
      color: var(--secondary-text-color);
      font-size: 14px;
      font-weight: 600;
    }

    .todo-rail-heading {
      margin-block-start: 8px;
    }

    /* A near day's date beside its name, in quieter type: "Today  Dec 5" (backlog item 720). */
    .todo-group-date {
      margin-inline-start: 0.5em;
      font-weight: 400;
    }

    /* A day's small heading inside a longer section, Later This Month's, a month's or a year's:
       the group heading's start and ink, smaller, and as tall as a line. */
    .todo-day-heading {
      margin: 0;
      padding-block: 4px 0;
      padding-inline-start: var(--todo-edge);
      color: var(--secondary-text-color);
      font-size: 13px;
      font-weight: 600;
    }

    .todo-day + .todo-day {
      margin-block-start: 4px;
    }

    /* Completed, by date, as Reminders draws it (DESIGN A31): a section's heading larger than the
       days under it, a rule above each section after the first and a thinner one above each day
       after a section's first, none between a heading and its first day. A rule starts where the
       headings do and runs to the pane's end. A section's heading is in the text's own color, a
       day's in the quieter gray. */
    .todo-done-group > .todo-group-heading {
      min-block-size: 0;
      padding-block: 12px 4px;
      color: var(--primary-text-color);
      font-size: 17px;
    }

    .todo-done-group > .todo-group-heading + .todo-day > .todo-day-heading {
      padding-block-start: 0;
    }

    /* Borders, which forced colors draw in the text's color, as they would not a background. */
    .todo-done-group + .todo-done-group::before,
    .todo-done-group .todo-day + .todo-day::before {
      content: '';
      display: block;
      margin-inline-start: var(--todo-edge);
      border-block-start: 1px solid var(--divider-color, rgba(0, 0, 0, 0.12));
    }

    .todo-done-group + .todo-done-group::before {
      border-block-start-width: 2px;
    }

    .todo-done-group .todo-day + .todo-day::before {
      margin-block-end: 4px;
    }

    /* "Wed Dec 9": the weekday bold, the date regular. */
    .todo-day-weekday {
      font-weight: 400;
    }

    .todo-weekday {
      font-weight: 600;
    }

    .todo-group + .todo-group,
    .todo-today-column + .todo-today-column {
      margin-block-start: 8px;
    }

    /* A Completed group's heading is its list's name: a list's title on the one grid, in its ink,
       cut short with an ellipsis, its mark on the name's line. */
    .todo-group-heading.todo-list-heading {
      display: block;
      flex: 1 1 auto;
      overflow: hidden;
      padding-inline-start: 0;
      color: var(--todo-heading-ink);
      font-size: 16px;
      line-height: var(--todo-mark);
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .todo-group-heading.todo-list-heading > .todo-head-label,
    .todo-group-heading.todo-list-heading > .todo-dot {
      display: inline-flex;
      vertical-align: top;
    }

    .todo-group-heading.todo-list-heading > .todo-dot {
      margin-block-start: calc((var(--todo-mark) - var(--todo-mark-dot)) / 2);
    }

    /* ===== Today in sections (spec 7.4, backlog item 546) ===== */

    /* One column; from a pane about 960 px wide, Overdue and Any Time share the first column and
       each period has one, the columns sharing the width. A browser without container queries
       keeps one column. */
    .todo-today {
      container: todo-today / inline-size;
    }

    .todo-today-columns,
    .todo-today-column {
      display: flex;
      flex-direction: column;
      min-inline-size: 0;
    }

    .todo-overdue-heading {
      color: var(--calendar-card-todo-overdue, var(--todo-overdue-ink));
    }

    @container todo-today (width >= 60rem) {
      .todo-today-columns {
        display: grid;
        grid-auto-flow: column;
        grid-auto-columns: minmax(0, 1fr);
        align-items: start;
        column-gap: 24px;
      }

      .todo-today-column + .todo-today-column {
        margin-block-start: 0;
      }

      /* A title takes two lines in a column rather than ending at its width. */
      .todo-today .todo-row .todo-title {
        display: -webkit-box;
        -webkit-box-orient: vertical;
        -webkit-line-clamp: 2;
        white-space: normal;
        overflow-wrap: anywhere;
      }
    }

    /* "+N more" on a list's page and on a board's card: a link, washed under the pointer as the
       rows above it are, with their corners (backlog item 542). */
    .todo-more {
      display: flex;
      align-items: center;
      gap: 4px;
      min-block-size: 44px;
      padding-inline: 12px;
      border: 0;
      border-radius: 10px;
      background: none;
      color: var(--todo-heading-ink);
      font: inherit;
      font-weight: 500;
      cursor: pointer;
    }

    /* Overdue's own "Show N more overdue" and "Show less" in the overdue ink, as the section's heading
       above it, so its words and its wash say the same color (backlog item 756). */
    .todo-overdue-toggle {
      color: var(--calendar-card-todo-overdue, var(--todo-overdue-ink));
    }

    /* ===== All: the board (spec 7.5, backlog item 545) ===== */

    /* Until the board is measured, as many 280px columns as fit and no empty one; once measured,
       the view writes its own count (board-plan.ts), every list in one row where each tile keeps
       240px on a card of fixed height. */
    .todo-board {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(min(100%, 280px), 1fr));
      gap: 12px;
    }

    /* The probe tile is a tile's box, so the header and rows it holds measure as a tile's do. */
    .todo-board-card,
    .todo-board-probe {
      display: flex;
      flex-direction: column;
      min-inline-size: 0;
      padding: 0 8px 4px;
      border-radius: 12px;
      background: var(--todo-tint);
    }

    /* What the board is measured by: laid out after it, drawn nowhere and taking no room. */
    .todo-board-probes {
      block-size: 0;
      overflow: hidden;
      visibility: hidden;
      pointer-events: none;
    }

    .todo-card-head {
      display: flex;
      align-items: center;
      min-block-size: 44px;
    }

    .todo-card-heading {
      display: flex;
      flex: 1 1 auto;
      min-inline-size: 0;
      margin: 0;
      font-size: 16px;
      font-weight: 600;
    }

    .todo-route {
      display: flex;
      flex: 1 1 auto;
      align-items: center;
      min-inline-size: 0;
      min-block-size: 44px;
      padding-inline: 0 8px;
      border: 0;
      border-radius: 10px;
      background: none;
      color: inherit;
      font: inherit;
      text-align: start;
      cursor: pointer;
    }

    .todo-add-to {
      flex: none;
      display: grid;
      place-items: center;
      inline-size: 44px;
      block-size: 44px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      color: inherit;
      cursor: pointer;
    }

    /* ===== A list (spec 7.6) ===== */

    /* The add row (spec 7.6, backlog items 502 and 543): the to-do rows' columns, its check cell
       and title on their first line's baseline (Rings Beside Words), so its ring, title, notes
       and buttons start where every row's do. Open, its title's line holds the draft's (i) at its
       end, and the notes and the buttons' line run under the title, tinted as one block and
       outlined: in the primary color while focus is inside it, quieter once focus left a draft. */
    .todo-add-row {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto auto;
      align-items: baseline;
      border-radius: 12px;
    }

    /* An open row, adding or editing, is a soft shade with no border (backlog item 755): it
       marks where the row ends on a list with no lines between its rows. A focus ring is drawn on
       each control a key reaches, never around the row. */
    .todo-add-row.open {
      margin-block-end: 6px;
      background: var(--todo-editor-shade);
    }

    /* The notes sit right under the title, as they do at rest: the title gives up the room under
       its first line, and the ring and the (i), which keep their 44 px, reach into the notes'. */
    .todo-add-row.open.has-notes > .todo-add-field {
      padding-block-end: 0;
    }

    .todo-add-row.open.has-notes > .todo-check,
    .todo-add-row.open.has-notes > .todo-faces-hold,
    .todo-add-row.open.has-notes > .todo-add-info {
      margin-block-end: -12px;
    }

    /* A to-do's row open for editing: the ring its own checkbox, and on a touch screen Done at the
       end of the date line, which the date and time buttons wrap before. */
    .todo-edit-row {
      /* Its check's target reaches from top to bottom of the row, as a closed row's does: placed
         by the card instead, it lay over the toolbar and checked the to-do off there. */
      position: relative;
      margin-block: 2px 8px;
    }

    .todo-edit-row > .todo-add-controls {
      flex-wrap: nowrap;
      align-items: flex-start;
    }

    .todo-edit-row > .todo-add-controls > .todo-add-pickers > .todo-meta {
      align-self: center;
    }

    .todo-add-row > .todo-check {
      grid-column: 1;
      grid-row: 1;
    }

    /* Last in the Tab order, as it hands the draft on, and drawn at the title's end. */
    .todo-add-row > .todo-add-info {
      grid-column: -2;
      grid-row: 1;
      align-self: start;
    }

    /* Whom the row holds, before its (i), as a closed row draws them at its end (backlog item
       847): centered on the title's first line, in a column that takes no room while empty, the
       same gap before the (i) as a closed row's, so the faces stay put when a row opens. */
    .todo-add-row > .todo-faces-hold {
      grid-column: 3;
      grid-row: 1;
      align-self: start;
      display: inline-flex;
      align-items: center;
      block-size: 44px;
      margin-inline: 4px 8px;
    }

    /* A tile's rows draw their faces against the (i), as its open add row does. */
    .todo-board-card .todo-add-row > .todo-faces-hold {
      margin-inline-end: 0;
    }

    /* The title and the notes wrap and grow with their words, then scroll; nothing to drag, and
       no line under either. A title's first line is centered in the row's 44 px. */
    .todo-add-field,
    .todo-add-notes {
      box-sizing: border-box;
      display: block;
      inline-size: 100%;
      min-inline-size: 0;
      margin: 0;
      padding-inline: 0;
      border: 0;
      border-radius: 0;
      background: none;
      color: inherit;
      font: inherit;
      resize: none;
      overflow-y: auto;
      field-sizing: content;
    }

    /* In the rows' title size on every device (backlog item 599): Home Assistant's viewport says
       user-scalable=no, which keeps WebKit on iOS from zooming into a field under 16 px as it takes
       focus, so the field need not be drawn larger than the rows to stop it. */
    .todo-add-field {
      grid-column: 2 / -1;
      grid-row: 1;
      max-block-size: 12em;
      padding-block: max(6px, calc((44px - 1.4em) / 2));
      font-size: var(--calendar-card-font-size-event, inherit);
      line-height: 1.4;
    }

    .todo-add-row.open > .todo-add-field {
      grid-column: 2;
    }

    .todo-add-notes {
      grid-column: 2 / -1;
      max-block-size: 8lh;
      padding-block: 0 8px;
      padding-inline-end: 12px;
      font-size: var(--calendar-card-font-size-time, 0.9em);
      line-height: 1.45;
      color: color-mix(in srgb, var(--primary-text-color) 68%, var(--secondary-text-color));
    }

    .todo-add-field::placeholder,
    .todo-add-notes::placeholder {
      color: var(--secondary-text-color);
      opacity: 1;
    }

    .todo-add-field:focus-visible,
    .todo-add-notes:focus-visible {
      outline: none;
    }

    /* The date and time buttons at the line's start, Cancel and Add at its end; on a narrow card
       the two pairs wrap apart, each kept together. */
    .todo-add-controls {
      grid-column: 2 / -1;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 6px;
      padding-block: 4px 10px;
      padding-inline-end: 10px;
    }

    /* The pill bar (backlog item 847): one line that never wraps, scrolled sideways where its
       pills do not fit, with no scrollbar drawn. The side that has more pills past it fades out
       (rendering/edge-fade.ts), and a pill a key reaches stops clear of the fade. It
       takes what room the line leaves Cancel and Add, down to a few pills' worth, below which they
       wrap under it. Its padding, taken back by its margin, keeps the pills' focus rings and a
       finger's reach inside the box the scrolling clips to. */
    .todo-add-pickers {
      display: flex;
      flex: 1 1 0%;
      flex-wrap: nowrap;
      align-items: center;
      gap: var(--todo-pills-gap);
      min-inline-size: min(100%, 9em);
      margin: -4px;
      padding: 4px;
      overflow-x: auto;
      overflow-y: hidden;
      overscroll-behavior-inline: contain;
      --todo-pills-gap: 6px;
      --todo-pill-end: 4px;
      scrollbar-width: none;
    }

    .todo-add-pickers::-webkit-scrollbar {
      display: none;
    }

    .todo-add-pickers > * {
      flex: none;
    }

    .todo-add-actions {
      display: inline-flex;
      flex: none;
      align-items: center;
      gap: 6px;
      margin-inline-start: auto;
    }

    /* A pill (backlog item 847): its icon and its words, in the notes' size, in the toolbar's
       gray; a chosen value in the selected fill and the chosen ink. One with nothing chosen but
       Add Date is its icon alone, round. Its native field, while a menu's last row has one open,
       takes its place in its shape. */
    .todo-picker {
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 4px;
      min-block-size: 28px;
      padding-inline: 8px 10px;
      border: 1px solid transparent;
      border-radius: 14px;
      background: var(--calendar-card-toolbar-fill, rgba(127, 127, 127, 0.12));
      color: inherit;
      font: inherit;
      font-size: var(--calendar-card-font-size-time, 0.9em);
      font-weight: var(--ha-font-weight-medium, 500);
      line-height: 1.2;
      white-space: nowrap;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
    }

    input.todo-picker {
      padding-inline: 10px;
      color-scheme: inherit;
    }

    .todo-picker-bare {
      min-inline-size: 28px;
      padding-inline: 6px;
    }

    /* An assignee's face stands in for the icon, nearer the pill's rounded end; long names are
       cut, so a key can bring the whole pill into view, and read in full in its name. */
    .todo-picker-people {
      padding-inline-start: 4px;
    }

    .todo-picker-people .todo-picker-words {
      max-inline-size: 10em;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .todo-picker .todo-faces {
      --todo-face: 1.45em;
    }

    /* A set pill's × (DESIGN A29), as Reminders' pills end: drawn at the pill's end in its own
       ink, with a button of its own laid over it, which takes its press and answers the pointer on
       a circle of the ×'s room. Every pill ends alike, its end padding the bar's one value
       (--todo-pill-end), which the × buttons read too: a pill of faces ends as far past its × as a
       date does, with the same padding at its end as at its start, and its faces' box holds
       nothing but its circles, so its last face sits as far from the × as a date's last letter
       does. The button follows the pill in the bar and is pulled back over the pill's end by the
       bar's gap, the pill's border and end padding and its own size, then gives the end back, so
       the next pill keeps its place. The pill keeps its own wash and ring meanwhile. */
    .todo-picker.todo-picker-clears {
      padding-inline-end: var(--todo-pill-end);
    }

    .todo-picker > .todo-pill-x {
      flex: none;
      inline-size: 16px;
      block-size: 16px;
      margin-inline: 2px;
      fill: currentColor;
    }

    .todo-pill-clear {
      position: relative;
      z-index: 1;
      flex: none;
      inline-size: 20px;
      block-size: 20px;
      margin-block: 0;
      margin-inline: calc(-1 * (var(--todo-pills-gap) + 1px + var(--todo-pill-end) + 20px))
        calc(1px + var(--todo-pill-end));
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
    }

    .todo-pill-clear:focus-visible {
      outline: 2px solid var(--calendar-card-focus-ring-color);
      outline-offset: 0;
    }

    /* A priority's marks in its pill take the pill's ink, as its icon would. */
    .todo-picker > .todo-priority {
      margin-inline-end: 0;
      color: inherit;
    }

    /* A time field with nothing whole in it, which WebKit fills with a time in a gray it derives
       from the text color: on the toolbar's see-through fill that gray is the text
       color itself, so the field is drawn in the secondary text color until its value is whole, as
       the row's placeholders are. */
    input.todo-picker.todo-blank {
      color: var(--secondary-text-color);
    }

    .todo-picker .todo-icon {
      flex: none;
      inline-size: 1.2em;
      block-size: 1.2em;
      color: var(--secondary-text-color);
    }

    .todo-picker.is-set {
      background: var(--todo-selected);
      color: var(--todo-chosen-ink);
    }

    .todo-picker.is-set .todo-icon,
    .todo-picker.is-error .todo-icon,
    .todo-picker.todo-overdue .todo-icon {
      color: inherit;
    }

    .todo-picker.todo-overdue {
      color: var(--calendar-card-todo-overdue, var(--todo-overdue-ink));
    }

    .todo-picker.is-error {
      border-color: var(--todo-error-ink);
      color: var(--todo-error-ink);
    }

    .todo-picker[aria-expanded='true'] {
      box-shadow: inset 0 0 0 1.5px var(--primary-color);
    }

    .todo-add-required {
      font-size: var(--calendar-card-font-size-time, 0.85em);
      color: var(--secondary-text-color);
      white-space: nowrap;
    }

    .todo-add-required.todo-error {
      color: var(--todo-error-ink);
    }

    .todo-add-dot {
      flex: none;
      inline-size: 10px;
      block-size: 10px;
      border-radius: 50%;
    }

    .todo-add-choice .todo-add-dot {
      margin: 5px;
    }

    .todo-add-list .todo-picker-words {
      max-inline-size: 12em;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    span.todo-add-list {
      padding-inline-end: 12px;
      cursor: default;
    }

    .todo-add-choice[aria-disabled='true'] {
      color: var(--secondary-text-color);
      cursor: default;
    }

    .todo-add-stale {
      font-size: var(--calendar-card-font-size-time, 0.85em);
    }

    /* Cancel in words alone; Add filled in the theme's primary color, its text black or white,
       whichever reads better on it, grayed with no fill to give while the title is empty. */
    .todo-add-cancel,
    .todo-add-send {
      box-sizing: border-box;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      min-block-size: 36px;
      padding-inline: 12px;
      border: 0;
      border-radius: 18px;
      background: none;
      color: var(--todo-cancel-ink);
      font: inherit;
      font-size: var(--ha-font-size-m, 14px);
      font-weight: var(--ha-font-weight-medium, 500);
      line-height: 1.2;
      white-space: nowrap;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
    }

    .todo-add-send {
      padding-inline: 16px;
      background: var(--primary-color);
      color: var(--todo-add-on);
    }

    /* Add answers the pointer and a press with the color away from its text over its fill, so the
       text keeps its contrast. */
    @media (hover: hover) {
      .todo-add-send:not([disabled]):hover {
        background-image: linear-gradient(var(--todo-add-hover), var(--todo-add-hover));
      }
    }

    .todo-add-send:not([disabled]):active {
      background-image: linear-gradient(var(--todo-add-press), var(--todo-add-press));
    }

    .todo-add-send[disabled] {
      background: var(--calendar-card-toolbar-fill, rgba(127, 127, 127, 0.12));
      color: var(--secondary-text-color);
      cursor: default;
    }

    .todo-picker:focus-visible,
    .todo-add-cancel:focus-visible,
    .todo-add-send:focus-visible {
      outline: 2px solid var(--calendar-card-focus-ring-color);
      outline-offset: 2px;
    }

    .todo-add-info .todo-icon,
    .todo-info .todo-icon {
      color: var(--calendar-card-todo-ring, var(--primary-color));
    }

    /* A finger needs 44 px (spec 4.1): Cancel and Add are drawn that tall, and a pill reaches
       that far past its drawn edge, inside the pill bar's padding. */
    @media (pointer: coarse) {
      .todo-add-cancel,
      .todo-add-send {
        min-block-size: 44px;
        border-radius: 22px;
      }

      .todo-picker {
        position: relative;
        min-block-size: 36px;
        border-radius: 18px;
      }

      .todo-picker-bare {
        min-inline-size: 38px;
      }

      .todo-picker::after {
        content: '';
        position: absolute;
        inset: -4px -3px;
      }

      /* The × reaches the pill's height and a little past it, as the pill does. */
      .todo-pill-clear::after {
        content: '';
        position: absolute;
        inset-block: -12px;
        inset-inline: -4px;
      }
    }

    /* The date and time menus: the card's own menu, each row the chosen one's check in a column of
       its own ahead of everything (the card's menus, styles.ts), its icon, its word, and what it
       means at its end in the secondary ink. The date's icon writes the day of the month in a
       calendar. */
    .todo-add-menu {
      min-inline-size: 240px;
    }

    .todo-add-choice .todo-icon {
      inline-size: 20px;
      block-size: 20px;
      color: var(--secondary-text-color);
    }

    .todo-add-choice.selected .todo-icon {
      color: inherit;
    }

    /* A priority's marks and a profile's face lead a menu row in the icons' column. */
    .todo-add-marks {
      flex: none;
      inline-size: 22px;
      text-align: center;
    }

    .todo-add-marks > .todo-priority {
      margin-inline-end: 0;
    }

    .todo-add-day text {
      font-size: 9px;
      font-weight: 700;
      fill: currentColor;
    }

    .todo-add-clock circle,
    .todo-add-clock path {
      fill: none;
      stroke: currentColor;
      stroke-width: 1.8;
      stroke-linecap: round;
    }

    .todo-add-hint {
      flex: none;
      font-size: var(--ha-font-size-s, 12px);
      font-weight: var(--ha-font-weight-normal, 400);
      color: var(--secondary-text-color);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .todo-add-mark {
      order: -1;
      flex: none;
      display: grid;
      place-items: center;
      inline-size: 18px;
      block-size: 18px;
    }

    .todo-add-sep {
      display: block;
      block-size: 1px;
      margin: 4px 8px;
      background: var(--divider-color, rgba(127, 127, 127, 0.3));
    }

    /* The draft's (i) and a row's: a 44 px round button, its icon in the primary color. */
    .todo-add-info,
    .todo-info {
      flex: none;
      display: grid;
      place-items: center;
      inline-size: 44px;
      block-size: 44px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: none;
      color: inherit;
      cursor: pointer;
    }

    /* A row's (i) is for a pointer that hovers. It shows while the row is hovered, holds focus, or
       has its details open, and keeps its room otherwise, so nothing moves under the pointer.
       Without hover the row's press is the way in, and the (i) is not drawn. */
    .todo-row > .todo-info {
      display: none;
      align-self: center;
    }

    @media (hover: hover) {
      .todo-row > .todo-info {
        display: grid;
        visibility: hidden;
      }
      .todo-row:hover > .todo-info,
      .todo-row:focus-within > .todo-info,
      .todo-row > .todo-info[aria-expanded='true'] {
        visibility: visible;
      }
    }

    /* A row's (i) and a draft's answer the pointer and a press on a circle barely larger than the
       icon, 24px, the circle a list header's + draws, while the whole button stays the target and
       paints nothing (backlog items 846, 848): the wash and the ring are drawn on ::before. */
    .todo-add-info,
    .todo-info {
      position: relative;
      isolation: isolate;
      -webkit-tap-highlight-color: transparent;
    }

    .todo-add-info::before,
    .todo-info::before {
      content: '';
      position: absolute;
      inset: calc(50% - 12px);
      z-index: -1;
      border-radius: 50%;
      background: transparent;
    }

    .todo-add-info:focus-visible,
    .todo-info:focus-visible {
      outline: none;
    }

    .todo-add-info:focus-visible::before,
    .todo-info:focus-visible::before {
      outline: 2px solid var(--calendar-card-focus-ring-color);
      outline-offset: 2px;
    }

    /* On All's list cards the count ends the header's line, as far from the tile's end as the
       mark starts from its start (DESIGN A30): a list adds in its tile's add row, so no + stands
       after it (backlog item 848). A row of the view keeps no column for its (i) (DESIGN A35): its
       faces stand at its end, 8px in. The faces' own box, which opens the row, runs the row's
       height and on to its edge, so a press beside them still lands. Where no hover draws the (i),
       as on a touch screen, that is all; a row opening for editing draws its (i) after its faces.
       These name the view rather than ask whether a row has an (i) (:has), which every hover over
       a row would ask again: only the view's rows draw one. */
    .todo-card-head .todo-counts {
      margin-inline-end: calc(var(--todo-axis) - var(--todo-mark) / 2);
    }

    /* A tile's open add row draws its (i) in the same column, and whom the draft is for before it
       (backlog item 848); so does every open row of the view, on a touch screen too. */
    .todo-board-card .todo-add-row > .todo-add-info,
    .todo-view-surface .todo-add-row > .todo-add-info {
      inline-size: 36px;
    }

    .todo-view-surface .todo-add-row > .todo-faces-hold {
      margin-inline-end: 0;
    }

    .todo-view-surface .todo-row > .todo-faces-hold {
      margin-inline-end: 0;
      padding-inline-end: 8px;
    }

    /* A pointer that hovers but is not fine, forced colors (whose outline under the pointer a
       fade would cut), or a browser without :dir() or :has(): the (i) keeps a column 36px wide
       after the faces, as before A35. */
    @media (hover: hover) {
      .todo-view-surface .todo-row > .todo-info {
        inline-size: 36px;
      }

      .todo-view-surface .todo-row > .todo-faces-hold {
        padding-inline-end: 0;
      }
    }

    /* A fine pointer that hovers (DESIGN A35): the row keeps no column for its (i). Hovered, its
       faces slide 28px inward, to where the (i)'s column would have put them, and the (i) fades in
       over the row's end; leaving, both go back. Only a transform and an opacity move, and only
       their values: the faces carry a transform and the text a mask at rest too, so a hover lays
       out nothing (taking either away at rest costs a layout per row hovered). None of this
       reaches a touch screen, which never hovers.
       The faces' box stays where it is and only the faces in it move, so a press where the
       pointer came to rest on a face still opens the row; a pointer that came onto the faces from
       outside the row holds the (i) out of reach until it moves (row.ts › holdInfo). The text's
       end fades where the faces or the (i) come over it. A title or notes reading against the row
       start that far in, so it is their tail, never their first word, that fades. */
    @supports selector(:dir(ltr)) and selector(:has(*)) {
      @media (hover: hover) and (pointer: fine) and (forced-colors: none) {
        .todo-view-surface .todo-row > .todo-faces-hold {
          padding-inline-end: 8px;
        }

        /* Hidden once faded out, so it is no control at rest to assistive technology either. */
        .todo-view-surface .todo-row > .todo-info {
          position: absolute;
          inset-block: 0;
          inset-inline-end: 0;
          margin-block: auto;
          visibility: hidden;
          opacity: 0;
          pointer-events: none;
          transition:
            opacity 160ms linear,
            visibility 0s linear 160ms;
        }

        /* Where the (i) stands on its title's line beside the faces (DESIGN A47, and the faces'
           own rule below), it is a grid item rather than laid over the row, as a box laid over it
           shares no baseline: in a column of its own after the faces, which its margin keeps at
           no width, so the row still keeps no room for it. Its target is placed from the row, at
           its end, as before. */
        @supports (grid-template-rows: subgrid) and (not (-moz-appearance: none)) {
          .todo-view-surface .todo-row > .todo-info {
            position: static;
            margin-block: calc(-12px - 0.5ex) calc(12px + 0.5ex);
            margin-inline-start: -36px;
          }

          @supports (height: 1cap) {
            .todo-view-surface .todo-row > .todo-info {
              margin-block: calc(-12px - 0.5cap) calc(12px + 0.5cap);
            }
          }
        }

        .todo-view-surface .todo-row > .todo-faces-hold > .todo-faces {
          transform: translateX(0);
          transition: transform 160ms cubic-bezier(0.2, 0, 0, 1);
        }

        /* The body's end fades where the slid faces come over it, or on a row without faces the
           (i)'s circle, with 4px to spare and over 12px more: slid, the faces start 24px before
           the body's end, the circle 30px. The body, not its text, which is only as wide as its
           words. At rest the mask's clear part lies beyond the body's end; hovered, it moves over
           it. The body's own wash is the row's here (:has), so the mask never fades a wash. */
        .todo-view-surface .todo-row {
          --todo-fade-end: 40px;
        }

        .todo-view-surface .todo-row:not(.todo-faced) {
          --todo-fade-end: 46px;
        }

        .todo-view-surface .todo-row > .todo-body {
          --todo-fade: linear-gradient(
            to left,
            transparent calc(var(--todo-fade-end) - 12px),
            #000 var(--todo-fade-end)
          );
          -webkit-mask: var(--todo-fade) no-repeat left top / calc(100% + var(--todo-fade-end)) 100%;
          mask: var(--todo-fade) no-repeat left top / calc(100% + var(--todo-fade-end)) 100%;
        }

        /* Where the (i) and the faces stand on the title's line (Rings Beside Words), only that
           line fades: a second layer keeps what lies below it, the notes above all, whole. It
           starts where the line ends, which is followed while the (i) is drawn (title-line.ts), and
           without that at the body's end, so all of it fades. The title can't
           carry the mask itself: it ends with the row's longest words, wherever that is, and
           nothing in the stylesheet says how far that is from the body's end. */
        @supports (grid-template-rows: subgrid) and (not (-moz-appearance: none)) {
          .todo-view-surface .todo-row > .todo-body {
            --todo-below: linear-gradient(
              transparent var(--todo-fade-until, 100%),
              #000 var(--todo-fade-until, 100%)
            );
            -webkit-mask:
              var(--todo-fade) no-repeat left top / calc(100% + var(--todo-fade-end)) 100%,
              var(--todo-below) no-repeat left top / 100% 100%;
            mask:
              var(--todo-fade) no-repeat left top / calc(100% + var(--todo-fade-end)) 100%,
              var(--todo-below) no-repeat left top / 100% 100%;
          }
        }

        .todo-view-surface .todo-row:dir(rtl) > .todo-body {
          --todo-fade: linear-gradient(
            to right,
            transparent calc(var(--todo-fade-end) - 12px),
            #000 var(--todo-fade-end)
          );
          -webkit-mask-position: right top;
          mask-position: right top;
        }

        .todo-view-surface .todo-row:hover > .todo-info,
        .todo-view-surface .todo-row:focus-within > .todo-info {
          visibility: visible;
          opacity: 1;
          pointer-events: auto;
          transition-delay: 0s;
        }

        .todo-view-surface .todo-row[data-info-held] > .todo-info {
          pointer-events: none;
        }

        /* Where the (i) stands on its title's line, its target takes these states in its place:
           the button's own line can reach above the row (Rings Beside Words, the faces' rule
           below). */
        @supports (grid-template-rows: subgrid) and (not (-moz-appearance: none)) {
          .todo-view-surface .todo-row:hover > .todo-info,
          .todo-view-surface .todo-row:focus-within > .todo-info,
          .todo-view-surface .todo-row > .todo-info::after,
          .todo-view-surface .todo-row[data-info-held] > .todo-info::after {
            pointer-events: none;
          }

          .todo-view-surface .todo-row:hover:not([data-info-held]) > .todo-info::after,
          .todo-view-surface .todo-row:focus-within:not([data-info-held]) > .todo-info::after {
            pointer-events: auto;
          }
        }

        .todo-view-surface .todo-row:hover > .todo-faces-hold > .todo-faces,
        .todo-view-surface .todo-row:focus-within > .todo-faces-hold > .todo-faces {
          transform: translateX(-28px);
        }

        .todo-view-surface .todo-row:dir(rtl):hover > .todo-faces-hold > .todo-faces,
        .todo-view-surface .todo-row:dir(rtl):focus-within > .todo-faces-hold > .todo-faces {
          transform: translateX(28px);
        }

        .todo-view-surface .todo-row:hover > .todo-body,
        .todo-view-surface .todo-row:focus-within > .todo-body {
          -webkit-mask-position: right top;
          mask-position: right top;
        }

        .todo-view-surface .todo-row:dir(rtl):hover > .todo-body,
        .todo-view-surface .todo-row:dir(rtl):focus-within > .todo-body {
          -webkit-mask-position: left top;
          mask-position: left top;
        }

        /* A title, notes or a source's name reading against the row starts where the fade
           ends, the body's 8px end padding in, so its first word stays clear of it: an English
           title in a Hebrew row starts at the row's end, where the faces come. */
        .todo-view-surface .todo-row:dir(rtl) > .todo-body > .todo-text > .todo-title:dir(ltr),
        .todo-view-surface .todo-row:dir(rtl) > .todo-body > .todo-text > .todo-notes:dir(ltr),
        .todo-view-surface .todo-row:dir(rtl) > .todo-body > .todo-text .todo-source-name:dir(ltr),
        .todo-view-surface .todo-row:dir(ltr) > .todo-body > .todo-text > .todo-title:dir(rtl),
        .todo-view-surface .todo-row:dir(ltr) > .todo-body > .todo-text > .todo-notes:dir(rtl),
        .todo-view-surface .todo-row:dir(ltr) > .todo-body > .todo-text .todo-source-name:dir(rtl) {
          padding-inline-start: calc(var(--todo-fade-end) - 8px);
        }

        /* The keyboard's focus shows the (i) without motion, and leaving it takes it away the
           same way (row.ts › stillOnBlur). Asked of the row: asked of the view (:has()), it is
           matched again across every row on every hover, which made a long list's style work
           several times heavier on a slow processor. */
        .todo-view-surface .todo-row:focus-within:not(:hover) > .todo-info,
        .todo-view-surface .todo-row:focus-within:not(:hover) > .todo-faces-hold > .todo-faces,
        .todo-view-surface .todo-row[data-info-still]:not(:hover) > .todo-info,
        .todo-view-surface .todo-row[data-info-still]:not(:hover) > .todo-faces-hold > .todo-faces {
          transition: none;
        }
      }

      @media (hover: hover) and (pointer: fine) and (forced-colors: none) and (prefers-reduced-motion: reduce) {
        .todo-view-surface .todo-row > .todo-info,
        .todo-view-surface .todo-row > .todo-faces-hold > .todo-faces {
          transition: none;
        }
      }
    }

    .todo-pending-row {
      inline-size: 100%;
      padding: 0;
      border: 0;
      background: none;
      color: inherit;
      font: inherit;
      text-align: start;
    }

    .todo-failed {
      cursor: pointer;
    }

    .todo-pending-row.todo-overdue .todo-meta {
      color: var(--calendar-card-todo-overdue, var(--todo-overdue-ink));
    }

    /* The fold is a static heading too, in its style (backlog item 559). */
    .todo-fold {
      display: flex;
      align-items: center;
      gap: 8px;
      min-block-size: 44px;
      margin-block-start: 8px;
      padding-inline: 8px;
      border: 0;
      background: none;
      color: var(--secondary-text-color);
      font: inherit;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }

    /* The fold's chevron turns rather than snaps; right to left it points the other way by a turn
       rather than a mirror, so opening turns it too (backlog item 459). */
    .todo-fold .todo-chevron {
      transition: transform 180ms cubic-bezier(0.33, 1, 0.68, 1);
    }

    .todo-fold .todo-chevron:dir(rtl) {
      transform: rotate(180deg);
    }

    .todo-fold[aria-expanded='true'] .todo-chevron {
      transform: rotate(90deg);
    }

    .todo-button {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-block-size: 36px;
      padding-inline: 12px;
      border: 0;
      border-radius: 18px;
      background: var(--calendar-card-toolbar-fill, rgba(127, 127, 127, 0.12));
      color: inherit;
      font: inherit;
      cursor: pointer;
    }

    .todo-button[disabled] {
      cursor: default;
      opacity: 0.5;
    }

    /* A Completed heading's row: the fold, or a list's name on the Completed destination, at the
       start, and Clear at the end, so the action never sits in the rows' column. */
    .todo-fold-row,
    .todo-group-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .todo-fold-row {
      margin-block-start: 8px;
    }

    .todo-fold-row > .todo-fold {
      align-self: center;
      margin-block-start: 0;
    }

    /* The name keeps its group's 12px above; the row, Clear's 44px, holds it centered, and is as
       tall where a list offers no Clear, so every list's name sits alike. */
    .todo-group-head {
      min-block-size: 44px;
      margin-block-start: 4px;
    }

    .todo-group-head > .todo-group-heading {
      min-inline-size: 0;
      margin: 0;
    }

    /* Clear: a word in the accent's ink, as a list's heading is inked from its color, with a pill
       of its own on hover and press, and 44px tall where a finger presses it. An open row's Done
       is the same word, font and ink and all, by these very rules (backlog item 755). */
    .todo-edit-done,
    .todo-clear {
      --calendar-card-todo-ring: var(--primary-color);
      position: relative;
      isolation: isolate;
      flex: none;
      display: inline-flex;
      align-items: center;
      min-block-size: 44px;
      padding-inline: 12px;
      border: 0;
      background: none;
      color: var(--todo-heading-ink);
      font: inherit;
      font-weight: 500;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
    }

    .todo-edit-done::before,
    .todo-clear::before {
      content: '';
      position: absolute;
      inset-block: 9px;
      inset-inline: 4px;
      z-index: -1;
      border-radius: 13px;
      background: transparent;
      transition: background-color 120ms ease;
    }

    .todo-clear[disabled] {
      cursor: default;
      opacity: 0.5;
    }

    @media (hover: hover) {
      .todo-edit-done:not([disabled]):hover::before,
      .todo-clear:not([disabled]):hover::before {
        background: var(--todo-row-wash-hover);
      }
    }

    .todo-edit-done:not([disabled]):active::before,
    .todo-clear:not([disabled]):active::before {
      background: var(--todo-row-wash-pressed);
    }

    .todo-edit-done:focus-visible,
    .todo-clear:focus-visible {
      outline: none;
    }

    .todo-edit-done:focus-visible::before,
    .todo-clear:focus-visible::before {
      outline: 2px solid var(--calendar-card-focus-ring-color);
      outline-offset: 2px;
    }

    /* Done is Clear's word in Clear's font and ink, with less room either side of it, so it keeps
       to the date line beside a date and a time on a phone; its pill keeps to the word. */
    .todo-edit-done {
      padding-inline: 4px;
    }

    /* The confirming button is a solid red pill with white text, as the popovers' Delete: the
       theme's error color reaches only 4.3:1 with white, so the red is fixed, #c62828 at 5.62:1
       (backlog item 758). Two classes, so .todo-button's color: inherit, later in the sheet, does
       not take it back. */
    .todo-button.todo-danger {
      background: #c62828;
      color: #fff;
    }

    /* The question's Cancel is the add row's, its words alone (backlog item 757), with no fill
       under the pointer or a press either: a filled button's would take its dimmer words below
       4.5:1. It starts the row, so its words line up with the question's text. */
    .todo-button.todo-confirm-cancel,
    .todo-button.todo-confirm-cancel:not([disabled]):hover,
    .todo-button.todo-confirm-cancel:not([disabled]):active {
      background: transparent;
    }

    .todo-button.todo-confirm-cancel {
      margin-inline-start: -12px;
      color: var(--todo-cancel-ink);
    }

    .todo-confirm {
      display: flex;
      flex-direction: column;
      gap: 8px;
      margin-block: 4px;
      padding: 12px;
      border-radius: 12px;
      background: var(--todo-tint);
    }

    .todo-confirm-actions {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }

    .todo-progress {
      margin: 4px 0;
      color: var(--secondary-text-color);
    }

    .todo-loading {
      display: flex;
      justify-content: center;
      padding: 12px;
    }

    .todo-spinner {
      inline-size: 20px;
      block-size: 20px;
      border: 2px solid var(--divider-color, rgba(127, 127, 127, 0.3));
      border-block-start-color: var(--primary-color);
      border-radius: 50%;
      animation: todo-spin 0.8s linear infinite;
    }

    @keyframes todo-spin {
      to {
        transform: rotate(360deg);
      }
    }

    .todo-visually-hidden,
    .day-panel-todo-status {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }

    /* ===== The popover's to-do sessions (spec 10, 11) ===== */

    /* The head as an event's (spec 11.1): the list's bar beside the title and the due, the title
       starting where an event's does. It wraps and grows with its words, as Reminders' does, so
       a long one is never cut off; Return still saves it. */
    .todo-pop-head textarea.title {
      display: block;
      resize: none;
      overflow: hidden;
      field-sizing: content;
    }

    /* The title and the notes in one tile beside the list's bar, a hairline between them, as
       Reminders draws them. The fields inside take the tile's fill, never their own. In the
       details, Completed is the ring beside the title, drawn as a row's check cell: its target
       runs the head's height at the tile's start. The hairline and the notes run from the
       tile's padding, under the ring too. */
    .todo-joined {
      display: flex;
      flex-direction: column;
      padding: 0;
    }

    .todo-joined .cell {
      background: transparent;
    }

    .todo-joined-head {
      position: relative;
      display: flex;
      align-items: flex-start;
    }

    /* The check cell takes the title's first line, its size and its padding above, so the ring sits
       on that line however many the title wraps to, as a row's does; the ring keeps its own size. */
    .todo-joined-head > .todo-check {
      --todo-ring-size: 20px;
      flex: none;
      padding-block-start: 12px;
      font-size: 21px;
    }

    .todo-joined-head > .cell.title {
      flex: 1 1 auto;
      min-inline-size: 0;
    }

    .todo-joined-head > .todo-check + .cell.title {
      padding-inline-start: 0;
    }

    /* A title that reads the other way than the panel ends at the ring, not starts: it keeps its
       room at the tile's edge, as the notes under it do. */
    .todo-joined-head:dir(ltr) > .todo-check + .cell.title:dir(rtl),
    .todo-joined-head:dir(rtl) > .todo-check + .cell.title:dir(ltr) {
      padding-inline: 14px 0;
    }

    .todo-joined-rule {
      margin-inline-start: 14px;
      border-block-start: 1px solid var(--divider-color, rgba(127, 127, 127, 0.25));
    }

    /* When a completed to-do was completed, under its title and notes: small and dim, its words
       starting where the tile's do (the bar, its gap and the tile's padding). The panel's gap above
       it is drawn in by a few pixels, so the line reads as the tile's. */
    .todo-done-line {
      margin-block-start: -3px;
      padding-inline-start: 29px;
      font-size: 13px;
      line-height: 1.3;
      color: var(--dim-text);
    }

    /* Notes grow with their words to about ten lines, then scroll; nothing to drag. Read, as text
       with its links, they are the same box, so a press that edits them moves no line. */
    .todo-panel textarea.notes,
    .todo-panel .todo-notes-read {
      display: block;
      resize: none;
      overflow-y: auto;
      field-sizing: content;
      max-block-size: 15em;
    }

    .todo-panel .todo-notes-read {
      cursor: text;
    }

    /* The text breaks its lines and reads each its own way as its field does. Said of the text
       itself, which is a box of its own: the direction does not reach into it from around it. */
    .todo-notes-read > .lines {
      white-space: pre-wrap;
      unicode-bidi: plaintext;
    }

    /* The add form's Event | To-do switch (spec 10.1): a track in the cells' fill, the shown
       mode raised on it, as a segmented control is. 44px tall where a finger presses it. A pill
       holding pills, the shape the toolbar's view switcher draws: the track and each mode are
       rounded to half their height, which 999px is at any height, so a mode's ends sit inside
       the track's at its padding however tall the pointer makes them. */
    .todo-add-switch {
      display: flex;
      gap: 2px;
      padding: 2px;
      border-radius: 999px;
      background: var(--cell);
    }

    .todo-add-mode {
      flex: 1 1 0;
      min-inline-size: 0;
      min-block-size: 28px;
      padding: 4px 8px;
      border: 0;
      border-radius: 999px;
      background: transparent;
      color: var(--text);
      font: inherit;
      cursor: pointer;
    }

    .todo-add-mode:disabled {
      cursor: default;
    }

    .light .todo-add-mode[aria-pressed='true'] {
      background: #fff;
      box-shadow: 0 1px 3px rgba(0, 0, 0, 0.16);
    }

    .dark .todo-add-mode[aria-pressed='true'] {
      background: rgba(255, 255, 255, 0.2);
    }

    /* The mode not shown answers the pointer and a press as the view switcher's segments do, a
       step of the accent over the track, here the popover's washes, which are those same steps.
       The card takes the native highlight away, which was all a press on it drew. */
    @media (hover: hover) {
      .todo-add-mode:not([aria-pressed='true']):not(:disabled):hover {
        background-image: linear-gradient(var(--hover-wash), var(--hover-wash));
      }
    }

    .todo-add-mode:not([aria-pressed='true']):not(:disabled):active {
      background-image: linear-gradient(var(--press-wash), var(--press-wash));
    }

    @media (pointer: coarse) {
      .todo-add-mode {
        min-block-size: 44px;
      }
    }

    .todo-due-summary {
      inline-size: 100%;
      text-align: start;
    }

    /* A field row's value in the details steps back, as Reminders' do; the List's keeps the text
       color beside its dot, and a date and time are drawn as an event's (.when, backlog item 932),
       so only No date is left to. */
    .todo-due-summary > .field-value {
      color: var(--dim-text);
    }

    .todo-panel .todo-overdue {
      color: var(--calendar-card-todo-overdue, var(--todo-overdue-ink));
    }

    .todo-required.todo-error {
      color: var(--todo-error-ink);
    }

    /* A time field with no value, in the prompt's ink (dueEditor). Safari draws an empty
       time as one ("12:30 PM") in an ink it derives from the text and the background, and on the
       popover's translucent field that is the text's own, so a blank time read as set. Three
       classes, so it outweighs the popover's own field rule whichever sheet comes last. */
    .todo-due.open input.todo-blank {
      color: var(--dim-text);
    }

    /* The Due date and Time switches stand on full-width rows, as a to-do's details put theirs: the
       label at the row's start and its switch at the end. The date and time fields have the row
       under them, ending where an event's Start and End do (backlog item 934). */
    .todo-due.open > .row {
      grid-template-columns: 20px minmax(0, 1fr) auto;
    }

    .todo-due.open > .row > .key:empty {
      display: none;
    }

    .todo-due.open > .row > .fields {
      grid-column: 2 / -1;
    }

    /* Said under the fields it is about, so it ends where they do. */
    .todo-due.open > .todo-required {
      text-align: end;
    }

    /* As far under Time as an event's fold is under Repeat, whose row is a field's 28px. */
    .todo-due.open > label.row + .done {
      margin-block-start: 2px;
    }

    .todo-status-line {
      padding-inline: 14px;
    }

    /* ===== The sidebar (spec 6): out of flow in its region, so its rows never size the dock ===== */

    .todo-sb {
      position: absolute;
      inset: 0;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      border-radius: inherit;
      isolation: isolate;
    }

    /*
      Its two densities (backlog items 605 and 623), each a set of least sizes: the room the fill
      leaves goes to the rows, headers and gaps on top of these (--todo-sb-give-*, density.ts says
      how far each grows), and the author's style members set their parts over either (density.ts ›
      densityStyle). Default reads the card's event and time sizes a pixel smaller, on rows of 32px,
      its list names at 15px, and pads each list's card 4px at its sides and top and 6px under its
      last row, so nothing in it sits against its edge; Compact reads nine tenths of them, on rows
      of 28px, with its list names at 13.5px and its tabs smaller, on the same card without that
      padding. A card size no calc() can step, a keyword such as large, is set over either as it is
      (density.ts › stepsFontSize), since the step would be invalid and the text would inherit some
      other size. A row height the author set is a row's least height in either, never under 24px,
      and a two-line row takes the density's step more.
    */
    .todo-sb.todo-surface {
      --todo-sb-tab-size: 13px;
      --todo-sb-tab-height: 32px;
      --todo-sb-tab-gap: 10px;
      --todo-sb-tab-inset: 10px;
      --todo-sb-tab-after: 4px;
      --todo-sb-inset: 6px;
      --todo-sb-gap: 6px;
      --todo-sb-pad-inline: 4px;
      --todo-sb-pad-top: 4px;
      --todo-sb-foot: 6px;
      --todo-sb-radius: 10px;
      --todo-sb-head: 32px;
      --todo-sb-tile: 26px;
      --todo-sb-name-size: 15px;
      --todo-sb-title-size: max(12px, calc(var(--calendar-card-font-size-event, 14px) - 1px));
      --todo-sb-meta-size: max(11px, calc(var(--calendar-card-font-size-time, 12px) - 1px));
      --todo-sb-title-leading: 1.28;
      --todo-sb-meta-leading: 1.25;
      --todo-sb-one: max(24px, var(--todo-sb-row-height, 32px));
      --todo-sb-two-step: 6px;
      --todo-sb-status: 34px;
      --todo-sb-more: 28px;
      --todo-sb-chevron: 16px;
      --todo-sb-add-icon: 18px;
      --todo-sb-check-inset: 2px;
      --todo-sb-meta-mark: 12px;
      --todo-axis: 18px;
      --todo-lead: 34px;
      --todo-edge: 10px;
      --todo-mark: 20px;
      --todo-mark-dot: 10px;
    }

    .todo-sb.todo-surface.density-compact {
      --todo-sb-tab-size: 12px;
      --todo-sb-tab-height: 28px;
      --todo-sb-tab-gap: 8px;
      --todo-sb-tab-after: 2px;
      --todo-sb-pad-inline: 0px;
      --todo-sb-pad-top: 0px;
      --todo-sb-foot: 2px;
      --todo-sb-tile: 24px;
      --todo-sb-name-size: 13.5px;
      --todo-sb-title-size: max(12.5px, calc(var(--calendar-card-font-size-event, 14px) * 0.9));
      --todo-sb-meta-size: max(11px, calc(var(--calendar-card-font-size-time, 12px) * 0.9));
      --todo-sb-title-leading: 1.2;
      --todo-sb-meta-leading: 1.15;
      --todo-sb-one: max(24px, var(--todo-sb-row-height, 28px));
      --todo-sb-two-step: 4px;
    }

    /* Under a finger the sidebar's targets are the To-dos view's 44px: the Add, the mode tabs and
       a block's "+N more", in either density, which the fill reads from the drawn header, tab and
       probe rather than from these sizes, so the rows pay for the room (spec 4.1). A mouse keeps
       the density. */
    @media (pointer: coarse) {
      .todo-sb.todo-surface,
      .todo-sb.todo-surface.density-compact {
        --todo-sb-tab-height: 44px;
        --todo-sb-head: 44px;
      }

      .todo-sb-mode > .todo-sb-segment {
        min-inline-size: 44px;
      }
    }

    /*
      The panel is drawn here rather than by the region (backlog item 605), always reaching the
      card's foot, however short the lists (backlog item 662). A browser without :has keeps the
      region's own panel, which is the same.
    */
    @supports selector(:has(*)) {
      .todo-sidebar:has(> .todo-sb) {
        background: none;
      }

      .todo-sb::before {
        content: '';
        position: absolute;
        inset: 0;
        z-index: -1;
        border-radius: inherit;
        background: var(--todo-tint);
      }
    }

    /* The mode control: the panel's heading, Today and Lists as tabs in it (backlog item 559), the
       shown one underlined in the chosen ink and the other in the secondary, at 13px, a step under
       the view switcher's 14px, with no fill or track of its own, so it reads as the sidebar's
       heading rather than as a second switcher beside the toolbar's. Each is a 44px target at
       least under a finger, sized by its words, truncating only as a last resort. The room under it, or under the
       heading that stands in its place, is the density's. */
    .todo-sb-mode {
      display: flex;
      align-self: flex-start;
      gap: var(--todo-sb-tab-gap);
      max-inline-size: calc(100% - 2 * var(--todo-sb-tab-inset));
      margin: 0 var(--todo-sb-tab-inset) var(--todo-sb-tab-after);
    }

    .todo-sb-segment {
      flex: 0 1 auto;
      min-inline-size: 36px;
      min-block-size: var(--todo-sb-tab-height);
      padding-inline: 4px 6px;
      overflow: hidden;
      border: 0;
      border-radius: 4px;
      background: none;
      color: var(--secondary-text-color);
      font: inherit;
      font-size: var(--todo-sb-tab-size);
      font-weight: 600;
      text-align: start;
      text-overflow: ellipsis;
      white-space: nowrap;
      cursor: pointer;
    }

    .todo-sidebar[data-narrow] .todo-sb-mode {
      --todo-sb-tab-inset: 6px;
      gap: 4px;
    }

    .todo-sidebar[data-narrow] .todo-sb-segment {
      padding-inline: 2px;
    }

    .todo-sb-segment[aria-pressed='true'] {
      color: var(--primary-text-color);
      text-decoration: underline solid var(--todo-chosen-ink) 2px;
      text-underline-offset: 0.35em;
      text-decoration-skip-ink: none;
    }

    /* Where the view is, in the rail and the title menu: its tile or its list in an opaque tint of
       its own color, its name and count in a bold ink of that color, and no line around it
       (backlog item 756), the way today's tile marks today: a tile takes its icon's color (Today
       the primary, Scheduled red, All blue-gray), a list its own. The color is first mixed with
       the text color, as a hover's is, and the tint is laid over a 5% step of the text color, so
       a list as light or as dark as the rail (White on a light card, Black or Navy on a dark one)
       still steps off it. Completed is gray, so its tile steps further into the text color than a
       resting tile, and its icon turns over. The pointer's wash never lands on it
       (:not(.selected) below), and the overdue count keeps an amber ink that holds 4.5:1 on it.
       Without color-mix() a gray stands in, and the bold name carries the rest. */
    .todo-tile {
      --todo-sel-color: var(--todo-disc, var(--primary-color));
    }

    .todo-rail-row {
      --todo-sel-color: var(--calendar-card-todo-ring, var(--primary-color));
    }

    .todo-tile.selected,
    .todo-rail-row.selected {
      --todo-sel-bg: rgba(127, 127, 127, 0.22);
      --todo-sel-ink: var(--primary-text-color);
      background: var(--todo-sel-bg);
      color: var(--todo-sel-ink);
    }

    @supports (color: color-mix(in srgb, red, blue)) {
      .todo-tile.selected,
      .todo-rail-row.selected {
        --todo-sel-ground: color-mix(in srgb, var(--todo-sel-color) 64%, var(--primary-text-color));
        --todo-sel-base: color-mix(
          in srgb,
          var(--primary-text-color) 5%,
          var(--calendar-card-background-color, var(--card-background-color))
        );
        --todo-sel-bg: color-mix(in srgb, var(--todo-sel-ground) 30%, var(--todo-sel-base));
        --todo-sel-ink: color-mix(in srgb, var(--todo-sel-ground) 30%, var(--primary-text-color));
        --todo-sel-overdue: var(--todo-sel-ink);
      }

      .todo-tile.selected[data-at='completed'] {
        --todo-sel-bg: color-mix(
          in srgb,
          var(--primary-text-color) 24%,
          var(--calendar-card-background-color, var(--card-background-color))
        );
        --todo-sel-ink: var(--primary-text-color);
      }
    }

    @supports (color: color-mix(in oklab, red, blue)) {
      .todo-tile.selected,
      .todo-rail-row.selected {
        --todo-sel-bg: color-mix(in oklab, var(--todo-sel-ground) 34%, var(--todo-sel-base));
        --todo-sel-ink: color-mix(in oklab, var(--todo-sel-ground) 34%, var(--primary-text-color));
        --todo-sel-overdue: var(--todo-sel-ink);
      }

      .todo-tile.selected[data-at='completed'] {
        --todo-sel-bg: color-mix(
          in oklab,
          var(--primary-text-color) 24%,
          var(--calendar-card-background-color, var(--card-background-color))
        );
      }
    }

    /* The chroma the mixes spend, put back as today's tile puts it back; All's blue-gray, which has
       little to begin with, a little more. */
    @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
      (width: round(1px, 1px)) {
      .todo-tile.selected,
      .todo-rail-row.selected {
        --todo-sel-bg: oklab(
          from color-mix(in oklab, var(--todo-sel-ground) 34%, var(--todo-sel-base)) l calc(a * 2)
            calc(b * 2)
        );
        --todo-sel-ink: oklab(
          from color-mix(in oklab, var(--todo-sel-ground) 34%, var(--primary-text-color)) l
            calc(a * 2.2) calc(b * 2.2)
        );
        /* The overdue count in the warning color's hue at the ink's own lightness, which holds
           4.5:1 on the tint, pushed a little further from the tint: the ink without its hue mixed
           half and half in Oklab with the warning color held at a lightness of 0.5, both opaque,
           then solved back for the ink's lightness and moved 0.05 away from the middle, the side
           the ink already stands on, as a hue at one lightness can read a little darker or
           lighter than a gray. Its hue is the warning color's, at nine tenths of half its chroma.
           Mixed toward the text color instead, a light list's tint left it at 4.07:1 in a dark
           theme. Where relative colors are unknown the count takes the ink itself (above). */
        --todo-sel-overdue: oklab(
          from
            color-mix(
              in oklab,
              oklab(from var(--todo-sel-ink) l 0 0 / 1),
              oklab(from var(--warning-color, #ffa600) 0.5 a b / 1)
            )
            calc((l * 2 - 0.5) + 0.05 * clamp(-1, (l * 2 - 1) * 1000, 1)) calc(a * 0.9)
            calc(b * 0.9) / 1
        );
      }

      .todo-tile.selected[data-at='all'] {
        --todo-sel-bg: oklab(
          from color-mix(in oklab, var(--todo-sel-ground) 35%, var(--todo-sel-base)) l calc(a * 2.3)
            calc(b * 2.3)
        );
      }

      .todo-tile.selected[data-at='completed'] {
        --todo-sel-bg: color-mix(
          in oklab,
          var(--primary-text-color) 24%,
          var(--calendar-card-background-color, var(--card-background-color))
        );
      }
    }

    .todo-tile.selected .todo-tile-name,
    .todo-tile.selected .todo-tile-count {
      color: var(--todo-sel-ink);
      font-weight: 700;
    }

    /* A name and counts colored by the card's sidebar_list_name_color and
       sidebar_secondary_color keep them when chosen, as they do at rest. */
    .todo-rail-row.selected > .todo-list-name.todo-list-heading,
    .todo-rail .todo-rail-row.selected > .todo-list-name.todo-list-heading {
      color: var(--todo-sb-name-color, var(--todo-sel-ink));
      font-weight: 700;
    }

    .todo-rail-row.selected .todo-count,
    .todo-rail-row.selected .todo-count-sep,
    .todo-rail .todo-rail-row.selected .todo-count,
    .todo-rail .todo-rail-row.selected .todo-count-sep {
      color: var(--todo-sb-meta-color, var(--todo-sel-ink));
      font-weight: 600;
    }

    /* The keyboard's ring on a chosen tile or list is two rings, black and white, one inside the
       other: whatever the tint, and whatever shows through it where the card's background is
       transparent, one of the two holds 4.5:1 or more on it, and the two hold 21:1 on each other.
       The card's ring color, mixed from its accent, fell to 2.85:1 on a chosen Black list in a
       light theme; the ink, on a theme whose text only just clears its card, to 2.72:1. Where the
       tint's luminance can be read, the inner ring is the one that holds on it, the choice rounded
       to black or white outright: right at the cutoff the clamp alone leaves a fraction, and two
       grays. */
    .todo-tile.selected:focus-visible,
    .todo-rail-row.selected:focus-visible {
      --todo-sel-ring: #000;
      outline-color: var(--todo-sel-ring);
      outline-offset: -4px;
      box-shadow: inset 0 0 0 2px #fff;
    }

    @supports (color: color(from red xyz-d65 x y z)) and (content-visibility: auto) and
      (width: round(1px, 1px)) {
      .todo-tile.selected:focus-visible,
      .todo-rail-row.selected:focus-visible {
        --todo-sel-ring: color(
          from var(--todo-sel-bg) xyz-d65 calc(0.9505 * round(clamp(0, (0.179 - y) * 100000, 1), 1))
            round(clamp(0, (0.179 - y) * 100000, 1), 1)
            calc(1.089 * round(clamp(0, (0.179 - y) * 100000, 1), 1)) / 1
        );
        box-shadow: inset 0 0 0 2px
          color(from var(--todo-sel-ring) xyz-d65 calc(0.9505 - x) calc(1 - y) calc(1.089 - z) / 1);
      }
    }

    .todo-rail-row.selected .todo-badge,
    .todo-rail .todo-rail-row.selected .todo-badge {
      color: var(--calendar-card-todo-overdue, var(--todo-sel-overdue, var(--primary-text-color)));
      font-weight: 600;
    }

    /* Completed's gray icon turns over, as a narrow Month's chosen day does, so a gray tile chosen
       among gray tiles still says so. Today's overdue dot is ringed in the tile's own fill. */
    .todo-tile.selected[data-at='completed'] .todo-tile-disc {
      background: var(--primary-text-color);
      color: var(--primary-background-color, #fff);
    }

    /* Black or white, whichever the text color is not, as Add's text is worked out from the
       primary: the card's own background may be transparent, which would leave no icon. */
    @supports (color: color(from red xyz-d65 x y z)) and (content-visibility: auto) and
      (width: round(1px, 1px)) {
      .todo-tile.selected[data-at='completed'] .todo-tile-disc {
        color: color(
          from var(--primary-text-color) xyz-d65
            calc(0.9505 * round(clamp(0, (0.179 - y) * 100000, 1), 1))
            round(clamp(0, (0.179 - y) * 100000, 1), 1)
            calc(1.089 * round(clamp(0, (0.179 - y) * 100000, 1), 1)) / 1
        );
      }
    }

    .todo-tile.selected .todo-tile-dot {
      box-shadow: 0 0 0 2px var(--todo-sel-bg);
    }

    .todo-sb-segment:focus-visible {
      outline: 2px solid var(--calendar-card-focus-ring-color);
      outline-offset: -2px;
    }

    /* Where Today is not offered, the panel's heading is a word, where the tabs' words stand. */
    .todo-sb-title {
      display: flex;
      align-items: center;
      min-block-size: var(--todo-sb-tab-height);
      margin: 0 calc(var(--todo-sb-tab-inset) + 4px) var(--todo-sb-tab-after);
      font-size: var(--todo-sb-tab-size);
      font-weight: 600;
    }

    /* The List Switcher (backlog item 904). Its tab row holds, while a block is shown alone, what the
       block's header would at its end: what the list withholds, and its +, over the + of the blocks
       below. The end takes the tabs' height, so the row never grows as it comes. */
    .todo-sb-top {
      display: flex;
      align-items: flex-start;
    }

    .todo-sb-top > .todo-sb-mode,
    .todo-sb-top > .todo-sb-title {
      flex: 0 1 auto;
      max-inline-size: none;
      min-inline-size: 0;
      margin-inline-end: 0;
    }

    .todo-sb-top-end {
      --todo-sb-head: var(--todo-sb-tab-height);
      flex: 1 0 auto;
      justify-content: flex-end;
      margin-inline-end: calc(var(--todo-sb-inset) + var(--todo-sb-pad-inline));
      font-size: var(--todo-sb-meta-size);
    }

    /* The row: a choice's avatar over its name, 54px wide at least and 68px at most, past which a name
       is cut short, so a few spread out and more scroll, as the calendar filter's chips do (rendering/chip-strip.ts):
       no scrollbar, and a fade on a side with more. The page keeps its place as the row's end is
       reached. */
    .todo-sb-switcher {
      display: flex;
      flex: none;
      margin-block-end: 6px;
      padding-inline: 4px;
      overflow: auto hidden;
      overscroll-behavior-x: contain;
      scrollbar-width: none;
      -webkit-user-select: none;
      user-select: none;
    }

    .todo-sb-switcher::-webkit-scrollbar {
      display: none;
    }

    .todo-sb-switcher[data-dragging],
    .todo-sb-switcher[data-dragging] .todo-sb-choice {
      cursor: grabbing;
    }

    .todo-sb-choice {
      --todo-sb-face: 36px;
      display: flex;
      flex: 1 0 auto;
      flex-direction: column;
      align-items: center;
      gap: 3px;
      box-sizing: border-box;
      min-inline-size: 54px;
      max-inline-size: 68px;
      min-block-size: 44px;
      margin: 0;
      padding: 6px 2px 2px;
      border: 0;
      border-radius: 10px;
      background: none;
      color: var(--primary-text-color);
      font: inherit;
      cursor: pointer;
      -webkit-tap-highlight-color: transparent;
    }

    .density-compact .todo-sb-choice {
      --todo-sb-face: 32px;
    }

    .todo-sb-choice-head {
      position: relative;
      flex: none;
    }

    .todo-sb-choice-face {
      position: relative;
      display: grid;
      flex: none;
      place-items: center;
      box-sizing: border-box;
      inline-size: var(--todo-sb-face);
      block-size: var(--todo-sb-face);
      border-radius: 50%;
    }

    .todo-sb-choice .ccp-avatar {
      --ccp-avatar-size: var(--todo-sb-face);
    }

    .todo-sb-choice-face > .todo-icon {
      inline-size: 100%;
      block-size: 100%;
      box-sizing: border-box;
      padding: calc(var(--todo-sb-face) * 0.22);
      border-radius: 50%;
      background: var(--calendar-card-toolbar-fill, rgba(127, 127, 127, 0.12));
      fill: currentColor;
    }

    /* The one shown is marked by one line on its avatar's edge, nothing between them, in its
       accent (todos/avatar.ts › accentLineStyles), the line every ring of a profile's or a list's
       color is drawn in, so a yellow on a light card and a black on a dark one still show it
       (backlog items 1039 and 1056). On an avatar as dark as the text on a light card, or as light
       on a dark one, it cannot be told from the disc: there the others' gray and the bold name say
       which one is shown. Where the browser cannot mix, the text color. */
    .todo-sb-choice[aria-pressed='true'] .todo-sb-choice-face::after {
      content: '';
      position: absolute;
      inset: -1px;
      border: 2px solid var(--todo-sb-mark);
      border-radius: 50%;
      pointer-events: none;
    }

    ${switcherMark}

    /* Another is shown alone: grayed out, on a disc that still stands off a dark card. */
    .todo-sb-choice-off .todo-sb-choice-face {
      background: rgba(127, 127, 127, 0.24);
    }

    .todo-sb-choice-off .ccp-avatar {
      filter: grayscale(1);
      opacity: 0.62;
    }

    .todo-sb-choice-off .todo-sb-choice-face > .todo-icon {
      opacity: 0.6;
    }

    .todo-sb-choice-name {
      max-inline-size: 100%;
      overflow: hidden;
      color: var(--todo-sb-meta-color, var(--secondary-text-color));
      font-size: var(--todo-sb-meta-size);
      line-height: 1.25;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .todo-sb-choice[aria-pressed='true'] > .todo-sb-choice-name {
      color: var(--primary-text-color);
      font-weight: 600;
    }

    /* The open to-dos, as large as the count beside Today, over the avatar's corner, which is cut
       out in this box's own shape (list-switcher.ts › cutCounts): as wide as what it holds, with the
       same room around it, and nothing painted in it, so what is behind the row shows through, a
       see-through card and a hover alike (backlog item 1039). Amber is the overdue dot's alone, ◧'s
       own (--todo-dot-ink). */
    .todo-sb-choice-count {
      position: absolute;
      z-index: 1;
      inset-block-start: -4px;
      inset-inline-end: -6px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 3px;
      box-sizing: border-box;
      min-inline-size: 15px;
      block-size: 15px;
      padding-inline: 4px;
      border-radius: 7.5px;
      color: var(--primary-text-color);
      font-size: calc(var(--todo-sb-tab-size) * 0.75);
      font-weight: 400;
      font-variant-numeric: tabular-nums;
      line-height: 1;
      white-space: nowrap;
    }

    /* A browser that cannot cut paints the box in the card's background instead. */
    @supports not (clip-path: path('M0 0')) {
      .todo-sb-choice-count {
        background: var(--calendar-card-background-color, var(--card-background-color));
      }
    }

    .todo-sb-choice-off .todo-sb-choice-count {
      color: var(--secondary-text-color);
    }

    .todo-sb-choice-overdue {
      flex: none;
      inline-size: 6px;
      block-size: 6px;
      border-radius: 50%;
      background: var(--calendar-card-todo-overdue, var(--todo-dot-ink));
    }

    /* Grayed out with its avatar and its number (backlog item 911): being there still says overdue,
       and amber is left to the one shown, or to all of them under All. */
    .todo-sb-choice-off .todo-sb-choice-overdue {
      background: var(--secondary-text-color);
    }

    @media (hover: hover) {
      .todo-sb-switcher:not([data-dragging]) .todo-sb-choice:hover {
        background: var(--todo-row-wash-hover);
      }
    }

    .todo-sb-switcher:not([data-dragging]) .todo-sb-choice:active {
      background: var(--todo-row-wash-pressed);
    }

    .todo-sb-choice:focus-visible {
      outline: 2px solid var(--calendar-card-focus-ring-color);
      outline-offset: -2px;
    }

    /* The scroller fills what the mode control leaves; its gutter is kept, so a scrollbar coming
       never narrows the rows. */
    .todo-sb-scroll-frame {
      position: relative;
      flex: 1 1 0;
      min-block-size: 0;
      display: flex;
      flex-direction: column;
    }

    .todo-sb-scroll {
      position: relative;
      flex: 1 1 0;
      min-block-size: 0;
      overflow-x: hidden;
      overflow-y: auto;
      scrollbar-gutter: stable;
    }

    .todo-sb.swipe-modes,
    .todo-sb.swipe-modes .todo-sb-scroll {
      touch-action: pan-y;
      touch-action: pan-y pinch-zoom;
    }

    .todo-sb.unmeasured .todo-sb-block,
    .todo-sb.unmeasured .todo-sb-hidden {
      visibility: hidden;
    }

    /* The probes are laid out at the rows' width, measured, and never seen. */
    .todo-sb-probes {
      position: absolute;
      inset-block-start: 0;
      inset-inline: 0;
      block-size: 0;
      overflow: hidden;
      visibility: hidden;
      pointer-events: none;
    }

    .todo-sb-due,
    .todo-sb-due-long,
    .todo-sb-source,
    .todo-sb-faces {
      position: absolute;
      white-space: nowrap;
    }

    /* Every block is a card on the panel, as the board's are (backlog item 559), and has the same
       chrome, its header, padding and the gap under it, which the fill counts: the probe that
       measures a header holds a block whole, margin included, and the probes' rows stand in a
       block too, so they are measured at the width its padding leaves the rows drawn. */
    .todo-sb-block {
      margin: 0 var(--todo-sb-inset) var(--todo-sb-gap);
      padding-inline: var(--todo-sb-pad-inline);
      padding-block-start: var(--todo-sb-pad-top);
      padding-block-end: var(--todo-sb-foot);
      border-radius: var(--todo-sb-radius);
      background: var(--todo-tint);
    }

    /* The blocks drawn take the room the fill left (--todo-sb-give-*); the probes, which are never
       children of the scroller itself, keep their least sizes, so the fill always counts at them. */
    .todo-sb-scroll > .todo-sb-block {
      margin-block-end: calc(var(--todo-sb-gap) + var(--todo-sb-give-gap, 0px));
      padding-block-end: calc(var(--todo-sb-foot) + var(--todo-sb-give-foot, 0px));
    }

    .todo-sb-scroll > .todo-sb-block > .todo-sb-head {
      min-block-size: calc(var(--todo-sb-head) + var(--todo-sb-give-head, 0px));
    }

    .todo-sb-scroll > .todo-sb-block:last-child {
      margin-block-end: calc(
        var(--todo-sb-gap) + var(--todo-sb-give-gap, 0px) + var(--todo-sb-fit-tail, 0px)
      );
    }

    .todo-sb-measure {
      display: flow-root;
    }

    /* A section's header has no + at its end, so its count keeps a gap from the card's edge. A
       list's block and a profile's are keyed list: and profile:, and only theirs hold a colon, which
       the rules below select them both by (backlog item 821). */
    .todo-sb-block:not([data-block-key*=':']) > .todo-sb-head {
      padding-inline-end: 8px;
    }

    .todo-sb-head {
      display: flex;
      align-items: center;
      min-block-size: var(--todo-sb-head);
    }

    .todo-sb-heading {
      display: flex;
      flex: 1 1 auto;
      min-inline-size: 0;
      margin: 0;
      font-size: var(--todo-sb-name-size);
      font-weight: 600;
    }

    /* A header's title and + keep the header's least height as it grows, centered in it, so their
       pills stay the size they are; the + takes the whole height as its target. */
    .todo-sb-head .todo-route {
      min-block-size: var(--todo-sb-head);
    }

    .todo-sb-head .todo-chevron {
      inline-size: var(--todo-sb-chevron);
      block-size: var(--todo-sb-chevron);
    }

    .todo-sb-head .todo-route > .todo-chevron {
      margin-inline-start: 0;
    }

    .todo-sb-head .todo-counts {
      gap: 4px;
      font-size: var(--todo-sb-meta-size);
    }

    .todo-sb-head .todo-count,
    .todo-sb-head .todo-count-sep {
      color: var(--todo-sb-meta-color, var(--secondary-text-color));
    }

    /* A list's name, and its chevron, in the author's color where one is set, in place of each
       list's own; Today mode's section words keep theirs. */
    .todo-sb-block[data-block-key*=':'] > .todo-sb-head .todo-list-heading {
      color: var(--todo-sb-name-color, var(--todo-heading-ink));
    }

    .todo-sb-plain {
      cursor: default;
    }

    /* A tile's title, where a profile shown alone draws each of its lists as one (backlog item
       912): the To-dos view's gray heading at the sidebar's size, so it never reads as a block's
       title under All. It stays at the top while its tile scrolls, on a ground only then
       (data-pinned, sidebar.ts › syncTiles). */
    .todo-sb-tile {
      position: sticky;
      z-index: 3;
      inset-block-start: 0;
      display: flex;
      align-items: center;
      box-sizing: border-box;
      min-block-size: calc(var(--todo-sb-tile) + var(--todo-sb-pad-top));
      margin: calc(-1 * var(--todo-sb-pad-top)) 0 0;
      padding-block-start: var(--todo-sb-pad-top);
      padding-inline: var(--todo-edge);
      color: var(--secondary-text-color);
      font-size: var(--todo-sb-tab-size);
      font-weight: 600;
      line-height: 1.25;
      white-space: nowrap;
    }

    .todo-sb-tile > .todo-label {
      flex: none;
    }

    .todo-sb-tile-name {
      min-inline-size: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .todo-sb-tile > .todo-tag {
      flex: none;
      margin-inline-start: 0.35em;
    }

    .todo-sb-tile > .todo-count {
      flex: none;
      margin-inline-start: 0.5em;
      color: inherit;
      font-size: inherit;
    }

    .todo-sb-tile:focus {
      outline: none;
    }

    .todo-sb-tile:focus-visible {
      outline: 2px solid var(--calendar-card-focus-ring-color);
      outline-offset: -2px;
      border-radius: 6px;
    }

    /* The ground of a pinned title and of the line at the foot (.todo-sb-ahead): the tints over the
       card's color, over the page's or the full-size window's, over the system's (::after); rows fade beside them, not under
       them. A theme's value that is no color, a gradient for a card's background
       above all, voids the declaration it is read in, so under that ground lies one whose color
       nothing voids (::before). */
    [data-pinned] > .todo-sb-tile::before,
    [data-pinned] > .todo-sb-tile::after,
    .todo-sb-ahead::before,
    .todo-sb-ahead::after {
      content: '';
      position: absolute;
      inset: 0;
      z-index: -1;
      pointer-events: none;
    }

    /* Two pixels past its edge, into the clear end of the fade there: the two are rounded to the screen's
       pixels apart, and a row would show between them. */
    [data-pinned] > .todo-sb-tile::before,
    [data-pinned] > .todo-sb-tile::after {
      inset-block-end: -2px;
    }

    .todo-sb-ahead::before,
    .todo-sb-ahead::after {
      inset-block-start: -2px;
    }

    [data-pinned] > .todo-sb-tile::before,
    .todo-sb-ahead::before {
      background-color: Canvas;
      background-image:
        linear-gradient(var(--todo-tile-fill, transparent) 0 0),
        linear-gradient(var(--todo-tint) 0 0), linear-gradient(var(--primary-background-color) 0 0);
    }

    [data-pinned] > .todo-sb-tile::after,
    .todo-sb-ahead::after {
      background:
        linear-gradient(var(--todo-tile-fill, transparent) 0 0),
        linear-gradient(var(--todo-tint) 0 0),
        linear-gradient(var(--calendar-card-background-color, var(--card-background-color)) 0 0),
        linear-gradient(
          var(--calendar-card-ground-under, var(--primary-background-color, transparent)) 0 0
        ),
        Canvas;
    }

    [data-pinned] > .todo-sb-tile {
      --todo-tile-fill: var(--todo-tint);
    }

    .todo-sb-block[data-drop-over] > .todo-sb-tile {
      --todo-tile-fill: var(--todo-selected);
    }

    /* A tile that is only a title keeps no more than a hair under it. */
    .todo-sb-scroll > [data-tile='bare'] {
      padding-block-end: 2px;
    }

    /* The line at the foot of the view that names a list with something overdue further down
       (backlog item 912), in "+N more"'s type. Its ground is the last of what scrolls, stuck to the
       scroller's foot over the rows' last 28px, 44px under a finger, and takes no room: a finger on
       it moves the rows, and no row unseen under it is ever pressed. Its words lie over the
       scroller, outside it and over its ground, where the focus they take scrolls nothing. */
    .todo-sb-ahead,
    .todo-sb-ahead-lines {
      --todo-sb-ahead: max(28px, calc(1em * var(--todo-sb-meta-leading) + 8px));
      block-size: var(--todo-sb-ahead);
      font-size: var(--todo-sb-meta-size);
    }

    .todo-sb-ahead {
      position: sticky;
      z-index: 4;
      inset-block-end: 0;
      margin-block-start: calc(-1 * var(--todo-sb-ahead));
      visibility: hidden;
    }

    .todo-sb-ahead-lines {
      position: absolute;
      z-index: 5;
      inset-block-end: 0;
      inset-inline: 0;
      display: grid;
      grid-template-columns: minmax(0, 1fr);
      align-items: center;
      box-sizing: border-box;
      padding-inline: calc(var(--todo-sb-inset) + var(--todo-sb-pad-inline));
      pointer-events: none;
    }

    .todo-sb-ahead-lines > .todo-sb-more {
      gap: 5px;
      margin-block: 0;
      pointer-events: auto;
    }

    /* By display, never by visibility: a clipped box that is not positioned, as a line and the name
       in it are, is not painted again by WebKit (26.5) when visibility brings it back. The count and
       the arrow, not clipped, came back and the name did not, until a hover painted the line.
       A screenshot paints anew, so only a recording of the screen shows it. */
    .todo-sb-ahead-lines > :not([data-shown]) {
      display: none;
    }

    /* Only the name gives way. */
    .todo-sb-ahead-lines .todo-badge {
      flex: none;
    }

    .todo-sb-ahead-lines .todo-icon {
      flex: none;
      inline-size: 13px;
      block-size: 13px;
    }

    [data-ahead] > .todo-sb-scroll > .todo-sb-ahead {
      visibility: visible;
    }

    @media (pointer: coarse) {
      .todo-sb-ahead,
      .todo-sb-ahead-lines {
        --todo-sb-ahead: 44px;
      }

      .todo-sb-ahead-lines > .todo-sb-more {
        min-inline-size: 44px;
        block-size: 44px;
      }
    }

    /* The way into the profile's page, under its tiles, in line with their rows. */
    .todo-sb-end {
      display: flow-root;
      margin-inline: calc(var(--todo-sb-inset) + var(--todo-sb-pad-inline));
    }

    /* A header's chevron takes its title's ink: a list's, or a section's word, which reads in the
       route's own. */
    .todo-sb-head .todo-chevron {
      color: inherit;
    }

    .todo-sb-head .todo-chevron.todo-list-heading {
      color: var(--todo-heading-ink);
    }

    /* The name, its tag and its chevron keep together at the start; the counts sit at the end. */
    .todo-sb-head .todo-list-name {
      flex: 0 1 auto;
    }

    /* At hand-set narrow widths a list's counts and + stay on the name's line while the name
       leaves room, and otherwise wrap onto a line of their own, right-aligned, 1px under the name
       (about 5px between the two texts). The header keeps its least height, 32px plus what the
       sidebar's fill gives it, which a wrapped header's content outgrows. */
    .todo-sidebar[data-narrow] .todo-sb-block[data-block-key*=':'] > .todo-sb-head[data-list-head] {
      position: relative;
      box-sizing: border-box;
      padding-block: calc((var(--todo-sb-head) - 20px) / 2);
    }

    .todo-sidebar[data-narrow] .todo-sb-head[data-list-head] > .todo-sb-heading {
      flex-wrap: wrap;
      align-items: center;
      column-gap: 2px;
      row-gap: 1px;
    }

    .todo-sidebar[data-narrow] .todo-sb-block[data-block-key*=':'] .todo-sb-head .todo-route {
      flex: 0 0 auto;
      max-inline-size: 100%;
      box-sizing: border-box;
      min-block-size: 0;
      padding-block: 0;
      z-index: 1;
    }

    /* The title's pill keeps its own size, and a target as tall as the header's least height
       reaches past the name's lines to the same distance on both sides, which the header's padding
       leaves room for. */
    .todo-sidebar[data-narrow]
      .todo-sb-block[data-block-key*=':']
      .todo-sb-head
      button.todo-route::before {
      inset-block: min(0px, calc(50% - 12px));
    }

    .todo-sidebar[data-narrow]
      .todo-sb-block[data-block-key*=':']
      .todo-sb-head
      button.todo-route::after {
      content: '';
      position: absolute;
      inset-block: min(0px, calc(50% - var(--todo-sb-head) / 2));
      inset-inline: 0;
      z-index: -1;
    }

    /* Without counts the + sits on the name's own line, so the name stops short of it. A header
       the view cannot be reached from draws a span with a hidden reading after it, so the counts'
       absence is read off the missing sibling rather than off the name being the last child. */
    .todo-sidebar[data-narrow]
      .todo-sb-head[data-can-add]
      > .todo-sb-heading
      > .todo-route:not(:has(~ .todo-counts)) {
      max-inline-size: calc(100% - var(--todo-sb-head));
    }

    .todo-sidebar[data-narrow] .todo-sb-head[data-list-head] .todo-counts {
      min-block-size: 20px;
    }

    /* The probe sizes the tallest header a list can draw, so the fill never reserves less than a
       full two-line name over its counts: the name takes the whole line and the counts wrap. */
    .todo-sidebar[data-narrow] .todo-sb-measure .todo-sb-head[data-list-head] .todo-route {
      flex-basis: 100%;
      min-block-size: 2.4em;
    }

    .todo-sidebar[data-narrow] .todo-sb-measure .todo-sb-head[data-list-head] {
      box-sizing: border-box;
      padding-block: calc((var(--todo-sb-head) - 20px) / 2);
    }

    .todo-sidebar[data-narrow] .todo-sb-block[data-block-key*=':'] .todo-list-name {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: 2;
      white-space: normal;
      overflow-wrap: anywhere;
      line-height: 1.2;
    }

    .todo-sidebar[data-narrow] .todo-sb-head[data-can-add] .todo-counts {
      margin-inline-end: var(--todo-sb-head);
    }

    /* A list header's counts, the sidebar's and the board's: plain text at its inline end, right
       before its +, opening nothing of their own; the overdue count in its ink, the total in the
       secondary. */
    .todo-counts {
      display: flex;
      flex: none;
      gap: 8px;
      align-items: center;
      margin-inline-start: auto;
      font-size: 0.75em;
      font-weight: 400;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      cursor: default;
    }

    /*
      A heading's controls paint nothing at rest and show their shape under the pointer and while
      pressed: the title and its chevron, one button, a 26px pill inside its 44px target (on
      ::before, so its focus ring can sit just outside it), and the sidebar's + a 24px circle
      inside a target as wide as its header is tall (All's tiles add in a row of their own, backlog
      item 848). Hover only where there is a real pointer, as the toolbar's; pressed everywhere,
      which with the title's color and chevron is what tells a touch that they are pressable. Both
      wash as the rows under them do, over nothing, in their list's color where the heading is a
      list's and the theme's accent where it is not (backlog item 754): they rest on nothing, and the
      toolbar's fills, made for a control on a gray of its own, drew them about three times as
      strong as a row (backlog item 558).
    */

    .todo-sb-head .todo-route,
    .todo-card-head .todo-route {
      flex: 0 1 auto;
    }

    .todo-sb-head button.todo-route,
    .todo-card-head button.todo-route,
    .todo-fold {
      position: relative;
      isolation: isolate;
      padding-inline: 0 8px;
      -webkit-tap-highlight-color: transparent;
    }

    /* Even room inside the pill, which is inset 4px: 8px before the chevron, whose glyph carries
       a little of its own, and 12px after the count. */
    .todo-fold {
      align-self: flex-start;
      padding-inline: 12px 16px;
    }

    .todo-sb-head button.todo-route::before,
    .todo-card-head button.todo-route::before,
    .todo-fold::before {
      content: '';
      position: absolute;
      inset-block: 9px;
      inset-inline: 0;
      z-index: -1;
      border-radius: 13px;
      background: transparent;
      transition: background-color 120ms ease;
    }

    /* The fold starts at its pane's edge, which would clip a ring drawn outside a full-width pill. */
    .todo-fold::before {
      inset-inline: 4px;
    }

    .todo-sb-head .todo-add-to {
      position: relative;
      isolation: isolate;
      inline-size: 36px;
      -webkit-tap-highlight-color: transparent;
    }

    .todo-sb-head .todo-add-to::before {
      content: '';
      position: absolute;
      inset-block: 10px;
      inset-inline: 6px;
      z-index: -1;
      border-radius: 50%;
      background: transparent;
      transition: background-color 120ms ease;
    }

    /* In the sidebar's header of 32px: a pill 24px tall, and the + a 24px circle centered in a
       target as wide as the header is tall and as tall as the header grows (backlog item 605). */
    .todo-sb-head button.todo-route {
      padding-inline-end: 2px;
    }

    .todo-sb-head button.todo-route::before {
      inset-block: calc(50% - 12px);
    }

    .todo-sb-head .todo-add-to {
      align-self: stretch;
      inline-size: var(--todo-sb-head);
      block-size: auto;
      min-block-size: var(--todo-sb-head);
    }

    .todo-sidebar[data-narrow] .todo-sb-block[data-block-key*=':'] > .todo-sb-head > .todo-add-to {
      position: absolute;
      inset-inline-end: 0;
      inset-block-end: 0;
      block-size: var(--todo-sb-head);
      z-index: 2;
    }

    .todo-sb-head .todo-add-to::before {
      inset: calc(50% - 12px);
    }

    .todo-sb-head .todo-add-to .todo-icon {
      inline-size: var(--todo-sb-add-icon);
      block-size: var(--todo-sb-add-icon);
    }

    @media (hover: hover) {
      .todo-sb-head button.todo-route:hover::before,
      .todo-card-head button.todo-route:hover::before,
      .todo-fold:hover::before {
        background: var(--todo-row-wash-hover);
      }

      .todo-sb-head .todo-add-to:hover::before {
        background: var(--todo-row-wash-hover);
      }
    }

    .todo-sb-head button.todo-route:active::before,
    .todo-card-head button.todo-route:active::before,
    .todo-fold:active::before {
      background: var(--todo-row-wash-pressed);
    }

    .todo-sb-head .todo-add-to:active::before {
      background: var(--todo-row-wash-pressed);
    }

    .todo-sb-head button.todo-route:focus-visible,
    .todo-card-head button.todo-route:focus-visible,
    .todo-fold:focus-visible,
    .todo-sb-head .todo-add-to:focus-visible {
      outline: none;
    }

    .todo-sb-head button.todo-route:focus-visible::before,
    .todo-card-head button.todo-route:focus-visible::before,
    .todo-fold:focus-visible::before,
    .todo-sb-head .todo-add-to:focus-visible::before {
      outline: 2px solid var(--calendar-card-focus-ring-color);
      outline-offset: 2px;
    }

    /* The button hugs its text; its margins complete the slot unless the label is taller. */
    .todo-sb-more {
      --todo-sb-more-target: max(18px, calc(1em * var(--todo-sb-meta-leading) + 4px));
      display: flex;
      align-items: center;
      box-sizing: border-box;
      inline-size: max-content;
      max-inline-size: calc(100% - var(--todo-lead) + 4px);
      block-size: var(--todo-sb-more-target);
      margin-block: max(0px, calc((var(--todo-sb-more) - var(--todo-sb-more-target)) / 2));
      margin-inline: calc(var(--todo-lead) - 4px) 0;
      padding: 2px 4px;
      border: 0;
      border-radius: 8px;
      background: none;
      color: var(--todo-sb-meta-color, var(--secondary-text-color));
      font: inherit;
      font-size: var(--todo-sb-meta-size);
      line-height: var(--todo-sb-meta-leading);
      text-align: start;
      white-space: nowrap;
      overflow: hidden;
    }

    .todo-sb-probes .todo-sb-more {
      block-size: max(var(--todo-sb-more), var(--todo-sb-more-target));
      margin-block: 0;
    }

    button.todo-sb-more {
      cursor: pointer;
    }

    .todo-sb-open-words {
      min-inline-size: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .todo-sb-open > .todo-chevron {
      flex: none;
      inline-size: 14px;
      block-size: 14px;
    }

    /* A Today heading's Overdue word, and its chevron, in the overdue ink; as specific as
       .todo-route .todo-list-name, which would otherwise win. Today's word and chevron take the
       heading ink, of the primary color: the primary color itself falls short of 4.5:1 as text. */
    .todo-route .todo-list-name.todo-sb-section-overdue,
    .todo-sb-head .todo-chevron.todo-sb-section-overdue {
      color: var(--calendar-card-todo-overdue, var(--todo-overdue-ink));
    }

    .todo-sb-status {
      display: flex;
      align-items: center;
      min-block-size: var(--todo-sb-status);
      padding-inline: var(--todo-edge);
      color: var(--secondary-text-color);
    }

    /* Over the rows of a profile's other lists, at their size (backlog item 913). */
    .todo-sb-status-among {
      font-size: var(--todo-sb-title-size);
    }

    /* A list that failed, as the card says it of a calendar (.fetch-error): the same theme color,
       and the calendar's own Retry after the name. */
    .todo-load-error {
      display: flex;
      align-items: center;
      gap: 6px;
      color: var(--error-color);
    }

    .todo-load-error-text {
      min-inline-size: 0;
      overflow-wrap: anywhere;
    }

    /*
      A one-line row: its due word at the inline end of its title (spec 6.4). Only the rows drawn,
      never the two-line probe, which has to measure two lines in either mode.
    */
    .todo-sb.one-line .todo-rows .todo-text,
    .todo-sb-one .todo-text {
      flex: 1 1 auto;
      flex-direction: row;
      flex-wrap: wrap;
      align-items: baseline;
      column-gap: 8px;
    }

    .todo-sb.one-line .todo-rows .todo-title,
    .todo-sb-one .todo-title {
      flex: 1 1 0;
      min-inline-size: 0;
    }

    .todo-sb.one-line .todo-rows .todo-meta {
      flex: none;
    }

    /* A one-line row naming its source keeps the source beside its title, the due at the end. */
    .todo-sb.one-line .todo-rows .todo-title-line {
      flex: 1 1 0;
    }

    .todo-sb.one-line .todo-rows .todo-title-line > .todo-title {
      flex: 0 1 auto;
    }

    .todo-sb.one-line .todo-rows .todo-line-status {
      flex-basis: 100%;
    }

    /*
      A row's least height is its density's (backlog item 605): a one-line row's, 32px or 28px, or
      the author's row height, and a two-line row, Today mode's always, that and the density's step.
      Its check cell and details button take it too. A one-line row's button drops its block padding:
      a read-only row holds its check cell inside the button, and a failed save's status line under
      the title still fits, so a row never grows while the sidebar is held. The probes' rows take
      their least heights, so --todo-sb-row and the fill count at them.
    */
    .todo-sb .todo-row {
      --todo-sb-least: calc(var(--todo-sb-one) + var(--todo-sb-two-step));
      min-block-size: var(--todo-sb-least);
    }

    .todo-sb .todo-row.todo-sb-one,
    .todo-sb.one-line .todo-rows > .todo-row {
      --todo-sb-least: var(--todo-sb-one);
    }

    .todo-sb .todo-row > .todo-body {
      min-block-size: var(--todo-sb-least);
      padding-block: 2px;
    }

    .todo-sb .todo-row.todo-sb-one > .todo-body,
    .todo-sb.one-line .todo-rows > .todo-row > .todo-body {
      padding-block: 0;
    }

    /*
      Every row drawn is as tall as its probe measured, the fill counting on it (spec 6.4): an
      undated row in two-line rows has no line under its title, and would otherwise be shorter.
      On top, the room the fill left (--todo-sb-give-row, fill.ts › fit), which the probes, outside
      .todo-rows, never take. Its details button is the row's height, by the same sum.
    */
    .todo-sb .todo-rows > .todo-row {
      min-block-size: calc(var(--todo-sb-row, var(--todo-sb-least)) + var(--todo-sb-give-row, 0px));
    }

    .todo-sb .todo-rows > .todo-row > .todo-body {
      min-block-size: calc(var(--todo-sb-row, var(--todo-sb-least)) + var(--todo-sb-give-row, 0px));
    }

    /* The sidebar's text, at its density's sizes or the author's, in the author's colors where set:
       an open title's, and the secondary text's, never the overdue ink's or a done title's. */
    .todo-sb {
      --todo-check-slot: calc(var(--todo-lead) - var(--todo-sb-check-inset));
      --todo-check-inset: var(--todo-sb-check-inset);
      --todo-row-ring-size: 1.2em;
      --todo-check-font: var(--todo-sb-title-size);
    }

    .todo-sb .todo-check {
      --todo-ring-size: var(--todo-row-ring-size);
      inline-size: var(--todo-check-slot);
      padding-inline-start: var(--todo-sb-check-inset);
      font-size: var(--todo-sb-title-size);
    }

    .todo-sb .todo-title {
      font-size: var(--todo-sb-title-size);
      line-height: var(--todo-sb-title-leading);
    }

    .todo-sb .todo-row:not(.todo-completed) .todo-title {
      color: var(--todo-sb-title-color, var(--primary-text-color));
    }

    .todo-sb .todo-meta,
    .todo-sb .todo-line-status {
      font-size: var(--todo-sb-meta-size);
      line-height: var(--todo-sb-meta-leading);
    }

    .todo-sb .todo-meta {
      color: var(--todo-sb-meta-color, var(--secondary-text-color));
    }

    .todo-sb .todo-meta > .todo-label {
      --calendar-card-label-image-size: var(--todo-sb-meta-mark);
    }

    .todo-sb .todo-source {
      font-size: var(--todo-sb-meta-size);
      line-height: var(--todo-sb-meta-leading);
      color: var(--todo-sb-meta-color, var(--secondary-text-color));
    }

    .todo-sb .todo-source > .todo-label {
      --calendar-card-label-image-size: var(--todo-sb-meta-mark);
    }

    .todo-sb .todo-source > .todo-label .label-image {
      inline-size: var(--todo-sb-meta-mark);
      block-size: var(--todo-sb-meta-mark);
    }

    .todo-sb .todo-source > .todo-label .label-icon {
      --mdc-icon-size: var(--todo-sb-meta-mark);
    }

    .todo-sb .todo-source > .ccp-avatar {
      --ccp-avatar-size: calc(var(--todo-sb-meta-mark) + 2px);
    }

    /* Under a Today row's title the avatar is as tall as its line at most, so the row keeps the
       height the sidebar planned for two lines of text, Compact's 12.65px line included. The
       avatar takes the line's font size and sets none, so its em is the line's, which a keyword
       time size keeps usable where the size itself would not be a length. */
    .todo-sb .todo-meta.todo-meta-sourced > .todo-source > .ccp-avatar {
      --ccp-avatar-size: min(
        calc(var(--todo-sb-meta-mark) + 2px),
        calc(var(--todo-sb-meta-leading) * 1em)
      );
    }

    .todo-sb .todo-meta > .todo-label .label-image {
      inline-size: var(--todo-sb-meta-mark);
      block-size: var(--todo-sb-meta-mark);
    }

    .todo-sb .todo-meta > .todo-label .label-icon {
      --mdc-icon-size: var(--todo-sb-meta-mark);
    }

    /* A change of room the to-dos made eases as their rows do (motion.ts › GLIDE_MS, GLIDE_EASING);
       one a measurement made is drawn at once, as the fill's new rows are. */
    .todo-sb-ease .todo-sb-scroll > .todo-sb-block,
    .todo-sb-ease .todo-sb-scroll > .todo-sb-block > .todo-sb-head,
    .todo-sb-ease .todo-rows > .todo-row,
    .todo-sb-ease .todo-rows > .todo-row > .todo-body {
      transition-property: min-block-size, margin-block-end, padding-block-end;
      transition-duration: 280ms;
      transition-timing-function: cubic-bezier(0.33, 1, 0.68, 1);
    }

    @media (prefers-reduced-motion: reduce) {
      .todo-sb-ease .todo-sb-scroll > .todo-sb-block,
      .todo-sb-ease .todo-sb-scroll > .todo-sb-block > .todo-sb-head,
      .todo-sb-ease .todo-rows > .todo-row,
      .todo-sb-ease .todo-rows > .todo-row > .todo-body {
        transition: none;
      }
    }

    .todo-sb-placeholder {
      opacity: 0.35;
    }

    .todo-sb-hidden {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 8px;
      padding: 24px 12px;
      color: var(--secondary-text-color);
      text-align: center;
    }

    .todo-sb-hidden p {
      margin: 0;
    }

    .todo-sb .todo-notice {
      margin: 4px 12px;
    }

    /* ===== Calendar days (spec 4): rows, the overdue entry, "+N more", dense lines, marks ===== */

    /* A to-do's row in a day: no event padding or tint; its check cell starts up to 12px before
       an event's accent bar, in the gutter already there. Its ring sits on its title's first
       line. */
    td.todo-cell {
      padding: 0;
      background: none;
      vertical-align: top;
    }

    .todo-cell > .todo-row {
      --todo-row-overhang: 12px;
      margin-inline-start: calc(-1 * var(--todo-row-overhang));
    }

    /* A List or Columns day's to-do row keeps an event row's rhythm (backlog item 493): as tall as
       its content, with the event's padding above and below, its title in the event title's
       weight, line height and color, its time drawn as the event's time line. Its ring stands
       where an event's accent bar stands, in a check cell 26px wide before any extra room for
       the ring, and as tall as the row, at least 24px (WCAG 2.5.8). It takes 8px of the gutter
       before the bar, so at the default size its title starts 4px past an event's.
       The Day Panel's and the Day List's rows are List's rows
       (.month-day-table), and take the same (backlog item 519). The wash uses this overhang
       without moving the check target or the title. */
    .day-table td.todo-cell > .todo-row,
    .month-day-table td.todo-cell > .todo-row,
    .column-events > .todo-cell > .todo-row {
      --todo-row-overhang: 8px;
      min-block-size: 24px;
      margin-inline-start: calc(-1 * var(--todo-row-overhang));
      border-radius: var(--calendar-card-event-border-radius, 5px);
      isolation: isolate;
    }

    /* Outside lanes the wash starts at the event edge, where the row's overhang ends. The
       isolated layer keeps the ink under the text. Where :has() is unknown the details button
       washes alone. */
    .day-table td.todo-cell > .todo-row::before,
    .month-day-table td.todo-cell > .todo-row::before,
    .column-events > .todo-cell > .todo-row::before {
      content: '';
      position: absolute;
      z-index: -1;
      inset-block: 0;
      inset-inline: max(0px, var(--todo-row-overhang)) 0;
      border-radius: inherit;
      pointer-events: none;
    }

    .day-table td.todo-cell > .todo-row::before,
    .column-events > .todo-cell > .todo-row::before {
      border-start-start-radius: var(--calendar-card-event-accent-side-radius, 0px);
      border-end-start-radius: var(--calendar-card-event-accent-side-radius, 0px);
    }

    .lane-matrix .lane-cell td.todo-cell > .todo-row::before,
    .column-grid.with-lanes .lane-cell .column-events > .todo-cell > .todo-row::before {
      inset-inline-start: max(0px, calc(var(--todo-row-overhang) - 8px));
      border-start-start-radius: inherit;
      border-end-start-radius: inherit;
    }

    /* Where the days' events are untinted (backlog item 864), in List and Columns, with lanes or
       without, it starts before the event edge by the wash's reach, left of the ring, where an
       event's washes start on every card (the card's stylesheet, backlog item 870), so a day's
       washes line up and the event's bar, flush on that edge, stands inside them. Its start
       corners round as its end corners do, up to the reach, which keeps the ring inside them. A
       tinted card keeps the rules above, and its events theirs: a tint already holds its bar, 4px
       in (events-tinted). */
    .todo-days:not(.events-tinted) .day-table td.todo-cell > .todo-row::before,
    .todo-days:not(.events-tinted) .lane-matrix .lane-cell td.todo-cell > .todo-row::before,
    .todo-days:not(.events-tinted) .column-events > .todo-cell > .todo-row::before,
    .todo-days:not(.events-tinted)
      .column-grid.with-lanes
      .lane-cell
      .column-events
      > .todo-cell
      > .todo-row::before {
      inset-inline-start: calc(
        var(--todo-row-overhang) - var(--todo-day-todo-reach, var(--calendar-card-wash-reach, 8px))
      );
      border-start-start-radius: var(
        --todo-day-todo-start-radius,
        var(--todo-day-wash-start-radius)
      );
      border-end-start-radius: var(--todo-day-todo-start-radius, var(--todo-day-wash-start-radius));
    }

    /* The reach: 8px, or what the largest ring reaches past the edge and 1px more, where a large
       event font draws a larger ring. A ring is half of 1.15em of the event font at the largest
       scale a linked calendar draws it at, centered 5px past the edge without the day line and on
       the bar's axis with it, and never starts before its row, 13px before its center at most.
       The start corners round in the event radius up to it. The card's own reach, which its events
       and a List date's wash read, is 8px, and less in a lane where the line is near; here a lane
       starts later instead, so the ring's reach holds in every List lane. */
    .todo-days {
      --todo-day-ring-offset: 4px;
      --todo-day-ring-need: calc(
        min(0.575 * var(--todo-day-event-size, 14px) * var(--todo-day-ring-scale, 1), 13px) - var(
            --todo-day-ring-offset
          )
      );
      --todo-day-ring-reach: calc(max(8px, var(--todo-day-ring-need)));
      --calendar-card-wash-reach: var(--todo-day-ring-reach);
      --todo-day-wash-start-radius: calc(
        min(var(--calendar-card-event-border-radius, 5px), var(--calendar-card-wash-reach))
      );
    }

    .todo-days.day-line {
      --todo-day-ring-offset: calc(var(--calendar-card-line-width-vertical) / 2 - 1px);
    }

    .todo-days .lane-matrix {
      --calendar-card-wash-reach: var(--todo-day-ring-reach);
    }

    /* Columns keep the wash 4px from the line before a day where one is drawn: with lanes, the line
       a lane's padding keeps its events from, as a ring's room counts it; without, the rule drawn
       before the day, in the middle of the gutter, whose room the card writes on the day, so a day
       with none before it keeps the whole reach. Where that leaves less than the reach the wash
       reaches less, to nothing at all, and its start corners round no further than it reaches, so
       a bar stays inside them. Columns' fit is not touched. */
    .todo-days .column-grid.with-lanes {
      --todo-day-rule-room: calc(
        max(
            (var(--calendar-card-column-gap) - var(--todo-day-rule-width, 1px)) / 2,
            8px - (var(--todo-day-rule-width, 1px) - 1px) / 2
          ) +
          var(--calendar-card-lane-start-room, 0px) - 4px
      );
    }

    .todo-days .column-grid,
    .todo-days .column-grid:not(.with-lanes) > .day-column {
      --calendar-card-wash-reach: calc(
        max(
          0px,
          min(var(--todo-day-ring-reach), var(--todo-day-rule-room, var(--todo-day-ring-reach)))
        )
      );
      --todo-day-wash-start-radius: calc(
        min(var(--calendar-card-event-border-radius, 5px), var(--calendar-card-wash-reach))
      );
    }

    /* A Columns to-do's wash holds its ring whole: it reaches as far as the ring needs where that
       is further, up to the rule before the day but never across it. Where the ring itself meets
       the rule, the to-do is washed and ringed as on a tinted card, from where that starts its wash
       but never across the rule, and on its details button (backlog item 864). Each clamp switches between the two, with a
       band of about a thousandth of a pixel between them. A read-only to-do's ring is 16px at any
       event font. */
    .todo-days .column-events > .todo-cell > .todo-row {
      --todo-day-todo-need: var(--todo-day-ring-need);
      --todo-day-todo-base-reach: 0px;
      --todo-day-todo-space: calc(var(--todo-day-rule-room, var(--todo-day-ring-reach)) + 4px);
      --todo-day-todo-room: calc(var(--todo-day-todo-space) - var(--todo-day-todo-need) + 1px);
      --todo-day-todo-reach: calc(
        clamp(
            0px,
            var(--todo-day-todo-room) * 1000 +
              max(
                var(--calendar-card-wash-reach),
                min(var(--todo-day-todo-need), var(--todo-day-todo-space))
              ),
            max(
              var(--calendar-card-wash-reach),
              min(var(--todo-day-todo-need), var(--todo-day-todo-space))
            )
          ) +
          clamp(
            0px,
            var(--todo-day-todo-base-reach) - (var(--todo-day-todo-room) + 0.001px) * 100000,
            var(--todo-day-todo-base-reach)
          )
      );
      --todo-day-todo-start-radius: calc(
        min(var(--calendar-card-event-border-radius, 5px), var(--todo-day-todo-reach))
      );
      --todo-day-row-ring-width: clamp(0px, var(--todo-day-todo-room) * 1000 + 2px, 2px);
      --todo-day-body-ring-width: clamp(0px, var(--todo-day-todo-room) * -1000, 2px);
    }

    .todo-days .column-events > .todo-cell > .todo-row.todo-read-only {
      --todo-day-todo-need: calc(8px - var(--todo-day-ring-offset));
    }

    /* A lane's to-do falls back to the wash its lane draws on base, never across the line before
       it; where the card cannot know where that line stands, a gutter or a line given as a
       percentage or through a variable, it takes base's reach whole (backlog item 878). */
    .todo-days .column-grid.with-lanes .lane-cell .column-events > .todo-cell > .todo-row {
      --todo-day-todo-base-reach: calc(
        max(
          0px,
          min(
            var(--todo-row-overhang),
            8px,
            var(--todo-day-todo-space) + var(--todo-day-room-unknown, 0) * 1000px
          )
        )
      );
    }

    /* A finished event's text dims as before, part by part rather than as a whole: where the day
       line draws on the event's own layer, its content holds the wash layer (the card's
       stylesheet), which dimmed whole would stand in a stacking context of its own, over the bar
       and dimmed with the text. Its parts do not overlap, so they dim alike, as a month line's do. */
    .todo-days:not(.events-tinted) .column-events > .event-interactive.past-event > .event-content {
      opacity: 1;
    }

    .todo-days:not(.events-tinted)
      .column-events
      > .event-interactive.past-event
      > .event-content
      > * {
      opacity: var(--calendar-card-past-event-opacity, 0.6);
    }

    /* A read-only row is one button the width of the row, so where :has() is unknown its own wash
       would start before the edge: the row's hover, which is the button's, washes the layer
       instead, everywhere. */
    @media (hover: hover) {
      .day-table td.todo-cell > .todo-row.todo-read-only > .todo-body:hover,
      .month-day-table td.todo-cell > .todo-row.todo-read-only > .todo-body:hover,
      .column-events > .todo-cell > .todo-row.todo-read-only > .todo-body:hover {
        background-color: transparent;
      }

      .day-table td.todo-cell > .todo-row.todo-read-only:hover::before,
      .month-day-table td.todo-cell > .todo-row.todo-read-only:hover::before,
      .column-events > .todo-cell > .todo-row.todo-read-only:hover::before {
        background-color: var(--todo-row-wash-hover);
      }
    }

    .day-table td.todo-cell > .todo-row.todo-read-only > .todo-body:active,
    .month-day-table td.todo-cell > .todo-row.todo-read-only > .todo-body:active,
    .column-events > .todo-cell > .todo-row.todo-read-only > .todo-body:active {
      background-color: transparent;
    }

    .day-table td.todo-cell > .todo-row.todo-read-only:active::before,
    .month-day-table td.todo-cell > .todo-row.todo-read-only:active::before,
    .column-events > .todo-cell > .todo-row.todo-read-only:active::before {
      background-color: var(--todo-row-wash-pressed);
    }

    @supports selector(:has(*)) {
      @media (hover: hover) {
        .day-table td.todo-cell > .todo-row:has(> .todo-body:hover),
        .month-day-table td.todo-cell > .todo-row:has(> .todo-body:hover),
        .column-events > .todo-cell > .todo-row:has(> .todo-body:hover) {
          background-color: transparent;
        }

        .day-table td.todo-cell > .todo-row:has(> .todo-body:hover)::before,
        .month-day-table td.todo-cell > .todo-row:has(> .todo-body:hover)::before,
        .column-events > .todo-cell > .todo-row:has(> .todo-body:hover)::before {
          background-color: var(--todo-row-wash-hover);
        }
      }

      .day-table td.todo-cell > .todo-row:has(> .todo-body:active),
      .month-day-table td.todo-cell > .todo-row:has(> .todo-body:active),
      .column-events > .todo-cell > .todo-row:has(> .todo-body:active) {
        background-color: transparent;
      }

      .day-table td.todo-cell > .todo-row:has(> .todo-body:active)::before,
      .month-day-table td.todo-cell > .todo-row:has(> .todo-body:active)::before,
      .column-events > .todo-cell > .todo-row:has(> .todo-body:active)::before {
        background-color: var(--todo-row-wash-pressed);
      }

      /* Where the days' events are untinted, in List and Columns, the keyboard rings the wash's box
         too, ring included, as an event's ring takes its wash's and a to-do view's row rings whole
         (backlog item 864). */
      .todo-days:not(.events-tinted) .day-table td.todo-cell > .todo-row > .todo-body:focus-visible,
      .todo-days:not(.events-tinted)
        .column-events
        > .todo-cell
        > .todo-row
        > .todo-body:focus-visible {
        outline-width: var(--todo-day-body-ring-width, 0px);
      }

      .todo-days:not(.events-tinted)
        .day-table
        td.todo-cell
        > .todo-row:has(> .todo-body:focus-visible)::before,
      .todo-days:not(.events-tinted)
        .column-events
        > .todo-cell
        > .todo-row:has(> .todo-body:focus-visible)::before {
        outline: 2px solid var(--calendar-card-focus-ring-color);
        outline-width: var(--todo-day-row-ring-width, 2px);
        outline-offset: -2px;
      }
    }

    /* Columns' body clips at the first day's start, where the 8px the check target takes would be
       cut off with half its ring: opened by that much there, as the card opens its end for a
       countdown's overhang, so nothing inside moves. */
    .calendar-card-pro.column-view .content-container:has(.column-events > .todo-cell) {
      margin-inline-start: -8px;
      padding-inline-start: 8px;
    }

    /* On an untinted card whose days hold to-dos, an event's wash reaches past the first day's
       start too, whether or not this page holds a to-do: the body opens by the reach there, or by
       what a to-do takes where that is more (backlog item 864). */
    .calendar-card-pro.todo-days:not(.events-tinted).column-view .content-container {
      margin-inline-start: calc(-1 * max(8px, var(--todo-day-ring-reach)));
      padding-inline-start: calc(max(8px, var(--todo-day-ring-reach)));
    }

    /* Apart, as a browser without :has() drops a rule whose list names it. */
    .calendar-card-pro.todo-days:not(.events-tinted).column-view
      .content-container:has(.column-events > .todo-cell) {
      margin-inline-start: calc(-1 * max(8px, var(--todo-day-ring-reach)));
      padding-inline-start: calc(max(8px, var(--todo-day-ring-reach)));
    }

    /* The Day List's and the Day Panel's rows have no gutter before their axis, a ring's start
       edge on their own (backlog item 553), and its check target and hover wash reach about 5px
       past it in a 14px font; so the clip at their start, a narrow month's body and the panel's
       rows, is opened by 8px, and nothing inside them moves. */
    .calendar-card-pro.month-view .content-container:has(.month-day-table td.todo-cell),
    .day-panel-rows:has(.month-day-table td.todo-cell) {
      margin-inline-start: -8px;
      padding-inline-start: 8px;
    }

    /* In the overlay the Day List's rows scroll, and the scroll box clips at its own start too. */
    .month-day-list-rows.scrolls:has(td.todo-cell) {
      margin-inline-start: -8px;
      padding-inline-start: 8px;
    }

    .todo-cell {
      --todo-check-slot: 26px;
      --todo-row-ring-size: 1.15em;
    }

    .day-table td.todo-cell .todo-check,
    .month-day-table td.todo-cell .todo-check,
    .column-events > .todo-cell .todo-check {
      --todo-ring-size: var(--todo-row-ring-size);
      inline-size: 26px;
    }

    .day-table td.todo-cell .todo-body,
    .month-day-table td.todo-cell .todo-body,
    .column-events > .todo-cell .todo-body {
      align-items: flex-start;
      min-block-size: 0;
      padding-block: var(--calendar-card-event-spacing, 4px);
    }

    /* 0.2em above its first line, the room above an event's title, less the row's ink shift. */
    .day-table td.todo-cell .todo-title,
    .month-day-table td.todo-cell .todo-title,
    .column-events > .todo-cell .todo-title {
      margin-block-start: calc(-0.175em - var(--todo-ink-shift, 0em));
      font-weight: var(--calendar-card-font-weight-event, 500);
      line-height: 1.2;
      color: var(--calendar-card-color-event, var(--primary-text-color));
    }

    /* A list's label in the row's own weight, as an event's calendar label is beside a title in the
       titles' weight, and as in a pill (above). A tag keeps its own. */
    :where(.todo-cell .todo-title > .todo-label) {
      font-weight: normal;
    }

    /* And in the text color, as an event's is beside a title in event_color. A completed or overdue
       to-do's takes the title's ink with it. */
    .todo-cell .todo-row:not(.todo-completed):not(.todo-overdue) .todo-title > .todo-label {
      color: var(--primary-text-color);
    }

    /* An event with rows under its title moves 0.13em of the room above the title under its rows,
       so its text sits on its bar by its ink (the card's --calendar-card-event-ink-shift). A to-do
       whose time line ends its row does the same (backlog item 561), so between two boxes its text
       sits as an event's sits in its box: with all of the title's room above it and none under its
       time, it sat about 2px low, farther from the box above than from the box below. Its ring
       stands higher than the title's capitals, so the shift is at most half the row's padding: a
       row with none keeps the room above its ring it had. A title alone, or one a check-off's
       status follows, keeps its room, its foot already holding as much below as above. The room
       moves under the time line in the next rule. */
    .day-table td.todo-cell:not(.todo-time-beside):has(.todo-text > .todo-meta:last-child),
    .month-day-table td.todo-cell:not(.todo-time-beside):has(.todo-text > .todo-meta:last-child),
    .column-events > .todo-cell:not(.todo-time-beside):has(.todo-text > .todo-meta:last-child) {
      --todo-ink-shift: min(0.13em, var(--calendar-card-event-spacing, 4px) / 2);
    }

    /* And 0.15em of the title's size under the title's line where that line is the row's last
       (backlog items 525 and 526): the ring, 1.15em on the title's 1.2em line, stands 0.05em short
       of the line's foot, so the row's wash then holds as much above its content as below, and a
       one-line to-do sits as far from the next as a timed one does. Beside the title, the time
       leaves it a line of its own. */
    .day-table td.todo-cell .todo-text::after,
    .month-day-table td.todo-cell .todo-text::after,
    .column-events > .todo-cell .todo-text::after {
      content: '';
      flex: none;
      block-size: 0.15em;
      font-size: var(--calendar-card-font-size-event, inherit);
    }

    .day-table td.todo-cell.todo-time-beside .todo-text::after,
    .month-day-table td.todo-cell.todo-time-beside .todo-text::after,
    .column-events > .todo-cell.todo-time-beside .todo-text::after {
      flex-basis: 100%;
      /* Less the 2px the lines of a time beside the title keep between them, which it is none. */
      margin-block-start: -2px;
    }

    /* A time line under the title, the event's own time row, ends with the room it needs, unless a
       check-off's status follows it: its foot is the room the ink shift took from above. */
    .day-table td.todo-cell:not(.todo-time-beside) .todo-text:has(> .todo-meta:last-child)::after,
    .month-day-table
      td.todo-cell:not(.todo-time-beside)
      .todo-text:has(> .todo-meta:last-child)::after,
    .column-events
      > .todo-cell:not(.todo-time-beside)
      .todo-text:has(> .todo-meta:last-child)::after {
      block-size: var(--todo-ink-shift);
    }

    /* The Day List keeps its row to one line, where a line of its own cannot be had: the title's
       foot gives the same room there instead (below). */
    .month-day-list td.todo-cell.todo-time-beside .todo-text::after,
    .month-day-list-probe td.todo-cell.todo-time-beside .todo-text::after {
      display: none;
    }

    .day-table td.todo-cell .todo-completed .todo-title,
    .month-day-table td.todo-cell .todo-completed .todo-title,
    .column-events > .todo-cell .todo-completed .todo-title {
      color: var(--calendar-card-todo-completed-ink, var(--todo-done-ink));
    }

    /* An open to-do on a past day is never dimmed as a past event is; its title takes the overdue
       ink instead, as a wide month's line and Grid's pill do, with no mark (decision A33). */
    .day-table td.todo-cell .todo-overdue .todo-title,
    .month-day-table td.todo-cell .todo-overdue .todo-title,
    .column-events > .todo-cell .todo-overdue .todo-title {
      color: var(--calendar-card-todo-overdue, var(--todo-overdue-ink));
    }

    /* A wrapped title hangs under its first line's text, after a list's picture, icon or emoji
       label, as an event's title does (the card's "Hanging indent for glyph labels"). A label of
       words takes too much of a narrow row to hang from, as an event's does. */
    /* After a profile's avatar (backlog item 821), weighed as one class, so a glyph label beside it
       hangs the title by its own rule below, as it always did. */
    .day-table td.todo-cell .todo-title:where(:not(.todo-title-split):has(> .todo-avatar-lead)),
    .month-day-table
      td.todo-cell
      .todo-title:where(:not(.todo-title-split):has(> .todo-avatar-lead)),
    .column-events
      > .todo-cell
      .todo-title:where(:not(.todo-title-split):has(> .todo-avatar-lead)) {
      text-indent: calc(-1 * (var(--ccp-avatar-size, 1em) * var(--todo-slot-span, 1) + 4px));
      padding-inline-start: calc(var(--ccp-avatar-size, 1em) * var(--todo-slot-span, 1) + 4px);
    }

    /* Several assignees overlapping in the avatar's place (people.ts › slotAvatar, backlog item
       849) are as wide as one avatar plus 0.77 of one for each after it, which the hanging indent
       above takes in. */
    .todo-title:has(> .todo-avatar-lead > .todo-slot-stack[data-count='2']) {
      --todo-slot-span: 1.77;
    }

    .todo-title:has(> .todo-avatar-lead > .todo-slot-stack[data-count='3']) {
      --todo-slot-span: 2.54;
    }

    .todo-title:has(> .todo-avatar-lead > .todo-slot-stack[data-count='4']) {
      --todo-slot-span: 3.31;
    }

    .day-table td.todo-cell .todo-title:not(.todo-title-split):has(> .todo-label > .label-icon),
    .month-day-table
      td.todo-cell
      .todo-title:not(.todo-title-split):has(> .todo-label > .label-icon),
    .column-events
      > .todo-cell
      .todo-title:not(.todo-title-split):has(> .todo-label > .label-icon) {
      text-indent: calc(-1 * (1em + 4px));
      padding-inline-start: calc(1em + 4px);
    }

    .day-table td.todo-cell .todo-title:not(.todo-title-split):has(> .todo-label > .label-image),
    .month-day-table
      td.todo-cell
      .todo-title:not(.todo-title-split):has(> .todo-label > .label-image),
    .column-events
      > .todo-cell
      .todo-title:not(.todo-title-split):has(> .todo-label > .label-image) {
      text-indent: calc(-1 * (var(--calendar-card-label-image-size, 1em) + 4px));
      padding-inline-start: calc(var(--calendar-card-label-image-size, 1em) + 4px);
    }

    .day-table td.todo-cell .todo-title:not(.todo-title-split):has(> .todo-label > .label-emoji),
    .month-day-table
      td.todo-cell
      .todo-title:not(.todo-title-split):has(> .todo-label > .label-emoji),
    .column-events
      > .todo-cell
      .todo-title:not(.todo-title-split):has(> .todo-label > .label-emoji) {
      text-indent: calc(-1 * (1.25em + 4px));
      padding-inline-start: calc(1.25em + 4px);
    }

    /* The time line is the event's own time row (calendar.ts › meta): .time around .time-actual
       around the clock and the text, which the card's rules lay out as an event's, in its line
       height whatever the page's, the clock set against the text by
       event_icon_vertical_alignment and the text cut at time_max_lines (backlog item 520). This
       box is the event's .time-location around it, the row its first and only child. */
    .day-table td.todo-cell .todo-meta,
    .month-day-table td.todo-cell .todo-meta,
    .column-events > .todo-cell .todo-meta {
      display: flex;
      flex-direction: column;
      margin-block-start: 3px;
      overflow: visible;
      white-space: normal;
    }

    .day-table td.todo-cell .todo-meta > .time,
    .month-day-table td.todo-cell .todo-meta > .time,
    .column-events > .todo-cell .todo-meta > .time {
      margin-top: 0;
    }

    /* Beside the title, the time's text gives the line its baseline, which the title's meets. */
    .todo-cell.todo-time-beside .todo-meta .time-actual > span {
      align-self: baseline;
    }

    /* time_position: title: the time without its clock at the end of the title's line, or of a
       line of its own where the title leaves it no room, as an event's: a line of the title's
       height below it, which the 2px row gap makes of the time's shorter line. */
    .day-table td.todo-cell.todo-time-beside .todo-text,
    .month-day-table td.todo-cell.todo-time-beside .todo-text,
    .column-events > .todo-cell.todo-time-beside .todo-text {
      flex: 1 1 auto;
      flex-flow: row wrap;
      align-items: baseline;
      gap: 2px 12px;
    }

    .day-table td.todo-cell.todo-time-beside .todo-meta,
    .month-day-table td.todo-cell.todo-time-beside .todo-meta,
    .column-events > .todo-cell.todo-time-beside .todo-meta {
      margin-block-start: 0;
      margin-inline-start: auto;
    }

    /* A narrow month's Day List keeps each row to one line (MonthDay.monthRowsConfig): the time
       stays at the end of the title's line and the title gives way, cut at its one line, as an
       event's is there. Its staged copy, which the list's fit measures, the same. */
    .month-day-list td.todo-cell.todo-time-beside .todo-text,
    .month-day-list-probe td.todo-cell.todo-time-beside .todo-text {
      flex-wrap: nowrap;
    }

    .month-day-list td.todo-cell.todo-time-beside .todo-title,
    .month-day-list-probe td.todo-cell.todo-time-beside .todo-title {
      flex: 1 1 auto;
      min-inline-size: 0;
      /* The room under the title's line (backlog item 525), 0.15em off the clamp's -0.2em. */
      margin-block-end: -0.05em;
    }

    .month-day-list td.todo-cell.todo-time-beside .todo-meta,
    .month-day-list-probe td.todo-cell.todo-time-beside .todo-meta {
      flex: none;
    }

    /* The card's rules for an event's time beside its title (.time-beside-title): as wide as its
       text, set against the end, ending 12px short of the row, the body's 8px end padding
       included. */
    .day-table td.todo-cell.todo-time-beside .todo-meta > .time,
    .month-day-table td.todo-cell.todo-time-beside .todo-meta > .time,
    .column-events > .todo-cell.todo-time-beside .todo-meta > .time {
      width: auto;
      margin-inline-end: 4px;
      padding-inline-start: 0;
      flex-wrap: nowrap;
      justify-content: flex-end;
      align-items: baseline;
      column-gap: 0;
      text-align: end;
    }

    .day-table td.todo-cell.todo-time-beside .todo-meta > .time > .time-actual,
    .month-day-table td.todo-cell.todo-time-beside .todo-meta > .time > .time-actual,
    .column-events > .todo-cell.todo-time-beside .todo-meta > .time > .time-actual {
      margin-inline-start: 0;
      justify-content: flex-end;
    }

    /* Cut at title_max_lines as an event's title is, which the narrow month's Day List writes as
       one line; with room inside the cut for marks above and below the line, as an event title
       keeps (the card's "Marks above and below the line"). */
    .todo-cell .todo-title:where(:not(.todo-title-split)),
    .todo-cell .todo-title-text {
      display: -webkit-box;
      -webkit-box-orient: vertical;
      -webkit-line-clamp: var(--calendar-card-title-max-lines, none);
      overflow: hidden;
    }

    /* The outer box keeps the row's spacing even when the inner box owns the clip. */
    .todo-cell .todo-title,
    .todo-cell .todo-title-text {
      padding-block: 0.375em 0.2em;
      margin-block: -0.375em -0.2em;
    }

    .todo-cell .todo-title {
      white-space: normal;
      overflow-wrap: anywhere;
    }

    /* Keep the label at inline start, but clip the words in their own reading direction. */
    .todo-cell .todo-title-split {
      display: flex;
      align-items: baseline;
      overflow: visible;
    }

    .todo-title-split > .todo-label {
      flex: none;
    }

    .todo-title-text {
      min-inline-size: 0;
      text-align: start;
    }

    /* scroll_long_titles: the title is an event's scrolling one, in the card's own classes and
       motion (row.ts), and its line is laid out as an event's (the card's .summary-scroll): each
       part of its label a part of the line, everything on it centered on the title, a label too
       wide for the row cut at its edge. What is set here is where a to-do's differs. Its color is
       the to-do's, completed and overdue included, and it is as wide as its words, so a lane's
       faces stay right after a short one. */
    .todo-cell.todo-scrolls .todo-title {
      align-items: center;
      overflow: hidden;
      padding-inline: var(--calendar-card-inline-room);
      margin-inline: calc(-1 * var(--calendar-card-inline-room));
    }

    /* A flex line for the grid the row is elsewhere, of the same measures: a title centered on a
       label moves its baseline with every wrap, and WebKit set the grid's row by where the title
       stood before the label had its width, so such a label ran over the row above. */
    .todo-cell.todo-scrolls > .todo-row,
    .todo-cell.todo-scrolls .todo-body.todo-body-whole {
      display: flex;
    }

    .todo-cell.todo-scrolls > .todo-row > .todo-body,
    .todo-cell.todo-scrolls > .todo-row > .todo-text,
    .todo-cell.todo-scrolls .todo-body-whole > .todo-text {
      flex: 1 1 0;
      min-inline-size: 0;
    }

    @supports (overflow: clip) and (contain-intrinsic-size: 1px) {
      .todo-cell.todo-scrolls .todo-title {
        overflow-x: clip;
        overflow-y: visible;
      }
    }

    /* Words that move are cut where a title starts, clear of the circle and its focus ring. */
    .todo-cell.todo-scrolls .todo-title:has(> .title-overflowing) {
      padding-inline-start: 0;
      margin-inline-start: 0;
    }

    /* The moving words are clipped by this inner box, which otherwise borrows room on both
       sides. Its edge beside the ring must stay at the title's start. */
    .todo-cell.todo-scrolls .todo-title > .todo-title-text.title-overflowing {
      padding-inline-start: 0;
      margin-inline-start: 0;
    }

    .todo-cell.todo-scrolls .todo-title:dir(rtl) > .todo-title-text.title-overflowing[dir='ltr'],
    .todo-cell.todo-scrolls .todo-title:dir(ltr) > .todo-title-text.title-overflowing[dir='rtl'] {
      padding-inline: var(--calendar-card-title-inline-room) 0;
      margin-inline: calc(-1 * var(--calendar-card-title-inline-room)) 0;
    }

    /* The circle and a time beside the title stand on the line's baseline, which a flex line takes
       from its first item: a line of the title's own, centered as the title is, so neither follows
       an avatar's or a wrapped label's. */
    .todo-cell.todo-scrolls .todo-title::before {
      content: '\\200B';
      flex: none;
      inline-size: 0;
    }

    .todo-cell.todo-scrolls .todo-title > .todo-title-text {
      flex: 0 1 auto;
      padding-block: 0.375em 0.2em;
      font-weight: inherit;
      color: inherit;
    }

    .todo-cell.todo-scrolls .todo-title > :not(.todo-title-text) {
      flex: none;
    }

    .todo-cell.todo-scrolls .todo-text {
      flex: 1 1 auto;
    }

    /* An avatar set larger than the line makes the row as tall as itself, as an event's does. */
    .todo-cell.todo-scrolls .todo-title > .todo-avatar-lead {
      block-size: auto;
    }

    /* A label keeps its width where that leaves the title a useful start, and else wraps between
       its words (the card's reserveScrollingLabelWidths, grid-title-fit.ts). */
    .todo-cell.todo-scrolls .todo-title > .todo-label {
      display: contents;
      overflow-wrap: normal;
      hyphens: manual;
    }

    .todo-cell.todo-scrolls .todo-title[data-scroll-labels] > .todo-label > * {
      flex-shrink: 0;
      white-space: nowrap;
    }

    /* Where not even that leaves it one, beside an avatar, a priority and faces that do not give
       way, the title takes the line under them, as it does in a narrow Grid block, its priority
       before it. The label then
       wraps beside the avatar where its longest word has room there. One that leads the line gives
       it its own baseline: a word wider than the row would leave the line before it empty. */
    .todo-cell.todo-scrolls .todo-title[data-scroll-below] {
      flex-wrap: wrap;
    }

    .todo-cell.todo-scrolls .todo-title[data-scroll-below]::after {
      content: '';
      order: 1;
      flex-basis: 100%;
    }

    .todo-cell.todo-scrolls .todo-title[data-scroll-below] > .todo-priority {
      order: 2;
    }

    .todo-cell.todo-scrolls .todo-title[data-scroll-below] > .todo-title-text {
      order: 2;
      /* Not of 0, which would still fit on the line the break takes whole. */
      flex: 1 1 1px;
    }

    .todo-cell.todo-scrolls .todo-title[data-scroll-below] > .todo-label > .calendar-label {
      flex: 1 1 auto;
      inline-size: min-content;
      max-inline-size: max-content;
    }

    .todo-cell.todo-scrolls .todo-title[data-scroll-below]:has(> .todo-label:first-child)::before {
      display: none;
    }

    /* With time_position: title the time keeps the end of that one line, taking at most what an
       event's takes there (.title-aside), and the title scrolls in the rest. Where that rest has no
       room for a first letter and the cut, and for a priority before them, the time takes a line of
       its own, as where a title that wraps leaves it none. The Day List's rows, which have no other
       line, give way instead. */
    .todo-cell.todo-scrolls.todo-time-beside .todo-title {
      flex: 1 1 2em;
      min-inline-size: 0;
    }

    .todo-cell.todo-scrolls.todo-time-beside .todo-title:has(> .todo-priority) {
      flex-basis: 3.25em;
    }

    /* On the first line of a label that wraps, as an event's title is there. */
    .todo-cell.todo-scrolls.todo-time-beside
      .todo-title:not([data-scroll-below])
      > .todo-title-text,
    .todo-cell.todo-scrolls.todo-time-beside .todo-title:not([data-scroll-below]) > .todo-priority {
      align-self: baseline;
    }

    .todo-cell.todo-scrolls.todo-time-beside .todo-meta {
      flex: none;
      max-inline-size: calc(60% - 12px);
      min-inline-size: min-content;
    }

    /* On the title's line where that is the line below its label, as at the last line of a title
       that wraps: against the title's foot, on a line the title's own height. Not by the last
       baseline, which in Chromium takes the circle down with it. */
    .todo-cell.todo-scrolls.todo-time-beside .todo-title[data-scroll-below] + .todo-meta {
      flex-direction: row;
      align-items: baseline;
      align-self: flex-end;
    }

    .todo-cell.todo-scrolls.todo-time-beside .todo-title[data-scroll-below] + .todo-meta::before {
      content: '\\200B';
      inline-size: 0;
      font-size: var(--calendar-card-font-size-event);
      line-height: 1.2;
    }

    /* The Day List's title keeps the room under its line (above), which the time stands clear of. */
    .month-day-list .todo-scrolls .todo-title[data-scroll-below] + .todo-meta::before,
    .month-day-list-probe .todo-scrolls .todo-title[data-scroll-below] + .todo-meta::before {
      margin-block-end: 0.15em;
    }

    /* A check-off's status keeps a line of its own under them, which the Day List's one-line rows
       have no room for. */
    .todo-cell.todo-scrolls.todo-time-beside .todo-line-status {
      flex-basis: 100%;
    }

    .month-day-list .todo-cell.todo-scrolls.todo-time-beside .todo-line-status,
    .month-day-list-probe .todo-cell.todo-scrolls.todo-time-beside .todo-line-status {
      flex-basis: auto;
    }

    /* A Columns row narrower than 140px is one target, which opens the details (spec 4.1). */
    .column-events > .todo-cell {
      container: todo-cell / inline-size;
    }

    @container todo-cell (width < 140px) {
      .todo-cell .todo-row > .todo-body:not(.todo-body-whole)::after {
        content: none;
      }
      .todo-cell .todo-check {
        display: none;
      }
      .todo-cell .todo-body::before {
        --todo-ring-size: 0.85em;
        content: '';
        flex: none;
        box-sizing: border-box;
        inline-size: var(--todo-ring-size);
        block-size: var(--todo-ring-size);
        margin-inline: 8px 6px;
        font-size: var(--calendar-card-font-size-event, inherit);
        border: 2px solid var(--calendar-card-todo-ring, var(--primary-color));
        border-radius: 50%;
      }
      .todo-cell .todo-completed .todo-body::before {
        border: none;
        background: var(--todo-done-ring, var(--calendar-card-todo-ring, var(--primary-color)));
        --todo-narrow-check: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24'%3E%3Ccircle cx='12' cy='12' r='10' fill='none' stroke='black' stroke-width='4'/%3E%3Cpath d='M7 12l3.5 3.5L17 9' fill='none' stroke='black' stroke-width='2'/%3E%3C/svg%3E");
        -webkit-mask: var(--todo-narrow-check) center / contain no-repeat;
        mask: var(--todo-narrow-check) center / contain no-repeat;
      }
      .todo-cell .todo-read-only .todo-body::before {
        border: none;
        border-radius: 0;
        background: var(--calendar-card-todo-ring, var(--primary-color));
        -webkit-mask: var(--todo-lock-shape) center / contain no-repeat;
        mask: var(--todo-lock-shape) center / contain no-repeat;
      }
      .todo-cell .todo-read-only.todo-completed .todo-body::before {
        background: var(--todo-done-ring, var(--calendar-card-todo-ring, var(--primary-color)));
        clip-path: var(--todo-check-shape);
        -webkit-mask: none;
        mask: none;
      }
    }

    /* Today's overdue entry, "⊙ N" in a small pill on a 12% warning tint, in overdue ink, its words
       out of sight and in its name: on today's date in List and Columns (backlog item 493), under
       the date in List's date column, beside the day number in Columns as in Grid, or under the
       date when the badge won't fit; beside the day's title in the Day Panel and the Day List
       (backlog item 553). */
    .todo-entry {
      position: relative;
      z-index: 2;
      box-sizing: border-box;
      display: flex;
      align-items: center;
      gap: 2px;
      inline-size: max-content;
      min-block-size: 24px;
      margin: 0;
      padding-block: 0;
      padding-inline: 6px;
      border: 0;
      border-radius: 999px;
      background: color-mix(in srgb, var(--warning-color, #ffa600) 12%, transparent);
      color: var(--calendar-card-todo-overdue, var(--todo-overdue-ink));
      font: inherit;
      font-size: 12px;
      font-weight: 500;
      line-height: 1;
      text-align: start;
    }

    button.todo-entry {
      cursor: pointer;
    }

    .todo-entry-glyph {
      flex: none;
      inline-size: 1.2em;
      block-size: 1.2em;
      fill: currentColor;
    }

    .todo-entry .todo-entry-glyph {
      inline-size: 14px;
      block-size: 14px;
    }

    .todo-entry-words {
      position: absolute;
      inline-size: 1px;
      block-size: 1px;
      overflow: hidden;
      clip-path: inset(50%);
      white-space: nowrap;
    }

    /* In the Day Panel's head, between its title and its close button. */
    .day-panel-head > .todo-entry {
      flex: none;
    }

    /* The Day Panel's way back from Overdue's peek to the day under it (backlog item 602), drawn
       only once a day's entry turns that page, so here rather than in the panel's own stylesheet:
       a quiet link in the accent's ink above the page's head, as the event popover's own links
       are, with the panel's buttons' washes. */
    .day-panel-back {
      align-self: flex-start;
      display: inline-flex;
      align-items: center;
      gap: 2px;
      margin-block: -4px -2px;
      margin-inline: -6px 0;
      padding-block: 4px;
      padding-inline: 2px 8px;
      border: 0;
      border-radius: 8px;
      background: none;
      font: inherit;
      font-size: 13px;
      font-weight: 500;
      color: var(--accent-ink);
      cursor: pointer;
    }
    .day-panel-back svg {
      width: 18px;
      height: 18px;
      fill: currentColor;
    }
    .day-panel-back svg:dir(rtl) {
      transform: scaleX(-1);
    }
    @media (hover: hover) {
      .day-panel-back:hover {
        background-image: linear-gradient(var(--hover-wash), var(--hover-wash));
      }
    }
    .day-panel-back:active {
      background-image: linear-gradient(var(--press-wash), var(--press-wash));
    }

    .date-column > .todo-entry-date {
      margin-block: 4px 0;
      margin-inline: auto;
    }

    /* On a Summary day's line it stands at the end, before "+N", which then follows it a little
       closer than snippets follow each other (MARK_CLOSER): as tall as "+N" beside it, whatever size
       the events' text is. */
    .summary-line > .todo-entry-date {
      flex: none;
      margin-block: 1px;
      margin-inline-start: auto;
      min-block-size: max(24px, 1.95em);
      font-size: max(12px, calc(0.86 * var(--calendar-card-font-size-event)));
    }
    .summary-line > .todo-entry-date > .todo-entry-glyph {
      inline-size: max(14px, 1.17em);
      block-size: max(14px, 1.17em);
    }
    .summary-line > .todo-entry-date + .summary-more {
      margin-inline-start: -4px;
    }
    /* What stands in the snippets' place begins the line. */
    .summary-line > .todo-entry-date + .summary-more[data-instead] {
      order: -1;
      margin-inline-start: 0;
    }
    /* What a free day says wraps beside it, inside a word longer than its room. */
    .summary-line:has(> .todo-entry-date) > .summary-empty {
      flex: 1;
      min-inline-size: 0;
      overflow-wrap: anywhere;
      line-height: max(26px, 1.2em);
    }
    /* Over its items the date has both beside it, where it leaves them room. Out of the flow they
       give its row no height, so the row keeps the taller one's: large events under a small date
       would lie under them otherwise, and lose their presses. */
    .summary-day[data-stacked]:has(.todo-entry-date) tr::before {
      content: '';
      float: left;
      inline-size: 0;
      block-size: calc(2px + max(24px, 1.8em));
      font-size: calc(0.93 * var(--calendar-card-font-size-event));
    }
    .summary-day[data-stacked]:has(.todo-entry-date) .summary-cell {
      clear: both;
    }
    .summary-day[data-stacked] .summary-line > .todo-entry-date:not([data-on-line]) {
      position: absolute;
      inset-block-start: 0;
      inset-inline-end: 0;
    }

    /* A Columns day's overdue entry stands beside its day number, as Grid's does. The card
       writes the entry's offset from its day's start as --calendar-card-todo-entry-inline, and
       how far the entry's bottom stands above its date's as
       --calendar-card-todo-entry-rise, and the place it took as data-todo-place (column-entry.ts).
       Its bottom is --todo-entry-drop above the header's: the padding below its date plus the
       rise. Until measured or where the slot is too small, the entry stands under the date in room
       the header keeps for it. The slot is the card's to read: no query here could, and a container
       query would make the day column a container, whose layout containment ends a subgrid in
       Chromium, so today's lanes took rows of their own and fell out of line with every other
       day's (backlog item 508). */
    .day-column > .todo-entry-date {
      --todo-entry-pad: var(--calendar-card-column-header-gap, 8px);
      --todo-entry-drop: calc(var(--todo-entry-pad) + var(--calendar-card-todo-entry-rise, 0px));
      box-sizing: border-box;
      align-self: flex-start;
      block-size: 24px;
      min-inline-size: 24px;
      justify-content: center;
      margin-block: calc(-24px - var(--todo-entry-drop)) var(--todo-entry-drop);
      margin-inline: var(--calendar-card-todo-entry-inline, 0px) 0;
      padding-inline: 3px;
    }

    .day-column:has(> .todo-entry-date:not([data-todo-place='date'])) .column-day-header {
      padding-block-end: calc(var(--calendar-card-column-header-gap, 8px) + 28px);
    }

    /* Keep the date's weather in its own track without reserving space for the overdue entry. */
    .day-column:has(> .todo-entry-date) .column-date-content > .weather,
    .grid-head:has(> .todo-grid-mark) .grid-day-header.today .column-date-content > .weather {
      max-inline-size: 100%;
    }

    /* Where the date is a button of its own, drawn as wide as its number beside the entry, the
       weather's track is no wider, so its room is written (date-line.ts). */
    .day-column:has(> .todo-entry-date) .day-date-words > .weather,
    .grid-head:has(> .todo-grid-mark) .grid-day-header.today .day-date-words > .weather {
      max-inline-size: var(--calendar-card-date-weather-room, 100%);
    }

    /* On a second line under the date the count stands over the names of the day's lanes. */
    .grid-head:has(> .todo-grid-mark.below) .grid-day-named > .grid-lane-heads {
      margin-block-start: 28px;
    }

    /* Beside a date that stays while the day's lanes scroll under it, it stays beside it. */
    ha-card.days-scroll .grid-container.lanes-across > .grid-head > .todo-grid-mark {
      inset-inline-start: calc(
        var(--calendar-card-grid-day-start, 0px) + var(--todo-mark-inline, 0px)
      );
    }

    /* On an opened day the card's heading names the day, so the count has a line of its own over the
       names of its lanes. */
    .grid-head:has(> .todo-grid-mark) .grid-day-named > .grid-day-undated {
      min-block-size: 28px;
    }

    /* A pinned header stays where it is as the events scroll under it, so the entry does too, on
       its date's line (head-pin.ts writes the header's height on the events area). */
    .column-grid[data-pinned] > .day-column > .todo-entry-date {
      position: sticky;
      top: calc(var(--calendar-card-pinned-head-height, 0px) - 24px - var(--todo-entry-drop));
    }

    /* With lanes the whole band stays, and the headers under the week numbers (Columns' band, in
       the card's stylesheet): the entry stays on its date's line too, which ends a pixel above the
       band's foot, over the band as over its header, and under the corner the days scroll past. */
    .column-grid.with-lanes[data-pinned] > .day-column > .todo-entry-date {
      top: calc(var(--calendar-card-pinned-head-height, 0px) - 1px - 24px - var(--todo-entry-drop));
      z-index: 5;
    }

    /* A pinned header's ground covers the 8px a to-do's check target takes before its column, or
       the rings of the rows scrolled under it would show beside it. */
    .column-grid[data-pinned] > .day-column .column-day-header::before {
      inset-inline-start: -8px;
    }

    /* A laned Columns grid lays each day out on its rows: the entry shares the header's. */
    .column-grid.with-lanes > .day-column > .todo-entry-date {
      grid-area: 1 / 1;
    }

    .column-grid.with-lanes > .day-column:has(> .todo-entry-date) .column-day-header {
      grid-area: 1 / 1;
    }

    /* A laned header keeps the lane band's padding below its date, where an unlaned one keeps
       the header gap, and as a grid item the entry stands at its own offset from its day's start,
       at the bottom of the row, as far above it as that padding and the rise. Under the date, its
       header keeps room for it. */
    .column-grid.with-lanes > .day-column > .todo-entry-date {
      --todo-entry-pad: calc(var(--calendar-card-lane-band-pad-bottom) + 1px);
      justify-self: start;
      align-self: end;
      margin-block: 0 var(--todo-entry-drop);
    }

    .column-grid.with-lanes
      > .day-column:has(> .todo-entry-date:not([data-todo-place='date']))
      .column-day-header {
      padding-block-end: calc(var(--calendar-card-lane-band-pad-bottom) + 1px + 28px);
    }

    /* ===== The day line (backlog item 493) =====

       A neutral line through a List or Columns day's items on a card drawing it (the card's
       day-line class, config/day-line.ts): on the events' accent bars' axis, at their width,
       drawn as segments so it never paints over a bar and meets each to-do's ring at its edge,
       above it and below (backlog item 553), stepping back 5px on keyboard focus, clear of the
       focus ring's 2px outline 2px out, with that end round, and with nothing painted behind a
       ring, so a transparent card or a tint shows through it. It
       runs from the day's first item to its last, the overdue count on the date aside, across the
       gaps between items, and breaks between days. Decorative: generated
       content with no text, which ignores the pointer and which assistive technology never
       reads.

       Each item draws the segment above it, over the gap before it where there is one: an
       event's ::before spans the gap alone, since its bar takes its own height; a to-do's spans
       the gap and its row down to its ring, and its ::after from its ring to its row's end,
       unless it is the day's last item. The ring stands on the bar's axis, at the bar's inset
       (4px inside a tinted event, 0 untinted) plus half its width, in its 26px check target.

       The segments end at the ring's own box (backlog item 521): the ring is their anchor, so they
       meet it the same above and below whatever the font, since the ring stands on its title's
       baseline (Rings Beside Words) and where that falls depends on the font's metrics. A Columns
       row too narrow for its check draws its ring before its title, and that ring is the anchor
       there. Where anchors are not supported, they end where a check's ring's box is in the event's
       font, its top the event's padding plus 0.225em, less the row's ink shift, its size 1.15em:
       within half a pixel of a check's ring, and 0.15em short of the narrow ring, which is 0.85em.

       A ring in the Day Panel stands on 2px of the glass's backing (backlog item 513), painted
       with it, so the segment above it is lifted over the row there, as the one below already is
       by coming after it. Elsewhere it stays under the row, beneath the lanes' pinned dates.

       Its color is 20% of the text color (backlog item 538), about 1.5:1 against the card in
       light mode and 1.7:1 in dark: a guide that stays behind the bars, the rings and the text.
       Without color-mix() it is a gray at a third, its share of the 50% the gray stood at when
       the line was 30% of the text. */
    .day-line {
      --day-line-color: var(
        --calendar-card-day-line-color,
        color-mix(in srgb, var(--primary-text-color) 20%, transparent)
      );
      --day-line-ring-gap: 0px;
    }

    /* Where anchors are not supported, a ring's box in its row, raised with its text by the row's
       ink shift (Calendar days, above). */
    .day-line .todo-cell {
      --day-line-ring-top: calc(
        var(--calendar-card-event-spacing, 4px) + 0.225em - var(--todo-ink-shift, 0em)
      );
      --day-line-ring-end: calc(
        var(--calendar-card-event-spacing, 4px) + 1.375em - var(--todo-ink-shift, 0em)
      );
    }

    @supports not (color: color-mix(in srgb, red, blue)) {
      .day-line {
        --day-line-color: var(--calendar-card-day-line-color, rgba(128, 128, 128, 0.33));
      }
    }

    /* Only where events stand apart: a gap row in List, a row gap in Columns. */
    .day-line .day-table.with-event-gap,
    .day-line .month-day-table.with-event-gap,
    .day-line .column-events.with-event-gap {
      --day-line-gap: var(--calendar-card-event-gap, 0px);
    }

    .day-line .column-events > .todo-cell {
      position: relative;
    }

    .day-line .day-table td.event:not(.todo-cell):not(.event-first)::before,
    .day-line .month-day-table td.event:not(.todo-cell):not(.event-first)::before,
    .day-line .column-events > .event:not(.event-first)::before,
    .day-line .day-table td.todo-cell-todo:not(.event-first)::before,
    .day-line .month-day-table td.todo-cell-todo:not(.event-first)::before,
    .day-line .column-events > .todo-cell-todo:not(.event-first)::before,
    .day-line .day-table td.todo-cell-todo:not(.todo-item-last)::after,
    .day-line .month-day-table td.todo-cell-todo:not(.todo-item-last)::after,
    .day-line .column-events > .todo-cell-todo:not(.todo-item-last)::after {
      content: '';
      position: absolute;
      inset-inline-start: var(--calendar-card-event-accent-bar-inset, 0px);
      inline-size: 0;
      border-inline-start: var(--calendar-card-line-width-vertical) solid var(--day-line-color);
      font-size: var(--calendar-card-font-size-event, inherit);
      pointer-events: none;
    }

    .day-line .day-table td.event:not(.todo-cell):not(.event-first)::before,
    .day-line .month-day-table td.event:not(.todo-cell):not(.event-first)::before,
    .day-line .column-events > .event:not(.event-first)::before {
      inset-block-start: calc(-1 * var(--day-line-gap, 0px));
      block-size: var(--day-line-gap, 0px);
    }

    /* Each to-do cell holds one ring, the only anchor of that name its segments can see. */
    .day-line .day-table td.todo-cell .todo-ring,
    .day-line .month-day-table td.todo-cell .todo-ring,
    .day-line .column-events > .todo-cell .todo-ring {
      anchor-name: --todo-day-ring;
    }

    .day-line .day-table td.todo-cell-todo:not(.event-first)::before,
    .day-line .month-day-table td.todo-cell-todo:not(.event-first)::before,
    .day-line .column-events > .todo-cell-todo:not(.event-first)::before {
      position-anchor: --todo-day-ring;
      inset-block: calc(-1 * var(--day-line-gap, 0px))
        calc(100% - var(--day-line-ring-top) + var(--day-line-ring-gap));
      inset-block-end: calc(
        anchor(top, calc(100% - var(--day-line-ring-top))) + var(--day-line-ring-gap)
      );
    }

    .day-line .day-table td.todo-cell-todo:not(.todo-item-last)::after,
    .day-line .month-day-table td.todo-cell-todo:not(.todo-item-last)::after,
    .day-line .column-events > .todo-cell-todo:not(.todo-item-last)::after {
      position-anchor: --todo-day-ring;
      inset-block: calc(var(--day-line-ring-end) + var(--day-line-ring-gap)) 0;
      inset-block-start: calc(anchor(bottom, var(--day-line-ring-end)) + var(--day-line-ring-gap));
    }

    .day-line .todo-cell-todo:has(.todo-ring:focus-visible) {
      --day-line-ring-gap: 5px;
    }

    .day-line .todo-cell-todo:has(.todo-ring:focus-visible)::before {
      border-end-start-radius: 999px;
      border-end-end-radius: 999px;
    }

    .day-line .todo-cell-todo:has(.todo-ring:focus-visible)::after {
      border-start-start-radius: 999px;
      border-start-end-radius: 999px;
    }

    /* A focused ring close under its row's top leaves its segment above no length, so the one
       above it, the row before's, ends round in its place. */
    .day-line
      .day-table
      tr:has(+ tr > td.todo-cell-todo .todo-ring:focus-visible)
      > td.todo-cell-todo::after,
    .day-line
      .month-day-table
      tr:has(+ tr > td.todo-cell-todo .todo-ring:focus-visible)
      > td.todo-cell-todo::after,
    .day-line
      .column-events
      > .todo-cell-todo:has(+ .todo-cell-todo .todo-ring:focus-visible)::after {
      border-end-start-radius: 999px;
      border-end-end-radius: 999px;
    }

    .day-line .month-day-table td.todo-cell-todo::before {
      z-index: 1;
    }

    /* ===== The day line's stem form (backlog items 539, 553) =====

       Under day-stems beside day-line, which the card adds in List and Columns while the layout's
       event_background_opacity is above 0, an event being a box with its bar inset in it, and on
       the Day Panel's and the Day List's rows always, one day's rows needing no line to say which
       day they are (config/day-line.ts). The line keeps out of the events and the gaps between
       them, and each to-do's ring carries it as a stem, as a box carries its bar.

       - Above a ring, a segment only where a to-do comes before it, joining the two rings into one
         line across the gap between them where there is one. After an event, or first in its day,
         a ring stands on the axis alone.
       - Below a ring, the line runs on into the next to-do's where one follows. Otherwise it is a
         stem with a round end that ends at the same place in its own row whatever follows it and
         whatever event_gap says, so it never reaches into a gap the events keep: 4px above the
         row's end, the bar's inset, as a bar ends in its box, beside the row's last line whether
         that holds its time or the end of a title that wraps (backlog item 561). A title of one
         line with no time under it reaches about 0.2em below its ring, whatever the padding, so
         where the text ends within half an em of the ring there is no stem and the ring stands
         bare: its end is then pushed past the ring, which leaves it no length. Where anchors
         are not supported, the row's height stands in for the text's: under 1.875em of text,
         between one line's 1.55em and two lines' 2.75em, is one line.

       Every segment keeps the line's color, width and axis, and forced colors still hide them all
       (the rules there reach these pseudo-elements by their base selectors). */
    .day-line.day-stems .day-table td.event:not(.todo-cell)::before,
    .day-line.day-stems .month-day-table td.event:not(.todo-cell)::before,
    .day-line.day-stems .column-events > .event::before,
    .day-line.day-stems .day-table td.todo-cell-todo::before,
    .day-line.day-stems .month-day-table td.todo-cell-todo::before,
    .day-line.day-stems .column-events > .todo-cell-todo::before {
      content: none;
    }

    .day-line.day-stems .column-events > .todo-cell-todo + .todo-cell-todo::before {
      content: '';
    }

    .day-line.day-stems .day-table tr:has(> td.todo-cell-todo) + tr > td.todo-cell-todo::before,
    .day-line.day-stems
      .day-table
      tr:has(> td.todo-cell-todo)
      + .event-gap-row
      + tr
      > td.todo-cell-todo::before,
    .day-line.day-stems
      .month-day-table
      tr:has(> td.todo-cell-todo)
      + tr
      > td.todo-cell-todo::before,
    .day-line.day-stems
      .month-day-table
      tr:has(> td.todo-cell-todo)
      + .event-gap-row
      + tr
      > td.todo-cell-todo::before {
      content: '';
    }

    .day-line.day-stems .day-table td.todo-cell-todo::after,
    .day-line.day-stems .month-day-table td.todo-cell-todo::after,
    .day-line.day-stems .column-events > .todo-cell-todo::after {
      content: '';
      position: absolute;
      inset-inline-start: var(--calendar-card-event-accent-bar-inset, 0px);
      inline-size: 0;
      border-inline-start: var(--calendar-card-line-width-vertical) solid var(--day-line-color);
      font-size: var(--calendar-card-font-size-event, inherit);
      pointer-events: none;
      position-anchor: --todo-day-ring;
      inset-block: calc(var(--day-line-ring-end) + var(--day-line-ring-gap))
        max(
          var(--calendar-card-event-accent-bar-inset, 4px),
          (1.875em + 2 * var(--calendar-card-event-spacing, 4px) - 100%) * 1000
        );
      inset-block-start: calc(anchor(bottom, var(--day-line-ring-end)) + var(--day-line-ring-gap));
      inset-block-end: max(
        var(--calendar-card-event-accent-bar-inset, 4px),
        (anchor(--todo-day-text bottom) + 0.5em - anchor(--todo-day-ring bottom)) * 1000
      );
      border-end-start-radius: 999px;
      border-end-end-radius: 999px;
    }

    /* Each to-do cell holds one text, by which a stem tells a title of one line from more. */
    .day-line.day-stems .day-table td.todo-cell .todo-text,
    .day-line.day-stems .month-day-table td.todo-cell .todo-text,
    .day-line.day-stems .column-events > .todo-cell .todo-text {
      anchor-name: --todo-day-text;
    }

    /* A time line under the title always gets its stem, however large the title above it. */
    .day-line.day-stems
      .day-table
      td.todo-cell-todo:where(:not(.todo-time-beside):has(.todo-meta))::after,
    .day-line.day-stems
      .month-day-table
      td.todo-cell-todo:where(:not(.todo-time-beside):has(.todo-meta))::after,
    .day-line.day-stems
      .column-events
      > .todo-cell-todo:where(:not(.todo-time-beside):has(.todo-meta))::after {
      inset-block-end: var(--calendar-card-event-accent-bar-inset, 4px);
    }

    .day-line.day-stems .day-table tr:has(+ tr > td.todo-cell-todo) > td.todo-cell-todo::after,
    .day-line.day-stems
      .day-table
      tr:has(+ .event-gap-row + tr > td.todo-cell-todo)
      > td.todo-cell-todo::after,
    .day-line.day-stems
      .month-day-table
      tr:has(+ tr > td.todo-cell-todo)
      > td.todo-cell-todo::after,
    .day-line.day-stems
      .month-day-table
      tr:has(+ .event-gap-row + tr > td.todo-cell-todo)
      > td.todo-cell-todo::after,
    .day-line.day-stems .column-events > .todo-cell-todo:has(+ .todo-cell-todo)::after {
      inset-block-end: 0;
      border-end-start-radius: 0;
      border-end-end-radius: 0;
    }

    /* The ring on the line: its check target centered on the bar's axis. The Day Panel's and the
       Day List's rows have an axis of their own, with or without the line (below). */
    .day-line .day-table td.todo-cell > .todo-row,
    .day-line .column-events > .todo-cell > .todo-row {
      --todo-row-overhang: calc(
        13px - var(--calendar-card-event-accent-bar-inset, 0px) - var(
            --calendar-card-line-width-vertical
          ) /
          2
      );
    }

    /* Keep event text on the ring's title rail when a tint insets both rings and bars. Moving
       the to-do text back instead would run a larger ring into it. */
    .day-line .day-table td.event:not(.todo-cell),
    .day-line .column-events > .event {
      padding-inline-start: calc(
        12px + var(--calendar-card-line-width-vertical) +
          var(--calendar-card-event-accent-bar-inset, 0px)
      );
    }

    /* A Columns row too narrow for its check draws its ring before its title: there, the same
       ring's center, in the event's font. */
    @container todo-cell (width < 140px) {
      .day-line .todo-cell .todo-body::before {
        margin-inline-start: calc(13px - 0.425em);
        anchor-name: --todo-day-ring;
      }
    }

    /* A ring centered on the bar takes half its width before the column's start, its focus ring
       4px more: Columns' body opens by that much there, so nothing inside moves. The :has() form
       outranks the 8px opening a day of to-dos gets without the line, which it replaces. */
    .calendar-card-pro.day-line.column-view .content-container {
      margin-inline-start: -12px;
      padding-inline-start: 12px;
    }

    .calendar-card-pro.day-line.column-view .content-container:has(.column-events > .todo-cell) {
      margin-inline-start: -12px;
      padding-inline-start: 12px;
    }

    /* Where an untinted event's wash reaches further, the body opens by its reach (backlog item
       864). */
    .calendar-card-pro.day-line.todo-days:not(.events-tinted).column-view .content-container {
      margin-inline-start: calc(-1 * max(12px, var(--todo-day-ring-reach)));
      padding-inline-start: calc(max(12px, var(--todo-day-ring-reach)));
    }

    .calendar-card-pro.day-line.todo-days:not(.events-tinted).column-view
      .content-container:has(.column-events > .todo-cell) {
      margin-inline-start: calc(-1 * max(12px, var(--todo-day-ring-reach)));
      padding-inline-start: calc(max(12px, var(--todo-day-ring-reach)));
    }

    /* In lanes a ring stands in that place too, and the line before a lane, or before a day of
       Columns' lanes, is as far from the bar as the events keep from it: the ring would reach into
       it, or within a pixel of it. The line stands in the middle of the gap, and the padding keeps
       an event max((gap - rule) / 2, 8px - (rule - 1px) / 2) from it on either side, the padding
       counting a line as 1px wide. So a lane's start moves only by what the ring needs beyond that
       to keep 1.5px from the line: nothing at the default event size in a tinted event, whose bar
       stands 4px in, or without the day line, and a little over half a pixel in an untinted one. A
       wider line (the rail before the first lane is 1px where the rule between lanes is none), a
       larger event font and a larger linked calendar's text_scale (the largest the
       card draws a to-do at, --todo-day-ring-scale) take their share; Columns' line is the widest
       of its rules (--todo-day-rule-width). The ring and its title stand left of the events' box,
       as far as the box's gap leaves them, and a title still starts where an event's does, since
       both are placed from the box. Every lane alike, whether it holds a to-do or not, so the
       lanes and the titles in them line up (backlog items 619 and 699). Add 4px for the wash
       only when the card puts to-dos on its days, and in an untinted List more where a wide line
       leaves an event less than the wash's reach from it, so the wash keeps 4px from the line
       (backlog item 864). The fit counts all of it (ViewConfig.laneStartRoomPx). */
    .todo-days .lane-matrix,
    .todo-days .column-grid.with-lanes {
      --calendar-card-lane-start-room: calc(4px + var(--calendar-card-todo-lane-start-room));
    }

    .todo-days:not(.events-tinted) .lane-matrix {
      --calendar-card-lane-start-room: calc(
        max(
          4px + var(--calendar-card-todo-lane-start-room),
          var(--calendar-card-wash-reach) + 4px - var(--todo-day-lane-away)
        )
      );
    }

    /* How far the padding keeps an event from the line before it, counting the line as 1px. */
    .todo-days .lane-matrix {
      --todo-day-lane-away: max(
        (var(--calendar-card-lane-gap) - max(1px, var(--calendar-card-lane-separator-width, 1px))) /
          2,
        8px - (max(1px, var(--calendar-card-lane-separator-width, 1px)) - 1px) / 2
      );
    }

    .todo-days .lane-matrix {
      --calendar-card-todo-lane-start-room: max(
        0px,
        calc(
          0.575 * var(--todo-day-event-size, 14px) * var(--todo-day-ring-scale, 1) - 5px +
            1.5px - max(
              (
                  var(--calendar-card-lane-gap) - max(
                      1px,
                      var(--calendar-card-lane-separator-width, 1px)
                    )
                ) /
                2,
              8px - (max(1px, var(--calendar-card-lane-separator-width, 1px)) - 1px) / 2
            )
        )
      );
    }

    .todo-days.day-line .lane-matrix {
      --calendar-card-todo-lane-start-room: max(
        0px,
        calc(
          0.575 * var(--todo-day-event-size, 14px) *
            var(--todo-day-ring-scale, 1) - var(--calendar-card-event-accent-bar-inset, 0px) - var(
              --calendar-card-line-width-vertical
            ) /
            2 +
            1.5px - max(
              (
                  var(--calendar-card-lane-gap) - max(
                      1px,
                      var(--calendar-card-lane-separator-width, 1px)
                    )
                ) /
                2,
              8px - (max(1px, var(--calendar-card-lane-separator-width, 1px)) - 1px) / 2
            )
        )
      );
    }

    .todo-days .column-grid.with-lanes {
      --calendar-card-todo-lane-start-room: max(
        0px,
        calc(
          0.575 * var(--todo-day-event-size, 14px) * var(--todo-day-ring-scale, 1) - 5px +
            1.5px - max(
              (var(--calendar-card-column-gap) - var(--todo-day-rule-width, 1px)) / 2,
              8px - (var(--todo-day-rule-width, 1px) - 1px) / 2
            )
        )
      );
    }

    .todo-days.day-line .column-grid.with-lanes {
      --calendar-card-todo-lane-start-room: max(
        0px,
        calc(
          0.575 * var(--todo-day-event-size, 14px) *
            var(--todo-day-ring-scale, 1) - var(--calendar-card-event-accent-bar-inset, 0px) - var(
              --calendar-card-line-width-vertical
            ) /
            2 +
            1.5px - max(
              (var(--calendar-card-column-gap) - var(--todo-day-rule-width, 1px)) / 2,
              8px - (var(--todo-day-rule-width, 1px) - 1px) / 2
            )
        )
      );
    }

    /* The today indicator, where its position is unwritten, within the date (day-line.ts): a box
       over the cell's width and the date's height, which its percentages read. */
    .day-line .day-anchor {
      position: relative;
      margin-inline: calc(-1 * var(--day-anchor-start, 8px)) calc(-1 * var(--day-anchor-end, 12px));
      padding-inline: var(--day-anchor-start, 8px) var(--day-anchor-end, 12px);
    }

    .day-line .lane-matrix > .lane-day > .date-column {
      --day-anchor-end: calc(12px - var(--calendar-card-lane-gap));
    }

    /* A to-do's row between events ends their run, as the day's edge does: a tinted
       event beside it rounds that side's corners, its bar kept clear of the curve. Untinted, the
       bar stays flush with the row, as a joined day's bars are. */
    .event-run-start {
      border-start-start-radius: var(--calendar-card-event-accent-side-radius, 0px);
      border-start-end-radius: var(--calendar-card-event-border-radius);
    }

    .event-run-end {
      border-end-start-radius: var(--calendar-card-event-accent-side-radius, 0px);
      border-end-end-radius: var(--calendar-card-event-border-radius);
    }

    .event-run-start > .event-accent-bar {
      inset-block-start: max(
        var(--calendar-card-event-accent-bar-inset, 0px),
        calc(var(--calendar-card-event-accent-side-radius, 0px) - 4px)
      );
    }

    .event-run-end > .event-accent-bar {
      inset-block-end: max(
        var(--calendar-card-event-accent-bar-inset, 0px),
        calc(var(--calendar-card-event-accent-side-radius, 0px) - 4px)
      );
    }

    /* ===== The Day Panel's and the Day List's rows (backlog item 553) =====

       One axis down the rows while the card's lists put to-dos on its days (the card's day-axis
       class, config/day-line.ts), on every day alike, whatever it holds, and whether the card
       draws the day line or not: each to-do's ring centered
       on it, its start edge on the rows' start edge, where the day's title starts; each event's
       accent bar centered on it too, in its box where events are tinted; and every title, an
       event's, a to-do's and "+N more"'s, 13px past it, half a check target. The line, where the
       card draws it, is only the to-dos' stems (day-stems): nothing runs between events, or from an
       event to a to-do, so each bar keeps its own calendar's color. The staged copy the Day List is
       fitted from takes the same rules, so the rows it measures are the rows it draws.

       The axis is half a ring, which is 1.15em in the event font (.todo-check). The boxes that stand
       on it are in the rows' own font, an event's cell and bar and a to-do's row, where a font size
       is no length: a percentage there is of a width and a keyword nothing. So the card writes the
       event font size on the rows as a length in their font (--todo-day-event-size,
       DayLine.eventSizeLength), and a stem, in the event font as the ring is, takes half its own
       em. "+N more" is in the time font, where an event size in em or % is a pixel or two off the
       titles' rail; in px it is exact. */
    .day-axis {
      --todo-day-axis: calc(0.575 * var(--todo-day-event-size, 14px));
    }

    /* The bar stands on the axis, inside the row, rather than flush on its start edge, so the
       row has no straight edge for that side's corners to run along: they round as the far side's
       do, and the hover wash and the focus ring, which take the row's corners, are one shape at
       both ends (backlog item 752). A tinted row's are already round. The bar's ends keep the
       insets they had, read from the card's own corner on its side through the table: a rounded
       theme would otherwise keep them clear of a curve they are already inside of, and a large
       corner left no bar in a short row. */
    .day-axis .month-day-table {
      --todo-day-bar-side-radius: var(--calendar-card-event-accent-side-radius, 0px);
    }

    .day-axis .month-day-table td.event:not(.todo-cell) {
      --calendar-card-event-accent-side-radius: var(--calendar-card-event-border-radius);
      padding-inline-start: calc(var(--todo-day-axis) + 13px);
    }

    .day-axis .month-day-table td.event:not(.todo-cell) > .event-accent-bar {
      --calendar-card-event-accent-side-radius: var(--todo-day-bar-side-radius);
      inset-inline-start: calc(var(--todo-day-axis) - var(--calendar-card-line-width-vertical) / 2);
    }

    .day-axis .month-day-table td.todo-cell > .todo-row {
      --todo-row-overhang: calc(13px - var(--todo-day-axis));
    }

    /* A to-do of one line stands as tall as an event of one line, so the rows keep one pitch
       however the day mixes them. */
    .day-axis .month-day-table td.todo-cell-todo > .todo-row {
      min-block-size: calc(
        2 * var(--calendar-card-event-spacing, 4px) + 1.6 * var(--todo-day-event-size, 14px)
      );
    }

    .day-axis.day-line .month-day-table td.todo-cell-todo::before,
    .day-axis.day-line .month-day-table td.todo-cell-todo::after {
      inset-inline-start: calc(0.575em - var(--calendar-card-line-width-vertical) / 2);
    }

    .day-axis .month-day-list-more {
      padding-inline-start: calc(var(--todo-day-axis) + 13px);
    }

    /* A wide month's to-do line: the event line's own box, a ring where its bar would be. Its gap
       is a fixed 4px, as an event line's spacings are, so what follows it can take it back to the
       pixel in whatever font it is set in (backlog items 679, 680). */
    .todo-line {
      --todo-line-gap: 4px;
      gap: var(--todo-line-gap);
      padding-inline-start: 2px;
      cursor: pointer;
    }

    /* A list's label in a line's label run, set as an event's calendar label is (backlog item
       679): its parts are the run's own, each with the 4px every kind of label holds at its end,
       and the line's gap after it is taken back. Its own box took the run's 4px on top of its
       picture's, and the gap then added a third, the title 8px further from it than an event's. */
    .month-line-label > .todo-label {
      display: contents;
    }

    .todo-line > .month-line-label {
      margin-inline-end: calc(-1 * var(--todo-line-gap));
    }

    /* The time stands as far from the title as an event's does, its 4px, the line's gap taken
       back as the label's is (backlog item 680). It keeps the times' own size and box, so a rule
       sizing an event's time sizes a to-do's alike. */
    .todo-line > .month-line-time {
      margin-inline-start: calc(4px - var(--todo-line-gap));
    }

    .todo-line-ring {
      --todo-ring-size: 0.85em;
      display: grid;
      place-items: center;
      flex: none;
      box-sizing: border-box;
      inline-size: var(--todo-ring-size);
      block-size: var(--todo-ring-size);
      border: 1.5px solid var(--calendar-card-todo-ring, var(--secondary-text-color));
      border-radius: 50%;
    }

    /* Laid over the ring rather than in it, as a view's check is: an in-flow check would give the
       ring its baseline, and a checked ring would drop 0.17em below its title. A hovered one draws
       no check, only the disc every checkbox draws (backlog item 731). */
    .todo-line-ring.done::before {
      content: '';
      position: absolute;
      inset: 0;
      margin: auto;
      inline-size: 0.52em;
      block-size: 0.52em;
      clip-path: var(--todo-check-shape);
      background: var(--calendar-card-todo-ring, var(--secondary-text-color));
    }

    /* A read-only to-do draws no ring, since a ring is what a press checks off: a lock stands in its
       place, at its height and in its color, and once done its check alone, a little larger. */
    .todo-ring.locked,
    .todo-line-ring.locked {
      border: none;
    }

    .todo-ring.locked::before,
    .todo-line-ring.locked::before {
      content: '';
      position: absolute;
      inset: 0;
      margin: auto;
      inline-size: 100%;
      block-size: 100%;
      background: var(--calendar-card-todo-ring, var(--secondary-text-color));
      opacity: 1;
      transform: none;
      clip-path: none;
      -webkit-mask: var(--todo-lock-shape) center / contain no-repeat;
      mask: var(--todo-lock-shape) center / contain no-repeat;
    }

    /* A marker for several to-dos, whose press opens them all: a list's lines, no one's color. */
    .todo-line-ring.group {
      border: none;
    }

    .todo-line-ring.group::before {
      content: '';
      position: absolute;
      inset: 0;
      margin: auto;
      background: var(--secondary-text-color);
      -webkit-mask: var(--todo-group-shape) center / contain no-repeat;
      mask: var(--todo-group-shape) center / contain no-repeat;
    }

    .todo-ring.locked.done::before,
    .todo-line-ring.locked.done::before {
      inline-size: 75%;
      block-size: 75%;
      background: var(--todo-done-ring, var(--calendar-card-todo-ring));
      clip-path: var(--todo-check-shape);
      -webkit-mask: none;
      mask: none;
    }

    /* The track of an overdue entry gone with a status, held at its height, unseen (spec 4.5). */
    .todo-month-strut {
      visibility: hidden;
    }

    /* An overdue line says so in its title's ink alone, with no mark (decision A33). */
    .todo-line.todo-overdue .month-line-title,
    .todo-entry-line {
      color: var(--calendar-card-todo-overdue, var(--todo-overdue-ink));
    }

    .todo-line.todo-completed .month-line-title {
      color: var(--calendar-card-todo-completed-ink, var(--todo-done-ink));
    }

    .todo-entry-line {
      background: color-mix(in srgb, var(--warning-color, #ffa600) 12%, transparent);
    }

    .todo-entry-line .todo-entry-glyph {
      inline-size: 1em;
      block-size: 1em;
    }

    .todo-entry-line .month-line-title {
      color: inherit;
      font-weight: var(--calendar-card-font-weight-event, 500);
    }

    /* The date-row mark, opposite the numeral: today's overdue entry, a 24px target of its own.

       It spans its cell, taking no press of its own, and ends before an unseen copy of the date's
       room (.todo-mark-room): the date's 11.5px end padding, a 1st's month name in the month's
       size and today's tile in the day's, each laid out in the size the date's own part takes,
       whatever unit the card sets it in. It takes the time's size.

       The date comes first (backlog item 1099). Where the two don't fit side by side the entry gives
       up its number, which wraps onto a line of its own, out of sight. Where there is no room for its
       glyph either, the copy wraps, onto a line that is as tall as this and goes on top, so the entry
       falls below what shows. The day's name for a screen reader goes on saying it. */
    .todo-month-mark {
      z-index: 1;
      display: flex;
      flex-wrap: wrap-reverse;
      align-items: center;
      align-content: flex-end;
      align-self: stretch;
      justify-self: stretch;
      /* The date alone makes the row as tall as it is, whatever falls below here. */
      contain: size;
      gap: 0 4px;
      min-inline-size: 0;
      padding-inline: 5px 11.5px;
      overflow: hidden;
      line-height: 1;
      color: var(--secondary-text-color);
      white-space: nowrap;
      pointer-events: none;
    }

    /* The keyboard on it has to see it. */
    .todo-month-mark:focus-within {
      flex-wrap: nowrap;
      overflow: visible;
    }

    .todo-mark-room {
      display: flex;
      flex: none;
      order: 2;
      block-size: 100%;
      margin-inline-start: auto;
      visibility: hidden;
    }

    /* In the heaviest weight, whatever weight the date's month takes (today_date_font_weight among
       them), so the copy is never narrower than the name it stands for. */
    .todo-mark-room-month {
      font-size: var(--calendar-card-font-size-month);
      font-weight: 1000;
      white-space: pre;
    }

    .todo-mark-room-day {
      inline-size: calc(0.15em + max(1.5em, 1.45 * var(--calendar-card-text-em, 1em)));
      font-size: var(--calendar-card-font-size-day);
    }

    /* In a week's first cell, after the row's week number (.month-week-number), whose text it
       holds, unseen, in the number's size: the number's 8.5px start padding less the mark's 5px,
       then the mark's gap. */
    .todo-month-mark[data-week]::before {
      content: attr(data-week);
      flex: none;
      padding-inline-start: 3.5px;
      font-size: var(--calendar-card-week-number-font-size);
      line-height: 1.2;
      visibility: hidden;
    }

    /* As wide as its glyph where it has to be, and as its number needs where there is room: a target of
       24px with it, and what is left of that in a narrow day. */
    .todo-mark-overdue {
      display: inline-flex;
      flex: 1 1 auto;
      flex-wrap: wrap;
      align-items: center;
      justify-content: flex-start;
      gap: 0 2px;
      inline-size: 1.1em;
      min-inline-size: 0;
      max-inline-size: max-content;
      block-size: max(24px, 1.1em);
      overflow: hidden;
      font-size: var(--calendar-card-font-size-time, 0.8em);
      color: var(--calendar-card-todo-overdue, var(--todo-overdue-ink));
    }

    /* Its hover and press wash it in the corners a day's "+N more" takes. */
    .todo-mark-overdue[role='button'] {
      border-radius: 4px;
      cursor: pointer;
      pointer-events: auto;
    }

    .todo-mark-overdue .todo-entry-glyph {
      inline-size: 1.1em;
      block-size: 1.1em;
      margin-block: calc((max(24px, 1.1em) - 1.1em) / 2);
    }

    /* Its own height rather than the mark's, which a device enlarging text would double. */
    .todo-mark-overdue-n {
      min-inline-size: calc(max(24px, 1.1em) - 1.1em - 2px);
      line-height: 1;
    }

    /* Today's entry beside the Day List's title, never inside its add button: drawn after the
       header, not around it (backlog item 507), so the list lays the two out side by side as a
       grid while it holds one, the rows' box under both taking the rest of the list, as in its
       column. At the top: the entry, 24px tall, centers on the title's line, which its 2px above
       and 1.2em hold; aligned by baselines it pushed the title down. The entry's own line, the
       second, holds nothing and takes no room until the entry moves to it. */
    .month-day-list:has(> .todo-dl-after) {
      --todo-dl-gap: 8px;
      display: grid;
      grid-template-columns: minmax(0, 1fr) auto;
      grid-template-rows: auto auto auto minmax(0, 1fr);
    }

    /* The rule under the name and the entry both. */
    .month-day-list:has(> .todo-dl-after)::before {
      grid-area: 3 / 1 / auto / -1;
    }

    .month-day-list:has(> .todo-dl-after) > .month-day-list-header {
      grid-area: 1 / 1;
      align-self: start;
      min-inline-size: 0;
    }

    /* In the list beside a small month the entry has a line of its own under today's name, which
       stays at the top while it scrolls away under it. */
    .month-days .month-day-list:has(> .todo-dl-after) {
      display: block;
    }

    .month-days .month-day-list > .todo-dl-after {
      position: relative;
      z-index: 0;
      margin-block: 6px 4px;
      margin-inline-start: 0;
    }

    /* Under a small month, whose list has no such line to spare: in the heading, between the name and
       the button that folds the month, and staying at the top with them. A box after the heading, drawn
       over it, so it takes no room of its own (calendar.ts, placeInHeading). */
    .month-under .month-day-list:has(> .todo-dl-after) .month-day-list-header {
      padding-inline-end: calc(
        var(--calendar-card-month-fold-room, 0px) + var(--todo-dl-room, 0px)
      );
    }

    .month-under .month-days .month-day-list > .todo-dl-after {
      position: sticky;
      top: 0;
      z-index: 2;
      align-items: center;
      box-sizing: border-box;
      block-size: var(--calendar-card-month-foot);
      margin-block: calc(-1 * var(--todo-dl-head, 37px))
        calc(var(--todo-dl-head, 37px) - var(--calendar-card-month-foot));
      margin-inline: auto var(--calendar-card-month-fold-room, 0px);
    }

    /* The way back stands over that line. */
    .month-under .month-days-covered .month-day-list > .todo-dl-after:not([data-under]) {
      visibility: hidden;
    }

    /* Where the three do not share it, under the name, over the heading's rule. */
    .month-under
      .month-day-list:has(> .todo-dl-after[data-under])
      .month-day-list-heading
      > .month-day-list-header {
      min-height: calc(var(--calendar-card-month-foot) + 26px);
      padding-block-end: 26px;
      padding-inline-end: var(--calendar-card-month-fold-room, 0px);
    }

    .month-under .month-days .month-day-list > .todo-dl-after[data-under] {
      top: calc(var(--todo-dl-head, 63px) - 31px);
      block-size: 24px;
      margin-block: -31px 7px;
      margin-inline: 0 auto;
    }

    /* And in one day's list there, whose name is in line with the weekday names and has no room
       for the entry over it. */
    .month-side > .month-day-list:has(> .todo-dl-after)::before {
      grid-row: 2;
    }

    .month-side > .month-day-list:has(> .todo-dl-after) > .month-day-list-header {
      grid-column: 1 / -1;
    }

    .month-side > .month-day-list > .todo-dl-after {
      grid-area: 3 / 1 / auto / -1;
      justify-self: start;
      margin-block: 6px 4px;
      margin-inline-start: 0;
    }

    /* Its gap to the title its own, so the header keeps the whole line once the entry leaves it.
       As wide as it draws wherever it stands, so placing it never changes what placed it. */
    .month-day-list > .todo-dl-after {
      grid-area: 1 / 2;
      align-self: start;
      display: flex;
      inline-size: max-content;
      margin-inline-start: var(--todo-dl-gap);
    }

    /* Under the title where the title, at its least, and the entry do not share the line, as the
       to-dos measure them, the entry as wide as it draws (calendar.ts, placeBeside). */
    .month-day-list > .todo-dl-after[data-under] {
      grid-area: 2 / 1 / auto / -1;
      justify-self: start;
      margin-inline-start: 0;
    }

    .month-day-list:has(> .todo-dl-after[data-under]) > .month-day-list-header {
      grid-column: 1 / -1;
    }

    .month-day-list:has(> .todo-dl-after) > .month-day-list-rows {
      grid-area: 4 / 1 / auto / -1;
    }

    .todo-dl-today {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      color: var(--secondary-text-color);
    }

    /* "Today ·" before the count on another day, at the size of a time, the count's own. */
    .todo-dl-today-word {
      font-size: var(--calendar-card-font-size-time, 12px);
    }

    /* ----- Grid (spec 4.4) ----- */

    /* A date-only to-do's pill in the all-day band, and a timed one's marker at its minute: a
       banner's shape with a neutral wash where a banner takes its calendar's color, and a ring
       before the title. One line; the title gives way first. */
    .todo-grid-pill,
    .todo-grid-marker,
    .todo-grid-strut {
      display: flex;
      align-items: center;
      gap: 0.3em;
      box-sizing: border-box;
      min-inline-size: 0;
      margin: 0;
      padding: 1px 6px;
      border: 0;
      border-radius: 999px;
      background: var(
        --calendar-card-todo-marker,
        color-mix(in srgb, var(--secondary-text-color) 14%, transparent)
      );
      /* A color written for Grid's titles; its own, each event's calendar's, is no to-do's, and the
         card then holds the text color here (generateCustomPropertiesObject). */
      color: var(--calendar-card-color-event, var(--primary-text-color));
      line-height: 1.4;
      white-space: nowrap;
      text-align: start;
      cursor: pointer;
    }

    /* A button's font, undone, in the weight of the titles around it, as an event's in the same
       layout (backlog item 680): the title and what follows it take it from here. Held at no
       specificity, as the font it undoes was a button's: a card-mod rule naming the pill, the
       marker or its title sets their weight, as it did before they read the property. */
    :where(.todo-grid-pill),
    :where(.todo-grid-marker),
    :where(.todo-grid-strut) {
      font: inherit;
      font-weight: var(--calendar-card-font-weight-event, 500);
    }

    /* A list's label in the line's own weight, as an event's calendar label is beside a title in
       the titles' weight (backlog items 679, 680). */
    :where(.todo-grid-label) {
      font-weight: normal;
    }

    /* A marker's label keeps the text color beside a title in a color written for it, as a timed
       event's does; a pill's takes the title's, as a banner's does. */
    .todo-grid-marker:not(.todo-completed) > .todo-grid-label {
      color: var(--primary-text-color);
    }

    .todo-grid-pill,
    .todo-grid-strut {
      font-size: var(--calendar-card-font-size-event);
    }

    /* The row an entry left with its last overdue to-do, held at the entry's height, unseen: the
       entry's box, glyph and line, drawn nowhere and taking no press. */
    .todo-grid-strut {
      visibility: hidden;
      pointer-events: none;
    }

    .todo-grid-title {
      flex: 0 1 auto;
      min-inline-size: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* scroll_long_titles: a marker's title is an event's scrolling one, in the card's own classes and
       motion (grid.ts), on the marker's one line and in its ink. */
    .todo-grid-scrolls > .todo-grid-title {
      display: block;
      padding: 0;
      font: inherit;
      color: inherit;
      white-space: nowrap;
    }

    /* A marker fitted to its title (marker-fit.ts): the title keeps room for its start, and grows from
       there to its own length, so nothing beside it is cut while it has more. One that scrolls
       needs a first letter and the cut; one that stands still, about four letters where there is
       room for them. Its list's words are cut at their end; then the marker gives up what the marks
       say, in that file's order. */
    .todo-grid-marker[data-yields~='fit'] > .todo-grid-title {
      flex: 1 0 clamp(2em, 40%, 4em);
      max-inline-size: max-content;
    }

    .todo-grid-scrolls[data-yields~='fit'] > .todo-grid-title {
      flex-basis: 2em;
    }

    .todo-grid-marker[data-yields~='fit'] > .todo-grid-label > .todo-label {
      min-inline-size: 0;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    /* The gap after its last words stands outside what cuts them, so a cut label keeps it. */
    .todo-grid-marker[data-yields~='fit'] > .todo-grid-label:has(.calendar-label:last-child) {
      margin-inline-end: calc(4px - 0.3em);
    }

    .todo-grid-marker[data-yields~='fit']
      > .todo-grid-label
      > .todo-label
      > .calendar-label:last-child {
      margin-inline: 0;
    }

    .todo-grid-marker[data-yields~='count'] .todo-grid-more,
    .todo-grid-marker[data-yields~='label'] > .todo-grid-label,
    .todo-grid-marker[data-yields~='more'] > .todo-grid-extra,
    .todo-grid-marker[data-yields~='priority'] > .todo-priority {
      display: none;
    }

    .todo-grid-marker[data-yields~='count'] > .todo-grid-extra::after {
      content: attr(data-few);
      direction: ltr;
      unicode-bidi: isolate;
    }

    /* No room for a title beside the ring: as it is drawn unfitted, with nothing past its edge. Its
       target reaches a pixel above and below it, which only clip leaves alone. */
    .todo-grid-marker[data-yields~='none'] {
      overflow: hidden;
      overflow-x: clip;
      overflow-y: visible;
    }

    .todo-grid-marker[data-yields~='none'] > .todo-grid-title {
      text-overflow: ellipsis;
    }

    .todo-grid-marker[data-yields~='none'] .event-title-scroll {
      display: inline;
      animation: none !important;
      transform: none !important;
    }

    /* An icon holds its place before Home Assistant has drawn it, as the marker is measured then. */
    .todo-grid-marker > .todo-grid-label .label-icon {
      min-inline-size: var(--mdc-icon-size);
    }

    .todo-grid-extra {
      flex: none;
      color: var(--secondary-text-color);
    }

    /* Each day's markers, over its time plane: the day body's own cell, its size to the pixel,
       taking no press but its markers'. Its font is its body's, the one an event block has, so a
       marker's place, an event block's at its minute written by the card (placeAtMinute in
       grid.ts), resolves a length in em as the block's does; held inside the plane by no height of
       its own, one that would cross the plane's end is counted instead. */
    .todo-grid-day {
      position: relative;
      z-index: 1;
      min-inline-size: 0;
      pointer-events: none;
      --calendar-card-grid-block-min-height: 0px;
    }

    .todo-grid-at {
      position: absolute;
    }

    /* A new event being drawn hides the markers it covers, as it hides the events: they stay where
       they are beneath it until it is saved (backlog item 1128). One a drag moves floats higher
       still, over the now line (.grid-new-event[data-lifted]). */
    .grid-new-event > .grid-event,
    .grid-new-event > .grid-event-backdrop {
      z-index: 2;
    }

    /* Between a size the observer reports and the measurement it waits a frame for. */
    .todo-grid-day[data-stale] {
      visibility: hidden;
    }

    /* Its place's whole width, in the events' size; an event block's corner. */
    .todo-grid-marker {
      position: relative;
      inline-size: 100%;
      padding-inline: 4px;
      border-radius: 4px;
      pointer-events: auto;
    }

    /* The to-do an open add form is adding, drawn as it will be: no press lands on it, as none
       lands on the new event's block in its place (backlog item 930). */
    .todo-grid-pill[data-add-draft],
    .todo-grid-marker[data-add-draft] {
      pointer-events: none;
    }

    /* A to-do a drag carries (backlog item 1129): over what it passes, which shows through a
       marker's and a pill's own wash, so it is drawn on the card's ground, ringed in its list's
       color as an event carried is in its own. What it is lifted from fades where it was. */
    .grid-new-event > .todo-grid-at {
      --calendar-card-grid-block-min-height: 0px;
    }

    .grid-new-event > .todo-grid-at,
    .grid-new-event > .todo-grid-pill {
      z-index: 3;
    }

    .grid-new-event .todo-grid-marker,
    .grid-new-event .todo-grid-pill {
      background:
        linear-gradient(var(--todo-carried-wash), var(--todo-carried-wash)),
        var(--calendar-card-background-color, var(--card-background-color));
      box-shadow: 0 0 0 1px var(--calendar-card-todo-ring);
      --todo-carried-wash: var(
        --calendar-card-todo-marker,
        color-mix(in srgb, var(--secondary-text-color) 14%, transparent)
      );
      pointer-events: none;
    }

    .todo-grid-pill[data-move-origin],
    .todo-grid-marker[data-move-origin] {
      opacity: 0.35;
    }

    /* A finger held on one lifts it, and neither selects its words nor opens a callout. */
    .todo-grid-pill,
    .todo-grid-marker {
      -webkit-touch-callout: none;
      -webkit-user-select: none;
      user-select: none;
    }

    /* A marker's height, and its probe's: the box a measurement reads is the one drawn. */
    .todo-grid-marker,
    .todo-grid-probe-box {
      block-size: max(22px, 1.6em);
      font-size: var(--calendar-card-font-size-event);
    }

    /* Its line centered in it, as a pill's is in its own: a marker is taller than its line, for its
       target (spec 4.4), and its title, on its baseline, starts at the top, which set the line up
       to 2px high (backlog item 601). Its box keeps its height, which its probe measures. */
    @supports (block-size: 1lh) {
      .todo-grid-marker {
        padding-block: max(1px, (max(22px, 1.6em) - 1lh) / 2);
      }
    }

    /* Where each marker would be, unseen and taking nothing, so its box is read before it is
       drawn: clipped to the plane, so a probe past its end, whose to-do is counted instead, adds no
       scroll to the card; clip, and hidden where clip is unknown, which is a scroll box. */
    .todo-grid-probes {
      position: absolute;
      inset: 0;
      overflow: hidden;
      overflow: clip;
      visibility: hidden;
      pointer-events: none;
    }

    .todo-grid-probe-box,
    .todo-grid-probe-gap {
      display: block;
    }

    /* Its clearance above, as a height, which a font changes through an em. */
    .todo-grid-probe-gap {
      block-size: var(--calendar-card-grid-block-gap-above);
    }

    /* Its target, a pixel above and below its box: at least 24px tall (spec 4.4). */
    .todo-grid-marker::before {
      content: '';
      position: absolute;
      inset: -1px 0;
    }

    /* Keep the ring above the invisible target, where its mouse hover stays visible. */
    .todo-grid-marker > .todo-line-ring {
      position: relative;
    }

    .todo-grid-pill.todo-overdue .todo-grid-title,
    .todo-grid-marker.todo-overdue .todo-grid-title {
      color: var(--calendar-card-todo-overdue, var(--todo-overdue-ink));
    }

    /* A check-off left unsaved or unconfirmed: the error ink of a row's line under its title. */
    .todo-line.todo-unsaved .month-line-title,
    .todo-grid-pill.todo-unsaved .todo-grid-title,
    .todo-grid-marker.todo-unsaved .todo-grid-title {
      color: var(--todo-error-ink);
    }

    /* Completed: the title takes the completed ink, and the ring its dot (spec 4.1). The wash stays,
       so a checked pill or marker keeps the box every to-do has in Grid, as a past event keeps its
       block; without it, a checked marker read as a stray ring and title on the plane (backlog
       item 601). */
    .todo-grid-pill.todo-completed,
    .todo-grid-marker.todo-completed {
      color: var(--calendar-card-todo-completed-ink, var(--todo-done-ink));
    }

    .todo-grid-entry {
      background: color-mix(in srgb, var(--warning-color, #ffa600) 12%, transparent);
      color: var(--calendar-card-todo-overdue, var(--todo-overdue-ink));
      font-weight: var(--calendar-card-font-weight-event, 500);
    }

    .todo-grid-entry .todo-entry-glyph {
      flex: none;
      inline-size: 1em;
      block-size: 1em;
    }

    /* Today's overdue entry where the band has no row for it: a 24px target beside the number or
       on a second line below the date; the card's measurement says which. Above the
       date's own box, which spans its header at z-index 2 and would take every press on its line;
       the mark takes none but its button's. */
    .todo-grid-mark {
      z-index: 3;
      display: flex;
      align-items: center;
      align-self: start;
      justify-self: start;
      gap: 2px;
      min-inline-size: 0;
      font-size: var(--calendar-card-font-size-time, 0.8em);
      line-height: 1;
      color: var(--secondary-text-color);
      white-space: nowrap;
      pointer-events: none;
    }

    /* On the second line it wraps within its own column, so a cramped day's never reaches the next
       day's; the card bounds it to the column (grid.ts). Too wide for it, its glyph wraps above its
       number. */
    .todo-grid-mark.below {
      flex-wrap: wrap;
    }

    .todo-grid-mark.below > * {
      flex-wrap: wrap;
      max-inline-size: 100%;
    }

    .todo-grid-overdue {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 2px;
      min-inline-size: 24px;
      min-block-size: 24px;
      margin: 0;
      padding: 0 3px;
      border: 0;
      border-radius: 12px;
      background: none;
      color: inherit;
      font: inherit;
      cursor: pointer;
      pointer-events: auto;
    }

    .todo-grid-overdue {
      color: var(--calendar-card-todo-overdue, var(--todo-overdue-ink));
      background: color-mix(in srgb, var(--warning-color, #ffa600) 12%, transparent);
    }

    span.todo-grid-overdue {
      cursor: default;
      pointer-events: none;
    }

    /* Its place held, unseen, while its last overdue to-do's check-off is not yet confirmed. */
    .todo-grid-held {
      visibility: hidden;
    }

    /* One day's lane counts its own beside its name while three letters of that still fit, else on
       the line under it (backlog item 773). */
    .grid-lane-heads > .lane-header:has(> .todo-lane-mark) {
      display: flex;
      flex-flow: row wrap;
      align-content: flex-start;
      justify-content: flex-start;
    }

    .lane-header:has(> .todo-lane-mark) > .lane-name {
      flex: 1 1 0;
      min-inline-size: 2.2em;
      max-inline-size: max-content;
    }

    .todo-lane-mark {
      flex: none;
      margin-block: -4px;
      font-size: var(--calendar-card-font-size-time, 0.8em);
      line-height: 1;
    }

    .todo-grid-overdue .todo-entry-glyph {
      inline-size: 1.1em;
      block-size: 1.1em;
    }

    @supports not (color: color-mix(in srgb, red, blue)) {
      .todo-entry,
      .todo-entry-line,
      .todo-grid-entry,
      .todo-grid-overdue {
        background: rgba(255, 166, 0, 0.12);
      }
      .todo-grid-pill:not(.todo-grid-entry),
      .todo-grid-marker {
        background: var(--calendar-card-todo-marker, rgba(128, 128, 128, 0.14));
      }
    }

    /* ===== Hover & Press (backlog items 511 and 558) =====
       Every to-do control answers the pointer and a press in the card's own colors, the theme's
       accent, never a gray of its own, and by one step over what it rests on, so neighbors answer
       alike. A control with a fill of its own, a tile and a button, takes the toolbar's fills;
       an add row's date, time and list pickers lay the step over theirs, gray or chosen; the
       sidebar's Today and Lists, a segment, the toolbar's step over its track, as the view
       switcher does; and everything that rests on nothing washes as a to-do's row and an event
       do: a list's row in the rail, an (i), "+N more", and a heading's title, +
       and fold above. An add row's menu choices are a menu's rows; one that cannot be chosen
       stays still. A Month line, a Grid pill or marker and an overdue entry that open
       something wash over their own tint as an event does. Grid's and Month's "+N more" are the
       card's own, and answer as they do on every card. Hover only where there is a real pointer;
       pressed everywhere. */

    /* The washes a row, a line and an entry read are set on ha-card by the seams' stylesheet, where
       the card's accent is. The Day Panel draws its rows in a root of its own, outside ha-card,
       under the card's custom properties, accent included: the same washes there, so its to-dos
       answer the pointer as its events do (backlog item 537). */
    .day-panel-rows {
      --todo-row-wash-hover: var(--calendar-card-wash-hover);
      --todo-row-wash-pressed: var(--calendar-card-wash-pressed);
      /* A sidebar block's peek draws the sidebar's rows here (backlog item 559), which ring under
         the keyboard in an event's ring, as on the card (the seams' EVENT_FOCUS_RING). */
      --todo-row-focus-ring: 2px solid var(--calendar-card-focus-ring-color);
    }

    @supports not (color: color-mix(in srgb, red, blue)) {
      .day-panel-rows {
        --todo-row-wash-hover: rgba(128, 128, 128, 0.08);
        --todo-row-wash-pressed: rgba(128, 128, 128, 0.16);
      }
    }

    /* A to-do answers in its list's color, as an event does in its calendar's (OWN-COLOR WASHES in
       the card's stylesheet, backlog item 732): a row, a Month line, a Grid pill or marker and a
       list's row in the rail, an open edit row (so its ⓘ and its pills answer as a closed row's
       does, backlog item 758), and a list heading's title and + (backlog item 754), set the
       color and the washes from it, at the card's shares. Where no
       list's color is set (a List date's entry of several lists), the card's accent. Outside the
       card, where neither is set, every rule falls back to what it read before. A narrow card's
       title menu names the list its pane shows, in the list's ink, and passes on its color the
       same way; on Today, Scheduled, All or Completed it passes none, so the accent (item 756). */
    .todo-row,
    .todo-add-row,
    .todo-more,
    button.todo-sb-more,
    .todo-line,
    .todo-grid-pill,
    .todo-grid-marker,
    .todo-rail-row,
    .todo-sb-head button.todo-route,
    .todo-card-head button.todo-route,
    .todo-sb-head .todo-add-to,
    .todo-sb-choice,
    .todo-title-menu {
      --calendar-card-state-color: var(--calendar-card-todo-ring, var(--ha-ripple-hover-color));
      --calendar-card-wash-hover: color-mix(
        in srgb,
        color-mix(in srgb, var(--calendar-card-state-color) 72%, var(--primary-text-color))
          var(--calendar-card-wash-hover-share, 9%),
        transparent
      );
      --calendar-card-wash-pressed: color-mix(
        in srgb,
        color-mix(in srgb, var(--calendar-card-state-color) 72%, var(--primary-text-color))
          var(--calendar-card-wash-pressed-share, 18%),
        transparent
      );
      --todo-row-wash-hover: var(--calendar-card-wash-hover);
      --todo-row-wash-pressed: var(--calendar-card-wash-pressed);
    }

    @supports not (color: color-mix(in srgb, red, blue)) {
      .todo-row,
      .todo-add-row,
      .todo-more,
      button.todo-sb-more,
      .todo-line,
      .todo-grid-pill,
      .todo-grid-marker,
      .todo-rail-row,
      .todo-sb-head button.todo-route,
      .todo-card-head button.todo-route,
      .todo-sb-head .todo-add-to,
      .todo-sb-choice,
      .todo-title-menu {
        --calendar-card-wash-hover: rgba(128, 128, 128, 0.08);
        --calendar-card-wash-pressed: rgba(128, 128, 128, 0.16);
      }
    }

    /* An inline add or edit row's date, time and list buttons answer in the row's list color
       (backlog items 758 and 840), as its ⓘ and a closed row do. Their step over the toolbar fill
       is the row's wash, and a button with nothing chosen is the fill with a seventh of the color
       over it, a chosen one the selected fill at the same share and its text the color's hue at
       the chosen ink's strength, which holds 4.5:1 on that tint in light and dark for every list
       color tried. An open menu's ring is the list's color too. Declared before the overdue group,
       so a past date keeps its own color, and the error and overdue buttons are left out of the
       tint. Where the browser cannot mix a color the buttons keep the toolbar's own fills. */
    .todo-add-row .todo-picker,
    .todo-add-row .todo-pill-clear {
      --calendar-card-toolbar-step-hover: var(--calendar-card-wash-hover);
      --calendar-card-toolbar-step-pressed: var(--calendar-card-wash-pressed);
    }

    @supports (color: color-mix(in srgb, red, blue)) {
      .todo-add-row .todo-picker:not(.is-set):not(.is-error):not(.todo-overdue) {
        background-color: color-mix(
          in srgb,
          var(--calendar-card-todo-ring, var(--primary-color)) 14%,
          var(--calendar-card-toolbar-fill, rgba(127, 127, 127, 0.12))
        );
      }

      .todo-add-row .todo-picker.is-set:not(.is-error):not(.todo-overdue) {
        --todo-selected: color-mix(
          in srgb,
          var(--calendar-card-todo-ring, var(--primary-color)) 16%,
          var(--calendar-card-toolbar-fill, rgba(127, 127, 127, 0.12))
        );
      }

      .todo-add-row .todo-picker[aria-expanded='true'] {
        box-shadow: inset 0 0 0 1.5px var(--calendar-card-todo-ring, var(--primary-color));
      }
    }

    @supports (color: color-mix(in oklab, red, blue)) {
      .todo-add-row .todo-picker.is-set:not(.is-error):not(.todo-overdue) {
        --todo-chosen-ink: color-mix(
          in oklab,
          var(--calendar-card-todo-ring, var(--primary-color)) 30%,
          var(--primary-text-color)
        );
      }
    }

    @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
      (width: round(1px, 1px)) {
      .todo-add-row .todo-picker.is-set:not(.is-error):not(.todo-overdue) {
        --todo-chosen-ink: oklab(
          from
            color-mix(
              in oklab,
              oklch(
                  from var(--calendar-card-todo-ring, var(--primary-color)) l c h /
                    calc(alpha * clamp(0.45, c * 20, 1))
                )
                30%,
              var(--primary-text-color)
            )
            l calc(a * 2.2) calc(b * 2.2) / 1
        );
      }
    }

    /* What is drawn in the overdue color answers in it (backlog item 756): the overdue entry on a
       date, a wide Month's "N overdue" line, Grid's overdue pill and mark, the date-row mark, the
       sidebar's Overdue heading, the To-dos view's Overdue "Show N more" and "Show less", and the
       add row's date while it is past. Each set the accent's wash before, which over the entry's
       amber tint read as a muddy green. The overdue color is the theme's to-do overdue color where
       it sets one, else its warning color, the source the overdue ink is mixed from; the washes
       are the card's formula, so it answers as a list's to-do does. A date's step over its picker
       is the same wash. Declared after the list's color, which a wide Month's entry line and
       Grid's pill would otherwise take, at the same specificity. */
    .todo-entry,
    .todo-entry-line,
    .todo-grid-entry,
    .todo-grid-overdue,
    .todo-mark-overdue,
    .todo-picker.todo-overdue,
    .todo-sb-head button.todo-route-overdue,
    .todo-overdue-toggle {
      --calendar-card-state-color: var(--calendar-card-todo-overdue, var(--warning-color, #ffa600));
      --calendar-card-wash-hover: color-mix(
        in srgb,
        color-mix(in srgb, var(--calendar-card-state-color) 72%, var(--primary-text-color))
          var(--calendar-card-wash-hover-share, 9%),
        transparent
      );
      --calendar-card-wash-pressed: color-mix(
        in srgb,
        color-mix(in srgb, var(--calendar-card-state-color) 72%, var(--primary-text-color))
          var(--calendar-card-wash-pressed-share, 18%),
        transparent
      );
      --todo-row-wash-hover: var(--calendar-card-wash-hover);
      --todo-row-wash-pressed: var(--calendar-card-wash-pressed);
      --calendar-card-toolbar-step-hover: var(--calendar-card-wash-hover);
      --calendar-card-toolbar-step-pressed: var(--calendar-card-wash-pressed);
    }

    /* A past date keeps the due word's ink, but its selected fill and open-menu ring must also
       use the overdue accent rather than the primary or list color (backlog item 832). */
    @supports (color: color-mix(in srgb, red, blue)) {
      .todo-picker.todo-overdue {
        --todo-selected: color-mix(
          in srgb,
          var(--calendar-card-state-color) 16%,
          var(--calendar-card-toolbar-fill, transparent)
        );
      }
    }

    .todo-picker.todo-overdue[aria-expanded='true'] {
      box-shadow: inset 0 0 0 1.5px var(--calendar-card-state-color);
    }

    @supports not (color: color-mix(in srgb, red, blue)) {
      .todo-entry,
      .todo-entry-line,
      .todo-grid-entry,
      .todo-grid-overdue,
      .todo-mark-overdue,
      .todo-picker.todo-overdue,
      .todo-sb-head button.todo-route-overdue,
      .todo-overdue-toggle {
        --calendar-card-wash-hover: rgba(128, 128, 128, 0.08);
        --calendar-card-wash-pressed: rgba(128, 128, 128, 0.16);
      }
    }

    /* A smart tile answers the pointer in its icon's color, as a list's row answers in its list's
       (backlog item 756): Today the primary, Scheduled red, All blue-gray, Completed gray. The
       toolbar's fills, the same shares stepped over the same gray, mixed from that color rather
       than the card's accent, so a tile under the pointer is never taken for a chosen one in
       another tile's color. */
    .todo-tile {
      --calendar-card-state-color: var(--todo-disc, var(--ha-ripple-hover-color));
      --calendar-card-toolbar-fill-hover: color-mix(
        in srgb,
        color-mix(in srgb, var(--calendar-card-state-color) 72%, var(--primary-text-color))
          var(--calendar-card-wash-hover-share, 9%),
        var(--calendar-card-toolbar-fill)
      );
      --calendar-card-toolbar-fill-pressed: color-mix(
        in srgb,
        color-mix(in srgb, var(--calendar-card-state-color) 72%, var(--primary-text-color))
          var(--calendar-card-wash-pressed-share, 18%),
        var(--calendar-card-toolbar-fill)
      );
    }

    @supports not (color: color-mix(in srgb, red, blue)) {
      .todo-tile {
        --calendar-card-toolbar-fill-hover: rgba(128, 128, 128, 0.22);
        --calendar-card-toolbar-fill-pressed: rgba(128, 128, 128, 0.29);
      }
    }

    @media (hover: hover) {
      .todo-tile:not(.selected):hover,
      .todo-button:not([disabled]):hover {
        background: var(--calendar-card-toolbar-fill-hover);
      }

      .todo-sb-segment:not([aria-pressed='true']):hover {
        color: var(--primary-text-color);
        text-decoration: underline;
        text-underline-offset: 0.35em;
      }

      button.todo-picker:hover {
        background-image: linear-gradient(
          var(--calendar-card-toolbar-step-hover),
          var(--calendar-card-toolbar-step-hover)
        );
      }

      .todo-pill-clear:hover {
        background-color: var(--calendar-card-toolbar-step-hover);
      }

      .todo-add-choice[aria-disabled='true']:hover {
        background: transparent;
      }

      .todo-rail-row:not(.selected):hover,
      .todo-info:hover::before,
      .todo-add-info:hover::before,
      button.todo-sb-more:hover,
      .todo-more:hover {
        background-color: var(--todo-row-wash-hover);
      }

      /* A dense line stays still while its ring is under a mouse, so the ring's disc alone says
         a press checks the to-do off rather than opening it (ring.ts, backlog item 732). */
      .todo-line[role='button']:not([data-ring-hover]):hover,
      button.todo-grid-pill:not([data-ring-hover]):hover,
      button.todo-grid-marker:not([data-ring-hover]):hover,
      button.todo-entry:hover,
      button.todo-grid-overdue:hover,
      .todo-mark-overdue[role='button']:hover {
        box-shadow: inset 0 0 0 100vmax var(--todo-row-wash-hover);
      }
    }

    .todo-tile:not(.selected):active,
    .todo-button:not([disabled]):active {
      background: var(--calendar-card-toolbar-fill-pressed);
    }

    .todo-sb-segment:not([aria-pressed='true']):active {
      color: var(--primary-text-color);
    }

    button.todo-picker:active {
      background-image: linear-gradient(
        var(--calendar-card-toolbar-step-pressed),
        var(--calendar-card-toolbar-step-pressed)
      );
    }

    .todo-pill-clear:active {
      background-color: var(--calendar-card-toolbar-step-pressed);
    }

    .todo-add-choice[aria-disabled='true']:active {
      background: transparent;
    }

    .todo-rail-row:not(.selected):active,
    .todo-info:active::before,
    .todo-add-info:active::before,
    button.todo-sb-more:active,
    .todo-more:active {
      background-color: var(--todo-row-wash-pressed);
    }

    /* The confirming button answers the pointer and a press with black laid over its red, so the
       white words keep their contrast, which only grows: 6.6:1 under the pointer, 7.8:1 pressed. */
    @media (hover: hover) {
      .todo-button.todo-danger:not([disabled]):hover {
        background: #b22424;
      }
    }

    .todo-button.todo-danger:not([disabled]):active {
      background: #9e2020;
    }

    /* A wide month's overdue mark answers a press as its entry does: the card takes the native
       highlight away, which was all it drew. It answers a hover the same way (backlog item 756). */
    .todo-line[role='button']:not([data-ring-hover]):active,
    button.todo-grid-pill:not([data-ring-hover]):active,
    button.todo-grid-marker:not([data-ring-hover]):active,
    button.todo-entry:active,
    button.todo-grid-overdue:active,
    .todo-mark-overdue[role='button']:active {
      box-shadow: inset 0 0 0 100vmax var(--todo-row-wash-pressed);
    }

    /* ===== Drag & Drop (backlog items 460 and 551) =====
       In the To-dos view and the sidebar. A row lifted by a pointer stays in place, dimmed, and a
       copy of it follows the pointer; a line marks where it would land among its run, and a list
       that would take it is tinted as the rail's selection is. Nothing here moves on its own: the
       copy goes where the pointer is, and every mark comes and goes at once, so there is nothing
       for reduced motion to stop. A finger held on a row opens no callout, which would take the
       hold. */
    .todo-view-surface .todo-body,
    .todo-sb .todo-body {
      -webkit-touch-callout: none;
    }

    /* Nothing in it is selected while a finger holds a row, before it lifts as well, which WebKit
       on iOS would do at the moment it lifts (backlog item 606). */
    .todo-view-surface[data-drag],
    .todo-sb[data-drag],
    .todo-view-surface[data-press],
    .todo-sb[data-press] {
      -webkit-user-select: none;
      user-select: none;
    }

    .todo-view-surface[data-drag],
    .todo-sb[data-drag] {
      cursor: grabbing;
    }

    .todo-view-surface[data-drag] .todo-body,
    .todo-sb[data-drag] .todo-body {
      cursor: grabbing;
    }

    .todo-row[data-dragging] {
      opacity: 0.4;
    }

    /* Placed at the inline start, then moved by the pointer's distance from where it was placed,
       measured once it is in the page, so either direction and a transformed ancestor agree. */
    .todo-drag-ghost {
      position: fixed;
      inset-block-start: 0;
      inset-inline-start: 0;
      z-index: 10;
      box-sizing: border-box;
      margin: 0;
      border-radius: 10px;
      background: var(--card-background-color, var(--ha-card-background, #fff));
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.25);
      opacity: 0.95;
      pointer-events: none;
    }

    .todo-row[data-drop]::after {
      content: '';
      position: absolute;
      inset-inline: 0;
      block-size: 2px;
      border-radius: 1px;
      background: var(--primary-color);
      pointer-events: none;
    }

    .todo-row[data-drop='before']::after {
      inset-block-start: -1px;
    }

    .todo-row[data-drop='after']::after {
      inset-block-end: -1px;
    }

    .todo-rail-row[data-drop-over],
    .todo-board-card[data-drop-over],
    .todo-sb-block[data-drop-over] {
      background: var(--todo-selected);
      box-shadow: inset 0 0 0 2px var(--primary-color);
    }

    .todo-rail-row[data-drop-over] {
      color: var(--primary-color);
    }

    /* The row the keyboard holds, where it is drawn now. */
    .todo-row[data-grabbed] {
      background-color: var(--todo-selected);
    }

    @media (prefers-reduced-motion: reduce) {
      .todo-ring::before,
      input.todo-ring:checked::before,
      .todo-ring.done::before,
      input.todo-ring,
      .todo-row .todo-title,
      .todo-fold .todo-chevron,
      .todo-rail-fold > .todo-chevron {
        transition: none;
      }
      input.todo-ring:active {
        transform: none;
      }
      .todo-spinner {
        animation: none;
      }
    }

    @media (forced-colors: active) {
      /* Forced colors drop the grays: the one shown keeps a solid line, the others a dashed edge and
         a grayed name and number. */
      .todo-sb-choice-face {
        outline: 1px solid ButtonText;
        outline-offset: -1px;
      }

      .todo-sb-choice-off .todo-sb-choice-face {
        outline: 1px dashed GrayText;
      }

      .todo-sb-choice-off .todo-sb-choice-count,
      .todo-sb-choice-off > .todo-sb-choice-name {
        color: GrayText;
      }

      .todo-sb-choice[aria-pressed='true'] .todo-sb-choice-face {
        outline: none;
      }

      .todo-sb-choice[aria-pressed='true'] .todo-sb-choice-face::after {
        border-color: Highlight;
      }

      [data-pinned] > .todo-sb-tile::before,
      [data-pinned] > .todo-sb-tile::after,
      .todo-sb-ahead::before,
      .todo-sb-ahead::after {
        background: Canvas;
      }

      .todo-sb-choice-overdue,
      .todo-sb-choice-off .todo-sb-choice-overdue {
        background: ButtonText;
        forced-color-adjust: none;
      }

      .todo-ring {
        border-color: CanvasText;
      }
      /* The system's colors replace the glass, so a ring there needs no backing. */
      dialog.light .todo-ring,
      dialog.dark .todo-ring {
        background: none;
      }
      /* The fills that show a heading's controls pressed are dropped here, so an outline does. */
      .todo-sb-head button.todo-route:active::before,
      .todo-card-head button.todo-route:active::before,
      .todo-fold:active::before,
      .todo-edit-done:not([disabled]):active::before,
      .todo-clear:not([disabled]):active::before {
        outline: 1px solid Highlight;
      }
      .todo-sb-head .todo-add-to:active::before {
        outline: 1px solid Highlight;
      }
      /* A checkbox's disc is dropped too, so its press outlines the disc as the + does. */
      label.todo-check:active > input.todo-ring:not([aria-disabled='true'])::after,
      .todo-checkable[data-ring-hover]:active > .todo-line-ring::after {
        outline: 1px solid Highlight;
      }
      /* A wide month's line is barely taller than its ring and cuts the disc at its top and
         bottom, so there the outline is drawn on the ring itself. */
      .todo-line > .todo-line-ring::after {
        outline-offset: calc(var(--todo-ring-size, 1.25em) * -0.18 - 1px);
      }
      /* A heading's word takes the system's text color here, so its chevron gives up its ink. */
      .todo-route > .todo-chevron.todo-list-heading,
      .todo-sb-head .todo-chevron.todo-sb-section-overdue {
        color: inherit;
      }
      .todo-ring::before,
      .todo-line-ring.done::before,
      .todo-cell .todo-completed .todo-body::before,
      .todo-completed input.todo-ring::before,
      .todo-completed .todo-ring.done::before,
      .todo-completed .todo-line-ring.done::before {
        forced-color-adjust: none;
        background: Highlight;
      }
      .todo-line-ring.group::before,
      .todo-ring.locked:not(.done)::before,
      .todo-line-ring.locked:not(.done)::before,
      .todo-cell .todo-read-only:not(.todo-completed) .todo-body::before {
        forced-color-adjust: none;
        background: CanvasText;
      }
      /* Today's overdue dot, which its fill drew, in the system's mark color. */
      .todo-tile-dot {
        forced-color-adjust: none;
        background: Mark;
        box-shadow: 0 0 0 1px CanvasText;
      }
      .todo-tile,
      .todo-rail-row {
        outline: 1px solid CanvasText;
      }
      /* A list's dot, whose fill the system's colors drop, in the system's text color. */
      .todo-dot {
        forced-color-adjust: none;
        background: CanvasText;
        box-shadow: none;
      }
      /* The add form's list dot takes its fill from its markup, so the disc is drawn over it. */
      .todo-add-dot {
        position: relative;
      }
      .todo-add-dot::after {
        content: '';
        position: absolute;
        inset: 0;
        border-radius: 50%;
        forced-color-adjust: none;
        background: CanvasText;
      }
      /* Where the view is: filled in the system's selection colors, as the system draws a chosen
         item, with everything in it in the selection's text color (backlog item 756). Its tokens
         are set here as specifically as the rules above set them, Completed's included, so every
         rule that reads them reads the system's colors. */
      .todo-tile.selected,
      .todo-tile.selected[data-at],
      .todo-rail-row.selected {
        forced-color-adjust: none;
        --todo-sel-bg: Highlight;
        --todo-sel-ink: HighlightText;
        --todo-sel-overdue: HighlightText;
        background: Highlight;
        color: HighlightText;
        outline: 2px solid Highlight;
      }
      .todo-tile.selected *,
      .todo-rail-row.selected * {
        color: HighlightText;
      }
      .todo-rail-row.selected .todo-badge,
      .todo-rail .todo-rail-row.selected .todo-badge,
      .todo-rail .todo-rail-row.selected > .todo-list-name.todo-list-heading,
      .todo-rail .todo-rail-row.selected .todo-count,
      .todo-rail .todo-rail-row.selected .todo-count-sep {
        color: HighlightText;
      }
      /* A list's icon label is colored inline (label_icon_color), which only an important rule
         outranks; on the system's selection fill it must be the selection's text color. */
      .todo-rail-row.selected .label-icon {
        color: HighlightText !important;
      }
      .todo-tile.selected .todo-tile-disc,
      .todo-tile.selected[data-at] .todo-tile-disc {
        background: HighlightText;
        color: Highlight;
      }
      .todo-tile.selected .todo-tile-disc * {
        color: Highlight;
      }
      .todo-tile.selected .todo-tile-dot {
        box-shadow: 0 0 0 1px HighlightText;
      }
      .todo-rail-row.selected .todo-dot {
        background: HighlightText;
      }
      .todo-tile.selected:focus-visible,
      .todo-rail-row.selected:focus-visible {
        outline: 2px solid HighlightText;
        outline-offset: -4px;
        box-shadow: none;
      }
      /* The sidebar's shown mode keeps its underline, in the system's text color. */
      .todo-sb-segment[aria-pressed='true'] {
        text-decoration-color: ButtonText;
      }
      /* The add form's switch: its track and its shown mode, which their fills drew, as the
         sidebar's mode is drawn. */
      .todo-add-switch {
        outline: 1px solid CanvasText;
      }
      .todo-add-mode[aria-pressed='true']:not(:focus-visible) {
        outline: 2px solid Highlight;
        outline-offset: -2px;
      }
      /* Under the pointer and pressed, as every control answers there (backlog item 732). */
      @media (hover: hover) {
        .todo-add-mode[aria-pressed='true']:hover:not(:focus-visible) {
          outline: 1px dashed Highlight;
          outline-offset: -1px;
        }
      }
      .todo-add-mode[aria-pressed='true']:active:not(:focus-visible) {
        outline: 3px double Highlight;
        outline-offset: -3px;
      }
      /* The overdue entry, wherever it is drawn; a to-do's own line is drawn as an event's, its ring
         telling it apart (spec 16). */
      .todo-entry,
      .todo-entry-line,
      .todo-grid-pill,
      .todo-grid-marker {
        outline: 1px solid CanvasText;
      }
      /* A pill or marker picked from search keeps its ring over that outline, in the system's
         color: the ring's fade would carry it off to the theme's color and then to nothing. */
      .todo-grid-pill.todo-search-ring,
      .todo-grid-marker.todo-search-ring {
        outline: 2px solid Highlight;
        outline-offset: -2px;
        animation: none;
      }
      .todo-line-ring {
        border-color: CanvasText;
      }
      /* The add row's tint, its outline and its buttons' fills are dropped here, so borders draw
         them: the row's in the highlight while focus is inside it, and a focused field outlined. */
      .todo-add-row.open {
        outline: 1px solid CanvasText;
      }
      .todo-add-row.open:focus-within {
        outline: 2px solid Highlight;
      }
      /* The confirmation's box and its two buttons, which their fills drew. */
      .todo-confirm {
        outline: 1px solid CanvasText;
      }
      .todo-confirm .todo-button {
        border: 1px solid ButtonText;
      }
      .todo-picker,
      .todo-add-cancel,
      .todo-add-send {
        border: 1px solid ButtonText;
      }
      /* Their icons take the system's text color, as every other control's does here. */
      .todo-picker .todo-icon,
      .todo-add-choice .todo-icon,
      .todo-add-info .todo-icon,
      .todo-info .todo-icon {
        color: inherit;
      }
      .todo-picker.is-set {
        border-color: Highlight;
      }
      .todo-add-field:focus-visible,
      .todo-add-notes:focus-visible {
        outline: 2px solid Highlight;
      }
      /* The day line is decoration, which the system's colors would draw as a rule. */
      .day-line .day-table td.event::before,
      .day-line .month-day-table td.event::before,
      .day-line .column-events > .event::before,
      .day-line .day-table td.todo-cell-todo::before,
      .day-line .month-day-table td.todo-cell-todo::before,
      .day-line .column-events > .todo-cell-todo::before,
      .day-line .day-table td.todo-cell-todo::after,
      .day-line .month-day-table td.todo-cell-todo::after,
      .day-line .column-events > .todo-cell-todo::after {
        display: none;
      }
      /* Drag & Drop: the line and the list taking a row in the system's highlight, the copy
         framed, since its shadow and background are dropped. */
      .todo-row[data-drop]::after {
        background: Highlight;
      }
      .todo-rail-row[data-drop-over],
      .todo-board-card[data-drop-over],
      .todo-sb-block[data-drop-over],
      .todo-row[data-grabbed] {
        outline: 2px solid Highlight;
        outline-offset: -2px;
      }
      .todo-drag-ghost {
        border: 1px solid CanvasText;
      }
    }

    /* ===== Hover motion (backlog item 732) =====
       A to-do's controls fade their washes as the card's do (HOVER MOTION in the card's
       stylesheet): over the card's 15 ms, in, out and on a press, all at once
       under reduced motion, which the card's durations already say. Last, so it times the washes
       that faded over 120 ms before. */
    .todo-row,
    .todo-row > .todo-body,
    .todo-tile,
    .todo-button,
    .todo-rail-row,
    .todo-info::before,
    .todo-add-info::before,
    .todo-pill-clear,
    button.todo-sb-more,
    .todo-more,
    .todo-line,
    button.todo-grid-pill,
    button.todo-grid-marker,
    button.todo-entry,
    button.todo-grid-overdue,
    .todo-mark-overdue,
    .todo-add-mode,
    .todo-sb-choice,
    .todo-which-choice,
    .todo-row::before,
    .todo-edit-done::before,
    .todo-clear::before,
    .todo-sb-head button.todo-route::before,
    .todo-card-head button.todo-route::before,
    .todo-fold::before,
    .todo-sb-head .todo-add-to::before {
      transition-property: background-color, box-shadow;
      transition-duration: var(--calendar-card-motion-out, 15ms);
      transition-timing-function: linear;
    }

    @media (hover: hover) {
      .todo-row:hover,
      .todo-row > .todo-body:hover,
      .todo-tile:hover,
      .todo-button:hover,
      .todo-rail-row:hover,
      .todo-info:hover::before,
      .todo-add-info:hover::before,
      .todo-pill-clear:hover,
      button.todo-sb-more:hover,
      .todo-more:hover,
      .todo-line:hover,
      button.todo-grid-pill:hover,
      button.todo-grid-marker:hover,
      button.todo-entry:hover,
      button.todo-grid-overdue:hover,
      .todo-mark-overdue:hover,
      .todo-add-mode:hover,
      .todo-sb-choice:hover,
      .todo-which-choice:hover,
      .todo-row:hover::before,
      .todo-edit-done:hover::before,
      .todo-clear:hover::before,
      .todo-sb-head button.todo-route:hover::before,
      .todo-card-head button.todo-route:hover::before,
      .todo-fold:hover::before,
      .todo-sb-head .todo-add-to:hover::before {
        transition-duration: var(--calendar-card-motion-in, 15ms);
      }
    }

    .todo-row:active,
    .todo-row > .todo-body:active,
    .todo-tile:active,
    .todo-button:active,
    .todo-rail-row:active,
    .todo-info:active::before,
    .todo-add-info:active::before,
    .todo-pill-clear:active,
    button.todo-sb-more:active,
    .todo-more:active,
    .todo-line:active,
    button.todo-grid-pill:active,
    button.todo-grid-marker:active,
    button.todo-entry:active,
    button.todo-grid-overdue:active,
    .todo-mark-overdue:active,
    .todo-add-mode:active,
    .todo-sb-choice:active,
    .todo-which-choice:active,
    .todo-row:active::before,
    .todo-edit-done:active::before,
    .todo-clear:active::before,
    .todo-sb-head button.todo-route:active::before,
    .todo-card-head button.todo-route:active::before,
    .todo-fold:active::before,
    .todo-sb-head .todo-add-to:active::before {
      transition-duration: var(--calendar-card-motion-press, 15ms);
    }

    /* In forced colors hover and press drew nothing, their washes discarded: an outline in the
       system's highlight instead, dashed under the pointer and doubled while pressed, never over
       the keyboard's ring (backlog item 732). */
    @media (forced-colors: active) {
      @media (hover: hover) {
        .todo-row > .todo-body:hover:not(:focus-visible),
        .todo-row > .todo-faces-hold:hover:not(:focus-visible),
        .todo-tile:hover:not(:focus-visible),
        .todo-button:hover:not(:focus-visible),
        button.todo-picker:hover:not(:focus-visible),
        .todo-pill-clear:hover:not(:focus-visible),
        .todo-add-send:hover:not(:focus-visible),
        .todo-view-surface button.todo-row.todo-failed:hover:not(:focus-visible),
        .todo-rail-row:hover:not(:focus-visible),
        .todo-info:hover:not(:focus-visible)::before,
        .todo-add-info:hover:not(:focus-visible)::before,
        button.todo-sb-more:hover:not(:focus-visible),
        .todo-more:hover:not(:focus-visible),
        .todo-line[role='button']:hover:not(:focus-visible),
        button.todo-grid-pill:hover:not(:focus-visible),
        button.todo-grid-marker:hover:not(:focus-visible),
        button.todo-entry:hover:not(:focus-visible),
        button.todo-grid-overdue:hover:not(:focus-visible),
        .todo-mark-overdue[role='button']:hover:not(:focus-visible),
        .todo-add-mode:hover:not(:focus-visible),
        .todo-sb-choice:hover:not(:focus-visible),
        .todo-which-choice:hover:not(:focus-visible),
        .day-panel-back:hover:not(:focus-visible),
        .todo-sb-head button.todo-route:hover:not(:focus-visible),
        .todo-card-head button.todo-route:hover:not(:focus-visible),
        .todo-fold:hover:not(:focus-visible),
        .todo-sb-head .todo-add-to:hover:not(:focus-visible),
        .todo-edit-done:hover:not(:focus-visible),
        .todo-clear:hover:not(:focus-visible) {
          outline: 1px dashed Highlight;
          outline-offset: -1px;
        }
      }

      .todo-row > .todo-body:active:not(:focus-visible),
      .todo-row > .todo-faces-hold:active:not(:focus-visible),
      .todo-tile:active:not(:focus-visible),
      .todo-button:active:not(:focus-visible),
      button.todo-picker:active:not(:focus-visible),
      .todo-pill-clear:active:not(:focus-visible),
      .todo-add-send:active:not(:focus-visible),
      .todo-view-surface button.todo-row.todo-failed:active:not(:focus-visible),
      .todo-rail-row:active:not(:focus-visible),
      .todo-info:active:not(:focus-visible)::before,
      .todo-add-info:active:not(:focus-visible)::before,
      button.todo-sb-more:active:not(:focus-visible),
      .todo-more:active:not(:focus-visible),
      .todo-line[role='button']:active:not(:focus-visible),
      button.todo-grid-pill:active:not(:focus-visible),
      button.todo-grid-marker:active:not(:focus-visible),
      button.todo-entry:active:not(:focus-visible),
      button.todo-grid-overdue:active:not(:focus-visible),
      .todo-mark-overdue[role='button']:active:not(:focus-visible),
      .todo-add-mode:active:not(:focus-visible),
      .todo-sb-choice:active:not(:focus-visible),
      .todo-which-choice:active:not(:focus-visible),
      .day-panel-back:active:not(:focus-visible),
      .todo-sb-head button.todo-route:active:not(:focus-visible),
      .todo-card-head button.todo-route:active:not(:focus-visible),
      .todo-fold:active:not(:focus-visible),
      .todo-sb-head .todo-add-to:active:not(:focus-visible),
      .todo-edit-done:active:not(:focus-visible),
      .todo-clear:active:not(:focus-visible) {
        outline: 3px double Highlight;
        outline-offset: -3px;
      }
    }

    /* Who a to-do is for (backlog item 817, people.ts): round faces, a picture or an initial on a
       neutral disc, overlapping where there are several, a fourth place saying "+N". Where a to-do
       lives stays its list's mark, color and name; a face only ever says who does it. */
    .todo-faces {
      --todo-face: 1.1em;
      display: inline-flex;
      flex: none;
      align-items: center;
      vertical-align: middle;
      white-space: nowrap;
      text-indent: 0;
      line-height: 1;
      isolation: isolate;
    }

    .todo-face {
      display: inline-grid;
      flex: none;
      place-items: center;
      box-sizing: border-box;
      inline-size: var(--todo-face);
      block-size: var(--todo-face);
      overflow: hidden;
      border-radius: 50%;
      color: var(--primary-text-color);
      background: var(--secondary-background-color, #e5e5e5);
      font-weight: 500;
      font-variant-numeric: tabular-nums;
    }

    /* The letter takes its size inside the face, so the face's own em, which --todo-face is
       resolved against, stays the text's around it. */
    .todo-face > span {
      font-size: calc(var(--todo-face) * 0.48);
    }

    /* Two letters at an avatar's pair sizes, 44 and, in a wide script, 38 parts of its 56 for one
       (avatar.ts › renderAvatar). */
    .todo-face > span.todo-face-pair {
      font-size: calc(var(--todo-face) * 0.48 * 44 / 56);
    }

    .todo-face > span.todo-face-wide {
      font-size: calc(var(--todo-face) * 0.48 * 38 / 56);
    }

    @supports (color: color-mix(in srgb, red, blue)) {
      .todo-face {
        background: color-mix(
          in srgb,
          var(--primary-text-color) 14%,
          var(--ha-card-background, var(--card-background-color, #fff))
        );
      }
    }

    .todo-face > img {
      display: block;
      inline-size: 100%;
      block-size: 100%;
      object-fit: cover;
    }

    /* Several faces overlap, nothing drawn between them (backlog item 849). */
    .todo-face + .todo-face {
      margin-inline-start: calc(var(--todo-face) * -0.23);
    }

    .todo-face-more {
      inline-size: auto;
      min-inline-size: var(--todo-face);
      padding-inline: 2px;
      border-radius: calc(var(--todo-face) / 2);
    }

    .todo-face-more > bdi {
      font-size: calc(var(--todo-face) * 0.42);
    }

    /* At a row's end, where rows of several lists meet and on a shared list's assigned rows: the
       size a one-line row draws them at before its due, about 16px at the sidebar's title size and
       17px at the view's, so every row draws whom it is for at one size and the list's own avatar
       stays the smaller mark (DESIGN A24). Their box runs the row's height and takes the gap before
       them, so the row stays washed from its body to its (i) and a press anywhere there opens it
       (DESIGN A30). */
    .todo-row > .todo-faces-hold {
      display: inline-flex;
      align-self: stretch;
      align-items: center;
      margin-inline: 0 8px;
      padding-inline-start: 4px;
      cursor: pointer;
    }

    /* They stand on the title's first line, as the check cell's ring does (Rings Beside Words), so
       a row whose notes run on keeps them beside its title (DESIGN A46). Their box, still the row's
       height, takes the row's track as a subgrid, so they share the row's baseline: a line on it,
       each face centered on the middle of the line's capitals. A face is aligned by its box, not
       its own baseline, which a picture, a letter and "+N" each put somewhere else: centered on
       half an x-height, then raised by the half a cap height is taller. Firefox lays a subgrid out
       but shares no baseline into it, which put the faces at the row's top, so it is held out by
       the property only it knows, with every browser that has no subgrid: there they stay centered
       across the row's lines, as before. */
    @supports (grid-template-rows: subgrid) and (not (-moz-appearance: none)) {
      .todo-row > .todo-faces-hold {
        display: grid;
        grid-template-rows: subgrid;
      }

      .todo-row > .todo-faces-hold > .todo-faces {
        display: block;
        align-self: baseline;
      }

      .todo-row > .todo-faces-hold > .todo-faces > .todo-face {
        vertical-align: middle;
      }

      @supports (height: 1cap) {
        .todo-row > .todo-faces-hold > .todo-faces > .todo-face {
          position: relative;
          inset-block-start: calc(0.5ex - 0.5cap);
        }
      }

      /* A row's (i) stands on that line too, beside the faces (DESIGN A47). It is set on the
         row's baseline as a line of its own holding its circle and its icon, centered where a face
         is: half a cap height above the baseline, lifted as a ring is (Rings Beside Words), or
         half an x-height where the unit is unknown, as a face is. The line takes no height of its
         own, and the button's margins take back its whole reach above and below the baseline, so
         it never makes a row taller or moves its title. A button shares no baseline from a
         subgrid in WebKit, which is why it is not one, as the faces' box is.
         Its target is a box of its own, placed down from the row's top, as the button is not:
         the button's 44px as it stood, centered on the row, and above it as far as the row's top,
         so it holds the circle wherever the title's first line stands, in the button's column and
         with its rounded ends. The button's own box holds no height and takes no pointer, its
         line included, so that box is the whole target: one centered on a title that stands high
         would reach above the row and take the row above's pointer. A press on it is the
         button's, and so is its hover. */
      @media (hover: hover) {
        .todo-row > .todo-info {
          display: block;
          box-sizing: border-box;
          align-self: baseline;
          position: static;
          block-size: 0;
          pointer-events: none;
          margin-block: calc(-12px - 0.5ex) calc(12px + 0.5ex);
          padding-block: 0;
          font: inherit;
          line-height: 0;
          text-align: center;
        }

        .todo-row > .todo-info > .todo-icon,
        .todo-row > .todo-info::before {
          display: inline-block;
          vertical-align: middle;
        }

        /* The circle, drawn over by the icon at its middle; its margins leave the line the icon's
           width, so text-align centers both. */
        .todo-row > .todo-info::before {
          position: static;
          inline-size: 24px;
          block-size: 24px;
          margin-inline: -2px -22px;
        }

        /* Its inline offsets left to the box's place in the button, it stands in the button's
           column wherever that falls, as on a row too narrow for its faces and the column both. */
        .todo-row > .todo-info::after {
          content: '';
          display: block;
          position: absolute;
          inset-block-start: 0;
          inline-size: inherit;
          block-size: max(44px, calc(50% + 22px));
          border-radius: 18px / 22px;
          pointer-events: auto;
        }
      }

      @supports (height: 1cap) {
        .todo-row > .todo-info {
          margin-block: calc(-12px - 0.5cap) calc(12px + 0.5cap);
        }

        .todo-row > .todo-info > .todo-icon {
          vertical-align: calc(0.5cap - 10px);
        }

        .todo-row > .todo-info::before {
          vertical-align: calc(0.5cap - 12px);
        }
      }
    }

    .todo-faces-end {
      --todo-face: 1.25em;
    }

    /* In the sidebar faces take its titles' size, which the author can set, not its smaller
       secondary text's. */
    .todo-sb .todo-faces {
      font-size: var(--todo-sb-title-size, 1em);
    }

    /* First on the line under a two-line row's title in the sidebar's Lists mode (DESIGN A45, N5):
       at that line's size, no taller than its line, as a source's avatar there is, so the row
       keeps the height the sidebar planned for two lines of text. */
    .todo-meta-line {
      display: flex;
      align-items: center;
      column-gap: 6px;
      min-inline-size: 0;
    }

    .todo-meta-line > .todo-meta {
      min-inline-size: 0;
    }

    .todo-sb .todo-faces.todo-faces-below {
      --todo-face: min(
        calc(var(--todo-sb-meta-mark) + 2px),
        calc(var(--todo-sb-meta-leading) * 1em)
      );
      font-size: var(--todo-sb-meta-size);
    }

    /* Before the due beside a one-line row's title, so every due keeps its column. */
    .todo-faces-due {
      --todo-face: 1.25em;
      align-self: center;
    }

    /* After a lane's title, at a row avatar's size (A17). */
    .todo-faces-after {
      --todo-face: 1em;
      margin-inline-start: 0.35em;
    }

    /* Several assignees in the list's avatar's place on a calendar day (people.ts › slotAvatar,
       backlog item 849): each the size one draws there, overlapping as faces do, nothing between
       them, the gap after the last as after one; "+N" is a neutral avatar of the same size. */
    .todo-slot-stack,
    .month-line-label > .todo-slot-stack {
      display: inline-flex;
      flex: none;
      align-items: center;
      margin-inline-end: 0;
      vertical-align: middle;
      text-indent: 0;
      isolation: isolate;
    }

    .todo-slot-stack > .ccp-avatar.row-avatar:not(:last-child) {
      margin-inline-end: calc(var(--ccp-avatar-diameter) * -0.23);
    }

    /* The details' Assigned to and Priority (popover.ts › pickers, backlog item 827): dropdown
       rows as Reminders draws them, the row a field row whose value shows the choice, opening the
       card's one menu (choice-menu.ts, backlog item 843). */
    .todo-pick {
      position: relative;
    }

    .todo-pick-row:disabled {
      cursor: default;
    }

    .todo-pick-row .field-value {
      color: var(--dim-text);
    }

    .todo-pick-row .field-value > span {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .todo-pick-row .todo-priority {
      margin: 0;
    }

    .todo-pick-face {
      display: inline-flex;
      flex: none;
    }

    /* A priority's marks in its menu's option (choice-menu.ts), in a column of their own. */
    .choice-option > .todo-priority {
      margin: 0;
      min-inline-size: 1.6em;
    }

    .todo-faces-tile {
      --todo-face: 22px;
    }

    /* "Which list?" (popover.ts › whichList, RD8 §3): its question, then each list offered as a
       choice of its own, its mark and its name, the one chosen outlined in the accent's ink. */
    .todo-which {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .todo-which-label {
      color: var(--dim-text);
    }

    .todo-which-choices {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .todo-which-choice {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-block-size: 36px;
      max-inline-size: 100%;
      padding: 4px 12px;
      border: 1.5px solid transparent;
      border-radius: 18px;
      background: var(--button, rgba(127, 127, 127, 0.16));
      color: var(--text, var(--primary-text-color));
      font: inherit;
      cursor: pointer;
    }

    @media (pointer: coarse) {
      .todo-which-choice {
        min-block-size: 44px;
      }
    }

    .todo-which-choice[aria-checked='true'] {
      border-color: var(--accent-ink, var(--primary-color));
    }

    @media (hover: hover) {
      .todo-which-choice:not(:disabled):hover {
        background-image: linear-gradient(var(--hover-wash), var(--hover-wash));
      }
    }

    .todo-which-choice:not(:disabled):active {
      background-image: linear-gradient(var(--press-wash), var(--press-wash));
    }

    .todo-which-choice:disabled {
      cursor: default;
      opacity: 0.6;
    }

    .todo-which-name {
      min-inline-size: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    @media (forced-colors: active) {
      .todo-which-choice[aria-checked='true'] {
        border-color: Highlight;
      }
    }

    /* Priority: one to three marks before the title, in a blue that reads on the card's light and
       dark themes alike (backlog item 817): the theme's text color pulls it darker on a light card
       and lighter on a dark one. A theme sets --calendar-card-todo-priority-color. */
    .todo-priority {
      margin-inline-end: 0.25em;
      font-weight: 700;
      letter-spacing: 0.02em;
      color: var(--calendar-card-todo-priority-color, #1155a6);
    }

    @supports (color: color-mix(in oklab, red, blue)) {
      .todo-priority {
        color: var(
          --calendar-card-todo-priority-color,
          color-mix(in oklab, #1e88e5 70%, var(--primary-text-color, #212121))
        );
      }
    }

    @media (forced-colors: active) {
      .todo-priority {
        color: CanvasText;
      }

      /* A face's round rim still tells it from a list's square mark where no color shows. An
         avatar draws its own (todos/avatar.ts), which this would double. */
      .todo-face:not(.ccp-avatar) {
        border: 1px solid CanvasText;
        color: CanvasText;
        background: Canvas;
      }
    }

    /* A profile's avatar (todos/avatar.ts) and its ring, last: tests read this sheet's first
       forced-colors block as its own. */
    ${avatarStyles(css)}
    ${avatarRingStyles(css, surfaces)}
    ${avatarRingStyles(css, details)}
  `;
}
