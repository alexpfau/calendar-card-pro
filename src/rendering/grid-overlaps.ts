/**
 * Events that share a day's column in Grid: what each needs to be read, which decides how many are drawn
 * side by side and how many a "+N" stands for (`utils/grid.ts` › `layoutLanes`), and where the
 * keyboard's focus goes as an event becomes part of a count, or a count an event.
 */

import * as Activation from './activation';
import { entryAvatar } from './avatar';
import * as TextScale from './text-scale';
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

/** What an avatar takes before a title with the gap after it, and each one more overlapping it. */
const AVATAR_EM = { first: 1.22, more: 0.7 } as const;

/** The same of an icon, an emoji or a picture, and the most a label of words is counted at. */
const LABEL_EM = { picture: 1.45, letter: 0.6, most: 2.5 } as const;

/**
 * How much stands before an event's title on its line, in its font size. From the event and the
 * configuration alone, so an event nobody has drawn yet counts what it would draw.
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
  readable?: Grid.ReadableWidths<Types.CalendarEventData & Grid.LaneInput>;
} {
  if (!scale) return { stripPct: Infinity };
  const share = (px: number) => (px / scale.dayPx) * 100 * lanes;
  return {
    stripPct: overflowStripPct(scale) * lanes,
    readable: {
      lanePct: (event) =>
        share(
          titleWidthPx(
            scale.titlePx * TextScale.textScaleOf(event, config),
            (Math.min(event.endMin, band.endMin) - Math.max(event.startMin, band.startMin)) *
              scale.minutePx,
            leadEm(event, config, lane),
          ),
        ),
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

const keyOf = (event: Types.CalendarEventData): string =>
  [event._entityId, event.uid ?? event.summary, event.start.dateTime, event.end.dateTime].join(
    '\n',
  );

/** The day a part of a column stands on. */
const dayOf = (part: Element): number | undefined => {
  const slot = Activation.daySlotOn(part.closest('.grid-day-body'));
  return slot?.kind === 'time' ? slot.timestamp : undefined;
};

/** What the focus asks of the card. */
export interface OverlapFocusHost {
  focusedInCard(): Element | null;
  renderRoot(): HTMLElement | DocumentFragment | undefined;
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
    this._focus(held);
  }

  /**
   * Whether a count that left the page opened the Day Panel, and if so, focuses what stands for it.
   *
   * @param button - What the panel was opened from
   * @param day - The day it showed
   * @returns True where it was a count
   */
  keepAfterPanel(button: Element, day: number): boolean {
    const held = this._read(button, day);
    if (!held) return false;
    this._focus(held);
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

  private _focus({ day, keys }: NonNullable<typeof this._held>): void {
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
      return;
    }
  }
}

/** The events a part of a column stands for: its own, or those a count holds. */
function keysOn(part: Element): string[] | null {
  const hidden = (part as CountButton).calendarCardHidden;
  if (hidden) return hidden.map(keyOf);
  const own = part.matches('.grid-event') ? Activation.tapTargetOn(part)?.event : undefined;
  return own ? [keyOf(own)] : null;
}
