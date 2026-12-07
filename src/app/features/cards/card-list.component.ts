import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { MultiSelectModule } from '@openng/optimus-ui/multiselect';
import { PaginatorModule, PaginatorState } from '@openng/optimus-ui/paginator';
import { RatingModule } from '@openng/optimus-ui/rating';
import { SelectModule } from '@openng/optimus-ui/select';
import { SkeletonModule } from '@openng/optimus-ui/skeleton';
import { TableModule } from '@openng/optimus-ui/table';
import { Subject, catchError, combineLatest, debounceTime, distinctUntilChanged, map, of, startWith, switchMap } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { CardListItem, CheckRun, CollectionsService } from '../../api';
import { apiErrorKey } from '../../shared/cards/api-errors';
import { CollectionContext } from '../../core/api/collection-context';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { LangBadgesComponent, StatusTagComponent } from '../../shared/cards/card-badges';
import { CardFilters, filtersFromQuery, filtersToQuery, filtersToRequest } from './card-filters';

type ListState =
  | { kind: 'loading' }
  | { kind: 'error' }
  | { kind: 'ok'; count: number; items: CardListItem[] };

const PAGE_SIZE = 50;
const RUN_POLL_MS = 4000;
const CHECK_VERDICTS = ['doubt', 'error', 'ok', 'none'] as const;

