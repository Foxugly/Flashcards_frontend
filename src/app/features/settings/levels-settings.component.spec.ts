import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ConfirmationService } from '@openng/optimus-ui/api';

import { MarkerLevel } from '../../api';
import { CollectionContext } from '../../core/api/collection-context';
import { loadedContext } from '../../../testing/collection-context.testing';
import { featureTestProviders } from '../../../testing/feature-test.testing';
import { LEVELS } from '../../../testing/shapes.testing';
import { LevelsSettingsComponent } from './levels-settings.component';

function setup() {
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({ providers: [...featureTestProviders(), loadedContext('owner')] });
  vi.spyOn(TestBed.inject(ConfirmationService), 'confirm').mockImplementation((c) => {
    c.accept?.();
    return TestBed.inject(ConfirmationService);
  });
  const ctx = TestBed.inject(CollectionContext);
  ctx.collection.update((c) => ({ ...c!, marker_levels: LEVELS }));
  const fixture = TestBed.createComponent(LevelsSettingsComponent);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  const one = <T extends HTMLElement>(css: string) => (fixture.nativeElement as HTMLElement).querySelector(css) as T;
  const request = () => http.expectOne((r) => r.method === 'PATCH');
  const saved = (): MarkerLevel[] => {
    const req = request();
    const { marker_levels } = req.request.body as { marker_levels: MarkerLevel[] };
    req.flush({ ...ctx.collection(), marker_levels });
    fixture.detectChanges();
    return marker_levels;
  };
  const set = (css: string, value: string) => {
    const input = one<HTMLInputElement>(css);
    input.value = value;
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  return { fixture, http, one, request, saved, set };
}

describe('LevelsSettingsComponent', () => {
  it('shows a level without a height at the ground of the terrain, and changes each value', () => {
    const t = setup();
    const z = t.one<HTMLInputElement>('[data-key=deck] .level-z');
    expect([z.value, z.placeholder]).toEqual(['', '0.3']);
    t.set('[data-key=deck] .level-z', '1.2');
    expect(t.saved()[1]).toEqual({ ...LEVELS[1], z: 1.2 });
    t.set('[data-key=deck] .level-z', '');
    expect(t.saved()[1].z).toBeNull();
    t.set('[data-key=deck] .level-z', '99');
    t.set('[data-key=water] .level-name', ' ');
    expect(t.one<HTMLInputElement>('[data-key=water] .level-name').value).toBe(LEVELS[0].name);
    t.http.expectNone((r) => r.method === 'PATCH');
    t.one<HTMLInputElement>('[data-key=water] .level-hides').click();
    expect(t.saved()[0].hides).toBe(false);
  });

  it('adds one, and tells what keeps one from being deleted', () => {
    const t = setup();
    t.set('#level-new-name', ' Podium ');
    t.one('.level-add button').click();
    const added = t.saved()[2];
    expect(added).toMatchObject({ name: 'Podium', z: 0, hides: false });
    t.one(`[data-key=${added.key}] .level-delete button`).click();
    expect(t.saved()).toEqual(LEVELS);
    t.one('[data-key=water] .level-delete button').click();
    t.request().flush({ code: 'level_in_use', detail: 'Used by: Objet' }, { status: 400, statusText: 'Bad Request' });
    t.fixture.detectChanges();
    expect(t.one('.level-error').textContent).toContain('Objet');
  });
});
