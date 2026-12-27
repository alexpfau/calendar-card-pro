/**
 * The overview's own controls and the pages': Quick Setup's banner, the preview line, Starting
 * Layout, the section rows and More. Templates only: each takes what it shows and what to call, holds no state and
 * reaches nothing in the element (AGENTS.md, _Editor_: `views/` is where the editor's Lit
 * templates live outside `element.ts`).
 */

import { mdiCheck, mdiChevronRight, mdiClose, mdiCreation, mdiEyeOutline } from '@mdi/js';
import { type TemplateResult, html, nothing } from 'lit';
import { live } from 'lit/directives/live.js';
import { repeat } from 'lit/directives/repeat.js';

import { icon } from './icon';
import { renderPicture } from '../../picture';

/** Resolves one of the editor's own strings by its literal key. */
export type Translate = (key: string) => string;

/**
 * The preview line: "Preview shows Grid · The card opens in Month", led by an eye that is no part
 * of its words. Drawn under a page's head, and above the overview's search results.
 *
 * @param text - The sentence
 * @returns The line
 */
export function previewLine(text: string): TemplateResult {
  return html`<p class="hint scope-preview">
    ${icon(mdiEyeOutline)}<span class="scope-preview-text">${text}</span>
  </p>`;
}

/** One chip of a group of radio chips. */
export interface ChipChoice {
  readonly value: string;
  readonly label: string;
}

/**
 * A field drawn as radio chips, as Start Date is on the overview: native radios inside the
 * field's own wrapper, so arrow keys move within the group, drawn as the toggle chips are.
 * Named, labeled and explained as the field's own form would be, state words included, with the
 * line under a field after it.
 *
 * @param id - The field's id, which its wrapper names
 * @param name - The radios' name
 * @param text - The group's accessible name, its visible legend and the helper under it
 * @param choices - The chips, in order
 * @param value - The chosen one
 * @param line - The line under the field: its notes, and Reset or Remove
 * @param onPick - A chip was chosen
 * @returns The group
 */
export function radioChips(
  id: string,
  name: string,
  text: { readonly name: string; readonly legend: string; readonly helper?: string },
  choices: ReadonlyArray<ChipChoice>,
  value: string,
  line: TemplateResult | typeof nothing,
  onPick: (value: string) => void,
): TemplateResult {
  return html`<fieldset
    class="field chips"
    data-field=${id}
    data-composed="chips"
    tabindex="-1"
    aria-label=${text.name}
  >
    <legend class="label">${text.legend}</legend>
    <div class="chip-choices">
      ${choices.map(
        (choice) =>
          html`<label class="chip-choice">
            <input
              type="radio"
              name=${name}
              value=${choice.value}
              data-focus=${`${name}:${choice.value}`}
              .checked=${choice.value === value}
              @change=${() => onPick(choice.value)}
            />
            ${choice.value === value ? icon(mdiCheck) : nothing}
            <span>${choice.label}</span>
          </label>`,
      )}
    </div>
    ${text.helper ? html`<p class="hint">${text.helper}</p>` : nothing} ${line}
  </fieldset>`;
}

/** One layout's row under Layouts. */
export interface LayoutRow {
  /** `data-focus` key, so Back can return focus to it. */
  readonly focus: string;
  readonly label: string;
  readonly image?: string;
  readonly description?: string;
  /** What the card does with it: "Opens in Day Cards", "The card starts here". */
  readonly facts: string;
  /** Its accessible name: "Grid Settings". */
  readonly settingsName: string;
  readonly onOpen: () => void;
}

/**
 * Layouts: a row per layout, one button that opens the layout's page: its picture, its name, what it is
 * and what the card does with it, and a chevron. A row changes nothing: what the card opens in is Start &
 * Layout Switcher's.
 *
 * @param rows - The layouts
 * @returns The rows
 */
