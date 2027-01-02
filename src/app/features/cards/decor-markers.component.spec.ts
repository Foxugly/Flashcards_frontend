import { ComponentFixture, TestBed } from '@angular/core/testing';
import { LanguageService } from '../../core/i18n/language.service';

import { By } from '@angular/platform-browser';
import { ColorPicker } from '@openng/optimus-ui/colorpicker';
import { DecorView, Marker } from '../../api';
import { featureTestProviders } from '../../../testing/feature-test.testing';
import { LEVELS, SHAPES } from '../../../testing/shapes.testing';
import { WATER_POLO } from '../../../testing/water-polo-terrain.testing';
import { added, dragged, framed, incomplete, isFlat, outside, project, turnOf } from './decor-markers';
import { DecorMarkersComponent } from './decor-markers.component';

const VIEW: DecorView = { x: 15.5, y: 34, z: 5.2, target_x: 19.5, target_y: 0.5, target_z: -1.1, zoom: 1.1 };
/** The backdrop half under water. */
const SPLIT: DecorView = { x: 8.2, y: 8, z: 0.12, target_x: 0, target_y: 10.8, target_z: -0.05, zoom: 0.6 };
const LAND = { terrain: WATER_POLO, shapes: SHAPES, levels: LEVELS };
const ASPECT = 2752 / 1536;
const SWIMMER = { name: 'Joueur', kind: 'water', size: 0.38, text: 'joueur, bonnet bleu' };
const PANEL = { name: 'Panneau', kind: 'object', size: 1.1, text: '' };

function marker(ref = 'A', over: Partial<Marker> = {}): Marker {
  return { ref, kind: 'water', x: 24.3, y: 10, z: 0, text: 'Gardien', ...over };
}

