import { SHAPES } from '../../../testing/shapes.testing';
import { HttpTestingController } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { RouterTestingHarness } from '@angular/router/testing';

import { API, featureTestProviders } from '../../../testing/feature-test.testing';
import { CollectionContext } from '../../core/api/collection-context';
import { loadedContext } from '../../../testing/collection-context.testing';
import { CardEditorComponent } from './card-editor.component';

@Component({ template: '' })
class Stub {}

const CARD = {
  id: 1,
  code: 'WP-001',
  category: 7,
  level: 1,
  status: { key: 'to_validate', name: { fr: 'À valider' }, color: '#D97706', allows_active: false },
  active: false,
  archived: false,
  has_image: false,
  title: { fr: 'Faute' },
  languages_complete: { fr: true, nl: false, en: false },
  correct_answers: 1,
  updated_at: '2026-12-06T10:00:00Z',
  translations: { fr: { title: 'Faute', content: 'Texte', explanation: '' } },
  answers: [{ id: 10, is_correct: true, sort_order: 1, translations: { fr: { text: 'Oui' } } }],
  image_url: null,
  image_prompt: '',
  decor: null,
  available_transitions: [
    { id: 2, to: 'validated', label: { fr: 'Valider' } },
    { id: 3, to: 'draft', label: {} },
  ],
  created_at: '2026-12-06T09:00:00Z',
  created_by: 'm@x.be',
  updated_by: 'm@x.be',
};
/** The filters of the list stay in the URL. */
const KEEP = { queryParamsHandling: 'preserve', replaceUrl: false };
const CARD_URL = `${API}/api/v1/collections/wp/cards/WP-001/`;

async function setup(url = '/c/wp/cards/WP-001', role: 'owner' | 'moderator' = 'moderator') {
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({
    providers: [
      ...featureTestProviders([
        { path: 'c/:slug/cards/new', component: CardEditorComponent },
        { path: 'c/:slug/cards/:code', component: CardEditorComponent },
        { path: 'c/:slug', component: Stub },
      ]),
      loadedContext(role),
    ],
  });
  const harness = await RouterTestingHarness.create();
  await harness.navigateByUrl(url, CardEditorComponent);
  const fixture = harness.fixture as ComponentFixture<unknown>;
  fixture.detectChanges();
  const editor = () => harness.routeDebugElement!.componentInstance as CardEditorComponent;
  return { fixture, harness, editor, http: TestBed.inject(HttpTestingController), router: TestBed.inject(Router) };
}

async function loaded(url?: string, role?: 'owner' | 'moderator') {
  const ctx = await setup(url, role);
  ctx.http.expectOne(CARD_URL).flush(CARD);
  await ctx.fixture.whenStable();
  ctx.fixture.detectChanges();
  return ctx;
}

