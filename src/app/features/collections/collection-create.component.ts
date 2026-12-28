import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { InputNumberModule } from '@openng/optimus-ui/inputnumber';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';

import { CollectionCreate, CollectionOut, CollectionsService, LanguagesEnum, PresetEnum } from '../../api';
import { AVAILABLE_LANGUAGES } from '../../core/i18n/available-languages';
import { LanguageService } from '../../core/i18n/language.service';
import { AuthService } from '../../core/auth/auth.service';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { pickLang } from '../../shared/i18n/pick-lang';
import { apiErrorKey } from '../../shared/cards/api-errors';

/** Superadmin: a new collection, its owner (a confirmed account) and its languages. */
@Component({
  selector: 'app-collection-create',
  standalone: true,
  imports: [ReactiveFormsModule, RouterLink, TranslocoPipe, ButtonModule, CheckboxModule, InputNumberModule, InputTextModule, MessageModule, PageHeaderComponent],
  templateUrl: './collection-create.component.html',
  styles: `
    select { padding: .5rem; font: inherit; color: inherit; background: var(--p-content-background); border: 1px solid var(--p-content-border-color); border-radius: .4rem; max-width: 100%; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CollectionCreateComponent {
  private readonly api = inject(CollectionsService);
  private readonly router = inject(Router);
  private readonly lang = inject(LanguageService);
  private readonly auth = inject(AuthService);
  protected readonly isSuperuser = computed(() => !!this.auth.user()?.is_superuser);
  protected readonly languages = AVAILABLE_LANGUAGES;

  protected readonly form = inject(FormBuilder).nonNullable.group({
    slug: ['', [Validators.required, Validators.pattern(/^[a-z0-9-]{2,80}$/)]],
    code_prefix: ['', [Validators.required, Validators.pattern(/^[A-Z0-9]{1,10}$/)]],
    owner_email: ['', [Validators.email]],
    /** A preset, or `/` and the slug of an own collection. */
    start: ['water-polo'],
    max_level: [3, [Validators.required, Validators.min(1), Validators.max(10)]],
    lang_fr: [true],
    lang_nl: [true],
    lang_en: [true],
    name_fr: [''],
    name_nl: [''],
    name_en: [''],
  });
  protected readonly presets = Object.values(PresetEnum);
  /** Own collections, whose illustration settings can be the starting point. */
  protected readonly models = signal<CollectionOut[]>([]);
  protected readonly loading = signal(false);
  protected readonly errorKey = signal<string | null>(null);

  constructor() {
    this.api.collectionsList().subscribe({
      next: (all) => this.models.set(all.filter((c) => c.role === 'owner')),
      // Without them, the presets are enough.
      error: () => undefined,
    });
  }

  protected nameOf(c: CollectionOut): string {
    return pickLang(c.name, this.lang.activeLang(), c.languages[0] ?? 'fr') || c.slug;
  }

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
      ...(this.models().some((c) => `/${c.slug}` === v.start) ? { copy_from: v.start.slice(1) } : { preset: v.start as PresetEnum }),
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
