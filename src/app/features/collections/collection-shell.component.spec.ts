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
  it('shows the collection name (link to the cards) and a Journal button; no tabs', async () => {
    const el = await setup('moderator');
    expect(el.querySelector('.collection-head__name')?.getAttribute('href')).toBe('/c/wp');
    expect(el.querySelector('nav.collection-tabs')).toBeNull();
    const buttons = [...el.querySelectorAll('.collection-actions a')].map((a) => a.getAttribute('href'));
    expect(buttons).toEqual(['/c/wp/log', '/c/wp/cards/new']);
    expect(el.querySelector('.collection-actions')?.textContent).toContain('Journal');
  });

  it('the owner also gets the Configuration button, before Journal', async () => {
    const el = await setup('owner');
    const buttons = [...el.querySelectorAll('.collection-actions a')].map((a) => a.getAttribute('href'));
    expect(buttons).toEqual(['/c/wp/settings', '/c/wp/log', '/c/wp/cards/new']);
    expect(el.querySelector('.collection-actions')?.textContent).toContain('Configuration');
  });

  it('shows « Collection introuvable » on 404', async () => {
    const el = await setup(null);
    expect(el.textContent).toContain('Collection introuvable');
  });
});
