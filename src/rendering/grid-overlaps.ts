/**
 * Events that share a day's column in Grid: what each needs to be read, which decides how many are drawn
 * side by side and how many a "+N" stands for (`utils/grid.ts` › `layoutLanes`), and where the
 * keyboard's focus goes as an event becomes part of a count, or a count an event.
 */

import * as Activation from './activation';
import { entryAvatar } from './avatar';
import * as TextScale from './text-scale';
import type { TodoGridMark } from './todo-seam';
import * as Types from '../config/types';
import * as EventUtils from '../utils/events';
import * as Grid from '../utils/grid';
import {
  type OverlapScale,
  countWidthPx,
  overflowStripPct,
  titleWidthPx,
} from '../utils/grid-overflow-strip';
import * as Helpers from '../utils/helpers';
import * as Zone from '../utils/zone';

/** What a grid's overlaps are laid out by. */
export interface OverlapMeasures {
  /** The scale it is drawn at, null until it was measured. */
  scale: OverlapScale | null;
  /** Whether any of its events had to share a column, so that another scale draws them another way. */
  shares: boolean;
}

/** The lane an event is drawn in: what its header shows, which its events leave out. */
interface LaneShown {
  readonly avatar?: { readonly profile?: string };
  readonly labels: ReadonlyArray<{ readonly value: string }>;
}

/** What a day's width is shared among: an event, or a timed to-do in its marker. */
export interface OverlapItem extends Grid.LaneInput {
  readonly event?: Types.CalendarEventData & Grid.LaneInput;
  readonly mark?: TodoGridMark;
}

/** A to-do's ring in pixels: 0.85 of the font size that makes its marker 1.6em tall. */
export const ringPx = ({ height }: TodoGridMark): number => 0.53 * height;

/** What its circle takes across with its gaps: one is never left out for its title. */
export const circlePx = (mark: TodoGridMark): number => Math.max(26, ringPx(mark) + 6);

/** What an avatar takes before a title with the gap after it, and each one more overlapping it. */
const AVATAR_EM = { first: 1.22, more: 0.7 } as const;

/** The same of an icon, an emoji or a picture, and the most a label of words is counted at. */
const LABEL_EM = { picture: 1.45, letter: 0.6, most: 2.5 } as const;

/**
 * How much stands before an event's title on its line, in its font size. From the event and the
 * configuration alone, so an event nobody has drawn yet counts what it would draw. A private event's
 * lock isn't counted: it gives way where its title needs the room (`fitCompactGridTitles`).
 *
 * @param event - The event
 * @param config - Card configuration, resolved for grid view
 * @param lane - The lane it is drawn in, if its header names it
 * @returns The width, in ems
 */
export function leadEm(
  event: Types.CalendarEventData,
  config: Types.Config,
  lane?: LaneShown,
): number {
  if (config.show_labels === false) return 0;
  const merged = (event._mergedFrom?.length ?? 0) > 1 ? event._mergedFrom! : [];
  const entries = [
    { entityId: event._entityId, config: event._matchedConfig },
    ...merged.map((calendar) => ({ entityId: calendar.entityId, config: calendar.config })),
  ];
  const faces = new Set<string>();
  const labels = new Map<string, number>();
  for (const entry of entries) {
    if (entryAvatar(entry.config, config)) faces.add(entry.config?._ownerId ?? '');
    const own = { ...event, _entityId: entry.entityId, _matchedConfig: entry.config };
    const raw = EventUtils.getEntityLabel(entry.entityId, config, own);
    const type = EventUtils.getEntitySetting(entry.entityId, 'label_type', config, own);
    for (const value of Helpers.labelParts(raw)) {
      const drawn = Helpers.resolveLabelType(value, type);
      if (drawn === 'none') continue;
      labels.set(
        value,
        drawn === 'text'
          ? Math.min(LABEL_EM.most, value.length * LABEL_EM.letter)
          : LABEL_EM.picture,
      );
    }
  }
  if (lane?.avatar?.profile !== undefined) faces.delete(lane.avatar.profile);
  else if (lane?.labels.length === 1) labels.delete(lane.labels[0].value);
  return (
    (faces.size > 0 ? AVATAR_EM.first + (faces.size - 1) * AVATAR_EM.more : 0) +
    [...labels.values()].reduce((sum, width) => sum + width, 0)
  );
}

