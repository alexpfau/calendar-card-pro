/**
 * The height a card has by itself, on the card: what it answers a Sections dashboard, whether that gave
 * it a slot, and the height it draws at elsewhere (`utils/default-height.ts` has the rule).
 *
 * A dashboard asks once and lays the card out by the answer. So the card goes by what it last answered
 * and not by what it would say now: while a desktop window is dragged across a phone's width, the two
 * part until the dashboard has asked again, which the card has it do.
 */

import type * as Types from '../config/types';
import {
  type Around,
  defaultHeight,
  gridOptions,
  keepsHours,
  opensAtMonthsHeight,
  sharesHeight,
  withDefaultHeight,
} from '../utils/default-height';
import { isPhone, onPhoneChange } from '../utils/media';
import * as Sections from '../utils/sections';

/** What it asks of the card. */
export interface DefaultHeightHost {
  /** The configuration as its author wrote it, in the form the views read. */
  authoredCard(): Types.Config;
  /** Whether the card is the one opened full size, which fills the screen. */
  inFullSize(): boolean;
  isConnected(): boolean;
  /** How Home Assistant lays the card out: `grid`, `panel` or nothing. */
  layout(): string | undefined;
  /** Has the dashboard ask for the card's rows again. */
  rowsChanged(): void;
  requestUpdate(): void;
  /** Whether Year's own lines keep it from going on. */
  yearStops(): boolean;
  /** What a viewer can bring the card to show. */
  reach(): Around['reach'];
}

export class DefaultHeightController {
  constructor(private readonly _host: DefaultHeightHost) {}

  /** What the height goes by while the editor's preview tries a layout ({@link keep}). */
  private _kept?: { readonly card: Types.Config } & Pick<Around, 'yearStops' | 'reach'>;
  /** What the card last answered the dashboard, until it is configured again. */
  private _asked?: Sections.CardGridOptions;
  /** Stops hearing of the window, while the height goes by it. */
  private _stopPhone?: () => void;

  /** Answers the dashboard. */
  answer(): Sections.CardGridOptions {
    const was = this._asked;
    this._asked = this._now;
    // Its slot came or went with the answer.
    if (was && was.rows !== this._asked.rows) this._host.requestUpdate();
    return this._asked;
  }

  /**
   * Has the height go by the card as it is now, whatever it is configured with next, or by its
   * configuration again. The editor draws the layout whose page is open in the preview's card, which
   * then opens in that layout, and the card on the dashboard doesn't: its height is still the one of the
   * layout it opens in, and so are the rows its section gave it.
   *
   * @param on - Whether to
   */
  keep(on: boolean): void {
    if (on === (this._kept !== undefined)) return;
    const { _host: host } = this;
    this._kept = on
      ? { card: host.authoredCard(), yearStops: host.yearStops(), reach: host.reach() }
      : undefined;
    // The layout tried is configured next, and draws the card by itself.
    if (!on) host.requestUpdate();
  }

  /** The configuration that says how tall the card is. */
  private get _card(): Types.Config {
    return this._kept?.card ?? this._host.authoredCard();
  }

  private get _now(): Sections.CardGridOptions {
    return Sections.cardGridOptions(this._card, this._around());
  }

  private _around(phone = isPhone()): Around {
    const { yearStops, reach } = this._kept ?? {
      yearStops: this._host.yearStops(),
      reach: this._host.reach(),
    };
    return { phone, yearStops, reach };
  }

  /** Whether the card fills a slot of its own on a Sections dashboard. */
  get holdsSlot(): boolean {
    const { _host: host } = this;
    return Sections.holdsSlot(host.layout(), this._card, this._asked ?? this._now);
  }

  /** The rows of that slot, where they are the ones the card has by itself and not its author's. */
  get rowsHeld(): number | undefined {
    const { rows } = this._asked ?? this._now;
    const isOwn = this.holdsSlot && gridOptions(this._card).rows === undefined;
    return isOwn && typeof rows === 'number' ? rows : undefined;
  }

  /** Whether the card has a month's height by itself, which counts as given wherever it stands. */
  get isMonths(): boolean {
    return opensAtMonthsHeight(this._card);
  }

  /** What {@link drawn} goes by beside the configuration, as one word. */
  get place(): string {
    const layout = this._host.inFullSize() ? 'grid' : this._host.layout();
    return `${this._kept !== undefined} ${layout} ${layout === 'grid' && this.rowsHeld} ${isPhone()}`;
  }

  /**
   * The configuration the card draws from, with the height it has by itself where no dashboard's slot
   * and no line of its author's gives it one.
   *
   * @param config - Merged configuration, with this device's picks
   * @returns The configuration, the one it was given where there is no such height
   */
  drawn(config: Types.Config): Types.Config {
    const host = this._host;
    if (host.inFullSize()) return config;
    // The rows of a section are the card's own height as well.
    if (host.layout() === 'grid') {
      return this.rowsHeld === undefined ? config : keepsHours(config, this._card, this._around());
    }
    return withDefaultHeight(config, this._card, {
      ...this._around(),
      panel: host.layout() === 'panel',
    });
  }

  /** The card is configured anew: the dashboard asks again, but not for a layout only tried. */
  configured(): void {
    if (this._kept === undefined) this._asked = undefined;
    this.watch();
  }

  /** Hears the window become a phone's or stop being one, on a card whose height goes by that. */
  watch(): void {
    this.release();
    const host = this._host;
    if (!host.isConnected() || host.inFullSize()) return;
    // A card that opens in Month has its rows on a phone too, and Grid's hours may differ in them.
    const height = (phone: boolean) => {
      const around = this._around(phone);
      const keeps = around.reach.sizesHours && sharesHeight(this._card, around);
      return `${defaultHeight(this._card, around)?.rows} ${keeps}`;
    };
    if (height(true) === height(false)) return;
    this._stopPhone = onPhoneChange(() => {
      if (host.layout() === 'grid') host.rowsChanged();
      host.requestUpdate();
    });
  }

  /** The card leaves the page. */
  release(): void {
    this._stopPhone?.();
    this._stopPhone = undefined;
  }
}
