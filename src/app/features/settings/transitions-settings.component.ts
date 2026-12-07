import { ChangeDetectionStrategy, Component, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { SelectModule } from '@openng/optimus-ui/select';

import { AllowedRolesEnum, TransitionOut } from '../../api';
import { SettingsTab } from './settings-base';

@Component({
  selector: 'app-transitions-settings',
  standalone: true,
  imports: [FormsModule, TranslocoPipe, ButtonModule, InputTextModule, MessageModule, SelectModule],
  template: `
    @if (errorKey(); as key) { <p-message severity="error" [text]="key | transloco" role="alert" /> }
    <table class="settings-table">
      <thead>
        <tr>
          <th>{{ 'settings.from' | transloco }}</th><th>{{ 'settings.to' | transloco }}</th>
          <th>{{ 'settings.roles' | transloco }}</th>
          @for (l of ctx.languages(); track l) { <th>{{ 'settings.button' | transloco }} {{ l.toUpperCase() }}</th> }
          <th></th>
        </tr>
      </thead>
      <tbody>
        @for (t of transitions(); track t.id) {
          <tr>
            <td>{{ statusLabel(t.from) }}</td>
            <td>{{ statusLabel(t.to) }}</td>
            <td>
              <p-select [options]="roleOptions" optionLabel="label" optionValue="value" [ngModel]="t.allowed_roles" (ngModelChange)="setRoles(t, $event)" [attr.aria-label]="'settings.roles' | transloco" />
            </td>
            @for (l of ctx.languages(); track l) {
              <td><input pInputText [attr.aria-label]="('settings.button' | transloco) + ' ' + l.toUpperCase()" [ngModel]="t.label[l] ?? ''" (change)="setLabel(t, l, $any($event.target).value)" /></td>
            }
            <td><p-button class="transition-delete" icon="pi pi-trash" severity="danger" [text]="true" [ariaLabel]="'common.delete' | transloco" (onClick)="remove(t)" /></td>
          </tr>
        }
      </tbody>
      <tfoot>
        <tr class="settings-add-row">
          <td><p-select [options]="statusOptions()" optionLabel="label" optionValue="value" [(ngModel)]="draft.from" [ngModelOptions]="{ standalone: true }" [placeholder]="'settings.from' | transloco" [ariaLabel]="'settings.from' | transloco" /></td>
          <td><p-select [options]="statusOptions()" optionLabel="label" optionValue="value" [(ngModel)]="draft.to" [ngModelOptions]="{ standalone: true }" [placeholder]="'settings.to' | transloco" [ariaLabel]="'settings.to' | transloco" /></td>
          <td><p-select [options]="roleOptions" optionLabel="label" optionValue="value" [(ngModel)]="draft.allowed_roles" [ngModelOptions]="{ standalone: true }" [ariaLabel]="'settings.roles' | transloco" /></td>
          @for (l of ctx.languages(); track l) {
            <td><input pInputText [id]="'transition-new-label-' + l" [attr.aria-label]="('settings.button' | transloco) + ' ' + l.toUpperCase()" [placeholder]="('settings.button' | transloco) + ' ' + l.toUpperCase()" [(ngModel)]="draftLabels[l]" [ngModelOptions]="{ standalone: true }" (keydown.enter)="add()" /></td>
          }
          <td class="settings-row-actions"><p-button class="transition-add" severity="success" icon="pi pi-plus" [label]="'common.add' | transloco" [loading]="busy()" (onClick)="add()" /></td>
        </tr>
      </tfoot>
    </table>
  `,
  changeDetection: ChangeDetectionStrategy.Default,
})
export class TransitionsSettingsComponent extends SettingsTab implements OnInit {
  protected readonly transitions = signal<TransitionOut[]>([]);
  protected draft: { from: string; to: string; allowed_roles: string } = { from: '', to: '', allowed_roles: 'owner_moderator' };
  protected draftLabels: Record<string, string> = {};
  protected roleOptions: { value: string; label: string }[] = [];

  ngOnInit(): void {
    this.roleOptions = [
      { value: 'owner_moderator', label: this.i18n.translate('settings.roles_owner_moderator') },
      { value: 'owner', label: this.i18n.translate('settings.roles_owner') },
    ];
    this.refresh();
  }

  protected statusOptions() {
    return this.ctx.statuses().map((s) => ({ value: s.key, label: this.ctx.statusName(s) }));
  }

  protected statusLabel(key: string): string {
    return this.ctx.statusName(this.ctx.statuses().find((s) => s.key === key)) || key;
  }

  private refresh(): void {
    this.api.transitionsList({ slug: this.ctx.slug() }).subscribe((t) => this.transitions.set(t));
  }

  /** The button labels typed in the add row (none = the target status name). */
  private labels(): { translations?: Record<string, { label: string }> } {
    const translations: Record<string, { label: string }> = {};
    for (const [lang, label] of Object.entries(this.draftLabels)) if (label.trim()) translations[lang] = { label: label.trim() };
    return Object.keys(translations).length ? { translations } : {};
  }

  protected add(): void {
    if (!this.draft.from || !this.draft.to) return;
    this.run(
      this.api.transitionsCreate({
        slug: this.ctx.slug(),
        transitionIn: { from: this.draft.from, to: this.draft.to, allowed_roles: this.draft.allowed_roles as AllowedRolesEnum, ...this.labels() },
      }),
      () => {
        this.draftLabels = {};
        this.refresh();
      },
      false,
    );
  }

  protected setRoles(t: TransitionOut, roles: string): void {
    this.run(
      this.api.transitionsUpdate({ slug: this.ctx.slug(), transitionId: t.id, patchedTransitionIn: { allowed_roles: roles as AllowedRolesEnum } }),
      () => this.refresh(),
      false,
    );
  }

  protected setLabel(t: TransitionOut, lang: string, label: string): void {
    this.run(
      this.api.transitionsUpdate({ slug: this.ctx.slug(), transitionId: t.id, patchedTransitionIn: { translations: { [lang]: { label } } } }),
      () => this.refresh(),
      false,
    );
  }

  protected remove(t: TransitionOut): void {
    this.ask('settings.delete_confirm', () =>
      this.run(this.api.transitionsDestroy({ slug: this.ctx.slug(), transitionId: t.id }), () => this.refresh(), false),
    );
  }
}
