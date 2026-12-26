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
import { calendarName } from '../utils/calendar-names';
import { entityColors } from '../utils/entity-colors';
import {
  calendarEntityIds,
  getEntityAccentColorWithOpacity,
  resolveEntityLabel,
} from '../utils/events';
import { isGlyphLabel, resolveLabelType } from '../utils/helpers';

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
  /** Its calendar by name, or each of them; '' on a card with one calendar alone. */
  readonly whose: string;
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
    return { color, faces, icon: own ?? faces[0], whose: this._whose(event) };
  }

  private _whose({ _entityId, _mergedFrom }: CalendarEventData): string {
    if (calendarEntityIds(this._config.entities).length < 2) return '';
    const ids = _mergedFrom?.map(({ entityId }) => entityId) ?? [_entityId ?? ''];
    const names = ids.filter(Boolean).map((id) => calendarName(id, this._config, this._hass));
    return [...new Set(names)].join(getTranslations(this._language).separator);
  }
}
