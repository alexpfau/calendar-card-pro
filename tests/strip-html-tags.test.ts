/**
 * `stripHtmlTags` — what it removes from a description and what it must leave alone
 * (#576, #581).
 *
 * 🚨 **This file does not trust the test environment, and the reason is the whole point of
 * the bug.** `stripHtmlTags` removes markup with a scanner (`removeMarkup`) and then decodes
 * character references by writing the result into a detached `<textarea>`. In a real browser
 * those are two different jobs: `textarea` content is RCDATA, so the round-trip decodes
 * entities and treats `<p>x</p>` as literal text. happy-dom parses the same assignment as
 * HTML and strips the tags itself — so under vitest the second half quietly does the first
 * half's work, and **bypassing the scanner outright leaves every other test file green**. A
 * test written the obvious way here pins happy-dom, not the card.
 *
 * Both halves were measured rather than read off the spec, in headless Chromium
 * (`chrome-headless-shell` 1234), by writing each input straight into a `textarea` with
 * nothing in front of it:
 *
 * | written into `textarea.innerHTML`    | `.value` in Chromium               |
 * | ------------------------------------ | ---------------------------------- |
 * | `<p>Paragraph</p>`                   | `<p>Paragraph</p>` — tags survive  |
 * | `Before <!-- a comment --> After`    | unchanged — comments survive       |
 * | `Geboren&nbsp;YEAR=1996`             | `Geboren YEAR=1996` — entity decodes |
 *
 * So `renderedInBrowser` below runs the real `stripHtmlTags` against a `textarea` that
 * behaves the way Chromium's does, and that is the oracle for every case the issue names.
 * The `stripHtmlTags` in the environment vitest actually provides is exercised separately
 * at the bottom, and labeled with what it can and cannot see.
 *
 * Re-measured for #581 in Chrome 151: all three rows above read back identically, as do
 * `5 &lt; 10 and 20 &gt; 3` and `&lt;b&gt;`. The oracle has not moved under it.
 */

import { afterEach, describe, expect, it, vi } from 'vitest';

import * as FormatUtils from '../src/utils/format';

const nativeCreateElement = document.createElement.bind(document);

/**
 * Decode character references the way a browser's `<textarea>` does, and nothing else.
 *
 * Escaping `<` and `>` before handing the string over is what turns happy-dom's HTML parse
 * into an RCDATA one: the parser never sees a delimiter that could open anything, every
 * `&…;` still decodes, and the escaped pair decodes straight back. `&lt;b&gt;` in the input
 * is untouched by the escape and still arrives as `<b>`, which is the behavior that would
 * break if this were done with a blunter substitution.
 *
 * Escaping `>` as well as `<` is not belt-and-braces. happy-dom's textarea mangles a `-->`
 * that reaches it — `Before <!-- a comment --> After` reads back with the first half
 * repeated — so a model that escaped only `<` would report a duplicated string for exactly
 * the comment case this file exists to pin.
 */
function rcdataDecode(html: string): string {
  const textarea = nativeCreateElement('textarea') as HTMLTextAreaElement;
  textarea.innerHTML = html.replace(/</g, '&lt;').replace(/>/g, '&gt;');

  return textarea.value;
}

/** A `<textarea>` stand-in exposing only the two members `stripHtmlTags` touches. */
class RcdataTextarea {
  private decoded = '';

  set innerHTML(html: string) {
    this.decoded = rcdataDecode(html);
  }

  get value(): string {
    return this.decoded;
  }
}

/** A `<textarea>` stand-in that decodes nothing, so a timing measures the card's own work. */
class PassThroughTextarea {
  value = '';

  set innerHTML(html: string) {
    this.value = html;
  }
}

/** Run the real `stripHtmlTags` with every `<textarea>` it creates answered by `standIn`. */
function stripWith(standIn: () => object, text: string): string {
  const spy = vi
    .spyOn(document, 'createElement')
    .mockImplementation(((tag: string) =>
      tag === 'textarea'
        ? (standIn() as unknown as HTMLElement)
        : nativeCreateElement(tag)) as typeof document.createElement);

  try {
    return FormatUtils.stripHtmlTags(text);
  } finally {
    spy.mockRestore();
  }
}

