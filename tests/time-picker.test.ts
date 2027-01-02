import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  choicesOf,
  pressChoice,
  pressDone,
  readTimePicker,
  typeInPicker,
} from './helpers/time-picker';
import { readTypedTime } from '../src/interaction/typed-time';
import { measureEdges } from '../src/rendering/edge-fade';
import { type TimePicker, openTimeFieldPicker } from '../src/rendering/time-picker';
import { CARD_LANGUAGES } from '../src/translations/language-codes';
import { getTranslations } from '../src/translations/localize';
import { formatTime } from '../src/utils/format';

type Options = Parameters<typeof openTimeFieldPicker>[2];

const on = (value: string) => {
  const [hours, minutes] = value.split(':').map(Number);
  return new Date(2026, 10, 3, hours, minutes);
};

/** Opens the picker beside a field of a form, as a popover does. */
async function open(value: string, options: Partial<Options> = {}) {
  const host = document.createElement('div');
  document.body.replaceChildren(host);
  const form = host.attachShadow({ mode: 'open' });
  const field = form.appendChild(document.createElement('button'));
  const pick = vi.fn();
  openTimeFieldPicker(field, value, {
    title: 'Start',
    at: on,
    hour24: true,
    language: 'en',
    dark: false,
    pick,
    ...options,
  });
  const picker = await readTimePicker(form);
  const root = picker.shadowRoot!;
  const reading = () => root.querySelector<HTMLInputElement>('.typed')?.value;
  const chosen = (name: 'Hour' | 'Minute') =>
    choicesOf(picker, name)
      .filter((choice) => choice.getAttribute('aria-checked') === 'true')
      .map((choice) => choice.textContent?.trim());
  const key = async (name: string, target: Element = root.activeElement!) => {
    const event = new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true });
    target.dispatchEvent(event);
    await picker.updateComplete;
    return event;
  };
  return { form, field, picker, root, pick, reading, chosen, key };
}

const labels = (picker: TimePicker, name: 'Hour' | 'Minute') =>
  choicesOf(picker, name).map((choice) => choice.textContent?.trim());

/** A device with a touch screen, where the picker opens on the hour rather than in its field. */
const touchScreen = () => vi.spyOn(navigator, 'maxTouchPoints', 'get').mockReturnValue(5);

