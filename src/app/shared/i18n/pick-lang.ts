/**
 * Text of a translated `{lang: text}` map from the API: the UI language, else
 * `fallback` (usually the collection's reference language), else the first
 * non-empty value, else ''.
 */
export function pickLang(map: Record<string, string> | null | undefined, lang: string, fallback: string): string {
  if (!map) return '';
  return map[lang] || map[fallback] || Object.values(map).find((v) => !!v) || '';
}
