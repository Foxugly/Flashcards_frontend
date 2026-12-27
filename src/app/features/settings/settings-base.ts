import { HttpErrorResponse } from '@angular/common/http';
import { DestroyRef, Directive, inject, signal } from '@angular/core';
import { TranslocoService } from '@jsverse/transloco';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { Observable } from 'rxjs';

import { CollectionsService } from '../../api';
import { CollectionContext } from '../../core/api/collection-context';
import { AVAILABLE_LANGUAGES } from '../../core/i18n/available-languages';
import { apiErrorKey } from '../../shared/cards/api-errors';
import { UnsavedSettings } from './unsaved-settings';

/** Shared plumbing of the settings tabs: one call at a time, errors as messages. */
@Directive()
export abstract class SettingsTab {
  protected readonly ctx = inject(CollectionContext);
  protected readonly api = inject(CollectionsService);
  private readonly confirmService = inject(ConfirmationService);
  private readonly toast = inject(MessageService);
  protected readonly i18n = inject(TranslocoService);
  protected readonly uiLanguages = AVAILABLE_LANGUAGES;

  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);

  /** The server's own words: names and codes only, shown after the message. */
  protected readonly errorDetail = signal('');

  constructor() {
    inject(DestroyRef).onDestroy(inject(UnsavedSettings).add(() => this.unsaved()));
  }

  /** Something was typed or moved here, and leaving would lose it. */
  unsaved(): boolean {
    return false;
  }

  protected run<T>(call: Observable<T>, done?: (value: T) => void, reload = true): void {
    this.busy.set(true);
    this.errorKey.set(null);
    call.subscribe({
      next: (value) => {
        this.busy.set(false);
        done?.(value);
        if (reload) void this.ctx.reload();
        this.toast.add({ severity: 'success', summary: this.i18n.translate('settings.saved'), life: 2000 });
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.errorKey.set(apiErrorKey(err));
        this.errorDetail.set(err instanceof HttpErrorResponse && typeof err.error?.detail === 'string' ? err.error.detail : '');
      },
    });
  }

  protected ask(messageKey: string, accept: () => void): void {
    this.confirmService.confirm({
      message: this.i18n.translate(messageKey),
      acceptLabel: this.i18n.translate('common.confirm'),
      rejectLabel: this.i18n.translate('common.cancel'),
      accept,
    });
  }
}
