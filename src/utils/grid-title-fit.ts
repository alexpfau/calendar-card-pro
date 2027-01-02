/**
 * Layout-boundary measurements for scrolling labels and Grid's timed title disclosure.
 *
 * Only compact titles use zoom: scaling the existing group preserves authored CSS units,
 * independently sized labels, fixed leading, and image proportions without compounding em.
 * All preparation and candidate writes are batched; no font-step loop forces layout.
 *
 * A title's words, the title, its summary and its row keep room at their inline edges for glyphs
 * that lean past them ("Marks above and below the line" in styles.ts). Wherever one of those boxes
 * is compared with text, labels or the room on a line, it is read by its content box.
 */

import { inlineContentBox } from './content-box';
import { GRID_FIT_TOLERANCE_PX } from './grid-detail-fit';
import { splitTitleWords, titleDirection } from './title-words';

const PRECISION = 1 / 64;
const FLOOR = 10;
/**
 * Runtime state the normal title passes below write over the rendered title. Each is read
 * only by stylesheet rules gated off in the measuring, compact and blank modes, and
 * resetGridTitle removes all of it at the start of every pass, so none outlives the layout
 * it was measured against.
 */
const LABEL_RUN = '--calendar-card-grid-title-label-run';
const CUT_ROOM = '--calendar-card-grid-title-cut-room';
const FIT_LINES = '--calendar-card-grid-title-fit-lines';
const CUT = 'data-grid-title-cut';
const LINES = 'data-grid-title-lines';
/**
 * A text label kept to one line and cut short: one the line broke inside a word (cutGridLabels),
 * one too wide to show alone in a lane even at the smallest size, or one that would leave a title on
 * one line no start (fitCompactGridTitles). Its value is the direction it reads in where that is not
 * the card's, for the stylesheet to cut it at its own end.
 */
const LABEL_CUT = 'data-grid-label-cut';
/**
 * A label left out: a text one of a block showing its labels alone, beside a picture or an icon, or
 * a text one or a private event's lock where the title has no room beside it.
 */
const LABEL_OMITTED = 'data-grid-label-omitted';
/**
 * A blank block in a lane that shows its labels where it has no room for a title
 * (fitCompactGridTitles). Set on the block alongside data-grid-title-fit='blank', which it
 * leaves in place, so everything that treats a blank block as having no title still does.
 */
const LABELS_ALONE = 'data-grid-title-labels';
const Segmenter = (
  Intl as typeof Intl & {
    Segmenter?: new (
      locale?: string,
      options?: { granularity: 'grapheme' },
    ) => { segment(value: string): Iterable<{ segment: string; index: number }> };
  }
).Segmenter;
const GRAPHEMES = Segmenter ? new Segmenter(undefined, { granularity: 'grapheme' }) : null;
const MEASUREMENT_RANGES = new WeakMap<Document, Range>();

interface Bounds {
  top: number;
  bottom: number;
}

interface TextRun {
  node: Node;
  start: number;
  text: string;
  rects: DOMRect[];
}

export interface GridTitleTarget {
  block: HTMLElement;
  disclosure: HTMLElement;
  summary: HTMLElement;
  row: HTMLElement;
  title: HTMLElement;
  previousMode: string | undefined;
}

interface CompactMeasurement {
  target: GridTitleTarget;
  font: number;
  textFonts: number[];
  height: number;
  available: number;
  shift: number;
  textFits: boolean;
  readable: boolean;
  /**
   * A calendar label, every label inside the summary across, every picture laid out, and every
   * label cut short still showing its first character and an ellipsis.
   */
  labelsFit: boolean;
}

/**
 * Select the largest one-CSS-pixel reduction that fits, including the terminal 10px floor.
 * A deliberately smaller font is never enlarged or reduced.
 */
export function selectGridTitleFont(
  configured: number,
  measuredHeight: number,
  availableHeight: number,
): number | null {
  if (
    ![configured, measuredHeight, availableHeight].every(Number.isFinite) ||
    configured <= 0 ||
    measuredHeight <= 0 ||
    availableHeight <= 0
  ) {
    return null;
  }
  if (measuredHeight <= availableHeight) return configured;
  const minimum = Math.min(configured, FLOOR);
  const ceiling = (configured * availableHeight) / measuredHeight;
  if (ceiling < minimum) return null;
  return Math.max(minimum, configured - Math.ceil(configured - ceiling));
}

/** The adjacent authored-font step, including a nonintegral last step down to the floor. */
export function adjacentGridTitleFont(font: number, candidate: number, larger: boolean): number {
  const steps = Math.ceil(font - candidate - 1e-7);
  return larger ? font - Math.max(0, steps - 1) : Math.max(Math.min(font, FLOOR), font - steps - 1);
}

/**
 * Lowest title step that also protects every text/emoji label's font floor.
 * An already smaller text part keeps its authored size, so it forbids group reduction.
 */
export function minimumGridTitleFont(font: number, textFonts: number[]): number | null {
  if (
    ![font, ...textFonts].every((value) => Number.isFinite(value) && value > 0) ||
    !textFonts.length
  ) {
    return null;
  }
  const scale = Math.max(...textFonts.map((size) => Math.min(size, FLOOR) / size));
  const minimum = font * scale;
  if (minimum <= Math.min(font, FLOOR) + 1e-7) return Math.min(font, FLOOR);
  return font - Math.floor(font - minimum + 1e-7);
}

/**
 * The prefix through the first useful grapheme, not a combining mark or an ellipsis alone.
 * Engines without segmentation must fit the entire title rather than split a grapheme.
 */
export function gridTitlePrefix(text: string): string {
  const trimmed = text.trim();
  if (!/[\p{L}\p{N}\p{S}]/u.test(trimmed)) return '';
  if (!GRAPHEMES) return trimmed;
  for (const { segment, index } of GRAPHEMES.segment(trimmed)) {
    if (/[\p{L}\p{N}\p{S}]/u.test(segment)) {
      return trimmed.slice(0, index + segment.length);
    }
  }
  return '';
}

/**
 * Where the useful prefix ends in a title laid out across several text nodes.
 *
 * Grid draws each word of a static title as its own element, so a title arrives as one run
 * per word and the first run alone is not the title: a lone dash in front of the first word
 * (`– Team sync`) has no useful grapheme, and reading only that run would call the whole
 * title unreadable and blank it. The prefix runs from the first run's start to the first
 * useful grapheme in any run. Engines without segmentation keep their rule of fitting the
 * entire title, which is now every run.
 *
 * @param texts - Each run's trimmed text, in order
 * @returns The run the prefix ends in and its length within that run, or `null` when no run
 *   holds a useful grapheme
 */
export function gridTitleUsefulPrefix(
  texts: readonly string[],
): { run: number; length: number } | null {
  if (!GRAPHEMES) {
    const last = texts.length - 1;
    return texts.some((text) => gridTitlePrefix(text) !== '')
      ? { run: last, length: texts[last].length }
      : null;
  }
  for (const [run, text] of texts.entries()) {
    const prefix = gridTitlePrefix(text);
    if (prefix) return { run, length: prefix.length };
  }
  return null;
}

/** Require useful title text after every unshortened label, plus the ellipsis when needed. */
export function gridTitleHasUsefulWidth(
  available: number,
  full: number,
  prefix: number,
  ellipsis: number,
): boolean {
  return (
    [available, full, prefix, ellipsis].every(Number.isFinite) &&
    available > 0 &&
    prefix > 0 &&
    (full <= available || prefix + ellipsis <= available)
  );
}

