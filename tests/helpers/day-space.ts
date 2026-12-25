/**
 * A day's empty space, where `day_tap_action: add-event` adds: its date opens the day instead
 * (backlog item 772).
 */

/** What holds a day's date in List, Columns and Grid, whose space around the date is the day's. */
const HOLDERS = '.date-column, .column-day-header';

/**
 * Presses a drawn day beside its date, as a mouse does.
 *
 * @param card - The card
 * @param index - Which of the days drawn
 */
export function pressDaySpace(card: Element, index = 0): void {
  const target = card.shadowRoot!.querySelectorAll(HOLDERS)[index];
  const at = { bubbles: true, composed: true, cancelable: true };
  const pointer = { pointerId: 1, isPrimary: true, button: 0, pointerType: 'mouse' };
  target.dispatchEvent(new PointerEvent('pointerdown', { ...at, ...pointer }));
  target.dispatchEvent(new PointerEvent('pointerup', { ...at, ...pointer }));
  target.dispatchEvent(new MouseEvent('click', { ...at, detail: 1 }));
}
