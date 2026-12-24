/**
 * Keep a grid block's event weather from breaking inside a word.
 *
 * The weather row's chips (temperature, UV index, condition) wrap between their words, so a
 * block a little narrower than the row draws "4° · Partly" over "cloudy". A word wider than the
 * block's line has nowhere to go but through itself, and the row used to break it there: a tall
 * block in a narrow lane drew "Par / tly / clo / udy" and "Clo / ud / y", one fragment a line,
 * and under `weather.event.max_lines` a dot and an ellipsis with no word at all. Grid draws a
 * block's text whole or not at all ("What a Block Shows" in docs/features/grid-view.md), and a
 * title word too wide for its block is cut with "…" rather than broken. A condition is not cut
 * either, since "Partly cl…" says less than the icon beside it, so the row gives things up in
 * order instead, as the time row does: first the condition's words, which the icon already
 * states, then the UV index, then the whole row. The temperature goes only with the row, so
 * turning the UV index on never costs a narrow lane the temperature it showed without it.
 *
 * In grid the row no longer breaks inside a word (styles/grid.ts), so a word too wide for its line
 * runs past it, and that is what is measured: each chip's line boxes against the line's. A
 * chip's line boxes take in the separator dot that opens it, so a temperature and its dot that
 * cannot share a line count as well. Width alone decides it; the height pass still owns whether
 * the row the width leaves fits the block.
 */
import { inlineContentBox } from './content-box';

/** Where a row's line boxes may run past the line before it counts, as the title fit allows. */
const PRECISION = 1 / 64;

/**
 * What a block leaves out of its weather row, set on the row by `fitGridWeather` and removed at
 * the start of every pass: the chips named in it (`condition`, `uv`), or `none`, the whole row.
 */
export const GRID_WEATHER_FIT = 'data-grid-weather-fit';

/** The chips a row gives up before the row itself, first to last, and the token for each. */
const LADDER = [
  { token: 'condition', selector: '.weather-condition' },
  { token: 'uv', selector: '.weather-uv-index' },
] as const;

/** A block's weather row and the box its chips are laid out in. */
export interface GridWeatherTarget {
  row: HTMLElement;
  text: HTMLElement;
}

/**
 * Read a block's event weather row, if it draws one.
 *
 * @param content - The block's disclosed content
 * @returns The row's nodes, or `null` when the block has no weather row with chips
 */
export function gridWeatherTarget(content: HTMLElement): GridWeatherTarget | null {
  const row = content.querySelector<HTMLElement>('.event-weather');
  const text = row?.querySelector<HTMLElement>('.event-weather-text');
  return row && text ? { row, text } : null;
}

/**
 * Whether one of the row's chips runs past the line it is laid out in, which a word wider
 * than the line does once the row may not break inside it.
 *
 * @param target - The row, as `gridWeatherTarget` reads it
 * @returns Whether a chip is wider than its line
 */
export function gridWeatherOverflows(target: GridWeatherTarget): boolean {
  // A line with no width, in a block no wider than the icon's indent, holds no chip at all: every
  // chip drawn runs past it, so it is measured like any other and the row reaches `none`.
  const line = inlineContentBox(target.text);
  return Array.from(target.text.children).some((chip) =>
    Array.from(chip.getClientRects()).some((rect) => {
      const box = inlineContentBox(chip, rect);
      return box.right > line.right + PRECISION || box.left < line.left - PRECISION;
    }),
  );
}

/**
 * Fit every block's weather row across its line: leave chips out, condition first, while one is
 * wider than the line, and the row where one still is without them.
 *
 * Batched: each rung writes every row that climbs it, then reads them all, so the whole card
 * costs a layout a rung rather than one a block. A row the block does not draw at this height
 * is left alone, since nothing of it is laid out to measure.
 *
 * @param targets - The weather rows of the blocks being fitted
 */
export function fitGridWeather(targets: ReadonlyArray<GridWeatherTarget>): void {
  for (const { row } of targets) row.removeAttribute(GRID_WEATHER_FIT);
  let tooWide = targets
    .filter(({ row }) => row.getClientRects().length > 0)
    .filter(gridWeatherOverflows);
  const left = new Map<GridWeatherTarget, string[]>();
  for (const { token, selector } of LADDER) {
    const dropping = tooWide.filter(({ text }) => text.querySelector(selector));
    for (const target of dropping) {
      const tokens = [...(left.get(target) ?? []), token];
      left.set(target, tokens);
      target.row.setAttribute(GRID_WEATHER_FIT, tokens.join(' '));
    }
    tooWide = tooWide.filter(
      (target) => !dropping.includes(target) || gridWeatherOverflows(target),
    );
  }
  for (const { row } of tooWide) row.setAttribute(GRID_WEATHER_FIT, 'none');
}
