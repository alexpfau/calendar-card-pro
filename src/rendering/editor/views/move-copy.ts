/**
 * Move & Copy's dialog and All Calendars & Lists (backlog item 821, A9): the step header and
 * progress Quick Setup and Split draw, the action's radios, the calendars and lists grouped by
 * profile with checkboxes, the target's profiles with New Profile, and the review. Templates only:
 * every word and every action comes from `element.ts`, what they say from `move-copy.ts`.
 */

import {
  mdiAlertCircleOutline,
  mdiCheck,
  mdiChevronRight,
  mdiDragHorizontalVariant,
  mdiLockOutline,
  mdiMagnify,
  mdiSwapHorizontal,
} from '@mdi/js';
import { type TemplateResult, html, nothing } from 'lit';
import { ref } from 'lit/directives/ref.js';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

import { type MoreButton, type TextButton, moreButton, textButton } from './calendars';
import { SOURCE_KIND_ICONS, icon } from './icon';
import { wizardHead, wizardProgress } from './wizard';
import { edgeSpeed } from '../reorder';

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
  const kindIcon = icon(SOURCE_KIND_ICONS[row.kind], 'people-source-icon');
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
export function finder(finder: Finder, name: string, after?: TemplateResult): TemplateResult {
  return html`<div class="move-finder">
    <label class="move-search">
      ${after === undefined ? nothing : icon(mdiMagnify, 'move-search-icon')}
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
            ${chip.value === finder.only ? icon(mdiCheck) : nothing}
            <span>${chip.label}</span>
          </label>`,
      )}
      ${after ?? nothing}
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
  const kindIcon = icon(SOURCE_KIND_ICONS[card.kind], 'people-source-icon');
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
  readonly onEscape: (event: KeyboardEvent) => boolean;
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
      if (event.key !== 'Escape' || event.defaultPrevented || dialog.onEscape(event)) return;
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

/** What Add Here asks before it shows a calendar to more viewers, as `element.ts` hands it over. */
export interface AskDialog {
  readonly title: string;
  /** The calendar with whom it is as private or as filtered as, where it is. */
  readonly like?: string;
  /** Who sees it there, with the check that is asked for. */
  readonly who: ReviewSection;
  readonly cancel: string;
  readonly confirm: string;
  /** Escape and Cancel: closes it, writing nothing. */
  readonly onCancel: () => void;
  readonly onConfirm: () => void;
}

/**
 * Asks before a calendar shows to more viewers, as Move & Copy's review does, in one step: over the
 * page, so the warning is in view on a phone, where the page's own line can lie behind Home
 * Assistant's footer.
 *
 * @param dialog - What it shows
 * @returns The dialog
 */
export function askDialog(dialog: AskDialog): TemplateResult {
  return html`<dialog
    class="add-dialog"
    data-ask-dialog
    aria-labelledby="ask-dialog-title"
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
      dialog.onCancel();
    }}
    @keydown=${(event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      dialog.onCancel();
    }}
  >
    <div class="add-dialog-head">
      <h2 id="ask-dialog-title" tabindex="-1">${dialog.title}</h2>
    </div>
    <div class="add-dialog-body">
      ${dialog.like === undefined ? nothing : html`<p class="hint" data-ask-like>${dialog.like}</p>`}
      ${reviewSection(dialog.who)}
    </div>
    <div class="add-dialog-actions">
      ${textButton({ label: dialog.cancel, focus: 'ask-cancel', onPress: dialog.onCancel })}
      <button
        type="button"
        class="text-button filled"
        data-focus="ask-confirm"
        ?disabled=${dialog.who.check?.checked === false}
        @click=${dialog.onConfirm}
      >
        ${dialog.confirm}
      </button>
    </div>
  </dialog>`;
}

//-----------------------------------------------------------------------------
// ALL CALENDARS & LISTS
//-----------------------------------------------------------------------------
//
// One list, profile heads and rows its children, so the keyboard grab previews a row anywhere,
// across profiles, by CSS `order` alone and the focused handle is never taken out of the DOM
// (backlog item 852). Every child carries `data-order`, its place, which the pointer drag reads.

/** A profile's head row: its avatar, name and what it holds, opening its page. */
export interface SourceHead {
  readonly type: 'head';
  readonly id: string;
  readonly name: string;
  readonly avatar: TemplateResult;
  /** "2 calendars · 1 list". */
  readonly count: string;
  /** "Edit Anna". */
  readonly openName: string;
  readonly order: number;
  /** Whether a drag points into this profile. */
  readonly target?: boolean;
  /** Its color, which marks it while a drag points into it; undefined for neutral. */
  readonly color?: string;
  /** What a row held there takes from it, shown in place of the count: "Takes from Ben: Color". */
  readonly takes?: string;
  readonly onOpen: () => void;
}

