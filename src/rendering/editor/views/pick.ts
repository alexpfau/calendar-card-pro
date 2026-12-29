/**
 * Pick From Preview in the preview itself: finding the card Home Assistant's dialog shows beside
 * the editor, swallowing its gestures while a pick is on, and outlining the part under the pointer.
 *
 * Nothing here names a Home Assistant element. The card is found by its own tag, `preview` set, in
 * the shadow root that holds the editor's own host, which is Home Assistant's card dialog: its
 * preview sits there beside the editor, the card a light child of what wraps it on a masonry
 * dashboard, and one shadow root further down on a sections dashboard, where the preview is a
 * section holding the card. So the search looks two shadow roots up from the editor at most, and
 * one down from each; a dashboard's own cards, which also run in preview while it is edited, sit
 * far deeper and are never reached. In a stack's editor, whose preview shows every card of the
 * stack, the card is paired rather than found: `findEditedCard`, which everything drawn on the
 * preview goes through. Where no card is certain, the editor draws no Pick From Preview button.
 *
 * Home Assistant rebuilds the preview's card element on every change in preview mode, so the
 * picker never holds on to one: the editor hands it the replacement as it is found
 * (`scope-preview.ts`).
 */

import { mdiCursorDefaultClickOutline } from '@mdi/js';
import { type TemplateResult, css, html } from 'lit';

import { icon } from './icon';
import type * as Types from '../../../config/types';
import { OLD_BLOCKS, type Place } from '../../../config/v8/layouts';
import type { Mode } from '../../../config/v8/types';
import * as ViewConfig from '../../../config/view';
import { VIEWS } from '../../../config/views';
import { isConfigBlock } from '../../../utils/helpers';
import type { YearSourced } from '../../../year/looks';
import { PICK_ORDER, type PickTarget } from '../pick';
import { equalConfigs } from '../value';

/** The card's own tag, which the build renames with the card (`rollup.config.mjs`). */
export const CARD_TAG = 'calendar-card-pro-dev';

/** How many shadow roots up from the editor the preview is looked for. */
const LEVELS = 2;

/** The gestures a pick swallows before the card sees them. */
const SWALLOWED = [
  'pointerdown',
  'pointerup',
  'mousedown',
  'mouseup',
  'touchstart',
  'touchend',
  'dblclick',
  'contextmenu',
  'keydown',
] as const;

/** Of those, the ones whose default is prevented too; never a touch, so the preview still scrolls. */
const PREVENTED: ReadonlySet<string> = new Set(['mousedown', 'dblclick', 'contextmenu']);

/**
 * The outline's look, inside the card's shadow root while a pick is on. Written as `css` so the
 * build collapses it as it does the editor's own stylesheet.
 */
const STYLE = css`
  * {
    cursor: pointer !important;
  }
  .ccp-pick-layer {
    position: absolute;
    left: 0;
    top: 0;
    width: 0;
    height: 0;
    pointer-events: none;
    z-index: 10;
  }
  .ccp-pick-box {
    position: absolute;
    box-sizing: border-box;
    border-radius: 6px;
    border: 2px solid var(--primary-color, #03a9f4);
  }
  .ccp-pick-label {
    position: absolute;
    box-sizing: border-box;
    padding: 1px 6px;
    border-radius: 4px;
    background: var(--primary-color, #03a9f4);
    color: var(--text-primary-color, #fff);
    font: 500 11px/16px var(--ha-font-family-body, inherit);
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
`.cssText;

/**
 * The card in Home Assistant's dialog preview, where it is found.
 *
 * @param from - The editor
 * @param tag - The card's tag
 * @returns The card, or `undefined`
 */
export function findPreviewCard(from: Element, tag = CARD_TAG): HTMLElement | undefined {
  let node: Node = from;
  for (let level = 0; level < LEVELS; level++) {
    const root = node.getRootNode();
    // Never the document: a dashboard's own cards are not the preview.
    if (!(root instanceof ShadowRoot)) return undefined;
    const card = previewIn(root, tag, node);
    if (card) return card;
    node = root.host;
  }
  return undefined;
}

