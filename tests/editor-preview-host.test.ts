/**
 * Quick Setup's and Split's previews against Home Assistant's own editor (`preview.ts`): what the
 * code editor's YAML shows, and so what Save stores, while a preview is on the card.
 *
 * The host is Home Assistant's `hui-element-editor` in the parts that decide that, copied rather
 * than imitated: it takes a `config-changed` only in its visual editor (`_handleUIConfigChanged`,
 * `if (!this.GUImode) return`), drops a value equal to the one it holds, answers each write by
 * handing the editor its value after an await (`_updateConfigElement`), and in the code editor
 * detaches the editor and shows its value as the YAML. The dialog's preview builds a new card
 * from that value on every change, configured before it is put in place, as `hui-card` does. A
 * test that fired the event at a host without the guard would pass where Home Assistant fails.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { answerNullForFocusElsewhere } from './helpers/active-element';
import {
  fakeHass,
  goEntry,
  goOverview,
  goPage,
  keysOf,
  storedEntries,
} from './helpers/editor-host';
import * as Config from '../src/config/config';
import { PREVIEW_CHANGED_EVENT } from '../src/config/constants';
import type * as Types from '../src/config/types';
import { CalendarCardProEditor } from '../src/rendering/editor/element';
import { equalConfigs } from '../src/rendering/editor/value';

const EDITOR_TAG = 'preview-host-test-editor';
if (!customElements.get(EDITOR_TAG))
  customElements.define(EDITOR_TAG, class extends CalendarCardProEditor {});

type Card = HTMLElementTagNameMap['calendar-card-pro-dev'];
type Editor = CalendarCardProEditor & { updateComplete: Promise<boolean> };
type Raw = Record<string, unknown>;

const OPENING: Raw = {
  type: 'custom:calendar-card-pro-dev',
  config_version: Config.CURRENT_CONFIG_VERSION,
  title: 'Our Week',
  // In the profile shape, so the card opens as written and nothing an upgrade writes stands
  // between what Home Assistant holds and what the card draws.
  profiles: [
    { id: 'anna', calendars: ['calendar.anna'] },
    { id: 'ben', calendars: [{ entity: 'calendar.ben', color: '#123456' }] },
  ],
};

const STATES = {
  'calendar.anna': { state: 'off', attributes: { friendly_name: 'Anna' } },
  'calendar.ben': { state: 'off', attributes: { friendly_name: 'Ben' } },
  'weather.home': {},
};

/** What each card the preview built was last configured with. */
const shown = new WeakMap<Card, unknown[]>();

/**
 * A card as the dialog's preview builds one: configured, then in preview mode.
 *
 * @param config - Its configuration
 * @param asIs - Whether it is handed that very object, as Home Assistant hands it, not a copy
 * @returns The card
 */
function buildCard(config: Raw, asIs = false): Card {
  const card = document.createElement('calendar-card-pro-dev');
  vi.spyOn(card, 'updateEvents').mockResolvedValue();
  const setConfig = card.setConfig.bind(card);
  card.setConfig = (next: Types.Config) => {
    shown.set(card, [...(shown.get(card) ?? []), next]);
    setConfig(next);
  };
  card.setConfig((asIs ? config : structuredClone(config)) as unknown as Types.Config);
  card.preview = true;
  card.hass = fakeHass({ states: STATES });
  return card;
}

/**
 * Home Assistant's card dialog: `hui-element-editor` holding the editor in a shadow root of its
 * own, and the preview beside it.
 */
class Dialog {
  value: Raw;
  GUImode = true;
  /** Every value Home Assistant took from the editor. */
  readonly taken: Raw[] = [];
  readonly editor: Editor;
  private readonly _holder: ShadowRoot;
  private readonly _preview = document.createElement('div');

  /** Rebuilds the preview a task later, as `hui-card` does in its own update, not at once. */
  private readonly _late: boolean;

  constructor(config: Raw, options: { late?: boolean } = {}) {
    this._late = options.late ?? false;
    this.value = structuredClone(config);
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    const element = document.createElement('div');
    this._holder = element.attachShadow({ mode: 'open' });
    this.editor = document.createElement(EDITOR_TAG) as Editor;
    this.editor.hass = fakeHass({ states: STATES });
    this.editor.setConfig(structuredClone(config) as unknown as Types.Config);
    this.editor.addEventListener('config-changed', (event) =>
      this._uiChanged(event as CustomEvent),
    );
    this._holder.append(this.editor);
    root.append(element, this._preview);
    this._preview.append(buildCard(this.value));
    document.body.append(host);
  }

  /** The card the preview draws now. */
  get card(): Card {
    return this._preview.querySelector('calendar-card-pro-dev') as Card;
  }

  /** What the card shows now: what it was last configured with. */
  get drawn(): Raw {
    return shown.get(this.card)!.slice(-1)[0] as Raw;
  }

  /** `_handleUIConfigChanged`. */
  private _uiChanged(event: CustomEvent<{ config: Raw }>): void {
    event.stopPropagation();
    if (!this.GUImode) return;
    const config = event.detail.config;
    for (const key of Object.keys(config)) if (config[key] === undefined) delete config[key];
    this._setValue(config);
  }

  /** The `value` setter, `_setConfig` and `_updateConfigElement`, and the preview's rebuild. */
  private _setValue(config: Raw): void {
    if (equalConfigs(config, this.value)) return;
    this.value = config;
    this.taken.push(structuredClone(config));
    this._rebuild();
    void Promise.resolve().then(() => this.editor.setConfig(this.value as unknown as Types.Config));
  }

  /** The preview's `hui-card` building a new card from the value. */
  private _rebuild(): void {
    const build = () => this._preview.replaceChildren(buildCard(this.value));
    if (this._late) setTimeout(build, 0);
    else build();
  }

  /** `_handleYAMLChanged`: an edit in the code editor, which reaches the detached editor too. */
  editYaml(config: Raw): void {
    this.value = config;
    this._rebuild();
    void Promise.resolve().then(() => this.editor.setConfig(this.value as unknown as Types.Config));
  }

  /** Takes the preview's card away, or puts a new one back. */
  showCard(shown: boolean): void {
    if (shown) this._rebuild();
    else this._preview.replaceChildren();
  }

  /** The element the card sits in, where `hui-card` would listen. */
  get wrapper(): HTMLElement {
    return this._preview;
  }

