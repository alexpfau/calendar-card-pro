/**
 * Has Grid start with the next day once today is over, where its author says when that is
 * (`time_grid → next_day_at`): for the days it opens with, midnight comes earlier.
 *
 * Only what works out those days asks here (`PagesController.homeWindowStart` and what goes by it),
 * and is handed a moment of tomorrow instead of now. Everything else goes by the clock: the mark of
 * today, the now line, the other layouts. So nothing is left for midnight to
 * change but the mark.
 *
 * A Grid on screen by then waits until nobody has touched the card for a minute and nothing is open
 * above it, at most until midnight, so no day changes under a finger. One drawn first after it, as on a
 * page loaded late or back from another layout, starts with the next day at once.
 */

import type * as Types from '../config/types';
import { gridNextDayMinute } from '../config/view';
import { nextNoon } from '../utils/dates';
import { NEXT_DAY_AT } from '../utils/grid-hours';
import * as Helpers from '../utils/helpers';
import * as Zone from '../utils/zone';

/** What it asks of the card. */
export interface NextDayHost {
  nextDayConfig(): Types.Config;
  /** The layout on screen, or behind a day opened over it. */
  nextDayLayout(): Types.EffectiveView;
  nextDayOnPage(): boolean;
  nextDayRedraw(): void;
  /** How long until it is worth asking again whether somebody is there, or 0 where nobody is. */
  nextDayQuietIn(): number;
}

/**
 * Whether a card may go on to the next day before midnight in any of Grid's modes, so that it hears of
 * somebody at it from the start, whichever mode a viewer picks later.
 *
 * @param written - `time_grid` as its author wrote it
 * @returns True where a line of it says so
 */
export function mayStepEarly(written: unknown): boolean {
  const grid = Helpers.isConfigBlock(written) ? (written as Record<string, unknown>) : {};
  return [grid, grid.day, grid.days].some(
    (block) =>
      Helpers.isConfigBlock(block) &&
      'next_day_at' in block &&
      block.next_day_at !== NEXT_DAY_AT.midnight,
  );
}

/** One card's step to the next day. */
export class NextDayController {
  constructor(private readonly _host: NextDayHost) {}

  private _timer?: ReturnType<typeof setTimeout>;

  /** The step Grid was drawn before, and the one it has taken, each by its moment. */
  private _ahead: number | null = null;
  private _taken: number | null = null;

  /**
   * When Grid starts with the next day, on a moment's day by the clock the card shows.
   *
   * @param now - The moment
   * @param config - Grid as it is drawn, or would be in another mode
   * @returns The first moment the clock shows that time, or null for midnight
   */
  private _turn(now: Date, config = this._host.nextDayConfig()): Date | null {
    const minute = gridNextDayMinute(config);
    return minute === null
      ? null
      : Zone.at(Zone.year(now), Zone.month(now), Zone.date(now), 0, minute);
  }

  /**
   * Whether the layout on screen is Grid, and starts with the next day already. It says one thing
   * throughout a draw: a step that waits is taken between two of them (`_step`).
   *
   * @param now - The current moment
   * @returns True where it does
   */
  startsNextDay(now: Date): boolean {
    if (this._host.nextDayLayout() !== 'grid') return false;
    const turn = this._turn(now);
    if (turn === null) return false;
    const step = turn.getTime();
    if (now < turn) this._ahead = step;
    else if (this._ahead !== step) this._taken = step;
    return this._taken === step;
  }

  /**
   * The moment the days the card opens with are worked out at.
   *
   * @param now - The current moment
   * @returns It, or one of tomorrow
   */
  momentForDays(now: Date): Date {
    return this.startsNextDay(now) ? nextNoon(now) : now;
  }

  /**
   * The same for a mode of Grid's that is not on screen, whose hours may end at another time, as it
   * would open now. Asking changes nothing for the one that is.
   *
   * @param now - The current moment
   * @param config - Grid as that mode draws it
   * @returns The moment, or one of tomorrow
   */
  momentInMode(now: Date, config: Types.Config): Date {
    const turn = this._turn(now, config);
    if (turn === null || now < turn) return now;
    // The step this card waits with is the other mode's as well.
    const waits = this._ahead === turn.getTime() && this._taken !== this._ahead;
    return waits ? now : nextNoon(now);
  }

  /**
   * Has Grid take its step when it is due. After every update, with the delay measured then, like the
   * card's other timers: one the browser held back while the machine slept runs late, and the draw on
   * waking takes the step by then.
   */
  watchNextDay(): void {
    this.leaveNextDay();
    if (!this._host.nextDayOnPage()) return;
    if (this._host.nextDayLayout() !== 'grid') {
      this._ahead = null;
      return;
    }
    const now = new Date();
    const turn = this._turn(now);
    // Drawn before a step in another mode, it has not been on screen since.
    if (this._ahead !== turn?.getTime()) this._ahead = null;
    if (turn === null) return;
    if (now < turn) this._stepIn(turn.getTime() - now.getTime());
    else if (this._taken !== turn.getTime()) this._step(turn);
  }

  private _stepIn(ms: number): void {
    // Back through the watch, since the day may be another by then.
    this._timer = setTimeout(() => this.watchNextDay(), ms);
  }

  private _step(turn: Date): void {
    const wait = this._host.nextDayQuietIn();
    if (wait > 0) return this._stepIn(wait);
    this._taken = turn.getTime();
    this._host.nextDayRedraw();
  }

  /** Ends the wait for it, as the card leaves the page. */
  leaveNextDay(): void {
    clearTimeout(this._timer);
    this._timer = undefined;
  }
}
