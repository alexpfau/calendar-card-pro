/**
 * The filter menu's look (backlog item 571): rows on the menu's own surface with a calendar's
 * color in its checkbox, rather than rows tinted in it. Each claim the stylesheet makes about
 * contrast is read from the stylesheet and checked against WCAG 2, over the sRGB cube where it is
 * about any calendar color and over the Material palette where it is about a theme's primary, on
 * Home Assistant's default light and dark themes.
 */
import { describe, expect, it } from 'vitest';

import { type Declaration, declarations } from './helpers/css-declarations';
import { cardStyles } from '../src/rendering/styles';
import { todoSeamStyles } from '../src/rendering/todo-styles';

type Rgb = [number, number, number];

const CARD = declarations(cardStyles.cssText);
const SEAMS = declarations(todoSeamStyles.cssText);
const flat = (value: string): string => value.replace(/\s+/g, ' ').trim();

/** Home Assistant's default themes: the text the menu mixes toward, and the menu's surface. */
const THEMES: ReadonlyArray<{ name: string; text: Rgb; surface: Rgb }> = [
  { name: 'light', text: [0x14, 0x14, 0x14], surface: [0xff, 0xff, 0xff] },
  { name: 'dark', text: [0xe1, 0xe1, 0xe1], surface: [0x1c, 0x1c, 0x1c] },
];

/** The Material palette's primaries, the colors a theme most often makes its primary. */
const MATERIAL = [
  '#009ac7',
  '#03a9f4',
  '#ff9800',
  '#ffc107',
  '#ffeb3b',
  '#8bc34a',
  '#4caf50',
  '#e91e63',
  '#f44336',
  '#9c27b0',
  '#673ab7',
  '#3f51b5',
  '#607d8b',
  '#795548',
  '#00bcd4',
].map((hex): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb);

/** Every 17th step of each channel: 4,096 colors, the cube's corners included. */
const CUBE: Rgb[] = [];
for (let r = 0; r <= 255; r += 17)
  for (let g = 0; g <= 255; g += 17) for (let b = 0; b <= 255; b += 17) CUBE.push([r, g, b]);

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const encode = (c: number) => {
  const v = Math.min(1, Math.max(0, c));
  return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
};
/** WCAG 2's relative luminance, of a color in 0–255 channels. */
const luminance = ([r, g, b]: Rgb) =>
  0.2126 * linear(r / 255) + 0.7152 * linear(g / 255) + 0.0722 * linear(b / 255);
const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
/** color-mix() in srgb: `p` of `a`, the rest `b`. */
const mixSrgb = (a: Rgb, b: Rgb, p: number): Rgb => a.map((c, i) => c * p + b[i] * (1 - p)) as Rgb;

function toOklab([r, g, b]: Rgb): Rgb {
  const [R, G, B] = [r, g, b].map((c) => linear(c / 255));
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

/** An Oklab color back to sRGB 0–255, clipped into gamut. */
function fromOklab([L, a, b]: Rgb): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => encode(c) * 255) as Rgb;
}

/** The one declaration of a property in a rule whose selectors include `selector`. */
function find(
  sheet: Declaration[],
  selector: string,
  property: string,
  at?: RegExp,
): Declaration[] {
  return sheet.filter(
    (d) =>
      d.property === property &&
      d.selectors.includes(selector) &&
      (at ? d.at.some((p) => at.test(p)) : d.at.length === 0),
  );
}