  /** `toggleMode`: the code editor detaches the visual editor, which it puts back on return. */
  async toggleMode(): Promise<void> {
    this.GUImode = !this.GUImode;
    if (this.GUImode) this._holder.append(this.editor);
    else this.editor.remove();
    await settle(this.editor);
  }

  /** What the code editor shows, and what Save stores. */
  get yaml(): Raw {
    return this.value;
  }
}

async function settle(editor: Editor): Promise<void> {
  for (let round = 0; round < 4; round++) {
    await editor.updateComplete;
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

async function press(editor: Editor, selector: string): Promise<void> {
  const control = editor.shadowRoot!.querySelector<HTMLElement>(selector);
  if (control === null) throw new Error(`No control ${selector}`);
  control.click();
  await settle(editor);
}

async function open(config: Raw = OPENING, options: { late?: boolean } = {}): Promise<Dialog> {
  const dialog = new Dialog(config, options);
  await settle(dialog.editor);
  return dialog;
}

/** Quick Setup opened and the Family Hub picked, which previews it. */
async function quickSetup(dialog: { editor: Editor }): Promise<void> {
  await press(dialog.editor, '[data-quick-setup-open]');
  await press(dialog.editor, '[data-story="family_hub"]');
}

/** Split opened on Ben's entry and moved on to Colors, which previews both parts. */
async function split(dialog: { editor: Editor }): Promise<void> {
  await goEntry(dialog.editor, keysOf(dialog.editor, 'entry')[1]);
  await press(dialog.editor, '[data-focus="split-row"]');
  await press(dialog.editor, '[data-focus="split-next"]');
}

/** The calendar entries a configuration holds, across its profiles. */
const entityCount = (config: Raw): number => storedEntries(config).length;

answerNullForFocusElsewhere();

afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  document.body.replaceChildren();
});

describe('a preview on the card, with Home Assistant’s editor beside it', () => {
  it('leaves a Quick Setup preview out of the YAML when the code editor opens', async () => {
    const dialog = await open();
    await quickSetup(dialog);

    // The card draws the story; Home Assistant holds the card as it was.
    expect(dialog.drawn).toMatchObject({ view: 'time_grid', weather_entity: 'weather.home' });
    expect(dialog.taken).toEqual([]);

    await dialog.toggleMode();

    expect(dialog.yaml).toEqual(OPENING);
    // The preview goes too: the card shows what Save would keep.
    expect(equalConfigs(dialog.drawn, OPENING)).toBe(true);
  });

  it('draws a Quick Setup preview again on the way back from the code editor', async () => {
    const dialog = await open();
    await quickSetup(dialog);
    await dialog.toggleMode();
    await dialog.toggleMode();

    expect(dialog.editor.shadowRoot!.querySelector('[data-quick-setup]')).not.toBeNull();
    expect(dialog.drawn).toMatchObject({ view: 'time_grid' });
    expect(dialog.taken).toEqual([]);
  });

  it('leaves a Split preview out of the YAML when the code editor opens', async () => {
    const dialog = await open();
    await split(dialog);

    expect(entityCount(dialog.drawn)).toBe(3);
    expect(dialog.taken).toEqual([]);

    await dialog.toggleMode();

    expect(dialog.yaml).toEqual(OPENING);
    expect(equalConfigs(dialog.drawn, OPENING)).toBe(true);
  });

  it('writes Quick Setup once, on Apply, and one Undo takes it back', async () => {
    const dialog = await open();
    await quickSetup(dialog);
    while (dialog.editor.shadowRoot!.querySelector('[data-quick-setup-next]') !== null) {
      await press(dialog.editor, '[data-quick-setup-next]');
    }
    expect(dialog.taken).toEqual([]);

    await press(dialog.editor, '[data-quick-setup-apply]');

    expect(dialog.taken).toHaveLength(1);
    expect(dialog.yaml).toMatchObject({ view: 'time_grid', title: 'Our Week' });
    expect(equalConfigs(dialog.drawn, dialog.yaml)).toBe(true);
    // Kept: the echo of the Apply leaves the editor on the result.
    await dialog.toggleMode();
    expect(dialog.yaml).toMatchObject({ view: 'time_grid' });
    await dialog.toggleMode();

    await press(dialog.editor, '[data-focus="undo"]');
    expect(dialog.yaml).toEqual(OPENING);
  });

  it('writes Split once, on Split, and one Undo takes it back', async () => {
    const dialog = await open();
    await split(dialog);
    await press(dialog.editor, '[data-focus="split-next"]');
    expect(dialog.taken).toEqual([]);

    await press(dialog.editor, '[data-focus="split-apply"]');

    expect(dialog.taken).toHaveLength(1);
    expect(entityCount(dialog.yaml)).toBe(3);
    expect(equalConfigs(dialog.drawn, dialog.yaml)).toBe(true);

    await press(dialog.editor, '[data-focus="split-undo"]');
    expect(dialog.yaml).toEqual(OPENING);
  });

  it('cancels Quick Setup and Split without writing, the card as it was', async () => {
    const dialog = await open();
    await quickSetup(dialog);
    await press(dialog.editor, '[data-quick-setup-cancel]');
    expect(equalConfigs(dialog.drawn, OPENING)).toBe(true);

    await split(dialog);
    await press(dialog.editor, '[data-focus="split-close"]');
    expect(equalConfigs(dialog.drawn, OPENING)).toBe(true);

    expect(dialog.taken).toEqual([]);
    expect(dialog.yaml).toEqual(OPENING);
  });

  it('takes a Split preview back when it returns to How', async () => {
    const dialog = await open();
    await split(dialog);
    await press(dialog.editor, '[data-focus="split-back"]');

    expect(equalConfigs(dialog.drawn, OPENING)).toBe(true);
    expect(dialog.taken).toEqual([]);
  });

  it('hands a card Home Assistant has not rebuilt yet what Apply wrote, not what it opened on', async () => {
    const dialog = await open(OPENING, { late: true });
    await quickSetup(dialog);
    while (dialog.editor.shadowRoot!.querySelector('[data-quick-setup-next]') !== null) {
      await press(dialog.editor, '[data-quick-setup-next]');
    }
    const card = dialog.card;
    const before = shown.get(card)!.length;

    dialog.editor.shadowRoot!.querySelector<HTMLElement>('[data-quick-setup-apply]')!.click();
    await dialog.editor.updateComplete;

    // The editor lets go of the card before Home Assistant replaces it, handing it the result.
    expect(dialog.card).toBe(card);
    expect(shown.get(card)!.slice(before)).toEqual([dialog.yaml]);
    expect(dialog.yaml).toMatchObject({ view: 'time_grid' });
  });

  it('draws on the card once it is found, though it was not as Quick Setup or Split opened', async () => {
    const dialog = await open();
    dialog.showCard(false);
    await press(dialog.editor, '[data-quick-setup-open]');
    dialog.showCard(true);
    await press(dialog.editor, '[data-story="family_hub"]');

    expect(dialog.taken).toEqual([]);
    expect(dialog.drawn).toMatchObject({ view: 'time_grid' });
    await press(dialog.editor, '[data-quick-setup-cancel]');

    await goEntry(dialog.editor, keysOf(dialog.editor, 'entry')[1]);
    dialog.showCard(false);
    await press(dialog.editor, '[data-focus="split-row"]');
    dialog.showCard(true);
    await press(dialog.editor, '[data-focus="split-next"]');

    expect(dialog.taken).toEqual([]);
    expect(entityCount(dialog.drawn)).toBe(3);
  });

  it('keeps Quick Setup open when the code editor sends back the card unchanged', async () => {
    // Saved with only a comment edited, Home Assistant sends the YAML again: the editor's own
    // write of this card would leave out the removed option, and that is no change of the user's.
    const old = { ...OPENING, row_spacing: '4px' };
    const dialog = await open(old);
    await quickSetup(dialog);
    await dialog.toggleMode();
    dialog.editYaml(structuredClone(old));
    await settle(dialog.editor);
    await dialog.toggleMode();

    expect(dialog.editor.shadowRoot!.querySelector('[data-quick-setup]')).not.toBeNull();
    expect(dialog.drawn).toMatchObject({ view: 'time_grid' });
    expect(dialog.taken).toEqual([]);
  });

  it('closes Quick Setup on an edit in the code editor, even one that matches the editor’s own write', async () => {
    // The editor writes a card from before v3.0.0's removals without the removed option; an edit
    // that removes it by hand is still the user's, and Apply must not bring it back.
    const old = { ...OPENING, row_spacing: '4px' };
    const dialog = await open(old);
    await quickSetup(dialog);
    await dialog.toggleMode();
    const edited = { ...OPENING };
    dialog.editYaml(edited);
    await settle(dialog.editor);
    await dialog.toggleMode();

    expect(dialog.editor.shadowRoot!.querySelector('[data-quick-setup]')).toBeNull();
    expect(dialog.yaml).toEqual(edited);
    expect(dialog.taken).toEqual([]);
  });

  it('tells the section to size the card again as a preview is drawn and taken back', async () => {
    const dialog = await open();
    let updated = 0;
    dialog.wrapper.addEventListener('card-updated', () => updated++);

    await quickSetup(dialog);
    expect(updated).toBe(1);
    await press(dialog.editor, '[data-quick-setup-cancel]');
    expect(updated).toBe(2);
  });
});

