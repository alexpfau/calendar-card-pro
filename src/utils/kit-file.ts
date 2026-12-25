/**
 * Fetches a file the build hands what it shares with the card (`scripts/file-kits.mjs`):
 * `dialogs.js` and `year.js`.
 *
 * The URL is computed beside the card's own at run time, as the editor's is (`editor-url.ts`), so no
 * emitted file imports another, and it takes the card's query along, so an update reaches both. One
 * load per page, however many cards ask.
 */

import * as Logger from './logger';
import { siblingFileUrl } from '../translations/language-file';

/** A file as the build writes it: its modules run once `install` is called. */
export interface BuiltFile<Kit, Given> {
  /** What tells it was built with the card that asks. */
  readonly STAMP: string;
  install(kit: Kit): Given;
}

type Importer<Kit, Given> = (href: string) => Promise<BuiltFile<Kit, Given>>;

/** What a file is, as its loader says it. */
export interface KitFileParts<Kit, Given> {
  /** The file, by the name the card looks for beside itself. */
  readonly url: string;
  /** What a repeated attempt adds to the URL. */
  readonly retry: string;
  /** The stamp of the file the card was built with. */
  readonly stamp: string;
  /** Makes what the file is handed. */
  kit(): Kit;
  /** Hears how an attempt ended: with what the file gives, or with nothing where the last failed. */
  settled?(given?: Given): void;
}

/** One such file, for the whole page. */
export class KitFile<Kit, Given> {
  constructor(private readonly _parts: KitFileParts<Kit, Given>) {}

  /** What the file gave, once the page has it. */
  private _given: Given | undefined;
  /** The attempt that counts: the last one, until it failed or was given up. */
  private _loading: Promise<Given> | undefined;
  private _failures = 0;
  private _importer: Importer<Kit, Given> = (href) =>
    import(/* @vite-ignore */ href) as Promise<BuiltFile<Kit, Given>>;

  /** The file's name, as a notice says it. */
  get name(): string {
    return this._parts.url.slice(2);
  }

  /** What the file gave, once the page has it. */
  get given(): Given | undefined {
    return this._given;
  }

  /** Whether it was asked for, and no attempt has failed since. */
  get asked(): boolean {
    return this._loading !== undefined;
  }

  /** Has the file come from somewhere else than its URL, on a page that never had it, for a test. */
  importFrom(use: Importer<Kit, Given>): void {
    this._importer = use;
    this._given = this._loading = undefined;
  }

  /**
   * What the file gives, asked for once however many cards want it. An attempt that failed, or that
   * was given up, is forgotten, so the next call tries again, under a URL of its own (`<retry>=N`
   * after the card's query): WebKit keeps a failed module for the page's life and refuses its URL
   * from then on. A file that comes after all is taken, whichever attempt it was.
   *
   * @param cardUrl - The card's own URL (`import.meta.url`)
   * @returns What it gives
   */
  load(cardUrl: string): Promise<Given> {
    if (!this._loading) {
      const { url: file, retry, stamp, kit, settled } = this._parts;
      const url = siblingFileUrl(file, cardUrl);
      const again = `${url.includes('?') ? '&' : '?'}${retry}=${this._failures}`;
      const asked = this._importer(this._failures ? url + again : url).then((built) => {
        if (built.STAMP !== stamp) throw new Error('it is of another build');
        // Its elements can be defined once.
        return (this._given ??= built.install(kit()));
      });
      this._loading = asked;
      asked.then(
        (given) => settled?.(given),
        (error) => {
          if (this._given === undefined && this.giveUp(asked, error)) settled?.();
        },
      );
    }
    return this._loading;
  }

  /**
   * Says why the file isn't here, and leaves the next call to ask anew.
   *
   * @param attempt - What {@link load} returned; an attempt that no longer counts changes nothing
   * @param reason - Why
   * @returns Whether it was the one that counts
   */
  giveUp(attempt: Promise<Given>, reason: unknown): boolean {
    if (this._loading !== attempt) return false;
    this._loading = undefined;
    this._failures += 1;
    const why = reason instanceof Error ? reason.message : String(reason);
    Logger.error(`${this.name} could not be loaded: ${why}`);
    return true;
  }
}
