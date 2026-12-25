/**
 * One of the card's pictograms (`view-pictograms.ts`, `config/v8/modes.ts`) as an icon.
 */

import { TemplateResult, html, nothing, svg } from 'lit';

import { type PictogramRect, VIEW_PICTOGRAM_VIEWBOX } from './view-pictograms';

/**
 * @param rects - The pictogram's rectangles
 * @returns The icon, for the stylesheet to size
 */
export function renderPictogram(rects: ReadonlyArray<PictogramRect>): TemplateResult {
  return html`<svg
    class="view-switcher-icon"
    viewBox=${VIEW_PICTOGRAM_VIEWBOX}
    aria-hidden="true"
    focusable="false"
  >
    <g fill="currentColor">
      ${rects.map(
        ([x, y, width, height, rx, opacity]) =>
          svg`<rect x=${x} y=${y} width=${width} height=${height} rx=${rx} opacity=${opacity ?? nothing}></rect>`,
      )}
    </g>
  </svg>`;
}
