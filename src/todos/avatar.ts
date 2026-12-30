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

import type { holdPicture, renderPicture } from '../rendering/picture';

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
  /**
   * The Home Assistant person whose picture it draws, or would draw if they had one: a picture is
   * held as theirs until Home Assistant gives them another, or none
   * (`rendering/picture.ts` › `holdPicture`, `settlePictures`).
   */
  readonly person?: string;
}

/**
 * What an avatar is drawn with: the html tag of the Lit drawing it, the card's one picture
 * template (`rendering/picture.ts`), the kit's `picture` in `todos.js`, and the card's one
 * picture holder (`holdPicture`), the kit's `holdPicture` in `todos.js` and the one the card hands
 * its editor.
 */
export interface AvatarTags {
  readonly html: typeof htmlTag;
  readonly picture: typeof renderPicture;
  readonly hold: typeof holdPicture;
}

/** How one surface draws an avatar. */
export interface AvatarOptions {
  /** The circle's diameter, a CSS length; unset, the surface's stylesheet sizes it. */
  readonly size?: string;
  /** Classes added to the avatar's own. */
  readonly className?: string;
  /**
   * The name it is read by, where it stands in for one, as a picture label's words were ahead of
   * an event's title; unset, it is hidden from assistive technology, as beside a name it repeats.
   */
  readonly label?: string;
}

/**
 * Whether everything on a card comes from one place: its only profile, holding one calendar or one
 * list. Whose an event or a to-do is tells nobody anything there, so no name says it (backlog item
 * 783), as no Automatic face is drawn ({@link soleAutomaticAvatar}).
 *
 * @param profiles - The card's profiles, as `Config._profiles` holds them
 * @returns True where there is one source
 */
export function soleSource(
  profiles:
    | ReadonlyArray<{
        readonly calendars: ReadonlyArray<string>;
        readonly lists: ReadonlyArray<string>;
      }>
    | undefined,
): boolean {
  return profiles?.length === 1 && profiles[0].calendars.length + profiles[0].lists.length <= 1;
}

/**
 * Whether a profile's Automatic avatar stays off the titles because the card has no other profile
 * to tell it from (backlog item 895): one profile's initials before every row say nothing. Its
 * avatar still leads where it writes one, links a person, or the calendar or list writes
 * `show_avatar: true`. The count is the configuration's, so a profile a visibility condition hides
 * still counts, and so does one holding only lists.
 *
 * @param profiles - Every profile the card reads, as written
 * @param profile - The profile, as written
 * @param shown - The calendar's or list's own `show_avatar`
 * @returns True where its titles draw no avatar
 */
export function soleAutomaticAvatar(
  profiles: ReadonlyArray<{ readonly id: string }> | undefined,
  profile: { readonly avatar?: string; readonly person?: string },
  shown: boolean | undefined,
): boolean {
  return (
    shown !== true &&
    profiles?.length === 1 &&
    profile.avatar === undefined &&
    profile.person === undefined
  );
}

/** The icon a name with no letter in it draws. */
export const NO_LETTERS_ICON = 'mdi:account';

/** The separators between the words of a name, beside whitespace: `·`, `&`, `-`, `/`, `_`. */
const WORD_BREAK = /[\s·&\-/_]+/u;

/** A letter, in any script. */
const LETTER = /\p{L}/u;

/**
 * Scripts whose two letters fit a circle at the narrow pair's size, with the marks that accent
 * them, so a decomposed "É" reads as the composed one does.
 */
const NARROW_SCRIPT = /^[\p{Script=Latin}\p{Script=Greek}\p{Nd}\p{M}]*$/u;

/**
 * Scripts whose letters the built shares were judged on (backlog item 890), which keep their
 * share as it is; the letters of any other script are measured to fit the circle.
 */
const SETTLED_SCRIPT =
  /^[\p{Script=Latin}\p{Script=Greek}\p{Script=Cyrillic}\p{Script=Han}\p{Script=Hangul}\p{Script=Hiragana}\p{Script=Katakana}\p{Nd}\p{M}]*$/u;

/**
 * A grapheme where the browser has no segmenter: a flag's two regional indicators, or a character,
 * with the signs before it that attach to the next letter (Unicode's prepend) and, after it, its
 * marks (Thai's and Lao's am and half-width kana's voicing marks among them), variation
 * selectors, skin tones and tag characters and a joined emoji's next part. Hangul jamo are joined
 * after it ({@link joinJamo}).
 */
const CLUSTER =
  /\p{Regional_Indicator}{2}|\r\n|[\u0600-\u0605\u06DD\u070F\u0890\u0891\u08E2\u0D4E\u{110BD}\u{110CD}\u{111C2}\u{111C3}\u{113D1}\u{1193F}\u{11941}\u{11A84}-\u{11A89}\u{11D46}\u{11F02}]*[\s\S](?:\u200D\p{Extended_Pictographic}|[\p{M}\u0E33\u0EB3\uFF9E\uFF9F\u200C\u200D\uFE0E\uFE0F\u{1F3FB}-\u{1F3FF}\u{E0020}-\u{E007F}])*/gu;

