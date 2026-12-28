import { ChangeDetectionStrategy, Component, effect, inject, input, signal } from '@angular/core';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MessageModule } from '@openng/optimus-ui/message';
import { SkeletonModule } from '@openng/optimus-ui/skeleton';

import { CollectionContext } from '../../core/api/collection-context';
import { EmptyStateComponent } from '../../shared/components/empty-state/empty-state.component';

/** `/c/:slug`: loads the collection once; the cards are the main page, Configuration (owner) and Journal are buttons top right. */
@Component({
  selector: 'app-collection-shell',
  standalone: true,
  imports: [RouterOutlet, RouterLink, RouterLinkActive, TranslocoPipe, ButtonModule, MessageModule, SkeletonModule, EmptyStateComponent],
  providers: [CollectionContext],
  template: `
    @if (ctx.notFound()) {
      <app-empty-state icon="pi-search" tone="gray" [title]="'collection.not_found' | transloco" />
    } @else if (failed()) {
      <p-message severity="error" [text]="'errors.network' | transloco" role="alert" />
    } @else if (ctx.collection()) {
      @if (!onCard()) {
      <div class="collection-head">
        <div class="collection-head__path">
          <a routerLink="/collections" class="collection-head__back">{{ 'collections.title' | transloco }}</a>
          <a class="collection-head__name" [routerLink]="['/c', ctx.slug()]">{{ ctx.name() }}</a>
        </div>
        <div class="collection-actions">
          <a pButton [outlined]="true" class="collection-play" [routerLink]="['/', ctx.slug(), 'play']">
            <i class="pi pi-play" pButtonIcon></i><span pButtonLabel>{{ 'play.title' | transloco }}</span>
          </a>
          @if (ctx.isOwner()) {
            <a pButton [outlined]="true" severity="secondary" [routerLink]="['/c', ctx.slug(), 'settings']" routerLinkActive="is-active">
              <i class="pi pi-cog" pButtonIcon></i><span pButtonLabel>{{ 'collection.tab_settings' | transloco }}</span>
            </a>
          }
          <a pButton [outlined]="true" severity="secondary" [routerLink]="['/c', ctx.slug(), 'log']" routerLinkActive="is-active">
            <i class="pi pi-history" pButtonIcon></i><span pButtonLabel>{{ 'collection.tab_log' | transloco }}</span>
          </a>
          <a pButton severity="success" class="page-add" [routerLink]="['/c', ctx.slug(), 'cards', 'new']">
            <i class="pi pi-plus" pButtonIcon></i><span pButtonLabel>{{ 'cards.add' | transloco }}</span>
          </a>
        </div>
      </div>
      }
      <router-outlet />
    } @else {
      <p-skeleton height="2rem" />
    }
  `,
  styles: `
    .collection-head { display: flex; flex-wrap: wrap; gap: var(--space-2, .5rem); align-items: center; justify-content: space-between; margin-bottom: var(--space-4, 1rem); padding-bottom: var(--space-2, .5rem); border-bottom: 1px solid var(--p-content-border-color); }
    .collection-head__path { display: flex; flex-wrap: wrap; gap: var(--space-2, .5rem); align-items: baseline; min-width: 0; }
    .collection-actions { display: flex; flex-wrap: wrap; gap: var(--space-2, .5rem); }
    .collection-actions a.is-active { background: var(--p-highlight-background); }
    .collection-head__back { color: var(--p-text-muted-color); }
    .collection-head__back::after { content: ' /'; }
    .collection-head__name { font-weight: 600; font-size: 1.15rem; color: inherit; text-decoration: none; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CollectionShellComponent {
  protected readonly ctx = inject(CollectionContext);
  readonly slug = input.required<string>();
  protected readonly failed = signal(false);
  private readonly router = inject(Router);
  /** A card page (`…/cards/<code>` or `…/cards/new`) has its own header: no collection line there. */
  protected readonly onCard = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof NavigationEnd),
      map(() => isCardUrl(this.router.url)),
    ),
    { initialValue: isCardUrl(this.router.url) },
  );

  constructor() {
    effect(() => {
      const slug = this.slug();
      this.failed.set(false);
      this.ctx.load(slug).catch(() => this.failed.set(true));
    });
  }
}

function isCardUrl(url: string): boolean {
  return /^\/c\/[^/?#]+\/cards\//.test(url);
}
