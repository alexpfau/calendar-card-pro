/**
 * People and shared spaces on the editor's pages (backlog item 821): the People & Shared Spaces
 * block, a face, the Shared | Person choice, a color's swatches, a calendar's or a list's row under
 * someone, and the facts a calendar's or a list's page shows while it belongs to someone.
 * Templates only, as `calendars.ts`: each takes what it shows and what to call. What a row says
 * comes from `people.ts`; what an action does is the element's.
 */

import {
  mdiAccountMultipleOutline,
  mdiAccountOutline,
  mdiCalendarBlankOutline,
  mdiCheck,
  mdiChevronRight,
  mdiClose,
  mdiFormatListChecks,
} from '@mdi/js';
import { type TemplateResult, html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { styleMap } from 'lit/directives/style-map.js';

import { type TextButton, textButton } from './calendars';
import { icon } from './icon';
import { renderPicture } from '../../picture';
import type { Face, Kind } from '../people';

/**
 * A person's or a shared space's face: their picture, icon, text or initial inside a ring in their
 * color. An icon goes through Home Assistant's `ha-icon`, only where it is defined, as a
 * calendar's label does (`calendars.ts` › `rowLabel`); elsewhere the ring shows their initial.
 * Decorative: the name beside it says who it is.
 *
 * @param face - What it shows
 * @param fallback - The initial to show where an icon cannot be drawn
 * @returns The face
 */
export function face(face: Face, fallback: string): TemplateResult {
  const style = styleMap(face.color ? { '--face-color': face.color } : {});
  let drawn: unknown = nothing;
  if (face.type === 'image') drawn = renderPicture(face.value, { alt: '' });
  else if (face.type === 'icon' && customElements.get('ha-icon') !== undefined) {
    drawn = html`<ha-icon .icon=${face.value}></ha-icon>`;
  } else if (face.type === 'icon') drawn = fallback;
  else if (face.type === 'none') drawn = icon(mdiAccountMultipleOutline);
  else drawn = face.value;
  return html`<span class="face face-${face.type}" style=${style} aria-hidden="true"
    >${drawn}</span
  >`;
}

/** One source named on an identity's row: a calendar or a list, by name. */
export interface SourceName {
  readonly kind: 'calendar' | 'list';
  readonly name: string;
}

/** One person or shared space, as its row on the overview draws it. */
export interface IdentityRowModel {
  readonly id: string;
  readonly name: string;
  readonly face: Face;
  readonly initial: string;
  /** "Person" or "Shared Space", beside the name. */
  readonly kind: string;
  /** "2 calendars, 1 to-do list". */
  readonly count: string;
  /** The calendars and lists it holds, named under it. */
  readonly sources: ReadonlyArray<SourceName>;
  /** "Edit Anna, Person, 2 calendars, 1 to-do list". */
  readonly editName: string;
  readonly onOpen: () => void;
}

/**
 * The People & Shared Spaces rows: each identity's face, name and kind, its calendars and lists
 * named under it, and a chevron that opens its page.
 *
 * @param rows - The identities, in the order written
 * @returns The rows
 */
export function identityRows(rows: ReadonlyArray<IdentityRowModel>): TemplateResult {
  return html`<div class="cal-list people-list">
    ${repeat(
      rows,
      (row) => row.id,
      (row) =>
        html`<div class="cal-group" data-identity=${row.id}>
          <div class="cal-row">
            <button
              type="button"
              class="cal-body"
              data-focus=${`identity-row:${row.id}`}
              aria-label=${row.editName}
              @click=${row.onOpen}
            >
              ${face(row.face, row.initial)}
              <span class="cal-text">
                <span class="cal-title"
                  >${row.name} <span class="people-kind">${row.kind}</span></span
                >
                <span class="cal-summary people-sources"
                  >${
                    row.sources.length === 0
                      ? row.count
                      : row.sources.map(
                          (source) =>
                            html`<span class="people-source"
                              >${icon(
                                source.kind === 'list'
                                  ? mdiFormatListChecks
                                  : mdiCalendarBlankOutline,
                              )}${source.name}</span
                            >`,
                        )
                  }</span
                >
              </span>
              ${icon(mdiChevronRight, 'nav-chevron')}
            </button>
          </div>
        </div>`,
    )}
  </div>`;
}

/**
 * The Shared | Person choice: two radios drawn as the editor's radio chips, the choice checked and
 * tinted, its helper under it.
 *
 * @param name - The radios' name, unique on the page
 * @param labels - Each choice's words and the group's name
 * @param value - The kind chosen
 * @param helper - The line under it
 * @param locked - Why the choice cannot change, where it cannot
 * @param onPick - A kind was chosen
 * @returns The group
 */
export function kindChoice(
  name: string,
  labels: { readonly legend: string; readonly shared: string; readonly person: string },
  value: Kind,
  helper: string,
  locked: string | undefined,
  onPick: (kind: Kind) => void,
): TemplateResult {
  const choice = (kind: Kind, label: string, path: string) =>
    html`<label class="chip-choice">
      <input
        type="radio"
        name=${name}
        value=${kind}
        data-focus=${`${name}:${kind}`}
        .checked=${value === kind}
        ?disabled=${locked !== undefined}
        @change=${() => onPick(kind)}
      />
      ${icon(value === kind ? mdiCheck : path)}<span>${label}</span>
    </label>`;
  return html`<fieldset class="field chips" data-focus=${name} tabindex="-1">
    <legend class="label">${labels.legend}</legend>
    <div class="chip-choices">
      ${choice('shared', labels.shared, mdiAccountMultipleOutline)}
      ${choice('person', labels.person, mdiAccountOutline)}
    </div>
    <p class="hint">${locked ?? helper}</p>
  </fieldset>`;
}

/** One swatch of a color choice. */
export interface Swatch {
  readonly value: string;
  readonly name: string;
  readonly color: string;
  readonly checked: boolean;
}

/**
 * A color as the color control's panel draws its choices: Automatic as a row, then Home
 * Assistant's swatches, each a radio named for its color.
 *
 * @param name - The radios' name, unique on the page
 * @param legend - The group's name: "Color"
 * @param automatic - Automatic's words, the color it stands for and whether it is chosen
 * @param swatches - Each color
 * @param kept - A line naming a color written in YAML that no swatch is, where one is
 * @param onPick - A choice was made: its value, empty for Automatic
 * @returns The group
 */
export function swatchChoice(
  name: string,
  legend: string,
  automatic: { readonly label: string; readonly color?: string; readonly checked: boolean },
  swatches: ReadonlyArray<Swatch>,
  kept: string | undefined,
  onPick: (value: string) => void,
): TemplateResult {
  return html`<fieldset class="color-panel people-color" data-focus=${name} tabindex="-1">
    <legend class="label">${legend}</legend>
    <label class="color-row" data-color-row="automatic">
      <input
        type="radio"
        name=${name}
        data-focus=${`${name}:auto`}
        .checked=${automatic.checked}
        @change=${() => onPick('')}
      />
      ${
        automatic.color === undefined
          ? html`<span class="color-dot crossed" aria-hidden="true"></span>`
          : html`<span
              class="color-dot"
              style="--dot: ${automatic.color}"
              aria-hidden="true"
            ></span>`
      }
      <span class="display-text"><span class="color-row-label">${automatic.label}</span></span>
      ${automatic.checked ? icon(mdiCheck, 'color-check') : nothing}
    </label>
    <div class="color-swatches">
      ${swatches.map(
        (swatch) =>
          html`<label
            class="color-swatch"
            data-swatch=${swatch.value}
            style="--dot: ${swatch.color}"
          >
            <input
              type="radio"
              name=${name}
              aria-label=${swatch.name}
              data-focus=${`${name}:${swatch.value}`}
              .checked=${swatch.checked}
              @change=${() => onPick(swatch.value)}
            />
            <span class="color-dot" aria-hidden="true">
              ${swatch.checked ? icon(mdiCheck) : nothing}
            </span>
            <span class="color-tip" aria-hidden="true">${swatch.name}</span>
          </label>`,
      )}
    </div>
    ${kept ? html`<p class="hint">${kept}</p>` : nothing}
  </fieldset>`;
}

/** One calendar or list under a person or a shared space, or chosen in Add. */
export interface SourceRowModel {
  readonly key: string;
  readonly kind: 'calendar' | 'list';
  readonly name: string;
  /** Its entity id, under its name. */
  readonly entity: string;
  /** A line about it: where it moves from, or that it comes with a calendar. */
  readonly note?: string;
  /** Buttons after the note: Put It Under…, Unlink It. */
  readonly actions?: ReadonlyArray<TextButton>;
  /** What follows the actions: the choice Put It Under… opened. */
  readonly after?: TemplateResult;
  /** Opens its page, where it has one. */
  readonly onOpen?: () => void;
  /** ✕, which takes it out. */
  readonly remove?: { readonly name: string; readonly onRemove: () => void };
}

/**
 * Calendars and lists, one row each: an icon for its kind, its name and entity id, the line about
 * it with its buttons, then a chevron to its page or ✕ to take it out.
 *
 * @param rows - The sources, in order
 * @returns The rows
 */
export function sourceRows(rows: ReadonlyArray<SourceRowModel>): TemplateResult {
  return html`<div class="people-sources-list">
    ${repeat(
      rows,
      (row) => row.key,
      (row) => {
        const body = html`${icon(
            row.kind === 'list' ? mdiFormatListChecks : mdiCalendarBlankOutline,
            'people-source-icon',
          )}
          <span class="cal-text">
            <span class="cal-title">${row.name}</span>
            <span class="cal-summary">${row.entity}</span>
          </span>`;
        return html`<div class="people-source-row" data-source=${row.entity}>
          <div class="cal-row">
            ${
              row.onOpen
                ? html`<button
                    type="button"
                    class="cal-body"
                    data-focus=${`source:${row.key}`}
                    @click=${row.onOpen}
                  >
                    ${body} ${icon(mdiChevronRight, 'nav-chevron')}
                  </button>`
                : html`<span class="cal-body static">${body}</span>`
            }
            ${
              row.remove
                ? html`<button
                    type="button"
                    class="icon-button"
                    data-focus=${`source-remove:${row.key}`}
                    aria-label=${row.remove.name}
                    title=${row.remove.name}
                    @click=${row.remove.onRemove}
                  >
                    ${icon(mdiClose)}
                  </button>`
                : nothing
            }
          </div>
          ${
            row.note || row.actions?.length
              ? html`<p class="people-note">
                  <span>${row.note ?? ''}</span>
                  ${(row.actions ?? []).map((action) => textButton(action, ' link-button'))}
                </p>`
              : nothing
          }
          ${row.after ?? nothing}
        </div>`;
      },
    )}
  </div>`;
}

/** The facts a calendar's or a list's page shows while it belongs to someone. */
export interface BelongsModel {
  readonly face: Face;
  readonly initial: string;
  /** "Belongs to Anna". */
  readonly title: string;
  /** "Takes Anna's picture, color, lane and chip." */
  readonly text: string;
  readonly edit: TextButton;
}

/**
 * The facts block: whose it is and what it takes from them, and Edit Anna.
 *
 * @param model - What it shows
 * @returns The block
 */
export function belongs(model: BelongsModel): TemplateResult {
  return html`<div class="people-belongs" data-belongs>
    ${face(model.face, model.initial)}
    <span class="cal-text">
      <span class="cal-title">${model.title}</span>
      <span class="cal-summary">${model.text}</span>
    </span>
    ${textButton(model.edit, ' link-button')}
  </div>`;
}

/** One choice of whom a calendar or a list is under. */
export interface OwnerChoice {
  readonly value: string;
  readonly label: string;
}

/**
 * Person or Shared Space: whom a calendar entry or a list is under, None first, as radios.
 *
 * @param name - The radios' name, unique on the page
 * @param legend - The group's name
 * @param helper - The line under it
 * @param choices - None, then each identity
 * @param value - The identity's id, empty for None
 * @param onPick - A choice was made
 * @returns The group
 */
export function ownerChoice(
  name: string,
  legend: string,
  helper: string,
  choices: ReadonlyArray<OwnerChoice>,
  value: string,
  onPick: (value: string) => void,
): TemplateResult {
  return html`<fieldset class="field chips people-owner" data-focus=${name} tabindex="-1">
    <legend class="label">${legend}</legend>
    <div class="chip-choices">
      ${choices.map(
        (choice) =>
          html`<label class="chip-choice">
            <input
              type="radio"
              name=${name}
              value=${choice.value}
              data-focus=${`${name}:${choice.value || 'none'}`}
              .checked=${choice.value === value}
              @change=${() => onPick(choice.value)}
            />
            ${choice.value === value ? icon(mdiCheck) : nothing}
            <span>${choice.label}</span>
          </label>`,
      )}
    </div>
    <p class="hint">${helper}</p>
  </fieldset>`;
}
