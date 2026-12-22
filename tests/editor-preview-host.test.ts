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
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import '../src/calendar-card-pro';
import { fakeHass, goEntry, keysOf, storedEntries } from './helpers/editor-host';
import * as Config from '../src/config/config';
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
 * @returns The card
 */
function buildCard(config: Raw): Card {
  const card = document.createElement('calendar-card-pro-dev');
  vi.spyOn(card, 'updateEvents').mockResolvedValue();
  const setConfig = card.setConfig.bind(card);
  card.setConfig = (next: Types.Config) => {
    shown.set(card, [...(shown.get(card) ?? []), next]);
    setConfig(next);
  };
  card.setConfig(structuredClone(config) as unknown as Types.Config);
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
  private readonly _outerToggle = document.createElement('button');
  private _outerYaml?: Raw;

  /** Rebuilds the preview a task later, as `hui-card` does in its own update, not at once. */
  private readonly _late: boolean;

  /** Whether the editor sits in a stack's editor (the `stack` option). */
  private _stack = false;

  /**
   * In a stack's editor, what the code editor shows: `ha-yaml-editor` takes the value it opens
   * with and, after that, only what its `setValue` hands it.
   */
  shownYaml?: Raw;

  /** What the stack's editor last read of whether it may toggle back to the visual editor. */
  guiModeAvailable?: boolean;

  constructor(config: Raw, options: { preview?: boolean; late?: boolean; stack?: boolean } = {}) {
    const preview = options.preview ?? true;
    this._late = options.late ?? false;
    this.value = structuredClone(config);
    const host = document.createElement(options.stack ? 'hui-dialog-edit-card' : 'div');
    const root = host.attachShadow({ mode: 'open' });
    const element = document.createElement(options.stack ? 'hui-card-element-editor' : 'div');
    this._holder = element.attachShadow({ mode: 'open' });
    this.editor = document.createElement(EDITOR_TAG) as Editor;
    this.editor.hass = fakeHass({ states: STATES });
    this.editor.setConfig(structuredClone(config) as unknown as Types.Config);
    this.editor.addEventListener('config-changed', (event) =>
      this._uiChanged(event as CustomEvent),
    );
    this._holder.append(this.editor);
    // In a stack's editor, `hui-stack-card-editor` listens on the element editor that holds this
    // one, takes the card into its slot whichever mode that editor is in, and hands the value back
    // to it (`_handleConfigChanged`), so the code editor's YAML shows it. The element editor's
    // `value` is the card it holds.
    if (options.stack) {
      this._stack = true;
      Object.defineProperty(element, 'value', { get: () => this.value });
      Object.defineProperty(element, 'GUImode', { get: () => this.GUImode });
      element.addEventListener('config-changed', (event) => {
        if (event.target !== element) return;
        const detail = (event as CustomEvent<{ config: Raw; guiModeAvailable?: boolean }>).detail;
        this.guiModeAvailable = detail.guiModeAvailable;
        const config = detail.config;
        this.value = structuredClone(config);
        this.taken.push(structuredClone(config));
        this._rebuild();
      });
    }
    // A stack's editor sits further from the preview than the editor looks: none is found.
    const place = preview ? this._preview : document.createElement('div');
    if (!preview) {
      const nest = document.createElement('div');
      const deeper = document.createElement('div');
      deeper.attachShadow({ mode: 'open' }).append(this._preview);
      nest.attachShadow({ mode: 'open' }).append(deeper);
      place.append(nest);
    }
    if (options.stack) {
      const outer = document.createElement('hui-card-element-editor');
      const stack = document.createElement('hui-stack-card-editor');
      outer.attachShadow({ mode: 'open' }).append(stack);
      stack.attachShadow({ mode: 'open' }).append(element);
      this._outerToggle.id = 'toggle-editor-mode';
      this._outerToggle.addEventListener('click', () => {
        this._outerYaml = {
          type: 'vertical-stack',
          cards: [structuredClone(this.value), { type: 'markdown', content: 'Keep this sibling' }],
        };
        stack.remove();
      });
      root.append(outer, this._outerToggle);
    } else {
      root.append(element);
    }
    root.append(place);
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
    this._holder.querySelector('ha-yaml-editor')?.remove();
    if (this.GUImode) this._holder.append(this.editor);
    else {
      if (this._stack) {
        this.shownYaml = structuredClone(this.value);
        const yaml = Object.assign(document.createElement('ha-yaml-editor'), {
          updateComplete: Promise.resolve(true),
          setValue: (value: Raw) => (this.shownYaml = structuredClone(value)),
        });
        this._holder.append(yaml);
      }
      this.editor.remove();
    }
    await settle(this.editor);
  }

  /** The dialog's toggle captures the whole stack, then detaches its visual editor. */
  async toggleOuterMode(): Promise<Raw | undefined> {
    this._outerToggle.click();
    await settle(this.editor);
    return this._outerYaml;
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

async function open(
  config: Raw = OPENING,
  options: { preview?: boolean; late?: boolean; stack?: boolean } = {},
): Promise<Dialog> {
  const dialog = new Dialog(config, options);
  await settle(dialog.editor);
  return dialog;
}

/** Quick Setup opened and the Family Hub picked, which previews it. */
async function quickSetup(dialog: Dialog): Promise<void> {
  await press(dialog.editor, '[data-quick-setup-open]');
  await press(dialog.editor, '[data-story="family_hub"]');
}

/** Split opened on Ben's entry and moved on to Colors, which previews both parts. */
async function split(dialog: Dialog): Promise<void> {
  await goEntry(dialog.editor, keysOf(dialog.editor, 'entry')[1]);
  await press(dialog.editor, '[data-focus="split-row"]');
  await press(dialog.editor, '[data-focus="split-next"]');
}

/** The calendar entries a configuration holds, across its profiles. */
const entityCount = (config: Raw): number => storedEntries(config).length;

const activeElement = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, 'activeElement')!;

beforeEach(() => {
  // happy-dom's `ShadowRoot.activeElement` throws while focus is in another shadow tree, where a
  // browser answers null; the card asks it as it draws.
  Object.defineProperty(ShadowRoot.prototype, 'activeElement', {
    ...activeElement,
    get(this: ShadowRoot) {
      try {
        return activeElement.get!.call(this);
      } catch {
        return null;
      }
    },
  });
});

afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve, 0));
  document.body.replaceChildren();
  Object.defineProperty(ShadowRoot.prototype, 'activeElement', activeElement);
});

