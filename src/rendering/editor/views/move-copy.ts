/**
 * Move & Copy's dialog and All Calendars & Lists (backlog item 821, A9): the step header and
 * progress Quick Setup and Split draw, the action's radios, the calendars and lists grouped by
 * profile with checkboxes, the target's profiles with New Profile, and the review. Templates only:
 * every word and every action comes from `element.ts`, what they say from `move-copy.ts`.
 */

import {
  mdiAlertCircleOutline,
  mdiCalendarBlankOutline,
  mdiFormatListChecks,
  mdiSwapHorizontal,
} from '@mdi/js';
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

/** A checkbox the review asks for: the acknowledgment. */
export interface ReviewCheck {
  readonly key: string;
  readonly label: string;
  readonly checked: boolean;
  readonly onToggle: () => void;
}

/** A section of the review: its heading and its lines. */
export interface ReviewSection {
  readonly key: string;
  readonly title: string;
  readonly lines: ReadonlyArray<string | TemplateResult>;
  /**
   * How it is drawn: `callout`, a tinted box, as Who Sees It is; `warning`, the same box in the
   * warning color, as Who Sees It is where more people will see something; `card`, a bordered box,
   * as Copy settings' targets are; `line`, its heading and its words on one line, as What Stays
   * is. `card` where unset.
   */
  readonly tone?: 'callout' | 'warning' | 'card' | 'line';
  /** The checkbox it asks for, inside it. */
  readonly check?: ReviewCheck;
}

/** One side of a comparison: the profile a calendar or list is under. */
export interface CompareSide {
  /** What the column is: "From", "To", "Now", "Also Under". */
  readonly label: string;
  readonly avatar: TemplateResult;
  readonly name: string;
}

/** One row of a comparison: a look, now and after. */
export interface CompareRow {
  readonly key: string;
  readonly label: string;
  readonly before: TemplateResult | string;
  readonly after: TemplateResult | string;
  /** Whether it differs, which the row says in a word for assistive technology. */
  readonly changed: boolean;
}

/** A calendar entry or list a move puts under another profile, compared. */
export interface Comparison {
  readonly key: string;
  readonly kind: 'calendar' | 'list';
  readonly name: string;
  /** Its entity id, and for one of several entries of a calendar, its rule. */
  readonly detail: string;
  readonly from: CompareSide;
  readonly to: CompareSide;
  readonly rows: ReadonlyArray<CompareRow>;
  /** The word an unchanged row reads as for assistive technology: "No change". */
  readonly same: string;
}

/**
 * A color as the review draws it: a swatch, and its name.
 *
 * @param color - A CSS color, or undefined for none, drawn neutral
 * @param words - Its name
 * @returns The value
 */
export function colorValue(color: string | undefined, words: string): TemplateResult {
  return html`<span class="move-compare-value"
    ><span
      class="move-swatch${color === undefined ? ' neutral' : ''}"
      style=${color === undefined ? nothing : `background:${color}`}
      aria-hidden="true"
    ></span
    ><span>${words}</span></span
  >`;
}

/**
 * What goes before a calendar's or a list's titles, as the review draws it: the avatar the card
 * draws there and the label of its own, with words for assistive technology.
 *
 * @param drawn - The avatar and the label, decorative
 * @param words - What they are, in words
 * @returns The value
 */
export function prefixValue(drawn: TemplateResult, words: string): TemplateResult {
  return html`<span class="move-compare-value move-prefix"
    >${drawn}<span class="visually-hidden">${words}</span></span
  >`;
}

function compareSide(side: CompareSide, to: boolean): TemplateResult {
  return html`<th scope="col" class=${to ? 'to' : 'from'}>
    <span class="move-compare-side">${side.label}</span>
    <span class="move-compare-who">${side.avatar}<span>${side.name}</span></span>
  </th>`;
}

/**
 * A calendar or list compared: its name, then a table of each look as it is under its profile now
 * and as it will be under the other, the new side tinted.
 *
 * @param card - What it compares
 * @returns The comparison
 */
export function comparison(card: Comparison): TemplateResult {
  const kindIcon = icon(
    card.kind === 'list' ? mdiFormatListChecks : mdiCalendarBlankOutline,
    'people-source-icon',
  );
  return html`<section class="move-compare" data-compare=${card.key}>
    <h4 class="move-compare-head">
      ${kindIcon}
      <span class="cal-text">
        <span class="cal-title">${card.name}</span>
        <span class="cal-summary">${card.detail}</span>
      </span>
    </h4>
    <table class="move-compare-table">
      <thead>
        <tr>
          <td></td>
          ${compareSide(card.from, false)} ${compareSide(card.to, true)}
        </tr>
      </thead>
      <tbody>
        ${card.rows.map(
          (row) =>
            html`<tr class=${row.changed ? 'changed' : 'same'} data-look=${row.key}>
              <th scope="row">${row.label}</th>
              <td class="from">${row.before}</td>
              <td class="to">
                ${row.after}${
                  row.changed ? nothing : html`<span class="visually-hidden">, ${card.same}</span>`
                }
              </td>
            </tr>`,
        )}
      </tbody>
    </table>
  </section>`;
}

function reviewCheck(check: ReviewCheck): TemplateResult {
  return html`<label class="move-check" data-check=${check.key}>
    <input
      type="checkbox"
      data-focus=${`check:${check.key}`}
      .checked=${check.checked}
      @change=${check.onToggle}
    />
    <span>${check.label}</span>
  </label>`;
}

function reviewSection(section: ReviewSection): TemplateResult {
  const tone = section.tone ?? 'card';
  if (tone === 'line') {
    return html`<p class="move-review-line" data-review=${section.key}>
      <strong>${section.title}</strong> ${section.lines.map((line) => html`<span>${line}</span> `)}
    </p>`;
  }
  return html`<section
    class="move-review-section ${tone === 'card' ? 'wizard-card' : `move-callout ${tone}`}"
    data-review=${section.key}
  >
    <h4 class="move-review-head">
      ${tone === 'warning' ? icon(mdiAlertCircleOutline, 'move-callout-icon') : nothing}
      <span>${section.title}</span>
    </h4>
    ${
      section.lines.length === 1
        ? html`<p class="move-review-text">${section.lines[0]}</p>`
        : html`<ul class="move-review-lines">
            ${section.lines.map((line) => html`<li>${line}</li>`)}
          </ul>`
    }
    ${section.check === undefined ? nothing : reviewCheck(section.check)}
  </section>`;
}

/**
 * The review, in the order of consequence: what comes before the comparisons (Who Sees It, the
 * to-dos), each calendar and list compared, then what follows them (What Stays, shared events,
 * what empties).
 *
 * @param review - Its parts
 * @returns The review
 */
export function review(review: {
  readonly before: ReadonlyArray<ReviewSection>;
  readonly compared: ReadonlyArray<Comparison>;
  readonly after: ReadonlyArray<ReviewSection>;
}): TemplateResult {
  return html`<div class="move-review">
    ${review.before.map(reviewSection)} ${review.compared.map(comparison)}
    ${review.after.map(reviewSection)}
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