/** Run the real `stripHtmlTags` with the DOM answering as a browser would. */
function renderedInBrowser(text: string): string {
  return stripWith(() => new RcdataTextarea(), text);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the browser model this file is built on', () => {
  // Each of these is one row of the Chromium table in the header. They are guards on the
  // oracle rather than tests of the card: if the model stops being RCDATA, every
  // expectation below it is measuring something else and should fail loudly here first.
  it('leaves markup alone, the way RCDATA does', () => {
    expect(rcdataDecode('<p>Paragraph</p>')).toBe('<p>Paragraph</p>');
    expect(rcdataDecode('Before <!-- a comment --> After')).toBe('Before <!-- a comment --> After');
  });

  it('still decodes character references', () => {
    expect(rcdataDecode('Geboren&nbsp;YEAR=1996')).toBe('Geboren\u00a0YEAR=1996');
    expect(rcdataDecode('5 &lt; 10 and 20 &gt; 3')).toBe('5 < 10 and 20 > 3');
  });

  it('differs from the textarea vitest would otherwise hand the card', () => {
    // The masking itself, pinned. A plain happy-dom textarea parses what a browser keeps,
    // which is why the scanner looks dead under vitest and is load-bearing in production.
    // Should happy-dom ever become spec-correct here this fails, and the stub above can be
    // retired rather than repaired.
    const parsed = nativeCreateElement('textarea') as HTMLTextAreaElement;
    parsed.innerHTML = '<p>Paragraph</p>';

    expect(parsed.value).not.toBe('<p>Paragraph</p>');
  });
});

describe('prose that pairs a < with a later >', () => {
  // The defect. Every one of these rendered with the middle eaten before the fix — the
  // first is the row the maintainer reproduced on a live Home Assistant, where
  // `alert if temp < 5 and pressure > 3 END` drew as `alert if temp 3 END`.
  //
  // The last five are not from #576. They are here because #581 re-widened what a `<` may
  // swallow, and a widening needs its own guard rails: each was measured in the same
  // Chromium run and each survives because the character after the `<` opens nothing.
  it.each([
    ['alert if temp < 5 and pressure > 3 END'],
    ['5 < 10 and 20 > 3'],
    ['a < b and c > d'],
    ['step 1 <-> step 2'],
    ['x <10 and y> z'],
    ['x <= 5 and y => 6'],
    ['I <3 you and >:) me'],
    ['Price <$5> today'],
    ['a <> b'],
    ['A < /p> B'],
  ])('survives intact: %s', (text) => {
    expect(renderedInBrowser(text)).toBe(text);
  });

  it('flattens prose that genuinely looks like a tag, as a browser would', () => {
    // Stated so nobody reads it as an oversight: `<b ` opens a tag by the tokenizer's own
    // rule, so this is the residue of #576 that option 2 knowingly keeps. Keeping the prose
    // would mean second-guessing the tokenizer, which a browser does not do either.
    expect(renderedInBrowser('if a<b and c>d')).toBe('if ad');
  });

  it('leaves an unterminated tag alone, because a browser does', () => {
    expect(renderedInBrowser('Before <b bold After')).toBe('Before <b bold After');
  });
});

