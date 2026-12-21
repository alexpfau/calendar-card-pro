/**
 * A canvas that measures letters' ink as a browser would, for the avatar's fit (backlog item 894,
 * `todos/avatar.ts` › `lettersShare`): each grapheme `half` wide either side of the text's center
 * and 40 above and below its middle at the 100px the fit measures in. Everything else a 2D context
 * does is a no-op, so the card's other canvas readers draw as they do with none.
 */

import { vi } from 'vitest';

import { graphemes } from '../../src/todos/avatar';

/**
 * Hands every canvas the measuring context until `restore` is called.
 *
 * @param half - How far each grapheme's ink reaches either side, at 100px
 * @returns The texts measured and the fonts they were measured in, in order, and a way to stop
 */
export function measureInk(half = 70): {
  measured: string[];
  fonts: unknown[];
  restore: () => void;
} {
  const measured: string[] = [];
  const fonts: unknown[] = [];
  const set: Record<PropertyKey, unknown> = {};
  const context = new Proxy(set, {
    get(target, key) {
      if (key in target) return target[key];
      if (key === 'measureText') {
        return (text: string) => {
          measured.push(text);
          fonts.push(target.font);
          const across = half * graphemes(text).length;
          return {
            width: 2 * across,
            actualBoundingBoxLeft: across,
            actualBoundingBoxRight: across,
            actualBoundingBoxAscent: 40,
            actualBoundingBoxDescent: 40,
          };
        };
      }
      if (key === 'getImageData') return () => ({ data: new Uint8ClampedArray(4) });
      return () => undefined;
    },
    set(target, key, value) {
      target[key] = value;
      return true;
    },
  });
  const spy = vi
    .spyOn(HTMLCanvasElement.prototype, 'getContext')
    .mockReturnValue(context as unknown as CanvasRenderingContext2D);
  return { measured, fonts, restore: () => spy.mockRestore() };
}
