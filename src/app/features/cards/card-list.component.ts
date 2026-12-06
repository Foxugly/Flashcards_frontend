import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { PaginatorModule, PaginatorState } from '@openng/optimus-ui/paginator';
import { SelectModule } from '@openng/optimus-ui/select';
import { SkeletonModule } from '@openng/optimus-ui/skeleton';
import { TableModule } from '@openng/optimus-ui/table';
import { Subject, catchError, debounceTime, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { CardListItem, CollectionsService } from '../../api';
import { CollectionContext } from '../../core/api/collection-context';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { LangBadgesComponent, StatusTagComponent } from '../../shared/cards/card-badges';
import { CardFilters, filtersFromQuery, filtersToQuery, filtersToRequest } from './card-filters';

type ListState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ok'; count: number; items: CardListItem[] };

const PAGE_SIZE = 50;

/** `/c/:slug`: the cards of a collection, filtered from the URL query. */
@Component({
  selector: 'app-card-list',
  standalone: true,
  imports: [
    FormsModule, RouterLink, TranslocoPipe, ButtonModule, CheckboxModule, InputTextModule, MessageModule,
    PaginatorModule, SelectModule, SkeletonModule, TableModule, EmptyStateComponent, LangBadgesComponent, StatusTagComponent,
  ],
  templateUrl: './card-list.component.html',
  styleUrl: './card-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardListComponent {
  protected readonly ctx = inject(CollectionContext);
  private readonly api = inject(CollectionsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly pageSize = PAGE_SIZE;

  protected readonly filters = toSignal(this.route.queryParamMap.pipe(map(filtersFromQuery)), {
    initialValue: filtersFromQuery(this.route.snapshot.queryParamMap),
  });

  protected readonly state = toSignal(
    this.route.queryParamMap.pipe(
      map(filtersFromQuery),
      switchMap((f) =>
        this.api.cardsList(filtersToRequest(this.ctx.slug(), f)).pipe(
          map((page): ListState => ({ kind: 'ok', count: page.count, items: page.results })),
          catchError(() => of<ListState>({ kind: 'error' })),
          startWith<ListState>({ kind: 'loading' }),
        ),
      ),
    ),
    { initialValue: { kind: 'loading' } as ListState },
  );

  protected readonly hasFilters = computed(() => {
    const { page: _page, ...rest } = filtersToQuery(this.filters());
    return Object.keys(rest).length > 0;
  });

  protected readonly levels = computed(() =>
    Array.from({ length: this.ctx.collection()?.max_level ?? 3 }, (_, i) => ({ value: i + 1, label: String(i + 1) })),
  );
  protected readonly categoryOptions = computed(() =>
    this.ctx.categories().map((c) => ({ value: c.id, label: this.ctx.text(c.name) })),
  );
  protected readonly languageOptions = computed(() =>
    this.ctx.languages().map((l) => ({ value: l, label: l.toUpperCase() })),
  );

  private readonly search$ = new Subject<string>();
  /** Filters asked for but not yet in the URL (fast successive clicks). */
  private requested: CardFilters | null = null;

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(() => (this.requested = null));
    this.search$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((q) => this.update({ q }));
  }

  protected isChecked(key: string): boolean {
    return this.filters().statuses.includes(key);
  }

  private current(): CardFilters {
    return this.requested ?? this.filters();
  }

  protected toggleStatus(key: string, checked: boolean): void {
    const current = this.current().statuses;
    const statuses = checked ? [...current, key] : current.filter((s) => s !== key);
    // Keep the collection's status order in the URL.
    const order = this.ctx.statuses().map((s) => s.key);
    this.update({ statuses: order.filter((k) => statuses.includes(k)) });
  }

  protected search(q: string): void {
    this.search$.next(q.trim());
  }

  protected update(change: Partial<CardFilters>): void {
    const next = { ...this.current(), page: 1, ...change };
    this.requested = next;
    void this.router.navigate([], { relativeTo: this.route, queryParams: filtersToQuery(next) });
  }

  protected clear(): void {
    this.requested = null;
    void this.router.navigate([], { relativeTo: this.route, queryParams: {} });
  }

  protected pageChange(event: PaginatorState): void {
    this.update({ page: (event.page ?? 0) + 1 });
  }

  protected title(item: CardListItem): string {
    return this.ctx.text(item.title);
  }

  protected open(item: CardListItem): void {
    void this.router.navigate(['/c', this.ctx.slug(), 'cards', item.code]);
  }
}
