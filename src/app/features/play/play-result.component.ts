import { ChangeDetectionStrategy, Component, computed, inject, input, output } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';

import { PlayCard, PlayCategory, PlayVerdict } from '../../api';
import { LanguageService } from '../../core/i18n/language.service';
import { pickLang } from '../../shared/i18n/pick-lang';
import { PlayCardToolsComponent, PlayEditComponent } from './play-card-tools.component';
import { PlayImageComponent } from './play-image.component';

/** One card of the game and what was answered. */
export interface Turn {
  card: PlayCard;
  chosen: number[];
  verdict: PlayVerdict | null;
}

export function percent(right: number, total: number): number {
  return total ? Math.round((right / total) * 100) : 0;
}

/** The end of a game: score, score per category, every question again. */
@Component({
  selector: 'app-play-result',
  standalone: true,
  imports: [NgTemplateOutlet, TranslocoPipe, ButtonModule, PlayCardToolsComponent, PlayEditComponent, PlayImageComponent],
  template: `
    <ng-template #review let-t>
      <li [class.is-right]="t.verdict.correct">
        <div class="review-head">
          @if (t.card.image_url) { <app-play-image class="small" [src]="t.card.image_url" [code]="t.card.code" /> }
          <div>
            <small>{{ t.card.code }} @if (canEdit()) { <app-play-edit [slug]="slug()" [code]="t.card.code" /> }</small>
            <strong>{{ text(t.card.title) }}</strong>
          </div>
        </div>
        <ul class="review-answers">
          @for (a of t.card.answers; track a.id) {
            @let good = t.verdict.right.includes(a.id);
            @let mine = t.chosen.includes(a.id);
            @if (good || mine) {
              <li [class.good]="good" [class.bad]="!good">
                <i class="pi" [class.pi-check]="good" [class.pi-times]="!good" aria-hidden="true"></i>
                <span>{{ text(a.text) }}</span>
                <em>{{ (good ? (mine ? 'play.yours_right' : 'play.missed') : 'play.yours') | transloco }}</em>
              </li>
            }
          }
        </ul>
        @if (text(t.verdict.explanation); as why) { <p>{{ why }}</p> }
        <button type="button" class="play-mark" [attr.aria-pressed]="marks().has(t.card.code)" (click)="mark.emit(t.card.code)">
          <i class="pi" [class.pi-bookmark]="!marks().has(t.card.code)" [class.pi-bookmark-fill]="marks().has(t.card.code)" aria-hidden="true"></i> {{ 'play.mark' | transloco }}
        </button>
        <app-play-card-tools [slug]="slug()" [code]="t.card.code" />
      </li>
    </ng-template>

    <section class="score">
      <div class="play-score" role="status" [style.--score]="score() + '%'">
        <div class="score-inner"><strong>{{ score() }} %</strong><span>{{ right().length }} / {{ turns().length }}</span></div>
      </div>
      <h1>{{ 'play.praise_' + praise() | transloco }}</h1>
      <div class="score-strip" aria-hidden="true">
        @for (t of turns(); track t.card.code) { <span [class.is-right]="t.verdict!.correct"></span> }
      </div>
    </section>

    @if (byCategory().length > 1) {
      <section class="by-category">
        <h2>{{ 'play.by_category' | transloco }}</h2>
        <ul>
          @for (c of byCategory(); track c.id) {
            <li>
              <span>{{ c.name }}</span><strong>{{ c.right }} / {{ c.total }}</strong>
              <div class="bar" aria-hidden="true"><span [style.width.%]="c.percent"></span></div>
            </li>
          }
        </ul>
      </section>
    }

    <div class="play-actions">
      @if (wrong().length) {
        <p-button class="play-mistakes" severity="success" icon="pi pi-replay" [label]="'play.replay_mistakes' | transloco: { n: wrong().length }" [loading]="busy()" (onClick)="replay.emit()" />
      }
      <p-button class="play-again" severity="secondary" [outlined]="true" icon="pi pi-play" [label]="'play.again' | transloco" (onClick)="again.emit()" />
    </div>
    <ng-content />

    @if (wrong().length) {
      <h2>{{ 'play.mistakes' | transloco }} ({{ wrong().length }})</h2>
      <ul class="play-review">
        @for (t of wrong(); track t.card.code) { <ng-container [ngTemplateOutlet]="review" [ngTemplateOutletContext]="{ $implicit: t }" /> }
      </ul>
    }
    @if (right().length) {
      <details class="play-good-ones">
        <summary>{{ 'play.good_ones' | transloco: { n: right().length } }}</summary>
        <ul class="play-review">
          @for (t of right(); track t.card.code) { <ng-container [ngTemplateOutlet]="review" [ngTemplateOutletContext]="{ $implicit: t }" /> }
        </ul>
      </details>
    }
  `,
  styleUrl: './play-result.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PlayResultComponent {
  private readonly lang = inject(LanguageService);

  /** The answered questions, in the order of the game. */
  readonly turns = input.required<Turn[]>();
  readonly categories = input<PlayCategory[]>([]);
  readonly reference = input('fr');
  readonly marks = input<ReadonlySet<string>>(new Set());
  readonly busy = input(false);
  readonly slug = input.required<string>();
  readonly canEdit = input(false);
  readonly mark = output<string>();
  readonly replay = output<void>();
  readonly again = output<void>();

  protected readonly right = computed(() => this.turns().filter((t) => t.verdict!.correct));
  protected readonly wrong = computed(() => this.turns().filter((t) => !t.verdict!.correct));
  protected readonly score = computed(() => percent(this.right().length, this.turns().length));
  protected readonly praise = computed(() => {
    // Not from the rounded score: 199 / 200 is not perfect.
    if (!this.wrong().length) return 'perfect';
    return this.score() >= 80 ? 'good' : this.score() >= 50 ? 'fair' : 'low';
  });
  /** Weakest first: what to work on. */
  protected readonly byCategory = computed(() =>
    this.categories()
      .map((c) => {
        const all = this.turns().filter((t) => t.card.category === c.id);
        const right = all.filter((t) => t.verdict!.correct).length;
        return { id: c.id, name: this.text(c.name), right, total: all.length, percent: percent(right, all.length) };
      })
      .filter((c) => c.total)
      .sort((a, b) => a.percent - b.percent),
  );

  protected text(map: Record<string, string> | null | undefined): string {
    return pickLang(map, this.lang.activeLang(), this.reference());
  }
}