/**
 * What the events of a column, or of a lane of it, are shared out by, as shares of its width.
 *
 * @param scale - The scale measured, or null before it was
 * @param band - The visible band
 * @param config - Card configuration, resolved for grid view
 * @param lanes - How many lanes the column is divided into, 1 for none
 * @param lane - The lane, if its header names it
 * @returns The strip's preferred width, and what is needed to read an event and a count
 */
export function overlapWidths(
  scale: OverlapScale | null,
  band: Grid.GridBand,
  config: Types.Config,
  lanes: number,
  lane?: LaneShown,
): {
  stripPct: number;
  readable?: Grid.ReadableWidths<OverlapItem>;
} {
  if (!scale) return { stripPct: Infinity };
  const share = (px: number) => (px / scale.dayPx) * 100 * lanes;
  return {
    stripPct: overflowStripPct(scale) * lanes,
    readable: {
      lanePct: ({ event, mark }) => {
        if (event) {
          const minutes =
            Math.min(event.endMin, band.endMin) - Math.max(event.startMin, band.startMin);
          const font = scale.titlePx * TextScale.textScaleOf(event, config);
          return share(titleWidthPx(font, minutes * scale.minutePx, leadEm(event, config, lane)));
        }
        return mark ? share(circlePx(mark)) : 0;
      },
      stripPct: (count) => share(countWidthPx(scale, count)),
    },
  };
}

/**
 * How large a strip's count is drawn, as a share of its own size: whole in its own column, smaller
 * where the strip has no room for it.
 *
 * @param scale - The scale measured, or null before it was
 * @param widthPct - The strip's width, as a percentage of the column
 * @param count - How many events it stands for
 * @returns The share, 1 where it fits
 */
export function countScale(scale: OverlapScale | null, widthPct: number, count: number): number {
  if (!scale) return 1;
  return Math.min(1, ((widthPct / 100) * scale.dayPx) / countWidthPx(scale, count));
}

/** A count's button, which carries the events it stands for. */
interface CountButton extends HTMLElement {
  calendarCardHidden?: ReadonlyArray<Types.CalendarEventData>;
}

const COUNT = '.grid-event-overflow-label';

/**
 * Which event it is, however it is drawn: by its calendar's own id for it, else its title, and when it
 * begins and ends, as two at one time can read alike.
 */
const keyOf = (event: Types.CalendarEventData): string => {
  const { uid, recurrence_id } = event._source ?? event;
  return JSON.stringify([
    event._entityId,
    uid ?? event.summary,
    recurrence_id,
    event.start.dateTime,
    event.end.dateTime,
  ]);
};

/** The day a part of a column stands on. */
const dayOf = (part: Element): number | undefined => {
  const slot = Activation.daySlotOn(part.closest('.grid-day-body'));
  return slot?.kind === 'time' ? slot.timestamp : undefined;
};

/** What a place for lost focus is found with. */
export interface FocusDateHost {
  /** Takes focus to the card itself. */
  focusCard(): void;
  renderRoot(): HTMLElement | DocumentFragment | undefined;
}

/** What the focus asks of the card. */
export interface OverlapFocusHost extends FocusDateHost {
  focusedInCard(): Element | null;
  /** Whether nothing on the page has focus. */
  focusLost(): boolean;
  /** Whether a page turned to has a place of its own for what had focus. */
  passesOn(part: Element): boolean;
}

/**
 * Takes the focus of what went, with nothing drawn in its place, to its day's date where a press on
 * that does something, else another day's, else the title, else the card.
 *
 * @param host - The card
 * @param day - A moment of the day, if it is known
 */
