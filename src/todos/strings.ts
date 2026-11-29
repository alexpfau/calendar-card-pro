/**
 * The to-do strings, in every card language, inside `todos.js` alone (spec §19.2): a card with
 * lists downloads all of them once, and a card without lists none. Each file holds every key of
 * `en.json`; until the strings are translated, every language holds the English, and
 * `check:i18n` holds the set of files to the card's languages.
 */

import bg from '../translations/todos/bg.json';
import ca from '../translations/todos/ca.json';
import cs from '../translations/todos/cs.json';
import da from '../translations/todos/da.json';
import de from '../translations/todos/de.json';
import el from '../translations/todos/el.json';
import enGB from '../translations/todos/en-GB.json';
import en from '../translations/todos/en.json';
import es from '../translations/todos/es.json';
import et from '../translations/todos/et.json';
import fi from '../translations/todos/fi.json';
import fr from '../translations/todos/fr.json';
import he from '../translations/todos/he.json';
import hr from '../translations/todos/hr.json';
import hu from '../translations/todos/hu.json';
import is from '../translations/todos/is.json';
import it from '../translations/todos/it.json';
import ja from '../translations/todos/ja.json';
import ko from '../translations/todos/ko.json';
import lt from '../translations/todos/lt.json';
import lv from '../translations/todos/lv.json';
import nb from '../translations/todos/nb.json';
import nl from '../translations/todos/nl.json';
import nn from '../translations/todos/nn.json';
import pl from '../translations/todos/pl.json';
import pt from '../translations/todos/pt.json';
import ro from '../translations/todos/ro.json';
import ru from '../translations/todos/ru.json';
import sk from '../translations/todos/sk.json';
import sl from '../translations/todos/sl.json';
import srLatn from '../translations/todos/sr-Latn.json';
import sr from '../translations/todos/sr.json';
import sv from '../translations/todos/sv.json';
import th from '../translations/todos/th.json';
import tr from '../translations/todos/tr.json';
import uk from '../translations/todos/uk.json';
import vi from '../translations/todos/vi.json';
import zhCN from '../translations/todos/zh-CN.json';
import zhTW from '../translations/todos/zh-TW.json';

/** The to-do strings of one language; a plural set holds the categories its language reaches. */
export type TodoStrings = {
  readonly [K in keyof typeof en]: (typeof en)[K] extends string
    ? string
    : Readonly<Record<string, string>>;
};

/** Every language's strings, by the lowercase code `localize.ts` registers the card's under. */
export const TODO_STRINGS: Readonly<Record<string, TodoStrings>> = {
  bg: bg,
  ca: ca,
  cs: cs,
  da: da,
  de: de,
  el: el,
  'en-gb': enGB,
  en: en,
  es: es,
  et: et,
  fi: fi,
  fr: fr,
  he: he,
  hr: hr,
  hu: hu,
  is: is,
  it: it,
  ja: ja,
  ko: ko,
  lt: lt,
  lv: lv,
  nb: nb,
  nl: nl,
  nn: nn,
  pl: pl,
  pt: pt,
  ro: ro,
  ru: ru,
  sk: sk,
  sl: sl,
  'sr-latn': srLatn,
  sr: sr,
  sv: sv,
  th: th,
  tr: tr,
  uk: uk,
  vi: vi,
  'zh-cn': zhCN,
  'zh-tw': zhTW,
};

/**
 * The to-do strings in a card language: its own, else its base language's, else English.
 *
 * @param language - A card language code, any case
 * @returns The strings
 */
export function todoStrings(language: string): TodoStrings {
  const code = language.toLowerCase();
  return TODO_STRINGS[code] ?? TODO_STRINGS[code.split('-')[0]] ?? en;
}
