import { ChangeDetectionStrategy, Component, computed } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { ColorPickerModule } from '@openng/optimus-ui/colorpicker';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';

import { MarkerElement } from '../../api';
import { OwnNamePipe } from '../../shared/i18n/own-name';
import { ELEMENTS_MAX, NAME_MAX, PINK, SIZE, TEXT_MAX, inRange } from '../cards/decor-markers';
import { shapeOf } from '../cards/shapes';
import { SettingsTab } from './settings-base';

/** What the editors can place on a decor. A card keeps a copy: a change here only serves the next ones. */
@Component({
  selector: 'app-elements-settings',
  standalone: true,
  imports: [FormsModule, TranslocoPipe, ButtonModule, ColorPickerModule, InputTextModule, MessageModule, OwnNamePipe],
  template: `
    @if (errorKey(); as key) { <p-message severity="error" [text]="key | transloco" role="alert" /> }
    <p>{{ 'elements.hint' | transloco }}</p>
    <table class="settings-table">
      <thead>
        <tr>
          <th>{{ 'settings.name' | transloco }}</th><th>{{ 'markers.kind' | transloco }}</th><th>{{ 'elements.size' | transloco }}</th><th>{{ 'settings.color' | transloco }}</th><th>{{ 'elements.text' | transloco }}</th><th></th>
        </tr>
      </thead>
      <tbody>
        @for (e of elements(); track $index; let first = $first, last = $last, i = $index) {
          <tr class="element-row">
            <td><input pInputText class="element-name" [attr.maxlength]="nameMax" [attr.aria-label]="'settings.name' | transloco" [ngModel]="e | ownName" (change)="rename(i, $any($event.target))" /></td>
            <td>
              <select class="element-kind" [attr.aria-label]="'markers.kind' | transloco" (change)="setKind(i, $any($event.target).value)">
                @for (s of shapes(); track s.key) { <option [value]="s.key" [selected]="s.key === e.kind">{{ s | ownName }}</option> }
              </select>
            </td>
            <td><input pInputText class="element-size" type="number" [min]="sizes[0]" [max]="sizes[1]" step="0.01" [attr.aria-label]="'elements.size' | transloco" [ngModel]="e.size" (change)="resize(i, $any($event.target))" /></td>
            <td><p-colorpicker class="element-color" appendTo="body" [pt]="{ preview: { 'aria-label': ('settings.color' | transloco) + ' ' + (e | ownName) } }" [ngModel]="e.color ?? pink" (onChange)="picked = { index: i, color: $any($event.value) }" (onHide)="recolor(i)" /></td>
            <td><input pInputText class="element-text" [attr.maxlength]="textMax" [attr.aria-label]="'elements.text' | transloco" [ngModel]="e.text" (change)="update(i, { text: $any($event.target).value })" /></td>
            <td class="settings-row-actions">
              <p-button icon="pi pi-arrow-up" [text]="true" [ariaLabel]="'cards.move_up' | transloco" [disabled]="first || busy()" (onClick)="move(i, -1)" />
              <p-button icon="pi pi-arrow-down" [text]="true" [ariaLabel]="'cards.move_down' | transloco" [disabled]="last || busy()" (onClick)="move(i, 1)" />
              <p-button class="element-delete" icon="pi pi-trash" severity="danger" [text]="true" [ariaLabel]="('common.delete' | transloco) + ' ' + (e | ownName)" [disabled]="busy()" (onClick)="remove(i)" />
            </td>
          </tr>
        }
      </tbody>
      @if (elements().length < max) {
        <tfoot>
          <tr class="settings-add-row">
            <td><input pInputText id="element-new-name" [attr.maxlength]="nameMax" [attr.aria-label]="'settings.name' | transloco" [placeholder]="'elements.name_hint' | transloco" [(ngModel)]="draft.name" (keydown.enter)="add()" /></td>
            <td>
              <select id="element-new-kind" class="element-kind" [attr.aria-label]="'markers.kind' | transloco" [ngModel]="draft.kind" (ngModelChange)="draft.kind = $event; draft.size = usual($event)">
                @for (s of shapes(); track s.key) { <option [value]="s.key">{{ s | ownName }}</option> }
              </select>
            </td>
            <td><input pInputText id="element-new-size" type="number" [min]="sizes[0]" [max]="sizes[1]" step="0.01" [attr.aria-label]="'elements.size' | transloco" [(ngModel)]="draft.size" /></td>
            <td><p-colorpicker inputId="element-new-color" appendTo="body" [pt]="{ preview: { 'aria-label': 'settings.color' | transloco } }" [(ngModel)]="draft.color" /></td>
            <td><input pInputText id="element-new-text" [attr.maxlength]="textMax" [attr.aria-label]="'elements.text' | transloco" [placeholder]="'elements.text_hint' | transloco" [(ngModel)]="draft.text" (keydown.enter)="add()" /></td>
            <td class="settings-row-actions">
              <p-button class="element-add" severity="success" icon="pi pi-plus" [label]="'common.add' | transloco" [loading]="busy()" (onClick)="add()" />
            </td>
          </tr>
        </tfoot>
      }
    </table>
  `,
  styles: `
    .element-kind { padding: .5rem; font: inherit; color: inherit; background: var(--p-content-background); border: 1px solid var(--p-content-border-color); border-radius: .4rem; }
    td:nth-child(3) { width: 7rem; }
    td:nth-child(5) { width: 40%; min-width: 14rem; }
  `,
  changeDetection: ChangeDetectionStrategy.Default,
})
export class ElementsSettingsComponent extends SettingsTab {
  protected readonly sizes = SIZE;
  protected readonly pink = PINK;
  protected readonly nameMax = NAME_MAX;
  protected readonly textMax = TEXT_MAX;
  protected readonly max = ELEMENTS_MAX;
  protected readonly elements = computed(() => this.ctx.collection()?.marker_elements ?? []);
  protected readonly shapes = computed(() => this.ctx.collection()?.marker_shapes ?? []);
  protected draft = this.blank();
  /** The picker speaks at every move of the mouse: saved once, when it closes. */
  protected picked: { index: number; color: string } | null = null;

