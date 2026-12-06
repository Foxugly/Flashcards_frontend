import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { LanguageService } from '../i18n/language.service';
import { API, featureTestProviders } from '../../../testing/feature-test.testing';
import { CollectionContext } from './collection-context';

const WP = { slug: 'wp', code_prefix: 'WP', languages: ['nl', 'fr'], max_level: 3, name: { fr: 'Règlement' }, description: {}, role: 'owner' };
const STATUSES = [{ key: 'draft', name: { fr: 'Brouillon' }, color: '#64748B', sort_order: 10, is_initial: true, allows_active: false }];
const CATEGORIES = [{ id: 7, sort_order: 0, name: { nl: 'Fouten', fr: 'Fautes' } }];

function setup() {
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({ providers: [...featureTestProviders(), CollectionContext] });
  return { ctx: TestBed.inject(CollectionContext), http: TestBed.inject(HttpTestingController) };
}

function flushAll(http: HttpTestingController) {
  http.expectOne(`${API}/api/v1/collections/wp/`).flush(WP);
  http.expectOne(`${API}/api/v1/collections/wp/statuses/`).flush(STATUSES);
  http.expectOne(`${API}/api/v1/collections/wp/categories/`).flush(CATEGORIES);
}

describe('CollectionContext', () => {
  it('loads the collection, its statuses and categories', async () => {
    const { ctx, http } = setup();
    const done = ctx.load('wp');
    flushAll(http);
    await done;
    expect(ctx.collection()?.slug).toBe('wp');
    expect(ctx.isOwner()).toBe(true);
    expect(ctx.referenceLanguage()).toBe('nl');
    expect(ctx.statuses().map((s) => s.key)).toEqual(['draft']);
    expect(ctx.categoryName(7)).toBe('Fautes');
    expect(ctx.statusName(STATUSES[0])).toBe('Brouillon');
  });

  it('reports a missing collection', async () => {
    const { ctx, http } = setup();
    const done = ctx.load('wp');
    http.expectOne(`${API}/api/v1/collections/wp/`).flush({}, { status: 404, statusText: 'Not Found' });
    await done;
    expect(ctx.notFound()).toBe(true);
    expect(ctx.collection()).toBeNull();
  });

  it('follows the UI language for names', async () => {
    const { ctx, http } = setup();
    const done = ctx.load('wp');
    flushAll(http);
    await done;
    TestBed.inject(LanguageService).switchLanguage('nl');
    expect(ctx.categoryName(7)).toBe('Fouten');
  });
});
