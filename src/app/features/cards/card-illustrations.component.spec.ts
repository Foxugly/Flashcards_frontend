import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Confirmation, ConfirmationService } from '@openng/optimus-ui/api';

import { API, featureTestProviders } from '../../../testing/feature-test.testing';
import { CardIllustrationsComponent } from './card-illustrations.component';

const BASE = `${API}/api/v1/collections/wp/cards/WP-001/`;
const LIST = `${BASE}images/`;

function row(id: number, over: Record<string, unknown> = {}) {
  return {
    id, url: `http://api.test/media/${id}.jpg`, origin: 'generated', state: 'ready', error: '', parent: null,
    scene: '', instruction: '', in_use: false, can_retouch: true, review: '', problems: [], decor_outdated: false, created_by: 'm@x.be', created_at: '2026-12-24T10:00:00Z',
    ...over,
  };
}
const SVG = row(1, { origin: 'deck', in_use: true, can_retouch: false });
const RUNNING = row(3, { state: 'running', url: null, can_retouch: false });

function setup(rows: unknown[], inputs: Record<string, unknown> = {}) {
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({ providers: featureTestProviders() });
  const fixture = TestBed.createComponent(CardIllustrationsComponent);
  const all = { slug: 'wp', code: 'WP-001', scene: 'Une scène', imageUrl: null, archived: false, disabled: false, ...inputs };
  for (const [k, v] of Object.entries(all)) fixture.componentRef.setInput(k, v);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  http.expectOne(LIST).flush(rows);
  fixture.detectChanges();
  return { fixture, http };
}

const root = (f: ComponentFixture<unknown>) => f.nativeElement as HTMLElement;
const btn = (f: ComponentFixture<unknown>, cls: string) => root(f).querySelector(`${cls} button`) as HTMLButtonElement;
const thumbs = (f: ComponentFixture<unknown>) => [...root(f).querySelectorAll('button.illus-thumb')] as HTMLButtonElement[];
const pressed = (f: ComponentFixture<unknown>) => thumbs(f).map((t) => t.getAttribute('aria-pressed'));

/** Claude finds nothing against the scene. */
function checked(http: HttpTestingController) {
  http.expectOne(`${BASE}image-scene/check/`).flush({ problems: [], scene: 'Une scène' });
}

function instruct(f: ComponentFixture<unknown>, text: string) {
  const area = root(f).querySelector('.illus-instruction') as HTMLTextAreaElement;
  area.value = text;
  area.dispatchEvent(new Event('input'));
  f.detectChanges();
}

