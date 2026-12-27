import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { TranslocoPipe } from '@jsverse/transloco';
import { ButtonModule } from '@openng/optimus-ui/button';
import { MessageModule } from '@openng/optimus-ui/message';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { Subject, takeUntil } from 'rxjs';

import { CollectionOut, CollectionsService, DecorOut, Marker, SceneCheckResponse } from '../../api';
import { apiErrorKey } from '../../shared/cards/api-errors';
import { DecorMarkersComponent } from './decor-markers.component';

/**
 * The first three steps of an illustration: the decor, who is where on it, the scene.
 * It only edits the card's draft; the editor saves it and asks for the image.
 */
@Component({
  selector: 'app-card-scene',
  standalone: true,
  imports: [FormsModule, TranslocoPipe, ButtonModule, DecorMarkersComponent, MessageModule, TextareaModule],
  templateUrl: './card-scene.component.html',
  styleUrl: './card-scene.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardSceneComponent {
  private readonly api = inject(CollectionsService);

  readonly collection = input.required<CollectionOut>();
  /** Absent for a card not created yet: Claude and Gemini need it. */
  readonly code = input<string | null>(null);
  readonly decors = input<DecorOut[]>([]);
  readonly decorsFailed = input(false);
  readonly decor = input<number | null>(null);
  readonly markers = input<Marker[]>([]);
  readonly scene = input('');
  readonly archived = input(false);
  /** An image is being checked or drawn, or the card is being saved. */
  readonly working = input(false);
  /** Claude's objections to the saved scene, and its correction. */
  readonly conflict = input<SceneCheckResponse | null>(null);

  readonly decorChange = output<number | null>();
  readonly markersChange = output<Marker[]>();
  readonly sceneChange = output<string>();
  readonly generate = output<void>();
  readonly copy = output<void>();

  protected readonly chosen = computed(() => this.decors().find((d) => d.id === this.decor()) ?? null);
  protected readonly canDraw = computed(() => !!this.scene().trim() || (this.decor() !== null && this.markers().length > 0));

  protected readonly asking = signal(false);
  protected readonly instruction = signal('');
  protected readonly adapting = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  /** The text Claude replaced, to go back to it. */
  protected readonly before = signal<string | null>(null);
  /** Another card, or the end: an answer still on its way is dropped. */
  private readonly left$ = new Subject<void>();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.left$.next());
    effect(() => {
      this.code();
      untracked(() => {
        this.left$.next();
        this.asking.set(false);
        this.instruction.set('');
        this.adapting.set(false);
        this.errorKey.set(null);
        this.before.set(null);
      });
    });
  }

  protected typed(scene: string): void {
    this.before.set(null);
    this.sceneChange.emit(scene);
  }

  /** Claude's text takes the place of the scene; nothing is saved. */
  protected adapt(): void {
    const code = this.code();
    const instruction = this.instruction().trim();
    if (!code || !instruction) return;
    const scene = this.scene();
    this.adapting.set(true);
    this.errorKey.set(null);
    this.api
      .cardsSceneAdapt({ slug: this.collection().slug, code, sceneAdaptRequest: { scene, instruction } })
      .pipe(takeUntil(this.left$))
      .subscribe({
        next: (res) => {
          this.adapting.set(false);
          this.asking.set(false);
          this.instruction.set('');
          this.replace(res.scene);
        },
        error: (err: unknown) => {
          this.adapting.set(false);
          this.errorKey.set(apiErrorKey(err));
        },
      });
  }

  protected replace(scene: string): void {
    this.before.set(this.scene());
    this.sceneChange.emit(scene);
  }

  protected undo(): void {
    const before = this.before();
    if (before !== null) this.typed(before);
  }
}