/**
 * A Hangul character's part in a syllable: a leading consonant, a vowel, a trailing consonant, or
 * a whole syllable with or without its trailing consonant.
 *
 * @param character - One character
 * @returns Its part, or undefined for anything else
 */
function jamoKind(character: string): 'L' | 'V' | 'T' | 'LV' | 'LVT' | undefined {
  const code = character.codePointAt(0) ?? 0;
  if ((code >= 0x1100 && code <= 0x115f) || (code >= 0xa960 && code <= 0xa97c)) return 'L';
  if ((code >= 0x1160 && code <= 0x11a7) || (code >= 0xd7b0 && code <= 0xd7c6)) return 'V';
  if ((code >= 0x11a8 && code <= 0x11ff) || (code >= 0xd7cb && code <= 0xd7fb)) return 'T';
  if (code >= 0xac00 && code <= 0xd7a3) return (code - 0xac00) % 28 === 0 ? 'LV' : 'LVT';
  return undefined;
}

/**
 * Joins Hangul jamo into their syllables as a segmenter does: a leading consonant takes anything
 * but a trailing one, a vowel or an open syllable takes a vowel or a trailing consonant, and a closed one
 * takes a trailing consonant.
 *
 * @param split - The text's characters, as the fallback cuts them
 * @returns Them, a syllable's jamo joined
 */
function joinJamo(split: string[]): string[] {
  const joined: string[] = [];
  for (const each of split) {
    const last = joined[joined.length - 1];
    const before = last === undefined ? undefined : jamoKind(Array.from(last).pop() ?? '');
    const after = jamoKind(each);
    const joins =
      after !== undefined &&
      ((before === 'L' && after !== 'T') ||
        ((before === 'V' || before === 'LV') && (after === 'V' || after === 'T')) ||
        ((before === 'T' || before === 'LVT') && after === 'T'));
    if (joins) joined[joined.length - 1] = last + each;
    else joined.push(each);
  }
  return joined;
}

type GraphemeSegmenter = {
  segment(text: string): Iterable<{ segment: string }>;
};

const Segmenter = (
  Intl as unknown as {
    Segmenter?: new (locales?: string, options?: { granularity: 'grapheme' }) => GraphemeSegmenter;
  }
).Segmenter;
const GRAPHEMES = Segmenter ? new Segmenter(undefined, { granularity: 'grapheme' }) : null;

/** A grapheme that starts with a mark, which Unicode leaves apart from the letter it follows. */
const MARK_FIRST = /^\p{M}/u;

/**
 * A grapheme ending in the sign that joins its consonant to the next: a virama Unicode 15.1 joins
 * conjuncts by (Devanagari, Bengali, Gujarati, Oriya, Telugu, Malayalam), the stacking signs
 * Unicode 16 added (Myanmar, Khmer, Tai Tham, Balinese, Sundanese, Javanese, Kharoshthi, Chakma,
 * Tulu-Tigalari, Dives Akuru, Kawi), with any joiner or mark after it, or Sinhala's virama
 * before a joiner.
 */
const JOINS_NEXT =
  /(?:[\u094D\u09CD\u0ACD\u0B4D\u0C4D\u0D4D\u1039\u17D2\u1A60\u1B44\u1BAB\uA9C0\u{10A3F}\u{11133}\u{113D0}\u{1193E}\u{11F42}][\p{M}\u200D]*|\u0DCA\u200D)$/u;

/** A grapheme that starts with a letter. */
const LETTER_FIRST = /^\p{L}/u;

/**
 * A text's graphemes, as a reader counts characters: an accented letter, a conjunct, a joined
 * emoji, a flag or a skin tone is one. Two things a browser may still split stay together: a mark
 * Unicode leaves on its own, as Myanmar's tall aa, with the letter before it, so "ဏော" is one; and
 * a conjunct, joined by its virama or stacking sign, where the browser's Unicode predates 15.1 or
 * leaves the script out, so "क्ष" and Khmer's "ក្រុ" are one.
 *
 * @param text - The text
 * @returns Its graphemes, in order
 */
export function graphemes(text: string): string[] {
  const split = GRAPHEMES
    ? Array.from(GRAPHEMES.segment(text), (each) => each.segment)
    : joinJamo(text.match(CLUSTER) ?? []);
  const joined: string[] = [];
  for (const each of split) {
    const last = joined[joined.length - 1];
    if (
      last !== undefined &&
      (MARK_FIRST.test(each) || (JOINS_NEXT.test(last) && LETTER_FIRST.test(each)))
    ) {
      joined[joined.length - 1] = last + each;
    } else joined.push(each);
  }
  return joined;
}

