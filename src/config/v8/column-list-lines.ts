/**
 * Column List as test builds of v8 wrote it, before it was a mode: `agenda.list.columns`, with
 * `scroll` and `narrow_card_height` beside it. No released version read any of them.
 *
 * Read once, where a configuration comes in (`migrate.ts` › `upgrade`), so that nothing after it knows
 * of them. The card's own YAML stays as it is until the editor writes it.
 */

import { type LayoutModes, type Raw, layoutModes } from './resolve';
import type { Mode } from './types';
import { hasOwn, isConfigBlock } from '../../utils/helpers';

/** Every line of `agenda.list` read here, none of which a List of v7's may wake. */
export const COLUMN_LINES: ReadonlyArray<string> = ['columns', 'scroll', 'narrow_card_height'];

const block = (value: unknown): Raw => (isConfigBlock(value) ? value : {});

/** What a line said of List's columns: several, one alone, or nothing. */
function said(columns: unknown): 'several' | 'one' | undefined {
  const count = typeof columns === 'string' ? Number(columns) : columns;
  if (columns === 'auto' || [2, 3, 4].includes(count as number)) return 'several';
  return count === 1 ? 'one' : undefined;
}

/** The first of some blocks that writes a line, in the order a value is looked for. */
const nearest = (key: string, ...blocks: ReadonlyArray<Raw>): unknown =>
  blocks.find((each) => hasOwn(each, key))?.[key];

/** The modes Agenda had where List's columns said so: what it opened in, and what a viewer could pick. */
function modesWith(agenda: Raw, had: 'several' | 'one' | undefined, laned: boolean): LayoutModes {
  const { opens, offered } = layoutModes({ agenda }, 'agenda');
  const columns: Mode = 'column_list';
  if (had === 'one') return { opens, offered: offered.filter((each) => each !== columns) };
  if (had === undefined) return { opens, offered };
  return {
    // Lanes stood before the columns.
    opens: opens === 'list' && !laned ? columns : opens,
    offered: offered.flatMap((each) =>
      each === 'list' && !offered.includes(columns) ? [each, columns] : [each],
    ),
  };
}

/** A block with the lines it lacks for these modes, of what it has from `under`. */
function withModes(agenda: Raw, under: Raw, { opens, offered }: LayoutModes): Raw {
  const now = layoutModes({ agenda: { ...under, ...agenda } }, 'agenda');
  const isOffered = now.offered.join() === offered.join();
  return {
    ...agenda,
    ...(now.opens !== opens && { mode: opens }),
    ...(!isOffered && { modes: offered }),
  };
}

/** A block without those lines in its List, `scroll` in Column List's. */
function withoutLines(agenda: Raw): Raw {
  const list = block(agenda.list);
  if (!COLUMN_LINES.some((key) => hasOwn(list, key))) return agenda;
  const rest = Object.entries(list).filter(([key]) => !COLUMN_LINES.includes(key));
  const out: Record<string, unknown> = { ...agenda, list: Object.fromEntries(rest) };
  if (rest.length === 0) delete out.list;
  if (list.scroll != null) out.column_list = { scroll: list.scroll, ...block(agenda.column_list) };
  return out;
}

/** The card's block with the height its one column had as List's, and the columns' as Column List's. */
function withHeights(agenda: Raw, was: Raw, root: Raw): Raw {
  if (was.narrow_card_height == null) return agenda;
  const wide = nearest('card_height', was, agenda, root) ?? 'auto';
  return {
    ...agenda,
    list: { ...block(agenda.list), card_height: was.narrow_card_height },
    column_list: { card_height: wide, ...block(agenda.column_list) },
  };
}

/**
 * A configuration with those lines as v8 writes them, on the card, its narrow start and in `overlay`.
 *
 * @param config - The configuration as written
 * @returns It, the same object where it holds none of them
 */
export function withColumnList(config: Raw): Raw {
  const [agenda, overlay] = [block(config.agenda), block(config.overlay)];
  const [list, full] = [block(agenda.list), block(overlay.agenda)];
  const fullList = block(full.list);
  if (!COLUMN_LINES.some((key) => hasOwn(list, key) || hasOwn(fullList, key))) return config;

  const had = said(list.columns);
  const laned = nearest('lanes', list, agenda, config) === true;
  const plain = withoutLines(agenda);
  const sized = had === 'several' ? withHeights(plain, list, config) : plain;
  const card = withModes(sized, {}, modesWith(agenda, had, laned));
  const out: Record<string, unknown> = { ...config, agenda: card };
  if (Object.keys(card).length === 0 && !hasOwn(config, 'agenda')) delete out.agenda;

  const narrow = block(config.narrow);
  if (had === 'several' && !laned && narrow.view === 'agenda' && narrow.mode === 'list') {
    out.narrow = { ...narrow, mode: 'column_list' };
  }
  if (isConfigBlock(config.overlay)) {
    // Full size took the card's lines, whichever of its own named List.
    const own = withModes(
      withoutLines(full),
      card,
      modesWith(
        { ...agenda, ...full },
        said(nearest('columns', fullList, list)),
        nearest('lanes', fullList, list, full, agenda, overlay, config) === true,
      ),
    );
    if (Object.keys(own).length > 0 || hasOwn(overlay, 'agenda')) {
      out.overlay = { ...overlay, agenda: own };
    }
  }
  return out;
}
