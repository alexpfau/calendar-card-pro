import { render as litRender } from 'lit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW, buildConfig } from './fixtures';
import { declarations as cssDeclarations } from './helpers/css-declarations';
import type * as Types from '../src/config/types';
import * as ViewConfig from '../src/config/view';
import { renderGridGroupedEvents } from '../src/rendering/grid';
import { cardStyles } from '../src/rendering/styles';
import { groupEventsByDay } from '../src/utils/events';

const LABEL_FLOW =
  '.grid-event-disclosure .summary:not(.summary-scroll):has(> .event-title:not(:only-child))';
const CSS = cardStyles.cssText.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\s+/g, ' ');

function declarations(selector: string): string {
  const rules = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)];
  const rule = rules.find(([, selectors]) => selectors.trim() === selector);
  expect(rule, `CSS rule for ${selector}`).toBeDefined();
  return rule![2];
}

function event(entity: string, summary = 'Team lunch'): Types.CalendarEventData {
  return {
    _entityId: entity,
    summary,
    start: { dateTime: '2026-06-17T11:00:00.000Z' },
    end: { dateTime: '2026-06-17T13:00:00.000Z' },
  };
}

function render(
  entities: Types.EntityConfig[],
  options: Partial<Types.Config> = {},
  summary?: string,
): HTMLElement {
  const config = buildConfig({
    view: 'grid',
    days_to_show: 1,
    entities,
    filter_duplicates: true,
    ...options,
  });
  const host = document.createElement('div');
  litRender(
    renderGridGroupedEvents(
      groupEventsByDay(
        entities.map(({ entity: id }) => event(id, summary)),
        config,
        false,
        'en',
        'grid',
      ),
      ViewConfig.resolveEffectiveConfig(config, 'grid'),
      'en',
      undefined,
      null,
      FROZEN_NOW,
    ),
    host,
  );
  return host;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_NOW);
});

afterEach(() => {
  vi.useRealTimers();
});

