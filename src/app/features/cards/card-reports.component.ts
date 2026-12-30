import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MessageModule } from '@openng/optimus-ui/message';

import { CardDetail, CollectionsService } from '../../api';
import { apiErrorKey } from '../../shared/cards/api-errors';

/** What players reported on this card, until the team closes it. */
@Component({
  selector: 'app-card-reports',
  standalone: true,
  imports: [DatePipe, TranslocoPipe, ButtonModule, MessageModule],
  template: `
    <section class="reports" [attr.aria-label]="'cards.reports_title' | transloco">
      <strong><i class="pi pi-flag" aria-hidden="true"></i> {{ 'cards.reports_title' | transloco }}</strong>
      <ul>
        @for (r of card().reports; track r.id) {
          <li><small>{{ r.created_at | date: 'dd/MM/yyyy HH:mm' }}</small> <span>{{ r.comment || ('cards.report_no_comment' | transloco) }}</span></li>
        }
      </ul>
      @if (errorKey(); as key) { <p-message severity="error" size="small" [text]="key | transloco" role="alert" /> }
      <p-button class="reports-handled" size="small" severity="secondary" icon="pi pi-check" [label]="'cards.reports_handled' | transloco" [loading]="busy()" (onClick)="close()" />
    </section>
  `,
  styles: `
    .reports { display: grid; justify-items: start; gap: .5rem; margin-bottom: 1rem; padding: .75rem 1rem; border-left: 4px solid #d97706; background: var(--p-content-background); }
    ul { display: grid; gap: .35rem; margin: 0; padding: 0; list-style: none; }
    span { white-space: pre-wrap; overflow-wrap: anywhere; }
    small { color: var(--p-text-muted-color); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardReportsComponent {
  private readonly api = inject(CollectionsService);

  readonly slug = input.required<string>();
  readonly card = input.required<CardDetail>();
  /** The card as it is once they are closed. */
  readonly handled = output<CardDetail>();
  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);

  protected close(): void {
    this.busy.set(true);
    this.errorKey.set(null);
    const ids = this.card().reports.map((r) => r.id);
    this.api.cardsReportsHandled({ slug: this.slug(), code: this.card().code, reportsHandledRequest: { ids } }).subscribe({
      next: (card) => {
        this.busy.set(false);
        this.handled.emit(card);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.errorKey.set(apiErrorKey(err));
      },
    });
  }
}
