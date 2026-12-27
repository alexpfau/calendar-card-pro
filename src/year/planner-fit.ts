/**
 * How a Planner's days are written in the room they have: how large the dates and weekdays are and in
 * how many letters, and where the icon of what repeats stands.
 */

import type { PlannerHeights } from './heights';
import type { YearLooks } from './looks';
import { type Look, widthsIn } from './measure';
import type { IconsAt, PlaceSizes, PlaceWords } from './place';
import { fittingForm } from './weekdays';
import type { CalendarEventData } from '../config/types';
import { getTranslations } from '../translations/localize';
import { type WeekdayForm, weekdayForms } from '../utils/weekday-forms';

/** The month names' column, at the card's own text size. */
const NAMES = 52;

/** What a month has beside its days, for what is drawn around one. */
const ROOM = 6;

/** The room a date and a weekday keep on each side. */
const SIDES = 4;

/** The dates' largest size, and their smallest at any. */
const DATE_SIZE = { most: 13, least: 11 } as const;

/** From which width of a day the icon of what repeats stands beside its weekday, at any size. */
const DAY_FOR_ICON = 34;

/** The same with the weekday in fewer letters, where no line is left under it. */
const DAY_FOR_LETTER = 22;

/** That icon's size. */
const ICON = 12;

/** The least a day takes where all 31 are in view, at any size of the text. */
const DAY_LEAST = 15.5;

/** The same over the text's size: in less, two letters beside one another touch. */
const DAY_FOR_TEXT = 10.3;

/** What a day takes where they aren't all in view. */
const DAY_SCROLLED = 20;

/** The width of a day, and whether the card has less than 31 of them take. */
const daysOf = ({ width, scale }: Look): { readonly day: number; readonly sideways: boolean } => {
  const day = (width - NAMES * scale) / 31;
  const sideways = day < Math.max(DAY_LEAST, DAY_FOR_TEXT * scale);
  return { day: sideways ? DAY_SCROLLED * scale : day, sideways };
};

/**
 * Whether the icon of what repeats needs a line under the weekday.
 *
 * @param look - What the days are drawn in
 * @returns Whether a day has no room for it beside the weekday
 */
export const wantsIconLine = (look: Look): boolean => daysOf(look).day < DAY_FOR_ICON * look.scale;

/** What days that scroll sideways are measured by, in pixels. */
export interface Across {
  readonly day: number;
  /** The room after the 31st, which the days before it pass through (`styles.ts`). */
  readonly room: number;
}

/** What came of it. */
export interface PlannerFit {
  readonly sizes: PlaceSizes;
  /** Where the days scroll sideways, for want of room for 31 of them. */
  readonly sideways: Across | undefined;
  readonly weekdays: WeekdayForm;
  /** What `styles.ts` sizes its text by. */
  readonly style: string;
  /** What its events are measured with. */
  readonly words: (looks: YearLooks) => PlaceWords;
  /** What decides those measures besides the events. */
  readonly by: ReadonlyArray<unknown>;
}

/**
 * Works it out.
 *
 * @param look - What the days are drawn in
 * @param heights - How tall the months are
 * @param repeats - Whether anything in them repeats
 * @param language - The card's language
 * @param more - What a pill says of so many events
 * @returns It
 */
export function fitPlanner(
  look: Look,
  { size }: PlannerHeights,
  repeats: boolean,
  language: string,
  more: (count: number) => string,
): PlannerFit {
  const { scale, family } = look;
  const { daysOfWeek, separator } = getTranslations(language);
  const { day, sideways } = daysOf(look);
  const beside = !wantsIconLine(look);
  const icons: IconsAt =
    beside || !repeats
      ? 'beside'
      : size.icons > 0
        ? 'below'
        : day >= DAY_FOR_LETTER * scale
          ? 'beside'
          : 'line';
  const figures = widthsIn(family, 100)('00') / 100;
  const dateSize = Math.max(
    DATE_SIZE.least,
    Math.min(DATE_SIZE.most * scale, (day - SIDES) / figures),
  );
  const taken = !beside && repeats && icons === 'beside' ? ICON * scale : 0;
  const weekdayWidth = widthsIn(family, size.text);
  const weekdays = fittingForm(
    weekdayForms(daysOfWeek, language),
    // Beside an icon in a narrow day only the margins are left.
    taken > 0 ? day - taken - 2 : day - SIDES,
    day - taken - 1,
    weekdayWidth,
  );
  const widths = weekdays.names.map(weekdayWidth);
  // Nothing round is wider than its day, whatever the text's size: what stands on touching days
  // stays apart.
  const within = (px: number, less = 1) => Math.max(1, Math.min(px, Math.floor(day - less)));
  const sizes: PlaceSizes = {
    day,
    scale,
    face: within(size.face),
    barFace: within(size.barFace, 3),
    icon: within(ICON * scale),
    icons,
  };
  return {
    sizes,
    sideways: sideways ? { day, room: ROOM * scale } : undefined,
    weekdays,
    style:
      `--year-scale:${scale};--year-weekday-size:${size.text}px;--year-date-size:${dateSize.toFixed(1)}px` +
      (sideways ? `;--year-days:${31 * day}px` : ''),
    words: (looks) => ({
      title: widthsIn(family, size.text, 500),
      name: widthsIn(family, size.text),
      weekday: (weekday) => widths[weekday],
      faces: (event: CalendarEventData) => looks.of(event).faces.length,
      more,
      list: (titles) => titles.join(separator),
    }),
    by: [family, more(0), separator, ...widths, ...Object.values(size), ...Object.values(sizes)],
  };
}
