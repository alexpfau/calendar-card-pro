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
 *
 * Safari itself still counts the lost finger, and calls the next one a second. It tells by that `touchend`,
 * sent right before the next comes down and naming it as the only one there, so that one counts as the first.
 */

interface Down {
  /** A pointer's kind, or `null` for a touch. */
  readonly kind: string | null;
  readonly id: number;
  /** What it came down on, innermost first: some of it may leave the page meanwhile. */
  readonly path: ReadonlyArray<EventTarget>;
  /** Stops hearing its own end. */
  readonly heard: AbortController;
  /** A touch's pointer, where the browser names both alike, as Safari does. */
  readonly pointer?: Down;
  /** Whether a touch began since a pointer came down: the first to do so is its own. */
  isTouched?: boolean;
}

const downs = new Set<Down>();

/** The finger a lost one's end names as the only one there: the next to come down. */
let next: number | null = null;

/** Whether an event begins on the card or on what it opens. */
const isOurs = (ev: Event): boolean =>
  ev
    .composedPath()
    .some((on) => on instanceof Element && on.localName.startsWith('calendar-card-pro'));

const callFirst = (ev: Event): void => void Object.defineProperty(ev, 'isPrimary', { value: true });

function note(
  kind: string | null,
  id: number,
  ev: Event,
  { pointer, isFirst }: { pointer?: Down; isFirst?: boolean } = {},
): void {
  if (!isOurs(ev)) return;
  const path = ev.composedPath();
  const down: Down = { kind, id, path, heard: new AbortController(), pointer };
  downs.add(down);
  const ended = (over: Event): void => {
    const isOwn =
      kind === null
        ? Array.from((over as TouchEvent).changedTouches ?? []).some(
            (each) => each.identifier === id,
          )
        : (over as PointerEvent).pointerId === id;
    if (!isOwn) return;
    forget(down);
    // A finger's pointer ends before its touch does, so this one's end was lost.
    if (!pointer || !downs.has(pointer)) return;
    end([pointer], pointerEnd);
    const { touches } = over as TouchEvent;
    next = touches.length === 1 ? touches[0].identifier : null;
  };
  const options = { capture: true, passive: true, signal: down.heard.signal };
  const types = kind === null ? ['touchend', 'touchcancel'] : ['pointerup', 'pointercancel'];
  const told = (each: Event): void => {
    if ((each as PointerEvent).pointerId === id) callFirst(each);
  };
  // Gone from the page, what it came down on hears the end alone.
  for (const on of [window, path[0]]) {
    // Before its end is heard, which ends this too.
    if (isFirst)
      for (const type of ['pointermove', ...types]) on.addEventListener(type, told, options);
    for (const type of types) on.addEventListener(type, ended, options);
  }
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

const pointerEnd = ({ id, kind }: Down): Event =>
  new PointerEvent('pointercancel', {
    pointerId: id,
    pointerType: kind ?? undefined,
    isPrimary: true,
    bubbles: true,
    composed: true,
  });

function pressed(ev: PointerEvent): void {
  const { pointerId, pointerType } = ev;
  let isFirst = false;
  if (pointerType === 'touch') {
    isFirst = !ev.isPrimary && pointerId === next && isOurs(ev);
    next = null;
    if (isFirst) callFirst(ev);
  }
  if (ev.isPrimary) {
    const before = [...downs].filter(({ kind }) => kind === pointerType);
    end(before, pointerEnd);
  }
  note(pointerType, pointerId, ev, { isFirst });
}

/** Touches as a browser lists them. */
const listOf = (...touches: object[]) =>
  Object.assign(touches, { item: (index: number) => touches[index] ?? null });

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
        targetTouches: listOf(),
        changedTouches: listOf({ identifier: id, target: path[0] }),
      }),
  );
  const fingers = [...downs].filter(({ kind, isTouched }) => kind === 'touch' && !isTouched);
  for (const { identifier } of Array.from(changedTouches)) {
    note(null, identifier, ev, { pointer: fingers.find(({ id }) => id === identifier) });
  }
  for (const finger of fingers) finger.isTouched = true;
}

/** Watches the page's presses on the card and what it opens. */
export function endLostPresses(): void {
  const options = { capture: true, passive: true };
  window.addEventListener('pointerdown', pressed, options);
  window.addEventListener('touchstart', touched, options);
}
