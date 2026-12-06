import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { API, featureTestProviders } from '../../../testing/feature-test.testing';
import { AccountsComponent } from './accounts.component';

const URL = `${API}/api/v1/admin/users/`;
const ANN = { id: 4, email: 'ann@x.be', first_name: 'Ann', last_name: '', email_confirmed: true, is_active: true, is_superuser: false, max_collections: 0, owned_collections: 0 };

async function setup() {
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({ providers: featureTestProviders() });
  const fixture = TestBed.createComponent(AccountsComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, http: TestBed.inject(HttpTestingController) };
}

const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;

describe('AccountsComponent', () => {
  it('searches by email and shows usage', async () => {
    const { fixture, http } = await setup();
    http.expectOne((r) => r.url === URL).flush({ count: 0, next: null, previous: null, results: [] });
    const input = el(fixture).querySelector('#accounts-search') as HTMLInputElement;
    input.value = 'ann';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (el(fixture).querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    const req = http.expectOne((r) => r.url === URL);
    expect(req.request.params.get('q')).toBe('ann');
    req.flush({ count: 1, next: null, previous: null, results: [ANN] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el(fixture).textContent).toContain('ann@x.be');
    expect(el(fixture).textContent).toContain('0 / 0');
  });

  it('saves a new limit', async () => {
    const { fixture, http } = await setup();
    http.expectOne((r) => r.url === URL).flush({ count: 1, next: null, previous: null, results: [ANN] });
    await fixture.whenStable();
    fixture.detectChanges();
    const input = el(fixture).querySelector('#limit-4') as HTMLInputElement;
    input.value = '2';
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const req = http.expectOne(`${URL}4/`);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ max_collections: 2 });
  });

  it('reactivates a deactivated account', async () => {
    const { fixture, http } = await setup();
    http.expectOne((r) => r.url === URL).flush({ count: 1, next: null, previous: null, results: [{ ...ANN, is_active: false }] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el(fixture).textContent).toContain('Désactivé');
    (el(fixture).querySelector('.account-reactivate button') as HTMLButtonElement).click();
    const req = http.expectOne(`${URL}4/`);
    expect(req.request.body).toEqual({ is_active: true });
  });
});
