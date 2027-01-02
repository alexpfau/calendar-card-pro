/**
 * Grid's part of the card element: how much of each block's text its height and width let show, the
 * scale overlapping blocks are layered at, the width of its "+N" strip, and the clock that moves its
 * now line. What a grid draws is `grid.ts`'s; drawing and moving events in it is the card's.
 */

import type { PropertyValues } from 'lit';

import * as Activation from './activation';
import * as GridRender from './grid';
import type { OverlapMeasures } from './grid-overlaps';
import * as TextScale from './text-scale';
import * as Constants from '../config/constants';
import * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { markUntimed } from '../utils/carried-time';
import * as EventUtils from '../utils/events';
import * as FormatUtils from '../utils/format';
import * as CascadeThreshold from '../utils/grid-cascade-threshold';
import {
  GRID_DETAIL_ROWS,
  fittedGridDetailLines,
  gridContentOverflows,
  resolveLineHeightPx,
} from '../utils/grid-detail-fit';
import * as OverflowStrip from '../utils/grid-overflow-strip';
import * as GridTimeFit from '../utils/grid-time-fit';
import * as GridTitleFit from '../utils/grid-title-fit';
import * as GridWeatherFit from '../utils/grid-weather-fit';
import * as Logger from '../utils/logger';
import { isAnew, measureSoon, watchSizes } from '../utils/rests';
import { TitleMotionController } from '../utils/title-motion-controller';
import { isScrollPauseOnlyMutation, observeTypographyAncestors } from '../utils/typography-watch';

/**
 * Whether a mutation outside every timed block added or removed an element.
 *
 * Blocks, banners and whole day columns arrive and leave this way whenever a render changes
 * what the grid draws, and nothing else announces it. A once-a-minute repaint can end an event
 * under `show_past_events: false`, expire a banner, repack lanes or drop a sparse day, and the
 * resize observer keyed to existing blocks cannot see a block that did not exist when it was
 * attached. Text and comment nodes are ignored, and so is the cascade-threshold probe, which
 * the reaction to this very signal inserts, and so is the new event the card is adding, which
 * comes and goes with a press and is fitted on its own (`GridEditsController._fitNewBlocks`).
 *
 * @param record - A record from the grid disclosure observer, already known to lie outside
 *   every timed block
 * @returns Whether the grid's element structure changed
 */
function changesGridStructure(record: MutationRecord): boolean {
  if (record.type !== 'childList') return false;
  const target = record.target instanceof Element ? record.target : record.target.parentElement;
  if (target?.closest(`.${GridRender.NEW_EVENT_HOST_CLASS}`)) return false;
  return [...Array.from(record.addedNodes), ...Array.from(record.removedNodes)].some(
    (node) =>
      node instanceof Element &&
      !node.classList.contains(CascadeThreshold.SCALE_PROBE_CLASS) &&
      !node.classList.contains(GridRender.NEW_EVENT_HOST_CLASS),
  );
}

/** What the grid asks of the card. */
export interface GridHost {
  bareUpdateRequests(): number;
  bareUpdateRequestsSeen(): number;
  config(): Types.Config;
  /** Whether a day opened inside the card is drawn, a grid of its own over the layout's. */
  drawsDay(): boolean;
  /** Before events are fitted to their blocks, and once they are. */
  fitting(blocks: ReadonlyArray<HTMLElement>): void;
  fitted(): void;
  effectiveConfig(): Types.Config;
  effectiveView(): Types.EffectiveView;
  /** The card itself. */
  element(): HTMLElement;
  hass(): Types.Hass | undefined;
  isConnected(): boolean;
  /** How long until it is worth asking again whether somebody is at the card, or 0 where nobody is. */
  quietIn(): number;
  measureTitleScroll(titles?: Iterable<HTMLElement>): void;
  renderRoot(): HTMLElement | DocumentFragment;
  repaintInPlace(): void;
  requestUpdate(): void;
  scheduleGridScaleSync(): void;
  titleMotion(): TitleMotionController | null;
  updateEvents(mode: 'cache'): void;
  visibilityChanged(): boolean;
}

/** What one layout says of a grid's sizes. */
interface GridScales {
  readonly cascade: CascadeThreshold.CascadeScale | null;
  readonly overlap: OverflowStrip.OverlapScale | null;
}

/** What was measured of a grid, which its next measurement is held against. */
interface GridMeasures {
  thresholds: CascadeThreshold.CascadeThresholds;
  readonly overlaps: OverlapMeasures;
}

const unmeasured = (): GridMeasures => ({
  thresholds: new Map([[1, CascadeThreshold.CASCADE_THRESHOLD_FLOOR_MIN]]),
  overlaps: { scale: null, shares: false },
});

/**
 * One card's grid. The card makes it once and tells it when it has rendered (`updated`), when its
 * width was measured and when it leaves the page, in the order it always did; it asks for a render of
 * its own where a measurement came out differently.
 */
export class GridController {
  constructor(private readonly _host: GridHost) {}

  /** The layout's own grid's, and an opened day's, whose hours are drawn at another height. */
  private _ofLayout = unmeasured();
  private _ofDay = unmeasured();

  /**
   * Those of the grid drawn. Each is held against its own last ones, so that a day opened and left
   * again finds the layout's events where they were.
   */
  private get _measures(): GridMeasures {
    return this._host.drawsDay() ? this._ofDay : this._ofLayout;
  }

  /**
   * Minutes a later event must start below an earlier one for the grid's cascade to draw
   * it on top, for the scale this card is drawn at, by the `text_scale` of the event drawn
   * over. The floor until a render has been measured; see `_syncCascadeThreshold`.
   */
  get cascadeThresholds(): CascadeThreshold.CascadeThresholds {
    return this._measures.thresholds;
  }

