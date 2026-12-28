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

/**
 * Whether focus is on the page itself or on something that holds an element, across shadow roots, and so
 * on nothing a viewer could be using.
 *
 * @param element - The element
 * @returns False where something else has it
 */
export function focusIsLostAround(element: Element): boolean {
  const active = deepActiveElement();
  if (active === null || active === document.body) return true;
  for (let at: Node | null = element; at; at = at.parentNode ?? (at as ShadowRoot).host ?? null) {
    if (at === active) return true;
  }
  return false;
}
