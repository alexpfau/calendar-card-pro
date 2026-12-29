/**
 * Profiles' avatars and tag labels (backlog item 821): the letters an avatar draws, what each
 * `avatar` resolves to, the markup every surface shares, the tag's wire format for calendars and
 * lists, and a Month line giving way to six characters of its title.
 */

import { html, render } from 'lit';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { measureInk } from './helpers/ink-canvas';
import * as Config from '../src/config/config';
import { flattenProfiles } from '../src/config/profiles';
import type * as Types from '../src/config/types';
import { drawAvatarRun, resolveAvatar } from '../src/rendering/avatar';
import {
  identityStyles,
  mayDrawAvatar,
  needsIdentityStyles,
} from '../src/rendering/identity-styles';
import { type EventContentParts, givesWay, renderLabel } from '../src/rendering/leaves';
import { heldPictures, holdPicture, renderPicture, settlePictures } from '../src/rendering/picture';
import { withoutLaneLabel } from '../src/rendering/presentation';
import {
  type AvatarData,
  graphemes,
  initialsOf,
  lettersAreWide,
  lettersShare,
  renderAvatar,
} from '../src/todos/avatar';
import { normalizeTodoLists } from '../src/todos/config';
import * as EventUtils from '../src/utils/events';
import { labelParts, labelPartsOf, readLabel } from '../src/utils/helpers';
import { GIVEN, GIVES_WAY, fitMonthLineLabels } from '../src/utils/month-line-fit';

const hass = {
  states: {
    'person.anna': { attributes: { friendly_name: 'Anna', entity_picture: '/api/image/anna.png' } },
    'person.ben': { attributes: { friendly_name: 'Ben' } },
    'calendar.trash': { attributes: { icon: 'mdi:trash-can' } },
  },
} as unknown as Types.Hass;

describe('initials', () => {
  it('take one letter for one word and two for several, skipping words with no letter', () => {
    expect(initialsOf('Anna')).toBe('A');
    expect(initialsOf('leo')).toBe('L');
    expect(initialsOf('Anna Work')).toBe('AW');
    expect(initialsOf('Leo’s School')).toBe('LS');
    expect(initialsOf('Anna · Work')).toBe('AW');
    expect(initialsOf('Anna & Ben & Mia')).toBe('AB');
    expect(initialsOf('Trash-Pickup')).toBe('TP');
    expect(initialsOf('🛒 Groceries')).toBe('G');
    expect(initialsOf('🛒')).toBe('');
    expect(initialsOf('Ölmühle Ärzte')).toBe('ÖÄ');
    expect(initialsOf('ßarah Ben')).toBe('SB');
  });

  it('mark a wide script', () => {
    expect(lettersAreWide('AW')).toBe(false);
    expect(lettersAreWide('ЖЩ')).toBe(true);
    expect(lettersAreWide('王芳')).toBe(true);
    // An accent written as a mark of its own reads as the composed letter does (backlog item 894).
    expect(lettersAreWide('ZE\u0301')).toBe(false);
  });

  it('count a letter with its marks, a conjunct, a flag and a joined emoji as one (backlog item 894)', () => {
    expect(graphemes('👍🏽🇩🇪👨‍👩‍👧')).toEqual(['👍🏽', '🇩🇪', '👨‍👩‍👧']);
    expect(graphemes('Ze\u0301')).toEqual(['Z', 'e\u0301']);
    expect(graphemes('श्रीक्ष')).toEqual(['श्री', 'क्ष']);
    // Myanmar's tall aa, which Unicode leaves apart from its letter, stays with it.
    expect(graphemes('ဏောမြ')).toEqual(['ဏော', 'မြ']);
    // Khmer's subscript consonant, which Unicode leaves apart, joins its conjunct.
    expect(graphemes('ក្រុម')).toEqual(['ក្រុ', 'ម']);
    // Sinhala's conjunct, a virama and a joiner before its consonant, which Unicode leaves apart.
    expect(graphemes('ශ්‍රී')).toEqual(['ශ්‍රී']);
    expect(initialsOf('ဏော မြ')).toBe('ဏောမြ');
  });

  it('take a Thai or Lao word’s first consonant, not a vowel written before it (backlog item 894)', () => {
    expect(initialsOf('เพชร ใจดี')).toBe('พจ');
    expect(initialsOf('แก้ว โสภา')).toBe('ก้ส');
    expect(initialsOf('ແກ້ວ ໄຊ')).toBe('ກ້ຊ');
    // A word of a leading vowel alone keeps it.
    expect(initialsOf('ไ')).toBe('ไ');
  });

  it('keep Georgian as written, never in its capitals (backlog item 894)', () => {
    expect(initialsOf('ლაშა გიორგაძე')).toBe('ლგ');
    expect(resolveAvatar({ name: 'X', avatar: 'ლშ' })?.shape).toEqual({
      kind: 'initials',
      letters: 'ლშ',
    });
    // Other scripts still take their capitals.
    expect(initialsOf('anna ben')).toBe('AB');
  });

  it('count them alike where the browser has no segmenter', async () => {
    const corpus = [
      'Ze\u0301ro',
      'A\u030A\u0301B',
      '👍🏽 👋🏿',
      '🇩🇪🇫🇷',
      '👨‍👩‍👧‍👦',
      '🏳️‍🌈',
      '1️⃣',
      '🏴󠁧󠁢󠁳󠁣󠁴󠁿',
      'श्रीक्षमा',
      'কৌশিক',
      'கௌதம் மொழி',
      'ฒึ๋ฬื้',
      'ဏောမြ',
      'صالح ضياء',
      'ഝൌമൊ',
      'ក្រុម',
      'คำแก้ว ທຳ',
      'ꦱ꧀ꦮꦫ ꦏ꧀ꦠ ᬓ᭄ᬓ ᮊ᮫ᮊ 𑄇𑄳𑄇',
      'ꦏ꧀\u200Dꦠ ក្\u200Dរ क्\u093Cष',
      '가\u11A8 \u1161\u11A8 \u11A8\u11A8 \uA960\u1161 각\u11A8 각\u1161 \u11A8\u1161 \u1100\u11A8 \u1100\u1161\u11A8가',
      'ൎക \u0600\u0661',
      'ﾀﾞｲｽｹ ｶﾞｸ',
      'ශ්‍රී ලංකා',
      '\u1100\u1161\u1102\u1161',
      'A\u200DB',
    ];
    const withSegmenter = corpus.map((text) => graphemes(text));
    // A browser without Intl.Segmenter.
    const intl = Intl as unknown as { Segmenter?: unknown };
    const segmenter = intl.Segmenter;
    vi.resetModules();
    try {
      delete intl.Segmenter;
      const fallback = await import('../src/todos/avatar');
      expect(corpus.map((text) => fallback.graphemes(text))).toEqual(withSegmenter);
    } finally {
      intl.Segmenter = segmenter;
    }
  });
});

