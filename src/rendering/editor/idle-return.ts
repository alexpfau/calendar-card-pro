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
 * The lines under On Which Devices, by string key.
 *
 * @param devices - `idle_return.devices` as stored
 * @param some - Whether Only Some was picked and has no condition yet
 * @returns The keys, in order
 */
export function devicesNotes(devices: unknown, some: boolean): string[] {
  const phones = 'idle_return.devices.phones';
  switch (devicesPicked(devices, some)) {
    case 'all':
      return [phones];
    case 'some':
      return holdsConditions(devices)
        ? ['idle_return.devices.mark']
        : ['idle_return.devices.no_condition'];
    default:
      return ['idle_return.devices.unpicked', phones];
  }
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
  const { to } = written;
  const named = to === undefined || to === null ? RETURN_PARTS : Array.isArray(to) ? to : [to];
  return { ...written, to: RETURN_PARTS.filter((part) => named.includes(part)) };
}

/**
 * The list a click on one of What Returns' checkboxes writes, in the order they are offered.
 *
 * @param parts - The parts checked
 * @param part - The one clicked
 * @returns The list
 */
export function partsAfter(parts: ReadonlyArray<unknown>, part: string): string[] {
  return RETURN_PARTS.filter((each) => (each === part) !== parts.includes(each));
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
        holds(key, value)),
  );
  return kept.length > 0 ? Object.fromEntries(kept) : undefined;
}
