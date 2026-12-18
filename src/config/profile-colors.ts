/**
 * Every profile has a color (backlog item 821, DESIGN A21 and A22). A profile that writes none
 * draws an Automatic one, chosen in profile order from its configuration alone, so the card, the
 * upgrade (`config/migrate.ts`) and the editor all reach the same answer:
 *
 * - A profile whose first calendar, or holding none its first list, writes a color takes it.
 * - On a card whose accent follows Home Assistant, a profile holding a calendar follows it too:
 *   each of its calendars draws its own registry color, as it did before profiles.
 * - Otherwise the first such profile holding a calendar takes the card's accent, Home Assistant's
 *   primary blue unless the card writes another, so a card of one calendar draws exactly as
 *   before; unless a profile holding a calendar writes that accent already.
 * - Every other one takes the swatch most distinct from the colors already on the card
 *   ({@link mostDistinctSwatch}), the Automatic colors chosen before it included. Profiles holding
 *   a calendar choose first, in order, reading the calendars' colors alone and leaving the lists'
 *   palette to the lists, so a list never moves an event's color and no calendar lands on a
 *   list's palette color; profiles of lists alone then choose, clear of every color.
 *
 * DOM-free and Day.js-free: the card, the editor and `config/migrate.ts` import it.
 */

import { PALETTE, distance, parseColor } from '../todos/colors';

/** The card's accent while it writes none: Home Assistant's primary color. */
export const DEFAULT_ACCENT_COLOR = 'var(--primary-color, #03a9f4)';

/** The accent that follows Home Assistant's registry color (`utils/entity-colors.ts`). */
const FOLLOW_HOME_ASSISTANT = 'home-assistant';

/**
 * The 19 hues of Home Assistant's color picker the editor offers as swatches (D13), in its order:
 * every theme color token that is a hue, without `light-grey` and `dark-grey`. A swatch writes
 * `var(--<token>-color)`, which follows the theme.
 */
export const SWATCH_TOKENS: ReadonlyArray<string> = [
  'red',
  'pink',
  'purple',
  'deep-purple',
  'indigo',
  'blue',
  'light-blue',
  'cyan',
  'teal',
  'green',
  'light-green',
  'lime',
  'yellow',
  'amber',
  'orange',
  'deep-orange',
  'brown',
  'grey',
  'blue-grey',
];

/**
 * What a swatch writes.
 *
 * @param token - One of `SWATCH_TOKENS`
 * @returns The CSS value
 */
export function swatchValue(token: string): string {
  return `var(--${token}-color)`;
}

/**
 * Swatches Automatic never picks: the two grays, which read as no color, and the three palest,
 * which wash out on a light card.
 */
const AUTOMATIC_SKIPS: ReadonlySet<string> = new Set([
  'grey',
  'blue-grey',
  'yellow',
  'lime',
  'amber',
]);

/** How near a color counts as one already on the card, in Oklab ΔE. */
const TAKEN = 0.02;

/**
 * The swatch Automatic picks (DESIGN A21): the one whose nearest color on the card is farthest
 * away, measured as Oklab ΔE, so the most distinct one. Colors it cannot read are left out; a tie
 * goes to the swatch the picker shows first.
 *
 * @param used - The colors on the card, as written
 * @param avoid - Swatches it does not pick, by token, while another is still free
 * @returns A swatch's value, `var(--teal-color)`
 */
export function mostDistinctSwatch(
  used: ReadonlyArray<string>,
  avoid: ReadonlySet<string> = new Set(),
): string {
  const taken = used
    .map(parseColor)
    .filter((rgb): rgb is readonly [number, number, number] => rgb !== null);
  let best = '';
  let farthest = -1;
  for (const token of SWATCH_TOKENS) {
    if (AUTOMATIC_SKIPS.has(token) || avoid.has(token)) continue;
    const own = parseColor(swatchValue(token));
    if (own === null) continue;
    const nearest = Math.min(Infinity, ...taken.map((rgb) => distance(rgb, own)));
    if (nearest > farthest) {
      farthest = nearest;
      best = token;
    }
  }
  // Every swatch it may pick is on the card already: one of those it was told to leave is better.
  if (farthest < TAKEN && avoid.size > 0) return mostDistinctSwatch(used);
  return swatchValue(best);
}

