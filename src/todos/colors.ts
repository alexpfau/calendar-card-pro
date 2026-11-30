/**
 * The color of each to-do list (spec §17.2): the one its entry writes, or the next of an automatic
 * palette of Home Assistant theme colors, each mixed toward the text color by a fixed share so its
 * ring holds 3:1 on the card, the sidebar's tint and the marker wash in both modes. A palette
 * color close to one the card's calendars draw in is skipped, so a ring never reads as an event's
 * bar; where every one is close, the least close is used. No list takes a palette color another
 * list already has while one is left unused. The answer depends on the configuration alone, so
 * the editor can compute the same one; a list linked to a calendar takes that calendar's own color
 * ({@link linkedColor}), which may be Home Assistant's registry color for it.
 */

import type { LinkedCalendar } from '../config/types';

/** The palette, in order: a theme color, the share of it kept, and its default value. */
const PALETTE: ReadonlyArray<readonly [string, number, string]> = [
  ['purple', 100, '#926bc7'],
  ['pink', 100, '#e91e63'],
  ['teal', 100, '#009688'],
  ['deep-orange', 86, '#ff6f22'],
  ['indigo', 80, '#3f51b5'],
  ['cyan', 77, '#00bcd4'],
  ['brown', 83, '#795548'],
  ['blue-grey', 100, '#607d8b'],
];

/** Home Assistant's theme colors by name, at their default values, for the calendars' colors. */
const THEME: Readonly<Record<string, string>> = {
  primary: '#03a9f4',
  accent: '#ff9800',
  red: '#f44336',
  pink: '#e91e63',
  purple: '#926bc7',
  'deep-purple': '#6e41ab',
  indigo: '#3f51b5',
  blue: '#2196f3',
  'light-blue': '#03a9f4',
  cyan: '#00bcd4',
  teal: '#009688',
  green: '#4caf50',
  'light-green': '#8bc34a',
  lime: '#cddc39',
  yellow: '#ffeb3b',
  amber: '#ffc107',
  orange: '#ff9800',
  'deep-orange': '#ff6f22',
  brown: '#795548',
  'light-grey': '#bdbdbd',
  grey: '#9e9e9e',
  'dark-grey': '#606060',
  'blue-grey': '#607d8b',
  black: '#000000',
  white: '#ffffff',
};

/** How close two colors may be in Oklab before a palette color gives way. */
const CLOSE = 0.1;

/**
 * A color as red, green and blue from 0 to 1: a hex value, `rgb()`, a theme color by name, or a
 * `var(--name-color)` reference at its default. Anything else is unknown.
 *
 * @param value - The color as written
 * @returns The channels, or null
 */
export function parseColor(value: string): readonly [number, number, number] | null {
  const text = value.trim().toLowerCase();
  const token = /^var\(\s*--([a-z-]+?)-color\s*(?:,[^)]*)?\)$/.exec(text)?.[1] ?? text;
  const hex = THEME[token] ?? (text.startsWith('#') ? text : '');
  const short = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/.exec(hex);
  const long = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/.exec(hex);
  if (short) return [1, 2, 3].map((i) => parseInt(short[i] + short[i], 16) / 255) as never;
  if (long) return [1, 2, 3].map((i) => parseInt(long[i], 16) / 255) as never;
  const rgb = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(text);
  if (rgb) return [1, 2, 3].map((i) => Math.min(255, Number(rgb[i])) / 255) as never;
  return null;
}

/**
 * A color in Oklab.
 *
 * @param rgb - Its channels, 0 to 1
 * @returns L, a and b
 */
