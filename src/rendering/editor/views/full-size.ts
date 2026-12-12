/**
 * Full Size's list of what `overlay:` holds beyond the page's own settings: a row per line, its
 * setting and value over its YAML path (on request) and, for a line the card opened full size never
 * reads, why, and Remove under them, as a setting's line carries Reset. Drawn as Stored Settings draws a line the editor keeps, so a YAML-made override is
 * in sight. Templates only, as `overview.ts`.
 */

import { type TemplateResult, html, nothing } from 'lit';

import { type LineButton, fieldLine } from './shown';

/** One line of `overlay:`, as its row shows it. */
export interface FullSizeRow {
  /** Its YAML path inside the card, which keys the row: `overlay.toolbar.search`. */
  readonly path: string;
  /** Its setting's name, "Days To Show in Grid", or the YAML path where no setting writes it. */
  readonly label: string;
  readonly value: string;
  /** Its YAML path as shown, with Show YAML Option Names on. */
  readonly yaml?: string;
  /** Why the card opened full size does not read it, for a line it ignores. */
  readonly warning?: string;
  readonly remove: LineButton;
}

/**
 * One line's row.
 *
 * @param row - What it shows
 * @returns The row
 */
export function fullSizeRow(row: FullSizeRow): TemplateResult {
  return html`<div class="audit-row" data-full-size=${row.path}>
    <div class="audit-text">
      <span class="audit-line"
        ><span>${row.label}</span><span class="audit-value">${row.value}</span></span
      >
      ${
        row.yaml === undefined && row.warning === undefined
          ? nothing
          : html`<span class="audit-meta"
              >${row.yaml === undefined ? nothing : html`<code class="audit-path">${row.yaml}</code>`}${
                row.warning === undefined
                  ? nothing
                  : html` <span class="tag warning">${row.warning}</span>`
              }</span
            >`
      }
    </div>
    ${fieldLine({ notes: [], actions: [row.remove] })}
  </div>`;
}
