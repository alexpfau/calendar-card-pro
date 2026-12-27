import { onTestFinished } from 'vitest';

/**
 * Gives happy-dom the part of the browser's popovers a message is drawn with: `showPopover`,
 * `hidePopover` and `:popover-open`, for one test. Without them the card's messages are Home
 * Assistant's notifications, as in a browser that has no popovers.
 */
export function withPopovers(): void {
  const open = new WeakSet<Element>();
  const { prototype } = HTMLElement;
  const { matches } = Element.prototype;
  Object.assign(prototype, {
    showPopover(this: HTMLElement) {
      open.add(this);
    },
    hidePopover(this: HTMLElement) {
      open.delete(this);
    },
  });
  Element.prototype.matches = function (this: Element, selector: string) {
    if (selector === ':popover-open') return this.isConnected && open.has(this);
    if (selector === ':hover') return false;
    return matches.call(this, selector);
  } as typeof matches;
  onTestFinished(() => {
    Element.prototype.matches = matches;
    Reflect.deleteProperty(prototype, 'showPopover');
    Reflect.deleteProperty(prototype, 'hidePopover');
  });
}

/** What a card's message shows, or undefined where none stands. */
export function noticeOf(card: Element) {
  const root = card.shadowRoot?.querySelector('calendar-card-pro-dev-notice')?.shadowRoot;
  const panel = root?.querySelector<HTMLElement>('.panel');
  if (!root || !panel?.matches(':popover-open')) return undefined;
  const text = (selector: string) => root.querySelector(selector)?.textContent?.trim();
  return {
    panel,
    title: text('b'),
    text: text('#words > span'),
    said: text('[role="status"]'),
    failed: root.querySelector('.mark') !== null,
    button: root.querySelector('button'),
  };
}
