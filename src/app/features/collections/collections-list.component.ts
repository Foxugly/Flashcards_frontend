import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MessageModule } from '@openng/optimus-ui/message';
import { SkeletonModule } from '@openng/optimus-ui/skeleton';
import { TagModule } from '@openng/optimus-ui/tag';
import { catchError, map, of, startWith } from 'rxjs';

import { CollectionOut, CollectionsService } from '../../api';
import { AuthService } from '../../core/auth/auth.service';
import { LanguageService } from '../../core/i18n/language.service';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { pickLang } from '../../shared/i18n/pick-lang';

type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'ok'; items: CollectionOut[] };

/** « Mes collections »: the caller's collections (all of them for the superadmin). */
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
  private readonly lang = inject(LanguageService);
  private readonly auth = inject(AuthService);

  protected readonly isSuperuser = computed(() => !!this.auth.user()?.is_superuser);

  protected readonly state = toSignal(
    this.api.collectionsList().pipe(
      map((items): State => ({ kind: 'ok', items })),
      catchError(() => of<State>({ kind: 'error' })),
      startWith<State>({ kind: 'loading' }),
    ),
    { initialValue: { kind: 'loading' } as State },
  );

  protected name(c: CollectionOut): string {
    return pickLang(c.name, this.lang.activeLang(), c.languages[0] ?? 'fr') || c.slug;
  }
}
