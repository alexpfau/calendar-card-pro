/**
 * Every font size is applied once along any chain of nested elements.
 *
 * A font size written relative to its parent (`1.5em`, `150%`, `larger`) is measured against
 * whatever font the parent ends up with. So when an element and one of its ancestors both
 * take their size from the same option, a relative value compounds. Through v4.2.0,
 * `event_font_size: 1.5em` was set on `.summary` and again on the `.event-title` inside it,
 * which drew titles at 2.25x while a text label beside them drew at 1.5x. The countdown
 * repeated `time_font_size` inside `.time`, and column view's own-row weather text repeated
 * `weather.event.font_size` inside its row. Grid view, new in v5, set the event size a third
 * time on the block, so its titles came out at 3.375x. A pixel size is the same at every
 * level, which is why every default rendered correctly and no gate noticed.
 *
 * This reconciles rather than lists, because the defect arrives as a new member of a family
 * nobody enumerates by hand (AGENTS.md, "Proximity is not reach"):
 *
 * - the family is every `font-size` declaration in the stylesheet that reads a custom
 *   property, plus every inline font size the renderer writes from an option, which is
 *   found by giving each option a sentinel value of its own;
 * - nesting is read off real rendered markup in all three views, across every placement the
 *   card draws, plus the attributes and classes the grid fitters and the title scroller add
 *   at runtime;
 * - the cascade is resolved per element, so a rule that loses to a more specific one does
 *   not count as applying;
 * - every declaration in the family has to be reached by that markup, so a rule the corpus
 *   does not draw fails here instead of passing unchecked;
 * - and every piece of text the corpus draws is pinned to the option that sizes it, so a
 *   declaration that goes missing, or text drawn outside the element it inherits its size
 *   from, fails as well.
 *
 * happy-dom cannot compute a cascade of relative font sizes, so this checks structure: which
 * element applies which option, and whether an ancestor already did. The rendered sizes,
 * measured in Chromium, are in the pull request that added this file.
 */

// Not the global, which the fake clock replaces.
import { setImmediate as nextJob } from 'node:timers/promises';

import { html, render as litRender } from 'lit';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { FROZEN_NOW, WEATHER, buildConfig } from './fixtures';
import * as Config from '../src/config/config';
import type * as Types from '../src/config/types';
import { LAYOUT_NAMES } from '../src/config/v8/layouts';
import { LAYOUT_OF, modeRow } from '../src/config/v8/modes';
import * as ViewConfig from '../src/config/view';
import * as LaneRender from '../src/rendering/lanes';
import * as MonthRender from '../src/rendering/month';
import { renderNowNext } from '../src/rendering/now-next';
import * as Render from '../src/rendering/render';
import { cardStyles, generateCustomPropertiesObject } from '../src/rendering/styles';
import * as Toolbar from '../src/rendering/toolbar';
import * as Dates from '../src/utils/dates';
import * as EventUtils from '../src/utils/events';
import * as Lanes from '../src/utils/lanes';
import * as MonthDay from '../src/utils/month-day';
import * as Paging from '../src/utils/paging';

//-----------------------------------------------------------------------------
// THE STYLESHEET
//-----------------------------------------------------------------------------

type Specificity = [number, number, number];

/** One `font-size` declaration, once for each selector in its rule's list. */
interface Declaration {
  /** One complex selector, a pseudo-element included. */
  selector: string;
  value: string;
  important: boolean;
  /** Position in the stylesheet, which breaks a specificity tie. */
  order: number;
  specificity: Specificity;
}