/** Reset only the transient Grid treatment; authored styles and label nodes stay intact. */
export function resetGridTitle(target: GridTitleTarget): void {
  delete target.block.dataset.gridTitleFit;
  target.block.removeAttribute(LABELS_ALONE);
  target.summary.style.removeProperty('--calendar-card-grid-title-scale');
  target.summary.style.removeProperty(LABEL_RUN);
  target.summary.style.removeProperty(FIT_LINES);
  target.summary.removeAttribute(LINES);
  target.row.style.removeProperty('--calendar-card-grid-title-shift');
  for (const word of Array.from(target.summary.querySelectorAll<HTMLElement>(`[${CUT}]`))) {
    word.removeAttribute(CUT);
    word.style.removeProperty(CUT_ROOM);
  }
  for (const label of Array.from(
    target.summary.querySelectorAll(`[${LABEL_CUT}], [${LABEL_OMITTED}]`),
  )) {
    label.removeAttribute(LABEL_CUT);
    label.removeAttribute(LABEL_OMITTED);
  }
}

/** Read the existing timed title nodes, excluding banners and overflow placeholders. */
export function gridTitleTarget(block: HTMLElement): GridTitleTarget | null {
  const disclosure = block.querySelector<HTMLElement>('.grid-event-disclosure');
  const summary = disclosure?.querySelector<HTMLElement>('.summary');
  const row = disclosure?.querySelector<HTMLElement>('.summary-row');
  const title = summary?.querySelector<HTMLElement>('.event-title');
  return disclosure && summary && row && title
    ? { block, disclosure, summary, row, title, previousMode: block.dataset.gridTitleFit }
    : null;
}

function measurementRange(document: Document): Range {
  let range = MEASUREMENT_RANGES.get(document);
  if (!range) {
    range = document.createRange();
    MEASUREMENT_RANGES.set(document, range);
  }
  return range;
}

function parkRange(range: Range, document: Document): void {
  range.setStart(document, 0);
  range.collapse(true);
}

/** The nearest ancestor that lays the text out in line boxes, rather than an inline box. */
function lineContainer(node: Node): Element | null {
  for (let element = node.parentElement; element; element = element.parentElement) {
    const display = getComputedStyle(element).display;
    if (display !== 'inline' && display !== 'contents') return element;
  }
  return null;
}

/**
 * A line container's box as it is laid out. A title that clamps keeps room above its first line
 * for the marks some scripts stack there: padding inside its cut, given back by a negative top
 * margin of the same size ("Marks above and below the line" in styles.ts). No line sits in that
 * room, so it is taken off here, and a first line is trimmed to its own top as it was before.
 */
function laidOutBox(element: Element): DOMRect {
  const rect = element.getBoundingClientRect();
  const style = getComputedStyle(element);
  const room = -Math.min(0, px(style.marginTop));
  if (room === 0) return rect;
  const height = px(style.height);
  const borderBox =
    height > 0
      ? height +
        (style.boxSizing === 'border-box'
          ? 0
          : px(style.paddingTop) +
            px(style.paddingBottom) +
            px(style.borderTopWidth) +
            px(style.borderBottomWidth))
      : 0;
  const scale = borderBox > 0 ? rect.height / borderBox : 1;
  return new DOMRect(rect.left, rect.top + room * scale, rect.width, rect.height - room * scale);
}

/**
 * A text rectangle is the font's content area, not its line box. Where line-height is below
 * ascent plus descent, the content area pokes out above and below its line: 12px Roboto
 * measures 15px in a 14.4px line in Firefox, so every first line starts 0.3px above its own
 * box, and an emoji's fallback font adds a pixel below. Fonts with taller metrics, such as
 * Noto Sans, do the same in every engine. That band belongs to no line box, the title's own
 * overflow clip already cuts it, and it scales with the font, so it is not a clipped title.
 * Trim a rectangle to its line container, but only one whose center lies inside it: a line
 * clamped away or pushed out of its container keeps its full rectangle and still fails.
 */
function lineBox(rect: DOMRect, container: DOMRect | undefined): DOMRect {
  if (!container) return rect;
  const center = (rect.top + rect.bottom) / 2;
  if (center < container.top || center > container.bottom) return rect;
  const top = Math.max(rect.top, container.top);
  const bottom = Math.min(rect.bottom, container.bottom);
  return top === rect.top && bottom === rect.bottom
    ? rect
    : new DOMRect(rect.left, top, rect.width, bottom - top);
}

// A live Range participates in later DOM mutations until collected. Reuse one cursor and
// return rectangle snapshots, then park it outside the card so it cannot retain a removed card.
function textRuns(element: Element): TextRun[] {
  const document = element.ownerDocument;
  const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
  const runs: TextRun[] = [];
  const range = measurementRange(document);
  try {
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      const text = node.textContent ?? '';
      const start = text.search(/\S/u);
      if (start < 0) continue;
      range.setStart(node, start);
      range.setEnd(node, text.trimEnd().length);
      const container = lineContainer(node);
      runs.push({
        node,
        start,
        text: text.slice(start).trimEnd(),
        rects: Array.from(range.getClientRects(), (rect) =>
          lineBox(rect, container ? laidOutBox(container) : undefined),
        ),
      });
    }
    return runs;
  } finally {
    parkRange(range, document);
  }
}

/** Width from the first run's start through the useful prefix; see gridTitleUsefulPrefix. */
function prefixWidth(runs: TextRun[]): number {
  const first = runs[0];
  const end = gridTitleUsefulPrefix(runs.map((run) => run.text));
  const document = first?.node.ownerDocument;
  if (!first || !end || !document) return 0;
  const last = runs[end.run];
  const range = measurementRange(document);
  try {
    range.setStart(first.node, first.start);
    range.setEnd(last.node, last.start + end.length);
    return range.getBoundingClientRect().width;
  } finally {
    parkRange(range, document);
  }
}

/**
 * Width of a single-line title, spaces between its words included.
 *
 * One run is summed by its rectangles, as it always was. Several runs are measured as one
 * range from the first to the last, because the spaces between words are text nodes of
 * their own that textRuns skips, and summing the words alone would call a title that
 * overflows by its spaces a fit. Only ever asked of a title laid out on one line.
 */
function runsWidth(runs: TextRun[]): number {
  const first = runs[0];
  const last = runs[runs.length - 1];
  const document = first?.node.ownerDocument;
  if (runs.length <= 1 || !document) {
    return runs.flatMap((run) => run.rects).reduce((width, rect) => width + rect.width, 0);
  }
  const range = measurementRange(document);
  try {
    range.setStart(first.node, first.start);
    range.setEnd(last.node, last.start + last.text.length);
    return range.getBoundingClientRect().width;
  } finally {
    parkRange(range, document);
  }
}

/**
 * A label's rectangles: a text label's glyphs, line by line, or the box of anything else. A text
 * label cut short (cutGridLabels) is its box, since its text runs on past the clip it draws. A
 * picture drawn at no width, as WebKit draws one that failed to load and has no alt text, shows
 * nothing, so it has none.
 */
function labelBoxes(label: Element): DOMRect[] {
  if (label.hasAttribute(LABEL_CUT)) return [inlineContentBox(label)];
  if (label.localName === 'img') {
    return Array.from(label.getClientRects()).filter((rect) => rect.width > 0);
  }
  return label.matches('.calendar-label')
    ? textRuns(label).flatMap((run) => run.rects)
    : Array.from(label.getClientRects());
}

function labelRects(target: GridTitleTarget): DOMRect[] {
  return Array.from(target.summary.children).flatMap((label) =>
    label === target.title ? [] : labelBoxes(label),
  );
}

/**
 * Whether a text label holds a word wider than its line, which the line can only break inside.
 *
 * Its words are split as a title's are (splitTitleWords): at spaces, and after a hyphen inside
 * a compound, with runs in scripts written without spaces left out, since those wrap between
 * their characters by design. So "Anna-Lena" wrapping at its hyphen, a Han name wrapping
 * between characters, and a word the browser hyphenated where it would fit a line of its own
 * are all left as they were; only a word that cannot fit any line counts.
 *
 * @param label - A text label
 * @param line - The width of the summary's line
 * @returns Whether one of its words is wider than the line
 */
