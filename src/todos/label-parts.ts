/**
 * A label's parts as written, read alike for calendars and lists (backlog item 821): a single
 * value, or a list of parts in drawing order, where a string part keeps its old meaning (text, an
 * emoji, an icon, a picture, decided by its value) and a tag is an object part, `{ tag: Work }`.
 * A single value is a tag where `label_type: tag` says so.
 *
 * Under src/todos/ so `todos.js` reads a list's label with the very parser the card reads a
 * calendar's with (`rollup.config.mjs` › `todosGraph`); `utils/helpers.ts` re-exports it.
 */

/** A tag part of a label written as a list. */
export interface TagPart {
  readonly tag: string;
}

/** One part of a label written as a list. */
export type WrittenLabelPart = string | TagPart;

/** A `label` as the card keeps it: a single value, or its parts. */
export type WrittenLabel = string | WrittenLabelPart[];

/** One part as drawn: its text or value, and whether it is a tag. */
export interface LabelPart {
  readonly value: string;
  readonly tag: boolean;
}

/**
 * Whether a part is a tag with text to draw.
 *
 * @param value - A part as written
 * @returns True for `{ tag: <non-empty text> }`
 */
export function isTagPart(value: unknown): value is TagPart {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as { tag?: unknown }).tag === 'string' &&
    (value as { tag: string }).tag.trim() !== ''
  );
}

/**
 * A `label` as the card reads it: a non-empty string, or a list of its parts that draw, string or
 * tag, which may be empty. Anything else is no label.
 *
 * @param value - `label` as written
 * @returns The label, or undefined
 */
export function readLabel(value: unknown): WrittenLabel | undefined {
  if (typeof value === 'string') return value === '' ? undefined : value;
  if (!Array.isArray(value)) return undefined;
  return (value as unknown[]).filter(
    (part): part is WrittenLabelPart =>
      (typeof part === 'string' && part !== '') || isTagPart(part),
  );
}

/**
 * A label's parts, in drawing order: a single value is one part, a tag where `labelType` is
 * `tag`; a list is each of its parts that draws. Anything else draws nothing.
 *
 * @param label - `label` as written
 * @param labelType - `label_type` as written
 * @returns The parts, empty where there is nothing to draw
 */
export function labelPartsOf(label: unknown, labelType?: unknown): LabelPart[] {
  const tagged = labelType === 'tag';
  const read = readLabel(label);
  if (read === undefined) return [];
  if (typeof read === 'string') return [{ value: read, tag: tagged }];
  return read.map((part) =>
    typeof part === 'string' ? { value: part, tag: tagged } : { value: part.tag.trim(), tag: true },
  );
}
