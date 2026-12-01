/**
 * The color of each to-do list (spec §17.2): the one its entry writes, or the next of an automatic
 * palette of Home Assistant theme colors. A palette color close to one the card's calendars draw
 * in is skipped, so a ring never reads as an event's bar; where every one is close, the least
 * close is used. No list takes a palette color another list already has while one is left unused.
 * The answer depends on the configuration alone, so the editor can compute the same one; a list
 * linked to a calendar takes that calendar's own color ({@link linkedColor}), which may be Home
 * Assistant's registry color for it.
 *
 * A list's rings draw its color mixed toward the text color just far enough that they hold 3:1
 * against everything a ring is drawn on, in both of Home Assistant's default themes
 * ({@link ringColor}, backlog item 513); a color that holds it already is drawn as written. The
 * palette's colors are written so. A list's own color is kept as written everywhere else, its dot,
 * its name and its lane, so a list linked to a calendar still names it in its color.
 */

import type { LinkedCalendar } from '../config/types';

/** The palette, in order: Home Assistant theme colors, by name. */
const PALETTE: ReadonlyArray<string> = [
  'purple',
  'pink',
  'teal',
  'deep-orange',
  'indigo',
  'cyan',
  'brown',
  'blue-grey',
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

/** A color's channels, 0 to 255. */
type Rgb = readonly [number, number, number];

/**
 * What a ring is drawn on, in Home Assistant's default light and dark themes (frontend
 * `color.globals.ts`): the card, and the dashboard under a transparent card, each bare, under the
 * sidebar's tint (3% of the text color) and under Grid's marker wash (14% of the secondary text
 * color). Light is read with the text color of both its current default and its older one,
 * `#212121`.
 */
const RING_THEMES: ReadonlyArray<{
  readonly texts: readonly Rgb[];
  readonly secondary: Rgb;
  readonly grounds: readonly Rgb[];
}> = [
  {
    texts: [
      [20, 20, 20],
      [33, 33, 33],
    ],
    secondary: [114, 114, 114],
    grounds: [
      [255, 255, 255],
      [250, 250, 250],
    ],
  },
  {
    texts: [[225, 225, 225]],
    secondary: [155, 155, 155],
    grounds: [
      [28, 28, 28],
      [17, 17, 17],
    ],
  },
];

/**
 * The contrast a ring holds against what it is drawn on: WCAG 1.4.11's 3:1 for a control's
 * boundary, with room for a browser's rounding.
 */
const RING_CONTRAST = 3.05;

/** A share of one color laid over another in sRGB, as color-mix(in srgb) and alpha do. */
const over = (top: Rgb, share: number, ground: Rgb): Rgb =>
  top.map((channel, at) => channel * share + ground[at] * (1 - share)) as never;

/** WCAG's relative luminance of a color. */
function luminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG's contrast ratio between two colors. */
function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** Each share a color needed, by its channels. */
const kept = new Map<string, number>();

/**
 * The most of a color, in whole percent, a ring keeps when it is mixed toward the text color in
 * sRGB and still holds {@link RING_CONTRAST} against everything it is drawn on in both default
 * themes. Toward the text color is away from the card in either theme, so one share serves both.
 *
 * @param rgb - The color's channels, 0 to 1
 * @returns The share kept, 100 where it holds already
 */
function ringShare(rgb: readonly [number, number, number]): number {
  const key = rgb.join();
  const known = kept.get(key);
  if (known !== undefined) return known;
  const color = rgb.map((channel) => channel * 255) as unknown as Rgb;
  let share = 100;
  const holds = (keep: number) =>
    RING_THEMES.every(({ texts, secondary, grounds }) =>
      texts.every((text) => {
        const ring = over(color, keep / 100, text);
        return grounds.every((ground) =>
          [ground, over(text, 0.03, ground), over(secondary, 0.14, ground)].every(
            (surface) => contrast(ring, surface) >= RING_CONTRAST,
          ),
        );
      }),
    );
  while (share > 0 && !holds(share)) share -= 1;
  kept.set(key, share);
  return share;
}

/**
 * Whether a color is opaque: one with an alpha below one is laid over whatever is under it, so
 * no share of it can be said to hold a contrast.
 *
 * @param color - The color as written
 * @returns True unless it says it is translucent
 */
function opaque(color: string): boolean {
  const text = color.trim().toLowerCase();
  const hex = /^#(?:[0-9a-f]{4}|[0-9a-f]{8})$/.exec(text)?.[0];
  if (hex) return hex.length === 5 ? hex.endsWith('f') : hex.endsWith('ff');
  const alpha = /^rgba?\(([^)]*)\)$/
    .exec(text)?.[1]
    .trim()
    .split(/[\s,/]+/)[3];
  if (alpha === undefined) return true;
  return parseFloat(alpha) / (alpha.endsWith('%') ? 100 : 1) >= 1;
}

