/**
 * What a day's lines hold in Agenda's Summary (`utils/summary-fit.ts`), from measured widths alone:
 * which snippets, on which line, whose title is cut and to what, and where a cut ends. The card's
 * side, measuring and writing, is in `summary.test.ts`.
 */
import { describe, expect, it, vi } from 'vitest';

import {
  type DayRoom,
  type SnippetSize,
  TITLE_ALONE_EM,
  TITLE_FLOOR_EM,
  cutWidth,
  planDay,
  shareTitles,
} from '../src/utils/summary-fit';

/** A snippet whose text is 10px to the em: a cut title keeps 60px beside another, 30px alone. */
const snippet = (title: number, fixed = 40): SnippetSize => ({ fixed, title, em: 10 });

const room = (over: Partial<DayRoom> = {}): DayRoom => ({
  line: 300,
  gap: 10,
  more: 30,
  lines: 1,
  beyond: false,
  moreApart: false,
  mark: 0,
  keep: [],
  last: [],
  ...over,
});

/** The lines as text: each snippet by its place, "=" and its width where it is cut, "+" for "+N". */
const drawn = (sizes: ReadonlyArray<SnippetSize>, over: Partial<DayRoom> = {}) => {
  const day = room(over);
  const { rows, moreAlone } = planDay(sizes, day);
  const shown = rows.flat().length;
  const lines = rows.map((row) =>
    row
      .map(({ item, title }) => (title === undefined ? `${item}` : `${item}=${title.toFixed(0)}`))
      .join(' '),
  );
  const more = shown < sizes.length || day.beyond ? '+' : '';
  if (more && moreAlone) return [...lines, '+'];
  return more ? [...lines.slice(0, -1), `${lines[lines.length - 1] ?? ''} +`.trim()] : lines;
};

