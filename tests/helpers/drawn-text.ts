/**
 * An element's text as a row draws it, without the names it holds for a screen reader alone
 * (`.label-name`): what a test finds a row by, or compares its words with.
 *
 * @param element - The element
 * @returns Its text, one space between words; empty for none
 */
export function drawnText(element: Element | null | undefined): string {
  const copy = element?.cloneNode(true) as Element | undefined;
  copy?.querySelectorAll('.label-name').forEach((name) => name.remove());
  return (copy?.textContent ?? '').replace(/\s+/g, ' ').trim();
}
