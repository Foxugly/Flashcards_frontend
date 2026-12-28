import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { Observable } from 'rxjs';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MessageModule } from '@openng/optimus-ui/message';

import { BulkTransitionResponse, CollectionsService, IllustrationEnum, TransitionOut } from '../../api';
import { CollectionContext } from '../../core/api/collection-context';
import { apiErrorKey, errorCodeKey } from '../../shared/cards/api-errors';

export interface SelectedCard {
  code: string;
  /** Key of its status. */
  status: string;
  illustration: IllustrationEnum;
  /** Shown to the players. */
  active: boolean;
  /** Its status lets it be shown. */
  activable: boolean;
}

/** The server's limit for one batch. */
const BATCH_MAX = 100;

/** What can be done with the cards ticked in the list. */
@Component({
  selector: 'app-card-selection',
  standalone: true,
  imports: [TranslocoPipe, ButtonModule, MessageModule],
  template: `
    <section class="selection">
      <strong role="status">{{ (cards().length === 1 ? 'cards.selected_one' : 'cards.selected_other') | transloco: { n: cards().length } }}</strong>
      @if (cards().length < total()) {
        <p-button class="select-all" [text]="true" size="small" [label]="'cards.select_all' | transloco: { n: total() }" [loading]="selecting()" (onClick)="all.emit()" />
      }
      <p-button class="select-none" severity="secondary" [text]="true" size="small" [label]="'cards.select_none' | transloco" (onClick)="cleared.emit()" />
      <span class="selection-actions">
        @for (m of moves(); track m.to) {
          <p-button class="selection-move" severity="secondary" [outlined]="true" size="small" icon="pi pi-arrow-right" [label]="'cards.move_to' | transloco: { status: m.name, n: m.codes.length }" [disabled]="busy()" (onClick)="move(m)" />
        } @empty {
          @if (transitions()) { <small>{{ 'cards.move_none' | transloco }}</small> }
        }
        @if (hidden().length) {
          <p-button class="selection-activate" severity="success" size="small" icon="pi pi-eye" [label]="'cards.activate' | transloco: { n: hidden().length }" [disabled]="busy()" (onClick)="show(true, hidden())" />
        }
        @if (shown().length) {
          <p-button class="selection-deactivate" severity="secondary" [outlined]="true" size="small" icon="pi pi-eye-slash" [label]="'cards.deactivate' | transloco: { n: shown().length }" [disabled]="busy()" (onClick)="show(false, shown())" />
        }
        @if (owner()) {
          <p-button class="selection-draw" severity="help" size="small" icon="pi pi-sparkles" [label]="'cards.batch_draw' | transloco: { n: cards().length }" [disabled]="busy() || drawing() || cards().length > max" (onClick)="draw.emit(cards())" />
          @if (cards().length > max) { <small>{{ 'cards.batch_too_many' | transloco }}</small> }
        }
      </span>
      @if (blocked(); as n) { <small class="selection-inactive">{{ 'cards.activate_blocked' | transloco: { n } }}</small> }
      @if (errorKey(); as key) { <p-message severity="error" size="small" [text]="key | transloco" role="alert" /> }
    </section>
  `,
  styles: `
    :host { display: block; }
    @media (min-width: 700px) { :host { position: sticky; top: 4.25rem; z-index: 3; } } /* below the top menu */
    .selection {
      display: flex; flex-wrap: wrap; align-items: center; gap: .5rem 1rem; margin-bottom: .5rem; padding: .5rem .75rem;
      border: 1px solid var(--p-primary-color); border-radius: var(--p-content-border-radius, 6px); background: var(--p-content-background);
    }
    .selection-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .5rem; margin-left: auto; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardSelectionComponent {
  private readonly ctx = inject(CollectionContext);
  private readonly api = inject(CollectionsService);
  private readonly confirm = inject(ConfirmationService);
  private readonly toast = inject(MessageService);
  private readonly i18n = inject(TranslocoService);

  readonly slug = input.required<string>();
  readonly owner = input(false);
  readonly cards = input.required<SelectedCard[]>();
  /** Cards of the whole filtered list. */
  readonly total = input(0);
  readonly selecting = input(false);
  /** A batch already runs. */
  readonly drawing = input(false);
  readonly all = output<void>();
  readonly cleared = output<void>();
  readonly moved = output<void>();
  readonly draw = output<SelectedCard[]>();

  protected readonly max = BATCH_MAX;
  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly transitions = signal<TransitionOut[] | null>(null);

  /** Each status some of these cards may go to, with those cards. */
  protected readonly moves = computed(() => {
    const allowed = (this.transitions() ?? []).filter((t) => this.owner() || t.allowed_roles !== 'owner');
    return this.ctx
      .statuses()
      .map((s) => {
        const from = new Set(allowed.filter((t) => t.to === s.key).map((t) => t.from));
        return { to: s.key, name: this.ctx.statusName(s), codes: this.cards().filter((c) => from.has(c.status)).map((c) => c.code) };
      })
      .filter((m) => m.codes.length);
  });

  protected readonly hidden = computed(() => this.cards().filter((c) => c.activable && !c.active).map((c) => c.code));
  protected readonly shown = computed(() => this.cards().filter((c) => c.active).map((c) => c.code));
  protected readonly blocked = computed(() => this.cards().filter((c) => !c.activable && !c.active).length);

  constructor() {
    effect(() => {
      const slug = this.slug();
      untracked(() =>
        this.api.transitionsList({ slug }).subscribe({
          next: (rows) => this.transitions.set(rows),
          error: (err: unknown) => this.errorKey.set(apiErrorKey(err)),
        }),
      );
    });
  }

  protected move(m: { to: string; name: string; codes: string[] }): void {
    this.ask(
      'cards.change_status',
      this.i18n.translate('cards.move_confirm', { n: m.codes.length, status: m.name }),
      () => this.api.cardsTransitionMany({ slug: this.slug(), bulkTransitionRequest: { codes: m.codes, to: m.to } }),
      (n) => this.i18n.translate('cards.moved', { n, status: m.name }),
      'cards.move_refused',
    );
  }

  /** To the players, or away from them. */
  protected show(active: boolean, codes: string[]): void {
    const key = active ? 'cards.activate' : 'cards.deactivate';
    this.ask(
      key + '_title',
      this.i18n.translate(key + '_confirm', { n: codes.length }),
      () => this.api.cardsActiveMany({ slug: this.slug(), bulkActiveRequest: { codes, active } }),
      (n) => this.i18n.translate(key + '_done', { n }),
      'cards.activate_refused',
    );
  }

  private ask(header: string, message: string, call: () => Observable<BulkTransitionResponse>, done: (n: number) => string, refused: string): void {
    this.confirm.confirm({
      header: this.i18n.translate(header),
      message,
      acceptLabel: this.i18n.translate('common.confirm'),
      rejectLabel: this.i18n.translate('common.cancel'),
      accept: () => {
        this.busy.set(true);
        this.errorKey.set(null);
        call().subscribe({
          next: (res) => {
            this.busy.set(false);
            if (res.moved.length) this.toast.add({ severity: 'success', summary: done(res.moved.length), life: 4000 });
            if (res.refused.length) {
              const why = res.refused.map((r) => `${r.code} (${this.i18n.translate(errorCodeKey(r.error))})`).join(', ');
              this.toast.add({ severity: 'warn', summary: this.i18n.translate(refused), detail: why, sticky: true });
            }
            this.moved.emit();
          },
          error: (err: unknown) => {
            this.busy.set(false);
            this.errorKey.set(apiErrorKey(err));
          },
        });
      },
    });
  }
}
