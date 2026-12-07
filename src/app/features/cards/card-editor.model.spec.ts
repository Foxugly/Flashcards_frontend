import type { CardDetail } from '../../api';
import { cardPatch, emptyModel, fullImagePrompt, modelFromDetail, newCardPayload } from './card-editor.model';

const LANGS = ['fr', 'nl', 'en'];

const DETAIL = {
  id: 1,
  code: 'WP-001',
  category: 7,
  level: 1,
  reference: 'Art. 1',
  translations: { fr: { title: 'Faute', content: 'Texte', explanation: '', sanction: 'Exclu' } },
  answers: [
    { id: 10, is_correct: true, sort_order: 1, translations: { fr: { text: 'Oui' } } },
    { id: 11, is_correct: false, sort_order: 2, translations: { fr: { text: 'Non' } } },
  ],
} as unknown as CardDetail;

describe('card editor model', () => {
  it('fills every collection language, even missing ones', () => {
    const m = modelFromDetail(DETAIL, LANGS);
    expect(m.texts['nl']).toEqual({ title: '', content: '', explanation: '', sanction: '' });
    expect(m.texts['fr'].sanction).toBe('Exclu');
    expect(m.reference).toBe('Art. 1');
    expect(m.answers[0].texts['en']).toEqual({ text: '' });
  });

  it('an untouched model produces an empty patch', () => {
    expect(cardPatch(modelFromDetail(DETAIL, LANGS), modelFromDetail(DETAIL, LANGS))).toEqual({});
  });

  it('sends only the changed languages and fields', () => {
    const base = modelFromDetail(DETAIL, LANGS);
    const edited = modelFromDetail(DETAIL, LANGS);
    edited.texts['nl'].title = 'Fout';
    edited.level = 2;
    expect(cardPatch(base, edited)).toEqual({ level: 2, translations: { nl: { title: 'Fout' } } });
  });

  it('sends the full answer list when any answer changed, with ids and new rows', () => {
    const base = modelFromDetail(DETAIL, LANGS);
    const edited = modelFromDetail(DETAIL, LANGS);
    edited.answers[1].is_correct = true;
    edited.answers.push({ id: null, is_correct: false, texts: { fr: { text: 'Peut-être' }, nl: { text: '' }, en: { text: '' } } });
    const patch = cardPatch(base, edited);
    expect(patch.answers).toEqual([
      { id: 10, is_correct: true, sort_order: 1, translations: { fr: { text: 'Oui' }, nl: { text: '' }, en: { text: '' } } },
      { id: 11, is_correct: true, sort_order: 2, translations: { fr: { text: 'Non' }, nl: { text: '' }, en: { text: '' } } },
      { is_correct: false, sort_order: 3, translations: { fr: { text: 'Peut-être' }, nl: { text: '' }, en: { text: '' } } },
    ]);
  });

  it('sends a changed rule reference and sanction', () => {
    const base = modelFromDetail(DETAIL, LANGS);
    const edited = modelFromDetail(DETAIL, LANGS);
    edited.reference = 'Art. 2';
    edited.texts['nl'].sanction = 'Uitsluiting';
    expect(cardPatch(base, edited)).toEqual({ reference: 'Art. 2', translations: { nl: { sanction: 'Uitsluiting' } } });
  });

  it('reordering answers changes their sort_order', () => {
    const base = modelFromDetail(DETAIL, LANGS);
    const edited = modelFromDetail(DETAIL, LANGS);
    edited.answers.reverse();
    expect(cardPatch(base, edited).answers!.map((a) => [a.id, a.sort_order])).toEqual([[11, 1], [10, 2]]);
  });

  it('a new card payload keeps non-empty texts only', () => {
    const m = emptyModel(LANGS);
    m.texts['fr'].title = 'Nouvelle';
    m.answers[0].texts['fr'].text = 'Oui';
    m.answers[0].is_correct = true;
    expect(newCardPayload(m)).toEqual({
      category_id: null,
      level: 1,
      reference: '',
      image_prompt: '',
      translations: { fr: { title: 'Nouvelle' } },
      answers: [{ is_correct: true, sort_order: 1, translations: { fr: { text: 'Oui' } } }],
    });
  });
});

describe('fullImagePrompt', () => {
  const labels = { scene: 'Scène à illustrer', avoid: 'À éviter' };

  it('joins the guidelines, the scene and what to avoid', () => {
    expect(fullImagePrompt(' Deux joueurs. ', 'Style BD.', 'Pas de texte.', labels)).toBe(
      'Style BD.\n\n**Scène à illustrer**\n\nDeux joueurs.\n\n**À éviter**\n\nPas de texte.',
    );
  });

  it('skips empty parts', () => {
    expect(fullImagePrompt('Scène', '', '  ', labels)).toBe('**Scène à illustrer**\n\nScène');
  });
});
