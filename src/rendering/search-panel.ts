/**
 * The search panel: a field to search the card's events with, and what it finds.
 *
 * It is the event popover's kind of panel (`popover-shell.ts`): opened through Home Assistant's
 * dialog manager (`show-dialog` with this element's tag), which gives it Back to close and puts
 * focus back on the magnifier that opened it, and drawn as a native modal `<dialog>` in the top
 * layer, hanging below the magnifier with its beak pointing up at it, or as a sheet from the
 * bottom of a narrow screen, in the popover's glass and palette. While its field has the focus it
 * keeps the field and the results above an on-screen keyboard, read as the shell reads it for the
 * event popover (`_keepInView`). The field is its first cell and the results are cells under it,
 * grouped by month: upcoming first, then a thin rule and the past, dimmed. What it finds comes
 * from the card (`SearchSource`), which loads a year back and a year ahead once the panel opens
 * and tells the panel as each calendar answers.
 *
 * The field is a combobox and the results its listbox, as the WAI-ARIA Authoring Practices
 * describe one: Down and Up move through the results while focus stays in the field, Enter
 * picks, Escape closes. Picking does what a result is for, paging the card to it, rather than
 * putting its words in the field: the combobox pattern allows a pick to perform such a default
 * action, as its own example of a messaging app accepting a recipient does. How many results a
 * term finds is announced once typing pauses, as Home Assistant's own search does. Every word it
 * shows is Home Assistant's own (`hass.localize`), so it needs no translation of its own; a to-do's
 * due, its group's heading and its "To-do" are the to-do file's words, which the card hands it.
 */

import { mdiClose, mdiMagnify } from '@mdi/js';
import { type PropertyValues, TemplateResult, css, html, nothing } from 'lit';
import { state } from 'lit/decorators.js';

import { drawAvatarRun } from './avatar';
import { SEARCH_PANEL_TAG } from './dialog-names';
import { FADE, fadeEdges } from './edge-fade';
import { syncIdentityStyles } from './identity-styles';
import { readViewport } from './pinch-zoom';
import { FULL_FEEDBACK, type PointerFeedback } from './pointer-feedback';
import * as Shell from './popover-shell';
import * as PrivateLock from './private-lock';
import type * as Model from '../interaction/popover-model';
import { isolateClockReadings } from '../utils/format';
import type * as Search from '../utils/search';

export { SEARCH_PANEL_TAG } from './dialog-names';

//-----------------------------------------------------------------------------
// TYPES
//-----------------------------------------------------------------------------

/** What the panel can ask of it while it is open. */
export interface SearchPanelHandle {
  /** What `find` answers, or how the load stands, changed. */
  changed(): void;
  /** Close, as for Escape: the card is about to be edited, hidden, resized or taken away. */
  close(): void;
}

/** What the search panel reads from the card, live, while it is open. */
export interface SearchSource {
  /**
   * What a term finds, in the order and groups the panel draws them.
   *
   * @param term - The term as typed
   */
  find(term: string): Search.SearchResults;
  /** Whether calendars of the year-wide load are still to answer. */
  readonly loading: boolean;
  /** The calendars that could not be loaded, as the card names them. */
  readonly failed: ReadonlyArray<string>;
  /**
   * Called as the panel opens, so the card can tell it about changes and close it.
   *
   * @param panel - The open panel
   * @returns What the panel calls once it has closed and focus has gone back
   */
  attach(panel: SearchPanelHandle): () => void;
  /**
   * Takes the card to a result and rings it there.
   *
   * @param id - The result's row (`SearchRow.id`)
   */
  pick(id: string): void;
}

/** What the card hands the search panel, through Home Assistant's `show-dialog`. */
export interface SearchPanelParams {
  /** The card that opens it (`utils/open-dialogs.ts`). */
  opener?: Element;
  source: SearchSource;
  /** The magnifier's press, which the panel hangs below. */
  anchor?: Model.PopoverAnchor;
  /** Which way it hangs from the magnifier: over the card, left of it unless right to left. */
  hang: 'left' | 'right';
  /** Whether it is drawn dark, as Home Assistant's dark mode chooses. */
  dark: boolean;
  /** Which answers to the pointer it draws, the card's (`hover_highlight`, `press_animation`). */
  feedback?: PointerFeedback;
  /** The card's language, which its results are written in. */
  language: string;
  /** How opaque a past event's row is, as the card draws past events. */
  pastOpacity: number;
  /** Called once the panel has closed, however it closed. Returns nothing. */
  closed?: () => undefined;
}

//-----------------------------------------------------------------------------
// CONSTANTS
//-----------------------------------------------------------------------------

/** The panel's width below the magnifier. */
const PANEL_WIDTH = 440;

/**
 * The room a few results need under the field. Where there is less below the magnifier and more
 * above it, as at the foot of a scrolled page, the panel opens above the magnifier instead.
 */
const MIN_ROOM = 240;

/**
 * The room under the magnifier that is enough to stay there: the field and about a result. With
 * less the panel moves up over the magnifier instead (`hangIn`).
 */
const MIN_STAND = 140;

/** How long typing has to pause before the count is announced, as in Home Assistant's search. */
const ANNOUNCE_AFTER_MS = 500;

//-----------------------------------------------------------------------------
// PLACING
//-----------------------------------------------------------------------------

