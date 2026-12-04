import { html, nothing } from 'lit';

import type { LayoutPreviewNoteRenderer } from '../../../config/layout-preview';

/** Draw the paired editor's note in the preview card, without shipping it to dashboards. */
export const renderLayoutPreviewNote: LayoutPreviewNoteRenderer = (
  note,
  addUnavailable,
  stopCardGesture,
) =>
  html`<style>
      .layout-preview-note {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 4px 12px;
        margin-block-end: 10px;
        font-size: 0.875rem;
        overflow-wrap: anywhere;
      }
      .layout-preview-note button {
        padding: 4px 0;
        border: 0;
        background: none;
        color: inherit;
        font: inherit;
        text-decoration: underline;
        cursor: pointer;
      }
      .add-event-button[aria-disabled='true'] {
        cursor: default;
        color: var(--secondary-text-color);
      }
    </style>
    <div class="layout-preview-note">
      ${note ? html`<span role="status">${note.status} ${note.fallback ?? nothing}</span>` : nothing}
      ${
        note?.reset
          ? html`<button
              type="button"
              @pointerdown=${stopCardGesture}
              @click=${(event: MouseEvent) => {
                event.stopPropagation();
                note.onReset(event);
              }}
            >
              ${note.reset}
            </button>`
          : nothing
      }
      ${
        note
          ? html`<button
              type="button"
              @pointerdown=${stopCardGesture}
              @click=${(event: MouseEvent) => {
                event.stopPropagation();
                note.openStartingLayout();
              }}
            >
              ${note.startingLayout}
            </button>`
          : nothing
      }
      ${addUnavailable ? html`<span>${addUnavailable}</span>` : nothing}
    </div>`;
