/**
 * The labels of a popover's field rows, as an event's form, a to-do's and either's details draw them,
 * held to the panel's own text (backlog item 1027).
 */

import { expect } from 'vitest';

const words = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

const fontOf = (element: Element) => {
  const { fontSize, fontWeight, fontFamily, lineHeight } = getComputedStyle(element);
  return `${fontSize} ${fontWeight} ${lineHeight} ${fontFamily}`;
};

/**
 * Finds every label drawn, holds each to the panel's text, and says what they are. A label is whatever
 * words follow a field's icon, by the markup alone, so one with a class of its own is found too. A due
 * or an event's time is no label (`.when`), nor is a place.
 *
 * @param root - The popover's root
 * @param state - What the form shows, for the failure
 * @returns The labels' words, in order
 */
export function labelsAlike(root: ParentNode, state: string): string[] {
  const panel = root.querySelector('.panel')!;
  expect(getComputedStyle(panel).fontSize).toBe('15px');
  const labels = [...root.querySelectorAll('.cell .field-icon')]
    .map((icon) => icon.nextElementSibling)
    .filter((each): each is Element => !!each && words(each) !== '')
    .filter((each) => !each.matches('.text') && !each.querySelector('.when'));
  const other = labels
    .map((each) => ({ label: words(each), font: fontOf(each) }))
    .filter(({ font }) => font !== fontOf(panel));
  expect(other, state).toEqual([]);
  return labels.map(words);
}