describe('decor markers maths', () => {
  it('puts a marker where the server draws it', () => {
    // Printed by the server's `markers.place` for the same view.
    const a = project(VIEW, ASPECT, marker(), LAND);
    expect([a.x, a.y, a.metre].map((n) => +n.toFixed(5))).toEqual([0.75513, 0.54234, 0.0433]);
    const n = project(VIEW, ASPECT, marker('N', { kind: 'standing', x: 17.4, y: 22.4 }), LAND);
    expect([n.x, n.y, n.metre].map((v) => +v.toFixed(5))).toEqual([0.5452, 0.92148, 0.0884]);
  });

  it('stands at the height of its level, which hides what is below it or not', () => {
    const onStage = (z: number, hides: boolean) => ({ ...LAND, levels: [{ key: 'water', name: 'Podium', z, hides }] });
    const m = { ref: 'A', kind: 'water', x: VIEW.target_x, y: VIEW.target_y, z: 0, text: 'x' };
    expect(project(VIEW, ASPECT, m, onStage(1, true)).y).toBeLessThan(project(VIEW, ASPECT, m, onStage(0, true)).y);
  });

  it('on a flat picture, goes where the pointer goes and keeps its size', () => {
    const flat: DecorView = { x: 2, y: 1.13, z: 80, target_x: 2, target_y: 1.12, target_z: 0, zoom: 20 };
    const land = { ...LAND, terrain: { ...WATER_POLO, ground: { z: 0, color: '#ffffff' }, hall: { low: [0, 0], high: [4, 2.23], height: 20 } } };
    const m = { ref: 'A', kind: 'standing', x: 1, y: 1, z: 0, text: 'x' };
    const moved = dragged(flat, ASPECT, m, 0.25, 0.2, land);
    expect([moved.x, moved.y]).toEqual([2, expect.closeTo(1.45, 1)]);
    expect(project(flat, ASPECT, moved, land).metre).toBeCloseTo(project(flat, ASPECT, m, land).metre, 3);
    expect([isFlat(flat), isFlat(VIEW)]).toEqual([true, false]);
  });

  it('follows the pointer, on the water, on the deck and in the air', () => {
    for (const m of [marker(), marker('B', { kind: 'standing' }), marker('C', { kind: 'object', z: 1.5 })]) {
      const from = project(VIEW, ASPECT, m, LAND);
      const to = project(VIEW, ASPECT, dragged(VIEW, ASPECT, m, -0.2, 0.1, LAND), LAND);
      expect(to.x).toBeCloseTo(from.x - 0.2, 2);
      expect(to.y).toBeCloseTo(from.y + 0.1, 2);
      expect(to.metre).toBeGreaterThan(from.metre); // nearer, so larger
    }
    expect(dragged(VIEW, ASPECT, marker(), 0, -0.9, LAND)).toEqual(marker()); // the sky
  });

  it('with the camera on the water, down brings nearer without a leap', () => {
    const m = marker('A', { x: 3, y: 10 });
    const from = project(SPLIT, ASPECT, m, LAND);
    const to = project(SPLIT, ASPECT, dragged(SPLIT, ASPECT, m, 0.1, 0.1, LAND), LAND);
    expect(to.x).toBeCloseTo(from.x + 0.1, 1);
    expect(to.depth / from.depth).toBeCloseTo(Math.exp(-0.4), 1);
  });

  it('adds inside the picture, with the first free letter, up to Z', () => {
    for (const view of [VIEW, SPLIT]) {
      const markers: Marker[] = [];
      for (let i = 0; i < 26; i++) markers.push(added(view, ASPECT, markers, SWIMMER, LAND)!);
      expect(markers.map((m) => m.ref).join('')).toBe('ABCDEFGHIJKLMNOPQRSTUVWXYZ');
      expect(markers.filter((m) => outside(view, ASPECT, m, LAND))).toEqual([]);
      expect(added(view, ASPECT, markers, SWIMMER, LAND)).toBeNull();
      expect(added(view, ASPECT, markers.filter((m) => m.ref !== 'C'), SWIMMER, LAND)!.ref).toBe('C');
    }
  });

  it('the plan puts the camera at the bottom: left and right are those of the picture', () => {
    const from = (x: number, y: number, target_x: number, target_y: number): DecorView => ({ ...VIEW, x, y, target_x, target_y });
    const views = [VIEW, from(12, -14, 12, 19), from(8, 10, 25, 10), from(17, 10, 0, 10)];
    expect(views.map(turnOf).map((t) => (t + 360) % 360)).toEqual([0, 180, 270, 90]);
    for (const view of views) {
      const turn = (turnOf(view) * Math.PI) / 180;
      const across = (m: Marker) => m.x * Math.cos(turn) - m.y * Math.sin(turn);
      const [a, b] = [marker('A', { x: 11, y: 9 }), marker('B', { x: 14, y: 12 })];
      const inPicture = project(view, ASPECT, a, LAND).x < project(view, ASPECT, b, LAND).x;
      expect(across(a) < across(b)).toBe(inPicture);
    }
  });

  it('what the plan shows as in the picture is what the picture shows', () => {
    for (const view of [VIEW, SPLIT, { ...VIEW, x: 8, y: 10, z: 6, target_x: 25, target_y: 10 }]) {
      const corners = framed(view, ASPECT, WATER_POLO);
      const within = (x: number, y: number) => {
        const turns = corners.map(([ax, ay], i) => {
          const [bx, by] = corners[(i + 1) % corners.length];
          return (bx - ax) * (y - ay) - (by - ay) * (x - ax);
        });
        return turns.every((t) => t >= 0) || turns.every((t) => t <= 0);
      };
      let seen = 0;
      for (let x = -13.3; x < 39; x += 2.1) {
        for (let y = -11.3; y < 34; y += 2.1) {
          const shown = !outside(view, ASPECT, marker('A', { x, y }), LAND); // on the water
          expect(within(x, y)).toBe(shown);
          if (shown) seen++;
        }
      }
      expect(seen).toBeGreaterThan(5);
    }
  });

  it('knows what the server refuses', () => {
    expect(incomplete(VIEW, ASPECT, [marker()], LAND)).toBe(false);
    expect(incomplete(VIEW, ASPECT, [marker('A', { text: ' ' })], LAND)).toBe(true);
    expect(incomplete(VIEW, ASPECT, [marker('A', { x: -12, y: 33 })], LAND)).toBe(true);
  });
});