/**
 * A card in preview in a shadow root, or one shadow root below it.
 *
 * @param root - Where to look
 * @param tag - The card's tag
 * @param skip - The editor's own side, which holds no preview
 * @param down - How many more shadow roots to look into
 * @returns The card, or `undefined`
 */
function previewIn(root: ShadowRoot, tag: string, skip: Node, down = 1): HTMLElement | undefined {
  for (const card of root.querySelectorAll<HTMLElement & { preview?: boolean }>(tag)) {
    if (card.preview === true && card.shadowRoot) return card;
  }
  if (down === 0) return undefined;
  for (const each of root.querySelectorAll('*')) {
    if (each === skip || !each.shadowRoot) continue;
    const card = previewIn(each.shadowRoot, tag, skip, down - 1);
    if (card) return card;
  }
  return undefined;
}

/** Where the preview's card is. */
export interface PreviewPlace {
  /** The card, where it is found for certain. */
  readonly card?: HTMLElement;
  /** The shadow roots to watch for the next one, as Home Assistant builds cards anew. */
  readonly roots: ReadonlyArray<ShadowRoot>;
}

/** An element as this file reads it, a card of ours and an editor of Home Assistant's alike. */
type Peer = HTMLElement & {
  preview?: boolean;
  editMode?: boolean;
  given?: { readonly config: unknown };
  value?: unknown;
  _selectedCard?: unknown;
};

type Raw = Readonly<Record<string, unknown>>;

/**
 * The card found beside the editor, and the shadow roots it sits in up to the one it shares with
 * the editor, Home Assistant's dialog; the document is never one of them.
 *
 * @param from - The editor
 * @param card - The card, where one is found
 * @returns The place
 */
export function placeOf(from: Element, card: HTMLElement | undefined): PreviewPlace {
  const shared = new Set(rootsOf(from));
  const roots: ShadowRoot[] = [];
  for (const root of card === undefined ? [] : rootsOf(card)) {
    roots.push(root);
    if (shared.has(root)) break;
  }
  return { card, roots };
}

/**
 * The shadow roots an element sits in, its own first.
 *
 * @param element - The element
 * @returns The roots
 */
function rootsOf(element: Element): ShadowRoot[] {
  const roots: ShadowRoot[] = [];
  let root = element.getRootNode();
  while (root instanceof ShadowRoot) {
    roots.push(root);
    root = root.host.getRootNode();
  }
  return roots;
}

/**
 * The card in the dialog's preview that is the one being edited, a stack's child included.
 *
 * 🚨 Told by the object it was configured with, never by its title or its place in the preview. The
 * dialog configures its preview with the very object its outermost editor holds as `value`, and a
 * stack hands each card its own part of it (`hui-stack-card` › `setConfig`), from 2023.12 on. So
 * the card is the one whose `given` is this card's part of that object. Which part is this
 * card's is followed up the editors that hold this one (`placeIn`), each of which shows its card in
 * `value`; what this editor itself was given says nothing, as card-mod hands every editor a copy,
 * without its own key.
 *
 * In any other case there is no card, and nothing is drawn. One object standing in two places, as
 * a YAML anchor makes one, could be either card. And a drawn card that is only equal says nothing
 * of its place, not even as the only one: the preview may still draw a sibling as it was before
 * the change that is about to rebuild it.
 *
 * The dialog is the shadow root holding that outermost editor. Nothing further up is searched: the
 * dashboard's own card behind the dialog was configured with the very same object.
 *
 * @param from - The editor
 * @param tag - The card's tag
 * @returns The card, where it is certain, and what to watch
 */
