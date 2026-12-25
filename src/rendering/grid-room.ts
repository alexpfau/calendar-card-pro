/**
 * Grid inside a height of its own (backlog items 772, 773 and 774): how many rows its all-day band
 * may take of it, and where its hours open where they scroll. One day opened over another view and
 * Grid itself are drawn by the same rules.
 */

import { daySlotOn } from './activation';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { computedPx } from '../utils/content-box';
import * as Grid from '../utils/grid';
import * as Zone from '../utils/zone';

/** The share of the events area the all-day band may take. */
const BAND_SHARE = 1 / 3;

/** What stays over the hour the hours open at, so its label is whole, in pixels. */
const LEAD_ROOM = 8;

/** What the hours leave above the event or the moment they open at, in minutes. */
const LEAD_MINUTES = { now: 60, event: 15 } as const;

/** What someone scrolls the hours with. */
const HANDS = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const;

/** How long after one a scroll is still theirs, in milliseconds. */
const HAND_MS = 2000;

/** The grid column a "+N more" stands in, which its style writes. */
const columnOf = (more: Element): number => Number((more as HTMLElement).style.gridColumn);

/** What it asks of the card. */
export interface GridRoomHost {
  focusedInCard(): Element | null;
  /** Whether the events area has a height its content doesn't decide. */
  heightGiven(): boolean;
  isConnected(): boolean;
  renderRoot(): HTMLElement | DocumentFragment | undefined;
  requestUpdate(): void;
  /** Whether a search result is ringed, which the hours were scrolled to. */
  showsPick(): boolean;
}

/** One card's. */
export class GridRoom {
  constructor(private readonly _host: GridRoomHost) {}

  /** The rows the all-day band has room for, or null before it was drawn in a height of its own. */
  rows: number | null = null;

  /** The tallest of its rows since these days were drawn at this width, which every one gets. */
  private _row: { readonly key: string; readonly px: number } | null = null;

  /** The days drawn last (`fitBand`). */
  private _days = '';

  /** The events area watched for its height, which the band is a share of. */
  private _watched: { readonly area: HTMLElement; readonly observer: ResizeObserver } | null = null;

  /** The day whose hours were put in place, where they were left, and whether someone moved them. */
  private _placed: {
    readonly key: string;
    readonly area: HTMLElement;
    readonly top: number;
    moved: boolean;
  } | null = null;

  /** The "+N more" that has focus as the card is drawn, and the column it counts. */
  private _more: { readonly button: Element; readonly column: number } | null = null;

  private _limited: { config: Types.Config; rows: number; limited: Types.Config } | null = null;

  /** The events area, which scrolls the hours. */
  private get _area(): HTMLElement | null {
    return this._host.renderRoot()?.querySelector<HTMLElement>('.content-container') ?? null;
  }

  /**
   * Grid's configuration with the band's rows held to what its share has room for; the same object
   * where the author's number is no more than that.
   *
   * @param config - The configuration, resolved for Grid
   * @returns It, or one with fewer rows
   */
  limited(config: Types.Config): Types.Config {
    const { rows } = this;
    if (rows === null || ViewConfig.resolveTimeGridOption(config, 'allday_band_max_rows') <= rows) {
      return config;
    }
    if (this._limited?.config !== config || this._limited.rows !== rows) {
      const block = { ...config.time_grid, allday_band_max_rows: rows };
      this._limited = { config, rows, limited: { ...config, time_grid: block } };
    }
    return this._limited.limited;
  }

  /**
   * After every update that draws Grid: the band's rows.
   *
   * @param days - What says whether these are the days drawn before
   */
  drawn(days: string): void {
    this.fitBand(days);
  }

  /** Before every update: the "+N more" focus is on, which can go with what it counts. */
  beforeDraw(): void {
    const button = this._host.focusedInCard();
    this._more = button?.matches('.grid-more') ? { button, column: columnOf(button) } : null;
  }

  /**
   * Hands focus of a "+N more" that went to its column's new one, else the next one's, else the last,
   * else the date.
   */
  keepMoreFocus(): void {
    const more = this._more;
    this._more = null;
    if (!more || more.button.isConnected || this._host.focusedInCard()) return;
    const root = this._host.renderRoot();
    const left = [...(root?.querySelectorAll<HTMLElement>('.grid-more') ?? [])];
    const next =
      left.find((each) => columnOf(each) >= more.column) ??
      left[left.length - 1] ??
      root?.querySelector<HTMLElement>('.grid-head .day-add-button') ??
      root?.querySelector<HTMLElement>('.toolbar-month-button') ??
      root?.querySelector<HTMLElement>('ha-card');
    next?.focus({ preventScroll: true });
  }

  /** Lets go of it all, where Grid is no longer what the card draws. */
  rest(): void {
    this._watch(null);
    this.placeAgain();
    this.rows = this._row = null;
  }

  /** Has the hours open anew at the next update, whatever someone scrolled them to. */
  placeAgain(): void {
    const area = this._placed?.area;
    if (area) for (const type of HANDS) area.removeEventListener(type, this._handled);
    area?.removeEventListener('scroll', this._scrolled);
    this._placed = null;
  }

  /** When someone last had a hand on the hours. */
  private _handledAt = -Infinity;

