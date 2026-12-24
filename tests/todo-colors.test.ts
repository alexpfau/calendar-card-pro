/**
 * The colors lists take where their entries write none (spec §17.2): each a palette entry clear of
 * the calendars' colors, and of the colors other lists already have while the palette has one
 * left, so two lists never draw in one color on a card that holds fewer lists than the palette.
 * And every list's color as its rings draw it, holding 3:1 against what a ring is drawn on
 * (backlog item 513), and 2:1 under its own row's wash and its disc (backlog item 732). Every name
 * is invented.
 */

import { css } from 'lit';
import { describe, expect, it } from 'vitest';

import type * as Types from '../src/config/types';
import { MONTH_DEFAULTS, TIME_GRID_DEFAULTS } from '../src/config/view';
import { automaticColors } from '../src/rendering/editor/todo-list';
import { shellStyles } from '../src/rendering/popover-shell';
import { cardStyles, darkStrengths } from '../src/rendering/styles';
import { STATE_INK } from '../src/rendering/styles/wash';
import { listColorTokens, listColors, ringColor } from '../src/todos/colors';
import { todoStyles } from '../src/todos/styles';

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
    // A mix of it toward the text at any share, spaced or not, as CSS allows.
    expect(
      listColorTokens(
        ['color-mix(in srgb,var(--purple-color)91%,var(--primary-text-color))', U],
        [],
      ),
    ).toEqual([U, 'pink']);
    expect(
      listColorTokens(
        ['color-mix(in srgb,var(--cyan-color) 77%,var(--primary-text-color))', U, U],
        SIX,
      ),
    ).toEqual([U, 'purple', 'deep-orange']);
    const cyan = 'color-mix(in srgb, var(--cyan-color) 60%, var(--primary-text-color))';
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
      'color-mix(in srgb, var(--purple-color) 84%, var(--primary-text-color))',
      'color-mix(in srgb, var(--cyan-color) 60%, var(--primary-text-color))',
      'color-mix(in srgb, var(--deep-orange-color) 68%, var(--primary-text-color))',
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
type Layer = readonly [Rgb, number];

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

/** The popovers' glass, cells and sheet backdrop, read from the shell's own stylesheet. */
const SHELL = shellStyles.cssText.replace(/\/\*[\s\S]*?\*\//g, '');
const rgba = (text: string): Layer => {
  const [r, g, b, a] = /rgba\(([^)]*)\)/.exec(text)![1].split(',').map(Number);
  return [[r, g, b], a];
};
const shellLayer = (scheme: 'light' | 'dark', name: string): Layer =>
  rgba(
    new RegExp(`--${name}:\\s*(rgba\\([^)]*\\))`).exec(
      new RegExp(`\\.${scheme}\\s*\\{([^}]*)\\}`).exec(SHELL)![1],
    )![1],
  );
const SHEET = rgba(/dialog\.sheet::backdrop\s*\{([^}]*)\}/.exec(SHELL)![1]);
/** The share of the text color in Grid's and Month's default weekend shading. */
const WEEKEND =
  Number(
    /var\(--primary-text-color\) (\d+)%, transparent/.exec(
      TIME_GRID_DEFAULTS.weekend_background_color,
    )![1],
  ) / 100;
/**
 * The washes of another color a ring stands on, as shares of the theme's primary: the ground wash
 * a press on a whole day or an hour lays under all it holds (OWN-COLOR WASHES), read from the card's
 * stylesheet, and 8%, the hover a row took before backlog item 732. A ring's color is held to 3:1
 * under both (`colors.ts` › `surfacesOf`), so every ring kept the color it had. A row now washes in
 * its own list's color, which the test of a ring's own states holds.
 */
const GROUND =
  Number(
    /--calendar-card-wash-ground:\s*color-mix\(\s*in srgb,\s*var\(--calendar-card-state-color\) (\d+)%,\s*transparent\s*\)/.exec(
      cardStyles.cssText,
    )![1],
  ) / 100;
const ACCENT_WASHES = [0.08, GROUND] as const;

/**
 * A ring's own states (backlog item 732): its row's washes, in its list's color mixed into the
 * text color (STATE_INK), and the disc behind it, in its list's color as it is. Each at the
 * stylesheets' shares in a light theme and at those the card writes in a dark one.
 */
