/**
 * How a configuration is told from another (`src/utils/view-choice.ts`): the fingerprint v7 kept its
 * choices under ignores key order and nothing else. The choices are `device-choices.test.ts`'s.
 */

import { describe, expect, it } from 'vitest';

import { canonicalJson, configFingerprint } from '../src/utils/view-choice';

describe('the configuration fingerprint', () => {
  it('ignores the order of keys, at every depth', () => {
    const a = { type: 'custom:x', view: 'grid', toolbar: { show: true, add_event: false } };
    const b = { toolbar: { add_event: false, show: true }, view: 'grid', type: 'custom:x' };

    expect(canonicalJson(a)).toBe(canonicalJson(b));
    expect(configFingerprint(a)).toBe(configFingerprint(b));
  });

  it('keeps the order of arrays, which carries meaning', () => {
    const a = { entities: ['calendar.anna', 'calendar.ben'] };
    const b = { entities: ['calendar.ben', 'calendar.anna'] };

    expect(configFingerprint(a)).not.toBe(configFingerprint(b));
  });

  it('changes with any value, nested ones included', () => {
    const base = { view: 'list', toolbar: { show: true } };

    expect(configFingerprint({ ...base, title: 'Family' })).not.toBe(configFingerprint(base));
    expect(configFingerprint({ ...base, toolbar: { show: false } })).not.toBe(
      configFingerprint(base),
    );
  });

  it('reads an absent key and an undefined one as the same configuration', () => {
    expect(configFingerprint({ view: 'list', title: undefined })).toBe(
      configFingerprint({ view: 'list' }),
    );
  });
});
