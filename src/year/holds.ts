/**
 * What the list of each day holds, which a day is named with and a mark is pressed by: everything
 * on it, appointments and dated to-dos included, as the Day Panel lists it. Counted a month at a time
 * once the year is on screen, since a year of it takes longer than a frame and nothing drawn waits
 * for it.
 */

import type { DayHolds } from './grid-parts';
import type { YearMonth } from './months';
import type { CalendarEventData } from '../config/types';
import * as Zone from '../utils/zone';

/** Counts a run of days as their lists would. */
export type CountDays = (
  events: ReadonlyArray<CalendarEventData>,
  start: Date,
  days: number,
) => DayHolds[];

const same = (a: ReadonlyArray<unknown>, b: ReadonlyArray<unknown>) =>
  a.length === b.length && a.every((each, at) => each === b[at]);

const windowOf = ([{ year, month }]: ReadonlyArray<YearMonth>) => [Zone.key(), year, month];

export class YearHolds {
  /** @param _counted - Hears that every month is counted */
  constructor(
    private readonly _count: CountDays,
    private readonly _counted: () => void,
  ) {}

  private _from: ReadonlyArray<unknown> = [];
  private _all: DayHolds[][] | undefined;
  private _timer: ReturnType<typeof setTimeout> | undefined;

  /**
   * What was counted of a year, month by month, a day after the other, as long as it was counted from
   * these very things. It holds titles, so what was counted before a calendar was hidden, made private
   * or renamed is never given out again.
   *
   * @param months - The year's months
   * @param events - Everything on it that this viewer sees
   * @param by - What else the lists go by
   * @returns It, or undefined until it is counted
   */
  of(
    months: ReadonlyArray<YearMonth>,
    events: ReadonlyArray<CalendarEventData>,
    by: ReadonlyArray<unknown>,
  ): ReadonlyArray<ReadonlyArray<DayHolds>> | undefined {
    return same([...windowOf(months), ...by, ...events], this._from) ? this._all : undefined;
  }

  /**
   * Counts a year, unless it was counted from the same things.
   *
   * @param months - Its months
   * @param events - Everything on it that this viewer sees
   * @param by - What else the lists go by
   */
  read(
    months: ReadonlyArray<YearMonth>,
    events: ReadonlyArray<CalendarEventData>,
    by: ReadonlyArray<unknown>,
  ): void {
    const from = [...windowOf(months), ...by, ...events];
    if (same(from, this._from)) return;
    this._from = from;
    this._all = undefined;
    clearTimeout(this._timer);
    const counted: DayHolds[][] = [];
    const next = () => {
      const at = months[counted.length];
      counted.push(this._count(events, Zone.at(at.year, at.month, 1), at.days));
      if (counted.length < months.length) {
        this._timer = setTimeout(next);
        return;
      }
      this._timer = undefined;
      this._all = counted;
      this._counted();
    };
    this._timer = setTimeout(next);
  }

  /** Lets go of it, as the year goes from memory or from the screen. */
  forget(): void {
    clearTimeout(this._timer);
    this._timer = undefined;
    this._from = [];
    this._all = undefined;
  }
}