/**
 * The swatches a profile holding a calendar never takes from Automatic: the to-do lists' palette
 * (`todos/colors.ts`), which an older card's lists drew in and keep as their own. A calendar's
 * color is chosen without reading the lists, so a list never moves an event's color, and this
 * keeps it from landing on a list's.
 */
const LIST_PALETTE: ReadonlySet<string> = new Set(PALETTE);

/** Non-empty text, trimmed, or `undefined`. */
const text = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value.trim() : undefined;

/** One profile as the Automatic colors read it. */
export interface ColorProfile {
  readonly id: string;
  /** Its color as written, if any. */
  readonly color?: string;
  /** Whether it holds a calendar. */
  readonly calendars: boolean;
  /** The colors its calendars write of their own. */
  readonly calendarColors: ReadonlyArray<string>;
  /** The colors its lists write of their own. */
  readonly listColors: ReadonlyArray<string>;
  /** Its first calendar's own color, else, holding no calendar, its first list's. */
  readonly first?: string;
}

/**
 * The Automatic color of every profile that writes none, by id, in profile order (the rules at the
 * head of this file). Every color written on the card is taken into account: the card's accent,
 * each profile's, and each calendar's and list's own.
 *
 * @param profiles - The profiles, in order
 * @param cardAccent - The card's `accent_color` as written
 * @param shared - The color the card draws a merged duplicate in (`duplicate_accent_color`), which
 *   a calendar keeps clear of too
 * @returns Each colorless profile's color, by id
 */
export function automaticProfileColors(
  profiles: ReadonlyArray<ColorProfile>,
  cardAccent: unknown,
  shared?: unknown,
): Map<string, string> {
  const card = text(cardAccent) ?? DEFAULT_ACCENT_COLOR;
  const follows = card === FOLLOW_HOME_ASSISTANT;
  // A profile holding a calendar reads the calendars' colors alone, so a list, which draws no
  // event, never moves the color an event draws in; a profile of lists reads every color.
  const calendars: string[] = [card, ...(text(shared) === undefined ? [] : [text(shared)!])];
  const lists: string[] = [];
  for (const profile of profiles) {
    if (profile.color !== undefined) (profile.calendars ? calendars : lists).push(profile.color);
    calendars.push(...profile.calendarColors);
    lists.push(...profile.listColors);
  }
  const found = new Map<string, string>();
  // The card's accent goes to one profile holding a calendar alone: none, where one writes it.
  let first = !follows && !profiles.some((profile) => profile.calendars && profile.color === card);
  // Profiles holding a calendar choose first, in order, then the rest, which keep clear of them.
  const order = [
    ...profiles.filter((profile) => profile.calendars),
    ...profiles.filter((profile) => !profile.calendars),
  ];
  for (const profile of order) {
    if (profile.color !== undefined) continue;
    let color: string;
    if (profile.first !== undefined) color = profile.first;
    else if (follows && profile.calendars) color = FOLLOW_HOME_ASSISTANT;
    else if (first && profile.calendars) {
      color = card;
      first = false;
    } else if (profile.calendars) color = mostDistinctSwatch(calendars, LIST_PALETTE);
    else color = mostDistinctSwatch([...calendars, ...lists]);
    found.set(profile.id, color);
    (profile.calendars ? calendars : lists).push(color);
  }
  // In profile order, as every reader expects a map's entries.
  return new Map(
    profiles.flatMap((profile) =>
      found.has(profile.id) ? [[profile.id, found.get(profile.id)!] as const] : [],
    ),
  );
}
