/**
 * The header's controls as Month and the Day grid trade them (spec B §5.2), apart from the motion
 * that plays them: which control is which across the two draws, and where each sets out from.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApertureCopy } from '../src/rendering/aperture-copy';
import { controlParts, headerControls, holdControls } from '../src/rendering/month-day-controls';

const OUTER = { left: 0, top: 0, right: 500, bottom: 300 };

/** A card whose header row holds the title's block and an end group of named controls. */
function header(drawn: ReadonlyArray<readonly [string, string, DOMRect]>) {
  const card = document.createElement('div');
  const row = card.appendChild(document.createElement('div'));
  row.className = 'card-toolbar toolbar-heading';
  const title = row.appendChild(document.createElement('div'));
  title.className = 'toolbar-identity';
  title.textContent = 'February 2027';
  const end = row.appendChild(document.createElement('div'));
  end.className = 'toolbar-heading-end';
  document.body.append(card);
  vi.spyOn(card, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 500, 300));
  const draw = (list: typeof drawn) => {
    end.replaceChildren();
    return list.map(([name, words, box]) => {
      const control = end.appendChild(document.createElement('button'));
      control.className = name;
      control.textContent = words;
      vi.spyOn(control, 'getBoundingClientRect').mockReturnValue(box);
      return control;
    });
  };
  return { card, draw, controls: draw(drawn) };
}

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

describe("the header's controls", () => {
  it('tells controls apart by what they are and say, two alike by their order, the title none', () => {
    const { card } = header([
      ['toolbar-button', '', new DOMRect(0, 5, 20, 20)],
      ['toolbar-button', '', new DOMRect(30, 5, 20, 20)],
      ['day-way-back', 'February', new DOMRect(60, 5, 70, 20)],
    ]);
    expect([...headerControls(card).keys()]).toEqual([
      'toolbar-button|#0',
      'toolbar-button|#1',
      'day-way-back|February#0',
    ]);
  });

  it('fades out a control whose words change and fades the new words in, rather than sliding', () => {
    const { card, draw } = header([['day-way-back', '2027', new DOMRect(380, 5, 60, 20)]]);
    const root = document.createElement('div').attachShadow({ mode: 'open' });
    const held = holdControls(card, OUTER, OUTER, new ApertureCopy(performance.now() + 1000));
    const [now] = draw([['day-way-back', 'February', new DOMRect(370, 5, 70, 20)]]);
    const { parts, copies } = controlParts(held, card, root);
    expect(copies).toHaveLength(1);
    expect(copies[0].parentNode).toBe(root);
    expect(parts.map(({ element, frames }) => [element, frames])).toEqual([
      [now, [{ opacity: 0 }, { opacity: 1 }]],
      [copies[0], [{ opacity: 1 }, { opacity: 0 }]],
    ]);
  });

  it('slides a control to where it stands without the pose it was frozen at', () => {
    const { card, controls } = header([['date-navigation', '', new DOMRect(446, 5, 60, 20)]]);
    const held = holdControls(card, OUTER, OUTER, new ApertureCopy(performance.now() + 1000));
    // The same element, frozen 6 px along: it stands at 440 without it.
    const [arrows] = controls;
    arrows.style.transform = 'translate(6px, 0px)';
    const root = document.createElement('div').attachShadow({ mode: 'open' });
    const { parts } = controlParts(held, card, root);
    expect(parts.map(({ element, frames }) => [element, frames])).toEqual([
      [arrows, [{ transform: 'translate(6px, 0px)' }, { transform: 'translate(0px, 0px)' }]],
    ]);
  });

  it('leaves out a control the card does not paint, and one that stays where it was', () => {
    const { card, controls, draw } = header([
      ['refresh-button', '', new DOMRect(0, 5, 20, 20)],
      ['search-button', '', new DOMRect(30, 5, 20, 20)],
    ]);
    controls[1].style.opacity = '0';
    const held = holdControls(card, OUTER, OUTER, new ApertureCopy(performance.now() + 1000));
    expect(held.map(({ key }) => key)).toEqual(['refresh-button|#0']);
    draw([['refresh-button', '', new DOMRect(0, 5, 20, 20)]]);
    const root = document.createElement('div').attachShadow({ mode: 'open' });
    expect(controlParts(held, card, root)).toEqual({ parts: [], copies: [] });
  });
});
