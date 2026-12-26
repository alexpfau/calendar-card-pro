import { DATE_PICKER_TAG, type DatePickerParams } from '../../src/rendering/date-picker';
import { parseAllDayDate } from '../../src/utils/dates';

/**
 * Opens a heading through the same event Home Assistant's dialog manager receives, from the keyboard
 * or, with a click count of 1, by a press.
 */
export function headingDatePicker(card: HTMLElement, detail = 0): DatePickerParams {
  let params: DatePickerParams | undefined;
  const receive = (event: Event) => {
    const detail = (event as CustomEvent<{ dialogTag: string; dialogParams: DatePickerParams }>)
      .detail;
    if (detail.dialogTag === DATE_PICKER_TAG) params = detail.dialogParams;
  };
  card.addEventListener('show-dialog', receive);
  try {
    card.shadowRoot
      ?.querySelector<HTMLButtonElement>('.toolbar-month-button')
      ?.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true, detail }));
  } finally {
    card.removeEventListener('show-dialog', receive);
  }
  if (!params) throw new Error('The date heading did not open its picker');
  return params;
}

/** Exercises the selected day at the panel boundary in tests about card paging. */
export function pickHeadingDay(card: HTMLElement, key: string): void {
  headingDatePicker(card).pick(parseAllDayDate(key));
}
