/**
 * A profile's avatar (backlog item 821): what it draws, its letters, and its markup, shared by the
 * card and `todos.js`, so a chip, a lane, an event row, the sidebar and a to-do's dialog draw one
 * avatar alike. Always round. The card resolves a profile to {@link AvatarData}
 * (`rendering/avatar.ts` › `resolveAvatar`) and hands the data to `todos.js` through the kit; both
 * draw it with {@link renderAvatar}, each with its own Lit, and style it with
 * {@link avatarStyles}.
 *
 * Nothing here imports Lit or the card: the html and css tags come in as arguments, so the module
 * sits in both graphs (`rollup.config.mjs` › `todosGraph`).
 */

import type { CSSResult, TemplateResult, css as cssTag, html as htmlTag } from 'lit';

import type { renderPicture } from '../rendering/picture';

/** What an avatar draws inside its circle. */
export type AvatarShape =
  /** A picture filling the circle; `letters` take its place where it fails to load. */
  | { readonly kind: 'picture'; readonly src: string; readonly letters: string }
  /** An `mdi:` icon, `home-assistant` already resolved, on a disc filled in the color. */
  | { readonly kind: 'icon'; readonly icon: string }
  /** An emoji in its own colors, on a disc filled in the color. */
  | { readonly kind: 'emoji'; readonly text: string }
  /** One or two letters, upper case, never empty, in the color on a tinted disc. */
  | { readonly kind: 'initials'; readonly letters: string };

/** A resolved avatar: what it draws, in what color, for whom. */
export interface AvatarData {
  readonly shape: AvatarShape;
  /** The profile's color as written; unset draws the neutral gray disc. */
  readonly color?: string;
  /** The profile's name, which the avatar never says aloud: it is decorative beside it. */
  readonly name: string;
}

/**
 * What an avatar is drawn with: the html tag of the Lit drawing it, and the card's one picture
 * template (`rendering/picture.ts`), the kit's `picture` in `todos.js`.
 */
export interface AvatarTags {
  readonly html: typeof htmlTag;
  readonly picture: typeof renderPicture;
}

/** How one surface draws an avatar. */
export interface AvatarOptions {
  /** The circle's diameter, a CSS length; unset, the surface's stylesheet sizes it. */
  readonly size?: string;
  /** A circle under about 16px, a Month line's or a Grid block's: initials draw one letter. */
  readonly small?: boolean;
  /** Classes added to the avatar's own. */
  readonly className?: string;
  /**
   * The name it is read by, where it stands in for one, as a picture label's words were ahead of
   * an event's title; unset, it is hidden from assistive technology, as beside a name it repeats.
   */
  readonly label?: string;
}

/** The icon a name with no letter in it draws. */
export const NO_LETTERS_ICON = 'mdi:account';

/** The separators between the words of a name, beside whitespace: `·`, `&`, `-`, `/`, `_`. */
const WORD_BREAK = /[\s·&\-/_]+/u;

/** A letter, in any script. */
const LETTER = /\p{L}/u;

/** Scripts whose two letters fit a circle at the narrow pair's size. */
const NARROW_SCRIPT = /^[\p{Script=Latin}\p{Script=Greek}\p{Nd}]*$/u;

type GraphemeSegmenter = {
  segment(text: string): Iterable<{ segment: string }>;
};

const Segmenter = (
  Intl as unknown as {
    Segmenter?: new (locales?: string, options?: { granularity: 'grapheme' }) => GraphemeSegmenter;
  }
).Segmenter;
const GRAPHEMES = Segmenter ? new Segmenter(undefined, { granularity: 'grapheme' }) : null;

/**
 * A text's graphemes, as a reader counts characters: an accented letter or a joined emoji is one.
 *
 * @param text - The text
 * @returns Its graphemes, in order
 */
export function graphemes(text: string): string[] {
  return GRAPHEMES ? Array.from(GRAPHEMES.segment(text), (each) => each.segment) : Array.from(text);
}

/**
 * Upper case in a locale, falling back to the browser's where it cannot read the locale.
 *
 * @param text - The text
 * @param locale - The card's language
 * @returns The text, upper case
 */
function upper(text: string, locale?: string): string {
  try {
    return text.toLocaleUpperCase(locale);
  } catch {
    return text.toLocaleUpperCase();
  }
}

