/** Whose an event is, as Year draws it: a face on every one, since a mark has nothing else to show. */

import type { CalendarEventData, Config, Hass } from '../config/types';
import { profileAvatar, profileById, resolveAvatar } from '../rendering/avatar';
import type { AvatarData } from '../todos/avatar';
import { calendarName } from '../utils/calendar-names';

/**
 * The faces an event is drawn with: its profile's, and each other profile's a merge drew it for. A
 * calendar that turns faces off (`show_avatar: false`) and a profile without one draw theirs here
 * all the same, as the initials of the name in the event's color.
 *
 * @param event - The event
 * @param color - The color it is drawn in
 * @param config - The card's configuration
 * @param language - The card's language
 * @param hass - Home Assistant
 * @returns The faces, its own profile's first, at least one
 */
export function yearFaces(
  event: CalendarEventData,
  color: string,
  config: Config,
  language: string,
  hass?: Hass | null,
): AvatarData[] {
  const merged = event._mergedFrom?.map((from) => from.config) ?? [];
  const owners = new Set(
    [event._matchedConfig, ...(merged.length > 1 ? merged : [])].map((entry) => entry?._ownerId),
  );
  const faces = [...owners].flatMap((id) => {
    const profile = profileById(id, config);
    if (!profile) return [];
    const face = profileAvatar(profile, config, hass, language);
    return [face ?? profileAvatar({ ...profile, avatar: undefined }, config, hass, language)!];
  });
  if (faces.length > 0) return faces;
  const name = calendarName(event._entityId ?? '', config, hass);
  return [resolveAvatar({ name, color }, hass, language)!];
}
