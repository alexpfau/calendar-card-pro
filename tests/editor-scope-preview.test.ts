/**
 * The preview following the layout being edited (`views/scope-preview.ts`): the preview's own card drawn in
 * the layout being edited, through its `setConfig`, following Home Assistant's rebuilds, and given
 * the configuration as written back once it is to show the card as it opens. Nothing reaches Home
 * Assistant.
 */

import { describe, expect, it } from 'vitest';

import { pagesOf } from './helpers/editor-host';
import { placeOf } from '../src/rendering/editor/views/pick';
import { ScopePreview } from '../src/rendering/editor/views/scope-preview';

type FakeCard = HTMLElement & {
  setConfig: (config: unknown) => void;
  calls: unknown[];
  setLayoutPreviewSwitching: (enabled: boolean) => void;
  switching: boolean;
  setPreviewFullSize: (full: boolean) => void;
  full: boolean;
};

/**
 * A card that records what it is configured with, as Home Assistant's preview holds one.
 *
 * @returns The card
 */
function fakeCard(): FakeCard {
  const card = document.createElement('div') as unknown as FakeCard;
  card.calls = [];
  // By page, as these tests write a card.
  card.setConfig = (config) => {
    const given = config as Record<string, unknown>;
    const pages = given.config_version === 8 ? pagesOf(given)! : { ...given };
    delete pages.config_version;
    card.calls.push(pages);
  };
  card.switching = false;
  card.setLayoutPreviewSwitching = (enabled) => {
    card.switching = enabled;
  };
  card.full = false;
  card.setPreviewFullSize = (full) => {
    card.full = full;
  };
  return card;
}

/**
 * A finder of the card first in an element, watching nothing.
 *
 * @param parent - The element
 * @returns The finder
 */
const firstIn = (parent: Element) => () => ({
  card: (parent.firstElementChild as HTMLElement | null) ?? undefined,
  roots: [],
});

const settle = () => new Promise((resolve) => setTimeout(resolve, 0));