/**
 * A name's initials: the first letter of its first word, and of its second where it has one. A
 * word with no letter, an emoji, is skipped.
 *
 * @param name - The name
 * @param locale - The card's language, for upper case
 * @returns One or two letters; '' for a name with no letter at all
 */
export function initialsOf(name: string, locale?: string): string {
  // Each letter is upper-cased on its own and kept to one character, so "ß" stays one letter
  // rather than becoming "SS".
  return name
    .split(WORD_BREAK)
    .map((word) => graphemes(word).find((each) => LETTER.test(each)))
    .filter((first): first is string => first !== undefined)
    .slice(0, 2)
    .map((letter) => graphemes(upper(letter, locale))[0] ?? letter)
    .join('');
}

/**
 * The letters a circle draws: both, or the first alone in a small circle, where two smear.
 *
 * @param letters - The initials
 * @param small - Whether the circle is under about 16px
 * @returns The letters drawn
 */
export function avatarLetters(letters: string, small: boolean): string {
  if (!small) return letters;
  return graphemes(letters)[0] ?? '';
}

/**
 * Whether two letters need the smaller size a wide script takes (Cyrillic, Han, Hangul, …).
 *
 * @param letters - The letters drawn
 * @returns True for letters outside Latin and Greek
 */
export function lettersAreWide(letters: string): boolean {
  return !NARROW_SCRIPT.test(letters);
}

/**
 * An avatar, round, hidden from assistive technology: its profile's name is said beside it.
 *
 * @param tags - The html tag and the picture template it is drawn with
 * @param data - The avatar
 * @param options - How this surface draws it
 * @returns The avatar
 */
export function renderAvatar(
  tags: AvatarTags,
  data: AvatarData,
  options: AvatarOptions = {},
): TemplateResult {
  const { html, picture } = tags;
  const { shape, color } = data;
  const small = options.small === true;
  const letters = shape.kind === 'picture' || shape.kind === 'initials' ? shape.letters : '';
  const drawn = avatarLetters(letters, small);
  const count = graphemes(drawn).length;
  const classes = [
    'ccp-avatar',
    `ccp-avatar-${shape.kind}`,
    color === undefined ? 'ccp-avatar-neutral' : '',
    count > 1
      ? lettersAreWide(drawn)
        ? 'ccp-avatar-pair ccp-avatar-wide'
        : 'ccp-avatar-pair'
      : '',
    options.className ?? '',
  ]
    .filter(Boolean)
    .join(' ');
  const style = [
    color === undefined ? '' : `--ccp-avatar-color: ${color}`,
    options.size === undefined ? '' : `--ccp-avatar-size: ${options.size}`,
  ]
    .filter(Boolean)
    .join('; ');
  // Letters and an emoji are SVG text, which lays out no line: WebKit's line clamp counts a line
  // of text inside an avatar leading a clamped title, and drew "…" after a title that fit.
  const lettersPart = svgText(
    html,
    'ccp-avatar-letters',
    drawn,
    count > 1 ? (lettersAreWide(drawn) ? 38 : 44) : 56,
  );
  if (shape.kind === 'picture') holdPicture(shape.src);
  const inner =
    shape.kind === 'picture'
      ? html`${picture(shape.src, {
          className: 'ccp-avatar-img',
          alt: '',
          onError: pictureFailed,
          onLoad: pictureLoaded,
        })}${lettersPart}`
      : shape.kind === 'icon'
        ? html`<ha-icon class="ccp-avatar-mdi" icon=${shape.icon}></ha-icon>`
        : shape.kind === 'emoji'
          ? svgText(html, 'ccp-avatar-glyph', shape.text, 60)
          : lettersPart;
  // An avatar with no color or size of its own carries no style, rather than an empty one.
  if (options.label !== undefined) {
    return style === ''
      ? html`<span class=${classes} role="img" aria-label=${options.label}>${inner}</span>`
      : html`<span class=${classes} style=${style} role="img" aria-label=${options.label}
          >${inner}</span
        >`;
  }
  return style === ''
    ? html`<span class=${classes} aria-hidden="true">${inner}</span>`
    : html`<span class=${classes} style=${style} aria-hidden="true">${inner}</span>`;
}

/** Avatar pictures held, by address, most recently drawn last (backlog item 850). */
const held = new Map<string, HTMLImageElement>();

/** Addresses that failed to load, so a draw does not ask for them again. */
const failed = new Set<string>();

