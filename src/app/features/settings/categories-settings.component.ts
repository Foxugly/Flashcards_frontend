import { ChangeDetectionStrategy, Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';

import { finalize, forkJoin } from 'rxjs';

import { CategoryOut } from '../../api';
import { SettingsTab } from './settings-base';

@Component({
  selector: 'app-categories-settings',
  standalone: true,
  imports: [FormsModule, TranslocoPipe, ButtonModule, InputTextModule, MessageModule],
  template: `
    @if (errorKey(); as key) { <p-message severity="error" [text]="key | transloco" role="alert" /> }
    @if (incomplete()) {
      <div class="settings-translate">
        <p-button class="category-translate" icon="pi pi-sparkles" severity="help" [outlined]="true" size="small" [label]="'settings.categories_translate' | transloco: { from: reference().toUpperCase() }" [loading]="translating()" [disabled]="busy()" (onClick)="translate()" />
        <small>{{ 'settings.categories_translate_hint' | transloco }}</small>
      </div>
    }
    <table class="settings-table">
      <thead>
        <tr>
          @for (l of ctx.languages(); track l) { <th>{{ 'settings.name' | transloco }} {{ l.toUpperCase() }}</th> }
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (c of ctx.categories(); track c.id; let first = $first, last = $last, i = $index) {
          <tr>
            @for (l of ctx.languages(); track l) {
              <td>
                <input pInputText [attr.aria-label]="('settings.name' | transloco) + ' ' + l.toUpperCase()" [ngModel]="c.name[l] ?? ''" (change)="rename(c, l, $any($event.target).value)" />
              </td>
            }
            <td class="settings-row-actions">
              <p-button icon="pi pi-arrow-up" [text]="true" [ariaLabel]="'cards.move_up' | transloco" [disabled]="first || busy()" (onClick)="move(i, -1)" />
              <p-button icon="pi pi-arrow-down" [text]="true" [ariaLabel]="'cards.move_down' | transloco" [disabled]="last || busy()" (onClick)="move(i, 1)" />
              <p-button class="category-delete" icon="pi pi-trash" severity="danger" [text]="true" [ariaLabel]="'common.delete' | transloco" (onClick)="remove(c)" />
            </td>
          </tr>
        }
      </tbody>
      <tfoot>
        <tr class="settings-add-row">
          @for (l of ctx.languages(); track l) {
            <td>
              <input pInputText [id]="'cat-new-' + l" [attr.aria-label]="('settings.name' | transloco) + ' ' + l.toUpperCase()" [placeholder]="('settings.name' | transloco) + ' ' + l.toUpperCase()"
                [(ngModel)]="draft[l]" [ngModelOptions]="{ standalone: true }" (keydown.enter)="add()" />
            </td>
          }
          <td class="settings-row-actions">
            <p-button class="category-add" severity="success" icon="pi pi-plus" [label]="'common.add' | transloco" [loading]="busy()" (onClick)="add()" />
          </td>
        </tr>
      </tfoot>
    </table>
  `,
  changeDetection: ChangeDetectionStrategy.Default,
})
export class CategoriesSettingsComponent extends SettingsTab {
  protected draft: Record<string, string> = {};
  protected readonly translating = signal(false);
  protected readonly reference = computed(() => this.ctx.referenceLanguage());
  /** A category has its reference name but not all the others. */
  protected readonly incomplete = computed(() =>
    this.ctx.categories().some((c) => c.name[this.reference()] && this.ctx.languages().some((l) => !c.name[l])),
  );

  /** Claude fills the empty names only; the server saves them. */
  protected translate(): void {
    this.translating.set(true);
    this.run(
      this.api.categoriesTranslate({ slug: this.ctx.slug() }).pipe(finalize(() => this.translating.set(false))),
    );
  }

  protected add(): void {
    const translations: Record<string, { name: string }> = {};
    for (const [lang, name] of Object.entries(this.draft)) if (name.trim()) translations[lang] = { name: name.trim() };
    if (!Object.keys(translations).length) return;
    const sort_order = this.ctx.categories().length;
    this.run(this.api.categoriesCreate({ slug: this.ctx.slug(), categoryIn: { translations, sort_order } }), () => (this.draft = {}));
  }

  protected rename(c: CategoryOut, lang: string, name: string): void {
    this.run(
      this.api.categoriesUpdate({ slug: this.ctx.slug(), categoryId: c.id, patchedCategoryIn: { translations: { [lang]: { name } } } }),
    );
  }

  /** All changed positions go together, then one reload (no toast flood, no stale order). */
  protected move(index: number, delta: -1 | 1): void {
    if (this.busy()) return;
    const list = [...this.ctx.categories()];
    const [row] = list.splice(index, 1);
    list.splice(index + delta, 0, row);
    const calls = list
      .map((c, i) => ({ c, i }))
      .filter(({ c, i }) => c.sort_order !== i)
      .map(({ c, i }) =>
        this.api.categoriesUpdate({ slug: this.ctx.slug(), categoryId: c.id, patchedCategoryIn: { sort_order: i } }),
      );
    if (calls.length) this.run(forkJoin(calls));
  }

  protected remove(c: CategoryOut): void {
    this.ask('settings.delete_confirm', () =>
      this.run(this.api.categoriesDestroy({ slug: this.ctx.slug(), categoryId: c.id })),
    );
  }
}
