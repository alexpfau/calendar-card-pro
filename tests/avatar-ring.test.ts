/**
 * The ring a profile's color draws on its avatar where profiles are listed (DESIGN A42, backlog
 * item 868): the editor's Profiles block, All Calendars & Lists and a profile's page, and the
 * filter's menu. The color is shown once, so an icon or an emoji, already on a disc of it, takes
 * the edge alone; the edge is a mix, so a browser without color-mix() takes a plain one; and the
 * card's own sheet stays as it was, since only a card with profiles adopts the identity sheet.
 */

import { css, unsafeCSS } from 'lit';
import { afterEach, describe, expect, it } from 'vitest';

import { fakeHass, mountEditor } from './helpers/editor-host';
import type { EditorElement } from './helpers/editor-host';
import { identityStyles } from '../src/rendering/identity-styles';
import { cardStyles } from '../src/rendering/styles';
import { avatarRingStyles } from '../src/todos/avatar';

const flat = (text: string) => text.replace(/\s+/g, ' ');

const RING =
  'box-shadow: inset 0 0 0 1px var(--ccp-ring-edge), inset 0 0 0 var(--ccp-ring, 3px) var(--ccp-avatar-color);';
const EDGE = 'box-shadow: inset 0 0 0 1px var(--ccp-ring-edge);';

describe('the ring rule', () => {
  const sheet = flat(avatarRingStyles(css, unsafeCSS('.here')).cssText);

  it('rings every avatar, and gives an icon or an emoji the edge alone', () => {
    expect(sheet).toContain(`.here .ccp-avatar::after { ${RING} }`);
    // Only where the disc is filled in the color, behind the same test as the fill: a browser that
    // tints the disc instead keeps the ring.
    const filled = sheet.indexOf(
      '@supports (color: color(from red xyz-d65 x y z)) and (content-visibility: auto) and (width: round(1px, 1px)) { .here .ccp-avatar:where(.ccp-avatar-icon, .ccp-avatar-emoji)::after',
    );
    expect(filled).toBeGreaterThan(-1);
    expect(sheet.split(EDGE)).toHaveLength(2);
    expect(sheet.indexOf(EDGE)).toBeGreaterThan(filled);
    // A picture is drawn inside a gap, so the ring keeps one diameter for every kind.
    expect(sheet).toContain(
      '.here .ccp-avatar.ccp-avatar-picture:not([data-avatar-failed]) { padding: var(--ccp-ring-pad, 4px); background: transparent; }',
    );
  });

  it('draws the edge as a mix only where color-mix() works, and the divider elsewhere', () => {
    const [plain, ...gated] = sheet.split('@supports (color: color-mix(in srgb, red, blue))');
    expect(plain).toContain('.here .ccp-avatar { --ccp-ring-edge: var(--divider-color); }');
    expect(plain).not.toContain('color-mix(');
    expect(gated.join('')).toContain(
      '--ccp-ring-edge: color-mix(in srgb, var(--ccp-avatar-color) 45%, var(--primary-text-color));',
    );
  });

  it('gives way to forced colors on every kind, after the rings and no lighter', () => {
    const forced = sheet.slice(sheet.indexOf('@media (forced-colors: active)'));
    expect(forced).toContain(
      '.here .ccp-avatar::after { box-shadow: inset 0 0 0 1px CanvasText; }',
    );
    expect(sheet.indexOf('@media (forced-colors: active)')).toBeGreaterThan(
      sheet.indexOf(`::after { ${EDGE} }`),
    );
  });
});

describe('where the ring is drawn', () => {
  it("rings the filter menu's faces in the identity sheet, and leaves the card's own sheet alone", () => {
    const identity = flat(identityStyles.cssText);
    expect(identity).toContain(`.legend-menu-face .ccp-avatar::after { ${RING} }`);
    expect(identity).toMatch(
      /\.legend-chip-face\.legend-menu-face \{ --ccp-avatar-size: 26px; --ccp-ring: 3px; --ccp-ring-pad: 4px;/,
    );
    expect(cardStyles.cssText).not.toContain('--ccp-ring');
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
    expect(flat(styles.map((each) => each.cssText).join('\n'))).toContain(
      `:is(.profile-list, .src-head, .people-page-face) .ccp-avatar::after { ${RING} }`,
    );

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
