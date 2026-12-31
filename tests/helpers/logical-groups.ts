/**
 * CSS's logical property groups, for what happy-dom leaves out of CSSOM: setting a declaration
 * moves it to the end of its style where that holds another of its group with a different mapping
 * logic ("set a CSS declaration", CSSOM). Chromium and WebKit both do, so a style Lit's `styleMap`
 * updates reads in another order than the same style drawn afresh wherever it mixes the two.
 */

interface Mapping {
  readonly group: string;
  readonly logical: boolean;
}

const SIDE = '(?:top|right|bottom|left)';
const FLOW = '(?:block|inline)(?:-(?:start|end))?';
const BOXES = '(margin|padding|scroll-margin|scroll-padding)';
const PHYSICAL: ReadonlyArray<readonly [RegExp, (match: RegExpMatchArray) => string]> = [
  [new RegExp(`^${SIDE}$|^inset$`), () => 'inset'],
  [new RegExp(`^${BOXES}(?:-${SIDE})?$`), (match) => match[1]],
  [new RegExp(`^border-${SIDE}(?:-(color|style|width))?$`), (match) => `border${match[1] ?? ''}`],
  [/^border-(color|style|width)$/, (match) => `border${match[1]}`],
  [/^(min-|max-)?(?:width|height)$/, (match) => `${match[1] ?? ''}size`],
  [/^border-(?:top|bottom)-(?:left|right)-radius$/, () => 'radius'],
  [/^overflow-[xy]$/, () => 'overflow'],
];
const LOGICAL: ReadonlyArray<readonly [RegExp, (match: RegExpMatchArray) => string]> = [
  [new RegExp(`^inset-${FLOW}$`), () => 'inset'],
  [new RegExp(`^${BOXES}-${FLOW}$`), (match) => match[1]],
  [new RegExp(`^border-${FLOW}(?:-(color|style|width))?$`), (match) => `border${match[1] ?? ''}`],
  [/^(min-|max-)?(?:inline|block)-size$/, (match) => `${match[1] ?? ''}size`],
  [/^border-(?:start|end)-(?:start|end)-radius$/, () => 'radius'],
  [/^overflow-(?:block|inline)$/, () => 'overflow'],
];

/** The group a property is in, and whether it maps by the writing mode; none for any other. */
export function mappingOf(name: string): Mapping | undefined {
  for (const [logical, table] of [
    [false, PHYSICAL],
    [true, LOGICAL],
  ] as const) {
    for (const [pattern, group] of table) {
      const match = name.match(pattern);
      if (match) return { group: group(match), logical };
    }
  }
  return undefined;
}

/**
 * The groups an inline style declares both physical and logical members of, by longhand name. The
 * tables are those Year and Month write inline, so a shorthand such as `border` is not expanded and
 * `overscroll-behavior` is not listed: hold a style to the `inset` group alone where that matters.
 */
export function mixedGroups(style: string): string[] {
  const seen = new Map<string, Set<boolean>>();
  for (const declaration of style.split(';')) {
    const name = declaration.split(':')[0].trim().toLowerCase();
    const mapping = name && mappingOf(name);
    if (!mapping) continue;
    const kinds = seen.get(mapping.group) ?? new Set<boolean>();
    seen.set(mapping.group, kinds.add(mapping.logical));
  }
  return [...seen].filter(([, kinds]) => kinds.size > 1).map(([group]) => group);
}

/** Has happy-dom set declarations as CSSOM does, until the function it returns is called. */
export function setLikeCssom(): () => void {
  const prototype = CSSStyleDeclaration.prototype;
  const set = prototype.setProperty;
  prototype.setProperty = function (
    this: CSSStyleDeclaration,
    name: string,
    value: string | null,
    priority?: string,
  ) {
    const mine = mappingOf(name);
    // As CSSOM does it: a declaration already set moves to the end only where one of its group with
    // the other mapping comes after it, and only on a write that sets it, not one that is ignored.
    const sets = !!value && (!priority || priority === 'important');
    if (mine && sets && this.getPropertyValue(name) !== '') {
      const names = Array.from({ length: this.length }, (_, index) => this.item(index));
      const after = names.slice(names.indexOf(name) + 1);
      const moves = after.some((other) => {
        const theirs = mappingOf(other);
        return theirs?.group === mine.group && theirs.logical !== mine.logical;
      });
      if (moves) this.removeProperty(name);
    }
    return set.call(this, name, value, priority);
  };
  return () => {
    prototype.setProperty = set;
  };
}
