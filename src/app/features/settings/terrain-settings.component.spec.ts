import { HttpTestingController } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ConfirmationService } from '@openng/optimus-ui/api';

import { ColorEnum, KindEnum, Terrain } from '../../api';
import { CollectionContext } from '../../core/api/collection-context';
import { WP_COLLECTION, loadedContext } from '../../../testing/collection-context.testing';
import { featureTestProviders } from '../../../testing/feature-test.testing';
import { WATER_POLO } from '../../../testing/water-polo-terrain.testing';
import { groundAt, limitsOf, movedCorner, movedPoint, newObject, outline, pointsOf } from './terrain';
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
  return { fixture, saved };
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
  it('an object covers its measures, turned; a goal hangs behind its posts', () => {
    const box = { ...newObject(KindEnum.Box, 'b', [5, 5]), width: 2, depth: 1 };
    expect(outline(box)).toBe('5.5,4 5.5,6 4.5,6 4.5,4');
    expect(outline({ ...box, angle: 90 })).toBe('6,5.5 4,5.5 4,4.5 6,4.5');
    expect(outline(WATER_POLO.objects[0])).toBe('0,8.5 0,11.5 -1.1,11.5 -1.1,8.5');
  });

  it('the parts of a line stay joined, a corner never crosses the other one', () => {
    const line = { ...WATER_POLO.lines[0] };
    expect(pointsOf(line).length).toBe(6);
    const bent = movedPoint(line, [2, 0], [3, 1]);
    expect([bent.segments[0].end, bent.segments[1].start]).toEqual([[3, 1], [3, 1]]);
    expect(movedCorner({ low: [0, 0], high: [4, 4] }, 'low', [9, -1]).low).toEqual([3.5, -1]);
  });

  it('limits and heights come from the hall and the pool', () => {
    expect(limitsOf(WATER_POLO)).toMatchObject({ x: [-14, 39], y: [-12, 34], target_z: [-1.8, 3] });
    expect([groundAt(WATER_POLO, 0, 0), groundAt(WATER_POLO, 0, 25), groundAt({ ...WATER_POLO, pool: null }, 0, 25)]).toEqual([0, 0.3, 0]);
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

  it('changes an object, and asks only for what counts for its kind', () => {
    const { fixture, saved } = setup(FREE);
    click(fixture, '[data-item=objects0]');
    set(fixture, '#tr-x', '1.5');
    set(fixture, '#tr-y', '');
    expect((all(fixture, '#tr-y')[0] as HTMLInputElement).value).toBe('10');
    expect(all(fixture, '#tr-seats').length).toBe(0);
    set(fixture, '#tr-kind', 'bench');
    set(fixture, '#tr-seats', '3');
    set(fixture, '#tr-name', 'Banc', 'input');
    click(fixture, '.tr-ok button');
    expect(saved()!.objects[0]).toMatchObject({ kind: 'bench', name: 'Banc', x: 1.5, y: 10, seats: 3, width: 4 });
    expect((all(fixture, '.tr-ok button')[0] as HTMLButtonElement).disabled).toBe(true);
  });

  it('adds a line, continues it, colours a part, forbids it', () => {
    const { fixture, saved } = setup(FREE);
    click(fixture, '[data-add=lines]');
    click(fixture, '.tr-part-add button');
    set(fixture, '.tr-parts tr:last-child select', 'red');
    set(fixture, '.tr-parts tr:first-child input', '3');
    const box = all(fixture, '#tr-forbidden')[0] as HTMLInputElement;
    expect(all(fixture, '#tr-framing').length).toBe(1);
    box.checked = true;
    box.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(all(fixture, '#tr-framing').length).toBe(0);
    click(fixture, '.tr-ok button');
    const line = saved()!.lines.at(-1)!;
    expect(line).toMatchObject({ style: 'floats', forbidden: true });
    expect(line.segments).toEqual([
      { start: [3, 0], end: [12.5, 20], color: ColorEnum.White },
      { start: [12.5, 20], end: [12.5, 40], color: ColorEnum.Red },
    ]);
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
});
