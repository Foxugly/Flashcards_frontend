import { Component, Injectable } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Title } from '@angular/platform-browser';
import { Router, TitleStrategy, provideRouter } from '@angular/router';
import { Translation, TranslocoLoader, TranslocoService, provideTransloco } from '@jsverse/transloco';
import { Observable, delay, of } from 'rxjs';
import { routes } from '../../app.routes';
import { AppTitleStrategy } from './app-title.strategy';

const CATALOGS: Record<string, Translation> = {
  fr: { overview: { title: "Vue d'ensemble" } },
  en: { overview: { title: 'Overview' } },
};

/** Async loader: the catalog is NOT available synchronously, like the HTTP loader. */
@Injectable()
class SlowLoader implements TranslocoLoader {
  getTranslation(lang: string): Observable<Translation> {
    return of(CATALOGS[lang]).pipe(delay(20));
  }
}

@Component({ template: '' })
class Page {}

describe('AppTitleStrategy', () => {
  let title: Title;
  let router: Router;
  let transloco: TranslocoService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([
          { path: '', component: Page, data: { titleKey: 'overview.title' } },
          { path: 'bare', component: Page },
          { path: 'sites/:slug', component: Page, data: { titleKey: 'overview.title', titleParam: 'slug' } },
        ]),
        { provide: TitleStrategy, useClass: AppTitleStrategy },
        provideTransloco({
          config: { availableLangs: ['fr', 'en'], defaultLang: 'fr' },
          loader: SlowLoader,
        }),
      ],
    });
    title = TestBed.inject(Title);
    router = TestBed.inject(Router);
    transloco = TestBed.inject(TranslocoService);
    title.setTitle('');
  });

  const settle = () => new Promise((r) => setTimeout(r, 80));

  it('never shows the raw key and formats « {page} — Flashcards » once the catalog loads', async () => {
    await router.navigateByUrl('/');
    expect(title.getTitle()).not.toContain('overview.title');
    await settle();
    expect(title.getTitle()).toBe("Vue d'ensemble — Flashcards");
  });

  it('follows a language switch', async () => {
    await router.navigateByUrl('/');
    await settle();
    transloco.setActiveLang('en');
    await settle();
    expect(title.getTitle()).toBe('Overview — Flashcards');
  });

  it('uses just « Flashcards » for a route without titleKey', async () => {
    await router.navigateByUrl('/bare');
    await settle();
    expect(title.getTitle()).toBe('Flashcards');
  });

  it('uses the route param named by titleParam as the page: « {slug} — Flashcards »', async () => {
    await router.navigateByUrl('/sites/poker');
    await settle();
    expect(title.getTitle()).toBe('poker — Flashcards');
  });

  it('the collections route has a tab title', () => {
    const list = routes.flatMap((r) => [r, ...(r.children ?? [])]).find((r) => r.path === 'collections');
    expect(list?.data?.['titleKey']).toBe('collections.title');
  });
});
