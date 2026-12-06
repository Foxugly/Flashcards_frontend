import { HttpTestingController, TestRequest } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { API, featureTestProviders } from '../../../testing/feature-test.testing';
import { loadedContext } from '../../../testing/collection-context.testing';
import { CardListComponent } from './card-list.component';

@Component({ template: '' })
class Stub {}

const ITEM = {
  id: 1,
  code: 'WP-001',
  category: 7,
  level: 2,
  status: { key: 'validated', name: { fr: 'Validé' }, color: '#059669', allows_active: true },
  active: true,
  archived: false,
  has_image: false,
  title: { nl: 'Fout' },
  languages_complete: { fr: false, nl: true, en: false },
  correct_answers: 1,
  updated_at: '2026-12-06T10:00:00Z',
};

const isList = (r: { url: string }) => r.url === `${API}/api/v1/collections/wp/cards/`;

async function setup(url = '/c/wp') {
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({
    providers: [
      ...featureTestProviders([
        { path: 'c/:slug', component: CardListComponent },
        { path: 'c/:slug/cards/:code', component: Stub },
        { path: 'c/:slug/cards/new', component: Stub },
      ]),
      loadedContext(),
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, CardListComponent);
  const fixture = harness.fixture as ComponentFixture<unknown>;
  fixture.detectChanges();
  return { fixture, http: TestBed.inject(HttpTestingController), router: TestBed.inject(Router) };
}

async function flush(fixture: ComponentFixture<unknown>, req: TestRequest, results = [ITEM]) {
  req.flush({ count: results.length, next: null, previous: null, results });
  await fixture.whenStable();
  fixture.detectChanges();
}

describe('CardListComponent', () => {
  it('lists cards with the title fallback, status, level and language badges', async () => {
    const { fixture, http } = await setup();
    await flush(fixture, http.expectOne(isList));
    const row = fixture.nativeElement.querySelector('tbody tr') as HTMLElement;
    expect(row.textContent).toContain('WP-001');
    expect(row.textContent).toContain('Fout');
    expect(row.textContent).toContain('Validé');
    expect(row.textContent).toContain('Exclusions');
  });

  it('puts the filters in a bar above the list, not in a side column', async () => {
    const { fixture, http } = await setup();
    await flush(fixture, http.expectOne(isList));
    const el = fixture.nativeElement as HTMLElement;
    const bar = el.querySelector('.cards-filters') as HTMLElement;
    const results = el.querySelector('.cards-results') as HTMLElement;
    expect(bar.tagName).not.toBe('ASIDE');
    expect(el.querySelector('.cards-layout')).toBeNull();
    expect(bar.compareDocumentPosition(results) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(bar.querySelector('#status-validated')).not.toBeNull();
  });

  it('checking two statuses filters on both (status repeated in the URL and the API call)', async () => {
    const { fixture, http, router } = await setup();
    await flush(fixture, http.expectOne(isList));
    const boxes = fixture.nativeElement.querySelectorAll('.status-filter input[type=checkbox]') as NodeListOf<HTMLInputElement>;
    boxes[0].click();
    boxes[2].click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(router.url).toBe('/c/wp?status=draft&status=validated');
    const calls = http.match(isList);
    expect(calls.at(-1)!.request.params.getAll('status')).toEqual(['draft', 'validated']);
  });

  it('with every status unchecked the API gets no status filter', async () => {
    const { fixture, http } = await setup('/c/wp?status=draft');
    const req = http.expectOne(isList);
    expect(req.request.params.getAll('status')).toEqual(['draft']);
    await flush(fixture, req);
    (fixture.nativeElement.querySelector('.status-filter input[type=checkbox]') as HTMLInputElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(http.match(isList).at(-1)!.request.params.has('status')).toBe(false);
  });

  it('shows an empty state with « Effacer les filtres » when nothing matches', async () => {
    const { fixture, http, router } = await setup('/c/wp?q=zzz');
    await flush(fixture, http.expectOne(isList), []);
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Aucune carte');
    (el.querySelector('.clear-filters button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(router.url).toBe('/c/wp');
  });
});
