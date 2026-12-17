/**
 * Creating a to-do list or a calendar in Home Assistant (RD3 §9): the two offers at the end of
 * Add's picker, and the small dialog over Add that names it. Templates only; `element.ts` passes
 * the words and what to call, `create-in-ha.ts` makes it.
 */

import { mdiCalendarPlus, mdiPlaylistPlus } from '@mdi/js';
import { type TemplateResult, html, nothing } from 'lit';
import { ref } from 'lit/directives/ref.js';

import { textButton } from './calendars';

/** One offer at the end of Add's picker. */
export interface CreateOffer {
  readonly kind: 'list' | 'calendar';
  readonly label: string;
  readonly disabled: boolean;
  readonly onPress: () => void;
}

/**
 * Add's two Create offers, and why they are off for someone who is not an administrator.
 *
 * @param offers - The offers
 * @param note - Why they cannot be used, where they cannot
 * @returns The row
 */
export function createOffers(
  offers: ReadonlyArray<CreateOffer>,
  note: string | undefined,
): TemplateResult {
  return html`<div class="create-offers" data-create-offers>
    ${offers.map((offer) =>
      textButton(
        {
          label: offer.label,
          focus: `create-${offer.kind}`,
          iconPath: offer.kind === 'list' ? mdiPlaylistPlus : mdiCalendarPlus,
          disabled: offer.disabled,
          onPress: offer.onPress,
        },
        ' link-button',
      ),
    )}
    ${note ? html`<p class="hint">${note}</p>` : nothing}
  </div>`;
}

/** The create dialog as `element.ts` hands it over. */
export interface CreateDialog {
  readonly title: string;
  readonly nameLabel: string;
  readonly name: string;
  readonly onName: (name: string) => void;
  /** "Becomes todo.family_chores", under the name. */
  readonly entityLine?: string;
  /** Home Assistant's icon picker. */
  readonly iconField: TemplateResult;
  /** "Creates a Local To-do list in Home Assistant. You can rename or delete it there." */
  readonly note: string;
  /** What the last attempt said, with Use where it names a list or calendar. */
  readonly outcome?: {
    readonly text: string;
    readonly warning: boolean;
    readonly use?: { readonly label: string; readonly onPress: () => void };
  };
  readonly busy: boolean;
  readonly busyLabel: string;
  readonly cancel: { readonly label: string; readonly onPress: () => void };
  readonly confirm: {
    readonly label: string;
    readonly disabled: boolean;
    readonly onPress: () => void;
  };
}

/**
 * The create dialog, the editor's own, modal over Add. Escape closes it alone.
 *
 * @param dialog - What it shows
 * @returns The dialog
 */
export function createDialog(dialog: CreateDialog): TemplateResult {
  return html`<dialog
    class="add-dialog create-dialog"
    data-create-dialog
    aria-labelledby="create-dialog-title"
    aria-busy=${dialog.busy ? 'true' : 'false'}
    ${ref((element) => {
      const node = element as HTMLDialogElement | undefined;
      if (node === undefined) return;
      // Lit hands the element over before it inserts a new template: open it once inserted.
      queueMicrotask(() => {
        if (node.isConnected && !node.open) node.showModal();
      });
    })}
    @cancel=${(event: Event) => {
      event.preventDefault();
      dialog.cancel.onPress();
    }}
    @keydown=${(event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      dialog.cancel.onPress();
    }}
  >
    <div class="add-dialog-head">
      <h2 id="create-dialog-title" tabindex="-1">${dialog.title}</h2>
    </div>
    <div class="add-dialog-body">
      <label class="move-new-name">
        <span class="label">${dialog.nameLabel}</span>
        <input
          type="text"
          data-focus="create-name"
          .value=${dialog.name}
          ?disabled=${dialog.busy}
          @input=${(event: Event) => dialog.onName((event.target as HTMLInputElement).value)}
          @keydown=${(event: KeyboardEvent) => {
            if (event.key === 'Enter' && !dialog.confirm.disabled) dialog.confirm.onPress();
          }}
        />
      </label>
      ${dialog.entityLine ? html`<p class="hint" data-create-entity>${dialog.entityLine}</p>` : nothing}
      ${dialog.iconField}
      <p class="hint">${dialog.note}</p>
      ${
        dialog.outcome
          ? html`<p
              class="people-note${dialog.outcome.warning ? ' create-warning' : ''}"
              role="status"
              data-create-outcome
            >
              <span>${dialog.outcome.text}</span>
              ${
                dialog.outcome.use
                  ? textButton(
                      {
                        label: dialog.outcome.use.label,
                        focus: 'create-use',
                        onPress: dialog.outcome.use.onPress,
                      },
                      ' link-button',
                    )
                  : nothing
              }
            </p>`
          : nothing
      }
      ${dialog.busy ? html`<p class="hint" role="status">${dialog.busyLabel}</p>` : nothing}
    </div>
    <div class="add-dialog-actions">
      ${textButton({ label: dialog.cancel.label, focus: 'create-cancel', onPress: dialog.cancel.onPress })}
      <button
        type="button"
        class="text-button filled"
        data-focus="create-confirm"
        ?disabled=${dialog.confirm.disabled}
        @click=${dialog.confirm.onPress}
      >
        ${dialog.confirm.label}
      </button>
    </div>
  </dialog>`;
}
