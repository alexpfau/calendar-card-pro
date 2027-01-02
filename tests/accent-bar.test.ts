/**
 * The accent bar: its own element beside every event, in every view that draws one.
 *
 * It replaced a border on the event box, which could neither have rounded ends nor sit inside
 * the event's tint. Three things are pinned here. The element is drawn exactly where an event
 * is and nowhere else, as the first child of every list, column and grid timed event and of
 * no grid banner, `+N` block or list gap row. Its color reaches it through one inline
 * property on the event element, and no event draws a border any more. And the stylesheet
 * rules that place it, read by value rather than by spot check, so a dropped declaration or a
 * reintroduced border fails here instead of moving a pixel nobody measures.
 *
 * Geometry is not something happy-dom lays out, so where the bar actually lands, and that the
 * text did not move, was measured in Chromium against the previous build when this shipped;
 * these tests pin the declarations that produced it.
 */
import { readFileSync } from 'node:fs';

import { css, render as litRender } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { stripComments } from '../rollup.config.mjs';
import { buildConfig } from './fixtures';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import * as Column from '../src/rendering/column';
import * as Grid from '../src/rendering/grid';
import * as Render from '../src/rendering/render';
import * as Styles from '../src/rendering/styles';
import { todoStyles } from '../src/todos/styles';
import * as EventUtils from '../src/utils/events';

// Wednesday 17 June 2026, 08:00 UTC; the unit project runs under TZ=UTC.
const NOW = new Date('2026-06-17T08:00:00.000Z');

function timed(
  date: string,
  from: string,
  to: string,
  summary: string,
  entity = 'calendar.anna',
): Types.CalendarEventData {
  return {
    summary,
    start: { dateTime: `${date}T${from}:00.000Z` },
    end: { dateTime: `${date}T${to}:00.000Z` },
    _entityId: entity,
  };
}

function allDay(from: string, to: string, summary: string): Types.CalendarEventData {
  return { summary, start: { date: from }, end: { date: to }, _entityId: 'calendar.ben' };
}

/**
 * One fixture for all three views, chosen so every kind of grid node is drawn: a block raised
 * over a longer one, blocks clipped at both ends of the visible hours, more simultaneous
 * events than fit (the `+N` block), and an all-day banner. List and column draw the same
 * events as rows, plus an empty day and, with a gap, the gap rows.
 */
const EVENTS: Types.CalendarEventData[] = [
  timed('2026-06-17', '09:00', '12:00', 'Workshop'),
  timed('2026-06-17', '10:00', '11:00', 'Interview', 'calendar.ben'),
  timed('2026-06-17', '05:00', '09:00', 'Early shift'),
  timed('2026-06-17', '19:00', '23:00', 'Late shift', 'calendar.ben'),
  ...['A', 'B', 'C', 'D', 'E'].map((name) => timed('2026-06-18', '14:00', '15:00', `Talk ${name}`)),
  allDay('2026-06-17', '2026-06-19', 'Holiday'),
];

const BASE: Partial<Types.Config> = {
  days_to_show: 3,
  show_empty_days: true,
  entities: [
    { entity: 'calendar.anna', accent_color: '#e91e63' },
    { entity: 'calendar.ben', accent_color: '#1e88e5' },
  ],
  time_grid: { start_time: '08:00', end_time: '20:00' },
} as Partial<Types.Config>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