/**
 * Where the panel hangs from the magnifier, decided as it opens (`hangFrom`): its place then,
 * and the room it keeps on its side of the magnifier (`hangIn`).
 */
export interface Hang {
  /**
   * Where it opened: below the magnifier, its beak pointing up at it; above it, its beak
   * pointing down, with the top a panel `keeps` tall would have, its foot at the magnifier; or at
   * the top of the screen with no magnifier to hang from.
   */
  opened: Shell.Placement;
  /** The room it opened with on its side of the magnifier, up to `MIN_ROOM`. */
  keeps: number;
}

/** Where the panel stands in the part of the screen in sight now (`hangIn`). */
export interface Hung {
  /** Its place; for a panel above the magnifier, `top` is its foot, which it grows up from. */
  place: Shell.Placement;
  /** The tallest it may grow. */
  maxHeight: number;
  /** For a panel above the magnifier, how far its foot stands above the foot of the screen. */
  bottom?: number;
}

/**
 * Hangs the panel below the magnifier, its beak pointing up at it, to grow down to the foot of
 * the part of the screen in sight, scrolling its results inside. Where there is too little room
 * below and more above, it opens above the magnifier and grows up from it instead, its foot held
 * there. Without a press to hang from, it stands centered at the top.
 *
 * @param anchor - The magnifier's press
 * @param hang - Which way it hangs from the magnifier
 * @param width - The screen's width
 * @param room - The part of the screen in sight
 * @returns Where it hangs
 */
export function hangFrom(
  anchor: Model.PopoverAnchor | undefined,
  hang: 'left' | 'right' | undefined,
  width: number,
  room: Shell.Room,
): Hang {
  const frame = Shell.frameOf(room, width);
  if (!anchor) {
    const { left } = Shell.placeAt(undefined, MIN_ROOM, frame, PANEL_WIDTH);
    const below = room.bottom - room.top - 2 * Shell.MARGIN;
    return { opened: { left, top: room.top + Shell.MARGIN }, keeps: kept(below) };
  }
  const rect = anchor.rect ?? { left: anchor.x, right: anchor.x, top: anchor.y, bottom: anchor.y };
  const { left, at } = Shell.hangBelow(rect, PANEL_WIDTH, frame.width, hang, frame.left);
  const below = room.bottom - rect.bottom - Shell.BELOW_GAP - Shell.MARGIN;
  const above = rect.top - Shell.BELOW_GAP - Shell.MARGIN - room.top;
  // On a page pinch-zoomed so far that neither side of the magnifier has room to stand on, it
  // stands free in what is in sight, without its beak, rather than cut its own field.
  if (room.left !== undefined && Math.max(below, above) < MIN_STAND) {
    const all = room.bottom - room.top - 2 * Shell.MARGIN;
    return { opened: { left, top: room.top + Shell.MARGIN }, keeps: kept(all) };
  }
  if (below < MIN_ROOM && above > below) {
    const keeps = kept(above);
    const foot = rect.top - Shell.BELOW_GAP;
    return { opened: { left, top: foot - keeps, arrow: { side: 'bottom', at } }, keeps };
  }
  return {
    opened: { left, top: rect.bottom + Shell.BELOW_GAP, arrow: { side: 'top', at } },
    keeps: kept(below),
  };
}

/**
 * The room a panel keeps on its side of the magnifier: what it opened with, up to `MIN_ROOM`.
 *
 * @param room - The room it opened with
 * @returns The room it keeps
 */
function kept(room: number): number {
  return Math.min(MIN_ROOM, Math.max(0, room));
}

/**
 * Where a hanging panel stands in the part of the screen in sight now: where it opened, reaching
 * to the foot of what is in sight below the magnifier, or to its top above it. A panel below the
 * magnifier stays under it, its results scrolling in what the keys leave, for as long as that is
 * `MIN_STAND` or more, so it never opens from the app's top bar instead. Where an on-screen
 * keyboard leaves less, or the panel is above the magnifier, it moves away from the magnifier as
 * far as it must to keep the room it opened with (`keepInView`), and no further, so where it
 * stands depends on what is in sight alone, not on how many results it lists.
 *
 * @param hung - Where it hangs (`hangFrom`)
 * @param room - The part of the screen in sight now
 * @param height - The screen's height
 * @returns Where it stands
 */
export function hangIn(hung: Hang, room: Shell.Room, height: number): Hung {
  const { opened, keeps } = hung;
  if (opened.arrow?.side === 'top') {
    const stays = room.bottom - Shell.MARGIN - opened.top;
    if (stays >= MIN_STAND && opened.top >= room.top + Shell.MARGIN) {
      return { place: opened, maxHeight: stays };
    }
  }
  const { left, top, arrow } = Shell.keepInView(opened, keeps, keeps, room);
  if (arrow?.side === 'bottom') {
    const foot = Math.min(top + keeps, room.bottom - Shell.MARGIN);
    return {
      place: { left, top: foot, arrow },
      maxHeight: Math.max(0, foot - room.top - Shell.MARGIN),
      bottom: height - foot,
    };
  }
  return { place: { left, top, arrow }, maxHeight: Math.max(0, room.bottom - Shell.MARGIN - top) };
}

/**
 * How far the result the keyboard is on stands outside the part of the list in sight.
 *
 * @param list - The results
 * @returns That in pixels, less than 0 above it and 0 in it, and its height; undefined without one
 */
