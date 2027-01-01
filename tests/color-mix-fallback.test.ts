import { describe, expect, it } from 'vitest';

import { type Declaration, declarations } from './helpers/css-declarations';
import { EventPopover } from '../src/rendering/event-popover';
import { cellStyles, shellStyles } from '../src/rendering/popover-shell';
import { SearchPanel } from '../src/rendering/search-panel';
import { cardStyles } from '../src/rendering/styles';
import { todoSeamStyles } from '../src/rendering/todo-styles';

/**
 * Safari before 16.2 has no color-mix(). A declaration holding one is dropped there, or, where
 * it reads a var() as well, turns invalid once that is substituted, which draws as though the
 * property had never been set: no focus ring, no wash, a selected row less marked than its
 * neighbors. A custom property holding one keeps it as written, and every declaration reading
 * it turns invalid the same way. So a color-mix() written outside an
 * `@supports (color: color-mix(…))` block, which comes with a floor of its own, needs a
 * fallback: the same selector and property, custom or not, under the same media, inside
 * `@supports not (color: color-mix(in srgb, red, blue))`, and after it, in a rule a browser
 * without color-mix() can parse. The one condition it may leave out is content-visibility: one
 * written for an event's wash also has to win over the copy of it behind that gate, which an
 * engine without color-mix() can still read.
 *
 * Every one has a fallback, and the list below is pinned by value: a fallback that goes missing
 * moves its declaration out of it and into the second list, which must stay empty, and so does
 * a new color-mix() written without one.
 *
 * Out of reach here: the mixes the card writes from script rather than a stylesheet, into its
 * inline style. The shipped grid and separator line colors, the week number's and the weekend's
 * washes, the empty day's text color, and an event's tint when its color is a var() are mixes of
 * that kind. No `@supports` block can reach an inline style, so each is given its floor in script
 * instead, and `tests/script-color-mix.test.ts` pins them.
 */

const SHEETS = {
  card: cardStyles.cssText,
  shell: shellStyles.cssText,
  cell: cellStyles.cssText,
  search: SearchPanel.styles.toString(),
  popover: EventPopover.styles.toString(),
};