/**
 * Home Assistant's `hui-element-editor` as a stack nests it: one object in, by reference, handed on
 * to the editor it holds and out again as `config-changed`, and an equal value dropped for the one
 * it holds, whichever object it is.
 */
class ElementEditor extends HTMLElement {
  GUImode = true;
  content?: HTMLElement & { setConfig(config: Raw): void };
  /** What it hands its editor for a configuration (`StackOptions.toEditor`). */
  toEditor = (config: Raw): Raw => config;
  private _value?: Raw;

  get value(): Raw | undefined {
    return this._value;
  }

  set value(config: Raw | undefined) {
    if (config && this._value && equalConfigs(config, this._value)) return;
    this._value = config;
    this.hand();
  }

  /** `_setConfig` and `_updateConfigElement`. */
  hand(): void {
    void Promise.resolve().then(() => {
      this.content?.setConfig(this.toEditor(this._value!));
      this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this._value } }));
    });
  }

  /** `_handleYAMLChanged`: the parsed value is taken as it is, equal or not. */
  editYaml(config: Raw): void {
    this._value = config;
    this.hand();
  }

  hold(content: HTMLElement & { setConfig(config: Raw): void }): void {
    this.content = content;
    (this.shadowRoot ?? this.attachShadow({ mode: 'open' })).append(content);
    content.addEventListener('config-changed', (event) => {
      event.stopPropagation();
      if (this.GUImode) this.value = (event as CustomEvent<{ config: Raw }>).detail.config;
    });
  }

  toggleMode(): void {
    this.GUImode = !this.GUImode;
    if (this.GUImode) this.shadowRoot!.append(this.content!);
    else this.content!.remove();
  }
}
customElements.define('preview-host-element-editor', ElementEditor);

type StackConfig = Raw & { cards: Raw[] };
const isStack = (config: Raw): config is StackConfig => Array.isArray(config.cards);

/** `hui-stack-card-editor`: an element editor for the card on the tab selected. */
class StackEditor extends HTMLElement {
  _selectedCard = 0;
  toEditor = (config: Raw): Raw => config;
  config!: StackConfig;
  inner!: ElementEditor;

  setConfig(config: Raw): void {
    this.config = config as StackConfig;
    if (this.inner === undefined) this.select(this._selectedCard);
    else this.inner.value = this.config.cards[this._selectedCard];
  }

  /** `_handleSelectedCard`: another tab is another element editor, keyed by the tab. */
  select(tab: number): void {
    this._selectedCard = tab;
    this.inner?.remove();
    this.inner = document.createElement('preview-host-element-editor') as ElementEditor;
    const card = this.config.cards[tab];
    this.inner.toEditor = this.toEditor;
    this.inner.hold(editorFor(card, this.path, this.toEditor));
    this.inner.value = card;
    this.inner.addEventListener('config-changed', (event) => {
      event.stopPropagation();
      const cards = [...this.config.cards];
      cards[this._selectedCard] = (event as CustomEvent<{ config: Raw }>).detail.config;
      this.config = { ...this.config, cards };
      this.dispatchEvent(new CustomEvent('config-changed', { detail: { config: this.config } }));
    });
    (this.shadowRoot ?? this.attachShadow({ mode: 'open' })).append(this.inner);
  }