function oklab([r, g, b]: readonly [number, number, number]): readonly [number, number, number] {
  const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const [lr, lg, lb] = [linear(r), linear(g), linear(b)];
  const l = Math.cbrt(0.4122214708 * lr + 0.5363325363 * lg + 0.0514459929 * lb);
  const m = Math.cbrt(0.2119034982 * lr + 0.6806995451 * lg + 0.1073969566 * lb);
  const s = Math.cbrt(0.0883024619 * lr + 0.2817188376 * lg + 0.6299787005 * lb);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/**
 * How far apart two colors are in Oklab (ΔE_OK).
 *
 * @param a - A color
 * @param b - Another
 * @returns The distance
 */
export function distance(
  a: readonly [number, number, number],
  b: readonly [number, number, number],
): number {
  const [x, y] = [oklab(a), oklab(b)];
  return Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]);
}

/**
 * A palette entry as CSS: the theme color itself at a full share, else mixed toward the text. A
 * ring is written into an inline style, where no `@supports` can give a mix a fallback, so a
 * browser without color-mix(), Safari before 16.2, gets the theme color unmixed: its own hue, a
 * little short of the contrast the share keeps.
 *
 * @param index - The entry
 * @param mixes - Whether the browser has color-mix()
 * @returns The color
 */
function paletteColor(index: number, mixes: boolean): string {
  const [name, share] = PALETTE[index];
  return share === 100 || !mixes
    ? `var(--${name}-color)`
    : `color-mix(in srgb, var(--${name}-color) ${share}%, var(--primary-text-color))`;
}

/**
 * The colors the card's calendars draw in, which the lists' palette keeps clear of (spec §17.2):
 * each calendar's accent, else its color, else the card's, else the theme's primary. The card and
 * the editor both read it here, so the color the editor names is the one the card draws.
 *
 * @param config - The card's configuration
 * @returns The colors, as written
 */
export function calendarColors(config: {
  readonly accent_color?: unknown;
  readonly entities?: ReadonlyArray<unknown>;
}): string[] {
  const text = (value: unknown): string => (typeof value === 'string' ? value : '');
  const card = text(config.accent_color);
  return (config.entities ?? []).map((entry) => {
    const own: Record<string, unknown> =
      typeof entry === 'object' && entry !== null ? (entry as Record<string, unknown>) : {};
    return text(own.accent_color) || text(own.color) || card || 'var(--primary-color)';
  });
}

/**
 * Every list's color, in order: its own where written, else the next palette entry no other list
 * has, far enough from every calendar color, wrapping around.
 *
 * @param written - Each list's own color, or undefined
 * @param calendarColors - The colors the card's calendars draw in, as written
 * @param mixes - Whether the browser has color-mix(), as the card measures it
 * @returns Each list's color as CSS
 */
export function listColors(
  written: ReadonlyArray<string | undefined>,
  calendarColors: ReadonlyArray<string>,
  mixes = true,
): string[] {
  return paletteIndices(written, calendarColors).map((index, at) =>
    index < 0 ? written[at]! : paletteColor(index, mixes),
  );
}

/**
 * The theme color each list without a color of its own takes, as {@link listColors} assigns it:
 * the editor names the color a list gets ("Automatic · Purple") without computing it twice.
 *
 * @param written - Each list's own color, or undefined
 * @param calendarColors - The colors the card's calendars draw in, as written
 * @returns Each list's theme color by name, `deep-orange`; undefined for a list with its own
 */
export function listColorTokens(
  written: ReadonlyArray<string | undefined>,
  calendarColors: ReadonlyArray<string>,
): Array<string | undefined> {
  return paletteIndices(written, calendarColors).map((index) =>
    index < 0 ? undefined : PALETTE[index][0],
  );
}

/**
 * The palette entry each list takes, in order: -1 for one with its own color, else the next entry
 * far enough from every calendar color, wrapping around, or the farthest where none is. While the
 * palette holds an entry no list has, as its own color or one given before, a list takes the
 * first of those that way instead, so two lists share a color only past the palette's eight.
 *
 * @param written - Each list's own color, or undefined
 * @param calendarColors - The colors the card's calendars draw in, as written
 * @returns Each list's palette index, or -1
 */
