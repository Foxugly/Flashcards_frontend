import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LanguageService } from '../../core/i18n/language.service';
import { ConfirmationService } from '@openng/optimus-ui/api';

import { API, featureTestProviders } from '../../../testing/feature-test.testing';
import { loadedContext } from '../../../testing/collection-context.testing';
import { DecorsSettingsComponent } from './decors-settings.component';

const LIST = `${API}/api/v1/collections/wp/decors/`;
const VIEW = { x: 1, y: 2, z: 3, target_x: 12, target_y: 10, target_z: 0, zoom: 1 };
const version = (id: number, over: Record<string, unknown> = {}) => ({
  id, url: `http://api.test/media/${id}.jpg`, state: 'ready', error: '', problems: [], current: false, created_at: '2026-12-25T10:00:00Z', ...over,
});
const decor = (over: Record<string, unknown> = {}) => ({
  id: 5, name: 'Banc', prompt: 'Le banc.', view: VIEW, base_url: null, landmarks: null, image_url: 'http://api.test/media/1.jpg', outdated: false, cards: 3,
  image_places: [{ name: 'But', count: 1, side: 'right', height: 'middle', left: 81 }], images: [version(1, { current: true })], ...over,
});

function setup(rows: unknown[] = [decor()]) {
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({ providers: [...featureTestProviders(), loadedContext('owner')] });
  vi.spyOn(TestBed.inject(ConfirmationService), 'confirm').mockImplementation((c) => {
    c.accept?.();
    return TestBed.inject(ConfirmationService);
  });
  const fixture = TestBed.createComponent(DecorsSettingsComponent);
  const http = TestBed.inject(HttpTestingController);
  http.expectOne(LIST).flush(rows);
  fixture.detectChanges();
  return { fixture, http };
}
const root = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
const btn = (f: ComponentFixture<unknown>, cls: string) => root(f).querySelector(`${cls} button`) as HTMLButtonElement;
function press(f: ComponentFixture<unknown>, cls: string) {
  btn(f, cls).click();
  f.detectChanges();
}
async function open(f: ComponentFixture<unknown>, n = 0) {
  (root(f).querySelectorAll('.decor-tile')[n] as HTMLButtonElement).click();
  f.detectChanges();
  await Promise.resolve(); // ngModel writes in a microtask
}
const prompt = (f: ComponentFixture<unknown>) => root(f).querySelector('#decor-prompt') as HTMLTextAreaElement;
async function write(f: ComponentFixture<unknown>, text: string) {
  prompt(f).value = text;
  prompt(f).dispatchEvent(new Event('input'));
  f.detectChanges();
  await Promise.resolve();
}

