import { describe, expect, it } from 'vitest';

import { cardStyles } from '../src/rendering/styles';

/**
 * Every icon, label and weather part keeps its gap on the side that faces its text, in a
 * right-to-left card as in a left-to-right one.
 *
 * Each of them held its gap as a physical margin, a right one for a leading glyph. In a
 * left-to-right card that is the side facing the text; in a right-to-left one it is the leading
 * edge. So on a right-to-left dashboard every clock, pin and info icon started 4px in from its
 * row and touched its text, every label touched its title, the list's weather badge sat 4px
 * further from the title than in left-to-right and 4px closer to the card's edge, the column
 * view's today dot touched its weekday, and the list's date badge ran its UV index into the
 * temperature. Measured in Chromium, WebKit and Firefox against the same cards in
 * left-to-right: every gap mirrored once the margins were written by inline side, and the
 * left-to-right cards stayed byte-identical.
 *
 * The UV index right after a temperature is the one part that keeps a physical margin, and it is
 * pinned below with the rest. Where the two sit inline they are digits and Latin letters, which a
 * right-to-left line still lays out left to right, so the temperature is on its left either way.
 *
 * happy-dom does no layout, so this reads the stylesheet: what regressed is the declaration.
 */

const CSS = cardStyles.cssText.replace(/\/\*[\s\S]*?\*\//g, '');

/** Every innermost rule as a normalized selector list and a body, nested at-rules included. */
const RULES = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, prelude, body]) => ({
  selector: prelude.replace(/\s+/g, ' ').trim(),
  body,
}));

/** Each declaration in a rule body as a property and a value. */
function declarations(body: string): [string, string][] {
  return body
    .split(';')
    .filter((decl) => decl.includes(':'))
    .map((decl) => {
      const idx = decl.indexOf(':');
      return [decl.slice(0, idx).trim(), decl.slice(idx + 1).trim()];
    });
}

/** The last value a rule with exactly this selector list declares for `prop`, or ''. */
function declared(selector: string, prop: string): string {
  const values = RULES.filter((rule) => rule.selector === selector).flatMap((rule) =>
    declarations(rule.body)
      .filter(([name]) => name === prop)
      .map(([, value]) => value),
  );
  return values.length ? values[values.length - 1] : '';
}

const PHYSICAL = /^(margin|padding)-(left|right)$/;

