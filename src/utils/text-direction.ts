/**
 * The card's own words, kept in the direction their language reads in.
 *
 * The dashboard decides which way a card runs: Home Assistant sets the document's direction from
 * its own interface language, and the card mirrors its layout with it. The card's words are
 * written in the card's language, which can run the other way: `language: en` on a Hebrew
 * dashboard, a Home Assistant language the card does not speak and so draws in English, such as
 * Persian, or a Hebrew card on an English dashboard.
 *
 * A word ordered by its letters reads right either way. Text with digits or punctuation at its
 * edges does not, because the bidi algorithm orders those by the direction of the line they sit
 * in. On a right-to-left dashboard an English "7:30 - 8:00" drew as "8:00 - 7:30", and "22:00
 * until Friday, Nov 13 at 2:00" moved its start to the far end of the line; a Turkish countdown,
 * "6 saat sonra", read "saat sonra 6", and the grid's "+2" read "2+". On an English dashboard a
 * Hebrew card's ranges read end first the same way, and its weekdays put the geresh before the
 * letter.
 *
 * So where the two directions differ, each piece of the card's own text is drawn between two
 * marks of its language's direction, LEFT-TO-RIGHT MARK or RIGHT-TO-LEFT MARK, one at each end.
 * A mark is a strong letter with no glyph, so the digits and punctuation between two of them
 * resolve as the language's letters do, and the piece reads as it does on a dashboard of its own
 * direction. The layout stays the dashboard's: a mark orders text and moves no box, so the time
 * sits where a mirrored row puts it, aligned as it was.
 *
 * Marks rather than a `dir` on the element, because an element's direction moves its alignment,
 * its logical margins and every `:dir()` rule under it, which is the layout this leaves alone, and
 * because a new element splits the text into another node, which Chromium places up to 2/64 px
 * differently (`isolateClockReadings` in format.ts keeps the time one text node for the same
 * reason). Marks rather than an isolate around each piece, because an isolate is neutral to what
 * is beside it: grid draws a range as two pieces, its start and its droppable end, and two
 * isolates on a right-to-left line are ordered right to left, end first, as the digits were.
 * Marked, the two join into one run.
 *
 * Where the two directions agree, or where `hass` does not say which way the dashboard runs,
 * nothing is added, and every node holds the text it always did.
 */
import { titleDirection } from './title-words';
import type * as Types from '../config/types';
import { languageDirection } from '../translations/language-codes';

const LEFT_TO_RIGHT_MARK = '\u200e';
const RIGHT_TO_LEFT_MARK = '\u200f';

/** The mark a card's own text is drawn between, or `''` for none. */
export type LanguageMark = '' | typeof LEFT_TO_RIGHT_MARK | typeof RIGHT_TO_LEFT_MARK;

/**
 * Which way the dashboard runs, as Home Assistant decides it: right to left where its interface
 * language is marked so in its translation metadata, left to right otherwise.
 *
 * @param hass - Home Assistant instance
 * @returns The dashboard's direction, or undefined where `hass` does not carry what decides it
 */
export function dashboardDirection(hass?: Types.Hass | null): 'ltr' | 'rtl' | undefined {
  const translations = hass?.translationMetadata?.translations;
  const language = hass?.language ?? hass?.locale?.language;
  if (!translations || !language) return undefined;
  return translations[language]?.isRTL ? 'rtl' : 'ltr';
}

/**
 * The direction to give a title that runs against the dashboard, so that a box which cuts it to
 * one line cuts it at its own end.
 *
 * A one-line box puts its "…" at the end of its own direction, and lays a title running the
 * other way out from its start, so the title overflows at its own start: on a Hebrew dashboard
 * Month's wide lines drew "…rterly report" and its bars "…birthday (73)". Given the title's
 * direction, the box cuts "Quarterly re…" instead; the stylesheet keeps the text on the
 * dashboard's side of it. A title that runs with the dashboard, has no letter, or sits on a
 * dashboard `hass` gives no direction for gets nothing, so it is drawn as before.
 *
 * Takes the dashboard's direction rather than `hass`, so the one reading an event's presentation
 * makes for its language mark answers this too (`buildEventPresentation`).
 *
 * @param title - The title as it is shown
 * @param dashboard - The dashboard's direction, from `dashboardDirection`
 * @returns The title's direction where it differs from the dashboard's, else undefined
 */
