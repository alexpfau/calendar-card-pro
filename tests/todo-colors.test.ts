/**
 * The colors lists take where their entries write none (spec §17.2): each a palette entry clear of
 * the calendars' colors, and of the colors other lists already have while the palette has one
 * left, so two lists never draw in one color on a card that holds fewer lists than the palette.
 * And every list's color as its rings draw it, holding 3:1 against what a ring is drawn on
 * (backlog item 513). Every name is invented.
 */

import { describe, expect, it } from 'vitest';

import type * as Types from '../src/config/types';
import { automaticColors } from '../src/rendering/editor/todo-list';
import { listColorTokens, listColors, ringColor } from '../src/todos/colors';

const U = undefined;
/** The calendars of a family card of six: pink, indigo, orange, green, brown and blue-gray. */
const SIX = ['#e91e63', '#3f51b5', '#ff9800', '#4caf50', '#795548', '#607d8b'];

describe('a list’s automatic color', () => {
  it('is never one another list already has while the palette holds an unused one', () => {
    // Purple and cyan are the two clear of all six; the third takes the farthest left unused.
    expect(listColorTokens([U, U, U], SIX)).toEqual(['purple', 'cyan', 'deep-orange']);
    // A list's own color counts as had, a theme color by name or by value alike, or as the
    // palette writes it.
    expect(listColorTokens(['var(--purple-color)', U], [])).toEqual([U, 'pink']);
    expect(listColorTokens(['#926bc7', U, U], [])).toEqual([U, 'pink', 'teal']);
    expect(listColorTokens(['purple', U], [])).toEqual([U, 'pink']);
    expect(listColorTokens(['var( --purple-color )', U], [])).toEqual([U, 'pink']);
    expect(listColorTokens(['rgb(146, 107, 199)', U], [])).toEqual([U, 'pink']);
    expect(listColorTokens(['rgba(146, 107, 199, 1)', U], [])).toEqual([U, 'pink']);
    expect(listColorTokens(['#926bc7ff', U], [])).toEqual([U, 'pink']);
    expect(
      listColorTokens(
        ['color-mix(in srgb,var(--cyan-color) 77%,var(--primary-text-color))', U, U],
        SIX,
      ),
    ).toEqual([U, 'purple', 'deep-orange']);
    const cyan = 'color-mix(in srgb, var(--cyan-color) 77%, var(--primary-text-color))';
    expect(listColorTokens([U, U, cyan], SIX)).toEqual(['purple', 'deep-orange', U]);
    // Past the palette's eight, colors come round again.
    expect(listColorTokens(Array(9).fill(U), [])).toEqual([
      'purple',
      'pink',
      'teal',
      'deep-orange',
      'indigo',
      'cyan',
      'brown',
      'blue-grey',
      'purple',
    ]);
  });

  it('stays as it was on every card whose lists never shared one', () => {
    const cases: Array<[Array<string | undefined>, string[], Array<string | undefined>]> = [
      [[U], [], ['purple']],
      [
        Array(8).fill(U),
        [],
        ['purple', 'pink', 'teal', 'deep-orange', 'indigo', 'cyan', 'brown', 'blue-grey'],
      ],
      [[U, U, U], ['var(--primary-color)'], ['purple', 'pink', 'teal']],
      [
        [U, U, U, U],
        ['#e91e63', '#3f51b5'],
        ['purple', 'teal', 'deep-orange', 'cyan'],
      ],
      [[U, '#123456', U], ['var(--primary-color)'], ['purple', U, 'pink']],
      // A color of its own near a palette entry, never one: the entry stays free.
      [[U, '#f44336', U, U], [], ['purple', U, 'pink', 'teal']],
      [[U, '#9370c0', U], [], ['purple', U, 'pink']],
      // A translucent one is not the opaque entry it shares channels with.
      [[U, 'rgba(146, 107, 199, 0)'], [], ['purple', U]],
      [[U, 'rgb(146 107 199 / 50%)'], [], ['purple', U]],
      [[U, '#926bc700'], [], ['purple', U]],
      [[U, '#926bc780', U], [], ['purple', U, 'pink']],
      [
        [U, U],
        ['red', 'green', 'blue'],
        ['purple', 'teal'],
      ],
      [[U, U], SIX, ['purple', 'cyan']],
      [
        [U, U, U],
        ['#926bc7', '#e91e63', '#009688', '#ff6f22', '#3f51b5', '#00bcd4', '#795548', '#607d8b'],
        ['purple', 'pink', 'teal'],
      ],
      [
        [U, U, U, U, U],
        ['amber', 'teal'],
        ['purple', 'pink', 'deep-orange', 'indigo', 'cyan'],
      ],
    ];
    for (const [written, calendars, tokens] of cases) {
      expect(listColorTokens(written, calendars), JSON.stringify([written, calendars])).toEqual(
        tokens,
      );
    }
  });

  it('draws what it names, and the editor names the same three apart', () => {
    expect(listColors([U, U, U], SIX)).toEqual([
      'var(--purple-color)',
      'color-mix(in srgb, var(--cyan-color) 72%, var(--primary-text-color))',
      'color-mix(in srgb, var(--deep-orange-color) 81%, var(--primary-text-color))',
    ]);
    const config = {
      entities: SIX.map((accent_color, at) => ({ entity: `calendar.c${at}`, accent_color })),
      todo_lists: ['todo.anna', 'todo.household', 'todo.groceries'],
    } as unknown as Types.Config;
    expect([...automaticColors(config)]).toEqual([
      ['todo.anna', 'purple'],
      ['todo.household', 'cyan'],
      ['todo.groceries', 'deep-orange'],
    ]);
  });
});

