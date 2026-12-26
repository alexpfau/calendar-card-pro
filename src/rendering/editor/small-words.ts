/**
 * The words of a search that say nothing about what is looked for (backlog item 764): "font size of
 * the day" asks for a font size and a day. Folded as `search.ts` › `fold` folds a query.
 */

/** Per language, those that only join others or ask. Japanese and Korean write theirs onto the word before. */
const SMALL_WORDS: Readonly<Record<string, string>> = {
  en: 'a an the of to in on at for from by with and or as is are be it its my your our i me we you how what where when who which that this these can do does want need make set change show only per every each after before until than',
  de: 'der die das den dem des ein eine einen einem einer eines von vom zu zum zur in im an am auf fur aus bei mit und oder als ist sind sein es mein meine meinen dein ich mich wir wie was wo wann wer welche dass dieser diese dieses kann will andern pro jede jeden nach vor bis nur',
  es: 'el la los las un una unos unas de del a al en por para con y o como es son mi mis tu su yo que cual donde cuando quien se cambiar cada despues antes hasta solo',
  et: 'ja voi on ei see minu mu kuidas mis kus millal kes kui kas ma muuta iga parast enne kuni ainult',
  eu: 'eta edo da dira bat nire nola zer non noiz nor zein hau hori aldatu bakoitza ondoren aurretik arte bakarrik',
  it: 'il lo la i gli le l un uno una di del dello della dei degli delle d a al alla ai alle in nel nella su sul sulla per con e o come che cosa dove quando chi mio mia miei cambiare ogni dopo prima fino solo',
  lt: 'ir ar yra mano kaip kas kur kada kuris su be is i ant uz po pries iki per kiekvienas tik keisti',
  lv: 'un vai ir mans mana ka kas kur kad kurs ar bez no uz pie pec pirms lidz par katrs tikai mainit',
  nb: 'en ei et den det de av til i pa for fra ved med og eller som er min mitt mine jeg hvordan hva hvor nar hvem hvilken endre hver etter til bare',
  pl: 'i oraz lub albo jest sa moj moja moje jak co gdzie kiedy kto ktory z ze w we na do od po przed dla o u zmienic kazdy tylko',
  sk: 'a alebo je su moj moja moje ako co kde kedy kto ktory z zo v vo na do od po pred pre o u zmenit kazdy iba len',
  sv: 'en ett den det de av till i pa for fran vid med och eller som ar min mitt mina jag hur vad var nar vem vilken andra varje efter innan bara',
};

/**
 * The words of a query that name what is looked for: without the small ones of the editor's language
 * and of English, whose labels a search reads too, and without numbers ("after 5 minutes").
 *
 * @param terms - The query's folded words
 * @param language - The editor's language
 * @returns The words left, or all of them where none would be
 */
export function tellingWords(
  terms: ReadonlyArray<string>,
  language: string,
): ReadonlyArray<string> {
  const base = language.toLowerCase().split(/[-_]/)[0];
  const small = new Set(`${SMALL_WORDS.en} ${SMALL_WORDS[base] ?? ''}`.split(' '));
  // "to do" and "to dos" are one word with a hyphen in it.
  const todo = (at: number): boolean => terms[at] === 'to' && /^dos?$/.test(terms[at + 1] ?? '');
  const left = terms.filter(
    (term, at) => todo(at) || todo(at - 1) || !(small.has(term) || /^\d+$/.test(term)),
  );
  return left.length > 0 ? left : terms;
}

/** Two hours with something between them: "8 to 18", "8:00-18:00", "7 am – 9 pm", "8 bis 18 Uhr". */
const HOURS =
  /^\D{0,8}?(\d{1,2})(?:[:.]\d\d)?\s*(?:h|uhr|am|pm|時|시)?\s*(?:[-–—〜~]|\s(?:to|till?|until|bis|a|al?|alle|kuni|iki|lidz|līdz|do|etik)\s|から|부터)\s*(\d{1,2})(?:[:.]\d\d)?\s*(?:h|uhr|am|pm|o['’]?clock|時|시)?(?:まで|까지)?$/iu;

/**
 * Whether a query is a stretch of the day, which names Grid's first and last hour.
 *
 * @param query - As typed
 * @returns `true` where it is
 */
export function isHours(query: string): boolean {
  const found = HOURS.exec(query.trim());
  return found !== null && Number(found[1]) <= 24 && Number(found[2]) <= 24;
}
