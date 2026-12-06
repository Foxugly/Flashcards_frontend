import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';

import { AuthService as AuthApi } from '../../api';
import { AuthService } from '../../core/auth/auth.service';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { apiErrorKey } from '../../shared/cards/api-errors';

/** `/profile`: name (the UI language is set from the top bar and saved there). */
@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [FormsModule, RouterLink, TranslocoPipe, ButtonModule, InputTextModule, MessageModule, PageHeaderComponent],
  template: `
    <app-page-header [title]="'chrome.user.profile' | transloco" icon="pi-user" />
    <form class="profile-form" (ngSubmit)="save()">
      @if (errorKey(); as key) { <p-message severity="error" [text]="key | transloco" role="alert" /> }
      <p>{{ auth.user()?.email }}</p>
      <div class="form-field">
        <label for="profile-first-name">{{ 'account.first_name' | transloco }}</label>
        <input pInputText id="profile-first-name" name="first_name" [(ngModel)]="firstName" autocomplete="given-name" />
      </div>
      <div class="form-field">
        <label for="profile-last-name">{{ 'account.last_name' | transloco }}</label>
        <input pInputText id="profile-last-name" name="last_name" [(ngModel)]="lastName" autocomplete="family-name" />
      </div>
      <p-button type="submit" severity="success" icon="pi pi-check" [label]="'common.save' | transloco" [loading]="busy()" />
      <a routerLink="/forgot-password">{{ 'profile.change_password' | transloco }}</a>
    </form>
  `,
  styles: `.profile-form { display: grid; gap: var(--space-3, .75rem); max-width: 28rem; } .form-field { display: grid; gap: .25rem; }`,
  changeDetection: ChangeDetectionStrategy.Default,
})
export class ProfileComponent {
  protected readonly auth = inject(AuthService);
  private readonly api = inject(AuthApi);
  private readonly toast = inject(MessageService);
  private readonly i18n = inject(TranslocoService);

  protected firstName = this.auth.user()?.first_name ?? '';
  protected lastName = this.auth.user()?.last_name ?? '';
  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);

  protected save(): void {
    this.busy.set(true);
    this.errorKey.set(null);
    this.api.authMeUpdate({ patchedUser: { first_name: this.firstName, last_name: this.lastName } }).subscribe({
      next: (res) => {
        this.busy.set(false);
        this.auth.updateUser(res.user);
        this.toast.add({ severity: 'success', summary: this.i18n.translate('settings.saved'), life: 2000 });
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.errorKey.set(apiErrorKey(err));
      },
    });
  }
}