describe('resolveAvatar', () => {
  const shape = (avatar: string | undefined, extra: Record<string, string> = {}) =>
    resolveAvatar({ name: 'Anna Work', ...(avatar !== undefined && { avatar }), ...extra }, hass)
      ?.shape;

  it('draws the linked person’s picture by default, else the initials', () => {
    expect(shape(undefined, { person: 'person.anna' })).toEqual({
      kind: 'picture',
      src: '/api/image/anna.png',
      letters: 'AW',
    });
    expect(shape(undefined, { person: 'person.ben' })).toEqual({
      kind: 'initials',
      letters: 'AW',
    });
    expect(shape(undefined)).toEqual({ kind: 'initials', letters: 'AW' });
    expect(resolveAvatar({ name: '🛒' }, hass)?.shape).toEqual({
      kind: 'icon',
      icon: 'mdi:account',
    });
  });

  it('names the person whose picture it draws, or would with one (backlog item 850)', () => {
    // What it draws is that person's now, so a new picture, or none, lets the old one go.
    const person = (avatar: string | undefined, extra: Record<string, string> = {}) =>
      resolveAvatar({ name: 'Anna Work', ...(avatar !== undefined && { avatar }), ...extra }, hass)
        ?.person;
    expect(person(undefined, { person: 'person.anna' })).toBe('person.anna');
    expect(person(undefined, { person: 'person.ben' })).toBe('person.ben');
    expect(person('person.ben', { person: 'person.anna' })).toBe('person.ben');
    expect(person('/local/anna.jpg', { person: 'person.anna' })).toBeUndefined();
    expect(person('mdi:briefcase', { person: 'person.anna' })).toBeUndefined();
    expect(person(undefined)).toBeUndefined();
  });

  it('reads every written form', () => {
    expect(shape('none')).toBeUndefined();
    expect(shape('person.anna')).toMatchObject({ kind: 'picture', src: '/api/image/anna.png' });
    expect(shape('person.ben')).toEqual({ kind: 'initials', letters: 'AW' });
    expect(shape('home-assistant', { iconSource: 'calendar.trash' })).toEqual({
      kind: 'icon',
      icon: 'mdi:trash-can',
    });
    expect(shape('mdi:briefcase')).toEqual({ kind: 'icon', icon: 'mdi:briefcase' });
    expect(shape('/local/anna.jpg')).toMatchObject({ kind: 'picture', src: '/local/anna.jpg' });
    // An inline picture, which an older card's image label moves to the avatar.
    expect(shape('data:image/png;base64,iVBORw0KGgo=')).toMatchObject({ kind: 'picture' });
    expect(shape('🗑️')).toEqual({ kind: 'emoji', text: '🗑️' });
    expect(shape('bz')).toEqual({ kind: 'initials', letters: 'BZ' });
    expect(shape('Work Bench')).toEqual({ kind: 'initials', letters: 'WB' });
  });

  it('reads written letters as a reader counts them, never cutting one (backlog item 894)', () => {
    // An accent written as a mark of its own, a vowel sign and a conjunct stay with their letter.
    expect(shape('ze\u0301')).toEqual({ kind: 'initials', letters: 'ZE\u0301' });
    expect(shape('किर')).toEqual({ kind: 'initials', letters: 'किर' });
    expect(shape('श्रीक्ष')).toEqual({ kind: 'initials', letters: 'श्रीक्ष' });
    expect(shape('ဏောမြ')).toEqual({ kind: 'initials', letters: 'ဏောမြ' });
    // A letter whose upper case is two stays as written, so "ßa" never reads as "sa".
    expect(shape('ßa')).toEqual({ kind: 'initials', letters: 'ßA' });
    // Three letters are a name, which draws its initials.
    expect(shape('zoë')).toEqual({ kind: 'initials', letters: 'Z' });
  });

  it('keeps the color, and leaves it out for the neutral disc', () => {
    expect(resolveAvatar({ name: 'Anna', color: '#e91e63' }, hass)?.color).toBe('#e91e63');
    expect(resolveAvatar({ name: 'Anna' }, hass)).not.toHaveProperty('color');
  });
});

