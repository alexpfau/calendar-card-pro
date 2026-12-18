/**
 * The visual editor coming back from the code editor.
 *
 * Home Assistant opens its code editor by removing the visual one and closes it by putting the
 * same element back, without a new configuration when the YAML did not change since its last
 * edit (`hui-element-editor`). Lit draws a reattached element only when asked, and everything the
 * editor does after a render waited for one: the upgrade a configuration needs, written only while
 * attached, and the observer fitting its narrow layout and its switch rows.
 */
import { afterEach, describe, expect, it } from 'vitest';

import '../src/calendar-card-pro';
import { mountEditor, reportsOf } from './helpers/editor-host';
import * as Config from '../src/config/config';

/** Lets each update, and anything it asked for, settle. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 30));

afterEach(() => {
  document.body.replaceChildren();
});

describe('back from the code editor', () => {
  it('writes the upgrade YAML pasted there needs, as it comes back', async () => {
    const editor = await mountEditor({
      config_version: Config.CURRENT_CONFIG_VERSION,
      profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
    });
    await settle();
    const reports = reportsOf(editor);
    const before = reports.length;

    // A card from before v5 pasted into the code editor, which hands each edit to the visual one.
    editor.remove();
    editor.setConfig({
      entities: ['calendar.anna'],
      view: 'list',
      event_font_size: '18px',
      show_past_events: false,
    });
    await editor.updateComplete;
    await settle();
    // Not while removed: Home Assistant does not hear an editor it has taken away.
    expect(reports.length - before).toBe(0);

    document.body.appendChild(editor);
    await settle();
    expect(reports.slice(before)).toEqual([
      {
        config_version: Config.CURRENT_CONFIG_VERSION,
        // The calendar becomes a profile of its own, which drew no avatar before.
        profiles: [
          {
            id: 'anna',
            color: 'var(--primary-color, #03a9f4)',
            calendars: [{ entity: 'calendar.anna', show_avatar: false }],
          },
        ],
        view: 'list',
        list: { event_font_size: '18px', show_past_events: false },
      },
    ]);
    expect(editor.shadowRoot!.querySelector('[data-upgrade-receipt]')).not.toBeNull();
  });

  it('watches its own width again as it comes back', async () => {
    const observed: Element[] = [];
    const original = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      observe(target: Element) {
        observed.push(target);
      }
      unobserve() {}
      disconnect() {
        observed.length = 0;
      }
    } as unknown as typeof ResizeObserver;
    try {
      const editor = await mountEditor({
        config_version: Config.CURRENT_CONFIG_VERSION,
        profiles: [{ id: 'anna', calendars: ['calendar.anna'] }],
      });
      await settle();
      const root = editor.shadowRoot!.querySelector('.card-config');
      // The denominator: watched while open, and let go of as it is removed.
      expect(observed).toContain(root);
      editor.remove();
      expect(observed).toEqual([]);

      document.body.appendChild(editor);
      await settle();
      expect(observed).toContain(editor.shadowRoot!.querySelector('.card-config'));
    } finally {
      globalThis.ResizeObserver = original;
    }
  });
});
