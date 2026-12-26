/**
 * The preview follows the layout being edited: the card in Home Assistant's dialog drawn in the
 * layout whose page is open, without writing `view`. On Full-Size Settings it draws the card as
 * full size opens it (`full-size.ts` › `fullSizePreview`), the same way.
 *
 * Nothing is sent to Home Assistant, so nothing a Save could keep changes. The editor hands the
 * preview's own card the configuration with `view` replaced, through the card's `setConfig`, which
 * is the one method every card has. The card is found as Pick From Preview finds it
 * (`pick.ts` › `findPreviewCard`). Home Assistant builds a new card element for every change in
 * preview mode and configures it before putting it in place, and on a sections dashboard it builds
 * the element around the card anew as well. So this watches every shadow root from the card up to
 * the one it shares with the editor, Home Assistant's dialog, each with its whole subtree, and
 * configures whatever card it finds after a change there. Once the card is to show the layout it
 * opens in again, it hands the card the configuration as written, unless Home Assistant has
 * already replaced it.
 *
 * Quick Setup and Split This Calendar preview their answers the same way (`preview.ts`): a want
 * with no `view` hands the card its configuration as it is. Such a preview can change the card's
 * size on a sections dashboard, so the card then tells `hui-card` it was configured anew, as
 * `hui-card` itself does after `setConfig` (`card-updated`), and the section sizes its slot again.
 * A layout previewed keeps the slot the card has on the dashboard, as a switch there does; one
 * previewed straight after such a preview keeps the slot that sized, until the card is handed
 * the configuration as written again, which sizes it back (`_resizedAway`).
 *
 * The same pairing grants read-only layout controls to the preview, never to a dashboard or
 * picker tile.
 */

import type * as Types from '../../../config/types';
import { toNested } from '../profiles';

/** A card that takes a configuration. */
type ConfigurableCard = HTMLElement & {
  setConfig?: (config: unknown) => void;
  setLayoutPreviewSwitching?: (enabled: boolean) => void;
};

/** What the preview should show other than the card as written. */
export interface ScopePreviewWant {
  /** The layout to draw; none for a configuration drawn as it is, a Quick Setup or Split preview. */
  readonly view?: Types.EffectiveView;
  /** The configuration `view` is laid over: as written, but for what the layout cannot show. */
  readonly config: Readonly<Record<string, unknown>>;
  /** The configuration as written, which the card is handed back once released. */
  readonly authored: Readonly<Record<string, unknown>>;
  /** Whether it is the card as full size opens it, which the preview line says. */
  readonly fullSize?: true;
  /** `todos` where the card starts on the To-dos view, which `view` is then the layout under. */
  readonly start?: 'todos';
}

/** Keeps the preview's card in the layout asked for. */
export class ScopePreview {
  private _want?: ScopePreviewWant;
  private _switching = false;
  /** The configuration as written now, which a released card is handed, where given. */
  private _written?: Readonly<Record<string, unknown>>;
  /** The card last configured, and with what, so a render that changes nothing does nothing. */
  private _card?: ConfigurableCard;
  private _shown?: ScopePreviewWant;
  private _watch?: MutationObserver;
  /** The roots watched, the card's own first. */
  private _roots: Node[] = [];
  /** Whether the card's slot was last sized for a configuration other than the one written. */
  private _resizedAway = false;

  /**
   * @param _find - The preview's card, where it is found
   * @param _editor - The editor, whose dialog is as far up as anything is watched
   */
  constructor(
    private readonly _find: () => HTMLElement | undefined,
    private readonly _editor?: Element,
  ) {}

