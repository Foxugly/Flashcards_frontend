import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DecorView } from '../../api';
import { featureTestProviders } from '../../../testing/feature-test.testing';
import { PRESETS, presetsOf, heightAt, heightPosition, mirrored, moved, sight } from './decor-viewpoint';
import { DecorViewpointComponent } from './decor-viewpoint.component';
import { limitsOf } from './terrain';
import { WATER_POLO } from '../../../testing/water-polo-terrain.testing';

const LIMITS = limitsOf(WATER_POLO);
const VIEW: DecorView = { x: 10, y: 15, z: 3, target_x: 0, target_y: 10, target_z: 0, zoom: 0.5 };

function setup(inputs: Record<string, unknown> = {}) {
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({ providers: featureTestProviders() });
  const fixture = TestBed.createComponent(DecorViewpointComponent);
  for (const [k, v] of Object.entries({ view: VIEW, saved: VIEW, terrain: WATER_POLO, ...inputs })) fixture.componentRef.setInput(k, v);
  const sent: DecorView[] = [];
  fixture.componentInstance.viewChange.subscribe((v) => {
    sent.push(v);
    fixture.componentRef.setInput('view', v);
  });
  fixture.detectChanges();
  return { fixture, sent };
}
const find = (f: ComponentFixture<unknown>, css: string) => (f.nativeElement as HTMLElement).querySelector(css)!;
function slide(f: ComponentFixture<unknown>, css: string, value: string) {
  const input = find(f, css) as HTMLInputElement;
  input.value = value;
  input.dispatchEvent(new Event('input'));
  f.detectChanges();
}

describe('decor viewpoint maths', () => {
  it('every ready-made view, and its mirror, is one the server accepts', () => {
    for (const { key, view } of PRESETS.flatMap((p) => [p, { key: `${p.key} mirrored`, view: mirrored(p.view, 25) }])) {
      for (const [name, [low, high]] of Object.entries(LIMITS)) {
        const value = view[name as keyof DecorView];
        expect(value >= low && value <= high, `${key} ${name} ${value}`).toBe(true);
      }
      expect(Math.hypot(view.x - view.target_x, view.y - view.target_y)).toBeGreaterThan(0.5);
    }
  });

  it('another terrain has its own ready-made views, inside its hall', () => {
    const land = { ...WATER_POLO, pool: null, size: [9, 18], hall: { low: [-3, -3], high: [12, 21], height: 6 } };
    const views = presetsOf(land, limitsOf(land));
    expect(views.map((p) => p.key)).toEqual(['all', 'above', 'corner', 'level']);
    for (const { view } of views) {
      expect(view.y).toBeLessThanOrEqual(21);
      expect(Math.hypot(view.x - view.target_x, view.y - view.target_y)).toBeGreaterThan(0.5);
    }
  });

  it('a move stays inside the limits, and never puts the camera on its target', () => {
    expect(moved(VIEW, 'camera', 100, -100, LIMITS)).toEqual({ ...VIEW, x: 39, y: -12 });
    expect(moved(VIEW, 'target', 100, -100, LIMITS)).toEqual({ ...VIEW, target_x: 39, target_y: -12 });
    expect(moved(VIEW, 'target', 10.2, 15, LIMITS)).toBe(VIEW);
  });

  it('the height slider goes back and forth, and is fine near the water', () => {
    expect([heightAt(0, LIMITS), heightAt(100, LIMITS)]).toEqual([0.1, 60]);
    for (const z of [0.1, 0.5, 3, 17.5, 60]) expect(heightAt(heightPosition(z, LIMITS), LIMITS)).toBeCloseTo(z, 1);
    expect(heightAt(10, LIMITS)).toBeLessThan(0.5);
  });

  it('zoom 0.5 sees 90 degrees around the target', () => {
    const [camera, a, b] = sight({ ...VIEW, x: 0, y: 0, target_x: 10, target_y: 0 }, 10).split(' ');
    expect([camera, a, b]).toEqual(['0,0', '10,-10', '10,10']);
  });
});

describe('DecorViewpointComponent', () => {
  it('a ready-made view in one click, the other goal, then back to the saved view', () => {
    const { fixture, sent } = setup();
    expect(find(fixture, '.vp-reset')).toBeNull();
    const box = [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('.vp-preset')].find((b) => b.textContent!.includes('Box'))!;
    box.click();
    fixture.detectChanges();
    expect(box.getAttribute('aria-pressed')).toBe('true');
    expect(sent.at(-1)).toEqual(PRESETS.find((p) => p.key === 'box')!.view);
    (find(fixture, '.vp-mirror button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(sent.at(-1)).toMatchObject({ x: 11.5, target_x: 22.4, y: 10 });
    (find(fixture, '.vp-reset button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(sent.at(-1)).toEqual(VIEW);
    expect(find(fixture, '.vp-reset')).toBeNull();
  });

  it('the arrow keys move the focused handle', () => {
    const { fixture, sent } = setup();
    find(fixture, '.vp-camera').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(sent.at(-1)).toEqual({ ...VIEW, x: 9.5 });
    find(fixture, '.vp-target').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect(sent.at(-1)).toEqual({ ...VIEW, x: 9.5, target_y: 10.5 });
  });

  it('the sliders change the height, the aim and the zoom', () => {
    const { fixture, sent } = setup();
    slide(fixture, '#view-height', '0');
    expect(sent.at(-1)!.z).toBe(0.1);
    expect(find(fixture, 'label[for=view-height] output').textContent).toContain("sous l'eau");
    slide(fixture, '#view-tilt', '-1');
    slide(fixture, '#view-zoom', '2');
    expect(sent.at(-1)).toEqual({ ...VIEW, z: 0.1, target_z: -1, zoom: 2 });
  });
});