function chosenIn(list: HTMLElement): { out: number; height: number } | undefined {
  const row = list.querySelector('[role="option"][aria-selected="true"]')?.getBoundingClientRect();
  if (!row) return undefined;
  const { top, bottom } = list.getBoundingClientRect();
  return {
    out: Math.min(0, row.top - top) || Math.max(0, row.bottom - bottom),
    height: row.height,
  };
}

/** Home Assistant's strings, and the English each falls back to for assistive technology alone. */
const T = {
  search: ['ui.common.search', 'Search'],
  close: ['ui.common.close', 'Close'],
  clear: ['ui.common.clear', 'Clear'],
  noMatch: ['ui.components.combo-box.no_match', 'No matching items found'],
  noResults: ['ui.components.combo-box.no_results', 'No results for {term}'],
  count: ['ui.components.combo-box.result_count', '{count} results for {term}'],
  failed: [
    'ui.components.calendar.event_retrieval_error',
    'Could not retrieve events for calendars',
  ],
} as const;

type StringKey = keyof typeof T;

//-----------------------------------------------------------------------------
// ELEMENT
//-----------------------------------------------------------------------------

/**
 * The search panel. Home Assistant's dialog manager creates it, hands it `hass`, calls
 * `showDialog` before attaching it; the shell it shares with
 * the event popover opens, places and closes it (`PopoverShell`).
 */
export class SearchPanel extends Shell.PopoverShell {
  @state() private _params?: SearchPanelParams;
  /** The term as typed. */
  @state() private _term = '';
  /** The result the keyboard is on (`SearchRow.id`), which Enter picks. */
  @state() private _active?: string;
  /** What the status region says: the count, once typing pauses. */
  @state() private _status = '';
  /** Where the panel hangs from the magnifier, decided as it opens (`hangFrom`). */
  private _hang?: Hang;
  /** For a panel above the magnifier, how far its foot stands above the foot of the screen. */
  @state() private _foot?: number;
  /** Bumped when the card says what it finds changed, so the results are read again. */
  @state() private _version = 0;

  private _detach?: () => void;
  private _announceTimer?: ReturnType<typeof setTimeout>;
  private _found?: { term: string; version: number; results: Search.SearchResults };
  /** Whether a result drawn last carries an avatar, which takes the profiles' stylesheet on. */
  private _drawsPeople = false;

  protected readonly _logName = 'Search';

  protected readonly _panelWidth = PANEL_WIDTH;

  /** A search nobody finished is no work anybody could lose. */
  protected override _holdsInput(): boolean {
    return false;
  }

  protected get _opener(): Element | undefined {
    return this._params?.opener;
  }

  protected get _anchor(): Model.PopoverAnchor | undefined {
    return this._params?.anchor;
  }

  protected get _feedback(): PointerFeedback {
    return this._params?.feedback ?? FULL_FEEDBACK;
  }

  protected override get _spokenLanguage(): string {
    return this._params?.language ?? '';
  }

  protected updated(changed: PropertyValues): void {
    // Before the shell draws every sheet with the card's answers to the pointer, so the profiles'
    // sheet is drawn with them too. A search that finds nobody's results adopts nothing.
    if (this.shadowRoot) {
      syncIdentityStyles(
        this.shadowRoot,
        this._drawsPeople,
        this._drawsPeople && this._params?.dark === true,
      );
    }
    super.updated(changed);
  }

  protected _clear(): void {
    clearTimeout(this._announceTimer);
    this._announceTimer = undefined;
    const detach = this._detach;
    this._detach = undefined;
    this._params = undefined;
    this._found = undefined;
    this._term = '';
    this._active = undefined;
    this._status = '';
    this._hang = undefined;
    this._foot = undefined;
    detach?.();
  }

  //---------------------------------------------------------------------------
  // HOME ASSISTANT'S DIALOG CONTRACT
  //---------------------------------------------------------------------------

  /**
   * Opens the panel, empty: nothing is remembered from one search to the next.
   *
   * Called before the element is attached, so the modal opens once it is (`updated`).
   *
   * @param params - What the card handed over
   */
  public showDialog(params: SearchPanelParams): void {
    // Opened again while still playing its way out: gone at once, so it opens afresh.
    if (this._closing) this._closeNow();
    this._detach?.();
    this._params = params;
    this._onClosed = params.closed;
    this._found = undefined;
    this._term = '';
    this._active = undefined;
    this._status = '';
    this._place = undefined;
    this._hang = undefined;
    this._foot = undefined;
    this._maxHeight = undefined;
    this._detach = params.source.attach({
      changed: () => this._changed(),
      close: () => this._close(),
    });
    this._opens();
  }

  /** Closes the panel, once, playing its way out. */
  private _close(): void {
    if (this._closing || !this._params) return;
    this._finish();
  }

  protected override _dismiss(): boolean {
    this._close();
    return true;
  }

  //---------------------------------------------------------------------------
  // PLACING
  //---------------------------------------------------------------------------

  /**
   * Hangs the panel from the magnifier (`hangFrom`), in the part of the screen in sight; on a
   * narrow screen the shell makes it a sheet from the bottom instead, as the event popover is,
   * which stands on an on-screen keyboard while the field has the focus.
   *
   * @param room - The part of the screen in sight
   * @param width - The screen's width
   */
  protected _placeBeside(room: Shell.Room, width: number): void {
    this._hang = hangFrom(this._anchorInLayout(), this._params?.hang, width, room);
    this._keepBeside(room);
  }