const FALLBACK = '@supports not (color: color-mix(in srgb, red, blue))';
const MIX = /color-mix\(/i;

/**
 * Whether a declaration sits in a block only an engine with color-mix() reads: one probing
 * color-mix() itself, or relative color or light-dark(), which every engine shipped after it.
 */
const gatedOn = (d: Declaration): boolean =>
  d.at.some(
    (p) =>
      /^@supports\b/i.test(p) &&
      !/\bnot\b/i.test(p) &&
      /color-mix\(|oklch\(from |light-dark\(/i.test(p),
  );

/**
 * The one condition a fallback may leave out: it only narrows a declaration to newer engines,
 * and an engine without color-mix() can still pass it (Chrome 85 to 110), so a fallback for a
 * declaration behind it has to win over that one too. Every other condition, a media query
 * above all, must match exactly, or the fallback would apply where its declaration does not.
 */
const OMITTABLE = '@supports (content-visibility: auto)';

/** Whether a fallback applies exactly where the declaration does, the gate above aside. */
const reaches = (f: Declaration, d: Declaration): boolean =>
  f.at.filter((p) => p !== FALLBACK).join(' | ') ===
  d.at.filter((p) => p !== OMITTABLE).join(' | ');

/**
 * Whether a fallback's rule parses where color-mix() is missing. Safari before 16.4 and Chrome
 * before 120 have no :dir(), and Chrome before 105 no :has(); a browser that cannot read one
 * selector in a list drops the whole rule, so :has() has to stand alone in its rule there.
 */
const parses = (f: Declaration): boolean =>
  !f.selectors.some((s) => /:dir\(/i.test(s)) &&
  (f.selectors.length === 1 || !f.selectors.some((s) => /:has\(/i.test(s)));

/**
 * Every selector holding a color-mix() outside such a block, custom properties included, split
 * by whether it has a fallback. Keyed without the sheet, since the popover and the search panel
 * both embed the cell styles.
 */
function partition(sheets: Readonly<Record<string, string>> = SHEETS): {
  covered: string[];
  uncovered: string[];
} {
  const covered = new Set<string>();
  const uncovered = new Set<string>();
  for (const css of Object.values(sheets)) {
    const all = declarations(css);
    const fallbacks = all.filter((d) => d.at.includes(FALLBACK) && !MIX.test(d.value) && parses(d));
    for (const d of all) {
      if (!MIX.test(d.value) || gatedOn(d) || d.at.includes(FALLBACK)) continue;
      for (const selector of d.selectors) {
        // After it, since the risky one, once invalid, unsets the property rather than
        // revealing an earlier value.
        const has = fallbacks.some(
          (f) =>
            f.property === d.property &&
            reaches(f, d) &&
            f.selectors.includes(selector) &&
            f.index > d.index,
        );
        (has ? covered : uncovered).add(`${selector} { ${d.property} }`);
      }
    }
  }
  return { covered: [...covered].sort(), uncovered: [...uncovered].sort() };
}

describe('color-mix() where Safari before 16.2 has none', () => {
  const { covered, uncovered } = partition();

  it('keeps the pressed to-do button and sidebar fills on browsers without color mixing', () => {
    const seams = partition({ todos: todoSeamStyles.cssText });
    expect(seams.covered).toEqual(
      expect.arrayContaining([
        '.todo-sidebar { background }',
        '.todos-button.pressed { background }',
        '.todos-button.pressed { color }',
      ]),
    );
  });

  it('reads the stylesheets, so the lists below are not vacuous', () => {
    expect(Object.values(SHEETS).every((css) => css.length > 1000)).toBe(true);
    expect(covered.length + uncovered.length).toBeGreaterThan(7);
  });

  // The seven v5.1 added: the focus ring the popover and the search panel share (six
  // selectors), the search field's ring, the result the arrow keys are on, the popover's error
  // message, and a day's three add washes (six selectors). The fourteen older ones: an event's
  // two washes, each drawn as a shadow and as a background (four), a legend chip's tint at
  // rest, under the pointer and pressed (three), the filter menu's rows and its Show all and Hide
  // all washed under the pointer and pressed (four) and drawn in the event ink (one, backlog item
  // 571), the toolbar's done
  // states (three selectors) and its failed one, the filled all-day pill, the progress bar's
  // track, the spinner, and a raised grid block's edge. And the custom properties the stylesheet
  // mixes for others to read: the toolbar's three fills, the accent and Now inks, and the
  // all-day pill's ink and its two washes. Month view's seven: a pressed day's add wash, an image
  // so it washes over a tinted day, "+N more" under the pointer, the narrow day list's name under
  // the pointer and pressed, its own "+N more" under the pointer, and the month's two rules, the
  // theme's divider at 75% and the stronger one under the weekday names. The overlay's Close, at
  // rest, under the pointer and pressed. And the wash a press lays on a lane's part of a day, or
  // on a list day's date beside lanes, and the lanes' band and header rule, in List and Columns. And
  // the focus ring's color, on the card and on the Day Panel's rows (backlog item 732). Since the
  // washes became the card's own tokens (backlog item 732 too), each wash a rule paints reads one
  // of two properties, set on the card, on the Day Panel's rows and on an event, and those carry
  // the fallback in place of each rule's own. And the mode menu's Auto while it applies, whose fills
  // are the primary color's (backlog item 763). And Show week, whose fills are the
  // toolbar's (backlog item 776). And the lines under a calendar's tinted days and its
  // names on them (backlog item 781). And a failed lane's Retry with the shade of its days (backlog
  // item 770).
  it('gives each a fallback', () => {
    expect(covered).toEqual([
      '.allday-badge { --badge-ink }',
      '.allday-badge { --badge-wash }',
      '.allday-badge.allday-source-text { --badge-wash }',
      '.allday-pill-filled { --badge-ground }',
      '.allday-title-pill { --badge-ink }',
      '.allday-title-pill { --badge-wash }',
      '.allday-title-pill.allday-source-text { --badge-wash }',
      '.allday-title-pill.allday-source-text:is(.allday-pill-subtle, .allday-pill-tinted) { --badge-ground }',
      '.calendar-card-pro:not(.events-tinted) .day-table td.event-tappable:not(.todo-cell)::after { --calendar-card-wash-hover }',
      '.calendar-card-pro:not(.events-tinted) .day-table td.event-tappable:not(.todo-cell)::after { --calendar-card-wash-pressed }',
      '.calendars-hidden { --calendar-card-toolbar-fill }',
      '.calendars-hidden { --calendar-card-toolbar-fill-hover }',
      '.calendars-hidden { --calendar-card-toolbar-fill-pressed }',
      '.card-toolbar { --calendar-card-toolbar-fill }',
      '.card-toolbar { --calendar-card-toolbar-fill-hover }',
      '.card-toolbar { --calendar-card-toolbar-fill-pressed }',
      '.choice-menu { --calendar-card-accent-ink }',
      '.column-grid.with-lanes { --calendar-card-lane-band }',
      '.column-grid.with-lanes { --calendar-card-lane-head-rule }',
      '.custom-menu { --calendar-card-accent-ink }',
      '.date-navigation .date-navigation-segment.home-done { background }',
      '.day-panel-head { --calendar-card-wash-ground }',
      '.day-panel-head { --calendar-card-wash-hover }',
      '.day-panel-head { --calendar-card-wash-pressed }',
      '.day-panel-open { --calendar-card-wash-ground }',
      '.day-panel-open { --calendar-card-wash-hover }',
      '.day-panel-open { --calendar-card-wash-pressed }',
      '.day-panel-rows { --calendar-card-focus-ring-color }',
      '.day-panel-rows { --calendar-card-wash-ground }',
      '.day-panel-rows { --calendar-card-wash-hover }',
      '.day-panel-rows { --calendar-card-wash-pressed }',
      '.day-way-back { --calendar-card-toolbar-fill }',
      '.day-way-back { --calendar-card-toolbar-fill-hover }',
      '.day-way-back { --calendar-card-toolbar-fill-pressed }',
      '.day-way-back { background }',
      '.day-way-back { color }',
      '.day-way-back::after { background }',
      '.day-way-back:active { background }',
      '.day-way-back:hover { background }',
      '.error { background }',
      '.event { --calendar-card-accent-ink }',
      '.event-interactive { --calendar-card-wash-hover }',
      '.event-interactive { --calendar-card-wash-pressed }',
      '.event-now { --calendar-card-now-ink }',
      '.event.month-tint-beside .own-color { --calendar-card-title-ink }',
      '.event.month-tint-beside { --calendar-card-accent-ink }',
      '.event.month-tint-name .own-color { --calendar-card-title-ink }',
      '.event.month-tint-name { --calendar-card-accent-ink }',
      '.fetch-error { --calendar-card-toolbar-fill }',
      '.fetch-error { --calendar-card-toolbar-fill-hover }',
      '.fetch-error { --calendar-card-toolbar-fill-pressed }',
      '.grid-banner-title.own-color { --calendar-card-title-ink }',
      '.grid-container { --calendar-card-grid-now-ink }',
      '.grid-event-raised > .grid-event-accessible::before { border }',
      '.grid-lane-untold { background-color }',
      '.home-done .toolbar-button-icon { fill }',
      '.home-done { --calendar-card-accent-ink }',
      '.lane-cell.lane-untold::after { background-color }',
      '.lane-failed { --calendar-card-toolbar-fill }',
      '.lane-failed { --calendar-card-toolbar-fill-hover }',
      '.lane-failed { --calendar-card-toolbar-fill-pressed }',
      '.lane-matrix { --calendar-card-lane-band }',
      '.lane-matrix { --calendar-card-lane-head-rule }',
      '.layout-menu { --calendar-card-accent-ink }',
      '.legend-chip { background }',
      '.legend-chip:active { background }',
      '.legend-chip:hover { background }',
      '.legend-menu { --calendar-card-accent-ink }',
      '.legend-menu-action { --calendar-card-accent-ink }',
      '.legend-menu-row { --calendar-card-wash-hover }',
      '.legend-menu-row { --calendar-card-wash-pressed }',
      '.loading-indicator .spinner { border }',
      '.loading-indicator { --calendar-card-accent-ink }',
      '.loading-indicator-icon { fill }',
      ".mode-auto[aria-checked='true'] { --calendar-card-toolbar-fill }",
      ".mode-auto[aria-checked='true'] { --calendar-card-toolbar-fill-hover }",
      ".mode-auto[aria-checked='true'] { --calendar-card-toolbar-fill-pressed }",
      '.month-bar-start-label.own-color { --calendar-card-title-ink }',
      '.month-container { --calendar-card-month-header-rule }',
      '.month-container { --calendar-card-month-rule }',
      '.month-date > .day:not(.today-tile) > .day-tile { --calendar-card-filled-day-hover }',
      '.month-date > .day:not(.today-tile) > .day-tile { --calendar-card-filled-day-pressed }',
      '.month-day.tint-first::after { --calendar-card-month-foot-line }',
      '.month-day.tint-second::before { --calendar-card-month-foot-line }',
      '.month-fold { --calendar-card-toolbar-fill }',
      '.month-fold { --calendar-card-toolbar-fill-hover }',
      '.month-fold { --calendar-card-toolbar-fill-pressed }',
      '.now-next { --calendar-card-now-ink }',
      '.now-next { --calendar-card-toolbar-fill }',
      '.now-next { --calendar-card-toolbar-fill-hover }',
      '.now-next { --calendar-card-toolbar-fill-pressed }',
      '.progress-bar { background-color }',
      '.refresh-done .toolbar-button-icon { fill }',
      '.refresh-failed .toolbar-button-icon { fill }',
      '.reset-done .toolbar-button-icon { fill }',
      ".result[aria-selected='true'] { background }",
      '.summary-line { --calendar-card-toolbar-fill }',
      '.summary-line { --calendar-card-toolbar-fill-hover }',
      '.summary-line { --calendar-card-toolbar-fill-pressed }',
      '.toolbar-button { --calendar-card-accent-ink }',
      '.toolbar-button.close-button { background }',
      '.toolbar-button.close-button { color }',
      '.toolbar-button.close-button:active { background }',
      '.toolbar-button.close-button:hover { background }',
      '.toolbar-button.refresh-button.refresh-done { background }',
      '.toolbar-button.refresh-button.refresh-failed { background }',
      '.toolbar-button.reset-button.reset-done { background }',
      // The chip a mouse drags the chips' strip from keeps its tint at rest.
      '.toolbar-legend.scrolls[data-dragging] .legend-chip:not(.hidden-calendar) { background }',
      '.week-row.over-lanes { --calendar-card-toolbar-fill }',
      '.week-row.over-lanes { --calendar-card-toolbar-fill-hover }',
      '.week-row.over-lanes { --calendar-card-toolbar-fill-pressed }',
      '.week-tray { --calendar-card-toolbar-fill }',
      '.week-tray { --calendar-card-toolbar-fill-hover }',
      '.week-tray { --calendar-card-toolbar-fill-pressed }',
      'ha-card { --calendar-card-day-mark-hover }',
      'ha-card { --calendar-card-day-mark-pressed }',
      'ha-card { --calendar-card-focus-ring-color }',
      'ha-card { --calendar-card-wash-ground }',
      'ha-card { --calendar-card-wash-hover }',
      'ha-card { --calendar-card-wash-pressed }',
    ]);
  });

  it('leaves none without one', () => {
    expect(uncovered).toEqual([]);
  });

  it('keeps every fallback free of color-mix(), so it draws where that is unknown', () => {
    const mixed = Object.values(SHEETS)
      .flatMap(declarations)
      .filter((d) => d.at.includes(FALLBACK) && MIX.test(d.value));
    expect(mixed).toEqual([]);
  });
});
