import { TIMING } from '../config/constants';

/** A script that writes a syllable or a word in a sign, which takes about two letters' time to read. */
const DENSE = /[\u2e80-\ud7ff\uf900-\ufaff]/g;

/**
 * How long a message of the card's stands before it goes by itself.
 *
 * @param notice - The message
 * @returns The time, in milliseconds
 */
export function noticeTime(notice: { readonly text: string; readonly action?: unknown }): number {
  if (notice.action) return TIMING.NOTICE_WITH_BUTTON;
  const letters = notice.text.length + (notice.text.match(DENSE)?.length ?? 0);
  return Math.min(
    TIMING.NOTICE_LONGEST,
    Math.max(TIMING.NOTICE_SHORTEST, letters * TIMING.NOTICE_PER_LETTER),
  );
}