  override unsaved(): boolean {
    return !!(this.draft.name.trim() || this.draft.text.trim());
  }

  protected usual(kind: string): number {
    return shapeOf(this.shapes(), kind).size;
  }

  protected add(): void {
    const name = this.draft.name.trim();
    if (!name || this.busy()) return;
    const element = { ...this.draft, name, size: inRange(this.draft.size) ?? this.usual(this.draft.kind), text: this.draft.text.trim() };
    this.save([...this.elements(), element], () => (this.draft = this.blank()));
  }

  protected update(index: number, over: Partial<MarkerElement>): void {
    this.save(this.elements().map((e, i) => (i === index ? { ...e, ...over } : e)));
  }

  /** An element keeps a name: an emptied one comes back. */
  protected rename(index: number, input: HTMLInputElement): void {
    const name = input.value.trim();
    const element = this.elements()[index];
    if (name) this.update(index, this.renamed(element, name));
    else input.value = this.nameOf(element);
  }

  protected resize(index: number, input: HTMLInputElement): void {
    const size = inRange(input.valueAsNumber);
    if (size !== null) this.update(index, { size });
    else input.value = String(this.elements()[index].size);
  }

  protected recolor(index: number): void {
    const picked = this.picked;
    this.picked = null;
    if (picked?.index === index && picked.color !== this.elements()[index]?.color) this.update(index, { color: picked.color });
  }

  protected setKind(index: number, kind: string): void {
    this.update(index, { kind, size: this.usual(kind) });
  }

  protected move(index: number, delta: -1 | 1): void {
    const list = [...this.elements()];
    const [row] = list.splice(index, 1);
    list.splice(index + delta, 0, row);
    this.save(list);
  }

  protected remove(index: number): void {
    this.ask('elements.delete_confirm', () => this.save(this.elements().filter((_, i) => i !== index)));
  }

  private blank(): MarkerElement {
    const shape = this.shapes()[0];
    return { name: '', kind: shape?.key ?? '', size: shape?.size ?? 1, text: '', color: PINK };
  }

  /** The list goes as a whole; the answer replaces it at once, so that quick edits follow each other. */
  private save(marker_elements: MarkerElement[], done?: () => void): void {
    this.run(
      this.api.collectionsUpdate({ slug: this.ctx.slug(), patchedCollectionPatch: { marker_elements } }),
      (collection) => {
        this.ctx.collection.set(collection);
        done?.();
      },
      false,
    );
  }
}
