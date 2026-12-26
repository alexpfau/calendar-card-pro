/**
 * An event's notes while its details are open, driven as a viewer drives them: one input at a time,
 * with the caret where it stands. What is stored is compared as a whole string, since whatever is
 * lost here is gone from somebody's calendar, a whole series at a time.
 */

import { describe, expect, it } from 'vitest';

import * as Notes from '../src/interaction/event-notes';
import { digitsOf, splitNotes } from '../src/utils/event-age';

/** Notes under a caret, as a text field edits them. */
class Field {
  notes: Notes.Notes;

  constructor(readonly raw: string) {
    this.notes = Notes.openNotes(raw);
  }

  get shown() {
    return Notes.shownNotes(this.notes);
  }

  get stored() {
    return Notes.storedNotes(this.notes);
  }

  /** Replaces what is selected with what is typed, a character at a time. */
  type(put: string, from: number, to = from): this {
    const typed = [...put];
    this.input(this.shown.slice(0, from) + (typed[0] ?? '') + this.shown.slice(to), from);
    let at = from + (typed[0]?.length ?? 0);
    for (const unit of typed.slice(1)) {
      this.input(this.shown.slice(0, at) + unit + this.shown.slice(at), at);
      at += unit.length;
    }
    return this;
  }

  /** Types after some words, or before them. */
  after(words: string, put: string): this {
    return this.type(put, this.shown.indexOf(words) + words.length);
  }

  before(words: string, put: string): this {
    return this.type(put, this.shown.indexOf(words));
  }

  /** Replaces some words. */
  replace(words: string, put: string): this {
    const at = this.shown.indexOf(words);
    return this.type(put, at, at + words.length);
  }

  /** One input event: what the field holds now, its caret after what came. */
  input(now: string, from: number): this {
    const came = now.length - this.shown.length;
    this.notes = Notes.typeNotes(this.notes, now, from + Math.max(0, came));
    expect(this.shown).toBe(now);
    return this;
  }

  /** Leaves the field and sets the year, or takes it out. */
  since(year: string | null): this {
    this.notes = Notes.setYear(Notes.leaveNotes(this.notes), year);
    return this;
  }

  leave(): this {
    this.notes = Notes.leaveNotes(this.notes);
    return this;
  }
}

const LINK = '<a href="https://example.org/?year=2020">YEAR=1976</a>';

