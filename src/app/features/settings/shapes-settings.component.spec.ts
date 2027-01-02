import { HttpTestingController } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LanguageService } from '../../core/i18n/language.service';
import { ConfirmationService } from '@openng/optimus-ui/api';

import { MarkerShape } from '../../api';
import { CollectionContext } from '../../core/api/collection-context';
import { loadedContext } from '../../../testing/collection-context.testing';
import { API, featureTestProviders } from '../../../testing/feature-test.testing';
import { LEVELS, SHAPES } from '../../../testing/shapes.testing';
import { ShapesSettingsComponent } from './shapes-settings.component';

const URL = `${API}/api/v1/collections/wp/`;

async function setup() {
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({ providers: [...featureTestProviders(), loadedContext('owner')] });
  vi.spyOn(TestBed.inject(ConfirmationService), 'confirm').mockImplementation((c) => {
    c.accept?.();
    return TestBed.inject(ConfirmationService);
  });
  const ctx = TestBed.inject(CollectionContext);
  ctx.collection.update((c) => ({ ...c!, marker_shapes: SHAPES, marker_levels: LEVELS }));
  const fixture = TestBed.createComponent(ShapesSettingsComponent);
  const http = TestBed.inject(HttpTestingController);
  const settle = async () => {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  await settle();
  // The dialog is appended to the body.
  const one = <T extends Element>(css: string) => document.querySelector(css) as unknown as T;
  const unsaved = () => fixture.componentInstance.unsaved();
  const click = async (css: string) => {
    (one<HTMLElement>(`${css} button`) ?? one<HTMLElement>(css)).click();
    await settle();
  };
  const type = async (css: string, value: string) => {
    const input = one<HTMLInputElement>(css);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    await settle();
  };
  /** From one point of the board to others, in parts of its width and height. */
  const drag = async (target: () => Element, ...points: [number, number][]) => {
    const board = one<SVGSVGElement>('.se-board');
    board.setPointerCapture = () => undefined;
    board.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 800 }) as DOMRect;
    const send = (to: Element, name: string, [x, y]: [number, number]) =>
      to.dispatchEvent(new MouseEvent(name, { clientX: x * 1000, clientY: y * 800, button: 0, bubbles: true }));
    send(target(), 'pointerdown', points[0]);
    for (const p of points.slice(1)) send(board, 'pointermove', p);
    send(board, 'pointerup', points[points.length - 1]);
    await settle();
  };
  const saved = async (): Promise<MarkerShape[]> => {
    const req = http.expectOne(URL);
    const { marker_shapes } = req.request.body as { marker_shapes: MarkerShape[] };
    req.flush({ ...ctx.collection(), marker_shapes });
    await settle();
    return marker_shapes;
  };
  const board = () => one<Element>('.se-board');
  const parts = () => [...document.querySelectorAll('.se-part')];
  return { unsaved, fixture, http, settle, one, click, type, drag, saved, board, parts };
}

