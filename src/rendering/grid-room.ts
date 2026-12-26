/**
 * Grid inside a height of its own (backlog items 772, 773 and 774): how many rows its all-day band
 * may take of it, and where one day's hours open where they scroll. One day opened over another view
 * and Grid itself are drawn by the same rules.
 */

import { daySlotOn } from './activation';
import { drawnScale } from './edge-fade';
import { focusDate } from './grid-overlaps';
import type * as Types from '../config/types';
import * as ViewConfig from '../config/view';
import { computedPx } from '../utils/content-box';
import { getLocalDateKey } from '../utils/format';
import * as Grid from '../utils/grid';
import { PINNED_HEAD_HEIGHT_PROPERTY } from '../utils/head-pin';
import * as Zone from '../utils/zone';

/** The share of the events area the all-day band may take. */
const BAND_SHARE = 1 / 3;

/** What Grid always keeps in view of the hours, where they are lowest: two of them, in pixels. */
const HOURS_KEPT = 48;

/** The dates and what each day holds besides its hours, on one line, in pixels. */
const ONE_LINE = 30;

/** How much more than it needs a card has to have for the dates to take their own height again. */
const BACK_AT = 4;

/** What stays over the hour the hours open at, so its label is whole, in pixels. */
const LEAD_ROOM = 8;

/** What the hours leave above the event or the moment they open at, in minutes. */
const LEAD_MINUTES = { now: 60, event: 15 } as const;

/** The share of the hours in view that lead may take, where an hour is tall or the card low. */
const LEAD_SHARE = 1 / 3;

/** What of the hour the hours open for has to be in view, a line of text. */
const LINE = 24;

/** What someone scrolls the hours with. */
const HANDS = ['wheel', 'touchmove', 'pointerdown', 'keydown'] as const;

/** How long after one a scroll is still theirs, in milliseconds. Each scroll of theirs renews it. */
const HAND_MS = 2000;

/** The hours as last seen: how they lay in the area, in its own pixels, and how far it was scrolled. */
interface HoursSeen {
  readonly area: HTMLElement;
  /** Where the hours start in what the area scrolls. */
  readonly from: number;
  readonly perMinute: number;
  readonly startMin: number;
  top: number;
}

/** The minute of the day at the area's top, whatever is pinned over it. */
const minuteAtTop = (seen: HoursSeen): number =>
  seen.startMin + (seen.top - seen.from) / seen.perMinute;

/** The grid column a "+N more" stands in, which its style writes. */
const columnOf = (more: Element): number => Number((more as HTMLElement).style.gridColumn);

/** What it asks of the card. */
export interface GridRoomHost {
  /** The card's own configuration, a new object whenever it is set. */
  config(): Types.Config;
  /** Focuses the card itself, where nothing in it is left to focus. */
  focusCard(): void;
  focusedInCard(): Element | null;
  /** Whether focus fell to the page, as it does from an element that leaves it or moves. */
  focusLost(): boolean;
  /** Whether the events area has a height its content doesn't decide. */
  heightGiven(): boolean;
  /** Whether a press may draw or move an event, which tells the hour by where it lies. */
  held(): boolean;
  isConnected(): boolean;
  /**
   * How many events and to-dos the card holds for its days, and how many of them all day, whatever
   * has room, as text.
   */
  holds(from: Date, days: number): string;
  renderRoot(): HTMLElement | DocumentFragment | undefined;
  requestUpdate(): void;
  /** Whether a search result is ringed, which the hours were scrolled to. */
  showsPick(): boolean;
  /** `followsNow` turned: a minute then moves the hours, or no longer does. */
  followed(): void;
}

