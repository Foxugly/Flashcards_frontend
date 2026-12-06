import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { AuthService } from '../../core/auth/auth.service';
import { API, featureTestProviders } from '../../../testing/feature-test.testing';
import { ProfileComponent } from './profile.component';

async function setup() {
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({ providers: featureTestProviders() });
  const auth = TestBed.inject(AuthService);
  (auth as unknown as { startSession(r: unknown): void }).startSession({ access: 'a', user: { id: 1, email: 'a@x.be' } });
  const logout = vi.spyOn(auth, 'logout').mockReturnValue({ subscribe: () => undefined } as never);
  const fixture = TestBed.createComponent(ProfileComponent);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, logout, http: TestBed.inject(HttpTestingController), el: fixture.nativeElement as HTMLElement };
}

function deactivate(fixture: ReturnType<typeof TestBed.createComponent>, el: HTMLElement, password: string) {
  (el.querySelector('.deactivate-open button') as HTMLButtonElement).click();
  fixture.detectChanges();
  const input = el.querySelector('#deactivate-password') as HTMLInputElement;
  input.value = password;
  input.dispatchEvent(new Event('input'));
  fixture.detectChanges();
  (el.querySelector('.deactivate-confirm button') as HTMLButtonElement).click();
}

describe('Profile — deactivation', () => {
  it('deactivates with the password, then signs out', async () => {
    const { fixture, http, logout, el } = await setup();
    expect(el.textContent).toContain('Désactiver mon compte');
    deactivate(fixture, el, 'pw-123456789012');
    const req = http.expectOne(`${API}/api/v1/auth/me/deactivate/`);
    expect(req.request.body).toEqual({ current_password: 'pw-123456789012' });
    req.flush(null, { status: 204, statusText: 'No Content' });
    await fixture.whenStable();
    expect(logout).toHaveBeenCalled();
  });

  it('explains that an owner must transfer first', async () => {
    const { fixture, http, el } = await setup();
    deactivate(fixture, el, 'x');
    http
      .expectOne(`${API}/api/v1/auth/me/deactivate/`)
      .flush({ code: 'owner_must_transfer', detail: 'x' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Transférez d\'abord');
  });
});
