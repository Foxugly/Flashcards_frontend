import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfirmationService } from '@openng/optimus-ui/api';

import { AssistOut, KindEnum, Terrain, TerrainModel, TerrainObject } from '../../api';
import { CollectionContext } from '../../core/api/collection-context';
import { WP_COLLECTION, loadedContext } from '../../../testing/collection-context.testing';
import { featureTestProviders } from '../../../testing/feature-test.testing';
import { WATER_POLO } from '../../../testing/water-polo-terrain.testing';
import { bendTo, belly, closeUp, cornersPath, drawnParts, groundAt, limitsOf, modelOf, movedCorner, movedPoint, newPart, outline, pointsOf, rectangle, sidePath } from './terrain';
import { TerrainSettingsComponent } from './terrain-settings.component';

const FREE: Terrain = { ...WATER_POLO, locked: false };
const URL = 'http://api.test/api/v1/collections/wp/';

function setup(terrain: Terrain) {
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({ providers: [...featureTestProviders(), loadedContext('owner')] });
  const ctx = TestBed.inject(CollectionContext);
  ctx.collection.set({ ...WP_COLLECTION, role: 'owner', terrain });
  vi.spyOn(TestBed.inject(ConfirmationService), 'confirm').mockImplementation(function (this: ConfirmationService, c) {
    c.accept?.();
    return this;
  });
  const fixture = TestBed.createComponent(TerrainSettingsComponent);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  const saved = (): Terrain | null => {
    const req = http.expectOne((r) => r.method === 'PATCH' && r.url === URL);
    const land = req.request.body.terrain as Terrain | null;
    req.flush({ ...ctx.collection(), terrain: land ?? WATER_POLO });
    fixture.detectChanges();
    return land;
  };
  /** What was asked to Claude; `answer` comes back. */
  const asked = (answer: Partial<AssistOut>): FormData => {
    const req = http.expectOne((r) => r.url === `${URL}terrain/assist/`);
    req.flush({ model: null, color: null, lines: null, shape: null, note: 'Mesures choisies.', ...answer });
    fixture.detectChanges();
    return req.request.body as FormData;
  };
  return { fixture, saved, asked, http };
}
const all = (f: ComponentFixture<unknown>, css: string) => [...(f.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(css)];
function click(f: ComponentFixture<unknown>, css: string) {
  all(f, css)[0].click();
  f.detectChanges();
}
function set(f: ComponentFixture<unknown>, css: string, value: string, type = 'change') {
  const input = all(f, css)[0] as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event(type));
  f.detectChanges();
}

describe('terrain maths', () => {
  const BOX: TerrainModel = { key: 'b', name: 'b', layered: false, parts: [{ ...newPart(KindEnum.Box), size: [2, 1, 1] }] };
  const AT: TerrainObject = { model: 'b', name: 'b', x: 5, y: 5, z: 0, angle: 0, scale: 1, color: '#112233' };

  it('an object covers its parts, turned and scaled; a grey guide does not count', () => {
    expect(outline(BOX, AT)).toBe('5.5,4 5.5,6 4.5,6 4.5,4');
    expect(outline(BOX, { ...AT, angle: 90, scale: 2 })).toBe('7,6 3,6 3,4 7,4');
    const ghost = { ...newPart(KindEnum.Ball), points: [[9, 9, 0]], ghost: true };
    expect(outline({ ...BOX, parts: [...BOX.parts, ghost] }, AT)).toBe('5.5,4 5.5,6 4.5,6 4.5,4');
    const goal = WATER_POLO.objects[0];
    expect(outline(modelOf(WATER_POLO, goal), goal)).toBe('0.04,8.46 0.04,11.54 -1.14,11.54 -1.14,8.46');
    expect(drawnParts(BOX, AT)[0]).toMatchObject({ fill: '#112233', opacity: 1 });
  });

  it('a side bends to where its middle is dragged', () => {
    const side = { start: [0, 0], end: [2, 0], bend: 1 };
    expect(sidePath(side)).toBe('M0 0A1 1 0 0 1 2 0');
    expect(sidePath({ ...side, bend: -1.5 })).toMatch(/ 1 0 2 0$/);
    expect(belly(side)).toEqual([1, -1]);
    expect(bendTo(side, [1.4, 0.8])).toBe(-0.8);
    expect(bendTo(side, [1, 0.1])).toBe(0);
    expect(cornersPath(rectangle(0, 0, 2, 1))).toBe('M0 0L2 0L2 1L0 1L0 0Z');
  });

  it('the preview comes near an object, inside the hall, with somebody beside it', () => {
    const { view, figure } = closeUp(WATER_POLO, { ...WATER_POLO.objects[0] });
    expect(Math.hypot(view.x, view.y - 10)).toBeGreaterThan(3);
    expect([view.target_x, view.target_y]).toEqual([0, 10]);
    expect(figure[1]).toBeGreaterThan(11);
  });

  it('the parts of a line stay joined, a corner never crosses the other one', () => {
    const line = { ...WATER_POLO.lines[0] };
    expect(pointsOf(line).length).toBe(6);
    const bent = movedPoint(line, [2, 0], [3, 1]);
    expect([bent.segments[0].end, bent.segments[1].start]).toEqual([[3, 1], [3, 1]]);
    const square = rectangle(0, 0, 4, 4);
    expect(movedCorner(square, 0, [9, -1])).toEqual(rectangle(3.5, -1, 4, 4));
    const five = [...square, { at: [-1, 2], bend: 0 }];
    expect(movedCorner(five, 0, [9, -1]).map((c) => c.at)).toEqual([[9, -1], [4, 0], [4, 4], [0, 4], [-1, 2]]);
  });

  it('limits and heights come from the hall and the pool', () => {
    expect(limitsOf(WATER_POLO)).toMatchObject({ x: [-14, 39], y: [-12, 34], target_z: [-1.8, 3] });
    expect([groundAt(WATER_POLO, 0, 0), groundAt(WATER_POLO, 0, 25), groundAt({ ...WATER_POLO, pool: null }, 0, 25)]).toEqual([0, 0.3, 0.3]);
    const round = { ...WATER_POLO, pool: { corners: [{ at: [9, 2], bend: 2.5 }, { at: [9, 7], bend: 2.5 }], depth: 1 } };
    expect([groundAt(round, 7, 4.5), groundAt(round, 11.4, 4.5), groundAt(round, 7, 2.5)]).toEqual([0, 0, 0.3]);
  });
});

