import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, model } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';

import { KindEnum, ModelPart, TerrainModel } from '../../api';
import { KINDS, SIZES, newPart } from './terrain';

/** `objects.PARTS_MAX` */
const PARTS_MAX = 80;

/** The simple parts an object is made of, one after the other. */
@Component({
  selector: 'app-model-editor',
  standalone: true,
  imports: [TranslocoPipe, ButtonModule],
  template: `
    <div class="me-parts" role="group" [attr.aria-label]="'terrain.pieces' | transloco">
      @for (p of model().parts; track $index) {
        <button type="button" class="me-part" [attr.data-part]="$index" [attr.aria-pressed]="$index === index()" (click)="index.set($index)">
          <span class="me-dot" [style.background]="p.color ?? color()"></span> {{ 'terrain.p_' + p.kind | transloco }}
        </button>
      }
      @if (model().parts.length < max) {
        <button type="button" class="me-part me-add" (click)="add()"><i class="pi pi-plus" aria-hidden="true"></i> {{ 'terrain.add_piece' | transloco }}</button>
      }
    </div>
    @if (part(); as p) {
      <div class="me-form">
        <label>{{ 'terrain.kind' | transloco }}
          <select id="me-kind" (change)="setKind($any($event.target).value)">
            @for (k of kinds; track k) { <option [value]="k" [selected]="k === p.kind">{{ 'terrain.p_' + k | transloco }}</option> }
          </select></label>
        @for (s of sizes[p.kind]; track s) {
          <label>{{ 'terrain.s_' + s | transloco }}<input type="number" [id]="'me-' + s" [step]="s === 'columns' || s === 'rows' ? 1 : s === 'tilt' ? 15 : 0.05" [value]="p.size[$index]" (change)="setSize($index, $any($event.target))" /></label>
        }
        @if (p.kind === 'box') {
          <label>{{ 'terrain.o_angle' | transloco }}<input type="number" id="me-angle" step="15" [value]="p.angle" (change)="setAngle($any($event.target))" /></label>
        }
        <label>{{ 'terrain.color' | transloco }}<input type="color" id="me-color" [value]="p.color ?? color()" (change)="patch({ color: $any($event.target).value, top: null })" /></label>
      </div>
      <table class="me-points">
        <thead><tr><th>{{ 'terrain.along' | transloco }}</th><th>{{ 'terrain.ahead' | transloco }}</th><th>{{ 'terrain.up' | transloco }}</th><th></th></tr></thead>
        <tbody>
          @for (q of p.points; track $index) {
            @let i = $index;
            <tr>
              @for (n of q; track $index) { <td><input type="number" step="0.05" [attr.aria-label]="('terrain.' + axes[$index] | transloco) + ' ' + (i + 1)" [value]="n" (change)="setPoint(i, $index, $any($event.target))" /></td> }
              <td>@if (p.kind === 'panel') { <p-button icon="pi pi-times" severity="secondary" [text]="true" size="small" [ariaLabel]="'common.delete' | transloco" [disabled]="p.points.length < 4" (onClick)="dropPoint(i)" /> }</td>
            </tr>
          }
        </tbody>
      </table>
      <label class="me-check"><input type="checkbox" id="me-own" [checked]="p.color === null" (change)="patch({ color: $any($event.target).checked ? null : color(), top: null })" /> {{ 'terrain.same_color' | transloco }}</label>
      <label class="me-check"><input type="checkbox" id="me-ghost" [checked]="p.ghost" (change)="patch({ ghost: $any($event.target).checked })" /> {{ 'terrain.ghost' | transloco }}</label>
      <div class="me-actions">
        @if (p.kind === 'panel' && p.points.length < 12) { <p-button class="me-point" icon="pi pi-plus" severity="secondary" [text]="true" size="small" [label]="'terrain.add_corner' | transloco" (onClick)="addPoint()" /> }
        <p-button class="me-copy" icon="pi pi-copy" severity="secondary" [text]="true" size="small" [label]="'terrain.copy_piece' | transloco" [disabled]="model().parts.length >= max" (onClick)="copy()" />
        <p-button class="me-delete" icon="pi pi-trash" severity="danger" [text]="true" size="small" [label]="'terrain.delete_piece' | transloco" [disabled]="model().parts.length < 2" (onClick)="remove()" />
      </div>
    }
    <label class="me-check"><input type="checkbox" id="me-layered" [checked]="model().layered" (change)="model.set({ key: model().key, name: model().name, parts: model().parts, layered: $any($event.target).checked })" /> {{ 'terrain.layered' | transloco }}</label>
  `,
  styles: `
    :host { display: grid; gap: .75rem; width: 100%; }
    .me-parts { display: flex; flex-wrap: wrap; gap: .3rem; }
    .me-part { display: inline-flex; align-items: center; gap: .35rem; padding: .3rem .6rem; font: inherit; font-size: .85rem; color: inherit; background: transparent; border: 1px solid var(--p-content-border-color); border-radius: .4rem; cursor: pointer; }
    .me-part[aria-pressed='true'], .me-add { border-color: var(--p-primary-color); color: var(--p-primary-color); }
    .me-dot { width: .8rem; height: .8rem; border: 1px solid var(--p-content-border-color); border-radius: 50%; }
    .me-form { display: grid; grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr)); gap: .75rem; }
    label { display: grid; gap: .25rem; align-content: end; font-size: .9rem; }
    .me-check { display: flex; align-items: center; gap: .5rem; }
    input:not([type='checkbox']), select { width: 100%; min-width: 0; padding: .45rem; font: inherit; color: inherit; background: var(--p-content-background); border: 1px solid var(--p-content-border-color); border-radius: .4rem; }
    input[type='color'] { height: 2.5rem; padding: .2rem; }
    .me-points { width: 100%; border-collapse: collapse; font-size: .9rem; }
    .me-points th { text-align: left; font-weight: 600; }
    .me-points td { padding: .15rem .3rem .15rem 0; }
    .me-actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: .4rem; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ModelEditorComponent {
  readonly model = model.required<TerrainModel>();
  /** The colour of the object. */
  readonly color = input.required<string>();

  protected readonly max = PARTS_MAX;
  protected readonly kinds = KINDS;
  protected readonly sizes = SIZES;
  protected readonly axes = ['along', 'ahead', 'up'] as const;
  /** Another model starts with its first part. */
  protected readonly index = linkedSignal({ source: () => this.model().key, computation: () => 0 });
  protected readonly part = computed<ModelPart | null>(() => this.model().parts[this.index()] ?? this.model().parts[0] ?? null);

  private set(parts: ModelPart[]): void {
    this.model.set({ ...this.model(), parts });
  }

  protected patch(over: Partial<ModelPart>): void {
    const old = this.part();
    this.set(this.model().parts.map((p) => (p === old ? { ...p, ...over } : p)));
  }

  /** At the same place, with its usual measures. */
  protected setKind(kind: KindEnum): void {
    const old = this.part()!;
    const fresh = newPart(kind);
    const [from, to] = [fresh.points[0], old.points[0]];
    const points = fresh.points.map((p) => p.map((n, i) => tidy(n - from[i] + to[i])));
    this.patch({ ...fresh, points, color: old.color, ghost: old.ghost });
  }

  protected setSize(i: number, field: HTMLInputElement): void {
    this.typed(field, this.part()!.size[i], (n) => this.patch({ size: this.part()!.size.map((old, k) => (k === i ? n : old)) }));
  }

  protected setAngle(field: HTMLInputElement): void {
    this.typed(field, this.part()!.angle, (angle) => this.patch({ angle }));
  }

  protected setPoint(i: number, axis: number, field: HTMLInputElement): void {
    const { points } = this.part()!;
    this.typed(field, points[i][axis], (n) => this.patch({ points: points.map((p, k) => (k === i ? p.map((old, a) => (a === axis ? n : old)) : p)) }));
  }

  protected addPoint(): void {
    const { points } = this.part()!;
    const last = points[points.length - 1];
    this.patch({ points: [...points, last.map((n, i) => tidy((n + points[0][i]) / 2))] });
  }

  protected dropPoint(i: number): void {
    this.patch({ points: this.part()!.points.filter((_, k) => k !== i) });
  }

  protected add(): void {
    this.set([...this.model().parts, newPart(KindEnum.Box)]);
    this.index.set(this.model().parts.length - 1);
  }

  protected copy(): void {
    this.set([...this.model().parts, { ...this.part()! }]);
    this.index.set(this.model().parts.length - 1);
  }

  protected remove(): void {
    const old = this.part();
    this.set(this.model().parts.filter((p) => p !== old));
    this.index.set(Math.max(0, this.index() - 1));
  }

  private typed(field: HTMLInputElement, old: number, set: (n: number) => void): void {
    const n = field.valueAsNumber;
    if (Number.isFinite(n)) set(n);
    else field.value = String(old);
  }
}

function tidy(n: number): number {
  return Math.round(n * 1000) / 1000;
}
