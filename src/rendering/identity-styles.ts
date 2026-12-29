/**
 * The profiles' stylesheet (backlog item 821): their avatars (`todos/avatar.ts`) wherever the
 * card draws one, the tag a label can be drawn as, the faces on the calendar filter's chips, and
 * the filter's Only (backlog item 823). Apart from the card's own stylesheet, and adopted only by
 * a card with a profile or a tag (`syncIdentityStyles`), so a card with neither adopts exactly
 * the sheets it always did.
 */

import { type CSSResult, css, unsafeCSS } from 'lit';

import { originalOf } from './pointer-feedback';
import type * as Types from '../config/types';
import { avatarRingStyles, avatarStyles } from '../todos/avatar';
import * as Helpers from '../utils/helpers';

/**
 * The filter menu's faces, which the ring rule draws on (DESIGN A42). Out here rather than inline
 * below: the build's comment stripper reads a stylesheet nested inside another as the end of it.
 */
const MENU_FACE_RINGS = avatarRingStyles(css, unsafeCSS('.legend-menu-face'));

export const identityStyles: CSSResult = css`
  ${avatarStyles(css)}
  ${MENU_FACE_RINGS}

  /* A tag: a label's words in a neutral gray tag, the text color mixed 9% into nothing behind the
     text color, smaller and medium weight. Compact lines and Grid inherit their smaller text. */
  .calendar-label.label-tag {
    display: inline-block;
    padding: 0.06em 0.42em;
    border-radius: 0.36em;
    background: color-mix(in srgb, var(--primary-text-color) 9%, transparent);
    color: var(--primary-text-color);
    font-size: 0.78em;
    font-weight: var(--ha-font-weight-medium, 500);
    line-height: 1.3;
    text-indent: 0;
    vertical-align: 0.08em;
    white-space: nowrap;
  }

  .calendar-label.label-tag::after {
    content: none;
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .calendar-label.label-tag {
      background: var(--secondary-background-color, #e5e5e5);
    }
  }

  @media (forced-colors: active) {
    .calendar-label.label-tag {
      border: 1px solid CanvasText;
    }
  }

  /* An avatar ahead of a title, in a label's place and at a label's size: the same 4px gap, and
     1em of the event's text, a picture label's height, on a row, on a Month line and on a Grid
     block, whatever the profile writes on a line one line of text high. An all-day title pill
     draws it as large as a picture label there. */
  .ccp-avatar.row-avatar {
    --ccp-avatar-diameter: var(--ccp-avatar-size, 1em);
    margin-inline-end: 4px;
    vertical-align: middle;
  }

  .month-line .ccp-avatar.row-avatar,
  .grid-event .ccp-avatar.row-avatar,
  .grid-banner .ccp-avatar.row-avatar {
    --ccp-avatar-size: 1em;
    margin-inline-end: 3px;
  }

  .allday-title-pill .ccp-avatar.row-avatar {
    --ccp-avatar-size: 1.16em;
  }

  /* The avatars of an event several profiles' calendars hold (rendering/avatar.ts › drawAvatarRun,
     A32), overlapping as a to-do's assignees do in the same place (todos/people.ts › slotAvatar):
     each the size one draws there, nothing drawn between them, the gap after the last as after
     one; "+N" is a neutral avatar of the same size. */
  .ccp-avatar-stack {
    display: inline-flex;
    flex: none;
    align-items: center;
    margin-inline-end: 4px;
    vertical-align: middle;
    text-indent: 0;
    isolation: isolate;
  }

  .month-line .ccp-avatar-stack,
  .grid-event .ccp-avatar-stack,
  .grid-banner .ccp-avatar-stack {
    margin-inline-end: 3px;
  }

  .ccp-avatar-stack > .ccp-avatar.row-avatar {
    margin-inline-end: 0;
  }

  .ccp-avatar-stack > .ccp-avatar.row-avatar:not(:last-child) {
    margin-inline-end: calc(var(--ccp-avatar-diameter) * -0.23);
  }

  /* A Month line or bar too narrow for six characters of its title gives way: its tags first, then its
     avatars, a to-do's faces among them, and its icon and picture labels (utils/month-line-fit.ts,
     A24). */
  [data-gives-way][data-given] .label-tag,
  [data-gives-way][data-given='all'] .row-avatar,
  [data-gives-way][data-given='all'] .ccp-avatar-stack,
  [data-gives-way][data-given='all'] .todo-slot-stack,
  [data-gives-way][data-given='all'] .label-icon,
  [data-gives-way][data-given='all'] .label-image {
    display: none;
  }

  /* Its icon holds its place from the start: Home Assistant's icon has no width until it has drawn
     itself, after the line was measured, and nothing measures the line again for that. */
  [data-gives-way] .label-icon {
    min-inline-size: var(--mdc-icon-size);
  }

  /* A wrapped title hangs after an avatar, as it does after an icon label: weighed as one class,
     so an icon, a picture or an emoji label beside it hangs the title as it always did, and Grid's
     own indent and a scrolling title's below still win. */
  .summary:where(:has(> .ccp-avatar.row-avatar, > .ccp-avatar-stack)) {
    text-indent: calc(-1 * (var(--ccp-avatar-size, 1em) * var(--ccp-avatar-span, 1) + 4px));
    padding-inline-start: calc(
      var(--ccp-avatar-size, 1em) * var(--ccp-avatar-span, 1) + 4px +
        var(--calendar-card-summary-inline-room, 0px)
    );
  }

  /* Several overlapping are as wide as one plus 0.77 of one for each after it, which the hanging
     indent above takes in. */
  .summary:has(> .ccp-avatar-stack[data-count='2']) {
    --ccp-avatar-span: 1.77;
  }

  .summary:has(> .ccp-avatar-stack[data-count='3']) {
    --ccp-avatar-span: 2.54;
  }

  .summary:has(> .ccp-avatar-stack[data-count='4']) {
    --ccp-avatar-span: 3.31;
  }

  .summary.summary-scroll:where(:has(> .ccp-avatar.row-avatar, > .ccp-avatar-stack)) {
    text-indent: 0;
    padding-inline-start: var(--calendar-card-summary-inline-room, 0px);
  }

  .summary:where(:has(> .ccp-avatar.row-avatar, > .ccp-avatar-stack)) > .event-title {
    vertical-align: middle;
  }

  /* A lane's header draws its profile's avatar as large as a picture label there. */
  .lane-label > .ccp-avatar.lane-avatar {
    --ccp-avatar-size: 2.25em;
  }

  /* A face sits at the chip's start: the profile's avatar, as tall as the chip's text. */
  .legend-chip.faced {
    gap: 5px;
    padding-inline-start: 3px;
  }

  .legend-chip-face {
    --ccp-avatar-size: 18px;
    display: inline-grid;
    flex: none;
    place-items: center;
    inline-size: 18px;
    block-size: 18px;
    line-height: 1;
  }

  /* Initials on a chip, which is tinted in the profile's color, would sit on a disc of nearly the
     same tint. The disc takes a fixed tone of the color instead, deep on a light card and pale on a
     dark one, and the letters the color itself where it stands far enough from that disc, else
     the color moved toward the other side, its chroma capped there so a vivid color clipped into
     sRGB keeps its lightness. Measured on all 19 of Home Assistant's colors and odd ones (pale
     yellow, navy, near-black, a theme token): at least APCA Lc 69 and 5.8:1. Browsers without
     relative colors keep the tinted disc, and forced colors their own.
     The same holds wherever initials sit on a surface tinted in their color, or on a gray one in
     a profile's without one, the neutral disc and "+N" included: Grid's and Month's blocks and
     banners, an all-day title pill, and a to-do's pill and marker in Grid. Measured there, the
     tinted disc stood at 1.00 to 1.17:1 against its surface. A filled pill is the color itself, on
     which the pale tinted disc already stands apart and the deep tone would not, and an outline
     pill is no surface but a ring. A picture, an
     icon or an emoji keeps its own disc. */
  @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
    (width: round(1px, 1px)) {
    @media (forced-colors: none) {
      .legend-chip-face:not(.legend-only-mark, .legend-menu-face) > .ccp-avatar.ccp-avatar-initials,
      .legend-chip-face:not(.legend-only-mark, .legend-menu-face)
        > .ccp-avatar.ccp-avatar-picture[data-avatar-failed],
      :is(.grid-event, .grid-banner, .todo-grid-pill, .todo-grid-marker)
        .ccp-avatar.ccp-avatar-initials,
      :is(.grid-event, .grid-banner, .todo-grid-pill, .todo-grid-marker)
        .ccp-avatar.ccp-avatar-picture[data-avatar-failed],
      .allday-title-pill:not(.allday-pill-filled):not(.allday-pill-outline)
        .ccp-avatar.ccp-avatar-initials,
      .allday-title-pill:not(.allday-pill-filled):not(.allday-pill-outline)
        .ccp-avatar.ccp-avatar-picture[data-avatar-failed] {
        --ccp-chip-dark: var(--calendar-card-avatar-dark, 0);
        background: oklch(
          from var(--ccp-avatar-color)
            calc(0.3 * (1 - var(--ccp-chip-dark)) + 0.94 * var(--ccp-chip-dark))
            calc(min(c, 0.1) * (1 - var(--ccp-chip-dark)) + min(c, 0.08) * var(--ccp-chip-dark)) h
        );
        color: oklch(
          from var(--ccp-avatar-color)
            calc(max(l, 0.86) * (1 - var(--ccp-chip-dark)) + min(l, 0.44) * var(--ccp-chip-dark))
            calc(
              min(c, 0.1 + clamp(0, (l - 0.86) * 100000, 1)) * (1 - var(--ccp-chip-dark)) +
                min(c, 0.14 + clamp(0, (0.44 - l) * 100000, 1)) * var(--ccp-chip-dark)
            )
            h
        );
      }
    }
  }

  .large-controls .legend-chip.faced {
    padding-inline-start: 4px;
  }

  .large-controls .legend-chip-face {
    --ccp-avatar-size: 24px;
    inline-size: 24px;
    block-size: 24px;
  }

  /* The filter menu's avatar carries its profile's color as a ring, as the editor's Profiles list
     does (DESIGN A42), and is drawn larger than a chip's face. One size with large controls too,
     where the rows are taller anyway. */
  .legend-chip-face.legend-menu-face {
    --ccp-avatar-size: 26px;
    inline-size: 26px;
    block-size: 26px;
  }

  /* A faced chip draws no ring for its lists (todo-styles.ts): drawn on the face's rim it covered
     a picture's edge and pushed into an initial or an icon. Its face says the rest: dimmed while
     the profile is partly shown, whichever part is hidden, which the chip's aria-checked="mixed"
     and the menu's mixed checkbox say in words, and gray while hidden. The face keeps its own start padding. */
  .legend-chip.faced.todo-list,
  .legend-chip.faced.person {
    padding-inline-start: 3px;
  }

  .legend-chip.faced.todo-list::after,
  .legend-chip.faced.person::after {
    content: none;
  }

  .large-controls .legend-chip.faced.todo-list,
  .large-controls .legend-chip.faced.person {
    padding-inline-start: 4px;
  }

  /* Read off aria-checked, which counts every member, as hidden-calendar does on a chip with
     members (legend.ts › chipClass): a profile whose calendars alone are hidden is partly shown
     too, so is one with one of several calendars hidden from the menu (A23), and one of several
     lists that are all hidden is hidden. */
  .legend-chip.faced[aria-checked='mixed'] .legend-chip-face {
    filter: none;
    opacity: 0.5;
  }

  .legend-chip.faced[aria-checked='false'] .legend-chip-face {
    filter: grayscale(1);
    opacity: 0.6;
  }

  .legend-chip.hidden-calendar .legend-chip-face {
    filter: grayscale(1);
    opacity: 0.6;
  }

  /* The filter menu's rows lead with the profile's avatar after the checkbox (A40), dimmed as the
     chip's is: gray while the profile is hidden, faded while it is partly shown. The menu is not
     tinted, so the face keeps its own disc rather than the chip's fixed tone. */
  .legend-menu-row.partly .legend-menu-face {
    opacity: 0.5;
  }

  .legend-menu-row.hidden-calendar .legend-menu-face {
    filter: grayscale(1);
    opacity: 0.6;
  }

  /* A row's kind where it has no avatar, as the editor's All Calendars & Lists draws it: a calendar
     or a list (A40). Quiet, so the checkbox and the name lead. Here rather than in the card's own
     sheet, so a card that draws neither adopts nothing new (_syncIdentitySheet). */
  .legend-menu-kind {
    display: inline-grid;
    flex: none;
    place-items: center;
    inline-size: 18px;
    block-size: 18px;
    color: var(--secondary-text-color);
  }

  .legend-menu-kind > svg {
    inline-size: 18px;
    block-size: 18px;
    fill: currentColor;
  }

  /* A profile with two or more calendars or lists in the filter menu (A23): its row, a button
     opening its split beside it, and the split under it, each of its calendars and lists, hanging
     from a guide line under the profile's checkbox. The button rests on nothing, as the rows do,
     and a short hairline before its chevron says it is a control of its own. Here rather than in
     the to-do seams' sheet, which only a card with lists adopts: a card of calendars alone draws
     these rows too, and without them its button fell under its row, an empty gray block (backlog
     item 889). The card adopts this sheet wherever it draws such a button (_syncIdentitySheet). */
  .legend-menu-person,
  .legend-menu-split {
    display: flex;
    flex-direction: column;
    gap: 2px;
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

  /* A profile's name takes two lines at most, then an ellipsis (backlog item 893): at 320px a long
     one wrapped to three or four beside its chevron and Only. Its row then shows the full name as
     its tooltip, as a chip does (menu.ts › paintMenu), and a screen reader reads it whole. A shared
     space's name keeps the second line saying what it holds, so it is left to wrap. */
  .legend-menu-name:not(:has(.legend-menu-sources)) {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    overflow: hidden;
  }

  /* A cut name reads in its own text's direction, so its ellipsis ends it (menu.ts › paintMenu),
     and keeps the menu's side, beside its avatar. Right-aligned, a left-to-right name's ellipsis
     overhangs its box in Chromium, which clipped its last dot; the end padding takes it in. */
  .legend-menu-name[dir='auto'] {
    text-align: left;
  }

  .legend-menu-row:dir(rtl) > .legend-menu-name[dir='auto'] {
    padding-inline-end: 0.3em;
    text-align: right;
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
    color: var(--calendar-card-menu-disclose-fallback, var(--secondary-text-color));
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
  }

  /* The chevron's ink and its press wash, carried in two colors a button does not draw, so the
     menu's controller tests the ink on the menu and under the wash and hands it the menu's text
     color where it would not hold 3:1 (menu.ts › paintMenu), as it does a filter row's check.
     The secondary text color holds on the default themes, so they draw it as before. */
  .legend-menu-disclose {
    text-decoration-color: var(--secondary-text-color);
    column-rule-color: var(--calendar-card-toolbar-step-pressed);
  }

  .legend-menu-disclose::before {
    content: '';
    position: absolute;
    inset-block: 12px;
    inset-inline-start: -1px;
    width: 1px;
    background: var(--divider-color);
  }

  /* Forced colors drop every background, the hairline's with them: it is drawn in the system's
     text color there, as Only's edge and the menu's other rules are. */
  @media (forced-colors: active) {
    .legend-menu-disclose::before {
      forced-color-adjust: none;
      background: CanvasText;
    }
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

  /* ===== ONLY (backlog item 823) ===== */

  .legend-menu-only:focus,
  .legend-only-clear:focus {
    outline: none;
  }

  /* The accent as text, held to the contrast the menu's commands hold, in their first two tiers
     (.legend-menu-action in styles.ts); the relative-color tier stays in the card's own sheet. */
  .legend-menu-only {
    --calendar-card-accent-ink: color-mix(
      in srgb,
      var(--calendar-card-accent-ink-source) 30%,
      var(--primary-text-color)
    );
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .legend-menu-only {
      --calendar-card-accent-ink: var(--primary-text-color);
    }
  }

  @supports (color: color-mix(in oklab, red, blue)) {
    .legend-menu-only {
      --calendar-card-accent-ink: color-mix(
        in oklab,
        var(--calendar-card-accent-ink-source) 45%,
        var(--primary-text-color)
      );
    }
  }

  .legend-menu-only:focus-visible,
  .legend-only-clear:focus-visible {
    outline: 2px solid var(--calendar-card-focus-ring-color);
    outline-offset: -2px;
  }

  @media (hover: hover) {
    .legend-menu-only:hover {
      background: color-mix(in srgb, var(--primary-text-color) 6%, transparent);
    }
  }

  /* A press washes Only's controls as it washes the menu's rows (styles.ts › .legend-menu-row):
     every card with two or more profiles draws them (backlog item 782). */
  .legend-menu-only:active,
  .legend-only-clear:active {
    transition-duration: var(--calendar-card-motion-press, 15ms);
    background: var(--calendar-card-wash-pressed);
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .legend-menu-only:active,
    .legend-only-clear:active {
      background: rgba(128, 128, 128, 0.16);
    }
  }

  @media (forced-colors: active) {
    .legend-menu-only:active:not(:focus-visible),
    .legend-only-clear:active:not(:focus-visible) {
      outline: 3px double Highlight;
      outline-offset: -3px;
    }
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

  /* The filter menu's rows each end in Only, a text button outside the row's label so it never
     toggles the chip: in the accent, as the menu's commands are, with a 44px target. Its corners
     round at the row's end alone, by logical side, so a right-to-left menu mirrors them. */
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
    border-start-start-radius: 0;
    border-start-end-radius: 8px;
    border-end-end-radius: 8px;
    border-end-start-radius: 0;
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
    .legend-menu-only[aria-pressed='true'],
    .legend-only-pill {
      background: var(--calendar-card-toolbar-fill);
    }
  }

  /* Forced colors drop the dot's fill and the pill's tint with it: the dot is drawn in the system's
     text color, as a list's dot is. */
  @media (forced-colors: active) {
    .legend-only-pill {
      border: 1px solid ButtonText;
    }

    .legend-only-dot {
      forced-color-adjust: none;
      background: CanvasText;
    }

    .legend-menu-only[aria-pressed='true'] {
      outline: 2px solid Highlight;
      outline-offset: -2px;
    }
  }
`;

