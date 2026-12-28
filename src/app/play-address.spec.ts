import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { featureTestProviders } from '../testing/feature-test.testing';
import { routes } from './app.routes';

describe('the address of a game', () => {
  async function open(url: string): Promise<string> {
    localStorage.setItem('lang', 'fr');
    TestBed.configureTestingModule({ providers: featureTestProviders(routes) });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    return TestBed.inject(Router).url + ' ' + ((harness.fixture.nativeElement as HTMLElement).querySelector('app-play') ? 'play' : 'other');
  }

  it('is /<slug>/play, open to a guest', async () => {
    expect(await open('/reglement-wp/play')).toBe('/reglement-wp/play play');
  });

  it('still opens the links given before', async () => {
    expect(await open('/play/reglement-wp')).toBe('/reglement-wp/play play');
  });

  it('leaves the pages of a collection called « play » alone', async () => {
    expect(await open('/c/play')).toMatch(/^\/login.* other$/);
  });
});
