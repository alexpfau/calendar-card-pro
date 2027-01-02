import { css } from 'lit';
import { describe, expect, it } from 'vitest';

import { buildConfig } from './fixtures';
import { declarations } from './helpers/css-declarations';
import { atUsualSize } from './helpers/text-em';
import * as Config from '../src/config/config';
import * as Constants from '../src/config/constants';
import { TIME_GRID_DEFAULT_OVERRIDES } from '../src/config/view';
import { cardStyles, darkStrengths, generateCustomPropertiesObject } from '../src/rendering/styles';
import { EVENT_WASH_HOVER, WASHED_INK } from '../src/rendering/styles/wash';
import { todoStyles } from '../src/todos/styles';
import {
  PINNED_HEAD_HEIGHT_PROPERTY,
  PINNED_WEEK_ROW_HEIGHT_PROPERTY,
} from '../src/utils/head-pin';
import * as Helpers from '../src/utils/helpers';
import { datesStyles } from '../src/year/dates-styles';

/**
 * The stylesheet gate.
 *
 * Nothing in this suite read `styles.ts` before this file existed, and the
 * consequences were not theoretical -- three layout regressions shipped green
 * and were caught only by deploying to a real Home Assistant and measuring card
 * heights by hand:
 *
 * 1. Three per-field clamp rules were given `display: -webkit-box`
 *    unconditionally. Two were harmless, because their parents are flex
 *    containers and a flex item is blockified already. The third was
 *    `.event-title`, whose parent `.summary` is a flex *item* and not a flex
 *    *container* -- so that one silently retightened every event row from 386px
 *    to 372px.
 * 2. The same trap resurfaced while adding the hanging indent, where the obvious
 *    implementation is to make `.summary` a flex or grid container.
 * 3. `.event-title` was declared in two separate blocks, so which value won
 *    depended on source order rather than on intent.
 *
 * `list-dom.test.ts` cannot see any of this: it serializes **DOM**, and a
 * stylesheet change moves no attribute. `max-lines.test.ts` asserts the *values*
 * of custom properties, which is a different question from what the stylesheet
 * does with them.
 *
 * ## Why this reads text rather than parsed CSSOM rules
 *
 * The first version of this file parsed `cssText` into a real stylesheet and
 * asserted on `CSSStyleDeclaration`. That does not work here: happy-dom's value
 * parser silently drops both `display: -webkit-box` (unrecognized value) and
 * `text-indent: calc(-1 * ...)` (negative multiplier) while keeping every
 * neighboring declaration -- so the two constructs carrying all the layout risk
 * are exactly the two it cannot see. Chromium parses both correctly; the hanging
 * indent is confirmed live. The parser is wrong, not the CSS.
 *
 * Reading the source text is therefore the honest gate: it sees precisely the
 * string Lit hands to the browser.
 *
 * It deliberately pins **invariants that have broken, or that other code depends
 * on**, not the declarations themselves. A gate that fails on every color tweak
 * gets updated reflexively and stops being a gate.
 */

/**
 * The stylesheet with comments stripped, so a selector named in prose never matches. A piece lost to
 * an invalid escape is simply absent here: `tests/stylesheet-structure.test.ts` checks each on its own.
 */
const CSS = cardStyles.cssText.replace(/\/\*[\s\S]*?\*\//g, '');

/**
 * Every top-level rule as a `{ selectors, body }` pair.
 *
 * Hand-scanned rather than regex-matched because the stylesheet contains
 * `@supports` and `@keyframes` blocks, whose inner rules must not be mistaken
 * for top-level ones.
 */
function scanRules(): { selectors: string[]; body: string }[] {
  const out: { selectors: string[]; body: string }[] = [];
  let depth = 0;
  let start = 0;
  let prelude = '';
  for (let i = 0; i < CSS.length; i++) {
    const ch = CSS[i];
    if (ch === '{') {
      if (depth === 0) {
        prelude = CSS.slice(start, i).trim();
        start = i + 1;
      }
      depth++;
    } else if (ch === '}') {
      depth--;
      if (depth === 0) {
        // Skip at-rules: their prelude is not a selector list.
        if (!prelude.startsWith('@')) {
          out.push({
            // What `:is()` lists stays with its selector.
            selectors: prelude
              .split(/,(?![^()]*(?:\([^()]*\)[^()]*)*\))/)
              .map((s) => s.replace(/\s+/g, ' ').trim()),
            body: CSS.slice(start, i),
          });
        }
        start = i + 1;
      }
    }
  }
  return out;
}

const RULES = scanRules();

/** Every rule listing `selector` as one of its comma-separated parts. */
function rulesFor(selector: string) {
  return RULES.filter((r) => r.selectors.includes(selector));
}

/** The last declared value of `prop` on `selector`, or '' when never declared. */
function declared(selector: string, prop: string): string {
  const values: string[] = [];
  for (const rule of rulesFor(selector)) {
    for (const decl of rule.body.split(';')) {
      const idx = decl.indexOf(':');
      if (idx === -1) continue;
      if (decl.slice(0, idx).trim() === prop) values.push(decl.slice(idx + 1).trim());
    }
  }
  return values[values.length - 1] ?? '';
}

/**
 * Strip one enclosing `calc(...)` so a value can be nested inside another.
 *
 * CSS forbids `calc(calc(...))`, so a rule that negates another rule's `calc()` gutter
 * has to inline the inner expression rather than wrap the whole declaration. The tests
 * that pair a hanging indent with its matching negative margin compare the two through
 * this, so they assert the invariant — the pull is the exact opposite of the gutter —
 * rather than restating both numbers and letting them drift apart independently.
 */
function inner(value: string): string {
  const match = /^calc\((.*)\)$/.exec(value.trim());
  return match ? match[1] : value.trim();
}

/**
 * A calc() expression reduced to a comparable form: `calc(` becomes a bare
 * paren and all whitespace is dropped, so two spellings of the same quantity
 * compare equal.
 */
