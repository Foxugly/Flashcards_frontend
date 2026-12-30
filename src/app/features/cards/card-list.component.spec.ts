import { HttpTestingController, TestRequest } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { ConfirmationService } from '@openng/optimus-ui/api';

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
  illustration: 'todo',
  decor: 5,
  thumb_url: 'http://api.test/media/thumb-1.jpg',
  updated_at: '2026-12-06T10:00:00Z',
};

const isCards = (r: { url: string }) => r.url === `${API}/api/v1/collections/wp/cards/`;
/** How many cards players reported: asked beside the list. */
const isReported = (r: { url: string; params: { get(name: string): string | null } }) => isCards(r) && r.params.get('page_size') === '1';
const isList = (r: { url: string; params: { get(name: string): string | null } }) => isCards(r) && !isReported(r);

async function setup(url = '/c/wp', role?: 'owner' | 'moderator') {
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({
    providers: [
      ...featureTestProviders([
        { path: 'c/:slug', component: CardListComponent },
        { path: 'c/:slug/cards/:code', component: Stub },
        { path: 'c/:slug/cards/new', component: Stub },
      ]),
      loadedContext(role),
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
  it('says how many cards players reported, and shows them', async () => {
    const { fixture, http, router } = await setup();
    const count = http.expectOne(isReported);
    expect(count.request.params.get('reported')).toBe('true');
    count.flush({ count: 2, next: null, previous: null, results: [] });
    await flush(fixture, http.expectOne(isList), [{ ...ITEM, open_reports: 1 } as never]);
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.card-reported')).not.toBeNull();
    expect(el.querySelector('.show-reported')!.textContent).toContain('2 cartes signalées');
    el.querySelector<HTMLButtonElement>('.show-reported button')!.click();
    await fixture.whenStable();
    expect(router.url).toBe('/c/wp?reported=true');
    expect(http.match(isList).at(-1)!.request.params.get('reported')).toBe('true');
    fixture.detectChanges();
    expect(el.querySelector('.show-reported')).toBeNull();
  });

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

  it('has a selection column and five more: category under the question, « active » inside the status', async () => {
    const { fixture, http } = await setup();
    await flush(fixture, http.expectOne(isList));
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('thead th').length).toBe(6);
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

describe('CardListComponent — cards in series', () => {
  const at = (path: string) => `${API}/api/v1/collections/wp/${path}`;
  const item = (n: number, over: Record<string, unknown> = {}) => ({ ...ITEM, id: n, code: `WP-00${n}`, status: { ...ITEM.status, key: 'draft' }, ...over });
  const overview = (over: Record<string, unknown> = {}) => ({ counts: { todo: 76, review: 2, done: 9 }, batch: null, card_cost_usd: [0.2, 0.3], ...over });
  const batch = (over: Record<string, unknown> = {}) => ({
    id: 4, state: 'running', total: 2, finished: 0, drawn: 0, problems: [], created_at: '2026-12-27T10:00:00Z', finished_at: null, ...over,
  });
  const TRANSITIONS = [
    { id: 1, from: 'draft', to: 'to_validate', allowed_roles: 'owner_moderator', label: {} },
    { id: 2, from: 'to_validate', to: 'validated', allowed_roles: 'owner', label: {} },
  ];

  async function open(role: 'owner' | 'moderator' = 'owner', items = [item(1), item(2)], url = '/c/wp') {
    localStorage.removeItem('flashcards.batch.hidden');
    const ctx = await setup(url, role);
    ctx.http.expectOne(at('decors/')).flush([{ id: 5, name: 'Banc' }]);
    ctx.http.expectOne(at('illustrations/')).flush(overview());
    await flush(ctx.fixture, ctx.http.expectOne(isList), items as never);
    const el = ctx.fixture.nativeElement as HTMLElement;
    const settle = async () => {
      ctx.fixture.detectChanges();
      await ctx.fixture.whenStable();
      ctx.fixture.detectChanges();
    };
    const tick = async (i: number) => {
      (el.querySelectorAll('.card-pick input')[i] as HTMLInputElement).click();
      await settle();
    };
    const press = async (selector: string) => {
      (el.querySelector(`${selector} button`) as HTMLButtonElement).click();
      await settle();
    };
    /** Accepts every confirmation, keeps its text. */
    const asked: string[] = [];
    vi.spyOn(TestBed.inject(ConfirmationService), 'confirm').mockImplementation(function (this: ConfirmationService, c) {
      asked.push(c.message!);
      c.accept!();
      return this;
    });
    return { ...ctx, el, settle, tick, press, asked };
  }

  it('shows the thumbnail, the decor and where the illustration stands', async () => {
    const { el } = await open();
    expect(el.querySelector('tbody .card-thumb')?.getAttribute('src')).toBe('http://api.test/media/thumb-1.jpg');
    expect(el.querySelector('tbody .card-illustration')?.textContent?.trim()).toBe('À illustrer · Banc');
  });

  it('each count filters the list, and unfilters it', async () => {
    const { el, router, settle } = await open();
    const count = (s: string) => el.querySelector(`.batch-count[data-state=${s}]`) as HTMLButtonElement;
    expect(count('todo').textContent).toContain('76');
    count('review').click();
    await settle();
    expect(router.url).toBe('/c/wp?illustration=review');
    expect(count('review').getAttribute('aria-pressed')).toBe('true');
    count('review').click();
    await settle();
    expect(router.url).toBe('/c/wp');
  });

  it('opening a card keeps the filters; ticking one does not open it', async () => {
    const { el, router, settle, tick } = await open('owner', [item(1)], '/c/wp?illustration=todo');
    await tick(1);
    expect(router.url).toBe('/c/wp?illustration=todo');
    expect(el.querySelector('app-card-selection')?.textContent).toContain('1 carte sélectionnée');
    (el.querySelector('tbody tr') as HTMLElement).click();
    await settle();
    expect(router.url).toBe('/c/wp/cards/WP-001?illustration=todo');
  });

  it('selects the page, then every page; other filters drop the selection', async () => {
    const { el, http, settle, tick, press, router } = await open();
    await tick(0);
    expect(el.querySelector('app-card-selection')?.textContent).toContain('2 cartes sélectionnées');
    await tick(1);
    await tick(0);
    expect(el.querySelector('app-card-selection')?.textContent).toContain('2 cartes');
    await router.navigateByUrl('/c/wp?status=draft');
    await settle();
    expect(el.querySelector('app-card-selection')).toBeNull();
    http.expectOne(isList).flush({ count: 3, next: 'x', previous: null, results: [item(1), item(2)] });
    await settle();
    await tick(1);
    await press('.select-all');
    const first = http.expectOne(isList);
    expect([first.request.params.get('page_size'), first.request.params.get('status')]).toEqual(['200', 'draft']);
    first.flush({ count: 3, next: 'x', previous: null, results: [item(1), item(2)] });
    http.expectOne((r) => isList(r) && r.params.get('page') === '2').flush({ count: 3, next: null, previous: null, results: [item(3)] });
    await settle();
    expect(el.querySelector('app-card-selection')?.textContent).toContain('3 cartes sélectionnées');
    expect(el.querySelector('.select-all')).toBeNull();
  });

  it('moves only the cards that may go there, after a confirmation', async () => {
    const { el, http, settle, tick, press, asked } = await open('moderator', [item(1), item(2, { status: { ...ITEM.status, key: 'to_validate' } })]);
    await tick(0);
    http.expectOne(at('transitions/')).flush(TRANSITIONS);
    await settle();
    // « validated » is the owner's.
    const moves = [...el.querySelectorAll('.selection-move')].map((b) => b.textContent!.trim());
    expect(moves).toEqual(['Passer à « À valider » (1)']);
    expect(el.querySelector('.selection-draw')).toBeNull();
    await press('.selection-move');
    expect(asked).toEqual(['Passer 1 carte(s) au statut « À valider » ?']);
    const req = http.expectOne(at('bulk/transition/'));
    expect(req.request.body).toEqual({ codes: ['WP-001'], to: 'to_validate' });
    req.flush({ moved: ['WP-001'], refused: [] });
    await settle();
    expect(el.querySelector('app-card-selection')).toBeNull();
    http.expectOne(isList);
  });

  it('activates the ticked cards whose status allows it, and hides the others again', async () => {
    const ready = (n: number, active: boolean) => item(n, { active, status: { ...ITEM.status, allows_active: true } });
    const draft = item(3, { active: false, status: { ...ITEM.status, key: 'draft', allows_active: false } });
    const { el, http, settle, tick, press, asked } = await open('moderator', [ready(1, false), ready(2, true), draft]);
    await tick(0);
    http.expectOne(at('transitions/')).flush([]);
    await settle();
    expect(el.querySelector('.selection-activate')?.textContent?.trim()).toBe('Activer (1)');
    expect(el.querySelector('.selection-deactivate')?.textContent?.trim()).toBe('Désactiver (1)');
    expect(el.querySelector('.selection-inactive')?.textContent).toContain('1 carte(s)');
    await press('.selection-activate');
    expect(asked).toEqual(['Montrer 1 carte(s) aux joueurs ?']);
    const req = http.expectOne(at('bulk/active/'));
    expect(req.request.body).toEqual({ codes: ['WP-001'], active: true });
    req.flush({ moved: ['WP-001'], refused: [] });
    await settle();
    expect(el.querySelector('app-card-selection')).toBeNull();
    http.expectOne(isList);
  });

  it('says the cost, starts the batch, follows it and shows what was not drawn', async () => {
    const { el, http, settle, tick, press, asked } = await open('owner', [item(1), item(2, { illustration: 'done' })]);
    await tick(0);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      (el.querySelector('.selection-draw button') as HTMLButtonElement).click();
      expect(asked[0]).toContain('0,40 à 0,60 $');
      expect(asked[0]).toContain("1 d'entre elles ont déjà leur illustration.");
      const req = http.expectOne(at('illustrations/'));
      expect([req.request.method, req.request.body]).toEqual(['POST', { codes: ['WP-001', 'WP-002'] }]);
      req.flush(overview({ batch: batch() }));
      await settle();
      expect(el.querySelector('app-card-selection')).toBeNull();
      expect(el.querySelector('.batch-line')?.textContent).toContain('0 / 2');
      vi.advanceTimersByTime(5000);
      const problems = [{ code: 'WP-002', state: 'held', error: '', details: ['Le but est au centre.'] }];
      http.expectOne(at('illustrations/')).flush(overview({ batch: batch({ state: 'done', finished: 2, drawn: 1, problems }) }));
      await settle();
      http.expectOne(isList); // the list is read again
      expect(el.querySelector('.batch-line')?.textContent).toContain('1 image(s) sur 2 carte(s)');
      expect(el.querySelector('.batch-problems li')?.textContent).toContain('Le but est au centre.');
      vi.advanceTimersByTime(20000);
      http.match(at('illustrations/')).forEach((r) => r.flush(overview({ batch: batch({ state: 'done', finished: 2, drawn: 1, problems }) })));
      await settle();
      vi.advanceTimersByTime(20000);
      http.expectNone(at('illustrations/')); // nothing runs: no more polling
    } finally {
      vi.useRealTimers();
    }
    await press('.batch-hide');
    expect(el.querySelector('.batch-line')).toBeNull();
  });

  it('a refused confirmation starts nothing', async () => {
    const { el, http, tick } = await open();
    vi.spyOn(TestBed.inject(ConfirmationService), 'confirm').mockReturnThis();
    await tick(0);
    (el.querySelector('.selection-draw button') as HTMLButtonElement).click();
    http.expectNone((r) => r.method === 'POST');
  });

  it('« Arrêter » stops the batch', async () => {
    const { el, http, settle } = await open();
    const ctx = TestBed.inject(HttpTestingController);
    expect(ctx).toBe(http);
    (el.querySelectorAll('.card-pick input')[0] as HTMLInputElement).click();
    await settle();
    (el.querySelector('.selection-draw button') as HTMLButtonElement).click();
    http.expectOne(at('illustrations/')).flush(overview({ batch: batch() }));
    await settle();
    (el.querySelector('.batch-stop button') as HTMLButtonElement).click();
    http.expectOne(at('illustrations/stop/')).flush(overview({ batch: batch({ state: 'stopped' }) }));
    await settle();
    expect(el.querySelector('.batch-line')?.textContent).toContain('arrêtée');
  });
});
