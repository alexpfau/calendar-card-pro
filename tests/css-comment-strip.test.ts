import { describe, expect, it } from 'vitest';

import { stripComments } from '../rollup.config.mjs';
import { cardStyles } from '../src/rendering/styles';

/**
 * The build strips comments out of `css` tagged templates, because their contents are a
 * string literal that no minifier touches — roughly 290 KB raw off the eagerly-loaded card,
 * which is around two-thirds of the stylesheet.
 *
 * 🚨 **Those figures are deliberately approximate. Do not replace them with an exact byte
 * count.** The same author, in the same session, has written an exact one three times and
 * had to correct it three times — but the three failed in two different ways, and the
 * difference is the whole lesson:
 *
 * - `31,579` at `42e5ab3` was **byte-exact on the day** (30,719 card + 860 editor, and that
 *   commit said so). It simply rotted: every later commit that added a CSS comment moved it,
 *   and nothing recomputes it, so by `4a3d880` it was ~13.6 KB low and still being quoted.
 * - `44,357` at `4a3d880` was **803 out when committed**, and drifted to ~322 out after.
 * - `44,255` was **383 out when committed**, because the commit correcting it kept adding
 *   comments after the reading was taken.
 *
 * So a figure here is wrong either immediately or eventually, and the second kind is the
 * more dangerous because it looks verified. Note also that `31,579` was card+editor while
 * the other two were card-only — comparing them directly is a unit error.
 *
 * The quantity moves with every comment anyone writes, so it is a reading and not a
 * constant. The method lives in `AGENTS.md`; the assertion below is a band for the same
 * reason. If you need the number, measure it — and take the reading last.
 *
 * That makes this function the one place in the build that edits CSS, and a bug in it
 * ships a broken stylesheet to every user with every gate still green: `stylesheet.test.ts`
 * reads `cardStyles.cssText` from *source*, so it cannot see this at all.
 *
 * These tests are about the one thing a regex gets wrong — comment markers inside strings.
 * The stylesheet really does set `content` (the weather row's middot separator), so this is
 * not hypothetical.
 */
