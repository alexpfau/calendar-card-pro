/**
 * The card's dropdown (`src/rendering/choice-menu.ts`, backlog item 843) as a test reads and works
 * it: the button found by a selector, its menu through the button's `aria-controls`, the option
 * held, and a pick, made by pressing the option as a viewer does.
 */

/** A choice as drawn: its button, its menu, its options and the one held. */
export interface DrawnChoice {
  readonly trigger: HTMLButtonElement;
  readonly menu: HTMLDialogElement;
  readonly options: HTMLButtonElement[];
  /** Every option's key, in order. */
  readonly keys: string[];
  /** Every option's words, in order. */
  readonly labels: string[];
  /** The key of the option held, the first where several are. */
  readonly value: string | undefined;
}

/**
 * Reads a choice.
 *
 * @param root - Where it is drawn
 * @param selector - Its button, or an element holding it
 * @returns The choice, or null where no such button is drawn
 */
export function choiceAt(root: ParentNode, selector: string): DrawnChoice | null {
  const found = root.querySelector<HTMLElement>(selector);
  const trigger = found?.matches('[aria-haspopup="listbox"]')
    ? (found as HTMLButtonElement)
    : found?.querySelector<HTMLButtonElement>('[aria-haspopup="listbox"]');
  if (!trigger) return null;
  const list = (trigger.getRootNode() as ShadowRoot | Document).getElementById(
    trigger.getAttribute('aria-controls') ?? '',
  );
  const menu = list?.closest('dialog');
  if (!list || !menu) return null;
  const options = [...list.querySelectorAll<HTMLButtonElement>('[role="option"]')];
  return {
    trigger,
    menu,
    options,
    keys: options.map((option) => option.dataset.key ?? ''),
    labels: options.map((option) => option.dataset.label ?? ''),
    value: options.find((option) => option.getAttribute('aria-selected') === 'true')?.dataset.key,
  };
}

/**
 * Picks an option: opens the menu with a press on its button, then presses the option.
 *
 * @param root - Where the choice is drawn
 * @param selector - Its button, or an element holding it
 * @param key - The option's key
 */
export function choose(root: ParentNode, selector: string, key: string): void {
  const choice = choiceAt(root, selector);
  if (!choice) throw new Error(`no choice at ${selector}`);
  const option = choice.options.find((each) => each.dataset.key === key);
  if (!option) throw new Error(`no option ${key} at ${selector}: ${choice.keys.join(', ')}`);
  if (!choice.menu.open) choice.trigger.click();
  option.click();
}
