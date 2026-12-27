import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MessageModule } from '@openng/optimus-ui/message';
import { SkeletonModule } from '@openng/optimus-ui/skeleton';
import { TagModule } from '@openng/optimus-ui/tag';
import { BehaviorSubject, Observable, catchError, map, of, startWith, switchMap } from 'rxjs';

import { CollectionOut, CollectionsService, PlayService, Played, TransferOut, TransfersService } from '../../api';
import { AuthService } from '../../core/auth/auth.service';
import { LanguageService } from '../../core/i18n/language.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { apiErrorKey } from '../../shared/cards/api-errors';
import { pickLang } from '../../shared/i18n/pick-lang';
import { lastPlayed } from '../play/play-memory';

type State<T> = { kind: 'loading' } | { kind: 'error' } | { kind: 'ok'; items: T[] };

function load<T>(call: () => Observable<T[]>, reload$: Observable<void>) {
  return reload$.pipe(
    switchMap(() =>
      call().pipe(
        map((items): State<T> => ({ kind: 'ok', items })),
        catchError(() => of<State<T>>({ kind: 'error' })),
        startWith<State<T>>({ kind: 'loading' }),
      ),
    ),
  );
}

/**
 * « Mes collections »: the caller's collections (all for the superadmin), the
 * limit of collections they may own (spec §11), and ownership transfers
 * waiting for their answer.
 */
@Component({
  selector: 'app-collections-list',
  standalone: true,
  imports: [RouterLink, TranslocoPipe, ButtonModule, MessageModule, SkeletonModule, TagModule, EmptyStateComponent, PageHeaderComponent],
  templateUrl: './collections-list.component.html',
  styleUrl: './collections-list.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CollectionsListComponent {
  private readonly api = inject(CollectionsService);
  private readonly transfers = inject(TransfersService);
  private readonly lang = inject(LanguageService);
  private readonly auth = inject(AuthService);
  private readonly reload$ = new BehaviorSubject<void>(undefined);

  protected readonly isSuperuser = computed(() => !!this.auth.user()?.is_superuser);
  protected readonly owned = computed(() => this.auth.user()?.owned_collections ?? 0);
  protected readonly limit = computed(() => this.auth.user()?.max_collections ?? 0);
  protected readonly canCreate = computed(() => this.isSuperuser() || this.owned() < this.limit());
  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);

  protected readonly state = toSignal(load(() => this.api.collectionsList(), this.reload$), {
    initialValue: { kind: 'loading' } as State<CollectionOut>,
  });
  protected readonly incoming = toSignal(load(() => this.transfers.transfersIncoming(), this.reload$), {
    initialValue: { kind: 'loading' } as State<TransferOut>,
  });

  /** The collections this account played, and the one played before signing up. */
  protected readonly played = toSignal(
    inject(PlayService)
      .playPlayed()
      .pipe(
        catchError(() => of<Played[]>([])), // the page works without them
        map((rows) => {
          const last = lastPlayed();
          return last && !rows.some((r) => r.slug === last.slug) ? [...rows, last] : rows;
        }),
      ),
    { initialValue: [] as Played[] },
  );
  /** Those of the list above have their own « Jouer » button. */
  protected readonly toPlay = computed(() => {
    const s = this.state();
    const mine = s.kind === 'ok' ? s.items.map((c) => c.slug) : [];
    return s.kind === 'ok' ? this.played().filter((p) => !mine.includes(p.slug)) : [];
  });

  protected playedName(p: Played): string {
    return pickLang(p.name, this.lang.activeLang(), 'fr') || p.slug;
  }

  protected name(c: CollectionOut): string {
    return pickLang(c.name, this.lang.activeLang(), c.languages[0] ?? 'fr') || c.slug;
  }

  protected transferName(t: TransferOut): string {
    return pickLang(t.collection_name, this.lang.activeLang(), 'fr') || t.collection;
  }

  protected answer(t: TransferOut, accept: boolean): void {
    this.busy.set(true);
    this.errorKey.set(null);
    const call: Observable<unknown> = accept
      ? this.api.transferAccept({ slug: t.collection })
      : this.api.transferDecline({ slug: t.collection });
    call.subscribe({
      next: () => {
        this.busy.set(false);
        this.reload$.next();
        void this.auth.refreshUser(); // owned / max counts changed (review F1)
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.errorKey.set(apiErrorKey(err));
      },
    });
  }
}