export function findEditedCard(from: Element, tag = CARD_TAG): PreviewPlace {
  // The outermost editor so far, what it holds, and where this card stands in that.
  let outermost: Peer | undefined;
  let held: Raw | undefined;
  let place: ReadonlyArray<string> = [];
  let selected: unknown;
  for (const host of rootsOf(from).map((root) => root.host as Peer)) {
    if (!isPlain(host.value)) {
      selected ??= host._selectedCard;
      continue;
    }
    if (held !== undefined) {
      const above = placeIn(host.value, held, selected);
      if (above === undefined) return { roots: [] };
      place = [...above, ...place];
    }
    outermost = host;
    held = host.value;
    selected = undefined;
  }
  // A container's editor may hold this one with no editor of Home Assistant's around it.
  if (held !== undefined && place.length === 0 && held.type !== `custom:${tag}`)
    return { roots: [] };
  if (place.length === 0) {
    const card = findPreviewCard(from, tag);
    if (card !== undefined) return placeOf(from, card);
  }
  const dialog = outermost?.getRootNode();
  if (held === undefined || !(dialog instanceof ShadowRoot)) return { roots: [] };

  const roots: ShadowRoot[] = [];
  const drawn: Peer[] = [];
  const search = (root: ShadowRoot): void => {
    roots.push(root);
    for (const each of root.querySelectorAll<Peer>('*')) {
      if (each === outermost || each.shadowRoot === null) continue;
      if (each.localName !== tag) search(each.shadowRoot);
      // `editMode` alone is how Home Assistant marked a preview before mid-2024.
      else if (each.preview === true || each.editMode === true) drawn.push(each);
    }
  };
  search(dialog);

  const mine = partAt(held, place);
  const [card, another] = drawn.filter((each) => each.given?.config === mine);
  const certain = another === undefined && placesOf(held, (each) => each === mine).length === 1;
  return { card: certain ? card : undefined, roots };
}

/**
 * Where a configuration holds the card, or the stack, that the editor below it shows.
 *
 * Told by the slot that editor stands for. A stack's editor names the tab it shows, `_selectedCard`,
 * by which it also writes the card back, so an Apply lands there too, and a container of one card,
 * as a conditional card is, has one slot. That slot has to hold the very object the editor below
 * holds, or, where that object stands nowhere, as with a copy, an equal one: a slot that
 * contradicts the object tells nothing. Any other container says nothing of its slots, so there
 * only the object will do.
 *
 * @param config - The configuration that holds the card
 * @param card - The card, as the editor below holds it
 * @param selected - The tab the editor between the two shows, where it says
 * @returns The keys that lead to it, or `undefined` where it is not certain
 */
function placeIn(config: Raw, card: Raw, selected: unknown): ReadonlyArray<string> | undefined {
  const slots = Object.entries(config).flatMap(([key, each]) =>
    placesOf(each, (part) => isPlain(part) && typeof part.type === 'string').map((place) => [
      key,
      ...place,
    ]),
  );
  const own = slots.filter((slot) => partAt(config, slot) === card);
  const slot =
    typeof selected === 'number' && Array.isArray(config.cards)
      ? ['cards', `${selected}`]
      : (slots.length === 1 ? slots : own.length === 1 ? own : [])[0];
  if (slot === undefined) return undefined;
  const part = partAt(config, slot);
  const holds = own.length > 0 ? part === card : isPlain(part) && equalConfigs(part, card);
  return holds ? slot : undefined;
}

/**
 * What stands at a place in a configuration.
 *
 * @param config - The configuration
 * @param place - The keys that lead there
 * @returns The part
 */
function partAt(config: Raw, place: ReadonlyArray<string>): unknown {
  return place.reduce<unknown>((each, key) => (each as Raw)[key], config);
}

/**
 * Whether a value is a plain object, as a configuration is; an editor may keep anything else under
 * `value`.
 *
 * @param value - The value
 * @returns True for one
 */
function isPlain(value: unknown): value is Raw {
  return (
    value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype
  );
}

/**
 * Every place in a configuration that holds what is looked for, as often as it stands there.
 *
 * @param value - The configuration, or a part of it
 * @param wanted - What is looked for
 * @returns The keys that lead to each place
 */
function placesOf(value: unknown, wanted: (each: unknown) => boolean): string[][] {
  if (wanted(value)) return [[]];
  return Array.isArray(value) || isPlain(value)
    ? Object.entries(value).flatMap(([key, each]) =>
        placesOf(each, wanted).map((place) => [key, ...place]),
      )
    : [];
}