function render(
  view: Types.EffectiveView,
  overrides: Partial<Types.Config> = {},
  eventsTappable = false,
): HTMLElement {
  // Month draws the six weeks from Monday, June 1, as the card hands them to it.
  const rowsStart = new Date(2026, 5, 1);
  const month = view === 'month' ? { start_date: '2026-06-01', days_to_show: 42 } : {};
  const config = buildConfig({ view, ...BASE, ...overrides, ...month });
  const effective = ViewConfig.resolveEffectiveConfig(config, view);
  const days = EventUtils.groupEventsByDay(EVENTS, config, false, 'en', view);
  const container = document.createElement('div');

  litRender(
    view === 'grid'
      ? Grid.renderGridGroupedEvents(days, effective, 'en', undefined, null, NOW)
      : view === 'column'
        ? Column.renderColumnGroupedEvents(days, effective, 'en', undefined, null, eventsTappable)
        : view === 'month'
          ? Render.renderMonthGroupedEvents(days, rowsStart, effective, 'en', 4, null)
          : Render.renderGroupedEvents(days, effective, 'en', undefined, null, eventsTappable),
    container,
  );

  return container;
}

/**
 * The nodes in each view that are an event with an accent, and so must draw a bar. A month's
 * bars are Grid's banners, which draw none.
 */
const EVENT_SELECTOR: Record<Types.BlockView, string> = {
  list: 'td.event',
  column: '.column-events > .event',
  grid: '.grid-event:not(.grid-event-overflow)',
  month: '.month-line',
};

describe('the element', () => {
  it.each(['list', 'column', 'grid', 'month'] as const)(
    'is the first child of every %s event, once',
    (view) => {
      const container = render(view, { event_gap: '6px' });
      const events = [...container.querySelectorAll(EVENT_SELECTOR[view])];

      expect(events.length, `no events drawn in ${view}`).toBeGreaterThan(2);
      for (const event of events) {
        expect(event.firstElementChild?.className).toBe('event-accent-bar');
        expect(event.querySelectorAll('.event-accent-bar')).toHaveLength(1);
        // Empty: everything about it is the stylesheet's, its color the event element's.
        expect(event.firstElementChild?.childNodes).toHaveLength(0);
        expect(event.firstElementChild?.hasAttribute('style')).toBe(false);
      }
      // Nothing else carries one: every bar in the view belongs to one of those events.
      expect(container.querySelectorAll('.event-accent-bar')).toHaveLength(events.length);
    },
  );

  it('is drawn on an empty day too, as the stripe was', () => {
    for (const view of ['list', 'column'] as const) {
      const empty = [...render(view).querySelectorAll(EVENT_SELECTOR[view])].filter((event) =>
        event.querySelector('.empty-day-title'),
      );

      expect(empty.length, `no empty day drawn in ${view}`).toBeGreaterThan(0);
      for (const event of empty) {
        expect(event.firstElementChild?.className).toBe('event-accent-bar');
      }
    }
  });

  it('is not drawn on a grid banner, the +N block, a backdrop, or a list gap row', () => {
    const grid = render('grid');
    // Each of these must exist for its absence of a bar to mean anything.
    for (const selector of [
      '.grid-banner',
      '.grid-event-overflow',
      '.grid-event-backdrop',
      '.grid-event-raised',
      '.grid-event.clipped-top',
      '.grid-event.clipped-bottom',
    ]) {
      expect(grid.querySelector(selector), `fixture draws no ${selector}`).not.toBeNull();
    }
    for (const selector of ['.grid-banner', '.grid-event-overflow', '.grid-event-backdrop']) {
      for (const node of grid.querySelectorAll(selector)) {
        expect(node.querySelector('.event-accent-bar')).toBeNull();
        expect(node.getAttribute('style') ?? '').not.toContain('accent-bar-color');
      }
    }

    const list = render('list', { event_gap: '6px' });
    expect(list.querySelectorAll('.event-gap-row').length).toBeGreaterThan(0);
    expect(list.querySelector('.event-gap-row .event-accent-bar')).toBeNull();
  });

  it('sits beside the list tap target rather than inside it', () => {
    // The button carries the tap target, so the bar is a sibling of it, and the stylesheet
    // makes it ignore the pointer (pinned below) so a tap on it reaches the button's hit area.
    const cells = render('list', {}, true).querySelectorAll('td.event-tappable');

    expect(cells.length).toBeGreaterThan(0);
    for (const cell of cells) {
      expect([...cell.children].map((child) => child.className.split(' ')[0])).toEqual([
        'event-accent-bar',
        'event-button',
      ]);
    }
  });
});

