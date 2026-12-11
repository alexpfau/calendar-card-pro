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
  // the focus ring's color, on the card and on the Day Panel's rows (backlog item 732).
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
      '.card-toolbar { --calendar-card-toolbar-fill }',
      '.card-toolbar { --calendar-card-toolbar-fill-hover }',
      '.card-toolbar { --calendar-card-toolbar-fill-pressed }',
      '.card-toolbar { --calendar-card-toolbar-step-hover }',
      '.card-toolbar { --calendar-card-toolbar-step-pressed }',
      '.column-day-header.day-add-button:hover { --calendar-card-day-add-wash }',
      '.column-grid.with-lanes { --calendar-card-lane-band }',
      '.column-grid.with-lanes { --calendar-card-lane-head-rule }',
      '.custom-menu-row:active { background }',
      '.custom-menu-row:hover { background }',
      '.date-column:has(> .day-add-button):hover { --calendar-card-day-add-wash }',
      '.date-navigation .date-navigation-segment.home-done { background }',
      '.day-column[data-add-pressed] > .column-day-header { --calendar-card-day-add-wash }',
      '.day-panel-rows { --calendar-card-focus-ring-color }',
      '.day-table[data-add-pressed] td.date-column { --calendar-card-day-add-wash }',
      '.error { background }',
      '.event { --calendar-card-accent-ink }',
      '.event-button:active::before { background-color }',
      '.event-button:hover::before { background-color }',
      '.event-interactive:active { box-shadow }',
      '.event-interactive:hover { box-shadow }',
      '.event-link:active { background-color }',
      '.event-now { --calendar-card-now-ink }',
      '.grid-banner-title.own-color { --calendar-card-title-ink }',
      '.grid-day-body[data-add-pressed]::before { background-color }',
      '.grid-day-header[data-add-pressed] > .column-day-header { --calendar-card-day-add-wash }',
      '.grid-event-raised > .grid-event-accessible::before { border }',
      '.grid-more:active { background-color }',
      '.grid-more:hover { background-color }',
      '.lane-cell[data-add-pressed] { --calendar-card-lane-wash }',
      '.lane-day[data-add-pressed] > .date-column { --calendar-card-lane-wash }',
      '.lane-matrix { --calendar-card-lane-band }',
      '.lane-matrix { --calendar-card-lane-head-rule }',
      '.layout-menu-row:not(.selected):active { background }',
      '.layout-menu-row:not(.selected):hover { background }',
      '.legend-chip { background }',
      '.legend-chip:active { background }',
      '.legend-chip:hover { background }',
      '.legend-menu-action { --calendar-card-accent-ink }',
      '.legend-menu-action:not(.unavailable):active { background }',
      '.legend-menu-action:not(.unavailable):hover { background }',
      '.legend-menu-row:active { background }',
      '.legend-menu-row:hover { background }',
      '.loading-indicator .spinner { border }',
      '.month-container { --calendar-card-month-header-rule }',
      '.month-container { --calendar-card-month-rule }',
      '.month-day-list-below { background }',
      '.month-day-list-header.day-add-button:hover { background-color }',
      '.month-day-list-more:active { background-color }',
      '.month-day-list-more:hover { background-color }',
      '.month-day-list[data-add-pressed] > .month-day-list-header { background-color }',
      '.month-day[data-add-pressed] { background-image }',
      '.month-more:active { background-color }',
      '.month-more:hover { background-color }',
      '.progress-bar { background-color }',
      ".result[aria-selected='true'] { background }",
      '.toolbar-button.close-button { background }',
      '.toolbar-button.close-button:active { background }',
      '.toolbar-button.close-button:hover { background }',
      '.toolbar-button.refresh-button.refresh-done { background }',
      '.toolbar-button.refresh-button.refresh-failed { background }',
      '.toolbar-button.reset-button.reset-done { background }',
      '.toolbar-month-button:active { background }',
      '.toolbar-month-button:hover { background }',
      'ha-card { --calendar-card-focus-ring-color }',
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