  /**
   * Keeps the hanging panel in sight as an on-screen keyboard comes and goes (`hangIn`), so the
   * field and its results stay above the keys while the field has the focus.
   *
   * @param room - The part of the screen in sight now
   */
  protected _keepBeside(room: Shell.Room): void {
    const hang = this._hang;
    if (!hang) return;
    const { place: hung, maxHeight, bottom } = hangIn(hang, room, readViewport().height);
    const place = Shell.keepAcross(hung, PANEL_WIDTH, room);
    if (!Shell.samePlace(place, this._place)) this._place = place;
    this._maxHeight = maxHeight;
    this._foot = bottom;
  }

  //---------------------------------------------------------------------------
  // FINDING
  //---------------------------------------------------------------------------

  /**
   * The card says what it finds changed: read the results again, and announce them anew. The result
   * the keyboard is on, where it was in view, is brought into view again wherever it moved to, since
   * Enter still picks it. Only the results scroll for it, never the page.
   */
  private _changed(): void {
    const list = this.renderRoot.querySelector<HTMLElement>('.results');
    const was = list && chosenIn(list);
    this._version += 1;
    if (list && was && Math.abs(was.out) < was.height) {
      void this.updateComplete.then(() => {
        const out = chosenIn(list)?.out;
        if (out) list.scrollTop += out + Math.sign(out) * FADE;
      });
    }
    if (this._term.trim()) this._scheduleAnnounce();
  }

  /** What the term finds now, read once per term and per change the card reports. */
  private get _results(): Search.SearchResults | undefined {
    const source = this._params?.source;
    if (!source) return undefined;
    const found = this._found;
    if (found && found.term === this._term && found.version === this._version) return found.results;
    const results = source.find(this._term);
    this._found = { term: this._term, version: this._version, results };
    return results;
  }

  /** The rows drawn, in the order the keyboard moves through them. */
  private _drawnRows(): Search.SearchRow[] {
    return (this._results?.groups ?? []).flatMap((group) => group.hits.map((hit) => hit.row));
  }

  private _onInput(ev: Event): void {
    this._term = (ev.target as HTMLInputElement).value;
    this._active = undefined;
    this._scheduleAnnounce();
  }

  /**
   * Empties the field, as its ✕ does, and keeps focus in it so the keyboard stays up and typing
   * goes on; Close is the button beside the field.
   */
  private _clearTerm(): void {
    this._term = '';
    this._active = undefined;
    this._scheduleAnnounce();
    this.renderRoot.querySelector<HTMLInputElement>('.field-input')?.focus();
  }

