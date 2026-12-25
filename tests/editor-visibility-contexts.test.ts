/**
 * Who Sees It with Home Assistant's Visibility editor as it is from 2027.1: it declares
 * `conditions` and no `hass`, and reads what it needs from Home Assistant's contexts.
 *
 * A file of its own because an element cannot be defined twice: `editor-visibility.test.ts` and
 * `editor-hass-feeds.test.ts` define the one up to 2026.12, which is handed `hass`.
 */
import { LitElement } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';

import { fakeHass, mountEditor } from './helpers/editor-host';
import * as Config from '../src/config/config';

const EDITOR = 'ha-card-conditions-editor';
const STATE = { condition: 'state', entity: 'light.desk', state: 'on' };
const USER = { condition: 'user', users: ['anna'] };

/** Every `hass` written to the element, which declares none. */
const handed: unknown[] = [];

class ConditionsEditor extends LitElement {
  static override properties = { conditions: { attribute: false } };
  declare conditions: unknown;
  set hass(value: unknown) {
    handed.push(value);
  }
}
customElements.define(EDITOR, ConditionsEditor);

afterEach(() => {
  document.body.replaceChildren();
  handed.length = 0;
});

describe('Who Sees It, where the Visibility editor declares no hass', () => {
  it('draws it with the conditions, writes what it sends, and never sets a hass on it', async () => {
    const hass = fakeHass({ localize: (key: string) => key });
    const editor = await mountEditor(
      {
        config_version: Config.CURRENT_CONFIG_VERSION,
        profiles: [{ id: 'anna', visibility: [STATE], calendars: ['calendar.anna'] }],
      },
      { hass },
    );
    const root = editor.shadowRoot!;
    // The hidden warm-up, the editor's own child, holds the conditions before any page is open.
    expect(editor.querySelector<ConditionsEditor>(EDITOR)?.conditions).toEqual([STATE]);

    root.querySelector<HTMLElement>('[data-focus="profile-row:anna"]')!.click();
    await editor.updateComplete;
    const who = root.querySelector('[data-page="profile:anna"] [data-focus="profile-visibility"]')!;
    const drawn = who.querySelector<ConditionsEditor>(EDITOR);
    expect(drawn?.conditions).toEqual([STATE]);
    expect(who.querySelector('ha-form')).toBeNull();

    // A `hass` the editor skips and only passes on, then one it renders for.
    const states = (id: string) => ({
      ...hass.states,
      [id]: { entity_id: id, state: 'on', attributes: { friendly_name: 'Renamed' } },
    });
    for (const id of ['sensor.porch', 'calendar.anna']) {
      editor.hass = { ...hass, states: states(id) } as unknown as typeof hass;
      await editor.updateComplete;
    }
    expect(handed).toEqual([]);

    const written: Array<Record<string, unknown>> = [];
    editor.addEventListener('config-changed', (event) =>
      written.push((event as CustomEvent).detail.config),
    );
    drawn!.dispatchEvent(new CustomEvent('value-changed', { detail: { value: [STATE, USER] } }));
    await editor.updateComplete;
    expect(written[written.length - 1]?.profiles).toEqual([
      { id: 'anna', visibility: [STATE, USER], calendars: ['calendar.anna'] },
    ]);
  });
});