describe('renderAvatar', () => {
  const draw = (data: AvatarData, size = '18px') => {
    const host = document.createElement('div');
    render(renderAvatar({ html, picture: renderPicture, hold: holdPicture }, data, { size }), host);
    return host.firstElementChild as HTMLElement;
  };

  it('holds one copy of each picture for the page’s life, whatever draws it again', () => {
    // Backlog item 850: a view's new <img> elements find the picture held, decoded.
    const made: string[] = [];
    const Real = globalThis.Image;
    const spy = vi.spyOn(globalThis, 'Image').mockImplementation(function (this: unknown) {
      const image = new Real();
      Object.defineProperty(image, 'src', {
        set: (value: string) => made.push(value),
        get: () => '',
      });
      return image;
    } as unknown as typeof Image);
    try {
      const anna = { kind: 'picture' as const, src: '/held/anna.png', letters: 'A' };
      draw({ shape: anna, color: 'red', name: 'Anna' });
      draw({ shape: anna, color: 'red', name: 'Anna' }, '12px');
      draw({ shape: { ...anna, src: '/held/ben.png' }, color: 'blue', name: 'Ben' });
      draw({ shape: { kind: 'initials', letters: 'L' }, color: 'red', name: 'Leo' });
      expect(made).toEqual(['/held/anna.png', '/held/ben.png']);
    } finally {
      spy.mockRestore();
    }
  });

  it('lets a person’s old picture go when Home Assistant no longer gives it, never on a draw', () => {
    // Backlog item 850: a picture is held as its person's, as events are cached by their calendar,
    // and let go when Home Assistant gives them a new one, or none.
    const spy = vi.spyOn(globalThis, 'Image').mockImplementation(function () {
      return { decoding: '', src: '', decode: () => Promise.resolve() };
    } as unknown as typeof Image);
    try {
      const anna = (src: string) => ({
        shape: { kind: 'picture' as const, src, letters: 'A' },
        color: 'red',
        name: 'Anna',
        person: 'person.anna',
      });
      const now: Record<string, string | undefined> = {};
      const settle = (...people: string[]) => settlePictures(people, (person) => now[person]);
      draw(anna('/moved/anna-1.png'));
      draw(anna('/moved/anna-1.png'), '12px');
      holdPicture('/moved/shared.png', 'person.ben');
      holdPicture('/moved/shared.png', 'person.leo');
      holdPicture('/moved/written.png');
      holdPicture('/moved/written.png', 'person.mia');
      expect(heldPictures()).toEqual(
        expect.arrayContaining(['/moved/anna-1.png', '/moved/shared.png', '/moved/written.png']),
      );

      now['person.anna'] = '/moved/anna-1.png';
      settle('person.anna');
      expect(heldPictures()).toContain('/moved/anna-1.png');

      // A draw lets nothing go: a person drawn without a picture leaves theirs held.
      draw({ shape: { kind: 'initials', letters: 'A' }, name: 'Anna', person: 'person.anna' });
      expect(heldPictures()).toContain('/moved/anna-1.png');

      // A new picture: the card settles before it draws, as on every new state.
      now['person.anna'] = '/moved/anna-2.png';
      settle('person.anna');
      draw(anna('/moved/anna-2.png'));
      expect(heldPictures()).toContain('/moved/anna-2.png');
      expect(heldPictures()).not.toContain('/moved/anna-1.png');
      // A surface still drawing older data does not hold the old picture again.
      draw(anna('/moved/anna-1.png'));
      expect(heldPictures()).not.toContain('/moved/anna-1.png');

      // Taken away: nothing is Anna's now.
      now['person.anna'] = undefined;
      settle('person.anna');
      expect(heldPictures()).not.toContain('/moved/anna-2.png');

      // Leo still has the picture Ben leaves; it goes when Leo leaves it too.
      now['person.ben'] = '/moved/ben-2.png';
      settle('person.ben');
      expect(heldPictures()).toContain('/moved/shared.png');
      now['person.leo'] = '/moved/leo-2.png';
      // Only the people named are read.
      settle('person.ben');
      expect(heldPictures()).toContain('/moved/shared.png');
      settle('person.leo');
      expect(heldPictures()).not.toContain('/moved/shared.png');

      // Two people trading pictures in one change keep both.
      holdPicture('/moved/zoe.png', 'person.zoe');
      holdPicture('/moved/yan.png', 'person.yan');
      now['person.zoe'] = '/moved/yan.png';
      now['person.yan'] = '/moved/zoe.png';
      settle('person.zoe', 'person.yan');
      expect(heldPictures()).toEqual(expect.arrayContaining(['/moved/zoe.png', '/moved/yan.png']));

      // An address written as an avatar draws it too, so its person moving on does not let it go.
      now['person.mia'] = '/moved/mia-2.png';
      settle('person.mia');
      expect(heldPictures()).toContain('/moved/written.png');
    } finally {
      spy.mockRestore();
    }
  });

  it('draws one round box, hidden from assistive technology, in the profile’s color', () => {
    const avatar = draw({ shape: { kind: 'initials', letters: 'AW' }, color: 'red', name: 'A' });
    expect(avatar.className).toBe('ccp-avatar ccp-avatar-initials ccp-avatar-pair');
    expect(avatar.getAttribute('aria-hidden')).toBe('true');
    expect(avatar.getAttribute('style')).toBe('--ccp-avatar-color: red; --ccp-avatar-size: 18px');
    expect(avatar.textContent).toBe('AW');
  });

  it('draws both letters in a 12 px circle, at the pair’s share, and the neutral disc', () => {
    // Backlog item 890: "AB" and "A" stay apart on a Month line and a Grid block.
    const avatar = draw({ shape: { kind: 'initials', letters: 'AW' }, name: 'A' }, '12px');
    expect(avatar.classList.contains('ccp-avatar-neutral')).toBe(true);
    expect(avatar.classList.contains('ccp-avatar-pair')).toBe(true);
    expect(avatar.textContent).toBe('AW');
    expect(avatar.querySelector('text')?.getAttribute('font-size')).toBe('44');
    const wide = draw({ shape: { kind: 'initials', letters: '王芳' }, name: '王芳' }, '12px');
    expect(wide.className).toContain('ccp-avatar-pair ccp-avatar-wide');
    expect(wide.querySelector('text')?.getAttribute('font-size')).toBe('38');
  });

  it('draws letters a measured script would carry past the circle smaller, and no other (backlog item 894)', () => {
    // Each letter's ink 70 either side of its center at 100px: two reach 1.456 font sizes from
    // it, past a 38% share.
    const { measured, fonts, restore } = measureInk();
    document.body.style.fontFamily = 'Roboto, Noto';
    try {
      const share = (letters: string) =>
        draw({ shape: { kind: 'initials', letters }, name: letters }, '12px')
          .querySelector('text')
          ?.getAttribute('font-size');
      // At 38 hundredths of the diameter two letters reach 55 of the radius's 50, so they take
      // 45 / 1.456 = 30.9, keeping the ink to nine tenths of the radius; one letter at 56 reaches
      // 45.1 and takes 45 / 0.806 = 55.8.
      expect(share('कौमौ')).toBe('30.9');
      expect(share('क')).toBe('55.8');
      expect(lettersShare('கௌமொ', 38)).toBe(30.9);
      // The scripts the shares were judged on keep them, and are never measured.
      expect(share('AW')).toBe('44');
      expect(share('ЖЩ')).toBe('38');
      expect(share('王芳')).toBe('38');
      expect(measured.some((text) => /[A-ZЖЩ王]/u.test(text))).toBe(false);
      // In bold, in the page's font, the browser's sans-serif after it.
      expect(new Set(fonts)).toEqual(new Set(['700 100px Roboto, Noto, sans-serif']));
    } finally {
      restore();
      document.body.style.fontFamily = '';
    }
    // Where nothing can measure, the share stays as it is.
    expect(lettersShare('ಝೂಮ', 38)).toBe(38);
  });

  it('draws a picture over its letters, which show once it fails', () => {
    const avatar = draw({ shape: { kind: 'picture', src: '/a.png', letters: 'A' }, name: 'A' });
    const img = avatar.querySelector('img')!;
    expect(img.getAttribute('alt')).toBe('');
    img.dispatchEvent(new Event('error'));
    expect(avatar.hasAttribute('data-avatar-failed')).toBe(true);
    img.dispatchEvent(new Event('load'));
    expect(avatar.hasAttribute('data-avatar-failed')).toBe(false);
  });

  it('draws its letters and an emoji as SVG text, which holds no line for a clamp to count', () => {
    // WebKit's line clamp counted a line of text inside an avatar leading a clamped to-do title,
    // and drew "…" after a title that fit.
    const avatar = draw({ shape: { kind: 'initials', letters: 'AW' }, name: 'A' });
    expect(avatar.querySelector('svg.ccp-avatar-letters > text')?.textContent).toBe('AW');
    const emoji = draw({ shape: { kind: 'emoji', text: '🛒' }, name: 'A' });
    expect(emoji.querySelector('svg.ccp-avatar-glyph > text')?.textContent).toBe('🛒');
    expect(avatar.querySelector('span')).toBeNull();
  });

  it('draws an icon and an emoji on a filled disc', () => {
    const icon = draw({ shape: { kind: 'icon', icon: 'mdi:x' }, color: 'red', name: 'A' });
    expect(icon.querySelector('ha-icon')?.getAttribute('icon')).toBe('mdi:x');
    const emoji = draw({ shape: { kind: 'emoji', text: '🛒' }, color: 'red', name: 'A' });
    expect(emoji.querySelector('.ccp-avatar-glyph')?.textContent).toBe('🛒');
  });

  it('holds its letters to 4.5:1 by moving lightness, darker on a light card, lighter on a dark', () => {
    const css = identityStyles.cssText;
    expect(css).toContain('min(l, 0.48)');
    expect(css).toContain('max(l, 0.76)');
    expect(css).toContain('--calendar-card-avatar-dark');
    // The disc: the color mixed 20% into the card; the neutral disc: the text color mixed 12%.
    expect(css).toContain('var(--ccp-avatar-color) 20%');
    expect(css).toContain('var(--primary-text-color) 12%');
  });
});