/** A calendar entry's or list's drag handle. */
export interface SourceHandle {
  readonly name: string;
  readonly tooltip: string;
  readonly pressed: boolean;
  readonly onKeydown: (event: KeyboardEvent) => void;
  readonly onClick: () => void;
  readonly onPointerdown: (event: PointerEvent) => void;
  readonly onBlur: () => void;
}

/** A calendar entry or list as its row draws it. */
export interface SourceItemRow {
  readonly type: 'row';
  /** `entry:<key>` or `list:<entity>`. */
  readonly key: string;
  readonly kind: 'calendar' | 'list';
  readonly name: string;
  /** A second line where one is needed: which entry of a calendar it is, and its rule. */
  readonly detail?: string;
  /** Its profile's color, its kind icon's; undefined for neutral. */
  readonly color?: string;
  readonly private?: boolean;
  readonly order: number;
  /** Whether the keyboard grab or a question holds it. */
  readonly held?: boolean;
  /** Its handle; none while a search narrows the list. */
  readonly handle?: SourceHandle;
  readonly more: MoreButton;
  readonly strip?: TemplateResult;
  readonly openName: string;
  readonly onOpen: () => void;
}

/** A line in the list: a profile that holds nothing. */
export interface SourceNote {
  readonly type: 'note';
  readonly key: string;
  readonly text: string;
  readonly order: number;
}

/** What the list draws. */
export interface SourceList {
  readonly entries: ReadonlyArray<SourceHead | SourceItemRow | SourceNote>;
  /** The drop line, the grab's line or the question, at its place. */
  readonly extra?: { readonly order: number; readonly content: TemplateResult };
  readonly dragging: boolean;
}

/**
 * Where each head and row sits among the others as drawn, by CSS order, which the keyboard grab
 * changes without moving anything in the DOM, the line beside a held row included: a row that a
 * head or the frame's end follows draws no hairline, a head under another head draws no top rule,
 * and the row or head drawn last meets the frame's rounded end.
 */
interface SourcePlaces {
  readonly ends: ReadonlySet<string>;
  readonly stacked: ReadonlySet<string>;
  /** The row's key, or the head's id, drawn last. */
  readonly last?: string;
}

function drawnPlaces(list: SourceList): SourcePlaces {
  const drawn = [
    ...list.entries,
    ...(list.extra ? [{ type: 'extra' as const, order: list.extra.order }] : []),
  ].sort((a, b) => a.order - b.order);
  const ends = new Set<string>();
  const stacked = new Set<string>();
  drawn.forEach((entry, at) => {
    const next = drawn[at + 1];
    if (entry.type === 'row' && (next === undefined || next.type === 'head')) ends.add(entry.key);
    if (entry.type === 'head' && drawn[at - 1]?.type === 'head') stacked.add(entry.id);
  });
  const end = drawn[drawn.length - 1];
  const last = end?.type === 'row' ? end.key : end?.type === 'head' ? end.id : undefined;
  return { ends, stacked, ...(last !== undefined && { last }) };
}

function sourceHead(head: SourceHead, places: SourcePlaces): TemplateResult {
  return html`<h3
    class="src-head${head.target ? ' target' : ''}${places.stacked.has(head.id) ? ' stacked' : ''}${
      places.last === head.id ? ' last' : ''
    }"
    style=${styleMap({ order: String(head.order), '--src-color': head.color ?? null })}
    data-order=${head.order}
    data-src-head=${head.id}
  >
    <button
      type="button"
      class="src-head-button"
      data-focus=${`src-head:${head.id}`}
      aria-label=${head.openName}
      @click=${head.onOpen}
    >
      ${head.avatar}
      <span class="src-head-name">${head.name}</span>
      <span class="src-head-count">${head.takes ?? head.count}</span>
      ${icon(mdiChevronRight, 'nav-chevron')}
    </button>
  </h3>`;
}

function sourceHandle(key: string, handle: SourceHandle): TemplateResult {
  return html`<button
    type="button"
    class="drag-handle src-handle"
    data-focus=${`src-handle:${key}`}
    aria-label=${handle.name}
    title=${handle.tooltip}
    aria-pressed=${handle.pressed ? 'true' : 'false'}
    @keydown=${handle.onKeydown}
    @click=${handle.onClick}
    @pointerdown=${handle.onPointerdown}
    @blur=${handle.onBlur}
  >
    ${icon(mdiDragHorizontalVariant)}
  </button>`;
}