describe('timed Grid labels share the title line', () => {
  it.each([
    { label: 'Anna', selector: '.calendar-label' },
    { label: 'Family calendar:', selector: '.calendar-label' },
    { label: '🎉', selector: '.label-emoji' },
    { label: 'mdi:calendar', selector: '.label-icon' },
    { label: '/local/anna.png', selector: '.label-image' },
  ])('retains the shared label-before-title markup for $label', ({ label, selector }) => {
    const host = render([{ entity: 'calendar.anna', label }]);
    const summary = host.querySelector('.grid-event .summary')!;
    expect(summary.matches(LABEL_FLOW)).toBe(true);
    expect(summary.children).toHaveLength(2);
    expect(summary.children[0].matches(selector)).toBe(true);
    expect(summary.children[1].matches('.event-title')).toBe(true);
    expect(summary.children[1].textContent?.trim()).toBe('Team lunch');
  });

  it('keeps all merged labels in source order before one title', () => {
    const host = render([
      { entity: 'calendar.anna', label: 'Anna' },
      { entity: 'calendar.ben', label: 'mdi:calendar' },
      { entity: 'calendar.family', label: '/local/family.png' },
    ]);
    expect(host.querySelectorAll('.grid-event')).toHaveLength(1);
    const children = [...host.querySelector('.grid-event .summary')!.children];
    expect(children.map((node) => node.tagName.toLowerCase())).toEqual([
      'span',
      'ha-icon',
      'img',
      'span',
    ]);
    expect(children[0].textContent).toBe('Anna');
    expect(children[1].getAttribute('icon')).toBe('mdi:calendar');
    expect(children[2].getAttribute('src')).toBe('/local/family.png');
    expect(children[3].classList).toContain('event-title');
  });

  it('clamps the labeled flow without blockifying the title after its labels', () => {
    // Happy DOM has no line geometry; the browser matrix measures actual first-line placement.
    expect(declarations(LABEL_FLOW)).toMatch(/display:\s*-webkit-box/);
    expect(declarations(LABEL_FLOW)).toMatch(/-webkit-box-orient:\s*vertical/);
    expect(declarations(`${LABEL_FLOW} > .event-title`)).toMatch(/display:\s*inline/);
    expect(declarations('.grid-event-disclosure .event-title')).toMatch(/display:\s*-webkit-box/);
  });

  it('applies every disclosure clamp rung to the shared flow as well as unlabeled titles', () => {
    // Both halves of the pair, every time. `.summary` is the flow a labeled title shares
    // with its labels and `.event-title` is the unlabeled one; a rung that clamps only one
    // of them makes a labeled title wrap where an identical unlabeled title does not.
    //
    // The qualifier is captured rather than normalized away, because one rung is gated on
    // a class now. The title yields its second line to the time row only where that row
    // can appear -- so the clamp is gated on the class that reveals it, which means the
    // pair carries `:where(.grid-time-fits)` there and nowhere else. Pinning it as part of the value keeps that asymmetry deliberate: a
    // qualifier appearing on another rung, or disappearing from this one, fails here.
    const pair = (qualifier = '') =>
      `.grid-event-disclosure${qualifier} .summary, .grid-event-disclosure${qualifier} .event-title`;
    const PAIR =
      /^\.grid-event-disclosure(\S*) \.summary, \.grid-event-disclosure(\S*) \.event-title$/;
    const rungs = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .map(([, selectors, body]): [string, string | undefined] => [
        selectors.replace(/\s+/g, ' ').trim(),
        body.match(/-webkit-line-clamp:\s*([^;]+);/)?.[1],
      ])
      .filter(([selectors, clamp]) => clamp !== undefined && PAIR.test(selectors));

    expect(rungs).toEqual([
      [pair(), 'var(--calendar-card-grid-title-lines-compact)'],
      [pair(), 'var(--calendar-card-grid-title-lines-medium)'],
      [pair(':where(.grid-time-fits)'), 'var(--calendar-card-grid-title-lines-compact)'],
      [pair(), 'var(--calendar-card-grid-title-lines-medium)'],
      [pair(), 'var(--calendar-card-grid-title-lines-expanded)'],
    ]);
  });

  it('uses the same four-pixel label gap in either text direction', () => {
    // Icons and pictures are isolated here; text labels take every view's plaintext
    // (inline-glyph-gaps.test.ts).
    const body = declarations(
      '.grid-event-disclosure .label-icon, .grid-event-disclosure .label-image',
    );
    expect(body).toMatch(/unicode-bidi:\s*isolate;/);
    // The gap is the one every view's labels carry, at the inline end, so grid declares none of
    // its own and has no physical margin to cancel.
    expect(body).not.toMatch(/margin/);
    for (const selector of ['.calendar-label', '.label-icon', '.label-image']) {
      expect(declarations(selector)).toMatch(/margin-inline-end:\s*4px;/);
      expect(declarations(selector)).not.toMatch(/margin-(left|right)/);
    }

    // The margin is the whole gap only if nothing else is laid out after the label. A text
    // node between the last label and the title, or whitespace opening the title, collapses
    // into one more word space. Every view; see label-title-gap.test.ts.
    const content = (node: Node | null, step: 'previousSibling' | 'nextSibling'): Node | null => {
      while (node?.nodeType === Node.COMMENT_NODE) node = node[step];
      return node;
    };
    for (const entities of [
      ...['/local/anna.png', 'mdi:calendar', '🎉', 'Anna'].map((label) => [
        { entity: 'calendar.anna', label },
      ]),
      [
        { entity: 'calendar.anna', label: 'Anna' },
        { entity: 'calendar.ben', label: '/local/ben.png' },
      ],
    ]) {
      const title = render(entities).querySelector('.grid-event .summary > .event-title')!;
      expect(content(title.previousSibling, 'previousSibling')?.nodeType).toBe(Node.ELEMENT_NODE);
      const opening = content(title.firstChild, 'nextSibling');
      expect(opening?.nodeType === Node.TEXT_NODE && /^\s/u.test(opening.textContent ?? '')).toBe(
        false,
      );
    }
  });

  it('keeps under a labeled title the 2px an unlabeled one has, but not under a cut one', () => {
    // Grid's summary has no padding, so the space under a title is the title's own 2px of
    // bottom padding. A labeled title is inline in the clamped summary, where that padding takes
    // no room, so its text sat a fraction of a pixel above the row below, and an emoji in it
    // touched a progress bar. The summary carries the 2px for it. A cut title drops the
    // padding, labeled or not, so the next line cannot show through it.
    // Nor in the short-block fallback, whose one-line summary has no padding: there the 2px
    // counted against the few pixels its title is fitted into, and a labeled 15-minute block
    // went blank. Nor where the host has taken it out because it alone would cost a row: the
    // gap is spacing, and gives way first. `grid-disclosure.test.ts` has that decision.
    const rule = [...CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)].find(
      ([, selectors]) =>
        selectors.includes('.grid-event-disclosure .summary') &&
        selectors.includes(':not([data-grid-title-lines])'),
    );
    expect(rule, 'the labeled title padding rule').toBeDefined();
    const selector = rule![1].replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim();
    expect(selector).toBe(
      ".grid-event:not([data-grid-title-fit='measuring'], [data-grid-title-fit='compact'], [data-grid-title-fit='blank'], [data-grid-title-gap='yielded']) .grid-event-disclosure .summary:not(.summary-scroll):not([data-grid-title-lines]):has(> .event-title:not(:only-child))",
    );
    const padding = /padding-bottom:\s*([^;]+);/.exec(rule![2])?.[1];
    expect(padding).toBe('2px');
    expect(padding).toBe(/padding-bottom:\s*([^;]+);/.exec(declarations('.event-title'))?.[1]);
    // No padding of its own: only the room a clamping summary keeps above its first line,
    // which its top margin gives back.
    expect(declarations('.grid-event-disclosure .summary')).toMatch(
      /padding-block:\s*var\(--calendar-card-summary-ink-room, 0px\) 0;/,
    );
  });

  it.each([
    { kind: 'an unlabeled', options: {} },
    { kind: 'a scrolling', options: { time_grid: { scroll_long_titles: true } } },
  ])('takes the 2px under $kind title out where the host yields it', ({ options }) => {
    // Its own bottom padding, the gap a labeled title keeps in its summary (the rule above).
    // Kept, it cost a one-hour block on the hour its time row at hour_height: 36px, while one
    // starting at a quarter past, 2px taller for clearing no hour line, kept it. happy-dom
    // resolves the cascade, so this sees a rule that stops reaching the title.
    const host = render([{ entity: 'calendar.anna' }], options as Partial<Types.Config>);
    const root = document.body.appendChild(document.createElement('div')).attachShadow({
      mode: 'open',
    });
    const style = document.createElement('style');
    style.textContent = cardStyles.cssText;
    root.append(style, host);
    const block = root.querySelector<HTMLElement>('.grid-event')!;
    const under = () => getComputedStyle(root.querySelector('.event-title')!).paddingBottom;

    expect(under(), 'the gap where the block has room for it').toBe('2px');
    block.dataset.gridTitleGap = 'yielded';
    expect(under(), 'none where it alone would cost a row').toBe('0px');
    root.host.remove();
  });

  it('lets a larger time font add half-leading to the title gap, and yields it with the gap', () => {
    const host = render([{ entity: 'calendar.anna' }]);
    const block = host.querySelector<HTMLElement>('.grid-event')!;
    const time = block.querySelector<HTMLElement>('.time')!;
    const sheet = cssDeclarations(cardStyles.cssText);
    const margin = () =>
      sheet
        .filter(
          ({ selectors, property, at }) =>
            at.length === 0 &&
            property === 'margin-top' &&
            selectors.some((selector) => time.matches(selector)),
        )
        .slice(-1)[0]?.value;

    // em is the time's own computed font, not the title's font or a parsed config length.
    // At 12px this adds nothing; at 48px it adds 2.8px to the title's existing 2px.
    expect(margin()).toBe('max(0px, calc(0.1em - 2px))');
    block.dataset.gridTitleGap = 'yielded';
    expect(margin()).toBe('0');
  });

  it.each([
    { kind: 'an unlabeled', label: undefined, scroll: false, cut: false },
    { kind: 'a labeled', label: 'W', scroll: false, cut: false },
    { kind: 'a scrolling', label: undefined, scroll: true, cut: false },
    { kind: 'a scrolling labeled', label: 'W', scroll: true, cut: false },
    { kind: 'a picture-labeled scrolling', label: '/local/anna.png', scroll: true, cut: false },
    { kind: 'a cut', label: undefined, scroll: false, cut: true },
    { kind: 'a cut labeled', label: 'W', scroll: false, cut: true },
  ])('keeps 2px between $kind title and the row under it', ({ label, scroll, cut }) => {
    // Backlog item 681. A wrapped line of the time sits as close to its first line as the
    // line-height puts it, so a title with no room of its own under it sat exactly that close
    // to the time below, and closer than the time sits to the weather under it, whose 2px is its
    // margin: two rows read as one. A scrolling title beside a label drops its padding to center
    // on the label, and a cut title drops it so the next line cannot show through, so each kept
    // none.
    //
    // The room is summed over the title's bottom padding, where the title is a box (inline in a
    // labeled summary it takes none), and the summary's bottom padding and margin. Each is the
    // last declaration in the stylesheet whose selector the element matches, outside container
    // and media queries, which is the cascade for these rules: every one that overrides another
    // comes after it. Not read through getComputedStyle, which happy-dom gets wrong for both
    // elements here: it splits a selector list at the commas inside :not(), so the cut rule never
    // reaches the title, and it returns nothing for the summary's bottom longhands beside its
    // padding-block and margins of a var().
    const host = render(
      [{ entity: 'calendar.anna', ...(label ? { label } : {}) }],
      scroll ? { time_grid: { scroll_long_titles: true } } : {},
      'Quarterly planning with the whole team',
    );
    const root = document.body.appendChild(document.createElement('div')).attachShadow({
      mode: 'open',
    });
    const style = document.createElement('style');
    style.textContent = cardStyles.cssText;
    root.append(style, host);
    const block = root.querySelector<HTMLElement>('.grid-event')!;
    const summary = root.querySelector<HTMLElement>('.grid-event-disclosure .summary')!;
    const title = summary.querySelector<HTMLElement>('.event-title')!;
    expect(summary.classList.contains('summary-scroll')).toBe(scroll);
    if (cut) summary.setAttribute('data-grid-title-lines', '');

    const sheet = cssDeclarations(cardStyles.cssText).filter(
      ({ at }) => !at.some((prelude) => /^@(container|media)/.test(prelude)),
    );
    const bottom = (element: Element, side: 'padding' | 'margin'): number => {
      let value = '0';
      for (const { selectors, property, value: declared } of sheet) {
        const words = declared.split(' ');
        const read =
          property === `${side}-bottom`
            ? declared
            : property === `${side}-block`
              ? words[words.length - 1]
              : property === side
                ? words[words.length > 2 ? 2 : 0]
                : null;
        if (read !== null && selectors.some((selector) => element.matches(selector))) value = read;
      }
      expect(value, `${side}-bottom of .${element.className.trim()}`).toMatch(/^(0|0px|2px)$/);
      return Number.parseFloat(value);
    };
    const under = () =>
      (getComputedStyle(title).display === 'inline' ? 0 : bottom(title, 'padding')) +
      bottom(summary, 'padding') +
      bottom(summary, 'margin');

    expect(under(), 'the gap where the block has room for it').toBe(2);
    block.dataset.gridTitleGap = 'yielded';
    expect(under(), 'none where it alone would cost a row').toBe(0);
    delete block.dataset.gridTitleGap;
    // No row left below the title: the margin goes, so a title alone is placed as before it had
    // one, and every other title keeps the 2px it always had there.
    block.dataset.gridTitleAlone = '';
    expect(under(), 'with no row below it').toBe((scroll && label) || cut ? 0 : 2);
    root.host.remove();
  });

  it('leaves scrolling titles in their separate flex-row mode', () => {
    const host = render([{ entity: 'calendar.anna', label: 'Anna' }], {
      time_grid: { scroll_long_titles: true, title_max_lines: 2 },
    });
    const summary = host.querySelector('.grid-event .summary')!;
    expect(summary.classList).toContain('summary-scroll');
    expect(summary.matches(LABEL_FLOW)).toBe(false);
    expect(summary.querySelector('.event-title-scroll')?.textContent?.trim()).toBe('Team lunch');
    expect(declarations('.summary-scroll')).toMatch(/display:\s*flex/);
  });

  it('does not change the flow of a title without a label', () => {
    const host = render([{ entity: 'calendar.anna' }]);
    const summary = host.querySelector('.grid-event .summary')!;
    expect(summary.children).toHaveLength(1);
    expect(summary.matches(LABEL_FLOW)).toBe(false);
    expect(summary.children[0].classList).toContain('event-title');
  });

  it('gives each run in a script without spaces an element the title cut can hide', () => {
    // The cut hides everything after the word it ends on through a sibling selector, which
    // reaches elements and not bare text. A run left as text kept the line going after the
    // ellipsis, so the cut fell back to a line clamp, and that hid the word instead.
    const title = 'Zoom 打ち合わせ Room';
    const host = render([{ entity: 'calendar.anna', label: '/local/anna.png' }], {}, title);
    const words = host.querySelector('.grid-event .title-words')!;
    expect(Array.from(words.children).map((child) => [child.className, child.textContent])).toEqual(
      [
        ['title-word', 'Zoom'],
        ['title-run', '打ち合わせ'],
        ['title-word', 'Room'],
      ],
    );
    expect(words.textContent).toBe(title);
  });
});