describe('the tag label', () => {
  const MIXED = ['💼', { tag: 'Work' }, 'mdi:briefcase', 'Anna', '/local/anna.png'];

  it('reads a single tag by label_type, and a tag part by its object, keeping string parts', () => {
    expect(labelPartsOf('Work', 'tag')).toEqual([{ value: 'Work', tag: true }]);
    expect(labelPartsOf('Work')).toEqual([{ value: 'Work', tag: false }]);
    expect(labelPartsOf(MIXED)).toEqual([
      { value: '💼', tag: false },
      { value: 'Work', tag: true },
      { value: 'mdi:briefcase', tag: false },
      { value: 'Anna', tag: false },
      { value: '/local/anna.png', tag: false },
    ]);
    expect(labelParts(MIXED)).toEqual(['💼', 'Work', 'mdi:briefcase', 'Anna', '/local/anna.png']);
    // What draws nothing is left out, a blank tag included.
    expect(readLabel(['', { tag: ' ' }, { tag: 3 }, 4, 'A'])).toEqual(['A']);
  });

  it('round-trips a mixed label through a calendar’s and a list’s reader unchanged', () => {
    const [entry] = Config.normalizeEntities([
      { entity: 'calendar.anna', label: structuredClone(MIXED) },
    ]) as Types.EntityConfig[];
    expect(entry.label).toEqual(MIXED);
    const [single] = Config.normalizeEntities([
      { entity: 'calendar.anna', label: 'Work', label_type: 'tag' },
    ]) as Types.EntityConfig[];
    expect([single.label, single.label_type]).toEqual(['Work', 'tag']);
    const [list] = normalizeTodoLists([
      { entity: 'todo.anna', label: structuredClone(MIXED) },
      { entity: 'todo.ben', label: 'Errands', label_type: 'tag' },
    ]);
    expect(list.label).toEqual(MIXED);
    const [, ben] = normalizeTodoLists([
      { entity: 'todo.anna' },
      { entity: 'todo.ben', label: 'Errands', label_type: 'tag' },
    ]);
    expect([ben.label, ben.label_type]).toEqual(['Errands', 'tag']);
  });

  it('keeps a mixed label through a profile’s calendars and lists', () => {
    const flat = flattenProfiles(
      [
        {
          id: 'anna',
          calendars: [{ entity: 'calendar.anna', label: structuredClone(MIXED) }],
          todo_lists: [{ entity: 'todo.anna', label: structuredClone(MIXED) }],
        },
      ],
      undefined,
    );
    expect(flat.entities[0].label).toEqual(MIXED);
    expect(flat.todo_lists[0].label).toEqual(MIXED);
    expect(flat.projection.lists['todo.anna'].look.label).toEqual(MIXED);
  });

  it('resolves a tag as words, never as a sentinel or a person', () => {
    const config = { entities: [] } as unknown as Types.Config;
    const entry = {
      entity: 'calendar.anna',
      label: [{ tag: 'home-assistant' }, { tag: 'person.anna' }, 'person.anna'],
    } as Types.EntityConfig;
    const event = { _entityId: entry.entity, _matchedConfig: entry } as Types.CalendarEventData;
    const parts = EventUtils.resolveLabelParts(entry.entity, config, event, hass);
    const none = { ...entry, label_type: 'none' } as Types.EntityConfig;
    expect(
      EventUtils.resolveLabelParts(
        none.entity,
        config,
        { _entityId: none.entity, _matchedConfig: none } as Types.CalendarEventData,
        hass,
      ).filter((part) => part.type !== 'none'),
    ).toEqual([]);
    expect(parts.map((part) => [part.value, part.type ?? 'value'])).toEqual([
      ['home-assistant', 'tag'],
      ['person.anna', 'tag'],
      ['/api/image/anna.png', 'value'],
    ]);
    // A row with a tag draws its parts one by one, so the tag keeps its shape.
    const one = { ...entry, label: [{ tag: 'Work' }] } as Types.EntityConfig;
    expect(
      EventUtils.resolveMergedLabels(
        { _entityId: one.entity, _matchedConfig: one } as Types.CalendarEventData,
        config,
        hass,
      ),
    ).toEqual([{ value: 'Work', type: 'tag', alt: '', entityId: one.entity }]);
  });

  it('draws a tag in its own class, a plain text label as it always was', () => {
    const draw = (label: string, type?: Types.EntityConfig['label_type']) => {
      const host = document.createElement('div');
      render(renderLabel(label, undefined, type), host);
      return host.firstElementChild!.className;
    };
    expect(draw('Work', 'tag')).toBe('calendar-label label-tag');
    expect(draw('Work')).toBe('calendar-label');
    expect(draw('🛒', 'tag')).toBe('calendar-label label-emoji');
  });

  it('asks for the profiles’ sheet ahead of drawing only on a card with a tag', () => {
    const card = (extra: Record<string, unknown>) =>
      ({ entities: [{ entity: 'calendar.anna' }], ...extra }) as unknown as Types.Config;
    expect(needsIdentityStyles(card({}))).toBe(false);
    expect(
      needsIdentityStyles(card({ entities: [{ entity: 'calendar.a', label: [{ tag: 'W' }] }] })),
    ).toBe(true);
    expect(
      needsIdentityStyles(
        card({ todo_lists: [{ entity: 'todo.a', label: 'W', label_type: 'tag' }] }),
      ),
    ).toBe(true);
    expect(needsIdentityStyles(card({ _profiles: { profiles: [] } }))).toBe(false);
  });
});

