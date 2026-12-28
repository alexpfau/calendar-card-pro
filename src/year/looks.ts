/**
 * How each calendar's events look in Year: their color, whose they are and the icon of what
 * repeats. Read once per calendar entry and draw, since a year holds hundreds of events of a few
 * entries, and told apart by value, so a year is drawn again only where one of them changed.
 */

import { yearFaces } from './faces';
import type { CalendarEventData, Config, EntityConfig, Hass } from '../config/types';
import { resolveAvatar } from '../rendering/avatar';
import type { AvatarData } from '../todos/avatar';
import { getTranslations } from '../translations/localize';
import { getCalendarDayDiff } from '../utils/dates';
import { entityColors } from '../utils/entity-colors';
import {
  allDayOverAt,
  getEntityAccentColorWithOpacity,
  resolveEntityLabel,
  retiresAllDay,
} from '../utils/events';
import { isGlyphLabel, resolveLabelType } from '../utils/helpers';
import { type HeldBy, heldBy } from '../utils/label-names';
import * as Zone from '../utils/zone';

/**
 * What Year draws of one event carries the event's calendar, set as a property and so without a trace
 * in the markup: the editor's Pick From Preview reads it, also while the card is edited and no event
 * can be pressed.
 */
export interface YearSourced extends Element {
  calendarCardSource?: string;
}

/** How an event looks. */
export interface EventLook {
  readonly color: string;
  /** Whose it is, one at least. */
  readonly faces: ReadonlyArray<AvatarData>;
  /** What stands for it where it repeats: its calendar's own icon, else its first face. */
  readonly icon: AvatarData;
  /** Whose it is, as its day's name says it. */
  readonly by: HeldBy;
}

/**
 * Whether an event is over though its last day is today, as its calendar's `allday_expires_at` has it
 * (backlog item 1035). The day itself is not over, and nothing of the year moves. On a card that sets no
 * such time the days alone say what is over.
 *
 * @param event - The event
 * @param config - How the card reads it
 * @returns True once it is, a timed one with its last day
 */
export function isOver(event: CalendarEventData, config: Config): boolean {
  if (!retiresAllDay(config)) return false;
  const { dateTime } = event.end;
  if (!dateTime) return allDayOverAt(event, config).getTime() <= Date.now();
  // One that ends at midnight has the day before for its last.
  const last = new Date(Zone.parse(dateTime).getTime() - 1);
  return getCalendarDayDiff(last, new Date()) > 0;
}

/** The looks of one draw. */
export class YearLooks {
  constructor(
    private readonly _config: Config,
    private readonly _language: string,
    private readonly _hass: Hass | null | undefined,
  ) {}

  private readonly _known = new Map<EntityConfig | string, EventLook>();
  /** A number for each entry an event was matched by; a rule makes one of its own. */
  private readonly _ids = new Map<unknown, number>();

  /**
   * An event's look.
   *
   * @param event - The event
   * @returns Its color, faces and icon
   */
  of(event: CalendarEventData): EventLook {
    // An event of several calendars is several people's, told apart by who they are.
    const key =
      (event._mergedFrom?.length ?? 0) > 1
        ? (event._mergedFrom ?? [])
            .map(({ config, entityId }) => `${this._id(config)} ${entityId}`)
            .concat(`${this._id(event._matchedConfig)}`)
            .join()
        : (event._matchedConfig ?? event._entityId ?? '');
    const known = this._known.get(key);
    if (known) return known;
    const look = this._read(event);
    this._known.set(key, look);
    return look;
  }

  private _id(entry: unknown): number {
    if (!this._ids.has(entry)) this._ids.set(entry, this._ids.size);
    return this._ids.get(entry)!;
  }

  /**
   * Whether everything a mark stands for is over ({@link isOver}).
   *
   * @param events - What it stands for
   * @returns False while one of them is still on
   */
  areOver(events: ReadonlyArray<CalendarEventData>): boolean {
    return events.every((event) => isOver(event, this._config));
  }

  /**
   * How many of some events are over, for what is drawn again only where that is another number.
   *
   * @param events - The events
   * @returns The number
   */
  countOver(events: ReadonlyArray<CalendarEventData>): number {
    return events.filter((event) => isOver(event, this._config)).length;
  }

  /** Everything read so far, as text two draws can be compared by. */
  get said(): string {
    return JSON.stringify([...this._known.values()]);
  }

  private _read(event: CalendarEventData): EventLook {
    const config = this._config;
    const hass = this._hass;
    const id = event._entityId;
    // Shared by two calendars or more it has the color for that, where the card names one.
    const shared = (event._mergedFrom?.length ?? 0) > 1 ? config.duplicate_accent_color : undefined;
    const color =
      shared || getEntityAccentColorWithOpacity(id, config, undefined, event, entityColors(), hass);
    const faces = yearFaces(event, color, config, this._language, hass);
    const label = resolveEntityLabel(id, config, event, hass);
    const type = label && resolveLabelType(label, event._matchedConfig?.label_type);
    const isPicture = type === 'icon' || type === 'image' || (type && isGlyphLabel(label!));
    const own = isPicture
      ? resolveAvatar({ name: faces[0].name, avatar: label, color }, hass, this._language)
      : undefined;
    const { separator } = getTranslations(this._language);
    const by = heldBy(event, config, hass, separator);
    return { color, faces, icon: own ?? faces[0], by };
  }
}
