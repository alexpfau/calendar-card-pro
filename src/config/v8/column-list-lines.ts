/**
 * Column List as test builds of v8 wrote it, before it was a mode: `agenda.list.columns`, with
 * `scroll` and `narrow_card_height` beside it. No released version read any of them.
 *
 * Read once, where a configuration comes in (`migrate.ts` › `upgrade`), so that nothing after it knows
 * of them. The card's own YAML stays as it is until the editor writes it.
 */

import { type Raw, unwrittenModes } from './resolve';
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

/**
 * A surface's `agenda` with those lines as v8 writes them.
 *
 * @param agenda - The block
 * @param root - What the whole card says
 * @param card - The card's block, as written, for `overlay`'s
 * @returns The block, the same object where it holds none of them
 */
function readAgenda(agenda: unknown, root: Raw, card?: unknown): unknown {
  const written = block(agenda);
  const list = block(written.list);
  const over = block(block(card).list);
  const had = said(hasOwn(list, 'columns') ? list.columns : over.columns);
  const holds = COLUMN_LINES.some((key) => hasOwn(list, key));
  // Full size took the card's columns, whichever of its own lines named List.
  const names = card !== undefined && had === 'several' && written.mode === 'list';
  const takesNone = card !== undefined && said(over.columns) === 'several' && had !== 'several';
  if (!holds && !names) return agenda;

  const rest = Object.fromEntries(
    Object.entries(list).filter(([key]) => !COLUMN_LINES.includes(key)),
  );
  const moved: Record<string, unknown> = {};
  if (list.scroll !== undefined) moved.scroll = list.scroll;
  // The height in one column is List's now, and the one the columns had Column List's.
  if (list.narrow_card_height != null) {
    const height = list.card_height ?? written.card_height ?? root.card_height;
    if (height !== undefined) moved.card_height = height;
    rest.card_height = list.narrow_card_height;
  }
  const own = { ...moved, ...block(written.column_list) };
  const out: Record<string, unknown> = { ...written, list: rest, column_list: own };
  if (Object.keys(rest).length === 0) delete out.list;
  if (Object.keys(own).length === 0) delete out.column_list;

  const opensInList = (written.mode ?? block(card).mode ?? 'list') === 'list';
  // Lanes stood before the columns.
  const laned = (list.lanes ?? over.lanes ?? written.lanes ?? root.lanes) === true;
  const modes = Array.isArray(written.modes) ? (written.modes as unknown[]) : undefined;
  if (had === 'several') {
    if (opensInList && !laned) out.mode = 'column_list';
    if (modes?.includes('list') && !modes.includes('column_list')) {
      out.modes = modes.flatMap((mode) => (mode === 'list' ? [mode, 'column_list'] : [mode]));
    }
  } else if (takesNone && opensInList) out.mode = 'list';
  if (had === 'one') {
    out.modes = (modes ?? unwrittenModes('agenda', 'list')).filter(
      (mode) => mode !== 'column_list',
    );
  }
  return out;
}

/**
 * A configuration with those lines as v8 writes them, on the card and in `overlay`.
 *
 * @param config - The configuration as written
 * @returns It, the same object where it holds none of them
 */
export function withColumnList(config: Raw): Raw {
  const agenda = readAgenda(config.agenda, config);
  const overlay = block(config.overlay);
  const full = readAgenda(overlay.agenda, { ...config, ...overlay }, config.agenda ?? {});
  if (agenda === config.agenda && full === overlay.agenda) return config;
  return {
    ...config,
    ...(agenda !== config.agenda && { agenda }),
    ...(full !== overlay.agenda && { overlay: { ...overlay, agenda: full } }),
  };
}
