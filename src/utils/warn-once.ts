import { LogLevel, askedLogLevel } from './log-level';
import * as Logger from './logger';
import * as Constants from '../config/constants';

/**
 * Warns once of something that comes up again and again. Counted only once it is printed: a released
 * card prints warnings from the moment somebody asks for them in the console, long after most of them
 * first came up.
 *
 * @param said - What was warned of, which the caller keeps
 * @param about - What this warning is about
 * @param message - The warning, one line, naming no event, entity or template
 */
export function warnOnce<T>(
  said: { has(about: T): boolean; add(about: T): unknown },
  about: T,
  message: string,
): void {
  if ((askedLogLevel() ?? Constants.LOGGING.CURRENT_LOG_LEVEL) < LogLevel.WARN) return;
  if (said.has(about)) return;
  said.add(about);
  Logger.warn(message);
}
