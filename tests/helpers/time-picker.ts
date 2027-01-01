import { readPicker } from './event-date-picker';
import { TIME_PICKER_TAG, type TimePicker } from '../../src/rendering/time-picker';

/** Reads the time picker a field or an inline row opened. */
export const readTimePicker = (form: ShadowRoot): Promise<TimePicker> =>
  readPicker<TimePicker>(form, TIME_PICKER_TAG);

/** Opens a form's time field. */
export async function openTimePicker(field: HTMLButtonElement): Promise<TimePicker> {
  field.click();
  return readTimePicker(field.getRootNode() as ShadowRoot);
}

/** The minute choices of an open picker, or its hours. */
export const choicesOf = (picker: TimePicker, name: 'Hour' | 'Minute'): HTMLButtonElement[] => [
  ...picker.shadowRoot!.querySelectorAll<HTMLButtonElement>(
    `[role="radiogroup"][aria-label="${name}"] [role="radio"]`,
  ),
];

/** Presses a choice of an open picker by what it reads. */
export async function pressChoice(picker: TimePicker, label: string): Promise<void> {
  [...picker.shadowRoot!.querySelectorAll<HTMLButtonElement>('[role="radio"], .mode-choice')]
    .find((choice) => choice.textContent?.trim() === label)!
    .click();
  await picker.updateComplete;
}

/** Types into an open picker's field, one value as a browser reports each. */
export async function typeInPicker(picker: TimePicker, text: string): Promise<HTMLInputElement> {
  const field = picker.shadowRoot!.querySelector<HTMLInputElement>('.typed')!;
  field.dispatchEvent(new Event('focus'));
  field.value = text;
  field.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
  await picker.updateComplete;
  return field;
}

/** Closes an open picker with Done. */
export async function pressDone(picker: TimePicker): Promise<void> {
  picker.shadowRoot!.querySelector<HTMLButtonElement>('.foot .btn.primary')!.click();
  await picker.updateComplete;
  await Promise.resolve();
}

/** Chooses a time through a form's field: types it and presses Done. */
export async function pickTime(field: HTMLButtonElement, time: string): Promise<void> {
  const picker = await openTimePicker(field);
  await typeInPicker(picker, time);
  await pressDone(picker);
}