const adopted = new WeakSet<ShadowRoot>();

/**
 * Whether a root holds the profiles' stylesheet now.
 *
 * @param root - A shadow root
 * @returns True where {@link syncIdentityStyles} adopted it
 */
export function hasIdentityStyles(root: ShadowRoot): boolean {
  return adopted.has(root);
}

/** The property the avatars' letters read to know the card is dark (`todos/avatar.ts`). */
const DARK_PROPERTY = '--calendar-card-avatar-dark';

/**
 * Whether a card's configuration asks for the profiles' stylesheet before anything is drawn: a
 * calendar or list whose label holds a tag. The card adopts it as well wherever it draws the
 * filter or an avatar (`calendar-card-pro.ts` › `_syncIdentitySheet`).
 *
 * @param config - The card's configuration
 * @returns True where it does
 */
export function needsIdentityStyles(config: Types.Config | undefined): boolean {
  if (config === undefined) return false;
  const known = needs.get(config);
  if (known !== undefined) return known;
  const tagged = (entry: unknown): boolean => {
    if (entry === null || typeof entry !== 'object') return false;
    const { label, label_type: type } = entry as { label?: unknown; label_type?: unknown };
    return Helpers.labelPartsOf(label, type).some((part) => part.tag);
  };
  const lists = config.todo_lists;
  const answer =
    (Array.isArray(config.entities) && config.entities.some(tagged)) ||
    (Array.isArray(lists) && lists.some(tagged));
  needs.set(config, answer);
  return answer;
}