describe('a lane and its rows’ avatars', () => {
  const data: AvatarData = { shape: { kind: 'initials', letters: 'A' }, name: 'Anna' };
  const presentation = {
    contentParts: { avatar: data, entityLabel: 'Work' },
  } as unknown as Parameters<typeof withoutLaneLabel>[0];

  it('leaves the avatar to a header that draws the row’s own profile', () => {
    const own = withoutLaneLabel(presentation, undefined, undefined, 'anna', 'anna');
    expect(own.contentParts.avatar).toBeUndefined();
    expect(own.contentParts.entityLabel).toBe('Work');
  });

  it('keeps each row’s own avatar in a lane another profile heads, or none does', () => {
    expect(
      withoutLaneLabel(presentation, undefined, undefined, 'ben', 'anna').contentParts.avatar,
    ).toBe(data);
    expect(withoutLaneLabel(presentation, undefined, undefined).contentParts.avatar).toBe(data);
  });

  it('leaves a lone tag the header shows out of its rows, merged labels and all', () => {
    const tagged = {
      contentParts: { entityLabel: 'Work', mergedLabels: [{ value: 'Work', type: 'tag' }] },
    } as unknown as Parameters<typeof withoutLaneLabel>[0];
    const left = withoutLaneLabel(tagged, { value: 'Work', type: 'tag' }, 'tag').contentParts;
    expect(left.entityLabel).toBeUndefined();
    expect(left.mergedLabels).toBeUndefined();
    // Another label under that header keeps its own.
    const other = withoutLaneLabel(tagged, { value: 'Home', type: 'tag' }, 'tag').contentParts;
    expect(other.mergedLabels).toEqual([{ value: 'Work', type: 'tag' }]);
  });
});