  /** What this grid's overlapping events are laid out by; see `_syncOverflowStrip`. */
  get overlaps(): OverlapMeasures {
    return this._measures.overlaps;
  }

  gridDisclosureObserver: ResizeObserver | null = null;
  gridDisclosureRaf: (() => void) | null = null;
  gridDisclosureReleaseRaf: number | null = null;
  gridDisclosureTargets = new Map<Element, HTMLElement>();
  gridDisclosureDirty = new Set<HTMLElement>();

  /** The blocks a press or the add form draws, watched beside the grid's own (`fitDrawnBlocks`). */
  private _drawnBlocks = new Set<HTMLElement>();
  gridDisclosureMutations: MutationObserver | null = null;
  private _gridDisclosureAssetsCleanup: (() => void) | null = null;

  /**
   * Last size delivered for each disclosure target.
   *
   * Apply temporarily changes layout while suppression is armed. An unchanged notification
   * is therefore self-generated and safe to ignore, but a real resize during those two
   * frames must still schedule another fit pass or the old withdrawal becomes permanent.
   */
  private _gridDisclosureObservedSizes = new WeakMap<Element, { width: number; height: number }>();

  /**
   * When true, unchanged ResizeObserver callbacks for grid disclosure are ignored.
   *
   * `applyGridDisclosureSafety` always restores then may re-hide detail rows, which
   * reflows observed title/block nodes and would otherwise re-schedule apply from its
   * own layout. A notification carrying a genuinely new target size still gets through,
   * because ResizeObserver will not repeat it after suppression clears. Generation bumps
   * invalidate pending double-rAF clears after stop or a newer apply.
   */
  private _gridDisclosureSuppressRo = false;
  private _gridDisclosureSuppressGeneration = 0;

  /**
   * Cancels `document.fonts` work armed while grid disclosure is active.
   *
   * Drops the `loadingdone` listener and marks the `fonts.ready` callback inactive so a
   * late promise resolve cannot schedule disclosure after stop.
   */
  private _gridDisclosureFontsCleanup: (() => void) | null = null;

  /**
   * Repaint timer for the grid's now line, and the local day it last painted.
   *
   * Only ever running in grid view. The line is the only thing on the card that goes
   * stale purely with the passage of time — everything else changes when `hass` does.
   */
  nowLineTimerId: number | null = null;
  nowLineDayKey: string | null = null;

  /**
   * The moment the all-day band is laid out for, on a card whose calendars retire all-day events
   * during the day: what was over by then folds (`foldsAt` in `grid.ts`). Undefined on any other.
   */
  bandAt?: number;

  /** How long until a band that waits to fold is worth asking about again, or null for none. */
  bandWait: number | null = null;

  /**
   * Decides the moment the all-day band is laid out for, once per draw: now, but the last one still
   * while something came to be over since and somebody is at the card, since the band then gets
   * lower and the hours move. That is Grid's evening switch's own rule (`NextDayController`): nobody
   * has touched the card for a minute, and nothing is open above it. A Grid drawn first after such a
   * moment folds at once. What is over is dimmed either way.
   *
   * @param events - Gives the events drawn, asked only on a card that needs them
   * @returns Epoch milliseconds, or undefined
   */
  decideBand(events: () => ReadonlyArray<Types.CalendarEventData>): number | undefined {
    this.bandWait = null;
    const config = this._host.config();
    if (!EventUtils.retiresAllDay(config)) return (this.bandAt = undefined);
    const now = Date.now();
    if (this.bandAt !== undefined) {
      const allDay = events().filter(({ start }) => !start.dateTime);
      const next = EventUtils.nextEventBoundary(allDay, this.bandAt, config);
      const wait = next !== null && next <= now ? this._host.quietIn() : 0;
      if (wait > 0) {
        this.bandWait = wait;
        return this.bandAt;
      }
    }
    return (this.bandAt = now);
  }

  /** Forgets that moment where Grid is no longer drawn, so that it folds at once as it comes back. */
  leaveBand(): void {
    if (this._host.effectiveView() === 'grid') return;
    this.bandAt = undefined;
    this.bandWait = null;
  }

  /**
   * Whether the card is currently drawing a now line that needs repainting.
   *
   * Both halves matter. Outside grid view there is no line, and with `show_now_line`
   * off there is none either — starting a timer for either case would make every list
   * card pay a repaint a minute for something it cannot display.
   */
  get wantsNowLine(): boolean {
    return (
      this._host.effectiveView() === 'grid' &&
      ViewConfig.resolveTimeGridOption(this._host.config(), 'show_now_line')
    );
  }

  /**
   * Starts or stops the now-line repaint to match what the card is currently rendering.
   *
   * Called from `updated()` rather than `connectedCallback`, because the view can change
   * after connection — a width fallback or an edit to `view` both flip it — and a timer
   * acquired once at connection would either never start or never stop.
   *
   * 🚨 The `isConnected` guard matches `_syncEntityColors`: Lit can still run `updated()`
   * after `disconnectedCallback` stopped the interval, and re-arming here would leave a
   * detached card ticking `requestUpdate` / `updateEvents` with nothing to tear it down
   * again until the element is reattached.
   */
  syncNowLineTimer(): void {
    if (!this._host.isConnected() || !this.wantsNowLine || document.visibilityState === 'hidden') {
      this.stopNowLineTimer();
      return;
    }

    if (this.nowLineTimerId !== null) {
      return;
    }

    // Repaint as each minute begins. The pill on the axis reads the time, so a repaint at some
    // point in the minute would show the last minute for up to a minute more, where a line a
    // pixel short of its place showed nothing anyone could read. Armed again from the clock each
    // time rather than repeated, so a tab the browser throttled catches up at once rather than
    // drifting, and skips the minutes it slept through.
    const minute = Constants.TIMING.NOW_LINE_INTERVAL;
    this.nowLineTimerId = window.setTimeout(
      () => {
        this.nowLineTimerId = null;
        this.tickNowLine();
        this.syncNowLineTimer();
      },
      minute - (Date.now() % minute),
    );

    // Keep the key across stops so a hidden or disconnected card can detect that midnight
    // passed before the timer was reacquired. The midnight timer runs in a hidden tab, and
    // records the day it loaded for (`_claimRollover`); otherwise this loads through the
    // cache, as the tick does (`tickNowLine`).
    const dayKey = FormatUtils.getLocalDateKey(new Date());
    if (this.nowLineDayKey !== null && dayKey !== this.nowLineDayKey) {
      this.nowLineDayKey = dayKey;
      Logger.debug('Local day rolled over while the now-line timer was stopped, refreshing events');
      this._host.updateEvents('cache');
      return;
    }

    this.nowLineDayKey = dayKey;
  }

