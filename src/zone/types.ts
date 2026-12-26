/**
 * What the time-zone engine in `zone.js` gives the card (backlog item 900).
 *
 * Types only: the card, the editor and `zone.js` each import this with `import type`, so it adds
 * nothing to any bundle and keeps `zone.js` free of the card's code (`zoneGraph` in
 * `rollup.config.mjs`).
 */

/** A wall-clock reading in a zone, as the local `Date` getters would give it there. */
export interface WallFields {
  readonly year: number;
  /** 0 for January, as `Date` counts. */
  readonly month: number;
  readonly date: number;
  /** 0 for Sunday. */
  readonly day: number;
  readonly hours: number;
  readonly minutes: number;
  readonly seconds: number;
  readonly milliseconds: number;
}

/** One IANA zone, read and built through `Intl`. */
export interface ZoneEngine {
  /** The zone's name as `Intl` resolves it. */
  readonly name: string;
  /**
   * The zone's offset from UTC at a moment, in exact milliseconds, east positive: what the wall
   * clock reads minus the moment, so seconds of local mean time survive. NaN for an invalid moment.
   */
  offset(instant: number): number;
  /** The wall clock at a moment; NaN fields for an invalid moment. */
  fields(instant: number): WallFields;
  /**
   * The moment the wall clock reads a time, given as that reading taken as UTC: what `Date.UTC`
   * returns for its fields. A time the clock skips is pushed forward by the gap and a time it reads
   * twice is the first, as the local `Date` constructor resolves both. NaN for NaN.
   */
  instant(wall: number): number;
}

/** What `zone.js` exports. */
export interface ZoneModule {
  /** The card version it was built with; the card refuses another. */
  readonly VERSION: string;
  /** The engine for a zone, or null where `Intl` does not know it. */
  createZoneEngine(name: string): ZoneEngine | null;
}
