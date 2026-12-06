import { ChangeDetectionStrategy, Component, computed, effect, input, signal } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import type { CardModel } from '../../features/cards/card-editor.model';

/** What a player sees of one card, in one language. */
export interface CardPreviewData {
  code: string;
  category: string;
  level: number;
  imageUrl: string | null;
  title: string;
  content: string;
  options: { text: string; correct: boolean }[];
  explanation: string;
  sanction: string;
  reference: string;
}

/** The editor model as a player would see it in `lang` (empty texts fall back to `ref`). */
export function previewOf(
  model: CardModel,
  lang: string,
  ref: string,
  category: string,
  imageUrl: string | null,
): CardPreviewData {
  const text = (field: 'title' | 'content' | 'explanation' | 'sanction') =>
    model.texts[lang]?.[field]?.trim() ? model.texts[lang][field] : (model.texts[ref]?.[field] ?? '');
  return {
    code: model.code,
    category,
    level: model.level,
    imageUrl,
    title: text('title'),
    content: text('content'),
    options: model.answers.map((a) => ({
      text: a.texts[lang]?.text?.trim() ? a.texts[lang].text : (a.texts[ref]?.text ?? ''),
      correct: a.is_correct,
    })),
    explanation: text('explanation'),
    sanction: text('sanction'),
    reference: model.reference,
  };
}

/**
 * A playable card (demo): the front never marks the right option; choosing one
 * turns the card to the back (verdict, right answer, explanation, sanction, reference).
 */