/** A part found under the pointer. */
export interface PickedPart {
  readonly target: PickTarget;
  /** The element that matched, which the outline follows. */
  readonly element: Element;
}

/**
 * The part an event's path reaches first, innermost out. A face on a legend chip or a menu row is
 * that chip or row, which the outline follows and whose profile or list the pick reads.
 *
 * @param path - `composedPath()`
 * @param card - The card, where the search stops
 * @returns The part, or `undefined` outside the card's parts
 */
export function partOn(path: ReadonlyArray<EventTarget>, card?: Element): PickedPart | undefined {
  for (const each of path) {
    if (each === card) return undefined;
    if (!(each instanceof Element)) continue;
    for (const [selector, target] of PICK_ORDER) {
      if (!each.matches(selector)) continue;
      const element =
        'calendar' in target || 'profile' in target || 'todoList' in target
          ? (each.closest('.legend-chip, .legend-menu-row') ?? each)
          : each;
      return { target, element };
    }
  }
  return undefined;
}

/**
 * The to-do list a picked part belongs to, as `todos.js` names it: a row by its key
 * (`uid\n<list>\n<uid>`), a sidebar block by `list:<list>`, a board card or a list's completed
 * or folded group by `board:`, `completed:` or `fold:` and the list, a row under My Lists by
 * `list:<list>` where the rail is, and a list's row in a profile's split in Calendar Filter's menu,
 * which the legend marks as a list's by the list's id. A chip names its profile instead
 * (`profileOf`).
 *
 * @param element - The part
 * @returns The list's entity, or `undefined`
 */
export function todoListOf(element: Element): string | undefined {
  const row = element.closest<HTMLElement>('[data-key]')?.dataset.key?.split('\n');
  if (row !== undefined && row.length === 3 && row[1] !== '') return row[1];
  const block = element.closest<HTMLElement>('[data-block-key^="list:"]')?.dataset.blockKey;
  if (block !== undefined) return block.slice('list:'.length);
  const group = element.closest<HTMLElement>('[data-group]')?.dataset.group;
  const match = group === undefined ? null : /^(?:board|completed|fold):(.+)$/.exec(group);
  if (match) return match[1];
  const at = element.closest<HTMLElement>('[data-at^="list:"]')?.dataset.at;
  if (at !== undefined) return at.slice('list:'.length);
  return element.closest<HTMLElement>('.todo-list[data-calendar]')?.dataset.calendar;
}

/**
 * The profile a picked part names, as the card names it: a chip or a row of Calendar Filter by
 * its `data-calendar`, a lane by its `data-lane`, a sidebar block by its `data-block-key`, each
 * `profile:<id>`.
 *
 * @param element - The part
 * @returns The profile's id, or `undefined`
 */
export function profileOf(element: Element): string | undefined {
  const named =
    element.closest<HTMLElement>('[data-calendar^="profile:"]')?.dataset.calendar ??
    element.closest<HTMLElement>('[data-person^="profile:"]')?.dataset.person ??
    element.closest<HTMLElement>('[data-lane^="profile:"]')?.dataset.lane ??
    element.closest<HTMLElement>('[data-block-key^="profile:"]')?.dataset.blockKey;
  return named?.slice('profile:'.length);
}

/** What the picker asks of the editor. */
export interface PickerHooks {
  /** The words on the outline: "Events › Location · Click to Edit". */
  label(part: PickedPart, touch: boolean): string;
  /** A part was picked. */
  pick(part: PickedPart): void;
  /** Escape in the preview. */
  cancel(): void;
}

/**
 * The calendar an event is from that a part of Year draws, which Year says on the part or on one
 * around it (`year/looks.ts` › `YearSourced`).
 *
 * @param element - The part, in the card
 * @returns The calendar, or undefined for a part that stands for no single event
 */
export function sourceOf(element: Element): string | undefined {
  for (let each: Element | null = element; each; each = each.parentElement) {
    const { calendarCardSource } = each as YearSourced;
    if (calendarCardSource !== undefined) return calendarCardSource;
  }
  return undefined;
}

