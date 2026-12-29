import { onTestFinished } from 'vitest';

/** Which side a first frame has something come in from, or null for a frame that moves nothing. */
function sideOf(frames: Keyframe[]): string | null {
  const [, axis, px] = /translate([XY])\((-?[\d.]+)px\)/.exec(String(frames[0]?.transform)) ?? [];
  if (!axis || Number(px) === 0) return null;
  const isBefore = Number(px) < 0;
  if (axis === 'X') return isBefore ? 'left' : 'right';
  return isBefore ? 'above' : 'below';
}

/**
 * Records what slides in on a card, which happy-dom animates nothing of, until the test ends.
 *
 * @param calm - Whether the viewer asks for less motion
 * @returns Takes what slid since it was last asked, each by its first class and its side, `month-days
 *   from above`
 */
export function recordArrivals(calm = false): () => string[] {
  let seen: string[] = [];
  const kept = Object.getOwnPropertyDescriptor(Element.prototype, 'animate');
  const media = window.matchMedia.bind(window);
  window.matchMedia = (query: string) =>
    query.includes('prefers-reduced-motion')
      ? ({ matches: calm && query.includes('reduce') } as MediaQueryList)
      : media(query);
  Object.defineProperty(Element.prototype, 'animate', {
    configurable: true,
    value(this: Element, frames: Keyframe[]) {
      const side = sideOf(frames);
      if (side) seen.push(`${this.classList[0]} from ${side}`);
      return { cancel: () => undefined };
    },
  });
  onTestFinished(() => {
    window.matchMedia = media;
    if (kept) Object.defineProperty(Element.prototype, 'animate', kept);
    else Reflect.deleteProperty(Element.prototype, 'animate');
  });
  return () => {
    const taken = seen;
    seen = [];
    return taken;
  };
}
