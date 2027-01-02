/**
 * Every hover and press the card draws, harmonized (backlog item 558).
 *
 * A control answers the pointer and a press with one step of the card's accent over what it rests
 * on: the wash where it rests on nothing, the toolbar's fills where it rests on the toolbar's gray,
 * and the toolbar's step where it is a segment over a track that is the gray already. A control in
 * a color of its own steps that color. The sidebar's list title once took the toolbar's fills
 * while the to-do rows under it washed, which drew it about three times as strong. Since backlog
 * item 732 the wash is the color of what it washes, an event its calendar's and a to-do its
 * list's, so one family holds every color: each element sets the color, the rules read the token.
 *
 * Read from the stylesheets' text, as the other stylesheet tests are: happy-dom matches no :hover
 * and parses no color-mix(). Every hover or press paint, including the dense ring's mouse-driven
 * disc, is classified by value and pinned in the table. The browser measurement is the
 * evidence for what is drawn.
 */

import { type CSSResult, css } from 'lit';
import { describe, expect, it } from 'vitest';

import { type Declaration, declarations } from './helpers/css-declarations';
import { DayPanel } from '../src/rendering/day-panel';
import editorStyles from '../src/rendering/editor/styles';
import { EventPopover } from '../src/rendering/event-popover';
import { identityStyles } from '../src/rendering/identity-styles';
import { cellStyles, shellStyles } from '../src/rendering/popover-shell';
import { SearchPanel } from '../src/rendering/search-panel';
import {
  TOOLBAR_FILLS,
  TOOLBAR_FILLS_WITHOUT_COLOR_MIX,
  cardStyles,
} from '../src/rendering/styles';
import { EVENT_WASH_HOVER, EVENT_WASH_PRESSED, STATE_INK } from '../src/rendering/styles/wash';
import { todoSeamStyles } from '../src/rendering/todo-styles';
import { todoStyles } from '../src/todos/styles';

const flat = (value: string): string => value.replace(/\s+/g, ' ').trim();
/** A value with its whitespace collapsed and none inside parentheses, which Prettier moves. */
const flatCalc = (value: string): string => flat(value).replace(/\(\s/g, '(').replace(/\s\)/g, ')');
const HOVER_WASH = flat(EVENT_WASH_HOVER.cssText);
const PRESS_WASH = flat(EVENT_WASH_PRESSED.cssText);
const NO_MIX = '@supports not (color: color-mix(in srgb, red, blue))';

/** The Day Panel's own rules, after the shell's and the card's sheets it adopts first. */
const dayPanelStyles = DayPanel.styles as CSSResult[];
const dayPanelOwn = dayPanelStyles[dayPanelStyles.length - 1];

const SHEETS: Readonly<Record<string, CSSResult>> = {
  card: cardStyles,
  seams: todoSeamStyles,
  profiles: identityStyles,
  todos: todoStyles(css),
  'day panel': dayPanelOwn,
  'event popover': EventPopover.styles as CSSResult,
  search: SearchPanel.styles as CSSResult,
};

// A day's date or header names its wash in a property, which a layer of the day's own paints
// (THE DAY'S WASH), so the property is read as what the hover paints.
const PAINTS =
  /^(background|background-color|background-image|box-shadow|--calendar-card-day-add-wash)$/;
const POINTER_STATES = /:(hover|active)\b|\[data-ring-hover\]/;

/** The strength a value reads: `hover`, `pressed`, or `-` where it names none. */
function strength(value: string): string {
  if (/hover/.test(value)) return 'hover';
  if (/press/.test(value)) return 'pressed';
  return '-';
}

/**
 * What a value paints, by family.
 *
 * @param value - The declared value, whitespace collapsed
 * @returns The family's name, or the value itself where it is none of them
 */
function family(value: string): string {
  const v = value.replace(/^inset 0 0 0 100vmax /, '');
  if (v === 'transparent' || v === 'none') return 'clear';
  if (
    v === HOVER_WASH ||
    v === PRESS_WASH ||
    /^var\(--todo-row-wash-(hover|pressed)\)$/.test(v) ||
    v === 'var(--calendar-card-day-add-wash)' ||
    // An event's own wash, laid on its cell on a day with to-dos (backlog item 864).
    /^color-mix\( in srgb, var\(--todo-day-event-ink\) var\(--calendar-card-event-(hover|pressed)-share, var\(--calendar-card-wash-(hover|pressed)-share, \d+%\)\), transparent \)$/.test(
      v,
    )
  ) {
    return 'wash';
  }
  // A checkbox's disc, in its list's color where it has one, the card's accent otherwise and the
  // popover's in a to-do's details: the color it will fill with once checked (backlog items 731 and
  // 732). Stronger than a wash, as it is a smaller shape.
  if (
    /^color-mix\( in srgb, var\(--calendar-card-todo-ring, var\(--ha-ripple-hover-color, var\(--accent\)\)\) var\(--calendar-card-disc-(hover|pressed)-share, \d+%\), transparent \)$/.test(
      v,
    )
  ) {
    return 'disc';
  }
  // A popover's button lays a layer over its own fill: the accent's wash, the color away from the
  // text of a button filled with the accent, or a destructive one's red. The add row's Add is
  // filled with the primary as Save is, and lays the color away from its text the same way
  // (backlog item 562).
  // A scrolling lane date's strip lays the wash over its own ground and line, as layers (THE DAY'S
  // WASH): the top layer is what it paints under the pointer.
  if (
    /^linear-gradient\(var\(--calendar-card-day-add-wash\), var\(--calendar-card-day-add-wash\)\), /.test(
      v,
    )
  )
    return 'wash';
  const layer = /^linear-gradient\( ?var\(--([\w-]+)\), var\(--\1\) ?\)$/.exec(v)?.[1];
  // The card's one menu (choice-menu.ts) takes the popover's wash over a popover, the card's over
  // the card, through a token of its own.
  if (
    /^(hover|press)-wash$|^choice-wash-(hover|pressed)$|^calendar-card-day-add-wash$/.test(
      layer ?? '',
    )
  )
    return 'wash';
  // Over a day's own tint or tile, which a color would replace (backlog item 772).
  if (/^calendar-card-wash-(hover|pressed)$/.test(layer ?? '')) return 'wash as an image';
  if (/^(accent|todo-add)-(hover|press)$/.test(layer ?? '')) return 'away from its text';
  if (layer === 'danger-hover' || layer === 'danger-press') return 'own red';
  if (/^var\(--calendar-card-toolbar-fill-(hover|pressed)\)$/.test(v)) return 'fill';
  if (
    /^var\(--calendar-card-toolbar-step-(hover|pressed)\)$/.test(v) ||
    /^linear-gradient\( var\(--calendar-card-toolbar-step-(hover|pressed)\), var\(--calendar-card-toolbar-step-\1\) \)$/.test(
      v,
    )
  ) {
    return 'step';
  }
  return v;
}

/** Every pointer-state paint outside forced colors and the color-mix() floor. */
function states(sheet: CSSResult): Declaration[] {
  return declarations(sheet.cssText).filter(
    (d) =>
      PAINTS.test(d.property) &&
      !d.at.some((at) => at.includes('forced-colors') || at === NO_MIX) &&
      d.selectors.some((selector) => POINTER_STATES.test(selector)) &&
      !d.selectors.every((selector) => selector.startsWith('ha-card:has(')),
  );
}

/** One line per selector: the sheet, the selector, and the family it paints. */
function table(): string[] {
  return Object.entries(SHEETS).flatMap(([name, sheet]) =>
    states(sheet).flatMap((d) =>
      d.selectors
        .filter((selector) => POINTER_STATES.test(selector))
        .map((selector) => `${name} | ${selector} | ${family(d.value)}`),
    ),
  );
}