/** At most this many of each: more than a dashboard's profiles, so only addresses long out of use leave. */
const MOST_HELD = 32;

/**
 * Holds one decoded copy of an avatar's picture (backlog item 850). Each view draws its own
 * `<img>` elements, so leaving the To-dos view for Grid or Month draws new ones; where nothing else
 * held the picture, Safari could let it go from memory meanwhile, and the new elements then
 * painted blank until it loaded and decoded again, for seconds with a dashboard's other pictures in
 * memory. A held image keeps the picture in the browser's memory cache, decoded, so every new
 * element finds it ready.
 *
 * Only a picture that loads stays held, so the addresses an editor's field passes through while
 * someone types one never take a place. The `MOST_HELD` most recently drawn are kept; drawing one
 * again keeps it, and the one drawn longest ago gives up its place. Not held in a page without
 * `Image`.
 *
 * @param src - The picture's address
 */
export function holdPicture(src: string): void {
  const kept = held.get(src);
  if (kept !== undefined) {
    held.delete(src);
    held.set(src, kept);
    return;
  }
  if (typeof Image === 'undefined' || failed.has(src)) return;
  // Not an <img> drawn: an image no element shows, which holds the picture in memory.
  const image = new Image();
  image.decoding = 'async';
  image.src = src;
  held.set(src, image);
  if (held.size > MOST_HELD) held.delete(held.keys().next().value!);
  const release = () => {
    if (held.get(src) === image) held.delete(src);
    failed.add(src);
    if (failed.size > MOST_HELD) failed.delete(failed.values().next().value!);
  };
  if (typeof image.decode === 'function') image.decode().catch(release);
  else image.addEventListener('error', release, { once: true });
}

/**
 * Text centered in the avatar's circle, at a share of its diameter.
 *
 * @param html - Lit's html tag
 * @param className - The text's class
 * @param text - The letters or the emoji
 * @param share - Its size, in hundredths of the diameter
 * @returns The text, as SVG
 */
function svgText(
  html: AvatarTags['html'],
  className: string,
  text: string,
  share: number,
): TemplateResult {
  // One line, so the text holds the letters alone, as the tests and the fit read them.
  // prettier-ignore
  return html`<svg class=${className} viewBox="0 0 100 100" focusable="false"><text x="50" y="50" text-anchor="middle" dominant-baseline="central" font-size=${share}>${text}</text></svg>`;
}

/**
 * Whether a written `avatar_size` is below the size two letters need, so the avatar draws one, as a
 * Month line's does. Only a pixel size can be judged before layout; any other unit is taken as
 * large enough.
 *
 * @param size - The size as written
 * @returns True for a pixel size under 16
 */
export function isSmallAvatarSize(size: string | undefined): boolean {
  const px = size === undefined ? undefined : /^\s*(\d+(?:\.\d+)?)px\s*$/i.exec(size)?.[1];
  return px !== undefined && Number(px) < 16;
}

/**
 * Whether the avatar ahead of a row's title draws one letter: unset, it is a label's 1em, 14px at
 * the card's text size, under the 16px two letters need; written, as {@link isSmallAvatarSize}.
 *
 * @param size - The profile's `avatar_size` as written; undefined where it writes none
 * @returns True unset, and for a pixel size under 16
 */
export function isSmallRowAvatar(size: string | undefined): boolean {
  return size === undefined || isSmallAvatarSize(size);
}

/** Set on an avatar whose picture failed to load, which then shows its letters. */
export const AVATAR_PICTURE_FAILED = 'data-avatar-failed';

/**
 * Shows a failed picture's letters in its place.
 *
 * @param ev - The picture's `error` event
 */
function pictureFailed(ev: Event): void {
  (ev.currentTarget as Element).parentElement?.setAttribute(AVATAR_PICTURE_FAILED, '');
}

/**
 * Takes the letters away again once a picture loads, as one given a new address may.
 *
 * @param ev - The picture's `load` event
 */
function pictureLoaded(ev: Event): void {
  (ev.currentTarget as Element).parentElement?.removeAttribute(AVATAR_PICTURE_FAILED);
}

/**
 * The avatars' stylesheet, built with the css tag of the Lit adopting it: the card's root, and
 * every root `todos.js` draws in.
 *
 * @param css - The css tag (never quoted in backticks here: the build's comment stripper reads a
 *   backtick after the word as a stylesheet opening)
 * @returns The stylesheet
 */