function expr(value: string): string {
  return value.replace(/calc\(/g, '(').replace(/\s+/g, '');
}

describe('card stylesheet', () => {
  it('scans into top-level rules', () => {
    // Guards the scanner itself: a brace-counting bug would quietly yield a
    // handful of enormous rules and every assertion below would pass vacuously.
    expect(RULES.length).toBeGreaterThan(90);
    expect(rulesFor('.event-title')).toHaveLength(1);
  });

  describe('calendar labels beside title text', () => {
    const labeledSummary = '.summary:not(.summary-scroll):has(> .event-title:not(:only-child))';

    it.each(['.label-icon', '.label-image'])(
      'centers title text with %s rather than leaving it on the baseline',
      (label) => {
        // Compare actual text ranges in a browser: the title's bottom padding makes its
        // element box look centered even while the text itself sits above the picture.
        expect(declared(`.summary:has(> ${label}) > .event-title`, 'vertical-align')).toBe(
          'middle',
        );
      },
    );

    it.each(['.label-icon', '.label-image'])(
      'keeps a merged prose label level with the title beside %s',
      (label) => {
        expect(declared(`.summary:has(> ${label}) > .calendar-label`, 'vertical-align')).toBe(
          'middle',
        );
      },
    );

    it.each(['.label-icon', '.label-image', '.calendar-label', '.label-emoji'])(
      'centers scrolling text, not its padded viewport, beside %s',
      (label) => {
        // Widened from the icon/picture pair to every label kind: a flex row centers
        // boxes, so the title's own bottom padding sat its glyphs one pixel above a
        // prose or emoji label's. Matched against real markup rather than by selector
        // text, so an equivalent rewrite of the rule cannot fail this for no reason.
        const reset = '.summary-scroll:has(> :not(.event-title)) > .event-title';
        expect(declared(reset, 'padding-bottom')).toBe('0');
        expect(declared('.summary-scroll', 'align-items')).toBe('center');

        const summary = document.createElement('div');
        summary.className = 'summary summary-scroll';
        summary.innerHTML = `<span class="${label.slice(1)}"></span><span class="event-title"></span>`;
        expect(summary.querySelector('.event-title')!.matches(reset)).toBe(true);
      },
    );

    it('leaves an unlabeled scrolling title on its own padding', () => {
      // Nothing sits beside it to align to, so its row height must not move.
      const summary = document.createElement('div');
      summary.className = 'summary summary-scroll';
      summary.innerHTML = '<span class="event-title"></span>';
      expect(
        summary
          .querySelector('.event-title')!
          .matches('.summary-scroll:has(> :not(.event-title)) > .event-title'),
      ).toBe(false);
    });

    it('clamps the shared labeled line without moving the title below its labels', () => {
      expect(declared('.summary', '-webkit-line-clamp')).toBe(
        'var(--calendar-card-title-max-lines)',
      );
      expect(declared(labeledSummary, 'display')).toBe('var(--calendar-card-title-display)');
      expect(declared(labeledSummary, '-webkit-box-orient')).toBe('vertical');
      expect(declared(`${labeledSummary} > .event-title`, 'display')).toBe('inline');
    });

    it('leaves unlabeled and prose-only title alignment unchanged', () => {
      expect(declared('.event-title', 'vertical-align')).toBe('');
      expect(declared('.calendar-label', 'vertical-align')).toBe('');
      expect(declared('.event-title', 'padding-bottom')).toBe('2px');
    });
  });

  describe('the blockification trap', () => {
    /*
     * `.summary` is a flex *item* of the event row and holds the label and
     * `.event-title` as inline siblings. Making it a flex or grid *container*
     * blockifies those children, which retightens every event row. This is the
     * single most repeated mistake in this stylesheet; see the file header.
     */
    it('.summary is not a flex or grid container', () => {
      expect(declared('.summary', 'display')).not.toMatch(/flex|grid/);
    });

    it('withdraws only the grid detail row the host marks as clipped', () => {
      const selector = '.grid-event-disclosure .grid-event-detail-clipped';
      expect(declared(selector, 'display')).toBe('none !important');
    });

    it('.event-title does not hardcode a display value', () => {
      // It must stay driven by --calendar-card-title-display, which resolves to
      // `inline` when title_max_lines is 0 so the clamp costs no layout change.
      expect(declared('.event-title', 'display')).toBe('var(--calendar-card-title-display)');
    });

    it.each([
      ['.location span', '.location'],
      ['.description span', '.description'],
      [
        '.time .time-actual > span:not(.time-text):not(.allday-badge):not(.now-time)',
        '.time-actual',
      ],
    ])(
      '%s may clamp with a literal -webkit-box because %s is a flex container',
      (target, parent) => {
        // The literal is only safe while the parent blockifies it anyway. If a
        // future change drops `display: flex` from the parent, this fails here
        // rather than as an unexplained few-pixel shift on a live dashboard.
        expect(declared(target, 'display')).toBe('-webkit-box');
        expect(declared(parent, 'display')).toBe('flex');
      },
    );

    it('does not hand the countdown wrapper a literal -webkit-box', () => {
      // The exception that proves the rule above, and the reason its selector carries a
      // child combinator and a :not(). `.time-text` IS a direct-child span of a flex
      // container, so it satisfies the "safe to blockify" argument -- and blockifying it
      // would still be wrong, because -webkit-box turns its two inline children into
      // stacked box-flex items. The time and the countdown would then sit on separate
      // lines always, and a configured `time_max_lines` would clip the countdown away
      // entirely. The clamp belongs on the span that holds the time and nowhere else.
      expect(declared('.time .time-actual .time-text', 'display')).toBe('');
      expect(declared('.time .time-actual .time-text', '-webkit-line-clamp')).toBe('');
    });

    it('excludes the all-day badge from the countdown clamp', () => {
      // The second exception, and unlike .time-text it was found the hard way. The badge is
      // deliberately a direct child of .time-actual -- putting it inside .time-text would
      // clamp it -- but that placement is *exactly* the shape the clamp selector describes,
      // so it matched the badge too. At four classes it also outranks the badge's own
      // one-class rule, so it won silently: the pill computed display: -webkit-box, which
      // cannot show a text-overflow ellipsis, while -webkit-line-clamp: none meant no clamp
      // ellipsis either. A pill too narrow for its label was cut off flat, mid-word, with no
      // mark that anything had been dropped -- and every gate stayed green, because the DOM
      // does not move and the custom-property values do not change.
      //
      // Assert the exclusion is present in the selector rather than the resulting computed
      // display, because there is no computed display to read here: this file reads source
      // text. Dropping the :not() reintroduces the bug in full silence otherwise.
      expect(cardStyles.cssText).toContain(
        '.time .time-actual > span:not(.time-text):not(.allday-badge):not(.now-time)',
      );
      expect(cardStyles.cssText).not.toMatch(/\.time \.time-actual > span:not\(\.time-text\)\s*\{/);
    });

    it("excludes a running event's time run from the countdown clamp", () => {
      // The third exception. A running row wraps the "Now" label, its own clock and the time
      // in one span so they flow as a sentence, and that span is a direct child of
      // .time-actual. As a -webkit-box it is a legacy flex container, which in Safari stacks
      // the three children vertically; an earlier shape lost the label's dot here in
      // Chromium while the DOM, the snapshots and every declared value stayed the same.
      expect(cardStyles.cssText).toContain(
        '.time .time-actual > span:not(.time-text):not(.allday-badge):not(.now-time)',
      );
      expect(declared('.time .now-indicator', 'display')).toBe('inline-flex');
    });

    it('reads the now color from now_color, with its default only as a fallback', () => {
      // now_color arrives as a custom property from the config; a value declared on :host
      // would shadow nothing today, but would beat any ancestor's value if the card ever
      // stopped emitting one, so the default lives in each read's fallback instead.
      expect(declared(':host', '--calendar-card-now-color')).toBe('');
      const reads = cardStyles.cssText.match(/var\(--calendar-card-now-color[^)]*\)/g) ?? [];
      expect(reads.length).toBeGreaterThan(0);
      expect(new Set(reads)).toEqual(new Set(['var(--calendar-card-now-color, #34d399)']));
    });

    it("draws the label's separator instead of typing it", () => {
      // A typed "·" brings the font's side bearings with it, a different amount on each side,
      // which is why the space before and after it measured unequal on a live card. Drawn,
      // it has none, and the margin after it accounts for the time's first digit.
      expect(declared('.time .now-indicator::after', 'content')).toBe("''");
      expect(declared('.time .now-indicator::after', 'width')).toBe('0.2em');
      expect(declared('.time .now-indicator::before', 'content')).toBe('');
      expect(declared('.time .now-indicator', 'align-items')).toBe('baseline');
      expect(declared('.time .now-indicator', 'margin-inline-end')).toBe(
        'calc(var(--calendar-card-now-gap) - 0.0675em)',
      );
    });

    it("sets a running row's label and time on the baseline, so it centers on its clock", () => {
      // `.time span` aligns every span in the row to the middle. On an ordinary row that is
      // inert, because the time's span is the flex item itself; inside .now-time the label
      // and the time are inline content, so middle lifted them off the baseline, grew the
      // line box and sat the run below the clock icon. Measured on a harness card in
      // Chromium and WebKit: with this rule the run centers on the icon exactly as an
      // ordinary row's time does, and without it it does not.
      expect(declared('.time span', 'vertical-align')).toBe('middle');
      expect(declared('.time .now-time > span', 'vertical-align')).toBe('baseline');
    });

    it('centers the text block on the accent bar by its ink, in list and column view', () => {
      // The box was centered and the ink was not: the title's padding, half-leading and the
      // room above its capitals outweighed the last row's descent, so the text read low. When
      // detail rows follow, part of the title's top padding moves to a box at the end of the
      // content, sized in the title's font, so the event keeps its height. Measured in
      // Chromium and WebKit: the ink's center now sits within about a quarter pixel of the
      // bar's at the default sizes, where it was 1.7px and 2.1px low.
      const contents = [
        'td.event .event-content:has(> .time-location > *)',
        '.column-events > .event > .event-content:has(> .time-location > *)',
      ];
      for (const content of contents) {
        expect(declared(content, '--calendar-card-event-ink-shift'), content).toBe('0.13em');
        // Plus the room a clamping summary keeps above its first line, which its top margin
        // gives back; see "the room above a clamped first line" below.
        expect(expr(declared(`${content} > .summary-row > .summary`, 'padding-top')), content).toBe(
          expr(
            'calc(0.2em - var(--calendar-card-event-ink-shift) + var(--calendar-card-summary-ink-room, 0px))',
          ),
        );
        expect(declared(`${content} > .summary-row > .summary`, 'margin-top'), content).toBe(
          'calc(-1 * var(--calendar-card-summary-ink-room, 0px))',
        );
        expect(declared(`${content}::after`, 'content'), content).toBe("''");
        expect(declared(`${content}::after`, 'flex'), content).toBe('none');
        expect(declared(`${content}::after`, 'height'), content).toBe(
          'var(--calendar-card-event-ink-shift)',
        );
        // The same em as the padding it replaces: the title's own font size.
        expect(declared(`${content}::after`, 'font-size'), content).toBe(
          'var(--calendar-card-font-size-event)',
        );
      }
      expect(declared('.summary', 'padding-block')).toBe(
        'calc(0.2em + var(--calendar-card-summary-ink-room, 0px)) 0.2em',
      );

      // Grid view keeps its own summary padding and gets no spacer: its text sits at the top
      // of a block as tall as the event. Pinned as the whole set of selectors that take part.
      const shiftRules = RULES.filter((r) =>
        r.selectors.some((s) => s.includes('.event-content:has(> .time-location > *)')),
      );
      expect(shiftRules.flatMap((r) => r.selectors).sort()).toEqual(
        contents.flatMap((c) => [c, `${c} > .summary-row > .summary`, `${c}::after`]).sort(),
      );
    });

    it('keeps a list or column event’s text, and the box that clips a scrolling title, inside the event', () => {
      // Untinted, the end padding is the inline room `.summary` pads itself by and takes back with
      // a negative margin, so the box that clips a scrolling title ends at the event's edge and no
      // further. Tinted, the card writes the start side's 12px (`generateCustomPropertiesObject`).
      for (const selector of ['td.event', '.column-events > .event']) {
        expect(declared(selector, 'padding-inline-end'), selector).toBe(
          'var(--calendar-card-event-text-end, var(--calendar-card-event-row-room))',
        );
      }
      expect(declared('.summary', 'padding-inline')).toBe(
        'var(--calendar-card-summary-inline-room)',
      );
      expect(declared('.summary', 'margin-inline')).toBe(
        'calc(-1 * var(--calendar-card-summary-inline-room))',
      );
      expect(declared('.summary', '--calendar-card-summary-inline-room')).toBe(
        'var(--calendar-card-inline-room)',
      );
    });

    it('sets the first row under a title directly under it, in every view', () => {
      // The rows keep 2px between each other; the first one has no margin of its own.
      expect(declared('.time', 'margin-top')).toBe('2px');
      expect(declared('.location', 'margin-top')).toBe('2px');
      expect(declared('.description', 'margin-top')).toBe('2px');
      const firstRow = [
        '.column-events > .event .time-location > :first-child',
        '.grid-event .time-location > :first-child',
        'td.event .time-location > :first-child',
      ];
      for (const selector of firstRow) expect(declared(selector, 'margin-top'), selector).toBe('0');
      const firstRowRules = RULES.filter((r) =>
        r.selectors.some((s) => s.endsWith('.time-location > :first-child')),
      );
      expect(firstRowRules.flatMap((r) => r.selectors).sort()).toEqual(firstRow);

      // Grid renders its progress row first and hides it below the 48px rung, so there the
      // row after it is the first one drawn and takes the first row's spacing; it gets its
      // 2px back once the bar shows above it.
      const afterBar = '.grid-event-disclosure .time-location > .progress-bar-row:first-child + *';
      expect(declared(afterBar, 'margin-top')).toBe('0');
      const rung =
        CSS.match(
          /@container calendar-card-grid-event \(min-height: 48px\) \{([\s\S]*?)\n {2}\}/,
        )?.[1] ?? '';
      expect(rung).toContain('.progress-bar-row {');
      expect(rung.replace(/\s+/g, ' ')).toContain(`${afterBar} { margin-top: 2px; }`);
    });

    it('centers a picture or icon label on a grid title split into words', () => {
      // Top-aligned words sat above the middle-aligned label, which hung low. Where such a
      // label shares the line, the words are aligned middle as well, from the title's own
      // baseline, as list and column view align the label and the title text.
      const flat = CSS.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')');
      const scope =
        ".grid-event:not([data-grid-title-fit='measuring'], [data-grid-title-fit='compact'], " +
        "[data-grid-title-fit='blank']) .grid-event-disclosure " +
        '.summary:not(.summary-scroll):has(> .label-icon, > .label-image)';
      expect(flat).toContain(
        `${scope}:has(> .event-title .title-word) > .event-title { vertical-align: baseline; }`,
      );
      expect(flat).toContain(`${scope} .title-word { vertical-align: middle; }`);

      // Everywhere else the words stay top-aligned, and the fit modes that make them inline
      // again, which the scope above leaves out, put them back on the baseline.
      expect(declared('.grid-event-disclosure .title-word', 'vertical-align')).toBe('top');
      expect(flat).toMatch(
        /\[data-grid-title-fit='blank'\]\) \.title-word \{ display: inline; max-width: none; overflow: visible; vertical-align: baseline; padding-inline: 0; margin-inline: 0; \}/,
      );
    });

    it('lets a badge row shrink below the pill, which is what makes the ellipsis reachable', () => {
      // .time-actual is a flex item, so it defaults to min-width: auto -- its min-content
      // width. A nowrap pill has no soft break, so its min-content width is the whole label,
      // and .time-actual therefore refuses to go narrower than the label however narrow the
      // card gets. Measured on a live card with the host forced from 1180px to 110px:
      // .event-content shrank to 35px, .time followed, and .time-actual stayed at 281px and
      // hung out of the card. max-width: 100% on the pill cannot help, because 100% resolves
      // against a parent the pill is itself sizing.
      expect(declared('.time .time-actual:has(.allday-badge)', 'min-width')).toBe('0');
    });

    it('centers a badge row rather than following event_icon_vertical_alignment', () => {
      // The pill is sized from its own font and the icon from time_icon_size, so raising
      // time_font_size makes the pill the taller of the two and flex-start hangs the icon off
      // its top edge. At the 12px default the two heights match and center and flex-start are
      // indistinguishable, which is why this only shows up once someone scales the type.
      expect(declared('.time .time-actual:has(.allday-badge)', 'align-items')).toBe('center');
      expect(declared('.time-actual', 'align-items')).toBe(
        'var(--calendar-card-event-icon-vertical-alignment)',
      );
    });
  });

  describe('the strut behind an inline title', () => {
    /*
     * `.event-title` is inline, so each of its line boxes is the taller of its
     * own inline box and the strut of `.summary`, the block that contains it.
     * `.summary` used to declare neither font-size nor line-height, so its strut
     * came from Home Assistant's base typography -- roughly 14px at
     * --ha-line-height-normal, about 22px -- against the title's own 14px x 1.2
     * = 16.8px. The strut won at every supported font size, so a wrapped title
     * was spaced on Home Assistant's line height rather than the card's, and
     * lowering `event_font_size` made it worse rather than better: the pitch
     * stayed where it was while the glyphs shrank away from it. The demo
     * screenshots were shot with reduced font sizes and show it clearly.
     *
     * The fix has to live on `.summary` rather than on `.event-title`, because
     * an inline element cannot shrink its container's strut, and blockifying the
     * title is ruled out by the trap above.
     */
    it('.summary carries a strut matching the title it contains', () => {
      expect(declared('.summary', 'font-size')).toBe('var(--calendar-card-font-size-event)');
      expect(declared('.summary', 'line-height')).toBe('1.2');
    });

    it('the strut and the title cannot drift apart', () => {
      // The title declares no font size of its own and inherits the one .summary sets, so
      // the two cannot differ at any value. Declaring the same property on both kept them
      // equal only at px sizes: a relative one applied twice, and 1.5em drew the title at
      // 2.25x inside a strut at 1.5x. The leading is still asserted as an invariant rather
      // than as two literals, so changing it has to move both or fail here.
      expect(declared('.event-title', 'font-size')).toBe('');
      expect(declared('.summary', 'line-height')).toBe(declared('.event-title', 'line-height'));
    });

    it('gives back the leading the strut used to contribute, in em', () => {
      /*
       * Tightening the strut also removed the only thing separating the title
       * from the time row beneath it and from the top of the event -- measured
       * against v3.6.0, 7.0px -> 4.0px above and 5.4px -> 2.8px below. The
       * padding restores it: 0.2em is half of (22.4 - 16.8) at the v3.x default
       * font, so a one-line title occupies what it always did while a wrapped
       * one still gets shorter.
       *
       * The unit is load-bearing. A px value here would reinstate exactly the
       * defect this section exists to fix -- spacing that does not track
       * event_font_size -- so assert that it scales, not merely that it exists.
       */
      const pad = declared('.summary', 'padding-block');
      expect(pad).toBe('calc(0.2em + var(--calendar-card-summary-ink-room, 0px)) 0.2em');
      // The room added above it for a summary that clamps is given back by its top margin, so
      // the 0.2em is all that reaches the layout.
      expect(declared('.summary', 'margin-top')).toBe(
        'calc(-1 * var(--calendar-card-summary-ink-room, 0px))',
      );
    });

    it('compensates with padding-block, not the padding shorthand', () => {
      // The :has() rules set padding-inline-start for glyph labels. The
      // shorthand would reset it and un-hang every icon and image label.
      expect(declared('.summary', 'padding')).toBe('');
      for (const sel of ['.summary:has(> .label-icon)', '.summary:has(> .label-emoji)']) {
        expect(declared(sel, 'padding-inline-start')).not.toBe('');
      }
    });
  });

  describe('per-field line clamping', () => {
    it.each([
      ['.event-title', '--calendar-card-title-max-lines'],
      [
        '.time .time-actual > span:not(.time-text):not(.allday-badge):not(.now-time)',
        '--calendar-card-time-max-lines',
      ],
      ['.time .time-actual .time-text > span', '--calendar-card-time-max-lines'],
      ['.location span', '--calendar-card-location-max-lines'],
      ['.description span', '--calendar-card-description-max-lines'],
    ])('%s clamps on the element that holds the text', (selector, prop) => {
      // -webkit-line-clamp needs all three of these together, and the clamp has
      // to land on the innermost text-bearing element: clamping a wrapper would
      // clamp away the icon and countdown siblings instead of the text.
      //
      // The time appears twice because it has two placements. The two selectors are
      // disjoint by construction rather than by specificity -- `> span:not(.time-text)`
      // matches only where no wrapper exists, `.time-text > span` only where one does --
      // so neither can start winning over the other because a rule moved in the file.
      expect(declared(selector, '-webkit-line-clamp')).toBe(`var(${prop})`);
      expect(declared(selector, '-webkit-box-orient')).toBe('vertical');
      expect(declared(selector, 'overflow')).toBe('hidden');
    });
  });

  describe('hanging indent for glyph labels', () => {
    it.each([
      '.summary:has(> .label-icon)',
      '.summary:has(> .label-image)',
      '.summary:has(> .label-emoji)',
    ])('%s hangs the label in the margin', (selector) => {
      // A hanging indent is a negative text-indent canceled by an equal
      // padding: the first line starts back at the label, every wrapped line
      // starts at the padding edge. One without the other is not an indent.
      // The padding also holds the room the box keeps at its inline
      // edges, which its negative margin gives back (marks-beyond-line.test.ts),
      // so the label starts at the room's inner edge, where it always started.
      //
      // Compared as normalized expressions rather than raw strings, because
      // `calc(-1 * (A + 4px))` and `calc(-1 * calc(A + 4px))` are the same
      // quantity -- a bare parenthesized sub-expression inside calc() is valid
      // and is what the source uses. Pinning one spelling would fail on a purely
      // cosmetic edit.
      const indent = expr(declared(selector, 'text-indent'));
      const padding = expr(declared(selector, 'padding-inline-start'));
      const room = '+var(--calendar-card-summary-inline-room))';
      expect(padding.endsWith(room)).toBe(true);
      expect(indent).toBe(`(-1*${padding.slice(0, -room.length)}))`);
    });

    it('does not hang a prose label', () => {
      // .calendar-label is emitted for both emoji and prose; only the emoji case
      // additionally carries .label-emoji. Hanging on .calendar-label would
      // indent by the width of a whole word such as "Familienkalender: ".
      expect(rulesFor('.summary:has(> .calendar-label)')).toHaveLength(0);
    });

    it('.event-title resets the inherited indent', () => {
      // text-indent inherits. Harmless while .event-title is inline, but
      // title_max_lines blockifies it, at which point it establishes its own
      // line boxes and would indent the title's first line a second time.
      expect(declared('.event-title', 'text-indent')).toBe('0');
    });

    it.each(['.label-icon', '.label-image', '.calendar-label'])(
      '%s carries the 4px margin the indent arithmetic assumes',
      (selector) => {
        expect(declared(selector, 'margin-inline-end')).toBe('4px');
      },
    );
  });

  describe('the weather badge in its own-row placement', () => {
    /*
     * `.event-weather` is styled for the list view's title-row badge, where it floats
     * to the right of the title. The column view reuses the same element as a fourth
     * row beneath time/location/description, so every property tuned for the badge
     * has to be undone -- and each one missed showed up as a small visual
     * inconsistency rather than as anything a DOM test could see.
     */
    it.each([
      ['margin-inline-start', '0'],
      ['margin-inline-end', '12px'],
      ['font-weight', 'normal'],
    ])('resets %s, which the badge sets for the title row', (prop, value) => {
      expect(declared('.time-location .event-weather', prop)).toBe(value);
    });

    it('is scoped by descendant selector, not by a modifier class', () => {
      // The two placements are structurally exclusive, so the row variant must stay
      // a descendant of .time-location. A bare .event-weather rule would leak into
      // the list view's badge.
      expect(rulesFor('.time-location .event-weather')).toHaveLength(1);
    });

    /*
     * The text wrapper is the only shrinkable flex item in the row. Inside it the
     * temperature, UV index and condition are ordinary inline siblings, so a translated
     * condition can break at its own spaces instead of moving as one atomic flex item.
     */
    it('shrinks the inline text run rather than the condition as a flex chip', () => {
      expect(declared('.time-location .event-weather .event-weather-text', 'flex')).toBe(
        '1 1 auto',
      );
      expect(declared('.time-location .event-weather .event-weather-text', 'min-width')).toBe('0');
      expect(declared('.time-location .event-weather .weather-condition', 'flex')).toBe('');
    });

    it('keeps the condition in inline flow when it is not clamped', () => {
      // This is the falsifier for the reported wrapping bug. If the condition is a direct
      // flex item or a literal -webkit-box, flex line collection moves the whole
      // "· Clear, night" item to the next line before the browser ever considers the
      // break opportunity after the comma. The generated display custom property resolves
      // to inline when max_lines is 0, and to an inline box when the user asks to clamp.
      expect(declared('.time-location .event-weather .weather-condition', 'display')).toBe(
        'var(--calendar-card-weather-event-condition-display)',
      );
    });

    it('sets the clamped words at the top of their line, beside the temperature', () => {
      // A clamped box hides its overflow, and Chromium takes the baseline of such an inline box
      // from its bottom edge: on the baseline the words sat 3.4px above the temperature, and on a
      // line of their own the row grew by as much. Measured in Chromium and WebKit; every row
      // without max_lines drew byte-identical with this in place.
      expect(declared('.time-location .event-weather .weather-condition', 'vertical-align')).toBe(
        'top',
      );
    });

    it('clamps the words with the same mechanism as every other line limit', () => {
      // -webkit-line-clamp needs a WebKit box display, and unlimited is the keyword `none`,
      // which generateCustomPropertiesObject emits when the option is 0.
      const selector = '.time-location .event-weather .weather-condition';

      expect(declared(selector, '-webkit-box-orient')).toBe('vertical');
      expect(declared(selector, '-webkit-line-clamp')).toBe(
        'var(--calendar-card-weather-event-max-lines)',
      );
      expect(declared(selector, 'overflow')).toBe('hidden');
    });

    /*
     * The separators, corrected twice. The row is one composed string that breaks
     * like running text: the middot ends a line and the words that follow it start the
     * next one. Getting that means the separator has to be *in* the text, which is the
     * opposite of what the previous version did, so the three tests below pin the three
     * halves of the mechanism separately: what the glyph is, that it is in flow and
     * spaced by margins, and where the one break opportunity sits relative to it.
     */
    it('separates the text pieces with a middot', () => {
      const selector =
        '.time-location .event-weather .event-weather-text > span:not(:first-child)::before';

      // A middot, not a comma: Home Assistant's own condition vocabulary contains
      // "Clear, night", and a comma separator would be indistinguishable from it.
      // Two invisible characters travel with it — asserted on their own below, because
      // each one carries a distinct guarantee and a reader should not have to decode a
      // string of escapes to find out which.
      expect(declared(selector, 'content')).toContain('·');
    });

    it('keeps the separator in the text, spaced by margins rather than positioned', () => {
      // The maintainer's report: `29° · UV0` / `· Teilweise bewölkt` — the dot
      // traveling down with the words it introduces. It did that because it was an
      // absolutely positioned `::before` painted at its chip's origin, so when the chip
      // wrapped the dot wrapped with it, and the break opportunity (a `::after` on the
      // *previous* chip) sat in front of the dot rather than behind it.
      //
      // In flow it is ordinary inline content and the row breaks as one string. The
      // gaps are margins because a margin is not a break opportunity: that is what keeps
      // the dot attached to the chip before it. See the block comment in styles.ts.
      const dot =
        '.time-location .event-weather .event-weather-text > span:not(:first-child)::before';
      const chip = '.time-location .event-weather .event-weather-text > span:not(:first-child)';

      expect(declared(dot, 'position')).toBe('');
      expect(declared(dot, 'margin-inline-start')).toBe('4px');
      expect(declared(dot, 'margin-inline-end')).toBe('4px');

      // And the machinery the absolute version needed is gone rather than left behind:
      // a surviving gutter would sit on top of the margins and double one gap.
      expect(declared(chip, 'padding-inline-start')).toBe('');
      expect(declared(chip, 'position')).toBe('');
      expect(declared(dot, 'width')).toBe('');
      expect(declared(dot, 'text-align')).toBe('');
    });

    it('spaces the weather separator exactly as the countdown separator', () => {
      // The maintainer's ruling: one spacing for both rows, so a countdown and a
      // weather condition in the same event punctuate identically. Both now state it the
      // same way, as a plain 4px margin — which is also what makes it exact. The gutter
      // this replaced centered the glyph inside `2 * 4px + 0.28em`, and 0.28em is only an
      // estimate of a middot: measured live at 20px text the glyph is 5.21px against the
      // 5.6px reserved, so each gap came out at 4.195px rather than 4px.
      const gap = declared('.column-events .time-countdown::before', 'margin-inline-end');
      const dot =
        '.time-location .event-weather .event-weather-text > span:not(:first-child)::before';

      expect(gap).toBe('4px');
      expect(declared(dot, 'margin-inline-start')).toBe(gap);
      expect(declared(dot, 'margin-inline-end')).toBe(gap);
      expect(declared('.column-events .time', 'column-gap')).toBe(gap);
    });

    it('stops hyphenating the generated condition, and only that', () => {
      // `.content-container` sets `hyphens: auto` for the card, which is right for text
      // a user wrote and wrong for a translated condition -- it produced `Sun-`/`ny`.
      // `manual` rather than `none`, so an explicit soft hyphen is still honored.
      expect(declared('.time-location .event-weather .weather-condition', 'hyphens')).toBe(
        'manual',
      );
      expect(declared('.content-container', 'hyphens')).toBe('auto');
      expect(declared('.location span', 'hyphens')).toBe('');
    });

    it('wraps the row rather than squeezing its last chip', () => {
      // The cause of every narrow-column defect in the row. The condition is the only
      // shrinkable item, so without wrapping a track too narrow for the whole row
      // squeezed that one chip -- measured at width 0 on a 100px track -- and everything
      // that then went wrong went wrong *inside* it. Flex resolves wrapping before
      // shrinking, so the chip now moves to a line of its own at full width instead.
      expect(declared('.time-location .event-weather', 'flex-wrap')).toBe('nowrap');
    });

    it('hangs the wrapped row under the temperature, not under the icon', () => {
      // The padding reserves the icon gutter on every line; the icon's matching negative
      // margin collapses its own margin box to nothing so the first line is unmoved and
      // it still paints in that gutter. The two must be exact opposites or the row is
      // indented by the difference.
      const gutter = declared('.time-location .event-weather', 'padding-inline-start');
      const pull = declared('.time-location .event-weather ha-icon', 'margin-inline-start');

      expect(gutter).toBe('calc(var(--calendar-card-weather-event-icon-size, 14px) + 4px)');
      expect(pull).toBe(`calc(-1 * (${inner(gutter)}))`);
    });

    it('cannot reach the list view badge', () => {
      // The scoping is the whole safety argument for a change made in CSS: a bare
      // `.event-weather span:not(:first-child)::before` would separate the title-row badge too,
      // which is a layout the maintainer has frozen. The second rule only isolates the
      // separators in right-to-left (rtl-mirroring.test.ts), under the same scope.
      const separators = RULES.filter((rule) =>
        rule.selectors.some((s) => s.endsWith('> span:not(:first-child)::before')),
      );

      expect(separators.map((rule) => rule.selectors)).toEqual([
        ['.time-location .event-weather .event-weather-text > span:not(:first-child)::before'],
        [
          '.time-location .event-weather:dir(rtl) .event-weather-text > span:not(:first-child)::before',
        ],
      ]);
    });

    it('lets a long condition break rather than escape its column', () => {
      // The reported bug, and every part of its diagnosis is a trap worth pinning.
      //
      // At a larger `weather.event.font_size` a German condition ran sideways out of its
      // own column and into the next one, with `Regnerisch` appearing to be cut off
      // mid-word. Nothing was clipping it: at the default `max_lines: 0` the display
      // property resolves to `inline`, and `overflow` does not apply to a non-replaced
      // inline box, so the `overflow: hidden` on the condition is inert exactly when the
      // bug appears. The text genuinely left the column and the neighbor painted over
      // it. Set `max_lines` and the element becomes a `-webkit-box`, `overflow` starts
      // applying and the symptom hides itself -- which is why this asserts the default.
      //
      // The declaration is on the *wrapper*, and that placement is the fix rather than an
      // implementation detail. The three chips carry no white space between them, so
      // `UV0Regnerisch` is one unbreakable run for line-breaking purposes and the break
      // the browser needs falls on characters belonging to the previous chip;
      // `overflow-wrap` is consulted where the break is attempted, so it has to be in
      // effect there too. Measured live at a 98px row and 20px text, worst overhang past
      // the row box: 113.3px with `normal`, 26.6px with `break-word` on the condition
      // alone, -0.8px with it on the wrapper.
      expect(declared('.time-location .event-weather .event-weather-text', 'overflow-wrap')).toBe(
        'break-word',
      );

      // And nothing narrower may quietly override it back. `overflow-wrap` is inherited,
      // so a `normal` on the condition would re-break exactly the case above.
      expect(declared('.time-location .event-weather .weather-condition', 'overflow-wrap')).toBe(
        '',
      );
      expect(declared('.time-location .event-weather .weather-condition', 'display')).toBe(
        'var(--calendar-card-weather-event-condition-display)',
      );
    });

    it('pairs break-word with a separator glued to the chip before it', () => {
      // These declarations are a pair, and this test is the pairing. The previous
      // version of it paired `break-word` with `position: absolute`, on the grounds
      // that a dot out of flow "is not part of any character sequence a break can land
      // inside". That was true, and it also produced the defect the maintainer then
      // reported: the dot traveled to the next line with its chip.
      //
      // In flow, the guarantee comes instead from the *absence of a legal break
      // opportunity* in front of the dot. The gaps are margins, and a margin is not a
      // break opportunity; the word joiner U+2060 forbids one at the character level as
      // well. Measured live: the dot leads a line of words 0 times across 539 rows at
      // seven viewport widths and every weather font size from 8px to 26px, against 444
      // for the mechanism this replaced, on the same rows at the same widths.
      //
      // 🚨 It is *not* an absolute guarantee, and the comment here said it was until the
      // sweep found the counter-example. `break-word` still takes an emergency break at
      // an arbitrary point when the run between two legal opportunities cannot fit a line
      // by itself, so below roughly 30px of column at 12px text the glyph can be pushed
      // onto a line of its own. See the block comment in styles.ts for the measurements
      // in that regime and why the trade is the right way round.
      const dot =
        '.time-location .event-weather .event-weather-text > span:not(:first-child)::before';
      const content = declared(dot, 'content');

      // U+2060 WORD JOINER, immediately before the glyph.
      expect(content).toContain('\\2060·');
      expect(declared(dot, 'margin-inline-start')).toBe('4px');
      expect(declared('.time-location .event-weather .event-weather-text', 'overflow-wrap')).toBe(
        'break-word',
      );
    });

    it('puts the one break opportunity after the dot, not in front of it', () => {
      // This is the fix, stated as narrowly as it can be. The row's template emits no
      // white space between the three spans, so every break opportunity in it is
      // generated — which means the *order of the characters in this one string* decides
      // which side of the middot a line ends on.
      //
      //   `\2060·\200B`   ->  `29° · UV0 ·` / `Teilweise bewölkt`   (wanted)
      //   `\200B·`        ->  `29° · UV0`   / `· Teilweise bewölkt` (the reported bug)
      //
      // U+200B is line-break class ZW, which provides an opportunity *after* itself, so
      // putting it last keeps the whole `::before` — glyph and trailing margin — on the
      // line it started, and the next chip's text begins the next line flush with the
      // row's hanging indent. A `::before` split across the break would put its 4px end
      // margin at the start of the continuation line instead, indenting that one line
      // and no other.
      //
      // Falsifier: delete the trailing `\200B` and the row has no legal break between
      // chips at all, so `overflow-wrap: break-word` falls back to emergency breaks and
      // severs chips mid-token — measured at a 98px row and 20px text as
      // `30°` / `UV` `7 · Sonni` / `g`.
      const dot =
        '.time-location .event-weather .event-weather-text > span:not(:first-child)::before';

      expect(declared(dot, 'content')).toMatch(/·\\200B'$/);

      // And nothing puts one back in front of the dot. The previous mechanism carried a
      // zero-width space on `span::after`, which sits *before* the following chip's
      // separator — exactly the ordering the bug report describes.
      expect(
        declared('.time-location .event-weather .event-weather-text > span::after', 'content'),
      ).toBe('');

      // Stated over the whole stylesheet rather than over this one rule, because the
      // defect was a zero-width space in the wrong *place*, not a missing one. Exactly three
      // rules may carry one. In this separator and the folded countdown's it must be the last
      // character, behind the glyph. After a text label it is the whole content, so the
      // break it offers comes after the label and never in front of the title that follows;
      // label-title-gap.test.ts says why it is there at all. A fourth rule, or any of these
      // growing a leading one, fails here.
      const zwsp = RULES.filter((rule) => rule.body.includes('\\200B'));

      expect(zwsp.flatMap((rule) => rule.selectors).sort()).toEqual([
        '.calendar-label::after',
        '.time .time-actual .time-text > .time-countdown::before',
        '.time-location .event-weather .event-weather-text > span:not(:first-child)::before',
      ]);
      for (const rule of zwsp) {
        expect(rule.body).toMatch(
          rule.selectors[0] === '.calendar-label::after'
            ? /^\s*content:\s*'\\200B';\s*$/
            : /content:\s*'\\2060·\\200B'/,
        );
      }
    });

    it('resets the two properties the UV index sets for the title row', () => {
      // The margin is the title row's only separator and doubles up with the one
      // above. The weight is the same reset .time-location .event-weather already
      // performs on the container -- `font-weight: normal` is inherited, so a
      // descendant declaring 500 outright still won, leaving the UV index the only
      // semi-bold text in the event block.
      const selector = '.time-location .event-weather .weather-uv-index';

      expect(declared(selector, 'margin-inline-start')).toBe('0');
      expect(declared(selector, 'font-weight')).toBe('normal');
      expect(declared('.event-weather .weather-uv-index', 'margin-inline-start')).toBe('2px');
    });

    it('relies on the list header being a flex container, which discards whitespace', () => {
      // renderDateWeather emits no whitespace between its parts, which is what stops
      // the column view's grid item rendering a phantom space before the temperature.
      // The list view never showed that space because this container is flex and a
      // whitespace-only anonymous flex item is not rendered -- so if this ever stops
      // being flex, the removal above stops being invisible there too.
      expect(declared('.date-column .weather', 'display')).toBe('flex');
      expect(declared('.column-date-content .weather', 'display')).toBe('');
    });

    it('reads weather size and color from the emitted custom properties', () => {
      expect(declared('.date-column .weather', 'font-size')).toBe(
        'var(--calendar-card-weather-date-font-size, 12px)',
      );
      expect(declared('.date-column .weather', 'color')).toBe(
        'var(--calendar-card-weather-date-color, var(--primary-text-color))',
      );
      expect(declared('.date-column .weather ha-icon', '--mdc-icon-size')).toBe(
        'var(--calendar-card-weather-date-icon-size, 14px)',
      );
      expect(declared('.event-weather ha-icon', '--mdc-icon-size')).toBe(
        'var(--calendar-card-weather-event-icon-size, 14px)',
      );
      expect(declared('.time-location .event-weather .event-weather-text', 'color')).toBe(
        'var(--calendar-card-weather-event-color, var(--secondary-text-color))',
      );
      expect(declared('.time-location .event-weather', 'font-size')).toBe(
        'var(--calendar-card-weather-event-font-size, 12px)',
      );
    });

    it('sizes the weather row itself, so its strut matches the chips it holds', () => {
      // line-height is relative, so the size has to land on the row and not only on
      // the leaf chips. Left at the inherited event font size (14px) the row builds a
      // 16.8px strut around 12px text; under `align-items: flex-start` the glyphs then
      // sit ~2px below the icon and the row reads as misaligned next to .time and
      // .description. Those two line up precisely because they size their own row, so
      // the invariant is that every icon-bearing event row does.
      for (const selector of [
        '.time',
        '.location',
        '.description',
        '.time-location .event-weather',
      ]) {
        expect(declared(selector, 'font-size')).not.toBe('');
      }
    });
  });

  describe('the progress bar and countdown in column view', () => {
    /*
     * The two are strictly mutually exclusive -- `getCountdownString` returns null
     * once the event has started, `progressPercentage` is non-null only while it is
     * running -- which is what lets them be treated asymmetrically without ever
     * producing a visually inconsistent event. The countdown stays inline with the
     * time; the bar takes a row of its own. Neither half is visible to a DOM test on
     * the countdown side, and the width strategy is not visible to one at all.
     */

    it('gives each placement its own width fallback', () => {
      // The whole reason DEFAULT_CONFIG.progress_bar_width had to become absent. A
      // shipped default is merged in before render, so by the time CSS sees the value a
      // width the user chose and one they never touched are the same string -- and the
      // row would be pinned to the inline bar's 60px for everybody.
      expect(declared('.progress-bar', 'width')).toBe(
        'var(--calendar-card-progress-bar-width, 60px)',
      );
      expect(declared('.progress-bar-row', 'width')).toBe(
        'var(--calendar-card-progress-bar-width, 80%)',
      );
    });

    it('reads one custom property from both placements, so a set width is a width', () => {
      // "A plain width, not a maximum" was the ruling. Both fallbacks hang off the same
      // property, so a user-set value replaces both -- top level for every view, inside
      // `column:` for one. Two properties would have made a set width mean two things.
      const widths = ['.progress-bar', '.progress-bar-row'].map((s) => declared(s, 'width'));

      for (const width of widths) {
        expect(width).toContain('var(--calendar-card-progress-bar-width,');
      }
    });

    it('declares the row modifier after the base rule it has to beat', () => {
      // Both selectors are a single class, so specificity is tied and source order
      // decides. `.progress-bar` sets `margin-inline-start: auto` and a 60px width; the
      // modifier overrides both. Declared first it would silently lose, and the symptom
      // would be a right-aligned 60px bar sitting on its own row -- which reads as the
      // bug the row placement exists to fix rather than as a regression.
      const base = RULES.findIndex((rule) => rule.selectors.includes('.progress-bar'));
      const modifier = RULES.findIndex((rule) => rule.selectors.includes('.progress-bar-row'));

      expect(base).toBeGreaterThanOrEqual(0);
      expect(modifier).toBeGreaterThan(base);
    });

    it('keys the row on the placement, not on the view', () => {
      // `.progress-bar-row` is emitted by a placement parameter, so its *styling* must be
      // unqualified. Scoping the width or the margins under `.column-events` would tie a
      // *placement* to a *view*, and a future layout that asks for the row would silently
      // get the inline styling. Same reasoning as the named view predicates, one level down.
      //
      // Visibility is a different question, and it is allowed to be view-scoped. Grid's
      // disclosure ladder decides which rows a block is tall enough to show, and it already
      // does exactly this for .time, .location, .description and .event-weather. So a
      // view-qualified rule may set `display` and nothing else — that is the line drawn
      // here, and it is the one that actually protects the placement: a scoped rule which
      // only reveals or hides cannot leak styling into another view.
      //
      // Only rules whose subject is the row are its styling. Grid's rule for the row after a
      // hidden bar names the bar but styles its sibling, and is pinned with the first-row
      // spacing instead.
      const subjectIsRow = (selector: string) =>
        /progress-bar-row(?::[\w-]+(?:\([^)]*\))?)*$/.test(selector);
      const rules = RULES.filter((rule) => rule.selectors.some(subjectIsRow));
      const isUnqualified = (rule: { selectors: string[] }) =>
        rule.selectors.every((selector) => selector === '.progress-bar-row');

      const styling = rules.filter(isUnqualified);
      expect(styling).toHaveLength(1);
      expect(styling[0].selectors).toEqual(['.progress-bar-row']);

      for (const rule of rules.filter((rule) => !isUnqualified(rule))) {
        const props = rule.body
          .split(';')
          .map((declaration) => declaration.split(':')[0].trim())
          .filter(Boolean);
        expect(props, `${rule.selectors.join(', ')} may only govern visibility`).toEqual([
          'display',
        ]);
      }
    });

    it('sits flush left, aligned with the title above it', () => {
      // The bar spans a row between the title and the time, so it reads as an indicator
      // for the whole event. Indenting it to the time text would align it with the row
      // *below* it, which is the weaker reading. `.progress-bar`'s auto start margin is
      // what would otherwise push it right, so it has to be zeroed explicitly.
      expect(declared('.progress-bar-row', 'margin-inline-start')).toBe('0');
    });

    it('left-aligns the countdown instead of stranding it at the right edge', () => {
      // The reported defect. `margin-inline-start: auto` plus `justify-content:
      // space-between` put the countdown at the far right of a second line that was
      // otherwise empty once the column got too narrow to hold both. Both have to go:
      // zeroing the margin alone would leave space-between doing the same job.
      expect(declared('.column-events .time-countdown', 'margin-inline-start')).toBe('0');
      expect(declared('.column-events .time', 'justify-content')).toBe('flex-start');
    });

    it('hangs the wrapped countdown under the time text, not under the icon', () => {
      // Left-aligning it was the original fix and it landed the countdown under the *icon*.
      // The maintainer wants the middot directly below the first digit of the time, so
      // the row reserves the icon gutter as padding on every line and the wrapper that
      // holds the icon is pulled back by exactly that much -- the icon still paints in
      // the gutter, the first line is unmoved, and a wrapped line starts at the text.
      //
      // The negative margin goes on `.time-actual` rather than on the icon because the
      // icon is nested inside that wrapper, not a child of `.time`. The two values must
      // be exact opposites or every row is indented by the difference.
      const gutter = declared('.column-events .time', 'padding-inline-start');

      expect(gutter).toBe('calc(var(--calendar-card-icon-size-time, 14px) + 4px)');
      expect(declared('.column-events .time-actual', 'margin-inline-start')).toBe(
        `calc(-1 * (${inner(gutter)}))`,
      );

      // Reserving the gutter has to be paid for out of the border box, or `width: 100%`
      // plus the padding overflows the column by exactly the indent.
      expect(declared('.column-events .time', 'box-sizing')).toBe('border-box');
    });

    it('marks the join with a middot, and cannot reach the list view', () => {
      // Generated content rather than a character in the string, because the countdown
      // strings are translated -- 35 languages would each need the punctuation baking in,
      // and every one would then carry it in list view too.
      //
      // There are two such rules now, one per placement, and the invariant is about all
      // of them: neither may be reachable from the list view. The column-scoped one
      // serves the `show_time: false` case where the countdown is still a trailing div;
      // the `.time-text` one serves the folded case. `.time-text` is emitted only by
      // `countdownPlacement: 'text'`, so that rule is placement-scoped by construction
      // rather than by a class anyone has to remember to keep in the selector.
      const selector = '.column-events .time-countdown::before';

      expect(declared(selector, 'content')).toBe("'·'");
      expect(declared(selector, 'margin-inline-end')).not.toBe('');

      // One more rule names the separator only to take it away: beside the title
      // (`time_position: title`) a countdown alone in the time row follows the title, not a
      // time, so it draws no dot. Removing a dot cannot put one in the list view, so the
      // invariant is about the rules that draw one; the remover is pinned by name, so a
      // second rule hiding behind `content: none` still fails here.
      const all = RULES.filter((rule) =>
        rule.selectors.some((s) => s.includes('.time-countdown::before')),
      );
      const removes = (rule: (typeof all)[number]) =>
        /(^|;)\s*content:\s*none\s*(;|$)/.test(rule.body);
      expect(all.filter(removes).map((rule) => rule.selectors)).toEqual([
        ['.time-beside-title .summary-row .title-aside > .time > .time-countdown::before'],
      ]);
      const rules = all.filter((rule) => !removes(rule));
      expect(rules).toHaveLength(2);
      for (const rule of rules) {
        for (const s of rule.selectors) {
          expect(
            s.includes('.column-events') || s.includes('.lane-matrix') || s.includes('.time-text'),
            `${s} is reachable from the plain list view`,
          ).toBe(true);
        }
      }
    });

    it('shares column view’s countdown rules with list lanes, including when show_time is off', () => {
      const gutter = declared('.column-events .time', 'padding-inline-start');
      expect(declared('.lane-matrix .time', 'justify-content')).toBe('flex-start');
      expect(declared('.lane-matrix .time', 'padding-inline-start')).toBe(gutter);
      expect(declared('.lane-matrix .time-actual', 'margin-inline-start')).toBe(
        `calc(-1 * (${inner(gutter)}))`,
      );
      expect(declared('.lane-matrix .time-actual:not(:empty)', 'flex')).toBe('1 1 auto');
      expect(declared('.lane-matrix .time-actual > .now-time', 'flex')).toBe('1 1 auto');
      expect(declared('.lane-matrix .time-actual > .now-time', 'min-width')).toBe('0');
      expect(declared('.lane-matrix .time-countdown', 'margin-inline-start')).toBe('0');
      expect(declared('.lane-matrix .time-countdown', 'text-align')).toBe('start');
      expect(declared('.lane-matrix .time-countdown', 'white-space')).toBe('normal');
      expect(declared('.lane-matrix .time-countdown', 'overflow-wrap')).toBe('anywhere');
      const noTime = '.lane-matrix td.event .time-location > .time > .time-countdown';
      expect(declared(noTime, 'text-align')).toBe('start');
      expect(declared(noTime, 'overflow-wrap')).toBe('anywhere');
      expect(declared(noTime, 'flex-shrink')).toBe('1');
      // Direct child of .time only: a show_time:false countdown gets the middot, while any
      // .time-left-run > .time-countdown (if ever rendered inside .lane-matrix) never gets one.
      const dot = '.lane-matrix .time > .time-countdown::before';
      expect(declared(dot, 'content')).toBe("'·'");
      expect(declared(dot, 'margin-inline-end')).toBe(
        declared('.column-events .time-countdown::before', 'margin-inline-end'),
      );
      expect(declared(dot, 'overflow-wrap')).toBe('normal');
      for (const rule of RULES.filter((r) =>
        r.selectors.some((s) => s.includes('.lane-matrix') && s.includes('.time')),
      )) {
        expect(rule.body).not.toMatch(/\b(left|right)\b/);
      }
    });

    it('keeps the countdown on one line in list view while it fits, and lets it wrap here', () => {
      // The list view keeps its single line wherever the phrase fits the row, the event cell
      // being as wide as the card. Only a phrase wider than the whole row wraps, between its
      // words, through the rule pinned in "wraps list view's countdown only where it is wider
      // than its row" below (backlog item 139).
      expect(declared('.time-countdown', 'white-space')).toBe('nowrap');

      // The column releases it, and that is the indent above paying its own bill.
      // Reserving the gutter costs the wrapped countdown 18px of the line it lands on,
      // and a nowrap box cannot give that back -- measured at a 90px track, `in 10
      // hours` needed 68.7px against 56px of room and overflowed the column by 10.7px.
      //
      // The nowrap existed to stop the separator being orphaned at the end of a line,
      // and that job now belongs to the word joiner in the folded separator's own
      // content. The argument this comment used to make -- that there is no whitespace
      // between the middot and the first word, so the only break opportunities are the
      // spaces inside the phrase -- was true only for Latin scripts; see the separator
      // rule for the per-script measurements.
      expect(declared('.column-events .time-countdown', 'white-space')).toBe('normal');
    });

    /*
     * 🚨 The alignment trap, and a correction to the specification that describes it.
     *
     * The column-view design proposed dropping `display: flex` from `.time` so the time and
     * countdown would participate in inline flow, and warned that inline flow ignores
     * `align-items`, so `--calendar-card-event-icon-vertical-alignment` would stop
     * reaching this row and would have to be re-expressed as `vertical-align`.
     *
     * Two things are wrong with that. The smaller one: the property does not reach `.time`
     * today either. The shared `.time, .location, .description` rule sets it, and `.time`'s
     * own later rule -- same specificity, so source order wins -- hardcodes
     * `align-items: center` straight over the top. So the value is already inert on this
     * row, in both views, and has been. That is pre-existing and deliberately left alone:
     * changing it would move the list view, which the column work may not do.
     *
     * The larger one: the icon is not a child of `.time` at all, it is nested inside
     * `.time-actual`. Nothing declared on `.time` has ever positioned the time icon
     * against the time text. Where the property genuinely works is `.location`,
     * `.description` and -- since the time row gained its own flex wrapper --
     * `.time-actual`, whose icon and text are direct flex children. That is what the first
     * assertion below pins, and the icon-alignment block further down pins the third.
     *
     * What dropping the flex would actually have broken is worse than the trap named:
     * `.time-actual` is a block-level flex container, so in inline flow it and the
     * countdown would have stacked vertically instead of sharing a line -- the exact
     * layout the design rejected. It was built as flex instead, which is why nothing here
     * needed re-expressing.
     *
     * The countdown reached the same destination by the other road. Rather than dissolve
     * the flex, it moved *inside* `.time-actual` and into a `.time-text` wrapper, so the
     * flex row survives with two items -- icon and text -- and the wrapping happens in the
     * wrapper's own inline formatting context. `align-items` therefore keeps applying, and
     * now applies to something worth aligning against: two lines rather than one.
     */
    it('leaves the configured icon alignment working where it actually applies', () => {
      expect(declared('.location', 'align-items')).toBe(
        'var(--calendar-card-event-icon-vertical-alignment)',
      );
      expect(declared('.description', 'align-items')).toBe(
        'var(--calendar-card-event-icon-vertical-alignment)',
      );
    });

    it('changes neither the layout mode nor the alignment of the time row', () => {
      // The invariant: column view adds no `display` or `align-items` override, so the
      // row resolves identically in both views and whatever the shared rules decide keeps
      // deciding. This is what fails if a future change reaches for inline flow.
      expect(declared('.time', 'display')).toBe('flex');
      expect(declared('.column-events .time', 'display')).toBe('');
      expect(declared('.column-events .time', 'align-items')).toBe('');
    });

    it('keeps .time-actual a flex container, which is what makes the row work at all', () => {
      // Two things depend on it. `.time .time-actual > span:not(.time-text):not(.allday-badge):not(.now-time)` clamps with a
      // literal -webkit-box, which is only safe while its parent blockifies it (see the
      // blockification trap above). And in inline flow this box is block-level, so it
      // would take a line of its own and push the countdown off the row entirely.
      expect(declared('.time-actual', 'display')).toBe('flex');
      expect(declared('.column-events .time-actual', 'display')).toBe('');
    });

    /*
     * The countdown as running text, and the three declarations that make it one.
     *
     * The layout proof is not here and cannot be: happy-dom has no layout engine, so
     * nothing in this suite can observe a line break. These pin the *mechanism*, which is
     * the part that regresses silently; the wrapping itself is measured in a browser
     * against the real stylesheet.
     */
    it('gives the folded countdown one inline formatting context to break inside', () => {
      // The wrapper is a shrinkable flex item, exactly as `.event-weather-text` is, and
      // `min-width: 0` is the load-bearing half. A flex item's automatic minimum size is
      // its min-content width, and CSS Text 3 exempts `overflow-wrap: break-word` from
      // intrinsic sizing -- so without this a single long word refuses to shrink and
      // pushes the row out of the column instead of breaking inside it.
      expect(declared('.time .time-actual .time-text', 'min-width')).toBe('0');
      expect(declared('.time .time-actual .time-text', 'flex')).toBe('1 1 auto');
    });

    it('puts both pieces back into inline flow inside that wrapper', () => {
      // `.time span` blockifies every span in these rows to `inline-block`, which is
      // atomic: it cannot break across lines, so a countdown left at that value could
      // still only move as a whole -- the original defect, one level in. The time carries
      // the custom property so a configured limit can still turn it into the `-webkit-box`
      // its clamp requires; the countdown is never a clamp target and is literally inline.
      expect(declared('.time .time-actual .time-text > span', 'display')).toBe(
        'var(--calendar-card-time-display)',
      );
      expect(declared('.time .time-actual .time-text > .time-countdown', 'display')).toBe('inline');
      expect(declared('.time .time-actual .time-text > .time-countdown', 'white-space')).toBe(
        'normal',
      );
    });

    it('never lets a time limit clamp the countdown away', () => {
      // `time_max_lines` limits the time. The clamp rule above is this element's sibling
      // selector, not its parent's, so it reaches the countdown too and has to be switched
      // off again -- otherwise setting a limit would silently delete the countdown rather
      // than shorten the time.
      const selector = '.time .time-actual .time-text > .time-countdown';

      expect(declared(selector, '-webkit-line-clamp')).toBe('none');
      expect(declared(selector, 'overflow')).toBe('visible');
    });

    it('lets a folded countdown follow the end time in grid when the range wraps', () => {
      // The wrapped rung puts the end time on a line of its own. As a block it ended its line
      // too, and the countdown started a third one with its dot; with a folded countdown it
      // stays inline behind a line break, so the countdown continues after it. A row without
      // a countdown keeps the block, which carries its own ellipsis.
      const plain = '.grid-event-disclosure.grid-time-wrap .time .time-actual .time-end';
      const folded =
        '.grid-event-disclosure.grid-time-wrap .time .time-actual .time-text .time-end';
      expect(declared(plain, 'display')).toBe('block');
      expect(declared(folded, 'display')).toBe('inline');
      expect(declared(`${folded}::before`, 'content')).toBe("'\\A'");
      expect(declared(`${folded}::before`, 'white-space')).toBe('pre');

      // Its words wrap as the weather chips do: inside a word only when one cannot fit a
      // line, and never hyphenated, though the card hyphenates its text.
      const words = '.grid-event-disclosure .time .time-actual .time-text > .time-countdown';
      expect(declared(words, 'overflow-wrap')).toBe('break-word');
      expect(declared(words, 'hyphens')).toBe('manual');
    });

    it('never hyphenates a countdown, in any view or placement', () => {
      // `.content-container` hyphenates the card's text, which is right for a title and wrong
      // for a generated phrase: column view split "tomorrow" as "to-" / "morrow" after the
      // time in Chromium, WebKit and Firefox rather than move it whole to the next line.
      // Declared on the base rule, so the folded span and column's leftover div both carry
      // it. `manual` rather than `none`, as grid's, so an explicit soft hyphen still counts.
      expect(declared('.time-countdown', 'hyphens')).toBe('manual');
      for (const rule of RULES.filter((r) =>
        r.selectors.some((s) => s.includes('.time-countdown')),
      )) {
        expect(rule.body).not.toMatch(/hyphens\s*:\s*auto/);
      }

      // Titles keep theirs.
      expect(declared('.content-container', 'hyphens')).toBe('auto');
      expect(declared('.event-title', 'hyphens')).toBe('');
    });

    it('moves a Columns countdown phrase whole before wrapping inside it', () => {
      const words = '.column-events .time-text > .time-countdown > .time-countdown-words';
      expect(declared(words, 'display')).toBe('inline-block');
      expect(declared(words, 'vertical-align')).toBe('baseline');
      expect(
        declared(
          '.column-events .event-content:not(.time-beside-title) .time-text > .time-countdown > .time-countdown-words',
          'overflow-wrap',
        ),
      ).toBe('anywhere');
      expect(declared(words, 'overflow-wrap'), 'the title-side floor stays its longest word').toBe(
        '',
      );
      // No nowrap: a phrase wider than the full column still breaks between words.
      expect(declared(words, 'white-space')).toBe('');
    });

    it("wraps list view's countdown only where it is wider than its row, not where it fitted", () => {
      // The trailing countdown is a nowrap flex item at min-width: auto, so alone on its line
      // it could not shrink below its phrase, and in Chromium, WebKit and Firefox "kahden
      // päivän päästä" ran 22px past the edge of a 200px card. A box the width of the row at
      // most, that never shrinks, leaves every countdown that fitted where it was, its end
      // gutter included, and wraps only the one that did not.
      const list = 'td.event .time-location > .time > .time-countdown';
      expect(declared(list, 'max-width')).toBe('100%');
      expect(declared(list, 'flex-shrink')).toBe('0');
      expect(declared(list, 'white-space')).toBe('normal');
      expect(declared(list, 'overflow-wrap')).toBe('break-word');
      expect(declared(list, 'text-align')).toBe('end');
      // Every other placement keeps the base rule's single line.
      expect(declared('.time-countdown', 'white-space')).toBe('nowrap');
    });

    it('breaks a column countdown word only where it cannot fit a line, never off its dot', () => {
      // anywhere, not break-word: a word breaks inside only where it cannot fit a line of its
      // own, and it no longer holds the row at its own width. With hyphenation gone that
      // width is a whole word, and `.time-actual`, a flex item at min-width: auto, stood
      // "tomorrow" up to 9px out of an 80px column.
      expect(declared('.column-events .time-countdown', 'overflow-wrap')).toBe('anywhere');

      // The time and its dot still hold the row. Letting the row shrink instead (min-width:
      // 0) let break-word split the joiner from the dot, and Firefox then started 56 lines
      // with the dot. So the row keeps its floor, and the countdown's anywhere stops at the
      // separator, which the countdown's own rule would otherwise hand down to it.
      expect(declared('.column-events .time-actual', 'min-width')).toBe('');
      expect(declared('.column-events .time-countdown::before', 'overflow-wrap')).toBe('normal');
    });

    it('ends a column badge row with its dot when the countdown wraps under the pill', () => {
      // Squeezed beside the pill, the countdown broke inside its words, "to- / mor- / row";
      // moved under it whole, it would start its line with the dot, which a countdown never
      // does. So the row wraps, and the countdown and its wrapper give up their boxes: the
      // dot and the words become items of the row, and only the words move under the pill,
      // "[ALL DAY] ·" / "tomorrow".
      const row = '.column-events .time-actual:has(> .allday-badge + .time-text)';
      expect(declared(row, 'flex-wrap')).toBe('wrap');
      // Only where the time text is the countdown alone: a multi-day event's end is a span ahead
      // of the countdown, which the dot follows, so that time text keeps its boxes and moves
      // under the pill whole (allday-badge.test.ts pins the markup this reads).
      const alone = '.time-countdown:first-child';
      expect(
        declared(
          `.column-events .time-actual .allday-badge + .time-text:has(> ${alone})`,
          'display',
        ),
      ).toBe('contents');
      expect(
        declared(`.column-events .time-actual .allday-badge + .time-text > ${alone}`, 'display'),
      ).toBe('contents');
      expect(declared('.column-events .time-actual .allday-badge + .time-text', 'display')).toBe(
        '',
      );
      expect(
        declared(
          '.column-events .time-actual .allday-badge + .time-text > .time-countdown',
          'display',
        ),
      ).toBe('');

      // The hanging indent moves from the row to the clock, so a wrapped line starts under
      // the pill, and the clock is pulled into the gutter by exactly what the row was.
      expect(declared(row, 'margin-inline-start')).toBe('0');
      expect(expr(declared(`${row} > ha-icon`, 'margin-inline-start'))).toBe(
        expr(declared('.column-events .time-actual', 'margin-inline-start')),
      );

      // The pill leaves the dot its room: its own margin and the dot's, plus 0.5em for the
      // glyph. Flex lines break on the items' own widths, so a pill clamped to the whole
      // line pushed the dot alone onto the next one.
      const gaps =
        parseFloat(declared('.allday-badge', 'margin-inline-end')) +
        parseFloat(
          declared('.time .time-actual .time-text > .time-countdown::before', 'margin-inline-end'),
        );
      expect(
        declared(
          '.column-events .time-actual:has(> .allday-badge + .time-text > .time-countdown:first-child) > .allday-badge',
          'max-width',
        ),
      ).toBe(`calc(100% - ${gaps}px - 0.5em)`);

      // Every other badge row still caps the pill, at its line less its own margin (the pill
      // is border-box, so the margin is all that lies outside the cap). Without a cap, a
      // multi-day row whose pill did not fit beside the clock wrapped before the pill and left
      // the clock alone on a line, in 268 of 972 narrow rows per engine.
      expect(declared('.allday-badge', 'box-sizing')).toBe('border-box');
      expect(declared(`${row} > .allday-badge`, 'max-width')).toBe(
        `calc(100% - ${declared('.allday-badge', 'margin-inline-end')})`,
      );
    });

    it('clips column view at the card edge, so a dot standing past its column is drawn', () => {
      // A countdown's dot follows its time word whole, so in a column too narrow for
      // "12:30 ·" the pair stands past the column, and the body's overflow-x cut the dot
      // off, at every 24-hour one-day card from 101px down. The body takes the card's
      // end inset as its own padding instead, so its clip moves out to the card's edge and
      // nothing inside it moves. Only the end: the start edge keeps its clip, because the
      // today tile sits on it.
      const inset = declared('.calendar-card-pro.column-view', 'padding-inline');
      const body = '.calendar-card-pro.column-view .content-container';
      expect(declared('.content-container', 'overflow-x')).toBe('hidden');
      expect(declared(body, 'padding-inline-end')).toBe(inset);
      expect(declared(body, 'margin-inline-end')).toBe(`-${inset}`);
      expect(declared(body, 'margin-inline-start')).toBe('');
      expect(declared(body, 'margin-inline')).toBe('');

      // content-box, or the padding would come out of the columns' width.
      expect(declared('.content-container', 'box-sizing')).toBe('');
    });

    it('spaces the folded separator evenly on both sides', () => {
      // The wrapper's leading margin against the pseudo-element's trailing one. In the
      // trailing placement `.time`'s column-gap supplied the leading half; inline siblings
      // have no gap to inherit, so the countdown states it itself. Both must match the
      // weather row's 4px or the two rows punctuate differently in the same event.
      const countdown = '.time .time-actual .time-text > .time-countdown';

      expect(declared(countdown, 'margin-inline-start')).toBe('4px');
      expect(declared(`${countdown}::before`, 'margin-inline-end')).toBe('4px');
      expect(declared(`${countdown}::before`, 'content')).toContain('·');

      // And no trailing margin: the base rule's 12px is for a box that ends a row, and
      // inside a phrase it would open a gap before whatever follows.
      expect(declared(countdown, 'margin-inline-end')).toBe('0');
    });

    it('welds the folded separator to the time in every script, not just Latin ones', () => {
      // The countdown's middot was believed to be unbreakable from the time text already,
      // and the comment here said so: "there is no white space between the generated glyph
      // and the first word -- the gap is margin, and a margin is not a break opportunity".
      // Measured across 53 wrapped rows in English and German, that held: 0 cases of the
      // dot leading a continuation line.
      //
      // 🚨 It held because of the *script*, not because of the CSS. The character before
      // the dot was always a digit (UAX #14 class NU) or a Latin letter (AL), and LB23 and
      // LB28 forbid a break between either and the middot (class AI, resolving to AL).
      // Nothing in this rule was doing it. An ideograph is class ID, welded to nothing,
      // and LB31 then permits the break — so in zh-CN and zh-TW, whose all-day strings
      // `formatEventTime` builds out of words ending in one, the dot leads the next line.
      //
      // Measured by forcing the time text and holding everything else fixed, 96 rows per
      // string across five viewport widths, both arms injected so a concurrent deploy of
      // the shared dev bundle could not silently swap them — rows where the dot leads a
      // continuation line, bare middot against this rule:
      //
      //   整天, 明天结束       format.ts:519  ID   16 -> 0
      //   整天, 直到 17. 8月   format.ts:529  ID   36 -> 0
      //   整天                 format.ts:66   ID    0 -> 0
      //   all day, ends tomorrow              AL    0 -> 0
      //
      // The third row is the trap: same script, same class, never reproduces, because two
      // characters never force a break at that junction. Picking it as the representative
      // Chinese case would have cleared the rule and shipped the bug.
      const dot = '.time .time-actual .time-text > .time-countdown::before';

      expect(declared(dot, 'content')).toContain('\\2060·');
    });

    it('lets the folded countdown break after its dot, as the weather row does', () => {
      // The other half, and the reason the maintainer asked for the two rows to match.
      //
      // Without a break opportunity behind the glyph, `20:00 · in` is one unbreakable run:
      // the whole junction moves to the next line together rather than the line ending at
      // the dot, so a narrow column renders `0:00 -` / `20:00 · in 4` / `hours` and wastes
      // the first line. U+200B is class ZW and provides a break *after* itself, so it goes
      // last and the line can end at the dot — 0 rows to 100 across the same sweep, with 0
      // rows in either arm putting the dot alone on a line.
      //
      // Falsifier: delete the trailing `\200B` and the junction welds shut again.
      const dot = '.time .time-actual .time-text > .time-countdown::before';

      expect(declared(dot, 'content')).toMatch(/·\\200B'$/);
    });

    it('does not give the trailing placement the same break opportunity', () => {
      // Deliberately not applied to `.column-events .time-countdown::before`, and this is
      // the difference between the two placements rather than an oversight.
      //
      // Folded, the dot sits at a junction *between* two text runs, so a break after it
      // ends a line that already has the time on it. Trailing, the countdown is its own
      // flex item and the dot is the first thing in it -- a break straight after the glyph
      // would leave it alone at the top of that box, which is the orphan every version of
      // this rule has been trying to avoid. The word joiner would be inert there too:
      // there is no preceding text run in the same inline formatting context to weld to.
      expect(declared('.column-events .time-countdown::before', 'content')).toBe("'·'");
    });
  });

  describe('event icon vertical alignment reaches every row', () => {
    /*
     * `event_icon_vertical_alignment` was inert on the time row in both views, so a
     * user setting `top` or `bottom` got two rows out of three and no indication why.
     *
     * Two things had to be true at once for that to hide. The shared
     * `.time, .location, .description` rule does read the variable — so grepping for it
     * found a hit and the option looked wired up — but `.time`'s own later rule sets
     * `align-items: center` at equal specificity, and source order wins. And even had it
     * applied, `.time`'s children are `.time-actual` plus a countdown or progress bar, so
     * it would have tilted those and left the icon centered regardless: the icon is one
     * level deeper.
     *
     * These tests are written against the *containers whose children are (icon, text)*,
     * which is the property that actually governs the icon, rather than against a list of
     * selectors someone happened to think of.
     */
    const ICON_ROWS = ['.location', '.description', '.time-actual'];

    it.each(ICON_ROWS)('%s aligns its icon from the configured variable', (sel) => {
      expect(declared(sel, 'align-items')).toBe(
        'var(--calendar-card-event-icon-vertical-alignment)',
      );
    });

    it('the time row itself stays centered, which is a different question', () => {
      // Not an oversight: .time lays out siblings, not the icon. Restoring the variable
      // here would tilt the countdown and still leave the icon centered -- the exact
      // half-fix this test exists to prevent.
      expect(declared('.time', 'align-items')).toBe('center');
    });

    it('no icon row hardcodes the alignment it is supposed to read', () => {
      // The original bug in its general form: a literal value silently shadowing the
      // variable. Asserted across all three rather than only the one that regressed.
      for (const sel of ICON_ROWS) {
        expect(declared(sel, 'align-items')).not.toBe('center');
      }
    });
  });

  describe('date column vertical alignment reaches the date cell', () => {
    /*
     * The sibling of the icon-alignment bug above, and the half nobody guarded. When the
     * icon option
     * was pinned end to end, `date_vertical_alignment` -- the older option the icon one
     * was modeled on -- kept a single assertion on its default value and nothing at all
     * on its wiring.
     *
     * Both ends could therefore be severed with every gate green: `styles.ts` could stop
     * reading the user's config and hardcode a value, or this rule could lose its
     * `vertical-align` outright, and `npm test`, `check:docs`, `build` and `check:bundle`
     * all still passed. The option is documented as controlling how a date sits against
     * its day's events, so either break is silent and plainly visible to the user.
     */
    it('the date cell aligns from the configured variable', () => {
      expect(declared('.date-column', 'vertical-align')).toBe(
        'var(--calendar-card-date-column-vertical-alignment)',
      );
    });

    it('does not hardcode the alignment it is supposed to read', () => {
      // That failure mode in its general form. Worth asserting separately here because
      // `.date-column` is a table cell, whose initial `vertical-align` is `baseline`: a
      // literal `middle` would look like a sensible default and silently pin every
      // list-view row to one alignment.
      expect(declared('.date-column', 'vertical-align')).not.toBe('middle');
    });
  });

  describe('single-declaration invariants', () => {
    it.each(['.event-title', '.summary'])('%s is declared exactly once', (selector) => {
      // Both were split across two blocks at some point, which made the winning
      // value depend on source order. One block per element means a reader sees
      // the whole element in one place.
      expect(rulesFor(selector)).toHaveLength(1);
    });
  });

  describe('the badge/countdown separator, and the specificity it once lost on', () => {
    /*
     * Two declarations that had no guard at all. Both were verified null: setting the reset
     * to 4px, and reverting the badge's own margin to 4px, each left the whole suite green.
     *
     * That is acute here rather than merely untidy, because the rule's own comment records
     * that an EARLIER attempt at this same fix lost on specificity and "silently changed
     * nothing -- a fix that typechecked, built, deployed and did nothing". The documented
     * silent-failure mode was the one with no test.
     */
    it('drops the countdown lead-in when a badge precedes it', () => {
      expect(
        declared(
          '.time .time-actual .allday-badge + .time-text > .time-countdown:first-child',
          'margin-inline-start',
        ),
      ).toBe('0');
    });

    it('keeps the lead-in where an end phrase stands between the badge and the countdown', () => {
      // A multi-day row's time text is its end phrase, a span ahead of the countdown, so the
      // reset is scoped to the countdown that follows the pill alone (backlog item 141).
      expect(
        declared(
          '.time .time-actual .allday-badge + .time-text > .time-countdown',
          'margin-inline-start',
        ),
      ).toBe('');
    });

    it('gives the badge the margin its own comment derives', () => {
      // 5px against the separator dot's 4px on the far side, because a drawn box has no right
      // side bearing where digits do. Pinned so the derivation and the number stay together.
      expect(declared('.allday-badge', 'margin-inline-end')).toBe('5px');
    });

    it('out-ranks the rule the earlier attempt lost to', () => {
      // Specificity, counted as classes: the badge selector must beat
      // `.time .time-actual .time-text > .time-countdown`. Compared rather than asserted as a
      // number, so the check survives either selector being rewritten.
      const classes = (selector: string) => (selector.match(/\.[a-z-]+/g) ?? []).length;

      expect(
        classes('.time .time-actual .allday-badge + .time-text > .time-countdown:first-child'),
      ).toBeGreaterThan(classes('.time .time-actual .time-text > .time-countdown'));
    });

    it('pins the cap-centering padding, not just that trimming happens', () => {
      // The @supports block's own comment spends a paragraph deriving 0.3295em from
      // (1.37 - 0.711) / 2, and nothing held the result: changing it to 0.32em left the suite
      // green. The existing test asserts the properties and the scope, never the value.
      const trim = cardStyles.cssText.slice(cardStyles.cssText.indexOf('text-box-trim: trim-both'));
      expect(trim.slice(0, trim.indexOf('}'))).toContain('padding-block: 0.3295em');
    });
  });

  describe('the all-day badge is sized by its own font, not by the clock icon', () => {
    /*
     * The pill's height was `line-height: calc(var(--calendar-card-icon-size-time, 14px)
     * - 0.12em)` -- pinned to the icon so that the two boxes would line up. That holds only
     * while the two happen to be similar, and they stop being similar the moment anyone
     * touches `time_font_size`, which moves the label and leaves the icon alone. At 20px the
     * label rendered at 17px inside a box still fixed at 14px and spilled out of the shape.
     *
     * The suite could not see it. `list-dom` serializes DOM and a stylesheet change moves no
     * attribute; `allday-badge.test.ts` asserts class names; and every one of them runs at
     * the default `time_font_size`, where the icon-pinned box and the font-derived box give
     * the same answer. This describe block is the reconciliation: it asserts the pill's box
     * is a function of the pill, so re-pinning it to anything that does not scale with the
     * type fails here instead of on someone's dashboard.
     */
    it('does not derive any part of its box from the time icon size', () => {
      // Read `.body` and not the rule object. The first version of this test did
      // `expect(rulesFor('.allday-badge')[0]).not.toContain(...)`, which passes against an
      // object no matter what the CSS says -- it survived a mutation that put the icon
      // variable straight back into this rule, which is the whole thing it exists to stop.
      const body = rulesFor('.allday-badge')[0]?.body ?? '';
      expect(body).not.toBe('');
      expect(body).not.toContain('--calendar-card-icon-size-time');
    });

    it('states its line box and padding in em, so both track the font', () => {
      // em resolves against the badge's own font-size, which is itself an em of the time
      // font -- so the whole pill is one multiplier away from `time_font_size` and needs no
      // key of its own. Measured live: 13.95px at 12px, 23.27px at 20px, 32.59px at 28px,
      // a constant 1.164x of the configured size.
      expect(declared('.allday-badge', 'font-size')).toBe('0.85em');
      expect(declared('.allday-badge', 'line-height')).toBe('1.05');
      expect(declared('.allday-badge', 'padding-block')).toMatch(/^[\d.]+em [\d.]+em$/);
      expect(declared('.allday-badge', 'padding-inline')).toMatch(/em$/);
    });

    it('keeps the label on one line and clips it with an ellipsis', () => {
      // All four are required together and each is load-bearing. Without nowrap French wraps
      // and the text leaves the shape; without overflow: hidden the ellipsis never appears;
      // without max-width the pill has nothing to clip against; without inline-block the
      // ellipsis does not apply at all.
      expect(declared('.allday-badge', 'white-space')).toBe('nowrap');
      expect(declared('.allday-badge', 'overflow')).toBe('hidden');
      expect(declared('.allday-badge', 'text-overflow')).toBe('ellipsis');
      expect(declared('.allday-badge', 'display')).toBe('inline-block');
      expect(declared('.allday-badge', 'max-width')).toBe('100%');
      expect(declared('.allday-badge', 'min-width')).toBe('0');
      // Without border-box, max-width caps the content and the inline padding is added
      // outside it, so a pill clamped to its container is still wider than the container.
      // Measured in a column cell: 1.19px past the right edge, against 12.00px inside it
      // with border-box. The card sets box-sizing per element, not globally, so the default
      // here really is content-box and this is not redundant.
      expect(declared('.allday-badge', 'box-sizing')).toBe('border-box');
    });

    it('keeps a pilled title on the same rhythm as an unpilled one', () => {
      // An inline-block with overflow: hidden takes its baseline from its BOTTOM MARGIN EDGE,
      // not from the text inside it. That rule exists so a scrollable box does not hang its
      // last line into the paragraph below, and here it hung the WHOLE pill above the text
      // baseline: the summary row grew from 22.39px to 31.50px and the gap from the title's
      // text down to the time row went 5.59px -> 11.77px, reported as double spacing.
      //
      // vertical-align: middle re-centers the pill on the text; the negative block margin
      // hands back the height the capsule borrowed, because for an atomic inline the line box
      // measures the margin box. Measured after: the text-to-text gap matches a row with no
      // pill exactly at 14px and 22px, and is within one pixel of it at 18px and 28px, which
      // is line-box snapping rather than the rule.
      //
      // Both are asserted because either alone leaves most of the gap: middle on its own gets
      // 11.77px to 7.97px against a 5.59px target.
      expect(declared('.allday-title-pill', 'vertical-align')).toBe('middle');

      const pull = declared('.allday-title-pill', 'margin-block');
      expect(pull).toMatch(/^-[\d.]+em$/);

      // In em, so it tracks event_font_size the way the pill it corrects does. A px value
      // would be right at one size and wrong at every other.
      expect(declared('.allday-title-pill', 'padding-block')).toMatch(/em$/);

      // The badge is a flex item of .time-actual, not an inline, so none of this applies to
      // it -- and applying it would misalign it against the clock icon.
      expect(declared('.allday-badge', 'vertical-align')).toBe('');
      expect(declared('.allday-badge', 'margin-block')).toBe('');
    });

    it('keeps its capsule radius, so a clipped pill is still a pill', () => {
      // The degrade at a very narrow column is a pill reading a few characters and an
      // ellipsis -- not a rectangle, and not nothing.
      expect(declared('.allday-badge', 'border-radius')).toBe('999px');
    });
  });

  describe('the two badge positions share one pill', () => {
    /*
     * `allday_badge` names a position and `allday_badge_style` names a treatment, so the
     * five treatments have to mean the same thing at both. The stylesheet does that by
     * declaring the box and the color derivations ONCE against both selectors, and giving
     * each position only the type decisions that genuinely differ.
     *
     * The list below is ALLDAY_BADGE_STYLES itself, not a second copy of it, so a sixth
     * treatment added there and given no rule fails here instead of rendering unstyled.
     *
     * It was a hand-written literal of the same five when first written, and the comment
     * above it claimed exactly the property it did not have. Planting a sixth treatment in
     * the constant left the WHOLE suite green at 3195 passed -- only `check:docs` noticed,
     * and that only because it reconciles the docs table against the constant. This is the
     * `Object.keys(TABLE)` trap wearing a different hat: a literal that duplicates a table
     * reads as a reconciliation and is one only by coincidence, for as long as nobody edits
     * the table.
     */
    it.each(Helpers.ALLDAY_BADGE_STYLES)(
      'declares %s once, under a name tied to neither position',
      (style) => {
        // A treatment class named for one position would either be a lie at the other or
        // force a duplicate rule -- and a duplicate is how a treatment ends up correct in
        // the time row and stale on the title.
        expect(rulesFor(`.allday-pill-${style}`).length).toBeGreaterThan(0);
        expect(rulesFor(`.allday-badge-${style}`)).toHaveLength(0);
        expect(rulesFor(`.allday-title-pill-${style}`)).toHaveLength(0);
      },
    );

    it('declares a rule for exactly the treatments that exist, and no others', () => {
      // The it.each above iterates ALLDAY_BADGE_STYLES, which closes the ADDITION direction
      // -- a sixth treatment with no rule fails it. It cannot close removal: the loop is
      // derived from the table under test, so deleting a member deletes the assertion rather
      // than failing it. Removing 'subtle' took this file from 92 tests to 91 with ZERO
      // failures, leaving `.allday-pill-subtle` in the stylesheet as dead CSS.
      //
      // Comparing the two SETS closes both directions at once, and is the shape the rest of
      // this branch already uses. Scanning for the class pattern rather than looking each one
      // up is what makes an orphaned rule visible.
      const declared = new Set(
        [...cardStyles.cssText.matchAll(/\.allday-pill-([a-z]+)/g)].map((m) => m[1]),
      );

      expect([...declared].sort()).toEqual([...Helpers.ALLDAY_BADGE_STYLES].sort());
    });

    it('spreads the four across two shapes, and reaches every color through a token', () => {
      // Nothing read a treatment's OWN declarations before this, in either direction, so the
      // scale's shape was unpinned: which treatments draw a ring and which draw a wash were
      // facts about the stylesheet that no test could see.
      //
      // The pairing is the design. `allday_badge_style` names a SHAPE and
      // `allday_badge_color` names the color it is drawn in, so two rings (outline, tinted)
      // and two washes (subtle, filled is the solid) each come in every color rather than
      // one shape owning the accent-free look. Until 4.2 that look was a sixth class called
      // `neutral`, so exactly one shape could be had without an accent -- and which one that
      // was changed twice in an evening, because there was only ever room for one.
      //
      // Pinned as a whole table by value, so a reversal is as loud as an addition.
      const shapeOf = (style: string) => {
        const ring = declared(`.allday-pill-${style}`, 'box-shadow');
        const fill = declared(`.allday-pill-${style}`, 'background-color');
        return {
          ring: ring !== '' && ring !== 'none',
          fill: fill !== '' && fill !== 'transparent',
        };
      };

      expect(Object.fromEntries(Helpers.ALLDAY_BADGE_STYLES.map((s) => [s, shapeOf(s)]))).toEqual({
        outline: { ring: true, fill: false },
        subtle: { ring: false, fill: true },
        tinted: { ring: true, fill: true },
        filled: { ring: false, fill: true },
      });
    });

    it('lets no treatment reach the accent except through a token', () => {
      // This is what makes the color axis one block rather than four. Every treatment reads
      // --badge-ink, --badge-wash or --badge-solid, so `allday_badge_color` switches the
      // source by redefining three properties in one place and no shape rule has to know a
      // source exists. A rule that named --calendar-card-event-accent directly would keep
      // working in the default color and silently ignore the other two, which is a failure
      // no rendering test would catch either: the accent IS the default.
      //
      // outline and filled are the two that did name it, and are the reason this exists.
      for (const style of Helpers.ALLDAY_BADGE_STYLES) {
        const body = rulesFor(`.allday-pill-${style}`)
          .map((r) => r.body)
          .join('');

        // The control: an empty body would satisfy the assertion below by having nothing in
        // it to object to.
        expect(body.length, style).toBeGreaterThan(0);
        expect(body, style).not.toContain('--calendar-card-event-accent');
      }

      // And the tokens themselves must still be defined FROM the accent, or the indirection
      // above would be satisfied by a stylesheet that had lost the accent altogether.
      expect(declared('.allday-badge', '--badge-solid')).toContain(
        'var(--calendar-card-event-accent)',
      );
    });

    it('draws tinted ring and outline ring in the same color, from the same token', () => {
      // 🚨 Written as `currentColor`, a ring takes its rule's own `color`, the legibility mix, and
      // reads as the wrong color against the event's vertical bar, which is the raw accent and
      // sits four pixels away. Reported from a live card. So this reconciles the RESOLVED color
      // rather than the text of the declaration.
      //
      // A ring is a boundary nobody reads, so it belongs with the bar; the LABEL is read and
      // takes the mix.
      const ringToken = (style: string) => {
        const shadow = declared(`.allday-pill-${style}`, 'box-shadow');
        if (shadow === 'inset 0 0 0 1px currentColor') {
          // currentColor means "whatever this rule's own color is".
          return declared(`.allday-pill-${style}`, 'color');
        }
        return shadow.replace('inset 0 0 0 1px ', '');
      };

      expect(ringToken('tinted')).toBe(ringToken('outline'));
      // And it is the RAW token, not the mixed one -- the same value the vertical bar draws.
      expect(ringToken('tinted')).toBe('var(--badge-solid)');

      // The label deliberately does NOT follow: raw accent as text on the wash measures
      // 2.33:1 on the default blue against 6.11:1 for the mix, and on the card itself, inside
      // outline, 3.26:1 against 8.66:1 (backlog item 943). So the two halves of each rule answer
      // to different constraints.
      for (const style of ['subtle', 'outline', 'tinted']) {
        expect(declared(`.allday-pill-${style}`, 'color'), style).toBe('var(--badge-ink)');
      }
    });

    it('points all three tokens at the row ink for the text color source', () => {
      // `allday_badge_color: text` is the one source that cannot be resolved to a color
      // before the render, because it is whatever the pill is nested in -- the time color on
      // the time row, the title color on the title. The renderer publishes that as
      // --badge-source and this block points the three tokens at it. A source that redefined
      // only two would leave one treatment drawing the accent beside two that did not.
      const selector = '.allday-badge.allday-source-text';
      for (const token of ['--badge-ink', '--badge-wash', '--badge-solid']) {
        expect(declared(selector, token), token).toContain('var(--badge-source)');
      }

      // Both positions, from one rule, for the same reason every other badge rule names both.
      const shared = RULES.filter(
        (r) =>
          r.selectors.includes('.allday-badge.allday-source-text') &&
          r.selectors.includes('.allday-title-pill.allday-source-text'),
      );
      expect(shared).toHaveLength(1);

      // 🚨 --badge-source is a published token and NOT currentColor, and the difference is
      // `filled`. currentColor resolves against the element's own computed color -- the
      // thing the treatments SET -- so filled, which deliberately sets a CONTRASTING ink,
      // would resolve its own ground to its own ink and draw a pill filled with the color of
      // its letters. There is no ordering fix: currentColor always names the final computed
      // value. The other three get away with it only because each sets `color` to the
      // inherited value anyway.
      expect(shared[0].body).not.toContain('currentColor');

      // The ink is the source EXACTLY, where the accent path mixes 45% into the primary text
      // color for legibility. That mix's job is to make a NAMED color readable against the
      // card; for the color the row is already painted in it is identity, and running it
      // anyway would draw the label darker than the time beside it.
      expect(declared(selector, '--badge-ink')).toBe('var(--badge-source)');

      // The wash is alpha, not a mix into the card: it composites over whatever is behind the
      // pill, so under event_background_opacity it deepens the tinted row evenly instead of
      // punching a near-card-background hole in it.
      expect(declared(selector, '--badge-wash')).toContain('transparent');
      expect(declared(selector, '--badge-wash')).not.toContain('--calendar-card-background-color');
    });

    it('gives both positions the same box, declared once', () => {
      // rulesFor matches a selector LIST, so this passes only while one rule names both.
      // Two rules that happen to agree today would satisfy a per-selector check and drift
      // apart on the next edit.
      const shared = RULES.filter(
        (r) => r.selectors.includes('.allday-badge') && r.selectors.includes('.allday-title-pill'),
      );
      expect(shared.length).toBeGreaterThan(0);

      // line-height and padding-block are deliberately NOT in this list -- see the test
      // below, which asserts they differ and says why.
      for (const prop of [
        'display',
        'box-sizing',
        'max-width',
        'min-width',
        'white-space',
        'overflow',
        'text-overflow',
        'border-radius',
      ]) {
        expect(declared('.allday-badge', prop), prop).not.toBe('');
        expect(declared('.allday-title-pill', prop), prop).toBe(declared('.allday-badge', prop));
      }
    });

    it('uppercases the label but never the title', () => {
      // The time badge draws the localized words for "all day" -- a tag, so it is set small,
      // spaced and uppercased. The title pill draws the USER'S OWN WORDS: an event called
      // "Dentist" is not called "DENTIST", and forcing the case would mangle every language
      // that carries meaning in it.
      expect(declared('.allday-badge', 'text-transform')).toBe('uppercase');
      expect(declared('.allday-title-pill', 'text-transform')).toBe('');
      expect(declared('.allday-title-pill', 'letter-spacing')).toBe('');
    });

    it('shrinks the title pill less than the tag, and both relatively', () => {
      /*
       * Both positions step down from the text around them, for different reasons and by
       * different amounts. The badge is a TAG -- one short uppercase label -- and takes the
       * full 0.85em. The title pill holds the user's own prose, so it stops at 0.95em, enough
       * to stop competing with the title it wraps without becoming hard to read.
       *
       * Pinned as an ORDERING rather than only as two values, so the relationship survives
       * anyone retuning either number: the pill must never shrink as far as the tag. Both
       * must stay relative, because every other length in those rules is em of the element's
       * own font -- an absolute value would freeze the pill while event_font_size moved.
       */
      const badge = declared('.allday-badge', 'font-size');
      const pill = declared('.allday-title-pill', 'font-size');
      expect(badge).toBe('0.85em');
      expect(pill).toBe('0.95em');
      for (const [name, value] of [
        ['badge', badge],
        ['pill', pill],
      ] as const) {
        expect(value, name).toMatch(/em$/);
      }
      expect(Number.parseFloat(pill)).toBeGreaterThan(Number.parseFloat(badge));
      expect(Number.parseFloat(pill)).toBeLessThan(1);
    });

    it('does not pull the title pill outside its row', () => {
      // It used to. A negative inline margin of exactly the pill's own padding put the TEXT
      // on the same optical line as every other event's title, which reads well in isolation
      // and was wrong in place: the pill then began further left than anything else in the
      // card, and the container clipped its leading curve.
      //
      // The pill's BOX aligns with the row instead, and the text inside it sits indented by
      // the padding. That is what Apple Calendar does, and it is the trade the maintainer
      // chose once he saw the clipping. Measured live: pill box x=565.5 against a plain
      // title's x=565.5 -- the same edge.
      expect(declared('.allday-title-pill', 'margin-inline-start')).toBe('');
      expect(declared('.allday-title-pill', 'padding-inline')).not.toBe('');
    });

    it('gives the title pill a taller box than the badge, for emoji', () => {
      // The badge wraps one uppercase label; the title wraps the user's own words, which in
      // a calendar very often start with an emoji. An emoji is drawn to a larger box than a
      // Latin glyph and overflows a 1.05 line box at both ends, so at the badge's 0.32em of
      // padding it touched the pill's border -- reported by the maintainer against a live
      // card. Asserted as an inequality on the sum rather than as two magic numbers, so the
      // reason survives a retune.
      // padding-block takes one value for both sides or two for top and bottom, so a naive
      // sum reads a symmetric box as half its height -- which is exactly how this test first
      // reported the taller title pill as the shorter one, at 1.37 against 1.37.
      const block = (v: string) => {
        const parts = v.split(' ').map(parseFloat);
        return parts.length === 1 ? parts[0] * 2 : parts[0] + parts[1];
      };
      const badgeBox =
        parseFloat(declared('.allday-badge', 'line-height')) +
        block(declared('.allday-badge', 'padding-block'));
      const titleBox =
        parseFloat(declared('.allday-title-pill', 'line-height')) +
        block(declared('.allday-title-pill', 'padding-block'));

      expect(titleBox).toBeGreaterThan(badgeBox);
      // ...but only a little. The maintainer asked for headroom, not a different shape.
      expect(titleBox).toBeLessThan(badgeBox * 1.25);
    });

    it('centers the badge on its caps where the browser can, and on the em square otherwise', () => {
      // The fallback padding is asymmetric because an uppercase label leaves the em square's
      // descender depth empty, so the caps sit high in it. That correction is a measured font
      // constant and it removes the AVERAGE error, but not the per-size scatter: the browser
      // snaps the baseline to a whole CSS pixel, which is a sawtooth of up to half a pixel
      // that no em-valued padding can flatten.
      //
      // text-box-trim removes the cause rather than compensating for it -- it trims the line
      // box to the cap height and the alphabetic baseline, so symmetric padding then centers
      // the ink itself. Measured across fourteen sizes from 12px to 48px at 8x device scale:
      // mean residual +0.027em before, +0.006em after, worst case halved.
      //
      // The title pill must NOT take it: its content is mixed case with descenders and emoji,
      // where the em square is the right thing to center and cap-to-baseline is not.
      const css = cardStyles.cssText;
      expect(css).toContain('text-box-trim: trim-both');
      expect(css).toContain('text-box-edge: cap alphabetic');

      const supports = css.slice(css.indexOf('text-box-trim: trim-both') - 400);
      const block = supports.slice(0, supports.indexOf('}', supports.indexOf('text-box-edge')));
      expect(block).toContain('@supports');
      expect(block).toContain('.allday-badge');
      expect(block).not.toContain('.allday-title-pill');

      // The fallback keeps its asymmetry, so a browser without trim is still corrected.
      const [top, bottom] = declared('.allday-badge', 'padding-block').split(' ').map(parseFloat);
      expect(top).toBeGreaterThan(bottom);

      // And the title pill's stays symmetric, because mixed-case text needs no correction.
      const title = declared('.allday-title-pill', 'padding-block').split(' ');
      expect(title).toHaveLength(1);
    });

    it('reaches the title pill from the OKLCH enhancement, not just the badge', () => {
      // The chroma-recovery blocks redefine --badge-ink and --badge-wash. Naming only
      // .allday-badge there would leave the title pill on the sRGB fallback: visibly a
      // different color from the time badge on the same card, in the same treatment, with
      // nothing in either rule to say why.
      //
      // Scanned out of the raw text rather than through `rulesFor`, and that is not a
      // shortcut. `scanRules` deliberately skips at-rules, so RULES contains no rule nested
      // inside an @supports block -- the first version of this test used it, counted only
      // the top-level base rule, and reported one site where there are three. A gate that
      // cannot see the thing it is gating fails in whichever direction its threshold
      // happens to point.
      const sites = [...cardStyles.cssText.matchAll(/--badge-ink\s*:/g)].map((m) => {
        const before = cardStyles.cssText.slice(0, m.index);
        const open = before.lastIndexOf('{');
        const prelude = before.slice(before.lastIndexOf('}', open) + 1, open);
        return prelude;
      });

      // Base, its fallback where color-mix() is unknown, both OKLCH tiers, and the text color
      // source. The last one is why the count is stated rather than merely bounded: it redefines
      // the same two tokens at (0,2,0) from outside any @supports, and a source block that named
      // only one position would put the title pill on the accent while the time badge followed
      // the row -- the same failure this test was written for, arriving down the other axis.
      expect(sites).toHaveLength(5);
      for (const prelude of sites) {
        expect(prelude).toContain('.allday-badge');
        expect(prelude).toContain('.allday-title-pill');
      }
    });
  });

  /** What a pinned box paints under its content (`styles/pinned.ts`). */
  const ground = (selector: string) => declared(selector, 'background-color');
  const GROUND = 'var(--calendar-card-pinned-ground, transparent)';

  describe('the ground under what stays while the rest scrolls (backlog item 928)', () => {
    const flat = (value: string) => value.replace(/\s+/g, ' ');

    it('goes on under each pinned box only once something has scrolled under it', () => {
      // At rest a see-through card shows no solid strip. By value: a box missing here is one what
      // scrolls shows through.
      const rule = RULES.find((r) => r.body.includes('--calendar-card-pinned-ground:'))!;
      // The color the scroller read off the card (edge-fade.ts), or the card's own until then: one
      // color, so nothing in it can void another layer or repeat a size list.
      expect(flat(rule.body)).toContain(
        '--calendar-card-pinned-ground: var( --calendar-card-ground, ' +
          'var(--calendar-card-background-color, var(--card-background-color)) );',
      );
      const under = '.content-container[data-scrolled-under] ';
      const beside = '.content-container[data-scrolled-beside] ';
      expect(rule.selectors.map(flat)).toEqual([
        `${under}.grid-head[data-pinned='alone']`,
        `${under}.grid-allday-row[data-pinned]`,
        `${under}.column-grid[data-pinned] .column-day-header`,
        `${under}.column-grid[data-pinned] > .lane-band`,
        `${under}.column-grid[data-pinned] > .lane-corner`,
        `${under}.lane-heads[data-pinned]`,
        // And while a turn takes the days of a List through under them.
        '.days-run[data-turns] > .lane-heads',
        `${under}.month-container:not(.month-narrow) > .month-weekdays[data-pinned]`,
        '.month-days-day[data-pinned] .month-day-list-heading',
        `${beside}.grid-axis`,
        `${beside}.axis-pinned > .grid-head::before`,
        `${beside}.axis-pinned > .grid-allday-row::before`,
        `${beside}.column-grid > .lane-header`,
        `${beside}.column-grid > .lane-corner`,
        `${beside}.lane-heads > .lane-corner`,
        `${beside}.lane-day > .date-column`,
      ]);
      // And each of them paints it, or what it draws around itself does.
      const paints = RULES.filter((r) =>
        /background[^;]*--calendar-card-pinned-ground, transparent/.test(r.body),
      )
        .flatMap((r) => r.selectors)
        .map(flat);
      expect(paints.filter((s) => !/:hover|data-add-pressed/.test(s))).toEqual([
        ".grid-head[data-pinned='alone']",
        '.grid-allday-row[data-pinned]',
        '.column-grid[data-pinned] > .day-column .column-day-header::before',
        '.column-grid.with-lanes[data-pinned] > .lane-band',
        '.month-day-list-heading',
        '.month-container:not(.month-narrow) > .month-weekdays[data-pinned]',
        'ha-card.days-scroll .column-grid.with-lanes:not(.names-over) > .lane-header',
        'ha-card.days-slide .column-grid.with-lanes:not(.names-over) > .lane-header',
        '.column-grid.with-lanes > .lane-corner',
        '.lane-matrix-scrolls > .lane-day > .date-column',
        '.lane-matrix-scrolls > .lane-heads > .lane-corner',
        '.lane-matrix > .lane-heads[data-pinned]',
        '.lane-matrix-scrolls > .lane-day > .date-column::before',
        '.lane-matrix-scrolls > .lane-day > .date-column::after',
        '.lane-matrix-scrolls > .lane-heads > .lane-corner::after',
        'ha-card.days-scroll .grid-container > .grid-axis',
        'ha-card.days-scroll .grid-container.axis-pinned > .grid-head::before',
        'ha-card.days-scroll .grid-container.axis-pinned > .grid-allday-row::before',
        '.slides > .grid-axis',
        '.slides > .grid-head::before',
        '.slides > .grid-allday-row::before',
        // A day of Day Cards on its way, whose date can't use the band's.
        '.content-container[data-scrolled-under] > .column-grid.slides.with-lanes[data-pinned] ' +
          "> .day-column[style*='will-change'] .column-day-header::before",
        '.month-foot.away',
        '.month-fold::after',
      ]);
      expect(CSS).not.toContain('animation-timeline: scroll(');
    });

    it('goes on under the buttons over the list under the month too (backlog item 1015)', () => {
      // Behind the button's tint, which a hover and a press change: the foot has the stacking context.
      expect(declared('.month-foot', 'z-index')).toBe('2');
      expect(declared('.month-fold::after', 'z-index')).toBe('-1');
      expect(declared('.month-fold', 'z-index')).toBe('');
      // Never in a list with the rest: a browser without :has() drops a list whole, and each pinned
      // row's ground with it (Chrome 92 to 104).
      const on = RULES.filter((r) => r.body.includes('--calendar-card-pinned-ground:'));
      // All of each list, which the split above takes apart inside an :is() as well.
      const lists = on.map((r) => flat(r.selectors.join(', ')));
      expect(lists.filter((list) => list.includes(':has('))).toEqual([
        '.month-under:has(> .month-side .month-days-day:is([data-pinned], [data-turns])) > .month-foot',
      ]);
      expect(flat(CSS)).toContain('@supports not selector(:has(a)) { .month-foot {');
    });

    it('makes what covers rows at rest opaque by itself, however a theme writes its colors (backlog item 1015)', () => {
      const covers = ['.month-return', '.list-show-all', '.grid-lane-says > div'];
      const card = 'var(--calendar-card-background-color, var(--card-background-color))';
      for (const cover of covers) {
        // Over black or white, the page's color.
        const layers = declarations(cardStyles.cssText).filter(
          (d) => d.selectors.includes(cover) && /^background/.test(d.property),
        );
        const page =
          'linear-gradient( var(--calendar-card-ground-under, var(--primary-background-color, transparent)) 0 0 )';
        // The scheme's own color by itself, which a text color that is none can't void with the rest.
        expect(layers.map((d) => [d.at.length > 0, d.property, flat(d.value)])).toEqual([
          [false, 'background-color', 'Canvas'],
          [false, 'background-image', page],
          [
            true,
            'background-image',
            `${page}, linear-gradient(lab(from var(--calendar-card-cover-ink) round(up, 50 - l, 100) 0 0 / 1) 0 0)`,
          ],
          [true, 'background-image', 'none'],
        ]);
        // And over that the card's own, on a layer of its own: as it is written, since in one with the
        // page's color a theme's image or shorthand would void both.
        expect(declared(`${cover}::before`, 'background')).toBe(card);
        expect(declared(`${cover}::before`, 'z-index')).toBe('-1');
        expect(declared(cover, 'isolation')).toBe('isolate');
      }
      // Read on the color its words are in, the accent for Show all.
      const inks = declarations(cardStyles.cssText).filter(
        (d) => d.property === '--calendar-card-cover-ink',
      );
      expect(inks.map((d) => [d.selectors, d.value])).toEqual([
        [covers, 'var(--primary-text-color, CanvasText)'],
        [['.list-show-all'], 'var(--primary-color, CanvasText)'],
      ]);
      expect(declared('.list-show-all', 'color')).toBe('var(--primary-color)');
      expect(declared('.month-return', 'position')).toBe('relative');
      // That layer lies over the button's border, so it draws it.
      expect(declared('.month-return', 'border')).toBe('1px solid transparent');
      expect(declared('.month-return::before', 'border')).toBe('1px solid var(--divider-color)');
    });

    it('reaches two pixels under each row a fade begins at, where the two round apart', () => {
      // A row's foot and the fade's start are rounded to the screen's pixels each for itself, and
      // what scrolls showed between them in one position of two (backlog item 997).
      const reach = `0 2px ${GROUND}`;
      const reaches = [cardStyles, datesStyles]
        .flatMap(({ cssText }) => declarations(cssText))
        .filter(({ property, value }) => property === 'box-shadow' && value === reach)
        .flatMap(({ selectors }) => selectors);
      expect(reaches).toEqual([
        ".grid-head[data-pinned='alone']",
        '.grid-allday-row[data-pinned]',
        '.column-grid[data-pinned] > .day-column .column-day-header::before',
        '.column-grid.with-lanes[data-pinned] > .lane-band',
        '.lane-matrix > .lane-heads[data-pinned]',
        '.content-container[data-scrolled-under] > .column-grid.slides.with-lanes[data-pinned] ' +
          "> .day-column[style*='will-change'] .column-day-header::before",
      ]);
      // Every month in Dates has a name, and only the one at the edge has a fade under it: there a
      // strip of its own stays, so no other covers the focus ring of the row right under it.
      const dates = declarations(datesStyles.cssText);
      const strip = Object.fromEntries(
        dates
          .filter(({ selectors }) => selectors.includes('.year-list::before'))
          .map(({ property, value }) => [property, value]),
      );
      expect(strip).toMatchObject({
        position: 'sticky',
        top: 'calc(var(--calendar-card-pinned-head-height, 2px) - 2px)',
        height: '4px',
        margin: '0 -8px -4px',
        'background-color': GROUND,
      });
      expect(dates.some(({ property }) => property === 'box-shadow')).toBe(false);
      // Its ground comes with the first pixel that lies under the name, as the name's own does.
      expect(
        dates.filter(({ property }) => property === '--calendar-card-pinned-ground')[0].selectors,
      ).toEqual([
        '.content-container[data-scrolled-under] .year-list::before',
        '.content-container[data-scrolled-under] .year-dates-name',
      ]);
      // Under a wide month's weekdays their rule comes first; with lanes the band has the headers'.
      const month =
        '.content-container[data-scrolled-under] ' +
        '.month-container:not(.month-narrow) > .month-weekdays[data-pinned]';
      expect(flat(declared(month, 'box-shadow')!)).toBe(
        '0 1px 0 var(--calendar-card-month-header-rule), ' + `0 3px 0 ${GROUND}`,
      );
      expect(
        declared(
          '.column-grid.with-lanes[data-pinned] > .day-column .column-day-header::before',
          'box-shadow',
        ),
      ).toBe('none');
    });
  });

  describe('an opened day’s facts beside its date', () => {
    it('wrap away whole where there is no room, the first of them too', () => {
      // A flex line keeps its first item however little room it has, so the week number was cut
      // under the way back (backlog item 1003). What stands first takes no room, and the gap before
      // the first of them goes with it, or it would cut the date by as much.
      expect(declared('.day-facts', 'flex-wrap')).toBe('wrap');
      expect(declared('.day-facts', 'height')).toBe('var(--calendar-card-heading-control, 24px)');
      expect(declared('.day-facts', 'gap')).toBe('0 10px');
      expect(declared('.day-facts::before', 'content')).toBe("''");
      expect(declared('.day-facts::before', 'width')).toBe('0');
      expect(declared('.day-facts::before', 'margin-inline-end')).toBe('');
      expect(declared('.toolbar-day', 'gap')).toBe('');
    });

    it('stand beside a way back whose arrow alone is a target for a finger', () => {
      expect(declared('.day-way-back.brief', 'min-width')).toBe('36px');
    });

    it('leave a date larger than the card’s width a second line rather than cut it', () => {
      expect(declared('.toolbar-heading.wraps .toolbar-month-label', 'white-space')).toBe('normal');
      expect(declared('.toolbar-month-label', 'white-space')).toBe('nowrap');
      // Two lines of its own text, with a shorter day's on the first, so what is under them stays.
      const kept = '.toolbar-heading.two-lines .toolbar-month';
      expect(declared('.toolbar-month', 'line-height')).toBe('1.2');
      expect(declared(kept, 'min-height')).toBe('calc(2.4 * var(--calendar-card-text-em, 1em))');
      expect(declared(kept, 'align-content')).toBe('start');
    });

    it('keep the week number’s pill within the line, whatever size the weeks have', () => {
      // 1.5em tall, it was cut at its foot from 17px on. A size of its own, since a cap on the
      // author's would be invalid for a keyword such as x-large.
      expect(declared('.day-facts > .week-number', 'font-size')).toBe('12px');
      expect(declared('.week-number', 'height')).toBe('1.5em');
    });
  });

  describe('a narrow month’s first and last column', () => {
    it('are cut in the card’s padding, where an enlarged number’s box ends', () => {
      // In enlarged text a number's box is wider than its day. Whatever cuts it gives the room back
      // inside, so no day moves.
      const reach = 'var(--calendar-card-month-reach)';
      const area = '.month-view .content-container:has(.month-narrow)';
      expect(declared(area, '--calendar-card-month-reach')).toBe('8px');
      expect(declared(area, 'box-sizing')).toBe('border-box');
      expect(declared(area, 'width')).toBe(`calc(100% + 2 * ${reach})`);
      expect(declared(area, 'margin-inline')).toBe(`calc(-1 * ${reach})`);
      expect(declared(area, 'padding-inline')).toBe(reach);
      const or = 'var(--calendar-card-month-reach, 0px)';
      expect(declared('.month-narrow > .month-weeks', 'margin-inline')).toBe(`calc(-1 * ${or})`);
      expect(declared('.month-narrow > .month-weeks', 'padding-inline')).toBe(or);
      expect(declared('.month-track-weeks', 'inset-inline')).toBe(or);
    });
  });

  describe('the grid view box model', () => {
    it("gives a block's detail rows its whole width, as its title and time already have", () => {
      // The 12px end gutter list and column view keep on .location and .description took 12px
      // of a narrow lane from the words and none from the title or the time above them, so
      // "Bring" broke as "Brin" / "g" in a lane it fits, in Chromium, WebKit and Firefox.
      for (const row of ['.location', '.description', '.event-weather']) {
        expect(declared(`.grid-event-disclosure ${row}`, 'margin-inline-end')).toBe('0');
      }
      // List and column view keep the gutter.
      expect(declared('.description', 'margin-inline-end')).toBe('12px');
      expect(declared('.time-location .event-weather', 'margin-inline-end')).toBe('12px');
    });

    it('composes a block from its placement and its per-edge clearance', () => {
      // The half `grid-dom.test.ts` structurally cannot see. The renderer writes four
      // custom properties at most and never `top` or `height`, so what a browser resolves
      // exists only here — and it exists only if all four names agree across two files.
      //
      // Compared as one map rather than four assertions, because the failure this guards
      // is a name drifting on one side: an unknown custom property resolves to nothing,
      // the whole `calc()` becomes invalid at computed-value time, and every block in the
      // grid collapses to `top: auto` — which reads as a broken renderer rather than as a
      // typo in a stylesheet.
      const gap = 'var(--calendar-card-grid-event-gap)';
      const ruleWidth = 'var(--calendar-card-grid-rule-width)';
      // Prettier wraps a long `calc()` and pads inside the brackets when it does — a
      // three-term height comes back as `var( --name )` and a two-term one does not — so
      // bracket padding is normalized away. Runs of whitespace collapse to ONE space
      // rather than to nothing, deliberately: `calc(a -b)` is invalid CSS and stripping
      // every space would make this assertion blind to exactly that.
      const spacing = (value: string) =>
        value.replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')');

      expect({
        above: spacing(declared('.grid-event', '--calendar-card-grid-block-gap-above')),
        below: declared('.grid-event', '--calendar-card-grid-block-gap-below'),
        floor: declared('.grid-event', '--calendar-card-grid-block-floor'),
        minimum: declared('.grid-event', '--calendar-card-grid-block-min-height'),
        minHeight: declared('.grid-event', 'min-height'),
        maxHeight: declared('.grid-event', 'max-height'),
        top: spacing(declared('.grid-event', 'top')),
        height: spacing(declared('.grid-event', 'height')),
      }).toEqual({
        // Asymmetric on purpose, and the asymmetry is the fix rather than an oversight: an
        // hour rule is painted DOWNWARD from its boundary, so a block one gap past that
        // boundary lands on the rule's underside with no background between them, while
        // the next rule starts a gap after the block ends and that side already reads.
        // Measured on the deployed build at one device pixel per CSS pixel — the rule
        // painted at row 711 and the block's first row was 712, against a clear row 758
        // under a block ending at 757.
        above: `calc(${gap} + ${ruleWidth})`,
        // The default IS the clearance, so an edge the event owns says nothing and a
        // clipped one writes `0px` over this.
        below: gap,
        // Named, because a stacked block restates this clamp in container units to line its
        // copy of the hour rules up with the real ones; see `.grid-event-raised`.
        floor: '14px',
        minimum: 'min(var(--calendar-card-grid-block-floor), 100%)',
        minHeight: 'var(--calendar-card-grid-block-min-height)',
        maxHeight: '100%',
        top: 'clamp(0px, calc(var(--calendar-card-grid-block-top) + var(--calendar-card-grid-block-gap-above)), calc(100% - var(--calendar-card-grid-block-min-height)))',
        height:
          'calc(var(--calendar-card-grid-block-height) - var(--calendar-card-grid-block-gap-above) - var(--calendar-card-grid-block-gap-below))',
      });

      // Reconciled rather than restated. The width a block clears above has to be the
      // width the gradients actually paint, so both ends are read here: a literal `1px`
      // returning to either one would leave them free to drift while a declaration-only
      // assertion stayed green. Four occurrences within `background-image` alone — a start
      // and a stop position in each of the two gradients — so the mask below, which names
      // the same property for its own reason, cannot pad the count.
      const painted = declared('.grid-rules', 'background-image');

      expect(painted, 'no background-image on .grid-rules').not.toBe('');
      // The width itself is NOT declared here any more: it is `hour_line_width`, written
      // on `.grid-container` by the renderer, so a declaration in the stylesheet would be
      // a fourth opinion and would win over nothing. `grid-dom.test.ts` pins the write.
      expect(declared('.grid-container', '--calendar-card-grid-rule-width')).toBe('');
      expect(painted.match(/var\(--calendar-card-grid-rule-width\)/g)).toHaveLength(4);
      expect(painted).not.toContain('+ 1px');
      // ...and the rule closing the body at `end_time` reads the same property, so
      // "matching the hour rules" is one value read twice rather than a literal.
      expect(declared('.grid-boundary-body-end', 'height')).toBe(
        'var(--calendar-card-grid-rule-width)',
      );

      // The floor that catches a block shorter than its own two gaps: the height resolves
      // negative, CSS clamps it to zero, and this is what is left.
      expect(declared('.grid-event', 'min-height')).toBe(
        'var(--calendar-card-grid-block-min-height)',
      );
    });

    it('keeps positioned event boxes inside their percentage geometry', () => {
      // happy-dom cannot prove the 17:00 pixel edge is aligned with the 17:00 rule; it
      // does not do layout. What this stylesheet gate can prove is the declaration that
      // makes the browser include padding and borders inside the height emitted by the
      // grid renderer, rather than adding them below it.
      expect(declared('.grid-event', 'box-sizing')).toBe('border-box');
    });

    it('keeps all-day banners inside their grid tracks', () => {
      // Same failure class as `.grid-event`: the card does not set global box sizing, so
      // a padded banner is content-box unless this rule says otherwise.
      expect(declared('.grid-banner', 'box-sizing')).toBe('border-box');
    });

    it('paints the grid in the one order its rules depend on', () => {
      // A ladder, not five independent numbers, and the rung that matters is the band's:
      // the vertical day rules run through the all-day row, so a spanning banner has to
      // paint over them or it reads as chopped into days. That was previously prevented
      // by keeping the rules out of the band entirely, and `grid-dom.test.ts` now asserts
      // they cross it — so this is the other half of that claim.
      //
      // Compared as a whole map so a rung leaving fails as loudly as one changing: a
      // per-selector assertion cannot notice a `z-index` being deleted from a rule that
      // still exists.
      const ladder = Object.fromEntries(
        ['.grid-separator', '.grid-allday-band', '.grid-boundary'].map((selector) => [
          selector,
          declared(selector, 'z-index'),
        ]),
      );

      expect(ladder).toEqual({
        '.grid-separator': '1',
        '.grid-allday-band': '2',
        '.grid-boundary': '3',
      });

      // The blocks sit below the rules by being positioned rather than by a z-index, so
      // the ladder above is only meaningful while this stays a positioned element.
      expect(declared('.grid-day-body', 'position')).toBe('relative');
      // ...and the tints and the hour lines sit below everything by carrying neither.
      expect(declared('.grid-weekend', 'z-index')).toBe('');
      expect(declared('.grid-today', 'z-index')).toBe('');
      expect(declared('.grid-rules', 'z-index')).toBe('');
      // Today's now line and its dot are drawn over the blocks and the day rules, and take no
      // press; the line over the rule closing the hours too, which it falls on in the last minute.
      expect(declared('.grid-now-line', 'z-index')).toBe('3');
      expect(declared('.grid-now-dot', 'z-index')).toBe('2');
      for (const part of ['.grid-now-line', '.grid-now-dot']) {
        expect(declared(part, 'position'), part).toBe('absolute');
        expect(declared(part, 'pointer-events'), part).toBe('none');
      }
      // The faint line on its rung, over every event: beneath them an event drawn over another,
      // on an opaque ground, hid it. It is one line, with no part of its own for that rule.
      expect(declared('.grid-now-rail', 'z-index')).toBe('3');
      expect(declared('.grid-now-rail', 'pointer-events')).toBe('none');
      expect(declared('.grid-now-rail::before', 'opacity')).toBe(
        'var(--calendar-card-grid-now-faint)',
      );
      expect(cardStyles.cssText).not.toContain('.grid-now-rail::after');
      // An event a drag lifts floats over the line, by the mark the card sets: without :has(),
      // which Safari before 15.4 does not know.
      for (const part of ['.grid-event', '.grid-event-backdrop']) {
        expect(declared(`.grid-new-event[data-lifted] > ${part}`, 'z-index'), part).toBe('3');
      }
    });

    it('rings whatever a press in Grid holds in its own color, and says its time one way', () => {
      // An event, a banner, and a to-do's marker or pill, which comes as .grid-carried: one rule.
      const ring = cardStyles.cssText.match(
        /\.grid-new-event\[data-lifted\] > :is\(\.grid-event, \.grid-banner\),\s*\.grid-new-event\[data-lifted\] \.grid-carried \{\s*box-shadow: 0 0 0 1px var\(--calendar-card-state-color\);/,
      );
      expect(ring).not.toBeNull();
      expect(
        declared('.grid-new-event[data-lifted] > .grid-event', '--calendar-card-state-color'),
      ).toBe('var(--calendar-card-event-accent-bar-color)');
      const after = '.grid-new-event[data-lifted] > .grid-event[data-untimed] .summary-row::after';
      expect(declared(after, 'color')).toBe('var(--calendar-card-color-time)');
      expect(declared('.grid-new-event[data-lifted] .grid-carried::after', 'content')).toBe(
        "'· ' var(--calendar-card-grid-carried-time)",
      );
      expect(declared('.grid-new-event[data-lifted] .grid-carried::after', 'flex')).toBe('none');
    });

    it('keeps the title a Grid to-do has no room for in its line, which its ring stands on', () => {
      // Without it the ring stands on its own bottom edge, 3 px too high beside the time a drag says.
      const sheet = todoStyles(css).cssText.replace(/\/\*[\s\S]*?\*\//g, '');
      const hiding = [...sheet.matchAll(/([^{}]*)\{([^{}]*)\}/g)].filter(
        ([, selector, body]) =>
          selector.includes('.todo-grid-marker') &&
          selector.includes('.todo-grid-title') &&
          /display:\s*none/.test(body),
      );
      expect(hiding.map(([, selector]) => selector.trim())).toEqual([]);
    });

    it('draws none of the now indicator under the pinned rows, whatever their ground', () => {
      // A transparent card's pinned rows hide nothing. The line's own place in the scrolling area
      // times every part, so none is left behind.
      const css = cardStyles.cssText.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');
      const gated = css.slice(css.indexOf('@supports (timeline-scope: --a)'));
      expect(gated).toContain('.grid-container { timeline-scope: --calendar-card-now; }');
      expect(gated).toContain(
        'view-timeline-inset: var(--calendar-card-pinned-head-height, 0px) 0px;',
      );
      const parts = /([^{}]*)\{ animation: calendar-card-now-under-head/.exec(gated)?.[1] ?? '';
      expect(parts.split(',').map((part) => part.trim())).toEqual([
        '.grid-head[data-pinned] ~ .grid-now-pill-track',
        '.grid-head[data-pinned] ~ .grid-now-rail',
        '.grid-head[data-pinned] ~ .grid-day-body > .grid-now-line',
        '.grid-head[data-pinned] ~ .grid-day-body > .grid-now-dot',
      ]);
    });

    it('draws the now line and the faint line alike, so they meet without a step', () => {
      // One border each, of one width, centered on the time: a border's width is rounded to device
      // pixels once, where a filled box's two edges round apart, so the line kept no one thickness
      // from minute to minute. Nothing else draws the line, the event under way included.
      const width = 'var(--calendar-card-grid-now-width)';
      const ink = 'var(--calendar-card-grid-now-ink)';
      for (const part of ['.grid-now-line', '.grid-now-rail::before']) {
        expect(declared(part, 'border-top'), part).toBe(`${width} solid ${ink}`);
        expect(declared(part, 'margin-top'), part).toBe(`calc(-0.5 * ${width})`);
        expect(declared(part, 'height'), part).toBe('');
        expect(declared(part, 'background'), part).toBe('');
      }
      expect(cardStyles.cssText).not.toMatch(/\.grid-event-now\s*\{/);

      // The dot and the pill stand over the line by a multiple of 2px, so they round as it does.
      const css = cardStyles.cssText.replace(/\s+/g, ' ');
      expect(css).toContain(`--calendar-card-grid-now-dot: calc(${width} + 8px);`);
      expect(css).toContain(
        `--calendar-card-grid-now-pill-height: calc( ${width} + round(1.26em - ${width}, 2px) );`,
      );
      // The widths a border is drawn at: 1 device pixel at 1x, 2 from 1.2 to 1.34, where 1.5px
      // alone would be one, and never thinner than a CSS pixel above that.
      const widths = [...css.matchAll(/--calendar-card-grid-now-width: ([\d.]+)px;/g)].map((m) =>
        Number(m[1]),
      );
      expect(widths).toEqual([1.5, 1.7, 1]);
      const at = (dpr: number) =>
        Math.floor((dpr <= 1.19 ? widths[2] : dpr <= 1.34 ? widths[1] : widths[0]) * dpr);
      expect([1, 1.2, 1.25, 1.33125, 1.5, 2, 3].map(at)).toEqual([1, 2, 2, 2, 2, 3, 4]);
    });

    it('pins the rows above the hours over them, and only while the card marks them pinned', () => {
      // D54: under a card_height, a card_max_height or a max_height the whole grid scrolled,
      // and the dates and the all-day band went with the hours. The rows above the hours are
      // two boxes, the dates' and the band's, both axes subgrids over every column, so each
      // item inside keeps the track it had as a child of .grid-container. The band's box spans
      // the dates' rows too, so pinned at the top it holds the band under them with no offset.
      const box = (selector: string) =>
        Object.fromEntries(
          [
            'display',
            'grid-template-columns',
            'grid-template-rows',
            'grid-column',
            'grid-row',
            'position',
            'z-index',
            'background-color',
            'pointer-events',
          ].map((prop) => [prop, declared(selector, prop)]),
        );
      const unpinned = {
        display: 'grid',
        'grid-template-columns': 'subgrid',
        'grid-template-rows': 'subgrid',
        'grid-column': '1 / -1',
        // Unpinned they paint on the grid's own ladder, as their children did before them.
        position: '',
        'z-index': '',
        'background-color': '',
      };
      expect(box('.grid-head')).toEqual({
        ...unpinned,
        'grid-row': '1 / span 2',
        'pointer-events': '',
      });
      // The band's box takes no pointer over the dates' rows it spans, and the band takes it back.
      expect(box('.grid-allday-row')).toEqual({
        ...unpinned,
        'grid-row': '1 / span 3',
        'pointer-events': 'none',
      });
      expect(declared('.grid-allday-row > .grid-allday-band', 'pointer-events')).toBe('auto');

      // Pinned, each sticks to the top of the scrolling area above every rung the hours paint
      // on, read from the ladder rather than restated, so a rung that climbs past them fails;
      // and the head above the band's box, which spans its rows.
      for (const pinned of ['.grid-head[data-pinned]', '.grid-allday-row[data-pinned]']) {
        expect(declared(pinned, 'position'), pinned).toBe('sticky');
        expect(declared(pinned, 'top'), pinned).toBe('0');
      }
      const rungs = [
        '.grid-separator',
        '.grid-allday-band',
        '.grid-boundary',
        '.grid-now-line',
        '.grid-now-rail',
        '.grid-now-dot',
        '.grid-day-body',
      ].map((selector) => Number(declared(selector, 'z-index') || 0));
      const bandZ = Number(declared('.grid-allday-row[data-pinned]', 'z-index'));
      expect(bandZ).toBeGreaterThan(Math.max(...rungs));
      expect(Number(declared('.grid-head[data-pinned]', 'z-index'))).toBeGreaterThan(bandZ);

      // On the band's box while it is pinned, which grounds the head's rows too, and on the head only
      // where it is pinned alone.
      for (const pinned of ['.grid-allday-row[data-pinned]', ".grid-head[data-pinned='alone']"]) {
        expect(ground(pinned), pinned).toBe(GROUND);
      }
      expect(ground('.grid-head[data-pinned]')).toBe('');

      // What scrolls under the pinned rows comes into view below them, by the height the card
      // writes: the hours, and the band while the head is pinned alone. Nothing pinned takes the
      // margin, or its own focus would scroll the area back to the top.
      const margin = `var(${PINNED_HEAD_HEIGHT_PROPERTY}, 0px)`;
      expect(declared('.grid-day-body *', 'scroll-margin-top')).toBe(margin);
      expect(declared('.grid-allday-row *', 'scroll-margin-top')).toBe(margin);
      expect(declared('.grid-allday-row[data-pinned]', PINNED_HEAD_HEIGHT_PROPERTY)).toBe('0px');

      // The week numbers moved into the head with their row.
      expect(declared('.grid-head > .column-week-number', 'margin-bottom')).toBe('2px');
      expect(declared('.grid-container > .column-week-number', 'margin-bottom')).toBe('');
    });

    it("pins a column view's day headers and a wide month's weekday names, and nothing else", () => {
      // Backlog item 402: what stays at the top of a scrolling area in the other two layouts.
      const header = '.column-grid[data-pinned] > .day-column .column-day-header';
      expect(declared(header, 'position')).toBe('sticky');
      expect(declared(header, 'top')).toBe('0');
      // Over the events, which take no z-index of their own.
      expect(Number(declared(header, 'z-index'))).toBeGreaterThan(0);
      // A sticky box holds only within its column, so the columns reach the row's foot.
      expect(declared('.column-grid[data-pinned] > .day-column', 'align-self')).toBe('stretch');
      // Ground under the header's content, and its wash laid back over the ground: the layer every
      // day-add header paints its wash on (THE DAY'S WASH), pinned or not.
      expect(ground(`${header}::before`)).toBe(GROUND);
      expect(declared(`${header}::before`, 'z-index')).toBe('-1');
      expect(declared(`${header}::after`, 'background-color')).toBe('');
      const layer = '.column-day-header.day-add-button::after';
      expect(declared(layer, 'background-color')).toBe(
        'var(--calendar-card-day-add-wash, transparent)',
      );
      // Over the ground in the pinned header's stacking, under its date's box at z-index 2.
      expect(declared(layer, 'z-index')).toBe('');
      expect(declared('.column-date-content', 'z-index')).toBe('2');
      // The wash fades on the layer that paints it, the header's own being clear (backlog item 732).
      expect(declared(layer, 'transition-duration')).toBe('var(--calendar-card-motion-out, 15ms)');
      const pressRule = '.day-column[data-add-pressed] .column-day-header.day-add-button::after';
      const hoverRule = '.column-day-header.day-add-button:hover::after';
      expect(declared(pressRule, 'transition-duration')).toBe(
        'var(--calendar-card-motion-press, 15ms)',
      );
      // A press under the pointer takes the press's timing: more specific than the hover.
      const weight = (selector: string) =>
        selector.match(/\.[\w-]+|\[[^\]]+\]|:(?!:)[\w-]+/g)!.length;
      expect(weight(pressRule)).toBeGreaterThan(weight(hoverRule));
      expect(declared(header, 'background-color')).toBe('transparent');
      const pressed = '.day-column[data-add-pressed] .column-day-header';
      expect(declared(pressed, 'background-color')).toBe('');
      expect(declared(pressed, '--calendar-card-day-add-wash')).toBe(
        'var(--calendar-card-wash-pressed)',
      );
      // The hover, inside its media query, which the scanner skips, names the wash and paints
      // nothing itself, so nothing the header holds moves or changes but the layer.
      const hover = [...CSS.matchAll(/\.column-day-header\.day-add-button:hover\s*\{([^}]*)\}/g)]
        .map((match) => match[1].replace(/\s+/g, ' '))
        .find((body) => body.includes('--calendar-card-day-add-wash'));
      expect(hover).toContain('--calendar-card-day-add-wash: var(--calendar-card-wash-hover);');
      expect(hover).not.toContain('background');

      const names = '.month-container:not(.month-narrow) > .month-weekdays[data-pinned]';
      expect(declared(names, 'position')).toBe('sticky');
      expect(declared(names, 'top')).toBe('0');
      expect(ground(names)).toBe(GROUND);
      // A narrow month's weeks and list scroll as one, so nothing there sticks: every pinned
      // month rule names the wide form only, but for the list beside the weeks, a scroller of its own.
      const monthPins = RULES.flatMap((rule) => rule.selectors).filter(
        (selector) => selector.includes('.month-') && selector.includes('[data-pinned]'),
      );
      expect(monthPins.length).toBeGreaterThan(0);
      for (const selector of monthPins) {
        if (selector.includes('.month-days-day')) continue;
        expect(selector).toContain('.month-container:not(.month-narrow) > ');
      }
      expect(declared('.month-weekdays[data-pinned]', 'position')).toBe('');

      const margin = `var(${PINNED_HEAD_HEIGHT_PROPERTY}, 0px)`;
      expect(declared('.column-grid .column-events *', 'scroll-margin-top')).toBe(margin);
      expect(declared('.lane-matrix .lane-cell *', 'scroll-margin-top')).toBe(margin);
      expect(declared('.month-week *', 'scroll-margin-top')).toBe(margin);
    });

    it("keeps List's pinned row of names out of a box that clips one axis (backlog item 730)", () => {
      // Safari on iOS draws a sticky box a few pixels off, a different amount each frame, while its
      // scroll container scrolls and a box between them clips one axis alone. The matrix holding
      // the row clipped its inline axis while the lanes scrolled sideways, so the row shook until
      // the scroll stopped; it clips both now, which iOS draws still. Read at every depth, at-rules
      // and nesting included, and proved on planted rules before the card's own are read.
      const oneAxisClips = (css: string): string[] => {
        const found: string[] = [];
        // `mark` is where the text since the last unquoted ; or } starts: the next prelude.
        const stack: { prelude: string; body: string; mark: number }[] = [
          { prelude: '', body: '', mark: 0 },
        ];
        let quote = '';
        for (let i = 0; i < css.length; i++) {
          const ch = css[i];
          const top = stack[stack.length - 1];
          if (quote) {
            if (ch === quote && css[i - 1] !== '\\') quote = '';
            top.body += ch;
          } else if (ch === '"' || ch === "'") {
            quote = ch;
            top.body += ch;
          } else if (ch === '{') {
            stack.push({ prelude: top.body.slice(top.mark).trim(), body: '', mark: 0 });
            top.body = top.body.slice(0, top.mark);
          } else if (ch === ';') {
            top.body += ch;
            top.mark = top.body.length;
          } else if (ch === '}') {
            const done = stack.pop()!;
            const parent = stack[stack.length - 1];
            parent.mark = parent.body.length;
            // An at-rule's declarations belong to the style rule around it, if any.
            const owner = done.prelude.startsWith('@')
              ? [...stack].reverse().find((rule) => rule.prelude && !rule.prelude.startsWith('@'))
              : done;
            if (!owner) continue;
            const subjects = owner.prelude.split(',').map((selector) => {
              const compounds = selector.trim().split(/\s*[>+~]\s*|\s+(?![^(]*\))/);
              return compounds[compounds.length - 1];
            });
            if (!subjects.some((subject) => /\.lane-matrix(-scrolls)?(?![\w-])/.test(subject))) {
              continue;
            }
            // Any one axis set apart from the other: a longhand of either axis, whatever its value,
            // since it splits a shorthand clip elsewhere, or a shorthand with two different values.
            for (const declaration of done.body.split(';')) {
              const match = /^\s*(overflow(?:-x|-y|-inline|-block)?)\s*:\s*([^;]+)$/.exec(
                declaration,
              );
              if (!match) continue;
              const values = match[2].trim().split(/\s+/);
              if (match[1] !== 'overflow' || new Set(values).size > 1) {
                found.push(`${owner.prelude} { ${match[1]}: ${match[2].trim()} }`);
              }
            }
          } else {
            top.body += ch;
          }
        }
        return found;
      };
      for (const planted of [
        '.lane-matrix-scrolls { overflow-x: clip; }',
        '@supports (overflow: clip) { .lane-matrix-scrolls { overflow-x: clip; } }',
        '.lane-matrix-scrolls:dir(rtl) { overflow-x: clip; }',
        'div.lane-matrix-scrolls { overflow-y: hidden; }',
        '.lane-matrix[data-x="}"] { overflow-inline: clip; }',
        ':is(.lane-matrix) { overflow-x: clip; }',
        '.todo-days .lane-matrix { overflow-x: clip; }',
        '.lane-matrix-scrolls { color: red; @supports (overflow: clip) { overflow-x: clip; } }',
        '.lane-matrix-scrolls { overflow: clip visible; }',
        '.lane-matrix-scrolls { overflow-y: visible; }',
      ]) {
        expect(oneAxisClips(planted), planted).toHaveLength(1);
      }
      for (const harmless of [
        '.lane-matrix-scrolls { overflow: clip; }',
        '.lane-matrix-scrolls { overflow: visible; clip-path: none; }',
        '.lane-matrix > .lane-day { overflow-x: clip; }',
        '.lane-matrix-scrolls > .lane-heads > .lane-corner { overflow-x: clip; }',
      ]) {
        expect(oneAxisClips(harmless), harmless).toEqual([]);
      }

      expect(oneAxisClips(CSS)).toEqual([]);
      // The cut where the last lane ends is kept, in both axes, behind the gate it had.
      expect(CSS).toMatch(
        /@supports \(overflow: clip\) and \(contain-intrinsic-size: 1px\) \{\s*\.lane-matrix-scrolls \{\s*overflow: clip;\s*\}\s*\}/,
      );
    });

    it("keeps a column view's whole band pinned with lanes, as List keeps its row of names", () => {
      // Backlog item 729. The band, and the corner, the week numbers and the dates on it, stay
      // together. Before, only the dates stuck, on the card's background: the
      // band, the corner and the week numbers scrolled away and the dates turned white.
      const band = '.column-grid.with-lanes[data-pinned] > .lane-band';
      expect(declared(band, 'position')).toBe('sticky');
      expect(declared(band, 'top')).toBe('0');
      expect(ground(band)).toBe(GROUND);
      // No color of its own: the dates read as they do without lanes.
      expect(declared('.column-grid.with-lanes > .lane-band', 'background-color')).toBe('');
      expect(CSS).not.toContain('.lane-band::before');

      // The week numbers at the band's top, the dates and the corner beside them under the week
      // numbers' row, the top corner with the band.
      const header = '.column-grid.with-lanes[data-pinned] > .day-column .column-day-header';
      const week = '.column-grid.with-lanes[data-pinned] > .column-week-number';
      const below = `var(${PINNED_WEEK_ROW_HEIGHT_PROPERTY}, 0px)`;
      expect(declared(week, 'position')).toBe('sticky');
      expect(declared(week, 'top')).toBe('0');
      expect(declared(header, 'top').replace(/\s+/g, ' ')).toBe(below);
      expect(
        declared('.column-grid.with-lanes[data-pinned] > .lane-corner-head', 'top').replace(
          /\s+/g,
          ' ',
        ),
      ).toBe(below);
      expect(declared('.column-grid.with-lanes[data-pinned] > .lane-corner-week', 'top')).toBe('0');
      // Over the band.
      expect(Number(declared(week, 'z-index'))).toBeGreaterThan(Number(declared(band, 'z-index')));
      expect(declared(header, 'z-index')).toBe(declared(week, 'z-index'));
      // A day header's rule stays at the header's foot over the band, where it stands at rest.
      const rule = '.column-grid.with-lanes[data-pinned] > .day-column > .column-header-separator';
      expect(declared(rule, 'position')).toBe('sticky');
      expect(declared(rule, 'top').replace(/\s+/g, ' ')).toBe(
        `calc( var(${PINNED_HEAD_HEIGHT_PROPERTY}, 0px) - 1px - var(--rule-gap) / 2 - var(--rule-width) / 2 )`,
      );
      expect(Number(declared(rule, 'z-index'))).toBeGreaterThan(Number(declared(band, 'z-index')));
      // The dates lay no ground of their own over the band, which was the white.
      expect(declared(`${header}::before`, 'background')).toBe('none');
      // The corner stands on the same ground.
      const corner = '.column-grid.with-lanes > .lane-corner';
      expect(ground(corner)).toBe(GROUND);

      // List's row naming the lanes is as it was: the row sticks whole on the same ground,
      // and its first week's number scrolls away with the first days (backlog item 554).
      const heads = '.lane-matrix > .lane-heads[data-pinned]';
      expect(['position', 'top', 'z-index'].map((prop) => declared(heads, prop))).toEqual([
        'sticky',
        '0',
        '3',
      ]);
      expect(ground(heads)).toBe(GROUND);
      expect(declared('.lane-matrix > .lane-week-number', 'top')).toBe('');
      expect(
        declared('.lane-matrix > .lane-heads[data-pinned] + .lane-week-number', 'z-index'),
      ).toBe('3');
      expect(
        RULES.flatMap((rule) => rule.selectors).filter(
          (selector) => selector.includes('.lane-matrix') && selector.includes('[data-pinned]'),
        ),
      ).toEqual([
        '.lane-matrix > .lane-heads[data-pinned] + .lane-week-number',
        '.lane-matrix > .lane-heads[data-pinned]',
      ]);
    });

    it('draws the hour rules at the same ink as the day rules, not half of it', () => {
      // The two families are one system in the reader's eye, so they have to match, and
      // matching them is a claim about two files: the color of a vertical rule comes from
      // TIME_GRID_DEFAULT_OVERRIDES and the horizontal ones are painted here.
      //
      // The claim used to be that both were `var(--divider-color)` at full strength, and it
      // was false: the two gradients coincide at the shipped `slot_minutes: 60` and
      // translucent ink composites, so an hour rule measured rgb(197, 197, 197) on the
      // deployed build against rgb(224, 224, 224) for a day rule of the same color and
      // width. Neither side names a color any more — both take the renderer's resolved
      // value, which is what makes them equal by construction rather than by agreement
      // between two literals.
      const painted = declared('.grid-rules', 'background-image');

      expect(painted, 'no background-image on .grid-rules').not.toBe('');
      expect(painted).not.toContain('var(--divider-color)');
      expect(painted).toContain('var(--calendar-card-grid-rule-color)');
      expect(painted).toContain('var(--calendar-card-grid-slot-color)');
      expect(TIME_GRID_DEFAULT_OVERRIDES.day_separator_width).toBe('1px');

      // The dilution lives in the option's own default, so a user's color is never
      // quietly softened. 75% of the divider token, the card's rule in every layout, spelled
      // as a mix rather than as an alpha, so it follows a theme that redefines the token.
      expect(TIME_GRID_DEFAULT_OVERRIDES.day_separator_color).toBe(
        'color-mix(in srgb, var(--divider-color) 75%, transparent)',
      );

      // ...and only then: nothing may dim one side of the pair. An element opacity is
      // exactly the thing that cannot tell a shipped default from a color a user chose.
      expect(declared('.grid-rules', 'opacity')).toBe('');
      expect(declared('.grid-separator', 'opacity')).toBe('');
      expect(declared('.grid-boundary', 'opacity')).toBe('');
    });

    it('lets the frame draw the topmost body line, and the gradient not draw it again', () => {
      // A band opening on the hour puts a gradient rule at 0%, exactly where the band's
      // lower frame rule sits, and translucent ink composites rather than merging — the
      // overlap paints darker than either and reads as a thin rule stacked on a thicker
      // one. Measured on the deployed build at that boundary: rgb(173, 173, 173) above
      // rgb(224, 224, 224), three translucent layers against one.
      //
      // Offsetting the gradient does not fix it and was tried: a repeating gradient tiles
      // in both directions from its first stop, so one whole period of offset is the same
      // phase as none. The mask is the fix, so what this pins is that it exists, that it
      // erases exactly the rule's own width, and that the prefixed form is there for the
      // Chrome versions inside grid view's floor.
      const body = RULES.find((rule) => rule.selectors.includes('.grid-rules'))?.body ?? '';
      const erased = `transparent 0 var(--calendar-card-grid-rule-width)`;

      expect(body).toContain(`mask-image: linear-gradient(`);
      expect(
        body.match(/-webkit-mask-image:/g),
        'the prefixed form is load-bearing on Chrome 117',
      ).toHaveLength(1);
      expect(body.split(erased).length - 1).toBe(2);
    });

    it('clears each band rule by its own width, at any width the user picks', () => {
      // The upper rule is drawn at the top of row 3 and the lower one at its end, which is
      // exactly where the first and last banner would otherwise be — so the band's padding
      // has to be the rule plus the breathing room, not a pair of literals that happen to
      // suit today's defaults.
      //
      // One property per edge, and that is the half a single-property version got wrong.
      // `frame-width * 2` for the lower edge was only ever right while the lower rule was
      // a fixed multiple of the upper one; the two are separate options now, so a doubling
      // would mis-pad the band the moment either moved.
      //
      // Read as a pair, because the evenness is the claim: two assertions on two literals
      // cannot notice one of them being right for the wrong reason.
      expect({
        start: declared('.grid-allday-band', 'padding-block-start'),
        end: declared('.grid-allday-band', 'padding-block-end'),
      }).toEqual({
        start: 'calc(var(--calendar-card-grid-band-top-width, 0px) + 2px)',
        end: 'calc(var(--calendar-card-grid-band-bottom-width, 0px) + 2px)',
      });
    });

    it('keeps the band rules unbroken and out of the row sizing', () => {
      // An explicit height is what stops a rule stretching to fill its row, and it is also
      // what keeps its height out of the track sizing — so turning the frame on cannot
      // change how tall the band or the axis is. Which EDGE of its row a rule sits on is
      // the renderer's call rather than the stylesheet's, because it depends on whether
      // there is a band to grow into; `grid-dom.test.ts` pins both answers.
      expect(declared('.grid-boundary', 'align-self')).toBe('');
      expect(declared('.grid-boundary', 'pointer-events')).toBe('none');
    });

    it('leaves the band rules inside the grid rather than out to the card edges', () => {
      // `.grid-boundary` used to cancel the card's inset with a negative inline margin so
      // the rules reached the card's own edges. They span the day tracks now, which is
      // where the hourly rules already stop, so there is no inset left to escape and the
      // margin is gone.
      //
      // Reconciled as a set rather than asserted one rule at a time, because the three
      // container declarations still have to cancel exactly: the cramp fallback scrolls
      // `.grid-container`, so the inset has to stay inside the scrollable area or a
      // cramped grid gains 16px of phantom horizontal scroll.
      const inset = 'var(--calendar-card-grid-inset)';
      const bleed = `calc(-1 * ${inset})`;

      expect({
        cardInset: declared('.calendar-card-pro.grid-view', 'padding-inline'),
        containerBleed: declared('.grid-container', 'margin-inline'),
        containerInset: declared('.grid-container', 'padding-inline'),
        boundaryBleed: declared('.grid-boundary', 'margin-inline'),
      }).toEqual({
        cardInset: inset,
        containerBleed: bleed,
        containerInset: inset,
        boundaryBleed: '',
      });

      // And the property has to be defined, or the three that remain resolve to nothing
      // and the whole grid loses its inset while this assertion stays green.
      expect(declared('.calendar-card-pro.grid-view', '--calendar-card-grid-inset')).toBe('16px');
    });

    it('shades a weekend day in grid view and in no other', () => {
      // Reconciled as a whole selector set rather than one assertion per rule: a
      // `toContain` cannot notice a selector *arriving*, and the failure this guards is
      // the shading being offered back to the list or column day containers, which have
      // no fixed height for a stripe to run down.
      const shading = RULES.filter((rule) =>
        rule.body.includes('var(--calendar-card-grid-weekend'),
      );

      // Three readers, and only the first paints a day. The stripe, not the day body: the
      // tint spans the all-day band as well, which a background on the body cannot reach.
      // The second is a stacked block's backdrop inside a weekend body: the block hides the
      // stripe beneath it, so its backdrop repaints the tint. A block, not a day container.
      // The third is the same backdrop when today is a weekend day, where today's tint wins
      // and the weekend's is only the fallback for a card that has not set one.
      expect(shading.map((rule) => [...rule.selectors].sort())).toEqual([
        ['.grid-weekend'],
        ['.grid-day-body.weekend .grid-event-backdrop-ground'],
        ['.grid-day-body.today.weekend .grid-event-backdrop-ground'],
      ]);
      // Transparent, not a color: nothing is painted unless the option resolves to
      // something, and the renderer writes the property only then.
      expect(shading[0].body).toContain(
        'background-color: var(--calendar-card-grid-weekend, transparent)',
      );
      expect(shading[1].body).toContain(
        'background-color: var(--calendar-card-grid-weekend, transparent)',
      );
      expect(shading[2].body.replace(/\s+/g, ' ')).toContain(
        'background-color: var( --calendar-card-grid-today, var(--calendar-card-grid-weekend, transparent) )',
      );
      // No view's day container may carry a weekend rule — not the other two, which have
      // no fixed height for a stripe to run down, and not grid's own body, which would
      // stop the tint at the top of the time grid.
      expect(
        RULES.filter((rule) =>
          rule.selectors.some((selector) =>
            ['.day-table.weekend', '.day-column.weekend', '.grid-day-body.weekend'].includes(
              selector,
            ),
          ),
        ),
      ).toEqual([]);
    });

    it("tints today's grid column on the weekend tint's rung, and lets it win there", () => {
      // The weekend tint's twin, reconciled the same way: as the whole set of rules that
      // read the property, so a reader arriving in a list or column day container fails as
      // loudly as one leaving.
      const today = RULES.filter((rule) => rule.body.includes('--calendar-card-grid-today'));

      expect(today.map((rule) => [...rule.selectors].sort())).toEqual([
        ['.grid-today'],
        ['.grid-day-body.today .grid-event-backdrop-ground'],
        ['.grid-day-body.today.weekend .grid-event-backdrop-ground'],
      ]);
      expect(declared('.grid-today', 'background-color')).toBe(
        'var(--calendar-card-grid-today, transparent)',
      );
      expect(declared('.grid-today', 'pointer-events')).toBe('none');
      // Unset, a weekday's backdrop stays transparent, as it was before the option existed.
      expect(declared('.grid-day-body.today .grid-event-backdrop-ground', 'background-color')).toBe(
        'var(--calendar-card-grid-today, transparent)',
      );
      // Unset on a weekend day, the backdrop falls back to the weekend tint it always had;
      // set, today's wins. The rule outranks the plain weekend one by one class, so neither
      // half depends on source order.
      expect(
        declared('.grid-day-body.today.weekend .grid-event-backdrop-ground', 'background-color')
          .replace(/\s+/g, ' ')
          .trim(),
      ).toBe('var( --calendar-card-grid-today, var(--calendar-card-grid-weekend, transparent) )');
    });

    it('makes room for the accent bar in timed blocks, not in all-day banners', () => {
      // The bar is an element of its own now, so a block reserves its room with padding
      // rather than with a transparent border the renderer colored in: 3px inset, the bar,
      // 3px clear of it. A banner has no bar: its whole fill is the calendar's color, so a
      // bar added nothing, and as a border at a pill end it curved into a crescent. Asserted
      // as a pair so the rule cannot pass by the room disappearing from the grid altogether.
      expect(declared('.grid-event', '--calendar-card-grid-text-start')).toBe(
        'calc(6px + var(--calendar-card-line-width-vertical))',
      );
      expect(declared('.grid-event', 'padding-inline-start')).toBe(
        'var(--calendar-card-grid-text-start)',
      );
      expect(declared('.grid-event', 'border-inline-start')).toBe('');
      expect(declared('.grid-banner', 'border-inline-start')).toBe('');
      // A banner carries .event too, so it is kept out of the bar's room only by its own
      // padding shorthand, which comes later at the same specificity and resets the start
      // side. Pinned by value, so deleting it fails here; the source order is pinned by
      // "is overridden by rules that come later" in view-scope-inert.test.ts.
      expect(declared('.grid-banner', 'padding')).toBe('1px 6px');
    });

    it('rounds a banner end only where the event genuinely starts or ends', () => {
      // The shape is the claim: a fully rounded end says the event begins or ends inside
      // the window, and a squared one says it carries on past the edge. The renderer
      // already emits `continues-before` / `continues-after`; these three rules are what
      // makes them visible without reading a glyph.
      expect(declared('.grid-banner', 'border-radius')).toBe('999px');
      expect(declared('.grid-banner.continues-before', 'border-start-start-radius')).toBe('4px');
      expect(declared('.grid-banner.continues-before', 'border-end-start-radius')).toBe('4px');
      expect(declared('.grid-banner.continues-after', 'border-start-end-radius')).toBe('4px');
      expect(declared('.grid-banner.continues-after', 'border-end-end-radius')).toBe('4px');

      // The half that matters and that four positive assertions cannot state: neither
      // continuation rule may touch the *other* end. One that squared both would leave the
      // banner saying nothing — the same shape whichever edge it ran past, and the same
      // shape as an event that stayed inside the window on that side.
      const cornersOf = (selector: string) =>
        new Set(
          rulesFor(selector)
            .flatMap((rule) => rule.body.split(';'))
            .map((decl) => decl.slice(0, decl.indexOf(':')).trim())
            .filter((prop) => prop.startsWith('border-') && prop.endsWith('-radius')),
        );

      expect(cornersOf('.grid-banner.continues-before')).toEqual(
        new Set(['border-start-start-radius', 'border-end-start-radius']),
      );
      expect(cornersOf('.grid-banner.continues-after')).toEqual(
        new Set(['border-start-end-radius', 'border-end-end-radius']),
      );
    });

    it('gates grid event disclosure on block height alone, and the time row in JS', () => {
      // This is a stylesheet gate because happy-dom does not evaluate container queries.
      // It does not prove the browser's layout result; paired with `grid-dom.test.ts`, it
      // proves the renderer emits short blocks into the CSS-only mechanism and that the
      // thresholds live in CSS rather than in the percentage geometry.
      //
      // Reconciled as a whole map rather than asserted rung by rung. `scanRules()` is a
      // top-level scanner and skips at-rules by design, so every rule in this ladder is
      // invisible to `RULES` and to `declared()` — which means a `toContain` per rung was
      // the only guard, and that idiom cannot notice a rung *leaving*: drop one and the
      // remaining assertions all still pass. Comparing the full map by value fails in both
      // directions, on a removed rung and on an unexplained new one.
      //
      // Width is pinned as an absence. The 40px rung used to carry `min-width: 60px`,
      // which was arithmetically right about the string it was calibrated on -- an 18px
      // clock icon plus `10:00` plus an ellipsis -- and wrong about the question, because
      // it charged that arithmetic to every row including the ones drawing `10:00` alone.
      // A constant cannot follow the type scale, the icon size, the digit count or a
      // 12-hour locale, so the decision moved to `grid-time-fit.ts` where it is measured.
      // `openings` is the denominator: the pattern below only understands a height with an
      // optional width, so a rung written in any other shape would silently drop out of
      // the ladder and read as a deletion. Counting the raw openings separately makes that
      // a loud failure instead of a quiet one -- and it is what stops a reintroduced width
      // term disappearing from this comparison rather than failing it.
      const ladder: { minHeight: number; minWidth: number | null; selectors: string[] }[] = [];
      const openings = [...CSS.matchAll(/@container calendar-card-grid-event /g)].length;
      const opening =
        /@container calendar-card-grid-event \(min-height: (\d+)px\)(?: and \(min-width: (\d+)px\))?\s*\{/g;
      let match = opening.exec(CSS);
      while (match !== null) {
        let depth = 1;
        let cursor = opening.lastIndex;
        while (cursor < CSS.length && depth > 0) {
          if (CSS[cursor] === '{') depth += 1;
          else if (CSS[cursor] === '}') depth -= 1;
          cursor += 1;
        }
        const body = CSS.slice(opening.lastIndex, cursor - 1);
        ladder.push({
          minHeight: Number(match[1]),
          minWidth: match[2] === undefined ? null : Number(match[2]),
          selectors: [...body.matchAll(/([^{}]+)\{/g)]
            .flatMap((rule) => rule[1].split(','))
            .map((selector) => selector.replace(/\s+/g, ' ').trim())
            .filter(Boolean)
            .sort(),
        });
        match = opening.exec(CSS);
      }
      ladder.sort((a, b) => a.minHeight - b.minHeight);

      expect(declared('.grid-event', 'container')).toBe('calendar-card-grid-event / size');
      expect(ladder).toHaveLength(openings);
      expect(ladder).toEqual([
        { minHeight: 19, minWidth: null, selectors: ['.grid-event-disclosure .summary-row'] },
        // The rung that reveals the time row, and with the clamp below the only ones whose
        // selectors are qualified. Height and width are independent here -- height is
        // duration x hour_height, width is day width / concurrent columns -- so a 2-hour
        // block is 96px tall whether it is 400px or 29px wide, and asking only about height
        // revealed a time row into blocks far too narrow to hold one. The width half of
        // that question is now asked in JS, against the string the row will really draw,
        // and its answer arrives as `.grid-time-fits`.
        //
        // The height half followed it. This rung opened at 40px, a CSS-only margin from
        // before the host measured anything, and it hid a time row that fit: a 33px box
        // at `event_font_size: 13px` holds the title row and the time row with nothing
        // overflowing, and drew the title alone. So it opens at the title's own 19px, and
        // `_grid.applyGridDisclosureSafety` withdraws the row wherever the block's content
        // overflows with it -- see `grid-disclosure.test.ts`, which pins the time as the
        // last row that pass gives up.
        {
          minHeight: 19,
          minWidth: null,
          selectors: ['.grid-event-disclosure:where(.grid-time-fits) .time'],
        },
        // Location, description and event weather open with the title too, and for the
        // same reason as the time: the measuring pass fits them. Through v6.1 they waited
        // for 72px, so a 90-minute block at the defaults hid a one-line location it had
        // 18px to spare for (GitHub #1084).
        {
          minHeight: 19,
          minWidth: null,
          selectors: [
            '.grid-event-disclosure .description',
            '.grid-event-disclosure .event-weather',
            '.grid-event-disclosure .location',
          ],
        },
        {
          minHeight: 36,
          minWidth: null,
          selectors: ['.grid-event-disclosure .event-title', '.grid-event-disclosure .summary'],
        },
        // The title yields its second line to the time row, and the class gates that too,
        // so a block too narrow for a time keeps both lines. It deliberately stays at 40px
        // rather than following the reveal down: that pass withdraws a time row that does
        // not fit but never gives the title back a line the clamp took for it, so a 36-39px
        // block would lose a title line whenever its time was then withdrawn.
        //
        // `:where()` is what keeps this from breaking the rungs below -- a plain
        // `.grid-event-disclosure.grid-time-fits .event-title` is 0,3,0 and would beat the
        // 72px and 96px rungs at 0,2,0, stranding tall narrow blocks on the compact clamp.
        {
          minHeight: 40,
          minWidth: null,
          selectors: [
            '.grid-event-disclosure:where(.grid-time-fits) .event-title',
            '.grid-event-disclosure:where(.grid-time-fits) .summary',
          ],
        },
        // The bar's rung also hands the row after it its 2px back: below it the bar is
        // hidden, and that row is the first one drawn, set directly under the title.
        {
          minHeight: 48,
          minWidth: null,
          selectors: [
            '.grid-event-disclosure .progress-bar-row',
            '.grid-event-disclosure .time-location > .progress-bar-row:first-child + *',
          ],
        },
        {
          minHeight: 72,
          minWidth: null,
          selectors: ['.grid-event-disclosure .event-title', '.grid-event-disclosure .summary'],
        },
        {
          minHeight: 96,
          minWidth: null,
          selectors: ['.grid-event-disclosure .event-title', '.grid-event-disclosure .summary'],
        },
      ]);

      // The reveal opens exactly where the title row does, never below it, because a block
      // under that rung shows no summary row and must not draw a time on its own. And the
      // clamp must come after the 36px rung in the source: both clamp the title at 0,2,0 --
      // `:where()` adds nothing -- so source order alone decides between them.
      const rungOpenings = [
        ...CSS.matchAll(/@container calendar-card-grid-event \(min-height: (\d+)px\)/g),
      ].map((rung) => ({ at: rung.index ?? -1, minHeight: rung[1] }));
      const enclosing = (selector: string) => {
        const at = CSS.indexOf(selector);
        expect(at, selector).toBeGreaterThan(-1);
        return rungOpenings.filter((rung) => rung.at < at).pop();
      };
      const titleRung = rungOpenings.find(({ at }) =>
        /^[^}]*\{\s*\.grid-event-disclosure \.summary-row\s*\{/.test(CSS.slice(at)),
      );
      expect(titleRung).toBeDefined();
      const reveal = enclosing('.grid-event-disclosure:where(.grid-time-fits) .time');
      expect(reveal?.minHeight).toBe(titleRung?.minHeight);
      expect(reveal?.minHeight).toBe('19');
      const clamp = enclosing('.grid-event-disclosure:where(.grid-time-fits) .summary');
      expect(clamp?.minHeight).toBe('40');
      expect(clamp?.at).toBeGreaterThan(
        CSS.indexOf('@container calendar-card-grid-event (min-height: 36px)'),
      );

      // Everything the ladder reveals must start hidden, or its rung is decorative.
      for (const row of ['.time', '.location', '.description', '.event-weather']) {
        expect(declared(`.grid-event-disclosure ${row}`, 'display')).toBe('none');
      }

      // Stated twice on purpose, and the second one is the durable half. The map above
      // pins every width as `null` and would fail on a reintroduced constant -- but only
      // while the rung it sits on is still in the map. Asking the raw text whether the
      // container name is ever followed by a width fails even if the ladder is rewritten
      // around it, which is the shape a constant would come back in.
      expect(CSS).not.toMatch(/@container calendar-card-grid-event[^{]*min-width/);
    });

    it('spends the clock icon before the end time, and the end time before the row', () => {
      // The ladder's rungs in CSS. `grid-time-fit.ts` decides which one a block is on and
      // writes the class; these rules are the whole of what a class does, so a rung that
      // stops hiding — or blockifying — anything is a rung that silently stops existing.
      //
      // Pinned by value rather than by `toContain`, because the ordering matters: every
      // degradation has to sit after the time row's rung, or a block that reaches a lower rung
      // gets its icon back from the reveal it just passed through.
      const degradation = [
        ...CSS.matchAll(/\.grid-time-(no-icon|no-end-reading|no-end|wrap)([^{]*)\{([^}]*)\}/g),
      ].map((rule) => ({
        rung: rule[1],
        target: rule[2].replace(/\s+/g, ' ').trim(),
        body: rule[3].replace(/\s+/g, ' ').trim(),
      }));

      expect(degradation).toEqual([
        { rung: 'no-icon', target: '.time .time-actual > ha-icon', body: 'display: none;' },
        { rung: 'no-end', target: '.time .time-actual .time-end', body: 'display: none;' },
        // With a duration after the end time (show_duration), the time goes and the duration stays.
        {
          rung: 'no-end-reading',
          target: '.time .time-actual .time-end-reading',
          body: 'display: none;',
        },
        // A block that clips keeps room at its inline edges, given back by its margin ("Marks
        // above and below the line"); inline, it keeps none.
        {
          rung: 'wrap',
          target: '.time .time-actual .time-end',
          body: 'display: block; overflow: hidden; text-overflow: ellipsis; padding-inline: var(--calendar-card-inline-room); margin-inline: calc(-1 * var(--calendar-card-inline-room));',
        },
        // With a countdown folded into the time, the end time stays inline behind a line
        // break, so the countdown can follow it on its line.
        {
          rung: 'wrap',
          target: '.time .time-actual .time-text .time-end',
          body: 'display: inline; overflow: visible; text-overflow: clip; padding-inline: 0; margin-inline: 0;',
        },
        {
          rung: 'wrap',
          target: '.time .time-actual .time-text .time-end::before',
          body: "content: '\\A'; white-space: pre;",
        },
      ]);

      // The end time is inline, never inline-block. `.time span` makes every span in a
      // time row an inline-block, and an inline-block is a block container: leading white
      // space on its first line is stripped, so the separator this element carries would
      // vanish and a row would read `10:0012:00`.
      expect(declared('.time .time-actual .time-end', 'display')).toBe('inline');

      // 🚨 And it must reset the alignment that came with that display, which is a separate
      // declaration in the same rule and was missing. `.time span` sets `vertical-align:
      // middle` alongside `inline-block`, where it correctly re-centers the box on the
      // surrounding text; on an inline box `middle` means box-center against the parent's
      // baseline plus half an x-height, which is not where the parent's own text sits. The
      // start time is an anonymous inline on that baseline, so a clock reading ends up
      // split across two of them. Measured on one live dashboard at 0.625px on 74 of 74
      // one-line grid rows, and injecting exactly this declaration took all 74 to zero.
      //
      // Pinned as a pair, because either one alone is the bug: `inline` without the reset
      // is the misalignment above, and the reset without `inline` is `10:0012:00`.
      expect(declared('.time .time-actual .time-end', 'vertical-align')).toBe('baseline');

      // Neither is scoped to grid, deliberately — `grid-dom.test.ts` reconciles that
      // against the callers that can draw a split range, which is where the reasoning is.
      expect(declared('.grid-event-disclosure .time .time-actual .time-end', 'display')).toBe('');

      // The source of the alignment being reset. If this ever stops saying `middle` the
      // reset above becomes a no-op that reads as load-bearing -- so reconcile against it
      // rather than trusting the rule to stay put.
      expect(declared('.time span', 'vertical-align')).toBe('middle');
      expect(declared('.time span', 'display')).toBe('inline-block');

      // The wrapped rung turns that same stripping into the mechanism rather than the bug:
      // as a block the element starts a line, loses the separator's leading space, and
      // reads `- 12:00` under `10:00`. It is scoped to a class only the wrapped rung sets,
      // so the inline default above is untouched for every other view and every other rung.
      expect(
        declared('.grid-event-disclosure.grid-time-wrap .time .time-actual .time-end', 'display'),
      ).toBe('block');

      // 🚨 And it must carry its own ellipsis, which is not decoration. Blockifying the
      // element takes it out of the outer span's line box, so the ellipsis declared there
      // stops reaching it and line two falls back to text-overflow's initial `clip`.
      // Captured live in the stale-class frame the backstop rule is written for: line two
      // rendered `- 12:` with the colon cut vertically in half — the precise artifact that
      // rule exists to prevent, one line down. `overflow` is required with it, because the
      // `hidden` that makes an ellipsis possible sits on `.time-actual` and does not
      // inherit; an A/B on the same live row with only `text-overflow` still sheared.
      expect(
        declared('.grid-event-disclosure.grid-time-wrap .time .time-actual .time-end', 'overflow'),
      ).toBe('hidden');
      expect(
        declared(
          '.grid-event-disclosure.grid-time-wrap .time .time-actual .time-end',
          'text-overflow',
        ),
      ).toBe('ellipsis');

      // Line one needs no declaration of its own and must not grow one by cargo cult: its
      // text becomes an anonymous block box inside the outer span, and the browser applies
      // that span's ellipsis to it. Pinned here so the pairing stays legible — the ellipsis
      // line two needs explicitly is the one line one already inherits structurally.
      expect(
        declared(
          '.grid-event-disclosure .time .time-actual > span:not(.time-text):not(.allday-badge)',
          'display',
        ),
      ).toBe('block');
      expect(
        declared(
          '.grid-event-disclosure .time .time-actual > span:not(.time-text):not(.allday-badge)',
          'text-overflow',
        ),
      ).toBe('ellipsis');

      // Every degradation must come after the rung that reveals the row.
      const reveal = CSS.indexOf('.grid-event-disclosure:where(.grid-time-fits) .time');
      expect(reveal).toBeGreaterThan(-1);
      expect(CSS.indexOf('.grid-time-no-icon')).toBeGreaterThan(reveal);
      expect(CSS.indexOf('.grid-time-no-end')).toBeGreaterThan(reveal);
      expect(CSS.indexOf('.grid-time-wrap')).toBeGreaterThan(reveal);

      // A folded countdown that fits no line is left out by a class only the fit sets, so the
      // time it would otherwise have cost stays. Hidden outright: its words would reach the
      // block's edge, and its separator alone was what the row could not afford.
      expect(
        declared(
          '.grid-event-disclosure.grid-time-no-countdown .time .time-actual .time-text > .time-countdown',
          'display',
        ),
      ).toBe('none');
      // And the time it leaves behind cannot break: Firefox drew "10:0" over "0" without this.
      expect(
        declared(
          '.grid-event-disclosure.grid-time-no-countdown .time .time-actual .time-text',
          'white-space',
        ),
      ).toBe('nowrap');
      expect(CSS.indexOf('.grid-time-no-countdown')).toBeGreaterThan(reveal);

      // `no-end` and `wrap` are mutually exclusive by construction — the ladder never sets
      // both, and a withdrawn wrap swaps one for the other — but they target the same
      // element at the same specificity, so if that ever stopped holding source order would
      // silently decide it. Pin the order that makes a withdrawal safe: `wrap` last means
      // a stale `wrap` would win, so the withdrawal must remove it rather than mask it.
      expect(CSS.indexOf('.grid-time-wrap')).toBeGreaterThan(CSS.indexOf('.grid-time-no-end'));
    });

    it('keeps grid detail rows from being sliced under wrapped titles', () => {
      // happy-dom has no layout engine, so this does not measure the narrow-column failure
      // directly. It pins the CSS contract that fixes it in browsers: the grid-only wrapper
      // gets the event box height, the title area is allowed to shrink and clip, and the
      // detail rows keep their full line height instead of becoming half-visible text.
      expect(declared('.grid-event-disclosure', 'height')).toBe('100%');
      expect(declared('.grid-event-disclosure .event-content', 'height')).toBe('100%');
      expect(declared('.grid-event-disclosure .summary-row', 'display')).toBe('none');
      expect(declared('.grid-event-disclosure .summary-row', 'flex')).toBe('0 0 auto');
      expect(declared('.grid-event-disclosure .summary-row', 'overflow')).toBe('hidden');
      expect(declared('.grid-event-disclosure .summary', 'min-height')).toBe('0');
      // No padding of its own; only the room a clamping summary keeps above its first line,
      // which its top margin gives back.
      expect(declared('.grid-event-disclosure .summary', 'padding-block')).toBe(
        'var(--calendar-card-summary-ink-room, 0px) 0',
      );
      expect(declared('.grid-event-disclosure .summary', 'margin-top')).toBe(
        'calc(-1 * var(--calendar-card-summary-ink-room, 0px))',
      );
      expect(declared('.grid-event-disclosure .event-title', '-webkit-line-clamp')).toBe(
        'var(--calendar-card-grid-title-lines-compact)',
      );
      expect(CSS).toContain('-webkit-line-clamp: var(--calendar-card-grid-title-lines-medium);');
      expect(CSS).toContain('-webkit-line-clamp: var(--calendar-card-grid-title-lines-expanded);');
      expect(declared('.grid-event-disclosure .time', 'flex')).toBe('0 0 auto');
      expect(declared('.grid-event-disclosure .time', 'min-width')).toBe('0');
      expect(declared('.grid-event-disclosure .time', 'overflow')).toBe('hidden');
      expect(declared('.grid-event-disclosure .time', 'text-overflow')).toBe('ellipsis');
      expect(declared('.grid-event-disclosure .time', 'white-space')).toBe('nowrap');
      expect(declared('.grid-event-disclosure .time', 'flex-wrap')).toBe('nowrap');
      expect(declared('.grid-event-disclosure .time-actual', 'min-width')).toBe('0');
      expect(declared('.grid-event-disclosure .time-text', 'white-space')).toBe('nowrap');
      expect(declared('.grid-event-disclosure .time .time-actual .time-text', 'overflow')).toBe(
        'visible',
      );
      expect(
        declared('.grid-event-disclosure .time .time-actual .time-text', 'text-overflow'),
      ).toBe('clip');
      expect(declared('.grid-event-disclosure .time .time-actual .time-text', 'white-space')).toBe(
        'normal',
      );
      expect(declared('.grid-event-disclosure .location', 'flex')).toBe('0 0 auto');
    });

    it('breaks grid weather only between its words, and gives up its chips before the row', () => {
      // List and Columns keep break-word on the weather row (the own-row tests above); grid
      // does not, because a block in a narrow lane broke "Partly cloudy" one fragment a line,
      // "Par / tly / clo / udy". There a word too wide for the line runs past it, and
      // grid-weather-fit.ts reads that and writes what the rules below hide.
      expect(
        declared(
          '.grid-event-disclosure .time-location .event-weather .event-weather-text',
          'overflow-wrap',
        ),
      ).toBe('normal');
      // 0,4,0, so it beats the 0,3,0 own-row rule wherever either sits in the file.
      expect(declared('.time-location .event-weather .event-weather-text', 'overflow-wrap')).toBe(
        'break-word',
      );
      const fit = [
        ...CSS.matchAll(/\.event-weather\[data-grid-weather-fit([^\]]*)\]([^{,]*)[,{]/g),
      ].map((rule) => `${rule[1]}${rule[2].replace(/\s+/g, ' ').trimEnd()}`);
      expect(fit).toEqual([
        "~='condition' .weather-condition",
        "~='uv' .weather-uv-index",
        "='none'",
      ]);
      expect(
        declared(
          ".grid-event-disclosure .event-weather[data-grid-weather-fit~='condition'] .weather-condition",
          'display',
        ),
      ).toBe('none');
      expect(
        declared(".grid-event-disclosure .event-weather[data-grid-weather-fit='none']", 'display'),
      ).toBe('none');
    });

    it('ends a too-narrow grid time on an ellipsis rather than mid-glyph', () => {
      // The defect this pins: a grid time row was cut through a digit -- "10:00 - 12" with
      // the second colon sheared in half -- rather than ellipsized. happy-dom has no layout
      // engine, so this is the CSS contract, measured in Chromium against the real cascade
      // and recorded here.
      //
      // Why none of the ellipsis declarations one test above did this job: `.time` is a
      // block whose only child is the block-level flex box `.time-actual`, so it has no
      // inline content to ellipsize; `.time-actual` is `display: flex`, and text-overflow
      // does not apply to a flex container. The element that actually clips is the span
      // inside, and it inherits `display: -webkit-box` from the time_max_lines rule. A
      // -webkit-box cannot draw a text-overflow ellipsis at all, and the clamp that would
      // draw its own resolves to `none` at the shipped default of time_max_lines: 0. So it
      // hid the overflow and marked nothing. Adding `text-overflow: ellipsis` to the span
      // alone renders pixel-identically to the defect; blockifying it is the part that
      // works.
      const span =
        '.grid-event-disclosure .time .time-actual > span:not(.time-text):not(.allday-badge)';
      expect(declared(span, 'display')).toBe('block');
      expect(declared(span, 'text-overflow')).toBe('ellipsis');

      // The clamp being replaced is already unreachable here, which is why blockifying
      // costs nothing: grid pins this text to one line, so no line count above one can be
      // reached whatever time_max_lines is set to.
      expect(declared('.grid-event-disclosure .time', 'white-space')).toBe('nowrap');

      // Scoping, in both directions. The unscoped rule must keep -webkit-box, because list
      // and column rely on it and on their own `white-space: normal` to *wrap* this text
      // instead of slicing it -- both were measured at zero clipped rows and the fix must
      // not reach them. If this assertion fails, the fix has leaked out of grid.
      const global = '.time .time-actual > span:not(.time-text):not(.allday-badge):not(.now-time)';
      expect(declared(global, 'display')).toBe('-webkit-box');
      expect(declared(global, 'text-overflow')).toBe('');
      expect(rulesFor(span)).toHaveLength(1);
      // The room above its first line and its inline-axis clip are rules of their own, shared
      // with the location and description ("Marks above and below the line"); they set no
      // display, so the clamp's display is still declared once.
      expect(rulesFor(global).filter((rule) => /(^|;)\s*display\s*:/.test(rule.body))).toHaveLength(
        1,
      );

      // `.time-text` keeps its own path and is excluded from the selector above. It wraps
      // by design so a folded countdown breaks inside itself rather than dropping the whole
      // flex item to its own line; ellipsizing it would regress that.
      expect(declared('.grid-event-disclosure .time .time-actual .time-text', 'white-space')).toBe(
        'normal',
      );
    });

    it('sizes the grid axis gutter from its visible labels with fixed inline padding', () => {
      // The gutter is `max-content` so it is exactly as wide as the widest hour label and
      // no wider, with the breathing room fixed either side rather than baked into a
      // width. A translated all-day caption used to sit in this column and set that
      // width for everything else; it was dropped, so the hours decide it again.
      expect(declared('.grid-axis', 'box-sizing')).toBe('border-box');
      expect(declared('.grid-axis', 'padding-inline')).toBe('4px 8px');
      expect(declared('.grid-axis', 'overflow')).toBe('hidden');
      expect(declared('.grid-axis-label', 'top').replace(/\s+/g, ' ')).toBe(
        'clamp(0px, calc(var(--calendar-card-grid-axis-label-top) - 0.5em), calc(100% - 1em))',
      );
      expect(declared('.grid-axis-sizer', 'visibility')).toBe('hidden');
      expect(declared('.grid-axis-sizer span', 'display')).toBe('block');
    });

    it('keeps the all-day track at its banners while the time track takes the rest', () => {
      expect(declared('.grid-container', 'grid-template-rows').replace(/\s+/g, ' ')).toBe(
        'auto auto auto var(--calendar-card-grid-body-height, 720px)',
      );
      expect(declared('.grid-allday-band', 'min-height')).toBe('');
      expect(declared('.grid-allday-band', 'overflow-y')).toBe('');
      expect(declared('.grid-allday-band', 'align-content')).toBe('start');
    });

    it('prevents invisible sizing labels from creating phantom vertical scroll overflow', () => {
      expect(declared('.grid-axis-sizer', 'height')).toBe('0');
      expect(declared('.grid-axis-sizer', 'overflow')).toBe('hidden');
    });

    it('dims a past all-day banner, which has no event-content to dim', () => {
      // `.past-event .event-content` is the card's only dimming rule, and a grid banner
      // emits a bare title span rather than an event-content wrapper -- so it carried the
      // past-event class from the day it was written with nothing selecting it. A finished
      // holiday stayed bright while the finished meeting under it dimmed.
      expect(declared('.past-event .event-content', 'opacity')).toBe(
        'var(--calendar-card-past-event-opacity, 0.6)',
      );
      expect(declared('.grid-banner.past-event .grid-banner-title', 'opacity')).toBe(
        'var(--calendar-card-past-event-opacity, 0.6)',
      );
      expect(declared('.grid-banner.past-event .month-bar-start-label', 'opacity')).toBe(
        'var(--calendar-card-past-event-opacity, 0.6)',
      );
      for (const selector of ['.event', '.grid-event', '.grid-banner', '.event-title']) {
        expect(declared(selector, 'opacity'), selector).toBe('');
      }
    });

    it('matches all-day banner titles to timed event titles', () => {
      expect(declared('.grid-banner-title', 'font-size')).toBe(
        'var(--calendar-card-font-size-event)',
      );
      // The weight every title of a layout reads (backlog item 680), 500 in Grid as on a timed title.
      expect(declared('.grid-banner-title', 'font-weight')).toBe(
        'var(--calendar-card-font-weight-event, 500)',
      );
      expect(declared('.event-title', 'font-weight')).toBe(
        'var(--calendar-card-font-weight-event, 500)',
      );
      expect(declared('.grid-banner-title', 'line-height')).toBe('1.2');
      expect(declared('.grid-banner-title', 'color')).toBe('var(--calendar-card-color-event)');
    });

    it('breaks a grid event title at spaces, and inside a word only as a last resort', () => {
      // Three values, three different failures, and the middle one is the trap. The
      // inherited `hyphens: auto` broke `Conference` as `Con-fer-en` in a lane-split
      // block, so it read as three words. Correcting that to `overflow-wrap: normal`
      // was worse: a word wider than the block overflowed and was clipped
      // horizontally, and since the clamp was never reached there was no ellipsis to
      // mark it — the block rendered `Conferen` with the `ce` silently gone, verified
      // live at 7 columns. `break-word` prefers spaces and breaks inside a word only
      // when that word cannot fit a line alone, so no character is ever dropped.
      expect(declared('.grid-event-disclosure .event-title', 'overflow-wrap')).toBe('break-word');
      expect(declared('.grid-event-disclosure .event-title', 'word-break')).toBe('normal');
      expect(declared('.grid-event-disclosure .event-title', 'hyphens')).toBe('manual');
    });

    it('draws clipped grid events with a subtle continuation mark on the block edge', () => {
      expect(declared('.grid-event.clipped-top', 'border-block-start')).toBe('');
      expect(declared('.grid-event.clipped-bottom', 'border-block-end')).toBe('');
      expect(declared('.grid-event.clipped-top::before', 'border-block-start')).toBe(
        '1px dashed currentColor',
      );
      expect(declared('.grid-event.clipped-bottom::after', 'border-block-start')).toBe(
        '1px dashed currentColor',
      );
      expect(declared('.grid-event.clipped-top::before', 'opacity')).toBe('0.45');

      // Both marks sit ON the block's own edge, and this is a declaration check standing
      // in for a paint one — happy-dom lays nothing out, so the pixel rows were measured
      // on the deployed build at one device pixel per CSS pixel, on a block clipped at
      // both ends of an 09:00–12:00 band whose closing rule painted row 1905:
      //
      //   edge     1px (before)                  0 (after)
      //   top      dashes row 1763, one row of   dashes row 1762, flush under the band's
      //            block background below the    lower rule, which ends at 1761.56
      //            rule that ends at 1761.56
      //   bottom   dashes row 1904, the row      dashes row 1905, the rule's own row —
      //            ABOVE the closing rule        the translucent rule composites over
      //                                          them at (113,130,137) against the
      //                                          (121,139,147) they paint alone
      //
      // The pair reads asymmetrically and paints symmetrically: the mark is the
      // pseudo-element's only box, a border-block-start on a zero-height box, so top: 0
      // lands on the block's first row and bottom: 0 on its last.
      expect(declared('.grid-event.clipped-top::before', 'top')).toBe('0');
      expect(declared('.grid-event.clipped-bottom::after', 'bottom')).toBe('0');
    });
  });
});

/** One line of CSS with its whitespace collapsed, so a wrapped value compares as written. */
function flat(value: string): string {
  return value.replace(/\s+/g, ' ').replace(/\( /g, '(').replace(/ \)/g, ')').trim();
}

/**
 * The text of every top-level at-rule block whose prelude is exactly `prelude`, joined.
 *
 * `rulesFor` reads top-level rules only, which is what lets the tests above prove a rule is
 * not inside a media query. A rule that is meant to be inside an `@supports` or a
 * `(hover: hover)` query needs the opposite question asked, so this finds the blocks.
 */
function atRuleBlock(prelude: string): string {
  const blocks: string[] = [];
  let start = CSS.indexOf(`${prelude} {`);
  while (start !== -1) {
    const open = CSS.indexOf('{', start);
    let depth = 0;
    let end = open;
    for (; end < CSS.length; end++) {
      if (CSS[end] === '{') depth++;
      else if (CSS[end] === '}' && --depth === 0) break;
    }
    blocks.push(CSS.slice(open + 1, end));
    start = CSS.indexOf(`${prelude} {`, end);
  }
  expect(blocks.length, `no ${prelude} block`).toBeGreaterThan(0);
  return blocks.join('\n');
}

/** The body of `selector`'s rule inside a block of CSS text, flattened. */
function bodyIn(block: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = new RegExp(`(?:^|[\\s,}])${escaped}\\s*\\{([^}]*)\\}`).exec(block);
  expect(match, `no ${selector} rule`).not.toBeNull();
  return flat(match![1]);
}

describe('a tappable event', () => {
  // The hover wash is gated on `(hover: hover)`, and the card's ripple is muted over events,
  // so on touch the pressed wash is the only thing a tap on an event shows. `declared` sees
  // top-level rules only, so finding these there also proves they are not inside that
  // media query.
  // The popover opens over the event as the press ends, and the ripple finishes the press after
  // that; muting by :hover and :active alone let it flash across the card then.
  it("keeps the card's ripple still through a whole press marked as an event's or a day's", () => {
    expect(
      flat(declared('ha-card[data-own-press] > ha-ripple', '--ha-ripple-pressed-opacity')),
    ).toBe('0');
  });

  // Backlog item 732: every event washes in its own color, its calendar's where it has one, the
  // card's accent otherwise, mixed into the text color (STATE_INK) so a very light or very dark
  // calendar still shows. The washes are declared on the event, as a custom property holding var()
  // resolves where it is declared: inherited from the card, they would be the card's accent.
  it('washes an event in its own color, 9% hovered and 18% pressed, from tokens', () => {
    expect(flat(declared('.event-interactive:active', 'box-shadow'))).toBe(
      'inset 0 0 0 100vmax var(--calendar-card-wash-pressed)',
    );
    expect(bodyIn(atRuleBlock('@media (hover: hover)'), '.event-interactive:hover')).toBe(
      'box-shadow: inset 0 0 0 100vmax var(--calendar-card-wash-hover);',
    );
    // At rest a transparent shadow of the same shape, so the wash fades rather than snaps.
    expect(flat(declared('.event-interactive', 'box-shadow'))).toBe(
      'inset 0 0 0 100vmax transparent',
    );
    const ink =
      'color-mix(in srgb, var(--calendar-card-state-color) 72%, var(--primary-text-color))';
    expect(flat(declared('ha-card', '--calendar-card-state-color'))).toBe(
      'var(--ha-ripple-hover-color)',
    );
    expect(flat(declared('ha-card', '--calendar-card-wash-hover'))).toBe(
      `color-mix(in srgb, ${ink} var(--calendar-card-wash-hover-share, 9%), transparent)`,
    );
    expect(flat(declared('ha-card', '--calendar-card-wash-pressed'))).toBe(
      `color-mix(in srgb, ${ink} var(--calendar-card-wash-pressed-share, 18%), transparent)`,
    );
    expect(flat(declared('.event-interactive', '--calendar-card-state-color'))).toBe(
      'var(--calendar-card-event-accent-bar-color, var(--ha-ripple-hover-color))',
    );
    expect(flat(declared('.event-interactive', '--calendar-card-wash-hover'))).toBe(
      `color-mix(in srgb, ${ink} var(--calendar-card-event-hover-share, ` +
        'var(--calendar-card-wash-hover-share, 9%)), transparent)',
    );
    expect(flat(declared('.event-interactive', '--calendar-card-wash-pressed'))).toBe(
      `color-mix(in srgb, ${ink} var(--calendar-card-event-pressed-share, ` +
        'var(--calendar-card-wash-pressed-share, 18%)), transparent)',
    );
  });

  // The tinted washes were currentColor mixes, which Safari 16.4 and 16.5 crash on in a
  // box-shadow, so they sat behind content-visibility. The own-color washes mix a custom property,
  // so every event takes one rule and nothing is gated.
  it('mixes no wash from currentColor, so no event wash is gated on content-visibility', () => {
    expect(CSS).not.toMatch(/--calendar-card-event-wash-/);
    for (const block of CSS.split('@supports (content-visibility: auto)').slice(1)) {
      expect(block.slice(0, block.indexOf('\n}'))).not.toContain('.event-interactive');
    }
  });

  it("washes the list button's whole cell, not the button itself, in the same colors", () => {
    expect(flat(declared('.event-button:active::before', 'background-color'))).toBe(
      'var(--calendar-card-wash-pressed)',
    );
    expect(declared('.event-button.event-interactive:active', 'box-shadow')).toBe('none');
    expect(bodyIn(atRuleBlock('@media (hover: hover)'), '.event-button:hover::before')).toContain(
      'background-color: var(--calendar-card-wash-hover);',
    );
  });

  it('steps a tinted event further, 13% and 24%, its own color already under it', () => {
    // The card writes both only while events are tinted; unwritten, the card's shares stand. Both
    // directions, so neither a share dropped from tinted cards nor one leaking onto untinted cards
    // passes.
    for (const opacity of [undefined, 0]) {
      const props = generateCustomPropertiesObject(
        buildConfig(opacity === undefined ? {} : { event_background_opacity: opacity }),
      );
      expect(Object.keys(props)).not.toContain('--calendar-card-event-hover-share');
      expect(Object.keys(props)).not.toContain('--calendar-card-event-pressed-share');
    }
    for (const opacity of [1, 25, 100]) {
      const props = generateCustomPropertiesObject(
        buildConfig({ event_background_opacity: opacity }),
      );
      expect(props['--calendar-card-event-hover-share']).toBe('13%');
      expect(props['--calendar-card-event-pressed-share']).toBe('24%');
    }
  });

  it('raises every share in a dark theme, and writes nothing in a light one', () => {
    expect(darkStrengths(buildConfig({}), false)).toEqual({});
    expect(darkStrengths(buildConfig({ event_background_opacity: 25 }), false)).toEqual({});
    const shares = {
      '--calendar-card-wash-hover-share': '13%',
      '--calendar-card-wash-pressed-share': '25%',
      '--calendar-card-disc-hover-share': '24%',
      '--calendar-card-disc-pressed-share': '34%',
    };
    expect(darkStrengths(buildConfig({}), true)).toEqual(shares);
    expect(darkStrengths(buildConfig({ event_background_opacity: 25 }), true)).toEqual({
      ...shares,
      '--calendar-card-event-hover-share': '17%',
      '--calendar-card-event-pressed-share': '30%',
    });
  });
});

describe("the card's own accent", () => {
  /** The ripple's hover and press colors and the vertical lines' color, in that order. */
  const accentColors = (accent: string) => {
    const props = generateCustomPropertiesObject(buildConfig({ accent_color: accent }));
    return [
      props['--ha-ripple-hover-color'],
      props['--ha-ripple-pressed-color'],
      props['--calendar-card-line-color-vertical'],
    ];
  };

  it('is accent_color', () => {
    expect(accentColors('rgb(1, 2, 3)')).toEqual(['rgb(1, 2, 3)', 'rgb(1, 2, 3)', 'rgb(1, 2, 3)']);
  });

  it('is the shipped accent where accent_color is the home-assistant sentinel, or empty', () => {
    // The sentinel asks each calendar for its color and is no color itself. Written through,
    // it reaches every rule that reads the property as a word: the focus rings on the card and
    // on events vanish, as they did from v4.1.0, and the ripple, an untinted event's wash and a
    // toolbar control's hover fill are handed it as their color.
    const shipped = String(Config.DEFAULT_CONFIG.accent_color);
    expect(shipped).toBe('var(--primary-color, #03a9f4)');
    expect(accentColors('home-assistant')).toEqual([shipped, shipped, shipped]);
    expect(accentColors('')).toEqual([shipped, shipped, shipped]);
  });

  it('is what every focus ring reads, so the guard covers them all', () => {
    const rings = [...CSS.matchAll(/outline:\s*2px solid var\((--[\w-]+)\)/g)].map((m) => m[1]);
    expect(rings.length).toBeGreaterThan(3);
    // The theme's primary rings only a search result's moment of highlight, which is no focus ring.
    expect(new Set(rings)).toEqual(
      new Set(['--calendar-card-focus-ring-color', '--primary-color']),
    );
    const primary = RULES.filter((r) => /outline:\s*2px solid var\(--primary-color\)/.test(r.body));
    expect(primary.flatMap((r) => r.selectors).every((s) => s.includes('search-ring'))).toBe(true);
  });

  it('mixes the focus ring from it, 40% into the text color, which clears 3:1 (backlog item 732)', () => {
    const ring = declarations(cardStyles.cssText).filter(
      (d) => d.property === '--calendar-card-focus-ring-color',
    );
    const at = (supports: boolean) =>
      ring
        .filter((d) => d.at.some((a) => a.startsWith('@supports not')) !== supports)
        .map((d) => `${d.selectors.join(', ')} | ${flat(d.value)}`);
    // Where the accent is written inline: on the card, and on the Day Panel's rows.
    expect(at(true)).toEqual([
      'ha-card, .day-panel-rows | color-mix(in srgb, var(--ha-ripple-hover-color) 40%, var(--primary-text-color))',
    ]);
    expect(at(false)).toEqual(['ha-card, .day-panel-rows | var(--primary-text-color)']);
  });
});

describe('the toolbar controls', () => {
  it('rest in a neutral gray and take the card hover color over it on hover and press', () => {
    // The card's accent mixed into the text color, at the wash's shares (backlog item 732).
    const ink =
      'color-mix(in srgb, var(--calendar-card-state-color) 72%, var(--primary-text-color))';
    expect(flat(declared('.card-toolbar', '--calendar-card-toolbar-fill'))).toBe(
      'color-mix(in srgb, var(--primary-text-color) 8%, transparent)',
    );
    expect(flat(declared('.card-toolbar', '--calendar-card-toolbar-fill-hover'))).toBe(
      `color-mix(in srgb, ${ink} var(--calendar-card-wash-hover-share, 9%), ` +
        'var(--calendar-card-toolbar-fill))',
    );
    expect(flat(declared('.card-toolbar', '--calendar-card-toolbar-fill-pressed'))).toBe(
      `color-mix(in srgb, ${ink} var(--calendar-card-wash-pressed-share, 18%), ` +
        'var(--calendar-card-toolbar-fill))',
    );
  });

  it('paint hover and press from those properties, and never tint the selected view', () => {
    const hover = atRuleBlock('@media (hover: hover)');
    // A segment lays the step over its track, which is the gray already, so it draws what a button
    // beside it draws rather than the gray twice (backlog item 558).
    expect(bodyIn(hover, '.view-switcher-segment:not(.selected):hover')).toBe(
      'background: var(--calendar-card-toolbar-step-hover);',
    );
    expect(declared('.view-switcher-segment:not(.selected):active', 'background')).toBe(
      'var(--calendar-card-toolbar-step-pressed)',
    );
    // Every segment is pressable at any width, so none is ever drawn as unavailable.
    expect(cardStyles.cssText).not.toMatch(/\.view-switcher-segment[^,{]*\.unavailable/);
    // The month's button rests on nothing, so it washes as an event does.
    expect(bodyIn(hover, '.toolbar-month-button:hover')).toBe(
      `background: ${flat(EVENT_WASH_HOVER.cssText)};`,
    );
    expect(declared('.toolbar-button:active', 'background')).toBe(
      'var(--calendar-card-toolbar-fill-pressed)',
    );
    expect(declared('.view-switcher-segment.selected', 'background')).toBe(
      'var(--calendar-card-toolbar-selected)',
    );
    // The surface property is set only under a see-through card background; see paintSelectedView.
    expect(
      declared('.view-switcher-segment.selected', 'background-color').replace(/\s+/g, ' '),
    ).toBe(
      'var( --calendar-card-toolbar-selected-surface, var(--calendar-card-toolbar-selected) )',
    );
  });
});

describe("the card's ripple over the toolbar", () => {
  // Every control that keeps its presses from the card (`stopCardGesture`), and nothing else.
  const CONTROLS = [
    '.toolbar-button',
    '.toolbar-month-button',
    // The way back from an opened day.
    '.day-way-back',
    '.view-switcher',
    '.date-navigation',
    '.toolbar-legend',
    '.legend-menu',
    // The menu the configuration's own buttons fold into keeps its presses as the filter's does.
    '.custom-menu',
    // And so does the menu of views a collapsed switcher opens.
    '.layout-menu',
  ];

  it('stays still while the pointer is on a control, as it does over an event', () => {
    // A control keeps its presses, rim and near misses included, so the ripple's hover must not
    // promise a tap there; it washed the card blue behind a control washing blue. Top level, so
    // it is not gated on (hover: hover) like the controls' fill.
    const rules = RULES.filter((rule) =>
      rule.selectors.some(
        (selector) => selector.startsWith('ha-card:has(.') && selector.includes('.toolbar'),
      ),
    );
    expect(rules).toHaveLength(1);
    expect(rules[0].selectors).toEqual(
      CONTROLS.map((control) => `ha-card:has(${control}:hover) > ha-ripple`),
    );
    expect(declared(rules[0].selectors[0], '--ha-ripple-hover-opacity')).toBe('0');
  });

  it('still ripples over the rows around the controls, which are the card', () => {
    // When the rows kept their whole width from the card, the hover flickered on and off in
    // stripes as a pointer crossed the header; now only the controls mute it.
    expect(CSS).not.toContain('.card-toolbar:hover');
    expect(CSS).not.toContain('.toolbar-identity > .card-header:hover');
  });
});

describe('the legend and refresh', () => {
  it('turns the icon for a load the card started itself only once the days would dim', () => {
    // The same wait as the dimmed days', so a load that ends at once shows neither, and one that
    // lasts shows both together.
    const pending = flat(declared('.content-container.page-pending', 'transition')).split(' ');
    expect(declared('.refresh-button.busy.unasked .toolbar-button-icon', 'animation-delay')).toBe(
      pending[pending.length - 1],
    );
    expect(declared('.refresh-button.busy .toolbar-button-icon', 'animation-delay')).toBe('');
  });

  it('shows the corner spinner for a load the card started itself only once the days would dim', () => {
    // Where there is no refresh button, the corner stands in for it, and waits as long: a load
    // that ends within a few frames painted the spinner for them, a flash with nothing to say.
    const pending = flat(declared('.content-container.page-pending', 'transition')).split(' ');
    const wait = pending[pending.length - 1];
    const appear = flat(declared('.loading-indicator.unasked', 'animation')).split(' ');
    expect(appear).toEqual(['ccp-appear', '0s', 'linear', wait, 'both']);
    expect(
      flat(/@keyframes ccp-appear\s*\{((?:\s*[a-z]+\s*\{[^}]*\})+)\s*\}/.exec(CSS)?.[1] ?? ''),
    ).toBe('from { opacity: 0; } to { opacity: 1; }');
    expect(declared('.loading-indicator', 'animation')).toBe('');
  });

  it('turns the refresh icon while the card loads, one turn in the shortest a press shows', () => {
    // A press turns it for at least REFRESH_MIN_TURN, which is meant to be one whole turn.
    expect(declared('.refresh-button.busy .toolbar-button-icon', 'animation')).toBe(
      `ccp-spin ${Constants.TIMING.REFRESH_MIN_TURN / 1000}s linear infinite`,
    );
  });

  it('stops the refresh arrow when a load ends', () => {
    expect(
      declared('.refresh-button:not(.busy) .toolbar-button-icon', 'animation-play-state'),
    ).toBe('paused');
  });

  it('washes the button in the success or error color after a refresh, as strong as a press', () => {
    expect(flat(declared('.toolbar-button.refresh-button.refresh-done', 'background'))).toBe(
      'color-mix(in srgb, var(--success-color, #4caf50) 20%, var(--calendar-card-toolbar-fill))',
    );
    expect(flat(declared('.toolbar-button.refresh-button.refresh-failed', 'background'))).toBe(
      'color-mix(in srgb, var(--error-color, #db4437) 20%, var(--calendar-card-toolbar-fill))',
    );
    expect(declared('.toolbar-button:active', 'background')).toBe(
      'var(--calendar-card-toolbar-fill-pressed)',
    );
  });

  it('colors the check and the alert, on the button and in the corner alike', () => {
    // The ink of each color, which reads where the color alone does not (backlog item 784).
    for (const icon of [
      '.refresh-done .toolbar-button-icon',
      '.refresh-failed .toolbar-button-icon',
      '.loading-indicator-icon',
    ]) {
      expect(declared(icon, 'fill')).toBe(WASHED_INK.cssText);
    }
    const source = '--calendar-card-accent-ink-source';
    for (const [phase, color] of [
      ['done', 'var(--success-color, #4caf50)'],
      ['failed', 'var(--error-color, #db4437)'],
    ]) {
      for (const where of ['.toolbar-button.refresh-button', '.loading-indicator']) {
        expect(declared(`${where}.refresh-${phase}`, source)).toBe(color);
      }
    }
  });

  it('marks a folded legend that hides a calendar with a dot in the primary color', () => {
    expect(declared('.legend-button.filtered::after', 'background')).toBe('var(--primary-color)');
  });

  it('outlines the filtered dot in forced colors, which drop its fill and ring (DESIGN A45, N23)', () => {
    const dot = declarations(cardStyles.cssText)
      .filter((d) => d.selectors.includes('.legend-button.filtered::after'))
      .map((d) => `${d.at.join(' ')} | ${d.property}: ${d.value}`.trim());
    expect(dot).toContain('@media (forced-colors: active) | outline: 2px solid Highlight');
    expect(dot.filter((each) => each.includes('outline'))).toHaveLength(1);
  });

  it('gives a filter menu with a profile’s chevron room for a name (DESIGN A46)', () => {
    expect(declared('.legend-menu', 'min-width')).toBe('248px');
    expect(declared('.legend-menu:has(.legend-menu-disclose)', 'min-width')).toBe(
      'min(320px, calc(100vw - 16px))',
    );
    // Never wider than the screen leaves it.
    expect(declared('.legend-menu', 'max-width')).toBe('calc(100vw - 16px)');
  });

  it("tints a chip from its calendar's accent, and grays a hidden one", () => {
    expect(declared('.legend-chip', 'background')).toBe(
      'color-mix(in srgb, var(--calendar-card-legend-color) 24%, transparent)',
    );
    expect(declared('.legend-chip.hidden-calendar', 'background')).toBe(
      'var(--calendar-card-toolbar-fill)',
    );
  });

  it('cuts a long name short rather than letting one chip take the row', () => {
    expect(declared('.legend-chip-label', 'max-width')).toBe('14em');
    expect(declared('.legend-chip-label', 'overflow')).toBe('hidden');
    expect(declared('.legend-chip-label', 'text-overflow')).toBe('ellipsis');
  });

  it("draws the menu on the theme's card surface, not this card's own background", () => {
    // `background_color` may make the card transparent; a menu over the events must not be.
    // Where the theme's card surface is see-through, `paintMenu` in `menu.ts` hands the
    // background color an opaque one in its own property; everywhere else the property is unset
    // and the background color is the card surface again.
    expect(declared('.legend-menu', 'background')).toBe(
      'var(--ha-card-background, var(--card-background-color, #fff))',
    );
    expect(declared('.legend-menu', 'background-color').replace(/\s+/g, ' ')).toBe(
      'var( --calendar-card-legend-menu-surface, var(--ha-card-background, var(--card-background-color, #fff)) )',
    );
  });

  it("keeps the stand-ins the menu's colors are read off hidden, in those colors", () => {
    // Drawn inside the menu so nothing is added to the card for the read; see `paintMenu` in
    // `menu.ts`. The surface's stand-in carries the menu's own background, so the color handed
    // over never feeds back into the next read.
    expect(declared('.legend-menu-surface', 'display')).toBe('none');
    expect(declared('.legend-menu-surface', 'background')).toBe(
      declared('.legend-menu', 'background'),
    );
    // The same value again, where `surfaceColor` in `surface.ts` reads it as written, to tell a
    // background shorthand from a color.
    expect(declared('.legend-menu-surface', '--calendar-card-surface-value')).toBe(
      declared('.legend-menu', 'background'),
    );
    expect(declared('.legend-menu-page', 'display')).toBe('none');
    expect(declared('.legend-menu-page', 'background-color')).toBe(
      'var(--primary-background-color)',
    );
  });

  it("keeps the selected view's stand-in value beside its background, as the menu's does", () => {
    // `surfaceColor` in `surface.ts` reads the value as written off the stand-in, to tell a
    // background shorthand, which the segment's background color cannot fall back to, from a
    // color. It has to be the value the stand-in paints, or the two answers disagree.
    expect(declared('.view-switcher-probe', '--calendar-card-surface-value')).toBe(
      declared('.view-switcher-probe', 'background'),
    );
    expect(declared('.view-switcher-probe', 'background')).toBe(
      'var(--calendar-card-toolbar-selected)',
    );
  });

  it('mutes the ripple over the chips as one control, their gaps and touch target included', () => {
    // The chips' box is padded around them for the touch target and keeps their presses, so
    // the ripple stays still over all of it rather than flickering between two chips.
    expect(
      declared('ha-card:has(.toolbar-legend:hover) > ha-ripple', '--ha-ripple-hover-opacity'),
    ).toBe('0');
  });
});

describe('the toolbar layout', () => {
  /** The height all that can be pressed in the heading row has, at the usual text size. */
  const CONTROL = 'var(--calendar-card-heading-control, 24px)';
  /** The height the row itself gives them, which larger text reaches past. */
  const LINE = 'var(--calendar-card-heading-line, 24px)';
  const usual = (row: string) => Number.parseFloat(declared(row, '--calendar-card-heading-line'));
  /** A length in px, as a number. */
  const px = (value: string, control = 24): number => {
    const share = /^calc\((\d?\.?\d+) \* var\(--calendar-card-heading-control, 24px\)\)$/.exec(
      flat(value),
    );
    if (value === CONTROL || value === LINE || share) return control * Number(share?.[1] ?? 1);
    const match = /^(-?\d*\.?\d+)px$/.exec(value);
    expect(match, `${value} is not in px`).not.toBeNull();
    return Number(match![1]);
  };

  it('sets the title over the month in one block, and centers the arrows and chips on its capitals', () => {
    // No grid places the rows any more: the title is drawn inside the heading row, so the
    // header needs no placement rule of its own.
    expect(declared('.header-container.has-toolbar', 'display')).toBe('');
    expect(rulesFor('.header-container.has-toolbar > .card-header')).toEqual([]);
    expect(declared('.toolbar-identity', 'flex-direction')).toBe('column');
    // The row aligns its items' feet, and the card writes how far the middle of the month's
    // capitals stands above that foot; each control is raised by that, less half its height.
    expect(declared('.card-toolbar.toolbar-heading', 'align-items')).toBe('flex-end');
    expect(flat(declared('.toolbar-heading > .toolbar-heading-end', 'margin-block-end'))).toBe(
      `calc(var(--calendar-card-heading-middle, 15px) - ${LINE} / 2)`,
    );
    // The chips' box is padded to hold their touch targets, and pulled back by as much, so the
    // padding comes off the same distance too.
    const [padBlock, padInline] = declared('.toolbar-legend', 'padding').split(' ');
    expect(padInline).toBe('4px');
    expect(flat(declared('.toolbar-legend', 'margin-block-end'))).toBe(
      `calc(var(--calendar-card-heading-middle, 15px) - ${LINE} / 2 - ${padBlock})`,
    );
    expect(declared('.toolbar-legend', 'margin')).toBe(`-${padBlock} -${padInline}`);
    // The card reads the capitals from a box one capital tall, standing on the month's baseline,
    // with an em-based stand-in declared first for a browser without the cap unit.
    expect(declared('.toolbar-month-cap', 'height')).toBe('1cap');
    expect(rulesFor('.toolbar-month-cap')[0].body).toMatch(/height: 0\.7em;\s*height: 1cap;/);
    expect(declared('.toolbar-month-cap', 'vertical-align')).toBe('baseline');
  });

  it("draws the heading row's controls smaller than the action row's, the icons in proportion", () => {
    expect(declared('.toolbar-button', 'height')).toBe('36px');
    expect(declared('.view-switcher', 'height')).toBe('36px');
    expect(px(declared('.date-navigation', 'height'))).toBe(24);
    expect(px(declared('.legend-chip', 'height'))).toBe(24);
    // A chevron is half its icon box tall, so the arrows fill 44% of their button; the house,
    // which fills more of its box, is as tall as they are.
    const arrow = px(declared('.date-navigation-segment .date-navigation-direction', 'width'));
    expect(arrow / 2 / px(declared('.date-navigation', 'height'))).toBeCloseTo(0.44, 2);
    expect(px(declared('.date-navigation-segment .toolbar-button-icon', 'width'))).toBe(15);
    // The chips keep Home Assistant's control text size.
    expect(declared('.legend-chip', 'font-size')).toBe('var(--ha-font-size-m, 14px)');
  });

  it('gives all that can be pressed in the heading row one height, at every text size', () => {
    // Backlog item 1016: the way back stood 4px taller than what is beside it, and with larger text
    // each of them had another height.
    const pressed = ['.date-navigation-segment', '.mode-control', '.day-way-back', '.legend-chip'];
    expect(pressed.map((each) => declared(each, 'height'))).toEqual(pressed.map(() => CONTROL));
    for (const each of [...pressed, '.mode-button']) {
      expect(declared(each, 'min-height'), each).toBe('');
      expect(declared(`.large-controls ${each}`, 'height'), each).toBe('');
    }
    expect(declared('.mode-button', 'height')).toBe('');
    expect([usual('.toolbar-heading'), usual('.toolbar-heading.large-controls')]).toEqual([24, 32]);
    // A line of their words, enlarged by a theme or by the device: in an em, so it is read in the
    // size of each control's own text, which a theme may give as a percentage or a keyword.
    const token = flat(declared('.toolbar-heading', '--calendar-card-heading-control'));
    expect(token).toBe(
      'max(var(--calendar-card-heading-line), calc(1.2 * var(--calendar-card-text-em, 1em)))',
    );
    expect(token).not.toContain('--ha-font-size');
    // Every one that reads it says that size itself, and takes no more of the row than the rest.
    for (const each of pressed) {
      expect(declared(each, 'font-size'), each).toBe('var(--ha-font-size-m, 14px)');
      expect(
        flat(declared(each, 'margin-block')).replace(/\( | \)/g, (at) => at.trim()),
        each,
      ).toBe(`calc((${LINE} - ${CONTROL}) / 2)`);
    }
    expect(px(declared('.date-navigation', 'height'))).toBe(24);
    // Beside the action row's own buttons, theirs.
    const command = declared('.toolbar-button', 'height');
    for (const row of ['.toolbar-heading.no-month', '.todo-title-end']) {
      expect(declared(row, '--calendar-card-heading-line')).toBe(command);
      expect(flat(declared(row, '--calendar-card-heading-control'))).toBe(token);
    }
  });

  it("shrinks the title to a label, and hands the title's size and color to the month", () => {
    const eyebrow = '.toolbar-identity > .card-header';
    expect(declared(eyebrow, 'color')).toBe('var(--secondary-text-color)');
    expect(declared(eyebrow, 'font-size')).toBe('var(--ha-font-size-m, 14px)');
    expect(declared(eyebrow, 'float')).toBe('none');
    // A long title wraps in the room the month takes, and never widens the block the chips
    // are measured against.
    expect(declared(eyebrow, 'contain')).toBe('inline-size');
    // The same two properties the title reads with the toolbar off, so title_font_size and
    // title_color style whichever is the card's headline.
    expect(declared('.toolbar-month', 'font-size')).toBe(declared('.card-header', 'font-size'));
    expect(declared('.toolbar-month', 'color')).toBe(declared('.card-header', 'color'));
    expect(declared('.toolbar-month', 'font-variant-numeric')).toBe('tabular-nums');
  });

  it("sets the month's name bold and its year regular, in every copy alike", () => {
    expect(declared('.toolbar-month-name', 'font-weight')).toBe('var(--ha-font-weight-bold, 700)');
    expect(declared('.toolbar-month', 'font-weight')).toBe('var(--ha-font-weight-normal, 400)');
    // The heading, the room kept and the months measured all mark the name with the same class,
    // so a weight set anywhere but on the heading or that class would make one copy wider than
    // the others, and the room kept or the width measured wrong.
    const weighted = RULES.filter(
      (rule) =>
        rule.selectors.some((selector) => selector.includes('toolbar-month')) &&
        /(^|;)\s*font-weight\s*:/.test(rule.body),
    ).map((rule) => rule.selectors.join(', '));
    expect(weighted).toEqual(['.toolbar-month', '.toolbar-month-name']);
  });

  it('centers the switcher by sharing the room beside it equally between the two groups', () => {
    for (const group of ['.toolbar-start', '.toolbar-end']) {
      expect(declared(group, 'flex'), group).toBe('1 1 0');
      expect(declared(group, 'min-width'), group).toBe('max-content');
    }
    expect(declared('.toolbar-end', 'justify-content')).toBe('flex-end');
    expect(declared('.card-toolbar.toolbar-actions', 'flex-wrap')).toBe('wrap');
  });

  it('spaces reset and refresh as it spaces the filter and add, with no wider gap', () => {
    expect(declared('.card-toolbar.toolbar-actions', 'gap')).toBe('8px');
    expect(declared('.toolbar-end', 'gap')).toBe(declared('.toolbar-start', 'gap'));
    expect(rulesFor('.toolbar-end > .reset-button + .refresh-button')).toEqual([]);
  });

  it('keeps the arrows at the row end in every layout, and centers the chips like the switcher', () => {
    // The arrows' group is pushed to the end whatever the row holds, so next stays under the
    // finger page after page.
    expect(declared('.toolbar-heading-end', 'margin-inline-start')).toBe('auto');
    expect(declared('.toolbar-heading-end', 'justify-content')).toBe('flex-end');
    // While the chips show, the title's block and the arrows' group share the room beside them
    // equally, as the action row's groups do beside the switcher, and the block keeps the
    // month's widest name.
    for (const group of ['.toolbar-identity', '.toolbar-heading-end']) {
      const shown = `.toolbar-heading.chips-shown > ${group}`;
      expect(declared(shown, 'flex'), group).toBe(declared('.toolbar-start', 'flex'));
      expect(declared(shown, 'min-width'), group).toBe('max-content');
    }
    // Without the chips the block takes what the arrows leave, and the month in it may shrink.
    expect(declared('.toolbar-identity', 'flex')).toBe('1 1 auto');
    expect(declared('.toolbar-identity', 'min-width')).toBe('0');
    expect(declared('.toolbar-month', 'min-width')).toBe('0');
    expect(declared('.toolbar-month.with-picker', 'margin-inline-start')).toBe('-8px');
  });

  it('hides reset while there is nothing to undo, keeping its room, unless a keyboard holds it', () => {
    const hidden = '.toolbar-button.reset-button.unavailable:not(.alone):not(:focus-visible)';
    const dimmed = '.toolbar-button.reset-button.unavailable:not(.reset-done)';
    // Hidden with visibility, so it keeps its room and nothing moves when it appears, and it
    // leaves the tab order and the accessibility tree with it. Never display: none.
    expect(declared(hidden, 'visibility')).toBe('hidden');
    expect(declared(dimmed, 'display')).toBe('');
    // A pointer press focuses a button in some browsers, so only a keyboard's focus may keep
    // it, dimmed, once the press has done its work; so is a reset alone in its row, which would
    // otherwise leave the row an empty strip.
    expect(rulesFor('.toolbar-button.reset-button.unavailable:not(:focus)')).toEqual([]);
    expect(rulesFor('.toolbar-button.reset-button.unavailable:not(:focus-visible)')).toEqual([]);
    expect(declared(dimmed, 'opacity')).toBe('0.38');
    // It fades out, and the visibility follows once the fade is over; appearing is immediate.
    // The fade lasts as long as the card waits before giving it its U-turn back.
    const fade = Constants.TIMING.RESET_FADE;
    expect(declared(hidden, 'opacity')).toBe('0');
    expect(flat(declared(hidden, 'transition'))).toBe(
      `opacity ${fade}ms ease, visibility 0s linear ${fade}ms`,
    );
    expect(bodyIn(atRuleBlock('@media (prefers-reduced-motion: reduce)'), hidden)).toBe(
      'transition: none;',
    );
  });

  it('keeps the check and its wash while reset fades out, so the U-turn never shows on the way', () => {
    // Fading, the button is both .reset-done and .unavailable: the dimmed look, gray and 38%,
    // must not reach it, or the button turns gray before it goes.
    expect(rulesFor('.toolbar-button.reset-button.unavailable')).toEqual([]);
    expect(
      declared('.toolbar-button.reset-button.unavailable:not(.reset-done)', 'background'),
    ).toBe('var(--calendar-card-toolbar-fill)');
  });

  it("shows home's filled house in the wash refresh shows its check in, over hover and press", () => {
    const wash = (selector: string) => flat(declared(selector, 'background'));
    const homeDone = '.date-navigation .date-navigation-segment.home-done';
    expect(wash(homeDone)).toBe(wash('.toolbar-button.refresh-button.refresh-done'));
    expect(declared('.home-done .toolbar-button-icon', 'fill')).toBe(WASHED_INK.cssText);
    expect(declared(homeDone, '--calendar-card-accent-ink-source')).toBe(
      'var(--success-color, #4caf50)',
    );
    // One class more than the hover and press rules, so the pointer still on it after the
    // press does not paint over it.
    const specificity = (selector: string) => (selector.match(/[.:][\w-]+/g) ?? []).length;
    expect(specificity(homeDone)).toBeGreaterThan(specificity('.date-navigation-segment:hover'));
  });

  it('shows the check after a press in the wash refresh shows its own in', () => {
    const wash = (selector: string) => flat(declared(selector, 'background'));
    expect(wash('.toolbar-button.reset-button.reset-done')).toBe(
      wash('.toolbar-button.refresh-button.refresh-done'),
    );
    expect(declared('.reset-done .toolbar-button-icon', 'fill')).toBe(WASHED_INK.cssText);
  });

  it('sets the title close over the month, so the two read as one heading', () => {
    expect(declared('.toolbar-identity > .card-header', 'margin')).toBe('0');
    expect(declared('.toolbar-identity > .card-header', 'line-height')).toBe('1.2');
    expect(declared('.toolbar-month', 'line-height')).toBe('1.2');
    // The month button is its line tall and no taller, so nothing pushes the two apart.
    expect(declared('.toolbar-month-button', 'padding-block')).toBe('0');
    expect(declared('.toolbar-month-button', 'margin')).toBe('0');
    expect(declared('.toolbar-month-button', 'min-height')).toBe('');
    expect(declared('.card-toolbar.toolbar-heading', 'margin-bottom')).toBe('12px');
  });

  it("wraps the month's hover in a pill close around its words, clear of the title", () => {
    expect(declared('.toolbar-month-button', 'border-radius')).toBe('999px');
  });

  it('lines the rows up with the title in the list, and with the content edge in column and grid', () => {
    // The rows carry the title's 8px, so the label over the month needs none of its own.
    expect(declared('.card-toolbar', 'padding-inline-start')).toBe('8px');
    expect(declared('.toolbar-identity > .card-header', 'margin')).toBe('0');
    for (const view of ['column-view', 'grid-view']) {
      expect(declared(`.calendar-card-pro.${view} .card-toolbar`, 'padding-inline-start')).toBe(
        '0',
      );
      expect(declared(`.calendar-card-pro.${view} .card-header`, 'margin-inline-start')).toBe('0');
    }
  });

  it('draws every command as a round icon, and the views as words or pictograms', () => {
    // A command is an icon and never words, so its button is as wide as it is tall.
    expect(declared('.toolbar-button', 'width')).toBe(declared('.toolbar-button', 'height'));
    expect(declared('.toolbar-button', 'padding')).toBe('0');
    expect(rulesFor('.toolbar-button.icon-only')).toEqual([]);
    // A view is its word, padded, or its pictogram, square on the track.
    expect(declared('.view-switcher-segment', 'padding')).toBe('0 14px');
    expect(declared('.view-switcher-segment.icon-only', 'width')).toBe('34px');
    expect(declared('.view-switcher-segment.icon-only', 'padding')).toBe('0');
  });

  it('works out the width for the views in words from the widths the stylesheet draws', () => {
    // The card adds each command's width and the gaps between them to the switcher's own
    // threshold, so its numbers must be the ones the row is drawn with.
    expect(declared('.toolbar-button', 'width')).toBe(`${Constants.UI.TOOLBAR_COMMAND_WIDTH}px`);
    // A switcher offering fewer views gives back each one's word and its segment's padding.
    expect(declared('.view-switcher-segment', 'padding')).toBe(
      `0 ${Constants.UI.TOOLBAR_SWITCHER_SEGMENT_PADDING}px`,
    );
    // The row's inset and the gap either side of the switcher, its track's own padding, each word
    // and its segment's padding, and 3px to spare.
    const words = Object.values(Constants.UI.TOOLBAR_SWITCHER_WORD_WIDTH);
    expect(Constants.UI.TOOLBAR_SWITCHER_LABEL_MIN_WIDTH).toBe(
      Constants.UI.TOOLBAR_ROW_INSET.month +
        2 * Constants.UI.TOOLBAR_COMMAND_GAP +
        2 * parseFloat(declared('.view-switcher', 'padding')!) +
        words.reduce((sum, word) => sum + word, 0) +
        words.length * 2 * Constants.UI.TOOLBAR_SWITCHER_SEGMENT_PADDING +
        3,
    );
    for (const gap of [
      declared('.card-toolbar.toolbar-actions', 'gap'),
      declared('.toolbar-start', 'gap'),
      declared('.toolbar-end', 'gap'),
    ]) {
      expect(gap).toBe(`${Constants.UI.TOOLBAR_COMMAND_GAP}px`);
    }
  });

  it("works out the legend's strip from the gaps and gutter the stylesheet draws", () => {
    // The strip's room is the room chips that fit have, less its wider gaps and its end gutter
    // (`utils/toolbar-fold.ts` › `stripRoom`), so the card can judge either form from the other.
    const { UI } = Constants;
    expect(declared('.card-toolbar.toolbar-heading', 'gap')).toBe(`${UI.LEGEND_ROW_GAP}px`);
    expect(declared('.card-toolbar.toolbar-heading.chips-scroll', 'column-gap')).toBe(
      `${UI.LEGEND_STRIP_GAP}px`,
    );
    // Chips that fit give their box's inline padding back with a negative margin at both ends; a
    // strip keeps it at its end.
    expect(declared('.toolbar-legend', 'padding')).toBe(`10px ${UI.LEGEND_STRIP_GUTTER}px`);
    expect(declared('.toolbar-legend', 'margin')).toBe(`-10px -${UI.LEGEND_STRIP_GUTTER}px`);
    expect(declared('.toolbar-heading .toolbar-legend.scrolls', 'margin-inline-end')).toBe('0');
  });

  it("works out the start group's room from the widths the stylesheet draws", () => {
    // The plan of which start controls fold (`utils/toolbar-fold.ts`) adds the switcher's
    // pictograms on their track, and the row's inset from the card's edges, to the commands.
    const { UI } = Constants;
    expect(declared('.view-switcher-segment.icon-only', 'width')).toBe(
      `${UI.TOOLBAR_SWITCHER_SEGMENT_WIDTH}px`,
    );
    expect(declared('.view-switcher', 'padding')).toBe(`${UI.TOOLBAR_SWITCHER_TRACK_PADDING}px`);

    const px = (value: string): number => {
      expect(value).toMatch(/^(\d+px|0)$/);
      return Number.parseFloat(value);
    };
    // Home Assistant draws the card's border, 1px on either side by default; the rest is ours.
    const border = 2 * 1;
    // List: the card's padding shorthand, its block sides set aside, pads 16px at the inline end
    // and 8px at the start, and the row adds its own start padding for the title's margin.
    const sides = declared('ha-card', 'padding')
      .replace(/calc\((?:[^()]|\([^()]*\))*\)/g, 'calc')
      .split(/\s+/);
    expect(sides).toEqual(['calc', '16px', 'calc', '8px']);
    const list =
      border + px(sides[1]) + px(sides[3]) + px(declared('.card-toolbar', 'padding-inline-start'));
    // Column, grid and month pad the card alike on both sides, and drop the row's own padding.
    const column =
      border +
      2 * px(declared('.calendar-card-pro.column-view', 'padding-inline')) +
      px(declared('.calendar-card-pro.column-view .card-toolbar', 'padding-inline-start'));
    expect(declared('.calendar-card-pro.grid-view', 'padding-inline')).toBe(
      'var(--calendar-card-grid-inset)',
    );
    const grid =
      border +
      2 * px(declared('.calendar-card-pro.grid-view', '--calendar-card-grid-inset')) +
      px(declared('.calendar-card-pro.grid-view .card-toolbar', 'padding-inline-start'));
    // Month pads the card as column does.
    const month =
      border +
      2 * px(declared('.calendar-card-pro.month-view', 'padding-inline')) +
      px(declared('.calendar-card-pro.month-view .card-toolbar', 'padding-inline-start'));
    expect({ list, column, grid, month }).toEqual(UI.TOOLBAR_ROW_INSET);
  });

  it('draws the collapsed switcher as a 60px pill, its pictogram and caret inside it', () => {
    // The plan collapses the switcher where its segments do not fit; the pill's 60px is what
    // the narrowest row then needs, 314px for the reported card (toolbar-fold.test.ts).
    const px = (selector: string, property: string) =>
      Number.parseFloat(declared(selector, property));
    const [start, end] = declared('.toolbar-button.view-switcher-pill', 'padding-inline')
      .split(/\s+/)
      .map(Number.parseFloat);
    const content =
      px('.view-switcher-icon', 'width') +
      px('.toolbar-button.view-switcher-pill', 'gap') +
      px('.view-switcher-caret', 'width');
    expect(start + content + end).toBe(60);
    expect(declared('.toolbar-button.view-switcher-pill', 'width')).toBe('60px');
    // As tall as every command, so the row keeps one height in either form.
    expect(declared('.toolbar-button', 'height')).toBe(`${Constants.UI.TOOLBAR_COMMAND_WIDTH}px`);
  });

  it('draws the arrows as three round buttons apart, each a pill of its own', () => {
    expect(declared('.date-navigation', 'background')).toBe('');
    expect(declared('.date-navigation', 'gap')).toBe('4px');
    expect(declared('.date-navigation-segment', 'width')).toBe(CONTROL);
    expect(declared('.date-navigation-segment', 'height')).toBe(CONTROL);
    expect(declared('.date-navigation-segment', 'border-radius')).toBe('999px');
    expect(declared('.date-navigation-segment', 'background')).toBe(
      'var(--calendar-card-toolbar-fill)',
    );
  });

  it('gives every control a 44px touch target that never overlaps a neighbor', () => {
    /** How far a control's target reaches up and down beyond it, from its ::before. */
    const reach = (selector: string) => {
      const block =
        declared(`${selector}::before`, 'inset-block') || declared(`${selector}::before`, 'inset');
      return -px(block);
    };
    const tall = (selector: string, box = selector) =>
      px(declared(box, 'height')) + 2 * reach(selector);
    // The action row's 36px pills: 4px out on every side, inside the 8px gaps.
    expect(declared('.toolbar-button::before', 'inset')).toBe('-4px');
    expect(tall('.toolbar-button')).toBe(44);
    expect(px(declared('.card-toolbar.toolbar-actions', 'gap'))).toBeGreaterThanOrEqual(2 * 4);
    // The 24px chips: 10px up and down, 2px across, inside their 5px gaps. The way back beside them.
    expect(tall('.legend-chip')).toBe(44);
    expect(declared('.day-way-back::before', 'inset')).toBe('-10px -4px');
    expect(declared('.legend-chip::before', 'inset-inline')).toBe('-2px');
    expect(px(declared('.legend-chips', 'gap'))).toBeGreaterThanOrEqual(2 * 2);
    // The switcher's segments on their track: up and down to 44px, across only at the track's
    // ends, where 7px reaches as far as a pill's target would.
    const segment = '.view-switcher-segment';
    expect(tall(segment)).toBe(44);
    expect(declared(`${segment}::before`, 'inset-inline')).toBe('0');
    expect(declared(`${segment}:first-child::before`, 'inset-inline-start')).toBe('-7px');
    expect(declared(`${segment}:last-child::before`, 'inset-inline-end')).toBe('-7px');
    // The 24px arrows, three buttons apart: 10px up and down, 2px toward each other inside
    // their 4px gaps, and 6px outward at either end, which the row's 8px gap holds beside a
    // chip's 2px.
    const arrow = '.date-navigation-segment';
    expect(tall(arrow)).toBe(44);
    const across = -px(declared(`${arrow}::before`, 'inset-inline'));
    expect(across).toBe(2);
    expect(px(declared('.date-navigation', 'gap'))).toBeGreaterThanOrEqual(2 * across);
    const outward = -px(declared(`${arrow}:first-child::before`, 'inset-inline-start'));
    expect(outward).toBe(6);
    expect(declared(`${arrow}:last-child::before`, 'inset-inline-end')).toBe(`-${outward}px`);
    expect(px(declared('.card-toolbar.toolbar-heading', 'gap'))).toBeGreaterThanOrEqual(
      outward - px(declared('.legend-chip::before', 'inset-inline')),
    );
    // The chips' box pads itself by as much as their targets reach, so it never clips them.
    expect(declared('.toolbar-legend', 'overflow')).toBe('hidden');
    expect(px(declared('.toolbar-legend', 'padding').split(' ')[0])).toBe(reach('.legend-chip'));
    // The month, one line of the title's type: 10px down into the gap above the days and only
    // 2px up, so the title above keeps its own line for the card's tap action.
    expect(declared('.toolbar-month-button', 'position')).toBe('relative');
    expect(declared('.toolbar-month-button::before', 'position')).toBe('absolute');
    expect(declared('.toolbar-month-button::before', 'inset-block')).toBe('-2px -10px');
    expect(declared('.toolbar-month-button::before', 'inset-inline')).toBe('0');
  });

  describe('under toolbar.size: large', () => {
    const L = '.large-controls';
    /** Its controls' height, the one thing here they are drawn by. */
    const large = usual(`.toolbar-heading${L}`);

    it('draws the arrows, home and the chips between their usual size and the action row', () => {
      // The action row's buttons, whose spacing and icons the large controls take.
      expect(large).toBeGreaterThan(usual('.toolbar-heading'));
      expect(large).toBeLessThan(px(declared('.toolbar-button', 'height')));
      // The chips keep their text size. Nothing else in either row changes size.
      expect(declared(`${L} .legend-chip`, 'font-size')).toBe('');
      const enlarged = RULES.flatMap((rule) => rule.selectors).filter((s) => s.includes(L));
      expect(
        enlarged.every((s) =>
          /\.(date-navigation|mode-control|mode-button|legend-chip|toolbar-legend|toolbar-heading-end|day-way-back)|^\.toolbar-heading\.large-controls$/.test(
            s,
          ),
        ),
      ).toBe(true);
    });

    it("spaces them and draws their icons as the action row's buttons, so the bar reads as one", () => {
      // An icon's lines grow with the icon, so the arrows and home take the action row's icon
      // size, and their lines are as heavy as search's and refresh's.
      const icon = declared('.toolbar-button-icon', 'width');
      for (const selector of [
        `${L} .date-navigation-segment .toolbar-button-icon`,
        `${L} .date-navigation-segment .date-navigation-direction`,
      ]) {
        const drawn = (property: string) =>
          declared(selector, property) || declared(selector.replace(`${L} `, ''), property);
        expect(`${px(drawn('width'), large)}px`).toBe(icon);
        expect(`${px(drawn('height'), large)}px`).toBe(icon);
      }
      const gap = declared('.toolbar-end', 'gap');
      expect(declared(`${L} .date-navigation`, 'gap')).toBe(gap);
      expect(declared(`${L} .legend-chips`, 'gap')).toBe(gap);
    });

    it("centers them on the month's capitals by half their own height, as at the usual size", () => {
      expect(rulesFor(`.toolbar-heading${L} > .toolbar-heading-end`)).toEqual([]);
      const [padBlock, padInline] = declared(`${L} .toolbar-legend`, 'padding').split(' ');
      expect(flat(declared(`${L} .toolbar-legend`, 'margin-block-end'))).toBe(
        `calc(var(--calendar-card-heading-middle, 15px) - ${LINE} / 2 - ${padBlock})`,
      );
      expect(declared(`${L} .toolbar-legend`, 'margin')).toBe(`-${padBlock} -${padInline}`);
    });

    it("gives each a touch target 44px tall, reaching across as the action row's do", () => {
      const across = -px(declared('.toolbar-button::before', 'inset'));
      const reaches = [
        `${L} .legend-chip::before`,
        `${L} .date-navigation-segment::before`,
        `${L} .date-navigation-segment:first-child::before`,
        `${L} .date-navigation-segment:last-child::before`,
      ].map((selector) => ({
        block: -px(declared(selector, 'inset-block')),
        inline: -px(declared(selector, 'inset-inline')),
      }));
      for (const reach of reaches) {
        expect(large + 2 * reach.block).toBe(44);
        expect(reach.inline).toBe(across);
      }
      // Two neighbors, each reaching across their gap, never overlap: between the arrows,
      // between the chips, and an outer arrow beside the last chip across the row's gap.
      for (const gap of [
        declared(`${L} .date-navigation`, 'gap'),
        declared(`${L} .legend-chips`, 'gap'),
        declared('.card-toolbar.toolbar-heading', 'gap'),
      ]) {
        expect(px(gap)).toBeGreaterThanOrEqual(2 * across);
      }
      // The chips' box pads itself by as much as their targets reach, so it never clips them.
      const [padBlock, padInline] = declared(`${L} .toolbar-legend`, 'padding').split(' ');
      expect({ block: px(padBlock), inline: px(padInline) }).toEqual(reaches[0]);
    });
  });

  it('measures the months in full in a box of no size, so the measurement widens nothing', () => {
    expect(declared('.toolbar-month-measure', 'position')).toBe('absolute');
    expect(declared('.toolbar-month-measure', 'width')).toBe('0');
    expect(declared('.toolbar-month-measure', 'overflow')).toBe('hidden');
    expect(declared('.toolbar-month-probe', 'position')).toBe('absolute');
    expect(declared('.toolbar-month-probe', 'white-space')).toBe('nowrap');
  });
});

describe('the pulse today indicator', () => {
  it('holds the pulse still under reduced motion, in the list and everywhere else', () => {
    const placed = '.today-indicator-container:not(.inline) ha-icon.today-indicator.pulse';
    const plain = 'ha-icon.today-indicator.pulse';
    const reduced = atRuleBlock('@media (prefers-reduced-motion: reduce)')
      .split('}')
      .map((part) => part.split('{'))
      .filter((pair) => pair.length === 2)
      .map(([selectors, body]) => ({
        selectors: selectors.split(',').map((s) => s.replace(/\s+/g, ' ').trim()),
        body: flat(body),
      }));
    for (const selector of [plain, placed]) {
      expect(
        reduced.filter((rule) => rule.selectors.includes(selector)).map((rule) => rule.body),
        selector,
      ).toEqual(['animation: none;']);
    }
    // Outside the query it still pulses, and the list still runs its placed keyframes.
    expect(declared(plain, 'animation')).toBe('pulse-animation 2s infinite ease-in-out');
    expect(declared(placed, 'animation-name')).toBe('pulse-animation-placed');
  });
});

describe('the today tile', () => {
  const em = (value: string) => {
    const match = /^(\d*\.?\d+)em$/.exec(atUsualSize(value));
    expect(match, `${value} is not in em`).not.toBeNull();
    return Number(match![1]);
  };
  const height = () => em(declared('.day.today-tile', 'height'));

  it('keeps a 1.5em footprint in the list, and its own height in the column and grid headers', () => {
    // In the list the tile and its air above and below fill 1.5em of the date cell.
    const [block, inline] = declared('.day.today-tile', 'margin').split(/\s+/);
    expect(inline).toBe('auto');
    expect(height() + 2 * em(block)).toBeCloseTo(1.5, 10);
    // In a header the tile drops that air, and every other day reserves exactly its height,
    // so the numbers stay level across the columns without sitting far below their weekdays.
    expect(declared('.column-date-content .day.today-tile', 'margin')).toBe('0');
    expect(
      em(declared('.column-date-content.with-today-tile .day:not(.today-tile)', 'min-height')),
    ).toBe(height());
  });

  it('is wider than tall, and narrower than the list date cell it sits in', () => {
    const width = em(declared('.day.today-tile', 'width'));
    expect(width).toBe(1.45);
    expect(height()).toBe(1.2);
    // The list cell is 1.75 times day_font_size wide (`--calendar-card-date-column-width`).
    expect(
      generateCustomPropertiesObject(buildConfig({ day_font_size: '20px' }))[
        '--calendar-card-date-column-width'
      ],
    ).toBe('35px');
    expect(width).toBeLessThan(1.75);
  });

  it('rounds its corners in em, as a share of its height, so they stay round, not oval', () => {
    // A percentage radius on a tile that is not square is a share of the width across and
    // of the height down, which draws every corner as an ellipse.
    expect(em(declared('.day.today-tile', 'border-radius')) / height()).toBeCloseTo(0.225, 3);
    const squircle = bodyIn(atRuleBlock('@supports (corner-shape: squircle)'), '.day.today-tile');
    expect(squircle).toContain('corner-shape: squircle;');
    const radius = /border-radius: ([^;]+);/.exec(squircle)![1];
    expect(em(radius) / height()).toBeCloseTo(0.38, 3);
  });

  it('draws proportional figures, so a 1 does not hang in a slot as wide as a 0', () => {
    expect(declared('.day.today-tile', 'font-variant-numeric')).toBe('proportional-nums');
  });

  it('centers the digits on their cap height where text-box is supported', () => {
    expect(declared('.day.today-tile', 'display')).toBe('flex');
    expect(
      bodyIn(atRuleBlock('@supports (text-box: trim-both cap alphabetic)'), '.day.today-tile'),
    ).toBe(
      'display: block; text-align: center; align-content: center; ' +
        'text-box: trim-both cap alphabetic;',
    );
  });

  it('keeps its own layout in the column and grid headers', () => {
    // The header lays out every other day's number as a flex box at a specificity the tile's
    // own rules cannot outrank. Matching the tile too would undo the cap-height centering.
    expect(rulesFor('.column-date-content.with-today-tile .day')).toEqual([]);
    expect(declared('.column-date-content.with-today-tile .day:not(.today-tile)', 'display')).toBe(
      'flex',
    );
    expect(declared('.column-date-content .day.today-tile', 'margin')).toBe('0');

    // And no other rule, at any depth, may set the display of an element the tile could be:
    // any selector whose subject is a `.day`, not its pseudo-element, and does not leave the
    // tile out. A later rule at the tile's own specificity would win just as the old one did.
    const innermost = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, prelude, body]) => ({
      selectors: prelude.split(',').map((s) => s.replace(/\s+/g, ' ').trim()),
      body,
    }));
    expect(innermost.length).toBeGreaterThan(RULES.length);
    const couldBeTile = (selector: string) => {
      const subject = selector.split(/[\s>+~]+/).pop() ?? '';
      return (
        /\.day(?![\w-])/.test(subject) &&
        !subject.includes('::') &&
        !subject.includes(':not(.today-tile)')
      );
    };
    const setters = innermost
      .filter((rule) => /(^|;)\s*display\s*:/.test(rule.body))
      .flatMap((rule) => rule.selectors.filter(couldBeTile));
    // The base rule's flex and the text-box branch's block: the tile's own two.
    expect(setters).toEqual(['.day.today-tile', '.day.today-tile']);
  });
});

/**
 * `time_position: title`: the time at the end of the title's line, at any width, in a box of its
 * own that list view's weather badge shares. After a title that wraps, over a room the card sizes
 * to it at the end of the title's text, and cut at a limit of two lines or more; or after a title
 * kept to one line, which scrolls or ends in "…".
 *
 * Every declaration is pinned by value, and the set of rules naming the placement is pinned
 * whole, at any depth. That pins what the stylesheet says, not what a browser draws from it:
 * nothing here lays anything out. CSS is the one layer the DOM tests in
 * tests/time-position.test.ts cannot see, so a rule dropped from here would pass every one of
 * them. What the rules do on screen was measured in browsers with the harness, and two of them
 * exist because it caught a fault: "Now" stacked a letter to a line before the rule that keeps
 * it whole, and an all-day pill with a folded countdown left the title a few pixels before list
 * view's badge rows took column view's rules. A rule left over from the earlier
 * design, which let the time drop to a line of its own, names `.title-time-row` and fails here
 * as well.
 */
describe('the time beside the title', () => {
  const ROW = '.time-beside-title > .summary-row';
  const ASIDE = `${ROW} > .title-aside`;
  const WRAP = `${ROW}.title-wrap`;
  const CUT = `${WRAP}[data-title-cut='']`;
  const BELOW = `${WRAP}[data-title-cut='below']`;
  /** The box and the time in either layout. */
  const SHARED = '.time-beside-title .summary-row .title-aside';
  const TIME = `${SHARED} > .time`;
  const BADGE_ROW = '.time-beside-title .time-actual:has(> .allday-badge + .time-text)';

  /** Split a selector list at its top-level commas, so `:is(a, b)` stays one selector. */
  function splitSelectors(list: string): string[] {
    const parts: string[] = [];
    let depth = 0;
    let start = 0;
    for (let i = 0; i < list.length; i += 1) {
      if (list[i] === '(') depth += 1;
      else if (list[i] === ')') depth -= 1;
      else if (list[i] === ',' && depth === 0) {
        parts.push(list.slice(start, i));
        start = i + 1;
      }
    }
    parts.push(list.slice(start));
    return parts.map((part) => part.replace(/\s+/g, ' ').trim()).filter(Boolean);
  }

  /** A rule body as property to value, whitespace normalized as Prettier may break a value. */
  function declarationsOf(body: string): Record<string, string> {
    const out: Record<string, string> = {};
    for (const declaration of body.split(';')) {
      const colon = declaration.indexOf(':');
      if (colon === -1) continue;
      out[declaration.slice(0, colon).trim()] = declaration
        .slice(colon + 1)
        .replace(/\s+/g, ' ')
        .replace(/\(\s/g, '(')
        .replace(/\s\)/g, ')')
        .trim();
    }
    return out;
  }

  /**
   * Every innermost rule in the stylesheet, so a rule inside `@media` or `@supports` counts as
   * much as a top-level one; an at-rule's own prelude never reaches here as a selector.
   */
  const INNERMOST = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, prelude, body]) => ({
    selectors: splitSelectors(prelude),
    declarations: declarationsOf(body),
  }));

  /**
   * Every selector that names the placement, its box, or the earlier design's outer row, with the
   * whole declaration set of each rule it appears in, in source order. A rule added for the
   * placement, a declaration added to one of its rules, or a second rule repeating one of its
   * selectors all change this.
   */
  function placementRules(): Record<string, Array<Record<string, string>>> {
    const out: Record<string, Array<Record<string, string>>> = {};
    for (const rule of INNERMOST) {
      for (const selector of rule.selectors) {
        if (/time-beside-title|title-aside|title-time-row/.test(selector)) {
          (out[selector] ??= []).push(rule.declarations);
        }
      }
    }
    return out;
  }

  const one = (declarations: Record<string, string>) => [declarations];

  /** The whole of the placement's stylesheet, by value. */
  const EXPECTED: Record<string, Array<Record<string, string>>> = {
    // The title line keeps every rule of the title row, nowrap included, and aligns its two items
    // on the baseline rather than centering them.
    [ROW]: one({ 'align-items': 'baseline' }),
    // The title is its summary's baseline, beside every label kind.
    [`${ROW} > .summary-scroll > .event-title`]: one({ 'align-self': 'baseline' }),
    // The flex line's one baseline item sits at its top, so beside a sized picture taller than the
    // title's line the title moves down to the picture's middle (label-parts.test.ts).
    [`${ROW} > .summary-scroll:has(> .label-image) > .event-title`]: one({
      'margin-top': 'max(0px, (var(--calendar-card-label-image-size, 1em) - 1.2em) / 2)',
    }),
    // The box: as wide as its content, up to 60% of the line less the title's gutter, and never
    // narrower than what it cannot wrap.
    [ASIDE]: one({
      display: 'flex',
      'align-items': 'baseline',
      flex: 'none',
      'max-width': 'calc(60% - 12px)',
      'min-width': 'min-content',
    }),
    // List view's badge at the weather size, with the specificity of the rule that sizes it
    // beside the title, and on the time's baseline by its text.
    [':where(.title-aside) > .event-weather > .event-weather-text']: one({
      'font-size': 'var(--calendar-card-weather-event-font-size, 12px)',
      'align-self': 'baseline',
    }),
    // A calendar's text_scale, on the badge's icon: it sits in the row's unscaled font beside the
    // title, so a scaled event gives an em size the scale in full there (text-scale.ts).
    ['.event-text-scaled :where(.summary-row, .title-aside) > .event-weather ha-icon']: one({
      '--mdc-icon-size':
        'var(--calendar-card-weather-event-title-icon-size, var(--calendar-card-weather-event-icon-size, 14px))',
    }),
    [`${SHARED} > .event-weather`]: one({ 'margin-inline-end': '0' }),
    // The bullet, only after a badge, with the folded countdown's spacing.
    [`${SHARED} > .event-weather + .time::before`]: one({
      content: "'·'",
      'margin-inline': '4px',
    }),
    // The time as an item of the box, with none of the row it is below the title, and every line
    // of a time that wraps, or a pill wrapped above it, set against the end as the box is.
    [TIME]: one({
      width: 'auto',
      'margin-top': '0',
      'padding-inline-start': '0',
      'flex-wrap': 'nowrap',
      'justify-content': 'flex-end',
      'align-items': 'baseline',
      'column-gap': '0',
      'text-align': 'end',
    }),
    [`${TIME} > .time-actual`]: one({ 'margin-inline-start': '0', 'justify-content': 'flex-end' }),
    [`${TIME} .now-indicator`]: one({ 'overflow-wrap': 'normal' }),
    // A folded countdown's words, which move to the next line whole, on the time's baseline.
    [`${SHARED} .time-text > .time-countdown > .time-countdown-words`]: one({
      display: 'inline-block',
      'vertical-align': 'baseline',
    }),
    // The below-title exception must not lower the title-side phrase's min-content floor.
    ['.column-events .event-content:not(.time-beside-title) .time-text > .time-countdown > .time-countdown-words']:
      one({ 'overflow-wrap': 'anywhere' }),
    ['.lane-matrix .event-content:not(.time-beside-title) .time-text > .time-countdown > .time-countdown-words']:
      one({ 'overflow-wrap': 'anywhere' }),
    // The countdown alone, with times off.
    [`${TIME} > .time-countdown`]: one({
      'margin-inline': '0',
      'text-align': 'end',
      'white-space': 'normal',
    }),
    [`${TIME} > .time-countdown::before`]: one({ content: 'none' }),
    // A wrapping title: a block row, the title in its own formatting context and inline, and
    // the gap before the time said once, on the row, where the card reads it. The row ends 12px
    // short of the event, as every time does, so the title's lines stop where the time ends.
    [WRAP]: one({
      display: 'block',
      position: 'relative',
      width: 'auto',
      'margin-inline-end': '12px',
      '--calendar-card-title-room-gap': '12px',
    }),
    // Neither keeps room above the title's first line, nor cuts below its last: the summary
    // clamps nothing here, so with overflow: clip it cuts only the inline axis, and the inline
    // title takes no room. See "Marks above and below the line". The summary keeps its room at
    // the inline edges, which its margin gives back, and no gutter.
    [`${WRAP} > .summary:not(.summary-scroll)`]: [
      {
        display: 'flow-root',
        'margin-inline': 'calc(-1 * var(--calendar-card-summary-inline-room))',
        '--calendar-card-summary-ink-room': '0px',
      },
      { 'overflow-y': 'visible' },
    ],
    [`${WRAP} > .summary > .event-title`]: one({
      display: 'inline',
      '--calendar-card-title-ink-room': '0px',
      '--calendar-card-title-inline-room': '0px',
    }),
    // The room ending the title, drawn only once the card has sized it to the time, then floated
    // to the row's end, named by the direction the card measured, with the gap before it.
    [`${WRAP} > .summary > .title-room`]: one({ display: 'none' }),
    [`${WRAP}[data-title-fit] > .summary > .title-room`]: one({
      display: 'block',
      width: 'var(--calendar-card-title-room-width)',
      height: 'var(--calendar-card-title-room-height)',
    }),
    [`${WRAP}[data-title-fit='ltr'] > .summary > .title-room`]: one({
      float: 'right',
      'margin-left': 'var(--calendar-card-title-room-gap)',
    }),
    [`${WRAP}[data-title-fit='rtl'] > .summary > .title-room`]: one({
      float: 'left',
      'margin-right': 'var(--calendar-card-title-room-gap)',
    }),
    // The box: a line of its own under the title, at the end, until the room is sized; then over
    // the room, placed by its top so a time that grows before the next fit grows away from the
    // title. As wide as it needs, no wider than the row less the gap and the room a cut row keeps
    // at its inline edges, at the title's line height, and opened by the strut, a word joiner at
    // the title's size.
    [`${WRAP} > .title-aside`]: one({
      display: 'flex',
      'align-items': 'baseline',
      width: 'max-content',
      'max-width':
        'calc(100% - 2 * var(--calendar-card-title-row-room, 0px) - var(--calendar-card-title-room-gap))',
      'margin-inline-start': 'auto',
      'line-height': '1.2',
    }),
    [`${WRAP} > .title-aside > .title-strut`]: one({
      'font-size': 'var(--calendar-card-font-size-event)',
    }),
    // The time ends at the row's end, which already keeps the time's 12px, and an all-day pill
    // with nothing after it ends where every other time does, beside either kind of title.
    [`${WRAP} > .title-aside > .time`]: one({ 'margin-inline-end': '0' }),
    [`${TIME} > .time-actual > .allday-badge:last-child`]: one({ 'margin-inline-end': '0' }),
    // Over the room, by the end of its line, and lifted by its top margin where the card measures
    // that line is a taller picture's, with the title in its middle (title-fit.test.ts). Unset,
    // the margin is nothing.
    [`${WRAP}[data-title-fit] > .title-aside`]: one({
      position: 'absolute',
      top: 'calc(100% - var(--calendar-card-title-pad) - var(--calendar-card-title-room-height))',
      'margin-top': 'calc(-1 * var(--calendar-card-title-room-lift, 0px))',
    }),
    // Against the row's padding edge, inside the room a cut row keeps there.
    [`${WRAP}[data-title-fit='ltr'] > .title-aside`]: one({
      right: 'var(--calendar-card-title-row-room, 0px)',
    }),
    [`${WRAP}[data-title-fit='rtl'] > .title-aside`]: one({
      left: 'var(--calendar-card-title-row-room, 0px)',
    }),
    // Cut beside the time: the row clamps, .summary is no box of its own, and a float shaped to
    // the last lines keeps the time's room there.
    // The row's room above the first line, inside the clamp, is given back by its top margin,
    // and its room at the inline edges, which it cuts in place of its summary, by its inline
    // margin ("Marks above and below the line").
    [CUT]: one({
      display: '-webkit-box',
      '-webkit-box-orient': 'vertical',
      '-webkit-line-clamp': 'var(--calendar-card-title-max-lines)',
      overflow: 'hidden',
      'margin-bottom': 'var(--calendar-card-title-pad)',
      'padding-top': '0.375em',
      'margin-top': '-0.375em',
      'padding-inline': 'var(--calendar-card-event-row-room)',
      'margin-inline':
        'calc(-1 * var(--calendar-card-event-row-room)) calc(12px - var(--calendar-card-event-row-room))',
      '--calendar-card-title-row-room': 'var(--calendar-card-event-row-room)',
    }),
    // It cuts nothing, so it keeps no room at its inline edges either, and a label's hanging
    // indent stays as it is.
    [`${CUT} > .summary:not(.summary-scroll)`]: one({
      display: 'block',
      overflow: 'visible',
      'padding-bottom': '0',
      '--calendar-card-summary-inline-room': '0px',
    }),
    [`${CUT} > .summary::before`]: one({
      content: "''",
      width: 'calc(var(--calendar-card-title-room-width) + var(--calendar-card-title-room-gap))',
      height: 'var(--calendar-card-title-cut-end)',
      'shape-outside': 'inset(var(--calendar-card-title-cut-start) 0 0 0)',
    }),
    [`${WRAP}[data-title-fit='ltr'][data-title-cut=''] > .summary::before`]: one({
      float: 'right',
    }),
    [`${WRAP}[data-title-fit='rtl'][data-title-cut=''] > .summary::before`]: one({
      float: 'left',
    }),
    [`${WRAP}[data-title-cut] > .summary > .title-room`]: one({ display: 'none' }),
    [`${CUT} > .title-aside`]: one({ top: 'calc(100% - var(--calendar-card-title-room-height))' }),
    // Cut below the title: .summary clamps, and the row keeps room under it for the time.
    [BELOW]: one({ 'padding-bottom': 'var(--calendar-card-title-cut-below)' }),
    // It clamps, so it hides what passes its edges, with room above its first line on top of
    // its own padding.
    [`${BELOW} > .summary:not(.summary-scroll)`]: one({
      display: '-webkit-box',
      '-webkit-box-orient': 'vertical',
      '-webkit-line-clamp': 'var(--calendar-card-title-max-lines)',
      'padding-bottom': '0',
      'overflow-y': 'hidden',
      '--calendar-card-summary-ink-room': '0.25em',
    }),
    // An all-day badge with a countdown folded after it wraps as column view's does, in list
    // view too, so the pill and the countdown's longest word do not set the box's floor side
    // by side. These share column view's rules, whole.
    [`${BADGE_ROW}`]: one({ 'flex-wrap': 'wrap', 'margin-inline-start': '0' }),
    [`${BADGE_ROW} > .allday-badge`]: one({ 'max-width': 'calc(100% - 5px)' }),
    [`.time-beside-title .time-actual:has(> .allday-badge + .time-text > .time-countdown:first-child) > .allday-badge`]:
      one({ 'max-width': 'calc(100% - 9px - 0.5em)' }),
    [`.time-beside-title .time-actual .allday-badge + .time-text:has(> .time-countdown:first-child)`]:
      one({ display: 'contents' }),
    [`.time-beside-title .time-actual .allday-badge + .time-text > .time-countdown:first-child`]:
      one({ display: 'contents' }),
  };

  it('pins every rule naming the placement or its box, whole, at any depth', () => {
    expect(INNERMOST.length).toBeGreaterThan(RULES.length);
    expect(placementRules()).toEqual(EXPECTED);
  });

  it("lays out a badge row as column view's, rule for rule", () => {
    // Every title-mode selector here sits in a rule beside its column view and list-lanes twins,
    // so the three cannot drift apart: each rule naming one names all three.
    const twins = INNERMOST.filter((rule) =>
      rule.selectors.some((selector) => selector.startsWith('.time-beside-title .time-actual')),
    );
    expect(twins).toHaveLength(5);
    for (const rule of twins) {
      const title = rule.selectors.filter((s) => s.startsWith('.time-beside-title .time-actual'));
      expect(rule.selectors.filter((s) => !title.includes(s))).toEqual([
        ...title.map((s) => s.replace('.time-beside-title', '.column-events')),
        ...title.map((s) => s.replace('.time-beside-title', '.lane-matrix')),
      ]);
    }
  });

  it('keeps the title line one line where the title is: nothing lets it wrap', () => {
    // The title line of a one-line title is the title row, a flex row that never wraps, so the
    // time cannot leave it. No rule outside the grid, whatever else it names, may give it another
    // display or let it wrap, bar the wrapping title's own row, pinned whole above.
    expect(declared('.summary-row', 'display')).toBe('flex');
    const subjectIsTitleRow = (selector: string) =>
      /\.summary-row(?![\w-])[^\s>+~]*$/.test(selector) &&
      !selector.includes('grid') &&
      !selector.includes('.title-wrap');
    const settings = INNERMOST.flatMap((rule) =>
      rule.selectors
        .filter(subjectIsTitleRow)
        .flatMap((selector) =>
          ['display', 'flex-wrap']
            .filter((property) => property in rule.declarations)
            .map((property) => `${selector} { ${property}: ${rule.declarations[property]} }`),
        ),
    );
    expect(settings).toEqual(['.summary-row { display: flex }']);
    // The title has the rest: it grows from a basis of 0 and may shrink to nothing.
    expect(declared('.summary', 'flex')).toBe('1');
    expect(declared('.summary-scroll', 'min-width')).toBe('0');
  });

  it('relies on the scroll mode for the title: one line, clipped, with its ellipsis', () => {
    // The leaf gives every title beside a time the scroll_long_titles markup, and these are the
    // rules that keep it to one line. Under reduced motion nothing moves it, and the ellipsis is
    // what is left.
    expect(declared('.summary-scroll', 'display')).toBe('flex');
    const title = '.summary-scroll > .event-title.title-scrollable';
    expect(declared(title, 'white-space')).toBe('nowrap');
    expect(declared(title, 'overflow')).toBe('hidden');
    expect(declared(title, 'text-overflow')).toBe('ellipsis');
  });

  it('answers what the pinned values counter in the rules below the title', () => {
    // Below the title, .time is a wrapping row as wide as the event, 2px under the title.
    expect(declared('.time', 'width')).toBe('100%');
    expect(declared('.time', 'margin-top')).toBe('2px');
    expect(declared('.time', 'flex-wrap')).toBe('wrap');
    expect(declared('.time', 'justify-content')).toBe('space-between');
    expect(declared('.time', 'align-items')).toBe('center');
    expect(declared('.time', 'column-gap')).toBe('8px');
    // It keeps its end margin beside a title kept to one line, so it ends where the rows below
    // it do. Beside a wrapping title the row keeps it instead; see the next test.
    expect(declared('.time', 'margin-inline-end')).toBe('12px');
    // Column view's indent for the clock, which the time has no longer.
    expect(declared('.column-events .time', 'padding-inline-start')).toBe(
      'calc(var(--calendar-card-icon-size-time, 14px) + 4px)',
    );
    expect(declared('.column-events .time-actual', 'margin-inline-start')).toBe(
      'calc(-1 * (var(--calendar-card-icon-size-time, 14px) + 4px))',
    );
    // A countdown alone: list view's trailing placement and column view's dot.
    expect(declared('.time-countdown', 'margin-inline-start')).toBe('auto');
    expect(declared('.time-countdown', 'margin-inline-end')).toBe('12px');
    expect(declared('.time-countdown', 'white-space')).toBe('nowrap');
    expect(declared('.time-countdown', 'text-align')).toBe('right');
    expect(declared('.column-events .time-countdown::before', 'content')).toBe("'·'");
    // The badge beside the title, and the size it has there.
    expect(declared('.event-weather', 'margin-inline-end')).toBe('12px');
    expect(
      declared(':where(.summary-row) > .event-weather > .event-weather-text', 'font-size'),
    ).toBe('var(--calendar-card-weather-event-font-size, 12px)');
    // "Now" may break anywhere below the title.
    expect(declared('.time .now-indicator', 'overflow-wrap')).toBe('anywhere');
  });

  it("ends the time 12px short of the event in every layout, and a wrapping title's lines there too", () => {
    // Every time, countdown and weather badge set against the end of an event ends 12px short of
    // it, where the rows below the title end. Beside a title kept to one line the time does so by
    // its own end margin. A wrapping title's lines used to run on to the event's end, 12px past
    // the time beside their last line, which looked indented from them; giving the time up to
    // those lines broke the 12px everywhere else instead, so the row keeps the margin, and the
    // title's lines and the time both end there. Measured in every wrapping and capped row, list
    // and column, left to right and right to left, in Chromium and WebKit.
    const margin = declared('.time', 'margin-inline-end');
    expect(margin).toBe('12px');
    expect(declared('.event-weather', 'margin-inline-end')).toBe(margin);
    expect(declared('.time-countdown', 'margin-inline-end')).toBe(margin);
    // The wrapping row keeps it, and is as wide as the event less that: the rule every title
    // row has makes it as wide as the event, which a margin alone would push past the end.
    expect(declared('.summary-row', 'width')).toBe('100%');
    expect(declared(WRAP, 'width')).toBe('auto');
    expect(declared(WRAP, 'margin-inline-end')).toBe(margin);
    //
    // The title's lines end at .summary's content edge, which is the row's: the room the summary
    // keeps at its inline edges as padding, its margin takes back.
    const padding = declared('.summary', 'padding-inline');
    expect(padding).toBe('var(--calendar-card-summary-inline-room)');
    expect(declared(`${WRAP} > .summary:not(.summary-scroll)`, 'margin-inline')).toBe(
      `calc(-1 * ${padding})`,
    );
    // A row cut beside the time keeps that room as padding of its own, which its margin takes
    // back, keeping the 12px at its end, and the box is placed exactly that far in from the
    // row's padding edge. Every other row has neither, and the box falls back to the edge itself.
    const room = declared(CUT, 'padding-inline');
    expect(declared(CUT, 'margin-inline').replace(/\s+/g, ' ')).toBe(
      `calc(-1 * ${room}) calc(${margin} - ${room})`,
    );
    expect(declared(CUT, '--calendar-card-title-row-room')).toBe(room);
    expect(declared(WRAP, 'padding-inline')).toBe('');
    expect(declared(`${WRAP}[data-title-fit='ltr'] > .title-aside`, 'right')).toBe(
      'var(--calendar-card-title-row-room, 0px)',
    );
    expect(declared(`${WRAP}[data-title-fit='rtl'] > .title-aside`, 'left')).toBe(
      'var(--calendar-card-title-row-room, 0px)',
    );
    // Until the card has fitted it, the box is a line of its own, pushed to the end.
    expect(declared(`${WRAP} > .title-aside`, 'margin-inline-start')).toBe('auto');
    // Nothing in the box keeps room at its end: no rule naming it declares padding or a margin
    // on its end side, in any spelling.
    const endSide =
      /^(padding|margin)(-inline(-end)?|-left|-right)?$|^(inset-inline-end|right|left)$/;
    const endSpacing = (selectors: (selector: string) => boolean) =>
      INNERMOST.flatMap((rule) =>
        rule.selectors.filter(selectors).flatMap((selector) =>
          Object.entries(rule.declarations)
            .filter(([property]) => endSide.test(property))
            .map(([property, value]) => `${selector} { ${property}: ${value} }`),
        ),
      );
    const boxes = [
      ASIDE,
      `${WRAP} > .title-aside`,
      `${WRAP}[data-title-fit] > .title-aside`,
      `${CUT} > .title-aside`,
    ];
    for (const box of boxes) expect(rulesFor(box), box).not.toHaveLength(0);
    expect(endSpacing((selector) => boxes.includes(selector))).toEqual([]);

    // Nor does what the box holds, past what spaces one item from the next. Every rule that can
    // reach the time's content beside the title is listed, whatever it names, so a new one that
    // keeps room at the end, a .time-actual padding or a countdown margin, fails here rather than
    // only in a browser. Grid and the rows below the title are out of reach; so are separators
    // drawn before what they separate.
    const PATH =
      /\.(time|time-actual|time-text|time-end|time-countdown|allday-badge|now-time|now-indicator)(?![\w-])/;
    const subject = (selector: string) => {
      const compounds = selector.split(/\s*[\s>+~]\s*(?![^(]*\))/);
      return compounds[compounds.length - 1];
    };
    const onPath = (selector: string) =>
      !/::before|grid|\.time-location/.test(selector) &&
      (PATH.test(subject(selector)) ||
        (/^span\b/.test(subject(selector)) && /\.time(?![\w-])/.test(selector)));
    const wrapTime = `${WRAP} > .title-aside > .time`;
    const roomSpan = '.time .time-actual > span:not(.time-text):not(.allday-badge):not(.now-time)';
    expect(endSpacing(onPath)).toEqual([
      // Between "Now" and the time after it.
      '.time .now-indicator { margin-inline-end: calc(var(--calendar-card-now-gap) - 0.0675em) }',
      '.summary-snippet .now-indicator { margin-inline-end: calc(var(--calendar-card-now-gap) - 0.0675em) }',
      // Every time's 12px, which the wrapping row keeps in its place, below.
      '.time { margin-inline-end: 12px }',
      // Room at a field's inline edges, given back by an equal negative margin.
      '.time .time-actual .time-text > span { padding-inline: var(--calendar-card-time-inline-room, 0px) }',
      '.time .time-actual .time-text > span { margin-inline: calc(-1 * var(--calendar-card-time-inline-room, 0px)) }',
      // A folded countdown keeps none.
      '.time .time-actual .time-text > .time-countdown { padding-inline: 0 }',
      '.time .time-actual .time-text > .time-countdown { margin-inline-end: 0 }',
      // A countdown's 12px, which a countdown alone beside the title gives up, and column
      // view's too.
      '.time-countdown { margin-inline-end: 12px }',
      `${TIME} > .time-countdown { margin-inline: 0 }`,
      // The wrapping row's time ends at the row's end, which keeps the 12px.
      `${wrapTime} { margin-inline-end: 0 }`,
      // A pill with nothing after it ends where every other time does, beside either title.
      `${TIME} > .time-actual > .allday-badge:last-child { margin-inline-end: 0 }`,
      // Inside the pill, whose ground runs to its border.
      '.allday-badge { padding-inline: 0.5em }',
      // Between the pill and what follows it, taken away above where nothing does.
      '.allday-badge { margin-inline-end: 5px }',
      `${roomSpan} { padding-inline: var(--calendar-card-inline-room) }`,
      `${roomSpan} { margin-inline: calc(-1 * var(--calendar-card-inline-room)) }`,
      '.column-events .time-countdown { margin-inline-end: 0 }',
    ]);
  });

  it("spaces the bullet as the folded countdown's separator is spaced", () => {
    // The same dot, 4px either side: the countdown's start margin and its separator's end margin.
    const countdown = '.time .time-actual .time-text > .time-countdown';
    expect(declared(countdown, 'margin-inline-start')).toBe('4px');
    expect(declared(`${countdown}::before`, 'margin-inline-end')).toBe('4px');
    expect(declared(`${countdown}::before`, 'content')).toBe("'\\2060·\\200B'");
  });

  it('mirrors in a right-to-left card: no placement rule names a physical side', () => {
    // Bar the rules keyed to the direction the card measured on the row, which name their sides
    // because older supported browsers can neither float to the inline end nor ask :dir(). Those
    // come in mirrored pairs, below.
    const keyed = (selector: string) => /\[data-title-fit='(ltr|rtl)'\]/.test(selector);
    const rules = Object.entries(placementRules());
    for (const [selector, list] of rules) {
      if (keyed(selector)) continue;
      for (const declarations of list) {
        for (const [property, value] of Object.entries(declarations)) {
          expect(`${property}: ${value}`).not.toMatch(/\b(left|right)\b/);
        }
      }
    }
    const sided = Object.fromEntries(rules.filter(([selector]) => keyed(selector)));
    expect(Object.keys(sided)).toHaveLength(6);
    const swap = (text: string) =>
      text.replace(
        /ltr|rtl|left|right/g,
        (word) => ({ ltr: 'rtl', rtl: 'ltr', left: 'right', right: 'left' })[word]!,
      );
    for (const [selector, [declarations]] of Object.entries(sided)) {
      const twin = sided[swap(selector)];
      expect(twin, selector).toBeDefined();
      const mirrored = Object.fromEntries(
        Object.entries(declarations).map(([property, value]) => [swap(property), swap(value)]),
      );
      expect(twin[0], selector).toEqual(mirrored);
    }
  });
});

