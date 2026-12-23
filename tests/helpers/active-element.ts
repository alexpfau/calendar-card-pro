/**
 * `ShadowRoot.activeElement` as a browser answers it: null while focus is in another shadow tree,
 * where happy-dom throws. The card asks it as it draws, so a test that focuses something in the
 * editor beside a card needs it.
 */
import { afterEach, beforeEach } from 'vitest';

/** Installs the browser's answer around each test of the file that calls it. */
export function answerNullForFocusElsewhere(): void {
  const activeElement = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, 'activeElement')!;
  beforeEach(() => {
    Object.defineProperty(ShadowRoot.prototype, 'activeElement', {
      ...activeElement,
      get(this: ShadowRoot) {
        try {
          return activeElement.get!.call(this);
        } catch {
          return null;
        }
      },
    });
  });
  afterEach(() => {
    Object.defineProperty(ShadowRoot.prototype, 'activeElement', activeElement);
  });
}