  stopNowLineTimer(): void {
    if (this.nowLineTimerId !== null) {
      clearTimeout(this.nowLineTimerId);
      this.nowLineTimerId = null;
    }
  }

  /**
   * Repaints the now line, and the whole card when the local day has rolled over.
   *
   * The rollover check is why this is not simply `requestUpdate()`. At midnight every
   * day header is wrong, "today" has moved to a different column and the events on
   * screen are a day out of date — a repaint would move the line to the top of a column
   * that is no longer today. Loading again is the only thing that fixes that. A grid whose window
   * moves at midnight, by shedding columns or by following today, has a midnight timer of its own,
   * which may have loaded the new day already and recorded it, so the line sees no rollover then
   * (`_claimRollover`). The load goes through the cache, as the timer's does, so it
   * fetches only where nothing fresh is stored for the new window: another card on the same
   * calendars may have fetched it a moment before.
   */
  tickNowLine(): void {
    const dayKey = FormatUtils.getLocalDateKey(new Date());

    if (this.nowLineDayKey !== null && dayKey !== this.nowLineDayKey) {
      this.nowLineDayKey = dayKey;
      Logger.debug('Local day rolled over, refreshing events');
      this._host.updateEvents('cache');
      return;
    }

    this.nowLineDayKey = dayKey;
    this._host.repaintInPlace();
  }

  /**
   * Reads the sizes the grid is drawn at, for its cascade and for its strip, with one layout: each
   * has the browser lay the page out for the boxes it puts into it. Read again after every draw,
   * since a theme's or a dashboard's styles change them without telling the card.
   */
  syncScales(): void {
    if (!this._host.isConnected() || this._host.effectiveView() !== 'grid') return;
    const cascades =
      ViewConfig.resolveTimeGridOption(this._host.effectiveConfig(), 'overlap_layout') ===
      'cascade';
    const scales = this._scale(cascades);
    if (cascades) this._syncCascadeThreshold(scales.cascade);
    this._syncOverflowStrip(scales.overlap);
  }

  /**
   * Holds the scale the grid is drawn at against the last and re-renders once if it moved the
   * cascade's threshold.
   *
   * Stable by construction: the inputs are the time body's height, the event font size and
   * a block's vertical chrome, and none of them depends on how events are laid out, so the
   * render this triggers measures the same scale and stops. Raising takes effect at once;
   * lowering waits out a little hysteresis, so a resize across a step boundary cannot flip
   * the layout back and forth. See `grid-cascade-threshold.ts`.
   *
   * @param scale - The scale as measured
   */
  private _syncCascadeThreshold(scale: CascadeThreshold.CascadeScale | null): void {
    const band = ViewConfig.gridHours(this._host.effectiveConfig()).drawn;
    const previous = this.cascadeThresholds;
    const next = CascadeThreshold.cascadeThresholdsMin(
      scale,
      band.endMin - band.startMin,
      TextScale.textScalesIn(this._host.effectiveConfig()),
      previous,
    );
    // Against what the last render laid out with, which for a scale it had not seen yet was
    // the threshold at 1.
    const moved = [...next].filter(
      ([scale, min]) => min !== CascadeThreshold.thresholdForScale(previous, scale),
    );

    this._measures.thresholds = next;

    if (moved.length > 0) {
      Logger.debug(`Cascade threshold by text scale: ${JSON.stringify(Object.fromEntries(moved))}`);
      this._host.requestUpdate();
    }
  }

  /**
   * The sizes both of its measurements go by, read with one layout.
   *
   * @param cascades - Whether overlapping events are laid over one another, which goes by the first
   * @returns Both sizes, each null where there is nothing to measure or nothing goes by it
   */
  private _scale(cascades: boolean): GridScales {
    const root = this._host.renderRoot();
    const body = root.querySelector<HTMLElement>('.grid-day-body');
    const hours = Activation.daySlotOn(body);
    // Nothing is put into a grid that has no size yet: a change of its elements is a change of the
    // grid to what watches it.
    const minutes = hours?.kind === 'time' && body?.clientWidth ? hours.endMin - hours.startMin : 0;
    const cascade = cascades && body?.clientHeight ? CascadeThreshold.cascadeProbe(root) : null;
    const overlap = OverflowStrip.overlapProbe(root, minutes);
    try {
      return { cascade: cascade?.read() ?? null, overlap: overlap?.read() ?? null };
    } finally {
      cascade?.remove();
      overlap?.remove();
    }
  }

  /**
   * Holds what overlapping events are laid out by against the last, and re-renders once where that
   * moved and any of them share a column.
   *
   * Both overlap layouts draw the strip, so unlike the threshold this is not gated on the
   * cascade. Stable for the same reason: nothing measured depends on which events are drawn or how
   * wide, so the render this triggers measures the same and stops. See `grid-overflow-strip.ts`.
   *
   * @param next - The scale as measured
   */
  private _syncOverflowStrip(next: OverflowStrip.OverlapScale | null): void {
    const measures = this._measures.overlaps;
    if (!next || JSON.stringify(next) === JSON.stringify(measures.scale)) return;
    measures.scale = next;
    if (measures.shares) this._host.requestUpdate();
  }