describe('a day on its lines', () => {
  it.each<readonly [string, ReadonlyArray<SnippetSize>, Partial<DayRoom>, string[]]>([
    ['nothing', [], {}, []],
    ['one that fits', [snippet(100)], {}, ['0']],
    // 40+100 +10+ 40+110 = 300, to the pixel, and no "+N" to keep room for.
    ['two, to the pixel', [snippet(100), snippet(110)], {}, ['0 1']],
    // A pixel more: the longest gives it up.
    ['two, a pixel over', [snippet(100), snippet(111)], {}, ['0 1=110']],
    // Both longer than their share: cut to one width, (300 - 10 - 80) / 2.
    ['two long titles', [snippet(200), snippet(180)], {}, ['0=105 1=105']],
    // The third doesn't fit at all, so "+N" needs its 40px, which the longest title gives.
    ['"+N" in its place', [snippet(80), snippet(120), snippet(120)], {}, ['0 1=90 +']],
    // Beside another a cut title keeps 60px, so two don't fit; alone, one keeps what is left.
    ['a second below its floor', [snippet(200, 100), snippet(200, 100)], {}, ['0=160 +']],
    // Alone, down to 30px, and not at 29.
    ['alone, at its floor', [snippet(200, 270)], {}, ['0=30']],
    ['alone, under it', [snippet(200, 271)], {}, ['+']],
    // Never a later short one in place of an earlier long one.
    ['in the day’s order', [snippet(250), snippet(20), snippet(20)], { line: 170 }, ['0=90 +']],
    // What the snippets don't stand for is counted too.
    ['more behind the day', [snippet(200)], { beyond: true }, ['0 +']],
    ['its room among them', [snippet(300)], { beyond: true }, ['0=220 +']],
    ['"+N" beside the date', [snippet(300)], { beyond: true, moreApart: true }, ['0=260 +']],
    // On two lines, nothing is cut that a line of its own would draw whole.
    ['two lines', [snippet(200), snippet(180)], { lines: 2 }, ['0', '1']],
    ['the fewest cut', [snippet(100), snippet(100), snippet(200)], { lines: 2 }, ['0 1', '2']],
    // One cut either way: the one that takes 40px, not 80.
    [
      'the least off it',
      [snippet(190), snippet(100), snippet(150)],
      { lines: 2 },
      ['0', '1 2=110'],
    ],
    ['two lines that one fills', [snippet(50), snippet(50)], { lines: 2 }, ['0 1']],
    // Every snippet of the day where "+N" isn't needed, before fewer of them whole.
    [
      'all four, two of them cut',
      [snippet(150), snippet(150), snippet(100), snippet(100)],
      { lines: 2 },
      ['0=105 1=105', '2 3'],
    ],
    // No room beside the last snippet, and a line left: "+N" has it to itself.
    ['"+N" on its own line', [snippet(250, 45)], { beyond: true, lines: 2 }, ['0=215 +']],
    ['a last line it can’t share', [snippet(20, 270)], { beyond: true, lines: 2 }, ['0', '+']],
    // All of them: only a title wider than a line is cut, and there is no "+N" to keep room for.
    [
      'every line it takes',
      [snippet(100), snippet(100), snippet(300), snippet(20)],
      { lines: 0 },
      ['0 1', '2=260', '3'],
    ],
  ])('%s', (_name, sizes, over, lines) => {
    expect(drawn(sizes, over)).toEqual(lines);
  });

  it.each<readonly [string, ReadonlyArray<SnippetSize>, Partial<DayRoom>, string[]]>([
    // 40+90 +10+ 40+80 +10+ 30 = 300, to the pixel.
    ['two and the mark, to the pixel', [snippet(90), snippet(80)], {}, ['0 1']],
    ['two and the mark, a pixel over', [snippet(90), snippet(81)], {}, ['0=89 1']],
    // Beside the mark two don't fit at their least, so one goes and "+N" comes.
    ['the mark in a snippet’s place', [snippet(90), snippet(90)], { line: 240 }, ['0 +']],
    ['the mark and "+N"', [snippet(200), snippet(200)], { line: 240 }, ['0=120 +']],
    // It ends the last line, and the first one keeps its whole room.
    ['the last of two lines', [snippet(260), snippet(230)], { lines: 2 }, ['0', '1=220']],
    [
      'the last of two lines, with "+N"',
      [snippet(100, 150), snippet(100, 150), snippet(100, 150)],
      { lines: 2 },
      ['0', '1=70 +'],
    ],
    ['a line of its own with "+N"', [snippet(20, 250)], { lines: 2, beyond: true }, ['0', '+']],
  ])('gives the mark its place: %s', (_name, sizes, over, lines) => {
    expect(drawn(sizes, { mark: 30, ...over })).toEqual(lines);
  });

  it('gives the mark a line of its own where the last one is full and the day may take another', () => {
    const alone = (sizes: ReadonlyArray<SnippetSize>, lines: number) =>
      planDay(sizes, room({ mark: 30, lines })).moreAlone;
    expect(alone([snippet(20, 250)], 2)).toBe(true);
    expect(alone([snippet(20, 230)], 2)).toBe(false);
    // As many lines as it takes: nothing is cut for it.
    expect(planDay([snippet(100), snippet(250)], room({ mark: 30, lines: 0 }))).toEqual({
      rows: [[{ item: 0 }], [{ item: 1 }]],
      moreAlone: true,
      tight: false,
    });
    expect(alone([snippet(250), snippet(100)], 0)).toBe(false);
  });

  it('says where a snippet has no room for its least, and never cuts a title below that', () => {
    const day = [{ fixed: 290, title: 200, em: 10 }];
    expect(planDay(day, room({ line: 320, lines: 0 }))).toMatchObject({
      rows: [[{ item: 0, title: 30 }]],
      tight: false,
    });
    expect(planDay(day, room({ line: 310, lines: 0 }))).toMatchObject({
      rows: [[{ item: 0, title: 30 }]],
      tight: true,
    });
    expect(planDay(day, room({ line: 310, lines: 1 }))).toMatchObject({ rows: [], tight: true });
  });

  it('gives what is on now a place, and what has the focus before it', () => {
    const day = [snippet(200, 100), snippet(200, 100), snippet(200, 100), snippet(200, 100)];
    expect(drawn(day, { keep: [2] })).toEqual(['2=160 +']);
    expect(drawn(day, { keep: [3, 2] })).toEqual(['3=160 +']);
    // Two places: the kept one, then the day's first, in the day's order.
    expect(drawn(day, { keep: [2], lines: 2 })).toEqual(['0', '2=160 +']);
  });

  it.each<readonly [string, Partial<DayRoom>, string[]]>([
    // 100 and 100 whole, and 70 of the last one's title.
    ['cuts it alone beside the others', { line: 330 }, ['0 1 2=70']],
    // At its least it needs 320 with them, so it is counted.
    ['leaves it out before it cuts another', { line: 270 }, ['0 1 +']],
    ['gives it a line of its own', { line: 270, lines: 2 }, ['0 1', '2']],
    ['never moves another onto two lines for it', { line: 150, lines: 2 }, ['0', '1 +']],
    [
      'takes it for one of the day’s own once it has the focus',
      { line: 270, keep: [2] },
      ['0 2=80 +'],
    ],
  ])('with what runs for weeks: %s', (_what, over, lines) => {
    const day = [snippet(60, 40), snippet(60, 40), snippet(200, 40)];
    expect(drawn(day, { last: [2], ...over })).toEqual(lines);
  });

  it('takes nothing off a title for what runs for weeks, on its line or another', () => {
    const two = [snippet(120), snippet(100)];
    expect(drawn(two, { line: 290 })).toEqual(['0=100 1']);
    expect(drawn(two, { line: 290, last: [1] })).toEqual(['0 1=80']);
    // Two of a day keep a line each, though a third would have one if they shared.
    const three = [snippet(100), snippet(100), snippet(190)];
    expect(drawn(three, { line: 245, lines: 2, last: [2] })).toEqual(['0', '1 +']);
    // With the focus it is one of the day's own.
    const held = { line: 290, last: [1], keep: [1] };
    expect(drawn([snippet(120), snippet(200)], held)).toEqual(['0=100 1=100']);
  });

  it('shares a day of nothing but what runs for weeks as any other', () => {
    const day = [snippet(100, 20), snippet(100, 20)];
    expect(drawn(day, { last: [0, 1], line: 210 })).toEqual(drawn(day, { line: 210 }));
    expect(drawn(day, { last: [0, 1], line: 210 })).toEqual(['0=80 1=80']);
  });

  it('never draws fewer snippets on more room, nor one past its line', () => {
    const day = [snippet(210), snippet(35, 60), snippet(90), snippet(400), snippet(60), snippet(8)];
    for (const lines of [1, 2, 3] as const) {
      let most = 0;
      for (let line = 0; line <= 1400; line += 7) {
        const { rows } = planDay(day, room({ line, lines }));
        const count = rows.flat().length;
        expect(count, `${lines} lines of ${line}`).toBeGreaterThanOrEqual(most);
        most = count;
        expect(rows.length).toBeLessThanOrEqual(lines);
        for (const row of rows) {
          const used = row.reduce(
            (sum, { item, title }) => sum + day[item].fixed + (title ?? day[item].title),
            (row.length - 1) * 10,
          );
          expect(used).toBeLessThanOrEqual(line + 0.1);
        }
      }
      expect(most).toBe(day.length);
    }
  });

  it('shares a line’s room among its titles, the longest first', () => {
    expect(shareTitles([50, 200, 90], [60, 60, 60], 400)).toEqual([50, 200, 90]);
    expect(shareTitles([50, 200, 90], [60, 60, 60], 300)!.map(Math.round)).toEqual([50, 160, 90]);
    expect(shareTitles([50, 200, 90], [60, 60, 60], 200)!.map(Math.round)).toEqual([50, 75, 75]);
    // The short one is under its floor whole, and stays so.
    expect(shareTitles([50, 200, 90], [60, 60, 60], 170)!.map(Math.round)).toEqual([50, 60, 60]);
    expect(shareTitles([50, 200, 90], [60, 60, 60], 169)).toBeNull();
    expect([TITLE_FLOOR_EM, TITLE_ALONE_EM]).toEqual([6, 3]);
  });
});