  /**
   * Shows the preview in a layout, or as Home Assistant configured it.
   *
   * @param want - The layout and configuration, or `undefined` for the card as written
   * @param switching - Whether the paired card may try layouts
   * @param written - The configuration as written now, which a card let go of is handed: an
   *   Apply has just made a preview the card's, so the want's `authored` is no longer what is
   *   written. The last want's `authored` where omitted.
   */
  sync(
    want: ScopePreviewWant | undefined,
    switching = false,
    written?: Readonly<Record<string, unknown>>,
  ): void {
    this._want = want;
    this._switching = switching;
    this._written = written;
    if (want === undefined && !switching) {
      this._release();
      return;
    }
    this._apply();
  }

  /** Lets go of the card, giving it back the configuration as written. */
  private _release(): void {
    const card = this._card;
    const shown = this._shown;
    this._watch?.disconnect();
    this._watch = this._card = this._shown = undefined;
    this._roots = [];
    // A card Home Assistant has already replaced is gone, and its replacement was never touched.
    // As written, not as laid under the layout: that may have left out the view switcher.
    if (card?.isConnected && shown !== undefined) {
      card.setConfig?.(toNested(this._written ?? shown.authored));
      if (this._resizedAway) resized(card);
    }
    this._resizedAway = false;
    card?.setLayoutPreviewSwitching?.(false);
  }

  /** Configures the card found now, where it is not already showing what is wanted. */
  private _apply = (): void => {
    const want = this._want;
    if (want === undefined && !this._switching) return;
    const card = this._find() as ConfigurableCard | undefined;
    if (card === undefined || typeof card.setConfig !== 'function') return;
    const roots = shadowRoots(card, this._editor);
    if (roots.length !== this._roots.length || roots.some((root, at) => root !== this._roots[at])) {
      this._watch?.disconnect();
      this._roots = roots;
      this._watch = new MutationObserver(this._apply);
      for (const root of roots) this._watch.observe(root, { childList: true, subtree: true });
    }
    const sameCard = card === this._card;
    if (!sameCard) this._card?.setLayoutPreviewSwitching?.(false);
    // Home Assistant sized a card it built for the configuration as written.
    if (!sameCard) this._resizedAway = false;
    const shown = sameCard ? this._shown : undefined;
    if (want === undefined) {
      if (shown !== undefined) {
        card.setConfig(toNested(this._written ?? shown.authored));
        if (this._resizedAway) resized(card);
        this._resizedAway = false;
      }
    } else if (
      shown === undefined ||
      shown.view !== want.view ||
      shown.config !== want.config ||
      shown.authored !== want.authored ||
      shown.start !== want.start
    ) {
      card.setConfig(
        toNested(
          want.view === undefined ? want.config : { ...want.config, view: want.start ?? want.view },
        ),
      );
      if (want.view === undefined || this._resizedAway) {
        resized(card);
        this._resizedAway = true;
      }
    }
    card.setLayoutPreviewSwitching?.(this._switching);
    this._card = card;
    this._shown = want;
  };
}

/**
 * Tells what holds the card that it was configured anew: Home Assistant's section listens for
 * `card-updated` on `hui-card`, the card's parent, and sizes the card's slot again. Not composed,
 * so it leaves no shadow root; where nothing listens, as around a masonry preview, it does nothing.
 *
 * @param card - The card
 */
function resized(card: HTMLElement): void {
  card.dispatchEvent(new Event('card-updated', { bubbles: true }));
}

/**
 * The shadow roots an element sits in, its own first, up to and including the first one that also
 * holds `near`; the document is never one of them.
 *
 * @param element - The element
 * @param near - The element whose roots end the climb, where given
 * @returns The roots
 */
function shadowRoots(element: Element, near?: Element): ShadowRoot[] {
  const stops = new Set<Node>();
  for (let root = near?.getRootNode(); root instanceof ShadowRoot; root = root.host.getRootNode()) {
    stops.add(root);
  }
  const roots: ShadowRoot[] = [];
  for (
    let root = element.getRootNode();
    root instanceof ShadowRoot;
    root = root.host.getRootNode()
  ) {
    roots.push(root);
    if (stops.has(root)) break;
  }
  return roots;
}
