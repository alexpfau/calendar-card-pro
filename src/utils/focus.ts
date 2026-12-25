/**
 * The element focus is on, through every shadow root, or null for none.
 *
 * @returns The element
 */
export function deepActiveElement(): Element | null {
  let active = document.activeElement;
  while (active?.shadowRoot?.activeElement) active = active.shadowRoot.activeElement;
  return active;
}
