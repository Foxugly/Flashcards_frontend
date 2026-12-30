import { ChangeDetectionStrategy, Component, inject, input, linkedSignal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MessageModule } from '@openng/optimus-ui/message';
import { TextareaModule } from '@openng/optimus-ui/textarea';

import { PlayService } from '../../api';
import { apiErrorKey } from '../../shared/cards/api-errors';

/** Beside the code of a card, for the owner and the moderators: opens it in the editor, in a new tab. */
@Component({
  selector: 'app-play-edit',
  standalone: true,
  imports: [RouterLink, TranslocoPipe],
  template: `<a class="play-edit" [routerLink]="['/c', slug(), 'cards', code()]" target="_blank" rel="noopener" [attr.aria-label]="'play.edit_card' | transloco" [title]="'play.edit_card' | transloco"><i class="pi pi-pencil" aria-hidden="true"></i></a>`,
  styles: `a { display: inline-grid; place-items: center; width: 2.5rem; height: 2.5rem; margin: -.5rem -.5rem -.5rem -.35rem; }`,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayEditComponent {
  readonly slug = input.required<string>();
  readonly code = input.required<string>();
}

/** Under a card: a mistake to report. */
@Component({
  selector: 'app-play-card-tools',
  standalone: true,
  imports: [FormsModule, TranslocoPipe, ButtonModule, MessageModule, TextareaModule],
  template: `
    <div class="tools">
      @if (step() === 'sent') {
        <span class="play-reported" role="status"><i class="pi pi-check" aria-hidden="true"></i> {{ 'play.report_sent' | transloco }}</span>
      } @else {
        <button type="button" class="play-report" [attr.aria-expanded]="step() !== 'closed'" (click)="step.set(step() === 'closed' ? 'open' : 'closed')">
          <i class="pi pi-flag" aria-hidden="true"></i> {{ 'play.report' | transloco }}
        </button>
      }
    </div>
    @if (step() === 'open' || step() === 'sending') {
      <form class="report-form" (ngSubmit)="send()">
        <label [for]="'report-' + code()">{{ 'play.report_what' | transloco }}</label>
        <textarea pTextarea [id]="'report-' + code()" name="comment" rows="3" maxlength="1000" [ngModel]="comment()" (ngModelChange)="comment.set($event)"></textarea>
        @if (errorKey(); as key) { <p-message severity="error" size="small" [text]="key | transloco" role="alert" /> }
        <p-button class="report-send" type="submit" size="small" severity="secondary" icon="pi pi-send" [label]="'play.report_send' | transloco" [loading]="step() === 'sending'" />
      </form>
    }
  `,
  styles: `
    :host { display: block; }
    .tools { display: flex; flex-wrap: wrap; gap: 0 1.25rem; }
    .tools > * { display: inline-flex; align-items: center; gap: .4rem; min-height: 2.5rem; color: var(--p-text-muted-color); font-size: .9rem; }
    .play-report { padding: 0; border: 0; background: none; font: inherit; font-size: .9rem; cursor: pointer; }
    .report-form { display: grid; justify-items: start; gap: .5rem; padding-bottom: .5rem; }
    textarea { width: 100%; font-size: 1rem; }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayCardToolsComponent {
  private readonly api = inject(PlayService);

  readonly slug = input.required<string>();
  readonly code = input.required<string>();

  // Another card: a fresh form.
  protected readonly step = linkedSignal<string, 'closed' | 'open' | 'sending' | 'sent'>({ source: this.code, computation: () => 'closed' });
  protected readonly comment = linkedSignal<string, string>({ source: this.code, computation: () => '' });
  protected readonly errorKey = linkedSignal<string, string | null>({ source: this.code, computation: () => null });

  protected send(): void {
    if (this.step() !== 'open') return;
    const code = this.code();
    this.step.set('sending');
    this.errorKey.set(null);
    this.api.playReport({ slug: this.slug(), playReport: { code, comment: this.comment().trim() } }).subscribe({
      next: () => { if (code === this.code()) this.step.set('sent'); },
      error: (err: unknown) => {
        if (code !== this.code()) return;
        this.step.set('open');
        this.errorKey.set(apiErrorKey(err));
      },
    });
  }
}
