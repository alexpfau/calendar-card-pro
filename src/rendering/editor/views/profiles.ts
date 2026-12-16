/**
 * Profiles on the editor's pages (backlog item 821): the landing's Calendars & Lists rows, a
 * profile's avatar, and the calendars and lists under one. Templates only, as `calendars.ts`:
 * each takes what it shows and what to call. What a row says comes from `profiles.ts`; what an
 * action does is the element's.
 */

import {
  mdiCalendarBlankOutline,
  mdiChevronRight,
  mdiFormatListChecks,
  mdiLockOutline,
} from '@mdi/js';
import { type TemplateResult, html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import { type MoreButton, moreButton } from './calendars';
import { icon } from './icon';
import { type AvatarData, renderAvatar } from '../../../todos/avatar';

/**
 * A profile's avatar as the card draws it, round, decorative beside its name. An icon avatar goes
 * through Home Assistant's `ha-icon` only where it is defined, as a calendar's label does
 * (`calendars.ts` › `rowLabel`); elsewhere the disc shows the initials of the name instead.
 *
 * @param data - The avatar, or undefined for `avatar: none`, which draws an empty disc
 * @param fallback - The initials drawn where an icon cannot be
 * @returns The avatar
 */
export function avatar(data: AvatarData | undefined, fallback: string): TemplateResult {
  if (data === undefined) {
    return html`<span class="ccp-avatar ccp-avatar-neutral ccp-avatar-none" aria-hidden="true"></span>`;
  }
  const drawn: AvatarData =
    data.shape.kind === 'icon' && customElements.get('ha-icon') === undefined
      ? { ...data, shape: { kind: 'initials', letters: fallback || '?' } }
      : data;
  return renderAvatar(html, drawn, { className: 'profile-avatar' });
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
            data-reorder=${String(row.key)}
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
  /** The line under its name: its entity id, and its key facts. */
  readonly summary: string;
  readonly private?: boolean;
  readonly onOpen: () => void;
}

/**
 * A profile's calendars and lists on its page, one row each: an icon for its kind, its name and
 * summary, and a chevron to its page.
 *
 * @param rows - The children, calendars first
 * @returns The rows
 */
export function childRows(rows: ReadonlyArray<ChildRowModel>): TemplateResult {
  return html`<div class="people-sources-list profile-child-list">
    ${repeat(
      rows,
      (row) => row.key,
      (row) =>
        html`<div class="people-source-row" data-child=${row.key}>
          <div class="cal-row">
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
                  >${row.name}${row.private ? icon(mdiLockOutline, 'profile-lock') : nothing}</span
                >
                <span class="cal-summary">${row.summary}</span>
              </span>
              ${icon(mdiChevronRight, 'nav-chevron')}
            </button>
          </div>
        </div>`,
    )}
  </div>`;
}
