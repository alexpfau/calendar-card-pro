/**
 * Every card language's to-do strings, for the tests, the gates and the build's checks.
 *
 * **Neither the card nor `todos.js` imports this module.** `todos.js` holds English
 * (`src/todos/strings.ts`) and reads any other language from the card's language file, which the
 * card hands it (`card-language-files.ts`); importing this would put every table back into
 * `todos.js`, which `check:bundle` fails. Each file holds every key of `en.json`; until the strings
 * are translated, a language holds the English. `check:i18n` holds the set of files, and this
 * registry, to the card's languages.
 */

import ar from './ar.json';
import bg from './bg.json';
import ca from './ca.json';
import cs from './cs.json';
import da from './da.json';
import de from './de.json';
import el from './el.json';
import enGB from './en-GB.json';
import en from './en.json';
import es from './es.json';
import et from './et.json';
import eu from './eu.json';
import fi from './fi.json';
import fr from './fr.json';
import he from './he.json';
import hr from './hr.json';
import hu from './hu.json';
import is from './is.json';
import it from './it.json';
import ja from './ja.json';
import ko from './ko.json';
import lt from './lt.json';
import lv from './lv.json';
import nb from './nb.json';
import nl from './nl.json';
import nn from './nn.json';
import pl from './pl.json';
import pt from './pt.json';
import ro from './ro.json';
import ru from './ru.json';
import sk from './sk.json';
import sl from './sl.json';
import srLatn from './sr-Latn.json';
import sr from './sr.json';
import sv from './sv.json';
import th from './th.json';
import tr from './tr.json';
import uk from './uk.json';
import vi from './vi.json';
import zhCN from './zh-CN.json';
import zhTW from './zh-TW.json';
import type { TodoStrings } from '../../todos/strings';

/** Every language's to-do strings, by the lowercase code the card's languages use. */
export const TODO_LANGUAGE_STRINGS: Readonly<Record<string, TodoStrings>> = {
  ar: ar,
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
  eu: eu,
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
