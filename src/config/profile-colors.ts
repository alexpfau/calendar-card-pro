/**
 * Every profile has a color (backlog item 821, DESIGN A21 and A22). A profile that writes none
 * draws an Automatic one, chosen in profile order from its configuration alone, so the card, the
 * upgrade (`config/migrate.ts`) and the editor all reach the same answer:
 *
 * - A profile whose first calendar, or holding none its first list, writes a color takes it.
 * - On a card whose accent follows Home Assistant, a profile holding a calendar follows it too:
 *   each of its calendars draws its own registry color, as it did before profiles.
 * - Otherwise the first such profile takes the card's accent, Home Assistant's primary blue unless
 *   the card writes another, so a card of one calendar draws exactly as before; unless a profile
 *   writes that accent already.
 * - Every later one takes the swatch most distinct from every color already on the card
 *   ({@link mostDistinctSwatch}), the Automatic colors chosen before it included; a profile holding
 *   a calendar reads the calendars' colors alone, so adding a list never moves an event's color.
 *
 * DOM-free and Day.js-free: the card, the editor and `config/migrate.ts` import it.
 */

import { distance, parseColor } from '../todos/colors';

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

/**
 * The swatch Automatic picks (DESIGN A21): the one whose nearest color on the card is farthest
 * away, measured as Oklab ΔE, so the most distinct one. Colors it cannot read are left out; a tie
 * goes to the swatch the picker shows first.
 *
 * @param used - The colors on the card, as written
 * @returns A swatch's value, `var(--teal-color)`
 */
export function mostDistinctSwatch(used: ReadonlyArray<string>): string {
  const taken = used
    .map(parseColor)
    .filter((rgb): rgb is readonly [number, number, number] => rgb !== null);
  let best = '';
  let farthest = -1;
  for (const token of SWATCH_TOKENS) {
    if (AUTOMATIC_SKIPS.has(token)) continue;
    const own = parseColor(swatchValue(token));
    if (own === null) continue;
    const nearest = Math.min(Infinity, ...taken.map((rgb) => distance(rgb, own)));
    if (nearest > farthest) {
      farthest = nearest;
      best = token;
    }
  }
  return swatchValue(best);
}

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
 * head of this file). The colors written on the card are taken into account: the card's accent,
 * each profile's, and each calendar's and list's own, a list's only for a profile of lists.
 *
 * @param profiles - The profiles, in order
 * @param cardAccent - The card's `accent_color` as written
 * @returns Each colorless profile's color, by id
 */
export function automaticProfileColors(
  profiles: ReadonlyArray<ColorProfile>,
  cardAccent: unknown,
): Map<string, string> {
  const card = text(cardAccent) ?? DEFAULT_ACCENT_COLOR;
  const follows = card === FOLLOW_HOME_ASSISTANT;
  // A profile holding a calendar keeps clear of the calendars' colors alone, so a list, which
  // draws its to-dos and no event, never moves the color a calendar's events draw in.
  const calendars: string[] = [card];
  const lists: string[] = [];
  for (const profile of profiles) {
    const side = profile.calendars ? calendars : lists;
    if (profile.color !== undefined) side.push(profile.color);
    calendars.push(...profile.calendarColors);
    lists.push(...profile.listColors);
  }
  const out = new Map<string, string>();
  const given: string[] = [];
  // The card's accent goes to one profile alone: none, where a profile writes it already.
  let first = !follows && !profiles.some((profile) => profile.color === card);
  for (const profile of profiles) {
    if (profile.color !== undefined) continue;
    let color: string;
    if (profile.first !== undefined) color = profile.first;
    else if (follows && profile.calendars) color = FOLLOW_HOME_ASSISTANT;
    else if (first) {
      color = card;
      first = false;
    } else {
      color = mostDistinctSwatch(
        profile.calendars ? [...calendars, ...given] : [...calendars, ...lists, ...given],
      );
    }
    out.set(profile.id, color);
    given.push(color);
  }
  return out;
}
