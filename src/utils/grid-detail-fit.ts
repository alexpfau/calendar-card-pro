/**
 * How many lines of a timed Grid block's place, description and other details fit under its title,
 * read from a laid-out block (`GridController.applyGridDisclosureSafety`).
 */

/**
 * How far content may exceed its box before the grid calls it clipped.
 *
 * Sub-pixel layout puts `scrollHeight` a pixel over `clientHeight` on content that visibly
 * fits, so both the overflow test and the line-fitting arithmetic forgive that pixel. They
 * share the constant because they have to agree: a row is asked to give back only the
 * overflow this does not already absolve, and charging it the raw difference costs it a
 * whole extra line every time the overflow lands just past a line box.
 */
export const GRID_FIT_TOLERANCE_PX = 1;

/**
 * Whether rendered event content exceeds its available height by more than rounding noise.
 *
 * @param content - The event content whose rendered dimensions to compare
 * @returns Whether a disclosed detail row is clipped
 */
export function gridContentOverflows(
  content: Pick<HTMLElement, 'clientHeight' | 'scrollHeight'>,
): boolean {
  return content.scrollHeight > content.clientHeight + GRID_FIT_TOLERANCE_PX;
}

/**
 * Resolves a computed `line-height` to pixels, including the `normal` keyword.
 *
 * `getComputedStyle` returns a used pixel value for both a length and a unitless ratio, but
 * `normal` stays a keyword — and a keyword parses to `NaN`, which would make every line count
 * derived from it garbage. 1.2 is the ratio browsers use for `normal` at ordinary font stacks;
 * an approximation is acceptable here because a wrong count only costs one line of fitting,
 * and the caller re-measures and withdraws the row if the clamp did not resolve the overflow.
 *
 * @param style - The row text's computed `line-height` and `font-size`
 * @returns The line box height in pixels, or 0 when neither value is usable
 */
export function resolveLineHeightPx(
  style: Pick<CSSStyleDeclaration, 'lineHeight' | 'fontSize'>,
): number {
  if (style.lineHeight.endsWith('px')) {
    const lineHeight = Number.parseFloat(style.lineHeight);
    if (Number.isFinite(lineHeight) && lineHeight > 0) {
      return lineHeight;
    }
  }

  const fontSize = Number.parseFloat(style.fontSize);
  return Number.isFinite(fontSize) && fontSize > 0 ? fontSize * 1.2 : 0;
}

/**
 * How many of a grid detail row's lines still fit once the block's overflow is paid for.
 *
 * Returned counts below 1 mean the row cannot show even its first line, so the caller
 * withdraws it rather than clamping it. The count can never exceed what the row already
 * draws, because `renderedHeightPx` is measured after the user's own `*_max_lines` clamp has
 * applied — so this pass can only ever reduce what is shown, never restore a line the
 * configuration had already taken away.
 *
 * The row is charged for the overflow `gridContentOverflows` does not already forgive, not
 * for the raw difference. The two must agree about what fits, and a pixel is not free here:
 * `Math.ceil` rounds it up to a whole line box, so an address overflowing by one line plus
 * one pixel used to be told two lines had to go. At two rendered lines that came out at
 * zero, the clamp was refused as impossible, and the caller withdrew the address entirely —
 * leaving a line of empty space in the block where one ellipsized line belonged.
 *
 * Erring toward more lines is the safe direction: the caller re-measures after applying a
 * clamp and withdraws the row anyway if the clamp did not resolve the overflow. A count that
 * is too generous is corrected; a count that is too stingy is never revisited.
 *
 * @param overflowPx - How far the block's content exceeds its box
 * @param renderedHeightPx - The row text's current rendered height
 * @param lineHeightPx - One line box, from `resolveLineHeightPx`
 * @returns The number of lines the row may keep, which may be zero or negative
 */
export function fittedGridDetailLines(
  overflowPx: number,
  renderedHeightPx: number,
  lineHeightPx: number,
): number {
  if (lineHeightPx <= 0) {
    return 0;
  }

  const currentLines = Math.max(1, Math.round(renderedHeightPx / lineHeightPx));
  const mustRecoverPx = overflowPx - GRID_FIT_TOLERANCE_PX;
  return currentLines - Math.max(0, Math.ceil(mustRecoverPx / lineHeightPx));
}

/**
 * The disclosed grid detail rows, most expendable first, and how each one may be shortened.
 *
 * `lineProperty` names the custom property the row's own stylesheet rule already reads for
 * `-webkit-line-clamp`, so setting it inline on the row cascades to the text span and reuses
 * the shipped clamp — including the ellipsis it draws on the last visible line.
 *
 * `overflowProperty` names the property that decides whether that span cuts at its bottom
 * edge, and the pass sets it to `hidden` beside every clamp it writes. Without a configured
 * `*_max_lines` it is `visible`, so the marks some scripts stack above and below a line are
 * drawn whole, and a clamp under a visible overflow shortens the box while its hidden lines
 * still paint below it and still overflow the block. Every location and description with no
 * limit, which is the default, was then withdrawn whole wherever shortening it would have
 * fitted. Hidden is what a configured limit already writes, so a clamped row draws exactly
 * as it would under `location_max_lines` set to that count.
 *
 * Only the two rows whose content is a paragraph carry one. `.time` is `white-space: nowrap`
 * inside a grid block and so is one line by construction: there is no line count left to
 * reduce, which is why it is all-or-nothing here. What that single line does horizontally is
 * a separate problem, settled in the stylesheet by blockifying the span so it can draw an
 * ellipsis; this pass only ever decides whether the row is shown at all.
 * `.event-weather` clamps a chip run whose text stays `display: inline` unless
 * `weather.event.max_lines` is set, so a line count alone would not bind. `.progress-bar-row`
 * has no text at all. Those three remain all-or-nothing.
 */
export const GRID_DETAIL_ROWS: ReadonlyArray<{
  selector: string;
  lineProperty: string | null;
  overflowProperty: string | null;
}> = [
  {
    selector: '.description',
    lineProperty: '--calendar-card-description-max-lines',
    overflowProperty: '--calendar-card-description-overflow',
  },
  {
    selector: '.location',
    lineProperty: '--calendar-card-location-max-lines',
    overflowProperty: '--calendar-card-location-overflow',
  },
  { selector: '.event-weather', lineProperty: null, overflowProperty: null },
  { selector: '.progress-bar-row', lineProperty: null, overflowProperty: null },
  { selector: '.time', lineProperty: null, overflowProperty: null },
];