  /**
   * Stops observing grid disclosure targets and cancels any document.fonts work.
   *
   * Clears the ResizeObserver, the pending rAF, the loadingdone listener, and the
   * active flag on the fonts.ready callback so a late promise resolve cannot schedule
   * apply after this returns.
   */
  stopGridDisclosureObserver(): void {
    this.gridDisclosureObserver?.disconnect();
    this.gridDisclosureObserver = null;

    this._gridDisclosureFontsCleanup?.();
    this._gridDisclosureFontsCleanup = null;
    this.gridDisclosureMutations?.disconnect();
    this.gridDisclosureMutations = null;
    this._gridDisclosureAssetsCleanup?.();
    this._gridDisclosureAssetsCleanup = null;
    this.gridDisclosureTargets.clear();
    this.gridDisclosureDirty.clear();

    this.gridDisclosureRaf?.();
    this.gridDisclosureRaf = null;
    if (this.gridDisclosureReleaseRaf !== null) {
      cancelAnimationFrame(this.gridDisclosureReleaseRaf);
      this.gridDisclosureReleaseRaf = null;
    }

    // Invalidate any pending double-rAF that would clear RO suppress after apply.
    this._gridDisclosureSuppressGeneration += 1;
    this._gridDisclosureSuppressRo = false;
  }

