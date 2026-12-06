import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, ParamMap, Params, Router, RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { PaginatorModule, PaginatorState } from '@openng/optimus-ui/paginator';
import { SkeletonModule } from '@openng/optimus-ui/skeleton';
import { catchError, map, of, startWith, switchMap } from 'rxjs';

import { ChangeLogOut, ChangelogListRequestParams, CollectionsService } from '../../api';
import { CollectionContext } from '../../core/api/collection-context';
import { ChangeValuePipe } from './change-value.pipe';

const KEYS = ['card', 'actor', 'field', 'since', 'until'] as const;
type LogFilters = Record<(typeof KEYS)[number], string> & { page: number };
type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'ok'; count: number; rows: ChangeLogOut[] };
const PAGE_SIZE = 100;

function fromQuery(q: ParamMap): LogFilters {
  const f = { page: Math.max(1, Number(q.get('page')) || 1) } as LogFilters;
  for (const k of KEYS) f[k] = q.get(k) ?? '';
  return f;
}

/** `/c/:slug/log`: the collection's change log, read-only, filters in the URL. */
@Component({
  selector: 'app-change-log',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, TranslocoPipe, ButtonModule, InputTextModule, MessageModule, PaginatorModule, SkeletonModule, ChangeValuePipe],
  templateUrl: './change-log.component.html',
  styleUrls: ['./log-table.scss'],
  styles: `
    .log-filters { display: flex; flex-wrap: wrap; gap: var(--space-2, .5rem); align-items: end; margin-bottom: var(--space-3, .75rem); }
    .log-filters label { display: grid; gap: .15rem; font-size: .85rem; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChangeLogComponent {
  protected readonly ctx = inject(CollectionContext);
  private readonly api = inject(CollectionsService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly pageSize = PAGE_SIZE;

  /** The form's working copy (applied on submit). */
  protected draft: LogFilters = fromQuery(this.route.snapshot.queryParamMap);

  protected readonly filters = toSignal(this.route.queryParamMap.pipe(map(fromQuery)), {
    initialValue: fromQuery(this.route.snapshot.queryParamMap),
  });

  protected readonly state = toSignal(
    this.route.queryParamMap.pipe(
      map(fromQuery),
      switchMap((f) => {
        const req: ChangelogListRequestParams = { slug: this.ctx.slug(), page: f.page };
        for (const k of KEYS) if (f[k]) req[k] = f[k];
        return this.api.changelogList(req).pipe(
          map((page): State => ({ kind: 'ok', count: page.count, rows: page.results })),
          catchError(() => of<State>({ kind: 'error' })),
          startWith<State>({ kind: 'loading' }),
        );
      }),
    ),
    { initialValue: { kind: 'loading' } as State },
  );

  protected apply(page = 1): void {
    const params: Params = {};
    for (const k of KEYS) if (this.draft[k].trim()) params[k] = this.draft[k].trim();
    if (page > 1) params['page'] = String(page);
    void this.router.navigate([], { relativeTo: this.route, queryParams: params });
  }

  protected pageChange(event: PaginatorState): void {
    this.draft = { ...this.filters() };
    this.apply((event.page ?? 0) + 1);
  }
}