describe('markup the tokenizer only recognizes as a mistake (#581)', () => {
  // 🚨 **`a </ b > c` moved here from the list above, deliberately.** #579 pinned it as
  // prose, and #581 measured it as the one row where that reading and the browser's
  // disagree. Four things decided it, and none of them is "the tokenizer is the spec":
  //
  //   1. It is not a #576 reproduction. #576 reported `5 < 10 and 20 > 3`,
  //      `a < b and c > d`, `alert if temp < 5 and pressure > 3` and `step 1 <-> step 2`
  //      — comparisons and arrows, not one of which contains a `/`.
  //   2. #579's own description filed it as a *knowing divergence* — "`</` followed by a
  //      space is now kept where a browser would treat it as a bogus comment" — and this
  //      file then listed it under a banner that reads as a #576 requirement it never was.
  //   3. Released v4.0.0 removed it, and so does Chromium. Keeping it was a silent
  //      regression against a shipped version, in the direction of leaving raw markup on
  //      someone's card.
  //   4. `</` is not an idiom. Every other row above is something a person types on
  //      purpose — `< 5`, `<->`, `<10`, `<=`, `<3`. A `</` followed by a word and a `>` is
  //      only ever mangled markup. The single genuine exception is the broken-heart
  //      emoticon, pinned below with what it costs.
  //
  // Every expected value here was measured in headless Chromium against
  // `div.innerHTML = input; div.textContent`, and every one of them matches what released
  // v4.0.0 rendered.
  it.each([
    ['an empty comment', 'Before <!--> After', 'Before  After'],
    ['CDATA in HTML content', 'Before <![CDATA[ x ]]> After', 'Before  After'],
    ['a doubled slash', 'A <//p> B', 'A  B'],
    ['an end tag opening on a space', 'a </ b > c', 'a  c'],
    ['an end tag with no name at all', 'x </> y', 'x  y'],
    ['an end tag opening on a digit', 'x </3 y> z', 'x  z'],
    ['an end tag opening on a non-ASCII letter', 'A </\u00e9lan> B', 'A  B'],
    ['a declaration that is not a doctype', 'x <! y > z', 'x  z'],
    ['a declaration opening on a digit', 'temp <!5 and pressure> 3', 'temp  3'],
    ['a bare question mark', 'a <?> b', 'a  b'],
  ])('%s', (_name, input, expected) => {
    expect(renderedInBrowser(input)).toBe(expected);
  });

  it('reads two empty comments as two, not as everything between them', () => {
    // The same hazard as `strips two comments as two`, one tokenizer state earlier.
    // `<!-->` and `<!--->` close a comment abruptly and are complete on their own, so the
    // comment branch has to try the short form first; a branch that only knows `-->` reads
    // the pair as one comment and eats the `b`, which is what #579 shipped.
    expect(renderedInBrowser('a <!--> b <!--> c')).toBe('a  b  c');
    expect(renderedInBrowser('a <!---> b')).toBe('a  b');
    expect(renderedInBrowser('a <!--> x --> b')).toBe('a  x --> b');
  });

  it('leaves markup that never closes, which a browser discards', () => {
    // The deliberate half of the trade. A browser throws away everything from the `<` to
    // the end of the input; this keeps it, because a `<` that swallowed the whole rest of
    // a description would be far worse than a stray `<!` on screen.
    expect(renderedInBrowser('Before <!-- never closed')).toBe('Before <!-- never closed');
    expect(renderedInBrowser('Before <! never closed')).toBe('Before <! never closed');
    expect(renderedInBrowser('a </3 b')).toBe('a </3 b');
  });

  it('flattens a broken heart that has a > after it, which is what this costs', () => {
    // The one place a real person's prose loses out, named rather than buried: `</3` opens
    // a bogus comment and runs to the next `>`. Chromium does exactly this, and so did
    // released v4.0.0 — so it is not a regression, it is the price of not having one. The
    // upright `<3` is untouched, because `3` opens nothing.
    expect(renderedInBrowser('feeling </3 and >:( today')).toBe('feeling :( today');
  });
});