describe('typing into the notes', () => {
  it.each<[string, string, (field: Field) => Field, string]>([
    [
      'at both ends in one visit, a link between',
      `Cake ${LINK} and Tea`,
      (f) => f.type('!', f.shown.length).type('Buy ', 0),
      `Buy Cake ${LINK} and Tea!`,
    ],
    [
      'at both ends, a marker among the words',
      'Cake YEAR=1976 today.',
      (f) => f.type('!', f.shown.length).type('Buy ', 0),
      'Buy Cake YEAR=1976 today.!',
    ],
    [
      'at both ends, mixed line endings and no marker',
      'Cake\r\nTea\nPie\r\nButter',
      (f) => f.type('!', f.shown.length).type('Buy ', 0),
      'Buy Cake\r\nTea\nPie\r\nButter!',
    ],
    [
      'at both ends and in the year, in turn',
      '<table><tr><td>Cake</td><td>YEAR=1976</td></tr></table>\r\nTea',
      (f) => f.since('1999').type('!', f.shown.length).type('Buy ', 0).since('1980'),
      'Buy <table><tr><td>Cake</td><td>YEAR=1980</td></tr></table>\r\nTea!',
    ],
    ['before a marker', 'Cake YEAR=1976', (f) => f.after('Cake', 's'), 'Cakes YEAR=1976'],
    ['after a marker', 'YEAR=1976\r\nCake', (f) => f.before('Cake', 'My '), 'YEAR=1976\r\nMy Cake'],
    [
      'a line, in the notes’ own line endings',
      'Cake\r\nYEAR=1976',
      (f) => f.after('Cake', '\nTea'),
      'Cake\r\nTea\r\nYEAR=1976',
    ],
    [
      'over a marker',
      'Born YEAR=1976 in Bath',
      (f) => f.replace('Born in', 'From'),
      'From YEAR=1976 Bath',
    ],
    ['into empty notes', 'YEAR=1976', (f) => f.type('Cake', 0), 'Cake\nYEAR=1976'],
    [
      'among blank lines',
      '\n\nYEAR=1976\n\n',
      (f) => f.type('Surprise', 0),
      'Surprise\n\nYEAR=1976\n\n',
    ],
    ['in a paragraph', '<p>YEAR=1976</p>', (f) => f.type('Pie', 3), '<p>Pie YEAR=1976</p>'],
    // Joined words leave the marker no place between them, so it goes to a line at the end.
    [
      'the line break after it away',
      'Cake\nYEAR=1976\nPie',
      (f) => f.replace('\n', ''),
      'CakePie\nYEAR=1976',
    ],
    [
      'and the break back',
      'Cake\nYEAR=1976\nPie',
      (f) => f.replace('\n', '').after('Cake', '\n').type('!', 0),
      '!Cake\nYEAR=1976\nPie',
    ],
  ])('changes nothing else: %s', (_name, raw, edit, stored) => {
    expect(edit(new Field(raw)).stored).toBe(stored);
  });

  it.each([
    [
      '<p id="origin" lang="de">YEAR=1976</p><p>year:1980</p>Cake',
      'Cake',
      '<p id="origin" lang="de">YEAR=1976</p><p>year:1980</p>',
    ],
    ['Cake\r\nYEAR=1976\r\nyear:1980', 'Cake', 'YEAR=1976\r\nyear:1980'],
    ['Cake\nYEAR=&#49;976', 'Cake', 'YEAR=&#49;976'],
    ['Cake YEAR=1976 Pie', 'Cake Pie', 'YEAR=1976'],
  ])('keeps what is not shown when the words go: %j', (raw, words, stored) => {
    expect(new Field(raw).replace(words, '').stored).toBe(stored);
  });

  it('takes a marker typed among the words in place of those it held', () => {
    const field = new Field('Cake YEAR=1976 YEAR=1980').after('Cake', ' year:1990');
    expect(field.shown).toBe('Cake year:1990');
    expect(field.stored).toBe('Cake year:1990');
    // Typed no further than half, the ones held stay; so they do once it is gone again.
    expect(new Field('Cake YEAR=1976').after('Cake', ' year:19').stored).toBe(
      'Cake year:19 YEAR=1976',
    );
    expect(field.replace(' year:1990', '').stored).toBe('Cake YEAR=1976 YEAR=1980');
    expect(new Field('Cake').after('Cake', ' YEAR=1976 year:1985').since('1999').stored).toBe(
      'Cake YEAR=1999 year:1985',
    );
  });

  it('leads an undo back to the same bytes, beside an edit that stays', () => {
    const raw = 'Cake\r\nTea\nYEAR=1976 today\r\nPie';
    const field = new Field(raw).type('!', 0);
    const [shown, stored] = [field.shown, field.stored];
    field.type('', 1, field.shown.length).type('Other', 1);
    // As a browser undoes: the field holds what it held, the caret at what came back.
    field.input('!', 1).input(shown, 1);
    expect(field.stored).toBe(stored);
    expect(stored).toBe(`!${raw}`);
    expect(field.replace('!', '').stored).toBe(raw);
  });

  it('leaves what a tool left alone when it rewrites several places at once', () => {
    const field = new Field('Teh cake YEAR=1976 and\r\nteh\ntea');
    const now = 'The cake and\nthe\ntea';
    field.notes = Notes.typeNotes(field.notes, now, now.length);
    expect(field.stored).toBe('The cake YEAR=1976 and\r\nthe\ntea');
  });
});

