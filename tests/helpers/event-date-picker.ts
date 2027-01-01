import { DATE_PICKER_TAG, type DatePicker } from '../../src/rendering/date-picker';
import type { TimePicker } from '../../src/rendering/time-picker';

/** Reads the rendered picker after a field or an inline row opened it. */
export const readDatePicker = (form: ShadowRoot): Promise<DatePicker> =>
  readPicker<DatePicker>(form, DATE_PICKER_TAG);

/** Reads either of the card's pickers, by its element's name. */
export async function readPicker<T extends DatePicker | TimePicker>(
  form: ShadowRoot,
  tag: string,
): Promise<T> {
  const picker = form.querySelector<T>(tag)!;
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
  Object.defineProperty(root.querySelector('.panel')!, 'animate', {
    configurable: true,
    value: undefined,
  });
  return picker;
}

/** Opens a form's date field and returns the shared picker's rendered panel. */
export async function openEventDatePicker(
  field: HTMLButtonElement,
  activation?: MouseEvent,
): Promise<DatePicker> {
  if (activation) field.dispatchEvent(activation);
  else field.click();
  return readDatePicker(field.getRootNode() as ShadowRoot);
}

/** Chooses a day through an open picker, paging to it if necessary. */
export async function pickDatePickerDay(picker: DatePicker, day: string): Promise<void> {
  const root = picker.shadowRoot!;
  const selector = `.day[data-key="${day}"]`;
  for (let stepsLeft = 24; stepsLeft > 0 && !root.querySelector(selector); stepsLeft--) {
    const focused = root.querySelector<HTMLButtonElement>('.day[tabindex="0"]')!.dataset.key!;
    const steps = root.querySelectorAll<HTMLButtonElement>('.step');
    steps[day < focused ? 0 : 1].click();
    await picker.updateComplete;
  }

  root.querySelector<HTMLButtonElement>(selector)!.click();
  await picker.updateComplete;
}

/** Chooses a day through a form's field. */
export async function pickEventDate(field: HTMLButtonElement, day: string): Promise<void> {
  await pickDatePickerDay(await openEventDatePicker(field), day);
}
