/**
 * The ring a profile's color draws on its avatar where profiles are listed (DESIGN A42, backlog
 * item 868): the editor's Profiles block, All Calendars & Lists and a profile's page, the filter's
 * menu, a lane's head and the to-do surfaces. It is one 1px line in the color on every kind (DESIGN
 * A46), moved toward the text color only where relative colors work, and the card's own sheet stays
 * as it was, since only a card with profiles adopts the identity sheet.
 */

import { css, html, render, unsafeCSS } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';

import { fakeHass, mountEditor } from './helpers/editor-host';
import type { EditorElement } from './helpers/editor-host';
import { type SourceList, sourceList } from '../src/rendering/editor/views/move-copy';
import { identityStyles } from '../src/rendering/identity-styles';
import { cardStyles } from '../src/rendering/styles';
import { avatarRingStyles } from '../src/todos/avatar';

const flat = (text: string) => text.replace(/\s+/g, ' ');

const RING = 'box-shadow: inset 0 0 0 1px var(--ccp-ring-color);';

describe('the ring rule', () => {
  const sheet = flat(avatarRingStyles(css, unsafeCSS('.here')).cssText);

  it('draws one 1px line in the color on every kind, and nothing else', () => {
    // One rule for a picture, letters, an icon and an emoji: no second shadow, no gap, no edge.
    expect(sheet).toContain(`.here .ccp-avatar::after { ${RING} }`);
    expect(sheet.match(/box-shadow:/g)).toHaveLength(2);
    expect(sheet).not.toContain('padding');
    expect(sheet).not.toContain('.ccp-avatar-img');
    expect(sheet).not.toContain('.ccp-avatar-icon');
    expect(sheet).toContain('.here .ccp-avatar { --ccp-ring-color: var(--ccp-avatar-color); }');
  });

  it('moves a color too close to the surface toward the text color, only where relative colors work', () => {
    const gate =
      '@supports (color: oklch(from red l c h)) and (content-visibility: auto) and (width: round(1px, 1px))';
    const [plain, gated] = sheet.split(gate);
    expect(gated).toBeDefined();
    expect(plain).not.toContain('oklch(');
    // Capped at 0.72 on a light surface, raised to 0.5 on a dark one; hue and chroma kept.
    expect(gated).toContain(
      '--ccp-ring-color: oklch( from var(--ccp-avatar-color) clamp( calc(0.5 * var(--calendar-card-avatar-dark, 0)), l, calc(0.72 + 0.28 * var(--calendar-card-avatar-dark, 0)) ) c h );',
    );
  });

  it('gives way to forced colors, after the ring and no lighter', () => {
    const forced = sheet.slice(sheet.indexOf('@media (forced-colors: active)'));
    expect(forced).toContain(
      '.here .ccp-avatar::after { box-shadow: inset 0 0 0 1px CanvasText; }',
    );
    expect(sheet.indexOf('@media (forced-colors: active)')).toBeGreaterThan(sheet.indexOf(RING));
  });
});

