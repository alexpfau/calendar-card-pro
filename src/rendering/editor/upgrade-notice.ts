/**
 * The upgrade into v8's shape as the editor runs it: the card, and what its author is still to be told
 * about who can read an event (`hidden-details.ts`). DOM-free.
 */

import { type DetailField, hiddenDetails, toldBefore } from './hidden-details';
import { migrate } from '../../config/v8/migrate';
import { isConfigBlock } from '../../utils/helpers';

/** What an old entry is known by for the length of an upgrade. */
const MARK = '_hides_details';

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
  const told = toldBefore(raw) ? [] : hiddenDetails(raw);
  if (told.length === 0) return { config, hidden: [] };
  // Which entry is which shows by a mark of its own, carried through the upgrade beside it.
  const entries = new Set(told.map(({ entry }) => entry));
  const entities = (raw.entities as unknown[]).map((entity, at) =>
    entries.has(at) && isConfigBlock(entity) ? { ...entity, [MARK]: true } : entity,
  );
  const { profiles } = migrate({ ...raw, entities });
  return {
    config,
    hidden: (Array.isArray(profiles) ? (profiles as unknown[]) : []).flatMap((held, profile) => {
      const calendars = isConfigBlock(held) ? held.calendars : undefined;
      return hiddenDetails({ entities: calendars })
        .filter(({ entry }) => (calendars as Record<string, unknown>[])[entry][MARK] === true)
        .map(({ entry, fields }) => ({ profile, calendar: entry, fields }));
    }),
  };
}
