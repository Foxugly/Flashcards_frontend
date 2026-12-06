import { HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom, forkJoin } from 'rxjs';

import { CategoryOut, CollectionOut, CollectionsService, StatusOut } from '../../api';
import { LanguageService } from '../i18n/language.service';
import { pickLang } from '../../shared/i18n/pick-lang';

/**
 * The collection a `/c/:slug` page works in: the collection, its workflow
 * statuses and its categories, loaded once (provided on the `/c/:slug` route),
 * refreshed by the settings pages after a change.
 */
@Injectable()
export class CollectionContext {
  private readonly api = inject(CollectionsService);
  private readonly lang = inject(LanguageService);

  readonly collection = signal<CollectionOut | null>(null);
  readonly statuses = signal<StatusOut[]>([]);
  readonly categories = signal<CategoryOut[]>([]);
  readonly notFound = signal(false);

  readonly slug = computed(() => this.collection()?.slug ?? '');
  readonly isOwner = computed(() => this.collection()?.role === 'owner');
  readonly languages = computed(() => this.collection()?.languages ?? []);
  readonly referenceLanguage = computed(() => this.languages()[0] ?? 'fr');
  readonly uiLang = computed(() => this.lang.activeLang());

  async load(slug: string): Promise<void> {
    this.notFound.set(false);
    try {
      const [collection, statuses, categories] = await firstValueFrom(
        forkJoin([
          this.api.collectionsRetrieve({ slug }),
          this.api.statusesList({ slug }),
          this.api.categoriesList({ slug }),
        ]),
      );
      this.collection.set(collection);
      this.statuses.set(statuses);
      this.categories.set(categories);
    } catch (err) {
      this.collection.set(null);
      if (err instanceof HttpErrorResponse && err.status === 404) this.notFound.set(true);
      else throw err;
    }
  }

  async reload(): Promise<void> {
    const slug = this.slug();
    if (slug) await this.load(slug);
  }

  /** A translated name in the UI language, else the reference language. */
  text(map: Record<string, string> | null | undefined): string {
    return pickLang(map, this.uiLang(), this.referenceLanguage());
  }

  statusName(status: { name: Record<string, string> } | null | undefined): string {
    return status ? this.text(status.name) : '';
  }

  categoryName(id: number | null | undefined): string {
    const category = this.categories().find((c) => c.id === id);
    return category ? this.text(category.name) : '';
  }

  name(): string {
    const c = this.collection();
    return c ? this.text(c.name) || c.slug : '';
  }
}