/**
 * A list's color as its rings draw it (backlog item 513): as written where it holds 3:1 against
 * all a ring is drawn on in both default themes ({@link ringShare}), else mixed toward the text
 * color just far enough. A color it cannot read, or a translucent one, is kept as written. A ring
 * is written into an inline style, where no `@supports` can give a mix a fallback, so a browser
 * without color-mix(), Safari before 16.2, gets the color unmixed: its own hue, a little short of
 * the contrast the share keeps.
 *
 * @param color - The color as written
 * @param mixes - Whether the browser has color-mix()
 * @returns The color as CSS
 */
export function ringColor(color: string, mixes = true): string {
  const word = CSS_WORDS[color.trim().toLowerCase()];
  const rgb = mixes && opaque(color) ? parseColor(word ?? color) : null;
  const share = rgb ? ringShare(rgb) : 100;
  return share === 100
    ? color
    : `color-mix(in srgb, ${color} ${share}%, var(--primary-text-color))`;
}

/**
 * The colors CSS names by the words Home Assistant also names a theme color by. Written bare, the
 * word is the CSS color, which a ring draws, not the theme's: `orange` is #ffa500, not #ff9800.
 */
const CSS_WORDS: Readonly<Record<string, string>> = {
  red: '#ff0000',
  pink: '#ffc0cb',
  purple: '#800080',
  indigo: '#4b0082',
  blue: '#0000ff',
  cyan: '#00ffff',
  teal: '#008080',
  green: '#008000',
  lime: '#00ff00',
  yellow: '#ffff00',
  orange: '#ffa500',
  brown: '#a52a2a',
  grey: '#808080',
  gray: '#808080',
};

/**
 * A palette entry as CSS: its theme color, as rings draw it ({@link ringColor}).
 *
 * @param index - The entry
 * @param mixes - Whether the browser has color-mix()
 * @returns The color
 */
function paletteColor(index: number, mixes: boolean): string {
  return ringColor(`var(--${PALETTE[index]}-color)`, mixes);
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
 * has, far enough from every calendar color, wrapping around. A palette entry is drawn as rings
 * draw it ({@link ringColor}); a list's own color is kept as written, its rings mixing it apart.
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
    index < 0 ? undefined : PALETTE[index],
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
  const shade = (index: number) => parseColor(THEME[PALETTE[index]]) as never;
  const nearest = (index: number) =>
    Math.min(Infinity, ...taken.map((rgb) => distance(rgb, shade(index))));
  // An entry a list's own color is had from the start: the theme color at its default, however it
  // is written, or a mix this palette writes, at any share: the share follows the contrast a ring
  // needs, and the mix a card once wrote stays the entry's. A color merely near one leaves it free.
  const bare = (color: string) => color.toLowerCase().replace(/\s+/g, '');
  const mixed = (color: string) =>
    /^color-mix\(insrgb,var\(--([a-z-]+)-color\)\d+(?:\.\d+)?%,var\(--primary-text-color\)\)$/.exec(
      bare(color),
    )?.[1];
  // A translucent color is not the opaque entry, whatever its channels.
  const same = (color: string, index: number) => {
    if (!opaque(color)) return false;
    const rgb = parseColor(color);
    const entry = parseColor(THEME[PALETTE[index]])!;
    return rgb
      ? rgb.every((channel, at) => channel === entry[at])
      : mixed(color) === PALETTE[index];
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
 * that calendar's events draw in, where it is the calendar's own. That is the accent the link
 * resolved (`config.ts` › `resolveLinks`), a `home-assistant` one read from this calendar's color in
 * Home Assistant's registry. The card's fallback for a calendar the registry holds no color for is
 * not handed over: the list then takes a palette color as any list does.
 *
 * `home-assistant` is spelled out rather than imported: `todos.js` imports nothing of the card
 * (`utils/entity-colors.ts` › `ENTITY_COLOR_SENTINEL` is the same word).
 *
 * @param linked - What the link resolved to, or undefined
 * @param registry - Each calendar's color in Home Assistant's registry, resolved for CSS
 * @returns The color, or undefined where the list takes a palette color
 */
export function linkedColor(
  linked: Pick<LinkedCalendar, 'entity' | 'accent_color'> | undefined,
  registry: ReadonlyMap<string, string> | undefined,
): string | undefined {
  if (linked === undefined) return undefined;
  const own = linked.accent_color;
  return own === FOLLOW_HOME_ASSISTANT ? registry?.get(linked.entity) : own;
}

/** The accent that follows Home Assistant's registry color. */
const FOLLOW_HOME_ASSISTANT = 'home-assistant';
