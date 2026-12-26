import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MessageModule } from '@openng/optimus-ui/message';

import { AssistOut, CollectionsService } from '../../api';
import { CollectionContext } from '../../core/api/collection-context';
import { apiErrorKey } from '../../shared/cards/api-errors';

/** Words or a photo → Claude proposes; the parent shows it in its own draft, nothing is saved here. */
@Component({
  selector: 'app-assist',
  standalone: true,
  imports: [TranslocoPipe, ButtonModule, MessageModule],
  template: `
    <label class="as-label" [attr.for]="'as-text-' + what()"><i class="pi pi-sparkles" aria-hidden="true"></i> {{ (draft() ? 'assist.change' : 'assist.create') | transloco }}</label>
    <textarea [id]="'as-text-' + what()" rows="2" maxlength="2000" [value]="text()" [placeholder]="'assist.' + (draft() ? 'change_' : 'hint_') + what() | transloco" (input)="text.set($any($event.target).value)"></textarea>
    <div class="as-actions">
      <input #file type="file" class="as-file" accept="image/jpeg,image/png,image/webp" [attr.aria-label]="'assist.photo' | transloco" (change)="choose(file)" />
      <p-button class="as-photo" icon="pi pi-camera" severity="secondary" [text]="true" size="small" [label]="photo()?.name ?? ('assist.photo' | transloco)" [disabled]="busy()" (onClick)="file.click()" />
      @if (photo()) { <p-button class="as-no-photo" icon="pi pi-times" severity="secondary" [text]="true" size="small" [ariaLabel]="'assist.no_photo' | transloco" [disabled]="busy()" (onClick)="photo.set(null)" /> }
      <span class="as-space"></span>
      @if (undoable() && !busy()) { <p-button class="as-undo" icon="pi pi-undo" severity="secondary" [text]="true" size="small" [label]="'assist.undo' | transloco" (onClick)="back()" /> }
      <p-button class="as-go" icon="pi pi-sparkles" size="small" [label]="(busy() ? 'assist.busy' : 'assist.go') | transloco" [loading]="busy()" [disabled]="!ready()" (onClick)="send()" />
    </div>
    @if (errorKey(); as key) { <p-message severity="error" role="alert">{{ key | transloco }}</p-message> }
    @if (note(); as n) { <p class="as-note" role="status">{{ n }} <span>{{ 'assist.check' | transloco }}</span></p> }
  `,
  styles: `
    :host { display: grid; gap: .4rem; width: 100%; padding: .75rem; border: 1px solid var(--p-primary-color); border-radius: .5rem; }
    .as-label { font-weight: 600; font-size: .9rem; }
    textarea { width: 100%; min-width: 0; padding: .5rem; font: inherit; color: inherit; background: var(--p-content-background); border: 1px solid var(--p-content-border-color); border-radius: .4rem; resize: vertical; field-sizing: content; max-height: 14rem; }
    .as-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .3rem; }
    .as-space { flex: 1; }
    .as-file { display: none; }
    .as-note { margin: 0; font-size: .9rem; }
    .as-note span { color: var(--p-text-muted-color); }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssistComponent {
  readonly what = input.required<'object' | 'marking' | 'shape'>();
  /** What is there now; null: Claude starts from nothing. */
  readonly draft = input<unknown>(null);
  readonly undoable = input(false);
  readonly proposed = output<AssistOut>();
  readonly undone = output<void>();

  private readonly api = inject(CollectionsService);
  private readonly ctx = inject(CollectionContext);
  private readonly destroyRef = inject(DestroyRef);
  protected readonly text = signal('');
  protected readonly photo = signal<File | null>(null);
  protected readonly busy = signal(false);
  protected readonly note = signal('');
  protected readonly errorKey = signal<string | null>(null);
  protected readonly ready = computed(() => !this.busy() && (!!this.text().trim() || !!this.photo()));

  protected choose(file: HTMLInputElement): void {
    this.photo.set(file.files?.[0] ?? null);
    file.value = ''; // the same file can be chosen again
  }

  protected back(): void {
    this.note.set('');
    this.undone.emit();
  }

  protected send(): void {
    if (!this.ready()) return;
    this.busy.set(true);
    this.errorKey.set(null);
    this.note.set('');
    const draft = this.draft();
    this.api
      .terrainAssist({
        slug: this.ctx.slug(),
        what: this.what(),
        instruction: this.text().trim(),
        ...(draft ? { draft: JSON.stringify(draft) } : {}),
        ...(this.photo() ? { photo: this.photo()! } : {}),
      })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (out) => {
          this.busy.set(false);
          this.text.set('');
          this.photo.set(null);
          this.note.set(out.note);
          this.proposed.emit(out);
        },
        error: (err: unknown) => {
          this.busy.set(false);
          this.errorKey.set(apiErrorKey(err));
        },
      });
  }
}
