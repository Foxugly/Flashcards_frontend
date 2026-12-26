import { HttpTestingController } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { API, featureTestProviders } from '../../../testing/feature-test.testing';
import { CollectionCreateComponent } from './collection-create.component';
import { AuthService } from '../../core/auth/auth.service';

@Component({ template: '' })
class Stub {}

async function setup(superuser = true) {
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({
    providers: featureTestProviders([
      { path: 'collections/new', component: CollectionCreateComponent },
      { path: 'c/:slug/settings', component: Stub },
    ]),
  });
  vi.spyOn(TestBed.inject(AuthService), 'user').mockReturnValue({ is_superuser: superuser } as never);
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/collections/new', CollectionCreateComponent);
  const fixture = harness.fixture as ComponentFixture<unknown>;
  const http = TestBed.inject(HttpTestingController);
  http.expectOne((r) => r.method === 'GET').flush([
    { slug: 'mine', role: 'owner', name: { fr: 'La mienne' }, languages: ['fr'] },
    { slug: 'other', role: 'moderator', name: { fr: 'Autre' }, languages: ['fr'] },
  ]);
  fixture.detectChanges();
  return { fixture, http, router: TestBed.inject(Router) };
}

function type(fixture: ComponentFixture<unknown>, id: string, value: string) {
  const input = fixture.nativeElement.querySelector(id) as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input'));
}

describe('CollectionCreateComponent', () => {
  async function fillAndSubmit(fixture: ComponentFixture<unknown>, owner = true) {
    type(fixture, '#col-slug', 'reglement-wp');
    type(fixture, '#col-prefix', 'WP');
    if (owner) type(fixture, '#col-owner', 'owner@x.be');
    type(fixture, '#col-name-fr', 'Règlement WP');
    type(fixture, '#col-name-nl', 'WP-reglement');
    fixture.detectChanges();
    (fixture.nativeElement.querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
  }

  it('creates the collection (default languages fr, nl, en) and opens it', async () => {
    const { fixture, http, router } = await setup();
    await fillAndSubmit(fixture);
    const req = http.expectOne(`${API}/api/v1/collections/`);
    expect(req.request.body).toEqual({
      slug: 'reglement-wp',
      code_prefix: 'WP',
      owner_email: 'owner@x.be',
      languages: ['fr', 'nl', 'en'],
      max_level: 3,
      preset: 'water-polo',
      translations: { fr: { name: 'Règlement WP' }, nl: { name: 'WP-reglement' } },
    });
    req.flush({ slug: 'reglement-wp' }, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    expect(router.url).toBe('/c/reglement-wp/settings');
  });

  it('starts from the settings of an own collection', async () => {
    const { fixture, http } = await setup();
    const start = (fixture.nativeElement as HTMLElement).querySelector('#col-start') as HTMLSelectElement;
    expect([...start.options].map((o) => o.textContent?.trim())).toEqual(['Neutre (autre sujet)', 'Water-polo', 'Comme « La mienne »']);
    start.selectedIndex = 2;
    start.dispatchEvent(new Event('change'));
    await fillAndSubmit(fixture);
    const { body } = http.expectOne((r) => r.method === 'POST').request;
    expect([body.copy_from, 'preset' in body]).toEqual(['mine', false]);
  });

  it('shows the translated error of the API', async () => {
    const { fixture, http } = await setup();
    await fillAndSubmit(fixture);
    http
      .expectOne(`${API}/api/v1/collections/`)
      .flush({ code: 'user_not_found', detail: 'x' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Aucun compte confirmé avec cette adresse');
  });

  it('a non-superuser creates for themselves (no owner field)', async () => {
    const { fixture, http } = await setup(false);
    expect((fixture.nativeElement as HTMLElement).querySelector('#col-owner')).toBeNull();
    await fillAndSubmit(fixture, false);
    const body = http.expectOne(`${API}/api/v1/collections/`).request.body;
    expect('owner_email' in body).toBe(false);
  });
});