describe('markup, which must strip exactly as it did before #576', () => {
  // Every value here was measured on the released behavior first, in the same headless
  // Chromium, so this table is a *no-change* assertion: the fix narrows what counts as a
  // tag and must not narrow what gets removed.
  it.each([
    ['paragraph', '<p>Paragraph</p>', 'Paragraph'],
    [
      'inline emphasis',
      'Before <b>bold</b> and <i>italic</i> After',
      'Before bold and italic After',
    ],
    ['anchor with attributes', 'See <a href="https://example.com">link</a> now', 'See link now'],
    ['line break', 'Line one<br>Line two', 'Line oneLine two'],
    ['comment', 'Before <!-- a comment --> After', 'Before  After'],
    ['doctype and document', '<!DOCTYPE html><html><body>Hi</body></html>', 'Hi'],
    ['processing instruction', '<?xml version="1.0"?>Body', 'Body'],
    // Upper case is not decoration: Word and Outlook emit `<P CLASS=MsoNormal>` and `<BR>`,
    // and every other markup row in this file happens to be lower case. Narrowing the start
    // tag branch to `[a-z]` left the whole suite green until this row existed.
    ['a Word-flavored upper-case tag', '<P CLASS=MsoNormal>Body</P>', 'Body'],
    ['an upper-case line break', 'Line one<BR>Line two', 'Line oneLine two'],
  ])('%s', (_name, input, expected) => {
    expect(renderedInBrowser(input)).toBe(expected);
  });

  it('keeps the text inside <style> and <script>, which is deliberate', () => {
    // Surprising enough that a future reader will file it as a bug, so it is pinned rather
    // than left to be discovered: the card removes *tags*, and a tag is all `<style>` is.
    // Nothing here parses, so there is no element to ask for its content, and dropping the
    // text would need the "parse properly" option #576 weighed and did not take.
    expect(renderedInBrowser('<style>p{color:red}</style>Body')).toBe('p{color:red}Body');
    expect(renderedInBrowser('<script>alert(1)</script>Body')).toBe('alert(1)Body');
  });

  it('decodes character references after stripping', () => {
    expect(renderedInBrowser('Geboren&nbsp;YEAR=1996')).toBe('Geboren\u00a0YEAR=1996');
    expect(renderedInBrowser('5 &lt; 10 and 20 &gt; 3')).toBe('5 < 10 and 20 > 3');
  });

  it.each([
    ['https://example.org/r?id=2&copy=1&region=west&lt=3'],
    ['AT&T, B&B; Q&A & more &'],
    ['5 &lt 10, &#8217 and &#x2019'],
  ])('reads %s as it is written: a reference has its semicolon', (text) => {
    expect(renderedInBrowser(text)).toBe(text);
  });

  it('decodes a reference beside an ampersand that begins none', () => {
    expect(renderedInBrowser('R&D &amp; Q&copy &#8217;&#x2019;&copy;')).toBe(
      'R&D & Q&copy \u2019\u2019\u00a9',
    );
    // Written as text, a reference is text.
    expect(renderedInBrowser('?id=2&amp;copy=1 &amp;amp;')).toBe('?id=2&copy=1 &amp;');
  });

  it('strips a comment whole even when one sits inside it', () => {
    // The one place the fix deliberately reads better than the code it replaced. The old
    // regex stopped at the first `>` and left `Before  b --> After` on the card; a browser
    // reads the whole thing as one comment, and now so does this.
    expect(renderedInBrowser('Before <!-- a > b --> After')).toBe('Before  After');
  });

  it('strips two comments as two, not as everything between them', () => {
    // The comment branch has to stop at the first `-->`. A greedy one passes every other
    // assertion in this file and eats the prose between any two comments, which is the
    // shape Google Calendar produces when a description is edited twice.
    expect(renderedInBrowser('A <!-- one --> B <!-- two --> C')).toBe('A  B  C');
  });
});

describe('the output is plain text, not markup', () => {
  // 🚨 **`stripHtmlTags` is not a sanitizer, and these rows pin why it does not need to
  // be.** CodeQL's js/incomplete-multi-character-sanitization flagged `HTML_MARKUP`, the
  // pattern `removeMarkup` replaced, because one pass can leave a `<script` or a `<!--`
  // behind. That is as true of the scanner, and it is harmless: the decode step turns
  // `&lt;script&gt;` straight back into `<script>` on purpose, so nothing in front of it
  // could make the result safe to parse as HTML. Nothing parses it: the card draws it only
  // through Lit bindings, as text, which `list-dom.test.ts` pins in "renders a description as
  // text, never as markup", and in an `href` attribute only as an `http` or `https` address,
  // which `links.test.ts` pins for `safeHref`.
  //
  // The `<script>` and `<b>` rows are also what stop the obvious "fix". Scanning until
  // nothing changes would satisfy the query and fails both — it turns `a <<b>b> c` into
  // `a  c` where a browser shows `a <b> c`. The comment row survives that loop and is here
  // for fidelity alone. Every expected value was measured in Chromium 154 against
  // `div.innerHTML = input; div.textContent`, and the single pass agrees with all of them.
  it('decodes escaped markup back into characters, by design', () => {
    expect(renderedInBrowser('&lt;script&gt;alert(1)&lt;/script&gt;')).toBe(
      '<script>alert(1)</script>',
    );
  });

  it.each([
    ['a script tag split around another', 'a <<script>script> b', 'a <script> b'],
    ['a comment opener split around a comment', 'a <<!-- x -->!-- b', 'a <!-- b'],
    ['a tag split around another', 'a <<b>b> c', 'a <b> c'],
  ])('leaves what a browser leaves for %s', (_name, input, expected) => {
    expect(renderedInBrowser(input)).toBe(expected);
  });
});

