import { HttpTestingController } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { API, featureTestProviders } from '../../../testing/feature-test.testing';
import { loadedContext } from '../../../testing/collection-context.testing';
import { ChangeLogComponent } from './change-log.component';

@Component({ template: '' })
class Stub {}

const ROW = {
  id: 5, at: '2026-12-06T10:00:00Z', actor_email: 'm@x.be', flashcard_id: 1, flashcard_code: 'WP-001',
  object_type: 'flashcard', object_id: 1, action: 'update', language: 'nl', field: 'title',
  before: '', after: 'Fout', request_id: 'r',
};
const isLog = (r: { url: string }) => r.url === `${API}/api/v1/collections/wp/changelog/`;

async function setup(url = '/c/wp/log') {
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({
    providers: [
      ...featureTestProviders([
        { path: 'c/:slug/log', component: ChangeLogComponent },
        { path: 'c/:slug/cards/:code', component: Stub },
      ]),
      loadedContext(),
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, ChangeLogComponent);
  const fixture = harness.fixture as ComponentFixture<unknown>;
  fixture.detectChanges();
  return { fixture, http: TestBed.inject(HttpTestingController), router: TestBed.inject(Router) };
}

describe('ChangeLogComponent', () => {
  it('lists the rows with a link to the card and no action button', async () => {
    const { fixture, http } = await setup();
    http.expectOne(isLog).flush({ count: 1, next: null, previous: null, results: [ROW] });
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('m@x.be');
    expect(el.textContent).toContain('Fout');
    expect(el.querySelector('a[href="/c/wp/cards/WP-001"]')).not.toBeNull();
    expect(el.querySelectorAll('tbody button').length).toBe(0);
  });

  it('passes the URL filters to the API', async () => {
    const { http } = await setup('/c/wp/log?card=WP-001&actor=m@x.be&field=title&since=2026-12-01');
    const req = http.expectOne(isLog);
    expect(req.request.params.get('card')).toBe('WP-001');
    // The generated client stores values already URL-encoded (wire format).
    expect(decodeURIComponent(req.request.params.get('actor')!)).toBe('m@x.be');
    expect(req.request.params.get('field')).toBe('title');
    expect(req.request.params.get('since')).toBe('2026-12-01');
  });

  it('applying the filter form updates the URL', async () => {
    const { fixture, http, router } = await setup();
    http.expectOne(isLog).flush({ count: 0, next: null, previous: null, results: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    const input = (fixture.nativeElement as HTMLElement).querySelector('#log-card') as HTMLInputElement;
    input.value = 'WP-002';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    ((fixture.nativeElement as HTMLElement).querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    expect(router.url).toBe('/c/wp/log?card=WP-002');
  });
});
