import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Landmarks, Place } from '../../api';
import { loadedContext } from '../../../testing/collection-context.testing';
import { featureTestProviders } from '../../../testing/feature-test.testing';
import { WATER_POLO } from '../../../testing/water-polo-terrain.testing';
import { PhotoMarksComponent } from './photo-marks.component';

const land = { ...WATER_POLO, pool: null, lines: [], ground: { z: 0, color: '#ffffff' } };
/** What the server answers for a flat picture 4 m wide. */
const PLACE: Place = { view: { x: 2, y: 1.13, z: 80, target_x: 2, target_y: 1.12, target_z: 0, zoom: 20 }, terrain: land };
const CORNERS = [[0.3, 0.4], [0.7, 0.4], [0.9, 0.9], [0.1, 0.9]];

function setup(marks: Landmarks | null) {
  vi.useFakeTimers();
  localStorage.setItem('lang', 'fr');
  TestBed.configureTestingModule({ providers: [...featureTestProviders(), loadedContext('owner')] });
  const fixture = TestBed.createComponent(PhotoMarksComponent);
  fixture.componentRef.setInput('url', 'http://api.test/a.jpg');
  fixture.componentRef.setInput('marks', marks);
  const sent: Landmarks[] = [];
  fixture.componentInstance.marksChange.subscribe((m) => {
    sent.push(m);
    fixture.componentRef.setInput('marks', m);
  });
  fixture.detectChanges();
  return { fixture, sent, http: TestBed.inject(HttpTestingController) };
}
const one = <T extends Element>(f: ComponentFixture<unknown>, css: string) => (f.nativeElement as HTMLElement).querySelector(css) as unknown as T;
const all = (f: ComponentFixture<unknown>, css: string) => (f.nativeElement as HTMLElement).querySelectorAll(css).length;
function set(f: ComponentFixture<unknown>, css: string, value: string) {
  const input = one<HTMLInputElement>(f, css);
  input.value = value;
  input.dispatchEvent(new Event('change'));
  f.detectChanges();
}
function answered(t: ReturnType<typeof setup>, body: unknown = PLACE, status = 200) {
  vi.advanceTimersByTime(300);
  const req = t.http.expectOne((r) => r.url.endsWith('/decors/landmarks/'));
  req.flush(body as object, { status, statusText: 'x' });
  t.fixture.detectChanges();
  return req.request.body as Landmarks;
}

describe('PhotoMarksComponent', () => {
  afterEach(() => vi.useRealTimers());

  it('a flat picture: a person of 1.80 m at the scale of its width', () => {
    const t = setup({ width: 4 });
    expect(answered(t)).toEqual({ width: 4 });
    const scale = Number(/scale\(([\d.]+)\)/.exec(one(t.fixture, '.pm-person').getAttribute('transform')!)![1]);
    expect(scale).toBeCloseTo((1.8 / 4) * 1600, 0);
    set(t.fixture, '#pm-width', '0');
    expect(one<HTMLInputElement>(t.fixture, '#pm-width').value).toBe('4');
    set(t.fixture, '#pm-width', '6.5');
    expect(t.sent).toEqual([{ width: 6.5 }]);
  });

  it('a perspective: corners and lengths are changed, the grid shows the ground', () => {
    const t = setup({ corners: CORNERS, size: [5, 4] });
    answered(t);
    expect([all(t.fixture, '.pm-corner'), all(t.fixture, '.pm-grid')]).toEqual([4, 6]);
    set(t.fixture, '#pm-away', '8');
    expect(t.sent.at(-1)).toEqual({ corners: CORNERS, size: [5, 8] });
    const board = one<SVGSVGElement>(t.fixture, 'svg');
    board.setPointerCapture = () => undefined;
    board.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1000, height: 500 }) as DOMRect;
    const send = (to: Element, name: string, x: number, y: number) => to.dispatchEvent(new MouseEvent(name, { clientX: x, clientY: y, button: 0, bubbles: true }));
    send(one(t.fixture, '.pm-corner'), 'pointerdown', 300, 200);
    send(board, 'pointermove', 250, 150);
    send(board, 'pointerup', 250, 150);
    send(board, 'pointermove', 10, 10);
    expect(t.sent.at(-1)!.corners![0]).toEqual([0.25, 0.3]);
    one(t.fixture, '.pm-corner').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    expect(t.sent.at(-1)!.corners![0]).toEqual([0.25, 0.297]);
    t.fixture.detectChanges();
    answered(t, { code: 'landmarks_impossible', detail: 'x' }, 400);
    expect(one(t.fixture, '.pm-error').textContent).toContain('Aucune perspective');
    expect(all(t.fixture, '.pm-grid')).toBe(0);
  });

  it('a picture that was never measured; each mode keeps its values', () => {
    const t = setup(null);
    expect(all(t.fixture, '.pm-sizes input')).toBe(0);
    const mode = (name: string) => {
      one<HTMLElement>(t.fixture, `[data-mode=${name}]`).click();
      t.fixture.detectChanges();
    };
    mode('flat');
    set(t.fixture, '#pm-width', '7');
    mode('corners');
    expect(t.sent.at(-1)!.size).toEqual([5, 5]);
    mode('flat');
    expect(t.sent.at(-1)).toEqual({ width: 7 });
  });
});