/** The all-day band's rows as drawn: their heights, the gap between them, and what is around them. */
function bandRows(band: HTMLElement): { tracks: number[]; gap: number; around: number } {
  const style = getComputedStyle(band);
  // One day's lanes lay the band's rows out in a grid of their own.
  const rows = getComputedStyle(band.querySelector('.grid-band-lanes') ?? band);
  return {
    tracks: rows.gridTemplateRows
      .split(' ')
      .map(computedPx)
      .filter((track) => track > 0),
    gap: computedPx(rows.rowGap),
    around: computedPx(style.paddingTop) + computedPx(style.paddingBottom),
  };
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

  /**
   * The one day whose hours scroll, and the minute someone scrolled to the top, null until they do.
   * Until then, `from` is the minute they came to read (`bringTo`).
   */
  private _place: { readonly key: string; minute: number | null; readonly from?: number } | null =
    null;

  /** Whether one day's hours scroll, whose place is kept here. */
  placesHours = false;

  private _seen: HoursSeen | null = null;

  /** The events area that hears the hands scrolling it. */
  private _heard: HTMLElement | null = null;

  /** When someone last had a hand on the hours. */
  private _handledAt = -Infinity;

  /** What had the keyboard's focus in view, until a hand scrolls past it. */
  private _inView: Element | null = null;

  /** The events area while all of one day's hours fit in it. */
  private _fitted: HTMLElement | null = null;

  /** Whether the hours go on with the time, which takes a redraw each minute. */
  followsNow = false;

  /** Whether a press kept the band from being fitted or the hours from being placed (`released`). */
  private _waits = false;

  /** The "+N more" that has focus as the card is drawn, and the column it counts. */
  private _more: { readonly button: Element; readonly column: number } | null = null;

  private _limited: {
    config: Types.Config;
    rows: number | null;
    low: boolean;
    limited: Types.Config;
  } | null = null;

  /**
   * Whether the height leaves less than two hours under the dates and the band, which then take one
   * line together: each date, and a count of its all-day items (`Config._gridLow`).
   */
  low = false;

  /** What stood over the hours when it last had its full height, for the days and width it had. */
  private _whole: {
    readonly key: string;
    readonly config: Types.Config;
    readonly head: number;
    readonly row: number;
  } | null = null;

  /** The events area. */
  private get _area(): HTMLElement | null {
    return this._host.renderRoot()?.querySelector<HTMLElement>('.content-container') ?? null;
  }

  /**
   * Grid's configuration with the band's rows held to what its share has room for, or without a band
   * where the card is too low for one; the same object where neither changes anything.
   *
   * @param config - The configuration, resolved for Grid
   * @returns It, or one with fewer rows
   */
  limited(config: Types.Config): Types.Config {
    const { low } = this;
    const most = ViewConfig.resolveTimeGridOption(config, 'allday_band_max_rows');
    const rows = this.rows !== null && this.rows < most ? this.rows : null;
    if (rows === null && !low) return config;
    const was = this._limited;
    if (was?.config === config && was.rows === rows && was.low === low) return was.limited;
    const limited = {
      ...config,
      ...(low && { _gridLow: true }),
      ...(rows !== null && { time_grid: { ...config.time_grid, allday_band_max_rows: rows } }),
    };
    this._limited = { config, rows, low, limited };
    return limited;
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
    if (!more || this._host.focusedInCard()) return;
    if (more.button.isConnected) {
      if (this._host.focusLost()) (more.button as HTMLElement).focus({ preventScroll: true });
      return;
    }
    const root = this._host.renderRoot();
    const left = [...(root?.querySelectorAll<HTMLElement>('.grid-more') ?? [])];
    const next = left.find((each) => columnOf(each) >= more.column) ?? left[left.length - 1];
    if (next) next.focus({ preventScroll: true });
    else focusDate(this._host);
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

  /**
   * Lets go of the page, where Grid is no longer drawn or the card is gone, and keeps the hour someone
   * scrolled to: it may come back.
   */
  release(): void {
    this._watch(null);
    this._hear(null);
    this._seen = null;
    this._fitted = null;
    this.placesHours = false;
    this._handledAt = -Infinity;
    this.rows = this._row = null;
    this._follow(false);
  }

  /** Whether someone scrolled the hours to where they are, or came to read something there. */
  get hourRead(): boolean {
    return this._place !== null && (this._place.minute !== null || this._place.from !== undefined);
  }

  /** Whether someone scrolled the hours to where they are. */
  get hourScrolled(): boolean {
    return this._place !== null && this._place.minute !== null;
  }

  /**
   * Opens one day's hours at something drawn on them that someone was reading elsewhere. What isn't
   * on them, as an all-day event, leaves them where they are.
   *
   * @param item - The event or the to-do
   */
  bringItem(item: Element): void {
    const body = item.closest('.grid-day-body');
    const slot = daySlotOn(body);
    if (!body || slot?.kind !== 'time') return;
    const { top, height } = body.getBoundingClientRect();
    if (height <= 0) return;
    const share = (item.getBoundingClientRect().top - top) / height;
    const minute = Math.round(slot.startMin + share * (slot.endMin - slot.startMin));
    this.bringTo(getLocalDateKey(new Date(slot.timestamp)), minute);
    this.placeHours();
  }

  /**
   * Has a day's hours open at what someone was reading elsewhere, from its next draw on.
   *
   * @param day - The day, as `YYYY-MM-DD`
   * @param minute - The minute of the day it starts at
   */
  bringTo(day: string, minute: number): void {
    this._place = { key: day, minute: null, from: minute };
    this._seen = null;
  }

  /** Has the hours open anew at the next update, whatever someone scrolled them to. */
  placeAgain(): void {
    this._place = null;
    this._handledAt = -Infinity;
  }

  /** Makes up for what a press that has ended kept from being fitted or placed. */
  released(): void {
    if (!this._waits || this._host.held()) return;
    this._waits = false;
    this.fitBand();
    this.placeHours();
  }

  /**
   * Gives the all-day band as many rows as a third of the events area holds and two hours leave it,
   * and never fewer than one: what a day has besides its hours is hidden only where there is no room for it, and never
   * leaves the hours without theirs. Two rows may take more than the third, where the hours keep
   * their two: the last is a busy day's "+N more", which with one row would stand there alone. Only in an area whose height its content doesn't decide, and
   * not under a hand moving an event, whose hour would move with the rows over it.
   *
   * Counted in the tallest row the band has had for these days at this size, until something is
   * added or goes, never in the tallest
   * one drawn now: a to-do's row is taller than a banner's, and where the rows let in decided the
   * height, a to-do could leave for want of room, and come back for the room it left, without end.
   */
  fitBand(): void {
    if (this._host.held()) {
      this._waits = true;
      return;
    }
    const area = this._area;
    const band = area?.querySelector<HTMLElement>('.grid-allday-band');
    this.fitHead();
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
    const { tracks, gap, around } = bandRows(band);
    // A single row that holds everything fits whatever the height becomes.
    const single = tracks.length < 2 && !band.querySelector('.grid-more');
    this._watch(single ? null : band, area);
    if (single || area.clientHeight <= 0) return;
    const drawn = Math.max(...tracks);
    if (!Number.isFinite(drawn)) return;
    const config = this._host.config();
    const days = [...area.querySelectorAll('.grid-day-body')].map((day) => {
      const slot = daySlotOn(day);
      return slot?.kind === 'time' ? new Date(slot.timestamp) : null;
    });
    // The size the rows' text is given, never a row's own: a banner of a calendar with a text scale
    // comes and goes with the rows, and what it had measured went with it, without end.
    const style = getComputedStyle(area);
    const size = style.getPropertyValue('--calendar-card-font-size-event');
    const key = [
      ...days.map((day) => day && getLocalDateKey(day)),
      area.clientWidth,
      style.fontSize,
      size,
      days[0] && this._host.holds(days[0], days.length),
    ].join();
    const was = this._row;
    const row = Math.max(drawn, was?.key === key && was.config === config ? was.px : 0);
    this._row = { key, config, px: row };
    // No row at the cost of the two hours: with one they have them, or the dates give way (`fitHead`).
    const head = area.querySelector<HTMLElement>('.grid-head')?.offsetHeight ?? 0;
    const fits = (px: number) => Math.floor((px - around + gap) / (row + gap));
    const beside = fits(area.clientHeight - head - HOURS_KEPT);
    const rows = Math.max(1, Math.min(beside, Math.max(2, fits(area.clientHeight * BAND_SHARE))));
    if (rows === this.rows) return;
    // Every row is drawn, and has room: drawn again it would be the same.
    const whole = tracks.length <= rows && !band.querySelector('.grid-more');
    this.rows = rows;
    if (!whole) this._host.requestUpdate();
  }

  /**
   * Has the dates and the band take one line together where a height a host or the author set leaves
   * less than two hours under them, and both again once it does. Told from what they took at full
   * height, for these days at this width, so nothing the one line changes can bring them back.
   *
   * After every update, and whenever the area or what is over the hours changes its size.
   */
  fitHead(): void {
    if (this._host.held()) {
      this._waits = true;
      return;
    }
    const low = this._isLow();
    if (low === this.low) return;
    this.low = low;
    this._host.requestUpdate();
  }

  private _isLow(): boolean {
    const area = this._area;
    const head = area?.querySelector<HTMLElement>('.grid-head');
    if (!area || !head || area.clientHeight <= 0 || !this._host.heightGiven()) return false;
    const config = this._host.config();
    const drawnLow = head.closest('.grid-low') !== null;
    const days = area.querySelectorAll('.grid-day-body').length;
    const key = `${days} ${area.clientWidth} ${head.querySelector('.grid-day-undated') !== null}`;
    const was = this._whole?.key === key && this._whole.config === config ? this._whole : undefined;
    const band = area.querySelector<HTMLElement>('.grid-allday-band');
    if (!drawnLow) {
      const rows = band ? bandRows(band) : null;
      const row = rows ? Math.max(0, ...rows.tracks) + rows.around : (was?.row ?? 0);
      this._whole = { key, config, head: head.offsetHeight, row };
    } else if (!was) {
      return false;
    }
    const whole = this._whole!;
    // One line gives nothing back where the dates take none, as under a day the heading names.
    if (whole.head <= ONE_LINE) return false;
    const held = drawnLow ? head.querySelector('.grid-more') !== null : band !== null;
    const over = whole.head + (held ? whole.row || ONE_LINE : 0);
    return area.clientHeight < over + HOURS_KEPT + (drawnLow ? BACK_AT : 0);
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

  private readonly _handled = (): void => {
    this._handledAt = performance.now();
  };

  /**
   * Keeps a scroll someone made. The browser scrolls too: hours that get shorter for a moment, as
   * while a header is measured, take the end of the scroll with them, and one that brings focus into
   * view is over once focus moves on. Neither is anyone's place.
   */
  private readonly _scrolled = (): void => {
    const seen = this._seen;
    if (!seen?.area.isConnected || !this._place) return;
    const { area } = seen;
    const top = area.scrollTop;
    const most = area.scrollHeight - area.clientHeight;
    const theirs = performance.now() - this._handledAt < HAND_MS;
    if (Math.abs(top - seen.top) <= 1 || !(theirs || this._host.showsPick())) return;
    // Cut short by an area that has less to scroll, whatever a hand did just before.
    if (seen.top > most && top >= most - 1) return;
    if (theirs) this._handled();
    seen.top = top;
    // At the very top it is what stands over the hours that is read.
    this._place.minute = top > 0 ? minuteAtTop(seen) : -Infinity;
    this._follow(false);
    if (this._focusOut()?.out !== 0) this._inView = null;
  };

  /** Focus that comes to something out of view, as from a panel that closes, brings it into view. */
  private readonly _focused = (event: Event): void => {
    this._inView = event.target as Element;
    this._keepFocusInView();
  };

  /** Hears the hands on the events area. */
  private _hear(area: HTMLElement | null): void {
    const was = this._heard;
    if (was === area) return;
    for (const type of HANDS) was?.removeEventListener(type, this._handled);
    was?.removeEventListener('scroll', this._scrolled);
    was?.removeEventListener('focusin', this._focused);
    was?.style.removeProperty('overflow-anchor');
    this._heard = area;
    for (const type of HANDS) area?.addEventListener(type, this._handled, { passive: true });
    area?.addEventListener('scroll', this._scrolled, { passive: true });
    area?.addEventListener('focusin', this._focused);
    // What is put in place here would be moved again by the browser, which keeps still what the rows
    // pinned over the hours cover.
    area?.style.setProperty('overflow-anchor', 'none');
  }

  private _follow(follows: boolean): void {
    if (this.followsNow === follows) return;
    this.followsNow = follows;
    this._host.followed();
  }

  /**
   * Puts one day's hours where it is worth reading from, where they scroll: today an hour before now,
   * and on with it, any other day at its first timed event. An hour someone scrolled to is kept for as
   * long as no other day is shown alone, whatever comes and goes over the hours, takes the area's place
   * or is shown in between. Nothing moves under a hand that may move an event. Several days open at
   * their first hour.
   *
   * After every update, and once the rows over the hours are pinned or their size changed.
   */
  placeHours(): void {
    const area = this._area;
    const bodies = area?.querySelectorAll<HTMLElement>('.grid-day-body') ?? [];
    const slot = daySlotOn(bodies[0]);
    if (!area || bodies.length !== 1 || slot?.kind !== 'time') {
      this._hear(null);
      this._leaveDay(area);
      this.placesHours = false;
      this._follow(false);
      return;
    }
    const { clientHeight } = area;
    if (this._host.held()) {
      this._waits = true;
      return;
    }
    if (clientHeight <= 0) return;
    const day = new Date(slot.timestamp);
    const key = getLocalDateKey(day);
    const same = this._place?.key === key;
    // Before what moved the hours is read: a scroll the browser hasn't told of yet.
    if (same && this._seen?.area === area) this._scrolled();
    if (!same) this._place = { key, minute: null };
    const most = area.scrollHeight - clientHeight;
    this.placesHours = most > 0;
    // All of it was in view while there was nothing to scroll, and nobody heard where focus went.
    if (most > 0 && this._fitted === area) this._inView = this._host.focusedInCard();
    this._fitted = most > 0 ? null : area;
    this._hear(this.placesHours ? area : null);
    const [body] = bodies;
    const scale = drawnScale(area);
    const perMinute = body.offsetHeight / (slot.endMin - slot.startMin);
    const was = area.scrollTop;
    const seen: HoursSeen = {
      area,
      from:
        (body.getBoundingClientRect().top - area.getBoundingClientRect().top) / scale -
        area.clientTop +
        was,
      perMinute,
      startMin: slot.startMin,
      top: was,
    };
    const pinned = computedPx(area.style.getPropertyValue(PINNED_HEAD_HEIGHT_PROPERTY));
    const { minute } = this._place!;
    const wanted =
      minute === null
        ? this._opening(body, seen, day, pinned, clientHeight)
        : seen.from + (minute - slot.startMin) * perMinute;
    const top = Math.max(0, Math.min(most, wanted));
    const shown = this._focusOut();
    if (Math.abs(top - was) > 1 && !(same && shown?.out === 0 && shown.outAfter(top - was))) {
      area.scrollTop = top;
      seen.top = area.scrollTop;
    }
    this._seen = seen;
    if (same) this._keepFocusInView();
    if (this._focusOut()?.out === 0) this._inView = this._host.focusedInCard();
    this._follow(!this.hourRead && this.placesHours && Zone.sameDay(day, new Date()));
  }

  /** Takes back the scroll the hours of one day had, as several days open at their first hour. */
  private _leaveDay(area: HTMLElement | null): void {
    if (area && this._seen?.area === area) area.scrollTop = 0;
    this.leaveScroll();
  }

  /** Leaves the area where it is scrolled to: the days behind an opened one have theirs back. */
  leaveScroll(): void {
    this._seen = null;
    this._fitted = null;
  }

  /** How far down the area the hours open, in pixels. */
  private _opening(
    body: HTMLElement,
    seen: HoursSeen,
    day: Date,
    pinned: number,
    height: number,
  ): number {
    const now = new Date();
    const today = Zone.sameDay(day, now);
    const from = this._place?.from;
    const first = Math.min(
      ...[...body.querySelectorAll<HTMLElement>('.grid-event:not(.grid-new-event *)')].map(
        (event) => Grid.blockSpanPct(event).top,
      ),
    );
    const until = from ?? (today ? Grid.minutesFromMidnight(now) : null);
    const at =
      until === null ? (first / 100) * body.offsetHeight : (until - seen.startMin) * seen.perMinute;
    const lead = Math.min(
      (today && from === undefined ? LEAD_MINUTES.now : LEAD_MINUTES.event) * seen.perMinute,
      (height - pinned) * LEAD_SHARE,
    );
    // From the first hour on, what stands over the hours is in view as well, where it leaves room.
    if (!Number.isFinite(at) || at < 0 || (at <= lead && seen.from + at + LINE <= height)) return 0;
    return seen.from - pinned + at - lead - LEAD_ROOM;
  }

  /**
   * How far what has the keyboard's focus is out of view, under the rows pinned over the hours or past
   * the area's end: negative above, positive below, 0 in view.
   *
   * @returns That, and whether it would be after a scroll; null where the hours hold no such focus
   */
  private _focusOut(): { out: number; outAfter(by: number): boolean } | null {
    const area = this._area;
    const focus = this._host.focusedInCard();
    if (!area || !focus?.matches(':focus-visible') || !area.contains(focus)) return null;
    // One drawn over the header is in view wherever the hours stand.
    if (focus.classList.contains('key-control')) return null;
    if (focus.closest('[data-pinned]')) return { out: 0, outAfter: () => false };
    const scale = drawnScale(area);
    const from = area.getBoundingClientRect().top;
    const box = focus.getBoundingClientRect();
    const start = (box.top - from) / scale;
    const end = (box.bottom - from) / scale;
    const pinned = computedPx(area.style.getPropertyValue(PINNED_HEAD_HEIGHT_PROPERTY));
    // Half a line of it says which one it is.
    const part = Math.min(LINE, end - start) / 2;
    const out = (by: number): number => {
      if (end - by < pinned + part) return start - by - pinned;
      return start - by > area.clientHeight - part ? end - by - area.clientHeight : 0;
    };
    return { out: out(0), outAfter: (by) => out(by) !== 0 };
  }

  /** Brings what has the keyboard's focus back where something else than a hand took it from view. */
  private _keepFocusInView(): void {
    const seen = this._seen;
    const shown = this._focusOut();
    if (!seen || !shown?.out || this._inView !== this._host.focusedInCard()) return;
    seen.area.scrollTop += shown.out + Math.sign(shown.out) * LEAD_ROOM;
    seen.top = seen.area.scrollTop;
  }
}