describe('stripComments', () => {
  it('removes a comment block', () => {
    expect(stripComments('a{color:red}/* gone */b{color:blue}')).toBe('a{color:red} b{color:blue}');
  });

  it('leaves a space behind, so two tokens cannot fuse', () => {
    // `red/* x */solid` must not become `redsolid`.
    expect(stripComments('a{border:1px/* x */solid}')).toBe('a{border:1px solid}');
  });

  it.each([
    ["content: '/*'", "a{content:'/*'}"],
    ['content: "/*"', 'a{content:"/*"}'],
    ["content: '*/'", "a{content:'*/'}"],
    ['a comment marker in a url()', 'a{background:url("http://x/*y")}'],
  ])('does not treat %s as a comment', (_label, css) => {
    expect(stripComments(css)).toBe(css);
  });

  it('keeps the real middot the stylesheet ships', () => {
    const css = "span+span::before{content:'·';margin-inline:4px}";
    expect(stripComments(css)).toBe(css);
  });

  it('still strips a comment that follows a string containing a marker', () => {
    // The scanner must leave the string *and* resume comment handling after it.
    expect(stripComments("a{content:'/*'}/* real */b{}")).toBe("a{content:'/*'} b{}");
  });

  it('does not treat // as a comment, because CSS has no such thing', () => {
    const css = 'a{background:url(//cdn.example.com/x.png)}';
    expect(stripComments(css)).toBe(css);
  });

  it('handles an escaped quote inside a string', () => {
    const css = "a{content:'it\\'s'}/* x */";
    expect(stripComments(css)).toBe("a{content:'it\\'s'} ");
  });

  it('leaves an unterminated comment alone rather than eating the rest of the sheet', () => {
    // Silently deleting every rule after a typo is the worst available failure; a visibly
    // broken stylesheet is better than a quietly truncated one.
    const css = 'a{color:red}/* oops';
    expect(stripComments(css)).toBe(css);
  });

  it('collapses the blank lines removal leaves behind', () => {
    // The inserted space is dropped here only because a newline already separates the
    // two rules. Token fusion is still impossible: the space survives whenever it is the
    // only thing between two tokens on one line, which the `1px solid` case above pins.
    expect(stripComments('a{}\n\n/* x */\n\nb{}')).toBe('a{}\nb{}');
  });

  it('is idempotent', () => {
    const once = stripComments('a{color:red}/* x */\nb{color:blue}');
    expect(stripComments(once)).toBe(once);
  });

  // The figures in this file's header and in `AGENTS.md` are the reason anyone believes the
  // plugin is worth its complexity, and until this test existed nothing measured them. They
  // drifted to roughly double the truth — 29,259 raw against an actual 15,214, and 65% of
  // the sheet against an actual 46% — and disagreed with each other by five bytes, with
  // every gate green, because a number in a comment is not checked by anything.
  //
  // Bands rather than exact bytes: an exact pin would fail on every edit to a CSS comment,
  // which is precisely the thing `AGENTS.md` tells contributors to write freely. These are
  // wide enough to survive ordinary editing and far too tight to survive the 1.9x drift
  // that actually happened.
  //
  // Rebased in v4.0.0. The band was set around 15,214 and the stylesheet then grew until
  // `dev` sat at 17,887 — 113 bytes under the ceiling, so the next comment of any substance
  // was going to fail this whatever it said, and the documented figure was 19% light again.
  // Widening without re-measuring would have been the same mistake the test exists to catch,
  // so the header figures come from a real pair of builds, not from this number.
  //
  // Rebased again for the all-day badge, whose derivation needed explaining, and once more
  // after the light-dark() fault was written up in the stylesheet.
  //
  // 🚨 This block used to carry exact byte counts and every one of them had to be corrected,
  // so it now carries the method instead. The history is the argument, and the three failed
  // differently: 31,579 was byte-exact at `42e5ab3` and rotted afterwards, so it was still
  // being quoted once it was ~13.6 KB low; 44,357 was 803 out the day it was written; 44,255
  // was 383 out, because the commit correcting it went on adding comments after the reading.
  // One went stale later, two were stale on arrival, and the first kind is worse because it
  // reads as verified. The quantity is a reading of the tree at one instant, and this file is
  // one of the things that moves it.
  //
  // Measure it, do not quote it, and take the reading LAST — after every comment in the
  // commit is written. Two builds and a subtraction, per `AGENTS.md`. Corroborate by
  // stripping the source `cssText` through this same `stripComments`: the two should differ
  // by a handful of bytes, which is the "leave a space behind" rule and is what says the
  // method was sound rather than the number lucky. The editor's share is the stable half and
  // has held at 860 across every rebase, because `rendering/styles.ts` is where the reasoning
  // lives and the editor's stylesheet is barely commented.
  //
  // 🚨 The disabling edit must match `stripCssComments,` as a BARE IDENTIFIER in the plugins
  // array, indented, and NOT as a call. Attempting this measurement again reported a saving
  // of zero for exactly the reason recorded below, on the very first try. An arms-differ
  // check is the only thing that separates that from a real finding.
  //
  // Rebased once more when the badge's sizing was moved off the icon and onto its own font.
  // That fix carried two findings whose causes are invisible from the CSS and so had to be
  // written down beside it: the countdown's trailing-text clamp was silently swallowing the
  // badge and forcing display: -webkit-box on it, and .time-actual's default min-width: auto
  // made the pill's ellipsis unreachable in principle rather than merely rare. Both notes
  // record a measurement someone would otherwise have to repeat. The stylesheet was then
  // 56,221 chars of which 35,763 were comment, a share of 63.6% against 60.4% before.
  //
  // Rebased again for the badge's second position. Splitting one pill into a shared box plus
  // two sets of type decisions needed the shared/not-shared line written down, and the title
  // pill carries two constraints that are invisible from its own rule: why it is nested
  // inside .event-title rather than replacing it, and why its single-line clamp is not
  // title_max_lines. That reading was 59,026 chars of which 38,294 were comment, 64.9%.
  //
  // Rebased once more when the badge's vertical centering was measured properly. The old note
  // claimed the ink was centered to within a fifth of a pixel; a fourteen-size pixel sweep
  // showed a systematic +0.027em bias, reported from a live card. The replacement records the
  // measurement, the residual that baseline snapping leaves behind, and why the trim block
  // exists rather than a more precise padding value -- the last of which is the sort of thing
  // a later reader would otherwise delete as redundant with the fallback. That reading was
  // 62,891 chars of which 41,933 were comment, 66.7%.
  //
  // And once more for the title pill's line-box correction, whose cause -- an inline-block
  // with overflow: hidden taking its baseline from its bottom margin edge -- is a CSS rule
  // almost nobody knows and which nothing in the declarations hints at. That reading was the
  // last exact pair written into this file, and it went stale the same way as the ones in
  // the header: four commits touched `styles.ts` after it, three of them adding comment,
  // leaving it ~900 bytes and roughly four-tenths of a point out. The share is a little under
  // 68% today; the
  // band below is what actually holds it.
  //
  // The ceiling last moved for two things at once: the wrapped rung's follow-up, and the
  // end time's baseline reset.
  //
  // The reset is one declaration and about a fifth of the note, which is the ratio this
  // band exists to allow. `vertical-align: baseline` on an element whose rule already says
  // `display: inline` reads as redundant -- both are the initial value, and nothing in the
  // two declarations hints that either is overriding anything. What makes it necessary is a
  // rule two thousand lines away setting `inline-block` and `middle` together on every span
  // in the row, and the fact that taking the display back does not take the alignment back
  // with it. Without the note the obvious tidy-up is to delete the line, which silently
  // restores a 0.625px split through the middle of every clock reading in the view. The
  // measurement is in there too, because a sub-pixel defect that 74 of 74 rows showed and
  // no reviewer noticed is one that will be argued away again otherwise.
  //
  // The wrapped rung's follow-up is the ellipsis the blockified `.time-end` needs, plus the
  // correction of two paragraphs the rung had quietly falsified. All the expensive kind.
  // The ellipsis note records a measurement no declaration can carry -- line one ellipsizes
  // on its own because its text becomes an anonymous block inside a span that already
  // declares one, while line two sheared through a colon until it got `overflow` *and*
  // `text-overflow` of its own, `text-overflow` alone being measurably not enough because
  // the `hidden` that makes an ellipsis possible sits on `.time-actual` and does not
  // inherit. The corrected paragraphs are worse to leave wrong than to carry: one had
  // justified replacing the `time_max_lines` clamp with block+ellipsis on the grounds that
  // "no line count above one is reachable", which the rung made false, and the other told
  // the next reader that the ladder never blockifies `.time-end` -- the one element this
  // rung blockifies. A reader who believes either goes on to make a change the declarations
  // cannot argue with.
  //
  // The ceiling before that moved for the fit ladder's wrapped rung, and the note it carries
  // is almost entirely an explanation of why the rule is `display: block` and not a
  // `white-space` change. A reader reaching for the obvious fix finds three hazards none of
  // the declarations can mention: `overflow-wrap: break-word` is inherited from `.summary`,
  // so a naive wrap shatters digits into `10:0` / `0 -` rather than failing to fit; the
  // separator is its own token between two spaces, so a browser-decided break orphans the
  // dash at some widths and not others; and the rule works *because* `.time-end` is inline
  // by default, a fact the rule beside it warns about as a bug. Turning that element into a
  // block box strips the separator's leading space, which is the one thing that makes the
  // second line read `- 12:00` -- so the same behavior is a defect one rung up and the
  // mechanism here. There is nowhere but a comment to say that, and a later reader
  // "simplifying" it to `white-space: normal` would ship unreadable clock times.
  //
  // The ceiling before that moved for the grid time row's fit ladder, which replaced the
  // width rung described in the paragraph below. The notes are the expensive kind twice over.
  // `grid-time-fit.ts` carries its own reasoning as TypeScript comment and does not land
  // here at all; what lands here is the rung's note having to explain an absence -- why the
  // rung asks about height and says nothing about width, when width is exactly the axis
  // that broke -- plus the ellipsis rule's note being rewritten from a defense into a
  // backstop, which is a status no declaration can record. An ellipsis is also not neutral
  // inside a clock reading, and "10:00 - 1…" on an event ending at 12:00 reads as a
  // different meeting rather than as a truncated one; that is the fact the ladder is built
  // around and there is nowhere but a comment to put it.
  //
  // The ceiling before that moved for the grid time row's width rung and the ellipsis that
  // goes with
  // it. That rung is gone now -- the paragraph is kept because the ceiling it bought was
  // never given back, not because the rule is still there. Two notes, and neither fact was
  // readable from the declarations they sat on. `min-width:
  // 60px` cannot say that a grid block's two axes are independent -- height is duration times
  // hour_height, width is day width over the concurrent column count -- so a rung asked only
  // about height revealed a time row into blocks a third its width, where it was sliced
  // through a glyph rather than ellipsized. Nor can it say that 60 is measured rather than
  // chosen: it is the clock icon's 18px plus "10:00" plus the ellipsis, taken in Chromium at
  // the shipped 12px, and an earlier reading of the same number was out by a third because the
  // rig was appended outside the grid's ancestry and inherited a 16px font. The ellipsis rule's
  // note is the other kind -- it records why the three text-overflow: ellipsis declarations a
  // few rules above it are inert, which is the only thing standing between the new rule and a
  // later reader deleting it as a duplicate of them.
  //
  // The ceiling before that moved for the scrolling label reset widening to every label kind. The
  // rule is one declaration and its note is a paragraph, because what it records cannot be
  // read off `padding-bottom: 0`: a flex row centers BOXES, so the title's own bottom padding
  // sat its glyphs one pixel above a prose or emoji label's while both boxes measured
  // perfectly centered. Element geometry cannot see that defect at all -- only text ranges
  // can -- which is exactly why it survived a prior fix that exempted icons and pictures and
  // stopped there. The note also records why an unlabeled title deliberately keeps the
  // padding, which otherwise reads as an oversight in the selector.
  //
  // The ceiling before that moved for tinted's ring naming --badge-solid instead of currentColor.
  // Two rules wrote the identical declaration and painted different rings, because
  // currentColor resolves against each rule's own color -- a difference that is invisible in
  // the source and cost a live-card report to find. A comment is the only place that can say
  // so, since the declaration now looks arbitrary rather than corrective.
  //
  // The ceiling before that moved for tinted's ring going to full strength. The rule is three
  // declarations and its comment is most of a page, because the thing worth recording is not
  // what it draws but why the measured 40% was abandoned: the sweep that produced it varied
  // only chromatic accents, and weakening a color preserves its hue where weakening BLACK
  // does not, so 40% black reads as gray rather than as a softer black. That is a fact about
  // the sweep's blind spot, not about the CSS, and nothing in the declaration hints at it.
  //
  // The ceiling before that moved for the badge's color axis. `neutral` went from a class of its
  // own to a source that any of the four shapes can be drawn in, and the block that does it
  // is three declarations carrying about two kilobytes of comment -- because everything
  // deciding it is invisible from the CSS. Why the source is a published token and not
  // `currentColor` is the load-bearing one: three treatments would work either way and
  // `filled` would draw a pill filled with the color of its own letters, which no
  // declaration in the block hints at. That is the trade this plugin exists to make, so the
  // ceiling moves rather than the comment being cut.
  // 🚨 Both attempts at this measurement first reported a saving of ZERO, years apart in
  // spirit and minutes apart in fact, because the edit meant to disable the plugin did not
  // match: it is registered as a bare identifier in the plugins array, not as a call, so
  // every regex written for `stripCssComments()` silently no-ops. Identical arms are a void
  // measurement, not a finding — diff the two configs and refuse to read the delta unless
  // they actually differ.
  it('saves the number of bytes the documentation claims it does', () => {
    const body = cardStyles.cssText;
    expect(body.length).toBeGreaterThan(10_000);

    const saved = body.length - stripComments(body).length;
    const share = saved / body.length;

    expect(saved).toBeGreaterThan(26_000);
    expect(saved).toBeLessThan(389_000);
    // Those on Day Cards that slide (the same item) move it to 389,000.
    // The notes on what has a browser style whole days anew (backlog item 1172) move it to 388,000.
    // The notes on what a press in Grid holds and on an event's text beside a to-do's circle (backlog items 1161
    // and 1160) move it to 387,000.
    // The notes on lanes whose days scroll on (backlog item 1137) move it to 386,000.
    // The note on the month's name beside the chips (backlog item 1102) moves it to 384,000.
    // Those on Grid's all-day rows as they come and go with their day (backlog item 1119) move it to 385,000.
    // The notes on the shared title and on Month and Day as one transition (spec B) move it to 383,000.
    // The note on Full Month turning up and down (backlog item 1066) moves it to 382,000.
    // Grid's columns for a browser without subgrids (#1826) move it to 381,000.
    // Grid's counts, its titles that stay in view and its first layout (backlog item 1051) move it to 380,000.
    // Those notes beside the ones on scrollbars and on to-dos in Grid (items 1043 and 1041) move it to 378,000.
    // The notes on a week's dates and the box behind a weekend's (backlog item 1036) move it to 377,000.
    // The week over a single day (backlog item 1040) moves it to 376,000.
    // The notes on the room over a date at the top of its day and on a Summary's date (backlog item 1021)
    // move it to 375,000.
    // The notes on what covers rows at rest (backlog item 1015) and on a Summary that scrolls on (1014)
    // move it to 373,000.
    // The notes on columns that scroll on, beside those on the Planner at every width, move it to 371,000.
    // The notes on the keyboard's own buttons (backlog item 784) move it to 370,000.
    // The notes on the way back in the toolbar's row and on the months side by side move it to 368,000.
    // The notes on Month's tinted days, their line and their names (backlog item 781) move it to
    // 361,000.
    // The notes on Grid's lanes that scroll and the names under its dates (backlog item 773) move
    // it to 358,000: the reading went to 356,746.
    // The notes on Now & Next, its size and what a line gives up (backlog item 785) move it to
    // 357,000.
    // The notes on the heading row closing up beside the mode button's pictogram move it to
    // 355,000: the reading went to 354,094.
    // The notes on List's days in columns, their breaks, the date that goes on and the foot
    // (backlog item 768) move it to 354,000: the reading went to 352,728.
    // The notes on the mode menu and the first frame (backlog item 763) move it to 352,000.
    // The notes on the Day List beside the weeks (backlog item 775) move it to 350,000.
    // The notes on Agenda's Summary, its date, its lines and "+N" (backlog item 769) move it to 349,000.
    // The notes on Month's modes, its low cards' weeks alone, a short grid's last lines and the rule
    // under a day's name (backlog item 775) move it to 347,000.
    // The notes on what a day that opens shows of it, its way back and Grid's "+N" among the hours
    // (backlog item 772) moved it from 343,000 to 345,000.
    // The note on what follows an all-day badge wrapping before the badge is cut (backlog item 771)
    // moves it to 343,000: the reading went to 342,055, taken with stripComments after the last
    // comment was written.
    // The notes on forced colors' outline for a selected layout and the filtered dot, a lane's
    // initials in a wide script and the filter menu's width with a profile's chevron (DESIGN A45,
    // A46) move it to 342,000: the reading went to 340,891, taken with stripComments after the
    // last comment was written.
    // The notes on an untinted event's washes starting before its edge on every card, moved from
    // the to-do file with its search ring's own layer and the date's wash stopping short of it
    // (backlog items 866, 867 and 870), move it to 340,000: the reading went to 339,092, taken with
    // stripComments after the last comment was written.
    // The filter's profile names in their color (DESIGN A41) move it to 337,000: the reading went
    // to 336,191, taken with stripComments after the last comment was written.
    // Wave S's one look for the card's menus (DESIGN A37), the reasoning behind its check, its
    // rows and its frame, and the filter's checks wired to it, moved it to 336,000: the reading
    // went to 335,275.
    // Merging v7.1's notes on the line naming the calendars a load still waits for (backlog item
    // 837) into v7.2 with the profile colors, the editor's Profiles block and the overdue and
    // completed to-dos moves it to 334,000: the combined reading went to 333,081, taken with
    // stripComments after the merge.
    // On v7.1, the notes on the line naming the calendars a load still waits for, revealed by a
    // delayed animation rather than a timer, and on List lanes' lines starting under the band's
    // rule, moved it to 332,000 (backlog item 837). The reading went to 331,368, taken with
    // stripComments after the last comment was written.
    // Merging v7.1's notes on the day's wash (backlog items 842 and 854) into v7.2 with the popover
    // menu, avatar, All view and inline pill work moves it to 332,000: the combined reading went to
    // 331,658, taken with stripComments after the merge.
    // On v7.1, the notes on the day's wash as a layer fitted to the lines around the day, on why a
    // header's layer is not isolated, on Grid's column box carrying it, on a scrolling date's strip
    // keeping a translucent ground single and its ground in forced colors, and on browsers without
    // :has(), moved it to 331,000 (backlog items 842 and 854). The reading went to 330,258, taken
    // with stripComments after the last comment was written.
    // Merging v7.1's list accents and List lanes' countdown notes (backlog items 838 to 841) into
    // v7.2 with the popover menu, avatar, All view, editor and inline pill work leaves it at
    // 327,000: the combined reading went to 326,136, taken with stripComments after the merge.
    // Merging v7.1's paired List date and marker notes (issue 155) into v7.2 leaves it at 327,000:
    // the combined reading went to 325,558, taken with stripComments after the merge.
    // The notes on the filter's chips scrolling sideways while three of them fit move it to 327,000:
    // the strip's gaps and gutter, its fade, a drag, and the lines forced colors draw in place of
    // the fade. The reading went to 325,091, taken with stripComments after the last comment was
    // written.
    // On v7.1, the paired List date and marker geometry moved the reading to 324,158 (issue 155).
    // The notes on the now pill reaching into the card's padding rather than widening the axis, and
    // on today's first day starting its line at the pill, move it to 324,000 (backlog item 798).
    // The reading went to 323,125, taken with stripComments after the last comment was written.
    // The notes on Grid's now indicator, its pill, faint line, today's line and dot and what forced
    // colors draw of each, move it to 321,000 (backlog item 798). The reading went to 320,464,
    // taken with stripComments after the last comment was written.
    // The note on a filter menu's row washing in its calendar's color moves it to 318,000 (backlog
    // item 756). The reading went to 317,103, taken with stripComments after the last comment was
    // written.
    // The notes on washing everything in its own color move it to 317,000 (backlog item 732): the
    // washes' color and shares, their fade, what forced colors draw in their place, and the focus
    // ring's token. The reading went to 315,761, taken with stripComments after the last comment
    // was written.
    // The notes on Columns' laned band staying whole at the top of a scrolling area move it to
    // 315,000 (backlog item 729): its ground and gray, its rungs, and the week numbers, the headers
    // and a header's rule sticking where they stand. The reading went to 313,164, taken with
    // stripComments after the last comment was written.
    // The notes on crammed days scrolling sideways in the events area move it to 313,000 (backlog
    // item 663): their stacking, the lanes' sticky names and corner, and the grid's sticky axis.
    // The reading went to 311,166 on feature/v7.0 at a0ef01ed, taken with stripComments after the
    // last comment was written.
    // The contrast notes of backlog item 596, on Month's dimmed dates and times, move it to
    // 310,000: merged onto feature/v7.0 at 165a20b4 the reading was 308,140.
    // Grid's time-font separation and Columns' phrase-fitting notes move the ceiling to 308,000.
    // The lanes' ledger moved it before that, from 296,000 to 306,000 (backlog item 619):
    // feature/v6.2's notes on the band, the lines and the rail each standing in the middle of its
    // gap, on the quiet rule between days, on a date's ground reaching past what stands between two
    // dates while the lanes scroll, and on the lines starting under the band's rule, merged onto
    // feature/v7.0, and the carry's own: the band taking the docked sidebar's corners, and a lane
    // starting later by what a to-do's ring reaches past an accent bar. feature/v7.0 read 295,731 at
    // a13f5cc6 before it; with both the reading went to 302,757, taken with stripComments after the
    // last comment was written.
    //
    // Both lines meeting moved the ceiling before that, from 292,000 to 296,000: feature/v6.2's render
    // fixes merged onto feature/v7.0's hovers, each paragraph below written for one side. The
    // reading went to 292,992 with feature/v6.2 at e15db261 merged onto feature/v7.0 at f822f137,
    // taken with stripComments after the last comment was written.
    //
    // Hovers harmonized moved the ceiling before that, from 286,000 to 292,000 (backlog item 558): the
    // notes on why every control answers with one step of the accent over what it rests on, why a
    // switcher's segment takes that step over its track rather than the fill, which drew the gray
    // twice, why the month's button and a menu's rows wash, and how the toolbar's fills compose
    // with the wash they now share. The reading went to 286,489 with it merged onto
    // feature/v7.0 at de03375f, taken with stripComments after the last comment was written.
    //
    // Three render fixes moved it on feature/v6.2, from 286,000 to 290,000 (backlog items 436, 443
    // and 447): the notes on an unlabeled title's 2px giving way to a time row as a labeled one's
    // does, on a scrolling title taking a line of its own below text labels that leave it no
    // room, and on a filled pill's fallback ink being the page's color because the card's can be
    // see-through. The reading went to 287,296 with them merged into feature/v6.2 at 8d14e0a1,
    // taken with stripComments after the last comment was written.
    //
    // A calendar's label inside the all-day title pill moved the ceiling before that, from 282,000 to
    // 286,000 (backlog item 432): the notes on an icon cut out of a circle in the pill's own two
    // colors, on the copy of it drawn underneath for a wash that is not opaque, on the text
    // source's ground and the fallback without color-mix(), and on the icon turning black or
    // white against its circle where a rebuilt ground can be wrong, written opaque because a
    // relative color keeps its origin's alpha. The reading went to 282,234 with it merged into
    // feature/v6.2 at 74a442c9, taken with stripComments after the last comment was written.
    //
    // Labels in narrow Grid lanes and time left moved the ceiling before that, from 276,000 to 282,000
    // (backlog items 422, 407 and 281): the notes on a text label cut at a word too wide for its
    // line rather than broken inside it, on a blank block in a lane showing its labels alone, and
    // on time left and its bar keeping to one box at the end of a running event's time row. The
    // reading went to 276,351 with both on feature/v6.2 at e29671b9, taken with stripComments
    // after the last comment was written.
    //
    // Calendar lanes in list and column view moved the ceiling before that, from 270,000 to 276,000
    // (backlog item 25): the notes on a lane's header giving up its name and then its label as it
    // narrows, on a picture drawn round in its lane's ring, on the list's grid of a date column and
    // a column per lane with each day a subgrid across it, on the date keeping its row's height and
    // the lanes' gap, on a day's notice lying over its empty lanes, on the dates and the header row
    // staying put while the lanes scroll, and on column view's lane track and subgrid rows. The
    // reading went to 273,585, taken with stripComments after the last comment was written.
    //
    // Picture labels at a size of their own moved the ceiling before that, from 268,000 to 270,000
    // (backlog items 285 and 286): the notes on a picture's hanging indent following its height,
    // on an emoji beside a picture taking the wider of the two, on the wide month's lines keeping
    // their pictures at the text's height, and on a one-line title beside the time moving down to
    // a taller picture's middle. The reading went to 268,396 with feature/v6.1 at dda97644 merged,
    // taken with stripComments after the last comment was written.
    //
    // Two notes in the v6.1 bug sweep moved the ceiling before that, from 266,000 to 268,000 (backlog
    // items 303 and 408): why a countdown beside the title is a box of its own, so it moves to
    // the next line whole after its dot, and why clamped weather words sit at the top of their
    // line, since Chromium takes a box that hides its overflow to end at its baseline. The
    // reading went from 265,148 to 266,313, taken with stripComments after the last comment was
    // written.
    //
    // Pinning the date rows of every layout moved the ceiling before that, from 260,000 to 266,000
    // (backlog item 402): the notes on Grid's head and band as two boxes, the band's spanning the
    // head's rows so it needs no offset, which pins when; on a column header's ground and wash as
    // layers of their own, and why its columns stretch; and on the wide month's weekday names and
    // the rule they draw once the first week has scrolled under. The reading went to 261,989,
    // taken with stripComments after the last comment was written.
    //
    // The v6.0 review fixes moved the ceiling before that, from 254,000 to 260,000 (backlog item 396):
    // the notes on Grid's pinned head (why it is one subgrid box, when it pins, why its tints and
    // day lines split at the band, why the hours take a scroll margin), on darkening Month's filled
    // tiles in OKLab, on centering Column's header rule in its gap, on scaled Month lines and on
    // dimming a stale forecast. The reading went from 251,281 to 257,447, taken with stripComments
    // after the last comment was written.
    //
    // The wide month's filled today tile moved the ceiling before that, from 251,000 to 254,000 (backlog
    // item 363): the note on why the wide month fills the tile as the narrow form fills a selected
    // today, why the tile's ink is redefined rather than its color set, and why the week-number
    // pill and the week separators keep the list's tile. The reading went from 250,441 to
    // 251,281, taken with stripComments after the last comment was written.
    //
    // The week-number pill taking today's tile's colors moved the ceiling before that, from 248,000 to
    // 251,000 (backlog item 325): the notes on why the pill and the week separators read the
    // tile's wash and ink from ha-card while the tile keeps its own, why the chroma is scaled as
    // Oklab's a and b (Chromium gives a low-chroma mix no hue, and scaling OKLCH's c then paints
    // it pink), and how a set pill background colors its number only while it is a light wash.
    // The reading went from 247,077 to 249,358, taken with stripComments after the last comment
    // was written.
    //
    // Month's narrow list fit moved the ceiling before that, from 245,000 to 248,000: the notes
    // on why the list and its rows' box flex with a basis of 0, what the staged copy beside the
    // list is for, why the rows' box cuts only at its foot and only as a guard, and why a list
    // under a cap with no height takes its own height. The reading went from 244,527 to 245,566,
    // taken with stripComments after the last comment was written.
    //
    // Month's weekend and today tints moved the ceiling before that, from 242,000 to 245,000: the
    // notes on which cells the two tints shade in either form and why a neighboring month's day
    // takes them, why the three rules mirror Grid's backdrops so an unset today paints what it
    // painted before, and why a pressed day's wash is an image over the shade rather than a color.
    // The reading went from 241,710 to 243,291, taken with stripComments after the last comment
    // was written.
    //
    // Month's day list moved the ceiling before that, from 237,000 to 242,000: the notes on why a list
    // that keeps room for its events takes its height from the room alone, what the hidden row it
    // is measured from stands for, why a row is cut at its foot alone, and where the list's
    // "+N more" starts. The reading went to 238,251, taken with stripComments after the last
    // comment was written.
    //
    // The month view moved the ceiling before that, from 232,000 to 237,000: the notes on why its rows
    // are one height whatever they hold, why nothing in a month sets a font size for the text
    // inside it, what the probe the card measures the line capacity from stands for, and why a
    // day's date is an item of the row rather than of its cell. The reading went from 228,224 to
    // 232,900, taken with stripComments after the last comment was written.
    //
    // The struts for today's and past days' own date scales moved the ceiling before that, from 227,000
    // to 232,000: the note on why every column and grid header has to lay out as tall as the
    // largest date a day can be drawn at, why a minimum height on the header was tried first and
    // missed (a month larger than the number, or a weather badge, made today's header taller
    // anyway), and why the struts are pseudo-elements, which the grid's structure observers never
    // see. The reading went from 225,331 to 227,067, taken with stripComments after the last
    // comment was written.
    //
    // The time beside a wrapping title moved the ceiling before that, from 222,000 to 227,000: the notes
    // on why a wrapping title's row keeps the 12px end margin every time keeps, so the title's
    // lines stop where the time ends and the time ends where it does in every mode, why the time
    // gives up its own margin there, and why an all-day pill with nothing after it gives up its
    // own beside either kind of title. The reading went from 221,846 to 222,905, taken with
    // stripComments after the last comment was written.
    //
    // The room at a box's inline edges moved the ceiling before that, from 217,000 to 222,000: the
    // notes on why each box that cuts its text at its inline edges keeps room there, given back by
    // a margin, why that room is a whole pixel, and which boxes take it only while they are not
    // inline; on where a gutter or a hanging indent folds it in; on the row cut beside the time,
    // which keeps the room in place of its summary and places the time inside it; and on the
    // labeled summary that ends at its last line under a limit. The reading went from 215,049 to
    // 219,121, taken with stripComments after the last comment was written.
    //
    // Marks above and below the line moved the ceiling before that, from 212,000 to 217,000: the
    // notes on why a box that hid its overflow only for a long word now cuts the inline axis
    // alone, why a box that clamps keeps room above its first line as padding given back by a
    // margin, and why that room is a whole number of layout units; on which boxes are which, in
    // each view; and on the one-line title against the dashboard and the capped title that loses
    // its hyphen. The reading went from 209,473 to 215,049, taken with stripComments after the
    // last comment was written.
    //
    // Old Safari's older colors moved the ceiling before that, from 208,000 to 212,000: the notes on
    // what each of the fourteen color-mix() uses older than v5.1, and the custom properties the
    // stylesheet mixes, fall back to where color-mix() is unknown, and why a gray there is as
    // strong as an accent's mix and about twice a text color's. The reading went from 205,833 to
    // 209,473, taken with stripComments after the last comment was written.
    //
    // The title that wraps beside the time moved the ceiling before that, from 203,000 to 208,000:
    // the notes on why the time is placed over an empty float rather than floated itself (its font
    // sizes would be measured against the title's), why the sides it is placed on are named by
    // the row's direction rather than written as the inline end, why a cut title clamps on its
    // row in WebKit's terms and not on .summary, why the time's box opens with a strut at the
    // title's size and is placed by its top, and why the cut moves the title's bottom padding
    // below the row. The reading went from 200,189 to 205,833, taken with stripComments after the
    // last comment was written.
    //
    // Old Safari's colors moved the ceiling before that, from 200,000 to 203,000: the notes on why a
    // tinted event's wash reads its currentColor mix in a box-shadow only behind
    // content-visibility, since Safari 16.4 and 16.5 crash on one there, and why a day's add
    // washes fall back to a neutral gray, in two hover rules rather than one, where color-mix()
    // is unknown. The reading went from 198,943 to 200,189, taken with stripComments after the
    // last comment was written.
    //
    // Today's grid tint moved the ceiling before that, from 197,000 to 200,000: the notes on why
    // today's stripe sits on the weekend tint's rung, why a weekend today leaves the weekend
    // run instead of stacking a second translucent color, and why the raised blocks'
    // backdrop takes two rules whose unset fallbacks paint exactly what they painted before.
    // The reading went from 196,610 to 197,491, taken with stripComments after the last
    // comment was written.
    //
    // Merging v5.0.1 into v5.1 moved the ceiling before that, from 194,000 to 197,000: the iOS 16 fix's
    // notes on why every relative color also requires content-visibility, and why the probe
    // must not name a color-mix() origin. The reading went from 193,577 to 194,199, taken with
    // stripComments on the merged stylesheet.
    //
    // The pre-release layout fixes moved the ceiling before that, from 191,000 to 194,000: the notes on
    // why the countdown dot keeps its lead-in after a multi-day end phrase, why list view's
    // countdown wraps between words only where it is wider than its row, why a grid block's
    // detail rows give up the end gutter list and column keep, and why the grid's all-day band
    // opens for a new all-day event. The reading went from 189,983 to 191,009, taken with
    // stripComments after the last comment was written.
    //
    // The time beside the title moved the ceiling before that, from 186,000 to 191,000: the notes on why
    // the title line aligns its title and time on one baseline beside every label kind, why the
    // time's box stops at 60% of the line but never below what it cannot wrap, why list view's
    // weather badge keeps its size and lines up by its text there, why the bullet after it is
    // spaced as the folded countdown's dot, why "Now" stays one word, and why list view's badge
    // rows share column view's rules, and why the box may grow past its cap. The reading went
    // from 183,042 to 188,921, taken with stripComments after the last comment was written.
    //
    // Links in rows and drawing a new event in the grid moved the ceiling before that, from 183,000 to
    // 186,000: the notes on why a link keeps the row's color and unclamps its field on focus, and
    // why a drawn event is the time area's ::after, set by attributes and custom properties, so
    // the grid's structure observers never see an element come and go. The reading went to
    // 183,027, taken with stripComments after the last comment in the change was written.
    //
    // Column countdowns moved the ceiling before that, from 178,000 to 183,000: the notes on why the
    // countdown is never hyphenated and its separator stops overflow-wrap, why a badge row
    // wraps with its countdown's boxes given up so the dot ends the pill's line, how far the
    // pill leaves room for the dot, and why the column body's clip moves out to the card's
    // inline end, and on that side only. Firefox reading the label before the dot as one word
    // with the countdown's first is the expensive kind: nothing in the declarations hints at
    // it. The reading went 177,710 to 180,180, taken with stripComments after the last comment
    // in the change was written.
    //
    // A grid countdown that flows like the weather chips moved the ceiling before that, from 175,000 to
    // 178,000: the notes on why a folded countdown's end time stays inline behind a line break
    // on the wrapped rung, why its words may break but are never hyphenated, and why a labeled
    // grid title carries the 2px an unlabeled one has, except where its title is cut or fitted
    // into a short block. The reading went 173,354, the ceiling's last, to 175,351, taken with
    // stripComments after the last comment in the change was written.
    //
    // The second right-to-left batch moved the ceiling before that, from 171,000 to 175,000: the notes
    // on why the folded countdown and its separator are isolated in both directions, and which of
    // the three ways the dot lost its gap each half answers; why grid's text labels now take
    // plaintext where its icons keep isolate; why the filter menu's rows are padded by inline
    // side; why the shared surface reader asks whether a value is a background color at all; and
    // why the list's pulse runs keyframes of its own that repeat its centering before their
    // scale. The reading went 170,220, its base's own, to 173,354, taken with stripComments after
    // the last comment in the change was written.
    //
    // Right-to-left mirroring moved the ceiling before that, from 165,000 to 171,000: the notes on why
    // the week row, the separators, the date column and the title hold their sides by inline
    // direction, why the card's own padding turns around as one shorthand, why the list's today
    // indicator turns its centering around in right-to-left through a custom property rather
    // than a rule of its own, why the progress fill rounds its inline start, which corner the
    // loading ring takes, why the own-row weather separators are isolated in right-to-left, and
    // why a text label is now isolated in its own direction on either side. The reading went
    // 164,726, its base's own, to 169,299, taken with stripComments after the last comment in the
    // change was written.
    //
    // Glyph gaps written by inline side moved the ceiling before that, from 162,000 to 165,000: the
    // notes on why an icon's, a label's and the weather badge's gaps sit at their inline end,
    // why the UV index keeps a left margin only right after a temperature, in a run of digits
    // and Latin letters, why the list view's placed today indicator drops the icon gap, why a
    // text label is isolated in its own direction in a right-to-left card only, and how the
    // selected view is handed an opaque color. The reading went 161,367, its base's own, to
    // 164,373, taken with stripComments after the last comment in the change was written.
    //
    // The now line drawn again inside the block under way moved the ceiling before that, from 159,000
    // to 162,000: the notes on why the line beneath the blocks now only covers the gaps, why the
    // block under way repaints it as its own background -- over its fill and under everything
    // it draws -- and only that block, judged by its time and not by its floored box; why not
    // one line between a layer of fills and a layer of text, which the 14px floor and engines
    // that still contained layout with container-type would each have broken; and how the copy
    // is placed in the plane's container units behind a feature check. The reading went
    // 157,978, dev's own, to 160,775, taken with stripComments after the last comment in the
    // change was written.
    //
    // The two-row header moved the ceiling before that, from 156,000 to 159,000: the notes on why the
    // title moves into the heading row as a label over the month, and why a long title there
    // adds nothing to the block's width; why the arrows and the chips are raised by a measured
    // distance rather than aligned on the baseline by CSS, and why the stand-in is a length and
    // never a share of the title's size; why the month's hover is a pill its line tall and its
    // touch target reaches down rather than up; and why reset hides only for a pointer's focus,
    // and fades after its check. The reading went 154,185, dev's own, to 156,128, taken with
    // stripComments after the last comment in the change was written.
    //
    // The grid polish fixes moved it before that, from 153,000 to 156,000: the notes on why
    // grid resets the two properties a time folded with its countdown reads, rather than the
    // declarations that read them, and what the clamp did to that row before; why a grid
    // title keeps the dashboard's side through :dir() when match-parent would say the same
    // in one line; and why a focused block cut off at the visible hours stops its bar at the
    // ring rather than drawing the ring on a pseudo-element. The reading went 151,046, dev's
    // own once the legend and refresh button had landed, to 153,436, taken with stripComments
    // after the last comment in the change was written.
    //
    // The calendar legend and the refresh button moved it before that, from 149,000 to 153,000:
    // the notes on why the legend's lane clips rather than scrolls and pads itself for a focus
    // ring, why the header beside a title becomes a grid rather than a wrapping row while the lane
    // is drawn, why a chip is tinted from its calendar's accent and turns the toolbar's gray when
    // hidden, why the menu floats on the top layer and sets its own font, why its backdrop stays
    // clear and its surface is the theme's rather than the card's, why a long name is cut short,
    // why the folded button carries a dot while a calendar is hidden, why the refresh icon turns
    // in place of the corner spinner, and why the ripple stays still over the lane in a rule of
    // its own. The reading went 147,219 to 150,527, taken with stripComments after the last
    // comment in the change was written.
    //
    // The today tile's new shape and the card's hover color moved the ceiling before that, from
    // 145,000 to 149,000: the notes on why the tile's corners are written in em rather than
    // percent, why its figures are proportional and the last pixel was left unmeasured, why
    // centering its one line trimmed to the cap height centers the digits and why that makes the
    // tile a block, why the column headers leave the tile out of their flex rule and drop its
    // margins for a middle ground between the tile and the other days' numbers, why an untinted
    // event washes in the card's hover color at twice the ripple's strength while a tinted one
    // keeps its text color, why the toolbar lays that color over its gray rather than in place of
    // it, and why the card's ripple stays still over the bar. The reading went 143,588 to 147,219,
    // taken with stripComments after the last comment in the change was written.
    //
    // The date navigation moved the ceiling before that, from 141,500 to 145,000: the notes on why the
    // band takes a row of its own and wraps its trailing group by the card's width rather than
    // by the dates, why its 8px start is padding and not a margin, and why column and grid drop
    // it, why the range button is only as wide as its dates while an invisible copy of its
    // widest label keeps the room beside it, why the caret follows the label, why the arrows
    // mirror under :dir(rtl), why the date input is laid over the range yet never pressed, why
    // a page that is loading dims only after a delay, and why the card limits ha-card's
    // transition so a view switch does not slide. The reading went 140,596 to 143,588, taken
    // with stripComments after the last comment in the change was written.
    //
    // Centering an event's text on its accent bar moved the ceiling before that, from 140,000 to
    // 141,500: the note on why the box was centered and the ink was not, why part of the
    // title's top padding moves to a spacer sized in the title's own font, what remainder
    // unequal title and row sizes keep, and why grid view is left out. The reading went
    // 139,133 to 140,596, taken with stripComments after the last comment was written and
    // confirmed from an esbuild bundle of the same source.
    //
    // Two review fixes moved the ceiling before that, from 139,000 to 140,000: the note on the
    // zero-width space after a text label, which reads as an empty rule unless it says what
    // removing the whitespace before a title had cost, and the cut rule's note on runs of a
    // script written without spaces, which the cut now hides like words, and on when the
    // clamp may end a line that ends in text. The reading went 138,129 to 139,133, taken
    // with stripComments after the last comment was written and confirmed from an esbuild
    // bundle of the same source.
    //
    // Grid title fitting moved the ceiling before that, from 136,000 to 139,000: the notes on why a grid
    // block has no hanging indent and why one rule clears it for every label shape; why a
    // labeled title's first word is narrowed to what its labels leave, and why that width is
    // measured rather than written in CSS; why a title stopped at its last whole line ends on
    // a word that draws its own ellipsis, because a line clamp asked to end on word boxes hides
    // the last one or clips its ellipsis in half, in Chromium and WebKit alike; and why the
    // clamp kept for text also drops an unlabeled title's bottom padding, through which the
    // next line showed. The reading went 135,312 to 138,129, taken with stripComments after the
    // last comment in the change was written, and confirmed by a second reading from an
    // esbuild bundle of the same source.
    //
    // The accent bar moved the ceiling before that, from 126,700 to 136,000: the notes on why the bar
    // is an element of its own rather than a border, when a day's bars join into one line and
    // when each event has its own, why a joined bar reaches 1px into the next event, how the
    // insets switch on the tint and keep a bar end clear of a rounded corner only where the
    // block has one, why it is painted as a border (forced colors and print keep it) and takes
    // no z-index and no pointer, why a column event's focus ring moved to a pseudo-element,
    // where grid text starts and why three rules share that one expression, and why a raised
    // block's outline now closes on all four sides. The same change also explains why a
    // running event's time run sits on the baseline, why the first row under a title has no
    // margin of its own and how grid's hidden progress row hands that on, why a grid title's
    // words align middle beside a label, and what the progress row's rung was measured
    // against. The reading went 126,022 on dev to 135,312, taken with stripComments after the
    // last comment in the change was written, and confirmed by a second reading from an
    // esbuild bundle of the same source.
    //
    // The event gap moved the ceiling before that, from 124,700 to 126,700: the notes on why a tinted
    // block is a rounded rectangle whose stripe follows the curve (a joined day, a gapped event
    // and a grid block alike) while an untinted stripe stays straight, why the position classes
    // keep meaning the event's place in its day, why list view's gap is a row that must never
    // zero its font size, and why column view's is a gap rather than a margin. The reading went
    // 123,954 to 126,022, taken with stripComments after the last comment in the change was
    // written.
    //
    // The view switcher moved the ceiling before that, from 122,700 to 124,000 and then to 124,700: the
    // notes on why every toolbar control shares one neutral look mixed into transparent rather
    // than a named gray, why the toolbar's custom properties live on the toolbar and not the
    // card, why the raised segment needs light-dark() behind @supports in a dark color scheme,
    // why the slim toolbar row keeps 12px under it, and how the corner loading spinner is placed
    // midway between the card's corner and the toolbar's last control. The reading went 121,650
    // to 123,954, taken with stripComments after the last comment in the change was written.
    //
    // The today tile and the now indicator moved the ceiling before that, from 116,600: the notes on why
    // the tile takes layout space rather than being painted behind the digits, how its shape was
    // scored against an iOS icon mask, why it is a wash in the all-day pill's recipe rather than
    // a fill, why the "now" green is mixed toward the text color instead of drawn raw, how the
    // label's separator was measured ink to ink so the space either side of it is equal, and
    // why a running row's run is kept out of the time clamp. The reading went 115,832 on dev to
    // 121,650, taken with stripComments after the last comment was written.
    //
    // Muting the card's ripple over an event moved the ceiling before that, from 115,800: the note on
    // why the ripple is muted rather than kept from seeing the press -- the recognizer needs
    // the same press to reach ha-card -- and why keyboard focus mutes it too. The reading went
    // 114,822 to 115,624, taken with stripComments after the last comment in the change was
    // written.
    //
    // The list view's event button moved the ceiling before that, from 114,600: the note on why the
    // button's two pseudo-elements span the whole cell rather than the button's own box -- a
    // short event in a cell the date column stretched would otherwise answer to a tap, a
    // hover and a focus ring in its middle only -- and why the hit area sits under the text
    // and the ring above it. The reading went 113,594 to 114,822, taken with stripComments
    // after the last comment in the change was written.
    //
    // The header toolbar moved the ceiling before that, from 112,600: the notes on why the header
    // becomes a row only while it holds a control -- a float placed after the title would
    // drop below any title long enough to wrap -- why the toolbar is one line of the title
    // tall and in em, so its button centers on the title's first line at any title size, and
    // why nothing in it carries an inline-end margin, which is what keeps its edge on the
    // content's in all three views. It also retired the add-event placements' note. The
    // reading went 112,232 to 113,578, taken with stripComments after the last comment in the
    // change was written.
    //
    // Grid titles wrapping only at spaces moved the ceiling before that, from 110,200: the notes on
    // why each word is an inline-block with its own clip -- break-word broke "Sprint" inside
    // itself in a 30px lane -- why it aligns to the top rather than the baseline, and why the
    // compact single line puts the words back inline. The reading went 109,813 to 111,599,
    // taken with stripComments after the last comment in the change was written.
    //
    // The now line moving beneath the blocks moved the ceiling before that, from 109,200: the notes
    // on why the line carries no z-index at all -- a line over a block at text height read as
    // a strikethrough -- how document order alone then puts it under the blocks and above the
    // tint and hour rules, and why the dot became an element of its own to stay on top. The
    // reading went 108,902 to 109,813, taken with stripComments after the last comment in
    // the change was written.
    //
    // The back-to-back seam moved the ceiling before that, from 108,200: the notes on why a block's
    // clearance above and below follows the ruling rather than applying everywhere -- an
    // allowance for a rule that is not drawn stood a block a pixel off its own time and put
    // three pixels between events with none between them -- and why on a rule two touching
    // blocks meet it so that it is the seam. The reading went 107,311 to 108,325, taken with
    // stripComments after the last comment in the change was written.
    //
    // The grid time row's rung moved it before that, from 106,500: the notes on why the
    // reveal no longer asks a height of its own beyond the title's -- the 40px it used to ask
    // was a CSS-only margin that hid a time row which fit -- why measuring is safe there,
    // and why the title clamp it used to share stays at 40px rather than following it down.
    // The reading went 105,662 to 107,311, taken with stripComments after the last comment
    // in the change was written.
    //
    // The stacked block's rebuilt backdrop moved it before that, from 102,700: the notes
    // on why a stacked block draws a backdrop of the card, the weekend tint and the hour
    // rules rather than going translucent, why that backdrop is a sibling placed in container
    // units against a wrapper rather than a layer of the block, why its copies are masked by
    // the card color's own alpha, and why its outline leaves the leading edge to the accent
    // bar. The reading went 101,822 to 105,662, taken with stripComments after the last
    // comment in the change was written.
    //
    // The +N strip and the stacked-block outline moved the ceiling last, from 101,700: the
    // notes on why the strip lets a count spill past its dashes rather than clip it, why a
    // stacked block shows anything beneath it only on a translucent card, and why it carries
    // a hairline in its own accent as an inset shadow rather than a border. The reading went
    // 100,855 to 101,350 with the strip and to 101,822 with the outline, each taken with
    // stripComments after the last comment in its change was written.
    //
    // The cascaded overlap layout moved it before that, from 100,000: the notes on why a
    // stacked block's fill is opaque and outline-free, why a covered block's text region
    // reaches the stylesheet as two unitless ratios rather than as sizes, and why the two
    // formulas differ between the normal and compact states. All three are conversions the
    // declarations perform without saying what they convert. The reading went 99,138 to
    // 100,855, both taken with stripComments after the last comment in the change was
    // written; 99,138 is also why the 99,191 below is not the figure this change started
    // from, which had drifted without a ceiling move to record it.
    //
    // The nested font sizes moved the ceiling before that, from 98,200: the notes on why the title,
    // the countdown, the grid block and the banner no longer declare a font size their
    // ancestor already sets, and why the weather text's size is scoped to the summary row.
    // The reading went 97,381 to 99,191, taken with stripComments after the last comment in
    // the change was written, and the ceiling keeps the slack it had.
    //
    // The font sizes moved it before that, from 95,800: the notes on why the label glyphs,
    // their hanging indent, the week pill, the date's line heights and the own-row progress
    // bar now size in em or 1 instead of multiplying a font-size option, and why the week row
    // has no height. The reading went 95,001 to 97,381, taken with stripComments after the
    // last comment in the change was written, and the ceiling keeps the slack it had.
    //
    // The wrapped rung's follow-up and the end time's baseline reset moved the ceiling before
    // that, from 90,600; see the comment above this test for what their notes buy that the
    // declarations cannot say. The reading went 90,087 to 95,001, and the ceiling keeps roughly
    // the slack the band had before rather than being opened wide enough to stop meaning
    // anything.
    //
    // 🚨 95,001 is the third reading this one commit produced, and the first two were wrong
    // in the two different ways the header warns about. 93,656 was taken while the same
    // commit was still adding comment and was ~1,300 low by the time it was written down.
    // 94,263 was taken with a hand-written /\*[\s\S]*?\*\// instead of stripComments and was
    // ~740 low, because the plugin strips more than that regex expresses -- a second
    // derivation that shared no parser with the first and disagreed with it, which is the
    // only reason the error surfaced at all. Take the reading from stripComments, and take
    // it after the last comment in the change is written.
    //
    // The fit ladder's wrapped rung moved the ceiling before that, from 89,500. The reading
    // went 88,813 to 90,087.
    //
    // The grid time row's fit ladder moved the ceiling before that, from 86,000. The
    // reading went 85,463 to 88,813.
    //
    // The grid time row's width rung moved the ceiling before that, from 83,000. The
    // reading went 82,476 to 85,463.
    //
    // The scrolling label reset moved the ceiling before that, from 82,000.
    //
    // The clipped-edge continuation marks moved the ceiling before that, from 79,000, and the note
    // they bought is a table of painted pixel rows. Where a dashed mark lands relative to the
    // rule beside it cannot be read off `top: 0` — the mark is a border-block-start on a
    // zero-height box, so the same value paints the block's first row at one edge and its
    // last row at the other, and whether the result reads as one line or as two depends on
    // the rule being translucent enough to composite. Both facts came off a deployed build
    // at one device pixel per CSS pixel; neither is visible from the three declarations.
    //
    // The v5.2 grid refinements moved the ceiling before that, from 70,000. Five of them, and four
    // carry a note that costs more than the declaration it sits on: why `grid-column: 1 / -1`
    // is only half of "full width" and what the negative margins have to cancel; why a rule
    // exactly filling its gutter is the intended state rather than a near miss; why the
    // heavier band rule is twice the base and not three times it; and why a block's vertical
    // clearance is skipped at a clipped end. Every one of those was measured in a browser and
    // is invisible from the CSS — a later reader looking only at the declarations would undo
    // the first as redundant and the fourth as an inconsistency.
    //
    // The v5 grid rule work moved it here, from 76,000, and the ceiling is again buying
    // explanations that no declaration can carry. Three of them: that an hour rule paints
    // DOWNWARD from its boundary, which is why a block's clearance above it has to cover
    // the rule's own width and the one below it must not; that a repeating gradient tiles
    // in BOTH directions from its first stop, so the mask on `.grid-rules` is not the
    // offset it looks like it could have been; and that translucent ink composites rather
    // than merging, which is why two coincident gradients are one pattern at nearly twice
    // the ink and why the rule colors travel as custom properties rather than as inline
    // `background-color` values happy-dom silently drops. Each was found by reading painted
    // pixels off a deployed build, and each reads as redundant from the CSS alone.
    //
    // The grid progress rung moved it before that, from 60,000. Its note records a
    // measured height and, more usefully, that these rungs query the CONTENT box while the
    // block's padding sits outside it — a distinction that cost two browser probes to find
    // and that the declaration itself cannot show, since `48px` looks like it should match
    // a 48px block and does not.
    //
    // Before that the v5 grid view moved it from 55,000. Its stylesheet is a time axis built
    // from two repeating gradients, percentage geometry and a body height that is a custom
    // property rather than content -- none of which a reader can infer from the
    // declarations, and all of which someone will otherwise "simplify" back. Same trade as
    // every jump below it.
    //
    // A little under 68% today, up through 66.7%, 64.9%, 63.6%, 60.4% and before ~51% -- those
    // are historical readings and stay as written. Every jump was paid
    // for the same thing: a fault whose cause is invisible from the CSS and whose symptoms
    // point the wrong way needs a long explanation or the next person repeats the
    // investigation. That is the trade this plugin exists to make — none of it reaches a
    // user — but the share is worth watching, so the ceiling stays close enough to the
    // measurement to notice another jump rather than absorbing one silently.
    expect(share).toBeGreaterThan(0.45);
    expect(share).toBeLessThan(0.74);
  });
});