describe('what the Day Panel adopts before its rows are drawn', () => {
  /** The configuration as the card reads it (tests/profiles-migration.test.ts › readProfiled). */
  const card = (raw: Record<string, unknown>) => {
    const read = Config.readProfileConfig({ config_version: 7, ...raw });
    const config = Config.mergeConfig(
      Config.DEFAULT_CONFIG as unknown as Record<string, unknown>,
      read.config,
    ) as unknown as Types.Config;
    config.entities = Config.normalizeEntities(config.entities);
    Config.applyProfiles(config, read.profiles);
    return config;
  };

  it('takes the profiles’ sheet where a calendar can draw an avatar, and not where none can', () => {
    const anna = { id: 'anna', name: 'Anna', calendars: ['calendar.anna'] };
    expect(mayDrawAvatar(card({ profiles: [anna] }))).toBe(true);
    const off = { ...anna, calendars: [{ entity: 'calendar.anna', show_avatar: false }] };
    expect(mayDrawAvatar(card({ profiles: [off] }))).toBe(false);
    expect(mayDrawAvatar(card({ profiles: [{ ...anna, avatar: 'none' }] }))).toBe(false);
  });
});

describe('a Month line giving way', () => {
  afterEach(() => vi.restoreAllMocks());

  /**
   * A line whose title shows `shown` pixels and whose first six characters take 60, the title
   * gaining `freed` pixels for each part ahead of it that gives way.
   */
  const line = (shown: number, freed: number, parts: string) => {
    const host = document.createElement('div');
    host.innerHTML = `<div class="month-line" ${GIVES_WAY}><span class="month-line-label">${parts}</span><span class="month-line-title"><!--?lit$1$-->Team meeting</span></div>`;
    document.body.append(host);
    const element = host.firstElementChild!;
    const title = element.querySelector('.month-line-title')!;
    vi.spyOn(title, 'getBoundingClientRect').mockImplementation(() => {
      const given = element.getAttribute(GIVEN);
      const width = shown + (given === 'tag' ? freed : given === 'all' ? 2 * freed : 0);
      return new DOMRect(0, 0, width, 14);
    });
    vi.spyOn(Range.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 60, 14));
    return { host, element };
  };
  const AVATAR = '<span class="ccp-avatar row-avatar"></span>';
  const TAG = '<span class="calendar-label label-tag">Work</span>';

  it('gives nothing while the title keeps six characters', () => {
    const { host, element } = line(60, 30, AVATAR + TAG);
    fitMonthLineLabels(host);
    expect(element.hasAttribute(GIVEN)).toBe(false);
  });

  it('gives the tag first, and the avatar only where that is not enough', () => {
    const tag = line(40, 30, AVATAR + TAG);
    fitMonthLineLabels(tag.host);
    expect(tag.element.getAttribute(GIVEN)).toBe('tag');
    const all = line(10, 30, AVATAR + TAG);
    fitMonthLineLabels(all.host);
    expect(all.element.getAttribute(GIVEN)).toBe('all');
  });

  it('gives the same wherever a scrolling title has got to (backlog item 1041)', () => {
    // 65 pixels hold the six characters' 60, not a seventh's worth, which a title cut short keeps.
    for (const scrollWidth of [140, 65]) {
      const { host, element } = line(65, 30, TAG);
      const title = element.querySelector('.month-line-title')!;
      title.innerHTML = '<span class="event-title-scroll">Team meeting</span>';
      vi.spyOn(title, 'clientWidth', 'get').mockReturnValue(65);
      // What overflows the title shrinks as its words move out over its start.
      vi.spyOn(title, 'scrollWidth', 'get').mockReturnValue(scrollWidth);
      vi.spyOn(title.firstElementChild as HTMLElement, 'offsetWidth', 'get').mockReturnValue(140);
      fitMonthLineLabels(host);
      expect(element.getAttribute(GIVEN), `${scrollWidth}`).toBe('tag');
    }
  });

  it('leaves what a Grid marker gave up after it as it was, and measures without it', () => {
    // Its label given up, the title would have all the room it wants, and the tag come back.
    const { host, element } = line(40, 30, TAG);
    element.setAttribute('data-yields', 'count label');
    const title = element.querySelector('.month-line-title')!;
    vi.mocked(title.getBoundingClientRect).mockImplementation(
      () => new DOMRect(0, 0, element.hasAttribute('data-yields') ? 200 : 40, 14),
    );
    fitMonthLineLabels(host);
    expect(element.getAttribute(GIVEN)).toBe('all');
    expect(element.getAttribute('data-yields')).toBe('count label');
  });

  it('holds an icon’s width before Home Assistant has drawn it, as the line is measured once', () => {
    expect(identityStyles.cssText.replace(/\s+/g, ' ')).toContain(
      '[data-gives-way] .label-icon { min-inline-size: var(--mdc-icon-size); }',
    );
  });

  it('gives an icon or a picture label with the avatar, after the tags (A24)', () => {
    const ICON = '<ha-icon class="label-icon"></ha-icon>';
    const tag = line(40, 30, AVATAR + ICON + TAG);
    fitMonthLineLabels(tag.host);
    expect(tag.element.getAttribute(GIVEN)).toBe('tag');
    const icon = line(40, 30, ICON);
    fitMonthLineLabels(icon.host);
    expect(icon.element.getAttribute(GIVEN)).toBe('all');
    const picture = line(40, 30, '<img class="label-image">');
    fitMonthLineLabels(picture.host);
    expect(picture.element.getAttribute(GIVEN)).toBe('all');
  });

  it('never gives a label of words', () => {
    const { host, element } = line(10, 30, '<span class="calendar-label">Work</span>');
    fitMonthLineLabels(host);
    expect(element.hasAttribute(GIVEN)).toBe(false);
  });

  it('gives the avatar at once on a line with no tag, and reads unmarked lines never', () => {
    const { host, element } = line(40, 30, AVATAR);
    fitMonthLineLabels(host);
    expect(element.getAttribute(GIVEN)).toBe('all');
    element.removeAttribute(GIVES_WAY);
    element.removeAttribute(GIVEN);
    fitMonthLineLabels(host);
    expect(element.hasAttribute(GIVEN)).toBe(false);
  });

  /*
   * Backlog item 892: the full-size overlay grows in from a tenth of its size, and its card drew
   * every Month line with its avatars given way. A line's boxes are read in the page's pixels,
   * which the scale shrinks, and its six characters on a canvas, which it does not.
   */
  it('decides a line an ancestor scales as it decides it unscaled', async () => {
    vi.resetModules();
    const fit = await import('../src/utils/month-line-fit');
    // Ten pixels a character, in the title's own pixels, as a canvas measures whatever scales it.
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({
      font: '',
      measureText: (text: string) => ({ width: 10 * Array.from(text).length }),
    } as unknown as CanvasRenderingContext2D);
    const at = (room: number, scale: number) => {
      const host = document.createElement('div');
      host.innerHTML = `<div class="month-line" ${fit.GIVES_WAY} style="width: 200px"><span class="month-line-label">${AVATAR}</span><span class="month-line-title" style="font: 12px sans-serif"><!--?lit$1$-->Team meeting</span></div>`;
      document.body.append(host);
      const element = host.firstElementChild!;
      vi.spyOn(element, 'getBoundingClientRect').mockReturnValue(
        new DOMRect(0, 0, 200 * scale, 20 * scale),
      );
      vi.spyOn(
        element.querySelector('.month-line-title')!,
        'getBoundingClientRect',
      ).mockReturnValue(new DOMRect(0, 0, room * scale, 14 * scale));
      fit.fitMonthLineLabels(host);
      return element.getAttribute(fit.GIVEN);
    };
    // Room for the six characters' 60 pixels keeps the avatar at every scale, and 59 of them,
    // within the half pixel a measurement may carry, gives it way at every scale too.
    for (const scale of [1, 0.5, 0.1]) {
      expect(at(80, scale), `room 80 at ${scale}`).toBeNull();
      expect(at(59, scale), `room 59 at ${scale}`).toBe('all');
    }
  });
});