type Rgb = readonly [number, number, number];

/** Home Assistant's theme colors at their defaults, frontend `color.globals.ts`. */
const HA: Readonly<Record<string, Rgb>> = {
  primary: [0, 154, 199],
  red: [244, 67, 54],
  pink: [233, 30, 99],
  purple: [146, 107, 199],
  'deep-purple': [110, 65, 171],
  indigo: [63, 81, 181],
  blue: [33, 150, 243],
  'light-blue': [3, 169, 244],
  cyan: [0, 188, 212],
  teal: [0, 150, 136],
  green: [76, 175, 80],
  'light-green': [139, 195, 74],
  lime: [205, 220, 57],
  yellow: [255, 235, 59],
  amber: [255, 193, 7],
  orange: [255, 152, 0],
  'deep-orange': [255, 111, 34],
  brown: [121, 85, 72],
  'light-grey': [189, 189, 189],
  grey: [158, 158, 158],
  'dark-grey': [96, 96, 96],
  'blue-grey': [96, 125, 139],
  black: [0, 0, 0],
  white: [255, 255, 255],
};

/**
 * What a ring is drawn on in each default theme: the card and, under a transparent card, the
 * dashboard, each bare, under the sidebar's 3% tint of the text and under Grid's marker wash, 14%
 * of the secondary text. Light today draws its text in #141414 and once drew it in #212121.
 */
const THEMES: ReadonlyArray<{ name: string; text: Rgb; secondary: Rgb; grounds: Rgb[] }> = [
  {
    name: 'light',
    text: [20, 20, 20],
    secondary: [114, 114, 114],
    grounds: [
      [255, 255, 255],
      [250, 250, 250],
    ],
  },
  {
    name: 'light, #212121',
    text: [33, 33, 33],
    secondary: [114, 114, 114],
    grounds: [
      [255, 255, 255],
      [250, 250, 250],
    ],
  },
  {
    name: 'dark',
    text: [225, 225, 225],
    secondary: [155, 155, 155],
    grounds: [
      [28, 28, 28],
      [17, 17, 17],
    ],
  },
];

const over = (top: Rgb, share: number, ground: Rgb): Rgb =>
  top.map((channel, at) => channel * share + ground[at] * (1 - share)) as unknown as Rgb;
