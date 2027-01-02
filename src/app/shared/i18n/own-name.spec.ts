import { nameIn, renamed } from './own-name';

const BALL = { name: 'Ballon', names: { nl: 'Bal' } };

describe('names given by the owner', () => {
  it('shows the translation, else the name', () => {
    expect(['nl', 'en', 'fr'].map((l) => nameIn(BALL, l))).toEqual(['Bal', 'Ballon', 'Ballon']);
    expect(nameIn({ name: 'Ballon' }, 'nl')).toBe('Ballon');
  });

  it('typed in the reference language, it is the name; in another, a translation', () => {
    expect(renamed(BALL, 'fr', 'fr', 'Balle')).toEqual({ name: 'Balle' });
    expect(renamed(BALL, 'en', 'fr', 'Ball')).toEqual({ names: { nl: 'Bal', en: 'Ball' } });
    // A preset is written in French: in a Dutch collection its Dutch name is a translation too.
    expect(renamed(BALL, 'nl', 'nl', 'De bal')).toEqual({ names: { nl: 'De bal' } });
  });

  it('changes nothing when what is shown is typed again', () => {
    expect(renamed(BALL, 'nl', 'fr', 'Bal')).toEqual({});
    expect(renamed(BALL, 'en', 'fr', 'Ballon')).toEqual({});
  });
});