describe("the control for the card's tap", () => {
  // It covers the card, so it must take no pointer input: a tap on the card lands on whatever
  // is under it, an event or the title, as it did before the control existed, and a hold still
  // reaches the card. And it draws nothing of its own; the card's ring shows its focus.
  it('takes no pointer input and draws nothing', () => {
    expect(declared('.card-tap-control', 'pointer-events')).toBe('none');
    expect(declared('.card-tap-control', 'opacity')).toBe('0');
    expect(declared('.card-tap-control', 'position')).toBe('absolute');
  });

  it("rings the card while it has the keyboard's focus", () => {
    expect(declared('ha-card:has(> .card-tap-control:focus-visible)', 'outline')).toBe(
      declared('ha-card:focus-visible', 'outline'),
    );
    expect(declared('ha-card:focus-visible', 'outline')).not.toBe('');
  });
});

describe('days that scroll sideways (backlog item 663)', () => {
  it('scrolls crammed days in the events area, each grid as wide as its tracks', () => {
    // One scroller for Columns and Grid, which keeps the pinned rows pinned; a grid only as wide
    // as the area would carry a sticky name or axis away with it.
    expect(declared('ha-card.days-scroll .content-container', 'overflow-x')).toBe('auto');
    for (const grid of [
      'ha-card.days-scroll .column-grid',
      'ha-card.days-scroll .grid-container',
    ]) {
      expect(declared(grid, 'min-width'), grid).toBe('min-content');
    }
    expect(declared('ha-card.days-scroll .grid-container', 'margin-inline')).toBe('0');
  });

  it('keeps a name over the days within the events area, and a free day’s words off the next', () => {
    const names = 'ha-card.days-scroll .column-grid.names-over > .lane-header > .lane-name';
    expect(declared(names, 'max-width')).toBe('calc(100cqi - 64px)');
    const area = 'ha-card.days-scroll .content-container:has(.names-over)';
    expect(declared(area, 'container-type')).toBe('inline-size');
    // Where a failed lane's name and note have no room beside each other, the note goes under it.
    const says = '.column-grid.names-over > .lane-header > .lane-says';
    expect(declared(says, 'flex-wrap')).toBe('wrap');
    expect(declared('.column-grid.names-over .lane-failed', 'flex-flow')).toBe('row wrap');
    // The first lane's cells, which the words may make taller.
    const notice = '.column-grid.names-over .column-lanes > .lane-across';
    expect(declared(notice, 'grid-row')).toBe('3');
  });

  it('keeps the lane names, the hour axis and their corners at the start, a rung apart', () => {
    const z = (selector: string) => Number(declared(selector, 'z-index'));
    const lane = 'ha-card.days-scroll .column-grid.with-lanes:not(.names-over) > .lane-header';
    const corner = '.column-grid.with-lanes > .lane-corner';
    const axis = 'ha-card.days-scroll .grid-container > .grid-axis';
    for (const selector of [lane, corner, axis]) {
      expect(declared(selector, 'position'), selector).toBe('sticky');
      expect(declared(selector, 'inset-inline-start'), selector).toBe('0');
    }
    expect(declared(lane, 'align-self')).toBe('stretch');
    // Columns: names under the lines between lanes, under the pinned headers, under the corner.
    // The pinned band between the lines and the headers (backlog item 729).
    const rule = z('ha-card.days-scroll .column-grid.with-lanes > .lane-rule');
    const band = z('.column-grid.with-lanes[data-pinned] > .lane-band');
    const header = z('.column-grid.with-lanes[data-pinned] > .day-column .column-day-header');
    expect(z(lane)).toBeLessThan(rule);
    expect(rule).toBeLessThan(band);
    expect(band).toBeLessThan(header);
    expect(header).toBeLessThan(z(corner));
    // Grid: the axis over the body's closing rule, under the pinned band, under the pinned head.
    expect(z('.grid-boundary')).toBeLessThan(z(axis));
    const gridBand = z('ha-card.days-scroll .grid-container > .grid-allday-row[data-pinned]');
    expect(z(axis)).toBeLessThan(gridBand);
    expect(gridBand).toBeLessThan(
      z('ha-card.days-scroll .grid-container > .grid-head[data-pinned]'),
    );
    // The grid's corners, drawn only over an axis, take a press, which reaches no day: the rows
    // they are drawn on carry none. They meet rather than overlap, the head's rows and the band's.
    const head = 'ha-card.days-scroll .grid-container.axis-pinned > .grid-head::before';
    const bandCorner = 'ha-card.days-scroll .grid-container.axis-pinned > .grid-allday-row::before';
    for (const selector of [head, bandCorner]) {
      expect(declared(selector, 'pointer-events'), selector).toBe('auto');
      expect(declared(selector, 'position'), selector).toBe('sticky');
    }
    expect(declared(head, 'grid-row')).toBe('1 / -1');
    expect(declared(bandCorner, 'grid-row')).toBe('3');
  });
});
