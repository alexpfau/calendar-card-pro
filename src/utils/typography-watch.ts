/**
 * What the card's fitting passes listen to for text drawn in another size: the typography, the
 * language and the direction the card inherits.
 */

/** Observe inherited typography, language, and direction changes across shadow boundaries. */
export function observeTypographyAncestors(observer: MutationObserver, host: HTMLElement): void {
  for (let ancestor: Element | null = host; ancestor;) {
    observer.observe(ancestor, {
      attributes: true,
      attributeOldValue: true,
      // Compact boxes may not resize when a language change alters normal hyphenation.
      attributeFilter: ['style', 'class', 'dir', 'lang'],
    });
    const root = ancestor.getRootNode();
    ancestor = ancestor.parentElement ?? (root instanceof ShadowRoot ? root.host : null);
  }
}

/** The host's offscreen animation state does not change its typography. */
export function isScrollPauseOnlyMutation(record: MutationRecord, host: HTMLElement): boolean {
  if (record.target !== host || record.attributeName !== 'class') return false;
  const typographyClasses = (value: string) =>
    value
      .split(/\s+/)
      .filter((name) => name && name !== 'calendar-card-title-scroll-paused')
      .sort()
      .join(' ');
  return typographyClasses(record.oldValue ?? '') === typographyClasses(host.className);
}
