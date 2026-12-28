/**
 * Year's page: which calendars a year shows, how it opens, how many trips stack and its countdowns
 * (`config/v8/types.ts` › `YearBlock`). One value each for all of Year or for the one mode edited, in the
 * working form's own `year` block, which `layout-lines.ts` reads from the YAML and puts back.
 */

import { bool, multiSelect, select } from './common';
import { modeOptions, startSelect } from './layout';
import { LAYOUTS } from '../../../config/v8/layouts';
import { isConfigBlock } from '../../../utils/helpers';
import type { HaFormSchema } from '../ha-form';
import { YEAR_KEY, editedOf, narrowMode, wordOf } from '../layout-lines';
import type { SchemaCtx } from '../panels';
import { OWNER } from '../profiles';
import { ROWS_ALL, yearFormBlock } from '../value';

const words = (from: number, to: number) =>
  Array.from({ length: to - from + 1 }, (_, at) => String(from + at));

/** Where a year begins: this month, or one of the twelve. */
const START_MONTHS = ['current', 'january', ...words(2, 12)];
const MONTHS_SHOWN = ['auto', ...words(1, 12)];
/** Whether the Planner runs on through the years, or shows one at a time. */
const SCROLLS = ['auto', 'off'];
const ROWS = [...words(2, 8), ROWS_ALL];

/**
 * Builds the fields of the `year` block.
 *
 * @param ctx - Schema context
 * @returns The fields
 */
export function yearSchema({ language, config }: SchemaCtx): HaFormSchema[] {
  const pick = (name: string, values: ReadonlyArray<string>) =>
    select(language, name, values, `${YEAR_KEY}.${name}`);
  const modes = Object.keys(LAYOUTS.year.modes) as Array<Parameters<typeof wordOf>[0]>;
  const { modes: offered } = yearFormBlock(config);
  const edited = editedOf(config);
  const narrow = narrowMode(config as unknown as Record<string, unknown>, 'year');
  // What a narrow card opens in is drawn there, whether or not the list names it, and a mode's own page
  // has everything it reads.
  const reaches = (mode: string) =>
    (offered as string[]).includes(mode) || narrow === mode || edited?.mode === mode;
  return [
    // The editor's own checkboxes, one per calendar (`element.ts` › `_renderYearSources`).
    multiSelect(language, 'sources', []),
    startSelect('start', modeOptions(language, 'year', modes)),
    multiSelect(language, 'modes', modes.map(wordOf), `${YEAR_KEY}.start`),
    ...(reaches('planner') ? [pick('scrolling', SCROLLS)] : []),
    ...(reaches('month_columns') ? [pick('months', MONTHS_SHOWN)] : []),
    pick('start_month', START_MONTHS),
    pick('max_rows', ROWS),
    bool('countdown'),
    bool('countdown_allday'),
  ];
}

/**
 * The calendars a year shows as a list of its own names them, by id: a profile stands for all of its
 * calendars.
 *
 * @param entries - The card's calendars as the editor holds them
 * @param sources - `year.sources` as written
 * @returns The ids of those shown, each once
 */
export function yearCalendars(
  entries: ReadonlyArray<{ readonly entity: string; readonly owner?: string }>,
  sources: unknown,
): ReadonlyArray<string> {
  return [...new Set(entries.filter(isNamed(sources)).map(({ entity }) => entity))];
}

/** Whether a list of a year's names an entry, by its calendar or its profile, as the card reads it. */
const isNamed =
  (sources: unknown) =>
  ({ entity, owner }: { readonly entity: string; readonly owner?: string }): boolean => {
    const named = Array.isArray(sources) ? (sources as unknown[]) : [];
    return named.length === 0 || named.includes(entity) || (!!owner && named.includes(owner));
  };

/**
 * Whether a list leaves nothing of the card out. A calendar in two profiles can be shown for one of
 * them alone, so every calendar shown is not every event.
 *
 * @param entries - The card's calendars as the editor holds them
 * @param sources - `year.sources` as written
 * @returns True where no entry is left out
 */
export const showsEverything = (
  entries: ReadonlyArray<{ readonly entity: string; readonly owner?: string }>,
  sources: unknown,
): boolean => entries.every(isNamed(sources));

/**
 * The list once a calendar is checked or unchecked. Everything is what no list says; a profile's
 * name stays while all of its calendars do, and what names no calendar of the card stays as written.
 *
 * @param entries - The card's calendars as the editor holds them
 * @param sources - `year.sources` as written
 * @param id - The calendar
 * @returns The list, or undefined for every calendar
 */
export function sourcesAfter(
  entries: ReadonlyArray<{ readonly entity: string; readonly owner?: string }>,
  sources: unknown,
  id: string,
): unknown[] | undefined {
  const shown = yearCalendars(entries, sources);
  const next = shown.includes(id) ? shown.filter((each) => each !== id) : [...shown, id];
  const every = [...new Set(entries.map(({ entity }) => entity))];
  const written = Array.isArray(sources) ? (sources as unknown[]) : [];
  const of = (owner: unknown) =>
    entries.filter((entry) => entry.owner === owner).map(({ entity }) => entity);
  const unknown = written.filter(
    (each) => !every.includes(each as string) && of(each).length === 0,
  );
  const kept = written.filter(
    (each) =>
      unknown.includes(each) ||
      next.includes(each as string) ||
      (of(each).length > 0 && of(each).every((entity) => next.includes(entity))),
  );
  const said = yearCalendars(entries, kept.length > 0 ? kept : [undefined]);
  const list = [...kept, ...every.filter((each) => next.includes(each) && !said.includes(each))];
  return unknown.length === 0 && showsEverything(entries, list) ? undefined : list;
}

/**
 * The calendars of a configuration as the two above read them.
 *
 * @param entities - `entities` as the editor holds it
 * @returns Each entry's calendar and the profile it stands under
 */
export const sourceEntries = (
  entities: unknown,
): ReadonlyArray<{ readonly entity: string; readonly owner?: string }> =>
  (Array.isArray(entities) ? (entities as unknown[]) : []).flatMap((entry) => {
    if (typeof entry === 'string') return [{ entity: entry }];
    if (!isConfigBlock(entry) || typeof entry.entity !== 'string') return [];
    const owner = entry[OWNER];
    return [{ entity: entry.entity, ...(typeof owner === 'string' && { owner }) }];
  });
