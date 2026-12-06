import { ChangeDetectionStrategy, Component, ElementRef, OnDestroy, effect, inject, signal, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { PasswordModule } from '@openng/optimus-ui/password';

import { AuthService as AuthApi, Email } from '../../../api';
import { TurnstileController } from '../../../shared/turnstile/turnstile';
import { AVAILABLE_LANGUAGES, LanguageCode } from '../../../core/i18n/available-languages';
import { LanguageService } from '../../../core/i18n/language.service';
import { AuthCardComponent } from '../../../shared/components/auth-card/auth-card.component';
import { accountErrorKey } from './account-errors';

/** Switch the UI to the language of a mail link (`/:lang/...`). */
export function useLinkLanguage(route: ActivatedRoute, lang: LanguageService): void {
  const code = route.snapshot.paramMap.get('lang');
  if (AVAILABLE_LANGUAGES.some((l) => l.code === code)) lang.switchLanguage(code as LanguageCode);
}

/**
 * Email confirmation. The account's password is required (server rule): it
 * stops someone who registered your address from getting the account.
 */
@Component({
  selector: 'app-confirm-email',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, TranslocoPipe, ButtonModule, InputTextModule, MessageModule, PasswordModule, AuthCardComponent],
  templateUrl: './confirm-email.component.html',
  styleUrl: './account.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ConfirmEmailComponent implements OnDestroy {
  private readonly api = inject(AuthApi);
  private readonly route = inject(ActivatedRoute);
  private readonly fb = inject(FormBuilder).nonNullable;

  protected readonly form = this.fb.group({ password: ['', Validators.required] });
  protected readonly resendForm = this.fb.group({ email: ['', [Validators.required, Validators.email]] });
  protected readonly loading = signal(false);
  protected readonly state = signal<'form' | 'done' | 'invalid' | 'resent'>('form');
  protected readonly errorKey = signal<string | null>(null);

  /** The resend form sends a mail: same captcha as forgot-password. */
  protected readonly turnstile = new TurnstileController();
  private readonly captcha = viewChild<ElementRef<HTMLElement>>('captcha');

  constructor() {
    useLinkLanguage(this.route, inject(LanguageService));
    effect(() => {
      const host = this.captcha()?.nativeElement;
      if (host) this.turnstile.render(host);
    });
  }

  ngOnDestroy(): void {
    this.turnstile.destroy();
  }

  protected submit(): void {
    if (this.form.invalid || this.loading()) return;
    const key = this.route.snapshot.paramMap.get('key') ?? '';
    this.loading.set(true);
    this.errorKey.set(null);
    this.api.authConfirm({ confirm: { key, password: this.form.getRawValue().password } }).subscribe({
      next: () => {
        this.loading.set(false);
        this.state.set('done');
      },
      error: (err: unknown) => {
        this.loading.set(false);
        const k = accountErrorKey(err);
        if (k === 'account.invalid_link') this.state.set('invalid');
        else this.errorKey.set(k);
      },
    });
  }

  protected resend(): void {
    if (this.resendForm.invalid || this.loading()) return;
    this.loading.set(true);
    const email: Email = { email: this.resendForm.getRawValue().email };
    if (this.turnstile.enabled) email.turnstile_token = this.turnstile.readToken();
    this.api.authResend({ email }).subscribe({
      next: () => {
        this.loading.set(false);
        this.state.set('resent');
      },
      error: (err: unknown) => {
        this.loading.set(false);
        this.errorKey.set(accountErrorKey(err));
        this.turnstile.reset();
      },
    });
  }
}
