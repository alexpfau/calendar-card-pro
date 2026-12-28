/**
 * Opaque surfaces under a see-through theme.
 *
 * A theme made for a wallpaper makes the card background see-through, and relies on the
 * wallpaper, and often a blur, behind its cards. Two of the card's surfaces are painted in a card
 * background and are meant to cover what is under them: the calendar filter's menu, which floats
 * over the events, and the view switcher's selected segment, which is raised out of its track.
 * Where either comes out see-through, it is handed an opaque color here, in a custom property
 * its stylesheet paints the background color in. Where it is opaque already, it keeps the color
 * the stylesheet gives it, so an opaque theme renders exactly as the stylesheet paints it.
 */

//-----------------------------------------------------------------------------
// TYPES
//-----------------------------------------------------------------------------

/** A color as a canvas reads it back: red, green, blue and alpha, each 0–255. */
export type Rgba = readonly [number, number, number, number];

//-----------------------------------------------------------------------------
// CONSTANTS
//-----------------------------------------------------------------------------

/**
 * A fill style a canvas is given before a color it is asked to read, so a color it cannot
 * parse, and so leaves the fill style alone, is told apart from one it can.
 */
const UNREAD_FILL = '#010203';

/** A color as a browser serializes one in a computed gradient: a color function, hex, or keyword. */
const COLOR_TOKEN =
  /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)|#[0-9a-f]{3,8}\b|\btransparent\b/gi;

