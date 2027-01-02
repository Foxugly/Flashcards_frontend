import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';

import { AssistOut, MarkerElement, MarkerLevel, MarkerShape } from '../../api';
import { OwnNamePipe, nameIn } from '../../shared/i18n/own-name';
import { NAME_MAX, SIZE, inRange } from '../cards/decor-markers';
import { SHAPES_MAX, boxOf, levelOf, paths } from '../cards/shapes';
import { AssistComponent } from './assist.component';
import { SettingsTab } from './settings-base';
import { ShapeEditorComponent } from './shape-editor.component';

/** The outlines of what is placed on a decor. A card keeps the key of a shape: a new drawing serves them all. */
@Component({
  selector: 'app-shapes-settings',
  standalone: true,
  imports: [FormsModule, TranslocoPipe, ButtonModule, DialogModule, InputTextModule, MessageModule, OwnNamePipe, AssistComponent, ShapeEditorComponent],
  template: `
    @if (!open() && errorKey(); as key) { <p-message class="shape-error" severity="error" role="alert">{{ key | transloco }} {{ usedBy() }}</p-message> }
    <p>{{ 'shapes.hint' | transloco }}</p>
    <ul class="shape-grid">
      @for (s of shapes(); track s.key) {
        <li class="shape-card" [attr.data-key]="s.key">
          <svg class="shape-preview" [attr.viewBox]="previewBox(s)" aria-hidden="true">
            @for (d of preview(s); track $index) { <path [attr.d]="d" /> }
          </svg>
          <strong>{{ s | ownName }}</strong>
          <small class="meta-hint">{{ level(s) | ownName }} · {{ s.size }} m</small>
          <span class="shape-actions">
            <p-button class="shape-edit" icon="pi pi-pencil" [text]="true" size="small" [ariaLabel]="('common.edit' | transloco) + ' ' + (s | ownName)" [disabled]="busy()" (onClick)="edit(s)" />
            <p-button class="shape-copy" icon="pi pi-copy" [text]="true" size="small" [ariaLabel]="('shapes.duplicate' | transloco) + ' ' + (s | ownName)" [disabled]="busy() || shapes().length >= max" (onClick)="duplicate(s)" />
            <p-button class="shape-delete" icon="pi pi-trash" severity="danger" [text]="true" size="small" [ariaLabel]="('common.delete' | transloco) + ' ' + (s | ownName)" [disabled]="busy() || shapes().length < 2" (onClick)="remove(s)" />
          </span>
        </li>
      }
    </ul>
    @if (shapes().length < max) {
      <p-button class="shape-add" severity="success" icon="pi pi-plus" [label]="'shapes.add' | transloco" [disabled]="busy()" (onClick)="create()" />
    }

    <p-dialog [header]="(isNew() ? 'shapes.add' : 'shapes.edit') | transloco" [visible]="open()" (visibleChange)="$event || draft.set(null)" [modal]="true" [style]="{ width: 'min(44rem, 96vw)' }" appendTo="body">
      @if (draft(); as d) {
        @if (errorKey(); as key) { <p-message severity="error" [text]="key | transloco" role="alert" /> }
        <div class="shape-form">
          <label class="shape-form-name">{{ 'settings.name' | transloco }}
            <input pInputText id="shape-name" [attr.maxlength]="nameMax" [placeholder]="'shapes.name_hint' | transloco" [ngModel]="d.name" (ngModelChange)="patch({ name: $event })" /></label>
          <label>{{ 'shapes.stands' | transloco }}
            <select id="shape-level" (change)="patch({ level: $any($event.target).value })">
              @for (l of levels(); track l.key) { <option [value]="l.key" [selected]="l.key === d.level">{{ l | ownName }}</option> }
            </select></label>
          <label>{{ 'shapes.size' | transloco }}
            <input pInputText id="shape-size" type="number" [min]="sizes[0]" [max]="sizes[1]" step="0.01" [ngModel]="d.size" (ngModelChange)="resize($event)" /></label>
        </div>
        <app-assist class="shape-assist" what="shape" [draft]="d.parts.length ? asked(d) : null" [undoable]="!!before()" (proposed)="take($event)" (undone)="back()" />
        @for (n of [version()]; track n) {
          <app-shape-editor [parts]="d.parts" (partsChange)="redraw($event)" [hides]="level(d).hides" />
        }
        <div class="shape-form-actions">
          <p-button severity="secondary" [outlined]="true" [label]="'common.cancel' | transloco" (onClick)="draft.set(null)" />
          <p-button class="shape-save" severity="success" icon="pi pi-check" [label]="'common.save' | transloco" [loading]="busy()" [disabled]="!ready()" (onClick)="save()" />
        </div>
      }
    </p-dialog>
  `,
  styles: `
    .shape-grid { list-style: none; margin: 0 0 1rem; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr)); gap: .75rem; }
    .shape-card { display: grid; justify-items: center; gap: .2rem; padding: .75rem .5rem .35rem; text-align: center; border: 1px solid var(--p-content-border-color); border-radius: .5rem; overflow-wrap: anywhere; }
    .shape-preview { width: 100%; height: 6rem; }
    .shape-preview path { fill: #ff2fd0; stroke: #400030; stroke-width: 1.5; vector-effect: non-scaling-stroke; }
    .shape-form { display: grid; grid-template-columns: repeat(auto-fit, minmax(9rem, 1fr)); gap: .75rem; margin-bottom: .75rem; }
    .shape-form label { display: grid; gap: .25rem; align-content: start; font-size: .9rem; }
    .shape-form input { width: 100%; min-width: 0; }
    .shape-form select { padding: .5rem; font: inherit; color: inherit; background: var(--p-content-background); border: 1px solid var(--p-content-border-color); border-radius: .4rem; }
    .shape-assist { margin-bottom: .75rem; }
    .shape-form-actions { display: flex; justify-content: flex-end; gap: .5rem; margin-top: .75rem; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShapesSettingsComponent extends SettingsTab {
  protected readonly max = SHAPES_MAX;
  protected readonly nameMax = NAME_MAX;
  protected readonly sizes = SIZE;
  protected readonly shapes = computed(() => this.ctx.collection()?.marker_shapes ?? []);
  protected readonly levels = computed(() => this.ctx.collection()?.marker_levels ?? []);
  /** Its `name` is the one of the screen, in `lang`. */
  protected readonly draft = signal<MarkerShape | null>(null);
  private lang = '';
  /** Metres for one unit of the drawing: an arm added above the head makes the shape taller, not its head smaller.
   * Null for a new drawing: it is as high as the size says. */
  private unit: number | null = null;
  protected readonly open = computed(() => this.draft() !== null);
  protected readonly isNew = computed(() => !this.shapes().some((s) => s.key === this.draft()?.key));
  protected readonly ready = computed(() => {
    const d = this.draft();
    return !!d && !!d.name.trim() && inRange(d.size) !== null && d.parts.length > 0 && boxOf(d.parts).high > 0;
  });
  /** The elements and the cards that keep a shape from being deleted. */
  protected readonly usedBy = computed(() => (this.errorKey() === 'errors.shape_in_use' ? this.errorDetail().replace(/^[^:]*: /, '') : ''));

  override unsaved(): boolean {
    const d = this.draft();
    if (!d) return false;
    const old = this.shapes().find((s) => s.key === d.key);
    return old ? JSON.stringify([d.name, d.level, d.size, d.parts]) !== JSON.stringify([nameIn(old, this.lang), old.level, old.size, old.parts]) : !!d.name.trim() || d.parts.length > 0;
  }

  protected level(shape: MarkerShape): MarkerLevel {
    return levelOf(this.levels(), shape);
  }

  /** A swimmer is shown as in the water, with what is under it. */
  protected preview(s: MarkerShape): string[] {
    return paths(s.parts);
  }

  protected previewBox(s: MarkerShape): string {
    const b = boxOf(s.parts);
    const edge = (b.high - b.low) * 0.03;
    return `${b.left - edge} ${-b.high - edge} ${b.right - b.left + 2 * edge} ${b.high - b.low + 2 * edge}`;
  }

  protected create(): void {
    this.edit({ key: newKey(), name: '', level: this.levels()[0]?.key ?? '', size: 1, parts: [] });
  }

  /** Before Claude's last proposal. */
  protected readonly before = signal<MarkerShape | null>(null);
  /** A drawing that comes from elsewhere: the board is measured again. */
  protected readonly version = signal(0);

  /** Claude needs a name to talk about it, even for a drawing that has none yet. */
  protected asked(d: MarkerShape): MarkerShape {
    return { ...d, name: d.name.trim() || this.i18n.translate('shapes.add') };
  }

  /** In the draft only: its level and its name, when it has one, stay. */
  protected take({ shape }: AssistOut): void {
    const d = this.draft();
    if (!d || !shape) return;
    this.before.set(d);
    this.show({ ...d, name: d.name.trim() ? d.name : shape.name, size: shape.size, parts: shape.parts });
  }

  protected back(): void {
    this.show(this.before()!);
    this.before.set(null);
  }

  private show(shape: MarkerShape): void {
    this.draft.set(shape);
    this.resize(shape.size);
    this.version.update((n) => n + 1);
  }

  protected edit(shape: MarkerShape): void {
    this.before.set(null);
    this.errorKey.set(null);
    this.lang = this.ctx.uiLang();
    this.draft.set({ ...shape, name: this.nameOf(shape) });
    this.resize(shape.size);
  }

  protected duplicate(shape: MarkerShape): void {
    this.edit({ ...shape, key: newKey(), name: '', names: undefined });
  }

  protected patch(over: Partial<MarkerShape>): void {
    this.draft.update((d) => d && { ...d, ...over });
  }

  protected resize(size: number): void {
    const parts = this.draft()?.parts ?? [];
    this.unit = parts.length && inRange(size) !== null ? size / boxOf(parts).high : null;
    this.patch({ size });
  }

  protected redraw(parts: number[][][]): void {
    const high = parts.length ? boxOf(parts).high : 0;
    this.patch({ parts });
    if (high > 0 && this.unit !== null) this.patch({ size: Math.min(SIZE[1], Math.max(SIZE[0], Math.round(this.unit * high * 100) / 100)) });
  }

  protected save(): void {
    const d = this.draft();
    if (!d || !this.ready() || this.busy()) return;
    const old = this.shapes().find((s) => s.key === d.key);
    const name = d.name.trim();
    const shape = old ? { ...d, name: old.name, names: old.names, ...this.renamed(old, name, this.lang) } : { ...d, name };
    if (!old) return this.send([...this.shapes(), shape]);
    // The elements that had its usual size follow.
    const elements = this.ctx.collection()?.marker_elements ?? [];
    const follows = elements.map((e) => (e.kind === old.key && e.size === old.size ? { ...e, size: shape.size } : e));
    this.send(this.shapes().map((s) => (s === old ? shape : s)), old.size === shape.size ? undefined : follows);
  }

  protected remove(shape: MarkerShape): void {
    this.ask('shapes.delete_confirm', () => this.send(this.shapes().filter((s) => s.key !== shape.key)));
  }

  private send(marker_shapes: MarkerShape[], marker_elements?: MarkerElement[]): void {
    this.run(
      this.api.collectionsUpdate({ slug: this.ctx.slug(), patchedCollectionPatch: { marker_shapes, ...(marker_elements ? { marker_elements } : {}) } }),
      (collection) => {
        this.ctx.collection.set(collection);
        this.draft.set(null);
      },
      false,
    );
  }
}

export function newKey(): string {
  return `s${Date.now().toString(36)}`;
}