describe('inline glyph gaps in either text direction', () => {
  it('reads the stylesheet', () => {
    // Guards the scans below: an empty rule list would pass them all.
    expect(RULES.length).toBeGreaterThan(300);
    expect(declared('ha-icon', 'display')).toBe('inline-flex');
  });

  it('keeps no physical inline margin or padding but these', () => {
    const physical = RULES.flatMap((rule) =>
      declarations(rule.body)
        .filter(([prop]) => PHYSICAL.test(prop))
        .map(([prop, value]) => `${rule.selector} { ${prop}: ${value} }`),
    );

    // The list view's week row, separators and date column held physical insets here until
    // they too were written by inline side, so a right-to-left list mirrors; their values are
    // pinned in rtl-mirroring.test.ts.
    expect(physical).toEqual([
      // The chips' strip in forced colors gives back the width of the line on a side with more
      // chips, a physical side: see rtl-mirroring.test.ts.
      '.toolbar-legend.scrolls[data-left] { padding-left: 3px }',
      '.toolbar-legend.scrolls[data-right] { padding-right: 3px }',
      // The UV index right after a temperature, inline, in a run of digits and Latin letters:
      // see the file's comment. Each rule cancels its inline-start margin before this.
      '.column-date-content .weather .weather-temp-high + .weather-uv-index { margin-left: 2px }',
      '.summary-row .event-weather-text > span + .weather-uv-index { margin-left: 2px }',
      // The gap before the room a wrapping title keeps for the time beside it, on the side the
      // room is floated from, which is named by the row's direction for browsers that cannot
      // float to the inline end: see rtl-mirroring.test.ts. One rule per direction.
      ".time-beside-title > .summary-row.title-wrap[data-title-fit='ltr'] > .summary > .title-room { margin-left: var(--calendar-card-title-room-gap) }",
      ".time-beside-title > .summary-row.title-wrap[data-title-fit='rtl'] > .summary > .title-room { margin-right: var(--calendar-card-title-room-gap) }",
    ]);
  });

  it.each([
    ['ha-icon', 'margin-inline-end', '4px', 'the clock, pin and info icons, and the error notice'],
    ['.calendar-label', 'margin-inline-end', '4px', 'a text or emoji label'],
    ['.label-icon', 'margin-inline-end', '4px', 'an icon label'],
    ['.label-image', 'margin-inline-end', '4px', 'a picture label'],
    ['.event-weather', 'margin-inline-start', '8px', "the list's weather badge, from the title"],
    ['.event-weather', 'margin-inline-end', '12px', "the list's weather badge, from the edge"],
    ['.event-weather ha-icon', 'margin-inline-end', '2px', "the weather badge's icon"],
    ['.weather ha-icon', 'margin-inline-end', '1px', "the date badge's icon"],
    ['.weather .weather-uv-index', 'margin-inline-start', '2px', "a date badge's UV index"],
    [
      '.event-weather .weather-uv-index',
      'margin-inline-start',
      '2px',
      "a weather badge's UV index",
    ],
    [
      '.column-date-content .weather .weather-temp-high + .weather-uv-index',
      'margin-inline-start',
      '0',
      'a day header UV index after the temperature, whose gap is its left margin',
    ],
    [
      '.summary-row .event-weather-text > span + .weather-uv-index',
      'margin-inline-start',
      '0',
      "a title-row badge's UV index after the temperature, whose gap is its left margin",
    ],
  ])('%s holds its gap as %s: %s (%s)', (selector, prop, value) => {
    expect(declared(selector, prop)).toBe(value);
  });

  it('moves a placed List Today indicator only for a paired date clearance rule', () => {
    // today_indicator_position places it from its inline start and a top
    // (today-indicator-position.test.ts), so ha-icon's inline-end gap sits on the side no
    // offset reads, in either direction, and moves nothing. Placed by a left offset it was the
    // left margin in right-to-left and moved the indicator 4px. The only intentional
    // shift now is the logical start margin on a paired default-position marker.
    expect(declared('ha-icon', 'margin-inline-end')).toBe('4px');
    const margins = RULES.filter(
      (rule) =>
        /\.today-indicator(?![\w-])/.test(rule.selector) &&
        !rule.selector.includes('.today-indicator-container.inline'),
    ).flatMap(({ selector, body }) =>
      declarations(body)
        .filter(([prop]) => prop.startsWith('margin'))
        .map(([prop]) => [selector, prop]),
    );
    expect(margins).toEqual([
      [
        ':is(.date-column, .day-anchor):has(.paired-marker) > .today-indicator-container > .today-indicator',
        'margin-inline-start',
      ],
    ]);
  });

  it('isolates a text label in its own direction, in either text direction, in every view', () => {
    // So an English label before an English title leads it in right-to-left, and a Hebrew
    // label before a Hebrew title in left-to-right, with its gap toward it, rather than joining
    // it in one run that the line draws label last. plaintext, not isolate, so "Work:" keeps
    // its colon after the word: isolate would lay the label out in the card's direction, and
    // in a left-to-right grid drew a Hebrew label's colon at the word's start.
    expect(declared('.calendar-label', 'unicode-bidi')).toBe('plaintext');
    // Nothing outweighs it for a text label, grid view included. Grid isolates only its icon
    // and picture labels, which hold no text to order.
    const textLabelOverrides = RULES.filter(
      (rule) =>
        rule.selector.includes('.calendar-label') &&
        rule.selector !== '.calendar-label' &&
        declarations(rule.body).some(([prop]) => prop === 'unicode-bidi'),
    ).map((rule) => rule.selector);
    expect(textLabelOverrides).toEqual([]);
    expect(
      declared(
        '.grid-event-disclosure .label-icon, .grid-event-disclosure .label-image',
        'unicode-bidi',
      ),
    ).toBe('isolate');
  });
});
