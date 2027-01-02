/**
 * Ends a press whose lift never comes. Safari may take a finger away without a word to the page, as where a
 * long press began to select text: neither `pointerup` nor `pointercancel` follows, and its `touchend` comes
 * only with the next touch. What follows a press takes that finger for one still down, and the next for a
 * second one, so a card answers no press anymore.
 *
 * Nothing tells until something else comes down, but then the browser does: a pointer is its kind's first only
 * while no other of that kind is down, and a touch names every finger there is. Whatever is noted besides is
 * gone, and is sent the `pointercancel` or `touchcancel` it never got, where it went down and before the new
 * press gets there. So each that follows a press hears its end as it hears any other.
 */

interface Down {
  /** A pointer's kind, or `null` for a touch. */
  readonly kind: string | null;
  readonly id: number;
  /** What it came down on, innermost first: some of it may leave the page meanwhile. */
  readonly path: ReadonlyArray<EventTarget>;
  /** Stops hearing its own end. */
  readonly heard: AbortController;
}

const downs = new Set<Down>();

function note(kind: string | null, id: number, ev: Event): void {
  const path = ev.composedPath();
  const isOurs = (on: EventTarget) =>
    on instanceof Element && on.localName.startsWith('calendar-card-pro');
  if (!path.some(isOurs)) return;
  const down: Down = { kind, id, path, heard: new AbortController() };
  downs.add(down);
  const ended = (end: Event): void => {
    const isOwn =
      kind === null
        ? Array.from((end as TouchEvent).changedTouches ?? []).some(
            (each) => each.identifier === id,
          )
        : (end as PointerEvent).pointerId === id;
    if (isOwn) forget(down);
  };
  const options = { capture: true, passive: true, signal: down.heard.signal };
  const types = kind === null ? ['touchend', 'touchcancel'] : ['pointerup', 'pointercancel'];
  // Gone from the page, what it came down on hears the end alone.
  for (const on of [window, path[0]])
    for (const type of types) on.addEventListener(type, ended, options);
}

function forget(down: Down): void {
  downs.delete(down);
  down.heard.abort();
}

/** Sends each of those the end it never got. */
function end(lost: Down[], says: (down: Down) => Event): void {
  for (const down of lost) {
    forget(down);
    // A browser sends a touch to what it came down on even once that has left the page, and a pointer not.
    const isHeard = (on: EventTarget) =>
      down.kind === null || !(on instanceof Node) || on.isConnected;
    (down.path.find(isHeard) ?? window).dispatchEvent(says(down));
  }
}

function pressed(ev: PointerEvent): void {
  const { pointerId, pointerType, isPrimary } = ev;
  if (isPrimary) {
    end(
      [...downs].filter(({ kind }) => kind === pointerType),
      ({ id }) =>
        new PointerEvent('pointercancel', {
          pointerId: id,
          pointerType,
          isPrimary: true,
          bubbles: true,
          composed: true,
        }),
    );
  }
  note(pointerType, pointerId, ev);
}

function touched(ev: TouchEvent): void {
  const { touches, changedTouches } = ev;
  if (!touches || !changedTouches) return;
  const there = Array.from(touches, ({ identifier }) => identifier);
  end(
    [...downs].filter(({ kind, id }) => kind === null && !there.includes(id)),
    ({ id, path }) =>
      // Not every browser lets a page make touches.
      Object.assign(new Event('touchcancel', { bubbles: true, composed: true }), {
        touches,
        targetTouches: [],
        changedTouches: [{ identifier: id, target: path[0] }],
      }),
  );
  for (const { identifier } of Array.from(changedTouches)) note(null, identifier, ev);
}

/** Watches the page's presses on the card and what it opens. */
export function endLostPresses(): void {
  const options = { capture: true, passive: true };
  window.addEventListener('pointerdown', pressed, options);
  window.addEventListener('touchstart', touched, options);
}