export function avatarStyles(css: typeof cssTag): CSSResult {
  return css`
    /* One circle for every kind. A surface sets --ccp-avatar-size; 1.2em beside text otherwise,
       and a row's avatar takes a label's 1em (.row-avatar). Letters sit on the color mixed 20%
       into the card; an icon and an emoji sit on a disc filled in it. */
    .ccp-avatar {
      --ccp-avatar-disc: color-mix(
        in srgb,
        var(--ccp-avatar-color) 20%,
        var(--card-background-color, #fff)
      );
      --ccp-avatar-diameter: var(--ccp-avatar-size, 1.2em);
      position: relative;
      display: inline-grid;
      flex: none;
      place-items: center;
      box-sizing: border-box;
      inline-size: var(--ccp-avatar-diameter);
      block-size: var(--ccp-avatar-diameter);
      overflow: hidden;
      border-radius: 50%;
      background: var(--ccp-avatar-disc);
      color: var(--ccp-avatar-ink, var(--primary-text-color));
      font-family: inherit;
      font-weight: 700;
      line-height: 1;
      text-align: center;
      /* A title's hanging indent around it would push its letters out of the circle. */
      text-indent: 0;
      white-space: nowrap;
      vertical-align: middle;
      user-select: none;
    }

    .ccp-avatar > * {
      grid-area: 1 / 1;
    }

    /* The ring, one rule for every avatar on every surface: a hairline drawn above what the circle
       holds, so it is the same line over a picture as round a disc, in the avatar's color mixed
       55% into the card. --ccp-avatar-ring is its width, and its default here is the one place
       that decides whether avatars have a ring at all. */
    .ccp-avatar::after {
      content: '';
      position: absolute;
      inset: 0;
      border-radius: 50%;
      box-shadow: inset 0 0 0 var(--ccp-avatar-ring, 0px) var(--ccp-avatar-ring-color);
      pointer-events: none;
    }

    .ccp-avatar {
      --ccp-avatar-ring-color: var(--ccp-avatar-color);
    }

    @supports (color: color-mix(in srgb, red, blue)) {
      .ccp-avatar {
        --ccp-avatar-ring-color: color-mix(
          in srgb,
          var(--ccp-avatar-color) 55%,
          var(--card-background-color, #fff)
        );
      }
    }

    /* A picture is clipped once, by the circle, with nothing painted behind it: a disc under it
       showed through the anti-aliased pixels of its edge as a fringe in the disc's color. Its
       letters' disc comes back once it fails. */
    .ccp-avatar.ccp-avatar-picture:not([data-avatar-failed]) {
      background: transparent;
    }

    /* A to-do's assignee: the avatar as the face itself, sized as every face is. */
    .ccp-avatar.todo-face {
      --ccp-avatar-size: var(--todo-face);
    }

    /* The circle's whole box; the text inside it is sized in hundredths of the diameter. */
    .ccp-avatar-letters,
    .ccp-avatar-glyph {
      inline-size: 100%;
      block-size: 100%;
      overflow: visible;
      fill: currentColor;
      letter-spacing: 0;
    }

    .ccp-avatar-img {
      inline-size: 100%;
      block-size: 100%;
      object-fit: cover;
    }

    .ccp-avatar-img + .ccp-avatar-letters {
      visibility: hidden;
    }

    .ccp-avatar[data-avatar-failed] .ccp-avatar-img {
      display: none;
    }

    .ccp-avatar[data-avatar-failed] .ccp-avatar-letters {
      visibility: visible;
    }

    /* No margin: the card gives every ha-icon 4px at its inline end, which drew an icon avatar's
       glyph 2px off its circle's center. */
    .ccp-avatar-mdi {
      --mdc-icon-size: calc(var(--ccp-avatar-diameter) * 0.64);
      display: inline-flex;
      margin: 0;
    }

    .ccp-avatar-glyph {
      font-weight: 400;
    }

    /* Letters: the color mixed toward the text color, which keeps 4.5:1 on the disc on a light and
       a dark card alike; where relative colors work, the color itself, darkened or lightened only
       as far as 4.5:1 needs. --calendar-card-avatar-dark is 1 on a dark card or panel. */
    .ccp-avatar {
      --ccp-avatar-ink: color-mix(in srgb, var(--ccp-avatar-color) 40%, var(--primary-text-color));
    }

    @supports (color: color-mix(in oklab, red, blue)) {
      .ccp-avatar {
        --ccp-avatar-ink: color-mix(
          in oklab,
          var(--ccp-avatar-color) 45%,
          var(--primary-text-color)
        );
      }
    }

    /* Behind content-visibility and round() as the card's other relative colors are: Safari 16.4
       to 17.6 and Chrome 119 to 124 fail on a relative color whose origin is a color-mix(). */
    @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
      (width: round(1px, 1px)) {
      .ccp-avatar {
        --ccp-avatar-ink: oklch(
          from var(--ccp-avatar-color)
            calc(
              min(l, 0.48) * (1 - var(--calendar-card-avatar-dark, 0)) + max(l, 0.76) *
                var(--calendar-card-avatar-dark, 0)
            )
            calc(
              c * (1 - var(--calendar-card-avatar-dark, 0)) + min(c, 0.16) *
                var(--calendar-card-avatar-dark, 0)
            )
            h
        );
      }
    }

    .dark {
      --calendar-card-avatar-dark: 1;
    }

    .light {
      --calendar-card-avatar-dark: 0;
    }

    /* An icon or an emoji: the disc filled in the color, an icon white or black. Where pow() is
       unknown, whichever holds more contrast by WCAG 2's luminance (y in XYZ; at 0.179 both hold
       4.58:1); APCA decides where it works (below). Where relative colors are unknown the disc is
       tinted as the letters' is and the icon takes the text color. */
    .ccp-avatar.ccp-avatar-icon,
    .ccp-avatar.ccp-avatar-emoji {
      color: var(--ccp-avatar-glyph-ink, var(--primary-text-color));
    }

    @supports (color: color(from red xyz-d65 x y z)) and (content-visibility: auto) and
      (width: round(1px, 1px)) {
      .ccp-avatar.ccp-avatar-icon,
      .ccp-avatar.ccp-avatar-emoji {
        background: var(--ccp-avatar-color);
        --ccp-avatar-glyph-ink: color(
          from var(--ccp-avatar-color) xyz-d65 calc(0.9505 * clamp(0, (0.179 - y) * 100000, 1))
            clamp(0, (0.179 - y) * 100000, 1) calc(1.089 * clamp(0, (0.179 - y) * 100000, 1))
        );
      }
    }

    /* Where pow() works too, white or black is chosen as APCA reads them, which tells mid-tones
       apart as an eye does: WCAG 2's luminance put black on Home Assistant's green, red, blue, teal
       and pink, where white reads clearer. Its Ys (sRGB to the power 2.4) at 0.342 gives the two
       the same lightness contrast, Lc 54.5; below it white holds more. */
    @supports (color: color(from red srgb r g b)) and (width: calc(1px * pow(2, 2))) and
      (content-visibility: auto) and (width: round(1px, 1px)) {
      .ccp-avatar.ccp-avatar-icon,
      .ccp-avatar.ccp-avatar-emoji {
        --ccp-avatar-glyph-ink: color(
          from var(--ccp-avatar-color) srgb
            clamp(
              0,
              (
                  0.342 -
                    (
                      0.2126729 * pow(max(r, 0), 2.4) + 0.7151522 * pow(max(g, 0), 2.4) + 0.072175 *
                        pow(max(b, 0), 2.4)
                    )
                ) *
                100000,
              1
            )
            clamp(
              0,
              (
                  0.342 -
                    (
                      0.2126729 * pow(max(r, 0), 2.4) + 0.7151522 * pow(max(g, 0), 2.4) + 0.072175 *
                        pow(max(b, 0), 2.4)
                    )
                ) *
                100000,
              1
            )
            clamp(
              0,
              (
                  0.342 -
                    (
                      0.2126729 * pow(max(r, 0), 2.4) + 0.7151522 * pow(max(g, 0), 2.4) + 0.072175 *
                        pow(max(b, 0), 2.4)
                    )
                ) *
                100000,
              1
            )
        );
      }
    }

    /* No color: a neutral gray disc, the text color mixed 12% into the card, and letters, icon and
       ring in the text color, on every kind. */
    .ccp-avatar.ccp-avatar-neutral {
      --ccp-avatar-color: var(--primary-text-color);
      --ccp-avatar-ink: var(--primary-text-color);
      --ccp-avatar-glyph-ink: var(--primary-text-color);
      --ccp-avatar-disc: color-mix(
        in srgb,
        var(--primary-text-color) 12%,
        var(--card-background-color, #fff)
      );
      background: var(--ccp-avatar-disc);
    }

    @supports not (color: color-mix(in srgb, red, blue)) {
      .ccp-avatar,
      .ccp-avatar.ccp-avatar-neutral {
        background: var(--secondary-background-color, #e5e5e5);
        color: var(--primary-text-color);
      }
    }

    /* Forced colors ring every avatar, whatever the ring's width, so its circle keeps an edge. */
    @media (forced-colors: active) {
      .ccp-avatar,
      .ccp-avatar.ccp-avatar-icon,
      .ccp-avatar.ccp-avatar-emoji,
      .ccp-avatar.ccp-avatar-neutral {
        forced-color-adjust: none;
        background: Canvas;
        color: CanvasText;
      }

      .ccp-avatar::after {
        box-shadow: inset 0 0 0 1px CanvasText;
      }
    }
  `;
}

