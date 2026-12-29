import { onTestFinished } from 'vitest';

import { UI } from '../../src/config/constants';

/** How something comes in by its first frame, or null for one that moves and fades nothing. */
function wayOf(frames: Keyframe[]): string | null {
  const [, axis, px] = /translate([XY])\((-?[\d.]+)px\)/.exec(String(frames[0]?.transform)) ?? [];
  if (!axis) return frames[0]?.opacity === UI.ARRIVAL_OPACITY ? 'in place' : null;
  if (Number(px) === 0) return null;
  const isBefore = Number(px) < 0;
  if (axis === 'X') return isBefore ? 'from left' : 'from right';
  return isBefore ? 'from above' : 'from below';
}

/**
 * Records what slides in on a card, which happy-dom animates nothing of, until the test ends.
 *
 * @param calm - Whether the viewer asks for less motion
 * @returns Takes what came in since it was last asked, each by its first class and how, as
 *   `content-container from above` or `month-days in place`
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
      const way = wayOf(frames);
      if (way) seen.push(`${this.classList[0]} ${way}`);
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
