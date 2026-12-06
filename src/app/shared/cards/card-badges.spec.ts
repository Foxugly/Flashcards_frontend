import { TestBed } from '@angular/core/testing';

import { featureTestProviders } from '../../../testing/feature-test.testing';
import { LangBadgesComponent, StatusTagComponent } from './card-badges';

describe('StatusTagComponent', () => {
  it('shows the name with the status colour', () => {
    TestBed.configureTestingModule({ providers: featureTestProviders() });
    const fixture = TestBed.createComponent(StatusTagComponent);
    fixture.componentRef.setInput('label', 'Validé');
    fixture.componentRef.setInput('color', '#059669');
    fixture.detectChanges();
    const tag = fixture.nativeElement.querySelector('.status-tag') as HTMLElement;
    expect(tag.textContent).toContain('Validé');
    expect(tag.style.getPropertyValue('--status-color')).toBe('#059669');
  });
});

describe('LangBadgesComponent', () => {
  it('marks complete and missing languages', () => {
    TestBed.configureTestingModule({ providers: featureTestProviders() });
    const fixture = TestBed.createComponent(LangBadgesComponent);
    fixture.componentRef.setInput('complete', { fr: true, nl: false, en: true });
    fixture.detectChanges();
    const badges = [...fixture.nativeElement.querySelectorAll('.lang-badge')] as HTMLElement[];
    expect(badges.map((b) => b.textContent!.trim())).toEqual(['FR', 'NL', 'EN']);
    expect(badges.map((b) => b.classList.contains('is-missing'))).toEqual([false, true, false]);
  });
});
