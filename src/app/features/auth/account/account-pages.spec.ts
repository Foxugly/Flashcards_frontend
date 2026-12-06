import { HttpTestingController } from '@angular/common/http/testing';
import { Component, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';

import { LanguageService } from '../../../core/i18n/language.service';
import { API, featureTestProviders } from '../../../../testing/feature-test.testing';
import { ConfirmEmailComponent } from './confirm-email.component';
import { ForgotPasswordComponent } from './forgot-password.component';
import { RegisterComponent } from './register.component';
import { ResetPasswordComponent } from './reset-password.component';

@Component({ template: '' })
class Stub {}

beforeEach(() => localStorage.setItem('lang', 'fr'));

async function setup<T>(component: Type<T>, url: string) {
  TestBed.configureTestingModule({
    providers: featureTestProviders([
      { path: 'register', component: RegisterComponent },
      { path: 'forgot-password', component: ForgotPasswordComponent },
      { path: ':lang/confirm/:key', component: ConfirmEmailComponent },
      { path: ':lang/reset/:key', component: ResetPasswordComponent },
      { path: 'login', component: Stub },
    ]),
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, component);
  const fixture = harness.fixture as ComponentFixture<unknown>;
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, http: TestBed.inject(HttpTestingController) };
}

function type(fixture: ComponentFixture<unknown>, selector: string, value: string) {
  const input = fixture.nativeElement.querySelector(selector) as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

function submit(fixture: ComponentFixture<unknown>) {
  fixture.detectChanges();
  (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
}

async function settle(fixture: ComponentFixture<unknown>) {
  await fixture.whenStable();
  fixture.detectChanges();
}

describe('RegisterComponent', () => {
  it('posts the form with the UI language and always shows « check your mailbox »', async () => {
    const { fixture, http } = await setup(RegisterComponent, '/register');
    type(fixture, '#reg-email', 'ann@x.be');
    type(fixture, '#reg-first-name', 'Ann');
    type(fixture, '#reg-password', 'a-long-enough-password');
    type(fixture, '#reg-password2', 'a-long-enough-password');
    submit(fixture);
    const req = http.expectOne(`${API}/api/v1/auth/register/`);
    expect(req.request.body).toEqual({
      email: 'ann@x.be',
      first_name: 'Ann',
      last_name: '',
      password: 'a-long-enough-password',
      ui_language: 'fr',
    });
    req.flush({ detail: 'ok' }, { status: 201, statusText: 'Created' });
    await settle(fixture);
    expect(fixture.nativeElement.textContent).toContain('Consultez votre boîte mail');
  });

  it('explains the password rules when the server refuses the password', async () => {
    const { fixture, http } = await setup(RegisterComponent, '/register');
    type(fixture, '#reg-email', 'ann@x.be');
    type(fixture, '#reg-password', 'short-pwd12');
    type(fixture, '#reg-password2', 'short-pwd12');
    submit(fixture);
    http
      .expectOne(`${API}/api/v1/auth/register/`)
      .flush({ code: 'invalid_password', detail: 'x' }, { status: 400, statusText: 'Bad Request' });
    await settle(fixture);
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('12 caractères minimum');
    expect(text).toContain('adresse e-mail');
    expect(text).not.toContain('Une erreur est survenue');
  });

  it('refuses two different passwords without calling the API', async () => {
    const { fixture, http } = await setup(RegisterComponent, '/register');
    type(fixture, '#reg-email', 'ann@x.be');
    type(fixture, '#reg-password', 'a-long-enough-password');
    type(fixture, '#reg-password2', 'another-password-1');
    submit(fixture);
    http.expectNone(`${API}/api/v1/auth/register/`);
    await settle(fixture);
    expect(fixture.nativeElement.textContent).toContain('Les mots de passe ne correspondent pas');
  });

  it('password fields use new-password and no placeholder', async () => {
    const { fixture } = await setup(RegisterComponent, '/register');
    const pwd = fixture.nativeElement.querySelector('#reg-password') as HTMLInputElement;
    expect(pwd.getAttribute('autocomplete')).toBe('new-password');
    expect(pwd.getAttribute('placeholder')).toBeNull();
  });
});

describe('ForgotPasswordComponent', () => {
  it('posts the email and shows the neutral confirmation', async () => {
    const { fixture, http } = await setup(ForgotPasswordComponent, '/forgot-password');
    type(fixture, '#forgot-email', 'ann@x.be');
    submit(fixture);
    http.expectOne(`${API}/api/v1/auth/password/reset/`).flush({ detail: 'ok' });
    await settle(fixture);
    expect(fixture.nativeElement.textContent).toContain('Si un compte existe');
  });
});

describe('ConfirmEmailComponent', () => {
  it('takes the language from the link and asks the password', async () => {
    const { fixture, http } = await setup(ConfirmEmailComponent, '/nl/confirm/MQ-abc');
    expect(TestBed.inject(LanguageService).activeLang()).toBe('nl');
    type(fixture, '#confirm-password', 'a-long-enough-password');
    submit(fixture);
    const req = http.expectOne(`${API}/api/v1/auth/confirm/`);
    expect(req.request.body).toEqual({ key: 'MQ-abc', password: 'a-long-enough-password' });
    req.flush({ detail: 'ok' });
    await settle(fixture);
    expect(fixture.nativeElement.querySelector('a[href="/login"]')).not.toBeNull();
  });

  it('shows the invalid-link message with a resend form', async () => {
    const { fixture, http } = await setup(ConfirmEmailComponent, '/fr/confirm/bad');
    type(fixture, '#confirm-password', 'x');
    submit(fixture);
    http
      .expectOne(`${API}/api/v1/auth/confirm/`)
      .flush({ code: 'invalid_key', detail: 'x' }, { status: 400, statusText: 'Bad Request' });
    await settle(fixture);
    expect(fixture.nativeElement.textContent).toContain('Ce lien est invalide ou a expiré');
    expect(fixture.nativeElement.querySelector('#resend-email')).not.toBeNull();
  });
});

describe('ResetPasswordComponent', () => {
  it('posts the key and the new password', async () => {
    const { fixture, http } = await setup(ResetPasswordComponent, '/en/reset/MQ-k');
    type(fixture, '#reset-password', 'a-long-enough-password');
    type(fixture, '#reset-password2', 'a-long-enough-password');
    submit(fixture);
    const req = http.expectOne(`${API}/api/v1/auth/password/reset/confirm/`);
    expect(req.request.body).toEqual({ key: 'MQ-k', new_password: 'a-long-enough-password' });
    req.flush({ detail: 'ok' });
    await settle(fixture);
    expect(fixture.nativeElement.querySelector('a[href="/login"]')).not.toBeNull();
  });
});