/** A background image whose opacity its colors cannot tell: an image, or an unresolved stop. */
const UNREADABLE_IMAGE =
  /\b(?:url|image|image-set|cross-fade|element|paint|color-mix)\(|\bcurrentcolor\b/i;

/**
 * The custom property each surface's own stand-in carries its value in, exactly as the stylesheet
 * gives it to the stand-in's background, so the value can be asked whether it is a background
 * color at all.
 */
const SURFACE_VALUE = '--calendar-card-surface-value';

/** What the card opened full size lies on: the window's opaque color, on a see-through theme alone. */
const GROUND_UNDER = '--calendar-card-ground-under';

/** What a solid window has its color in: its own background, and what the card reads. */
const WINDOW = ['background-color', GROUND_UNDER];

//-----------------------------------------------------------------------------
// SURFACE
//-----------------------------------------------------------------------------

/**
 * The color a surface is painted, where the stylesheet's would let what is under it show
 * through.
 *
 * Such a surface is laid over the theme's page color, which is what the theme's text is made to
 * be read on, and that over black under light text or white under dark text, so the result is
 * opaque whatever the page color is. An opaque surface is left to the stylesheet.
 *
 * Neither the color scheme nor the card background can say which way a theme leans: a light
 * mode can set white text on a dark page, under a gray card. The text can.
 *
 * @param surface - The surface's background color as the stylesheet resolves it
 * @param page - The theme's page color, when there is one to read
 * @param ink - The surface's text color, when there is one to read
 * @returns An opaque `rgb()` color, or undefined where the surface is opaque already
 */
export function opaqueSurface(
  surface: Rgba,
  page: Rgba | undefined,
  ink: Rgba | undefined,
): string | undefined {
  if (surface[3] === 255) return undefined;

  const lightInk = ink !== undefined && 0.2126 * ink[0] + 0.7152 * ink[1] + 0.0722 * ink[2] > 127.5;
  let under: number[] = lightInk ? [0, 0, 0] : [255, 255, 255];
  for (const layer of [page, surface]) {
    if (!layer) continue;
    const alpha = layer[3] / 255;
    under = under.map((channel, i) => layer[i] * alpha + channel * (1 - alpha));
  }
  const [red, green, blue] = under.map(Math.round);
  return `rgb(${red}, ${green}, ${blue})`;
}

/**
 * Reads a color the browser has resolved, by painting it on a 1×1 canvas and reading the pixel
 * back, so any syntax the browser paints is read alike. Undefined for a color the canvas cannot
 * parse. A canvas resolves nothing against an element, so `currentColor` would read as black
 * there; every color given to it is a computed value for that reason.
 *
 * @param context - A 2D context on a 1×1 canvas
 * @param color - The color, as CSS
 * @returns Its channels and alpha
 */
function readColor(context: CanvasRenderingContext2D, color: string): Rgba | undefined {
  context.fillStyle = UNREAD_FILL;
  context.fillStyle = color;
  if (context.fillStyle === UNREAD_FILL) return undefined;
  context.clearRect(0, 0, 1, 1);
  context.fillRect(0, 0, 1, 1);
  const [red, green, blue, alpha] = context.getImageData(0, 0, 1, 1).data;
  return [red, green, blue, alpha];
}

/**
 * The colors of the gradients a surface's background image is made of.
 *
 * A theme's card background may be a gradient rather than a color, and then the computed
 * background color is transparent whether the gradient is or not. Its stops say which: a
 * gradient whose every stop is opaque covers what is under it, and is left as it is. An image,
 * or a stop the browser left unresolved, says nothing of the sort.
 *
 * @param image - The computed `background-image`
 * @returns The stops' colors, an empty list for no image, or undefined where they cannot be read
 */
export function gradientColors(image: string): string[] | undefined {
  if (image === '' || image === 'none') return [];
  if (UNREADABLE_IMAGE.test(image)) return undefined;
  return image.match(COLOR_TOKEN) ?? undefined;
}

/**
 * The colors a surface is drawn in, as the browser computes them.
 */
export interface SurfaceColors {
  /** The computed background color. */
  background: string;
  /** The computed background image. */
  image: string;
  /** The computed text color. */
  ink: string;
  /**
   * The theme's page color, as the browser resolves it inside the surface, so a theme written
   * with `light-dark()` or `currentColor` reads as a color a canvas can paint. Transparent where
   * the theme sets none, and empty where there is nothing to read it off.
   */
  page: () => string;
}

/**
 * The opaque color a surface is painted, where the colors the stylesheet gives it are
 * see-through, read through a 1×1 canvas so any syntax the browser paints is read alike (see
 * {@link opaqueSurface}). Undefined where the surface is opaque already, a gradient whose every
 * stop is opaque included, where its color cannot be read, and in a browser without a 2D
 * canvas: each of those leaves the surface as the stylesheet paints it.
 *
 * @param doc - The document the surface is in, which makes the canvas
 * @param colors - The surface's colors
 * @returns An opaque `rgb()` color, or undefined
 */
export function opaqueSurfaceColor(doc: Document, colors: SurfaceColors): string | undefined {
  const canvas = doc.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return undefined;

  const color = readColor(context, colors.background);
  if (!color) return undefined;
  const stops = gradientColors(colors.image);
  if (stops?.length && stops.every((stop) => readColor(context, stop)?.[3] === 255)) {
    return undefined;
  }
  return opaqueSurface(color, readColor(context, colors.page()), readColor(context, colors.ink));
}

/**
 * The opaque color a box is given where its own background is see-through: that background, however
 * it was set, over what the box lies on. An image or a gradient in it counts as clear, but for a
 * gradient that is opaque throughout and `asPainted`, which hides what is under it by itself.
 *
 * @param box - The box
 * @param asPainted - Whether its background stays as it is, over the color
 * @returns The color, or undefined where the box is opaque
 */
function solidUnder(box: Element, asPainted = false): string | undefined {
  const style = getComputedStyle(box);
  // How a browser writes an opaque sRGB color, which every theme but a see-through one has.
  if (style.backgroundColor.startsWith('rgb(')) return undefined;
  return opaqueSurfaceColor(box.ownerDocument, {
    background: style.backgroundColor,
    image: asPainted ? style.backgroundImage : '',
    ink: style.color,
    page: () =>
      style.getPropertyValue(GROUND_UNDER) || style.getPropertyValue('--primary-background-color'),
  });
}

/**
 * Makes the full-size window solid where the theme makes its cards see-through, or the dashboard
 * shows through it and its text runs through the card's (backlog item 928): the theme's card
 * background over its page color, on the frame itself, so it reaches the frame's edge and corners
 * exactly. The card lies on it, and so does what is pinned in the card. An opaque theme's window is
 * left to the stylesheet.
 *
 * @param frame - The window's frame
 */
export function layWindow(frame: HTMLElement): void {
  for (const property of WINDOW) setSurfaceColor(frame, property, undefined);
  const solid = solidUnder(frame, true);
  for (const property of WINDOW) setSurfaceColor(frame, property, solid);
}

/**
 * The opaque color the card is drawn in, for what stays in place over its scrolling events
 * (`styles/pinned.ts`): the color it paints, a card-mod rule's included.
 *
 * @param card - The `ha-card`
 * @returns The color
 */
export function cardGround(card: Element): string {
  return solidUnder(card) ?? getComputedStyle(card).backgroundColor;
}

/** The color of what covers rows at rest too, on a see-through card alone (`OPAQUE_GROUND`). */
const COVER_GROUND = '--calendar-card-cover-ground';

/** What covers them: the way back to a day, "Show all" under List in columns, a lane's message. */
const COVERS = '.month-return, .list-show-all, .grid-lane-says > div';

/** A card's colors as they start to change, and once they have or are called off. */
const FADES = ['transitionrun', 'transitionend', 'transitioncancel'] as const;

/** Follows a card whose colors change without an update, as with the browser's color scheme. */
const recover = (ev: Event): void => {
  const card = ev.currentTarget as Element;
  if (ev.target !== card) return;
  if (card.querySelector(COVERS)) groundCovers(card);
  else for (const fade of FADES) card.removeEventListener(fade, recover);
};

/**
 * Hands what covers rows at rest the opaque color a see-through card's background comes to, which
 * CSS alone can't tell: the theme's page color may be see-through as well. An opaque background is
 * left to the stylesheet. Called after every update, and as the card fades into other colors.
 *
 * Read off the first of them rather than the card, which fades from one theme to the next: caught at
 * its start, a card on its way to see-through still computes as opaque.
 *
 * @param card - The `ha-card`, if there is one
 */
export function groundCovers(card: Element | null): void {
  const covers = card?.querySelectorAll<HTMLElement>(COVERS);
  if (!card || !covers?.length) return;
  for (const fade of FADES) card.addEventListener(fade, recover);
  for (const cover of covers) setSurfaceColor(cover, COVER_GROUND, undefined);
  const own = getComputedStyle(covers[0]);
  // How a browser writes an opaque sRGB color, which every theme but a see-through one has.
  if (own.backgroundColor.startsWith('rgb(')) return;
  const solid = opaqueSurfaceColor(covers[0].ownerDocument, {
    background: own.backgroundColor,
    image: own.backgroundImage,
    ink: own.textDecorationColor,
    page: () => own.columnRuleColor,
  });
  for (const cover of covers) setSurfaceColor(cover, COVER_GROUND, solid);
}

/**
 * Whether a value the stylesheet paints a background with is no background color: an image, or a
 * shorthand such as `#1c1c1c no-repeat`. Such a value paints as a background and is invalid as a
 * background color, so a background color falling back to it is transparent. A browser without
 * `CSS.supports` is taken to have none, and an empty value to be unknown.
 *
 * @param value - The value as the browser computes it
 * @returns True where it cannot be a background color
 */
function isNoBackgroundColor(value: string): boolean {
  const written = value.trim();
  return (
    written !== '' &&
    typeof CSS !== 'undefined' &&
    typeof CSS.supports === 'function' &&
    !CSS.supports('background-color', written)
  );
}

/**
 * The background color to hand a surface, or undefined to leave it the stylesheet's.
 *
 * Both surfaces are painted the same way. The stylesheet gives the surface's background color a
 * custom property, falling back to the color it would have had, and this is what goes in it:
 * the opaque color where the surface would be see-through ({@link opaqueSurfaceColor}), and
 * nothing where its value is an opaque background color. The surface's own background is never
 * written, so a card-mod rule that sets it wins as it would against the stylesheet, a see-through
 * one included, and a transition on it cannot be read halfway.
 *
 * The colors are read off two hidden stand-ins drawn inside the surface, which the stylesheet
 * gives the surface's own background and the theme's page color, so each is read as the browser
 * resolves it, a theme changed since the last read included. They are drawn with the surface
 * rather than added for the read: the card's mutation observers take an element added or removed
 * anywhere in the card for a change of the grid's structure, and refit every block for it.
 *
 * Where the surface's value is no background color, its color is handed back unchanged when
 * opaque: the stylesheet's fallback takes the background color from the same value a second
 * time, so a value that also draws an image, or that a theme or a card-mod rule writes as a
 * background shorthand, `#1c1c1c no-repeat` say, would leave the surface transparent. The value
 * is read off the own stand-in (`--calendar-card-surface-value`). Nothing is written for a value
 * that is a background color, so an opaque theme's surface stays exactly as the stylesheet
 * paints it, and a rule changing the value under the pointer still reaches it.
 *
 * @param own - The stand-in in the surface's own background
 * @param page - The stand-in in the theme's page color
 * @param ink - The surface, whose text color is read
 * @returns The color, or undefined
 */
export function surfaceColor(own: Element, page: Element, ink: Element): string | undefined {
  const style = getComputedStyle(own);
  const background = style.backgroundColor;
  const image = style.backgroundImage;
  const opaque = opaqueSurfaceColor(own.ownerDocument, {
    background,
    image,
    ink: getComputedStyle(ink).color,
    page: () => getComputedStyle(page).backgroundColor,
  });
  if (opaque !== undefined) return opaque;
  const drawsImage = image !== '' && image !== 'none';
  return drawsImage || isNoBackgroundColor(style.getPropertyValue(SURFACE_VALUE))
    ? background
    : undefined;
}

/**
 * Hands a surface its color in a custom property, or takes the property away for none. Nothing
 * is written when the value is the one it already holds.
 *
 * @param surface - The element painted
 * @param property - The custom property its stylesheet reads
 * @param color - The color, from {@link surfaceColor}
 */
export function setSurfaceColor(
  surface: HTMLElement,
  property: string,
  color: string | undefined,
): void {
  if (color === undefined) surface.style.removeProperty(property);
  else if (surface.style.getPropertyValue(property) !== color) {
    surface.style.setProperty(property, color);
  }
}

//-----------------------------------------------------------------------------
// A MENU'S CHECK
//-----------------------------------------------------------------------------

/** The contrast a graphic needs against what it sits on, by WCAG 2.2's 1.4.11. */
const GRAPHIC_CONTRAST = 3;

/**
 * A color's relative luminance, as WCAG 2 reads it.
 *
 * @param color - An opaque color
 * @returns Its luminance, 0 to 1
 */
function luminance(color: Rgba): number {
  const channel = (value: number) => {
    const share = value / 255;
    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(color[0]) + 0.7152 * channel(color[1]) + 0.0722 * channel(color[2]);
}

/**
 * The contrast of two colors, by WCAG 2.
 *
 * @param a - One opaque color
 * @param b - The other
 * @returns The ratio, 1 to 21
 */
function contrast(a: Rgba, b: Rgba): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

/**
 * Lays a color, with its alpha, over an opaque one.
 *
 * @param top - The color laid over
 * @param under - The opaque color under it
 * @returns The opaque result
 */
function layOver(top: Rgba, under: Rgba): Rgba {
  const alpha = top[3] / 255;
  const [red, green, blue] = [0, 1, 2].map((i) => top[i] * alpha + under[i] * (1 - alpha));
  return [red, green, blue, 255];
}

/**
 * Whether a menu's check, tinted toward the theme's primary color, holds 3:1 on its menu, resting
 * and on a row washed by a press, which is the strongest of the row's washes. Its ink mixes the
 * primary with the text color, which every Home Assistant color clears on the default themes,
 * light and dark; a theme whose primary sits close to its card's color, a white primary over gray
 * text say, does not.
 *
 * @param check - The check's ink
 * @param surface - The menu's opaque surface
 * @param pressed - The press wash, with its alpha
 * @returns True where it holds
 */
export function checkHolds(check: Rgba, surface: Rgba, pressed: Rgba): boolean {
  // A translucent ink is laid over whatever is under it: the surface at rest, the wash pressed.
  const washed = layOver(pressed, surface);
  return (
    Math.min(
      contrast(layOver(check, surface), surface),
      contrast(layOver(check, washed), washed),
    ) >= GRAPHIC_CONTRAST
  );
}

/**
 * The ink a menu's check falls back to: the menu's text color where the tinted ink would not hold
 * ({@link checkHolds}), and where the menu's surface is no color that can be tested, as an opaque
 * gradient's is; else undefined, to keep the tint. Undefined too where the check or the wash
 * cannot be read, and in a browser without a 2D canvas.
 *
 * @param doc - The document the menu is in, which makes the canvas
 * @param colors - The tinted ink, the press wash, and the menu's surface and text color, as the
 *   browser computes them
 * @returns The text color, or undefined
 */
export function checkFallback(
  doc: Document,
  colors: { check: string; pressed: string; surface: string; text: string },
): string | undefined {
  const canvas = doc.createElement('canvas');
  canvas.width = 1;
  canvas.height = 1;
  const context = canvas.getContext?.('2d', { willReadFrequently: true });
  if (!context) return undefined;
  const check = readColor(context, colors.check);
  const pressed = readColor(context, colors.pressed);
  const surface = readColor(context, colors.surface);
  if (!check || !pressed) return undefined;
  if (!surface || surface[3] !== 255) return colors.text;
  return checkHolds(check, surface, pressed) ? undefined : colors.text;
}
