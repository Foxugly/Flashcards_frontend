import { ChangeDetectionStrategy, Component, inject, input } from '@angular/core';
import { toObservable, toSignal } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { TranslocoPipe } from '@jsverse/transloco';
import { MessageModule } from '@openng/optimus-ui/message';
import { SkeletonModule } from '@openng/optimus-ui/skeleton';
import { catchError, map, of, startWith, switchMap } from 'rxjs';

import { ChangeLogOut, CollectionsService } from '../../api';
import { CollectionContext } from '../../core/api/collection-context';
import { ChangeValuePipe } from '../log/change-value.pipe';

type State = { kind: 'loading' } | { kind: 'error' } | { kind: 'ok'; rows: ChangeLogOut[] };

/** The change log of one card (read-only). */
@Component({
  selector: 'app-card-history',
  standalone: true,
  imports: [DatePipe, TranslocoPipe, MessageModule, SkeletonModule, ChangeValuePipe],
  template: `
    @switch (state().kind) {
      @case ('loading') { <p-skeleton height="6rem" /> }
      @case ('error') { <p-message severity="error" [text]="'errors.network' | transloco" /> }
      @default {
        @if (state(); as s) {
          @if (s.kind === 'ok') {
            <table class="log-table">
              <thead>
                <tr>
                  <th>{{ 'log.at' | transloco }}</th><th>{{ 'log.actor' | transloco }}</th>
                  <th>{{ 'log.change' | transloco }}</th><th>{{ 'log.before' | transloco }}</th><th>{{ 'log.after' | transloco }}</th>
                </tr>
              </thead>
              <tbody>
                @for (r of s.rows; track r.id) {
                  <tr>
                    <td>{{ r.at | date: 'short' }}</td>
                    <td>{{ r.actor_email }}</td>
                    <td>{{ ('log.action.' + r.action) | transloco }} {{ r.field }}{{ r.language ? ' (' + r.language.toUpperCase() + ')' : '' }}</td>
                    <td class="log-value">{{ r.before | changeValue }}</td>
                    <td class="log-value">{{ r.after | changeValue }}</td>
                  </tr>
                } @empty {
                  <tr><td colspan="5">{{ 'log.empty' | transloco }}</td></tr>
                }
              </tbody>
            </table>
          }
        }
      }
    }
  `,
  styleUrl: '../log/log-table.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardHistoryComponent {
  private readonly api = inject(CollectionsService);
  private readonly ctx = inject(CollectionContext);
  readonly code = input.required<string>();

  protected readonly state = toSignal(
    toObservable(this.code).pipe(
      switchMap((code) =>
        this.api.cardChangelogList({ slug: this.ctx.slug(), code }).pipe(
          map((page): State => ({ kind: 'ok', rows: page.results })),
          catchError(() => of<State>({ kind: 'error' })),
          startWith<State>({ kind: 'loading' }),
        ),
      ),
    ),
    { initialValue: { kind: 'loading' } as State },
  );
}
