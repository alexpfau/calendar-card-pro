/**
 * The editor writes its primary-colored words in the accent ink, never the primary itself.
 *
 * Home Assistant's default primary measures 3.26:1 on its light card and about 2.7:1 on the
 * primary's own 18% tint, where a word wants WCAG's 4.5:1: Reset, Back, Add Calendar, a pressed
 * chip's label and every link read that way. The editor now writes them, and the icons that sit on
 * a gray or on the primary's tint, in `--calendar-card-editor-accent-ink`, the card's event ink
 * with the primary as its source. This file pins which declarations read it and which still read
 * the primary, and holds the ink to 4.5:1 on every surface the sheet paints behind it, for each of
 * Material's primaries on Home Assistant's default light and dark themes.
 *
 * Read from the stylesheet's text, as `editor-focus-ring.test.ts` reads its rings: happy-dom
 * computes no `color-mix()` or relative color, so a computed-style test would pass on any color.
 */
import { describe, expect, it } from 'vitest';

import { declarations } from './helpers/css-declarations';
import styles from '../src/rendering/editor/styles';

type Rgb = readonly [number, number, number];

const INK = '--calendar-card-editor-accent-ink';
const SHEET = declarations(styles.cssText);

/** Home Assistant's default themes: the text the ink mixes toward, the card and its gray. */
const THEMES: ReadonlyArray<{ name: string; text: Rgb; card: Rgb; gray: Rgb }> = [
  { name: 'light', text: [20, 20, 20], card: [255, 255, 255], gray: [229, 229, 229] },
  { name: 'dark', text: [225, 225, 225], card: [28, 28, 28], gray: [40, 40, 40] },
];

/** The Material palette's primaries, the colors a theme most often makes its primary. */
const MATERIAL: readonly Rgb[] = [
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
].map((hex): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as unknown as Rgb);

const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const encode = (c: number) => {
  const v = Math.min(1, Math.max(0, c));
  return v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
};
const luminance = ([r, g, b]: Rgb) =>
  0.2126 * linear(r / 255) + 0.7152 * linear(g / 255) + 0.0722 * linear(b / 255);
/** WCAG 2's contrast ratio. */
const contrast = (a: Rgb, b: Rgb) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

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

/** An Oklab color back to sRGB 0–255, clipped into gamut as the browser clips it. */
function fromOklab([L, a, b]: Rgb): Rgb {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map((c) => encode(c) * 255) as unknown as Rgb;
}

/** `top` at `alpha` over an opaque `under`. */
const over = (top: Rgb, alpha: number, under: Rgb): Rgb =>
  top.map((c, i) => c * alpha + under[i] * (1 - alpha)) as unknown as Rgb;

/** Each declaration as `selectors | property: value`, at-rules first where it has any. */
const line = (d: (typeof SHEET)[number]) =>
  `${d.at.length > 0 ? `${d.at.join(' / ')} ` : ''}${d.selectors.join(', ')} | ${d.property}: ${d.value}`;

describe('the editor’s accent ink', () => {
  it('pins every word and icon that reads it, and what still reads the primary itself', () => {
    const PAINT = new Set(['color', 'fill']);
    expect(
      SHEET.filter((d) => PAINT.has(d.property) && d.value === `var(${INK})`).map(line),
    ).toEqual([
      '.quick-setup-banner .nav-chevron | fill: var(--calendar-card-editor-accent-ink)',
      '.story-icon .icon | fill: var(--calendar-card-editor-accent-ink)',
      '.text-button | color: var(--calendar-card-editor-accent-ink)',
      '.chip-choice:has(input:checked) | color: var(--calendar-card-editor-accent-ink)',
      ".pick-button[aria-pressed='true'] | color: var(--calendar-card-editor-accent-ink)",
      '.docs-link | color: var(--calendar-card-editor-accent-ink)',
      '.link | color: var(--calendar-card-editor-accent-ink)',
      ".drag-handle[aria-pressed='true'] | color: var(--calendar-card-editor-accent-ink)",
      ".mode-choice[aria-pressed='true'] | color: var(--calendar-card-editor-accent-ink)",
      ".chip[aria-pressed='true'] | color: var(--calendar-card-editor-accent-ink)",
      '.strip-button | color: var(--calendar-card-editor-accent-ink)',
      '.result-go | color: var(--calendar-card-editor-accent-ink)',
      '.wizard-badge .icon | fill: var(--calendar-card-editor-accent-ink)',
      '.color-check | fill: var(--calendar-card-editor-accent-ink)',
      // A pressed ⓘ: an icon, but a yellow primary is 1.2:1 on the light card.
      '.setting-info:active, .setting-target:active | color: var(--calendar-card-editor-accent-ink)',
    ]);
    expect(
      SHEET.filter((d) => PAINT.has(d.property) && d.value.includes('--primary-color')).map(line),
    ).toEqual([]);
  });

  it('is the card’s event ink, from the primary at two fifths, in three tiers', () => {
    expect(SHEET.filter((d) => d.property === INK).map(line)).toEqual([
      ':host | --calendar-card-editor-accent-ink: var(--primary-text-color)',
      '@supports (color: color-mix(in oklab, red, blue)) :host | --calendar-card-editor-accent-ink: color-mix( in oklab, var(--primary-color) 40%, var(--primary-text-color) )',
      '@supports (color: oklch(from red l c h)) and (content-visibility: auto) and (width: round(1px, 1px)) :host | --calendar-card-editor-accent-ink: oklab( from color-mix(in oklab, var(--primary-color) 40%, var(--primary-text-color)) l calc(a * 2.2) calc(b * 2.2) )',
    ]);
  });

  it('holds 4.5:1 on the card, its gray and every primary tint, for each Material primary', () => {
    const tiers = SHEET.filter((d) => d.property === INK);
    const mixed = /var\(--primary-color\) (\d+)%/.exec(tiers[1].value);
    const relative =
      /var\(--primary-color\) (\d+)%.*calc\(a \* ([\d.]+)\) calc\(b \* ([\d.]+)\)/.exec(
        tiers[2].value,
      );
    expect(mixed).not.toBeNull();
    expect(relative).not.toBeNull();
    // Every strength of the primary the sheet lays under anything, read from the sheet.
    const tints = [
      ...new Set(
        SHEET.flatMap((d) => {
          const tint = /^rgba\(var\(--rgb-primary-color, 3, 169, 244\), (0?\.\d+)\)$/.exec(d.value);
          return tint && /^background/.test(d.property) ? [Number(tint[1])] : [];
        }),
      ),
    ].sort();
    expect(tints.length).toBeGreaterThanOrEqual(5);
    let worst = Infinity;
    for (const { text, card, gray } of THEMES)
      for (const primary of MATERIAL) {
        const [pl, pa, pb] = toOklab(primary);
        const [tl, ta, tb] = toOklab(text);
        const at = (share: number, k: number) =>
          fromOklab([
            pl * share + tl * (1 - share),
            (pa * share + ta * (1 - share)) * k,
            (pb * share + tb * (1 - share)) * k,
          ]);
        const inks = [
          at(Number(mixed![1]) / 100, 1),
          at(Number(relative![1]) / 100, Number(relative![2])),
        ];
        const surfaces = [card, gray, ...tints.map((alpha) => over(primary, alpha, card))];
        for (const ink of inks)
          for (const surface of surfaces) worst = Math.min(worst, contrast(ink, surface));
      }
    expect(worst).toBeGreaterThanOrEqual(4.5);
  });
});