describe('ShapesSettingsComponent', () => {
  it('a name typed in another language is a translation', async () => {
    const t = await setup();
    const ctx = TestBed.inject(CollectionContext);
    ctx.collection.update((c) => ({ ...c!, languages: ['fr', 'nl', 'en'] }));
    TestBed.inject(LanguageService).switchLanguage('en');
    await t.click('[data-key=standing] .shape-edit');
    expect(t.one<HTMLInputElement>('#shape-name').value).toBe('Debout');
    expect(t.unsaved()).toBe(false);
    await t.type('#shape-name', 'Standing');
    expect(t.unsaved()).toBe(true);
    await t.click('.shape-save');
    expect((await t.saved())[1]).toMatchObject({ key: 'standing', name: 'Debout', names: { en: 'Standing' } });
    expect(t.one('[data-key=standing] strong').textContent).toBe('Standing');
  });

  it('draws a new shape: by hand, with an oval, then saves it', async () => {
    const t = await setup();
    expect(document.querySelectorAll('.shape-card').length).toBe(3);
    await t.click('.shape-add');
    expect(t.one<HTMLButtonElement>('.shape-save button').disabled).toBe(true);
    await t.type('#shape-name', ' Bras levé ');
    await t.drag(t.board, [0.4, 0.8], [0.4, 0.5], [0.6, 0.5], [0.6, 0.8]);
    await t.click('.se-tool[data-tool=oval]');
    await t.drag(t.board, [0.45, 0.3], [0.55, 0.5]);
    await t.drag(t.board, [0.1, 0.1], [0.1, 0.1]); // a click draws nothing
    expect(t.parts().length).toBe(2);
    await t.click('.shape-save');
    const shapes = await t.saved();
    expect(shapes.slice(0, 3)).toEqual(SHAPES);
    expect(shapes[3]).toMatchObject({ name: 'Bras levé', level: 'water', size: 1 });
    expect(shapes[3].key).toMatch(/^[a-z0-9-]{1,40}$/);
    expect(shapes[3].parts.map((p) => p.length)).toEqual([4, 24]);
    expect(t.one('.se-board')).toBeNull();
    t.http.verify();
  });

  it('a part above the head makes the shape taller, and its elements follow', async () => {
    const t = await setup();
    const ctx = TestBed.inject(CollectionContext);
    const own = { name: 'Arbitre', kind: 'standing', size: 1.8, text: '' };
    ctx.collection.update((c) => ({ ...c!, marker_elements: [own, { ...own, size: 1.6 }] }));
    await t.click('.shape-card[data-key=standing] .shape-edit');
    await t.click('.se-tool[data-tool=bar]');
    // The board shows 1.5 heights, from -0.3 to 1.2: its top edge is a fifth above the head.
    await t.drag(t.board, [0.5, 0.5], [0.6, 0]);
    expect(t.one<HTMLInputElement>('#shape-size').value).toBe('2.16');
    await t.click('.shape-save');
    const req = t.http.expectOne(URL);
    expect((req.request.body as { marker_elements: { size: number }[] }).marker_elements.map((e) => e.size)).toEqual([2.16, 1.6]);
    req.flush(ctx.collection()!);
  });

  it('moves, resizes, deletes a part and goes back', async () => {
    const t = await setup();
    await t.click('.shape-card[data-key=standing] .shape-edit');
    const path = () => t.parts()[0]?.getAttribute('d');
    const start = path();
    await t.drag(() => t.parts()[0], [0.5, 0.5], [0.6, 0.5]);
    const moved = path();
    expect(moved).not.toBe(start);
    await t.drag(() => t.one('.se-handle'), [0.7, 0.8], [0.8, 0.8]);
    expect(path()).not.toBe(moved);
    await t.click('.se-undo');
    expect(path()).toBe(moved);
    await t.click('.se-undo');
    expect(path()).toBe(start);
    await t.drag(() => t.parts()[0], [0.5, 0.5], [0.5, 0.5]);
    await t.click('.se-delete');
    expect(t.parts().length).toBe(0);
    expect(t.one<HTMLButtonElement>('.shape-save button').disabled).toBe(true);
  });

  it('renames one in place, copies one, and tells what keeps one from being deleted', async () => {
    const t = await setup();
    await t.click('.shape-card[data-key=object] .shape-edit');
    await t.type('#shape-name', 'Ballon');
    await t.click('.shape-save');
    expect(await t.saved()).toEqual([SHAPES[0], SHAPES[1], { ...SHAPES[2], name: 'Ballon' }]);
    await t.click('.shape-card[data-key=water] .shape-copy');
    await t.type('#shape-name', 'Copie');
    await t.click('.shape-save');
    const copy = (await t.saved())[3];
    expect(copy).toMatchObject({ name: 'Copie', parts: SHAPES[0].parts });
    expect(copy.key).not.toBe('water');
    await t.click('.shape-card[data-key=water] .shape-delete');
    t.http.expectOne(URL).flush({ code: 'shape_in_use', detail: 'Used by: Joueur blanc, WP-001' }, { status: 400, statusText: 'Bad Request' });
    await t.settle();
    expect(t.one('.shape-error').textContent).toContain('Joueur blanc, WP-001');
    expect(t.one('.shape-error').textContent).not.toContain('Used by');
  });

  it('Claude draws a shape, then goes back; its level stays and nothing is saved', async () => {
    const t = await setup();
    await t.click('.shape-add');
    const answer = async (shape: Partial<MarkerShape>) => {
      const req = t.http.expectOne(`${URL}terrain/assist/`);
      req.flush({ model: null, color: null, lines: null, note: '', shape: { key: 'proposal', name: 'Arbitre', level: 'x', size: 1.8, parts: [[[0, 0], [0.2, 0], [0, 1]]], ...shape } });
      await t.settle();
      return req.request.body as FormData;
    };
    await t.type('#as-text-shape', 'arbitre');
    await t.click('.as-go');
    expect((await answer({})).get('draft')).toBeNull();
    expect([t.one<HTMLInputElement>('#shape-name').value, t.one<HTMLInputElement>('#shape-size').value]).toEqual(['Arbitre', '1.8']);
    await t.type('#as-text-shape', 'bras levé');
    await t.click('.as-go');
    const sent = await answer({ size: 2.1, parts: [[[0, 0], [0.2, 0], [0, 1]], [[0, 0], [0.3, 0], [0, 1]]] });
    expect(JSON.parse(sent.get('draft') as string)).toMatchObject({ name: 'Arbitre', size: 1.8 });
    expect(t.parts().length).toBe(2);
    await t.click('.as-undo');
    expect(t.parts().length).toBe(1);
    await t.click('.shape-save');
    expect((await t.saved()).at(-1)).toMatchObject({ name: 'Arbitre', size: 1.8, level: LEVELS[0].key });
  });

  it('says what would be lost: a drawing that was changed, not one that was only opened', async () => {
    const t = await setup();
    expect(t.unsaved()).toBe(false);
    await t.click('.shape-edit');
    expect(t.unsaved()).toBe(false);
    await t.type('.shape-form-name input', 'Autre');
    expect(t.unsaved()).toBe(true);
  });
});