describe('every hover and press, by family (backlog item 558)', () => {
  it('paints each control in the family of what it rests on, pinned by value', () => {
    expect(table()).toEqual([
      // The toolbar: a filled control steps over its gray, a segment over its track, the month's
      // button, a menu's row and the filter menu's Show all and Hide all, which rest on nothing,
      // wash (backlog item 571).
      'card | .toolbar-button.close-button:hover | color-mix( in srgb, var(--error-color, #db4437) 24%, var(--calendar-card-toolbar-fill) )',
      'card | .toolbar-button.close-button:active | color-mix( in srgb, var(--error-color, #db4437) 32%, var(--calendar-card-toolbar-fill) )',
      'card | .toolbar-button:hover | fill',
      'card | .date-navigation-segment:hover | fill',
      'card | .mode-control:hover | fill',
      'card | .view-switcher-segment:not(.selected):hover | step',
      'card | .custom-menu-row:hover | wash',
      'card | .layout-menu-row:hover | wash',
      'card | .legend-menu-row:hover | wash',
      'card | .legend-menu-action:not(.unavailable):hover | wash',
      'card | .toolbar-month-button:hover | wash',
      'card | .toolbar-button:active | fill',
      'card | .date-navigation-segment:active | fill',
      'card | .mode-control:active | fill',
      'card | .view-switcher-segment:not(.selected):active | step',
      'card | .custom-menu-row:active | wash',
      'card | .layout-menu-row:active | wash',
      'card | .legend-menu-row:active | wash',
      'card | .legend-menu-action:not(.unavailable):active | wash',
      'card | .toolbar-month-button:active | wash',
      // A shown calendar's chip steps its own tint; a hidden one rests on the gray.
      'card | .legend-chip:hover | color-mix(in srgb, var(--calendar-card-legend-color) 34%, transparent)',
      'card | .legend-chip.hidden-calendar:hover | fill',
      'card | .legend-chip:active | color-mix(in srgb, var(--calendar-card-legend-color) 44%, transparent)',
      'card | .legend-chip.hidden-calendar:active | fill',
      'card | .event-link:active | wash',
      // Events, days that add and every "+N more" wash, an event in its own color, one rule for
      // every event now that no wash mixes currentColor (backlog item 732).
      'card | .event-interactive:hover | wash',
      'card | .event-interactive:active | wash',
      'card | .event-button.event-interactive:hover | clear',
      'card | .event-button:hover::before | wash',
      'card | .event-button.event-interactive:active | clear',
      'card | .event-button:active::before | wash',
      // An untinted event's washes on a layer of their own, reaching before its edge, on every
      // card (backlog items 864 and 870).
      'card | .calendar-card-pro:not(.events-tinted) .day-table td.event-tappable:not(.todo-cell) > .event-button:hover::before | clear',
      'card | .calendar-card-pro:not(.events-tinted) .day-table td.event-tappable:not(.todo-cell):has(> .event-button:hover)::after | wash',
      'card | .calendar-card-pro:not(.events-tinted) .day-table td.event-tappable:not(.todo-cell) > .event-button:active::before | clear',
      'card | .calendar-card-pro:not(.events-tinted) .day-table td.event-tappable:not(.todo-cell):has(> .event-button:active)::after | wash',
      'card | .calendar-card-pro:not(.events-tinted) .column-events > .event-interactive:hover | clear',
      'card | .calendar-card-pro:not(.events-tinted):not(.day-line) .column-events > .event-interactive:hover::before | wash',
      'card | .calendar-card-pro.day-line:not(.events-tinted) .column-events > .event-interactive:hover > .event-content::before | wash',
      'card | .calendar-card-pro:not(.events-tinted) .column-events > .event-interactive:active | clear',
      'card | .calendar-card-pro:not(.events-tinted):not(.day-line) .column-events > .event-interactive:active::before | wash',
      'card | .calendar-card-pro.day-line:not(.events-tinted) .column-events > .event-interactive:active > .event-content::before | wash',
      'card | .date-column:has(.day-add-button):hover | wash',
      'card | .column-day-header.day-add-button:hover | wash',
      // While the lanes scroll, the strip clears its ground under the date and lays it, its line
      // and the wash as layers.
      'card | .lane-matrix-scrolls > .lane-day > .date-column:has(.day-add-button):hover::after | clear',
      'card | .lane-matrix-scrolls > .lane-day > .date-column:has(.day-add-button):hover::after | wash',
      'card | .grid-day-header:has(> .column-day-header.day-add-button:hover) | wash',
      // With its lanes' names, but for a count or a Retry in one.
      "card | .grid-day-named:has(> .grid-day-header > .day-add-button):has(> :hover):where( :not(:has(.grid-lane-heads :is(button, [role='button']):hover)) ) | wash",
      'card | .grid-more:hover | wash',
      'card | .grid-more:active | wash',
      'card | .grid-past-mark:hover | wash as an image',
      'card | .grid-past-mark:active | wash as an image',
      'card | button.grid-event-overflow-label:hover | wash',
      'card | button.grid-event-overflow-label:active | wash',
      'card | .month-more:hover | wash',
      'card | .month-more:active | wash',
      // A wide month's day while a press on it does something (backlog item 772).
      "card | :where(.month-container[data-opens]:not([data-opens='day'])) .month-day:hover | wash as an image",
      // A narrow month's day that is not the selected one: a gray tile in its number's box, the
      // shape of today's tile and the selected mark, not the accent (backlog item 752).
      'card | .month-narrow .month-day:not(.month-selected):hover .month-date > .day | linear-gradient( var(--calendar-card-day-mark-hover), var(--calendar-card-day-mark-hover) )',
      'card | .month-narrow .month-day:not(.month-selected):active .month-date > .day | linear-gradient( var(--calendar-card-day-mark-pressed), var(--calendar-card-day-mark-pressed) )',
      'card | .month-day-list-more:hover | wash',
      'card | .month-day-list-more:active | wash',
      'card | .month-day-list-header.day-add-button:hover | wash',
      "card | .week-day:not([aria-pressed='true'], [aria-disabled]):hover > .day | linear-gradient( var(--calendar-card-day-mark-hover), var(--calendar-card-day-mark-hover) )",
      "card | .week-day:not([aria-pressed='true'], [aria-disabled]):active > .day | linear-gradient( var(--calendar-card-day-mark-pressed), var(--calendar-card-day-mark-pressed) )",
      // A Summary day's "+N" is a filled chip, a step up its gray (backlog item 769).
      'card | .summary-more:hover | fill',
      'card | .summary-more:active | fill',
      // The way back in the heading's row steps its own tint, as Close does.
      'card | .day-way-back:hover | color-mix(in srgb, var(--primary-color) 22%, var(--calendar-card-toolbar-fill))',
      'card | .day-way-back:active | color-mix(in srgb, var(--primary-color) 30%, var(--calendar-card-toolbar-fill))',
      // A date that opens its day on a day that adds (backlog item 772).
      'card | .day-opens-apart:hover | wash as an image',
      'card | .day-opens-apart:active | wash as an image',
      // Over a day's list the form of the date that is shown answers, not the button around the forms.
      'card | .month-day-list-header > .day-opens-apart:hover | clear',
      'card | .month-day-list-header > .day-opens-apart:active | clear',
      'card | .month-day-list-header .day-opens-apart:hover :is(.month-day-list-form, .secondary-date) | wash as an image',
      'card | .month-day-list-header .day-opens-apart:active :is(.month-day-list-form, .secondary-date) | wash as an image',
      // A number on a fill of its own.
      'card | .month-date > .day.day-opens-apart.today-tile:hover | linear-gradient( var(--calendar-card-filled-day-hover), var(--calendar-card-filled-day-hover) )',
      'card | .month-date > .day.day-opens-apart:hover > .day-tile | linear-gradient( var(--calendar-card-filled-day-hover), var(--calendar-card-filled-day-hover) )',
      'card | .month-date > .day.day-opens-apart.today-tile:active | linear-gradient( var(--calendar-card-filled-day-pressed), var(--calendar-card-filled-day-pressed) )',
      'card | .month-date > .day.day-opens-apart:active > .day-tile | linear-gradient( var(--calendar-card-filled-day-pressed), var(--calendar-card-filled-day-pressed) )',
      // The open sidebar button steps over its own fill.
      'seams | .todos-button.pressed:hover | step',
      'seams | .todos-button.pressed:active | step',
      // The split's layout pill, as an unselected segment and, raised, as the open sidebar button
      // (backlog item 713).
      "seams | .view-switcher.split .view-switcher-pill[aria-pressed='false']:hover | step",
      "seams | .view-switcher.split .view-switcher-pill[aria-pressed='true']:hover | step",
      "seams | .view-switcher.split .view-switcher-pill[aria-pressed='false']:active | step",
      "seams | .view-switcher.split .view-switcher-pill[aria-pressed='true']:active | step",
      // The button opening a profile's split in the filter's menu rests on nothing beside the
      // profile's row, and steps as the row washes (backlog items 563, 571). In the profiles'
      // sheet, which a card without lists adopts too (backlog item 889).
      'profiles | .legend-menu-disclose:hover | step',
      'profiles | .legend-menu-disclose:active | step',
      // Only and its clear, beside a profile's row (backlog item 823), as they are.
      'profiles | .legend-menu-only:hover | color-mix(in srgb, var(--primary-text-color) 6%, transparent)',
      'profiles | .legend-menu-only:active | wash',
      'profiles | .legend-only-clear:active | wash',
      // To-dos: a row and everything resting on nothing wash, as the rows do.
      'todos | .todo-row > .todo-body:hover | wash',
      'todos | .todo-view-surface button.todo-row.todo-failed:hover | wash',
      'todos | .todo-row > .todo-body:active | wash',
      'todos | .todo-view-surface button.todo-row.todo-failed:active | wash',
      'todos | .todo-row:has(> .todo-body:hover) | wash',
      // A row's faces open it as its body does, and wash it as its body does (DESIGN A30).
      'todos | .todo-row:has(> .todo-faces-hold:hover) | wash',
      'todos | .todo-row:has(> .todo-body:active) | wash',
      'todos | .todo-row:has(> .todo-faces-hold:active) | wash',
      'todos | .todo-row > .todo-body:hover | clear',
      'todos | .todo-row > .todo-body:active | clear',
      // A link in its notes answers for itself, and its row rests under it (backlog item 1026).
      'todos | .todo-row:has(> .todo-body .event-link:hover) | clear',
      'todos | .todo-row:has(> .todo-body .event-link:active) | clear',
      // Every checkbox draws a disc behind its ring in its list's color, and a dense ring no longer
      // previews its check (backlog items 731 and 732).
      "todos | label.todo-check:hover > input.todo-ring:not([aria-disabled='true'])::after | disc",
      'todos | .todo-checkable[data-ring-hover] > .todo-line-ring::after | disc',
      "todos | label.todo-check:active > input.todo-ring:not([aria-disabled='true'])::after | disc",
      'todos | .todo-checkable[data-ring-hover]:active > .todo-line-ring::after | disc',
      // The add row's Add, filled with the primary, as a popover's Save.
      'todos | .todo-add-send:not([disabled]):hover | away from its text',
      'todos | .todo-add-send:not([disabled]):active | away from its text',
      // An open row's Done is Clear's word, drawn by its rules (backlog item 755).
      'todos | .todo-edit-done:not([disabled]):hover::before | wash',
      'todos | .todo-clear:not([disabled]):hover::before | wash',
      'todos | .todo-edit-done:not([disabled]):active::before | wash',
      'todos | .todo-clear:not([disabled]):active::before | wash',
      // The Clear question's Cancel, its words alone as the add row's, takes no fill (backlog
      // item 757).
      'todos | .todo-button.todo-confirm-cancel:not([disabled]):hover | clear',
      'todos | .todo-button.todo-confirm-cancel:not([disabled]):active | clear',
      // The List Switcher's avatars, on the sidebar's panel (backlog item 904); a mouse dragging the
      // row sideways presses none.
      'todos | .todo-sb-switcher:not([data-dragging]) .todo-sb-choice:hover | wash',
      'todos | .todo-sb-switcher:not([data-dragging]) .todo-sb-choice:active | wash',
      'todos | .todo-sb-head button.todo-route:hover::before | wash',
      'todos | .todo-card-head button.todo-route:hover::before | wash',
      'todos | .todo-fold:hover::before | wash',
      'todos | .todo-sb-head .todo-add-to:hover::before | wash',
      'todos | .todo-sb-head button.todo-route:active::before | wash',
      'todos | .todo-card-head button.todo-route:active::before | wash',
      'todos | .todo-fold:active::before | wash',
      'todos | .todo-sb-head .todo-add-to:active::before | wash',
      // A to-do's row on a calendar day washes from the day's content edge, as an event does,
      // not across its check target's overhang before it: the row clears, a layer under it washes.
      // A read-only row is one button: its row's hover washes the same layer, with or without :has().
      'todos | .day-table td.todo-cell > .todo-row.todo-read-only > .todo-body:hover | clear',
      'todos | .month-day-table td.todo-cell > .todo-row.todo-read-only > .todo-body:hover | clear',
      'todos | .column-events > .todo-cell > .todo-row.todo-read-only > .todo-body:hover | clear',
      'todos | .day-table td.todo-cell > .todo-row.todo-read-only:hover::before | wash',
      'todos | .month-day-table td.todo-cell > .todo-row.todo-read-only:hover::before | wash',
      'todos | .column-events > .todo-cell > .todo-row.todo-read-only:hover::before | wash',
      'todos | .day-table td.todo-cell > .todo-row.todo-read-only > .todo-body:active | clear',
      'todos | .month-day-table td.todo-cell > .todo-row.todo-read-only > .todo-body:active | clear',
      'todos | .column-events > .todo-cell > .todo-row.todo-read-only > .todo-body:active | clear',
      'todos | .day-table td.todo-cell > .todo-row.todo-read-only:active::before | wash',
      'todos | .month-day-table td.todo-cell > .todo-row.todo-read-only:active::before | wash',
      'todos | .column-events > .todo-cell > .todo-row.todo-read-only:active::before | wash',
      'todos | .day-table td.todo-cell > .todo-row:has(> .todo-body:hover) | clear',
      'todos | .month-day-table td.todo-cell > .todo-row:has(> .todo-body:hover) | clear',
      'todos | .column-events > .todo-cell > .todo-row:has(> .todo-body:hover) | clear',
      'todos | .day-table td.todo-cell > .todo-row:has(> .todo-body:hover)::before | wash',
      'todos | .month-day-table td.todo-cell > .todo-row:has(> .todo-body:hover)::before | wash',
      'todos | .column-events > .todo-cell > .todo-row:has(> .todo-body:hover)::before | wash',
      'todos | .day-table td.todo-cell > .todo-row:has(> .todo-body:active) | clear',
      'todos | .month-day-table td.todo-cell > .todo-row:has(> .todo-body:active) | clear',
      'todos | .column-events > .todo-cell > .todo-row:has(> .todo-body:active) | clear',
      'todos | .day-table td.todo-cell > .todo-row:has(> .todo-body:active)::before | wash',
      'todos | .month-day-table td.todo-cell > .todo-row:has(> .todo-body:active)::before | wash',
      'todos | .column-events > .todo-cell > .todo-row:has(> .todo-body:active)::before | wash',
      // The Day Panel's way back from Overdue's peek, as the panel's Close answers.
      'todos | .day-panel-back:hover | wash',
      'todos | .day-panel-back:active | wash',
      // A tile and a button rest on the gray. Today and Lists are tabs with no fill, which
      // answer by their underline (todo-seams.test.ts).
      'todos | .todo-tile:not(.selected):hover | fill',
      'todos | .todo-button:not([disabled]):hover | fill',
      'todos | button.todo-picker:hover | step',
      // A set pill's × steps over the pill as the pill does (DESIGN A29).
      'todos | .todo-pill-clear:hover | step',
      "todos | .todo-add-choice[aria-disabled='true']:hover | clear",
      'todos | .todo-rail-row:not(.selected):hover | wash',
      'todos | .todo-info:hover::before | wash',
      'todos | .todo-add-info:hover::before | wash',
      'todos | button.todo-sb-more:hover | wash',
      'todos | .todo-more:hover | wash',
      // A dense line stands still while its ring is under the mouse, so only the disc answers.
      "todos | .todo-line[role='button']:not([data-ring-hover]):hover | wash",
      'todos | button.todo-grid-pill:not([data-ring-hover]):hover | wash',
      'todos | button.todo-grid-marker:not([data-ring-hover]):hover | wash',
      'todos | button.todo-entry:hover | wash',
      'todos | button.todo-grid-overdue:hover | wash',
      // A wide Month's overdue mark answers a hover as its press does (backlog item 756).
      "todos | .todo-mark-overdue[role='button']:hover | wash",
      'todos | .todo-tile:not(.selected):active | fill',
      'todos | .todo-button:not([disabled]):active | fill',
      'todos | button.todo-picker:active | step',
      'todos | .todo-pill-clear:active | step',
      "todos | .todo-add-choice[aria-disabled='true']:active | clear",
      'todos | .todo-rail-row:not(.selected):active | wash',
      'todos | .todo-info:active::before | wash',
      'todos | .todo-add-info:active::before | wash',
      'todos | button.todo-sb-more:active | wash',
      'todos | .todo-more:active | wash',
      // The confirming button is a solid red pill, so it darkens by black over it: white text
      // holds 4.5:1 on both steps, which a white overlay would not (backlog item 758).
      'todos | .todo-button.todo-danger:not([disabled]):hover | #b22424',
      'todos | .todo-button.todo-danger:not([disabled]):active | #9e2020',
      "todos | .todo-line[role='button']:not([data-ring-hover]):active | wash",
      'todos | button.todo-grid-pill:not([data-ring-hover]):active | wash',
      'todos | button.todo-grid-marker:not([data-ring-hover]):active | wash',
      'todos | button.todo-entry:active | wash',
      'todos | button.todo-grid-overdue:active | wash',
      "todos | .todo-mark-overdue[role='button']:active | wash",
      'todos | .todo-which-choice:not(:disabled):hover | wash',
      'todos | .todo-which-choice:not(:disabled):active | wash',
      // The Day Panel's title washes as its rows do; Close as the popover's buttons.
      'day panel | .day-panel-add:hover | wash',
      'day panel | .day-panel-add:active | wash',
      'day panel | .day-panel-close:hover | wash',
      'day panel | .day-panel-close:active | wash',
      // Open Day, at the panel's end (backlog item 772).
      'day panel | .day-panel-open:hover | wash',
      'day panel | .day-panel-open:active | wash',
      // A popover's cell deepens in the theme's text color; its buttons take the accent's wash
      // over their gray, the color away from the text over the accent's fill, and a destructive
      // one's red.
      'event popover | .cell:hover | var(--cell-hover)',
      'event popover | button.cell:active | wash',
      // Choices and dates use the same wash on their field buttons.
      "event popover | .choice-option:not([aria-disabled='true']):hover | wash",
      "event popover | .choice-option:not([aria-disabled='true']):active | wash",
      // The add form's Event | To-do switch, and the time picker's AM | PM, a segment over its track as the view switcher's.
      "event popover | .mode-choice:not([aria-pressed='true']):not(:disabled):hover | wash",
      "event popover | .mode-choice:not([aria-pressed='true']):not(:disabled):active | wash",
      'event popover | .row-choice:hover | wash',
      'event popover | :is(.date-field, .time-field):hover | wash',
      'event popover | .row-choice:active | wash',
      'event popover | :is(.date-field, .time-field):active | wash',
      // A merged duplicate's calendar, which opens its own copy (backlog item 861).
      'event popover | .calendar .one.copy:hover | wash',
      'event popover | .calendar .one.copy:active | wash',
      'event popover | .btn:hover | wash',
      'event popover | .btn.primary:hover | away from its text',
      'event popover | .btn:active | wash',
      'event popover | .btn.primary:active | away from its text',
      'event popover | .day:hover | wash',
      'event popover | .pin:hover | wash',
      'event popover | .day.on:hover | away from its text',
      'event popover | .btn.danger:hover | own red',
      'event popover | .day:active | wash',
      'event popover | .pin:active | wash',
      'event popover | .day.on:active | away from its text',
      'event popover | .btn.danger:active | own red',
      'event popover | button.done:active | wash',
      'event popover | a:not(.pin):not(.map-link):active | wash',
      'event popover | .map-link:active::after | wash',
      'search | .cell:hover | var(--cell-hover)',
      'search | button.cell:active | wash',
      'search | .field-clear:hover | wash',
      'search | .field-close:hover | wash',
      'search | .field-clear:active | wash',
      'search | .field-close:active | wash',
      'search | .result:active | wash',
      "search | .past .result:not([aria-selected='true']):hover | var(--cell-hover)",
      "search | .past .result:not([aria-selected='true']):active | wash",
    ]);
  });

  it('reads a hover strength under :hover and a pressed one under :active', () => {
    const mismatched = Object.values(SHEETS)
      .flatMap(states)
      .filter((d) => /^(wash|fill|step|away from its text|own red)$/.test(family(d.value)))
      .flatMap((d) =>
        d.selectors
          .filter((selector) => /:(hover|active)\b/.test(selector))
          .filter((selector) => {
            const state = /:hover\b/.test(selector) ? 'hover' : 'pressed';
            const read = strength(d.value);
            // A day's wash is one property the rule sets beside it, at the state's strength.
            return read !== '-' && read !== state;
          }),
      );
    expect(mismatched).toEqual([]);
  });

  // Backlog items 864 and 870: where a card's events are untinted, in List and Columns, with lanes
  // or without, an event's washes start before its edge, left of its bar, with every corner round,
  // on every card; where its days hold to-dos, their washes start there too, left of the ring. A
  // tinted card keeps everything as backlog items 828 and earlier left it.
  const U = '.todo-days:not(.events-tinted)';
  const C = '.calendar-card-pro:not(.events-tinted)';

  it('extends the to-do wash around the ring as before on a tinted card (828)', () => {
    const todos = declarations(todoStyles(css).cssText);
    const ROWS = [
      '.day-table td.todo-cell > .todo-row',
      '.month-day-table td.todo-cell > .todo-row',
      '.column-events > .todo-cell > .todo-row',
    ];
    const margins = todos.filter(
      (d) =>
        d.property === 'margin-inline-start' &&
        d.selectors.some((s) => ROWS.includes(s) || s === '.todo-cell > .todo-row'),
    );
    expect(margins.map((d) => d.value)).toEqual([
      'calc(-1 * var(--todo-row-overhang))',
      'calc(-1 * var(--todo-row-overhang))',
    ]);
    const wash = todos.filter((d) => ROWS.every((row) => d.selectors.includes(`${row}::before`)));
    expect(wash.map((d) => `${d.property}: ${d.value}`)).toEqual([
      "content: ''",
      'position: absolute',
      'z-index: -1',
      'inset-block: 0',
      'inset-inline: max(0px, var(--todo-row-overhang)) 0',
      'border-radius: inherit',
      'pointer-events: none',
    ]);
    expect(
      todos.filter((d) => d.property === 'isolation' && d.selectors.includes(ROWS[0])),
    ).toHaveLength(1);
    // The rules a tinted card washes its to-dos by, unscoped, as on the base.
    const of = (selector: string) =>
      todos
        .filter((d) => d.selectors.includes(selector) && d.at.length === 0)
        .filter((d) => /^(inset-inline-start|border-(start|end)-start-radius)$/.test(d.property))
        .map((d) => `${d.property}: ${flatCalc(d.value)}`);
    for (const selector of [
      '.day-table td.todo-cell > .todo-row::before',
      '.column-events > .todo-cell > .todo-row::before',
    ]) {
      expect(of(selector)).toEqual([
        'border-start-start-radius: var(--calendar-card-event-accent-side-radius, 0px)',
        'border-end-start-radius: var(--calendar-card-event-accent-side-radius, 0px)',
      ]);
    }
    for (const selector of [
      '.lane-matrix .lane-cell td.todo-cell > .todo-row::before',
      '.column-grid.with-lanes .lane-cell .column-events > .todo-cell > .todo-row::before',
    ]) {
      expect(of(selector)).toEqual([
        'inset-inline-start: max(0px, calc(var(--todo-row-overhang) - 8px))',
        'border-start-start-radius: inherit',
        'border-end-start-radius: inherit',
      ]);
    }
    // Untinted, in every layout of the days, it starts by the reach, its start corners up to it.
    for (const selector of [
      `${U} .day-table td.todo-cell > .todo-row::before`,
      `${U} .lane-matrix .lane-cell td.todo-cell > .todo-row::before`,
      `${U} .column-events > .todo-cell > .todo-row::before`,
      `${U} .column-grid.with-lanes .lane-cell .column-events > .todo-cell > .todo-row::before`,
    ]) {
      expect(of(selector)).toEqual([
        'inset-inline-start: calc(var(--todo-row-overhang) - var(--todo-day-todo-reach, var(--calendar-card-wash-reach, 8px)))',
        'border-start-start-radius: var(--todo-day-todo-start-radius, var(--todo-day-wash-start-radius))',
        'border-end-start-radius: var(--todo-day-todo-start-radius, var(--todo-day-wash-start-radius))',
      ]);
    }
  });

  it('reaches as far as the largest ring needs, and 8px where it needs less (backlog item 864)', () => {
    const todos = declarations(todoStyles(css).cssText);
    const of = (property: string, selector: string) =>
      todos
        .filter((d) => d.property === property && d.selectors.includes(selector))
        .map((d) => flatCalc(d.value));
    const ring =
      'min(0.575 * var(--todo-day-event-size, 14px) * var(--todo-day-ring-scale, 1), 13px)';
    // What the largest ring reaches past the edge and 1px more: its half less how far past the
    // edge its center stands, 5px, or half the bar with the day line, and 1px. The reach: that, at
    // least 8px.
    expect(
      todos
        .filter((d) => d.property === '--todo-day-ring-offset')
        .flatMap((d) => d.selectors)
        .sort(),
    ).toEqual(['.todo-days', '.todo-days.day-line']);
    expect(of('--todo-day-ring-offset', '.todo-days')).toEqual(['4px']);
    expect(of('--todo-day-ring-offset', '.todo-days.day-line')).toEqual([
      'calc(var(--calendar-card-line-width-vertical) / 2 - 1px)',
    ]);
    expect(
      todos.filter((d) => d.property === '--todo-day-ring-need').flatMap((d) => d.selectors),
    ).toEqual(['.todo-days']);
    expect(of('--todo-day-ring-need', '.todo-days')).toEqual([
      `calc(${ring} - var(--todo-day-ring-offset))`,
    ]);
    expect(
      todos.filter((d) => d.property === '--todo-day-ring-reach').flatMap((d) => d.selectors),
    ).toEqual(['.todo-days']);
    expect(of('--todo-day-ring-reach', '.todo-days')).toEqual([
      'calc(max(8px, var(--todo-day-ring-need)))',
    ]);
    // The wash reaches as far, except where Columns bound it to the room before a day's line.
    const BOUNDED =
      'calc(max(0px, min(var(--todo-day-ring-reach), var(--todo-day-rule-room, var(--todo-day-ring-reach)))))';
    const RADIUS =
      'calc(min(var(--calendar-card-event-border-radius, 5px), var(--calendar-card-wash-reach)))';
    expect(
      todos
        .filter((d) => d.property === '--calendar-card-wash-reach')
        .flatMap((d) => d.selectors)
        .sort(),
    ).toEqual(
      [
        '.todo-days',
        '.todo-days .lane-matrix',
        '.todo-days .column-grid',
        '.todo-days .column-grid:not(.with-lanes) > .day-column',
      ].sort(),
    );
    // List's lanes take the ring's reach whole, outranking the card's own in a lane.
    expect(of('--calendar-card-wash-reach', '.todo-days .lane-matrix')).toEqual([
      'var(--todo-day-ring-reach)',
    ]);
    expect(of('--calendar-card-wash-reach', '.todo-days')).toEqual(['var(--todo-day-ring-reach)']);
    // A custom property inherits its value, so the corners are restated wherever the reach is.
    for (const at of [
      '.todo-days',
      '.todo-days .column-grid',
      '.todo-days .column-grid:not(.with-lanes) > .day-column',
    ]) {
      if (at !== '.todo-days') expect(of('--calendar-card-wash-reach', at)).toEqual([BOUNDED]);
      expect(of('--todo-day-wash-start-radius', at)).toEqual([RADIUS]);
    }
    // With lanes, the room a ring's own room keeps from the line, less 4px; without, the card
    // writes it on each day (column-dom).
    expect(
      todos.filter((d) => d.property === '--todo-day-rule-room').flatMap((d) => d.selectors),
    ).toEqual(['.todo-days .column-grid.with-lanes']);
    expect(of('--todo-day-rule-room', '.todo-days .column-grid.with-lanes')).toEqual([
      'calc(max((var(--calendar-card-column-gap) - var(--todo-day-rule-width, 1px)) / 2, 8px - (var(--todo-day-rule-width, 1px) - 1px) / 2) + var(--calendar-card-lane-start-room, 0px) - 4px)',
    ]);
    // A Columns to-do's wash holds its ring: as far as the ring needs, up to the rule, where the
    // ring clears the rule; as on base, ringed on its details button, where it does not. A
    // read-only ring is 16px, and lanes start their base wash where base does.
    const ROW = '.todo-days .column-events > .todo-cell > .todo-row';
    const SPACE = 'var(--todo-day-todo-space)';
    const ROOM = 'var(--todo-day-todo-room)';
    const REACH = `max(var(--calendar-card-wash-reach), min(var(--todo-day-todo-need), ${SPACE}))`;
    const BASE = 'var(--todo-day-todo-base-reach)';
    expect(
      todos.filter((d) => d.selectors.includes(ROW)).map((d) => [d.property, flatCalc(d.value)]),
    ).toEqual([
      ['--todo-day-todo-need', 'var(--todo-day-ring-need)'],
      ['--todo-day-todo-base-reach', '0px'],
      [
        '--todo-day-todo-space',
        'calc(var(--todo-day-rule-room, var(--todo-day-ring-reach)) + 4px)',
      ],
      ['--todo-day-todo-room', `calc(${SPACE} - var(--todo-day-todo-need) + 1px)`],
      [
        '--todo-day-todo-reach',
        `calc(clamp(0px, ${ROOM} * 1000 + ${REACH}, ${REACH}) + clamp(0px, ${BASE} - (${ROOM} + 0.001px) * 100000, ${BASE}))`,
      ],
      [
        '--todo-day-todo-start-radius',
        'calc(min(var(--calendar-card-event-border-radius, 5px), var(--todo-day-todo-reach)))',
      ],
      ['--todo-day-row-ring-width', `clamp(0px, ${ROOM} * 1000 + 2px, 2px)`],
      ['--todo-day-body-ring-width', `clamp(0px, ${ROOM} * -1000, 2px)`],
    ]);
    expect(of('--todo-day-todo-need', `${ROW}.todo-read-only`)).toEqual([
      'calc(8px - var(--todo-day-ring-offset))',
    ]);
    expect(
      of(
        '--todo-day-todo-base-reach',
        '.todo-days .column-grid.with-lanes .lane-cell .column-events > .todo-cell > .todo-row',
      ),
    ).toEqual([
      // Base's reach whole where the card cannot know where the line stands (backlog item 878).
      'calc(max(0px, min(var(--todo-row-overhang), 8px, var(--todo-day-todo-space) + var(--todo-day-room-unknown, 0) * 1000px)))',
    ]);
    // Every other card's reach is 8px, the fallback each rule reading it names, and in a lane what
    // keeps the wash 4px from the line before it, nothing moving (backlog item 870). The to-do
    // sheet's reach, under .todo-days, outranks it.
    const card = declarations(cardStyles.cssText).filter(
      (d) => d.property === '--calendar-card-wash-reach',
    );
    expect(card.map((d) => [d.selectors, flatCalc(d.value)])).toEqual([
      [
        [':where(.lane-matrix)'],
        'clamp(0px, max((var(--calendar-card-lane-gap) - max(1px, var(--calendar-card-lane-separator-width, 1px))) / 2, 8px - (max(1px, var(--calendar-card-lane-separator-width, 1px)) - 1px) / 2) - 4px, 8px)',
      ],
      [
        [':where(.column-grid:not(.with-lanes) > .day-column)'],
        'clamp(0px, var(--todo-day-rule-room), 8px)',
      ],
      [
        [':where(.column-grid.with-lanes)'],
        'clamp(0px, var(--todo-day-rule-room, max((var(--calendar-card-column-gap) - 1px) / 2, 8px) - 4px), 8px)',
      ],
    ]);
    const reads = [...cardStyles.cssText.matchAll(/var\(--calendar-card-wash-reach(,[^)]*)?\)/g)];
    expect(reads.length).toBeGreaterThan(3);
    expect(new Set(reads.map((m) => m[1]))).toEqual(new Set([', 8px']));
  });

  it('dims a finished event’s parts, so its wash stays undimmed under its bar (backlog item 864)', () => {
    const todos = declarations(todoStyles(css).cssText);
    const of = (selector: string) =>
      todos.filter((d) => d.selectors.includes(selector)).map((d) => `${d.property}: ${d.value}`);
    const PAST = `${U} .column-events > .event-interactive.past-event > .event-content`;
    expect(of(PAST)).toEqual(['opacity: 1']);
    // The card's own dimming, read off its stylesheet, so the two cannot part.
    const card = declarations(cardStyles.cssText).filter(
      (d) => d.property === 'opacity' && d.selectors.includes('.past-event .event-content'),
    );
    expect(card).toHaveLength(1);
    expect(of(`${PAST} > *`)).toEqual([`opacity: ${card[0].value}`]);
  });

  it('opens Columns’ body by the reach on an untinted card, with or without a to-do on the page (backlog item 864)', () => {
    const todos = declarations(todoStyles(css).cssText);
    // A browser without :has() drops a whole rule whose list names it, so no untinted rule outside
    // a :has() support block lists a selector without it beside one with it.
    const mixed = todos.filter(
      (d) =>
        !d.at.some((at) => at.includes(':has(')) &&
        d.selectors.some((s) => s.includes('todo-days:not(.events-tinted)')) &&
        d.selectors.some((s) => s.includes(':has(')) &&
        d.selectors.some((s) => !s.includes(':has(')),
    );
    expect(mixed.map((d) => d.selectors.join(', '))).toEqual([]);
    const of = (selector: string) =>
      todos
        .filter((d) => d.selectors.includes(selector))
        .map((d) => `${d.property}: ${flatCalc(d.value)}`);
    const HAS = ':has(.column-events > .todo-cell)';
    for (const [card, least] of [
      ['.calendar-card-pro.todo-days:not(.events-tinted).column-view', '8px'],
      ['.calendar-card-pro.day-line.todo-days:not(.events-tinted).column-view', '12px'],
    ]) {
      for (const container of [`${card} .content-container`, `${card} .content-container${HAS}`]) {
        expect(of(container)).toEqual([
          `margin-inline-start: calc(-1 * max(${least}, var(--todo-day-ring-reach)))`,
          `padding-inline-start: calc(max(${least}, var(--todo-day-ring-reach)))`,
        ]);
      }
    }
  });

  it('washes an untinted event before its edge on every card, on a layer that takes no press, every corner round (backlog items 864 and 870)', () => {
    const cardRules = declarations(cardStyles.cssText);
    const HAS = '@supports selector(:has(*))';
    const NO_COLOR_MIX = '@supports not (color: color-mix(in srgb, red, blue))';
    const of = (selector: string) =>
      cardRules
        .filter((d) => d.selectors.includes(selector))
        .map((d) => [d.at.join(' '), `${d.property}: ${flatCalc(d.value)}`]);
    const ROUND = [
      '--calendar-card-wash-start-radius: min(var(--calendar-card-event-border-radius, 5px), var(--calendar-card-wash-reach, 8px))',
      'border-start-start-radius: var(--calendar-card-wash-start-radius)',
      'border-end-start-radius: var(--calendar-card-wash-start-radius)',
      'border-start-end-radius: var(--calendar-card-event-border-radius)',
      'border-end-end-radius: var(--calendar-card-event-border-radius)',
    ];
    const REACH = 'inset-inline-start: calc(-1 * var(--calendar-card-wash-reach, 8px))';
    // The to-do sheet no longer touches an event's wash or its rings: the card draws them for
    // every card, with lists or without. It dims a finished event's parts, below.
    expect(
      declarations(todoStyles(css).cssText).filter((d) =>
        d.selectors.some(
          (s) =>
            /\.event-button|\.event-interactive|td\.event-tappable|\.event\.search-ring/.test(s) &&
            !/\.event-interactive\.past-event > \.event-content/.test(s),
        ),
      ),
    ).toEqual([]);
    // Everything that moves them is scoped to an untinted card.
    const scoped = cardRules.filter((d) => d.selectors.some((s) => s.startsWith(C)));
    expect(scoped.length).toBeGreaterThan(10);
    // Nothing touches the event's own corners, which a joined day's bars are drawn by, or the bar.
    expect(
      cardRules.filter(
        (d) =>
          d.property === '--calendar-card-event-accent-side-radius' &&
          d.selectors.some((s) => s.startsWith(C)),
      ),
    ).toEqual([]);
    // List: the button's ::before is the hit area; where :has() is known the cell's ::after
    // paints, ring or not, and the button's keeps the cell's corners.
    const LIST = `${C} .day-table td.event:not(.todo-cell)`;
    const CELL = `${C} .day-table td.event-tappable:not(.todo-cell)`;
    expect(
      scoped.filter(
        (d) =>
          d.property.startsWith('inset') &&
          d.selectors.some((s) => s.endsWith('.event-button::before')),
      ),
    ).toEqual([]);
    expect(of(`${LIST} > .event-button::before`)).toEqual(ROUND.map((d) => ['', d]));
    expect(of(`${CELL} > .event-button::before`)).toEqual([[HAS, 'border-radius: inherit']]);
    expect(of(`${CELL} > .event-button:hover::before`)).toEqual([
      [`${HAS} @media (hover: hover)`, 'background-color: transparent'],
    ]);
    expect(of(`${CELL} > .event-button:active::before`)).toEqual([
      [HAS, 'background-color: transparent'],
    ]);
    const ownWashes = cardRules
      .filter((d) => d.at.length === 0 && d.selectors.includes('.event-interactive'))
      .filter((d) => /^--calendar-card-(state-color|wash-hover|wash-pressed)$/.test(d.property))
      .map((d) => [HAS, `${d.property}: ${flatCalc(d.value)}`]);
    expect(ownWashes).toHaveLength(3);
    expect(of(`${CELL}::after`)).toEqual([
      ...ROUND.map((d) => ['', d]),
      [HAS, "content: ''"],
      [HAS, 'position: absolute'],
      [HAS, 'z-index: -1'],
      [HAS, 'inset-block: 0'],
      [HAS, 'inset-inline: calc(-1 * var(--calendar-card-wash-reach, 8px)) 0'],
      // A search ring is drawn on the button's ring layer instead (backlog item 867).
      [HAS, 'outline: none'],
      [HAS, 'animation: none'],
      [HAS, 'pointer-events: none'],
      [HAS, 'transition-property: background-color, box-shadow'],
      [HAS, 'transition-duration: var(--calendar-card-motion-out, 15ms)'],
      [HAS, 'transition-timing-function: linear'],
    ]);
    // Its colors are the card's own for an event (OWN-COLOR WASHES), from the cell's color, and on the
    // cell, where a finger that turned out to swipe takes them back (`interaction/stroke-release.ts`).
    expect(of(CELL)).toEqual([
      ...ownWashes,
      [`${HAS} ${NO_COLOR_MIX}`, '--calendar-card-wash-hover: rgba(128, 128, 128, 0.08)'],
      [`${HAS} ${NO_COLOR_MIX}`, '--calendar-card-wash-pressed: rgba(128, 128, 128, 0.16)'],
    ]);
    expect(of(`${CELL}:has(> .event-button:hover)::after`)).toEqual([
      [`${HAS} @media (hover: hover)`, `background-color: ${HOVER_WASH}`],
      [`${HAS} @media (hover: hover)`, 'transition-duration: var(--calendar-card-motion-in, 15ms)'],
    ]);
    expect(of(`${CELL}:has(> .event-button:active)::after`)).toEqual([
      [HAS, `background-color: ${PRESS_WASH}`],
      [HAS, 'transition-duration: var(--calendar-card-motion-press, 15ms)'],
    ]);
    // While a search ring shows, the wash keeps its reach, and the ring is the button's, over the
    // bar, fading into its focus ring where it has focus, as Columns' does (backlog item 867).
    expect(
      cardRules.filter((d) => d.selectors.some((s) => /:not\(\.search-ring\)/.test(s))),
    ).toEqual([]);
    const RINGED = `${C} .day-table td.event-tappable.search-ring:not(.todo-cell) > .event-button`;
    expect(of(`${RINGED}::after`)).toEqual([
      [HAS, 'outline: 2px solid var(--primary-color)'],
      [HAS, 'outline-offset: -2px'],
      [HAS, 'animation: ccp-search-ring 2s ease-out forwards'],
      [`${HAS} @media (prefers-reduced-motion: reduce)`, 'animation: none'],
    ]);
    expect(of(`${RINGED}:focus-visible::after`)).toEqual([
      [HAS, 'animation-name: ccp-search-ring-to-focus'],
    ]);
    // Columns: the event is its own hit area and keeps its corners; its inset shadow stays clear,
    // and a layer of its own paints its washes, outside its content, which a past event dims
    // (past_event_opacity). Where the day line draws on that layer, its content's does.
    const EVENT = `${C} .column-events > .event-interactive`;
    const OWN = `.calendar-card-pro:not(.events-tinted):not(.day-line) .column-events > .event-interactive`;
    const LINED = `.calendar-card-pro.day-line:not(.events-tinted) .column-events > .event-interactive`;
    expect(of(EVENT)).toEqual([['', 'isolation: isolate']]);
    expect(of(`${EVENT}:hover`)).toEqual([
      ['@media (hover: hover)', 'box-shadow: inset 0 0 0 100vmax transparent'],
    ]);
    expect(of(`${EVENT}:active`)).toEqual([['', 'box-shadow: inset 0 0 0 100vmax transparent']]);
    for (const [layer, hovered, pressed] of [
      [`${OWN}::before`, `${OWN}:hover::before`, `${OWN}:active::before`],
      [
        `${LINED} > .event-content::before`,
        `${LINED}:hover > .event-content::before`,
        `${LINED}:active > .event-content::before`,
      ],
    ]) {
      expect(of(layer)).toEqual([
        ...ROUND.map((d) => ['', d]),
        ['', "content: ''"],
        ['', 'position: absolute'],
        ['', 'z-index: -1'],
        ['', 'inset-block: 0'],
        ['', 'inset-inline: calc(-1 * var(--calendar-card-wash-reach, 8px)) 0'],
        ['', 'pointer-events: none'],
        ['', 'transition-property: background-color, box-shadow'],
        ['', 'transition-duration: var(--calendar-card-motion-out, 15ms)'],
        ['', 'transition-timing-function: linear'],
      ]);
      expect(of(hovered)).toEqual([
        ['@media (hover: hover)', `background-color: ${HOVER_WASH}`],
        ['@media (hover: hover)', 'transition-duration: var(--calendar-card-motion-in, 15ms)'],
      ]);
      expect(of(pressed)).toEqual([
        ['', `background-color: ${PRESS_WASH}`],
        ['', 'transition-duration: var(--calendar-card-motion-press, 15ms)'],
      ]);
    }
    // No layer of a Columns event without the day line is its content's, which a past event dims.
    expect(
      cardRules
        .flatMap((d) => d.selectors)
        .filter(
          (s) => /\.event-content::before$/.test(s) && !s.startsWith('.calendar-card-pro.day-line'),
        ),
    ).toEqual([]);
    // What dims a past event dims its content, never the event's own layer.
    expect(
      cardRules
        .filter((d) => d.property === 'opacity' && d.value.includes('past-event-opacity'))
        .flatMap((d) => d.selectors)
        .filter((selector) => /^\.past-event /.test(selector)),
      // And what leads a Grid event's title beside a to-do's circle, which no wash reaches.
    ).toEqual(['.past-event .event-content', '.past-event .grid-event-lead']);
    // The rings take no press, and reach out with the wash, every corner round.
    for (const selector of [
      `${LIST} > .event-button::after`,
      `${C} .day-table td.event.search-ring:not(.todo-cell)::after`,
      `${EVENT}:focus-visible::after`,
      `${C} .column-events > .event.search-ring::after`,
    ]) {
      expect(of(selector)).toEqual([...ROUND.map((d) => ['', d]), ['', REACH]]);
    }
    // Columns' body opens at its start by the reach, so the first day's washes are not cut; not
    // with lanes, whose names stick to that start.
    expect(
      of(
        '.calendar-card-pro.column-view:not(.events-tinted):not(.todo-days):not(.day-line) .content-container:has(.column-grid:not(.with-lanes))',
      ),
    ).toEqual([
      ['', 'margin-inline-start: -8px'],
      ['', 'padding-inline-start: 8px'],
    ]);
    // List's date washes stop 2px short of the reach, 10px at the shipped one (backlog item 866).
    expect(of(`${C} .day-table td.date-column:has(.day-add-button)::before`)).toEqual([
      ['', 'inset-inline-end: calc(var(--calendar-card-wash-reach, 8px) + 2px)'],
    ]);
  });

  it('rings an untinted card’s to-do whole under the keyboard, as an event’s ring takes its wash (backlog item 864)', () => {
    const todos = declarations(todoStyles(css).cssText);
    const HAS = '@supports selector(:has(*))';
    const at = (selector: string) =>
      todos
        .filter((d) => d.selectors.includes(selector))
        .map((d) => [d.at.join(' '), `${d.property}: ${d.value}`]);
    for (const ROW of [
      `${U} .day-table td.todo-cell > .todo-row`,
      `${U} .column-events > .todo-cell > .todo-row`,
    ]) {
      // Off, and on the box, except where a to-do beside a rule is drawn as on base.
      expect(at(`${ROW} > .todo-body:focus-visible`)).toEqual([
        [HAS, 'outline-width: var(--todo-day-body-ring-width, 0px)'],
      ]);
      expect(at(`${ROW}:has(> .todo-body:focus-visible)::before`)).toEqual([
        [HAS, 'outline: 2px solid var(--calendar-card-focus-ring-color)'],
        [HAS, 'outline-width: var(--todo-day-row-ring-width, 2px)'],
        [HAS, 'outline-offset: -2px'],
      ]);
    }
    // A tinted card's to-do keeps its details button's own ring.
    expect(
      todos.filter(
        (d) =>
          d.property === 'outline' &&
          d.selectors.some(
            (s) =>
              /todo-row:has\(> \.todo-body:focus-visible\)::before/.test(s) && !s.startsWith(U),
          ),
      ),
    ).toEqual([]);
  });

  it('gives every control that answers the pointer a press too', () => {
    const base = (selector: string, state: string) =>
      selector.replace(new RegExp(`:${state}\\b`), ':STATE');
    const all = Object.values(SHEETS)
      .flatMap(states)
      .flatMap((d) => d.selectors);
    const hovered = all.filter((s) => /:hover\b/.test(s)).map((s) => base(s, 'hover'));
    const pressed = new Set(all.filter((s) => /:active\b/.test(s)).map((s) => base(s, 'active')));
    // A day's press is set by the recognizer rather than :active (DAYS THAT ADD AN EVENT),
    // and the popover's cells are its own palette.
    const elsewhere = [
      '.date-column:has(.day-add-button):STATE',
      '.column-day-header.day-add-button:STATE',
      '.month-day-list-header.day-add-button:STATE',
      '.lane-matrix-scrolls > .lane-day > .date-column:has(.day-add-button):STATE::after',
      '.grid-day-header:has(> .column-day-header.day-add-button:STATE)',
      ".grid-day-named:has(> .grid-day-header > .day-add-button):has(> :STATE):where( :not(:has(.grid-lane-heads :is(button, [role='button']):hover)) )",
      ":where(.month-container[data-opens]:not([data-opens='day'])) .month-day:STATE",
      '.cell:STATE',
    ];
    expect(hovered.filter((s) => !pressed.has(s) && !elsewhere.includes(s))).toEqual([]);
  });

  it('lays a segment the same accent over its track as the fills lay over the gray', () => {
    // The color and share mixed, whatever it is mixed over (backlog item 732).
    const mix = (value: string) => /^color-mix\( in srgb, (.*%\)), [^,]+\)$/.exec(flat(value))?.[1];
    const tokens = Object.fromEntries(
      declarations(`.x { ${TOOLBAR_FILLS.cssText} }`).map((d) => [d.property, d.value]),
    );
    const card = declarations(cardStyles.cssText).filter(
      (d) => d.at.length === 0 && d.selectors.includes('ha-card'),
    );
    for (const state of ['hover', 'pressed']) {
      // The step is the wash, so a control with a fill steps as an event does.
      expect(tokens[`--calendar-card-toolbar-step-${state}`]).toBe(
        flat((state === 'hover' ? EVENT_WASH_HOVER : EVENT_WASH_PRESSED).cssText),
      );
      const wash = card.find((d) => d.property === `--calendar-card-wash-${state}`)!.value;
      const fill = mix(tokens[`--calendar-card-toolbar-fill-${state}`]);
      expect(fill).toMatch(/^color-mix\(in srgb, var\(--calendar-card-state-color\) 72%/);
      expect(mix(wash)).toBe(fill);
    }
    // Without color-mix(), a step over the resting gray composes to the fill's gray.
    const floor = Object.fromEntries(
      declarations(`.x { ${TOOLBAR_FILLS_WITHOUT_COLOR_MIX.cssText} }`).map((d) => [
        d.property,
        Number(/, ([\d.]+)\)$/.exec(d.value)![1]),
      ]),
    );
    const rest = floor['--calendar-card-toolbar-fill'];
    for (const state of ['hover', 'pressed']) {
      const composed = 1 - (1 - rest) * (1 - floor[`--calendar-card-toolbar-step-${state}`]);
      expect(composed).toBeCloseTo(floor[`--calendar-card-toolbar-fill-${state}`], 2);
    }
  });
});