export function layoutRows(rows: ReadonlyArray<LayoutRow>): TemplateResult {
  return html`<div class="layout-rows">
    ${rows.map((row) => {
      const id = `row-${row.focus.replace(/[^\w-]/g, '-')}`;
      return html`<button
        type="button"
        class="layout-open"
        data-focus=${row.focus}
        aria-label=${row.settingsName}
        aria-describedby=${
          [row.description && `${id}-line`, row.facts && `${id}-facts`].filter(Boolean).join(' ') ||
          nothing
        }
        @click=${row.onOpen}
      >
        ${row.image ? renderPicture(row.image, { className: 'display-image', alt: '' }) : nothing}
        <span class="display-text">
          <span class="display-label">${row.label}</span>
          ${
            row.description
              ? html`<span class="display-description" id=${`${id}-line`}>${row.description}</span>`
              : nothing
          }
          ${
            row.facts
              ? html`<span class="layout-facts" id=${`${id}-facts`}>${row.facts}</span>`
              : nothing
          }
        </span>
        ${icon(mdiChevronRight, 'nav-chevron')}
      </button>`;
    })}
  </div>`;
}

/** One choice of a {@link startList}. */
export interface StartChoice {
  readonly value: string;
  readonly label: string;
  readonly description?: string;
  readonly image?: string;
  /** Why it cannot be picked, which its line says in place of its description. */
  readonly disabled?: string;
}

/** What a {@link startList} shows and does. */
export interface StartList {
  /** Its field's id, which a search and Undo find it by. */
  readonly field: string;
  /** The group's name: its label, then its state. */
  readonly legend: string;
  readonly describedBy?: string;
  readonly choices: ReadonlyArray<StartChoice>;
  readonly value: string;
  /** Its facts and Reset, where no head row has them. */
  readonly line?: TemplateResult | typeof nothing;
  readonly onPick: (value: string) => void;
  /** Focus left the group for elsewhere. */
  readonly onLeave?: () => void;
}

/**
 * What a card opens in, as a list of native radios: a picture per layout, its name and a line about it.
 * Every choice of a start is this control, on Start & Layout Switcher and in Quick Setup.
 *
 * @param list - What it shows and does
 * @returns The group
 */
export function startList(list: StartList): TemplateResult {
  const name = `start-${list.field.replace(/\W/g, '-')}`;
  return html`<fieldset
    class="displays"
    data-field=${list.field}
    data-composed="chips"
    tabindex="-1"
    aria-describedby=${list.describedBy ?? nothing}
    @focusout=${
      list.onLeave
        ? ({ currentTarget, relatedTarget }: FocusEvent) => {
            if (!(currentTarget as Node).contains(relatedTarget as Node | null)) list.onLeave!();
          }
        : nothing
    }
  >
    <legend class="visually-hidden">${list.legend}</legend>
    <div class="display-choices">
      ${repeat(
        list.choices,
        // By value: a choice that comes or goes must not hand its focused radio to another.
        ({ value }) => value,
        (choice) => {
          const line = choice.disabled ?? choice.description;
          const id = `${name}-${choice.value}-line`;
          return html`<label class="display-choice">
            <input
              type="radio"
              name=${name}
              value=${choice.value}
              data-focus=${`${list.field}:${choice.value}`}
              aria-label=${choice.label}
              aria-describedby=${line ? id : nothing}
              ?disabled=${choice.disabled !== undefined}
              .checked=${
                // Compared with the radio as it is, not as Lit last set it.
                live(choice.value === list.value)
              }
              @change=${() => list.onPick(choice.value)}
            />
            ${choice.image ? renderPicture(choice.image, { className: 'display-image', alt: '' }) : nothing}
            <span class="display-text">
              <span class="display-label">${choice.label}</span>
              ${line ? html`<span class="display-description" id=${id}>${line}</span>` : nothing}
            </span>
          </label>`;
        },
      )}
    </div>
    ${list.line ?? nothing}
  </fieldset>`;
}

