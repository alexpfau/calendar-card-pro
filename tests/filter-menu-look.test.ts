/**
 * The filter menu's look (backlog item 571): rows on the menu's own surface with a calendar's
 * color in its checkbox, rather than rows tinted in it. Each claim the stylesheet makes about
 * contrast is read from the stylesheet and checked against WCAG 2, over the sRGB cube where it is
 * about any calendar color and over the Material palette where it is about a theme's primary, on
 * Home Assistant's default light and dark themes.
 */
import { describe, expect, it } from 'vitest';

import { type Declaration, declarations } from './helpers/css-declarations';
import { identityStyles } from '../src/rendering/identity-styles';
import { cardStyles } from '../src/rendering/styles';
import { todoSeamStyles } from '../src/rendering/todo-styles';

type Rgb = [number, number, number];

const CARD = declarations(cardStyles.cssText);
const SEAMS = declarations(todoSeamStyles.cssText);
const IDENTITY = declarations(identityStyles.cssText);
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

/** A color with its alpha, 0–1. */
interface Rgba {
  rgb: Rgb;
  a: number;
}

/**
 * Translucent calendar colors, which `color` and `accent_color` accept like any CSS color: a
 * coarser grid of the cube at four strengths.
 */
const TRANSLUCENT: Rgba[] = [];
for (const a of [0.2, 0.4, 0.6, 0.8])
  for (let r = 0; r <= 255; r += 51)
    for (let g = 0; g <= 255; g += 51)
      for (let b = 0; b <= 255; b += 51) TRANSLUCENT.push({ rgb: [r, g, b], a });
const OPAQUE: Rgba[] = CUBE.map((rgb) => ({ rgb, a: 1 }));

/** `top` drawn over an opaque `under`, as the browser composites it. */
const over = (top: Rgba, under: Rgb): Rgb =>
  top.rgb.map((c, i) => c * top.a + under[i] * (1 - top.a)) as Rgb;

/**
 * What a value naming the calendar's color draws where relative colors are supported, the tier
 * every current browser takes: the color as given, or the opaque copy the checkbox derives.
 */
function resolve(value: string, source: Rgba): Rgba {
  const v = flat(value);
  if (v === 'var(--calendar-card-legend-color)') return source;
  const name = /^var\((--[\w-]+)\)$/.exec(v)?.[1];
  if (!name) throw new Error(`unread value: ${v}`);
  const [modern] = find(CARD, '.legend-menu-check', name, /xyz-d65/);
  const [plain] = find(CARD, '.legend-menu-check', name);
  const own = flat((modern ?? plain).value);
  if (own === 'rgb(from var(--calendar-card-legend-color) r g b / 1)')
    return { rgb: source.rgb, a: 1 };
  return resolve(own, source);
}

/** The check's ink: white or black by the origin's own luminance, at the alpha it is given. */
function inkFor(source: Rgba): Rgba {
  const [ink] = find(CARD, '.legend-menu-check', '--calendar-card-legend-ink', /xyz-d65/);
  const value = flat(ink.value);
  const origin = resolve(`var(${/from var\((--[\w-]+)\)/.exec(value)![1]})`, source);
  const threshold = Number(/\(([\d.]+) - y\)/.exec(value)![1]);
  const alpha = /\/ ([\d.]+) ?\)$/.exec(value);
  const white = luminance(origin.rgb) < threshold;
  return { rgb: white ? [255, 255, 255] : [0, 0, 0], a: alpha ? Number(alpha[1]) : origin.a };
}

/** color-mix() in srgb of two colors with alpha, premultiplied as CSS mixes them. */
function mixAlpha(a: Rgba, b: Rgba, p: number): Rgba {
  const alpha = a.a * p + b.a * (1 - p);
  const rgb = a.rgb.map((c, i) => (c * a.a * p + b.rgb[i] * b.a * (1 - p)) / alpha) as Rgb;
  return { rgb, a: alpha };
}