/** The answer per configuration, which is never changed once read (AGENTS.md). */
const needs = new WeakMap<Types.Config, boolean>();

/**
 * Whether a card's configuration can draw an avatar: a calendar or list whose profile has one and
 * which leaves `show_avatar` on, or lists of a card with several profiles, whose to-dos can draw
 * their assignees' faces. The Day Panel reads it, which draws its rows before the card can see
 * them (`calendar-card-pro.ts` › `_syncPanelIdentityStyles`).
 *
 * @param config - The card's configuration
 * @returns True where it can
 */
export function mayDrawAvatar(config: Types.Config | undefined): boolean {
  if (config === undefined) return false;
  const known = drawsAvatar.get(config);
  if (known !== undefined) return known;
  const projection = config._profiles;
  const avatarOf = (owner: string | undefined) =>
    owner !== undefined &&
    projection?.profiles.find((profile) => profile.id === owner)?.avatar !== 'none';
  const lists = Array.isArray(config.todo_lists) ? config.todo_lists : [];
  const answer =
    (Array.isArray(config.entities) &&
      config.entities.some(
        (entry) =>
          typeof entry !== 'string' && entry.show_avatar !== false && avatarOf(entry._ownerId),
      )) ||
    lists.some((list) => {
      if (list === null || typeof list !== 'object') return false;
      const { entity, show_avatar } = list as { entity?: unknown; show_avatar?: unknown };
      return (
        show_avatar !== false &&
        typeof entity === 'string' &&
        avatarOf(projection?.lists[entity]?.owner)
      );
    }) ||
    (lists.length > 0 && (projection?.profiles.length ?? 0) > 1);
  drawsAvatar.set(config, answer);
  return answer;
}