const shareIn = (text: string, name: string) =>
  Number(new RegExp(`var\\(--calendar-card-${name}-share, (\\d+)%\\)`).exec(text)![1]) / 100;
const DARK = darkStrengths({} as Parameters<typeof darkStrengths>[0], true);
const darkShare = (name: string) => parseFloat(DARK[`--calendar-card-${name}-share`]) / 100;
const TODO_CSS = todoStyles(css).cssText;
const OWN = {
  light: {
    washes: ['wash-hover', 'wash-pressed'].map((name) => shareIn(cardStyles.cssText, name)),
    discs: ['disc-hover', 'disc-pressed'].map((name) => shareIn(TODO_CSS, name)),
  },
  dark: {
    washes: ['wash-hover', 'wash-pressed'].map(darkShare),
    discs: ['disc-hover', 'disc-pressed'].map(darkShare),
  },
};
/** A popover's disc: the stylesheet's shares in its light glass, its own in its dark glass. */
const POPOVER_DISCS = {
  light: OWN.light.discs,
  dark: ['hover', 'pressed'].map(
    (name) =>
      Number(
        new RegExp(`\\.dark\\s*\\{[^}]*--calendar-card-disc-${name}-share:\\s*(\\d+)%`).exec(
          shellStyles.cssText.replace(/\/\*[\s\S]*?\*\//g, ''),
        )![1],
      ) / 100,
  ),
};
/** The share of the list's color left once a wash mixes it into the text color. */
const INK = Number(/\) (\d+)%, var\(--primary-text-color\)\)$/.exec(STATE_INK.cssText)![1]) / 100;

/**
 * Each default theme: its text color (light today draws it in #141414 and once drew it in
 * #212121), its secondary text, the card and the dashboard under a transparent card, and the
 * popovers' glass and cells over them.
 */
const THEMES = (['light', 'dark'] as const).flatMap((scheme) =>
  (scheme === 'light'
    ? ([
        [20, 20, 20],
        [33, 33, 33],
      ] as const)
    : ([[225, 225, 225]] as const)
  ).map((text) => ({
    name: `${scheme} ${text[0]}`,
    own: { ...OWN[scheme], popoverDiscs: POPOVER_DISCS[scheme] },
    text: text as Rgb,
    secondary: (scheme === 'light' ? [114, 114, 114] : [155, 155, 155]) as Rgb,
    grounds: (scheme === 'light'
      ? [
          [255, 255, 255],
          [250, 250, 250],
        ]
      : [
          [28, 28, 28],
          [17, 17, 17],
        ]) as Rgb[],
    glass: shellLayer(scheme, 'pop-bg'),
    cell: shellLayer(scheme, 'cell'),
    cellHover: shellLayer(scheme, 'cell-hover'),
  })),
);

const over = (top: Rgb, share: number, ground: Rgb): Rgb =>
  top.map((channel, at) => channel * share + ground[at] * (1 - share)) as unknown as Rgb;
const lay = ([top, alpha]: Layer, ground: Rgb) => over(top, alpha, ground);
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

/**
 * What a ring is drawn on. On the card: its ground bare, under the sidebar's 3% tint of the text
 * or the weekend shading Grid and Month draw by default, each bare and under Grid's marker wash
 * (14% of the secondary text), and each at rest and under a row's hover and press washes, which
 * are laid over it; and the Day Panel's glass, a sheet's too, whose rows take no washes. On a
 * cell: the to-do popover's Completed row, at rest and hovered, on its glass, a sheet's too. On
 * glass a ring stands on a backing of these colors, whatever shows through around it (the to-do
 * stylesheet's `dialog.light .todo-ring`, `todo-projection.test.ts`).
 */
function surfaces(theme: (typeof THEMES)[number], where: 'card' | 'cell'): Rgb[] {
  return theme.grounds.flatMap((ground) => {
    const glass = [lay(theme.glass, ground), lay(theme.glass, lay(SHEET, ground))];
    return where === 'cell'
      ? glass.flatMap((each) => [lay(theme.cell, each), lay(theme.cellHover, each)])
      : [
          ...[ground, over(theme.text, 0.03, ground), over(theme.text, WEEKEND, ground)]
            .flatMap((tint) => [tint, over(theme.secondary, 0.14, tint)])
            .flatMap((base) => [
              base,
              ...ACCENT_WASHES.map((step) => over(HA.primary, step, base)),
            ]),
          ...glass,
        ];
  });
}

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
function weakest(css: string, where: 'card' | 'cell' = 'card'): number {
  return Math.min(
    ...THEMES.flatMap((theme) =>
      surfaces(theme, where).map((surface) => contrast(drawn(css, theme.text), surface)),
    ),
  );
}