describe('TerrainSettingsComponent', () => {
  it('a locked terrain is only unlocked', () => {
    const { fixture, saved } = setup(WATER_POLO);
    expect(all(fixture, '.tr-hit, .tr-edit, .tr-ok').length).toBe(0);
    click(fixture, '.tr-unlock button');
    expect(saved()).toEqual(FREE);
    expect(all(fixture, '.tr-edit').length).toBe(1);
  });

  it('changes an object, and the pieces of its model for all that use it', () => {
    const { fixture, saved } = setup(FREE);
    click(fixture, '[data-item=objects0]');
    set(fixture, '#tr-x', '1.5');
    set(fixture, '#tr-y', '');
    expect((all(fixture, '#tr-y')[0] as HTMLInputElement).value).toBe('10');
    set(fixture, '#tr-name', 'Mon but', 'input');
    expect(all(fixture, '.tr-shared').length).toBe(1);
    click(fixture, '[data-part="1"]');
    set(fixture, '#me-thickness', '0.2');
    click(fixture, '.tr-ok button');
    const land = saved()!;
    expect(land.objects[0]).toMatchObject({ model: 'goal', name: 'Mon but', x: 1.5, y: 10 });
    expect(land.models.find((m) => m.key === 'goal')!.parts[1].size).toEqual([0.2]);
    expect(land.models.length).toBe(FREE.models.length);
  });

  it('gives an object its own model', () => {
    const { fixture, saved } = setup(FREE);
    click(fixture, '[data-item=objects0]');
    click(fixture, '.tr-detach');
    expect(all(fixture, '.tr-shared').length).toBe(0);
    set(fixture, '#me-kind', 'panel');
    click(fixture, '.tr-ok button');
    const land = saved()!;
    const [mine, other] = [modelOf(land, land.objects[0]), modelOf(land, land.objects[1])];
    expect([mine.parts[0].kind, other.parts[0].kind]).toEqual(['panel', 'net']);
  });

  it('a new object is built by Claude, changed, undone; nothing is saved meanwhile', () => {
    const { fixture, saved, asked } = setup(FREE);
    click(fixture, '[data-add=objects]');
    expect((all(fixture, '.as-go button')[0] as HTMLButtonElement).disabled).toBe(true);
    set(fixture, '#as-text-object', 'panier de basket', 'input');
    click(fixture, '.as-go button');
    const hoop = { key: 'proposal', name: 'Panier', layered: false, parts: [newPart(KindEnum.Bar), newPart(KindEnum.Ring)] };
    const first = asked({ model: hoop, color: '#1f5fc4' });
    expect([first.get('what'), first.get('instruction'), first.get('draft')]).toEqual(['object', 'panier de basket', null]);
    expect(all(fixture, '.as-note')[0].textContent).toContain('Mesures choisies.');
    expect((all(fixture, '#tr-name')[0] as HTMLInputElement).value).toBe('Panier');
    set(fixture, '#as-text-object', 'plus haut', 'input');
    click(fixture, '.as-go button');
    const second = asked({ model: { ...hoop, parts: [newPart(KindEnum.Bar)] }, color: '#1f5fc4' });
    expect(JSON.parse(second.get('draft') as string)).toMatchObject({ color: '#1f5fc4', model: { parts: hoop.parts } });
    expect(all(fixture, '[data-part]').length).toBe(1);
    click(fixture, '.as-undo button');
    expect(all(fixture, '[data-part]').length).toBe(2);
    click(fixture, '.tr-ok button');
    const land = saved()!;
    expect(land.objects.at(-1)).toMatchObject({ name: 'Panier', color: '#1f5fc4' });
    expect(modelOf(land, land.objects.at(-1)!)).toMatchObject({ name: 'Panier', parts: hoop.parts });
  });

  it('a new marking may be several lines, changed together', () => {
    const { fixture, saved, asked } = setup(FREE);
    const count = FREE.lines.length;
    click(fixture, '[data-add=lines]');
    set(fixture, '#as-text-marking', 'zones des 6 m', 'input');
    click(fixture, '.as-go button');
    const line = (name: string) => ({ ...FREE.lines[0], name, problem: '' });
    expect(asked({ lines: [line('A'), line('B')] }).get('draft')).toBeNull();
    expect(all(fixture, '[data-item^=lines]').length).toBe(count + 2);
    expect(all(fixture, '.as-note')[0].textContent).toContain('Mesures choisies.');
    const box = all(fixture, '#tr-checked')[0] as HTMLInputElement;
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    set(fixture, '#as-text-marking', 'en jaune', 'input');
    click(fixture, '.as-go button');
    const sent = asked({ lines: [line('A'), line('B'), line('C')] });
    expect(JSON.parse(sent.get('draft') as string).map((l: { name: string }) => l.name)).toEqual(['A', 'B']);
    click(fixture, '.tr-ok button');
    const added = saved()!.lines.slice(count);
    expect(added.map((l) => [l.name, l.checked])).toEqual([['A', false], ['B', true], ['C', true]]);
  });

  it('an error of Claude is said, and what is there stays', () => {
    const { fixture, http } = setup(FREE);
    click(fixture, '[data-item=lines0]');
    set(fixture, '#as-text-marking', 'x', 'input');
    click(fixture, '.as-go button');
    http.expectOne(`${URL}terrain/assist/`).flush({ code: 'ai_bad_output', detail: '' }, { status: 502, statusText: 'x' });
    fixture.detectChanges();
    expect(all(fixture, 'app-assist [role=alert]')[0].textContent).toContain('Claude');
    expect((all(fixture, '#as-text-marking')[0] as HTMLTextAreaElement).value).toBe('x');
    expect((all(fixture, '.tr-ok button')[0] as HTMLButtonElement).disabled).toBe(true);
  });

  it('adds a line, continues it, bends and colours a part, dashes and forbids it', () => {
    const { fixture, saved } = setup(FREE);
    click(fixture, '[data-add=lines]');
    click(fixture, '.tr-part-add button');
    set(fixture, '.tr-parts tr:last-child input[type=color]', '#ff0000');
    set(fixture, '.tr-parts tr:last-child .tr-bend', '2');
    set(fixture, '.tr-parts tr:first-child input', '3');
    set(fixture, '#tr-dash', '0.5');
    set(fixture, '#tr-gap', '0.25');
    const box = all(fixture, '#tr-forbidden')[0] as HTMLInputElement;
    expect(all(fixture, '#tr-framing').length).toBe(1);
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(all(fixture, '#tr-framing').length).toBe(0);
    click(fixture, '.tr-ok button');
    const line = saved()!.lines.at(-1)!;
    expect(line).toMatchObject({ style: 'floats', forbidden: true, dash: 0.5, gap: 0.25 });
    expect(line.segments).toEqual([
      { start: [3, 0], end: [12.5, 20], bend: 0, color: '#ffffff' },
      { start: [12.5, 20], end: [12.5, 40], bend: 2, color: '#ff0000' },
    ]);
  });

  it('a zone gets another corner', () => {
    const { fixture, saved } = setup(FREE);
    click(fixture, '[data-add=zones]');
    click(fixture, '.tr-split button');
    set(fixture, '.tr-corners tbody tr:nth-child(2) td:nth-child(2) input', '1');
    click(fixture, '.tr-ok button');
    expect(saved()!.zones[0].corners.map((c) => c.at)).toEqual([[6.25, 5], [12.5, 1], [18.75, 5], [18.75, 15], [6.25, 15]]);
  });

  it('duplicates, deletes, cancels', () => {
    const { fixture } = setup(FREE);
    const count = () => all(fixture, '[data-item^=objects]').length;
    const before = count();
    click(fixture, '[data-item=objects0]');
    click(fixture, '.tr-copy button');
    expect(count()).toBe(before + 1);
    expect((all(fixture, '#tr-x')[0] as HTMLInputElement).value).toBe('1');
    click(fixture, '.tr-delete button');
    expect(count()).toBe(before);
    click(fixture, '.tr-cancel button');
    expect(count()).toBe(before);
    expect((all(fixture, '.tr-ok button')[0] as HTMLButtonElement).disabled).toBe(true);
  });

  it('without a pool everybody stands at 0; the template comes back whole', () => {
    const { fixture, saved } = setup(FREE);
    const pool = all(fixture, '#tr-pool')[0] as HTMLInputElement;
    pool.checked = false;
    pool.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(all(fixture, '#tr-deep').length).toBe(0);
    set(fixture, '#tr-long', '30');
    click(fixture, '.tr-ok button');
    expect(saved()).toMatchObject({ pool: null, ground: { z: 0 }, size: [30, 20] });
    click(fixture, '.tr-template button');
    expect(saved()).toBeNull();
    expect(all(fixture, '.tr-edit').length).toBe(0);
  });

  const value = (f: ComponentFixture<unknown>, css: string) => (all(f, css)[0] as HTMLInputElement).value;
  const disabled = (f: ComponentFixture<unknown>, css: string) => (all(f, css)[0] as HTMLButtonElement).disabled;
  function press(f: ComponentFixture<unknown>, key: string, over: KeyboardEventInit = {}, on: EventTarget = document.body) {
    const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...over });
    on.dispatchEvent(event);
    f.detectChanges();
    return event.defaultPrevented;
  }

  it('undoes and redoes, with the buttons or the keyboard; an added object is one step', () => {
    const { fixture } = setup(FREE);
    const count = () => all(fixture, '[data-item^=objects]').length;
    const before = count();
    expect([disabled(fixture, '.tr-undo button'), disabled(fixture, '.tr-redo button')]).toEqual([true, true]);
    click(fixture, '[data-add=objects]');
    set(fixture, '#tr-x', '3');
    set(fixture, '#tr-name', 'P', 'input');
    set(fixture, '#tr-name', 'Pa', 'input');
    click(fixture, '.tr-undo button');
    expect([value(fixture, '#tr-name'), value(fixture, '#tr-x')]).not.toContain('Pa');
    expect(value(fixture, '#tr-x')).toBe('3');
    expect(press(fixture, 'z', { ctrlKey: true })).toBe(true);
    expect(value(fixture, '#tr-x')).toBe('12.5');
    press(fixture, 'z', { ctrlKey: true });
    expect([count(), disabled(fixture, '.tr-ok button'), all(fixture, '#tr-name').length]).toEqual([before, true, 0]);
    press(fixture, 'y', { ctrlKey: true });
    press(fixture, 'Z', { ctrlKey: true, shiftKey: true });
    click(fixture, `[data-item=objects${before}]`);
    expect([count(), value(fixture, '#tr-x')]).toEqual([before + 1, '3']);
  });

  it('leaves the keyboard to a field that is written in', () => {
    const { fixture } = setup(FREE);
    click(fixture, '[data-item=objects0]');
    set(fixture, '#tr-x', '3');
    document.body.appendChild(fixture.nativeElement);
    const field = all(fixture, '#tr-name')[0];
    expect([press(fixture, 'z', { ctrlKey: true }, field), press(fixture, 'ArrowLeft', {}, field)]).toEqual([false, false]);
    expect(value(fixture, '#tr-x')).toBe('3');
  });

  it('what was abandoned comes back; a save starts the history again', () => {
    const { fixture, saved } = setup(FREE);
    click(fixture, '[data-item=objects0]');
    set(fixture, '#tr-x', '3');
    expect(fixture.componentInstance.unsaved()).toBe(true);
    click(fixture, '.tr-cancel button');
    expect(fixture.componentInstance.unsaved()).toBe(false);
    expect(disabled(fixture, '.tr-ok button')).toBe(true);
    click(fixture, '.tr-undo button');
    click(fixture, '.tr-ok button');
    expect(saved()!.objects[0].x).toBe(3);
    expect(disabled(fixture, '.tr-undo button')).toBe(true);
  });

  it('the arrows move what is picked: 10 cm, one metre with shift, one step to undo', () => {
    const { fixture, saved } = setup(FREE);
    expect(press(fixture, 'ArrowRight')).toBe(false);
    click(fixture, '[data-item=objects0]');
    const { x, y } = FREE.objects[0];
    press(fixture, 'ArrowRight');
    press(fixture, 'ArrowRight');
    expect(press(fixture, 'ArrowUp', { shiftKey: true })).toBe(true);
    expect([value(fixture, '#tr-x'), value(fixture, '#tr-y')]).toEqual([String(x + 0.2), String(y - 1)]);
    press(fixture, 'z', { ctrlKey: true });
    expect([value(fixture, '#tr-x'), value(fixture, '#tr-y')]).toEqual([String(x), String(y)]);
    click(fixture, '[data-item=lines0]');
    press(fixture, 'ArrowDown');
    click(fixture, '.tr-ok button');
    expect(saved()!.lines[0].segments[0].start[1]).toBeCloseTo(FREE.lines[0].segments[0].start[1] + 0.1, 5);
  });

  it('a drag on the plan is one step', () => {
    const { fixture } = setup(FREE);
    const plan = all(fixture, '.tr-plan')[0] as unknown as SVGSVGElement;
    vi.stubGlobal('DOMPoint', class { constructor(readonly x: number, readonly y: number) {} matrixTransform() { return this; } });
    plan.setPointerCapture = () => {};
    plan.getScreenCTM = () => ({ inverse: () => ({}) }) as DOMMatrix;
    const send = (on: Element, type: string, clientX: number, clientY: number) => {
      on.dispatchEvent(new MouseEvent(type, { bubbles: true, button: 0, clientX, clientY }));
      fixture.detectChanges();
    };
    send(all(fixture, 'polygon.tr-hit')[0], 'pointerdown', 0, 10);
    send(plan, 'pointermove', 1, 10);
    send(plan, 'pointermove', 2, 10);
    press(fixture, 'z', { ctrlKey: true });
    expect(value(fixture, '#tr-x')).toBe(String(FREE.objects[0].x + 2));
    send(plan, 'pointerup', 2, 10);
    press(fixture, 'z', { ctrlKey: true });
    expect(value(fixture, '#tr-x')).toBe(String(FREE.objects[0].x));
    expect(disabled(fixture, '.tr-undo button')).toBe(true);
    vi.unstubAllGlobals();
  });

  it('shows the essentials; the precise settings are folded and stay as they were left', () => {
    const { fixture } = setup(FREE);
    const inFold = (css: string) => !!all(fixture, css)[0].closest('details');
    const fold = () => all(fixture, 'details.tr-fine')[0] as HTMLDetailsElement;
    expect([inFold('#tr-long'), inFold('#tr-pool'), inFold('#tr-walls')]).toEqual([false, false, true]);
    click(fixture, '[data-item=objects0]');
    expect(fold().open).toBe(false);
    expect(['#tr-name', '#tr-color', '#tr-scale', '#tr-angle', 'app-assist'].map(inFold)).toEqual(Array(5).fill(false));
    expect(['#tr-x', '#tr-model', 'app-model-editor'].map(inFold)).toEqual(Array(3).fill(true));
    fold().open = true;
    fold().dispatchEvent(new Event('toggle'));
    fixture.detectChanges();
    click(fixture, '[data-item=lines0]');
    expect(fold().open).toBe(true);
    expect(['#tr-thick', '#tr-style', '#tr-dash', '.tr-parts', '#tr-checked'].map(inFold)).toEqual([false, false, true, true, true]);
  });

  it('one colour changes the whole line; a line of several colours keeps them', () => {
    const { fixture, saved } = setup(FREE);
    click(fixture, '[data-add=lines]');
    click(fixture, '.tr-part-add button');
    set(fixture, '#tr-line-color', '#ff0000');
    click(fixture, '.tr-ok button');
    expect(saved()!.lines.at(-1)!.segments.map((s) => s.color)).toEqual(['#ff0000', '#ff0000']);
    const mixed = FREE.lines.findIndex((l) => new Set(l.segments.map((s) => s.color)).size > 1);
    click(fixture, `[data-item=lines${mixed}]`);
    expect([all(fixture, '#tr-line-color').length, all(fixture, '.tr-colors').length]).toEqual([0, 1]);
  });
});
