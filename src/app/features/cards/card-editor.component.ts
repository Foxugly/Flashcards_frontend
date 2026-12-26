import { ChangeDetectionStrategy, Component, DestroyRef, Injector, afterNextRender, computed, effect, inject, input, signal, untracked, viewChild } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';
import { ConfirmationService, MessageService } from '@openng/optimus-ui/api';
import { ButtonModule } from '@openng/optimus-ui/button';
import { CheckboxModule } from '@openng/optimus-ui/checkbox';
import { DialogModule } from '@openng/optimus-ui/dialog';
import { InputTextModule } from '@openng/optimus-ui/inputtext';
import { MessageModule } from '@openng/optimus-ui/message';
import { Rating, RatingModule } from '@openng/optimus-ui/rating';
import { SelectModule } from '@openng/optimus-ui/select';
import { SkeletonModule } from '@openng/optimus-ui/skeleton';
import { TextareaModule } from '@openng/optimus-ui/textarea';
import { PaginatorModule, PaginatorState } from '@openng/optimus-ui/paginator';
import { TabsModule } from '@openng/optimus-ui/tabs';
import { TooltipModule } from '@openng/optimus-ui/tooltip';
import { ToggleSwitchModule } from '@openng/optimus-ui/toggleswitch';
import { Observable } from 'rxjs';

import { CardDetail, CollectionsService, DecorOut, Marker, SceneCheckResponse } from '../../api';
import { CollectionContext } from '../../core/api/collection-context';
import { PageHeaderComponent } from '../../shared/components/page-header/page-header.component';
import { apiErrorKey } from '../../shared/cards/api-errors';
import { StatusTagComponent } from '../../shared/cards/card-badges';
import { CardPreviewComponent, previewOf } from '../../shared/cards/card-preview';
import { CardHistoryComponent } from './card-history.component';
import { CardIllustrationsComponent } from './card-illustrations.component';
import { DecorMarkersComponent } from './decor-markers.component';
import { CardModel, cardPatch, cloneModel, emptyAnswer, emptyModel, fullImagePrompt, modelFromDetail, newCardPayload } from './card-editor.model';

const LIVE_KEY = 'flashcards.editor.live';
const IMAGE_MAX_BYTES = 5 * 1024 * 1024;
const CHECK_POLL_MS = 3000;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/svg+xml'];

interface Transition {
  id: number;
  to: string;
  label: Record<string, string>;
}

/**
 * `/c/:slug/cards/new` and `/c/:slug/cards/:code`. Texts and answers are saved
 * together (one PATCH with only what changed); transitions, activation, image
 * and archive are immediate actions, disabled while the form has unsaved edits.
 */
const SIBLINGS_PAGE = 200;

