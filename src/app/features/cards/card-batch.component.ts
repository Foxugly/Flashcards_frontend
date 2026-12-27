import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MessageModule } from '@openng/optimus-ui/message';
import { Observable, Subscription } from 'rxjs';

import { CollectionsService, IllustrationEnum, Illustrations } from '../../api';
import { apiErrorKey, errorCodeKey } from '../../shared/cards/api-errors';
import { ILLUSTRATIONS } from './card-filters';
import type { SelectedCard } from './card-selection.component';

const POLL_MS = 5000;

/**
 * Where the collection's illustrations stand (each count filters the list), and the
 * batch that draws several cards on the server: it goes on when the page is closed.
 */
@Component({
  selector: 'app-card-batch',
  standalone: true,
  imports: [RouterLink, TranslocoPipe, ButtonModule, MessageModule],
  template: `
    @if (data(); as d) {
      <section class="batch" [attr.aria-label]="'cards.batch_progress' | transloco">
        <div class="batch-counts">
          @for (s of states; track s) {
            <button type="button" class="batch-count" [attr.data-state]="s" [attr.aria-pressed]="only(s)" (click)="show.emit(only(s) ? [] : [s])">
              {{ 'cards.illustration_' + s | transloco }} <strong>{{ d.counts[s] }}</strong>
            </button>
          }
        </div>
        @if (d.batch; as b) {
          @if (b.state === 'running') {
            <p class="batch-line" role="status">
              <i class="pi pi-spin pi-spinner" aria-hidden="true"></i> {{ 'cards.batch_running' | transloco: { done: b.finished, total: b.total } }}
              <progress [value]="b.finished" [max]="b.total"></progress>
              @if (owner()) {
                <p-button class="batch-stop" severity="secondary" [text]="true" size="small" icon="pi pi-stop" [label]="'cards.batch_stop' | transloco" [disabled]="busy()" (onClick)="stop()" />
              }
            </p>
          } @else if (b.id !== hidden()) {
            <p class="batch-line">
              {{ 'cards.batch_' + b.state | transloco: { drawn: b.drawn, total: b.total } }}
              @if (b.drawn && d.counts.review && !only(review)) {
                <p-button class="batch-choose" [text]="true" size="small" icon="pi pi-images" [label]="'cards.batch_choose' | transloco" (onClick)="show.emit([review])" />
              }
              <p-button class="batch-hide" severity="secondary" [text]="true" size="small" icon="pi pi-times" [ariaLabel]="'common.close' | transloco" (onClick)="hide(b.id)" />
            </p>
          }
          @if (b.problems.length && (b.state === 'running' || b.id !== hidden())) {
            <details class="batch-problems">
              <summary>{{ 'cards.batch_problems' | transloco: { n: b.problems.length } }}</summary>
              <ul>
                @for (p of b.problems; track p.code) {
                  <li>
                    <a [routerLink]="['/c', slug(), 'cards', p.code]">{{ p.code }}</a> :
                    @if (p.state === 'held') { {{ 'cards.batch_held' | transloco }} — {{ p.details.join(' ') }} } @else { {{ errorKeyOf(p.error) | transloco }} }
                  </li>
                }
              </ul>
            </details>
          }
        }
        @if (errorKey(); as key) { <p-message severity="error" size="small" [text]="key | transloco" role="alert" /> }
      </section>
    }
  `,
  styles: `
    .batch { display: grid; gap: .5rem; margin-bottom: var(--space-3, .75rem); }
    .batch-counts { display: flex; flex-wrap: wrap; gap: .5rem; }
    .batch-count {
      border: 1px solid var(--p-content-border-color); border-radius: 999px; background: none; color: inherit;
      font: inherit; font-size: .9rem; padding: .25rem .8rem; cursor: pointer;
    }
    .batch-count[aria-pressed='true'] { border-color: var(--p-primary-color); background: var(--p-highlight-background); color: var(--p-highlight-color); }
    .batch-line { display: flex; flex-wrap: wrap; align-items: center; gap: .25rem .75rem; margin: 0; font-size: .9rem; }
    .batch-line progress { width: 10rem; accent-color: var(--p-primary-color); }
    .batch-problems { font-size: .9rem; }
    .batch-problems ul { margin: .25rem 0 0; padding-left: 1.25rem; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardBatchComponent {
  private readonly api = inject(CollectionsService);
  private readonly confirm = inject(ConfirmationService);
  private readonly i18n = inject(TranslocoService);

  readonly slug = input.required<string>();
  readonly owner = input(false);
  /** The states the list is filtered on. */
  readonly shown = input<IllustrationEnum[]>([]);
  readonly show = output<IllustrationEnum[]>();
  /** Images arrived: the list is out of date. */
  readonly progressed = output<void>();
  readonly started = output<void>();

  protected readonly states = ILLUSTRATIONS;
  protected readonly review = IllustrationEnum.Review;
  protected readonly errorKeyOf = errorCodeKey;
  protected readonly data = signal<Illustrations | null>(null);
  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly hidden = signal(readHidden());
  readonly running = computed(() => this.data()?.batch?.state === 'running');

  private timer: ReturnType<typeof setTimeout> | null = null;
  private call: Subscription | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancel());
    effect(() => {
      if (this.slug()) untracked(() => this.load());
    });
  }

  protected only(state: IllustrationEnum): boolean {
    return this.shown().length === 1 && this.shown()[0] === state;
  }

  load(): void {
    this.cancel();
    this.call = this.api.illustrationsOverview({ slug: this.slug() }).subscribe({
      next: (data) => this.take(data),
      // A hiccup while a batch runs is retried; without counts the list still works.
      error: () => this.wait(),
    });
  }

  /** What it costs, then the start. */
  ask(cards: SelectedCard[]): void {
    const [min, max] = (this.data()?.card_cost_usd ?? [0, 0]).map((usd) => this.amount(usd * cards.length));
    const done = cards.filter((c) => c.illustration === 'done').length;
    const message = [
      this.i18n.translate('cards.batch_confirm', { n: cards.length, min, max }),
      done ? this.i18n.translate('cards.batch_confirm_done', { n: done }) : '',
    ];
    this.confirm.confirm({
      header: this.i18n.translate('cards.illustration'),
      message: message.filter(Boolean).join(' '),
      acceptLabel: this.i18n.translate('common.confirm'),
      rejectLabel: this.i18n.translate('common.cancel'),
      accept: () =>
        this.act(this.api.illustrationsStart({ slug: this.slug(), batchRequest: { codes: cards.map((c) => c.code) } }), () => this.started.emit()),
    });
  }

  protected stop(): void {
    this.act(this.api.illustrationsStop({ slug: this.slug() }));
  }

  protected hide(id: number): void {
    this.hidden.set(id);
    try {
      localStorage.setItem(HIDDEN_KEY, String(id));
    } catch {
      /* storage unavailable: hidden for this page only */
    }
  }

  private amount(usd: number): string {
    return new Intl.NumberFormat(this.i18n.getActiveLang(), { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(usd);
  }

  private act(call: Observable<Illustrations>, done?: () => void): void {
    this.cancel();
    this.busy.set(true);
    this.errorKey.set(null);
    call.subscribe({
      next: (data) => {
        this.busy.set(false);
        this.take(data);
        done?.();
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.errorKey.set(apiErrorKey(err));
        this.wait();
      },
    });
  }

  private take(data: Illustrations): void {
    const before = this.data()?.batch;
    this.data.set(data);
    this.wait();
    const now = data.batch;
    if (before && now && before.id === now.id && (before.drawn !== now.drawn || before.state !== now.state)) this.progressed.emit();
  }

  private wait(): void {
    if (this.timer) clearTimeout(this.timer);
    this.timer = this.running() ? setTimeout(() => this.load(), POLL_MS) : null;
  }

  private cancel(): void {
    this.call?.unsubscribe();
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }
}

const HIDDEN_KEY = 'flashcards.batch.hidden';

function readHidden(): number {
  try {
    return Number(localStorage.getItem(HIDDEN_KEY));
  } catch {
    return 0;
  }
}