async function settle(fixture: ComponentFixture<unknown>) {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

/** Types the scene to illustrate. */
async function write(fixture: ComponentFixture<unknown>, scene: string) {
  await settle(fixture);
  type(fixture, '#card-scene', scene);
}

function el(fixture: ComponentFixture<unknown>): HTMLElement {
  return fixture.nativeElement as HTMLElement;
}

function type(fixture: ComponentFixture<unknown>, selector: string, value: string) {
  const input = el(fixture).querySelector(selector) as HTMLInputElement | HTMLTextAreaElement;
  input.value = value;
  input.dispatchEvent(new Event('input'));
  fixture.detectChanges();
}

function button(fixture: ComponentFixture<unknown>, selector: string): HTMLButtonElement {
  return el(fixture).querySelector(`${selector} button, button${selector}`) as HTMLButtonElement;
}

/** Opens the « Changer de statut » menu, returns its transition buttons. */
function statusMenu(fixture: ComponentFixture<unknown>): HTMLButtonElement[] {
  button(fixture, '.status-change').click();
  fixture.detectChanges();
  return [...el(fixture).querySelectorAll('.card-transitions button')] as HTMLButtonElement[];
}

describe('CardEditorComponent', () => {
  it('shows the card, its status and the transitions the user may take', async () => {
    const { fixture } = await loaded();
    expect((el(fixture).querySelector('#card-title-fr') as HTMLInputElement).value).toBe('Faute');
    expect(el(fixture).textContent).toContain('À valider');
    expect(el(fixture).querySelector('.card-transitions')).toBeNull();
    const labels = statusMenu(fixture).map((b) => b.textContent!.trim());
    expect(labels).toEqual(['Valider', 'Brouillon']);
  });

  it('« Traduire avec Claude » fills the language being edited from the reference texts, unsaved', async () => {
    const { fixture, http, editor } = await loaded();
    expect(button(fixture, '.ai-translate').disabled).toBe(true); // editing the reference language
    (el(fixture).querySelector('.lang-pick [data-lang=nl]') as HTMLButtonElement).click();
    fixture.detectChanges();
    button(fixture, '.ai-translate').click();
    const req = http.expectOne(`${API}/api/v1/collections/wp/translate/`);
    expect(req.request.body).toEqual({
      source: 'fr',
      target: 'nl',
      texts: { title: 'Faute', content: 'Texte', explanation: '' },
      answers: ['Oui'],
    });
    req.flush({ texts: { title: 'Fout', content: 'Tekst', explanation: '' }, answers: ['Ja'] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect((el(fixture).querySelector('#card-title-nl') as HTMLInputElement).value).toBe('Fout');
    expect((el(fixture).querySelector('#answer-0-nl') as HTMLInputElement).value).toBe('Ja');
    expect(editor().hasUnsavedChanges()).toBe(true);
  });

  it('asks before replacing texts already written in that language', async () => {
    const { fixture, http } = await loaded();
    const confirm = vi.spyOn(TestBed.inject(ConfirmationService), 'confirm').mockImplementation(() => TestBed.inject(ConfirmationService));
    (el(fixture).querySelector('.lang-pick [data-lang=nl]') as HTMLButtonElement).click();
    fixture.detectChanges();
    type(fixture, '#card-title-nl', 'Mijn vertaling');
    button(fixture, '.ai-translate').click();
    expect(confirm).toHaveBeenCalled();
    http.expectNone(`${API}/api/v1/collections/wp/translate/`);
  });

  it('shows why the translation failed', async () => {
    const { fixture, http } = await loaded();
    (el(fixture).querySelector('.lang-pick [data-lang=nl]') as HTMLButtonElement).click();
    fixture.detectChanges();
    button(fixture, '.ai-translate').click();
    http
      .expectOne(`${API}/api/v1/collections/wp/translate/`)
      .flush({ code: 'ai_not_configured', detail: 'x' }, { status: 503, statusText: 'Unavailable' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el(fixture).textContent).toContain('pas configuré');
  });

  it('the eye button opens the card in a demo modal', async () => {
    const { fixture } = await loaded();
    // Header actions are icons only: the name is in aria-label and the tooltip.
    for (const sel of ['.card-clone', '.card-check-run', '.history-toggle', '.preview-open', '.preview-live']) {
      const b = button(fixture, sel);
      expect(b.textContent?.trim()).toBe('');
      expect(b.getAttribute('aria-label')).toBeTruthy();
    }
    expect(button(fixture, '.preview-open').getAttribute('aria-label')).toBe('Aperçu de la carte');
    expect(document.querySelector('.p-dialog app-card-preview')).toBeNull();
    button(fixture, '.preview-open').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const dialog = document.querySelector('.p-dialog') as HTMLElement;
    expect(dialog.querySelector('app-card-preview')?.textContent).toContain('Faute');
    (dialog.querySelector('.preview-option') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(dialog.querySelector('.preview-verdict')?.textContent).toBeTruthy();
  });

  it('the live button shows the card on the right, following every edit', async () => {
    localStorage.removeItem('flashcards.editor.live');
    const { fixture } = await loaded();
    expect(el(fixture).querySelector('.card-live app-card-preview')).toBeNull();
    button(fixture, '.preview-live').click();
    fixture.detectChanges();
    const live = () => el(fixture).querySelector('.card-live app-card-preview') as HTMLElement;
    expect(live().textContent).toContain('Faute');
    type(fixture, '#card-title-fr', 'Faute grave');
    expect(live().textContent).toContain('Faute grave');
    type(fixture, '#answer-0-fr', 'Toujours');
    expect(live().textContent).toContain('Toujours');
    expect(el(fixture).querySelector('.card-live .preview-sides')).not.toBeNull();
    expect(button(fixture, '.preview-live').getAttribute('aria-pressed')).toBe('true');
    button(fixture, '.preview-live').click();
    fixture.detectChanges();
    expect(el(fixture).querySelector('.card-live')).toBeNull();
    localStorage.removeItem('flashcards.editor.live');
  });

  it('saves only the changed language and reloads from the answer', async () => {
    const { fixture, http, editor } = await loaded();
    (el(fixture).querySelector('.lang-pick [data-lang=nl]') as HTMLButtonElement).click();
    fixture.detectChanges();
    type(fixture, '#card-title-nl', 'Fout');
    button(fixture, '.card-save').click();
    const req = http.expectOne(CARD_URL);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ translations: { nl: { title: 'Fout' } } });
    req.flush({ ...CARD, translations: { ...CARD.translations, nl: { title: 'Fout', content: '', explanation: '' } } });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(editor().hasUnsavedChanges()).toBe(false);
  });

  it('a transition posts {to}; immediate actions are disabled while the form is dirty', async () => {
    const { fixture, http } = await loaded();
    type(fixture, '#card-title-fr', 'Faute modifiée');
    expect(button(fixture, '.status-change').disabled).toBe(true);
    type(fixture, '#card-title-fr', 'Faute');
    statusMenu(fixture)[0].click();
    const req = http.expectOne(`${CARD_URL}transition/`);
    expect(req.request.body).toEqual({ to: 'validated' });
    req.flush({ ...CARD, status: { key: 'validated', name: { fr: 'Validé' }, color: '#059669', allows_active: true }, available_transitions: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el(fixture).textContent).toContain('Validé');
  });

  it('shows the translated API error', async () => {
    const { fixture, http } = await loaded();
    statusMenu(fixture)[0].click();
    http
      .expectOne(`${CARD_URL}transition/`)
      .flush({ code: 'status_needs_correct_answer', detail: 'x' }, { status: 400, statusText: 'Bad Request' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el(fixture).textContent).toContain('au moins une bonne réponse');
  });

  it('follows the card: recto (question, answers), illustration, verso (explanation only)', async () => {
    const { fixture } = await loaded();
    const recto = el(fixture).querySelector('.card-recto') as HTMLElement;
    const verso = el(fixture).querySelector('.card-verso') as HTMLElement;
    expect(recto.querySelector('#card-title-fr')).not.toBeNull();
    expect(recto.querySelector('#answer-0-fr')).not.toBeNull();
    expect(recto.querySelector('app-card-scene')).toBeNull();
    expect(el(fixture).querySelector('.card-illustration app-card-scene')).not.toBeNull();
    expect(verso.querySelector('#card-explanation-fr')).not.toBeNull();
    expect(verso.querySelectorAll('textarea, input').length).toBe(1);
    expect(recto.compareDocumentPosition(verso) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('archive sits in the « ⋯ » menu', async () => {
    const { fixture } = await loaded();
    expect(el(fixture).querySelector('.card-archive')).toBeNull();
    button(fixture, '.more-actions').click();
    fixture.detectChanges();
    expect(el(fixture).querySelector('.card-archive')).not.toBeNull();
  });

  it('History is a button top right; no content/history tabs', async () => {
    const { fixture, http } = await loaded();
    expect(el(fixture).querySelector('.card-views')).toBeNull();
    button(fixture, '.history-toggle').click();
    fixture.detectChanges();
    http.expectOne((r) => r.url.endsWith('/cards/WP-001/changelog/')).flush({ count: 0, next: null, previous: null, results: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el(fixture).querySelector('app-card-history')).not.toBeNull();
    expect(el(fixture).querySelector('.card-form')).toBeNull();
    button(fixture, '.history-toggle').click();
    fixture.detectChanges();
    expect(el(fixture).querySelector('.card-form')).not.toBeNull();
  });

  it('editing another language shows the reference text under each field (no side-by-side mode)', async () => {
    const { fixture } = await loaded();
    expect(el(fixture).querySelector('.mode-pick')).toBeNull();
    (el(fixture).querySelector('.lang-pick [data-lang=nl]') as HTMLButtonElement).click();
    fixture.detectChanges();
    const field = (el(fixture).querySelector('#card-title-nl') as HTMLElement).closest('.form-field') as HTMLElement;
    expect(field.querySelector('.ref-hint')?.textContent).toContain('Faute');
    const answer = (el(fixture).querySelector('#answer-0-nl') as HTMLElement).closest('.answer-text') as HTMLElement;
    expect(answer.querySelector('.ref-hint')?.textContent).toContain('Oui');
  });

  it('a save bar stays at the bottom and says when there are unsaved changes', async () => {
    const { fixture } = await loaded();
    const bar = el(fixture).querySelector('.card-save-bar') as HTMLElement;
    expect(bar.querySelector('.card-save')).not.toBeNull();
    expect(bar.textContent).not.toContain('Modifications non enregistrées');
    type(fixture, '#card-title-fr', 'Faute modifiée');
    expect(bar.textContent).toContain('Modifications non enregistrées');
  });

  it('the level is a 1-3 star rating; clicking the current star does not clear it', async () => {
    const { fixture, http } = await loaded();
    const rating = el(fixture).querySelector('.card-level-rating') as HTMLElement;
    const stars = () => [...rating.querySelectorAll('.p-rating-option')] as HTMLElement[];
    expect(stars().length).toBe(3);
    expect(rating.querySelectorAll('.p-rating-option-active').length).toBe(1);
    stars()[2].click();
    fixture.detectChanges();
    expect(rating.querySelectorAll('.p-rating-option-active').length).toBe(3);
    stars()[2].click(); // would clear the rating: the level stays 3 (minimum 1)
    fixture.detectChanges();
    expect(rating.querySelectorAll('.p-rating-option-active').length).toBe(3);
    button(fixture, '.card-save').click();
    expect(http.expectOne(CARD_URL).request.body).toEqual({ level: 3 });
  });

  it('the code is not editable, not even by the owner (it comes from the collection prefix + number)', async () => {
    const owner = await loaded(undefined, 'owner');
    expect(el(owner.fixture).querySelector('#card-code')).toBeNull();
    expect(el(owner.fixture).querySelector('h1')?.textContent).toContain('WP-001');
  });

  it('creates a new card then opens it', async () => {
    const { fixture, http, router } = await setup('/c/wp/cards/new');
    type(fixture, '#card-title-fr', 'Nouvelle');
    button(fixture, '.card-save').click();
    const req = http.expectOne(`${API}/api/v1/collections/wp/cards/`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body.translations).toEqual({ fr: { title: 'Nouvelle' } });
    req.flush({ ...CARD, code: 'WP-002' }, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    expect(router.url).toBe('/c/wp/cards/WP-002');
  });

  it('knows when there are unsaved changes', async () => {
    const { fixture, editor } = await loaded();
    expect(editor().hasUnsavedChanges()).toBe(false);
    type(fixture, '#card-content-fr', 'Autre texte');
    expect(editor().hasUnsavedChanges()).toBe(true);
  });
});

describe('CardEditorComponent — the drawing', () => {
  it('« Générer » saves only the scene: an edit in progress stays', async () => {
    const { fixture, http } = await loaded();
    type(fixture, '#card-title-fr', 'Faute modifiée');
    await write(fixture, 'Un arbitre lève le bras.');
    const copied = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: copied }, configurable: true });
    button(fixture, '.copy-image-prompt').click();
    expect(copied.mock.calls[0][0]).toContain('Un arbitre lève le bras.');
    button(fixture, '.illus-generate').click();
    const req = http.expectOne(CARD_URL);
    expect(req.request.method).toBe('PATCH');
    expect(req.request.body).toEqual({ image_prompt: 'Un arbitre lève le bras.' });
    req.flush({ ...CARD, image_prompt: 'Un arbitre lève le bras.' });
    await settle(fixture);
    expect((el(fixture).querySelector('#card-title-fr') as HTMLInputElement).value).toBe('Faute modifiée');
    expect((el(fixture).querySelector('#card-scene') as HTMLTextAreaElement).value).toBe('Un arbitre lève le bras.');
  });

  it('the scene is written next to where the objects of the decor are, and the copied prompt says it', async () => {
    const { fixture, http } = await loaded();
    http.expectOne(`${API}/api/v1/collections/wp/decors/`).flush([
      { id: 5, name: 'Attaque', prompt: 'Le bassin.', view: null, base_url: null, image_url: 'http://api.test/media/b.jpg', outdated: false, cards: 0, images: [],
        image_places: [{ name: 'But', count: 1, side: 'right', height: 'middle', left: 81 }, { name: 'Personne', count: 4, side: 'left', height: 'middle', left: 28 }] },
    ]);
    await settle(fixture);
    expect(el(fixture).querySelector('.image-legend')).toBeNull(); // no decor: only the rule
    expect(el(fixture).querySelector('.image-legend__rule')!.textContent).toContain("celles de l'image");
    (el(fixture).querySelector('[data-decor="5"]') as HTMLButtonElement).click();
    await settle(fixture);
    const rows = [...el(fixture).querySelectorAll('.image-legend li')].map((li) => li.textContent!.replace(/\s+/g, ' ').trim());
    expect(rows).toEqual(['But : à droite, à mi-hauteur', 'Personne × 4 : à gauche, à mi-hauteur']);
    const copied = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: copied }, configurable: true });
    button(fixture, '.copy-image-prompt').click();
    expect(copied.mock.calls[0][0]).toContain('- But : à droite, à mi-hauteur\n- Personne × 4 : à gauche');
  });

  it('the main « Enregistrer » saves the scene with the rest, and draws nothing', async () => {
    const { fixture, editor, http } = await loaded();
    type(fixture, '#card-title-fr', 'Faute modifiée');
    await write(fixture, 'Une scène.');
    expect(editor().hasUnsavedChanges()).toBe(true);
    button(fixture, '.card-save').click();
    const req = http.expectOne(CARD_URL);
    expect(req.request.body).toEqual({ image_prompt: 'Une scène.', translations: { fr: { title: 'Faute modifiée' } } });
    req.flush({ ...CARD, image_prompt: 'Une scène.' });
    await settle(fixture);
    expect(editor().hasUnsavedChanges()).toBe(false);
    http.expectNone((r) => r.url.includes('/image-scene/') || r.url.endsWith('/generate/'));
  });

  it('has three tabs; what is typed in one stays when another is on screen', async () => {
    const { fixture } = await loaded();
    const shown = () =>
      ['.card-recto', '.card-illustration', '.card-verso'].filter((css) => !(el(fixture).querySelector(css) as HTMLElement).hidden);
    const open = async (side: string) => {
      (el(fixture).querySelector(`.side-pick p-tab[value="${side}"]`) as HTMLElement).click();
      await settle(fixture);
    };
    const languages = () => !(el(fixture).querySelector('.lang-bar') as HTMLElement).hidden;
    expect([shown(), languages()]).toEqual([['.card-recto'], true]);
    const title = el(fixture).querySelector('#card-title-fr') as HTMLInputElement;
    title.value = 'Autre titre';
    title.dispatchEvent(new Event('input'));
    await open('illustration');
    expect([shown(), languages()]).toEqual([['.card-illustration'], false]);
    await open('back');
    expect([shown(), languages()]).toEqual([['.card-verso'], true]);
    await open('front');
    expect((el(fixture).querySelector('#card-title-fr') as HTMLInputElement).value).toBe('Autre titre');
  });
});

describe('CardEditorComponent — pager', () => {
  it('pages through the collection cards in list order', async () => {
    const { fixture, http, router } = await loaded();
    const list = http.expectOne((r) => r.url === `${API}/api/v1/collections/wp/cards/` && r.params.get('page') === '1');
    expect(list.request.params.get('archived')).toBe('false');
    list.flush({ count: 3, next: null, previous: null, results: [{ code: 'WP-000' }, { code: 'WP-001' }, { code: 'WP-002' }] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el(fixture).querySelector('.card-pager')?.textContent).toContain('2 / 3');
    const nav = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    (el(fixture).querySelector('.card-pager .p-paginator-next') as HTMLButtonElement).click();
    expect(nav).toHaveBeenCalledWith(['/c', 'wp', 'cards', 'WP-002'], KEEP);
  });

  const LIST = `${API}/api/v1/collections/wp/cards/`;
  const codes = (...list: string[]) => ({ count: list.length, next: null, previous: null, results: list.map((code) => ({ code })) });

  it('follows the filtered list it was opened from, and goes back to it', async () => {
    const ctx = await loaded('/c/wp/cards/WP-001?illustration=todo&page=2');
    const list = ctx.http.expectOne((r) => r.url === LIST);
    expect(list.request.params.getAll('illustration')).toEqual(['todo']);
    expect(list.request.params.get('page')).toBe('1');
    list.flush(codes('WP-001', 'WP-040'));
    await settle(ctx.fixture);
    expect(el(ctx.fixture).querySelector('.card-pager')?.textContent).toContain('1 / 2');
    expect(el(ctx.fixture).querySelector('.card-pager__hint')).not.toBeNull();
    for (const link of ['.card-cancel', 'a[slot=left]']) {
      expect(el(ctx.fixture).querySelector(link)?.getAttribute('href')).toBe('/c/wp?illustration=todo&page=2');
    }
    button(ctx.fixture, '.card-next').click();
    await settle(ctx.fixture);
    expect(ctx.router.url).toBe('/c/wp/cards/WP-040?illustration=todo&page=2');
    ctx.http.expectNone((r) => r.url === LIST); // the list stays as it was
  });

  it('a card outside the filtered list is paged among all of them', async () => {
    const ctx = await loaded('/c/wp/cards/WP-001?illustration=done');
    ctx.http.expectOne((r) => r.url === LIST).flush(codes('WP-040'));
    const all = ctx.http.expectOne((r) => r.url === LIST);
    expect(all.request.params.has('illustration')).toBe(false);
    all.flush(codes('WP-001', 'WP-002'));
    await settle(ctx.fixture);
    expect(el(ctx.fixture).querySelector('.card-pager')?.textContent).toContain('1 / 2');
    expect(el(ctx.fixture).querySelector('.card-pager__hint')).toBeNull();
  });

  it('« Enregistrer et suivante » saves first; a refusal stays on the card', async () => {
    const ctx = await loaded();
    ctx.http.expectOne((r) => r.url === LIST).flush(codes('WP-001', 'WP-002'));
    await settle(ctx.fixture);
    expect(el(ctx.fixture).querySelector('.card-next')?.textContent).toContain('Suivante');
    type(ctx.fixture, '#card-title-fr', 'Autre');
    expect(el(ctx.fixture).querySelector('.card-next')?.textContent).toContain('Enregistrer et suivante');
    const nav = vi.spyOn(ctx.router, 'navigate').mockResolvedValue(true);
    const isPatch = (r: { method: string; url: string }) => r.method === 'PATCH' && r.url === CARD_URL;
    button(ctx.fixture, '.card-next').click();
    ctx.http.expectOne(isPatch).flush({ code: 'x' }, { status: 400, statusText: 'Bad Request' });
    await settle(ctx.fixture);
    expect(nav).not.toHaveBeenCalled();
    button(ctx.fixture, '.card-next').click();
    ctx.http.expectOne(isPatch).flush({ ...CARD, translations: { fr: { title: 'Autre', content: 'Texte', explanation: '' } } });
    expect(nav).toHaveBeenCalledExactlyOnceWith(['/c', 'wp', 'cards', 'WP-002'], KEEP);
    await settle(ctx.fixture);
    expect(ctx.editor().hasUnsavedChanges()).toBe(false);
  });

  it('the last card has no « Suivante »', async () => {
    const ctx = await loaded();
    ctx.http.expectOne((r) => r.url === LIST).flush(codes('WP-000', 'WP-001'));
    await settle(ctx.fixture);
    expect(el(ctx.fixture).querySelector('.card-next')).toBeNull();
  });
});

describe('CardEditorComponent — cancel', () => {
  it('« Annuler » goes back to the collection card list', async () => {
    const { fixture } = await loaded();
    expect(el(fixture).querySelector('.card-save-bar .card-cancel')?.getAttribute('href')).toBe('/c/wp');
  });
});

describe('CardEditorComponent — clone', () => {
  it('« Cloner » creates a copy and opens it', async () => {
    const { fixture, http, router } = await loaded();
    const nav = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    (el(fixture).querySelector('.card-clone button') as HTMLButtonElement).click();
    const req = http.expectOne(`${API}/api/v1/collections/wp/cards/WP-001/clone/`);
    expect(req.request.method).toBe('POST');
    req.flush({ ...CARD, id: 9, code: 'WP-009' });
    expect(nav).toHaveBeenCalledWith(['/c', 'wp', 'cards', 'WP-009'], KEEP);
  });
});

describe('CardEditorComponent — illustrations', () => {
  const IMAGES = `${CARD_URL}images/`;
  const image = (over: Record<string, unknown>) => ({
    id: 1, url: 'http://api.test/media/1.jpg', origin: 'generated', state: 'ready', error: '', parent: null, scene: '',
    instruction: '', in_use: false, can_retouch: true, created_by: null, created_at: '2026-12-24T10:00:00Z', ...over,
  });

  it('a finished generation leaves an unsaved title as typed', async () => {
    const { fixture, http } = await loaded();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      http.expectOne(IMAGES).flush([image({ state: 'running', url: null })]);
      fixture.detectChanges();
      type(fixture, '#card-title-fr', 'En cours de saisie');
      vi.advanceTimersByTime(3000);
      http.expectOne(IMAGES).flush([image({}), image({ id: 2 })]);
      fixture.detectChanges();
      expect((el(fixture).querySelector('#card-title-fr') as HTMLInputElement).value).toBe('En cours de saisie');
      expect(el(fixture).querySelectorAll('button.illus-thumb').length).toBe(2);
      expect(button(fixture, '.illus-use').disabled).toBe(false); // it touches no text
    } finally {
      vi.useRealTimers();
    }
  });

  const DECORS = `${API}/api/v1/collections/wp/decors/`;
  const VIEW = { x: 9.5, y: 7.2, z: 3, target_x: 0, target_y: 12.6, target_z: -0.2, zoom: 0.65 };
  const decor = (over: Record<string, unknown> = {}) => ({
    id: 5, name: 'Banc', prompt: 'Le banc.', view: null, base_url: null, image_url: 'http://api.test/media/b.jpg', outdated: false, cards: 0, images: [], ...over,
  });

  it('a scene rewritten by Claude lands in the draft; « Générer » saves it, checks it, draws it', async () => {
    const { fixture, http } = await loaded();
    http.expectOne(IMAGES).flush([]);
    fixture.detectChanges();
    button(fixture, '.sc-ask-open').click();
    await settle(fixture);
    type(fixture, '.sc-instruction', 'Plus loin');
    button(fixture, '.sc-adapt').click();
    http.expectOne(`${CARD_URL}image-scene/adapt/`).flush({ scene: 'Scène adaptée' });
    await settle(fixture);
    expect((el(fixture).querySelector('#card-scene') as HTMLTextAreaElement).value).toBe('Scène adaptée');
    http.expectNone(CARD_URL); // nothing saved yet
    button(fixture, '.illus-generate').click();
    const req = http.expectOne(CARD_URL);
    expect(req.request.body).toEqual({ image_prompt: 'Scène adaptée' });
    http.expectNone(`${IMAGES}generate/`);
    req.flush({ ...CARD, image_prompt: 'Scène adaptée' });
    await settle(fixture);
    http.expectNone(`${CARD_URL}image-scene/check/`); // drawn at once
    http.expectOne(`${IMAGES}generate/`).flush(image({ state: 'running', url: null }));
    await settle(fixture);
    expect(el(fixture).querySelector('.illus-running')).not.toBeNull();
    expect(button(fixture, '.illus-generate').disabled).toBe(true);
  });

  it('Claude gives an opinion on request: the drawing is saved first, and the image never waits', async () => {
    const { fixture, http } = await loaded();
    http.expectOne(IMAGES).flush([]);
    http.expectOne(DECORS).flush([decor()]);
    await settle(fixture);
    expect(button(fixture, '.ask-advice').disabled).toBe(true); // no scene yet
    (el(fixture).querySelector('[data-decor="5"]') as HTMLButtonElement).click();
    await write(fixture, 'Table au loin.');
    button(fixture, '.ask-advice').click();
    const saved = http.expectOne(CARD_URL);
    expect(saved.request.body).toEqual({ image_prompt: 'Table au loin.', decor: 5 });
    saved.flush({ ...CARD, image_prompt: 'Table au loin.', decor: 5 });
    await settle(fixture);
    const check = http.expectOne(`${CARD_URL}image-scene/check/`);
    expect(check.request.body).toEqual({ scene: 'Table au loin.', decor: 5 });
    http.expectNone(`${IMAGES}generate/`); // an opinion draws nothing
    button(fixture, '.illus-generate').click(); // while Claude still reads
    http.expectOne(`${IMAGES}generate/`).flush(image({ state: 'running', url: null }));
    check.flush({ problems: ['La table est au premier plan.'], scene: 'Table devant.' });
    await settle(fixture);
    expect(el(fixture).querySelector('.scene-advice')!.textContent).toContain('La table est au premier plan.');
    button(fixture, '.take-correction').click();
    await settle(fixture);
    expect((el(fixture).querySelector('#card-scene') as HTMLTextAreaElement).value).toBe('Table devant.');
    expect(el(fixture).querySelector('.scene-advice')).toBeNull();
    http.expectNone(CARD_URL); // nothing saved by itself
  });

  it('« nothing to say » goes with the next edit; objections stay until ignored', async () => {
    const { fixture, http } = await loaded();
    const ask = async (problems: string[]) => {
      button(fixture, '.ask-advice').click();
      http.match(CARD_URL).forEach((r) => r.flush({ ...CARD, ...(r.request.body as object) }));
      await settle(fixture);
      http.expectOne(`${CARD_URL}image-scene/check/`).flush({ problems, scene: 'Deux.' });
      await settle(fixture);
    };
    await write(fixture, 'Un.');
    await ask([]);
    expect(el(fixture).querySelector('.scene-advice')!.textContent).toContain("Claude n'a rien à redire");
    await write(fixture, 'Trois.');
    expect(el(fixture).querySelector('.scene-advice')).toBeNull();
    await ask(['Non.']);
    await write(fixture, 'Quatre.');
    expect(el(fixture).querySelector('.scene-advice')!.textContent).toContain('Non.');
    button(fixture, '.advice-close').click();
    await settle(fixture);
    expect(el(fixture).querySelector('.scene-advice')).toBeNull();
  });

  it('an opinion that cannot be given says so', async () => {
    const { fixture, http } = await loaded();
    await write(fixture, 'Un.');
    button(fixture, '.ask-advice').click();
    http.expectOne(CARD_URL).flush({ ...CARD, image_prompt: 'Un.' });
    await settle(fixture);
    http.expectOne(`${CARD_URL}image-scene/check/`).flush({ code: 'ai_unavailable' }, { status: 502, statusText: 'x' });
    await settle(fixture);
    expect(el(fixture).querySelector('.sc-error')).not.toBeNull();
    expect(button(fixture, '.ask-advice').disabled).toBe(false);
  });

  it('markers placed on the decor are saved, then drawn without a scene', async () => {
    const { fixture, http } = await loaded();
    http.expectOne(IMAGES).flush([]);
    TestBed.inject(CollectionContext).collection.update((c) => ({ ...c!, marker_elements: [{ name: 'Joueur', kind: 'water', size: 0.38, text: '' }], marker_shapes: SHAPES }));
    http.expectOne(DECORS).flush([decor({ view: VIEW, image_view: VIEW })]);
    await settle(fixture);
    expect(el(fixture).querySelector('.mk-stage')).toBeNull();
    (el(fixture).querySelector('[data-decor="5"]') as HTMLButtonElement).click();
    await settle(fixture);
    expect(button(fixture, '.illus-generate').disabled).toBe(true);
    (el(fixture).querySelector('.mk-add[data-kind="water"]') as HTMLButtonElement).click();
    await settle(fixture);
    button(fixture, '.illus-generate').click();
    const saved = http.expectOne(CARD_URL);
    const { markers } = saved.request.body as { markers: unknown[] };
    expect(saved.request.body).toEqual({ decor: 5, markers });
    expect(markers).toMatchObject([{ ref: 'A', kind: 'water', text: '' }]);
    saved.flush({ ...CARD, decor: 5, markers });
    await settle(fixture);
    http.expectOne(`${IMAGES}generate/`).flush(image({ state: 'running', url: null }));
  });

  it('a scene rewritten for the previous card never lands on the next one', async () => {
    const { fixture, harness, http } = await loaded();
    http.expectOne(IMAGES).flush([]);
    fixture.detectChanges();
    button(fixture, '.sc-ask-open').click();
    await settle(fixture);
    type(fixture, '.sc-instruction', 'Plus loin');
    button(fixture, '.sc-adapt').click();
    const late = http.expectOne(`${CARD_URL}image-scene/adapt/`);
    await harness.navigateByUrl('/c/wp/cards/WP-002');
    fixture.detectChanges();
    http.expectOne(CARD_URL.replace('WP-001', 'WP-002')).flush({ ...CARD, code: 'WP-002', image_prompt: 'La sienne' });
    await settle(fixture);
    if (!late.cancelled) late.flush({ scene: 'Scène de WP-001' });
    await settle(fixture);
    expect((el(fixture).querySelector('#card-scene') as HTMLTextAreaElement).value).toBe('La sienne');
  });

  it('a save that ends on another card generates nothing', async () => {
    const { fixture, harness, http } = await loaded();
    http.expectOne(IMAGES).flush([]);
    await write(fixture, 'Scène de WP-001');
    button(fixture, '.illus-generate').click();
    const save = http.expectOne(CARD_URL);
    await harness.navigateByUrl('/c/wp/cards/WP-002');
    fixture.detectChanges();
    http.expectOne(CARD_URL.replace('WP-001', 'WP-002')).flush({ ...CARD, code: 'WP-002', image_prompt: 'La sienne' });
    save.flush({ ...CARD, image_prompt: 'Scène de WP-001' });
    await settle(fixture);
    expect((el(fixture).querySelector('#card-scene') as HTMLTextAreaElement).value).toBe('La sienne');
    http.expectNone((r) => r.url.endsWith('/images/generate/'));
    http.expectOne(IMAGES.replace('WP-001', 'WP-002'));
  });

  it('decors that cannot be loaded are said, and the saved one is kept', async () => {
    const { fixture, editor, http } = await loaded();
    http.expectOne(DECORS).flush({}, { status: 500, statusText: 'x' });
    await settle(fixture);
    expect(el(fixture).querySelector('.sc-failed')).not.toBeNull();
    expect(editor().hasUnsavedChanges()).toBe(false);
  });

  it('what is typed while « use » is in flight stays', async () => {
    const { fixture, http } = await loaded();
    http.expectOne(IMAGES).flush([image({}), image({ id: 2 })]);
    fixture.detectChanges();
    (el(fixture).querySelector('button.illus-thumb') as HTMLButtonElement).click();
    fixture.detectChanges();
    button(fixture, '.illus-use').click();
    type(fixture, '#card-title-fr', 'Corrigé entre-temps');
    http.expectOne(`${IMAGES}1/use/`).flush({ ...CARD, image_url: 'http://api.test/media/1.jpg' });
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect((el(fixture).querySelector('#card-title-fr') as HTMLInputElement).value).toBe('Corrigé entre-temps');
    http.expectOne(IMAGES);
  });
});

describe('CardEditorComponent — reports of the players', () => {
  it('shows them, and closes only those shown', async () => {
    const { fixture, http } = await setup();
    const reports = [{ id: 4, comment: 'La réponse est fausse', created_at: '2026-12-30T10:00:00Z' }, { id: 5, comment: '', created_at: '2026-12-30T09:00:00Z' }];
    http.expectOne(CARD_URL).flush({ ...CARD, open_reports: 2, reports });
    await settle(fixture);
    const box = () => el(fixture).querySelector('.reports');
    expect(box()!.textContent).toContain('La réponse est fausse');
    expect(box()!.textContent).toContain('(sans commentaire)');
    el(fixture).querySelector<HTMLButtonElement>('.reports-handled button')!.click();
    const req = http.expectOne(`${CARD_URL}reports/handled/`);
    expect(req.request.body).toEqual({ ids: [4, 5] });
    req.flush({ ...CARD, open_reports: 0, reports: [] });
    await settle(fixture);
    expect(box()).toBeNull();
  });
});
