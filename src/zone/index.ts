/**
 * `zone.js`, the card's time-zone engine (backlog item 900), loaded only by a card that must draw
 * in a zone other than the browser's: Home Assistant's profile asks for the server's zone, and the
 * browser runs in another (`utils/zone-loader.ts`). Nothing here imports the card at run time.
 */

import { createZoneEngine } from './engine';
import type { ZoneModule } from './types';

/** Rewritten to the package version by the build, as `constants.ts` is. */
const STAMP = { CURRENT: 'vPLACEHOLDER' };

/** The card version this file was built with; the card refuses any other. */
export const VERSION: string = STAMP.CURRENT;

export { createZoneEngine };

// Held to the shape the card imports.
({ VERSION, createZoneEngine }) satisfies ZoneModule;