function sourceItem(row: SourceItemRow, places: SourcePlaces): TemplateResult {
  return html`<div
    class="cal-group src-row${row.held ? ' grabbed' : ''}${places.ends.has(row.key) ? ' end' : ''}${
      places.last === row.key ? ' last' : ''
    }"
    style=${styleMap({ order: String(row.order), '--src-color': row.color ?? null })}
    data-order=${row.order}
    data-src=${row.key}
    data-source=${row.key}
  >
    <div class="cal-row">
      ${row.handle ? sourceHandle(row.key, row.handle) : html`<span class="src-gap"></span>`}
      <button
        type="button"
        class="cal-body"
        data-focus=${`source:${row.key}`}
        aria-label=${row.openName}
        @click=${row.onOpen}
      >
        ${icon(SOURCE_KIND_ICONS[row.kind], `src-kind${row.color === undefined ? ' neutral' : ''}`)}
        <span class="cal-text">
          <span class="cal-title src-name"
            >${row.name}${row.private ? icon(mdiLockOutline, 'profile-lock') : nothing}</span
          >
          ${row.detail ? html`<span class="cal-summary">${row.detail}</span>` : nothing}
        </span>
        ${icon(mdiChevronRight, 'nav-chevron')}
      </button>
      ${moreButton(row.more)}
    </div>
    ${row.strip ?? nothing}
  </div>`;
}

/**
 * All Calendars & Lists' list: profile heads, each with its calendars and lists under it.
 *
 * @param list - What it draws
 * @returns The list
 */
export function sourceList(list: SourceList): TemplateResult {
  const places = drawnPlaces(list);
  return html`<div class="cal-list src-list${list.dragging ? ' dragging' : ''}" data-src-list>
    ${repeat(
      list.entries,
      (entry) => `${entry.type}:${entry.type === 'head' ? entry.id : entry.key}`,
      (entry) =>
        entry.type === 'head'
          ? sourceHead(entry, places)
          : entry.type === 'row'
            ? sourceItem(entry, places)
            : html`<p
                class="src-empty"
                style=${styleMap({ order: String(entry.order) })}
                data-order=${entry.order}
              >
                ${entry.text}
              </p>`,
    )}
    ${
      list.extra
        ? html`<div
            class="src-extra"
            style=${styleMap({ order: String(list.extra.order) })}
            data-order=${list.extra.order}
          >
            ${list.extra.content}
          </div>`
        : nothing
    }
  </div>`;
}

/**
 * Where a pointer drag would drop: a rule between two rows, drawn at no height so drawing it moves
 * nothing, with what a drop there does.
 *
 * @param words - "Under Ben, 2 of 3."
 * @param color - The profile's color
 * @returns The line
 */
export function dropLine(words: string, color?: string): TemplateResult {
  return html`<div class="src-drop" style=${styleMap({ '--src-color': color ?? null })}>
    <span class="src-drop-tag">${words}</span>
  </div>`;
}

/** The question a drop that widens who sees something asks first. */
export interface SourceQuestion {
  /** What changes: "Who Sees It for Work changes from Ben’s to Anna’s, so…". */
  readonly text: string;
  readonly move: string;
  readonly cancel: string;
  readonly onMove: () => void;
  readonly onCancel: () => void;
}

/**
 * The question, in the list where the drop would land: what changes, then Cancel and Move.
 * Escape cancels it and nothing else.
 *
 * @param question - What it says and does
 * @returns The question
 */
export function sourceQuestion(question: SourceQuestion): TemplateResult {
  return html`<div
    class="src-question"
    role="group"
    aria-labelledby="src-question-text"
    data-src-question
    @keydown=${(event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      question.onCancel();
    }}
  >
    <p id="src-question-text">${icon(mdiAlertCircleOutline)}<span>${question.text}</span></p>
    <div class="src-question-actions">
      ${textButton({ label: question.cancel, focus: 'src-question-cancel', onPress: question.onCancel })}
      <button
        type="button"
        class="text-button filled"
        data-focus="src-question-move"
        @click=${question.onMove}
      >
        ${question.move}
      </button>
    </div>
  </div>`;
}

/** How far a pointer travels before a press on a handle becomes a drag, in px. */
const SLOP = 4;

/**
 * Follows a pointer pressed on a row's handle: past `SLOP` px the row lifts and follows it by
 * `transform`, nothing else in the DOM moves, and what scrolls the editor scrolls while the
 * pointer is near its top or bottom. `onMove` hears where the pointer is, in the coordinates the
 * drag began in; `pointerup` drops, and a cancel or a lost capture puts the row back.
 *
 * @param down - The `pointerdown` on the handle
 * @param scroller - What scrolls the editor
 * @param onMove - The pointer's height and left, the scroll since the drag began taken out,
 *   whether it is being let go there, and what of the editor shows, on the same scale
 * @param finish - Runs once as the press ends: `tap` where it never lifted, else whether it dropped
 * @returns The drag, to cancel; undefined where the press starts none
 */