function paletteIndices(
  written: ReadonlyArray<string | undefined>,
  calendarColors: ReadonlyArray<string>,
): number[] {
  const taken = calendarColors
    .map(parseColor)
    .filter((rgb): rgb is readonly [number, number, number] => rgb !== null);
  const shade = (index: number) => parseColor(PALETTE[index][2]) as never;
  const nearest = (index: number) =>
    Math.min(Infinity, ...taken.map((rgb) => distance(rgb, shade(index))));
  // An entry a list's own color is had from the start: the theme color at its default, however it
  // is written, or the mix this palette writes. A color merely near one leaves it free.
  const bare = (color: string) => color.toLowerCase().replace(/\s+/g, '');
  // A translucent color is not the opaque entry, whatever its channels.
  const opaque = (color: string) => {
    const text = color.trim().toLowerCase();
    const hex = /^#(?:[0-9a-f]{4}|[0-9a-f]{8})$/.exec(text)?.[0];
    if (hex) return hex.length === 5 ? hex.endsWith('f') : hex.endsWith('ff');
    const alpha = /^rgba?\(([^)]*)\)$/
      .exec(text)?.[1]
      .trim()
      .split(/[\s,/]+/)[3];
    if (alpha === undefined) return true;
    return parseFloat(alpha) / (alpha.endsWith('%') ? 100 : 1) >= 1;
  };
  const same = (color: string, index: number) => {
    if (!opaque(color)) return false;
    const rgb = parseColor(color);
    const entry = parseColor(PALETTE[index][2])!;
    return rgb
      ? rgb.every((channel, at) => channel === entry[at])
      : bare(color) === bare(paletteColor(index, true));
  };
  const had = new Set(
    PALETTE.flatMap((_, index) =>
      written.some((color) => color !== undefined && same(color, index)) ? [index] : [],
    ),
  );
  let next = 0;
  return written.map((color) => {
    if (color) return -1;
    const free = had.size < PALETTE.length;
    let chosen = -1;
    let best = -1;
    for (let step = 0; step < PALETTE.length; step += 1) {
      const index = (next + step) % PALETTE.length;
      if (free && had.has(index)) continue;
      const near = nearest(index);
      if (near >= CLOSE) {
        chosen = index;
        break;
      }
      if (near > best) {
        best = near;
        chosen = index;
      }
    }
    had.add(chosen);
    next = (chosen + 1) % PALETTE.length;
    return chosen;
  });
}

/**
 * The color a list takes from the calendar its `link_calendar` names (backlog item 481): the color
 * that calendar's events draw in, where it is the calendar's own. That is its own `accent_color`, or
 * a `home-assistant` accent, its own or the card's, resolved to this calendar's color in Home
 * Assistant's registry. A card-wide literal accent is no calendar's own, so it is not handed over,
 * and neither is the card's fallback for a calendar the registry holds no color for: the list then
 * takes a palette color as any list does.
 *
 * `home-assistant` is spelled out rather than imported: `todos.js` imports nothing of the card
 * (`utils/entity-colors.ts` › `ENTITY_COLOR_SENTINEL` is the same word).
 *
 * @param linked - What the link resolved to, or undefined
 * @param cardAccent - The card's own `accent_color`
 * @param registry - Each calendar's color in Home Assistant's registry, resolved for CSS
 * @returns The color, or undefined where the list takes a palette color
 */
export function linkedColor(
  linked: Pick<LinkedCalendar, 'entity' | 'accent_color'> | undefined,
  cardAccent: unknown,
  registry: ReadonlyMap<string, string> | undefined,
): string | undefined {
  if (linked === undefined) return undefined;
  const own = linked.accent_color;
  if (
    own === FOLLOW_HOME_ASSISTANT ||
    (own === undefined && cardAccent === FOLLOW_HOME_ASSISTANT)
  ) {
    return registry?.get(linked.entity);
  }
  return own;
}

/** The accent that follows Home Assistant's registry color. */
const FOLLOW_HOME_ASSISTANT = 'home-assistant';