describe('DecorsSettingsComponent', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval'] }));
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    vi.useRealTimers();
  });

  it('shows where the objects are, under the image in service only', async () => {
    const { fixture } = setup([decor({ images: [version(2), version(1, { current: true })] })]);
    await open(fixture);
    const legend = () => root(fixture).querySelector('.image-legend')?.textContent ?? '';
    for (const v of root(fixture).querySelectorAll('.decor-version')) {
      (v as HTMLButtonElement).click();
      fixture.detectChanges();
      const inService = !root(fixture).querySelector('.decor-validate');
      expect(legend().includes('à droite')).toBe(inService);
    }
  });

  it('a name belongs to the language it was opened in', async () => {
    const { fixture, http } = setup([decor({ names: { nl: 'Bank' } })]);
    TestBed.inject(LanguageService).switchLanguage('nl');
    fixture.detectChanges();
    await open(fixture);
    const name = root(fixture).querySelector('#decor-name') as HTMLInputElement;
    expect(name.value).toBe('Bank');
    expect(btn(fixture, '.decor-save').disabled).toBe(true);
    TestBed.inject(LanguageService).switchLanguage('en'); // changed while it is open
    name.value = 'De bank';
    name.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    press(fixture, '.decor-save');
    const req = http.expectOne((r) => r.method === 'PATCH');
    expect(req.request.body.names).toEqual({ nl: 'De bank' });
    expect('name' in req.request.body).toBe(false);
  });

  it('copies the text, and « Clean » empties it without saving', async () => {
    const { fixture } = setup();
    await open(fixture);
    expect(prompt(fixture).value).toBe('Le banc.');
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    press(fixture, '.decor-copy');
    expect(writeText).toHaveBeenCalledWith('Le banc.');
    expect(fixture.componentInstance.unsaved()).toBe(false);
    press(fixture, '.decor-clean');
    expect(fixture.componentInstance.unsaved()).toBe(true);
    await Promise.resolve();
    expect(prompt(fixture).value).toBe('');
    expect(btn(fixture, '.decor-save').disabled).toBe(false);
  });

  it('saves the edits before drawing, waits, then lets the owner validate the new version', async () => {
    const { fixture, http } = setup();
    await open(fixture);
    await write(fixture, 'Plus près.');
    press(fixture, '.decor-generate');
    const save = http.expectOne(`${LIST}5/`);
    expect(save.request.body).toEqual({ prompt: 'Plus près.', view: VIEW });
    const edited = { prompt: 'Plus près.', outdated: true };
    save.flush(decor(edited));
    const old = version(1, { current: true });
    const running = decor({ ...edited, images: [version(2, { state: 'running', url: null }), old] });
    http.expectOne(`${LIST}5/generate/`).flush(running);
    fixture.detectChanges();
    expect(btn(fixture, '.decor-generate').disabled).toBe(true);
    vi.advanceTimersByTime(3000);
    const problems = [{ kind: 'field', severity: 'error', detail: 'Ligne incomplète.' }];
    http.expectOne(LIST).flush([decor({ ...edited, images: [version(2, { problems }), old] })]);
    fixture.detectChanges();
    expect(root(fixture).querySelector('.decor-main')!.getAttribute('src')).toContain('/2.jpg');
    expect(root(fixture).querySelector('.decor-problems')!.textContent).toContain('Ligne incomplète.');
    press(fixture, '.decor-validate');
    http.expectOne(`${LIST}5/images/2/validate/`).flush(decor({ images: [version(2, { current: true }), version(1)] }));
    fixture.detectChanges();
    expect(btn(fixture, '.decor-validate')).toBeNull();
    vi.advanceTimersByTime(60000); // no more polling
  });

  it('a new viewpoint is previewed, then saved', async () => {
    const { fixture, http } = setup();
    await open(fixture);
    press(fixture, '.decor-view-toggle');
    vi.advanceTimersByTime(200);
    http.expectOne(`${LIST}preview/`).flush(new Blob(['x']));
    const zoom = root(fixture).querySelector('#view-zoom') as HTMLInputElement;
    zoom.value = '2';
    zoom.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(200);
    const req = http.expectOne(`${LIST}preview/`);
    expect(req.request.body).toEqual({ ...VIEW, zoom: 2 });
    req.flush(new Blob(['y']));
    await vi.waitFor(() => {
      vi.advanceTimersByTime(10);
      fixture.detectChanges();
      expect(root(fixture).querySelector('.decor-preview')?.getAttribute('src')).toMatch(/^data:/); // the CSP refuses blob:
    });
    expect(btn(fixture, '.decor-save').disabled).toBe(false);
  });

  it('deletes the version on screen, then shows the one in service', async () => {
    const both = [version(2), version(1, { current: true })];
    const { fixture, http } = setup([decor({ images: both })]);
    await open(fixture);
    (root(fixture).querySelector('.decor-version') as HTMLButtonElement).click(); // version 2
    fixture.detectChanges();
    press(fixture, '.decor-version-delete');
    const confirm = vi.mocked(TestBed.inject(ConfirmationService).confirm);
    expect(confirm.mock.lastCall![0].message).not.toContain('cartes');
    const req = http.expectOne(`${LIST}5/images/2/`);
    expect(req.request.method).toBe('DELETE');
    req.flush(decor());
    fixture.detectChanges();
    expect(root(fixture).querySelector('.decor-main')!.getAttribute('src')).toContain('/1.jpg');
    // The one the cards use: the confirmation says what is lost.
    press(fixture, '.decor-version-delete');
    expect(confirm.mock.lastCall![0].message).toContain('cartes');
    http.expectOne(`${LIST}5/images/1/`).flush(decor({ image_url: null, images: [] }));
    fixture.detectChanges();
    expect(root(fixture).querySelector('.decor-main')).toBeNull();
    expect(btn(fixture, '.decor-version-delete')).toBeNull();
    expect(root(fixture).querySelector('.decor-tile')!.textContent).toContain('à valider');
  });

  it('adds and deletes a decor', async () => {
    const { fixture, http } = setup([]);
    await Promise.resolve();
    const name = root(fixture).querySelector('.decor-new-name') as HTMLInputElement;
    name.value = ' Tribune ';
    name.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    press(fixture, '.decor-add');
    const req = http.expectOne(LIST);
    expect(req.request.body).toEqual({ name: 'Tribune' });
    req.flush(decor({ id: 9, name: 'Tribune', image_url: null, images: [] }));
    fixture.detectChanges();
    expect(root(fixture).querySelector('.decor-tile')!.textContent).toContain('à valider');
    press(fixture, '.decor-delete');
    const del = http.expectOne(`${LIST}9/`);
    expect(del.request.method).toBe('DELETE');
    del.flush(null);
    fixture.detectChanges();
    expect(root(fixture).querySelector('.decor-tile')).toBeNull();
  });

  it('measures its own picture, saves the measures, uses it as it is', async () => {
    const own = decor({ base_url: 'http://api.test/media/b.jpg', landmarks: { width: 10 } });
    const { fixture, http } = setup([own]);
    await open(fixture);
    expect(btn(fixture, '.decor-save').disabled).toBe(true);
    const width = root(fixture).querySelector('#pm-width') as HTMLInputElement;
    width.value = '4';
    width.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    press(fixture, '.decor-base-use');
    const patch = http.expectOne((r) => r.method === 'PATCH');
    expect(patch.request.body.landmarks).toEqual({ width: 4 });
    patch.flush({ ...own, landmarks: { width: 4 } });
    http.expectOne((r) => r.url.endsWith('/base/use/')).flush({ ...own, landmarks: { width: 4 }, images: [version(2), ...own.images] });
    fixture.detectChanges();
    expect(root(fixture).querySelector('.decor-validate')).not.toBeNull();
    expect(btn(fixture, '.decor-save').disabled).toBe(true);
  });

  it('three steps: each button is where it is used', async () => {
    const { fixture, http } = setup([decor({ images: [version(2), version(1, { current: true })] })]);
    await open(fixture);
    const step = (css: string) => root(fixture).querySelector(css)!.closest('section.step')?.querySelector('.step-number')?.textContent?.trim();
    expect(['#decor-prompt', '.decor-copy', '.decor-clean', '.decor-view-toggle', '.decor-base', '.decor-save'].map(step)).toEqual(Array(6).fill('1'));
    expect(step('.decor-generate')).toBe('2');
    expect(['.decor-main', '.decor-version', '.decor-version-delete'].map(step)).toEqual(['3', '3', '3']);
    expect(step('.decor-delete')).toBeUndefined();
    (root(fixture).querySelector('.decor-version') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(step('.decor-validate')).toBe('3');
    http.verify();
  });

  it('once drawing has started the viewpoint folds: the result is in sight', async () => {
    const { fixture, http } = setup();
    await open(fixture);
    press(fixture, '.decor-view-toggle');
    expect(root(fixture).querySelector('app-decor-viewpoint')).not.toBeNull();
    press(fixture, '.decor-generate');
    http.expectOne(`${LIST}5/generate/`).flush(decor());
    fixture.detectChanges();
    expect(root(fixture).querySelector('app-decor-viewpoint')).toBeNull();
    vi.advanceTimersByTime(200);
    http.expectOne(`${LIST}preview/`).flush(new Blob(['x']));
  });

  it('asks before the picture it was given is deleted', async () => {
    const own = decor({ base_url: 'http://api.test/media/b.jpg', landmarks: null });
    const { fixture, http } = setup([own]);
    await open(fixture);
    const confirm = vi.mocked(TestBed.inject(ConfirmationService).confirm);
    confirm.mockImplementationOnce(() => TestBed.inject(ConfirmationService));
    press(fixture, '.decor-base-remove');
    http.expectNone((r) => r.method === 'DELETE');
    press(fixture, '.decor-base-remove');
    http.expectOne((r) => r.method === 'DELETE' && r.url.endsWith('/base/')).flush(null);
    http.expectOne(LIST).flush([decor()]);
  });
});
