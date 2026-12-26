/**
 * Return to Start, on Taps & Refresh (`idle_return`): what its controls show for a stored value and
 * what they write, with no DOM.
 *
 * On Which Devices is never picked for the author, since a phone that shows a wall's card must not
 * start over because nobody was asked. Only Some without a condition names no device either, so it is
 * the editor's to remember until there is one, and nothing is written.
 */

import type { FieldId } from './field-index';
import { RETURN_PARTS, readIdleReturn } from '../../config/idle-return';
import * as Helpers from '../../utils/helpers';
import { restrictsNothing } from '../../utils/visibility';

export const RETURN_MINUTES_FIELD: FieldId = 'actions:idle_return.minutes';
export const RETURN_PARTS_FIELD: FieldId = 'actions:idle_return.to';
export const RETURN_DEVICES_FIELD: FieldId = 'actions:idle_return.devices';

/** On Which Devices' two answers, in the order they are offered. */
export const RETURN_DEVICES = ['all', 'some'] as const;
export type ReturnDevices = (typeof RETURN_DEVICES)[number];

/**
 * Whether the minutes are ones the card goes by, so what returns and where is worth asking.
 *
 * @param minutes - `idle_return.minutes`
 * @returns `true` for a whole number of at least 1
 */
export function returnsAfter(minutes: unknown): boolean {
  return typeof readIdleReturn({ minutes, devices: 'all' }) === 'object';
}

/** Whether `devices` holds conditions, one or a list. */
export function holdsConditions(devices: unknown): boolean {
  return Array.isArray(devices) ? devices.length > 0 : Helpers.isConfigBlock(devices);
}

/**
 * Which answer On Which Devices shows.
 *
 * @param devices - `idle_return.devices` as stored
 * @param some - Whether Only Some was picked and has no condition yet
 * @returns The answer, or undefined while none is picked
 */
export function devicesPicked(devices: unknown, some: boolean): ReturnDevices | undefined {
  if (devices === 'all') return 'all';
  return some || holdsConditions(devices) ? 'some' : undefined;
}

/**
 * Whether there are minutes and no device goes by them yet, which Return After says where they are
 * typed.
 *
 * @param block - `idle_return` as stored
 * @returns `true` while nothing would return for that reason
 */
export function waitsForDevice(block: Readonly<Record<string, unknown>>): boolean {
  return returnsAfter(block.minutes) && block.devices !== 'all' && !holdsConditions(block.devices);
}

/**
 * The lines under On Which Devices, by string key.
 *
 * @param devices - `idle_return.devices` as stored
 * @param state - Whether Only Some was picked and has no condition yet; whether Home Assistant's
 *   own editor shows the conditions, which marks those not met; and whether any part returns, since
 *   where none does no device goes back
 * @returns The keys, in order
 */
export function devicesNotes(
  devices: unknown,
  state: { readonly some: boolean; readonly marks: boolean; readonly returns: boolean },
): string[] {
  const phones = state.returns ? ['idle_return.devices.phones'] : [];
  switch (devicesPicked(devices, state.some)) {
    case 'all':
      return phones;
    case 'some':
      if (!holdsConditions(devices)) return ['idle_return.devices.no_condition'];
      if (restrictsNothing(Array.isArray(devices) ? devices : [devices])) {
        return state.returns ? ['idle_return.devices.no_limit'] : [];
      }
      return state.marks ? ['idle_return.devices.mark'] : [];
    default:
      return ['idle_return.devices.unpicked', ...phones];
  }
}

/** What Returns as the card reads it: all three where nothing is written, one alone as a list. */
export function namedParts(to: unknown): ReadonlyArray<unknown> {
  return to === undefined || to === null ? RETURN_PARTS : Array.isArray(to) ? to : [to];
}

/** Whether an entry of What Returns is a part the card knows. */
export const isPart = (each: unknown): boolean =>
  (RETURN_PARTS as ReadonlyArray<unknown>).includes(each);

/**
 * The entries of What Returns the card does not know, which it passes over.
 *
 * @param to - `idle_return.to` as stored
 * @returns The entries
 */
export function unknownParts(to: unknown): unknown[] {
  return namedParts(to).filter((each) => !isPart(each));
}

/**
 * The block as its forms show it: What Returns as the list the card reads, all three where nothing
 * is written.
 *
 * @param block - `idle_return` as stored
 * @returns The block
 */
export function idleReturnFormBlock(block: unknown): Record<string, unknown> {
  const written = Helpers.isConfigBlock(block) ? block : {};
  const named = namedParts(written.to);
  return { ...written, to: RETURN_PARTS.filter((part) => named.includes(part)) };
}

/**
 * The list a click on one of What Returns' checkboxes writes: in the order they are offered, or,
 * where it names something the card does not know, as written but for the part clicked.
 *
 * @param to - `idle_return.to` as stored
 * @param part - The one clicked
 * @returns The list
 */
export function partsAfter(to: unknown, part: string): unknown[] {
  const named = namedParts(to);
  if (unknownParts(to).length === 0) {
    return RETURN_PARTS.filter((each) => (each === part) !== named.includes(each));
  }
  return named.includes(part) ? named.filter((each) => each !== part) : [...named, part];
}

/**
 * The block as it is stored: a line for all three parts goes, since that is what the card reads
 * without one, unless the YAML holds it; so does a block with nothing left in it.
 *
 * @param block - `idle_return` as it is about to be stored
 * @param holds - Whether the YAML holds a line exactly so
 * @returns The block, or `undefined` for one with nothing in it
 */
export function stripIdleReturn(
  block: unknown,
  holds: (key: string, value: unknown) => boolean,
): unknown {
  if (!Helpers.isConfigBlock(block)) return block;
  const kept = Object.entries(block).filter(
    ([key, value]) =>
      value !== undefined &&
      (key !== 'to' ||
        !Array.isArray(value) ||
        !RETURN_PARTS.every((part) => value.includes(part)) ||
        !value.every(isPart) ||
        holds(key, value)),
  );
  return kept.length > 0 ? Object.fromEntries(kept) : undefined;
}