/**
 * What a ring in its own states is drawn on: each of the card's grounds above, under its row's
 * washes in its own color, and under its disc; and on glass, the Day Panel's rows, which take no
 * washes, and the to-do popover's Done row, its cell hovered, each under the disc. The disc and
 * its row's wash are never under it at once: a row washes for its details button, and a dense
 * line's own wash gives way while its ring is under the mouse.
 */
function ownSurfaces(theme: (typeof THEMES)[number], ring: Rgb): Rgb[] {
  const ink = over(ring, INK, theme.text);
  return theme.grounds.flatMap((ground) => {
    const glass = [lay(theme.glass, ground), lay(theme.glass, lay(SHEET, ground))];
    return [
      ...[ground, over(theme.text, 0.03, ground), over(theme.text, WEEKEND, ground)]
        .flatMap((tint) => [tint, over(theme.secondary, 0.14, tint)])
        .flatMap((base) => [
          ...theme.own.washes.map((step) => over(ink, step, base)),
          ...theme.own.discs.map((step) => over(ring, step, base)),
        ]),
      ...glass.flatMap((each) =>
        [each, lay(theme.cellHover, each)].flatMap((base) =>
          theme.own.popoverDiscs.map((step) => over(ring, step, base)),
        ),
      ),
    ];
  });
}

/** The weakest contrast a ring in a color holds in its own states, in every theme. */
function weakestOwn(css: string): number {
  return Math.min(
    ...THEMES.flatMap((theme) => {
      const ring = drawn(css, theme.text);
      return ownSurfaces(theme, ring).map((surface) => contrast(ring, surface));
    }),
  );
}