  /**
   * Fits the disclosed grid details into their block, by the line rather than by the row.
   *
   * Container queries make the usual case cheap, but their fixed pixel rungs cannot account
   * for a theme or configuration that enlarges text. Keep the title visible and, from the
   * bottom up, first shorten and then — only if shortening cannot help — withdraw the
   * optional rows until the remaining disclosed content fits.
   *
   * Shortening comes first because withdrawal reads as a bug. A 2.5-hour event with a
   * five-line postal address showed its title and its time and then nothing at all, with
   * roughly three empty lines sitting inside the block below them: the whole location row
   * had been given up because its last line did not fit. `-webkit-line-clamp` is already how
   * `location_max_lines` and `description_max_lines` limit those rows, and it supplies the
   * ellipsis on the last visible line for free, so the fix is to compute how many lines the
   * remaining space holds and set that row's own clamp property inline. The clamp can only
   * tighten: the line count is measured after the user's configured limit has applied, so a
   * `location_max_lines: 2` stays at two even where four would have fitted.
   *
   * The 2px a title keeps under its text gives way before any of that, a labeled title's in its
   * summary and any other title's as its own padding. It is spacing, and where it would cost a
   * row or a line the block has no room for it: a one-hour block at `hour_height: 36px` lost
   * its time row to it. So it is taken out wherever the content overflows, before any row is
   * shortened or withdrawn, and handed back once the rows are settled wherever they leave room
   * for it. It stays out only where it alone decides the fit.
   *
   * Measuring requires restoring every hidden and every clamped detail row first, so every
   * apply can reflow observed title/block nodes even when the final result is unchanged.
   * Suppress ResizeObserver until two animation frames later so that reflow cannot re-arm
   * schedule.
   */
  applyGridDisclosureSafety(blocks?: Iterable<HTMLElement>): void {
    this._gridDisclosureSuppressGeneration += 1;
    const generation = this._gridDisclosureSuppressGeneration;
    this._gridDisclosureSuppressRo = true;
    const pending = Array.from(
      blocks ??
        this._host
          .renderRoot()
          .querySelectorAll<HTMLElement>('.grid-event:not(.grid-event-overflow)'),
    );
    this._host.fitting(pending);
    const titles = pending
      .map(GridTitleFit.gridTitleTarget)
      .filter((target): target is GridTitleFit.GridTitleTarget => target !== null);
    titles.forEach(GridTitleFit.resetGridTitle);
    // Every pass starts with the gap in, so the title is measured the same way whatever the
    // last pass decided. The hand-back below would correct the outcome anyway, not the reads.
    for (const block of pending) {
      block.removeAttribute('data-untimed');
      delete block.dataset.gridTitleGap;
      delete block.dataset.gridTitleAlone;
    }
    GridTitleFit.reserveScrollingLabelWidths(titles.map((target) => target.title));

    try {
      const transactions = pending.flatMap((block) => {
        const content = block.querySelector<HTMLElement>('.grid-event-disclosure .event-content');
        if (!content) return [];
        const detailRows = GRID_DETAIL_ROWS.map((row) => ({
          ...row,
          element: content.querySelector<HTMLElement>(row.selector),
        })).filter(
          (row): row is (typeof GRID_DETAIL_ROWS)[number] & { element: HTMLElement } =>
            row.element !== null,
        );

        for (const row of detailRows) {
          row.element.classList.remove('grid-event-detail-clipped');
          if (row.lineProperty) row.element.style.removeProperty(row.lineProperty);
          if (row.overflowProperty) row.element.style.removeProperty(row.overflowProperty);
        }
        return [{ block, content, detailRows, withdrawn: [] as HTMLElement[] }];
      });

      const spending = this._applyGridTimeFit(pending);
      // A weather word too wide for the block's line takes the condition's words with it, or
      // the row, before anything asks whether the content fits; see grid-weather-fit.ts.
      GridWeatherFit.fitGridWeather(
        transactions.flatMap(({ content }) => GridWeatherFit.gridWeatherTarget(content) ?? []),
      );

      // The title settles before anything measures the block's overflow: a text label the line
      // broke inside a word is cut short, the title's first word moves up beside the labels,
      // then it stops at the last whole line the block shows. In that order, because a cut
      // label leaves the first word no room beside it, so it starts on the next line instead.
      // After the time fit, because the class that reveals the time row also tightens an
      // authored title clamp. Before the wrap and detail decisions, because they ask whether
      // the content overflows, and a title line running past the block's edge answered yes for
      // all of them: a time wrap was demoted, and the rows were withdrawn and then restored,
      // unseen, beneath a title nobody could read whole.
      GridTitleFit.cutGridLabels(titles);
      GridTitleFit.leadGridTitles(titles);
      GridTitleFit.cutGridTitleLines(titles);

      // Take the title's 2px out of every block it does not fit in, before the wrap or any row
      // is asked to pay for it. Harmless where the block has no such gap, as a cut title has
      // none: the hand-back below clears the attribute.
      const tight = transactions.filter(({ content }) => gridContentOverflows(content));
      for (const { block } of tight) block.dataset.gridTitleGap = 'yielded';

      // A wrap, or a countdown's words flowing onto a line of their own, is decided on width
      // but paid for in height, so settle that here, before anything else competes for the
      // same pixels. Withdrawing it lands on exactly the class set its fallback rung produces,
      // which is what makes the loop underneath see an identical state whether or not any row
      // was ever offered the extra line - so no location, weather, description or progress
      // row can be withdrawn *because* a time row wrapped, or because its countdown took a line
      // a narrower rung would have saved. Where no rung keeps a countdown's words on the
      // time's line, the countdown itself is left out, so its words cannot cost another row a
      // line either. That is the opportunistic constraint, held by construction rather than
      // by ordering care.
      const unaffordable = transactions.flatMap((transaction) => {
        const spent = spending.get(transaction.block);
        return spent && gridContentOverflows(transaction.content)
          ? [{ transaction, ...spent }]
          : [];
      });
      for (const { target, fallback } of unaffordable) {
        GridTimeFit.demoteGridTimeFit(target, fallback);
      }

      // Keep the existing priority/rollback transaction, but batch each row's reads and
      // writes across blocks. Otherwise restoring one block forces layout for the next.
      for (const { selector } of GRID_DETAIL_ROWS) {
        const choices = transactions.flatMap((transaction) => {
          if (!gridContentOverflows(transaction.content)) return [];
          const row = transaction.detailRows.find(({ element }) => element.matches(selector));
          if (!row || row.element.getClientRects().length === 0) return [];
          const lines = row.lineProperty
            ? this._gridDetailLineCount(transaction.content, row.element)
            : 0;
          return [{ transaction, row, lines }];
        });
        for (const { row, lines } of choices) {
          if (row.lineProperty && lines > 0) {
            row.element.style.setProperty(row.lineProperty, String(lines));
            // The lines a clamp hides must stop painting too; see GRID_DETAIL_ROWS.
            if (row.overflowProperty) row.element.style.setProperty(row.overflowProperty, 'hidden');
          }
        }
        const withdrawals = choices.filter(
          ({ transaction, lines }) => lines < 1 || gridContentOverflows(transaction.content),
        );
        for (const { transaction, row } of withdrawals) {
          if (row.lineProperty) row.element.style.removeProperty(row.lineProperty);
          if (row.overflowProperty) row.element.style.removeProperty(row.overflowProperty);
          row.element.classList.add('grid-event-detail-clipped');
          transaction.withdrawn.push(row.element);
        }
      }
      // The demotion above was charged for every row the block could draw, and the loop may
      // since have withdrawn some of them whole: an event's weather, which has no lines to give,
      // or a location whose first line never fitted. Their line then stood empty under a time
      // that had given up its end for it. So offer the wrap or the flowing words again wherever
      // the block now fits, and take them back wherever it overflows with them. The rows that
      // stayed were fitted under the fallback, so a line the time regains is never one a row
      // that is drawn needed.
      const regained = unaffordable.filter(
        ({ transaction, target }) =>
          !gridContentOverflows(transaction.content) &&
          !target.time.classList.contains('grid-event-detail-clipped'),
      );
      for (const { target, fit } of regained) GridTimeFit.restoreGridTimeFit(target, fit);
      const refused = regained.filter(({ transaction }) =>
        gridContentOverflows(transaction.content),
      );
      for (const { target, fallback } of refused) GridTimeFit.demoteGridTimeFit(target, fallback);
      // A too-tall title cannot be repaired by sacrificing details. Restore them if the
      // transaction did not fit; title rescue below makes its own, separate decision.
      const rollbacks = transactions.filter(({ content }) => gridContentOverflows(content));
      for (const { withdrawn } of rollbacks) {
        withdrawn.forEach((row) => row.classList.remove('grid-event-detail-clipped'));
      }
      // Hand the gap back wherever the rows that stayed leave room for it, so it stays out only
      // where it alone decides the fit. Where the content overflows either way, a title too tall
      // for its block, the gap returns too: taking it out would change nothing that fits.
      const yielded = transactions.filter(({ block }) => block.dataset.gridTitleGap);
      const fitsWithout = yielded.map(({ content }) => !gridContentOverflows(content));
      for (const { block } of yielded) delete block.dataset.gridTitleGap;
      const decides = yielded.map(
        ({ content }, index) => fitsWithout[index] && gridContentOverflows(content),
      );
      yielded.forEach(({ block }, index) => {
        if (decides[index]) block.dataset.gridTitleGap = 'yielded';
      });
      const compact: GridTitleFit.GridTitleTarget[] = [];
      const centered: GridTitleFit.GridTitleTarget[] = [];
      const aloneTitles: GridTitleFit.GridTitleTarget[] = [];
      for (const target of titles) {
        if (!GridTitleFit.normalGridTitleFits(target)) {
          compact.push(target);
          continue;
        }
        const details = GRID_DETAIL_ROWS.flatMap(({ selector }) =>
          Array.from(target.disclosure.querySelectorAll<HTMLElement>(selector)),
        );
        const alone = details.every((detail) => detail.getClientRects().length === 0);
        if (alone) aloneTitles.push(target);
        if (details.length && alone) centered.push(target);
      }
      // Remove an unused gap before centering, after every block's reads: writing inside the
      // loop forces the next block to lay out again.
      for (const target of aloneTitles) target.block.dataset.gridTitleAlone = '';
      GridTitleFit.centerGridTitles(centered);
      GridTitleFit.fitCompactGridTitles(compact);
      const resumed = GridTitleFit.gridTitlesToRemeasure(titles);
      if (resumed.length) this._host.measureTitleScroll(resumed);
      this._host.titleMotion()?.refresh();
      markUntimed(pending);
    } finally {
      this._host.fitted();
      // Two frames: layout from the class toggle, then the RO notifications that follow it.
      if (this.gridDisclosureReleaseRaf !== null) {
        cancelAnimationFrame(this.gridDisclosureReleaseRaf);
      }
      this.gridDisclosureReleaseRaf = requestAnimationFrame(() => {
        this.gridDisclosureReleaseRaf = requestAnimationFrame(() => {
          this.gridDisclosureReleaseRaf = null;
          if (generation === this._gridDisclosureSuppressGeneration) {
            this._gridDisclosureSuppressRo = false;
          }
        });
      });
    }
  }

