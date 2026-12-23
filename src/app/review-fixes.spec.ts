/** Regression tests for the final whole-branch review (2026-12-06). */
import { HttpTestingController } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';

import { AuthService } from './core/auth/auth.service';
import { API, featureTestProviders } from '../testing/feature-test.testing';
import { WP_CATEGORIES, loadedContext } from '../testing/collection-context.testing';
import { CollectionContext } from './core/api/collection-context';
import { CardEditorComponent } from './features/cards/card-editor.component';
import { ConfirmEmailComponent } from './features/auth/account/confirm-email.component';
import { ProfileComponent } from './features/profile/profile.component';
import { CategoriesSettingsComponent } from './features/settings/categories-settings.component';
import { StatusesSettingsComponent } from './features/settings/statuses-settings.component';
import { TurnstileController } from './shared/turnstile/turnstile';

@Component({ template: '' })
class Stub {}

const BASE = `${API}/api/v1/collections/wp`;
const el = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;

beforeEach(() => localStorage.setItem('lang', 'fr'));
afterEach(() => {
  delete window.__FLASHCARDS__;
  vi.restoreAllMocks();
});

describe('I1 card editor', () => {
  it('locks the form while a save is in flight', async () => {
    TestBed.configureTestingModule({
      providers: [...featureTestProviders([{ path: 'c/:slug/cards/:code', component: CardEditorComponent }]), loadedContext()],
    });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/c/wp/cards/WP-001', CardEditorComponent);
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`${BASE}/cards/WP-001/`).flush({
      id: 1, code: 'WP-001', category: null, level: 1, active: false, archived: false, has_image: false,
      status: { key: 'draft', name: {}, color: '#000000', allows_active: false }, title: {}, languages_complete: {},
      correct_answers: 0, updated_at: '', translations: { fr: { title: 'A', content: '', explanation: '' } },
      answers: [], image_url: null, image_prompt: '', available_transitions: [], created_at: '',
    });
    await harness.fixture.whenStable();
    harness.detectChanges();
    const title = el(harness.fixture).querySelector('#card-title-fr') as HTMLInputElement;
    title.value = 'B';
    title.dispatchEvent(new Event('input'));
    harness.detectChanges();
    (el(harness.fixture).querySelector('.card-save button') as HTMLButtonElement).click();
    harness.detectChanges();
    await harness.fixture.whenStable();
    // A disabled <fieldset> disables its controls (:disabled), not their .disabled property.
    expect((el(harness.fixture).querySelector('#card-title-fr') as HTMLInputElement).matches(':disabled')).toBe(true);
  });
});