/**
 * The pattern `removeMarkup` replaced, verbatim, kept as its oracle.
 *
 * It was replaced because it took quadratic time on markup that never closes; it is also,
 * by definition, what every description was flattened to until then, so the scanner has to
 * agree with it on every input rather than on the rows above. Applied through `matchAll`
 * rather than `replace` so the oracle does not repeat the call CodeQL flagged in `src/`. For
 * a global pattern that never matches an empty string, the two are the same operation.
 */
const RELEASED_MARKUP = /<!--(?:-?>|[\s\S]*?-->)|<[a-zA-Z][^>]*>|<\/[^>]*>|<[!?][^>]*>/g;

/** What the released pattern made of `text`. */
function released(text: string): string {
  let kept = '';
  let copied = 0;
  for (const match of text.matchAll(RELEASED_MARKUP)) {
    const at = match.index ?? 0;
    kept += text.slice(copied, at);
    copied = at + match[0].length;
  }
  return kept + text.slice(copied);
}

/** The inputs among `inputs` where the scanner and the released pattern disagree. */
function disagreements(inputs: Iterable<string>): {
  inputs: number;
  changed: number;
  differ: string[];
} {
  const differ: string[] = [];
  let count = 0;
  let changed = 0;
  for (const input of inputs) {
    count++;
    const expected = released(input);
    if (expected !== input) changed++;
    if (FormatUtils.removeMarkup(input) !== expected && differ.length < 5) differ.push(input);
  }
  return { inputs: count, changed, differ };
}

