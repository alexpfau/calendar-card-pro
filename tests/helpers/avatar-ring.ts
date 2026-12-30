/**
 * Whether a drawn avatar carries the ring a profile's color draws on it (DESIGN A42): matched against
 * the ring rules of the sheets its own root adopted, so what a test reads is what that root draws,
 * not what some stylesheet's text says.
 */

const RING = /inset 0 0 0 var\(--ccp-ring-width\) var\(--ccp-ring-color\)/;

function sheetsOf(root: ShadowRoot | Document): CSSStyleSheet[] {
  const styles = [...root.querySelectorAll('style')].map((each) => each.sheet);
  return [...root.adoptedStyleSheets, ...styles].filter(
    (each): each is CSSStyleSheet => each !== null,
  );
}

/** The selectors of the avatars a root's sheets ring, without the pseudo-element. */
export function ringSelectors(root: ShadowRoot | Document): string[] {
  const found: string[] = [];
  for (const sheet of sheetsOf(root)) {
    for (const rule of [...sheet.cssRules]) {
      const { selectorText, cssText } = rule as CSSStyleRule;
      if (!selectorText?.endsWith('.ccp-avatar::after') || !RING.test(cssText)) continue;
      found.push(selectorText.slice(0, -'::after'.length));
    }
  }
  return found;
}

/** Whether an avatar its root draws carries the ring. */
export function ringed(avatar: Element): boolean {
  const root = avatar.getRootNode() as ShadowRoot | Document;
  return ringSelectors(root).some((selector) => avatar.matches(selector));
}

/**
 * What an avatar reads for `--calendar-card-avatar-dark`, the dark card's bounds its ring and letters
 * take: from the nearest of it and its ancestors that a rule of its root's sheets, or its root's host,
 * sets it on, the later rule winning. Undefined where nothing sets it.
 */
export function avatarDark(avatar: Element): string | undefined {
  const root = avatar.getRootNode() as ShadowRoot | Document;
  const rules = sheetsOf(root).flatMap((sheet) => [...sheet.cssRules] as CSSStyleRule[]);
  for (let at: Element | null = avatar; at; at = at.parentElement) {
    let value: string | undefined;
    for (const rule of rules) {
      const set = rule.style?.getPropertyValue('--calendar-card-avatar-dark').trim();
      if (!set || !rule.selectorText) continue;
      if (at.matches(rule.selectorText)) value = set;
    }
    if (value !== undefined) return value;
  }
  const host = (root as ShadowRoot).host as HTMLElement | undefined;
  return host?.style.getPropertyValue('--calendar-card-avatar-dark').trim() || undefined;
}
