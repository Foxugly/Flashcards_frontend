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

/** Opens the status multiselect; returns its options (the overlay may sit in <body>). */
async function openStatuses(fixture: ComponentFixture<unknown>, selector = 'p-multiselect.status-filter'): Promise<HTMLElement[]> {
  // jsdom has no matchMedia; the Optimus overlay asks it for the viewport.
  window.matchMedia ??= ((query: string) =>
    ({ matches: false, media: query, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }) as unknown as MediaQueryList);
  document.querySelectorAll('.p-multiselect-overlay').forEach((o) => o.remove());
  const host = (fixture.nativeElement as HTMLElement).querySelector(selector) as HTMLElement;
  (host.querySelector('.p-multiselect-label-container, .p-multiselect') ?? host).dispatchEvent(new MouseEvent('click', { bubbles: true }));
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return [...document.querySelectorAll('.p-multiselect-option')] as HTMLElement[];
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
    expect(bar.querySelector('p-multiselect.status-filter')).not.toBeNull();
    expect(bar.querySelector('fieldset')).toBeNull();
  });

  it('shows search, status, category and level; the other filters sit behind « Plus de filtres »', async () => {
    const { fixture, http } = await setup();
    await flush(fixture, http.expectOne(isList));
    const el = fixture.nativeElement as HTMLElement;
    for (const id of ['#f-status', '#f-category', '#f-level']) expect(el.querySelector(id)).not.toBeNull();
    expect(el.querySelector('#f-active')).toBeNull();
    (el.querySelector('.more-filters') as HTMLButtonElement).click();
    fixture.detectChanges();
    for (const id of ['#f-active', '#f-missing', '#f-image', '#f-archived']) expect(el.querySelector(id)).not.toBeNull();
  });

  it('counts the hidden filters in use on the « Plus de filtres » button', async () => {
    const { fixture, http } = await setup('/c/wp?image=true&active=false');
    await flush(fixture, http.expectOne(isList));
    expect((fixture.nativeElement.querySelector('.more-filters') as HTMLElement).textContent).toContain('2');
  });

  it('lists the active filters as chips; removing one drops it from the URL', async () => {
    const { fixture, http, router } = await setup('/c/wp?status=draft&level=2');
    await flush(fixture, http.expectOne(isList));
    const chips = [...fixture.nativeElement.querySelectorAll('.filter-chip')] as HTMLElement[];
    expect(chips.map((c) => c.textContent!.replace(/\s+/g, ' ').trim())).toEqual(['Statut : Brouillon', 'Niveau : 2']);
    (chips[1].querySelector('button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(router.url).toBe('/c/wp?status=draft');
  });

  it('shows the level as read-only stars', async () => {
    const { fixture, http } = await setup();
    await flush(fixture, http.expectOne(isList));
    const rating = fixture.nativeElement.querySelector('tbody tr p-rating') as HTMLElement;
    expect(rating.querySelectorAll('.p-rating-option').length).toBe(3);
    expect(rating.querySelectorAll('.p-rating-option-active').length).toBe(2);
  });

  it('says how many cards match', async () => {
    const { fixture, http } = await setup();
    await flush(fixture, http.expectOne(isList));
    expect((fixture.nativeElement.querySelector('.cards-count') as HTMLElement).textContent).toContain('1 carte');
  });

  it('has five columns: category under the question, « active » inside the status', async () => {
    const { fixture, http } = await setup();
    await flush(fixture, http.expectOne(isList));
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('thead th').length).toBe(5);
    const row = el.querySelector('tbody tr') as HTMLElement;
    expect(row.querySelector('.card-category')?.textContent).toContain('Exclusions');
    expect(row.querySelector('.card-active-mark')).not.toBeNull();
    expect(el.querySelector('.page-add')).toBeNull();
  });

  it('checking two statuses filters on both (status repeated in the URL and the API call)', async () => {
    const { fixture, http, router } = await setup();
    await flush(fixture, http.expectOne(isList));
    const options = await openStatuses(fixture);
    options[0].click();
    options[2].click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(router.url).toBe('/c/wp?status=draft&status=validated');
    const calls = http.match(isList);
    expect(calls.at(-1)!.request.params.getAll('status')).toEqual(['draft', 'validated']);
  });

  it('levels are a multi-select too: two levels give level=1&level=3', async () => {
    const { fixture, http, router } = await setup();
    await flush(fixture, http.expectOne(isList));
    const host = fixture.nativeElement.querySelector('#f-level')?.closest('p-multiselect') as HTMLElement;
    expect(host).not.toBeNull();
    host.id = 'level-ms';
    const options = await openStatuses(fixture, '#level-ms');
    options[2].click();
    options[0].click();
    await fixture.whenStable();
    expect(router.url).toBe('/c/wp?level=1&level=3');
    expect(http.match(isList).at(-1)!.request.params.getAll('level')).toEqual(['1', '3']);
  });

  it('with every status unchecked the API gets no status filter', async () => {
    const { fixture, http } = await setup('/c/wp?status=draft');
    const req = http.expectOne(isList);
    expect(req.request.params.getAll('status')).toEqual(['draft']);
    await flush(fixture, req);
    (await openStatuses(fixture))[0].click();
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
