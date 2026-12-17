/**
 * Move & Copy's dialog and All Calendars & Lists (backlog item 821, A9): the step header and
 * progress Quick Setup and Split draw, the action's radios, the calendars and lists grouped by
 * profile with checkboxes, the target's profiles with New Profile, and the review. Templates only:
 * every word and every action comes from `element.ts`, what they say from `move-copy.ts`.
 */

import { mdiCalendarBlankOutline, mdiFormatListChecks, mdiSwapHorizontal } from '@mdi/js';
import { type TemplateResult, html, nothing } from 'lit';
import { ref } from 'lit/directives/ref.js';
import { repeat } from 'lit/directives/repeat.js';

import { type TextButton, textButton } from './calendars';
import { icon } from './icon';
import { wizardHead, wizardProgress } from './wizard';

/** A radio row: an action, or a target profile. */
export interface ChoiceRow {
  readonly value: string;
  readonly label: string;
  readonly note?: string;
  readonly avatar?: TemplateResult;
  readonly checked: boolean;
  /** Why it cannot be chosen, where it cannot. */
  readonly reason?: string;
  readonly onPick: () => void;
}

/**
 * Radio rows under one name.
 *
 * @param name - The radios' name, unique in the dialog
 * @param legend - What the group chooses
 * @param rows - The choices
 * @param extra - What follows the chosen row, inside it: New Profile's fields
 * @returns The group
 */
export function choiceRows(
  name: string,
  legend: string,
  rows: ReadonlyArray<ChoiceRow>,
  extra?: { readonly value: string; readonly content: TemplateResult },
): TemplateResult {
  return html`<div class="wizard-options move-choices" role="radiogroup" aria-label=${legend}>
    ${rows.map(
      (row) =>
        html`<div
          class="wizard-option${row.checked ? ' checked' : ''}${row.reason ? ' refused' : ''}"
          data-choice=${row.value}
        >
          <label>
            <input
              type="radio"
              name=${name}
              data-focus=${`${name}:${row.value}`}
              .checked=${row.checked}
              ?disabled=${row.reason !== undefined}
              @change=${row.onPick}
            />
            ${row.avatar ?? nothing}
            <span class="cal-text">
              <span class="cal-title">${row.label}</span>
              ${row.note ? html`<span class="cal-summary">${row.note}</span>` : nothing}
              ${row.reason ? html`<span class="cal-summary move-reason">${row.reason}</span>` : nothing}
            </span>
          </label>
          ${extra !== undefined && extra.value === row.value && row.checked ? extra.content : nothing}
        </div>`,
    )}
  </div>`;
}

/** A calendar entry or list as the pick step and All Calendars & Lists list it. */
export interface SourceRow {
  readonly key: string;
  readonly kind: 'calendar' | 'list';
  readonly name: string;
  /** Its entity id, and for one of several entries of a calendar, its rule. */
  readonly detail: string;
  /** A checkbox, or a radio for a pick of one; none where the row only opens a page. */
  readonly select?: {
    readonly type: 'checkbox' | 'radio';
    readonly checked: boolean;
    readonly reason?: string;
    readonly onToggle: () => void;
  };
  /** Opens its page, where the row has no checkbox. */
  readonly onOpen?: () => void;
  readonly private?: boolean;
}

/** The rows of one profile. */
export interface SourceGroup {
  readonly id: string;
  readonly name: string;
  readonly avatar: TemplateResult;
  readonly rows: ReadonlyArray<SourceRow>;
}

/**
 * Calendars and lists grouped under their profiles' names and avatars.
 *
 * @param groups - The groups, in card order
 * @param radioName - The name of the radios, for a pick of one
 * @returns The groups
 */
export function sourceGroups(
  groups: ReadonlyArray<SourceGroup>,
  radioName = 'move-pick',
): TemplateResult {
  return html`<div class="move-groups">
    ${repeat(
      groups,
      (group) => group.id,
      (group) =>
        html`<section class="move-group" data-group=${group.id}>
          <h4 class="move-group-head">${group.avatar}<span>${group.name}</span></h4>
          <div class="people-sources-list">
            ${repeat(
              group.rows,
              (row) => row.key,
              (row) => sourceRow(row, radioName),
            )}
          </div>
        </section>`,
    )}
  </div>`;
}

function sourceRow(row: SourceRow, radioName: string): TemplateResult {
  const kindIcon = icon(
    row.kind === 'list' ? mdiFormatListChecks : mdiCalendarBlankOutline,
    'people-source-icon',
  );
  const text = html`<span class="cal-text">
    <span class="cal-title">${row.name}</span>
    <span class="cal-summary">${row.detail}</span>
    ${
      row.select?.reason
        ? html`<span class="cal-summary move-reason">${row.select.reason}</span>`
        : nothing
    }
  </span>`;
  if (row.select !== undefined) {
    const select = row.select;
    return html`<div
      class="people-source-row move-source${select.checked ? ' checked' : ''}"
      data-source=${row.key}
    >
      <label class="cal-row move-source-label">
        <input
          type=${select.type}
          name=${select.type === 'radio' ? radioName : nothing}
          data-focus=${`source:${row.key}`}
          .checked=${select.checked}
          ?disabled=${select.reason !== undefined && !select.checked}
          @change=${select.onToggle}
        />
        ${kindIcon} ${text}
      </label>
    </div>`;
  }
  return html`<div class="people-source-row" data-source=${row.key}>
    <div class="cal-row">
      <button type="button" class="cal-body" data-focus=${`source:${row.key}`} @click=${row.onOpen}>
        ${kindIcon} ${text}
      </button>
    </div>
  </div>`;
}

