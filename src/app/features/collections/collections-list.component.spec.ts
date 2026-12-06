import { HttpTestingController } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';

import { AuthService } from '../../core/auth/auth.service';
import { API, featureTestProviders } from '../../../testing/feature-test.testing';
import { CollectionsListComponent } from './collections-list.component';

@Component({ template: '' })
class Stub {}

const WP = {
  slug: 'reglement-wp',
  code_prefix: 'WP',
  languages: ['fr', 'nl', 'en'],
  max_level: 3,
  name: { fr: 'Règlement WP', nl: 'WP-reglement' },
  description: {},
  role: 'moderator',
};

async function setup(superuser = false) {
  TestBed.configureTestingModule({
    providers: featureTestProviders([
      { path: 'collections', component: CollectionsListComponent },
      { path: 'collections/new', component: Stub },
      { path: 'c/:slug', component: Stub },
    ]),
  });
  const auth = TestBed.inject(AuthService);
  vi.spyOn(auth, 'user').mockReturnValue({ is_superuser: superuser } as never);
  await TestBed.inject(Router).navigateByUrl('/collections');
  const fixture = TestBed.createComponent(CollectionsListComponent);
  fixture.detectChanges();
  return { fixture, http: TestBed.inject(HttpTestingController) };
}

describe('CollectionsListComponent', () => {
  it('lists my collections with their role and links to the cards', async () => {
    const { fixture, http } = await setup();
    http.expectOne(`${API}/api/v1/collections/`).flush([WP]);
    await fixture.whenStable();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Règlement WP');
    expect(el.textContent).toContain('Modérateur');
    expect(el.querySelector('a.collection-card')!.getAttribute('href')).toBe('/c/reglement-wp');
    expect(el.querySelector('.page-add')).toBeNull();
  });

  it('shows the empty state to an account without collection', async () => {
    const { fixture, http } = await setup();
    http.expectOne(`${API}/api/v1/collections/`).flush([]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Vous n'êtes membre d'aucune collection");
  });

  it('gives the superadmin an add button', async () => {
    const { fixture, http } = await setup(true);
    http.expectOne(`${API}/api/v1/collections/`).flush([]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.page-add')).not.toBeNull();
  });
});