describe('what leads a one-line entry and gives way', () => {
  const parts = (extra: Partial<EventContentParts>) => extra as EventContentParts;

  it('marks an avatar, a tag, and an icon or picture label, and never words alone (A24)', () => {
    const anna: AvatarData = { shape: { kind: 'initials', letters: 'A' }, name: 'Anna' };
    expect(givesWay(parts({ avatar: anna }))).toBe(true);
    expect(givesWay(parts({ entityLabel: 'mdi:briefcase' }))).toBe(true);
    expect(givesWay(parts({ entityLabel: '/local/work.png' }))).toBe(true);
    expect(givesWay(parts({ entityLabel: 'Work' }))).toBe(false);
    expect(givesWay(parts({ entityLabel: 'Work' }), { label_type: 'tag' })).toBe(true);
    expect(givesWay(parts({ entityLabel: 'mdi:briefcase' }), { label_type: 'text' })).toBe(false);
    expect(
      givesWay(
        parts({
          entityLabel: 'Work',
          mergedLabels: [
            { value: 'Work', type: undefined },
            { value: 'mdi:home', type: undefined },
          ],
        }),
      ),
    ).toBe(true);
    expect(givesWay(parts({ mergedLabels: [{ value: 'Work' }, { value: 'Home' }] } as never))).toBe(
      false,
    );
  });
});

