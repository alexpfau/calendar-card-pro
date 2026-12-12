/**
 * `resolveEffectiveConfig` remembers its answer per configuration object and view.
 *
 * What this pins is the memo itself, and that `tests/setup/freeze-remembered.ts` is in force for
 * the suite: with it, any code that changes a resolved configuration, or the answer it was given,
 * throws where it does. Without it, the same code passes and leaves a stale answer for the next
 * caller, which is why the first test here fails if the setup is ever dropped.
 */

import { describe, expect, it } from 'vitest';

import { buildConfig } from './fixtures';
import { resolveEffectiveConfig, resolveViewOption } from '../src/config/view';

describe('the remembered effective configuration', () => {
  it('is frozen for the suite, with the configuration and the blocks it was resolved from', () => {
    const config = buildConfig({ view: 'grid', time_grid: { event_font_size: '13px' } });
    const resolved = resolveEffectiveConfig(config, 'grid');

    expect(Object.isFrozen(config)).toBe(true);
    expect(Object.isFrozen(config.time_grid)).toBe(true);
    expect(Object.isFrozen(resolved)).toBe(true);
    expect(() => {
      config.days_to_show = 9;
    }).toThrow(TypeError);
    expect(() => {
      resolved.show_location = true;
    }).toThrow(TypeError);
  });

  it('answers the same object for the same configuration and view, and recomputes for a new one', () => {
    const config = buildConfig({ view: 'column', column: { days_to_show: 5 } });
    const first = resolveEffectiveConfig(config, 'column');

    expect(resolveEffectiveConfig(config, 'column')).toBe(first);
    expect(resolveEffectiveConfig(config, 'grid')).not.toBe(first);
    expect(resolveViewOption(config, 'days_to_show', 'column')).toBe(5);

    const edited = { ...config, column: { days_to_show: 2 } };
    expect(resolveEffectiveConfig(edited, 'column')).not.toBe(first);
    expect(resolveViewOption(edited, 'days_to_show', 'column')).toBe(2);
  });
});
