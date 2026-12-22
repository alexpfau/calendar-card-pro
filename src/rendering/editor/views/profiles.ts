/**
 * Profiles on the editor's pages (backlog item 821): the landing's Calendars & Lists rows, a
 * profile's avatar, and the calendars and lists under one. Templates only, as `calendars.ts`:
 * each takes what it shows and what to call. What a row says comes from `profiles.ts`; what an
 * action does is the element's.
 */

import {
  mdiCalendarBlankOutline,
  mdiCheck,
  mdiChevronRight,
  mdiClose,
  mdiFormatListChecks,
  mdiLockOutline,
} from '@mdi/js';
import { type TemplateResult, html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import { type MoreButton, type TextButton, moreButton, textButton } from './calendars';
import { type CustomSwatch, customSwatch } from './color';
import { icon } from './icon';
import { type AvatarData, renderAvatar } from '../../../todos/avatar';
import { type holdPicture, renderPicture } from '../../picture';

/**
 * A profile's avatar as the card draws it, round, decorative beside its name. An icon avatar goes
 * through Home Assistant's `ha-icon` only where it is defined, as a calendar's label does
 * (`calendars.ts` › `rowLabel`); elsewhere the disc shows the initials of the name instead.
 *
 * @param data - The avatar, or undefined for `avatar: none`, which draws an empty disc
 * @param fallback - The initials drawn where an icon cannot be
 * @param hold - The picture holder: the card's, where it handed the editor one
 * @param color - The profile's color, which rings the empty disc where profiles are listed
 *   (DESIGN A42); the disc itself stays neutral
 * @returns The avatar
 */
export function avatar(
  data: AvatarData | undefined,
  fallback: string,
  hold: typeof holdPicture,
  color?: string,
): TemplateResult {
  if (data === undefined) {
    return html`<span
      class="ccp-avatar ccp-avatar-neutral ccp-avatar-none profile-avatar"
      style=${color === undefined ? nothing : `--ccp-avatar-color: ${color}`}
      aria-hidden="true"
    ></span>`;
  }
  const drawn: AvatarData =
    data.shape.kind === 'icon' && customElements.get('ha-icon') === undefined
      ? { ...data, shape: { kind: 'initials', letters: fallback || '?' } }
      : data;
  return renderAvatar({ html, picture: renderPicture, hold }, drawn, {
    className: 'profile-avatar',
  });
}

/** One calendar or list named on a profile's row. */
export interface ChildName {
  readonly kind: 'calendar' | 'list';
  readonly name: string;
  /** A calendar written `private: true`, which the row marks with a lock. */
  readonly private?: boolean;
}

/** One profile, as its row on the landing draws it. */
export interface ProfileRowModel {
  readonly id: string;
  readonly key: number;
  readonly name: string;
  readonly avatar: TemplateResult;
  /** Its calendars and lists, in order, named under it. */
  readonly children: ReadonlyArray<ChildName>;
  /** What the second line says where it holds nothing. */
  readonly empty: string;
  /** "Edit Anna, 2 calendars, 1 list". */
  readonly editName: string;
  readonly handle?: TemplateResult;
  readonly more: MoreButton;
  readonly strip?: TemplateResult;
  readonly grabbed?: boolean;
  /** Its place in the keyboard grab's preview order, drawn by CSS `order`. */
  readonly place?: number;
  readonly onOpen: () => void;
}

/**
 * A profile's second line: each calendar and list it holds after the icon of its kind, a lock
 * after a private calendar.
 *
 * @param children - What it holds
 * @param empty - What it says where it holds nothing
 * @returns The line
 */
export function childLine(children: ReadonlyArray<ChildName>, empty: string): unknown {
  if (children.length === 0) return empty;
  return children.map(
    (child) =>
      html`<span class="profile-child" data-child-kind=${child.kind}
        >${icon(child.kind === 'list' ? mdiFormatListChecks : mdiCalendarBlankOutline)}${child.name}${
          child.private ? icon(mdiLockOutline, 'profile-lock') : nothing
        }</span
      >`,
  );
}

/**
 * The landing's Calendars & Lists rows: each profile's handle, avatar, name and what it holds, a
 * chevron that opens its page, and its ⋮, with the line a removal left where the row was.
 *
 * @param rows - The profiles, in order
 * @param status - The line a removal left, and the place among the rows it stands at
 * @returns The rows
 */
export function profileList(
  rows: ReadonlyArray<ProfileRowModel>,
  status?: { readonly at: number; readonly bar: TemplateResult },
): TemplateResult {
  const at = status === undefined ? -1 : Math.min(status.at, rows.length);
  const previewing = rows.some((row) => row.place !== undefined);
  return html`<div class="cal-list profile-list" style=${previewing ? `--bar: ${2 * at}` : nothing}>
    ${repeat(
      rows,
      (row) => row.id,
      (row, index) =>
        html`${index === at ? status!.bar : nothing}
          <div
            class="cal-group${row.grabbed ? ' grabbed' : ''}"
            style=${row.place === undefined ? nothing : `order: ${2 * row.place + 1}`}
            data-profile=${row.id}
            data-reorder=${row.id}
            data-move-profile=${row.id}
          >
            <div class="cal-row">
              ${row.handle ?? nothing}
              <button
                type="button"
                class="cal-body"
                data-focus=${`profile-row:${row.id}`}
                aria-label=${row.editName}
                @click=${row.onOpen}
              >
                ${row.avatar}
                <span class="cal-text">
                  <span class="cal-title">${row.name}</span>
                  <span class="cal-summary profile-children"
                    >${childLine(row.children, row.empty)}</span
                  >
                </span>
                ${icon(mdiChevronRight, 'nav-chevron')}
              </button>
              ${moreButton(row.more)}
            </div>
            ${row.strip ?? nothing}
          </div>`,
    )}
    ${at === rows.length ? status!.bar : nothing}
  </div>`;
}

/** One calendar entry or list under a profile, on its page. */
export interface ChildRowModel {
  readonly key: string;
  readonly kind: 'calendar' | 'list';
  readonly name: string;
  /** A tag beside the name: "New", for an entry a split wrote this session. */
  readonly tag?: string;
  /** The line under its name: its entity id, and its key facts. */
  readonly summary: string;
  readonly private?: boolean;
  /** Its drag handle, on the first row of its calendar or list; later entries keep its place. */
  readonly handle?: TemplateResult;
  readonly more: MoreButton;
  /** Its strip, while open. */
  readonly strip?: TemplateResult;
  readonly onOpen: () => void;
}

/** A calendar with its entries under the profile, or a list: what a handle moves as one. */
export interface ChildGroupModel {
  /** The calendar's or the list's entity id, which a pointer drag reports. */
  readonly id: string;
  readonly kind: 'calendar' | 'list';
  /** Whether the keyboard grab holds it, which marks it. */
  readonly grabbed?: boolean;
  /** Its place in the keyboard grab's preview order, drawn by CSS `order`. */
  readonly place?: number;
  readonly rows: ReadonlyArray<ChildRowModel>;
  /** Drawn under its rows: the offer to fold a calendar's keyword entries into rules. */
  readonly after?: unknown;
}

/**
 * A profile's calendars, or its lists, on its page (A34): each calendar or list a group that its
 * handle moves, by pointer, keyboard grab or Alt+Arrow, among the profile's others of its kind;
 * each row an icon for its kind, its name and summary, a chevron to its page, and its ⋮.
 *
 * @param groups - The calendars or the lists, in the order written
 * @returns The list
 */
export function childList(groups: ReadonlyArray<ChildGroupModel>): TemplateResult {
  return html`<div class="cal-list profile-child-list">
    ${repeat(
      groups,
      (group) => group.id,
      (group) =>
        html`<div
          class="cal-group${group.grabbed ? ' grabbed' : ''}"
          style=${group.place === undefined ? nothing : `order: ${2 * group.place + 1}`}
          data-reorder=${group.id}
          data-move-calendar=${group.kind === 'calendar' ? group.id : nothing}
          data-move-todo-list=${group.kind === 'list' ? group.id : nothing}
        >
          ${repeat(
            group.rows,
            (row) => row.key,
            (row) =>
              html`<div class="cal-row" data-child=${row.key}>
                  ${row.handle ?? html`<span class="drag-spacer" aria-hidden="true"></span>`}
                  <button
                    type="button"
                    class="cal-body"
                    data-focus=${`child:${row.key}`}
                    @click=${row.onOpen}
                  >
                    ${icon(
                      row.kind === 'list' ? mdiFormatListChecks : mdiCalendarBlankOutline,
                      'people-source-icon',
                    )}
                    <span class="cal-text">
                      <span class="cal-title"
                        >${row.name}${
                          row.tag ? html` <span class="tag">${row.tag}</span>` : nothing
                        }${row.private ? icon(mdiLockOutline, 'profile-lock') : nothing}</span
                      >
                      <span class="cal-summary">${row.summary}</span>
                    </span>
                    ${icon(mdiChevronRight, 'nav-chevron')}
                  </button>
                  ${moreButton(row.more)}
                </div>
                ${row.strip ?? nothing}`,
          )}${group.after ?? nothing}
        </div>`,
    )}
  </div>`;
}

/** What a calendar's or a list's page says first: the profile it is under. */
export interface FromFactsModel {
  readonly avatar: TemplateResult;
  /** "From Anna". */
  readonly title: string;
  /** "Takes Anna's avatar, color, chip, lane and Who Sees It." */
  readonly text: string;
  readonly edit: TextButton;
}

/**
 * The From Anna facts: whose it is and what it takes from them, as words, and Edit Anna.
 *
 * @param model - What it shows
 * @returns The block
 */
export function fromFacts(model: FromFactsModel): TemplateResult {
  return html`<div class="people-belongs" data-belongs>
    ${model.avatar}
    <span class="cal-text">
      <span class="cal-title">${model.title}</span>
      <span class="cal-summary">${model.text}</span>
    </span>
    ${textButton(model.edit, ' link-button')}
  </div>`;
}

/** A calendar or list picked in Add. */
export interface PickedRowModel {
  readonly key: string;
  readonly kind: 'calendar' | 'list';
  readonly name: string;
  readonly entity: string;
  /** "Moves here from Family", for a list another profile holds. */
  readonly note?: string;
  readonly remove: { readonly name: string; readonly onRemove: () => void };
}

/**
 * What Add holds: a row per calendar or list picked, its name, entity id and the line about it,
 * with ✕ to take it out.
 *
 * @param rows - The picks, in order
 * @returns The rows
 */
export function pickedRows(rows: ReadonlyArray<PickedRowModel>): TemplateResult {
  return html`<div class="people-sources-list add-picked">
    ${repeat(
      rows,
      (row) => row.key,
      (row) =>
        html`<div class="people-source-row" data-picked=${row.entity}>
          <div class="cal-row">
            <span class="cal-body static">
              ${icon(
                row.kind === 'list' ? mdiFormatListChecks : mdiCalendarBlankOutline,
                'people-source-icon',
              )}
              <span class="cal-text">
                <span class="cal-title">${row.name}</span>
                <span class="cal-summary">${row.entity}</span>
              </span>
            </span>
            <button
              type="button"
              class="icon-button"
              data-focus=${`picked-remove:${row.entity}`}
              aria-label=${row.remove.name}
              title=${row.remove.name}
              @click=${row.remove.onRemove}
            >
              ${icon(mdiClose)}
            </button>
          </div>
          ${row.note ? html`<p class="people-note"><span>${row.note}</span></p>` : nothing}
        </div>`,
    )}
  </div>`;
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
 * Assistant's swatches, each a radio named for its color, then a swatch of the user's own, which
 * opens the browser's color picker and draws a color written in YAML that no swatch is.
 *
 * @param name - The radios' name, unique on the page
 * @param legend - The group's name: "Color"
 * @param automatic - Automatic's words, the color it stands for and whether it is chosen
 * @param swatches - Each color
 * @param custom - The swatch of a color of the user's own
 * @param onPick - A choice was made: its value, empty for Automatic
 * @param customColor - The shared Custom row and its open editor
 * @returns The group
 */
export function swatchChoice(
  name: string,
  legend: string,
  automatic: { readonly label: string; readonly color?: string; readonly checked: boolean },
  swatches: ReadonlyArray<Swatch>,
  custom: CustomSwatch,
  onPick: (value: string) => void,
  customColor: TemplateResult,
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
      ${customSwatch(custom, `${name}:custom`)}
    </div>
    ${customColor}
  </fieldset>`;
}