describe('the year', () => {
  const SPELLED = [
    'Cake YEAR=1976',
    'Cake\nYEAR=1976',
    'Cake year:1976 today.\r\nA 🌳  ',
    'Cake <a href="https://example.org">year:1976</a> today.',
    'Cake year:<i>1976</i> today',
    'Y<b>EAR</b>=1976 today',
    'A YEAR=&#49;976 b',
    '<p>YEAR=1976</p><p>Pie</p>',
    'YEAR=1976\r\nCake',
    '\n YEAR=1976 \n',
    'Cake YEAR=1976 YEAR=1980 Tea',
    'YEAR=1976',
  ];

  it.each(SPELLED)('replaces four digits and nothing else: %j', (raw) => {
    const changed = raw.replace('&#49;976', '1976').replace('1976', '1999');
    expect(new Field(raw).since('1999').stored).toBe(changed);
    expect(new Field(raw).since('1999').since('1976').stored).toBe(raw);
  });

  it.each(SPELLED)('comes back as it was, however long it was gone: %j', (raw) => {
    const field = new Field(raw).since(null);
    expect(field.leave().since('1976').stored).toBe(raw);
    const other = new Field(raw).since(null).type('Buy ', 0).since('1976');
    expect(other.replace('Buy ', '').stored).toBe(raw);
    // Another year comes to the same place.
    if (!raw.includes('1980')) {
      expect(new Field(raw).since(null).since('1999').stored).toBe(
        raw.replace('&#49;976', '1976').replace('1976', '1999'),
      );
    }
  });

  it.each([
    ['Born YEAR=1976 in Bath', 'Born in Bath'],
    ['Cake\r\nYEAR=1976', 'Cake'],
    ['YEAR=1976\nCake', 'Cake'],
    ['Cake\n  year:1976 \nPie', 'Cake\nPie'],
    ['Cake\nYEAR=1976 today', 'Cake\ntoday'],
    ['\n\nCake YEAR=1976', '\n\nCake'],
    ['Cake<br>YEAR=1976<br>Pie', 'Cake<br>Pie'],
    ['Cake YEAR=<i>1976</i> year:1980', 'Cake<i></i> year:1980'],
    ['<div>Cake</div><div>YEAR=1976</div> year:1980', '<div>Cake</div><div></div> year:1980'],
    ['Cake<br class="new">YEAR=1976 b', 'Cake<br class="new">b'],
    [
      '<a title="A > B YEAR=1978" href="#">Tickets</a> YEAR=1976',
      '<a title="A > B YEAR=1978" href="#">Tickets</a>',
    ],
    ["<p title='it > YEAR=1978'>A</p><p>YEAR=1976</p>", "<p title='it > YEAR=1978'>A</p><p></p>"],
    ['Cake <a href="#">YEAR=1976</a>', 'Cake <a href="#"></a>'],
    ['A YEAR=1976 &#89;EAR=1980', 'A &#89;EAR=1980'],
  ])('is taken out with what parted it, and nothing else: %j', (raw, stored) => {
    expect(new Field(raw).since(null).stored).toBe(stored);
  });

  it('gains a line where there was none, and loses it again', () => {
    for (const [raw, stored] of [
      ['', 'YEAR=1976'],
      ['Cake', 'Cake\nYEAR=1976'],
      ['A\r\nB', 'A\r\nB\r\nYEAR=1976'],
    ]) {
      expect(new Field(raw).since('1976').stored).toBe(stored);
      expect(new Field(raw).since('1976').since(null).stored).toBe(raw);
    }
  });

  it('shows the next one once the first is out, and the first again where its year is typed', () => {
    const field = new Field('Cake YEAR=1976 year:1980').since(null);
    expect(Notes.yearOf(field.notes)).toBe('1980');
    expect(field.since('1976').stored).toBe('Cake YEAR=1976 year:1980');
  });

  it.each([
    ['', null],
    ['1976', '1976'],
    [' 1976 ', '1976'],
    ['2026', '2026'],
    ['١٩٨٥', '1985'],
    ['１９８５', '1985'],
    // One the notes held, though nothing counts from it yet.
    ['2089', '2089'],
    ['2027', undefined],
    ['0976', undefined],
    ['197', undefined],
    ['19876', undefined],
    ['19801976', undefined],
    ['x', undefined],
    [' ', undefined],
  ])('reads what is typed as a year, no year, or neither: %j', (typed, year) => {
    expect(Notes.typedYear(Notes.openNotes('YEAR=2089'), typed, 2026)).toBe(year);
  });
});

/**
 * The same edits on a list of single characters, each with what it hides, worked out without the
 * code under test: where a character stands decides what an edit does, and nothing else.
 */
