import { afterEach, describe, expect, it, vi } from 'vitest';

import { registerGroundColors } from '../src/rendering/surface';

afterEach(() => vi.unstubAllGlobals());

describe('the colors the ground under pinned rows is laid from', () => {
  it('are registered as colors, so a gradient in one leaves the ground standing', () => {
    const registerProperty = vi.fn();
    vi.stubGlobal('CSS', { registerProperty });
    registerGroundColors();
    expect(registerProperty.mock.calls.map(([definition]) => definition)).toEqual(
      ['card', 'page', 'window']
        .map((layer) => `--calendar-card-ground-${layer}`)
        .map((name) => ({
          name,
          syntax: '<color>',
          inherits: true,
          initialValue: 'transparent',
        })),
    );
  });

  it('are left as they are where they are registered already, or cannot be', () => {
    const registerProperty = vi.fn(() => {
      throw new DOMException('already registered', 'InvalidModificationError');
    });
    vi.stubGlobal('CSS', { registerProperty });
    expect(registerGroundColors).not.toThrow();
    expect(registerProperty).toHaveBeenCalledTimes(3);
    vi.stubGlobal('CSS', undefined);
    expect(registerGroundColors).not.toThrow();
  });
});
