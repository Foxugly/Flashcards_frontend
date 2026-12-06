import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { MessageModule } from '@openng/optimus-ui/message';
import { SkeletonModule } from '@openng/optimus-ui/skeleton';

import { CollectionContext } from '../../core/api/collection-context';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';

/** `/c/:slug`: loads the collection once, then hosts its pages under tabs. */
@Component({
  selector: 'app-collection-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslocoPipe, MessageModule, SkeletonModule, EmptyStateComponent],
  providers: [CollectionContext],
  template: `
    @if (ctx.notFound()) {
      <app-empty-state icon="pi-search" tone="gray" [title]="'collection.not_found' | transloco" />
    } @else if (failed()) {
      <p-message severity="error" [text]="'errors.network' | transloco" role="alert" />
    } @else if (ctx.collection()) {
      <div class="collection-head">
        <a routerLink="/collections" class="collection-head__back">{{ 'collections.title' | transloco }}</a>
        <span class="collection-head__name">{{ ctx.name() }}</span>
      </div>
      <nav class="collection-tabs" [attr.aria-label]="'collection.tabs_aria' | transloco">
        <a [routerLink]="['/c', ctx.slug()]" routerLinkActive="is-active" [routerLinkActiveOptions]="{ exact: true }">{{ 'collection.tab_cards' | transloco }}</a>
        <a [routerLink]="['/c', ctx.slug(), 'log']" routerLinkActive="is-active">{{ 'collection.tab_log' | transloco }}</a>
        @if (ctx.isOwner()) {
          <a [routerLink]="['/c', ctx.slug(), 'settings']" routerLinkActive="is-active">{{ 'collection.tab_settings' | transloco }}</a>
        }
      </nav>
      <router-outlet />
    } @else {
      <p-skeleton height="2rem" />
    }
  `,
  styles: `
    .collection-head { display: flex; gap: var(--space-2, .5rem); align-items: baseline; margin-bottom: var(--space-2, .5rem); }
    .collection-head__back { color: var(--p-text-muted-color); }
    .collection-head__back::after { content: ' /'; }
    .collection-head__name { font-weight: 600; }
    .collection-tabs { display: flex; gap: var(--space-4, 1rem); border-bottom: 1px solid var(--p-content-border-color); margin-bottom: var(--space-4, 1rem); }
    .collection-tabs a { padding: var(--space-2, .5rem) 0; color: inherit; text-decoration: none; border-bottom: 2px solid transparent; }
    .collection-tabs a.is-active { border-bottom-color: var(--p-primary-color); color: var(--p-primary-color); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CollectionShellComponent {
  protected readonly ctx = inject(CollectionContext);
  readonly slug = input.required<string>();
  protected readonly failed = signal(false);

  constructor() {
    effect(() => {
      const slug = this.slug();
      this.failed.set(false);
      this.ctx.load(slug).catch(() => this.failed.set(true));
    });
  }
}
