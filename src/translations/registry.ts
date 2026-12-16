/* eslint-disable import-x/order -- the annotated language list below is separated by a blank line on purpose; see the comment above it. */
/**
 * Every card language's strings, for the tests, the gates and the build's checks.
 *
 * **The card does not import this module.** It holds English (`localize.ts`) and loads any other
 * language from a file of its own the build writes from the JSON on disk
 * (`card-language-files.ts`), so importing this from the card would put every table back on every
 * dashboard load; `check:bundle` fails when a translated string turns up inside the card. Adding a
 * language still needs an import and an entry here, under a lowercase key, which `check:i18n`
 * asks for: a file nothing registers here is a language no test reads.
 */

import { type CardLanguage } from './language-codes';

import arTranslations from './languages/ar.json';
import bgTranslations from './languages/bg.json';
import caTranslations from './languages/ca.json';
import csTranslations from './languages/cs.json';
import daTranslations from './languages/da.json';
import deTranslations from './languages/de.json';
import elTranslations from './languages/el.json';
import enGBTranslations from './languages/en-GB.json';
import enTranslations from './languages/en.json';
import esTranslations from './languages/es.json';
import etTranslations from './languages/et.json';
import euTranslations from './languages/eu.json';
import fiTranslations from './languages/fi.json';
import frTranslations from './languages/fr.json';
import heTranslations from './languages/he.json';
import hrTranslations from './languages/hr.json';
import huTranslations from './languages/hu.json';
import isTranslations from './languages/is.json';
import itTranslations from './languages/it.json';
import jaTranslations from './languages/ja.json';
import koTranslations from './languages/ko.json';
import ltTranslations from './languages/lt.json';
import lvTranslations from './languages/lv.json';
import nbTranslations from './languages/nb.json';
import nlTranslations from './languages/nl.json';
import nnTranslations from './languages/nn.json';
import plTranslations from './languages/pl.json';
import ptTranslations from './languages/pt.json';
import roTranslations from './languages/ro.json';
import ruTranslations from './languages/ru.json';
import skTranslations from './languages/sk.json';
import slTranslations from './languages/sl.json';
import srTranslations from './languages/sr.json';
import srLatnTranslations from './languages/sr-Latn.json';
import svTranslations from './languages/sv.json';
import thTranslations from './languages/th.json';
import trTranslations from './languages/tr.json';
import ukTranslations from './languages/uk.json';
import viTranslations from './languages/vi.json';
import zhCNTranslations from './languages/zh-CN.json';
import zhTWTranslations from './languages/zh-TW.json';
import type { CardTranslations } from './localize';

/**
 * Every card language's strings, keyed by the lowercase code lookups use.
 *
 * `satisfies` holds the keys to `CARD_LANGUAGES`: a key missing here, or one not in the list,
 * fails `tsc`.
 */
export const CARD_LANGUAGE_STRINGS: Readonly<Record<string, CardTranslations>> = {
  ar: arTranslations,
  bg: bgTranslations,
  cs: csTranslations,
  ca: caTranslations,
  da: daTranslations,
  de: deTranslations,
  el: elTranslations,
  en: enTranslations,
  'en-gb': enGBTranslations,
  es: esTranslations,
  et: etTranslations,
  eu: euTranslations,
  fi: fiTranslations,
  fr: frTranslations,
  he: heTranslations,
  hr: hrTranslations,
  hu: huTranslations,
  is: isTranslations,
  it: itTranslations,
  ja: jaTranslations,
  ko: koTranslations,
  lt: ltTranslations,
  lv: lvTranslations,
  nb: nbTranslations,
  nl: nlTranslations,
  nn: nnTranslations,
  pl: plTranslations,
  pt: ptTranslations,
  ro: roTranslations,
  ru: ruTranslations,
  sl: slTranslations,
  sk: skTranslations,
  sr: srTranslations,
  'sr-latn': srLatnTranslations,
  sv: svTranslations,
  uk: ukTranslations,
  vi: viTranslations,
  th: thTranslations,
  tr: trTranslations,
  'zh-cn': zhCNTranslations,
  'zh-tw': zhTWTranslations,
} satisfies Record<CardLanguage, CardTranslations>;
