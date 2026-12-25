/**
 * Whether a finger is on a box that scrolls, whose content may be exchanged under it. What was touched
 * hears the finger lift even once it has left the page, but the box around it no longer does, so each
 * element touched is listened to itself.
 */

/**
 * Tells when a finger comes onto a box, and when the last of those that did is gone. One that came down
 * elsewhere on the screen doesn't count.
 *
 * @param box - The box
 * @param signal - Ends it, with everything it listens to
 * @param changed - Hears whether a finger is on the box now
 */
export function watchFingers(
  box: HTMLElement,
  signal: AbortSignal,
  changed: (down: boolean) => void,
): void {
  const down = new Set<number>();
  const lifted = (ev: TouchEvent): void => {
    for (const { identifier } of Array.from(ev.changedTouches)) down.delete(identifier);
    if (down.size === 0) changed(false);
  };
  box.addEventListener(
    'touchstart',
    (ev) => {
      for (const { identifier, target } of Array.from(ev.changedTouches)) {
        down.add(identifier);
        for (const end of ['touchend', 'touchcancel'] as const) {
          (target as HTMLElement).addEventListener(end, lifted, { signal });
        }
      }
      changed(true);
    },
    { passive: true, signal },
  );
}