function hasWordWiderThanLine(label: Element, line: number): boolean {
  const range = measurementRange(label.ownerDocument);
  try {
    return textRuns(label).some(({ node, start, text }) => {
      let offset = start;
      return splitTitleWords(text).some(({ kind, text: part }) => {
        const from = offset;
        offset += part.length;
        if (kind !== 'word') return false;
        range.setStart(node, from);
        range.setEnd(node, offset);
        const width = Array.from(range.getClientRects()).reduce((sum, rect) => sum + rect.width, 0);
        return width > line + PRECISION;
      });
    });
  } finally {
    parkRange(range, label.ownerDocument);
  }
}

/**
 * Keeps a text label from breaking inside a word: a word too wide for its line is cut short
 * with "…", as a title word is.
 *
 * A text label is plain text in the title's line, where the summary breaks any word too wide
 * for its line, so in a narrow block "David" read "Davi / d". A title word is a box of its own,
 * never broken and cut with its own ellipsis when it is too wide ("Quarte… / review"), and a
 * label now follows the same rule: "Da…", or "Anna / Works…" for "Anna Workshop", with the title
 * on the line below. A label whose words all fit a line is left as it is, however it wraps, so
 * the card it is on is drawn as it was. Emoji, pictures and icons are boxes the line never breaks
 * inside. A scrolling title's labels are left out where they keep a row of their own beside it,
 * which reserveScrollingLabelWidths fits; where it leaves them unreserved, the title moves to a
 * line below them (styles.ts) and they are cut as any others are.
 *
 * Reads every label, then writes every label. Runs on titles already reset, so each pass
 * measures every label as it lays out uncut.
 *
 * @param targets - The timed titles being fitted, already reset
 */
export function cutGridLabels(targets: GridTitleTarget[]): void {
  const cut = targets.flatMap((target) => {
    if (target.summary.matches('.summary-scroll[data-scroll-labels]')) return [];
    if (!titleRowEligible(target)) return [];
    const line = inlineContentBox(target.summary).width;
    return Array.from(target.summary.children).filter(
      (label) =>
        label !== target.title &&
        label.matches('.calendar-label:not(.label-emoji)') &&
        hasWordWiderThanLine(label, line),
    );
  });
  markLabels(cut, LABEL_CUT);
}

/**
 * Marks text labels as cut short, each with the direction it reads in where that is not the
 * card's: cut at the card's end instead, "Anna…" lost its first letters in a right-to-left card.
 * Or as left out. Reads every label, then writes every label.
 */
function markLabels(labels: readonly Element[], mark: Exclude<TextLabels, 'whole'>): void {
  const reads = labels.map((label) => {
    const own = mark === LABEL_CUT ? titleDirection(label.textContent ?? '') : undefined;
    return own && own !== getComputedStyle(label).direction ? own : '';
  });
  labels.forEach((label, index) => label.setAttribute(mark, reads[index]));
}

function union(bounds: Bounds[]): Bounds {
  return {
    top: Math.min(...bounds.map((box) => box.top)),
    bottom: Math.max(...bounds.map((box) => box.bottom)),
  };
}

function inside(bounds: Bounds, clip: Bounds): boolean {
  return bounds.top >= clip.top - PRECISION && bounds.bottom <= clip.bottom + PRECISION;
}

function px(value: string): number {
  return Number.parseFloat(value) || 0;
}

/** Whether the title row is shown at all; below the first rung it is display: none. */
function titleRowEligible(target: GridTitleTarget): boolean {
  return (
    getComputedStyle(target.row).getPropertyValue('--calendar-card-grid-title-eligible').trim() ===
    '1'
  );
}

/**
 * Whether every picture in the group is laid out at a size worth measuring: loaded; failed, which
 * keeps the box it has; or still loading in the square the stylesheet holds for it
 * (`.label-image`). One of another shape takes its own once it loads, and its load fits the block
 * again (`GridController._watchGridDisclosureFonts`). Only a picture still loading with no box at
 * all, as where a theme sizes it without that square, is waited for: measured, it would leave a
 * title in room its picture takes once it comes.
 */
function imagesReady(summary: HTMLElement): boolean {
  return Array.from(summary.querySelectorAll('img')).every(
    (image) => image.complete || image.getBoundingClientRect().width > 0,
  );
}

/** A label of words, which wraps where it is left to shrink. */
const WORD_LABEL = '.calendar-label:not(.label-emoji)';

/**
 * What a to-do's title has to spare, in px, before its line changes: this much more room before it
 * leaves the line below again, and this much less before a label kept whole gives way. A title that
 * moves measures a few millionths of a pixel off, so an exact limit would answer both ways at one
 * width.
 */
const TODO_RETURNS = 4;
const TODO_HOLDS = 0.5;

/**
 * Keeps a complete scrolling label run at natural width only when useful title text fits.
 *
 * WebKit may shrink even a short label to its automatically hyphenated min-content
 * width. Test the natural run as one batch, then leave longer runs on their existing
 * wrapping path. Native flex layout accounts for every label, gap, and authored unit.
 *
 * A to-do's title on a calendar day (`todos/row.ts`) is fitted here as an event's is, the parts
 * of its list's label inside an element without a box. An avatar, a priority and faces can stand
 * beside it as well, none of which gives way, so where even its shrunken label leaves it no
 * useful start it is marked `data-scroll-below`, and takes a line of its own under them, as in a
 * narrow Grid block.
 */