describe('a ring’s color', () => {
  const PALETTE = ['purple', 'pink', 'teal', 'deep-orange', 'indigo', 'cyan', 'brown', 'blue-grey'];

  it('reads what it is drawn on from the card’s own stylesheets', () => {
    // The oracle's glass, cells and washes are the shell's and the card's; a change there moves
    // them here, and the rings are held to it.
    expect(THEMES.map((theme) => [theme.glass, theme.cell, theme.cellHover])).toHaveLength(3);
    expect(SHEET).toEqual([[0, 0, 0], 0.25]);
    expect(OWN).toEqual({
      light: { washes: [0.09, 0.18], discs: [0.18, 0.32] },
      dark: { washes: [0.13, 0.25], discs: [0.24, 0.34] },
    });
    // A dark popover's disc steps as a dark card's does, which holds a ring to 2:1 on its glass.
    expect(POPOVER_DISCS).toEqual({ light: [0.18, 0.32], dark: [0.24, 0.34] });
    expect(ACCENT_WASHES).toEqual([0.08, 0.16]);
    expect(INK).toBe(0.72);
    expect([WEEKEND, MONTH_DEFAULTS.weekend_background_color]).toEqual([
      0.04,
      TIME_GRID_DEFAULTS.weekend_background_color,
    ]);
  });

  it('holds 3:1 on all a ring is drawn on, in both default themes, for every palette color', () => {
    const colors = listColors(Array(8).fill(U), []);
    expect(colors).toEqual([
      'color-mix(in srgb, var(--purple-color) 84%, var(--primary-text-color))',
      'color-mix(in srgb, var(--pink-color) 68%, var(--primary-text-color))',
      'color-mix(in srgb, var(--teal-color) 82%, var(--primary-text-color))',
      'color-mix(in srgb, var(--deep-orange-color) 68%, var(--primary-text-color))',
      'color-mix(in srgb, var(--indigo-color) 61%, var(--primary-text-color))',
      'color-mix(in srgb, var(--cyan-color) 60%, var(--primary-text-color))',
      'color-mix(in srgb, var(--brown-color) 63%, var(--primary-text-color))',
      'color-mix(in srgb, var(--blue-grey-color) 80%, var(--primary-text-color))',
    ]);
    for (const color of colors) {
      expect(weakest(color), color).toBeGreaterThanOrEqual(3);
      // The to-do popover's Completed row draws the same ring on a cell of its glass.
      expect(weakest(color, 'cell'), color).toBeGreaterThanOrEqual(3);
    }
    // The controls: the shares the palette kept before fell under it, on Grid's marker wash and
    // under a row's washes laid over it, and on a popover's cell.
    const before = [100, 100, 100, 86, 80, 77, 83, 100].map((share, at) =>
      share === 100
        ? `var(--${PALETTE[at]}-color)`
        : `color-mix(in srgb, var(--${PALETTE[at]}-color) ${share}%, var(--primary-text-color))`,
    );
    const names = (list: string[]) => list.map((color) => /--([a-z-]+)-color/.exec(color)![1]);
    expect(names(before.filter((color) => weakest(color) < 3))).toEqual(PALETTE);
    expect(names(before.filter((color) => weakest(color, 'cell') < 3))).toEqual(PALETTE);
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
    for (const where of ['card', 'cell'] as const) {
      const failing = written
        .map((color) => [color, ringColor(color)] as const)
        .filter(([, ring]) => weakest(ring, where) < 3)
        .map(([color, ring]) => `${where} ${color} → ${ring} ${weakest(ring, where).toFixed(2)}`);
      expect(failing).toEqual([]);
    }
    // None of these is kept as written: under a pressed row a light theme's weekend Grid pill asks
    // for a darker color than a dark theme's lets through, and one share serves both.
    expect(written.filter((color) => ringColor(color) === color)).toEqual([]);
    expect(written.filter((color) => weakest(color) >= 3.05)).toEqual([]);
    // A list's own color is kept as written; its rings mix it apart (`model.ts` › `ring`).
    expect(listColors(['#ff9800', 'var(--purple-color)'], [])).toEqual([
      '#ff9800',
      'var(--purple-color)',
    ]);
  });

  // Backlog item 732: a ring's own row washes, and its disc grows, in its list's color, which
  // lowers what the ring stands out from. 3:1 there would take washes too faint to read as the
  // list's, so a ring holds 3:1 at rest and on every wash in another color (the test above), and
  // at least 2:1 only under its own hover, press or disc (this one).
  it('holds 2:1 under its own row’s wash and its disc, for every color a list draws', () => {
    const colors = [
      ...listColors(Array(8).fill(U), []),
      ...[
        ...Object.keys(HA).map((name) => `var(--${name}-color)`),
        '#03a9f4',
        '#ff9800',
        '#000000',
        '#ffffff',
        'orange',
        'teal',
        'gray',
      ].map((color) => ringColor(color)),
    ];
    const failing = colors
      .filter((color) => weakestOwn(color) < 2)
      .map((color) => `${color} ${weakestOwn(color).toFixed(2)}`);
    expect(failing).toEqual([]);
    // The control: 3:1 does not hold there, so the 2:1 is a choice and not slack.
    expect(colors.filter((color) => weakestOwn(color) < 3).length).toBeGreaterThan(0);
  });

  it('mixes a color once, however often it passes through, and never undoes a mix', () => {
    for (const color of ['#ff9800', 'var(--teal-color)', 'var(--indigo-color)', '#03a9f4']) {
      const card = ringColor(color);
      expect(ringColor(card)).toBe(card);
    }
    // A mix written short of what a ring needs is mixed to it from its source, not over again.
    expect(ringColor('color-mix(in srgb, #ff9800 90%, var(--primary-text-color))')).toBe(
      ringColor('#ff9800'),
    );
    // A mix written further toward the text than a ring needs is kept as written.
    const deep = 'color-mix(in srgb, #ff9800 40%, var(--primary-text-color))';
    expect(ringColor(deep)).toBe(deep);
  });

  it('keeps as written a color it cannot read, a translucent one, and any without color-mix()', () => {
    for (const color of ['tomato', 'oklch(0.7 0.1 200)', 'rgb(255 152 0 / 50%)', '#ff980080']) {
      expect(ringColor(color)).toBe(color);
    }
    expect(ringColor('#ff9800', false)).toBe('#ff9800');
    expect(listColors(['#ff9800', U], [], false)).toEqual(['#ff9800', 'var(--purple-color)']);
  });
});
