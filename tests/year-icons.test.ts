/** When the small icons of a year come on screen: once Home Assistant has their shapes. */

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { showIcons } from '../src/year/icons';

/** An icon as Home Assistant draws one: an element inside its own, which gets its shape later. */
const icon = (name: string, shaped = false) => {
  const made = document.createElement('ha-icon');
  made.setAttribute('icon', name);
  const inner = document.createElement('ha-svg-icon');
  made.attachShadow({ mode: 'open' }).append(inner);
  inner.attachShadow({ mode: 'open' }).innerHTML = '<svg><g></g></svg>';
  if (shaped) shape(made);
  return made;
};
const shape = (each: Element) =>
  each
    .shadowRoot!.querySelector('ha-svg-icon')!
    .shadowRoot!.querySelector('g')!
    .append(document.createElementNS('http://www.w3.org/2000/svg', 'path'));
const year = (...icons: Element[]) => {
  const planner = document.createElement('div');
  if (icons.length) {
    const held = document.createElement('span');
    held.className = 'year-icons';
    held.append(...icons);
    planner.append(held);
  }
  document.body.append(planner);
  showIcons(planner);
  return planner;
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => {
  document.body.replaceChildren();
  vi.useRealTimers();
});

describe('the small icons of a year', () => {
  it('come at once, as soon as each has its shape', () => {
    const [bins, office] = [icon('mdi:bins'), icon('mdi:office')];
    const planner = year(bins, office);
    expect(planner.dataset.icons).toBe('waiting');
    shape(bins);
    vi.advanceTimersByTime(500);
    expect(planner.dataset.icons).toBe('waiting');
    shape(office);
    vi.advanceTimersByTime(100);
    expect(planner.dataset.icons).toBe('shown');
    // Known from then on, so the next year waits for neither, and nothing hides one drawn already.
    expect(year(icon('mdi:bins')).dataset.icons).toBe('shown');
    planner.firstElementChild!.append(icon('mdi:new'));
    showIcons(planner);
    expect(planner.dataset.icons).toBe('shown');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('are waited for only once there are any, and not for longer than ten seconds', () => {
    const planner = year();
    expect(planner.dataset.icons).toBeUndefined();
    planner.append(...year(icon('mdi:none')).children);
    showIcons(planner);
    expect(planner.dataset.icons).toBe('waiting');
    vi.advanceTimersByTime(9_900);
    expect(planner.dataset.icons).toBe('waiting');
    vi.advanceTimersByTime(200);
    expect(planner.dataset.icons).toBe('shown');
  });

  it('are nobody’s to wait for once the year is gone', () => {
    const planner = year(icon('mdi:gone'));
    planner.remove();
    vi.advanceTimersByTime(100);
    expect([planner.dataset.icons, vi.getTimerCount()]).toEqual([undefined, 0]);
    document.body.append(planner);
    showIcons(planner);
    expect(planner.dataset.icons).toBe('waiting');
  });
});