  /** The tabs to select in the stacks below, outermost first. */
  path: number[] = [];
}
customElements.define('preview-host-stack-editor', StackEditor);

function editorFor(
  config: Raw,
  path: number[],
  toEditor: (config: Raw) => Raw,
): HTMLElement & { setConfig(config: Raw): void } {
  if (isStack(config)) {
    const editor = document.createElement('preview-host-stack-editor') as StackEditor;
    [editor._selectedCard = 0, ...editor.path] = path;
    editor.toEditor = toEditor;
    return editor;
  }
  const editor = document.createElement(EDITOR_TAG) as Editor;
  editor.hass = fakeHass({ states: STATES });
  return editor as unknown as HTMLElement & { setConfig(config: Raw): void };
}

/** How a stack in the preview differs from Home Assistant's of today. */
interface StackOptions {
  /** The tabs to select, outermost first. */
  path?: number[];
  /**
   * Marks its cards with `editMode` alone, and not before the next `hass` where it was configured
   * anew, as Home Assistant did before mid-2024.
   */
  old?: boolean;
  /** What each editor is handed: card-mod's copy, without the key it adds. */
  toEditor?: (config: Raw) => Raw;
  /** What a container hands the card it draws, and which cards it draws. */
  handed?: (config: Raw) => Raw;
  drawn?: (config: Raw, at: number) => boolean;
}

/** Home Assistant's card dialog on a stack: the editors nested, and `hui-stack-card` drawn. */
class StackDialog {
  readonly outer: ElementEditor;
  /** Every configuration the dialog took, the one it opened on left out. */
  readonly taken: Raw[] = [];
  held: Raw;
  private readonly _preview = document.createElement('div');

  constructor(
    config: StackConfig,
    private readonly _options: StackOptions = {},
  ) {
    this.held = config;
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    this.outer = document.createElement('preview-host-element-editor') as ElementEditor;
    const toEditor = _options.toEditor ?? ((each: Raw) => each);
    this.outer.toEditor = toEditor;
    this.outer.hold(editorFor(config, _options.path ?? [0], toEditor));
    this.outer.addEventListener('config-changed', (event) => {
      const next = (event as CustomEvent<{ config: Raw }>).detail.config;
      if (next === this.held) return;
      this.held = next;
      this.taken.push(structuredClone(next));
      this.rebuild();
    });
    this.outer.value = config;
    root.append(this.outer, this._preview);
    this.rebuild();
    document.body.append(host);
  }

  /** The preview's `hui-card` building everything anew from the configuration held. */
  rebuild(): void {
    this._preview.replaceChildren(this._build(this.held));
  }

  private _build(config: Raw): HTMLElement {
    const wrapper = document.createElement('div');
    if (isStack(config)) {
      const stack = document.createElement('div');
      const root = stack.attachShadow({ mode: 'open' });
      const drawn = config.cards.filter(this._options.drawn ?? (() => true));
      const cards = drawn.map((card) => this._build(this._options.handed?.(card) ?? card));
      // Lit renders the cards into the stack only after it was put in place, and the stack tells
      // them they are a preview only after that, each through its `hui-card`'s own update.
      setTimeout(async () => {
        root.append(...cards);
        for (let update = 0; update < 3; update++) await Promise.resolve();
        const mark = () => {
          for (const card of cards.map((each) => each.querySelector('calendar-card-pro-dev'))) {
            if (card !== null) card[this._options.old ? 'editMode' : 'preview'] = true;
          }
        };
        if (this._options.old) this.nextHass = mark;
        else mark();
      });
      wrapper.append(stack);
    } else if (config.type === OPENING.type) {
      const card = buildCard(config, true);
      card.preview = false;
      wrapper.append(card);
    }
    return wrapper;
  }

  /** What the next `hass` does to the cards an old stack drew: only then does it mark them. */
  nextHass?: () => void;

  /** The innermost stack's editor. */
  get stack(): StackEditor {
    let stack = this.outer.content as StackEditor;
    while (stack.inner.content instanceof StackEditor) stack = stack.inner.content;
    return stack;
  }

  /** The editor of the card on the tab selected. */
  get editor(): Editor {
    return this.stack.inner.content as unknown as Editor;
  }

  /** The cards of ours the preview draws, in order. */
  get cards(): Card[] {
    const found: Card[] = [];
    const walk = (node: ParentNode): void => {
      for (const each of node.querySelectorAll<Card>('*')) {
        if (each.localName === 'calendar-card-pro-dev') found.push(each);
        else if (each.shadowRoot) walk(each.shadowRoot);
      }
    };
    walk(this._preview);
    return found;
  }

  /** What each of them shows: `written`, or `preview` for anything Home Assistant does not hold. */
  get shows(): string[] {
    return this.cards.map((card) => {
      const last = shown.get(card)!.slice(-1)[0] as Raw;
      return equalConfigs(last, card.given!.config as Raw) ? 'written' : 'preview';
    });
  }
}

async function openStack(config: StackConfig, options?: StackOptions): Promise<StackDialog> {
  const dialog = new StackDialog(config, options);
  await new Promise((resolve) => setTimeout(resolve, 0));
  await settle(dialog.editor);
  expect(dialog.taken).toEqual([]);
  return dialog;
}

/** Our card under another title, so no two are equal unless a test wants them so. */
const ours = (title = 'Our Week'): Raw => ({ ...structuredClone(OPENING), title });
const stackOf = (...cards: Raw[]): StackConfig => ({ type: 'vertical-stack', cards });

/** Opens a layout's Which Events page, from wherever the editor is. */
async function openLayout(dialog: StackDialog, scope: Types.EffectiveView): Promise<void> {
  (dialog.editor as unknown as { _nav: unknown })._nav = {
    route: { kind: 'page', page: 'which_events', scope },
    trail: [{ route: { kind: 'overview' } }],
  };
  dialog.editor.requestUpdate();
  await settle(dialog.editor);
}

