import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { InputNumberModule } from '@openng/optimus-ui/inputnumber';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';

import { CollectionCreate, CollectionsService, LanguagesEnum } from '../../api';
import { AVAILABLE_LANGUAGES } from '../../core/i18n/available-languages';
import { AuthService } from '../../core/auth/auth.service';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { apiErrorKey } from '../../shared/cards/api-errors';

/** Superadmin: a new collection, its owner (a confirmed account) and its languages. */
@Component({
  selector: 'app-collection-create',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, TranslocoPipe, ButtonModule, CheckboxModule, InputNumberModule, InputTextModule, MessageModule, PageHeaderComponent],
  templateUrl: './collection-create.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CollectionCreateComponent {
  private readonly api = inject(CollectionsService);
  private readonly router = inject(Router);
  private readonly auth = inject(AuthService);
  protected readonly isSuperuser = computed(() => !!this.auth.user()?.is_superuser);
  protected readonly languages = AVAILABLE_LANGUAGES;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    slug: ['', [Validators.required, Validators.pattern(/^[a-z0-9-]+$/)]],
    code_prefix: ['', [Validators.required, Validators.pattern(/^[A-Z0-9]{1,10}$/)]],
    owner_email: ['', [Validators.email]],
    max_level: [3, [Validators.required, Validators.min(1), Validators.max(10)]],
    lang_fr: [true],
    lang_nl: [true],
    lang_en: [true],
    name_fr: [''],
    name_nl: [''],
    name_en: [''],
  });
  protected readonly loading = signal(false);
  protected readonly errorKey = signal<string | null>(null);

  protected submit(): void {
    if (this.form.invalid || this.loading()) {
      this.form.markAllAsTouched();
      return;
    }
    const v = this.form.getRawValue();
    const languages = this.languages.map((l) => l.code).filter((code) => v[`lang_${code}`]);
    const translations: Record<string, { name: string }> = {};
    for (const { code } of this.languages) {
      const name = v[`name_${code}`].trim();
      if (name) translations[code] = { name };
    }
    const body: CollectionCreate = {
      slug: v.slug,
      code_prefix: v.code_prefix,
      // Only the superadmin names another owner; others create for themselves.
      ...(this.isSuperuser() && v.owner_email ? { owner_email: v.owner_email } : {}),
      languages: languages as LanguagesEnum[],
      max_level: v.max_level,
      translations,
    };
    this.loading.set(true);
    this.errorKey.set(null);
    this.api.collectionsCreate({ collectionCreate: body }).subscribe({
      next: (c) => void this.router.navigate(['/c', c.slug, 'settings']),
      error: (err: unknown) => {
        this.loading.set(false);
        this.errorKey.set(apiErrorKey(err));
      },
    });
  }
}
