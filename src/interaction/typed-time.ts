/** Times as somebody types them, in the minutes of a day. */

/**
 * The time a text says: `930`, `9:30`, `14.30`, `1430`, `9`, `2:30 pm` or `2p`. Any minute is read,
 * whatever `minute_step` says.
 *
 * @param text - What was typed
 * @param halves - On a 12-hour clock, how the language writes its two halves of the day, AM first
 * @param afternoon - On a 12-hour clock, the half an hour from 1 to 12 stands in where none is typed
 * @returns The minute of the day, or undefined for no time
 */
export function readTypedTime(
  text: string,
  halves: readonly string[] = [],
  afternoon?: boolean,
): number | undefined {
  // Arabic and Persian digits end in the same four bits as the value they stand for.
  const typed = text
    .toLowerCase()
    .replace(/[\u0660-\u0669\u06f0-\u06f9]/g, (digit) => String(digit.charCodeAt(0) & 15));
  const match = /^\D*(?:(\d\d?)\D+(\d\d?)|(\d{1,4}))\D*$/.exec(typed);
  if (!match) return undefined;
  const [, before, after, run = ''] = match;
  const cut = run.length > 2 ? run.length - 2 : run.length;
  let hours = Number(before ?? run.slice(0, cut));
  const minutes = Number(after ?? run.slice(cut));
  if (hours > 23 || minutes > 59) return undefined;

  const letters = (words: string) => words.toLowerCase().replace(/[\d\s:.,]/g, '');
  const said = letters(typed);
  const half = [
    ['a', 'am', letters(halves[0] ?? '')],
    ['p', 'pm', letters(halves[1] ?? '')],
  ].findIndex((words) => said !== '' && words.includes(said));
  const isLate = half >= 0 ? half === 1 : afternoon;
  if (isLate !== undefined && hours >= 1 && hours <= 12) hours = (hours % 12) + (isLate ? 12 : 0);
  return hours * 60 + minutes;
}
