export interface AvailableLanguage {
  code: 'fr' | 'nl' | 'en';
  nativeName: string;
}

/** Flashcards ships fr (default) + nl + en (Renaud's choice; the fleet standard lists 5). */
export const AVAILABLE_LANGUAGES: AvailableLanguage[] = [
  { code: 'fr', nativeName: 'Français' },
  { code: 'nl', nativeName: 'Nederlands' },
  { code: 'en', nativeName: 'English' },
];

export type LanguageCode = AvailableLanguage['code'];
