/**
 * The preview follows the layout being edited: the card in Home Assistant's dialog drawn in the
 * layout whose page is open, without writing `view`. On Full-Size Settings it draws the card as
 * full size opens it (`full-size.ts` › `fullSizePreview`), the same way.
 *
 * Nothing is sent to Home Assistant, so nothing a Save could keep changes. The editor hands the
 * preview's own card the configuration with `view` replaced, through the card's `setConfig`, which
 * is the one method every card has. The card is the one Pick From Preview works on (`pick.ts` ›
 * `findEditedCard`), which hears of it from here. Home Assistant builds a new card element for every
 * change in preview mode and configures it before putting it in place, and on a sections dashboard
 * it builds the element around the card anew as well. So this watches every shadow root the finder
 * names, from the card up to the one it shares with the editor, Home Assistant's dialog, each with
 * its whole subtree, and configures whatever card it finds after a change there. A stack puts its
 * cards in place a moment after itself, so there the roots are named, and watched, before any card
 * is found. Once the card is to show the layout it
 * opens in again, it hands the card the configuration as written, unless Home Assistant has
 * already replaced it.
 *
 * Quick Setup and Split This Calendar preview their answers the same way (`preview.ts`): a want
 * with no `view` hands the card its configuration as it is. Such a preview can change the card's
 * size on a sections dashboard, so the card then tells `hui-card` it was configured anew, as
 * `hui-card` itself does after `setConfig` (`card-updated`), and the section sizes its slot again.
 * A layout previewed keeps the slot the card has on the dashboard, as a switch there does, and with it
 * the height the card has by itself (`keepWrittenHeight`); one
 * previewed straight after such a preview keeps the slot that sized, until the card is handed
 * the configuration as written again, which sizes it back (`_resizedAway`).
 *
 * The same pairing grants read-only layout controls to the preview, never to a dashboard or
 * picker tile.
 */

import type { PreviewPlace } from './pick';
import * as Constants from '../../../config/constants';
import type * as Types from '../../../config/types';
import { toNested } from '../profiles';