describe('where a cut ends', () => {
  /** Every UTF-16 unit is 10px wide, and "…" too. */
  const cut = (text: string, width: number, floor = 60) => {
    const cap = cutWidth({ text, width, floor, ellipsis: 10, measure: (end) => end * 10 });
    return [cap, text.slice(0, Math.floor((cap - 10) / 10)).trimEnd()] as const;
  };

  it('ends after a whole word', () => {
    // 165px hold 15 characters, "Quarterly plann"; "Quarterly" keeps nine of them.
    expect(cut('Quarterly planning with Ben', 145)).toEqual([101, 'Quarterly']);
    // It ends at a word as it is, or in the space after one.
    expect(cut('Quarterly planning with Ben', 190)).toEqual([190, 'Quarterly planning']);
    expect(cut('Quarterly planning with Ben', 209)).toEqual([191, 'Quarterly planning']);
    // Under the floor too, where a longer cut would only add the space.
    expect(cut('Lunch today', 75, 75)).toEqual([61, 'Lunch']);
  });

  it('ends inside a word that a third of the title would go with', () => {
    // "A " and seven of "Grundsteuererklärung": ending after "A" would lose eight of nine.
    expect(cut('A Grundsteuererklärung', 100)).toEqual([100, 'A Grundst']);
    expect(cut('Grundsteuererklärung', 100)).toEqual([100, 'Grundsteu']);
  });

  it('ends inside a word where the last whole one is under the floor', () => {
    expect(cut('Lunch today', 85, 60)).toEqual([61, 'Lunch']);
    expect(cut('Lunch today', 85, 61)).toEqual([85, 'Lunch t']);
  });

  it('never splits a character, and takes the words of a language without spaces', () => {
    // Each family is 11 units: 150px hold one of them and four units of the next.
    const family = '👨‍👩‍👧‍👦';
    expect(family).toHaveLength(11);
    expect(cut(`${family}${family}`, 150)[0]).toBe(150);
    expect(cut('家族会議の準備をする', 80, 30)[1]).not.toBe('');
    // Nothing of it fits: the browser draws "…" alone.
    expect(cut('Lunch', 15)[0]).toBe(15);
  });

  it('goes by the spaces where the browser can’t split a text', async () => {
    vi.resetModules();
    vi.stubGlobal('Intl', { ...Intl, Segmenter: undefined });
    try {
      const plain = await import('../src/utils/summary-fit');
      const cap = plain.cutWidth({
        text: 'Quarterly planning, with Ben',
        width: 145,
        floor: 60,
        ellipsis: 10,
        measure: (end) => end * 10,
      });
      expect(cap).toBe(101);
    } finally {
      vi.unstubAllGlobals();
      vi.resetModules();
    }
  });
});