describe('I2 category reorder', () => {
  it('sends the patches together and reloads once', async () => {
    TestBed.configureTestingModule({ providers: [...featureTestProviders(), loadedContext('owner')] });
    const ctx = TestBed.inject(CollectionContext);
    ctx.categories.set([...WP_CATEGORIES, { id: 9, sort_order: 2, name: { fr: 'Penalty' } }]);
    const reload = vi.spyOn(ctx, 'reload').mockResolvedValue();
    const fixture = TestBed.createComponent(CategoriesSettingsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (el(fixture).querySelectorAll('p-button[icon="pi pi-arrow-down"] button')[0] as HTMLButtonElement).click();
    const http = TestBed.inject(HttpTestingController);
    const patches = http.match((r) => r.method === 'PATCH');
    expect(patches.map((p) => [p.request.url, p.request.body.sort_order])).toEqual([
      [`${BASE}/categories/9/`, 0],
      [`${BASE}/categories/7/`, 1],
    ]);
    patches.forEach((p) => p.flush({}));
    await fixture.whenStable();
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('I3 resend confirmation', () => {
  it('sends the Turnstile token when the captcha is on', async () => {
    window.__FLASHCARDS__ = { apiBaseUrl: API, turnstileSiteKey: 'site-key' };
    vi.spyOn(TurnstileController.prototype, 'readToken').mockReturnValue('tok');
    vi.spyOn(TurnstileController.prototype, 'render').mockImplementation(() => undefined);
    TestBed.configureTestingModule({ providers: featureTestProviders([{ path: ':lang/confirm/:key', component: ConfirmEmailComponent }]) });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/fr/confirm/bad', ConfirmEmailComponent);
    harness.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const pwd = el(harness.fixture).querySelector('#confirm-password') as HTMLInputElement;
    pwd.value = 'x';
    pwd.dispatchEvent(new Event('input'));
    harness.detectChanges();
    (el(harness.fixture).querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    http.expectOne(`${API}/api/v1/auth/confirm/`).flush({ code: 'invalid_key', detail: 'x' }, { status: 400, statusText: 'Bad Request' });
    await harness.fixture.whenStable();
    harness.detectChanges();
    const email = el(harness.fixture).querySelector('#resend-email') as HTMLInputElement;
    email.value = 'a@x.be';
    email.dispatchEvent(new Event('input'));
    harness.detectChanges();
    (el(harness.fixture).querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    expect(http.expectOne(`${API}/api/v1/auth/resend/`).request.body).toEqual({ email: 'a@x.be', turnstile_token: 'tok' });
  });
});

describe('I4 profile', () => {
  it('keeps the signed-in user in sync after a save', async () => {
    TestBed.configureTestingModule({ providers: featureTestProviders() });
    const auth = TestBed.inject(AuthService);
    (auth as unknown as { startSession(r: unknown): void }).startSession({ access: 'a', user: { id: 1, email: 'a@x.be', first_name: 'Ann', last_name: '' } });
    const fixture = TestBed.createComponent(ProfileComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    (el(fixture).querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    TestBed.inject(HttpTestingController)
      .expectOne(`${API}/api/v1/auth/me/`)
      .flush({ user: { id: 1, email: 'a@x.be', first_name: 'Ann', last_name: 'Peeters' } });
    expect(auth.user()?.last_name).toBe('Peeters');
  });
});

describe('M4 status key', () => {
  it('slugifies the key the owner types', async () => {
    TestBed.configureTestingModule({ providers: [...featureTestProviders(), loadedContext('owner')] });
    const fixture = TestBed.createComponent(StatusesSettingsComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    for (const [id, v] of [['#status-new-key', 'En cours'], ['#status-new-name-fr', 'En cours']]) {
      const input = el(fixture).querySelector(id) as HTMLInputElement;
      input.value = v;
      input.dispatchEvent(new Event('input'));
    }
    fixture.detectChanges();
    (el(fixture).querySelector('.status-add button') as HTMLButtonElement).click();
    const req = TestBed.inject(HttpTestingController).expectOne(`${BASE}/statuses/`);
    expect(req.request.body.key).toBe('en_cours');
  });
});

describe('F1 AuthService.refreshUser', () => {
  it('re-reads me/ and updates the counts', async () => {
    TestBed.configureTestingModule({ providers: featureTestProviders() });
    const auth = TestBed.inject(AuthService);
    (auth as unknown as { startSession(r: unknown): void }).startSession({ access: 'a', user: { id: 1, max_collections: 0, owned_collections: 0 } });
    const done = auth.refreshUser();
    TestBed.inject(HttpTestingController)
      .expectOne((r) => r.url.endsWith('/api/v1/auth/me/'))
      .flush({ user: { id: 1, max_collections: 2, owned_collections: 1 } });
    await done;
    expect(auth.user()?.max_collections).toBe(2);
  });
});

describe('refreshUser session race', () => {
  it('drops an answer that belongs to an ended session', async () => {
    TestBed.configureTestingModule({ providers: featureTestProviders() });
    const auth = TestBed.inject(AuthService);
    const start = (u: unknown) => (auth as unknown as { startSession(r: unknown): void }).startSession({ access: 'a', user: u });
    start({ id: 1, email: 'old@x.be', max_collections: 0, owned_collections: 0 });
    const done = auth.refreshUser();
    start({ id: 2, email: 'new@x.be', max_collections: 5, owned_collections: 0 });
    TestBed.inject(HttpTestingController)
      .expectOne((r) => r.url.endsWith('/api/v1/auth/me/'))
      .flush({ user: { id: 1, email: 'old@x.be', max_collections: 0, owned_collections: 0 } });
    await done;
    expect(auth.user()?.email).toBe('new@x.be');
  });
});