/**
 * The ring a profile's color draws on its avatar wherever profiles are listed (DESIGN A42, backlog
 * item 868): the editor's Profiles block, All Calendars & Lists and a profile's page, and the
 * filter's menu. Only the card and the editor import it, so `todos.js` carries none of it.
 *
 * The color is shown once. An icon or an emoji sits on a disc filled in it already, so it takes
 * only the edge; letters, the empty disc of `avatar: none` and a picture that failed sit on a disc
 * that is no swatch, so the ring is drawn on the disc; a picture, which carries no color, is drawn
 * smaller inside a gap, with the ring around it, so every avatar keeps one diameter. The edge is a
 * 1px hairline of the color mixed toward the text color, which keeps a yellow or a white ring
 * apart from a light surface and a black or a navy one from a dark surface; without color-mix()
 * it is the divider, as the card's other mixes fall back to a neutral line.
 *
 * A surface sizes it through --ccp-ring (the ring's width, the edge included) and --ccp-ring-pad
 * (a picture's inset).
 *
 * @param css - The css tag of the Lit adopting it
 * @param scope - The avatars it rings: the selector of their ancestor, as Lit's unsafeCSS()
 *   (a one-selector css template would be reformatted into a declaration)
 * @returns The stylesheet
 */
export function avatarRingStyles(css: typeof cssTag, scope: CSSResult): CSSResult {
  return css`
    ${scope} .ccp-avatar {
      --ccp-ring-edge: var(--divider-color);
    }

    @supports (color: color-mix(in srgb, red, blue)) {
      ${scope} .ccp-avatar {
        --ccp-ring-edge: color-mix(in srgb, var(--ccp-avatar-color) 45%, var(--primary-text-color));
      }
    }

    ${scope} .ccp-avatar::after {
      box-shadow:
        inset 0 0 0 1px var(--ccp-ring-edge),
        inset 0 0 0 var(--ccp-ring, 3px) var(--ccp-avatar-color);
    }

    /* Only where the disc is filled in the color (avatarStyles), so a browser that tints it instead
       keeps the ring. Its kinds weighed as no class, :where(), so the forced-colors edge below,
       later and of the same weight, takes every avatar. */
    @supports (color: color(from red xyz-d65 x y z)) and (content-visibility: auto) and
      (width: round(1px, 1px)) {
      ${scope} .ccp-avatar:where(.ccp-avatar-icon, .ccp-avatar-emoji)::after {
        box-shadow: inset 0 0 0 1px var(--ccp-ring-edge);
      }
    }

    ${scope} .ccp-avatar.ccp-avatar-picture:not([data-avatar-failed]) {
      padding: var(--ccp-ring-pad, 4px);
      background: transparent;
    }

    ${scope} .ccp-avatar.ccp-avatar-picture:not([data-avatar-failed]) .ccp-avatar-img {
      border-radius: 50%;
      box-shadow: 0 0 0 0.5px var(--ccp-ring-photo-edge, transparent);
    }

    @supports (color: color-mix(in srgb, red, blue)) {
      ${scope} .ccp-avatar.ccp-avatar-picture:not([data-avatar-failed]) .ccp-avatar-img {
        --ccp-ring-photo-edge: color-mix(in srgb, var(--primary-text-color) 12%, transparent);
      }
    }

    @media (forced-colors: active) {
      ${scope} .ccp-avatar::after {
        box-shadow: inset 0 0 0 1px CanvasText;
      }
    }
  `;
}
