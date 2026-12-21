/**
 * The starters Home Assistant offers under By entity, named in the user's language (backlog item
 * 897).
 *
 * Home Assistant (2026.6 and later) calls `getEntitySuggestion` synchronously when an entity is
 * picked, once per entity: `hui-suggestion-picker` memoizes the answer on the entity id alone. It
 * draws each label after the card's name, verbatim, and reads it again whenever it draws, which it
 * does on every new `hass`. The card holds English and loads every other language from a file of
 * its own (`card-language-files.ts`), so a language whose file is not in yet is named in English
 * and its file asked for, and once it is in the labels are renamed in place, to show on Home
 * Assistant's next draw. Home Assistant keys a suggestion by its configuration, never its label, so
 * a renamed one stays the same suggestion. The previews under the labels are cards in that language
 * and ask for the same file.
 */

import { cardLanguageReady, loadCardLanguage } from './card-language-files';
import { getEffectiveLanguage, getTranslations } from './localize';
import * as Config from '../config/config';
import type * as Types from '../config/types';
import * as Helpers from '../utils/helpers';

/**
 * Names each starter from a language's strings, English where the card does not hold it yet.
 *
 * @param language - Effective language code
 * @returns The name for each starter's key
 */
function namesIn(language: string): (key: Config.StarterName) => string {
  const strings = getTranslations(language);
  return (key) => strings[key];
}

/**
 * Home Assistant's By entity hook: `Config.getEntitySuggestion`, named in the user's language.
 *
 * @param hass - Home Assistant, treated as possibly malformed
 * @param entityId - The entity picked
 * @returns The starters, or `null` for an entity they do not start from
 */
export function entitySuggestion(
  hass: Types.Hass | null | undefined,
  entityId: string,
): Types.EntitySuggestion[] | null {
  const locale = Helpers.isConfigBlock(hass) ? hass.locale : undefined;
  const language = getEffectiveLanguage(
    undefined,
    Helpers.isConfigBlock(locale) && typeof locale.language === 'string' ? locale : undefined,
  );
  const suggestions = Config.getEntitySuggestion(hass, entityId, namesIn(language));
  if (suggestions && !cardLanguageReady(language)) {
    void loadCardLanguage(language).then(() => {
      const renamed = Config.getEntitySuggestion(hass, entityId, namesIn(language));
      if (renamed?.length !== suggestions.length) return;
      renamed.forEach(({ label }, index) => (suggestions[index].label = label));
    });
  }
  return suggestions;
}
