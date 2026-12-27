import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterRenderEffect, computed, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { Subject, catchError, of, switchMap, timer } from 'rxjs';

import { AssistOut, StyleEnum, Terrain, TerrainCorner, TerrainLine, TerrainModel, TerrainObject, TerrainPreview, TerrainZone } from '../../api';
import { asDataUrl } from '../../shared/cards/data-url';
import { AssistComponent } from './assist.component';
import { History } from './history';
import { ModelEditorComponent } from './model-editor.component';
import { SettingsTab } from './settings-base';
import { Point, belly, bendTo, closeUp, cornersPath, modelOf, movedCorner, movedLine, movedPoint, newModel, outline, pointsOf, rectangle, round, shifted, sidePath, sidesOf, unitOf, viewBox } from './terrain';
import { TerrainDrawingComponent } from './terrain-drawing.component';

const PREVIEW_MS = 300;
const ARROWS: Record<string, Point> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
type Group = 'lines' | 'zones' | 'objects';
interface Picked {
  group: Group;
  index: number;
}
/** A point that is dragged, and the terrain once it is there. */
interface Handle {
  at: Point;
  /** The middle of a side: it bends it. */
  bend?: true;
  move: (land: Terrain, to: Point) => Terrain;
}

/** The terrain of the collection, changed on its plan: what every view of it draws and checks. */
@Component({
  selector: 'app-terrain-settings',
  standalone: true,
  imports: [NgTemplateOutlet, TranslocoPipe, ButtonModule, InputTextModule, MessageModule, AssistComponent, ModelEditorComponent, TerrainDrawingComponent],
  templateUrl: './terrain-settings.component.html',
  styleUrl: './terrain-settings.component.scss',
  host: { '(window:keydown)': 'press($event)', '(input)': 'writing = $event.target', '(change)': 'writing = null' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TerrainSettingsComponent extends SettingsTab {
  protected readonly groups: readonly Group[] = ['lines', 'objects', 'zones'];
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
  protected readonly outlines = computed(() => this.land().objects.map((o) => outline(modelOf(this.land(), o), o)));
  protected readonly path = cornersPath;
  protected readonly side = sidePath;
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
  /** The colour of the whole line; empty when its parts have several. */
  protected readonly lineColor = computed(() => {
    const colors = new Set(this.line()?.segments.map((s) => s.color));
    return colors.size === 1 ? [...colors][0] : '';
  });
  /** The corners and the sides of the zone, the parts of the line; without a choice, the pool's. */
  protected readonly handles = computed<Handle[]>(() => {
    const [line, zone, pool] = [this.line(), this.zone(), this.land().pool];
    const index = this.picked()?.index ?? 0;
    if (line)
      return [
        ...line.segments.map((s, i): Handle => ({ at: belly(s), bend: true, move: (t, to) => replaced(t, 'lines', index, { ...line, segments: line.segments.map((old, k) => (k === i ? { ...old, bend: bendTo(s, to) } : old)) }) })),
        ...pointsOf(line).map((at): Handle => ({ at, move: (t, to) => replaced(t, 'lines', index, movedPoint(line, at, to)) })),
      ];
    const corners = zone?.corners ?? (this.picked() ? null : pool?.corners);
    if (!corners) return [];
    const set = (t: Terrain, next: TerrainCorner[]): Terrain => (zone ? replaced(t, 'zones', index, { ...zone, corners: next }) : { ...t, pool: { ...pool!, corners: next } });
    return [
      ...sidesOf(corners).map((s, i): Handle => ({ at: belly(s), bend: true, move: (t, to) => set(t, corners.map((c, k) => (k === i ? { ...c, bend: bendTo(s, to) } : c))) })),
      ...corners.map(({ at }, i): Handle => ({ at: [at[0], at[1]], move: (t, to) => set(t, movedCorner(corners, i, to)) })),
    ];
  });

  // --- the object that is picked ---

  protected readonly model = computed(() => (this.object() ? modelOf(this.land(), this.object()!) : null));
  /** How many objects change when this model does. */
  protected readonly sharing = computed(() => this.land().objects.filter((o) => o.model === this.object()?.model).length);
  protected readonly unused = computed(() => this.land().models.filter((m) => !this.land().objects.some((o) => o.model === m.key)).length);
  /** The preview comes near the object that is picked. */
  protected readonly near = signal(true);

  /** The precise settings are open, for whatever is picked. */
  protected readonly fine = signal(false);

  // --- step by step ---

  protected readonly history = new History<Terrain | null>(null);
  /** The field of the change that is being made, when it is typed letter by letter. */
  private field = '';
  /** A field whose value is not taken yet: the keyboard is its own. */
  protected writing: EventTarget | null = null;

  // --- with Claude ---

  /** What was just added, still as it came: Claude starts from nothing. */
  private readonly untouched = signal<unknown>(null);
  /** The lines of the last proposal: they are changed together. */
  protected readonly batch = signal<{ start: number; count: number } | null>(null);
  private readonly before = signal<{ draft: Terrain | null; key: string } | null>(null);
  protected readonly together = computed(() => {
    const [p, b] = [this.picked(), this.batch()];
    return p?.group === 'lines' && b && p.index >= b.start && p.index < b.start + b.count ? b : null;
  });
  /** One helper for each thing: what is asked for one never lands on another. */
  protected readonly assisted = computed(() => {
    const [p, b] = [this.picked(), this.together()];
    return b ? `lines${b.start}` : p ? p.group + p.index : '';
  });
  protected readonly undoable = computed(() => this.before()?.key === this.assisted());
  protected readonly objectDraft = computed(() => {
    const [o, m] = [this.object(), this.model()];
    return o && m && m.parts !== this.untouched() ? { model: m, color: o.color } : null;
  });
  protected readonly linesDraft = computed(() => {
    const [l, b] = [this.line(), this.together()];
    if (!l || l.segments === this.untouched()) return null;
    return b ? this.land().lines.slice(b.start, b.start + b.count) : [l];
  });

  /** The server's words: which part is wrong. */
  protected readonly detail = computed(() => (this.errorKey() === 'errors.invalid_terrain' ? this.errorDetail() : ''));

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly plan = viewChild.required<ElementRef<SVGSVGElement>>('plan');
  protected grabbed: { from: Point; land: Terrain; move: (land: Terrain, to: Point, from: Point) => Terrain } | null = null;
  private readonly wanted$ = new Subject<TerrainPreview>();

  constructor() {
    super();
    const sub = this.wanted$
      .pipe(
        switchMap((terrainPreview) =>
          timer(PREVIEW_MS).pipe(
            switchMap(() => this.api.terrainPreview({ slug: this.ctx.slug(), terrainPreview })),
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
    // Everything that one action changes is one step.
    effect(() => {
      this.draft();
      untracked(() => this.record());
    });
    afterRenderEffect(() => {
      this.picked();
      const list = this.host.nativeElement.querySelector<HTMLElement>('.tr-list');
      const item = list?.querySelector<HTMLElement>('[aria-pressed="true"]');
      if (!list || !item) return;
      const [top, bottom] = [item.offsetTop, item.offsetTop + item.offsetHeight];
      if (top < list.scrollTop) list.scrollTop = top;
      else if (bottom > list.scrollTop + list.clientHeight) list.scrollTop = bottom - list.clientHeight;
    });
    effect(() => {
      const [terrain, object] = [this.land(), this.near() ? this.object() : null];
      this.drawing.set(true);
      if (!object) return this.wanted$.next({ terrain });
      const { view, figure } = closeUp(terrain, object);
      this.wanted$.next({ terrain: { ...terrain, figures: [[...figure]] }, view });
    });
  }

  // --- the whole ---

  override unsaved(): boolean {
    return this.dirty();
  }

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
    this.forget();
    this.errorKey.set(null);
  }

  private send(terrain: Terrain | null): void {
    this.run(
      this.api.collectionsUpdate({ slug: this.ctx.slug(), patchedCollectionPatch: { terrain } }),
      (collection) => {
        this.ctx.collection.set(collection);
        this.draft.set(null);
        this.before.set(null);
        this.history.clear(null);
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
  protected readonly setWall = (side: 'low' | 'high', axis: 0 | 1) => (n: number) => {
    const { hall } = this.land();
    this.edit({ hall: { ...hall, [side]: put(hall[side], axis, n) } });
  };
  protected readonly setPool = (corners: TerrainCorner[]) => this.edit({ pool: { ...this.land().pool!, corners } });
  protected readonly setZone = (corners: TerrainCorner[]) => this.change({ corners });

  protected ground(over: Partial<Terrain['ground']>): void {
    this.edit({ ground: { ...this.land().ground, ...over } });
  }

  /** Around the field; without water everybody stands at the same height. */
  protected togglePool(wanted: boolean): void {
    const { size, hall, ground } = this.land();
    const low = [Math.max(-1, hall.low[0]), Math.max(-1, hall.low[1])];
    const high = [Math.min(size[0] + 1, hall.high[0]), Math.min(size[1] + 1, hall.high[1])];
    this.edit({ pool: wanted ? { corners: rectangle(low[0], low[1], high[0], high[1]), depth: 1.8 } : null, ground: { ...ground, z: wanted ? 0.3 : 0 } });
  }

  // --- its parts ---

  protected isPicked(group: Group, index: number): boolean {
    const p = this.picked();
    return p?.group === group && p.index === index;
  }

  protected pick(what: Picked | null): void {
    this.record();
    this.history.seal();
    this.picked.set(what);
  }

  protected add(group: Group): void {
    const { size, pool, models } = this.land();
    const [long, wide] = size;
    const middle: Point = [round(long / 2), round(wide / 2)];
    const name = `${this.i18n.translate('terrain.new_' + group)} ${this.land()[group].length + 1}`;
    if (group === 'objects') {
      const model = newModel(name, models);
      this.untouched.set(model.parts);
      this.edit({ models: [...models, model] });
      return this.append(group, { model: model.key, name, x: middle[0], y: middle[1], z: 0, angle: 0, scale: 1, color: '#8a8f94' });
    }
    if (group === 'zones') return this.append(group, { name, corners: rectangle(round(long / 4), round(wide / 4), round((3 * long) / 4), round((3 * wide) / 4)), color: '#e08a3c' });
    const segments = [{ start: [middle[0], 0], end: [middle[0], wide], bend: 0, color: '#ffffff' }];
    this.untouched.set(segments);
    this.batch.set(null);
    this.append(group, {
      name,
      problem: '',
      style: pool ? StyleEnum.Floats : StyleEnum.Paint,
      width: pool ? 0.16 : 0.08,
      dash: 0,
      gap: 0,
      checked: true,
      framing: true,
      surface: false,
      forbidden: false,
      segments,
    });
  }

  protected duplicate(): void {
    const { group } = this.picked()!;
    const name = `${this.current()!.name} (2)`.slice(0, 80);
    const [line, zone, object] = [this.line(), this.zone(), this.object()];
    if (line) this.append(group, { ...movedLine(line, 1, 1), name });
    if (zone) this.append(group, { ...zone, name, corners: shifted(zone.corners, 1, 1) });
    if (object) this.append(group, { ...object, name, x: round(object.x + 1), y: round(object.y + 1) });
  }

  private append(group: Group, item: TerrainLine | TerrainZone | TerrainObject): void {
    const index = this.land()[group].length;
    this.edit({ [group]: [...this.land()[group], item] });
    this.pick({ group, index });
  }

  /** The last object of a model takes it away. */
  protected remove(): void {
    const { group, index } = this.picked()!;
    const last = this.object() && this.sharing() === 1 ? this.object()!.model : null;
    this.pick(null);
    this.forget();
    this.edit({ [group]: (this.land()[group] as unknown[]).filter((_, i) => i !== index), ...(last ? { models: this.land().models.filter((m) => m.key !== last) } : {}) });
  }

  private forget(): void {
    this.batch.set(null);
    this.before.set(null);
  }

  // --- the model of an object ---

  protected setModel(model: TerrainModel): void {
    this.edit({ models: this.land().models.map((m) => (m.key === model.key ? model : m)) });
  }

  /** Another model; one that was only started goes away. */
  protected useModel(key: string): void {
    const old = this.model()!;
    const drop = old.parts === this.untouched() && this.sharing() === 1;
    this.change({ model: key });
    if (drop) this.edit({ models: this.land().models.filter((m) => m.key !== old.key) });
  }

  /** Its own copy: the other objects stay as they are. */
  protected detach(): void {
    const { key } = newModel('', this.land().models);
    this.edit({ models: [...this.land().models, { ...this.model()!, key, name: this.object()!.name }] });
    this.change({ model: key });
  }

  protected dropUnused(): void {
    const { models, objects } = this.land();
    this.edit({ models: models.filter((m) => objects.some((o) => o.model === m.key)) });
  }

  // --- what Claude proposes: in the draft, never saved here ---

  protected takeObject({ model, color }: AssistOut): void {
    const [o, old, fresh] = [this.object(), this.model(), !this.objectDraft()];
    if (!o || !old || !model) return;
    this.keep();
    this.setModel({ ...model, key: old.key, name: fresh ? model.name : old.name });
    this.change({ color: color ?? o.color, ...(fresh ? { name: model.name } : {}) });
  }

  protected takeLines({ lines }: AssistOut): void {
    const p = this.picked();
    if (!p || !lines?.length) return;
    const { start, count } = this.together() ?? { start: p.index, count: 1 };
    const all = this.land().lines;
    const old = this.linesDraft() ?? [];
    // What was chosen for a line stays when it is only redrawn.
    const kept = lines.map((l) => {
      const same = old.find((o) => o.name === l.name);
      return same ? { ...l, problem: same.problem, checked: same.checked, framing: same.framing, surface: same.surface, forbidden: same.forbidden } : l;
    });
    const draft = this.draft();
    this.edit({ lines: [...all.slice(0, start), ...kept, ...all.slice(start + count)] });
    this.batch.set({ start, count: kept.length });
    this.pick({ group: 'lines', index: start });
    this.before.set({ draft, key: this.assisted() });
  }

  private keep(): void {
    this.before.set({ draft: this.draft(), key: this.assisted() });
  }

  protected backToMine(): void {
    this.draft.set(this.before()!.draft);
    this.forget();
    if (!this.current()) this.pick(null);
  }

  protected change(over: Partial<TerrainLine> | Partial<TerrainZone> | Partial<TerrainObject>): void {
    const { group, index } = this.picked()!;
    this.draft.set(replaced(this.land(), group, index, { ...this.current()!, ...over }));
  }

  /** Letter after letter: one step for the field. */
  protected type(field: string, set: () => void): void {
    this.field = `${this.assisted()} ${field}`;
    set();
  }

  protected readonly rename = (name: string) => () => this.change({ name });
  protected readonly warn = (problem: string) => () => this.change({ problem });
  protected readonly renameModel = (name: string) => () => this.setModel({ ...this.model()!, name });

  protected setLineColor(color: string): void {
    this.change({ segments: this.line()!.segments.map((s) => ({ ...s, color })) });
  }

  protected setFlag(flag: 'checked' | 'forbidden' | 'framing' | 'surface', on: boolean): void {
    this.change({ [flag]: on });
  }

  protected readonly setNumber = (key: string) => (n: number) => this.change({ [key]: n });
  // --- the corners of a zone or of the pool ---

  protected cornerSetter(corners: TerrainCorner[], index: number, axis: 0 | 1, set: (next: TerrainCorner[]) => void): (n: number) => void {
    return (n) => set(corners.map((c, i) => (i === index ? { ...c, at: put(c.at, axis, n) } : c)));
  }

  protected bendSetter(corners: TerrainCorner[], index: number, set: (next: TerrainCorner[]) => void): (n: number) => void {
    return (bend) => set(corners.map((c, i) => (i === index ? { ...c, bend } : c)));
  }

  /** In the middle of the side that follows. */
  protected split(corners: TerrainCorner[], index: number): TerrainCorner[] {
    const at = [...belly(sidesOf(corners)[index])];
    return [...corners.slice(0, index), { ...corners[index], bend: 0 }, { at, bend: 0 }, ...corners.slice(index + 1)];
  }

  protected without(corners: TerrainCorner[], index: number): TerrainCorner[] {
    return corners.filter((_, i) => i !== index);
  }

  protected setPart(index: number, over: Partial<TerrainLine['segments'][number]>): void {
    this.change({ segments: this.line()!.segments.map((s, i) => (i === index ? { ...s, ...over } : s)) });
  }

  protected setEnd(index: number, end: 'start' | 'end', axis: 0 | 1, input: HTMLInputElement): void {
    const old = this.line()!.segments[index][end];
    this.typed(input, old[axis], (n) => this.setPart(index, { [end]: put(old, axis, n) }));
  }

  protected setBend(index: number, input: HTMLInputElement): void {
    this.typed(input, this.line()!.segments[index].bend, (bend) => this.setPart(index, { bend }));
  }

  /** Goes on from the last one, in the same direction. */
  protected addPart(): void {
    const { segments } = this.line()!;
    const last = segments[segments.length - 1];
    const end = [0, 1].map((i) => round(2 * last.end[i] - last.start[i]));
    this.change({ segments: [...segments, { ...last, bend: 0, start: [...last.end], end }] });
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
    const move = this.mover();
    this.hold(event, (t, [x, y], [fx, fy]) => move(t, x - fx, y - fy));
  }

  /** Moves what is picked from where it is now. */
  private mover(): (t: Terrain, dx: number, dy: number) => Terrain {
    const { group, index } = this.picked()!;
    const [line, zone, object] = [this.line(), this.zone(), this.object()];
    return (t, dx, dy) => {
      if (line) return replaced(t, group, index, movedLine(line, dx, dy));
      if (zone) return replaced(t, group, index, { ...zone, corners: shifted(zone.corners, dx, dy) });
      return replaced(t, group, index, { ...object!, x: round(object!.x + dx), y: round(object!.y + dy) });
    };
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

  /** The whole drag is one step. */
  protected release(): void {
    this.grabbed = null;
    this.record();
  }

  // --- undo, redo, arrows ---

  private record(): void {
    if (this.grabbed) return;
    this.history.record(this.draft(), this.field);
    this.field = '';
  }

  protected step(way: 'undo' | 'redo'): void {
    if (this.busy() || this.grabbed || this.saved().locked) return;
    this.record();
    const old = this.land();
    const draft = this.history[way]();
    if (draft === undefined) return;
    this.draft.set(draft);
    // An index only means the same thing in a list of the same length.
    const p = this.picked();
    if (this.land().lines.length !== old.lines.length) this.batch.set(null);
    this.before.set(null);
    if (p && this.land()[p.group].length !== old[p.group].length) this.pick(null);
  }

  protected press(event: KeyboardEvent): void {
    const on = event.target as HTMLElement;
    if (this.saved().locked || this.busy() || (on !== document.body && !this.host.nativeElement.contains(on))) return;
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && !event.altKey && (key === 'z' || key === 'y')) {
      if (on === this.writing || on.matches('textarea, input[type=text], input:not([type])')) return;
      event.preventDefault();
      return this.step(key === 'y' || event.shiftKey ? 'redo' : 'undo');
    }
    const way = ARROWS[event.key];
    if (!way || event.ctrlKey || event.metaKey || event.altKey || !this.current() || this.grabbed || !(on === document.body || on.closest('.tr-plan, .tr-list'))) return;
    event.preventDefault();
    const metres = event.shiftKey ? 1 : 0.1;
    this.type('arrows', () => this.draft.set(this.mover()(this.land(), way[0] * metres, way[1] * metres)));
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
