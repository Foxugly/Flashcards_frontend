import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { TranslocoService } from '@jsverse/transloco';

import { appConfig } from './app.config';
import { AVAILABLE_LANGUAGES } from './core/i18n/available-languages';

describe('appConfig', () => {
  // A language Transloco does not know is taken for a scope: it asks for /i18n/nl/nl.json.
  it.each(AVAILABLE_LANGUAGES.map((l) => l.code))('loads the texts of %s', (code) => {
    localStorage.setItem('lang', code);
    TestBed.configureTestingModule({ providers: [...appConfig.providers, provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const transloco = TestBed.inject(TranslocoService);
    transloco.selectTranslate('app.title', {}, code).subscribe();
    const asked = http.match((r) => r.url.startsWith('/i18n/')).map((r) => r.request.url);
    expect(asked).toContain(`/i18n/${code}.json`);
    expect(asked.filter((url) => url.split('/').length > 3)).toEqual([]);
    localStorage.removeItem('lang');
  });
});
