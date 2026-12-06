import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';

import { AccountOut, AdminService } from '../../api';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { apiErrorKey } from '../../shared/cards/api-errors';

/** `/admin/accounts` (superadmin): find an account, set how many collections it may own. */
@Component({
  selector: 'app-accounts',
  standalone: true,
  imports: [FormsModule, TranslocoPipe, ButtonModule, InputTextModule, MessageModule, PageHeaderComponent],
  template: `
    <app-page-header [title]="'admin.accounts_title' | transloco" icon="pi-users" />
    <form class="accounts-search" (ngSubmit)="search()">
      <label for="accounts-search">{{ 'admin.search' | transloco }}</label>
      <input pInputText id="accounts-search" name="q" type="search" [(ngModel)]="query" />
      <p-button type="submit" icon="pi pi-search" [label]="'admin.search_button' | transloco" />
    </form>
    @if (errorKey(); as key) { <p-message severity="error" [text]="key | transloco" role="alert" /> }
    <table class="accounts-table">
      <thead>
        <tr>
          <th>{{ 'login.email' | transloco }}</th>
          <th>{{ 'admin.name' | transloco }}</th>
          <th>{{ 'admin.confirmed' | transloco }}</th>
          <th>{{ 'admin.collections' | transloco }}</th>
          <th>{{ 'admin.limit' | transloco }}</th>
        </tr>
      </thead>
      <tbody>
        @for (a of accounts(); track a.id) {
          <tr>
            <td>{{ a.email }}</td>
            <td>{{ a.first_name }} {{ a.last_name }}</td>
            <td>
              {{ (a.email_confirmed ? 'common.yes' : 'common.no') | transloco }}
              @if (!a.is_active) {
                <span class="account-inactive">· {{ 'admin.inactive' | transloco }}</span>
                <p-button class="account-reactivate" size="small" [text]="true" icon="pi pi-replay" [label]="'admin.reactivate' | transloco" (onClick)="reactivate(a)" />
              }
            </td>
            <td>{{ a.owned_collections }} / {{ a.is_superuser ? '∞' : a.max_collections }}</td>
            <td>
              @if (!a.is_superuser) {
                <input class="limit-input" type="number" min="0" max="1000" [id]="'limit-' + a.id"
                       [attr.aria-label]="('admin.limit' | transloco) + ' ' + a.email"
                       [value]="a.max_collections" (change)="setLimit(a, $any($event.target).value)" />
              }
            </td>
          </tr>
        } @empty {
          <tr><td colspan="5">{{ 'admin.none' | transloco }}</td></tr>
        }
      </tbody>
    </table>
  `,
  styles: `
    .accounts-search { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-2, .5rem); margin-bottom: var(--space-3, .75rem); }
    .accounts-table { width: 100%; border-collapse: collapse; }
    .accounts-table th, .accounts-table td { text-align: left; padding: .4rem .5rem; border-bottom: 1px solid var(--p-content-border-color); }
    .limit-input { width: 5rem; }
  `,
  changeDetection: ChangeDetectionStrategy.Default,
})
export class AccountsComponent {
  private readonly api = inject(AdminService);
  private readonly toast = inject(MessageService);
  private readonly i18n = inject(TranslocoService);

  protected query = '';
  protected readonly accounts = signal<AccountOut[]>([]);
  protected readonly errorKey = signal<string | null>(null);

  constructor() {
    this.search();
  }

  protected search(): void {
    const q = this.query.trim();
    this.api.adminUsersList(q ? { q } : {}).subscribe({
      next: (page) => this.accounts.set(page.results),
      error: (err: unknown) => this.errorKey.set(apiErrorKey(err)),
    });
  }

  protected reactivate(account: AccountOut): void {
    this.patch(account, { is_active: true });
  }

  protected setLimit(account: AccountOut, raw: string): void {
    const limit = Number(raw);
    if (!Number.isInteger(limit) || limit < 0) return;
    this.patch(account, { max_collections: limit });
  }

  private patch(account: AccountOut, body: { max_collections?: number; is_active?: boolean }): void {
    this.errorKey.set(null);
    this.api.adminUsersUpdate({ userId: account.id, patchedAccountLimit: body }).subscribe({
      next: (updated) => {
        this.accounts.update((list) => list.map((a) => (a.id === updated.id ? updated : a)));
        this.toast.add({ severity: 'success', summary: this.i18n.translate('settings.saved'), life: 2000 });
      },
      error: (err: unknown) => this.errorKey.set(apiErrorKey(err)),
    });
  }
}