  /**
   * Fit each block's time row across, before the vertical pass decides what to withdraw.
   *
   * Runs first so the vertical budget sees the row set the width decision actually leaves
   * behind: a row this pass hides is not a row the height pass has to pay for, and a row it
   * strips an icon from is no shorter but is finally readable.
   *
   * Phased so that the whole card costs three style recalculations rather than three per
   * block. Each phase is entirely reads or entirely writes, and the second read depends on
   * the second write, which is why there are three and not two.
   *
   * @param blocks - The timed grid blocks being fitted
   * @returns Each block whose decision spends a line a narrower rung would save, with that
   *   decision and its fallback, for the height pass to withdraw where the block cannot pay
   *   and give back where it can once the rows are settled
   */
  private _applyGridTimeFit(blocks: ReadonlyArray<HTMLElement>): ReadonlyMap<
    HTMLElement,
    {
      target: GridTimeFit.GridTimeTarget;
      fit: GridTimeFit.GridTimeFit;
      fallback: GridTimeFit.GridTimeFit;
    }
  > {
    const pairs = blocks
      .map((block) => ({ block, target: GridTimeFit.gridTimeTarget(block) }))
      .filter(
        (pair): pair is { block: HTMLElement; target: GridTimeFit.GridTimeTarget } =>
          pair.target !== null,
      );
    const spending = new Map<
      HTMLElement,
      {
        target: GridTimeFit.GridTimeTarget;
        fit: GridTimeFit.GridTimeFit;
        fallback: GridTimeFit.GridTimeFit;
      }
    >();
    if (pairs.length === 0) return spending;

    const targets = pairs.map(({ target }) => target);

    targets.forEach(GridTimeFit.prepareGridTimeMeasurement);
    const available = targets.map(GridTimeFit.measureGridTimeAvailable);
    targets.forEach(GridTimeFit.releaseGridTimeWidth);
    const base = targets.map((target, index) =>
      GridTimeFit.measureGridTimeCosts(target, available[index]),
    );
    // The wrapped width needs the row in its wrapped shape, which is a write, so it cannot
    // share a phase with the read above. Keep each phase batched across every block: four
    // alternations rather than two is still a constant number of layout flushes, where
    // measuring one block at a time would be one per block.
    targets.forEach(GridTimeFit.openGridTimeWrapMeasurement);
    const wrapWidths = targets.map(GridTimeFit.measureGridTimeWrapped);
    targets.forEach(GridTimeFit.settleGridTimeWrapMeasurement);

    const costs = base.map((measured, index) => ({ ...measured, wrapped: wrapWidths[index] }));
    const fits = costs.map(GridTimeFit.gridTimeFit);
    pairs.forEach(({ block, target }, index) => {
      GridTimeFit.applyGridTimeFit(target, fits[index]);
      const fallback = GridTimeFit.gridTimeFallback(costs[index], fits[index]);
      if (fallback) spending.set(block, { target, fit: fits[index], fallback });
    });

    return spending;
  }

  /**
   * Measure how many lines of a detail row fit, before the batched clamp write.
   *
   * Measures the text span rather than the row, because the row is a flex line that also
   * carries an icon; the span is both what wraps and what the clamp rule targets.
   *
   * @param content - The block's disclosed content, whose overflow is being paid for
   * @param row - The detail row to shorten
   * @returns Fitting line count, or zero when the row must be withdrawn
   */
  private _gridDetailLineCount(content: HTMLElement, row: HTMLElement): number {
    const text = row.querySelector<HTMLElement>('span') ?? row;
    const lineHeight = resolveLineHeightPx(getComputedStyle(text));
    const fitted = fittedGridDetailLines(
      content.scrollHeight - content.clientHeight,
      text.getBoundingClientRect().height,
      lineHeight,
    );

    return Math.max(0, fitted);
  }

  /**
   * Reconciles the disclosure safety fallback after layout has settled.
   */
  scheduleGridDisclosureSafety(all = true): void {
    if (all) {
      this.gridDisclosureTargets.forEach((block) => this.gridDisclosureDirty.add(block));
    }
    if (this.gridDisclosureRaf !== null) return;

    this.gridDisclosureRaf = measureSoon(this._host.renderRoot(), () => {
      this.gridDisclosureRaf = null;
      // A deferred fonts.ready can resolve after stop/disconnect. Match the weather
      // and entity-color guards: never apply disclosure safety on a detached card or
      // after the view has left the grid.
      if (!this._host.isConnected() || this._host.effectiveView() !== 'grid') {
        return;
      }
      const dirty = Array.from(this.gridDisclosureDirty).filter((block) => block.isConnected);
      this.gridDisclosureDirty.clear();
      if (dirty.length) this.applyGridDisclosureSafety(dirty);
    });
  }

