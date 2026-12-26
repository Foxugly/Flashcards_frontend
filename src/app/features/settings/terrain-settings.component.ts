import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { Subject, catchError, of, switchMap, timer } from 'rxjs';

import { ColorEnum, KindEnum, StyleEnum, Terrain, TerrainLine, TerrainObject, TerrainZone } from '../../api';
import { asDataUrl } from '../../shared/cards/data-url';
import { SettingsTab } from './settings-base';
import { COLORS, KINDS, Kind, OBJECTS, Point, movedCorner, movedLine, movedPoint, newObject, outline, pointsOf, round, unitOf, viewBox } from './terrain';
import { TerrainDrawingComponent } from './terrain-drawing.component';

const PREVIEW_MS = 300;
type Group = 'lines' | 'zones' | 'objects';
type Side = 'low' | 'high';
interface Picked {
  group: Group;
  index: number;
}
/** A point that is dragged, and the terrain once it is there. */
interface Handle {
  at: Point;
  move: (land: Terrain, to: Point) => Terrain;
}

/** The terrain of the collection, changed on its plan: what every view of it draws and checks. */
@Component({
  selector: 'app-terrain-settings',
  standalone: true,
  imports: [NgTemplateOutlet, TranslocoPipe, ButtonModule, InputTextModule, MessageModule, TerrainDrawingComponent],
  templateUrl: './terrain-settings.component.html',
  styleUrl: './terrain-settings.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TerrainSettingsComponent extends SettingsTab {
  protected readonly groups: readonly Group[] = ['lines', 'objects', 'zones'];
  protected readonly kinds = KINDS;
  protected readonly colors = COLORS;
  protected readonly styles = ['floats', 'paint'] as const;
  protected readonly ends = ['start', 'end'] as const;
  protected readonly axes = [0, 1] as const;
  protected readonly corners = (['low', 'high'] as const).flatMap((side) => ([0, 1] as const).map((axis) => ({ side, axis })));

  protected readonly saved = computed(() => this.ctx.collection()!.terrain);
  private readonly draft = signal<Terrain | null>(null);
  protected readonly land = computed(() => this.draft() ?? this.saved());
  protected readonly dirty = computed(() => this.draft() !== null);
  protected readonly picked = signal<Picked | null>(null);
  protected readonly preview = signal<string | null>(null);
  protected readonly drawing = signal(false);

  protected readonly box = computed(() => viewBox(this.land()));
  protected readonly unit = computed(() => unitOf(this.land()));
  protected readonly outlines = computed(() => this.land().objects.map(outline));
  protected readonly current = computed(() => {
    const p = this.picked();
    return p ? (this.land()[p.group][p.index] ?? null) : null;
  });
  protected readonly object = computed(() => (this.picked()?.group === 'objects' ? (this.current() as TerrainObject | null) : null));
  protected readonly line = computed(() => (this.picked()?.group === 'lines' ? (this.current() as TerrainLine | null) : null));
  protected readonly zone = computed(() => (this.picked()?.group === 'zones' ? (this.current() as TerrainZone | null) : null));
  protected readonly flags = computed(() => {
    const l = this.line();
    const out: ('checked' | 'forbidden' | 'framing' | 'surface')[] = ['checked', 'forbidden'];
    if (l?.checked && !l.forbidden) out.push('framing', ...(this.land().pool ? (['surface'] as const) : []));
    return out;
  });
  /** The corners of the zone, the ends of the line; without a choice, the pool's corners. */
  protected readonly handles = computed<Handle[]>(() => {
    const [line, zone, pool] = [this.line(), this.zone(), this.land().pool];
    const index = this.picked()?.index ?? 0;
    if (line) return pointsOf(line).map((at) => ({ at, move: (t, to) => replaced(t, 'lines', index, movedPoint(line, at, to)) }));
    const box = zone ?? (this.picked() ? null : pool);
    if (!box) return [];
    return (['low', 'high'] as const).map((side) => ({
      at: [box[side][0], box[side][1]],
      move: (t, to) => (zone ? replaced(t, 'zones', index, movedCorner(zone, side, to)) : { ...t, pool: movedCorner(pool!, side, to) }),
    }));
  });
  /** The server's words: which part is wrong. */
  protected readonly detail = computed(() => (this.errorKey() === 'errors.invalid_terrain' ? this.errorDetail() : ''));

  private readonly plan = viewChild.required<ElementRef<SVGSVGElement>>('plan');
  protected grabbed: { from: Point; land: Terrain; move: (land: Terrain, to: Point, from: Point) => Terrain } | null = null;
  private readonly wanted$ = new Subject<Terrain>();

  constructor() {
    super();
    const sub = this.wanted$
      .pipe(
        switchMap((terrain) =>
          timer(PREVIEW_MS).pipe(
            switchMap(() => this.api.terrainPreview({ slug: this.ctx.slug(), terrainPreview: { terrain } })),
            switchMap(asDataUrl),
            // A terrain that is not valid yet: the last good drawing stays.
            catchError(() => of(null)),
          ),
        ),
      )
      .subscribe((url) => {
        if (url) this.preview.set(url);
        this.drawing.set(false);
      });
    inject(DestroyRef).onDestroy(() => sub.unsubscribe());
    effect(() => {
      const land = this.land();
      this.drawing.set(true);
      this.wanted$.next(land);
    });
  }

  // --- the whole ---

  protected setLock(locked: boolean): void {
    const set = (): void => this.send({ ...this.saved(), locked });
    if (locked) set();
    else this.ask('terrain.unlock_confirm', set);
  }

  protected backToTemplate(): void {
    this.ask('terrain.template_confirm', () => this.send(null));
  }

  protected save(): void {
    this.send(this.land());
  }

  protected reset(): void {
    this.draft.set(null);
    this.pick(null);
    this.errorKey.set(null);
  }

  private send(terrain: Terrain | null): void {
    this.run(
      this.api.collectionsUpdate({ slug: this.ctx.slug(), patchedCollectionPatch: { terrain } }),
      (collection) => {
        this.ctx.collection.set(collection);
        this.draft.set(null);
        if (!this.current()) this.pick(null);
      },
      false,
    );
  }

  private edit(over: Partial<Terrain>): void {
    this.draft.set({ ...this.land(), ...over });
  }

  protected readonly setSize = (axis: 0 | 1) => (n: number) => this.edit({ size: put(this.land().size, axis, n) });
  protected readonly setWalls = (height: number) => this.edit({ hall: { ...this.land().hall, height } });
  protected readonly setDeep = (depth: number) => this.edit({ pool: { ...this.land().pool!, depth } });
  protected readonly setEdge = (z: number) => this.ground({ z });
  protected readonly setCorner = (box: 'hall' | 'pool', side: Side, axis: 0 | 1) => (n: number) => {
    const old = this.land()[box]!;
    this.edit({ [box]: { ...old, [side]: put(old[side], axis, n) } });
  };

  protected ground(over: Partial<Terrain['ground']>): void {
    this.edit({ ground: { ...this.land().ground, ...over } });
  }

  /** Around the field; without water everybody stands at the same height. */
  protected togglePool(wanted: boolean): void {
    const { size, hall, ground } = this.land();
    const low = [Math.max(-1, hall.low[0]), Math.max(-1, hall.low[1])];
    const high = [Math.min(size[0] + 1, hall.high[0]), Math.min(size[1] + 1, hall.high[1])];
    this.edit({ pool: wanted ? { low, high, depth: 1.8 } : null, ground: { ...ground, z: wanted ? 0.3 : 0 } });
  }

  // --- its parts ---

  protected isPicked(group: Group, index: number): boolean {
    const p = this.picked();
    return p?.group === group && p.index === index;
  }

  protected pick(what: Picked | null): void {
    this.picked.set(what);
  }

  protected add(group: Group): void {
    const [long, wide] = this.land().size;
    const middle: Point = [round(long / 2), round(wide / 2)];
    const name = `${this.i18n.translate('terrain.new_' + group)} ${this.land()[group].length + 1}`;
    if (group === 'objects') return this.append(group, newObject(KindEnum.Box, name, middle));
    if (group === 'zones') return this.append(group, { name, low: [round(long / 4), round(wide / 4)], high: [round((3 * long) / 4), round((3 * wide) / 4)], color: '#e08a3c' });
    this.append(group, {
      name,
      problem: '',
      style: this.land().pool ? StyleEnum.Floats : StyleEnum.Paint,
      width: this.land().pool ? 0.16 : 0.08,
      checked: true,
      framing: true,
      surface: false,
      forbidden: false,
      segments: [{ start: [middle[0], 0], end: [middle[0], wide], color: ColorEnum.White }],
    });
  }

  protected duplicate(): void {
    const { group } = this.picked()!;
    const name = `${this.current()!.name} (2)`.slice(0, 80);
    const [line, zone, object] = [this.line(), this.zone(), this.object()];
    if (line) this.append(group, { ...movedLine(line, 1, 1), name });
    if (zone) this.append(group, { ...zone, name, low: zone.low.map((n) => round(n + 1)), high: zone.high.map((n) => round(n + 1)) });
    if (object) this.append(group, { ...object, name, x: round(object.x + 1), y: round(object.y + 1) });
  }

  private append(group: Group, item: TerrainLine | TerrainZone | TerrainObject): void {
    const index = this.land()[group].length;
    this.edit({ [group]: [...this.land()[group], item] });
    this.pick({ group, index });
  }

  protected remove(): void {
    const { group, index } = this.picked()!;
    this.pick(null);
    this.edit({ [group]: (this.land()[group] as unknown[]).filter((_, i) => i !== index) });
  }

  protected change(over: Partial<TerrainLine> | Partial<TerrainZone> | Partial<TerrainObject>): void {
    const { group, index } = this.picked()!;
    this.draft.set(replaced(this.land(), group, index, { ...this.current()!, ...over }));
  }

  protected setFlag(flag: 'checked' | 'forbidden' | 'framing' | 'surface', on: boolean): void {
    this.change({ [flag]: on });
  }

  protected readonly setNumber = (key: string) => (n: number) => this.change({ [key]: n });
  protected readonly setZone = (side: Side, axis: 0 | 1) => (n: number) => this.change({ [side]: put(this.zone()![side], axis, n) });

  protected asked(o: TerrainObject): ('angle' | 'width' | 'depth' | 'height' | 'seats')[] {
    return OBJECTS[o.kind].asks.filter((k) => k !== 'color');
  }

  protected hasColor(o: TerrainObject): boolean {
    return OBJECTS[o.kind].asks.includes('color');
  }

  /** Another kind starts with its usual measures. */
  protected setKind(kind: Kind): void {
    const { name, x, y, angle } = this.object()!;
    this.change({ ...newObject(kind, name, [x, y]), angle });
  }

  protected setPart(index: number, over: Partial<TerrainLine['segments'][number]>): void {
    this.change({ segments: this.line()!.segments.map((s, i) => (i === index ? { ...s, ...over } : s)) });
  }

  protected setEnd(index: number, end: 'start' | 'end', axis: 0 | 1, input: HTMLInputElement): void {
    const old = this.line()!.segments[index][end];
    this.typed(input, old[axis], (n) => this.setPart(index, { [end]: put(old, axis, n) }));
  }

  /** Goes on from the last one, in the same direction. */
  protected addPart(): void {
    const { segments } = this.line()!;
    const last = segments[segments.length - 1];
    const end = [0, 1].map((i) => round(2 * last.end[i] - last.start[i]));
    this.change({ segments: [...segments, { ...last, start: [...last.end], end }] });
  }

  protected removePart(index: number): void {
    this.change({ segments: this.line()!.segments.filter((_, i) => i !== index) });
  }

  protected typed(input: HTMLInputElement, old: number, set: (n: number) => void): void {
    const n = input.valueAsNumber;
    if (Number.isFinite(n)) set(n);
    else input.value = String(old);
  }

  // --- on the plan ---

  protected grab(event: PointerEvent, group: Group, index: number): void {
    this.pick({ group, index });
    const [line, zone, object] = [this.line(), this.zone(), this.object()];
    this.hold(event, (t, [x, y], [fx, fy]) => {
      const [dx, dy] = [x - fx, y - fy];
      if (line) return replaced(t, group, index, movedLine(line, dx, dy));
      if (zone) return replaced(t, group, index, { ...zone, low: [round(zone.low[0] + dx), round(zone.low[1] + dy)], high: [round(zone.high[0] + dx), round(zone.high[1] + dy)] });
      return replaced(t, group, index, { ...object!, x: round(object!.x + dx), y: round(object!.y + dy) });
    });
  }

  protected grabHandle(event: PointerEvent, handle: Handle): void {
    this.hold(event, (t, to) => handle.move(t, to));
  }

  private hold(event: PointerEvent, move: (land: Terrain, to: Point, from: Point) => Terrain): void {
    event.stopPropagation();
    const from = this.at(event);
    if (event.button !== 0 || !from) return;
    this.plan().nativeElement.setPointerCapture?.(event.pointerId);
    this.grabbed = { from, land: this.land(), move };
  }

  protected drag(event: PointerEvent): void {
    const to = this.at(event);
    const g = this.grabbed;
    if (!g || !to || (to[0] === g.from[0] && to[1] === g.from[1] && !this.dirty())) return;
    this.draft.set(g.move(g.land, to, g.from));
  }

  /** In metres, by steps of 10 cm. */
  private at(event: PointerEvent): Point | null {
    const matrix = this.plan().nativeElement.getScreenCTM?.();
    if (!matrix) return null;
    const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(matrix.inverse());
    return [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10];
  }
}

function put(point: readonly number[], axis: 0 | 1, n: number): number[] {
  return axis ? [point[0], n] : [n, point[1]];
}

function replaced(land: Terrain, group: Group, index: number, item: TerrainLine | TerrainZone | TerrainObject): Terrain {
  return { ...land, [group]: (land[group] as unknown[]).map((old, i) => (i === index ? item : old)) };
}