afterEach(() => {
  // Ends the guard a closing picker leaves for half a second, which would outlast the test's window.
  window.dispatchEvent(new Event('blur'));
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe('the minutes it offers', () => {
  it.each([
    [5, ':00 :05 :10 :15 :20 :25 :30 :35 :40 :45 :50 :55'],
    [10, ':00 :10 :20 :30 :40 :50'],
    [15, ':00 :15 :30 :45'],
    [30, ':00 :30'],
    [undefined, ':00 :05 :10 :15 :20 :25 :30 :35 :40 :45 :50 :55'],
  ])('are those on a step of %s (issue #1123)', async (minuteStep, offered) => {
    const { picker, root } = await open('14:30', { minuteStep });
    expect(labels(picker, 'Minute').join(' ')).toBe(offered);
    expect(root.querySelector('.reading .step')).toBeNull();
  });

  it('are every fifth on a step of one, and a press either way for those between', async () => {
    const { picker, root, pick, reading } = await open('23:59', { minuteStep: 1 });
    expect(labels(picker, 'Minute')).toHaveLength(12);
    const [less, more] = root.querySelectorAll<HTMLButtonElement>('.reading .step');
    more.click();
    await picker.updateComplete;
    expect(reading()).toBe('0:00');
    less.click();
    less.click();
    await pressDone(picker);
    expect(pick).toHaveBeenCalledExactlyOnceWith('23:58');
  });

  it('leave a time off the step as it is until a minute is chosen', async () => {
    const { picker, root, reading, chosen } = await open('10:07', { minuteStep: 15 });
    expect(chosen('Minute')).toEqual([]);
    expect(root.querySelector('.off-step')?.textContent).toBe(':07');
    await pressChoice(picker, '11');
    expect(reading()).toBe('11:07');
    await pressChoice(picker, ':45');
    expect(reading()).toBe('11:45');
    expect(root.querySelector('.off-step')).toBeNull();
  });
});

describe('a 12-hour clock', () => {
  it('has twelve hours and a switch between its halves, which keeps hour and minute', async () => {
    const { picker, pick, reading } = await open('14:35', { hour24: false });
    expect(labels(picker, 'Hour').join(' ')).toBe('12 1 2 3 4 5 6 7 8 9 10 11');
    await pressChoice(picker, 'AM');
    expect(reading()).toBe('2:35 AM');
    await pressChoice(picker, '12');
    expect(reading()).toBe('12:35 AM');
    await pressChoice(picker, 'PM');
    expect(reading()).toBe('12:35 PM');
    await pressDone(picker);
    expect(pick).toHaveBeenCalledExactlyOnceWith('12:35');
  });

  it('writes its halves as the language does', async () => {
    const { root } = await open('14:35', { hour24: false, language: 'ja' });
    expect(
      [...root.querySelectorAll('.mode-choice')].map((half) => half.textContent?.trim()),
    ).toEqual(['午前', '午後']);
  });
});

describe('a double press on the field', () => {
  it.each(['.pick', '.mode-choice', '.step', '.cancel', '.primary'])(
    'does nothing with its second press on %s, and a press a moment later works',
    async (what) => {
      const opened = Date.now();
      const now = vi.spyOn(Date, 'now').mockReturnValue(opened);
      const { picker, root, pick, reading } = await open('14:30', { hour24: false, minuteStep: 1 });
      const before = reading();
      const press = async (began: number, ended: number, detail = 1) => {
        const target = root.querySelector(what)!;
        const at = { bubbles: true, cancelable: true, detail };
        now.mockReturnValue(opened + began);
        if (detail) target.dispatchEvent(new PointerEvent('pointerdown', at));
        now.mockReturnValue(opened + ended);
        target.dispatchEvent(new MouseEvent('click', at));
        await picker.updateComplete;
        await Promise.resolve();
      };
      const untouched = () =>
        picker.isConnected && reading() === before && pick.mock.calls.length === 0;
      await press(50, 90);
      await press(300, 420);
      expect(untouched()).toBe(true);
      await press(500, 540);
      expect(untouched()).toBe(false);

      const keyed = await open('14:30', { hour24: false, minuteStep: 1 });
      keyed.root.querySelector(what)!.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      await keyed.picker.updateComplete;
      await Promise.resolve();
      expect([keyed.picker.isConnected, keyed.reading()]).not.toEqual([true, before]);
    },
  );

  it('leaves focus where it is as its second press lands beside the picker', async () => {
    const { root } = await open('14:30');
    const dialog = root.querySelector('dialog')!;
    const lands = (after: number) => {
      vi.spyOn(Date, 'now').mockReturnValue(opened + after);
      const press = new MouseEvent('mousedown', { bubbles: true, cancelable: true, detail: 2 });
      dialog.dispatchEvent(press);
      return press.defaultPrevented;
    };
    const opened = Date.now();
    expect([lands(100), lands(500)]).toEqual([true, false]);
  });
});

describe('closing it', () => {
  const outside = async (root: ShadowRoot, picker: TimePicker) => {
    const dialog = root.querySelector('dialog')!;
    vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 2000 });
    dialog.dispatchEvent(new PointerEvent('pointerdown'));
    dialog.dispatchEvent(new MouseEvent('click', { detail: 1 }));
    vi.useRealTimers();
    await picker.updateComplete;
  };

  it('takes what was chosen with a press outside, and nothing where nothing was', async () => {
    const changed = await open('14:30');
    await pressChoice(changed.picker, '16');
    expect(changed.pick).not.toHaveBeenCalled();
    await outside(changed.root, changed.picker);
    expect(changed.pick).toHaveBeenCalledExactlyOnceWith('16:30');

    const same = await open('14:30');
    await outside(same.root, same.picker);
    expect(same.pick).not.toHaveBeenCalled();
    expect(same.picker.isConnected).toBe(false);
  });

  it.each(['pressed', 'typed'])(
    'takes the suggested time with a press outside where somebody %s it',
    async (how) => {
      const { picker, root, pick } = await open('10:00');
      if (how === 'pressed') await pressChoice(picker, '10');
      else await typeInPicker(picker, '10:00');
      await outside(root, picker);
      expect(pick).toHaveBeenCalledExactlyOnceWith('10:00');
    },
  );

  it.each(['Cancel', 'Escape', 'Back'])('leaves the form as it was with %s', async (how) => {
    const { field, form, picker, root, pick } = await open('14:30');
    await pressChoice(picker, '16');
    if (how === 'Cancel') root.querySelector<HTMLButtonElement>('.foot button')!.click();
    else if (how === 'Escape') {
      root.querySelector('dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
    } else picker.closeDialog();
    await picker.updateComplete;
    await Promise.resolve();
    expect(pick).not.toHaveBeenCalled();
    expect(picker.isConnected).toBe(false);
    expect(form.activeElement).toBe(field);
  });

  it('takes the time it opened on with Done, which nobody may have chosen yet', async () => {
    const { picker, pick } = await open('14:30');
    await pressDone(picker);
    expect(pick).toHaveBeenCalledExactlyOnceWith('14:30');
  });
});

describe('a picker with more below', () => {
  it('says so in the card’s language', async () => {
    const { root } = await open('14:30', { language: 'de' });
    const body = root.querySelector<HTMLElement>('.panel-body')!;
    Object.defineProperties(body, {
      scrollHeight: { value: 600 },
      clientHeight: { value: 300 },
    });
    measureEdges(body);
    expect(root.querySelector('dialog')!.getAttribute('aria-description')).toBe(
      getTranslations('de').moreBelow,
    );
  });
});

describe('the keyboard', () => {
  it('walks the hours as they stand, stays in them, and takes the time with Return', async () => {
    touchScreen();
    const { root, pick, chosen, key } = await open('14:30');
    expect(root.activeElement?.textContent?.trim()).toBe('14');
    await key('ArrowDown');
    expect(chosen('Hour')).toEqual(['20']);
    await key('ArrowDown');
    await key('ArrowLeft');
    expect(chosen('Hour')).toEqual(['19']);
    await key('Home');
    expect(chosen('Hour')).toEqual(['0']);
    await key('End');
    expect(root.activeElement?.textContent?.trim()).toBe('23');
    await key('Enter');
    expect(pick).toHaveBeenCalledExactlyOnceWith('23:30');
  });

  it('walks the other way in a language written from right to left', async () => {
    touchScreen();
    const { reading, key } = await open('14:30', { language: 'he' });
    await key('ArrowLeft');
    expect(reading()).toBe('15:30');
  });

  it('passes over an hour the day skips', async () => {
    touchScreen();
    const at = (value: string) => on(value.replace(/^15:/, '16:'));
    const { picker, chosen, key } = await open('14:30', { at });
    expect(choicesOf(picker, 'Hour')[15].disabled).toBe(true);
    await key('ArrowRight');
    expect(chosen('Hour')).toEqual(['16']);
  });

  it('has one stop in each group, which a time off the step has too', async () => {
    const { picker } = await open('10:07');
    for (const [name, stop] of [
      ['Hour', '10'],
      ['Minute', ':05'],
    ] as const) {
      const stops = choicesOf(picker, name).filter((choice) => choice.tabIndex === 0);
      expect(stops.map((choice) => choice.textContent?.trim())).toEqual([stop]);
    }
  });

  it('draws no ring around the hour for a finger until a key is pressed', async () => {
    touchScreen();
    const touched = await open('14:30');
    const rings = (root: ShadowRoot) => root.querySelector('dialog')!.classList.contains('rings');
    expect(rings(touched.root)).toBe(false);
    await touched.key('ArrowDown');
    expect(rings(touched.root)).toBe(true);
    expect(rings((await open('14:30', { keyboard: true })).root)).toBe(true);
  });

  it('opens in the field where there is a mouse and no finger, and a digit goes there', async () => {
    const { root } = await open('14:30');
    expect(root.activeElement?.classList.contains('typed')).toBe(true);

    touchScreen();
    const touched = await open('14:30');
    expect(touched.root.activeElement?.textContent?.trim()).toBe('14');
    await touched.key('1');
    expect(touched.root.activeElement?.classList.contains('typed')).toBe(true);
  });
});

describe('typing', () => {
  it('takes any minute, whatever the step, and shows it chosen on the way', async () => {
    const { picker, root, pick, chosen, key } = await open('14:30', { minuteStep: 15 });
    const field = await typeInPicker(picker, '947');
    expect([field.value, chosen('Hour')]).toEqual(['947', ['9']]);
    await key('Enter', field);
    expect(pick).toHaveBeenCalledExactlyOnceWith('09:47');
    expect(root.isConnected).toBe(false);
  });

  it('marks what is no time and does not close on it', async () => {
    const { picker, pick, chosen, key } = await open('14:30');
    const field = await typeInPicker(picker, '27:00');
    expect(field.getAttribute('aria-invalid')).toBe('true');
    await key('Enter', field);
    await pressDone(picker);
    expect([pick.mock.calls, picker.isConnected, chosen('Hour')]).toEqual([[], true, ['14']]);
    await pressChoice(picker, '15');
    expect([field.value, field.hasAttribute('aria-invalid')]).toEqual(['15:30', false]);
  });

  it.each(['', '  ', '21:'.repeat(3)])(
    'takes no time typed before where the field then holds %j',
    async (text) => {
      const { picker, root, pick, key } = await open('14:30');
      await typeInPicker(picker, '21:45');
      const field = await typeInPicker(picker, text);
      expect(field.getAttribute('aria-invalid')).toBe('true');
      await key('Enter', field);
      await pressDone(picker);
      expect([pick.mock.calls, picker.isConnected]).toEqual([[], true]);
      vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + 2000 });
      const dialog = root.querySelector('dialog')!;
      dialog.dispatchEvent(new PointerEvent('pointerdown'));
      dialog.dispatchEvent(new MouseEvent('click', { detail: 1 }));
      vi.useRealTimers();
      expect(pick).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['9', 540],
    ['930', 570],
    ['0930', 570],
    ['9:30', 570],
    ['14.30', 870],
    ['14h30', 870],
    ['1430', 870],
    ['14 Uhr 5', 845],
    ['٩:٣٠', 570],
    ['2:30 pm', 870],
    ['2p', 840],
    ['12 a.m.', 0],
    ['24:00', undefined],
    ['9:75', undefined],
    ['๒:๓๐', 150],
    ['２:３０', 150],
    ['-1:30', undefined],
    ['9-10', undefined],
    ['12345', undefined],
    ['', undefined],
    ['noon', undefined],
  ])('reads %j', (text, minutes) => {
    expect(readTypedTime(text, 'en')).toBe(minutes);
  });

  it('puts an hour typed without its half of the day in the one chosen', () => {
    expect(readTypedTime('4:15', 'en', true)).toBe(16 * 60 + 15);
    expect(readTypedTime('12', 'en', false)).toBe(0);
    expect(readTypedTime('4:15 am', 'en', true)).toBe(4 * 60 + 15);
    expect(readTypedTime('16', 'en', false)).toBe(16 * 60);
  });

  // Each against the half chosen, which a word not understood would leave it in.
  it.each([
    ['zh-CN', '晚上9:30', 21, 30],
    ['zh-TW', '凌晨2:05', 2, 5],
    ['ja', '午後4時15分', 16, 15],
    ['ko', '오후 4시 15분', 16, 15],
    ['th', '๙:๓๐ ค่ำ', 21, 30],
    ['ar', '٩:٣٠ مساءً', 21, 30],
    ['es', '9:30 de la noche', 21, 30],
    ['hu', 'du. 4:15', 16, 15],
    ['de', '9:30 Uhr abends', 21, 30],
    ['de', '9:30 pm', 21, 30],
    ['bg', '9:30 ч. сутринта', 9, 30],
    ['en', '2:30 at night', 2, 30],
    ['tr', 'gece 11:15', 23, 15],
    ['en', '12 noon', 12, 0],
  ])('knows the parts of a day in %s: %s', (language, text, hours, minutes) => {
    expect(readTypedTime(text, language, hours < 12)).toBe(hours * 60 + minutes);
    expect(readTypedTime(text, language)).toBe(hours * 60 + minutes);
  });

  it('refuses a word the language does not know, and one the hour contradicts', () => {
    for (const late of [true, false, undefined]) {
      expect(readTypedTime('9:30 xyz', 'en', late)).toBeUndefined();
      expect(readTypedTime('晚上9:30', 'en', late)).toBeUndefined();
      expect(readTypedTime('14:30 am', 'en', late)).toBeUndefined();
      expect(readTypedTime('9 pm 30', 'en', late)).toBeUndefined();
    }
  });

  it('reads what the card itself writes, in every language and every half hour', async () => {
    for (const language of CARD_LANGUAGES) {
      for (let time = 0; time < 1440; time += 30) {
        const at = new Date(2026, 0, 1, Math.floor(time / 60), time % 60);
        for (const hour24 of [true, false]) {
          const text = formatTime(at, hour24, false, language);
          const read = readTypedTime(text, language, hour24 ? undefined : time < 720);
          expect([language, text, read]).toEqual([language, text, time]);
        }
      }
    }
  });
});