  /**
   * Observes timed grid blocks and title metrics that stay visible under the clip fallback.
   *
   * Block height is absolute time geometry, so a late font load or a theme that only
   * enlarges the title can overflow `.event-content` without resizing `.grid-event`.
   * Observing `.summary` / `.event-title` catches that without watching optional detail
   * rows: those rows can be `display: none` after the safety pass, so observing them
   * re-fires ResizeObserver from the apply pass that just hid them.
   * Apply also suppresses RO for two frames after every measure, because unclip→reclip
   * reflows the title/block nodes we *do* observe even when the final clip state matches.
   * `document.fonts` covers detail-row font loads; `updated()` re-applies after
   * config/theme edits as a backstop.
   *
   * @param remeasure - Whether what is drawn has changed
   * @param added - Whether it only gained events, which are fitted alone
   */
  syncGridDisclosureSafety(remeasure = true, added = false): void {
    if (
      !this._host.isConnected() ||
      this._host.effectiveView() !== 'grid' ||
      typeof ResizeObserver === 'undefined'
    ) {
      this.stopGridDisclosureObserver();
      return;
    }
    if (!remeasure && this.gridDisclosureObserver) return;

    const blocks = this._host
      .renderRoot()
      .querySelectorAll<HTMLElement>('.grid-event:not(.grid-event-overflow)');
    if (!blocks.length) {
      this.stopGridDisclosureObserver();
      return;
    }

    if (!this.gridDisclosureObserver) {
      this.gridDisclosureObserver = watchSizes((entries) => {
        let targetChangedSize = false;
        for (const entry of entries) {
          const previous = this._gridDisclosureObservedSizes.get(entry.target);
          const next = { width: entry.contentRect.width, height: entry.contentRect.height };
          this._gridDisclosureObservedSizes.set(entry.target, next);
          if (
            previous === undefined ||
            isAnew(entry.target) ||
            previous.width !== next.width ||
            previous.height !== next.height
          ) {
            const block = this.gridDisclosureTargets.get(entry.target);
            if (block) this.gridDisclosureDirty.add(block);
            targetChangedSize = true;
          }
        }

        if (this._gridDisclosureSuppressRo && !targetChangedSize) return;
        if (targetChangedSize) this.scheduleGridDisclosureSafety(false);
      });
      this._watchGridDisclosureFonts();
    }
    const fresh = added
      ? [...blocks].filter((block) => !this.gridDisclosureTargets.has(block))
      : [];
    this._observeGridDisclosureTargets(blocks);
    for (const block of fresh) this.gridDisclosureDirty.add(block);
    // That they came is known by now, and would have every block fitted again.
    if (added) this._mutated(this.gridDisclosureMutations?.takeRecords() ?? [], true);
    this.scheduleGridDisclosureSafety(!added);
  }

  /**
   * Brings the observed disclosure targets in line with the blocks now on screen.
   *
   * Drops targets whose block has gone and starts observing the title metrics of blocks that
   * arrived since the last call. Observing is all it does to a block that was already there.
   *
   * @param blocks - The timed blocks currently rendered
   */
  private _observeGridDisclosureTargets(blocks: Iterable<HTMLElement>): void {
    const current = new Set<HTMLElement>(blocks);
    for (const [target, block] of this.gridDisclosureTargets) {
      if (!current.has(block) || !block.contains(target)) this._unobserveTarget(target);
    }
    current.forEach((block) => this._observeBlock(block));
  }

  /**
   * Watches a block and its title for a change of size. Its title stays visible under the clip
   * class; its detail rows do not, so they are not watched.
   *
   * @param block - The block
   * @returns Whether any of it was not watched before
   */
  private _observeBlock(block: HTMLElement): boolean {
    let added = false;
    for (const target of [block, ...block.querySelectorAll('.summary, .event-title')]) {
      if (this.gridDisclosureTargets.has(target)) continue;
      this.gridDisclosureTargets.set(target, block);
      this.gridDisclosureObserver?.observe(target);
      added = true;
    }
    return added;
  }

  /**
   * Stops watching one element of a block.
   *
   * @param target - The element
   */
  private _unobserveTarget(target: Element): void {
    this.gridDisclosureObserver?.unobserve(target);
    this.gridDisclosureTargets.delete(target);
  }

  /**
   * Fits the blocks a press or the add form draws as the grid's own are fitted, and watches them
   * for the next change of size. One drawn before that has left the page, with what held it or
   * replaced inside it, is forgotten.
   *
   * @param blocks - Every such block now drawn
   * @returns Whether any of them is new, and so waits for its fit
   */
  fitDrawnBlocks(blocks: ReadonlyArray<HTMLElement>): boolean {
    for (const block of this._drawnBlocks) {
      if (block.isConnected) continue;
      for (const [target, observed] of this.gridDisclosureTargets) {
        if (observed === block) this._unobserveTarget(target);
      }
      this._drawnBlocks.delete(block);
    }
    if (!blocks.length) return false;
    // A grid with no timed block of its own has no observers yet.
    if (!this.gridDisclosureObserver) this.syncGridDisclosureSafety(false);
    if (!this.gridDisclosureObserver) return false;
    let added = false;
    for (const block of blocks) {
      this._drawnBlocks.add(block);
      if (!this._observeBlock(block)) continue;
      this.gridDisclosureDirty.add(block);
      added = true;
    }
    if (added) this.scheduleGridDisclosureSafety(false);
    return added;
  }