/** One row that opens a page. */
export interface NavRow {
  /** `data-focus` key, so Back can return focus to it. */
  readonly key: string;
  readonly iconPath: string;
  readonly title: string;
  readonly summary?: string;
}

/**
 * A row that opens a page: its icon, title and one-line summary, and a chevron.
 *
 * @param row - What it shows
 * @param onOpen - It was activated
 * @returns The row
 */
export function navRow(row: NavRow, onOpen: () => void): TemplateResult {
  // The title names the row and the summary describes it, so a screen reader does not run the two
  // together ("Which Events Show Past Events: On").
  const id = `nav-${row.key.replace(/[^\w-]/g, '-')}`;
  return html`<button
    type="button"
    class="nav-row"
    data-focus=${row.key}
    aria-labelledby=${`${id}-title`}
    aria-describedby=${row.summary ? `${id}-summary` : nothing}
    ?data-quick-setup-open=${row.key === 'more:example'}
    @click=${onOpen}
  >
    ${icon(row.iconPath, 'nav-icon')}
    <span class="nav-text">
      <span class="nav-title" id=${`${id}-title`}>${row.title}</span>
      ${
        row.summary
          ? html`<span class="nav-summary" id=${`${id}-summary`}>${row.summary}</span>`
          : nothing
      }
    </span>
    ${icon(mdiChevronRight, 'nav-chevron')}
  </button>`;
}

/**
 * A titled group of rows on the overview: Settings, More.
 *
 * @param title - The heading
 * @param rows - Its rows
 * @param lead - What comes before the rows: Whole Card's line, under its heading
 * @returns The group
 */
export function rowGroup(
  title: string,
  rows: ReadonlyArray<TemplateResult>,
  lead: TemplateResult | typeof nothing = nothing,
): TemplateResult {
  return html`<section class="row-group">
    <h3 class="heading" tabindex="-1">${title}</h3>
    ${lead}
    <div class="rows">${rows}</div>
  </section>`;
}

/**
 * Quick Setup's banner, on a fresh card: opening it, or dismissing it for the session. The two
 * are sibling buttons, since a button cannot hold another, inside one tinted frame (the D06
 * mockup): ✕ at its end, beside the banner's chevron.
 *
 * @param t - The editor's strings
 * @param onOpen - The banner was activated
 * @param onDismiss - Dismiss was pressed
 * @returns The banner
 */
export function quickSetupBanner(
  t: Translate,
  onOpen: () => void,
  onDismiss: () => void,
): TemplateResult {
  return html`<div class="quick-setup-entry">
    <button
      type="button"
      class="quick-setup-banner"
      data-quick-setup-open
      data-focus="quick-setup"
      aria-labelledby="quick-setup-name"
      aria-describedby="quick-setup-line"
      @click=${onOpen}
    >
      <span class="quick-setup-badge" aria-hidden="true">${icon(mdiCreation)}</span>
      <span class="quick-setup-text">
        <span class="quick-setup-name" id="quick-setup-name">${t('quick_setup.open')}</span>
        <span class="quick-setup-line" id="quick-setup-line">${t('quick_setup.open_note')}</span>
      </span>
      ${icon(mdiChevronRight, 'nav-chevron')}
    </button>
    <button
      type="button"
      class="icon-button quick-setup-dismiss"
      aria-label=${t('quick_setup.dismiss')}
      title=${t('quick_setup.dismiss')}
      @click=${onDismiss}
    >
      ${icon(mdiClose)}
    </button>
  </div>`;
}

/**
 * Start From an Example, under More: Quick Setup, always offered.
 *
 * @param t - The editor's strings
 * @param onOpen - It was activated
 * @returns The row
 */
export function exampleRow(t: Translate, onOpen: () => void): TemplateResult {
  return navRow(
    {
      key: 'more:example',
      iconPath: mdiCreation,
      title: t('more.example'),
      summary: t('more.example_note'),
    },
    onOpen,
  );
}
