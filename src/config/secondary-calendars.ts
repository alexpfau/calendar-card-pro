/**
 * The calendars `secondary_calendar` takes, in the order the editor offers them. Imports nothing,
 * so the editor can offer them without bringing the card's `Intl` code into its bundle.
 */
export const SECONDARY_CALENDARS = [
  'hebrew',
  'islamic-umalqura',
  'islamic-civil',
  'persian',
  'chinese',
  'dangi',
] as const;

/** A calendar `secondary_calendar` takes. */
export type SecondaryCalendar = (typeof SECONDARY_CALENDARS)[number];

/**
 * The calendar a value of `secondary_calendar` names, or `null` for none. A value the option does
 * not take, a typo included, names none, so the card draws nothing rather than a second
 * Gregorian date.
 *
 * @param value - The option's value
 * @returns The calendar, or `null`
 */
export function secondaryCalendarNamed(value: unknown): SecondaryCalendar | null {
  return typeof value === 'string' && (SECONDARY_CALENDARS as readonly string[]).includes(value)
    ? (value as SecondaryCalendar)
    : null;
}
