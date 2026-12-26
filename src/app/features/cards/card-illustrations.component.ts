import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ConfirmationService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { MessageModule } from '@openng/optimus-ui/message';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { Observable, Subject, Subscription, takeUntil } from 'rxjs';

import { CardDetail, CardImageOut, CollectionsService, Marker, SceneCheckResponse } from '../../api';
import { apiErrorKey, errorCodeKey } from '../../shared/cards/api-errors';

const POLL_MS = 3000;

/**
 * The images a card had or was offered. Selecting one only shows it: the card
 * changes on « Utiliser cette image ». Gemini works in the background on the
 * server, so the list is polled while a row is `running`.
 */
@Component({
  selector: 'app-card-illustrations',
  standalone: true,
  imports: [DatePipe, FormsModule, TranslocoPipe, ButtonModule, DialogModule, MessageModule, TextareaModule],
  templateUrl: './card-illustrations.component.html',
  styleUrl: './card-illustrations.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardIllustrationsComponent {
  private readonly api = inject(CollectionsService);
  private readonly confirm = inject(ConfirmationService);
  private readonly i18n = inject(TranslocoService);

  readonly slug = input.required<string>();
  readonly code = input.required<string>();
  /** The card's current image: a change (upload, removal, choice) reloads the gallery. */
  readonly imageUrl = input<string | null>(null);
  /** The saved scene. */
  readonly scene = input('');
  /** The saved decor. */
  readonly decor = input<number | null>(null);
  /** The saved markers: with a decor, enough to draw without a scene. */
  readonly markers = input<Marker[] | undefined>([]);
  readonly archived = input(false);
  /** The form has unsaved edits, or an action is in flight. */
  readonly disabled = input(false);

  /** The card after « Utiliser cette image » or a deletion. */
  readonly used = output<CardDetail>();
  /** A scene rewritten by Claude, to review before saving. */
  readonly adapted = output<string>();
  /** The scene contradicts its context: nothing was generated. */
  readonly conflict = output<SceneCheckResponse>();

  protected readonly rows = signal<CardImageOut[]>([]);
  protected readonly selectedId = signal<number | null>(null);
  protected readonly instruction = signal('');
  protected readonly busy = signal(false);
  /** Read by the editor: its scene dialog waits for the answer. */
  readonly adapting = signal(false);
  /** Claude compares the scene with its context, before anything is drawn. */
  protected readonly checking = signal(false);
  protected readonly zoomed = signal(false);
  private readonly actionError = signal<string | null>(null);

  protected readonly running = computed(() => this.rows().some((r) => r.state === 'running'));
  /** Finished images, newest first, numbered from the oldest. */
  protected readonly images = computed(() => {
    const ready = this.rows().filter((r) => r.state === 'ready' && r.url);
    return ready.map((r, i) => ({ ...r, number: ready.length - i }));
  });
  protected readonly selected = computed(() => {
    const images = this.images();
    return images.find((r) => r.id === this.selectedId()) ?? images.find((r) => r.in_use) ?? null;
  });
  protected readonly locked = computed(() => this.disabled() || this.archived() || this.busy() || this.checking());
  protected readonly drawable = computed(() => !!this.scene().trim() || (this.decor() !== null && !!this.markers()?.length));
  protected readonly canGenerate = computed(() => !this.locked() && !this.running() && this.drawable());
  protected readonly canRetouch = computed(
    () => !this.locked() && !this.running() && !!this.selected()?.can_retouch && !!this.instruction().trim(),
  );
  /** The refusal of the last action, else why the last attempt failed (until a newer image is ready). */
  protected readonly errorKey = computed(() => {
    const action = this.actionError();
    if (action || this.running()) return action;
    const last = this.rows()[0];
    return last?.state === 'failed' ? errorCodeKey(last.error) : null;
  });

  private card = '';
  private listing: Subscription | null = null;
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Another card, or the end: answers still on their way are dropped. */
  private readonly left$ = new Subject<void>();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.leave());
    effect(() => {
      const card = `${this.slug()}/${this.code()}`;
      this.imageUrl();
      untracked(() => {
        if (card !== this.card) {
          this.leave();
          this.card = card;
          this.rows.set([]);
          this.instruction.set('');
          this.busy.set(false);
          this.adapting.set(false);
          this.checking.set(false);
          this.zoomed.set(false);
          this.actionError.set(null);
        }
        this.selectedId.set(null);
        this.load();
      });
    });
  }

  protected select(id: number): void {
    this.selectedId.set(id);
  }

  /**
   * Also called by the editor, right after it saved a new scene. A contradiction stops
   * it; a check that could not run does not. `force`: the editor has seen the problems.
   */
  generate(force = false): void {
    const draw = (): void => this.start(this.api.cardsImagesGenerate(this.target()));
    if (force || !this.scene().trim()) {
      draw();
      return;
    }
    this.checking.set(true);
    this.actionError.set(null);
    const sceneCheckRequest = { scene: this.scene(), decor: this.decor() };
    this.api
      .cardsSceneCheck({ ...this.target(), sceneCheckRequest })
      .pipe(takeUntil(this.left$))
      .subscribe({
        next: (res) => {
          this.checking.set(false);
          if (res.problems.length) this.conflict.emit(res);
          else draw();
        },
        error: () => {
          this.checking.set(false);
          draw();
        },
      });
  }

  protected retouch(): void {
    const image = this.selected();
    if (!image) return;
    const retouchRequest = { instruction: this.instruction().trim() };
    this.start(this.api.cardsImagesRetouch({ ...this.target(), imageId: image.id, retouchRequest }));
  }

  protected use(): void {
    const image = this.selected();
    if (!image) return;
    this.act(this.api.cardsImagesUse({ ...this.target(), imageId: image.id }), this.busy, (card) => this.used.emit(card));
  }

  /** For good: the server deletes the file too. */
  protected remove(): void {
    const image = this.selected();
    if (!image) return;
    const asked = this.card;
    const key = image.in_use ? 'cards.illus_delete_used_confirm' : 'cards.illus_delete_confirm';
    this.confirm.confirm({
      header: this.i18n.translate('common.delete'),
      message: this.i18n.translate(key, { n: image.number }),
      acceptLabel: this.i18n.translate('common.confirm'),
      rejectLabel: this.i18n.translate('common.cancel'),
      accept: () => {
        if (asked !== this.card) return; // already on another card
        this.act(this.api.cardsImagesDelete({ ...this.target(), imageId: image.id }), this.busy, (card) => {
          this.selectedId.set(null);
          this.used.emit(card);
          this.load();
        });
      },
    });
  }

  protected adapt(): void {
    const sceneAdaptRequest = { scene: this.scene(), instruction: this.instruction().trim() };
    this.act(this.api.cardsSceneAdapt({ ...this.target(), sceneAdaptRequest }), this.adapting, (res) =>
      this.adapted.emit(res.scene),
    );
  }

  private target(): { slug: string; code: string } {
    return { slug: this.slug(), code: this.code() };
  }

  private start(call: Observable<CardImageOut>): void {
    this.act(call, this.busy, (row) => {
      this.rows.update((rows) => [row, ...rows.filter((r) => r.id !== row.id)]);
      this.poll();
    });
  }

  private act<T>(call: Observable<T>, flag: typeof this.busy, done: (value: T) => void): void {
    flag.set(true);
    this.actionError.set(null);
    call.pipe(takeUntil(this.left$)).subscribe({
      next: (value) => {
        flag.set(false);
        done(value);
      },
      error: (err: unknown) => {
        flag.set(false);
        this.actionError.set(apiErrorKey(err));
      },
    });
  }

  private load(): void {
    this.stopPolling();
    this.listing = this.api.cardsImagesList(this.target()).subscribe({
      next: (rows) => {
        const waited = new Set(this.rows().filter((r) => r.state === 'running').map((r) => r.id));
        const finished = rows.find((r) => waited.has(r.id) && r.state === 'ready');
        this.rows.set(rows);
        if (finished) {
          this.selectedId.set(finished.id);
          // Carried out: a failed retouch keeps its instruction, to try again.
          if (finished.instruction && finished.instruction === this.instruction().trim()) this.instruction.set('');
        }
        this.poll();
      },
      error: (err: unknown) => {
        // A hiccup while waiting is retried; a gallery that never loaded says so.
        if (this.running()) this.poll();
        else this.actionError.set(apiErrorKey(err));
      },
    });
  }

  private poll(): void {
    this.stopPolling();
    if (this.running()) this.timer = setTimeout(() => this.load(), POLL_MS);
  }

  private stopPolling(): void {
    this.listing?.unsubscribe();
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
  }

  private leave(): void {
    this.stopPolling();
    this.left$.next();
  }
}
