/** An em as large as the text is drawn, which the card writes only in text a device enlarges. */
const TEXT_EM = 'var(--calendar-card-text-em, 1em)';

/**
 * A length the stylesheet has grow with enlarged text, as it reads at the usual size: `1.2em` for
 * `calc(1.2 * var(--calendar-card-text-em, 1em))`, and the greater of two ems in a `max()`.
 */
export const atUsualSize = (value: string): string =>
  value
    .replace(/\s+/g, ' ')
    .split(TEXT_EM)
    .join('1em')
    .replace(/calc\(([\d.]+) \* 1em\)/g, '$1em')
    .replace(/([\d.]+) \* 1em/g, '$1em')
    .replace(/max\(([\d.]+)em, ([\d.]+)em\)/g, (_, a, b) => `${Math.max(Number(a), Number(b))}em`);
