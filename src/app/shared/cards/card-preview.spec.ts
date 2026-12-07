import { TestBed } from '@angular/core/testing';

import { featureTestProviders } from '../../../testing/feature-test.testing';
import { CardPreviewComponent, CardPreviewData, previewOf } from './card-preview';

const DATA: CardPreviewData = {
  code: 'WP-01',
  category: 'Exclus',
  level: 3,
  imageUrl: null,
  title: 'Quand entre le remplaçant ?',
  content: '',
  options: [
    { text: 'Après 18 s', correct: false },
    { text: 'Immédiatement', correct: true },
  ],
  explanation: 'Parce que.',
  sanction: 'Exclu pour le match',
  reference: 'Art. 17.4.1',
};

function render(data = DATA) {
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({
    providers: featureTestProviders(),
  });
  const fixture = TestBed.createComponent(CardPreviewComponent);
  fixture.componentRef.setInput('data', data);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('previewOf', () => {
  it('takes the language texts, falling back to the reference language', () => {
    const model = {
      code: 'WP-01', category: 1, level: 2, reference: 'Art. 1', image_prompt: '',
      texts: { fr: { title: 'Q fr', content: '', explanation: 'E fr', sanction: 'S fr' }, nl: { title: 'Q nl', content: '', explanation: '', sanction: '' } },
      answers: [{ id: 1, is_correct: true, texts: { fr: { text: 'Oui' }, nl: { text: '' } } }],
    };
    const p = previewOf(model, 'nl', 'fr', 'Cat', null);
    expect(p.title).toBe('Q nl');
    expect(p.explanation).toBe('E fr');
    expect(p.options).toEqual([{ text: 'Oui', correct: true }]);
    expect(p.reference).toBe('Art. 1');
  });
});

describe('CardPreviewComponent', () => {
  it('the front shows the card and its options without giving the answer away', () => {
    const { el } = render();
    expect(el.textContent).toContain('WP-01');
    expect(el.textContent).toContain('Quand entre le remplaçant ?');
    expect(el.querySelectorAll('.preview-option').length).toBe(2);
    expect(el.querySelector('.is-correct')).toBeNull();
    expect(el.textContent).not.toContain('Parce que.');
    expect(el.textContent).not.toContain('Art. 17.4.1');
  });

  it('choosing an option turns the card: right answer, explanation, sanction, reference', () => {
    const { fixture, el } = render();
    (el.querySelectorAll('.preview-option')[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('.card-preview')?.classList).toContain('is-back');
    expect(el.querySelector('.preview-verdict')?.classList).toContain('is-wrong');
    expect(el.querySelector('.preview-answer')?.textContent).toContain('Immédiatement');
    expect(el.textContent).toContain('Parce que.');
    expect(el.textContent).toContain('Exclu pour le match');
    expect(el.textContent).toContain('Art. 17.4.1');
    (el.querySelector('.preview-again') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelector('.card-preview')?.classList).not.toContain('is-back');
  });

  it('follows the data it is given (live preview)', () => {
    const { fixture, el } = render();
    fixture.componentRef.setInput('data', { ...DATA, title: 'Nouveau titre' });
    fixture.detectChanges();
    expect(el.textContent).toContain('Nouveau titre');
  });
});

describe('CardPreviewComponent with the Recto / Verso switch', () => {
  it('shows the back without answering (no verdict), and the front again', () => {
    localStorage.setItem('lang', 'fr');
    TestBed.configureTestingModule({ providers: featureTestProviders() });
    const fixture = TestBed.createComponent(CardPreviewComponent);
    fixture.componentRef.setInput('data', DATA);
    fixture.componentRef.setInput('sideSwitch', true);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const tabs = el.querySelectorAll('.preview-sides button');
    expect(tabs.length).toBe(2);
    (tabs[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Parce que.');
    expect(el.textContent).toContain('Art. 17.4.1');
    expect(el.querySelector('.preview-verdict')).toBeNull();
    expect(tabs[1].getAttribute('aria-pressed')).toBe('true');
    (tabs[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el.querySelectorAll('.preview-option').length).toBe(2);
  });

  it('without the switch there are no tabs (the modal plays like a player)', () => {
    const { el } = render();
    expect(el.querySelector('.preview-sides')).toBeNull();
  });
});