export function reserveScrollingLabelWidths(titles: Iterable<HTMLElement>): void {
  const targets = Array.from(titles).flatMap((title) => {
    const summary = title.parentElement;
    const fit = title.closest<HTMLElement>('.grid-event')?.dataset.gridTitleFit;
    if (
      !summary?.matches('.summary-scroll') ||
      fit === 'compact' ||
      fit === 'blank' ||
      fit === 'measuring'
    ) {
      return [];
    }
    const labels = Array.from(summary.children).flatMap((label) =>
      label === title ? [] : label.matches('.todo-label') ? Array.from(label.children) : [label],
    );
    const todo = title.matches('.todo-title-text');
    const reserved = summary.hasAttribute('data-scroll-labels');
    const spare = !todo
      ? 0
      : summary.hasAttribute('data-scroll-below')
        ? TODO_RETURNS
        : reserved
          ? -TODO_HOLDS
          : 0;
    if (todo) summary.removeAttribute('data-scroll-below');
    // A priority goes below with its title, so on its own it leaves nothing for a line above.
    const fits = (label: Element) =>
      todo ? !label.matches('.todo-priority') : label.matches(WORD_LABEL);
    if (!labels.some(fits)) {
      summary.removeAttribute('data-scroll-labels');
      return [];
    }
    return [{ title, summary, labels, todo, spare, reserved }];
  });
  if (!targets.length) return;

  const canvas = targets[0].title.ownerDocument.createElement('canvas').getContext('2d');
  /** Whether the labels fit and leave the title a useful start; undefined while unmeasurable. */
  const leavesTitle = ({ title, summary, labels, todo, spare }: (typeof targets)[number]) => {
    const style = getComputedStyle(summary);
    const borderBox =
      px(style.width) +
      (style.boxSizing === 'border-box'
        ? 0
        : px(style.paddingLeft) +
          px(style.paddingRight) +
          px(style.borderLeftWidth) +
          px(style.borderRightWidth));
    const bounds = summary.getBoundingClientRect();
    const scale = borderBox > 0 ? bounds.width / borderBox : 0;
    const left = bounds.left + (px(style.borderLeftWidth) + px(style.paddingLeft)) * scale;
    const right = bounds.right - (px(style.borderRightWidth) + px(style.paddingRight)) * scale;
    const titleBox = title.getBoundingClientRect();
    const viewportStyle = getComputedStyle(title);
    const runs = textRuns(title);
    const first = runs[0];
    const titleStyle = getComputedStyle(first?.node.parentElement ?? title);
    if (canvas) canvas.font = titleStyle.font || `${titleStyle.fontSize} ${titleStyle.fontFamily}`;
    const ellipsis = canvas
      ? (canvas.measureText('\u2026').width + px(titleStyle.letterSpacing)) * scale
      : Infinity;
    const titleInsets =
      (px(viewportStyle.paddingLeft) +
        px(viewportStyle.paddingRight) +
        px(viewportStyle.borderLeftWidth) +
        px(viewportStyle.borderRightWidth)) *
      scale;
    const labelsFit = labels.every((label) => {
      const rect = label.getBoundingClientRect();
      return rect.width > 0 && rect.left >= left - PRECISION && rect.right <= right + PRECISION;
    });
    if (!(scale > 0) || !imagesReady(summary)) return undefined;
    // A to-do's title is as wide as its words, so the room it leaves beside it is its own too.
    const line = [titleBox, ...labels.map((label) => label.getBoundingClientRect())];
    const free = todo
      ? PRECISION +
        right -
        left -
        Math.max(...line.map((rect) => rect.right)) +
        Math.min(...line.map((rect) => rect.left))
      : 0;
    return (
      labelsFit &&
      gridTitleHasUsefulWidth(
        titleBox.width - titleInsets + Math.max(0, free) - spare * scale,
        runsWidth(runs),
        prefixWidth(runs),
        ellipsis,
      )
    );
  };

  const reserved = new Set<HTMLElement>();
  const crowded: typeof targets = [];
  let measured = false;
  for (const { summary } of targets) summary.setAttribute('data-scroll-labels', '');
  try {
    for (const target of targets) {
      const leaves = leavesTitle(target);
      if (leaves) reserved.add(target.summary);
      else if (target.todo && leaves === false) crowded.push(target);
    }
    measured = true;
  } finally {
    for (const target of targets) {
      target.summary.toggleAttribute(
        'data-scroll-labels',
        measured ? reserved.has(target.summary) : target.reserved,
      );
    }
  }
  const below = crowded.filter((target) => leavesTitle(target) === false);
  for (const { summary } of below) summary.setAttribute('data-scroll-below', '');
}

function blockScale(block: HTMLElement): number {
  const height = px(getComputedStyle(block).height);
  return height > 0 ? block.getBoundingClientRect().height / height : 1;
}

function normalClip(target: GridTitleTarget): Bounds {
  const style = getComputedStyle(target.block);
  const rect = target.block.getBoundingClientRect();
  const scale = blockScale(target.block);
  const clip = {
    top: rect.top + (px(style.borderTopWidth) + px(style.paddingTop)) * scale,
    bottom: rect.bottom - (px(style.borderBottomWidth) + px(style.paddingBottom)) * scale,
  };

  // A cascaded block whose lower or trailing part another block covers keeps its text in
  // the rest, and a title is only "normal" if it fits there. See .grid-event-content-limited.
  if (target.block.classList.contains('grid-event-content-limited')) {
    const region = target.disclosure.getBoundingClientRect();
    return { top: Math.max(clip.top, region.top), bottom: Math.min(clip.bottom, region.bottom) };
  }

  return clip;
}

/**
 * Where a normal title can be seen: the block's text area, narrowed to the title row and to
 * the summary, whose box an authored clamp shortens.
 */
function titleWindow(target: GridTitleTarget): { visible: Bounds; summary: DOMRect } {
  const clip = normalClip(target);
  const row = target.row.getBoundingClientRect();
  const summary = target.summary.getBoundingClientRect();
  return {
    summary,
    visible: {
      top: Math.max(clip.top, row.top, summary.top),
      bottom: Math.min(clip.bottom, row.bottom, summary.bottom),
    },
  };
}

/**
 * Test the actual first title glyph row and all label fragments, not whole-event overflow.
 * Later wrapped lines are cutGridTitleLines's concern: by the time this runs, a title that
 * ran past its block has been cut back to the whole lines that fit.
 */
export function normalGridTitleFits(target: GridTitleTarget): boolean {
  if (!titleRowEligible(target) || !imagesReady(target.summary)) return false;
  const runs = textRuns(target.title);
  const first = runs[0]?.rects[0];
  if (!first || first.height <= 0) return false;
  const { visible, summary: box } = titleWindow(target);
  const summary = inlineContentBox(target.summary, box);
  const labels = labelRects(target);
  return (
    inside(first, visible) &&
    labels.every(
      (label) =>
        inside(label, visible) &&
        label.left >= summary.left - PRECISION &&
        label.right <= summary.right + PRECISION,
    )
  );
}

/** An element's content-box width in CSS pixels, unaffected by zoom or transforms above it. */
function contentWidth(element: HTMLElement): number {
  const style = getComputedStyle(element);
  return style.boxSizing === 'border-box'
    ? px(style.width) -
        px(style.paddingLeft) -
        px(style.paddingRight) -
        px(style.borderLeftWidth) -
        px(style.borderRightWidth)
    : px(style.width);
}

/** The width of "…" in an element's own font, in CSS pixels; infinite with no 2D context. */
function ellipsisWidth(canvas: CanvasRenderingContext2D | null, element: Element): number {
  if (!canvas) return Infinity;
  const style = getComputedStyle(element);
  canvas.font = style.font || `${style.fontSize} ${style.fontFamily}`;
  return canvas.measureText('\u2026').width + px(style.letterSpacing);
}

/**
 * The title's first word, when it is also the first thing the title draws. A title that
 * opens with a run of Han or kana has none: that run already breaks between its characters
 * beside a label, and the first word element further along is not where the title starts.
 * Thai and right-to-left titles have one, their first word, split off for this
 * (`splitTitleWords`).
 */
function leadingWord(title: HTMLElement): HTMLElement | null {
  const words = title.querySelector<HTMLElement>('.title-words');
  for (const node of Array.from(words?.childNodes ?? [])) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      return node === words?.firstElementChild && (node as Element).matches('.title-word')
        ? (node as HTMLElement)
        : null;
    }
    // Lit's comment markers sit among the words; only text can come before the first one.
    if (node.nodeType === Node.TEXT_NODE && node.textContent?.trim()) return null;
  }
  return null;
}

/**
 * Lets the first word of a labeled title start on the label's line.
 *
 * A word is never broken, so one wider than what is left beside the labels used to wrap
 * below them and leave the label alone on the first line, its title starting a line down.
 * Publishing the width the labels take lets the stylesheet narrow that one word to the
 * rest of the line, where it is cut with its own ellipsis instead: "Birth… / lunch".
 *
 * Measured rather than computed in CSS because nothing there knows the run's width: a
 * picture is as wide as its proportions make it, an emoji or a prose label is as wide as
 * its glyphs, and a merged row draws several labels. A label that wraps, or a run leaving
 * no room for the word's first character and an ellipsis, is left as it was; the title
 * cannot usefully start beside it.
 *
 * Reads every block, then writes every block, so the pass costs one layout however many
 * titles it touches.
 *
 * @param targets - The timed titles being fitted, already reset
 */