describe('its color', () => {
  it.each(['list', 'column', 'grid'] as const)(
    'reaches every %s bar through one inline property, and no event draws a border',
    (view) => {
      const container = render(view);
      const colors = [...container.querySelectorAll(EVENT_SELECTOR[view])]
        .filter((event) => !event.querySelector('.empty-day-title'))
        .map((event) => {
          const style = event.getAttribute('style') ?? '';
          expect(style).not.toMatch(/border/i);
          return /--calendar-card-event-accent-bar-color:\s*([^;]+)/.exec(style)?.[1].trim();
        });

      // Both calendars' colors arrive, each on its own events.
      expect(new Set(colors)).toEqual(new Set(['#e91e63', '#1e88e5']));
    },
  );

  it('is written by no renderer as a border any more', () => {
    // A reconciliation against the source rather than one more rendered case: a border
    // reintroduced on any branch of any event renderer fails here whatever the fixture draws.
    const read = (file: string) => readFileSync(`${process.cwd()}/src/rendering/${file}`, 'utf8');
    for (const file of ['render.ts', 'column.ts', 'grid.ts', 'leaves.ts']) {
      expect(read(file), file).not.toMatch(/border-inline-start|borderInlineStart/);
    }
  });
});

describe('the stylesheet', () => {
  const rules = stripComments(Styles.cardStyles.cssText);

  /** Collapse whitespace, including inside parentheses, so values compare as written. */
  const norm = (value: string) =>
    value.replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim();

  /**
   * Every innermost rule, with its declarations as an ordered list of [property, value].
   * Innermost so the rules inside `@supports` and `@container` blocks are read too.
   */
  const rulesOf = (sheet: string) =>
    [...sheet.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, prelude, body]) => ({
      selector: norm(prelude),
      declarations: body
        .split(';')
        .map((part) => part.trim())
        .filter(Boolean)
        .map((part) => {
          const colon = part.indexOf(':');
          return [part.slice(0, colon).trim(), norm(part.slice(colon + 1))] as [string, string];
        }),
    }));
  const innermost = rulesOf(rules);

  const CORNERS = [
    'border-start-start-radius',
    'border-start-end-radius',
    'border-end-start-radius',
    'border-end-end-radius',
  ];

  /**
   * A bar radius as px, with the tint's inset property set to `inset` or left to its fallback.
   * Reads only the forms the bar rules write: a length, `var()` of the inset, and `calc()` of a
   * product or `min()` over those; anything else throws, so a new form cannot pass unread.
   */
  function resolveLength(value: string, inset: string | undefined): string {
    const read = (text: string): number => {
      const expression = text.trim();
      const length = /^(-?[\d.]+)(px)?$/.exec(expression);
      if (length) return Number(length[1]);
      const variable = /^var\(--calendar-card-event-accent-bar-inset, ([^)]+)\)$/.exec(expression);
      if (variable) return read(inset ?? variable[1]);
      const product = /^calc\((.+) \* ([\d.]+)\)$/.exec(expression);
      if (product) return read(product[1]) * Number(product[2]);
      const least = /^min\((.+), ([^,]+)\)$/.exec(expression);
      if (least) return Math.min(read(least[1]), read(least[2]));
      throw new Error(`unread radius: ${expression}`);
    };
    return `${read(value)}px`;
  }

  /** The declarations of the one rule whose selector list is exactly `selector`. */
  function declarations(selector: string): Record<string, string> {
    const matches = innermost.filter((rule) => rule.selector === selector);
    expect(matches, `rules for ${selector}`).toHaveLength(1);
    return Object.fromEntries(matches[0].declarations);
  }

  it('places and paints the bar exactly so', () => {
    expect(declarations('.event-accent-bar')).toEqual({
      '--calendar-card-event-accent-bar-corner-inset':
        'max(var(--calendar-card-event-accent-bar-inset, 2px), calc(var(--calendar-card-event-accent-side-radius, 0px) - 4px))',
      position: 'absolute',
      'inset-inline-start': 'var(--calendar-card-event-accent-bar-inset, 0px)',
      // Where two events touch: 4px apart when tinted, joined when not, the upper bar
      // reaching 1px into the lower event so the join has no lighter row.
      'inset-block-start': 'var(--calendar-card-event-accent-bar-inset, 0px)',
      'inset-block-end': 'var(--calendar-card-event-accent-bar-inset, -1px)',
      width: '0',
      // A border, not a background: forced colors and a printout without backgrounds both
      // drop a background and keep a border.
      'border-inline-start':
        'var(--calendar-card-line-width-vertical) solid var(--calendar-card-event-accent-bar-color)',
      // Round where it is inset, square where it joins its neighbor, so the line has no notch:
      // 999px, the radius every other round end takes, so no corner outweighs another.
      'border-radius': 'calc(min(var(--calendar-card-event-accent-bar-inset, 0px), 1px) * 999)',
      // No z-index: a positive one would show through a raised grid block drawn over it.
      'pointer-events': 'none',
    });
  });

  it('rounds a bar end, clear of a rounded corner, only where the block has one', () => {
    // The day's two ends, and both ends of every event once a gap separates them. Untinted
    // the corner inset is 2px; tinted it is 4px, or more under a rounded theme.
    const CORNER = 'var(--calendar-card-event-accent-bar-corner-inset)';

    expect(declarations('.event-first > .event-accent-bar')).toEqual({
      'inset-block-start': CORNER,
      'border-start-start-radius': '999px',
      'border-start-end-radius': '999px',
    });
    expect(declarations('.event-last > .event-accent-bar')).toEqual({
      'inset-block-end': CORNER,
      'border-end-start-radius': '999px',
      'border-end-end-radius': '999px',
    });
    expect(declarations('.with-event-gap .event > .event-accent-bar')).toEqual({
      'inset-block': CORNER,
      'border-radius': '999px',
    });
  });

  it('gives every rounded corner of a list or column bar one radius, so no end draws square', () => {
    // Where two curves of a box would overlap, the browser shrinks all four radii by the one
    // factor the largest pair needs, and a bar is narrow enough that every pair overlaps. So a
    // bar whose corners differ draws its smaller ones square: the tinted day's first and last
    // bars did, at 3,996px against 999px (backlog item 540). Every rule that sets a radius on a
    // list or column bar is reconciled here, in both sheets, and each combination of the
    // classes that select them is resolved, tinted and not.
    const radiusRules = [...innermost, ...rulesOf(stripComments(todoStyles(css).cssText))].filter(
      (rule) =>
        rule.selector.includes('.event-accent-bar') &&
        !/grid-|month-line|summary-snippet/.test(rule.selector) &&
        // A custom property ending in radius sets no corner; the Day List's bar reads one (752).
        rule.declarations.some(
          ([property]) => property.endsWith('radius') && !property.startsWith('--'),
        ),
    );
    expect(radiusRules.map((rule) => rule.selector)).toEqual([
      '.event-accent-bar',
      '.event-first > .event-accent-bar',
      '.event-last > .event-accent-bar',
      '.with-event-gap .event > .event-accent-bar',
    ]);
    // In that order the later rule wins wherever two set one corner: the gap rule is the most
    // specific, and the first and last rules set opposite ends.
    const [base, first, last, gapped] = radiusRules;

    for (const inset of [undefined, '4px']) {
      for (const picked of [[], [first], [last], [first, last], [gapped], [first, last, gapped]]) {
        const corners: Record<string, string> = {};
        for (const rule of [base, ...picked]) {
          for (const [property, value] of rule.declarations) {
            if (property === 'border-radius') {
              for (const corner of CORNERS) corners[corner] = resolveLength(value, inset);
            } else if (CORNERS.includes(property)) corners[property] = resolveLength(value, inset);
          }
        }
        const rounded = new Set(Object.values(corners).filter((length) => parseFloat(length) > 0));
        expect(
          rounded.size,
          `inset ${inset ?? 'unset'}, ${picked.map((rule) => rule.selector).join(' + ') || 'base'}: ${JSON.stringify(corners)}`,
        ).toBeLessThanOrEqual(1);
      }
    }
  });

  it('writes the radius in a form the test renderer keeps', () => {
    // happy-dom drops a value that starts with min(), so a bar radius written that way would
    // vanish from every stylesheet the suite records, and the zero-impact records would pin a
    // card without it.
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(Styles.cardStyles.cssText);
    const bar = [...sheet.cssRules].find(
      (rule): rule is CSSStyleRule =>
        rule instanceof CSSStyleRule && rule.selectorText === '.event-accent-bar',
    );
    expect(bar?.style.getPropertyValue('border-radius')).toBe(
      'calc(min(var(--calendar-card-event-accent-bar-inset, 0px), 1px) * 999)',
    );
  });

  it('insets a grid bar 3px whatever the tint, and runs it square to a clipped edge', () => {
    // Round at both ends whatever the tint: grid blocks never join, so the touching-end rule
    // the list and column bars follow must not reach them.
    expect(declarations('.grid-event > .event-accent-bar')).toEqual({
      'inset-inline-start': '3px',
      'inset-block': '3px',
      'border-radius': '999px',
    });
    expect(declarations('.grid-event.clipped-top > .event-accent-bar')).toEqual({
      'inset-block-start': '0',
      'border-start-start-radius': '0',
      'border-start-end-radius': '0',
    });
    expect(declarations('.grid-event.clipped-bottom > .event-accent-bar')).toEqual({
      'inset-block-end': '0',
      'border-end-start-radius': '0',
      'border-end-end-radius': '0',
    });
  });

  it("stops a clipped grid bar at the focus ring's inner edge while the block has focus", () => {
    // The ring is the block's own outline, which paints under the bar. At a clipped edge the
    // bar runs to the edge and crossed the ring there; with focus it stops where the ring
    // ends instead. Tied to the ring's own width so the two cannot drift apart.
    const ring = declarations('.event-interactive:focus-visible');
    const width = ring.outline.split(' ')[0];

    expect(ring['outline-offset']).toBe(`-${width}`);
    expect(
      declarations('.grid-event.clipped-top.event-interactive:focus-visible > .event-accent-bar'),
    ).toEqual({ 'inset-block-start': width });
    expect(
      declarations(
        '.grid-event.clipped-bottom.event-interactive:focus-visible > .event-accent-bar',
      ),
    ).toEqual({ 'inset-block-end': width });
  });

  it('positions the list cell and the column event for the bar, and nothing else', () => {
    // Scoped: on .event it would also position grid banners and the +N block, and change
    // the order they paint in.
    expect(declarations('td.event, .column-events > .event')).toEqual({ position: 'relative' });
    expect(
      innermost.some(
        (rule) =>
          rule.selector === '.event' &&
          rule.declarations.some(([property]) => property === 'position'),
      ),
    ).toBe(false);
  });

  it('reads the bar width in exactly six places: the bar and the five text starts', () => {
    // A reconciliation of every declaration that reads the width, so a border put back on
    // an event, or a geometry that forgets the bar's room, fails here rather than in a
    // screenshot. The list text starts 12px past the bar's room, as it did past the border,
    // and so does the "+N more" of a month's day list, under its rows' titles; the grid text 6px
    // past it, the bar's 3px inset and 3px clear of it; and a month line's and its "+N more"
    // 5px past it, the bar's 0.5px inset and 4.5px clear of it, from one property on the month.
    // The rule into a date that goes on, in List's columns, is only drawn as thick as the bar.
    const readers = innermost.flatMap((rule) =>
      rule.declarations
        .filter(([property]) => property !== '--again-width')
        .filter(([, value]) => value.includes('--calendar-card-line-width-vertical'))
        .map(([property, value]) => `${rule.selector} { ${property}: ${value} }`),
    );

    expect(readers).toEqual([
      '.event { padding-inline-start: calc(12px + var(--calendar-card-line-width-vertical)) }',
      '.event-accent-bar { border-inline-start: var(--calendar-card-line-width-vertical) solid var(--calendar-card-event-accent-bar-color) }',
      '.grid-event, .grid-event-backdrop { --calendar-card-grid-text-start: calc(6px + var(--calendar-card-line-width-vertical)) }',
      '.month-container { --calendar-card-month-text-start: calc(5px + var(--calendar-card-line-width-vertical)) }',
      '.month-day-list-more { padding-inline: calc(12px + var(--calendar-card-line-width-vertical)) 12px }',
      '.summary-line > .summary-snippet { padding-inline: calc(var(--calendar-card-line-width-vertical) + 6px) 3px }',
    ]);
  });

  it('starts grid text, compact text and continuation marks at the same place', () => {
    const START = 'var(--calendar-card-grid-text-start)';

    expect(declarations('.grid-event, .grid-event-backdrop')['padding-inline-start']).toBe(START);
    expect(
      declarations('.grid-event.clipped-top::before, .grid-event.clipped-bottom::after')[
        'inset-inline'
      ],
    ).toBe(`${START} 4px`);
    const compact = innermost.filter(
      (rule) =>
        rule.selector.endsWith('.grid-event-disclosure') &&
        rule.selector.startsWith('.grid-event:is(') &&
        rule.declarations.some(([property]) => property === 'inset-inline'),
    );
    expect(compact).toHaveLength(1);
    expect(Object.fromEntries(compact[0].declarations)['inset-inline']).toBe(`${START} 4px`);
  });

  it('reads the bar color in exactly five places: the bar, two outlines in Grid and the washes', () => {
    const readers = innermost.flatMap((rule) =>
      rule.declarations
        .filter(([, value]) => value.includes('--calendar-card-event-accent-bar-color'))
        .map(([property]) => `${rule.selector} { ${property} }`),
    );

    expect(readers).toEqual([
      '.event-interactive { --calendar-card-state-color }',
      '.event-accent-bar { border-inline-start }',
      // An untinted List event's wash, the cell's layer before its edge (backlog item 870).
      '.calendar-card-pro:not(.events-tinted) .day-table td.event-tappable:not(.todo-cell)::after { --calendar-card-state-color }',
      '.grid-event-raised > .grid-event-accessible::before { border }',
      // What a press in Grid holds, ringed in its own color (backlog item 1161).
      '.grid-new-event[data-lifted] > .grid-event { --calendar-card-state-color }',
    ]);
  });

  it("draws a column event's focus ring after its bar, as list view does", () => {
    // An outline paints under the element's positioned children, and an untinted bar sits
    // flush on the edge the ring runs along, so the ring moves to a pseudo-element that comes
    // after the bar.
    expect(declarations('.column-events > .event-interactive:focus-visible')).toEqual({
      outline: 'none',
    });
    expect(declarations('.column-events > .event-interactive:focus-visible::after')).toEqual({
      content: "''",
      position: 'absolute',
      inset: '0',
      'border-radius': 'inherit',
      outline: '2px solid var(--calendar-card-focus-ring-color)',
      'outline-offset': '-2px',
      'pointer-events': 'none',
    });
  });

  it('keeps the list tap target over the whole cell, the bar included', () => {
    // The button's pseudo-elements used to reach back over the border; with no border the
    // cell's padding box is the whole cell, so they no longer need to.
    expect(declarations('.event-button::before, .event-button::after')).toEqual({
      content: "''",
      position: 'absolute',
      inset: '0',
    });
  });

  it('centers the text on the bar in a row that is a tap target, too', () => {
    // The rules that move 0.13em of the title's top padding below its rows, so the ink sits
    // on the bar's center (the note above them in styles.ts). List view puts a tap target's
    // content in a button inside the cell, and the rules, written as the cell's child, missed
    // it: every list row with an event action sat 1.82px low, the cell just as tall. Read from
    // the stylesheet and matched against what each view draws, so a wrapper added later fails
    // here. Only rows with detail rows are checked: a title alone is centered without the rules,
    // and happy-dom also matches `:has(> .time-location > *)` on an empty .time-location.
    const selectorsDeclaring = (property: string, value?: string) =>
      innermost
        .filter((rule) =>
          rule.declarations.some(([p, v]) => p === property && (!value || v.includes(value))),
        )
        .flatMap((rule) => rule.selector.split(',').map((selector) => selector.trim()));
    const shift = selectorsDeclaring('--calendar-card-event-ink-shift');
    const padding = selectorsDeclaring('padding-top', 'var(--calendar-card-event-ink-shift)');
    expect(shift.length).toBeGreaterThan(0);
    expect(padding.length).toBeGreaterThan(0);

    for (const view of ['list', 'column'] as const) {
      for (const tappable of [false, true]) {
        const label = `${view}, ${tappable ? 'a tap target' : 'no event action'}`;
        const container = render(view, {}, tappable);
        if (view === 'list') {
          expect(container.querySelectorAll('.event-button').length > 0, label).toBe(tappable);
        }
        const contents = [...container.querySelectorAll<HTMLElement>('.event-content')].filter(
          (content) => content.querySelector(':scope > .time-location > *'),
        );

        expect(contents.length, `${label}: no row with detail rows`).toBeGreaterThan(2);
        for (const content of contents) {
          const summary = content.querySelector(':scope > .summary-row > .summary');
          expect(
            shift.some((selector) => content.matches(selector)),
            label,
          ).toBe(true);
          expect(
            padding.some((selector) => summary?.matches(selector)),
            label,
          ).toBe(true);
        }
      }
    }
  });
});