/** The search and type chips above the calendars and lists. */
export interface Finder {
  readonly label: string;
  readonly query: string;
  readonly onQuery: (query: string) => void;
  readonly only: string;
  readonly chips: ReadonlyArray<{ readonly value: string; readonly label: string }>;
  readonly chipsLabel: string;
  readonly onOnly: (value: string) => void;
}

/**
 * The search box and the type chips.
 *
 * @param finder - What they show
 * @param name - The chips' radio name
 * @returns The row
 */
export function finder(finder: Finder, name: string): TemplateResult {
  return html`<div class="move-finder">
    <label class="move-search">
      <span class="visually-hidden">${finder.label}</span>
      <input
        type="search"
        data-focus=${`${name}-search`}
        placeholder=${finder.label}
        .value=${finder.query}
        @input=${(event: Event) => finder.onQuery((event.target as HTMLInputElement).value)}
      />
    </label>
    <div class="chip-choices" role="radiogroup" aria-label=${finder.chipsLabel}>
      ${finder.chips.map(
        (chip) =>
          html`<label class="chip-choice">
            <input
              type="radio"
              name=${name}
              data-focus=${`${name}:${chip.value}`}
              .checked=${chip.value === finder.only}
              @change=${() => finder.onOnly(chip.value)}
            />
            <span>${chip.label}</span>
          </label>`,
      )}
    </div>
  </div>`;
}

/** A section of the review: its heading and its lines. */
export interface ReviewSection {
  readonly key: string;
  readonly title: string;
  readonly lines: ReadonlyArray<string | TemplateResult>;
}

/**
 * The review: its sections in order, then the checkboxes it asks for.
 *
 * @param sections - What changes, in the order of consequence
 * @param checks - The acknowledgment and the label offer, where they apply
 * @returns The review
 */
export function review(
  sections: ReadonlyArray<ReviewSection>,
  checks: ReadonlyArray<{
    readonly key: string;
    readonly label: string;
    readonly checked: boolean;
    readonly onToggle: () => void;
  }>,
): TemplateResult {
  return html`<div class="move-review">
    ${sections.map(
      (section) =>
        html`<section class="wizard-card move-review-section" data-review=${section.key}>
          <h4 class="move-review-head">${section.title}</h4>
          <ul class="move-review-lines">
            ${section.lines.map((line) => html`<li>${line}</li>`)}
          </ul>
        </section>`,
    )}
    ${checks.map(
      (check) =>
        html`<label class="move-check" data-check=${check.key}>
          <input
            type="checkbox"
            data-focus=${`check:${check.key}`}
            .checked=${check.checked}
            @change=${check.onToggle}
          />
          <span>${check.label}</span>
        </label>`,
    )}
  </div>`;
}

/** The dialog as `element.ts` hands it over. */
export interface MoveCopyDialog {
  readonly title: string;
  readonly stepLine: string;
  readonly steps: ReadonlyArray<string>;
  readonly step: number;
  readonly progressLabel: string;
  readonly closeName: string;
  readonly body: TemplateResult;
  readonly back?: TextButton;
  readonly cancel: TextButton;
  readonly next: {
    readonly label: string;
    readonly disabled: boolean;
    readonly onPress: () => void;
  };
  /** Escape, ✕ and Cancel: closes it, writing nothing. */
  readonly onClose: () => void;
}

/**
 * Move & Copy's dialog: the editor's own, modal, over Home Assistant's. Escape closes it and
 * nothing else, since past it Home Assistant closes its whole editor.
 *
 * @param dialog - What it shows
 * @returns The dialog
 */
export function moveCopyDialog(dialog: MoveCopyDialog): TemplateResult {
  return html`<dialog
    class="add-dialog move-dialog"
    data-move-dialog
    aria-labelledby="move-copy-title"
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
      dialog.onClose();
    }}
    @keydown=${(event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      dialog.onClose();
    }}
  >
    <div class="add-dialog-head move-dialog-head">
      ${wizardHead({
        iconPath: mdiSwapHorizontal,
        title: dialog.title,
        titleClass: 'move-title',
        level: 2,
        stepLine: dialog.stepLine,
        stepClass: 'move-step',
        id: 'move-copy',
        close: { name: dialog.closeName, focus: 'move-close', onPress: dialog.onClose },
      })}
      ${wizardProgress(dialog.steps, dialog.step, dialog.progressLabel, 'move-progress')}
    </div>
    <div class="add-dialog-body move-dialog-body">${dialog.body}</div>
    <div class="add-dialog-actions move-dialog-actions">
      ${dialog.back ? textButton(dialog.back, ' move-back') : nothing}
      <span class="move-spacer"></span>
      ${textButton(dialog.cancel)}
      <button
        type="button"
        class="text-button filled"
        data-focus="move-next"
        ?disabled=${dialog.next.disabled}
        @click=${dialog.next.onPress}
      >
        ${dialog.next.label}
      </button>
    </div>
  </dialog>`;
}
