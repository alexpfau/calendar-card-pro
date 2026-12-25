/**
 * What the modules that keep a device's choices share: the device's storage, one text for two equal
 * configurations, and the fingerprint v7 kept choices under. The choices themselves are in
 * `card-memory.ts`, and what each one is about in `device-choices.ts`.
 *
 * Storage is optional everywhere. A browser that refuses it — private mode, a full quota, a policy —
 * leaves a choice in memory for as long as the page lives, and nothing else changes.
 */

import { hashString, isConfigBlock } from './helpers';

/**
 * What a stored `only` holds for the filter's Not assigned: a key no calendar, list or identity
 * can have, since every one of theirs is an entity id or `identity:<id>`.
 */
export const ONLY_UNASSIGNED = '@unassigned';

/** The part of `Storage` that is used, so a test can hand over any stand-in. */
export type ChoiceStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

//-----------------------------------------------------------------------------
// FINGERPRINT
//-----------------------------------------------------------------------------

/**
 * JSON with every object's keys in sorted order, arrays left in theirs.
 *
 * Key order carries no meaning in a configuration, but `JSON.stringify` keeps it, and the
 * editor and Home Assistant both rebuild objects. Sorting makes two equal configurations
 * one string however they were assembled; array order is kept because it does carry
 * meaning — the order of `entities` is the order calendars are drawn and deduplicated in.
 *
 * @param value - A configuration or any part of one
 * @returns Canonical JSON text
 */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => (item === undefined ? 'null' : canonicalJson(item))).join(',')}]`;
  }

  if (isConfigBlock(value)) {
    const members = Object.keys(value)
      .filter((key) => value[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`);
    return `{${members.join(',')}}`;
  }

  return JSON.stringify(value) ?? 'null';
}

/**
 * Identifies a card's configuration as v7 did, to find what it kept (`choice-carry.ts`). Two that
 * differ only in `calendar.an` and `calendar.c0` have the same one, so nothing new is kept by it.
 *
 * Taken from the configuration exactly as Home Assistant hands it to `setConfig`, before
 * defaults are merged in, so a default changing in a later release does not reset anyone.
 * Everything in it counts, the dashboard's own layout keys included.
 *
 * @param config - Raw configuration
 * @returns A short fingerprint
 */
export function configFingerprint(config: unknown): string {
  const text = canonicalJson(config);
  return `${hashString(text)}${text.length.toString(36)}`;
}

//-----------------------------------------------------------------------------
// STORAGE
//-----------------------------------------------------------------------------

/**
 * This device's `localStorage`, or null when the browser will not provide it.
 *
 * Reading the property itself can throw — Safari does with storage blocked — so the access
 * is inside the guard too.
 *
 * @returns Storage, or null
 */
export function deviceStorage(): ChoiceStorage | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    return null;
  }
}