export function leadGridTitles(targets: GridTitleTarget[]): void {
  const candidates = targets.flatMap((target) => {
    const labels = Array.from(target.summary.children).filter((child) => child !== target.title);
    const word = leadingWord(target.title);
    return labels.length && word && !target.summary.matches('.summary-scroll')
      ? [{ target, labels, word }]
      : [];
  });
  if (!candidates.length) return;
  const canvas = document.createElement('canvas').getContext('2d');
  const runs = candidates.flatMap(({ target, labels, word }) => {
    if (!titleRowEligible(target) || !imagesReady(target.summary)) return [];
    const scale = blockScale(target.block);
    let run = 0;
    for (const label of labels) {
      const rects = label.getClientRects();
      if (rects.length !== 1 || rects[0].width <= 0) return [];
      const style = getComputedStyle(label);
      run += rects[0].width / scale + px(style.marginLeft) + px(style.marginRight);
    }
    const prefix = prefixWidth(textRuns(word)) / scale;
    const room = contentWidth(target.summary) - run;
    return prefix > 0 && prefix + ellipsisWidth(canvas, word) <= room + PRECISION
      ? [{ target, run }]
      : [];
  });
  for (const { target, run } of runs) target.summary.style.setProperty(LABEL_RUN, `${run}px`);
}

/** One thing the title line lays out: a label, a word element, or text the browser breaks. */
interface FlowItem {
  kind: 'label' | 'word' | 'text';
  node: Node;
  rects: DOMRect[];
}

/** The group's labels and title pieces in reading order, each with its line rectangles. */
function flowItems(target: GridTitleTarget): FlowItem[] {
  const items: FlowItem[] = Array.from(target.summary.children).flatMap((label) =>
    label === target.title
      ? []
      : [
          {
            kind: 'label' as const,
            node: label,
            rects: labelBoxes(label),
          },
        ],
  );
  for (const run of textRuns(target.title)) {
    const word = run.node.parentElement?.closest<HTMLElement>('.title-word');
    if (!word || !target.title.contains(word)) {
      items.push({ kind: 'text', node: run.node, rects: run.rects });
    } else if (items[items.length - 1]?.node !== word) {
      items.push({ kind: 'word', node: word, rects: [inlineContentBox(word)] });
    }
  }
  return items;
}

function middle(box: Bounds): number {
  return (box.top + box.bottom) / 2;
}

/**
 * Group rectangles into the line boxes they sit in, top to bottom.
 *
 * Counted from rectangles rather than from words, because a title in a script written
 * without spaces is one text run however many lines it takes, and a label shares the first
 * line with whatever follows it. A rectangle joins the line its middle falls inside, so a
 * word aligned middle beside a picture and one aligned top in the same line stay one line,
 * and an emoji poking a pixel past its line box does not start another.
 */
function lineBands(rects: DOMRect[]): Bounds[] {
  const bands: Bounds[] = [];
  for (const rect of rects.filter((box) => box.height > 0).sort((a, b) => a.top - b.top)) {
    const band = bands[bands.length - 1];
    if (band && middle(rect) <= band.bottom + PRECISION) {
      band.top = Math.min(band.top, rect.top);
      band.bottom = Math.max(band.bottom, rect.bottom);
    } else {
      bands.push({ top: rect.top, bottom: rect.bottom });
    }
  }
  return bands;
}

/** Horizontal space between two neighbors on one line, in either reading direction. */
function gapBetween(before: DOMRect, after: DOMRect): number {
  return Math.max(0, after.left - before.right, before.left - after.right);
}

interface TitleCut {
  target: GridTitleTarget;
  lines: number;
  word: HTMLElement | null;
  room: number;
}

/** The lines a title takes before the start time takes one. */
const LINES_BEFORE_TIME = 2;

/** What a title keeps under its text, in pixels, which gives way where a row needs it. */
const TITLE_GAP = 2;

/** Whether a box stands on a line. */
const onLine = (rect: Bounds, line: Bounds): boolean =>
  middle(rect) >= line.top - PRECISION && middle(rect) <= line.bottom + PRECISION;

/**
 * How many of a title's lines are drawn where the start time wants one: two come before the time,
 * any more after it, so a block that grows never trades its time for a third line. A countdown without
 * a clock comes after them all.
 *
 * @param target - The title
 * @param items - What its lines hold
 * @param bands - Its lines
 * @param lines - How many of them the block has room for
 * @returns As many, or fewer where that makes room for the time
 */
function linesBesideTime(
  target: GridTitleTarget,
  items: FlowItem[],
  bands: Bounds[],
  lines: number,
): number {
  if (lines <= LINES_BEFORE_TIME) return lines;
  const time = target.disclosure.querySelector<HTMLElement>('.time');
  // A countdown or a bar alone, as `show_time: false` leaves, says no start to make room for.
  if (!time?.querySelector('.time-actual')?.textContent?.trim()) return lines;
  const reads = time.getClientRects().length ? textRuns(time).flatMap((run) => run.rects) : [];
  if (reads.length === 0) return lines;
  // How far below the title's last line the time's first one ends, as both are laid out now: an
  // end or a countdown on a line of its own gives way before the time does.
  const row = target.row.getBoundingClientRect();
  const drawn = bands.filter((band) => middle(band) <= row.bottom);
  const wrapped = Math.max(...reads.map((rect) => rect.bottom)) - reads[0].bottom;
  const ends = time.getBoundingClientRect().bottom - wrapped;
  const under = ends - (drawn[drawn.length - 1]?.bottom ?? row.bottom);
  const clip = normalClip(target);
  const scale = blockScale(target.block);
  // In whole pixels, as the pass after this one reads the same heights (`gridContentOverflows`): by
  // fractions, a title lost a line to a time that had room.
  const room = Math.round((clip.bottom - clip.top) / scale) + GRID_FIT_TOLERANCE_PX;
  const fits = (line: Bounds): boolean =>
    Math.round((line.bottom + under - clip.top) / scale - TITLE_GAP) <= room;
  let kept = lines;
  while (kept > LINES_BEFORE_TIME && !fits(bands[kept - 1])) kept -= 1;
  const last = bands[kept - 1];
  const holdsTitle = items.some(
    (item) => item.kind !== 'label' && item.rects.some((rect) => onLine(rect, last)),
  );
  return holdsTitle && fits(last) ? kept : lines;
}

/**
 * Where a title running past its block has to stop, or null where every line fits.
 *
 * The visible lines are the whole line boxes inside both the block's text area and the
 * title's own box, which an authored title_max_lines has already shortened. Lines the clamp
 * hides still lay out below it, so a title the clamp cut is found here as well as one the
 * block cuts, and both end the same way.
 */
