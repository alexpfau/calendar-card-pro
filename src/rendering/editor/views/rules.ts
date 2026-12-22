/**
 * A calendar entry's rules on its page (`rules.ts`): a row per rule with its label as the card
 * draws it, its words and what else it sets; pressed, a row opens in place to Move Up, Move Down,
 * Remove and its fields, as the toolbar's own buttons do (`chips.ts` › `buttonList`), whose styles
 * it shares. Then the line a removal left, Add Rule, and the fold offer under a calendar's entries
 * on its profile's page.
 */

import {
  mdiArrowDown,
  mdiArrowUp,
  mdiChevronDown,
  mdiChevronUp,
  mdiDeleteOutline,
  mdiPlus,
} from '@mdi/js';
import { type TemplateResult, html, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';

import { type RowLabel, rowLabel } from './calendars';
import type { StripAction } from './chips';
import { icon } from './icon';
import type { holdPicture } from '../../picture';

/** One rule, as its row draws it. */
export interface RuleRowModel {
  readonly key: number;
  /** Its words, or what says it has none yet. */
  readonly title: string;
  /** What else it sets: "Pink · At the start". */
  readonly summary: string;
  readonly label?: RowLabel;
  readonly open: boolean;
  readonly focusKey: string;
  readonly onToggle: () => void;
  /** Move Up, Move Down, then Remove. */
  readonly actions: readonly [StripAction, StripAction, StripAction];
  /** Its fields, drawn while it is open. */
  readonly body: () => unknown;
}

/** The rules section under Name & Look. */
export interface RulesModel {
  readonly title: string;
  readonly helper: string;
  /** Said on a private entry, whose rules do nothing. */
  readonly note?: string;
  readonly rows: ReadonlyArray<RuleRowModel>;
  /** The line a removal left, with its Undo. */
  readonly status: unknown;
  readonly add: { readonly label: string; readonly onAdd: () => void };
}

/**
 * The rules section: its title and what rules do, the rows, and Add Rule.
 *
 * @param model - What to draw
 * @param hold - The card's picture holder when the editor has one
 * @returns The section
 */
export function rulesSection(model: RulesModel, hold?: typeof holdPicture): TemplateResult {
  const strip = (action: StripAction, destructive = false) =>
    html`<button
      type="button"
      class="text-button with-icon${destructive ? ' destructive' : ''}"
      data-move=${action.move ?? nothing}
      ?disabled=${!action.enabled}
      @click=${action.onPress}
    >
      ${icon(destructive ? mdiDeleteOutline : action.move === 'up' ? mdiArrowUp : mdiArrowDown)}${
        action.label
      }
    </button>`;
  const slot = model.rows.some((row) => row.label !== undefined);
  return html`<div class="rules" data-rules>
    <h4 class="rules-title" tabindex="-1">${model.title}</h4>
    <p class="hint">${model.helper}</p>
    ${model.note === undefined ? nothing : html`<p class="hint rules-note">${model.note}</p>`}
    ${
      model.rows.length === 0
        ? nothing
        : html`<div class="cal-list button-list rule-list" role="list">
            ${repeat(
              model.rows,
              (row) => row.key,
              (row) => {
                const [up, down, remove] = row.actions;
                return html`<div
                  role="listitem"
                  class="button-row rule-row"
                  data-rule-key=${row.key}
                >
                  <div class="cal-row">
                    <button
                      type="button"
                      class="cal-body"
                      data-focus=${row.focusKey}
                      aria-expanded=${row.open ? 'true' : 'false'}
                      @click=${row.onToggle}
                    >
                      ${rowLabel(row.label, slot, hold)}
                      <span class="cal-text">
                        <span class="cal-title">${row.title}</span>
                        ${
                          row.summary === ''
                            ? nothing
                            : html`<span class="cal-summary">${row.summary}</span>`
                        }
                      </span>
                      ${icon(row.open ? mdiChevronUp : mdiChevronDown, 'nav-chevron')}
                    </button>
                  </div>
                  ${
                    row.open
                      ? html`<div class="button-body">
                          <div class="button-actions">
                            <div class="button-actions-safe">${strip(up)} ${strip(down)}</div>
                            ${strip(remove, true)}
                          </div>
                          ${row.body()}
                        </div>`
                      : nothing
                  }
                </div>`;
              },
            )}
          </div>`
    }
    ${model.status}
    <button
      type="button"
      class="text-button with-icon add-action add-rule"
      data-focus="add-rule"
      @click=${model.add.onAdd}
    >
      ${icon(mdiPlus)}${model.add.label}
    </button>
  </div>`;
}

/**
 * The offer under a calendar's entries on its profile's page: what they do, and Fold Into Rules.
 *
 * @param text - What the entries do and what folding them changes
 * @param label - The button's label
 * @param focusKey - The button's focus key
 * @param onFold - Folds them
 * @returns The line
 */
export function foldOffer(
  text: string,
  label: string,
  focusKey: string,
  onFold: () => void,
): TemplateResult {
  return html`<div class="fold-offer" data-fold-offer>
    <p class="hint">${text}</p>
    <button type="button" class="text-button" data-focus=${focusKey} @click=${onFold}>
      ${label}
    </button>
  </div>`;
}
