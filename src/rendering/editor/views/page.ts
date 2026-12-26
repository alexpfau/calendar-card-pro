/**
 * A section page's frame: its header with Back and the page's own `h2`, its headings with their
 * helper lines and cross-links, and Back again at its foot with the page's documentation. Templates only, as `overview.ts`.
 *
 * Every heading is the editor's own element, never a `constant` node inside a form: Home
 * Assistant does not expose those as headings to assistive technology (`spike/ha-probe.md` §3).
 */

import {
  mdiArrowRight,
  mdiChevronLeft,
  mdiChevronRight,
  mdiMagnify,
  mdiOpenInNew,
  mdiRestore,
} from '@mdi/js';
import { type TemplateResult, html, nothing } from 'lit';

import { icon } from './icon';
import type { Translate } from './overview';

/**
 * The page's header: Back, then its title as the `h2` that takes focus as the page opens, then its
 * actions as one group: Search Settings, Undo and Redo, and what else the page adds.
 *
 * @param title - The page's title
 * @param t - The editor's strings
 * @param onBack - Back was pressed
 * @param actions - What the header holds at its end
 * @param sub - The line under the title, where it is not "Settings": a calendar entry's id
 * @param back - Back's name, where it is not "Back"
 * @returns The header
 */
export function pageHead(
  title: string,
  t: Translate,
  onBack: () => void,
  actions?: unknown,
  sub?: string,
  back?: string,
): TemplateResult {
  const backName = back ?? t('nav.back');
  // Named with what the line under it says, "Days, Grid", so moving by heading tells the same
  // topic in two layouts apart; the line itself is then not read twice.
  const named = sub === undefined ? nothing : `${title}, ${sub}`;
  return html`<div class="page-head">
    <button
      type="button"
      class="icon-button"
      data-focus="back-top"
      aria-label=${backName}
      title=${backName}
      @click=${onBack}
    >
      ${icon(mdiChevronLeft)}
    </button>
    <div class="page-titles">
      <h2 class="page-title" tabindex="-1" aria-label=${named}>${title}</h2>
      <span class="page-sub" aria-hidden=${sub === undefined ? nothing : 'true'}
        >${sub ?? t('overview.settings')}</span
      >
    </div>
    ${actions === undefined ? nothing : html`<div class="head-actions">${actions}</div>`}
  </div>`;
}

/**
 * Search Settings in a page's header, first of its actions: it takes the editor to the overview's
 * search field, and Back there returns to the page and to it.
 *
 * @param name - Its name, "Search Settings"
 * @param onPress - It was pressed
 * @returns The button
 */
export function searchButton(name: string, onPress: () => void): TemplateResult {
  return html`<button
    type="button"
    class="icon-button head-search"
    data-focus="search-open"
    aria-label=${name}
    title=${name}
    @click=${onPress}
  >
    ${icon(mdiMagnify)}
  </button>`;
}

/**
 * Back on the overview after Search Settings left a page for it: "Back to Event Appearance".
 *
 * @param label - Its words
 * @param onBack - It was pressed
 * @returns The button
 */
export function backToPage(label: string, onBack: () => void): TemplateResult {
  return html`<button
    type="button"
    class="text-button return"
    data-focus="search-back"
    @click=${onBack}
  >
    ${icon(mdiChevronLeft)} ${label}
  </button>`;
}

/**
 * Back at the page's foot, and the page's documentation beside it.
 *
 * @param t - The editor's strings
 * @param onBack - Back was pressed
 * @param docs - The page's documentation, an absolute address on the site
 * @returns The button and the link, under a rule
 */
export function footBack(t: Translate, onBack: () => void, docs?: string): TemplateResult {
  return html`<div class="page-foot">
    <button type="button" class="text-button" data-focus="back-foot" @click=${onBack}>
      ${icon(mdiChevronLeft)} ${t('nav.back')}
    </button>
    ${
      docs
        ? html`<a class="docs-link" href=${docs} target="_blank" rel="noopener noreferrer"
            >${icon(mdiOpenInNew)} ${t('nav.docs')}</a
          >`
        : nothing
    }
  </div>`;
}

/**
 * Reset This Page, over the foot's rule: a press of its own line, since it takes more than one setting.
 *
 * @param label - "Reset This Page (3 Settings)"
 * @param onReset - It was pressed
 * @returns The button
 */
export function resetPage(label: string, onReset: () => void): TemplateResult {
  return html`<div class="page-reset">
    <button type="button" class="text-button" data-focus="reset-page" @click=${onReset}>
      ${icon(mdiRestore)} ${label}
    </button>
  </div>`;
}

/**
 * A line in the page's own voice: the note a page opens with, or the line saying it applies to
 * the whole card.
 *
 * @param text - The line
 * @returns The line
 */
export function pageLine(text: string): TemplateResult {
  return html`<p class="page-line"><span>${text}</span></p>`;
}