/**
 * The layout a part's card draws at the moment, which its width may have chosen.
 *
 * @param element - The part, in the card
 * @returns The layout, or undefined where the card doesn't say, or draws one no page edits
 */
export function drawnView(element: Element): Types.BlockView | undefined {
  const root = element.getRootNode();
  const card = root instanceof ShadowRoot ? (root.host as { effectiveView?: unknown }) : undefined;
  return VIEWS.find((view) => view === card?.effectiveView);
}

/** The mode a card draws, and the one asked of it where that gave way to a small month. */
export interface DrawnMode {
  readonly place: Place;
  readonly asked: Mode;
}

/** What Year draws each of its modes in, Dates with nothing to list in the second of its two. */
const YEAR_ROOTS: ReadonlyArray<readonly [Mode, string]> = [
  ['planner', '.year-planner'],
  ['month_columns', '.year-columns'],
  ['dates', '.year-list, .year-size'],
];

/** A day of Day Cards, and one of Grid that is not opened by itself, which has its date in the heading. */
const DAYS_DRAWN = '.day-column, .grid-day-header:not(.grid-day-undated)';

/**
 * The mode a part's card draws at the moment, which its mode button, its width or a count of one day
 * may have chosen: the configuration it draws from says (`config/v8/runtime.ts` › `viewBlock`; a Day
 * with Several Days beside it holds its count and shows one of them, `config/v8/shown.ts`), and a
 * month too narrow for its mode is the Day List's.
 *
 * @param element - The part, in the card
 * @returns The mode, or undefined where the card doesn't say, or draws a layout no page edits
 */
export function drawnMode(element: Element): DrawnMode | undefined {
  const root = element.getRootNode() as ShadowRoot;
  const ofYear = YEAR_ROOTS.find(([, selector]) => element.closest(selector) !== null);
  if (ofYear !== undefined) {
    return { place: { layout: 'year', mode: ofYear[0] }, asked: ofYear[0] };
  }
  const view = drawnView(element);
  if (view === undefined) return undefined;
  const { config } = root.host as {
    config?: Readonly<Record<string, unknown>> & Pick<Types.Config, '_shown'>;
  };
  const { key, place } = OLD_BLOCKS[view];
  const block = isConfigBlock(config?.[key]) ? config[key] : {};
  const asked: Mode =
    view === 'list' && (block.mode === 'summary' || block.mode === 'column_list')
      ? block.mode
      : view === 'grid' && (config?._shown?.atMost?.grid ?? block.days_to_show) === 1
        ? 'day'
        : view === 'month' && block.start === 'week'
          ? 'weeks'
          : view === 'month' && block.start === 'day_list'
            ? 'day_list'
            : place.mode;
  const isSmall = root.querySelector('.month-container.month-narrow') !== null;
  return { place: { layout: place.layout, mode: isSmall ? 'day_list' : asked }, asked };
}

/** What the preview's card shows once it has settled, read off the card itself. */
export interface PreviewReading {
  /** How wide the card is. */
  readonly widthPx: number;
  /** The mode it draws, where it draws one a page edits. */
  readonly place?: Place;
  /**
   * Of Day Cards and Grid, the days drawn, those it scrolls sideways to among them, and the days asked
   * for. Unset where a day may be missing for another reason than the width.
   */
  readonly days?: { readonly count: number; readonly total: number };
  /** The rows of a section the card has by itself and holds, where it stands in one. */
  readonly rows?: number;
}

/**
 * Reads what the preview's card shows. A card keeps its days a little past the width it would first
 * draw them at, so only the card knows how many there are.
 *
 * @param card - The card
 * @returns What it shows, or nothing of a card off the page or not laid out
 */
