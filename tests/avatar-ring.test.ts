/**
 * The ring a profile's color draws on its avatar where profiles are listed (DESIGN A42, backlog
 * item 868): the editor's Profiles block, All Calendars & Lists and a profile's page, the filter's
 * menu, a lane's head (`laneRingStyles`, drawn in `mode-menu.test.ts`) and the to-do surfaces
 * (drawn in `todo-list-switcher.test.ts` and `todo-assignee-surfaces.test.ts`). It is one line on
 * every kind (DESIGN A46) in the List Switcher's tint (backlog item 1056): the color mixed halfway to
 * the text color, as wide as a checkbox's on a large face and thinner on a small one. The card's own
 * sheet stays as it was, since only a card with profiles adopts the identity sheet.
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

const WIDTH = '--ccp-ring-width: clamp(1px, calc(var(--ccp-avatar-diameter) * 0.07), 2px);';
const RING = `${WIDTH} box-shadow: inset 0 0 0 var(--ccp-ring-width) var(--ccp-ring-color);`;

describe('the ring rule', () => {
  const sheet = flat(avatarRingStyles(css, unsafeCSS('.here')).cssText);

  it('draws one line on every kind, 2px from a 28px face and never under 1px, and nothing else', () => {
    // One rule for a picture, letters, an icon and an emoji: no second shadow, no gap, no edge.
    expect(sheet).toContain(`.here .ccp-avatar::after { ${RING} }`);
    expect(sheet.match(/box-shadow:/g)).toHaveLength(2);
    expect(sheet).not.toContain('padding');
    expect(sheet).not.toContain('.ccp-avatar-img');
    expect(sheet).not.toContain('.ccp-avatar-icon');
    expect(sheet).toContain('.here .ccp-avatar { --ccp-ring-color: var(--ccp-avatar-color); }');
  });

  it("mixes the color halfway to the text color, in the List Switcher's tint where relative colors work", () => {
    expect(sheet).toContain(
      '@supports (color: color-mix(in oklab, red, blue)) { .here .ccp-avatar { --ccp-ring-color: color-mix(in oklab, var(--ccp-avatar-color) 50%, var(--primary-text-color)); } }',
    );
    const gate =
      '@supports (color: oklch(from red l c h)) and (content-visibility: auto) and (width: round(1px, 1px))';
    const [plain, gated] = sheet.split(gate);
    expect(gated).toBeDefined();
    expect(plain).not.toContain('oklch(');
    // A color with almost no hue weighs less in the mix, and the hue is lifted back once mixed.
    expect(gated).toContain(
      'oklch(from var(--ccp-avatar-color) l c h / calc(alpha * clamp(0.45, c * 20, 1))) 50%, var(--primary-text-color) ) l calc(a * 1.2) calc(b * 1.2) / 1 );',
    );
  });

  it('gives way to forced colors, after the ring and no lighter', () => {
    const forced = sheet.slice(sheet.indexOf('@media (forced-colors: active)'));
    expect(forced).toContain(
      '.here .ccp-avatar::after { box-shadow: inset 0 0 0 var(--ccp-ring-width) CanvasText; }',
    );
    expect(sheet.indexOf('@media (forced-colors: active)')).toBeGreaterThan(sheet.indexOf(RING));
  });
});

describe('where the ring is drawn', () => {
  it("rings the filter menu's faces in the identity sheet, and leaves the card's own sheet alone", () => {
    const identity = flat(identityStyles.cssText);
    expect(identity).toContain(`.legend-menu-face .ccp-avatar::after { ${RING} }`);
    // One diameter, and no width or inset of its own: the ring is the same line everywhere.
    expect(identity).toMatch(
      /\.legend-chip-face\.legend-menu-face \{ --ccp-avatar-size: 26px; inline-size: 26px;/,
    );
    expect(identity).not.toMatch(/--ccp-ring(-pad)?:/);
    expect(cardStyles.cssText).not.toContain('--ccp-ring');
  });

  it("keeps the identity sheet to the filter menu's ring, which every card with profiles adopts", () => {
    // A lane's head and the to-dos ring theirs from sheets only a card drawing them adopts.
    const scopes = [
      ...flat(identityStyles.cssText).matchAll(
        /([^{}]+?) \.ccp-avatar::after \{ --ccp-ring-width:/g,
      ),
    ].map(([, scope]) => scope.trim());
    expect(scopes).toEqual(['.legend-menu-face']);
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