/** A link to a heading on another page. */
export interface CrossLink {
  /** The question it answers: "Dates of past days:". */
  readonly text: string;
  /** Where it goes: "Day Header › Past Days". */
  readonly label: string;
  /** Its accessible name where the label says something else: "Open Day. Opens Taps & Refresh". */
  readonly name?: string;
  readonly key: string;
  readonly onOpen: () => void;
}

/** One heading of a page and what it holds. */
export interface HeadingBlock {
  /** Absent only for a group that is not a page's heading. */
  readonly title?: string;
  /** The heading's `data-heading` key, which a cross-link scrolls to. */
  readonly key?: string;
  readonly helper?: string;
  readonly crossLink?: CrossLink;
  /** A family's ✕ beside its title: Remove Compact Mode and Reset It. */
  readonly action?: unknown;
  /**
   * A heading with nothing to edit until a part is turned on or an entity chosen: the word
   * beside its title, Off or No Entity, and the buttons that change that.
   */
  readonly off?: { readonly state: string; readonly actions: unknown };
  readonly body: unknown;
}

/**
 * One heading of a page, its helper line and cross-link, and the fields under it.
 *
 * @param block - What it shows
 * @returns The group
 */
export function headingBlock(block: HeadingBlock): TemplateResult {
  const link = block.crossLink;
  const title = block.title ? html`<h3 class="heading" tabindex="-1">${block.title}</h3>` : nothing;
  return html`<section
    class="page-group${block.off ? ' off-group' : ''}"
    data-heading=${block.key ?? ''}
  >
    ${
      block.off
        ? html`<div class="heading-row">
            ${title}<span class="heading-state">${block.off.state}</span>${block.off.actions}
          </div>`
        : title
    }
    ${block.action ? html`<div class="heading-action">${block.action}</div>` : nothing}
    ${block.helper ? html`<p class="hint">${block.helper}</p>` : nothing}
    ${link ? crossLinkLine(link) : nothing} ${block.body}
  </section>`;
}

/**
 * A line leading to another page: an arrow, the question it answers, and the link.
 *
 * @param link - What it shows
 * @returns The line
 */
export function crossLinkLine(link: CrossLink): TemplateResult {
  return html`<p class="page-line">
    ${icon(mdiArrowRight)}<span
      >${link.text}
      <button
        type="button"
        class="link"
        data-focus=${link.key}
        aria-label=${link.name ?? nothing}
        @click=${link.onOpen}
      >
        ${link.label}
      </button></span
    >
  </p>`;
}

/** One link of a topic page's "Also for" line. */
export interface AlsoLink {
  readonly label: string;
  /** Its accessible name where the label alone says too little: "Days To Show in Grid". */
  readonly name?: string;
  /** `data-focus` key, so Back returns focus to it. */
  readonly key: string;
  readonly onOpen: () => void;
}

/**
 * A topic page's line under its head: "Also for: List · Columns · Month · Layout Defaults", each a
 * link to the same topic in that layout.
 *
 * @param lead - "Also for:"
 * @param links - The other layouts
 * @returns The line
 */
export function alsoFor(lead: string, links: ReadonlyArray<AlsoLink>): TemplateResult {
  return html`<p class="page-line also-for">
    <span
      >${lead}
      ${links.map(
        (link, at) =>
          html`${at > 0 ? html`<span aria-hidden="true"> · </span>` : nothing}<button
              type="button"
              class="link"
              data-focus=${link.key}
              @click=${link.onOpen}
            >
              ${link.label}
            </button>`,
      )}</span
    >
  </p>`;
}

/**
 * A line after a whole-card setting linking to the layouts that hold the setting it goes with,
 * drawn as a cross-link is: "Days to show, per layout: List · Grid", each layout's name a link.
 *
 * @param lead - "Days to show, per layout:"
 * @param links - The layouts
 * @returns The line
 */
export function layoutLinks(lead: string, links: ReadonlyArray<AlsoLink>): TemplateResult {
  return html`<p class="page-line layout-links">
    ${icon(mdiArrowRight)}<span
      >${lead}
      ${links.map(
        (link, at) =>
          html`${at > 0 ? html`<span aria-hidden="true"> · </span>` : nothing}<button
              type="button"
              class="link"
              data-focus=${link.key}
              aria-label=${link.name ?? nothing}
              @click=${link.onOpen}
            >
              ${link.label}
            </button>`,
      )}</span
    >
  </p>`;
}

/**
 * The row at a topic page's foot that walks on: "Continue with Grid · Days".
 *
 * @param lead - "Continue with"
 * @param title - Where it goes: "Grid · Days"
 * @param onOpen - It was activated
 * @returns The row
 */
export function continueRow(lead: string, title: string, onOpen: () => void): TemplateResult {
  return html`<button
    type="button"
    class="nav-row continue-row"
    data-focus="continue"
    @click=${onOpen}
  >
    <span class="nav-text">
      <span class="nav-summary">${lead}</span>
      <span class="nav-title">${title}</span>
    </span>
    ${icon(mdiChevronRight, 'nav-chevron')}
  </button>`;
}
