/**
 * The faces on the calendar filter's chips for people and shared spaces (`config/identities.ts`):
 * apart from the card's own stylesheet, and adopted only by a card with an identity
 * (`syncIdentityStyles`), so a card without one adopts exactly the sheets it always did.
 */

import { type CSSResult, css } from 'lit';

export const identityStyles: CSSResult = css`
  /* A face sits at the chip's start, a circle as tall as the chip's text, tinted in the chip's
     color behind a picture that does not fill it, an icon or an initial. */
  .legend-chip.faced {
    gap: 5px;
    padding-inline-start: 3px;
  }

  .legend-chip-face {
    display: inline-grid;
    flex: none;
    place-items: center;
    inline-size: 18px;
    block-size: 18px;
    overflow: hidden;
    border-radius: 50%;
    background: color-mix(
      in srgb,
      var(--calendar-card-legend-color) 22%,
      var(--card-background-color, #fff)
    );
    outline: 1px solid var(--calendar-card-legend-color);
    font-size: 11px;
    font-weight: 700;
    line-height: 1;
  }

  .large-controls .legend-chip.faced {
    padding-inline-start: 4px;
  }

  .large-controls .legend-chip-face {
    inline-size: 24px;
    block-size: 24px;
    font-size: 13px;
  }

  .legend-chip-face > .label-image {
    inline-size: 100%;
    block-size: 100%;
    object-fit: cover;
  }

  .legend-chip-face > .label-icon {
    --mdc-icon-size: 14px;
    display: inline-flex;
  }

  .large-controls .legend-chip-face > .label-icon {
    --mdc-icon-size: 18px;
  }

  .legend-chip-face > .calendar-label {
    max-inline-size: 100%;
    overflow: hidden;
    font-size: inherit;
  }

  .legend-chip.hidden-calendar .legend-chip-face {
    filter: grayscale(1);
    opacity: 0.6;
    outline-color: transparent;
  }

  @supports not (color: color-mix(in srgb, red, blue)) {
    .legend-chip-face {
      background: var(--card-background-color, #fff);
    }
  }

  @media (forced-colors: active) {
    .legend-chip-face {
      forced-color-adjust: none;
      background: Canvas;
      color: CanvasText;
      outline-color: CanvasText;
    }
  }
`;

const adopted = new WeakSet<ShadowRoot>();

/**
 * Adds the faces' stylesheet to a card's root while it has an identity, and takes it off again
 * once it has none; as a `<style>` element where constructable style sheets are missing. A root
 * that never had one is left alone.
 *
 * @param root - The card's shadow root
 * @param wanted - Whether the card has an identity
 */
export function syncIdentityStyles(root: ShadowRoot, wanted: boolean): void {
  const sheet = identityStyles.styleSheet;
  if (wanted) {
    if (adopted.has(root)) return;
    adopted.add(root);
    if (sheet) {
      root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
      return;
    }
    const style = document.createElement('style');
    style.textContent = identityStyles.cssText;
    style.dataset.identities = '';
    root.appendChild(style);
    return;
  }
  if (!adopted.delete(root)) return;
  if (sheet) root.adoptedStyleSheets = root.adoptedStyleSheets.filter((each) => each !== sheet);
  root.querySelector('style[data-identities]')?.remove();
}