export function focusDate(host: FocusDateHost, day?: number): void {
  const root = host.renderRoot();
  const dates = [
    ...(root?.querySelectorAll<HTMLElement>('.grid-head :is(.day-add-button, .day-opens-apart)') ??
      []),
  ];
  const next =
    dates.find((date) => {
      const at = Activation.dayAddOn(date);
      return at !== undefined && day !== undefined && Zone.sameDay(new Date(at), new Date(day));
    }) ??
    dates[0] ??
    root?.querySelector<HTMLElement>('.toolbar-month-button');
  if (next) next.focus({ preventScroll: true });
  else host.focusCard();
}

/**
 * Keeps the keyboard's focus on an event as it joins a count, and on what a count stood for as that is
 * drawn again: by the day and the event, as either can come and go with the card's width.
 */
export class OverlapFocus {
  constructor(private readonly _host: OverlapFocusHost) {}

  private _held: {
    readonly part: Element;
    readonly day: number | undefined;
    readonly keys: ReadonlyArray<string>;
  } | null = null;

  /** The count focus went to with an event that joined it, which it goes back to if it can. */
  private _joined: { readonly part: Element; readonly key: string } | null = null;

  /** Before every update: what has focus. */
  beforeDraw(): void {
    const part = this._host.focusedInCard();
    this._held = part && this._read(part, dayOf(part));
  }

  /** After it: hands on the focus of an event or a count that went. */
  keep(): void {
    const held = this._held;
    this._held = null;
    if (!held) return;
    const focused = this._host.focusedInCard();
    // A count left standing may count others now.
    if (focused && (focused !== held.part || this._holds(focused, held.keys))) return;
    if (!focused && !this._host.focusLost()) return;
    if (this._focus(held) || focused || this._host.passesOn(held.part)) return;
    focusDate(this._host, held.day);
  }

  /**
   * Whether a count that left the page opened the Day Panel, and if so, focuses what stands for it, or
   * the day's date where nothing does.
   *
   * @param button - What the panel was opened from
   * @param day - The day it showed
   * @returns True where it was a count
   */
  keepAfterPanel(button: Element, day: number): boolean {
    const held = this._read(button, day);
    if (!held) return false;
    if (!this._focus(held)) focusDate(this._host, day);
    return true;
  }

  private _read(part: Element, day: number | undefined): typeof this._held {
    const keys = keysOn(part);
    const first = this._joined?.part === part ? this._joined.key : undefined;
    if (keys && first !== undefined && keys.includes(first)) keys.unshift(first);
    return keys && { part, day, keys };
  }

  private _holds(part: Element, keys: ReadonlyArray<string>): boolean {
    return keysOn(part)?.includes(keys[0]) ?? false;
  }

  /** Focuses what is drawn of one of the events, and says whether anything was. */
  private _focus({ day, keys }: NonNullable<typeof this._held>): boolean {
    const parts = [
      ...(this._host
        .renderRoot()
        ?.querySelectorAll<HTMLElement>(`.grid-event[tabindex], button${COUNT}`) ?? []),
    ].filter((part) => dayOf(part) === day);
    for (const key of keys) {
      const part = parts.find((each) => keysOn(each)?.includes(key));
      if (!part) continue;
      part.focus({ preventScroll: true });
      this._joined = { part, key };
      return true;
    }
    return false;
  }
}

/** The events a part of a column stands for: its own, or those a count holds. */
function keysOn(part: Element): string[] | null {
  const hidden = (part as CountButton).calendarCardHidden;
  // One of to-dos alone is theirs to hand on (`todos/calendar.ts`).
  if (hidden) return hidden.length > 0 ? hidden.map(keyOf) : null;
  const own = part.matches('.grid-event') ? Activation.tapTargetOn(part)?.event : undefined;
  return own ? [keyOf(own)] : null;
}
