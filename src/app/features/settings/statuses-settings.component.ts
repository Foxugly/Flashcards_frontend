import { ChangeDetectionStrategy, Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { RadioButtonModule } from '@openng/optimus-ui/radiobutton';

import { PatchedStatusIn, StatusOut } from '../../api';
import { SettingsTab } from './settings-base';

@Component({
  selector: 'app-statuses-settings',
  standalone: true,
  imports: [FormsModule, TranslocoPipe, ButtonModule, InputTextModule, MessageModule, RadioButtonModule],
  template: `
    @if (errorKey(); as key) { <p-message severity="error" [text]="key | transloco" role="alert" /> }
    <table class="settings-table">
      <thead>
        <tr>
          <th>{{ 'settings.key' | transloco }}</th>
          @for (l of ctx.languages(); track l) { <th>{{ 'settings.name' | transloco }} {{ l.toUpperCase() }}</th> }
          <th>{{ 'settings.color' | transloco }}</th>
          <th>{{ 'settings.allows_active' | transloco }}</th>
          <th>{{ 'settings.initial' | transloco }}</th>
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (s of ctx.statuses(); track s.key) {
          <tr>
            <td><code>{{ s.key }}</code></td>
            @for (l of ctx.languages(); track l) {
              <td><input pInputText [attr.aria-label]="s.key + ' ' + l.toUpperCase()" [ngModel]="s.name[l] ?? ''" (change)="rename(s, l, $any($event.target).value)" /></td>
            }
            <td><input type="color" [attr.aria-label]="'settings.color' | transloco" [value]="s.color" (change)="patch(s, { color: $any($event.target).value })" /></td>
            <td><input type="checkbox" [id]="'status-active-' + s.key" [checked]="s.allows_active" (click)="toggleActive(s, $event)" /></td>
            <td><input type="radio" name="initial" [attr.aria-label]="'settings.initial' | transloco" [checked]="s.is_initial" (change)="patch(s, { is_initial: true })" /></td>
            <td><p-button class="status-delete" icon="pi pi-trash" severity="danger" [text]="true" [ariaLabel]="'common.delete' | transloco" (onClick)="remove(s)" /></td>
          </tr>
        }
      </tbody>
      <tfoot>
        <tr class="settings-add-row">
          <td><input pInputText id="status-new-key" [attr.aria-label]="'settings.key' | transloco" [placeholder]="'settings.key' | transloco" [(ngModel)]="draftKey" [ngModelOptions]="{ standalone: true }" (keydown.enter)="add()" /></td>
          @for (l of ctx.languages(); track l) {
            <td><input pInputText [id]="'status-new-name-' + l" [attr.aria-label]="('settings.name' | transloco) + ' ' + l.toUpperCase()" [placeholder]="('settings.name' | transloco) + ' ' + l.toUpperCase()" [(ngModel)]="draftNames[l]" [ngModelOptions]="{ standalone: true }" (keydown.enter)="add()" /></td>
          }
          <td colspan="3"></td>
          <td class="settings-row-actions"><p-button class="status-add" severity="success" icon="pi pi-plus" [label]="'common.add' | transloco" [loading]="busy()" (onClick)="add()" /></td>
        </tr>
      </tfoot>
    </table>
  `,
  changeDetection: ChangeDetectionStrategy.Default,
})
export class StatusesSettingsComponent extends SettingsTab {
  protected draftKey = '';
  protected draftNames: Record<string, string> = {};

  protected patch(s: StatusOut, body: PatchedStatusIn): void {
    this.run(this.api.statusesUpdate({ slug: this.ctx.slug(), key: s.key, patchedStatusIn: body }));
  }

  protected rename(s: StatusOut, lang: string, name: string): void {
    this.patch(s, { translations: { [lang]: { name } } });
  }

  protected toggleActive(s: StatusOut, event: Event): void {
    event.preventDefault(); // the reload sets the real state
    if (s.allows_active) {
      this.ask('settings.disallow_active_confirm', () => this.patch(s, { allows_active: false }));
    } else {
      this.patch(s, { allows_active: true });
    }
  }

  protected add(): void {
    const translations: Record<string, { name: string }> = {};
    for (const [lang, name] of Object.entries(this.draftNames)) if (name.trim()) translations[lang] = { name: name.trim() };
    // The reference-language name is required; the others are optional.
    if (!this.draftKey.trim() || !translations[this.ctx.referenceLanguage()]) return;
    const sort_order = Math.max(0, ...this.ctx.statuses().map((s) => s.sort_order)) + 10;
    this.run(
      this.api.statusesCreate({ slug: this.ctx.slug(), statusIn: { key: slugKey(this.draftKey), sort_order, translations } }),
      () => {
        this.draftKey = '';
        this.draftNames = {};
      },
    );
  }


  protected remove(s: StatusOut): void {
    this.ask('settings.delete_confirm', () => this.run(this.api.statusesDestroy({ slug: this.ctx.slug(), key: s.key })));
  }
}

/** « En cours » → `en_cours` (keys are stable identifiers: a-z, 0-9, _). */
export function slugKey(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}