function measureTitleCut(
  target: GridTitleTarget,
  canvas: CanvasRenderingContext2D | null,
): TitleCut | null {
  if (
    target.summary.matches('.summary-scroll') ||
    !titleRowEligible(target) ||
    !imagesReady(target.summary)
  ) {
    return null;
  }
  const items = flowItems(target);
  const bands = lineBands(items.flatMap((item) => item.rects));
  const { visible } = titleWindow(target);
  let lines = 0;
  while (lines < bands.length && inside(bands[lines], visible)) lines += 1;
  lines = linesBesideTime(target, items, bands, lines);
  // No line fits: that is the compact fallback's case, decided after the detail rows.
  if (lines === 0 || lines === bands.length) return null;

  const last = bands[lines - 1];
  const onLast = (rect: DOMRect): boolean => onLine(rect, last);
  const title = items.filter((item) => item.kind !== 'label');
  let end = title.length - 1;
  while (end >= 0 && !title[end].rects.some(onLast)) end -= 1;
  // Labels alone on the last whole line: the title itself never starts.
  if (end < 0) return null;

  // A clamp, at a count that can only match or undercut an authored clamp. Matching one is not
  // a no-op: the clamp rule also drops the title's bottom padding, through which an unlabeled
  // title showed the top of the next line.
  const clamp = { target, lines, word: null, room: 0 };
  const scale = blockScale(target.block);
  const lineRects = items.flatMap((item) => item.rects.filter(onLast));
  const free =
    contentWidth(target.summary) * scale -
    (Math.max(...lineRects.map((rect) => rect.right)) -
      Math.min(...lineRects.map((rect) => rect.left)));
  const widthOnLast = (item: FlowItem): number =>
    item.rects.filter(onLast).reduce((sum, rect) => sum + rect.width, 0);
  const gapOnLast = (before: FlowItem | undefined, after: FlowItem): number => {
    const left = before?.rects.filter(onLast) ?? [];
    const right = after.rects.filter(onLast);
    return left.length && right.length ? gapBetween(left[left.length - 1], right[0]) : 0;
  };

  // A line ending in text is the clamp's, which shortens text by the character, provided the
  // text there, with the space before it and what is free, is wide enough for its ellipsis.
  // Short of that the clamp hides the word box in front instead, and a picture was left
  // beside a bare "…", so the cut goes back to that word below. A pixel to spare, because the
  // ellipsis is measured on a canvas in the text's own font while the clamp lays its own out
  // in the font of the box it clamps: a labeled title clamps on the summary, which is not
  // its weight, and the two came out 8.03px and 8.50px at 12px.
  if (title[end].kind === 'text') {
    let tail = free;
    let index = end;
    for (; index >= 0 && title[index].kind === 'text' && title[index].rects.some(onLast); index--) {
      tail += widthOnLast(title[index]) + gapOnLast(title[index - 1], title[index]);
    }
    const ellipsis = ellipsisWidth(canvas, title[end].node.parentElement ?? target.title);
    if (index < 0 || !title[index].rects.some(onLast) || tail >= (ellipsis + 1) * scale) {
      return clamp;
    }
  }

  // Walking back along the last line, every piece hidden after a candidate word hands back
  // its width and the space before it: that is the candidate's room. The first word with
  // room for its first character and an ellipsis carries the cut, and the stylesheet hides
  // every word and run after it. A run on the way is the clamp's instead, as at the line's
  // end, when it is wide enough to end in the clamp's ellipsis: the clamp shortens it by the
  // character and keeps it, where a cut on a word before it would hide it whole. Stepping
  // past such a run turned "Zoom 会議…" into "Zoom…" wherever the word after the run was
  // too short to carry the cut. The walk stays on the last line: a piece that began on an
  // earlier one ends it, so a cut never empties the line it is meant to end.
  let room = free;
  for (let index = end; index >= 0 && title[index].rects.some(onLast); index -= 1) {
    const item = title[index];
    room += widthOnLast(item);
    if (item.kind === 'text') {
      const ellipsis = ellipsisWidth(canvas, item.node.parentElement ?? target.title);
      if (room + gapOnLast(title[index - 1], item) >= (ellipsis + 1) * scale) return clamp;
    }
    if (item.kind === 'word' && title.slice(index + 1).every(hiddenByCut)) {
      const word = item.node as HTMLElement;
      const prefix = prefixWidth(textRuns(word));
      if (prefix > 0 && prefix + ellipsisWidth(canvas, word) * scale <= room + PRECISION) {
        // A hair under the measured room, so rounding can never make the word one fraction
        // too wide for its line and wrap it out of sight.
        return { target, lines, word, room: room / scale - PRECISION };
      }
    }
    room += gapOnLast(title[index - 1], item);
  }
  return clamp;
}

/** Whether the stylesheet hides a piece that follows a cut word: a word, or a wrapped run. */
function hiddenByCut(item: FlowItem): boolean {
  return item.kind === 'word'
    ? (item.node as Element).matches('.title-words > .title-word')
    : !!item.node.parentElement?.matches('.title-words > .title-run');
}

/**
 * Stops a title at the last whole line its block shows, ending that line in an ellipsis.
 *
 * A grid title wraps for as long as it has words, and the block's own overflow used to
 * stop it wherever the block happened to end: often through the middle of a line, with
 * nothing to say the title went on. Now the title shows only the line boxes that fit
 * whole, and the last of them ends in "…" when more title follows.
 *
 * A title split into words ends on a word: the words after it are hidden, and so are the
 * runs of Han, kana or Thai among them, and that word draws the ellipsis inside its own
 * clip, narrowed to the room left on its line, so it reads "Pediatrician…" and never wraps
 * out of sight. A line clamp cannot do this. Asked to end on a line of word boxes, it hides
 * the last one to make room for its ellipsis, which left a picture label beside a bare "…",
 * or draws the ellipsis past the edge and has it clipped. A line ending in text the browser
 * breaks itself, such a run or a right-to-left title, ends with a runtime line clamp
 * instead, which shortens text character by character as it should, but only where that
 * text is wide enough to give the clamp's ellipsis its room. Where it is not, as when
 * "Conference 会議室で…" leaves a sliver of the run beside the word, the cut goes back to
 * the word.
 *
 * This only ever shortens: the visible lines are measured inside any title_max_lines
 * clamp, so it never shows a line the configuration took away. It runs before the detail
 * rows are fitted, so they measure the title they will actually sit under, and a block in
 * which no line fits is left to the compact fallback. Scrolling titles are one line and
 * never reach it. Reads every block, then writes every block.
 *
 * @param targets - The timed titles being fitted, already reset and led
 */
export function cutGridTitleLines(targets: GridTitleTarget[]): void {
  if (!targets.length) return;
  const canvas = document.createElement('canvas').getContext('2d');
  const cuts = targets.flatMap((target) => {
    const cut = measureTitleCut(target, canvas);
    return cut ? [cut] : [];
  });
  for (const { target, lines, word, room } of cuts) {
    if (word) {
      word.setAttribute(CUT, '');
      word.style.setProperty(CUT_ROOM, `${room}px`);
    } else {
      target.summary.setAttribute(LINES, '');
      target.summary.style.setProperty(FIT_LINES, String(lines));
    }
  }
}

function centeredShift(target: GridTitleTarget): number | null {
  const clip = normalClip(target);
  const row = target.row.getBoundingClientRect();
  const glyphs = textRuns(target.summary).flatMap((run) => run.rects);
  const bounds = union([
    row,
    ...glyphs.filter((glyph) => inside(glyph, row)),
    ...labelRects(target),
  ]);
  if (!inside(bounds, clip)) return null;
  const shift = (clip.top + clip.bottom - bounds.top - bounds.bottom) / 2;
  // The caller offers a block whose detail rows are all invisible, which used to mean one
  // thing: the block was too short to reveal any. The time row now asks about width as well
  // as height, so a block can be tall and still disclose nothing — and centering one parks
  // its title in mid-air. The maintainer's capture was a two-hour block about 55px wide
  // whose two-line title sat with roughly 31px of clear space above and below it, which
  // reads as broken rather than as deliberate.
  //
  // So ask the block what the eye asks: is there conspicuous dead space? One line box of
  // the group's own text is the unit, because that is what the disclosure is denominated in
  // — every rung in the stylesheet is a count of rows — and because it is the only
  // scale-free answer. A pixel threshold would have to be recalibrated against
  // event_font_size, a theme's type scale and zoom, all three of which move a line box and
  // none of which move a constant. Shifting a group by less than one of its own lines is
  // the nudge a small block wants; more than that is space something could have occupied.
  //
  // Deliberately not asked: how wide the block is. That would mean restating the width
  // rung's own threshold in script, a second copy to keep in step, and it would answer only
  // for the time row — location, description and weather are withheld on height alone. Dead
  // space is one question that covers every reason a row is missing, including later ones.
  //
  // Refusing costs nothing worse than the top alignment a block with a visible time row
  // already gets: no shift is written, so no data-grid-title-fit is set, so the transform
  // keyed on that attribute never applies.
  const line = Math.max(0, ...glyphs.map((glyph) => glyph.height));
  if (Math.abs(shift) > line + PRECISION) return null;
  return shift / blockScale(target.block);
}

/**
 * Center complete title groups that nearly fill their block, without changing their
 * ordinary wrapping. A group with a line box or more of slack on each side is left where
 * it is; see centeredShift for why the block's height is not asked about directly.
 */
