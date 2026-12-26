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

/** The width of a day. */
const dayWidth = ({ width, scale }: Look): number => (width - NAMES * scale) / 31;

/**
 * Whether the icon of what repeats needs a line under the weekday.
 *
 * @param look - What the days are drawn in
 * @returns Whether a day has no room for it beside the weekday
 */
export const wantsIconLine = (look: Look): boolean => dayWidth(look) < DAY_FOR_ICON * look.scale;

/** What came of it. */
export interface PlannerFit {
  readonly sizes: PlaceSizes;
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
  const day = dayWidth(look);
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
    weekdays,
    style: `--year-scale:${scale};--year-weekday-size:${size.text}px;--year-date-size:${dateSize.toFixed(1)}px`,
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