describe('the editor’s hover and press (backlog item 558)', () => {
  const editor = declarations(editorStyles.cssText);
  const stated = editor.filter((d) => d.selectors.some((s) => /:(hover|active)\b/.test(s)));

  it('answers the pointer only where there is a real one, so a tap’s hover does not stick', () => {
    const ungated = stated
      .filter((d) => d.selectors.some((s) => /:hover\b/.test(s)))
      .filter((d) => !d.at.includes('@media (hover: hover)'))
      .map((d) => d.selectors.join(', '));
    expect(ungated).toEqual([]);
  });

  it('paints from the theme: neutral under the pointer, the primary while pressed', () => {
    const NEUTRAL = 'var(--secondary-background-color)';
    const TINT = /^rgba\(var\(--rgb-primary-color, 3, 169, 244\), 0?\.\d+\)$/;
    const odd = stated
      .filter((d) => /^(background|background-color)$/.test(d.property))
      .filter((d) => {
        const hover = d.selectors.every((s) => /:hover\b/.test(s));
        if (d.value === 'none') return false;
        // A destructive text button presses in its own error color.
        if (d.selectors.every((s) => s.includes('.destructive'))) {
          return d.value !== 'color-mix(in srgb, var(--error-color, #db4437) 14%, transparent)';
        }
        // A control resting on the primary's tint deepens it under the pointer as well.
        if (TINT.test(d.value)) return false;
        return !(hover && d.value === NEUTRAL);
      })
      .map((d) => `${d.selectors.join(', ')} | ${d.value}`);
    expect(odd).toEqual([]);
  });

  it('never draws the keyboard’s ring for the pointer', () => {
    const rings = editor.filter(
      (d) =>
        /^(outline|box-shadow)$/.test(d.property) &&
        d.selectors.some((s) => /:hover\b/.test(s)) &&
        d.value.includes('--calendar-card-editor-focus-ring'),
    );
    expect(rings).toEqual([]);
  });

  it('lets a control inside a row answer for itself, the row staying still', () => {
    // :hover and :active reach every ancestor of what the pointer is on, so a row painted on its
    // own state lights up while ⓘ, Reset or a handle inside it is pressed. A row takes its state
    // from the one control that is the row instead, by :has(); a leaf holds no control of its own.
    const LEAVES = new Set([
      // Quick Setup's answers, a radio each, and its folded lines, whose text is all they hold.
      '.answer-row',
      '.quick-setup-fold',
      '.icon-button',
      '.nav-row',
      '.display-choice',
      '.chip-choice',
      '.text-button',
      '.strip-button',
      '.layout-open',
      '.mode-choice',
      '.history-button',
      '.menu-item',
      '.cal-body',
      '.drag-handle',
      '.chip',
      '.quick-setup-dismiss',
      '.color-swatch',
      '.docs-link',
      '.setting-info',
      '.setting-target',
      '.split-row',
      '.split-done-row',
      '.color-row',
      '.color-toggle',
      '.story-tile',
      '.audit-edit',
      '.link',
    ]);
    // The class of the compound that carries the state: the element the pointer is on.
    const subject = (selector: string) =>
      selector
        .replace(/:(?:has|not)\((?:[^()]|\([^()]*\))*\)/g, '')
        .split(/\s*[>+~\s]\s*/)
        .filter((compound) => /:(hover|active)\b/.test(compound))
        .map((compound) => /^\.[\w-]+/.exec(compound)?.[0] ?? compound)[0];
    const rows = stated
      .filter((d) => d.value !== 'none')
      .flatMap((d) => d.selectors)
      .filter((selector) => /:(hover|active)\b/.test(selector))
      // A state read from a named child, or from a descendant shown inside the hovered one.
      .filter((selector) => !/:has\(>? ?\.[\w-]+:(hover|active)\)/.test(selector))
      .filter((selector) => !LEAVES.has(subject(selector)));
    expect(rows).toEqual([]);
    // A folding setting's row is its toggle's, never its own.
    const head = stated
      .filter((d) => d.selectors.some((selector) => selector.startsWith('.setting-head')))
      .map((d) => `${d.selectors.join(', ')} | ${d.value}`);
    expect(head).toEqual([
      '.setting-head.folds:has(> .setting-toggle:hover) | var(--secondary-background-color)',
      '.setting-head.folds:has(> .setting-toggle:active) | rgba(var(--rgb-primary-color, 3, 169, 244), 0.14)',
    ]);
  });

  it('gives every control that answers the pointer a press too', () => {
    const base = (selector: string) =>
      selector.replace(/:(hover|active)\b/, ':STATE').replace(':not(:disabled)', '');
    const paints = stated.filter((d) =>
      /^(background|background-color|background-image)$/.test(d.property),
    );
    const hovered = paints.flatMap((d) => d.selectors).filter((s) => /:hover\b/.test(s));
    const pressed = new Set(
      paints
        .flatMap((d) => d.selectors)
        .filter((s) => /:active\b/.test(s))
        .map(base),
    );
    // A disabled history button has nothing to press, and a calendar's body presses through its
    // row's :has() rule, so it draws no press on itself.
    const answeredElsewhere = new Set(['.cal-block .cal-body:STATE', '.cal-body:STATE']);
    expect(
      hovered
        .map(base)
        .filter(
          (s) => !pressed.has(s) && !s.includes(':disabled:STATE') && !answeredElsewhere.has(s),
        ),
    ).toEqual([]);
  });
});

