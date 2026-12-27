/**
 * List in Columns as something Agenda opens in. It is no mode: List draws it, and the YAML says it with
 * `agenda.list.columns`, on the card or in `overlay`. So Opens In offers it as a choice of its own, reads
 * it off what the card would draw, and writes that line beside the mode.
 *
 * DOM-free.
 */

import { toNested } from './profiles';
import type { Place } from '../../config/v8/layouts';
import { composeFullSize } from '../../config/v8/overlay';
import { type Raw, layoutModes, nearest } from '../../config/v8/resolve';
import type { Mode } from '../../config/v8/types';
import { hasOwn, isConfigBlock } from '../../utils/helpers';
import { columnsLimit } from '../../utils/list-columns';

/** The choice's value, beside Agenda's modes. */
export const LIST_IN_COLUMNS = 'list_columns';

/** Whose start it is: the card's, or full size's. */
export type Surface = 'card' | 'full';

/** The mode it stands beside, which draws it. */
export const LIST = { layout: 'agenda', mode: 'list' } as const;

/** Whether a start is List, however it is drawn. */
export const isList = ({ layout, mode }: Place): boolean =>
  layout === LIST.layout && mode === LIST.mode;

/** What List would be drawn as. */
interface DrawnList {
  /** Whether Agenda opens in List. */
  readonly opens: boolean;
  /** Whether its days run in more than one column where they fit. */
  readonly columns: boolean;
  /** Whether it is asked for lanes, which columns give way to. */
  readonly lanes: boolean;
}

const drawn: Readonly<Record<Surface, WeakMap<Raw, DrawnList>>> = {
  card: new WeakMap(),
  full: new WeakMap(),
};

/**
 * What List would be drawn as, on the card or at full size.
 *
 * @param raw - The configuration in the editor's working form
 * @param surface - Which of the two
 * @returns The answer, kept for the configuration
 */
export function listDrawn(raw: Raw, surface: Surface): DrawnList {
  let known = drawn[surface].get(raw);
  if (known === undefined) {
    const card = toNested(raw);
    const yaml = surface === 'full' ? composeFullSize(card) : card;
    known = {
      opens: layoutModes(yaml, 'agenda').opens === LIST.mode,
      columns: (columnsLimit(nearest(yaml, LIST, 'columns')?.value) ?? 1) > 1,
      lanes: nearest(yaml, LIST, 'lanes')?.value === true,
    };
    drawn[surface].set(raw, known);
  }
  return known;
}

/**
 * Whether Agenda opens in List with its days in columns. Lanes come before them.
 *
 * @param raw - The configuration in the editor's working form
 * @param surface - The card's start, or full size's
 * @returns `true` where it does
 */
export function opensInColumns(raw: Raw, surface: Surface): boolean {
  const { opens, columns, lanes } = listDrawn(raw, surface);
  return opens && columns && !lanes;
}

/**
 * Whether a start is List with its days in columns.
 *
 * @param raw - The configuration in the editor's working form
 * @param surface - Whose List it would be
 * @param place - The start
 * @returns `true` where it is
 */
export function runsInColumns(raw: Raw, surface: Surface, place: Place): boolean {
  if (!isList(place)) return false;
  const { columns, lanes } = listDrawn(raw, surface);
  return columns && !lanes;
}

/**
 * A start as its list of radios shows it: List in Columns for a List that opens so.
 *
 * @param raw - The configuration in the editor's working form
 * @param surface - The card's start, or full size's
 * @param held - The start as the form holds it, one of Agenda's modes among others
 * @returns The choice
 */
export const shownStart = (raw: Raw, surface: Surface, held: string): string =>
  held === LIST.mode && opensInColumns(raw, surface) ? LIST_IN_COLUMNS : held;

/**
 * Modes to open in with List in Columns among them, right after List.
 *
 * @param modes - The modes
 * @returns The choices
 */
