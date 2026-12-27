/**
 * The date someone's own Home Assistant format gives (`date_format: custom`), against what Home
 * Assistant's `formatDateNumeric` does with it: a part each, in the profile's language.
 */
import { type CSSResult, render } from 'lit';
import { describe, expect, it } from 'vitest';

import { renderDateField } from '../src/rendering/date-field';
import { EVENT_POPOVER_TAG } from '../src/rendering/event-popover';
import { CARD_LANGUAGES } from '../src/translations/language-codes';

const drawn = (value: string, customFormat: string | undefined, language = 'en') => {
  const host = document.createElement('div');
  render(
    renderDateField({
      ids: ['label', 'value'],
      label: 'Start',
      value,
      language,
      numericLanguage: language,
      format: 'custom',
      customFormat,
      onOpen: () => undefined,
    }),
    host,
  );
  return host.querySelector('bdi')!.textContent;
};

describe('a date format of one’s own', () => {
  it.each([
    ['YYYY-MM-DD', '2026-01-05'],
    ['D.M.YY', '5.1.26'],
    ['DD/MM/YYYY', '05/01/2026'],
    ['MM.DD YY', '01.05 26'],
    ['DD. MM. YYYY', '05. 01. 2026'],
    ['YYYYMMDD', '20260105'],
    ['DD   MM  YY', '05   01  26'],
  ])('draws %s', (pattern, expected) => {
    expect(drawn('2026-01-05', pattern)).toBe(expected);
  });

  it.each([
    undefined,
    '',
    'YYYY-MM',
    'YYYY-YY-MM-DD',
    'YYYY-MM-DD-DD',
    'YYY-MM-DD',
    'YYYY-MMM-DD',
    'YYYY_MM_DD',
    'yyyy-mm-dd',
    'YYYY-MM-DD hh',
    'toString',
  ])('falls back to the language’s format for %j', (pattern) => {
    expect(drawn('2026-01-05', pattern)).toBe('1/5/2026');
  });

  it('keeps its spaces on screen', () => {
    const styles = [customElements.get(EVENT_POPOVER_TAG)!].flatMap(
      (element) => (element as unknown as { elementStyles: CSSResult[] }).elementStyles,
    );
    const css = styles.map(({ cssText }) => cssText).join('\n');
    expect(css).toMatch(/\.date-value\s*\{[^}]*white-space:\s*pre-wrap/);
  });

  it('reads as the same date in every language of the card', () => {
    for (const language of CARD_LANGUAGES) {
      // Thai counts years as its own format does, and as Home Assistant's fields do.
      const [year, short] = language === 'th' ? ['2569', '69'] : ['2026', '26'];
      expect(drawn('2026-01-05', 'YYYY-MM-DD', language), language).toBe(`${year}-01-05`);
      expect(drawn('2026-11-23', 'D/M/YY', language), language).toBe(`23/11/${short}`);
    }
  });
});