@Component({
  selector: 'app-card-preview',
  standalone: true,
  imports: [TranslocoPipe],
  template: `
    @let d = data();
    @if (sideSwitch()) {
      <div class="preview-sides" role="group" [attr.aria-label]="'cards.preview' | transloco">
        <button type="button" [class.is-active]="!back()" [attr.aria-pressed]="!back()" (click)="showBack(false)">{{ 'cards.preview_front' | transloco }}</button>
        <button type="button" [class.is-active]="back()" [attr.aria-pressed]="back()" (click)="showBack(true)">{{ 'cards.preview_back' | transloco }}</button>
      </div>
    }
    <article class="card-preview" [class.is-back]="back()">
      <header class="preview-meta">
        <span class="preview-code">{{ d.code || '—' }}</span>
        @if (d.category) {
          <span class="preview-chip">{{ d.category }}</span>
        }
        <span class="preview-level" [attr.aria-label]="('cards.level' | transloco) + ' ' + d.level">
          @for (n of levels(); track n) {
            <i class="pi" [class.pi-star-fill]="n <= d.level" [class.pi-star]="n > d.level"></i>
          }
        </span>
      </header>

      @if (!back()) {
        @if (d.imageUrl) {
          <img class="preview-image" [src]="d.imageUrl" alt="" />
        }
        <h2 class="preview-title">{{ d.title || ('cards.preview_no_title' | transloco) }}</h2>
        @if (d.content) {
          <p class="preview-content">{{ d.content }}</p>
        }
        <div class="preview-options">
          @for (o of d.options; track $index; let i = $index) {
            <button type="button" class="preview-option" (click)="choose(i)">
              <span class="preview-key">{{ key(i) }}</span>{{ o.text }}
            </button>
          }
        </div>
      } @else {
        @if (chosen() !== null) {
          @let ok = isRight();
          <p class="preview-verdict" [class.is-right]="ok" [class.is-wrong]="!ok">
            <i class="pi" [class.pi-check-circle]="ok" [class.pi-times-circle]="!ok"></i>
            {{ (ok ? 'cards.preview_right' : 'cards.preview_wrong') | transloco }}
          </p>
        }
        <div class="preview-answer">
          <span class="preview-label">{{ 'cards.preview_answer' | transloco }}</span>
          @for (o of rightOptions(); track $index) {
            <strong>{{ o.key }} · {{ o.text }}</strong>
          }
        </div>
        @if (d.explanation) {
          <p class="preview-content">{{ d.explanation }}</p>
        }
        @if (d.sanction) {
          <p class="preview-sanction"><span class="preview-label">{{ 'cards.sanction' | transloco }}</span>{{ d.sanction }}</p>
        }
        @if (d.reference) {
          <p class="preview-reference"><i class="pi pi-book"></i> {{ d.reference }}</p>
        }
        <button type="button" class="preview-again" (click)="showBack(false)">
          <i class="pi pi-replay"></i> {{ 'cards.preview_again' | transloco }}
        </button>
      }
    </article>
  `,
  styles: `
    :host { display: grid; gap: .5rem; }
    .preview-sides { display: flex; justify-content: center; gap: .25rem; }
    .preview-sides button {
      background: none; border: 1px solid var(--p-content-border-color); border-radius: 999px; padding: .25rem .9rem;
      color: inherit; font: inherit; cursor: pointer;
    }
    .preview-sides button.is-active { border-color: var(--p-primary-color); color: var(--p-primary-color); font-weight: 600; }
    .card-preview {
      display: grid; gap: .75rem; padding: 1rem; border-radius: .9rem;
      background: var(--p-content-background); border: 1px solid var(--p-content-border-color);
      box-shadow: 0 6px 20px rgb(0 0 0 / .08); max-width: 34rem; margin-inline: auto;
      border-top: 6px solid var(--p-primary-color);
    }
    .card-preview.is-back { border-top-color: var(--p-text-muted-color); }
    .preview-meta { display: flex; align-items: center; gap: .5rem; flex-wrap: wrap; font-size: .85rem; }
    .preview-code { font-weight: 700; letter-spacing: .03em; }
    .preview-chip { padding: .1rem .55rem; border-radius: 999px; background: var(--p-content-hover-background); }
    .preview-level { margin-left: auto; color: var(--p-primary-color); display: inline-flex; gap: .1rem; }
    .preview-image { width: 100%; aspect-ratio: 400 / 230; object-fit: contain; border-radius: .5rem; background: var(--p-content-hover-background); }
    .preview-title { margin: 0; font-size: 1.15rem; line-height: 1.35; }
    .preview-content { margin: 0; white-space: pre-wrap; }
    .preview-options { display: grid; gap: .5rem; }
    .preview-option {
      display: flex; gap: .6rem; align-items: center; text-align: left; width: 100%; padding: .6rem .75rem;
      border: 1px solid var(--p-content-border-color); border-radius: .5rem; background: none; color: inherit;
      font: inherit; cursor: pointer;
    }
    .preview-option:hover, .preview-option:focus-visible { border-color: var(--p-primary-color); }
    .preview-key { font-weight: 700; color: var(--p-primary-color); }
    .preview-verdict { margin: 0; font-weight: 700; display: flex; gap: .4rem; align-items: center; }
    .preview-verdict.is-right { color: var(--p-green-600, #16a34a); }
    .preview-verdict.is-wrong { color: var(--p-red-600, #dc2626); }
    .preview-answer { display: grid; gap: .2rem; }
    .preview-label { display: block; font-size: .8rem; text-transform: uppercase; letter-spacing: .04em; color: var(--p-text-muted-color); }
    .preview-sanction { margin: 0; padding: .5rem .75rem; border-radius: .5rem; background: var(--p-content-hover-background); }
    .preview-reference { margin: 0; font-size: .85rem; color: var(--p-text-muted-color); }
    .preview-again {
      justify-self: start; background: none; border: 0; padding: 0; color: var(--p-primary-color); cursor: pointer; font: inherit;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardPreviewComponent {
  readonly data = input.required<CardPreviewData>();
  /** Highest level shown as stars. */
  readonly maxLevel = input(3);
  /** Recto / Verso tabs (live panel): see the back without answering. */
  readonly sideSwitch = input(false);
  protected readonly chosen = signal<number | null>(null);
  protected readonly back = signal(false);

  protected readonly levels = computed(() => Array.from({ length: Math.max(this.maxLevel(), this.data().level) }, (_, i) => i + 1));
  protected readonly isRight = computed(() => {
    const i = this.chosen();
    return i !== null && !!this.data().options[i]?.correct;
  });
  protected readonly rightOptions = computed(() =>
    this.data()
      .options.map((o, i) => ({ key: this.key(i), text: o.text, correct: o.correct }))
      .filter((o) => o.correct),
  );

  constructor() {
    // A chosen option that no longer exists (answer removed while editing): back to the front.
    effect(() => {
      const i = this.chosen();
      if (i !== null && i >= this.data().options.length) this.chosen.set(null);
    });
  }

  protected key(i: number): string {
    return String.fromCharCode(65 + i);
  }

  protected choose(i: number): void {
    this.chosen.set(i);
    this.back.set(true);
  }

  protected showBack(back: boolean): void {
    this.back.set(back);
    this.chosen.set(null);
  }
}
