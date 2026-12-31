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

  it('counts the way back drawn on its own under the title, where no toolbar holds it', () => {
    const card = document.createElement('div');
    const head = card.appendChild(document.createElement('div'));
    head.className = 'header-container';
    head.appendChild(document.createElement('h1')).className = 'card-header';
    const way = head.appendChild(document.createElement('button'));
    way.className = 'day-way-back';
    way.textContent = 'February';
    expect([...headerControls(card)]).toEqual([['day-way-back|February#0', way]]);
  });

  it('fades out a control whose words change and fades the new words in, rather than sliding', () => {
    const { card, draw } = header([['day-way-back', '2027', new DOMRect(380, 5, 60, 20)]]);
    const root = document.createElement('div').attachShadow({ mode: 'open' });
    const held = holdControls(card, OUTER, OUTER, new ApertureCopy(performance.now() + 1000));
    const [now] = draw([['day-way-back', 'February', new DOMRect(370, 5, 70, 20)]]);
    const { parts, copies, attach } = controlParts(held, card, root);
    expect(copies).toHaveLength(1);
    // Not on the card till its effect is in, so a failure to install leaves nothing standing.
    expect(copies[0].copy.isConnected).toBe(false);
    attach();
    expect(copies[0].copy.parentNode).toBe(root);
    expect(parts.map(({ element, frames }) => [element, frames])).toEqual([
      [now, [{ opacity: 0 }, { opacity: 1 }]],
      [copies[0].copy, [{ opacity: 1 }, { opacity: 0 }]],
    ]);
  });

  it('crossfades a control coming back with the copy still fading it out, from where that paints', () => {
    // Day's way back, then Month's mode button: going to Day the mode button left as a copy.
    const { card, draw } = header([['mode-menu-slot', 'Full Month', new DOMRect(370, 5, 70, 20)]]);
    const root = card.appendChild(document.createElement('div')).attachShadow({ mode: 'open' });
    const held = holdControls(card, OUTER, OUTER, new ApertureCopy(performance.now() + 1000));
    draw([['day-way-back', 'March', new DOMRect(380, 5, 60, 20)]]);
    const { copies, attach } = controlParts(held, card, root);
    attach();
    expect(copies.map(({ key }) => key)).toEqual(['mode-menu-slot|Full Month#0']);
    // Back turns it around with the copy frozen at 0.4, and Month draws the button 4 px left.
    const [{ copy }] = copies;
    copy.style.opacity = '0.4';
    const turned = holdControls(card, OUTER, OUTER, new ApertureCopy(performance.now() + 1000));
    const [button] = draw([['mode-menu-slot', 'Full Month', new DOMRect(366, 5, 70, 20)]]);
    const { parts } = controlParts(turned, card, root, copies);
    const of = (element: Element) => parts.find((part) => part.element === element);
    expect(of(button)).toEqual({
      element: button,
      frames: [
        { transform: 'translate(4px, 0px)', opacity: 0 },
        { opacity: 1, offset: 0.35 },
        { transform: 'translate(0px, 0px)', opacity: 1 },
      ],
      live: true,
    });
    expect(of(copy)).toEqual({
      element: copy,
      frames: [
        { transform: 'translate(0px, 0px)', opacity: 0.4 },
        { opacity: 0, offset: 0.35 },
        { transform: 'translate(-4px, 0px)', opacity: 0 },
      ],
    });
  });

  it('hands over from a copy frozen part way along, where its pose paints it', () => {
    const { card, draw } = header([['mode-menu-slot', 'Full Month', new DOMRect(370, 5, 70, 20)]]);
    const root = card.appendChild(document.createElement('div')).attachShadow({ mode: 'open' });
    const held = holdControls(card, OUTER, OUTER, new ApertureCopy(performance.now() + 1000));
    draw([['day-way-back', 'March', new DOMRect(380, 5, 60, 20)]]);
    const { copies, attach } = controlParts(held, card, root);
    attach();
    // A turn froze the copy 6 px along its way, at 0.4.
    const [{ copy }] = copies;
    copy.style.opacity = '0.4';
    copy.style.transform = 'translate(6px, 0px)';
    const turned = holdControls(card, OUTER, OUTER, new ApertureCopy(performance.now() + 1000));
    const [button] = draw([['mode-menu-slot', 'Full Month', new DOMRect(366, 5, 70, 20)]]);
    const { parts } = controlParts(turned, card, root, copies);
    const of = (element: Element) => parts.find((part) => part.element === element);
    expect(of(button)!.frames).toEqual([
      { transform: 'translate(10px, 0px)', opacity: 0 },
      { opacity: 1, offset: 0.35 },
      { transform: 'translate(0px, 0px)', opacity: 1 },
    ]);
    expect(of(copy)!.frames).toEqual([
      { transform: 'translate(6px, 0px)', opacity: 0.4 },
      { opacity: 0, offset: 0.35 },
      { transform: 'translate(-4px, 0px)', opacity: 0 },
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

  it('copies a control frozen part way at the box it paints at, not moved by its pose again', () => {
    const { card, controls } = header([['date-navigation', '', new DOMRect(446, 5, 60, 20)]]);
    controls[0].style.transform = 'translate(6px, 0px)';
    const [held] = holdControls(card, OUTER, OUTER, new ApertureCopy(performance.now() + 1000));
    const twin = held.copy!.querySelector<HTMLElement>('.date-navigation')!;
    expect(twin.style.transform).toBe('');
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
    expect(controlParts(held, card, root)).toMatchObject({ parts: [], copies: [] });
  });

  it('fades every copy repeated turns left, handing over from the most opaque alone', () => {
    // Two turns each left a copy of the mode button: one frozen at 0.4, the next at 0.3.
    const { card, draw } = header([['mode-menu-slot', 'Full Month', new DOMRect(370, 5, 70, 20)]]);
    const root = card.appendChild(document.createElement('div')).attachShadow({ mode: 'open' });
    const left = () => {
      const [held] = holdControls(card, OUTER, OUTER, new ApertureCopy(performance.now() + 1000));
      return { key: held.key, box: held.box, copy: held.copy! };
    };
    const older = left();
    const newer = left();
    const spent = left();
    root.append(older.copy, newer.copy, spent.copy);
    older.copy.style.opacity = '0.4';
    newer.copy.style.opacity = '0.3';
    spent.copy.style.opacity = '0';
    const [button] = draw([['mode-menu-slot', 'Full Month', new DOMRect(370, 5, 70, 20)]]);
    const { parts, copies, attach } = controlParts([], card, root, [older, newer, spent]);
    const of = (element: Element) => parts.filter((part) => part.element === element);
    expect(of(button).map(({ frames }) => frames)).toEqual([
      [{ opacity: 0 }, { opacity: 1, offset: 0.35 }, { opacity: 1 }],
    ]);
    expect(of(older.copy).map(({ frames }) => frames)).toEqual([
      [{ opacity: 0.4 }, { opacity: 0, offset: 0.35 }, { opacity: 0 }],
    ]);
    expect(of(newer.copy)).toEqual([
      {
        element: newer.copy,
        frames: [{ opacity: 0.3 }, { opacity: 0 }],
        duration: 100,
        easing: 'linear',
      },
    ]);
    expect(of(spent.copy)).toEqual([]);
    expect(copies.map(({ copy }) => copy)).toEqual([older.copy, newer.copy]);
    attach();
    expect(spent.copy.isConnected).toBe(false);
    expect([older.copy.isConnected, newer.copy.isConnected]).toEqual([true, true]);
  });

  it('fades out every copy of a control that does not come back', () => {
    const { card, draw } = header([['mode-menu-slot', 'Full Month', new DOMRect(370, 5, 70, 20)]]);
    const root = card.appendChild(document.createElement('div')).attachShadow({ mode: 'open' });
    const [a, b] = [0, 1].map(() => {
      const [held] = holdControls(card, OUTER, OUTER, new ApertureCopy(performance.now() + 1000));
      return { key: held.key, box: held.box, copy: held.copy! };
    });
    root.append(a.copy, b.copy);
    a.copy.style.opacity = '0.4';
    b.copy.style.opacity = '0.3';
    draw([['day-way-back', 'March', new DOMRect(380, 5, 60, 20)]]);
    const { parts } = controlParts([], card, root, [a, b]);
    expect(parts.filter(({ element }) => element === a.copy || element === b.copy)).toHaveLength(2);
  });
});