export function centerGridTitles(targets: GridTitleTarget[]): void {
  const measurements = targets.map((target) => ({ target, shift: centeredShift(target) }));
  for (const { target, shift } of measurements) {
    if (shift === null) continue;
    target.row.style.setProperty('--calendar-card-grid-title-shift', `${shift}px`);
    target.block.dataset.gridTitleFit = 'centered';
  }
}

/**
 * The scrolling titles a fitting pass may have resized, for the caller to measure again.
 *
 * A fitted (compact) title is laid out on a line of its own at a scale of its own, so one that
 * enters that mode, leaves it, or is fitted again has a width its last measurement did not
 * see. A title back from a blank block was never measured there. A blank block shows no title
 * and is left out; a title that was and stays normal or centered keeps its width.
 *
 * @param targets - The timed titles the pass fitted, each with the mode it had before
 * @returns The titles to measure again
 */
export function gridTitlesToRemeasure(targets: GridTitleTarget[]): HTMLElement[] {
  return targets.flatMap((target) => {
    const mode = target.block.dataset.gridTitleFit;
    const resized =
      mode === 'compact' || target.previousMode === 'compact' || target.previousMode === 'blank';
    return mode !== 'blank' && resized && target.title.classList.contains('title-scrollable')
      ? [target.title]
      : [];
  });
}

function measureCompact(
  target: GridTitleTarget,
  canvas: CanvasRenderingContext2D | null,
): CompactMeasurement {
  const scale = blockScale(target.block);
  const runs = textRuns(target.title);
  const titleStyle = getComputedStyle(runs[0]?.node.parentElement ?? target.title);
  const title = inlineContentBox(target.title);
  const row = target.row.getBoundingClientRect();
  const summary = target.summary.getBoundingClientRect();
  const disclosure = target.disclosure.getBoundingClientRect();
  const glyphs = runs.flatMap((run) => run.rects);
  const labels = labelRects(target);
  const bounds = union([row, ...glyphs, ...labels]);
  const zoom = px(getComputedStyle(target.summary).zoom) || 1;
  if (canvas) canvas.font = titleStyle.font || `${titleStyle.fontSize} ${titleStyle.fontFamily}`;
  const ellipsis = canvas
    ? (canvas.measureText('\u2026').width + px(titleStyle.letterSpacing)) * scale * zoom
    : Infinity;
  const fullWidth = runsWidth(runs);
  const usefulWidth = prefixWidth(runs);
  const labelsFit = labels.every(
    (label) =>
      label.left >= summary.left - PRECISION &&
      label.right <= summary.right + PRECISION &&
      label.width > 0,
  );
  const picturesReady = imagesReady(target.summary);
  // A calendar's label, not a private event's lock alone, which says nothing of whose it is.
  const calendarLabel = Array.from(target.summary.children).some(
    (child) =>
      child !== target.title &&
      !child.matches('.private-lock') &&
      !child.hasAttribute(LABEL_OMITTED),
  );
  // A label cut short shows at least its first character and the ellipsis, as a title must.
  const cutLabelsUseful = Array.from(target.summary.children)
    .filter((label) => label.hasAttribute(LABEL_CUT))
    .every((label) => {
      const own = textRuns(label);
      return gridTitleHasUsefulWidth(
        inlineContentBox(label).width,
        runsWidth(own),
        prefixWidth(own),
        ellipsisWidth(canvas, label) * scale * zoom,
      );
    });
  return {
    target,
    font: px(titleStyle.fontSize),
    textFonts: [
      px(titleStyle.fontSize),
      ...Array.from(target.summary.querySelectorAll<HTMLElement>('.calendar-label')).flatMap(
        (label) =>
          textRuns(label).map((run) =>
            px(getComputedStyle(run.node.parentElement ?? label).fontSize),
          ),
      ),
    ],
    height: (bounds.bottom - bounds.top) / scale,
    available: disclosure.height / scale,
    shift: (disclosure.top + disclosure.bottom - bounds.top - bounds.bottom) / (2 * scale),
    textFits: glyphs.every((glyph) => inside(glyph, title)),
    readable:
      labelsFit &&
      cutLabelsUseful &&
      picturesReady &&
      gridTitleHasUsefulWidth(title.width, fullWidth, usefulWidth, ellipsis),
    labelsFit: calendarLabel && labelsFit && picturesReady && cutLabelsUseful,
  };
}

function verticalFit(measurement: CompactMeasurement): boolean {
  return measurement.textFits && measurement.height <= measurement.available + PRECISION;
}

/** A blank block in a lane still to be offered its labels alone, and what to put back if not. */
interface LabelsAloneAttempt {
  target: GridTitleTarget;
  /** The scale the fitted title was given, and the shift that centered it. */
  scale: number;
  shift: number;
  /** The smallest scale the ladder allows, the 10px floor that protects every text part. */
  floor: number;
}

/** A summary's labels written as text, which a line can break and a box can cut short. */
function proseLabels(target: GridTitleTarget): Element[] {
  return Array.from(target.summary.children).filter(
    (child) => child !== target.title && child.matches('.calendar-label:not(.label-emoji)'),
  );
}

/** Whether a summary has a calendar label besides its text ones: a picture, icon or emoji. */
function hasOtherLabel(target: GridTitleTarget): boolean {
  const prose = proseLabels(target);
  return Array.from(target.summary.children).some(
    (child) => child !== target.title && !child.matches('.private-lock') && !prose.includes(child),
  );
}

/**
 * How a block on one line lays out its text labels: as they are, cut short with
 * "…" (LABEL_CUT), or left out beside a picture, icon or emoji (LABEL_OMITTED).
 */
type TextLabels = 'whole' | typeof LABEL_CUT | typeof LABEL_OMITTED;

/**
 * Lays each block's labels out alone at the floor, its text labels as `text` says, and keeps
 * every block whose labels then fit. Measured with no shift on the row, since one moves what the
 * measurement reads, and centered by what it finds. Writes every block, reads every block, then
 * writes every block.
 *
 * @param entries - The blocks to try
 * @param text - How their text labels are laid out
 * @param canvas - For the width of an ellipsis
 * @returns The blocks whose labels still do not fit, their text labels as they were
 */
function tryLabelsAlone(
  entries: LabelsAloneAttempt[],
  text: TextLabels,
  canvas: CanvasRenderingContext2D | null,
): LabelsAloneAttempt[] {
  for (const { target, floor } of entries) {
    target.summary.style.setProperty('--calendar-card-grid-title-scale', String(floor));
    target.row.style.removeProperty('--calendar-card-grid-title-shift');
  }
  if (text !== 'whole')
    markLabels(
      entries.flatMap(({ target }) => proseLabels(target)),
      text,
    );
  const results = entries.map(({ target }) => measureCompact(target, canvas));
  const rejected: LabelsAloneAttempt[] = [];
  entries.forEach((entry, index) => {
    const result = results[index];
    if (verticalFit(result) && result.labelsFit) {
      entry.target.row.style.setProperty('--calendar-card-grid-title-shift', `${result.shift}px`);
      entry.target.block.setAttribute(LABELS_ALONE, '');
      return;
    }
    if (text !== 'whole') {
      for (const label of proseLabels(entry.target)) label.removeAttribute(text);
    }
    rejected.push(entry);
  });
  return rejected;
}