describe('where the ring is drawn', () => {
  it("rings the filter menu's faces in the identity sheet, and leaves the card's own sheet alone", () => {
    const identity = flat(identityStyles.cssText);
    expect(identity).toContain(`.legend-menu-face .ccp-avatar::after { ${RING} }`);
    // One diameter, and no width or inset of its own: the ring is the same 1px line everywhere.
    expect(identity).toMatch(
      /\.legend-chip-face\.legend-menu-face \{ --ccp-avatar-size: 26px; inline-size: 26px;/,
    );
    expect(identity).not.toMatch(/--ccp-ring(-pad)?:/);
    expect(cardStyles.cssText).not.toContain('--ccp-ring');
  });

  it("rings a lane's head and the to-do surfaces' avatars, and no chip of the filter", () => {
    const identity = flat(identityStyles.cssText);
    expect(identity).toContain(`.lane-label .ccp-avatar::after { ${RING} }`);
    expect(identity).toContain(`.todo-surface .ccp-avatar::after { ${RING} }`);
    // Every scope the ring is drawn in, so a chip filled in the color never gains one.
    const scopes = [
      ...identity.matchAll(/([^{}]+?) \.ccp-avatar::after \{ box-shadow: inset 0 0 0 1px var/g),
    ].map(([, scope]) => scope.trim());
    expect(scopes).toEqual(['.legend-menu-face', '.lane-label', '.todo-surface']);
  });

  const roots: HTMLElement[] = [];
  afterEach(() => {
    for (const root of roots.splice(0)) root.remove();
  });

  it("rings the editor's profile lists, and an empty disc in its profile's color", async () => {
    const hass = fakeHass({
      states: {
        'calendar.anna': {
          entity_id: 'calendar.anna',
          state: 'off',
          attributes: { friendly_name: 'Anna' },
        },
        'calendar.club': {
          entity_id: 'calendar.club',
          state: 'off',
          attributes: { friendly_name: 'Club' },
        },
      },
    } as never);
    const editor = (await mountEditor(
      {
        type: 'custom:calendar-card-pro',
        config_version: 7,
        profiles: [
          { id: 'anna', name: 'Anna', color: '#ffeb3b', calendars: ['calendar.anna'] },
          {
            id: 'club',
            name: 'Club',
            avatar: 'none',
            color: '#0d1b3e',
            calendars: ['calendar.club'],
          },
        ],
      },
      { hass },
    )) as unknown as EditorElement & HTMLElement;
    roots.push(editor);

    const styles = (editor.constructor as unknown as { styles: { cssText: string }[] }).styles;
    const editorSheet = flat(styles.map((each) => each.cssText).join('\n'));
    expect(editorSheet).toContain(
      `:is(.profile-list, .src-head, .people-page-face) .ccp-avatar::after { ${RING} }`,
    );
    expect(editorSheet).not.toMatch(/--ccp-ring(-pad)?:/);

    const disc = (id: string) =>
      editor.shadowRoot!.querySelector<HTMLElement>(`[data-profile="${id}"] .ccp-avatar`)!;
    // The empty disc stays neutral, and carries the color its ring is drawn in.
    expect(disc('club').classList.contains('ccp-avatar-none')).toBe(true);
    expect(disc('club').classList.contains('ccp-avatar-neutral')).toBe(true);
    // Sized as every profile's avatar, so the column keeps one diameter.
    expect(disc('club').classList.contains('profile-avatar')).toBe(true);
    expect(disc('club').style.getPropertyValue('--ccp-avatar-color')).toBe('#0d1b3e');
    expect(disc('anna').style.getPropertyValue('--ccp-avatar-color')).toBe('#ffeb3b');
  });
});

describe("All Calendars & Lists' rules, by the order drawn", () => {
  const noop = () => {};
  const head = (id: string, order: number) => ({
    type: 'head' as const,
    id,
    name: id,
    avatar: html``,
    count: '',
    openName: id,
    order,
    onOpen: noop,
  });
  const row = (key: string, order: number) => ({
    type: 'row' as const,
    key,
    kind: 'calendar' as const,
    name: key,
    order,
    more: { key, name: key, open: false, onToggle: noop },
    openName: key,
    onOpen: noop,
  });
  const draw = (entries: SourceList['entries'], extra?: number) => {
    const host = document.createElement('div');
    render(
      sourceList({
        entries,
        dragging: false,
        ...(extra !== undefined && { extra: { order: extra, content: html`` } }),
      }),
      host,
    );
    const classOf = (selector: string) => host.querySelector(selector)!.className.trim();
    return {
      row: (key: string) => classOf(`[data-src="${key}"]`),
      head: (id: string) => classOf(`[data-src-head="${id}"]`),
    };
  };

  it("marks the rows a head or the frame's end follows, and a head under a head", () => {
    // Ben's head stands bare, as one whose calendars a chip filters out does.
    const drawn = draw([
      head('anna', 0),
      row('a1', 1),
      row('a2', 2),
      head('ben', 3),
      head('mia', 4),
      row('m1', 5),
    ]);
    expect(drawn.row('a1')).toBe('cal-group src-row');
    expect(drawn.row('a2')).toBe('cal-group src-row end');
    expect(drawn.row('m1')).toBe('cal-group src-row end last');
    expect(drawn.head('ben')).toBe('src-head');
    expect(drawn.head('mia')).toBe('src-head stacked');
  });

  it('reads the order the keyboard grab previews, not the place in the DOM', () => {
    // a2, Anna's last row, previewed one place up: a1 now meets Ben's head, a2 does not.
    const drawn = draw([head('anna', 0), row('a1', 2), row('a2', 1), head('ben', 3), row('b1', 4)]);
    expect(drawn.row('a1')).toBe('cal-group src-row end');
    expect(drawn.row('a2')).toBe('cal-group src-row');
  });

  it("leaves a row the grab's line follows unrounded, and rounds a head drawn last", () => {
    // m1 previewed up into Ben's: Mia's bare head is drawn last, the grab's line after b1.
    const drawn = draw([head('ben', 0), row('b1', 1), head('mia', 3), row('m1', 1.5)], 2);
    expect(drawn.row('m1')).toBe('cal-group src-row');
    expect(drawn.head('mia')).toBe('src-head last');
    // The line drawn last: the row above it is not the frame's end.
    const held = draw([head('ben', 0), row('b1', 1)], 2);
    expect(held.row('b1')).toBe('cal-group src-row');
  });
});
