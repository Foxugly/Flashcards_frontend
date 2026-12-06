import { HttpTestingController } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RouterTestingHarness } from '@angular/router/testing';

import { API, featureTestProviders } from '../../../testing/feature-test.testing';
import { CollectionShellComponent } from './collection-shell.component';

@Component({ template: 'child' })
class Child {}

const WP = (role: string) => ({ slug: 'wp', code_prefix: 'WP', languages: ['fr'], max_level: 3, code_digits: 3, name: { fr: 'Règlement WP' }, description: {}, role });

async function setup(role: string | null) {
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({
    providers: featureTestProviders([{ path: 'c/:slug', component: CollectionShellComponent, children: [{ path: '', component: Child }] }]),
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl('/c/wp');
  const http = TestBed.inject(HttpTestingController);
  harness.detectChanges();
  if (role) {
    http.expectOne(`${API}/api/v1/collections/wp/`).flush(WP(role));
    http.expectOne(`${API}/api/v1/collections/wp/statuses/`).flush([]);
    http.expectOne(`${API}/api/v1/collections/wp/categories/`).flush([]);
  } else {
    http.expectOne(`${API}/api/v1/collections/wp/`).flush({}, { status: 404, statusText: 'Not Found' });
  }
  await harness.fixture.whenStable();
  harness.detectChanges();
  return harness.routeNativeElement as HTMLElement;
}

describe('CollectionShellComponent', () => {
  it('shows the collection name and tabs; settings only for the owner', async () => {
    const el = await setup('moderator');
    expect(el.textContent).toContain('Règlement WP');
    const links = [...el.querySelectorAll('nav.collection-tabs a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/c/wp', '/c/wp/log']);
  });

  it('owner also gets the settings tab', async () => {
    const el = await setup('owner');
    const links = [...el.querySelectorAll('nav.collection-tabs a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/c/wp', '/c/wp/log', '/c/wp/settings']);
  });

  it('shows « Collection introuvable » on 404', async () => {
    const el = await setup(null);
    expect(el.textContent).toContain('Collection introuvable');
  });
});
