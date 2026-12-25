/**
 * A 1×1 canvas that paints `rgb()`, `rgba()` and `transparent`, which happy-dom has none of, so
 * `rendering/surface.ts` can read a color back as in a browser. A value it does not know leaves the
 * fill as it was, as a browser does with one that is no color.
 */

import { vi } from 'vitest';

type Rgba = [number, number, number, number];

function parse(color: string): Rgba | undefined {
  if (color === 'transparent') return [0, 0, 0, 0];
  if (color === '#010203') return [1, 2, 3, 255];
  const parts = /^rgba?\(([^()]+)\)$/.exec(color)?.[1].split(',').map(Number);
  if (!parts || parts.some(Number.isNaN)) return undefined;
  const [red, green, blue, alpha = 1] = parts;
  return [red, green, blue, Math.round(alpha * 255)];
}

/** Gives every canvas made from here on such a context. Undone by `vi.restoreAllMocks()`. */
export function fakeCanvas(): void {
  const make = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation(((name: string, options?: never) => {
    const element = make(name, options);
    if (name === 'canvas') {
      let fill = '#000000';
      const context = {
        get fillStyle() {
          return fill;
        },
        set fillStyle(value: string) {
          if (parse(value)) fill = value;
        },
        clearRect: () => undefined,
        fillRect: () => undefined,
        measureText: (text: string) => ({ width: text.length * 6 }),
        getImageData: () => ({ data: parse(fill) }),
      };
      Object.defineProperty(element, 'getContext', { value: () => context });
    }
    return element;
  }) as typeof document.createElement);
}

/**
 * Has a browser compute an element's background, which happy-dom leaves as `var()` says.
 *
 * @param matches - Which elements
 * @param computed - What they compute, read each time
 */
export function computesBackground(
  matches: (element: Element) => boolean,
  computed: () => {
    background: string;
    image?: string;
    page?: string;
    ink?: string;
    under?: string;
  },
): void {
  const real = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const style = real(element, pseudo);
    if (!matches(element)) return style;
    const { background, image = 'none', page = '', ink = 'rgb(0, 0, 0)', under = '' } = computed();
    return {
      backgroundColor: background,
      backgroundImage: image,
      color: ink,
      direction: style.direction,
      getPropertyValue: (name: string) =>
        name === '--calendar-card-ground-under'
          ? under
          : name === '--primary-background-color'
            ? page
            : style.getPropertyValue(name),
    } as CSSStyleDeclaration;
  });
}
