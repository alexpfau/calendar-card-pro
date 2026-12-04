import { afterEach, expect, it, vi } from 'vitest';

import { createSwitchMotion } from '../src/utils/switch-motion';

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

it('preserves nested scroll offsets and property-bound weather icons without replaying still pictures', () => {
  const root = document.body
    .appendChild(document.createElement('div'))
    .attachShadow({ mode: 'open' });
  root.innerHTML = `<ha-card><section>
    <div class="scroll"><div class="nested"><ha-icon></ha-icon><img src="/local/anna.png"></div></div>
    <header><img src="/local/ben.png"></header>
  </section></ha-card>`;
  const card = root.querySelector<HTMLElement>('ha-card')!;
  const pane = card.querySelector('section')!;
  const scroll = pane.querySelector('.scroll')!;
  const nested = pane.querySelector('.nested')!;
  const icon = pane.querySelector('ha-icon')!;
  Object.assign(icon, { icon: 'mdi:weather-sunny' });
  scroll.scrollTop = 73;
  nested.scrollTop = 200;
  nested.scrollLeft = -27;
  vi.spyOn(pane, 'getBoundingClientRect').mockReturnValue(new DOMRect(10, 10, 300, 240));

  const targets: Element[] = [];
  vi.spyOn(Element.prototype, 'animate').mockImplementation(function (this: Element) {
    targets.push(this);
    return { finished: new Promise(() => {}), cancel: vi.fn() } as unknown as Animation;
  });
  const motion = createSwitchMotion();
  expect(motion.capture(card, pane, 1, 'header')).toBe(true);
  expect(motion.play(card, pane)).toBe(true);

  // The animation's target has access to the outgoing copy; the live card's queries do not.
  const [leaving, ...arriving] = targets;
  expect(leaving.querySelector('.scroll')?.scrollTop).toBe(73);
  expect(leaving.querySelector('.nested')?.scrollTop).toBe(200);
  expect(leaving.querySelector('.nested')?.scrollLeft).toBe(-27);
  expect(leaving.querySelector('ha-icon')).toHaveProperty('icon', 'mdi:weather-sunny');
  expect(leaving.querySelector<HTMLImageElement>('.nested img')?.decoding).toBe('sync');
  expect(leaving.querySelector('header img')?.hasAttribute('src')).toBe(false);
  expect(pane.querySelector<HTMLImageElement>('.nested img')?.decoding).toBe('sync');
  expect(pane.querySelector('header img')?.hasAttribute('decoding')).toBe(false);
  expect(arriving).toEqual([scroll, scroll]);

  motion.cancel();
  expect(card.querySelector('[data-switch-exit]')).toBeNull();
});
