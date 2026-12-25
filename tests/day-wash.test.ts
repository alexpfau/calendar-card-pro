/**
 * The day's wash, fitted to the card's lines (backlog items 842 and 854).
 *
 * A day whose date or header is a button (day_tap_action) washes under the pointer and on a
 * press. The wash is a layer of the day's own, behind its content: the hover and the press only
 * name it in --calendar-card-day-add-wash, so nothing the day holds moves for it, and the layer
 * fills the space the lines give the day (THE DAY'S WASH in src/rendering/styles/day-press.ts).
 *
 * Read from the stylesheet's text, as the other stylesheet tests are: happy-dom matches no
 * :hover and lays nothing out. What the layers draw was measured in Chromium and WebKit against
 * the lines they meet; these tests hold the rules that drew it.
 */

import { css } from 'lit';
import { describe, expect, it } from 'vitest';

import { type Declaration, declarations } from './helpers/css-declarations';
import * as Constants from '../src/config/constants';
import { cardStyles } from '../src/rendering/styles';
import { todoStyles } from '../src/todos/styles';

const ALL = declarations(cardStyles.cssText);
const NO_MIX = '@supports not (color: color-mix(in srgb, red, blue))';
const WASH = '--calendar-card-day-add-wash';

/** Each property a selector declares outside at-rules, in source order, the last winning. */
function block(selector: string, at: readonly string[] = []): Record<string, string> {
  return Object.fromEntries(
    ALL.filter((d) => d.selectors.includes(selector) && d.at.join('|') === at.join('|')).map(
      (d) => [d.property, d.value],
    ),
  );
}

/** A value with its calc() spacing collapsed, as a formatter may wrap it either way. */
const flatCalc = (value: string | undefined) =>
  (value ?? '').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')');

/** Whether two declarations sit in the same rule. */
const sameRule = (a: Declaration, b: Declaration) =>
  a.selectors.join(',') === b.selectors.join(',') && a.at.join('|') === b.at.join('|');