/** The answer per configuration, which is never changed once read (AGENTS.md). */
const drawsAvatar = new WeakMap<Types.Config, boolean>();

/**
 * Adds the profiles' stylesheet to a card's root while it needs it, and takes it off again once
 * it does not; as a `<style>` element where constructable style sheets are missing. A root that
 * never had one is left alone. While it is on, the card's host says whether the card is dark, which
 * the avatars' letters read.
 *
 * @param root - The card's shadow root
 * @param wanted - Whether the card needs it ({@link needsIdentityStyles})
 * @param dark - Whether the card is drawn dark
 */
export function syncIdentityStyles(root: ShadowRoot, wanted: boolean, dark = false): void {
  const sheet = identityStyles.styleSheet;
  const host = root.host as HTMLElement | undefined;
  if (wanted) {
    // Written only for a dark card, so a light one's host keeps the markup it had.
    if (dark) host?.style?.setProperty(DARK_PROPERTY, '1');
    else host?.style?.removeProperty(DARK_PROPERTY);
    if (adopted.has(root)) return;
    adopted.add(root);
    if (sheet) {
      // Right after the root's own sheets, ahead of the to-do seams' and the to-dos', which are
      // adopted later and come last, so a to-do surface's own rules win the cascade over these.
      // A panel holds the card's sheet among its own (the Day Panel draws the card's rows): ahead
      // of it, the card's summary padding undid the avatar's hanging indent and clipped it.
      const own = Math.max(
        1,
        (host?.constructor as { elementStyles?: readonly unknown[] } | undefined)?.elementStyles
          ?.length ?? 1,
      );
      const sheets = root.adoptedStyleSheets;
      root.adoptedStyleSheets = [...sheets.slice(0, own), sheet, ...sheets.slice(own)];
      return;
    }
    const style = document.createElement('style');
    style.textContent = identityStyles.cssText;
    style.dataset.identities = '';
    root.appendChild(style);
    return;
  }
  if (!adopted.delete(root)) return;
  host?.style?.removeProperty(DARK_PROPERTY);
  // The root may hold the pointer answers' copy of it (`pointer-feedback.ts`), not the sheet.
  if (sheet) {
    root.adoptedStyleSheets = root.adoptedStyleSheets.filter((each) => originalOf(each) !== sheet);
  }
  root.querySelector('style[data-identities]')?.remove();
}

