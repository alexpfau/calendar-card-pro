/**
 * The upgrade into v8's shape as the editor runs it: the card, and what its author is still to be told
 * about who can read an event (`hidden-details.ts`). DOM-free.
 */

import { type DetailField, hiddenDetails, toldBefore } from './hidden-details';
import { migrate } from '../../config/v8/migrate';
import { isConfigBlock } from '../../utils/helpers';

/** One calendar of a profile that hides a field the details show. */
export interface HiddenInProfile {
  /** The profile's place in `profiles`. */
  readonly profile: number;
  /** The calendar's place in the profile's `calendars`. */
  readonly calendar: number;
  /** What it hides, in `DETAIL_FIELDS` order. */
  readonly fields: ReadonlyArray<DetailField>;
}

/**
 * A card in v8's shape, and the calendars its author is still to be told about. Both are taken at
 * once, since the upgraded card says 8, whatever the old one said, and holds its calendars under
 * profiles.
 *
 * @param raw - The configuration as written
 * @returns The upgraded card, and each calendar on it by its new place
 */
export function upgradeWithNotice(raw: Readonly<Record<string, unknown>>): {
  readonly config: Readonly<Record<string, unknown>>;
  readonly hidden: ReadonlyArray<HiddenInProfile>;
} {
  const config = migrate(raw);
  // A calendar that was written under a profile already was written for these details.
  const old = new Set(
    (toldBefore(raw) ? [] : hiddenDetails(raw)).map(({ entry }) =>
      String((raw.entities as Record<string, unknown>[])[entry].entity).trim(),
    ),
  );
  if (old.size === 0) return { config, hidden: [] };
  const profiles = Array.isArray(config.profiles) ? (config.profiles as unknown[]) : [];
  return {
    config,
    hidden: profiles.flatMap((held, profile) =>
      isConfigBlock(held)
        ? hiddenDetails({ entities: held.calendars })
            .filter(({ entry }) =>
              old.has(String((held.calendars as Record<string, unknown>[])[entry].entity)),
            )
            .map(({ entry, fields }) => ({ profile, calendar: entry, fields }))
        : [],
    ),
  };
}