describe('a preview on the card, with Home Assistant’s editor beside it', () => {
  it('leaves a Quick Setup preview out of the YAML when the code editor opens', async () => {
    const dialog = await open();
    await quickSetup(dialog);

    // The card draws the story; Home Assistant holds the card as it was.
    expect(dialog.drawn).toMatchObject({ view: 'grid', weather_entity: 'weather.home' });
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
    expect(dialog.drawn).toMatchObject({ view: 'grid' });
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
    for (let i = 0; i < 4; i++) await press(dialog.editor, '[data-quick-setup-next]');
    expect(dialog.taken).toEqual([]);

    await press(dialog.editor, '[data-quick-setup-apply]');

    expect(dialog.taken).toHaveLength(1);
    expect(dialog.yaml).toMatchObject({ view: 'grid', title: 'Our Week' });
    expect(equalConfigs(dialog.drawn, dialog.yaml)).toBe(true);
    // Kept: the echo of the Apply leaves the editor on the result.
    await dialog.toggleMode();
    expect(dialog.yaml).toMatchObject({ view: 'grid' });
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

  it('previews through Home Assistant where no preview is found beside the editor', async () => {
    // A stack's editor: as before, each preview is a write, and Cancel writes the card back.
    const dialog = await open(OPENING, { preview: false });
    await quickSetup(dialog);
    expect(dialog.taken).toHaveLength(1);
    expect(dialog.yaml).toMatchObject({ view: 'grid' });

    await press(dialog.editor, '[data-quick-setup-cancel]');
    expect(dialog.yaml).toEqual(OPENING);
  });

  it('hands a card Home Assistant has not rebuilt yet what Apply wrote, not what it opened on', async () => {
    const dialog = await open(OPENING, { late: true });
    await quickSetup(dialog);
    for (let i = 0; i < 4; i++) await press(dialog.editor, '[data-quick-setup-next]');
    const card = dialog.card;
    const before = shown.get(card)!.length;

    dialog.editor.shadowRoot!.querySelector<HTMLElement>('[data-quick-setup-apply]')!.click();
    await dialog.editor.updateComplete;

    // The editor lets go of the card before Home Assistant replaces it, handing it the result.
    expect(dialog.card).toBe(card);
    expect(shown.get(card)!.slice(before)).toEqual([dialog.yaml]);
    expect(dialog.yaml).toMatchObject({ view: 'grid' });
  });

  it('draws on the card once it is found, though it was not as Quick Setup or Split opened', async () => {
    const dialog = await open();
    dialog.showCard(false);
    await press(dialog.editor, '[data-quick-setup-open]');
    dialog.showCard(true);
    await press(dialog.editor, '[data-story="family_hub"]');

    expect(dialog.taken).toEqual([]);
    expect(dialog.drawn).toMatchObject({ view: 'grid' });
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
    expect(dialog.drawn).toMatchObject({ view: 'grid' });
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

describe('a preview through Home Assistant, in a stack’s editor (backlog item 874)', () => {
  it.each([
    ['Quick Setup', quickSetup],
    ['Split', split],
  ] as const)(
    'takes back a %s preview before the dialog shows the whole stack as YAML',
    async (_name, preview) => {
      const dialog = await open(OPENING, { preview: false, stack: true });
      await preview(dialog);
      expect(dialog.yaml).not.toEqual(OPENING);

      expect(await dialog.toggleOuterMode()).toEqual({
        type: 'vertical-stack',
        cards: [OPENING, { type: 'markdown', content: 'Keep this sibling' }],
      });
    },
  );

  // Home Assistant takes the editor away as its code editor opens, before it would take anything
  // from it: a preview sent through it stayed in the YAML, and Save stored it.
  it('takes a Quick Setup preview back when the code editor opens', async () => {
    const dialog = await open(OPENING, { preview: false, stack: true });
    await quickSetup(dialog);
    expect(dialog.yaml).toMatchObject({ view: 'grid' });

    await dialog.toggleMode();

    expect(dialog.yaml).toEqual(OPENING);
    expect(dialog.shownYaml).toEqual(OPENING);
    // The stack's editor still offers its way back to the visual editor.
    expect(dialog.guiModeAvailable).toBe(true);
    await dialog.toggleMode();
    expect(dialog.editor.shadowRoot!.querySelector('[data-quick-setup]')).toBeNull();
  });

  it('takes a Split preview back when the code editor opens', async () => {
    const dialog = await open(OPENING, { preview: false, stack: true });
    await split(dialog);
    expect(entityCount(dialog.yaml)).toBe(3);

    await dialog.toggleMode();

    expect(dialog.yaml).toEqual(OPENING);
    expect(dialog.shownYaml).toEqual(OPENING);
  });

  it('sends nothing to a host that holds another card by then, as on another tab', async () => {
    const dialog = await open(OPENING, { preview: false, stack: true });
    await quickSetup(dialog);
    const other: Raw = { type: 'markdown', content: 'Shopping' };
    dialog.value = other;
    const taken = dialog.taken.length;

    dialog.editor.remove();
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(dialog.yaml).toEqual(other);
    expect(dialog.taken).toHaveLength(taken);
  });

  it('does not replace another card when the outer code editor opens', async () => {
    const dialog = await open(OPENING, { preview: false, stack: true });
    await quickSetup(dialog);
    const other = { type: 'markdown', content: 'Shopping' };
    dialog.value = other;
    const taken = dialog.taken.length;

    expect(await dialog.toggleOuterMode()).toMatchObject({ cards: [other, { type: 'markdown' }] });
    expect(dialog.taken).toHaveLength(taken);
  });
});
