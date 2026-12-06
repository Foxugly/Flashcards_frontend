import { pickLang } from './pick-lang';

describe('pickLang', () => {
  it('prefers the UI language', () => expect(pickLang({ fr: 'A', nl: 'B' }, 'nl', 'fr')).toBe('B'));
  it('falls back to the given language', () => expect(pickLang({ fr: 'A' }, 'nl', 'fr')).toBe('A'));
  it('then to the first non-empty value', () => expect(pickLang({ en: '', nl: 'B' }, 'fr', 'fr')).toBe('B'));
  it('returns an empty string for an empty or missing map', () => {
    expect(pickLang({}, 'fr', 'fr')).toBe('');
    expect(pickLang(undefined, 'fr', 'fr')).toBe('');
  });
});