/** The stylesheet, comments stripped so prose cannot pass for a declaration. */
const STYLESHEET = cardStyles.cssText.replace(/\/\*[\s\S]*?\*\//g, '');

/** Split a selector list at its top-level commas. */
function splitList(list: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < list.length; i += 1) {
    const char = list[i];
    if (char === '(' || char === '[') depth += 1;
    else if (char === ')' || char === ']') depth -= 1;
    else if (char === ',' && depth === 0) {
      parts.push(list.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(list.slice(start).trim());
  return parts.filter((part) => part !== '');
}

/** Order two tuples the way the cascade does, most significant entry first. */
function compare(a: readonly number[], b: readonly number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const difference = (a[i] ?? 0) - (b[i] ?? 0);
    if (difference !== 0) return difference;
  }
  return 0;
}

/**
 * Selectors Level 4 specificity, for the selector shapes this stylesheet uses.
 *
 * `:is()`, `:not()` and `:has()` count their most specific argument and `:where()` counts
 * nothing, which is what the grid fitter's rules lean on.
 */
function specificity(selector: string): Specificity {
  const result: Specificity = [0, 0, 0];
  const add = ([a, b, c]: Specificity) => {
    result[0] += a;
    result[1] += b;
    result[2] += c;
  };
  const most = (list: string): Specificity =>
    splitList(list)
      .map(specificity)
      .reduce<Specificity>((best, next) => (compare(next, best) > 0 ? next : best), [0, 0, 0]);
  let i = 0;
  const name = (): string => {
    const match = /^-?[\w-]+/.exec(selector.slice(i));
    i += match ? match[0].length : 0;
    return match ? match[0].toLowerCase() : '';
  };
  const args = (): string | undefined => {
    if (selector[i] !== '(') return undefined;
    const start = i + 1;
    let depth = 0;
    for (; i < selector.length; i += 1) {
      if (selector[i] === '(') depth += 1;
      else if (selector[i] === ')' && (depth -= 1) === 0) break;
    }
    i += 1;
    return selector.slice(start, i - 1);
  };
  while (i < selector.length) {
    const char = selector[i];
    if (char === '#') {
      i += 1;
      name();
      result[0] += 1;
    } else if (char === '.') {
      i += 1;
      name();
      result[1] += 1;
    } else if (char === '[') {
      i = selector.indexOf(']', i) + 1;
      result[1] += 1;
    } else if (char === ':' && selector[i + 1] === ':') {
      i += 2;
      name();
      args();
      result[2] += 1;
    } else if (char === ':') {
      i += 1;
      const pseudo = name();
      const inner = args();
      if (['before', 'after', 'first-line', 'first-letter'].includes(pseudo)) result[2] += 1;
      else if (pseudo === 'where') continue;
      else if (['is', 'not', 'has', 'matches'].includes(pseudo) && inner !== undefined) {
        add(most(inner));
      } else if (/^nth-(last-)?child$/.test(pseudo) && inner?.includes(' of ')) {
        result[1] += 1;
        add(most(inner.slice(inner.indexOf(' of ') + 4)));
      } else {
        result[1] += 1;
        if ((pseudo === 'host' || pseudo === 'host-context') && inner !== undefined) {
          add(most(inner));
        }
      }
    } else if (/[A-Za-z_]/.test(char)) {
      name();
      result[2] += 1;
    } else {
      i += 1;
    }
  }
  return result;
}

/** Every `font-size` declaration in `css`, at any nesting depth, outside `@keyframes`. */
function fontDeclarations(css: string): Declaration[] {
  const out: Declaration[] = [];
  const open: Array<{ prelude: string; start: number }> = [];
  let last = 0;
  let order = 0;
  for (let i = 0; i < css.length; i += 1) {
    const char = css[i];
    if (char === '{') {
      open.push({ prelude: css.slice(last, i).replace(/\s+/g, ' ').trim(), start: i + 1 });
      last = i + 1;
    } else if (char === '}') {
      const rule = open.pop();
      const inKeyframes = open.some(({ prelude }) => prelude.startsWith('@keyframes'));
      if (rule && !rule.prelude.startsWith('@') && !inKeyframes) {
        for (const text of css.slice(rule.start, i).split(';')) {
          const colon = text.indexOf(':');
          if (colon === -1 || text.slice(0, colon).trim() !== 'font-size') continue;
          const raw = text
            .slice(colon + 1)
            .replace(/\s+/g, ' ')
            .trim();
          const important = /!\s*important$/i.test(raw);
          order += 1;
          for (const selector of splitList(rule.prelude)) {
            out.push({
              selector,
              value: raw.replace(/\s*!\s*important$/i, ''),
              important,
              order,
              specificity: specificity(selector),
            });
          }
        }
      }
      last = i + 1;
    } else if (char === ';') {
      last = i + 1;
    }
  }
  return out;
}

/** The custom properties a value reads. */
function reads(value: string): string[] {
  return [...value.matchAll(/var\(\s*(--[\w-]+)/g)].map((match) => match[1]);
}

const DECLARATIONS = fontDeclarations(STYLESHEET);

/** The family: declarations whose size comes from a custom property. */
const FAMILY = DECLARATIONS.filter(({ value }) => reads(value).length > 0);

//-----------------------------------------------------------------------------
// THE OPTIONS
//-----------------------------------------------------------------------------

/** Every option path the shipped defaults describe that holds a string, or nothing yet. */
function stringPaths(source: Record<string, unknown>, parent?: string): string[] {
  return Object.entries(source).flatMap(([key, value]) => {
    const path = parent === undefined ? key : `${parent}.${key}`;
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      return stringPaths(value as Record<string, unknown>, path);
    }
    return typeof value === 'string' || value === undefined ? [path] : [];
  });
}

/** Write `value` at an option path, creating the objects on the way. */
function setPath(target: Record<string, unknown>, path: string, value: unknown): void {
  const steps = path.split('.');
  let node = target;
  for (const step of steps.slice(0, -1)) {
    const next = node[step];
    node[step] = typeof next === 'object' && next !== null ? { ...next } : {};
    node = node[step] as Record<string, unknown>;
  }
  node[steps[steps.length - 1]] = value;
}

/** The option path behind each custom property that carries one verbatim, found by planting. */
const OPTION_OF_PROPERTY = (() => {
  const sentinel = '7301px';
  const found = new Map<string, string>();
  for (const path of stringPaths(Config.DEFAULT_CONFIG as unknown as Record<string, unknown>)) {
    const config = JSON.parse(JSON.stringify(Config.DEFAULT_CONFIG)) as Record<string, unknown>;
    setPath(config, path, sentinel);
    const props = generateCustomPropertiesObject(config as unknown as Types.Config);
    for (const [property, value] of Object.entries(props)) {
      if (value === sentinel) found.set(property, path);
    }
  }
  return found;
})();

/**
 * Options a view writes again on an element of its own, over the card's value of a property: the
 * wide month's cell sizes, which the month writes on itself for its lines and bars to read
 * (`cellConfig`). Found by planting, as the card's are: each of the month's own font sizes at a
 * sentinel, and whichever property its cells' configuration then writes with it. Keyed by
 * property, and named by option path in the block.
 */
const REWRITTEN_OPTION_OF_PROPERTY = (() => {
  const sentinel = '7302px';
  const found = new Map<string, string>();
  const keys = ViewConfig.MONTH_ONLY_KEYS.filter((key) => /_font_size$/.test(key));
  for (const key of keys) {
    const cells = MonthRender.cellConfig(
      buildConfig({ month: { [key]: sentinel } } as Partial<Types.Config>),
    );
    for (const [property, value] of Object.entries(generateCustomPropertiesObject(cells))) {
      if (value === sentinel) found.set(property, `month.${key}`);
    }
  }
  return found;
})();

/** The options whose value some declaration in the family reads as a font size. */
const FAMILY_OPTIONS = [...new Set(FAMILY.flatMap(({ value }) => reads(value)))]
  .flatMap((property) =>
    [OPTION_OF_PROPERTY.get(property), REWRITTEN_OPTION_OF_PROPERTY.get(property)].filter(
      (path): path is string => path !== undefined,
    ),
  )
  .sort();

/** A sentinel per family option, so an inline font size can be traced back to its option. */
const SENTINELS = new Map(FAMILY_OPTIONS.map((path, index) => [path, `${7311 + index}px`]));

/** The option each sentinel stands for. */
const OPTION_OF_SENTINEL = new Map([...SENTINELS].map(([path, sentinel]) => [sentinel, path]));

/**
 * The option a custom property carries at an element: the one whose sentinel the nearest element
 * declaring the property wrote there. That is `ha-card` for every property but the ones a view
 * writes again inside the card, which take the option that wrote them there.
 */
function optionAt(element: Element, property: string, root: Element): string {
  const declared = new RegExp(`(?:^|;)\\s*${property}:\\s*([^;]+)`);
  for (let node: Element | null = element; node && node !== root; node = node.parentElement) {
    const value = declared.exec(node.getAttribute('style') ?? '')?.[1].trim();
    if (value !== undefined)
      return OPTION_OF_SENTINEL.get(value) ?? OPTION_OF_PROPERTY.get(property)!;
  }
  return OPTION_OF_PROPERTY.get(property)!;
}

/** The scales the corpus draws today's and past days' dates at; see its variants. */
const TODAY_DATE_SCALE = 1.25;
const PAST_DATE_SCALE = 0.9;

/** The three sizes a date is drawn in, which a date's own scale multiplies inline. */
const DATE_SIZE_PROPERTIES = new Set([
  '--calendar-card-font-size-weekday',
  '--calendar-card-font-size-day',
  '--calendar-card-font-size-month',
]);

/**
 * The custom property each sentinel stands for. A date drawn at a scale of its own carries its
 * option's sentinel multiplied, and it is still that option's size, so the product traces to it
 * too; only the date sizes, so a multiplied sentinel anywhere else still reads as fixed.
 */
const PROPERTY_OF_SENTINEL = new Map(
  [...OPTION_OF_PROPERTY].flatMap(([property, path]) => {
    const sentinel = SENTINELS.get(path);
    if (sentinel === undefined) return [];
    const scaled = DATE_SIZE_PROPERTIES.has(property)
      ? [TODAY_DATE_SCALE, PAST_DATE_SCALE].map(
          (scale) => [`${Number.parseFloat(sentinel) * scale}px`, property] as const,
        )
      : [];
    return [[sentinel, property] as const, ...scaled];
  }),
);

//-----------------------------------------------------------------------------
// THE CASCADE
//-----------------------------------------------------------------------------

interface Candidate {
  source: string;
  value: string;
  reads: string[];
  important: boolean;
  inline: boolean;
  specificity: Specificity;
  order: number;
}

/** An element, or a pseudo-element of it. */
interface Box {
  element: Element;
  pseudo: string | null;
  winner: Candidate;
}

interface Analysis {
  /** Elements and pseudo-elements a font-size declaration reached. */
  boxes: Box[];
  /** Family selectors that matched at least once. */
  reached: Set<string>;
  /** An element sizing itself from a property an ancestor already sized from. */
  repeated: string[];
  /** An element sizing itself from one option inside an ancestor sized from another. */
  crossed: string[];
}

const PSEUDO_ELEMENT = /::?(before|after|first-line|first-letter|marker)$/i;

/**
 * A class or element name the subject of `selector` must carry, if one is plain enough to
 * read off. Only a speed-up: `matches` still decides, this just skips elements that cannot.
 */
function subjectKey(selector: string): { className?: string; type?: string } {
  let depth = 0;
  let start = 0;
  for (let i = 0; i < selector.length; i += 1) {
    const char = selector[i];
    if (char === '(' || char === '[') depth += 1;
    else if (char === ')' || char === ']') depth -= 1;
    else if (depth === 0 && ' >+~'.includes(char)) start = i + 1;
  }
  // Drop functional pseudo-classes and attribute selectors, whose contents need not hold.
  let compound = selector.slice(start);
  while (/\([^()]*\)|\[[^[\]]*\]/.test(compound)) {
    compound = compound.replace(/\([^()]*\)|\[[^[\]]*\]/g, '');
  }
  const className = /\.(-?[\w-]+)/.exec(compound)?.[1];
  const type = /^[A-Za-z][\w-]*/.exec(compound)?.[0].toLowerCase();
  return { className, type };
}

/** A short, readable name for an element, such as `span.event-title`. */
function describeElement(element: Element): string {
  const classes = [...element.classList].join('.');
  return classes ? `${element.localName}.${classes}` : element.localName;
}

function describeBox(box: Pick<Box, 'element' | 'pseudo'>): string {
  return describeElement(box.element) + (box.pseudo ? `::${box.pseudo}` : '');
}

/** The options a set of custom properties carries. */
function optionsOf(properties: readonly string[]): string[] {
  return properties.filter((property) => OPTION_OF_PROPERTY.has(property));
}

/**
 * Resolve which font-size declaration wins on every element under `root`, then report every
 * element whose winner reads a custom property that an ancestor's winner also reads.
 */
function analyze(root: Element, declarations: readonly Declaration[], label: string): Analysis {
  const boxes: Box[] = [];
  const reached = new Set<string>();
  const ownBox = new Map<Element, Box>();
  const prepared = declarations.map((declaration, at) => {
    const pseudo = PSEUDO_ELEMENT.exec(declaration.selector);
    const origin = pseudo ? declaration.selector.slice(0, pseudo.index) : declaration.selector;
    return {
      at,
      declaration,
      origin,
      pseudo: pseudo ? pseudo[1].toLowerCase() : null,
      ...subjectKey(origin),
    };
  });

  // By what the subject must carry, so an element meets only the declarations it may match.
  const byKey = new Map<string, typeof prepared>();
  for (const each of prepared) {
    const key = each.className !== undefined ? `.${each.className}` : (each.type ?? '*');
    byKey.set(key, [...(byKey.get(key) ?? []), each]);
  }

  for (const element of root.querySelectorAll('*')) {
    const keys = ['*', element.localName, ...[...element.classList].map((name) => `.${name}`)];
    const near = [...new Set(keys)].flatMap((key) => byKey.get(key) ?? []);
    const candidates = new Map<string | null, Candidate[]>();
    const push = (pseudo: string | null, candidate: Candidate) =>
      candidates.set(pseudo, [...(candidates.get(pseudo) ?? []), candidate]);

    for (const { declaration, origin, pseudo, type } of near.sort((a, b) => a.at - b.at)) {
      if (type !== undefined && element.localName !== type) continue;
      let matches: boolean;
      try {
        matches = element.matches(origin);
      } catch (error) {
        throw new Error(`cannot evaluate ${JSON.stringify(origin)}: ${String(error)}`);
      }
      if (!matches) continue;
      reached.add(declaration.selector);
      push(pseudo, {
        source: `${declaration.selector} { font-size: ${declaration.value} }`,
        value: declaration.value,
        reads: reads(declaration.value),
        important: declaration.important,
        inline: false,
        specificity: declaration.specificity,
        order: declaration.order,
      });
    }

    const style = (element as HTMLElement).style;
    const inline = style?.getPropertyValue('font-size').trim();
    if (inline) {
      const traced = PROPERTY_OF_SENTINEL.get(inline);
      push(null, {
        source: `style="font-size: ${inline}"`,
        value: inline,
        reads: [...reads(inline), ...(traced ? [traced] : [])],
        important: style.getPropertyPriority('font-size') === 'important',
        inline: true,
        specificity: [0, 0, 0],
        order: Infinity,
      });
    }

    for (const [pseudo, list] of candidates) {
      const rank = (candidate: Candidate) => [
        candidate.important ? 1 : 0,
        candidate.inline ? 1 : 0,
        ...candidate.specificity,
        candidate.order,
      ];
      const winner = list.reduce((best, next) =>
        compare(rank(next), rank(best)) > 0 ? next : best,
      );
      const box = { element, pseudo, winner };
      boxes.push(box);
      if (pseudo === null) ownBox.set(element, box);
    }
  }

  const repeated: string[] = [];
  const crossed: string[] = [];
  for (const box of boxes) {
    if (box.winner.reads.length === 0) continue;
    const ancestors: Element[] = [];
    for (
      let node: Element | null = box.pseudo ? box.element : box.element.parentElement;
      node && node !== root;
      node = node.parentElement
    ) {
      ancestors.push(node);
    }
    for (const ancestor of ancestors) {
      const outer = ownBox.get(ancestor);
      if (!outer || outer.winner.reads.length === 0) continue;
      const shared = box.winner.reads.filter((property) => outer.winner.reads.includes(property));
      const where = `${label}: ${describeBox(box)} inside ${describeBox(outer)}`;
      if (shared.length > 0) {
        repeated.push(`${where} both read ${shared.join(', ')}`);
        continue;
      }
      const inner = optionsOf(box.winner.reads);
      const around = optionsOf(outer.winner.reads);
      if (inner.length > 0 && around.length > 0) {
        crossed.push(`${where}: ${inner.join(', ')} is measured against ${around.join(', ')}`);
      }
    }
  }

  return { boxes, reached, repeated: [...new Set(repeated)], crossed: [...new Set(crossed)] };
}

//-----------------------------------------------------------------------------
// THE CORPUS
//-----------------------------------------------------------------------------

/** Local wall-clock times, which the unit project pins to UTC. */
function timed(
  day: number,
  from: string,
  to: string,
  summary: string,
  entity: string,
  extra: Partial<Types.CalendarEventData> = {},
): Types.CalendarEventData {
  const at = (hhmm: string) => {
    const [hour, minute] = hhmm.split(':').map(Number);
    return new Date(2026, 5, day, hour, minute).toISOString();
  };
  return {
    start: { dateTime: at(from) },
    end: { dateTime: at(to) },
    summary,
    _entityId: entity,
    ...extra,
  };
}

function allDay(
  from: string,
  to: string,
  summary: string,
  entity: string,
): Types.CalendarEventData {
  return { start: { date: from }, end: { date: to }, summary, _entityId: entity };
}

const DETAILS = { location: '12 High Street', description: 'Bring the quarterly figures' };

/**
 * One calendar per label kind, and events chosen to draw every placement: a running event
 * for the progress bar, upcoming ones for the countdown, three overlapping for the grid's
 * overflow block, all-day ones for badges, pills and banners, a timed one over two days for
 * the grid's timed banner and its times (`multiday_banners`), and an empty day.
 */
const EVENTS: Types.CalendarEventData[] = [
  {
    ...timed(18, '08:00', '12:00', 'Site visit', 'calendar.icon'),
    end: { dateTime: new Date(2026, 5, 19, 12, 0).toISOString() },
  },
  timed(17, '09:30', '11:00', 'Planning session', 'calendar.icon', DETAILS),
  timed(17, '14:00', '15:00', 'Upcoming review', 'calendar.image', DETAILS),
  timed(17, '14:00', '15:00', 'Overlapping call', 'calendar.emoji'),
  timed(17, '14:15', '15:15', 'Another overlap', 'calendar.text'),
  allDay('2026-06-17', '2026-06-18', 'Public holiday', 'calendar.text'),
  allDay('2026-06-18', '2026-06-20', 'Conference', 'calendar.emoji'),
  timed(18, '16:00', '17:00', 'Dentist', 'calendar.icon', DETAILS),
  timed(19, '10:00', '10:30', 'Delivery window', 'calendar.image'),
];

const BASE: Record<string, unknown> = {
  title: 'Family',
  days_to_show: 4,
  show_month: true,
  show_week_numbers: 'iso',
  show_location: true,
  show_description: true,
  show_countdown: true,
  show_progress_bar: true,
  show_empty_days: true,
  today_indicator: '🎯',
  weather: { entity: 'weather.home', position: 'both' },
  time_grid: { max_simultaneous_events: 2 },
  entities: [
    { entity: 'calendar.icon', label: 'mdi:star' },
    { entity: 'calendar.image', label: '/local/picture.png' },
    { entity: 'calendar.emoji', label: '🎉' },
    { entity: 'calendar.text', label: 'Work' },
  ],
};

const VIEWS = ['list', 'column', 'grid', 'month'] as const;

/** Options that change what is drawn, each on top of the base. */
/**
 * Marks a variant whose toolbar holds the overlay's Close alone, which only the card in the
 * overlay draws: no option of the card asks for it, so the corpus asks by this key.
 */
const CLOSE_ALONE = '__close_alone';

/** Marks a variant that draws an opened day: its way back, what follows its name, and its note. */
const OPENED_DAY = '__opened_day';

/** Marks a variant List draws as Agenda's Summary (backlog item 769). */
const SUMMARY = '__summary';

const VARIANTS: Array<[string, Record<string, unknown>]> = [
  ['base', {}],
  ['Now & Next', { now_next: true }],
  // Today's date on the tile and drawn larger, a past day's smaller: the header's struts, which
  // carry the largest scaled sizes in column and grid view, are only drawn while a scale is set,
  // and the tile's copy only with the tile.
  [
    'scaled dates on the tile',
    {
      today_indicator: 'tile',
      today_date_scale: TODAY_DATE_SCALE,
      past_date_scale: PAST_DATE_SCALE,
    },
  ],
  ['no time', { show_time: false }],
  // Each day in one line of snippets, its "+N" filled in as the card fills it once it has measured
  // them. The other views draw their days as ever.
  ['dates at the top of their days', { date_vertical_alignment: 'top' }],
  ["Agenda's Summary", { [SUMMARY]: true, split_multiday_events: true, list: { mode: 'summary' } }],
  // One all-day band row, which the 18th's two all-day events give to Grid's "+N more".
  ['one band row', { time_grid: { allday_band_max_rows: 1 } }],
  // One calendar drawn larger: its events write their scaled sizes on themselves, and a wide
  // month draws a pair of probes in those sizes to count the lines such an event takes.
  [
    'a calendar drawn larger',
    {
      entities: [
        { entity: 'calendar.icon', label: 'mdi:star' },
        { entity: 'calendar.image', label: '/local/picture.png' },
        { entity: 'calendar.emoji', label: '🎉' },
        { entity: 'calendar.text', label: 'Work', text_scale: 1.5 },
      ],
    },
  ],
  ['scrolling titles', { scroll_long_titles: true }],
  ['all-day badge', { allday_badge: 'time' }],
  ['all-day pill', { allday_badge: 'title' }],
  // The time on the title's line: its own size has to stay its own there, beside a title sized
  // by another option, and list view's weather badge, in the time's box rather than beside the
  // title, keeps the weather size. Grid ignores the option, so its passes repeat the base.
  ['time beside the title', { time_position: 'title' }],
  // With times off, the countdown alone sits beside the title.
  ['countdown beside the title', { time_position: 'title', show_time: false }],
  // Each event's length after its time, and after the title of a grid banner, which then takes
  // the event size itself, as a timed banner does, so its length and title inherit it.
  ['durations', { show_duration: true }],
  // Lane headers: a row over List's lanes and a track at the start of Columns' rows, in the
  // weekday size, with the calendars labeled so a header draws a picture, an icon, an emoji and a
  // text label beside its name, and one not, which draws its initial. Grid draws no headers, and
  // Month no lanes, so their passes repeat the base.
  [
    'lanes',
    {
      lanes: true,
      entities: [
        { entity: 'calendar.icon', label: 'mdi:star' },
        { entity: 'calendar.image', label: '/local/picture.png' },
        { entity: 'calendar.emoji', label: '🎉' },
        { entity: 'calendar.text', label: 'Work' },
        { entity: 'calendar.plain' },
      ],
    },
  ],
  // The header toolbar: the title shrinks to a label over the month, which takes the title's
  // option, so both are drawn here beside the controls they must not be nested in. Without
  // the date navigation the month is plain text.
  ['header toolbar', { toolbar: { show: true, navigation: false, legend: false } }],
  // The overlay's card with its toolbar off: Close alone ends the heading row, and the title,
  // with no month under it, is the headline again.
  ['overlay close alone', { [CLOSE_ALONE]: true }],
  // An opened day that holds nothing: Grid with no date of its own under a heading that names it.
  // The other views draw the same heading over their days.
  ['an opened day', { toolbar: { show: true, navigation: true }, [OPENED_DAY]: true }],
  // The month's name on its rule, on the plain rule (July begins mid-week) and in the week row
  // (June 1 begins an ISO week too). List view only; the other views repeat the base.
  [
    'month name on its rule',
    { start_date: '2026-06-29', month_separator_width: '2px', month_separator_label: true },
  ],
  [
    'month name in the week row',
    { start_date: '2026-05-30', month_separator_width: '2px', month_separator_label: true },
  ],
  // With the date navigation the month is a button of its own, beside the arrows.
  ['date navigation', { toolbar: { show: true, navigation: true, legend: false } }],
  // The legend's chips at the end of the heading row, at the control size.
  ['legend', { toolbar: { show: true, navigation: true, legend: 'chips' } }],
  // The legend folded into a button, with the menu it opens, beside refresh.
  ['folded legend', { toolbar: { show: true, legend: 'menu', refresh: true } }],
  // The configuration's own buttons and add, folded into the start group's menu button, with the
  // menu it opens: their names are words there.
  [
    'folded buttons',
    {
      toolbar: {
        show: true,
        legend: false,
        buttons: [
          { icon: 'mdi:arrow-left', name: 'Back' },
          { icon: 'mdi:view-dashboard-outline', name: 'Main dashboard' },
        ],
      },
    },
  ],
];

/**
 * What the host writes after measuring, which no pure render produces. Each is drawn as its
 * own pass where it can occur, so a rule keyed on one of them is reached.
 */
const RUNTIME_STATES: Array<{
  name: string;
  applies: (view: (typeof VIEWS)[number], variant: string) => boolean;
  apply: (root: Element) => void;
}> = [
  { name: 'as rendered', applies: () => true, apply: () => undefined },
  ...['measuring', 'compact', 'blank', 'centered'].map((fit) => ({
    name: `grid title ${fit}`,
    applies: (view: string) => view === 'grid',
    apply: (root: Element) => {
      for (const block of root.querySelectorAll<HTMLElement>('.grid-event')) {
        block.dataset.gridTitleFit = fit;
      }
    },
  })),
  {
    name: 'grid time fitted',
    applies: (view) => view === 'grid',
    apply: (root) => {
      for (const disclosure of root.querySelectorAll('.grid-event-disclosure')) {
        disclosure.classList.add('grid-time-fits', 'grid-time-no-icon', 'grid-time-wrap');
      }
      for (const row of root.querySelectorAll('.grid-event-disclosure .location')) {
        row.classList.add('grid-event-detail-clipped');
      }
    },
  },
  {
    name: 'a Summary’s dates above their items',
    applies: (_view, variant) => variant === "Agenda's Summary",
    apply: (root) => {
      for (const day of root.querySelectorAll('.summary-day')) day.setAttribute('data-stacked', '');
    },
  },
  {
    name: 'grid block whose text starts under a to-do’s circle',
    applies: (view) => view === 'grid',
    apply: (root) => {
      for (const block of root.querySelectorAll('.grid-event-disclosure')) {
        const lead = document.createElement('div');
        lead.className = 'grid-event-lead';
        block.prepend(lead);
      }
    },
  },
  {
    name: 'grid block held by a press, without a time row',
    applies: (view) => view === 'grid',
    apply: (root) => {
      for (const plane of root.querySelectorAll('.grid-day-plane')) {
        plane.classList.add('grid-new-event');
        plane.setAttribute('data-lifted', '');
      }
      for (const block of root.querySelectorAll<HTMLElement>('.grid-event')) {
        block.dataset.untimed = '';
      }
    },
  },
  {
    name: 'titles scrolling',
    applies: (_view, variant) => variant === 'scrolling titles',
    apply: (root) => {
      for (const title of root.querySelectorAll<HTMLElement>('.event-title.title-scrollable')) {
        title.classList.add('title-overflowing');
        title.dataset.titleMotion = 'a';
      }
      for (const summary of root.querySelectorAll('.summary-scroll')) {
        summary.setAttribute('data-scroll-labels', '');
      }
    },
  },
];

const HANDLERS = {
  keyDown: () => undefined,
  keyUp: () => undefined,
  click: () => undefined,
  pointerDown: () => undefined,
  pointerMove: () => undefined,
  pointerUp: () => undefined,
  pointerCancel: () => undefined,
  pointerLeave: () => undefined,
  lostPointerCapture: () => undefined,
};

/**
 * The configuration for one view and variant, with every family option at its sentinel in
 * the effective configuration the renderer is handed. A view whose own defaults diverge
 * gets the sentinel inside its own block, since a top-level value does not reach it there.
 */
function corpusConfig(view: (typeof VIEWS)[number], variant: Record<string, unknown>) {
  const raw: Record<string, unknown> = JSON.parse(JSON.stringify({ ...BASE, ...variant, view }));
  for (const [path, sentinel] of SENTINELS) setPath(raw, path, sentinel);
  const blockKey = ViewConfig.VIEW_BLOCKS[view]?.blockKey;
  let config = buildConfig(raw as Partial<Types.Config>);
  for (const [path, sentinel] of SENTINELS) {
    const effective = ViewConfig.resolveEffectiveConfig(config, view) as unknown as Record<
      string,
      unknown
    >;
    if (!path.includes('.') && effective[path] !== sentinel && blockKey) {
      setPath(raw, `${String(blockKey)}.${path}`, sentinel);
      config = buildConfig(raw as Partial<Types.Config>);
    }
  }
  return config;
}

/** Now & Next with three events in progress, so it counts one, and an event to come. */
function nowNext(config: Types.Config) {
  const [first] = EVENTS.filter(({ start }) => start.dateTime);
  const at = (from: number, to: number) => ({
    ...first,
    start: { dateTime: new Date(FROZEN_NOW.getTime() + from * 3_600_000).toISOString() },
    end: { dateTime: new Date(FROZEN_NOW.getTime() + to * 3_600_000).toISOString() },
  });
  return renderNowNext(
    {
      running: [at(-1, 1), at(-2, 1), at(-1, 2)],
      next: at(2, 3),
      now: FROZEN_NOW,
      failed: [],
    },
    { config, language: 'en', eventsTappable: false, namesOne: false, more: () => undefined },
  );
}

/** Render one view of the card, title included, the way the host does. */
function renderCard(view: (typeof VIEWS)[number], config: Types.Config): HTMLElement {
  // Month draws the six weeks of the month the card starts in, Mondays first, as the card hands
  // it them (`_pages.drawnConfig`).
  const rowsStart = ViewConfig.monthHomeRowsStart(FROZEN_NOW, 1);
  const drawn =
    view === 'month'
      ? { ...config, start_date: Paging.pageKey(rowsStart), days_to_show: ViewConfig.MONTH_DAYS }
      : config;
  const effective = ViewConfig.resolveEffectiveConfig(drawn, view);
  const toolbar = (config as unknown as Record<string, unknown>)[CLOSE_ALONE]
    ? { close: { label: 'Close', onActivate: () => undefined } }
    : config.toolbar?.show
      ? headerToolbar(view, config)
      : undefined;
  const opened = Boolean((config as unknown as Record<string, unknown>)[OPENED_DAY]);
  if (opened && toolbar?.heading) {
    toolbar.wayBack = html`<button class="day-way-back"><span>Month</span></button>`;
    toolbar.heading = {
      ...toolbar.heading,
      after: html`<div class="day-facts">
        <div class="week-number">50</div>
        sunny
      </div>`,
    };
  }
  const days = EventUtils.groupEventsByDay(EVENTS, drawn, false, 'en', view);
  const heads = LaneRender.laneHeads(Lanes.laneUniverse(effective, view), effective, null);
  const content =
    view === 'grid'
      ? Render.renderGridGroupedEvents(
          days,
          effective,
          'en',
          WEATHER,
          null,
          FROZEN_NOW,
          undefined,
          undefined,
          false,
          undefined,
          false,
          false,
          heads,
          undefined,
          0,
          opened
            ? { headed: true, note: () => html`<div class="day-empty">No events</div>` }
            : undefined,
          false,
          heads.length > 0
            ? {
                of: heads.map(LaneRender.laneOfEvent),
                head: (index) =>
                  LaneRender.renderGridLaneHeader(
                    heads[index],
                    html`<span class="label-name">Nothing scheduled</span>`,
                  ),
              }
            : undefined,
        )
      : view === 'column'
        ? Render.renderColumnGroupedEvents(
            days,
            effective,
            'en',
            WEATHER,
            null,
            false,
            undefined,
            heads,
          )
        : view === 'month'
          ? monthForms(days, rowsStart, effective)
          : Render.renderGroupedEvents(
              days,
              effective,
              'en',
              WEATHER,
              null,
              false,
              undefined,
              undefined,
              heads.length > 0 ? { heads, scrolls: false } : undefined,
              (config as unknown as Record<string, unknown>)[SUMMARY]
                ? {
                    ended: ({ events }) => (events[0]?._isEmptyDay ? 0 : 1),
                    more: () => undefined,
                  }
                : undefined,
            );
  const container = document.createElement('div');
  litRender(
    Render.renderMainCardStructure(
      generateCustomPropertiesObject(effective),
      effective.title,
      content,
      HANDLERS,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      toolbar,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      undefined,
      config.now_next ? nowNext(config) : undefined,
      { label: 'Open full size', activate: () => undefined },
    ),
    container,
  );
  for (const more of container.querySelectorAll('.summary-more')) more.textContent = '+1';
  return container;
}

/**
 * A month in both its forms: wide, then narrow with the list of a day that has events under
 * it, keeping room for fewer than that day holds so it ends in "+N more" beside its hidden probe,
 * then the list of a day with none, so the narrow form's and the day list's sizes are reached in
 * every pass a month draws; the busiest day's list as the overlay draws it, scrolling; the weeks
 * alone, as on a card too low for a list, with the line under them; and last the list beside them, its
 * empty days emptied by the filter.
 */
function monthForms(days: Types.EventsByDay[], rowsStart: Date, effective: Types.Config) {
  const dayLists = MonthDay.monthDayLists(
    EVENTS,
    effective,
    rowsStart,
    ViewConfig.MONTH_DAYS,
    'en',
  );
  const busiest = dayLists.reduce(
    (best, list, index) => (list.length > dayLists[best].length ? index : best),
    0,
  );
  // A list of all the days beside the weeks says no more than one of a week, the busiest day first.
  const oneWeek = { ...effective, month: { ...effective.month, start: 'week' as const, weeks: 1 } };
  const run = (from: number) =>
    dayLists.slice(busiest, busiest + 7).map((events, index) => ({
      date: Dates.addDays(rowsStart, from + index),
      events,
      emptyDays: 'known' as const,
      waits: from > 0,
      held: false,
    }));
  return html`${Render.renderMonthGroupedEvents(days, rowsStart, effective, 'en', 4, null)}
  ${Render.renderMonthGroupedEvents(days, rowsStart, effective, 'en', 4, null, false, {
    narrow: {
      selected: Dates.addDays(rowsStart, busiest),
      dayLists,
      weatherForecasts: WEATHER,
      // Fewer fitted than the busiest day holds, so its list ends in "+N more".
      shown: 1,
    },
  })}
  ${MonthRender.renderMonthDayList(Dates.addDays(rowsStart, 41), [], effective, 'en', null)}
  ${MonthRender.renderMonthDayList(
    Dates.addDays(rowsStart, busiest),
    dayLists[busiest],
    effective,
    'en',
    null,
    false,
    WEATHER,
    undefined,
    undefined,
    undefined,
    true,
  )}
  ${Render.renderMonthGroupedEvents(days, rowsStart, effective, 'en', 4, null, false, {
    narrow: { selected: Dates.addDays(rowsStart, busiest), dayLists, short: true, tapLists: true },
  })}
  ${Render.renderMonthGroupedEvents(days, rowsStart, oneWeek, 'en', 4, null, false, {
    narrow: {
      selected: rowsStart,
      dayLists: dayLists.slice(busiest),
      beside: {
        run: {
          spans: [{ start: rowsStart, count: 14 }],
          named: rowsStart,
          back: '↑',
          dims: null,
          scrolls: true,
          shown: 6,
          from: 0,
          weeks: [run(0), run(7)],
          months: [{ first: rowsStart, days: [...run(0), ...run(7)] }],
        },
        opens: rowsStart,
        todosOn: () => undefined,
        scrolled: () => undefined,
        emptied: () => Render.renderCalendarsHidden('en', null, () => undefined),
        back: () => undefined,
        past: () => undefined,
      },
    },
  })}`;
}

/**
 * The header toolbar a card with this configuration draws, every control in it. With buttons of
 * the configuration's own, the start group keeps its first control and folds the rest, add among
 * them, into its menu, so each row of the menu is drawn too, and the switcher collapses into its
 * button, so each row of its menu of views is drawn as well.
 */
function headerToolbar(view: (typeof VIEWS)[number], config: Types.Config): Toolbar.HeaderToolbar {
  const options = config.toolbar ?? {};
  const toolbar: Toolbar.HeaderToolbar = {
    labeled: true,
    heading: {
      text: Paging.monthHeadingParts(new Date(2026, 5, 1), 'en'),
      reserve: [0, 8].map((month) => Paging.monthHeadingParts(new Date(2026, month, 1), 'en')),
      full: [0, 8].map((month) => Paging.monthHeadingParts(new Date(2026, month, 1), 'en')),
      short: false,
      range: 'Jun 17 – Jun 23',
    },
    navigation: options.navigation
      ? {
          homeName: 'Today',
          previousName: 'Previous',
          nextName: 'Next',

          inert: false,
          onPrevious: () => undefined,
          onHome: () => undefined,
          onNext: () => undefined,
          onOpenPicker: () => undefined,
        }
      : undefined,
    viewSwitcher: {
      views: LAYOUT_NAMES.map((option) => ({ view: option, label: option })),
      selected: LAYOUT_OF[view].layout,
      name: 'Layout',
      currentName: `Layout: ${view}`,
      collapsed: Boolean(options.buttons?.length),
      inert: false,
      onSelect: () => undefined,
    },
    refresh: options.refresh
      ? { label: 'Refresh', phase: 'idle', onActivate: () => undefined }
      : undefined,
    legend: options.legend
      ? {
          calendars: [
            { id: 'calendar.anna', name: 'Anna', color: 'red', shown: true },
            { id: 'calendar.ben', name: 'Ben', color: 'blue', shown: false },
          ],
          name: 'My calendars',
          folded: options.legend === 'menu',
          inert: false,
          startsHidden: new Set<string>(),
          hiddenName: 'Hidden: {names}',
          scopeText: 'Hides calendars in every layout, on this device.',
          status: '',
          showAllLabel: 'Show all',
          hideAllLabel: 'Hide all',
          onToggle: () => undefined,
          onSetAll: () => undefined,
        }
      : undefined,
    modes: {
      label: 'Weeks',
      pictogram: modeRow('weeks').pictogram,
      form: 'full',
      name: 'Mode: Weeks',
      inert: false,
      alone: true,
      rows: [
        {
          mode: 'weeks',
          label: 'Weeks',
          line: 'The coming weeks',
          pictogram: modeRow('weeks').pictogram,
          checked: true,
          leadsOn: true,
        },
      ],
      count: {
        name: 'Weeks',
        spoken: 'Weeks, 4',
        value: 4,
        auto: { label: 'Auto', spoken: 'Automatic', on: false },
        fewer: { label: 'Fewer weeks', possible: true },
        more: { label: 'More weeks', possible: false },
        room: '6 where there is room',
      },
      lanes: { label: 'Lanes', on: true },
      missing: ['Needs a wider card: Full Month'],
      said: '',
      onPick: () => undefined,
      onStep: () => undefined,
      onAuto: () => undefined,
      onLanes: () => undefined,
    },
    addEvent: { label: 'Add event', onActivate: () => undefined },
    customButtons: options.buttons?.length
      ? options.buttons.map((button) => ({
          icon: button.icon!,
          label: button.name!,
          tooltip: button.name,
          onActivate: () => undefined,
        }))
      : undefined,
  };
  const start = Toolbar.startControls(toolbar);
  if (toolbar.customButtons) {
    toolbar.startFold = {
      plan: { visible: start.slice(0, 1), overflow: start.slice(1) },
      menuName: 'Menu',
      inert: false,
    };
  }
  return toolbar;
}

interface Pass {
  label: string;
  view: (typeof VIEWS)[number];
  config: Types.Config;
}

/** What one stylesheet does to the whole corpus. Words and counts alone, so no card is kept for it. */
interface Findings {
  /** The boxes a font size reached, by view. */
  boxes: Map<string, number>;
  /** The family's selectors that matched. */
  reached: Set<string>;
  repeated: string[];
  crossed: string[];
  /** The properties the winners read, and those of them written inline. */
  applied: Set<string>;
  inline: Set<string>;
  /** Which options size each piece of text (`readSizedText`). */
  sized: Map<string, Set<string>>;
}

const planted = (selector: string, value: string, important = false): Declaration => ({
  selector,
  value,
  important,
  order: DECLARATIONS.length + 1,
  specificity: specificity(selector),
});
const EVENT = 'var(--calendar-card-font-size-event)';
const TITLE = planted('.event-title', EVENT);
const TITLE_INHERITS = planted('.summary > .event-title', 'inherit');

/** The shipped stylesheet, and those with a fault planted in it for the last tests to find. */
const SHEETS = {
  shipped: [],
  title: [TITLE],
  monthRow: [planted('.month-week', EVENT)],
  pseudo: [planted('.time .time-countdown::before', 'var(--calendar-card-font-size-time)')],
  gridBlock: [planted('.grid-event', EVENT)],
  outranked: [TITLE, TITLE_INHERITS],
  overridden: [TITLE, { ...planted('.event-title', 'inherit'), order: TITLE.order + 1 }],
  important: [{ ...TITLE, important: true }, TITLE_INHERITS],
  axis: [planted('.grid-axis .grid-axis-label', 'inherit')],
  countdown: [planted('.time .time-countdown', '12px')],
} satisfies Record<string, Declaration[]>;
type Sheet = keyof typeof SHEETS;

/** Those whose sized text is read as well. */
const SIZED: ReadonlySet<Sheet> = new Set<Sheet>(['shipped', 'axis', 'countdown']);

const PASSES: Pass[] = [];
const FOUND = Object.fromEntries(
  Object.keys(SHEETS).map((sheet) => [
    sheet,
    {
      boxes: new Map(),
      reached: new Set(),
      repeated: [],
      crossed: [],
      applied: new Set(),
      inline: new Set(),
      sized: new Map(),
    },
  ]),
) as unknown as Record<Sheet, Findings>;

/** Reads one drawn pass under every stylesheet. */
function readPass({ label, view }: Pass, root: HTMLElement): void {
  for (const sheet of Object.keys(SHEETS) as Sheet[]) {
    const found = FOUND[sheet];
    const run = analyze(root, [...DECLARATIONS, ...SHEETS[sheet]], label);
    found.boxes.set(view, (found.boxes.get(view) ?? 0) + run.boxes.length);
    run.reached.forEach((selector) => found.reached.add(selector));
    found.repeated.push(...run.repeated);
    found.crossed.push(...run.crossed);
    for (const { winner } of run.boxes) {
      for (const property of winner.reads) {
        found.applied.add(property);
        if (winner.inline) found.inline.add(property);
      }
    }
    if (SIZED.has(sheet)) readSizedText(root, run.boxes, found.sized);
  }
}

/*
 * A pass is drawn, read under every stylesheet and let go before the next. The corpus is some 240 cards
 * of 140,000 elements, and happy-dom takes about 18 KB for each: kept for every test to read again, they
 * filled the 3 GB a test process has.
 *
 * happy-dom reaches its nodes through `WeakRef`s, and what one was asked for is kept until the job that
 * asked ends, so each pass is a job of its own.
 */
beforeAll(() => {
  vi.useFakeTimers();
  vi.setSystemTime(FROZEN_NOW);
});
for (const view of VIEWS) {
  for (const [variant, overrides] of VARIANTS) {
    beforeAll(async () => {
      const config = corpusConfig(view, overrides);
      for (const { name, applies, apply } of RUNTIME_STATES) {
        if (!applies(view, variant)) continue;
        const root = renderCard(view, config);
        apply(root);
        const pass = { label: `${view}, ${variant}, ${name}`, view, config };
        PASSES.push(pass);
        readPass(pass, root);
        await nextJob();
      }
    });
  }
}

afterAll(() => {
  vi.useRealTimers();
});

/** A font size measured against the parent's: it defers to whatever sizes the parent. */
const RELATIVE_FONT_SIZE =
  /^(?:-?[\d.]+(?:em|ex|ch|cap|ic|lh|%)|larger|smaller|inherit|unset|revert|revert-layer)$/i;

/**
 * Which option sizes each piece of text a pass draws, keyed by the element holding the
 * text and the nearest element with a class around it. The walk climbs past anything sized
 * relative to its parent, so a pill at 0.95em is sized by the option above it. Text that no
 * option reaches reads `the card`, and a size written into the stylesheet reads `fixed`.
 *
 * @param root - The pass, as drawn
 * @param boxes - What sizes its elements
 * @param map - Takes the options, with those of the passes before
 */
function readSizedText(root: Element, boxes: readonly Box[], map: Map<string, Set<string>>): void {
  const own = new Map(
    boxes.filter(({ pseudo }) => pseudo === null).map((box) => [box.element, box.winner]),
  );
  for (const element of root.querySelectorAll('*')) {
    const drawsText = [...element.childNodes].some(
      (node) => node.nodeType === 3 && (node.textContent ?? '').trim() !== '',
    );
    if (!drawsText) continue;
    let sizedBy = 'the card';
    for (let node: Element | null = element; node && node !== root; node = node.parentElement) {
      const winner = own.get(node);
      if (!winner) continue;
      if (winner.reads.length > 0) {
        const options = optionsOf(winner.reads).map((property) => optionAt(node!, property, root));
        sizedBy = (options.length > 0 ? options : winner.reads).join(' + ');
        break;
      }
      if (!RELATIVE_FONT_SIZE.test(winner.value)) {
        sizedBy = `fixed ${winner.value}`;
        break;
      }
    }
    let around = element.parentElement;
    while (around && around.classList.length === 0) around = around.parentElement;
    const key = `${element.classList[0] ?? element.localName} in ${around?.classList[0] ?? 'the card'}`;
    map.set(key, new Set([...(map.get(key) ?? []), sizedBy]));
  }
}

/** That as plain words, in order. */
function sizedText({ sized }: Findings): Record<string, string[]> {
  return Object.fromEntries(
    [...sized].sort(([a], [b]) => a.localeCompare(b)).map(([key, set]) => [key, [...set].sort()]),
  );
}

//-----------------------------------------------------------------------------
// TESTS
//-----------------------------------------------------------------------------

describe('the matcher', () => {
  it.each<[string, Specificity]>([
    ['.summary', [0, 1, 0]],
    ['span.today-indicator.emoji', [0, 2, 1]],
    ['.summary-row > .event-weather > .event-weather-text', [0, 3, 0]],
    [':where(.summary-row) > .event-weather > .event-weather-text', [0, 2, 0]],
    ['.grid-axis-sizer span', [0, 1, 1]],
    [".grid-event:is([data-grid-title-fit='compact'], [data-x]) .summary", [0, 3, 0]],
    ['.grid-event-disclosure:where(.grid-time-fits) .summary', [0, 2, 0]],
    ['.summary:not(.summary-scroll):has(> .event-title:not(:only-child))', [0, 4, 0]],
    ['.time .time-actual .time-text > .time-countdown::before', [0, 4, 1]],
    ['#id .a', [1, 1, 0]],
  ])('gives %s a specificity of %j', (selector, expected) => {
    expect(specificity(selector)).toEqual(expected);
  });

  it('reads the declarations and the options it reconciles', () => {
    // The denominators, so an empty scan cannot pass anything below vacuously.
    expect(DECLARATIONS.length).toBeGreaterThan(FAMILY.length);
    expect(FAMILY.length).toBeGreaterThanOrEqual(15);
    expect(OPTION_OF_PROPERTY.size).toBeGreaterThan(30);

    // Every font-size option reaches CSS through a declaration in the family, so the family
    // is complete on the option side. Derived from the shipped defaults' own key names, and the
    // month block's, rather than listed, so a new font-size option is covered the day it is
    // added.
    const fontOptions = [
      ...stringPaths(Config.DEFAULT_CONFIG as unknown as Record<string, unknown>),
      ...ViewConfig.MONTH_ONLY_KEYS.map((key) => `month.${key}`),
    ].filter((path) => /(^|\.|_)font_size$/.test(path));
    expect(fontOptions.length).toBeGreaterThanOrEqual(13);
    expect(FAMILY_OPTIONS).toEqual(expect.arrayContaining(fontOptions));
    expect([...REWRITTEN_OPTION_OF_PROPERTY]).toEqual([
      ['--calendar-card-font-size-event', 'month.cell_event_font_size'],
      ['--calendar-card-font-size-time', 'month.cell_time_font_size'],
    ]);
  });

  it('draws a corpus large enough to mean something', () => {
    for (const view of VIEWS) expect(FOUND.shipped.boxes.get(view), view).toBeGreaterThan(100);
  });

  it('puts every family option at its sentinel in every pass', () => {
    // Otherwise an inline font size could not be traced to its option and would be judged as
    // applying nothing. Read from the configuration the renderer was handed.
    for (const { label, view, config } of PASSES) {
      const effective = ViewConfig.resolveEffectiveConfig(config, view) as unknown as Record<
        string,
        unknown
      >;
      for (const [path, sentinel] of SENTINELS) {
        // Month keeps the description's size at its shipped value, and draws no description.
        if (!ViewConfig.appliesToView(path, view)) continue;
        const value = path
          .split('.')
          .reduce<unknown>(
            (node, step) =>
              typeof node === 'object' && node !== null
                ? (node as Record<string, unknown>)[step]
                : undefined,
            effective,
          );
        expect(value, `${label}: ${path}`).toBe(sentinel);
      }
    }
  });

  it('traces inline font sizes back to their options', () => {
    // The date leaves write their option's value inline as well as through the stylesheet,
    // and these are the options the renderer writes inline today. Pinned by value, so the
    // inline half is shown to be live, and a new inline writer, or one that goes, changes
    // this set and has to be looked at.
    expect(FOUND.shipped.inline).toEqual(
      new Set([
        '--calendar-card-font-size-weekday',
        '--calendar-card-font-size-day',
        '--calendar-card-font-size-month',
      ]),
    );
  });
});

describe('every font size is applied once along any chain of nested elements', () => {
  it('reaches every declaration in the family', () => {
    // A rule the corpus never draws is a rule this file cannot check. When this fails, draw
    // the element it styles: add a variant, an event or a runtime state above.
    const { reached } = FOUND.shipped;
    const unreached = FAMILY.map(({ selector }) => selector).filter(
      (selector) => !reached.has(selector),
    );

    expect(unreached).toEqual([]);
  });

  it('applies every property in the family somewhere', () => {
    const { applied } = FOUND.shipped;
    const family = new Set(FAMILY.flatMap(({ value }) => reads(value)));

    expect([...family].filter((property) => !applied.has(property))).toEqual([]);
  });

  it('never applies one where an ancestor already did', () => {
    // Each entry names the element, the ancestor that set the same size first, and the
    // property both read. Remove the inner declaration, unless something depends on that
    // element having its own size: .summary must keep the event size, because the label
    // icons, images and hanging indent are sized in em against it.
    expect(FOUND.shipped.repeated).toEqual([]);
  });

  it('never measures one option against another', () => {
    // A relative size is relative to the element's parent, so an option nested inside
    // another's element is measured against that option instead of the card's text: grid's
    // blocks once made a relative time_font_size a share of event_font_size, so the same
    // value drew differently in grid than in list. Every option is measured against the
    // text the card inherits.
    expect(FOUND.shipped.crossed).toEqual([]);
  });
});

describe('every piece of text is sized by its own option', () => {
  it('pins which option sizes each text the card draws', () => {
    // The other half of the check above. Applying an option once is not enough if it stops
    // reaching some text: a declaration that goes, like the axis label's, or an element
    // that inherits its size and is drawn outside the element it inherits from, like a
    // countdown outside .time, would leave that text at the card's size. Both change an
    // entry here. Pinned by value, so a new kind of text has to be added deliberately.
    expect(sizedText(FOUND.shipped)).toEqual({
      'allday-badge in time-actual': ['time_font_size'],
      'allday-title-pill in event-title': ['event_font_size'],
      // A calendar's label inside an all-day title pill, in the pill's size, which is the title's.
      'calendar-label in pill-labels': ['event_font_size'],
      // A Summary's snippet: its faces and its title in the title's size, its time and its trip's
      // day in the time's, each sized on its own, and "+N" in the title's.
      'calendar-label in month-line-label': ['event_font_size'],
      'summary-clock in month-line-time': ['time_font_size'],
      'now-indicator in month-line-time': ['time_font_size'],
      'summary-day-of in event': ['time_font_size'],
      'summary-more in summary-line': ['event_font_size'],
      'summary-empty in summary-line': ['event_font_size'],
      // Now & Next: its words, an event's title and time, whose it is read out, and "+N now", all
      // in its one size.
      'now-next-word in now-next-line': ['now_next_font_size'],
      'now-next-word in now-next-now': ['now_next_font_size'],
      'now-next-title in now-next-what': ['now_next_font_size'],
      'now-next-time in event': ['now_next_font_size'],
      'label-name in now-next-what': ['now_next_font_size'],
      'summary-more in now-next-item': ['now_next_font_size'],
      // A lane's header over List's lanes and at the start of Columns' rows: its label, its
      // initial where it has none, and its name, all in the weekday names' size; under Grid's
      // dates in the events', the words for a lane that holds nothing with them.
      'calendar-label in lane-label': ['event_font_size', 'weekday_font_size'],
      // A calendar's label leading a Grid banner's or a Month bar's title, in the title's size.
      'calendar-label in grid-banner-label': ['event_font_size', 'month.cell_event_font_size'],
      'lane-initial in lane-label': ['event_font_size', 'weekday_font_size'],
      'lane-name in lane-header': ['event_font_size', 'weekday_font_size'],
      'calendar-label in summary': ['event_font_size'],
      // A row of the menu the configuration's own buttons fold into, its name in words: a
      // control, at Home Assistant's control size, which the menu sets for itself as the filter's
      // menu does.
      'custom-menu-label in custom-menu-row': ['--ha-font-size-m'],
      // A row of the collapsed switcher's menu, a view's word, sized as the rows above.
      'layout-menu-label in layout-menu-row': ['--ha-font-size-m'],
      // An opened day's way back, at the title's size in the row, and what is said of the day
      // beside its name and under it.
      'span in day-way-back': ['--ha-font-size-m'],
      'day-facts in toolbar-day': ['--ha-font-size-m'],
      'day-empty in grid-day-header': ['--ha-font-size-m'],
      // The title is the card's headline without the toolbar. With it, the title is drawn in the
      // heading row as a label over the month, at Home Assistant's control size, and the month
      // takes the title's option; with the overlay's Close alone and no month, the headline again.
      'card-header in header-container': ['title_font_size'],
      'card-header in toolbar-identity': ['--ha-font-size-m', 'title_font_size'],
      'day in column-date-content': ['day_font_size'],
      'day in day-heading': ['day_font_size'],
      // A Summary's date, the same parts on one line.
      'day in summary-date': ['day_font_size'],
      'month in summary-date': ['month_font_size'],
      'weekday in summary-date': ['weekday_font_size'],
      // A month cell's number takes the day's size, as a list's date does, and so does the strut
      // the date line is as tall as and the probe the card reads that line from. The number is a
      // span of its own, beside the selected day's tile that copies it (backlog item 1077).
      'day-n in day': ['day_font_size'],
      'event-title in summary': ['event_font_size'],
      'event-title-scroll in event-title': ['event_font_size'],
      'grid-axis-label in grid-axis': ['time_font_size'],
      // A timed banner (multiday_banners) takes the event size itself, and its times and title
      // inherit it, so its container queries measure in the size its text is set in. So does a
      // banner with its length after the title (show_duration). A month's bar is the banner in
      // the cells' sizes, its times and length in the time's and its title in the event's, each
      // read on its own part.
      'grid-banner-duration in event': ['event_font_size', 'month.cell_time_font_size'],
      'grid-banner-duration in grid-banner-content': [
        'event_font_size',
        'month.cell_time_font_size',
      ],
      'grid-banner-time in grid-banner-content': ['event_font_size', 'month.cell_time_font_size'],
      'grid-banner-title in event': ['event_font_size'],
      'grid-banner-title in grid-banner-content': ['event_font_size'],
      'grid-event-overflow-label in event': ['time_font_size'],
      // A day's "+N more" in Grid's all-day band, in the size of the titles it stands for.
      // Its number, and the words around it.
      'span in grid-more': ['event_font_size'],
      'grid-more-words in grid-more': ['event_font_size'],
      'grid-now-pill in grid-now-pill-anchor': ['time_font_size'],
      // Whose an event is, read out where its row draws no face or label that says it: a box of
      // one pixel, clipped, so no size of it is ever drawn.
      // What the keyboard alone sees, in the size of the toolbar's buttons.
      'key-control in calendar-card-pro': ['--ha-font-size-m'],
      'label-name in event': ['event_font_size', 'the card'],
      'label-name in event-content': ['the card'],
      'span in grid-now-pill-sample': ['time_font_size'],
      // The legend's chips and the rows of the menu it folds into: controls, at Home
      // Assistant's control size like the rest of the toolbar. The menu sets its own size, so
      // nothing it sits inside can change it.
      'legend-chip-label in legend-chip': ['--ha-font-size-m'],
      // Show all and Hide all, above the menu's calendars: commands, at the size the menu sets.
      'legend-menu-action in legend-menu-actions': ['--ha-font-size-m'],
      'legend-menu-label in legend-menu-row': ['--ha-font-size-m'],
      'legend-menu-scope in legend-menu': ['fixed 12px'],
      'mode-note in layout-menu-list': ['--ha-font-size-m'],
      'mode-note in layout-menu': ['--ha-font-size-m'],
      'mode-line in layout-menu-label': ['--ha-font-size-m'],
      'mode-count-value in mode-count': ['--ha-font-size-m'],
      'mode-count-name in mode-count': ['--ha-font-size-m'],
      'mode-control in mode-count': ['--ha-font-size-m'],
      'month in column-date-content': ['month_font_size'],
      'month in day-heading': ['month_font_size'],
      'month-bar-title in grid-banner-title': ['event_font_size', 'month.cell_event_font_size'],
      // The month named on a month's first day, beside its number, in the month's size.
      'month-date-month in month-date': ['month_font_size'],
      // Under a small month too low for a day's list, what a press on a date does.
      'span in month-hint': ['time_font_size'],
      // The Day List beside a small month: the way on at its end in the event font, the way back in the time's
      // size, and a day the filter emptied in the event font, its button in the toolbar's own.
      'label-name in lane-header': ['event_font_size'],
      'label-name in month-day-list-empty': ['event_font_size'],
      'span in month-day-list-empty': ['event_font_size'],
      // What the keyboard alone sees, in the size of the toolbar's buttons.
      'key-control in month-beside': ['--ha-font-size-m'],
      'key-control in month-day-list-heading': ['--ha-font-size-m'],
      // The way back from weeks browsed to, its arrow and its words.
      'month-return in month-beside': ['time_font_size'],
      'span in month-return': ['time_font_size'],
      'label-name in month-return': ['time_font_size'],
      'p in calendars-hidden': ['event_font_size'],
      'toolbar-button in calendars-hidden': ['--ha-font-size-m'],
      // A month day's list: the day named as the weekday names are, in the form shown and in
      // the full name read out, and its "no events" in the event font, as the list's rows set
      // their titles, in the box its rows take. Its "+N more" in the time's size, listed and in
      // the copy the card stages beside the list to fit it from.
      'month-day-list-form in month-day-list-fit': ['weekday_font_size'],
      'month-day-list-name in month-day-list-date': ['weekday_font_size'],
      'month-day-list-empty in month-day-list-rows': ['event_font_size'],
      'month-day-list-more in month-day-list-probe': ['time_font_size'],
      'month-day-list-more in month-day-list-rows': ['time_font_size'],
      // A month line's title and its time, each in its own option, side by side as a list row's:
      // the month's cell sizes, which the wide month writes on itself.
      'month-line-time in event': ['month.cell_time_font_size'],
      // A Summary's snippet has the same parts, in the card's own sizes.
      'month-line-title in event': ['event_font_size', 'month.cell_event_font_size'],
      // "+N more" in the cells' title size and the secondary ink, so it reads as a line of the day.
      'month-more in month-week': ['month.cell_event_font_size'],
      // The month's name on List's month separator: on the plain rule, and in the week row beside
      // the pill.
      'month-separator-label in month-separator': ['month_separator_label_font_size'],
      'month-separator-label in month-separator-labeled': ['month_separator_label_font_size'],
      'month-week-number in month-week': ['week_number_font_size'],
      'week-number-text in month-week-number': ['week_number_font_size'],
      'week-number-room-month in week-number-room': ['month_font_size'],
      'month-weekday in month-weekdays': ['weekday_font_size'],
      'now-indicator in now-time': ['time_font_size'],
      'span in description': ['description_font_size'],
      'span in event-weather-text': ['weather.event.font_size'],
      'span in grid-axis-sizer': ['time_font_size'],
      'span in location': ['location_font_size'],
      'span in mode-control': ['--ha-font-size-m'],
      'span in now-time': ['time_font_size'],
      'span in time-actual': ['time_font_size'],
      'span in time-text': ['time_font_size'],
      // The month heading, the copies of every month that keep its room and the months it is
      // measured by, and the dates read out beside it: all at the title's option, so the room
      // kept and the room measured are exactly as wide as the month they stand for.
      'span in toolbar-month-probe': ['title_font_size'],
      'span in toolbar-month-reserve': ['title_font_size'],
      // The month's own name, bold, in the heading and in both copies: sized like the rest of
      // its heading, so a bold name never measures at another size than the one drawn.
      'toolbar-month-name in toolbar-month-probe': ['title_font_size'],
      'toolbar-month-name in toolbar-month-reserve': ['title_font_size'],
      'toolbar-month-name in toolbar-month-text': ['title_font_size'],
      'time-countdown in time': ['time_font_size'],
      'time-countdown in time-text': ['time_font_size'],
      // Beside the title, a folded countdown's words, which move to the next line whole.
      'time-countdown-words in time-countdown': ['time_font_size'],
      'time-end in time-actual': ['time_font_size'],
      'time-end in time-text': ['time_font_size'],
      // An end with a duration (show_duration) holds its time and the duration as spans of their
      // own, which the grid's fit ladder drops one at a time.
      'time-duration in time-end': ['time_font_size'],
      'time-end-reading in time-end': ['time_font_size'],
      // The word joiner opening the time's box beside a wrapping title: invisible, at the title's
      // size so the box's baseline is the title's.
      'title-strut in title-aside': ['event_font_size'],
      'title-word in title-words': ['event_font_size'],
      'today-indicator in today-indicator-container': ['today_indicator_size'],
      // A control, not card text: it takes Home Assistant's own control size, so it reads
      // the same as the buttons around the card whatever the card's own sizes are.
      'toolbar-button-label in view-switcher-segment': ['--ha-font-size-m'],
      'toolbar-month-text in toolbar-month-label': ['title_font_size'],
      'toolbar-range-text in toolbar-month': ['title_font_size'],
      'weather-temp-high in weather': ['weather.date.font_size'],
      'week-number in column-week-number': ['week_number_font_size'],
      // The heading's own size, whatever size the weeks have in the days.
      'week-number in day-facts': ['fixed 12px'],
      'week-number in lane-week-number': ['week_number_font_size'],
      'week-number in week-number-cell': ['week_number_font_size'],
      'weekday in column-date-content': ['weekday_font_size'],
      'weekday in day-heading': ['weekday_font_size'],
    });
  });
});

describe('the check can fail', () => {
  // Each control plants one declaration or element. Detection is asserted on the planted
  // result itself, and the cascade's "adds nothing" on the difference from the shipped
  // stylesheet's findings, so a real regression fails the assertions above and not these.

  /** What a sheet adds to the findings for the shipped stylesheet. */
  const added = (sheet: Sheet): string[] => {
    const base = new Set(FOUND.shipped.repeated);
    return FOUND[sheet].repeated.filter((entry) => !base.has(entry));
  };

  it('catches the event size declared again on the title, in every view that draws one', () => {
    // The v4.2.0 shape, planted back. A month cell's line draws a title of its own, which the
    // next case plants against.
    const { repeated } = FOUND.title;
    const title = repeated.filter((entry) => entry.includes('span.event-title inside'));

    for (const view of VIEWS.filter((view) => view !== 'month')) {
      expect(
        title.some((entry) => entry.startsWith(`${view},`)),
        view,
      ).toBe(true);
    }
  });

  it('catches the event size set on a month row, around the lines that set it again', () => {
    // The tempting shape: the rows set in the event font, so the line pitch is in its em. The
    // titles inside would then apply it a second time, and the times, "+N" and the dates be
    // measured against it.
    const { repeated, crossed } = FOUND.monthRow;

    expect(repeated.some((entry) => entry.includes('span.month-line-title inside'))).toBe(true);
    expect(crossed.some((entry) => entry.includes('span.month-line-time'))).toBe(true);
    expect(crossed.some((entry) => entry.includes('span.day inside div.month-week'))).toBe(true);
  });

  it('catches a size declared on a pseudo-element inside its own element', () => {
    const { repeated } = FOUND.pseudo;

    expect(
      repeated.some((entry) => entry.includes('.time-countdown::before inside div.time')),
    ).toBe(true);
  });

  it('catches an inline font size nested inside its own option', () => {
    // Wrap a day number in an element sized inline from the same option.
    const root = renderCard('list', corpusConfig('list', {}));
    const day = root.querySelector('.day')!;
    const wrapper = document.createElement('div');
    wrapper.style.setProperty('font-size', SENTINELS.get('day_font_size')!);
    day.replaceWith(wrapper);
    wrapper.append(day);

    expect(analyze(root, DECLARATIONS, 'planted').repeated).toContain(
      'planted: div.day inside div both read --calendar-card-font-size-day',
    );
  });

  it('catches an option measured against another', () => {
    // The grid block's old event size, planted back.
    const { crossed } = FOUND.gridBlock;

    expect(crossed.some((entry) => entry.includes('div.time inside div.event.grid-event'))).toBe(
      true,
    );
  });

  it('does not count a declaration that loses the cascade', () => {
    // A more specific inherit beats the planted rule, and so does a later one of equal
    // specificity, so neither plant adds anything; !important beats the more specific one.
    expect(added('outranked')).toEqual([]);
    expect(added('overridden')).toEqual([]);
    expect(
      FOUND.important.repeated.some((entry) => entry.includes('span.event-title inside')),
    ).toBe(true);
  });

  it('notices text an option no longer reaches', () => {
    // The axis label's own declaration, outranked by a plant that sizes it from nothing,
    // and a hardcoded size on the countdown: two different ways for text to stop following
    // its option, each changing its own entry and nothing else.
    const shipped = sizedText(FOUND.shipped);
    const changed = (sheet: Sheet) =>
      Object.fromEntries(
        Object.entries(sizedText(FOUND[sheet])).filter(
          ([key, value]) => JSON.stringify(shipped[key]) !== JSON.stringify(value),
        ),
      );

    expect(changed('axis')).toEqual({
      'grid-axis-label in grid-axis': ['the card'],
    });
    expect(changed('countdown')).toEqual({
      'time-countdown in time': ['fixed 12px'],
      'time-countdown in time-text': ['fixed 12px'],
      'time-countdown-words in time-countdown': ['fixed 12px'],
    });
  });
});