  /**
   * The field's keys: Down and Up move through the results while focus stays in the field, Enter
   * picks the one the keyboard is on, Escape closes. Not while an input method is composing.
   *
   * @param ev - A key in the field
   */
  private _onKeyDown(ev: KeyboardEvent): void {
    if (Shell.isComposing(ev)) return;
    const rows = this._drawnRows();
    const at = rows.findIndex((row) => row.id === this._active);
    switch (ev.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        ev.preventDefault();
        if (rows.length === 0) return;
        const step = ev.key === 'ArrowDown' ? 1 : -1;
        const next =
          at < 0 ? (step > 0 ? 0 : rows.length - 1) : (at + step + rows.length) % rows.length;
        this._active = rows[next].id;
        void this.updateComplete.then(() =>
          this.renderRoot
            .querySelector('[role="option"][aria-selected="true"]')
            ?.scrollIntoView?.({ block: 'nearest' }),
        );
        return;
      }
      case 'Enter':
        if (at >= 0) {
          ev.preventDefault();
          this._pick(rows[at].id);
        }
        return;
      case 'Escape':
        ev.preventDefault();
        this._close();
        return;
    }
  }

  /**
   * Closes the panel and takes the card to the result.
   *
   * @param id - The result's row
   */
  private _pick(id: string): void {
    const source = this._params?.source;
    if (!source || this._closing) return;
    this._close();
    source.pick(id);
  }

  //---------------------------------------------------------------------------
  // ANNOUNCING
  //---------------------------------------------------------------------------

  /**
   * Announces how many results the term finds once typing pauses, in Home Assistant's own words,
   * so the count never competes with each character typed. Focus stays in the field, so without
   * it a screen reader would hear nothing of the list changing.
   */
  private _scheduleAnnounce(): void {
    clearTimeout(this._announceTimer);
    this._announceTimer = setTimeout(() => {
      this._announceTimer = undefined;
      this._status = this._statusText();
    }, ANNOUNCE_AFTER_MS);
  }

  /**
   * What the status region says for the term typed: how many results it finds, every one and not
   * only those drawn, or that it finds none; nothing for no term. The term is quoted as Home
   * Assistant's own search quotes it.
   *
   * @returns The words
   */
  private _statusText(): string {
    const typed = this._term.trim();
    if (!typed) return '';
    const term = `‘${typed}’`;
    const total = this._results?.total ?? 0;
    if (total === 0) {
      return (
        this._localized(T.noResults[0], { term }) ??
        this._localized(T.noMatch[0]) ??
        T.noResults[1].replace('{term}', term)
      );
    }
    return (
      this._localized(T.count[0], { count: total, term }) ??
      `${total} ${total === 1 ? 'result' : 'results'} for ${term}`
    );
  }

  //---------------------------------------------------------------------------
  // WORDS
  //---------------------------------------------------------------------------

  /**
   * One of Home Assistant's strings, or undefined where it has none.
   *
   * @param key - The string's key
   * @param values - What it is filled with
   * @returns The words
   */
  private _localized(key: string, values?: Record<string, unknown>): string | undefined {
    const value = values ? this.hass?.localize?.(key, values) : this.hass?.localize?.(key);
    return value && value !== key ? value : undefined;
  }

  /**
   * One of Home Assistant's strings for assistive technology, in English where it has none.
   *
   * @param key - Which
   * @returns The words
   */
  private _named(key: StringKey): string {
    return this._localized(T[key][0]) ?? T[key][1];
  }

  //---------------------------------------------------------------------------
  // RENDERING
  //---------------------------------------------------------------------------

  protected render(): TemplateResult | typeof nothing {
    const params = this._params;
    if (!params) return html`<dialog></dialog>`;

    const place = this._place;
    const foot = this._foot;
    const dialogStyle =
      place && foot !== undefined
        ? `left:${place.left}px;top:auto;bottom:${foot}px;`
        : Shell.placedStyle(this._sheet, place, this._lift);
    const panelStyle = [
      `--past-opacity:${params.pastOpacity}`,
      this._maxHeight !== undefined ? `max-height:${this._maxHeight}px` : '',
      place?.arrow ? `transform-origin:${Shell.arrowPoint(place.arrow)}` : '',
    ]
      .filter((part) => part !== '')
      .join(';');
    const results = this._results;
    const searchWord = this._localized(T.search[0]);
    const rows = this._drawnRows();
    const active = rows.findIndex((row) => row.id === this._active);
    const term = this._term.trim();
    this._drawsPeople = rows.some((row) => row.people !== undefined);

    return html`
      <dialog
        class="${params.dark ? 'dark' : 'light'} ${this._sheet ? 'sheet' : 'popover'}${this._lifted ? ' lifted' : ''}"
        ?data-placed=${this._sheet || !!place}
        style=${dialogStyle}
        aria-label=${this._named('search')}
        @cancel=${this._onCancel}
        @pointerdown=${this._onPointerDown}
        @click=${this._onClick}
        @keydown=${this._keepKeys}
      >
        <div class="panel search" style=${panelStyle} ?inert=${this._closing}>
          ${Shell.renderGrabber(this._sheet)}
          <div class="field-row">
            <div class="cell field">
              <span class="field-mark" aria-hidden="true">
                ${
                  params.source.loading
                    ? html`<span class="field-wait">
                        ${this._renderMagnifier()}
                        <span class="field-ring"><span class="spinner"></span></span>
                      </span>`
                    : this._renderMagnifier()
                }
              </span>
              <input
                type="search"
                class="field-input"
                role="combobox"
                autofocus
                autocomplete="off"
                autocapitalize="off"
                spellcheck="false"
                enterkeyhint="search"
                aria-autocomplete="list"
                aria-controls="search-results"
                aria-expanded=${rows.length > 0 ? 'true' : 'false'}
                aria-activedescendant=${active >= 0 ? `search-option-${active}` : nothing}
                aria-label=${this._named('search')}
                placeholder=${searchWord ?? nothing}
                .value=${this._term}
                @input=${this._onInput}
                @keydown=${this._onKeyDown}
              />
              <button
                type="button"
                class="field-clear"
                aria-label=${this._named('clear')}
                ?disabled=${this._term === ''}
                @pointerdown=${(ev: Event) => ev.preventDefault()}
                @click=${() => this._clearTerm()}
              >
                <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
                  <path d=${mdiClose}></path>
                </svg>
              </button>
            </div>
            <button type="button" class="field-close" @click=${() => this._close()}>
              ${this._named('close')}
            </button>
          </div>
          <div class="visually-hidden" role="status">${this._status}</div>
          ${this._renderResults(results, rows, active)}
          ${
            term && results?.total === 0 && !params.source.loading
              ? this._renderNote(this._localized(T.noMatch[0]))
              : nothing
          }
          ${this._renderFailed(params.source.failed)}
        </div>
        ${Shell.renderBeak(place?.arrow)}
      </dialog>
    `;
  }

  /**
   * The field's magnifier. A template of its own, so the wait for a slow year (`render`) draws a
   * new one each time it begins, and the step that hides it starts again with it.
   *
   * @returns The icon
   */
  private _renderMagnifier(): TemplateResult {
    return html`<svg class="field-icon" viewBox="0 0 24 24" focusable="false">
      <path d=${mdiMagnify}></path>
    </svg>`;
  }

  /**
   * The results, grouped by month: upcoming first, then a thin rule and the past, dimmed. In the
   * card's language, which their dates and times are written in; Home Assistant's words around
   * them are in its own.
   *
   * @param results - What the term finds
   * @param rows - The rows drawn, in order
   * @param active - Where the keyboard is among them, or -1
   * @returns The listbox, there even when empty, since the field names it
   */
  private _renderResults(
    results: Search.SearchResults | undefined,
    rows: Search.SearchRow[],
    active: number,
  ): TemplateResult {
    const groups = results?.groups ?? [];
    const firstPast = groups.findIndex((group) => group.past);
    let drawn = 0;
    return html`<div
      class=${rows.length > 0 ? 'results' : 'results empty'}
      id="search-results"
      role="listbox"
      lang=${this._params?.language ?? nothing}
      aria-label=${this._named('search')}
      ${fadeEdges({ axis: 'y' })}
    >
      ${groups.map((group, at) => {
        const className = [
          'month',
          group.past ? 'past' : '',
          at === firstPast && firstPast > 0 ? 'past-start' : '',
        ]
          .filter((part) => part !== '')
          .join(' ');
        const first = drawn;
        drawn += group.hits.length;
        return html`<div class=${className} role="group" aria-labelledby="search-month-${at}">
          <div class="month-name" id="search-month-${at}" role="presentation">${group.label}</div>
          ${group.hits.map((hit, offset) =>
            this._renderHit(hit, first + offset, first + offset === active),
          )}
        </div>`;
      })}
    </div>`;
  }

  /**
   * One result: the calendar's color bar, the title, and a line with the day, the time and the
   * location, the term marked where it was found. Named for assistive technology by its title,
   * day, time and whose it is.
   *
   * @param hit - The result
   * @param index - Its place among the rows drawn
   * @param active - Whether the keyboard is on it
   * @returns The option
   */
  private _renderHit(hit: Search.SearchHit, index: number, active: boolean): TemplateResult {
    const row = hit.row;
    if (row.todo) return this._renderTodo(hit, row.todo, index, active);
    const name = nameOf([row.title, row.dayText, row.timeText, row.calendar]);
    return html`<div
      class="cell group result"
      id="search-option-${index}"
      role="option"
      aria-selected=${active ? 'true' : 'false'}
      aria-label=${name}
      style="--event-color:${row.color}"
      @click=${() => this._pick(row.id)}
    >
      <span class="bar"></span>
      <span class="lines">
        <span class="result-title"
          >${people(row)}${
            row.privateTitle
              ? html`${PrivateLock.renderInlineLock()}${marked(row.title, hit.title)}`
              : marked(row.title, hit.title)
          }</span
        >
        <span class="result-detail"
          >${row.dayText} ·
          ${isolateClockReadings(row.timeText, `${row.dayText} · `)}${
            row.location ? html` · ${marked(row.location, hit.location)}` : nothing
          }</span
        >
      </span>
    </div>`;
  }

  /**
   * One to-do found (backlog item 530): a ring in its list's color where an event draws its bar,
   * a dot in it once it is checked off, as the card's rings draw one; its title; and a line with
   * its due, in the error color while overdue, and its list. Named by its title, "To-do", its due,
   * its list and whose it is.
   *
   * @param hit - The result
   * @param todo - Its to-do's own
   * @param index - Its place among the rows drawn
   * @param active - Whether the keyboard is on it
   * @returns The option
   */
  private _renderTodo(
    hit: Search.SearchHit,
    todo: NonNullable<Search.SearchRow['todo']>,
    index: number,
    active: boolean,
  ): TemplateResult {
    const row = hit.row;
    const name = nameOf([row.title, todo.word, row.dayText, row.calendar]);
    return html`<div
      class="cell group result todo${todo.done ? ' done' : ''}${todo.overdue ? ' overdue' : ''}"
      id="search-option-${index}"
      role="option"
      aria-selected=${active ? 'true' : 'false'}
      aria-label=${name}
      style="--event-color:${row.color}"
      @click=${() => this._pick(row.id)}
    >
      <span class="bar"></span>
      <span class="lines">
        <span class="result-title">${people(row)}${marked(row.title, hit.title)}</span>
        <span class="result-detail"
          >${row.dayText ? html`<span class="due">${isolateClockReadings(row.dayText)}</span> · ` : nothing}${row.location}</span
        >
      </span>
    </div>`;
  }

  /**
   * A line under the results, in Home Assistant's words, or nothing where it has none.
   *
   * @param words - The words
   * @param error - Whether they report a failure
   * @returns The line
   */
  private _renderNote(words: string | undefined, error = false): TemplateResult | typeof nothing {
    return words ? html`<div class=${error ? 'note error' : 'note'}>${words}</div>` : nothing;
  }

  /**
   * The calendars whose year could not be loaded, named after Home Assistant's own words for it.
   *
   * @param failed - Their names
   * @returns The line, or nothing
   */
  private _renderFailed(failed: ReadonlyArray<string>): TemplateResult | typeof nothing {
    if (failed.length === 0) return nothing;
    const words = this._localized(T.failed[0]);
    return words ? this._renderNote(`${words}: ${failed.join(', ')}`, true) : nothing;
  }

  //---------------------------------------------------------------------------
  // INPUT
  //---------------------------------------------------------------------------

  /** Escape, wherever focus is in the panel, closes it. */
  private readonly _onCancel = (ev: Event): void => {
    ev.preventDefault();
    this._close();
  };

  /** Where a press begins: on the backdrop, it may close the panel (`_onClick`). */
  private readonly _onPointerDown = (ev: PointerEvent): void => {
    this._backdropDown = ev.target === this._dialog;
  };

  /** A press that starts and ends outside the panel closes it. */
  private readonly _onClick = (ev: MouseEvent): void => {
    if (this._isBackdropPress(ev)) this._close();
  };

  static styles = css`
    ${Shell.shellStyles}
    ${Shell.cellStyles}
    /* The words that tell results apart, a day and a month, and the field's prompt, step back in
       the shell's --dim-text, its icons in --dim. The dark glass is more opaque here than the
       shell's, so a bright page behind it does not lift it out of that. */
    .light {
      --mark: rgba(255, 204, 0, 0.45);
    }
    .dark {
      --mark: rgba(255, 214, 10, 0.24);
      --pop-bg: rgba(44, 44, 46, 0.94);
    }
    .panel.search {
      width: 440px;
      overflow: hidden;
      gap: 8px;
    }
    /* A sheet opens at its full height, so the field stands high on a phone's screen. Over the
       on-screen keyboard that typing into it raises, the sheet stands on the keys, no taller
       than the room they leave (the shell's inline max-height), so the field and the results
       stay above them. */
    .sheet .panel.search {
      width: 100%;
      height: 85vh;
    }
    /* The field and, beside it, Close: the field's own ✕ empties it, so a touch that corrects a
       query never takes the sheet away with it. */
    .field-row {
      flex: none;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .field {
      flex: 1 1 0;
      width: auto;
      display: flex;
      align-items: center;
      gap: 8px;
      padding: 6px 6px 6px 12px;
    }
    /* The popover's ring, the accent as ink, which holds 3:1 on the glass (backlog item 558). */
    .field:focus-within {
      box-shadow: 0 0 0 2px var(--accent-ink);
    }
    /* The magnifier, and in its place, once the year has been loading for a second, a spinner.
       A load that ends sooner, as most do, shows the magnifier alone: until then the search
       finds what the card holds, and nobody has waited long enough to need telling. A step at
       that second swaps them in one frame, with no timer, so a sooner load never paints the
       spinner. Each wait the panel draws gets its own magnifier and spinner, so a load that
       begins again after the panel drew the last one ending waits its own second, rather than
       keeping a step that already ran and leaving the field empty. A load whose end the panel
       never drew is one wait to the person waiting, and goes on. The spinner's step is on its
       wrapper, so stopping the spinner for reduced motion keeps it.
       The magnifier itself never turns: it is not round, and turning it read as a glitch
       rather than as waiting. */
    .field-mark,
    .field-wait {
      flex: none;
      display: grid;
      place-items: center;
      width: 20px;
      height: 20px;
    }
    .field-wait > * {
      grid-area: 1 / 1;
    }
    .field-icon {
      width: 20px;
      height: 20px;
      fill: var(--dim);
    }
    .field-wait > .field-icon {
      animation: field-wait-hide 0s linear 1s both;
    }
    .field-ring {
      display: flex;
      animation: field-wait-show 0s linear 1s both;
    }
    .field-ring .spinner {
      box-sizing: border-box;
      width: 16px;
      height: 16px;
    }
    @keyframes field-wait-hide {
      to {
        opacity: 0;
      }
    }
    @keyframes field-wait-show {
      from {
        opacity: 0;
      }
    }
    /* At least 16px, below which a phone zooms the page in as the field takes focus. */
    .field-input {
      flex: 1;
      min-width: 0;
      height: 32px;
      padding: 0;
      border: 0;
      background: transparent;
      color: var(--text);
      font: inherit;
      font-size: 16px;
      appearance: none;
    }
    .field-input:focus-visible {
      outline: none;
    }
    .field-input::-webkit-search-cancel-button,
    .field-input::-webkit-search-decoration {
      appearance: none;
    }
    .field-input::placeholder {
      color: var(--dim-text);
    }
    .field-clear {
      flex: none;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      padding: 0;
      border: 0;
      border-radius: 50%;
      background: var(--button);
      color: var(--text);
      cursor: pointer;
    }
    /* Drawn from the start, unseen and out of the Tab order while the field is empty, so the
       input keeps its width as the first character is typed. */
    .field-clear:disabled {
      visibility: hidden;
    }
    /* ✕ answers as the popover's buttons do, the accent's wash over its fill. */
    @media (hover: hover) {
      .field-clear:hover,
      .field-close:hover {
        background-image: linear-gradient(var(--hover-wash), var(--hover-wash));
      }
    }
    /* A press the accent's wash over its fill. */
    .field-clear:active,
    .field-close:active {
      background-image: linear-gradient(var(--press-wash), var(--press-wash));
    }
    .field-clear svg {
      width: 16px;
      height: 16px;
      fill: currentColor;
    }
    .field-close {
      flex: none;
      min-height: 32px;
      padding: 0 6px;
      border: 0;
      border-radius: 8px;
      background: none;
      color: var(--text);
      font: inherit;
      font-weight: 500;
      cursor: pointer;
    }
    @media (pointer: coarse) {
      .field-clear {
        width: 32px;
        height: 32px;
      }
      .field-close {
        min-width: 44px;
        min-height: 44px;
      }
    }
    .results {
      flex: 0 1 auto;
      min-height: 0;
      overflow-y: auto;
      overscroll-behavior: contain;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .results.empty {
      display: none;
    }
    .month {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    .month.past-start {
      margin-top: 4px;
      padding-top: 10px;
      border-top: 1px solid var(--pop-edge);
    }
    .month-name {
      padding: 2px 4px 0;
      font-size: 12px;
      font-weight: 600;
      color: var(--dim-text);
    }
    .result {
      padding: 8px 12px 8px 10px;
      cursor: pointer;
    }
    /* A result answers the pointer in its calendar's or its list's color, the color of its bar
       (backlog item 756): under a mouse its cell steps in that color rather than the text's, and a
       press washes in it, mixed with the text color as the card's washes are so a very light or
       a very dark one still shows. Without color-mix() the panel's own steps stand. */
    @supports (color: color-mix(in srgb, red, blue)) {
      .result {
        --result-ink: color-mix(in srgb, var(--event-color) 72%, var(--text));
        --cell-hover: color-mix(in srgb, var(--result-ink) 10%, var(--cell));
        --press-wash: color-mix(in srgb, var(--result-ink) 16%, transparent);
      }
      .dark .result {
        --cell-hover: color-mix(in srgb, var(--result-ink) 14%, var(--cell));
        --press-wash: color-mix(in srgb, var(--result-ink) 22%, transparent);
      }
    }
    .result[aria-selected='true'] {
      background: color-mix(in srgb, var(--accent) 18%, var(--cell));
    }
    /* Without color-mix() (Safari before 16.2) the tint above is invalid once its var() is
       substituted, which leaves the selected result with no background at all, and so less
       marked than its neighbors. It keeps the cell's own background there, ringed inside in
       the accent, which is what the arrow keys need to see. */
    @supports not (color: color-mix(in srgb, red, blue)) {
      .result[aria-selected='true'] {
        background: var(--cell);
        box-shadow: inset 0 0 0 2px var(--accent-ink);
      }
    }
    /* Pressed, a result answers as a button does, the wash over its own fill; after the selected
       one's fallback, whose background would otherwise take the wash away. */
    .result:active {
      background-image: linear-gradient(var(--press-wash), var(--press-wash));
    }
    /* A past result is dimmed by its stripe and an outline in place of its fill, never by its
       words, which keep the ink the day and the title are read in. */
    .past .result > .bar {
      opacity: var(--past-opacity, 0.6);
    }
    .past .result:not([aria-selected='true']) {
      background: transparent;
      box-shadow: inset 0 0 0 1px var(--pop-edge);
    }
    /* Under a real pointer only, as every cell's hover, so a tap's hover does not stay on a touch
       screen. */
    @media (hover: hover) {
      .past .result:not([aria-selected='true']):hover {
        background: var(--cell-hover);
      }
    }
    .past .result:not([aria-selected='true']):active {
      background-image: linear-gradient(var(--press-wash), var(--press-wash));
    }
    .lines {
      display: flex;
      flex-direction: column;
      min-width: 0;
      gap: 2px;
    }
    .result-title,
    .result-detail {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    .result-title {
      font-weight: 500;
      /* Who a result is for, ahead of its title (A43), at the size a to-do's faces take in a
         list (A24). */
      --ccp-avatar-size: 17px;
    }
    .private-lock {
      width: 1em;
      height: 1em;
      margin-inline-end: 4px;
      vertical-align: -0.125em;
      fill: currentColor;
    }
    .result-detail {
      font-size: 13px;
      color: var(--dim-text);
    }
    /* A to-do's ring where an event's bar is, as its rows draw it on the card. The ring's
       column is wider than the bar's, so the result starts further out and the ring stands
       closer to its words, which then line up with the events': 6 + 14 + 5 = 10 + 5 + 10. */
    .result.todo {
      grid-template-columns: 14px minmax(0, 1fr);
      column-gap: 5px;
      padding-inline-start: 6px;
    }
    .todo > .bar {
      position: relative;
      box-sizing: border-box;
      width: 14px;
      height: 14px;
      margin-top: 2px;
      border: 2px solid var(--event-color);
      border-radius: 50%;
      background: transparent;
    }
    .todo.done > .bar::after {
      content: '';
      position: absolute;
      inset: 0;
      margin: auto;
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: var(--event-color);
    }
    .todo.overdue .due {
      color: var(--danger);
    }
    /* The found words keep the full text ink, not the dimmed one of the line they sit in. */
    mark {
      border-radius: 3px;
      background: var(--mark);
      color: var(--text);
    }
    .note {
      padding: 2px 4px;
      font-size: 13px;
      color: var(--dim-text);
    }
    .note.error {
      color: var(--danger);
    }
  `;
}