describe('the bar width', () => {
  it('passes a width that is not in px through unparsed', () => {
    // The bar width, the list text start and the grid text start all read the property in
    // the stylesheet, where an em resolves against the event's own font as the border's did.
    expect(
      Styles.generateCustomPropertiesObject(buildConfig({ vertical_line_width: '0.3em' }))[
        '--calendar-card-line-width-vertical'
      ],
    ).toBe('0.3em');
  });

  it.each([
    ['thin', '1px'],
    ['medium', '3px'],
    ['thick', '5px'],
    ['THICK ', '5px'],
    ['none', '0px'],
    ['0', '0px'],
    ['3', '3px'],
    ['2 px', '2px'],
    ['0.2em', '0.2em'],
    ['calc(1px + 0.1em)', 'calc(1px + 0.1em)'],
  ])('reads %j as %j', (written, read) => {
    // The width sits inside the calc() that places the text, where a keyword cannot be added
    // and a typo takes the whole declaration with it, so it is rewritten when it is read.
    expect(Config.coercePixelLength('vertical_line_width', written)).toBe(read);
  });

  it.each(['2 pz', 'wide', '-1px', '50%', 'auto'])(
    'folds the unusable %j to the shipped 2px, and says so',
    (written) => {
      expect(Config.coercePixelLength('vertical_line_width', written)).toBe('2px');
      expect(Config.foldsToDefault('vertical_line_width', written)).toBe(true);
    },
  );

  it('folds a view override the same way', () => {
    const config = buildConfig({ column: { vertical_line_width: 'thick' } } as never);
    expect(ViewConfig.resolveEffectiveConfig(config, 'column').vertical_line_width).toBe('5px');
    expect(ViewConfig.resolveEffectiveConfig(config, 'list').vertical_line_width).toBe('2px');
  });
});