describe('a preview in a stack’s editor (backlog item 914)', () => {
  it.each([
    ['Quick Setup', quickSetup],
    ['Split', split],
  ])('draws %s on the card edited alone, and writes nothing', async (_, run) => {
    const dialog = await openStack(stackOf(ours('Sibling'), ours()), { path: [1] });
    await run(dialog);

    expect(dialog.shows).toEqual(['written', 'preview']);
    expect(dialog.taken).toEqual([]);

    // Another tab takes the editor away, and with it the preview.
    dialog.stack.select(0);
    await settle(dialog.editor);
    expect(dialog.shows).toEqual(['written', 'written']);
    expect(dialog.taken).toEqual([]);
  });

  it('finds the card in a stack in a stack', async () => {
    const inner = { type: 'horizontal-stack', cards: [ours('Sibling'), ours()] };
    const dialog = await openStack(stackOf(ours('First'), inner), { path: [1, 1] });
    await quickSetup(dialog);
    expect(dialog.shows).toEqual(['written', 'written', 'preview']);
    expect(dialog.taken).toEqual([]);
  });

  it('leaves the preview out of the YAML when the dialog’s code editor opens, and draws it again on the way back', async () => {
    const opening = stackOf(ours(), ours('Sibling'));
    const dialog = await openStack(opening);
    await quickSetup(dialog);

    dialog.outer.toggleMode();
    await settle(dialog.editor);
    expect(dialog.outer.value).toBe(opening);
    expect(dialog.shows).toEqual(['written', 'written']);

    dialog.outer.toggleMode();
    await settle(dialog.editor);
    expect(dialog.shows).toEqual(['preview', 'written']);
    expect(dialog.taken).toEqual([]);
  });

  it('writes once, on Apply, and one Undo takes it back, the sibling untouched', async () => {
    const dialog = await openStack(stackOf(ours(), ours('Sibling')));
    await quickSetup(dialog);
    while (dialog.editor.shadowRoot!.querySelector('[data-quick-setup-next]') !== null) {
      await press(dialog.editor, '[data-quick-setup-next]');
    }
    await press(dialog.editor, '[data-quick-setup-apply]');

    expect(dialog.taken).toHaveLength(1);
    const [card, sibling] = (dialog.held as StackConfig).cards;
    expect(card).toMatchObject({ view: 'time_grid', title: 'Our Week' });
    expect(sibling).toEqual(ours('Sibling'));
    expect(dialog.shows).toEqual(['written', 'written']);

    await press(dialog.editor, '[data-focus="undo"]');
    expect(dialog.held).toEqual(stackOf(ours(), ours('Sibling')));
  });

  it('follows the card through a rebuild, as when the stack’s own title changes', async () => {
    const dialog = await openStack(stackOf(ours('Sibling'), ours()), { path: [1] });
    await quickSetup(dialog);
    const before = dialog.cards[1];

    dialog.outer.value = { ...dialog.held, title: 'Today' };
    await settle(dialog.editor);

    expect(dialog.cards[1]).not.toBe(before);
    expect(dialog.shows).toEqual(['written', 'preview']);
  });

  it('puts the card back on Cancel, and draws the layout of the page a split is left for', async () => {
    const dialog = await openStack(stackOf(ours(), ours('Sibling')));
    await quickSetup(dialog);
    await press(dialog.editor, '[data-quick-setup-cancel]');
    expect(dialog.shows).toEqual(['written', 'written']);

    await split(dialog);
    expect(dialog.shows).toEqual(['preview', 'written']);
    await openLayout(dialog, 'grid');
    expect(dialog.shows).toEqual(['preview', 'written']);
    expect(shown.get(dialog.cards[0])!.slice(-1)[0]).toEqual({ ...ours(), view: 'time_grid' });
    await goOverview(dialog.editor);
    await settle(dialog.editor);
    expect(dialog.shows).toEqual(['written', 'written']);
    expect(dialog.taken).toEqual([]);
  });

  it('tells two equal cards apart', async () => {
    const dialog = await openStack(stackOf(ours(), ours(), ours()), { path: [1] });
    await quickSetup(dialog);
    expect(dialog.shows).toEqual(['written', 'preview', 'written']);
  });

  it('draws on neither of two cards that are one object, as a YAML anchor makes them, and still applies', async () => {
    const shared = ours();
    const dialog = await openStack(stackOf(shared, shared), { path: [1] });
    await quickSetup(dialog);
    expect(dialog.shows).toEqual(['written', 'written']);
    expect(dialog.taken).toEqual([]);

    while (dialog.editor.shadowRoot!.querySelector('[data-quick-setup-next]') !== null) {
      await press(dialog.editor, '[data-quick-setup-next]');
    }
    await press(dialog.editor, '[data-quick-setup-apply]');
    expect((dialog.held as StackConfig).cards).toMatchObject([ours(), { view: 'time_grid' }]);
    expect(dialog.taken).toHaveLength(1);
  });

  it('draws on neither where a container shows only one of the two', async () => {
    const shared = ours();
    const dialog = await openStack(stackOf(shared, shared), {
      path: [1],
      drawn: (_config, at) => at === 0,
    });
    await quickSetup(dialog);
    expect(dialog.shows).toEqual(['written']);
  });

  it('finds the card after the dialog’s code editor read the YAML anew, an equal sibling beside it', async () => {
    // Every object is new then, but the nested editor keeps its own for an unchanged card.
    const dialog = await openStack(stackOf(ours(), ours('Sibling')));
    dialog.outer.editYaml(stackOf(ours(), ours()));
    await settle(dialog.editor);
    await quickSetup(dialog);
    expect(dialog.shows).toEqual(['preview', 'written']);
  });

  it.each([
    ['side by side', stackOf(ours(), ours()), [1], ['written', 'preview']],
    [
      'in a stack in a stack',
      stackOf(ours(), stackOf(ours(), ours())),
      [1, 0],
      ['written', 'preview', 'written'],
    ],
    [
      'with a key of card-mod’s own',
      stackOf(ours(), { ...ours(), card_mod: { style: 'ha-card {}' } }),
      [1],
      ['written', 'preview'],
    ],
  ])(
    'finds the card where card-mod hands every editor a copy: %s',
    async (_, config, path, shows) => {
      const toEditor = ({ card_mod: _own, ...rest }: Raw): Raw => structuredClone(rest);
      const dialog = await openStack(config, { path, toEditor });
      await quickSetup(dialog);
      expect(dialog.shows).toEqual(shows);
      expect(dialog.taken).toEqual([]);
    },
  );

  it('trusts a container’s editor only where the card on the tab it names is this one', async () => {
    const named = async (
      config: StackConfig,
      tab: number | undefined,
      toEditor?: (each: Raw) => Raw,
      at = 1,
    ) => {
      const dialog = await openStack(config, { path: [at], toEditor });
      const { stack } = dialog;
      const selected = stack._selectedCard;
      Object.defineProperty(stack, '_selectedCard', {
        get: () => (new Error().stack!.includes('findEditedCard') ? tab : selected),
      });
      await quickSetup(dialog);
      return dialog.shows;
    };
    // None named: the very object the editor holds, equal siblings or not, but no copy of it.
    const apart = stackOf(ours('Sibling'), ours());
    expect(await named(apart, undefined)).toEqual(['written', 'preview']);
    expect(await named(stackOf(ours(), ours()), undefined)).toEqual(['written', 'preview']);
    expect(await named(apart, undefined, (each) => structuredClone(each))).toEqual([
      'written',
      'written',
    ]);
    // A container of one card has one slot.
    expect(await named(stackOf(ours()), undefined, (each) => structuredClone(each), 0)).toEqual([
      'preview',
    ]);
    // Unless that slot holds another by now, as while a change is on its way to the editor.
    const moved = await openStack(stackOf(ours()));
    const next = stackOf(ours('Edited'));
    Object.defineProperty(moved.stack, '_selectedCard', { get: () => undefined });
    Object.defineProperty(moved.outer, 'value', { get: () => next });
    moved.held = next;
    moved.rebuild();
    await quickSetup(moved);
    expect(moved.shows).toEqual(['written']);
    // Another card's tab named.
    expect(await named(apart, 0)).toEqual(['written', 'written']);
  });

  it('never takes a drawn card for the one because it is equal, not even the only one', async () => {
    // A container that hands on copies, so no drawn card is told by its object.
    const copies = { handed: (config: Raw) => structuredClone(config) };
    const dialog = await openStack(stackOf(ours('Sibling'), ours()), { path: [1], ...copies });
    await quickSetup(dialog);
    expect(dialog.shows).toEqual(['written', 'written']);

    // Two equal cards, only the sibling drawn, and the sibling changed before it is built anew: the
    // one drawn is then the only card equal to the one edited, and still the sibling.
    const twins = await openStack(stackOf(ours(), ours()), {
      path: [1],
      drawn: (_config, at) => at === 0,
    });
    await press(twins.editor, '[data-quick-setup-open]');
    const old = twins.cards[0];
    twins.rebuild = () => {};
    twins.outer.value = stackOf(ours('Sibling, edited'), ours());
    await settle(twins.editor);
    await press(twins.editor, '[data-story="family_hub"]');
    expect(twins.cards).toEqual([old]);
    expect(twins.shows).toEqual(['written']);
  });

  it('gives a card back its own when the editor takes on another while both stay in place', async () => {
    const dialog = await openStack(stackOf(ours(), ours('Sibling')));
    await quickSetup(dialog);
    expect(dialog.shows).toEqual(['preview', 'written']);
    // The editor kept, and handed the sibling, as a host that does not key its editors by tab does.
    dialog.stack._selectedCard = 1;
    dialog.stack.inner.value = dialog.stack.config.cards[1];
    await settle(dialog.editor);
    expect(dialog.shows).toEqual(['written', 'written']);
    expect(dialog.cards.map((card) => (shown.get(card)!.slice(-1)[0] as Raw).title)).toEqual([
      'Our Week',
      'Sibling',
    ]);
  });

  it('draws on no card where a container’s editor holds this one itself, next to its preview', async () => {
    const outer = document.createElement('preview-host-element-editor') as ElementEditor;
    const container = document.createElement('div') as unknown as StackEditor;
    const editor = editorFor(ours(), [], (each) => each) as unknown as Editor;
    container.append(editor);
    container.setConfig = () => {};
    outer.hold(container);
    outer.value = stackOf(ours('Sibling'), ours());
    editor.setConfig(ours() as unknown as Types.Config);
    const sibling = buildCard(ours('Sibling'), true);
    const host = document.createElement('div');
    host.attachShadow({ mode: 'open' }).append(outer, sibling);
    document.body.append(host);
    await settle(editor);
    const configured = shown.get(sibling)!.length;

    await quickSetup({ editor });
    expect(shown.get(sibling)).toHaveLength(configured);
  });

  it('never draws on the dashboard’s own card behind the dialog, which holds the same object', async () => {
    const opening = stackOf(ours(), ours('Sibling'));
    const dialog = await openStack(opening, { drawn: () => false });
    const behind = buildCard(opening.cards[0], true);
    document.body.append(behind);
    // As Home Assistant has it: the dialog and the dashboard under one root.
    const page = document.createElement('div');
    document.body.append(page);
    page
      .attachShadow({ mode: 'open' })
      .append(behind, (dialog.outer.getRootNode() as ShadowRoot).host);
    await settle(dialog.editor);
    const configured = shown.get(behind)!.length;

    await quickSetup(dialog);
    expect(shown.get(behind)).toHaveLength(configured);
    expect(dialog.taken).toEqual([]);
  });

  it('finds the card in Home Assistant’s older preview once it is marked, with editMode alone', async () => {
    const dialog = await openStack(stackOf(ours('Sibling'), ours()), { path: [1], old: true });
    await quickSetup(dialog);
    // A card not told that it is a preview is never drawn on.
    expect(dialog.shows).toEqual(['written', 'written']);

    // Told much later, by a `hass` that draws nothing new in the editor.
    await new Promise((resolve) => setTimeout(resolve, 50));
    dialog.nextHass!();
    await dialog.cards[1].updateComplete;
    expect(dialog.shows).toEqual(['written', 'preview']);

    // The mark taken away again takes the preview with it.
    dialog.cards[1].editMode = false;
    await dialog.cards[1].updateComplete;
    expect(dialog.shows).toEqual(['written', 'written']);
    expect(dialog.taken).toEqual([]);
  });

  it('is told once of a card marked again as it is configured', async () => {
    const dialog = await openStack(stackOf(ours(), ours('Sibling')));
    const [card] = dialog.cards;
    let told = 0;
    card.addEventListener(PREVIEW_CHANGED_EVENT, () => told++);
    card.addEventListener('card-updated', () => (card.preview = true));
    const before = shown.get(card)!.length;
    await quickSetup(dialog);
    card.preview = false;
    card.preview = true;
    await settle(dialog.editor);
    expect(told).toBe(0);
    expect(shown.get(card)).toHaveLength(before + 1);
  });

  it('draws nothing where the tab named contradicts the object the editor holds', async () => {
    // A host that keeps one editor for every tab: on an equal card it keeps the first one's object.
    const dialog = await openStack(stackOf(ours(), ours()));
    await quickSetup(dialog);
    expect(dialog.shows).toEqual(['preview', 'written']);
    const { stack } = dialog;
    for (const [tab, shows] of [
      [1, ['written', 'written']],
      [0, ['preview', 'written']],
    ] as const) {
      stack._selectedCard = tab;
      stack.inner.value = stack.config.cards[tab];
      expect(stack.inner.value).toBe(stack.config.cards[0]);
      dialog.editor.requestUpdate();
      await settle(dialog.editor);
      expect(dialog.shows).toEqual(shows);
    }
    expect(dialog.taken).toEqual([]);
  });
});