const luminance = (rgb: Rgb) => {
  const [r, g, b] = rgb.map((channel) => {
    const c = channel / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: Rgb, b: Rgb) => {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

/** A color the card writes, as a browser draws it in a theme. */
function drawn(css: string, text: Rgb): Rgb {
  const mix = /^color-mix\(in srgb, (.+) (\d+)%, var\(--primary-text-color\)\)$/.exec(css);
  if (mix) return over(drawn(mix[1], text), Number(mix[2]) / 100, text);
  const token = /^var\(--([a-z-]+)-color\)$/.exec(css)?.[1];
  if (token) return HA[token];
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(css);
  if (hex) return [1, 2, 3].map((at) => parseInt(hex[at], 16)) as unknown as Rgb;
  const words: Record<string, Rgb> = {
    orange: [255, 165, 0],
    teal: [0, 128, 128],
    gray: [128, 128, 128],
  };
  if (words[css]) return words[css];
  throw new Error(`cannot draw ${css}`);
}

/** The weakest contrast a ring in a color holds against all it is drawn on, in every theme. */
function weakest(css: string): number {
  return Math.min(
    ...THEMES.flatMap(({ text, secondary, grounds }) =>
      grounds.flatMap((ground) =>
        [ground, over(text, 0.03, ground), over(secondary, 0.14, ground)].map((surface) =>
          contrast(drawn(css, text), surface),
        ),
      ),
    ),
  );
}

describe('a ring’s color', () => {
  const PALETTE = ['purple', 'pink', 'teal', 'deep-orange', 'indigo', 'cyan', 'brown', 'blue-grey'];

  it('holds 3:1 on all a ring is drawn on, in both default themes, for every palette color', () => {
    const colors = listColors(Array(8).fill(U), []);
    expect(colors).toEqual([
      'var(--purple-color)',
      'var(--pink-color)',
      'color-mix(in srgb, var(--teal-color) 98%, var(--primary-text-color))',
      'color-mix(in srgb, var(--deep-orange-color) 81%, var(--primary-text-color))',
      'color-mix(in srgb, var(--indigo-color) 77%, var(--primary-text-color))',
      'color-mix(in srgb, var(--cyan-color) 72%, var(--primary-text-color))',
      'color-mix(in srgb, var(--brown-color) 80%, var(--primary-text-color))',
      'var(--blue-grey-color)',
    ]);
    for (const color of colors) expect(weakest(color), color).toBeGreaterThanOrEqual(3);
    // The control: the shares the palette kept before fell under it on Grid's marker wash, teal
    // and the dark indigo and brown on the card itself, the rest over a transparent card's page.
    const before = [100, 100, 100, 86, 80, 77, 83, 100].map((share, at) =>
      share === 100
        ? `var(--${PALETTE[at]}-color)`
        : `color-mix(in srgb, var(--${PALETTE[at]}-color) ${share}%, var(--primary-text-color))`,
    );
    expect(
      before
        .filter((color) => weakest(color) < 3)
        .map((color) => /--([a-z-]+)-color/.exec(color)![1]),
    ).toEqual(['teal', 'deep-orange', 'indigo', 'cyan', 'brown']);
  });

  it('holds 3:1 for a color a list writes, mixed toward the text only where it must be', () => {
    const written = [
      ...Object.keys(HA).map((name) => `var(--${name}-color)`),
      '#03a9f4',
      '#ff9800',
      '#000000',
      '#ffffff',
      'orange',
      'teal',
      'gray',
    ];
    const failing = written
      .map((color) => [color, ringColor(color)] as const)
      .filter(([, ring]) => weakest(ring) < 3)
      .map(([color, ring]) => `${color} → ${ring} ${weakest(ring).toFixed(2)}`);
    expect(failing).toEqual([]);
    // One that holds already is kept as written, unmixed.
    for (const color of written.filter((each) => weakest(each) >= 3.05)) {
      expect(ringColor(color)).toBe(color);
    }
    expect(written.filter((color) => ringColor(color) === color)).toEqual([
      'var(--pink-color)',
      'var(--purple-color)',
      'var(--blue-grey-color)',
      'gray',
    ]);
    // A list's own color is kept as written; its rings mix it apart (`model.ts` › `ring`).
    expect(listColors(['#ff9800', 'var(--purple-color)'], [])).toEqual([
      '#ff9800',
      'var(--purple-color)',
    ]);
  });

  it('keeps as written a color it cannot read, a translucent one, and any without color-mix()', () => {
    for (const color of ['tomato', 'oklch(0.7 0.1 200)', 'rgb(255 152 0 / 50%)', '#ff980080']) {
      expect(ringColor(color)).toBe(color);
    }
    expect(ringColor('#ff9800', false)).toBe('#ff9800');
    expect(listColors(['#ff9800', U], [], false)).toEqual(['#ff9800', 'var(--purple-color)']);
  });
});