export const withColumnsChoice = <Each extends string>(
  modes: ReadonlyArray<Each>,
): ReadonlyArray<Each | typeof LIST_IN_COLUMNS> =>
  modes.flatMap((each) => (each === LIST.mode ? [each, LIST_IN_COLUMNS] : [each]));

/**
 * What Quick Setup is told by a choice: the mode, and for List whether its days run in columns.
 *
 * @param picked - The choice
 * @returns The two answers
 */
export function startAnswers(picked: string): { readonly mode: Mode; readonly columns?: boolean } {
  if (picked === LIST_IN_COLUMNS) return { mode: LIST.mode, columns: true };
  return { mode: picked as Mode, columns: picked === LIST.mode ? false : undefined };
}

const listOf = (raw: Raw, surface: Surface): Raw => {
  const from = surface === 'full' ? raw.overlay : raw;
  return isConfigBlock(from) && isConfigBlock(from.list) ? from.list : {};
};

/** A block with a line written, or taken out where there is nothing to write. */
function put(from: Raw, key: string, value: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = { ...from, [key]: value };
  if (value === undefined || (isConfigBlock(value) && Object.keys(value).length === 0)) {
    delete out[key];
  }
  return out;
}

/**
 * A configuration with List's columns written, or their line taken out.
 *
 * @param raw - The configuration in the editor's working form
 * @param surface - Where to write
 * @param value - The value, or undefined for no line
 * @returns A new configuration, without a block left empty
 */
export function withColumns(raw: Raw, surface: Surface, value: unknown): Record<string, unknown> {
  const list = put(listOf(raw, surface), 'columns', value);
  if (surface === 'card') return put(raw, 'list', list);
  return put(raw, 'overlay', put(isConfigBlock(raw.overlay) ? raw.overlay : {}, 'list', list));
}

/** What a pick makes of List's columns. */
export interface ColumnsWrite {
  /** The value to write, or undefined to take the line out. */
  readonly value: unknown;
  /** The most columns the author had written, where the pick takes that away. */
  readonly gone?: unknown;
}

/**
 * What picking a start makes of List's columns. List in Columns brings `auto` where nothing has them
 * yet. Leaving it takes back `auto`, as this choice writes it, and leaves a number alone, except for
 * List, which opens as one list: there a number goes too, and at full size, where the card's columns
 * would come through, an empty line keeps them out. `columns: 1` would do both, and take List in Columns
 * from the viewers' menu with it.
 *
 * @param raw - The configuration before the pick, in the editor's working form
 * @param surface - The card's start, or full size's
 * @param picked - The choice, or undefined for a reset
 * @param kept - The number an earlier pick took away
 * @returns The write, or undefined where the line stays as it is
 */
export function columnsWrite(
  raw: Raw,
  surface: Surface,
  picked: string | undefined,
  kept?: unknown,
): ColumnsWrite | undefined {
  const list = listOf(raw, surface);
  const own = list.columns;
  const { columns, lanes } = listDrawn(raw, surface);
  const cardHas = () =>
    surface === 'full' && listDrawn(withColumns(raw, surface, undefined), surface).columns;
  if (picked === LIST_IN_COLUMNS) {
    if (columns) return undefined;
    return { value: kept ?? (cardHas() ? undefined : 'auto') };
  }
  // A reset at full size goes back to the card's own, columns included.
  const isOne = picked === LIST.mode || (picked === undefined && surface === 'card');
  if (isOne && (picked === LIST.mode ? columns && !lanes : opensInColumns(raw, surface))) {
    const isNumber = own !== undefined && own !== null && own !== 'auto';
    return { value: cardHas() ? null : undefined, ...(isNumber && { gone: own }) };
  }
  const isOurs =
    (surface === 'full' && own === null && picked !== LIST.mode) ||
    (own === 'auto' && opensInColumns(raw, surface));
  return isOurs && hasOwn(list, 'columns') ? { value: undefined } : undefined;
}