/**
 * A letter upper case, kept to one grapheme, so "ß" stays one letter rather than becoming "SS".
 *
 * @param letter - One grapheme
 * @param locale - The card's language
 * @returns It, upper case
 */
function upperLetter(letter: string, locale?: string): string {
  return graphemes(upper(letter, locale))[0] ?? letter;
}

/** Georgian as it is written, Mkhedruli, whose capitals Georgian does not use for initials. */
const MKHEDRULI = /[\u10D0-\u10FA\u10FD-\u10FF]/u;

/**
 * Upper case in a locale, falling back to the browser's where it cannot read the locale. Georgian
 * stays as written: its capitals, Mtavruli, are a display style rather than initials.
 *
 * @param text - The text
 * @param locale - The card's language
 * @returns The text, upper case
 */
export function upper(text: string, locale?: string): string {
  if (MKHEDRULI.test(text)) return text;
  try {
    return text.toLocaleUpperCase(locale);
  } catch {
    return text.toLocaleUpperCase();
  }
}

/** A Thai or Lao vowel written before the consonant it is said after. */
const LEADING_VOWEL = /^[\u0E40-\u0E44\u0EC0-\u0EC4]/u;

/**
 * A word's first letter: in Thai and Lao, the consonant after a vowel written ahead of it, as
 * "เพชร" begins with พ.
 *
 * @param word - The word
 * @returns Its first letter, or undefined for a word with none
 */