describe('a merged duplicate’s avatars', () => {
  const face = (name: string): AvatarData => ({
    shape: { kind: 'initials', letters: name[0] },
    name,
    color: '#e91e63',
  });
  const draw = (names: string[]) => {
    const host = document.createElement('div');
    render(drawAvatarRun(names.map(face), { className: 'row-avatar' }), host);
    return host;
  };

  it('draws one alone, read by its name, with no stack around it', () => {
    const host = draw(['Anna']);
    expect(host.querySelector('.ccp-avatar-stack')).toBeNull();
    expect(host.querySelector('.ccp-avatar')?.getAttribute('aria-label')).toBe('Anna');
  });

  it('overlaps up to three, then "+N", read as one picture by every name (A32)', () => {
    const host = draw(['Anna', 'Ben', 'Mia', 'Tom', 'Leo']);
    const stack = host.querySelector('.ccp-avatar-stack')!;
    expect(stack.getAttribute('data-count')).toBe('4');
    expect(stack.getAttribute('role')).toBe('img');
    expect(stack.getAttribute('aria-label')).toBe('Anna, Ben, Mia, Tom, Leo');
    const drawn = [...stack.children];
    expect(drawn.every((each) => each.getAttribute('aria-hidden') === 'true')).toBe(true);
    const more = drawn[3];
    expect(more.classList.contains('ccp-avatar-more')).toBe(true);
    expect(more.classList.contains('ccp-avatar-neutral')).toBe(true);
    expect(more.textContent).toBe('+2');
  });

  it('overlaps by the stylesheet, with nothing between the avatars', () => {
    const rules = identityStyles.cssText.replace(/\s+/g, ' ');
    expect(rules).toContain(
      '.ccp-avatar-stack > .ccp-avatar.row-avatar:not(:last-child) { margin-inline-end: calc(var(--ccp-avatar-diameter) * -0.23); }',
    );
    expect(rules).toContain(
      ".summary:has(> .ccp-avatar-stack[data-count='3']) { --ccp-avatar-span: 2.54; }",
    );
  });
});
