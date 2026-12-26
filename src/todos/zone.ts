/**
 * The card's time-zone layer (`utils/zone.ts`, backlog item 900) as `todos.js` reaches it: the
 * very module, handed over in the kit, since nothing outside `src/todos/` may enter this bundle.
 * Every wall-clock reading and calendar day in `todos.js` goes through {@link Zone}, so a to-do is
 * due on the day the card draws it on, in whichever zone the card draws.
 *
 * Until the kit arrives it holds the browser's own `Date` methods, which is what the card's layer
 * is on the browser's zone, so a module read on its own, as a test reads one, behaves as it did.
 * `tests/zone-todos.test.ts` proves it is the card's own once installed.
 */

import type * as Layer from '../utils/zone';

/** What `todos.js` uses of the layer. */
export type ZoneLayer = Pick<
  typeof Layer,
  | 'year'
  | 'month'
  | 'date'
  | 'day'
  | 'hours'
  | 'minutes'
  | 'seconds'
  | 'milliseconds'
  | 'offset'
  | 'sameDay'
  | 'at'
  | 'setFullYear'
  | 'setMonth'
  | 'setDate'
  | 'setHours'
  | 'setMinutes'
  | 'setSeconds'
  | 'setMilliseconds'
  | 'parse'
  | 'intl'
  | 'key'
>;

/** The browser's own `Date` methods: the card's layer on the browser's zone. */
const NATIVE: ZoneLayer = {
  year: (date) => date.getFullYear(),
  month: (date) => date.getMonth(),
  date: (date) => date.getDate(),
  day: (date) => date.getDay(),
  hours: (date) => date.getHours(),
  minutes: (date) => date.getMinutes(),
  seconds: (date) => date.getSeconds(),
  milliseconds: (date) => date.getMilliseconds(),
  offset: (date) => date.getTimezoneOffset(),
  sameDay: (a, b) => a.toDateString() === b.toDateString(),
  at: (year, month, ...rest) => new Date(year, month, ...(rest as number[])),
  setFullYear: (date, ...values) => date.setFullYear(...(values as [number])),
  setMonth: (date, ...values) => date.setMonth(...(values as [number])),
  setDate: (date, value) => date.setDate(value),
  setHours: (date, ...values) => date.setHours(...(values as [number])),
  setMinutes: (date, ...values) => date.setMinutes(...(values as [number])),
  setSeconds: (date, ...values) => date.setSeconds(...(values as [number])),
  setMilliseconds: (date, value) => date.setMilliseconds(value),
  parse: (text) => new Date(text),
  intl: (options) => options,
  key: () => '',
};

/** The card's layer once {@link useZone} ran; the browser's own methods before. */
export let Zone: ZoneLayer = NATIVE;

/**
 * Takes the card's layer from its kit.
 *
 * @param layer - `utils/zone.ts` from the card
 */
export function useZone(layer: ZoneLayer): void {
  Zone = layer;
}
