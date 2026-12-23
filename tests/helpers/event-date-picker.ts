import { DATE_PICKER_TAG, type DatePicker } from '../../src/rendering/date-picker';

/** Opens an event date field and returns the shared picker's rendered panel. */
export async function openEventDatePicker(
  field: HTMLButtonElement,
  activation?: MouseEvent,
): Promise<DatePicker> {
  if (activation) field.dispatchEvent(activation);
  else field.click();
  const form = field.getRootNode() as ShadowRoot;
  const picker = form.querySelector<DatePicker>(DATE_PICKER_TAG)!;
  const root = picker.shadowRoot!;
  const activeElement = Object.getOwnPropertyDescriptor(
    ShadowRoot.prototype,
    'activeElement',
  )!.get!;
  // Happy DOM walks past the document and throws when focus is in an ancestor shadow root.
  Object.defineProperty(root, 'activeElement', {
    get: () => (form.activeElement === picker ? activeElement.call(root) : null),
  });
  await picker.updateComplete;
  await picker.updateComplete;
  Object.defineProperty(root.querySelector('.panel')!, 'animate', { value: undefined });
  return picker;
}

/** Chooses a day through the picker, paging to it if it is in an adjacent month. */
export async function pickEventDate(field: HTMLButtonElement, day: string): Promise<void> {
  const picker = await openEventDatePicker(field);
  const root = picker.shadowRoot!;
  const selector = `.day[data-key="${day}"]`;
  if (!root.querySelector(selector)) {
    const steps = root.querySelectorAll<HTMLButtonElement>('.step');
    steps[day < field.value ? 0 : 1].click();
    await picker.updateComplete;
  }
  root.querySelector<HTMLButtonElement>(selector)!.click();
  await picker.updateComplete;
}