describe('the preview of the layout being edited', () => {
  const written = { type: 'custom:calendar-card-pro', view: 'grid', days_to_show: 3 };

  it('tells the card that it is drawn as full size, while it is, and writes nothing for it', () => {
    document.body.innerHTML = '';
    const parent = document.createElement('div');
    document.body.append(parent);
    const card = fakeCard();
    parent.append(card);
    const preview = new ScopePreview(firstIn(parent));
    const want = { view: 'month', config: written, authored: written } as const;
    preview.sync({ ...want, fullSize: true });
    expect([card.full, card.calls]).toEqual([true, [{ ...written, view: 'month' }]]);
    preview.sync({ ...want, view: 'list' });
    expect(card.full).toBe(false);
    preview.sync({ ...want, fullSize: true });
    preview.stop();
    expect(card.full).toBe(false);
  });

  it('draws the layout asked for, once, and the card as written again once released', () => {
    document.body.innerHTML = '';
    const parent = document.createElement('div');
    document.body.append(parent);
    const card = fakeCard();
    parent.append(card);
    const preview = new ScopePreview(firstIn(parent));

    preview.sync({ view: 'list', config: written, authored: written });
    expect(card.calls).toEqual([{ ...written, view: 'list' }]);
    // A render that changes nothing configures nothing.
    preview.sync({ view: 'list', config: written, authored: written });
    expect(card.calls).toHaveLength(1);

    preview.sync(undefined);
    expect(card.calls).toEqual([{ ...written, view: 'list' }, written]);
    // Released again is no change.
    preview.sync(undefined);
    expect(card.calls).toHaveLength(2);
  });

  it('hands the card back the configuration as written, not as laid under the layout', () => {
    // Columns, which the switcher does not offer, is drawn without the switcher; released, the
    // card as it opens has its switcher again.
    document.body.innerHTML = '';
    const parent = document.createElement('div');
    document.body.append(parent);
    const card = fakeCard();
    parent.append(card);
    const preview = new ScopePreview(firstIn(parent));
    const authored = {
      ...written,
      toolbar: { show: true, view_switcher_layouts: ['grid', 'list'] },
    };
    const laid = { ...authored, toolbar: { ...authored.toolbar, view_switcher: false } };
    preview.sync({ view: 'column', config: laid, authored });
    preview.sync(undefined);
    expect(card.calls).toMatchObject([
      { view: 'column', toolbar: { view_switcher: false } },
      { view: 'grid', toolbar: authored.toolbar },
    ]);
    expect((card.calls[1] as typeof authored).toolbar).toEqual(authored.toolbar);
  });

  /**
   * The dialog as Home Assistant draws it: a shadow root holding the editor and the preview, the
   * card inside an element that wraps it.
   *
   * @returns The dialog's root, and a way to rebuild the preview as Home Assistant does
   */
  function dialog() {
    document.body.innerHTML = '';
    const host = document.createElement('div');
    document.body.append(host);
    const root = host.attachShadow({ mode: 'open' });
    const editor = document.createElement('div');
    const preview = document.createElement('div');
    root.append(editor, preview);
    const build = (): FakeCard => {
      // Configured with the YAML before it is put in place, as `hui-card` does.
      const card = fakeCard();
      card.className = 'card';
      card.setConfig(written);
      const wrapper = document.createElement('div');
      wrapper.append(card);
      preview.replaceChildren(wrapper);
      return card;
    };
    const clear = () => preview.replaceChildren();
    const find = () => placeOf(editor, preview.querySelector<HTMLElement>('.card') ?? undefined);
    return { build, clear, find };
  }

  it('follows Home Assistant’s rebuild of the card, and leaves alone a card it replaced', async () => {
    const { build, find } = dialog();
    const first = build();
    const preview = new ScopePreview(find);
    preview.sync(undefined, true);
    expect(first.switching).toBe(true);
    preview.sync({ view: 'column', config: written, authored: written });
    expect(first.calls).toEqual([written, { ...written, view: 'column' }]);
    expect(first.switching).toBe(false);

    // A sections dashboard builds the element around the card anew too, so its parent is gone.
    const second = build();
    await settle();
    expect(second.calls).toEqual([written, { ...written, view: 'column' }]);
    expect(first.switching).toBe(false);
    expect(second.switching).toBe(false);

    // Released after the rebuild: the new card goes back to the YAML, the old one is gone.
    preview.sync(undefined, true);
    expect(second.calls[second.calls.length - 1]).toEqual(written);
    expect(second.switching).toBe(true);
    expect(first.calls).toEqual([written, { ...written, view: 'column' }]);

    // Released, a rebuild is Home Assistant's alone.
    preview.sync(undefined);
    expect(second.switching).toBe(false);
    const third = build();
    await settle();
    expect(third.calls).toEqual([written]);
  });

  it('follows a card that is away for a while before the next is put in place', async () => {
    const { build, clear, find } = dialog();
    build();
    const preview = new ScopePreview(find);
    preview.sync({ view: 'column', config: written, authored: written });
    clear();
    await settle();
    const next = build();
    await settle();
    expect(next.calls).toEqual([written, { ...written, view: 'column' }]);
  });

  it('has the section size the card again for a Quick Setup or Split preview, and back', () => {
    // Home Assistant's section sizes the card's slot again on `card-updated` from `hui-card`, the
    // card's parent. A layout previewed alone keeps the slot; one shown after a Quick Setup
    // preview keeps the slot that sized, until the card as written sizes it back.
    document.body.innerHTML = '';
    const parent = document.createElement('div');
    document.body.append(parent);
    const card = fakeCard();
    parent.append(card);
    let updated = 0;
    parent.addEventListener('card-updated', () => updated++);
    const preview = new ScopePreview(firstIn(parent));
    const story = { ...written, view: 'month' };

    preview.sync({ view: 'list', config: written, authored: written });
    preview.sync(undefined);
    expect(updated).toBe(0);

    preview.sync({ config: story, authored: written });
    expect(updated).toBe(1);
    preview.sync({ view: 'list', config: written, authored: written });
    expect(updated).toBe(2);
    preview.sync(undefined);
    expect(updated).toBe(3);
    expect(card.calls[card.calls.length - 1]).toEqual(written);

    preview.sync({ config: story, authored: written });
    preview.sync(undefined);
    expect(updated).toBe(5);
    preview.sync(undefined);
    expect(updated).toBe(5);

    // The same where the preview may try layouts, which keeps the card paired as it is restored.
    preview.sync({ config: story, authored: written });
    preview.sync({ view: 'list', config: written, authored: written });
    preview.sync(undefined, true);
    expect(updated).toBe(8);
    expect(card.calls[card.calls.length - 1]).toEqual(written);
    preview.sync({ view: 'list', config: written, authored: written });
    preview.sync(undefined, true);
    expect(updated).toBe(8);
  });

  /** Two cards side by side, each configured by Home Assistant with an object of its own. */
  function two() {
    document.body.innerHTML = '';
    const [a, b] = ['A', 'B'].map((title) => {
      const card = Object.assign(fakeCard(), {
        given: { config: { ...written, title } as unknown },
      });
      document.body.append(card);
      return card;
    });
    let edited: FakeCard | undefined = a;
    const preview = new ScopePreview(() => ({ card: edited, roots: [] }));
    return { a, b, preview, edit: (card: FakeCard | undefined) => (edited = card) };
  }
  const story = { ...written, view: 'month' };

  it('gives each card back its own configuration once the editor edits another', () => {
    const { a, b, preview, edit } = two();
    preview.sync({ config: story, authored: { ...written, title: 'A' } });
    edit(b);
    preview.sync({ config: { ...story, title: 'B' }, authored: { ...written, title: 'B' } });
    expect(a.calls).toEqual([story, a.given.config]);
    preview.sync(undefined);
    expect(a.calls).toHaveLength(2);
    expect(b.calls).toEqual([{ ...story, title: 'B' }, b.given.config]);

    // Ended before the editor looked again: still the first card's own, not the editor's now.
    const again = two();
    again.preview.sync({ config: story, authored: { ...written, title: 'A' } });
    again.edit(again.b);
    again.preview.wrote({ ...written, title: 'B, edited' });
    again.preview.sync(undefined);
    expect(again.a.calls).toEqual([story, again.a.given.config]);
    expect(again.b.calls).toEqual([]);
  });

  it('leaves a card alone that Home Assistant configured again in place', () => {
    const { a, preview } = two();
    preview.sync({ config: story, authored: written });
    a.given = { config: { ...written, title: 'A, edited' } };
    preview.sync(undefined);
    expect(a.calls).toEqual([story]);

    // Still wanted, it is drawn on again, and then given back what it was given last.
    const next = two();
    const want = { config: story, authored: written };
    next.preview.sync(want);
    next.a.given = { config: { ...written, title: 'A, edited' } };
    next.preview.sync(want);
    next.preview.sync(undefined);
    expect(next.a.calls).toEqual([story, story, next.a.given.config]);
  });

  it('knows that Home Assistant configured the card again even with the same object', () => {
    const { a, preview } = two();
    preview.sync({ config: story, authored: written });
    preview.wrote(story);
    // Configured with another and back, each call a holder of its own.
    const { config } = a.given;
    a.given = { config: { ...written, title: 'A, edited' } };
    a.given = { config };
    preview.sync(undefined);
    expect(a.calls).toEqual([story]);
  });

  it('has noted what it draws by the time anything hears of it', () => {
    const { a, preview } = two();
    const want = { config: story, authored: written };
    let heard = 0;
    // A wrapper that has the preview looked for again as the card is sized.
    document.body.addEventListener('card-updated', () => {
      if (heard++ < 5) preview.sync(want);
    });
    preview.sync(want);
    expect(a.calls).toEqual([story]);
    expect(heard).toBe(1);
  });

  it('hands the card what the editor wrote for it, until Home Assistant builds it anew', () => {
    const { a, preview } = two();
    preview.sync({ config: story, authored: written });
    preview.wrote(story);
    preview.sync(undefined);
    expect(a.calls).toEqual([story, story]);
  });

  it('does nothing where no preview is found', () => {
    const preview = new ScopePreview(() => ({ roots: [] }));
    expect(() => preview.sync({ view: 'list', config: written, authored: written })).not.toThrow();
    expect(() => preview.sync(undefined)).not.toThrow();
  });
});
