/**
 * Grid inside a height of its own (backlog items 772 and 773): how many rows its all-day band may
 * take of it. One day opened over another view and Grid itself are drawn by the same rule.
 */

import { daySlotOn } from './activation';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { computedPx } from '../utils/content-box';
import { getLocalDateKey } from '../utils/format';

/** The share of the events area the all-day band may take. */
const BAND_SHARE = 1 / 3;

/** The grid column a "+N more" stands in, which its style writes. */
const columnOf = (more: Element): number => Number((more as HTMLElement).style.gridColumn);

/** What it asks of the card. */
export interface GridRoomHost {
  /** The card's own configuration, a new object whenever it is set. */
  config(): Types.Config;
  /** Focuses the card itself, where nothing in it is left to focus. */
  focusCard(): void;
  focusedInCard(): Element | null;
  /** Whether the events area has a height its content doesn't decide. */
  heightGiven(): boolean;
  /** Whether what is drawn has to stay, as a press may draw or move an event. */
  held(): boolean;
  isConnected(): boolean;
  renderRoot(): HTMLElement | DocumentFragment | undefined;
  requestUpdate(): void;
}

/** One card's. */
export class GridRoom {
  constructor(private readonly _host: GridRoomHost) {}

  /** The rows the all-day band has room for, or null before it was drawn in a height of its own. */
  rows: number | null = null;

  /** The tallest of its rows since these days were drawn at this size, which every one gets. */
  private _row: {
    readonly key: string;
    readonly config: Types.Config;
    readonly px: number;
  } | null = null;

  /** The band watched, whose rows can grow by themselves, and the area it takes a share of. */
  private _watched: { readonly band: HTMLElement; readonly observer: ResizeObserver } | null = null;

  /** The "+N more" that has focus as the card is drawn, and the column it counts. */
  private _more: { readonly button: Element; readonly column: number } | null = null;

  private _limited: { config: Types.Config; rows: number; limited: Types.Config } | null = null;

  /** The events area. */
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

  /** Before every update: the "+N more" focus is on, which can go with what it counts. */
  beforeDraw(): void {
    const button = this._host.focusedInCard();
    this._more = button?.matches('.grid-more') ? { button, column: columnOf(button) } : null;
  }

  /**
   * Hands focus of a "+N more" that went to its column's new one, else the next one's, else the last,
   * else the date, else the card.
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
      root?.querySelector<HTMLElement>('.toolbar-month-button');
    if (next) next.focus({ preventScroll: true });
    else this._host.focusCard();
  }

  /**
   * Finds focus a place after the Day Panel a "+N more" opened, where that is gone: as if it had
   * focus as it went.
   *
   * @param button - The "+N more"
   */
  focusAfter(button: Element): void {
    this._more = { button, column: columnOf(button) };
    this.keepMoreFocus();
  }

  /** Lets go of it all, where Grid is no longer what the card draws. */
  rest(): void {
    this._watch(null);
    this.rows = this._row = null;
  }

  /**
   * Gives the all-day band as many rows as a third of the events area holds, and never fewer than
   * one: what a day has besides its hours is hidden only where there is no room for it, and never
   * leaves the hours without theirs. Only in an area whose height its content doesn't decide, and
   * not under a hand moving an event, whose hour would move with the rows over it.
   *
   * Counted in the tallest row the band has had for these days at this size, never in the tallest
   * one drawn now: a to-do's row is taller than a banner's, and where the rows let in decided the
   * height, a to-do could leave for want of room, and come back for the room it left, without end.
   */
  fitBand(): void {
    if (this._host.held()) return;
    const area = this._area;
    const band = area?.querySelector<HTMLElement>('.grid-allday-band');
    if (!area || !band) {
      this._watch(null);
      return;
    }
    if (!this._host.heightGiven()) {
      if (this.rows !== null) this._host.requestUpdate();
      this.rows = null;
      this._watch(null);
      return;
    }
    const style = getComputedStyle(band);
    // One day's lanes lay the band's rows out in a grid of their own.
    const rowsIn = getComputedStyle(band.querySelector('.grid-band-lanes') ?? band);
    const tracks = rowsIn.gridTemplateRows
      .split(' ')
      .map(computedPx)
      .filter((track) => track > 0);
    // A single row that holds everything fits whatever the height becomes.
    const single = tracks.length < 2 && !band.querySelector('.grid-more');
    this._watch(single ? null : band, area);
    if (single || area.clientHeight <= 0) return;
    const drawn = Math.max(...tracks);
    if (!Number.isFinite(drawn)) return;
    const config = this._host.config();
    const days = [...area.querySelectorAll('.grid-day-body')].map((day) => {
      const slot = daySlotOn(day);
      return slot?.kind === 'time' ? getLocalDateKey(new Date(slot.timestamp)) : '';
    });
    const item = band.querySelector('.grid-banner, .todo-grid-pill, .grid-more') ?? band;
    const key = [...days, area.clientWidth, getComputedStyle(item).fontSize].join();
    const was = this._row;
    const row = Math.max(drawn, was?.key === key && was.config === config ? was.px : 0);
    this._row = { key, config, px: row };
    const gap = computedPx(rowsIn.rowGap);
    const around = computedPx(style.paddingTop) + computedPx(style.paddingBottom);
    const fit = Math.floor((area.clientHeight * BAND_SHARE - around + gap) / (row + gap));
    const rows = Math.max(1, fit);
    if (rows === this.rows) return;
    this.rows = rows;
    this._host.requestUpdate();
  }

  /**
   * Hears the area's height change on its own, as a card's slot or the window does, and the band's, as
   * text sized by the window does.
   */
  private _watch(band: HTMLElement | null, area: HTMLElement | null = null): void {
    if (this._watched?.band === band) return;
    this._watched?.observer.disconnect();
    this._watched = null;
    if (!band || !area || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      if (this._host.isConnected()) this.fitBand();
    });
    observer.observe(area);
    observer.observe(band);
    this._watched = { band, observer };
  }
}