describe('the popover’s accent and washes, from the theme (backlog item 558)', () => {
  it('takes its accent from the primary, its text on the accent from the theme, its ink by a floor', () => {
    const palette = declarations(shellStyles.cssText)
      .filter((d) => d.selectors.every((s) => s === '.light' || s === '.dark'))
      .filter((d) =>
        /^--(accent|cell-hover|hover-wash|press-wash|danger-hover|danger-press)/.test(d.property),
      )
      .map(
        (d) => `${d.at.join(' / ') || '-'} | ${d.selectors.join(', ')} | ${d.property}: ${d.value}`,
      );
    const K = 'clamp(0, (0.179 - y) * 100000, 1)';
    const MIX = '@supports (color: color-mix(in oklab, red, blue))';
    const GUARD = 'and (content-visibility: auto) and (width: round(1px, 1px))';
    const REL = `@supports (color: oklch(from red l c h)) ${GUARD}`;
    const XYZ = `@supports (color: color(from red xyz-d65 x y z)) ${GUARD}`;
    const CONTRAST = '@supports (color: contrast-color(red))';
    expect(palette).toEqual([
      '- | .light | --cell-hover: rgba(0, 0, 0, 0.07)',
      '- | .light | --accent: var(--primary-color, #03a9f4)',
      '- | .light | --accent-ink: rgba(0, 0, 0, 0.86)',
      '- | .dark | --cell-hover: rgba(255, 255, 255, 0.11)',
      '- | .dark | --accent: var(--primary-color, #03a9f4)',
      '- | .dark | --accent-ink: rgba(255, 255, 255, 0.92)',
      '- | .light, .dark | --hover-wash: rgba(128, 128, 128, 0.08)',
      '- | .light, .dark | --press-wash: rgba(128, 128, 128, 0.16)',
      '- | .light, .dark | --accent-contrast: #fff',
      '- | .light, .dark | --accent-on: var(--text-primary-color, var(--accent-contrast))',
      '- | .light, .dark | --accent-away: #000',
      '- | .light, .dark | --accent-hover: rgba(0, 0, 0, 0.08)',
      '- | .light, .dark | --accent-press: rgba(0, 0, 0, 0.16)',
      '- | .light, .dark | --danger-hover: rgba(128, 128, 128, 0.08)',
      '- | .light, .dark | --danger-press: rgba(128, 128, 128, 0.16)',
      `${MIX} | .light | --cell-hover: color-mix(in srgb, var(--primary-text-color, #000) 7%, transparent)`,
      `${MIX} | .light | --accent-ink: color-mix(in oklab, var(--accent) 50%, #000)`,
      `${MIX} | .dark | --cell-hover: color-mix(in srgb, var(--primary-text-color, #fff) 11%, transparent)`,
      `${MIX} | .dark | --accent-ink: color-mix(in oklab, var(--accent) 25%, #fff)`,
      `${MIX} | .light, .dark | --hover-wash: color-mix(in srgb, var(--accent) 8%, transparent)`,
      `${MIX} | .light, .dark | --press-wash: color-mix(in srgb, var(--accent) 16%, transparent)`,
      `${MIX} | .light, .dark | --accent-hover: color-mix(in srgb, var(--accent-away) 8%, transparent)`,
      `${MIX} | .light, .dark | --accent-press: color-mix(in srgb, var(--accent-away) 16%, transparent)`,
      `${MIX} | .light, .dark | --danger-hover: color-mix(in srgb, var(--danger) 8%, transparent)`,
      `${MIX} | .light, .dark | --danger-press: color-mix(in srgb, var(--danger) 16%, transparent)`,
      `${REL} | .light | --accent-ink: oklch(from var(--accent) min(l, 0.48) c h)`,
      `${REL} | .dark | --accent-ink: oklch(from var(--accent) max(l, 0.76) min(c, 0.16) h)`,
      `${XYZ} | .light, .dark | --accent-contrast: color( from var(--accent) xyz-d65 calc(0.9505 * ${K}) ${K} calc(1.089 * ${K}) )`,
      `${XYZ} | .light, .dark | --accent-away: color( from var(--accent-on) xyz-d65 calc(0.9505 * ${K}) ${K} calc(1.089 * ${K}) )`,
      `${CONTRAST} | .light, .dark | --accent-contrast: contrast-color(var(--accent))`,
      `${CONTRAST} | .light, .dark | --accent-away: contrast-color(var(--accent-on))`,
    ]);
  });

  it('writes text on a filled primary in the theme’s text for it, else whichever reads better', () => {
    // Home Assistant's --text-primary-color is the text it draws on its primary; a theme with a
    // light primary pairs it with dark text. Only where no theme sets it does the card choose,
    // black or white by contrast. No tier a browser adds may replace the theme's choice.
    const shell = declarations(shellStyles.cssText);
    const todos = declarations(todoStyles(css).cssText);
    const on = (all: Declaration[], name: string) =>
      all.filter((d) => d.property === name).map((d) => `${d.at.join(' / ') || '-'} | ${d.value}`);
    expect(on(shell, '--accent-on')).toEqual([
      '- | var(--text-primary-color, var(--accent-contrast))',
    ]);
    expect(on(todos, '--todo-add-on')).toEqual([
      '- | var(--text-primary-color, var(--todo-add-contrast))',
    ]);
    // Every button a popover or the to-dos fill with the primary takes that text, so none can be
    // added with black or white of its own.
    const sheets = [
      EventPopover.styles as CSSResult,
      SearchPanel.styles as CSSResult,
      todoStyles(css),
    ];
    const fills = sheets.flatMap((sheet) => {
      const all = declarations(sheet.cssText);
      return all
        .filter(
          (d) =>
            /^background(-color)?$/.test(d.property) &&
            /^var\(--(accent|primary-color)\)$/.test(d.value),
        )
        .map((fill) => {
          const text = all.find(
            (d) => d.property === 'color' && d.selectors.join() === fill.selectors.join(),
          );
          return `${fill.selectors.join(', ')} | ${text?.value ?? 'no text'}`;
        });
    });
    expect(fills).toEqual([
      '.day.on | var(--accent-on)',
      '.btn.primary | var(--accent-on)',
      '.todo-resize::before | no text',
      '.todo-add-send | var(--todo-add-on)',
      '.todo-row[data-drop]::after | no text',
    ]);
  });

  it('draws every ring, link and text on the accent from those, and no fixed blue', () => {
    const sheets = [
      shellStyles,
      cellStyles,
      EventPopover.styles as CSSResult,
      SearchPanel.styles as CSSResult,
    ];
    const all = sheets.flatMap((sheet) => declarations(sheet.cssText));
    expect(all.filter((d) => /#007aff|#0a84ff/i.test(d.value))).toEqual([]);
    // The accent itself only fills; as text or a ring it is the ink, which holds its contrast.
    const asInk = all.filter(
      (d) =>
        /^(color|outline|outline-color|box-shadow)$/.test(d.property) &&
        /var\(--accent\)/.test(d.value),
    );
    expect(asInk.map((d) => `${d.selectors.join(', ')} | ${d.property}`)).toEqual([]);
    const onAccent = all.filter((d) => d.property === 'background' && d.value === 'var(--accent)');
    for (const fill of onAccent) {
      const color = all.find(
        (d) => d.property === 'color' && d.selectors.join() === fill.selectors.join(),
      );
      expect(color?.value, fill.selectors.join(', ')).toBe('var(--accent-on)');
    }
  });
});

/**
 * A selector's specificity as ids, classes and types, for the plain selectors the stylesheets
 * write: `:is()`, `:not()` and `:has()` count their most specific argument, `:where()` nothing.
 */
function specificity(selector: string): [number, number, number] {
  let rest = selector.replace(/::[\w-]+/g, '');
  const total: [number, number, number] = [0, 0, 0];
  const functional = /:(is|not|has|where)\(/;
  for (let match = functional.exec(rest); match; match = functional.exec(rest)) {
    let depth = 1;
    let end = match.index + match[0].length;
    for (; depth > 0; end++) depth += rest[end] === '(' ? 1 : rest[end] === ')' ? -1 : 0;
    const inner = rest.slice(match.index + match[0].length, end - 1);
    if (match[1] !== 'where') {
      const best = inner
        .split(',')
        .map((part) => specificity(part.replace(/^\s*[>+~]\s*/, '')))
        .sort((a, b) => b[0] - a[0] || b[1] - a[1] || b[2] - a[2])[0];
      for (let i = 0; i < 3; i++) total[i] += best[i];
    }
    rest = rest.slice(0, match.index) + rest.slice(end);
  }
  total[0] += (rest.match(/#[\w-]+/g) ?? []).length;
  total[1] += (rest.match(/\.[\w-]+|\[[^\]]*\]|:[\w-]+/g) ?? []).length;
  total[2] += (rest.replace(/\[[^\]]*\]/g, '').match(/(?:^|[\s>+~])[a-z][\w-]*/gi) ?? []).length;
  return total;
}

/** Whether a outranks b, comparing ids, then classes, then types. */
function outranks(a: string, b: string): boolean {
  const [x, y] = [specificity(a), specificity(b)];
  const step = x.map((n, i) => n - y[i]).find((d) => d !== 0) ?? 0;
  return step > 0;
}

describe('a pressed day on the day line (backlog item 732)', () => {
  it('measures specificity as a browser does', () => {
    expect(
      specificity('.day-line .date-column:has(> .day-heading > .day-add-button):hover'),
    ).toEqual([0, 5, 0]);
    expect(specificity('.day-table[data-add-pressed] td.date-column')).toEqual([0, 3, 1]);
    expect(specificity(':where(.a) b::before')).toEqual([0, 0, 1]);
  });

  it('takes the pressed wash over the day line’s hover on a List date', () => {
    // The card's own rules wash a date whose button sits in the day line's heading, by :has()
    // reaching any depth, so the to-do file restates none of them (THE DAY'S WASH).
    const card = declarations(cardStyles.cssText).filter(
      (d) => d.property === '--calendar-card-day-add-wash' && !d.at.some((at) => at === NO_MIX),
    );
    const hover = card
      .flatMap((d) => d.selectors)
      .filter((s) => s.startsWith('.date-column:has(') && s.endsWith(':hover'));
    const pressed = card.filter((d) =>
      d.selectors.includes('.day-table[data-add-pressed] td.date-column'),
    );
    expect(hover).toEqual(['.date-column:has(.day-add-button):hover']);
    expect(pressed).toHaveLength(1);
    expect(outranks('.day-table[data-add-pressed] td.date-column', hover[0])).toBe(true);
    const tight = (v: string) => v.replace(/\(\s+/g, '(').replace(/\s+\)/g, ')');
    expect(tight(pressed[0].value)).toBe(tight(PRESS_WASH));
    expect(
      declarations(todoStyles(css).cssText).filter((d) =>
        d.selectors.some((s) => s.includes('.day-add-button')),
      ),
    ).toEqual([]);
  });
});

describe('a date that opens its day beside a day that adds an event', () => {
  it('looks like any other date at rest', () => {
    const lines = [cardStyles.cssText, todoStyles(css).cssText]
      .flatMap(declarations)
      .filter(({ property, value }) =>
        /^(outline|border|box-shadow)(?!.*(offset|radius))/.test(property)
          ? value !== 'none'
          : false,
      )
      .flatMap(({ selectors }) => selectors)
      .filter((selector) => selector.includes('.day-opens-apart'));
    // The keyboard's ring, and what stands for the wash in forced colors.
    expect(lines).not.toEqual([]);
    expect(lines.filter((each) => !/:(focus-visible|hover|active)/.test(each))).toEqual([]);
  });
});

describe('every hover and press, in motion and in forced colors (backlog item 732)', () => {
  /**
   * The card's own sheets and the Day Panel's; the popovers and the search panel keep their own
   * (not in item 732).
   */
  const OWN_TEXT = ['card', 'seams', 'todos', 'day panel'].map((name) => SHEETS[name].cssText);
  const OWN = OWN_TEXT.map((text) => declarations(text));
  const all = OWN.flat();

  /**
   * A selector as the simple selectors and child combinators it is made of, in order, its
   * pointer states and every negation dropped: a rule for `.todo-line` reaches
   * `.todo-line[role='button']:not([data-ring-hover]):hover`.
   */
  const parts = (selector: string): string[] =>
    selector
      .replace(/:not\([^()]*(\([^()]*\))?[^()]*\)/g, '')
      .replace(/:(hover|active|focus-visible)\b|\[data-ring-hover\]/g, '')
      .match(/::[\w-]+|[.#][\w-]+|\[[^\]]*\]|(?<![\w-])[a-z][\w-]*(?![\w(-])|>/g) ?? [];

  /**
   * Whether `rule` reaches `painted`: its parts in order, on the same pseudo-element where
   * `samePseudo` asks for it, and otherwise with every pseudo-element set aside on both sides, so
   * an outline drawn on the painted circle (`.todo-info:hover::before`) reaches it as well.
   */
  const reaches = (rule: string, painted: string, samePseudo: boolean): boolean => {
    const pseudo = (list: string[]) => list.find((part) => part.startsWith('::')) ?? '';
    const element = (list: string[]) =>
      samePseudo ? list : list.filter((part) => !part.startsWith('::'));
    if (samePseudo && pseudo(parts(rule)) !== pseudo(parts(painted))) return false;
    const ruleParts = element(parts(rule));
    let at = 0;
    for (const part of element(parts(painted))) if (part === ruleParts[at]) at += 1;
    return at === ruleParts.length;
  };

  /** Every selector that paints a hover or a press other than clearing one. */
  const painted = (state: 'hover' | 'active') => [
    ...new Set(
      all
        .filter(
          (d) =>
            PAINTS.test(d.property) &&
            !d.at.some((at) => at.includes('forced-colors') || at === NO_MIX) &&
            !/^(inset 0 0 0 100vmax )?(transparent|none)$/.test(flat(d.value)),
        )
        .flatMap((d) => d.selectors)
        .filter(
          (s) =>
            (state === 'hover' ? /:hover\b|\[data-ring-hover\]/ : /:active\b/).test(s) &&
            !s.startsWith('ha-card:has('),
        ),
    ),
  ];

  // Classes the rules name for an element that carries another too: a List event's button is an
  // .event-interactive, and To-dos and the split switcher's pill are toolbar buttons (toolbar.ts).
  // A read-only row in a table's cell washes under its details button, its .todo-body. The
  // checkbox's disc outlines nothing in forced colors: its ring is the control, and shows its state.
  const UNDER = new Map([
    ['.event-button', '.event-interactive'],
    ['.todos-button', '.toolbar-button'],
    ['.view-switcher-pill', '.toolbar-button'],
    ['.todo-row.todo-read-only', '.todo-row > .todo-body'],
  ]);
  const DISC = /todo-ring\b.*::after|todo-line-ring::after/;
  const carried = (s: string) => {
    const under = [...UNDER].find(([from]) => s.includes(from));
    return under ? s.replace(under[0], under[1]) : s;
  };

  it('outlines every hover dashed and every press doubled in forced colors', () => {
    for (const state of ['hover', 'active'] as const) {
      const outlines = all
        .filter(
          (d) =>
            d.at.some((at) => at.includes('forced-colors')) &&
            d.property === 'outline' &&
            flat(d.value) === (state === 'hover' ? '1px dashed Highlight' : '3px double Highlight'),
        )
        .flatMap((d) => d.selectors);
      const missing = painted(state)
        .filter((s) => !DISC.test(s))
        .filter(
          (s) => !outlines.some((rule) => [s, carried(s)].some((at) => reaches(rule, at, false))),
        );
      expect(missing, state).toEqual([]);
    }
    // A press ties a hover's specificity and comes after it, so a mouse's press shows doubled;
    // neither is drawn over the keyboard's ring, nor on a press made from the keyboard, whether on
    // the control or on the circle it paints.
    const drawn = (value: string) =>
      all
        .filter((d) => d.at.some((at) => at.includes('forced-colors')) && flat(d.value) === value)
        .flatMap((d) =>
          d.selectors.map((selector) =>
            selector.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')'),
          ),
        );
    expect(
      drawn('1px dashed Highlight').filter(
        (s) => !/:hover:not\(:focus-visible\)(::before)?$/.test(s),
      ),
    ).toEqual([]);
    expect(
      drawn('3px double Highlight').filter(
        (s) => !/:active:not\(:focus-visible\)(::before)?$/.test(s),
      ),
    ).toEqual([]);
    // A control whose outline says it is pressed or selected answers the pointer over it.
    for (const selected of drawn('2px solid Highlight').filter((s) =>
      s.endsWith(':not(:focus-visible)'),
    )) {
      const at = (state: string) => selected.replace(/:not\(:focus-visible\)$/, `:${state}$&`);
      expect(drawn('1px dashed Highlight'), selected).toContain(at('hover'));
      expect(drawn('3px double Highlight'), selected).toContain(at('active'));
    }
    // Each press comes after the hover of the same control, which it ties.
    for (const sheet of OWN_TEXT) {
      const text = sheet.replace(/\s+/g, '');
      for (const press of drawn('3px double Highlight')) {
        // The last of each, as the last rule of a specificity is the one that wins.
        const at = text.lastIndexOf(press.replace(/\s+/g, ''));
        const hover = text.lastIndexOf(press.replace(/\s+/g, '').replace(':active:', ':hover:'));
        if (at !== -1 && hover !== -1) expect(hover, press).toBeLessThan(at);
      }
    }
  });

  it('fades every wash in, out and on a press by the motion tokens', () => {
    const timed = (property: string, value: RegExp) =>
      all
        .filter((d) => d.property === property && value.test(flat(d.value)))
        .flatMap((d) => d.selectors);
    const resting = [
      ...timed('transition-property', /background-color, box-shadow/),
      ...all
        .filter((d) => d.property === 'transition' && /background-color/.test(d.value))
        .flatMap((d) => d.selectors),
    ];
    const hoverIn = timed('transition-duration', /--calendar-card-motion-in/);
    const pressIn = timed('transition-duration', /--calendar-card-motion-press/);
    // A gradient layer over a fill cannot fade (no browser interpolates background-image), and the
    // disc times its own fade with its growth.
    const fades = (s: string) =>
      !DISC.test(s) &&
      !all.some(
        (d) =>
          d.selectors.includes(s) && d.property === 'background-image' && /gradient/.test(d.value),
      );
    // A day's date or header only names its wash; the layer that paints it is what fades (THE
    // DAY'S WASH), so a rule naming the wash is held to the layers it reaches.
    const LAYERS: Readonly<Record<string, readonly string[]>> = {
      '.date-column:has(.day-add-button):hover': [
        '.day-table td.date-column:has(.day-add-button):hover::before',
        '.lane-matrix:not(.lane-matrix-scrolls) > .lane-day > .date-column:has(.day-add-button):hover::before',
      ],
      '.column-day-header.day-add-button:hover': ['.column-day-header.day-add-button:hover::after'],
      '.month-day-list-header.day-add-button:hover': [
        '.month-day-list-header.day-add-button:hover::before',
      ],
      '.grid-day-header:has(> .column-day-header.day-add-button:hover)': [
        '.grid-day-header:hover::before',
      ],
      ".grid-day-named:has(> .grid-day-header > .day-add-button):has(> :hover):where( :not(:has(.grid-lane-heads :is(button, [role='button']):hover)) )":
        [
          '.grid-day-named:hover > .grid-day-header::before',
          '.grid-day-named:hover > .grid-lane-heads::before',
        ],
    };
    const named = new Set(
      all.filter((d) => d.property === '--calendar-card-day-add-wash').flatMap((d) => d.selectors),
    );
    expect(Object.keys(LAYERS).filter((s) => !named.has(s))).toEqual([]);
    const missing = (list: string[], against: string[]) =>
      list
        .flatMap((s) => LAYERS[s] ?? (named.has(s) ? [`${s} (no layer listed)`] : [s]))
        .filter(fades)
        .filter(
          (s) => !against.some((rule) => [s, carried(s)].some((at) => reaches(rule, at, true))),
        );
    expect(missing([...painted('hover'), ...painted('active')], resting), 'rest').toEqual([]);
    expect(missing(painted('hover'), hoverIn), 'hover').toEqual([]);
    expect(missing(painted('active'), pressIn), 'press').toEqual([]);
  });

  // What the card draws in the overdue color answered in the accent, which over an entry's amber
  // tint read as a muddy green (backlog item 756). Each declares the overdue color and the card's
  // washes from it, and does so after the list's color, which a wide Month's entry line
  // (.todo-line), Grid's entry pill (.todo-grid-pill) and the Overdue heading (.todo-route) also
  // match at the same specificity.
  it('washes what is drawn in the overdue color in it, after the list’s color', () => {
    const overdue = [
      '.todo-entry',
      '.todo-entry-line',
      '.todo-grid-entry',
      '.todo-grid-overdue',
      '.todo-mark-overdue',
      '.todo-picker.todo-overdue',
      '.todo-sb-head button.todo-route-overdue',
      // The To-dos view's Overdue "Show N more" and "Show less".
      '.todo-overdue-toggle',
    ].join(', ');
    const ink =
      'color-mix(in srgb, var(--calendar-card-state-color) 72%, var(--primary-text-color))';
    const decls = declarations(SHEETS.todos.cssText);
    const tidy = (value: string) => flat(value).replace(/\( /g, '(').replace(/ \)/g, ')');
    const declared = decls
      .filter((d) => d.at.length === 0 && d.selectors.join(', ') === overdue)
      .map((d) => `${d.property}: ${tidy(d.value)}`);
    expect(declared).toEqual([
      '--calendar-card-state-color: var(--calendar-card-todo-overdue, var(--warning-color, #ffa600))',
      `--calendar-card-wash-hover: color-mix(in srgb, ${ink} var(--calendar-card-wash-hover-share, 9%), transparent)`,
      `--calendar-card-wash-pressed: color-mix(in srgb, ${ink} var(--calendar-card-wash-pressed-share, 18%), transparent)`,
      '--todo-row-wash-hover: var(--calendar-card-wash-hover)',
      '--todo-row-wash-pressed: var(--calendar-card-wash-pressed)',
      // The add row's date steps over its picker with the same wash.
      '--calendar-card-toolbar-step-hover: var(--calendar-card-wash-hover)',
      '--calendar-card-toolbar-step-pressed: var(--calendar-card-wash-pressed)',
    ]);
    expect(
      decls
        .filter((d) => d.at.some((a) => /not\s*\(\s*color:\s*color-mix/.test(a)))
        .filter((d) => d.selectors.join(', ') === overdue)
        .map((d) => `${d.property}: ${flat(d.value)}`),
    ).toEqual([
      '--calendar-card-wash-hover: rgba(128, 128, 128, 0.08)',
      '--calendar-card-wash-pressed: rgba(128, 128, 128, 0.16)',
    ]);
    const at = (selectors: string) =>
      decls.findIndex(
        (d) =>
          d.at.length === 0 &&
          d.selectors.join(', ') === selectors &&
          d.property === '--calendar-card-state-color',
      );
    const list = decls.find(
      (d) =>
        d.at.length === 0 &&
        d.selectors.includes('.todo-line') &&
        d.property === '--calendar-card-state-color',
    )!;
    expect(at(overdue)).toBeGreaterThan(at(list.selectors.join(', ')));
    // Nothing after it gives these elements another color: no later rule whose subject carries a
    // class one of them carries sets the color or the washes.
    const theirs =
      /\.(todo-entry|todo-cal|todo-target|month-line|todo-line|todo-grid-pill|todo-grid-entry|todo-grid-overdue|todo-mark-overdue|todo-picker|todo-overdue|todo-route|todo-route-overdue|todo-more|todo-overdue-toggle)\b/;
    const subject = (selector: string) => selector.split(/\s*[>+~\s]\s*/).pop() ?? '';
    const later = decls
      .slice(at(overdue) + 1)
      .filter(
        (d) =>
          /^--calendar-card-(state-color|wash-hover|wash-pressed)$|^--todo-row-wash-/.test(
            d.property,
          ) &&
          d.selectors.join(', ') !== overdue &&
          d.selectors.some((selector) => theirs.test(subject(selector))) &&
          !d.at.some((a) => /not\s*\(\s*color:\s*color-mix/.test(a)),
      )
      .map((d) => d.selectors.join(', '));
    expect(later).toEqual([]);
  });

  // A filter menu's row answers in its calendar's or its list's color, as its chip does, and a
  // search result in its own (backlog item 756).
  it('washes a filter menu’s row and a search result in their own colors', () => {
    const tidy = (value: string) => flat(value).replace(/\( /g, '(').replace(/ \)/g, ')');
    const ink = flat(STATE_INK.cssText);
    const row = declarations(cardStyles.cssText).filter(
      (d) => d.selectors.join(', ') === '.legend-menu-row' && d.property.startsWith('--'),
    );
    expect(
      row.filter((d) => d.at.length === 0).map((d) => `${d.property}: ${tidy(d.value)}`),
    ).toEqual([
      '--calendar-card-state-color: var(--calendar-card-legend-color, var(--ha-ripple-hover-color))',
      `--calendar-card-wash-hover: color-mix(in srgb, ${ink} var(--calendar-card-wash-hover-share, 9%), transparent)`,
      `--calendar-card-wash-pressed: color-mix(in srgb, ${ink} var(--calendar-card-wash-pressed-share, 18%), transparent)`,
    ]);
    expect(
      declarations(cardStyles.cssText).some(
        (d) =>
          d.at.includes(NO_MIX) &&
          d.selectors.includes('.legend-menu-row') &&
          d.property === '--calendar-card-wash-hover',
      ),
    ).toBe(true);
    const search = declarations((SearchPanel.styles as CSSResult).cssText).filter(
      (d) => d.selectors.some((s) => /^(\.dark )?\.result$/.test(s)) && d.property.startsWith('--'),
    );
    expect(
      search.map(
        (d) => `${d.at.join(' ')} | ${d.selectors.join(', ')} | ${d.property}: ${tidy(d.value)}`,
      ),
    ).toEqual([
      '@supports (color: color-mix(in srgb, red, blue)) | .result | --result-ink: color-mix(in srgb, var(--event-color) 72%, var(--text))',
      '@supports (color: color-mix(in srgb, red, blue)) | .result | --cell-hover: color-mix(in srgb, var(--result-ink) 10%, var(--cell))',
      '@supports (color: color-mix(in srgb, red, blue)) | .result | --press-wash: color-mix(in srgb, var(--result-ink) 16%, transparent)',
      '@supports (color: color-mix(in srgb, red, blue)) | .dark .result | --cell-hover: color-mix(in srgb, var(--result-ink) 14%, var(--cell))',
      '@supports (color: color-mix(in srgb, red, blue)) | .dark .result | --press-wash: color-mix(in srgb, var(--result-ink) 22%, transparent)',
    ]);
  });

  it('washes a to-do in its list’s color, declared on the to-do so it resolves there', () => {
    // A custom property holding var() resolves where it is declared: inherited from the card, a
    // to-do's wash would be the card's accent whatever its list. So each to-do declares its own,
    // from the list's color it or a box around it sets (todo-checkbox-hover.test.ts finds one over
    // every checkbox), else the card's accent.
    const items = [
      '.todo-row',
      // An inline add or edit row, whose ⓘ and date, time and list buttons answer in the list's
      // color (backlog items 758 and 840).
      '.todo-add-row',
      // "+N more" on a list's card or page (backlog item 839) and in the sidebar's Lists mode, and
      // the Overdue fold toggle below.
      '.todo-more',
      'button.todo-sb-more',
      '.todo-line',
      '.todo-grid-pill',
      '.todo-grid-marker',
      '.todo-rail-row',
      // A list heading's title and + (backlog item 754).
      '.todo-sb-head button.todo-route',
      '.todo-card-head button.todo-route',
      '.todo-sb-head .todo-add-to',
      // An avatar in the List Switcher, in its list's or its profile's color (backlog item 904).
      '.todo-sb-choice',
      // A narrow card's title menu, in the color of the list its pane shows (backlog item 756).
      '.todo-title-menu',
    ].join(', ');
    const ink =
      'color-mix(in srgb, var(--calendar-card-state-color) 72%, var(--primary-text-color))';
    const declared = declarations(SHEETS.todos.cssText)
      .filter((d) => d.at.length === 0 && d.selectors.join(', ') === items)
      .map((d) => `${d.property}: ${flat(d.value).replace(/\( /g, '(').replace(/ \)/g, ')')}`);
    expect(declared).toEqual([
      '--calendar-card-state-color: var(--calendar-card-todo-ring, var(--ha-ripple-hover-color))',
      `--calendar-card-wash-hover: color-mix(in srgb, ${ink} var(--calendar-card-wash-hover-share, 9%), transparent)`,
      `--calendar-card-wash-pressed: color-mix(in srgb, ${ink} var(--calendar-card-wash-pressed-share, 18%), transparent)`,
      '--todo-row-wash-hover: var(--calendar-card-wash-hover)',
      '--todo-row-wash-pressed: var(--calendar-card-wash-pressed)',
    ]);
    // A browser without color-mix keeps the neutral gray on the very same list (item 754).
    const fallback = declarations(SHEETS.todos.cssText)
      .filter((d) => d.at.some((a) => /not\s*\(\s*color:\s*color-mix/.test(a)))
      .filter((d) => d.selectors.join(', ') === items)
      .map((d) => `${d.property}: ${flat(d.value)}`);
    expect(fallback).toEqual([
      '--calendar-card-wash-hover: rgba(128, 128, 128, 0.08)',
      '--calendar-card-wash-pressed: rgba(128, 128, 128, 0.16)',
    ]);
    // The card's own formula, so a to-do and an event of one color wash alike.
    const card = declarations(cardStyles.cssText).filter(
      (d) => d.at.length === 0 && d.selectors.includes('ha-card'),
    );
    for (const state of ['hover', 'pressed']) {
      const value = card.find((d) => d.property === `--calendar-card-wash-${state}`)!.value;
      expect(declared).toContain(
        `--calendar-card-wash-${state}: ${flat(value).replace(/\( /g, '(').replace(/ \)/g, ')')}`,
      );
    }
  });

  // A browser without :has() drops a whole rule that names one, so a :has() selector never shares
  // a fade's or a forced-colors outline's rule with selectors that do not need it.
  it('keeps every :has() selector of the fades and outlines in a rule of its own', () => {
    const mixed = all
      .filter(
        (d) =>
          /--calendar-card-motion-|Highlight/.test(d.value) ||
          (d.property === 'transition-property' && /background-color, box-shadow/.test(d.value)),
      )
      .filter(
        (d) =>
          d.selectors.some((s) => s.includes(':has(')) &&
          d.selectors.some((s) => !s.includes(':has(')),
      )
      .map((d) => d.selectors.join(', '));
    expect(mixed).toEqual([]);
  });

  // A press on a day's or an hour's body washes under what stands on it, to-dos' rings among them,
  // which todo-colors.test.ts holds to 3:1 over the ground wash and which the item wash would take
  // under it. A date column or a header holds no ring, so it washes as any control does.
  it('lays the ground wash wherever a press washes under a day’s or an hour’s contents', () => {
    // Grid's column box holds nothing but its header, and washes as the header does.
    const HEADS =
      /(date-column|day-header|day-named|day-list-header)(\[data-add-pressed\])?(::[\w-]+)?$/;
    const bodies = all
      .filter(
        (d) =>
          (PAINTS.test(d.property) || /-wash$/.test(d.property)) &&
          !d.at.some((at) => at.includes('forced-colors') || at === NO_MIX),
      )
      .flatMap((d) =>
        d.selectors
          .filter((s) => s.includes('[data-add-pressed]') && !s.startsWith('ha-card:has('))
          .filter((s) => !HEADS.test(s.replace(/:has\([^()]*\)/g, '')))
          .map((s) => [s, flat(d.value)]),
      );
    expect(
      bodies.filter(([, value]) => !/--calendar-card-(wash-ground|lane-wash)\b/.test(value)),
    ).toEqual([]);
    // A wide month's day, Grid's hour, a lane's part of a day.
    expect(new Set(bodies.map(([s]) => s.split('[data-add-pressed]')[0]))).toEqual(
      new Set(['.month-day', '.grid-day-body', '.lane-cell']),
    );
    // The lane's wash is the ground wash.
    expect(
      all
        .filter((d) => d.property === '--calendar-card-lane-wash' && !d.at.includes(NO_MIX))
        .map((d) => flat(d.value)),
    ).toEqual(['var(--calendar-card-wash-ground)']);
    expect(
      all
        .filter((d) => d.property === '--calendar-card-lane-wash' && !d.at.includes(NO_MIX))
        .every((d) => d.selectors.every((selector) => selector.includes('[data-add-pressed]'))),
    ).toBe(true);
  });

  // A wash comes and goes in 15 ms, linearly, wherever it is timed: a rule that falls back to the
  // old 90/150/40 ms or eases would bring back the lag a quick sweep left behind (backlog item 752).
  it('times every wash at 15 ms, linearly, falling back to the same', () => {
    const timed = all.filter((d) => /--calendar-card-motion-/.test(d.value));
    expect(timed.length).toBeGreaterThan(10);
    expect(
      timed
        .filter((d) => !d.property.startsWith('--'))
        .filter(
          (d) =>
            !/^var\(--calendar-card-motion-(in|out|press), 15ms\)( linear)?$/.test(
              flat(d.value).replace(/^background-color /, ''),
            ) ||
            (d.property === 'transition' && !flat(d.value).endsWith(' linear')),
        )
        .map((d) => `${d.selectors.join(', ')} { ${d.property}: ${flat(d.value)} }`),
    ).toEqual([]);
    const washed = new Set(
      all
        .filter(
          (d) =>
            /--calendar-card-motion-/.test(d.value) ||
            (d.property === 'transition-property' && /background-color, box-shadow/.test(d.value)),
        )
        .flatMap((d) => d.selectors),
    );
    const easings = all.filter(
      (d) => d.property === 'transition-timing-function' && d.selectors.some((s) => washed.has(s)),
    );
    expect(easings.length).toBeGreaterThan(3);
    expect(
      easings.filter((d) => flat(d.value) !== 'linear').map((d) => d.selectors.join(', ')),
    ).toEqual([]);
  });

  it('sets the motion tokens where the washes are, and zeroes them under reduced motion', () => {
    const tokens = (reduced: boolean) =>
      declarations(cardStyles.cssText)
        .filter(
          (d) =>
            d.property.startsWith('--calendar-card-motion-') &&
            d.at.some((at) => at.includes('prefers-reduced-motion')) === reduced,
        )
        .map((d) => `${d.selectors.join(', ')} | ${d.property}: ${flat(d.value)}`);
    expect(tokens(false)).toEqual([
      'ha-card, .day-panel-head, .day-panel-rows, .day-panel-open | --calendar-card-motion-in: 15ms',
      'ha-card, .day-panel-head, .day-panel-rows, .day-panel-open | --calendar-card-motion-out: 15ms',
      'ha-card, .day-panel-head, .day-panel-rows, .day-panel-open | --calendar-card-motion-press: 15ms',
    ]);
    expect(tokens(true)).toEqual([
      'ha-card, .day-panel-head, .day-panel-rows, .day-panel-open | --calendar-card-motion-in: 0s',
      'ha-card, .day-panel-head, .day-panel-rows, .day-panel-open | --calendar-card-motion-out: 0s',
      'ha-card, .day-panel-head, .day-panel-rows, .day-panel-open | --calendar-card-motion-press: 0s',
    ]);
  });
});
