/**
 * What Quick Setup's review lists beside the answers: every other setting Apply writes, each with the
 * page it is changed on afterward, and the configuration as YAML.
 *
 * Read from Stored Settings' own groups (`audit.ts`) and the page registry (`pages.ts`), so a setting
 * that moves to another page is named there without a word changed here.
 *
 * Free of Lit and the DOM.
 */

import { type AuditGroup, type AuditLine, auditGroups, ownedPage } from './audit';
import type { FieldId } from './field-index';
import { editorPageOf } from './pages';
import { scopeOf } from './workspace';
import * as Config from '../../config/config';
import type * as Types from '../../config/types';
import { isConfigBlock } from '../../utils/helpers';

/** Where a setting is changed later: the string keys of its place, outermost first. */
export type Place = ReadonlyArray<string>;

/** One setting Apply writes, with its place. */
export interface Written {
  readonly line: AuditLine;
  readonly group: AuditGroup;
  readonly place: Place;
}

/** The lines the review's own rows say, each by the start of its path. */
const SAID: ReadonlyArray<string> = [
  'title',
  'weather_entity',
  'view',
  'narrow',
  'toolbar',
  'event_tap_action',
  'day_tap_action',
  'tap_action',
  'event_hold_action',
];

/**
 * Where a field is changed: its section of the overview and its page.
 *
 * @param field - The field
 * @returns Its place, or none for a field no page draws
 */
export const placeOf = (field: FieldId): Place => editorPageOf(field);

/**
 * Where the layout a card opens in is chosen.
 *
 * @returns The place
 */
export const startPlace = (): Place => editorPageOf('card:starting_layout');

/** Whether a row of the review says a line: a control's own form, such as chips, no row does. */
const isSaid = ({ path, value }: AuditLine, asked: ReadonlyArray<string>): boolean =>
  (SAID.includes(path[0]) && !(path[0] === 'toolbar' && typeof value === 'string')) ||
  asked.includes(path[0]) ||
  asked.includes(path.join('.'));

/** A line's place: its page, under the layout it is written for. */
function placeOfLine(line: AuditLine, group: AuditGroup): Place {
  if (line.field === undefined) return ownedPage(line.path.join('.'));
  const layout =
    group.kind === 'agenda'
      ? 'view.option.agenda.label'
      : group.kind === 'layout'
        ? `view.option.${scopeOf(group.workspace)}.label`
        : 'layouts.defaults';
  return editorPageOf(line.field, layout);
}

/**
 * Every setting a configuration writes that no row of the review says: what the example brings beside
 * the answers, and what the card keeps. Calendars and Home Assistant's own lines are not among them.
 *
 * @param built - What Apply writes, in the editor's working form
 * @param asked - The keys, or whole paths, the rows say only in some stories
 * @returns The settings, those of one place together, in the order the pages come
 */
export function otherWritten(
  built: Readonly<Record<string, unknown>>,
  asked: ReadonlyArray<string> = [],
): Written[] {
  const lines = auditGroups({
    raw: built,
    config: { ...Config.DEFAULT_CONFIG, ...built } as unknown as Types.Config,
    entryKeys: [],
    byLayout: true,
  })
    .filter(({ kind }) => ['whole', 'card', 'agenda', 'layout', 'full_size'].includes(kind))
    .flatMap((group) =>
      group.lines
        .filter((line) => !isSaid(line, asked))
        .map((line) => ({ line, group, place: placeOfLine(line, group) })),
    );
  const places = [...new Set(lines.map(({ place }) => place.join()))];
  return places.flatMap((each) => lines.filter(({ place }) => place.join() === each));
}

const RESERVED = /^(?:true|false|yes|no|on|off|null|y|n|~)$/i;
/**
 * Text YAML reads as text with no quotes: a word, a phrase, an entity id or a card's type, whose colon
 * no space follows, or a size like `4px`.
 */
const PLAIN =
  /^(?:[\p{L}_](?:[\p{L}\p{N}_ .,/()&-]|:(?! ))*[\p{L}\p{N}_.)]|\p{L}|\d+(?:\.\d+)?(?:px|em|rem|vh|vw|%))$/u;

const scalar = (value: unknown): string => {
  if (typeof value !== 'string') return JSON.stringify(value) ?? 'null';
  if (/[\n\r\t]/.test(value)) return JSON.stringify(value);
  return PLAIN.test(value) && !RESERVED.test(value) ? value : `'${value.replace(/'/g, "''")}'`;
};

/**
 * A configuration as YAML text, as the code editor shows it: two spaces a level, text in quotes only
 * where YAML would read it as something else.
 *
 * @param value - The configuration, or a value inside it
 * @param indent - How far it stands in
 * @returns The text, without a line break at its end
 */
export function yamlText(value: unknown, indent = ''): string {
  if (Array.isArray(value)) {
    return (value as unknown[])
      .map((item) => {
        const text = isBlock(item)
          ? yamlText(item, `${indent}  `).trimStart()
          : scalarOrEmpty(item);
        return `${indent}- ${text}`;
      })
      .join('\n');
  }
  return Object.entries(value as Record<string, unknown>)
    .filter(([, inner]) => inner !== undefined)
    .map(([key, inner]) =>
      isBlock(inner)
        ? `${indent}${scalar(key)}:\n${yamlText(inner, `${indent}  `)}`
        : `${indent}${scalar(key)}: ${scalarOrEmpty(inner)}`,
    )
    .join('\n');
}

const isBlock = (value: unknown): boolean =>
  Array.isArray(value)
    ? value.length > 0
    : isConfigBlock(value) && Object.values(value).some((each) => each !== undefined);

const scalarOrEmpty = (value: unknown): string =>
  Array.isArray(value) ? '[]' : isConfigBlock(value) ? '{}' : scalar(value);
