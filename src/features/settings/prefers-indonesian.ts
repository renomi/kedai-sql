/**
 * Returns whether Indonesian (`id`) outranks English (`en`) in the browser's language list, ignoring unsupported
 * languages.
 */
export const prefersIndonesian = (languages: readonly string[]): boolean =>
  languages.map((tag) => tag.toLowerCase().split('-')[0]).find((language) => language === 'id' || language === 'en') ===
  'id'