function setup(markers: Marker[] = []) {
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({ providers: featureTestProviders() });
  const fixture = TestBed.createComponent(DecorMarkersComponent);
  const set = (value: Marker[]) => fixture.componentRef.setInput('markers', value);
  fixture.componentRef.setInput('url', 'http://api.test/media/d.jpg');
  fixture.componentRef.setInput('view', VIEW);
  fixture.componentRef.setInput('elements', [SWIMMER, PANEL]);
  fixture.componentRef.setInput('levels', LEVELS);
  fixture.componentRef.setInput('shapes', SHAPES);
  fixture.componentRef.setInput('terrain', WATER_POLO);
  set(markers);
  const state = { markers };
  fixture.componentInstance.markersChange.subscribe((v) => {
    state.markers = v;
    set(v);
  });
  fixture.detectChanges();
  return { fixture, state };
}
const all = (f: ComponentFixture<unknown>, css: string) => [...(f.nativeElement as HTMLElement).querySelectorAll(css)];
const press = (f: ComponentFixture<unknown>, css: string) => {
  (all(f, css)[0] as HTMLButtonElement).click();
  f.detectChanges();
};

describe('DecorMarkersComponent', () => {
  beforeEach(() => ['', '.list-hidden'].forEach((k) => localStorage.removeItem(`flashcards.markers${k}`)));

  it('adds a letter that waits for its explanation', async () => {
    const { fixture, state } = setup();
    expect(all(fixture, '.mk-add').map((b) => b.textContent!.trim())).toEqual(['+ Joueur', '+ Panneau']);
    press(fixture, '.mk-add[data-kind="object"]');
    expect(state.markers).toMatchObject([{ ref: 'A', kind: 'object', size: 1.1, text: '' }]);
    expect(all(fixture, '.mk-label').length).toBe(1);
    expect(all(fixture, '.mk-unexplained').length).toBe(1);
    const input = all(fixture, '.mk-text')[0] as HTMLInputElement;
    input.value = 'Arbitre';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(state.markers[0].text).toBe('Arbitre');
    expect(all(fixture, '.mk-unexplained').length).toBe(0);
  });

  it('names what can be placed in the language of the site; the text stays as the prompt wants it', () => {
    const { fixture, state } = setup();
    fixture.componentRef.setInput('elements', [{ ...SWIMMER, names: { nl: 'Speler' } }]);
    TestBed.inject(LanguageService).switchLanguage('nl');
    fixture.detectChanges();
    expect(all(fixture, '.mk-add')[0].textContent!.trim()).toBe('+ Speler');
    press(fixture, '.mk-add');
    expect(state.markers[0].text).toBe('joueur, bonnet bleu');
  });

  it('has the colour of its element, even when placed before there were colours', () => {
    const blue = { ...SWIMMER, color: '#1565c0' };
    const { fixture, state } = setup([marker('A', { text: 'joueur, bonnet bleu, n° 2' }), marker('B', { text: 'autre' })]);
    fixture.componentRef.setInput('elements', [blue, PANEL]);
    fixture.detectChanges();
    const fills = () => Object.fromEntries(all(fixture, '.mk-figure').map((g) => [g.getAttribute('data-ref'), (g.querySelector('.mk-body') as SVGElement).style.fill]));
    expect(fills()).toEqual({ A: 'rgb(21, 101, 192)', B: 'rgb(255, 47, 208)' });
    press(fixture, '.mk-add[data-kind="water"]');
    expect(state.markers[2].color).toBe('#1565c0'); // a copy: the element may change
    fixture.debugElement.query(By.directive(ColorPicker)).triggerEventHandler('ngModelChange', '#00ff00');
    fixture.detectChanges();
    expect(fills()).toMatchObject({ C: 'rgb(0, 255, 0)' });
  });

  it('seen from above, a marker moves in metres, and the picture follows', () => {
    const { fixture, state } = setup([marker('A'), marker('B', { x: -12, y: 33 })]);
    const tab = (value: string) => {
      (all(fixture, `.mk-views p-tab[value="${value}"]`)[0] as HTMLElement).click();
      fixture.detectChanges();
    };
    const line = () => all(fixture, '.mk-figure[data-ref="A"] line')[0].getAttribute('x2');
    const before = line();
    expect(all(fixture, '.mp-plan').length).toBe(0);
    tab('above');
    expect((all(fixture, '.mk-stage')[0] as HTMLElement).hidden).toBe(true);
    const spot = (ref: string) => all(fixture, `.mp-marker[data-ref="${ref}"]`)[0];
    expect(spot('A').getAttribute('transform')).toContain('translate(24.3 10)');
    expect([spot('A'), spot('B')].map((m) => m.classList.contains('is-outside'))).toEqual([false, true]);
    spot('A').dispatchEvent(new Event('focus'));
    spot('A').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    fixture.detectChanges();
    expect(state.markers[0]).toMatchObject({ x: 24.05, y: 10, z: 0 });
    expect(all(fixture, '.mk-list li.is-selected')[0].getAttribute('data-ref')).toBe('A');
    // The plan as on a screen of 10 pixels a metre.
    const ground = all(fixture, '.mp-plan > g')[0] as SVGGElement;
    ground.getScreenCTM = () => ({ inverse: () => 0.1 }) as unknown as DOMMatrix;
    vi.stubGlobal('DOMPoint', class {
      constructor(private x: number, private y: number) {}
      matrixTransform(k: number) { return { x: this.x * k, y: this.y * k }; }
    });
    const point = (type: string, clientX: number, clientY: number) => Object.assign(new Event(type, { bubbles: true }), { button: 0, pointerId: 1, clientX, clientY });
    spot('A').dispatchEvent(point('pointerdown', 242, 101));
    spot('A').dispatchEvent(point('pointermove', 192, 121));
    fixture.detectChanges();
    expect(state.markers[0]).toMatchObject({ x: 19.05, y: 12 });
    all(fixture, '.mp-plan')[0].dispatchEvent(new Event('pointerup'));
    spot('A').dispatchEvent(point('pointermove', 100, 100));
    expect(state.markers[0].x).toBe(19.05);
    vi.unstubAllGlobals();
    tab('picture');
    expect(all(fixture, '.mp-plan').length).toBe(0);
    expect(line()).not.toBe(before);
  });

  it('shows who sent a ball, where it hit, and where it goes', () => {
    const ball = marker('A', { kind: 'object', x: 20, y: 14, z: 0.5, size: 0.22 });
    const { fixture, state } = setup([ball, marker('B', { kind: 'standing', size: 1.8 }), marker('C', { x: 15, y: 12 })]);
    const pick = (ref: string) => {
      all(fixture, `.mk-figure[data-ref="${ref}"]`)[0].dispatchEvent(new Event('focus'));
      fixture.detectChanges();
    };
    const arrows = () => all(fixture, '.mk-trail[data-ref="A"] .mk-arrow').length;
    pick('B');
    expect(all(fixture, '.mk-bounce, .mk-sender').length).toBe(0); // somebody standing
    pick('A');
    press(fixture, '.mk-bounce button');
    expect(state.markers[0].bounce).toEqual([20, 14, 0.5]);
    expect([arrows(), all(fixture, '.mk-burst').length]).toEqual([0, 1]); // still where it hit
    for (let i = 0; i < 12; i++) {
      all(fixture, '.mk-figure[data-ref="A"]')[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
      fixture.detectChanges();
    }
    expect(state.markers[0].bounce).toEqual([20, 14, 0.5]);
    expect(arrows()).toBe(1);
    const sender = all(fixture, '.mk-sender select')[0] as HTMLSelectElement;
    expect([...sender.options].map((o) => o.value)).toEqual(['', 'B', 'C']);
    sender.value = 'C';
    sender.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(state.markers[0].comes_from).toBe('C');
    expect(arrows()).toBe(2);
    expect(all(fixture, '.mk-arrow')[0].getAttribute('d')).toMatch(/^M[-\d. L]+Z$/);
    press(fixture, '.mk-list li[data-ref="C"] .mk-remove button');
    expect(state.markers[0].comes_from).toBeUndefined();
    expect(arrows()).toBe(1);
    pick('A');
    press(fixture, '.mk-bounce button');
    expect(state.markers[0].bounce).toBeUndefined();
    expect(all(fixture, '.mk-trail').length).toBe(0);
  });

  it('says when the place of a bounce is out of the picture, and brings it back', () => {
    const { fixture, state } = setup([marker('A', { kind: 'object', x: 20, y: 14, z: 0.5, size: 0.22, bounce: [-12, 33, 0] })]);
    expect(all(fixture, '.mk-outside').length).toBe(1);
    press(fixture, '.mk-back button');
    expect(state.markers[0].bounce).toBeUndefined();
    expect(all(fixture, '.mk-outside').length).toBe(0);
  });

  it('undoes and redoes; a drag or a text being typed is one step', () => {
    const { fixture, state } = setup([marker('A')]);
    const key = (target: EventTarget, k: string, over: KeyboardEventInit = {}) => {
      target.dispatchEvent(new KeyboardEvent('keydown', { key: k, ctrlKey: true, bubbles: true, cancelable: true, ...over }));
      fixture.detectChanges();
    };
    const off = (css: string) => (all(fixture, `${css} button`)[0] as HTMLButtonElement).disabled;
    expect([off('.mk-undo'), off('.mk-redo')]).toEqual([true, true]);
    const board = all(fixture, '.mk-board')[0];
    board.getBoundingClientRect = () => ({ width: 1000, height: 558 }) as DOMRect;
    const point = (type: string, clientX: number) => Object.assign(new Event(type, { bubbles: true }), { button: 0, pointerId: 1, clientX, clientY: 300 });
    const drag = (...xs: number[]) => {
      all(fixture, '.mk-figure')[0].dispatchEvent(point('pointerdown', 500));
      for (const x of xs) board.dispatchEvent(point('pointermove', x));
      board.dispatchEvent(point('pointerup', 0));
      fixture.detectChanges();
    };
    drag(480, 460);
    const once = state.markers[0].x;
    drag(490, 470);
    const twice = state.markers[0].x;
    expect(twice).toBeLessThan(once);
    const text = all(fixture, '.mk-text')[0] as HTMLInputElement;
    for (const value of ['G', 'Ga']) {
      text.value = value;
      text.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    }
    key(text, 'z'); // the text field's own undo
    expect(state.markers[0].text).toBe('Ga');
    key(document.body, 'z');
    expect(state.markers[0]).toMatchObject({ text: 'Gardien', x: twice });
    press(fixture, '.mk-undo button');
    expect(state.markers[0].x).toBe(once);
    key(document.body, 'z');
    expect(state.markers[0].x).toBe(24.3);
    expect(off('.mk-undo')).toBe(true);
    key(document.body, 'y');
    key(document.body, 'z', { shiftKey: true });
    expect(state.markers[0].x).toBe(twice);
    all(fixture, '.mk-figure')[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete' }));
    fixture.detectChanges();
    expect(state.markers).toEqual([]);
    key(document.body, 'z');
    expect(state.markers[0].ref).toBe('A');
  });

  it('a save keeps the history; another card or markers from elsewhere start a new one', () => {
    const { fixture, state } = setup([]);
    const canUndo = () => !(all(fixture, '.mk-undo button')[0] as HTMLButtonElement).disabled;
    const give = (name: string, value: unknown) => {
      fixture.componentRef.setInput(name, value);
      fixture.detectChanges();
    };
    press(fixture, '.mk-add[data-kind="water"]');
    const { ref, kind, ...rest } = state.markers[0];
    give('markers', [{ ...rest, kind, ref }]); // as the server answers
    expect(canUndo()).toBe(true);
    give('card', 'WP-002');
    expect(canUndo()).toBe(false);
    press(fixture, '.mk-add[data-kind="water"]');
    expect(canUndo()).toBe(true);
    give('markers', []); // « Annuler »
    expect(canUndo()).toBe(false);
  });

  it('the plan zooms on the marker in hand or the pointer, slides, and never leaves the plan', () => {
    const { fixture, state } = setup([marker('A', { x: 3, y: 10 }), marker('B', { x: 4, y: 10 })]);
    (all(fixture, '.mk-views p-tab[value="above"]')[0] as HTMLElement).click();
    fixture.detectChanges();
    const plan = all(fixture, '.mp-plan')[0];
    const box = () => plan.getAttribute('viewBox')!.split(' ').map(Number);
    const size = () => +/scale\((.+?)\)/.exec(all(fixture, '.mp-marker')[0].getAttribute('transform')!)![1];
    const [whole, letter] = [box(), size()];
    expect(all(fixture, '.mp-zoom-all').length).toBe(0);
    all(fixture, '.mp-marker[data-ref="A"]')[0].dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    press(fixture, '.mp-zoom-in button');
    press(fixture, '.mp-zoom-in button');
    press(fixture, '.mp-zoom-in button');
    let [left, top, width, height] = box();
    expect(width).toBeCloseTo(whole[2] / 1.5 ** 3);
    expect([left + width / 2, top + height / 2]).toEqual([expect.closeTo(3), expect.closeTo(10)]);
    expect(size()).toBeCloseTo(letter / 1.5 ** 3); // as big on screen: near markers come apart

    (all(fixture, '.mp-plan > g')[0] as SVGGElement).getScreenCTM = () => ({ inverse: () => 1 }) as unknown as DOMMatrix;
    vi.stubGlobal('DOMPoint', class {
      constructor(private x: number, private y: number) {}
      matrixTransform() { return { x: this.x, y: this.y }; }
    });
    const send = (type: string, clientX: number, clientY: number, over = {}) => {
      const event = Object.assign(new Event(type, { bubbles: true, cancelable: true }), { button: 0, pointerId: 1, clientX, clientY, ...over });
      plan.dispatchEvent(event);
      fixture.detectChanges();
      return event;
    };
    send('pointerdown', 12, 10);
    send('pointermove', 11, 11);
    expect(box()).toEqual([expect.closeTo(left + 1), expect.closeTo(top - 1), width, height]);
    send('pointermove', 999, 999);
    expect(box().slice(0, 2)).toEqual(whole.slice(0, 2));
    send('pointerup', 0, 0);
    send('pointermove', 5, 5);
    expect(box().slice(0, 2)).toEqual(whole.slice(0, 2));
    expect(state.markers[0]).toMatchObject({ x: 3, y: 10 });

    [left, top, width, height] = box();
    expect(send('wheel', 8, 9, { deltaY: -100, deltaMode: 0 }).defaultPrevented).toBe(false); // scrolls the page
    expect(box()[2]).toBe(width);
    expect(send('wheel', 8, 9, { deltaY: -100, deltaMode: 0, ctrlKey: true }).defaultPrevented).toBe(true);
    const near = box();
    expect(near[2]).toBeLessThan(width);
    expect((8 - near[0]) / near[2]).toBeCloseTo((8 - left) / width); // still under the pointer
    expect((9 - near[1]) / near[3]).toBeCloseTo((9 - top) / height);
    for (let i = 0; i < 12; i++) send('wheel', 8, 9, { deltaY: -100, deltaMode: 0, ctrlKey: true });
    expect(box()[2]).toBeCloseTo(whole[2] / 8);
    expect((all(fixture, '.mp-zoom-in button')[0] as HTMLButtonElement).disabled).toBe(true);
    press(fixture, '.mp-zoom-all button');
    expect(box()).toEqual(whole);
    expect((all(fixture, '.mp-zoom-out button')[0] as HTMLButtonElement).disabled).toBe(true);
    vi.unstubAllGlobals();
  });

  it('measures: from the marker in hand to the edges, and between two markers', () => {
    const { fixture, state } = setup([marker('A', { x: 18.79, y: 12 }), marker('B', { x: 15.79, y: 16 })]);
    (all(fixture, '.mk-views p-tab[value="above"]')[0] as HTMLElement).click();
    fixture.detectChanges();
    const numbers = () => all(fixture, '.mp-number').map((n) => n.textContent!.trim());
    expect(numbers()).toEqual([]);
    all(fixture, '.mp-marker[data-ref="A"]')[0].dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(numbers()).toEqual(['6,2 m', '8 m']);
    expect(all(fixture, '.mp-edges')[0].textContent).toContain('A : 6,2 m du bout du terrain, 8 m du bord');
    press(fixture, '.mp-ruler button');
    expect(numbers()).toEqual([]);
    (all(fixture, '.mp-plan > g')[0] as SVGGElement).getScreenCTM = () => ({ inverse: () => 1 }) as unknown as DOMMatrix;
    vi.stubGlobal('DOMPoint', class {
      constructor(private x: number, private y: number) {}
      matrixTransform() { return { x: this.x, y: this.y }; }
    });
    const plan = all(fixture, '.mp-plan')[0];
    const point = (type: string, clientX: number, clientY: number) => Object.assign(new Event(type, { bubbles: true }), { button: 0, pointerId: 1, clientX, clientY });
    all(fixture, '.mp-marker[data-ref="A"]')[0].dispatchEvent(point('pointerdown', 18.6, 12.2)); // near A: snaps
    plan.dispatchEvent(point('pointermove', 18.79, 2));
    fixture.detectChanges();
    expect(numbers()).toEqual(['10 m']);
    plan.dispatchEvent(point('pointermove', 15.9, 15.8));
    plan.dispatchEvent(point('pointerup', 0, 0));
    fixture.detectChanges();
    expect(all(fixture, '.mp-measured')[0].textContent).toBe('A – B : 5 m');
    expect(state.markers[0]).toMatchObject({ x: 18.79, y: 12 }); // measured, not moved
    press(fixture, '.mp-ruler button');
    all(fixture, '.mp-marker[data-ref="A"]')[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    fixture.detectChanges();
    expect(all(fixture, '.mp-measured')[0].textContent).toBe('A – B : 5,2 m'); // it follows
    press(fixture, '.mp-ruler-clear button');
    expect(all(fixture, '.mp-rule').length).toBe(0);
    vi.unstubAllGlobals();
  });

  it('the list can be hidden: the marker in hand and the faulty ones stay', () => {
    const markers = [marker('A'), marker('B'), marker('C', { text: '' }), marker('D', { x: -12, y: 33 })];
    const { fixture } = setup(markers);
    const rows = () => all(fixture, '.mk-list li').map((li) => li.getAttribute('data-ref')).join('');
    (all(fixture, '.mk-figure')[0] as SVGElement).dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(rows()).toBe('ABCD');
    expect(all(fixture, '.mk-list-toggle')[0].textContent).toContain('Masquer la liste (4)');
    press(fixture, '.mk-list-toggle button');
    expect(rows()).toBe('CD');
    expect(all(fixture, '.mk-label').length).toBe(3); // the picture keeps them
    (all(fixture, '.mk-figure[data-ref="B"]')[0] as SVGElement).dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    expect(rows()).toBe('BCD');
    TestBed.resetTestingModule();
    const again = setup(markers).fixture; // remembered
    expect(all(again, '.mk-list-toggle')[0].textContent).toContain('Afficher la liste (4)');
    press(again, '.mk-list-toggle button');
    expect(all(again, '.mk-list li').length).toBe(4);
  });

  it('starts with the text of its element; height and size follow for the selected one', () => {
    const { fixture, state } = setup();
    press(fixture, '.mk-add[data-kind="water"]');
    expect(state.markers[0].text).toBe('joueur, bonnet bleu');
    const slide = (css: string, value: string) => {
      const input = all(fixture, css)[0] as HTMLInputElement;
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };
    slide('.mk-height input', '0.8');
    slide('.mk-size input', '0.5');
    expect(state.markers[0]).toMatchObject({ z: 0.8, size: 0.5 });
    // Out of the water: its body shows, down to the surface.
    const [body] = all(fixture, '.mk-body path').map((p) => p.getAttribute('d')!);
    expect(Math.max(...body.match(/-?[\d.]+/g)!.map(Number))).toBeCloseTo(1.6, 3);
  });

  it('is dragged with the pointer, and stays in the picture', () => {
    const { fixture, state } = setup([marker()]);
    const board = all(fixture, '.mk-board')[0];
    board.setPointerCapture = () => undefined; // a made-up pointer cannot be captured
    vi.spyOn(board, 'getBoundingClientRect').mockReturnValue({ width: 1000, height: 558 } as DOMRect);
    const at = (target: Element, type: string, x: number, y: number) =>
      target.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y, button: 0, bubbles: true }));
    at(all(fixture, '.mk-label')[0], 'pointerdown', 755, 300);
    at(board, 'pointermove', 555, 300);
    const moved = state.markers[0];
    expect(project(VIEW, ASPECT, moved, LAND).x).toBeCloseTo(0.555, 2);
    at(board, 'pointermove', 5000, 300);
    expect(state.markers[0]).toEqual(moved);
    at(board, 'pointerup', 5000, 300);
    at(board, 'pointermove', 400, 300);
    expect(state.markers[0]).toEqual(moved);
  });

  it('moves with the arrows and goes away with Delete', () => {
    const { fixture, state } = setup([marker()]);
    const key = (name: string) => all(fixture, '.mk-figure')[0].dispatchEvent(new KeyboardEvent('keydown', { key: name }));
    key('ArrowLeft');
    fixture.detectChanges();
    expect(project(VIEW, ASPECT, state.markers[0], LAND).x).toBeLessThan(project(VIEW, ASPECT, marker(), LAND).x);
    key('Delete');
    expect(state.markers).toEqual([]);
  });

  it('a marker out of the picture says so, and comes back', () => {
    const { fixture, state } = setup([marker('A', { x: -12, y: 33 })]);
    expect(all(fixture, '.mk-label').length).toBe(0);
    press(fixture, '.mk-back button');
    expect(outside(VIEW, ASPECT, state.markers[0], LAND)).toBe(false);
    expect(all(fixture, '.mk-outside').length).toBe(0);
  });

  it('letters of players in contact do not hide each other', () => {
    const { fixture } = setup([marker('A'), marker('B', { x: 24.2 })]);
    const [a, b] = all(fixture, '.mk-label').map((l) => l.getAttribute('transform')!.match(/[\d.]+/g)!.map(Number));
    expect(Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]))).toBeGreaterThanOrEqual(40);
  });

  it('are copied, then pasted on another card', () => {
    press(setup([marker(), marker('B')]).fixture, '.mk-copy button');
    TestBed.resetTestingModule();
    const { fixture, state } = setup();
    press(fixture, '.mk-paste button');
    expect(state.markers).toEqual([marker(), marker('B')]);
    // In a collection without that shape.
    fixture.componentRef.setInput('shapes', [SHAPES[1]]);
    fixture.detectChanges();
    press(fixture, '.mk-paste button');
    expect(state.markers.map((m) => m.kind)).toEqual(['standing', 'standing']);
  });
});