describe('Pick From Preview in a stack’s editor (backlog item 922)', () => {
  const button = (dialog: StackDialog) =>
    dialog.editor.shadowRoot!.querySelector<HTMLElement>('[data-focus="pick"]');
  const said = (dialog: StackDialog) =>
    dialog.editor.shadowRoot!.querySelector('.scope-preview-text')?.textContent?.trim();
  const layers = (dialog: StackDialog) =>
    dialog.cards.map((card) => card.shadowRoot!.querySelector('.ccp-pick-layer') !== null);
  const pointAt = (card: Card, type: string) =>
    card
      .shadowRoot!.querySelector('.card-header')!
      .dispatchEvent(new MouseEvent(type, { bubbles: true, composed: true, cancelable: true }));

  it('works on the card edited alone, and opens what is clicked on it', async () => {
    const dialog = await openStack(stackOf(ours(), ours(), ours('Sibling')), { path: [1] });
    await press(dialog.editor, '[data-focus="pick"]');
    expect(layers(dialog)).toEqual([false, true, false]);

    // Nothing on the others opens anything.
    pointAt(dialog.cards[0], 'click');
    pointAt(dialog.cards[2], 'click');
    await settle(dialog.editor);
    expect(button(dialog)!.getAttribute('aria-pressed')).toBe('true');

    pointAt(dialog.cards[1], 'click');
    await settle(dialog.editor);
    expect(
      dialog.editor.shadowRoot!.querySelector('.page[data-page="card_header"]'),
    ).not.toBeNull();
    expect(layers(dialog)).toEqual([false, false, false]);
    expect(dialog.taken).toEqual([]);
  });

  it.each([
    ['the overview', undefined],
    // The page of the layout the card opens in, where the preview is asked for nothing.
    ['a page that draws nothing of its own', 'list'],
  ] as const)('goes on in the card that takes its place, on %s', async (_, scope) => {
    const dialog = await openStack(stackOf(ours('Sibling'), ours()), { path: [1] });
    if (scope !== undefined) await openLayout(dialog, scope);
    await press(dialog.editor, '[data-focus="pick"]');
    const [, before] = dialog.cards;
    const kept = button(dialog);
    dialog.outer.value = { ...dialog.held, title: 'Today' };
    await settle(dialog.editor);
    expect(dialog.cards[1]).not.toBe(before);
    expect(layers(dialog)).toEqual([false, true]);
    // The very button, so it was never away in between, when the stack had no cards yet.
    expect(button(dialog)).toBe(kept);
    expect(kept!.getAttribute('aria-pressed')).toBe('true');
  });

  it('ends on Escape though the press that started it focused nothing, as Safari’s', async () => {
    const dialog = await openStack(stackOf(ours(), ours('Sibling')));
    const outside = document.body.appendChild(document.createElement('button'));
    outside.focus();
    const start = button(dialog)!;
    const focused = vi.spyOn(start, 'focus');
    start.dispatchEvent(new MouseEvent('click', { bubbles: true, composed: true }));
    await settle(dialog.editor);
    expect(dialog.editor.shadowRoot!.activeElement).toBe(start);
    expect(focused).toHaveBeenCalledWith({ preventScroll: true });

    const heard = vi.fn();
    dialog.outer.addEventListener('keydown', heard);
    const escape = { key: 'Escape', bubbles: true, composed: true, cancelable: true };
    start.dispatchEvent(new KeyboardEvent('keydown', escape));
    await settle(dialog.editor);
    expect(layers(dialog)).toEqual([false, false]);
    expect(button(dialog)!.getAttribute('aria-pressed')).toBe('false');
    // The dialog never hears of it, so it stays open.
    expect(heard).not.toHaveBeenCalled();
  });

  describe('Escape with focus elsewhere', () => {
    /** Presses Escape on an element, and says whether anything past the editor's dialog heard of it. */
    const escapeOn = (target: Element): boolean => {
      const heard = vi.fn();
      // Where Home Assistant's dialog closes from, and the browser its own.
      window.addEventListener('keydown', heard);
      const event = new KeyboardEvent('keydown', {
        key: 'Escape',
        bubbles: true,
        composed: true,
        cancelable: true,
      });
      target.dispatchEvent(event);
      window.removeEventListener('keydown', heard);
      expect(event.defaultPrevented).toBe(heard.mock.calls.length === 0);
      return heard.mock.calls.length > 0;
    };
    const picking = (dialog: StackDialog) =>
      button(dialog)!.getAttribute('aria-pressed') === 'true';
    const within = (dialog: StackDialog, markup: string): Element => {
      const place = document.createElement('div');
      place.innerHTML = markup;
      (dialog.outer.getRootNode() as ShadowRoot).append(place);
      return place.querySelector('[data-focused]')!;
    };

    it.each([
      ['on the dialog itself', '<dialog open data-focused></dialog>'],
      ['on a button of the dialog’s', '<dialog open><button data-focused></button></dialog>'],
    ])('ends the pick alone, %s, and then lets go', async (_, markup) => {
      const dialog = await openStack(stackOf(ours(), ours('Sibling')));
      const focused = within(dialog, markup);
      expect(escapeOn(focused)).toBe(true);

      await press(dialog.editor, '[data-focus="pick"]');
      expect(escapeOn(focused)).toBe(false);
      await settle(dialog.editor);
      expect(picking(dialog)).toBe(false);
      expect(layers(dialog)).toEqual([false, false]);
      expect(escapeOn(focused)).toBe(true);
    });

    it('ends it from a sibling and from the card edited, whatever it says of itself', async () => {
      for (const at of [0, 1]) {
        const dialog = await openStack(stackOf(ours(), ours('Sibling')));
        await press(dialog.editor, '[data-focus="pick"]');
        const header = dialog.cards[at].shadowRoot!.querySelector('.card-header')!;
        if (at === 0) header.setAttribute('aria-expanded', 'true');
        expect(escapeOn(header)).toBe(false);
        await settle(dialog.editor);
        expect(picking(dialog)).toBe(false);
      }
    });

    it.each([
      ['a popover', '<div popover="manual"><button data-focused></button></div>'],
      ['the button of an open list', '<button aria-expanded="true" data-focused></button>'],
      [
        'a dialog in the dialog',
        '<dialog open><dialog open><button data-focused></button></dialog></dialog>',
      ],
    ])('leaves it to %s on top', async (_, markup) => {
      const dialog = await openStack(stackOf(ours(), ours('Sibling')));
      await press(dialog.editor, '[data-focus="pick"]');
      expect(escapeOn(within(dialog, markup))).toBe(true);
      expect(picking(dialog)).toBe(true);
    });

    it('leaves it to a control of the editor that takes it for itself', async () => {
      const dialog = await openStack(stackOf(ours(), ours('Sibling')));
      await press(dialog.editor, '[data-focus="pick"]');
      const control = dialog.editor.shadowRoot!.querySelector('[data-focus="add"]')!;
      const taken = vi.fn((event: Event) => {
        event.preventDefault();
        event.stopPropagation();
      });
      control.addEventListener('keydown', taken);
      expect(escapeOn(control)).toBe(false);
      expect(taken).toHaveBeenCalledTimes(1);
      expect(picking(dialog)).toBe(true);
    });

    it('leaves it to another dialog', async () => {
      const dialog = await openStack(stackOf(ours(), ours('Sibling')));
      await press(dialog.editor, '[data-focus="pick"]');
      const other = document.body.appendChild(document.createElement('div'));
      const focused = document.createElement('button');
      other.attachShadow({ mode: 'open' }).append(focused);
      expect(escapeOn(focused)).toBe(true);
      expect(picking(dialog)).toBe(true);
    });
  });

  it('comes off a card still there the moment it is no longer certain', async () => {
    const dialog = await openStack(stackOf(ours(), ours()));
    await press(dialog.editor, '[data-focus="pick"]');
    expect(layers(dialog)).toEqual([true, false]);
    // One editor for both tabs, which keeps the first card's object on the equal second.
    dialog.stack._selectedCard = 1;
    dialog.editor.requestUpdate();
    await dialog.editor.updateComplete;
    expect(layers(dialog)).toEqual([false, false]);
  });

  it('ends with the tab, and is offered for the next', async () => {
    const dialog = await openStack(stackOf(ours(), ours('Sibling')));
    await press(dialog.editor, '[data-focus="pick"]');
    dialog.stack.select(1);
    expect(layers(dialog)).toEqual([false, false]);
    await settle(dialog.editor);
    expect(button(dialog)!.getAttribute('aria-pressed')).toBe('false');
    await press(dialog.editor, '[data-focus="pick"]');
    expect(layers(dialog)).toEqual([false, true]);
  });

  it('is not offered where the card is not certain, nor is a layout drawn', async () => {
    const shared = ours();
    const dialog = await openStack(stackOf(shared, shared), { path: [1] });
    expect(button(dialog)).toBeNull();
    await openLayout(dialog, 'grid');
    expect(dialog.shows).toEqual(['written', 'written']);
    // Nor said to be: neither a layout's page nor Full-Size Settings speaks of the preview.
    expect(said(dialog)).toBeUndefined();
    await goPage(dialog.editor, 'full_size');
    expect(said(dialog)).toBeUndefined();

    const certain = await openStack(stackOf(ours(), ours('Sibling')));
    await openLayout(certain, 'grid');
    expect(said(certain)).toBe('Preview shows Grid · The card opens in Agenda');
    await goPage(certain.editor, 'full_size');
    expect(said(certain)).toMatch(/^Preview shows the full-size view/);
  });

  it('goes once the card is gone for good', async () => {
    const dialog = await openStack(stackOf(ours(), ours('Sibling')));
    await press(dialog.editor, '[data-focus="pick"]');
    dialog.cards[0].remove();
    await new Promise((resolve) => setTimeout(resolve, 600));
    await settle(dialog.editor);
    expect(button(dialog)).toBeNull();
    expect(dialog.editor.shadowRoot!.querySelector('[data-pick-banner]')).toBeNull();
  });

  it.each([
    ['beside the editor, brought into view', 600, 1],
    ['below it, as on a phone, left where it is', 0, 0],
  ])('starts with the card %s', async (_, left, times) => {
    const dialog = await openStack(stackOf(ours('Sibling'), ours()), { path: [1] });
    const at = (x: number) => () => ({ left: x, right: x + 400 }) as DOMRect;
    dialog.editor.getBoundingClientRect = at(0);
    dialog.cards[1].getBoundingClientRect = at(left);
    const scrolled = vi.fn();
    dialog.cards[1].scrollIntoView = scrolled;
    await press(dialog.editor, '[data-focus="pick"]');
    expect(scrolled).toHaveBeenCalledTimes(times);
  });

  it('draws the layout of the page open on the card edited, and lets it try others elsewhere', async () => {
    const toolbar = { show: true, view_switcher: true, view_switcher_layouts: ['list', 'grid'] };
    const dialog = await openStack(stackOf(ours('Sibling'), { ...ours(), toolbar }), { path: [1] });
    // As Home Assistant marks a preview: with both.
    for (const card of dialog.cards) card.editMode = true;
    dialog.editor.requestUpdate();
    await settle(dialog.editor);
    const switching = () =>
      dialog.cards.map(
        (card) => (card as unknown as { _previewSwitching: boolean })._previewSwitching,
      );
    expect(switching()).toEqual([false, true]);

    await openLayout(dialog, 'grid');
    expect(dialog.shows).toEqual(['written', 'preview']);
    expect(dialog.cards[1].effectiveView).toBe('grid');
    expect(switching()).toEqual([false, false]);
    expect(dialog.taken).toEqual([]);
  });
});