export function readPreview(card: HTMLElement): PreviewReading | undefined {
  const widthPx = card.offsetWidth;
  if (!card.isConnected || widthPx === 0) return undefined;
  const root = card.shadowRoot;
  const part =
    root?.querySelector(YEAR_ROOTS.map(([, selector]) => selector).join()) ??
    root?.querySelector(DAYS_DRAWN);
  const inside = part ?? root?.firstElementChild;
  const place = inside ? drawnMode(inside)?.place : undefined;
  const view = part ? drawnView(part) : undefined;
  const { config, rowsHeld: rows } = card as unknown as { config: Types.Config; rowsHeld?: number };
  const told = { widthPx, ...(place && { place }), ...(rows !== undefined && { rows }) };
  if (view !== 'column' && view !== 'grid') return told;
  const count = root!.querySelectorAll(DAYS_DRAWN).length;
  return {
    ...told,
    ...(count > 0 &&
      ViewConfig.resolveEffectiveConfig(config, view).show_empty_days && {
        days: { count, total: ViewConfig.layoutDays(config, view) },
      }),
  };
}

/**
 * The pick while it is on: listeners, a style and the outline in the card's shadow root, all
 * taken away again by `detach`.
 */
export class PreviewPicker {
  private _card?: HTMLElement;
  /** The dialog's shadow root, which the card and the editor share. */
  private _dialog?: ShadowRoot;
  private _layer?: HTMLElement;
  private _style?: HTMLStyleElement;
  private _shown?: Element;
  private _touch = false;

  /**
   * @param _editor - The editor
   * @param _hooks - What the picker asks of it
   */
  constructor(
    private readonly _editor: Element,
    private readonly _hooks: PickerHooks,
  ) {}

  /**
   * Starts on a card, or moves to it from the one it was on.
   *
   * @param card - The preview's card
   */
  attach(card: HTMLElement): void {
    if (card === this._card) return;
    this.detach();
    const root = card.shadowRoot!;
    this._card = card;
    this._style = document.createElement('style');
    this._style.textContent = STYLE;
    this._layer = document.createElement('div');
    this._layer.className = 'ccp-pick-layer';
    this._layer.setAttribute('aria-hidden', 'true');
    root.append(this._style, this._layer);
    for (const type of SWALLOWED) root.addEventListener(type, this._swallow, true);
    root.addEventListener('click', this._click, true);
    root.addEventListener('pointermove', this._move, { capture: true, passive: true });
    card.addEventListener('pointerleave', this._leave);
    window.addEventListener('scroll', this._scrolled, { capture: true, passive: true });
    const { roots } = placeOf(this._editor, card);
    this._dialog = roots[roots.length - 1];
    this._dialog?.addEventListener('keydown', this._escape, true);
  }

  /** Ends the pick, leaving the card as it was. */
  detach(): void {
    const card = this._card;
    if (!card) return;
    const root = card.shadowRoot!;
    for (const type of SWALLOWED) root.removeEventListener(type, this._swallow, true);
    root.removeEventListener('click', this._click, true);
    root.removeEventListener('pointermove', this._move, true);
    card.removeEventListener('pointerleave', this._leave);
    window.removeEventListener('scroll', this._scrolled, true);
    this._dialog?.removeEventListener('keydown', this._escape, true);
    this._style?.remove();
    this._layer?.remove();
    this._card = this._dialog = this._layer = this._style = this._shown = undefined;
  }

  /**
   * Ends the pick on Escape wherever focus sits in the dialog, as a click beside the card puts it
   * on the dialog itself, which would close. Heard on the way down, since Home Assistant's dialog
   * lets no key back up. The editor hears its own, and whatever is open on top in the dialog, a
   * list of choices or a second dialog, closes first; another dialog has a root of its own.
   */
  private _escape = (event: Event): void => {
    if ((event as KeyboardEvent).key !== 'Escape') return;
    const path = event.composedPath();
    const inside = path
      .slice(0, path.indexOf(this._dialog!))
      .filter((each): each is Element => each instanceof Element);
    const onTop =
      !inside.includes(this._card!) &&
      (inside.some((each) => each.matches('[popover], [aria-expanded="true"]')) ||
        inside.filter((each) => each.localName === 'dialog').length > 1);
    if (onTop || inside.includes(this._editor)) return;
    event.preventDefault();
    event.stopPropagation();
    this._hooks.cancel();
  };