describe('CardIllustrationsComponent', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }));
  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    vi.useRealTimers();
  });

  it('shows the image in use; selecting another sends nothing, « use » posts and emits', () => {
    const { fixture, http } = setup([row(2), SVG]);
    const used = vi.fn();
    fixture.componentInstance.used.subscribe(used);
    expect(pressed(fixture)).toEqual(['false', 'true']);
    expect(btn(fixture, '.illus-use')).toBeNull(); // already in use
    thumbs(fixture)[0].click();
    fixture.detectChanges();
    expect(pressed(fixture)).toEqual(['true', 'false']);
    btn(fixture, '.illus-use').click();
    const req = http.expectOne(`${BASE}images/2/use/`);
    expect(req.request.method).toBe('POST');
    req.flush({ code: 'WP-001' });
    expect(used).toHaveBeenCalledWith({ code: 'WP-001' });
    // The card's new image comes back through the input: the gallery reloads.
    fixture.componentRef.setInput('imageUrl', 'http://api.test/media/2.jpg');
    fixture.detectChanges();
    http.expectOne(LIST).flush([row(2, { in_use: true }), row(1)]);
  });

  it('generates, polls every 3 s, then selects the new image without using it', () => {
    const { fixture, http } = setup([SVG]);
    btn(fixture, '.illus-generate').click();
    checked(http);
    http.expectOne(`${BASE}images/generate/`).flush(RUNNING, { status: 202, statusText: 'Accepted' });
    fixture.detectChanges();
    expect(root(fixture).querySelector('.illus-running')).not.toBeNull();
    expect(btn(fixture, '.illus-generate').disabled).toBe(true);
    vi.advanceTimersByTime(2999);
    http.expectNone(LIST);
    vi.advanceTimersByTime(1);
    http.expectOne(LIST).flush([RUNNING, SVG]);
    vi.advanceTimersByTime(3000);
    http.expectOne(LIST).flush([row(3), SVG]);
    fixture.detectChanges();
    expect(pressed(fixture)).toEqual(['true', 'false']);
    expect(btn(fixture, '.illus-use')).not.toBeNull();
    vi.advanceTimersByTime(60000);
    http.expectNone(LIST);
  });

  it('keeps polling after a network error, and stops when destroyed', () => {
    const { fixture, http } = setup([RUNNING]);
    vi.advanceTimersByTime(3000);
    http.expectOne(LIST).error(new ProgressEvent('error'));
    vi.advanceTimersByTime(3000);
    http.expectOne(LIST).flush([RUNNING]);
    fixture.destroy();
    vi.advanceTimersByTime(60000);
    http.expectNone(LIST);
  });

  it('shows why the last attempt failed until a newer one is ready', () => {
    const failed = row(4, { state: 'failed', url: null, error: 'image_ai_refused' });
    const { fixture, http } = setup([failed, SVG]);
    expect(root(fixture).querySelector('.illus-error')!.textContent).toContain('Gemini');
    expect(thumbs(fixture).length).toBe(1);
    fixture.componentRef.setInput('imageUrl', 'x');
    fixture.detectChanges();
    http.expectOne(LIST).flush([row(5), failed, SVG]);
    fixture.detectChanges();
    expect(root(fixture).querySelector('.illus-error')).toBeNull();
  });

  it('a scene that contradicts its context stops before anything is drawn', () => {
    const { fixture, http } = setup([SVG], { decor: 7 });
    const conflict = vi.fn();
    fixture.componentInstance.conflict.subscribe(conflict);
    btn(fixture, '.illus-generate').click();
    fixture.detectChanges();
    expect(btn(fixture, '.illus-generate').disabled).toBe(true);
    const req = http.expectOne(`${BASE}image-scene/check/`);
    expect(req.request.body).toEqual({ scene: 'Une scène', decor: 7 });
    const answer = { problems: ['La table est loin.'], scene: 'Corrigée' };
    req.flush(answer);
    expect(conflict).toHaveBeenCalledWith(answer);
    http.expectNone(`${BASE}images/generate/`);
    fixture.componentInstance.generate(true); // seen by the editor: no second check
    http.expectOne(`${BASE}images/generate/`).flush(RUNNING);
  });

  it('a check that cannot run does not block the generation', () => {
    const { fixture, http } = setup([SVG]);
    btn(fixture, '.illus-generate').click();
    http.expectOne(`${BASE}image-scene/check/`).flush({ code: 'ai_unavailable' }, { status: 502, statusText: 'x' });
    http.expectOne(`${BASE}images/generate/`).flush(RUNNING);
  });

  it('lists what the automatic check doubts, and an old decor', () => {
    const problems = [{ kind: 'caps', severity: 'error', detail: 'Un bonnet rouge de trop.' }];
    const { fixture } = setup([row(2, { in_use: true, review: 'doubt', problems, decor_outdated: true })]);
    expect(root(fixture).querySelector('.illus-review')!.textContent).toContain('Un bonnet rouge de trop.');
    expect(root(fixture).querySelector('.illus-doubt')).not.toBeNull();
    expect(root(fixture).querySelector('.illus-outdated')).not.toBeNull();
  });

  /** The confirm dialog's request; nothing is accepted until the test does it. */
  function asked(): { last: () => Confirmation } {
    const service = TestBed.inject(ConfirmationService);
    const spy = vi.spyOn(service, 'confirm').mockImplementation(() => service);
    return { last: () => spy.mock.lastCall![0] };
  }

  it('deletes the selected image after a confirmation, then reloads the gallery', () => {
    const { fixture, http } = setup([row(2), SVG]);
    const confirm = asked();
    const used = vi.fn();
    fixture.componentInstance.used.subscribe(used);
    thumbs(fixture)[0].click();
    fixture.detectChanges();
    btn(fixture, '.illus-delete').click();
    http.expectNone(`${BASE}images/2/`); // not confirmed yet
    expect(confirm.last().message).toContain('image 2');
    expect(confirm.last().message).not.toContain("n'aura plus");
    confirm.last().accept!();
    const req = http.expectOne(`${BASE}images/2/`);
    expect(req.request.method).toBe('DELETE');
    req.flush({ code: 'WP-001' });
    expect(used).toHaveBeenCalledWith({ code: 'WP-001' });
    http.expectOne(LIST).flush([SVG]);
    fixture.detectChanges();
    expect(thumbs(fixture).length).toBe(1);
    expect(pressed(fixture)).toEqual(['true']);
  });

  it('warns that the card loses its image when the one in use is deleted', () => {
    const { fixture } = setup([row(2), SVG]);
    const confirm = asked();
    btn(fixture, '.illus-delete').click();
    expect(confirm.last().message).toContain("n'aura plus");
  });

  it('a confirmation answered on another card deletes nothing', () => {
    const { fixture, http } = setup([row(2, { in_use: true })]);
    const confirm = asked();
    btn(fixture, '.illus-delete').click();
    fixture.componentRef.setInput('code', 'WP-002');
    fixture.detectChanges();
    http.expectOne(LIST.replace('WP-001', 'WP-002')).flush([]);
    confirm.last().accept!();
    http.expectNone((r) => r.method === 'DELETE');
  });

  it('no deletion while an image is on its way, nor on an archived card', () => {
    const { fixture } = setup([RUNNING, SVG]);
    expect(btn(fixture, '.illus-delete').disabled).toBe(true);
    fixture.componentRef.setInput('archived', true);
    fixture.detectChanges();
    expect(btn(fixture, '.illus-delete').disabled).toBe(true);
  });

  it('an API refusal is shown', () => {
    const { fixture, http } = setup([SVG]);
    btn(fixture, '.illus-generate').click();
    checked(http);
    http.expectOne(`${BASE}images/generate/`).flush({ code: 'image_ai_not_configured' }, { status: 503, statusText: 'x' });
    fixture.detectChanges();
    expect(root(fixture).querySelector('.illus-error')!.textContent).toContain('configur');
  });

  it('retouches the selected image with the instruction', async () => {
    const { fixture, http } = setup([row(2, { in_use: true })]);
    expect(btn(fixture, '.illus-retouch').disabled).toBe(true); // no instruction yet
    await Promise.resolve(); // ngModel's first (empty) write
    instruct(fixture, ' Plus loin ');
    btn(fixture, '.illus-retouch').click();
    const req = http.expectOne(`${BASE}images/2/retouch/`);
    expect(req.request.body).toEqual({ instruction: 'Plus loin' });
    req.flush(RUNNING);
    fixture.detectChanges();
    await Promise.resolve(); // ngModel writes in a microtask
    const text = () => (root(fixture).querySelector('.illus-instruction') as HTMLTextAreaElement).value;
    expect(text()).toBe(' Plus loin '); // kept: Gemini has not answered yet
    vi.advanceTimersByTime(3000);
    http.expectOne(LIST).flush([row(3, { origin: 'retouched', instruction: 'Plus loin' }), row(2, { in_use: true })]);
    fixture.detectChanges();
    await Promise.resolve();
    expect(text()).toBe('');
  });

  it('a failed retouch, or a generation, keeps the instruction', async () => {
    const { fixture, http } = setup([row(2, { in_use: true })]);
    const text = () => (root(fixture).querySelector('.illus-instruction') as HTMLTextAreaElement).value;
    await Promise.resolve(); // ngModel's first (empty) write
    instruct(fixture, 'Plus loin');
    btn(fixture, '.illus-retouch').click();
    http.expectOne(`${BASE}images/2/retouch/`).flush(RUNNING);
    vi.advanceTimersByTime(3000);
    http.expectOne(LIST).flush([row(3, { state: 'failed', url: null, error: 'image_ai_unavailable', instruction: 'Plus loin' }), row(2, { in_use: true })]);
    fixture.detectChanges();
    await Promise.resolve();
    expect(text()).toBe('Plus loin');
    btn(fixture, '.illus-generate').click();
    checked(http);
    http.expectOne(`${BASE}images/generate/`).flush(RUNNING);
    vi.advanceTimersByTime(3000);
    http.expectOne(LIST).flush([row(3), row(2, { in_use: true })]);
    fixture.detectChanges();
    await Promise.resolve();
    expect(text()).toBe('Plus loin');
  });

  it('an SVG cannot be retouched: disabled, with the reason', () => {
    const { fixture } = setup([SVG]);
    instruct(fixture, 'Plus loin');
    expect(btn(fixture, '.illus-retouch').disabled).toBe(true);
    expect(root(fixture).querySelector('.illus-hint')!.textContent).toContain('SVG');
    expect(btn(fixture, '.illus-adapt').disabled).toBe(false);
  });

  it('adapts the scene and hands the text over', () => {
    const { fixture, http } = setup([SVG]);
    const adapted = vi.fn();
    fixture.componentInstance.adapted.subscribe(adapted);
    instruct(fixture, 'Plus loin');
    btn(fixture, '.illus-adapt').click();
    const req = http.expectOne(`${BASE}image-scene/adapt/`);
    expect(req.request.body).toEqual({ scene: 'Une scène', instruction: 'Plus loin' });
    req.flush({ scene: 'Nouvelle scène' });
    expect(adapted).toHaveBeenCalledWith('Nouvelle scène');
  });

  it('an archived card only shows its images', () => {
    const { fixture } = setup([row(2), SVG], { archived: true });
    thumbs(fixture)[0].click();
    fixture.detectChanges();
    expect(root(fixture).querySelector('.illus-adjust')).toBeNull();
    for (const cls of ['.illus-generate', '.illus-use']) expect(btn(fixture, cls).disabled, cls).toBe(true);
  });

  it('unsaved edits lock the paid and saving actions', () => {
    const { fixture } = setup([row(2), SVG], { disabled: true });
    instruct(fixture, 'x');
    thumbs(fixture)[0].click();
    fixture.detectChanges();
    for (const cls of ['.illus-generate', '.illus-use', '.illus-retouch']) expect(btn(fixture, cls).disabled, cls).toBe(true);
  });

  it('no scene: cannot generate', () => {
    const { fixture } = setup([SVG], { scene: ' ' });
    expect(btn(fixture, '.illus-generate').disabled).toBe(true);
  });

  it('drops the late answers of the previous card', () => {
    const { fixture, http } = setup([RUNNING]);
    const adapted = vi.fn();
    fixture.componentInstance.adapted.subscribe(adapted);
    instruct(fixture, 'x');
    btn(fixture, '.illus-adapt').click();
    const lateScene = http.expectOne(`${BASE}image-scene/adapt/`);
    vi.advanceTimersByTime(3000);
    const late = http.expectOne(LIST);
    fixture.componentRef.setInput('code', 'WP-002');
    fixture.detectChanges();
    http.expectOne(LIST.replace('WP-001', 'WP-002')).flush([row(9, { in_use: true })]);
    if (!late.cancelled) late.flush([row(3), SVG]);
    if (!lateScene.cancelled) lateScene.flush({ scene: 'Autre carte' });
    fixture.detectChanges();
    expect(thumbs(fixture).length).toBe(1);
    expect(root(fixture).querySelector('.illus-main')!.getAttribute('src')).toContain('/9.jpg');
    expect(adapted).not.toHaveBeenCalled();
    expect(btn(fixture, '.illus-adapt').disabled).toBe(true); // the instruction was the other card's
    vi.advanceTimersByTime(60000);
    http.expectNone(LIST);
  });
});