/** mulberry32, so the random corpus is the same on every run and a failure reproduces. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

describe('removes exactly what the released pattern removed', () => {
  // The rows above cannot show this. A scanner that tries the tag branches before the
  // comment, drops the `<!--->` short form, or resumes one character after a comment instead
  // of after it passes every one of them, because each needs nine or ten characters arranged
  // just so. These corpora are built to reach those arrangements, and each states its size
  // and how much of it the pattern changes before it states that the two agree — a corpus
  // that changed nothing would agree with anything.
  it('agrees on every UTF-16 code unit, wherever the scanner reads one', () => {
    // A character class that is right on `a`, `Z` and `1` passes any hand-picked alphabet
    // and can still be wrong on `[`, a backtick or `é`; all 65,536 code units cannot.
    const templates = ['<C>', '<C', '<!-C>', '<!--C>-->', '<!--C->-->', '<!--C-->'];
    const inputs = function* () {
      for (let unit = 0; unit <= 0xffff; unit++) {
        const char = String.fromCharCode(unit);
        for (const template of templates) yield template.split('C').join(char);
      }
    };

    const result = disagreements(inputs());

    expect(result.inputs).toBe(65_536 * templates.length);
    expect(result.changed).toBe(262_199);
    expect(result.differ).toEqual([]);
  });

  it('agrees on every arrangement of up to four markup fragments', () => {
    const fragments = ['<', '>', '!', '?', '/', '-', 'a', 'Z', ' ', '<!--', '-->', '<a'];
    const inputs = function* (prefix: string, depth: number): Generator<string> {
      yield prefix;
      if (depth === 0) return;
      for (const fragment of fragments) yield* inputs(prefix + fragment, depth - 1);
    };

    const result = disagreements(inputs('', 4));

    expect(result.inputs).toBe(1 + 12 + 12 ** 2 + 12 ** 3 + 12 ** 4);
    expect(result.changed).toBe(3_178);
    expect(result.differ).toEqual([]);
  });

  it('agrees on long random text dense with markup', () => {
    const fragments = [
      ...['<', '<', '<', '>', '>', '!', '?', '/', '-', '-', 'a', 'Z', ' ', '\n', '\u00e9'],
      ...['<!--', '<!--', '-->', '-->', '<!-->', '<!--->', '</', '<!', '<?', '<a', '<a href="'],
    ];
    const random = seededRandom(576);
    const inputs = function* () {
      for (let sample = 0; sample < 2_000; sample++) {
        let text = '';
        const length = Math.floor(random() * 400);
        while (text.length < length) text += fragments[Math.floor(random() * fragments.length)];
        yield text;
      }
    };

    const result = disagreements(inputs());

    expect(result.inputs).toBe(2_000);
    expect(result.changed).toBe(1_935);
    expect(result.differ).toEqual([]);
  });
});

describe('markup that never closes', () => {
  // The released pattern took quadratic time here: at every `<` that opens something,
  // `[^>]*` read to the end of the text looking for a `>` that was not there, and the next
  // attempt began one character later. 120 KB of `<a ` took 1.8 s and 240 KB 7.2 s, on every
  // render of every row showing the description, from text anyone who can write to a
  // calendar controls.
  //
  // Each shape runs at 128 KiB, where the released pattern already takes seconds, and then at
  // 1 MiB, where a scanner that searches for a closer without first knowing one exists takes
  // seconds as well. That scanner's output is identical, so only this test can see it. The
  // real one takes a few milliseconds at either size, which is why the bound can be this
  // loose. It runs through `stripHtmlTags` with a textarea that decodes nothing, so the time
  // measured is the card's own and not happy-dom's parser.
  it.each([
    ['start tags', '<a '],
    ['unclosed attribute values', '<a href="'],
    ['comment openers', '<!--'],
    ['end tag openers', '</'],
    ['declaration openers', '<!'],
    ['processing instruction openers', '<?'],
    ['all of them, interleaved', '<a <a href="<!--</<!<?'],
  ])('reads a run of %s in linear time', (_name, unit) => {
    for (const size of [128 * 1024, 1024 * 1024]) {
      const text = unit.repeat(Math.ceil(size / unit.length));
      const started = performance.now();
      const stripped = stripWith(() => new PassThroughTextarea(), text);
      const elapsed = performance.now() - started;

      // Nothing closes, so nothing is removed: the run was read, not skipped.
      expect(stripped.length).toBe(text.trim().length);
      expect(elapsed).toBeLessThan(250);
    }
  });
});

describe('under the DOM vitest actually provides', () => {
  // 🚨 These pass with the scanner bypassed, and are kept anyway rather than mistaken for
  // coverage. happy-dom's textarea parses the markup, so it removes tags the scanner would
  // have removed and the two are indistinguishable here — which is precisely the trap #576
  // warned about. What they are good for is stating the card's contract in the environment
  // everything else in the suite runs in, so a change that broke it *both* ways is caught.
  it.each([['5 < 10 and 20 > 3'], ['a < b and c > d'], ['alert if temp < 5 and pressure > 3 END']])(
    'keeps comparison prose: %s',
    (text) => {
      expect(FormatUtils.stripHtmlTags(text)).toBe(text);
    },
  );

  it('cannot see the rows the fix repairs', () => {
    // happy-dom is not merely lenient here, it is stricter than any browser: it treats
    // `<-`, `<1`, `<=` and an unfinished `<b` as markup, where the tokenizer's rule makes
    // all four ordinary text and Chromium leaves all four alone. So these read correctly on
    // a real card and still read wrong under vitest, and only the RCDATA oracle above can
    // say so. Asserted as a difference rather than a value: if happy-dom is ever fixed,
    // this fails and the rows simply move up into the list above.
    for (const text of [
      'step 1 <-> step 2',
      'x <10 and y> z',
      'x <= 5 and y => 6',
      'Before <b bold After',
    ]) {
      expect(FormatUtils.stripHtmlTags(text)).not.toBe(text);
      expect(renderedInBrowser(text)).toBe(text);
    }
  });

  it.each([
    ['Before <b>bold</b> and <i>italic</i> After', 'Before bold and italic After'],
    ['<p>Paragraph</p>', 'Paragraph'],
  ])('still flattens %s', (input, expected) => {
    expect(FormatUtils.stripHtmlTags(input)).toBe(expected);
  });

  it('is unchanged for the empty and whitespace cases', () => {
    expect(FormatUtils.stripHtmlTags('')).toBe('');
    expect(FormatUtils.stripHtmlTags('   <p>  padded  </p>   ')).toBe('padded');
  });
});