describe('the filter menu draws a calendar’s color in its checkbox (backlog item 571)', () => {
  it('tints no row: a row rests on nothing, and its checkbox is filled in the color', () => {
    const rowPaints = CARD.filter(
      (d) =>
        /^background(-color)?$/.test(d.property) &&
        d.selectors.some((s) => /^\.legend-menu-row(\.hidden-calendar)?$/.test(s)),
    );
    expect(rowPaints).toEqual([]);
    // Filled in the calendar's color, drawn opaque: a translucent color would show the menu
    // through the box, a fill the ink was never picked for.
    const translucent: Rgba = { rgb: [63, 81, 181], a: 0.4 };
    for (const state of ['.legend-menu-check:checked', '.legend-menu-check:indeterminate']) {
      const [fill] = find(CARD, state, 'background');
      expect(resolve(fill.value, translucent)).toEqual({ rgb: [63, 81, 181], a: 1 });
    }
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
    const [fill] = find(CARD, '.legend-menu-check:checked', 'background');
    // Drawn as the browser draws them: the fill over the menu, the ink over the fill.
    for (const { surface } of THEMES) {
      let worst = Infinity;
      for (const source of [...OPAQUE, ...TRANSLUCENT]) {
        const shown = over(resolve(fill.value, source), surface);
        const check = over(inkFor(source), shown);
        const chosen = contrast(check, shown);
        const other = contrast(check[0] > 127 ? [0, 0, 0] : [255, 255, 255], shown);
        expect(chosen).toBeGreaterThanOrEqual(other - 0.01);
        worst = Math.min(worst, chosen);
      }
      expect(worst).toBeGreaterThanOrEqual(4.5);
    }
  });

  it('outlines a hidden box at 3:1 or more on the menu, for any color', () => {
    const [outline] = find(CARD, '.legend-menu-check', 'border-color', /color-mix/);
    const mix =
      /^color-mix\( ?in srgb, (var\(--[\w-]+\)) (\d+)%, var\(--primary-text-color\) ?\)$/.exec(
        flat(outline.value),
      );
    expect(mix).not.toBeNull();
    const p = Number(mix![2]) / 100;
    for (const { text, surface } of THEMES) {
      const worst = Math.min(
        ...[...OPAQUE, ...TRANSLUCENT].map((source) =>
          contrast(
            over(mixAlpha(resolve(mix![1], source), { rgb: text, a: 1 }, p), surface),
            surface,
          ),
        ),
      );
      expect(worst).toBeGreaterThanOrEqual(3);
    }
  });

  it('keeps a row’s size when its calendar is hidden, so a press never moves the menu', () => {
    // The menu sizes to its rows and is placed again after every change, so a hidden row that
    // drew its name narrower would resize the menu, or move it, under the next press. Only
    // paint may differ.
    const PAINT = new Set(['color', 'background', 'background-color', 'opacity']);
    const hidden = [...CARD, ...SEAMS].filter((d) =>
      d.selectors.some((s) =>
        /\.legend-menu-row\S*\.hidden-calendar|\.hidden-calendar\S*\.legend-menu-row/.test(s),
      ),
    );
    expect(hidden.length).toBeGreaterThan(0);
    expect(
      hidden
        .filter((d) => !PAINT.has(d.property))
        .map((d) => `${d.selectors.join(', ')} { ${d.property} }`),
    ).toEqual([]);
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

  // Backlog item 784: the wash is the icon's own color, so the color alone fell under 3:1 on it, and
  // the wash a press adds takes it down further.
  it.each([
    ['full size’s Close', CARD, '.toolbar-button.close-button', '--error-color'],
    ['the open sidebar’s button', SEAMS, '.todos-button.pressed', '--primary-color'],
    ['a refresh’s check', CARD, '.toolbar-button.refresh-button.refresh-done', '--success-color'],
    ['a refresh’s alert', CARD, '.toolbar-button.refresh-button.refresh-failed', '--error-color'],
  ])('draws %s at 3:1 or more on its own wash, held down too', (_name, sheet, selector, token) => {
    const one = (from: Declaration[], at: string, property: string, where?: RegExp) =>
      flat(find(from, at, property, where)[0].value);
    // The icon takes its button's color, or how a refresh ended as its own fill.
    const refresh = selector.includes('refresh');
    const kept = /accent-ink\) (\d+)%, var\(--primary-text-color\)/.exec(
      refresh
        ? one(sheet, `${selector.slice(selector.lastIndexOf('.'))} .toolbar-button-icon`, 'fill')
        : one(sheet, selector, 'color'),
    );
    expect(one(sheet, selector, '--calendar-card-accent-ink-source')).toContain(`var(${token}`);
    const share = (value: string) =>
      Number(/(\d+)%, var\(--calendar-card-toolbar-fill\)/.exec(value)![1]) / 100;
    const rest = share(one(sheet, selector, 'background'));
    const ownPress = find(sheet, `${selector}:active`, 'background')[0];
    const ink = one(CARD, '.toolbar-button', '--calendar-card-accent-ink', /oklch\(from/);
    const p = Number(/source\) (\d+)%/.exec(ink)![1]) / 100;
    const k = Number(/calc\(a \* ([\d.]+)\)/.exec(ink)![1]);
    const q = Number(kept![1]) / 100;
    const extreme: Rgb[] = [
      [0xdb, 0x44, 0x37],
      [0xff, 0x17, 0x44],
      [0, 0, 0x22],
      [0, 0, 0],
      [0xff, 0xff, 0xff],
    ];
    for (const { text, surface } of THEMES)
      for (const color of [...MATERIAL, ...extreme]) {
        const t = toOklab(text);
        const [l, a, b] = toOklab(color).map((c, i) => c * p + t[i] * (1 - p));
        const accent = toOklab(fromOklab([l, a * k, b * k]));
        const icon = fromOklab(accent.map((c, i) => c * q + t[i] * (1 - q)) as Rgb);
        const washed = (part: number) =>
          over(mixAlpha({ rgb: color, a: 1 }, { rgb: text, a: 0.08 }, part), surface);
        // Its own deeper wash, or the toolbar's step over the one it rests on.
        const step = mixAlpha({ rgb: color, a: 1 }, { rgb: text, a: 1 }, 0.72).rgb;
        // How a refresh ended holds over the press.
        const held = refresh
          ? washed(rest)
          : ownPress
            ? washed(share(flat(ownPress.value)))
            : over({ rgb: step, a: 0.18 }, washed(rest));
        expect(contrast(icon, washed(rest))).toBeGreaterThanOrEqual(3);
        expect(contrast(icon, held)).toBeGreaterThanOrEqual(3);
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
    expect(find(IDENTITY, '.legend-menu-disclose', 'width').map((d) => d.value)).toEqual(['44px']);
    expect(
      find(CARD, '.legend-menu-check', 'appearance', /forced-colors: active/).map((d) => d.value),
    ).toEqual(['auto']);
  });
});

describe('a profile’s chevron and Only in the filter menu (backlog item 893)', () => {
  it('draws the chevron in the secondary text color, its fallback first, both carried for the test', () => {
    expect(find(IDENTITY, '.legend-menu-disclose', 'color').map((d) => d.value)).toEqual([
      'var(--calendar-card-menu-disclose-fallback, var(--secondary-text-color))',
    ]);
    // What paintMenu tests (menu.ts): the ink alone, and the wash a press lays under it.
    expect(
      find(IDENTITY, '.legend-menu-disclose', 'text-decoration-color').map((d) => d.value),
    ).toEqual(['var(--secondary-text-color)']);
    expect(
      find(IDENTITY, '.legend-menu-disclose', 'column-rule-color').map((d) => d.value),
    ).toEqual(['var(--calendar-card-toolbar-step-pressed)']);
  });

  it('draws the hairline before the chevron in the system’s text color under forced colors', () => {
    const forced = find(IDENTITY, '.legend-menu-disclose::before', 'background', /forced-colors/);
    expect(forced.map((d) => d.value)).toEqual(['CanvasText']);
    expect(
      find(IDENTITY, '.legend-menu-disclose::before', 'forced-color-adjust', /forced-colors/).map(
        (d) => d.value,
      ),
    ).toEqual(['none']);
  });

  it('cuts a profile’s name after two lines, and leaves a shared space’s second line alone', () => {
    const NAME = '.legend-menu-name:not(:has(.legend-menu-sources))';
    expect(
      ['display', '-webkit-box-orient', '-webkit-line-clamp', 'overflow'].map((property) =>
        find(IDENTITY, NAME, property).map((d) => d.value),
      ),
    ).toEqual([['-webkit-box'], ['vertical'], ['2'], ['hidden']]);
    // A cut name keeps the menu's side, and in a right-to-left menu room for its ellipsis.
    const CUT = ".legend-menu-name[dir='auto']";
    const RTL = ".legend-menu-row:dir(rtl) > .legend-menu-name[dir='auto']";
    expect(find(IDENTITY, CUT, 'text-align').map((d) => d.value)).toEqual(['left']);
    expect(
      ['text-align', 'padding-inline-end'].map((property) =>
        find(IDENTITY, RTL, property).map((d) => d.value),
      ),
    ).toEqual([['right'], ['0.3em']]);
  });

  it('rounds Only at the row’s end by logical side, so a right-to-left menu mirrors it', () => {
    expect(find(IDENTITY, '.legend-menu-only', 'border-radius')).toEqual([]);
    expect(
      [
        'border-start-start-radius',
        'border-start-end-radius',
        'border-end-end-radius',
        'border-end-start-radius',
      ].map((property) => find(IDENTITY, '.legend-menu-only', property).map((d) => d.value)),
    ).toEqual([['0'], ['8px'], ['8px'], ['0']]);
  });
});