describe("the day's wash (backlog items 842 and 854)", () => {
  it('names the wash on the day and paints nothing there, so nothing the day holds moves', () => {
    const naming = ALL.filter((d) => d.property === WASH);
    // A hover and a press for List's date, Columns' and Grid's header and Month's Day List, and
    // the same again for browsers without color-mix().
    expect([...new Set(naming.flatMap((d) => d.selectors))].sort()).toEqual(
      [
        '.date-column:has(.day-add-button):hover',
        '.column-day-header.day-add-button:hover',
        '.day-table[data-add-pressed] td.date-column',
        '.lane-day[data-add-pressed] > .date-column',
        '.day-column[data-add-pressed] .column-day-header',
        '.grid-day-header[data-add-pressed] > .column-day-header',
        '.month-day-list-header.day-add-button:hover',
        '.month-day-list[data-add-pressed] .month-day-list-header',
        '.grid-day-header:has(> .column-day-header.day-add-button:hover)',
        '.grid-day-header[data-add-pressed]:has(> .column-day-header.day-add-button)',
      ].sort(),
    );
    const beside = naming.flatMap((d) =>
      ALL.filter((o) => sameRule(o, d) && o.property !== WASH).map(
        (o) => `${o.selectors.join(', ')} { ${o.property} }`,
      ),
    );
    expect(beside).toEqual([]);
    // Only the layers read it, but where :has() is unknown and no layer can find its date.
    const readers = ALL.filter(
      (d) => d.value.includes(`var(${WASH}`) && !d.at.includes('@supports not selector(:has(a))'),
    ).flatMap((d) => d.selectors);
    expect(
      readers.every((s) => /::(before|after)$/.test(s)),
      readers.join('\n'),
    ).toBe(true);
  });

  it('draws each layout’s layer behind the day’s content, fitted to its lines, pinned by value', () => {
    const layer = {
      content: "''",
      position: 'absolute',
      'z-index': '-1',
      'background-color': `var(${WASH}, transparent)`,
      'pointer-events': 'none',
      // Its fade, from HOVER MOTION, on the layer rather than the day.
      'transition-property': 'background-color, box-shadow',
      'transition-duration': 'var(--calendar-card-motion-out, 15ms)',
      'transition-timing-function': 'linear',
    };
    const list = '.day-table td.date-column:has(.day-add-button)::before';
    const lanes =
      '.lane-matrix:not(.lane-matrix-scrolls) > .lane-day > .date-column:has(.day-add-button)::before';
    const header = '.column-day-header.day-add-button::after';
    expect(block(list)).toEqual({
      ...layer,
      'inset-block': '0',
      'inset-inline': '8px 10px',
      'border-radius': 'var(--calendar-card-event-border-radius)',
    });
    expect(block(lanes)).toEqual({
      ...layer,
      'inset-block':
        'calc(-1 * var(--calendar-card-day-wash-above)) calc(-1 * var(--calendar-card-day-wash-below))',
      'inset-inline': '8px calc(-0.5 * (var(--calendar-card-lane-gap) - 1px))',
    });
    // A header's layer stays in the header's own stacking: its date's box stands over it at
    // z-index 2, and an isolated header rasterized unsteadily in Chromium.
    const headerLayer = Object.fromEntries(
      Object.entries(layer).filter(([key]) => key !== 'z-index'),
    );
    expect(block(header)).toEqual({
      ...headerLayer,
      inset: '0 0 calc(var(--calendar-card-column-header-gap, 8px) / 2)',
      'border-radius': 'var(--calendar-card-event-border-radius)',
    });
    expect(block('.grid-day-header > .column-day-header.day-add-button::after')).toEqual({
      inset: '0',
      'border-end-start-radius': '0',
      'border-end-end-radius': '0',
    });
    // The lanes' bounds need :has() to find the band's end and its week row; without it the
    // header keeps the tile above, inside its own box.
    const HAS = '@supports selector(:has(a))';
    expect(
      block('.column-grid.with-lanes > .day-column .column-day-header.day-add-button::after'),
    ).toEqual({});
    expect(
      block('.column-grid.with-lanes > .day-column .column-day-header.day-add-button::after', [
        HAS,
      ]),
    ).toEqual({
      'inset-block': 'calc(-1 * (var(--calendar-card-lane-band-pad-top) + 1px)) 0',
      'inset-inline': 'calc(-0.5 * (var(--calendar-card-column-gap) - 1px))',
      'border-radius': '0',
    });
    expect(
      block(
        '.column-grid.with-lanes > .day-column:not(:has(~ .day-column)) .column-day-header.day-add-button::after',
        [HAS],
      ),
    ).toEqual({
      'inset-inline-end': '0',
      'border-start-end-radius': 'var(--calendar-card-lane-band-radius)',
    });
    expect(
      block(
        '.column-grid.with-lanes:has(> .column-week-number) > .day-column .column-day-header.day-add-button::after',
        [HAS],
      ),
    ).toEqual({ 'inset-block-start': '-2px', 'border-start-end-radius': '0' });
    // Each layer's owner isolates it, so -1 stays behind the day's content and over its ground.
    for (const owner of [
      '.day-table td.date-column:has(.day-add-button)',
      '.lane-matrix > .lane-day > .date-column:has(.day-add-button)',
    ])
      expect(block(owner).isolation, owner).toBe('isolate');
    expect(block('.column-day-header.day-add-button').isolation).toBeUndefined();
    expect(block('.column-date-content')['z-index']).toBe('2');
    // A rule under a header stands over the wash, as the lines between lanes do.
    expect(block('.column-day-header.day-add-button ~ .column-header-separator')).toEqual({
      position: 'relative',
    });
  });

  it('bounds a lane day by the rules around it, as far as each rule keeps from a day', () => {
    const spacing = 'var(--calendar-card-day-spacing)';
    const times = (n: number) => (n === 1 ? spacing : `calc(${n} * ${spacing})`);
    const { WEEK, MONTH } = Constants.UI.SEPARATOR_SPACING;
    const bound = (selector: string) => {
      const b = block(selector);
      return [b['--calendar-card-day-wash-above'], b['--calendar-card-day-wash-below']];
    };
    // A day's rule keeps no room above it, the day's own spacing being under the day, and
    // day_spacing below it; a week's and a month's rule keep their share on both sides.
    expect(bound('.lane-matrix > .lane-day')).toEqual(['0px', spacing]);
    expect(bound('.lane-matrix > :is(.separator, .week-separator) + .lane-day')).toEqual([
      times(WEEK),
      undefined,
    ]);
    expect(bound('.lane-matrix > .month-separator + .lane-day')).toEqual([times(MONTH), undefined]);
    expect(bound('.lane-matrix > .lane-day:has(+ .week-separator)')).toEqual([
      undefined,
      times(1 + WEEK),
    ]);
    expect(bound('.lane-matrix > .lane-day:has(+ .month-separator)')).toEqual([
      undefined,
      times(1 + MONTH),
    ]);
    // With no rule between two days, each takes half the room between them.
    expect(bound('.lane-matrix > .lane-day + .lane-day')).toEqual([times(0.5), undefined]);
    expect(bound('.lane-matrix > .lane-day:has(+ .lane-day)')).toEqual([undefined, times(0.5)]);
  });

  it('washes a date while the lanes scroll, on its own ground, and leaves the ground at rest', () => {
    const scrolls = ALL.filter((d) =>
      d.selectors.some(
        (s) =>
          s.startsWith('.lane-matrix-scrolls > .lane-day') &&
          s.includes('.date-column:has(.day-add-button)'),
      ),
    );
    // Hovered or pressed only: a scrolling date's ground is never touched at rest.
    expect(
      scrolls.flatMap((d) => d.selectors).filter((s) => !/:hover::|\[data-add-pressed\]/.test(s)),
    ).toEqual([]);
    const hovered =
      '.lane-matrix-scrolls > .lane-day > .date-column:has(.day-add-button):hover::after';
    const pressed =
      '.lane-matrix-scrolls > .lane-day[data-add-pressed] > .date-column:has(.day-add-button)::after';
    const strip = {
      'z-index': '-1',
      'inset-block-start': 'calc(-1 * var(--calendar-card-day-wash-above))',
      'inset-inline-start': '8px',
      'inline-size': 'auto',
      // No ground over the date or the room above it, where one is already laid: the strip's own
      // ground and line come back as layers only where the strip stood.
      'border-inline-end-color': 'transparent',
      'background-color': 'transparent',
      'background-image':
        'linear-gradient(var(--calendar-card-day-add-wash), var(--calendar-card-day-add-wash)), linear-gradient(var(--calendar-card-lane-head-rule), var(--calendar-card-lane-head-rule)), linear-gradient(var(--calendar-card-pinned-ground, transparent) 0 0)',
      'background-origin': 'border-box',
      'background-repeat': 'no-repeat',
      'background-size':
        'calc(100% - 1px) calc( 100% - var(--calendar-card-lane-date-tail, 0px) + var(--calendar-card-day-wash-below) ), 1px calc(100% - var(--calendar-card-day-wash-above)), calc(0.5 * (var(--calendar-card-lane-gap) + 1px)) calc(100% - var(--calendar-card-day-wash-above))',
      'background-position': 'left top, right bottom, right bottom',
    };
    // As many layers as places and sizes: a layer more takes the first one's, and washes the whole
    // date in the ground's color.
    const entries = (value: string) => value.split(/,(?![^(]*(?:\([^)]*\)[^(]*)*\))/).length;
    const layers = strip['background-image'].split('linear-gradient(').length - 1;
    expect([layers, entries(strip['background-position'])]).toEqual([3, 3]);
    const hoveredBlock = block(hovered, ['@media (hover: hover)']);
    expect({
      ...hoveredBlock,
      'background-size': flatCalc(hoveredBlock['background-size']),
    }).toEqual({
      ...strip,
      'background-size': flatCalc(strip['background-size']),
    });
    expect({
      ...block(pressed),
      'background-size': flatCalc(block(pressed)['background-size']),
    }).toEqual({ ...strip, 'background-size': flatCalc(strip['background-size']) });
    // The strip's own ground is exactly as wide as the strip stands at rest.
    expect(block('.lane-matrix-scrolls > .lane-day > .date-column::after')['inline-size']).toBe(
      'calc(0.5 * (var(--calendar-card-lane-gap) + 1px))',
    );
    // Right to left, the layers mirror.
    for (const rtl of [
      [
        '.lane-matrix-scrolls:dir(rtl) > .lane-day > .date-column:has(.day-add-button):hover::after',
        ['@media (hover: hover)'],
      ],
      [
        '.lane-matrix-scrolls:dir(rtl) > .lane-day[data-add-pressed] > .date-column:has(.day-add-button)::after',
        [],
      ],
    ] as const)
      expect(block(rtl[0], rtl[1])).toEqual({
        'background-position': 'right top, left bottom, left bottom',
      });
    // In forced colors no gradient is drawn, so the strip stays as it stands at rest there.
    const FORCED = '@media (forced-colors: active)';
    const atRest = {
      'inset-block-start': '0',
      'inset-inline-start': 'auto',
      'inline-size': 'calc(0.5 * (var(--calendar-card-lane-gap) + 1px))',
      'border-inline-end-color': 'var(--calendar-card-lane-head-rule)',
      'background-color': 'var(--calendar-card-pinned-ground, transparent)',
      'background-image': 'none',
    };
    expect(block(hovered, [FORCED, '@media (hover: hover)'])).toEqual(atRest);
    expect(block(pressed, [FORCED])).toEqual(atRest);
    const forced = ALL.find((d) => d.at.join() === FORCED && d.selectors.includes(pressed))!;
    expect(forced.index).toBeGreaterThan(ALL.find((d) => d.selectors.includes(pressed))!.index);
    // The tail under the date goes behind its content with the strip, which then paints over it.
    expect(
      block('.lane-matrix-scrolls > .lane-day > .date-column:has(.day-add-button):hover::before', [
        '@media (hover: hover)',
      ]),
    ).toEqual({ 'z-index': '-1' });
  });

  it('stops Month’s Day List wash short of the first row, behind the name', () => {
    expect(block('.month-day-list-header.day-add-button::before')).toMatchObject({
      inset: '0 0 3px',
      'z-index': '-1',
      'background-color': `var(${WASH}, transparent)`,
    });
  });

  it('washes a date in the day line’s heading by the card’s own rules', () => {
    // :has() reaches the button at any depth, so the to-do file restates none of the day's rules.
    expect(
      ALL.filter((d) => d.selectors.some((s) => s.startsWith('.date-column:has(> .day-add'))),
    ).toEqual([]);
    expect(
      declarations(todoStyles(css).cssText).filter((d) =>
        d.selectors.some((s) => s.includes('.day-add-button')),
      ),
    ).toEqual([]);
    // Without color-mix() the wash is named in gray, as the layer reads it.
    expect(
      ALL.filter((d) => d.property === WASH && d.at.includes(NO_MIX)).map((d) => d.value),
    ).toEqual([
      'rgba(128, 128, 128, 0.08)',
      'rgba(128, 128, 128, 0.08)',
      'rgba(128, 128, 128, 0.16)',
      // Grid's header, pressed itself where :has() is unknown.
      'rgba(128, 128, 128, 0.16)',
      'rgba(128, 128, 128, 0.08)',
      'rgba(128, 128, 128, 0.16)',
      'rgba(128, 128, 128, 0.08)',
      'rgba(128, 128, 128, 0.16)',
    ]);
  });

  it('keeps the layers where a browser without :has() still draws them', () => {
    // A browser without :has() drops a whole selector list holding one, so the header's layer,
    // which needs none, stands in a list of its own.
    const content = ALL.filter(
      (d) =>
        d.property === 'content' &&
        d.selectors.some((s) => s.endsWith('.column-day-header.day-add-button::after')) &&
        d.at.length === 0,
    );
    expect(content.map((d) => d.selectors)).toEqual([['.column-day-header.day-add-button::after']]);
    // So does the header's hover: a browser with color-mix() but no :has() (Firefox before 121)
    // would drop it beside the date's, and with it the only hover a header there has.
    const hovers = ALL.filter(
      (d) => d.property === WASH && d.selectors.includes('.column-day-header.day-add-button:hover'),
    );
    expect(hovers.length).toBeGreaterThan(0);
    expect(hovers.filter((d) => d.selectors.some((sel) => sel.includes(':has(')))).toEqual([]);
    // And a pressed date washes its whole cell there, as it did before the layer: a lane date as
    // an image, over the opaque ground a scrolling lane date sets later at the same weight, which a
    // color would lose to; and Grid's header, which keeps its own layer there, is pressed itself.
    const fallback = ALL.filter((d) => d.at.includes('@supports not selector(:has(a))'));
    expect(fallback.map((d) => [d.selectors, d.property, d.value])).toEqual([
      [['.day-table[data-add-pressed] td.date-column'], 'background-color', `var(${WASH})`],
      [
        ['.lane-day[data-add-pressed] > .date-column'],
        'background-image',
        `linear-gradient( var(${WASH}), var(${WASH}) )`,
      ],
      [
        ['.grid-day-header[data-add-pressed] > .column-day-header'],
        WASH,
        'var(--calendar-card-wash-pressed)',
      ],
      [
        ['.grid-day-header[data-add-pressed] > .column-day-header'],
        WASH,
        'rgba(128, 128, 128, 0.16)',
      ],
    ]);
    // The scrolling lane date's ground is a color, so the image lies over it whatever its order.
    expect(block('.lane-matrix-scrolls > .lane-day > .date-column')['background-color']).toBe(
      'var(--calendar-card-pinned-ground, transparent)',
    );
    expect(block('.lane-matrix-scrolls > .lane-day > .date-column')['background-image']).toBe(
      undefined,
    );
  });

  it('stands Grid’s wash on the line under the dates, from the day’s column box', () => {
    const HAS = '@supports selector(:has(a))';
    const box = '.grid-day-header:has(> .column-day-header.day-add-button)';
    expect(block(box, [HAS])).toEqual({ position: 'relative' });
    expect(block(`${box}::before`, [HAS])).toEqual({
      content: "''",
      position: 'absolute',
      inset: '0',
      'border-start-start-radius': 'var(--calendar-card-event-border-radius)',
      'border-start-end-radius': 'var(--calendar-card-event-border-radius)',
      'background-color': `var(${WASH}, transparent)`,
      'pointer-events': 'none',
    });
    // The header's own layer gives way to it, and stays where :has() is unknown.
    expect(block('.grid-day-header > .column-day-header.day-add-button::after', [HAS])).toEqual({
      content: 'none',
      'background-color': 'transparent',
    });
    // A mouse's press outranks the hover it lands under: as specific, and later.
    const hover = ALL.find(
      (d) =>
        d.property === WASH &&
        d.selectors.includes('.grid-day-header:has(> .column-day-header.day-add-button:hover)') &&
        !d.at.includes(NO_MIX),
    )!;
    const press = ALL.find(
      (d) =>
        d.property === WASH &&
        d.selectors.includes(
          '.grid-day-header[data-add-pressed]:has(> .column-day-header.day-add-button)',
        ) &&
        !d.at.includes(NO_MIX),
    )!;
    const weight = (selector: string) =>
      (selector.match(/\.[\w-]+|\[[^\]]+\]|:(?!:|has\()[\w-]+/g) ?? []).length;
    expect(weight(press.selectors[0])).toBeGreaterThanOrEqual(weight(hover.selectors[0]));
    expect(press.index).toBeGreaterThan(hover.index);
  });

  it('bounds a lane day by a row of week numbers as renderWeekRow spaces it', () => {
    const { WEEK, MONTH } = Constants.UI.SEPARATOR_SPACING;
    const times = (n: number) => `calc(${n} * var(--calendar-card-day-spacing))`;
    const bound = (selector: string) => {
      const b = block(selector);
      return [b['--calendar-card-day-wash-above'], b['--calendar-card-day-wash-below']];
    };
    // The row keeps half its rule's spacing on either side of it.
    expect(bound('.lane-matrix > .lane-day:has(+ .week-row-table)')).toEqual([
      undefined,
      times(WEEK / 2),
    ]);
    expect(bound('.lane-matrix > .week-row-table + .lane-day')).toEqual([
      times(WEEK / 2),
      undefined,
    ]);
    expect(
      bound('.lane-matrix > .lane-day:has(+ .week-row-table .month-separator-labeled)'),
    ).toEqual([undefined, times(MONTH / 2)]);
    expect(
      bound('.lane-matrix > .week-row-table:has(.month-separator-labeled) + .lane-day'),
    ).toEqual([times(MONTH / 2), undefined]);
  });
});