  private _swallow = (event: Event): void => {
    if (event.type === 'pointerdown') this._touch = (event as PointerEvent).pointerType === 'touch';
    // A key's default still runs, so Tab moves through the preview and Enter on a button clicks
    // it, which picks; only the card's own key handling is kept out. Escape never gets here.
    event.stopPropagation();
    if (PREVENTED.has(event.type)) event.preventDefault();
  };

  private _click = (event: Event): void => {
    event.stopPropagation();
    event.preventDefault();
    const part = partOn(event.composedPath(), this._card);
    if (!part) return;
    // No hover on a touch screen: the first tap outlines the part, a second on it opens it.
    if (this._touch && part.element !== this._shown) {
      this._show(part);
      return;
    }
    this._hooks.pick(part);
  };

  private _move = (event: Event): void => {
    if ((event as PointerEvent).pointerType === 'touch') return;
    this._touch = false;
    const part = partOn(event.composedPath(), this._card);
    if (part) this._show(part);
    else this._hide();
  };

  private _leave = (event: Event): void => {
    if ((event as PointerEvent).pointerType !== 'touch') this._hide();
  };

  private _scrolled = (): void => {
    if (this._shown && this._card) {
      const part = partOn([this._shown], this._card);
      if (part) this._show(part);
    }
  };

  private _hide(): void {
    this._shown = undefined;
    this._layer?.replaceChildren();
  }

  /**
   * Outlines a part and labels it, placed by measuring against the layer's own containing
   * block, so a transformed or scrolled dialog places it right.
   *
   * @param part - The part
   */
  private _show(part: PickedPart): void {
    const layer = this._layer;
    if (!layer) return;
    this._shown = part.element;
    const origin = layer.getBoundingClientRect();
    const rect = part.element.getBoundingClientRect();
    const box = document.createElement('div');
    box.className = 'ccp-pick-box';
    const label = document.createElement('div');
    label.className = 'ccp-pick-label';
    label.textContent = this._hooks.label(part, this._touch);
    const left = rect.left - origin.left;
    const top = rect.top - origin.top;
    Object.assign(box.style, {
      left: `${left - 2}px`,
      top: `${top - 2}px`,
      width: `${rect.width + 4}px`,
      height: `${rect.height + 4}px`,
    });
    // Above the part, or inside its top edge where the card has no room above it, and never
    // past the card's end.
    const card = this._card!.getBoundingClientRect();
    Object.assign(label.style, {
      left: `${left - 2}px`,
      top: `${top - 2 - (rect.top - card.top >= 18 ? 18 : 0)}px`,
      maxWidth: `${Math.max(card.right - rect.left, 48)}px`,
    });
    layer.replaceChildren(box, label);
  }
}

/**
 * The Pick From Preview button, beside Undo and Redo, pressed while a pick is on.
 *
 * @param label - Its name and tooltip
 * @param on - Whether a pick is on
 * @param onPress - Turns it on or off
 * @returns The button
 */
export function pickButton(label: string, on: boolean, onPress: () => void): TemplateResult {
  return html`<button
    type="button"
    class="icon-button history-button pick-button"
    data-focus="pick"
    aria-label=${label}
    aria-pressed=${on ? 'true' : 'false'}
    title=${label}
    @click=${onPress}
  >
    ${icon(mdiCursorDefaultClickOutline)}
  </button>`;
}

/**
 * The line that says a pick is on, with Cancel.
 *
 * @param text - What to do now
 * @param cancel - Cancel's words
 * @param onCancel - Ends the pick
 * @returns The line
 */
export function pickBanner(text: string, cancel: string, onCancel: () => void): TemplateResult {
  return html`<div class="status-bar pick-banner" role="status" data-pick-banner>
    ${icon(mdiCursorDefaultClickOutline)}<span class="status-text">${text}</span>
    <button type="button" class="text-button" data-focus="pick-cancel" @click=${onCancel}>
      ${cancel}
    </button>
  </div>`;
}

/**
 * Whether the device has no hover, so a pick is a tap and the outline comes on the first one.
 *
 * @returns True on a touch screen
 */
export function touchOnly(): boolean {
  return window.matchMedia?.('(hover: none)').matches ?? false;
}