  private readonly _handled = (): void => {
    this._handledAt = performance.now();
  };

  private get _inHand(): boolean {
    return performance.now() - this._handledAt < HAND_MS || this._host.showsPick();
  }

  /**
   * Keeps a scroll someone made. The browser scrolls too: hours that get shorter for a moment, as
   * while a header is measured, take the end of the scroll with them, which is no one's place.
   */
  private readonly _scrolled = (): void => {
    const placed = this._placed;
    if (placed && Math.abs(placed.area.scrollTop - placed.top) > 1 && this._inHand) {
      placed.moved = true;
    }
  };

  /**
   * Gives the all-day band as many rows as a third of the events area holds, and never fewer than
   * one: what a day has besides its hours is hidden only where there is no room for it, and never
   * leaves the hours without theirs. Only in an area whose height its content doesn't decide.
   *
   * Counted in the tallest row the band has had for these days at this width, never in the tallest
   * one drawn now: a to-do's row is taller than a banner's, and where the rows let in decided the
   * height, a to-do could leave for want of room, and come back for the room it left, without end.
   *
   * @param days - What says whether these are the days drawn before
   */
  fitBand(days: string): void {
    this._days = days;
    if (!this._host.heightGiven()) {
      if (this.rows !== null) this._host.requestUpdate();
      this.rows = null;
      this._watch(null);
      return;
    }
    const area = this._area;
    this._watch(area);
    const band = area?.querySelector<HTMLElement>('.grid-allday-band');
    if (!area || !band || area.clientHeight <= 0) return;
    const style = getComputedStyle(band);
    // One day's lanes lay the band's rows out in a grid of their own.
    const rowsIn = getComputedStyle(band.querySelector('.grid-band-lanes') ?? band);
    const tracks = rowsIn.gridTemplateRows.split(' ').map(computedPx);
    const drawn = Math.max(...tracks.filter((track) => track > 0));
    if (!Number.isFinite(drawn)) return;
    const key = `${days} ${area.clientWidth}`;
    const row = Math.max(drawn, this._row?.key === key ? this._row.px : 0);
    this._row = { key, px: row };
    const gap = computedPx(rowsIn.rowGap);
    const around = computedPx(style.paddingTop) + computedPx(style.paddingBottom);
    const fit = Math.floor((area.clientHeight * BAND_SHARE - around + gap) / (row + gap));
    const rows = Math.max(1, fit);
    if (rows === this.rows) return;
    this.rows = rows;
    this._host.requestUpdate();
  }

  /** Hears the events area's height change on its own, as a card's slot or the window does. */
  private _watch(area: HTMLElement | null): void {
    if (this._watched?.area === area) return;
    this._watched?.observer.disconnect();
    this._watched = null;
    if (!area || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (this._host.isConnected()) this.fitBand(this._days);
    });
    observer.observe(area);
    this._watched = { area, observer };
  }

  /**
   * Puts one day's hours where it is worth reading from, where they scroll: today an hour before now,
   * and on with it, any other day at its first timed event. A scroll someone made is kept for as long
   * as that day stays; several days open at their first hour, as they always have.
   */
  placeHours(): void {
    const area = this._area;
    const bodies = area?.querySelectorAll<HTMLElement>('.grid-day-body') ?? [];
    const slot = daySlotOn(bodies[0]);
    if (!area || bodies.length !== 1 || slot?.kind !== 'time') {
      this.placeAgain();
      return;
    }
    if (area.clientHeight <= 0) return;
    const day = new Date(slot.timestamp);
    const key = day.toISOString();
    const most = area.scrollHeight - area.clientHeight;
    if (this._placed?.key !== key || this._placed.area !== area) this.placeAgain();
    this._scrolled();
    const was = this._placed;
    if (was?.moved) return;
    const top = most > 0 ? Math.min(most, this._openAt(bodies[0], slot, day)) : 0;
    if (Math.abs(area.scrollTop - top) > 1) {
      // The rows over the hours stay at the area's top as it scrolls, so the hours move under them.
      // They are pinned only once measured, and WebKit's scroll anchoring then follows what they
      // covered, an hour or two on.
      area.style.setProperty('overflow-anchor', 'none');
      area.scrollTop = top;
    }
    if (!was) {
      this._handledAt = -Infinity;
      for (const type of HANDS) area.addEventListener(type, this._handled, { passive: true });
      area.addEventListener('scroll', this._scrolled, { passive: true });
    }
    this._placed = { key, area, top: area.scrollTop, moved: false };
  }

  /** How far down the hours open, in pixels. */
  private _openAt(
    body: HTMLElement,
    slot: { readonly startMin: number; readonly endMin: number },
    day: Date,
  ): number {
    const now = new Date();
    const span = slot.endMin - slot.startMin;
    const first = Math.min(
      ...[...body.querySelectorAll<HTMLElement>('.grid-event')].map(
        (event) => Grid.blockSpanPct(event).top,
      ),
    );
    const from = Zone.sameDay(day, now)
      ? Grid.minutesFromMidnight(now) - LEAD_MINUTES.now - slot.startMin
      : Number.isFinite(first)
        ? (first / 100) * span - LEAD_MINUTES.event
        : 0;
    return Math.max(0, (from / span) * body.offsetHeight - LEAD_ROOM);
  }
}
