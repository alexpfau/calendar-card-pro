/**
 * How much of its log somebody asked the card for in the browser's console, beyond the errors a
 * released build prints by itself: `window.calendarCardProDebug = true` for everything it has, or a
 * level in `window.calendarCardProLogLevel`. Neither outlives the page.
 */

/** What is logged, from least to most. */
export enum LogLevel {
  ERROR = 0,
  WARN = 1,
  INFO = 2,
  DEBUG = 3,
}

interface LogLevelOverrideHost {
  calendarCardProDebug?: unknown;
  calendarCardProLogLevel?: unknown;
}

/**
 * The level asked for. Read each time, so it takes effect without a reload.
 *
 * @returns It, or undefined where nobody asked for one
 */
export function askedLogLevel(): LogLevel | undefined {
  const host = globalThis as unknown as LogLevelOverrideHost;

  const explicit = host.calendarCardProLogLevel;
  if (
    typeof explicit === 'number' &&
    Number.isInteger(explicit) &&
    explicit >= LogLevel.ERROR &&
    explicit <= LogLevel.DEBUG
  ) {
    return explicit;
  }

  return host.calendarCardProDebug === true ? LogLevel.DEBUG : undefined;
}