/**
 * The same ring on a lane's head, the mode menu's lanes included, where a picture otherwise says
 * nothing of its profile's color (backlog item 1055). A sheet of its own, adopted only by a root that
 * draws such an avatar (`syncLaneRingStyles`), so every other card's sheets stay as they were.
 */
export const laneRingStyles: CSSResult = avatarRingStyles(css, unsafeCSS('.lane-label'));

const ringed = new WeakSet<ShadowRoot>();

/**
 * Adds the lane heads' rings to a root that draws an avatar over a lane, right after the profiles'
 * stylesheet, and takes them off again once it draws none; as a `<style>` element where
 * constructable style sheets are missing.
 *
 * @param root - The card's shadow root
 * @param wanted - Whether it draws an avatar on a lane's head, with the profiles' stylesheet on
 */
export function syncLaneRingStyles(root: ShadowRoot, wanted: boolean): void {
  const sheet = laneRingStyles.styleSheet;
  if (wanted) {
    if (ringed.has(root)) return;
    ringed.add(root);
    if (sheet) {
      const sheets = root.adoptedStyleSheets;
      const at = sheets.findIndex((each) => originalOf(each) === identityStyles.styleSheet);
      root.adoptedStyleSheets =
        at < 0 ? [...sheets, sheet] : [...sheets.slice(0, at + 1), sheet, ...sheets.slice(at + 1)];
      return;
    }
    const style = document.createElement('style');
    style.textContent = laneRingStyles.cssText;
    style.dataset.laneRings = '';
    root.appendChild(style);
    return;
  }
  if (!ringed.delete(root)) return;
  if (sheet) {
    root.adoptedStyleSheets = root.adoptedStyleSheets.filter((each) => originalOf(each) !== sheet);
  }
  root.querySelector('style[data-lane-rings]')?.remove();
}
