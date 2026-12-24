/** The interface of a candidate for `comparison.mjs`, in types. `README.md` says it in words. */

export type Raw = Record<string, unknown>;

/** The four layouts of v7. Every answer uses these names, whatever the candidate calls its own. */
export type Layout = 'list' | 'column' | 'grid' | 'month';
export type View = Layout | 'year' | 'todos';

/** What one surface answers: the card on the dashboard, or opened full size. */
export interface Surface {
  /** Which of calendars and lists it holds. */
  readonly kind: 'none' | 'mixed' | 'todo-only';
  /** What it opens in. Full size, the layout: whether To-dos shows there is the opener's to say. */
  readonly start: View;
  /** The layout itself, or the one To-dos leads back to. */
  readonly back: View;
  /** The start and every view the author's list allows, drawn or not, in this type's order. */
  readonly offers: ReadonlyArray<View>;
  /** What the switcher draws; none where it draws nothing. */
  readonly switcher: ReadonlyArray<View>;
  /**
   * `weeks` is the count while the month starts at a week, else null; `count` the same where it
   * only waits for that, 6 where nothing valid is written.
   */
  readonly month: {
    readonly start: 'month' | 'week';
    readonly weeks: number | null;
    readonly count?: number;
  };
  /**
   * Every option of a layout by its v7 name, as it draws: `OPTIONS` in the frozen reader.
   * `dayList` is a day of Month's Day List, under the narrow weeks: Month's options without those
   * only its weeks have, as v7.3's `monthRowsConfig` draws them, each part of a row on one line.
   */
  readonly options: Readonly<Record<Layout, Raw>> & { readonly dayList?: Raw };
  /** The forecast each layout draws, entity and position included, or `none`. */
  readonly weather: Readonly<Record<Layout, 'none' | Raw>> & { readonly dayList?: 'none' | Raw };
  /** Every other option of the card, normalized. */
  readonly card: Raw;
  /** The toolbar's controls, resolved, without its list of layouts. */
  readonly toolbar: Raw;
  /**
   * The event and time sizes the sidebar and the To-dos view take, from the lines for the whole
   * card and never a layout's; empty on a card without lists.
   */
  readonly todoText?: { readonly event_font_size?: unknown; readonly time_font_size?: unknown };
  /** How the sidebar starts, resolved, and whether a list shows on the days. */
  readonly sidebar?: {
    readonly opens: 'auto' | 'open' | 'closed';
    readonly mode: 'lists' | 'today';
    readonly width?: number;
    readonly listsOnDays: boolean;
  };
  /** `profiles`, `entities`, `todo_lists` as every reader takes them, and `todos`. */
  readonly sources: Raw;
}

/** What a card asks for that needs a newer version than its reader. */
export interface Newer {
  readonly newer: true;
}

export interface Answer {
  readonly card: Surface | Newer;
  readonly full: Surface | Newer;
  /** How large full size is drawn. */
  readonly size: 'panel' | 'screen';
  /** Whether anything on the card opens it full size. */
  readonly opensFullSize: boolean;
}

/** What a device remembers for a card, once loading it has carried older records over. */
export interface Memory {
  /** The layout chosen, where the switcher offers it and the card doesn't open in it anyway. */
  readonly view?: Layout;
  /** The filter's hidden keys, sorted; an empty list where the device shows every calendar. */
  readonly hidden?: ReadonlyArray<string>;
  readonly only?: string;
  /** Every member of the to-do choice, `hiddenLists` sorted. */
  readonly todos?: Raw;
  /** The sidebar's width on this page. */
  readonly sidebarWidth?: number;
}

export type ChoiceStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

export interface Candidate {
  /** Any card up to version 7 in the new shape. Changes nothing it is given. */
  migrate(raw: Raw): Raw;
  /** What the new reader makes of a configuration in the new shape. */
  read(config: Raw, at: { readonly search?: string }): Answer | Newer;
  /**
   * Loads a card on a device: carries older records over, then reads. The editor's preview draws
   * the card as written, so it carries nothing and remembers nothing.
   */
  remember?(
    raw: Raw,
    storage: ChoiceStorage,
    at: { readonly path: string; readonly preview?: boolean },
  ): Memory;
  /** The toolbar's Reset. */
  forget?(raw: Raw, storage: ChoiceStorage, at: { readonly path: string }): void;
}

/** What the strict comparison takes: nothing of an answer left open. */
export interface FinishedSurface extends Surface {
  readonly month: Required<Surface['month']>;
  readonly options: Readonly<Record<Layout | 'dayList', Raw>>;
  readonly weather: Readonly<Record<Layout | 'dayList', 'none' | Raw>>;
  readonly sidebar: NonNullable<Surface['sidebar']>;
  readonly todoText: NonNullable<Surface['todoText']>;
}

export interface FinishedAnswer extends Answer {
  readonly card: FinishedSurface | Newer;
  readonly full: FinishedSurface | Newer;
}

/** A finished reader: what `--gate` and `strict` hold a candidate to. */
export interface FinishedCandidate extends Required<Candidate> {
  read(config: Raw, at: { readonly search?: string }): FinishedAnswer | Newer;
}

export interface Card {
  readonly card: Raw;
  readonly from: ReadonlyArray<string>;
  /** False to leave out what a device remembers for this one, most of its time. */
  readonly memory?: boolean;
}

/** One answer, v7.3's and the candidate's. */
export interface Point {
  readonly where: 'card' | 'full' | 'device';
  readonly what: string;
  readonly layout?: Layout;
  readonly option?: string;
  readonly was: unknown;
  readonly now: unknown;
}

export interface Difference extends Point {
  /** The card's place in the list compared; none for a fault of the candidate's as a whole. */
  readonly card: number | undefined;
  readonly from: ReadonlyArray<string>;
  readonly cause: string;
  /** Whether a viewer can bring up the layout it is in. */
  readonly shown: boolean;
  readonly device?: string;
  /** The page's query, where it had one. */
  readonly search?: string;
}

export interface Rule {
  readonly title: string;
  expects(
    point: Point,
    context: {
      readonly raw: Raw;
      readonly profiles: Raw;
      readonly was: Answer;
      /** The frozen reader. */
      readonly oracle: unknown;
    },
  ): unknown;
}

export interface Result {
  readonly compared: number;
  /** Cards of a version later than 8, held to asking for a newer one still. */
  readonly newer: number;
  /** Cards of version 8, which v7.3 can't read. */
  readonly ownFormat: number;
  readonly memory: boolean;
  /** What the candidate doesn't answer, by name. */
  readonly unanswered: ReadonlyArray<string>;
  readonly strict: boolean;
  readonly differences: ReadonlyArray<Difference>;
  readonly applied: Readonly<Record<string, { applied: number; notApplied: number }>>;
  /** How many answers of each kind were compared. */
  readonly points: Readonly<Record<string, number>>;
}

export function compare(
  candidate: Candidate,
  cards: ReadonlyArray<Card>,
  options?: {
    readonly allow?: ReadonlyArray<string | number>;
    readonly rules?: Readonly<Record<string, Rule>>;
    readonly strict?: boolean;
    readonly memory?: boolean;
  },
): Result;
export function groups(result: Result): Array<{
  readonly cause: string;
  readonly cards: number;
  readonly differences: ReadonlyArray<Difference>;
}>;
export function reach(result: Result): Readonly<Record<string, number>>;
export function line(difference: Difference): string;
export function report(
  result: Result,
  cards: ReadonlyArray<Card>,
  options?: { readonly list?: boolean },
): string;