/** `/c/:slug`: the cards of a collection, filtered from the URL query. */
@Component({
  selector: 'app-card-list',
  standalone: true,
  imports: [
    FormsModule, RouterLink, TranslocoPipe, ButtonModule, CheckboxModule, InputTextModule, MessageModule,
    MultiSelectModule, PaginatorModule, RatingModule, SelectModule, SkeletonModule, TableModule, EmptyStateComponent, LangBadgesComponent, StatusTagComponent,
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
  private readonly i18n = inject(TranslocoService);
  private readonly confirm = inject(ConfirmationService);
  /** Re-reads the option labels when the UI language changes. */
  private readonly uiLang = toSignal(this.i18n.langChanges$, { initialValue: this.i18n.getActiveLang() });
  protected readonly pageSize = PAGE_SIZE;

  protected readonly filters = toSignal(this.route.queryParamMap.pipe(map(filtersFromQuery)), {
    initialValue: filtersFromQuery(this.route.snapshot.queryParamMap),
  });

  /** Re-reads the list (a check run finished: verdicts and statuses changed). */
  private readonly reload$ = new Subject<void>();

  protected readonly state = toSignal(
    combineLatest([this.route.queryParamMap, this.reload$.pipe(startWith(undefined))]).pipe(
      map(([q]) => filtersFromQuery(q)),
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

  /** « Plus de filtres »: active, missing translation, image, archived. */
  protected readonly moreOpen = signal(false);
  protected readonly hiddenCount = computed(() => {
    const f = this.filters();
    return [f.active.length, f.missing.length, f.image.length, f.checks.length, f.archived ? 1 : 0].filter((n) => n > 0).length;
  });

  /** One chip per criterion in use, with what removing it changes. */
  protected readonly chips = computed(() => {
    this.uiLang();
    const f = this.filters();
    const names = (values: unknown[], options: { value: unknown; label: string }[]) =>
      values.map((v) => options.find((o) => o.value === v)?.label ?? String(v)).join(', ');
    const out: { key: string; label: string; value: string; reset: Partial<CardFilters> }[] = [];
    if (f.q) out.push({ key: 'q', label: 'cards.search', value: f.q, reset: { q: '' } });
    if (f.statuses.length) out.push({ key: 'status', label: 'cards.status', value: names(f.statuses, this.statusOptions()), reset: { statuses: [] } });
    if (f.categories.length) out.push({ key: 'category', label: 'cards.category', value: names(f.categories, this.categoryOptions()), reset: { categories: [] } });
    if (f.levels.length) out.push({ key: 'level', label: 'cards.level', value: names(f.levels, this.levels()), reset: { levels: [] } });
    if (f.active.length) out.push({ key: 'active', label: 'cards.active', value: names(f.active, this.yesNoOptions()), reset: { active: [] } });
    if (f.missing.length) out.push({ key: 'missing', label: 'cards.missing_translation', value: names(f.missing, this.languageOptions()), reset: { missing: [] } });
    if (f.image.length) out.push({ key: 'image', label: 'cards.image', value: names(f.image, this.imageOptions()), reset: { image: [] } });
    if (f.checks.length) out.push({ key: 'check', label: 'checks.filter', value: names(f.checks, this.checkOptions()), reset: { checks: [] } });
    if (f.archived) out.push({ key: 'archived', label: 'cards.archived', value: this.i18n.translate('common.yes'), reset: { archived: false } });
    return out;
  });

  protected readonly hasFilters = computed(() => {
    const { page: _page, ...rest } = filtersToQuery(this.filters());
    return Object.keys(rest).length > 0;
  });

  // Options of the multi-selects, in the order the URL keeps.
  protected readonly statusOptions = computed(() =>
    this.ctx.statuses().map((s) => ({ value: s.key, label: this.ctx.statusName(s), color: s.color })),
  );
  protected readonly maxLevel = computed(() => this.ctx.collection()?.max_level ?? 3);
  protected readonly levels = computed(() =>
    Array.from({ length: this.ctx.collection()?.max_level ?? 3 }, (_, i) => ({ value: i + 1, label: String(i + 1) })),
  );
  protected readonly categoryOptions = computed(() => {
    this.uiLang();
    return [
      ...this.ctx.categories().map((c) => ({ value: c.id as number | 'none', label: this.ctx.text(c.name) })),
      { value: 'none' as const, label: this.i18n.translate('cards.no_category') },
    ];
  });
  protected readonly languageOptions = computed(() =>
    this.ctx.languages().map((l) => ({ value: l, label: l.toUpperCase() })),
  );
  protected readonly yesNoOptions = computed(() => {
    this.uiLang();
    return [
      { value: true, label: this.i18n.translate('common.yes') },
      { value: false, label: this.i18n.translate('common.no') },
    ];
  });
  protected readonly imageOptions = computed(() => {
    this.uiLang();
    return [
      { value: true, label: this.i18n.translate('cards.with_image') },
      { value: false, label: this.i18n.translate('cards.without_image') },
    ];
  });

  protected readonly checkOptions = computed(() => {
    this.uiLang();
    return CHECK_VERDICTS.map((v) => ({ value: v, label: this.i18n.translate('checks.verdict_' + v) }));
  });

  /** The latest check run of the collection (bulk progress), polled while it runs. */
  protected readonly run = signal<CheckRun | null>(null);
  protected readonly runBusy = signal(false);
  protected readonly runErrorKey = signal<string | null>(null);
  private runTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly search$ = new Subject<string>();
  /** Filters asked for but not yet in the URL (fast successive clicks). */
  private requested: CardFilters | null = null;

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(() => (this.requested = null));
    this.search$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((q) => this.update({ q }));
    inject(DestroyRef).onDestroy(() => this.stopRunPolling());
    this.loadRun();
  }

  private loadRun(): void {
    this.api.checksLatest({ slug: this.ctx.slug() }).subscribe({
      next: (run) => {
        const wasRunning = this.run()?.state === 'running';
        this.run.set(run ?? null);
        this.stopRunPolling();
        if (run?.state === 'running') this.runTimer = setTimeout(() => this.loadRun(), RUN_POLL_MS);
        else if (wasRunning) this.reload$.next();
      },
      error: () => this.stopRunPolling(),
    });
  }

  private stopRunPolling(): void {
    if (this.runTimer) clearTimeout(this.runTimer);
    this.runTimer = null;
  }

  /** Owner: check every live card against the reference documents (Claude). */
  protected checkAll(): void {
    this.confirm.confirm({
      message: this.i18n.translate('checks.all_confirm'),
      acceptLabel: this.i18n.translate('common.confirm'),
      rejectLabel: this.i18n.translate('common.cancel'),
      accept: () => {
        this.runBusy.set(true);
        this.runErrorKey.set(null);
        this.api.checksStart({ slug: this.ctx.slug(), checkRequest: {} }).subscribe({
          next: (run) => {
            this.runBusy.set(false);
            this.run.set(run);
            this.stopRunPolling();
            this.runTimer = setTimeout(() => this.loadRun(), RUN_POLL_MS);
          },
          error: (err: unknown) => {
            this.runBusy.set(false);
            this.runErrorKey.set(apiErrorKey(err));
          },
        });
      },
    });
  }

  private current(): CardFilters {
    return this.requested ?? this.filters();
  }

  /** A multi-select changed: keep the options' order in the URL (stable links). */
  protected pick<K extends keyof CardFilters>(key: K, values: unknown[] | null, options: { value: unknown }[]): void {
    const chosen = values ?? [];
    const ordered = options.map((o) => o.value).filter((v) => chosen.includes(v));
    this.update({ [key]: ordered } as Partial<CardFilters>);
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

  protected checkIcon(verdict: string): string {
    return verdict === 'ok' ? 'pi-verified' : verdict === 'doubt' ? 'pi-exclamation-triangle' : 'pi-times-circle';
  }

  protected title(item: CardListItem): string {
    return this.ctx.text(item.title);
  }

  protected open(item: CardListItem): void {
    void this.router.navigate(['/c', this.ctx.slug(), 'cards', item.code]);
  }
}
