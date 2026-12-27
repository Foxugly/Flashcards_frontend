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
  code_digits: 3,
  last_number: 86,
  name: { fr: 'Règlement WP', nl: 'WP-reglement' },
  description: {},
  role: 'moderator',
};

async function setup(superuser = false, quota = { max: 0, owned: 0 }) {
  TestBed.configureTestingModule({
    providers: featureTestProviders([
      { path: 'collections', component: CollectionsListComponent },
      { path: 'collections/new', component: Stub },
      { path: 'c/:slug', component: Stub },
    ]),
  });
  const auth = TestBed.inject(AuthService);
  vi.spyOn(auth, 'refreshUser').mockResolvedValue();
  vi.spyOn(auth, 'user').mockReturnValue({
    is_superuser: superuser,
    max_collections: quota.max,
    owned_collections: quota.owned,
  } as never);
  await TestBed.inject(Router).navigateByUrl('/collections');
  const fixture = TestBed.createComponent(CollectionsListComponent);
  fixture.detectChanges();
  return { fixture, http: TestBed.inject(HttpTestingController) };
}

const INCOMING = `${API}/api/v1/transfers/incoming/`;

function flushLists(http: HttpTestingController, collections: unknown[] = [], incoming: unknown[] = []) {
  http.expectOne(`${API}/api/v1/collections/`).flush(collections);
  http.expectOne(INCOMING).flush(incoming);
}

describe('CollectionsListComponent — to play', () => {
  afterEach(() => localStorage.clear());

  it('shows what I played, and what I played before signing up, not my own collections', async () => {
    localStorage.setItem('flashcards.play.last', JSON.stringify({ slug: 'avant', name: { fr: 'Avant' } }));
    const { fixture, http } = await setup();
    flushLists(http, [WP]);
    http.expectOne(`${API}/api/v1/play/`).flush([{ slug: 'reglement-wp', name: { fr: 'Règlement WP' } }, { slug: 'autre', name: { fr: 'Autre' } }]);
    await fixture.whenStable();
    fixture.detectChanges();
    const links = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.to-play a')].map((a) => a.getAttribute('href'));
    expect(links).toEqual(['/play/autre', '/play/avant']);
  });
});

describe('CollectionsListComponent', () => {
  it('lists my collections with their role and links to the cards', async () => {
    const { fixture, http } = await setup();
    flushLists(http, [WP]);
    await fixture.whenStable();
    fixture.detectChanges();
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Règlement WP');
    expect(el.textContent).toContain('Modérateur');
    expect(el.querySelector('a.collection-card')!.getAttribute('href')).toBe('/c/reglement-wp');
    expect((el.querySelector('.page-add button') as HTMLButtonElement).disabled).toBe(true);
    expect(el.textContent).toContain('0 / 0');
  });

  it('shows the empty state to an account without collection', async () => {
    const { fixture, http } = await setup();
    flushLists(http);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Vous n'êtes membre d'aucune collection");
  });

  it('gives the superadmin an add button', async () => {
    const { fixture, http } = await setup(true);
    flushLists(http);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.page-add')).not.toBeNull();
  });

  it('lets an account within its limit create', async () => {
    const { fixture, http } = await setup(false, { max: 2, owned: 1 });
    flushLists(http);
    await fixture.whenStable();
    fixture.detectChanges();
    expect((fixture.nativeElement.querySelector('.page-add button') as HTMLButtonElement).disabled).toBe(false);
    expect(fixture.nativeElement.textContent).toContain('1 / 2');
  });

  it('shows an incoming transfer and accepts it', async () => {
    const { fixture, http } = await setup(false, { max: 1, owned: 0 });
    flushLists(http, [WP], [
      { collection: 'reglement-wp', collection_name: { fr: 'Règlement WP' }, from_email: 'o@x.be', to_email: 'me@x.be', created_at: '' },
    ]);
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('o@x.be vous propose de devenir propriétaire');
    (el.querySelector('.transfer-accept button') as HTMLButtonElement).click();
    http.expectOne(`${API}/api/v1/collections/reglement-wp/transfer/accept/`).flush({ detail: 'ok' });
    await fixture.whenStable();
    // the lists and the account's counts are reloaded after the answer (F1)
    flushLists(http, [{ ...WP, role: 'owner' }]);
    expect(TestBed.inject(AuthService).refreshUser).toHaveBeenCalled();
  });
});