export function followDrag(
  down: PointerEvent,
  scroller: Element | undefined,
  onMove: (
    y: number,
    x: number,
    release: boolean,
    view: { top: number; bottom: number; by: number },
  ) => void,
  finish: (outcome: 'tap' | 'dropped' | 'canceled') => void,
): { readonly cancel: () => void } | undefined {
  const handle = down.currentTarget as HTMLElement;
  const row = handle.closest<HTMLElement>('[data-src]');
  if (!row || !down.isPrimary || (down.pointerType === 'mouse' && down.button !== 0)) {
    return undefined;
  }
  try {
    handle.setPointerCapture(down.pointerId);
  } catch {
    // A pointer the browser no longer tracks: the drag follows it anyway while it can.
  }
  const page = scroller === undefined || scroller === document.scrollingElement;
  const scrolled = (): number => scroller?.scrollTop ?? 0;
  const start = scrolled();
  let x = down.clientX;
  let y = down.clientY;
  let live = false;
  let done = false;
  let frame = 0;
  const follow = (release = false): void => {
    // The row hangs just under the pointer, so the line where it would land stays in sight.
    const by = y + scrolled() - start - down.clientY + row.offsetHeight / 2 + 4;
    row.style.transform = `translateY(${by}px)`;
    // What of the editor shows, in the coordinates the drag began in.
    const bounds = page ? { top: 0, bottom: innerHeight } : scroller!.getBoundingClientRect();
    const moved = scrolled() - start;
    onMove(y + moved, x, release, {
      top: bounds.top + moved,
      bottom: bounds.bottom + moved,
      by: moved,
    });
  };
  const tick = (): void => {
    if (!handle.isConnected) return end(false);
    const bounds = page ? { top: 0, bottom: innerHeight } : scroller!.getBoundingClientRect();
    const speed = edgeSpeed(y, bounds.top, bounds.bottom);
    if (speed !== 0 && scroller !== undefined) {
      scroller.scrollTop += speed;
      follow();
    }
    frame = requestAnimationFrame(tick);
  };
  const end = (dropped: boolean): void => {
    if (done) return;
    done = true;
    cancelAnimationFrame(frame);
    handle.removeEventListener('pointermove', move);
    handle.removeEventListener('pointerup', up);
    handle.removeEventListener('pointercancel', cancel);
    handle.removeEventListener('lostpointercapture', cancel);
    row.style.transform = '';
    row.classList.remove('lifted');
    finish(!live ? 'tap' : dropped ? 'dropped' : 'canceled');
  };
  const move = (event: PointerEvent): void => {
    if (event.pointerId !== down.pointerId) return;
    x = event.clientX;
    y = event.clientY;
    if (!live) {
      if (Math.abs(y - down.clientY) < SLOP) return;
      live = true;
      row.classList.add('lifted');
      frame = requestAnimationFrame(tick);
    }
    event.preventDefault();
    follow();
  };
  const up = (event: PointerEvent): void => {
    if (event.pointerId !== down.pointerId) return;
    // Where it is let go is checked against the place last shown.
    if (live) {
      x = event.clientX;
      y = event.clientY;
      follow(true);
    }
    end(true);
  };
  const cancel = (event: PointerEvent): void => {
    if (event.pointerId === down.pointerId) end(false);
  };
  handle.addEventListener('pointermove', move);
  handle.addEventListener('pointerup', up);
  handle.addEventListener('pointercancel', cancel);
  handle.addEventListener('lostpointercapture', cancel);
  return { cancel: () => end(false) };
}

/**
 * Where each place a drag can drop at stands: the top of the first child of the list drawn at or
 * after its `order`, the lifted row left out, else the list's bottom. Read once, as a drag lifts.
 *
 * @param list - The `[data-src-list]`
 * @param orders - Each place's `order`
 * @param lifted - The lifted row's `data-src`
 * @returns Each place's height, in the coordinates the drag began in, the list's box, and each
 *   profile head's top
 */
export function placesOf(
  list: HTMLElement,
  orders: ReadonlyArray<number>,
  lifted: ReadonlyArray<string>,
): {
  readonly heights: number[];
  readonly box: DOMRect;
  readonly heads: ReadonlyArray<{ readonly id: string; readonly top: number }>;
} {
  const children = [...list.querySelectorAll<HTMLElement>(':scope > [data-order]')]
    .filter((child) => !lifted.includes(child.dataset.src ?? ''))
    .map((child) => ({
      order: Number(child.dataset.order),
      top: child.getBoundingClientRect().top,
    }))
    .sort((a, b) => a.order - b.order);
  const box = list.getBoundingClientRect();
  const heads = [...list.querySelectorAll<HTMLElement>(':scope > [data-src-head]')]
    .map((head) => ({ id: head.dataset.srcHead!, top: head.getBoundingClientRect().top }))
    .sort((a, b) => a.top - b.top);
  return {
    heads,
    heights: orders.map(
      (order) => children.find((child) => child.order >= order)?.top ?? box.bottom,
    ),
    box,
  };
}