/** A card that takes a configuration. */
type ConfigurableCard = HTMLElement & {
  setConfig?: (config: unknown) => void;
  given?: { readonly config: unknown };
  setLayoutPreviewSwitching?: (enabled: boolean) => void;
  keepWrittenHeight?: (on: boolean) => void;
  setPreviewFullSize?: (full: boolean) => void;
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
  /** The card last configured, and with what, so a render that changes nothing does nothing. */
  private _card?: ConfigurableCard;
  /** What Home Assistant configured that card with, a holder of its own each time it does. */
  private _given?: { readonly config: unknown };
  /** What the editor wrote over it since, before Home Assistant built the card anew. */
  private _wrote?: Readonly<Record<string, unknown>>;
  private _shown?: ScopePreviewWant;
  private _watch?: MutationObserver;
  /** The roots watched. */
  private _roots: ReadonlyArray<Node> = [];
  /** Whether the card's slot was last sized for a configuration other than the one written. */
  private _resizedAway = false;

  /**
   * @param _find - The preview's card, where it is found, and the shadow roots to watch
   * @param _seen - Told what each look found, for whatever else works on the preview's card
   */
  constructor(
    private readonly _find: () => PreviewPlace,
    private readonly _seen?: (card: HTMLElement | undefined) => void,
  ) {}

  /**
   * Shows the preview in a layout, or as Home Assistant configured it.
   *
   * @param want - The layout and configuration, or `undefined` for the card as written
   * @param switching - Whether the paired card may try layouts
   */
  sync(want: ScopePreviewWant | undefined, switching = false): void {
    this._want = want;
    this._switching = switching;
    this._apply();
  }

  /** Lets go of the preview, watching nothing more. */
  stop(): void {
    this._want = undefined;
    this._switching = false;
    this._letGo();
    this._observe([]);
  }

  /**
   * Takes note of a configuration the editor is about to send Home Assistant, which the card is
   * handed as it is let go of: an Apply has just made its preview the card's, and the card would
   * otherwise fall back to what it was until Home Assistant builds it anew.
   *
   * @param config - The configuration, as sent
   */
  wrote(config: Readonly<Record<string, unknown>>): void {
    if (this._card !== undefined && this._find().card === this._card) this._wrote = config;
  }

  /**
   * Whether the card is still as this preview left it: Home Assistant has not configured it since,
   * not even with the same object.
   */
  private get _owned(): boolean {
    return this._card?.isConnected === true && this._card.given === this._given;
  }

  /**
   * Gives the card back what is written for it: what the editor wrote since, else the very object
   * Home Assistant gave it, never what the editor holds now, which may be another card by then.
   * One that Home Assistant has replaced, or configured since, with whatever, is its alone.
   */
  private _restore(): void {
    const { _card: card, _shown: shown, _resizedAway: away } = this;
    this._shown = undefined;
    this._resizedAway = false;
    card?.keepWrittenHeight?.(false);
    if (card === undefined || shown === undefined || !this._owned) return;
    configure(card, this._wrote ?? this._given?.config ?? toNested(shown.authored));
    if (away) resized(card);
  }

  /** Lets go of the card, giving it back what is written for it. */
  private _letGo(): void {
    this._restore();
    this._card?.setLayoutPreviewSwitching?.(false);
    this._card?.setPreviewFullSize?.(false);
    this._card = this._given = this._wrote = undefined;
  }

  /** Configures the card found now, where it is not already showing what is wanted. */
  private _apply = (): void => {
    const want = this._want;
    const { card, roots }: { card?: ConfigurableCard; roots: ReadonlyArray<Node> } = this._find();
    // A card that is no longer the one, or no longer certainly so, goes back to what is written.
    if (this._card !== undefined && (card !== this._card || !this._owned)) this._letGo();
    // None named keeps the ones watched, as while Home Assistant swaps a card and none is in place.
    if (roots.length > 0) this._observe(roots);
    this._seen?.(card);
    if (card === undefined || typeof card.setConfig !== 'function') return;
    if (want === undefined && !this._switching) {
      this._letGo();
      return;
    }
    if (this._card === undefined) {
      this._card = card;
      this._given = card.given;
    }
    const shown = this._shown;
    if (want === undefined) {
      this._restore();
    } else if (
      shown === undefined ||
      shown.view !== want.view ||
      shown.config !== want.config ||
      shown.authored !== want.authored ||
      shown.start !== want.start
    ) {
      // Noted first, so whatever hears of the change below finds it made.
      this._shown = want;
      card.keepWrittenHeight?.(want.view !== undefined && !this._resizedAway);
      configure(
        card,
        toNested(
          want.view === undefined ? want.config : { ...want.config, view: want.start ?? want.view },
        ),
      );
      if (want.view === undefined || this._resizedAway) {
        this._resizedAway = true;
        resized(card);
      }
    }
    card.setLayoutPreviewSwitching?.(this._switching);
    card.setPreviewFullSize?.(want?.fullSize === true);
  };

  /**
   * Watches the roots named, where they are others than now: for cards put in place, and for one
   * marked as a preview after it was, or no longer marked, which changes no node
   * (`Constants.PREVIEW_CHANGED_EVENT`).
   *
   * @param roots - The shadow roots, or none to stop
   */
  private _observe(roots: ReadonlyArray<Node>): void {
    if (roots.length === this._roots.length && roots.every((root, at) => root === this._roots[at]))
      return;
    this._watch?.disconnect();
    for (const root of this._roots)
      root.removeEventListener(Constants.PREVIEW_CHANGED_EVENT, this._apply);
    this._roots = roots;
    this._watch = roots.length > 0 ? new MutationObserver(this._apply) : undefined;
    for (const root of roots) {
      this._watch!.observe(root, { childList: true, subtree: true });
      root.addEventListener(Constants.PREVIEW_CHANGED_EVENT, this._apply);
    }
  }
}

/**
 * Configures the card, leaving it what Home Assistant gave it, by which it is found again
 * (`pick.ts` › `findEditedCard`) and known to be untouched since.
 *
 * @param card - The card
 * @param config - The configuration, nested as Home Assistant holds it
 */
function configure(card: ConfigurableCard, config: unknown): void {
  const { given } = card;
  card.setConfig?.(config);
  card.given = given;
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