/**
 * Try authored typography, a proportional candidate, then its adjacent step.
 * Native normal leading and glyph hinting are discrete: verify that neighbor rather than
 * trusting proportional arithmetic at a font boundary. Preparation is never painted.
 *
 * A block left with no room for a title is blank: it shows nothing at all rather than a label or
 * "…" alone. In a lane it shows its labels alone instead (LABELS_ALONE), because grid view draws
 * no lane headers: a block's label is the one thing in it that says whose it is, and a lane of
 * 40px left most short events there as empty tints. Where the labels are too wide at the size
 * the title was given, they are tried at the smallest size the ladder allows, the 10px floor
 * that protects every text part; then with each text label cut short, as a label too wide for
 * its line is in the normal title (cutGridLabels), "Anna…" rather than an empty block; and last,
 * where a picture, an icon or an emoji is among them, with the text labels left out. A block
 * whose labels fit none of these is blank, with the size and shift it was given.
 *
 * @param targets - The titles to fit
 * @param text - How their text labels are laid out beside the title
 */
function fitOneLineTitles(targets: GridTitleTarget[], text: TextLabels = 'whole'): void {
  if (!targets.length) return;
  const canvas = document.createElement('canvas').getContext('2d');
  for (const target of targets) {
    target.block.dataset.gridTitleFit = 'measuring';
    // A cut label is drawn cut only in the normal title; here it is laid out whole on one line.
    for (const label of Array.from(target.summary.querySelectorAll(`[${LABEL_CUT}]`))) {
      label.removeAttribute(LABEL_CUT);
    }
  }
  if (text !== 'whole') markLabels(targets.flatMap(proseLabels), text);
  try {
    const measured = targets.map((target) => measureCompact(target, canvas));
    const candidates = measured.map((measurement) => {
      const minimum = minimumGridTitleFont(measurement.font, measurement.textFonts);
      return {
        ...measurement,
        minimum,
        candidate: Math.max(
          minimum ?? measurement.font,
          selectGridTitleFont(measurement.font, measurement.height, measurement.available) ??
            Math.min(measurement.font, FLOOR),
        ),
      };
    });
    for (const { target, candidate, font } of candidates) {
      target.summary.style.setProperty(
        '--calendar-card-grid-title-scale',
        String(font > 0 ? candidate / font : 1),
      );
    }
    const verified = candidates.map((entry) => ({
      ...entry,
      result: measureCompact(entry.target, canvas),
    }));
    const neighbors = verified.map((entry) => ({
      ...entry,
      neighbor: Math.max(
        entry.minimum ?? entry.font,
        adjacentGridTitleFont(entry.font, entry.candidate, verticalFit(entry.result)),
      ),
    }));
    for (const { target, neighbor, font } of neighbors) {
      target.summary.style.setProperty(
        '--calendar-card-grid-title-scale',
        String(font > 0 ? neighbor / font : 1),
      );
    }
    const compared = neighbors.map((entry) => ({
      ...entry,
      neighborResult: measureCompact(entry.target, canvas),
    }));
    const pending: LabelsAloneAttempt[] = [];
    for (const { target, candidate, font, minimum, result, neighbor, neighborResult } of compared) {
      const useNeighbor =
        verticalFit(neighborResult) && (neighbor > candidate || !verticalFit(result));
      const chosen = useNeighbor ? neighborResult : result;
      const scale = font > 0 ? (useNeighbor ? neighbor : candidate) / font : 1;
      target.summary.style.setProperty('--calendar-card-grid-title-scale', String(scale));
      const fits = minimum !== null && verticalFit(chosen) && chosen.readable;
      target.row.style.setProperty('--calendar-card-grid-title-shift', `${chosen.shift}px`);
      target.block.dataset.gridTitleFit = fits ? 'compact' : 'blank';
      if (fits || minimum === null || !target.block.hasAttribute('data-lane')) continue;
      if (verticalFit(chosen) && chosen.labelsFit) {
        target.block.setAttribute(LABELS_ALONE, '');
      } else {
        pending.push({ target, scale, floor: minimum / font, shift: chosen.shift });
      }
    }
    // The floor with every label whole, then with each text label cut short, then without the
    // text labels beside a picture, an icon or an emoji.
    const whole = pending.filter(({ floor, scale }) => floor < scale);
    const cut = [
      ...pending.filter(({ floor, scale }) => floor >= scale),
      ...tryLabelsAlone(whole, 'whole', canvas),
    ].filter(({ target }) => proseLabels(target).length > 0);
    const omitted = tryLabelsAlone(cut, LABEL_CUT, canvas).filter(({ target }) =>
      hasOtherLabel(target),
    );
    tryLabelsAlone(omitted, LABEL_OMITTED, canvas);
    for (const { target, scale, shift } of pending) {
      if (target.block.hasAttribute(LABELS_ALONE)) continue;
      target.summary.style.setProperty('--calendar-card-grid-title-scale', String(scale));
      target.row.style.setProperty('--calendar-card-grid-title-shift', `${shift}px`);
    }
  } finally {
    for (const target of targets) {
      if (target.block.dataset.gridTitleFit === 'measuring') {
        target.block.dataset.gridTitleFit = 'blank';
      }
    }
  }
}

/** A private event's lock, before its title. */
const lockOf = (target: GridTitleTarget): Element | null =>
  target.summary.querySelector(':scope > .private-lock');

/** Whether a block's text labels give way to its title: in a lane they say whose it is. */
const labelsGiveWay = (target: GridTitleTarget): boolean =>
  !target.block.hasAttribute('data-lane') && proseLabels(target).length > 0;

/**
 * Fit the titles that have no room as authored, each on one line ({@link fitOneLineTitles}). What
 * leads a title gives way to it: left without room for one, a block is fitted again without a
 * private event's lock, then, outside lanes, with its text labels cut short, then without them. It
 * keeps them all where none of that shows a title either, as in a block too low for any.
 */
export function fitCompactGridTitles(targets: GridTitleTarget[]): void {
  fitOneLineTitles(targets);
  const blank = (target: GridTitleTarget) => target.block.dataset.gridTitleFit === 'blank';
  const empty = targets.filter(blank);
  const refit = (tried: GridTitleTarget[], text?: TextLabels) => {
    for (const target of tried) {
      resetGridTitle(target);
      lockOf(target)?.setAttribute(LABEL_OMITTED, '');
    }
    fitOneLineTitles(tried, text);
  };
  refit(empty.filter(lockOf));
  for (const text of [LABEL_CUT, LABEL_OMITTED] as const) {
    refit(
      empty.filter((target) => blank(target) && labelsGiveWay(target)),
      text,
    );
  }
  const still = empty.filter(
    (target) => blank(target) && (lockOf(target) || labelsGiveWay(target)),
  );
  still.forEach(resetGridTitle);
  fitOneLineTitles(still);
}

/**
 * Marks the blocks a press holds whose fit left them no time row, for the stylesheet to draw when
 * they start after their titles. Once they are fitted, so the title was given the whole line; it
 * gives way to the time then, cut with its ellipsis.
 *
 * @param blocks - The blocks just fitted
 */
export function markUntimed(blocks: Iterable<HTMLElement>): void {
  const held = [...blocks].filter((block) => block.parentElement?.matches('[data-lifted]'));
  const untimed = held.map(
    (block) => !block.querySelector('.time-actual')?.getClientRects().length,
  );
  const late = held.filter((_, index) => untimed[index]);
  for (const block of late) {
    // The time takes the size the title was fitted at.
    const title = block.querySelector<HTMLElement>('.summary');
    block.style.setProperty(
      '--calendar-card-grid-carried-scale',
      title?.style.getPropertyValue('--calendar-card-grid-title-scale') || '1',
    );
    block.dataset.untimed = '';
  }
  // A title left no room for a letter and its ellipsis gives way whole.
  const alone = late.filter((block) => {
    const title = block.querySelector<HTMLElement>('.event-title');
    if (!title) return false;
    const room = title.clientWidth;
    return title.scrollWidth > room && room < 1.5 * parseFloat(getComputedStyle(title).fontSize);
  });
  for (const block of alone) block.dataset.untimed = 'alone';
}