describe('the filter menu draws a calendar’s color in its checkbox (backlog item 571)', () => {
  it('tints no row: a row rests on nothing, and its checkbox is filled in the color', () => {
    const rowPaints = CARD.filter(
      (d) =>
        /^background(-color)?$/.test(d.property) &&
        d.selectors.some((s) => /^\.legend-menu-row(\.hidden-calendar)?$/.test(s)),
    );
    expect(rowPaints).toEqual([]);
    for (const state of ['.legend-menu-check:checked', '.legend-menu-check:indeterminate'])
      expect(find(CARD, state, 'background').map((d) => d.value)).toEqual([
        'var(--calendar-card-legend-color)',
      ]);
    // Hidden never rests on color alone: the name dims as the box empties.
    expect(find(CARD, '.legend-menu-row.hidden-calendar', 'color').map((d) => d.value)).toEqual([
      'var(--secondary-text-color)',
    ]);
  });

  it('checks in black or white, whichever holds more contrast on the color, for any color', () => {
    const [ink] = find(CARD, '.legend-menu-check', '--calendar-card-legend-ink', /xyz-d65/);
    const value = flat(ink.value);
    const thresholds = [...value.matchAll(/clamp\(0, \(([\d.]+) - y\) \* 100000, 1\)/g)].map((m) =>
      Number(m[1]),
    );
    expect(thresholds).toHaveLength(3);
    expect(new Set(thresholds).size).toBe(1);
    // D65's white, so the ink is white or black and nothing between.
    expect(value).toContain('calc(0.9505 *');
    expect(value).toContain('calc(1.089 *');
    const [threshold] = thresholds;
    let worst = Infinity;
    for (const color of CUBE) {
      const white = luminance(color) < threshold;
      const chosen = contrast(color, white ? [255, 255, 255] : [0, 0, 0]);
      const other = contrast(color, white ? [0, 0, 0] : [255, 255, 255]);
      expect(chosen).toBeGreaterThanOrEqual(other - 0.01);
      worst = Math.min(worst, chosen);
    }
    expect(worst).toBeGreaterThanOrEqual(4.5);
  });

  it('outlines a hidden box at 3:1 or more on the menu, for any color', () => {
    const [outline] = find(CARD, '.legend-menu-check', 'border-color', /color-mix/);
    const share = /var\(--calendar-card-legend-color\) (\d+)%, var\(--primary-text-color\)/.exec(
      flat(outline.value),
    );
    expect(share).not.toBeNull();
    const p = Number(share![1]) / 100;
    for (const { text, surface } of THEMES) {
      const worst = Math.min(...CUBE.map((color) => contrast(mixSrgb(color, text, p), surface)));
      expect(worst).toBeGreaterThanOrEqual(3);
    }
  });

  it('draws Show all and Hide all in the event ink, from the theme’s primary', () => {
    expect(find(CARD, '.legend-menu-action', 'color').map((d) => d.value)).toEqual([
      'var(--calendar-card-accent-ink)',
    ]);
    expect(
      find(CARD, '.legend-menu-action', '--calendar-card-accent-ink-source').map((d) => d.value),
    ).toEqual(['var(--primary-color)']);
    // Every tier of the event ink is the commands' tier too, so the two never part.
    const tiers = CARD.filter(
      (d) => d.property === '--calendar-card-accent-ink' && d.selectors.includes('.event'),
    );
    expect(tiers.length).toBeGreaterThanOrEqual(3);
    for (const tier of tiers) expect(tier.selectors).toContain('.legend-menu-action');
  });

  it('holds the commands at 4.5:1 for every Material primary on the default themes', () => {
    const [tier] = find(CARD, '.legend-menu-action', '--calendar-card-accent-ink', /oklch\(from/);
    const value = flat(tier.value);
    const share = /var\(--calendar-card-accent-ink-source\) (\d+)%/.exec(value);
    const chroma = /calc\(a \* ([\d.]+)\) calc\(b \* ([\d.]+)\)/.exec(value);
    expect(share).not.toBeNull();
    expect(chroma).not.toBeNull();
    const p = Number(share![1]) / 100;
    const k = Number(chroma![1]);
    for (const { text, surface } of THEMES)
      for (const primary of MATERIAL) {
        const [pl, pa, pb] = toOklab(primary);
        const [tl, ta, tb] = toOklab(text);
        const ink = fromOklab([
          pl * p + tl * (1 - p),
          (pa * p + ta * (1 - p)) * k,
          (pb * p + tb * (1 - p)) * k,
        ]);
        expect(contrast(ink, surface)).toBeGreaterThanOrEqual(4.5);
      }
  });

  it('rings the row, not the box, and the box only where the row can', () => {
    const quiet = CARD.filter(
      (d) =>
        d.property === 'outline' &&
        d.value === 'none' &&
        d.selectors.some((s) => s.includes('.legend-menu-check') && !s.includes(':has(')),
    );
    expect(quiet).toEqual([]);
    expect(
      find(
        CARD,
        '.legend-menu-row:has(.legend-menu-check:focus-visible) > .legend-menu-check',
        'outline',
      ).map((d) => d.value),
    ).toEqual(['none']);
  });

  it('keeps every target 44px tall, and the system’s checkbox under forced colors', () => {
    expect(find(CARD, '.legend-menu-row', 'min-height').map((d) => d.value)).toEqual(['44px']);
    expect(find(CARD, '.legend-menu-action', 'min-height').map((d) => d.value)).toEqual(['44px']);
    expect(find(SEAMS, '.legend-menu-disclose', 'width').map((d) => d.value)).toEqual(['44px']);
    expect(
      find(CARD, '.legend-menu-check', 'appearance', /forced-colors: active/).map((d) => d.value),
    ).toEqual(['auto']);
  });
});
