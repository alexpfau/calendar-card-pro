/**
 * The Home Assistant versions to-do lists need (spec §3.8): reading from 2023.12, when
 * `todo/item/subscribe` arrived, and writing from 2024.1, the first release that clears a field
 * with `null`. Versions compare numerically by year, month and patch, never as strings, since
 * `"2024.10"` sorts before `"2024.9"` as text.
 */

import type { Hass } from '../config/types';

/** A Home Assistant version as year, month and patch. */
export type Version = readonly [year: number, month: number, patch: number];

/** The first version with `todo/item/subscribe`. */
export const READS_FROM: Version = [2023, 12, 0];

/** The first version that clears a due or notes with `null`. */
export const WRITES_FROM: Version = [2024, 1, 0];

/**
 * Reads a version such as `2024.1.0`, `2026.11.0b3` or `2025.12.0.dev0`.
 *
 * @param value - `hass.config.version`, whatever it holds
 * @returns The version, or null where it is missing or cannot be read
 */
export function parseVersion(value: unknown): Version | null {
  if (typeof value !== 'string') return null;
  const match = /^(\d{4})\.(\d{1,2})(?:\.(\d+))?/.exec(value.trim());
  if (!match) return null;
  const month = Number(match[2]);
  if (month < 1 || month > 12) return null;
  return [Number(match[1]), month, Number(match[3] ?? 0)];
}

/**
 * Whether a version is at least another, by year, then month, then patch.
 *
 * @param version - The version
 * @param floor - The version it must reach
 * @returns Whether it does
 */
export function atLeast(version: Version, floor: Version): boolean {
  for (let index = 0; index < 3; index += 1) {
    if (version[index] !== floor[index]) return version[index] > floor[index];
  }
  return true;
}

/**
 * Whether lists may be written to: Home Assistant is known to be 2024.1 or later and a way to
 * send exists. An unknown or unreadable version reads, but never writes (fails closed).
 *
 * @param hass - Home Assistant
 * @returns Whether writes are allowed
 */
export function canWrite(hass: Hass | undefined): boolean {
  const version = parseVersion(hass?.config?.version);
  return (
    !!version &&
    atLeast(version, WRITES_FROM) &&
    (typeof hass?.callWS === 'function' ||
      typeof hass?.connection?.sendMessagePromise === 'function')
  );
}