function firstLetter(word: string): string | undefined {
  const letters = graphemes(word).filter((each) => LETTER.test(each));
  const [first, next] = letters;
  return first !== undefined && LEADING_VOWEL.test(first) && next !== undefined ? next : first;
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
  return name
    .split(WORD_BREAK)
    .map(firstLetter)
    .filter((first): first is string => first !== undefined)
    .slice(0, 2)
    .map((letter) => upperLetter(letter, locale))
    .join('');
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

/** How far each measured text's ink reaches from its center, per unit of font size, by font. */
const REACH = new Map<string, number>();

/**
 * How far letters' ink reaches from the point an avatar centers them on, in units of their font
 * size: the corner of their ink's box, measured in bold in the page's font, the one Home
 * Assistant and its theme give the card, with the browser's sans-serif after it as the card's own
 * stack ends. Kept per letters and font once the page's fonts have loaded. Undefined where nothing
 * can measure it.
 *
 * @param letters - The letters
 * @returns The reach, or undefined
 */
function inkReach(letters: string): number | undefined {
  if (typeof document === 'undefined' || !document.body) return undefined;
  const family = getComputedStyle(document.body).fontFamily || 'sans-serif';
  const key = `${family}\n${letters}`;
  const known = REACH.get(key);
  if (known !== undefined) return known;
  let context: CanvasRenderingContext2D | null = null;
  try {
    context = document.createElement('canvas').getContext('2d');
  } catch {
    context = null;
  }
  if (!context) return undefined;
  context.font = `700 100px ${family}, sans-serif`;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  const box = context.measureText(letters);
  const across = Math.max(box.actualBoundingBoxLeft, box.actualBoundingBoxRight);
  const down = Math.max(box.actualBoundingBoxAscent, box.actualBoundingBoxDescent);
  const reach = Math.hypot(across, down) / 100;
  if (!Number.isFinite(reach) || reach <= 0) return undefined;
  // A font still loading measures in its fallback, so it is measured again on the next draw.
  if (document.fonts?.status !== 'loading') REACH.set(key, reach);
  return reach;
}

/**
 * The size letters take in a circle, in hundredths of its diameter: the share asked for, or less
 * where the letters' ink would reach past nine tenths of the circle's radius at it. Only a script
 * the shares were not judged on is measured (Devanagari, Tamil, Thai, Arabic, …), so Latin, Greek, Cyrillic, Han,
 * Hangul and kana, with or without marks of their own, keep their share as it is.
 *
 * @param letters - The letters
 * @param share - Their size, in hundredths of the diameter
 * @returns The size that keeps them inside the circle, to a tenth
 */
export function lettersShare(letters: string, share: number): number {
  if (SETTLED_SCRIPT.test(letters)) return share;
  const reach = inkReach(letters);
  // The ink keeps to 45 hundredths, nine tenths of the circle's radius of 50: a margin like the
  // widest Latin pair's at its share.
  if (reach === undefined || reach * share <= 45) return share;
  return Math.floor(450 / reach) / 10;
}

/**
 * An avatar, round, hidden from assistive technology: its profile's name is said beside it.
 *
 * @param tags - The html tag, the picture template and the picture holder it is drawn with
 * @param data - The avatar
 * @param options - How this surface draws it
 * @returns The avatar
 */
export function renderAvatar(
  tags: AvatarTags,
  data: AvatarData,
  options: AvatarOptions = {},
): TemplateResult {
  const { html, picture, hold } = tags;
  const { shape, color } = data;
  // Two letters are drawn as two in every circle, a Month line's 12px included (backlog item 890):
  // they tell "AB" from "A". The pair takes a smaller share of the circle so it fits.
  const letters = shape.kind === 'picture' || shape.kind === 'initials' ? shape.letters : '';
  const count = graphemes(letters).length;
  const classes = [
    'ccp-avatar',
    `ccp-avatar-${shape.kind}`,
    color === undefined ? 'ccp-avatar-neutral' : '',
    count > 1
      ? lettersAreWide(letters)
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
    letters,
    lettersShare(letters, count > 1 ? (lettersAreWide(letters) ? 38 : 44) : 56),
  );
  if (shape.kind === 'picture') hold(shape.src, data.person);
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
 * The accent line a profile's or a list's color draws round its avatar, one recipe for every ring
 * the card and its editor draw in it (backlog item 1056): an avatar's ring ({@link avatarRingStyles})
 * and the List Switcher's mark on the list shown (`todos/styles.ts`). The color is mixed halfway to
 * the text color, so a yellow on a light card and a black on a dark one still show, the softer side
 * of the color the to-dos' checkboxes take. A color with almost no hue weighs less in the mix, as in
 * a list's name (--todo-heading-ink), and the hue is lifted back a little once mixed.
 *
 * @param css - The css tag of the Lit adopting it
 * @param selector - What draws the line, as Lit's unsafeCSS()
 * @param property - The property the line's color goes into, as Lit's unsafeCSS()
 * @param color - The color it is drawn from, a var() with its fallback, as Lit's unsafeCSS()
 * @param fallback - The color where the browser cannot mix, as Lit's unsafeCSS()
 * @returns The stylesheet
 */
export function accentLineStyles(
  css: typeof cssTag,
  selector: CSSResult,
  property: CSSResult,
  color: CSSResult,
  fallback: CSSResult,
): CSSResult {
  return css`
    ${selector} {
      ${property}: ${fallback};
    }

    @supports (color: color-mix(in oklab, red, blue)) {
      ${selector} {
        ${property}: color-mix(in oklab, ${color} 50%, var(--primary-text-color));
      }
    }

    @supports (color: oklch(from red l c h)) and (content-visibility: auto) and
      (width: round(1px, 1px)) {
      ${selector} {
        ${property}: oklab(
          from
            color-mix(
              in oklab,
              oklch(from ${color} l c h / calc(alpha * clamp(0.45, c * 20, 1))) 50%,
              var(--primary-text-color)
            )
            l calc(a * 1.2) calc(b * 1.2) / 1
        );
      }
    }
  `;
}

/**
 * The ring a profile's color draws on its avatar wherever profiles are listed (DESIGN A42 and A46,
 * backlog items 868 and 1056): the editor's Profiles block, All Calendars & Lists and a profile's
 * page, the filter's menu, a lane's head, and the to-do surfaces and a to-do's details, which
 * `todos.js` draws through its own stylesheet.
 *
 * One line in the profile's accent ({@link accentLineStyles}), as wide as a checkbox's on a face of
 * 28px or more and thinner on a smaller one, never under 1px, since a fixed 2px swallows a small
 * picture, drawn above
 * what the circle holds, and nothing else: a picture, letters, an icon and an emoji fill the circle
 * alike, so every avatar keeps one diameter. Where the browser cannot mix, the color as given.
 *
 * @param css - The css tag of the Lit adopting it
 * @param scope - The avatars it rings: the selector of their ancestor, as Lit's unsafeCSS()
 *   (a one-selector css template would be reformatted into a declaration)
 * @returns The stylesheet
 */
export function avatarRingStyles(css: typeof cssTag, scope: CSSResult): CSSResult {
  // Built outside the template: the build's comment stripper ends a css template at its first
  // backtick, so a template nested in an interpolation would leave the rest of the sheet unstripped.
  // prettier-ignore
  const line = accentLineStyles(css, css`${scope} .ccp-avatar`, css`--ccp-ring-color`, css`var(--ccp-avatar-color)`, css`var(--ccp-avatar-color)`);
  return css`
    ${line}

    ${scope} .ccp-avatar::after {
      --ccp-ring-width: clamp(1px, calc(var(--ccp-avatar-diameter) * 0.07), 2px);
      box-shadow: inset 0 0 0 var(--ccp-ring-width) var(--ccp-ring-color);
    }

    @media (forced-colors: active) {
      ${scope} .ccp-avatar::after {
        box-shadow: inset 0 0 0 var(--ccp-ring-width) CanvasText;
      }
    }
  `;
}