@Component({
  selector: 'app-card-editor',
  standalone: true,
  imports: [
    FormsModule, RouterLink, TranslocoPipe, ButtonModule, CheckboxModule, InputTextModule, MessageModule,
    RatingModule, SelectModule, SkeletonModule, TextareaModule, ToggleSwitchModule, PageHeaderComponent, StatusTagComponent,
    CardHistoryComponent, CardIllustrationsComponent, CardPreviewComponent, DecorMarkersComponent, DialogModule, DatePipe, TooltipModule, PaginatorModule, TabsModule,
  ],
  templateUrl: './card-editor.component.html',
  styleUrl: './card-editor.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CardEditorComponent {
  protected readonly ctx = inject(CollectionContext);
  private readonly api = inject(CollectionsService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmationService);
  private readonly toast = inject(MessageService);
  private readonly i18n = inject(TranslocoService);
  private readonly injector = inject(Injector);

  /** Route param; absent on `/cards/new`. */
  readonly code = input<string>();
  protected readonly isNew = computed(() => !this.code());

  protected readonly card = signal<CardDetail | null>(null);
  /** A reference check of this card is running. */
  protected readonly checking = signal(false);
  private checkTimer: ReturnType<typeof setTimeout> | null = null;
  protected readonly loadFailed = signal(false);
  protected readonly busy = signal(false);
  protected readonly errorKey = signal<string | null>(null);
  protected readonly view = signal<'content' | 'history'>('content');
  protected readonly statusMenuOpen = signal(false);
  /** A Claude translation is on its way (the form stays editable). */
  protected readonly translating = signal(false);
  /** The illustration prompt dialog; its draft is saved on its own. */
  protected readonly promptOpen = signal(false);
  protected promptDraft = '';
  protected decorDraft: number | null = null;
  /** Who is where on the decor. */
  protected readonly markersDraft = signal<Marker[]>([]);
  protected readonly decors = signal<DecorOut[]>([]);
  /** Claude's objections to the scene, and its correction. */
  protected readonly conflict = signal<SceneCheckResponse | null>(null);
  protected readonly gallery = viewChild(CardIllustrationsComponent);
  /** The collection's (non-archived) card codes, in list order: the pager at the bottom. */
  protected readonly siblings = signal<string[]>([]);
  protected readonly navIndex = computed(() => {
    const code = this.card()?.code;
    return code ? this.siblings().indexOf(code) : -1;
  });
  protected readonly moreOpen = signal(false);
  protected readonly lang = signal<string>('');
  /** Demo modal (eye button). */
  protected readonly previewOpen = signal(false);
  /** Live card on the right, re-rendered on every edit; remembered per browser. */
  protected readonly live = signal(readLive());
  /** Bumped on every edit so OnPush views and computeds re-read the model. */
  private readonly revision = signal(0);

  protected model: CardModel = emptyModel([]);
  private base: CardModel = emptyModel([]);

  protected readonly languages = computed(() => this.ctx.languages());
  protected readonly reference = computed(() => this.ctx.referenceLanguage());
  protected readonly targetLang = computed(() => this.lang() || this.reference());
  protected readonly dirty = computed(() => {
    this.revision();
    return this.hasUnsavedChanges();
  });
  protected readonly transitions = computed(() => (this.card()?.available_transitions ?? []) as unknown as Transition[]);
  /** Stars of the level rating: the collection's « niveau maximum » setting. */
  protected readonly maxLevel = computed(() => this.ctx.collection()?.max_level ?? 3);
  /** The card as a player sees it in the language being edited. */
  protected readonly preview = computed(() => {
    this.revision();
    return previewOf(
      cloneModel(this.model),
      this.targetLang(),
      this.reference(),
      this.ctx.categoryName(this.model.category),
      this.card()?.image_url ?? null,
    );
  });
  protected readonly categoryOptions = computed(() =>
    this.ctx.categories().map((c) => ({ value: c.id, label: this.ctx.text(c.name) })),
  );

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.checkTimer) clearTimeout(this.checkTimer);
    });
    effect(() => {
      const slug = this.ctx.slug();
      if (slug) untracked(() => this.loadSiblings(slug));
    });
    effect(() => {
      const code = this.code();
      const langs = this.languages();
      if (!langs.length) return;
      // Only the code and the languages drive a (re)load: the rest is untracked.
      untracked(() => {
        if (!this.lang()) this.lang.set(langs[0]);
        this.promptOpen.set(false); // its draft belongs to the card we leave
        if (code) this.load(code);
        else this.reset(emptyModel(langs));
      });
    });
  }

  hasUnsavedChanges(): boolean {
    return this.isNew()
      ? JSON.stringify(this.model) !== JSON.stringify(this.base)
      : Object.keys(cardPatch(this.base, this.model)).length > 0;
  }

  protected touched(): void {
    this.revision.update((n) => n + 1);
  }

  protected toggleLive(): void {
    const on = !this.live();
    this.live.set(on);
    try {
      localStorage.setItem(LIVE_KEY, on ? '1' : '0');
    } catch {
      /* storage unavailable: the choice lasts for this page only */
    }
  }

  /** Rating change; clicking the current star would clear it: the level stays (minimum 1). */
  protected setLevel(value: number | null, rating: Rating): void {
    if (!value) {
      rating.writeValue(this.model.level);
      return;
    }
    this.model.level = value;
    this.touched();
  }

  protected openImagePrompt(): void {
    this.openPrompt(this.model.image_prompt);
  }

  private openPrompt(scene: string, conflict: SceneCheckResponse | null = null): void {
    this.promptDraft = scene;
    this.decorDraft = this.card()?.decor ?? null;
    this.markersDraft.set(this.card()?.markers ?? []);
    this.conflict.set(conflict);
    this.promptOpen.set(true);
    this.api.decorsList({ slug: this.ctx.slug() }).subscribe({
      next: (decors) => this.decors.set(decors),
      error: () => this.decors.set([]),
    });
  }

  /** The saved scene contradicts its context: shown in the dialog, with the correction. */
  protected openConflict(conflict: SceneCheckResponse, code: string): void {
    if (code === this.code()) this.openPrompt(this.card()?.image_prompt ?? '', conflict);
  }

  protected takeCorrection(): void {
    this.promptDraft = this.conflict()!.scene;
  }

  protected decorOptions(): { value: number; label: string }[] {
    return this.decors().map((d) => ({
      value: d.id,
      label: d.image_url ? d.name : `${d.name} (${this.i18n.translate('decors.to_validate')})`,
    }));
  }

  protected draftDecor(): DecorOut | null {
    return this.decors().find((d) => d.id === this.decorDraft) ?? null;
  }

  protected promptChanged(): boolean {
    return this.promptDraft !== this.model.image_prompt || this.decorDraft !== (this.card()?.decor ?? null) || this.markersChanged();
  }

  private markersChanged(): boolean {
    return JSON.stringify(this.markersDraft()) !== JSON.stringify(this.card()?.markers ?? []);
  }

  /** A scene, or markers on the decor: enough to draw. */
  protected canDraw(): boolean {
    return !!this.promptDraft.trim() || (this.decorDraft !== null && this.markersDraft().length > 0);
  }

  /** The scene Claude rewrote: reviewed in the dialog, saved from there. */
  protected openAdaptedScene(scene: string, code: string): void {
    if (code !== this.code()) return; // already on another card
    this.openPrompt(scene);
  }

  /** Only the image changed: what was typed meanwhile stays. */
  protected imageChosen(card: CardDetail): void {
    if (card.code === this.code()) this.card.set(card);
  }

  protected closeImagePrompt(): void {
    this.promptOpen.set(false);
  }

  /** Saves only the scene and its decor: the other edits in progress stay as they are. */
  protected saveImagePrompt(generate = false): void {
    const image_prompt = this.promptDraft;
    const decor = this.decorDraft;
    const saved = this.card()?.decor ?? null;
    const markers = this.markersDraft();
    const moved = this.markersChanged();
    const conflict = this.conflict();
    // The objections were read: as it was, or with Claude's own correction, it goes.
    const force = !!conflict && decor === saved && !moved && (image_prompt === this.card()?.image_prompt || image_prompt === conflict.scene);
    if (generate && image_prompt === this.card()?.image_prompt && decor === saved && !moved) {
      this.promptOpen.set(false);
      this.gallery()?.generate(force);
      return;
    }
    this.run(this.api.cardsUpdate({ slug: this.ctx.slug(), code: this.code()!, patchedCardIn: { image_prompt, ...(decor === saved ? {} : { decor }), ...(moved ? { markers } : {}) } }), (card) => {
      if (card.code !== this.code()) return; // saved, but another card is on screen
      this.card.set(card);
      this.base.image_prompt = card.image_prompt;
      this.model.image_prompt = card.image_prompt;
      this.touched();
      this.promptOpen.set(false);
      this.notify('cards.saved');
      // The gallery reads the saved scene from its inputs: let them follow first.
      if (generate) {
        afterNextRender(() => { if (this.code() === card.code) this.gallery()?.generate(force); }, { injector: this.injector });
      }
    });
  }

  /** The collection's guidelines + this card's scene (as being edited) + what to avoid, ready for an image generator. */
  protected copyImagePrompt(): void {
    const c = this.ctx.collection();
    const scene = this.promptOpen() ? this.promptDraft : this.model.image_prompt;
    const text = fullImagePrompt(scene, c?.image_guidelines ?? '', c?.image_avoid ?? '', {
      scene: this.i18n.translate('cards.image_prompt'),
      avoid: this.i18n.translate('settings.image_avoid'),
    }, this.promptOpen() ? (this.draftDecor()?.prompt ?? '') : '');
    navigator.clipboard?.writeText(text).then(
      () => this.notify('cards.image_prompt_copied'),
      () => this.errorKey.set('cards.image_prompt_copy_failed'),
    );
  }

  /** Claude translates the reference texts into the language being edited; nothing is saved. */
  protected translate(): void {
    const target = this.targetLang();
    const t = this.model.texts[target];
    const written = !!t && (Object.values(t).some((v) => v.trim()) || this.model.answers.some((a) => a.texts[target]?.text.trim()));
    if (!written) {
      this.runTranslation(target);
      return;
    }
    this.confirm.confirm({
      header: this.i18n.translate('cards.ai_translate', { from: this.reference().toUpperCase() }),
      message: this.i18n.translate('cards.ai_replace_confirm', { lang: target.toUpperCase() }),
      acceptLabel: this.i18n.translate('common.confirm'),
      rejectLabel: this.i18n.translate('common.cancel'),
      accept: () => this.runTranslation(target),
    });
  }

  private runTranslation(target: string): void {
    const ref = this.reference();
    const src = this.model.texts[ref];
    this.errorKey.set(null);
    this.translating.set(true);
    this.api
      .cardsTranslate({
        slug: this.ctx.slug(),
        translateRequest: {
          source: ref,
          target,
          texts: { title: src.title, content: src.content, explanation: src.explanation },
          answers: this.model.answers.map((a) => a.texts[ref]?.text ?? ''),
        },
      })
      .subscribe({
        next: (out) => {
          this.translating.set(false);
          const texts = this.model.texts[target];
          if (!texts) return; // the collection dropped that language meanwhile
          Object.assign(texts, out.texts);
          out.answers.forEach((text, i) => {
            const answer = this.model.answers[i];
            if (answer?.texts[target]) answer.texts[target].text = text;
          });
          this.touched();
        },
        error: (err: unknown) => {
          this.translating.set(false);
          this.errorKey.set(apiErrorKey(err));
        },
      });
  }

  protected toggleHistory(): void {
    this.view.set(this.view() === 'history' ? 'content' : 'history');
  }

  /** The reference-language text, shown under a field while editing another language. */
  protected refText(field: 'title' | 'content' | 'explanation'): string {
    this.revision();
    const ref = this.reference();
    return this.targetLang() === ref ? '' : (this.model.texts[ref]?.[field] ?? '');
  }


  /** Languages whose title is still empty (completion dots). */
  protected missing(lang: string): boolean {
    this.revision();
    return !this.model.texts[lang]?.title.trim();
  }

  protected transitionLabel(t: Transition): string {
    const label = this.ctx.text(t.label);
    if (label) return label;
    return this.ctx.statusName(this.ctx.statuses().find((s) => s.key === t.to));
  }

  // --- answers ---------------------------------------------------------------

  protected addAnswer(): void {
    this.model.answers.push(emptyAnswer(this.languages()));
    this.touched();
  }

  protected removeAnswer(index: number): void {
    this.model.answers.splice(index, 1);
    this.touched();
  }

  protected moveAnswer(index: number, delta: -1 | 1): void {
    const target = index + delta;
    if (target < 0 || target >= this.model.answers.length) return;
    const [row] = this.model.answers.splice(index, 1);
    this.model.answers.splice(target, 0, row);
    this.touched();
  }

  // --- save & immediate actions -----------------------------------------------

  protected save(): void {
    if (this.busy()) return;
    const slug = this.ctx.slug();
    if (this.isNew()) {
      this.run(this.api.cardsCreate({ slug, cardIn: newCardPayload(this.model) }), (card) => {
        this.reset(modelFromDetail(card, this.languages()));
        void this.router.navigate(['/c', slug, 'cards', card.code], { replaceUrl: true });
      });
      return;
    }
    const patch = cardPatch(this.base, this.model);
    if (!Object.keys(patch).length) return;
    this.run(this.api.cardsUpdate({ slug, code: this.code()!, patchedCardIn: patch }), (card) => {
      this.show(card);
      this.notify('cards.saved');
      if (card.code !== this.code()) void this.router.navigate(['/c', slug, 'cards', card.code], { replaceUrl: true });
    });
  }

  protected takeTransition(t: Transition): void {
    this.statusMenuOpen.set(false);
    this.run(
      this.api.cardsTransition({ slug: this.ctx.slug(), code: this.code()!, transitionRequest: { to: t.to } }),
      (card) => this.show(card),
    );
  }

  protected setActive(active: boolean): void {
    this.run(
      this.api.cardsUpdate({ slug: this.ctx.slug(), code: this.code()!, patchedCardIn: { active } }),
      (card) => this.show(card),
    );
  }

  protected uploadImage(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    // An empty type (unknown to the OS) is left to the server, which reads the bytes.
    if (file.type && !IMAGE_TYPES.includes(file.type)) {
      this.errorKey.set('errors.image_format');
      return;
    }
    if (file.size > IMAGE_MAX_BYTES) {
      this.errorKey.set('errors.image_too_large');
      return;
    }
    this.run(this.api.cardsImageUpload({ slug: this.ctx.slug(), code: this.code()!, image: file }), (card) => this.show(card));
  }

  protected removeImage(): void {
    this.run(this.api.cardsImageDelete({ slug: this.ctx.slug(), code: this.code()! }), (card) => this.show(card));
  }

  protected archive(): void {
    this.confirm.confirm({
      header: this.i18n.translate('cards.archive'),
      message: this.i18n.translate('cards.archive_confirm'),
      acceptLabel: this.i18n.translate('common.confirm'),
      rejectLabel: this.i18n.translate('common.cancel'),
      accept: () =>
        this.run(this.api.cardsArchive({ slug: this.ctx.slug(), code: this.code()! }), (card) => this.show(card)),
    });
  }

  /** Copy of this card (texts, answers, image…) under the next code, then open it. */
  protected cloneCard(): void {
    const slug = this.ctx.slug();
    this.run(this.api.cardsClone({ slug, code: this.code()! }), (card) => {
      this.notify('cards.cloned');
      void this.router.navigate(['/c', slug, 'cards', card.code]);
    });
  }

  protected restore(): void {
    this.run(this.api.cardsRestore({ slug: this.ctx.slug(), code: this.code()! }), (card) => this.show(card));
  }

  // --- internals ---------------------------------------------------------------

  /** Check this card against the reference documents (Claude, in the background). */
  protected checkCard(): void {
    const code = this.code();
    if (!code) return;
    this.checking.set(true);
    this.errorKey.set(null);
    this.api.checksStart({ slug: this.ctx.slug(), checkRequest: { codes: [code] } }).subscribe({
      next: (run) => this.waitForCheck(run.id, code),
      error: (err: unknown) => {
        this.checking.set(false);
        this.errorKey.set(apiErrorKey(err));
      },
    });
  }

  private waitForCheck(runId: number, code: string): void {
    this.checkTimer = setTimeout(() => {
      this.api.checksLatest({ slug: this.ctx.slug() }).subscribe({
        next: (run) => {
          if (run && run.id === runId && run.state === 'running') {
            this.waitForCheck(runId, code);
            return;
          }
          this.checking.set(false);
          if (run?.state === 'failed' || run?.errors) this.errorKey.set('checks.failed');
          if (this.code() === code) this.load(code);
        },
        error: () => this.checking.set(false),
      });
    }, CHECK_POLL_MS);
  }

  /** Every page of the list (200 codes per request), ordered by code like the list. */
  private loadSiblings(slug: string, page = 1, acc: string[] = []): void {
    this.api.cardsList({ slug, archived: false, page, pageSize: SIBLINGS_PAGE }).subscribe({
      next: (res) => {
        const codes = [...acc, ...res.results.map((c) => c.code)];
        if (res.next && codes.length < res.count) this.loadSiblings(slug, page + 1, codes);
        else this.siblings.set(codes);
      },
      error: () => this.siblings.set([]),
    });
  }

  protected goTo(event: PaginatorState): void {
    const code = this.siblings()[event.page ?? 0];
    if (code && code !== this.card()?.code) void this.router.navigate(['/c', this.ctx.slug(), 'cards', code]);
  }

  private load(code: string): void {
    this.loadFailed.set(false);
    this.api.cardsRetrieve({ slug: this.ctx.slug(), code }).subscribe({
      next: (card) => this.show(card),
      error: () => this.loadFailed.set(true),
    });
  }

  /** The server's version replaces the form (after load, save or any action). */
  private show(card: CardDetail): void {
    this.card.set(card);
    this.reset(modelFromDetail(card, this.languages()));
  }

  private reset(model: CardModel): void {
    this.base = model;
    this.model = cloneModel(model);
    this.touched();
  }

  private run(call: Observable<CardDetail>, done: (card: CardDetail) => void): void {
    this.busy.set(true);
    this.errorKey.set(null);
    call.subscribe({
      next: (card) => {
        this.busy.set(false);
        done(card);
      },
      error: (err: unknown) => {
        this.busy.set(false);
        this.errorKey.set(apiErrorKey(err));
      },
    });
  }

  private notify(key: string): void {
    this.toast.add({ severity: 'success', summary: this.i18n.translate(key), life: 2500 });
  }
}

function readLive(): boolean {
  try {
    return localStorage.getItem(LIVE_KEY) === '1';
  } catch {
    return false;
  }
}