export function titleAgainstDashboard(
  title: string,
  dashboard: 'ltr' | 'rtl' | undefined,
): 'ltr' | 'rtl' | undefined {
  const own = titleDirection(title);
  return dashboard !== undefined && own !== undefined && own !== dashboard ? own : undefined;
}

/**
 * The mark that keeps the card's own text in its language's direction on this dashboard.
 *
 * @param language - The card's effective language
 * @param hass - Home Assistant instance
 * @returns The language's mark where the dashboard runs the other way, `''` everywhere else
 */
export function languageMark(language: string, hass?: Types.Hass | null): LanguageMark {
  return markFor(language, dashboardDirection(hass));
}

/**
 * `languageMark` for a dashboard direction already read.
 *
 * @param language - The card's effective language
 * @param dashboard - The dashboard's direction, from `dashboardDirection`
 * @returns The language's mark where the dashboard runs the other way, `''` everywhere else
 */
export function markFor(language: string, dashboard: 'ltr' | 'rtl' | undefined): LanguageMark {
  const own = languageDirection(language);
  if (dashboard === undefined || dashboard === own) return '';
  return own === 'rtl' ? RIGHT_TO_LEFT_MARK : LEFT_TO_RIGHT_MARK;
}

/**
 * A piece of the card's own text, drawn between two of its language's marks.
 *
 * For text the card lays out, tooltips among it: a browser draws a tooltip in the direction of
 * the element carrying it, so on a Hebrew dashboard an unmarked German range, "16.–22. Nov.",
 * reads ".Nov .22–.16" on hover. Anything that compares or measures by content keeps the plain
 * one, as `isolateClockReadings` does.
 *
 * @param text - Text written in the card's language
 * @param mark - From `languageMark`
 * @returns The text between two marks, or unchanged where there is no mark or no text
 */
export function inLanguageDirection(text: string, mark: LanguageMark): string {
  return mark && text ? `${mark}${text}${mark}` : text;
}

/**
 * The page's language, where a card is drawn in another: set to one of its own, or in English for want
 * of Home Assistant's. '' where it is the same, or the page names none.
 */
function pageLanguageBeside(element: HTMLElement, language: string): string {
  const page = element.ownerDocument.documentElement.lang;
  const [on, own] = [page.toLowerCase(), language.toLowerCase()];
  const same = !own || own === on || own.startsWith(`${on}-`) || on.startsWith(`${own}-`);
  return same ? '' : page;
}

/** The roots something is marked in, which are looked through again. */
const marked = new WeakSet<Element>();

/**
 * Says which language what a card or a panel draws is in, for the voice that reads it out, where that
 * is not the page's. Its own words are in the card's, and what comes from the calendars stays in the
 * page's, whose hyphens it is laid out with; nobody says which that is.
 *
 * On elements inside, since WebKit's `:lang()` doesn't see past a shadow root, and nowhere on a card
 * somebody wrote a `lang` on.
 *
 * @param host - The card, or a panel of its own
 * @param language - The language it is drawn in, or '' where it has none of its own
 * @param own - What holds its own words, a selector
 * @param given - What holds the calendars', which goes before
 */
export function markLanguage(
  host: HTMLElement,
  language: string,
  own: string,
  given: string,
): void {
  const page = host.hasAttribute('lang') ? '' : pageLanguageBeside(host, language);
  if (!page && !marked.has(host)) return;
  if (page) marked.add(host);
  else marked.delete(host);
  const root = host.shadowRoot;
  const kept = new Set(root?.querySelectorAll(given));
  for (const element of [...(root?.querySelectorAll(own) ?? []), ...kept]) {
    const words = kept.has(element) ? page : language;
    if (!page) element.removeAttribute('lang');
    else if (element.getAttribute('lang') !== words) element.setAttribute('lang', words);
  }
}

/** Marks a card: its toolbar and notices, and the days' headings among what the calendars gave. */
export const markCardLanguage = (card: HTMLElement, language: string): void =>
  markLanguage(
    card,
    language,
    'ha-card, .toolbar-heading, .grid-day-header, .content-container [role="heading"]:not(.label-name)',
    '.card-header, .content-container, .todo-view, .todo-dock',
  );