describe('thousands of visits', () => {
  const PIECES = [
    'Cake',
    'Tea',
    ' ',
    ' ',
    '\n',
    '\r\n',
    '<br>',
    '<br class="new">',
    '<p id="a">',
    '</p>',
    '<b>',
    '</b>',
    '<a title="A > B YEAR=1978" href="https://example.org/?year=2020">',
    '</a>',
    '&nbsp;',
    '&amp;',
    '🌳',
    'YEAR=1976',
    ' year:1980',
    '\nYEAR=2001\n',
    ' YEAR=<i>1965</i>',
    '.',
  ];

  /** One character of the raw notes; a marker stands as one, between two of them. */
  type Cell = string | { marker: number };

  /** The same numbers every run, from a seed. */
  const dice = (seed: number) => (count: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * count);
  };
  const someNotes = (next: (count: number) => number) =>
    Array.from({ length: next(10) + 1 }, () => PIECES[next(PIECES.length)]).join('');

  it('lead an undo of every step back to the same bytes, the year changed or not', () => {
    const next = dice(23);
    for (let round = 0; round < 2000; round++) {
      const field = new Field(someNotes(next));
      const steps = [{ shown: field.shown, stored: field.stored }];
      for (let step = 0; step < 6; step++) {
        const from = next(field.shown.length + 1);
        const to = Math.min(field.shown.length, from + next(9));
        field.type(['x', '\n', '', 'Tea '][next(4)], from, to);
        steps.push({ shown: field.shown, stored: field.stored });
      }
      const year = Notes.yearOf(field.notes);
      const changed = year !== undefined && next(2) === 0;
      if (changed) field.notes = Notes.setYear(Notes.setYear(field.notes, null), year);
      for (const { shown, stored } of steps.reverse()) {
        field.input(shown, next(shown.length + 1));
        expect(field.stored).toBe(stored);
      }
      expect(field.stored).toBe(field.raw);
    }
  });

  it('store what a list of characters would', () => {
    const next = dice(11);
    let exact = 0;
    let moved = 0;
    let broken = 0;
    for (let round = 0; round < 5000; round++) {
      const raw = someNotes(next);
      const field = new Field(raw);
      expect(field.stored).toBe(raw);

      const { pieces, markers } = splitNotes(raw);
      const found = pieces.filter((piece) => typeof piece !== 'string');
      const years: Array<string | null> = markers.map(digitsOf);
      const eol = raw.includes('\r\n') ? '\r\n' : '\n';
      let cells: Cell[] = [];
      let index = 0;
      for (const piece of pieces) {
        if (typeof piece === 'string') cells.push(...(piece.match(/\r\n|[^]/g) ?? []));
        else cells.push({ marker: index++ });
      }

      for (let step = next(6); step >= 0; step--) {
        const shown = field.shown;
        if (markers.length > 0 && next(4) === 0) {
          const first = cells.find((cell) => typeof cell !== 'string' && years[cell.marker]);
          const at = first && typeof first !== 'string' ? first.marker : -1;
          if (at < 0) break;
          years[at] = next(3) === 0 ? null : String(1900 + next(60));
          field.since(years[at]);
          continue;
        }
        const from = next(shown.length + 1);
        const to = next(2) ? from : Math.min(shown.length, from + next(4));
        const put = ['x', ' ', '\n', 'Buy ', '', '!'][next(6)];
        if (put === '' && from === to) continue;
        // What is typed again over itself stays what it was, which a list of its own cannot know.
        if (put !== '' && shown.slice(from, to).includes(put[0])) continue;
        field.type(put, from, to);

        // The place of the character after the edit's start, a marker before it skipped where what
        // parts it from the words is on the far side.
        let place = 0;
        for (let units = 0; units < from; place++) {
          if (typeof cells[place] === 'string') units++;
        }
        const start = place;
        while (typeof cells[place] === 'object') {
          const { lead, trail, first } = found[(cells[place] as { marker: number }).marker];
          if (lead || (!trail && !first)) break;
          place++;
        }
        const after: Cell[] = [];
        let drop = to - from;
        for (const cell of cells.slice(start)) {
          if (typeof cell === 'string' && drop > 0) drop--;
          else after.push(cell);
        }
        after.splice(
          place - start,
          0,
          ...put.split('').map((unit) => (unit === '\n' ? eol : unit)),
        );
        cells = [...cells.slice(0, start), ...after];
      }

      const live = (cell: Cell) => typeof cell === 'string' || years[cell.marker] !== null;
      let expected = '';
      cells.forEach((cell, at) => {
        if (typeof cell === 'string') {
          expected += cell;
          return;
        }
        const { raw: text, tags, lead, trail, first, last, digits } = found[cell.marker];
        const year = years[cell.marker];
        if (year === null) {
          expected += tags;
          return;
        }
        const written =
          year === digitsOf(markers[cell.marker])
            ? text
            : digits.reduceRight(
                (now, [from, to], unit) => now.slice(0, from) + year[unit] + now.slice(to),
                text,
              );
        expected +=
          (expected || first ? lead : '') +
          written +
          (last || cells.slice(at + 1).some(live) ? trail : '');
      });
      const names = cells
        .filter((cell): cell is { marker: number } => typeof cell !== 'string' && live(cell))
        .map(({ marker }) => markers[marker].slice(0, -4) + years[marker]);
      const { stored } = field;
      // An edit of a tag can bring its text out, or a marker with it, which is one typed.
      const words = cells.filter((cell) => typeof cell === 'string').join('');
      if (splitNotes(words).markers.length > splitNotes(splitNotes(raw).body).markers.length) {
        broken++;
        continue;
      }
      expect(splitNotes(stored).markers).toEqual(names);
      if (splitNotes(expected).markers.join() === names.join()) {
        expect(stored, JSON.stringify(raw)).toBe(expected);
        exact++;
      } else {
        // No place to stand where it was: every word is still there, in order.
        const bare = (text: string) => text.replace(/\s|&nbsp;|<\/?i>/g, '');
        expect(bare(splitNotes(stored).body), JSON.stringify([raw, stored])).toBe(bare(words));
        moved++;
      }
    }
    expect(exact).toBeGreaterThan(3500);
    expect(moved).toBeGreaterThan(50);
    expect(broken).toBeLessThan(500);
  });
});