/**
 * Who a result is for, ahead of its title as its row draws them (A43): one avatar, or several
 * overlapping, as a merged event's or a shared to-do's row stacks them. Decoration here: the
 * result's own name says whose it is ({@link nameOf}).
 *
 * @param row - The result
 * @returns The avatar or the stack, or nothing
 */
function people(row: Search.SearchRow): TemplateResult | typeof nothing {
  return row.people?.length
    ? drawAvatarRun(row.people, { className: 'row-avatar' }, true)
    : nothing;
}

/**
 * A result's accessible name: its parts that have words. The last says whose it is
 * (`SearchRow.calendar`).
 *
 * @param parts - Its title, day, time and calendar, as the result names them
 * @returns The name
 */
function nameOf(parts: string[]): string {
  return parts.filter((part) => part.trim() !== '').join(', ');
}

/**
 * Words with the part where the term was found marked.
 *
 * @param words - The words as drawn
 * @param range - Where the term was found, if it was
 * @returns The words, the found part in a `<mark>`
 */
function marked(words: string, range: Search.TextRange | undefined): TemplateResult | string {
  if (!range) return words;
  const [from, to] = range;
  return html`${words.slice(0, from)}<mark>${words.slice(from, to)}</mark>${words.slice(to)}`;
}

if (!customElements.get(SEARCH_PANEL_TAG)) {
  customElements.define(SEARCH_PANEL_TAG, SearchPanel);
}