  /**
   * Reacts to blocks, banners or day columns arriving or leaving outside a full refit.
   *
   * The update that caused it may have skipped the full pass — a now-line tick does, and so
   * does a Home Assistant update that changed nothing this card was told about but still
   * re-rendered against a later clock. So it observes the new blocks, refits every block, and
   * takes the two scale measurements, which read a day body's height and width, again.
   *
   * Every block, not just the new ones, because a block that stays can change shape through
   * attributes alone, which nothing else here watches. A longer event's text area ends where
   * an event drawn inside it starts; when that event ends and leaves, the longer one drops
   * its limit and grows its text area without changing size, so the resize observer stays
   * quiet and its old fit would stand. Structure changes at event boundaries, a few times a
   * day, so this costs the steady tick nothing.
   */
  reconcileGridStructure(): void {
    if (
      !this._host.isConnected() ||
      this._host.effectiveView() !== 'grid' ||
      !this.gridDisclosureObserver
    ) {
      return;
    }
    this._observeGridDisclosureTargets(
      this._host
        .renderRoot()
        .querySelectorAll<HTMLElement>('.grid-event:not(.grid-event-overflow)'),
    );
    this.scheduleGridDisclosureSafety(true);
    this._host.scheduleGridScaleSync();
  }

  /** Watch font loads, inherited theme changes, and late/recycled title content once per bind. */
  private _watchGridDisclosureFonts(): void {
    const onImage = (event: Event): void => {
      if (!(event.target instanceof HTMLImageElement) || !event.target.matches('.label-image')) {
        return;
      }
      const block = event.target.closest<HTMLElement>('.grid-event');
      if (block) {
        this.gridDisclosureDirty.add(block);
        this.scheduleGridDisclosureSafety(false);
      }
    };
    this._host.renderRoot().addEventListener('load', onImage, true);
    this._host.renderRoot().addEventListener('error', onImage, true);
    this._gridDisclosureAssetsCleanup = () => {
      this._host.renderRoot().removeEventListener('load', onImage, true);
      this._host.renderRoot().removeEventListener('error', onImage, true);
    };
    const fonts = document.fonts;
    if (fonts) {
      // fonts.ready is a Promise: removeEventListener cannot cancel it. Flag the
      // callback dead in cleanup so a late resolve after stop/disconnect cannot
      // re-arm a disclosure rAF the way a leaked weather subscription does.
      let active = true;
      const onFonts = (): void => {
        if (!active) return;
        this.scheduleGridDisclosureSafety();
        this._host.scheduleGridScaleSync();
      };
      void fonts.ready.then(onFonts);
      if (typeof fonts.addEventListener === 'function') {
        fonts.addEventListener('loadingdone', onFonts);
      }
      this._gridDisclosureFontsCleanup = () => {
        active = false;
        if (typeof fonts.removeEventListener === 'function') {
          fonts.removeEventListener('loadingdone', onFonts);
        }
      };
    }
    if (typeof MutationObserver !== 'undefined') {
      this.gridDisclosureMutations = new MutationObserver((records) => this._mutated(records));
      this.gridDisclosureMutations.observe(this._host.renderRoot(), {
        childList: true,
        characterData: true,
        subtree: true,
      });
      observeTypographyAncestors(this.gridDisclosureMutations, this._host.element());
    }
  }

  /**
   * Hears what changed in the grid or in what its text is drawn in.
   *
   * @param records - What the observer noted
   * @param added - Whether elements that came or went are known already
   */
  private _mutated(records: ReadonlyArray<MutationRecord>, added = false): void {
    let all = false;
    let structural = false;
    for (const record of records) {
      if (record.type === 'attributes') {
        if (isScrollPauseOnlyMutation(record, this._host.element())) continue;
        all = true;
      } else {
        const element =
          record.target instanceof Element ? record.target : record.target.parentElement;
        const block = element?.closest<HTMLElement>('.grid-event:not(.grid-event-overflow)');
        if (block) this.gridDisclosureDirty.add(block);
        else if (element?.closest('style')) all = true;
        else if (!added && changesGridStructure(record)) structural = true;
      }
    }
    if (structural) this.reconcileGridStructure();
    if (all || this.gridDisclosureDirty.size) this.scheduleGridDisclosureSafety(all);
    // Another font draws a count wider, and how many events a day has room for.
    if (all) this._host.scheduleGridScaleSync();
  }

  /**
   * Whether this update can have changed what the grid's fitting passes measured.
   *
   * Unrelated Home Assistant state ticks must not remeasure thousands of unchanged blocks, and
   * neither must the now line's once-a-minute repaint: an update whose only cause was that
   * repaint arrives with no changed properties and no other bare request since the last one.
   * What such a repaint can still change — a block ending or appearing, a banner expiring, a
   * day leaving — adds or removes elements, and the disclosure observer reacts to that on its
   * own (`reconcileGridStructure`).
   */
  gridDisclosureChanged(changedProps: PropertyValues): boolean {
    // A visibility condition answered differently, which adds or takes away a calendar's events.
    if (this._host.visibilityChanged()) return true;
    if (changedProps.size === 0) {
      return this._host.bareUpdateRequests() !== this._host.bareUpdateRequestsSeen();
    }
    if (changedProps.size !== 1 || !changedProps.has('hass')) return true;
    const previous = changedProps.get('hass') as Types.Hass | undefined;
    const hass = this._host.hass();
    if (
      !previous ||
      !hass ||
      previous.locale?.language !== hass.locale?.language ||
      previous.locale?.time_format !== hass.locale?.time_format ||
      previous.locale?.first_weekday !== hass.locale?.first_weekday
    ) {
      return true;
    }
    return this._host.config().entities.some((entry) => {
      const entity = typeof entry === 'string' ? entry : entry.entity;
      // Its rules' labels too, which can name a person the entry does not.
      const labels = EventUtils.labelsOf(entry);
      return (
        previous.states[entity] !== hass.states[entity] ||
        labels.some(
          (label) => label.startsWith('person.') && previous.states[label] !== hass.states[label],
        )
      );
    });
  }
}
