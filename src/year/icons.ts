/**
 * When the small icons of what repeats come on screen. Home Assistant reads an icon's shape after its
 * element is drawn, which takes a while on a full page, and a circle without its icon says nothing:
 * so a year has them all at once, as soon as each icon on it has its shape. Their room is kept.
 */

/** How often it looks, and after how long it no longer waits: an icon may have no shape at all. */
const LOOK = 100;
const LONGEST = 10_000;

/** The icons this page has had the shape of, which Home Assistant has at hand from then on. */
const known = new Set<string>();

/** Whether an icon's element has its shape, which stands in an element of its own inside it. */
const hasShape = (icon: Element): boolean =>
  [...(icon.shadowRoot?.querySelectorAll('*') ?? [])].some(
    (each) => each.localName === 'path' || hasShape(each),
  );

/**
 * Shows a year's small icons, now or once they have their shapes.
 *
 * @param planner - The year, just drawn
 * @param icons - What the small icons stand in
 */
export function showIcons(planner: HTMLElement, icons = ['.year-icons']): void {
  if (planner.dataset.icons) return;
  // One of each will do: they get their shapes together, the last one drawn last.
  const waiting = new Map<string, Element>();
  for (const icon of planner.querySelectorAll(icons.map((each) => `${each} ha-icon`).join())) {
    const name = icon.getAttribute('icon') ?? '';
    if (!known.has(name)) waiting.set(name, icon);
  }
  if (!planner.querySelector(icons.join())) return;
  planner.dataset.icons = waiting.size ? 'waiting' : 'shown';
  if (!waiting.size) return;
  const until = Date.now() + LONGEST;
  const look = () => {
    for (const [name, icon] of waiting) {
      // Drawn away meanwhile, as a year turned to has other events: nothing to wait for.
      if (icon.isConnected && !hasShape(icon)) continue;
      if (icon.isConnected) known.add(name);
      waiting.delete(name);
    }
    if (!planner.isConnected) delete planner.dataset.icons;
    else if (!waiting.size || Date.now() >= until) planner.dataset.icons = 'shown';
    else setTimeout(look, LOOK);
  };
  look();
}
